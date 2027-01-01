// Initialisation Firebase et accès aux données, partagés par l'app famille et la tablette.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken as jetonDeAppCheck } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js';
import {
  getAuth, initializeAuth, onAuthStateChanged, browserPopupRedirectResolver, indexedDBLocalPersistence,
  browserLocalPersistence, browserSessionPersistence,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, terminate, clearIndexedDbPersistence, disableNetwork, enableNetwork,
  doc, getDoc, getDocFromCache, getDocFromServer, getDocsFromServer, setDoc, updateDoc, deleteDoc, collection, query, orderBy, limit,
  onSnapshot, addDoc, serverTimestamp, writeBatch, increment, deleteField, runTransaction,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { ecouteDurable } from './ecoute.js';

let DANS_APPLI_ANDROID = false;
try { DANS_APPLI_ANDROID = document.referrer.startsWith('android-app://fr.mapapote.famille') || sessionStorage.getItem('papote.app') === '1'; } catch (e) { /* rien */ }
const firebaseConfig = {
  apiKey: 'AIzaSyAvoivJR8p-u2VxUWzlyHzTgP20-5ZG_-E',
  // Domaine de connexion Google : celui de Firebase, même sur app.mapapote.fr (09/12). Avec app.mapapote.fr, le
  // retour de Google (« app.mapapote.fr/__/auth/handler ») est une adresse de l'appli : sur un Android où Papote est
  // INSTALLÉE, le téléphone l'ouvrait dans l'appli installée, c'est-à-dire dans une autre fenêtre que celle qui avait
  // demandé la connexion (vrai téléphone de Tanguy : grand logo de démarrage, page blanche, puis le message anglais
  // « Unable to process request due to missing initial state »). L'adresse de Firebase n'appartient pas à l'appli
  // installée : la fenêtre de Google revient et se referme toute seule, comme dans l'admin (admin.js).
  // Seule l'appli Android de Papote (page ouverte par fr.mapapote.famille) garde app.mapapote.fr : la fenêtre n'y
  // existe pas, la connexion y passe par une redirection, qui demande le même domaine que la page.
  // Sur les adresses de Papote, la page Google affiche « pour continuer vers connexion.mapapote.fr » au lieu de
  // l'adresse technique de Firebase (liste à faire ap29, 18/12). connexion.mapapote.fr n'appartient pas non plus à
  // l'appli installée (son domaine est app.mapapote.fr) : le retour de Google ne s'ouvre pas dans l'appli installée.
  // Ailleurs (essais, aperçus), l'adresse de Firebase reste.
  authDomain: location.hostname === 'app.mapapote.fr' && DANS_APPLI_ANDROID ? 'app.mapapote.fr'
    : /(^|\.)mapapote\.fr$/.test(location.hostname) ? 'connexion.mapapote.fr' : 'papote-famille.firebaseapp.com',
  projectId: 'papote-famille',
  storageBucket: 'papote-famille.firebasestorage.app',
  messagingSenderId: '807031084851',
  appId: '1:807031084851:web:b8048e2952cb1e893b1046',
};

const app = initializeApp(firebaseConfig);

// App Check : prouve que les requêtes viennent de l'app Papote (et pas d'un script). Clé de site
// reCAPTCHA Enterprise (publique) créée dans la console Google Cloud ; vide = App Check pas encore actif.
const RECAPTCHA_SITE_KEY = '6Lc33fYtAAAAAJSeuhEVo8IK1rs0BwlDS5zN9A7M';
let appCheck = null;
if (RECAPTCHA_SITE_KEY) {
  try {
    appCheck = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
  } catch (e) {
    console.warn('App Check indisponible', e);
  }
}
const FID_KEY = 'papote.fid';

// Ouverture sans réponse du serveur (26/12) : Firebase vérifie le compte gardé avant de le rendre, et attend jusqu'à
// 30 s un réseau qui ne répond pas (VPN allumé, 4G et Wi-Fi coupés). Tant que l'appli s'ouvre sur ce que le téléphone a
// gardé (ouvrirSurLaCopie), ses demandes de compte échouent tout de suite : Firebase garde alors le compte tel quel.
const COMPTE = /\/\/(identitytoolkit|securetoken)\.googleapis\.com\/|\/(identitytoolkit|securetoken)\.googleapis\.com\//;
let surLaCopie = null; // promesse tenue quand on n'attend plus le serveur
// Jamais pendant une connexion (lien d'e-mail, billet, retour de Google) : celle-là a besoin du serveur, même lent.
function connexionEnCours() {
  if (/[?&](oobCode|billet)=/.test(location.search)) return true;
  try { return Object.keys(sessionStorage).some((c) => c.includes('pendingRedirect')); } catch (e) { return false; }
}
if (typeof window !== 'undefined' && window.papoteConnexion && savedFamilyId() && !connexionEnCours()) {
  const demander = window.fetch.bind(window);
  let abandonner;
  surLaCopie = { attente: new Promise((ok) => { abandonner = ok; }), finie: false, active: false };
  surLaCopie.abandonner = abandonner;
  window.fetch = (cible, options) => {
    const reponse = demander(cible, options);
    if (surLaCopie.finie || !COMPTE.test(String(cible?.url || cible))) return reponse;
    return Promise.race([reponse, surLaCopie.attente.then(() => { throw new TypeError('Failed to fetch'); })]);
  };
  window.papoteConnexion.premiere.then((repond) => { if (!repond) ouvrirSurLaCopie(); });
}
// Sur téléphone, Firebase charge aussi la fenêtre de Google avant de rendre le compte : pareil, il n'est plus attendu.
function ouvrirComptes() {
  if (!surLaCopie) return getAuth(app);
  try {
    // Les mêmes réglages que getAuth.
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
      popupRedirectResolver: class extends browserPopupRedirectResolver {
        _initialize(compte) {
          const prete = super._initialize(compte);
          if (surLaCopie.finie) return prete;
          return Promise.race([prete, surLaCopie.attente.then(() => { throw new Error('Google : le serveur ne répond pas'); })]);
        }
      },
    });
  } catch (e) {
    return getAuth(app);
  }
}
export const auth = ouvrirComptes();
/** La connexion Google peut-elle passer par une redirection (page qui part chez Google et revient) ? Seulement si le
 *  domaine de connexion est celui de la page : sinon Chrome et Safari séparent leurs mémoires et Google ne retrouve
 *  pas la demande au retour (« missing initial state »). Aussi sur l'ordinateur des essais (émulateurs). */
export const redirectionGooglePossible = firebaseConfig.authDomain === location.hostname || ['localhost', '127.0.0.1'].includes(location.hostname);

// Base et bucket : ceux d'origine, ou ceux que config/base (dans la base d'origine) désigne après la
// bascule en Europe ({ database: 'eu', bucket: 'papote-famille-eu' }). Le choix est retenu sur le
// téléphone pour ouvrir directement la bonne base aux lancements suivants.
const BASE_KEY = 'papote.base';
let base = { database: '(default)', bucket: null };
try {
  const saved = JSON.parse(localStorage.getItem(BASE_KEY) || 'null');
  if (saved && typeof saved.database === 'string' && saved.database) base = saved;
} catch (e) { /* stockage indisponible */ }

// Filet : si la base locale meurt en cours de route (erreur interne de Firestore), plus rien ne se lit ni ne s'écrit
// et la page reste figée sans un mot. Un rechargement la rouvre saine ; une fois par minute au plus, jamais en boucle.
const BASE_MORTE = /INTERNAL ASSERTION FAILED|Failed to obtain exclusive access to the persistence layer/;
function baseMorte(texte) {
  if (!BASE_MORTE.test(String(texte || ''))) return;
  try {
    if (Date.now() - Number(sessionStorage.getItem('papote.baseMorte') || 0) < 60_000) return;
    sessionStorage.setItem('papote.baseMorte', String(Date.now()));
  } catch (e) { return; }
  location.reload();
}
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => baseMorte(e.message || e.error?.message));
  window.addEventListener('unhandledrejection', (e) => baseMorte(e.reason?.message || e.reason));
}

function ouvrirBase(database) {
  const id = database && database !== '(default)' ? database : undefined;
  try {
    // Cache local : l'app reste lisible si le réseau coupe. Partagé entre les fenêtres du même téléphone (vrai essai de
    // Tanguy, 10/12) : l'appli installée endormie en arrière-plan, Papote ouvert dans Chrome ; avec une copie réservée
    // à une seule fenêtre, Chrome la prenait et l'appli installée, au retour, restait figée (Firestore mort).
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    }, id);
  } catch (e) {
    return initializeFirestore(app, {}, id);
  }
}

let db = ouvrirBase(base.database);
export { db };

/** Le serveur ne répond pas : l'ouverture lit la copie gardée, sans attendre les 10 s de Firestore. */
function ouvrirSurLaCopie() {
  if (!surLaCopie || surLaCopie.finie || surLaCopie.active) return;
  surLaCopie.active = true;
  surLaCopie.abandonner();
  disableNetwork(db).catch(() => {});
}
/** L'ouverture se fait-elle sur la copie gardée ? */
export const ouvertureSurLaCopie = () => !!surLaCopie?.active && !surLaCopie.finie;
/** L'appli est ouverte (ou n'a pas pu l'être) : Firestore cherche de nouveau le serveur, et se met à jour tout seul. */
export function finOuverture() {
  if (!surLaCopie || surLaCopie.finie) return;
  surLaCopie.finie = true;
  if (surLaCopie.active) enableNetwork(db).catch(() => {});
}

/** Bucket Storage à utiliser (undefined = celui d'origine). */
export function bucketUrl() {
  return base.bucket ? `gs://${base.bucket}` : undefined;
}

/** Après la connexion, avant toute lecture : suit config/base si la bascule a eu lieu. */
export async function choisirBase() {
  if (base.database !== '(default)' && base.bucket) return;
  // Base déjà choisie mais sans bucket : le téléphone a gardé un réglage lu sans lui (bascule faite en deux temps) et ne
  // le relisait jamais. Ses photos partaient alors vers l'ancien bucket américain, fermé à tout : « storage/unauthorized »
  // à chaque envoi (iPhone du frère de Tanguy, 19/12). On relit config/base dans la base d'origine.
  if (base.database !== '(default)') {
    try {
      const snap = await getDoc(doc(getFirestore(app), 'config', 'base'));
      const c = snap.exists() ? snap.data() : null;
      if (c && typeof c.bucket === 'string' && c.bucket) {
        base = { ...base, bucket: c.bucket };
        try { localStorage.setItem(BASE_KEY, JSON.stringify(base)); } catch (e) { /* rien */ }
      }
    } catch (err) {
      console.warn('config/base illisible, bucket inchangé', err);
    }
    return;
  }
  try {
    const snap = await getDoc(doc(db, 'config', 'base'));
    const c = snap.exists() ? snap.data() : null;
    if (c && typeof c.database === 'string' && c.database && c.database !== '(default)') {
      base = { database: c.database, bucket: typeof c.bucket === 'string' && c.bucket ? c.bucket : null };
      try { localStorage.setItem(BASE_KEY, JSON.stringify(base)); } catch (e) { /* rien */ }
      db = ouvrirBase(base.database);
    }
  } catch (err) {
    console.warn("config/base illisible, base d'origine gardée", err);
  }
}
/** Déconnexion ou retrait de la famille : la copie locale de la base (IndexedDB) est effacée, puis la base rouverte. */
export async function viderCacheLocal() {
  let arretee = false;
  try {
    await terminate(db);
    arretee = true;
    await clearIndexedDbPersistence(db);
  } catch (err) {
    console.warn('Copie locale de la base non effacée', err);
  }
  if (arretee) db = ouvrirBase(base.database);
  // Les photos et les sons gardés en taille réelle sur le téléphone partent avec (03/12 : ils restaient après une
  // déconnexion ou un retrait de la famille).
  try { await caches.delete(MEDIA_CACHE); } catch (e) { /* cache indisponible */ }
}
// Écriture d'un document par une simple demande web, pour le seul moment où l'écriture ordinaire ne part plus :
// la page qui se ferme (appel.js, « j'ai raccroché »). jetonsRest() se demande d'avance, tant que la page vit.
export async function jetonsRest() {
  const id = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  let appli = '';
  try { if (appCheck) appli = (await jetonDeAppCheck(appCheck, false)).token || ''; } catch (e) { /* sans App Check */ }
  return { id, appli };
}
export function adresseRest(chemin) {
  const r = db._settings || {};
  const hote = r.host && r.host !== 'firestore.googleapis.com' ? `${r.ssl === false ? 'http' : 'https'}://${r.host}` : 'https://firestore.googleapis.com';
  const base_ = base.database && base.database !== '(default)' ? base.database : '(default)';
  return `${hote}/v1/projects/${(db.app && db.app.options && db.app.options.projectId) || firebaseConfig.projectId}/databases/${base_}/documents/${chemin}`;
}
// Pour les appels vidéo (appel.js).
export {
  doc, getDoc, collection, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp, writeBatch,
  increment, deleteField,
};

/** Un changement (rappel, anniversaire, réglage) attend-il encore le réseau dans une de ces familles ? Chacun touche aussi
 *  la fiche de la famille (rev) : c'est elle qu'on regarde, dans la copie du téléphone. Marche aussi appli rouverte. */
export async function changementEnAttente(fids) {
  const enAttente = () => Promise.all(fids.map((fid) => getDocFromCache(doc(db, 'families', fid))
    .then((snap) => snap.metadata.hasPendingWrites, () => false))).then((l) => l.some(Boolean));
  if (!await enAttente()) return false;
  if (navigator.onLine === false) return true;
  await new Promise((r) => setTimeout(r, 1000)); // du réseau : juste en train de partir ?
  return enAttente();
}

// ---------- Écrire tout de suite, ou pas du tout (relecture du 24/12) ----------
// Une écriture ordinaire faite sans réseau ne répond jamais : elle reste gardée par l'appli, même fermée, et part à la
// réouverture. Voulu pour un message, une photo, un rappel. Jamais pour ce qui n'a de sens qu'à l'instant : un appel
// faisait sonner la tablette des heures après, un redémarrage la redémarrait à l'improviste. Une transaction, elle,
// n'est jamais gardée : elle réussit maintenant ou échoue.
// Le téléphone peut se croire en ligne sans l'être (VPN allumé, Wi-Fi sans internet) : la page le vérifie auprès du
// serveur (index.html, papoteConnexion). Page d'avant, ou admin : ce que dit le téléphone.
export const horsReseau = () => (window.papoteConnexion ? !window.papoteConnexion.enLigne() : navigator.onLine === false);
export class PasDeReseauError extends Error {
  constructor(message = 'Pas de réseau') { super(message); this.name = 'PasDeReseauError'; this.code = 'pas-de-reseau'; }
}
/**
 * Lecture sur le serveur, jamais sur la copie du téléphone. Le réseau à peine revenu, la base se croit encore coupée et
 * refuse tout de suite : « Réessayer » échouait plusieurs fois de suite (31/12). On redemande pendant « delai ».
 */
export async function lireAuServeur(q, delai = 15_000) {
  const fin = Date.now() + delai;
  for (;;) {
    if (horsReseau()) throw new PasDeReseauError();
    let minuterie;
    const tard = new Promise((_, rate) => { minuterie = setTimeout(() => rate(new PasDeReseauError('Pas de réponse')), Math.max(0, fin - Date.now())); });
    try { return await Promise.race([getDocsFromServer(q), tard]); } catch (err) {
      if (err?.code !== 'unavailable' || Date.now() + 1_500 > fin) throw err;
    } finally { clearTimeout(minuterie); }
    await new Promise((r) => { setTimeout(r, 1_500); });
  }
}
const DIRECT_MS = 10_000;
/**
 * ecrire(tx) : les écritures (tx.set, tx.update, tx.delete), sans lecture. Lève une erreur si rien n'a pu être écrit en
 * « delai » millisecondes (PasDeReseauError sans réseau ou serveur muet).
 * repere : document créé par cette écriture. Réponse du serveur perdue en route : au nouvel essai il existe déjà, on ne
 * l'écrit pas une 2e fois (un appel déjà décroché repasserait à « sonne »).
 * siTard : l'écriture est finalement passée après qu'on a dit « ça n'est pas parti » : de quoi la défaire.
 */
export async function ecrireMaintenant(ecrire, { repere = null, fait = (d) => d.exists(), siTard = null, delai = DIRECT_MS } = {}) {
  if (horsReseau()) throw new PasDeReseauError();
  // L'heure est relue à chaque essai : appli endormie par le téléphone en plein envoi, elle ne reprend pas au réveil.
  const debut = Date.now();
  let abandonne = false;
  let essais = 0;
  const ecriture = runTransaction(db, async (tx) => {
    if (abandonne || Date.now() - debut > delai) throw new PasDeReseauError();
    essais++;
    if (essais > 1 && repere) {
      const deja = await tx.get(repere).catch((err) => { if (err?.code === 'permission-denied') return null; throw err; });
      if (deja && fait(deja)) return;
    }
    ecrire(tx);
  }).catch(async (err) => {
    // Écriture arrivée deux fois (réponse perdue, demande renvoyée par le téléphone ou retouchée) : la 2e est refusée
    // parce que la 1re est faite. Le document est là : c'est réussi, pas un échec à montrer (24/12).
    if (repere && err?.code === 'permission-denied'
      && await getDocFromServer(repere).then(fait, () => false)) return;
    throw err;
  });
  let minuterie;
  try {
    await Promise.race([ecriture, new Promise((_, rate) => {
      minuterie = setTimeout(() => {
        abandonne = true;
        ecriture.then(() => siTard?.(), () => {});
        rate(new PasDeReseauError('Le serveur ne répond pas'));
      }, delai);
    })]);
  } finally {
    clearTimeout(minuterie);
  }
}

export function normalizeCode(raw) {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatCode(code) {
  const c = normalizeCode(code);
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

export function currentUser() {
  return new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, (user) => {
      stop();
      resolve(user);
    });
  });
}

/** Prévenu à chaque changement de compte sur ce téléphone, y compris quand la connexion se fait dans un AUTRE onglet
 *  (le lien de l'e-mail s'ouvre dans un nouvel onglet : celui où il a été demandé doit suivre, 09/12). */
export function suivreConnexion(suite) {
  return onAuthStateChanged(auth, suite);
}

export async function ensureSignedIn() {
  const user = await currentUser();
  if (user) return user;
  // Plus de compte anonyme : il faut s'être connecté (Google ou lien e-mail) avant.
  throw new Error('Connexion requise');
}

// Deux onglets sur deux familles (01/01) : chacun garde la sienne. L'onglet rechargé s'ouvrait sur celle de l'autre.
export function savedFamilyId() {
  try { return localStorage.getItem(FID_KEY) && (sessionStorage.getItem(FID_KEY) || localStorage.getItem(FID_KEY)); } catch (e) { return null; }
}

export function saveFamilyId(fid) {
  try {
    for (const garde of [localStorage, sessionStorage]) {
      if (fid) garde.setItem(FID_KEY, fid);
      else garde.removeItem(FID_KEY);
    }
  } catch (e) { /* stockage indisponible */ }
}

// Renvoie { family, member } si l'utilisateur appartient toujours à la famille enregistrée.
export async function loadMembership() {
  const fid = savedFamilyId();
  const user = await currentUser();
  if (!fid || !user) return null;
  // Les deux fiches lues en même temps. Sans fiche membre, la lecture de la famille est refusée : c'est la fiche membre
  // qui décide. Illisible (refus passager, réseau) n'est pas « sans famille » : l'erreur remonte, l'entrée est réessayée
  // (25/12 : « Rejoindre une famille » montré à quelqu'un qui en faisait déjà partie).
  const [memberSnap, famille] = await Promise.all([
    getDoc(doc(db, 'families', fid, 'members', user.uid)),
    getDoc(doc(db, 'families', fid)).then((snap) => ({ snap }), (erreur) => ({ erreur })),
  ]);
  if (!memberSnap.exists() || memberSnap.data().status === 'pending') return null;
  if (famille.erreur) throw famille.erreur;
  return {
    fid,
    family: famille.snap.data(),
    // Colis pas encore arrivé : la tablette n'est pas dans la famille. La copie du téléphone ne répond que si le
    // serveur se tait (1er janvier : l'accueil entier, « Appel vidéo » et « Messages » compris, prenait la place de l'attente).
    // Elle peut dater d'avant l'arrivée : selonCopie, l'attente ne dit alors pas où en est la tablette.
    selonCopie: famille.snap.metadata.fromCache,
    pasEncoreLa: !!famille.snap.data()?.colis?.etape,
    member: memberSnap.data(),
    uid: user.uid,
  };
}

export class CodeInconnuError extends Error {}

/**
 * Famille d'un code d'invitation (lien ou QR code), sans la rejoindre : l'id de la famille, null si le code ne
 * correspond à aucune famille (ou est celui d'une tablette), undefined si la base n'a pas pu être lue (réseau).
 */
export async function familleDuCode(rawCode) {
  const code = normalizeCode(rawCode || '');
  if (!code) return null;
  try {
    const invite = await getDoc(doc(db, 'invites', code));
    if (!invite.exists() || invite.data().kind === 'tablette') return null;
    return invite.data().fid || null;
  } catch (e) {
    return undefined;
  }
}

// suite : rempli pour l'appelant ({ status: 'active' | 'pending' }) quand la fiche vient d'être créée ici.
// suite.profil ({ genre, face, moi }) : « Vos informations » écrites sur la fiche dès sa création, pour qu'elles suivent
// le compte pendant l'attente (Tanguy, 14/12). Si la base les refuse (règles d'avant), la fiche est créée sans elles.
export async function joinFamily(rawCode, name, role = 'famille', suite = {}) {
  const code = normalizeCode(rawCode);
  const user = await ensureSignedIn();
  let invite;
  try {
    invite = await getDoc(doc(db, 'invites', code));
  } catch (e) {
    // Sans réseau, le code n'a pas pu être lu : ce n'est pas un « code inconnu » (nuit du 02/12 : un bon code touché
    // sans réseau répondait « Code inconnu » et montrait le champ du code). L'appelant dit de vérifier la connexion.
    if (e?.code === 'unavailable' || /offline/i.test(e?.message || '') || navigator.onLine === false) throw e;
    throw new CodeInconnuError();
  }
  if (!invite.exists()) throw new CodeInconnuError();
  const { fid, kind } = invite.data();
  // Le code d'installation d'une tablette ne sert pas à rejoindre depuis un téléphone.
  if (kind === 'tablette' && role !== 'tablette') throw new CodeInconnuError();
  const memberRef = doc(db, 'families', fid, 'members', user.uid);
  let fiche = null;
  try {
    const snap = await getDoc(memberRef);
    if (snap.exists()) fiche = snap.data();
  } catch (e) { /* pas encore membre : lecture refusée */ }
  // Demande déjà envoyée, code retapé : elle attend toujours, rien à écrire (30/12 : les règles refusent d'y toucher,
  // et l'appli disait de vérifier la connexion).
  if (fiche?.status === 'pending') suite.status = 'pending';
  else if (fiche) await ecrireMaintenant((tx) => tx.update(memberRef, { name }));
  else {
    const base = {
      name, role, code, joinedAt: serverTimestamp(), uid: user.uid, email: (user.email || '').toLowerCase(),
    };
    const profil = role === 'famille' && suite.profil && Object.keys(suite.profil).length ? suite.profil : null;
    const fiches = profil ? [{ ...base, ...profil }, base] : [base];
    // Maintenant ou jamais (ecrireMaintenant) : réseau perdu au moment d'écrire, « Un instant… » tournait sans fin, et la
    // demande partait plus tard, sans un mot, même abandonnée entre-temps. Seul un refus mène à l'essai suivant.
    const refusee = (err) => { if (err?.code !== 'permission-denied') throw err; };
    for (let i = 0; i < fiches.length; i++) {
      try {
        // Le propriétaire qui revient dans sa famille (ou un invité par e-mail) entre directement…
        // L'invitation à son adresse est effacée dans la même écriture : la règle Firestore l'exige, elle ne sert qu'une fois.
        await ecrireMaintenant((tx) => {
          tx.set(memberRef, { ...fiches[i], status: 'active' });
          if (user.email) tx.delete(doc(db, 'families', fid, 'invitations', user.email.toLowerCase()));
        }, { repere: memberRef, fait: (d) => d.exists() && d.data().status === 'active' });
        suite.status = 'active';
        break;
      } catch (e) {
        refusee(e);
        try {
          // … sinon il arrive en attente : un responsable doit l'accepter.
          await ecrireMaintenant((tx) => tx.set(memberRef, { ...fiches[i], status: 'pending' }), { repere: memberRef });
          suite.status = 'pending';
          break;
        } catch (err) {
          refusee(err);
          if (i === fiches.length - 1) throw err;
        }
      }
    }
  }
  // Demande en attente : la famille ouverte sur ce téléphone reste la sienne (avec plusieurs familles, l'appli
  // rouvrait la première de la liste).
  if (suite.status !== 'pending') saveFamilyId(fid);
  return fid;
}

export async function leaveFamily(fid, uid) {
  // Sans réseau : lève une erreur, rien n'est gardé pour plus tard (24/12 : on quittait la famille à la réouverture).
  try {
    await ecrireMaintenant((tx) => tx.delete(doc(db, 'families', fid, 'members', uid)));
  } catch (err) {
    // Refusé : déjà parti ? Seulement si le serveur dit que la fiche n'existe plus (25/12).
    if (err?.code !== 'permission-denied'
      || (await getDocFromServer(doc(db, 'families', fid, 'members', uid)).catch(() => null))?.exists() !== false) throw err;
  }
  saveFamilyId(null);
}

/** Comme onSnapshot, mais rouverte toute seule après un refus (ecoute.js). erreur(err) rend false pour en rester là. */
export function ecouter(cible, options, recu, erreur) {
  return ecouteDurable((rate) => onSnapshot(cible, options, recu, rate), erreur);
}

/** Membres en temps réel ; fromCache dit si les données viennent du cache (pas encore du serveur). */
export function watchMembers(fid, callback, onError) {
  // includeMetadataChanges : pour savoir quand le serveur a répondu (fromCache passe à false). Les autres changements
  // de « métadonnées » (une écriture sur ma fiche en cours puis confirmée) ne changent rien aux fiches : l'accueil
  // n'est plus redessiné pour rien.
  let dejaServeur = null;
  return onSnapshot(collection(db, 'families', fid, 'members'), { includeMetadataChanges: true }, (snap) => {
    const fromCache = snap.metadata.fromCache;
    if (dejaServeur !== null && fromCache === dejaServeur && !snap.docChanges().length) return;
    dejaServeur = fromCache;
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })), fromCache);
  }, onError);
}

// Signale aux tablettes qu'il y a du nouveau : elles ne relisent que lorsque ce compteur bouge.
export function bumpRev(batch, fid) {
  batch.update(doc(db, 'families', fid), { rev: increment(1) });
}

/**
 * Un envoi : le document ne contient qu'un petit aperçu (thumb) ; la photo ou le son en taille
 * réelle sont dans posts/{id}/media/{image|audio} et ne sont téléchargés qu'à la demande.
 */
export const VIDEO_CHUNK = 700_000; // morceaux de base64 (un document Firestore fait 1 Mo au plus)
export const MAX_VIDEO_CHUNKS = 14; // 9,8 Mo au plus : sous la limite de 10 Mo d’une écriture groupée (repli si Storage est indisponible)

export async function addPost(fid, {
  type, text, image, thumb, audio, duration, video, mime, authorUid, authorName, id, garder,
}) {
  // id : identifiant choisi d'avance par l'appelant (un envoi rejoué retombe sur le même, jamais de doublon).
  const postRef = id ? doc(db, 'families', fid, 'posts', id) : doc(collection(db, 'families', fid, 'posts'));
  const batch = writeBatch(db);
  const data = {
    type, text, image: null, authorUid, authorName,
    createdAt: serverTimestamp(), seenAt: null, hearts: 0,
  };
  if (garder === false) data.garder = false; // « juste pour dire bonjour » : pas gardée sur la tablette (14/12)
  if (image) { data.thumb = thumb; data.hasMedia = true; }
  if (audio) { data.hasMedia = true; data.duration = duration; }
  // Vidéo : base64 découpé en morceaux posts/{id}/media/video0, video1…
  const videoParts = [];
  if (video) {
    for (let i = 0; i < video.length; i += VIDEO_CHUNK) videoParts.push(video.slice(i, i + VIDEO_CHUNK));
    Object.assign(data, { thumb, hasMedia: true, duration, chunks: videoParts.length, mime });
  }
  batch.set(postRef, data);
  videoParts.forEach((part, i) => batch.set(doc(postRef, 'media', `video${i}`), { data: part }));
  if (image) batch.set(doc(postRef, 'media', 'image'), { data: image });
  if (audio) batch.set(doc(postRef, 'media', 'audio'), { data: audio });
  bumpRev(batch, fid);
  await batch.commit();
  return postRef;
}

export async function deletePost(fid, post) {
  const postRef = doc(db, 'families', fid, 'posts', post.id);
  // Maintenant ou jamais (25/12) : gardée sans réseau, la suppression n'avait aucune réponse et partait plus tard.
  await ecrireMaintenant((tx) => {
    if (post.hasMedia) {
      tx.delete(doc(postRef, 'media', 'image'));
      tx.delete(doc(postRef, 'media', 'audio'));
      for (let i = 0; i < (post.chunks || 0); i++) tx.delete(doc(postRef, 'media', `video${i}`));
    }
    tx.delete(postRef);
    bumpRev(tx, fid);
  });
}

// ---------- Photos et sons en taille réelle, gardés en cache sur le téléphone ----------

const MEDIA_CACHE = 'papote-media-v1';

async function cacheGet(key) {
  try {
    const cache = await caches.open(MEDIA_CACHE);
    const hit = await cache.match(key);
    return hit ? URL.createObjectURL(await hit.blob()) : null;
  } catch (e) { return null; }
}

async function cachePut(key, blob) {
  try {
    const cache = await caches.open(MEDIA_CACHE);
    await cache.put(key, new Response(blob, { headers: { 'Content-Type': blob.type } }));
  } catch (e) { /* cache indisponible */ }
}

/** Renvoie une adresse affichable (blob:) pour la photo ou le son d'un envoi. */
export async function loadMedia(fid, post, kind) {
  // Anciens envois : le média est directement dans le document.
  const inline = kind === 'image' ? post.image : post.audio;
  if (inline) return inline;
  const key = `/media/${fid}/${post.id}/${kind}`;
  const cached = await cacheGet(key);
  if (cached) return cached;
  let blob;
  if (kind === 'video') {
    const parts = [];
    for (let i = 0; i < (post.chunks || 0); i++) {
      const part = await getDoc(doc(db, 'families', fid, 'posts', post.id, 'media', `video${i}`));
      if (!part.exists()) return null;
      parts.push(part.data().data);
    }
    blob = await (await fetch(`data:${post.mime || 'video/mp4'};base64,${parts.join('')}`)).blob();
  } else {
    const snap = await getDoc(doc(db, 'families', fid, 'posts', post.id, 'media', kind));
    if (!snap.exists()) return null;
    blob = await (await fetch(snap.data().data)).blob();
  }
  await cachePut(key, blob);
  return URL.createObjectURL(blob);
}

export function markSeen(fid, pid) {
  return updateDoc(doc(db, 'families', fid, 'posts', pid), { seenAt: serverTimestamp() });
}

export function sendHeart(fid, pid) {
  return updateDoc(doc(db, 'families', fid, 'posts', pid), { hearts: increment(1), seenAt: serverTimestamp() });
}

export function toDate(ts) {
  if (!ts) return null;
  if (ts.toDate) return ts.toDate();
  return new Date(ts);
}
