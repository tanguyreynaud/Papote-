// Petites scènes des fenêtres « À faire » (Tanguy, 29/12 : « adapter dans le même sens passer au prélèvement, activer
// les notifs, etc. ») : un téléphone ou une tablette penchés qui montrent ce que la fenêtre propose, pas à pas.
// Chaque fonction rend un élément à poser dans la fenêtre (dialog, option « scene »). C'est un dessin : il est caché
// aux lecteurs d'écran, tout ce qu'il dit est aussi écrit dans la fenêtre.
// Fluidité (Tanguy : « ça va pas faire buguer les téléphones moyens ? ») : on ne bouge que la place, la taille et la
// transparence, une seule fois ; l'image finale est celle de la feuille de style (css/scenes.css), les animations n'en
// donnent que le départ. Téléphone qui peine, peu de mémoire ou « réduire les animations » : elle s'affiche fixe.

const SC = '/scenes/';
const propre = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const svg = (vb, corps, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="${vb}"><g stroke="none">${corps}</g></svg>`;
const trait = (vb, d, c, l) => `<svg viewBox="${vb}"><path d="${d}" style="fill:none;stroke:${c};stroke-width:${l}"/></svg>`;

const OK = trait('0 0 30 30', 'M7 16l6 6L24 9', '#fff', 5);
const PLUS = trait('0 0 30 30', 'M15 5v20M5 15h20', '#fff', 5);
const COEUR = svg('0 0 24 22', '<path d="M12 21.600C-4.500 11.400 1.600 0 7.600 0 9.900 0 11.300 1.300 12 2.700 12.700 1.300 14.100 0 16.400 0 22.400 0 28.500 11.400 12 21.600z" fill="currentColor"/>');
const COMBINE = svg('0 0 24 24', '<path d="M6.600 10.800a15 15 0 0 0 6.600 6.600l2.200-2.200a1 1 0 0 1 1-.25 11.400 11.400 0 0 0 3.600.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.500a1 1 0 0 1 1 1c0 1.250.2 2.450.57 3.570a1 1 0 0 1-.25 1.020z" fill="#fff"/>');
const PERSONNE = svg('0 0 24 24', '<circle cx="12" cy="8" r="4.500" fill="#fff"/><path d="M3.500 21c0-5 3.800-7.500 8.500-7.500s8.500 2.500 8.500 7.500z" fill="#fff"/>');
const BANQUE = svg('0 0 24 24', '<path d="M12 2 2 7.500V10h20V7.500zM4 11.500h3V18H4zM10.500 11.500h3V18h-3zM17 11.500h3V18h-3zM2 19.500h20V22H2z" fill="#4338ca"/>');
const PAPOTE = svg('0 0 44 44', '<rect width="44" height="44" rx="11" fill="#4f46e5"/><path d="M22 10c-8 0-13 4.700-13 10.800 0 3.400 1.700 6.200 4.500 8.100L12.600 34l6-2.600c1.100.2 2.200.3 3.400.3 8 0 13-4.800 13-10.900S30 10 22 10z" fill="#fff"/><path d="M22 27.500c-8-5.500-5.500-10.500-2.600-10.500 1.200 0 2.100.6 2.600 1.500.5-.9 1.400-1.500 2.600-1.500 2.900 0 5.400 5-2.600 10.500z" fill="#4f46e5"/>');
const SMS = svg('0 0 44 44', '<rect width="44" height="44" rx="11" fill="#15803d"/><path d="M22 11c-7 0-12 4.300-12 9.700 0 3 1.600 5.700 4.200 7.500L13 33l5.500-2.400c1.100.2 2.300.3 3.500.3 7 0 12-4.300 12-9.700S29 11 22 11z" fill="#fff"/>');
const CLOCHE = trait('0 0 24 24', 'M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 20.500a2.200 2.200 0 0 0 4 0', '#4f46e5', 2.2);
const PARTAGE = trait('0 0 24 24', 'M12 15V3M8 7l4-4 4 4M7 10.500H5V21h14V10.500h-2', '#4338ca', 2.2);
const MAISON = trait('0 0 24 24', 'M3 10.500 12 3l9 7.500M5 9v11h14V9M12 11v6M9.500 14.500 12 17l2.500-2.500', '#4338ca', 2.2);
const CURSEURS = '<svg viewBox="0 0 24 24"><g style="fill:none;stroke:#24212f;stroke-width:2.4"><path d="M3 7h9M18 7h3M3 17h3M12 17h9"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/></g></svg>';
const CADENAS = '<svg viewBox="0 0 24 24"><g style="fill:none;stroke:#24212f;stroke-width:2.4"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></g></svg>';

// Place et moment, en variables : x, y (px, dans un cadre de 362 de large), r (degrés), t (secondes).
const ou = (o) => Object.entries(o).map(([k, v]) => `--${k}:${v}${{ x: 'px', y: 'px', w: 'px', r: 'deg', t: 's', dx: 'px', dy: 'px', rx: 'px', ry: 'px', rr: 'deg' }[k] || ''}`).join(';');
const el = (cls, o, corps = '') => `<span class="sc-${cls}" style="${ou(o)}">${corps}</span>`;
const coeur = (x, y, w, r, t, c = '#ff4d74') => el('coeur', { x, y, w, r, t, c }, COEUR);
const image = (nom, cls = '', style = '') => `<img src="${SC}${nom}" alt="" class="${cls}"${style ? ` style="${style}"` : ''}>`;
const telephone = (x, y, r, w, corps, plus = {}) => el('tel', { x, y, r, w, ...plus }, `<span class="sc-ecran">${corps}</span>`);
const tablette = (x, y, r, w, corps, plus = {}) => el('tab', { x, y, r, w, ...plus }, `<span class="sc-ecran">${corps}</span>`);
const pastille = (x, y, w, t, dessin = OK, c = '#15803d') => el('past', { x, y, w, t, c }, dessin);
const doigt = (x, y, t) => el('doigt', { x, y, t });
const mot = (x, y, t, texte, cls = '') => el(`mot ${cls}`, { x, y, t }, `<i>${OK}</i>${propre(texte)}`);
const notif = (y, r, t, dessin, titre, texte) => el('notif', { y, r, t }, `${dessin}<span><b>${propre(titre)}</b>${propre(texte)}</span>`);
// Son visage s'il est connu, sinon son initiale (jamais le visage d'une autre personne avec son nom).
const initiale = (nom) => (String(nom || '').replace(/^(mamie|mamy|papi|papy|grand-m[eè]re|grand-p[eè]re)\s+/i, '').trim()[0] || '♥').toUpperCase();
const visage = (photo, nom, cls, o = {}) => (photo
  ? `<img src="${propre(photo)}" alt="" class="sc-visage ${cls}" style="${ou(o)}">`
  : `<span class="sc-visage sc-initiale ${cls}" style="${ou(o)}">${propre(initiale(nom))}</span>`);
const appel = (titre, qui, cls = '', t = 0) => `<span class="sc-appel ${cls}" style="--t:${t}s"><small>Appel entrant</small><b>${propre(titre)}</b>${qui}`
  + `<span class="sc-touches"><i>${COMBINE}</i><i>${COMBINE}</i></span></span>`;
const adresse = (dessin = '', signe = '') => `<span class="sc-barre">${dessin}<em>app.mapapote.fr</em><b>${signe}</b></span>`;

function scene(haut, html, cls = '') {
  const s = document.createElement('div');
  s.className = `sce${cls ? ` ${cls}` : ''}`;
  s.setAttribute('aria-hidden', 'true');
  s.style.setProperty('--h', `${haut}px`);
  s.innerHTML = `<div class="sce-cadre">${html}</div>`;
  menager(s);
  return s;
}

// Téléphone qui peine : si les images de l'animation arrivent trop lentement, la scène se pose tout de suite, finie.
const SACCADE_MS = 50;
export function menager(s) {
  if ((navigator.deviceMemory && navigator.deviceMemory <= 2) || navigator.connection?.saveData) { s.classList.add('fixe'); return; }
  let avant = 0;
  let lentes = 0;
  let vues = 0;
  const tour = (t) => {
    if (!s.isConnected) { if (!vues && !avant) { avant = 0; if (essais++ < 30) requestAnimationFrame(tour); } return; }
    // Les deux premières images portent l'ouverture de la fenêtre elle-même.
    if (avant && ++vues > 2 && t - avant > SACCADE_MS) lentes += 1;
    avant = t;
    if (lentes >= 4) { s.classList.add('fixe'); return; }
    if (vues < 180) requestAnimationFrame(tour);
  };
  let essais = 0;
  requestAnimationFrame(tour);
}

/**
 * « Installer Papote ». ou : 'haut' | 'bas' (où est le bouton du navigateur), signe : '⋮', '☰' ou 'partage',
 * ligne : ce qu'on choisit dans son menu ; ligne vide : le lien copié, à ouvrir ailleurs.
 */
export function sceneInstaller({ place = 'haut', signe = '⋮', ligne = 'Ajouter à l\'écran d\'accueil' } = {}) {
  const bas = place === 'bas';
  const dessin = signe === 'partage' ? PARTAGE : propre(signe);
  const icones = `<span class="sc-bureau" style="--t:3.5s"><span>${'<i></i>'.repeat(5)}<i class="sc-papote">${image('../icons/icon-192.png')}<small>Papote</small></i>${'<i></i>'.repeat(6)}</span></span>`;
  const menu = ligne
    ? `<span class="sc-menu" style="--t:1.7s"><em style="width:50%"></em><strong>${MAISON}${propre(ligne)}</strong><em style="width:66%"></em></span>`
    : el('mot', { x: 62, y: bas ? 0 : 74, t: 1.7 }, `<i>${OK}</i>Lien copié`);
  // Au milieu pour le bouton Partager de Safari, au bout de la barre sinon.
  const milieu = bas && signe === 'partage';
  const barre = bas ? `<span class="sc-barre bas${milieu ? ' milieu' : ''}"><b>${dessin}</b></span>` : adresse('', dessin);
  const corps = `${image('accueil.jpg', bas ? 'sc-fond' : 'sc-fond sous-barre')}${barre}`
    + `${ligne ? doigt(milieu ? 141 : 262, bas ? 588 : 34, 1.2) : ''}${menu}${ligne ? doigt(190, bas ? 506 : 112, 2.6) : ''}${icones}`;
  return scene(236, telephone(32, bas ? -400 : 16, bas ? 4 : -4, 298, corps)
    + coeur(316, 28, 34, 14, 4.3) + coeur(8, 146, 24, -14, 4.5, '#ff8aa5'), bas ? 'par-le-bas' : '');
}

/** Un proche veut entrer dans la famille : la photo qu'il enverra arrive sur la tablette, son visage à côté. */
export function sceneDemande({ nom, photo }) {
  return scene(236, tablette(38, 14, -4, 306, `${image('plage.jpg')}<span class="sc-suite" style="--t:2.6s">${image('pluie.jpg')}<em>${propre(nom)}, aujourd'hui</em></span>`)
    + visage(photo, nom, 'rond', { x: 14, y: 126, t: 1.4 }) + pastille(78, 184, 38, 2.2, PLUS, '#4f46e5')
    + coeur(312, 4, 34, 14, 3) + coeur(330, 186, 22, -12, 3.2, '#ff8aa5'));
}

/** « Confirmez votre numéro » : le téléphone sonne, c'est le proche. */
export function sceneNumero({ nom, photo }) {
  return scene(270, telephone(58, 10, 6, 246, appel(nom, visage(photo, nom, 'grand')))
    + coeur(22, 60, 40, -14, 1.6) + coeur(316, 118, 26, 14, 1.8, '#ff8aa5'));
}

/** « Tapez le code » : un SMS de Papote arrive. Jamais de code dans l'image (Tanguy, 29/12 : « perturbant »). */
export function sceneCode() {
  return scene(216, telephone(56, 18, -6, 250, '<span class="sc-verrou"><b>10:30</b></span>')
    + notif(118, 3, 1.2, SMS, 'Papote', 'Nouveau SMS') + coeur(318, 50, 32, 14, 1.9));
}

/** « Reconnaissez ses appels » : le numéro inconnu devient son nom. */
export function sceneContact({ nom, photo, tel }) {
  return scene(270, telephone(56, 10, -5, 248, appel(tel, `<span class="sc-visage grand">${PERSONNE}</span>`) + appel(nom, visage(photo, nom, 'grand'), 'dessus', 2.2))
    + coeur(312, 48, 38, 14, 2.9) + coeur(20, 126, 26, -14, 3.1, '#ff8aa5'));
}

/** « Ajoutez votre photo » : la place vide sur la tablette se remplit. */
export function scenePhoto() {
  return scene(312, tablette(24, 106, 4, 314, `${image('qui-0.jpg')}<span class="sc-suite" style="--t:2.6s">${image('qui-1.jpg')}</span>`, { t: 0.7 })
    + `<span class="sc-visage portrait" style="--x:128px;--y:6px;--t:.3s">${PERSONNE}${image('visage.jpg')}</span>`
    + coeur(62, 34, 34, -14, 2.7) + coeur(270, 20, 24, 14, 2.9, '#ff8aa5'));
}

/** « Activez les notifications ». par : 'adresse' (navigateur), 'icone' (appli installée) ou 'reglages' (téléphone). */
export function sceneNotifs({ nom, par = 'adresse', chrome = true }) {
  const interrupteur = `<p>${CLOCHE}Notifications<i class="sc-inter" style="--t:2.9s"></i></p>`;
  const debut = {
    adresse: `${image('accueil.jpg', 'sc-fond sous-barre')}${adresse(chrome ? CURSEURS : CADENAS, '⋮')}${doigt(32, 34, 1.2)}`,
    icone: `<span class="sc-bureau la"><span>${'<i></i>'.repeat(1)}<i class="sc-papote">${image('../icons/icon-192.png')}</i>${'<i></i>'.repeat(10)}</span></span>${doigt(108, 74, 1.2)}`,
    reglages: '<span class="sc-reglages"><b>Réglages</b><em></em><em></em><em></em><em></em></span>',
  }[par];
  const titre = par === 'adresse' ? 'Autorisations' : 'Papote';
  return scene(246, telephone(32, 14, 4, 298, `${debut}<span class="sc-panneau" style="--t:1.7s"><b>${titre}</b>${interrupteur}</span>${doigt(238, par === 'adresse' ? 104 : 144, 2.4)}`, {})
    + notif(158, -3, 4, PAPOTE, `${nom} vous appelle`, 'Touchez pour répondre') + coeur(8, 56, 30, -14, 4.5), par);
}

const carteBancaire = (o, date = '', cercle = false) => el('cb', o, `<b>CB</b><i></i><em>•••• •••• ••••</em>${date
  ? `<strong>Fin ${propre(date)}</strong>` : ''}${date && cercle ? '<svg class="sc-cercle" viewBox="0 0 112 40"><path d="M96 9C70-1 22 0 8 13c-13 13 18 24 52 22 32-2 48-12 42-22-4-7-22-10-40-10"/></svg>' : ''}`);
const rib = (o) => el('rib', o, `<b>${BANQUE}RIB</b><em style="width:62%"></em><small>IBAN</small><strong>FR76 •••• •••• ••••</strong><em style="width:84%"></em>`);

/** « Plus jamais de souci de carte » : la carte recule, le RIB arrive, les mois se cochent. mois : trois noms. */
export function scenePrelevement({ mois }) {
  return scene(240, carteBancaire({ x: 28, y: 20, r: -13, rx: 34, ry: 14, rr: 8, t: 0.2 }) + rib({ x: 84, y: 56, r: 4, t: 1.6 })
    + mot(12, 172, 2.6, mois[0]) + mot(126, 190, 3, mois[1]) + mot(236, 172, 3.4, mois[2]));
}

/** Après un paiement réglé : le merci d'abord, puis le RIB pour la suite. */
export function scenePaiementRegle() {
  return scene(240, carteBancaire({ x: 18, y: 20, r: -11, rx: 44, ry: 20, rr: 6, t: 0.2 }) + mot(14, 6, 1.1, 'Paiement réglé', 'gros')
    + rib({ x: 92, y: 66, r: 5, t: 2.2 }) + coeur(300, 18, 34, 14, 3.1) + coeur(24, 190, 24, -14, 3.3, '#ff8aa5'));
}

/** Carte qui expire : sa vraie date de fin (« AAAA-MM », notée par Stripe) entourée en rouge ; inconnue : sans date. */
export function sceneCarteExpire({ fin }) {
  const m = /^\d\d(\d\d)-(\d\d)$/.exec(fin || '');
  return scene(256, carteBancaire({ x: 16, y: 14, r: -9, rx: 46, ry: 24, rr: 4, t: 0.2 }, m ? `${m[2]}/${m[1]}` : '', true)
    + rib({ x: 142, y: 94, r: 5, t: 2.5, w: 206 }) + pastille(302, 74, 52, 3.4));
}

// ---------- Les cartes « À faire » de l'accueil : la même histoire, en tout petit ----------

const petit = (cls, o, corps = '') => `<span class="cs-${cls}" style="${ou(o)}">${corps}</span>`;
const petitVisage = (photo, nom, cls, o = {}) => (photo ? `<img src="${propre(photo)}" alt="" class="cs-visage ${cls}" style="${ou(o)}">`
  : `<span class="cs-visage ${cls}" style="${ou(o)}">${propre(initiale(nom))}</span>`);
const petitePast = (x, y, w, t, c, dessin) => petit('past', { x, y, w, t, c }, dessin);
const petitAppel = (d, x, r) => petit('tel', { x, y: 12, r }, `<span class="cs-ecran"><span class="cs-appel">${petitVisage(d.photo, d.nom, 'centre')}<b>${propre(d.nom)}</b></span></span>`);
const petiteTablette = (nom, x, y, r) => petit('tab', { x, y, r }, image(nom));
const petiteCarte = (x, y, r, corps = '') => petit('cb', { x, y, r }, `<b>CB</b><i></i><em></em>${corps}`);
const CLOCHE_BLANCHE = trait('0 0 24 24', 'M18 9a6 6 0 0 0-12 0c0 6-3 7-3 7h18s-3-1-3-7M10 20a2.200 2.200 0 0 0 4 0', '#fff', 2.6);
const petitCoeur = (x, y, r) => petit('coeur', { x, y, r }, COEUR);

// d : { nom, photo } du proche de la tablette ; { qui, visage } de la personne qui demande ; fin (« AAAA-MM »).
const CARTES = {
  installer: () => petit('tel', { x: 34, y: 12, r: 8 }, `<span class="cs-ecran"><span class="cs-grille">${'<i></i>'.repeat(4)}<i>${image('../icons/icon-192.png')}</i>${'<i></i>'.repeat(4)}</span></span>`),
  demande: (d) => petiteTablette('plage.jpg', 14, 14, -5) + petitVisage(d.visage, d.qui, 'rond', { x: 2, y: 42 }) + petitePast(38, 64, 24, 1.1, '#15803d', PLUS),
  numero: (d) => petitAppel(d, 40, 7) + petitePast(18, 52, 32, 0.9, '#15803d', COMBINE) + petitCoeur(108, 10, 14),
  code: () => petit('tel', { x: 42, y: 14, r: -6 }, '<span class="cs-ecran"></span>') + petit('sms', { x: 26, y: 38, r: -3 }, `${SMS}1 SMS`),
  contact: (d) => petit('fiche', { x: 26, y: 14, r: 5 }, `${petitVisage(d.photo, d.nom, 'centre')}<b>${propre(d.nom)}</b>`) + petitePast(98, 22, 30, 0.9, '#15803d', COMBINE) + petitCoeur(10, 14, -14),
  pause: (d) => petitAppel(d, 32, -7) + petitePast(86, 20, 32, 0.9, '#dc2626', CLOCHE_BLANCHE),
  photo: () => petiteTablette('qui-0.jpg', 14, 24, 4) + petitePast(20, 10, 44, 0.7, '#4f46e5', PERSONNE) + petitePast(50, 38, 22, 1.1, '#15803d', PLUS),
  carte: () => petiteCarte(18, 18, -6) + petitePast(92, 54, 28, 0.9, '#15803d', PLUS),
  prelevement: () => petiteCarte(6, 8, -9) + petit('rib', { x: 34, y: 26, r: 5 }, '<b>RIB</b><em></em><em style="width:70%"></em>') + petitePast(100, 60, 26, 1.2, '#15803d', OK),
  expire: (d) => {
    const m = /^\d\d(\d\d)-(\d\d)$/.exec(d.fin || '');
    return petiteCarte(18, 18, -6, m ? `<strong>${m[2]}/${m[1]}</strong><svg class="cs-cercle" viewBox="0 0 112 40" preserveAspectRatio="none"><path d="M96 9C70-1 22 0 8 13c-13 13 18 24 52 22 32-2 48-12 42-22-4-7-22-10-40-10"/></svg>` : '')
      + (m ? '' : petitePast(92, 54, 28, 0.9, '#dc2626', trait('0 0 30 30', 'M15 6v11M15 24v.2', '#fff', 5)));
  },
};
const dejaJouees = new Set(); // une carte joue une fois par ouverture de l'appli
let regard = null;

/** Pose (ou met à jour) la petite scène d'une carte de l'accueil. Rien ne bouge si elle n'a pas changé. */
export function habillerCarte(carte, sorte, d = {}) {
  const html = CARTES[sorte](d);
  let s = carte.querySelector(':scope > .af-scene');
  if (s && s.papoteHtml === html) return;
  if (!s) {
    s = document.createElement('span');
    s.className = 'af-scene';
    s.setAttribute('aria-hidden', 'true');
    carte.append(s);
  }
  s.papoteHtml = html;
  s.innerHTML = html;
  const cle = `${carte.id} ${sorte}`;
  s.classList.toggle('fixe', dejaJouees.has(cle));
  if (dejaJouees.has(cle) || !window.IntersectionObserver) return;
  s.classList.add('attend');
  regard ||= new IntersectionObserver((vues) => {
    for (const v of vues) {
      if (!v.isIntersecting) continue;
      regard.unobserve(v.target);
      const e = v.target.querySelector(':scope > .af-scene');
      if (!e) continue;
      e.classList.remove('attend');
      dejaJouees.add(v.target.papoteCle);
      menager(e);
    }
  }, { threshold: 0.5 });
  carte.papoteCle = cle;
  regard.observe(carte);
}
