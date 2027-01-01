// Argent relu par un 5e agent neuf (01/01), Stripe imité : Stripe coupé au milieu d'un geste à deux temps.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { encaisse, abonnee, finir, famille } = require('./impaye-commun');

brancher();

const API = () => s.stripe.api;
// Le prochain appel `quoi.geste` échoue comme une coupure : avant que Stripe l'ait fait, ou après (fait, réponse perdue).
function couper(quoi, geste, { apres = false, fois = 1 } = {}) {
  const vrai = API()[quoi][geste];
  let reste = fois;
  API()[quoi][geste] = async (...args) => {
    if (reste <= 0) return vrai(...args);
    reste -= 1;
    if (apres) await vrai(...args);
    throw new Error('Simulation : connexion coupée avec Stripe');
  };
  return () => { API()[quoi][geste] = vrai; };
}
const facturesAvec = (cle, v) => [...s.stripe.etat.factures.values()].filter((f) => (f.metadata || {})[cle] === v);
const matin = async () => { s.avancer(1); await s.tache('restitutions'); await s.calme(); };

// ---------- Facture du matériel non rendu ----------

for (const apres of [false, true]) {
  test(`Facture des 200 €, Stripe coupé ${apres ? 'juste après' : 'avant'} l'ajout de sa ligne : la nuit suivante elle fait 200 €, pas 0 € ni 400 €`, async () => {
    const f = await abonnee(apres ? 'Coupeapres' : 'Coupeavant');
    await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
    await s.calme();
    await finir(f.id);
    s.avancer(31);
    await s.tache('restitutions');
    await s.calme();
    const { restitution } = await commande(f.id);
    assert.strictEqual(restitution.statut, 'facturee');
    // Le vrai Stripe n'attache aucune facture à un prélèvement direct (le faux lui en invente une).
    const direct = s.stripe.etat.paiements.get(restitution.paiement);
    s.stripe.etat.factures.delete(direct.invoice);
    direct.invoice = null; direct.latest_charge.invoice = null;
    const remettre = couper('invoiceItems', 'create', { apres });
    try { await s.tache('gestionAutomatique'); await s.calme(); } finally { remettre(); }
    assert.match((await s.lire('gestion/automatique')).erreurs.join(), /connexion coupée/);
    s.avancer(1);
    await s.tache('gestionAutomatique');
    await s.calme();
    const factures = facturesAvec('charge', direct.latest_charge.id);
    assert.deepStrictEqual(factures.map((x) => [x.status, x.amount_due]), [['paid', 20000]]);
  });
}

// ---------- Dernier mois ----------

for (const [quoi, geste, apres] of [
  ['invoiceItems', 'create', false], ['invoiceItems', 'create', true],
  ['invoices', 'create', false], ['invoices', 'create', true],
  ['invoices', 'finalizeInvoice', false],
]) {
  test(`Dernier mois, Stripe coupé ${apres ? 'après' : 'avant'} ${quoi}.${geste} : prélevé tout seul le lendemain, une seule fois`, async () => {
    const f = await abonnee('Dernier');
    await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
    await s.calme();
    const avant = encaisse().filter((m) => m === 2990).length;
    const remettre = couper(quoi, geste, { apres });
    try { await finir(f.id); } finally { remettre(); }
    assert.strictEqual((await commande(f.id)).dernierMois.statut, 'echec');
    s.erreurs.length = 0;
    await matin();
    await matin();
    const c = await commande(f.id);
    assert.strictEqual(c.dernierMois.statut, 'fait');
    assert.ok(c.dernierMois.facture);
    assert.ok(!c.dette, 'rien réclamé à la famille');
    assert.strictEqual(encaisse().filter((m) => m === 2990).length, avant + 1);
    assert.strictEqual(s.stripe.etat.lignes.filter((l) => !l.facture).length, 0, 'aucune ligne oubliée sur le client');
    assert.strictEqual((await famille(f.fid)).abonnement.statut, 'resilie');
  });
}

test('Dernier mois, Stripe coupé, puis la banque refuse la reprise : réclamé comme un mois impayé, pas repris en boucle', async () => {
  const f = await abonnee('Refus');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  const remettre = couper('invoices', 'create');
  try { await finir(f.id); } finally { remettre(); }
  s.stripe.carteExpiree(f.id);
  s.erreurs.length = 0;
  await matin();
  s.erreurs.length = 0;
  await matin();
  const c = await commande(f.id);
  assert.deepStrictEqual([c.dernierMois.statut, c.dernierMois.essais, c.dette.statut, c.dette.montant], ['echec', 1, 'due', 2990]);
  assert.strictEqual(facturesAvec('commande', f.id).filter((x) => x.metadata.dernierMois).length, 1);
});

test('Dernier mois, Stripe coupé plusieurs jours : trois essais, puis « À faire » le dit ; tâche lancée deux fois, un seul prélèvement', async () => {
  const f = await abonnee('Longue');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  const remettre = couper('invoices', 'create', { fois: 99 });
  const gestion = require('../gestion')._test || require('../gestion').regles || require('../gestion');
  const lignes = async () => gestion.aFaire({ commandes: [{ id: f.id, ...(await commande(f.id)) }], stock: [], depenses: [], automatique: { erreurs: [] }, maintenant: Date.now() }).join();
  try {
    await finir(f.id);
    assert.doesNotMatch(await lignes(), /dernier mois/);
    for (let j = 0; j < 4; j += 1) await matin();
    assert.strictEqual((await commande(f.id)).dernierMois.essais, 3);
    assert.match(await lignes(), /dernier mois jamais prélevé/);
  } finally { remettre(); }
  s.erreurs.length = 0;
  await s.db.doc(`commandes/${f.id}`).update({ 'dernierMois.essais': 1 });
  const avant = encaisse().filter((m) => m === 2990).length;
  s.avancer(1);
  await Promise.all([s.tache('restitutions'), s.tache('restitutions')]);
  await s.calme();
  assert.strictEqual(encaisse().filter((m) => m === 2990).length, avant + 1);
});

test('Dernier mois, Stripe coupé après avoir ouvert la facture : réclamé par les relances, prélevé une fois à J+7, aucun e-mail de retard', async () => {
  const f = await abonnee('Ouverte');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  const avant = encaisse().filter((m) => m === 2990).length;
  const remettre = couper('invoices', 'finalizeInvoice', { apres: true });
  try { await finir(f.id); } finally { remettre(); }
  s.erreurs.length = 0;
  s.boite.length = 0;
  for (let j = 0; j < 9; j += 1) await matin();
  const c = await commande(f.id);
  assert.deepStrictEqual([c.dernierMois.statut, c.dette.statut], ['fait', 'reglee']);
  assert.strictEqual(encaisse().filter((m) => m === 2990).length, avant + 1);
  assert.ok(!s.boite.some((m) => m.a === f.qui.email && /retard|impay/i.test(m.sujet)));
});

// ---------- Annuler une commande ----------

test('« Annuler la commande », Stripe coupé à la première lecture : l\'admin voit l\'erreur, rien n\'est noté ; deuxième essai, abonnement arrêté et tout rendu', async () => {
  const qui = await s.compte('Annulee', 'annulee.cinq@exemple.fr');
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: 'Annulee Test' });
  await s.calme();
  const remettre = couper('subscriptions', 'retrieve');
  try {
    await assert.rejects(s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY), /Stripe a refusé l'annulation/);
  } finally { remettre(); }
  s.erreurs.length = 0;
  assert.strictEqual((await commande(id)).expedition, 'a-preparer');
  await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(id)).expedition, 'annulee');
  assert.strictEqual(s.stripe.etat.abonnements.get(id).status, 'canceled');
  assert.strictEqual(s.stripe.etat.remboursements.reduce((t, r) => t + r.amount, 0), 6000);
});
