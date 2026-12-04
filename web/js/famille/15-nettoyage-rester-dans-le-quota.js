// famille.js, chapitre 15 : Nettoyage : rester dans le quota gratuit de Firebase
import {
  query, where, orderBy, limit, getDocs, getCountFromServer,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db, collection, toDate } from '../firebase.js';
import { amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { removePost } from './13-fichiers-dans-firebase-storage.js';
import { lierPruneOld } from './liens.js';
import { session } from './etat.js';

lierPruneOld(pruneOld);

// ---------- Nettoyage : rester dans le quota gratuit de Firebase ----------
// On garde les dernières photos et vidéos ; au-delà, les plus anciennes (plus de 7 jours) sont effacées.
// Environ 0,5 Mo par photo et 7 Mo au plus par vidéo : moins de 400 Mo sur le Go gratuit.
// Depuis le téléphone d'un responsable seulement : lui seul efface l'envoi d'un autre (règles 2, R4).

const KEEP = { photo: 200, video: 40 };
const WEEK = 7 * 86_400_000;

async function pruneOld(type) {
  if (!KEEP[type] || !amFamilyAdmin()) return;
  try {
    const posts = collection(db, 'families', session.fid, 'posts');
    const count = (await getCountFromServer(query(posts, where('type', '==', type)))).data().count;
    const excess = count - KEEP[type];
    if (excess <= 0) return;
    const oldest = await getDocs(query(posts, where('type', '==', type), orderBy('createdAt', 'asc'), limit(Math.min(excess, 20))));
    for (const d of oldest.docs) {
      const post = { id: d.id, ...d.data() };
      if (!post.createdAt || Date.now() - toDate(post.createdAt).getTime() < WEEK) break;
      await removePost(post);
    }
  } catch (err) {
    console.warn('Nettoyage des anciens envois impossible', err);
  }
}

