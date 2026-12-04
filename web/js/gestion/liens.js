// Ce qu'un chapitre de gestion.js utilise d'un chapitre chargé APRÈS lui (fichier écrit par outils/ranger/decouper.mjs).
// Les chapitres se chargent dans l'ordre de leur numéro ; un chapitre n'importe donc directement que les précédents.
// Chaque valeur ci-dessous est posée par son chapitre au moment où il se charge, et ne sert qu'ensuite (au toucher,
// à l'arrivée d'une donnée…), comme quand tout était dans un seul fichier.
export let majAttente; // 06-chargement.js
export function lierMajAttente(v) { majAttente = v; }
export let changerPeriode; // 07-periode.js
export function lierChangerPeriode(v) { changerPeriode = v; }
export let etiquettePeriode; // 07-periode.js
export function lierEtiquettePeriode(v) { etiquettePeriode = v; }
export let lireStripeAnnee; // 07-periode.js
export function lierLireStripeAnnee(v) { lireStripeAnnee = v; }
export let afficherAccueil; // 09-accueil.js
export function lierAfficherAccueil(v) { afficherAccueil = v; }
export let afficherCommandes; // 10-commandes.js
export function lierAfficherCommandes(v) { afficherCommandes = v; }
export let remplirCommande; // 10-commandes.js
export function lierRemplirCommande(v) { remplirCommande = v; }
export let afficherStock; // 11-stock.js
export function lierAfficherStock(v) { afficherStock = v; }
export let afficherSim; // 12-lignes-sim.js
export function lierAfficherSim(v) { afficherSim = v; }
export let alertesSim; // 12-lignes-sim.js
export function lierAlertesSim(v) { alertesSim = v; }
export let fin4; // 12-lignes-sim.js
export function lierFin4(v) { fin4 = v; }
export let lignesSim; // 12-lignes-sim.js
export function lierLignesSim(v) { lignesSim = v; }
export let ouvrirSim; // 12-lignes-sim.js
export function lierOuvrirSim(v) { ouvrirSim = v; }
export let remplirPageSim; // 12-lignes-sim.js
export function lierRemplirPageSim(v) { remplirPageSim = v; }
export let accessoiresAPrevoir; // 13-accessoires.js
export function lierAccessoiresAPrevoir(v) { accessoiresAPrevoir = v; }
export let afficherAccessoires; // 13-accessoires.js
export function lierAfficherAccessoires(v) { afficherAccessoires = v; }
export let blocAlertes; // 13-accessoires.js
export function lierBlocAlertes(v) { blocAlertes = v; }
export let remplirPageAccessoire; // 13-accessoires.js
export function lierRemplirPageAccessoire(v) { remplirPageAccessoire = v; }
export let courrielsAFaire; // 14-agir-sur-une-tablette-a.js
export function lierCourrielsAFaire(v) { courrielsAFaire = v; }
export let courrielsRegles; // 14-agir-sur-une-tablette-a.js
export function lierCourrielsRegles(v) { courrielsRegles = v; }
export let fichesAchetees; // 14-agir-sur-une-tablette-a.js
export function lierFichesAchetees(v) { fichesAchetees = v; }
export let lienAchat; // 14-agir-sur-une-tablette-a.js
export function lierLienAchat(v) { lienAchat = v; }
export let listeAchats; // 14-agir-sur-une-tablette-a.js
export function lierListeAchats(v) { listeAchats = v; }
export let marquerReseauVu; // 14-agir-sur-une-tablette-a.js
export function lierMarquerReseauVu(v) { marquerReseauVu = v; }
export let ouvrirTablette; // 14-agir-sur-une-tablette-a.js
export function lierOuvrirTablette(v) { ouvrirTablette = v; }
export let remplirTablette; // 14-agir-sur-une-tablette-a.js
export function lierRemplirTablette(v) { remplirTablette = v; }
export let afficherFactures; // 15-factures.js
export function lierAfficherFactures(v) { afficherFactures = v; }
export let afficherBilan; // 16-comptabilite.js
export function lierAfficherBilan(v) { afficherBilan = v; }
export let afficherCompta; // 16-comptabilite.js
export function lierAfficherCompta(v) { afficherCompta = v; }
export let remplirPageDepense; // 16-comptabilite.js
export function lierRemplirPageDepense(v) { remplirPageDepense = v; }
export let allerNouveau; // 17-fenetres-et-formulaires.js
export function lierAllerNouveau(v) { allerNouveau = v; }
export let dateSaisie; // 17-fenetres-et-formulaires.js
export function lierDateSaisie(v) { dateSaisie = v; }
export let enregistrer; // 17-fenetres-et-formulaires.js
export function lierEnregistrer(v) { enregistrer = v; }
export let fermerNouveau; // 17-fenetres-et-formulaires.js
export function lierFermerNouveau(v) { fermerNouveau = v; }
export let message; // 17-fenetres-et-formulaires.js
export function lierMessage(v) { message = v; }
export let preparerFormulaires; // 17-fenetres-et-formulaires.js
export function lierPreparerFormulaires(v) { preparerFormulaires = v; }
export let remplirNouveau; // 17-fenetres-et-formulaires.js
export function lierRemplirNouveau(v) { remplirNouveau = v; }
export let enEuros; // 18-lecture-automatique-des-factures.js
export function lierEnEuros(v) { enEuros = v; }
export let materielLu; // 18-lecture-automatique-des-factures.js
export function lierMaterielLu(v) { materielLu = v; }
export let afficherAutomatique; // 19-automatismes.js
export function lierAfficherAutomatique(v) { afficherAutomatique = v; }
export let afficherGraphiques; // 21-graphiques.js
export function lierAfficherGraphiques(v) { afficherGraphiques = v; }
export let afficherImpots; // 22-impot-sur-les-societes.js
export function lierAfficherImpots(v) { afficherImpots = v; }
export let afficherTva; // 24-franchise-de-tva.js
export function lierAfficherTva(v) { afficherTva = v; }
export let franchiseTva; // 24-franchise-de-tva.js
export function lierFranchiseTva(v) { franchiseTva = v; }
export let afficherReglagesCalculs; // 25-rentabilite-par-formule.js
export function lierAfficherReglagesCalculs(v) { afficherReglagesCalculs = v; }
export let afficherRentabilite; // 25-rentabilite-par-formule.js
export function lierAfficherRentabilite(v) { afficherRentabilite = v; }
export let afficherExpediteur; // 26-adresse-des-etiquettes-sendcloud.js
export function lierAfficherExpediteur(v) { afficherExpediteur = v; }
export let afficherCourrier; // 28-factures-recues-par-e-mail.js
export function lierAfficherCourrier(v) { afficherCourrier = v; }
export let afficherArchives; // 29-livres-comptables-archives-cloture-du.js
export function lierAfficherArchives(v) { afficherArchives = v; }
export let controleVentes; // 29-livres-comptables-archives-cloture-du.js
export function lierControleVentes(v) { controleVentes = v; }
export let chargerClients; // 30-clients-et-e-mails-d.js
export function lierChargerClients(v) { chargerClients = v; }
export let remplirClient; // 30-clients-et-e-mails-d.js
export function lierRemplirClient(v) { remplirClient = v; }
export let remplirLiensFamille; // 30-clients-et-e-mails-d.js
export function lierRemplirLiensFamille(v) { remplirLiensFamille = v; }
export let recevoirTablette; // 31-reception-d-une-tablette-pas.js
export function lierRecevoirTablette(v) { recevoirTablette = v; }
