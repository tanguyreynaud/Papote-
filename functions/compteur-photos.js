// Nombre de photos d'une famille, pour la visionneuse de l'appli famille (« 3 / 27 ») : l'onglet Photos ne charge
// les envois que 10 par 10, et le total affiché comptait seulement ceux déjà chargés (Tanguy, 18/12 : « 1 / 10 »
// puis « 1 / 20 » pour la même photo). Le vrai total est gardé ici, lisible par les membres :
//
//   families/{fid}/compteurs/photos = { photos, envois, le }
//
// Un envoi de plusieurs photos compte pour autant de photos. Création : +n ; suppression : −n. Première fois (document
// absent) : on compte tout l'onglet d'un coup, ce qui rattrape aussi les familles d'avant ce compteur.

const { onDocumentCreated, onDocumentDeleted } = require('./base').declencheurs;
const { FieldValue } = require('firebase-admin/firestore');
const { db: base, BASE_FIRESTORE, REGION_FIRESTORE } = require('./base');

const OPTIONS = { document: 'families/{fid}/posts/{pid}', database: BASE_FIRESTORE, region: REGION_FIRESTORE, maxInstances: 3 };

/** Nombre de photos d'un envoi : 0 si ce n'est pas un envoi de photos. */
function photosDe(post) {
  if (!post || post.type !== 'photo') return 0;
  return Array.isArray(post.photos) && post.photos.length > 1 ? post.photos.length : 1;
}

/** Tout l'onglet Photos, compté depuis la base (seulement les champs utiles). */
async function compterTout(db, fid) {
  const snap = await db.collection(`families/${fid}/posts`).where('type', '==', 'photo').select('type', 'photos').get();
  return { photos: snap.docs.reduce((t, d) => t + photosDe(d.data()), 0), envois: snap.size };
}

async function ajuster(db, fid, signe, post) {
  const n = photosDe(post);
  if (!n) return;
  const fiche = db.doc(`families/${fid}/compteurs/photos`);
  await db.runTransaction(async (t) => {
    const snap = await t.get(fiche);
    if (!snap.exists) {
      // La base contient déjà ce changement (envoi ajouté ou effacé) : le compte complet suffit.
      t.set(fiche, { ...(await compterTout(db, fid)), le: FieldValue.serverTimestamp() });
      return;
    }
    t.update(fiche, {
      photos: Math.max(0, (snap.get('photos') || 0) + signe * n),
      envois: Math.max(0, (snap.get('envois') || 0) + signe),
      le: FieldValue.serverTimestamp(),
    });
  });
}

const compteurPhotosAjout = onDocumentCreated(OPTIONS, (event) => ajuster(base(), event.params.fid, 1, event.data && event.data.data()));
const compteurPhotosRetrait = onDocumentDeleted(OPTIONS, (event) => ajuster(base(), event.params.fid, -1, event.data && event.data.data()));

module.exports = { compteurPhotosAjout, compteurPhotosRetrait, photosDe, compterTout, ajuster };
