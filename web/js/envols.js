// Les grands moments de l'appli, animés (Tanguy, 29 et 30/12) : la photo ou la vidéo envoyée s'envole vers la tablette,
// la bulle du message monte, le cœur du « J'adore » rejoint la ligne « ❤️ Vous », « Mamie a adoré votre photo ».
// Montré seulement quand c'est vraiment parti (ou vraiment aimé) ; un toucher le passe. Même règle de fluidité que
// js/scenes.js : place, taille et transparence seulement, une seule fois ; téléphone qui peine ou « réduire les
// animations » : le petit mot habituel à la place (les fonctions rendent false).
import { menager } from './scenes.js';

const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate
  || (navigator.deviceMemory && navigator.deviceMemory <= 2) || !!navigator.connection?.saveData;
const DESSIN = '<path fill="currentColor" d="M12 21.600C-4.500 11.400 1.600 0 7.600 0 9.900 0 11.300 1.300 12 2.700 12.700 1.300 14.100 0 16.400 0 22.400 0 28.500 11.400 12 21.600z"/>';
const TEINTES = ['#ff4d6d', '#ff8fa3', '#8b83ff'];
const noeud = (cls, parent, texte) => {
  const e = document.createElement('span');
  e.className = cls;
  if (texte !== undefined) e.textContent = texte;
  parent?.append(e);
  return e;
};
function coeur(parent, taille, couleur) {
  const c = noeud('ev-coeur', parent);
  c.setAttribute('aria-hidden', 'true');
  c.style.width = `${taille}px`;
  c.style.color = couleur;
  c.innerHTML = `<svg viewBox="0 0 24 22">${DESSIN}</svg>`;
  return c;
}
const variables = (e, v) => { for (const [k, x] of Object.entries(v)) e.style.setProperty(`--${k}`, typeof x === 'number' ? `${x.toFixed(2)}px` : x); };

// ---------- La tablette, dessinée avec la vraie photo ----------
// Ce que le proche voit : la photo et sa légende ; sans légende, l'accueil avec la photo ; une vidéo, « Regarder ».
function tablette({ kind, image, texte, auteur, adore = false }) {
  const tab = document.createElement('span');
  const accueil = kind === 'photo' && !texte && !adore;
  tab.className = `ev-tab ${accueil ? 'ev-accueil' : kind === 'video' ? 'ev-video' : 'ev-photo'}`;
  const ecran = noeud('ev-ecran', tab);
  const carte = noeud('ev-carte', ecran);
  if (accueil) {
    const d = new Date();
    noeud('ev-sos', carte, 'SOS');
    noeud('ev-heure', carte, d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
    noeud('ev-jour', carte, d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ').replace(/^./, (x) => x.toUpperCase()));
    const b = noeud('ev-boutons', carte);
    noeud('ev-bouton vert', b, 'Appeler');
    noeud('ev-bouton clair', b, 'Loisirs');
  } else {
    if (texte) noeud('ev-texte', carte, texte);
    noeud('ev-qui', carte, `— ${auteur}`);
    const b = noeud('ev-boutons', carte);
    noeud('ev-bouton', b, kind === 'video' ? '▶\uFE0E Regarder' : 'OK');
    if (adore) coeur(noeud('ev-aime', b), 15, '#fff');
  }
  const place = noeud('ev-place', ecran);
  const img = document.createElement('img');
  img.src = image;
  img.alt = '';
  place.append(img);
  if (kind === 'video') noeud('ev-lire', place, '▶\uFE0E');
  if (accueil) noeud('ev-signe', place, `${auteur}, aujourd'hui`);
  return tab;
}

// La première fois, l'animation entière ; ensuite, la même en deux fois plus court et sans les cœurs, pour quelqu'un
// qui envoie plusieurs photos par jour (30/12).
const VITE = 1.8;
function dejaVue(quoi) {
  const cle = `papote.envolVu.${quoi}`;
  try { const vue = localStorage.getItem(cle) === '1'; localStorage.setItem(cle, '1'); return vue; } catch (e) { return true; }
}

let ouvert = null;
/** Un appel, une fenêtre : l'animation s'efface aussitôt. */
export function fermerEnvol() { ouvert?.(); }

// Le voile et la tablette au-dessus de la page. duree : tout compris, en ms.
function poser(cls, tab, phrase, duree) {
  fermerEnvol();
  const fond = document.createElement('div');
  fond.className = `envol ${cls}`;
  fond.setAttribute('role', 'status');
  tab.setAttribute('aria-hidden', 'true');
  // Taille : la largeur d'un téléphone, et toujours la place de la phrase en dessous (téléphone couché).
  const l = Math.round(Math.min(330, innerWidth - 44, (innerHeight - 110) * 1.5, innerHeight * 0.62));
  const h = (l - 18) / 1.6 + 18;
  const haut = Math.round(Math.min(innerHeight * (cls === 'ev-adore' ? 0.46 : 0.52), innerHeight - h - 120));
  variables(fond, { l, haut: Math.max(14, haut) });
  const dit = noeud('ev-dit');
  if (cls !== 'ev-adore') noeud('ev-coche', dit).innerHTML = '<svg viewBox="0 0 30 30"><path d="M7 16l6 6L24 9"/></svg>';
  dit.append(phrase);
  fond.append(tab, dit);
  document.body.append(fond);
  let fini = false;
  const retirer = () => {
    if (fini) return;
    fini = true;
    clearTimeout(minuteur);
    removeEventListener('popstate', reculer);
    if (ouvert === fermer) ouvert = null;
    fond.classList.add('ev-sort');
    setTimeout(() => fond.remove(), 420);
  };
  const fermer = () => retirer();
  const reculer = () => { if (performance.now() - debut > 700) retirer(); }; // la feuille d'envoi se referme par un retour
  const debut = performance.now();
  const minuteur = setTimeout(retirer, duree);
  addEventListener('popstate', reculer);
  fond.addEventListener('click', fermer);
  ouvert = fermer;
  menager(fond);
  return fond;
}
function pluieDeCoeurs(fond, n, depart, pas, l) {
  for (let i = 0; i < n; i++) {
    const c = coeur(fond, [30, 20, 24, 16, 26, 18, 22, 15, 20, 17, 24, 18][i], TEINTES[i % 3]);
    c.classList.add('ev-monte');
    c.style.left = `calc(50% + ${Math.round(([-0.42, 0.34, 0.02, -0.26, 0.2, 0.42, -0.5, -0.1, 0.1, -0.34, 0.27, 0.46][i]) * l)}px)`;
    variables(c, { t: `${(depart + i * pas).toFixed(2)}s`, monte: -(150 + (i % 4) * 46), dx: (i % 2 ? 1 : -1) * (10 + (i % 3) * 8), r: i % 2 ? '14deg' : '-14deg' });
  }
}

/**
 * La photo (ou la vidéo) quitte la page et se pose sur la tablette. depuis : où elle était à l'écran (DOMRect).
 * Rend false si rien n'est montré : à l'appelant de dire son petit mot.
 */
export function montrerEnvoi({ kind, image, texte = '', auteur = '', nom = '', nombre = 1, depuis }) {
  if (calme() || !image || document.visibilityState !== 'visible') return false;
  const phrase = noeud('ev-mots', null, kind === 'video' ? 'Vidéo envoyée' : nombre > 1 ? 'Photos envoyées' : 'Photo envoyée');
  noeud('ev-lu', phrase, ` à ${nom}`); // pour les lecteurs d'écran ; à l'œil, la tablette le dit
  const tab = tablette({ kind, image, texte, auteur });
  const court = dejaVue(kind);
  const fond = poser('ev-envoi', tab, phrase, court ? 4100 / VITE : 4100);
  const place = tab.querySelector('.ev-place');
  // Où elle se pose : mesuré sans l'animation d'entrée de la tablette.
  const l = tab.offsetWidth;
  const but = { x: tab.offsetLeft + 9 + place.offsetLeft, y: tab.offsetTop + 9 + place.offsetTop, w: place.offsetWidth, h: place.offsetHeight };
  const vole = noeud('ev-vole', fond);
  const dedans = noeud('ev-vole-image', vole);
  dedans.append(place.querySelector('img').cloneNode());
  Object.assign(vole.style, { left: `${but.x}px`, top: `${but.y}px`, width: `${but.w}px`, height: `${but.h}px` });
  const d = depuis?.width ? depuis : { left: innerWidth / 2 - 130, top: innerHeight * 0.16, width: 260, height: 300 };
  const taille = Math.max(0.6, Math.min(3, Math.max(d.width / but.w, d.height / but.h)));
  variables(vole, { fx: d.left + d.width / 2 - but.x - but.w / 2, fy: d.top + d.height / 2 - but.y - but.h / 2, fz: taille.toFixed(3) });
  if (court) fond.getAnimations?.({ subtree: true }).forEach((a) => { a.playbackRate = VITE; });
  else pluieDeCoeurs(fond, 9, 1.45, 0.09, l);
  return true;
}

/** « Mamie a adoré votre photo » : son cœur s'allume sur la tablette et monte jusqu'à vous. */
export function montrerAdore({ kind, image, texte = '', auteur = '', nom }) {
  if (calme() || !image || document.visibilityState !== 'visible') return false;
  const tab = tablette({ kind, image, texte, auteur, adore: true });
  const fond = poser('ev-adore', tab, noeud('ev-mots', null, `${nom} a adoré votre ${kind === 'video' ? 'vidéo' : 'photo'}`), 5200);
  const l = tab.offsetWidth;
  const aime = tab.querySelector('.ev-aime');
  const x = tab.offsetLeft + 9 + aime.offsetLeft + aime.offsetWidth / 2;
  const y = tab.offsetTop + 9 + aime.offsetTop + aime.offsetHeight / 2;
  const grand = coeur(fond, 120, '#ff3355');
  grand.classList.add('ev-grand');
  const cy = Math.max(74, tab.offsetTop - 84);
  grand.style.left = `${innerWidth / 2 - 60}px`;
  grand.style.top = `${cy - 55}px`;
  variables(grand, { gx: x - innerWidth / 2, gy: y - cy });
  pluieDeCoeurs(fond, 12, 2, 0.12, l);
  return true;
}

// ---------- Message ----------
/** De combien la bulle monte : du champ de saisie à sa place dans la conversation. */
export const hauteurMontee = (li, champ) => Math.min(320, Math.max(40, champ.getBoundingClientRect().top - li.getBoundingClientRect().top));
/** La bulle monte de dy px jusqu'à sa place ; age : depuis combien de temps elle est partie (carte remplacée en plein vol). */
export function monterBulle(li, dy, age, duree) {
  if (calme() || !li.isConnected || age >= duree) return;
  li.animate([{ opacity: 0, transform: `translateY(${dy}px) scale(.8)` }, { opacity: 1, offset: 0.15 }, { opacity: 1, transform: 'none' }],
    { duration: duree, delay: -age, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
}
/** Le tout premier message est arrivé : quelques cœurs s'échappent de la bulle. */
export function coeursBulle(li) {
  if (calme() || !li?.isConnected || document.visibilityState !== 'visible' || dejaVue('message')) return;
  const r = li.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  const hote = noeud('ev-libre', document.body);
  hote.setAttribute('aria-hidden', 'true');
  [24, 18, 20, 14].forEach((w, i) => {
    const c = coeur(hote, w, TEINTES[i % 3]);
    c.classList.add('ev-monte');
    c.style.left = `${r.right - [90, 54, 122, 72][i]}px`;
    c.style.top = `${r.top + 6}px`;
    variables(c, { t: `${i * 0.1}s`, monte: -(56 + i * 20), dx: (i % 2 ? 1 : -1) * 9, r: i % 2 ? '14deg' : '-14deg' });
  });
  setTimeout(() => hote.remove(), 2600);
}

// ---------- « J'adore » ----------
/**
 * Double toucher : le grand cœur bat au milieu de l'image, éclate en petits cœurs, puis va se poser sur la ligne
 * « ❤️ Vous ». cible() : cette ligne, cherchée au moment de partir (elle vient d'être écrite) ; absente, il s'efface.
 */
export function montrerCoeur(el, cible = () => null) {
  document.querySelector('.coeur-double')?.remove();
  const r = el.getBoundingClientRect();
  const milieu = (debut, fin, max) => (Math.max(0, debut) + Math.min(max, fin)) / 2; // de la partie visible
  const x = milieu(r.left, r.right, innerWidth);
  const y = milieu(r.top, r.bottom, innerHeight);
  const hote = noeud('coeur-double');
  hote.setAttribute('aria-hidden', 'true');
  hote.style.left = `${x}px`;
  hote.style.top = `${y}px`;
  const grand = coeur(hote, 132, '#ff3355');
  grand.classList.add('ev-battant');
  (document.fullscreenElement || document.body).append(hote);
  if (calme()) { setTimeout(() => hote.remove(), 900); return; }
  for (let i = 0; i < 10; i++) {
    const c = coeur(hote, [26, 18, 22, 15, 24, 17, 20, 14, 22, 16][i], TEINTES[i % 3]);
    c.classList.add('ev-eclat');
    const a = (i / 10) * 6.283 + 0.3;
    const loin = 118 + (i % 3) * 26;
    variables(c, { t: `${0.08 + i * 0.03}s`, dx: Math.cos(a) * loin, dy: Math.sin(a) * loin - 30, r: i % 2 ? '14deg' : '-14deg' });
  }
  setTimeout(() => {
    if (!hote.isConnected) return;
    const but = cible()?.getBoundingClientRect();
    const visible = but?.width && but.bottom > 0 && but.top < innerHeight - 60 && !document.fullscreenElement;
    const dx = visible ? but.left + but.width / 2 - x : 0;
    const dy = visible ? but.top + but.height / 2 - y : 0;
    const etapes = visible
      ? [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 46}px) scale(.56) rotate(-9deg)`, opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.15)`, opacity: 1 }]
      : [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.08)', opacity: 0 }];
    const vol = grand.animate(etapes, { duration: visible ? 800 : 350, easing: visible ? 'cubic-bezier(.6, 0, .35, 1)' : 'ease-in', fill: 'forwards' });
    vol.onfinish = () => { grand.style.visibility = 'hidden'; };
    setTimeout(() => hote.remove(), 850);
  }, 1150);
}
