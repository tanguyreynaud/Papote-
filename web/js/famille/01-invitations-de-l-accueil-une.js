// famille.js, chapitre 1 : Invitations de l'accueil : une seule à la fois
import { markNotifsRead } from '../notifs.js';
import { $, VIEWS } from './00-debut.js';
import {
  majReglagesChoix, VUES_REGLAGES, defilementAGarder, resterEnHaut, fonduSousLesChoix, redescendreSurAccueil,
  VUES_PARCOURS, renderPhoneCard, renderRappelsPhotos,
} from './liens.js';
import { session, dessinerCases, fixerReglagesPanneau } from './etat.js';

// ---------- Invitations de l'accueil : une seule à la fois ----------
// Tanguy (13/11) : les cartes « à faire » de l'accueil ne s'empilent plus. Chacune dit seulement si elle est due
// (badgeDu) ; majBadges montre la plus importante, chacune à sa taille. Une carte faite, ou repoussée par « Plus tard »,
// part tout de suite ; sa place reste vide, à sa hauteur, tant que le doigt est posé et un instant après (700 ms). Puis
// la suivante arrive et la place passe en douceur (250 ms) à sa hauteur : les tuiles glissent, jamais sous le doigt.
// Hors de la file : demandes pour rejoindre, bandeau d'abonnement, nom à donner, tablette en route, « Envoyer une photo ».
// « Installer Papote » (Tanguy, 04/12) : une carte de la liste, la première tant que l'appli n'est pas installée.
const BADGES = ['btn-install', 'notifs-nudge', 'push-nudge', 'pause-nudge', 'contact-encart', 'face-nudge', 'sepa-encart'];
const BADGE_PAUSE_MS = 700;
const BADGE_GLISSE_MS = 250;
const badgesDus = new Set();
let badgeMontre = ''; // les cartes visibles (leurs noms, dans l'ordre)
let badgeEnAttente = false; // une carte vient de partir : la suivante attend que le doigt soit levé
let badgeTimer = null;
let badgeGlisse = null;
let badgeDepuis = 0;
let doigtSurBadges = false;
let dernierGeste = 0;

function badgeDu(id, du) {
  if (du) badgesDus.add(id); else badgesDus.delete(id);
  majBadges();
}

// Toutes les cartes dues sont posées côte à côte, dans l'ordre de BADGES, une seule à l'écran : on glisse du doigt
// vers la suivante, et un point par carte dit combien il y en a (Tanguy, 03/12, à la place du compteur « 1 / 3 »).
function poserBadges(dus) {
  for (const id of BADGES) $(id).hidden = !dus.includes(id);
  const liste = $('badges-liste');
  const points = $('badges-points');
  if (dus.join(' ') !== badgesPoses) {
    liste.scrollLeft = 0; // la plus importante d'abord
    points.replaceChildren(...dus.map(() => document.createElement('span')));
  }
  points.hidden = dus.length < 2;
  badgesPoses = dus.join(' ');
  pointerBadge();
}
let badgesPoses = '';
// Le point de la carte à l'écran.
function pointerBadge() {
  const liste = $('badges-liste');
  const pas = Math.max(1, liste.clientWidth - 20); // une carte et l'écart qui la sépare de la suivante
  const n = Math.round(Math.abs(liste.scrollLeft) / pas);
  [...$('badges-points').children].forEach((p, i) => p.classList.toggle('ici', i === n));
}
$('badges-liste').addEventListener('scroll', pointerBadge, { passive: true });

// Hauteur exacte : offsetHeight l'arrondit au pixel ; figer la place (ou le bouton « Un instant… ») à cet entier
// faisait bouger les tuiles d'un demi-pixel sous le doigt.
const hauteurExacte = (e) => e.getBoundingClientRect().height;

// La place des cartes tenue à cette hauteur (vide, ou la carte rognée par le bas pendant qu'elle glisse).
function figerCase(hauteur) {
  clearTimeout(badgeGlisse);
  const slot = $('badges');
  slot.style.transition = 'none';
  slot.style.height = `${hauteur}px`;
  slot.classList.add('figee');
}
function libererCase() {
  clearTimeout(badgeGlisse);
  const slot = $('badges');
  slot.style.transition = '';
  slot.style.height = '';
  slot.classList.remove('figee', 'attend');
}
// De la hauteur d'avant à celle de la carte qui vient d'arriver (ou à rien), en douceur.
function glisserCase(depart) {
  const slot = $('badges');
  libererCase();
  const arrivee = hauteurExacte(slot);
  if (Math.abs(arrivee - depart) < 1) return;
  figerCase(depart);
  void slot.offsetHeight;
  slot.style.transition = `height ${BADGE_GLISSE_MS}ms ease-in-out`;
  slot.style.height = `${arrivee}px`;
  badgeGlisse = setTimeout(libererCase, BADGE_GLISSE_MS + 50);
}

function majBadges() {
  const slot = $('badges');
  // Sans connexion, pas d'installation possible : la carte « Installer Papote » sort de la liste, son point avec.
  const horsLigne = !$('hors-ligne-bandeau').hidden;
  const dus = session?.member?.role === 'tablette' ? [] : BADGES.filter((id) => badgesDus.has(id) && !(horsLigne && id === 'btn-install'));
  const cle = dus.join(' ');
  // Accueil pas à l'écran : on range tout de suite, sans attente ni glissement.
  if ($('view-home').hidden) {
    clearTimeout(badgeTimer);
    badgeTimer = null;
    badgeEnAttente = false;
    libererCase();
    badgeMontre = cle;
    poserBadges(dus);
    return;
  }
  if (!badgeEnAttente && badgeMontre && cle !== badgeMontre) {
    const doigt = doigtSurBadges || performance.now() - dernierGeste < BADGE_PAUSE_MS;
    if (doigt) {
      if (badgeMontre.split(' ').every((id) => badgesDus.has(id))) {
        // Une carte de plus arrive pendant qu'on touche la liste : rien ne change avant que le doigt soit levé.
        if (!badgeTimer) badgeTimer = setTimeout(attendreDoigtLeve, 120);
        return;
      }
      // Une carte faite ou « Plus tard » : la liste s'efface tout de suite, sa place reste à sa hauteur le temps de
      // lever le doigt (sinon la carte suivante glisserait sous le doigt et serait touchée par erreur).
      figerCase(hauteurExacte(slot));
      slot.classList.add('attend'); // l'accueil reste dessiné « avec une carte » tant que la place est tenue
      badgeMontre = '';
      badgeEnAttente = true;
      badgeDepuis = performance.now();
    }
  }
  if (badgeEnAttente) {
    poserBadges([]);
    if (!badgeTimer) badgeTimer = setTimeout(attendreDoigtLeve, 120);
    return;
  }
  // Liste changée, ou fin d'une attente (place tenue vide) : on glisse vers la nouvelle hauteur.
  const change = cle !== badgeMontre || slot.classList.contains('figee');
  // Rien n'a changé : on ne mesure rien. À l'ouverture de l'accueil, chaque carte redit son état une dizaine de fois
  // de suite ; mesurer la place à chaque fois refaisait toute la mise en page, l'écran restait figé plus longtemps
  // que le fondu d'entrée (160 ms) et l'accueil arrivait d'un coup (essai « rien de brusque », 04/12).
  if (!change) return;
  const depart = hauteurExacte(slot);
  badgeMontre = cle;
  poserBadges(dus);
  glisserCase(depart);
}

function attendreDoigtLeve() {
  badgeTimer = null;
  if (doigtSurBadges || performance.now() - Math.max(badgeDepuis, dernierGeste) < BADGE_PAUSE_MS) {
    badgeTimer = setTimeout(attendreDoigtLeve, 120);
    return;
  }
  badgeEnAttente = false;
  majBadges();
}

new MutationObserver(() => majBadges()).observe($('hors-ligne-bandeau'), { attributes: true, attributeFilter: ['hidden'] });
$('badges').addEventListener('pointerdown', () => { doigtSurBadges = true; dernierGeste = performance.now(); });
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, () => { doigtSurBadges = false; dernierGeste = performance.now(); }, true);
}

let splashNoteTimer = null;
// Accueil : le dessin des six cases (posé plus bas, « .souple ») se règle AVANT le fondu d'entrée de la page. Laissé à
// l'image suivante, il refaisait toute la mise en page pendant le fondu (160 ms) : sur un téléphone lent, l'accueil
// arrivait d'un coup, sans fondu (essai « rien de brusque » rouge une fois sur trois, 04/12).
// Fondu d'entrée d'une page, d'un panneau de Réglages ou de la photo en grand : la classe repart à chaque ouverture.
function entrer(el, oui = true) {
  el.classList.remove('entre');
  if (el.__entree) { el.__entree = 0; el.style.opacity = ''; } // un fondu qui attendait encore (entrerAuCalme)
  if (!oui) return;
  el.offsetWidth; // repart de zéro si la même page se rouvre vite
  el.classList.add('entre');
}

// L'accueil, lui, attend que l'écran soit libre pour commencer son fondu. À son ouverture (entrée dans la famille,
// retour d'un autre écran), l'appli range tout ce qu'elle vient de recevoir et l'écran peut rester figé plus longtemps
// que le fondu (160 ms) : le fondu se jouait alors sans être vu et l'accueil arrivait d'un coup (essai « rien de
// brusque » rouge une fois sur trois, 04/12). La page reste invisible jusqu'à deux images de suite rapprochées, puis
// le fondu part. Jamais plus d'une seconde d'attente, même si le téléphone n'affiche rien (appli passée derrière).
let entreeNo = 0;
function entrerAuCalme(el) {
  entrer(el, false);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const no = el.__entree = ++entreeNo;
  el.style.opacity = '0';
  const debut = performance.now();
  let avant = 0;
  const partir = () => {
    if (el.__entree !== no) return;
    clearTimeout(secours);
    el.__entree = 0;
    el.style.opacity = '';
    entrer(el);
  };
  const image = (t) => {
    if (el.__entree !== no) return;
    if ((avant && t - avant < 50) || t - debut > 800) { partir(); return; }
    avant = t;
    requestAnimationFrame(image);
  };
  const secours = setTimeout(partir, 1000);
  requestAnimationFrame(image);
}

function show(view) {
  // L'accueil ou un écran de parcours (connexion, rejoindre…) : on redescend sur l'entrée de l'accueil,
  // sinon « retour » rouvrirait la page quittée (ex. le Profil après « Rejoindre une autre famille »).
  if (view === 'view-home' || view === 'view-sans-abo' || VUES_PARCOURS.includes(view)) redescendreSurAccueil();
  // Rien ne surgit (24/11) : la page qui s'ouvre arrive en fondu très court (pas l'écran de démarrage, ni la même page).
  const change = $(view).hidden && view !== 'loading';
  // Entre Réglages et « Mon profil » (même haut : titre, « Besoin d'aide ? », les trois choix), le haut ne bouge pas
  // et ne clignote pas : seul ce qui est sous les trois choix arrive en fondu (Tanguy, 02/12).
  const memeHaut = change && VUES_REGLAGES.includes(view) && VUES_REGLAGES.some((v) => v !== view && !$(v).hidden);
  const garde = memeHaut ? defilementAGarder() : 0;
  for (const id of VIEWS) $(id).hidden = id !== view;
  if (view === 'view-home' && change) { dessinerCases?.(); entrerAuCalme($(view)); } else entrer($(view), change && !memeHaut);
  // Écran de démarrage revu (changement de famille…) : « On y est presque… » repart de zéro après 4 s.
  clearTimeout(splashNoteTimer);
  if (!window.__papoteBloquee) $('splash-note').textContent = '';
  if (view === 'loading') splashNoteTimer = setTimeout(() => { if (!$('loading').hidden && !window.__papoteBloquee) $('splash-note').textContent = 'On y est presque…'; }, 4000);
  document.body.classList.remove('depuis-barre', 'chat-libre');
  document.body.classList.toggle('on-support', view === 'view-support');
  // La barre du bas n'apparaît que sur Accueil, Profil et Aide (plus Notifications : page à part, 23/11).
  $('nav').hidden = !$(view).classList.contains('tab-page');
  const reglages = view === 'view-settings' || view === 'view-profile';
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', `view-${b.dataset.tab}` === view || (reglages && b.id === 'nav-reglages')));
  // De retour sur l'accueil : Réglages rouvrira sur son premier choix (toujours le même écran au même bouton).
  if (view === 'view-home') fixerReglagesPanneau('tablette');
  if (reglages) majReglagesChoix(view);
  // « Ce téléphone » (notifications, petits rappels) est dans « Mon profil » : à jour à chaque ouverture.
  if (view === 'view-profile' && session?.family) { renderPhoneCard(); renderRappelsPhotos(); }
  if (view === 'view-notifs') markNotifsRead();
  if (memeHaut) fonduSousLesChoix(view);
  resterEnHaut(view, garde);
  // Retour sur l'accueil : la file repart à neuf (la carte du moment tout de suite, à sa taille).
  majBadges();
}

function showError(el, message) {
  el.textContent = message;
  el.hidden = !message;
  // Message sous le bouton, hors de l'écran sur un petit téléphone : on l'amène sous les yeux (banc utilisateurs
  // du 19/11 : « l'écran est presque pareil », la personne croyait que rien ne s'était passé).
  if (message) requestAnimationFrame(() => el.scrollIntoView?.({ block: 'nearest' }));
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function toast(text, duree = 2500) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('toast').hidden = true; }, duree);
}


export { badgesDus, badgeDu, hauteurExacte, majBadges, entrer, show, showError, icon, toast };
