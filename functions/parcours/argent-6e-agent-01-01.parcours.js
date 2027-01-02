// Argent relu par un 6e agent neuf (01/01), Stripe imité : Stripe coupé à la réception, ou à la facture du dernier mois.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const regles = require('../abonnement');
const { brancher, commande } = require('./commun');
const { abo, abonnee, finir } = require('./impaye-commun');

brancher();

// Le prochain appel `quoi.geste` échoue comme une coupure : avant que Stripe l'ait fait, ou après (fait, réponse perdue).
function couper(quoi, geste, { apres = false } = {}) {
  const api = s.stripe.api[quoi];
  const vrai = api[geste];
  let coupe = false;
  api[geste] = async (...args) => {
    if (coupe) return vrai(...args);
    coupe = true;
    if (apres) await vrai(...args);
    throw new Error('Simulation : connexion coupée avec Stripe');
  };
  return () => { api[geste] = vrai; s.erreurs.length = 0; assert.ok(coupe, `${quoi}.${geste} jamais appelé`); };
}
const limite = (c) => regles.limiteRetractation(c.creeLe.toMillis(), c.envoyeeLe.toMillis(), regles.receptionDe(c));
const pres = (x, y) => Math.abs(x - y) < 2 * 3600e3;

for (const geste of ['retrieve', 'update']) {
  test(`Colis retiré 12 jours après l'envoi, Stripe coupé (${geste}) à ce moment-là : premier prélèvement 30 jours après la réception quand même`, async () => {
    const t = await a.tablettePreparee();
    const { abonnement: id } = await a.commanderEtPayer({ email: `recu.${geste}@exemple.fr` });
    await a.preparerEtEnvoyer(id, t);
    await s.calme();
    s.avancer(12);
    await s.tache('restitutions');
    const remettre = couper('subscriptions', geste);
    try {
      await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
      await s.calme();
    } finally { remettre(); }
    const c = await commande(id);
    assert.ok(abo(id).trial_end * 1000 < limite(c) - 5 * s.JOUR, 'la coupure a bien laissé une date trop proche');
    s.avancer(1);
    await s.tache('restitutions');
    await s.calme();
    assert.ok(pres(abo(id).trial_end * 1000, limite(c)), `prévu le ${new Date(abo(id).trial_end * 1000).toISOString()}, attendu le ${new Date(limite(c)).toISOString()}`);
    // Les matins suivants n'y touchent plus.
    const avant = abo(id).trial_end;
    s.avancer(5);
    await s.tache('restitutions');
    assert.strictEqual(abo(id).trial_end, avant);
  });
}

test('Arrêt déjà demandé : le rattrapage du matin ne bouge pas la date', async () => {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'arret.demande@exemple.fr' });
  await a.preparerEtEnvoyer(id, t);
  await s.calme();
  s.avancer(12);
  const remettre = couper('subscriptions', 'update');
  try {
    await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
    await s.calme();
  } finally { remettre(); }
  abo(id).cancel_at = abo(id).trial_end;
  const avant = abo(id).trial_end;
  s.avancer(1);
  await s.tache('restitutions');
  assert.strictEqual(abo(id).trial_end, avant);
});

test('Dernier mois payé tout seul après une réponse perdue : sa facture est notée sur la commande', async () => {
  const f = await abonnee('Facturenotee');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  const remettre = couper('invoices', 'finalizeInvoice', { apres: true });
  try { await finir(f.id); } finally { remettre(); }
  const facture = [...s.stripe.etat.factures.values()].find((x) => (x.metadata || {}).dernierMois === '1' && x.metadata.commande === f.id);
  assert.strictEqual((await commande(f.id)).dernierMois.facture, undefined, 'la coupure a bien empêché de la noter');
  // Stripe prélève seul une facture finalisée.
  s.stripe.payerFacture(facture.id);
  await s.calme();
  const { dernierMois } = await commande(f.id);
  assert.strictEqual(dernierMois.statut, 'fait');
  assert.strictEqual(dernierMois.facture, facture.id);
});
