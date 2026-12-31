// Appels de la tablette vers la famille : faire sonner le téléphone du proche, même app fermée.
//
//   appelsSonnerie  appel créé par la tablette : notification push « Mamie vous appelle »
//   appelsManques   l'appel de la tablette s'arrête sans réponse : « Appel manqué de Mamie » ;
//                   s'il a été décroché, les autres téléphones arrêtent de sonner (« fin »)
//                   et à la fin de tout appel (décroché ou non), ses adresses IP sont effacées (menage.js)
//   jetonAppelNatif connexion de l'écran d'appel de l'app Android (voir envoyerConnexions)
//                   SOS (bouton « SOS famille ») : « SOS : Mamie vous appelle » ; sans réponse au
//                   2e essai, « Mamie a appuyé sur SOS » à toute la famille
//   refuserAppel    « Refuser » sur l'app Android (pas connectée à Firebase) : l'appel s'arrête pour
//                   la tablette, prouvé par le jeton d'appel reçu avec la sonnerie
//
// Jetons des téléphones : families/{fid}/members/{uid}/private/push (voir push.js).
// Messages « data » seulement : web/sw.js ou l'app Android (telephone/) les affichent.

// Déclencheurs coupés pendant une restauration (base.js, sansRestauration).
const { onDocumentCreated, onDocumentUpdated } = require('./base').declencheurs;
const { logger } = require('firebase-functions/v2');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

const { defineSecret, defineString } = require('firebase-functions/params');
const { BASE_FIRESTORE, REGION_FIRESTORE, db: base } = require('./base');
const { envoyer } = require('./push');
const mail = require('./mail');
const journal = require('./journal-alertes');
const menage = require('./menage');
const sessions = require('./sessions');
const { FORMULE_BOX } = require('./abonnement');

// Appel ou SOS qui ne fait sonner aucun téléphone (D1, Tanguy 2026-10-27) : tous les proches le savent par
// e-mail (mêmes réglages que index.js ; en simulation, l'envoi lui-même, mail.expedier, est remplacé).
const MAIL_SMTP = defineString('MAIL_SMTP', { default: 'smtp.gmail.com:465:' });
const MAIL_EXPEDITEUR = defineString('MAIL_EXPEDITEUR', { default: '' });
const MAIL_MOT_DE_PASSE = defineSecret('MAIL_MOT_DE_PASSE');
const APPLI = 'https://app.mapapote.fr/';

// Un appel ordinaire : un seul e-mail par proche toutes les 12 h (Tanguy, 14/12 : les e-mails trop rapprochés dérangent ;
// avant, Mamie qui réessayait trois fois de suite faisait partir trois fois le même e-mail à chaque proche). Le SOS, lui,
// part toujours. Noté dans limites/appel-sans-telephone-{fid}-{uid} (serveur seulement), avant l'envoi : un e-mail manqué
// vaut mieux qu'un doublon, et l'appel suivant après 12 h réécrit. Base illisible : l'e-mail part.
const ECART_SANS_TELEPHONE_MS = 12 * 3600e3;
async function pasEncorePrevenus(db, fid, uids, maintenant = Date.now()) {
  const garder = [];
  for (const uid of uids) {
    try {
      const ref = db.doc(`limites/appel-sans-telephone-${fid}-${uid}`);
      const snap = await ref.get();
      const le = snap.exists ? snap.get('le') : null;
      const avant = le && typeof le.toMillis === 'function' ? le.toMillis() : Number(le) || 0;
      if (avant && maintenant - avant < ECART_SANS_TELEPHONE_MS) continue;
      await ref.set({ le: new Date(maintenant), expireLe: new Date(maintenant + 2 * ECART_SANS_TELEPHONE_MS) });
    } catch (e) {
      logger.warn(`Famille ${fid} : écart des e-mails « aucun téléphone n'a sonné » illisible`, e && e.message);
    }
    garder.push(uid);
  }
  return garder;
}

async function prevenirSansTelephone(db, fid, uids, { nom, sos }) {
  if (!sos) {
    const restants = await pasEncorePrevenus(db, fid, uids);
    if (restants.length < uids.length) logger.info(`Famille ${fid} : appel sans téléphone joignable, ${uids.length - restants.length} proche(s) déjà prévenu(s) il y a moins de 12 h`);
    if (!restants.length) return;
    uids = restants;
  }
  const fiches = uids.length ? await db.getAll(...uids.map((uid) => db.doc(`families/${fid}/members/${uid}`))) : [];
  const emails = [...new Set(fiches.map((m) => m.exists && m.get('email')).filter(Boolean).map((e) => String(e).toLowerCase()))];
  logger.warn(`Famille ${fid} : ${sos ? 'SOS' : 'appel'} de la tablette sans aucun téléphone joignable, ${emails.length} e-mail(s)`);
  // Offre sur la box : pas de carte SIM. Une lecture ratée ne doit jamais retenir l'alerte : l'e-mail part quand même.
  const surBox = await db.doc(`families/${fid}`).get().then((f) => f.get('abonnement.formule') === FORMULE_BOX, () => false);
  const contenu = mail.appelSansTelephone({ nom, sos, lien: APPLI, surBox });
  const envois = emails.map((a) => mail.envoyer({
    smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a, contenu,
  }));
  (await Promise.allSettled(envois)).filter((r) => r.status === 'rejected')
    .forEach((r) => logger.error(`Famille ${fid} : e-mail « aucun téléphone n'a sonné » non parti`, r.reason));
}

// SOS d'une tablette alors qu'aucun proche n'est encore dans la famille (M6, Tanguy 12/11) : celui qui a payé et
// Papote le savent par e-mail, une fois par SOS (1er essai). Plus rien sinon : personne ne pouvait sonner.
const EMAIL_PAPOTE = 'contact@mapapote.fr';
async function sosSansProche(db, fid, appel) {
  const [tablette, fam] = await Promise.all([
    db.doc(`families/${fid}/members/${appel.callerUid}`).get(), db.doc(`families/${fid}`).get(),
  ]);
  if (!tablette.exists || tablette.get('role') !== 'tablette' || !fam.exists) return;
  if (require('./chez-papote').estChezPapote(fam.data(), appel.callerUid, tablette.data())) return;
  const nom = fam.get('nomAChoisir') ? null : (fam.get('name') || null);
  const reglages = { smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value() };
  const envois = [];
  const payeur = fam.get('proprietaireEmail');
  if (payeur) envois.push(mail.envoyer({ ...reglages, a: String(payeur).toLowerCase(), contenu: mail.sosSansProche({ nom, lien: APPLI }) }));
  envois.push(mail.envoyer({ ...reglages, a: EMAIL_PAPOTE, contenu: mail.alerteAdmin({
    titre: `SOS sans aucun proche dans la famille${nom ? ` ${mail.deOuD(nom)}${nom}` : ''}`,
    detail: `La tablette a envoyé un SOS, mais personne n'est encore entré dans l'appli : personne n'a été appelé.${payeur ? ` Celui qui a payé (${payeur}) a reçu un e-mail.` : ''} Appelez le client.`,
    commande: (fam.get('installation') || {}).commande || null,
  }) }));
  logger.warn(`Famille ${fid} : SOS sans aucun proche, ${envois.length} e-mail(s)`);
  (await Promise.allSettled(envois)).filter((r) => r.status === 'rejected')
    .forEach((r) => logger.error(`Famille ${fid} : e-mail « SOS sans proche » non parti`, r.reason));
}

const DOC = 'families/{fid}/calls/{cid}';

// L'appel vient-il d'une tablette de la famille ? Renvoie les proches à prévenir.
async function destinataires(db, fid, appel) {
  const [membres, fam] = await Promise.all([db.collection(`families/${fid}/members`).get(), db.doc(`families/${fid}`).get()]);
  const appelant = membres.docs.find((m) => m.id === appel.callerUid);
  if (!appelant || appelant.get('role') !== 'tablette') return [];
  // Essai pendant la préparation du colis ou une réparation : aucun téléphone ne sonne.
  if (fam.exists && require('./chez-papote').estChezPapote(fam.data(), appelant.id, appelant.data())) return [];
  return membres.docs
    .filter((m) => m.get('role') === 'famille' && m.get('status') !== 'pending')
    .filter((m) => !appel.calleeUid || m.id === appel.calleeUid)
    .map((m) => m.id);
}

// Bouton SOS de la tablette : toute la famille, calleeName 'SOS' (1er essai) ou 'SOS 2' (2e essai).
// Pas de champ à part : les règles Firestore des appels restent les mêmes.
// Champ des données FCM d'un SOS (« appel » des deux essais, « alerte » personne n'a répondu) : urgence = 'sos'.
const URGENCE_SOS = 'sos';

function essaiSos(appel) {
  if (appel.calleeUid) return 0;
  if (appel.calleeName === 'SOS') return 1;
  return appel.calleeName === 'SOS 2' ? 2 : 0;
}

// Heure de l'appui sur SOS (ms) : création du 1er essai (calleeName 'SOS') de la même tablette, le plus récent avant ce
// 2e essai et au plus 10 min avant (la tablette relance aussitôt). Repli : début du 2e essai, puis l'heure actuelle.
const MS = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : null);
async function heureAppuiSos(db, fid, essai2) {
  const debut2 = MS(essai2.createdAt);
  try {
    if (essai2.callerUid && debut2) {
      // Deux égalités seulement : pas d'index composé ; peu de SOS par tablette (ménage à 90 jours).
      const snap = await db.collection(`families/${fid}/calls`).where('callerUid', '==', essai2.callerUid)
        .where('calleeName', '==', 'SOS').select('createdAt').get();
      const avant = snap.docs.map((d) => MS(d.get('createdAt'))).filter((t) => t && t <= debut2 && debut2 - t <= 10 * 60_000);
      if (avant.length) return Math.max(...avant);
    }
  } catch (e) {
    logger.warn(`SOS : heure du 1er essai illisible (${fid})`, e.message);
  }
  return debut2 || Date.now();
}

// Une notification web ne sonne qu'une fois : on la renvoie toutes les 12 s tant que la tablette
// sonne (même étiquette, « renotify » refait sonner et vibrer), comme une sonnerie qui insiste.
const REPRISES = 4;
const INTERVALLE_MS = 12_000;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

exports.appelsSonnerie = onDocumentCreated({ document: DOC, region: REGION_FIRESTORE, database: BASE_FIRESTORE, timeoutSeconds: 90, secrets: [MAIL_MOT_DE_PASSE] }, async (event) => {
  const appel = event.data.data();
  if (!appel || appel.state !== 'ringing') return;
  const db = base();
  const { fid, cid } = event.params;
  const uids = await destinataires(db, fid, appel);
  if (!uids.length) {
    if (essaiSos(appel) === 1) await sosSansProche(db, fid, appel);
    return;
  }
  // Jeton d'appel : seul un téléphone qui a reçu la sonnerie peut refuser sans se connecter.
  const jeton = require('node:crypto').randomBytes(16).toString('hex');
  await event.data.ref.collection('prive').doc('refus').set({ jeton });
  const nom = String(appel.callerName || 'Mamie');
  const data = { type: 'appel', cid, fid, jeton, nom: essaiSos(appel) ? `SOS : ${nom}` : nom };
  // A47 : marqueur clair d'un SOS (1er et 2e essai), lu par l'appli Android pour sonner en urgence. Jamais sur un
  // appel ordinaire. Seule une tablette de la famille peut le déclencher (destinataires, règles Firestore).
  if (essaiSos(appel)) data.urgence = URGENCE_SOS;
  // Service de notifications en panne (push.js a déjà réessayé une fois) : avant, la fonction s'arrêtait là, sans
  // e-mail de secours ni nouvelle sonnerie. Maintenant c'est compté comme « aucun téléphone n'a sonné » (e-mail aux
  // proches), et les reprises ci-dessous retentent sur TOUS les téléphones tant qu'aucune sonnerie n'est partie.
  let panne = false;
  const n = await envoyer(db, fid, uids, data, 45).catch((e) => {
    panne = true;
    logger.error(`Appel ${cid} : notifications en panne, sonnerie non partie`, e && e.message);
    return 0;
  });
  logger.info(`Appel ${cid} : ${n} téléphone(s) prévenu(s)`);
  if (essaiSos(appel) === 1) await journal.noter(db, { genre: 'sos', fid, tablette: appel.callerUid, telephones: n });
  if (n === 0 && essaiSos(appel) !== 2) await journal.noter(db, { genre: 'sans-telephone', fid, tablette: appel.callerUid, telephones: 0 });
  // Personne ne sonne : les proches le savent par e-mail, au 1er essai seulement (le 2e essai du SOS suit de près).
  if (n === 0 && essaiSos(appel) !== 2) await prevenirSansTelephone(db, fid, uids, { nom, sos: essaiSos(appel) > 0 });
  if (n > 0) await envoyerConnexions(db, fid, cid, uids);
  for (let i = 0; i < REPRISES; i++) {
    await attendre(INTERVALLE_MS);
    const cur = await event.data.ref.get();
    if (!cur.exists || cur.get('state') !== 'ringing') return;
    try {
      const m = await envoyer(db, fid, uids, data, 20, panne ? {} : { websSeulement: true });
      if (panne && m > 0) {
        panne = false;
        logger.info(`Appel ${cid} : sonnerie partie à la reprise ${i + 1}, ${m} téléphone(s)`);
        await envoyerConnexions(db, fid, cid, uids);
      }
    } catch (e) {
      // Une reprise ratée n'empêche pas les suivantes.
      logger.warn(`Appel ${cid} : reprise ${i + 1} de la sonnerie non partie`, e && e.message);
    }
  }
});

// L'app Android passe l'appel dans son propre écran (micro gardé en arrière-plan, comme un vrai
// appel) : elle s'y connecte au compte du proche avec ce jeton de connexion Firebase, envoyé juste
// après la sonnerie pour ne pas la retarder. Valable une heure, seulement vers ses téléphones.
async function envoyerConnexions(db, fid, cid, uids) {
  await Promise.all(uids.map(async (uid) => {
    try {
      if (!await sessions.compteOuvert(getAuth(), uid)) return;
      const connexion = await getAuth().createCustomToken(uid);
      await envoyer(db, fid, [uid], { type: 'connexion', cid, connexion }, 45, { natifsSeulement: true });
    } catch (e) {
      logger.warn(`Appel ${cid} : jeton de connexion impossible pour ${uid}`, e.message);
    }
  }));
}

// Même jeton, pour un appel lancé depuis l'app Android (bouton Appel vidéo de l'app famille). Seulement pour une
// connexion encore ouverte d'un compte à l'adresse prouvée (sessions.js) ; sinon null, et l'appel reste dans la page.
exports.jetonAppelNatif = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const { uid, token } = request.auth;
  if (!await sessions.compteOuvert(getAuth(), uid, token || {})) return { connexion: null };
  return { connexion: await getAuth().createCustomToken(uid) };
});

exports.appelsManques = onDocumentUpdated({ document: DOC, region: REGION_FIRESTORE, database: BASE_FIRESTORE, secrets: [MAIL_MOT_DE_PASSE] }, async (event) => {
  const avant = event.data.before.data();
  const apres = event.data.after.data();
  // Appel fini (décroché ou non) : ses adresses IP sont effacées tout de suite (A26, menage.js). Une erreur est
  // journalisée sans empêcher « Appel manqué » ; le ménage des 90 jours efface l'appel entier plus tard.
  if (menage.vientDeFinir(avant, apres)) {
    try {
      await menage.effacerTracesAppel(event.data.after.ref, apres);
    } catch (e) {
      logger.error(`Appel ${event.params.cid} : adresses IP non effacées`, e);
    }
  }
  if (!avant || !apres || avant.state !== 'ringing' || apres.state === 'ringing') return;
  const db = base();
  const { fid, cid } = event.params;
  const uids = await destinataires(db, fid, apres);
  if (!uids.length) return;
  const sos = essaiSos(apres);
  const nom = String(apres.callerName || 'Mamie');
  if (sos && ['missed', 'declined'].includes(apres.state) && !apres.answer) {
    // 1er essai sans réponse : la tablette rappelle tout de suite, rien à dire. Au 2e, l'alerte.
    if (sos === 2) {
      // fid + quand (heure de l'appui sur SOS, en ms) : toucher la notification ouvre l'app famille sur la bonne famille,
      // avec la fenêtre « <Prénom> a appuyé sur SOS » et « Rappeler » (Tanguy, 20/11 : avant, on arrivait juste sur l'accueil).
      const quand = await heureAppuiSos(db, fid, apres);
      // Notifications en panne : l'alerte part quand même par e-mail (n = 0), au lieu de se perdre avec l'erreur.
      const n = await envoyer(db, fid, uids, { type: 'alerte', urgence: URGENCE_SOS, fid, quand: String(quand), titre: `${nom} a appuyé sur SOS`, texte: "Personne n'a pu répondre. Rappelez dès que possible." }, 24 * 3600)
        .catch((e) => { logger.error(`SOS ${cid} : notifications en panne, alerte par e-mail`, e && e.message); return 0; });
      logger.warn(`SOS ${cid} : personne n'a répondu, famille alertée`);
      await journal.noter(db, { genre: 'sos-sans-reponse', fid, tablette: apres.callerUid, telephones: n });
      if (n === 0) await prevenirSansTelephone(db, fid, uids, { nom, sos: true });
    }
  } else if (['missed', 'ended', 'declined'].includes(apres.state) && !apres.answer) {
    // fid : « Rappeler » ouvre la bonne famille (un proche peut en avoir deux ; passe notifications, 10/12).
    const n = await envoyer(db, fid, uids, { type: 'manque', cid, fid, nom }, 24 * 3600);
    await journal.noter(db, { genre: 'appel-manque', fid, tablette: apres.callerUid, telephones: n });
  } else {
    // Quelqu'un a décroché : les autres téléphones (app Android) arrêtent de sonner.
    await envoyer(db, fid, uids, { type: 'fin', cid }, 60, { natifsSeulement: true });
    // Navigateurs (passe notifications, 10/12) : « X vous appelle » y restait affichée jusqu'à ce qu'on la touche,
    // longtemps après l'appel. Elle est remplacée, sans bruit, par « Un autre proche a répondu » (web/sw.js). Pas chez
    // celui qui a répondu. Une erreur ici ne compte pas : l'appel est déjà pris.
    const repondant = apres.answer && apres.answer.uid;
    const autres = repondant ? uids.filter((u) => u !== repondant) : [];
    if (autres.length) {
      // titre et texte (relecture du lot v) : un téléphone dont l'appli n'a pas encore pris la nouvelle version ne connaît
      // pas « fin » ; sans eux il affichait une notification vide « Papote ». Il affiche au moins la même phrase.
      await envoyer(db, fid, autres, { type: 'fin', cid, fid, nom, titre: `Appel de ${nom}`, texte: 'Un autre proche a répondu.' }, 60, { navigateursSeulement: true })
        .catch((e) => logger.warn(`Appel ${cid} : fin non envoyée aux navigateurs`, e && e.message));
    }
  }
});

// POST { fid, cid, jeton } depuis l'app Android : même effet que « Refuser » dans l'app famille
// (declineIncoming) : la tablette affiche aussitôt que personne n'a pu répondre.
const ID = /^[A-Za-z0-9_-]{1,64}$/;

exports.refuserAppel = onRequest({ maxInstances: 2 }, async (req, res) => {
  const { fid, cid, jeton } = req.body || {};
  if (req.method !== 'POST' || !ID.test(String(fid)) || !ID.test(String(cid)) || typeof jeton !== 'string') {
    res.status(400).send('');
    return;
  }
  const db = base();
  const ref = db.doc(`families/${fid}/calls/${cid}`);
  const refus = await ref.collection('prive').doc('refus').get();
  if (!refus.exists || refus.get('jeton') !== jeton) {
    res.status(403).send('');
    return;
  }
  await db.runTransaction(async (t) => {
    const appel = await t.get(ref);
    if (appel.exists && appel.get('state') === 'ringing') {
      t.update(ref, { state: 'declined', endedAt: FieldValue.serverTimestamp() });
    }
  });
  res.status(204).send('');
});

// ---------- Relevé des appels qui échouent ----------
// incidentAppel : la tablette ou l'app famille signale un appel raté (raison, détail, appel).
// Gardé dans incidentsAppels pour le tableau de bord, et dans les journaux des fonctions.

const texte = (v, max) => String(v == null ? '' : v).slice(0, max);

// Plafond par compte et par jour : les comptes anonymes se créent librement, ce relevé ne doit pas
// pouvoir remplir la base. Au-delà, l'incident n'est plus que dans les journaux.
const INCIDENTS_PAR_JOUR = 50;

exports.incidentAppel = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const d = request.data || {};
  const jour = new Date(Date.now()).toISOString().slice(0, 10);
  const limite = base().doc(`limites/incidents-${request.auth.uid}`);
  const n = await base().runTransaction(async (t) => {
    const s = await t.get(limite);
    const deja = s.exists && s.get('jour') === jour ? s.get('n') : 0;
    if (deja < INCIDENTS_PAR_JOUR) t.set(limite, { jour, n: deja + 1 });
    return deja;
  });
  const incident = {
    uid: request.auth.uid,
    cote: d.cote === 'tablette' ? 'tablette' : 'famille',
    raison: texte(d.raison, 60) || 'inconnue',
    detail: texte(d.detail, 300),
    cid: d.cid ? texte(d.cid, 64) : null,
    relais: d.relais === true,
    navigateur: texte(d.navigateur, 200),
    le: FieldValue.serverTimestamp(),
  };
  logger.warn(`Appel raté (${incident.cote}) : ${incident.raison} ${incident.detail}`, { uid: incident.uid, cid: incident.cid, relais: incident.relais });
  if (n >= INCIDENTS_PAR_JOUR) return { ok: true };
  await base().collection('incidentsAppels').add(incident);
  return { ok: true };
});
