// Garde-fous des actions de l'admin selon l'état réel (Tanguy, 30/10 : « impossible d'envoyer une étiquette de
// retour sur une tablette pas commandée ni reçue »). L'admin ne montre déjà que les bons boutons ; le serveur
// revérifie ici, pour un double-clic, un vieil onglet ou une erreur. Chaque règle rend '' si l'action est
// permise, sinon le message à montrer. Sans dépendance (statuts.test.js).
'use strict';

const { materielParti } = require('./abonnement');

const restitutionDe = (c) => (c && c.restitution && c.restitution.statut) || null;
// Matériel à récupérer chez le client : fin de contrat, changement d'avis, commande offerte d'une famille supprimée.
const RESTITUTION_EN_COURS = ['attendue', 'echec', 'a-recuperer'];
const aRecuperer = (c) => RESTITUTION_EN_COURS.includes(restitutionDe(c));
// Tablette partie de chez Papote (chez le client ou sur la route).
const ETATS_PARTIS = ['envoyee', 'chez-client', 'en-retour'];
// Une tablette dans ces états ne part chez aucun client.
const ETATS_INUTILISABLES = ['perdue', 'hors-service', 'a-reparer'];

// Étiquette Mondial Relay. Aller : seulement pour une commande à envoyer. Retour : seulement s'il y a quelque
// chose à récupérer (fin de contrat, ou tablette remplacée encore chez le client : remplacee = true).
function refusEtiquette(c, sens, { remplacee = false } = {}) {
  if (sens === 'aller') {
    if (c.expedition === 'a-preparer') return '';
    if (c.expedition === 'envoyee') return 'Cette commande est déjà envoyée.';
    if (c.expedition === 'paiement-en-attente') return 'Paiement en attente (SEPA) : la commande ne part pas encore.';
    return "Cette commande n'est pas à envoyer.";
  }
  if (remplacee || restitutionDe(c) === 'a-recuperer') return '';
  // Matériel non rendu déjà prélevé : la tablette peut encore revenir, remboursée à réception (Tanguy, 12/11, A6).
  if (restitutionDe(c) === 'facturee' && materielParti(c)) return '';
  // Retour attendu d'une tablette jamais partie (annulée avant l'envoi) : rien à renvoyer.
  if (aRecuperer(c) && materielParti(c)) return '';
  return "Rien à récupérer chez ce client : pas de fin de contrat ni de tablette remplacée. Pas d'étiquette de retour.";
}

// Tablette de remplacement à envoyer (panne une fois l'ancienne reçue, casse, perte ou vol ; gestion.js remplacer) :
// commande déjà partie, remplacement noté avec sa nouvelle tablette. Son étiquette d'envoi est à part
// (etiquettes.remplacement), une par tablette de remplacement : jamais une deuxième étiquette de l'envoi d'origine.
function remplacementAEnvoyer(c) {
  return Boolean(c && c.remplacement && c.remplacement.nouvelle && materielParti(c));
}

// Tablette réparée ou de remplacement encore chez Papote : « Colis déposé » pas touché, pas allumée chez le client
// (semaine jouée du 31/12 : rien ne le rappelait, et la nuit la notait « Chez le client »). Prélèvement refusé après
// coup (echec) : à part, elle ne part pas. fiche : sa fiche du stock, si on l'a (déjà notée chez le client : partie).
const REMPLACEMENT_A_PARTIR = ['fait', 'reparation', 'preleve'];
function remplacementAPartir(c, fiche = null) {
  const r = (c && c.remplacement) || {};
  if (!remplacementAEnvoyer(c) || c.expedition === 'annulee' || (c.restitution && c.restitution.statut)) return false;
  if (!REMPLACEMENT_A_PARTIR.includes(r.statut) || r.renvoyeeLe || r.arriveeLe) return false;
  return !fiche || !['chez-client', 'perdue', 'hors-service'].includes(fiche.etat);
}

// Deuxième étiquette pour le même sens alors qu'une étiquette payée existe (double clic, vieil onglet) : refusée,
// sauf si l'ancienne a servi (colis livré) ou date de plus de 30 jours (annulée par la nuit si pas déposée).
const ETIQUETTE_JOURS = 30;
function refusEtiquetteEnDouble(c, sens, maintenant) {
  const e = c && c.etiquettes && c.etiquettes[sens];
  if (!e || !e.colis || e.livre) return '';
  if (e.le && maintenant - e.le >= ETIQUETTE_JOURS * 864e5) return '';
  return sens === 'aller'
    ? "Une étiquette d'envoi existe déjà pour cette commande : annulez-la d'abord pour en refaire une."
    : 'Une étiquette de retour existe déjà pour cette commande (lien sur la commande) : annulez-la d\'abord pour en refaire une.';
}

// Retour demandé au client (commande annulée ou abonnement arrêté), rien reçu encore.
const retourDemande = (c) => !(c.restitution || {}).recueLe && Boolean(c.retractation || ['attendue', 'facturee', 'echec'].includes(restitutionDe(c)));

// Ce qui est noté dans « restitution.rembourse » quand le matériel réclamé n'est plus dû (abonnement repris, colis revenu).
// chercher : prélèvement tenté sans paiement noté (réponse perdue, refus relancé dans Stripe) : à retrouver chez Stripe.
const materielARendre = (r, motif) => r.statut === 'facturee' && r.paiement ? { statut: 'a-faire', paiement: r.paiement, motif }
  : ['attendue', 'echec'].includes(r.statut) && r.prelevementTenteLe && !r.recueLe ? { statut: 'a-faire', paiement: null, chercher: true, motif } : null;

// « Reprendre le colis » (09/12) : « Colis déposé » touché trop tôt ou par erreur, le colis est encore chez Tanguy.
// La commande redevient « à préparer » : la tablette, rallumée chez lui, n'entre pas dans la famille.
// Refus (texte affiché) ou ''. dansLaFamille : famille-preparee.js tabletteDansLaFamille.
// perdu : « Colis perdu » (le transporteur a perdu le colis, une autre tablette part) : pas pour une remise en main propre.
function refusReprise(c, { dansLaFamille = false, perdu = false } = {}) {
  if (c.expedition === 'annulee') return 'Cette commande est annulée.';
  if (c.expedition !== 'envoyee') return "Le colis n'est pas noté déposé : rien à reprendre.";
  // Sinon la commande repart à zéro et sa tablette reste « en retour » pour toujours (4e semaine jouée, 01/01).
  if ((c.remplacement || {}).statut === 'attente-retour') return 'Une panne est notée pour cette tablette : touchez d\'abord « La tablette remarche ».';
  if (perdu && c.remise === 'main-propre') return 'La tablette a été remise en main propre : il n\'y a pas de colis perdu.';
  // Entrée chez Papote (23/12) et colis jamais noté retiré par le transporteur : allumée ici après « Colis déposé ».
  const allumeeIci = c.tabletteEntreeLe && ['tablette allumée', 'remise en main propre'].includes((c.preparation || {}).recuPar);
  if (dansLaFamille && !(allumeeIci && !perdu)) return 'La tablette est déjà entrée dans sa famille : elle est chez le client. Le colis ne peut plus être repris.';
  // Commande annulée ou arrêtée pendant que le colis roulait : rien ne repart (colis perdu : gestion.js, gestionReprendreColis).
  if (!perdu && retourDemande(c)) return 'Le client a annulé ou arrêté son abonnement : rien n\'est à renvoyer. Touchez « Colis revenu » (ou « Matériel reçu » si la tablette a déjà été allumée) : il est remboursé et la tablette rentre au stock.';
  const p = c.preparation || {};
  if (p.recuLe != null && p.recuPar !== 'remise en main propre' && !allumeeIci) {
    return 'Le colis est noté arrivé chez le client : il ne peut plus être repris. S\'il revient chez vous, touchez « Colis revenu ».';
  }
  return '';
}

// « Colis envoyé » avec un n° de suivi : commande à envoyer, ou déjà envoyée (numéro corrigé).
// Remise en main propre : seulement une commande à envoyer.
const ANNULATION_MS = 5 * 60e3; // gestionAnnulerCommande : réservée ce temps-là pendant qu'elle est chez Stripe
function refusEnvoi(c, { mainPropre = false, maintenant = Date.now() } = {}) {
  if (c.annulationEnCours && maintenant - c.annulationEnCours < ANNULATION_MS) return 'Cette commande est en train d\'être annulée : ne déposez pas le colis, rechargez la page.';
  if (c.expedition === 'a-preparer') return '';
  if (c.expedition === 'envoyee') return mainPropre ? 'Cette commande est déjà envoyée.' : '';
  if (c.expedition === 'paiement-en-attente') return 'Paiement en attente (SEPA) : la commande ne part pas encore.';
  if (c.expedition === 'annulee') return 'Cette commande est annulée.';
  return "Cette commande n'est pas à envoyer.";
}

// Une tablette ne part jamais sans carte SIM qui a son numéro de ligne (Tanguy, 8/11) : sans numéro, pas de fiche
// contact pour la famille ni de ligne à retrouver. t : fiche stock ; ligne : la carte SIM (sims/{t.simId}) ou null.
// Blocages à demander à l'opérateur sur chaque carte SIM avant son premier départ (Tanguy, 11/11) : seule protection
// qui tient si quelqu'un contourne l'appli de la tablette. Cochés une fois sur la fiche de la carte (sims/{id}.blocages).
const BLOCAGES_SIM = {
  surtaxes: 'appels vers les numéros surtaxés',
  smsPlus: 'SMS+',
  internetPlus: 'achats sur facture (Internet+)',
  etranger: 'appels et SMS vers l\'étranger',
};
const blocagesManquants = (ligne) => Object.keys(BLOCAGES_SIM).filter((k) => !(ligne && ligne.blocages && ligne.blocages[k] === true));

// Hors-forfait bloqué chez l'opérateur (Tanguy, 19/11) : aucun hors-forfait SIM, jamais. Case obligatoire sur
// chaque ligne (sims/{id}.horsForfaitBloque, avec horsForfaitBloqueLe et horsForfaitBloquePar), notée par l'admin ;
// les lignes d'avant démarrent non cochées. Sans elle, pas de départ (étiquette, « Colis déposé », remise en main
// propre, remplacement, tablette passée « envoyée »).
const CASE_HORS_FORFAIT = 'Hors-forfait bloqué chez l\'opérateur';
const horsForfaitBloque = (ligne) => !!(ligne && ligne.horsForfaitBloque === true);
const phraseHorsForfait = (nom) => `La tablette ${nom ? `${nom} ` : ''}attend encore le blocage du hors-forfait sur sa ligne : `
  + `activez-le dans l'espace client de l'opérateur, puis cochez « ${CASE_HORS_FORFAIT} » sur sa carte SIM (Stock, Cartes SIM).`;

function refusSimSansNumero(t, ligne) {
  const nom = `la tablette ${(t && t.ref) || ''}`.trim();
  if (!t || !t.simId) return `Reliez d'abord une carte SIM à ${nom} (Stock, Cartes SIM).`;
  if (!ligne || !String(ligne.numero || '').replace(/\s/g, '')) {
    return `Notez d'abord le numéro de ligne de la carte SIM de ${nom} (Stock, Cartes SIM).`;
  }
  // Ligne suspendue ou résiliée (tablette revenue, forfait coupé en attendant) : pas d'internet chez le client suivant
  // (audit du départ, 11/11). « En stock » passe : la ligne est activée au départ du colis.
  if (ligne.statut === 'suspendue' || ligne.statut === 'resiliee') {
    return `La ligne de la carte SIM de ${nom} est ${ligne.statut === 'suspendue' ? 'suspendue' : 'résiliée'} : ${ligne.statut === 'suspendue' ? 'réactivez-la' : 'mettez une autre carte'} avant l'envoi (Stock, Cartes SIM).`;
  }
  if (!horsForfaitBloque(ligne)) return phraseHorsForfait(t && t.ref);
  const manquants = blocagesManquants(ligne);
  if (manquants.length) {
    return `Activez d'abord chez l'opérateur, puis cochez sur la carte SIM de ${nom} (Stock, Cartes SIM), le blocage : ${manquants.map((k) => BLOCAGES_SIM[k]).join(', ')}.`;
  }
  return '';
}

// Offre unique avec carte SIM (Tanguy, 2026-10-30) : un premier envoi part seulement avec sa tablette reliée
// à la commande (Stock) et une carte SIM, avec son numéro, reliée à cette tablette. tablettes : fiches stock de la
// commande ; lignes : cartes SIM par id.
function refusEnvoiSansSim(c, tablettes, lignes = {}) {
  if (c.expedition === 'envoyee' || c.formule === 'wifi') return '';
  const t = tablettes.find((x) => ['en-stock', 'preparee', 'envoyee'].includes(x.etat));
  if (!t) return "Reliez d'abord la tablette à cette commande (Stock).";
  return refusSimSansNumero(t, t.simId ? lignes[t.simId] : null);
}

// « Colis déposé » avec le numéro T-… lu sur la tablette du carton (A14-4) : il doit être celui de la tablette
// reliée à la commande. Sans numéro saisi (anciens écrans de l'admin), rien n'est vérifié.
function refusAutreTablette(saisie, tablettes) {
  const norme = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^T0*(\d)/, 'T$1');
  const lu = norme(saisie);
  if (!lu) return '';
  const reliees = tablettes.filter((x) => ['en-stock', 'preparee', 'envoyee'].includes(x.etat));
  if (reliees.some((x) => norme(x.ref) === lu)) return '';
  const attendue = reliees.map((x) => x.ref).filter(Boolean).join(' ou ');
  return `La tablette du carton (${String(saisie).trim()}) n'est pas celle de cette commande${attendue ? ` (${attendue})` : ''} : vérifiez le numéro T-… collé sur la tablette.`;
}

// « Le client a reçu le colis » : fait partir les 30 jours et le premier prélèvement, donc colis parti seulement.
function refusReception(c) {
  if (c.expedition === 'envoyee') return '';
  if (c.expedition === 'annulee') return 'Cette commande est annulée.';
  return "Le colis n'est pas encore parti.";
}

// « Matériel reçu » (avec, peut-être, des éléments manquants facturés) : seulement un retour attendu.
function refusRetourMateriel(c) {
  const r = restitutionDe(c);
  if (RESTITUTION_EN_COURS.includes(r)) return '';
  if (r === 'rendue') return 'Le matériel de cette commande est déjà noté rendu.';
  // Matériel prélevé puis arrivé quand même (colis en route à la date limite) : reçu, et remboursé d'office.
  if (r === 'facturee') return '';
  return "Aucun retour de matériel n'est attendu pour cette commande.";
}

// Remplacement d'une tablette chez le client (panne, casse, perte) : seulement pendant l'abonnement. Une fois le
// matériel attendu en retour, rendu ou prélevé (fin de contrat, changement d'avis), aucune remplaçante ne part
// (2e passe commande → colis, 10/12 : une panne en attente, puis résiliation et tablette rendue, laissait encore
// envoyer la remplaçante à un client parti).
function refusRemplacement(c) {
  if (!c) return 'Commande introuvable.';
  if (c.expedition === 'annulee') return 'Cette commande est annulée : pas de tablette de remplacement.';
  const r = restitutionDe(c);
  if (r === 'rendue') return 'Le matériel de cette commande est déjà rendu : pas de tablette de remplacement.';
  if (r) return 'L\'abonnement est terminé et la tablette est attendue en retour : pas de tablette de remplacement.';
  return '';
}

// « Colis perdu » d'une tablette réparée ou de remplacement : partie, pas arrivée, et c'est bien elle (kit).
function refusRemplacementPerdu(c, kit) {
  const refus = refusRemplacement(c);
  if (refus) return refus;
  const r = c.remplacement || {};
  return r.nouvelle && r.nouvelle === kit && r.renvoyeeLe && !r.arriveeLe ? '' : 'Aucune tablette de remplacement n\'est en route pour cette commande : rechargez la page.';
}

// Contrat fini avant le départ de la tablette réparée ou de remplacement : elle est toujours chez Papote, le client n'a rien
// à rendre à sa place (3e semaine jouée, 31/12 : 200 € prélevés pour elle).
function remplacanteJamaisPartie(c) {
  const r = (c && c.remplacement) || {};
  return !!r.nouvelle && REMPLACEMENT_A_PARTIR.includes(r.statut) && !r.renvoyeeLe && !r.arriveeLe;
}

// Étiquette de retour d'un remplacement (panne, casse) restée sur la commande au début d'une fin de contrat
// (2e passe, 10/12). Ce n'est pas le retour de la fin de contrat : gardée telle quelle, elle faisait croire à la
// tâche des restitutions que la tablette était « en route » (jamais de 150 €), bloquait le QR code de
// « Je renvoie la tablette » (« une étiquette existe déjà ») et la reprise de l'abonnement (« colis déjà déposé »).
// Rend { archiver } (étiquette à ranger dans etiquettes.retoursPasses), { reprendre } (panne toujours en attente
// de la MÊME tablette : son étiquette sert aussi au retour de fin de contrat) ou {}.
function retourAuDebutDeRestitution(c) {
  const e = c && c.etiquettes && c.etiquettes.retour;
  if (!e || !e.colis || restitutionDe(c)) return {};
  if (c.remplacement && c.remplacement.statut === 'attente-retour' && !e.livre) return { reprendre: e };
  return { archiver: e };
}

// Tablette reliée à une commande : pas une tablette perdue, hors service ou à réparer, ni une commande annulée.
function refusLienCommande(tablette, etat, c) {
  if (ETATS_INUTILISABLES.includes(etat)) return 'Cette tablette est perdue, hors service ou à réparer : elle ne part chez aucun client.';
  if (c && c.expedition === 'annulee') return 'Cette commande est annulée.';
  // Tablette jumelée à une famille (la tablette de test de Tanguy) : jamais à vendre, sauf à la commande de cette
  // même famille (abonnement pris ensuite depuis l'appli).
  if (tablette && tablette.fid && c && c.fid !== tablette.fid) return 'Cette tablette est dans une famille : pas à vendre. Choisissez-en une autre.';
  return '';
}

// Cartes SIM : la vie d'une ligne, sans retour en arrière une fois résiliée.
const SUITES_SIM = {
  commandee: ['stock', 'active', 'resiliee'],
  stock: ['active', 'resiliee'],
  active: ['suspendue', 'resiliee'],
  suspendue: ['active', 'resiliee'],
  resiliee: [],
};
const NOMS_SIM = { commandee: 'commandée', stock: 'en stock', active: 'active', suspendue: 'suspendue', resiliee: 'résiliée' };
function refusStatutSim(de, vers) {
  if (!de || !vers || de === vers || (SUITES_SIM[de] || []).includes(vers)) return '';
  return `Une ligne ${NOMS_SIM[de] || de} ne peut pas passer ${NOMS_SIM[vers] || vers}.`;
}
function refusRecharge(ligne) {
  return ligne.statut === 'active' ? '' : "Seule une ligne active se recharge : activez-la d'abord.";
}
// Supprimer une carte (erreur de saisie) : pas celle d'une tablette partie chez un client.
function refusSuppressionSim(ligne, tablette) {
  if (tablette && ETATS_PARTIS.includes(tablette.etat)) {
    return 'Cette carte est dans une tablette chez un client : résiliez la ligne ou retirez-la de la tablette d\'abord.';
  }
  return '';
}

module.exports = { refusReprise, retourDemande, materielARendre,
  refusEnvoiSansSim, refusSimSansNumero, refusAutreTablette, BLOCAGES_SIM, blocagesManquants,
  CASE_HORS_FORFAIT, horsForfaitBloque, phraseHorsForfait,
  refusEtiquette, refusEtiquetteEnDouble, remplacementAEnvoyer, remplacementAPartir, refusEnvoi, refusReception, refusRetourMateriel, refusLienCommande,
  refusStatutSim, refusRecharge, refusSuppressionSim, SUITES_SIM, RESTITUTION_EN_COURS, refusRemplacement, refusRemplacementPerdu, remplacanteJamaisPartie, retourAuDebutDeRestitution,
};
