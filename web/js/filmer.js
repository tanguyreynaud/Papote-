// Filmer dans Papote (29/10, choix de Tanguy) : la caméra dans la page plutôt que l'appareil photo du
// téléphone, dont l'écran d'après-film (refaire / revoir / valider) n'était pas clair. La vidéo sort
// déjà légère (960 px, 1,1 Mbit/s) : pas de « Préparation de la vidéo… » après.

import { pickMime } from './video.js';
import { demanderMedia, autorisationManquante } from './autorisations.js';

const MAX_SIDE = 960;
const $ = (id) => document.getElementById(id);

let flux = null;
let enregistreur = null;
let face = 'environment';
let minuteur = null;
let rendre = null; // ({ blob, mime, thumb, duration }) => void
let fini = null; // () => void : la caméra est fermée (vidéo ou non)
let siRefus = null; // (err, contraintes) => flux | 'repli' | null : caméra ou micro pas autorisé (fenêtre Papote)
let maxSecondes = 60;
let jeter = false; // « Annuler » pendant le film : ce qui a été filmé n'est pas gardé

/** La caméra dans la page est possible dans ce navigateur. */
export const filmerPossible = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

/** La caméra est ouverte. */
export const filmerOuvert = () => !$('filmer').hidden;

function temps(s) {
  const n = Math.floor(s);
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

function afficherTemps(s) {
  $('filmer-temps').textContent = `${temps(s)} / ${temps(maxSecondes)}`;
}

function arreterFlux() {
  flux?.getTracks().forEach((t) => t.stop());
  flux = null;
  $('filmer-live').srcObject = null;
}

const TEXTE_ERREUR = "Papote n'arrive pas à ouvrir la caméra. Une autre appli l'utilise peut-être.";
// Vrai test du 05/12 (iPhone, appli installée sur l'écran d'accueil) : la caméra s'ouvrait sans image, écran noir.
const TEXTE_NOIR = "L'image de la caméra n'arrive pas dans Papote. L'appareil photo du téléphone, lui, marche.";

// Vraie image ou écran noir ? Une caméra qui marche n'envoie jamais une image où tout est exactement noir
// (même dans le noir il y a du bruit) ; une piste coupée ou sans taille n'envoie rien.
function imageArrivee(v, f) {
  const piste = f?.getVideoTracks()[0];
  if (!piste || piste.readyState === 'ended' || piste.muted) return false;
  if (!v.videoWidth) return false;
  try {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(v, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] || d[i + 1] || d[i + 2]) return true;
    return false;
  } catch { return true; } // lecture impossible : on ne bloque pas
}

function etat(nom, texte = TEXTE_ERREUR) {
  // nom : 'attente' (caméra qui s'ouvre), 'pret', 'film', 'erreur'
  if (nom === 'erreur') $('filmer-erreur-texte').textContent = texte;
  $('filmer').dataset.etat = nom;
  $('filmer-rec').disabled = nom !== 'pret' && nom !== 'film';
  $('filmer-rec').setAttribute('aria-label', nom === 'film' ? 'Arrêter' : 'Filmer');
  $('filmer-rec-label').textContent = nom === 'film' ? 'Arrêter' : 'Filmer';
  $('filmer-tourner').disabled = nom !== 'pret';
  $('filmer-erreur').hidden = nom !== 'erreur';
}

async function ouvrirFlux() {
  arreterFlux();
  etat('attente');
  const contraintes = {
    video: { facingMode: face, width: { ideal: MAX_SIDE }, height: { ideal: 540 } },
    audio: { echoCancellation: true, noiseSuppression: true },
  };
  try {
    // Demandé pendant le toucher sur « Filmer » : le téléphone affiche sa fenêtre « Autoriser ».
    flux = await demanderMedia(contraintes);
  } catch (err) {
    console.warn('Caméra indisponible', err);
    if (!autorisationManquante(err) || !siRefus) { etat('erreur'); return; }
    // Pas encore autorisé, ou bloqué : la fenêtre Papote le dit et redemande ; sinon l'appareil photo du téléphone.
    const r = await siRefus(err, contraintes).catch(() => null);
    if (!filmerOuvert()) { if (r && r.getTracks) r.getTracks().forEach((t) => t.stop()); return; }
    if (r === 'repli') { $('filmer-repli').click(); return; }
    if (!r) { jeter = true; history.back(); return; }
    flux = r;
  }
  if (!filmerOuvert()) { arreterFlux(); return; }
  $('filmer-live').classList.toggle('miroir', face === 'user');
  $('filmer-live').srcObject = flux;
  $('filmer-live').play().catch(() => {});
  // « Filmer » seulement une fois l'image arrivée (sinon l'aperçu de la vidéo serait vide).
  const live = $('filmer-live');
  if (!live.videoWidth) await new Promise((r) => { live.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });
  if (!filmerOuvert() || live.srcObject !== flux) return;
  // Jamais d'écran noir avec un bouton « Filmer » : on attend la première vraie image (3 s au plus),
  // sinon le message calme avec « Réessayer » et « Filmer avec l'appareil photo du téléphone ».
  const fin = Date.now() + 3000;
  while (!imageArrivee(live, flux) && Date.now() < fin) {
    await new Promise((r) => setTimeout(r, 200));
    if (!filmerOuvert() || live.srcObject !== flux) return;
  }
  if (!imageArrivee(live, flux)) { arreterFlux(); etat('erreur', TEXTE_NOIR); return; }
  afficherTemps(0);
  etat('pret');
}

/**
 * Ouvre la caméra. onVideo reçoit { blob, mime, thumb, duration } quand on arrête de filmer ;
 * onFin est appelé quand la caméra se ferme, avec ou sans vidéo.
 */
export function ouvrirFilmer({ max = 60, onVideo, onFin, onRefus } = {}) {
  siRefus = onRefus || null;
  maxSecondes = max;
  jeter = false;
  rendre = onVideo;
  fini = onFin;
  $('filmer').hidden = false;
  ouvrirFlux();
}

/** Ferme la caméra ; un film en cours est gardé (onVideo) avant la fermeture. */
export function fermerFilmer() {
  if (!filmerOuvert()) return;
  if (enregistreur && enregistreur.state !== 'inactive') {
    enregistreur.onstop = null;
    terminer(true);
  }
  clearInterval(minuteur);
  minuteur = null;
  arreterFlux();
  $('filmer').hidden = true;
  const f = fini;
  fini = null;
  f?.();
}

// Image d'aperçu (fil et tablette) : une image de la caméra, au plus 960 px.
function vignette() {
  const v = $('filmer-live');
  if (!v.videoWidth) return '';
  const k = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * k);
  c.height = Math.round(v.videoHeight * k);
  const g = c.getContext('2d');
  if (face === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

let morceaux = [];
let debut = 0;
let thumb = '';

function demarrer() {
  if (!flux) return;
  const mimeType = pickMime();
  try {
    enregistreur = new MediaRecorder(flux, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 1_100_000,
      audioBitsPerSecond: 64_000,
    });
  } catch (err) {
    console.warn('Enregistrement impossible', err);
    etat('erreur');
    return;
  }
  morceaux = [];
  thumb = vignette();
  enregistreur.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
  enregistreur.onstop = () => terminer(false);
  enregistreur.start(500);
  debut = performance.now();
  etat('film');
  afficherTemps(0);
  minuteur = setInterval(() => {
    const s = (performance.now() - debut) / 1000;
    afficherTemps(Math.min(s, maxSecondes));
    // Une image un peu après le début : la première est souvent sombre (caméra qui s'ajuste).
    if (s > 0.6 && s < 1) thumb = vignette() || thumb;
    if (s >= maxSecondes) arreter();
  }, 200);
}

function arreter() {
  clearInterval(minuteur);
  minuteur = null;
  if (enregistreur && enregistreur.state !== 'inactive') enregistreur.stop();
}

// Le film est fini : la vidéo part vers l'aperçu (onVideo), puis la caméra se ferme (sauf si c'est déjà fait).
function terminer(enFermant) {
  const rec = enregistreur;
  enregistreur = null;
  clearInterval(minuteur);
  minuteur = null;
  const duree = Math.max(1, Math.round(Math.min((performance.now() - debut) / 1000, maxSecondes)));
  const mime = (rec.mimeType || 'video/webm').split(';')[0];
  const remettre = (parts) => {
    const blob = new Blob(parts, { type: mime });
    if (blob.size && !jeter) rendre?.({ blob, mime, thumb, duration: duree });
  };
  if (enFermant) {
    // Fermeture pendant le film (appel qui arrive, app quittée…) : on garde ce qui a été filmé.
    const parts = morceaux;
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => remettre(parts);
    rec.stop();
    return;
  }
  remettre(morceaux);
  if (filmerOuvert()) history.back();
}

$('filmer-rec').addEventListener('click', () => {
  if (enregistreur) arreter(); else demarrer();
});
$('filmer-tourner').addEventListener('click', () => {
  face = face === 'environment' ? 'user' : 'environment';
  return ouvrirFlux();
});
$('filmer-annuler').addEventListener('click', () => {
  jeter = true;
  history.back();
});
$('filmer-reessayer').addEventListener('click', () => ouvrirFlux());
// Papote passe derrière (écran éteint, autre app) : on arrête de filmer et on garde la vidéo.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && enregistreur) arreter();
});
