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

const { abonnementOk, responsable, calculer, appliquer, mettreAJour: mettreAJourSans, meme } = require('./badge-calcul');
const mettreAJour = (db, auth, uid) => mettreAJourSans(db, auth, uid, logger);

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

// Ce qui compte pour le badge, pas les champs entiers : abonnement.majLe (chaque passage de Stripe) ou les étapes
// de l'installation ne recalculent plus toute la famille pour rien (relecture du 19/12).
const effet = (fam) => [abonnementOk(fam), fam.createdBy || '', Array.isArray(fam.admins) ? [...fam.admins].sort() : []];
const badgeFamille = onDocumentUpdated(
  { document: 'families/{fid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const avant = event.data.before.data() || {};
    const apres = event.data.after.data() || {};
    if (meme(effet(avant), effet(apres))) return;
    const db = base();
    const membres = await db.collection(`families/${event.params.fid}/members`).select('uid').get();
    // Un compte en échec ne prive pas les suivants de leur mise à jour ; l'erreur ressort à la fin (nouvel essai
    // du déclencheur s'il est réglé pour, et trace dans le journal).
    let echec = null;
    for (const m of membres.docs) {
      try {
        await mettreAJour(db, admin.auth(), m.get('uid') || m.id);
      } catch (e) {
        logger.error(`Badge stockage de ${m.id} non mis à jour`, e && e.message);
        echec = e;
      }
    }
    if (echec) throw echec;
  });

const badgeStockage = onCall({ maxInstances: 3 }, async (request) => {
  if (!request.auth || !request.auth.uid) throw new HttpsError('unauthenticated', 'Connexion requise.');
  const badge = await mettreAJour(base(), admin.auth(), request.auth.uid);
  return { badge };
});

module.exports = { badgeMembre, badgeFamille, badgeStockage, calculer, appliquer, mettreAJour, abonnementOk, responsable };
