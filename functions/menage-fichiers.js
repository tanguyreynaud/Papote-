// Fichiers d'un envoi effacés par le serveur quand l'envoi est supprimé (19/12). Avant, seul le téléphone qui
// supprimait effaçait les fichiers (famille.js, removePost), et la règle d'effacement de storage-eu.rules lisait la
// base « europe », illisible depuis Storage : effacement refusé (même pour l'admin), erreur avalée, fichiers
// laissés dans le bucket (Tanguy, 19/12 : 3 vidéos dans Storage pour une seule restante dans l'appli).
// Ne dépend d'aucune règle : le serveur efface lui-même. Seulement les fichiers de CETTE famille
// (fichiersDeLEnvoi, quota.js), photos légères comprises (legerPath).
// Les voix (families/{fid}/voix/) ne sont pas effacées ici : rangées par leur texte, elles servent à tout envoi
// ou rappel qui dit la même chose (voix.js).

const admin = require('firebase-admin');
const { logger } = require('firebase-functions/v2');
const { onDocumentDeleted } = require('./base').declencheurs;
const { BASE_FIRESTORE, REGION_FIRESTORE, BUCKET_STORAGE } = require('./base');
const { fichiersDeLEnvoi, familleDuFichier } = require('./quota');

function fichiersAEffacer(post, fid) {
  if (!post) return [];
  const chemins = fichiersDeLEnvoi(post, fid);
  const legers = [post && post.legerPath, ...(post && Array.isArray(post.photos) ? post.photos : []).map((p) => p && p.legerPath)];
  for (const c of legers) if (typeof c === 'string' && familleDuFichier(c) === fid) chemins.add(c);
  return [...chemins];
}

const menageEnvoiSupprime = onDocumentDeleted(
  { document: 'families/{fid}/posts/{pid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const post = event.data && event.data.data();
    const chemins = fichiersAEffacer(post, event.params.fid);
    if (!chemins.length) return;
    const bucket = admin.storage().bucket(BUCKET_STORAGE);
    // Déjà effacé par l'appli (admin, ou règle d'effacement qui passe) : ignoreNotFound.
    await Promise.all(chemins.map((c) => bucket.file(c).delete({ ignoreNotFound: true })
      .catch((e) => logger.warn(`Fichier ${c} non effacé`, e.message))));
  });

module.exports = { menageEnvoiSupprime, fichiersAEffacer };
