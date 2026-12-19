// Questions et messages dans la page, à la place des fenêtres du navigateur (confirm, alert, prompt).
// Une seule boîte à la fois ; Échap ou « Annuler » répond non.

// Titre d'une fenêtre : la première phrase du premier alinéa (jusqu'à « ? », « ! », « . » ou « … » suivi d'un espace).
// Une première phrase longue qui annonce sa suite par « : » est coupée là. Rend [titre, alinéa, alinéa…].
export function decouper(texte) {
  const alineas = String(texte == null ? '' : texte).split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
  if (!alineas.length) return [''];
  const m = alineas[0].match(/^(.{3,}?[?!.…])\s+(\S[\s\S]*)$/);
  const [titre, reste] = m ? [m[1], m[2]] : [alineas[0], ''];
  const c = titre.length > 70 && titre.match(/^(.{3,70}?\S) : (\S[\s\S]*)$/);
  if (c) return [`${c[1]} :`, [c[2], reste].filter(Boolean).join(' '), ...alineas.slice(1)];
  return [titre, ...(reste ? [reste] : []), ...alineas.slice(1)];
}

// Texte avec des passages en gras écrits **ainsi** (Tanguy 19/12 : « ajouter de la distinction quand il y a du texte ») :
// le reste en écriture normale. Jamais de HTML : chaque morceau passe par textContent.
export function enrichir(el, texte) {
  const morceaux = String(texte == null ? '' : texte).split(/\*\*(.+?)\*\*/);
  el.replaceChildren(...morceaux.map((m, i) => {
    if (i % 2 === 0) return document.createTextNode(m);
    const b = document.createElement('strong');
    b.textContent = m;
    return b;
  }));
}

function boite({ texte, oui, non, danger, saisie, lien }) {
  return new Promise((resoudre) => {
    const d = document.createElement('dialog');
    d.className = 'dialogue-papote';
    // Passe « fenêtres claires » (29/11) : la première phrase est le titre, en gras ; la suite en écriture normale,
    // en noir, un paragraphe par alinéa. Le texte lu reste le même, mot pour mot.
    const [titre, ...suite] = decouper(texte);
    const t = document.createElement('p');
    t.className = 'dialogue-titre';
    t.textContent = titre;
    d.append(t);
    for (const alinea of suite) {
      const p = document.createElement('p');
      p.className = 'dialogue-texte';
      enrichir(p, alinea);
      d.append(p);
    }
    let champ = null;
    if (saisie != null) {
      champ = document.createElement('input');
      champ.value = saisie;
      // Ce qu'on retape pour confirmer (nom d'une famille, numéro T-003) doit rester tel quel : pas de majuscule
      // ajoutée ni de mot changé par le correcteur, pas de suggestions de la saisie automatique (6e passe clavier).
      for (const [a, v] of [['autocomplete', 'off'], ['autocapitalize', 'off'], ['autocorrect', 'off'], ['spellcheck', 'false']]) champ.setAttribute(a, v);
      champ.setAttribute('aria-label', texte);
      d.append(champ);
    }
    const boutons = document.createElement('div');
    boutons.className = 'actions';
    const fin = (valeur) => { d.close(); d.remove(); resoudre(valeur); };
    if (non) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary';
      b.textContent = non;
      b.addEventListener('click', () => fin(champ ? null : false));
      boutons.append(b);
    }
    // Lien direct vers l'écran dont parle le message (lienErreur de gestion-api.js) : nouvel onglet, la boîte et la
    // page restent où elles en sont (Tanguy, 05/12).
    if (lien && lien.href) {
      const a = document.createElement('a');
      a.className = 'secondary';
      a.href = lien.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = lien.texte;
      boutons.append(a);
    }
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = danger ? 'primary danger' : 'primary';
    ok.textContent = oui;
    ok.addEventListener('click', () => fin(champ ? champ.value : true));
    boutons.append(ok);
    d.append(boutons);
    if (champ) champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    d.addEventListener('cancel', (e) => { e.preventDefault(); fin(champ ? null : non ? false : undefined); });
    document.body.append(d);
    d.showModal();
    (champ || ok).focus();
  });
}

// Un choix dans une liste lisible, à la place d'un <select> aux lignes trop longues (Tanguy 27/11, « Choisir l'achat ») :
// choix = [{ valeur, titre, droite, detail }] ; le titre et « droite » (le montant) en noir et gras, le détail en petit.
// Rend la valeur choisie, ou undefined si on annule.
export function choisirDansListe(titre, choix, { actuel = null } = {}) {
  return new Promise((resoudre) => {
    const d = document.createElement('dialog');
    d.className = 'dialogue-papote dialogue-choix';
    const t = document.createElement('p');
    t.className = 'choix-titre';
    t.textContent = titre;
    const liste = document.createElement('div');
    liste.className = 'choix-liste';
    const fin = (valeur) => { d.close(); d.remove(); resoudre(valeur); };
    for (const c of choix) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choix-ligne';
      if (c.valeur === actuel) b.setAttribute('aria-current', 'true');
      const haut = document.createElement('span');
      haut.className = 'choix-haut';
      const nom = document.createElement('b');
      nom.textContent = c.titre;
      haut.append(nom);
      if (c.droite) { const m = document.createElement('b'); m.className = 'choix-droite'; m.textContent = c.droite; haut.append(m); }
      b.append(haut);
      if (c.detail) { const petit = document.createElement('small'); petit.textContent = c.detail; b.append(petit); }
      b.addEventListener('click', () => fin(c.valeur));
      liste.append(b);
    }
    const boutons = document.createElement('div');
    boutons.className = 'actions';
    const non = document.createElement('button');
    non.type = 'button';
    non.className = 'secondary';
    non.textContent = 'Annuler';
    non.addEventListener('click', () => fin(undefined));
    boutons.append(non);
    d.append(t, liste, boutons);
    d.addEventListener('cancel', (e) => { e.preventDefault(); fin(undefined); });
    document.body.append(d);
    d.showModal();
  });
}

// Oui ou non : « oui » est le libellé du bouton qui fait l'action.
export const demander = (texte, { oui = 'Confirmer', non = 'Annuler', danger = false } = {}) => boite({ texte, oui, non, danger });
// Un texte à saisir : null si annulé.
export const saisir = (texte, valeur = '', { oui = 'Valider' } = {}) => boite({ texte, oui, non: 'Annuler', saisie: valeur });
// Une information : un seul bouton.
// lien : { href, texte } en option, un lien direct à côté de « D'accord » (nouvel onglet).
export const prevenir = (texte, { lien = null } = {}) => boite({ texte, oui: 'D\'accord', lien });

// Fenêtre qui suit une action jusqu'à sa réponse (Tanguy 19/12, ad02 : « ça devrait charger à l'écran dans la popup »).
// Ouverte avec « Un instant… » et une roue, puis maj(texte, 'ok'|'ko') montre la réponse et le bouton « OK ».
// Pendant l'attente, « Fermer » laisse l'action continuer : la réponse s'affiche alors dans le bandeau de la fiche.
// Rend { maj(texte, etat), ouverte() }.
export function suivreAction(titre, texte) {
  const d = document.createElement('dialog');
  d.className = 'dialogue-papote dialogue-suivi';
  const t = document.createElement('p');
  t.className = 'dialogue-titre';
  t.textContent = titre;
  const ligne = document.createElement('p');
  ligne.className = 'dialogue-texte suivi-ligne en-attente';
  const roue = document.createElement('span');
  roue.className = 'suivi-roue';
  roue.setAttribute('aria-hidden', 'true');
  const mots = document.createElement('span');
  enrichir(mots, texte);
  ligne.append(roue, mots);
  ligne.setAttribute('role', 'status');
  const boutons = document.createElement('div');
  boutons.className = 'actions';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'secondary';
  b.textContent = 'Fermer';
  let ouverte = true;
  const fermer = () => { if (!ouverte) return; ouverte = false; d.close(); d.remove(); };
  b.addEventListener('click', fermer);
  d.addEventListener('cancel', (e) => { e.preventDefault(); fermer(); });
  boutons.append(b);
  const aide = document.createElement('p');
  aide.className = 'suivi-aide';
  aide.textContent = 'Vous pouvez fermer : la réponse s\'affichera aussi en haut de la fiche.';
  d.append(t, ligne, aide, boutons);
  document.body.append(d);
  d.showModal();
  b.focus();
  return {
    ouverte: () => ouverte,
    maj(nouveau, etat) {
      if (!ouverte) return;
      enrichir(mots, nouveau);
      ligne.className = `dialogue-texte suivi-ligne ${etat || 'en-attente'}`;
      if (etat === 'ok' || etat === 'ko') {
        aide.remove();
        b.className = 'primary';
        b.textContent = 'OK';
        b.focus();
      }
    },
  };
}

// Petite confirmation en bas de l'écran (« Enregistré ✓ ») qui disparaît toute seule.
// options.annuler : fonction qui défait le changement ; la bulle porte alors un bouton « Annuler » et reste
// DUREE_ANNULER ms (Tanguy 09/12 : « je modifie la SIM comme je veux en 1 clic »).
let bulle = null;
let minuterie = null;
export const DUREE_ANNULER = 8000;
export function annoncer(texte = 'Enregistré', { annuler = null } = {}) {
  if (!bulle) {
    bulle = document.createElement('div');
    bulle.className = 'bulle-annonce';
    bulle.setAttribute('role', 'status');
    document.body.append(bulle);
  }
  const mot = document.createElement('span');
  mot.className = 'bulle-texte';
  mot.textContent = `${texte} ✓`;
  bulle.replaceChildren(mot);
  bulle.classList.toggle('avec-annuler', !!annuler);
  if (annuler) bulle.append(boutonAnnuler(annuler));
  bulle.classList.add('visible');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => bulle.classList.remove('visible', 'avec-annuler'), annuler ? DUREE_ANNULER : 2200);
}
function boutonAnnuler(annuler) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'annuler-bulle';
  b.textContent = 'Annuler';
  b.addEventListener('click', async () => {
    // Un seul appui : la bulle se ferme tout de suite, la page montre l'attente puis « Changement annulé ».
    clearTimeout(minuterie);
    bulle.classList.remove('visible', 'avec-annuler');
    b.disabled = true;
    let ok = false;
    try { ok = (await annuler()) !== false; } catch (e) { prevenir(e && e.message ? e.message : 'Le changement n\'a pas pu être annulé. Réessayez.'); return; }
    if (ok) annoncer('Changement annulé');
  });
  return b;
}
// Un nouveau changement commence : l'« Annuler » du précédent disparaît (il défairait autre chose que ce qu'on voit).
export function retirerAnnuler() {
  if (!bulle || !bulle.classList.contains('avec-annuler')) return;
  clearTimeout(minuterie);
  bulle.classList.remove('visible', 'avec-annuler');
}
// Ajoute « Annuler » à la bulle que le changement vient d'afficher (ou en affiche une).
export function proposerAnnuler(annuler, texte = null) {
  const deja = bulle && bulle.classList.contains('visible') && bulle.firstChild ? bulle.firstChild.textContent.replace(/ ✓$/, '') : null;
  annoncer(texte || deja || 'Enregistré', { annuler });
}

// Bouton en cours d'envoi : une petite roue à la place du texte (la taille du bouton ne bouge pas).
export function boutonCharge(bouton, actif) {
  if (!bouton) return;
  bouton.classList.toggle('charge', actif);
  bouton.toggleAttribute('aria-busy', actif);
}

// Menu « ⋮ » : les actions d'une ligne rangées derrière un seul bouton, chacune garde sa confirmation.
// La liste est placée en position fixe, pour ne pas être coupée par un tableau qui défile.
let menuOuvert = null;
function fermerMenu() {
  if (!menuOuvert) return;
  menuOuvert.liste.hidden = true;
  montrerPanneau(menuOuvert.liste, '');
  menuOuvert.liste.style.minWidth = '';
  menuOuvert.bouton.setAttribute('aria-expanded', 'false');
  menuOuvert = null;
}
document.addEventListener('click', (e) => { if (menuOuvert && !menuOuvert.boite.contains(e.target)) fermerMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerMenu(); });
// Tanguy (11/12) : la liste « Actions » d'une tablette, plus haute que l'écran du téléphone, se fermait dès qu'il la
// faisait défiler. Le défilement de la liste elle-même la laisse ouverte ; celui de la page la ferme toujours. Sur un
// téléphone, la barre d'adresse qui se cache change la hauteur de la fenêtre : seul un changement de largeur ferme.
window.addEventListener('scroll', (e) => { if (!menuOuvert || !(e.target instanceof Node) || !menuOuvert.liste.contains(e.target)) fermerMenu(); }, true);
let largeurMenu = window.innerWidth;
window.addEventListener('resize', () => { if (window.innerWidth !== largeurMenu) { largeurMenu = window.innerWidth; fermerMenu(); } });

// Place la liste sous son bouton (au-dessus s'il n'y a pas la place dessous). Rejoué quand le menu change de
// panneau (« Dépannage ›», « ‹ Retour ») : sa hauteur n'est plus la même.
function placerMenu(bouton, liste) {
  const r = bouton.getBoundingClientRect();
  // Partie vraiment visible : sur iPhone, le clavier (champ de recherche à côté) passe par-dessus la page (10/12).
  const vue = window.visualViewport && window.visualViewport.scale < 1.05 ? window.visualViewport : null;
  const basVu = vue ? Math.min(window.innerHeight, Math.max(0, vue.offsetTop) + vue.height) : window.innerHeight;
  const hautVu = vue ? Math.max(0, vue.offsetTop) : 0;
  liste.style.maxHeight = '';
  liste.scrollTop = 0;
  const placeDessous = basVu - r.bottom - 14;
  const placeDessus = r.top - hautVu - 14;
  const haute = liste.offsetHeight;
  // Plus haute que la place des deux côtés : elle prend le côté le plus grand et défile dans elle-même.
  const bas = haute > placeDessous && (haute <= placeDessus || placeDessus > placeDessous);
  if (haute > (bas ? placeDessus : placeDessous)) liste.style.maxHeight = `${Math.max(120, bas ? placeDessus : placeDessous)}px`;
  liste.style.top = `${bas ? r.top - liste.offsetHeight - 6 : r.bottom + 6}px`;
  // Calé par la droite sur le bouton (2e passe téléphone, 10/12 : calé par la gauche, la liste s'élargissait après
  // coup jusqu'au bord de l'écran, sans marge). Trop large pour tenir à gauche du bouton : 8 px du bord gauche.
  const largeurEcran = document.documentElement.clientWidth || window.innerWidth;
  liste.style.left = 'auto';
  liste.style.right = `${Math.max(8, largeurEcran - r.right)}px`;
  if (liste.getBoundingClientRect().left < 8) { liste.style.right = 'auto'; liste.style.left = '8px'; }
}

// Menu à deux étages : chaque ligne porte le nom de son panneau (data-sous, vide = le premier) ; un seul se voit.
function montrerPanneau(liste, cle) {
  if (!liste.dataset.etages) return;
  for (const e of liste.children) e.classList.toggle('menu-points-ailleurs', (e.dataset.sous || '') !== cle);
}

// actions : [{ libelle, faire(bouton), danger, detail }] ; les valeurs vides sont ignorées.
// Un élément { section: 'Titre' } ouvre un groupe (trait + petit titre), pour ranger les actions rares ou dangereuses.
// options.texte : bouton nommé (« + Ajouter », « Actions ») au lieu de « ⋮ » ; options.classe : sa classe en plus.
export function menuPoints(actions, titre = 'Plus d\'actions', options = {}) {
  const boite = document.createElement('div');
  boite.className = 'menu-points';
  // Une seule action : pas de menu à ouvrir, l'action est écrite en clair (Tanguy 27/11).
  const seules = actions.filter((a) => a && !a.section);
  if (seules.length === 1 && !options.texte) {
    const a = seules[0];
    const direct = document.createElement('button');
    direct.type = 'button';
    direct.className = `action-directe${a.danger ? ' danger' : ''}${a.discret ? ' discret' : ''}`;
    direct.textContent = a.court || a.libelle;
    if (a.court) direct.setAttribute('aria-label', a.libelle);
    direct.title = titre;
    if (a.id) direct.id = a.id;
    direct.addEventListener('click', () => a.faire(direct));
    boite.classList.add('menu-points-direct');
    // Le groupe garde le nom de l'ancien menu (« Actions pour… ») pour les lecteurs d'écran.
    boite.setAttribute('role', 'group');
    boite.setAttribute('aria-label', titre);
    boite.addEventListener('click', (e) => e.stopPropagation());
    boite.addEventListener('keydown', (e) => e.stopPropagation());
    boite.append(direct);
    return boite;
  }
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = `menu-points-bouton${options.texte ? ' menu-points-nomme' : ''}${options.classe ? ` ${options.classe}` : ''}`;
  bouton.textContent = options.texte || '⋮';
  bouton.title = titre;
  // Bouton nommé : son texte visible fait partie du nom lu (« Actions : Lancer à la main »), sinon la commande vocale ne le trouve pas.
  bouton.setAttribute('aria-label', options.texte && !titre.toLowerCase().includes(options.texte.replace(/^[^\p{L}]+/u, '').toLowerCase()) ? `${options.texte} : ${titre}` : titre);
  bouton.setAttribute('aria-haspopup', 'menu');
  bouton.setAttribute('aria-expanded', 'false');
  const liste = document.createElement('div');
  liste.className = 'menu-points-liste';
  liste.setAttribute('role', 'menu');
  liste.hidden = true;
  const elements = actions.filter(Boolean);
  elements.forEach((a, i) => {
    if (a.section) {
      // Un titre de groupe seulement s'il est suivi d'au moins une action.
      if (!elements[i + 1] || elements[i + 1].section) return;
      const titreGroupe = document.createElement('p');
      titreGroupe.className = 'menu-points-section';
      titreGroupe.setAttribute('role', 'presentation');
      titreGroupe.textContent = a.section;
      liste.append(titreGroupe);
      return;
    }
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `menu-points-item${a.danger ? ' danger' : ''}`;
    item.setAttribute('role', 'menuitem');
    item.textContent = a.libelle;
    if (a.detail) {
      const d = document.createElement('small');
      d.textContent = a.detail;
      item.append(d);
    }
    if (a.id) item.id = a.id;
    item.addEventListener('click', () => { fermerMenu(); a.faire(bouton); });
    liste.append(item);
  });
  // Un clic dans le menu n'ouvre pas la ligne (de tableau) qui le contient.
  boite.addEventListener('click', (e) => e.stopPropagation());
  boite.addEventListener('keydown', (e) => e.stopPropagation());
  bouton.addEventListener('click', () => {
    const ouvrir = liste.hidden;
    fermerMenu();
    if (!ouvrir || bouton.disabled) return;
    liste.hidden = false;
    placerMenu(bouton, liste);
    bouton.setAttribute('aria-expanded', 'true');
    menuOuvert = { boite, bouton, liste };
    liste.querySelector('button')?.focus();
  });
  boite.append(bouton, liste);
  return boite;
}

// Action en cours (annulation, étiquette, changement d'état…) : une carte avec une roue par-dessus la page
// jusqu'au résultat, pour ne pas cliquer ailleurs entre-temps. Deux attentes qui se suivent gardent la même
// carte (le texte change) au lieu de clignoter.
let attente = null;
let enAttente = 0;
let fermeture = null;
export async function patienter(texte, travail) {
  clearTimeout(fermeture);
  if (!attente) {
    attente = document.createElement('dialog');
    attente.className = 'dialogue-papote attente-papote';
    attente.setAttribute('aria-live', 'polite');
    attente.append(document.createElement('span'), document.createElement('p'));
    attente.firstChild.className = 'roue-attente';
    // Échap ne ferme pas la carte : l'action continue côté serveur.
    attente.addEventListener('cancel', (e) => e.preventDefault());
    document.body.append(attente);
  }
  attente.lastChild.textContent = texte;
  if (!attente.open) attente.showModal();
  enAttente += 1;
  try {
    return await (typeof travail === 'function' ? travail() : travail);
  } finally {
    enAttente -= 1;
    if (!enAttente) fermeture = setTimeout(() => { if (!enAttente && attente.open) attente.close(); }, 120);
  }
}

// Petit constructeur d'élément pour ligneModifiable.
function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) {
    if (e == null || e === false) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return el;
}

// Crayon dessiné (Tanguy 08/12 : le caractère « ✎ » tombait plus bas que le texte sur Android, chaque téléphone le
// dessinant avec sa propre police) : un petit dessin centré dans son bouton, au même endroit partout.
export function iconeCrayon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '14'); svg.setAttribute('height', '14');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4');
  for (const [k, v] of [['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]) p.setAttribute(k, v);
  svg.append(p);
  return svg;
}

const memeValeur = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);

// Une ligne de fiche avec un petit crayon : ce seul champ passe en saisie, Entrée enregistre, Échap annule.
// opts : valeur (texte du champ), type, mode (clavier), options [[valeur, libellé]], long (zone de texte),
// suffixe, aide, vide (texte si rien), court (petit champ de n caractères, ex. un jour du mois), convertir (saisie →
// valeur envoyée), enregistrer(valeur) → promesse (vraie si enregistré), confirmer (texte ou fonction : fenêtre
// avant d'enregistrer), annulable (false : pas d'« Annuler » après l'enregistrement).
export function ligneModifiable(libelle, affiche, opts) {
  const dd = h('dd', { class: 'modifiable' });
  // Valeur d'avant, dans la forme envoyée au serveur (undefined : inconnue, pas d'« Annuler »).
  const ancienne = () => {
    if (opts.valeur === undefined) return undefined;
    const brut = opts.valeur == null ? '' : opts.valeur;
    try { return opts.convertir ? opts.convertir(opts.liste ? brut : String(brut)) : brut; } catch { return undefined; }
  };
  // opts.confirmer : texte (ou fonction (nouvelle valeur) → texte) d'une fenêtre « Changer / Annuler » avant
  // d'enregistrer, pour ce qui touche un client (carte SIM, tablette chez lui, nom de famille…).
  const confirmerChangement = async (v) => {
    const texte = typeof opts.confirmer === 'function' ? opts.confirmer(v) : opts.confirmer;
    return !texte || demander(texte, { oui: 'Changer' });
  };
  // Après l'enregistrement : « Annuler » dans la bulle remet la valeur d'avant (par le même enregistrement).
  const offrirAnnuler = (v) => {
    const a = ancienne();
    if (opts.annulable === false || a === undefined || memeValeur(v, a)) return;
    proposerAnnuler(() => opts.enregistrer(a));
  };
  const dt = h('dt', { class: 'modifiable' }, libelle);
  const lecture = () => {
    dd.classList.remove('en-saisie');
    dt.classList.remove('en-saisie');
    dd.replaceChildren(h('span', { class: 'valeur' }, affiche || h('span', { class: 'muted' }, opts.vide || 'à compléter')),
      h('button', { type: 'button', class: 'crayon no-print', title: `Modifier : ${libelle}`, 'aria-label': `Modifier : ${libelle}`, onclick: saisie }, iconeCrayon()));
  };
  // Toute la ligne s'ouvre au clic (sauf un lien dedans, qui garde son rôle).
  dd.addEventListener('click', (e) => { if (!dd.classList.contains('en-saisie') && !e.target.closest('a, button')) saisie(); });
  const saisie = async () => {
    // opts.liste : le choix se fait dans une fenêtre lisible (choisirDansListe), enregistré dès qu'on touche une ligne.
    if (opts.liste) {
      const v = await choisirDansListe(opts.titreListe || libelle, opts.liste, { actuel: opts.valeur || '' });
      if (v === undefined) return;
      let valeur;
      try { valeur = opts.convertir ? opts.convertir(v) : v; } catch (e) { prevenir(e.message); return; }
      if (!await confirmerChangement(valeur)) return;
      retirerAnnuler();
      if (await opts.enregistrer(valeur)) offrirAnnuler(valeur);
      return;
    }
    const champ = opts.options
      ? h('select', {}, ...opts.options.map(([v, t]) => h('option', { value: v, selected: v === (opts.valeur || '') }, t)))
      : opts.long ? h('textarea', { rows: 3 }) : h('input', { type: opts.type || 'text', inputmode: opts.mode || null, placeholder: opts.aide || null,
        class: opts.court ? 'court' : null, maxlength: opts.court ? String(opts.court) : null });
    if (!opts.options) champ.value = opts.valeur == null ? '' : String(opts.valeur);
    champ.setAttribute('aria-label', libelle);
    const ok = h('button', { type: 'button', class: 'rond ok', title: 'Enregistrer (Entrée)', 'aria-label': 'Enregistrer' }, '✓');
    const non = h('button', { type: 'button', class: 'rond non', title: 'Annuler (Échap)', 'aria-label': 'Annuler', onclick: lecture }, '✕');
    const valider = async () => {
      let v;
      try { v = opts.convertir ? opts.convertir(champ.value) : champ.value; } catch (e) { prevenir(e.message); return; }
      if (memeValeur(v, ancienne())) { lecture(); return; }
      if (!await confirmerChangement(v)) { champ.focus(); return; }
      retirerAnnuler();
      // Le texte du champ, sélectionné à l'ouverture pour être retapé, ne reste pas surligné pendant l'envoi
      // (balayage --appui : appui long sur ✓ → « texte sélectionné »).
      try { champ.setSelectionRange(champ.value.length, champ.value.length); } catch { /* select, number : rien à faire */ }
      window.getSelection?.()?.removeAllRanges();
      ok.disabled = true;
      boutonCharge(ok, true);
      // Envoi en cours : la page peut se redessiner (saisieEnCours ne la bloque plus).
      zoneSaisie.dataset.envoi = '1';
      if (!await opts.enregistrer(v)) { ok.disabled = false; boutonCharge(ok, false); delete zoneSaisie.dataset.envoi; return; }
      offrirAnnuler(v);
    };
    ok.addEventListener('click', valider);
    champ.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); lecture(); }
      if (e.key === 'Enter' && !opts.long) { e.preventDefault(); valider(); }
    });
    const zoneSaisie = h('div', { class: 'saisie-champ' }, champ, opts.suffixe ? h('span', { class: 'muted' }, opts.suffixe) : null, ok, non);
    dd.classList.add('en-saisie');
    dt.classList.add('en-saisie');
    dd.replaceChildren(zoneSaisie);
    champ.focus();
    if (champ.select && !opts.options) champ.select();
  };
  lecture();
  return [dt, dd];
}

// Même menu, écrit dans la page : <div class="menu-actions" data-texte="+ Ajouter" data-titre="…"> avec ses boutons
// dedans (leurs id et leurs écouteurs ne changent pas) ; <p data-section>Titre</p> ouvre un groupe ; data-detail sur
// un bouton ajoute une ligne d'explication. Les boutons cachés (hidden) restent cachés dans le menu.
// <div data-groupe="Dépannage" data-detail="…"> range ses boutons derrière une seule ligne « Dépannage › » : la
// toucher les montre à la place du menu, avec « ‹ Retour » en haut (11/12 : le menu de la tablette, 13 lignes sur
// deux, ne tenait plus sur un téléphone ; le courant reste en vue, le rare et le dangereux sont rangés).
export function menusDansLaPage(racine = document) {
  for (const zone of racine.querySelectorAll('.menu-actions:not([data-pret])')) {
    zone.dataset.pret = '1';
    const titre = zone.dataset.titre || zone.dataset.texte || 'Plus d\'actions';
    // Une seule action et pas de bouton nommé : elle reste un bouton en clair, pas de ⋮ à ouvrir (Tanguy 27/11).
    const seuls = [...zone.children].filter((e) => e.matches('button'));
    if (!zone.dataset.texte && seuls.length === 1) {
      seuls[0].classList.add('secondary', 'small-btn');
      if (seuls[0].dataset.detail) seuls[0].title = seuls[0].dataset.detail;
      continue;
    }
    const boite = menuPoints([], titre, { texte: zone.dataset.texte, classe: zone.dataset.classe });
    const liste = boite.querySelector('.menu-points-liste');
    const bouton = boite.querySelector('.menu-points-bouton');
    const ligne = (texte, classe, detail) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `menu-points-item ${classe}`;
      b.setAttribute('role', 'menuitem');
      b.textContent = texte;
      if (detail) { const d = document.createElement('small'); d.textContent = detail; b.append(d); }
      return b;
    };
    const aller = (cle, viser) => {
      // Le menu garde au moins sa largeur d'ouverture : il ne rétrécit pas sous le doigt en changeant de panneau.
      if (!liste.style.minWidth) liste.style.minWidth = `${liste.offsetWidth}px`;
      montrerPanneau(liste, cle);
      placerMenu(bouton, liste);
      (viser || [...liste.querySelectorAll('button')].find((b) => !b.hidden && !b.classList.contains('menu-points-ailleurs')))?.focus();
    };
    const ranger = (enfant, sous) => {
      if (enfant.matches('[data-section]')) {
        enfant.className = 'menu-points-section';
        enfant.setAttribute('role', 'presentation');
      } else if (enfant.matches('button')) {
        enfant.classList.remove('primary', 'secondary', 'small-btn');
        enfant.classList.add('menu-points-item');
        enfant.setAttribute('role', 'menuitem');
        if (enfant.dataset.detail) {
          const d = document.createElement('small');
          d.textContent = enfant.dataset.detail;
          enfant.append(d);
        }
      }
      if (sous) enfant.dataset.sous = sous;
      liste.append(enfant);
    };
    const groupes = [];
    for (const enfant of [...zone.children]) {
      if (!enfant.matches('[data-groupe]')) { ranger(enfant, ''); continue; }
      const cle = `g${groupes.length + 1}`;
      const entree = ligne(enfant.dataset.groupe, `menu-points-groupe${enfant.dataset.danger != null ? ' danger' : ''}`, enfant.dataset.detail);
      entree.setAttribute('aria-haspopup', 'menu');
      entree.addEventListener('click', () => aller(cle));
      if (!groupes.length && liste.children.length) {
        const trait = document.createElement('p');
        trait.className = 'menu-points-trait';
        trait.setAttribute('role', 'presentation');
        liste.append(trait);
      }
      liste.append(entree);
      groupes.push({ cle, entree, enfant });
    }
    for (const { cle, entree, enfant } of groupes) {
      const retour = ligne('Retour', 'menu-points-retour');
      retour.dataset.sous = cle;
      retour.addEventListener('click', () => aller('', entree));
      const titreGroupe = document.createElement('p');
      titreGroupe.className = 'menu-points-section';
      titreGroupe.setAttribute('role', 'presentation');
      titreGroupe.textContent = enfant.dataset.groupe;
      titreGroupe.dataset.sous = cle;
      liste.append(retour, titreGroupe);
      for (const e of [...enfant.children]) ranger(e, cle);
      enfant.remove();
    }
    if (groupes.length) { liste.dataset.etages = '1'; montrerPanneau(liste, ''); }
    liste.addEventListener('click', (e) => { if (e.target.closest('button:not(.menu-points-groupe):not(.menu-points-retour)')) fermerMenu(); });
    zone.append(boite);
  }
}

// Une erreur ou une alerte : la première phrase en gras, la suite en écriture normale (épuration du 24/11).
export function faitEnGras(el, texte) {
  const t = String(texte == null ? '' : texte);
  const m = t.match(/^(.+?[.!?…])(\s+)(\S[\s\S]*)$/);
  const fort = document.createElement('strong');
  fort.textContent = m ? m[1] : t;
  el.replaceChildren(fort, m ? ' ' + m[3] : '');
}
