import { dialog } from './ui.js';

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
export const demander = (texte, { oui = 'Confirmer', non = 'Annuler', danger = false } = {}) => boite({ texte, oui, non, danger });
// Un texte à saisir : null si annulé.
export const saisir = (texte, valeur = '', { oui = 'Valider' } = {}) => boite({ texte, oui, non: 'Annuler', saisie: valeur });
// Des dates à choisir : [{ nom, libelle, valeur, min, max }] (AAAA-MM-JJ) → { nom: 'AAAA-MM-JJ' ou '' }, null si annulé.
export const choisirDates = (texte, dates, { oui = 'Continuer' } = {}) => boite({ texte, oui, non: 'Annuler', dates });
// Une information : un seul bouton.
// lien : { href, texte } en option, un lien direct à côté de « D'accord » (nouvel onglet).
export const prevenir = (texte, { lien = null } = {}) => boite({ texte, oui: 'D\'accord', lien });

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

// Toute l'action dans la même fenêtre (Tanguy 29/12 : « le chargement, la suppression de la carte etc., ça devrait rester
// dans la même popup, et ça pour tout ») : la question, puis « Suppression… » sur place (boutons retirés, même taille),
// puis « Carte supprimée » qui se ferme seule, ou l'erreur avec « Réessayer ». travail() fait l'action ; erreur(e) rend
// le texte à montrer. Rend true si l'action est faite, false si annulée ou abandonnée après une erreur.
export function confirmerEtFaire(texte, { oui = 'Confirmer', danger = false, enCours = 'Un instant…', fait = 'C\'est fait', travail, erreur = (e) => (e && e.message) || 'Ça n\'a pas marché. Réessayez.' }) {
  let api = null;
  let reussi = false;
  let occupe = false;
  const lancer = async () => {
    if (occupe) return;
    occupe = true;
    api.classe('mal', false);
    api.classe('en-cours', true);
    api.texte(enCours);
    api.boutons([]);
    try {
      await travail();
      reussi = true;
      api.classe('en-cours', false);
      api.classe('bien', true);
      // Le dessin du haut devient une coche : la corbeille verte se lisait « en train de supprimer ».
      const use = document.querySelector('.dialog-back:not(.closing) .dialog-suivi .dialog-icone use');
      if (use) use.setAttribute('href', '#i-check');
      api.texte(fait);
      api.boutons([{ label: 'OK', value: true, cls: 'primary' }]);
      setTimeout(() => { if (api.ouverte()) api.fermer(true); }, 1400);
    } catch (e) {
      api.classe('en-cours', false);
      api.classe('mal', true);
      api.texte(erreur(e));
      api.boutons([{ label: 'Fermer', value: false, cls: 'secondary' }, { label: 'Réessayer', cls: 'primary', action: lancer }]);
    }
    occupe = false;
  };
  const fin = dialog(texte, [
    { label: 'Annuler', value: false, cls: 'secondary' },
    { label: oui, cls: danger ? 'primary danger-btn' : 'primary', action: () => lancer() },
  // tenir : pendant le travail, un toucher à côté (le 2e d'un double toucher, le bouton déjà parti), la croix ou Échap ne
  // ferment pas la fenêtre (balayage --double, Prévenir, 01/01 : fermée en plein envoi, l'écran relisait pour rien).
  // Au bout de 8 s, « Fermer » revient comme partout.
  ], { icone: iconeAdmin(texte, { danger }), danger, cls: 'dialog-admin dialog-suivi', tenir: true, api: (a) => { api = a; } }).then(() => reussi);
  mettreEnGras([...document.querySelectorAll('.dialog-back:not(.closing)')].pop());
  echapFerme(() => api, () => false);
  return fin;
}

// Plusieurs réponses possibles dans une fenêtre, l'une sous l'autre : [{ libelle, valeur, principal }]. Celle qui a un travail
// (enCours, travail, puis fait et suite : titre et texte de la fin, erreur) le fait dans la même fenêtre. Rend la valeur touchée, sinon null.
export function choisirReponse(titre, texte, reponses) {
  let api = null;
  let occupe = false;
  const faire = async (r) => {
    if (occupe) return;
    occupe = true;
    api.classe('mal', false);
    api.classe('en-cours', true);
    api.texte(r.enCours);
    api.boutons([]);
    try {
      await r.travail();
      api.classe('en-cours', false);
      api.classe('bien', true);
      api.titre(r.fait);
      api.texte(r.suite || '');
      api.boutons([{ label: 'OK', value: r.valeur, cls: 'primary' }]);
      setTimeout(() => { if (api.ouverte()) api.fermer(r.valeur); }, 1800);
    } catch (e) {
      api.classe('en-cours', false);
      api.classe('mal', true);
      api.texte(r.erreur(e));
      api.boutons([{ label: 'Fermer', value: false, cls: 'secondary' }, { label: 'Réessayer', cls: 'primary', action: () => faire(r) }]);
    }
    occupe = false;
  };
  const fin = dialog(texte, reponses.map((r) => ({ label: r.libelle, cls: r.principal ? 'primary' : 'secondary', ...(r.travail ? { action: () => faire(r) } : { value: r.valeur }) })),
    { title: titre, icone: 'help', cls: 'dialog-admin dialog-suivi', stack: true, croix: true, api: (a) => { api = a; } }).then((v) => v || null);
  echapFerme(() => api, () => false);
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
  // Fenêtre ouverte (un parcours qui s'enchaîne) : la bulle passe dedans, sinon elle resterait sous son voile.
  // Sauf la fenêtre d'attente (« Noté… ») et la fenêtre « Modifier » du téléphone, qui se ferment : la bulle y disparaîtrait avec son « Annuler ».
  const ouverte = document.querySelector('dialog[open]:not(.attente-papote):not(.feuille-saisie)');
  const parent = ouverte || document.body;
  const dejaLa = bulle.classList.contains('visible') && bulle.parentNode === parent;
  if (bulle.parentNode !== parent) parent.append(bulle);
  const mot = document.createElement('span');
  mot.className = 'bulle-texte';
  mot.textContent = !annuler && !ouverte ? texte : `${texte} ✓`;
  bulle.replaceChildren(mot);
  bulle.classList.toggle('avec-annuler', !!annuler);
  // Sans « Annuler » ni fenêtre ouverte : au milieu de l'écran, en carte, à l'endroit où était la fenêtre d'attente
  // (Tanguy 29/12 : « le toast noir en bas, ça devrait se faire dans la popup, c'est bien plus visible »).
  bulle.classList.toggle('centre', !annuler && !ouverte);
  if (annuler) bulle.append(boutonAnnuler(annuler));
  // Bulle neuve ou déplacée : un premier dessin invisible, pour qu'elle arrive en fondu (balayage fluide, 29/12).
  if (!dejaLa) { bulle.classList.remove('visible'); void bulle.offsetWidth; }
  bulle.classList.add('visible');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => bulle.classList.remove('visible', 'avec-annuler'), annuler ? DUREE_ANNULER : bulle.classList.contains('centre') ? 1600 : 2200);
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
// Défilement fait par le navigateur quand la page se remplit ailleurs (ancrage du défilement : le bouton ⋮ ne bouge pas
// à l'écran) : le menu reste ouvert (essai carte-payeur, 01/01 : la fiche famille finissait de se remplir et le
// fermait avant le toucher).
window.addEventListener('scroll', (e) => {
  if (!menuOuvert || (e.target instanceof Node && menuOuvert.liste.contains(e.target))) return;
  const haut = menuOuvert.bouton.getBoundingClientRect().top;
  if (menuOuvert.haut != null && Math.abs(haut - menuOuvert.haut) < 2) return;
  fermerMenu();
}, true);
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
    if (a.section != null) {
      // Un titre de groupe seulement s'il est suivi d'au moins une action (et jamais en tête du menu).
      if (!elements[i + 1] || elements[i + 1].section != null || (!a.section && !liste.children.length)) return;
      if (!a.section) {
        // Section sans titre : un simple trait entre deux groupes d'actions.
        const trait = document.createElement('div');
        trait.className = 'menu-points-trait';
        trait.setAttribute('role', 'separator');
        liste.append(trait);
        return;
      }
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
    menuOuvert = { boite, bouton, liste, haut: bouton.getBoundingClientRect().top };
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

// Propositions sous un champ (Tanguy 25/12 : « Vendeur, il faut une liste ? ») : un champ libre, et sous lui les noms
// déjà utilisés qui contiennent les lettres tapées (sans tenir compte des majuscules ni des accents). Toucher une
// proposition remplit le champ ; un nouveau nom reste possible. liste : noms, du plus utilisé au moins utilisé.
const sansAccents = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function propositionsSous(champ, liste, { max = 6 } = {}) {
  const zone = h('div', { class: 'propositions', role: 'group', 'aria-label': 'Déjà utilisés' });
  const noms = [...new Set((liste || []).filter(Boolean).map(String))];
  const maj = () => {
    const tape = sansAccents(champ.value);
    const vus = noms.filter((n) => sansAccents(n) !== tape && (!tape || sansAccents(n).includes(tape))).slice(0, max);
    zone.replaceChildren(...vus.map((n) => h('button', { type: 'button', class: 'proposition', onclick: () => {
      champ.value = n;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
    } }, n)));
    zone.hidden = !vus.length;
  };
  champ.addEventListener('input', maj);
  maj();
  return zone;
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

// Une ligne de fiche : la toucher (ou son crayon) ouvre une fenêtre « Modifier » (téléphone : en bas, ordinateur : au centre).
// opts : valeur (texte du champ), type, mode (clavier), options [[valeur, libellé]], long (zone de texte),
// suffixe, aide, propositions (noms déjà utilisés, ou fonction qui les rend), vide (texte si rien), court (petit champ de n caractères, ex. un jour du mois), convertir (saisie →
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
  // Sur ordinateur, « Modifier » de la carte (modifierCarte) relit chaque ligne par ici.
  dd._modif = { libelle, opts, ancienne, confirmerChangement };
  const lecture = () => {
    dd.classList.remove('en-saisie');
    dt.classList.remove('en-saisie');
    dd.replaceChildren(h('span', { class: 'valeur' }, affiche || h('span', { class: 'muted' }, opts.vide || 'à compléter')),
      h('button', { type: 'button', class: 'crayon no-print', title: `Modifier : ${libelle}`, 'aria-label': `Modifier : ${libelle}`, onclick: saisie }, iconeCrayon()));
  };
  // Toute la ligne s'ouvre au clic (sauf un lien dedans, qui garde son rôle).
  dd.addEventListener('click', (e) => { if (!dd.querySelector('.saisie-champ') && !e.target.closest('a, button')) saisie(); });
  // Toucher la ligne (ou son crayon) ouvre une fenêtre, au téléphone posée en bas de l'écran, sur ordinateur au centre
  // (Tanguy 25/12 : « chaque modif est compliquée et trop petite, il faut que ça ouvre un truc », puis « pareil sur
  // ordi, ça serait plus simple ») : titre = nom de la ligne, grand champ (plusieurs lignes si le texte est long), le
  // bon clavier (opts.mode / opts.type), « Enregistrer » et « Annuler » en grand. Une liste (opts.liste, opts.options) :
  // toucher un choix le coche seulement, « Enregistrer » valide (pas d'erreur de doigt). Entrée enregistre (sauf dans
  // un texte long), Échap annule. La fenêtre reste ouverte pendant l'envoi et si l'enregistrement échoue ; la ligne
  // garde une marque de saisie (.saisie-champ) pour que la page ne se redessine pas dessous.
  const saisie = () => new Promise((fini) => {
    const brut = opts.valeur == null ? '' : String(opts.valeur);
    const choix = opts.liste || (opts.options ? opts.options.map(([valeur, titre]) => ({ valeur, titre })) : null);
    let choisi = opts.liste ? (opts.valeur || '') : brut;
    let champ = null;
    let corps;
    if (choix) {
      const boutons = choix.map((c) => {
        const b = h('button', { type: 'button', class: 'feuille-choix', role: 'radio' },
          h('span', { class: 'feuille-rond', 'aria-hidden': 'true' }),
          h('span', { class: 'feuille-choix-texte' }, h('b', {}, c.titre), c.detail ? h('small', {}, c.detail) : null),
          c.droite ? h('b', { class: 'feuille-choix-droite' }, c.droite) : null,
          c.valeur === choisi ? h('span', { class: 'feuille-actuel' }, 'actuel') : null);
        b.addEventListener('click', () => { choisi = c.valeur; marquer(); });
        return [c.valeur, b];
      });
      const marquer = () => boutons.forEach(([v, b]) => { b.setAttribute('aria-checked', String(v === choisi)); b.classList.toggle('coche', v === choisi); });
      marquer();
      corps = h('div', { class: 'feuille-liste', role: 'radiogroup', 'aria-label': libelle }, boutons.map(([, b]) => b));
    } else {
      const texte = !opts.type && !opts.mode && !opts.court;
      // Commentaire, remarque, note : toujours une grande zone de texte (Tanguy 29/12 : « la popup commentaire est trop petite »).
      const long = opts.long || /commentaire|remarque|note|message/i.test(libelle);
      champ = texte && (long || brut.length > 24)
        ? h('textarea', { rows: long ? 6 : 3, class: 'feuille-champ' + (long ? ' feuille-champ-long' : '') })
        : h('input', { type: opts.type || 'text', inputmode: opts.mode || null, class: 'feuille-champ', maxlength: opts.court ? String(opts.court) : null });
      champ.value = brut;
      champ.setAttribute('aria-label', libelle);
      if (opts.aide) champ.placeholder = opts.aide;
      corps = h('div', { class: 'feuille-ligne' }, champ, opts.suffixe ? h('span', { class: 'feuille-suffixe' }, opts.suffixe) : null);
      if (opts.propositions) {
        const liste = typeof opts.propositions === 'function' ? opts.propositions() : opts.propositions;
        corps = h('div', {}, corps, propositionsSous(champ, liste));
      }
    }
    const ok = h('button', { type: 'button', class: 'primary' }, 'Enregistrer');
    const non = h('button', { type: 'button', class: 'secondary' }, 'Annuler');
    const feuille = h('dialog', { class: 'feuille-saisie', 'aria-label': `Modifier : ${libelle}` }, h('h2', { class: 'feuille-titre' }, libelle), corps,
      h('div', { class: 'feuille-boutons' }, non, ok));
    const marque = h('div', { class: 'saisie-champ', hidden: true });
    dd.append(marque);
    // Fermée par nous ou par quiconque (close()) : la marque s'en va, la page peut se redessiner.
    // Une autre adresse (bouton retour du téléphone, lien) : la fenêtre se ferme sans rien enregistrer.
    const adresse = location.hash;
    const surAdresse = () => { if (location.hash !== adresse && !ok.disabled) fermer(); };
    addEventListener('hashchange', surAdresse);
    feuille.addEventListener('close', () => { removeEventListener('hashchange', surAdresse); feuille.remove(); marque.remove(); fini(); });
    const fermer = () => { if (feuille.open) feuille.close(); };
    const valider = async () => {
      if (ok.disabled) return;
      const brutSaisi = choix ? choisi : champ.value;
      let v;
      try { v = opts.convertir ? opts.convertir(brutSaisi) : brutSaisi; } catch (e) { prevenir(e.message); return; }
      if (memeValeur(v, ancienne())) { fermer(); return; }
      if (!await confirmerChangement(v)) return;
      retirerAnnuler();
      champ?.blur();
      ok.disabled = true;
      boutonCharge(ok, true);
      marque.dataset.envoi = '1';
      if (!await opts.enregistrer(v)) { ok.disabled = false; boutonCharge(ok, false); delete marque.dataset.envoi; return; }
      fermer();
      offrirAnnuler(v);
    };
    ok.addEventListener('click', valider);
    non.addEventListener('click', fermer);
    // Un toucher à côté ne ferme plus (Tanguy 29/12 : « quand on clique à côté d'une popup ça ne devrait pas nous faire
    // quitter ») : Annuler, Échap ou le bouton retour. Une saisie changée demande d'abord si on l'abandonne.
    const change = () => (choix ? choisi : champ.value) !== (choix && opts.liste ? (opts.valeur || '') : brut);
    feuille.addEventListener('cancel', async (e) => {
      e.preventDefault();
      if (ok.disabled) return;
      // Échap est un geste voulu : il annule tout de suite. Seul un long texte changé demande avant d'être perdu.
      if (!change() || !(champ && champ.tagName === 'TEXTAREA') || await demander('Abandonner la modification ?', { oui: 'Abandonner', non: 'Continuer' })) fermer();
    });
    feuille.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'BUTTON' && !e.target.classList.contains('feuille-choix'))) return;
      e.preventDefault();
      valider();
    });
    document.body.append(feuille);
    feuille.showModal();
    // Le choix actuel se voit tout de suite, même au bas d'une longue liste.
    corps.querySelector('.coche')?.scrollIntoView({ block: 'nearest' });
    // Sur ordinateur, la main va au champ (Entrée, Échap tout de suite) ; au téléphone le clavier attend le doigt (clavier.js).
    if (!auTelephone()) {
      if (champ) { champ.focus(); champ.select?.(); } else corps.querySelector('.coche')?.focus();
    }
  });
  lecture();
  return [dt, dd];
}

// La même fenêtre « Modifier » pour plusieurs champs d'un coup (volumes d'une tablette…) : champs [{ nom, libelle,
// valeur, type, mode, aide, suffixe }], enregistrer({ nom: texte }) → promesse (vraie si enregistré). Rend true si enregistré.
export function modifierDansFenetre(titre, champs, enregistrer) {
  return new Promise((fini) => {
    const entrees = champs.map((c) => {
      const input = h('input', { type: c.type || 'text', inputmode: c.mode || null, class: 'feuille-champ', placeholder: c.aide || null, 'aria-label': c.libelle });
      input.value = c.valeur == null ? '' : String(c.valeur);
      return [c.nom, input, h('label', { class: 'feuille-etiquette' }, h('span', {}, c.libelle),
        h('span', { class: 'feuille-ligne' }, input, c.suffixe ? h('span', { class: 'feuille-suffixe' }, c.suffixe) : null))];
    });
    const ok = h('button', { type: 'button', class: 'primary' }, 'Enregistrer');
    const non = h('button', { type: 'button', class: 'secondary' }, 'Annuler');
    const feuille = h('dialog', { class: 'feuille-saisie', 'aria-label': titre }, h('h2', { class: 'feuille-titre' }, titre),
      h('div', { class: 'feuille-champs' }, entrees.map(([, , l]) => l)), h('div', { class: 'feuille-boutons' }, non, ok));
    let fait = false;
    // Une autre adresse (bouton retour, lien) : la fenêtre se ferme sans rien enregistrer, comme pour une seule ligne.
    const adresse = location.hash;
    const surAdresse = () => { if (location.hash !== adresse && !ok.disabled) fermer(); };
    addEventListener('hashchange', surAdresse);
    feuille.addEventListener('close', () => { removeEventListener('hashchange', surAdresse); feuille.remove(); fini(fait); });
    const fermer = () => { if (feuille.open) feuille.close(); };
    const valider = async () => {
      if (ok.disabled) return;
      ok.disabled = true;
      boutonCharge(ok, true);
      const valeurs = Object.fromEntries(entrees.map(([n, i]) => [n, i.value]));
      fait = !!await enregistrer(valeurs);
      ok.disabled = false;
      boutonCharge(ok, false);
      if (fait) fermer();
    };
    ok.addEventListener('click', valider);
    non.addEventListener('click', fermer);
    // Pas de fermeture par un toucher à côté (29/12) ; Échap annule.
    feuille.addEventListener('cancel', async (e) => {
      e.preventDefault();
      if (ok.disabled) return;
      fermer();
    });
    feuille.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); valider(); } });
    document.body.append(feuille);
    feuille.showModal();
    if (!auTelephone()) entrees[0]?.[1].focus();
  });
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

// Sur ordinateur (style « Lecture d'abord », choix de Tanguy 29/12) : les fiches se lisent, sans crayon ni survol, et un
// petit « Modifier » par carte ouvre une fenêtre avec toutes ses lignes modifiables. Chaque ligne changée part par son
// propre enregistrement (celui de ligneModifiable), l'une après l'autre ; une erreur reste dans la fenêtre.
export function modifierCarte(titre, dds) {
  const lignes = dds.map((dd) => dd._modif).filter(Boolean);
  if (!lignes.length) return Promise.resolve(false);
  return new Promise((fini) => {
    const entrees = lignes.map((m) => {
      const { libelle, opts } = m;
      const choix = opts.liste || (opts.options ? opts.options.map(([valeur, t]) => ({ valeur, titre: t })) : null);
      const brut = opts.liste ? (opts.valeur || '') : (opts.valeur == null ? '' : String(opts.valeur));
      let champ;
      if (choix) {
        champ = h('select', { class: 'feuille-champ' }, choix.map((c) => h('option', { value: c.valeur }, c.titre)));
        champ.value = brut;
      } else {
        const long = opts.long || /commentaire|remarque|note|message/i.test(libelle);
        champ = long || (!opts.type && !opts.mode && !opts.court && brut.length > 24)
          ? h('textarea', { rows: long ? 4 : 2, class: 'feuille-champ' })
          : h('input', { type: opts.type || 'text', inputmode: opts.mode || null, class: 'feuille-champ', maxlength: opts.court ? String(opts.court) : null });
        champ.value = brut;
        if (opts.aide) champ.placeholder = opts.aide;
        // Vendeurs déjà utilisés proposés sous le champ (sans majuscules ni accents), comme pour une seule ligne.
        if (opts.propositions) {
          const liste = typeof opts.propositions === 'function' ? opts.propositions() : opts.propositions;
          m.datalist = propositionsSous(champ, (liste || []).map((x) => (typeof x === 'string' ? x : (x.valeur || x.titre || ''))));
        }
      }
      champ.setAttribute('aria-label', libelle);
      const etiquette = h('label', { class: 'feuille-etiquette' }, h('span', {}, libelle),
        h('span', { class: 'feuille-ligne' }, champ, opts.suffixe ? h('span', { class: 'feuille-suffixe' }, opts.suffixe) : null), m.datalist || null);
      return { m, champ, brut, etiquette };
    });
    // opts.si(lire) : ligne montrée seulement selon ce qui est choisi plus haut (catégorie d'un article, 29/12). Cachée,
    // elle ne s'enregistre pas. lire('Catégorie') : valeur du champ, null s'il est caché ou absent.
    const cachee = (e) => e.etiquette.style.display === 'none';
    const lire = (libelle) => { const e = entrees.find((x) => x.m.libelle === libelle); return e && !cachee(e) ? e.champ.value : null; };
    const ajuster = () => entrees.forEach((e) => { if (e.m.opts.si) e.etiquette.style.display = e.m.opts.si(lire) ? '' : 'none'; });
    entrees.forEach((e) => e.champ.addEventListener('change', ajuster));
    ajuster();
    const msg = h('p', { class: 'feuille-erreur error', hidden: true });
    const ok = h('button', { type: 'button', class: 'primary' }, 'Enregistrer');
    const non = h('button', { type: 'button', class: 'secondary' }, 'Annuler');
    const feuille = h('dialog', { class: 'feuille-saisie feuille-carte', 'aria-label': `Modifier : ${titre}` }, h('h2', { class: 'feuille-titre' }, titre),
      h('div', { class: 'feuille-champs' }, entrees.map((e) => e.etiquette)), msg, h('div', { class: 'feuille-boutons' }, non, ok));
    let fait = false;
    // Une autre adresse (bouton retour, lien) : la fenêtre se ferme sans rien enregistrer, comme pour une seule ligne.
    const adresse = location.hash;
    const surAdresse = () => { if (location.hash !== adresse && !ok.disabled) fermer(); };
    addEventListener('hashchange', surAdresse);
    feuille.addEventListener('close', () => { removeEventListener('hashchange', surAdresse); feuille.remove(); fini(fait); });
    const fermer = () => { if (feuille.open) feuille.close(); };
    const valider = async () => {
      if (ok.disabled) return;
      msg.hidden = true;
      // D'abord tout lire : une valeur illisible arrête avant le moindre envoi.
      const changes = [];
      for (const e of entrees) {
        const saisi = e.champ.value;
        if (saisi === e.brut || cachee(e)) continue;
        let v;
        try { v = e.m.opts.convertir ? e.m.opts.convertir(saisi) : saisi; } catch (err) { msg.textContent = `${e.m.libelle} : ${err.message}`; msg.hidden = false; e.champ.focus(); return; }
        if (memeValeur(v, e.m.ancienne())) continue;
        changes.push([e, v]);
      }
      if (!changes.length) { fermer(); return; }
      for (const [e, v] of changes) if (!await e.m.confirmerChangement(v)) return;
      retirerAnnuler();
      ok.disabled = true;
      boutonCharge(ok, true);
      for (const [e, v] of changes) {
        if (!await e.m.opts.enregistrer(v)) {
          ok.disabled = false; boutonCharge(ok, false);
          msg.textContent = `${e.m.libelle} : pas enregistré. Réessayez.`; msg.hidden = false;
          return;
        }
        e.brut = e.champ.value;
        fait = true;
      }
      fermer();
      // « Annuler » dans la bulle remet tout ce qui vient de changer, comme pour une seule ligne.
      const avant = changes.map(([e, v]) => [e, e.m.ancienne(), v]);
      if (avant.every(([e, a]) => a !== undefined && e.m.opts.annulable !== false)) {
        proposerAnnuler(async () => { for (const [e, a] of avant) if (!await e.m.opts.enregistrer(a)) return false; return true; });
      }
    };
    ok.addEventListener('click', valider);
    non.addEventListener('click', fermer);
    feuille.addEventListener('cancel', (e) => { e.preventDefault(); if (!ok.disabled) fermer(); });
    feuille.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); valider(); } });
    document.body.append(feuille);
    feuille.showModal();
    entrees[0].champ.focus();
  });
}
