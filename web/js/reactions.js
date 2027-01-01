// Réactions entre proches sur les photos, les vidéos et les messages écrits (liste à faire ap11, Tanguy 17-18/12 et
// 21/12 ; messages le 23/12) : comme dans les
// grandes messageries, un appui long sur la carte la met en avant et fait flotter au-dessus une pilule blanche de
// 7 emojis et un rond « + » (d'autres emojis). Un toucher pose la réaction ; toucher la sienne la retire ; une autre
// la remplace (une réaction par proche et par envoi). Sous l'image, une ligne « ❤️ 😂 Julie et Paul » ; la toucher
// montre qui a mis quoi. L'auteur le voit dans la cloche, sans notification ni sonnerie (notifs.js).
// Remplace la fenêtre « Voir en grand / Supprimer » de l'appui long (Tanguy 21/12 : on touche l'image pour la voir en
// grand, la corbeille est sur la carte et dans la visionneuse).
//
// Donnée : families/{fid}/posts/{pid}.reactions = { <uid>: { e: '❤️', nom: 'Julie', le: <heure du serveur> } }.
// Chacun n'écrit que sa propre case (firestore.rules). La tablette ne lit pas ce champ.
// Le cœur touché par Mamie sur la tablette (posts/{pid}.hearts, posé avec seenAt) se montre comme une réaction de plus,
// en premier : « ❤️ Mamie Jeanne et vous » (Tanguy, 29/12). Les autres la voient aussi ; personne ne peut la retirer d'ici.

import { db, doc, updateDoc, serverTimestamp, deleteField } from './firebase.js';
import { dialog, garderOuverte, fermerFenetre } from './ui.js';

export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥'];
export const COEUR = '❤️'; // le double toucher (« J'adore », Tanguy 27/12)
export const AUTRES = ['😍', '🥰', '😘', '🤗', '👏', '💪', '🎉', '🥳', '😊', '😁', '🤣', '😅',
  '😉', '😎', '🤩', '😇', '🙌', '✨', '🌸', '☀️', '🎂', '🐶', '😱'];

export const MAMIE = '__mamie__';

/** Les réactions d'un envoi, de la plus ancienne à la plus récente : [{ uid, e, nom, le }]. mamie : son nom, pour y mettre
 * d'abord son cœur. */
export function listeReactions(post, mamie = '') {
  const r = post && post.reactions && typeof post.reactions === 'object' ? post.reactions : {};
  const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : t instanceof Date ? t.getTime() : 0);
  const liste = Object.entries(r)
    .filter(([, x]) => x && typeof x.e === 'string' && x.e)
    .map(([uid, x]) => ({ uid, e: x.e, nom: typeof x.nom === 'string' ? x.nom : '', le: ms(x.le) }))
    .sort((a, b) => a.le - b.le);
  if (mamie && post && post.hearts > 0) liste.unshift({ uid: MAMIE, e: COEUR, nom: mamie, le: ms(post.seenAt) });
  return liste;
}

// Mamie d'abord, puis moi, puis les autres dans l'ordre.
const rang = (x, moi) => (x.uid === MAMIE ? 0 : x.uid === moi ? 1 : 2);

/** « Julie », « Vous et Julie », « Mamie Jeanne et vous », « Julie, Paul et 2 autres ». */
export function nomsReactions(liste, moi) {
  const noms = [...liste].sort((a, b) => rang(a, moi) - rang(b, moi))
    .map((x, i) => (x.uid === moi ? (i ? 'vous' : 'Vous') : x.nom || 'Un proche'));
  if (noms.length <= 2) return noms.join(' et ');
  const reste = noms.length - 2;
  return `${noms[0]}, ${noms[1]} et ${reste} autre${reste > 1 ? 's' : ''}`;
}

/** Poser (emoji) ou retirer (null) ma réaction. */
export function reagir(fid, post, uid, nom, emoji) {
  const ref = doc(db, 'families', fid, 'posts', post.id);
  return updateDoc(ref, `reactions.${uid}`, emoji ? { e: emoji, nom: (nom || '').slice(0, 80), le: serverTimestamp() } : deleteField());
}

// Double toucher sur une photo, une vidéo ou un message = « J'adore » ❤️ (Tanguy, 27/12), comme dans les grandes messageries.
// Le toucher simple (ouvrir en grand, pause de la vidéo) attend donc un quart de seconde, pour savoir si un second suit.
// Un second doigt déjà posé dans ce délai suffit : même levé un peu tard, c'est un double toucher ; s'il défile ou reste
// appuyé, le toucher simple est abandonné. L'attente est rangée par envoi (cle) et non par carte : la liste peut se
// redessiner entre les deux touchers.
const DELAI_DOUBLE_MS = 250;
const DOUBLE_MAX_MS = 700;
const DOUBLE_MAX_PX = 60;
let attente = null; // { cle, x, y, t, minuteur }
document.addEventListener('pointerdown', () => { if (attente) clearTimeout(attente.minuteur); }, true);

/** À appeler à chaque clic : simple() (facultatif) après le délai, ou double() si c'est le second. */
export function doubleToucher(e, cle, { simple, double }) {
  // Clavier et lecteurs d'écran : un clic sans pointeur agit tout de suite.
  if (e.detail === 0) { simple?.(); return; }
  const avant = attente;
  attente = null;
  if (avant) clearTimeout(avant.minuteur);
  if (avant && avant.cle === cle && performance.now() - avant.t < DOUBLE_MAX_MS
    && Math.hypot(e.clientX - avant.x, e.clientY - avant.y) < DOUBLE_MAX_PX) { double(); return; }
  const moi = { cle, x: e.clientX, y: e.clientY, t: performance.now() };
  moi.minuteur = setTimeout(() => { if (attente === moi) attente = null; simple?.(); }, DELAI_DOUBLE_MS);
  attente = moi;
}

/**
 * La ligne sous l'image : les emojis (le nombre quand il y en a plusieurs du même), puis les prénoms. Vide (null)
 * sans réaction. surToucher : la liste de qui a mis quoi.
 */
export function ligneReactions(post, moi, surToucher, mamie = '') {
  const liste = listeReactions(post, mamie);
  if (!liste.length) return null;
  const ligne = document.createElement('button');
  ligne.type = 'button';
  ligne.className = 'shot-reac';
  const compte = new Map();
  for (const x of liste) compte.set(x.e, (compte.get(x.e) || 0) + 1);
  const emojis = document.createElement('span');
  emojis.className = 'shot-reac-emojis';
  const mien = liste.find((x) => x.uid === moi)?.e;
  for (const [e, n] of compte) {
    const pastille = document.createElement('span');
    pastille.className = `shot-reac-pastille${e === mien ? ' mien' : ''}`;
    pastille.textContent = n > 1 ? `${e} ${n}` : e;
    emojis.append(pastille);
  }
  const qui = document.createElement('span');
  qui.className = 'shot-reac-qui';
  qui.textContent = nomsReactions(liste, moi);
  ligne.append(emojis, qui);
  ligne.setAttribute('aria-label', `Réactions : ${liste.map((x) => `${x.uid === moi ? 'vous' : x.nom} ${x.e}`).join(', ')}. Voir le détail`);
  ligne.addEventListener('click', surToucher);
  return ligne;
}

/**
 * Qui a mis quoi (Tanguy 21/12 : « la popup peut s'améliorer ») : une ligne par proche, sa photo (ou son initiale),
 * son prénom, son emoji en grand à droite ; Mamie puis moi en premier, avec « Retirer » en petit dessous. Rend 'retirer'
 * si je retire la mienne. visage(uid) : l'adresse de sa photo, ou rien.
 */
export function fenetreQuiAReagi(post, moi, visage = () => '', mamie = '') {
  const liste = listeReactions(post, mamie).sort((a, b) => rang(a, moi) - rang(b, moi));
  let choix = false;
  const corps = document.createElement('ul');
  corps.className = 'reac-liste';
  for (const x of liste) {
    const li = document.createElement('li');
    const rond = document.createElement('span');
    rond.className = 'reac-rond';
    const nom = x.uid === moi ? 'Vous' : x.nom || 'Un proche';
    const src = visage(x.uid);
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.addEventListener('error', () => { img.remove(); rond.textContent = nom.charAt(0).toUpperCase(); }, { once: true });
      rond.append(img);
    } else rond.textContent = nom.charAt(0).toUpperCase();
    const texte = document.createElement('span');
    texte.className = 'reac-nom';
    const fort = document.createElement('strong');
    fort.textContent = nom;
    texte.append(fort);
    if (x.uid === moi) {
      const retirer = document.createElement('button');
      retirer.type = 'button';
      retirer.className = 'reac-retirer';
      retirer.textContent = 'Retirer';
      retirer.setAttribute('aria-label', `Retirer ma réaction ${x.e}`);
      retirer.addEventListener('click', () => { choix = 'retirer'; fermerFenetre(); });
      texte.append(retirer);
    }
    const emoji = document.createElement('span');
    emoji.className = 'reac-son-emoji';
    emoji.textContent = x.e;
    li.append(rond, texte, emoji);
    corps.append(li);
  }
  const n = liste.length;
  return dialog('', [{ label: 'Fermer', value: false, cls: 'secondary' }],
    { title: n > 1 ? `${n} réactions` : '1 réaction', cls: 'dialog-reactions', croix: true, corps })
    .then((v) => choix || v);
}

/**
 * Appui long : la carte en avant (sa copie, au même endroit, au-dessus d'un voile), la pilule d'emojis au-dessus
 * (ou dessous s'il n'y a pas la place), « + » ouvre les autres emojis. Rend l'emoji choisi, null pour retirer le mien,
 * ou undefined si on ferme (toucher à côté, Retour du téléphone, Échap).
 */
export function barreReactions(carte, actuel, actions = []) {
  return new Promise((resolve) => {
    // La place de la carte au repos : sans l'enfoncement de l'appui (scale .97, famille.css), sinon la copie, un peu
    // plus petite, laissait dépasser les bords de la vraie carte derrière elle.
    const placeCarte = () => {
      const { transform, transition } = carte.style;
      carte.style.transition = 'none';
      carte.style.transform = 'none';
      const r = carte.getBoundingClientRect();
      carte.style.transform = transform;
      carte.style.transition = transition;
      return r;
    };
    let rect = placeCarte();
    const voile = document.createElement('div');
    voile.className = 'reac-voile';
    const copie = carte.cloneNode(true);
    copie.classList.remove('appui');
    copie.classList.add('reac-copie');
    copie.removeAttribute('id');
    copie.setAttribute('aria-hidden', 'true');
    copie.inert = true;
    Object.assign(copie.style, { top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    voile.append(copie);

    const barre = document.createElement('div');
    barre.className = 'reac-barre';
    barre.setAttribute('role', 'dialog');
    barre.setAttribute('aria-label', 'Réagir');
    const bouton = (e) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `reac-emoji${e === actuel ? ' mien' : ''}`;
      b.textContent = e;
      b.setAttribute('aria-label', e === actuel ? `Retirer ${e}` : `Réagir ${e}`);
      b.addEventListener('click', (ev) => { ev.stopPropagation(); finir(e === actuel ? null : e); });
      return b;
    };
    for (const e of REACTIONS) barre.append(bouton(e));
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'reac-plus';
    plus.textContent = '+';
    plus.setAttribute('aria-label', 'Autres emojis');
    // Un emoji choisi par « + » hors des 7 : il remplace le dernier rond, pour qu'on voie le sien (comme les messageries).
    if (actuel && !REACTIONS.includes(actuel)) barre.lastChild.replaceWith(bouton(actuel));
    barre.append(plus);
    voile.append(barre);

    const grille = document.createElement('div');
    grille.className = 'reac-grille';
    grille.hidden = true;
    for (const e of [...REACTIONS, ...AUTRES]) grille.append(bouton(e));
    voile.append(grille);

    // Messages écrits (Tanguy 23/12) : sous la carte, un petit menu « Copier » / « Supprimer », comme les messageries.
    // Rend alors { action }.
    let menu = null;
    if (actions.length) {
      menu = document.createElement('div');
      menu.className = 'reac-menu';
      for (const a of actions) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `reac-action${a.danger ? ' danger' : ''}`;
        b.innerHTML = `<svg aria-hidden="true"><use href="#i-${a.icone}"/></svg>`;
        b.append(a.label);
        b.addEventListener('click', (ev) => { ev.stopPropagation(); finir({ action: a.value }); });
        menu.append(b);
      }
      voile.append(menu);
    }

    // Au-dessus de la carte si la place y est, sinon dessous, toujours dans l'écran (carte plus haute que l'écran :
    // en haut de l'écran, par-dessus la carte).
    const placer = (el) => {
      const h = el.offsetHeight;
      const w = el.offsetWidth;
      const haut = Math.max(12, (window.visualViewport?.offsetTop || 0) + 12);
      const bas = (window.visualViewport?.height || innerHeight) - 12;
      let top = rect.top - h - 10;
      if (top < haut) top = rect.bottom + 10 + h <= bas ? rect.bottom + 10 : haut;
      el.style.top = `${Math.round(Math.min(top, bas - h))}px`;
      el.style.left = `${Math.round(Math.max(8, Math.min(rect.left + (rect.width - w) / 2, innerWidth - w - 8)))}px`;
    };

    let fini = false;
    const fermer = () => finir(undefined);
    function finir(v) {
      if (fini) return;
      fini = true;
      relacher();
      passeDevant.disconnect();
      document.removeEventListener('keydown', echap, true);
      document.removeEventListener('scroll', suivre, true);
      voile.classList.add('ferme');
      setTimeout(() => voile.remove(), 180);
      resolve(v);
    }
    const echap = (e) => { if (e.key === 'Escape') { e.preventDefault(); fermer(); } };
    plus.addEventListener('click', (ev) => {
      ev.stopPropagation();
      barre.hidden = true;
      if (menu) menu.hidden = true;
      grille.hidden = false;
      placer(grille);
      grille.querySelector('.reac-emoji')?.focus({ preventScroll: true });
    });
    // Le menu sous la carte ; la pilule d'emojis y est déjà (pas la place au-dessus) : le menu passe sous elle. Trop bas
    // pour l'écran : les deux remontent ensemble, jamais l'un sur l'autre (31/12 : le menu cachait les emojis).
    const placerMenu = () => {
      if (!menu || menu.hidden) return;
      const h = menu.offsetHeight;
      const bas = (window.visualViewport?.height || innerHeight) - 12;
      const b = { haut: parseFloat(barre.style.top), h: barre.offsetHeight };
      const sousCarte = Math.min(rect.bottom + 10, bas - h);
      const top = sousCarte < b.haut + b.h + 10 ? Math.min(b.haut + b.h + 10, bas - h) : sousCarte;
      if (top < b.haut + b.h + 10) barre.style.top = `${Math.round(Math.max(12, top - 10 - b.h))}px`;
      menu.style.top = `${Math.round(top)}px`;
      menu.style.left = `${Math.round(Math.max(8, Math.min(rect.left + rect.width - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)))}px`;
    };
    // Si la page bouge quand même (le téléphone avait déjà commencé à défiler), la copie suit la carte : jamais la même
    // photo deux fois, décalée, l'une derrière l'autre (Tanguy, 22/12).
    const suivre = () => {
      if (fini || !carte.isConnected) return;
      rect = placeCarte();
      Object.assign(copie.style, { top: `${rect.top}px`, left: `${rect.left}px` });
      placer(barre.hidden ? grille : barre);
      placerMenu();
    };
    document.addEventListener('scroll', suivre, { capture: true, passive: true });
    voile.addEventListener('click', (e) => { if (e.target === voile || e.target === copie || copie.contains(e.target)) fermer(); });
    document.addEventListener('keydown', echap, true);
    const relacher = garderOuverte(fermer);
    // Mamie appelle, SOS, ou une fenêtre qui s'ouvre : ce menu se ferme. Il est au-dessus de tout et les couvrait (01/01).
    const passeDevant = new MutationObserver(() => {
      if (document.querySelector('.dialog-back:not(.closing), #incoming:not([hidden]), #call:not([hidden])')) fermer();
    });
    passeDevant.observe(document.body, { childList: true });
    for (const id of ['incoming', 'call']) {
      const ecran = document.getElementById(id);
      if (ecran) passeDevant.observe(ecran, { attributes: true, attributeFilter: ['hidden'] });
    }
    document.body.append(voile);
    placer(barre);
    placerMenu();
    barre.querySelector(actuel ? '.reac-emoji.mien' : '.reac-emoji')?.focus({ preventScroll: true });
  });
}
