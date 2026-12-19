// Boîte noire des touchers (nuit du 02/12, après l'essai sur l'iPhone du frère de Tanguy) : sur un vrai téléphone, un
// bouton « ne fait rien » et personne ne sait pourquoi. Les erreurs du programme sont notées ailleurs (index.html et
// appel.js, raison « erreur-appli »). Ici, ce qui ne laisse AUCUNE erreur : un sélecteur de photos qui ne s'ouvre
// pas, un bouton couvert par quelque chose d'invisible. Tout part au serveur
// (fonction incidentAppel, la même que pour les appels ratés) avec la page affichée et le navigateur.
// Jamais bloquant, jamais visible : rien ne change pour le proche. Quelques envois au plus par ouverture de l'appli.

const MAX = 8; // par ouverture de l'appli (le serveur plafonne aussi par compte et par jour)
const deja = new Set();
let envoyes = 0;
let fonction = null;

// Bruit sans effet pour le proche : jamais envoyé.
const BRUIT = [
  /ResizeObserver loop/,
  /^Script error\.?$/,
  /due to access control checks/, // écoutes Firestore abandonnées (changement de page, WebKit)
  /Load failed|Failed to fetch|NetworkError|network error|hors ligne|offline/i, // réseau coupé : déjà dit à l'écran
  /AbortError|The operation was aborted/,
];

function pageAffichee() {
  const vue = [...document.querySelectorAll('main > section, main > div')].find((e) => e.id && !e.hidden);
  const feuille = [...document.querySelectorAll('.sheet')].find((e) => !e.hidden);
  return `${vue ? vue.id : '?'}${feuille ? `+${feuille.id}` : ''}`;
}

/** Note un incident de l'appli. raison : mot court (« appli-erreur ») ; detail : ce qui s'est passé. */
export function noter(raison, detail) {
  try {
    const texte = String(detail || '').replace(/\s+/g, ' ').trim();
    if (!texte || BRUIT.some((r) => r.test(texte))) return;
    const cle = `${raison}|${texte.slice(0, 80)}`;
    if (deja.has(cle) || envoyes >= MAX) return;
    deja.add(cle);
    envoyes++;
    const incident = {
      cote: 'famille',
      raison: String(raison).slice(0, 60),
      detail: `${pageAffichee()} : ${texte}`.slice(0, 300),
      cid: null,
      relais: false,
      // Version du code qui tourne sur ce téléphone (js/famille.js), en tête (Tanguy, 19/12).
      navigateur: `appli ${window.__papoteVersion || '?'} · ${navigator.userAgent.slice(0, 140)}${navigator.onLine ? '' : ' (hors ligne)'}`,
    };
    (async () => {
      if (!fonction) {
        const { getApp } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js');
        const { getFunctions, httpsCallable } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js');
        fonction = httpsCallable(getFunctions(getApp(), 'europe-west1'), 'incidentAppel');
      }
      await fonction(incident);
    })().catch(() => {});
  } catch (e) { /* la boîte noire ne casse jamais rien */ }
}

/**
 * Le sélecteur de photos du téléphone vient d'être demandé (toucher sur « Appareil photo », « Galerie », « Ajouter ma
 * photo »…). S'il ne s'est rien passé 20 s plus tard (ni photo choisie, ni « Annuler », et la page n'a jamais quitté
 * l'écran), c'est noté : c'est le bouton « qui ne réagit pas » du 02/12.
 */
export function suivreSelecteur(input) {
  try {
    let signe = false;
    const vu = () => { signe = true; };
    const ecoutes = [[input, 'change'], [input, 'cancel'], [window, 'blur'], [window, 'pagehide'], [document, 'visibilitychange']];
    for (const [cible, type] of ecoutes) cible.addEventListener(type, vu);
    setTimeout(() => {
      for (const [cible, type] of ecoutes) cible.removeEventListener(type, vu);
      if (!signe) noter('appli-selecteur', `le sélecteur « ${input.id} » ne s'est pas ouvert (ou est resté ouvert 20 s sans choix)`);
    }, 20_000);
  } catch (e) { /* rien */ }
}

// Le bouton « qui ne réagit pas » (iPhone du 02/12) : le doigt est posé sur un bouton, mais c'est autre chose,
// d'invisible, posé par-dessus, qui reçoit le toucher. Noté, sans rien changer pour le proche.
const BOUTON = 'button, a[href], [role="button"], .tile, .nav-item, .fab, label[for], summary';
const nomDe = (el) => {
  if (!el) return '?';
  const texte = (el.getAttribute?.('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return `${el.tagName?.toLowerCase() || '?'}${el.id ? `#${el.id}` : ''}${el.classList?.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}${texte ? ` « ${texte} »` : ''}`;
};
// Ce qui couvre le bouton et que le proche VOIT (photo en grand, appel, fenêtre et son voile, guide, titre resté en
// haut de la page) est voulu : rien à noter. Ce qui le couvre sans se voir (couche transparente, ou restée là après
// sa fermeture) est exactement la panne cherchée. On regarde ce qui est posé au-dessus du bouton, jusqu'à leur parent
// commun.
function couvertParDuVisible(dessus, bouton) {
  let opacite = 1;
  let peint = false;
  for (let n = dessus; n && !n.contains(bouton); n = n.parentElement) {
    const st = getComputedStyle(n);
    opacite *= Number(st.opacity);
    if (/^(IMG|VIDEO|CANVAS|svg)$/i.test(n.tagName) || st.backgroundImage !== 'none'
      || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(st.backgroundColor)
      || n.textContent.trim() || n.querySelector('img, video, canvas, svg')) peint = true;
  }
  return peint && opacite > 0.05;
}
document.addEventListener('pointerup', (e) => {
  try {
    if (!e.isTrusted || e.target?.closest?.(BOUTON)) return;
    const dessus = e.target;
    if (dessus.closest?.('input, textarea, select')) return;
    const dessous = document.elementsFromPoint(e.clientX, e.clientY).slice(1, 6)
      .map((el) => el.closest(BOUTON)).find((b) => b && !b.disabled && !b.contains(dessus));
    if (!dessous || couvertParDuVisible(dessus, dessous)) return;
    noter('appli-toucher-couvert', `${nomDe(dessous)} est couvert par ${nomDe(dessus)}`);
  } catch (err) { /* rien */ }
}, true);

// ---------- Caméra restée ouverte (vrai iPhone, 03/12) ----------
// « Envoyer une photo » puis « Appareil photo » ouvrait l'appareil photo de l'iPhone sur un écran noir : l'iPhone ne
// prête pas la caméra à deux endroits à la fois, et la page la tenait peut-être encore (après un appel, une demande
// d'autorisation). Toutes les caméras et tous les micros ouverts par la page sont suivis ; avant d'ouvrir l'appareil
// photo du téléphone, hors appel, ceux qui sont encore ouverts sont fermés, et c'est noté dans les incidents.
const fluxOuverts = new Set();
// Posé sur le modèle (MediaDevices.prototype) et non sur navigator.mediaDevices : Safari peut rendre un objet neuf
// à chaque lecture, et le suivi posé sur l'ancien était perdu.
try {
  const modele = window.MediaDevices && window.MediaDevices.prototype;
  if (modele && modele.getUserMedia && !modele.__papoteSuivi) {
    const vrai = modele.getUserMedia;
    modele.getUserMedia = async function suivi(...a) { const f = await vrai.apply(this, a); fluxOuverts.add(f); return f; };
    modele.__papoteSuivi = true;
  }
} catch (e) { /* téléphone sans caméra pour les pages : rien à suivre */ }

/** Ferme ce que la page tient encore ouvert (caméra, micro). Renvoie le nombre de pistes fermées. */
export function libererCameras() {
  let n = 0;
  for (const f of [...fluxOuverts]) {
    try {
      for (const t of f.getTracks()) if (t.readyState === 'live') { t.stop(); n++; }
    } catch (e) { /* rien */ }
    fluxOuverts.delete(f);
  }
  if (n) noter('appli-camera-restee-ouverte', `${n} piste(s) caméra ou micro encore ouverte(s) avant l'appareil photo du téléphone`);
  return n;
}
