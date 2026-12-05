// famille.js, chapitre 9 : Tout télécharger : photos, vidéos et messages (fichier .zip)
import { query, where, getDocs } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db, collection, loadMedia, toDate } from '../firebase.js';
import { notice, heureFr, deOuD } from '../ui.js';
import { $, sansAttendre } from './00-debut.js';
import { toast } from './01-invitations-de-l-accueil-une.js';
import { envoyerMessage } from './07-messages.js';
import { session } from './etat.js';

// ---------- Tout télécharger : photos, vidéos et messages (fichier .zip) ----------
// Tout ce que la famille a envoyé, pour le garder (au-delà des 200 derniers envois, ou avant l'effacement des
// données trois mois après l'arrêt de l'abonnement). Le .zip est assemblé petit à petit (zip.js) : les vidéos ne
// sont jamais recopiées en mémoire, un téléphone tient une quarantaine de vidéos. Le bouton montre où on en est.

const sansCaracteresInterdits = (t) => String(t || '').replace(/[\/\\:*?"<>|]/g, '').trim();
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Les messages, du plus ancien au plus récent : « 5 novembre 2026 à 14:02, Julie : Coucou ».
function messagesEnTexte(posts) {
  const grand = session.family.name;
  const lignes = posts.map((p) => {
    const quand = toDate(p.createdAt);
    const date = quand ? `${quand.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')} à ${heureFr(quand)}` : '';
    return `${date}, ${p.type === 'reply' ? grand : (p.authorName || 'Papote')} : ${p.text}`;
  });
  return `Messages de la famille ${deOuD(grand)}${grand} sur Papote\r\n\r\n${lignes.join('\r\n')}\r\n`;
}

$('btn-photos-zip').addEventListener('click', async () => {
  const btn = $('btn-photos-zip');
  if (btn.disabled) return;
  btn.disabled = true;
  btn.lastChild.textContent = 'Un instant…';
  try {
    const [{ creerZip }, snap] = await Promise.all([
      import('../zip.js'),
      getDocs(query(collection(db, 'families', session.fid, 'posts'), where('type', 'in', ['photo', 'video', 'message', 'reply']))),
    ]);
    const posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0));
    const sources = [];
    for (const p of posts) {
      if (p.type !== 'photo' && p.type !== 'video') continue;
      const quand = toDate(p.createdAt) || new Date();
      const base = `${quand.toISOString().slice(0, 10)} ${sansCaracteresInterdits(p.authorName) || 'Papote'}`;
      if (p.type === 'video') {
        const ext = String(p.mime || '').includes('webm') ? 'webm' : 'mp4';
        sources.push({ nom: `Vidéos/${base} ${p.id.slice(0, 4)}.${ext}`, url: p.videoUrl, post: p, video: true, quand });
        continue;
      }
      const urls = (p.photos || []).map((x) => x.imageUrl).filter(Boolean);
      if (!urls.length && p.imageUrl) urls.push(p.imageUrl);
      if (urls.length) urls.forEach((u, i) => sources.push({ nom: `Photos/${base} ${p.id.slice(0, 4)}-${i + 1}.jpg`, url: u, quand }));
      else sources.push({ nom: `Photos/${base} ${p.id.slice(0, 4)}.jpg`, post: p, quand });
    }
    const messages = posts.filter((p) => (p.type === 'message' || p.type === 'reply') && p.text);
    if (!sources.length && !messages.length) { notice("Il n'y a encore rien à télécharger."); return; }
    const zip = creerZip();
    let n = 0;
    let photos = 0;
    let videos = 0;
    let manquants = 0;
    for (const src of sources) {
      n += 1;
      btn.lastChild.textContent = `${n} / ${sources.length}`;
      try {
        const url = src.url || await loadMedia(session.fid, src.post, src.video ? 'video' : 'image');
        if (!url) { manquants += 1; continue; }
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        await zip.ajouter(src.nom, await r.blob(), src.quand);
        if (src.video) videos += 1; else photos += 1;
      } catch (err) {
        console.warn('Fichier non récupéré', src.nom, err);
        manquants += 1;
      }
    }
    if (!photos && !videos && !messages.length) throw new Error('Aucun fichier récupéré');
    if (messages.length) await zip.ajouter('Messages.txt', new Blob([messagesEnTexte(messages)], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(zip.fermer());
    a.download = `Papote - ${sansCaracteresInterdits(session.family.name) || 'famille'}.zip`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 120_000);
    const parties = [];
    if (photos) parties.push(pluriel(photos, 'photo'));
    if (videos) parties.push(pluriel(videos, 'vidéo'));
    if (messages.length) parties.push('les messages');
    const fait = `Téléchargé : ${parties.join(', ').replace(/, ([^,]*)$/, ' et $1')}.`;
    if (manquants) notice(`${fait} ${pluriel(manquants, 'fichier')} n'${manquants > 1 ? 'ont' : 'a'} pas pu être récupéré${manquants > 1 ? 's' : ''} : réessayez plus tard pour ${manquants > 1 ? 'les' : 'le'} avoir.`);
    else toast(fait);
  } catch (err) {
    console.error(err);
    notice("Le téléchargement n'a pas pu se faire. Vérifiez la connexion et réessayez.");
  } finally {
    btn.disabled = false;
    btn.lastChild.textContent = 'Tout télécharger';
  }
});

// Messages rapides : un toucher envoie le message tel quel.
// Un message rapide part même si le précédent est encore en route : il appelle l'envoi directement,
// sans passer par un « submit » du formulaire (retour.js ignorait ce submit tant que le message
// précédent partait : message perdu, vu par le test « Messages » le 31/10, corrigé aussi dans retour.js).
// Un double appui sur le même bouton n'en envoie qu'un.
document.querySelectorAll('.quick-msg').forEach((b) => b.addEventListener('click', () => {
  if (Date.now() - (b.dernier || 0) < 2000) return;
  b.dernier = Date.now();
  sansAttendre(b, envoyerMessage(b.textContent));
}));

