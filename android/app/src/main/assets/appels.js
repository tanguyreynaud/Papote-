// Appels vidéo sur la tablette : sonnerie, « Décrocher », appel en WebRTC.
// Chargé seulement si le navigateur de la tablette sait faire de la vidéo (Android 5 et plus, à jour).
// La tablette a ici sa propre identité Firebase (SDK web, en temps réel) ; le reste de l'écran
// passe par l'app Android (Sync.java).
import { initializeApp } from './vendor/firebase/firebase-app.js';
import { initializeAppCheck, CustomProvider } from './vendor/firebase/firebase-app-check.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
} from './vendor/firebase/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where,
  onSnapshot, serverTimestamp, runTransaction, disableNetwork, enableNetwork,
} from './vendor/firebase/firebase-firestore.js';

const app = initializeApp({
  apiKey: 'AIzaSyAvoivJR8p-u2VxUWzlyHzTgP20-5ZG_-E',
  authDomain: 'papote-famille.firebaseapp.com',
  projectId: 'papote-famille',
  storageBucket: 'papote-famille.firebasestorage.app',
  messagingSenderId: '807031084851',
  appId: '1:807031084851:web:b8048e2952cb1e893b1046',
});
// App Check : la tablette prouve qu'elle est une vraie tablette Papote (jeton fourni par l'app
// Android, PapoteAndroid.appCheckToken). Seulement si la tablette a reçu sa clé à l'installation ;
// sans clé, rien ne change. (Pas de « await » au premier niveau : les WebView d'avant 89 refusent tout le fichier.)
//
// Firebase renouvelle un jeton à « émission + moitié de sa durée + 5 min » (au plus tard 5 min avant sa fin),
// l'émission étant lue DANS le jeton (iat). Passé ce moment, lui rendre le même jeton le fait redemander
// aussitôt, sans aucune pause : l'app Android gardait le sien jusqu'à 5 min de la fin, donc de la 35e à la
// 55e minute de chaque heure la page tournait en boucle (≈ 4 000 demandes par seconde, 1,4 cœur sur T-003,
// profil du 19/11 ; rejoué avec le vrai firebase-app-check 12.19.0). Règle : ne JAMAIS rendre un jeton que
// Firebase redemanderait tout de suite. Un jeton plus assez frais : Android en cherche un neuf sur un fil à part
// (appCheckRenouveler, la page ne se fige pas) ; s'il n'y arrive pas, on refuse, et Firebase attend avant de
// redemander (30 s, puis de plus en plus, 16 min au plus) en gardant l'ancien tant qu'il est valable.
const APP_CHECK_MARGE_MS = 5 * 60_000;
const APP_CHECK_ATTENTE_MS = 45_000; // Android répond toujours avant (15 s de connexion + 20 s de lecture au pire)

// Heure d'émission (ms) écrite dans le jeton, comme la lit Firebase ; sans elle, « maintenant ».
function appCheckEmission(token, maintenant) {
  try {
    const milieu = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const iat = JSON.parse(atob(milieu)).iat;
    if (typeof iat === 'number' && iat > 0 && iat * 1000 < maintenant) return iat * 1000;
  } catch (e) { /* pas un jeton lisible : compté comme émis maintenant, comme le fait Firebase */ }
  return maintenant;
}
// Vrai si Firebase gardera ce jeton un moment (même calcul que lui) ; faux : il le redemanderait aussitôt.
function appCheckFrais(t, maintenant = Date.now()) {
  if (!t || !t.token || typeof t.expireTimeMillis !== 'number') return false;
  const emis = appCheckEmission(t.token, maintenant);
  const aRenouveler = Math.min(emis + (t.expireTimeMillis - emis) / 2 + APP_CHECK_MARGE_MS, t.expireTimeMillis - APP_CHECK_MARGE_MS);
  return maintenant < aRenouveler;
}
function appCheckLire() {
  try { return JSON.parse(window.PapoteAndroid.appCheckToken() || 'null'); } catch (e) { return null; }
}
// Demande à Android un jeton neuf ; se termine quand il prévient (Papote.onAppCheck → papoteAppCheckPret),
// réussi ou non. Une seule demande à la fois.
let appCheckDemande = null;
function appCheckRenouveler() {
  const a = window.PapoteAndroid;
  if (!a || !a.appCheckRenouveler) return Promise.resolve(); // app Android d'avant : pas de renouvellement à la demande
  if (!appCheckDemande) {
    appCheckDemande = new Promise((resolve) => {
      const garde = setTimeout(() => fin(), APP_CHECK_ATTENTE_MS);
      function fin() {
        clearTimeout(garde);
        if (window.papoteAppCheckPret === fin) window.papoteAppCheckPret = null;
        resolve();
      }
      window.papoteAppCheckPret = fin;
      try { a.appCheckRenouveler(); } catch (e) { fin(); }
    }).then(() => { appCheckDemande = null; });
  }
  return appCheckDemande;
}
window.papoteAppCheckFrais = appCheckFrais; // pour les essais
try {
  if (window.PapoteAndroid && window.PapoteAndroid.hasAppCheckKey && window.PapoteAndroid.hasAppCheckKey()) {
    initializeAppCheck(app, {
      provider: new CustomProvider({
        getToken: async () => {
          let t = appCheckLire();
          if (!appCheckFrais(t)) {
            await appCheckRenouveler();
            t = appCheckLire();
          }
          if (!appCheckFrais(t)) throw new Error('pas de jeton App Check frais');
          return { token: t.token, expireTimeMillis: t.expireTimeMillis };
        },
      }),
      isTokenAutoRefreshEnabled: true,
    });
  }
} catch (e) {
  console.warn('App Check', e);
}
const auth = getAuth(app);
// Base Firestore : « (default) » (États-Unis) puis « eu » (Europe) après la migration.
// C'est l'app Android qui décide (pont firestoreDatabase()), la page suit au chargement.
function firestoreDatabase() {
  try {
    const name = window.PapoteAndroid && window.PapoteAndroid.firestoreDatabase
      ? String(window.PapoteAndroid.firestoreDatabase() || '').trim() : '';
    return name || '(default)';
  } catch (e) {
    return '(default)';
  }
}
const DATABASE = firestoreDatabase();
const db = DATABASE === '(default)' ? getFirestore(app) : getFirestore(app, DATABASE);

// Sans relais TURN, la vidéo ne passe pas entre deux réseaux différents (4G, box…).
// Le relais est décrit dans Firestore (config/turn), pas dans le code, qui est public :
//   { url: 'https://…' }  service qui renvoie la liste des relais (identifiants à jour, voir turn-worker/)
//   ou { urls: 'turn:… turn:…', username, credential }                       identifiants fixes
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

// Relais gardé 30 minutes (identifiants valables 4 heures) : un appel part sans attendre.
let iceCache = null;
async function iceServers() {
  if (iceCache && Date.now() - iceCache.at < 30 * 60_000) return iceCache.value;
  const value = await loadIceServers();
  if (value.iceServers.length > STUN.length) iceCache = { at: Date.now(), value };
  return value;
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
      // Le jeton est demandé AVANT le compte à rebours, et 8 s au lieu de 5 : en 4G, le jeton plus la
      // première connexion au service dépassaient 5 s et l'appel partait sur le relais de secours
      // (T-003, 13/11, carte SIM seule).
      // Le service des identifiants (Cloudflare) n'en donne qu'aux apps connectées.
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
// Relevé des appels qui échouent (fonction serveur incidentAppel), pour repérer les pannes.
let incidentFn = null;
function reportCallIncident(raison, detail = '', cid = null) {
  (async () => {
    if (!incidentFn) {
      const { getFunctions, httpsCallable } = await import('./vendor/firebase/firebase-functions.js');
      incidentFn = httpsCallable(getFunctions(app, 'europe-west1'), 'incidentAppel');
    }
    await incidentFn({
      cote: 'tablette',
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

// ---------- Liaison perdue en cours d'appel : on la refait sans raccrocher ----------
// Le proche sort de chez lui (Wi-Fi → 4G), passe dans un tunnel, son iPhone met l'appli derrière quelques secondes,
// ou la box de Mamie décroche et la carte SIM prend le relais : la liaison tombe, mais l'appel n'est pas fini. Celui
// qui a fait l'offre de départ (l'appelant) en refait une (« ICE restart ») avec les réseaux du moment ; l'autre y
// répond. Ces messages passent par les sous-collections des candidats (callerCandidates / calleeCandidates), sous la
// forme { papote: 'offre' | 'reponse' | 'demande', n, sdp } : les règles les acceptent déjà, et une appli d'avant les
// ignore (addIceCandidate les refuse, sans effet) : l'appel finit alors comme avant, au bout de REPRISE_MAX_MS.
// Même mécanique dans l'app famille (web/js/appel.js) : les deux doivent rester d'accord.
const REPRISE_MAX_MS = 30_000;    // liaison perdue : on réessaie pendant 30 s, puis on raccroche
const REPRISE_DEPART_MS = 12_000; // liaison jamais établie puis en échec : un dernier essai, moins long
const REPRISE_GRACE_MS = 2_500;   // une coupure plus courte revient presque toujours seule : rien à l'écran
const REPRISE_ESSAI_MS = 8_000;   // un essai resté sans effet est refait (le réseau revient peut-être juste après)
const DEPART_MAX_MS = 25_000;     // réponse donnée ou reçue mais toujours pas de liaison : comptée comme perdue

// options :
//   offrant            true pour celui qui a fait l'offre de départ (c'est lui qui refait la liaison)
//   envoyer(message)   écrit un message dans MA sous-collection de candidats (jamais attendu : hors ligne, il part au retour)
//   ajuster(sdp)       dernière retouche de ce que j'envoie (plafond de débit sur la carte SIM)
//   surPerte()         liaison perdue depuis plus de REPRISE_GRACE_MS (« Reconnexion… »)
//   surRetour(ms)      liaison revenue
//   surAbandon(ms)     rien à faire : on raccroche
// Renvoie { recevoir(donnees), rajouter(), reponseRecue(), bilan(), arreter() } ; recevoir prend chaque document de la
// sous-collection de l'AUTRE (candidat ou message).
function suivreLiaison(pc, options) {
  const offrant = !!options.offrant;
  const envoyer = options.envoyer;
  const ajuster = options.ajuster || ((sdp) => sdp);
  const surPerte = options.surPerte || (() => {});
  const surRetour = options.surRetour || (() => {});
  const surAbandon = options.surAbandon || (() => {});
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
  const relaisDuMoment = async () => {
    // Relais du moment : ses identifiants d'il y a plusieurs heures ne vaudraient plus rien (appel très long).
    try { pc.setConfiguration(Object.assign({}, pc.getConfiguration(), await iceServersReprise())); } catch (e) { /* comme avant */ }
  };

  // Refaire la liaison (offrant), ou le demander à l'autre. Pas deux fois en moins de 1,5 s, sauf si c'est voulu.
  const essayer = (voulu) => {
    if (fermee()) return;
    if (!voulu && Date.now() - dernierEssai < 1500) return;
    dernierEssai = Date.now();
    compte.essais += 1;
    if (!offrant) { envoyer({ papote: 'demande', n: Date.now() }); return; }
    file = file.then(async () => {
      if (fermee()) return;
      await relaisDuMoment();
      if (fermee()) return;
      const offre = await pc.createOffer({ iceRestart: true });
      if (fermee()) return;
      await pc.setLocalDescription(offre);
      n += 1;
      envoyer({ papote: 'offre', n, sdp: ajuster(offre.sdp) });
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

  // Le réseau de la tablette revient ou change (box ↔ carte SIM) : on n'attend pas que le navigateur s'aperçoive
  // que l'ancien chemin est mort, la liaison est refaite (ou demandée) tout de suite.
  const enLigne = () => { if (!fermee() && dejaReliee) essayer(false); };
  window.addEventListener('online', enLigne);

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
          await relaisDuMoment();
          if (fermee()) return;
          await pc.setRemoteDescription({ type: 'offer', sdp: sonRecu(donnees.sdp) });
          const reponse = await pc.createAnswer();
          await pc.setLocalDescription(reponse);
          envoyer({ papote: 'reponse', n, sdp: ajuster(reponse.sdp) });
          rajouter();
        } else if (donnees.papote === 'reponse' && offrant && donnees.n === n && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription({ type: 'answer', sdp: sonRecu(donnees.sdp) });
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
    bilan: () => Object.assign({}, compte),
    arreter: () => {
      arrete = true;
      oublier();
      clearTimeout(depart);
      pc.removeEventListener('iceconnectionstatechange', etat);
      window.removeEventListener('online', enLigne);
    },
  };
}
const bilanReprise = (liaison, fin, id) => {
  const r = liaison ? liaison.bilan() : null;
  if (r && r.pertes) reportCallIncident('reprise', `pertes=${r.pertes} reprises=${r.reprises} essais=${r.essais} plus-longue=${r.plusLongue}ms fin=${fin}`, id);
};

// ---------- Bilan de conso de chaque appel (Tanguy, 14/12) ----------
// L'appel d'Enzo du 11/12 (33 min, carte SIM) a coûté ≈ 4,8 Mo la minute au lieu des ≈ 3,8 du banc d'essai, et rien ne
// permettait de savoir pourquoi : le serveur efface tout le détail technique en fin d'appel. Désormais, à la fin de
// chaque appel relié, une ligne dans le journal de la tablette (celui que l'admin affiche) :
//   « Conso appel : 32,6 min sur la SIM, 155,2 Mo (4,76 Mo/min) ; reçu image 3,10, son 0,28 ; envoyé image 0,95,
//     son 0,27 Mo/min ; chemin relay/udp-srflx »
// Relevé toutes les 20 s (getStats est asynchrone et la liaison est fermée tout de suite au raccrocher : on garde le
// dernier relevé, au plus 20 s de moins). Octets de la liaison (en-têtes IP/UDP en plus, ≈ 5 %, que compte Android).
const CONSO_TOUR_MS = 20_000;
function suivreConso(pc) {
  let premier = null;
  let dernier = null;
  let chemin = '';
  const lire = async () => {
    try {
      const stats = await pc.getStats();
      const m = { t: performance.now(), paire: 0, recuImage: 0, recuSon: 0, envoiImage: 0, envoiSon: 0 };
      let pair = null;
      stats.forEach((r) => {
        if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r;
        if (r.type === 'inbound-rtp' && typeof r.bytesReceived === 'number') {
          if (r.kind === 'video') m.recuImage += r.bytesReceived; else if (r.kind === 'audio') m.recuSon += r.bytesReceived;
        }
        if (r.type === 'outbound-rtp' && typeof r.bytesSent === 'number') {
          if (r.kind === 'video') m.envoiImage += r.bytesSent; else if (r.kind === 'audio') m.envoiSon += r.bytesSent;
        }
      });
      if (!pair) return;
      m.paire = (pair.bytesSent || 0) + (pair.bytesReceived || 0);
      const local = stats.get(pair.localCandidateId) || {};
      const distant = stats.get(pair.remoteCandidateId) || {};
      chemin = `${local.candidateType || '?'}/${local.protocol || '?'}-${distant.candidateType || '?'}`;
      if (!premier) premier = m; // relevé de départ, pris dès la liaison faite : on compte à partir de lui
      dernier = m;
    } catch (e) { /* liaison fermée : on garde le dernier relevé */ }
  };
  lire();
  const t = setInterval(lire, CONSO_TOUR_MS);
  return {
    arreter: () => clearInterval(t),
    ligne: (reseau) => {
      if (!premier || !dernier || dernier === premier) return '';
      const min = (dernier.t - premier.t) / 60_000;
      if (min < 0.2) return '';
      const d = (k) => Math.max(0, dernier[k] - premier[k]);
      const parMin = (k) => (d(k) / 1e6 / min).toFixed(2).replace('.', ',');
      return `Conso appel : ${min.toFixed(1).replace('.', ',')} min ${reseau === 'wifi' ? 'en Wi-Fi' : 'sur la SIM'}, `
        + `${(d('paire') / 1e6).toFixed(1).replace('.', ',')} Mo (${parMin('paire')} Mo/min) ; `
        + `reçu image ${parMin('recuImage')}, son ${parMin('recuSon')} ; `
        + `envoyé image ${parMin('envoiImage')}, son ${parMin('envoiSon')} Mo/min ; chemin ${chemin}`;
    },
  };
}
const bilanConso = (conso, reseau) => {
  if (!conso) return;
  conso.arreter();
  const ligne = conso.ligne(reseau);
  if (ligne) journalVisage(ligne);
};

const FRESH_MS = 60_000; // un appel plus ancien n'est plus considéré comme en train de sonner
const FID_KEY = 'papote.appels.fid';

const $ = (id) => document.getElementById(id);
const android = () => window.PapoteAndroid;

// Horloge de la tablette fausse (réglée à la main, heure auto coupée) : l'heure d'un appel est celle du serveur,
// « sonne-t-il encore ? » la comparait à l'heure de la tablette. Avec plus d'une minute d'avance, aucun appel ne
// sonnait chez Mamie (revue du 03/12, même défaut corrigé dans l'appli des proches). L'écart vient d'Android
// (Horloge.java : en-tête « Date » des réponses déjà reçues, aucune requête de plus), relu au plus une fois par
// minute ; sous 10 s, ou tant qu'aucun serveur n'a répondu, l'heure de la tablette sert telle quelle.
let ecartHorloge = 0;
let ecartHorlogeLu = -Infinity;
function heureServeur() {
  const mur = Date.now();
  if (Math.abs(mur - ecartHorlogeLu) >= 60_000) {
    ecartHorlogeLu = mur;
    try {
      const e = android() && android().ecartHeure ? android().ecartHeure() : '';
      if (e !== '' && e !== null && e !== undefined && isFinite(+e)) ecartHorloge = Math.abs(+e) > 10_000 ? +e : 0;
    } catch (err) { /* pont absent : heure de la tablette */ }
  }
  return mur + ecartHorloge;
}

let fid = null;
let ringing = null;  // { id, data }
let active = null;   // { id, pc, stream, stops }
// Appel décroché, pas encore dans « active » : la caméra s'ouvre et le relais se demande (jusqu'à 8 s en 4G). Sans lui,
// un deuxième appel arrivé à ce moment-là sonnait par-dessus « Connexion… » (relecture du 30/12).
let enReponse = null; // id
let enReponseAvec = null; // uid de l’appelant qu’on est en train de décrocher
let finEcran = null;  // minuterie qui ferme l'écran d'un appel fini


function user() {
  return new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, (u) => { stop(); resolve(u); });
  });
}

// Compte de la tablette pour les appels : une adresse et un mot de passe créés une fois par
// l'app Android (pont callsAccount()). Plus de compte anonyme : la tablette se connecte avec
// ce compte (créé côté Firebase au premier démarrage), puis s'inscrit avec son code de tablette.
function callsAccount() {
  try {
    const account = JSON.parse(android().callsAccount());
    return account && account.email && account.password ? account : null;
  } catch (e) {
    return null;
  }
}

async function signIn() {
  const current = await user();
  const account = android() && android().callsAccount ? callsAccount() : null;
  if (!account) return null;
  if (current && !current.isAnonymous && current.email === account.email) return current;
  try {
    return (await signInWithEmailAndPassword(auth, account.email, account.password)).user;
  } catch (e) {
    if (e.code !== 'auth/invalid-credential' && e.code !== 'auth/user-not-found') throw e;
    // Premier démarrage : le compte n'existe pas encore.
    return (await createUserWithEmailAndPassword(auth, account.email, account.password)).user;
  }
}

// Jumelage (nouvelle tablette) : la tablette affiche un code, un responsable la réclame,
// puis elle confirme à l'écran. On attend en direct que pairings/{code} passe à « confirmed ».
// Renvoie le document de jumelage confirmé, ou null s'il est refusé ou expiré.
function waitPairing(pairing) {
  return new Promise((resolve) => {
    let stop = () => {};
    // La tablette a changé de code (renouvelé, recommencé) : on abandonne celui-ci, start() reprend avec
    // le nouveau. Sinon le compte des appels attendait un ancien code et ne rejoignait jamais la famille
    // (pas d'appels, ni d'essai du son à l'installation : Tab 60 Pro, 23/10).
    const watch = setInterval(() => {
      const now = android() && android().getPairing ? (android().getPairing() || '') : '';
      if (now !== pairing) done(null);
    }, 10_000);
    const done = (value) => { clearInterval(watch); stop(); resolve(value); };
    stop = onSnapshot(doc(db, 'pairings', pairing), (snap) => {
      const data = snap.data();
      if (!data) { done(null); return; }
      if (data.status === 'confirmed' && data.fid) { done(data); return; }
      // reserved : le proche règle la tablette sur son téléphone (parcours du 21/10), on attend.
      if (!['waiting', 'claimed', 'reserved'].includes(data.status)) done(null);
    }, (err) => {
      console.warn('Appels : jumelage illisible', err && err.code);
      done(null);
    });
  });
}

// La famille vient toujours du jumelage, jamais d'une famille d'avant gardée en mémoire :
// une tablette rejumelée chez un autre client ne doit pas rester dans l'ancienne famille.
async function joinByPairing(u, pairing) {
  const data = await waitPairing(pairing);
  if (!data) return null;
  const memberRef = doc(db, 'families', data.fid, 'members', u.uid);
  let member = null;
  try { member = await getDoc(memberRef); } catch (e) { /* pas encore membre */ }
  if (!member || !member.exists()) {
    // Règles : dans l'heure qui suit l'expiration du code, ou plus tard si la fiche de la tablette porte
    // ce même jumelage (compte des appels en retard, 26/10).
    await setDoc(memberRef, {
      name: (data.name || 'Tablette').slice(0, 40), role: 'tablette', pairing, joinedAt: serverTimestamp(), canCall: true,
    });
  }
  try { localStorage.setItem(FID_KEY, data.fid); } catch (e) { /* pas de stockage */ }
  return data.fid;
}

async function joinFamily() {
  const u = await signIn();
  if (!u) return null;
  let saved = null;
  try { saved = localStorage.getItem(FID_KEY); } catch (e) { /* pas de stockage */ }
  const code = ((android() && android().getCode()) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Un jumelage en cours ou fait passe avant un ancien code resté en mémoire.
  const pairing = android() && android().getPairing ? (android().getPairing() || '') : '';
  if (pairing) return joinByPairing(u, pairing);
  if (!saved && !code) return null;

  // Le code saisi à l'installation est un code de tablette (invites/{code}, kind 'tablette') :
  // le code famille ne permet plus d'y inscrire une tablette.
  let invite = null;
  const readInvite = async () => {
    if (!invite && code) invite = await getDoc(doc(db, 'invites', code));
    return invite && invite.exists() ? invite.data() : null;
  };
  let target = saved;
  if (!target) {
    const data = await readInvite();
    if (!data) return null;
    target = data.fid;
  }
  const memberRef = doc(db, 'families', target, 'members', u.uid);
  let member = null;
  try { member = await getDoc(memberRef); } catch (e) { /* pas encore membre */ }
  if (member && member.exists()) {
    if (!member.data().canCall) await updateDoc(memberRef, { canCall: true });
  } else {
    const data = await readInvite();
    if (!data || data.fid !== target || data.kind !== 'tablette') {
      console.warn('Appels : code de tablette absent ou invalide, inscription impossible');
      return null;
    }
    await setDoc(memberRef, {
      name: 'Tablette', role: 'tablette', code, joinedAt: serverTimestamp(), canCall: true,
    });
  }
  try { localStorage.setItem(FID_KEY, target); } catch (e) { /* pas de stockage */ }
  return target;
}

// ---------- Sonnerie ----------

const CAMERA = {
  // 4:3 comme le capteur (1600x1200) : sur la tablette UNISOC, le 16:9 est découpé sur un bord
  // et rate la personne assise en face.
  // 640x480 suffit pour voir Mamie sur un téléphone et ménage la carte SIM (avec capVideo).
  video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, aspectRatio: { ideal: 4 / 3 }, frameRate: { ideal: 20, max: 24 } },
  audio: { echoCancellation: true, noiseSuppression: true },
};

// Débit de la vidéo envoyée par la tablette, réglé après la négociation (capVideo).
// Sur la carte SIM (pas de Wi-Fi), mode « économie », réparti selon l'écran (Tanguy, 28/10) : la
// famille regarde Mamie sur un petit téléphone, Mamie regarde la famille sur la grande tablette.
// Mamie est filmée en 400x300, 12 i/s, 160 kbit/s (120 avant le 18/12, Tanguy : jamais plus bas) (elle bouge peu : on garde la netteté, quitte à
// perdre des images) ; la vidéo du proche est demandée à 350 kbit/s (500 jusqu'au 07/12 : 4,4 Mo la minute mesurés
// sur T-003, ≈ 3,5 maintenant). Décision de Tanguy du 29/10 : pleine
// qualité par défaut, puis les paliers du garde-fou prennent le relais (ci-dessous).
// Sur Wi-Fi : 640x480, 20 i/s, 700 kbit/s (au-delà, rien de plus en 480p), réception sans plafond.
const VIDEO_MAX_BITRATE = 700_000;
const SIM_SEND_BITRATE = 160_000;
// 07/12 (fil « Réduire la conso SIM ») : 500 → 350. Mesuré en rejouant l'appel dans deux vrais Chromium avec une
// vraie visio filmée à la main (outils/mesure-reseau) : image presque identique, ≈ 3,5 Mo la minute au lieu de 4,4.
// À 250, le visage devient flou : ne pas descendre plus bas en pleine qualité.
// Puis (Tanguy, 07/12) : 400 tant que le forfait du mois est sous 50 % (≈ 3,8 Mo la minute), 350 de 50 à 65 %.
// Puis (Tanguy, 15/12, objectif 3 h 30 d'appel sur 1 Go) : 300 du début à 65 % (« très bonne qualité quand l'image ne
// bouge pas » ; pas 250, flou). ≈ 3,2 Mo la minute au banc au lieu de 3,8.
const SIM_RECEIVE_KBPS = 325;
const SIM_RECEIVE_DEBUT_KBPS = 325;
const SIM_DEBUT_POURCENT = 50;
// Garde-fou du forfait (Forfait.java, pont simBudget), jamais sur le Wi-Fi :
//   palier 1 (65 %) « eco »   : Mamie à 100 kbit/s, le proche demandé à 300 : 2,8 Mo la minute (mesuré
//                               29/10 sur T-003, 2 min 08 = 5,9 Mo, qualité jugée suffisante par Tanguy) ;
//   palier 2 (70 %) « mini »  : Mamie en 320x240 à 60 kbit/s, le proche à 150 : ≈ 1,6 Mo la minute ;
//   palier 3 (80 %) « audio » : appels sans image, le son seul (≈ 0,5 Mo la minute).
const ECO_SEND_BITRATE = 100_000;
const ECO_RECEIVE_KBPS = 300;
const MINI_SEND_BITRATE = 60_000;
const MINI_RECEIVE_KBPS = 150;
// Essai de qualité sur SIM, réglé par l'admin pour une famille (families/{fid}.forfaitSim.visio =
// { reception, envoi } en kbit/s, outils/admin/visio-sim.bat) : remplace 325 / 160 en régime « sim »
// seulement (ni sur le Wi-Fi, ni aux paliers du garde-fou). Absent ou 0 : réglage normal.
function visioSim() {
  try {
    const a = android();
    const b = a && a.simBudget ? JSON.parse(a.simBudget()) : {};
    const v = b.visio;
    const debut = b.plafondMo > 0 && b.consoMo >= 0 && b.consoMo * 100 < b.plafondMo * SIM_DEBUT_POURCENT;
    return { reception: (v && v.reception) || (debut ? SIM_RECEIVE_DEBUT_KBPS : SIM_RECEIVE_KBPS),
      envoi: ((v && v.envoi) || SIM_SEND_BITRATE / 1000) * 1000 };
  } catch (e) {
    return { reception: SIM_RECEIVE_KBPS, envoi: SIM_SEND_BITRATE };
  }
}
function onSimData() {
  try {
    const s = JSON.parse(android().wifiStatus());
    // Le réseau réellement utilisé : wifi branché sans internet + SIM qui prend le relais = forfait.
    if (s.via) return s.via === 'mobile';
    return !s.wifi && !!s.mobile; // ancienne app Android sans « via »
  } catch (e) {
    return false;
  }
}
// 'wifi' : rien ne compte ; 'sim' : pleine qualité sur SIM ; 'eco' : forfait à 65 % ; 'mini' : 70 % ;
// 'audio' : 80 % (Tanguy, 04/12 ; avant 70, 88 et 95 %). Écrit tel quel dans answer.regime / offre.regime pour l'app famille (appel.js).
function regime() {
  if (!onSimData()) return 'wifi';
  let niveau = 0;
  try {
    const a = android();
    if (a && a.simBudget) niveau = JSON.parse(a.simBudget()).niveau || 0;
  } catch (e) { /* ancienne app Android : pas de garde-fou */ }
  return niveau >= 3 ? 'audio' : niveau >= 2 ? 'mini' : niveau >= 1 ? 'eco' : 'sim';
}
// Appel sans image (forfait presque épuisé) : les voies vidéo sont fermées dans les deux sens.
function sansImage(pc) {
  if (regime() !== 'audio') return false;
  pc.getTransceivers().forEach((t) => {
    if (t.receiver && t.receiver.track && t.receiver.track.kind === 'video') t.direction = 'inactive';
  });
  return true;
}
// Son sur la carte SIM (Tanguy, 14/12) : SEULEMENT la voix de Mamie vers le proche, à 24 kbit/s au plus (au lieu
// d'environ 32 par défaut), avec ses silences allégés (usedtx : quand elle ne parle pas, un petit paquet toutes les
// 400 ms au lieu de 50 par seconde). La voix du proche, celle que Mamie entend, reste en pleine qualité (Tanguy :
// « pour Mamie il faut que ce soit le mieux possible ») : rien n'est demandé au téléphone. Jamais sur le Wi-Fi.
const SIM_SON_KBPS = 24;
function limiterSon(sdp) {
  const lines = sdp.split('\r\n');
  const ligneOpus = lines.findIndex((l) => /^a=rtpmap:\d+ opus\/48000/i.test(l));
  if (ligneOpus < 0) return sdp;
  const pt = /^a=rtpmap:(\d+)/.exec(lines[ligneOpus])[1];
  const i = lines.findIndex((l) => l.startsWith(`a=fmtp:${pt} `));
  const ajout = [];
  if (i >= 0 && /maxaveragebitrate=/i.test(lines[i])) return sdp; // déjà réglé
  ajout.push(`maxaveragebitrate=${SIM_SON_KBPS * 1000}`);
  if (i < 0 || !/usedtx=/i.test(lines[i])) ajout.push('usedtx=1');
  if (i >= 0) lines[i] += `;${ajout.join(';')}`;
  else lines.splice(ligneOpus + 1, 0, `a=fmtp:${pt} ${ajout.join(';')}`);
  return lines.join('\r\n');
}
// Appliqué à ce que le téléphone a écrit, avant de le donner à la tablette : c'est ce que lit son encodeur à elle
// (24 kbit/s, silences allégés pour la voix de Mamie). Ce que la tablette envoie au téléphone n'est pas touché.
function sonRecu(sdp) {
  if (!sdp || regime() === 'wifi') return sdp;
  try { return limiterSon(sdp); } catch (e) { return sdp; }
}
// Débit vidéo que la tablette accepte de recevoir (b=AS, respecté par le téléphone du proche). Le son du proche : libre.
function limitReceive(sdp) {
  const r = regime();
  if (r === 'wifi') return sdp;
  return limiterImage(sdp, r);
}
function limiterImage(sdp, r) {
  const kbps = r === 'sim' ? visioSim().reception : r === 'eco' ? ECO_RECEIVE_KBPS : MINI_RECEIVE_KBPS;
  // Ligne « b=AS » juste après la ligne « c= » de la section vidéo.
  const lines = sdp.split('\r\n');
  let inVideo = false;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('m=')) inVideo = lines[i].startsWith('m=video');
    else if (inVideo && lines[i].startsWith('b=AS:')) return sdp; // déjà limité
    else if (inVideo && lines[i].startsWith('c=')) {
      lines.splice(i + 1, 0, `b=AS:${kbps}`);
      return lines.join('\r\n');
    }
  }
  return sdp;
}
// VP8 en premier pour la vidéo. Un iPhone propose le H264 en premier, que cette tablette (puce UNISOC) décode
// par sa puce vidéo : image noire ou très en retard, et le son retardé pour rester calé sur l'image (essai du
// 02/12, frère de Tanguy sur iPhone). Un téléphone Android propose déjà le VP8 en premier : rien ne change.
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
  } catch (e) { /* WebView sans choix du codec : comme avant */ }
}

const PREFERENCE_IMAGE = 'maintain-framerate';
// Le son passe avant l'image quand le réseau ne suffit plus aux deux.
function prioriteSon(pc) {
  try {
    pc.getSenders().forEach((s) => {
      if (!s.track || s.track.kind !== 'audio' || !s.getParameters) return;
      const p = s.getParameters();
      if (!p.encodings || !p.encodings.length || p.encodings[0].priority === 'high') return;
      p.encodings[0].priority = 'high';
      p.encodings[0].networkPriority = 'high';
      s.setParameters(p).catch(() => {});
    });
  } catch (e) { /* moteur trop ancien : le son reste comme avant */ }
}
function capVideo(pc) {
  prioriteSon(pc);
  try {
    const r = regime();
    const sim = r !== 'wifi';
    const eco = r === 'eco';
    const mini = r === 'mini' || r === 'audio';
    const envoiSim = r === 'sim' ? visioSim().envoi : 0;
    pc.getSenders().forEach((s) => {
      if (s.track && s.track.kind === 'audio' && s.getParameters) {
        // Voix de Mamie sur la SIM : 24 kbit/s au plus (limiterSon) ; sur le Wi-Fi, le réglage par défaut.
        const p = s.getParameters();
        if (!p.encodings || !p.encodings.length) p.encodings = [{}];
        if (sim) p.encodings[0].maxBitrate = SIM_SON_KBPS * 1000;
        else delete p.encodings[0].maxBitrate;
        s.setParameters(p).catch(() => {});
        return;
      }
      if (!s.track || s.track.kind !== 'video' || !s.getParameters) return;
      const p = s.getParameters();
      if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = mini ? MINI_SEND_BITRATE : eco ? ECO_SEND_BITRATE : sim ? envoiSim : VIDEO_MAX_BITRATE;
      p.encodings[0].maxFramerate = mini ? 8 : sim ? 12 : 20;
      // Palier « sans image » franchi pendant l'appel (suivreRegime) : la tablette n'envoie plus d'image.
      p.encodings[0].active = r !== 'audio';
      // Réseau qui faiblit : l'image perd de la netteté plutôt que de se figer, comme les grandes applis d'appel
      // (essai de Tanguy du 09/12 : « un peu de flou et des micro freeze » ; jusque-là c'était l'inverse, la netteté
      // gardée et des images perdues, d'où les arrêts sur image chez le proche).
      p.degradationPreference = PREFERENCE_IMAGE;
      try { s.track.contentHint = 'motion'; } catch (e) { /* ancien navigateur */ }
      if (mini) p.encodings[0].scaleResolutionDownBy = 2; // 640x480 -> 320x240
      else if (sim) p.encodings[0].scaleResolutionDownBy = 1.6; // 640x480 -> environ 400x300 (petit écran en face)
      s.setParameters(p).catch(() => {});
    });
  } catch (e) { /* navigateur trop ancien : pas de plafond */ }
}

// Appelant disparu pendant la sonnerie (téléphone éteint, plus de réseau) : son appel reste « ringing »
// et rien ne viendrait arrêter la sonnerie. Elle s'arrête une minute après le début de l'appel.
const RING_MAX_MS = FRESH_MS;

function showRing(id, data) {
  const created = data.createdAt && data.createdAt.toMillis ? data.createdAt.toMillis() : heureServeur();
  const timer = setTimeout(() => {
    if (!ringing || ringing.id !== id) return;
    hideRing();
    refuseCall(id);
    noteEssai(data);
  }, Math.max(5_000, RING_MAX_MS - (heureServeur() - created)));
  // « Refuser » mis par la famille (31/12) : le bouton est là et la caméra ne décroche pas. Un visage vu 1,2 s suffit à
  // décrocher : elle n'aurait pas le temps de toucher « Refuser ». Fixé pour toute la sonnerie.
  let refus = false;
  try { refus = !!(window.Papote && window.Papote.refusPossible && window.Papote.refusPossible()); } catch (e) { /* sans le bouton */ }
  ringing = { id, data, timer, stop: null, depuis: Date.now() };
  $('ring-refuse').hidden = !refus;
  $('call-ring').classList.toggle('avec-refus', refus);
  // « Je sonne » (ap23, 18/12) : le proche n'affiche « Ça sonne… » (et sa tonalité) qu'à ce moment-là. Sans réseau,
  // cette écriture ne part pas : le proche voit « La tablette ne répond pas » au lieu d'un faux « Ça sonne… ».
  updateDoc(doc(db, 'families', fid, 'calls', id), { sonneA: serverTimestamp() }).catch(() => {});
  // Réveil par le serveur : pas d'écoute des appels en permanence, mais le temps de la sonnerie on
  // suit cet appel-là, pour s'arrêter si l'appelant raccroche avant la réponse.
  if (modePush) {
    ringing.stop = onSnapshot(doc(db, 'families', fid, 'calls', id), (snap) => {
      const d = snap.data();
      // Réseau perdu un instant : le SDK dit « ce document n'existe pas » sans avoir joint le serveur. Ça continue de sonner.
      if (!d && horsLigne(snap)) return;
      if (ringing && ringing.id === id && (!d || d.state !== 'ringing')) { hideRing(); noteEssai(data); }
    }, () => {});
  }
  fermerVerif('appel'); // « Vérifier la caméra » ouvert : l'appel passe devant, la caméra est pour la sonnerie
  if (window.Papote && window.Papote.closeOverlayForCall) window.Papote.closeOverlayForCall();
  $('ring-name').textContent = data.callerName;
  $('call-ring').hidden = false;
  if (android()) android().ring(true);
  stopPresence(); // la caméra passe à la sonnerie
  showCallerFace(id, data.callerUid);
  if (!refus) watchFace();
}

// Photo de profil de l'appelant (rond JPEG), à côté de son prénom ; sans photo, le prénom seul.
async function showCallerFace(callId, uid) {
  ['ring-caller', 'call-wait-face'].forEach((el) => { $(el).hidden = true; $(el).removeAttribute('src'); });
  if (!uid) return;
  let face = null;
  try {
    const snap = await getDoc(doc(db, 'families', fid, 'members', uid));
    face = snap.exists() ? snap.data().face : null;
  } catch (e) { /* pas de photo */ }
  if (!face || typeof face !== 'string' || !face.startsWith('data:image/')) return;
  if (!(ringing && ringing.id === callId) && !(active && active.id === callId)) return;
  ['ring-caller', 'call-wait-face'].forEach((el) => { $(el).src = face; $(el).hidden = false; });
}

// Sonnerie finie sans réponse (personne n'a décroché, ou l'appelant a raccroché) : carte « Julie a essayé de
// vous appeler » sur l'accueil (A49, tablette.js) ; Mamie décroche : celle de l'appelant s'en va.
function noteEssai(data) {
  try { if (data && window.Papote && window.Papote.essaiAppel) window.Papote.essaiAppel(data.callerUid || null, data.callerName || ''); } catch (e) { /* rien */ }
}
// Deuxième proche écarté pendant que Mamie est déjà en appel : la même carte, sans toucher à l'appel ni au SOS en cours.
// Rien si c'est la personne avec qui elle parle (ou qui sonne) déjà.
function noteEcarte(d, avec) {
  try {
    const data = d.data();
    if (avec && data.callerUid === avec) return;
    if (window.Papote && window.Papote.appelEcarte) window.Papote.appelEcarte(data.callerUid || null, data.callerName || '');
  } catch (e) { /* rien */ }
}
function noteAbouti(data) {
  try { if (data && window.Papote && window.Papote.appelAbouti) window.Papote.appelAbouti(data.callerUid || null, data.callerName || ''); } catch (e) { /* rien */ }
}

// `keepStream` : la caméra déjà ouverte sert pour l'appel qu'on vient de décrocher.
function hideRing(keepStream) {
  if (ringing) clearTimeout(ringing.timer);
  if (ringing && ringing.stop) ringing.stop();
  ringing = null;
  $('call-ring').hidden = true;
  if (android()) android().ring(false);
  return stopFaceWatch(keepStream);
}

// ---------- Décrocher en regardant l'écran ----------
// Pendant la sonnerie, la caméra s'allume et Mamie se voit dans le rond.
// Dès qu'un visage reste bien en face un petit moment, l'appel est décroché.
// L'image est analysée sur la tablette, rien n'est envoyé. Si la détection
// ne se charge pas, le bouton « Décrocher » reste là.

// La détection (MediaPipe tasks-vision 1.1.0, modèle blaze_face_short_range) est rangée DANS la tablette
// (assets/visage/, 13 Mo) depuis le 09/12. Avant, elle se téléchargeait d'internet (13 Mo) à chaque fois que le
// navigateur de la tablette avait vidé sa réserve : tant que ce n'était pas fini, personne n'était vu (essai réel de
// Tanguy du 09/12 : « pas de détection de visage »), et le téléchargement continuait pendant l'appel tout juste
// décroché, sur la même connexion que la vidéo (les 25 premières secondes très pixelisées, puis l'image figée le temps
// de la mise en route). Plus rien ne vient d'internet : ni attente, ni données de la carte SIM.
const VISAGE = 'visage';
const FACE_HOLD_MS = 1200;   // visage vu sans interruption pendant ce temps
const FACE_MIN_WIDTH = 0.12; // visage assez grand : quelqu'un devant la tablette, pas au fond de la pièce
// Un coup d'œil raté ne remet plus le compte à zéro, deux de suite oui (Tanguy, 11/12 : « pas la première fois que
// ça détecte mal »). Avant, il fallait tous les coups d'œil réussis d'affilée (8 pendant une sonnerie) : le détecteur
// en rate un de temps en temps même devant un visage bien en face (mesuré sur des photos : note sous 0,6 sur une
// image, bonne sur la suivante), et tout repartait de zéro. Un seul raté de suite est permis, pas deux : la première
// version (un trou de 0,7 s permis, soit 2 à 4 coups d'œil ratés) laissait passer en quelques secondes les faux
// visages que le détecteur trouve par moments dans une image sans personne (vu 2 fois, puis rien 3 fois : mesuré sur
// la mire de la caméra imitée de Chromium). Quelqu'un qui passe ne décroche toujours pas. 0 = comme avant.
// Et seulement pour un visage dont le détecteur est sûr (note d'au moins FACE_NOTE_SURE à chaque fois ; un vrai visage
// en face : 0,8 à 0,95 ; les faux visages de la mire : 0,61 à 0,67). Un visage douteux garde la règle d'avant, tous
// les coups d'œil d'affilée : la tolérance n'ajoute donc aucun décroché sur une image sans personne.
const FACE_RATES = 1;
const FACE_NOTE_SURE = 0.75;

let detectorPromise = null;
let faceWatch = null; // { stream, timer, since }
let verif = null;     // « Vérifier la caméra » en cours (plus bas)

function faceDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const base = new URL(`${VISAGE}/`, location.href).href;
      const { FaceDetector } = await import(`${base}vision_bundle.js`);
      return FaceDetector.createFromOptions({
        wasmLoaderPath: `${base}vision_wasm_internal.js`, wasmBinaryPath: `${base}vision_wasm_internal.wasm`,
      }, {
        baseOptions: { modelAssetPath: `${base}blaze_face_short_range.tflite`, delegate: 'CPU' },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.6,
      });
    })().catch((e) => {
      console.warn('Détection du visage indisponible', e);
      detectorPromise = null;
      return null;
    });
  }
  return detectorPromise;
}

// Détecteur en panne : une seule erreur de sa part (image refusée, erreur graphique de la tablette, heure d'une image
// pas plus grande que la précédente) et il refusait TOUTES les images suivantes (« Graph has errors »), jusqu'au
// rechargement de la page, des jours plus tard : plus aucun visage vu, ni à la sonnerie ni devant un rappel, sans
// rien dire (essais réels de Tanguy des 09 et 11/12 : « pas de détection de visage »). Maintenant il est jeté et
// refait aussitôt (une seconde, tout est dans la tablette), et la panne part au relevé des incidents (« visage »).
function detecteurEnPanne(detector, e) {
  if (!detector || detector.enPanne) return;
  detector.enPanne = true;
  detectorPromise = null;
  try { if (detector.close) detector.close(); } catch (err) { /* déjà fermé */ }
  presenceIncident('détection en panne, détecteur refait', e);
  journalVisage(`Visage : détection en panne, détecteur refait (${String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 120)})`);
}
// Ligne dans le journal de la tablette (celui que l'admin affiche ; pont Android logAppel, déjà là en 2.99.135).
function journalVisage(ligne) {
  try { if (android() && android().logAppel) android().logAppel(String(ligne).slice(0, 400)); } catch (e) { /* rien */ }
}
// Heure donnée au détecteur avec chaque image : toujours plus grande que la précédente, il l'exige.
let derniereImage = 0;
function heureImage() {
  derniereImage = Math.max(performance.now(), derniereImage + 1);
  return derniereImage;
}

// Pour l'écran Bienvenue (« Placez la tablette ») : le même détecteur, et une aide qui passe
// par une copie réduite de l'image. Sur la tablette UNISOC, analyser la <video> directement
// échoue (erreurs graphiques) : préférer papoteLocateFace.
window.papoteFaceDetector = faceDetector;
const locateFrame = document.createElement('canvas');
// Renvoie le visage le plus grand { x, y, width, height } en fractions de l'image (0 à 1), ou null.
window.papoteLocateFace = async (video) => {
  const detector = await faceDetector();
  if (!detector || !video || video.readyState < 2 || !video.videoWidth) return null;
  const k = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
  locateFrame.width = Math.round(video.videoWidth * k);
  locateFrame.height = Math.round(video.videoHeight * k);
  locateFrame.getContext('2d').drawImage(video, 0, 0, locateFrame.width, locateFrame.height);
  let detections;
  try {
    ({ detections } = detector.detectForVideo(locateFrame, heureImage()));
  } catch (e) {
    detecteurEnPanne(detector, e);
    return null;
  }
  const box = detections
    .map((d) => d.boundingBox)
    .filter(Boolean)
    .sort((a, c) => c.width * c.height - a.width * a.height)[0];
  if (!box) return null;
  return {
    x: box.originX / locateFrame.width,
    y: box.originY / locateFrame.height,
    width: box.width / locateFrame.width,
    height: box.height / locateFrame.height,
  };
};

// Renvoie une fonction qui dit si un visage est bien en face sur l'image actuelle de `video`.
// L'image est réduite (plus rapide sur une petite tablette) et, si aucun visage n'est vu,
// essayée tournée d'un quart de tour : avec la caméra sur le côté, certaines tablettes
// livrent une image couchée. Le bon sens trouvé est gardé ; sinon on passe au suivant.
// Angle (0, 90 ou 270) où un visage a été vu la dernière fois, gardé d'un démarrage à l'autre.
let bonAngle = null;
try {
  const garde = Number(localStorage.getItem('papote.angleVisage'));
  if (localStorage.getItem('papote.angleVisage') !== null && [0, 90, 270].includes(garde)) bonAngle = garde;
} catch (e) { /* sans stockage */ }

// look.vu : la plus grande largeur de visage du dernier coup d'œil (fraction de l'image, 0 si aucun) et son angle,
// pour le relevé de la sonnerie. Détecteur en panne : il est refait (detecteurEnPanne) et repris ici dès qu'il est prêt.
function makeLooker(video, premier) {
  let detector = premier;
  let refait = null;
  const frame = document.createElement('canvas');
  const fctx = frame.getContext('2d');
  const angles = [0, 90, 270];
  let turn = 0;
  let coups = 0;
  let tenu = null; // angle où un visage est vu en ce moment
  const lookAt = (angle) => {
    const w = video.videoWidth;
    const h = video.videoHeight;
    const k = Math.min(1, 480 / Math.max(w, h));
    const fw = Math.round(w * k);
    const fh = Math.round(h * k);
    const side = angle === 0 ? fw : fh;
    frame.width = side;
    frame.height = angle === 0 ? fh : fw;
    fctx.save();
    fctx.translate(frame.width / 2, frame.height / 2);
    fctx.rotate((angle * Math.PI) / 180);
    fctx.drawImage(video, -fw / 2, -fh / 2, fw, fh);
    fctx.restore();
    const { detections } = detector.detectForVideo(frame, heureImage());
    const largeur = detections.reduce((m, d) => (d.boundingBox ? Math.max(m, d.boundingBox.width / side) : m), 0);
    // Où est le plus grand visage, en fractions de l'image de la caméra telle qu'elle est montrée (0 à 1 ; l'image
    // tournée pour le détecteur est ramenée dans son sens d'origine) : pour « Vérifier la caméra ».
    const grand = detections.map((d) => d.boundingBox).filter(Boolean).sort((a, c) => c.width - a.width)[0];
    let cx = null;
    let cy = null;
    if (grand) {
      const dx = grand.originX + grand.width / 2 - frame.width / 2;
      const dy = grand.originY + grand.height / 2 - frame.height / 2;
      const t = (angle * Math.PI) / 180;
      cx = (dx * Math.cos(t) + dy * Math.sin(t) + fw / 2) / fw;
      cy = (-dx * Math.sin(t) + dy * Math.cos(t) + fh / 2) / fh;
    }
    // Note (0 à 1) du visage assez grand le plus sûr ; 0 si aucun.
    const note = detections.reduce((m, d) => (d.boundingBox && d.boundingBox.width / side >= FACE_MIN_WIDTH && d.categories && d.categories[0] ? Math.max(m, d.categories[0].score || 0) : m), 0);
    look.vu = { largeur, angle, note, cx, cy };
    return largeur >= FACE_MIN_WIDTH;
  };
  // Un seul angle par coup d'œil. Avant, les trois angles passaient à tour de rôle : le bon n'était regardé
  // qu'une fois sur trois, il fallait être devant pile à ce moment-là (Tanguy, 19/11). Maintenant, l'angle
  // où un visage a déjà été vu sur cette tablette (elle ne change pas de sens) est regardé 3 fois sur 4,
  // les deux autres le reste du temps ; et tant qu'un visage est là, on reste sur son angle.
  const look = () => {
    look.vu = { largeur: 0, angle: null, note: 0 };
    if (detector.enPanne) {
      // Un autre l'a vu tomber, ou nous au coup d'œil d'avant : le neuf est demandé une fois, et pris dès qu'il est là.
      if (!refait) refait = faceDetector().then((d) => { refait = null; if (d) detector = d; });
      return false;
    }
    let angle;
    if (tenu !== null) angle = tenu;
    else if (bonAngle !== null && coups++ % 4 !== 3) angle = bonAngle;
    else { angle = angles[turn]; turn = (turn + 1) % angles.length; }
    let seen = false;
    try {
      seen = lookAt(angle);
    } catch (e) {
      tenu = null;
      detecteurEnPanne(detector, e);
      throw e;
    }
    tenu = seen ? angle : null;
    if (seen && bonAngle !== angle) {
      bonAngle = angle;
      try { localStorage.setItem('papote.angleVisage', String(angle)); } catch (e) { /* sans stockage : jusqu'au rechargement */ }
    }
    return seen;
  };
  look.vu = { largeur: 0, angle: null, note: 0 };
  return look;
}

// Relevé d'une sonnerie où le visage n'a pas décroché (Tanguy, 11/12 : devant la tablette qui sonnait, tout près, pièce
// éclairée, et elle n'a pas décroché ; rien ne disait pourquoi). Une ligne part au relevé des incidents (raison
// « visage », avec l'appel) : caméra ouverte ou non et taille de son image, détecteur prêt ou non et en combien de
// temps, nombre de coups d'œil, combien avec un visage, le plus grand visage vu (en % de la largeur ; il en faut
// FACE_MIN_WIDTH) et à quel angle, la plus longue durée d'affilée (il faut FACE_HOLD_MS), erreurs de détection.
// Seulement quand ça vaut la peine : quelqu'un a touché « Décrocher » (il était donc là), un visage a été aperçu
// sans décrocher, ou quelque chose n'a pas marché. Une sonnerie dans une pièce vide ne dit rien.
// La même ligne est écrite pour CHAQUE sonnerie vidéo dans le journal de la tablette (« Sonnerie vidéo : … », une
// ligne par sonnerie, décrochée au visage ou non) : c'est le journal que l'admin affiche.
function releveSonnerie(w, touche) {
  if (!w || w.dit) return;
  w.dit = true;
  const souci = !w.detecteur || w.erreurs > 0;
  const detail = [
    w.parVisage ? 'décroché au visage' : touche ? 'décroché au doigt' : 'pas décroché',
    `sonnerie ${Math.round((Date.now() - w.debut) / 100) / 10} s`,
    `image ${w.image || 'jamais arrivée'}`,
    w.detecteur ? `détecteur prêt en ${w.detecteur} ms` : 'détecteur pas prêt',
    `coups d'œil ${w.coups}`,
    `avec visage ${w.vus}`,
    `trop petits ${w.petits}`,
    `plus grand ${Math.round(w.plusGrand * 100)} % (il faut ${Math.round(FACE_MIN_WIDTH * 100)}) angle ${w.angle === null ? '-' : w.angle}`,
    `plus long ${w.plusLong} ms (il faut ${FACE_HOLD_MS})`,
    `erreurs ${w.erreurs}${w.erreur ? ` (${w.erreur})` : ''}`,
    `angle gardé ${bonAngle === null ? '-' : bonAngle}`,
  ].join(', ');
  journalVisage(`Sonnerie vidéo : ${detail}`);
  if (w.parVisage || (!touche && !w.vus && !w.petits && !souci)) return;
  try { reportCallIncident('visage', detail.slice(0, 300), w.callId); } catch (e) { /* rien */ }
}

async function watchFace() {
  const callId = ringing && ringing.id;
  let stream;
  try {
    // Caméra seule pendant la sonnerie : ouvrir le micro coupait la sonnerie 2 secondes (Tanguy, 28/10).
    stream = await navigator.mediaDevices.getUserMedia({ video: CAMERA.video });
  } catch (e) {
    console.warn('Caméra indisponible pendant la sonnerie', e);
    journalVisage(`Sonnerie vidéo : caméra indisponible (${(e && e.name) || ''} ${(e && e.message) || e}), visage pas regardé`);
    try { reportCallIncident('visage', `sonnerie : caméra indisponible : ${(e && e.name) || ''} ${(e && e.message) || e}`.slice(0, 300), callId); } catch (err) { /* rien */ }
    return;
  }
  if (!ringing || ringing.id !== callId || faceWatch) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  const video = $('ring-face');
  video.srcObject = stream;
  video.hidden = false;
  const watch = {
    stream, timer: null, since: 0, rates: 0, callId, debut: Date.now(), image: '', detecteur: 0, coups: 0, vus: 0, petits: 0,
    plusGrand: 0, angle: null, plusLong: 0, erreurs: 0, erreur: '', parVisage: false, dit: false,
  };
  faceWatch = watch;

  const detector = await faceDetector();
  if (!detector || !faceWatch || faceWatch.stream !== stream) return;
  watch.detecteur = Math.max(1, Date.now() - watch.debut);
  $('ring-hint').hidden = false;

  const look = makeLooker(video, detector);

  const tick = () => {
    if (!faceWatch || faceWatch.stream !== stream) return;
    if (video.readyState >= 2 && video.videoWidth) {
      let seen = false;
      watch.image = `${video.videoWidth}x${video.videoHeight}`;
      watch.coups += 1;
      try {
        seen = look();
      } catch (e) {
        console.warn('Détection du visage', e);
        watch.erreurs += 1;
        if (!watch.erreur) watch.erreur = String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 80);
      }
      const now = Date.now();
      if (seen) {
        if (!watch.since) { watch.since = now; watch.douteux = false; }
        if (look.vu.note < FACE_NOTE_SURE) watch.douteux = true;
        watch.rates = 0;
      } else if (watch.since && !watch.douteux && watch.rates < FACE_RATES) watch.rates += 1;
      else { watch.since = 0; watch.rates = 0; }
      if (seen) { watch.vus += 1; watch.plusLong = Math.max(watch.plusLong, now - watch.since); }
      else if (look.vu.largeur > 0) watch.petits += 1;
      if (look.vu.largeur > watch.plusGrand) { watch.plusGrand = look.vu.largeur; watch.angle = look.vu.angle; }
      video.classList.toggle('seen', seen);
      if (seen && now - faceWatch.since >= FACE_HOLD_MS) {
        watch.parVisage = true;
        answer();
        return;
      }
    }
    faceWatch.timer = setTimeout(tick, 150);
  };
  tick();
}

function stopFaceWatch(keepStream) {
  const watch = faceWatch;
  faceWatch = null;
  releveSonnerie(watch, !!keepStream);
  const video = $('ring-face');
  video.hidden = true;
  video.classList.remove('seen');
  video.srcObject = null;
  $('ring-hint').hidden = true;
  if (!keepStream) setTimeout(startPresence, 500); // sonnerie finie sans appel : on reprend
  if (!watch) return null;
  clearTimeout(watch.timer);
  if (keepStream) {
    watch.stream.getAudioTracks().forEach((t) => { t.enabled = true; });
    return watch.stream;
  }
  watch.stream.getTracks().forEach((t) => t.stop());
  return null;
}

// ---------- Présence devant l'écran ----------
// Pour tablette.js : un envoi ou un rappel affiché se ferme tout seul un moment après que
// Mamie a été vue. window.papoteWatchPresence(onSeen) renvoie stop(). La caméra (image seule,
// sans micro) est partagée entre les surveillances, et laissée à la sonnerie quand un appel arrive.
// Rapport qualité / puissance (Tanguy, 19/11) : un coup d'œil par seconde (avant : deux), la caméra
// demandée à 5 images par seconde (avant : 20, toutes décodées pour rien) ; dès qu'un visage apparaît,
// on regarde toutes les 300 ms pour le confirmer vite (FACE_HOLD_MS).
const PRESENCE_REPOS_MS = 1000;
const PRESENCE_VISAGE_MS = 300;
const PRESENCE_IMAGES_S = 5;

const presence = { watchers: new Set(), stream: null, video: null, timer: null, starting: false };

// `quoi` (« sonnerie téléphone », « envoi », « rappel ») : une ligne dans le journal de la tablette à la fin de cette
// surveillance (« Visage (rappel) : vu après 3 s, … » ou « pas vu en 180 s, … », avec ce que la caméra a vu), comme pour
// la sonnerie d'un appel vidéo (releveSonnerie). Sans `quoi` (coup d'œil de l'accueil, tous les quarts d'heure) : rien.
window.papoteWatchPresence = (onSeen, quoi) => {
  const watcher = { onSeen, since: 0, done: false, quoi: quoi || '', debut: Date.now(), coups: 0, vus: 0, petits: 0, plusGrand: 0, angle: null, erreurs: 0, image: '', dit: false };
  presence.watchers.add(watcher);
  startPresence();
  return () => {
    presence.watchers.delete(watcher);
    journalPresence(watcher);
    if (!presence.watchers.size) stopPresence();
  };
};
function journalPresence(w) {
  if (!w.quoi || w.dit) return;
  w.dit = true;
  const s = Math.round((Date.now() - w.debut) / 100) / 10;
  journalVisage([
    `Visage (${w.quoi}) : ${w.done ? `vu après ${s} s` : `pas vu en ${s} s`}`,
    w.image ? `image ${w.image}` : `caméra pas ouverte ou détecteur pas prêt${presence.souci ? ` (${presence.souci})` : ''}`,
    `coups d'œil ${w.coups}`,
    `avec visage ${w.vus}`,
    `trop petits ${w.petits}`,
    `plus grand ${Math.round(w.plusGrand * 100)} % (il faut ${Math.round(FACE_MIN_WIDTH * 100)}) angle ${w.angle === null ? '-' : w.angle}`,
    `erreurs ${w.erreurs}`,
  ].join(', '));
}

// Rappel de Tanguy du 11/12 (« ça sonnait et ça ne parlait pas », vu seulement plus tard) : quand la surveillance ne
// démarrait pas du premier coup, rien ne la relançait avant le coup d'œil de l'accueil (toutes les 15 minutes) ou le
// rappel suivant. Trois chemins, rejoués dans visage-rappel.test.js :
//  1. un rappel qui prend la place d'un envoi PENDANT que le détecteur se prépare (Papote vient de démarrer) : la
//     caméra de l'envoi était éteinte, et le rappel n'en recevait pas ;
//  2. le détecteur qui ne démarre pas une fois : plus aucun essai pendant 30 minutes (du temps où il se téléchargeait
//     d'internet ; il est dans la tablette depuis le 09/12, réessayer ne coûte plus de données) ;
//  3. la caméra refusée une fois (encore tenue par l'appel ou la sonnerie qui finit) : aucun nouvel essai.
// Maintenant : tant que quelqu'un attend un visage et que la caméra est éteinte, nouvel essai toutes les 5 secondes
// (après un échec du détecteur : 5 s, 15 s, 1 min, puis toutes les 5 minutes). La panne est notée une fois dans le
// relevé des incidents (raison « visage »), pour savoir laquelle arrive sur une vraie tablette.
const PRESENCE_VEILLE_MS = 5000;
const PRESENCE_PAUSES_MS = [5000, 15_000, 60_000, 300_000];
let presenceEchec = 0;  // dernier échec du détecteur
let presenceEchecs = 0; // échecs de suite
const presenceDit = {};
function presenceIncident(quoi, e) {
  const now = Date.now();
  if (presenceDit[quoi] && now - presenceDit[quoi] < 6 * 3600_000) return;
  presenceDit[quoi] = now;
  try { reportCallIncident('visage', `${quoi}${e ? ` : ${e.name || ''} ${e.message || e}` : ''}`); } catch (err) { /* rien */ }
}
const presenceAttendue = () => [...presence.watchers].some((w) => !w.done);
setInterval(() => {
  if (presenceAttendue() && !presence.stream && !presence.starting) startPresence();
}, PRESENCE_VEILLE_MS);

async function startPresence() {
  if (presence.stream || presence.starting || ringing || enReponse || active || verif) return;
  if (presenceEchec && Date.now() - presenceEchec < PRESENCE_PAUSES_MS[Math.min(presenceEchecs, PRESENCE_PAUSES_MS.length) - 1]) return;
  if (!presenceAttendue()) return;
  presence.starting = true;
  try {
    // « ideal » seulement : une caméra qui ne sait pas faire 5 images par seconde donne ce qu'elle peut.
    const stream = await navigator.mediaDevices.getUserMedia({ video: { ...CAMERA.video, frameRate: { ideal: PRESENCE_IMAGES_S } }, audio: false });
    if (!presence.watchers.size || ringing || enReponse || active || verif) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    video.play().catch(() => {});
    presence.stream = stream;
    presence.video = video;

    const detector = await faceDetector();
    if (!detector) {
      // Détecteur de visage pas démarré (mémoire, tablette trop ancienne) : la caméra ne reste pas
      // allumée pour rien ; nouvel essai un peu plus tard (PRESENCE_PAUSES_MS).
      presenceEchec = Date.now();
      presenceEchecs += 1;
      presence.souci = 'détecteur pas démarré';
      presenceIncident('détecteur pas démarré');
      if (presence.stream === stream) stopPresence();
      return;
    }
    presenceEchec = 0;
    presenceEchecs = 0;
    presence.souci = '';
    // Caméra éteinte pendant la préparation du détecteur (celui qui regardait est parti) : si quelqu'un d'autre
    // attend maintenant, on repart tout de suite pour lui.
    if (presence.stream !== stream) { setTimeout(startPresence, 0); return; }
    const look = makeLooker(video, detector);
    const tick = () => {
      if (presence.stream !== stream) return;
      let seen = false;
      if (video.readyState >= 2 && video.videoWidth) {
        let erreur = false;
        try { seen = look(); } catch (e) { erreur = true; console.warn('Présence : détection', e); }
        const now = Date.now();
        presence.watchers.forEach((w) => {
          if (w.done) return;
          w.image = `${video.videoWidth}x${video.videoHeight}`;
          w.coups += 1;
          if (erreur) w.erreurs += 1;
          if (seen) w.vus += 1; else if (look.vu.largeur > 0) w.petits += 1;
          if (look.vu.largeur > w.plusGrand) { w.plusGrand = look.vu.largeur; w.angle = look.vu.angle; }
          if (seen) {
            if (!w.since) { w.since = now; w.douteux = false; }
            if (look.vu.note < FACE_NOTE_SURE) w.douteux = true;
            w.rates = 0;
          } else if (w.since && !w.douteux && (w.rates || 0) < FACE_RATES) w.rates = (w.rates || 0) + 1;
          else { w.since = 0; w.rates = 0; }
          if (seen && now - w.since >= FACE_HOLD_MS) {
            w.done = true;
            journalPresence(w);
            try { w.onSeen(); } catch (e) { console.warn('Présence : onSeen', e); }
          }
        });
        // Tout le monde a été servi : la caméra s'éteint.
        if (![...presence.watchers].some((w) => !w.done)) { stopPresence(); return; }
      }
      // Visage vu il y a un instant (coup d'œil raté) : on regarde encore vite, le compte n'est pas reparti de zéro.
      const suivi = seen || [...presence.watchers].some((w) => !w.done && w.since);
      presence.timer = setTimeout(tick, suivi ? PRESENCE_VISAGE_MS : PRESENCE_REPOS_MS);
    };
    tick();
  } catch (e) {
    console.warn('Présence : caméra indisponible', e);
    presence.souci = `caméra indisponible : ${(e && e.name) || ''} ${(e && e.message) || e}`.slice(0, 120);
    presenceIncident('caméra indisponible', e);
  } finally {
    presence.starting = false;
  }
}

function stopPresence() {
  clearTimeout(presence.timer);
  if (presence.stream) presence.stream.getTracks().forEach((t) => t.stop());
  if (presence.video) presence.video.srcObject = null;
  presence.stream = null;
  presence.video = null;
}

// ---------- Pause (abonnement suspendu) ----------
// L'app Android met window.papotePaused à true pendant la pause.

// Sauf pendant un SOS lancé depuis l'écran de la tablette verrouillée (tablette.js).
const paused = () => window.papotePaused === true && window.papoteSosEnCours !== true;

function refuseCall(id) {
  updateDoc(doc(db, 'families', fid, 'calls', id), { state: 'missed', endedAt: serverTimestamp() }).catch(() => {});
}

// Au téléphone par la carte SIM : la tablette le dit sur sa fiche (callable, seul champ libre que les règles lui
// laissent écrire), l'app famille grise alors « Appel vidéo » avec « Déjà en appel » (Tanguy, 04/12). Avant, le
// proche pouvait lancer une visio, écartée en silence : il lisait « Pas de réponse ». Deux écritures par appel.
let gsmDit = false;
setInterval(() => {
  const enCours = !!(window.Papote && window.Papote.gsmEnCours && window.Papote.gsmEnCours());
  const u = auth.currentUser;
  if (enCours === gsmDit || !fid || !u) return;
  gsmDit = enCours;
  updateDoc(doc(db, 'families', fid, 'members', u.uid), { callable: enCours ? { occupe: true, depuis: serverTimestamp() } : true }).catch(() => {});
}, 2000);

// La pause peut commencer pendant une sonnerie ou un appel : on coupe aussitôt.
setInterval(() => {
  if (!paused()) return;
  if (ringing) {
    const { id } = ringing;
    hideRing();
    refuseCall(id);
  }
  // Jamais un SOS : parti derrière l'écran de verrou, il était coupé avant d'avoir sonné si le réseau était lent (24/12).
  if (active && !active.sos) (active.finish ? active.finish('failed', 'ended') : hangup(''));
}, 2000);

// Au démarrage, la tablette n'est en communication avec personne : un appel resté
// « décroché » (coupure, redémarrage) est terminé pour ne pas bloquer les suivants.
async function closeStaleCalls() {
  try {
    const snap = await getDocs(query(collection(db, 'families', fid, 'calls'), where('state', '==', 'accepted')));
    snap.docs.forEach((d) => {
      if (active && active.id === d.id) return;
      updateDoc(d.ref, { state: 'ended', endedAt: serverTimestamp() }).catch(() => {});
    });
  } catch (e) {
    console.warn('Appels : nettoyage des appels oubliés', e && e.code);
  }
}

// Nouvelle version de Papote annoncée par le script de publication (config/version) : la tablette
// va la chercher tout de suite (l'app Android compare et installe). Rien ne se passe sinon.
let versionSeen = false;
let stopVersion = null;
function watchVersion() {
  if (modePush) return; // le serveur réveille l'app Android (type 'version')
  stopVersion = onSnapshot(doc(db, 'config', 'version'), () => {
    if (!versionSeen) { versionSeen = true; return; } // premier état : déjà vérifié au démarrage
    if (android() && android().checkUpdate) android().checkUpdate();
  }, () => {});
}

// Écoute arrêtée par une erreur (droits refusés un moment, jeton App Check absent) : sans nouvelle
// écoute, plus aucun appel ne sonnait jusqu'au redémarrage. On réessaie 30 s après.
let stopCalls = null;
const appelsQuiSonnent = () => query(collection(db, 'families', fid, 'calls'), where('state', '==', 'ringing'));
// Réveil par le serveur (« un proche appelle ») : une seule lecture au lieu d'une écoute ouverte.
// Si la connexion a été perdue depuis la dernière fois (réseau qui vient de changer, box qui redémarre), le SDK ne le dit
// pas : il rend une liste VIDE tirée de sa mémoire. Avant (30/12), l'appel ne sonnait alors jamais. On relit toutes les
// 2 s, le temps que dure la sonnerie d'un proche.
const RELIRE_MS = 2000;
let relireTimer = null;
const horsLigne = (snap) => !!(snap.metadata && snap.metadata.fromCache);
function lireAppels(depuis = Date.now()) {
  if (!fid) return Promise.resolve();
  clearTimeout(relireTimer);
  const encore = () => {
    clearTimeout(relireTimer);
    if (Date.now() - depuis < FRESH_MS) relireTimer = setTimeout(() => lireAppels(depuis), RELIRE_MS);
  };
  return getDocs(appelsQuiSonnent()).then((snap) => {
    if (horsLigne(snap)) { encore(); return; }
    traiterAppels(snap);
  }).catch((e) => { console.warn('Appels : lecture', e && e.code); encore(); });
}
function watchCalls() {
  if (stopCalls) stopCalls();
  if (modePush) { lireAppels(); return; }
  stopCalls = onSnapshot(appelsQuiSonnent(), traiterAppels, (err) => {
    console.error('Écoute des appels', err);
    stopCalls = null;
    setTimeout(() => { if (fid && !stopCalls) watchCalls(); }, 30_000);
  });
}
function traiterAppels(snap) {
    if (!snap.docs.length && horsLigne(snap)) return; // liste vide de la mémoire, serveur pas joint : ne dit rien
    const now = heureServeur();
    const fresh = snap.docs.filter((d) => {
      const data = d.data({ serverTimestamps: 'estimate' });
      const mine = auth.currentUser && data.callerUid === auth.currentUser.uid;
      return !mine && !data.calleeUid && data.createdAt && now - data.createdAt.toMillis() < FRESH_MS;
    });
    // Abonnement suspendu : la tablette est en pause, aucun appel. L'appelant voit « Pas de réponse ».
    if (paused() || (window.Papote && window.Papote.chezPapote && window.Papote.chezPapote())) { // chez Papote (23/12) : pareil
      fresh.forEach((d) => refuseCall(d.id));
      return;
    }
    // Au téléphone par la carte SIM (tablette.js) : pas de visio par-dessus, l'appelant voit « Pas de réponse ».
    if (window.Papote && window.Papote.gsmEnCours && window.Papote.gsmEnCours()) {
      fresh.forEach((d) => { refuseCall(d.id); noteEcarte(d); });
      return;
    }
    // L'appel qui sonnait a été annulé par l'appelant.
    if (ringing && !fresh.some((d) => d.id === ringing.id)) { const { data } = ringing; hideRing(); noteEssai(data); }
    // SOS par internet que personne n'a encore décroché, un proche appelle en vidéo : c'est la réponse, le SOS lui laisse la
    // place, comme avec la carte SIM (30/12). Tablette en pause ou verrouillée : le SOS continue, elle ne pourrait pas décrocher.
    if (active && active.outgoing && active.sos && !active.call.answered && window.papotePaused !== true) {
      const rappelle = fresh.filter((d) => d.id !== active.id).pop();
      if (rappelle) { try { window.Papote.sosPlaceVisio(rappelle.data().callerName || ''); } catch (e) { /* page sans cette aide : refusé, comme avant */ } }
    }
    // Déjà en communication : un deuxième appel est refusé tout de suite (« Pas de réponse »).
    const current = (active && active.id) || enReponse || (ringing && ringing.id);
    const avec = ringing ? ringing.data.callerUid : active ? active.avec : enReponseAvec;
    if (current) fresh.filter((d) => d.id !== current).forEach((d) => { refuseCall(d.id); noteEcarte(d, avec); });
    if (!ringing && !enReponse && !active && fresh.length) {
      const latest = fresh[fresh.length - 1];
      // Décompte du SOS à l'écran (tablette.js) : le SOS est annulé, l'appel du proche sonne normalement (Tanguy, 19/11).
      try { if (window.Papote && window.Papote.sosAnnuleParVisio) window.Papote.sosAnnuleParVisio(latest.data().callerName || ''); } catch (e) { /* rien */ }
      // SOS en train d'appeler les proches un à un : c'est la réponse, il lui laisse la place (26/12).
      try { if (window.Papote && window.Papote.sosPlaceVisio) window.Papote.sosPlaceVisio(latest.data().callerName || ''); } catch (e) { /* rien */ }
      showRing(latest.id, latest.data({ serverTimestamps: 'estimate' }));
      // Deux appels lus d'un coup : les autres sont refusés tout de suite (« Pas de réponse »), comme pendant une
      // sonnerie. Avant, seulement à la lecture suivante, qui n'a jamais lieu avec le réveil par le serveur : l'autre
      // appelant attendait dans le vide (Gestion, 19/11).
      fresh.filter((d) => d.id !== latest.id).forEach((d) => { refuseCall(d.id); noteEcarte(d, latest.data().callerUid); });
    }
}

// ---------- Palier du forfait franchi pendant l'appel ----------
// Avant le 04/12 le palier était choisi au début de l'appel et gardé jusqu'au bout : un long appel traversait
// 80 % en pleine qualité (jusqu'à 4,4 Mo la minute). Maintenant la tablette le relit chaque minute : s'il monte,
// elle baisse ce qu'elle envoie (capVideo), l'écrit dans answer.regime (l'app famille baisse alors ce qu'elle
// envoie et l'explique au proche, appel.js noterReseau) et, à « audio », surAudio() retire l'image des deux
// côtés. L'appel n'est jamais coupé, et rien ne remonte pendant l'appel (pas de va-et-vient).
const REGIME_TOUR_MS = 60_000;
const RANG_REGIME = { wifi: 0, sim: 0, eco: 1, mini: 2, audio: 3 };
function suivreRegime(pc, callRef, surAudio) {
  let rang = RANG_REGIME[regime()] || 0;
  const t = setInterval(() => {
    const r = regime();
    if ((RANG_REGIME[r] || 0) <= rang) return;
    rang = RANG_REGIME[r];
    capVideo(pc);
    updateDoc(callRef, { 'answer.regime': r }).catch(() => {});
    if (r === 'audio') surAudio();
  }, REGIME_TOUR_MS);
  return () => clearInterval(t);
}

// ---------- Image du proche arrêtée alors que la liaison tient ----------
// Le proche reçoit un appel téléphonique, verrouille son téléphone ou passe sur une autre appli : son téléphone coupe
// sa caméra, mais la liaison reste bonne (pas de « Reconnexion… »). Avant : Mamie gardait une image figée, sans un
// mot, aussi longtemps que le proche ne revenait pas (Tanguy, 04/12). Maintenant : au bout de 8 s sans image
// nouvelle, sa photo et « Julie est momentanément indisponible » ; l'image revient toute seule avec lui ; un bouton
// « Raccrocher » est là pendant l'attente, et au bout de 3 min sans image la tablette raccroche.
// Un appel sans image dès le départ (forfait presque épuisé) n'est pas concerné : il n'y a jamais eu d'image.
// 8 s depuis le 09/12 (4 avant) : au début d'un appel sur un réseau moyen, l'image peut rester figée quelques
// secondes sans que le proche ait rien fait ; le message s'affichait 2 s en plein appel normal (essai de Tanguy).
// 09/12 au soir, encore vu en plein appel sur un réseau qui cafouille : tant que des données d'image ARRIVENT encore
// du proche (octets qui montent) sans donner d'image entière, ce n'est pas lui qui est parti, c'est le réseau qui
// perd des morceaux ; on attend alors 20 s avant de le dire. Plus rien du tout pendant 8 s avec une liaison bonne :
// sa caméra est vraiment coupée, le message s'affiche. (Liaison perdue : « Reconnexion… », par suivreLiaison.)
const IMAGE_ARRET_MS = 8_000;
const IMAGE_ARRET_FLUX_MS = 20_000;
const IMAGE_ABANDON_MS = 180_000;
function suivreImage(pc, { surArret, surRetour, surAbandon }) {
  let vues = -1;
  let depuis = Date.now();
  let arretee = false;
  let fini = false;
  let octets = null;
  let fluxVu = 0; // dernière fois que des données d'image sont arrivées
  const tour = async () => {
    let n = null;
    let o = null;
    try {
      (await pc.getStats()).forEach((r) => {
        if (r.type !== 'inbound-rtp' || r.kind !== 'video') return;
        n = r.framesDecoded || 0;
        if (typeof r.bytesReceived === 'number') o = r.bytesReceived;
      });
    } catch (e) { return; }
    if (fini || n === null) return;
    const now = Date.now();
    if (o !== null && o !== octets) { if (octets !== null) fluxVu = now; octets = o; }
    if (n !== vues) {
      const reprise = arretee;
      vues = n; depuis = now; arretee = false;
      if (reprise) surRetour();
      return;
    }
    if (!n) return;
    const seuil = now - fluxVu < 3000 ? IMAGE_ARRET_FLUX_MS : IMAGE_ARRET_MS;
    if (!arretee && now - depuis >= seuil) { arretee = true; surArret(); }
    if (arretee && now - depuis >= IMAGE_ABANDON_MS) { fini = true; clearInterval(t); surAbandon(); }
  };
  const t = setInterval(tour, 1000);
  return { arreter() { fini = true; clearInterval(t); }, arretee: () => arretee };
}

// ---------- Appel figé alors que la liaison se dit bonne (09/12) ----------
// Dernier filet d'un appel par internet (Tanguy : « et si un appel freeze ? »). La liaison perdue est déjà reprise
// 30 s puis raccrochée (suivreLiaison), l'image arrêtée 3 min aussi (suivreImage). Ici : la liaison se dit toujours
// bonne mais plus RIEN n'arrive du proche, ni son ni image (pas un seul octet), pendant 2 minutes, ou bien la page
// n'arrive même plus à le mesurer : la tablette raccroche. Un proche qui se tait ou coupe sa caméra envoie encore
// des données : il n'est pas concerné. Sans mesure d'octets (vieux moteur), on ne juge pas.
const MUET_MAX_MS = 120_000;
function suivreVie(pc, surMort) {
  let vu = null;
  let depuis = performance.now();
  let fini = false;
  let enCours = false;
  let mesurable = false;
  const lire = async () => {
    if (enCours) return;
    enCours = true;
    try {
      let n = null;
      (await pc.getStats()).forEach((r) => {
        if (r.type === 'inbound-rtp' && typeof r.bytesReceived === 'number') n = (n || 0) + r.bytesReceived;
      });
      if (n === null) { if (!mesurable) depuis = performance.now(); }
      else { mesurable = true; if (n !== vu) { vu = n; depuis = performance.now(); } }
    } catch (e) { /* compté comme « rien reçu » */ } finally { enCours = false; }
  };
  const t = setInterval(() => {
    if (fini) return;
    // Liaison pas encore faite ou en reprise : c'est l'affaire de suivreLiaison.
    if (!['connected', 'completed'].includes(pc.iceConnectionState)) { depuis = performance.now(); return; }
    if (performance.now() - depuis >= MUET_MAX_MS) { fini = true; clearInterval(t); surMort(); return; }
    lire();
  }, 5000);
  return () => { fini = true; clearInterval(t); };
}

// ---------- Appel ----------

// Tant que la vidéo de la famille n'est pas là, l'écran d'attente reste affiché.
function setStatus(text) {
  $('call-status').textContent = text;
  if (text) $('call-wait').hidden = false;
}

async function answer() {
  if (!ringing || paused()) return;
  const { id, data } = ringing;
  enReponse = id;
  enReponseAvec = data.callerUid || null;
  clearTimeout(finEcran); // l'appel d'avant vient de finir : sa fermeture n'emporte pas l'écran de celui-ci
  $('call-remote').srcObject = null;
  let stream = hideRing(true);
  noteAbouti(data);
  const callRef = doc(db, 'families', fid, 'calls', id);
  $('call-wait-name').textContent = data.callerName;
  $('call-wait').hidden = false;
  $('call-view').hidden = false;
  setStatus('Connexion…');
  if (android()) android().inCall(true);

  try {
    if (!stream) stream = await navigator.mediaDevices.getUserMedia(CAMERA);
    // Caméra gardée de la sonnerie (sans micro) : le micro s'ouvre maintenant, au décroché.
    if (!stream.getAudioTracks().length) {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: CAMERA.audio });
      mic.getAudioTracks().forEach((t) => stream.addTrack(t));
    }
  } catch (e) {
    console.error(e);
    if (enReponse === id) enReponse = null;
    // Le micro refusé alors que la caméra de la sonnerie est ouverte : elle restait allumée (passe du 01/01/2027).
    if (stream) stream.getTracks().forEach((t) => t.stop());
    reportCallIncident('camera', `${e && e.name}: ${e && e.message}`, id);
    setStatus('La caméra ne répond pas.');
    updateDoc(callRef, { state: 'ended', endedAt: serverTimestamp() }).catch(() => {});
    finEcran = setTimeout(closeView, 3000);
    return;
  }
  if (enReponse !== id) { stream.getTracks().forEach((t) => t.stop()); return; } // refermé entre-temps (papoteAppelsReset)
  $('call-local').srcObject = stream;
  try {
    await connectAnswer(id, data, callRef, stream);
  } catch (e) {
    // Offre illisible, réseau coupé au moment de répondre… : on ne reste pas sur « Connexion… »
    // avec la caméra allumée et la tablette en mode appel.
    console.error('Appel : réponse impossible', e);
    reportCallIncident('reponse', `${e && e.name}: ${e && e.message}`, id);
    if (active && active.id === id) hangup('L’appel n’a pas pu se faire.');
    else {
      if (enReponse === id) enReponse = null;
      stream.getTracks().forEach((t) => t.stop());
      updateDoc(callRef, { state: 'ended', endedAt: serverTimestamp() }).catch(() => {});
      setStatus('L’appel n’a pas pu se faire.');
      finEcran = setTimeout(closeView, 3000);
    }
  }
}

async function connectAnswer(id, data, callRef, stream) {
  const relais = await iceServers();
  if (enReponse !== id) { stream.getTracks().forEach((t) => t.stop()); return; }
  const pc = new RTCPeerConnection(relais);
  active = { id, pc, stream, stops: [], avec: data.callerUid || null };
  enReponse = null;
  // Forfait presque épuisé : la caméra de Mamie reste éteinte, et l'image du proche n'est pas demandée.
  let audioSeul = regime() === 'audio';
  stream.getTracks().forEach((t) => {
    if (audioSeul && t.kind === 'video') { t.stop(); return; }
    pc.addTrack(t, stream);
  });
  if (audioSeul) { $('call-local').srcObject = null; setStatus('Appel sans image'); }
  pc.ontrack = (e) => {
    $('call-remote').srcObject = e.streams[0];
    $('call-remote').play().catch(() => {});
  };
  pc.onicecandidate = (e) => {
    if (e.candidate) addDoc(collection(callRef, 'calleeCandidates'), e.candidate.toJSON()).catch(() => {});
  };
  // Liaison perdue (le proche change de réseau, son iPhone passe un instant derrière, la box décroche) : le proche la
  // refait et la tablette lui répond (suivreLiaison), « Reconnexion… » à l'écran entre-temps. Si la famille a
  // disparu pour de bon (app fermée, plus de réseau), la caméra de Mamie ne reste pas allumée : on raccroche au
  // bout de 30 s. Avant : raccroché après 20 s, et tout de suite sur un échec de la liaison.
  let relie = false;
  let perdue = false;
  // Sous le prénom et la photo du proche (déjà à l'écran d'attente) : « Julie », « Momentanément indisponible ».
  const indisponible = 'Momentanément indisponible';
  const image = suivreImage(pc, {
    surArret: () => {
      if (!active || active.id !== id || perdue) return;
      $('call-wait-name').textContent = data.callerName || '';
      setStatus(indisponible);
      $('call-out-hangup').hidden = false;
    },
    surRetour: () => {
      if (!active || active.id !== id || perdue) return;
      $('call-status').textContent = '';
      $('call-wait').hidden = true;
    },
    surAbandon: () => {
      reportCallIncident('image-arretee', `sans image ${Math.round(IMAGE_ABANDON_MS / 1000)} s ice=${pc.iceConnectionState}`, id);
      if (active && active.id === id) hangup('Appel terminé');
    },
  });
  active.stops.push(() => image.arreter());
  active.stops.push(suivreVie(pc, () => {
    reportCallIncident('appel-fige', `rien reçu ${Math.round(MUET_MAX_MS / 1000)} s ice=${pc.iceConnectionState}`, id);
    if (active && active.id === id) hangup('Appel terminé');
  }));
  // Forfait à 80 % franchi pendant l'appel : l'image s'en va des deux côtés, l'appel continue avec le son.
  active.stops.push(suivreRegime(pc, callRef, () => {
    if (!active || active.id !== id) return;
    audioSeul = true;
    image.arreter();
    stream.getVideoTracks().forEach((t) => t.stop());
    $('call-local').srcObject = null;
    $('call-wait-name').textContent = data.callerName || '';
    setStatus(perdue ? 'Reconnexion…' : 'Appel sans image');
  }));
  const liaison = suivreLiaison(pc, {
    offrant: false,
    envoyer: (message) => { addDoc(collection(callRef, 'calleeCandidates'), message).catch(() => {}); },
    ajuster: limitReceive,
    surPerte: () => { if (active && active.id === id && relie) { perdue = true; setStatus('Reconnexion…'); $('call-out-hangup').hidden = false; } },
    surRetour: () => {
      if (!active || active.id !== id) return;
      perdue = false;
      capVideo(pc);
      // Liaison revenue mais toujours pas d'image du proche : le message d'attente reste, avec « Raccrocher ».
      if (image.arretee()) { setStatus(indisponible); return; }
      $('call-status').textContent = audioSeul ? 'Appel sans image' : '';
      // L'image du proche est toujours là : on retire l'écran d'attente (« playing » ne revient pas tout seul).
      const v = $('call-remote');
      if (!audioSeul && v.srcObject && v.readyState >= 2 && v.videoWidth) $('call-wait').hidden = true;
    },
    surAbandon: (ms) => {
      reportCallIncident(relie ? 'video-coupee' : 'liaison-video', `perdue ${Math.round(ms / 1000)} s ice=${pc.iceConnectionState}`, id);
      if (active && active.id === id) hangup('La connexion a été perdue.');
    },
  });
  active.liaison = liaison;
  const siRelie = () => {
    if (relie) return;
    relie = true;
    if (!audioSeul) $('call-status').textContent = '';
    // Mamie peut raccrocher (Tanguy, 11/12) : le gros bouton rouge est là dès que l'appel est établi et y reste
    // jusqu'à la fin, image du proche à l'écran ou non. Avant : seule la famille raccrochait, aucun bouton.
    if (active && active.id === id) { $('call-out-hangup').hidden = false; if (!active.conso) active.conso = suivreConso(pc); }
    capVideo(pc);
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') siRelie(); };
  pc.oniceconnectionstatechange = () => { if (['connected', 'completed'].includes(pc.iceConnectionState)) siRelie(); };

  await pc.setRemoteDescription({ type: data.offer.type, sdp: sonRecu(data.offer.sdp) });
  sansImage(pc);
  vp8EnPremier(pc);
  const reply = await pc.createAnswer();
  await pc.setLocalDescription(reply);
  capVideo(pc);
  // « reseau » : le téléphone règle sa vidéo selon le réseau de la tablette (SIM : plafond b=AS
  // de limitReceive, 325 kbit/s ; l'app famille a son propre réglage « sim », à aligner).
  // « regime » (eco | audio) : le forfait de la tablette est presque épuisé, l'app famille l'explique.
  const r = regime();
  // « debout » : cette tablette sait montrer une image debout sur fond crème (09/12) ; l'appli du proche envoie
  // alors l'image d'un téléphone tenu debout telle quelle, au lieu de la coucher avec des bandes sur les côtés.
  const answer = { type: reply.type, sdp: limitReceive(reply.sdp), reseau: r === 'wifi' ? 'wifi' : 'sim', debout: true };
  if (r !== 'wifi' && r !== 'sim') answer.regime = r; // eco | mini | audio (un ancien téléphone traite « mini » comme « eco »)
  // Seulement si l'appel sonne encore : la famille peut raccrocher pendant que Mamie décroche (A49, 16/11). Écrire
  // « accepted » sans regarder écrasait son « ended » : l'appel restait ouvert et l'écran d'appel de Mamie aussi.
  const pris = await runTransaction(db, async (tx) => {
    const snap = await tx.get(callRef);
    if (!snap.exists() || snap.data().state !== 'ringing') return false;
    tx.update(callRef, { answer, state: 'accepted' });
    return true;
  });
  if (!pris) {
    hangup('Appel terminé', true);
    return;
  }
  liaison.reponseRecue();

  active.stops.push(onSnapshot(collection(callRef, 'callerCandidates'), (snap) => {
    snap.docChanges().forEach((c) => {
      if (c.type === 'added') liaison.recevoir(c.doc.data());
    });
  }, () => {}));
  active.stops.push(onSnapshot(callRef, (snap) => {
    const state = snap.data() && snap.data().state;
    if (active && active.id === id && (state === 'ended' || state === 'missed')) { hangup('Appel terminé', true); return; }
    if (active && active.id === id) montrerMicroCoupe(data.callerName || '', !!(snap.data() && snap.data().microCoupe));
  }, () => {}));
}

// Le proche a coupé son micro (bouton de son appli, 19/12) : une ligne en haut de l'écran d'appel.
function montrerMicroCoupe(nom, coupe) {
  const el = $('micro-coupe');
  if (!el) return;
  if (coupe) el.textContent = (nom ? nom : 'Votre proche') + ' a coupé son micro';
  el.hidden = !coupe;
}

function hangup(message, remoteEnded) {
  if (!active) return;
  const { id, pc, stream, stops, liaison, conso } = active;
  active = null;
  montrerMicroCoupe('', false);
  bilanReprise(liaison, remoteEnded ? 'famille' : 'tablette', id);
  bilanConso(conso, regime());
  if (liaison) liaison.arreter();
  stops.forEach((stop) => stop());
  pc.close();
  stream.getTracks().forEach((t) => t.stop());
  if (!remoteEnded) {
    updateDoc(doc(db, 'families', fid, 'calls', id), { state: 'ended', endedAt: serverTimestamp() }).catch(() => {});
  }
  $('call-out-hangup').hidden = true;
  setStatus(message || 'Appel terminé');
  clearTimeout(finEcran);
  finEcran = setTimeout(closeView, 2000);
}

function closeView() {
  clearTimeout(finEcran);
  setTimeout(startPresence, 500);
  $('call-view').hidden = true;
  $('call-wait').hidden = false;
  $('call-remote').srcObject = null;
  $('call-local').srcObject = null;
  if (android() && !active) android().inCall(false); // un SOS déjà reparti garde le son en mode appel
}

// ---------- Appel de Mamie vers la famille (audio seulement) ----------
// window.papoteCallFamily({ to, onState }) -> { hangup() } pour tablette.js.
//   to : uid d'un proche, ou null pour toute la famille (le premier qui décroche a l'appel).
//   sos : 1 ou 2 (2e essai) pour le bouton SOS : toute la famille, marqué dans calleeName
//         ('SOS', 'SOS 2') pour que le serveur affiche « SOS » et prévienne si personne ne répond.
//   onState(state, info) : 'ringing' { names } | 'connected' { uid, name, face } | 'ended'
//                          | 'missed' | 'busy' | 'failed' { reseau } (reseau : l'appel n'a pas atteint le serveur).
// Le proche qui décroche écrit son uid et son prénom dans answer (seul champ modifiable).

const OUT_RING_MS = 60_000; // le temps qu'un téléphone ouvre l'app depuis la notification

async function familyPeople() {
  const snap = await getDocs(collection(db, 'families', fid, 'members'));
  return snap.docs
    .map((d) => ({ uid: d.id, ...d.data() }))
    .filter((m) => m.role === 'famille' && (m.status === undefined || m.status === 'active'));
}

// Un SOS vient d'échouer faute de réseau : le suivant reconnecte Firestore d'abord.
let reseauCoupe = false;

window.papoteCallFamily = ({ to = null, toName = null, sos = 0, onState = () => {} } = {}) => {
  let done = false;
  let call = null; // { ref, pc, stream, stops, timer, audio }
  const emit = (state, info = {}) => {
    try { onState(state, info); } catch (e) { console.warn('Appel sortant : onState', e); }
  };
  const finish = (state, notify, info) => {
    if (done) return;
    done = true;
    let note = null; // vrai quand le serveur a bien reçu la fin de l'appel : la famille le saura
    montrerMicroCoupe('', false);
    if (call) {
      clearTimeout(call.timer);
      bilanReprise(call.liaison, state, call.ref ? call.ref.id : null);
      bilanConso(call.conso, regime());
      if (call.liaison) call.liaison.arreter();
      call.stops.forEach((stop) => stop());
      if (call.pc) call.pc.close();
      if (call.stream) call.stream.getTracks().forEach((t) => t.stop());
      if (call.audio) call.audio.srcObject = null;
      if (call.cam) call.cam.getTracks().forEach((t) => t.stop());
      if (call.cam || !$('call-out-hangup').hidden) {
        $('call-out-hangup').hidden = true;
        $('call-view').hidden = true;
        $('call-remote').srcObject = null;
        $('call-local').srcObject = null;
      }
      // L'appel est peut-être encore en cours d'écriture : on attend qu'il existe pour le clore.
      if (notify && call.ref) {
        note = (call.ready || Promise.resolve()).then(() => updateDoc(call.ref, { state: notify, endedAt: serverTimestamp() })).then(() => true, () => false);
      }
    }
    // Refusé (« busy ») : l'appel en cours est celui d'un autre, il garde sa place et le son en mode appel (31/12).
    if (active && active.finish === finish) active = null;
    if (android() && !active && !enReponse && !ringing) android().inCall(false);
    setTimeout(startPresence, 500);
    emit(state, note ? { ...info, note } : info);
  };

  (async () => {
    // Un SOS part même abonnement en pause ou tablette verrouillée : tablette.js a déjà vérifié (24/12, un nouvel essai
    // après « Fermer » était refusé sur une tablette verrouillée).
    if (sos && (!fid || !auth.currentUser)) {
      start(); // tablette démarrée sans réseau, pas encore connectée : tout de suite, sans attendre la minute
      finish('failed', null, { reseau: true });
      return;
    }
    if ((!sos && paused()) || !fid || !auth.currentUser) { finish('failed'); return; }
    if (active || enReponse || ringing) { finish('busy'); return; }
    stopPresence();
    call = { ref: null, pc: null, stream: null, stops: [], timer: null, liaison: null, audio: null, video: null, cam: null };
    active = { id: null, outgoing: true, sos: !!sos, finish, stops: call.stops, call };
    if (android()) android().inCall(true);

    // L'appel est écrit TOUT DE SUITE, sans offre : les téléphones sonnent pendant que la tablette
    // ouvre le micro et prépare la liaison. L'offre suit dans le même document (le proche l'attend
    // s'il répond très vite).
    // SOS : si la coupure vient de finir, Firestore attend parfois jusqu'à une minute avant de se reconnecter (la
    // réponse du proche arriverait en retard) ; éteint puis rallumé, il se reconnecte aussitôt.
    if (sos && reseauCoupe) { reseauCoupe = false; disableNetwork(db).then(() => enableNetwork(db)).catch(() => {}); }
    const t0 = performance.now();
    const ref = doc(collection(db, 'families', fid, 'calls'));
    call.ref = ref;
    active.id = ref.id;
    const familyName = familyNameCache || 'Mamie';
    const fiche = {
      callerUid: auth.currentUser.uid,
      callerName: familyName,
      calleeUid: sos ? null : to || null, // jamais toute la famille par erreur
      calleeName: sos ? (sos === 2 ? 'SOS 2' : 'SOS') : toName || null,
      state: 'ringing',
      offer: null,
      answer: null,
      createdAt: serverTimestamp(),
      endedAt: null,
    };
    // Écrit tout de suite au serveur ou refusé (SOS le 24/12, les autres appels le 30/12). setDoc, hors ligne, garde l'appel
    // en mémoire sans rien dire : Mamie croyait la famille appelée, et l'appel partait bien plus tard, déjà fini.
    call.ready = runTransaction(db, async (tx) => { if (done) throw new Error('appel abandonné'); tx.set(ref, fiche); }, { maxAttempts: 1 });
    call.ready.then(() => { call.ecrit = true; }, () => { reseauCoupe = true; });

    // En même temps : micro, relais (déjà en mémoire) et la fiche du proche appelé.
    // La liste de la famille (avec les photos, lourde) se lit à côté.
    const peopleP = familyPeople().catch(() => []);
    // « Ça sonne » dès que l'appel est écrit (les téléphones sont prévenus à ce moment-là).
    call.ready.then(() => {
      if (done) return;
      emit('ringing', { names: toName ? [toName] : [] });
      call.timer = setTimeout(() => finish('missed', 'missed'), OUT_RING_MS);
    }).catch(() => {});
    // Micro ouvert mais appel déjà fini (refusé faute de réseau) : refermé, sinon un micro restait ouvert à chaque essai.
    const micro = navigator.mediaDevices.getUserMedia({ audio: CAMERA.audio, video: false });
    call.ready.catch(() => micro.then((m) => m.getTracks().forEach((t) => t.stop())).catch(() => {}));
    const [, stream, relais, target] = await Promise.all([
      call.ready,
      micro,
      iceServers(),
      to ? getDoc(doc(db, 'families', fid, 'members', to)).then((d) => (d.exists() ? { uid: d.id, ...d.data() } : null)).catch(() => null) : null,
    ]);
    call.stream = stream;
    // Relais demandés pendant la coupure : pas reçus, on les redemande maintenant que le serveur répond.
    const ice = sos && relais.iceServers.length <= STUN.length ? await iceServers() : relais;
    if (done) { call.stream.getTracks().forEach((t) => t.stop()); return; }
    const tEcrit = Math.round(performance.now() - t0);
    peopleP.then((people) => { if (!done && !call.answered) emit('ringing', { names: (target ? [target] : people).map((m) => m.name) }); });
    const pc = new RTCPeerConnection(ice);
    call.pc = pc;
    if (done) { pc.close(); return; }
    call.stream.getTracks().forEach((t) => pc.addTrack(t, call.stream));
    // Une voie vidéo prévue dès le départ, vide : le proche peut allumer sa caméra pendant
    // l'appel sans renégociation, et la tablette répond alors avec la sienne.
    // Forfait presque épuisé : voie vidéo fermée (le proche ne pourra pas « passer en vidéo »).
    call.video = pc.addTransceiver('video', { direction: regime() === 'audio' ? 'inactive' : 'sendrecv' });
    vp8EnPremier(pc);
    call.audio = new Audio();
    call.audio.autoplay = true;
    pc.ontrack = (e) => {
      if (e.track.kind === 'audio') {
        call.audio.srcObject = e.streams[0] || new MediaStream([e.track]);
        call.audio.play().catch(() => {});
        return;
      }
      // Voie vidéo du proche, gardée de côté. La caméra de Mamie ne s'allume JAMAIS d'elle-même :
      // seulement quand le proche a appuyé sur « Passer en vidéo » (answer.video, plus bas).
      call.remoteVideo = e.track;
    };
    const startOutgoingVideo = async (remoteTrack) => {
      if (done || call.cam || call.videoStarting || regime() === 'audio') return;
      call.videoStarting = true;
      try {
        call.cam = await navigator.mediaDevices.getUserMedia({ video: CAMERA.video, audio: false });
      } catch (e) {
        reportCallIncident('camera-sortant', `${e && e.name}: ${e && e.message}`, call.ref && call.ref.id);
        call.cam = null;
      }
      if (done) { if (call.cam) call.cam.getTracks().forEach((t) => t.stop()); return; }
      if (call.cam) call.video.sender.replaceTrack(call.cam.getVideoTracks()[0]).then(() => capVideo(call.pc)).catch(() => {});
      $('call-remote').srcObject = new MediaStream([remoteTrack]);
      $('call-local').srcObject = call.cam;
      $('call-wait').hidden = true;
      $('call-out-hangup').hidden = false;
      $('call-view').hidden = false;
      emit('video', {});
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) addDoc(collection(ref, 'callerCandidates'), e.candidate.toJSON()).catch(() => {});
    };
    // Liaison perdue en cours d'appel : la tablette (elle a fait l'offre) la refait, le proche répond (suivreLiaison).
    // Avant : raccroché au bout de 8 s. tablette.js écrit « Reconnexion… » sous le nom (états reconnecting / reconnected).
    let relie = false;
    const siRelie = () => {
      if (relie || done) return;
      relie = true;
      if (!call.conso) call.conso = suivreConso(pc);
      // Mise en relation lente (de la réponse du proche à la liaison) : détail et chemin notés.
      if (call.answeredAt) {
        const ms = Math.round(performance.now() - call.answeredAt);
        if (ms > 3000) cheminChoisi(pc).then((chemin) => reportCallIncident('lent', `liaison=${ms}ms chemin=${chemin}`, ref.id));
      }
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') siRelie(); };
    pc.oniceconnectionstatechange = () => { if (['connected', 'completed'].includes(pc.iceConnectionState)) siRelie(); };
    call.stops.push(suivreVie(pc, () => {
      if (done) return;
      reportCallIncident('appel-fige', `rien reçu ${Math.round(MUET_MAX_MS / 1000)} s ice=${pc.iceConnectionState}`, ref.id);
      finish('ended', 'ended');
    }));
    call.liaison = suivreLiaison(pc, {
      offrant: true,
      envoyer: (message) => { addDoc(collection(ref, 'callerCandidates'), message).catch(() => {}); },
      ajuster: limitReceive,
      surPerte: () => {
        if (done || !relie) return;
        emit('reconnecting', {});
        // Appel passé en vidéo : l'écran d'attente revient par-dessus l'image figée, avec « Reconnexion… ».
        if (!$('call-out-hangup').hidden) { $('call-wait-name').textContent = call.nom || ''; setStatus('Reconnexion…'); }
      },
      surRetour: () => {
        if (done) return;
        emit('reconnected', {});
        if (!$('call-out-hangup').hidden) { $('call-status').textContent = ''; $('call-wait').hidden = true; capVideo(pc); }
      },
      surAbandon: (ms) => {
        reportCallIncident(relie ? 'audio-coupe' : 'liaison-audio', `perdue ${Math.round(ms / 1000)} s ice=${pc.iceConnectionState}`, ref.id);
        // En pleine conversation : « Appel terminé », comme avant. Jamais reliés : « L'appel n'a pas pu partir ».
        finish(relie ? 'ended' : 'failed', 'ended');
      },
    });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (done) return;
    // « reseau » : le téléphone règle sa vidéo selon le réseau de la tablette (règles du 28/10 requises).
    const r = regime();
    const offre = { type: offer.type, sdp: limitReceive(offer.sdp), reseau: r === 'wifi' ? 'wifi' : 'sim' };
    if (r !== 'wifi' && r !== 'sim') offre.regime = r; // eco | mini | audio : forfait presque épuisé, l'app famille l'explique
    await updateDoc(ref, { offer: offre });
    const tOffre = Math.round(performance.now() - t0);
    if (tOffre > 3000) reportCallIncident('depart-lent', `appel-ecrit+micro=${tEcrit}ms offre=${tOffre}ms`, ref.id);

    // Les candidats du proche peuvent arriver avant sa réponse : la liaison les garde et les redonne après
    // (sinon ils sont refusés et la liaison échoue une fois sur deux).
    let answered = false;
    call.stops.push(onSnapshot(ref, async (snap) => {
      const data = snap.data();
      if (!data || done) return;
      if (data.answer) montrerMicroCoupe(data.answer.name || '', !!data.microCoupe);
      if (data.answer && !answered) {
        answered = true;
        call.answered = true;
        call.answeredAt = performance.now();
        clearTimeout(call.timer);
        try {
          await pc.setRemoteDescription({ type: data.answer.type, sdp: sonRecu(data.answer.sdp) });
        } catch (e) {
          finish('failed', 'ended');
          return;
        }
        call.liaison.rajouter();
        call.liaison.reponseRecue();
        // Cette tablette sait montrer une image debout (voir connectAnswer) : dit au téléphone qui vient de répondre.
        updateDoc(ref, { 'answer.debout': true }).catch(() => {});
        // Forfait à 80 % franchi pendant un appel passé en vidéo : retour à l'appel sans image (écran d'appel de Mamie).
        call.stops.push(suivreRegime(pc, ref, () => {
          if (done) return;
          if (call.cam) { call.cam.getTracks().forEach((t) => t.stop()); call.cam = null; call.video.sender.replaceTrack(null).catch(() => {}); }
          $('call-out-hangup').hidden = true;
          $('call-view').hidden = true;
          $('call-remote').srcObject = null;
          $('call-local').srcObject = null;
        }));
        call.nom = data.answer.name || '';
        // La photo du proche si la liste est déjà là (au plus 1,5 s d'attente), sinon son prénom seul.
        const people = await Promise.race([peopleP, new Promise((r) => setTimeout(() => r([]), 1500))]);
        const who = people.find((m) => m.uid === data.answer.uid) || (target && target.uid === data.answer.uid ? target : {});
        emit('connected', { uid: data.answer.uid || null, name: data.answer.name || who.name || '', face: who.face || null });
      }
      // Le proche a allumé sa caméra (geste volontaire sur son téléphone) : Mamie passe en vidéo.
      if (answered && data.answer && data.answer.video === true && !call.cam && call.remoteVideo) {
        startOutgoingVideo(call.remoteVideo);
      }
      if (data.state === 'ended') finish('ended');
      if (data.state === 'declined' || data.state === 'missed') finish('missed');
    }));
    call.stops.push(onSnapshot(collection(ref, 'calleeCandidates'), (snap) => {
      snap.docChanges().forEach((c) => {
        if (c.type === 'added') call.liaison.recevoir(c.doc.data());
      });
    }, () => {}));
  })().catch((e) => {
    console.warn('Appel sortant', e);
    reportCallIncident('depart-audio', `${e && e.name}: ${e && e.message}`, call && call.ref ? call.ref.id : null);
    // L'écriture de l'appel a échoué (et pas le micro) : c'est le réseau.
    const reseau = !!sos && !!call && !!call.ready && !!e && /(^|\/)(unavailable|deadline-exceeded|cancelled|internal|unknown|network-request-failed)$/.test(String(e.code || ''));
    finish('failed', call && call.ref ? 'ended' : null, { reseau });
  });

  // abandon : SOS par internet laissé de côté au profit de la carte SIM (A47) ; noté « missed », pas « ended »,
  // pour que le serveur ne l'annonce pas comme un appel manqué ordinaire (essai 1 : rien ; essai 2 : l'alerte SOS).
  return { hangup: () => finish('ended', 'ended'), abandon: () => { if (sos && call && !call.ecrit) reseauCoupe = true; finish('missed', 'missed'); } };
};

// ---------- Garde-fou (tablette.js, gardeFouEcrans) ----------
// État des appels par internet : 'connecte' (conversation en cours, à ne jamais couper),
// 'sonne', 'actif' (appel en préparation) ou '' (rien).
window.papoteAppelsEtat = () => {
  const pc = active && (active.outgoing ? active.call && active.call.pc : active.pc);
  if (pc && pc.connectionState === 'connected') return 'connecte';
  if (ringing) return 'sonne';
  return active || enReponse ? 'actif' : '';
};
// Écran d'appel resté bloqué sans conversation : tout est refermé, caméra et micro compris,
// comme à la fin d'un appel (l'appel est marqué terminé pour l'appelant).
window.papoteAppelsReset = () => {
  if (ringing) { const id = ringing.id; hideRing(); refuseCall(id); }
  if (enReponse) { refuseCall(enReponse); enReponse = null; }
  if (active && active.outgoing && active.finish) active.finish('ended', 'ended');
  else if (active) hangup('Appel terminé');
  $('call-out-hangup').hidden = true;
  closeView();
};

// Maintenance : la tablette quitte la famille (commande ADB « leave »).
window.papoteAppelsLeave = async () => {
  try {
    const u = auth.currentUser;
    if (fid && u) await deleteDoc(doc(db, 'families', fid, 'members', u.uid));
  } catch (e) { console.error(e); }
  try { localStorage.removeItem(FID_KEY); } catch (e) { /* pas de stockage */ }
  fid = null;
};

// La tablette n'est plus dans sa famille (supprimée, ou installation annulée) : on oublie la famille et
// on se remet en attente du prochain jumelage (start réessaie toutes les minutes tant qu'il n'y en a pas).
let forgetting = false;
window.papoteAppelsForget = () => {
  try { localStorage.removeItem(FID_KEY); } catch (e) { /* pas de stockage */ }
  if (!fid || forgetting) return;
  fid = null;
  forgetting = true;
  setTimeout(() => { forgetting = false; start(); }, 5_000);
};

// Appel par la carte SIM fini (tablette.js, onGsm) : noté dans les appels de la famille, pour la cloche des proches
// (Tanguy, 17/12 : « les appels SIM doivent aussi apparaître »). Jamais « ringing » : rien ne sonne, aucune fonction
// du serveur ne réagit (appelsSonnerie, reveilAppel ne lisent que « ringing ») ; effacé avec les vieux appels
// (menage.js). sortant : Mamie appelle ; uid/nom : le proche ; repondu : la conversation a eu lieu. Les appels du SOS
// ne passent pas ici (ils ont leur ligne SOS). Hors ligne : l'écriture attend le réseau tant que la page vit.
window.papoteNoterAppelSim = ({ sortant = false, uid = '', nom = '', repondu = false } = {}) => {
  const u = auth.currentUser;
  if (!fid || !u || !uid) return;
  const mamie = (familyNameCache || 'Mamie').slice(0, 60);
  const proche = String(nom || '').slice(0, 60);
  const data = {
    sim: true,
    callerUid: sortant ? u.uid : String(uid),
    callerName: sortant ? mamie : proche,
    calleeUid: sortant ? String(uid) : null,
    calleeName: sortant ? proche : null,
    state: repondu ? 'ended' : 'missed',
    createdAt: serverTimestamp(),
    endedAt: serverTimestamp(),
  };
  if (repondu) data.answer = sortant ? { uid: String(uid), name: proche } : { uid: u.uid };
  addDoc(collection(db, 'families', fid, 'calls'), data).catch((e) => console.warn('Appel SIM non noté', e));
};

// La tablette vient d'entrer dans sa famille (fin de l'installation chez Mamie) ou de retrouver le réseau :
// on rejoint tout de suite, sans attendre le réessai de la minute. Avant (parcours de Mamie, 11/11), la
// première photo envoyée juste après l'installation mettait jusqu'à 2 minutes à s'afficher, et un appel
// passé dans la première minute ne sonnait pas.
window.papoteAppelsRejoindre = () => { if (!fid && !forgetting) start(); };

$('ring-answer').addEventListener('click', answer);
// « Refuser » (31/12) : l'appel devient « declined », le proche lit « Ne peut pas répondre pour le moment », et l'accueil de
// Mamie garde la carte « Julie a essayé de vous appeler ». Sans effet la première seconde : un doigt déjà parti vers un jeu
// ou l'accueil ne refuse pas l'appel qui vient de s'afficher dessous.
const REFUS_GARDE_MS = 1000;
$('ring-refuse').addEventListener('click', () => {
  if (!ringing || Date.now() - ringing.depuis < REFUS_GARDE_MS) return;
  const { id, data } = ringing;
  hideRing();
  updateDoc(doc(db, 'families', fid, 'calls', id), { state: 'declined', endedAt: serverTimestamp() }).catch(() => {});
  noteEssai(data);
  journalVisage('Sonnerie vidéo : « Refuser » touché');
});
// Appel lancé par Mamie : finish ; appel d'un proche (bouton à l'écran pendant tout l'appel établi) : hangup, qui
// écrit « ended » sur l'appel : l'app du proche l'apprend et raccroche de son côté.
$('call-out-hangup').addEventListener('click', () => { if (active && active.finish) active.finish('ended', 'ended'); else if (active) hangup('Appel terminé'); });
$('call-remote').addEventListener('playing', () => { if (active) $('call-wait').hidden = true; });
// Image du proche debout (téléphone tenu debout) : montrée entière sur le fond crème, au lieu de remplir l'écran en
// coupant la tête et le buste. Couchée : elle remplit l'écran, comme avant.
const formeImage = () => {
  const v = $('call-remote');
  v.classList.toggle('debout', v.videoHeight > v.videoWidth);
};
['loadedmetadata', 'resize', 'emptied'].forEach((e) => $('call-remote').addEventListener(e, formeImage));

// Écoute en direct du marqueur de changement : la tablette se met à jour aussitôt,
// et l'app Android peut espacer ses vérifications (moins de lectures, donc moins de coûts).
// Nom de la famille (« Mamie »), gardé pour les appels sortants : pas de lecture au moment d'appeler.
let familyNameCache = '';

let stopFamily = null;
function watchFamily() {
  if (modePush) {
    // Le serveur réveille l'app Android à chaque changement (type 'famille') ; ici, seulement le nom.
    getDoc(doc(db, 'families', fid)).then((snap) => { familyNameCache = (snap.data() && snap.data().name) || familyNameCache; }).catch(() => {});
    if (android() && android().realtime) android().realtime(true);
    return;
  }
  let first = true;
  stopFamily = onSnapshot(doc(db, 'families', fid), (snap) => {
    familyNameCache = (snap.data() && snap.data().name) || familyNameCache;
    if (first) { first = false; return; }
    if (android() && android().changed) android().changed();
  }, (err) => {
    console.error('Écoute de la famille', err);
    if (android() && android().realtime) android().realtime(false);
    // Souvent la famille vient d'être supprimée : la tablette vérifie tout de suite.
    if (android() && android().changed) android().changed();
  });
  if (android() && android().realtime) android().realtime(true);
}

let starting = false;
let startAgain = false;
let startRetry = null;
async function start() {
  if (starting) { startAgain = true; return; }
  starting = true;
  clearTimeout(startRetry);
  try {
    fid = await joinFamily();
  } catch (e) {
    console.error('Appels : connexion impossible', e);
  }
  starting = false;
  if (!fid) {
    // Tablette pas encore reliée ou hors ligne : on réessaie dans une minute, ou tout de suite si
    // l'app Android a annoncé entre-temps que la tablette est entrée dans sa famille.
    startRetry = setTimeout(start, startAgain ? 0 : 60_000);
    startAgain = false;
    return;
  }
  startAgain = false;
  closeStaleCalls();
  modePush = modeReseau() !== 'direct';
  if (modePush) console.info('Appels : réveil par le serveur, pas d\'écoute ouverte');
  watchCalls();
  watchVersion();
  iceServers().catch(() => {}); // relais prêt avant le premier appel
  // Détection du visage chargée à l'avance (puis gardée en cache) pour décrocher sans attendre.
  setTimeout(faceDetector, 20_000);
  watchFamily();
  watchCommands();
  surveillanceTimer = setTimeout(surveillerPush, 15_000);
}

// ---------- Test du son à l'installation ----------
// Le téléphone du proche écrit families/{fid}/commands/{id} { type: 'son', quoi: 'sonnerie' | 'voix' | 'appel',
// volume, parle?, target: ce compte, state: 'pending' } seulement quand on touche « Écouter » : la tablette
// joue tout de suite (Android, testSon, qui coupe l'essai d'avant : un seul son à la fois) et répond sur l'ordre
// (Tanguy, 29/12 : l'appli disait « Elle sonne » avant la tablette, et rien ne l'arrêtait) :
//   state 'running' quand on l'ENTEND vraiment ;
//   puis 'done' + result 'fini', 'appel' (un vrai appel arrive) ou 'remplace' (un autre essai) ;
//   ou 'failed' + result 'occupee' (déjà en appel), 'ancienne' (plus de 2 minutes) ou 'son' (pas pu être joué).
// « Arrêter » sur le téléphone efface l'ordre : la tablette se tait. Changer un volume ne joue rien.
// Seuls les essais de VOLUME sonnent ici (Tanguy, 09/12) : une sonnerie qu'on choisit s'écoute sur le téléphone
// du proche. Une appli d'avant demandait encore d'écouter un son choisi (champ son, ou quoi 'arrivee') : la
// tablette ne joue rien (elle sonnait à la place du téléphone, ou disait une phrase), l'ordre est seulement marqué fait.
const essaiDeVolume = (d) => d.type === 'son' && typeof d.son !== 'string' && d.quoi !== 'arrivee';
let stopCommands = null;
const ordresVus = new Set();
// Plusieurs essais lus d'un coup (tablette réveillée, réseau revenu) : seul le dernier demandé joue,
// les autres sont seulement marqués faits (un seul son à la fois).
const quand = (d) => (d.createdAt && d.createdAt.toMillis ? d.createdAt.toMillis() : heureServeur());
function traiterOrdres(docs) {
    // Seulement les ordres de la page (essai du son, « Vérifier la caméra ») : les autres (état, redémarrage, Wi-Fi…)
    // sont ceux d'Android (Sync.java), qui écrit leur réponse. Avant le 14/12, tous étaient marqués « faits » ici :
    // une réponse d'Android arrivée après aurait trouvé l'ordre déjà fermé, sans son texte.
    const nouveaux = docs.filter((d0) => !ordresVus.has(d0.id) && ['son', 'camera'].includes(d0.data().type));
    nouveaux.forEach((d0) => ordresVus.add(d0.id));
    const cameras = nouveaux.filter((d0) => d0.data().type === 'camera').sort((a, c) => quand(a.data()) - quand(c.data()));
    // Un seul écran à la fois : la dernière demande est suivie, une plus ancienne lue en même temps est refermée.
    cameras.slice(0, -1).forEach((d0) => repondreVerif(d0.ref, 'failed', 'ancienne'));
    if (cameras.length) verifierCamera(cameras[cameras.length - 1]);
    const sons = nouveaux.filter((d0) => d0.data().type === 'son');
    const essais = sons.filter((d0) => essaiDeVolume(d0.data()));
    const recents = essais.filter((d0) => heureServeur() - quand(d0.data()) < 120_000);
    const dernier = recents.reduce((a, d0) => (!a || quand(d0.data()) >= quand(a.data()) ? d0 : a), null);
    sons.forEach((d0) => {
      if (d0 === dernier) return;
      if (recents.includes(d0)) repondreEssai(d0.ref, 'done', 'remplace');
      else if (essais.includes(d0)) repondreEssai(d0.ref, 'failed', 'ancienne');
      else repondreEssai(d0.ref, 'done');
    });
    if (dernier) lancerEssaiSon(dernier);
}

const repondreEssai = (ref, state, result) => updateDoc(ref, result ? { state, result } : { state })
  .catch((e) => console.warn('Test du son : état', e && e.code)); // ordre déjà effacé par le téléphone
// Essais dont Android n'a pas encore dit la fin. Sans nouvelles de lui (page rechargée, voix bloquée) : 25 s au plus.
const ESSAI_SON_MAX_MS = 25_000;
const essaisSon = new Map(); // id de l'ordre → { ref, d, commence, stop, garde }
function lancerEssaiSon(d0) {
  const d = d0.data();
  if (ringing || enReponse || active || (window.Papote && window.Papote.gsmEnCours && window.Papote.gsmEnCours())) { repondreEssai(d0.ref, 'failed', 'occupee'); return; }
  if (!android() || !android().testSon) { repondreEssai(d0.ref, 'failed', 'son'); return; }
  const essai = { ref: d0.ref, d, commence: false };
  essaisSon.set(d0.id, essai);
  essai.garde = setTimeout(() => {
    android().arreterSon(d0.id);
    window.papoteEssaiSon({ id: d0.id, etat: essai.commence ? 'fin' : 'echec' });
  }, ESSAI_SON_MAX_MS);
  // « Arrêter », ou fenêtre fermée sur le téléphone : il efface l'ordre.
  essai.stop = onSnapshot(d0.ref, (snap) => {
    if (snap.exists() || !essaisSon.has(d0.id)) return;
    oublierEssai(d0.id);
    android().arreterSon(d0.id);
  }, () => {});
  android().testSon(d.quoi === 'sonnerie' || d.quoi === 'appel' ? d.quoi : 'voix', Number(d.volume) || 80, typeof d.parle === 'string' ? d.parle : '', d0.id);
}
function oublierEssai(id) {
  const essai = essaisSon.get(id);
  essaisSon.delete(id);
  clearTimeout(essai.garde);
  essai.stop();
  if (!essaisSon.size) cacherMotEssai();
}
// Android (EssaiSon.java) : 'debut' quand le son sort, puis 'fin', 'appel', 'remplace' ou 'echec'.
window.papoteEssaiSon = ({ id, etat }) => {
  const essai = essaisSon.get(id);
  if (!essai) return;
  if (etat === 'debut') {
    if (essai.commence) return;
    essai.commence = true;
    repondreEssai(essai.ref, 'running');
    motEssaiSon(essai.d);
    return;
  }
  oublierEssai(id);
  if (etat === 'echec') repondreEssai(essai.ref, 'failed', 'son');
  else repondreEssai(essai.ref, 'done', etat === 'fin' ? 'fini' : etat);
};

// ---------- « Vérifier la caméra » ----------
// Tanguy, 14/12 : la tablette a été déplacée, un proche est à côté de Mamie. Dans l'appli (Réglages), il touche
// « Vérifier la caméra » : son téléphone écrit families/{fid}/commands/{id} { type: 'camera', target: ce compte,
// state: 'pending' }. La tablette montre alors l'image de sa caméra sur tout l'écran, avec un cadre là où doit se
// trouver le visage ; le cadre passe au vert quand le visage est bien vu (le même détecteur que le décroché au
// visage, rangé dans la tablette). Elle répond sur l'ordre, que le téléphone suit en direct :
//   state 'running' + vue : 'cherche' (la caméra s'ouvre), 'personne', 'loin', 'pres', 'haut', 'bas', 'cote', 'bien' ;
//   state 'done' + result 'ok' (visage bien vu, écran refermé tout seul), 'fermee' (« Fermer » sur la tablette),
//     'duree' (2 minutes), 'interrompue' (un appel, un rappel, un SOS est passé devant) ;
//   state 'failed' + result 'occupee' (appel ou SOS en cours), 'camera' (caméra ou détecteur pas ouverts),
//     'ancienne' (demande de plus d'une minute, ou remplacée par une plus récente).
// L'ordre effacé par le téléphone (« Terminer », fenêtre fermée) : l'écran se ferme aussi.
// Aucun écran ne reste : 2 minutes au plus, puis l'accueil ; rien n'est envoyé ni gardé de l'image.
const VERIF_MAX_MS = 120_000;
const VERIF_FRAIS_MS = 60_000;
const VERIF_COUP_MS = 300;
const VERIF_BIEN_MS = 2500;  // visage bien vu sans interruption : c'est bon
const VERIF_FIN_MS = 3500;   // « C'est parfait » reste ce temps, puis l'accueil
const VERIF_ECRIRE_MS = 1000; // au plus une écriture par seconde vers le téléphone
// En fractions de l'image : le milieu du visage doit se trouver dans VERIF_ZONE ; l'ovale dessiné à l'écran
// (VERIF_OVALE, de la forme d'un visage) est un peu plus étroit : un visage qui le remplit est toujours accepté.
const VERIF_ZONE = { x0: 0.25, x1: 0.75, y0: 0.14, y1: 0.86 };
const VERIF_OVALE = { x0: 0.32, x1: 0.68, y0: 0.14, y1: 0.86 };
// Le même seuil que le décroché (FACE_MIN_WIDTH) : vert ici = la tablette décrochera. Pas plus exigeant : dans son
// fauteuil, Mamie regarde la tablette à 85 cm (mesure du 14/12), et il ne faut pas lui dire « trop loin ».
const VERIF_LARGEUR = FACE_MIN_WIDTH;
const VERIF_TROP_PRES = 0.6;
const VERIF_TEXTES = {
  cherche: ['La caméra s\'ouvre…', ''],
  personne: ['Installez-vous devant la tablette', 'Votre visage doit apparaître dans le rond.'],
  loin: ['Vous êtes un peu loin', 'Rapprochez la tablette.'],
  pres: ['Vous êtes très près', 'Reculez un peu la tablette.'],
  haut: ['Votre visage est trop haut', 'Relevez un peu la tablette.'],
  bas: ['Votre visage est trop bas', 'Baissez un peu la tablette.'],
  cote: ['Votre visage est sur le côté', 'Tournez la tablette vers vous.'],
  bien: ['On vous voit bien', 'Ne bougez plus…'],
  parfait: ['C\'est parfait', 'La tablette est bien placée.'],
};

// Ce que la caméra voit, d'après le dernier coup d'œil (look.vu de makeLooker).
function verdictVisage(vu) {
  if (!vu || !(vu.largeur > 0) || vu.cx === null) return 'personne';
  if (vu.largeur < VERIF_LARGEUR) return 'loin';
  if (vu.largeur > VERIF_TROP_PRES) return 'pres';
  const dedansX = vu.cx >= VERIF_ZONE.x0 && vu.cx <= VERIF_ZONE.x1;
  const dedansY = vu.cy >= VERIF_ZONE.y0 && vu.cy <= VERIF_ZONE.y1;
  if (dedansX && dedansY) return 'bien';
  // Image livrée couchée par la caméra (angle 90 ou 270) : haut et bas ne veulent plus rien dire, on reste général.
  if (!dedansY && vu.angle === 0) return vu.cy < VERIF_ZONE.y0 ? 'haut' : 'bas';
  return 'cote';
}
window.papoteVerdictVisage = verdictVisage; // pour les essais

function repondreVerif(ref, state, result, vue) {
  const donnees = { state };
  if (result) donnees.result = result;
  if (vue) donnees.vue = vue;
  if (state !== 'running') donnees.doneAt = serverTimestamp();
  return updateDoc(ref, donnees).catch((e) => console.warn('Vérifier la caméra : réponse', e && e.code));
}

// L'ovale suit l'image telle qu'elle est montrée (elle remplit l'écran, ses bords dépassent : object-fit cover).
function placerZoneVerif() {
  const video = $('verif-video');
  const W = window.innerWidth;
  const H = window.innerHeight;
  const vw = video.videoWidth || 4;
  const vh = video.videoHeight || 3;
  const k = Math.max(W / vw, H / vh);
  const x = (f) => (W - vw * k) / 2 + f * vw * k;
  const y = (f) => (H - vh * k) / 2 + f * vh * k;
  // Jamais sous le texte du haut ni sous « Fermer » : le cadre montré s'arrête aux marges de l'écran.
  const haut = Math.max(y(VERIF_OVALE.y0), H * 0.2);
  const bas = Math.min(y(VERIF_OVALE.y1), H * 0.8);
  const gauche = Math.max(x(VERIF_OVALE.x0), W * 0.06);
  const droite = Math.min(x(VERIF_OVALE.x1), W * 0.94);
  const z = $('verif-zone').style;
  z.left = `${gauche}px`;
  z.top = `${haut}px`;
  z.width = `${droite - gauche}px`;
  z.height = `${bas - haut}px`;
}
window.addEventListener('resize', () => { if (verif) placerZoneVerif(); });

function montrerVerif(v, vue) {
  if (v.montre === vue) return;
  v.montre = vue;
  const [titre, aide] = VERIF_TEXTES[vue] || VERIF_TEXTES.personne;
  $('verif-titre').textContent = titre;
  $('verif-aide').textContent = aide;
  $('verif-camera').classList.toggle('bien', vue === 'bien' || vue === 'parfait');
}

// Vers le téléphone : seulement quand ce qui est vu change, et au plus une fois par seconde.
function direVerif(v, vue) {
  v.aDire = vue;
  if (v.ecriture) return;
  const ecrire = () => {
    v.ecriture = null;
    if (verif !== v || v.aDire === v.dit) return;
    v.dit = v.aDire;
    repondreVerif(v.ref, 'running', '', v.dit);
    v.ecriture = setTimeout(ecrire, VERIF_ECRIRE_MS);
  };
  ecrire();
}

async function verifierCamera(d0) {
  const d = d0.data();
  if (heureServeur() - quand(d) > VERIF_FRAIS_MS) { repondreVerif(d0.ref, 'failed', 'ancienne'); return; }
  // Une vérification déjà à l'écran : la nouvelle demande la remplace (le proche a touché « Réessayer »).
  if (verif) fermerVerif('ancienne', 'failed');
  let libre = !ringing && !enReponse && !active && !paused();
  try { if (libre && window.Papote && window.Papote.verifCamera) libre = window.Papote.verifCamera(true) !== false; } catch (e) { /* page sans cette aide : on continue */ }
  if (!libre) { repondreVerif(d0.ref, 'failed', 'occupee'); return; }
  const v = { ref: d0.ref, id: d0.id, stream: null, timer: null, fin: null, stop: null, ecriture: null, dit: '', aDire: '', montre: '', depuis: 0, bien: 0, suite: '', pareil: 0, debut: Date.now(), coups: 0, plusGrand: 0 };
  verif = v;
  stopPresence(); // la caméra passe à la vérification
  const ecran = $('verif-camera');
  ecran.classList.remove('image', 'bien', 'sort');
  $('verif-fermer').hidden = true;
  montrerVerif(v, 'cherche');
  ecran.hidden = false;
  direVerif(v, 'cherche');
  // Quoi qu'il arrive (caméra muette, page figée sur une image) : l'accueil revient au bout de 2 minutes.
  v.fin = setTimeout(() => fermerVerif('duree'), VERIF_MAX_MS);
  // Le téléphone retire l'ordre (« Terminer », fenêtre fermée, téléphone parti) : l'écran se ferme.
  v.stop = onSnapshot(d0.ref, (snap) => { if (verif === v && !snap.exists() && !horsLigne(snap)) fermerVerif(''); }, () => {});
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: CAMERA.video });
  } catch (e) {
    journalVisage(`Vérifier la caméra : caméra indisponible (${(e && e.name) || ''} ${(e && e.message) || e})`);
    if (verif === v) fermerVerif('camera', 'failed');
    return;
  }
  if (verif !== v) { stream.getTracks().forEach((t) => t.stop()); return; }
  v.stream = stream;
  const video = $('verif-video');
  video.srcObject = stream;
  video.play().catch(() => {});
  const detector = await faceDetector();
  if (verif !== v) return;
  if (!detector) {
    journalVisage('Vérifier la caméra : détecteur pas démarré');
    fermerVerif('camera', 'failed');
    return;
  }
  const look = makeLooker(video, detector);
  const tick = () => {
    if (verif !== v) return;
    if (video.readyState >= 2 && video.videoWidth) {
      if (!ecran.classList.contains('image')) {
        placerZoneVerif();
        ecran.classList.add('image');
        $('verif-fermer').hidden = false;
      }
      try { look(); } catch (e) { console.warn('Vérifier la caméra : détection', e); }
      v.coups += 1;
      v.plusGrand = Math.max(v.plusGrand, look.vu.largeur || 0);
      const vue = verdictVisage(look.vu);
      // Deux coups d'œil d'accord avant de changer ce qui est dit : le cadre ne clignote pas entre deux avis.
      if (vue === v.suite) v.pareil += 1; else { v.suite = vue; v.pareil = 1; }
      if (v.pareil >= 2 || !v.montre || v.montre === 'cherche') {
        if (vue === 'bien') { if (!v.bien) v.bien = Date.now(); } else v.bien = 0;
        montrerVerif(v, vue);
        direVerif(v, vue);
      }
      if (v.bien && Date.now() - v.bien >= VERIF_BIEN_MS) {
        // C'est bon : « C'est parfait » un instant, la caméra déjà éteinte, puis l'accueil.
        montrerVerif(v, 'parfait');
        $('verif-fermer').hidden = true;
        repondreVerif(v.ref, 'done', 'ok', 'bien');
        v.repondu = true;
        eteindreVerif(v, true);
        clearTimeout(v.fin);
        v.fin = setTimeout(() => fermerVerif('ok'), VERIF_FIN_MS);
        return;
      }
    }
    v.timer = setTimeout(tick, VERIF_COUP_MS);
  };
  tick();
}

// Caméra éteinte (son voyant aussi) ; `garderImage` : la dernière image reste à l'écran sous « C'est parfait ».
function eteindreVerif(v, garderImage) {
  clearTimeout(v.timer);
  if (v.stream) {
    if (garderImage) { try { $('verif-video').pause(); } catch (e) { /* rien */ } }
    v.stream.getTracks().forEach((t) => t.stop());
    v.stream = null;
  }
  if (!garderImage) $('verif-video').srcObject = null;
}

// Ferme l'écran et répond au téléphone (sauf `result` vide : l'ordre a été retiré par le téléphone, rien à écrire).
function fermerVerif(result, state = 'done') {
  const v = verif;
  if (!v) return;
  verif = null;
  clearTimeout(v.fin);
  clearTimeout(v.ecriture);
  if (v.stop) v.stop();
  eteindreVerif(v, false);
  if (result && !v.repondu) repondreVerif(v.ref, state, result, v.dit && v.dit !== 'cherche' ? v.dit : '');
  journalVisage(`Vérifier la caméra : ${result || 'retirée par le téléphone'}, ${Math.round((Date.now() - v.debut) / 1000)} s, coups d'œil ${v.coups}, plus grand visage ${Math.round(v.plusGrand * 100)} %`);
  const ecran = $('verif-camera');
  ecran.classList.add('sort');
  setTimeout(() => { if (!verif) { ecran.hidden = true; ecran.classList.remove('sort', 'image', 'bien'); } }, 300);
  try { if (window.Papote && window.Papote.verifCamera) window.Papote.verifCamera(false); } catch (e) { /* rien */ }
  setTimeout(startPresence, 500); // la caméra revient aux envois et aux rappels qui attendent d'être vus
}
// Pour tablette.js : un appel par la carte SIM, un SOS, un rappel passe devant.
window.papoteVerifFermer = (pourquoi) => fermerVerif(pourquoi || 'interrompue');
$('verif-fermer').addEventListener('click', () => fermerVerif('fermee'));
// Pendant un essai du son, un mot calme à l'écran (Tanguy, 14/12 : une sonnerie sans appel derrière peut faire croire
// à Mamie qu'elle a raté quelqu'un) : « Julie essaie le son. Ce n'est pas un appel. » Le prénom vient de la fiche du
// proche qui a demandé l'essai ; sans prénom lisible : « Un proche ». Le mot arrive avec le son et reste 2 s
// après lui, le temps de le lire ; un nouvel essai le remplace. Aucun bouton : rien à toucher.
const MOT_ESSAI_RESTE_MS = 2000;
let motEssaiTimer = null;
let motEssaiDe = null;
function cacherMotEssai() {
  motEssaiDe = null;
  clearTimeout(motEssaiTimer);
  motEssaiTimer = setTimeout(() => { const mot = document.getElementById('mot-essai-son'); if (mot) mot.hidden = true; }, MOT_ESSAI_RESTE_MS);
}
function motEssaiSon(d) {
  motEssaiDe = d;
  const montrer = (nom) => {
    if (motEssaiDe !== d) return; // le son est déjà fini, ou un autre essai a pris la place
    let mot = document.getElementById('mot-essai-son');
    if (!mot) {
      mot = document.createElement('div');
      mot.id = 'mot-essai-son';
      mot.className = 'mot-essai-son';
      mot.setAttribute('role', 'status');
      document.body.appendChild(mot);
    }
    mot.innerHTML = '';
    const t = document.createElement('p');
    t.className = 'mot-essai-titre';
    t.textContent = `${nom} essaie le son.`;
    const s2 = document.createElement('p');
    s2.textContent = 'Ce n\'est pas un appel.';
    mot.appendChild(t);
    mot.appendChild(s2);
    mot.hidden = false;
    clearTimeout(motEssaiTimer);
  };
  const uid = typeof d.createdBy === 'string' ? d.createdBy : '';
  if (!uid || !fid) { montrer('Un proche'); return; }
  getDoc(doc(db, 'families', fid, 'members', uid))
    .then((snap) => { const n = snap.exists() ? snap.data().name : ''; montrer(typeof n === 'string' && n.trim() ? n.trim().slice(0, 30) : 'Un proche'); })
    .catch(() => montrer('Un proche'));
}
const ordresEnAttente = () => query(collection(db, 'families', fid, 'commands'), where('target', '==', auth.currentUser.uid), where('state', '==', 'pending'));
function lireOrdres() {
  if (!fid || !auth.currentUser) return Promise.resolve();
  return getDocs(ordresEnAttente()).then((snap) => traiterOrdres(snap.docs)).catch((e) => console.warn('Test du son : lecture', e && e.code));
}
function watchCommands() {
  const u = auth.currentUser;
  if (!u || !fid) return;
  if (modePush) { lireOrdres(); return; }
  stopCommands = onSnapshot(ordresEnAttente(), (snap) => {
    traiterOrdres(snap.docChanges().filter((c) => c.type === 'added').map((c) => c.doc));
  }, (err) => console.warn('Test du son : écoute impossible', err && err.code));
}

// ---------- Réveil par le serveur ----------
// Avec l'app Android reliée à Firebase (google-services.json à la construction), le serveur réveille
// la tablette par notification push (Push.java, functions/reveil.js) : la page ne garde plus
// d'écoute ouverte en permanence (≈ 100 Mo par mois sur la carte SIM, mesuré le 28/10). Elle relit à
// la demande : appels qui sonnent, ordres, nom de la famille. Sans push (ancienne construction,
// services Google absents, jeton pas encore écrit), l'écoute en direct reste, comme avant ; dès que
// le jeton est écrit (quelques secondes après le démarrage), les écoutes sont fermées.
let modePush = false;
let surveillanceTimer = null;
function pushPret() {
  try { return !!(android() && android().pushReady && android().pushReady()); } catch (e) { return false; }
}
// Push en panne : Android décide du secours (SecoursPush.java), pas la page.
//   'direct'  écoutes en direct rouvertes, pour ne manquer aucun appel : 24 h AU PLUS, comptées et gardées par Android ;
//   'bride'   les 24 h sont dépensées : écoutes fermées, appels et ordres relus toutes les 5 min (les envois
//             suivent le tour de Sync, 5 min aussi). Sans ce verrou, un push en panne coûtait ≈ 100 Mo par mois
//             de carte SIM sans que personne le sache (Tanguy, 19/11).
// Ancienne app Android sans modeReseau : comme avant (push, sinon écoute directe).
const RELECTURE_BRIDE_MS = 5 * 60_000;
let derniereRelectureBride = 0;
function modeReseau() {
  try {
    const a = android();
    const m = a && a.modeReseau ? a.modeReseau() : '';
    if (m === 'push' || m === 'direct' || m === 'bride') return m;
  } catch (e) { /* ancien pont */ }
  return pushPret() ? 'push' : 'direct';
}
// Renouvellement d'avance du jeton de connexion (SDK web : toutes les heures, tant que Firestore est branché) :
// coupé quand les écoutes sont fermées (07/12, fil « Réduire la conso SIM »). Il doublait celui de l'app Android :
// 24 échanges par jour, ≈ 7 Mo par mois sur la SIM. Sans écoute ouverte, la page ne s'en sert pas ; à la première
// lecture (appel, ordre), le SDK renouvelle le jeton s'il a expiré. Méthodes internes du SDK 12.19 : si elles
// disparaissent à une mise à jour, rien ne casse, on retrouve juste l'ancien comportement.
function renouvellementJeton(actif) {
  try {
    const f = actif ? auth._startProactiveRefresh : auth._stopProactiveRefresh;
    if (typeof f === 'function') f.call(auth);
  } catch (e) { /* SDK différent : comme avant */ }
}
// Dans les deux sens, vérifié chaque minute (appel local, sans réseau) : l'app Android ne dit « prêt »
// qu'après un ping du serveur, et retire sa confiance si le contrôle quotidien échoue.
function surveillerPush() {
  if (!fid) return;
  // modePush : « écoutes fermées » (push qui marche, ou secours bridé).
  const mode = modeReseau();
  const pret = mode !== 'direct';
  if (pret && !modePush) {
    modePush = true;
    [stopCalls, stopFamily, stopCommands, stopVersion].forEach((stop) => { if (stop) stop(); });
    stopCalls = stopFamily = stopCommands = stopVersion = null;
    console.info(mode === 'bride' ? 'Appels : push en panne depuis trop longtemps, secours bridé, écoutes fermées'
      : 'Appels : réveil par le serveur, écoutes fermées');
    derniereRelectureBride = Date.now();
    lireAppels();
    lireOrdres();
  } else if (!pret && modePush) {
    modePush = false;
    console.warn('Appels : réveil par le serveur incertain, écoutes en direct rouvertes');
    watchCalls();
    watchVersion();
    watchFamily();
    watchCommands();
  } else if (mode === 'bride' && Date.now() - derniereRelectureBride >= RELECTURE_BRIDE_MS) {
    derniereRelectureBride = Date.now();
    lireAppels();
    lireOrdres();
  }
  // Relu chaque minute (relecture Fable 07/12) : la page démarre souvent déjà en mode push, et Firestore rallume le
  // renouvellement en se branchant. Pendant une sonnerie ou un appel, il reste allumé (flux ouverts).
  renouvellementJeton(!modePush || !!ringing || !!enReponse || !!active);
  clearTimeout(surveillanceTimer);
  surveillanceTimer = setTimeout(surveillerPush, 60_000);
}
// Réveil reçu par l'app Android (Papote.onPush dans tablette.js) : { type: 'appel' | 'ordre' | 'famille' }.
window.papoteReveil = (type) => {
  if (!fid) return;
  if (type === 'appel') lireAppels();
  else if (type === 'ordre') lireOrdres();
  else if (type === 'famille') watchFamily(); // le nom de la famille, si elle a été renommée
};

// Sur une tablette faite pour être tenue debout, la caméra se retrouve sur le côté une fois
// couchée. On range alors Mamie (son rond et sa petite vidéo) du côté de la caméra :
// elle regarde vers l'objectif et se voit de face.
function placeCamera() {
  const o = screen.orientation;
  const angle = o ? o.angle : (window.orientation || 0);
  const landscape = o ? o.type.startsWith('landscape') : window.innerWidth > window.innerHeight;
  // Paysage à 90° ou 270° : la tablette est « debout » à l'origine, caméra sur le bord court.
  const side = landscape && angle === 90 ? 'left' : landscape && angle === 270 ? 'right' : '';
  document.body.classList.toggle('cam-left', side === 'left');
  document.body.classList.toggle('cam-right', side === 'right');
}
placeCamera();
if (screen.orientation) screen.orientation.addEventListener('change', placeCamera);
else window.addEventListener('orientationchange', placeCamera);

start();
