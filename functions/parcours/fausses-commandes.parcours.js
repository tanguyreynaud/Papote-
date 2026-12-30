// Fausses commandes (30/12) : ce qu'un robot ou une carte volée peut faire sur la page de commande, et ce que Papote en
// voit avant d'envoyer une tablette. Un client ordinaire ne remarque rien.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { mailsA, commande } = require('./commun');

test.before(() => s.demarrer());
test.after(() => s.arreter());
test.beforeEach(() => s.remettreAZero());

const papote = (motif) => mailsA('contact@mapapote.fr').filter((m) => motif.test(m));
const envoyer = async (type, objet) => {
  const r = await s.requete('stripeWebhook', { corps: { id: `evt_${type}_${Math.random()}`, type, data: { object: objet } }, entetes: { 'stripe-signature': 'faux' } });
  assert.strictEqual(r.statut, 200);
  await s.calme();
};
const CARTE = (country, confirme, risque = 'normal') => ({ outcome: { risk_level: risque },
  payment_method_details: { card: { country, three_d_secure: confirme ? { result: 'authenticated' } : null, checks: { cvc_check: 'pass' } } } });

test('client ordinaire : aucune alerte, et sa banque confirme l\'achat', async () => {
  await a.tablettePreparee();
  const { session, abonnement } = await a.commanderEtPayer({ email: 'paul@exemple.fr', carte: true, controle: CARTE('FR', true) });
  const c = await commande(abonnement);
  assert.strictEqual(c.expedition, 'a-preparer');
  assert.strictEqual(c.alerteFraude, undefined);
  assert.strictEqual(papote(/Vérifier avant/).length, 0);
  assert.deepStrictEqual(s.stripe.etat.sessions.get(session).params.payment_method_options, { card: { request_three_d_secure: 'any' } });
});

test('carte lointaine jugée risquée : Papote prévenu avant l\'envoi, le client confirmé, l\'alerte s\'éteint quand c\'est vérifié', async () => {
  await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: 'x@exemple.fr', carte: true, controle: CARTE('US', false, 'elevated') });
  const c = await commande(abonnement);
  assert.strictEqual(c.alerteFraude.raisons.length, 2);
  assert.strictEqual(c.expedition, 'a-preparer', 'rien n\'est refusé tout seul');
  assert.strictEqual(papote(/Vérifier avant d'envoyer/).length, 1);
  assert.ok(mailsA('x@exemple.fr').length, 'confirmation envoyée comme d\'habitude');
  const vue = async () => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((x) => x.id === abonnement).alerteFraude;
  assert.strictEqual((await vue()).verifieeLe, null);
  await s.appeler('gestionCommande', { commande: abonnement, action: 'paiementVerifie' }, a.TANGUY);
  assert.ok((await vue()).verifieeLe > 0);
});

test('la banque annonce une carte volée : « ne pas envoyer », une seule fois ; une contestation avant l\'envoi le dit aussi', async () => {
  await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: 'y@exemple.fr', carte: true, controle: CARTE('FR', true) });
  const pi = [...s.stripe.etat.paiements.values()].at(-1).id;
  await envoyer('radar.early_fraud_warning.created', { id: 'issfr_1', payment_intent: pi, charge: 'ch_1' });
  await envoyer('radar.early_fraud_warning.created', { id: 'issfr_1', payment_intent: pi, charge: 'ch_1' });
  assert.match((await commande(abonnement)).alerteFraude.raisons.join(), /carte volée/);
  assert.strictEqual(papote(/Vérifier avant d'envoyer/).length, 1);
  await envoyer('charge.dispute.created', { id: 'dp_1', payment_intent: pi, amount: 6000, reason: 'fraudulent' });
  assert.strictEqual(s.boite.filter((m) => /Prélèvement contesté/.test(m.sujet) && /N'envoyez pas la tablette/.test(JSON.stringify(m))).length, 1);
});

test('cartes essayées en rafale : Papote prévenu une fois ; les refus des abonnés ne comptent pas', async () => {
  await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: 'z@exemple.fr', carte: true });
  const client = (await commande(abonnement)).stripeCustomerId;
  for (let i = 0; i < 12; i += 1) await envoyer('payment_intent.payment_failed', { id: `pi_a${i}`, customer: client, metadata: {} });
  assert.strictEqual(papote(/paiements refusés/).length, 0);
  for (let i = 0; i < 9; i += 1) await envoyer('payment_intent.payment_failed', { id: `pi_b${i}`, customer: null, metadata: {} });
  assert.strictEqual(papote(/paiements refusés/).length, 0, 'neuf refus : rien encore');
  for (let i = 0; i < 5; i += 1) await envoyer('payment_intent.payment_failed', { id: `pi_c${i}`, customer: 'cus_inconnu', metadata: {} });
  assert.strictEqual(papote(/paiements refusés/).length, 1);
});

test('prélèvements jamais confirmés en série : Papote prévenu une fois, à partir de 4 dans la journée', async () => {
  for (let i = 0; i < 6; i += 1) await a.tablettePreparee();
  for (let i = 0; i < 5; i += 1) {
    const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email: `faux${i}@exemple.fr` }, depuis: `203.0.113.${20 + i}` });
    s.stripe.payerSession(r.redirection.split('/').pop(), { email: `faux${i}@exemple.fr`, iban: `FR76-000${i}`, telephone: `+3361234500${i}`, sepaEnAttente: true });
    await s.calme();
    assert.strictEqual(papote(/par prélèvement en un jour/).length, i < 3 ? 0 : 1);
  }
});

test('appel en direct sans e-mail : pas de page de paiement, aucune tablette retenue', async () => {
  await a.tablettePreparee();
  const { email, ...sans } = { ...a.RELAIS, email: undefined };
  const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...sans } });
  assert.match(r.redirection, /commande\.html\?formule=sim$/);
  assert.strictEqual((await s.db.collection('reservations').get()).size, 0);
});
