// Règles d'abonnement de Papote, sans dépendance : testées par abonnement.test.js.
//
// families/{fid}.abonnement.statut :
//   offert    : famille offerte (celle de Tanguy), jamais suspendue
//   actif     : abonnement payé
//   impaye    : paiement échoué, tout fonctionne encore jusqu'à graceJusqua
//   suspendu  : délai de grâce dépassé, tablette en pause et envois bloqués
//   resilie   : abonnement terminé, comme suspendu
//   aucun     : famille créée sans abonnement, comme suspendu
// Champ absent : famille d'avant les abonnements, traitée comme active.

const JOUR = 24 * 60 * 60 * 1000;
const DELAI_GRACE_JOURS = 7;
// Sans engagement, chaque mois payé une fois écoulé (Tanguy, 2026-10-21) : pas de prélèvement avant la
// réception, puis, à l'envoi, premier prélèvement recalé sur la fin des 30 jours pour changer d'avis
// (limiteRetractation) ; le dernier mois est prélevé à l'arrêt.
// Sur la page de paiement, plus d'« essai gratuit » (Tanguy, 2026-10-27 : « 90 jours gratuits » se lisait comme une
// promesse) : une date de premier prélèvement (billing_cycle_anchor), estimée d'après le délai annoncé.
// Un seul délai annoncé depuis le 29/10/2026 : expédiée sous 3 à 5 jours ouvrés, quel que soit le stock (delai n'est
// plus lu). 7 jours : 5 jours ouvrés et un week-end.
const ATTENTE_ENVOI = 7;
function premierPrelevementMs(delai, maintenant, { dejaInstallee = false } = {}) {
  const attente = dejaInstallee ? 0 : ATTENTE_ENVOI;
  return maintenant + (attente + RETRACTATION_JOURS) * JOUR;
}
// Stripe refuse une date de départ (billing_cycle_anchor) au-delà de la prochaine échéance naturelle, un mois après
// le paiement (« le paiement n'a pas pu s'ouvrir », 27/10). La page de paiement part donc au plus à 27 jours (février
// compris), et la vraie date (premierPrelevementMs) est posée dès le paiement reçu (trial_end, paiementTermine).
const ANCRE_MAX_JOURS = 27;
function ancrePaiement(premier, maintenant) {
  return Math.min(premier, maintenant + ANCRE_MAX_JOURS * JOUR);
}
// Date du premier prélèvement d'un abonnement Stripe qui n'a encore rien prélevé (ms), sinon null :
// « trial » recalé à l'envoi, ou date de départ posée au paiement et pas encore atteinte.
function premierPrelevementDe(abo, maintenant) {
  if (!abo) return null;
  if (abo.status === 'trialing' && abo.trial_end) return abo.trial_end * 1000;
  if (abo.status === 'active' && abo.billing_cycle_anchor && abo.billing_cycle_anchor * 1000 > maintenant) return abo.billing_cycle_anchor * 1000;
  return null;
}
// Tablette incluse : à rendre dans les 30 jours après la fin de l'abonnement, sinon facturée
// (Tanguy, 2026-10-20, comme les conditions de vente) : tablette 130 €, chargeur 5 €, câble 5 € (Tanguy,
// 24/12 : deux éléments séparés, 10 € les deux comme avant), carte SIM 10 € (09/12). Tablette jamais rendue : plus, voir PRIX_NON_RENDU. Plus d'enceinte (Tanguy, 27/11) ni de routeur 4G ; le socle n'est pas facturé.
const RESTITUTION_JOURS = 30;
// Après le décès du proche (resilierAbonnement { motif: 'deces' }) : 60 jours pour rendre la tablette (Tanguy, 5/11).
const RESTITUTION_DECES_JOURS = 60;
// Prix de chaque élément prêté, en centimes : un élément manquant au retour est facturé seul.
const PRIX_MATERIEL = { tablette: 13000, chargeur: 500, cable: 500, sim: 1000 };
// Tablette jamais rendue (Tanguy, 29/12/2026) : 200 €, au plus près de la vraie perte. Une tablette neuve coûte 130 à
// 170 €, et la ligne de la carte SIM doit être résiliée (40 €, carte comprise). Sur la box, sans carte SIM : 160 €.
// Seulement pour les commandes passées depuis : bareme 2, noté au paiement avec les conditions acceptées ce jour-là
// (index.js, sessionPaiement). Sans lui, une commande garde les prix d'avant (150 €, 140 € sans carte SIM).
// Perdue : le même prix, sinon il suffirait de « signaler une perte » pour payer 50 € de moins (Tanguy, 29/12). Volée,
// avec le dépôt de plainte : 150 € (140 € sur la box). Un chargeur, un câble ou une carte SIM oublié garde son prix.
const BAREME = 2;
const PRIX_NON_RENDU = { ...PRIX_MATERIEL, tablette: 15000, sim: 4000 };
const NOMS_MATERIEL = { tablette: 'tablette', chargeur: 'chargeur', cable: 'câble', sim: 'carte SIM' };
// Le même matériel pour toutes les commandes : plus d'enceinte envoyée (Tanguy, 27/11). Une ancienne commande
// marquée enceinteFournie n'est plus facturée pour elle. La carte SIM (dans la tablette) est prêtée avec toute
// commande, sauf une ancienne commande « wifi » (Wi-Fi du proche, sans carte).
const materielPrete = (commande) => (commande && commande.formule === 'wifi'
  ? ['tablette', 'chargeur', 'cable'] : ['tablette', 'chargeur', 'cable', 'sim']);
// Matériel jamais facturé (casse, perte, non rendu, carte SIM) : commande offerte, ou code promo à 100 % sans date
// de fin, ceux que Tanguy donne à sa famille (Tanguy, 23/12/2026 : « seulement pour ces codes-là »).
const materielOffert = (commande) => Boolean(commande && (commande.offerte || abonnementOffertParCode(commande.codePromo)));
// Prix appliqués : ceux de la tablette jamais rendue si elle manque sans dépôt de plainte, sinon les prix par élément.
const prixManquants = (commande, manquants, vol) => (!vol && (manquants || []).includes('tablette')
  && Number(commande && commande.bareme) >= BAREME ? PRIX_NON_RENDU : PRIX_MATERIEL);
// Montant des éléments manquants (seulement ceux prêtés avec cette commande). vol : volée, dépôt de plainte reçu.
function montantManquants(commande, manquants, { vol = false } = {}) {
  if (materielOffert(commande)) return 0;
  const pretes = materielPrete(commande);
  const prix = prixManquants(commande, manquants, vol);
  return [...new Set(manquants || [])].filter((m) => pretes.includes(m))
    .reduce((total, m) => total + prix[m], 0);
}
// Rien de rendu : tout le matériel prêté (200 € avec la carte SIM, 160 € sur la box ; 150 € et 140 € avant le barème 2).
const penaliteRestitution = (commande) => montantManquants(commande, materielPrete(commande));
// Le même montant, élément par élément, pour l'e-mail du prélèvement.
function detailNonRendu(commande) {
  const pretes = materielPrete(commande);
  const prix = prixManquants(commande, pretes, false);
  const euros = (centimes) => `${centimes / 100} €`;
  return [`tablette ${euros(prix.tablette)}`, `chargeur et câble ${euros(prix.chargeur + prix.cable)}`,
    ...(pretes.includes('sim') ? [`carte SIM${prix === PRIX_NON_RENDU ? ' et arrêt de sa ligne' : ''} ${euros(prix.sim)}`] : [])].join(', ');
}

// Remplacement de la tablette chez un client (Tanguy, 11/11) : selon la raison, ce qui est prélevé avant l'envoi.
//   panne : rien (défaut du matériel) ; casse : la tablette (130 €, la carte SIM revient
//   dedans) ; perdue, ou volée sans plainte : tout le matériel prêté (200 €, comme jamais rendue) ;
//   volée avec le dépôt de plainte : 150 €. Commande offerte ou code promo à
//   100 % pour toujours (materielOffert) : jamais rien.
const RAISONS_REMPLACEMENT = {
  panne: 'panne',
  casse: 'tablette cassée',
  perte: 'tablette perdue',
  vol: 'tablette volée',
};
function montantRemplacement(raison, commande) {
  if (!RAISONS_REMPLACEMENT[raison]) return null;
  if (materielOffert(commande) || raison === 'panne') return 0;
  return raison === 'casse' ? PRIX_MATERIEL.tablette : montantManquants(commande, materielPrete(commande), { vol: raison === 'vol' });
}
// Perdue ou volée : l'ancienne tablette et sa carte SIM ne reviendront pas.
const sansRetour = (raison) => raison === 'perte' || raison === 'vol';
// Libellé du prélèvement chez Stripe (et de sa facture, gestion.js natureMouvement : « remplac »).
const descriptionRemplacement = (raison) => `Papote : ${RAISONS_REMPLACEMENT[raison]}, remplacée`;

const STATUTS_OK = ['offert', 'actif', 'impaye'];

// Famille suspendue (impayé au-delà du délai de grâce) depuis plus de 30 jours : le retour de la tablette est
// à demander, à la main (Tanguy, 2026-10-27, C2 ; les CGV le disent).
const SUSPENSION_RETOUR_JOURS = 30;
function suspendueDepuisTrop(abonnement, maintenant) {
  if (!abonnement || abonnement.statut !== 'suspendu') return false;
  const depuis = enMillis(abonnement.suspenduLe != null ? abonnement.suspenduLe : abonnement.majLe);
  return depuis != null && maintenant - depuis >= SUSPENSION_RETOUR_JOURS * JOUR;
}
// Suspendue depuis 30 jours et pas encore arrêtée : Papote arrête l'abonnement tout seul (Tanguy, 11/11), comme
// « Arrêter l'abonnement » dans l'admin. Jamais une famille offerte, jamais deux fois.
function arretAutomatiqueDu(abonnement, maintenant) {
  return suspendueDepuisTrop(abonnement, maintenant) && !abonnement.resiliationLe && Boolean(abonnement.stripeSubscriptionId);
}

// Fin d'installation sans commande reliée : 48 h de tolérance, tout fonctionne, pendant lesquelles Tanguy
// relie la commande à la main (statut « installation » gardé, abonnement.toleranceJusqua), puis « aucun ».
const TOLERANCE_INSTALLATION_MS = 48 * 60 * 60 * 1000;
// Installation commencée (nommerFamille) mais jamais finie : pas gratuite pour toujours (F2, Tanguy 5/11). La même
// tolérance part dès le début, sur 72 h ; « C'est parfait » la remplace par les 48 h ci-dessus.
const TOLERANCE_DEBUT_INSTALLATION_MS = 72 * 60 * 60 * 1000;
function toleranceDepassee(abonnement, maintenant) {
  if (!abonnement || abonnement.statut !== 'installation') return false;
  const fin = enMillis(abonnement.toleranceJusqua);
  return fin != null && fin <= maintenant;
}

// Changement de statut qui mérite de prévenir la famille (C1) : 'impaye' (paiement échoué, pause dans 7 jours)
// ou 'suspendu' (Papote en pause), une seule fois par épisode.
function avisPaiement(avant, apres) {
  const a = (avant && avant.statut) || null;
  if (apres === 'impaye' && !['impaye', 'suspendu'].includes(a)) return 'impaye';
  if (apres === 'suspendu' && a !== 'suspendu') return 'suspendu';
  return null;
}

// Tarifs Stripe, retrouvés par leur « lookup key » (créés par outils/stripe/installer-stripe.js).
const TARIFS = {
  wifi: { achetee: 'papote_wifi_achetee', incluse: 'papote_wifi_incluse' },
  sim: { achetee: 'papote_sim_achetee', incluse: 'papote_sim_incluse' },
};
const TARIF_TABLETTE = 'papote_tablette';
// Tablette prêtée (incluse) : 60 € une fois à la commande, puis l'abonnement.
const TARIF_MISE_EN_SERVICE = 'papote_mise_en_service';

// La tablette n'est plus vendue (Tanguy, 2026-10-22) : seule la tablette prêtée (« incluse ») se commande.
// Les tarifs « achetee » restent dans TARIFS pour lire les anciennes commandes de test.
function formuleValide(formule, tablette) {
  return tablette === 'incluse' && Boolean(TARIFS[formule] && TARIFS[formule][tablette]);
}
// Offre unique depuis le 29/10/2026 (Tanguy), 29,90 € par mois tout compris depuis le 21/12/2026 (25 € avant), carte SIM toujours fournie.
const FORMULE = 'sim';
// Deuxième offre (Tanguy, 24/12/2026) : « sur la box » du proche, 19,90 € par mois, tablette envoyée sans carte SIM.
// Dans le code elle garde le nom de l'ancienne formule « wifi » (tarif papote_wifi_incluse, commandes sans carte).
// Elle ne se vend que si l'appelant le dit ({ box: true }) : la page de commande le fait depuis le 29/12 (Tanguy : « aucun
// rapport avec NOVA »). L'appli (creerPaiement) garde l'offre avec carte SIM.
const FORMULE_BOX = 'wifi';
// → 'sim' ou 'wifi', ou null si la demande ne correspond à rien (tablette achetée, formule inconnue).
function formuleVendue(formule, tablette = 'incluse', { box = false } = {}) {
  if (formule != null && formule !== '' && !TARIFS[formule]) return null;
  const voulue = box && formule === FORMULE_BOX ? FORMULE_BOX : FORMULE;
  return formuleValide(voulue, tablette) ? voulue : null;
}
// Qui paiera l'abonnement, dit sur le site avant la commande (decouvrir.html) : « proche » (son compte, ajouté plus
// tard dans l'appli si ce n'est pas lui qui commande), « aidant » (aidant d'un proche qui touche l'APA ou la PCH),
// « moi » (quelqu'un d'autre, sans crédit d'impôt). Autre chose : rien de noté.
// Abonnement repris dans l'appli (tablette restée chez le proche) : la formule de l'ancien abonnement est gardée.
// Une famille sur la box qui reprend ne passe pas, sans le savoir, à 29,90 € avec une commande « sim » sans carte.
const formuleDeReprise = (demandee, ancienne) => (ancienne === FORMULE_BOX && formuleValide(FORMULE_BOX, 'incluse') ? FORMULE_BOX : demandee);
const PAYEURS = ['proche', 'aidant', 'moi'];
const payeurAnnonce = (v) => (PAYEURS.includes(v) ? v : null);

// La tablette fonctionne et la famille peut envoyer.
function estActif(abonnement) {
  if (!abonnement || !abonnement.statut) return true;
  return STATUTS_OK.includes(abonnement.statut);
}

function enMillis(date) {
  if (date == null) return null;
  if (typeof date === 'number') return date;
  if (date instanceof Date) return date.getTime();
  if (typeof date.toMillis === 'function') return date.toMillis();
  return null;
}

// Nouvel état de la famille d'après le statut de l'abonnement Stripe.
// actuel : families/{fid}.abonnement avant l'événement ; maintenant : en millisecondes.
// Renvoie { statut, graceJusqua (millisecondes ou null) }.
function statutDepuisStripe(statutStripe, actuel, maintenant) {
  switch (statutStripe) {
    case 'active':
    case 'trialing':
      return { statut: 'actif', graceJusqua: null };
    // « unpaid » (Stripe a fini ses relances) suit la même règle des 7 jours : vu le 22/12 avec le vrai Stripe de test
    // (prelevements-mensuels.reel.js), un prélèvement SEPA refusé passe « unpaid » tout de suite, sans relance ; la
    // famille était mise en pause le jour même, sans l'e-mail « le paiement n'a pas abouti » ni la date de la pause.
    case 'past_due':
    case 'unpaid': {
      const dejaEnRetard = actuel && ['impaye', 'suspendu'].includes(actuel.statut);
      const graceActuelle = dejaEnRetard ? enMillis(actuel.graceJusqua) : null;
      // Déjà en pause sans date de grace notée (mise en pause avant le 22/12) : elle y reste.
      if (graceActuelle == null && actuel && actuel.statut === 'suspendu') return { statut: 'suspendu', graceJusqua: null };
      const grace = graceActuelle != null ? graceActuelle : maintenant + DELAI_GRACE_JOURS * JOUR;
      return { statut: grace <= maintenant ? 'suspendu' : 'impaye', graceJusqua: grace };
    }
    case 'paused':
      return { statut: 'suspendu', graceJusqua: null };
    case 'canceled':
    case 'incomplete_expired':
      return { statut: 'resilie', graceJusqua: null };
    default:
      // incomplete : le premier paiement n'est pas encore passé.
      return { statut: 'aucun', graceJusqua: null };
  }
}

// Une famille n'a qu'un abonnement. Une autre commande reliée à la même famille (par la tablette, l'e-mail…)
// ne prend pas sa place tant que l'abonnement actuel vit encore chez Stripe : sinon la famille passe de l'un à
// l'autre au gré des messages de Stripe (Tanguy, 30/10 : « Garder mon abonnement » revenu tout seul).
const STRIPE_VIVANTS = ['active', 'trialing', 'past_due', 'unpaid', 'paused'];
function garderAbonnementActuel(actuel, idEntrant, statutStripeActuel) {
  return Boolean(actuel && actuel.stripeSubscriptionId && actuel.stripeSubscriptionId !== idEntrant
    && STRIPE_VIVANTS.includes(statutStripeActuel));
}

// Le délai de grâce est-il dépassé ?
function graceDepassee(abonnement, maintenant) {
  if (!abonnement || abonnement.statut !== 'impaye') return false;
  const grace = enMillis(abonnement.graceJusqua);
  return grace != null && grace <= maintenant;
}

// Date d'arrêt d'une résiliation demandée maintenant : fin du mois déjà payé (sans engagement).
function dateResiliation(finPeriodeMs, maintenant) {
  return Math.max(finPeriodeMs || 0, maintenant);
}

// Date limite de retour d'une tablette incluse, à partir de la fin de l'abonnement.
// deces : arrêt après le décès du proche, délai porté à 60 jours ; sinon 30 jours.
function limiteRestitution(finMs, { deces = false } = {}) {
  return finMs + (deces ? RESTITUTION_DECES_JOURS : RESTITUTION_JOURS) * JOUR;
}

// « Annuler ma commande » : 30 jours après la réception de la tablette (CGV : le délai légal
// de 14 jours est porté à 30 : rien à payer pour l'abonnement et les 60 € remboursés).
// Réception : la vraie date quand on la connaît (colis « livré » au suivi Mondial Relay, tablette reliée à
// la famille, ou cochée dans l'admin : preparation.recuLe), sinon estimée à l'envoi + 3 jours.
// Avant l'envoi, toujours possible. Au plus tôt, 30 jours après la commande.
const RETRACTATION_JOURS = 30;
const ACHEMINEMENT_JOURS = 3;
// Rappel avant de prélever le montant d'une tablette non rendue.
const RAPPEL_RESTITUTION_JOURS = 7;

function limiteRetractation(creeMs, envoyeeMs, recueMs) {
  const reception = recueMs != null ? recueMs : (envoyeeMs != null ? envoyeeMs + ACHEMINEMENT_JOURS * JOUR : 0);
  return Math.max(creeMs || 0, reception) + RETRACTATION_JOURS * JOUR;
}

// Date de réception connue d'une commande (millisecondes), sinon null.
// Tablette entrée dans sa famille chez Papote (tabletteEntreeLe, 23/12) : les 30 jours partent du premier allumage chez
// le client (allumeeLe), au plus tard 7 jours après le retrait du colis (Tanguy, 23/12 ; CGV art. 5 et 7).
const ALLUMAGE_MAX_JOURS = 7;
function receptionDe(commande) {
  const recu = enMillis(commande && commande.preparation && commande.preparation.recuLe);
  if (!commande || !commande.tabletteEntreeLe) return recu;
  const auPlusTard = recu == null ? null : recu + ALLUMAGE_MAX_JOURS * JOUR;
  const allumee = enMillis(commande.allumeeLe);
  if (allumee == null) return auPlusTard;
  return auPlusTard == null ? allumee : Math.min(allumee, auPlusTard);
}

// La tablette est-elle partie chez le client ? Pas tant que la commande est à préparer ou que la banque
// n'a pas encore confirmé le prélèvement SEPA (« paiement-en-attente ») : rien à rendre dans ce cas.
const AVANT_ENVOI = ['a-preparer', 'paiement-en-attente'];
function materielParti(commande) {
  if (!commande) return false;
  if (commande.envoyeeLe || commande.expedition === 'envoyee') return true;
  return !AVANT_ENVOI.includes(commande.expedition) && commande.expedition !== 'annulee';
}

// Commande payée mais pas encore partie (rupture, maladie, vacances) alors que le premier prélèvement approche
// (audit argent, 11/11, A4) : la promesse est « rien n'est prélevé avant la réception ». À moins de 7 jours du
// premier prélèvement, il est repoussé à dans 14 jours (la tâche du matin n'y revient donc qu'une semaine plus
// tard) ; l'envoi le recale ensuite sur la réception + 30 jours (debutApresReception).
const REPORT_AVANT_JOURS = 7;
const REPORT_JOURS = 14;
// Colis parti mais jamais noté reçu (perdu, pas retiré ; relecture du 31/12) : pareil, pendant les 60 jours où son suivi est lu
// (gestion.js, colisLivres). Au-delà, plus de report : un suivi illisible ne donne pas des mois gratuits sans fin.
const SUIVI_COLIS_JOURS = 60;
function colisEncoreAttendu(commande, maintenant) {
  const envoi = commande && commande.expedition === 'envoyee' ? enMillis(commande.envoyeeLe) : null;
  return envoi != null && commande.remise !== 'main-propre' && receptionDe(commande) == null && maintenant - envoi < SUIVI_COLIS_JOURS * JOUR;
}
// → nouvelle date du premier prélèvement (ms), ou null s'il n'y a rien à repousser.
function premierARepousser(commande, premierMs, maintenant) {
  if (!commande || commande.offerte) return null;
  if (!AVANT_ENVOI.includes(commande.expedition) && !colisEncoreAttendu(commande, maintenant)) return null;
  if (premierMs == null || premierMs - maintenant >= REPORT_AVANT_JOURS * JOUR) return null;
  return maintenant + REPORT_JOURS * JOUR;
}

// « Annuler ma commande » commencé mais pas fini (audit argent, 11/11, A1) : la commande porte déjà
// « retractation » quand Stripe est appelé ; si Stripe ne répond pas, retractation.enCours reste posé et la
// demande se rejoue telle quelle. Pendant 2 minutes, un autre essai attend (double appui, deux onglets).
const RETRACTATION_VERROU_MS = 2 * 60 * 1000;
const retractationARefaire = (commande) => Boolean(commande && commande.retractation && commande.retractation.enCours != null);
const retractationOccupee = (commande, maintenant) => retractationARefaire(commande)
  && maintenant - commande.retractation.enCours < RETRACTATION_VERROU_MS;

// Contrôle de nuit Stripe ↔ base (audit argent, 11/11, B3-B4) : ce qui ne devrait jamais rester en l'état.
//   commandes : [{ id, ...commandes/{id} }] ; familles : [{ id, nom, abonnement }] ; vivants : Set des abonnements
//   Stripe en cours (STRIPE_VIVANTS) ; connus : tous ceux que Stripe connaît, arrêtés compris (un abonnement d'un autre
//   compte Stripe n'y est pas). Renvoie les lignes à montrer dans « À faire » : { texte, commande } ou { texte, famille }.
const ETAT_BLOQUE_MS = JOUR;
function ecartsStripe({ commandes = [], familles = [], vivants, connus = null, maintenant }) {
  const lignes = [];
  const inconnus = new Set();
  const qui = (c) => c.nom || c.email || c.id;
  const vieux = (date) => { const d = enMillis(date); return d != null && maintenant - d > ETAT_BLOQUE_MS; };
  const noter = (c, texte, plus) => lignes.push({ commande: c.id, texte, ...plus });
  for (const c of commandes) {
    if (c.offerte) {
      if (vivants.has(c.id)) noter(c, `Service offert à ${qui(c)}, mais son abonnement Stripe tourne encore : à arrêter depuis Stripe`);
      continue;
    }
    // Commande du jour laissée de côté : elle a pu arriver pendant la lecture de Stripe.
    if (connus && String(c.id).startsWith('sub_') && !connus.has(c.id) && c.expedition !== 'annulee'
      && (c.creeLe == null || vieux(c.creeLe))
      && (STRIPE_VIVANTS.includes(c.statutStripe) || (c.restitution && c.restitution.statut === 'attendue'))) {
      inconnus.add(c.id);
      noter(c, `L'abonnement de ${qui(c)} n'existe pas chez Stripe : rien n'est prélevé, commande d'essai ou d'un ancien compte Stripe à clore`, { inconnu: true });
      continue;
    }
    if (vivants.has(c.id)) {
      const raison = c.expedition === 'annulee' ? 'annulée' : c.retractation ? 'annulée par le client'
        : ['canceled', 'incomplete_expired'].includes(c.statutStripe) ? 'notée arrêtée' : null;
      if (raison) noter(c, `Commande de ${qui(c)} ${raison}, mais son abonnement Stripe tourne encore : à arrêter (et rembourser) depuis Stripe`);
    }
    if (c.retractation && c.retractation.enCours != null && vieux(c.retractation.enCours)) {
      noter(c, `Annulation de la commande de ${qui(c)} restée en plan : « Annuler la commande (30 jours) » la termine`);
    } else if (c.remboursement && c.remboursement.statut === 'en-cours' && c.retractation && vieux(c.retractation.le)) {
      noter(c, `Remboursement de ${qui(c)} resté « en cours » : à vérifier dans Stripe`);
    }
    if (c.dernierMois && c.dernierMois.statut === 'en-cours' && vieux(c.dernierMois.le)) {
      noter(c, `Dernier mois de ${qui(c)} resté « en cours » : à vérifier dans Stripe`);
    }
    const r = c.restitution;
    if (r && r.statut === 'attendue' && r.prelevementTenteLe && vieux(r.prelevementTenteLe)) {
      noter(c, `Matériel non rendu de ${qui(c)} : prélèvement tenté sans résultat noté, à vérifier dans Stripe`);
    }
    const p = c.remplacement;
    if (p && ['en-cours', 'incertain'].includes(p.statut) && vieux(p.le)) {
      noter(c, `Remplacement payant de ${qui(c)} sans réponse claire de Stripe : à vérifier dans Stripe`);
    }
  }
  for (const f of familles) {
    const abo = f.abonnement || {};
    if (!['actif', 'impaye'].includes(abo.statut) || !abo.stripeSubscriptionId) continue;
    if (!vivants.has(abo.stripeSubscriptionId) && !inconnus.has(abo.stripeSubscriptionId)) {
      lignes.push({ famille: f.id, texte: `Famille ${f.nom || f.id} notée « ${abo.statut === 'actif' ? 'active' : 'en retard de paiement'} », mais son abonnement Stripe est arrêté : à vérifier` });
    }
  }
  return lignes;
}

// La commande peut-elle encore être annulée et remboursée ?
// commande : commandes/{id} (expedition, creeLe, envoyeeLe, retractation).
// Reprise d'un abonnement résilié (tablette restée chez le proche, pas de mise en service) : ce n'est pas
// une nouvelle vente, rien à annuler (Tanguy, 2026-10-27, C3).
function retractationPossible(commande, maintenant) {
  if (!commande || commande.retractation || commande.expedition === 'annulee' || commande.reprise) return false;
  if (!materielParti(commande)) return true;
  return maintenant <= limiteRetractation(enMillis(commande.creeLe), enMillis(commande.envoyeeLe), receptionDe(commande));
}

// Rappel « dernière semaine pour rendre la tablette » : une seule fois, 7 jours avant la limite.
function rappelRestitutionDu(restitution, maintenant) {
  if (!restitution || restitution.statut !== 'attendue' || restitution.rappelLe) return false;
  const limite = enMillis(restitution.avant);
  return limite != null && limite - RAPPEL_RESTITUTION_JOURS * JOUR <= maintenant && maintenant < limite;
}

// « Laisser plus de temps » (Tanguy, 12/11, A7) : la date limite du retour, donc du prélèvement du matériel non
// rendu, est repoussée de 15 jours, comptés depuis la date prévue (ou depuis aujourd'hui si elle est passée).
// Seulement tant que rien n'est prélevé ni en cours de prélèvement.
const PLUS_DE_TEMPS_JOURS = 15;
function refusPlusDeTemps(restitution) {
  if (!restitution || !['attendue', 'echec'].includes(restitution.statut)) return 'Aucune tablette attendue en retour pour cette commande.';
  if (restitution.statut === 'echec') return 'Le prélèvement du matériel a déjà été tenté et refusé : voyez avec le client.';
  if (restitution.prelevementTenteLe) return 'Le prélèvement du matériel est en cours : attendez son résultat.';
  return '';
}
function limiteRepoussee(avantMs, maintenant, jours = PLUS_DE_TEMPS_JOURS) {
  return Math.max(avantMs || 0, maintenant) + jours * JOUR;
}

// Pause hospitalisation (Tanguy, 12/11, A8) : un mois pendant lequel la tablette est en pause hospitalisation PLUS DE
// 2 SEMAINES n'est pas prélevé, le dernier mois prélevé à l'arrêt compris. Le mois d'un prélèvement est le mois
// écoulé qui finit à sa date (prélèvement à terme échu, voir prelevementDernierMois).
const HOSPITALISATION_MIN_JOURS = 14;
// Périodes d'hospitalisation de la commande, en ms : passées (hospitalisations[]) et en cours ou prévue (pause).
function periodesHospitalisation(c) {
  const liste = [];
  const ajouter = (d, f) => { if (d != null && f != null && f > d) liste.push({ debut: d, fin: f }); };
  for (const x of (c && Array.isArray(c.hospitalisations) ? c.hospitalisations : [])) ajouter(enMillis(x && x.debut), enMillis(x && x.fin));
  const p = c && c.pause;
  if (p && (p.motif || 'hospitalisation') === 'hospitalisation') ajouter(enMillis(p.debut != null ? p.debut : p.le), enMillis(p.jusqua));
  return liste;
}
// Durée (ms) passée en hospitalisation entre debut et fin, périodes qui se chevauchent comptées une fois.
function dureeHospitalisation(periodes, debut, fin) {
  const coupees = (periodes || []).map((p) => [Math.max(p.debut, debut), Math.min(p.fin, fin)]).filter(([d, f]) => f > d)
    .sort((x, y) => x[0] - y[0]);
  let total = 0;
  let courant = null;
  for (const [d, f] of coupees) {
    if (courant && d <= courant[1]) courant[1] = Math.max(courant[1], f);
    else { if (courant) total += courant[1] - courant[0]; courant = [d, f]; }
  }
  return total + (courant ? courant[1] - courant[0] : 0);
}
// Même jour du mois précédent (31 mars → 28 ou 29 février), comme les mois de Stripe.
function moisAvant(finMs) {
  const d = new Date(finMs);
  const jour = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(jour, dernier));
  return d.getTime();
}
// Début du mois qui finit à finMs, d'après Stripe (debutS, en secondes : period_start de la facture, ou début de la période de
// l'abonnement). Un abonnement du 30 est prélevé le 28 février : ce mois-là va du 30 janvier au 28 février, pas du 28 au 28.
// Date absente ou trop loin d'un mois (premier mois, arrêt en cours de mois) : moisAvant.
function debutDuMois(finMs, debutS) {
  const jours = debutS ? (finMs - debutS * 1000) / JOUR : 0;
  return jours > 27.5 && jours < 31.5 ? debutS * 1000 : moisAvant(finMs);
}
// Le mois qui finit à finMs (prélevé à cette date) est-il offert pour hospitalisation ?
function moisOffertHospitalisation(c, finMs) {
  if (finMs == null) return false;
  return dureeHospitalisation(periodesHospitalisation(c), moisAvant(finMs), finMs) > HOSPITALISATION_MIN_JOURS * JOUR;
}

// Les prélèvements que touche l'hospitalisation en cours (e-mail et appli) : même règle que moisOffertHospitalisation, un
// par mois à partir du prochain, jusqu'au premier qui est prélevé après la sortie. → [{ le (ms), offert }].
//   prochainMs : date du prochain prélèvement ; ancreMs : date d'ancrage chez Stripe (le 31 redevient le 31 après février) ;
//   arretMs : abonnement qui s'arrête à cette date (le dernier mois est prélevé ce jour-là).
function prelevementsHospitalisation(c, prochainMs, { ancreMs = prochainMs, arretMs = null } = {}) {
  const sortie = c && c.pause ? enMillis(c.pause.jusqua) : null;
  if (prochainMs == null || sortie == null) return [];
  const jour = new Date(ancreMs).getUTCDate();
  const debut = new Date(prochainMs);
  const liste = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(debut);
    d.setUTCDate(1);
    d.setUTCMonth(debut.getUTCMonth() + i);
    const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(jour, dernier));
    const le = i ? d.getTime() : prochainMs;
    if (arretMs != null && le > arretMs + JOUR) break;
    const offert = moisOffertHospitalisation(c, le);
    liste.push({ le, offert });
    if (le >= sortie && !offert) break;
  }
  return liste;
}

// Faut-il prélever la pénalité ? Seulement si la tablette est attendue et le délai dépassé.
function restitutionEchue(restitution, maintenant) {
  if (!restitution || restitution.statut !== 'attendue') return false;
  const limite = enMillis(restitution.avant);
  return limite != null && limite <= maintenant;
}

// Reprendre un abonnement dont l'arrêt est prévu : impossible une fois la tablette en retour, sauf pour Papote
// (Tanguy, 02/11) quand le retour a été demandé AVANT la date d'arrêt (« Je renvoie la tablette », anticipe) et
// qu'il est encore attendu sans remise en main propre notée. Le colis déposé se vérifie à part (Sendcloud).
function reprisePossible(restitution, admin) {
  if (!restitution) return true;
  return admin === true && restitution.anticipe === true && restitution.statut === 'attendue' && !restitution.mainPropreLe;
}

// Ancienne commande d'un client qui recommande (même IBAN, e-mail, téléphone ou adresse) : raisons d'en faire
// un mauvais payeur (Tanguy, 2026-10-22 : « grosse signalisation » avant d'envoyer une 2e tablette).
// commande : commandes/{id} ; statutFamille : families/{fid}.abonnement.statut ou null.
function raisonsMauvaisPayeur(commande, statutFamille) {
  const c = commande || {};
  const r = [];
  if ((c.contestations || []).length) r.push('prélèvement contesté à la banque');
  if (c.dernierMois && c.dernierMois.statut === 'echec') r.push('dernier mois impayé');
  if (c.restitution && c.restitution.statut === 'echec') r.push('matériel non rendu et non payé');
  else if (c.restitution && c.restitution.statut === 'facturee') r.push('matériel jamais rendu');
  if (['impaye', 'suspendu'].includes(statutFamille)) r.push('abonnement impayé');
  return r;
}

// Code de commande à 8 caractères (sans 0, O, 1, I, L), affiché XXXX-XXXX : il relie une commande
// à la famille quand le client ne se connecte pas avec l'adresse e-mail du paiement.
const ALPHABET_CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// Hasard cryptographique : le code sert de preuve d'achat (rattacherCommande).
const hasardSur = () => require('node:crypto').randomInt(0, 2 ** 32) / 2 ** 32;

function nouveauCode(aleatoire = hasardSur) {
  let code = '';
  for (let i = 0; i < 8; i++) code += ALPHABET_CODE[Math.floor(aleatoire() * ALPHABET_CODE.length)];
  return code;
}

// « abcd efgh », « ABCD-EFGH » → « ABCDEFGH » ; null si ce n'est pas un code.
function normaliserCode(saisie) {
  if (typeof saisie !== 'string') return null;
  const code = saisie.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 8 || [...code].some((c) => !ALPHABET_CODE.includes(c))) return null;
  return code;
}

function afficherCode(code) {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

const { payeDe } = require('./factures-vente');

// Facture Stripe telle que l'appli famille la montre (page « Abonnement et paiement ») : brouillons et factures
// annulées écartés, lien du PDF à télécharger. statut : 'payee' | 'a-payer'.
function factureClient(f) {
  if (!f || !['paid', 'open', 'uncollectible'].includes(f.status)) return null;
  return {
    id: f.id,
    numero: f.number || null,
    le: f.created * 1000,
    montant: f.status === 'paid' ? payeDe(f) : f.amount_due,
    statut: f.status === 'paid' ? 'payee' : 'a-payer',
    pdf: f.invoice_pdf || null,
    page: f.hosted_invoice_url || null,
  };
}

// Passer de la carte au prélèvement SEPA (Tanguy, 10/11) : une carte expire ou change, le paiement échoue et la
// tablette risque la pause. 15 jours après le premier prélèvement mensuel réussi par carte, le responsable voit un
// encart doré sur l'accueil de l'appli et reçoit un e-mail ; une seule relance 30 jours plus tard. Rien pour une
// famille déjà en SEPA, en retard de paiement, en pause ou dont l'arrêt est prévu.
// families/{fid}.paiement = { moyen: 'carte'|'sepa'|autre, premierLe, sepaMailLe, sepaRelanceLe, sepaLe }.
// Aussi proposé (Tanguy, 29/12) sans attendre les 15 jours :
//   refusLe      dernier refus d'un prélèvement par carte : dès que le retard est réglé, pendant 45 jours (jamais avant :
//                un RIB met des jours à passer et ne règle pas la somme déjà refusée) ; sepaRefusMailLe : e-mail parti ;
//   carteExpire  « AAAA-MM », posé 30 jours avant la fin de la carte ; sepaExpireMail : le mois pour lequel l'e-mail est
//                parti. Le reste du temps, le mois n'est noté que sur commandes/{id}.carteExpire (admin seulement).
const SEPA_APRES_JOURS = 15;
const SEPA_RELANCE_JOURS = 30;
// Type du moyen de paiement Stripe → moyen noté sur la famille (Link = carte enregistrée chez Stripe).
function moyenDe(typeStripe) {
  if (typeStripe === 'sepa_debit') return 'sepa';
  if (typeStripe === 'card' || typeStripe === 'link') return 'carte';
  return typeStripe || null;
}
// Mois de fin de la carte « AAAA-MM » (elle marche jusqu'au dernier jour de ce mois), null pour un RIB ou inconnu.
function expirationDe(pm) {
  const c = pm && pm.card;
  return c && c.exp_month && c.exp_year ? `${c.exp_year}-${String(c.exp_month).padStart(2, '0')}` : null;
}
const finDeCarte = (mois) => (/^\d{4}-\d{2}$/.test(mois || '') ? Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5)), 1) : null);
const CARTE_AVANT_JOURS = 30;
// Au-delà, la carte a expiré sans rien bloquer (la banque l'a renouvelée d'elle-même) : on n'en parle plus.
const CARTE_APRES_JOURS = 35;
const SEPA_REFUS_JOURS = 45;
function carteBientotFinie(mois, maintenant) {
  const fin = finDeCarte(mois);
  return fin != null && maintenant >= fin - CARTE_AVANT_JOURS * JOUR && maintenant < fin + CARTE_APRES_JOURS * JOUR;
}
// Les mois de fin de carte à relire aujourd'hui : du mois d'il y a deux mois au mois prochain.
function moisAVerifier(maintenant) {
  const d = new Date(maintenant);
  return [-2, -1, 0, 1].map((n) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 7));
}
// Pourquoi proposer le prélèvement aujourd'hui : 'expire', 'refus' (réglé depuis), 'mois' (15 jours après le premier
// prélèvement) ou null. Même règle que web/js/abonnement.js raisonSepa.
function sepaRaison(famille, maintenant) {
  const p = famille && famille.paiement;
  const abo = famille && famille.abonnement;
  if (!p || p.moyen !== 'carte' || !abo || abo.statut !== 'actif' || abo.resiliationLe) return null;
  if (carteBientotFinie(p.carteExpire, maintenant)) return 'expire';
  const refus = enMillis(p.refusLe);
  if (refus != null && maintenant < refus + SEPA_REFUS_JOURS * JOUR) return 'refus';
  const premier = enMillis(p.premierLe);
  return premier != null && maintenant >= premier + SEPA_APRES_JOURS * JOUR ? 'mois' : null;
}
// L'encart et l'e-mail sont-ils dus ?
function sepaPropose(famille, maintenant) {
  return sepaRaison(famille, maintenant) != null;
}
// Prélèvements en pause pour une hospitalisation (commandes/{id}.pause = { jusqua }, pauseHospitalisation) : l'e-mail
// « Plus jamais de souci de carte » attend la fin de la pause (3e relecture des e-mails, 10/12).
function prelevementsEnPause(pause, maintenant) {
  const jusqua = pause && enMillis(pause.jusqua);
  return jusqua != null && jusqua > maintenant;
}
// « Plus jamais de souci de carte » attend aussi 7 jours après la fin d'une hospitalisation (hospitalisationJusqua) :
// pas le jour même de « Vos prélèvements reprennent… Rien à faire de votre côté », ni au retour de l'hôpital
// (4e relecture des e-mails, 10/12). commande : la fiche commandes/{id}.
const SEPA_APRES_PAUSE_JOURS = 7;
function sepaAttendPause(commande, maintenant) {
  if (!commande) return false;
  if (prelevementsEnPause(commande.pause, maintenant)) return true;
  const fin = enMillis(commande.hospitalisationJusqua);
  return fin != null && maintenant < fin + SEPA_APRES_PAUSE_JOURS * JOUR;
}
// E-mail à envoyer aujourd'hui : 'mail' (le premier), 'relance' (30 jours après, une seule fois) ou null.
// ou, au plus une fois par carte et par refus : 'expire', 'refus'. Rien d'autre dans les 14 jours qui suivent.
function mailSepaDu(famille, maintenant) {
  const raison = sepaRaison(famille, maintenant);
  if (!raison) return null;
  const p = famille.paiement;
  if (raison === 'expire' && p.sepaExpireMail !== p.carteExpire && maintenant < finDeCarte(p.carteExpire)) return 'expire';
  const refus = enMillis(p.refusLe);
  if (raison === 'refus' && !(enMillis(p.sepaRefusMailLe) >= refus)) return 'refus';
  const special = Math.max(enMillis(p.sepaRefusMailLe) || 0, enMillis(p.sepaExpireMailLe) || 0);
  if (special && maintenant < special + 14 * JOUR) return null;
  const premier = enMillis(p.premierLe);
  if (premier == null || maintenant < premier + SEPA_APRES_JOURS * JOUR) return null;
  if (!p.sepaMailLe) return 'mail';
  const mailLe = enMillis(p.sepaMailLe);
  if (!p.sepaRelanceLe && mailLe != null && maintenant >= mailLe + SEPA_RELANCE_JOURS * JOUR) return 'relance';
  return null;
}

// Faut-il appliquer un événement Stripe à cette famille ? Une famille offerte ne change jamais.
function peutModifier(actuel) {
  return !(actuel && actuel.statut === 'offert');
}

// Gestion de l'abonnement depuis l'appli (résilier, garder, payer, portail Stripe pour la carte ou le compte, factures) :
// tout responsable de la famille, qu'il paie ou non (Tanguy, 18/11 : le responsable agit au nom de la famille,
// l'abonnement reste celui du client Stripe qui paie). Responsable = créateur ou désigné dans admins, et toujours
// membre actif (un ancien responsable parti de la famille peut rester dans admins). Un simple proche, non.
// membre : la fiche families/{fid}/members/{uid} (ou null si absente).
function peutGererAbonnement(famille, uid, membre) {
  if (!famille || !uid || !membre) return false;
  const responsable = famille.createdBy === uid || (Array.isArray(famille.admins) && famille.admins.includes(uid));
  return responsable && (membre.status || 'active') !== 'pending';
}

// Le client Stripe d'un ancien abonnement est-il celui qui paie maintenant ? Même adresse e-mail (sans majuscules ni
// espaces), client pas effacé. Sinon, un nouveau client est créé pour lui (creerPaiement). Pure, testée.
function memeClient(clientStripe, email) {
  const a = String((clientStripe && !clientStripe.deleted && clientStripe.email) || '').trim().toLowerCase();
  const b = String(email || '').trim().toLowerCase();
  return !!a && a === b;
}

// Qui reçoit l'e-mail d'arrêt ou de reprise : toujours l'adresse de la commande (celui qui paie) ; et, si le geste
// vient d'un responsable dans l'appli avec une autre adresse, ce responsable aussi (copie : true), pour qu'il ait
// la preuve de sa demande. auteur : { email, prenom } ou null (admin, site sans compte, arrêt automatique).
function destinatairesArret(emailCommande, auteur) {
  const payeur = String(emailCommande || '').trim().toLowerCase();
  const lui = auteur && String(auteur.email || '').trim().toLowerCase();
  const liste = [];
  if (payeur) liste.push({ email: payeur, copie: false, par: lui && lui !== payeur ? (auteur.prenom || null) : null });
  // Sans adresse de commande (cas ancien) : le responsable reçoit l'e-mail comme s'il payait.
  if (lui && lui !== payeur) liste.push({ email: lui, copie: Boolean(payeur), par: null });
  return liste;
}

// Commande dont le client a demandé l'arrêt (résiliation, annulation, tablette à rendre, deuil) : plus aucun rappel
// d'installation ni d'invitation à envoyer des photos (passe « états de transition », 09/12). Abonnement repris : non.
function finDemandee(c) {
  if (!c) return false;
  const retour = c.restitution && c.restitution.statut;
  if (c.retractation || c.motif === 'deces' || c.resiliationLe) return true;
  return !!retour && retour !== 'annulee';
}

// Codes promo de la page de paiement (Tanguy, 23/12/2026 : un code créé dans Stripe, par exemple à 100 % pour
// toujours et utilisable une seule fois, pour une mamie de la famille ou un ami). Stripe applique la remise à la
// mise en service et à chaque mois de l'abonnement ; ce qui est facturé à part par Papote (dernier mois à l'arrêt)
// passe par ici. `remises` : remises Stripe (« discount ») avec leur coupon lu, ancienne forme (discount.coupon)
// ou nouvelle (discount.source.coupon). Une remise finie avant `finMs` ne compte plus. Un coupon limité à certains
// produits (« s'applique à », coupon.applies_to) ne compte que si `produit`, celui de l'abonnement, en fait partie.
// → centimes, jamais négatif.
function couponVise(coupon, produit) {
  const produits = (coupon && coupon.applies_to && coupon.applies_to.products) || [];
  return !produits.length || produits.includes(produit);
}
function apresRemises(montant, remises, finMs = Date.now(), produit = null) {
  let reste = montant;
  for (const r of remises || []) {
    const coupon = r && (r.coupon || (r.source && r.source.coupon));
    // coupon.valid passe à false dès que le code est épuisé (une seule utilisation) : la remise déjà donnée, elle, dure.
    if (!coupon || typeof coupon !== 'object') continue;
    if (r.end && r.end * 1000 < finMs) continue;
    // « Une seule fois » : déjà servi à la commande, jamais une deuxième fois sur le dernier mois.
    if (coupon.duration === 'once') continue;
    if (!couponVise(coupon, produit)) continue;
    if (coupon.percent_off) reste -= Math.round((reste * coupon.percent_off) / 100);
    else if (coupon.amount_off) reste -= coupon.amount_off;
  }
  return Math.max(0, reste);
}

// Code promo d'une commande, gardé sur commandes/{id}.codePromo (admin, e-mails) : { code, pourcent, montant, duree, mois },
// et horsAbonnement : true quand le coupon est limité à d'autres produits (la mise en service seule, par exemple).
function codePromoResume(promo, coupon, produitAbonnement = null) {
  if (!coupon) return null;
  return {
    code: (promo && promo.code) || null,
    pourcent: coupon.percent_off || null,
    montant: coupon.amount_off || null,
    duree: coupon.duration || null, // once, repeating, forever
    mois: coupon.duration_in_months || null,
    ...(couponVise(coupon, produitAbonnement) ? {} : { horsAbonnement: true }),
  };
}

// Code promo qui rend l'abonnement gratuit pour toujours (100 %, « forever »). Fonction (pas const) : lue au
// chargement du fichier, plus haut.
function abonnementOffertParCode(p) {
  return Boolean(p && p.pourcent === 100 && p.duree === 'forever' && !p.horsAbonnement);
}

// Dernier mois dont la facture n'existe pas encore : Stripe ne répondait pas (« echec » sans facture), ou serveur coupé au milieu
// (« en-cours » depuis plus d'une heure). Repris chaque matin, ESSAIS_DERNIER_MOIS fois au plus.
const ESSAIS_DERNIER_MOIS = 3;
function dernierMoisARefaire(c, maintenant) {
  const d = c.dernierMois;
  if (!d || d.facture || !(d.montant > 0) || (d.essais || 0) >= ESSAIS_DERNIER_MOIS) return false;
  if (c.dette || c.offerte || c.retractation || c.expedition === 'annulee') return false;
  return d.statut === 'echec' || (d.statut === 'en-cours' && maintenant - (enMillis(d.essaiLe || d.le) || 0) > 3600e3);
}

module.exports = {
  ESSAIS_DERNIER_MOIS,
  dernierMoisARefaire,
  prelevementsEnPause,
  sepaAttendPause,
  finDemandee,
  peutGererAbonnement,
  memeClient,
  destinatairesArret,
  enMillis,
  PLUS_DE_TEMPS_JOURS,
  refusPlusDeTemps,
  limiteRepoussee,
  HOSPITALISATION_MIN_JOURS,
  periodesHospitalisation,
  dureeHospitalisation,
  moisAvant,
  debutDuMois,
  moisOffertHospitalisation,
  prelevementsHospitalisation,
  premierARepousser,
  colisEncoreAttendu,
  retractationARefaire,
  retractationOccupee,
  ecartsStripe,
  SEPA_APRES_JOURS,
  SEPA_RELANCE_JOURS,
  moyenDe,
  sepaPropose,
  sepaRaison,
  expirationDe,
  carteBientotFinie,
  moisAVerifier,
  mailSepaDu,
  DELAI_GRACE_JOURS,
  ATTENTE_ENVOI,
  premierPrelevementMs,
  ancrePaiement,
  premierPrelevementDe,
  RESTITUTION_JOURS,
  RESTITUTION_DECES_JOURS,
  BAREME,
  detailNonRendu,
  penaliteRestitution,
  PRIX_MATERIEL,
  NOMS_MATERIEL,
  RAISONS_REMPLACEMENT,
  montantRemplacement,
  sansRetour,
  descriptionRemplacement,
  arretAutomatiqueDu,
  materielPrete,
  montantManquants,
  limiteRestitution,
  restitutionEchue,
  reprisePossible,
  RETRACTATION_JOURS,
  receptionDe,
  materielParti,
  raisonsMauvaisPayeur,
  limiteRetractation,
  retractationPossible,
  rappelRestitutionDu,
  dateResiliation,
  STATUTS_OK,
  SUSPENSION_RETOUR_JOURS,
  suspendueDepuisTrop,
  TOLERANCE_INSTALLATION_MS,
  TOLERANCE_DEBUT_INSTALLATION_MS,
  toleranceDepassee,
  avisPaiement,
  TARIFS,
  TARIF_TABLETTE,
  TARIF_MISE_EN_SERVICE,
  formuleValide,
  formuleVendue,
  FORMULE_BOX,
  formuleDeReprise,
  payeurAnnonce,
  FORMULE,
  estActif,
  statutDepuisStripe,
  garderAbonnementActuel,
  STRIPE_VIVANTS,
  graceDepassee,
  peutModifier,
  factureClient,
  nouveauCode,
  normaliserCode,
  afficherCode,
  apresRemises,
  codePromoResume,
  abonnementOffertParCode,
  materielOffert,
};
