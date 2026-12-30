// Que fait le VRAI Stripe de test quand un RIB est ajouté pendant un impayé par carte ? (Tanguy, 29/12)
// Horloges de test, sans émulateur ni webhook : seulement ce que Stripe fait des factures et de l'abonnement.
// Lancer : workflow « RIB pendant un impayé » (secret STRIPE_BAC_A_SABLE).
const CLE = process.env.STRIPE_REEL || '';
if (!/^(sk|rk)_test_/.test(CLE)) { console.log('Clé de test absente : essai sauté.'); process.exit(0); }
const api = new (require('stripe'))(CLE, { apiVersion: '2025-02-24.acacia' });
const JOUR = 86400;
const horloges = [];
const constats = [];
const noter = (l) => { constats.push(l); console.log(`· ${l}`); };
const jour = (s) => (s ? new Date(s * 1000).toISOString().slice(0, 16).replace('T', ' ') : 'aucun');
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function avancer(c, s) {
  await api.testHelpers.testClocks.advance(c.horloge.id, { frozen_time: s });
  for (let i = 0; i < 150; i += 1) {
    await attendre(2000);
    c.horloge = await api.testHelpers.testClocks.retrieve(c.horloge.id);
    if (c.horloge.status === 'ready') return;
  }
  throw new Error(`horloge pas prête (${c.horloge.status})`);
}
const carte = async (c, jeton) => (await api.paymentMethods.attach(jeton, { customer: c.client })).id;
async function moyen(c, pm) {
  await api.customers.update(c.client, { invoice_settings: { default_payment_method: pm } });
  await api.subscriptions.update(c.abo, { default_payment_method: pm });
}
async function rib(c) {
  const m = await api.setupIntents.create({
    customer: c.client, payment_method_types: ['sepa_debit'], confirm: true, usage: 'off_session',
    payment_method_data: { type: 'sepa_debit', sepa_debit: { iban: 'FR1420041010050500013M02606' }, billing_details: { name: 'Essai RIB', email: 'rib@exemple.fr' } },
    mandate_data: { customer_acceptance: { type: 'online', online: { ip_address: '127.0.0.1', user_agent: 'Essai Papote' } } },
  });
  return m.payment_method;
}
async function etat(c, quoi) {
  const f = await api.invoices.retrieve(c.facture, { expand: ['payment_intent.payment_method', 'payment_intent.latest_charge'] });
  const a = await api.subscriptions.retrieve(c.abo);
  const pi = f.payment_intent || {};
  const type = ((pi.latest_charge || {}).payment_method_details || {}).type || '-';
  noter(`${c.nom} | ${quoi} | ${jour(c.horloge.frozen_time)} | facture ${f.status}, ${f.attempt_count} essai(s), dernier par ${type}, paiement ${pi.status}, prochain essai ${jour(f.next_payment_attempt)} | abonnement ${a.status}`);
  return { f, a, pi };
}
// Abonnement dont le premier mois est refusé par la carte.
async function refuse(nom, prix) {
  const horloge = await api.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000), name: `RIB ${nom}` });
  horloges.push(horloge.id);
  const client = await api.customers.create({ email: 'rib@exemple.fr', name: 'Essai RIB', test_clock: horloge.id });
  const c = { nom, horloge, client: client.id };
  const pm = await carte(c, 'pm_card_chargeCustomerFail');
  await api.customers.update(c.client, { invoice_settings: { default_payment_method: pm } });
  const abo = await api.subscriptions.create({ customer: c.client, items: [{ price: prix }], default_payment_method: pm, trial_end: horloge.frozen_time + 2 * JOUR });
  c.abo = abo.id;
  await avancer(c, horloge.frozen_time + 2 * JOUR + 3 * 3600);
  const { data } = await api.invoices.list({ subscription: c.abo, limit: 5 });
  c.facture = data.find((f) => f.amount_due > 0).id;
  await etat(c, 'carte refusée');
  return c;
}
async function suivreBanque(c) {
  for (let i = 1; i <= 8; i += 1) {
    const e = await etat(c, `attente banque, jour ${i - 1}`);
    if (e.f.status === 'paid') return;
    await avancer(c, c.horloge.frozen_time + JOUR);
  }
}

(async () => {
  const { data } = await api.prices.list({ active: true, currency: 'eur', type: 'recurring', limit: 20 });
  let prix = data.find((p) => p.unit_amount === 2990 && p.recurring.interval === 'month');
  if (!prix) prix = await api.prices.create({ currency: 'eur', unit_amount: 2990, recurring: { interval: 'month' }, product_data: { name: 'Essai RIB' } });

  const essais = {
    // A. RIB ajouté pendant les relances (« past_due »), personne ne règle à la main.
    async A() {
      const c = await refuse('A pendant les relances', prix.id);
      await moyen(c, await rib(c));
      await attendre(20000);
      const e = await etat(c, 'RIB ajouté, 20 s après');
      if (e.f.next_payment_attempt) await avancer(c, e.f.next_payment_attempt + 2 * 3600);
      await suivreBanque(c);
    },
    // B. RIB ajouté après les relances (« unpaid ») : est-ce réglé tout seul ? Puis facture payée exprès avec le RIB.
    async B() {
      const c = await refuse('B relances finies', prix.id);
      await avancer(c, c.horloge.frozen_time + 16 * JOUR);
      await etat(c, '16 jours après');
      const pm = await rib(c);
      await moyen(c, pm);
      await avancer(c, c.horloge.frozen_time + 6 * JOUR);
      await etat(c, 'RIB ajouté depuis 6 jours, rien d\'autre');
      await api.invoices.pay(c.facture, { payment_method: pm }).catch((x) => noter(`B | paiement demandé : ${x.message}`));
      await suivreBanque(c);
    },
    // C. Même chose avec une nouvelle carte seulement enregistrée (sans payer la facture).
    async C() {
      const c = await refuse('C nouvelle carte, relances finies', prix.id);
      await avancer(c, c.horloge.frozen_time + 16 * JOUR);
      await moyen(c, await carte(c, 'pm_card_visa'));
      await avancer(c, c.horloge.frozen_time + 6 * JOUR);
      await etat(c, 'nouvelle carte enregistrée depuis 6 jours');
    },
    // D. Le chemin proposé : réglé par carte, puis RIB pour la suite.
    async D() {
      const c = await refuse('D réglé par carte puis RIB', prix.id);
      const bonne = await carte(c, 'pm_card_visa');
      await moyen(c, bonne);
      await api.invoices.pay(c.facture, { payment_method: bonne });
      await etat(c, 'réglé par carte');
      await moyen(c, await rib(c));
      const a = await api.subscriptions.retrieve(c.abo);
      await avancer(c, a.current_period_end + 3 * 3600);
      const { data: l } = await api.invoices.list({ subscription: c.abo, limit: 1 });
      c.facture = l[0].id;
      await suivreBanque(c);
    },
  };
  let rate = 0;
  await Promise.all(Object.entries(essais).map(([n, f]) => f().catch((e) => { rate += 1; noter(`${n} | ERREUR ${e.message}`); })));
  for (const h of horloges) await api.testHelpers.testClocks.del(h).catch(() => null);
  console.log(`\n===== COMPTE RENDU =====\n${constats.sort().join('\n')}\n===== fin =====`);
  process.exit(rate ? 1 : 0);
})();
