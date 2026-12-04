// gestion.js, chapitre 5 : Navigation
import { menusDansLaPage } from '../dialogue.js';
import { $ } from './00-debut.js';
import {
  remplirCommande, remplirPageSim, remplirPageAccessoire, remplirTablette, remplirPageDepense, remplirNouveau,
  chargerClients, remplirLiensFamille, remplirClient,
} from './liens.js';
import {
  donnees, prenomAdmin, fixerFiltreDepenses, connecte, stopReleves, fixerStopReleves, clients, clientsLus,
} from './etat.js';

// ---------- Navigation ----------

const memoire = {
  lire: (k, defaut) => { try { return localStorage.getItem(k) || defaut; } catch (e) { return defaut; } },
  ecrire: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* navigation privée */ } },
};

// Menus « + Ajouter » et « ⋯ » écrits dans admin.html : montés une fois, leurs boutons gardent leur id.
menusDansLaPage();

const TITRES = {
  accueil: 'Accueil',
  commandes: 'Clients',
  clients: 'Clients',
  stock: 'Matériel',
  compta: 'Comptabilité',
  statistiques: 'Site',
  validation: 'Validation',
  outils: 'Réglages',
  aide: 'Que faire si…', // guide des pépins courants (admin.html, section « aide »)
  tablette: 'Tablette',
  commande: 'Commande',
  client: 'Client',
  depense: 'Dépense',
  sim: 'Carte SIM',
  accessoire: 'Accessoire',
  nouveau: 'Ajouter',
};
// Pages d'une fiche (#tablette/id, #commande/id) : le menu garde sa section allumée.
const PARENTS = { tablette: 'stock', commande: 'commandes', client: 'commandes', depense: 'compta', sim: 'stock', accessoire: 'stock', nouveau: 'compta', validation: 'outils' };
// Six rubriques (organisation du 20/11) : certaines rassemblent plusieurs pages, reliées par une barre d'onglets-liens
// en haut (<nav data-sous>). [libellé, adresse, page, onglet] ; l'onglet allumé est celui de l'adresse en cours.
const SOUS_MENUS = {
  clients: [['Clients', '#commandes', 'commandes'], ['Familles', '#clients/familles', 'clients', 'familles'], ['Déclarations', '#clients/declarations', 'clients', 'declarations']],
  site: [['Statistiques', '#statistiques', 'statistiques'], ['Contacts', '#clients/liste', 'clients', 'liste'], ['E-mail d\'information', '#clients/email', 'clients', 'email']],
  reglages: [['Automatique', '#outils/automatique', 'outils', 'automatique'], ['Expédition', '#outils/expedition', 'outils', 'expedition'],
    ['Calculs', '#outils/calculs', 'outils', 'calculs'], ['Maintenance', '#outils/maintenance', 'outils', 'maintenance'], ['Validation', '#validation', 'validation']],
};
// Onglets de la page Clients rangés dans la rubrique Site (contacts sans commande, e-mail d'information).
const ONGLETS_SITE = ['liste', 'email'];
document.querySelectorAll('nav[data-sous]').forEach((nav) => {
  nav.replaceChildren(...SOUS_MENUS[nav.dataset.sous].map(([texte, href, page, onglet]) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = texte;
    a.dataset.page = page;
    if (onglet) a.dataset.versOnglet = onglet; // pas data-onglet : ce lien n'est pas un onglet de choisirOnglet
    return a;
  }));
});
// Anciennes pages devenues des onglets (liens déjà notés, favoris) : #familles → #clients/familles.
// Stock > Achats est devenu le filtre « Matériel » des dépenses ; Rentabilité est dans Bilan, Registres dans Déclarations.
const ANCIENNES = {
  familles: 'clients/familles', factures: 'compta/factures', 'stock/achats': 'compta/depenses',
  'compta/rentabilite': 'compta/bilan/rentabilite', 'compta/registres': 'compta/impots/registres',
  // Ancien nom de l'onglet des déclarations, devenu « impots » (SASU, 28/11/2026).
  'compta/urssaf': 'compta/impots',
};
const AVEC_PERIODE = ['compta'];


function pageCourante() {
  const p = location.hash.slice(1).split('/')[0];
  return TITRES[p] ? p : 'accueil';
}

// Onglets d'une page (#compta/impots) : un seul bloc affiché à la fois, le dernier choisi est retenu.
function choisirOnglet(page, nom) {
  const panneau = document.querySelector(`[data-panneau="${page}"]`);
  const boutons = [...panneau.querySelectorAll('.onglets [data-onglet]')];
  if (!boutons.length) return;
  const noms = boutons.map((b) => b.dataset.onglet);
  if (!noms.includes(nom)) nom = memoire.lire(`papote-onglet-${page}`, noms[0]);
  if (!noms.includes(nom)) nom = noms[0];
  memoire.ecrire(`papote-onglet-${page}`, nom);
  for (const b of boutons) {
    b.classList.toggle('actif', b.dataset.onglet === nom);
    b.setAttribute('aria-selected', String(b.dataset.onglet === nom));
  }
  panneau.querySelectorAll('[data-onglet]:not(button)').forEach((el) => { el.hidden = el.dataset.onglet !== nom; });
}
document.querySelectorAll('[data-panneau] .onglets [data-onglet]').forEach((b) => {
  b.setAttribute('role', 'tab');
  b.addEventListener('click', () => {
    const page = b.closest('[data-panneau]').dataset.panneau;
    history.replaceState(null, '', `#${page}/${b.dataset.onglet}`);
    choisirOnglet(page, b.dataset.onglet);
    montrerRecherche(page);
  });
});
// Rangées de pastilles et d'onglets qui défilent (téléphone) : la classe « suite » estompe le bord droit tant qu'il
// reste quelque chose à voir de ce côté (admin-ui.css). Recalculé quand la page change, qu'on défile ou qu'on tourne l'écran.
let suitePrevue = false;
function majSuites() {
  suitePrevue = false;
  for (const r of document.querySelectorAll('.filtres, .onglets')) {
    if (!r.clientWidth) continue;
    // L'onglet ou la pastille en cours doit se voir : on l'amène dans la rangée quand il change.
    const actif = r.querySelector(':scope > .actif');
    if (actif && actifVu.get(r) !== actif) {
      actifVu.set(r, actif);
      const debut = actif.offsetLeft - r.offsetLeft;
      if (debut < r.scrollLeft || debut + actif.offsetWidth > r.scrollLeft + r.clientWidth - 28) r.scrollLeft = Math.max(0, debut - 16);
    }
    r.classList.toggle('suite', r.scrollLeft + r.clientWidth < r.scrollWidth - 2);
  }
}
const actifVu = new WeakMap();
function prevoirSuites() { if (!suitePrevue) { suitePrevue = true; requestAnimationFrame(majSuites); } }
new MutationObserver(prevoirSuites).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
window.addEventListener('resize', prevoirSuites);
document.addEventListener('scroll', (e) => { if (e.target.classList?.contains('filtres') || e.target.classList?.contains('onglets')) prevoirSuites(); }, true);
prevoirSuites();

// La recherche (commandes, tablettes, dépenses) ne sert pas sur les pages de chiffres : Site, et Comptabilité hors Dépenses.
function montrerRecherche(page) {
  const onglet = document.querySelector(`[data-panneau="${page}"] .onglets button[data-onglet].actif`)?.dataset.onglet;
  const site = page === 'statistiques' || (page === 'clients' && ONGLETS_SITE.includes(onglet));
  document.querySelector('.contenu-tete .recherche').hidden = site || (page === 'compta' && onglet !== 'depenses');
}

// Adresses qui ouvrent une page sur un bloc précis (id de l'élément) plutôt qu'en haut.
const ANCRES = { 'compta/depenses/releve': 'courrier', 'compta/bilan/rentabilite': 'rentabilite', 'compta/impots/registres': 'registres' };

let pageVue = null; // dernière page affichée (afficherPage), pour n'animer le titre que quand on en change
function afficherPage() {
  const morceaux = location.hash.slice(1).split('/');
  const ancienne = ANCIENNES[morceaux.slice(0, 2).join('/')] || ANCIENNES[morceaux[0]];
  if (ancienne) history.replaceState(null, '', `#${ancienne}`);
  if (morceaux.slice(0, 2).join('/') === 'stock/achats') fixerFiltreDepenses('materiel');
  const page = pageCourante();
  document.querySelectorAll('[data-panneau]').forEach((p) => { p.hidden = p.dataset.panneau !== page; });
  // Page d'une famille (#clients/familles/fid) : titre « Famille », pas « Clients ».
  const [, onglet, fiche] = location.hash.slice(1).split('/');
  choisirOnglet(page, location.hash.slice(1).split('/')[1]);
  // Onglet vraiment montré (celui de l'adresse, ou le dernier choisi) : il dit dans quelle rubrique on est.
  const ongletVu = document.querySelector(`[data-panneau="${page}"] .onglets button[data-onglet].actif`)?.dataset.onglet || onglet;
  const menu = page === 'clients' ? (ONGLETS_SITE.includes(ongletVu) ? 'statistiques' : 'commandes') : PARENTS[page] || page;
  document.querySelectorAll('.nav a[data-page]').forEach((a) => {
    a.classList.toggle('actif', a.dataset.page === menu);
  });
  document.querySelectorAll(`[data-panneau="${page}"] nav[data-sous]`).forEach((nav) => {
    const rubrique = { commandes: 'clients', statistiques: 'site', outils: 'reglages' }[menu];
    nav.hidden = nav.dataset.sous !== rubrique;
    nav.querySelectorAll('a').forEach((a) => a.classList.toggle('actif', a.dataset.page === page && (!a.dataset.versOnglet || a.dataset.versOnglet === ongletVu)));
  });
  const titre = page === 'clients' && onglet === 'familles' && fiche ? 'Famille' : menu === 'statistiques' ? 'Site' : TITRES[page];
  const texteTitre = page === 'accueil' ? `Bonjour${prenomAdmin ? ` ${prenomAdmin}` : ''}` : titre;
  // Le grand titre arrive en fondu avec sa page, seulement quand il change vraiment (pas au premier affichage).
  if ($('titre-page').textContent !== texteTitre && pageVue && pageVue !== page) {
    $('titre-page').classList.remove('change');
    void $('titre-page').offsetWidth; // relance le fondu
    $('titre-page').classList.add('change');
  }
  pageVue = page;
  $('titre-page').textContent = texteTitre;
  document.title = `Papote · ${titre}`;
  // Fiche (commande, tablette, carte SIM…) : son propre titre suffit, le lien « ‹ Clients » remonte à la place du grand titre.
  document.querySelector('.contenu').classList.toggle('page-fiche', !!document.querySelector(`[data-panneau="${page}"] > p > a.retour`));
  $('periode').hidden = !AVEC_PERIODE.includes(page);
  montrerRecherche(page);
  $('p-etat').hidden = !AVEC_PERIODE.includes(page);
  // Adresse avec une ancre (ANCRES) : la page s'ouvre sur ce bloc ; sinon en haut.
  const ancre = ANCRES[location.hash.slice(1)];
  const placer = () => {
    if (!ancre) { window.scrollTo(0, 0); return; }
    if ($(ancre).tagName === 'DETAILS') $(ancre).open = true; // bloc replié (rentabilité) : l'ouvrir en y arrivant
    $(ancre).scrollIntoView({ block: 'center' });
  };
  placer();
  // Téléphone : le menu ☰ se replie juste après et la page restait un peu descendue (titre sous la barre).
  requestAnimationFrame(placer);
  // Clients déjà lus : affichés tout de suite, relus en fond s'ils datent de plus d'une minute.
  if ((page === 'clients' || page === 'client') && connecte && (!clients || Date.now() - clientsLus > 60_000)) chargerClients();
  afficherFiche();
}

// Page tablette : relevés en direct (déclarés ici, afficherFiche les coupe dès le premier affichage).

// Fiche ouverte dans l'adresse (#tablette/id ou #commande/id), redessinée à chaque nouvelle lecture des données.
function afficherFiche() {
  const [page, id, sous] = location.hash.slice(1).split('/');
  if (page !== 'tablette' && stopReleves) { stopReleves(); fixerStopReleves(null); $('dt-agir').dataset.id = ''; }
  if (!donnees || !id) return;
  if (page === 'clients' && id === 'familles' && sous) remplirLiensFamille(decodeURIComponent(sous));
  if (page === 'tablette') remplirTablette(decodeURIComponent(id));
  if (page === 'commande') remplirCommande(decodeURIComponent(id));
  if (page === 'client') remplirClient(decodeURIComponent(id));
  if (page === 'depense') remplirPageDepense(decodeURIComponent(id));
  if (page === 'sim') remplirPageSim(decodeURIComponent(id));
  if (page === 'accessoire') remplirPageAccessoire(decodeURIComponent(id));
  if (page === 'nouveau') remplirNouveau(id);
}
window.addEventListener('hashchange', afficherPage);

// Téléphone : menu ☰ qui se déplie sous la barre du haut, refermé dès qu'on choisit une page.
function ouvrirMenu(ouvert) {
  document.querySelector('.nav').classList.toggle('ouvert', ouvert);
  $('nav-menu').setAttribute('aria-expanded', String(ouvert));
}
$('nav-menu').addEventListener('click', () => ouvrirMenu(!document.querySelector('.nav').classList.contains('ouvert')));
window.addEventListener('hashchange', () => ouvrirMenu(false));
// pointerdown, pas click : Safari iPhone n'envoie pas de click sur un simple texte, le menu restait ouvert.
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.nav')) ouvrirMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ouvrirMenu(false); });
afficherPage();


export { pageCourante, afficherFiche };
