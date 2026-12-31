// Caméra et micro : Papote les demande lui-même, au moment du toucher (Tanguy, 2/12).
// Avant, l'app attendait d'avoir lu la base avant de demander : sur iPhone, le toucher était « oublié » entre-temps,
// le téléphone répondait non sans rien afficher, et l'app disait « refusé » alors que rien n'avait été demandé.
//
// Trois états par appareil (caméra, micro), jamais « refusé » sans preuve :
//   'autorise'    : le téléphone a dit oui
//   'a-autoriser' : pas encore autorisé (jamais demandé, ou la fenêtre du téléphone a été fermée sur « Non »)
//   'bloque'      : bloqué dans les réglages (le navigateur le dit, ou une demande faite pendant un toucher a été
//                   rejetée aussitôt, sans que le téléphone affiche sa fenêtre)

// Une fenêtre du téléphone ne se referme pas en moins de 0,7 s : un rejet plus rapide n'a rien affiché.
const RAPIDE_MS = 700;

const refusDAutorisation = (err) => !!err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');

/** Cette erreur vient d'une autorisation manquante (et non d'une caméra absente ou occupée). */
export const autorisationManquante = (err) => refusDAutorisation(err) && !!err.media;

async function essai(contraintes) {
  const debut = performance.now();
  try {
    return { flux: await navigator.mediaDevices.getUserMedia(contraintes) };
  } catch (err) {
    return { err, rapide: performance.now() - debut < RAPIDE_MS };
  }
}

// Ce que le navigateur sait déjà : 'granted', 'denied', 'prompt', ou null s'il ne sait pas le dire
// (Safari et Chrome d'iPhone répondent souvent 'prompt' même après un refus : seul 'denied' est une preuve).
async function lire(nom) {
  try {
    return (await navigator.permissions.query({ name: nom })).state;
  } catch (e) {
    return null;
  }
}

/**
 * Demande la caméra et/ou le micro. contraintes : celles de getUserMedia ({ video, audio }).
 * pendantUnToucher : la demande part directement d'un toucher sur un bouton « Autoriser » ; un rejet immédiat veut
 * alors dire « bloqué dans les réglages ». Sinon, le doute profite à « pas encore autorisé ».
 * Renvoie le flux. Autorisation manquante : lève l'erreur du navigateur, avec err.media = { camera, micro }
 * (seulement les appareils demandés). Autre panne (caméra absente, occupée) : l'erreur telle quelle.
 */
export async function demanderMedia(contraintes, pendantUnToucher = false) {
  const veut = { camera: !!contraintes.video, micro: !!contraintes.audio };
  const premier = await essai(contraintes);
  if (premier.flux) return premier.flux;
  if (!refusDAutorisation(premier.err)) throw premier.err;

  const media = {};
  const noms = ['camera', 'micro'].filter((n) => veut[n]);
  // Appli Android Papote : c'est elle qui demande à Android, et elle sait si sa question peut encore s'afficher.
  const natif = etatAndroid();
  if (natif) {
    for (const n of noms) media[n] = natif(n);
    if (noms.some((n) => media[n] === 'bloque')) premier.err.telephone = true;
    premier.err.media = media;
    throw premier.err;
  }
  const su = { camera: veut.camera ? await lire('camera') : null, micro: veut.micro ? await lire('microphone') : null };
  const prouve = noms.some((n) => su[n] === 'denied');
  for (const n of noms) {
    if (su[n] === 'denied') media[n] = 'bloque';
    else if (prouve) media[n] = su[n] === 'granted' ? 'autorise' : 'a-autoriser';
    else media[n] = pendantUnToucher && premier.rapide ? 'bloque' : 'a-autoriser';
  }

  // Les deux demandés, rejet immédiat pendant un toucher, et le navigateur ne dit pas lequel bloque : on demande
  // chacun à part. Celui qui n'est pas bloqué est alors demandé pour de bon (fenêtre du téléphone).
  if (noms.length === 2 && !prouve && pendantUnToucher && premier.rapide) {
    for (const n of noms) {
      const seul = await essai(n === 'camera' ? { video: contraintes.video, audio: false } : { video: false, audio: contraintes.audio });
      if (seul.flux) {
        seul.flux.getTracks().forEach((t) => t.stop());
        media[n] = 'autorise';
      } else if (!refusDAutorisation(seul.err)) {
        throw seul.err;
      } else {
        media[n] = seul.rapide ? 'bloque' : 'a-autoriser';
      }
    }
    if (noms.every((n) => media[n] === 'autorise')) {
      const dernier = await essai(contraintes);
      if (dernier.flux) return dernier.flux;
      for (const n of noms) media[n] = 'bloque';
    }
  }
  // Le navigateur dit « autorisé » pour tout ce qui est demandé, et la demande est pourtant rejetée (maman de Tanguy,
  // 17/12, Samsung) : c'est le téléphone qui bloque la caméra ou le micro au navigateur, dans ses Paramètres. La
  // fenêtre Papote le dit tout de suite, avec le chemin des Paramètres du téléphone (messageMedia, telephone).
  if (noms.every((n) => su[n] === 'granted')) {
    for (const n of noms) if (media[n] !== 'autorise') media[n] = 'bloque';
    premier.err.telephone = true;
  }
  premier.err.media = media;
  throw premier.err;
}

// Appli Android Papote (telephone/, PapoteAndroid.autorisation) : 'autorise', 'a-autoriser' ou 'bloque' par appareil.
function etatAndroid() {
  const pont = window.PapoteAndroid;
  if (!pont || typeof pont.autorisation !== 'function') return null;
  return (n) => {
    let e = '';
    try { e = pont.autorisation(n); } catch (err) { /* rien */ }
    return e === 'autorise' ? 'autorise' : e === 'bloque' ? 'bloque' : 'a-autoriser';
  };
}

/**
 * Deuxième demande de suite restée sans autorisation, sans preuve d'un blocage (17/12) : le téléphone a montré sa
 * fenêtre, la personne a touché « Autoriser », et le téléphone refuse quand même, parce qu'il bloque la caméra ou le
 * micro au navigateur dans ses Paramètres. Avant, la fenêtre « Autoriser » revenait à l'identique, sans fin. Ce qui
 * n'est pas autorisé est maintenant dit bloqué par le téléphone : la fenêtre suivante montre où l'autoriser.
 */
export function bloqueParLeTelephone(err) {
  for (const n of Object.keys(err.media || {})) if (err.media[n] !== 'autorise') err.media[n] = 'bloque';
  err.telephone = true;
  return err;
}

/**
 * Téléphone et navigateur, pour dire où rouvrir une autorisation non donnée. C'est le navigateur réellement utilisé
 * qui compte, pas la marque du téléphone (Tanguy, 03/12, comme pour « Installer l'appli »). nav : 'Safari', 'Chrome',
 * 'Firefox', 'Edge', 'Opera', 'Samsung Internet', ou 'autre' (DuckDuckGo, page ouverte dans Facebook, WhatsApp,
 * l'appli Google… : on ne connaît pas leurs menus). iosAncien : iPhone d'avant iOS 18 (pas de rubrique « Apps »).
 */
export function appareil(ua = navigator.userAgent) {
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installee = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const inconnu = /DuckDuckGo|MiuiBrowser|HuaweiBrowser|YaBrowser|UCBrowser|; wv\)|FBAN|FBAV|FB_IAB|Instagram|WhatsApp|GSA\//.test(ua);
  let nav = 'autre';
  if (inconnu) nav = 'autre';
  else if (ios) nav = /CriOS/.test(ua) ? 'Chrome' : /FxiOS/.test(ua) ? 'Firefox' : /EdgiOS/.test(ua) ? 'Edge' : /OPiOS|OPT\//.test(ua) ? 'Opera' : 'Safari';
  else if (android) nav = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /EdgA/.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : 'Chrome';
  const version = /OS (\d+)[_.]/.exec(ua);
  const iosAncien = ios && !!version && Number(version[1]) < 18;
  // Applis Papote (ios/, telephone/) : caméra, micro et notifications ont leur ligne « Papote » dans les Réglages,
  // et l'appli Android ouvre elle-même la bonne page (« Ouvrir les réglages de Papote »).
  const appli = (ios && /PapoteiOS\//.test(ua)) || (android && /PapoteAndroid\//.test(ua));
  if (appli && android) nav = 'appli';
  return { ios, android, installee, nav, iosAncien, appli };
}

/**
 * « Appareil photo » du téléphone (et non la caméra d'un appel) : sur iPhone, Chrome, Firefox et Edge l'ouvrent sur un
 * écran noir quand l'iPhone ne leur autorise pas l'appareil photo, sans rien dire à la page (vrai iPhone, 03/12).
 * Safari et l'appli de l'écran d'accueil ne sont pas concernés.
 */
export const appareilPhotoNoirPossible = (a = appareil()) => a.ios && a.nav !== 'Safari' && !a.installee;

/** Ce que le navigateur sait de la caméra sans rien demander : 'granted', 'denied', 'prompt' ou null. */
export const etatCamera = () => lire('camera');

const NOMS = { camera: 'la caméra', micro: 'le micro' };
// Le mot du téléphone pour chaque appareil, dans ses réglages.
const reglage = (noms, ios) => noms.map((n) => (n === 'micro' ? 'Micro' : ios ? 'Appareil photo' : 'Caméra')).join(' et ');

const icone = (noms) => (noms.length === 1 && noms[0] === 'micro' ? 'i-micro' : 'i-camera');

// Le petit symbole que le navigateur montre devant l'adresse du site, par où l'on arrive aux autorisations. Tanguy,
// 03/12 : « l'icône à gauche de l'adresse » ne disait ni où regarder ni à quoi elle ressemble. Chrome montre deux
// curseurs ; les autres un cadenas ou un bouclier selon la version : on le dit, et le dessin de l'étape suit.
function symboleAdresse(a, suite) {
  const chrome = a.nav === 'Chrome';
  // Samsung Internet : un cadenas, vu sur un vrai Galaxy S24 le 03/12. Firefox, Edge, Opera : pas vus en vrai.
  const forme = chrome ? 'deux petits curseurs' : a.nav === 'Samsung Internet' ? 'un cadenas' : 'un cadenas ou un bouclier';
  if (!a.android) return { icone: 'i-lock', titre: 'Cliquez sur le petit symbole devant l\'adresse du site', texte: 'En haut du navigateur : un cadenas ou deux petits curseurs.' };
  return { icone: chrome ? 'i-settings' : 'i-lock', titre: 'Touchez le petit symbole devant l\'adresse du site', texte: `Dans ${a.nav} : ${forme}.${suite}` };
}

// Où rouvrir l'autorisation, selon le téléphone et le navigateur. noms : les appareils non autorisés.
function etapes(noms, a = appareil(), recharge = true) {
  const quoi = reglage(noms, a.ios);
  const pluriel = noms.length > 1;
  const fin = { icone: 'i-check', titre: 'Revenez dans Papote', texte: 'Touchez « C\'est fait ».' };
  if (a.ios) {
    // L'appli de l'écran d'accueil suit les réglages de Safari. Les autres navigateurs (Chrome, Firefox, Edge, Opera)
    // ont chacun leur ligne dans les Réglages de l'iPhone, avec un interrupteur.
    // Safari ouvert comme navigateur : ce qui a été fermé, c'est le réglage de CE site, et il se rouvre depuis le
    // bouton devant l'adresse. Mots relevés sur de vrais iPhone le 03/12 (iOS 17 : bouton « aA », « Appareil photo » ;
    // iOS 18 et 26 : menu de la page puis « … », « Caméra »). Safari ne tient compte du changement qu'une fois la
    // page rechargée : « Réessayer » recharge donc Papote (famille.js, autoriserMedia).
    // Pendant un appel (« Passer en vidéo »), rien ne se recharge : l'appel serait coupé.
    const finIos = recharge ? { ...fin, texte: 'Touchez « C\'est fait ». Papote se recharge.' } : fin;
    if (a.appli) {
      // L'appli iPhone : sa propre ligne « Papote » dans les Réglages, avec un interrupteur par appareil. iOS relance
      // l'appli quand on change ce réglage : on revient simplement dans Papote.
      return [
        { icone: 'i-gear', titre: 'Ouvrez les Réglages de l\'iPhone', texte: a.iosAncien ? 'Descendez jusqu\'à « Papote » et touchez-le.' : 'Touchez « Apps », puis « Papote ».' },
        { icone: icone(noms), titre: quoi, texte: pluriel ? 'Activez les deux interrupteurs.' : 'Activez l\'interrupteur.' },
        { ...fin, texte: 'Touchez « C\'est fait ».' },
      ];
    }
    if (a.nav === 'Safari' && !a.installee) {
      const mots = noms.map((n) => (n === 'micro' ? 'Micro' : a.iosAncien ? 'Appareil photo' : 'Caméra')).join(' et ');
      return [
        a.iosAncien
          ? { icone: 'i-settings', titre: 'Touchez « aA » devant l\'adresse du site', texte: 'Puis « Réglages du site web ».' }
          : { icone: 'i-settings', titre: 'Touchez le petit symbole devant l\'adresse du site', texte: 'Puis « … », puis « Réglages de site web ».' },
        { icone: icone(noms), titre: mots, texte: 'Choisissez « Autoriser ».' },
        finIos,
      ];
    }
    const app = a.nav === 'Safari' || a.installee ? 'Safari' : a.nav;
    const ou = app === 'autre' ? 'l\'application où Papote est ouvert' : `« ${app} »`;
    return [
      { icone: 'i-gear', titre: 'Ouvrez les Réglages de l\'iPhone', texte: a.iosAncien ? `Descendez jusqu'à ${ou} et touchez-le.` : `Touchez « Apps », puis ${ou}.` },
      { icone: icone(noms), titre: quoi, texte: app === 'Safari' ? 'Choisissez « Autoriser ».' : pluriel ? 'Activez les deux interrupteurs.' : 'Activez l\'interrupteur.' },
      finIos,
    ];
  }
  if (a.android && a.appli) return etapesAppliAndroid(noms);
  if (a.android && a.installee) {
    return [
      { icone: 'i-home', titre: 'Restez appuyé sur l\'icône Papote', texte: 'Sur l\'écran d\'accueil, puis touchez « Infos sur l\'appli ».' },
      { icone: icone(noms), titre: 'Autorisations', texte: `Autorisez ${quoi}.` },
      fin,
    ];
  }
  if (a.android && a.nav === 'autre') {
    return [
      { icone: 'i-gear', titre: 'Ouvrez les Paramètres du téléphone', texte: 'Touchez « Applications », puis l\'application où Papote est ouvert.' },
      { icone: icone(noms), titre: 'Autorisations', texte: `Autorisez ${quoi}.` },
      fin,
    ];
  }
  if (a.android) {
    // Chrome, Edge et Samsung Internet : « Autorisations » et un interrupteur. Opera : « Paramètres du site ».
    // Firefox : la liste est sous le cadenas, on touche le mot « Bloqué ». La barre d'adresse peut être en bas
    // (Samsung Internet, Firefox) : on ne dit pas « en haut ».
    const suite = a.nav === 'Firefox' || a.nav === 'Samsung Internet' ? '' : a.nav === 'Opera' ? ' Puis « Paramètres du site ».' : ' Puis « Autorisations ».';
    return [
      symboleAdresse(a, suite),
      { icone: icone(noms), titre: quoi, texte: a.nav === 'Firefox' ? 'Touchez « Bloqué » pour autoriser.' : a.nav === 'Opera' ? 'Choisissez « Autoriser ».' : `${pluriel ? 'Activez les deux interrupteurs' : 'Activez l\'interrupteur'}${a.nav === 'Samsung Internet' ? ', puis touchez « OK »' : ''}.` },
      fin,
    ];
  }
  return [
    symboleAdresse(a, ''),
    { icone: icone(noms), titre: quoi, texte: 'Choisissez « Autoriser ».' },
    fin,
  ];
}

/**
 * Notifications non autorisées pour Papote : où les rouvrir, selon le téléphone et le navigateur réellement utilisé
 * (Tanguy, 03/12 : « dans les réglages du téléphone » ne disait pas où). Renvoie { titre, texte, etapes }.
 */
export function messageNotifications(nom, a = appareil()) {
  const cloche = 'i-bell';
  const fin = { icone: 'i-check', titre: 'Revenez dans Papote', texte: 'Fermez l\'appli, puis rouvrez-la.' };
  let pas;
  if (a.ios) {
    // Sur iPhone, seule l'appli de l'écran d'accueil reçoit des notifications : elle a sa ligne dans les Réglages.
    pas = [
      { icone: 'i-gear', titre: 'Ouvrez les Réglages de l\'iPhone', texte: 'Touchez « Notifications », puis « Papote ».' },
      { icone: cloche, titre: 'Autoriser les notifications', texte: 'Activez l\'interrupteur.' },
      fin,
    ];
  } else if (a.android && a.appli) {
    return { titre: 'Notifications non autorisées', texte: `Pour savoir quand ${nom} voit vos photos :`, etapes: etapesAppliAndroid(['notifications']), bouton: BOUTON_REGLAGES_ANDROID };
  } else if (a.android && a.installee) {
    pas = [
      { icone: 'i-home', titre: 'Restez appuyé sur l\'icône Papote', texte: 'Sur l\'écran d\'accueil, puis touchez « Infos sur l\'appli ».' },
      { icone: cloche, titre: 'Notifications', texte: 'Activez l\'interrupteur.' },
      fin,
    ];
  } else if (a.android && a.nav === 'autre') {
    pas = [
      { icone: 'i-gear', titre: 'Ouvrez les Paramètres du téléphone', texte: 'Touchez « Applications », puis l\'application où Papote est ouvert.' },
      { icone: cloche, titre: 'Notifications', texte: 'Activez l\'interrupteur.' },
      fin,
    ];
  } else if (a.android) {
    const suite = a.nav === 'Firefox' || a.nav === 'Samsung Internet' ? '' : a.nav === 'Opera' ? ' Puis « Paramètres du site ».' : ' Puis « Autorisations ».';
    pas = [
      symboleAdresse(a, suite),
      { icone: cloche, titre: 'Notifications', texte: a.nav === 'Firefox' ? 'Touchez « Bloqué » pour autoriser.' : a.nav === 'Opera' ? 'Choisissez « Autoriser ».' : `Activez l'interrupteur${a.nav === 'Samsung Internet' ? ', puis touchez « OK »' : ''}.` },
      fin,
    ];
  } else {
    pas = [
      symboleAdresse(a, ''),
      { icone: cloche, titre: 'Notifications', texte: 'Choisissez « Autoriser ».' },
      fin,
    ];
  }
  return { titre: 'Notifications non autorisées', texte: `Pour que votre téléphone sonne quand ${nom} appelle :`, etapes: pas };
}

/** Les mêmes étapes en moins de mots, sous l'image de la fenêtre « Activez les notifications » (29/12). */
export const etapesCourtes = (pas) => pas.map((e) => {
  if (/^Touchez le petit symbole/.test(e.titre)) return { ...e, titre: 'Touchez le symbole devant l\'adresse', texte: e.texte.replace(/^Dans [^:]+: (.)/, (m, c) => c.toUpperCase()) };
  if (e.titre === 'Revenez dans Papote') return { ...e, titre: 'Fermez Papote, puis rouvrez-la', texte: '' };
  if (e.titre === 'Notifications' && /^Activez l'interrupteur/.test(e.texte)) return { ...e, titre: 'Activez « Notifications »', texte: /OK/.test(e.texte) ? 'Puis touchez « OK ».' : '' };
  return e;
});

// Le téléphone (Android) bloque la caméra ou le micro au navigateur qui porte Papote : le réglage est dans les
// Paramètres du téléphone, à la ligne de ce navigateur (une appli installée depuis Chrome ou Samsung Internet suit
// les autorisations de ce navigateur). Mots d'Android : « Appareil photo » et « Micro ».
function etapesTelephone(noms, a) {
  const ou = a.nav === 'autre' ? 'l\'application où Papote est ouvert' : `« ${a.nav} »`;
  const quoi = noms.map((n) => (n === 'micro' ? '« Micro »' : '« Appareil photo »')).join(' et ');
  return [
    { icone: 'i-gear', titre: 'Ouvrez les Paramètres du téléphone', texte: `Touchez « Applications », puis ${ou}.` },
    { icone: icone(noms), titre: 'Touchez « Autorisations »', texte: `Autorisez ${quoi}.` },
    { icone: 'i-check', titre: 'Revenez dans Papote', texte: 'Touchez « C\'est fait ».' },
  ];
}

// Appli Android Papote : le bouton ouvre directement la page « Papote » des réglages d'Android (maquette 3, 23/12).
export const BOUTON_REGLAGES_ANDROID = 'Ouvrir les réglages de Papote';
function etapesAppliAndroid(noms) {
  const quoi = noms.map((n) => (n === 'micro' ? 'Micro' : n === 'notifications' ? 'Notifications' : 'Appareil photo')).join(' et ');
  return [
    { icone: 'i-settings', titre: `Touchez « ${BOUTON_REGLAGES_ANDROID} »`, texte: 'Le bouton ci-dessous.' },
    noms.includes('notifications')
      ? { icone: 'i-bell', titre: 'Notifications', texte: 'Activez l\'interrupteur « Toutes les notifications ».' }
      : { icone: icone(noms), titre: `Autorisations, puis ${quoi}`, texte: 'Choisissez « Autoriser pendant l\'utilisation de l\'appli ».' },
    { icone: 'i-check', titre: 'Revenez dans Papote', texte: 'C\'est pris en compte tout seul.' },
  ];
}

const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const USAGES = { appel: 'l\'appel vidéo', video: 'passer en vidéo', micro: 'répondre', film: 'filmer', photo: 'prendre une photo' };

/**
 * La fenêtre à afficher pour une autorisation manquante. media : err.media ; usage : 'appel', 'video', 'micro', 'film'.
 * Renvoie { titre, texte, etapes (ou null), bouton }.
 */
export function messageMedia(media, usage, a = appareil(), telephone = false) {
  const noms = ['camera', 'micro'].filter((n) => media[n]);
  const bloques = noms.filter((n) => media[n] === 'bloque');
  const dejaOk = noms.filter((n) => media[n] === 'autorise');
  const deja = dejaOk.length ? ` ${maj(NOMS[dejaOk[0]])} est déjà ${dejaOk[0] === 'camera' ? 'autorisée' : 'autorisé'}.` : '';
  if (bloques.length) {
    const titre = bloques.length === 2 ? 'Caméra et micro non autorisés' : bloques[0] === 'camera' ? 'Caméra non autorisée' : 'Micro non autorisé';
    if (a.android && a.appli) {
      return { titre, texte: `${deja} Pour ${bloques.length === 2 ? 'les ' : 'l\''}autoriser :`.trim(), etapes: etapesAppliAndroid(bloques), bouton: BOUTON_REGLAGES_ANDROID, reglages: true };
    }
    // Bloqué par le téléphone lui-même (Android) : on le dit, avec le chemin de ses Paramètres.
    if (telephone && a.android) {
      return {
        titre,
        texte: `${deja} Le téléphone bloque ${bloques.map((n) => NOMS[n]).join(' et ')} pour Papote. Pour ${bloques.length === 2 ? 'les ' : 'l\''}autoriser :`.trim(),
        etapes: etapesTelephone(bloques, a),
        bouton: 'C\'est fait',
      };
    }
    return {
      titre,
      texte: `${deja} Pour autoriser ${bloques.map((n) => NOMS[n]).join(' et ')} :`.trim(),
      etapes: etapes(bloques, a, usage !== 'video'),
      bouton: 'C\'est fait',
    };
  }
  const manque = noms.filter((n) => media[n] !== 'autorise');
  const reste = manque.length ? manque : noms; // tout est dit « autorisé » et ça ne marche pas : le titre finissait à « Autoriser »
  return {
    titre: `Autoriser ${reste.map((n) => NOMS[n]).join(' et ')}`,
    texte: `Papote en a besoin pour ${USAGES[usage] || USAGES.appel}.${manque.length ? deja : ''} Touchez « Autoriser », puis « Autoriser » dans la fenêtre du téléphone.`,
    etapes: null,
    bouton: 'Autoriser',
    // Petit dessin en haut de la fenêtre, comme les autres questions de l'appli.
    icone: reste.includes('camera') ? 'camera' : 'micro',
  };
}
