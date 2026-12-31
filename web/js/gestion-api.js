// Appels aux fonctions de gestion (functions/gestion.js), partagés par admin.js et gestion.js.
// Utilise l'app Firebase « admin » créée par admin.js (même connexion Google).
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';

let fonctions;
// Fine barre de chargement en haut de la page tant qu'un appel au serveur est en cours.
let enCours = 0;
let barre = null;
function chargement(delta) {
  enCours = Math.max(0, enCours + delta);
  if (!barre) {
    barre = document.createElement('div');
    barre.className = 'barre-chargement';
    barre.setAttribute('aria-hidden', 'true');
    document.body.append(barre);
  }
  // Visible au moins 0,6 s, comme l'appli des proches (29/12 : on doit voir que ça se met à jour), jamais un clignotement.
  clearTimeout(barre.fin);
  if (enCours > 0) { barre.classList.add('active'); barre.depuis = barre.depuis || Date.now(); }
  else {
    barre.fin = setTimeout(() => { barre.classList.remove('active'); barre.depuis = 0; }, Math.max(0, 600 - (Date.now() - (barre.depuis || 0))));
  }
}
// discret : relecture automatique (toutes les 2 minutes), sans barre.
export function appeler(nom, data, { discret = false } = {}) {
  if (!fonctions) fonctions = getFunctions(getApp('admin'), 'europe-west1');
  if (!discret) chargement(1);
  return httpsCallable(fonctions, nom, { timeout: 130_000 })(data).then((r) => r.data)
    .finally(() => { if (!discret) chargement(-1); });
}

// Fonctions qui enregistrent les modifications : chacune démarre à froid (2 à 4 s) quand elle n'a pas servi depuis
// un quart d'heure. Réveillées en avance à l'ouverture de la page puis toutes les 10 min tant qu'elle est affichée,
// la première modification n'attend plus ce démarrage. Pas gestionLireFacture : sa lecture dure bien plus longtemps, et
// admin-saisie.test.js vérifie que rien ne lui est envoyé avant « Ranger ». { action: 'reveil' } ne lit ni n'écrit rien (gestion.js).
const A_REVEILLER = ['gestionStock', 'gestionSim', 'gestionAccessoire', 'gestionDepense', 'gestionParcours', 'gestionPiece', 'gestionCommande',
  'gestionEtiquette'];
let reveilLance = false;
export function reveiller() {
  if (!fonctions) fonctions = getFunctions(getApp('admin'), 'europe-west1');
  const reveil = () => {
    if (document.hidden) return;
    for (const nom of A_REVEILLER) httpsCallable(fonctions, nom)({ action: 'reveil' }).catch(() => null);
  };
  reveil();
  if (!reveilLance) setInterval(reveil, 10 * 60_000);
  reveilLance = true;
}

// Commandes, stock et dépenses : un seul appel partagé, relu après chaque changement.
let cache = null;
// « Prévenir » connaît le message affiché avant une relecture partie plus tôt : la panne réparée ne revient pas à l'écran.
let annonceLue = null;
if (typeof document !== 'undefined') document.addEventListener('annonce-lue', (e) => { annonceLue = { le: Date.now(), aFaire: e.detail }; });
export function donnees(relire = false, { discret = false } = {}) {
  if (relire || !cache) {
    const debut = Date.now();
    cache = appeler('gestionDonnees', undefined, { discret }).then((d) => (d && annonceLue && annonceLue.le >= debut ? { ...d, annonceAFaire: annonceLue.aFaire } : d));
    cache.catch(() => { cache = null; });
    // Gardées pour cet onglet seulement (sessionStorage, oublié à la fermeture et à la déconnexion), au nom du compte :
    // au rechargement, la page se remplit tout de suite avec elles, puis se met à jour en silence (29/12).
    const uid = getAuth(getApp('admin')).currentUser?.uid;
    cache.then((d) => { if (getAuth(getApp('admin')).currentUser?.uid !== uid) return; try { sessionStorage.setItem('papote-admin-donnees', JSON.stringify({ uid, d })); } catch (e) { /* trop gros ou privé */ } }).catch(() => {});
  }
  return cache;
}
// Dernières données connues de ce compte dans cet onglet, ou null.
export function donneesConnues() {
  try {
    const x = JSON.parse(sessionStorage.getItem('papote-admin-donnees') || 'null');
    const uid = getAuth(getApp('admin')).currentUser?.uid;
    return x && uid && x.uid === uid ? x.d : null;
  } catch (e) { return null; }
}

// Prévient les autres parties de la page qu'il faut relire (tablette envoyée, achat ajouté…).
export function signalerChangement() {
  cache = null;
  document.dispatchEvent(new CustomEvent('papote:maj'));
}

export function messageErreur(e) {
  const code = (e && e.code) || '';
  if (code.endsWith('permission-denied')) return 'Ce compte n\'a pas le badge administrateur.';
  // Fonction absente, en panne ou injoignable : le message brut (« internal », « Failed to fetch », « deadline-exceeded »…)
  // ne dit rien d'utile. Une phrase simple à la place (08/12 : l'ancienne parlait de « fonctions pas encore déployées »).
  const brut = !e.message || /^(internal|not[- ]found|unavailable|unknown|cancelled|deadline[- ]exceeded)$/i.test(e.message)
    || /failed to fetch|networkerror|load failed|network request failed|timeout/i.test(e.message);
  if (code.endsWith('internal') || code.endsWith('deadline-exceeded') || brut) {
    return 'Le serveur ne répond pas pour l\'instant. Vérifiez la connexion, puis réessayez.';
  }
  // Le SDK ajoute le statut HTTP à la fin du message (« … (Stock). [400] ») : jamais montré à Tanguy (comme l'appli,
  // famille.js messageServeur). Vu dans « Préparer l'envoi » pendant la passe chaîne commande du 10/12.
  return String((e && e.message) || e).replace(/\s*\[\d{1,3}\]$/, '').trim();
}

// Lien qu'on suit en pleine tâche (fenêtre, étape d'un parcours, message d'erreur, aide) : nouvel onglet, la page
// d'où l'on vient reste où elle en est (Tanguy, 05/12 : « déjà en train de faire un truc, il faut une nouvelle
// onglet »). Les menus, les fiches et les retours restent dans l'onglet. tests/liens-onglet.test.js le vérifie.
export function lienOnglet(href, texte, classe = '') {
  const a = document.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  if (classe) a.className = classe;
  a.textContent = texte;
  return a;
}

// Erreur du serveur qui renvoie à un autre écran (« … faites d'abord sa réception », Tanguy 05/12) :
// functions/ met dans details l'écran où faire ce qui manque, la page en fait un lien direct. Rien d'autre n'est suivi.
const ECRANS_ERREUR = { 'outils/expedition': 'Ouvrir les réglages d\'expédition' };
const idPermis = (v) => typeof v === 'string' && /^[\w.@-]{1,120}$/.test(v);
export function lienErreur(e) {
  const d = e && e.details;
  if (!d || typeof d !== 'object') return null;
  if (idPermis(d.simId)) return { href: `#sim/${encodeURIComponent(d.simId)}`, texte: 'Ouvrir la carte SIM' };
  if (idPermis(d.tablette)) return { href: `#tablette/${encodeURIComponent(d.tablette)}`, texte: 'Ouvrir la tablette' };
  if (idPermis(d.commande)) return { href: `#commande/${encodeURIComponent(d.commande)}`, texte: 'Ouvrir la commande' };
  if (Object.prototype.hasOwnProperty.call(ECRANS_ERREUR, d.ecran)) return { href: `#${d.ecran}`, texte: ECRANS_ERREUR[d.ecran] };
  return null;
}

// Le message d'une erreur dans el, suivi du lien direct quand le serveur en donne un (nouvel onglet).
export function afficherErreur(el, e, texte = messageErreur(e)) {
  el.textContent = texte;
  const l = lienErreur(e);
  if (l) el.append(' ', lienOnglet(l.href, l.texte));
}
