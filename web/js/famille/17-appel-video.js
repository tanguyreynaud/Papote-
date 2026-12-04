// famille.js, chapitre 17 : Appel vidéo
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import { fenetreAutoriser, deOuD, voileSortie } from '../ui.js';
import { demanderMedia, autorisationManquante, messageMedia, appareil } from '../autorisations.js';
import { $ } from './00-debut.js';
import { cleApp } from './04-besoin-d-aide-l-assistant.js';
import { hangupCall, lierRecolorerBarres, lierAutoriserMedia } from './liens.js';
import {
  session, currentCall, fermerAutorisationAppel, fixerFermerAutorisationAppel, tabletCanCall, tabletInCall,
  callStarting,
} from './etat.js';

lierRecolorerBarres(recolorerBarres);
lierAutoriserMedia(autoriserMedia);

// ---------- Appel vidéo ----------


// ---------- Appel dans l'app Android ----------
// Dans Chrome (l'app Android ouvre l'app famille dans Chrome), Android coupe le micro et la caméra
// dès qu'on passe à une autre app. L'app Android a donc son propre écran d'appel (AppelEnCours,
// telephone/) : cette même page dans une WebView, avec la notification « Appel en cours » qui garde
// micro et caméra en arrière-plan, comme WhatsApp.
// - Dans cette WebView (window.PapoteNatif) : la page dit à l'app où en est l'appel.
// - Dans Chrome ouvert par l'app : « Répondre » et « Appel vidéo » passent la main à cet écran,
//   connecté au même compte par un jeton du serveur (jetonAppelNatif). Sans jeton, l'appel reste ici.
function etatNatif(etat, video) {
  if (!window.PapoteNatif) return;
  try { window.PapoteNatif.etat(etat, (session && session.family && session.family.name) || '', !!video); } catch (e) { /* rien */ }
}
function finNatif() {
  if (!window.PapoteNatif) return;
  try { window.PapoteNatif.fin(); } catch (e) { /* rien */ }
}
// Bouton « Raccrocher » de la notification de l'app.
window.papoteRaccrocher = () => {
  hangupCall();
  leaveCallScreen();
};

function ouvertParAppAndroid() {
  if (window.PapoteNatif) return false;
  try { return sessionStorage.getItem('papote.app') === '1'; } catch (e) { return false; }
}
let jetonNatif = null; // { connexion, le } : valable 1 h, redemandé toutes les 50 min
async function chargerJetonNatif() {
  if (!ouvertParAppAndroid() || !session) return;
  try {
    const r = await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'jetonAppelNatif')({});
    jetonNatif = r.data && r.data.connexion ? { connexion: r.data.connexion, le: Date.now() } : null;
  } catch (err) {
    console.warn('Jeton de l\'écran d\'appel de l\'app Android', err);
    jetonNatif = null;
  }
}
setInterval(chargerJetonNatif, 50 * 60_000);
/** Passe l'appel à l'écran d'appel de l'app Android ; false s'il doit rester dans cette page. */
function appelDansApp(chemin) {
  if (!ouvertParAppAndroid() || !jetonNatif || Date.now() - jetonNatif.le > 55 * 60_000) return false;
  location.href = `intent://appel?u=${encodeURIComponent(chemin)}&connexion=${encodeURIComponent(jetonNatif.connexion)}${cleApp() ? `&cle=${encodeURIComponent(cleApp())}` : ''}`
    + '#Intent;scheme=papote;package=fr.mapapote.famille;end';
  return true;
}

const CALL_MESSAGES = {
  ringing: () => 'Ça sonne…', // le nom est déjà écrit en grand juste au-dessus
  accepted: () => 'Connexion…',
  connected: () => '',
  // Liaison perdue en cours d'appel (réseau qui change ou qui coupe) : elle se refait toute seule (appel.js).
  reconnecting: () => 'Reconnexion…',
};
const END_MESSAGES = {
  ended: 'Appel terminé',
  declined: `L'appel a été refusé`,
  missed: 'Pas de réponse',
  failed: 'La connexion vidéo a échoué',
};

// Fin d'appel (ou appel qui n'a pas pu se faire) : l'écran crème avec la photo, le nom et la raison,
// sans bouton (il se ferme tout seul), quel que soit l'écran d'avant (vidéo, audio, sonnerie).
function finDAppel(texte) {
  noteAppel = '';
  $('call').classList.remove('audio');
  $('call').classList.add('sonne');
  $('call-hangup').hidden = true;
  setCallStatus(texte);
}

// Forfait internet de la tablette entamé (« regime » de l'appel, écrit par la tablette) : à 70 % puis 88 %
// l'image est réduite, à 95 % l'appel passe sans image. On le dit sous le nom tant qu'aucun autre
// message ne s'affiche.
let noteAppel = '';
const NOTES_REGIME = {
  eco: 'Image réduite : le forfait internet de la tablette est utilisé à 70 %.',
  mini: 'Image très réduite : le forfait internet de la tablette est utilisé à 88 %.',
  audio: 'Appel sans image : le forfait internet de la tablette est presque épuisé.',
};
function setCallStatus(text) {
  const t = text || noteAppel;
  $('call-status').textContent = t;
  $('call-status').hidden = !t;
}
function regimeAppel(regime) {
  if (!NOTES_REGIME[regime] || $('call').hidden) return;
  noteAppel = NOTES_REGIME[regime];
  if (regime === 'audio') {
    $('call').classList.add('audio');
    $('call').classList.remove('sonne');
    $('call-video').disabled = true;
    $('call-video').hidden = true;
  }
  setCallStatus('');
}

// Pendant l'appel : plein écran, et l'écran d'appel reste dans le sens où le téléphone est tenu (iPhone et Android :
// plus de verrou à l'horizontale non plus, un Android tenu debout arrivait couché de la même façon). Avant le 03/12 il était tourné d'un quart de tour
// quand le téléphone était debout, et l'image envoyée tournée avec lui : un proche qui gardait son iPhone debout
// arrivait couché sur la tablette (vrai essai du 03/12). Une page ne sait pas comment le téléphone est tenu quand
// l'écran ne tourne pas : on ne devine plus. Ce que le proche voit dans sa petite image est ce que la tablette reçoit.
// Vrai plein écran (barres du téléphone cachées) aussi dans l'app Android (Tanguy, 28/10). En sortant du
// plein écran, Chrome en TWA laissait la barre du haut noire aux icônes foncées : on lui redonne sa
// couleur (theme-color) une fois sorti, et le plein écran ne reste jamais en dehors d'un appel.
function enterCallScreen() {
  const el = document.documentElement;
  if (!el.requestFullscreen || document.fullscreenElement) return;
  el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

function recolorerBarres() {
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const copie = m.cloneNode();
    m.replaceWith(copie);
  });
}
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) {
    // Plein écran de l'appel resté après sa fin (appel fini app en arrière-plan…) : on en sort.
    // Seulement celui de l'appel (toute la page) : le plein écran d'une vidéo (aperçu avant envoi,
    // visionneuse) se fermait sinon aussitôt ouvert (29/10).
    if ($('call').hidden && document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
    return;
  }
  setTimeout(recolorerBarres, 300);
});
// Retour dans l'appli (appareil photo, galerie, autre appli) : la barre du haut reprend sa couleur (Tanguy, 23/11).
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(recolorerBarres, 300); });

// Pendant un appel, l'écran reste allumé : sinon le téléphone se verrouille au bout de 30 s, et
// sur iPhone, l'app mise en veille coupe l'appel. Le verrou tombe tout seul si l'app passe derrière.
let verrouEcran = null;
async function garderEcranAllume() {
  const allume = !$('call').hidden;
  if (verrouEcran?.released) verrouEcran = null;
  try {
    if (allume && !verrouEcran && navigator.wakeLock && document.visibilityState === 'visible') {
      verrouEcran = await navigator.wakeLock.request('screen');
    } else if (!allume && verrouEcran) {
      const v = verrouEcran;
      verrouEcran = null;
      await v.release();
    }
  } catch (e) { verrouEcran = null; }
}
new MutationObserver(garderEcranAllume).observe($('call'), { attributes: true, attributeFilter: ['hidden'] });
document.addEventListener('visibilitychange', garderEcranAllume);
// Retour dans l'appli pendant un appel : un iPhone met parfois en pause l'image et le son reçus quand la page passe
// derrière ; ils repartent d'eux-mêmes au retour (sinon : image figée, plus de son, alors que l'appel continue).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || $('call').hidden) return;
  for (const id of ['call-remote', 'call-remote-fond', 'call-local', 'call-audio']) {
    const lecteur = $(id);
    if (lecteur.srcObject && lecteur.paused) lecteur.play().catch(() => {});
  }
});

// Rien de brusque (01/12) : l'écran d'appel (« ça sonne », « X vous appelle ») arrive en fondu et repart en fondu,
// au lieu de remplacer l'accueil d'un coup. De « X vous appelle » à l'appel lui-même : le fond glisse
// d'une couleur à l'autre et le contenu arrive en fondu (on ne voit jamais l'accueil au travers). L'état de l'app ne change pas : on regarde seulement `hidden`.
{
  const ecrans = [$('call'), $('incoming')];
  let visible = ecrans.some((e) => !e.hidden);
  let couleur = '#fdfaf5';
  let precedent = ecrans.find((e) => !e.hidden) || null;
  const fondu = (e) => { e.classList.remove('entre-doux'); void e.offsetWidth; e.classList.add('entre-doux'); };
  const suivre = new MutationObserver(() => {
    const montre = ecrans.find((e) => !e.hidden);
    if (montre) {
      // Le fondu ne rejoue pas quand l'écran change seulement d'état (ça sonne → en ligne).
      if (!visible) fondu(montre);
      else if (precedent && montre !== precedent && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // « X vous appelle » → l'appel (03/12, balayage fluide.js : l'écran d'appel arrivait d'un coup) : le fond du
        // nouvel écran part de la couleur de l'ancien et son contenu arrive en fondu ; on ne voit jamais l'accueil.
        montre.style.setProperty('--fond-avant', couleur);
        montre.classList.remove('entre-depuis');
        void montre.offsetWidth;
        montre.classList.add('entre-depuis');
        // Retirée après le fondu : elle remplace les animations des enfants (pouls du visage…) pendant qu'elle est là.
        clearTimeout(montre.finDepuis);
        montre.finDepuis = setTimeout(() => montre.classList.remove('entre-depuis'), 300);
      }
      couleur = getComputedStyle(montre).backgroundColor;
    } else if (visible) voileSortie(couleur);
    visible = !!montre;
    precedent = montre || null;
  });
  for (const e of ecrans) suivre.observe(e, { attributes: true, attributeFilter: ['hidden', 'class'] });
}

// Visio avec une tablette sur SIM : toutes les 10 minutes, un petit bandeau discret rappelle au proche
// que l'appel passe par le forfait de la tablette (Tanguy, 28/10). Rien sur la tablette, ni en Wi-Fi.
const FORFAIT_TOUTES_MIN = 10;
let visio = { reseau: null, debut: 0, timer: null, cache: null, deja: 0 };
function noterReseauAppel(reseau) {
  visio.reseau = reseau;
}
function debutVisio() {
  if (visio.debut) return;
  visio.debut = Date.now();
  visio.timer = setInterval(() => {
    const minutes = Math.floor((Date.now() - visio.debut) / 60_000);
    const palier = Math.floor(minutes / FORFAIT_TOUTES_MIN) * FORFAIT_TOUTES_MIN;
    if (visio.reseau !== 'sim' || palier < FORFAIT_TOUTES_MIN || palier <= visio.deja) return;
    visio.deja = palier;
    const nom = (session && session.family && session.family.name) || 'la tablette';
    $('call-forfait').textContent = `Déjà ${palier} minutes de visio sur le forfait ${deOuD(nom)}${nom}`;
    $('call-forfait').hidden = false;
    clearTimeout(visio.cache);
    visio.cache = setTimeout(() => { $('call-forfait').hidden = true; }, 10_000);
  }, 5_000);
}
function finVisio() {
  clearInterval(visio.timer);
  clearTimeout(visio.cache);
  visio = { reseau: null, debut: 0, timer: null, cache: null, deja: 0 };
  $('call-forfait').hidden = true;
}

function leaveCallScreen() {
  fermerAutorisationAppel?.();
  fixerFermerAutorisationAppel(null);
  finNatif();
  noteAppel = '';
  finVisio();
  $('call').hidden = true;
  $('call').classList.remove('audio', 'sonne');
  $('call-hangup').hidden = false;
  $('call-video').disabled = false;
  $('call-video').hidden = false;
  $('call-remote').srcObject = null;
  $('call-local').srcObject = null;
  $('call').classList.remove('force-landscape');
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* rien */ }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

// Caméra et micro déjà autorisés ? Sinon, la demande d'autorisation passe avant le plein écran,
// qui la ferait disparaître en faisant tourner l'écran.
async function cameraAllowed() {
  try {
    const [cam, mic] = await Promise.all(['camera', 'microphone'].map((name) => navigator.permissions.query({ name })));
    return cam.state === 'granted' && mic.state === 'granted';
  } catch (e) {
    return false;
  }
}

// Caméra ou micro pas encore autorisé, ou bloqué (Tanguy, 2/12) : la fenêtre Papote dit lequel, et son bouton
// relance la vraie demande du téléphone pendant le toucher. Elle reste tant que ce n'est pas autorisé.
// Rend le flux, 'repli' (2e bouton), ou null si la personne renonce. Une autre panne est relancée telle quelle.
async function autoriserMedia(err, contraintes, usage, repli = null, garde = null) {
  let manque = err;
  for (;;) {
    const r = await fenetreAutoriser(messageMedia(manque.media, usage), () => demanderMedia(contraintes, true), repli, garde);
    if (!r) return null;
    if (r === 'repli') return 'repli';
    if (r.flux) return r.flux;
    if (!autorisationManquante(r.err)) throw r.err;
    // iPhone : Safari garde son « non » tant que la page n'est pas rechargée, même une fois le réglage rouvert (vu sur
    // un vrai iPhone le 03/12). « Réessayer » encore sans succès : Papote se recharge, la demande suivante passera.
    const ferme = (e) => Object.values(e.media || {}).includes('bloque');
    // Jamais pendant un appel en cours (« Passer en vidéo ») : il serait coupé.
    if (usage !== 'video' && appareil().ios && ferme(manque) && ferme(r.err)) { location.reload(); return null; }
    manque = r.err;
  }
}
const fermerFlux = (flux) => { try { flux.getTracks().forEach((t) => t.stop()); } catch (e) { /* rien */ } };

function callErrorMessage(err) {
  if (err && err.name === 'BusyError') return `${session.family.name} est déjà en communication avec un proche. Réessayez un peu plus tard.`;
  if (err && err.name === 'NotAllowedError') return "La caméra ou le micro n'est pas autorisé pour Papote.";
  if (err && (err.name === 'NotReadableError' || err.name === 'AbortError')) return 'La caméra est déjà prise, peut-être par un appel en cours. Raccrochez, puis réessayez.';
  if (err && err.name === 'NotFoundError') return "Aucune caméra ou aucun micro n'a été trouvé.";
  // Le détail reste dans la console : il ne dit rien à la famille.
  if (err) console.warn('Appel non démarré', err);
  return "L'appel n'a pas pu démarrer. Vérifiez la connexion internet, puis réessayez dans un instant.";
}

// Bouton d'appel : grisé si la tablette ne sait pas recevoir d'appel, ou si elle est déjà
// en communication avec un proche (« Déjà en appel »).
function renderCallTile() {
  const tile = $('tile-call');
  const busy = tabletInCall && !currentCall && !callStarting;
  tile.disabled = !tabletCanCall || busy;
  tile.classList.toggle('busy', busy);
  tile.querySelector('span').textContent = busy ? 'Déjà en appel' : 'Appel vidéo';
}


export {
  etatNatif, finNatif, chargerJetonNatif, appelDansApp, CALL_MESSAGES, END_MESSAGES, finDAppel, setCallStatus,
  regimeAppel, enterCallScreen, noterReseauAppel, debutVisio, leaveCallScreen, cameraAllowed, autoriserMedia,
  fermerFlux, callErrorMessage, renderCallTile,
};
