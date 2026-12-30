// Fausses commandes (Tanguy, 30/12) : commandes d'essai réservées à Papote, paiements douteux signalés avant l'envoi,
// rafales de paiements refusés ou jamais confirmés. Rien n'est refusé à un client tout seul : une personne regarde.
// Ce qui limite déjà le nombre de pages de paiement (par adresse internet, par e-mail) et le stock retenu : stock.js.
//
// commandes/{id}.alerteFraude = { raisons: [texte], le, verifieeLe?, verifieePar? } : l'admin le montre avant l'envoi.

const crypto = require('node:crypto');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');

// Nos commandes d'essai quand les commandes sont fermées : commande.html?essai=<code>. Le dépôt est public, il ne garde
// que l'empreinte du code (ESSAI_EMPREINTE dans .env), qui ne permet pas de le retrouver.
function essaiPermis(code, empreinte) {
  if (typeof code !== 'string' || !code || !/^[0-9a-f]{64}$/.test(empreinte || '')) return false;
  return crypto.timingSafeEqual(crypto.createHash('sha256').update(code).digest(), Buffer.from(empreinte, 'hex'));
}

// Pays où la banque confirme d'habitude l'achat (« 3D Secure » obligatoire) : Espace économique européen, Royaume-Uni,
// et les territoires français, la Suisse et Monaco, où vivent des enfants de nos clients.
const PAYS_HABITUELS = new Set(('AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK '
  + 'GB CH MC GP MQ GF RE YT PM BL MF NC PF WF').split(' '));

// Ce qui rend un paiement réussi douteux, en clair pour l'admin ; [] : rien à signaler. charge : le paiement chez Stripe.
function raisonsDuDoute(charge) {
  if (!charge) return [];
  const r = [];
  if (['elevated', 'highest'].includes((charge.outcome || {}).risk_level)) r.push('Stripe juge ce paiement risqué');
  const carte = (charge.payment_method_details || {}).card;
  if (carte) {
    const confirme = ['authenticated', 'attempt_acknowledged'].includes((carte.three_d_secure || {}).result);
    if (carte.country && !PAYS_HABITUELS.has(carte.country) && !confirme) r.push(`carte d'un pays lointain (${carte.country}), sans confirmation de la banque`);
    if ((carte.checks || {}).cvc_check === 'fail') r.push('code au dos de la carte faux');
  }
  return r;
}

// Raisons ajoutées à la commande. Rend la fiche si c'est nouveau (Papote est alors prévenu), sinon null : un message de
// Stripe rejoué ne prévient pas deux fois. Une nouvelle raison rouvre une alerte déjà vérifiée.
async function signaler(db, ref, raisons) {
  if (!raisons.length) return null;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const avant = snap.get('alerteFraude.raisons') || [];
    const neuves = raisons.filter((x) => !avant.includes(x));
    if (!neuves.length) return null;
    tx.update(ref, { alerteFraude: { raisons: [...avant, ...neuves], le: Timestamp.now() } });
    return snap;
  });
}

// « C'est vérifié » dans l'admin : l'alerte s'éteint, elle reste dans la fiche.
async function verifiee(ref, qui) {
  await ref.update({ 'alerteFraude.verifieeLe': FieldValue.serverTimestamp(), 'alerteFraude.verifieePar': qui });
}

// Une même alerte au plus une fois par `delai` ms (interne/{nom}.le).
async function uneFoisPar(db, nom, delai, maintenant = Date.now()) {
  const ref = db.doc(`interne/${nom}`);
  return db.runTransaction(async (tx) => {
    const le = (await tx.get(ref)).get('le');
    if (le && le.toMillis() > maintenant - delai) return false;
    tx.set(ref, { le: Timestamp.fromMillis(maintenant) }, { merge: true });
    return true;
  });
}

// Cartes essayées en rafale : paiements refusés sur la page de commande dans la dernière heure (interne/refusPaiement).
// Un vrai client se trompe une ou deux fois. Les prélèvements des abonnés, refusés aussi certains matins, n'y entrent pas.
const REFUS_HEURE = 10;
async function noterRefus(db, paiement, maintenant = Date.now()) {
  const client = typeof paiement.customer === 'string' ? paiement.customer : (paiement.customer || {}).id;
  if (client && !(await db.collection('commandes').where('stripeCustomerId', '==', client).limit(1).get()).empty) return 0;
  const ref = db.doc('interne/refusPaiement');
  return db.runTransaction(async (tx) => {
    const heures = ((await tx.get(ref)).get('heures') || []).filter((t) => t > maintenant - 3600e3);
    heures.push(maintenant);
    tx.set(ref, { heures: heures.slice(-100) }, { merge: true });
    return heures.length;
  });
}

// Prélèvements pas encore confirmés par la banque, commandés depuis moins d'un jour : chacun garde une tablette quelques jours.
const PRELEVEMENTS_JOUR = 4;
async function prelevementsEnAttente(db, maintenant = Date.now()) {
  const snap = await db.collection('commandes').where('expedition', '==', 'paiement-en-attente').get();
  return snap.docs.filter((d) => d.get('creeLe') && d.get('creeLe').toMillis() > maintenant - 24 * 3600e3).length;
}

module.exports = { essaiPermis, raisonsDuDoute, signaler, verifiee, uneFoisPar, noterRefus, REFUS_HEURE, prelevementsEnAttente, PRELEVEMENTS_JOUR };
