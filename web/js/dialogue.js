import { dialog, fenetreFaite } from './ui.js';

// Questions et messages dans la page, à la place des fenêtres du navigateur (confirm, alert, prompt).
// Une seule boîte à la fois ; Échap ou « Annuler » répond non.

// Dessin rond en haut de la fenêtre, d'après le premier mot (comme l'appli des proches, ui.js iconeDe).
function iconeAdmin(texte, { danger = false, info = false } = {}) {
  const t = String(texte || '');
  if (/^(Supprimer|Effacer|Retirer)/.test(t)) return 'trash';
  if (info && /impossible|n'a pas pu|n'ont pas pu|échoué|pas enregistré|ne répond pas|illisible|non autorisé/i.test(t)) return 'outil';
  if (/^(Envoyer|Renvoyer).*(e-mail|mail|code)/i.test(t)) return 'mail';
  if (/tablette/i.test(t)) return 'tablette';
  return danger ? 'outil' : 'help';
}

// Morceaux entre ** ** d'un texte déjà posé (textContent) : en <strong>, sans jamais lire de HTML.
function mettreEnGras(racine) {
  if (!racine) return;
  const marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  const noeuds = [];
  while (marche.nextNode()) if (marche.currentNode.nodeValue.includes('**')) noeuds.push(marche.currentNode);
  for (const n of noeuds) {
    const bouts = n.nodeValue.split('**');
    if (bouts.length < 3) { n.nodeValue = bouts.join(''); continue; }
    const frag = document.createDocumentFragment();
    bouts.forEach((b, i) => {
      if (!b) return;
      if (i % 2) { const g = document.createElement('strong'); g.textContent = b; frag.append(g); } else frag.append(b);
    });
    n.replaceWith(frag);
  }
}

// Échap ferme la fenêtre de l'admin ouverte (l'ancienne <dialog> le faisait), sans fermer le parcours qui la contient.
function echapFerme(api, valeur) {
  const ecoute = (e) => {
    const a = api();
    if (!a || !a.ouverte()) { document.removeEventListener('keydown', ecoute, true); return; }
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    document.removeEventListener('keydown', ecoute, true);
    a.fermer(valeur());
  };
  document.addEventListener('keydown', ecoute, true);
}

// Toutes les fenêtres de l'admin passent par la fenêtre de l'appli des proches (ui.js dialog, Tanguy 19/12 : « on va
// vraiment la copier pour la mettre sur l'admin ») : dessin rond, première phrase en gras, une idée par alinéa, boutons
// de même largeur côte à côte, croix. Rend true/false (question), la saisie ou null (texte à saisir), undefined (info).
function boite({ texte, oui, non, danger, saisie, dates, lien }) {
  retirerFaite();
  // Alinéas séparés par une ligne vide (« \n\n ») : un seul retour suffit à la fenêtre de l'appli.
  const message = String(texte == null ? '' : texte).replace(/\s*\n\s*\n\s*/g, '\n').trim();
  let champ = null;
  let corps = null;
  if (saisie != null) {
    champ = document.createElement('input');
    champ.value = saisie;
    champ.className = 'dialog-champ';
    // Ce qu'on retape pour confirmer (nom d'une famille, numéro T-003) doit rester tel quel : pas de majuscule
    // ajoutée ni de mot changé par le correcteur, pas de suggestions de la saisie automatique (6e passe clavier).
    for (const [a, v] of [['autocomplete', 'off'], ['autocapitalize', 'off'], ['autocorrect', 'off'], ['spellcheck', 'false']]) champ.setAttribute(a, v);
    champ.setAttribute('aria-label', message.replace(/\*\*/g, ''));
    corps = champ;
  }
  // Une ou plusieurs dates, chacune avec son nom et le calendrier de l'admin (listes.js).
  if (dates) {
    corps = document.createElement('div');
    corps.className = 'dialog-dates';
    for (const d of dates) {
      const ligne = document.createElement('label');
      const nom = document.createElement('span');
      nom.textContent = d.libelle;
      const c = document.createElement('input');
      c.type = 'date';
      c.name = d.nom;
      c.required = true;
      for (const k of ['min', 'max']) if (d[k]) c[k] = d[k];
      c.value = d.valeur || '';
      ligne.append(nom, c);
      corps.append(ligne);
    }
  }
  let api = null;
  const boutons = [];
  if (non) boutons.push({ label: non, value: champ || dates ? null : 'non', cls: 'secondary' });
  // Lien direct vers l'écran dont parle le message (lienErreur de gestion-api.js) : nouvel onglet (Tanguy, 05/12).
  if (lien && lien.href) boutons.push({ label: lien.texte, cls: 'secondary', action: () => { window.open(lien.href, '_blank', 'noopener'); } });
  boutons.push(champ || dates
    ? { label: oui, cls: 'primary', action: () => api.fermer(champ ? champ.value : Object.fromEntries([...corps.querySelectorAll('input')].map((c) => [c.name, c.value]))) }
    : { label: oui, value: non ? true : undefined, cls: danger ? 'primary danger-btn' : 'primary' });
  const fin = dialog(message, boutons, {
    icone: iconeAdmin(message, { danger, info: !non }), danger, corps, cls: 'dialog-admin', stack: !!lien,
    api: (a) => { api = a; },
  }).then((v) => {
    // Croix, fond, Échap : « non » (null pour une saisie, undefined pour une simple info).
    if (champ) return typeof v === 'string' ? v : null;
    if (dates) return v && typeof v === 'object' ? v : null;
    if (!non) return undefined;
    // « non » touché : false ; croix, fond ou Échap : null (annuler). Les deux sont « faux » pour un simple
    // if (!await demander(…)) ; une question à deux vrais choix (questionMateriel, couperTablette) teste === null.
    return v === true ? true : v === 'non' ? false : null;
  });
  echapFerme(() => api, () => (champ || dates ? null : undefined));
  // **mot** dans le texte : en gras (Tanguy 19/12 : « ajouter du gras si nécessaire »), le reste en texte simple.
  const derniere = [...document.querySelectorAll('.dialog-back:not(.closing)')].pop();
  if (derniere) mettreEnGras(derniere.querySelector('.dialog'));
  if (champ) {
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); api.fermer(champ.value); } });
    setTimeout(() => champ.focus(), 0);
  }
  return fin;
}

// Un choix dans une liste lisible, à la place d'un <select> aux lignes trop longues (Tanguy 27/11, « Choisir l'achat ») :
// choix = [{ valeur, titre, droite, detail }] ; le titre et « droite » (le montant) en noir et gras, le détail en petit.
// Rend la valeur choisie, ou undefined si on annule.
export function choisirDansListe(titre, choix, { actuel = null } = {}) {
  let api = null;
  const liste = document.createElement('div');
  liste.className = 'choix-liste';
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
    b.addEventListener('click', () => api.fermer({ valeur: c.valeur }));
    liste.append(b);
  }
  const fin = dialog('', [{ label: 'Annuler', value: false, cls: 'secondary' }], {
    title: titre, corps: liste, cls: 'dialog-admin dialog-choix', croix: true, api: (a) => { api = a; },
  }).then((v) => (v && typeof v === 'object' ? v.valeur : undefined));
  echapFerme(() => api, () => false);
  return fin;
}

// Oui ou non : « oui » est le libellé du bouton qui fait l'action.
export const demander = (texte, { oui = 'Confirmer', non = 'Annuler', danger = false } = {}) => boite({ texte, oui, non, danger })
  .then((v) => { questionRepondue = v === true; return v; });
// Un texte à saisir : null si annulé.
export const saisir = (texte, valeur = '', { oui = 'Valider' } = {}) => boite({ texte, oui, non: 'Annuler', saisie: valeur })
  .then((v) => { questionRepondue = v !== null; return v; });
// Des dates à choisir : [{ nom, libelle, valeur, min, max }] (AAAA-MM-JJ) → { nom: 'AAAA-MM-JJ' ou '' }, null si annulé.
export const choisirDates = (texte, dates, { oui = 'Continuer' } = {}) => boite({ texte, oui, non: 'Annuler', dates });
// Une information : un seul bouton.
// lien : { href, texte } en option, un lien direct à côté de « D'accord » (nouvel onglet).
export const prevenir = (texte, { lien = null } = {}) => { questionRepondue = false; return boite({ texte, oui: 'D\'accord', lien }); };

// Fenêtres de l'admin dessinées comme celles de l'appli des proches (Tanguy 19/12 : « pense à l'UI de l'app mobile, on
// va vraiment la copier pour la mettre sur l'admin ») : dessin rond en haut, titre en gras, une phrase courte, deux
// boutons de même largeur, croix. ui.js (dialog) est le même fichier que l'appli.
//
// Une question : rend true (bouton d'action) ou false (Annuler, croix, fond, Échap).
// Une liste à lire (erreurs signalées…) dans la fenêtre de l'appli : titre, contenu, « Fermer ». Large, alignée à gauche.
export function montrerListe(titre, corps) {
  let api = null;
  const fin = dialog('', [{ label: 'Fermer', value: false, cls: 'secondary' }], {
    title: titre, corps, cls: 'dialog-admin dialog-choix dialog-liste', croix: true, api: (a) => { api = a; },
  });
  echapFerme(() => api, () => false);
  return fin;
}

export function demanderApp(titre, texte, { oui = 'Confirmer', icone = 'tablette', danger = false } = {}) {
  let api = null;
  const fin = dialog(texte, [
    { label: 'Annuler', value: false, cls: 'secondary' },
    { label: oui, value: true, cls: danger ? 'primary danger-btn' : 'primary' },
  ], { title: titre, icone, danger, cls: 'dialog-admin', api: (a) => { api = a; } }).then((v) => v === true);
  echapFerme(() => api, () => false);
  mettreEnGras([...document.querySelectorAll('.dialog-back:not(.closing)')].pop());
  return fin;
}

// Fenêtre qui suit une action jusqu'à sa réponse (Tanguy 19/12 : « ça devrait charger à l'écran dans la popup »).
// Pendant l'attente : le dessin tourne, « Fermer » laisse l'action continuer. maj({ titre, texte }, 'ok'|'ko') montre
// la réponse avec « OK » ; une réponse arrivée après « Fermer » rouvre une fenêtre (le code qui appelle s'en charge).
// Rend { maj(contenu, etat), ouverte() }.
export function suivreAction(titre, texte) {
  let api = null;
  dialog(texte, [{ label: 'Fermer', value: false, cls: 'secondary' }], {
    title: titre, icone: 'tablette', cls: 'dialog-admin dialog-suivi en-cours', api: (a) => { api = a; },
  });
  const fenetre = [...document.querySelectorAll('.dialog-back:not(.closing)')].pop();
  mettreEnGras(fenetre);
  echapFerme(() => api, () => false);
  return {
    ouverte: () => !!api?.ouverte(),
    maj({ titre: t, texte: x }, etat) {
      if (!api?.ouverte()) return;
      if (t) api.titre(t);
      api.texte(x || '');
      mettreEnGras(fenetre);
      const fini = etat === 'ok' || etat === 'ko';
      api.classe('en-cours', !fini);
      api.classe('bien', etat === 'ok');
      api.classe('mal', etat === 'ko');
      if (fini) api.boutons([{ label: 'OK', value: true, cls: 'primary' }]);
    },
  };
}

// « C'est fait » dans la fenêtre (Tanguy, 24/12 : « le c'est fait ferait mieux d'apparaître dans la popup ») : une
// action partie d'une fenêtre (question, carte « … en cours ») se termine dans la fenêtre, avec la même coche verte que
// l'appli des proches. La première phrase est le titre, les suivantes une idée par ligne. bref : elle s'en va toute
// seule, « OK » ne sert qu'à aller plus vite ; sinon (argent, e-mail au client…) elle attend « OK ».
const DUREE_BREF = 1800;
let questionRepondue = false; // la dernière question a reçu « oui » et rien n'y a encore répondu
let finAttente = -Infinity; // la carte « … en cours » vient de se fermer
let faiteEnCours = null; // { texte, ouvrir (minuterie), api }
export function faireVoir(texte, { bref = false } = {}) {
  questionRepondue = false;
  finAttente = -Infinity;
  retirerFaite();
  if (!enAttente && attente?.open) { clearTimeout(fermeture); attente.close(); }
  const [, titre, reste] = /^(.+?)(?:\s:\s+|[.!]\s+)(\S[\s\S]*)$/.exec(String(texte).trim()) || [null, String(texte).trim(), ''];
  const suite = reste ? reste.split(/(?<=[.!])\s+(?=[\p{Lu}\d*«])/u) : [];
  const phrases = suite.map((p) => p.replace(/^./u, (c) => c.toUpperCase()).replace(/([^.!?])$/, '$1.'));
  let api = null;
  const fin = fenetreFaite(titre.replace(/\.$/, ''), phrases.join('\n'), { admin: true, api: (a) => { api = a; } });
  mettreEnGras([...document.querySelectorAll('.dialog-back:not(.closing)')].pop());
  echapFerme(() => api, () => false);
  if (bref) {
    const minuteur = setTimeout(() => { if (api.ouverte()) api.fermer(false); }, DUREE_BREF);
    fin.then(() => clearTimeout(minuteur));
    faiteEnCours = { api };
  }
  return fin;
}
function retirerFaite() {
  if (!faiteEnCours) return;
  clearTimeout(faiteEnCours.ouvrir);
  if (faiteEnCours.api?.ouverte()) faiteEnCours.api.fermer(false);
  faiteEnCours = null;
}

// Petite confirmation en bas de l'écran (« Enregistré ✓ ») qui disparaît toute seule. Après une fenêtre (question à
// laquelle on a répondu « oui », carte d'attente), la confirmation se lit dans la fenêtre (faireVoir), sauf avec
// « Annuler », qui reste en bas.
// options.annuler : fonction qui défait le changement ; la bulle porte alors un bouton « Annuler » et reste
// DUREE_ANNULER ms (Tanguy 09/12 : « je modifie la SIM comme je veux en 1 clic »).
let bulle = null;
let minuterie = null;
export const DUREE_ANNULER = 8000;
export function annoncer(texte = 'Enregistré', { annuler = null, enBas = false } = {}) {
  retirerFaite();
  if (!annuler && !enBas && (questionRepondue || enAttente || performance.now() - finAttente < 1000)) {
    // Un instant après : « Annuler » proposé juste derrière (proposerAnnuler) prend la place, sans fenêtre qui clignote.
    const f = faiteEnCours = { texte, ouvrir: 0 };
    const ouvrir = () => { if (enAttente) f.ouvrir = setTimeout(ouvrir, 100); else faireVoir(texte, { bref: true }); };
    f.ouvrir = setTimeout(ouvrir, 30);
    return;
  }
  questionRepondue = false;
  if (!bulle) {
    bulle = document.createElement('div');
    bulle.className = 'bulle-annonce';
    bulle.setAttribute('role', 'status');
    document.body.append(bulle);
  }
  // Fenêtre ouverte (un parcours qui s'enchaîne) : la bulle passe dedans, sinon elle resterait sous son voile.
  // Sauf la fenêtre d'attente (« Noté… ») et la fenêtre « Modifier » du téléphone, qui se ferment : la bulle y disparaîtrait avec son « Annuler ».
  const ouverte = document.querySelector('dialog[open]:not(.attente-papote):not(.feuille-saisie)');
  const parent = ouverte || document.body;
  if (bulle.parentNode !== parent) parent.append(bulle);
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
    if (ok) annoncer('Changement annulé', { enBas: true }); // « Annuler » touché en bas : la réponse aussi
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
  annoncer(texte || faiteEnCours?.texte || deja || 'Enregistré', { annuler });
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
  // Une seule action : pas de menu à ouvrir, l'action est écrite en clair (Tanguy 27/11). Sauf options.menu : le ⋮
  // d'une fiche, en haut à droite, reste un ⋮ (fiche famille, 23/12).
  const seules = actions.filter((a) => a && !a.section);
  if (seules.length === 1 && !options.texte && !options.menu) {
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
    finAttente = performance.now();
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
    // Au téléphone, un menu déroulant (opts.options) devient la même vraie liste (Tanguy 25/12 : « trop petit »).
    const liste = opts.liste || (opts.options && auTelephone() ? opts.options.map(([valeur, titre]) => ({ valeur, titre })) : null);
    if (liste) {
      const v = await choisirDansListe(opts.titreListe || libelle, liste, { actuel: opts.valeur || '' });
      if (v === undefined) return;
      let valeur;
      try { valeur = opts.convertir ? opts.convertir(v) : v; } catch (e) { prevenir(e.message); return; }
      if (!await confirmerChangement(valeur)) return;
      retirerAnnuler();
      if (await opts.enregistrer(valeur)) offrirAnnuler(valeur);
      return;
    }
    // Au téléphone : une fenêtre en bas de l'écran, un grand champ sur toute la largeur (Tanguy 25/12 : « chaque modif
    // est compliquée et trop petite, il faut que ça ouvre un truc »). Sur ordinateur, le champ reste dans la ligne.
    if (auTelephone()) { await feuilleSaisie(); return; }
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
  // La fenêtre du téléphone : titre = nom de la ligne, champ en grand (plusieurs lignes si le texte est long), le bon
  // clavier (opts.mode / opts.type), « Enregistrer » et « Annuler » en grand. Elle reste ouverte pendant l'envoi et
  // si l'enregistrement échoue ; la ligne garde une marque de saisie pour que la page ne se redessine pas dessous.
  const feuilleSaisie = () => new Promise((fini) => {
    const brut = opts.valeur == null ? '' : String(opts.valeur);
    const texte = !opts.type && !opts.mode && !opts.court;
    const champ = texte && (opts.long || brut.length > 24)
      ? h('textarea', { rows: opts.long ? 5 : 3, class: 'feuille-champ' })
      : h('input', { type: opts.type || 'text', inputmode: opts.mode || null, class: 'feuille-champ', maxlength: opts.court ? String(opts.court) : null });
    champ.value = brut;
    champ.setAttribute('aria-label', libelle);
    if (opts.aide) champ.placeholder = opts.aide;
    const ok = h('button', { type: 'button', class: 'primary' }, 'Enregistrer');
    const non = h('button', { type: 'button', class: 'secondary' }, 'Annuler');
    const titre = h('h2', { class: 'feuille-titre' }, libelle);
    const ligneChamp = h('div', { class: 'feuille-ligne' }, champ, opts.suffixe ? h('span', { class: 'feuille-suffixe' }, opts.suffixe) : null);
    const feuille = h('dialog', { class: 'feuille-saisie', 'aria-label': `Modifier : ${libelle}` }, titre, ligneChamp,
      h('div', { class: 'feuille-boutons' }, non, ok));
    const marque = h('div', { class: 'saisie-champ', hidden: true });
    dd.append(marque);
    const fermer = () => {
      if (!feuille.open) return;
      feuille.close();
      feuille.remove();
      marque.remove();
      fini();
    };
    const valider = async () => {
      if (ok.disabled) return;
      let v;
      try { v = opts.convertir ? opts.convertir(champ.value) : champ.value; } catch (e) { prevenir(e.message); return; }
      if (memeValeur(v, ancienne())) { fermer(); return; }
      if (!await confirmerChangement(v)) return;
      retirerAnnuler();
      champ.blur();
      ok.disabled = true;
      boutonCharge(ok, true);
      marque.dataset.envoi = '1';
      if (!await opts.enregistrer(v)) { ok.disabled = false; boutonCharge(ok, false); delete marque.dataset.envoi; return; }
      fermer();
      offrirAnnuler(v);
    };
    ok.addEventListener('click', valider);
    non.addEventListener('click', fermer);
    feuille.addEventListener('cancel', (e) => { e.preventDefault(); if (!ok.disabled) fermer(); });
    // Toucher le fond sombre ferme, comme les autres fenêtres.
    feuille.addEventListener('click', (e) => { if (e.target === feuille && !ok.disabled) fermer(); });
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' && champ.tagName === 'INPUT') { e.preventDefault(); valider(); } });
    document.body.append(feuille);
    feuille.showModal();
  });
  lecture();
  return [dt, dd];
}

const auTelephone = () => matchMedia('(max-width: 860px)').matches;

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
