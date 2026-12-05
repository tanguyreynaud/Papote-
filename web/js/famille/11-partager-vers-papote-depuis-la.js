// famille.js, chapitre 11 : « Partager vers Papote » depuis la galerie du téléphone (Android)
import { notice } from '../ui.js';
import { $ } from './00-debut.js';
import { toast } from './01-invitations-de-l-accueil-une.js';
import { openPage } from './03-navigation-l-accueil-et-une.js';
import { TOAST_SERVEUR_MUET, serveurMuet } from './07-messages.js';
import {
  addMode, feuilleNo, pendingPhotos, pendingVideo, openAdd, compterLegende, setBusy, setStatus, MAX_PHOTOS,
  addPhotoFiles, addVideoFile,
} from './10-ajouter-une-photo-ou-une.js';
import { envoyerGarde, oublierEnvoi, queue, pruneOld } from './liens.js';
import { session, fixerEnvoiDeFeuille } from './etat.js';

// ---------- « Partager vers Papote » depuis la galerie du téléphone (Android) ----------
// Le service worker reçoit les fichiers partagés, les garde dans un cache et rouvre l'app avec ?partage=1.

async function openShared() {
  try {
    const cache = await caches.open('papote-partage');
    const meta = await cache.match('/partage/meta');
    if (!meta) return;
    // Le texte joint par l'appli d'origine (titre, nom du fichier, « Photo de … ») n'est pas repris :
    // il arrivait en légende sans qu'on l'ait écrit (Tanguy, 11/11). La légende reste vide.
    const { count } = await meta.json();
    const files = [];
    for (let i = 0; i < count; i++) {
      const res = await cache.match(`/partage/${i}`);
      if (!res) continue;
      const blob = await res.blob();
      files.push(new File([blob], decodeURIComponent(res.headers.get('X-Name') || `partage-${i}`), { type: blob.type }));
    }
    await caches.delete('papote-partage');
    const video = files.find((f) => f.type.startsWith('video/'));
    const photos = files.filter((f) => f.type.startsWith('image/'));
    if (!video && !photos.length) return;
    openPage(video ? 'videos' : 'photos');
    openAdd(video ? 'video' : 'photo');
    compterLegende();
    if (video) await addVideoFile(video);
    else await addPhotoFiles(photos);
  } catch (err) {
    console.error('Partage illisible', err);
  }
}

$('form-post').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('form-post').classList.contains('busy')) return; // envoi déjà en cours
  const text = $('post-text').value.trim();
  const author = { authorUid: session.uid, authorName: session.member.name };
  setStatus('');
  const kind = addMode;
  if (kind === 'video' ? !pendingVideo : !pendingPhotos.length) return;
  // Une photo à la fois : en cas de coupure, seules les photos restantes sont mises en attente.
  const items = kind === 'video'
    ? [{ kind, text, video: pendingVideo, author }]
    : [{ kind, text, photos: pendingPhotos.slice(0, MAX_PHOTOS), author }];
  let sent = 0;
  // Feuille fermée pendant « Envoi… » (croix, retour du téléphone) : l'envoi continue derrière. Il ne doit alors plus
  // toucher à l'écran : ni revenir une page de trop en arrière à la fin (04/12 : on se retrouvait sur l'accueil, ou
  // devant « Voulez-vous quitter Papote ? »), ni griser la feuille rouverte pour une autre photo.
  const feuille = feuilleNo;
  fixerEnvoiDeFeuille(feuille);
  const ici = () => feuilleNo === feuille && !$('sheet-post').hidden;
  const fermer = () => { if (ici()) { setBusy(''); history.back(); } };
  try {
    for (const item of items) {
      if (!navigator.onLine) throw new Error('hors ligne');
      setBusy(kind === 'video' ? 'Envoi de la vidéo…' : pendingPhotos.length > 1 ? `Envoi des ${pendingPhotos.length} photos…` : 'Envoi…');
      const envoi = envoyerGarde(item);
      if (await serveurMuet(envoi)) {
        fermer();
        toast(TOAST_SERVEUR_MUET);
        envoi.then(() => pruneOld(kind)).catch(async (err) => {
          console.warn('Envoi mis en attente', err);
          if (/trop lourde/.test(err.message)) await oublierEnvoi(item);
          else { item.reseauBloque = !!err.reseauBloque; await queue(item); }
        });
        return;
      }
      sent++;
    }
    fermer();
    // Dit quoi et à qui, et reste 5 s : en 2,5 s, une personne qui lit lentement ou voit mal le ratait et croyait
    // que rien n'était parti (banc utilisateurs du 19/11).
    const qui = session?.family?.name || 'la tablette';
    toast(kind === 'video' ? `Vidéo envoyée à ${qui}` : (items[0]?.photos?.length || 0) > 1 ? `Photos envoyées à ${qui}` : `Photo envoyée à ${qui}`, 4000);
    pruneOld(kind);
  } catch (err) {
    if (ici()) setBusy('');
    if (/trop lourde/.test(err.message)) {
      for (const item of items.slice(sent)) await oublierEnvoi(item);
      const trop = 'Cette vidéo est trop longue pour le moment : gardez-la sous 30 secondes.';
      if (ici()) setStatus(trop); else notice(trop);
      return;
    }
    console.warn('Envoi mis en attente', err);
    for (const item of items.slice(sent)) { item.reseauBloque = !!err.reseauBloque; await queue(item); }
    fermer();
  } finally {
    if (ici()) setBusy('');
  }
});


export { openShared };
