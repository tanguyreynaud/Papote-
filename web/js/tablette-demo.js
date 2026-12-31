// Tablette de démonstration (30/12) : l'examinateur d'Apple ou de Google Play n'a pas de tablette chez lui. Pour SON seul
// compte (famille entièrement inventée, functions/compte-demo.js), cette page joue la tablette : elle reste en ligne, voit
// les photos et les messages, répond aux appels vidéo et aux demandes de Dépanner. Chargée à la demande par famille.js ;
// aucune vraie famille ne la charge, et le serveur ne donne le jeton de cette tablette qu'à ce compte.
//
// Elle passe par les mêmes documents et les mêmes règles qu'une vraie tablette, avec son propre compte (2e application
// Firebase, gardée en mémoire seulement). Ce qui est montré est dit aux magasins : la tablette est simulée, et l'image de
// l'appel le porte.
import { initializeApp, deleteApp, getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { initializeAppCheck, CustomProvider } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js';
import { initializeAuth, inMemoryPersistence, signInWithCustomToken } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  initializeFirestore, doc, getDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, limit, onSnapshot, serverTimestamp, getDocs, runTransaction,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import { jetonsRest, reglagesBase } from './firebase.js';
import { iceServers, dernierAppel, heureServeur } from './appel.js';

const BATTEMENT_MS = 60_000;
const VU_MS = 5_000; // le temps qu'une photo arrive et se montre
const SONNE_MS = 3_000; // sonne, puis décroche
const APPEL_CLE = 'papote.demo.appel'; // appel en cours sur ce téléphone
const OUBLIE_MS = 15 * 60_000; // un autre examinateur peut être en plein appel
const FIN = ['ended', 'declined', 'missed'];
const VERSION = '2.99.999'; // jamais « en retard » dans l'admin (functions/maj-tablettes.js)
const WIFI = 'Maison';
const RESEAUX = [
  { ssid: WIFI, security: 'wpa2', signal: 4 },
  { ssid: 'Salon', security: 'wpa2', signal: 3 },
  { ssid: 'Voisins', security: 'wpa3', signal: 1 },
];
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const rien = () => {};

// App Check : le jeton de la page, sans refaire reCAPTCHA. Il porte sa date de fin.
function appCheckDeLaPage() {
  return new CustomProvider({
    getToken: async () => {
      const lire = async (r) => {
        const { appli } = await jetonsRest(r);
        if (!appli) throw new Error('Pas de jeton App Check');
        const { iat, exp } = JSON.parse(atob(appli.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        return { token: appli, expireTimeMillis: exp * 1000, vieux: Date.now() / 1000 > (iat + exp) / 2 };
      };
      const jeton = await lire();
      // Moitié passée : un neuf, sinon Firebase redemanderait celui-ci en boucle.
      return jeton.vieux ? lire({ appliNeuve: true }) : jeton;
    },
  });
}

const appelGarde = () => { try { return localStorage.getItem(APPEL_CLE); } catch (e) { return null; } };
const garderAppel = (id) => { try { localStorage.setItem(APPEL_CLE, id); } catch (e) { /* rien */ } };

// « Voir l'écran de la tablette » : l'accueil, à l'heure et à la date du moment (l'appli dit « Photo prise à … » dessous).
async function ecranDuMoment() {
  const photo = new Image();
  photo.src = 'demo/ecran.jpg';
  await photo.decode();
  const toile = document.createElement('canvas');
  [toile.width, toile.height] = [1280, 800];
  const c = toile.getContext('2d');
  c.drawImage(photo, 0, 0);
  c.fillStyle = '#fdfaf5';
  c.fillRect(20, 205, 535, 255);
  const maintenant = new Date(heureServeur());
  const dire = (options) => maintenant.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', ...options });
  const jour = dire({ weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ');
  const titre = getComputedStyle(document.querySelector('h1')).fontFamily;
  const texte = getComputedStyle(document.body).fontFamily;
  c.textAlign = 'center';
  c.fillStyle = '#231f2e';
  c.font = `800 180px ${titre}`;
  c.fillText(dire({ hour: '2-digit', minute: '2-digit' }), 283, 352, 500);
  c.fillStyle = '#514b5f';
  c.font = `700 50px ${texte}`;
  c.fillText(jour[0].toUpperCase() + jour.slice(1), 283, 443, 510);
  return toile.toDataURL('image/jpeg', 0.85);
}

/** Démarre la tablette de la famille `fid`. Rend de quoi l'arrêter (déconnexion). */
export function demarrerTabletteDemo(fid) {
  const arrets = [];
  let arretee = false;
  let appli = null;
  let essais = 0;
  let attente = null;
  const quitter = () => { if (appli) deleteApp(appli).catch(rien); appli = null; };
  const demarrer = async () => {
    const { data } = await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'tabletteDemo', { timeout: 60_000 })({});
    if (arretee) return;
    const { config, database } = reglagesBase();
    appli = initializeApp(config, `tablette-demo-${essais}`);
    if ((await jetonsRest()).appli) initializeAppCheck(appli, { provider: appCheckDeLaPage(), isTokenAutoRefreshEnabled: true });
    if (arretee) { quitter(); return; }
    const { user } = await signInWithCustomToken(initializeAuth(appli, { persistence: inMemoryPersistence }), data.jeton);
    if (arretee) { quitter(); return; }
    jouer(initializeFirestore(appli, {}, database !== '(default)' ? database : undefined), fid, user.uid, arrets);
  };
  // Sans réseau ou serveur muet : on réessaie, de moins en moins souvent, et dès que le réseau ou la page revient.
  const essayer = () => {
    clearTimeout(attente);
    attente = null;
    demarrer().catch((err) => {
      quitter();
      if (arretee) return;
      console.warn('Tablette de démonstration pas démarrée', err);
      if (err?.code === 'functions/permission-denied') return; // fermée depuis l'admin
      essais += 1;
      attente = setTimeout(essayer, Math.min(60_000, 3_000 * 2 ** essais));
    });
  };
  const retour = () => { if (attente && !document.hidden) essayer(); };
  window.addEventListener('online', retour);
  document.addEventListener('visibilitychange', retour);
  arrets.push(() => { window.removeEventListener('online', retour); document.removeEventListener('visibilitychange', retour); });
  essayer();
  return () => {
    if (arretee) return;
    arretee = true;
    clearTimeout(attente);
    arrets.splice(0).forEach((f) => f());
    quitter();
  };
}

function jouer(db, fid, uid, arrets) {
  const famille = doc(db, 'families', fid);
  const moi = doc(famille, 'members', uid);
  let wifi = WIFI;
  const enCours = new Set(); // appels décrochés par cette page
  const ecouter = (cible, f) => arrets.push(onSnapshot(cible, f, (err) => console.warn('Tablette de démonstration', err)));

  // En ligne.
  const battre = (plus = {}) => {
    updateDoc(moi, { lastOnline: serverTimestamp(), lastSeen: serverTimestamp(), battery: { level: 100, charging: true }, ...plus }).catch(rien);
  };
  battre({ lastActive: serverTimestamp(), appVersion: VERSION, wifi: { ssid: wifi } });
  // Appli fermée en plein appel : la tablette simulée est partie avec elle, personne n'a raccroché, et la visio dirait
  // « déjà en appel » pendant 2 h (appel.js, isBusyCall). L'appel de ce téléphone est raccroché dès le retour ; ceux des
  // autres seulement s'ils sont vieux : un autre examinateur peut être en plein appel.
  const raccrocher = (ref) => updateDoc(ref, { state: 'ended', endedAt: serverTimestamp() }).catch(rien);
  const raccrocherOublies = async (mien = null) => {
    const s = await getDocs(query(collection(famille, 'calls'), where('state', 'in', ['ringing', 'accepted'])));
    s.docs.filter((d) => (d.id === mien && !enCours.has(d.id) && d.id !== dernierAppel?.id)
      || (d.get('createdAt') && heureServeur() - d.get('createdAt').toMillis() > OUBLIE_MS)).forEach((d) => raccrocher(d.ref));
  };
  // Au départ seulement : dans l'appli Android, l'appel en cours peut être celui de l'autre page (écran d'appel).
  raccrocherOublies(appelGarde()).catch(rien);
  const battement = setInterval(() => { battre(); if (!enCours.size) raccrocherOublies().catch(rien); }, BATTEMENT_MS);
  const retour = () => { if (!document.hidden) battre(); };
  document.addEventListener('visibilitychange', retour);
  arrets.push(() => { clearInterval(battement); document.removeEventListener('visibilitychange', retour); });

  // Un réglage changé : « la tablette l'a pris ».
  let rev = null;
  ecouter(famille, (snap) => {
    const neuve = snap.get('rev') || 0;
    if (rev !== null && neuve !== rev) updateDoc(moi, { reglagesVus: serverTimestamp() }).catch(rien);
    rev = neuve;
  });

  // Photos, vidéos et messages : vus quelques secondes après leur arrivée, avec un cœur sur les photos.
  const enVue = new Set();
  ecouter(query(collection(famille, 'posts'), orderBy('createdAt', 'desc'), limit(15)), (snap) => {
    snap.docs.forEach((d) => {
      if (d.get('seenAt') || enVue.has(d.id)) return;
      enVue.add(d.id);
      const coeur = ['photo', 'video'].includes(d.get('type')) ? 1 : 0;
      const minuterie = setTimeout(() => {
        updateDoc(d.ref, { seenAt: serverTimestamp(), hearts: (d.get('hearts') || 0) + coeur }).catch(() => enVue.delete(d.id));
      }, VU_MS);
      arrets.push(() => clearTimeout(minuterie));
    });
  });

  // Demandes de Dépanner, des Volumes et du Wi-Fi.
  const ordres = {
    status: async (dire) => dire('done', { result: `Batterie 100 % (en charge), Wi-Fi « ${wifi} ». Version ${VERSION}` }),
    ecran: async (dire) => dire('done', { result: 'ok', image: await ecranDuMoment() }),
    restart: async (dire) => { await dire('running'); await attendre(6_000); battre(); await dire('done', { result: 'La tablette a redémarré, revenue en 38 s.' }); },
    son: async (dire) => { await dire('running'); await attendre(3_000); await dire('done'); },
    camera: async (dire) => {
      for (const vue of ['cherche', 'loin', 'bien']) { await dire('running', { vue }); await attendre(2_000); }
      await dire('done', { result: 'ok', vue: 'bien' });
    },
    wifiScan: async (dire) => { await attendre(1_500); await dire('done', { reseaux: RESEAUX }); },
    wifi: async (dire, ordre, ref) => {
      deleteDoc(doc(ref, 'secret', 'wifi')).catch(rien); // jamais lu : n'importe quel mot de passe va
      await dire('running');
      await attendre(3_000);
      wifi = ordre.ssid;
      await updateDoc(moi, { wifi: { ssid: wifi } });
      await dire('done', { issue: 'connectee', result: `Connectée au Wi-Fi « ${wifi} ».` });
    },
  };
  const pris = new Set();
  ecouter(query(collection(famille, 'commands'), where('target', '==', uid)), (snap) => {
    snap.docs.forEach((d) => {
      const jouerOrdre = ordres[d.get('type')];
      if (d.get('state') !== 'pending' || pris.has(d.id) || !jouerOrdre) return;
      pris.add(d.id);
      const dire = (state, plus = {}) => updateDoc(d.ref, { state, ...plus, ...(state === 'done' ? { doneAt: serverTimestamp() } : {}) });
      // La fenêtre fermée entre-temps retire l'ordre : la réponse n'a plus où s'écrire, rien à dire.
      jouerOrdre(dire, d.data(), d.ref).catch(rien);
    });
  });

  // Appels : ceux de CETTE page seulement (appel.js les annonce). Deux examinateurs en même temps ne se mélangent pas.
  const decrocher = (a) => {
    if (!a || a.fid !== fid || enCours.has(a.id)) return;
    enCours.add(a.id);
    garderAppel(a.id);
    repondre(db, doc(famille, 'calls', a.id), arrets, () => enCours.delete(a.id)).catch((err) => console.warn('Appel de démonstration', err));
  };
  const appel = (e) => decrocher(e.detail);
  window.addEventListener('papote-appel-ecrit', appel);
  arrets.push(() => window.removeEventListener('papote-appel-ecrit', appel));
  decrocher(dernierAppel); // écrit pendant que la tablette démarrait
}

// L'image envoyée : la photo de la grand-mère inventée, avec un très léger mouvement, et la mention de la simulation.
async function imageDeMamie() {
  const photo = new Image();
  photo.src = 'demo/mamie.jpg';
  await photo.decode();
  const toile = document.createElement('canvas');
  [toile.width, toile.height] = [640, 480];
  const c = toile.getContext('2d');
  const debut = performance.now();
  const dessiner = () => {
    const t = (performance.now() - debut) / 1000;
    const z = 1.04 + 0.02 * Math.sin(t / 2);
    const [l, h] = [toile.width * z, toile.height * z];
    c.drawImage(photo, (toile.width - l) / 2 + 3 * Math.sin(t / 3), (toile.height - h) / 2, l, h);
    // En français et en anglais ; assez bas pour rester entière quand l'écran, couché, rogne le haut de l'image.
    c.textAlign = 'center';
    c.fillStyle = 'rgba(40, 30, 25, .62)';
    c.fillRect((toile.width - 330) / 2, 66, 330, 50);
    c.fillStyle = '#fff';
    c.font = '600 15px system-ui, sans-serif';
    c.fillText('Démonstration : tablette simulée, sans son', toile.width / 2, 87);
    c.font = '14px system-ui, sans-serif';
    c.fillText('Demo: simulated tablet, no sound', toile.width / 2, 107);
  };
  dessiner();
  const minuterie = setInterval(dessiner, 66);
  const flux = toile.captureStream(15);
  // Une piste de son, muette : l'appel a la même forme qu'un vrai.
  let son = null;
  try {
    son = new (window.AudioContext || window.webkitAudioContext)();
    son.createMediaStreamDestination().stream.getAudioTracks().forEach((p) => flux.addTrack(p));
  } catch (e) { /* sans piste de son : l'image suffit */ }
  return { flux, arreter: () => { clearInterval(minuterie); flux.getTracks().forEach((p) => p.stop()); if (son) son.close().catch(rien); } };
}

async function repondre(db, ref, arrets, surFin) {
  let fini = false;
  let pc = null;
  let image = null;
  const ecoutes = [];
  const finir = () => {
    if (fini) return;
    fini = true;
    ecoutes.forEach((f) => f());
    if (pc) pc.close();
    if (image) image.arreter();
    surFin();
  };
  arrets.push(finir);
  ecoutes.push(onSnapshot(ref, (snap) => { if (!snap.exists() || FIN.includes(snap.get('state'))) finir(); }, finir));
  try {
    if ((await getDoc(ref)).get('state') !== 'ringing') { finir(); return; }
    await updateDoc(ref, { sonneA: serverTimestamp() });
    const [glace, vue] = await Promise.all([iceServers(), imageDeMamie(), attendre(SONNE_MS)]);
    image = vue;
    if (fini) { image.arreter(); return; }
    const appel = (await getDoc(ref)).data();
    if (fini) { image.arreter(); return; }
    pc = new RTCPeerConnection(glace);
    // Chemins gardés tant que la réponse n'est pas écrite.
    let enAttente = [];
    const donner = (x) => addDoc(collection(ref, 'calleeCandidates'), x).catch(rien);
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      if (enAttente) enAttente.push(e.candidate.toJSON()); else donner(e.candidate.toJSON());
    };
    await pc.setRemoteDescription({ type: appel.offer.type, sdp: appel.offer.sdp });
    image.flux.getTracks().forEach((p) => pc.addTrack(p, image.flux));
    // L'image de l'examinateur n'est montrée nulle part : sa page ne l'encode pas pour se l'envoyer à elle-même. Deux images à
    // encoder dans la même page faisaient planter le moteur Safari des essais (31/12).
    pc.getTransceivers().forEach((x) => { if (x.receiver.track.kind === 'video') x.direction = 'sendonly'; });
    const reponse = await pc.createAnswer();
    await pc.setLocalDescription(reponse);
    // Raccroché au même instant : l'appel reste fini.
    const ok = await runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).get('state') !== 'ringing') return false;
      tx.update(ref, { state: 'accepted', answer: { type: reponse.type, sdp: reponse.sdp, reseau: 'wifi' } });
      return true;
    });
    if (!ok) { finir(); return; }
    enAttente.forEach(donner);
    enAttente = null;
    if (fini) return;
    ecoutes.push(onSnapshot(collection(ref, 'callerCandidates'), (snap) => {
      snap.docChanges().forEach((c) => {
        const x = c.doc.data();
        if (c.type === 'added' && x.candidate && !fini) pc.addIceCandidate(x).catch(rien);
      });
    }, rien));
  } catch (err) {
    const encore = !fini;
    finir();
    if (encore) throw err; // raccroché pendant la sonnerie : rien à dire
  }
}
