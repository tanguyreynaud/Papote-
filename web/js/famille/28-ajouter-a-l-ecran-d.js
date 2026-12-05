// famille.js, chapitre 28 : Ajouter à l'écran d'accueil
import { notice, etapesInstaller, partir } from '../ui.js';
import { inNativeApp } from '../push.js';
import { $ } from './00-debut.js';
import { badgesDus, badgeDu, toast } from './01-invitations-de-l-accueil-une.js';
import { lierIsIos, lierIsAndroid } from './liens.js';
import { session } from './etat.js';

// ---------- Ajouter à l'écran d'accueil ----------

let installPrompt = null;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); lierIsIos(isIos);

// Lancée depuis l'icône de l'écran d'accueil (Android, iPhone) ?
function launchedFromHomeScreen() {
  return ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia(`(display-mode: ${m})`).matches)
    || navigator.standalone === true
    || document.referrer.startsWith('android-app://');
}

// Les endroits qui proposent l'installation : l'encart du haut de l'accueil et la connexion.
const PROPOSITIONS_INSTALL = ['btn-install', 'login-install'];
function rememberInstalled() {
  for (const id of PROPOSITIONS_INSTALL) {
    const el = $(id);
    if (id === 'btn-install' ? !badgesDus.has(id) : el.hidden) continue;
    // Rien ne disparaît d'un coup : l'encart s'efface et sa place se referme avant d'être rangé.
    // L'encart de l'accueil est une carte de la file : c'est elle qui le range.
    const ranger = () => { if (id === 'btn-install') badgeDu(id, false); else el.hidden = true; };
    if (el.offsetHeight) {
      const depart = partir(el);
      depart.fini.then(() => { ranger(); depart.revenir(); });
    } else ranger();
  }
}

// Chrome Android propose l'installation : on garde l'invitation pour notre bouton.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener('appinstalled', rememberInstalled);

// « Installer Papote » ne s'affiche que si l'app n'est pas déjà sur l'écran d'accueil.
async function renderInstallCard() {
  if (launchedFromHomeScreen() || inNativeApp()) { badgeDu('btn-install', false); $('login-install').hidden = true; return; }
  // L'ancien souvenir « déjà installée » cachait le bouton même après une désinstallation.
  try { localStorage.removeItem('papote.installed'); } catch (e) { /* rien */ }
  // Sur iPhone, une appli web ne reçoit de notification qu'une fois sur l'écran d'accueil : c'est la raison qui compte.
  if (isIos()) $('install-raison').textContent = 'Pour que votre téléphone sonne';
  // Chrome Android sait dire si l'app est déjà installée, même ouverte dans le navigateur : on attend sa réponse
  // (une seconde au plus) pour ne pas montrer l'encart puis le retirer.
  try {
    const apps = await Promise.race([navigator.getInstalledRelatedApps?.(), new Promise((r) => setTimeout(r, 1000))]);
    if (apps && apps.length) return;
  } catch (e) { /* non pris en charge */ }
  badgeDu('btn-install', true);
  $('login-install').hidden = false;
}

// App Android famille sur le Play Store : à remplir une fois validée. Tant que c'est vide,
// tout le monde (Android, iPhone, ordinateur) installe l'app web.
const PLAY_STORE_URL = '';
const isAndroid = () => /android/i.test(navigator.userAgent); lierIsAndroid(isAndroid);
// Le navigateur Android réellement utilisé, pour les marches à suivre qui en dépendent (fiche contact).
const navigateurAndroid = (ua = navigator.userAgent) => (/SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /EdgA/.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : 'Chrome');
// Page ouverte à l'intérieur d'une autre appli (lien d'invitation touché dans Messenger, Facebook, Instagram…) : ce
// n'est pas un vrai navigateur. Google refuse d'y connecter un compte (sa page d'erreur est en anglais), on ne peut
// pas y installer Papote, et rien n'y est gardé d'une fois sur l'autre.
const dansUneAutreAppli = (ua = navigator.userAgent) => /FBAN|FBAV|FB_IAB|Instagram|; wv\)|Line\/|LinkedInApp|Snapchat|musical_ly|BytedanceWebview|MicroMessenger/.test(ua);

async function installerApp() {
  if (PLAY_STORE_URL && isAndroid() && !inNativeApp()) {
    const code = session?.family?.code ? `&referrer=${encodeURIComponent(`code=${session.family.code}`)}` : '';
    location.href = PLAY_STORE_URL + code;
    return;
  }
  if (installPrompt) {
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = null;
    if (outcome === 'accepted') rememberInstalled();
    return;
  }
  // Pas d'invitation du navigateur (iPhone, Firefox, ou Chrome qui ne l'a pas proposée) : on montre le chemin.
  const [ou, etapes, autre, secours] = cheminInstaller(navigator.userAgent, isIos());
  if (await etapesInstaller(ou, etapes, secours ? 'secours' : !!autre) !== 'copier') return;
  try {
    await navigator.clipboard.writeText(location.origin);
    toast(`Lien copié. Collez-le dans ${autre}.`, 4000);
  } catch (e) {
    notice(`Tapez cette adresse dans ${autre} : ${location.host}`);
  }
}

// Où se trouve « Ajouter à l'écran d'accueil ». Huit navigateurs ont leurs étapes (Tanguy, 30/11 et 1/12) : Chrome,
// Samsung Internet, Firefox, Edge et Opera sur Android ; Safari, Chrome et Firefox sur iPhone. Tous les autres (Edge
// sur iPhone, dont le chemin n'a pas pu être confirmé, DuckDuckGo, page ouverte dans Facebook ou WhatsApp…) : un seul message, passer par Chrome ou Safari, avec « Copier le lien ».
function cheminInstaller(ua, iphone) {
  const e = (icone, titre, texte) => ({ icone, titre, texte });
  const autre = /FxiOS|EdgiOS|OPiOS|OPT\/|OPR\/|EdgA|Firefox|DuckDuckGo|MiuiBrowser|HuaweiBrowser|YaBrowser|UCBrowser|; wv\)|FBAN|FBAV|FB_IAB|Instagram|GSA\//.test(ua);
  const repli = (nav, intro, detail) => [intro, [
    e('i-expand', `Copiez le lien, puis ouvrez ${nav}`, detail),
    e('i-haut', 'Collez le lien dans la barre d\'adresse', 'Puis touchez « Installer l\'appli » : Papote vous guide.'),
  ], nav];
  if (iphone) {
    const fin = e('i-check', 'Touchez « Ajouter »', 'Papote arrive avec vos autres applis.');
    // Page ouverte depuis Gmail ou une autre appli : elle se présente comme Safari, mais « Sur l'écran d'accueil » n'y
    // est pas proposé. La boussole, en bas à droite, l'ouvre dans le vrai Safari.
    const ecran = e('i-home', 'Choisissez « Sur l\'écran d\'accueil »', 'Plus bas dans la liste. Absent ? Touchez d\'abord la boussole, en bas à droite.');
    // Chrome et Firefox : même feuille de partage que Safari, mais « Sur l'écran d'accueil » n'y est pas toujours
    // (iPhone d'avant iOS 16.4, version du navigateur) : secours par Safari, avec le lien copié.
    const ailleurs = e('i-home', 'Choisissez « Sur l\'écran d\'accueil »', 'Plus bas dans la liste, faites-la défiler.');
    if (/CriOS/.test(ua)) return ['Sur iPhone, dans Chrome :', [e('i-haut', 'Touchez le bouton Partager de Chrome', 'Le carré avec une flèche, au bout de la barre d\'adresse.'), ailleurs, fin], 'Safari', true];
    // Aide de Mozilla (« Add a website shortcut to your home screen on iOS ») : Partager est dans la barre d'adresse.
    if (/FxiOS/.test(ua)) return ['Sur iPhone, dans Firefox :', [e('i-haut', 'Touchez le bouton Partager de Firefox', 'Le carré avec une flèche, dans la barre d\'adresse.'), ailleurs, fin], 'Safari', true];
    if (autre || !/Safari\//.test(ua)) return repli('Safari', 'Le plus simple sur iPhone : passez par Safari.', 'Safari, c\'est la boussole bleue.');
    return ['Sur iPhone, dans Safari :', [e('i-haut', 'Touchez le bouton Partager de Safari', 'Le carré avec une flèche, en bas. Absent ? Touchez d\'abord « ⋯ ».'), ecran, fin]];
  }
  if (/SamsungBrowser/.test(ua)) {
    return ['Dans Samsung Internet :', [e('i-settings', 'Touchez le menu ☰ de Samsung Internet', 'Les trois traits, en bas à droite.'),
      e('i-home', 'Choisissez « Ajouter à », puis « Écran d\'accueil »', 'Le mot peut être « Ajouter la page à ».'),
      e('i-check', 'Touchez « Ajouter »', 'Papote arrive avec vos autres applis.')]];
  }
  const ajouter = e('i-check', 'Touchez « Ajouter »', 'Papote arrive avec vos autres applis.');
  if (/Firefox/.test(ua)) return ['Dans Firefox :', [e('i-settings', 'Touchez le menu ⋮ de Firefox', 'Les trois points, à droite de l\'adresse.'), e('i-home', 'Choisissez « Ajouter à l\'écran d\'accueil »', 'Le mot peut être « Ajouter l\'appli à l\'écran d\'accueil ».'), ajouter]];
  if (/EdgA/.test(ua)) return ['Dans Edge :', [e('i-settings', 'Touchez le menu d\'Edge', 'En bas à droite : trois traits ou trois points, selon la version.'), e('i-home', 'Choisissez « Ajouter au téléphone »', 'Le mot peut être « Ajouter à l\'écran d\'accueil ».'), ajouter]];
  if (/OPR\//.test(ua)) return ['Dans Opera :', [e('i-settings', 'Touchez le menu ⋮ d\'Opera', 'Les trois points, à côté de l\'adresse.'), e('i-home', 'Choisissez « Ajouter à », puis « Écran d\'accueil »', 'Faites défiler le menu s\'il le faut.'), ajouter]];
  if (autre || !/Chrome\//.test(ua)) return repli('Chrome', 'Le plus simple : passez par Chrome.', 'Pas de Chrome ? Cherchez « Ajouter à l\'écran d\'accueil » dans le menu de ce navigateur.');
  return ['Dans Chrome :', [e('i-settings', 'Touchez le menu ⋮ de Chrome', 'Les trois points, en haut à droite.'),
    e('i-home', 'Choisissez « Ajouter à l\'écran d\'accueil »', 'Le mot peut être « Installer l\'application ».'),
    e('i-check', 'Touchez « Installer »', 'Papote arrive avec vos autres applis.')]];
}
for (const id of ['btn-install', 'login-install']) $(id).addEventListener('click', installerApp);
// Dès l'ouverture : la connexion et la fin de l'installation le proposent aussi (Tanguy, 27/10).
renderInstallCard();


export { isIos, launchedFromHomeScreen, renderInstallCard, isAndroid, navigateurAndroid, dansUneAutreAppli };
