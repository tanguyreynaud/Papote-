// Calcul du badge « stockage » d'un compte (voir badge-stockage.js), sans dépendance : servi aussi à
// outils/admin/poser-badges.js (tous les comptes d'un coup).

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

const TAILLE_MAX = 1000;
const meme = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

/** Écrit le badge sur le compte, sans toucher aux autres badges. Rend true s'il a changé. */
async function appliquer(auth, uid, badge, logger = console) {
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
  // Firebase refuse plus de 1 000 octets de badges par compte (≈ 13 familles) : sans ce garde-fou, l'écriture
  // échouait et le compte gardait son ANCIEN badge (droits jamais retirés). Trop gros : badge retiré (le compte
  // repasse par le chemin de secours, comme avant le badge) et erreur relevée (relecture du 19/12).
  if (!vide && Buffer.byteLength(JSON.stringify(claims), 'utf8') > TAILLE_MAX) {
    logger.error(`Badge stockage de ${uid} trop gros (${badge.m.length} familles) : retiré`);
    if (!('stk' in (user.customClaims || {}))) return false;
    delete claims.stk;
  }
  try {
    await auth.setCustomUserClaims(uid, claims);
  } catch (e) {
    // Compte effacé entre la lecture et l'écriture (« Supprimer mon compte » : le compte part, puis ses fiches
    // membres, qui relancent badgeMembre) : plus rien à faire.
    if (e && e.code === 'auth/user-not-found') return false;
    throw e;
  }
  return true;
}

async function mettreAJour(db, auth, uid, logger = console) {
  let badge = await calculer(db, uid);
  // Deux déclencheurs peuvent tourner en même temps pour le même compte (fiche membre et famille écrites à la
  // suite) et rien ne fixe leur ordre : celui qui a lu AVANT l'autre peut écrire APRÈS lui, avec un badge périmé
  // (proche retiré qui garde son badge). Après chaque écriture, on relit ; si la base a bougé entre-temps, on
  // recommence (relecture du 19/12).
  for (let tour = 0; tour < 3; tour++) {
    if (!(await appliquer(auth, uid, badge, logger))) break;
    logger.info(`Badge stockage de ${uid} : membre ${badge.m.length}, dépôt ${badge.e.length}, responsable ${badge.r.length}`);
    const relu = await calculer(db, uid);
    if (meme(relu, badge)) break;
    badge = relu;
  }
  return badge;
}


module.exports = { abonnementOk, responsable, calculer, appliquer, mettreAJour, meme };
