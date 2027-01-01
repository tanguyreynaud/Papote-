// Appel vidéo de la famille vers la tablette, en WebRTC.
// La signalisation passe par Firestore : families/{fid}/calls/{cid} et ses sous-collections de candidats.
import {
  db, auth, doc, getDoc, collection, addDoc, updateDoc, onSnapshot, ecouter, serverTimestamp, jetonsRest, adresseRest,
  ecrireMaintenant, horsReseau, PasDeReseauError,
} from './firebase.js';
import { query, where, limit, getDocs, getDocsFromServer, runTransaction } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { renforcerVoix } from './renfort-voix.js';

// ---------- « J'ai raccroché », même quand la page se ferme ----------
// Onglet fermé ou rechargé en plein appel : l'écriture ordinaire (updateDoc) n'a pas le temps de partir, la tablette
// croyait à une panne de réseau et montrait « Reconnexion… » 30 s avant « Appel terminé » (passe du 04/12). À la
// fermeture, la fin de l'appel part donc aussi par une demande que le navigateur finit après la page (keepalive).
// Seulement à la fermeture : passer derrière (autre appli, écran verrouillé) ne ferme pas la page, et une coupure
// de réseau garde sa reprise de 30 s. Les jetons se demandent pendant l'appel : à la fermeture il est trop tard.
let pageSeFerme = false;
window.addEventListener('pagehide', () => { pageSeFerme = true; });
window.addEventListener('pageshow', () => { pageSeFerme = false; });
function suivreJetons() {
  const etat = { jetons: null };
  const prendre = () => jetonsRest().then((j) => { etat.jetons = j; }, () => {});
  prendre();
  const tour = setInterval(prendre, 10 * 60_000);
  etat.arreter = () => clearInterval(tour);
  return etat;
}
function direFinEnFermant(ref, etat, jetons) {
  if (!pageSeFerme || !jetons || !jetons.id) return;
  try {
    const entetes = { 'Content-Type': 'application/json', Authorization: `Bearer ${jetons.id}` };
    if (jetons.appli) entetes['X-Firebase-AppCheck'] = jetons.appli;
    fetch(`${adresseRest(ref.path)}?updateMask.fieldPaths=state&updateMask.fieldPaths=endedAt&currentDocument.exists=true`, {
      method: 'PATCH',
      keepalive: true,
      headers: entetes,
      body: JSON.stringify({ fields: { state: { stringValue: etat }, endedAt: { timestampValue: new Date(heureServeur()).toISOString() } } }),
    }).catch(() => {});
  } catch (e) { /* l'écriture ordinaire reste tentée */ }
}

// Sans relais TURN, la vidéo ne passe pas entre deux réseaux différents (4G, box…).
// Le relais est décrit dans Firestore (config/turn), pas dans le code, qui est public :
//   { url: 'https://…' }  service qui renvoie la liste des relais (identifiants à jour, voir turn-worker/)
//   ou { urls: 'turn:… turn:…', username, credential }                       identifiants fixes
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

// Le relais est demandé une fois puis gardé 30 minutes (ses identifiants valent 4 heures) :
// c'était l'étape la plus lente au moment de répondre.
let iceCache = null;
let iceEnCours = null; // demande déjà partie : partagée, jamais deux à la fois (27/12)
export async function iceServers() {
  if (iceCache && Date.now() - iceCache.at < 30 * 60_000) return iceCache.value;
  if (!iceEnCours) {
    iceEnCours = loadIceServers().then((value) => {
      if (value.iceServers.length > STUN.length) iceCache = { at: Date.now(), value };
      return value;
    }).finally(() => { iceEnCours = null; });
  }
  return iceEnCours;
}
// Pour refaire la liaison en cours d'appel : des identifiants encore valables (moins de 3 h sur 4) servent tels
// quels, sans rien demander (le réseau vient peut-être de tomber) ; plus vieux, on en redemande (appel très long),
// et faute de réponse on garde les anciens plutôt que de n'avoir aucun relais.
async function iceServersReprise() {
  if (iceCache && Date.now() - iceCache.at < 3 * 3600_000) return iceCache.value;
  const value = await loadIceServers();
  if (value.iceServers.length > STUN.length) { iceCache = { at: Date.now(), value }; return value; }
  return iceCache ? iceCache.value : value;
}

// À l'ouverture de l'app et dès qu'un appel sonne : le relais est prêt avant « Répondre ».
// Vidéo envoyée à la tablette, selon le réseau de la tablette (champ « reseau » de l'appel, écrit par
// elle : 'sim' ou 'wifi') et celui du téléphone. Tablette sur SIM, ou téléphone lui-même en 4G (Android
// seulement : navigator.connection) : 325 kbit/s au plus (la tablette demande 325 jusqu'à 65 % de son forfait, Tanguy 18/12 ; 400, 350 puis 300 avant), 640x360, 15 images/s, pour ménager les forfaits (500 jusqu'au
// 07/12 : image presque identique à 350, ≈ 3,5 Mo la minute au lieu de 4,4, mesuré dans outils/mesure-reseau sur cmnwxy).
// Tablette en Wi-Fi : pleine qualité, 1,2 Mbit/s, 960x540, 20 images/s. Réseau inconnu (tablette pas
// encore à jour) : comme avant, 500 kbit/s en 960x540 à 20 images/s.
// À appliquer après setLocalDescription, à la connexion, après replaceTrack et quand un réseau change.
const REGLAGES_VIDEO = {
  sim: { maxBitrate: 325_000, maxFramerate: 15, scaleResolutionDownBy: 1.5 },
  // Téléphone lui-même en 4G, tablette en Wi-Fi : c'est le forfait du proche, on reste à 350 (relecture Fable 07/12).
  telephone4g: { maxBitrate: 350_000, maxFramerate: 15, scaleResolutionDownBy: 1.5 },
  wifi: { maxBitrate: 1_200_000, maxFramerate: 20, scaleResolutionDownBy: 1 },
  inconnu: { maxBitrate: 500_000, maxFramerate: 20, scaleResolutionDownBy: 1 },
  // Forfait de la tablette à 65 % puis 70 % (« regime » eco puis mini, écrit par elle, aussi en cours d'appel) : image réduite.
  eco: { maxBitrate: 300_000, maxFramerate: 12, scaleResolutionDownBy: 1.5 },
  mini: { maxBitrate: 150_000, maxFramerate: 10, scaleResolutionDownBy: 2 },
};
// Image reçue par la tablette sur sa carte SIM, choisie par les responsables (Réglages > Qualité de l'image en appel,
// families/{fid}.forfaitSim.visio.reception, en kbit/s ; Tanguy 19/12) : 400, 325 (normal) ou 275.
export function reglerReceptionSim(kbits) {
  const k = Number(kbits);
  REGLAGES_VIDEO.sim.maxBitrate = (k >= 100 && k <= 1200 ? k : 325) * 1000;
}
const reseauTablette = new WeakMap(); // pc -> 'sim' | 'wifi'
// Garde-fou du forfait de la tablette (Forfait.java) : 'eco' (65 %), 'mini' (70 %), 'audio' (80 %, sans image).
const regimeTablette = new WeakMap(); // pc -> 'eco' | 'mini' | 'audio'
function telephoneEnDonneesMobiles() {
  const c = navigator.connection;
  return !!c && c.type === 'cellular';
}
function reglagesVideo(pc) {
  // Régime du forfait, sans jamais dépasser la qualité choisie par la famille (Économe 275 < eco 300).
  if (regimeTablette.has(pc)) {
    const r = regimeTablette.get(pc) === 'eco' ? REGLAGES_VIDEO.eco : REGLAGES_VIDEO.mini;
    return { ...r, maxBitrate: Math.min(r.maxBitrate, REGLAGES_VIDEO.sim.maxBitrate) };
  }
  const reseau = reseauTablette.get(pc);
  if (reseau === 'sim') return REGLAGES_VIDEO.sim;
  if (reseau === 'wifi') return telephoneEnDonneesMobiles() ? REGLAGES_VIDEO.telephone4g : REGLAGES_VIDEO.wifi;
  return REGLAGES_VIDEO.inconnu;
}
// Réseau qui faiblit (essais de Tanguy du 09/12 : « un peu de flou et des micro freeze ») : comme les grandes applis
// d'appel, l'image perd de la netteté plutôt que de se figer (PREFERENCE_IMAGE, lue par l'essai), et le son passe
// avant l'image (prioriteSon). Un navigateur qui ne connaît pas ces réglages les ignore.
export const PREFERENCE_IMAGE = 'maintain-framerate';
async function prioriteSon(sender) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || !params.encodings.length) return;
    if (params.encodings[0].priority === 'high') return;
    params.encodings[0].priority = 'high';
    params.encodings[0].networkPriority = 'high';
    await sender.setParameters(params);
  } catch (e) { /* réglage inconnu de ce navigateur : le son reste comme avant */ }
}
async function limiterVideo(pc) {
  const reglages = reglagesVideo(pc);
  for (const sender of pc.getSenders()) {
    if (sender.track && sender.track.kind === 'audio') { await prioriteSon(sender); continue; }
    if (!sender.track || sender.track.kind !== 'video') continue;
    try { if (sender.track.contentHint !== 'motion') sender.track.contentHint = 'motion'; } catch (e) { /* ancien navigateur */ }
    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) params.encodings = [{}];
      Object.assign(params.encodings[0], reglages);
      params.degradationPreference = PREFERENCE_IMAGE;
      // Appel sans image : rien n'est envoyé (la tablette a fermé sa voie vidéo).
      params.encodings[0].active = regimeTablette.get(pc) !== 'audio';
      await sender.setParameters(params);
    } catch (e) { /* navigateur sans réglage de débit : on garde le comportement par défaut */ }
  }
}
// Réseau de la tablette, écrit par elle dans sa réponse (appel du proche) ou dans son offre (appel de
// Mamie), et son régime (forfait presque épuisé) : on règle de nouveau la vidéo s'il change ;
// ui.onReseau(reseau) et ui.onRegime(regime) préviennent l'écran d'appel (bandeau du forfait, appel sans image).
function noterReseau(pc, data, ui) {
  const reseau = [data && data.answer && data.answer.reseau, data && data.offer && data.offer.reseau]
    .find((r) => r === 'sim' || r === 'wifi');
  // Un régime inconnu (tablette plus récente) compte comme 'mini' : image la plus réduite.
  const regime = [data && data.answer && data.answer.regime, data && data.offer && data.offer.regime]
    .filter((r) => typeof r === 'string' && r)
    .map((r) => (['eco', 'mini', 'audio'].includes(r) ? r : 'mini'))[0] || null;
  const changeRegime = regime && regimeTablette.get(pc) !== regime;
  if (changeRegime) regimeTablette.set(pc, regime);
  if (changeRegime && ui && ui.onRegime) ui.onRegime(regime);
  const changeReseau = reseau && reseauTablette.get(pc) !== reseau;
  if (changeReseau) reseauTablette.set(pc, reseau);
  if (!changeReseau && !changeRegime) return;
  limiterVideo(pc);
  if (changeReseau && ui && ui.onReseau) ui.onReseau(reseau);
}
function limiterALaConnexion(pc) {
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'connected') limiterVideo(pc);
  });
  // Le téléphone passe du Wi-Fi à la 4G (ou l'inverse) pendant l'appel.
  const c = navigator.connection;
  if (c && c.addEventListener) {
    const changer = () => {
      if (pc.connectionState === 'closed') c.removeEventListener('change', changer);
      else limiterVideo(pc);
    };
    c.addEventListener('change', changer);
  }
}

export function warmUpCalls() {
  iceServers().catch(() => {});
  envoyerErreurs();
  mesurerHorloge();
}

// Horloge du téléphone fausse (réglée à la main, quelques minutes d'avance : ça existe) : l'heure d'un appel est
// celle du serveur, « sonne-t-il encore ? » la comparait à l'heure du téléphone. Avec 5 minutes d'avance, l'appel
// de Mamie ne sonnait jamais dans l'appli ouverte, et la tablette semblait hors ligne (03/12, jamais joué avant).
// L'écart est mesuré avec l'heure du serveur du site (en-tête Date d'une petite requête, sans copie gardée) ; en
// dessous de 10 s il est ignoré. Pas de réseau : l'heure du téléphone, comme avant.
let ecartHorloge = 0;
export const heureServeur = () => Date.now() + ecartHorloge;
let horlogeEnCours = false;
async function mesurerHorloge() {
  if (horlogeEnCours) return;
  horlogeEnCours = true;
  try {
    const depart = Date.now();
    const rep = await fetch(`manifest.webmanifest?heure=${depart}`, { method: 'HEAD', cache: 'no-store' });
    const duree = Date.now() - depart;
    // Une copie gardée par un cache (CDN) garde la Date d'origine et dit son âge (« Age », en secondes) : on l'ajoute.
    const age = Number(rep.headers.get('age')) || 0;
    const serveur = Date.parse(rep.headers.get('date') || '') + Math.max(0, age) * 1000;
    // L'en-tête est à la seconde près (d'où + 500 ms) ; une réponse qui a traîné ne dit rien de précis.
    if (rep.ok && serveur && duree < 5000) {
      const ecart = serveur + 500 - (depart + duree / 2);
      const avant = ecartHorloge;
      ecartHorloge = Math.abs(ecart) > 10_000 ? ecart : 0;
      // Ce qui a été affiché avec la fausse heure (« ne répond plus », SOS jugé trop vieux) est refait (famille.js).
      if (Math.abs(ecartHorloge - avant) > 10_000) dispatchEvent(new Event('papote-heure'));
    }
  } catch (e) { /* hors ligne : on garde le dernier écart connu */ }
  horlogeEnCours = false;
}
// L'heure peut être changée, ou le téléphone se remettre à l'heure, pendant que l'appli est derrière.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') mesurerHorloge(); });
addEventListener('online', mesurerHorloge);

// Boîte noire (index.html) : les erreurs de l'appli gardées dans window.__papoteErreurs partent au relevé des
// incidents (raison « erreur-appli »), une fois la personne connectée. Au plus 5 par ouverture de l'appli ; le
// serveur plafonne déjà à 50 incidents par compte et par jour. Jamais bloquant.
let erreursEnvoyees = 0;
function envoyerErreurs() {
  const liste = window.__papoteErreurs;
  if (!Array.isArray(liste) || !auth.currentUser) return;
  while (liste.length && erreursEnvoyees < 5) {
    erreursEnvoyees++;
    reportCallIncident('erreur-appli', liste.shift());
  }
}
addEventListener('papote-erreur', () => setTimeout(envoyerErreurs, 1500));

async function loadIceServers() {
  try {
    const conf = (await getDoc(doc(db, 'config', 'turn'))).data() || {};
    // Tolérant aux saisies dans la console : liste ou texte, et une adresse https rangée
    // par erreur dans `urls` est prise pour l'adresse du service.
    const all = [].concat(conf.urls || []).join(' ').split(/[\s,]+/).filter(Boolean);
    const relayUrls = all.filter((u) => /^(stun|turns?):/.test(u));
    const serviceUrl = conf.url || all.find((u) => /^https:\/\//.test(u));
    let relays = [];
    if (relayUrls.length && conf.username) {
      relays = [{ urls: relayUrls, username: conf.username, credential: conf.credential }];
    }
    if (serviceUrl) {
      // Le jeton est demandé AVANT le compte à rebours, et 8 s au lieu de 5, comme sur la tablette : en 4G, le jeton
      // plus la première connexion au service dépassaient 5 s et l'appel partait sans relais (donc sans liaison
      // possible entre deux réseaux). Le service des identifiants (Cloudflare) n'en donne qu'aux apps connectées.
      let token = '';
      try { token = auth.currentUser ? await auth.currentUser.getIdToken() : ''; } catch (e) { token = ''; }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const res = await fetch(serviceUrl, { signal: ctrl.signal, headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list) && list.length) relays = list;
        }
      } catch (e) {
        console.warn('Service des identifiants injoignable, relais de secours', e);
      } finally {
        clearTimeout(timer);
      }
    }
    if (Array.isArray(relays) && relays.length) return { iceServers: [...STUN, ...relays] };
  } catch (e) {
    console.warn('Relais TURN indisponible, appel sans relais', e);
  }
  return { iceServers: STUN };
}

const RING_TIMEOUT_MS = 45_000;
const SONNE_MAX_MS = 25_000; // la tablette n'a pas dit « je sonne » : elle n'a sans doute plus de réseau (ap23)

// Ce que l'app demande au téléphone. famille.js les demande lui-même, pendant le toucher (autorisations.js),
// puis donne le flux à startCall / answerIncoming / enableVideo.
const VIDEO_APPEL = { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 20, max: 24 } };
const AUDIO_APPEL = { echoCancellation: true, noiseSuppression: true };
export const MEDIA_APPEL = { video: VIDEO_APPEL, audio: AUDIO_APPEL };
export const MEDIA_MICRO = { audio: AUDIO_APPEL, video: false };
export const MEDIA_CAMERA = { video: VIDEO_APPEL, audio: false };
// Caméra de face (« user ») ou du dos (« environment ») : celle que le proche a choisie avec « Retourner » (13/12) est
// aussi celle qu'on rallume au retour au premier plan.
const videoFace = (face) => ({ ...VIDEO_APPEL, facingMode: face === 'environment' ? 'environment' : 'user' });
const arreter = (flux) => { try { flux.getTracks().forEach((t) => t.stop()); } catch (e) { /* rien */ } };

// Comment le téléphone est vraiment tenu, d'après le capteur de gravité (Tanguy, 07/12 : rotation automatique coupée,
// téléphone couché = proche couché sur la tablette). Seulement là où le navigateur le donne sans rien demander
// (Android : Chrome, Samsung Internet…). Sur iPhone, Safari demanderait une autorisation de plus : on ne la demande pas.
// quartCapteur : 0 (rien à faire), 1 (le haut du monde est à droite de l'écran) ou -1 (à gauche).
let quartCapteur = 0;
let capteurUsagers = 0; // appels qui écoutent le capteur : il est débranché quand le dernier se termine
let gx = 0;
let gy = 0;
// Le capteur parle dans le repère de l'APPAREIL (une tablette Android est « couchée » de naissance), pas dans celui de
// l'écran : on ramène tout à l'écran tel qu'il est affiché. Sans cela, une tablette tenue debout, écran bien tourné,
// passait pour un téléphone couché et l'image partait de travers (relecture du 07/12).
export function quartDeTour(x, y, angleEcran, precedent) {
  const a = ((Math.round((Number(angleEcran) || 0) / 90) * 90) % 360 + 360) % 360;
  let ex = x;
  let ey = y;
  if (a === 90) { ex = -y; ey = x; } else if (a === 180) { ex = -x; ey = -y; } else if (a === 270) { ex = y; ey = -x; }
  const cote = Math.abs(ex);
  const haut = Math.abs(ey);
  // Téléphone tenu en travers, même penché en arrière (on compare les deux axes au lieu d'exiger toute la gravité
  // sur un seul). Un écart net pour basculer, un autre pour revenir : pas de va-et-vient quand on le tient de biais.
  if (cote > 3.5 && cote > 2 * haut) return ex > 0 ? 1 : -1;
  if (haut > 3 && haut > cote) return 0;
  return precedent; // posé à plat ou de biais : on garde le dernier sens, comme le fait le téléphone lui-même
}
const angleEcran = () => {
  try {
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') return window.screen.orientation.angle;
    if (typeof window.orientation === 'number') return window.orientation;
  } catch (e) { /* rien */ }
  return 0;
};
const surCapteur = (ev) => {
  const g = ev.accelerationIncludingGravity;
  if (!g || g.x == null || g.y == null) return;
  // Moyenne glissante : un geste brusque de la main ne fait pas basculer l'image.
  gx = gx * 0.8 + g.x * 0.2;
  gy = gy * 0.8 + g.y * 0.2;
  quartCapteur = quartDeTour(gx, gy, angleEcran(), quartCapteur);
};
function brancherCapteur() {
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') return false;
  // iPhone et iPad : Safari ne donne le capteur qu'après une fenêtre d'autorisation ; on ne la demande pas. (Chrome a
  // aussi DeviceMotionEvent.requestPermission désormais, mais donne le capteur sans rien demander : on ne s'y fie pas.)
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (apple) return false;
  if (!capteurUsagers++) { gx = 0; gy = 0; quartCapteur = 0; window.addEventListener('devicemotion', surCapteur); }
  return true;
}
// Fin de l'appel : on n'écoute plus le capteur (sinon il tournait jusqu'à la fermeture de l'appli, pour rien).
function debrancherCapteur() {
  if (capteurUsagers > 0 && !--capteurUsagers) { window.removeEventListener('devicemotion', surCapteur); quartCapteur = 0; }
}

// Ce que la tablette reçoit du téléphone. Essai réel du 09/12 (Tanguy : image très pixelisée, « le faux flou derrière,
// il faut l'enlever et juste mettre crème ») : un téléphone tenu debout envoyait une image couchée de 960x540 où le
// proche n'occupait qu'un tiers de la largeur (304 points, 200 sur la carte SIM), le reste étant la même image floutée ;
// la tablette l'agrandissait plus de deux fois. Maintenant :
//  - téléphone debout, tablette à jour (elle le dit par answer.debout, voir tabletteDebout) : l'image part DEBOUT,
//    entière (540x960), sans aucun fond ; tous les points et tout le débit vont au proche, et c'est la tablette qui
//    la pose sur son fond crème ;
//  - téléphone debout, tablette d'avant (elle remplirait son écran en coupant la tête et le buste) : image couchée
//    comme avant, le proche entier au milieu, mais les côtés en crème uni (rien à encoder) au lieu du flou ;
//  - téléphone couché : image entière ramenée au 16/9, rien ne change.
const CREME = '#f6efe4'; // le fond des écrans d'appel de la tablette
const COUCHEE = [960, 540]; // suffit pour l'écran de la tablette (1280x800) et ménage les données
const DEBOUT_LARGEUR = 540;
const DEBOUT_HAUTEUR_MAX = 960;
function landscapeStream(cameraDepart) {
  let camera = cameraDepart;
  let face = 'user'; // caméra en service : de face au départ, « environment » après « Retourner »
  let debout = false; // la tablette sait montrer une image debout
  const capteur = brancherCapteur();
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  // Sur iPhone (Safari), une vidéo hors de la page ne donne aucune image à dessiner : la tablette recevait
  // une vidéo vide (essai du 02/12). Elle est donc posée dans la page, invisible.
  video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1';
  (document.body || document.documentElement).appendChild(video);
  video.srcObject = camera;
  video.play().catch(() => {});
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = COUCHEE;
  const ctx = canvas.getContext('2d');
  let running = true;
  let images = 0; // images dessinées : 0 au bout de quelques secondes = la caméra n'arrive pas jusqu'ici
  // Une seule attente à la fois. requestVideoFrameCallback peut ne jamais répondre (iPhone) :
  // une minuterie de secours redessine quand même toutes les 50 ms.
  let attente = 0;
  let secours = null;
  const next = () => {
    if (!running) return;
    const n = ++attente;
    const go = () => { if (n === attente) { clearTimeout(secours); draw(); } };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(go);
    else requestAnimationFrame(go);
    clearTimeout(secours);
    secours = setTimeout(go, 50);
  };
  // Changer la taille d'un canevas l'efface : seulement quand elle change vraiment (le téléphone a tourné).
  const taille = (largeur, hauteur) => {
    if (canvas.width !== largeur || canvas.height !== hauteur) { canvas.width = largeur; canvas.height = hauteur; }
  };
  const fondCreme = () => {
    ctx.fillStyle = CREME;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };
  const cameraDeDos = () => {
    if (face === 'environment') return true;
    try {
      const piste = camera.getVideoTracks()[0];
      return !!piste && !!piste.getSettings && piste.getSettings().facingMode === 'environment';
    } catch (e) { return false; }
  };
  const draw = () => {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (vw && vh) {
      // Caméra du dos (téléphone sans caméra de face) : son image n'est pas « en miroir » du capteur, le sens s'inverse.
      const quart = vh > vw && capteur ? quartCapteur * (cameraDeDos() ? -1 : 1) : 0;
      if (quart) {
        // Téléphone tenu couché avec la rotation automatique coupée : l'image arrive debout, la personne couchée
        // dedans. On la redresse d'un quart de tour : Mamie voit son proche à l'endroit et en grand. Une caméra en
        // 4/3 (vieux téléphones) ne remplit pas le 16/9 une fois redressée : crème sur les bords.
        taille(COUCHEE[0], COUCHEE[1]);
        fondCreme();
        const echelle = Math.min(canvas.width / vh, canvas.height / vw);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((quart * Math.PI) / 2);
        ctx.drawImage(video, (-vw * echelle) / 2, (-vh * echelle) / 2, vw * echelle, vh * echelle);
        ctx.restore();
      } else if (vh > vw && debout) {
        // Debout, pour une tablette qui sait le montrer : l'image entière, à sa forme (au plus 9/16, le surplus
        // d'une caméra encore plus haute est coupé moitié en haut, moitié en bas). Hauteur paire : les encodeurs y tiennent.
        const hauteur = Math.min(DEBOUT_HAUTEUR_MAX, Math.round((DEBOUT_LARGEUR * vh) / vw / 2) * 2);
        taille(DEBOUT_LARGEUR, hauteur);
        const sh = Math.min(vh, (vw * hauteur) / DEBOUT_LARGEUR);
        ctx.drawImage(video, 0, (vh - sh) / 2, vw, sh, 0, 0, canvas.width, canvas.height);
      } else if (vh > vw) {
        taille(COUCHEE[0], COUCHEE[1]);
        fondCreme();
        const largeur = (vw * canvas.height) / vh;
        ctx.drawImage(video, 0, 0, vw, vh, (canvas.width - largeur) / 2, 0, largeur, canvas.height);
      } else {
        // Téléphone couché (ou caméra déjà à l'horizontale) : image entière ramenée au 16/9, rien ne change.
        taille(COUCHEE[0], COUCHEE[1]);
        let sw = vw;
        let sh = (vw * 9) / 16;
        if (sh > vh) { sh = vh; sw = (vh * 16) / 9; }
        const sx = (vw - sw) / 2;
        const sy = Math.max(0, Math.min(vh - sh, vh * 0.4 - sh / 2));
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      }
      images++;
    }
    next();
  };
  next();
  const out = canvas.captureStream(20);
  camera.getAudioTracks().forEach((t) => out.addTrack(t));
  return {
    stream: out,
    images: () => images,
    // La tablette a dit qu'elle sait montrer une image debout (answer.debout) : on peut la lui envoyer telle quelle.
    tabletteDebout: (oui) => { debout = !!oui; },
    // La caméra (et le micro) en service : coupés par le téléphone (iPhone mis en arrière-plan), on les rallume au retour.
    camera: () => camera,
    nouvelleCamera: (neuve) => {
      camera.getTracks().forEach((t) => t.stop());
      camera = neuve;
      video.srcObject = neuve;
      video.play().catch(() => {});
    },
    face: () => face,
    // « Retourner » : l'image de l'ancienne caméra s'arrête (le micro, lui, continue). Le canevas garde sa dernière
    // image le temps que l'autre caméra s'ouvre : la tablette voit une image figée une demi-seconde, jamais du noir.
    arreterImage: () => {
      camera.getVideoTracks().forEach((t) => t.stop());
      camera = new MediaStream(camera.getAudioTracks());
    },
    nouvelleImage: (neuve, nouvelleFace) => {
      camera = new MediaStream([...neuve.getVideoTracks(), ...camera.getAudioTracks()]);
      face = nouvelleFace === 'environment' ? 'environment' : 'user';
      video.srcObject = camera;
      video.play().catch(() => {});
    },
    // Image de la caméra telle quelle, si le dessin redressé ne marche pas sur ce téléphone.
    cameraVideo: () => camera.getVideoTracks()[0] || null,
    stop: () => {
      if (running && capteur) debrancherCapteur();
      running = false;
      clearTimeout(secours);
      out.getVideoTracks().forEach((t) => t.stop());
      camera.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      video.remove();
    },
  };
}
// La tablette à jour écrit answer.debout (dans sa réponse, ou juste après la nôtre quand c'est Mamie qui appelle).
const tabletteSaitDebout = (data) => !!(data && data.answer && data.answer.debout === true);

// VP8 en premier pour la vidéo. L'iPhone propose sinon le H264, que la tablette (Blackview, puce UNISOC) décode
// par sa puce vidéo : image noire ou très en retard, et le son attendu pour rester calé sur l'image (essai du
// 02/12). Un téléphone Android propose déjà le VP8 en premier : rien ne change pour lui.
function vp8EnPremier(pc) {
  try {
    const caps = RTCRtpReceiver.getCapabilities && RTCRtpReceiver.getCapabilities('video');
    if (!caps || !caps.codecs) return;
    const vp8 = caps.codecs.filter((c) => /\/vp8$/i.test(c.mimeType));
    if (!vp8.length) return;
    const autres = caps.codecs.filter((c) => !/\/vp8$/i.test(c.mimeType));
    pc.getTransceivers().forEach((t) => {
      const kind = (t.sender && t.sender.track && t.sender.track.kind) || (t.receiver && t.receiver.track && t.receiver.track.kind);
      if (kind === 'video' && t.setCodecPreferences) t.setCodecPreferences([...vp8, ...autres]);
    });
  } catch (e) { /* navigateur sans choix du codec : comme avant */ }
}

// Quelques secondes après la mise en relation : la vidéo part-elle vraiment ? Si aucune image n'est encodée
// (dessin redressé muet sur ce téléphone), on envoie l'image de la caméra telle quelle plutôt que rien.
// Le bilan (codec, chemin, aller-retour, images/s) part au relevé des appels quand quelque chose cloche.
async function verifierVideoEnvoyee(pc, sent, cid) {
  const lire = async () => {
    const stats = await pc.getStats();
    const r = { images: 0, ips: 0, codec: '?', rtt: null, chemin: 'inconnu', limite: '' };
    let pair = null;
    stats.forEach((s) => {
      if (s.type === 'outbound-rtp' && s.kind === 'video') {
        r.images = s.framesEncoded || 0;
        r.ips = Math.round(s.framesPerSecond || 0);
        r.limite = s.qualityLimitationReason || '';
        const c = s.codecId && stats.get(s.codecId);
        if (c) r.codec = String(c.mimeType || '?').replace(/^video\//i, '');
      }
      if (s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) pair = s;
    });
    if (pair) {
      r.rtt = pair.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null;
      const local = stats.get(pair.localCandidateId) || {};
      r.chemin = `${local.candidateType || '?'}/${local.relayProtocol || local.protocol || '?'}`;
    }
    return r;
  };
  try {
    const r = await lire();
    let remplace = false;
    if (r.images === 0 && pc.connectionState !== 'closed') {
      const brut = sent.cameraVideo();
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (brut && sender) {
        await sender.replaceTrack(brut);
        limiterVideo(pc);
        remplace = true;
      }
    }
    const lent = r.rtt != null && r.rtt > 400;
    const tcp = /tcp|tls/i.test(r.chemin);
    if (remplace || lent || tcp || r.ips < 5 || /h264/i.test(r.codec)) {
      reportCallIncident('visio-bilan', `images=${r.images} dessinees=${sent.images()} ips=${r.ips} codec=${r.codec} `
        + `rtt=${r.rtt}ms chemin=${r.chemin} limite=${r.limite}${remplace ? ' camera-brute' : ''}`, cid);
    }
  } catch (e) { /* bilan impossible : l'appel continue */ }
}

// « Retourner » pendant un appel vidéo (Tanguy, 13/12 : « pouvoir filmer de l'autre côté », montrer le jardin, un
// gâteau ou les enfants à Mamie). L'ancienne caméra est arrêtée AVANT d'ouvrir l'autre : beaucoup d'Android
// n'ouvrent pas deux caméras à la fois. L'autre caméra est demandée « exactement » : sans elle (ordinateur, vieux
// téléphone), la même caméra se rouvre et la réponse est false. Renvoie true si la caméra a changé.
async function retournerCamera(pc, sent) {
  const avant = sent.face();
  const vers = avant === 'environment' ? 'user' : 'environment';
  const dessin = sent.stream.getVideoTracks()[0];
  const envoi = pc.getSenders().find((x) => x.track && x.track.kind === 'video');
  // Filet de verifierVideoEnvoyee : l'image brute de la caméra partait (dessin muet sur ce téléphone).
  const brute = !!envoi && envoi.track !== dessin;
  sent.arreterImage();
  let neuve;
  let face = vers;
  try {
    neuve = await navigator.mediaDevices.getUserMedia({ video: { ...videoFace(vers), facingMode: { exact: vers } }, audio: false });
  } catch (e) {
    face = avant;
    neuve = await navigator.mediaDevices.getUserMedia({ video: videoFace(avant), audio: false });
  }
  if (pc.connectionState === 'closed') { arreter(neuve); return false; }
  sent.nouvelleImage(neuve, face);
  if (brute && neuve.getVideoTracks()[0]) {
    await envoi.replaceTrack(neuve.getVideoTracks()[0]);
    limiterVideo(pc);
  }
  return face === vers;
}

// Caméra rallumée au retour au premier plan : si c'était l'image brute de l'ancienne caméra qui partait (filet de
// verifierVideoEnvoyee), elle est finie avec elle ; on envoie celle de la nouvelle.
async function renvoyerCameraBrute(pc, sent) {
  const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
  const brut = sent.cameraVideo();
  if (!sender || !brut || sender.track.readyState !== 'ended') return;
  await sender.replaceTrack(brut);
  limiterVideo(pc);
}

// ---------- Liaison perdue en cours d'appel : on la refait sans raccrocher ----------
// Le téléphone sort de la maison (Wi-Fi → 4G), passe dans un tunnel, ou l'iPhone met l'appli derrière quelques
// secondes : la liaison tombe, mais l'appel n'est pas fini. Celui qui a fait l'offre de départ (l'appelant) en refait
// une (« ICE restart ») avec les réseaux du moment ; l'autre y répond. Ces messages passent par les sous-collections
// des candidats (callerCandidates / calleeCandidates), sous la forme { papote: 'offre' | 'reponse' | 'demande', n, sdp } :
// les règles les acceptent déjà, et une appli ou une tablette d'avant les ignore (addIceCandidate les refuse, sans
// effet) : l'appel finit alors comme avant, au bout de REPRISE_MAX_MS. Même mécanique sur la tablette (appels.js).
const REPRISE_MAX_MS = 30_000;    // liaison perdue : on réessaie pendant 30 s, puis on raccroche
const REPRISE_DEPART_MS = 12_000; // liaison jamais établie puis en échec : un dernier essai, moins long
const REPRISE_GRACE_MS = 2_500;   // une coupure plus courte revient presque toujours seule : rien à l'écran
const REPRISE_ESSAI_MS = 8_000;   // un essai resté sans effet est refait (le réseau revient peut-être juste après)
const DEPART_MAX_MS = 25_000;     // réponse reçue mais toujours pas de liaison : comptée comme perdue

/**
 * Suit la liaison d'un appel. options :
 *   offrant            true pour celui qui a fait l'offre de départ (c'est lui qui refait la liaison)
 *   envoyer(message)   écrit un message dans MA sous-collection de candidats (jamais attendu : hors ligne, il part au retour)
 *   surPerte()         liaison perdue depuis plus de REPRISE_GRACE_MS (« Reconnexion… »)
 *   surRetour(ms)      liaison revenue
 *   surAbandon(ms)     rien à faire : on raccroche
 * Renvoie { recevoir(donnees), rajouter(), reponseRecue(), bilan(), arreter() } ; recevoir prend chaque document de la
 * sous-collection de l'AUTRE (candidat ou message).
 */
function suivreLiaison(pc, { offrant, envoyer, surPerte = () => {}, surRetour = () => {}, surAbandon = () => {} }) {
  const recus = []; // candidats de l'autre : redonnés après chaque nouvelle description (ils arrivent parfois avant elle)
  let perdueDepuis = 0;
  let dejaReliee = false;
  let annoncee = false;
  let n = 0; // numéro de la dernière offre de reprise, faite ou reçue
  let dernierEssai = 0;
  let minuteurs = [];
  let depart = null;
  let file = Promise.resolve();
  let arrete = false;
  const compte = { reprises: 0, pertes: 0, plusLongue: 0, essais: 0 };
  const vivante = () => ['connected', 'completed'].includes(pc.iceConnectionState);
  const plusTard = (fn, ms) => { minuteurs.push(setTimeout(fn, ms)); };
  const oublier = () => { minuteurs.forEach(clearTimeout); minuteurs = []; };
  const rajouter = () => recus.forEach((c) => pc.addIceCandidate(c).catch(() => {}));
  const fermee = () => arrete || pc.signalingState === 'closed';

  // Refaire la liaison (offrant), ou le demander à l'autre. Pas deux fois en moins de 1,5 s, sauf si c'est voulu.
  const essayer = (voulu) => {
    if (fermee()) return;
    if (!voulu && Date.now() - dernierEssai < 1500) return;
    dernierEssai = Date.now();
    compte.essais += 1;
    if (!offrant) { envoyer({ papote: 'demande', n: Date.now() }); return; }
    file = file.then(async () => {
      if (fermee()) return;
      // Relais du moment : ses identifiants d'il y a plusieurs heures ne vaudraient plus rien (appel très long).
      try { pc.setConfiguration({ ...pc.getConfiguration(), ...(await iceServersReprise()) }); } catch (e) { /* comme avant */ }
      if (fermee()) return;
      const offre = await pc.createOffer({ iceRestart: true });
      if (fermee()) return;
      await pc.setLocalDescription(offre);
      n += 1;
      envoyer({ papote: 'offre', n, sdp: offre.sdp });
    }).catch((e) => console.warn('Appel : reprise de la liaison', e));
  };

  const perdue = () => {
    if (fermee() || perdueDepuis) return;
    perdueDepuis = Date.now();
    compte.pertes += 1;
    plusTard(() => { if (perdueDepuis && !fermee()) { annoncee = true; surPerte(); } }, REPRISE_GRACE_MS);
    plusTard(() => { if (perdueDepuis && !fermee()) surAbandon(Date.now() - perdueDepuis); }, dejaReliee ? REPRISE_MAX_MS : REPRISE_DEPART_MS);
    const boucle = () => {
      if (!perdueDepuis || fermee()) return;
      essayer(true);
      plusTard(boucle, REPRISE_ESSAI_MS);
    };
    // « failed » : inutile d'attendre, elle ne reviendra pas seule.
    plusTard(boucle, pc.iceConnectionState === 'failed' ? 0 : REPRISE_GRACE_MS);
  };

  const etat = () => {
    if (fermee()) return;
    if (vivante()) {
      dejaReliee = true;
      clearTimeout(depart);
      if (!perdueDepuis) return;
      const ms = Date.now() - perdueDepuis;
      perdueDepuis = 0;
      oublier();
      compte.reprises += 1;
      compte.plusLongue = Math.max(compte.plusLongue, ms);
      if (annoncee) { annoncee = false; surRetour(ms); }
    } else if (['disconnected', 'failed'].includes(pc.iceConnectionState)) {
      const deja = !!perdueDepuis;
      perdue();
      if (deja && pc.iceConnectionState === 'failed') essayer(false);
    }
  };
  pc.addEventListener('iceconnectionstatechange', etat);

  // Le réseau revient ou change (Wi-Fi ↔ 4G), l'appli revient devant après un moment : on n'attend pas que le
  // navigateur s'aperçoive que l'ancien chemin est mort, la liaison est refaite tout de suite.
  let cacheDepuis = 0;
  let typeReseau = navigator.connection ? navigator.connection.type : undefined;
  const secouer = () => { if (!fermee() && dejaReliee) essayer(false); };
  const enLigne = () => secouer();
  const visible = () => {
    if (document.visibilityState !== 'visible') { cacheDepuis = Date.now(); return; }
    if (perdueDepuis || (cacheDepuis && Date.now() - cacheDepuis > 3000)) secouer();
    cacheDepuis = 0;
  };
  const reseauChange = () => {
    const type = navigator.connection ? navigator.connection.type : undefined;
    if (type === typeReseau) return; // seulement Wi-Fi ↔ 4G, pas chaque nouvelle estimation du débit
    typeReseau = type;
    secouer();
  };
  window.addEventListener('online', enLigne);
  document.addEventListener('visibilitychange', visible);
  if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', reseauChange);

  return {
    recevoir: (donnees) => {
      if (fermee() || !donnees) return;
      if (!donnees.papote) {
        recus.push(donnees);
        if (pc.remoteDescription) pc.addIceCandidate(donnees).catch(() => {});
        return;
      }
      if (donnees.papote === 'demande') { if (offrant && dejaReliee) essayer(false); return; }
      file = file.then(async () => {
        if (fermee() || typeof donnees.sdp !== 'string') return;
        if (donnees.papote === 'offre' && !offrant && donnees.n > n) {
          n = donnees.n;
          try { pc.setConfiguration({ ...pc.getConfiguration(), ...(await iceServersReprise()) }); } catch (e) { /* comme avant */ }
          if (fermee()) return;
          await pc.setRemoteDescription({ type: 'offer', sdp: donnees.sdp });
          const reponse = await pc.createAnswer();
          await pc.setLocalDescription(reponse);
          envoyer({ papote: 'reponse', n, sdp: reponse.sdp });
          rajouter();
        } else if (donnees.papote === 'reponse' && offrant && donnees.n === n && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription({ type: 'answer', sdp: donnees.sdp });
          rajouter();
        }
      }).catch((e) => console.warn('Appel : message de reprise', e));
    },
    rajouter,
    // La réponse de départ est là : sans liaison au bout de DEPART_MAX_MS, on la compte comme perdue (le navigateur
    // peut rester sur « en cours de vérification » sans jamais dire « échec »).
    reponseRecue: () => {
      clearTimeout(depart);
      depart = setTimeout(() => { if (!dejaReliee) perdue(); }, DEPART_MAX_MS);
    },
    bilan: () => ({ ...compte }),
    arreter: () => {
      arrete = true;
      oublier();
      clearTimeout(depart);
      pc.removeEventListener('iceconnectionstatechange', etat);
      window.removeEventListener('online', enLigne);
      document.removeEventListener('visibilitychange', visible);
      if (navigator.connection && navigator.connection.removeEventListener) navigator.connection.removeEventListener('change', reseauChange);
    },
  };
}

// ---------- Caméra, micro et son repris au retour dans l'appli ----------
// Un iPhone coupe la caméra et le micro d'une page passée derrière (autre appli, écran verrouillé, appel
// téléphonique) : au retour, ils sont rendus tels quels, restés muets, ou terminés pour de bon. Et la vidéo ou le son
// reçus peuvent rester en pause. options :
//   flux()           les flux du téléphone en service (caméra, micro)
//   rallumer()       redemande caméra / micro et les remet dans l'appel
//   lecteurs()       éléments <video> / <audio> qui jouent l'autre côté
// Renvoie arreter().
function suivreCapture({ flux, rallumer, lecteurs = () => [] }) {
  let enCours = false;
  let dernier = 0;
  let essais = 0; // 3 au plus par retour dans l'appli : un téléphone qui garde sa caméra pour lui n'est pas harcelé
  let fini = false;
  const pistes = () => flux().filter(Boolean).flatMap((f) => f.getTracks());
  const coupee = () => pistes().some((t) => t.readyState === 'ended');
  const muette = () => pistes().some((t) => t.readyState === 'live' && t.muted);
  const refaire = async () => {
    if (fini || enCours || essais >= 3 || document.visibilityState !== 'visible' || Date.now() - dernier < 5000) return;
    enCours = true;
    essais += 1;
    dernier = Date.now();
    try { await rallumer(); } catch (e) { /* signalé par rallumer */ } finally { enCours = false; }
  };
  const regarder = () => {
    if (fini || document.visibilityState !== 'visible') return;
    lecteurs().forEach((l) => { if (l && l.srcObject && l.paused) l.play().catch(() => {}); });
    if (coupee()) { refaire(); return; }
    // Muette : l'iPhone la rend d'habitude dans la seconde. Toujours muette 2 s après : on la redemande.
    if (muette()) setTimeout(() => { if (!fini && document.visibilityState === 'visible' && (coupee() || muette())) refaire(); }, 2000);
  };
  const retour = () => { if (document.visibilityState === 'visible') essais = 0; regarder(); };
  document.addEventListener('visibilitychange', retour);
  window.addEventListener('pageshow', retour);
  // Coupure sans passage derrière (appel téléphonique reçu, Siri) : un coup d'œil toutes les 4 s.
  const tour = setInterval(regarder, 4000);
  return () => {
    fini = true;
    clearInterval(tour);
    document.removeEventListener('visibilitychange', retour);
    window.removeEventListener('pageshow', retour);
  };
}

// Mamie est-elle déjà en communication (ou un autre proche est-il en train de l'appeler) ?
// Un appel décroché sans fin depuis plus de 2 h est considéré comme oublié (panne).
const busyQuery = (fid) => query(collection(db, 'families', fid, 'calls'), where('state', 'in', ['ringing', 'accepted']));

function isBusyCall(data) {
  const at = data.createdAt && data.createdAt.toMillis ? data.createdAt.toMillis() : heureServeur();
  const age = heureServeur() - at;
  return data.state === 'ringing' ? age < 60_000 : age < 2 * 3600_000;
}

export async function tabletBusy(fid) {
  const snap = await getDocs(busyQuery(fid));
  return snap.docs.some((d) => isBusyCall(d.data({ serverTimestamps: 'estimate' })));
}

// En direct, pour griser le bouton d'appel tant que la tablette est en communication.
// onChange(busy) ; renvoie stop().
export function watchTabletBusy(fid, onChange) {
  let calls = [];
  let last = null;
  const evaluate = () => {
    const busy = calls.some(isBusyCall);
    if (busy !== last) { last = busy; onChange(busy); }
  };
  const stop = ecouter(busyQuery(fid), {}, (snap) => {
    calls = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' }));
    evaluate();
  }, () => { calls = []; evaluate(); });
  // Une sonnerie sans réponse cesse de compter au bout d'une minute.
  const timer = setInterval(evaluate, 10_000);
  return () => { stop(); clearInterval(timer); };
}

// Un autre appel vivant (qui sonne ou décroché) écrit avant celui-ci ? Lu au serveur, heures du serveur comparées.
async function premierAutreAppel(fid, monId) {
  // limit : une requête que personne d'autre n'écoute, donc une vraie lecture au serveur. L'accueil écoute déjà busyQuery
  // (watchTabletBusy) : le SDK rendait sa vue à lui, où l'appel écrit à l'instant n'est pas forcément arrivé ; les deux
  // téléphones sonnaient (iPhone, 24/12).
  const snap = await getDocsFromServer(query(busyQuery(fid), limit(50)));
  const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
  const mien = docs.find((d) => d.id === monId);
  const heure = (d) => (d.data.createdAt && d.data.createdAt.toMillis ? d.data.createdAt.toMillis() : Infinity);
  if (!mien) return false;
  return docs.some((d) => d.id !== monId && isBusyCall(d.data)
    && (d.data.state === 'accepted' || heure(d) < heure(mien) || (heure(d) === heure(mien) && d.id < monId)));
}

const PREPARATION_MS = 15_000;
/**
 * Lance un appel. `ui` reçoit les vidéos et les changements d'état :
 *   ui.local / ui.remote : éléments <video>
 *   ui.onState(state)    : 'ringing' | 'accepted' | 'connected'
 *   ui.onEnd(reason)     : 'ended' | 'declined' | 'missed' | 'failed'
 *   ui.onReseau(reseau)  : réseau de la tablette, 'sim' ou 'wifi' (quand elle le donne)
 *   ui.onRegime(regime)  : 'eco' | 'audio', forfait de la tablette presque épuisé (facultatif)
 *   ui.signal            : AbortSignal ; « Raccrocher » avant la fin du démarrage annule tout
 * Renvoie { hangup() }, ou lève une AbortError si l'appel a été annulé pendant le démarrage, une PasDeReseauError si le
 * téléphone n'a pas de réseau (ou si le serveur reste muet).
 */
// Dernier appel écrit par cette page (tablette-demo.js, qui peut finir de démarrer après lui).
export let dernierAppel = null;
export async function startCall(fid, caller, ui) {
  // Raccrocher pendant le démarrage ne doit jamais laisser la caméra tourner ni l'appel sonner
  // chez Mamie (elle peut décrocher toute seule en regardant l'écran).
  const signal = ui.signal;
  const cancelled = () => !!(signal && signal.aborted);
  const abortError = () => new DOMException('Appel annulé', 'AbortError');
  // Une seule communication à la fois avec la tablette.
  // ui.camera : caméra et micro déjà ouverts (demandés pendant le toucher, autorisations.js).
  // « Préparation de la caméra… » ne dure jamais plus de PREPARATION_MS : passé ce délai, l'appel s'arrête et on le dit.
  const finPreparation = Date.now() + PREPARATION_MS;
  const aTemps = (p, sinon) => Promise.race([p, new Promise((r) => setTimeout(() => r(sinon), Math.max(0, finPreparation - Date.now())))]);
  if (await aTemps(tabletBusy(fid).catch(() => false), false)) {
    if (ui.camera) arreter(ui.camera);
    const busy = new Error('La tablette est déjà en communication');
    busy.name = 'BusyError';
    throw busy;
  }
  if (cancelled()) { if (ui.camera) arreter(ui.camera); throw abortError(); }
  const camera = ui.camera || await navigator.mediaDevices.getUserMedia(MEDIA_APPEL);
  const sent = landscapeStream(camera);
  const stream = sent.stream;
  ui.local.srcObject = stream; // l'appelant voit exactement l'image envoyée
  // Safari ne lance pas de lui-même la lecture d'un lecteur posé pendant que l'écran d'appel est encore caché : le
  // petit cadre restait vide pendant tout l'appel (parcours d'un nouveau proche, 04/12). On la demande.
  if (ui.local.play) ui.local.play().catch(() => {});
  if (cancelled()) { sent.stop(); throw abortError(); }

  const ice = await aTemps(iceServers(), null);
  if (cancelled()) { sent.stop(); throw abortError(); }
  if (!ice || horsReseau()) { sent.stop(); throw new PasDeReseauError(); }
  const pc = new RTCPeerConnection(ice);
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  renforcerEnvoi(pc);
  vp8EnPremier(pc);
  pc.ontrack = (e) => {
    ui.remote.srcObject = e.streams[0];
    ui.remote.play().catch(() => {});
  };

  const callRef = doc(collection(db, 'families', fid, 'calls'));
  // Gardés ici tant que l'appel n'est pas écrit : un appel qui ne part pas ne laisse rien derrière lui.
  let enAttente = [];
  const donnerCandidat = (c) => addDoc(collection(callRef, 'callerCandidates'), c).catch(() => {});
  pc.onicecandidate = (e) => {
    if (!e.candidate) return;
    if (enAttente) enAttente.push(e.candidate.toJSON()); else donnerCandidat(e.candidate.toJSON());
  };

  limiterALaConnexion(pc);
  // Retour au premier plan (iPhone) : caméra et micro coupés pendant l'arrière-plan sont rallumés, la vidéo de Mamie
  // relancée ; l'appel continue au lieu de rester sans image ni son.
  const arreterCapture = suivreCapture({
    flux: () => [sent.camera()],
    lecteurs: () => [ui.remote],
    rallumer: async () => {
      if (pc.connectionState === 'closed') return;
      try {
        const neuve = await navigator.mediaDevices.getUserMedia({ video: videoFace(sent.face()), audio: AUDIO_APPEL });
        if (pc.connectionState === 'closed') { arreter(neuve); return; }
        // L'image de la caméra partait telle quelle (dessin redressé muet sur ce téléphone) : la nouvelle aussi.
        const dessin = sent.stream.getVideoTracks()[0];
        const envoiImage = pc.getSenders().find((x) => x.track && x.track.kind === 'video');
        sent.nouvelleCamera(neuve);
        if (envoiImage && envoiImage.track !== dessin && neuve.getVideoTracks()[0]) {
          await envoiImage.replaceTrack(neuve.getVideoTracks()[0]);
          limiterVideo(pc);
        }
        const micro = neuve.getAudioTracks()[0];
        const envoiSon = pc.getSenders().find((x) => x.kind === 'audio' || (x.track && x.track.kind === 'audio'));
        if (micro) micro.enabled = !microsCoupes.has(pc);
        if (micro && envoiSon) await remettreMicro(pc, envoiSon, micro);
      } catch (e) { reportCallIncident('retour-camera', `${e && e.name}`, callRef.id); }
    },
  });
  // Liaison impossible à préparer (27/12) : la caméra s'éteint avant « L'appel n'a pas pu démarrer ». Elle restait
  // allumée, et tournait encore derrière la fenêtre.
  let offer;
  try {
    offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
  } catch (err) {
    arreterCapture();
    pc.close();
    sent.stop();
    throw err;
  }
  limiterVideo(pc);
  if (cancelled()) { arreterCapture(); pc.close(); sent.stop(); throw abortError(); }
  // Jamais gardé pour plus tard (24/12) : touché sans réseau, l'appel partait à la réouverture de l'appli et la tablette
  // sonnait toute seule. Il part maintenant, ou la caméra s'éteint et on le dit.
  const raccrocher = () => updateDoc(callRef, { state: 'ended', endedAt: serverTimestamp() }).catch(() => {});
  try {
    await ecrireMaintenant((tx) => tx.set(callRef, {
      callerUid: caller.uid,
      callerName: caller.name,
      state: 'ringing',
      offer: { type: offer.type, sdp: offer.sdp },
      answer: null,
      createdAt: serverTimestamp(),
      endedAt: null,
    }), { repere: callRef, siTard: raccrocher, delai: Math.max(5_000, finPreparation - Date.now()) });
  } catch (err) {
    arreterCapture();
    pc.close();
    sent.stop();
    // Écrit malgré tout (réponse du serveur perdue en route) : la tablette ne sonne pas pour personne.
    if (err?.code !== 'permission-denied') raccrocher();
    throw err;
  }
  enAttente.forEach(donnerCandidat);
  enAttente = null;
  // Compte de démonstration des magasins : sa tablette, jouée par cette page, ne répond qu'à cet appel (tablette-demo.js).
  dernierAppel = { fid, id: callRef.id };
  window.dispatchEvent(new CustomEvent('papote-appel-ecrit', { detail: dernierAppel }));
  // Deux proches qui appellent au même instant passent tous deux la vérification d'avant la caméra (audit du 19/11) :
  // l'appel écrit le premier garde la tablette, l'autre s'efface et entend « déjà en communication » au lieu de sonner
  // dans le vide puis de lire « n'a pas répondu ». Même instant au serveur : le plus petit identifiant l'emporte.
  // 3 s au plus : un réseau lent (ou une lecture qui ne revient pas) ne doit jamais empêcher l'appel de sonner.
  const autrePremier = await Promise.race([
    premierAutreAppel(fid, callRef.id).catch(() => false),
    new Promise((r) => setTimeout(() => r(false), 3_000)),
  ]);
  if (autrePremier) {
    arreterCapture();
    pc.close();
    sent.stop();
    raccrocher();
    const busy = new Error('La tablette est déjà en communication');
    busy.name = 'BusyError';
    throw busy;
  }
  // « Ça sonne… » seulement quand la tablette sonne vraiment (ap23, Tanguy 18/12) : elle le dit en écrivant sonneA.
  // Avant, « Ça sonne… » et la tonalité partaient dès l'appel écrit, même tablette sans réseau depuis quelques
  // minutes (la tuile ne se grise qu'après un long silence) : le proche croyait que ça sonnait chez Mamie. Entre les
  // deux, « Appel vers … », sans tonalité. Sans nouvelle au bout de SONNE_MAX_MS : l'appel s'arrête (« injoignable »).
  // ui.attendreSonnerie faux (tablette d'avant ce changement, qui n'écrit jamais sonneA) : comme avant.
  let sonne = !ui.attendreSonnerie;
  ui.onState(sonne ? 'ringing' : 'appel');

  let finished = false;
  let bilan = null;
  let liaison = null;
  const stops = [];
  const suiviJetons = suivreJetons();
  const finish = (reason, notify) => {
    if (finished) return;
    finished = true;
    clearTimeout(ringTimer);
    clearTimeout(sonneTimer);
    clearTimeout(bilan);
    arreterCapture();
    // Liaison refaite en cours d'appel : noté une fois, à la fin (combien de fois, la plus longue coupure).
    const r = liaison ? liaison.bilan() : null;
    if (liaison) liaison.arreter();
    if (r && r.pertes) reportCallIncident('reprise', `pertes=${r.pertes} reprises=${r.reprises} essais=${r.essais} plus-longue=${r.plusLongue}ms fin=${reason}`, callRef.id);
    stops.forEach((stop) => stop());
    pc.close();
    sent.stop();
    suiviJetons.arreter();
    if (notify) {
      direFinEnFermant(callRef, notify, suiviJetons.jetons);
      updateDoc(callRef, { state: notify, endedAt: serverTimestamp() }).catch(() => {});
    }
    ui.onEnd(reason);
  };

  const ringTimer = setTimeout(() => finish('missed', 'missed'), RING_TIMEOUT_MS);
  const sonneTimer = sonne ? null : setTimeout(() => { if (!sonne) finish('injoignable', 'ended'); }, SONNE_MAX_MS);

  let connecte = false;
  const siConnecte = () => {
    if (connecte || finished) return;
    connecte = true;
    ui.onState('connected');
    bilan = setTimeout(() => { if (!finished) verifierVideoEnvoyee(pc, sent, callRef.id); }, 4000);
  };

  // Liaison perdue en cours d'appel : refaite sans raccrocher (suivreLiaison) ; « Reconnexion… » à l'écran entre-temps.
  liaison = suivreLiaison(pc, {
    offrant: true,
    envoyer: (message) => { addDoc(collection(callRef, 'callerCandidates'), message).catch(() => {}); },
    surPerte: () => { if (!finished && connecte) ui.onState('reconnecting'); },
    surRetour: () => { if (!finished) ui.onState('connected'); },
    surAbandon: (ms) => {
      reportCallIncident('liaison-video', `perdue ${Math.round(ms / 1000)} s ice=${pc.iceConnectionState} deja-reliee=${connecte}`, callRef.id);
      finish('failed', 'ended');
    },
  });

  // Les candidats de la tablette peuvent arriver avant sa réponse : la liaison les garde et les redonne après.
  let answered = false;
  stops.push(onSnapshot(callRef, async (snap) => {
    const data = snap.data();
    if (!data) return;
    noterReseau(pc, data, ui);
    if (tabletteSaitDebout(data)) sent.tabletteDebout(true);
    if (!sonne && (data.sonneA || data.answer)) {
      sonne = true;
      clearTimeout(sonneTimer);
      if (!data.answer && !finished) ui.onState('ringing');
    }
    if (data.answer && !answered) {
      answered = true;
      clearTimeout(ringTimer);
      try {
        await pc.setRemoteDescription({ type: data.answer.type, sdp: data.answer.sdp });
      } catch (e) {
        finish('failed', 'ended');
        return;
      }
      liaison.rajouter();
      liaison.reponseRecue();
      if (!connecte) ui.onState('accepted');
    }
    if (['ended', 'declined', 'missed'].includes(data.state)) finish(data.state, null);
  }, () => {}));

  stops.push(onSnapshot(collection(callRef, 'calleeCandidates'), (snap) => {
    snap.docChanges().forEach((change) => {
      if (change.type === 'added') liaison.recevoir(change.doc.data());
    });
  }, () => {}));

  // « connected » une seule fois, dès qu'ICE OU la liaison entière le dit. Le connectionState de WebKit peut rester à
  // « connecting » pour toujours quand les vérifications ICE de la tablette arrivent avant sa réponse (avant notre
  // setRemoteDescription), ICE et DTLS pourtant connectés et l'image passant : l'écran restait sur « Connexion… » et
  // l'app Android n'était jamais prévenue de l'appel en cours (appel-android.test.js sous WebKit, 28/11).
  // iceConnectionState, lui, suit ICE directement. Une liaison en échec n'arrête plus l'appel ici : suivreLiaison
  // la refait, et raccroche seulement si rien n'y fait.
  pc.oniceconnectionstatechange = () => {
    if (['connected', 'completed'].includes(pc.iceConnectionState)) siConnecte();
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') siConnecte();
  };

  // Annulé pendant l'écriture de l'appel, ou plus tard : on raccroche pour de bon.
  if (signal) {
    if (cancelled()) finish('ended', 'ended');
    else signal.addEventListener('abort', () => finish('ended', 'ended'), { once: true });
  }

  return {
    hangup: () => finish('ended', 'ended'),
    retourner: () => (finished ? Promise.resolve(false) : retournerCamera(pc, sent)),
    faceCamera: () => sent.face(),
    micro: (coupe) => (finished ? Promise.resolve() : couperMicro(pc, callRef, coupe)),
  };
}


// Voix du proche renforcée avant de partir vers la tablette (renfort-voix.js, Tanguy 21/12). Arrêtée avec la liaison :
// pc.close() l'arrête aussi, quel que soit le chemin qui raccroche.
const renforts = new WeakMap();
function renforcerEnvoi(pc) {
  const envoi = pc.getSenders().find((x) => x.track && x.track.kind === 'audio');
  if (!envoi) return;
  const r = renforcerVoix(envoi, envoi.track);
  if (!r) return;
  renforts.set(pc, r);
  const fermer = pc.close.bind(pc);
  pc.close = () => { r.arreter(); fermer(); };
}
// Nouveau micro (retour d'arrière-plan) : par le renfort s'il y en a un, sinon tel quel comme avant.
async function remettreMicro(pc, envoi, micro) {
  const r = renforts.get(pc);
  if (r) { r.remplacer(micro); return; }
  await envoi.replaceTrack(micro);
}

// « Couper le micro » (ap12, Tanguy 19/12) : le son du proche ne part plus (piste coupée, la liaison reste), et
// l'appel le note (calls/{cid}.microCoupe) pour que la tablette affiche « Julie a coupé son micro ».
const microsCoupes = new WeakSet(); // pc dont le proche a coupé le micro : une piste remise (retour d'arrière-plan) reste coupée
function couperMicro(pc, ref, coupe) {
  if (coupe) microsCoupes.add(pc); else microsCoupes.delete(pc);
  pc.getSenders().forEach((s) => { if (s.track && s.track.kind === 'audio') s.track.enabled = !coupe; });
  return updateDoc(ref, { microCoupe: !!coupe }).catch(() => {});
}

// ---------- Mamie appelle la famille (audio seulement) ----------
// La tablette crée l'appel avec calleeUid = un proche, ou null pour toute la famille.
// Le premier qui répond l'emporte (transaction) et écrit son uid et son prénom dans answer.

const INCOMING_FRESH_MS = 60_000; // la tablette sonne 60 s

// « Je réponds » (ap22, 18/12) : décrocher prend quelques secondes (micro, relais, offre de la tablette), et jusqu'à
// 10 s quand l'appli s'ouvre depuis la notification. Pendant ce temps, l'ordinateur (ou le téléphone d'un autre
// proche) affichait encore « Mamie vous appelle » avec la sonnerie. Dès le toucher sur « Répondre », l'appel porte
// priseEnCours { uid, a } : les autres écrans se taisent. Si la réponse échoue (micro non autorisé, réseau), la
// marque vieillit : passé PRISE_MS, l'appel sonne de nouveau ailleurs tant que la tablette sonne.
const PRISE_MS = 20_000;
const prisesIci = new Set(); // appels que CET écran est en train de prendre : il ne se tait pas lui-même
export function annoncerReponse(fid, callId, uid) {
  prisesIci.add(callId);
  setTimeout(() => prisesIci.delete(callId), INCOMING_FRESH_MS + PRISE_MS);
  return updateDoc(doc(db, 'families', fid, 'calls', callId), { priseEnCours: { uid, a: serverTimestamp() } }).catch(() => {});
}
// Écran ouvert par « Répondre » ailleurs (notification, appli Android) : c'est lui qui prend l'appel, il ne doit pas
// se taire devant sa propre marque (relecture du 18/12).
export function marquerPriseIci(callId) {
  prisesIci.add(callId);
  setTimeout(() => prisesIci.delete(callId), INCOMING_FRESH_MS + PRISE_MS);
}
const prisParUnAutre = new Set(); // appels tus ici parce qu'un autre proche est en train de répondre
export const reponduAilleurs = (callId) => prisParUnAutre.has(callId);
function prisAilleurs(c, now) {
  const p = c.priseEnCours;
  // Un SOS sonne chez tout le monde jusqu'au bout : jamais tu par la marque d'un autre (relecture du 18/12).
  if (/^SOS\b/.test(c.calleeName || '')) return false;
  if (!p || !p.a || prisesIci.has(c.id)) return false;
  return now - p.a.toMillis() < PRISE_MS;
}

// En direct : les appels de la tablette qui sonnent pour moi. isTablet(uid) dit si l'appelant
// est une tablette de la famille (les appels vidéo des proches vers Mamie sont ignorés).
export function watchIncomingCalls(fid, uid, isTablet, onChange) {
  let calls = [];
  let last = '';
  const evaluate = () => {
    const now = heureServeur();
    prisParUnAutre.clear();
    // Le plus récent en dernier : la base les rend dans un ordre quelconque, et un appel resté « sonne » (tablette
    // redémarrée) passait parfois devant le SOS de maintenant (01/01).
    const list = calls.filter((c) => c.callerUid !== uid && isTablet(c.callerUid)
      && (!c.calleeUid || c.calleeUid === uid)
      && c.createdAt && now - c.createdAt.toMillis() < INCOMING_FRESH_MS
      && !(prisAilleurs(c, now) && prisParUnAutre.add(c.id)))
      .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
    const key = list.map((c) => c.id).join(',');
    if (key !== last) { last = key; onChange(list); }
  };
  const stop = ecouter(query(collection(db, 'families', fid, 'calls'), where('state', '==', 'ringing')), {}, (snap) => {
    calls = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
    evaluate();
  }, () => { calls = []; evaluate(); });
  const timer = setInterval(evaluate, 5000);
  const arret = () => { stop(); clearInterval(timer); };
  arret.revoir = evaluate; // les fiches de la famille viennent d'arriver : isTablet a changé
  return arret;
}

/**
 * Répond à un appel de la tablette. ui.audio : élément <audio> ; ui.onState('connected') ;
 * ui.onEnd(reason) : 'ended' | 'failed'. Lève une erreur nommée EndedError si Mamie a raccroché avant, TakenError si un autre
 * proche a répondu avant. Renvoie { hangup() }.
 * ui.abandonne() vrai (« Raccrocher » touché pendant « Connexion… ») : rien n'est écrit, lève AbandonError. Une réponse
 * écrite puis raccrochée arrêtait le SOS de Mamie (« a répondu ») sans que personne lui ait parlé (01/01).
 */
export async function answerIncoming(fid, callId, me, ui) {
  const ref = doc(db, 'families', fid, 'calls', callId);
  const t0 = performance.now();
  const temps = {};
  // ui.micro : le micro demandé pendant le toucher sur « Répondre » (promesse). Appel déjà pris : il est refermé.
  const micro = ui.micro || navigator.mediaDevices.getUserMedia(MEDIA_MICRO);
  micro.catch(() => {});
  // Plus de sonnerie : un autre proche a répondu (TakenError), ou Mamie a raccroché sans que personne réponde
  // (EndedError ; revue du 03/12 : on disait « Un autre proche a déjà répondu » dans les deux cas).
  const taken = (d) => {
    micro.then(arreter, () => {});
    // Pris par un autre : seulement si sa réponse est écrite. Appel qui sonne encore sans son offre (tablette trop
    // lente, réseau) ou pas relu : on n'en sait rien, l'appel « n'a pas pu démarrer » (25/12 : on disait « Un autre
    // proche a déjà répondu » alors que personne ne parlait à Mamie, SOS compris).
    if (!d || (d.state === 'ringing' && !d.answer)) return new Error('Appel illisible ou sans offre');
    // 'missed' : la tablette a cessé de sonner d'elle-même (personne n'a répondu à temps, ou abonnement en pause).
    const fini = !d.answer && d.state !== 'accepted';
    const e = new Error(fini ? 'Appel terminé avant la réponse' : 'Un autre proche a déjà répondu');
    e.name = fini ? 'EndedError' : 'TakenError';
    e.raccroche = fini && d.state === 'ended';
    return e;
  };
  let first = (await getDoc(ref)).data();
  if (!first || first.state !== 'ringing') throw taken(first);
  // La tablette écrit l'appel avant d'avoir préparé la liaison (pour faire sonner plus tôt) :
  // si on répond très vite, on attend son offre quelques secondes.
  if (!first.offer) first = await attendreOffre(ref);
  if (!first || first.state !== 'ringing' || !first.offer) throw taken(first);

  const verifier = () => {
    if (!ui.abandonne?.()) return;
    const e = new Error('Réponse abandonnée');
    e.name = 'AbandonError';
    throw e;
  };
  const [premierMicro, ice] = await Promise.all([micro, iceServers()]);
  try { verifier(); } catch (e) { arreter(premierMicro); throw e; }
  let stream = premierMicro; // remplacé si le téléphone coupe le micro (iPhone passé derrière)
  temps.microRelais = Math.round(performance.now() - t0);
  const pc = new RTCPeerConnection(ice);
  let videoTx = null;
  limiterALaConnexion(pc);
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  const envoiSon = pc.getSenders().find((x) => x.track && x.track.kind === 'audio') || null;
  renforcerEnvoi(pc);
  pc.ontrack = (e) => {
    if (e.track.kind === 'audio') {
      ui.audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      ui.audio.play().catch(() => {});
      return;
    }
    // Vidéo de la tablette : elle arrive quand Mamie répond à notre caméra.
    // On ne montre la vidéo de Mamie que si l'on a soi-même allumé sa caméra.
    remoteVideo = e.track;
    e.track.onunmute = () => { if (cam && ui.onVideo) ui.onVideo(e.track); };
  };
  let cam = null; // caméra allumée pendant l'appel (« Passer en vidéo »)
  let debout = false; // la tablette sait montrer une image debout (answer.debout)
  let remoteVideo = null;
  let accepted = false;
  const pending = [];
  pc.onicecandidate = (e) => {
    if (!e.candidate) return;
    const c = e.candidate.toJSON();
    if (accepted) addDoc(collection(ref, 'calleeCandidates'), c).catch(() => {});
    else pending.push(c);
  };

  const stops = [];
  let finished = false;
  let liaison = null;
  let bilan = null;
  let arreterCapture = () => {};
  const suiviJetons = suivreJetons();
  const finish = (reason, notify) => {
    if (finished) return;
    finished = true;
    clearTimeout(bilan);
    arreterCapture();
    const r = liaison ? liaison.bilan() : null;
    if (liaison) liaison.arreter();
    if (r && r.pertes) reportCallIncident('reprise', `pertes=${r.pertes} reprises=${r.reprises} essais=${r.essais} plus-longue=${r.plusLongue}ms fin=${reason}`, callId);
    stops.forEach((stop) => stop());
    pc.close();
    stream.getTracks().forEach((t) => t.stop());
    ui.audio.srcObject = null;
    if (cam) cam.stop();
    suiviJetons.arreter();
    if (notify) {
      direFinEnFermant(ref, notify, suiviJetons.jetons);
      updateDoc(ref, { state: notify, endedAt: serverTimestamp() }).catch(() => {});
    }
    ui.onEnd(reason);
  };

  try {
    noterReseau(pc, first, ui);
    await pc.setRemoteDescription(first.offer);
    // La tablette prévoit une voie vidéo vide : on l'accepte dans les deux sens pour pouvoir
    // allumer la caméra plus tard sans renégocier.
    videoTx = pc.getTransceivers().find((t) => t.receiver && t.receiver.track && t.receiver.track.kind === 'video') || null;
    if (videoTx) videoTx.direction = 'sendrecv';
    vp8EnPremier(pc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    limiterVideo(pc);
    await runTransaction(db, async (tx) => {
      const cur = await tx.get(ref);
      // Déjà écrite, mais la réponse du serveur s'est perdue (réseau qui saute) : c'est la mienne, l'appel continue. On
      // lisait « Un autre proche a déjà répondu » pendant que Mamie parlait dans le vide (01/01).
      if (cur.exists() && cur.data().state === 'accepted' && cur.data().answer?.sdp === answer.sdp) return;
      verifier();
      if (!cur.exists() || cur.data().state !== 'ringing') throw taken(cur.exists() ? cur.data() : null);
      tx.update(ref, { state: 'accepted', answer: { type: answer.type, sdp: answer.sdp, uid: me.uid, name: me.name } });
    });
  } catch (e) {
    finished = true;
    suiviJetons.arreter();
    pc.close();
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
  accepted = true;
  temps.reponse = Math.round(performance.now() - t0);
  pending.forEach((c) => addDoc(collection(ref, 'calleeCandidates'), c).catch(() => {}));

  // Liaison perdue en cours d'appel : c'est la tablette (elle a fait l'offre) qui la refait, on le lui demande et on
  // répond à sa nouvelle offre (suivreLiaison). Avant : raccroché au bout de 8 s.
  let relie = false;
  liaison = suivreLiaison(pc, {
    offrant: false,
    envoyer: (message) => { addDoc(collection(ref, 'calleeCandidates'), message).catch(() => {}); },
    surPerte: () => { if (!finished && relie) ui.onState('reconnecting'); },
    surRetour: () => { if (!finished) ui.onState('connected'); },
    surAbandon: (ms) => {
      reportCallIncident(relie ? 'audio-coupe' : 'liaison-audio', `perdue ${Math.round(ms / 1000)} s ice=${pc.iceConnectionState}`, callId);
      finish('failed', 'ended');
    },
  });
  liaison.reponseRecue();
  // Micro (et caméra, si « Passer en vidéo ») coupés par le téléphone pendant que l'appli était derrière : rallumés au retour.
  arreterCapture = suivreCapture({
    flux: () => [stream, cam && cam.camera()],
    lecteurs: () => [ui.audio],
    rallumer: async () => {
      if (finished) return;
      try {
        if (stream.getTracks().some((t) => t.readyState === 'ended' || t.muted)) {
          const neuf = await navigator.mediaDevices.getUserMedia(MEDIA_MICRO);
          if (finished) { arreter(neuf); return; }
          if (neuf.getAudioTracks()[0]) neuf.getAudioTracks()[0].enabled = !microsCoupes.has(pc);
          if (envoiSon && neuf.getAudioTracks()[0]) await remettreMicro(pc, envoiSon, neuf.getAudioTracks()[0]);
          arreter(stream);
          stream = neuf;
        }
        if (cam && cam.camera().getTracks().some((t) => t.readyState === 'ended' || t.muted)) {
          const neuve = await navigator.mediaDevices.getUserMedia({ video: videoFace(cam.face()), audio: false });
          if (finished) { arreter(neuve); return; }
          cam.nouvelleCamera(neuve);
          await renvoyerCameraBrute(pc, cam);
        }
      } catch (e) { reportCallIncident('retour-camera', `${e && e.name}`, callId); }
    },
  });

  stops.push(onSnapshot(collection(ref, 'callerCandidates'), (snap) => {
    snap.docChanges().forEach((c) => {
      if (c.type === 'added') liaison.recevoir(c.doc.data());
    });
  }, () => {}));
  stops.push(onSnapshot(ref, (snap) => {
    noterReseau(pc, snap.data(), ui);
    if (tabletteSaitDebout(snap.data())) { debout = true; if (cam) cam.tabletteDebout(true); }
    const state = snap.data() && snap.data().state;
    if (['ended', 'missed', 'declined'].includes(state)) finish('ended', null);
  }, () => {}));
  // « connected » dès qu'ICE ou la liaison entière le dit (le connectionState de WebKit peut rester à « connecting »,
  // voir startCall). Une seule fois : les retours après une coupure passent par suivreLiaison.
  const siRelie = () => {
    if (relie || finished) return;
    relie = true;
    ui.onState('connected');
    temps.liaison = Math.round(performance.now() - t0);
    // Mise en relation lente : on note le détail de chaque étape et le chemin choisi.
    if (temps.liaison > 4000) {
      cheminChoisi(pc).then((chemin) => reportCallIncident('lent',
        `micro+relais=${temps.microRelais}ms reponse=${temps.reponse}ms liaison=${temps.liaison}ms chemin=${chemin}`, callId));
    }
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') siRelie(); };
  pc.oniceconnectionstatechange = () => { if (['connected', 'completed'].includes(pc.iceConnectionState)) siRelie(); };
  return {
    hangup: () => finish('ended', 'ended'),
    canVideo: () => !!videoTx,
    // « Retourner » : seulement une fois la vidéo allumée (« Passer en vidéo »).
    retourner: () => (finished || !cam ? Promise.resolve(false) : retournerCamera(pc, cam)),
    faceCamera: () => (cam ? cam.face() : 'user'),
    micro: (coupe) => (finished ? Promise.resolve() : couperMicro(pc, ref, coupe)),
    // Allume la caméra du téléphone et l'envoie à la tablette ; renvoie l'image envoyée.
    // cameraOuverte : la caméra déjà ouverte (demandée pendant le toucher), sinon elle est demandée ici.
    enableVideo: async (cameraOuverte = null) => {
      if (!videoTx || finished) { if (cameraOuverte) arreter(cameraOuverte); throw new Error('Vidéo indisponible'); }
      if (cam) { if (cameraOuverte) arreter(cameraOuverte); return cam.stream; }
      const camera = cameraOuverte || await navigator.mediaDevices.getUserMedia(MEDIA_CAMERA);
      if (finished) { arreter(camera); throw new Error('Vidéo indisponible'); }
      cam = landscapeStream(camera);
      cam.tabletteDebout(debout);
      await videoTx.sender.replaceTrack(cam.stream.getVideoTracks()[0]);
      limiterVideo(pc);
      // Même filet que pour un appel lancé par le proche : si aucune image ne part au bout de 4 s (dessin redressé
      // muet sur ce téléphone), la caméra telle quelle est envoyée. Avant, « Passer en vidéo » n'avait pas ce filet.
      const filmee = cam;
      bilan = setTimeout(() => { if (!finished) verifierVideoEnvoyee(pc, filmee, callId); }, 4000);
      // Signal explicite pour la tablette : elle n'allume sa caméra qu'à ce moment-là.
      updateDoc(ref, { 'answer.video': true }).catch(() => {});
      if (remoteVideo && !remoteVideo.muted && ui.onVideo) ui.onVideo(remoteVideo);
      return cam.stream;
    },
  };
}

// Refuser un appel de la tablette : il s'arrête aussitôt pour Mamie (« n'a pas pu répondre »).
// Seulement s'il sonne encore, et jamais gardé pour plus tard (24/12) : « Refuser » touché sans réseau arrivait des
// minutes après et raccrochait l'appel qu'un autre proche avait décroché entre-temps.
export function declineIncoming(fid, callId) {
  const ref = doc(db, 'families', fid, 'calls', callId);
  return runTransaction(db, async (tx) => {
    const appel = await tx.get(ref);
    if (appel.exists() && appel.data().state === 'ringing') tx.update(ref, { state: 'declined', endedAt: serverTimestamp() });
  }).catch(() => {});
}

// ---------- Relevé des appels qui échouent ----------
// Chaque échec part au serveur (fonction incidentAppel) avec sa raison, pour repérer les pannes
// avant qu'une famille les signale. Jamais bloquant.
let incidentFn = null;
export function reportCallIncident(raison, detail = '', cid = null) {
  (async () => {
    if (!incidentFn) {
      const { getApp } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js');
      const { getFunctions, httpsCallable } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js');
      incidentFn = httpsCallable(getFunctions(getApp(), 'europe-west1'), 'incidentAppel');
    }
    await incidentFn({
      cote: 'famille',
      raison: String(raison).slice(0, 60),
      detail: String(detail || '').slice(0, 300),
      cid,
      relais: !!(iceCache && iceCache.value.iceServers.length > STUN.length),
      // Version du code qui tourne sur ce téléphone (js/famille.js), en tête (Tanguy, 19/12).
      navigateur: `appli ${window.__papoteVersion || '?'} · ${navigator.userAgent}`.slice(0, 200),
    });
  })().catch(() => {});
}

// Chemin de la liaison : « host » (même réseau), « srflx » (direct par internet) ou « relay ».
async function cheminChoisi(pc) {
  try {
    const stats = await pc.getStats();
    let pair = null;
    stats.forEach((r) => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r; });
    if (!pair) return 'inconnu';
    const local = stats.get(pair.localCandidateId) || {};
    const distant = stats.get(pair.remoteCandidateId) || {};
    return `${local.candidateType || '?'}/${local.protocol || '?'}-${distant.candidateType || '?'}`;
  } catch (e) {
    return 'inconnu';
  }
}

// Attend que l'appel de la tablette contienne son offre (au plus 15 s).
function attendreOffre(ref) {
  return new Promise((resolve) => {
    let stop = () => {};
    const timer = setTimeout(() => { stop(); resolve(null); }, 15_000);
    stop = onSnapshot(ref, (snap) => {
      const data = snap.data();
      if (!data || data.offer || data.state !== 'ringing') {
        clearTimeout(timer);
        stop();
        resolve(data || null);
      }
    }, () => { clearTimeout(timer); resolve(null); });
  });
}
