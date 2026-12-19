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

// storagePath est écrit par l'appli : un proche pouvait créer un envoi qui nomme le fichier d'un AUTRE proche de
// sa famille, puis supprimer son propre envoi, et le serveur effaçait la photo de l'autre (la règle de Storage,
// elle, ne laisse effacer que l'auteur ou un responsable). Le fichier porte son auteur (métadonnée « auteur »,
// posée à l'envoi et vérifiée par storage-eu.rules) : s'il n'est pas celui de l'envoi, on n'y touche pas
// (relecture du 19/12). Sans auteur (fichiers rangés par l'admin, anciens fichiers) : effacé.
async function effacer(fichier, post) {
  let auteur = null;
  try {
    const [meta] = await fichier.getMetadata();
    auteur = (meta && meta.metadata && meta.metadata.auteur) || null;
  } catch (e) {
    if (e && e.code === 404) return false; // déjà effacé par l'appli
    throw e;
  }
  if (auteur && post.authorUid && auteur !== post.authorUid) {
    logger.warn(`Fichier ${fichier.name} gardé : déposé par un autre que l'auteur de l'envoi supprimé`);
    return false;
  }
  await fichier.delete({ ignoreNotFound: true });
  return true;
}

const menageEnvoiSupprime = onDocumentDeleted(
  { document: 'families/{fid}/posts/{pid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const post = event.data && event.data.data();
    const chemins = fichiersAEffacer(post, event.params.fid);
    if (!chemins.length) return;
    const bucket = admin.storage().bucket(BUCKET_STORAGE);
    await Promise.all(chemins.map((c) => effacer(bucket.file(c), post)
      .catch((e) => logger.warn(`Fichier ${c} non effacé`, e.message))));
  });

module.exports = { menageEnvoiSupprime, fichiersAEffacer, effacer };
