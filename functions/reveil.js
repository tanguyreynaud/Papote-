// Réveil des tablettes par notification push, à la place d'une écoute Firestore ouverte en permanence
// dans la page de la tablette (≈ 100 Mo par mois sur la carte SIM, mesuré le 28/10).
//
//   reveilAppel    un proche appelle (families/{fid}/calls créé par un téléphone) : { type: 'appel', id }
//   reveilOrdre    test du son demandé par le téléphone (commands créé) : { type: 'ordre', id }
//   reveilFamille  la fiche de la famille change (envoi, rappel, réglage…) : { type: 'famille' }
//   reveilMembres  la fiche d'un proche change (prénom, photo, numéro…) : families/{fid}.rev + 1, qui
//                  réveille par reveilFamille (la tablette ne relit les proches qu'au changement de rev)
//   reveilVersion  nouvelle version publiée (config/version) : { type: 'version' } à toutes les tablettes
//   reveilPing     auto-contrôle : la tablette écrit pingDemande dans son document de jetons, le serveur
//                  lui renvoie { type: 'ping' } ; sans ping reçu, la tablette garde son écoute en direct
//
// Jetons des tablettes : families/{fid}/members/{uid}/private/push = { tablette: [jeton] }, écrits par
// l'app Android de la tablette (Sync.ecrireJetonPush). Messages « data » seulement, priorité haute :
// l'app Android (Push.java) réveille la page ou la synchronisation. Une tablette sans jeton (ancienne
// version, services Google absents) garde son écoute en direct : rien à envoyer, rien de perdu.

// Déclencheurs coupés pendant une restauration (base.js, sansRestauration).
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten } = require('./base').declencheurs;
const { logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');

const { BASE_FIRESTORE, REGION_FIRESTORE, db: base } = require('./base');
const { multidiffusion, jetonsDuChamp, enTexte, perime } = require('./push');

const { vientDeDemarrer, suitUnDemarrage } = require('./chez-papote');

const TOPIC = 'tablettes';
const OPTIONS = { region: REGION_FIRESTORE, database: BASE_FIRESTORE, maxInstances: 5 };

// Jetons push des tablettes de la famille : [{ t, ref }].
async function jetonsTablettes(db, fid) {
  const membres = await db.collection(`families/${fid}/members`).where('role', '==', 'tablette').get();
  if (membres.empty) return [];
  const refs = membres.docs.map((m) => db.doc(`families/${fid}/members/${m.id}/private/push`));
  const docs = await db.getAll(...refs);
  // jetonsDuChamp : une liste ou un seul texte (les règles acceptent les deux), jamais autre chose ; sans doublon.
  return docs.flatMap((d, i) => (d.exists ? jetonsDuChamp(d.get('tablette')) : []).map((t) => ({ t, ref: refs[i] })));
}

// Envoie `data` aux tablettes de la famille ; oublie les jetons périmés. Renvoie le nombre atteint.
// `messagerie` : admin.messaging() (remplaçable dans les essais).
async function reveiller(db, fid, data, ttlSecondes = 60, messagerie = () => admin.messaging()) {
  return envoyerReveil(await jetonsTablettes(db, fid), data, ttlSecondes, messagerie);
}

// Réveil d'une tablette qui va sortir de sa famille (tablette-volee.js) : ses jetons sont lus maintenant, ils partent
// avec sa fiche ; l'envoi se fait après. Un jour : une tablette éteinte ou sans réseau relit ses ordres en revenant.
async function preparerReveil(db, fid, messagerie = () => admin.messaging()) {
  const jetons = await jetonsTablettes(db, fid);
  return () => envoyerReveil(jetons, { type: 'ordre' }, 86_400, messagerie);
}

async function envoyerReveil(jetons, data, ttlSecondes, messagerie) {
  if (!jetons.length) return 0;
  // Au plus quelques tablettes par famille : un seul paquet. Un nouvel essai si Google ne répond pas (push.js).
  const reponses = await multidiffusion(messagerie, {
    tokens: jetons.map((j) => j.t),
    data: enTexte(data),
    android: { priority: 'high', ttl: ttlSecondes * 1000, collapseKey: String(data.type) },
  });
  const perimes = jetons.filter((j, i) => perime((reponses[i] || {}).error));
  await Promise.all(perimes.map((j) => j.ref.update({ tablette: FieldValue.arrayRemove(j.t) }).catch(() => {})));
  return reponses.filter((r) => r && r.success).length;
}

// Un proche appelle la tablette (pas la tablette qui appelle : ces appels-là font sonner les téléphones).
exports.reveilAppel = onDocumentCreated({ ...OPTIONS, document: 'families/{fid}/calls/{cid}' }, async (event) => {
  const appel = event.data && event.data.data();
  if (!appel || appel.state !== 'ringing' || !appel.callerUid) return;
  const db = base();
  const { fid, cid } = event.params;
  const appelant = await db.doc(`families/${fid}/members/${appel.callerUid}`).get();
  if (appelant.get('role') === 'tablette') return;
  const n = await reveiller(db, fid, { type: 'appel', id: cid });
  logger.info('Réveil appel', { fid, cid, tablettes: n });
});

// Ordre d'un téléphone (test du son à l'installation).
exports.reveilOrdre = onDocumentCreated({ ...OPTIONS, document: 'families/{fid}/commands/{id}' }, async (event) => {
  const ordre = event.data && event.data.data();
  if (!ordre || ordre.state !== 'pending') return;
  const n = await reveiller(base(), event.params.fid, { type: 'ordre', id: event.params.id }, 120);
  logger.info('Réveil ordre', { fid: event.params.fid, id: event.params.id, tablettes: n });
});

// La fiche de la famille a changé (rev à chaque envoi, rappels, réglages, abonnement, nom…) : la
// tablette fait un tour de synchronisation. Le message tient 1 h et les suivants le remplacent : un
// réveil retardé par Android (28/10, vidéo de 18h54 jamais arrivée en 10 min) vaut mieux qu'un perdu.
exports.reveilFamille = onDocumentUpdated({ ...OPTIONS, document: 'families/{fid}' }, async (event) => {
  if (!event.data) return;
  const champs = changements(event.data.before.data(), event.data.after.data());
  if (!champs.length) return;
  // Nom de la famille (= nom de la tablette, Réglages de l'app) changé sans rev : les règles n'autorisent pas
  // name et rev dans la même écriture, et la tablette, qui relit name à chaque tour, ne le montre qu'au
  // changement de rev (Sync.java). On incrémente rev : ce nouveau changement réveille la tablette, une seule fois.
  if (doitAvancerRev(champs)) {
    await event.data.after.ref.update({ rev: FieldValue.increment(1) });
    logger.info('Réveil famille : rev avancé', { fid: event.params.fid, champs });
    return;
  }
  const n = await reveiller(base(), event.params.fid, { type: 'famille' }, 3600);
  // Toujours journalisé : « tablettes: 0 » = aucun jeton (ancienne version, jeton effacé), à distinguer
  // d'un message parti mais jamais arrivé (28/10 : vidéo envoyée, tablette pas réveillée).
  logger.info('Réveil famille', { fid: event.params.fid, champs, tablettes: n });
});

// Champs de la famille sans intérêt pour la tablette (comptes tenus par le serveur).
const SANS_INTERET = new Set(['nbProches', 'updatedAt']);
function changements(avant, apres) {
  const cles = new Set([...Object.keys(avant || {}), ...Object.keys(apres || {})]);
  return [...cles].filter((k) => !SANS_INTERET.has(k)
    && JSON.stringify((avant || {})[k]) !== JSON.stringify((apres || {})[k])).sort();
}
function aChange(avant, apres) {
  return changements(avant, apres).length > 0;
}

// Champs de la famille que la tablette ne montre qu'au changement de rev.
const AFFICHES_AU_REV = ['name'];
function doitAvancerRev(champs) {
  return !champs.includes('rev') && champs.some((k) => AFFICHES_AU_REV.includes(k));
}

// Champs d'un membre lus par la tablette (Sync.syncFamilyExtras : name, role, enTete, telephone, status, et face
// relue quand la fiche change). Liste fermée : les champs écrits par la tablette elle-même ou par le serveur
// (lastOnline, lastSeen, lastActive, battery, wifi, meteoVille, alerte*, recoitAppels…) ne comptent jamais,
// sinon chaque signe de vie de la tablette la réveillerait en boucle. genre n'est pas lu par la tablette.
const LUS_PAR_LA_TABLETTE = ['name', 'role', 'status', 'enTete', 'telephone', 'face'];
const estTablette = (m) => !!m && m.role === 'tablette';
// Vrai si la tablette doit relire les proches : un proche (pas une tablette) est arrivé, parti, ou a changé
// un champ lu. Une fiche de tablette ne compte pas (la tablette ne liste que les proches).
function membreAChange(avant, apres) {
  if (!avant && !apres) return false;
  if (estTablette(avant) && estTablette(apres)) return false;
  if (!avant || !apres) return !estTablette(avant || apres);
  return LUS_PAR_LA_TABLETTE.some((k) => JSON.stringify(avant[k]) !== JSON.stringify(apres[k]));
}

// La fiche d'un proche a changé (photo, prénom, numéro, arrivée, départ) : l'app ne touche pas rev pour ça
// (testeur 17/11 : nouvelle photo et nouveau prénom invisibles sur la tablette pendant 4 min, jusqu'au prochain
// envoi ou à la relecture de 6 h). rev + 1 sur la famille : reveilFamille réveille la tablette, qui relit les proches.
exports.reveilMembres = onDocumentWritten({ ...OPTIONS, document: 'families/{fid}/members/{uid}' }, async (event) => {
  if (!event.data) return;
  const avant = event.data.before.exists ? event.data.before.data() : null;
  const apres = event.data.after.exists ? event.data.after.data() : null;
  const { fid, uid } = event.params;
  // Une tablette vient de démarrer : premier allumage chez le client ? (chez-papote.js, statut « chez Papote »)
  // Ou donne signe de vie peu après : « Colis déposé » touché après l'allumage.
  if (vientDeDemarrer(avant, apres) || suitUnDemarrage(avant, apres)) {
    await require('./gestion').suivreChezPapote(fid)
      .catch((e) => logger.error(`Famille ${fid} : premier allumage non vu`, e && e.message));
  }
  if (!membreAChange(avant, apres)) return;
  try {
    await base().doc(`families/${fid}`).update({ rev: FieldValue.increment(1) });
    logger.info('Réveil membres : rev avancé', { fid, uid });
  } catch (e) {
    // Famille effacée (départ du dernier membre, purge) : rien à réveiller.
    if (e && (e.code === 5 || /NOT_FOUND/.test(e.message || ''))) return;
    throw e;
  }
});

// Nouvelle version publiée : toutes les tablettes (abonnées au sujet « tablettes » au démarrage).
exports.reveilVersion = onDocumentWritten({ ...OPTIONS, document: 'config/version' }, async () => {
  try {
    await admin.messaging().send({ topic: TOPIC, data: { type: 'version' }, android: { priority: 'high', ttl: 3600_000 } });
  } catch (e) {
    logger.warn('Réveil version', e && e.message);
  }
});

// Auto-contrôle du réveil : la tablette a écrit (ou réécrit) pingDemande dans son document de jetons.
exports.reveilPing = onDocumentWritten({ ...OPTIONS, document: 'families/{fid}/members/{uid}/private/push' }, async (event) => {
  const avant = event.data && event.data.before.exists ? event.data.before.data() : null;
  const apres = event.data && event.data.after.exists ? event.data.after.data() : null;
  if (!doitPinger(avant, apres)) return;
  try {
    const res = await admin.messaging().sendEachForMulticast({
      tokens: jetonsDuChamp(apres.tablette),
      data: { type: 'ping' },
      android: { priority: 'high', ttl: 120_000, collapseKey: 'ping' },
    });
    logger.info('Réveil ping', { fid: event.params.fid, uid: event.params.uid, ok: res.successCount, ko: res.failureCount });
  } catch (e) {
    logger.warn('Réveil ping', e && e.message);
  }
});

// pingDemande vient d'être écrit ou a changé, et il y a au moins un jeton de tablette.
function doitPinger(avant, apres) {
  if (!apres || !jetonsDuChamp(apres.tablette).length || apres.pingDemande == null) return false;
  const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v);
  return !avant || ms(avant.pingDemande) !== ms(apres.pingDemande);
}

module.exports.jetonsTablettes = jetonsTablettes;
module.exports.doitPinger = doitPinger;
module.exports.reveiller = reveiller;
module.exports.preparerReveil = preparerReveil;
module.exports.aChange = aChange;
module.exports.changements = changements;
module.exports.membreAChange = membreAChange;
module.exports.doitAvancerRev = doitAvancerRev;
