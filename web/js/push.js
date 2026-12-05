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

export function pushRefused() {
  if (inIosApp()) return etatIos().notifs === 'refusees';
  if (nativeToken()) return nativeNotificationsOff();
  return 'Notification' in window && Notification.permission === 'denied';
}

// À appeler après un appui (le navigateur exige un geste pour demander l'autorisation),
// ou au lancement quand l'autorisation est déjà donnée. Renvoie vrai si le téléphone sonnera.
// onGranted : appelé dès que l'autorisation est donnée, avant l'enregistrement du jeton (plus lent).
export async function enablePush(fid, uid, onGranted) {
  if (!fid || !uid) return false;
  if (inIosApp()) return enableIosPush(fid, uid, onGranted);
  if (nativeToken()) { onGranted?.(); return enableNativePush(fid, uid); }
  if (!await pushSupported()) return false;
  if (Notification.permission === 'default') {
    if (await Notification.requestPermission() !== 'granted') return false;
  }
  if (Notification.permission !== 'granted') return false;
  onGranted?.();
  try {
    const registration = await navigator.serviceWorker.register('sw.js');
    const token = await getToken(getMessaging(getApp()), { serviceWorkerRegistration: registration });
    if (!token) return false;
    await setDoc(doc(db, 'families', fid, 'members', uid, 'private', 'push'), {
      tokens: arrayUnion(token),
      majLe: serverTimestamp(),
    }, { merge: true });
    return true;
  } catch (e) {
    console.warn('Notifications : jeton impossible', e);
    return false;
  }
}

// App iPhone : la fenêtre d'iOS (une seule fois dans la vie de l'appli), puis le jeton que l'appli donne quelques
// secondes après. Notifications coupées dans les Réglages : rien à demander, la page montre où les rouvrir.
async function enableIosPush(fid, uid, onGranted) {
  if (etatIos().notifs === 'refusees') return false;
  if (etatIos().notifs !== 'autorisees') {
    demanderIos('notifications');
    // La fenêtre d'iOS attend la réponse de la personne : 2 minutes au plus.
    await attendreIos(() => etatIos().notifs !== 'a-demander', 120000);
    if (etatIos().notifs !== 'autorisees') return false;
  }
  onGranted?.();
  if (!await attendreIos(() => !!jetonIos(), 20000)) return false;
  try {
    await setDoc(doc(db, 'families', fid, 'members', uid, 'private', 'push'), {
      ios: arrayUnion(jetonIos()),
      majLe: serverTimestamp(),
    }, { merge: true });
    return true;
  } catch (e) {
    console.warn('Notifications : jeton de l\'app iPhone impossible à ranger', e);
    return false;
  }
}

// Jeton de l'app Android rangé avec le compte ; le jeton du navigateur de ce même téléphone est
// retiré, sinon il sonnerait deux fois.
async function enableNativePush(fid, uid) {
  const ref = doc(db, 'families', fid, 'members', uid, 'private', 'push');
  if (nativeNotificationsOff()) {
    // L'app ne peut pas sonner : sans jeton natif, le serveur se rabat sur les navigateurs du
    // proche, et sinon sur l'e-mail « aucun téléphone n'a sonné ».
    try { await setDoc(ref, { natifs: arrayRemove(nativeToken()), majLe: serverTimestamp() }, { merge: true }); } catch (e) { /* rien */ }
    return false;
  }
  try {
    // Un seul jeton par compte : celui de l'app installée aujourd'hui (une réinstallation en change).
    // natifsV : rangé par une page qui contrôle d'où vient le jeton (voir functions/push.js).
    await setDoc(ref, { natifs: [nativeToken()], natifsV: 2, majLe: serverTimestamp() }, { merge: true });
  } catch (e) {
    console.warn('Notifications : jeton de l\'app impossible à ranger', e);
    return false;
  }
  try {
    if ('Notification' in window && Notification.permission === 'granted' && await isSupported()) {
      const registration = await navigator.serviceWorker.getRegistration();
      const web = registration && await getToken(getMessaging(getApp()), { serviceWorkerRegistration: registration });
      if (web) await setDoc(ref, { tokens: arrayRemove(web) }, { merge: true });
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
