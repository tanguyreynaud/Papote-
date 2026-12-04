// gestion.js, chapitre 9 : Accueil
import { prevenir, menuPoints, annoncer, patienter } from '../dialogue.js';
import { appeler, messageErreur } from '../gestion-api.js';
import { simVue, alerteReseau, modePush } from '../sim.js';
import { $ } from './00-debut.js';
import {
  euros, jour, pluriel, h, fonduNouveaux, remplaceFantomes, fonduApresFantomes, stat, cliquable, filtresPastilles,
} from './01-mise-en-forme.js';
import { DEBUT_PAPOTE } from './04-etat.js';
import { pageCourante } from './05-navigation.js';
import { dans, changerPeriode } from './07-periode.js';
import {
  totaux, depensesDe, tabletteDansLaFamille, etatCommande, alerteJumelage, tablettesPretes,
} from './08-calculs.js';
import {
  afficherCommandes, lignesSim, alertesSim, accessoiresAPrevoir, blocAlertes, courrielsAFaire, courrielsRegles,
  marquerReseauVu, fichesAchetees, afficherAutomatique, franchiseTva, afficherTva, afficherCourrier, controleVentes,
  afficherArchives, lierAfficherAccueil,
} from './liens.js';
import { donnees, stripeMois, stripeTotal, prenomAdmin, fixerVueCommandes } from './etat.js';

lierAfficherAccueil(afficherAccueil);

// ---------- Accueil ----------

let filtreTaches = null; // pastille choisie au-dessus de « À faire » (null : pas encore choisie)
let tachesToutes = false; // « Voir les autres » touché

function afficherAccueil() {
  if (!donnees) return;
  const cmd = donnees.commandes;
  const aEnvoyer = cmd.filter((c) => etatCommande(c) === 'a-envoyer').length;
  const aRecuperer = cmd.filter((c) => etatCommande(c) === 'retour').length;
  const sansJumelage = cmd.filter((c) => etatCommande(c) === 'en-route' && c.envoyeeLe && Date.now() - c.envoyeeLe > 20 * 864e5).length;
  const aRembourser = cmd.filter((c) => c.remboursement && c.remboursement.statut === 'echec').length;
  const dispo = tablettesPretes().length;
  const manque = Math.max(0, aEnvoyer - dispo);
  const aVerifier = donnees.stock.filter((t) => t.etat === 'revenue').length;
  const impayees = stripeMois ? stripeMois.abonnements.filter((a) => a.statut === 'past_due').length : 0;
  const familleImpayees = donnees.familles.filter((f) => f.statut === 'impaye');
  const problemes = donnees.automatique ? (donnees.automatique.erreurs || []).length : 0;
  const simsAResilier = lignesSim().filter((l) => l.aResilier).length;
  const simsARegarder = donnees.sims.filter((l) => alertesSim(l).length).length;
  const remplacees = donnees.stock.filter((t) => t.etat === 'en-retour' && t.remplaceePour).length;
  const parCommande = new Map(donnees.stock.filter((t) => t.commande).map((t) => [t.commande, t]));
  const clientsSansSim = cmd.filter((c) => c.expedition !== 'annulee' && c.formule === 'sim' && parCommande.get(c.id)
    && ['envoyee', 'chez-client', 'en-retour'].includes(parCommande.get(c.id).etat) && !parCommande.get(c.id).sim).length;
  const simsSansTablette = donnees.sims.filter((l) => l.statut === 'active' && !l.tablette).length;
  const accessoires = accessoiresAPrevoir().filter((a) => a.manque || a.bas);
  // Achats enregistrés depuis la confirmation de commande : facture à télécharger chez le vendeur (après 5 jours).
  const jumelagesAVoir = donnees.stock.filter(alerteJumelage);
  // Même règle que aFaire (functions/gestion.js) : batterie usée, la tablette revenue ne repart pas.
  const usees = donnees.stock.filter((t) => t.etat === 'revenue' && t.usure);
  const facturesAttendues = donnees.depenses.filter((d) => d.confirmation && Date.now() - (d.date || 0) > 5 * 864e5);
  const aVerifierMail = donnees.depenses.filter((d) => d.aVerifier);
  // Même règle que sansFacture (functions/gestion.js).
  const sansFactureListe = donnees.stock.filter((t) => t.prixAchat == null && !t.acheteeLe && !t.depense
    && !['perdue', 'hors-service'].includes(t.etat) && (t.creeLe || t.preparee || Date.now()) < Date.now() - 5 * 864e5);
  // Tablette installée alors que son achat attend sur une autre fiche : une seule ligne, sur la tablette, au lieu de
  // « reçue sans facture » + « facture à télécharger » pour la même tablette (Tanguy, 2026-10-27).
  const aRelier = sansFactureListe.filter((t) => fichesAchetees(t).length);
  const achatsARelier = new Set(aRelier.flatMap((t) => fichesAchetees(t).map((x) => x.depense)).filter(Boolean));
  const sansFacture = sansFactureListe.length - aRelier.length;
  const simsSansAchat = donnees.sims.filter((l) => !l.depense && l.statut !== 'resiliee').length;
  const accessoiresSansAchat = donnees.accessoires.filter((x) => !(x.depenses || []).length && (x.quantite || 0) > 0).length;
  const erreursMail = donnees.courrier ? (donnees.courrier.erreurs || []).length : 0;
  const tva = franchiseTva();

  // Liens précis : une ligne par tablette ou commande concernée, qui ouvre sa page.
  const tabletteDe = (c) => donnees.stock.find((t) => t.commande === c.id);
  const nomT = (t) => `Tablette ${t.ref || t.numero || t.modele || ''}`.trim();
  const versTablette = (t) => `#tablette/${encodeURIComponent(t.id)}`;
  const versFamille = (f) => {
    const c = cmd.find((x) => x.fid === f.id && x.expedition !== 'annulee');
    return c ? versCommande(c) : `#clients/familles/${encodeURIComponent(f.id)}`;
  };
  const versCommande = (c) => `#commande/${encodeURIComponent(c.id)}`;
  const payeurDe = (f) => { const c = cmd.find((x) => x.fid === f.id && x.expedition !== 'annulee' && x.nom); return c ? `payeur ${c.nom}` : ''; };
  const detailImpaye = (...morceaux) => { const m = morceaux.filter(Boolean); return m.length ? ` : ${m.join(', ')}` : ''; };
  let taches = [
    // Client qui recommande (même IBAN, e-mail, téléphone ou adresse), avant l'envoi : gros signal s'il a déjà mal payé.
    ...cmd.filter((c) => c.alerteDoublon && ['a-preparer', 'paiement-en-attente'].includes(c.expedition))
      .map((c) => (c.alerteDoublon.mauvaisPayeur
        ? [1, `⚠ Ne pas envoyer avant vérification : ${c.nom || c.email || 'client'} a déjà été mauvais payeur (${c.alerteDoublon.raisons.join(', ')})`, versCommande(c), 'ko']
        : [1, `2e commande du même client : ${c.nom || c.email || 'client'}, vérifier avant d'envoyer`, versCommande(c), ''])),
    // Badge « Couverture à vérifier » (Tanguy, 12/11) : regarder la carte de l'ARCEP avant d'envoyer la tablette.
    ...cmd.filter((c) => c.couvertureAVerifier && !c.couvertureVueLe && ['a-preparer', 'paiement-en-attente'].includes(c.expedition))
      .map((c) => [1, `Couverture 4G à vérifier avant l'envoi : ${c.nom || c.email || 'client'}`, versCommande(c), '']),
    // Le travail du jour (tests du 30/11 : l'envoi était caché derrière la pastille « Urgent ») : une ligne par
    // commande à envoyer, toujours en tête, qui ouvre la commande et son bouton « Préparer l'envoi ». Au-delà de 3,
    // une seule ligne vers la liste.
    ...(aEnvoyer <= 3 ? cmd.filter((c) => etatCommande(c) === 'a-envoyer')
      .map((c) => [1, `Commande à envoyer : ${c.nom || c.email || 'client'}${c.preparation && Object.keys(c.preparation.faits || {}).length ? ', préparation commencée' : ''}`, versCommande(c), manque ? 'ko' : '', null, 'envoi'])
      : [[aEnvoyer, `${aEnvoyer} commandes à envoyer`, '#commandes', manque ? 'ko' : '', null, 'envoi']]),
    [manque, `Il manque ${pluriel(manque, 'tablette')} en stock pour les envoyer`, '#stock', 'ko'],
    ...cmd.filter((c) => etatCommande(c) === 'en-route' && c.envoyeeLe && Date.now() - c.envoyeeLe > 20 * 864e5)
      .map((c) => [1, `Tablette pas jumelée après 20 jours : ${c.nom || c.email || 'client'}, l'appeler`, versCommande(c), 'ko']),
    ...cmd.filter((c) => etatCommande(c) === 'retour' && c.restitution.statut !== 'echec').map((c) => {
      const t = tabletteDe(c);
      const main = c.restitution.mainPropreLe ? ' (en main propre)' : '';
      return [1, `${t ? nomT(t) : 'Tablette'} à récupérer chez ${c.nom || c.email || 'le client'}${main}`, t ? versTablette(t) : versCommande(c), ''];
    }),
    ...donnees.stock.filter((t) => t.etat === 'revenue' && !t.usure)
      .map((t) => [1, `${nomT(t)} revenue, à vérifier avant de remettre en stock`, versTablette(t), '']),
    ...cmd.filter((c) => c.remboursement && c.remboursement.statut === 'echec')
      .map((c) => [1, `Remboursement échoué : ${c.nom || c.email || 'un client'}, à faire depuis Stripe`, versCommande(c), 'ko']),
    // Une ligne par famille impayée ou en pause, qui ouvre sa page (Stripe en secours si la famille manque).
    // Mêmes textes que aFaire (functions/gestion.js) ; chaque ligne ouvre la commande de la famille, sinon la famille.
    // 30/11 : le payeur est nommé (la Comptabilité le nomme, l'accueil nommait seulement le proche), dans le détail
    // sous le titre : entre parenthèses dans le titre, la ligne en gras prenait 3 lignes au téléphone.
    ...(familleImpayees.length ? familleImpayees.map((f) => [1, `Famille ${f.nom || 'sans nom'} en retard de paiement${detailImpaye(payeurDe(f), f.graceJusqua ? `pause le ${jour(f.graceJusqua)}` : '')}`, versFamille(f), 'ko'])
      : [[impayees, `${pluriel(impayees, 'abonnement')} impayé${impayees > 1 ? 's' : ''}`, '#compta/factures', 'ko']]),
    ...donnees.familles.filter((f) => f.statut === 'suspendu').map((f) => {
      const depuis = f.suspenduLe || f.majLe;
      const jours = depuis ? Math.floor((Date.now() - depuis) / 864e5) : null;
      // Arrêt automatique à 30 jours (Tanguy, 11/11) : même texte que aFaire (functions/gestion.js, suiteSuspendue).
      // Détail court (30/11 : l'ancien était coupé par « … ») ; les actions sont dans le bloc « Impayé » de la page.
      return [1, `Famille ${f.nom || 'sans nom'} suspendue pour impayé${jours != null ? ` depuis ${pluriel(jours, 'jour')}` : ''}${detailImpaye(payeurDe(f), jours >= 30
        ? (f.resiliationLe ? 'abonnement arrêté par Papote, la tablette doit revenir'
          : 'l\'abonnement s\'arrête tout seul à 9 h') : '')}`, versFamille(f), 'ko'];
    }),
    // Colis jamais retiré au relais, revenu à l'expéditeur d'après Sendcloud (A3).
    ...cmd.filter((c) => etatCommande(c) === 'en-route' && c.etiquettes && c.etiquettes.aller && c.etiquettes.aller.retourExpediteur)
      .map((c) => [1, `Colis de ${c.nom || c.email || 'un client'} en retour chez vous (jamais retiré) : « Colis revenu » dans le ⋮ de la commande l'annule et rembourse`, versCommande(c), 'ko']),
    ...cmd.filter((c) => c.expedition === 'paiement-en-attente' && c.creeLe && Date.now() - c.creeLe > 10 * 864e5)
      .map((c) => [1, `Paiement SEPA en attente depuis plus de 10 jours : ${c.nom || c.email || 'client'}, regarder dans Stripe`, versCommande(c), 'ko']),
    ...cmd.filter((c) => c.dernierMois && c.dernierMois.statut === 'echec')
      .map((c) => [1, `Dernier mois refusé par la banque : ${c.nom || c.email || 'client'}, le contacter`, versCommande(c), 'ko']),
    ...cmd.filter((c) => c.restitution && c.restitution.statut === 'echec')
      .map((c) => [1, `Prélèvement du matériel refusé : ${c.nom || c.email || 'client'}, le contacter`, versCommande(c), 'ko']),
    ...cmd.filter((c) => (c.contestations || []).some((x) => Date.now() - x.le < 60 * 864e5))
      .map((c) => [1, `Prélèvement contesté à la banque : ${c.nom || c.email || 'client'}, voir le litige dans Stripe`, versCommande(c), 'ko']),
    [simsAResilier, `${pluriel(simsAResilier, 'forfait SIM')} payé${simsAResilier > 1 ? 's' : ''} depuis 30 jours pour une tablette sans client : à résilier ou suspendre`, '#stock/sim', 'ko'],
    ...donnees.stock.filter((t) => t.etat === 'en-retour' && t.remplaceePour)
      .map((t) => [1, `${nomT(t)} remplacée, à récupérer chez le client`, versTablette(t), '']),
    [clientsSansSim, `${clientsSansSim} client${clientsSansSim > 1 ? 's' : ''} sans carte SIM notée sur sa tablette`, '#stock/sim', 'ko'],
    [simsSansTablette, `${simsSansTablette} ligne${simsSansTablette > 1 ? 's SIM actives reliées' : ' SIM active reliée'} à aucune tablette`, '#stock/sim', 'ko'],
    // Réseau mobile chez le client, d'après les antennes que sa tablette entend (sim.js, reseauMobile). « Vu » dans le ⋮
    // l'enlève de la liste et du compteur ; elle ne revient que si le réseau empire (sim.js, reseauAVoir).
    ...donnees.stock.filter((t) => t.etat === 'chez-client' && t.fid).map((t) => {
      const vue = simVue(t.fid);
      const alerte = alerteReseau(vue);
      const uid = vue && (vue.membreId || t.tabletUid);
      return alerte ? [1, `${nomT(t)}, réseau mobile : ${alerte.charAt(0).toLowerCase()}${alerte.slice(1)}`, versTablette(t), 'ko',
        uid ? { libelle: 'Vu', faire: () => marquerReseauVu(t.fid, uid, vue.reseau) } : null] : null;
    }).filter(Boolean),
    // Réveil par le serveur en panne depuis plus de 24 h, ou secours bridé (sim.js, modePush ; verrou n°4).
    ...donnees.stock.filter((t) => t.etat === 'chez-client' && t.fid).map((t) => {
      const vue = simVue(t.fid);
      const p = modePush(vue && vue.sim);
      return p && p.alerte ? [1, `${nomT(t)}, notifications : ${p.mode === 'bride' ? 'bridé, messages relevés toutes les 5 min' : p.texte} (push en panne depuis plus de 24 h)`, versTablette(t), 'ko'] : null;
    }).filter(Boolean),
    [simsARegarder, `${simsARegarder} carte${simsARegarder > 1 ? 's' : ''} SIM à regarder (promo, activation, carte bancaire)`, '#stock/sim', 'ko'],
    ...accessoires.map((a) => [1, a.manque ? `${a.nom} : il en manque ${a.manque} pour les envois` : `${a.nom} : stock bas (${a.quantite || 0})`, '#stock/accessoires', a.manque ? 'ko' : '']),
    ...jumelagesAVoir.map((t) => [1, `${nomT(t)} ${alerteJumelage(t)}`, versTablette(t), 'ko']),
    ...usees.map((t) => [1, `${nomT(t)} revenue : ${t.usure}, à retirer du parc`, versTablette(t), 'ko']),
    // Une ligne par achat, qui ouvre la page de cet achat.
    ...aRelier.map((t) => {
      const achats = fichesAchetees(t);
      const de = [...new Set(achats.map((x) => x.fournisseur).filter(Boolean))].join(' ou ');
      return [1, `${nomT(t)} n'est reliée à aucun achat : sur sa fiche, ligne « Achat », choisir la tablette achetée${de ? ` chez ${de}` : ''}`, versTablette(t), 'ko'];
    }),
    ...facturesAttendues.filter((d) => !achatsARelier.has(d.id)).map((d) => [1, `Facture ${d.fournisseur || 'du vendeur'} à télécharger : ${d.libelle || 'achat'}${d.numero ? `, commande ${d.numero}` : ''}. La télécharger chez le vendeur puis l'envoyer à factures@`,
      `#depense/${encodeURIComponent(d.id)}`, 'ko']),
    // Chaque carte SIM et chaque accessoire doit avoir son achat (Tanguy, 2026-10-22).
    [simsSansAchat, `${simsSansAchat} carte${simsSansAchat > 1 ? 's' : ''} SIM sans achat lié : ouvrir la carte et choisir son achat`, '#stock/sim', ''],
    [accessoiresSansAchat, `${pluriel(accessoiresSansAchat, 'accessoire')} sans achat lié : ouvrir l'accessoire et ajouter son achat`, '#stock/accessoires', ''],
    [sansFacture, `${pluriel(sansFacture, 'tablette')} reçue${sansFacture > 1 ? 's' : ''} sans facture depuis 5 jours : transférez la facture du vendeur à factures@mapapote.fr`, '#stock', 'ko'],
    ...aVerifierMail.map((d) => [1, `Facture ${d.fournisseur || ''} à vérifier : ${[d.libelle, euros(d.montant)].filter(Boolean).join(', ')}, reçue par e-mail`.replace('  ', ' '),
      `#depense/${encodeURIComponent(d.id)}`, '']),
    // Le détail est sous la liste des dépenses (Compta > Dépenses, #courrier) : le lien y ouvre et y descend
    // (ANCRES, afficherPage). Avant, il pointait sur #accueil et un clic ne faisait rien (Tanguy, 19/11).
    [erreursMail, `${pluriel(erreursMail, 'problème')} au dernier relevé de factures@mapapote.fr : détail sous la liste des dépenses`, '#compta/depenses/releve', 'ko'],
    [tva && tva.alerte ? 1 : 0, tva ? tva.alerte : '', '#compta/impots', 'ko'],
    [problemes, `${pluriel(problemes, 'problème')} lors du dernier passage automatique`, '#outils/automatique', 'ko'],
    // Contrôle des factures de vente à la clôture (Tanguy, 10/11) : une ligne par point, du mois le plus récent.
    ...controleVentes().map((t) => [1, t, '#compta/impots/registres', 'ko']),
    // E-mails rejetés par Brevo ou non partis après un second essai (A3) : une ligne par adresse, mêmes textes que le
    // récap du lundi ; « Réglé » dans le ⋮ la retire (corriger l'adresse sur la commande la retire aussi).
    ...courrielsAFaire().map(({ texte, ids, commande }) => [1, texte, commande ? versCommande({ id: commande }) : '#commandes', 'ko',
      { libelle: 'Réglé', faire: () => courrielsRegles(ids) }]),
    // Sauvegarde du dimanche sans réussite depuis plus de 8 jours (texte calculé par le serveur, sauvegarde-alerte.js).
    [donnees.sauvegardeAFaire ? 1 : 0, donnees.sauvegardeAFaire || '', '#accueil', 'ko'],
    // Carte SIM d'une tablette sans réseau depuis plus de 2 h (texte du serveur, sim-hors-service.js), levée au retour.
    ...(donnees.simAFaire || []).map((texte) => [1, texte, '#stock', 'ko']),
    // Déclarations des familles pas encore traitées (texte du serveur, declaration.js) : ouvre Clients > Déclarations.
    ...(donnees.declarationsAFaire || []).map((texte) => [1, texte, '#clients/declarations', 'ko']),
    // Même numéro de portable pour deux proches d'une famille (texte du serveur, tel-unique.js) : ouvre la famille.
    ...(donnees.telDoubles || []).map((d) => [1, d.texte, `#clients/familles/${encodeURIComponent(d.fid)}`, '']),
  ].filter(([n]) => n > 0);
  // Lignes masquées 7 jours par l'admin (gestionReglages, masquer) : elles reviennent seules si rien n'est réglé.
  const cleTache = ([, texte, lien]) => `${lien}|${texte}`;
  const masquees = new Set(((donnees.reglages && donnees.reglages.masquees) || []).filter((m) => m.jusqua > Date.now()).map((m) => m.cle));
  const nMasquees = taches.filter((t) => masquees.has(cleTache(t))).length;
  const masquer = async (cle, jours) => {
    try {
      const r = await patienter(jours ? 'Ligne masquée pour 7 jours…' : 'Lignes réaffichées…',
        () => appeler('gestionReglages', { masquer: jours ? { cle, jours } : { tout: true, jours: 0 } }));
      donnees.reglages.masquees = r.masquees || [];
      afficherAccueil();
      annoncer(jours ? 'Masquée 7 jours' : 'Tout est réaffiché');
    } catch (e) {
      prevenir(messageErreur(e));
    }
  };
  taches = taches.filter((t) => !masquees.has(cleTache(t)));
  // Une seule liste courte : l'urgent d'abord, le reste à un toucher (pastilles « Tout », « Clients », « Matériel »…).
  // Chaque ligne : un titre court, le détail en dessous, un point rouge si c'est urgent, sa rubrique à droite.
  const groupe = (lien) => (/^#(commande|client)/.test(lien) ? 'Clients'
    : /^#(tablette|stock|sim)/.test(lien) ? 'Matériel' : /^#(depense|compta)/.test(lien) ? 'Comptabilité' : 'Fonctionnement');
  // « Urgent » = ce qui presse (point rouge) et ce qui part aujourd'hui (les envois, point bleu), envois en tête.
  const envois = taches.filter((t) => t[5] === 'envoi');
  const urgentes = [...envois, ...taches.filter((t) => t[3] === 'ko' && t[5] !== 'envoi')];
  const rouges = taches.filter((t) => t[3] === 'ko').length;
  const parGroupe = (g) => taches.filter((t) => groupe(t[2]) === g);
  // Liste déjà courte (8 lignes au plus) : tout est montré, pas besoin de trier.
  const COURT = 8;
  if (filtreTaches === null || (filtreTaches !== 'tout' && filtreTaches !== 'urgent' && !parGroupe(filtreTaches).length)) filtreTaches = urgentes.length && taches.length > COURT ? 'urgent' : 'tout';
  if (filtreTaches === 'urgent' && !urgentes.length) filtreTaches = 'tout';
  const montrees = filtreTaches === 'urgent' ? urgentes : filtreTaches === 'tout' ? [...urgentes, ...taches.filter((t) => !urgentes.includes(t))] : parGroupe(filtreTaches);
  $('filtres-taches').hidden = taches.length <= COURT;
  filtresPastilles($('filtres-taches'), [
    { valeur: 'tout', libelle: 'Tout', n: taches.length },
    { valeur: 'urgent', libelle: 'Urgent', n: urgentes.length },
    ...['Clients', 'Matériel', 'Comptabilité', 'Fonctionnement'].map((g) => ({ valeur: g, libelle: g, n: parGroupe(g).length })),
  ], filtreTaches, (v) => { filtreTaches = v; tachesToutes = false; afficherAccueil(); });
  const ligneTache = (tache) => {
    const [, texte, lien, classe] = tache;
    const i = texte.indexOf(' : ');
    const [titre, detail] = i > 0 ? [texte.slice(0, i), texte.slice(i + 3)] : [texte, null];
    return h('li', { class: 'ligne-tache' }, h('a', { href: lien, class: [classe === 'ko' ? 'urgent' : '', tache[5] === 'envoi' ? 'envoi' : ''].filter(Boolean).join(' ') },
      h('span', { class: 'pastille-tache', 'aria-hidden': 'true' }),
      h('span', { class: 'tache' }, h('span', { class: 'tache-titre' }, titre.charAt(0).toUpperCase() + titre.slice(1)),
        detail ? h('span', { class: 'tache-detail' }, detail.charAt(0).toUpperCase() + detail.slice(1)) : null),
      h('span', { class: 'badge rubrique', 'aria-hidden': 'true' }, groupe(lien))),
    menuPoints([tache[4], { libelle: 'Masquer 7 jours', court: 'Masquer', discret: true, faire: () => masquer(cleTache(tache), 7) }], 'Actions pour cette ligne'),
    h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'));
  };
  const vues = tachesToutes ? montrees : montrees.slice(0, COURT);
  const reste = montrees.length - vues.length;
  const tachesFantomes = remplaceFantomes($('a-faire'));
  $('a-faire').replaceChildren(...(taches.length ? vues.map(ligneTache) : [h('li', { class: 'vide' }, 'Rien à faire pour le moment.')]),
    ...(reste > 0 ? [h('li', { class: 'voir-plus' }, h('button', { type: 'button', class: 'link', onclick: () => { tachesToutes = true; afficherAccueil(); } },
      `Voir ${reste > 1 ? `les ${reste} autres` : 'la dernière'}`))] : []),
    ...(nMasquees ? [h('li', { class: 'muted small masquees' }, `${pluriel(nMasquees, 'ligne')} masquée${nMasquees > 1 ? 's' : ''} pour 7 jours · `,
      h('button', { type: 'button', class: 'link', onclick: () => masquer(null, 0) }, 'Tout réafficher'))] : []));
  fonduApresFantomes($('a-faire'), tachesFantomes);
  fonduNouveaux($('a-faire'), [...$('a-faire').querySelectorAll(':scope > li.ligne-tache')]);
  // Sous le titre : la date du jour et ce qui presse.
  const ceJour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  if (pageCourante() === 'accueil' && prenomAdmin) $('titre-page').textContent = `Bonjour ${prenomAdmin}`;
  $('sous-accueil').textContent = `${ceJour.charAt(0).toUpperCase()}${ceJour.slice(1)} · ${envois.length ? `${aEnvoyer > 1 ? `${aEnvoyer} envois` : '1 envoi'} · ` : ''}${rouges ? `${pluriel(rouges, 'chose')} urgente${rouges > 1 ? 's' : ''}` : envois.length ? 'rien d\'urgent' : taches.length ? `${pluriel(taches.length, 'chose')} à faire` : ''}`.replace(/ · $/, '');

  const pastille = (id, n) => {
    $(id).hidden = !n;
    $(id).textContent = n || '';
  };
  pastille('n-accueil', taches.length);
  pastille('n-menu', taches.length);
  pastille('n-commandes', aEnvoyer + aRecuperer);
  pastille('n-stock', manque + aVerifier + simsAResilier + simsARegarder + accessoires.length + remplacees + clientsSansSim + simsSansTablette);
  blocAlertes($('alertes-accueil'), donnees.alertes || [], { titre: 'Alertes envoyées aux familles', avecTablette: true });
  afficherAutomatique();
  afficherCourrier();
  afficherArchives();
  afficherTva(tva);

  if (stripeMois) {
    const n = new Date();
    const mois = { debut: new Date(n.getFullYear(), n.getMonth(), 1).getTime(), fin: new Date(n.getFullYear(), n.getMonth() + 1, 1).getTime() };
    const t = totaux(stripeMois.mouvements, depensesDe(mois));
    const tTotal = stripeTotal ? totaux(stripeTotal.mouvements, donnees.depenses) : null;
    // Abonnés : d'après l'état des familles écrit par le serveur (les offertes à part).
    // Famille préparée payée mais dont la tablette n'est pas encore entrée (à envoyer ou en route) : pas encore un
    // abonné servi, comptée à part (audit du 11/11, point 1).
    const enAttente = (f) => {
      const siennes = cmd.filter((c) => c.fid === f.id && c.expedition !== 'annulee');
      return siennes.length > 0 && siennes.every((c) => !tabletteDansLaFamille(c));
    };
    const abonnes = donnees.familles.filter((f) => ['actif', 'impaye', 'suspendu'].includes(f.statut));
    const payants = abonnes.filter((f) => !enAttente(f)).length;
    const attente = abonnes.length - payants;
    const offerts = donnees.familles.filter((f) => f.statut === 'offert').length;
    // Chaque chiffre du mois ouvre sa page, réglée sur « Ce mois-ci ».
    const argent = (onglet) => () => {
      if ($('p-choix').value !== 'mois') { $('p-choix').value = 'mois'; changerPeriode(); }
      location.hash = `#compta/${onglet}`;
    };
    // Bilan sur toute la vie de Papote (période « Autre » depuis le début).
    const depuisLeDebut = () => {
      $('p-choix').value = 'perso';
      $('p-du').value = new Date(DEBUT_PAPOTE).toLocaleDateString('sv-SE');
      $('p-au').value = n.toLocaleDateString('sv-SE');
      changerPeriode();
      location.hash = '#compta/bilan';
    };
    const kpiFantomes = remplaceFantomes($('kpi-mois'));
    $('kpi-mois').replaceChildren(
      cliquable(stat(String(payants), payants > 1 ? 'abonnés' : 'abonné', [offerts ? `+ ${offerts} offert${offerts > 1 ? 's' : ''}` : null,
        attente ? `+ ${attente} tablette${attente > 1 ? 's' : ''} pas encore installée${attente > 1 ? 's' : ''}` : null].filter(Boolean).join(', ') || null),
      () => { location.hash = '#clients/familles'; }),
      cliquable(stat(String(cmd.filter((c) => dans(mois, c.creeLe)).length), 'nouvelles commandes ce mois'), () => {
        fixerVueCommandes('toutes');
        $('filtre-commandes').value = '';
        location.hash = '#commandes';
        afficherCommandes();
      }),
      cliquable(stat(euros(t.resultat), 'résultat ce mois', `${euros(t.encaisse)} encaissés, ${euros(t.depenses)} dépensés`, t.resultat < 0 ? 'neg' : null), argent('bilan')),
      tTotal ? cliquable(stat(euros(tTotal.resultat), 'résultat total', 'depuis le début de Papote', tTotal.resultat < 0 ? 'neg' : null), depuisLeDebut) : null,
    );
    fonduApresFantomes($('kpi-mois'), kpiFantomes);
  }
}


export { afficherAccueil };
