// Appel vidéo de la famille vers la tablette, en WebRTC.
// La signalisation passe par Firestore : families/{fid}/calls/{cid} et ses sous-collections de candidats.
import {
  db, auth, doc, getDoc, collection, setDoc, addDoc, updateDoc, onSnapshot, serverTimestamp,
} from './firebase.js';
import { query, where, getDocs, getDocsFromServer, runTransaction } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

// Sans relais TURN, la vidéo ne passe pas entre deux réseaux différents (4G, box…).
// Le relais est décrit dans Firestore (config/turn), pas dans le code, qui est public :
//   { url: 'https://…' }  service qui renvoie la liste des relais (identifiants à jour, voir turn-worker/)
//   ou { urls: 'turn:… turn:…', username, credential }                       identifiants fixes
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

// Le relais est demandé une fois puis gardé 30 minutes (ses identifiants valent 4 heures) :
// c'était l'étape la plus lente au moment de répondre.
let iceCache = null;
async function iceServers() {
  if (iceCache && Date.now() - iceCache.at < 30 * 60_000) return iceCache.value;
  const value = await loadIceServers();
  if (value.iceServers.length > STUN.length) iceCache = { at: Date.now(), value };
  return value;
}

// À l'ouverture de l'app et dès qu'un appel sonne : le relais est prêt avant « Répondre ».
// Vidéo envoyée à la tablette, selon le réseau de la tablette (champ « reseau » de l'appel, écrit par
// elle : 'sim' ou 'wifi') et celui du téléphone. Tablette sur SIM, ou téléphone lui-même en 4G (Android
// seulement : navigator.connection) : 500 kbit/s, 640x360, 15 images/s, pour ménager les forfaits.
// Tablette en Wi-Fi : pleine qualité, 1,2 Mbit/s, 960x540, 20 images/s. Réseau inconnu (tablette pas
// encore à jour) : comme avant, 500 kbit/s en 960x540 à 20 images/s.
// À appliquer après setLocalDescription, à la connexion, après replaceTrack et quand un réseau change.
const REGLAGES_VIDEO = {
  sim: { maxBitrate: 500_000, maxFramerate: 15, scaleResolutionDownBy: 1.5 },
  wifi: { maxBitrate: 1_200_000, maxFramerate: 20, scaleResolutionDownBy: 1 },
  inconnu: { maxBitrate: 500_000, maxFramerate: 20, scaleResolutionDownBy: 1 },
  // Forfait de la tablette à 70 % puis 88 % (« regime » eco puis mini, écrit par elle) : image réduite.
  eco: { maxBitrate: 300_000, maxFramerate: 12, scaleResolutionDownBy: 1.5 },
  mini: { maxBitrate: 150_000, maxFramerate: 10, scaleResolutionDownBy: 2 },
};
const reseauTablette = new WeakMap(); // pc -> 'sim' | 'wifi'
// Garde-fou du forfait de la tablette (Forfait.java) : 'eco' (70 %), 'mini' (88 %), 'audio' (95 %, sans image).
const regimeTablette = new WeakMap(); // pc -> 'eco' | 'mini' | 'audio'
function telephoneEnDonneesMobiles() {
  const c = navigator.connection;
  return !!c && c.type === 'cellular';
}
function reglagesVideo(pc) {
  if (regimeTablette.has(pc)) return regimeTablette.get(pc) === 'eco' ? REGLAGES_VIDEO.eco : REGLAGES_VIDEO.mini;
  const reseau = reseauTablette.get(pc);
  if (reseau === 'sim') return REGLAGES_VIDEO.sim;
  if (reseau === 'wifi') return telephoneEnDonneesMobiles() ? REGLAGES_VIDEO.sim : REGLAGES_VIDEO.wifi;
  return REGLAGES_VIDEO.inconnu;
}
async function limiterVideo(pc) {
  const reglages = reglagesVideo(pc);
  for (const sender of pc.getSenders()) {
    if (!sender.track || sender.track.kind !== 'video') continue;
    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) params.encodings = [{}];
      Object.assign(params.encodings[0], reglages);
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
    const serveur = Date.parse(rep.headers.get('date') || '');
    // L'en-tête est à la seconde près (d'où + 500 ms) ; une réponse qui a traîné ne dit rien de précis.
    if (rep.ok && serveur && duree < 5000) {
      const ecart = serveur + 500 - (depart + duree / 2);
      ecartHorloge = Math.abs(ecart) > 10_000 ? ecart : 0;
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
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        // Le service des identifiants (Cloudflare) n'en donne qu'aux apps connectées.
        const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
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

// Ce que l'app demande au téléphone. famille.js les demande lui-même, pendant le toucher (autorisations.js),
// puis donne le flux à startCall / answerIncoming / enableVideo.
const VIDEO_APPEL = { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 20, max: 24 } };
const AUDIO_APPEL = { echoCancellation: true, noiseSuppression: true };
export const MEDIA_APPEL = { video: VIDEO_APPEL, audio: AUDIO_APPEL };
export const MEDIA_MICRO = { audio: AUDIO_APPEL, video: false };
export const MEDIA_CAMERA = { video: VIDEO_APPEL, audio: false };
const arreter = (flux) => { try { flux.getTracks().forEach((t) => t.stop()); } catch (e) { /* rien */ } };

// La tablette est couchée : on lui envoie toujours une image à l'horizontale (16/9),
// même si le téléphone est tenu debout. On garde alors le haut du buste, là où est le visage.
function landscapeStream(cameraDepart) {
  let camera = cameraDepart;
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
  // 960x540 suffit pour l'écran de la tablette (1280x800) et réduit la consommation de données.
  canvas.width = 960;
  canvas.height = 540;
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
  // Écran resté en portrait mais appel tourné en CSS (famille.js, .force-landscape) : le téléphone
  // est tenu couché alors que la caméra livre l'image dans le sens de l'écran, donc couchée.
  // On la redresse d'un quart de tour (le haut du monde est à gauche de l'image brute).
  const forcedTurn = () => !!document.querySelector('.call.force-landscape')
    && window.matchMedia('(orientation: portrait)').matches;
  const draw = () => {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (vw && vh) {
      const turn = forcedTurn() && vh > vw;
      // Dimensions de l'image une fois redressée.
      const w = turn ? vh : vw;
      const h = turn ? vw : vh;
      let sw = w;
      let sh = (w * 9) / 16;
      if (sh > h) { sh = h; sw = (h * 16) / 9; }
      const sx = (w - sw) / 2;
      const sy = Math.max(0, Math.min(h - sh, h * 0.4 - sh / 2));
      if (turn) {
        const k = canvas.width / sw;
        ctx.save();
        ctx.scale(k, k);
        ctx.translate(-sx, -sy);
        ctx.translate(w, 0);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(video, 0, 0, vw, vh);
        ctx.restore();
      } else {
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
    // Caméra coupée par le téléphone (iPhone mis en arrière-plan) : on la rallume au retour.
    cameraCoupee: () => camera.getTracks().some((t) => t.readyState === 'ended'),
    nouvelleCamera: (neuve) => {
      camera.getTracks().forEach((t) => t.stop());
      camera = neuve;
      video.srcObject = neuve;
      video.play().catch(() => {});
    },
    // Image de la caméra telle quelle, si le dessin redressé ne marche pas sur ce téléphone.
    cameraVideo: () => camera.getVideoTracks()[0] || null,
    stop: () => {
      running = false;
      clearTimeout(secours);
      out.getVideoTracks().forEach((t) => t.stop());
      camera.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      video.remove();
    },
  };
}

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

// Caméra rallumée au retour au premier plan : si c'était l'image brute de l'ancienne caméra qui partait (filet de
// verifierVideoEnvoyee), elle est finie avec elle ; on envoie celle de la nouvelle.
async function renvoyerCameraBrute(pc, sent) {
  const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
  const brut = sent.cameraVideo();
  if (!sender || !brut || sender.track.readyState !== 'ended') return;
  await sender.replaceTrack(brut);
  limiterVideo(pc);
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
  const stop = onSnapshot(busyQuery(fid), (snap) => {
    calls = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' }));
    evaluate();
  }, () => { calls = []; evaluate(); });
  // Une sonnerie sans réponse cesse de compter au bout d'une minute.
  const timer = setInterval(evaluate, 10_000);
  return () => { stop(); clearInterval(timer); };
}

// Un autre appel vivant (qui sonne ou décroché) écrit avant celui-ci ? Lu au serveur, heures du serveur comparées.
async function premierAutreAppel(fid, monId) {
  const snap = await getDocsFromServer(busyQuery(fid));
  const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
  const mien = docs.find((d) => d.id === monId);
  const heure = (d) => (d.data.createdAt && d.data.createdAt.toMillis ? d.data.createdAt.toMillis() : Infinity);
  if (!mien) return false;
  return docs.some((d) => d.id !== monId && isBusyCall(d.data)
    && (d.data.state === 'accepted' || heure(d) < heure(mien) || (heure(d) === heure(mien) && d.id < monId)));
}

/**
 * Lance un appel. `ui` reçoit les vidéos et les changements d'état :
 *   ui.local / ui.remote : éléments <video>
 *   ui.onState(state)    : 'ringing' | 'accepted' | 'connected'
 *   ui.onEnd(reason)     : 'ended' | 'declined' | 'missed' | 'failed'
 *   ui.onReseau(reseau)  : réseau de la tablette, 'sim' ou 'wifi' (quand elle le donne)
 *   ui.onRegime(regime)  : 'eco' | 'audio', forfait de la tablette presque épuisé (facultatif)
 *   ui.signal            : AbortSignal ; « Raccrocher » avant la fin du démarrage annule tout
 * Renvoie { hangup() }, ou lève une AbortError si l'appel a été annulé pendant le démarrage.
 */
export async function startCall(fid, caller, ui) {
  // Raccrocher pendant le démarrage ne doit jamais laisser la caméra tourner ni l'appel sonner
  // chez Mamie (elle peut décrocher toute seule en regardant l'écran).
  const signal = ui.signal;
  const cancelled = () => !!(signal && signal.aborted);
  const abortError = () => new DOMException('Appel annulé', 'AbortError');
  // Une seule communication à la fois avec la tablette.
  // ui.camera : caméra et micro déjà ouverts (demandés pendant le toucher, autorisations.js).
  if (await tabletBusy(fid).catch(() => false)) {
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
  if (cancelled()) { sent.stop(); throw abortError(); }

  const ice = await iceServers();
  if (cancelled()) { sent.stop(); throw abortError(); }
  const pc = new RTCPeerConnection(ice);
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  vp8EnPremier(pc);
  pc.ontrack = (e) => {
    ui.remote.srcObject = e.streams[0];
    ui.remote.play().catch(() => {});
  };

  const callRef = doc(collection(db, 'families', fid, 'calls'));
  pc.onicecandidate = (e) => {
    if (e.candidate) addDoc(collection(callRef, 'callerCandidates'), e.candidate.toJSON()).catch(() => {});
  };

  limiterALaConnexion(pc);
  // Retour au premier plan (iPhone) : caméra et micro coupés pendant l'arrière-plan sont rallumés,
  // l'appel continue au lieu de rester sans image ni son.
  const auRetour = async () => {
    if (document.visibilityState !== 'visible' || pc.connectionState === 'closed' || !sent.cameraCoupee()) return;
    try {
      const neuve = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 20, max: 24 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (pc.connectionState === 'closed') { neuve.getTracks().forEach((t) => t.stop()); return; }
      sent.nouvelleCamera(neuve);
      const micro = neuve.getAudioTracks()[0];
      const envoiSon = pc.getSenders().find((x) => x.track && x.track.kind === 'audio');
      if (micro && envoiSon) await envoiSon.replaceTrack(micro);
      await renvoyerCameraBrute(pc, sent);
    } catch (e) { reportCallIncident('retour-camera', `${e && e.name}`, null); }
  };
  document.addEventListener('visibilitychange', auRetour);
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  limiterVideo(pc);
  if (cancelled()) { pc.close(); sent.stop(); throw abortError(); }
  await setDoc(callRef, {
    callerUid: caller.uid,
    callerName: caller.name,
    state: 'ringing',
    offer: { type: offer.type, sdp: offer.sdp },
    answer: null,
    createdAt: serverTimestamp(),
    endedAt: null,
  });
  // Deux proches qui appellent au même instant passent tous deux la vérification d'avant la caméra (audit du 19/11) :
  // l'appel écrit le premier garde la tablette, l'autre s'efface et entend « déjà en communication » au lieu de sonner
  // dans le vide puis de lire « n'a pas répondu ». Même instant au serveur : le plus petit identifiant l'emporte.
  // 3 s au plus : un réseau lent (ou une lecture qui ne revient pas) ne doit jamais empêcher l'appel de sonner.
  const autrePremier = await Promise.race([
    premierAutreAppel(fid, callRef.id).catch(() => false),
    new Promise((r) => setTimeout(() => r(false), 3_000)),
  ]);
  if (autrePremier) {
    pc.close();
    sent.stop();
    updateDoc(callRef, { state: 'ended', endedAt: serverTimestamp() }).catch(() => {});
    const busy = new Error('La tablette est déjà en communication');
    busy.name = 'BusyError';
    throw busy;
  }
  ui.onState('ringing');

  let finished = false;
  let bilan = null;
  const stops = [];
  const finish = (reason, notify) => {
    if (finished) return;
    finished = true;
    clearTimeout(ringTimer);
    clearTimeout(bilan);
    document.removeEventListener('visibilitychange', auRetour);
    stops.forEach((stop) => stop());
    pc.close();
    sent.stop();
    if (notify) updateDoc(callRef, { state: notify, endedAt: serverTimestamp() }).catch(() => {});
    ui.onEnd(reason);
  };

  const ringTimer = setTimeout(() => finish('missed', 'missed'), RING_TIMEOUT_MS);

  let connecte = false;
  const siConnecte = () => {
    if (connecte || finished) return;
    connecte = true;
    ui.onState('connected');
    bilan = setTimeout(() => { if (!finished) verifierVideoEnvoyee(pc, sent, callRef.id); }, 4000);
  };

  // Les candidats de la tablette peuvent arriver avant sa réponse : on les garde jusque-là.
  let answered = false;
  const early = [];
  stops.push(onSnapshot(callRef, async (snap) => {
    const data = snap.data();
    if (!data) return;
    noterReseau(pc, data, ui);
    if (data.answer && !answered) {
      answered = true;
      clearTimeout(ringTimer);
      try {
        await pc.setRemoteDescription({ type: data.answer.type, sdp: data.answer.sdp });
      } catch (e) {
        finish('failed', 'ended');
        return;
      }
      early.splice(0).forEach((c) => pc.addIceCandidate(c).catch(() => {}));
      if (!connecte) ui.onState('accepted');
    }
    if (['ended', 'declined', 'missed'].includes(data.state)) finish(data.state, null);
  }));

  stops.push(onSnapshot(collection(callRef, 'calleeCandidates'), (snap) => {
    snap.docChanges().forEach((change) => {
      if (change.type !== 'added') return;
      if (pc.remoteDescription) pc.addIceCandidate(change.doc.data()).catch(() => {});
      else early.push(change.doc.data());
    });
  }));

  // « connected » une seule fois, dès qu'ICE OU la liaison entière le dit. Le connectionState de WebKit peut rester à
  // « connecting » pour toujours quand les vérifications ICE de la tablette arrivent avant sa réponse (avant notre
  // setRemoteDescription), ICE et DTLS pourtant connectés et l'image passant : l'écran restait sur « Connexion… » et
  // l'app Android n'était jamais prévenue de l'appel en cours (appel-android.test.js sous WebKit, 28/11).
  // iceConnectionState, lui, suit ICE directement.
  pc.oniceconnectionstatechange = () => {
    if (['connected', 'completed'].includes(pc.iceConnectionState)) siConnecte();
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') siConnecte();
    if (pc.connectionState === 'failed') {
      reportCallIncident('liaison-video', `ice=${pc.iceConnectionState}`, callRef.id);
      finish('failed', 'ended');
    }
  };

  // Annulé pendant l'écriture de l'appel, ou plus tard : on raccroche pour de bon.
  if (signal) {
    if (cancelled()) finish('ended', 'ended');
    else signal.addEventListener('abort', () => finish('ended', 'ended'), { once: true });
  }

  return { hangup: () => finish('ended', 'ended') };
}


// ---------- Mamie appelle la famille (audio seulement) ----------
// La tablette crée l'appel avec calleeUid = un proche, ou null pour toute la famille.
// Le premier qui répond l'emporte (transaction) et écrit son uid et son prénom dans answer.

const INCOMING_FRESH_MS = 60_000; // la tablette sonne 60 s

// En direct : les appels de la tablette qui sonnent pour moi. isTablet(uid) dit si l'appelant
// est une tablette de la famille (les appels vidéo des proches vers Mamie sont ignorés).
export function watchIncomingCalls(fid, uid, isTablet, onChange) {
  let calls = [];
  let last = '';
  const evaluate = () => {
    const now = heureServeur();
    const list = calls.filter((c) => c.callerUid !== uid && isTablet(c.callerUid)
      && (!c.calleeUid || c.calleeUid === uid)
      && c.createdAt && now - c.createdAt.toMillis() < INCOMING_FRESH_MS);
    const key = list.map((c) => c.id).join(',');
    if (key !== last) { last = key; onChange(list); }
  };
  const stop = onSnapshot(query(collection(db, 'families', fid, 'calls'), where('state', '==', 'ringing')), (snap) => {
    calls = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
    evaluate();
  }, () => { calls = []; evaluate(); });
  const timer = setInterval(evaluate, 5000);
  return () => { stop(); clearInterval(timer); };
}

/**
 * Répond à un appel de la tablette. ui.audio : élément <audio> ; ui.onState('connected') ;
 * ui.onEnd(reason) : 'ended' | 'failed'. Lève une erreur nommée EndedError si Mamie a raccroché avant, TakenError si un autre
 * proche a répondu avant. Renvoie { hangup() }.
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
    // 'missed' : la tablette a cessé de sonner d'elle-même (personne n'a répondu à temps, ou abonnement en pause).
    const fini = !!d && !d.answer && (d.state === 'ended' || d.state === 'missed');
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

  const [stream, ice] = await Promise.all([micro, iceServers()]);
  temps.microRelais = Math.round(performance.now() - t0);
  const pc = new RTCPeerConnection(ice);
  let videoTx = null;
  limiterALaConnexion(pc);
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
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
  let lostTimer = null;
  let bilan = null;
  let microNeuf = null; // micro rallumé au retour au premier plan
  // Retour au premier plan (iPhone) : le micro (et la caméra, si l'appel est passé en vidéo) coupés pendant
  // l'arrière-plan sont rallumés, comme pour un appel lancé par le proche. Avant, l'appel de Mamie restait muet.
  const auRetour = async () => {
    if (document.visibilityState !== 'visible' || finished) return;
    try {
      const envoiSon = pc.getSenders().find((x) => x.track && x.track.kind === 'audio');
      if (envoiSon && envoiSon.track.readyState === 'ended') {
        const neuf = await navigator.mediaDevices.getUserMedia(MEDIA_MICRO);
        if (finished) { arreter(neuf); return; }
        if (microNeuf) arreter(microNeuf);
        microNeuf = neuf;
        await envoiSon.replaceTrack(neuf.getAudioTracks()[0]);
      }
      if (cam && cam.cameraCoupee()) {
        const neuve = await navigator.mediaDevices.getUserMedia(MEDIA_CAMERA);
        if (finished) { arreter(neuve); return; }
        cam.nouvelleCamera(neuve);
        await renvoyerCameraBrute(pc, cam);
      }
    } catch (e) { reportCallIncident('retour-micro', `${e && e.name}`, callId); }
  };
  document.addEventListener('visibilitychange', auRetour);
  const finish = (reason, notify) => {
    if (finished) return;
    finished = true;
    clearTimeout(lostTimer);
    clearTimeout(bilan);
    document.removeEventListener('visibilitychange', auRetour);
    stops.forEach((stop) => stop());
    pc.close();
    stream.getTracks().forEach((t) => t.stop());
    if (microNeuf) arreter(microNeuf);
    ui.audio.srcObject = null;
    if (cam) cam.stop();
    if (notify) updateDoc(ref, { state: notify, endedAt: serverTimestamp() }).catch(() => {});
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
      if (!cur.exists() || cur.data().state !== 'ringing') throw taken(cur.exists() ? cur.data() : null);
      tx.update(ref, { state: 'accepted', answer: { type: answer.type, sdp: answer.sdp, uid: me.uid, name: me.name } });
    });
  } catch (e) {
    finished = true;
    document.removeEventListener('visibilitychange', auRetour);
    pc.close();
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
  accepted = true;
  temps.reponse = Math.round(performance.now() - t0);
  pending.forEach((c) => addDoc(collection(ref, 'calleeCandidates'), c).catch(() => {}));

  stops.push(onSnapshot(collection(ref, 'callerCandidates'), (snap) => {
    snap.docChanges().forEach((c) => {
      if (c.type === 'added') pc.addIceCandidate(c.doc.data()).catch(() => {});
    });
  }));
  stops.push(onSnapshot(ref, (snap) => {
    noterReseau(pc, snap.data(), ui);
    const state = snap.data() && snap.data().state;
    if (['ended', 'missed', 'declined'].includes(state)) finish('ended', null);
  }));
  pc.onconnectionstatechange = () => {
    clearTimeout(lostTimer);
    if (pc.connectionState === 'connected') {
      ui.onState('connected');
      temps.liaison = Math.round(performance.now() - t0);
      // Mise en relation lente : on note le détail de chaque étape et le chemin choisi.
      if (temps.liaison > 4000) {
        cheminChoisi(pc).then((chemin) => reportCallIncident('lent',
          `micro+relais=${temps.microRelais}ms reponse=${temps.reponse}ms liaison=${temps.liaison}ms chemin=${chemin}`, callId));
      }
    }
    if (pc.connectionState === 'disconnected') lostTimer = setTimeout(() => {
      reportCallIncident('audio-coupe', 'liaison perdue 8 s', callId);
      finish('failed', 'ended');
    }, 8000);
    if (pc.connectionState === 'failed') {
      reportCallIncident('liaison-audio', `ice=${pc.iceConnectionState}`, callId);
      finish('failed', 'ended');
    }
  };
  return {
    hangup: () => finish('ended', 'ended'),
    canVideo: () => !!videoTx,
    // Allume la caméra du téléphone et l'envoie à la tablette ; renvoie l'image envoyée.
    // cameraOuverte : la caméra déjà ouverte (demandée pendant le toucher), sinon elle est demandée ici.
    enableVideo: async (cameraOuverte = null) => {
      if (!videoTx || finished) { if (cameraOuverte) arreter(cameraOuverte); throw new Error('Vidéo indisponible'); }
      if (cam) { if (cameraOuverte) arreter(cameraOuverte); return cam.stream; }
      const camera = cameraOuverte || await navigator.mediaDevices.getUserMedia(MEDIA_CAMERA);
      cam = landscapeStream(camera);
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
export function declineIncoming(fid, callId) {
  return updateDoc(doc(db, 'families', fid, 'calls', callId), { state: 'declined', endedAt: serverTimestamp() }).catch(() => {});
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
      navigateur: navigator.userAgent.slice(0, 200),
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
