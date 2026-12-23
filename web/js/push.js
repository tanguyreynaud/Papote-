// Notifications push : la tablette peut faire sonner le téléphone d'un proche, même app fermée.
// Le jeton du téléphone est rangé dans families/{fid}/members/{uid}/private/push (lisible
// seulement par soi-même) ; la fonction serveur appelsPush l'utilise pour prévenir des appels
// de la tablette et des appels manqués. Les messages sont affichés par sw.js.
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getMessaging, getToken, isSupported } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js';
import { arrayRemove, arrayUnion } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db, doc, setDoc, updateDoc, serverTimestamp } from './firebase.js';

// App Android Papote (dossier telephone/ du dépôt) : elle ouvre l'app famille avec ?natif=<jeton>.
// Ce téléphone sonne alors comme un vrai appel par elle, plus par les notifications du navigateur.
// Le jeton n'est cru que si la page a été ouverte par l'app elle-même (Chrome met alors
// document.referrer = android-app://fr.mapapote.famille/) : un simple lien
// https://app.mapapote.fr/?natif=<jeton d'un autre> enverrait sinon les appels (et le jeton de
// connexion de l'écran d'appel, functions/appels.js) à ce jeton-là. Ancienne clé (papote.jetonNatif)
// abandonnée : elle a pu être remplie par un tel lien avant ce contrôle.
const CLE_NATIF = 'papote.natif';
const CLE_MUET = 'papote.natifMuet';
const PAR_APP_ANDROID = /^android-app:\/\/fr\.mapapote\.famille(\/|$)/;
const JETON_FCM = /^[A-Za-z0-9_:-]{20,4096}$/;
try { localStorage.removeItem('papote.jetonNatif'); } catch (e) { /* rien */ }

// App iPhone Papote (dossier ios/ du dépôt) : la page tourne dans l'appli, qui pose window.PapoteiOS avant tout script
// de la page (jeton de notification, réglage des notifications d'iOS) et reçoit ses demandes par
// window.webkit.messageHandlers.papote. Une page web ordinaire n'a ni l'un ni l'autre, et un lien ne peut pas les
// remplir. Les notifications de ce téléphone passent par l'appli : jeton rangé dans le champ « ios » de la fiche
// (functions/push.js y ajoute le texte de la notification, l'iPhone n'affichant rien pour des données seules).
export const inIosApp = () => !!window.PapoteiOS && typeof window.PapoteiOS === 'object'
  && !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.papote);
const etatIos = () => (inIosApp() ? window.PapoteiOS : {});
const jetonIos = () => (JETON_FCM.test(etatIos().jeton || '') ? etatIos().jeton : null);
function demanderIos(action) {
  try { window.webkit.messageHandlers.papote.postMessage({ action }); } catch (e) { /* rien */ }
}
/** « Ouvrir les réglages » : la page de Papote dans les Réglages de l'iPhone (caméra, micro, notifications). */
export const ouvrirReglagesIos = () => demanderIos('reglages');
/** L'appli redit son état (jeton, notifications) : à appeler au démarrage de la page. */
export const appliIosPrete = () => { if (inIosApp()) demanderIos('pret'); };
// Attend que l'appli annonce un état qui passe le test (évènement « papote-ios »), au plus `ms`.
function attendreIos(test, ms) {
  return new Promise((fini) => {
    if (test()) { fini(true); return; }
    let minuterie;
    const verifier = () => { if (test()) fin(true); };
    function fin(v) { window.removeEventListener('papote-ios', verifier); clearTimeout(minuterie); fini(v); }
    minuterie = setTimeout(() => fin(test()), ms);
    window.addEventListener('papote-ios', verifier);
  });
}

/**
 * Paramètres que seule l'app Android peut donner (natif, notifs, pause, quitter), ou null si la
 * page n'a pas été ouverte par elle. Le dernier ?natif= est le sien (Ouverture l'ajoute à la fin,
 * même quand elle a été ouverte par un lien qui en portait déjà un).
 */
export function launchFromAndroidApp(params, referrer = document.referrer) {
  if (!PAR_APP_ANDROID.test(referrer || '')) return null;
  const natif = params.getAll('natif').pop() || null;
  return { natif: natif && JETON_FCM.test(natif) ? natif : null, notifsOff: params.get('notifs') === '0' };
}

// notifsOff : Android bloque les notifications de l'app (ou son canal « Appels ») : elle ne peut
// pas sonner, le jeton ne doit pas compter comme un téléphone prévenu.
export function rememberNativeToken(jeton, notifsOff = false) {
  try {
    localStorage.setItem(CLE_NATIF, jeton);
    if (notifsOff) localStorage.setItem(CLE_MUET, '1'); else localStorage.removeItem(CLE_MUET);
  } catch (e) { /* rien */ }
}

/** L'appli Android vient d'obtenir les notifications (page « Configurer votre téléphone ») : elle peut sonner. */
export function notifsNativesAutorisees() {
  try { localStorage.removeItem(CLE_MUET); } catch (e) { /* rien */ }
}

// Ouvert dans l'app Android : c'est elle qui fait sonner le téléphone.
export function inNativeApp() {
  return !!nativeToken();
}

/** L'app Android est là, mais Android l'empêche de sonner (notifications coupées). */
export function nativeNotificationsOff() {
  try { return !!nativeToken() && localStorage.getItem(CLE_MUET) === '1'; } catch (e) { return false; }
}

function nativeToken() {
  try { return localStorage.getItem(CLE_NATIF); } catch (e) { return null; }
}

export async function pushSupported() {
  if (inIosApp()) return true;
  if (nativeToken()) return true;
  try {
    return 'Notification' in window && 'serviceWorker' in navigator && await isSupported();
  } catch (e) {
    return false;
  }
}

export function pushAllowed() {
  if (inIosApp()) return etatIos().notifs === 'autorisees';
  if (nativeToken()) return !nativeNotificationsOff();
  return 'Notification' in window && Notification.permission === 'granted';
}

// Sonnerie vérifiée sur ce téléphone (Tanguy, 11/12). Papote installée sur Android (depuis Chrome) avait ses
// notifications bloquées dans les réglages d'Android, Chrome les ayant autorisées : la page lisait « autorisées »
// (Notification.permission), Réglages disait « Votre téléphone sonne », et rien ne sonnait. Une page web ne peut pas
// lire ce blocage : la seule preuve est une notification d'essai reçue ET touchée sur ce téléphone (functions/
// sonnerie-essai.js, web/sw.js « essai »). Vaut 30 jours ; oubliée si le jeton du navigateur change.
// Seulement pour les notifications du navigateur : l'app Android et l'app iPhone disent elles-mêmes si elles sont
// bloquées (nativeNotificationsOff, etatIos).
const CLE_VERIFIEE = 'papote.notifVerifiee';
const CLE_JETON_WEB = 'papote.jetonWeb';
export const VERIFIEE_MS = 30 * 24 * 3600_000;
export function sonnerieVerifiee(maintenant = Date.now()) {
  try {
    const le = Number(localStorage.getItem(CLE_VERIFIEE));
    return le > 0 && le <= maintenant + 60_000 && maintenant - le < VERIFIEE_MS;
  } catch (e) { return false; }
}
export function noterSonnerieVerifiee() {
  try { localStorage.setItem(CLE_VERIFIEE, String(Date.now())); } catch (e) { /* rien */ }
}
/** Notifications du navigateur autorisées, mais rien ne prouve encore que ce téléphone sonne. */
export function sonnerieAVerifier() {
  return !inIosApp() && !nativeToken() && pushAllowed() && !sonnerieVerifiee();
}
// Jeton du navigateur de ce téléphone : un nouveau jeton (réinstallation, données effacées) annule la vérification.
function retenirJetonWeb(jeton) {
  try {
    if (localStorage.getItem(CLE_JETON_WEB) === jeton) return;
    localStorage.setItem(CLE_JETON_WEB, jeton);
    localStorage.removeItem(CLE_VERIFIEE);
  } catch (e) { /* rien */ }
}
/** Jeton du navigateur de ce téléphone (notifications déjà autorisées), ou null. Ne demande rien à la personne. */
export async function jetonCeTelephone() {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !await isSupported()) return null;
    const registration = await navigator.serviceWorker.register('sw.js');
    const jeton = await getToken(getMessaging(getApp()), { serviceWorkerRegistration: registration });
    if (!jeton) return null;
    retenirJetonWeb(jeton);
    return jeton;
  } catch (e) {
    console.warn('Notifications : jeton impossible pour l\'essai', e);
    return null;
  }
}

export function pushRefused() {
  if (inIosApp()) return etatIos().notifs === 'refusees';
  if (nativeToken()) return nativeNotificationsOff();
  return 'Notification' in window && Notification.permission === 'denied';
}

// À appeler après un appui (le navigateur exige un geste pour demander l'autorisation),
// ou au lancement quand l'autorisation est déjà donnée. Renvoie vrai si le téléphone sonnera.
// onGranted : appelé dès que l'autorisation est donnée, avant l'enregistrement du jeton (plus lent).
// fids : une famille ou TOUTES les familles du proche (2e passe notifications, 10/12) : le jeton n'était rangé que
// dans la famille ouverte. Un proche de deux familles qui autorisait les notifications depuis la famille A (ou les
// réautorisait dans les réglages du téléphone) ne sonnait pas pour la tablette de B tant qu'il n'avait pas rouvert B.
// Pourquoi le dernier enablePush n'a pas abouti (13/12, téléphone de la maman de Tanguy : « Recevoir les appels »
// touché, rien ne se passait). La page doit toujours montrer quelque chose :
//   'refuse'       : non autorisées (bloquées dans le navigateur ou le téléphone) ; on montre où les rouvrir
//   'sans-reponse' : le téléphone n'a rien répondu (fenêtre fermée sans choisir, ou jamais affichée : Chrome cache sa
//                    question après plusieurs « Non », ou la remplace par une petite cloche barrée)
//   'non-supporte' : ce navigateur ne sait pas recevoir de notifications
//   'jeton'        : autorisées, mais l'inscription du téléphone n'a pas pu se faire (réseau, service de Google)
let raisonEchec = null;
export const raisonEchecPush = () => raisonEchec;
const echec = (raison) => { raisonEchec = raison; return false; };

// Demande d'autorisation du navigateur. Anciens navigateurs (Safari d'avant 2020, certaines versions de Samsung
// Internet) : la réponse arrive par une fonction de rappel, pas par une promesse. Avant, la promesse vide valait
// « pas de réponse » tout de suite, alors que la fenêtre du téléphone était encore à l'écran.
function demanderAutorisation() {
  return new Promise((fini) => {
    try {
      const p = Notification.requestPermission((r) => fini(r));
      if (p && typeof p.then === 'function') p.then(fini, () => fini('default'));
    } catch (e) { fini('default'); }
  });
}

export async function enablePush(fids, uid, onGranted) {
  raisonEchec = null;
  const liste = [...new Set((Array.isArray(fids) ? fids : [fids]).filter(Boolean))];
  if (!liste.length || !uid) return echec('jeton');
  if (inIosApp()) return enableIosPush(liste, uid, onGranted);
  if (nativeToken()) {
    if (nativeNotificationsOff()) { await enableNativePush(liste, uid); return echec('refuse'); }
    onGranted?.();
    return (await enableNativePush(liste, uid)) || echec('jeton');
  }
  // La demande part AVANT toute attente (2e passe, 10/12) : Safari (iPhone, Papote sur l'écran d'accueil) n'affiche
  // la fenêtre que pendant le toucher lui-même ; après la vérification de Firebase (isSupported ouvre une base du
  // téléphone, plusieurs dizaines de millisecondes), le toucher pouvait être « oublié » et la fenêtre ne jamais venir.
  const demande = ('Notification' in window && Notification.permission === 'default') ? demanderAutorisation() : null;
  if (!await pushSupported()) return echec('non-supporte');
  if (demande) {
    const r = await demande;
    if (r !== 'granted' && Notification.permission !== 'granted') return echec(r === 'denied' || Notification.permission === 'denied' ? 'refuse' : 'sans-reponse');
  }
  if (Notification.permission === 'denied') return echec('refuse');
  if (Notification.permission !== 'granted') return echec('sans-reponse');
  onGranted?.();
  try {
    const registration = await navigator.serviceWorker.register('sw.js');
    const token = await getToken(getMessaging(getApp()), { serviceWorkerRegistration: registration });
    if (!token) return echec('jeton');
    retenirJetonWeb(token);
    const faits = await Promise.all(liste.map((fid) => setDoc(doc(db, 'families', fid, 'members', uid, 'private', 'push'), {
      tokens: arrayUnion(token),
      majLe: serverTimestamp(),
    }, { merge: true }).then(() => true, (e) => { console.warn('Notifications : jeton non rangé', fid, e); return false; })));
    return faits.some(Boolean) || echec('jeton');
  } catch (e) {
    console.warn('Notifications : jeton impossible', e);
    return echec('jeton');
  }
}

// App iPhone : la fenêtre d'iOS (une seule fois dans la vie de l'appli), puis le jeton que l'appli donne quelques
// secondes après. Notifications coupées dans les Réglages : rien à demander, la page montre où les rouvrir.
async function enableIosPush(fids, uid, onGranted) {
  if (etatIos().notifs === 'refusees') return echec('refuse');
  if (etatIos().notifs !== 'autorisees') {
    demanderIos('notifications');
    // La fenêtre d'iOS attend la réponse de la personne : 2 minutes au plus.
    await attendreIos(() => etatIos().notifs !== 'a-demander', 120000);
    if (etatIos().notifs !== 'autorisees') return echec(etatIos().notifs === 'refusees' ? 'refuse' : 'sans-reponse');
  }
  onGranted?.();
  if (!await attendreIos(() => !!jetonIos(), 20000)) return echec('jeton');
  const faits = await Promise.all(fids.map((fid) => setDoc(doc(db, 'families', fid, 'members', uid, 'private', 'push'), {
    ios: arrayUnion(jetonIos()),
    majLe: serverTimestamp(),
  }, { merge: true }).then(() => true, (e) => { console.warn('Notifications : jeton de l\'app iPhone impossible à ranger', e); return false; })));
  return faits.some(Boolean) || echec('jeton');
}

// Jeton de l'app Android rangé avec le compte (dans chacune de ses familles) ; le jeton du navigateur de ce même
// téléphone est retiré, sinon il sonnerait deux fois.
async function enableNativePush(fids, uid) {
  const refs = fids.map((fid) => doc(db, 'families', fid, 'members', uid, 'private', 'push'));
  if (nativeNotificationsOff()) {
    // L'app ne peut pas sonner : sans jeton natif, le serveur se rabat sur les navigateurs du
    // proche, et sinon sur l'e-mail « aucun téléphone n'a sonné ».
    await Promise.all(refs.map((ref) => setDoc(ref, { natifs: arrayRemove(nativeToken()), majLe: serverTimestamp() }, { merge: true }).catch(() => { /* rien */ })));
    return false;
  }
  // Un seul jeton par compte : celui de l'app installée aujourd'hui (une réinstallation en change ; un nouveau
  // téléphone Android remplace l'ancien, qui ne sonne plus).
  // natifsV : rangé par une page qui contrôle d'où vient le jeton (voir functions/push.js).
  const faits = await Promise.all(refs.map((ref) => setDoc(ref, { natifs: [nativeToken()], natifsV: 2, majLe: serverTimestamp() }, { merge: true })
    .then(() => true, (e) => { console.warn('Notifications : jeton de l\'app impossible à ranger', e); return false; })));
  if (!faits.some(Boolean)) return false;
  try {
    if ('Notification' in window && Notification.permission === 'granted' && await isSupported()) {
      const registration = await navigator.serviceWorker.getRegistration();
      const web = registration && await getToken(getMessaging(getApp()), { serviceWorkerRegistration: registration });
      if (web) await Promise.all(refs.map((ref) => setDoc(ref, { tokens: arrayRemove(web) }, { merge: true }).catch(() => { /* rien */ })));
    }
  } catch (e) { /* pas de jeton navigateur sur ce téléphone */ }
  return true;
}

// Déconnexion : ce téléphone ne doit plus sonner pour ce compte (bug 2026-11 : après un changement de compte,
// le téléphone sonnait pour les deux). Les jetons de ce téléphone (app Android et navigateur) sont retirés de
// la fiche de chaque famille du compte. Jamais plus de `delaiMs` : hors ligne, la déconnexion se fait quand
// même, et le serveur retire le jeton de l'ancien compte dès qu'un autre compte l'inscrit
// (functions/jeton-unique.js). Ne lève jamais d'erreur.
export async function forgetThisPhone(fids, uid, delaiMs = 3000) {
  if (!uid || !fids?.length) return;
  const retirer = (champ, jeton) => Promise.all(fids.map((fid) => updateDoc(
    doc(db, 'families', fid, 'members', uid, 'private', 'push'), { [champ]: arrayRemove(jeton) },
  ).catch(() => { /* pas de fiche, pas le droit : rien à retirer */ })));
  const natif = nativeToken();
  const ios = jetonIos();
  const travail = Promise.all([
    natif ? retirer('natifs', natif) : null,
    ios ? retirer('ios', ios) : null,
    (async () => {
      // Jeton du navigateur seulement si l'autorisation est déjà donnée et le service worker inscrit :
      // getToken relit alors le jeton de ce navigateur sans rien demander à la personne.
      if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
      if (!await isSupported()) return;
      const registration = await navigator.serviceWorker.getRegistration();
      const web = registration && await getToken(getMessaging(getApp()), { serviceWorkerRegistration: registration });
      if (web) await retirer('tokens', web);
    })().catch(() => { /* pas de jeton navigateur */ }),
  ]);
  let minuterie;
  await Promise.race([travail, new Promise((fin) => { minuterie = setTimeout(fin, delaiMs); })]);
  clearTimeout(minuterie);
}

// La sonnerie d'un appel a été prise en compte dans l'app : la notification n'a plus lieu d'être.
export async function closeCallNotification(cid) {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const list = registration ? await registration.getNotifications({ tag: `appel-${cid}` }) : [];
    list.forEach((n) => n.close());
  } catch (e) { /* rien à fermer */ }
}
