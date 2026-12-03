// Le navigateur réellement utilisé par la personne qui écrit au chat (Tanguy, 03/12 : toute marche à suivre qui
// dépend du navigateur doit suivre le VRAI navigateur, sans qu'on ait à le demander). Avant, le guide du chat disait
// « iPhone : dans Safari », « Android : dans Chrome » à tout le monde : quelqu'un sur Samsung Internet ou sur Chrome
// d'iPhone cherchait un menu qui n'existe pas chez lui.
// Le navigateur est lu dans l'en-tête User-Agent de la demande (rien n'est demandé à la personne, rien n'est gardé).
// Les étapes sont les mêmes, mot pour mot, que celles de l'appli (web/js/famille.js cheminInstaller,
// web/js/autorisations.js etapes et messageNotifications) : à garder d'accord avec elles.

/**
 * { systeme: 'iPhone' | 'iPad' | 'Android' | 'ordinateur', nav, iosAncien, version }.
 * nav : 'Safari', 'Chrome', 'Firefox', 'Edge', 'Opera', 'Samsung Internet', ou 'autre' (DuckDuckGo, page ouverte dans
 * Facebook, Messenger, Instagram, l'appli Google… : on ne connaît pas leurs menus).
 */
function appareilDe(ua) {
  ua = String(ua || '').slice(0, 400);
  if (!ua) return null;
  const ios = /iPhone|iPad|iPod/.test(ua);
  const android = /Android/.test(ua);
  const inconnu = /DuckDuckGo|MiuiBrowser|HuaweiBrowser|YaBrowser|UCBrowser|; wv\)|FBAN|FBAV|FB_IAB|Instagram|WhatsApp|GSA\//.test(ua);
  let nav = 'autre';
  if (inconnu) nav = 'autre';
  else if (ios) nav = /CriOS/.test(ua) ? 'Chrome' : /FxiOS/.test(ua) ? 'Firefox' : /EdgiOS/.test(ua) ? 'Edge' : /OPiOS|OPT\//.test(ua) ? 'Opera' : /Safari\//.test(ua) ? 'Safari' : 'autre';
  else if (android) nav = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /EdgA/.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : 'autre';
  else nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'autre';
  const v = /OS (\d+)[_.]/.exec(ua);
  const version = ios && v ? Number(v[1]) : null;
  return {
    systeme: /iPad/.test(ua) ? 'iPad' : ios ? 'iPhone' : android ? 'Android' : 'ordinateur',
    nav, version, iosAncien: ios && !!version && version < 18,
  };
}

// Installer l'appli (l'ajouter à l'écran d'accueil).
function installer(a) {
  if (a.systeme === 'ordinateur') return null;
  if (a.systeme !== 'Android') {
    if (a.nav === 'Safari') return 'toucher le bouton Partager de Safari (le carré avec une flèche, en bas ; s\'il n\'y est pas, toucher d\'abord « ⋯ »), choisir « Sur l\'écran d\'accueil » (plus bas dans la liste), puis « Ajouter ».';
    if (a.nav === 'Chrome') return 'toucher le bouton Partager de Chrome (le carré avec une flèche, au bout de la barre d\'adresse), choisir « Sur l\'écran d\'accueil » (plus bas dans la liste), puis « Ajouter ». Si « Sur l\'écran d\'accueil » n\'y est pas : ouvrir app.mapapote.fr dans Safari.';
    if (a.nav === 'Firefox') return 'toucher le bouton Partager de Firefox (le carré avec une flèche, dans la barre d\'adresse), choisir « Sur l\'écran d\'accueil » (plus bas dans la liste), puis « Ajouter ». Si « Sur l\'écran d\'accueil » n\'y est pas : ouvrir app.mapapote.fr dans Safari.';
    return 'le plus simple sur iPhone est de passer par Safari (la boussole bleue) : y ouvrir app.mapapote.fr, puis toucher le bouton « Installer » dans Papote, qui montre les étapes.';
  }
  if (a.nav === 'Chrome') return 'toucher le menu ⋮ de Chrome (les trois points, en haut à droite), choisir « Ajouter à l\'écran d\'accueil » (le mot peut être « Installer l\'application »), puis « Installer ».';
  if (a.nav === 'Samsung Internet') return 'toucher le menu ☰ de Samsung Internet (les trois traits, en bas à droite), choisir « Ajouter à » puis « Écran d\'accueil » (le mot peut être « Ajouter la page à »), puis « Ajouter ».';
  if (a.nav === 'Firefox') return 'toucher le menu ⋮ de Firefox (les trois points, à droite de l\'adresse), choisir « Ajouter à l\'écran d\'accueil », puis « Ajouter ».';
  if (a.nav === 'Edge') return 'toucher le menu d\'Edge (en bas à droite : trois traits ou trois points selon la version), choisir « Ajouter au téléphone » (le mot peut être « Ajouter à l\'écran d\'accueil »), puis « Ajouter ».';
  if (a.nav === 'Opera') return 'toucher le menu ⋮ d\'Opera (les trois points, à côté de l\'adresse), choisir « Ajouter à » puis « Écran d\'accueil », puis « Ajouter ».';
  return 'le plus simple est de passer par Chrome : y ouvrir app.mapapote.fr, puis toucher le bouton « Installer » dans Papote, qui montre les étapes.';
}

// Rouvrir la caméra et le micro quand ils ne sont pas autorisés. installee : appli ouverte depuis l'écran d'accueil.
function cameraMicro(a, installee) {
  if (a.systeme === 'iPhone' || a.systeme === 'iPad') {
    if (a.nav === 'Safari' && !installee) {
      return a.iosAncien
        ? 'toucher « aA » devant l\'adresse du site, puis « Réglages du site web » ; mettre « Appareil photo » et « Micro » sur « Autoriser » ; revenir dans Papote et toucher « Réessayer ».'
        : 'toucher le petit symbole devant l\'adresse du site, puis « … », puis « Réglages de site web » ; mettre « Caméra » et « Micro » sur « Autoriser » ; revenir dans Papote et toucher « Réessayer ».';
    }
    const app = a.nav === 'Safari' || installee ? '« Safari »' : a.nav === 'autre' ? 'l\'application où Papote est ouvert' : `« ${a.nav} »`;
    const ou = a.iosAncien ? `ouvrir les Réglages de l'iPhone, descendre jusqu'à ${app}` : `ouvrir les Réglages de l'iPhone, toucher « Apps », puis ${app}`;
    return `${ou} ; autoriser « Appareil photo » et « Micro » ; revenir dans Papote et toucher « Réessayer ».`;
  }
  if (a.systeme === 'Android') {
    if (installee) return 'rester appuyé sur l\'icône Papote de l\'écran d\'accueil, toucher « Infos sur l\'appli », puis « Autorisations » ; autoriser la caméra et le micro ; revenir dans Papote et toucher « Réessayer ».';
    if (a.nav === 'autre') return 'ouvrir les Paramètres du téléphone, « Applications », puis l\'application où Papote est ouvert ; « Autorisations » ; autoriser la caméra et le micro ; revenir dans Papote et toucher « Réessayer ».';
    const symbole = a.nav === 'Chrome' ? 'deux petits curseurs' : a.nav === 'Samsung Internet' ? 'un cadenas' : 'un cadenas ou un bouclier';
    const suite = a.nav === 'Firefox' ? ' ; toucher « Bloqué » à côté de Caméra et de Micro pour autoriser'
      : a.nav === 'Samsung Internet' ? ' ; activer les interrupteurs Caméra et Micro, puis « OK »'
        : a.nav === 'Opera' ? ', puis « Paramètres du site » ; mettre Caméra et Micro sur « Autoriser »'
          : ', puis « Autorisations » ; activer les interrupteurs Caméra et Micro';
    return `toucher le petit symbole devant l'adresse du site (dans ${a.nav} : ${symbole})${suite} ; revenir dans Papote et toucher « Réessayer ».`;
  }
  return 'cliquer sur le petit symbole devant l\'adresse du site, en haut du navigateur (un cadenas ou deux petits curseurs) ; mettre Caméra et Micro sur « Autoriser » ; revenir dans Papote et cliquer sur « Réessayer ».';
}

// Rouvrir les notifications quand elles ne sont pas autorisées.
function notifications(a, installee) {
  if (a.systeme === 'iPhone' || a.systeme === 'iPad') {
    return 'sur iPhone, seule l\'appli ajoutée à l\'écran d\'accueil reçoit des notifications. Une fois installée : Réglages de l\'iPhone, « Notifications », « Papote », activer « Autoriser les notifications », puis fermer et rouvrir l\'appli.';
  }
  if (a.systeme === 'Android') {
    if (installee) return 'rester appuyé sur l\'icône Papote de l\'écran d\'accueil, toucher « Infos sur l\'appli », puis « Notifications » ; activer l\'interrupteur ; fermer puis rouvrir l\'appli.';
    if (a.nav === 'autre') return 'ouvrir les Paramètres du téléphone, « Applications », puis l\'application où Papote est ouvert ; « Notifications » ; activer l\'interrupteur ; fermer puis rouvrir Papote.';
    const symbole = a.nav === 'Chrome' ? 'deux petits curseurs' : a.nav === 'Samsung Internet' ? 'un cadenas' : 'un cadenas ou un bouclier';
    const suite = a.nav === 'Firefox' ? ' ; toucher « Bloqué » à côté de Notifications pour autoriser'
      : a.nav === 'Samsung Internet' ? ' ; activer l\'interrupteur Notifications, puis « OK »'
        : a.nav === 'Opera' ? ', puis « Paramètres du site » ; mettre Notifications sur « Autoriser »'
          : ', puis « Autorisations » ; activer l\'interrupteur Notifications';
    return `toucher le petit symbole devant l'adresse du site (dans ${a.nav} : ${symbole})${suite} ; fermer puis rouvrir Papote.`;
  }
  return 'cliquer sur le petit symbole devant l\'adresse du site, en haut du navigateur (un cadenas ou deux petits curseurs) ; mettre Notifications sur « Autoriser » ; recharger la page.';
}

/**
 * Le paragraphe ajouté aux consignes du chat : l'appareil d'où la personne écrit, et les étapes de CE navigateur.
 * ua : en-tête User-Agent ; installee : appli ouverte depuis l'écran d'accueil (dit par la bulle du chat).
 * Sans User-Agent lisible : '' (le guide général s'applique).
 */
function texteAppareil(ua, installee = false) {
  const a = appareilDe(ua);
  if (!a) return '';
  const tel = a.systeme !== 'ordinateur';
  const nom = a.nav === 'autre' ? (tel ? 'un navigateur peu courant, ou une page ouverte dans une autre appli (Messenger, Facebook, Instagram…)' : 'un navigateur peu courant') : a.nav;
  const quoi = `${a.systeme}${a.version ? ` (iOS ${a.version})` : ''}, ${a.nav === 'autre' ? nom : `navigateur ${nom}`}${tel ? (installee ? ', appli Papote ouverte depuis l\'écran d\'accueil (déjà installée)' : ', appli Papote pas ouverte depuis l\'écran d\'accueil') : ''}`;
  const lignes = [
    '# Appareil de la personne',
    `La personne t'écrit depuis : ${quoi}. C'est lu automatiquement : ne lui demande pas son navigateur, et ne lui dis pas comment tu le sais.`,
    'Quand une marche à suivre dépend du navigateur, donne UNIQUEMENT celle ci-dessous, avec ces mots, sans citer un autre navigateur :',
  ];
  const i = installee ? null : installer(a);
  if (installee) lignes.push('- Installer l\'appli : c\'est déjà fait sur cet appareil.');
  else if (i) lignes.push(`- Installer l'appli (l'ajouter à l'écran d'accueil) : ${i}`);
  else lignes.push('- Installer l\'appli : sur un ordinateur, Papote s\'ouvre dans le navigateur, il n\'y a rien à installer. Sur son téléphone : ouvrir app.mapapote.fr, puis toucher le bouton « Installer » dans Papote, qui montre les étapes du navigateur du téléphone.');
  lignes.push(`- Caméra ou micro non autorisés : ${cameraMicro(a, installee)}`);
  lignes.push(`- Notifications non autorisées : ${notifications(a, installee)}`);
  if (tel && a.nav === 'autre') lignes.push('- Page ouverte dans une autre appli (Messenger, Facebook, Instagram…) : la connexion avec Google n\'y marche pas. Ouvrir app.mapapote.fr dans le vrai navigateur du téléphone (souvent : menu « ⋯ » ou « ⋮ », puis « Ouvrir dans le navigateur »), ou se connecter par lien reçu par e-mail.');
  lignes.push('Ces étapes ne valent que pour l\'appareil d\'où elle écrit. Si elle parle du téléphone de quelqu\'un d\'autre (un proche à aider), ne devine pas : dis que dans Papote, le bouton « Installer » et les fenêtres d\'autorisation montrent les étapes du navigateur utilisé sur ce téléphone-là.');
  lignes.push('Ne dis jamais « refusé » pour la caméra, le micro ou les notifications : dis « non autorisé ».');
  return lignes.join('\n');
}

module.exports = { appareilDe, texteAppareil };
