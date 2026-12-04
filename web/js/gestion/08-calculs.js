// gestion.js, chapitre 8 : Calculs
import { moisCle, codeCommande, badge } from './01-mise-en-forme.js';
import { dans } from './07-periode.js';
import { donnees, stripe, periode } from './etat.js';

// ---------- Calculs ----------

const ENCAISSEMENTS = ['abonnement', 'tablette-non-rendue'];

function totaux(mouvements, depenses) {
  const t = { encaisse: 0, rembourse: 0, frais: 0, depenses: 0 };
  for (const m of mouvements) {
    if (ENCAISSEMENTS.includes(m.nature)) t.encaisse += m.montant;
    else if (m.nature === 'remboursement' || m.nature === 'litige') t.rembourse += -m.montant;
    if (m.nature !== 'virement') t.frais += m.frais;
    if (m.nature === 'frais') t.frais += -m.montant;
  }
  for (const d of depenses) t.depenses += d.montant;
  t.net = t.encaisse - t.rembourse - t.frais;
  t.resultat = t.net - t.depenses;
  return t;
}

const depensesDe = (p) => donnees.depenses.filter((d) => dans(p, d.date)).sort((a, b) => a.date - b.date);
const depensesPeriode = () => depensesDe(periode);
const recettes = () => stripe.mouvements.filter((m) => ENCAISSEMENTS.includes(m.nature) || m.nature === 'remboursement' || m.nature === 'litige');

function moisDeLaPeriode() {
  const cles = [];
  const d = new Date(periode.debut);
  d.setDate(1);
  // Pas de mois à venir dans le bilan.
  const fin = Math.min(periode.fin, Date.now());
  while (d.getTime() < fin) {
    cles.push(moisCle(d.getTime()));
    d.setMonth(d.getMonth() + 1);
  }
  return cles;
}

function bilanMensuel() {
  const deps = depensesPeriode();
  return moisDeLaPeriode().map((cle) => ({
    cle,
    ...totaux(stripe.mouvements.filter((m) => moisCle(m.le) === cle), deps.filter((d) => moisCle(d.date) === cle)),
  }));
}

// La tablette de cette commande est-elle chez sa famille ? Même règle que le serveur (functions/famille-preparee.js,
// tabletteDansLaFamille) : depuis la « famille préparée » (05/11), la commande a sa famille dès le paiement, c'est
// l'entrée de la tablette qui compte (tabletteRelieeLe) ; avant, la commande reliée (audit du 11/11, point 1).
const tabletteDansLaFamille = (c) => !!c && (c.famillePreparee ? !!c.tabletteRelieeLe : !!c.fid);

// État d'une commande pour le suivi.
function etatCommande(c) {
  if (c.expedition === 'annulee') return 'annulee';
  const r = c.restitution && c.restitution.statut;
  if (r === 'attendue' || r === 'echec') return 'retour';
  // Commande offerte d'une famille supprimée : finie dès que sa tablette n'est plus chez le proche.
  if (r === 'a-recuperer') {
    const t = donnees && donnees.stock.find((x) => x.commande === c.id);
    return t && !['envoyee', 'chez-client', 'en-retour'].includes(t.etat) ? 'terminee' : 'retour';
  }
  if (r === 'rendue' || r === 'facturee' || ['resilie', 'canceled'].includes(c.abonnement)) return 'terminee';
  if (c.expedition === 'a-preparer') return 'a-envoyer';
  // Prélèvement SEPA pas encore confirmé par la banque : ne pas envoyer.
  if (c.expedition === 'paiement-en-attente') return 'paiement';
  if (c.expedition === 'envoyee' && !tabletteDansLaFamille(c)) return 'en-route';
  // Résiliation demandée (par le client ou depuis l'admin) : encore en service jusqu'à la date d'arrêt.
  if (c.resiliationLe) return 'arret';
  return 'active';
}
const ETATS_COMMANDE = {
  'a-envoyer': ['À envoyer', 'info'],
  paiement: ['Paiement en attente (SEPA), ne pas envoyer', ''],
  'en-route': ['En route', 'info'],
  active: ['En service', 'ok'],
  arret: ['Arrêt prévu', 'info'],
  retour: ['Tablette à récupérer', 'ko'],
  terminee: ['Terminée', ''],
  annulee: ['Annulée', ''],
};
const ABONNEMENTS = {
  offert: 'offert', actif: 'actif', impaye: 'impayé', suspendu: 'suspendu', resilie: 'résilié', aucun: 'sans abonnement', installation: 'installation en cours',
  canceled: 'résilié', active: 'actif', trialing: 'premier mois', past_due: 'impayé',
};
const RETOURS = {
  attendue: 'Retour attendu', 'a-recuperer': 'Matériel offert encore à récupérer', echec: 'Non rendue, prélèvement refusé', rendue: 'Tablette rendue', facturee: 'Matériel non rendu, prélevé',
};
const REMBOURSEMENTS = {
  'en-cours': 'en cours de remboursement', 'au-retour': 'remboursés au retour', fait: 'remboursés', echec: 'à rembourser depuis Stripe',
};
// Offre unique depuis le 29/10/2026 : « wifi » ne reste que pour les anciennes commandes de test.
const FORMULES = { sim: 'Tout compris', wifi: 'Wi-Fi (ancienne formule)' };
const formuleTexte = (c) => [FORMULES[c.formule] || c.formule, c.tablette === 'achetee' ? 'tablette achetée' : null,
  c.offerte ? 'offerte' : null]
  .filter(Boolean).join(', ');
const nomCommande = (c) => [codeCommande(c.code), c.nom || c.email].filter(Boolean).join(' · ') || c.id;

// État affiché d'une tablette : « Envoyée » devient « Chez le client » dès qu'elle est entrée dans la famille.
function etatTablette(t) {
  const c = t.commande && donnees.commandes.find((x) => x.id === t.commande);
  if (t.etat === 'envoyee' && tabletteDansLaFamille(c)) return 'chez-client';
  return t.etat;
}
const ETATS_OK = ['chez-client'];
const ETATS_KO = ['perdue', 'hors-service', 'a-reparer', 'revenue'];
const classeEtat = (e) => (ETATS_OK.includes(e) ? 'ok' : ETATS_KO.includes(e) ? 'ko' : e === 'en-stock' ? 'info' : '');

// Pièces d'une tablette : les siennes et celles de son achat.
function piecesTablette(t) {
  const achat = t.depense && donnees.depenses.find((d) => d.id === t.depense);
  return [...(t.pieces || []), ...((achat && achat.pieces) || [])];
}

const DISPONIBLES = ['en-stock', 'preparee'];
// Tablette jumelée à une famille sans commande (la tablette de test dans la « famille test ») : jamais à vendre,
// sans rien à cocher (Tanguy, 5/11). Elle sort d'elle-même du stock libre, comme sur le site (functions/stock.js).
const dansUneFamille = (t) => !!t.fid && !t.commande;
const nomFamille = (fid) => ((donnees.familles || []).find((f) => f.id === fid) || {}).nom || 'sans nom';
const pasAVendre = (t) => `Dans la famille ${nomFamille(t.fid)} : pas à vendre`;
// Libre pour un client : en stock ou préparée, sans commande, dans aucune famille,
// ni d'essai ni hors critères pas gardée (installation par QR), comme functions/stock.js.
const tabletteLibre = (t) => DISPONIBLES.includes(t.etat) && !t.commande && !t.fid && t.essai !== true && !t.horsCriteres;
// Alerte notée au jumelage. « Jumelée sans commande » n'en est plus une : la tablette n'est simplement pas à vendre.
const alerteJumelage = (t) => (t.alerteJumelage === 'jumelée sans commande' ? null : t.alerteJumelage || null);
// Tablettes du stock qui peuvent partir : libres, ou déjà réservées à une commande pas encore envoyée.
function tablettesPretes() {
  const aEnvoyer = new Set(donnees.commandes.filter((c) => etatCommande(c) === 'a-envoyer').map((c) => c.id));
  return donnees.stock.filter((t) => tabletteLibre(t) || (DISPONIBLES.includes(t.etat) && t.commande && aEnvoyer.has(t.commande)));
}

// Installation par QR (functions/installation-qr.js) : ce que la tablette a signalé, bien visible.
function badgesInstallation(t) {
  return [
    t.horsCriteres ? badge('hors critères', 'ko') : null,
    t.simPin ? badge('SIM avec code PIN', 'ko') : null,
    t.essai === true ? badge('tablette d\'essai', 'info') : null,
  ].filter(Boolean);
}


export {
  ENCAISSEMENTS, totaux, depensesDe, depensesPeriode, recettes, bilanMensuel, tabletteDansLaFamille, etatCommande,
  ETATS_COMMANDE, ABONNEMENTS, RETOURS, REMBOURSEMENTS, FORMULES, formuleTexte, nomCommande, etatTablette, classeEtat,
  DISPONIBLES, dansUneFamille, nomFamille, pasAVendre, tabletteLibre, alerteJumelage, tablettesPretes,
  badgesInstallation,
};
