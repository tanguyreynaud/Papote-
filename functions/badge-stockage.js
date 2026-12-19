// Badge « stockage » sur le compte de chaque proche (19/12) : les règles de Storage ne savent lire que la base
// Firestore (default) (doc Firebase : « Storage Rules can only access documents from the default Cloud Firestore
// database »). Or les familles sont dans la base nommée « europe » : firestore.exists(/databases/europe/…) dans
// storage-eu.rules ne pouvait jamais répondre oui, et TOUT envoi d'un proche vers Storage était refusé
// (storage/unauthorized, relevé d'Emmanuel du 19/12) ; seul l'admin passait (badge admin). L'appli se rabattait sur
// le chemin de secours (photo par la base, une photo par envoi), d'où les envois découpés.
//
// Le serveur écrit donc sur le compte (custom claims, lus par les règles dans request.auth.token) :
//   stk = { m: [fid…]  familles dont il est membre actif (lire, effacer ses fichiers)
//           e: [fid…]  parmi elles, celles où il peut déposer (abonnement en cours, comme abonnementOk des règles)
//           r: [fid…]  parmi elles, celles où il est responsable (effacer tout fichier) }
// Les autres badges du compte (admin…) sont gardés tels quels.
//
// Quand :
//   badgeMembre    une fiche membre est créée, modifiée ou effacée (entrée, demande acceptée, départ, retrait) ;
//   badgeFamille   l'abonnement, l'installation, le propriétaire ou les responsables d'une famille changent ;
//   badgeStockage  l'appli le demande (onCall) quand son jeton n'a pas encore le badge de la famille ouverte : elle
//                  rafraîchit ensuite son jeton (getIdToken(true)). Rattrape aussi les comptes d'avant ce badge.
// Un badge retiré reste valable jusqu'au prochain jeton du téléphone (une heure au plus) : accepté (19/12).

const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions/v2');
const { onDocumentWritten, onDocumentUpdated } = require('./base').declencheurs;
const { db: base, BASE_FIRESTORE, REGION_FIRESTORE } = require('./base');

// Même liste que abonnementOk (firestore.rules et storage-eu.rules).
const STATUTS_OK = ['offert', 'actif', 'impaye', 'installation'];
const STATUTS_FERMES = ['aucun', 'suspendu', 'resilie'];

function abonnementOk(fam) {
  const abo = fam && fam.abonnement != null ? fam.abonnement : null;
  if (abo == null) return true;
  const statut = typeof abo.statut === 'string' ? abo.statut : '';
  if (STATUTS_OK.includes(statut)) return true;
  const etape = fam.installation && typeof fam.installation.etape === 'string' ? fam.installation.etape : 'fini';
  return etape !== 'fini' && !STATUTS_FERMES.includes(statut);
}

function responsable(fam, uid) {
  return !!fam && (fam.createdBy === uid || (Array.isArray(fam.admins) && fam.admins.includes(uid)));
}

/** Badge d'un compte, calculé depuis ses fiches membres (toutes familles) et les familles elles-mêmes. */
async function calculer(db, uid) {
  const fiches = await db.collectionGroup('members').where('uid', '==', uid).get();
  const badge = { m: [], e: [], r: [] };
  for (const fiche of fiches.docs) {
    // Seulement families/{fid}/members/{uid} (pas une autre sous-collection « members » ailleurs).
    const famRef = fiche.ref.parent.parent;
    if (!famRef || fiche.ref.id !== uid || famRef.parent.id !== 'families') continue;
    const membre = fiche.data() || {};
    if ((membre.status || 'active') === 'pending') continue;
    const famSnap = await famRef.get();
    if (!famSnap.exists) continue;
    const fam = famSnap.data();
    const fid = famRef.id;
    badge.m.push(fid);
    if (abonnementOk(fam)) badge.e.push(fid);
    if (responsable(fam, uid)) badge.r.push(fid);
  }
  for (const k of Object.keys(badge)) badge[k].sort();
  return badge;
}

const meme = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

/** Écrit le badge sur le compte, sans toucher aux autres badges. Rend true s'il a changé. */
async function appliquer(auth, uid, badge) {
  let user;
  try {
    user = await auth.getUser(uid);
  } catch (e) {
    if (e && e.code === 'auth/user-not-found') return false; // compte effacé : rien à faire
    throw e;
  }
  const claims = { ...(user.customClaims || {}) };
  const vide = !badge.m.length;
  if (vide ? !('stk' in claims) : meme(claims.stk, badge)) return false;
  if (vide) delete claims.stk;
  else claims.stk = badge;
  await auth.setCustomUserClaims(uid, claims);
  return true;
}

async function mettreAJour(db, auth, uid) {
  const badge = await calculer(db, uid);
  const change = await appliquer(auth, uid, badge);
  if (change) logger.info(`Badge stockage de ${uid} : membre ${badge.m.length}, dépôt ${badge.e.length}, responsable ${badge.r.length}`);
  return badge;
}

const badgeMembre = onDocumentWritten(
  { document: 'families/{fid}/members/{uid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const avant = event.data.before.exists ? event.data.before.data() : null;
    const apres = event.data.after.exists ? event.data.after.data() : null;
    // Signe de vie, batterie, photo… : rien qui change le badge.
    if (avant && apres && (avant.status || 'active') === (apres.status || 'active') && avant.uid === apres.uid) return;
    const uid = (apres && apres.uid) || (avant && avant.uid) || event.params.uid;
    await mettreAJour(base(), admin.auth(), uid);
  });

const CHAMPS_FAMILLE = ['abonnement', 'installation', 'createdBy', 'admins'];
const badgeFamille = onDocumentUpdated(
  { document: 'families/{fid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const avant = event.data.before.data() || {};
    const apres = event.data.after.data() || {};
    if (CHAMPS_FAMILLE.every((k) => meme(avant[k], apres[k]))) return;
    const db = base();
    const membres = await db.collection(`families/${event.params.fid}/members`).select('uid').get();
    for (const m of membres.docs) await mettreAJour(db, admin.auth(), m.get('uid') || m.id);
  });

const badgeStockage = onCall({ maxInstances: 3 }, async (request) => {
  if (!request.auth || !request.auth.uid) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const badge = await mettreAJour(base(), admin.auth(), request.auth.uid);
  return { badge };
});

module.exports = { badgeMembre, badgeFamille, badgeStockage, calculer, appliquer, abonnementOk, responsable };
