// Plafonds de stockage appliqués par le serveur : l'app famille garde déjà les 1 000 derniers envois de photos
// et 150 vidéos (famille.js, pruneOld ; Tanguy 17/12, avant 200 et 40), mais une appli modifiée ou un bug pourrait remplir le stockage
// et faire grimper la facture. Ces plafonds sont bien au-dessus d'un usage normal : ils ne servent
// qu'en cas d'abus.
//
//   quotaFichier         fichier ajouté dans families/{fid}/media/ : compté dans stockage/{fid} ;
//                        au-delà de 6 Go ou de 11 000 fichiers par famille, le nouveau fichier est effacé
//   quotaFichierEfface   fichier effacé : décompté
//   quotaEnvois          envoi photo ou vidéo créé : au-delà de 1 200 photos ou 200 vidéos, il est effacé
//
// stockage/{fid} = { octets, fichiers } n'est lisible par personne côté client (pas de règle).

const { onObjectFinalized, onObjectDeleted } = require('firebase-functions/v2/storage');
// Déclencheurs coupés pendant une restauration (base.js, sansRestauration).
const { onDocumentCreated } = require('./base').declencheurs;
const { logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { db: base, BASE_FIRESTORE, REGION_FIRESTORE, BUCKET_STORAGE } = require('./base');

// 1 000 envois de photos (jusqu'à 5 photos chacun, ≈ 0,5 Mo la photo, + sa copie légère de 1 280 px pour la tablette
// sur carte SIM, ≈ 0,2 Mo, ap42 19/12) + 150 vidéos (7 Mo au plus) : ≈ 4,5 Go et 10 150 fichiers au pire. Au-dessus,
// de la marge pour l'appli qui n'efface qu'après 7 jours.
const MAX_OCTETS = 6 * 1024 ** 3;
const MAX_FICHIERS = 11000;
const MAX_ENVOIS = { photo: 1200, video: 200 };

// families/{fid}/media/{fichier} -> fid, sinon null.
function familleDuFichier(nom) {
  const m = /^families\/([^/]+)\/media\/[^/]+$/.exec(nom || '');
  return m ? m[1] : null;
}

function depasse({ octets, fichiers }) {
  return octets > MAX_OCTETS || fichiers > MAX_FICHIERS;
}

function envoiEnTrop(type, nombre) {
  return MAX_ENVOIS[type] != null && nombre > MAX_ENVOIS[type];
}

// Total actuel du dossier de la famille (première fois seulement).
async function mesurer(bucket, fid) {
  const [fichiers] = await bucket.getFiles({ prefix: `families/${fid}/media/` });
  return {
    octets: fichiers.reduce((t, f) => t + Number(f.metadata.size || 0), 0),
    fichiers: fichiers.length,
  };
}

const quotaFichier = onObjectFinalized({ bucket: BUCKET_STORAGE, maxInstances: 3 }, async (event) => {
  const fid = familleDuFichier(event.data.name);
  if (!fid) return;
  const taille = Number(event.data.size || 0);
  const bucket = admin.storage().bucket(event.data.bucket);
  const fiche = base().doc(`stockage/${fid}`);

  const total = await base().runTransaction(async (t) => {
    const snap = await t.get(fiche);
    // Première fois : on mesure le dossier, qui contient déjà ce fichier.
    const apres = snap.exists
      ? { octets: (snap.get('octets') || 0) + taille, fichiers: (snap.get('fichiers') || 0) + 1 }
      : await mesurer(bucket, fid);
    t.set(fiche, { ...apres, le: FieldValue.serverTimestamp() });
    return apres;
  });
  if (!depasse(total)) return;

  logger.warn('Plafond de stockage dépassé : fichier effacé', { fid, fichier: event.data.name, ...total });
  // L'effacement déclenche quotaFichierEfface, qui le décompte.
  await bucket.file(event.data.name).delete({ ignoreNotFound: true });
});

const quotaFichierEfface = onObjectDeleted({ bucket: BUCKET_STORAGE, maxInstances: 3 }, async (event) => {
  const fid = familleDuFichier(event.data.name);
  if (!fid) return;
  const fiche = base().doc(`stockage/${fid}`);
  await base().runTransaction(async (t) => {
    const snap = await t.get(fiche);
    if (!snap.exists) return; // pas encore mesuré : rien à décompter
    t.update(fiche, {
      octets: Math.max(0, (snap.get('octets') || 0) - Number(event.data.size || 0)),
      fichiers: Math.max(0, (snap.get('fichiers') || 0) - 1),
    });
  });
});

// Fichiers d'un envoi en trop, à effacer avec lui : seulement ceux de CETTE famille. storagePath est écrit par
// l'appli : un envoi qui nommerait le fichier d'une autre famille ne doit jamais le faire effacer (audit du 19/11 :
// aucun essai ne tenait cette condition).
// Copies légères comprises (legerPath, ap42).
function fichiersDeLEnvoi(post, fid) {
  const photos = Array.isArray(post.photos) ? post.photos : [];
  return new Set([post.storagePath, post.legerPath, ...photos.map((p) => p && p.storagePath), ...photos.map((p) => p && p.legerPath)]
    .filter((c) => typeof fid === 'string' && fid && familleDuFichier(c) === fid));
}

const quotaEnvois = onDocumentCreated(
  { document: 'families/{fid}/posts/{pid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 },
  async (event) => {
    const post = event.data && event.data.data();
    if (!post || MAX_ENVOIS[post.type] == null) return;
    const posts = base().collection(`families/${event.params.fid}/posts`);
    const nombre = (await posts.where('type', '==', post.type).count().get()).data().count;
    if (!envoiEnTrop(post.type, nombre)) return;

    logger.warn('Trop d\'envois : envoi effacé', { fid: event.params.fid, type: post.type, nombre });
    const chemins = fichiersDeLEnvoi(post, event.params.fid);
    const bucket = admin.storage().bucket(BUCKET_STORAGE);
    // Seulement ses propres fichiers : un envoi en trop peut nommer la photo d'un autre proche (menage-fichiers.js, effacer).
    const { effacer } = require('./menage-fichiers');
    await Promise.all([...chemins].map((c) => effacer(bucket.file(c), post).catch((e) => logger.warn(`Fichier ${c} non effacé`, e.message))));
    await base().recursiveDelete(event.data.ref);
  });

module.exports = { quotaFichier, quotaFichierEfface, quotaEnvois, familleDuFichier, depasse, envoiEnTrop, fichiersDeLEnvoi };
