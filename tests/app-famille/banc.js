// Banc d'essai de l'app famille (web/) : la vraie page dans un vrai navigateur (Chromium sans écran),
// branchée sur les émulateurs Firebase et sur les vraies fonctions serveur (simulation du parcours client
// de functions/parcours, prise sur la branche main). Rien ne part en ligne.
//
//   page        web/ servi tel quel sur http://localhost:<port>
//   Firebase    le SDK (même version que l'app) est servi depuis node_modules/firebase ; une petite couche
//               le branche sur les émulateurs (Firestore, Auth, Storage) et coupe App Check et les notifications
//   fonctions   les appels onCall de l'app arrivent ici et passent aux vraies fonctions (simulation.js) ;
//               les déclencheurs Firestore tournent aussi, Stripe et les e-mails sont simulés
//   tablette    jouée par les gestes de functions/parcours/acteurs.js (QR code, entrée dans la famille, appel)
//
// Chaque téléphone est un navigateur à part (stockage, base locale, compte). Une erreur JavaScript dans la
// page, une erreur dans une fonction ou un déclencheur fait échouer le scénario.

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert');

const RACINE = path.join(__dirname, '..', '..');
const WEB = path.join(RACINE, 'web');
const FONCTIONS = process.env.PAPOTE_FONCTIONS || path.join(__dirname, '.fonctions', 'functions');
const SDK = path.join(__dirname, 'node_modules', 'firebase');
const VERSION_SDK = '12.19.0';
const PROJET = 'demo-papote';

if (!fs.existsSync(path.join(FONCTIONS, 'parcours', 'simulation.js'))) {
  throw new Error(`Fonctions introuvables dans ${FONCTIONS} : lancez « npm test » (il les prépare).`);
}

const s = require(path.join(FONCTIONS, 'parcours', 'simulation.js'));
const acteurs = require(path.join(FONCTIONS, 'parcours', 'acteurs.js'));
const deFonctions = (m) => require(require.resolve(m, { paths: [FONCTIONS] }));
// firebase-admin 14 (fonctions à partir du 20/11) n'a plus admin.auth() ni admin.storage() : functions/admin-sdk.js
// les rend, et c'est le même objet que celui du code et de la simulation. Fonctions d'avant : firebase-admin lui-même.
const ADMIN_SDK = path.join(FONCTIONS, 'admin-sdk.js');
const admin = fs.existsSync(ADMIN_SDK) ? require(ADMIN_SDK) : deFonctions('firebase-admin');
const { getFirestore } = deFonctions('firebase-admin/firestore');

let playwright;
try {
  playwright = require('playwright');
} catch (e) {
  playwright = require(require.resolve('playwright', { paths: [process.env.NODE_PATH || '', '/opt/node-tools/node_modules'] }));
}

// Moteur du navigateur : chromium (Chrome d'Android, par défaut) ou webkit (Safari d'iPhone).
// PAPOTE_MOTEUR=webkit ouvre chaque téléphone comme un iPhone (PAPOTE_APPAREIL, « iPhone 15 » par défaut :
// taille, écran, agent Safari, doigt) ; un ordinateur (largeur > 600) comme Safari sur Mac. Voir WEBKIT.md.
const MOTEUR = process.env.PAPOTE_MOTEUR || 'chromium';
if (!['chromium', 'webkit'].includes(MOTEUR)) throw new Error(`PAPOTE_MOTEUR inconnu : ${MOTEUR} (chromium ou webkit)`);
const WEBKIT = MOTEUR === 'webkit';
const APPAREIL = process.env.PAPOTE_APPAREIL || 'iPhone 15';
if (WEBKIT && !playwright.devices[APPAREIL]) throw new Error(`PAPOTE_APPAREIL inconnu de Playwright : ${APPAREIL}`);

/**
 * Saut d'un essai (ou d'une partie) qui ne peut pas tourner dans ce moteur : jamais en silence. La raison est
 * écrite dans le compte rendu et chaque saut est listé dans WEBKIT.md (vérifié par webkit-liste.test.js).
 */
function nonCouvert(moteur, raison) {
  if (MOTEUR !== moteur) return false;
  console.log(`# NON COUVERT sous ${moteur} : ${raison}`);
  return raison;
}

const hote = (variable) => {
  const v = process.env[variable];
  if (!v) throw new Error(`${variable} absent : lancez les tests avec « npm test » (émulateurs).`);
  const [h, p] = v.replace(/^https?:\/\//, '').split(':');
  return { h: h === 'localhost' ? '127.0.0.1' : h, p: Number(p) };
};

// ---------- Le SDK Firebase branché sur les émulateurs ----------

const GSTATIC = `https://www.gstatic.com/firebasejs/${VERSION_SDK}/`;

function couches(port) {
  const fs_ = hote('FIRESTORE_EMULATOR_HOST');
  const au = hote('FIREBASE_AUTH_EMULATOR_HOST');
  const st = hote('FIREBASE_STORAGE_EMULATOR_HOST');
  const branche = 'const _branches = (globalThis.__papoteBranches ||= new WeakSet());';
  return {
    'firebase-app.js': `
      export * from './vrai/firebase-app.js';
      import { initializeApp as _init } from './vrai/firebase-app.js';
      export function initializeApp(options, nom) {
        return _init({ ...options, projectId: '${PROJET}', apiKey: 'cle-de-test' }, nom);
      }`,
    'firebase-firestore.js': `
      export * from './vrai/firebase-firestore.js';
      import { initializeFirestore as _init, getFirestore as _get, connectFirestoreEmulator } from './vrai/firebase-firestore.js';
      ${branche}
      const _brancher = (db) => { if (!_branches.has(db)) { _branches.add(db); connectFirestoreEmulator(db, '${fs_.h}', ${fs_.p}); } return db; };
      export function initializeFirestore(app, reglages, id) { return _brancher(_init(app, reglages, id)); }
      export function getFirestore(...a) { return _brancher(_get(...a)); }`,
    'firebase-auth.js': `
      export * from './vrai/firebase-auth.js';
      import { getAuth as _get, initializeAuth as _init, connectAuthEmulator } from './vrai/firebase-auth.js';
      ${branche}
      const _brancher = (a) => { if (!_branches.has(a)) { _branches.add(a); connectAuthEmulator(a, 'http://${au.h}:${au.p}', { disableWarnings: true }); } return a; };
      export function getAuth(...a) { return _brancher(_get(...a)); }
      export function initializeAuth(...a) { return _brancher(_init(...a)); }
      // Connexion Google : la fenêtre et la redirection de Google ont besoin de apis.google.com (coupé ici). Un compte
      // posé par le scénario (globalThis.__papoteGoogle = { email, nom, bloque }) est connecté par l'émulateur comme
      // Google le ferait ; bloque : la fenêtre est refusée (app installée), l'app passe par la redirection, qui
      // revient sur l'app (page rechargée) déjà connectée. Sans compte posé : le vrai SDK (gestes.google).
      import { signInWithCredential as _cred, GoogleAuthProvider as _G, signInWithPopup as _popup, signInWithRedirect as _redir } from './vrai/firebase-auth.js';
      const _jeton = (c) => _G.credential(JSON.stringify({ sub: 'g-' + c.email, email: c.email, email_verified: true, name: c.nom }));
      export async function signInWithPopup(auth, fournisseur, r) {
        const c = globalThis.__papoteGoogle;
        if (!c) return _popup(auth, fournisseur, r);
        if (c.bloque) throw Object.assign(new Error('Firebase: Error (auth/popup-blocked).'), { code: 'auth/popup-blocked' });
        return _cred(auth, _jeton(c));
      }
      export async function signInWithRedirect(auth, fournisseur, r) {
        const c = globalThis.__papoteGoogle;
        if (!c) return _redir(auth, fournisseur, r);
        await _cred(auth, _jeton(c));
        location.reload();
        return new Promise(() => {});
      }`,
    'firebase-storage.js': `
      export * from './vrai/firebase-storage.js';
      import { getStorage as _get, connectStorageEmulator } from './vrai/firebase-storage.js';
      ${branche}
      export function getStorage(...a) { const s = _get(...a); if (!_branches.has(s)) { _branches.add(s); connectStorageEmulator(s, '${st.h}', ${st.p}); } return s; }
      // Adresse de téléchargement comme en ligne (les règles n'acceptent que firebasestorage.googleapis.com) ;
      // le banc renvoie ces adresses vers l'émulateur.
      import { getDownloadURL as _url } from './vrai/firebase-storage.js';
      export async function getDownloadURL(r) {
        return (await _url(r)).replace('http://${st.h}:${st.p}/', 'https://firebasestorage.googleapis.com/');
      }`,
    'firebase-functions.js': `
      export * from './vrai/firebase-functions.js';
      import { getFunctions as _get, connectFunctionsEmulator } from './vrai/firebase-functions.js';
      ${branche}
      export function getFunctions(...a) { const f = _get(...a); if (!_branches.has(f)) { _branches.add(f); connectFunctionsEmulator(f, 'localhost', ${port}); } return f; }`,
    // App Check : pas de reCAPTCHA en test.
    'firebase-app-check.js': `
      export * from './vrai/firebase-app-check.js';
      export function initializeAppCheck() { return {}; }`,
    // Notifications : pas de service de push dans le navigateur de test.
    'firebase-messaging.js': `
      export * from './vrai/firebase-messaging.js';
      export async function isSupported() { return false; }
      export async function getToken() { throw new Error('Pas de notifications en test'); }`,
  };
}

// ---------- Serveur : les fichiers de web/ et les appels onCall ----------

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ico': 'image/x-icon',
};

// Les appels faits par l'app, gardés pour les vérifications : [{ nom, data, uid }].
const appels = [];
// Pannes à jouer : nom de fonction -> erreur renvoyée (ex. { status: 'UNAVAILABLE' }).
const pannes = new Map();

function jetonVersAuth(entete) {
  const m = /^Bearer (.+)$/.exec(entete || '');
  if (!m) return undefined;
  const charge = JSON.parse(Buffer.from(m[1].split('.')[1], 'base64url').toString('utf8'));
  const uid = charge.user_id || charge.sub;
  return { uid, token: { ...charge, uid } };
}

async function appelOnCall(nom, req, res) {
  let corps = '';
  for await (const morceau of req) corps += morceau;
  const repondre = (statut, json) => {
    res.writeHead(statut, { 'content-type': 'application/json' });
    res.end(JSON.stringify(json));
  };
  const f = s.fonctions[nom];
  if (!f || typeof f.run !== 'function') {
    // Fonctions livrées dans le même lot côté serveur, parfois absentes du serveur d'essai : l'appli s'en passe.
    if (!['photosInvitation'].includes(nom)) s.erreurs.push(`L'app appelle une fonction inconnue : ${nom}`);
    return repondre(404, { error: { status: 'NOT_FOUND', message: 'NOT_FOUND' } });
  }
  const data = corps ? JSON.parse(corps).data : null;
  const auth = jetonVersAuth(req.headers.authorization);
  appels.push({ nom, data, uid: auth?.uid || null });
  if (pannes.has(nom)) {
    const p = pannes.get(nom);
    return repondre(p.code || 503, { error: { status: p.status || 'UNAVAILABLE', message: p.message || 'panne simulée', ...(p.details ? { details: p.details } : {}) } });
  }
  try {
    const result = await f.run({ data, auth, rawRequest: { headers: req.headers, ip: '127.0.0.1' } });
    return repondre(200, { result: result === undefined ? null : result });
  } catch (e) {
    if (e && e.httpErrorCode && typeof e.toJSON === 'function') {
      return repondre(e.httpErrorCode.status, { error: e.toJSON() });
    }
    // Erreur imprévue dans une fonction : en ligne, l'app reçoit « INTERNAL » ; ici, c'est un échec.
    s.erreurs.push(`${nom} : ${e && e.stack ? e.stack : e}`);
    return repondre(500, { error: { status: 'INTERNAL', message: 'INTERNAL' } });
  }
}

let serveur;
let port;
let origine;
let fichiersSdk;
// Scripts de l'appli que le serveur n'a plus (« js/famille.js ») : la page les demande à une adresse neuve, qui répond 404.
// Un page.route(...).abort() ne suffit pas sous WebKit : au rechargement, il reprend le script déjà lu (31/12).
const absents = new Set();

function demarrerServeur() {
  serveur = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const appel = new RegExp(`^/${PROJET}/[a-z0-9-]+/([A-Za-z0-9_]+)$`).exec(url.pathname);
    if (appel) {
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      appelOnCall(appel[1], req, res).catch((e) => {
        // Onglet fermé ou rechargé pendant l'envoi : la demande n'est jamais arrivée en entier, la fonction n'a pas tourné.
        if (req.aborted && !req.complete) return;
        s.erreurs.push(String(e)); res.writeHead(500); res.end();
      });
      return;
    }
    // Page vide (même origine que l'app) : la tablette simulée y fait ses appels WebRTC.
    if (url.pathname === '/__vide.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><meta charset="utf-8"><title>Tablette simulée</title><audio id="son" autoplay></audio>');
      return;
    }
    // Version publiée : en ligne, web/version.json est écrit à chaque publication (outils/web/version.mjs) ; ici, une
    // fausse, pour le bas de la page Aide (« Version du 8 décembre à 22 h 24 · abc1234 »).
    if (url.pathname === '/version.json') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-cache' });
      res.end(JSON.stringify({ sha: 'abc1234', date: '2026-12-08T21:10:00+01:00', publieeLe: '2026-12-08T21:24:00.000Z' }));
      return;
    }
    let fichier = decodeURIComponent(url.pathname);
    if (fichier.endsWith('/')) fichier += 'index.html';
    const complet = path.join(WEB, path.normalize(fichier));
    if (!complet.startsWith(WEB) || !fs.existsSync(complet) || fs.statSync(complet).isDirectory()) {
      res.writeHead(404); res.end('absent'); return;
    }
    if (absents.size && fichier === '/index.html') {
      let page = fs.readFileSync(complet, 'utf8');
      for (const a of absents) {
        assert.ok(page.includes(`src="${a}"`), `${a} : absent de la page`);
        page = page.replaceAll(`src="${a}"`, `src="absent/${a}"`);
      }
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' });
      res.end(page);
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(complet)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(complet).pipe(res);
  });
  return new Promise((pret) => serveur.listen(0, '127.0.0.1', () => {
    port = serveur.address().port;
    origine = `http://localhost:${port}`;
    fichiersSdk = couches(port);
    pret();
  }));
}

// ---------- Requêtes retenues (réseau très lent, transfert qui n'avance plus) ----------

// Fermer un onglet pendant que Playwright retient une de ses requêtes (page.route sans réponse) fait planter, 2 à 3 fois
// sur 100, le processus réseau du WebKit de Playwright 1.63 (Linux, libsoup) : la page suivante répond « WebKit encountered an
// internal error » ou ne charge jamais, et la mémoire du téléphone simulé est vide. Reproduit le 24/12 sur une page de
// dix lignes, sans Papote ; jamais quand la requête est vraiment partie sur le réseau (WEBKIT.md, « Pièges du moteur »).
// Sous WebKit, une requête retenue part donc vers un serveur muet, comme sur un vrai réseau trop lent : l'onglet peut
// se fermer dessus. Relâchée, elle est transmise telle quelle à son vrai destinataire.
let serveurMuet;
const muettes = new Map(); // numéro -> { url, attente }
let numeroMuette = 0;

function demarrerServeurMuet() {
  serveurMuet = http.createServer(async (req, res) => {
    const m = muettes.get(req.url.slice(1));
    if (!m) { res.writeHead(404); res.end(); return; }
    let parti = false;
    res.on('close', () => { parti = true; }); // onglet fermé : la requête meurt avec lui
    const morceaux = [];
    try { for await (const x of req) morceaux.push(x); } catch (e) { return; }
    await m.attente;
    if (parti) return;
    const vrai = new URL(m.url);
    const suite = http.request(vrai, { method: req.method, headers: { ...req.headers, host: vrai.host } }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    suite.on('error', () => res.destroy());
    suite.end(Buffer.concat(morceaux));
  });
  return new Promise((pret) => serveurMuet.listen(0, '127.0.0.1', pret));
}

/** De quoi retenir des requêtes : `await r.tenir(route)` dans un page.route, `r.lacher()` pour les laisser toutes partir. */
function retenue() {
  let lacher;
  const attente = new Promise((r) => { lacher = r; });
  let lachee = false;
  return {
    lacher: () => { lachee = true; lacher(); },
    async tenir(route) {
      if (WEBKIT && !lachee) {
        const numero = String(++numeroMuette);
        muettes.set(numero, { url: route.request().url(), attente });
        return route.continue({ url: `http://127.0.0.1:${serveurMuet.address().port}/${numero}` });
      }
      await attente;
      return route.fallback();
    },
  };
}

// ---------- Navigateur ----------

let navigateur;
// La tablette de Mamie est une tablette Android : son app tourne dans une WebView, donc dans Chromium, quel que soit
// le téléphone du proche. Sous WebKit, la tablette simulée (tablette.js) s'ouvre donc dans un Chromium à part.
// Avant, elle s'ouvrait dans le WebKit des iPhone : quand elle appelait, les vérifications ICE du proche lui
// arrivaient avant sa réponse (setRemoteDescription) et le WebKit de Playwright laissait alors parfois
// `connectionState` à « connecting » pour toujours, ICE et DTLS pourtant connectés (getStats) : « Tablette : liaison
// non établie » (audit/tests-instables-18-11.md, point 7). Un défaut d'un moteur que la vraie tablette n'a pas.
let navigateurAndroid;
const ARGS_CHROMIUM = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
const telephones = [];
// Requêtes vers internet coupées (ni Google, ni météo, ni radio) : gardées pour information.
const sorties = new Set();

// Erreurs de la console tolérées : messages prévus par l'app quand on coupe le réseau exprès, etc.
const TOLERE = [
  /Failed to load resource: net::ERR_INTERNET_DISCONNECTED/,
  /Failed to load resource: net::ERR_FAILED/,
  // Internet coupé par le banc (Google, chat d'aide du site…) : voir sorties.
  /Failed to load resource: net::ERR_BLOCKED_BY_CLIENT/,
  // Fermeture du canal d'écriture Firestore (TYPE=terminate) quand le banc ferme la page ou l'émulateur
  // pendant un envoi : simple ménage du SDK, refusé (400) par l'émulateur. Vu 1 fois sur 4 dans mauvais-jours (12/11).
  // (le motif est essayé sur « message (adresse) »)
  // Même ménage pour le canal d'écoute (Listen, TYPE=terminate) quand l'app change de famille ou se déconnecte et
  // arrête ses écoutes : l'émulateur a parfois déjà fermé la session et répond 400. Vu 1 fois dans « Deux familles »
  // (Chromium, 18/11) : rien de l'app, seulement l'adieu du SDK à une session finie (audit/tests-instables-18-11.md).
  /status of 400 \(Bad Request\) \(http:\/\/127\.0\.0\.1:\d+\/google\.firestore\.v1\.Firestore\/(Write|Listen)\/channel\?[^)]*TYPE=terminate/,
  // Session d'écoute ou d'écriture que l'émulateur a déjà oubliée (page restée longtemps sans rien faire sur un runner
  // chargé) : il répond 400 à la requête suivante de cette session et le SDK en rouvre une seule, sans rien perdre.
  // Vu 2 fois dans mes-informations (morceau 2, Chromium, 20/11), jamais en local (3 tours sur 3 verts). Les vrais
  // refus de l'app (règles) arrivent en 403 / permission-denied, pas ici.
  /status of 400 \(Bad Request\) \(http:\/\/127\.0\.0\.1:\d+\/google\.firestore\.v1\.Firestore\/(Write|Listen)\/channel\?[^)]*SID=/,
  // Détecteur de visage de la tablette (MediaPipe, embarqué dans l'APK depuis le 09/12) : il écrit sa ligne
  // d'information « INFO: Created TensorFlow Lite XNNPACK delegate for CPU. » sur la sortie d'erreur. Ce n'est pas
  // une erreur. Seulement cette ligne, venue de son fichier.
  /^INFO: Created TensorFlow Lite XNNPACK delegate for CPU\. \(https:\/\/appassets\.androidplatform\.net\/visage\//,
  // Les mêmes, avec les mots de Safari (WebKit) : réseau coupé exprès, requête coupée par le banc.
  ...(WEBKIT ? [
    /Failed to load resource: (The Internet connection appears to be offline|The network connection was lost|Could not connect to the server|A server with the specified hostname could not be found|cancelled)\.?/i,
    /Failed to load resource: (Blocked by client|Request intercepted|The operation couldn.t be completed)/i,
    // Réseau coupé (setOffline) ou requête coupée par le banc : le WebKit de Playwright le dit ainsi.
    /Failed to load resource: WebKit encountered an internal error/,
    // Fermeture d'un canal Firestore (TYPE=terminate, envoyée par sendBeacon) pendant que le réseau est coupé.
    /^Beacon API cannot load http:\/\/127\.0\.0\.1:\d+\/google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel\?[^ ]*TYPE=terminate/,
    // Requête Firestore « REST » (comptage runAggregationQuery de l'admin) coupée quand le banc ferme la page en fin
    // d'essai : Safari le dit ainsi, l'app l'a déjà rattrapée (.catch, avertissement du SDK « unavailable »). Seulement
    // vers l'émulateur. Vu dans admin-sim-bloquee, iPhone 15, lot k (22/11).
    /^Connection terminated unexpectedly \(\)$/,
    /^Failed to load resource: Connection terminated unexpectedly \(http:\/\/127\.0\.0\.1:\d+\/v1\/projects\/demo-papote\/databases\/[^)]*:runAggregationQuery/,
    // Safari ne connaît pas interactive-widget (balise viewport, pour Chrome d'Android) : il le dit et l'ignore.
    /Viewport argument key "interactive-widget" not recognized and ignored/,
  ] : []),
];

// Erreurs « non rattrapées » que Safari signale sans qu'aucun code de l'app ne soit en faute : le SDK Firestore
// abandonne ses longues requêtes d'écoute et d'écriture (changement de base, fin d'écoute, page qui part) et WebKit
// note chaque abandon d'une requête vers une autre origine comme « Fetch API cannot load … due to access control
// checks ». Chromium n'en dit rien. Seulement les canaux de Firestore, mot pour mot.
const TOLERE_PAGE = WEBKIT ? [
  /^Fetch API cannot load http:\/\/127\.0\.0\.1:\d+\/google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel\?\S* due to access control checks\./,
  // Même abandon pour un comptage (runAggregationQuery) coupé à la fermeture de la page : rattrapé par l'app (.catch).
  /^(Fetch API cannot load http:)?\/\/?127\.0\.0\.1:\d+\/v1\/projects\/demo-papote\/databases\/\S*:runAggregationQuery\S* due to access control checks\./,
  // Même abandon pour « finDeContrat », encore en route quand la page se ferme (iPhone SE, 04/12) : l'app le rattrape
  // déjà (famille.js, « Fin de contrat illisible »). Seulement cet appel, mot pour mot.
  /^Fetch API cannot load http:\/\/(localhost|127\.0\.0\.1):\d+\/\S*\/finDeContrat due to access control checks\./,
  // Même abandon pour les trois polices que l'app met de côté 1 s après son démarrage, quand la page se ferme ou est
  // rechargée pile à ce moment (iPhone 15, 31/12) : rattrapé (rafraichir.js, garderEcran). Une police absente donne un
  // autre message (404), qui reste une erreur.
  /^Fetch API cannot load http:\/\/localhost:\d+\/polices\/(bricolage|atkinson-400|atkinson-700)\.woff2 due to access control checks\./,
  // Même abandon pour la relecture discrète de l'admin (gestionDonnees), coupée quand l'essai ferme la page (admin-etat,
  // 1 fois sur 15 sous WebKit, 30/12) : gestion-api.js la rattrape (cache.catch).
  /^Fetch API cannot load http:\/\/(localhost|127\.0\.0\.1):\d+\/\S*\/gestionDonnees due to access control checks\./,
  // Même abandon pour le petit fichier demandé pour savoir si internet est là (index.html, connecte, 26/12), encore en
  // route quand la page se recharge ou que le banc coupe le réseau : l'échec est rattrapé, c'est même sa réponse.
  /^Fetch API cannot load http:\/\/(localhost|127\.0\.0\.1):\d+\/manifest\.webmanifest\?verif=\d+ due to access control checks\./,
  // Même abandon pour l'heure du serveur, demandée au retour sur l'appli (appel.js, mesurerHorloge, 02/01) : rattrapé, on
  // garde le dernier écart connu.
  /^Fetch API cannot load http:\/\/(localhost|127\.0\.0\.1):\d+\/manifest\.webmanifest\?heure=\d+ due to access control checks\./,
] : [];

async function routerInternet(context) {
  await context.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, async (route) => {
    const url = route.request().url();
    if (url.startsWith(GSTATIC)) {
      const nom = url.slice(GSTATIC.length).split('?')[0];
      const entetes = { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' };
      if (fichiersSdk[nom]) return route.fulfill({ status: 200, headers: entetes, body: fichiersSdk[nom] });
      const vrai = nom.replace(/^vrai\//, '');
      const f = path.join(SDK, vrai);
      if (/^firebase-[a-z-]+\.js$/.test(vrai) && fs.existsSync(f)) {
        return route.fulfill({ status: 200, headers: entetes, body: fs.readFileSync(f, 'utf8') });
      }
    }
    if (url.startsWith('https://firebasestorage.googleapis.com/')) {
      const st = hote('FIREBASE_STORAGE_EMULATOR_HOST');
      try {
        const r = await fetch(url.replace('https://firebasestorage.googleapis.com/', `http://${st.h}:${st.p}/`));
        return route.fulfill({
          status: r.status,
          headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'access-control-allow-origin': '*' },
          body: Buffer.from(await r.arrayBuffer()),
        });
      } catch (e) {
        return route.abort('failed');
      }
    }
    if (/fonts\.(googleapis|gstatic)\.com/.test(url)) {
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/css', 'access-control-allow-origin': '*' }, body: '' });
    }
    if (url === 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js') {
      return route.fulfill({
        status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' },
        body: fs.readFileSync(path.join(__dirname, 'node_modules', 'jszip', 'dist', 'jszip.min.js'), 'utf8'),
      });
    }
    if (url.startsWith('https://geo.api.gouv.fr/')) {
      // Communes aux noms longs (passage à la ligne, jamais coupés) pour 69650 et 51290 ; sinon Saint-Martin.
      // Recherche par nom (« Ville ou code postal », 09/12) : les communes connues dont le nom commence ainsi.
      const params = new URL(url).searchParams;
      const cp = params.get('codePostal');
      const connues = {
        69650: [
          { nom: 'Saint-Germain-au-Mont-d\'Or', code: '69207', codesPostaux: ['69650'], departement: { nom: 'Rhône' }, centre: { coordinates: [4.80, 45.88] } },
          { nom: 'Quincieux', code: '69163', codesPostaux: ['69650'], departement: { nom: 'Rhône' }, centre: { coordinates: [4.78, 45.91] } },
        ],
        51290: [{ nom: 'Saint-Remy-en-Bouzemont-Saint-Genest-et-Isson', code: '51513', codesPostaux: ['51290'], departement: { nom: 'Marne' }, centre: { coordinates: [4.65, 48.63] } }],
        '07310': [{ nom: 'Saint-Martin-de-Valamas', code: '07292', codesPostaux: ['07310'], departement: { nom: 'Ardèche' }, centre: { coordinates: [4.37, 44.94] } }],
      };
      const sansAccent = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const nom = params.get('nom');
      const communes = nom != null
        ? Object.values(connues).flat().filter((c) => sansAccent(c.nom).startsWith(sansAccent(nom)))
        : cp === '00000' ? [] : connues[cp] || connues['07310'];
      return route.fulfill({
        status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify(communes),
      });
    }
    sorties.add(new URL(url).host);
    return route.abort('blockedbyclient');
  });
}

// Heure (performance.now) du dernier toucher dans la page : gestes.js repondre attend d'être sorti de la garde double
// appui des fenêtres (ui.js DOUBLE_MS) avant de toucher, comme une main.
function NOTER_TOUCHERS() {
  addEventListener('pointerdown', () => { window.__dernierToucher = performance.now(); }, true);
}

// Note dans window.__toastsVus chaque texte du petit message (#toast) au moment où il est affiché : { texte, a }.
function NOTER_TOASTS() {
  if (window.top !== window || window.__toastsVus) return;
  window.__toastsVus = [];
  const brancher = () => {
    // « Enregistré » dit dans la fenêtre d'un réglage (30/12) : compté comme un petit message.
    document.querySelectorAll('.setting-edit').forEach((form) => new MutationObserver(() => {
      const mot = form.querySelector('.reglage-fait');
      if (mot?.textContent && mot.textContent !== form.__faitVu) window.__toastsVus.push({ texte: mot.textContent, a: Date.now() });
      form.__faitVu = mot?.textContent;
    }).observe(form, { childList: true, subtree: true }));
    const el = document.getElementById('toast');
    if (!el) return;
    const noter = () => { if (!el.hidden && el.textContent) window.__toastsVus.push({ texte: el.textContent, a: Date.now() }); };
    new MutationObserver(noter).observe(el, { attributes: true, attributeFilter: ['hidden'], childList: true, characterData: true, subtree: true });
    noter();
    // « Photo envoyée » : l'animation d'envoi (js/envols.js, 29/12) le dit à la place du petit mot.
    new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.classList?.contains('envol')) window.__toastsVus.push({ texte: n.querySelector('.ev-dit').textContent, a: Date.now() });
    }))).observe(document.body, { childList: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher, { once: true });
  else brancher();
}

/**
 * Un téléphone : un navigateur à part, comme le téléphone d'un proche.
 * options : { largeur, hauteur, hauteurEcran } (iPhone 13 par défaut) ; fuseau : fuseau horaire (heure de Paris par
 * défaut), pour qu'il soit une autre heure sur cet appareil sans toucher à l'horloge (comptes, serveur).
 * android : un appareil Android (la tablette), ouvert dans Chromium même quand les téléphones sont des iPhone.
 * serviceWorker : le service worker de l'appli est laissé actif (coupé sinon).
 * media : false = caméra et micro jamais autorisés pour de vrai (WebKit seulement : le navigateur rejette lui-même
 * getUserMedia, sans rien simuler dans la page ; `t.autoriserMedia()` les permet ensuite, comme dans les Réglages).
 */
async function telephone(nom, { largeur, hauteur, fuseau = 'Europe/Paris', android = false, serviceWorker = false, media = true, ordinateur = false } = {}) {
  const webkit = WEBKIT && !android;
  if (WEBKIT && android && !navigateurAndroid) navigateurAndroid = await playwright.chromium.launch({ args: ARGS_CHROMIUM });
  let reglages;
  if (!webkit) {
    reglages = {
      viewport: { width: largeur || 390, height: hauteur || 844 },
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
      hasTouch: true,
      isMobile: true,
      // Captures nettes pour les retours d'essai (PAPOTE_ECHELLE=2 : écran de téléphone en double densité).
      ...(Number(process.env.PAPOTE_ECHELLE) > 1 ? { deviceScaleFactor: Number(process.env.PAPOTE_ECHELLE) } : {}),
    };
    // Un ordinateur (souris, pas d'écran tactile), avec largeur: 1280. Sous WebKit, la largeur suffit (Safari sur Mac).
    if (ordinateur) reglages = { viewport: { width: largeur || 1280, height: hauteur || 800 } };
  } else if (largeur > 600) {
    // L'admin, sur un ordinateur : Safari sur Mac.
    const { defaultBrowserType, ...mac } = playwright.devices['Desktop Safari'];
    reglages = { ...mac, viewport: { width: largeur, height: hauteur || 900 } };
  } else {
    // Un iPhone : sa taille (Safari, barres comprises), son écran, son agent, son doigt ; une taille demandée
    // par le scénario (petit téléphone) est gardée.
    const { defaultBrowserType, ...iphone } = playwright.devices[APPAREIL];
    reglages = { ...iphone, viewport: largeur ? { width: largeur, height: hauteur } : iphone.viewport };
  }
  const context = await (webkit || !WEBKIT ? navigateur : navigateurAndroid).newContext({
    ...reglages,
    locale: 'fr-FR',
    timezoneId: fuseau,
    // Service worker (web/sw.js) coupé partout, sauf pour l'essai qui le demande (premiere-visite.test.js) : lui seul
    // joue la copie de l'appli gardée par le téléphone, comme chez un vrai proche.
    serviceWorkers: serviceWorker ? 'allow' : 'block',
  });
  // Caméra et micro permis, comme Chromium avec --use-fake-ui-for-media-stream (le proche a dit « Autoriser »).
  if (webkit && media) await context.grantPermissions(['camera', 'microphone']);
  if (!media && !webkit) throw new Error('media: false : WebKit seulement (Chromium les autorise d\'office, --use-fake-ui-for-media-stream)');
  // Safari d'iPhone n'a pas le plein écran d'un élément (seulement celui d'une vidéo, webkitEnterFullscreen), que le
  // WebKit de Playwright (Linux) a : on l'enlève, pour que l'app prenne le chemin d'un iPhone.
  if (webkit && reglages.isMobile) {
    await context.addInitScript(() => {
      for (const nom of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen']) delete Element.prototype[nom];
      Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false, configurable: true });
    });
  }
  await routerInternet(context);
  // Chaque petit message (#toast) affiché est noté dans la page (window.__toastsVus) : il ne reste que 2,5 s à
  // l'écran, et une CI chargée pouvait le laisser apparaître et disparaître entre deux regards de Playwright
  // (gestes.js toast, audit/tests-instables-18-11.md).
  await context.addInitScript(NOTER_TOASTS);
  await context.addInitScript(NOTER_TOUCHERS);
  const page = await context.newPage();
  const t = {
    nom, context, page, erreurs: [], console: [],
    largeur: reglages.viewport.width, hauteur: reglages.viewport.height,
    autoriserMedia: () => context.grantPermissions(['camera', 'microphone']),
  };
  // Page plantée : l'essai reste rouge, mais dit pourquoi (WEBKIT.md, « Pièges du moteur »).
  // Écrit aussi au journal : souvent, l'essai échoue d'abord sur une conséquence (« image figée », « page closed »).
  page.on('crash', () => {
    const ligne = `[${nom}] page plantée : le navigateur d'essai s'est arrêté, pas l'appli`
      + `${WEBKIT ? ' (WEBKIT.md, « Pièges du moteur »)' : ''}`;
    t.erreurs.push(ligne);
    console.log(`# ${ligne}`);
  });
  page.on('pageerror', (e) => {
    // Première ligne : WebKit met la pile sous le message.
    const lignes = [e.message, e.stack].map((x) => String(x || '').split('\n')[0].replace(/^(Type)?Error: /, ''));
    if (lignes.some((l) => TOLERE_PAGE.some((r) => r.test(l)))) return;
    t.erreurs.push(`[${nom}] erreur non rattrapée : ${e.stack || e.message}`);
  });
  page.on('console', (m) => {
    const texte = m.text();
    t.console.push(`${m.type()} : ${texte}`);
    // Refus prévus d'une fonction (HttpsError) : le navigateur note la réponse 4xx, l'app l'affiche.
    const refusPrevu = /status of 4\d\d/.test(texte) && new RegExp(`/${PROJET}/`).test(m.location().url || '');
    const complet = `${texte} (${m.location().url || ''})`;
    if (m.type() === 'error' && !refusPrevu && !TOLERE.some((r) => r.test(complet))) {
      t.erreurs.push(`[${nom}] console.error : ${complet}`);
    }
  });
  page.on('dialog', (d) => {
    // Jamais de fenêtre grise du navigateur (confirm/alert) dans l'app : c'est une erreur.
    t.erreurs.push(`[${nom}] fenêtre du navigateur : ${d.type()} « ${d.message()} »`);
    d.dismiss().catch(() => {});
  });
  // Chromium : requêtes vers l'émulateur Storage une par une, avec garde-fou (versStorage).
  if (!webkit) await versStorage(context, t);
  telephones.push(t);
  return t;
}

/** Les relevés d'incident « erreur-appli » attendus dans ce scénario (les autres le font échouer). */
let incidentsPrevus = null;
function prevoirIncidents(motif) { incidentsPrevus = motif; }

/** Les erreurs de console attendues dans ce scénario (ex. hors ligne) : retirées de la liste. */
function tolerer(t, motif) {
  t.erreurs = t.erreurs.filter((e) => !motif.test(e));
}

// ---------- Base ----------

// L'app lit config/base dans la base d'origine puis passe sur « europe » et le bucket papote-famille-eu.
async function preparerBase() {
  await getFirestore().doc('config/base').set({ database: 'europe', bucket: 'papote-famille-eu' });
}

async function viderStorage() {
  const st = hote('FIREBASE_STORAGE_EMULATOR_HOST');
  await fetch(`http://${st.h}:${st.p}/internal/reset`, { method: 'POST', signal: AbortSignal.timeout(10_000) }).catch(() => {});
}

// ---------- Réglages des scénarios ----------

const liensDAvant = new Set();
function brancher() {
  test.before(async () => {
    await s.demarrer();
    await demarrerServeur();
    await demarrerServeurMuet();
    await verifierStorage();
    navigateur = WEBKIT
      // WebKit de Playwright : caméra et micro simulés d'office (MockCaptureDevices), autorisés sans question.
      ? await playwright.webkit.launch()
      : await playwright.chromium.launch({ args: ARGS_CHROMIUM });
  });
  test.after(async () => {
    await navigateur?.close();
    await navigateurAndroid?.close();
    navigateurAndroid = null;
    await new Promise((r) => serveur.close(r));
    serveurMuet.closeAllConnections();
    await new Promise((r) => serveurMuet.close(r));
    await s.arreter();
  });
  test.beforeEach(async () => {
    if (storageFige) throw new Error(storageFige);
    // L'émulateur Auth garde les liens de connexion des scénarios d'avant (le vidage des comptes ne les efface
    // pas). Depuis le 09/12, chaque e-mail au payeur fabrique un lien : un scénario ne compte que les siens.
    liensDAvant.clear();
    try {
      const au = hote('FIREBASE_AUTH_EMULATOR_HOST');
      const r = await fetch(`http://${au.h}:${au.p}/emulator/v1/projects/${PROJET}/oobCodes`);
      for (const c of (await r.json()).oobCodes || []) liensDAvant.add(c.oobCode);
    } catch (e) { /* émulateur pas encore prêt : rien d'avant */ }
    await s.remettreAZero();
    await viderStorage();
    await preparerBase();
    appels.length = 0;
    pannes.clear();
    absents.clear();
    incidentsPrevus = null;
  });
  test.afterEach(async (ctx) => {
    // Safari d'iPhone : un écran resté zoomé (double appui) est une erreur.
    if (WEBKIT) {
      for (const t of telephones) {
        if (t.page.isClosed()) continue;
        // Seulement une page à la largeur du téléphone (balise viewport) : une page sans elle (atelier, tablette
        // simulée) s'ouvre réduite à 980 px, sans geste.
        const zoom = await t.page.evaluate(() => (window.visualViewport && document.querySelector('meta[name=viewport][content*="width=device-width"]')
          ? window.visualViewport.scale : 1)).catch(() => 1);
        if (Math.abs(zoom - 1) > 0.01) t.erreurs.push(`[${t.nom}] écran resté zoomé (×${zoom.toFixed(2)}) : le double appui de Safari`);
      }
    }
    const erreursPages = telephones.flatMap((t) => t.erreurs);
    // Boîte noire de l'appli (erreur non rattrapée, témoin de « Envoyer une photo ») : tout relevé parti pendant
    // un scénario qui ne l'attend pas est une erreur, même si rien ne s'est vu à l'écran.
    for (const a of appels) {
      if (a.nom !== 'incidentAppel' || a.data?.raison !== 'erreur-appli') continue;
      if (incidentsPrevus && incidentsPrevus.test(String(a.data.detail))) continue;
      // « stockage : … » : code d'erreur de Storage noté exprès (pourquoi un envoi a pris le chemin de secours, 18/12).
      if (/^stockage : /.test(String(a.data.detail))) continue;
      erreursPages.push(`relevé d'incident inattendu : ${a.data.detail}`);
    }
    // Dernier écran de chaque téléphone, dans captures/ : pour comprendre un échec sans relancer.
    const dossier = path.join(__dirname, 'captures', (ctx?.name || 'test').replace(/[^\p{L}\p{N} -]+/gu, '_').slice(0, 80));
    for (const t of telephones) {
      if (t.page.isClosed()) continue;
      await fs.promises.mkdir(dossier, { recursive: true });
      await t.page.screenshot({ path: path.join(dossier, `${t.nom}.png`) }).catch(() => {});
    }
    // PAPOTE_JOURNAL=1 : la fin de la console de chaque téléphone dans le compte rendu (la CI, sans les captures).
    if (process.env.PAPOTE_JOURNAL) {
      for (const t of telephones) {
        console.log(`# --- console de ${t.nom} (${ctx?.name || ''}) ---`);
        for (const l of t.console.slice(-25)) console.log(`#   ${l.slice(0, 300).replace(/\n/g, ' ')}`);
      }
    }
    for (const t of telephones.splice(0)) await t.context.close().catch(() => {});
    await s.calme();
    assert.deepStrictEqual(erreursPages, [], 'erreurs dans l\'app');
    assert.deepStrictEqual(s.erreurs, [], 'erreurs dans les fonctions');
  });
}

// Émulateur Storage (firebase-tools 14.27, lib/emulator/storage/rules/runtime.js, stdout.on("data")) : il lit la
// sortie du moteur de règles morceau par morceau, comme si chaque morceau était un seul message JSON. Deux évaluations
// au même instant (nos règles lisent la base : firestore.get des membres) peuvent sortir dans le même morceau :
// JSON.parse échoue, le morceau est seulement écrit dans le journal (« {"result":{"permit":true},"id":61,...}
// {"context":...,"action":"fetch_firestore_document","server_request_id":62} »), une réponse et une question du
// moteur sont perdues, et l'émulateur Storage ne répond plus jusqu'à la fin du morceau (essai 8 sur 15 en local le
// 29/11, puis tous les suivants ; c'est aussi ce que WebKit montrait, CI 44701139869 ; CI 46250421019, morceau 1
// Chromium figé jusqu'à la coupure des 30 min). Pas un défaut de l'appli : le vrai Storage n'a pas ce moteur.
// Les requêtes des téléphones Chromium vers l'émulateur Storage passent donc une par une (versStorage, branché dans
// telephone) ; les clics, les écritures Firestore et les envois restent simultanés côté appli. Les adresses de
// téléchargement (relayées par routerInternet, avec leur jeton) ne passent pas par les règles.
// Garde-fou : une requête Storage sans réponse en STORAGE_MUET_MS fait sonder l'émulateur ; s'il ne répond plus, le
// test échoue avec un message clair, les suivants aussi tout de suite (beforeEach), et chaque fichier suivant dès son
// début (sonde du before), au lieu de pendre jusqu'à la coupure de la CI.
const STORAGE_MUET_MS = 30_000;
let fileStorage = Promise.resolve();
let storageFige = null;

/** Une requête de règles à l'émulateur Storage (lecture sans compte : refusée, mais évaluée) ; null si elle répond. */
async function sonderStorage() {
  const st = hote('FIREBASE_STORAGE_EMULATOR_HOST');
  try {
    await fetch(`http://${st.h}:${st.p}/v0/b/papote-famille-eu/o/${encodeURIComponent('families/sonde/media/sonde.jpg')}`,
      { signal: AbortSignal.timeout(10_000) });
    return null;
  } catch (e) {
    return `émulateur Storage figé : une lecture de règles reste sans réponse depuis 10 s (${e.name}). Défaut connu de `
      + 'l\'émulateur (deux évaluations de règles dans le même morceau de sortie, banc.js versStorage) : la suite de ce '
      + 'morceau ne peut plus envoyer de photo ; relancer la tâche.';
  }
}

async function verifierStorage() {
  if (storageFige) throw new Error(storageFige);
  storageFige = await sonderStorage();
  if (storageFige) throw new Error(storageFige);
}

async function versStorage(context, t) {
  const st = hote('FIREBASE_STORAGE_EMULATOR_HOST');
  const chez = (u) => (u.hostname === st.h || (u.hostname === 'localhost' && st.h === '127.0.0.1')) && Number(u.port) === st.p;
  // route.fetch part de Node : il ne voit pas context.setOffline (CI 46257298297, photos-multiples « réseau coupé
  // net à la 3e » : la reprise automatique du SDK passait hors ligne, l'envoi n'allait jamais en attente). On suit
  // donc l'état hors ligne du contexte, et une requête Storage hors ligne échoue comme dans le navigateur, avant
  // comme après son tour dans la file.
  let horsLigne = false;
  const setOffline = context.setOffline.bind(context);
  context.setOffline = (v) => { horsLigne = !!v; return setOffline(v); };
  const coupee = (route) => route.abort('internetdisconnected').catch(() => {});
  await context.route(chez, (route) => {
    if (horsLigne) return coupee(route);
    const tour = fileStorage.then(async () => {
      if (horsLigne) return coupee(route);
      if (storageFige) {
        t.erreurs.push(`[${t.nom}] ${storageFige}`);
        return route.abort('failed').catch(() => {});
      }
      let reponse;
      try {
        reponse = await route.fetch({ timeout: STORAGE_MUET_MS });
      } catch (e) {
        if (/[Tt]imeout/.test(e.message)) {
          storageFige = await sonderStorage();
          const r = route.request();
          t.erreurs.push(`[${t.nom}] requête Storage sans réponse en ${STORAGE_MUET_MS / 1000} s (${r.method()} `
            + `${r.url().split('?')[0]}) : ${storageFige || 'l\'émulateur répond encore aux autres'}`);
        }
        return route.abort('failed').catch(() => {});
      }
      if (horsLigne) return coupee(route);
      await route.fulfill({ response: reponse }).catch(() => {});
    });
    fileStorage = tour.catch(() => {});
    return tour;
  });
}

module.exports = {
  s, acteurs, admin, liensDAvant, brancher, telephone, retenue, tolerer, prevoirIncidents, appels, pannes, absents, sorties,
  get origine() { return origine; },
  get port() { return port; },
  // Couches du SDK Firebase branchées sur les émulateurs (la tablette les sert pour ses fichiers embarqués).
  get fichiersSdk() { return fichiersSdk; },
  PROJET, hote, MOTEUR, WEBKIT, APPAREIL, nonCouvert,
};
