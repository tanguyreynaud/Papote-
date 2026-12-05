// famille.js, chapitre 6 : Visionneuse
import { loadMedia } from '../firebase.js';
import { askConfirm, notice } from '../ui.js';
import { $ } from './00-debut.js';
import { entrer, toast } from './01-invitations-de-l-accueil-une.js';
import { empiler, canDelete } from './04-besoin-d-aide-l-assistant.js';
import { removePost, couleurBarres, isIos, isAndroid, lierCloseViewer, lierOpenPhoto, lierOpenVideo } from './liens.js';
import { session, page, viewerPost, fixerViewerPost } from './etat.js';

lierCloseViewer(closeViewer);
lierOpenPhoto(openPhoto);
lierOpenVideo(openVideo);

// ---------- Visionneuse ----------


function openViewer(post) {
  if (!$('viewer').hidden) return; // déjà ouvert (double toucher) : une seule entrée d'historique
  fixerViewerPost(post);
  $('viewer-delete').hidden = !canDelete(post);
  entrer($('viewer'), $('viewer').hidden);
  // Fond flou : la vignette de la photo ou de la vidéo (déjà chargée), jamais une adresse autre qu'une image.
  const vignette = post.thumb || post.image || '';
  $('viewer-fond').hidden = !vignette;
  if (vignette) $('viewer-fond').src = vignette; else $('viewer-fond').removeAttribute('src');
  $('viewer').hidden = false;
  couleurBarres();
  $('viewer-caption').textContent = post.text || '';
  empiler({ page, viewer: true });
}

function closeViewer() {
  $('viewer').hidden = true;
  couleurBarres();
  $('viewer-video').pause();
  $('viewer-video').removeAttribute('src');
  $('viewer-video').hidden = true;
  $('viewer-img').hidden = true;
  $('viewer-img').removeAttribute('src');
}

async function openPhoto(post) {
  openViewer(post);
  $('viewer-img').hidden = false;
  $('viewer-img').src = post.thumb || post.image;
  try {
    const src = post.imageUrl || await loadMedia(session.fid, post, 'image');
    if (src && !$('viewer').hidden) $('viewer-img').src = src;
  } catch (err) {
    console.error(err);
  }
}

async function openVideo(post) {
  openViewer(post);
  $('viewer-caption').textContent = 'Chargement de la vidéo…';
  try {
    const src = post.videoUrl || await loadMedia(session.fid, post, 'video');
    if ($('viewer').hidden) return;
    $('viewer-caption').textContent = post.text || '';
    $('viewer-video').hidden = false;
    $('viewer-video').src = src;
    $('viewer-video').play().catch(() => {});
  } catch (err) {
    console.error(err);
    $('viewer-caption').textContent = "La vidéo n'a pas pu être chargée.";
  }
}

$('viewer-close').addEventListener('click', () => history.back());

// Vidéo en grand : nos boutons plutôt que ceux du téléphone (Tanguy, 24/11), comme pour l'aperçu avant envoi.
// Toucher la vidéo la lance ou la met en pause ; la barre avance avec la vidéo et se déplace au doigt.
{
  const v = $('viewer-video');
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const duree = () => (Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0);
  // Le bouton répond tout de suite (il s'estompe le temps que la vidéo parte) ; si elle ne peut pas être lue, on le dit
  // au lieu de laisser un bouton muet (balayage des boutons du 24/11).
  const attendre = (oui) => { $('viewer-play').classList.toggle('attend', oui); $('viewer-play').setAttribute('aria-busy', String(oui)); };
  const basculer = () => {
    if (!v.paused) { v.pause(); return; }
    if (v.ended) v.currentTime = 0;
    attendre(true);
    v.play().then(() => attendre(false), (err) => {
      attendre(false);
      if (err?.name !== 'AbortError') toast("La vidéo ne peut pas être lue pour l'instant.");
    });
  };
  const maj = () => {
    const arret = v.paused;
    $('viewer-play').hidden = !arret || v.hidden;
    const d = duree();
    const part = d ? Math.min(1, v.currentTime / d) : 0;
    $('viewer-temps').value = String(Math.round(part * 1000));
    $('viewer-temps').style.setProperty('--part', `${part * 100}%`);
    $('viewer-duree').textContent = d ? `${mmss(v.currentTime)} / ${mmss(d)}` : mmss(v.currentTime || 0);
  };
  for (const ev of ['play', 'pause', 'ended', 'emptied', 'timeupdate', 'loadedmetadata', 'durationchange', 'seeked']) v.addEventListener(ev, maj);
  v.addEventListener('click', basculer);
  $('viewer-play').addEventListener('click', basculer);
  $('viewer-temps').addEventListener('input', () => { const d = duree(); if (d) v.currentTime = (Number($('viewer-temps').value) / 1000) * d; });
  $('viewer-plein').addEventListener('click', () => {
    // iPhone : seul le plein écran propre à la vidéo existe (webkitEnterFullscreen).
    const ouvrir = v.requestFullscreen ? v.requestFullscreen({ navigationUI: 'hide' }) : Promise.resolve(v.webkitEnterFullscreen?.());
    if (!v.requestFullscreen && !v.webkitEnterFullscreen) { toast("Le plein écran n'existe pas sur ce téléphone."); return; }
    Promise.resolve(ouvrir).catch((err) => { console.warn('Plein écran refusé', err); toast("Le plein écran n'a pas pu s'ouvrir."); });
  });
  document.addEventListener('fullscreenchange', () => $('viewer').classList.toggle('en-plein', document.fullscreenElement === v));
  maj();
}

$('viewer-delete').addEventListener('click', async () => {
  const post = viewerPost;
  const what = post.type === 'video' ? 'cette vidéo' : 'cette photo';
  if (!await askConfirm(`Supprimer ${what} de la tablette ?`)) return;
  history.back();
  try { await removePost(post); toast(post.type === 'video' ? 'Vidéo supprimée' : 'Photo supprimée'); } catch (err) { console.error(err); notice('La suppression a échoué. Vérifiez la connexion.'); }
});

// Enregistrer sur le téléphone : feuille de partage sur iPhone (« Enregistrer l'image »),
// téléchargement ailleurs (la photo arrive dans la galerie, dossier Téléchargements).
$('viewer-save').addEventListener('click', async () => {
  const post = viewerPost;
  const video = post.type === 'video';
  $('viewer-save').disabled = true;
  try {
    const src = (video ? post.videoUrl : post.imageUrl) || await loadMedia(session.fid, post, video ? 'video' : 'image');
    let blob;
    try {
      blob = await (await fetch(src)).blob();
    } catch (err) {
      // Storage refuse la lecture depuis la page (réglage CORS absent) : on ouvre le fichier,
      // un appui long permet alors de l'enregistrer.
      // Jamais autre chose qu'une adresse https (un envoi modifié pourrait contenir « javascript: »).
      if (!/^https:\/\//i.test(String(src))) { notice(video ? "La vidéo n'a pas pu être enregistrée." : "La photo n'a pas pu être enregistrée."); return; }
      window.open(src, '_blank', 'noopener');
      toast("Appuyez longuement sur la photo pour l'enregistrer");
      return;
    }
    const ext = video ? ((post.mime || blob.type).includes('mp4') ? 'mp4' : 'webm') : 'jpg';
    const file = new File([blob], `papote-${post.id}.${ext}`, { type: blob.type || (video ? 'video/mp4' : 'image/jpeg') });
    if (isIos() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (err) {
        // Réseau lent : le fichier a mis plus de quelques secondes à arriver, l'iPhone ne relie plus le partage au
        // toucher et le refuse (NotAllowedError). Avant : « L'enregistrement a échoué », à chaque essai. Le fichier
        // est là : un toucher de plus suffit (nuit du 02/12).
        if (err.name !== 'NotAllowedError') throw err;
        if (await askConfirm(video ? 'La vidéo est prête.' : 'La photo est prête.', 'Enregistrer')) await navigator.share({ files: [file] });
      }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      // Le fichier part dans les téléchargements du navigateur : sur Android il arrive dans la galerie, sur un
      // ordinateur dans le dossier Téléchargements (« dans le téléphone » y était faux, 03/12).
      toast(isAndroid() ? 'Enregistré dans le téléphone' : 'Enregistré dans vos téléchargements');
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error(err);
      notice("L'enregistrement a échoué. Vérifiez la connexion.");
    }
  } finally {
    $('viewer-save').disabled = false;
  }
});


export { closeViewer };
