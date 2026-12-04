// famille.js, chapitre 3 : Navigation : l'accueil et une page par type d'envoi
import { showGuideOnce } from '../guide.js';
import { pageVue } from '../notifs.js';
import { $ } from './00-debut.js';
import { show } from './01-invitations-de-l-accueil-une.js';
import {
  surUnOnglet, ouvrirOnglet, majReglagesChoix, empiler, remplacer, watchType, amFamilyAdmin, renderPhotos,
  renderVideos, closeViewer, renderMessages, verifierLimiteMessages, showIntroTablette, closeSheets, renderSettings,
  renderFactures,
} from './liens.js';
import { session, fixerPage, stopPage, fixerStopPage, fixerReglagesPanneau, tabletMembers } from './etat.js';

// ---------- Navigation : l'accueil et une page par type d'envoi ----------
// Chaque page ouverte ajoute une entrée d'historique : le bouton retour d'Android ramène à l'écran
// d'avant. Les onglets de la barre du bas (Photos, Messages, Notifications, Profil, Aide) partagent
// une seule entrée au-dessus de l'accueil : « retour » depuis l'un d'eux ramène à l'accueil.


// Photos et vidéos : 10 envois au départ, 10 de plus quand on arrive en bas du fil.
const FEED_STEP = 10;
let feedLimit = FEED_STEP;
let feedCount = 0;

// Une image n'arrive jamais d'un coup (Tanguy, 1/12) : son cadre gris respire tant qu'elle charge, puis elle vient en
// fondu. Une seule fois par image : la liste est redessinée en entier à chaque nouveauté, une image déjà montrée ne
// doit pas clignoter (cle = l'envoi, et le rang de la photo dans un envoi à plusieurs).
const imagesMontrees = new Set();
function imageDouce(img, cle) {
  if (imagesMontrees.has(cle) || !img.getAttribute('src')) return;
  img.classList.add('charge');
  const fin = () => { imagesMontrees.add(cle); img.classList.remove('charge'); };
  img.addEventListener('load', fin, { once: true });
  img.addEventListener('error', fin, { once: true });
}

// Réseau lent : la page restait blanche plusieurs secondes, on pouvait croire qu'il n'y avait rien. Après une
// demi-seconde sans réponse, l'icône de la page vide et « Chargement… » (Tanguy, 29/11). Jamais « Aucune photo »
// avant la vraie réponse, et rien du tout si la liste est déjà là (page rouverte).
function pageQuiCharge(nom, mot, rendre, ouvrir) {
  const bloc = $(`${nom}-empty`);
  const titre = bloc.querySelector('.vide-titre');
  const normal = titre.dataset.normal || (titre.dataset.normal = titre.textContent);
  // Jamais de bouton pendant un chargement (Tanguy, 1/12) : tant que la liste n'a pas répondu, « Envoyer une photo »,
  // les messages rapides et le champ sont effacés (classe sur la page), puis reviennent en fondu. Rien si la liste
  // est déjà là (page rouverte).
  const page = bloc.closest('.page');
  if (!$(nom).children.length && bloc.hidden) page.classList.add('liste-attend');
  const fin = () => {
    clearTimeout(attente);
    page.classList.remove('liste-attend');
    if (!bloc.classList.contains('charge')) return;
    bloc.classList.remove('charge');
    titre.textContent = normal;
    bloc.hidden = true;
  };
  const attente = setTimeout(() => {
    if ($(nom).children.length || !bloc.hidden) return;
    bloc.classList.add('charge');
    titre.textContent = mot;
    bloc.hidden = false;
  }, 500);
  const stop = ouvrir((...a) => { fin(); rendre(...a); });
  return () => { fin(); stop?.(); };
}

function watchFeed(type, render) {
  feedLimit = FEED_STEP;
  let stop = null;
  const subscribe = () => {
    stop?.();
    stop = watchType([type], feedLimit, (posts) => { feedCount = posts.length; render(posts); });
  };
  subscribe();
  const sentinel = $(`${type === 'photo' ? 'photos' : 'videos'}-more`);
  const observer = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && feedCount >= feedLimit) {
      feedLimit += FEED_STEP;
      subscribe();
    }
  }, { rootMargin: '600px' });
  observer.observe(sentinel);
  return () => { observer.disconnect(); stop?.(); };
}

const PAGES = {
  photos: () => pageQuiCharge('photos', 'Chargement des photos…', renderPhotos, (r) => watchFeed('photo', r)),
  videos: () => pageQuiCharge('videos', 'Chargement des vidéos…', renderVideos, (r) => watchFeed('video', r)),
  messages: () => { verifierLimiteMessages(); return pageQuiCharge('messages', 'Chargement des messages…', renderMessages, (r) => watchType(['message', 'reply'], 60, r)); },
  agenda: () => null,
  pair: () => { resetPairing(); return () => { stopPair?.(); stopPair = null; }; },
  settings: () => { renderSettings(); majReglagesChoix('view-settings'); return null; },
  invite: () => { renderSettings(); return null; },
  abonnement: () => { renderFactures(); return null; },
};

// onglet : ouverte depuis la barre du bas (Photos, Messages) : la barre reste, sans flèche retour.
function openPage(name, push = true, onglet = false) {
  const dejaOnglet = surUnOnglet();
  // Réglages ouverts (tuile, barre du bas) : toujours sur le premier choix, quel que soit le dernier panneau regardé.
  if (name === 'settings' && push && $('view-settings').hidden) fixerReglagesPanneau('tablette');
  stopPage?.();
  fixerStopPage(PAGES[name]());
  fixerPage(name);
  pageVue(name); // ce qui y mène n'est plus compté sur la cloche
  // D'un onglet à l'autre, on remplace l'entrée d'historique : « retour » ramène à l'accueil.
  // Déjà sur cette page (double toucher sur une tuile ou sur « Inviter ») : une seule entrée, sinon le premier
  // « retour » ramenait sur la même page (balayage des retours, 27/11).
  const dejaLa = history.state?.page === name && !history.state.sheet && !history.state.viewer && !$(`view-${name}`).hidden;
  if (push && (dejaLa || (onglet && dejaOnglet))) remplacer({ page: name, onglet });
  else if (push) empiler({ page: name, onglet });
  show(`view-${name}`);
  document.body.classList.toggle('depuis-barre', onglet);
  if (onglet) {
    $('nav').hidden = false;
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === name || (name === 'settings' && b.id === 'nav-reglages')));
  }
}

function goHome() {
  stopPage?.();
  fixerStopPage(null);
  fixerPage(null);
  closeSheets();
  closeViewer();
  if (!session) return;
  // Sans abonnement, rien n'est utilisable : une page claire à la place de l'accueil.
  if (sansAbonnement()) { renderSansAbo(); show('view-sans-abo'); } else show('view-home');
}

function sansAbonnement() {
  return session?.family?.abonnement?.statut === 'aucun';
}

// Première ouverture d'une famille, dans l'ordre (A43, Tanguy 12/11) : « Comment appelez-vous la personne ? » (carte
// de l'accueil, famille préparée), puis « Réglons la tablette » pour un responsable, puis le petit guide.
// Rien tant que le nom n'est pas donné : le guide dirait « Votre proche » (renderPreparee relance à l'arrivée du nom).
// Pas tant que la tablette attend son abonnement : le guide parlerait de choses encore impossibles.
function accueilPremiereFois() {
  if (!session || sansAbonnement() || document.querySelector('.guide-back') || window.PapoteNatif) return;
  if (session.family.nomAChoisir) return;
  if (!showIntroTablette()) montrerGuide();
}

function montrerGuide() {
  if (!session || document.querySelector('.guide-back')) return;
  // Le petit guide est pour un nouveau venu. Quelqu'un qui est dans la famille depuis plus d'un jour l'a déjà vu : sur
  // un téléphone vidé (Safari d'iPhone, après 7 jours sans visite) ou neuf, il ne revient pas (nuit du 02/12).
  // Famille préparée dont la tablette n'est pas encore arrivée : le guide ne promet pas qu'elle voit déjà tout.
  showGuideOnce(session.family.name, { enRoute: !!session.family.installation?.preparee && !tabletMembers.length });
}

function renderSansAbo() {
  const admin = amFamilyAdmin();
  document.querySelectorAll('.sans-abo-nom').forEach((e) => { e.textContent = session.family.nomAChoisir ? 'votre proche' : session.family.name; });
  document.querySelectorAll('.sans-abo-admin').forEach((e) => { e.hidden = !admin; });
  $('sans-abo-membre').hidden = admin;
  // Un seul bouton plein par écran : « J'ai déjà un abonnement » pour un responsable, sinon « Poser une question ».
  $('sans-abo-aide').className = admin ? 'secondary wide' : 'primary wide';
}

// Deux choix, un seul volet ouvert à la fois.
for (const quoi of ['deja', 'prendre']) {
  $(`sans-abo-${quoi}`).addEventListener('click', () => {
    $('sans-abo-panel-deja').hidden = quoi !== 'deja';
    $('sans-abo-panel-prendre').hidden = quoi !== 'prendre';
    $(`sans-abo-panel-${quoi}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
document.querySelectorAll('.bell-btn[data-tab]').forEach((b) => b.addEventListener('click', () => ouvrirOnglet(b.dataset.tab)));


export { imageDouce, openPage, goHome, sansAbonnement, accueilPremiereFois };
