// famille.js, chapitre 16 : Réglages
import { db, doc, getDoc, setDoc, serverTimestamp, leaveFamily, formatCode } from '../firebase.js';
import { fenetreEtapes, askConfirm, notice, deOuD } from '../ui.js';
import { messageNotifications } from '../autorisations.js';
import { pushSupported, pushAllowed, pushRefused, nativeNotificationsOff } from '../push.js';
import { $, APP_URL } from './00-debut.js';
import { toast } from './01-invitations-de-l-accueil-une.js';
import {
  ouvrirReglagePause, isIos, stopSession, enterApp, lierRenderPhoneCard, lierRenderRappelsPhotos, lierRenderSettings,
} from './liens.js';
import { session } from './etat.js';

lierRenderPhoneCard(renderPhoneCard);
lierRenderRappelsPhotos(renderRappelsPhotos);
lierRenderSettings(renderSettings);

// ---------- Réglages ----------

function inviteLink() {
  return `${APP_URL}/?code=${formatCode(session.family.code)}&pour=${encodeURIComponent(session.family.name)}`;
}

let qrLoading = null;
function loadQr() {
  qrLoading = qrLoading || new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'vendor/qrcode.js';
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return qrLoading;
}

// Réglages > Ce téléphone : deux interrupteurs, notifications et (app Android) arrière-plan.
// Le site ne peut pas couper ces réglages d'Android : un interrupteur allumé le reste.
async function renderPhoneCard() {
  if (!session) return;
  const nom = session.family.name;
  const push = $('phone-push');
  push.checked = pushAllowed();
  push.disabled = false;
  if (nativeNotificationsOff()) {
    $('phone-push-text').textContent = `Sur l'accueil, touchez « Recevoir les appels de ${nom} ».`;
    push.disabled = true;
  } else if (pushAllowed()) {
    $('phone-push-text').textContent = isIos()
      ? `Une notification vous prévient quand ${nom} appelle. Gardez le son du téléphone allumé.`
      : `Votre téléphone sonne quand ${nom} appelle.`;
  }
  else if (pushRefused()) {
    // Non autorisées : la ligne reste touchable, elle ouvre la marche à suivre pour ce téléphone et ce navigateur.
    $('phone-push-text').textContent = 'Non autorisées sur ce téléphone. Touchez ici pour voir comment les autoriser.';
  } else if (!await pushSupported()) {
    $('phone-push-text').textContent = isIos()
      ? `Pour que votre iPhone sonne quand ${nom} appelle, installez Papote sur l'écran d'accueil.`
      : `Pour que votre téléphone sonne quand ${nom} appelle, ouvrez Papote dans Chrome.`;
    push.disabled = true;
  } else $('phone-push-text').textContent = `Pour que votre téléphone sonne quand ${nom} appelle.`;
  // L'app Android dit (?pause=1 ou 0) si Android peut encore la mettre en pause.
  let pause = null;
  try { pause = sessionStorage.getItem('papote.pause'); } catch (e) { /* rien */ }
  // Seulement dans l'app Android elle-même : Chrome partage le jeton natif avec elle, et le lien
  // papote:// y ouvrirait le Play Store.
  let ouvertParApp = false;
  try { ouvertParApp = sessionStorage.getItem('papote.app') === '1'; } catch (e) { /* rien */ }
  $('phone-pause').hidden = !ouvertParApp;
  $('phone-pause-toggle').checked = pause === '0';
  $('phone-pause-text').textContent = pause === '0'
    ? `Votre téléphone sonne à chaque appel de ${nom}.`
    : `Pour que votre téléphone sonne à chaque appel de ${nom}.`;
}
// Chaque toucher sur ces lignes a un effet visible (Tanguy 17/11 : allumées, elles semblaient ne rien faire) :
// la demande d'autorisation si elle est possible, sinon une phrase qui dit pourquoi et où le régler.
$('phone-push').closest('.toggle-row').addEventListener('click', (e) => {
  e.preventDefault();
  const push = $('phone-push');
  push.checked = pushAllowed();
  if (!pushAllowed() && pushRefused() && !nativeNotificationsOff()) fenetreEtapes(messageNotifications(session.family.name));
  else if (push.disabled) toast($('phone-push-text').textContent);
  else if (pushAllowed()) toast('Pour couper les notifications, passez par les réglages du téléphone.');
  else $('push-nudge').click();
});
$('phone-pause').addEventListener('click', (e) => {
  e.preventDefault();
  let pause = null;
  try { pause = sessionStorage.getItem('papote.pause'); } catch (err) { /* rien */ }
  $('phone-pause-toggle').checked = pause === '0';
  if (pause === '0') toast("C'est déjà réglé : votre téléphone sonne à chaque appel.");
  else ouvrirReglagePause('reglages');
});

// « Petits rappels » (Tanguy, 20/11) : « Une photo pour Mamie ? » quand je n'ai rien envoyé depuis 7 jours (serveur,
// relances-photos.js). Allumé au départ ; coupé, c'est noté dans ma fiche privée de cette famille (private/push,
// lisible de moi seul), là où le serveur lit déjà mes jetons de notification.
const prefsPush = () => doc(db, 'families', session.fid, 'members', session.uid, 'private', 'push');
async function renderRappelsPhotos() {
  const row = $('rappels-photos-row');
  row.hidden = !session || session.member?.role !== 'famille';
  if (row.hidden) return;
  let actif = true;
  try { actif = (await getDoc(prefsPush())).data()?.rappelsPhotos !== false; } catch (e) { /* hors ligne : allumé par défaut */ }
  $('rappels-photos').checked = actif;
  $('rappels-photos-text').textContent = actif
    ? 'Une idée de photo après une semaine sans envoi'
    : 'Coupés';
}
$('rappels-photos').addEventListener('change', async () => {
  const actif = $('rappels-photos').checked;
  try {
    await setDoc(prefsPush(), { rappelsPhotos: actif, majLe: serverTimestamp() }, { merge: true });
    toast(actif ? 'Petits rappels activés' : 'Petits rappels coupés');
  } catch (e) {
    $('rappels-photos').checked = !actif;
    notice("Le réglage n'a pas pu être enregistré. Vérifiez la connexion et réessayez.");
  }
  renderRappelsPhotos();
});

async function renderSettings() {
  renderPhoneCard();
  renderRappelsPhotos();
  $('settings-code').textContent = formatCode(session.family.code);
  // QR code du lien d'invitation : l'appareil photo du téléphone ouvre l'app avec le code déjà rempli.
  try {
    await loadQr();
    const qr = window.qrcode(0, 'M');
    qr.addData(inviteLink());
    qr.make();
    $('invite-qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch (err) {
    console.error(err);
  }
}

$('btn-share').addEventListener('click', async () => {
  const text = `Rejoins la famille sur Papote pour envoyer des photos à ${session.family.name} ! Code famille : ${formatCode(session.family.code)}`;
  const url = inviteLink();
  let partage = !!navigator.share;
  if (partage) {
    // Fermé par la personne (AbortError) : rien à dire. Tout autre échec (page ouverte dans Messenger, Instagram… où
    // le partage existe mais ne s'ouvre pas) : avant, le toucher restait sans effet ; maintenant le lien est copié.
    try { await navigator.share({ title: 'Papote', text, url }); } catch (e) { if (e && e.name !== 'AbortError') partage = false; }
  }
  if (!partage) {
    // Presse-papiers refusé (navigateur ancien, permission) : le lien s'affiche, à copier à la main.
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      notice('Lien copié. Collez-le dans un SMS ou un e-mail.');
    } catch (e) {
      notice(`Envoyez ce lien par SMS ou par e-mail : ${url}`);
    }
  }
});

$('btn-leave').addEventListener('click', async () => {
  if (!await askConfirm(`Quitter la famille ${deOuD(session.family.name)}${session.family.name} ? Il faudra une nouvelle invitation pour revenir.`)) return;
  const { fid, uid } = session;
  stopSession();
  await leaveFamily(fid, uid);
  await enterApp();
});


export { inviteLink, renderPhoneCard, renderSettings };
