// gestion.js, chapitre 6 : Chargement
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { appeler, donnees as lireDonnees, reveiller } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { h } from './01-mise-en-forme.js';
import { DEBUT_PAPOTE, erreur } from './04-etat.js';
import { afficherFiche } from './05-navigation.js';
import {
  lireStripeAnnee, changerPeriode, afficherAccueil, afficherCommandes, afficherStock, afficherSim,
  afficherAccessoires, afficherFactures, afficherBilan, afficherCompta, preparerFormulaires, afficherGraphiques,
  afficherImpots, afficherRentabilite, afficherReglagesCalculs, afficherExpediteur, chargerClients, lierMajAttente,
} from './liens.js';
import {
  donnees, fixerDonnees, stripe, fixerStripeMois, stripeAnnee, fixerStripeAnnee, fixerStripeTotal, fixerPrenomAdmin,
  connecte, fixerConnecte, chargementRate, fixerChargementRate,
} from './etat.js';

lierMajAttente(majAttente);

// ---------- Chargement ----------

// Tant que les données ne sont pas arrivées, chaque page montre des lignes fantômes sous ses onglets (comme l'accueil),
// au lieu d'une page blanche ou de cartes vides avec leur seul titre (revue des écrans de chargement, 1/12). La
// comptabilité attend aussi Stripe. statistiques.js pose la même classe « attend » sur sa page.
const PAGES_QUI_ATTENDENT = ['stock', 'compta', 'statistiques', 'outils', 'tablette', 'client', 'sim', 'nouveau', 'accessoire', 'depense', 'commande'];
for (const nom of PAGES_QUI_ATTENDENT) {
  const page = document.querySelector(`[data-panneau="${nom}"]`);
  if (!page || page.querySelector(':scope > .fantome-page')) continue;
  const carte = () => h('div', { class: 'card' }, h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }));
  page.insertBefore(h('div', { class: 'fantome-page', role: 'status', 'aria-label': 'Chargement' }, carte(), carte()),
    page.querySelector(':scope > :not(.onglets):not(p):not(h2)'));
}
function majAttente() {
  for (const nom of PAGES_QUI_ATTENDENT) {
    if (nom === 'statistiques') continue;
    document.querySelector(`[data-panneau="${nom}"]`)?.classList.toggle('attend', connecte && !chargementRate && (!donnees || (nom === 'compta' && !stripe)));
  }
}

// L'écran d'ouverture s'efface en fondu dès les premières données (ou sans connexion).
function fermerChargement() {
  const e = $('chargement');
  if (e.hidden || e.classList.contains('parti')) return;
  e.classList.add('parti');
  setTimeout(() => { e.hidden = true; }, 300);
}

onAuthStateChanged(getAuth(getApp('admin')), async (user) => {
  // Compte sans le badge administrateur : rien n'est chargé (admin.js le déconnecte et l'explique).
  if (user && (await user.getIdTokenResult().catch(() => null))?.claims?.admin !== true) user = null;
  fixerConnecte(!!user);
  fixerPrenomAdmin(((user && user.displayName) || '').trim().split(/\s+/)[0] || '');
  if (!user) { fermerChargement(); return; }
  // La page apparaît tout de suite (menu, titres, cartes fantômes) ; les chiffres arrivent dedans,
  // au lieu d'un logo qui attend que toutes les données soient là (relecture du 28/10).
  if (!donnees) {
    $('kpi-mois').replaceChildren(...[0, 1, 2, 3].map(() => h('div', { class: 'stat fantome', 'aria-hidden': 'true' }, h('span', {}, '0'), h('p', {}, 'chargement'))));
    $('a-faire').replaceChildren(h('li', {}, h('div', { role: 'status', 'aria-label': 'Chargement' }, h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }))));
  }
  majAttente();
  fermerChargement();
  reveiller();
  // Lus dès la connexion, pour que la page Clients s'ouvre sans attendre.
  chargerClients();
  chargerDonnees();
  chargerMois();
  changerPeriode();
});

// Relevés des tablettes lus après les données de gestion : l'accueil reprend leurs alertes de réseau mobile.
document.addEventListener('papote:sim', () => { if (donnees) afficherAccueil(); });

document.addEventListener('papote:maj', () => {
  chargerDonnees();
  chargerMois();
  changerPeriode();
});

async function chargerDonnees() {
  fixerChargementRate(false);
  try {
    fixerDonnees(await lireDonnees());
    $('erreur').hidden = true;
    preparerFormulaires();
    afficherTout();
  } catch (e) {
    erreur(e);
  }
  // Premier chargement terminé (ou en erreur) : l'indicateur d'ouverture disparaît.
  fermerChargement();
}

async function chargerMois() {
  const n = new Date();
  try {
    fixerStripeAnnee(await lireStripeAnnee(true));
    const debutMois = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
    fixerStripeMois({ ...stripeAnnee, mouvements: stripeAnnee.mouvements.filter((m) => m.le >= debutMois) });
    afficherAccueil();
    if (donnees) afficherImpots();
    // Les années précédentes ne sont lues qu'à partir de 2027 : avant, l'année en cours est le total.
    fixerStripeTotal(n.getFullYear() > new Date(DEBUT_PAPOTE).getFullYear()
      ? await appeler('gestionStripe', { debut: DEBUT_PAPOTE, fin: new Date(n.getFullYear() + 1, 0, 1).getTime() }) : stripeAnnee);
    afficherAccueil();
  } catch (e) {
    console.warn('Stripe (mois en cours)', e);
  }
}

function afficherTout() {
  majAttente();
  if (donnees) {
    afficherAccueil();
    afficherStock();
    afficherSim();
    afficherAccessoires();
    afficherCommandes();
    afficherExpediteur();
    afficherReglagesCalculs();
    afficherFiche();
  }
  if (donnees && stripe) {
    afficherBilan();
    afficherFactures();
    afficherCompta();
    afficherGraphiques();
    afficherImpots();
    afficherRentabilite();
  }
}


export { chargerDonnees, afficherTout };
