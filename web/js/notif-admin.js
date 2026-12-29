// Notifications de l'admin sur ce téléphone (25/12) : quand un e-mail d'alerte part vers contact@ (nouvelle commande,
// tablette muette, remarque, SEPA refusé…), le téléphone le dit aussi (functions/push-admin.js, web/admin-sw.js).
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getMessaging, getToken, deleteToken, isSupported } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js';

const CLE = 'papote.admin.notif';
const ORIGINES_FAMILLE = ['app.mapapote.fr'];
const PLUS_TARD = 'papote.admin.notifPlusTard';

const lu = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ecrit = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* rien */ } };

// 'indispo' (navigateur sans notifications), 'refuse' (bloquées dans le téléphone), 'actif', 'inactif'.
export async function etatNotif() {
  // Pas sur app.mapapote.fr : l'appli des familles y a son propre service worker et le SDK range un seul jeton par
  // appli Firebase et par site ; les deux se l'effaceraient (relecture admin-8, point 1). L'admin s'installe depuis
  // papote-famille.web.app (memoire papote-admin-telephone-23-12), un autre site, avec ses propres jetons.
  if (ORIGINES_FAMILLE.includes(location.hostname)) return 'indispo';
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !await isSupported().catch(() => false)) return 'indispo';
  if (Notification.permission === 'denied') return 'refuse';
  return Notification.permission === 'granted' && lu(CLE) ? 'actif' : 'inactif';
}

// Proposée à l'accueil tant qu'elle n'est ni active ni repoussée (« Plus tard » : 14 jours).
export async function aProposer() {
  const plusTard = Number(lu(PLUS_TARD)) || 0;
  return (await etatNotif()) === 'inactif' && Date.now() - plusTard > 14 * 864e5;
}
export const repousser = () => ecrit(PLUS_TARD, String(Date.now()));

// Inscription du service worker, faite une seule fois et dès que la carte « Être prévenu » s'affiche (27/12, Tanguy :
// « c'était bizarrement long ») : au toucher, il ne reste que la permission, le jeton et l'enregistrement.
let inscrite = null;
const inscription = () => (inscrite ||= inscrire().catch((e) => { inscrite = null; throw e; }));
export function preparerNotif() { inscription().catch(() => {}); }

async function inscrire() {
  const r = await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' });
  if (!r) throw new Error('Ce navigateur ne permet pas les notifications de l\'admin.');
  if (!r.active) {
    await new Promise((ok) => {
      const sw = r.installing || r.waiting;
      if (!sw) { ok(); return; }
      sw.addEventListener('statechange', () => { if (sw.state === 'activated') ok(); });
      setTimeout(ok, 5000);
    });
  }
  return r;
}

// appeler : la fonction serveur de l'admin (gestion.js). Rend true si ce téléphone est inscrit.
export async function activerNotif(appeler) {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const registration = await inscription();
  const jeton = await getToken(getMessaging(getApp('admin')), { serviceWorkerRegistration: registration });
  if (!jeton) return false;
  await appeler('gestionNotifAdmin', { action: 'ajouter', jeton });
  ecrit(CLE, jeton);
  return true;
}

// À chaque ouverture de l'admin : le jeton peut changer ou expirer (relecture admin-8, point 9). Relu en silence ;
// s'il a changé, le nouveau remplace l'ancien côté serveur.
export async function rafraichirNotif(appeler) {
  if ((await etatNotif()) !== 'actif') return;
  const jeton = await getToken(getMessaging(getApp('admin')), { serviceWorkerRegistration: await inscription() });
  if (!jeton || jeton === lu(CLE)) return;
  await appeler('gestionNotifAdmin', { action: 'ajouter', jeton });
  await appeler('gestionNotifAdmin', { action: 'retirer', jeton: lu(CLE) }).catch(() => {});
  ecrit(CLE, jeton);
}

export async function couperNotif(appeler) {
  const jeton = lu(CLE);
  if (jeton) await appeler('gestionNotifAdmin', { action: 'retirer', jeton });
  await deleteToken(getMessaging(getApp('admin'))).catch(() => {});
  ecrit(CLE, null);
}

// Une notification touchée alors que l'admin est déjà ouverte : aller à l'écran qu'elle dit.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'admin-aller' && typeof e.data.url === 'string') {
      const u = new URL(e.data.url, location.origin);
      if (u.origin === location.origin && u.pathname === '/admin.html') location.hash = u.hash;
    }
  });
}
