// Vérification du numéro de portable d'un proche par un code SMS (Tanguy, 17/12).
//
// Avant : le numéro tapé dans « Vos informations » ou Profil allait tel quel sur members/{uid}.telephone. Une faute de
// frappe, et la tablette appelait un inconnu au SOS, lui envoyait les SMS d'alerte, et décrochait ses appels sous le nom
// et la photo du proche. Maintenant :
//   demanderCodeTelephone  onCall { fid, tel } -> { envoye: true }
//     Le numéro attend sur members/{uid}.telephoneAVerifier ; un code à 6 chiffres part tout de suite par SMS, envoyé
//     par OVH avec l'expéditeur « Papote » (Tanguy 17/12 18 h 59 : un SMS venu de la tablette « ne fait pas pro »).
//     Valable 24 h ; un nouveau code au plus une fois par minute.
//   verifierCodeTelephone  onCall { fid, code } -> { ok: true, telephone } | { ok: false, restants }
//     Bon code : members/{uid}.telephone = le numéro (seul le serveur l'écrit désormais, firestore.rules), puis
//     families/{fid}.rev + 1 pour que la tablette relise ses proches.
// Le code n'est gardé que haché, dans codesTel/{uid}, que personne ne lit (aucune règle) : le proche ne peut pas
// le retrouver sans le SMS. 5 essais par code, 5 codes par jour et par proche (comptés dans une transaction).

const crypto = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { telNormalise } = require('./tel-unique');
const { jourParis } = require('./limites');
const demo = require('./compte-demo');

const VALIDITE_MS = 24 * 3600 * 1000; // 24 h, 5 essais, 5 codes par jour (Tanguy, 17/12)
const ATTENTE_MS = 60 * 1000; // « Renvoyer un code » : au moins une minute entre deux SMS (Tanguy, 17/12)
const EXPEDITEUR = 'Papote';
// L'alphabet des SMS (coding « 7bit » plus bas) n'a ni ê, ni ç, ni apostrophe courbe, ni émoji : le nom est écrit avec les
// lettres qui existent (« François » → « Francois ») pour ne jamais arriver avec un « ? » au milieu. é, è, à, ù restent.
const LETTRES_SMS = /[A-Za-z0-9 '.,()&+\-éèàùìòÉÄÖÜäöüÑñÅåÆæØøß]/;
const enLettresSms = (t) => [...String(t || '').normalize('NFC').replace(/[’‘ʼ]/g, '\'').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe')]
  .map((c) => (LETTRES_SMS.test(c) ? c : c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))
  .filter((c) => LETTRES_SMS.test(c)).join('').replace(/\s+/g, ' ').trim();
// Au-delà, le message dépasserait 160 caractères (2 crédits) : le code part sans le nom.
const NOM_SMS_MAX = 60;
const texteSms = (code, nomFamille) => {
  const nom = enLettresSms(nomFamille);
  return `Papote : votre code est ${code.slice(0, 3)} ${code.slice(3)}. Il confirme votre numéro`
    + `${nom && nom.length <= NOM_SMS_MAX ? ` pour la tablette ${require('./mail').deOuD(nom)}${nom}` : ''}.`;
};

// Envoi réel par l'API SMS d'OVH (choix de Tanguy 17/12, recharge automatique du crédit chez OVH). Clés dans le
// secret OVH_SMS, un JSON { ak, as, ck, compte } : clé d'application, secret d'application, clé du client, et nom du
// compte SMS (« sms-ab12345-1 »). coding « 7bit » (relecture 18/12) : l'alphabet des SMS, 160 caractères pour 1 crédit ;
// « 8bit » fait partir le message en 70 caractères par crédit, soit 2 crédits pour ce texte. À VÉRIFIER au premier vrai
// SMS : la fonction rend le nombre de crédits pris (totalCreditsRemoved). Requête signée comme le demande OVH : "$1$" + sha1(as+ck+méthode+url+corps+heure).
// Un appel signé à l'API d'OVH (clés du secret OVH_SMS).
async function appelOvh(cles, methode, chemin, corps = '', fetchFn = fetch, heure = () => Math.round(Date.now() / 1000)) {
  const { ak, as, ck, compte } = typeof cles === 'string' ? JSON.parse(cles) : cles;
  const url = `https://eu.api.ovh.com/1.0/sms/${encodeURIComponent(compte)}${chemin}`;
  const ts = String(heure());
  const signature = '$1$' + crypto.createHash('sha1').update([as, ck, methode, url, corps, ts].join('+')).digest('hex');
  const r = await fetchFn(url, {
    method: methode,
    headers: { 'content-type': 'application/json', 'X-Ovh-Application': ak, 'X-Ovh-Consumer': ck,
      'X-Ovh-Timestamp': ts, 'X-Ovh-Signature': signature },
    ...(corps ? { body: corps } : {}),
  });
  if (!r.ok) throw new Error(`OVH SMS ${r.status}`);
  return r;
}

function envoyeurOvh(cles, fetchFn = fetch, heure) {
  return async (t, texte) => {
    const corps = JSON.stringify({ message: texte, receivers: [`+33${t.slice(1)}`], sender: EXPEDITEUR,
      senderForResponse: false, noStopClause: true, priority: 'high', charset: 'UTF-8', coding: '7bit' });
    const r = await appelOvh(cles, 'POST', '/jobs', corps, fetchFn, heure);
    const rep = await r.json().catch(() => ({}));
    // Numéro qu'OVH ne sait pas joindre (pas un portable, faute de frappe) : le souci du proche, pas une panne.
    if (rep.invalidReceivers && rep.invalidReceivers.length) throw Object.assign(new Error('OVH SMS numéro refusé'), { numeroRefuse: true });
    return { credits: rep.totalCreditsRemoved };
  };
}

// Le solde des SMS et la recharge automatique (credits.js). Demande le droit GET /sms/* en plus de l'envoi : sans lui, OVH
// répond 403 et l'envoi des codes n'est pas touché. Recharge active : une quantité ET un seuil sont réglés chez OVH.
async function soldeOvh(cles, fetchFn = fetch, heure) {
  const s = await (await appelOvh(cles, 'GET', '', '', (url, o) => fetchFn(url, { ...o, signal: AbortSignal.timeout(15_000) }), heure)).json();
  const seuilAuto = Number(s.creditThresholdForAutomaticRecredit) || 0;
  return { solde: typeof s.creditsLeft === 'number' ? Math.floor(s.creditsLeft) : NaN, auto: Number(s.automaticRecreditAmount) > 0 && seuilAuto > 0, seuilAuto };
}
const ESSAIS = 5;
const CODES_PAR_JOUR = 5;
// Plafonds de dépense (relecture 18/12, décisions de Tanguy). Un code se demande AVANT d'être dans une famille (celui
// qui vient de scanner le QR code) : sans garde-fou, n'importe quel compte Papote (une adresse e-mail suffit) faisait
// partir 5 SMS payants par jour vers le numéro de son choix, et la recharge automatique chez OVH payait sans fin.
//   1. Un SMS ne part que pour quelqu'un qui a un LIEN avec une vraie famille (lienFamille) : sa fiche (même en
//      attente), une invitation par e-mail, ou un code famille valable (QR code, lien d'invitation).
//   2. Tous comptes confondus : 5 SMS par jour vers un même numéro.
//   3. Plafond du jour pour tout Papote : 500 SMS (35 € au pire), ou 3 fois le nombre de familles si c'est plus (il
//      grandit tout seul, personne n'a à y repenser). Large exprès (Tanguy 18/12) : les tablettes partent par lots,
//      20 familles qui s'inscrivent le même jour avec les « Renvoyer », c'est déjà 250 SMS. Papote reçoit un e-mail
//      à 80 % du plafond (jamais un jour normal), et un autre s'il est atteint.
const SMS_PAR_NUMERO_JOUR = 5;
const SMS_PAR_JOUR_MIN = 500;
const SMS_PAR_FAMILLE = 3;
const ALERTE_A = 0.8;
const plafondDuJour = (familles) => Math.max(SMS_PAR_JOUR_MIN, Number.isFinite(familles) ? Math.floor(familles) * SMS_PAR_FAMILLE : 0);
const seuilAlerte = (plafond) => Math.ceil(plafond * ALERTE_A);
const hacher = (texte) => crypto.createHash('sha256').update(String(texte)).digest('hex').slice(0, 32);

// « 0612345678 » → « 06 12 34 56 78 » : la forme de members/{uid}.telephone (firestore.rules, telephoneValide).
const espace = (t) => t.replace(/(\d{2})(?=\d)/g, '$1 ');
const empreinte = (uid, code) => crypto.createHash('sha256').update(`${uid}:${code}`).digest('hex');
const jourDe = (ms) => jourParis(ms); // les plafonds repartent à minuit à Paris (24/12 : c'était 1 h ou 2 h du matin)

// Prénom de l'autre proche qui a déjà ce numéro, sinon ''. Seul un numéro en service (telephone) compte : un numéro
// seulement « à vérifier » chez un autre (faute de frappe jamais confirmée) ne doit pas bloquer son vrai titulaire ;
// le premier qui tape le bon code l'emporte, l'autre est refusé à la vérification.
async function prisPar(db, fid, uid, t, lire = (q) => q.get()) {
  const snap = await lire(db.collection(`families/${fid}/members`));
  const autre = snap.docs.find((d) => d.id !== uid && d.get('role') !== 'tablette' && telNormalise(d.get('telephone')) === t);
  return autre ? (String(autre.get('name') || '').trim() || 'quelqu\'un d\'autre') : '';
}

// Membre actif de la famille ? (sans erreur : l'étape après « Vos informations » vient avant l'entrée dans la famille,
// ou pendant que l'invité attend « Accepter »).
async function membreActif(db, fid, uid, lire = (r) => r.get()) {
  if (typeof fid !== 'string' || !fid || fid.includes('/')) return null;
  const m = await lire(db.doc(`families/${fid}/members/${uid}`));
  if (!m.exists) return null;
  const d = m.data();
  return d.role !== 'tablette' && (!d.status || d.status === 'active') ? d : null;
}

// Cette personne a-t-elle un lien avec une vraie famille ? Sa fiche dans la famille donnée (active ou en attente),
// un code famille valable (pas celui d'une tablette de remplacement), ou une invitation à son adresse e-mail.
async function lienFamille(db, { fiche, codeFamille, email }) {
  if (fiche) return true;
  if (typeof codeFamille === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(codeFamille)) {
    const inv = await db.doc(`invites/${codeFamille}`).get();
    if (inv.exists && inv.get('kind') !== 'tablette') return true;
  }
  if (email) {
    const invitations = await db.collectionGroup('invitations').where('email', '==', String(email).toLowerCase()).get();
    if (invitations.docs.some((d) => d.ref.parent.parent.id !== demo.FID)) return true;
  }
  return false;
}

// { fid } absent ou pas encore membre actif : étape « Confirmez votre numéro » juste après « Vos informations »
// (Tanguy 17/12) ; le numéro confirmé est gardé dans telVerifies/{uid} (serveur seul) et posé sur la fiche à l'entrée
// dans la famille, sans nouveau SMS. entree : appel fait à l'entrée dans la famille (telALEntree) : un code encore
// valable pour ce numéro n'est pas renvoyé.
async function demander({ db, uid, email, fid, codeFamille, tel, envoyerSms, alerter = () => {}, compterFamilles = async () => 0, entree = false, maintenant = Date.now(), tirer = () => crypto.randomInt(0, 1000000) }) {
  const t = telNormalise(tel);
  if (!t) throw new HttpsError('invalid-argument', 'Numéro de portable français attendu (06 ou 07).');
  // Démonstration des magasins (compte-demo.js), partagée avec des inconnus : aucun SMS ne part d'elle, ni avec son code famille.
  const codeDemo = async () => typeof codeFamille === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(codeFamille)
    && (await db.doc(`invites/${codeFamille}`).get()).get('fid') === demo.FID;
  if (uid === demo.UID || fid === demo.FID || await codeDemo()) {
    throw new HttpsError('failed-precondition', 'Dans la démonstration, aucun SMS ne part : le numéro reste le même.', { raison: 'demo' });
  }
  let nomFamille = '';
  let actif = false;
  let aSaFiche = false;
  if (fid) {
    if (typeof fid !== 'string' || fid.includes('/')) throw new HttpsError('invalid-argument', 'Famille manquante.');
    const [fam, fiche] = await Promise.all([db.doc(`families/${fid}`).get(), db.doc(`families/${fid}/members/${uid}`).get()]);
    // Le nom de la famille n'est écrit dans le SMS que pour quelqu'un qui y a sa fiche (active ou en attente) : sinon
    // un inconnu qui devine un identifiant de famille lisait son nom dans le SMS, ou l'envoyait à qui il veut.
    aSaFiche = fam.exists && fiche.exists;
    if (aSaFiche) nomFamille = String(require('./nom-famille').nomDonne(fam) || '').trim();
    actif = !!(await membreActif(db, fid, uid));
    if (actif) {
      const ab = fam.get('abonnement');
      if (ab && ab.statut === 'resilie') throw new HttpsError('failed-precondition', 'L\'abonnement Papote est arrêté.');
      const pris = await prisPar(db, fid, uid, t);
      if (pris) throw new HttpsError('already-exists', pris);
    }
  }
  // Aucun lien avec une famille : rien ne part (l'appli passe l'étape, le code sera demandé à l'entrée dans la famille).
  if (!(await lienFamille(db, { fiche: aSaFiche, codeFamille, email }))) throw new HttpsError('permission-denied', 'sans-famille');
  const plafond = plafondDuJour(await Promise.resolve().then(compterFamilles).catch(() => 0));
  const refCode = db.doc(`codesTel/${uid}`);
  const refVerif = db.doc(`telVerifies/${uid}`);
  const refMembre = actif ? db.doc(`families/${fid}/members/${uid}`) : null;
  const code = String(tirer()).padStart(6, '0');
  const jour = jourDe(maintenant);
  // Dans une transaction : deux demandes en même temps ne dépassent jamais 5 codes par jour ni un SMS par minute.
  const refNumero = db.doc(`limites/sms-numero-${hacher(`sms:${t}`)}-${jour}`);
  const refTotal = db.doc(`limites/sms-jour-${jour}`);
  const r = await db.runTransaction(async (tx) => {
    const [avant, verif, numero, total] = await Promise.all([tx.get(refCode), tx.get(refVerif), tx.get(refNumero), tx.get(refTotal)]);
    // Déjà confirmé à l'étape d'après « Vos informations » : posé tout de suite sur la fiche.
    if (refMembre && verif.exists && verif.get('tel') === t) {
      tx.update(refMembre, { telephone: espace(t), telephoneVerifieLe: verif.get('le') || Timestamp.fromMillis(maintenant),
        telephoneAVerifier: FieldValue.delete(), telephoneGraceLe: FieldValue.delete(), telephoneCodeLe: FieldValue.delete() });
      tx.update(db.doc(`families/${fid}`), { rev: FieldValue.increment(1) });
      return { deja: true, telephone: espace(t) };
    }
    const a = avant.exists ? avant.data() : {};
    if (refMembre && entree && a.tel === t && a.expireLe && a.expireLe.toMillis() > maintenant && (a.essais || 0) < ESSAIS) {
      tx.update(refMembre, { telephoneAVerifier: espace(t), telephoneCodeLe: a.envoyeLe || Timestamp.fromMillis(maintenant) });
      return { enAttente: true };
    }
    // Une minute entre deux SMS vers le même numéro ; un numéro corrigé (faute de frappe) part tout de suite, les 5 codes
    // par jour tiennent quand même.
    if (a.tel === t && a.envoyeLe && a.envoyeLe.toMillis() + ATTENTE_MS > maintenant) {
      throw new HttpsError('unavailable', 'attendre', { secondes: Math.ceil((a.envoyeLe.toMillis() + ATTENTE_MS - maintenant) / 1000) });
    }
    const n = a.jour === jour ? (a.n || 0) : 0;
    if (n >= CODES_PAR_JOUR) throw new HttpsError('resource-exhausted', 'Trop de codes demandés aujourd\'hui. Réessayez demain.');
    const nNumero = (numero.exists && numero.get('n')) || 0;
    const nTotal = (total.exists && total.get('n')) || 0;
    if (nNumero >= SMS_PAR_NUMERO_JOUR) return { plafond: 'numero' };
    if (nTotal >= plafond) {
      // Papote est prévenu une seule fois dans la journée.
      if (total.exists && !total.get('prevenu')) tx.update(refTotal, { prevenu: true });
      return { plafond: 'total', prevenir: !(total.exists && total.get('prevenu')) };
    }
    const expireLe = Timestamp.fromMillis(maintenant + 2 * VALIDITE_MS); // ménage (TTL), comme les autres limites/
    tx.set(refNumero, { n: nNumero + 1, expireLe });
    tx.set(refTotal, { n: nTotal + 1, expireLe, ...(total.exists && total.get('prevenu') ? { prevenu: true } : {}) });
    tx.set(refCode, { uid, tel: t, empreinte: empreinte(uid, code), essais: 0, expireLe: Timestamp.fromMillis(maintenant + VALIDITE_MS),
      envoyeLe: Timestamp.fromMillis(maintenant), jour, n: n + 1 });
    // telephoneCodeLe : un code a vraiment été demandé pour ce numéro (l'appli montre alors le champ du code).
    if (refMembre) tx.update(refMembre, { telephoneAVerifier: espace(t), telephoneCodeLe: Timestamp.fromMillis(maintenant) });
    return { envoye: true, moitie: nTotal + 1 === seuilAlerte(plafond) };
  });
  const prevenir = (titre, detail) => Promise.resolve().then(() => alerter(titre, detail)).catch(() => {});
  if (r.plafond) {
    if (r.prevenir) {
      await prevenir(`Codes SMS : plafond du jour atteint (${plafond})`,
        `Plus aucun code de confirmation du numéro ne part par SMS jusqu'à demain. Le plafond suit le nombre de familles (${SMS_PAR_JOUR_MIN} au moins). Si ce ne sont pas de vraies inscriptions, quelqu'un abuse de l'envoi : regardez les envois du jour dans votre espace OVH.`);
    }
    throw new HttpsError('resource-exhausted', 'Trop de codes demandés aujourd\'hui. Réessayez demain.');
  }
  if (r.moitie) {
    await prevenir(`Codes SMS : ${seuilAlerte(plafond)} envoyés aujourd'hui, le plafond est à ${plafond}`,
      'Rien à faire si beaucoup de proches s\'inscrivent aujourd\'hui. Sinon, regardez les envois du jour dans votre espace OVH : à ' + plafond + ', les codes ne partent plus jusqu\'à demain.');
  }
  if (!r.envoye) return r;
  delete r.moitie;
  try {
    const parti = await envoyerSms(t, texteSms(code, nomFamille));
    if (parti && parti.credits > 1) await prevenir('Codes SMS : un SMS coûte plus d\'un crédit', `Un SMS de code a pris ${parti.credits} crédits OVH au lieu de 1.`);
    await noterRetourSms(db, { maintenant, prevenir });
  } catch (e) {
    // SMS pas parti (Tanguy 23/12) : il ne compte pas. La minute d'attente, le code du jour, le compteur du numéro et
    // celui de tout Papote sont rendus ; le code tiré est rendu inutilisable (personne ne l'a reçu).
    await Promise.all([
      refCode.update({ envoyeLe: FieldValue.delete(), empreinte: FieldValue.delete(), essais: ESSAIS, n: FieldValue.increment(-1) }),
      refNumero.update({ n: FieldValue.increment(-1) }),
      refTotal.update({ n: FieldValue.increment(-1) }),
    ].map((p) => p.catch(() => {})));
    if (e && e.numeroRefuse) throw new HttpsError('invalid-argument', 'numero-refuse');
    // OVH refuse ou ne répond pas : c'est Papote qui est en panne, Tanguy est prévenu (au plus une fois par 24 h).
    await noterPanneSms(db, { cause: causeSms(e), maintenant, prevenir });
    throw new HttpsError('internal', 'sms', { raison: 'ovh' });
  }
  return r;
}

// ---------- Panne des SMS (Tanguy 23/12, fil « Prévenir quand Papote ne répond pas ») ----------
// Le 22/12, les clés OVH étaient mal enregistrées depuis 3 jours et aucun code ne partait : personne ne le savait.
// Maintenant, dès le premier refus d'OVH, UN e-mail à Papote, puis plus rien pendant 24 h. Document interne/smsOvh
// { dernierEchecLe, dernierSuccesLe, cause, alerteLe } : lu aussi par « État de Papote » (surveillance.js).
const DOCUMENT_PANNE = 'interne/smsOvh';
const DELAI_ALERTE = 24 * 3600 * 1000;
// Cause courte, sans rien des clés : « OVH SMS 403 », ou les clés illisibles (secret OVH_SMS mal formé), ou OVH muet.
function causeSms(e) {
  const m = String((e && e.message) || '');
  if (/^OVH SMS \d{3}$/.test(m)) return `OVH a répondu ${m.slice(8)}`;
  if (e instanceof SyntaxError) return 'les clés OVH_SMS sont illisibles (JSON mal formé)';
  return 'OVH ne répond pas';
}
async function noterPanneSms(db, { cause, maintenant = Date.now(), prevenir }) {
  try {
    const ref = db.doc(DOCUMENT_PANNE);
    const r = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const avant = snap.exists ? snap.get('alerteLe') : null;
      const echec = { dernierEchecLe: Timestamp.fromMillis(maintenant), cause, echecs: FieldValue.increment(1), ...(avant ? {} : { debut: maintenant }) };
      if (avant && maintenant - avant.toMillis() < DELAI_ALERTE) { tx.set(ref, echec, { merge: true }); return null; }
      tx.set(ref, { ...echec, alerteLe: Timestamp.fromMillis(maintenant) }, { merge: true });
      return { avant };
    });
    if (!r) return 'deja';
    await prevenir('Codes SMS : OVH refuse l\'envoi',
      `Les codes de confirmation du numéro ne partent plus (${cause}). Vérifier le crédit SMS et les clés dans l'espace OVH, et le secret OVH_SMS. `
      + 'Les proches voient « Ce n\'est pas votre faute » avec « Réessayer », et ce SMS raté ne leur est pas compté.');
    return 'alerte';
  } catch (e) {
    return null;
  }
}

// Un SMS est parti : fin de la panne si Papote avait été prévenu (Tanguy, 29/12 : « au début et à la fin »).
async function noterRetourSms(db, { maintenant = Date.now(), prevenir }) {
  try {
    const ref = db.doc(DOCUMENT_PANNE);
    const fin = await db.runTransaction(async (tx) => {
      const d = (await tx.get(ref)).data() || {};
      tx.set(ref, { dernierSuccesLe: Timestamp.fromMillis(maintenant), alerteLe: FieldValue.delete(), echecs: FieldValue.delete(), debut: FieldValue.delete() }, { merge: true });
      // Alerte d'avant cette version : pas de début noté, donc rien à raconter.
      return d.alerteLe && d.debut ? { echecs: d.echecs || 1, debut: d.debut, dernier: d.dernierEchecLe ? d.dernierEchecLe.toMillis() : maintenant } : null;
    });
    if (fin) await prevenir('C\'est revenu : les codes SMS', `Rien à faire. ${require('./services-externes').resumeFin(fin.echecs, fin.debut, fin.dernier)}`);
  } catch (e) { /* le SMS est parti : rien ne doit le faire passer pour un échec */ }
}

async function verifier({ db, uid, fid, code, maintenant = Date.now() }) {
  const refCode = db.doc(`codesTel/${uid}`);
  const propre = String(code || '').replace(/\D/g, '');
  // Dans une transaction (relecture 17/12) : des essais envoyés en rafale lisaient tous « 0 essai » avant la première
  // écriture, et la limite de 5 ne tenait plus. Ici chaque essai relit le compteur que le précédent a écrit.
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(refCode);
    if (!snap.exists) throw new HttpsError('failed-precondition', 'aucun');
    const c = snap.data();
    if (c.expireLe && c.expireLe.toMillis() < maintenant) throw new HttpsError('deadline-exceeded', 'expire');
    if ((c.essais || 0) >= ESSAIS) throw new HttpsError('resource-exhausted', 'trop');
    if (propre.length !== 6 || empreinte(uid, propre) !== c.empreinte) {
      tx.update(refCode, { essais: (c.essais || 0) + 1 });
      return { ok: false, restants: Math.max(0, ESSAIS - (c.essais || 0) - 1) };
    }
    const actif = await membreActif(db, fid, uid, (r) => tx.get(r));
    if (actif) {
      // Pris entre-temps par un autre proche : refusé, rien n'est écrit.
      const pris = await prisPar(db, fid, uid, c.tel, (q) => tx.get(q));
      if (pris) throw new HttpsError('already-exists', pris);
    }
    const telephone = espace(c.tel);
    tx.set(db.doc(`telVerifies/${uid}`), { tel: c.tel, le: Timestamp.fromMillis(maintenant) });
    if (actif) {
      tx.update(db.doc(`families/${fid}/members/${uid}`), {
        telephone, telephoneVerifieLe: Timestamp.fromMillis(maintenant),
        telephoneAVerifier: FieldValue.delete(), telephoneGraceLe: FieldValue.delete(), telephoneCodeLe: FieldValue.delete(),
      });
      tx.update(db.doc(`families/${fid}`), { rev: FieldValue.increment(1) });
    }
    tx.delete(refCode);
    return { ok: true, telephone };
  });
}

// Proches inscrits avant le 17/12 (numéro jamais vérifié) : leur numéro est GARDÉ et marche toujours (Tanguy 17/12 :
// « il ne faut pas qu'il perde le numéro ») ; l'appli leur montre « Confirmez votre numéro » jusqu'au code, sans
// date limite (famille.js, telEnGrace). Rien à faire côté serveur.

module.exports = {
  DOCUMENT_PANNE, noterPanneSms, causeSms, demander, verifier, envoyeurOvh, soldeOvh, texteSms, SMS_PAR_NUMERO_JOUR, SMS_PAR_JOUR_MIN, plafondDuJour, seuilAlerte, lienFamille, ATTENTE_MS, empreinte, espace, VALIDITE_MS, ESSAIS, CODES_PAR_JOUR };
