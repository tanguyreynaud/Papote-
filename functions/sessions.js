// Connexions d'un compte de proche : est-ce que celle qui appelle vaut encore, et ce qu'on ferme avec les anciennes.
//
// Firebase laisse un jeton de connexion valable jusqu'à une heure après la fermeture des connexions du compte
// (revokeRefreshTokens), et les fonctions appelables ne regardent pas cette fermeture. Une fonction qui rend une
// connexion neuve doit donc le vérifier elle-même : compteOuvert.

const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const HEURE_MS = 60 * 60 * 1000;

// Marque posée quand les connexions d'un compte sont fermées : une connexion d'avant n'enregistre plus de téléphone
// pour ce compte (firestore.rules, connexionActuelle). Utile une heure seulement, la durée d'un jeton.
const refFermeture = (db, uid) => db.doc(`limites/fermeture-${uid}`);

// Le compte peut-il recevoir une connexion neuve (pur, testé) ? compte : la fiche de Firebase ; jeton : le contenu du
// jeton présenté, ou null quand c'est le serveur qui envoie la connexion de lui-même.
function connexionPermise(compte, jeton = null) {
  if (!compte || compte.disabled) return false;
  if (!compte.email || compte.emailVerified !== true) return false;
  if ((compte.customClaims || {}).billet) return false;
  if (!jeton) return true;
  const par = jeton.firebase && jeton.firebase.sign_in_provider;
  if (jeton.billet || par === 'anonymous' || jeton.email_verified !== true) return false;
  // Connexion commencée avant la dernière fermeture : elle ne vaut plus rien (même calcul que verifyIdToken).
  const depuis = Date.parse(compte.tokensValidAfterTime || '') || 0;
  return Number(jeton.auth_time) * 1000 >= depuis;
}

async function compteOuvert(auth, uid, jeton = null) {
  try {
    return connexionPermise(await auth.getUser(uid), jeton);
  } catch (e) {
    if (e.code === 'auth/user-not-found') return false;
    throw e;
  }
}

// Les téléphones Android enregistrés sous les anciennes connexions reçoivent un jeton de connexion à chaque appel
// (appels.js, envoyerConnexions) : ils partent avec elles. Celui de la vraie personne se réenregistre tout seul à
// l'ouverture de l'appli. Les notifications des navigateurs et de l'iPhone, sans jeton de connexion, restent.
async function oublierTelephones(db, uid, maintenant = Date.now()) {
  await refFermeture(db, uid).set({ le: Math.floor(maintenant / 1000), expireLe: Timestamp.fromMillis(maintenant + 2 * HEURE_MS) });
  const fiches = await db.collectionGroup('members').where('uid', '==', uid).get();
  await Promise.all(fiches.docs.map((d) => d.ref.collection('private').doc('push').update({ natifs: FieldValue.delete() })
    .catch((e) => { if (e.code !== 5) throw e; }))); // aucun téléphone enregistré
}

module.exports = { connexionPermise, compteOuvert, oublierTelephones };
