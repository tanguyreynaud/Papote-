// Premiers pas illustrés (Tanguy, 29 et 30/12 : « ça devrait faire plus chaleur… il n'y a jamais d'image, rien ») :
// bienvenue, connexion, invitation, « Vos informations » en une question par page, configurer, petit guide, colis.
// Chaque page = un titre, une grande scène penchée qui raconte la page, un gros bouton (css/premiers-pas.css).
// Même règle que js/scenes.js : la feuille de style donne l'image FINIE, les animations n'en donnent que le départ,
// une seule fois par page ; on ne bouge que la place, la taille et la transparence. Téléphone qui peine ou « réduire
// les animations » : l'image s'affiche finie. Une scène est un dessin : cachée aux lecteurs d'écran.
import { menager } from './scenes.js';

const IMG = '/scenes/';
export const propre = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const deQui = (nom) => (/^[aeiouyàâäéèêëîïôöùûüh]/i.test(nom || '') ? `d'${nom}` : `de ${nom}`);
export const initialeDe = (nom) => (String(nom || '').replace(/^(mamie|mamy|papi|papy|grand-m[eè]re|grand-p[eè]re)\s+/i, '').trim()[0] || '♥').toUpperCase();

const LOGO = 'M22 10c-8 0-13 4.700-13 10.800 0 3.400 1.700 6.200 4.500 8.100L12.600 34l6-2.600c1.100.2 2.200.3 3.400.3 8 0 13-4.800 13-10.900S30 10 22 10z';
const LOGO_COEUR = 'M22 27.500c-8-5.500-5.500-10.500-2.600-10.500 1.200 0 2.100.6 2.600 1.500.5-.9 1.400-1.500 2.600-1.500 2.900 0 5.400 5-2.600 10.500z';
export const PAPOTE = `<svg viewBox="0 0 44 44"><rect width="44" height="44" rx="11" fill="#4f46e5"/><path d="${LOGO}" fill="#fff"/><path d="${LOGO_COEUR}" fill="#4f46e5"/></svg>`;
const COURRIER = '<svg viewBox="0 0 44 44"><rect width="44" height="44" rx="11" fill="#4f46e5"/><rect x="10" y="13" width="24" height="18" rx="4" fill="#fff"/><path d="m12 17 8.300 6.200q1.700 1.200 3.400 0L32 17" fill="none" stroke="#4f46e5" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SMS = '<svg viewBox="0 0 44 44"><rect width="44" height="44" rx="11" fill="#15803d"/><path d="M22 11c-7 0-12 4.300-12 9.700 0 3 1.600 5.700 4.200 7.500L13 33l5.500-2.400c1.100.2 2.300.3 3.500.3 7 0 12-4.300 12-9.700S29 11 22 11z" fill="#fff"/></svg>';
const MEL = '<svg viewBox="0 0 44 44"><rect width="44" height="44" rx="11" fill="#5b52ee"/><path d="M10 14h24v17H10z" fill="#fff"/><path d="m10.500 15 11.500 9 11.500-9" fill="none" stroke="#5b52ee" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const COEUR = '<svg viewBox="0 0 24 22"><path fill="currentColor" d="M12 21.600C-4.500 11.400 1.600 0 7.600 0 9.900 0 11.300 1.300 12 2.700 12.700 1.300 14.100 0 16.400 0 22.400 0 28.500 11.400 12 21.600z"/></svg>';
const COMBINE = '<svg viewBox="0 0 24 24"><path d="M6.600 10.800a15 15 0 0 0 6.600 6.600l2.200-2.200a1 1 0 0 1 1-.25 11.400 11.400 0 0 0 3.600.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.500a1 1 0 0 1 1 1c0 1.250.2 2.450.57 3.570a1 1 0 0 1-.25 1.020z" fill="#fff"/></svg>';
const PERSONNE = '<svg viewBox="0 0 24 24"><g fill="#fff"><circle cx="12" cy="8" r="4.500"/><path d="M3.500 21c0-5 3.800-7.500 8.500-7.500s8.500 2.500 8.500 7.500z"/></g></svg>';
const COCHE = '<svg viewBox="0 0 30 30"><path d="M7 16l6 6L24 9" class="pp-trait" style="stroke-width:4.5"/></svg>';
const CAMERA = '<svg viewBox="0 0 24 24"><g class="pp-trait"><rect x="2.500" y="6" width="13" height="12" rx="3"/><path d="M15.500 10.500 21.500 7v10l-6-3.500"/></g></svg>';
const MICRO = '<svg viewBox="0 0 24 24"><g class="pp-trait"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/></g></svg>';

// ---------- Morceaux. x, y dans un cadre de 390 px de large ; r en degrés ; t en secondes ----------
const UNITES = { x: 'px', y: 'px', w: 'px', h: 'px', r: 'deg', t: 's', dx: 'px', dy: 'px', r0: 'deg' };
const ou = (o) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `--${k}:${v}${UNITES[k] || ''}`).join(';');
const el = (cls, o, corps = '') => `<span class="pp-${cls}" style="${ou(o)}">${corps}</span>`;
const image = (nom, cls = '', style = '') => `<img src="${IMG}${nom}.jpg" alt=""${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}>`;
const suite = (nom, t) => image(nom, 'pp-suite', `--t:${t}s`);
const telephone = (corps, x, y, r, t = 0.45, plus = {}) => el('tel', { x, y, r, t, dy: 420, ...plus }, `<span class="pp-ecran">${corps}</span>`);
const tablette = (corps, x, y, r, t = 1.1, plus = {}) => el('tab', { x, y, r, t, ...plus }, `<span class="pp-ecran">${corps}</span>`);
const ROSE = '#ff4d74'; const PALE = '#ff8aa5'; const VIOLET = '#8b83ff';
const coeur = (x, y, w, r, t, c = ROSE) => el('coeur', { x, y, w, r, t, c }, COEUR);
const envole = (x, y, w, r, t, c, dx) => el('coeur pp-vole', { x, y, w, r, t, c, dx }, COEUR);
export const envol = (x, y, t) => envole(x, y, 26, -14, t, ROSE, -34) + envole(x + 34, y + 8, 20, 12, t + 0.35, PALE, 22)
  + envole(x + 14, y - 4, 16, -6, t + 0.7, VIOLET, -8) + envole(x + 52, y, 22, 16, t + 1.05, ROSE, 40);
// Flèche dessinée à la main, comme sur le site (Tanguy, 30/12 : « ça manque un peu de flèches ») : elle mène l'œil d'un
// bout de l'histoire à l'autre. tr : la courbe ; po : la pointe. Elle pousse depuis son départ (ox, oy).
const fleche = (x, y, w, h, t, tr, po, ox = '0%', oy = '0%') => el('fleche', { x, y, w, t, ox, oy }, `<svg viewBox="0 0 ${w} ${h}"><path d="${tr}"/><path d="${po}"/></svg>`);
const notif = (y, r, t, dessin, titre, texte = '') => el('notif', { y, r, t }, `${dessin}<span><b>${propre(titre)}</b>${propre(texte)}</span>`);
const rond = (x, y, t, dessin, c = '#4f46e5') => el('rond', { x, y, t, c }, dessin);
const visage = (photo, nom) => (photo ? `<img class="pp-visage" src="${propre(photo)}" alt="">` : `<span class="pp-visage">${propre(initialeDe(nom))}</span>`);
const appel = (titre, qui, cls = '', t = 0) => `<span class="pp-appel ${cls}" style="--t:${t}s"><small>Appel entrant</small><b>${propre(titre)}</b>${qui}<span class="pp-touches"><i>${COMBINE}</i><i>${COMBINE}</i></span></span>`;
const tirage = (src, x, y, r, t, dx, dy, w = 112, pl = 2) => el('tirage', { x, y, r, t, dx, dy, w, pl }, `<img src="${propre(src)}" alt="">`);

// Une partie de la scène montrée seulement pour une réponse : elle paraît ou s'efface quand on change d'avis.
const si = (etat, corps) => `<span class="pp-si" data-si="${etat}">${corps}</span>`;
const heure = (x, y, t, dessin, quoi, texte) => el('heure', { x, y, t }, `${dessin}<b data-heure="${quoi}">${propre(texte)}</b>`);
const ONDES = '<svg viewBox="0 0 60 130">' + ['M44 46a28 28 0 0 0 0 38', 'M30 32a48 48 0 0 0 0 66', 'M16 18a68 68 0 0 0 0 94'].map((d) => `<path d="${d}"/>`).join('') + '</svg>';
const HAUT_PARLEUR = '<svg viewBox="0 0 24 24"><path d="M3 9.500v5h3.500L12 19V5L6.500 9.500z" fill="#4f46e5"/><path d="M15 9a4.200 4.200 0 0 1 0 6M17.500 6.500a7.800 7.800 0 0 1 0 11" fill="none" stroke="#4f46e5" stroke-width="2" stroke-linecap="round"/></svg>';
const LUNE = '<svg viewBox="0 0 24 24"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" fill="#6d64f5"/></svg>';
const SOLEIL = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#f59e0b"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300 19 19M5 19l1.700-1.700M17.300 6.700 19 5" fill="none" stroke="#f59e0b" stroke-width="2.200" stroke-linecap="round"/></svg>';

const CARTON = 'fill="#e0b485"';
const LOGO_COLIS = (tr) => `<g transform="${tr}"><rect width="38" height="38" rx="10" fill="#4f46e5"/><g transform="translate(2.500 2.500) scale(.75)"><path d="${LOGO}" fill="#fff"/><path d="${LOGO_COEUR}" fill="#4f46e5"/></g></g>`;
const COLIS = `<path d="M30 0h140l22 44H8z" fill="#f0d0aa"/><path d="M8 44h184l-7 112a9 9 0 0 1-9 9H24a9 9 0 0 1-9-9z" fill="#d6a676"/><path d="M8 44h184l-.5 7H8.500z" fill="#b98753" opacity=".45"/><path d="M89 0h22v84H89z" fill="#fbeeda"/>${LOGO_COLIS('translate(34 96) scale(1.150)')}`;
const ROUE = '<svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="25" fill="#24212f"/><circle cx="25" cy="25" r="12" fill="#e9e5f3"/><path d="M25 15v20M15 25h20" stroke="#8f89a3" stroke-width="3"/></svg>';
const CAMION = `<svg viewBox="0 0 290 230"><g stroke="#b9b1dd" stroke-width="5" stroke-linecap="round"><path d="M0 98h16M0 128h12M0 158h14"/></g><g transform="translate(34 30) scale(.86)">${COLIS}</g><path d="M22 172h176v24H30a8 8 0 0 1-8-8z" fill="#3730a3"/><path d="M198 92h34c8 0 13 3 17 10l19 34c4 6 6 10 6 18v34a8 8 0 0 1-8 8h-68z" fill="#5b52ee"/><path d="M212 106h18c4 0 7 2 9 5l14 27h-41z" fill="#dff1ff"/><path d="M264 164h10v12h-10z" fill="#fde047"/></svg>`;
const MAISON = '<svg viewBox="0 0 108 152"><path d="M10 62 54 22l44 40v86H10z" fill="#f1eefe"/><path d="M0 66 54 14l54 52" fill="none" stroke="#4f46e5" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 148v-40a12 12 0 0 1 24 0v40z" fill="#c9c4e6"/><path d="M54 90c-15-10-10-20-5-20 2.400 0 4 1.200 5 3 1-1.800 2.600-3 5-3 5 0 10 10-5 20z" fill="#ff4d6d"/></svg>';
const BOITE_DOS = '<svg viewBox="-40 0 400 270"><path d="M42 62h236l-20-50H62z" fill="#edc9a0"/><path d="M62 12h196l3 8H59z" fill="#f6dcbc"/><path d="M42 62h236l22 38H20z" fill="#8f6137"/><path d="M20 100 42 62-14 38-38 78z" fill="#e3b98b"/><path d="M300 100 278 62l56-24 24 40z" fill="#d9ab7a"/></svg>';
const BOITE_FACE = `<svg viewBox="-40 0 400 270"><path d="M20 100h280l-10 158a10 10 0 0 1-10 9H40a10 10 0 0 1-10-9z" ${CARTON}/><path d="M20 100h280l12 36H8z" fill="#efcda6"/><path d="M8 136h304l-1 5H9z" fill="#b98753" opacity=".5"/><path d="M146 136h28v131h-28z" fill="#f3dcc0" opacity=".55"/>${LOGO_COLIS('translate(48 158)')}</svg>`;
const ENV_DOS = '<svg viewBox="0 0 300 208"><path d="M6 92 150 6 294 92 150 190z" fill="#4338ca"/><path d="M0 92h300v104H0z" fill="#3730a3"/></svg>';
const ENV_FACE = '<svg viewBox="0 0 300 208"><path d="M0 96 150 190 300 96v96a16 16 0 0 1-16 16H16a16 16 0 0 1-16-16z" fill="#5b52ee"/><path d="M2 202 128 118q22-15 44 0l126 84a16 16 0 0 1-14 6H16a16 16 0 0 1-14-6z" fill="#6d64f5"/><path d="M150 186c-30-19-19-40-9.500-40 4.700 0 7.900 2.400 9.500 5.700 1.600-3.300 4.800-5.700 9.500-5.700 9.500 0 20.500 21-9.500 40z" fill="#fff"/></svg>';
const AVION = '<svg viewBox="0 0 92 92"><path d="M6 44 86 8 62 82 42 56z" fill="#6d64f5"/><path d="M86 8 42 56l2 24 12-13z" fill="#3730a3"/><path d="M6 44 86 8 42 56z" fill="#8b83ff"/></svg>';
const LETTRE = '<svg viewBox="0 0 112 86"><rect width="112" height="86" rx="16" fill="#6d64f5"/><path d="M6 12 47 47q9 8 18 0L106 12" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CORPS_CADENAS = '<svg viewBox="0 0 104 70"><rect x="8" width="88" height="66" rx="20" fill="#5b52ee"/><path d="M52 50c-22-14-14-30-7-30 3.500 0 5.800 1.800 7 4.200 1.200-2.400 3.500-4.200 7-4.200 7 0 15 16-7 30z" fill="#fff"/></svg>';
const ANSE = '<svg viewBox="0 0 104 70"><path d="M26 64V38a26 26 0 0 1 52 0v26" fill="none" stroke="#c9c4e6" stroke-width="13" stroke-linecap="round"/></svg>';

const verrou = '<span class="pp-verrou"><b>10:30</b></span>';
const telSms = (y, t) => telephone(verrou, 76, y, -6, 0.7) + notif(y + 130, 3, t, SMS, 'Papote', 'Nouveau SMS');
const accueils = (t0 = 2.2) => image('tab-flaque') + suite('plage', t0) + suite('pluie', t0 + 1.1) + suite('tab-repas', t0 + 2.2);

// ---------- Les scènes : [hauteur utile, dessin(d)] ----------
const SCENES = {
  bienvenue: [330, () => telephone(image('tel-album'), 56, 34, 0, 0.35, { w: 278 }) + coeur(322, 22, 38, 14, 3.2) + coeur(22, 164, 28, -14, 3.4, PALE)
    + envol(250, 90, 3.3) + notif(84, 0, 2, PAPOTE, 'Mamie a vu votre photo', 'à l\'instant')],
  connexion: [260, () => telephone(image('tel-album') + image('tel-flou', 'pp-net'), 92, 34, 6)
    + el('cadenas', { x: 118, y: 100, t: 1 }, `<i>${ANSE}</i><i>${CORPS_CADENAS}</i>`)],
  mail: [340, () => telephone(image('tel-mail'), 78, 24, -6, 0.45, { w: 284 }) + el('doigt', { x: 196, y: 226, t: 2.8 })
    + el('objet', { x: 10, y: 262, w: 104, r: -10, t: 1.3, dx: -190, dy: 60, pl: 4 }, LETTRE)
    + fleche(18, 128, 62, 120, 2.2, 'M24 116C2 78 8 34 52 18', 'M30 6 54 17 40 40', '40%', '100%')],
  // Appli : l'e-mail porte un code, pas de bouton à toucher. Aucun chiffre dans l'image (Tanguy, 29/12).
  mailcode: [270, () => telephone(verrou, 76, 20, -6, 0.7) + notif(150, 3, 1.3, MEL, 'Papote', 'Nouvel e-mail')],
  invitation: [400, (d) => {
    const p = (d.photos || []).slice(0, 3);
    const s = [0, 1, 2].map((i) => p[i] || `${IMG}photo-${['plage', 'repas', 'pluie'][i]}.jpg`);
    return el('enveloppe', { t: 0.4, dy: 380 }, el('objet fixe', { x: 30, y: 150, w: 330 }, ENV_DOS)
      + tirage(s[0], 64, 138, -12, 1.4, 70, 110) + tirage(s[1], 214, 136, 11, 1.9, -70, 110) + tirage(s[2], 139, 108, -2, 2.4, 0, 140)
      + el('objet fixe', { x: 30, y: 150, w: 330, pl: 3 }, ENV_FACE)) + coeur(34, 62, 42, -16, 3.2) + coeur(326, 76, 28, 14, 3.4, PALE) + envol(170, 216, 3.4);
  }],
  envoyee: [340, () => telephone(image('accueil') + suite('tel-demande', 2.9), 98, 26, 7, 0.45, { w: 276 })
    + el('avion', { x: 46, y: 164, t: 1.4 }, AVION)
    + fleche(10, 262, 74, 104, 2.4, 'M8 100C-2 62 22 58 26 78 28 96 4 88 14 58 20 38 34 24 58 12', 'M36 6 60 11 52 34', '10%', '100%')],
  espace: [380, () => tablette(accueils(), 14, 70, -5, 0.45, { w: 362 }) + coeur(40, 14, 40, -16, 3) + coeur(330, 300, 28, 14, 3.2, PALE) + envol(180, 90, 3.2)],

  // « Vos informations » : ce que le proche verra sur la tablette. Les textes suivent ce qui est tapé (majMoi).
  prenom: [262, (d) => tablette(`${image('tab-appelle')}<span class="pp-qui-appelle" data-prenom>${propre(d.prenom || 'Vous')}</span>`, 14, 24, -5, 0.7, { dx: -420 })
    + fleche(262, -4, 90, 90, 2.3, 'M76 4C96 44 62 76 14 74', 'M34 54 12 74 36 90', '85%', '0%')],
  photo: [262, (d) => tablette(`${image('tab-qui')}<span class="pp-case"><i data-initiale>${propre(initialeDe(d.prenom))}</i>${d.photo ? `<img class="pp-pop" src="${propre(d.photo)}" alt="">` : ''}</span><span class="pp-case-nom" data-prenom>${propre(d.prenom || 'Vous')}</span>`, 14, 24, 4, 0.7, { w: 362, dx: 420 })
    + fleche(26, -34, 84, 92, 2.3, 'M80 10C36 2 14 30 28 76', 'M8 58 29 80 46 54', '100%', '10%')],
  numero: [300, (d) => telephone(appel(d.nom, visage(d.photo, d.nom)), 78, 22, 6, 0.7)
    + fleche(18, 2, 84, 110, 2.3, 'M12 4C2 50 24 82 74 84', 'M54 64 77 85 52 100', '10%', '0%')],
  code: [270, () => telSms(20, 1.3) + fleche(318, -2, 60, 144, 2.4, 'M22 140C58 100 58 50 26 10', 'M20 38 25 8 52 20', '40%', '100%')],
  anniversaire: [270, (d) => tablette(`${image('tab-anniv')}<span class="pp-fete"><span class="pp-fete-photo">${d.photo ? `<img src="${propre(d.photo)}" alt="">` : `<i data-initiale>${propre(initialeDe(d.prenom))}</i>`}</span><span class="pp-fete-texte">Aujourd'hui, c'est l'anniversaire de <span data-prenom>${propre(d.prenom || 'vous')}</span>&nbsp;!<b data-age></b></span></span>`, 14, 30, -4, 0.7, { dx: -420, w: 362 })
    + coeur(34, 2, 38, -14, 2.8) + coeur(330, 232, 30, 14, 3, PALE) + envol(200, 60, 2.8)],

  // « Configurer votre téléphone »
  notifs: [340, (d) => telephone(image('tel-album'), 86, 40, 6) + notif(120, -3, 1.5, PAPOTE, `${d.nom} a vu votre photo`, 'à l\'instant')
    + notif(216, 2, 2.2, PAPOTE, 'Une photo de la famille', 'il y a 5 min')],
  camera: [330, () => telephone(image('tel-visio'), 72, 24, -6) + rond(24, 210, 1.7, CAMERA) + rond(298, 250, 2.1, MICRO)],
  tel: [330, () => telSms(26, 1.4)],
  contact: [330, (d) => telephone(appel(d.tel || '07 •• •• •• ••', `<span class="pp-visage">${PERSONNE}</span>`) + appel(d.nom, visage(d.photo, d.nom), 'pp-suite', 2.2), 65, 24, -5)],
  fin: [330, () => telephone(image('accueil'), 65, 24, 6) + rond(44, 100, 1.7, COCHE, '#15803d')],

  // Petit guide
  'guide-photo': [420, () => telephone(image('tel-photo'), 30, 20, -8) + tablette(image('plage') + suite('tab-photo', 3), 22, 236, 5, 1.1, { dx: 420 }) + fleche(290, 96, 84, 140, 2.4, 'M6 14C66 10 84 62 52 122', 'M34 98 50 126 76 108')
    + coeur(330, 40, 42, 14, 3.2) + coeur(300, 20, 24, -14, 3.4, PALE) + envol(230, 250, 3.4)],

  // Du colis à la tablette allumée
  preparation: [350, () => el('objet', { x: 168, y: 14, w: 206, r: 6, t: 0.4, dy: -260 }, `<svg viewBox="0 0 200 170">${COLIS}</svg>`)
    + tablette(accueils(), 14, 108, -5, 0.7, { w: 334 }) + coeur(40, 42, 40, -16, 3) + coeur(346, 248, 28, 14, 3.2, PALE) + envol(180, 108, 3.2)],
  route: [300, () => el('sol', {}) + el('objet fixe', { x: 284, y: 100, w: 93 }, MAISON)
    + el('camion', { x: 4, y: 74, t: 0.5 }, `${CAMION}<i style="left:40px">${ROUE}</i><i style="left:179px">${ROUE}</i>`)],
  boite: [440, () => el('boite', { x: 35, y: 214, r: 3, t: 0.4, dy: 420 }, `<i>${BOITE_DOS}</i>${tablette(`${image('plage')}<span class="pp-eteint"></span>`, -14, -180, -5, 1.4, { w: 346, dy: 300 })}<i class="devant">${BOITE_FACE}</i>`)
    + coeur(14, 34, 40, -16, 3.3) + coeur(346, 268, 28, 14, 3.5, PALE) + envol(60, 190, 3.2) + envol(230, 190, 3.5)],
  proches: [430, () => tablette(accueils(), 12, 60, -5, 0.4, { w: 366 })
    + ['julie', 'thomas', 'anne'].map((v, i) => el('rond pp-photo', { x: 30 + i * 86, y: 330 - i * 8, t: 1.4 + i * 0.7 }, image(`visage-${v}`))).join('')
    + rond(286, 306, 3.6, '<svg class="pp-plus" viewBox="0 0 30 30"><path d="M15 4v22M4 15h22" class="pp-trait" style="stroke-width:5"/></svg>') + coeur(330, 22, 42, 14, 4) + coeur(18, 40, 26, -14, 4.2, PALE)],

  // « Réglons la tablette » : une question par page, la scène montre la réponse choisie (repondreScene).
  // d.loisirs : la tablette a la page « Loisirs » (et son bouton sur l'accueil) ; sinon, un de ses jeux.
  'regle-aise': [290, (d) => tablette(`${image('tab-simple')}${si('oui', d.loisirs ? image('plage') + suite('tab-loisirs', 2.6) : image('tab-paires'))}`, 14, 44, -5, 0.6, { w: 362, dx: -420 })
    + fleche(312, -34, 66, 76, 2.3, 'M50 6C64 34 46 58 16 66', 'M32 44 12 67 38 78', '85%', '0%')],
  'regle-son': [290, (d) => tablette(`${image('tab-appelle')}<span class="pp-qui-appelle${d.prenom.length > 9 ? ' long' : ''}">${propre(d.prenom)}</span>`, 55, 56, 4, 0.6, { w: 280, dy: 300 })
    + el('ondes', { x: -2, y: 70, t: 1.7 }, ONDES) + el('ondes', { x: 332, y: 78, t: 1.7, r: 180 }, ONDES)],
  'regle-voix': [300, () => tablette(image('tab-photo'), 14, 70, -4, 0.6, { w: 352, dx: 420 })
    + si('oui', el('bulle', { x: 150, y: 4, r: 3, t: 1.8 }, `${HAUT_PARLEUR}<b>Léo et son meilleur copain !</b>`)
      + fleche(46, 6, 92, 70, 2.5, 'M22 66C14 30 40 12 80 20', 'M62 2 83 21 60 38', '20%', '100%'))],
  'regle-nuit': [300, (d) => tablette(`${image(d.jeux && d.loisirs ? 'plage' : 'tab-simple')}<span class="pp-nuit"></span>`, 20, 30, -4, 0.6, { w: 350, dx: -420 })
    + heure(34, 206, 2, LUNE, 'de', d.de) + heure(262, 194, 2.5, SOLEIL, 'a', d.a) + fleche(146, 232, 104, 50, 3, 'M8 14C34 50 70 46 94 20', 'M70 16 95 18 92 44', '0%', '0%')],
  'regle-sos': [320, (d) => tablette(`${image(d.jeux && d.loisirs ? 'plage' : 'tab-simple')}${si('non', '<span class="pp-cache-sos"></span>')}`, 14, 62, -4, 0.6, { w: 362, dx: 420 })
    + si('oui', ['julie', 'thomas', 'anne'].map((v, i) => el('rond pp-photo', { x: 176 + i * 68, y: 34 - i * 5, t: 2.2 + i * 0.35 }, image(`visage-${v}`))).join('')
      + fleche(86, 18, 88, 74, 1.6, 'M12 66C10 26 34 12 74 24', 'M54 6 77 25 52 40', '10%', '100%'))],

  // L'anniversaire du proche (js/fete.js) : son visage, les dernières photos de la famille, sa tablette.
  fete: [440, (d) => {
    const p = [0, 1].map((i) => d.photos?.[i] || `${IMG}photo-${['repas', 'pluie'][i]}.jpg`);
    return tirage(p[0], 20, 62, -11, 1.5, 60, 40, 118) + tirage(p[1], 252, 70, 10, 1.8, -60, 40, 118)
      + el('portrait', { x: 125, y: 4, w: 140, t: 0.9 }, d.photo ? `<img src="${propre(d.photo)}" alt="">` : propre(initialeDe(d.nom)))
      + tablette(image('tab-fete'), 24, 214, -4, 2.1, { w: 342, dy: 220 }) + coeur(42, 14, 36, -14, 3.2) + coeur(312, 8, 28, 14, 3.4, PALE)
      + envol(60, 230, 3) + envol(230, 240, 3.4);
  }],
};

const jouees = new Set(); // une page joue une fois par ouverture de l'appli ; y revenir la montre finie

/** Pose la scène `nom` dans `hote` (.pas-scene). Même dessin déjà là : rien ne bouge. rejouer : même page, autre état. */
export function poserScene(hote, nom, d = {}, { rejouer = '', fixe = false } = {}) {
  const [haut, dessin] = SCENES[nom];
  const html = dessin(d);
  if (hote.papoteHtml === html && hote.firstChild) { mesurer(hote); return; }
  hote.papoteHtml = html;
  hote.papoteHaut = haut;
  hote.setAttribute('aria-hidden', 'true');
  const cle = nom + rejouer;
  const cadre = document.createElement('div');
  cadre.className = `pas-cadre${fixe || jouees.has(cle) ? ' fixe' : ''}`;
  cadre.innerHTML = html;
  hote.replaceChildren(cadre);
  if (!fixe && !jouees.has(cle)) { jouees.add(cle); menager(cadre); }
  mesurer(hote);
  suivi?.observe(hote);
}

/** « Vos informations » : la tablette dessinée suit ce qui est tapé (prénom, âge), sans rien rejouer. */
export function suivreMoi(page, { prenom, age }) {
  page.querySelectorAll('.pas-scene [data-prenom]').forEach((e) => { e.textContent = prenom || 'Vous'; e.classList.toggle('long', (prenom || '').length > 9); });
  page.querySelectorAll('.pas-scene [data-initiale]').forEach((e) => { e.textContent = prenom ? initialeDe(prenom) : ''; });
  page.querySelectorAll('.pas-scene [data-age]').forEach((e) => { e.textContent = age > 0 ? `${age} ans aujourd'hui` : ''; });
}

/** « Réglons la tablette » : la scène montre la réponse choisie, sans rien rejouer. */
export function repondreScene(hote, reponse, heures = {}) {
  hote.dataset.reponse = reponse;
  hote.querySelectorAll('.pp-si').forEach((e) => e.classList.toggle('non', e.dataset.si !== reponse));
  hote.querySelectorAll('[data-heure]').forEach((e) => { e.textContent = heures[e.dataset.heure] || ''; });
}

// La scène prend la place qui reste entre le titre et les boutons : le cadre (390 px) se réduit pour y tenir.
export function mesurer(hote) {
  if (!hote?.clientWidth || document.documentElement.classList.contains('clavier-ouvert')) return;
  const large = hote.clientWidth;
  const place = hote.clientHeight + 26; // le bas passe un peu sous le fondu des boutons
  const haut = hote.papoteHaut || 320;
  const z = Math.max(0.56, Math.min(1.12, large / 390, place / haut));
  hote.style.setProperty('--z', z.toFixed(3));
  // Dessin moins haut que la place : posé vers le milieu plutôt que collé au titre.
  hote.style.setProperty('--haut', `${Math.max(0, Math.round((place - 26 - haut * z) * 0.45))}px`);
}
// La place change quand une erreur s'affiche, quand le téléphone tourne, quand le clavier se range.
const suivi = window.ResizeObserver ? new ResizeObserver((l) => l.forEach((e) => mesurer(e.target))) : null;
if (!suivi) addEventListener('resize', () => document.querySelectorAll('.pas-scene').forEach(mesurer));

/** Titre de page : les mots arrivent l'un après l'autre. em : la partie en violet (« Papote », le nom du proche). */
export function poserTitre(h1, texte, em = '') {
  const cle = `${texte}|${em}`;
  if (h1.papoteCle === cle) return;
  h1.papoteCle = cle;
  h1.setAttribute('aria-label', texte); // les mots sont séparés pour l'animation : lus d'un trait
  // « ! » et « ? » ne se retrouvent jamais seuls au début d'une ligne.
  const mots = String(texte).replace(/ ([!?])/g, '\u00a0$1');
  const coupe = em ? mots.lastIndexOf(em) : -1;
  let n = 0;
  const poser = (parent, t) => {
    t.split(/( +)/).forEach((m) => {
      if (!m) return;
      if (/^ +$/.test(m)) { parent.append(' '); return; }
      const s = document.createElement('span');
      s.className = 'pas-mot';
      s.style.setProperty('--n', n++);
      s.textContent = m;
      parent.append(s);
    });
  };
  h1.replaceChildren();
  h1.style.fontSize = '';
  if (coupe < 0) poser(h1, mots);
  else {
    poser(h1, mots.slice(0, coupe));
    const e = document.createElement('em');
    poser(e, em);
    h1.append(e);
    poser(h1, mots.slice(coupe + em.length));
  }
  h1.classList.toggle('deja', jouees.has(cle));
  jouees.add(cle);
  retrecirTitre(h1);
}
// Nom long (« Mamie Marie-Antoinette ») : le titre rétrécit au lieu de prendre quatre lignes.
function retrecirTitre(h1) {
  if (!h1.offsetHeight) return;
  h1.style.fontSize = '';
  const depart = parseFloat(getComputedStyle(h1).fontSize);
  for (let t = depart; t > depart * 0.68 && h1.offsetHeight > t * 1.1 * 3 + 6; t -= 1) h1.style.fontSize = `${t - 1}px`;
}

/** Erreur discrète (Tanguy, 29/12, piste 1) : champ rose clair, petit rond « ! », une phrase courte. '' l'enlève. */
export function erreurDouce(erreur, champ, texte) {
  erreur.textContent = texte || '';
  erreur.hidden = !texte;
  if (!champ) return;
  champ.classList.toggle('pas-faux', !!texte);
  const saisie = champ.matches('input, select') ? champ : champ.querySelector('input, select');
  saisie?.setAttribute('aria-invalid', String(!!texte));
  if (texte && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    champ.animate?.([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-out' });
  }
}

/** Les six cases d'un code : un seul vrai champ, transparent, posé dessus (le téléphone y propose le code reçu). */
export function peindreCases(champ) {
  const c = champ.value.replace(/\D/g, '');
  champ.parentElement.querySelectorAll('i').forEach((i, k) => { i.textContent = c[k] || ''; i.className = k === Math.min(c.length, 5) ? 'ici' : ''; });
}
