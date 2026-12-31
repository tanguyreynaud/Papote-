// Abonnement de la famille : état écrit par le serveur dans families/{fid}.abonnement,
// paiement et portail Stripe par les fonctions serveur (europe-west1).
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';

const functions = getFunctions(getApp(), 'europe-west1');
const call = (name, data) => httpsCallable(functions, name)(data).then((r) => r.data);

export const OK_STATUTS = ['offert', 'actif', 'impaye', 'installation'];

/** Envois, agenda et appels possibles ? (champ absent = famille d'avant les abonnements). */
export function abonnementOk(family) {
  const abo = family?.abonnement;
  // Installation en cours : rien n'est bloqué (la commande est reliée juste après).
  if (family?.installation && family.installation.etape !== 'fini') return true;
  return !abo || OK_STATUTS.includes(abo.statut);
}

// La tablette est toujours prêtée : 60 € de mise en service à la commande, puis l'abonnement.
export const FORMULES = [
  // Offre unique depuis le 29/10/2026 (Tanguy) : tout compris, carte SIM incluse.
  { formule: 'sim', tablette: 'incluse', titre: 'Papote tout compris', prix: '29,90 € par mois, carte SIM 4G incluse' },
];

export const LIBELLES = {
  offert: 'Offert',
  installation: 'Installation en cours',
  actif: 'Actif',
  impaye: 'Paiement en retard',
  suspendu: 'En pause : paiement non réglé',
  resilie: 'Résilié',
  aucun: 'Pas encore d\'abonnement',
};

// La page Stripe met un moment à remplacer la nôtre : le bouton reste occupé jusque-là. Rendu tout de suite, un 2e toucher
// demandait une deuxième page. Libéré au retour (page gardée par le téléphone) ou après 10 s si elle n'est jamais venue.
function ouvrirPage(url) {
  location.href = url;
  return new Promise((ok) => { addEventListener('pageshow', ok, { once: true }); setTimeout(ok, 10_000); });
}

export async function ouvrirPortail(fid) {
  const { url } = await call('portailClient', { fid });
  await ouvrirPage(url);
}

/** Page Stripe qui règle toute la somme en retard en une fois ; au retour, l'appli s'ouvre avec ?regle=ok. Rend 'page', 'en-route' (prélèvement déjà parti) ou 'rien'. */
export async function payerRetard(fid) {
  const { url, enRoute } = await call('payerRetard', { fid });
  if (!url) return enRoute ? 'en-route' : 'rien';
  location.href = url;
  return 'page';
}

// « Passer au prélèvement » (Tanguy, 10/11) : même règle que le serveur (functions/abonnement.js sepaPropose).
// 15 jours après le premier prélèvement mensuel réussi par carte, tant que l'abonnement est actif sans arrêt prévu.
export const SEPA_APRES_JOURS = 15;
const enMs = (t) => (t == null ? null : typeof t === 'number' ? t : typeof t.toMillis === 'function' ? t.toMillis() : (t.seconds != null ? t.seconds * 1000 : null));
// Sans attendre (Tanguy, 29/12) : 'expire' = la carte finit bientôt (paiement.carteExpire, « AAAA-MM », posé par le
// serveur) ; 'refus' = carte refusée il y a moins de 45 jours, retard réglé depuis. Sinon 'mois', ou null.
const JOUR_MS = 24 * 3600 * 1000;
export function raisonSepa(family, maintenant = Date.now()) {
  const p = family?.paiement;
  const abo = family?.abonnement;
  if (!p || p.moyen !== 'carte' || !abo || abo.statut !== 'actif' || abo.resiliationLe) return null;
  const mois = /^(\d{4})-(\d{2})$/.exec(p.carteExpire || '');
  const fin = mois ? Date.UTC(Number(mois[1]), Number(mois[2]), 1) : null;
  if (fin != null && maintenant >= fin - 30 * JOUR_MS && maintenant < fin + 35 * JOUR_MS) return 'expire';
  const refus = enMs(p.refusLe);
  if (refus != null && maintenant < refus + 45 * JOUR_MS) return 'refus';
  const premier = enMs(p.premierLe);
  return premier != null && maintenant >= premier + SEPA_APRES_JOURS * JOUR_MS ? 'mois' : null;
}
/** « janvier » pour la carte qui finit en « 2027-01 » ; passe : elle a déjà expiré. */
export function finDeCarte(family, maintenant = Date.now()) {
  const [a, m] = family.paiement.carteExpire.split('-').map(Number);
  const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(a, m - 1, 15)));
  return { mois, passe: maintenant >= Date.UTC(a, m, 1) };
}
/** Date du dernier refus de carte (ms), ou 0. */
export const refusDeCarte = (family) => enMs(family?.paiement?.refusLe) || 0;

/** Page Stripe du mandat SEPA (aucun paiement) : au retour, l'appli s'ouvre avec ?sepa=ok. */
export async function passerAuSepa(fid) {
  const { url } = await call('passerAuSepa', { fid });
  await ouvrirPage(url);
}

// « Payer à la place de… » : page Stripe où un responsable met son moyen de paiement (functions payerALaPlace).
export async function payerALaPlace(fid) {
  const { url } = await call('payerALaPlace', { fid });
  await ouvrirPage(url);
}

export async function payer(fid, formule, tablette) {
  const { url } = await call('creerPaiement', { fid, formule, tablette });
  await ouvrirPage(url);
}

/** Relier une commande payée sur le site : par son code (« ABCD-EFGH »), sinon par l'e-mail du compte. */
export function rattacherCommande(fid, code) {
  const clean = (code || '').trim();
  return call('rattacherCommande', clean ? { fid, code: clean } : { fid });
}

/** Résilier (sans engagement) : l'abonnement s'arrête à la date renvoyée ({ le }), fin du mois en cours, prélevé à l'arrêt. */
export function resilier(fid, { motif } = {}) {
  return call('resilierAbonnement', motif ? { fid, motif } : { fid });
}

/** Factures de la famille, les plus récentes d'abord : [{ id, numero, le, montant, statut: 'payee'|'a-payer', pdf, page }]. */
export async function facturesFamille(fid) {
  return (await call('facturesFamille', { fid }))?.factures || [];
}

/** Attestations fiscales du payeur (NOVA) : [] tant que Papote n'a pas de numéro (functions/attestations.js). */
export async function attestationsFamille(fid) {
  return (await call('mesAttestations', { fid }))?.attestations || [];
}

/** Fin de contrat : délai de rétractation, tablette à rendre, remboursement (voir functions/). */
export function finDeContrat(fid) {
  return call('finDeContrat', { fid });
}

/** « Je renvoie la tablette » : le retour créé à la demande : { etiquette, qr }. forme : 'qr' (à montrer) ou 'bon' (à imprimer) ; on peut avoir les deux. */
// adresse { rue, cp, ville } : quand la commande n'en a pas d'utilisable.
export function renvoyerTablette(fid, adresse = null, forme = 'qr') {
  return call('renvoyerTablette', { fid, forme, ...(adresse ? { adresse } : {}) });
}

/** Annuler la commande (30 jours après la réception) : l'abonnement s'arrête tout de suite, tout est remboursé. */
export function retracter(fid) {
  return call('retracter', { fid });
}

/** Invitation d'un proche : un vrai e-mail part de Papote (fonction inviterParEmail). */
export function inviterParEmail(fid, email) {
  return call('inviterParEmail', { fid, email });
}

export function annulerResiliation(fid) {
  return call('annulerResiliation', { fid });
}

// Famille préparée dès la commande (functions/famille-preparee.js) : le responsable donne le nom.
export function nommerFamillePreparee(fid, nom) {
  return call('nommerFamillePreparee', { fid, nom });
}
