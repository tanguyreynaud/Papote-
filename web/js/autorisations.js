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

  const su = { camera: veut.camera ? await lire('camera') : null, micro: veut.micro ? await lire('microphone') : null };
  const media = {};
  const noms = ['camera', 'micro'].filter((n) => veut[n]);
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
  premier.err.media = media;
  throw premier.err;
}

/** Téléphone et navigateur, pour dire où rouvrir une autorisation bloquée. */
export function appareil() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installee = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  let nav = 'autre';
  if (ios) nav = /CriOS/.test(ua) ? 'Chrome' : /FxiOS/.test(ua) ? 'Firefox' : /EdgiOS/.test(ua) ? 'Edge' : 'Safari';
  else if (android) nav = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /EdgA/.test(ua) ? 'Edge' : 'Chrome';
  return { ios, android, installee, nav };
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

const icone = (noms) => (noms.length === 1 && noms[0] === 'micro' ? 'i-voix' : 'i-camera');

// Où rouvrir l'autorisation, selon le téléphone et le navigateur. noms : les appareils bloqués.
function etapes(noms, a = appareil()) {
  const quoi = reglage(noms, a.ios);
  const fin = { icone: 'i-check', titre: 'Revenez dans Papote', texte: 'Touchez « Réessayer ».' };
  if (a.ios) {
    // L'appli de l'écran d'accueil suit les réglages de Safari.
    const app = a.nav === 'Safari' || a.installee ? 'Safari' : a.nav;
    return [
      { icone: 'i-gear', titre: 'Ouvrez les Réglages de l\'iPhone', texte: `Touchez « Apps », puis « ${app} ».` },
      { icone: icone(noms), titre: quoi, texte: app === 'Safari' ? 'Choisissez « Autoriser ».' : 'Activez l\'interrupteur.' },
      fin,
    ];
  }
  if (a.android && a.installee) {
    return [
      { icone: 'i-phone', titre: 'Restez appuyé sur l\'icône Papote', texte: 'Sur l\'écran d\'accueil, puis touchez « Infos sur l\'appli ».' },
      { icone: icone(noms), titre: 'Autorisations', texte: `Autorisez ${quoi}.` },
      fin,
    ];
  }
  if (a.android) {
    return [
      { icone: 'i-lock', titre: 'Touchez l\'icône à gauche de l\'adresse', texte: `En haut de ${a.nav}, puis « Autorisations ».` },
      { icone: icone(noms), titre: quoi, texte: 'Activez l\'interrupteur.' },
      fin,
    ];
  }
  return [
    { icone: 'i-lock', titre: 'Cliquez sur l\'icône à gauche de l\'adresse', texte: 'En haut du navigateur.' },
    { icone: icone(noms), titre: quoi, texte: 'Choisissez « Autoriser ».' },
    fin,
  ];
}

const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const USAGES = { appel: 'l\'appel vidéo', video: 'passer en vidéo', micro: 'répondre', film: 'filmer' };

/**
 * La fenêtre à afficher pour une autorisation manquante. media : err.media ; usage : 'appel', 'video', 'micro', 'film'.
 * Renvoie { titre, texte, etapes (ou null), bouton }.
 */
export function messageMedia(media, usage, a = appareil()) {
  const noms = ['camera', 'micro'].filter((n) => media[n]);
  const bloques = noms.filter((n) => media[n] === 'bloque');
  const dejaOk = noms.filter((n) => media[n] === 'autorise');
  const deja = dejaOk.length ? ` ${maj(NOMS[dejaOk[0]])} est déjà ${dejaOk[0] === 'camera' ? 'autorisée' : 'autorisé'}.` : '';
  if (bloques.length) {
    const titre = bloques.length === 2 ? 'Caméra et micro non autorisés' : bloques[0] === 'camera' ? 'Caméra non autorisée' : 'Micro non autorisé';
    return {
      titre,
      texte: `${deja} Pour autoriser ${bloques.map((n) => NOMS[n]).join(' et ')} :`.trim(),
      etapes: etapes(bloques, a),
      bouton: 'Réessayer',
    };
  }
  const reste = noms.filter((n) => media[n] !== 'autorise');
  return {
    titre: `Autoriser ${reste.map((n) => NOMS[n]).join(' et ')}`,
    texte: `Papote en a besoin pour ${USAGES[usage] || USAGES.appel}.${deja} Touchez « Autoriser », puis « Autoriser » dans la fenêtre du téléphone.`,
    etapes: null,
    bouton: 'Autoriser',
  };
}
