// Variables de gestion.js que plusieurs chapitres modifient, ou qu'un chapitre lit avant celui qui les déclarait
// (fichier écrit par outils/ranger/decouper.mjs). Un import ne peut pas être modifié : on passe par « fixerXxx ».
export let donnees = null; // gestionDonnees
export function fixerDonnees(v) { return donnees = v; }
export let stripe = null; // gestionStripe pour la période choisie
export function fixerStripe(v) { return stripe = v; }
export let stripeMois = null; // le mois en cours (accueil), tiré de stripeAnnee
export function fixerStripeMois(v) { return stripeMois = v; }
export let stripeAnnee = null; // gestionStripe pour l'année civile en cours (franchise de TVA)
export function fixerStripeAnnee(v) { return stripeAnnee = v; }
export let stripeTotal = null; // gestionStripe depuis le début de Papote (résultat total de l'accueil)
export function fixerStripeTotal(v) { return stripeTotal = v; }
export let periode = null; // { debut, fin } en millisecondes, fin exclue
export function fixerPeriode(v) { return periode = v; }
export let prenomAdmin = ''; // prénom du compte connecté, pour « Bonjour Tanguy » sur l'accueil
export function fixerPrenomAdmin(v) { return prenomAdmin = v; }
export let filtreDepenses = ''; // filtre en pastille des dépenses ('' = toutes, 'materiel'…), posé aussi par #stock/achats
export function fixerFiltreDepenses(v) { return filtreDepenses = v; }
export let connecte = false; // connexion admin faite (onAuthStateChanged plus bas)
export function fixerConnecte(v) { return connecte = v; }
export let stopReleves = null;
export function fixerStopReleves(v) { return stopReleves = v; }
export let stopOrdre = null;
export function fixerStopOrdre(v) { return stopOrdre = v; }
export let membreTablette = null; // dernière fiche de membre lue (version, batterie, SIM, en ligne)
export function fixerMembreTablette(v) { return membreTablette = v; }
export let familleTablette = null; // volumes de la famille
export function fixerFamilleTablette(v) { return familleTablette = v; }
export let chargementRate = false; // erreur du serveur : le bandeau rouge le dit, plus de lignes fantômes sans fin
export function fixerChargementRate(v) { return chargementRate = v; }
export let vueCommandes = null; // liste affichée dans Commandes (a-envoyer, en-route, retour, toutes)
export function fixerVueCommandes(v) { return vueCommandes = v; }
export let clients = null;
export function fixerClients(v) { return clients = v; }
export let clientsLus = 0;
export function fixerClientsLus(v) { return clientsLus = v; }
