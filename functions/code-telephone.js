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
// Le code n'est gardé que haché, dans codesTel/{fid}_{uid}, que personne ne lit (aucune règle) : le proche ne peut pas
// le retrouver sans le SMS. 5 essais par code, 5 codes par jour et par proche (comptés dans une transaction).

const crypto = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { telNormalise } = require('./tel-unique');

const VALIDITE_MS = 24 * 3600 * 1000; // 24 h, 5 essais, 5 codes par jour (Tanguy, 17/12)
const ATTENTE_MS = 60 * 1000; // « Renvoyer un code » : au moins une minute entre deux SMS (Tanguy, 17/12)
const EXPEDITEUR = 'Papote';
const texteSms = (code, nomFamille) => `Papote : votre code est ${code.slice(0, 3)} ${code.slice(3)}. Il confirme votre numéro`
  + `${nomFamille ? ` pour la tablette de ${nomFamille}` : ''}.`;

// Envoi réel par l'API SMS d'OVH (choix de Tanguy 17/12, recharge automatique du crédit chez OVH). Clés dans le
// secret OVH_SMS, un JSON { ak, as, ck, compte } : clé d'application, secret d'application, clé du client, et nom du
// compte SMS (« sms-ab12345-1 »). Requête signée comme le demande OVH : "$1$" + sha1(as+ck+méthode+url+corps+heure).
function envoyeurOvh(cles, fetchFn = fetch, heure = () => Math.round(Date.now() / 1000)) {
  return async (t, texte) => {
    const { ak, as, ck, compte } = typeof cles === 'string' ? JSON.parse(cles) : cles;
    const url = `https://eu.api.ovh.com/1.0/sms/${encodeURIComponent(compte)}/jobs`;
    const corps = JSON.stringify({ message: texte, receivers: [`+33${t.slice(1)}`], sender: EXPEDITEUR,
      senderForResponse: false, noStopClause: true, priority: 'high', charset: 'UTF-8', coding: '8bit' });
    const ts = String(heure());
    const signature = '$1$' + crypto.createHash('sha1').update([as, ck, 'POST', url, corps, ts].join('+')).digest('hex');
    const r = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Ovh-Application': ak, 'X-Ovh-Consumer': ck,
        'X-Ovh-Timestamp': ts, 'X-Ovh-Signature': signature },
      body: corps,
    });
    if (!r.ok) throw new Error(`OVH SMS ${r.status}`);
    const rep = await r.json().catch(() => ({}));
    if (rep.invalidReceivers && rep.invalidReceivers.length) throw new Error('OVH SMS numéro refusé');
  };
}
const ESSAIS = 5;
const CODES_PAR_JOUR = 5;

// « 0612345678 » → « 06 12 34 56 78 » : la forme de members/{uid}.telephone (firestore.rules, telephoneValide).
const espace = (t) => t.replace(/(\d{2})(?=\d)/g, '$1 ');
const empreinte = (uid, code) => crypto.createHash('sha256').update(`${uid}:${code}`).digest('hex');
const jourDe = (ms) => new Date(ms).toISOString().slice(0, 10);

async function membreDe(db, fid, uid) {
  if (typeof fid !== 'string' || !fid || fid.includes('/')) throw new HttpsError('invalid-argument', 'Famille manquante.');
  const [famille, membre] = await Promise.all([db.doc(`families/${fid}`).get(), db.doc(`families/${fid}/members/${uid}`).get()]);
  if (!famille.exists || !membre.exists) throw new HttpsError('permission-denied', 'Vous ne faites pas partie de cette famille.');
  const m = membre.data();
  if (m.role === 'tablette' || (m.status && m.status !== 'active')) throw new HttpsError('permission-denied', 'Vous ne faites pas partie de cette famille.');
  return { famille: famille.data(), membre: m };
}

// Prénom de l'autre proche qui a déjà ce numéro, sinon ''. Seul un numéro en service (telephone) compte : un numéro
// seulement « à vérifier » chez un autre (faute de frappe jamais confirmée) ne doit pas bloquer son vrai titulaire ;
// le premier qui tape le bon code l'emporte, l'autre est refusé à la vérification.
async function prisPar(db, fid, uid, t, lire = (q) => q.get()) {
  const snap = await lire(db.collection(`families/${fid}/members`));
  const autre = snap.docs.find((d) => d.id !== uid && d.get('role') !== 'tablette' && telNormalise(d.get('telephone')) === t);
  return autre ? (String(autre.get('name') || '').trim() || 'quelqu\'un d\'autre') : '';
}

async function demander({ db, uid, fid, tel, envoyerSms, maintenant = Date.now(), tirer = () => crypto.randomInt(0, 1000000) }) {
  const { famille } = await membreDe(db, fid, uid);
  if (famille.abonnement && famille.abonnement.statut === 'resilie') {
    throw new HttpsError('failed-precondition', 'L\'abonnement Papote est arrêté.');
  }
  const t = telNormalise(tel);
  if (!t) throw new HttpsError('invalid-argument', 'Numéro de portable français attendu (06 ou 07).');
  const pris = await prisPar(db, fid, uid, t);
  if (pris) throw new HttpsError('already-exists', pris);
  const refCode = db.doc(`codesTel/${fid}_${uid}`);
  const code = String(tirer()).padStart(6, '0');
  const jour = jourDe(maintenant);
  // Dans une transaction : deux demandes en même temps ne dépassent jamais 5 codes par jour ni un SMS par minute.
  await db.runTransaction(async (tx) => {
    const avant = await tx.get(refCode);
    const a = avant.exists ? avant.data() : {};
    if (a.envoyeLe && a.envoyeLe.toMillis() + ATTENTE_MS > maintenant) {
      throw new HttpsError('unavailable', 'attendre', { secondes: Math.ceil((a.envoyeLe.toMillis() + ATTENTE_MS - maintenant) / 1000) });
    }
    const n = a.jour === jour ? (a.n || 0) : 0;
    if (n >= CODES_PAR_JOUR) throw new HttpsError('resource-exhausted', 'Trop de codes demandés aujourd\'hui. Réessayez demain.');
    tx.set(refCode, { fid, uid, tel: t, empreinte: empreinte(uid, code), essais: 0, expireLe: Timestamp.fromMillis(maintenant + VALIDITE_MS),
      envoyeLe: Timestamp.fromMillis(maintenant), jour, n: n + 1 });
    // telephoneCodeLe : un code a vraiment été demandé pour ce numéro (l'appli montre alors le champ du code ; sans
    // lui, numéro mis de côté après les 14 jours, elle montre « Recevoir le code »).
    tx.update(db.doc(`families/${fid}/members/${uid}`), { telephoneAVerifier: espace(t), telephoneCodeLe: Timestamp.fromMillis(maintenant) });
  });
  try {
    await envoyerSms(t, texteSms(code, String(famille.name || '').trim()));
  } catch (e) {
    // SMS pas parti : la minute d'attente est rendue, le proche peut réessayer tout de suite.
    await refCode.update({ envoyeLe: FieldValue.delete() }).catch(() => {});
    throw new HttpsError('internal', 'sms', { cause: String(e && e.message || e) });
  }
  return { envoye: true };
}

async function verifier({ db, uid, fid, code, maintenant = Date.now() }) {
  await membreDe(db, fid, uid);
  const refCode = db.doc(`codesTel/${fid}_${uid}`);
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
    // Pris entre-temps par un autre proche : refusé, rien n'est écrit.
    const pris = await prisPar(db, fid, uid, c.tel, (q) => tx.get(q));
    if (pris) throw new HttpsError('already-exists', pris);
    const telephone = espace(c.tel);
    tx.update(db.doc(`families/${fid}/members/${uid}`), {
      telephone, telephoneVerifieLe: Timestamp.fromMillis(maintenant),
      telephoneAVerifier: FieldValue.delete(), telephoneGraceLe: FieldValue.delete(), telephoneCodeLe: FieldValue.delete(),
    });
    tx.delete(refCode);
    tx.update(db.doc(`families/${fid}`), { rev: FieldValue.increment(1) });
    return { ok: true, telephone };
  });
}

// Proches inscrits avant le 17/12 (numéro jamais vérifié) : leur numéro est GARDÉ et marche toujours (Tanguy 17/12 :
// « il ne faut pas qu'il perde le numéro ») ; l'appli leur montre « Confirmez votre numéro » jusqu'au code, sans
// date limite (famille.js, telEnGrace). Rien à faire côté serveur.

module.exports = { demander, verifier, envoyeurOvh, texteSms, ATTENTE_MS, empreinte, espace, VALIDITE_MS, ESSAIS, CODES_PAR_JOUR };
