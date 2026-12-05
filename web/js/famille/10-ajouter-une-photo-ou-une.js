// famille.js, chapitre 10 : Ajouter une photo ou une vidéo
import { fenetreAutoriser, askConfirm, notice, hauteurDouce } from '../ui.js';
import {
  demanderMedia, autorisationManquante, messageMedia, appareilPhotoNoirPossible, etatCamera,
} from '../autorisations.js';
import { prepareVideo, unlockVideo } from '../video.js';
import { filmerPossible, filmerOuvert, ouvrirFilmer, fermerFilmer } from '../filmer.js';
import { $, sansAttendre, ouvrirSelecteur, avecFichiers, MAX_IMAGE_CHARS } from './00-debut.js';
import { icon, toast } from './01-invitations-de-l-accueil-une.js';
import { noticeAvecAide, empiler } from './04-besoin-d-aide-l-assistant.js';
import { MAX_VIDEO_SECONDS, autoriserMedia, paused, arreterSuiviWifi, lierCloseSheets } from './liens.js';
import { page, storage, currentCall, callStarting, stopScan, fixerStopScan } from './etat.js';

lierCloseSheets(closeSheets);

// ---------- Ajouter une photo ou une vidéo ----------

let addMode = null; // 'photo' | 'video'
// Chaque ouverture de la feuille d'envoi a son numéro : un envoi qui finit après la fermeture de sa feuille ne touche
// plus à l'écran (voir le formulaire d'envoi). envoiDeFeuille : la feuille dont l'envoi montre son avancement.
let feuilleNo = 0;
let pendingPhotos = []; // { full, thumb } : data URLs prêtes à envoyer
let pendingVideo = null; // { base64, mime, thumb, duration }
let preparationPhoto = 0; // préparations de photos en cours (témoin de « Envoyer une photo »)

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = (err) => { URL.revokeObjectURL(url); reject(err); };
    img.src = url;
  });
}

function resize(img, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

// Avec Storage, pas de limite de 1 Mo : photo plus nette (2048 px). Sinon, on reste sous 1 Mo.
function fullSize(img, forBase = false) {
  if (storage && !forBase) return resize(img, 2048, 0.88);
  let maxSide = 1600;
  let quality = 0.82;
  for (;;) {
    const dataUrl = resize(img, maxSide, quality);
    if (dataUrl.length <= MAX_IMAGE_CHARS || maxSide <= 600) return dataUrl;
    if (quality > 0.6) quality -= 0.1;
    else maxSide -= 200;
  }
}

async function compressPhoto(file) {
  const img = await loadImage(file);
  // small : aperçu léger quand la photo fait partie d'un envoi de plusieurs photos.
  return { full: fullSize(img), thumb: resize(img, 800, 0.72), small: resize(img, 480, 0.65) };
}

// Témoin de « Envoyer une photo » (essai iPhone du 2/12 : bouton sans effet à la première connexion, cause non
// trouvée sur les téléphones imités) : chaque étape est notée ici. Un toucher sans effet, une galerie refermée sans
// réponse, une photo illisible ou une préparation qui ne finit pas partent au relevé des incidents (boîte noire de
// index.html) avec les dernières étapes. Rien ne change à l'écran ; 3 relevés au plus par ouverture de l'appli.
const filPhoto = [];
let alertesPhoto = 0;
let ouverturePhoto = 0; // dernière ouverture de la feuille d'envoi
let refusPhoto = 0; // dernier « en pause » (un mot est déjà affiché : pas un toucher sans effet)
// Feuille d'envoi ouverte : le fil est gardé le temps de l'onglet. Un iPhone à court de mémoire recharge la page au
// retour de l'appareil photo (la photo est perdue, l'accueil revient : « ça n'a rien fait ») : au rechargement, le fil
// resté là le dit au relevé.
const FIL_PHOTO_KEY = 'papote.filPhoto';
let feuillePhoto = false;
function notePhoto(mot) {
  filPhoto.push(`${Math.round(performance.now() / 100) / 10} ${mot}`);
  if (filPhoto.length > 10) filPhoto.shift();
  if (feuillePhoto) { try { sessionStorage.setItem(FIL_PHOTO_KEY, filPhoto.join(' > ')); } catch (e) { /* rien */ } }
}
function finFeuillePhoto() {
  feuillePhoto = false;
  try { sessionStorage.removeItem(FIL_PHOTO_KEY); } catch (e) { /* rien */ }
}
try {
  const avant = sessionStorage.getItem(FIL_PHOTO_KEY);
  sessionStorage.removeItem(FIL_PHOTO_KEY);
  if (avant) { alertesPhoto++; window.__papoteNoter?.(`photo : appli rechargée, feuille d'envoi ouverte | ${avant}`); }
} catch (e) { /* rien */ }
function alertePhoto(quoi) {
  if (alertesPhoto >= 3) return;
  alertesPhoto++;
  try { window.__papoteNoter?.(`photo : ${quoi} | ${filPhoto.join(' > ')}`); } catch (e) { /* rien */ }
}
const decrire = (el) => (el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`.slice(0, 60) : 'rien');
// Un vrai toucher sur un bouton « Envoyer une photo » qui n'ouvre rien en 0,8 s : relevé, avec ce qui était dessus.
// Pas pendant un défilement, ni sous une fenêtre visible (petit guide, question, appel) : là, c'est normal.
let doigtPhoto = null;
document.addEventListener('pointerdown', (e) => { doigtPhoto = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
document.addEventListener('pointerup', (e) => {
  const depart = doigtPhoto;
  doigtPhoto = null;
  if (!depart || Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 10 || !$('sheet-post').hidden) return;
  const bouton = [$('photo-nudge'), ...document.querySelectorAll('.fab[data-add="photo"]')].find((b) => {
    const r = b.getClientRects()[0];
    return r && getComputedStyle(b).visibility !== 'hidden' && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if (!bouton) return;
  const dessus = document.elementFromPoint(e.clientX, e.clientY);
  if (dessus?.closest('.guide-back, .dialog-back, dialog, .sheet, #call, #incoming, #viewer, .liste-papote-menu, #hors-ligne, .toast')) return;
  notePhoto('toucher');
  const quand = performance.now();
  setTimeout(() => {
    if (!$('sheet-post').hidden || refusPhoto >= quand || ouverturePhoto >= quand) return; // >= : l'horloge d'un iPhone est arrondie à la milliseconde
    alertePhoto(`toucher sans effet (dessus : ${decrire(dessus)}${bouton.contains(dessus) ? '' : ', hors du bouton'})`);
  }, 800);
}, { capture: true, passive: true });
// Galerie ou appareil photo demandés : si l'on retouche l'appli sans qu'aucune photo ni annulation ne soit arrivée.
let choixAttendu = 0;
function attendreChoix(quoi) {
  notePhoto(quoi);
  choixAttendu = performance.now();
}
document.addEventListener('pointerdown', () => {
  if (!choixAttendu || performance.now() - choixAttendu < 1500) return;
  const depuis = choixAttendu;
  setTimeout(() => {
    if (choixAttendu !== depuis) return;
    choixAttendu = 0;
    alertePhoto('galerie ou appareil photo refermés sans photo ni annulation');
    if (dernierChoix === 'camera') appareilPhotoSansPhoto();
  }, 1500);
}, { capture: true, passive: true });
for (const id of ['in-photo-camera', 'in-photo-gallery']) {
  $(id).addEventListener('cancel', () => { choixAttendu = 0; notePhoto('annulé'); if (id === 'in-photo-camera') appareilPhotoSansPhoto(); });
}

// Appareil photo noir (vrai iPhone, Chrome, 03/12). Sur iPhone, Chrome, Firefox et Edge ouvrent l'appareil photo du
// téléphone sur un écran noir quand l'iPhone ne le leur autorise pas, et la page n'en sait rien : Papote ne peut ni
// le voir ni le redemander. Deux protections :
//   - le navigateur dit lui-même que la caméra n'est pas autorisée : la fenêtre Papote s'ouvre à la place, avec le
//     chemin dans les Réglages de l'iPhone pour CE navigateur ;
//   - sinon, si l'appareil photo revient sans photo, une ligne « L'appareil photo est resté noir ? » ouvre cette
//     même fenêtre. « Réessayer » rouvre l'appareil photo pendant le toucher.
let cameraSue = null;
let dernierChoix = '';
function montrerCameraNoire(oui) {
  const el = $('camera-noire');
  if (el.hidden === !oui) return;
  hauteurDouce($('form-post'), () => { el.hidden = !oui; });
}
function appareilPhotoSansPhoto() {
  if (!appareilPhotoNoirPossible() || addMode !== 'photo' || $('sheet-post').hidden || pendingPhotos.length) return;
  notePhoto('appareil photo revenu sans photo');
  montrerCameraNoire(true);
}
async function expliquerCameraNoire() {
  notePhoto('fenêtre appareil photo non autorisé');
  // Deux causes possibles, que la page ne sait pas distinguer : un appel en cours sur le téléphone (la caméra est
  // prise), ou l'appareil photo pas autorisé à ce navigateur dans les Réglages.
  const m = messageMedia({ camera: 'bloque' }, 'photo');
  // « Réessayer » rouvre l'appareil photo, sans recharger Papote (la photo en cours serait perdue).
  const etapes = m.etapes.map((e, i, t) => (i === t.length - 1 ? { ...e, texte: 'Touchez « Réessayer ».' } : e));
  const v = { ...m, etapes, titre: 'Appareil photo resté noir', texte: 'Vous êtes en appel ? Raccrochez d\'abord. Sinon, pour autoriser l\'appareil photo :' };
  await fenetreAutoriser(v, async () => {
    attendreChoix('appareil photo');
    dernierChoix = 'camera';
    ouvrirSelecteur('in-photo-camera');
    return {};
  });
}
$('camera-noire').addEventListener('click', expliquerCameraNoire);

function openAdd(kind, titre) {
  if (paused()) { refusPhoto = performance.now(); notePhoto('en pause'); return; }
  if (!$('sheet-post').hidden) { notePhoto('déjà ouverte'); return; } // double toucher : une seule entrée d'historique
  feuillePhoto = true;
  notePhoto(`ouverte ${kind}`);
  ouverturePhoto = performance.now();
  addMode = kind;
  pendingPhotos = [];
  pendingVideo = null;
  $('post-title').textContent = titre || (kind === 'photo' ? 'Envoyer une photo' : 'Envoyer une vidéo');
  $('pick-camera-label').textContent = kind === 'photo' ? 'Appareil photo' : 'Filmer';
  $('pick-gallery-label').textContent = 'Galerie';
  $('post-text').value = '';
  compterLegende();
  setStatus('');
  $('camera-noire').hidden = true;
  cameraSue = null;
  cameraVerifieeLe = -Infinity;
  if (kind === 'photo' && appareilPhotoNoirPossible()) etatCamera().then((e) => { cameraSue = e; });
  syncAddSheet();
  $('sheet-post').hidden = false;
  empiler({ page, sheet: true });
}

// Légende : 60 caractères au plus (5 lignes à côté de la photo sur la tablette).
const LEGENDE_MAX = 60;
function compterLegende() {
  $('post-text-compte').textContent = `${$('post-text').value.length} / ${LEGENDE_MAX}`;
}
$('post-text').addEventListener('input', compterLegende);

// Avant le choix : les deux boutons ; après : l'aperçu, la légende et « Envoyer ».
function syncAddSheet() {
  const chosen = addMode === 'photo' ? pendingPhotos.length > 0 : !!pendingVideo;
  $('pickers').hidden = chosen;
  if (chosen) $('camera-noire').hidden = true;
  $('video-hint').hidden = addMode !== 'video' || chosen;
  $('post-extra').hidden = !chosen;
  $('previews').hidden = addMode !== 'photo';
  $('video-review').hidden = addMode !== 'video' || !chosen;
  renderPreviews();
}

function closeSheets() {
  if (!$('sheet-post').hidden) {
    notePhoto(`fermée${pendingPhotos.length ? ` avec ${pendingPhotos.length} photo(s)` : ''}`);
    if (preparationPhoto) alertePhoto('feuille fermée pendant la préparation');
    choixAttendu = 0;
    finFeuillePhoto();
    // Fermée pendant « Envoi… » : l'envoi continue derrière ; la feuille, elle, se rouvrira neuve.
    feuilleNo++;
    if ($('form-post').classList.contains('busy')) setBusy('');
  }
  $('sheet-post').hidden = true;
  $('video-go').hidden = true;
  $('sheet-reminder').hidden = true;
  $('sheet-wifi').hidden = true;
  stopScan?.();
  fixerStopScan(null);
  arreterSuiviWifi();
  oublierApercuVideo();
  pendingPhotos = [];
  pendingVideo = null;
}

document.querySelectorAll('.fab[data-add]').forEach((fab) => {
  fab.addEventListener('click', () => openAdd(fab.dataset.add));
});
$('photo-nudge').addEventListener('click', () => openAdd('photo'));
$('post-close').addEventListener('click', () => history.back());
$('sheet-post').addEventListener('click', (e) => { if (e.target === $('sheet-post')) history.back(); });

function oublierApercuVideo() {
  const v = $('video-preview');
  v.pause();
  if (v.src.startsWith('blob:')) URL.revokeObjectURL(v.src);
  v.removeAttribute('src');
  v.load();
}

// Aperçu de la vidéo avant envoi : nos boutons plutôt que ceux du navigateur (petits, et leur plein
// écran ne s'ouvrait plus). Toucher la vidéo la lance ou la met en pause.
function lireApercu(depuisDebut) {
  const v = $('video-preview');
  if (depuisDebut || v.ended) v.currentTime = 0;
  v.play().catch(() => {});
}
$('video-play').addEventListener('click', () => lireApercu(false));
$('video-preview').addEventListener('click', () => {
  const v = $('video-preview');
  if (v.paused) lireApercu(false); else v.pause();
});
for (const ev of ['play', 'pause', 'ended', 'emptied']) {
  $('video-preview').addEventListener(ev, () => { $('video-play').hidden = !$('video-preview').paused; });
}
$('video-plein').addEventListener('click', () => {
  const v = $('video-preview');
  // iPhone : seul le plein écran propre à la vidéo existe (webkitEnterFullscreen).
  const ouvrir = v.requestFullscreen ? v.requestFullscreen({ navigationUI: 'hide' }) : Promise.resolve(v.webkitEnterFullscreen?.());
  Promise.resolve(ouvrir).catch((err) => console.warn('Plein écran refusé', err)).finally(() => lireApercu(v.ended));
});
// Changer de vidéo : « Refilmer » rouvre la caméra, « Galerie » la galerie du téléphone. La vidéo d'avant
// reste tant qu'aucune autre ne la remplace (caméra annulée, rien choisi dans la galerie).
$('video-refilmer').addEventListener('click', () => filmer());
$('video-autre').addEventListener('click', () => {
  unlockVideo();
  ouvrirSelecteur('in-video-gallery');
});

// « Filmer » : la caméra dans Papote (filmer.js). Sans elle (vieux navigateur, caméra refusée),
// l'appareil photo du téléphone comme avant.
function filmer() {
  if (currentCall || callStarting) { notice('Un appel est en cours. Raccrochez, puis réessayez.'); return; }
  if (!filmerPossible()) { ouvrirAppareilVerifie(CIBLE_FILM); return; }
  if (filmerOuvert()) return; // déjà ouverte (double toucher)
  empiler({ page, sheet: true, filmer: true });
  ouvrirFilmer({
    max: MAX_VIDEO_SECONDS,
    onRefus: (err, contraintes) => autoriserMedia(err, contraintes, 'film', appareilPhotoNoirPossible() ? null : 'Filmer avec l\'appareil photo du téléphone'),
    onVideo: (v) => {
      oublierApercuVideo();
      pendingVideo = v;
      $('video-preview').src = URL.createObjectURL(v.blob);
      setStatus('');
      syncAddSheet();
    },
  });
}
$('filmer-repli').addEventListener('click', () => {
  // La caméra de Papote se ferme d'abord (elle tient la caméra), puis l'appareil photo du téléphone, vérifié lui aussi.
  const direct = !appareilPhotoNoirPossible() || cameraVerifiee();
  if (direct) ouvrirAppareilDirect(CIBLE_FILM);
  history.back();
  if (!direct) setTimeout(() => sansAttendre($('pick-camera'), ouvrirAppareilVerifie(CIBLE_FILM)), 300);
});
// Un appel qui arrive ou qui part : la caméra est libérée (ce qui était filmé est gardé).
for (const id of ['incoming', 'call']) {
  new MutationObserver(() => {
    if (!$(id).hidden && filmerOuvert()) fermerFilmer();
  }).observe($(id), { attributes: true, attributeFilter: ['hidden'] });
}

// Vérification AVANT d'ouvrir l'appareil photo (Tanguy, 04/12 : « on devrait lancer d'abord un check et afficher une
// popup, plutôt que de dire écran noir »). Là où l'appareil photo peut s'ouvrir noir (Chrome, Firefox, Edge d'iPhone),
// Papote allume la caméra une fraction de seconde pour savoir si elle répond :
//   - pas autorisée : la fenêtre Papote avec le chemin dans les Réglages, l'appareil photo ne s'ouvre pas ;
//   - déjà prise (appel en cours) : un mot pour raccrocher d'abord ;
//   - elle répond : l'appareil photo s'ouvre, comme avant.
// Ailleurs (Safari, appli installée, Android), l'appareil photo du téléphone n'a pas besoin de cette autorisation :
// rien n'est vérifié, pour ne pas faire apparaître une demande d'autorisation inutile.
// Depuis la revue « chaque bouton vérifie avant d'ouvrir » (04/12), TOUS les boutons qui ouvrent l'appareil photo du
// téléphone passent par ouvrirAppareilVerifie : photo à envoyer, film (repli, message vidéo après un appel sans
// réponse, vieux téléphone), ma photo, photo de la tablette. cible : { id du champ, usage ('photo' ou 'film'),
// encore() : l'écran d'où l'on a touché est toujours là, avant() : à noter juste avant l'ouverture, redire : le petit
// mot si le toucher est périmé et que le bouton est encore sous le doigt }.
let cameraVerifieeLe = -Infinity;
let verificationCamera = false;
const cameraVerifiee = () => performance.now() - cameraVerifieeLe < 120_000;
const CIBLE_PHOTO = {
  id: 'in-photo-camera', usage: 'photo',
  encore: () => addMode === 'photo' && !$('sheet-post').hidden,
  avant: () => { attendreChoix('appareil photo'); dernierChoix = 'camera'; },
  redire: 'C\'est autorisé. Touchez de nouveau « Appareil photo ».',
};
const CIBLE_FILM = {
  id: 'in-video-camera', usage: 'film',
  encore: () => addMode === 'video' && !$('sheet-post').hidden,
  avant: () => unlockVideo(),
  redire: 'C\'est autorisé. Touchez de nouveau « Filmer ».',
};
function ouvrirAppareilDirect(cible) {
  cible.avant?.();
  ouvrirSelecteur(cible.id);
}
// Lève l'erreur de la caméra si elle ne répond pas ; sinon ouvre l'appareil photo du téléphone.
async function verifierPuisOuvrir(cible) {
  if (verificationCamera) return;
  verificationCamera = true;
  try {
    const flux = await demanderMedia({ video: true, audio: false }, true);
    flux.getTracks().forEach((t) => t.stop());
  } finally {
    verificationCamera = false;
  }
  cameraVerifieeLe = performance.now();
  notePhoto('caméra vérifiée');
  if (cible.encore && !cible.encore()) return;
  // Le téléphone n'ouvre l'appareil photo que « pendant un toucher ». Si la demande d'autorisation a duré, le toucher
  // est périmé : on le dit, et le toucher suivant ouvre tout de suite (plus rien à vérifier).
  if (navigator.userActivation && !navigator.userActivation.isActive) {
    if (cible.redire) { toast(cible.redire); return; }
    // Le bouton touché n'est plus à l'écran (fenêtre refermée) : un bouton pour ouvrir, pendant ce nouveau toucher.
    if (await askConfirm('L\'appareil photo est autorisé.', 'Ouvrir l\'appareil photo')) ouvrirAppareilDirect(cible);
    return;
  }
  ouvrirAppareilDirect(cible);
}
async function cameraPasPrete(err, cible) {
  if (!autorisationManquante(err)) {
    notePhoto(`caméra pas prête : ${err && err.name}`);
    await notice(err && err.name === 'NotFoundError' ? 'Aucune caméra n\'a été trouvée sur ce téléphone.' : 'La caméra est déjà prise, peut-être par un appel en cours. Raccrochez, puis réessayez.');
    return;
  }
  notePhoto('fenêtre appareil photo non autorisé (avant ouverture)');
  const m = messageMedia(err.media, cible.usage);
  // « Réessayer » revérifie puis ouvre l'appareil photo, sans recharger Papote.
  const v = m.etapes
    ? { ...m, titre: 'Appareil photo non autorisé', texte: 'Pour autoriser l\'appareil photo :', etapes: m.etapes.map((e, i, t) => (i === t.length - 1 ? { ...e, texte: 'Touchez « Réessayer ».' } : e)) }
    : m;
  const r = await fenetreAutoriser(v, async () => { await verifierPuisOuvrir(cible); return { getTracks: () => [] }; });
  if (r && r.err) await cameraPasPrete(r.err, cible);
}
async function ouvrirAppareilVerifie(cible, su = null) {
  // Pendant un appel, la caméra et le micro servent à l'appel : l'appareil photo s'ouvrirait noir ou couperait l'appel
  // (possible quand une fenêtre « Appareil photo / Galerie » était ouverte au moment où l'appel a commencé).
  if (currentCall || callStarting) { await notice('Un appel est en cours. Raccrochez, puis réessayez.'); return; }
  // Rien à vérifier : Safari, appli installée, Android (l'appareil photo du téléphone n'a pas besoin de l'autorisation).
  if (!appareilPhotoNoirPossible() || cameraVerifiee()) { ouvrirAppareilDirect(cible); return; }
  // Le navigateur dit déjà que la caméra n'est pas autorisée : la fenêtre tout de suite.
  if (su === 'denied') { const err = new Error('caméra non autorisée'); err.name = 'NotAllowedError'; err.media = { camera: 'bloque' }; await cameraPasPrete(err, cible); return; }
  try { await verifierPuisOuvrir(cible); } catch (err) { await cameraPasPrete(err, cible); }
}
$('pick-camera').addEventListener('click', () => {
  if (addMode === 'video') { filmer(); return undefined; }
  return ouvrirAppareilVerifie(CIBLE_PHOTO, cameraSue);
});
$('pick-gallery').addEventListener('click', () => {
  dernierChoix = 'galerie';
  if (addMode === 'video') unlockVideo();
  else attendreChoix('galerie');
  ouvrirSelecteur(addMode === 'photo' ? 'in-photo-gallery' : 'in-video-gallery');
});

// iPhone : si le téléphone bloque la lecture de la vidéo (son), un toucher la relance.
function demanderToucherVideo(lancer) {
  return new Promise((resolve, reject) => {
    const btn = $('video-go');
    setStatus('');
    btn.hidden = false;
    btn.onclick = () => {
      btn.hidden = true;
      btn.onclick = null;
      lancer().then(resolve, reject);
    };
  });
}

function renderPreviews() {
  const box = $('previews');
  box.replaceChildren();
  pendingPhotos.forEach((photo, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'preview';
    const img = document.createElement('img');
    img.src = photo.thumb;
    img.alt = '';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.append(icon('close'));
    remove.setAttribute('aria-label', 'Retirer cette photo');
    remove.addEventListener('click', () => {
      pendingPhotos.splice(i, 1);
      syncAddSheet();
    });
    wrap.append(img, remove);
    box.append(wrap);
  });
}

function setBusy(label) {
  const btn = $('btn-send');
  for (const id of ['btn-send', 'post-text', 'pick-camera', 'pick-gallery', 'video-refilmer', 'video-autre']) $(id).disabled = !!label;
  $('form-post').classList.toggle('busy', !!label);
  btn.replaceChildren();
  if (label) {
    const spin = document.createElement('span');
    spin.className = 'spinner';
    btn.append(spin, label);
  } else {
    btn.textContent = 'Envoyer';
    $('send-progress').hidden = true;
    $('send-progress').firstElementChild.style.width = '0';
  }
}

function setStatus(text) {
  $('post-status').textContent = text;
  $('post-status').hidden = !text;
}

async function onPhotosChosen(e) {
  const files = Array.from(e.target.files || []);
  choixAttendu = 0;
  notePhoto(`${files.length} fichier(s) ${files.slice(0, 2).map((f) => `${f.type || '?'} ${Math.round(f.size / 1000)} ko`).join(', ')}`);
  if (!files.length) alertePhoto('aucun fichier reçu');
  // Le champ n'est vidé qu'APRÈS la lecture des fichiers (copie provisoire de Safari, voir avecFichiers).
  try { await addPhotoFiles(files); } finally { e.target.value = ''; }
}

const MAX_PHOTOS = 5;

async function addPhotoFiles(all) {
  if (!all.length) return;
  const room = MAX_PHOTOS - pendingPhotos.length;
  const files = all.slice(0, Math.max(0, room));
  if (all.length > room) {
    const gardees = files.length === 0 ? 'aucune autre n\'est ajoutée' : files.length === 1 ? 'seule la première est gardée' : `les ${files.length} premières sont gardées`;
    notice(`${MAX_PHOTOS} photos au plus par envoi : ${gardees}.`);
  }
  setStatus('Préparation…');
  preparationPhoto++;
  const tropLong = setTimeout(() => alertePhoto('préparation de plus de 20 s'), 20_000);
  for (const file of files) {
    try {
      pendingPhotos.push(await compressPhoto(file));
    } catch (err) {
      console.error(err);
      alertePhoto(`photo illisible (${file.type || '?'}, ${Math.round(file.size / 1000)} ko)`);
      noticeAvecAide(`La photo « ${file.name} » n'a pas pu être lue.`);
    }
  }
  clearTimeout(tropLong);
  preparationPhoto--;
  notePhoto(`prêtes ${pendingPhotos.length}`);
  setStatus('');
  syncAddSheet();
}

function onVideoChosen(e) {
  return avecFichiers(e, ([file]) => addVideoFile(file));
}

async function addVideoFile(file) {
  if (!file) return;
  // La nouvelle vidéo remplace l'ancienne : plus d'aperçu ni d'« Envoyer » pendant sa préparation.
  pendingVideo = null;
  oublierApercuVideo();
  syncAddSheet();
  $('pickers').hidden = true;
  $('video-hint').hidden = false;
  try {
    const result = await prepareVideo(file, (done, total) => {
      // « 1 / 3 s » ne parlait pas (banc du 19/11) : on dit ce qui se passe et que rien n'est encore parti.
      // « Restez sur cet écran » sonnait comme un envoi en cours qu'on n'osait plus fermer (tests du 21/11 : Marc, Paul).
      setStatus(`On prépare votre vidéo (${Math.round(done)} s sur ${Math.round(total)}). Rien n'est encore envoyé.`);
    }, MAX_VIDEO_SECONDS, demanderToucherVideo);
    pendingVideo = { blob: result.blob, mime: result.mime, thumb: result.thumb, duration: result.duration };
    oublierApercuVideo();
    $('video-preview').src = URL.createObjectURL(result.blob);
    setStatus('');
  } catch (err) {
    console.error(err);
    setStatus("Cette vidéo n'a pas pu être préparée.");
  }
  syncAddSheet();
}

$('in-photo-camera').addEventListener('change', onPhotosChosen);
$('in-photo-gallery').addEventListener('change', onPhotosChosen);
$('in-video-camera').addEventListener('change', onVideoChosen);
$('in-video-gallery').addEventListener('change', onVideoChosen);


export {
  addMode, feuilleNo, pendingPhotos, pendingVideo, loadImage, fullSize, openAdd, compterLegende, closeSheets, filmer,
  ouvrirAppareilVerifie, setBusy, setStatus, MAX_PHOTOS, addPhotoFiles, addVideoFile,
};
