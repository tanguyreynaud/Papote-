// Lancement (Tanguy, 2026-10-30) : on ne vend que les tablettes en stock (VENDRE_SANS_STOCK = false).
// À stock 0, pas de réservation donc pas de paiement, et le site propose « Être prévenu » (liste d'attente).
// Remettre VENDRE_SANS_STOCK à true pour reprendre les précommandes décrites ci-dessous.
//
// Délai annoncé selon le stock réel (Tanguy, 2026-10-21), quand on vend sans stock :
//   en stock                       : 'stock' ;
//   au-delà, jusqu'à stock + 10    : 'precommande' (PRECOMMANDES) ;
//   au-delà de stock + 10          : 'long'.
// Depuis le 29/10/2026, le client voit toujours « expédiée sous 3 à 5 jours ouvrés » : ce délai ne sert plus qu'à
// prévenir Tanguy (e-mail de nouvelle commande) qu'il faut racheter des tablettes.
//
// Disponibles = fiches du stock libres (en stock ou préparées, sans commande, ni d'essai ni hors critères, et pas
//               jumelées à une famille : une tablette dans une famille, comme celle de la « famille test » de Tanguy,
//               n'est jamais à vendre), et mises en vente (Tanguy, 25/11 : une tablette ajoutée au stock n'est pas
//               vendable tant qu'il ne l'a pas « Mise en vente » dans l'admin ; enVente: false. Les fiches d'avant,
//               sans ce champ, restent vendables)
//             - commandes payées pas encore reliées à une fiche
//             - paiements en cours (reservations/{id}, une tablette mise de côté pendant le paiement Stripe).
// Une réservation naît à l'ouverture du paiement, disparaît au paiement réussi (la commande prend le relais)
// ou à l'expiration de la page Stripe ; elle s'éteint d'elle-même à expireLe si Stripe ne prévient pas.

const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const ETATS_LIBRES = ['en-stock', 'preparee'];
const PRECOMMANDES = 10;
const VENDRE_SANS_STOCK = false;
// Commandes qui attendent une tablette : à préparer, ou payées par SEPA en attente de la banque.
const A_SERVIR = ['a-preparer', 'paiement-en-attente'];
// Page de paiement Stripe : 30 minutes (le minimum accepté par Stripe), la réservation 2 minutes de plus.
const DUREE_PAIEMENT_MS = 30 * 60 * 1000;
const MARGE_MS = 2 * 60 * 1000;

const ms = (v) => (v == null ? null : typeof v === 'number' ? v : v.toMillis ? v.toMillis() : null);

// { stock: [{ etat, commande, fid }], commandes: [{ id, expedition }], reservations: [{ expireLe }] } → tablettes du stock
// encore libres, négatif quand des commandes attendent une tablette pas encore achetée.
const solde = (d) => detail(d).n;
// Le même calcul avec ce que « Plus que 2 tablettes » doit savoir (resteAAnnoncer) : enPaiement = tablettes retenues par
// un paiement pas fini, qui peuvent revenir ; pasEnVente = tablettes libres au stock, pas encore mises en vente.
function detail({ stock, commandes, reservations, maintenant }) {
  // Tablette d'essai, installée hors critères sans accord, jumelée à une famille, ou pas mise en vente : pas à vendre.
  const aNous = stock.filter((t) => ETATS_LIBRES.includes(t.etat) && !t.commande && !t.fid && t.essai !== true && !t.horsCriteres);
  const libres = aNous.filter((t) => t.enVente !== false).length;
  const reliees = new Set(stock.map((t) => t.commande).filter(Boolean));
  const enAttente = commandes.filter((c) => A_SERVIR.includes(c.expedition) && !reliees.has(c.id)).length;
  // Essai noté sans tablette mise de côté (plafond RESERVATIONS_MAX atteint) : ne compte pas dans le stock.
  const enPaiement = reservations.filter((r) => r.bloque !== false && (ms(r.expireLe) || 0) > maintenant).length;
  return { n: libres - enAttente - enPaiement, enPaiement, pasEnVente: aNous.length - libres };
}
// Tablettes en stock pour une nouvelle commande (≥ 0).
const tablettesDisponibles = (d) => Math.max(0, solde(d));
// Commandes encore possibles, précommandes comprises (≥ 0).
const placesDisponibles = (n) => Math.max(0, n + PRECOMMANDES);
// Une nouvelle commande peut-elle être payée, d'après le solde du stock ?
const vendable = (n, sansStock = VENDRE_SANS_STOCK) => n >= 1 || (sansStock && placesDisponibles(n) > 0);

// Lectures communes au calcul simple et à la transaction (lire = db ou tx).
async function lireDetail(db, lire, maintenant) {
  const [stock, commandes, reservations] = await Promise.all([
    lire(db.collection('stock').where('etat', 'in', ETATS_LIBRES)),
    lire(db.collection('commandes').where('expedition', 'in', A_SERVIR)),
    lire(db.collection('reservations').where('expireLe', '>', Timestamp.fromMillis(maintenant))),
  ]);
  // Les fiches reliées à une commande à préparer sont dans les états libres : elles suffisent pour « reliees ».
  return detail({
    stock: stock.docs.map((d) => d.data()),
    commandes: commandes.docs.map((d) => ({ id: d.id, ...d.data() })),
    reservations: reservations.docs.map((d) => d.data()),
    maintenant,
  });
}
const lireEtCompter = async (db, lire, maintenant) => (await lireDetail(db, lire, maintenant)).n;

// Commandes encore possibles (précommandes comprises quand on vend sans stock).
async function nombreDisponibles(db) {
  const n = await lireEtCompter(db, (q) => q.get(), Date.now());
  return VENDRE_SANS_STOCK ? placesDisponibles(n) : Math.max(0, n);
}

// Délai d'une nouvelle commande d'après le solde du stock : 'stock', 'precommande' ou 'long'.
function delai(n) {
  if (n >= 1) return 'stock';
  return placesDisponibles(n) > 0 ? 'precommande' : 'long';
}

// Met une tablette de côté pour un paiement. Renvoie { id, expireA (secondes Stripe), delai },
// ou null quand il n'y a plus rien à vendre (rien n'est écrit).
// Le document gestion/stock est lu et écrit à chaque réservation : deux paiements simultanés passent
// l'un après l'autre et ne peuvent pas prendre la même dernière tablette.
// Une tablette mise de côté par page de paiement ouverte : jamais plus de pages ouvertes que de tablettes, donc jamais
// une tablette vendue deux fois quand beaucoup de gens commandent dans la même demi-heure (répétition du lancement,
// 25/12 ; décision du 30/10 : on ne vend que le stock réel). Seule limite (audit 8, N1, 11/11) : au plus 3 tablettes
// mises de côté pour une même adresse internet (ou un même compte, depuis l'appli). Au-delà, sa page s'ouvre encore
// mais ne met plus rien de côté. Sans adresse connue : tous comptés ensemble.
const RESERVATIONS_MAX = 3;
const INCONNUE = 'inconnue';

async function reserver(db, { ip, email } = {}) {
  const maintenant = Date.now();
  const verrou = db.doc('gestion/stock');
  const ref = db.collection('reservations').doc();
  let sansReservation = false;
  const d = await db.runTransaction(async (tx) => {
    sansReservation = false;
    await tx.get(verrou);
    const n = await lireEtCompter(db, (q) => tx.get(q), maintenant);
    if (!vendable(n)) return null;
    const enCours = await tx.get(db.collection('reservations').where('expireLe', '>', Timestamp.fromMillis(maintenant)));
    const adresse = hacher(ip || INCONNUE);
    sansReservation = enCours.docs.filter((x) => x.get('bloque') !== false && x.get('ip') === adresse).length >= RESERVATIONS_MAX;
    // L'essai est toujours noté (limite par adresse et par e-mail, tropDEssais), même sans tablette mise de côté.
    tx.set(ref, {
      creeLe: Timestamp.fromMillis(maintenant), expireLe: Timestamp.fromMillis(maintenant + DUREE_PAIEMENT_MS + MARGE_MS),
      ip: adresse, email: email ? String(email).toLowerCase() : null, ...(sansReservation ? { bloque: false } : {}),
    });
    tx.set(verrou, { derniereReservation: FieldValue.serverTimestamp() }, { merge: true });
    return delai(n);
  });
  if (!d) return null;
  // doc : le document reservations/{doc} de cet essai, même sans tablette mise de côté (noterSession).
  // La page Stripe se ferme toujours au bout de 30 minutes, même sans tablette mise de côté (31/12). Avant, elle restait
  // ouverte 24 heures : payable quand il n'y avait plus de tablette, ou une deuxième fois par le même client.
  const expireA = Math.floor((maintenant + DUREE_PAIEMENT_MS) / 1000);
  return { id: sansReservation ? null : ref.id, expireA, delai: d, doc: ref.id };
}

// Un client vient de lire « complet » : est-ce seulement à cause de pages de paiement ouvertes et pas payées ? Rend le
// nombre de tablettes ainsi retenues, ou 0. Une vraie affluence n'en est pas une : quelqu'un a payé dans la demi-heure,
// ou les pages viennent de s'ouvrir.
const RETENUES_MIN = 4;
async function retenuesSansPaiement(db, maintenant = Date.now()) {
  const enCours = (await db.collection('reservations').where('expireLe', '>', Timestamp.fromMillis(maintenant)).get()).docs
    .filter((d) => d.get('bloque') !== false);
  if (enCours.length < RETENUES_MIN) return 0;
  if (Math.min(...enCours.map((d) => ms(d.get('creeLe')) || maintenant)) > maintenant - 10 * 60 * 1000) return 0;
  const payees = await db.collection('commandes').where('creeLe', '>', Timestamp.fromMillis(maintenant - DUREE_PAIEMENT_MS)).limit(1).get();
  return payees.empty ? enCours.length : 0;
}

// Une seule page de paiement ouverte par e-mail (audit du 11/11, Tanguy : « oui la 1 »). Le client qui revient de
// Stripe et retouche « Payer » retrouve la MÊME page au lieu d'en ouvrir une autre : une seule tablette mise de
// côté quel que soit le nombre d'allers-retours, et il n'est plus jamais arrêté par la limite de 2 essais par heure.
// S'il a changé quelque chose (relais, nom…), l'ancienne page est fermée et remplacée (index.js, commander).
// noterSession : la page Stripe ouverte pour cette réservation, et l'empreinte de ce qui a été demandé.
async function noterSession(db, doc, { session, url, cle, demande }) {
  if (!doc) return;
  await db.doc(`reservations/${doc}`).set({ session, url, cle, demande: demande || null }, { merge: true });
}
// Pages de paiement encore ouvertes pour cet e-mail : [{ doc, session, url, cle, resteMs }], la plus récente d'abord.
// resteMs : temps avant la fermeture de la page chez Stripe (la réservation dure 2 minutes de plus).
async function paiementsOuverts(db, email, maintenant = Date.now()) {
  if (!email) return [];
  const snap = await db.collection('reservations').where('email', '==', String(email).toLowerCase()).get();
  return snap.docs
    .filter((d) => !d.get('remplacee') && (ms(d.get('expireLe')) || 0) > maintenant)
    .sort((x, y) => (ms(y.get('creeLe')) || 0) - (ms(x.get('creeLe')) || 0))
    .map((d) => ({ doc: d.id, session: d.get('session') || null, url: d.get('url') || null, cle: d.get('cle') || null, demande: d.get('demande') || null,
      resteMs: ms(d.get('expireLe')) - MARGE_MS - maintenant }));
}
// Page de paiement remplacée par une nouvelle : sa tablette est rendue tout de suite. Le document reste une heure
// pour la limite par adresse internet, mais ne compte plus pour la limite par e-mail (tropDEssais).
async function remplacer(db, doc) {
  if (typeof doc !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(doc)) return;
  await db.doc(`reservations/${doc}`).set({ remplacee: true, bloque: false, expireLe: Timestamp.fromMillis(Date.now()) }, { merge: true });
}

// Adresse internet du visiteur (audit 8, N1 et N5, 11/11). Le premier élément de X-Forwarded-For est écrit par le
// visiteur lui-même (il met ce qu'il veut) ; le DERNIER est celui que Google ajoute : l'adresse qui s'est vraiment
// connectée. Les fonctions sont appelées en direct (…cloudfunctions.net), sans autre relais devant.
function adresseVisiteur(req) {
  const chaine = String((req.get ? req.get('x-forwarded-for') : req.headers && req.headers['x-forwarded-for']) || '')
    .split(',').map((x) => x.trim()).filter(Boolean);
  return blocInternet(chaine.length ? chaine[chaine.length - 1] : String(req.ip || ''));
}

// Une box ou un téléphone en IPv6 change d'adresse sans cesse, mais garde le même début (les 64 premiers bits) : c'est
// lui qui compte pour toutes les limites par adresse. Une adresse IPv4 reste entière.
function blocInternet(ip) {
  const adresse = String(ip).split('%')[0].toLowerCase();
  const v4 = adresse.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1];
  if (!require('node:net').isIPv6(adresse)) return String(ip);
  const [debut, fin] = adresse.split('::').map((x) => (x ? x.split(':') : []));
  const longueur = (groupes) => groupes.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
  const groupes = fin ? [...debut, ...Array(8 - longueur(debut) - longueur(fin)).fill('0'), ...fin] : debut;
  return `${groupes.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}

// Garde-fou (inspection 5, 3/11) : quelqu'un qui ouvre des pages de paiement sans jamais payer bloquerait tout le
// stock 32 minutes à chaque fois. Au-delà de 5 réservations en une heure depuis la même adresse internet, ou de 2
// pour le même e-mail, la commande est refusée (le site le dit). L'adresse est gardée hachée, une heure.
const ESSAIS_HEURE_IP = 5;
const ESSAIS_HEURE_EMAIL = 2;
const HEURE_MS = 60 * 60 * 1000;

function hacher(texte) {
  return texte ? require('node:crypto').createHash('sha256').update(String(texte)).digest('hex').slice(0, 32) : null;
}

async function tropDEssais(db, { ip, email }) {
  const depuis = Date.now() - HEURE_MS;
  // Une page remplacée par une autre pour le même e-mail (remplacer) n'est pas un essai de plus pour cet e-mail.
  const recentes = async (champ, valeur) => {
    if (!valeur) return 0;
    const snap = await db.collection('reservations').where(champ, '==', valeur).get();
    return snap.docs.filter((d) => (ms(d.get('creeLe')) || 0) >= depuis && !(champ === 'email' && d.get('remplacee'))).length;
  };
  const [parIp, parEmail] = await Promise.all([recentes('ip', hacher(ip || INCONNUE)), recentes('email', email ? String(email).toLowerCase() : null)]);
  return parIp >= ESSAIS_HEURE_IP || parEmail >= ESSAIS_HEURE_EMAIL;
}

// Réservations finies depuis plus d'un jour : effacées (gestionAutomatique), la collection reste petite.
async function nettoyerReservations(db) {
  const vieilles = await db.collection('reservations').where('expireLe', '<', Timestamp.fromMillis(Date.now() - 24 * HEURE_MS)).get();
  let lot = db.batch();
  let n = 0;
  for (const d of vieilles.docs) {
    lot.delete(d.ref);
    if (++n % 400 === 0) { await lot.commit(); lot = db.batch(); }
  }
  if (n % 400) await lot.commit();
  return n;
}

// Paiement réussi, page expirée ou ouverture du paiement ratée : la tablette n'est plus mise de côté.
async function liberer(db, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(id)) return;
  await db.doc(`reservations/${id}`).delete();
}

// Plus de tablette : « Plus de tablette pour l'instant. », et à partir de 5 familles clientes « Papote est victime de son
// succès ! » (Tanguy, 28/12). Une famille cliente = une vraie commande payée (livemode), ni offerte (code promo à 100 %
// compris), ni annulée, rétractée ou résiliée ; une famille qui commande deux fois compte une fois. Le site ne reçoit
// que oui ou non, jamais le nombre.
const FAMILLES_SUCCES = 5;
function familleCliente(c) {
  return c.livemode === true && !require('./abonnement').materielOffert(c) && !['annulee', 'paiement-en-attente'].includes(c.expedition)
    && !c.retractation && c.statutStripe !== 'canceled';
}
const assezDeFamilles = (commandes) => new Set(commandes.filter(familleCliente).map((c) => c.stripeCustomerId || c.id)).size >= FAMILLES_SUCCES;
async function victimeDeSonSucces(db) {
  try {
    const snap = await db.collection('commandes').where('livemode', '==', true).get();
    return assezDeFamilles(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  } catch (_) {
    return false; // illisible : la phrase simple
  }
}

// « Plus que 2 tablettes disponibles » (Tanguy, 29/12) : seulement quand il reste peu PAR RAPPORT au dernier réassort,
// moins de 10 % si le réassort était de moins de 50 tablettes, moins de 5 % s'il était de moins de 100, moins de 2 %
// au-delà. Donc jamais avec un petit stock (10 tablettes ou moins), où la phrase serait là presque tout le temps.
// repere : tablettes à vendre juste après le dernier réassort, noté dans gestion/stock (noterMiseEnVente).
const partAnnoncee = (repere) => (repere < 50 ? 10 : repere < 100 ? 5 : 2);
const ilEnRestePeu = (n, repere) => n >= 1 && n * 100 < partAnnoncee(repere) * repere;
// Le nombre à annoncer, ou null. Jamais une fausse rareté :
//  - les paiements en cours peuvent échouer : il doit en rester peu même s'ils échouent tous ;
//  - d'autres tablettes sont là, juste pas encore mises en vente : rien.
function resteAAnnoncer({ n, enPaiement, pasEnVente }, repere) {
  if (!(n >= 1) || !(repere > 0) || pasEnVente > 0) return null;
  return ilEnRestePeu(n + enPaiement, repere) ? n : null;
}
// bientot : d'autres sont commandées, pas encore reçues.
async function peuDeTablettes(db, d) {
  if (!(d.n >= 1) || d.pasEnVente > 0) return {};
  try {
    const reste = resteAAnnoncer(d, (await db.doc('gestion/stock').get()).get('repere'));
    if (!reste) return {};
    const attendues = await db.collection('stock').where('etat', '==', 'commandee').limit(1).get();
    return { reste, bientot: !attendues.empty };
  } catch (_) {
    return {}; // illisible : pas de phrase, la commande marche quand même
  }
}

// Réassort = une tablette mise en vente pour la première fois : le repère devient ce qu'il y a à vendre maintenant
// (mises en vente une par une, la dernière donne le bon total). Une tablette revenue d'un client, ou retirée puis
// remise en vente, n'est pas un réassort : le repère reste, sauf si le stock le dépasse.
const dejaVendable = (fiche) => (fiche.historique || []).some((h) => h.motif === 'mise en vente' || ['envoyee', 'chez-client', 'en-retour', 'revenue'].includes(h.etat));
async function noterMiseEnVente(db, ficheAvant) {
  const ref = db.doc('gestion/stock');
  await db.runTransaction(async (tx) => {
    const ancien = (await tx.get(ref)).get('repere') || 0;
    const d = await lireDetail(db, (q) => tx.get(q), Date.now());
    const total = Math.max(0, d.n + d.enPaiement);
    const repere = dejaVendable(ficheAvant) ? Math.max(ancien, total) : total;
    if (repere !== ancien) tx.set(ref, { repere, repereLe: FieldValue.serverTimestamp() }, { merge: true });
  });
}

// Lecture publique pour le site : { disponible, precommande, attenteLongue } (vrai/faux), et { reste, bientot } seulement
// quand il en reste peu (peuDeTablettes) ; sinon pas de nombre.
// disponible : une commande peut être payée (sinon le site propose « Être prévenu ») ; precommande : plus de
// tablette en stock ; attenteLongue : au-delà de stock + 10. Le site n'affiche plus ces deux-là (29/10/2026).
// ouvert(req) : les commandes sont-elles ouvertes (index.js, commandePermise : « ?essai=<code> » pour nos essais) ? Fermées : { disponible: false, ouvert: false }.
function routeDisponible(db, logger, { ouvert = () => true } = {}) {
  return async (req, res) => {
    try {
      if (!ouvert(req)) {
        res.set('Cache-Control', 'public, max-age=60, s-maxage=60');
        res.json({ disponible: false, ouvert: false, precommande: false, attenteLongue: false });
        return;
      }
      const compte = await lireDetail(db, (q) => q.get(), Date.now());
      const { n } = compte;
      const succes = !vendable(n) && await victimeDeSonSucces(db);
      // Gardé 60 s par le navigateur et par le cache du site (/api/stock, firebase.vitrine.json) : l'accueil
      // reçoit la réponse en quelques dizaines de millisecondes au lieu d'un démarrage à froid (Tanguy, 12/11).
      res.set('Cache-Control', 'public, max-age=60, s-maxage=60');
      const d = delai(n);
      res.json({ disponible: vendable(n), ouvert: true, precommande: d === 'precommande', attenteLongue: d === 'long', ...(succes ? { succes } : {}),
        ...(await peuDeTablettes(db, compte)) });
    } catch (e) {
      logger.error('stockDisponible', e);
      res.set('Cache-Control', 'no-store');
      res.status(500).json({ erreur: 'indisponible' });
    }
  };
}

// Page d'accueil servie par la fonction accueil (Tanguy, 17/11 : « tout doit apparaître en même temps ») : l'état du
// stock est écrit dans la page (<html data-stock="ok|complet|succes|bientot">), le bon bouton s'affiche dès le premier dessin,
// sans attendre /api/stock. etat : true (on vend), false (complet), 'succes' (complet, 5 familles clientes ou plus), 'bientot' (commandes pas encore ouvertes),
// null (stock illisible : la page le demande elle-même).
function pageAvecStock(html, etat) {
  if (etat == null) return html;
  const valeur = etat === 'bientot' || etat === 'succes' ? etat : etat ? 'ok' : 'complet';
  return html.replace(/<html lang="fr"(?![^>]*data-stock)/, `<html lang="fr" data-stock="${valeur}"`);
}

const ERREUR_COMPLET = () => new HttpsError('resource-exhausted',
  "Plus de tablette pour l'instant. Sur mapapote.fr, touchez « Être prévenu » : nous vous écrivons dès qu'il y en a.");

module.exports = { detail, resteAAnnoncer, noterMiseEnVente, blocInternet, retenuesSansPaiement, assezDeFamilles, victimeDeSonSucces, noterSession, paiementsOuverts, remplacer, adresseVisiteur, RESERVATIONS_MAX, tropDEssais, nettoyerReservations, ESSAIS_HEURE_IP, ESSAIS_HEURE_EMAIL, tablettesDisponibles, placesDisponibles, vendable, VENDRE_SANS_STOCK, delai, PRECOMMANDES, nombreDisponibles, reserver, liberer, routeDisponible, pageAvecStock, lireEtCompter, ERREUR_COMPLET, DUREE_PAIEMENT_MS };
