// Envois « Garder sur la tablette : Non » (Tanguy, 16/12) : une fois vus en grand sur la tablette, ils s'effacent au
// bout d'environ 30 jours, dans la base (envoi et ses morceaux media/), dans le stockage (fichiers de l'envoi) et donc
// dans l'appli des proches. La tablette les oublie d'elle-même au même moment (Sync.nonGardeExpire) ; « rev » + 1 lui
// fait relire les envois tout de suite.
//
// Un envoi gardé suit le quota habituel (appli : 200 photos et 40 vidéos, serveur : quota.js). Un envoi non gardé jamais
// vu reste, lui aussi, sous ce quota habituel.
//
//   effacerNonGardes  chaque jour à 10 h, étape du ménage quotidien (menage.js) : aucune nouvelle tâche planifiée.
//
// Coût : une lecture par famille (sans champs) puis seulement ses envois non gardés (index simple automatique sur
// « garder », requête dans la famille : aucun index composite à créer). DUREE_MAX laisse le reste au lendemain.

const { FieldValue } = require('firebase-admin/firestore');
const { fichiersDeLEnvoi } = require('./quota');

const JOUR = 86400e3;
const NON_GARDE_MS = 30 * JOUR;

function enMs(v) {
  if (!v) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

// Envoi non gardé, vu en grand il y a plus de 30 jours.
function nonGardeExpire(post, maintenant) {
  if (!post || post.garder !== false) return false;
  const vu = enMs(post.seenAt);
  if (vu == null || maintenant - vu <= NON_GARDE_MS) return false;
  // Garde-fou (relecture du 17/12) : un envoi ne peut pas avoir été vu avant d'exister. « seenAt » peut être écrit par
  // n'importe quel membre de la famille (règles) : une date ancienne posée par erreur n'efface jamais un envoi de moins
  // de 30 jours. Date d'envoi illisible : on n'efface pas.
  const cree = enMs(post.createdAt);
  return cree != null && maintenant - cree > NON_GARDE_MS;
}

async function effacerNonGardes(db, bucket, maintenant, fin) {
  const familles = await db.collection('families').select().get();
  let n = 0;
  for (const famille of familles.docs) {
    if (Date.now() >= fin) break;
    const snap = await famille.ref.collection('posts').where('garder', '==', false)
      .select('garder', 'seenAt', 'createdAt', 'storagePath', 'photos').get();
    const vieux = snap.docs.filter((d) => nonGardeExpire(d.data(), maintenant));
    if (!vieux.length) continue;
    for (const d of vieux) {
      // Seulement les fichiers de CETTE famille (quota.js, audit du 19/11).
      const chemins = fichiersDeLEnvoi(d.data(), famille.id);
      await Promise.all([...chemins].map((c) => bucket.file(c).delete({ ignoreNotFound: true })));
      await db.recursiveDelete(d.ref);
      n++;
    }
    await famille.ref.update({ rev: FieldValue.increment(1) });
  }
  return n;
}

module.exports = { effacerNonGardes, nonGardeExpire, NON_GARDE_MS };
