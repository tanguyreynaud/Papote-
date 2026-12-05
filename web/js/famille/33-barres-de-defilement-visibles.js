// famille.js, chapitre 33 : Barres de défilement visibles
import { $ } from './00-debut.js';
import { fixerDessinerCases } from './etat.js';

// ---------- Barres de défilement visibles ----------
// Le téléphone cache sa barre : on en dessine une (rail clair, curseur indigo) sur les listes
// qui peuvent dépasser, comme sur la tablette.
function barreDefilement(el) {
  const wrap = document.createElement('div');
  wrap.className = `defil${el.classList.contains('sheet-body') ? ' defil-sheet' : ''}`;
  el.parentNode.insertBefore(wrap, el);
  wrap.append(el);
  el.classList.add('defil-zone');
  const rail = document.createElement('div');
  rail.className = 'defil-rail';
  rail.innerHTML = '<span></span>';
  wrap.append(rail);
  const pouce = rail.firstChild;
  const maj = () => {
    const { scrollHeight: h, clientHeight: c, scrollTop: t } = el;
    rail.hidden = h <= c + 2;
    if (rail.hidden) return;
    const H = rail.clientHeight;
    const ph = Math.max(28, (H * c) / h);
    pouce.style.height = `${ph}px`;
    pouce.style.transform = `translateY(${((H - ph) * t) / (h - c)}px)`;
  };
  el.addEventListener('scroll', maj, { passive: true });
  new ResizeObserver(maj).observe(el);
  new MutationObserver(maj).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  maj();
}
['wifi-list', 'logs', 'form-post', 'form-reminder'].forEach((id) => barreDefilement($(id)));
barreDefilement(document.querySelector('#sheet-wifi .sheet-body'));

// Gros caractères du téléphone (revue du 28/11) : si un mot des cases de l'accueil ne tient plus à côté de son icône
// (« Messages » sortait de l'écran dès +30 % sur un petit Android), l'icône passe au-dessus du mot. Rien ne change
// tant que tout tient.
{
  const cases = document.querySelector('#view-home .tiles');
  const mesurer = () => {
    if (!cases || !cases.clientWidth) return;
    cases.classList.remove('serre');
    const bord = cases.getBoundingClientRect().right + 1;
    const deborde = cases.scrollWidth > cases.clientWidth + 1
      || [...cases.children].some((c) => c.getBoundingClientRect().right > bord || c.scrollWidth > c.clientWidth + 1);
    cases.classList.toggle('serre', deborde);
  };
  // Les cases prennent la place qui reste sur l'accueil (Tanguy, 04/12 ; famille.css, « .souple ») : leur dessin suit
  // la hauteur des trois rangées. Réglé tout de suite, avant que l'écran soit peint : rien ne change à l'œil après coup.
  const dessiner = () => {
    const h = cases.clientHeight;
    cases.classList.toggle('cases-hautes', h >= 310);
    cases.classList.toggle('cases-moyennes', h >= 250 && h < 310);
  };
  if (cases && window.ResizeObserver) {
    let prevu = 0;
    cases.classList.add('souple');
    fixerDessinerCases(dessiner);
    new ResizeObserver(() => { dessiner(); cancelAnimationFrame(prevu); prevu = requestAnimationFrame(mesurer); }).observe(cases);
    document.fonts?.ready.then(mesurer);
  }
}

// Rien de brusque (02/12) : une fenêtre du bas dont le contenu grandit ou rétrécit (photos choisies, « Chaque
// semaine », une erreur) glisse à sa nouvelle place au lieu de faire sauter son haut d'un coup. Rien n'attend la fin
// du mouvement. Pas à l'ouverture (elle arrive déjà en glissant), ni quand c'est l'écran qui change (clavier).
// La fenêtre est déplacée (transform), jamais redimensionnée : changer la taille de ce qu'on observe ici déclenchait
// sur iPhone l'erreur « ResizeObserver loop completed with undelivered notifications » (CI du lot, 02/12).
if (window.ResizeObserver) document.querySelectorAll('.sheet-body').forEach((el) => {
  let hauteur = 0; let ecran = window.innerHeight; let anim = null;
  new ResizeObserver(() => {
    const avant = hauteur; const memeEcran = ecran === window.innerHeight;
    hauteur = el.offsetHeight; ecran = window.innerHeight;
    const ecart = hauteur - avant;
    if (!avant || !hauteur || !memeEcran || Math.abs(ecart) < 4 || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Elle grandit : elle part de sa place d'avant (plus bas) et monte. Elle rétrécit : elle descend, et une bande
    // de sa couleur garde le bas de l'écran rempli pendant le mouvement.
    // Le contenu change encore pendant le mouvement (les photos choisies arrivent en deux temps) : on repart de là
    // où la fenêtre se trouve à l'instant.
    let depart = ecart;
    if (anim && anim.playState === 'running') { depart += new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 || 0; anim.cancel(); }
    const bande = depart < 0 ? { boxShadow: `0 ${-depart}px 0 0 var(--surface)` } : {};
    anim = el.animate([{ transform: `translateY(${depart}px)`, ...bande }, { transform: 'translateY(0)', ...bande }], { duration: 220, easing: 'ease-out' });
  }).observe(el);
});
