// Ce que le VRAI Stripe écrit dans ses comptes pour un paiement contesté et pour du matériel non rendu remboursé :
// le faux Stripe des parcours l'imite, cet essai vérifie que l'imitation est juste (31/12/2026).
// Lancé par le workflow « Compta, vrai Stripe » (secret STRIPE_BAC_A_SABLE, bac à sable sans webhook), jamais sur le vrai compte.
const test = require('node:test');
const assert = require('node:assert');
const Stripe = require('../../functions/node_modules/stripe');

const CLE = process.env.STRIPE_REEL || '';
if (!/^sk_test_/.test(CLE)) test('sauté : clé du bac à sable absente', { skip: true }, () => {});
else {
  const api = new Stripe(CLE);
  const clients = [];
  const client = async (nom) => { const c = await api.customers.create({ name: nom, email: `compta.${Date.now()}@exemple.fr` }); clients.push(c.id); return c.id; };
  const payer = (customer, pm, amount, description) => api.paymentIntents.create({ customer, amount, currency: 'eur', payment_method: pm, payment_method_types: ['card'], confirm: true, off_session: true, description });
  const attendre = async (f) => { for (let i = 0; i < 20; i += 1) { const r = await f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 2000)); } return null; };
  test.after(async () => { for (const c of clients) await api.customers.del(c).catch(() => null); });

  test('paiement contesté : le mouvement de la banque est compté « contestation », gagné il revient', async () => {
    const { natureMouvement } = require('../../functions/gestion').regles;
    const c = await client('Essai contestation');
    const pi = await payer(c, 'pm_card_createDispute', 2990, "Dernier mois d'abonnement Papote");
    const litige = await attendre(async () => (await api.disputes.list({ payment_intent: pi.id })).data[0]);
    assert.ok(litige, 'litige ouvert');
    const mouvements = async () => (await api.balanceTransactions.list({ source: litige.id, limit: 10, expand: ['data.source'] })).data;
    let l = await attendre(async () => { const x = await mouvements(); return x.length ? x : null; });
    console.log('CONTESTE', JSON.stringify(l.map((b) => [b.type, b.reporting_category, b.amount, b.fee, b.source.object, b.description])));
    assert.deepStrictEqual(l.map(natureMouvement), ['litige']);
    await api.disputes.update(litige.id, { evidence: { uncategorized_text: 'winning_evidence' }, submit: true });
    l = await attendre(async () => { const x = await mouvements(); return x.length > 1 ? x : null; });
    console.log('GAGNE', JSON.stringify((l || []).map((b) => [b.type, b.reporting_category, b.amount, b.fee, b.source.object, b.description])));
    assert.strictEqual((l || []).filter((b) => natureMouvement(b) === 'litige').reduce((t, b) => t + b.amount, 0), 0);
  });

  test('matériel non rendu : facture payée hors Stripe, puis remboursé avec un avoir', async () => {
    const c = await client('Essai matériel');
    const pi = await payer(c, 'pm_card_visa', 20000, 'Papote : matériel non rendu (tablette)');
    let f = await api.invoices.create({ customer: c, collection_method: 'charge_automatically', auto_advance: false, pending_invoice_items_behavior: 'exclude', metadata: { charge: pi.latest_charge } });
    await api.invoiceItems.create({ customer: c, invoice: f.id, amount: 20000, currency: 'eur', description: 'Matériel' });
    f = await api.invoices.finalizeInvoice(f.id, { auto_advance: false });
    f = await api.invoices.pay(f.id, { paid_out_of_band: true });
    console.log('FACTURE', JSON.stringify([f.status, f.amount_paid, f.amount_remaining, f.paid_out_of_band, f.charge]));
    const { payeDe, duDe } = require('../../functions/factures-vente');
    assert.deepStrictEqual([payeDe(f), duDe(f)], [20000, 0], 'payée en entier, rien de dû');
    const r = await api.refunds.create({ payment_intent: pi.id });
    const lignes = [{ type: 'custom_line_item', description: 'Remboursement', quantity: 1, unit_amount: 20000 }];
    const lie = await api.creditNotes.create({ invoice: f.id, refund: r.id, lines: lignes }).then((a) => `ok ${a.number}`, (e) => `REFUS ${e.message}`);
    console.log('AVOIR LIÉ', lie);
    if (/^REFUS/.test(lie)) {
      const a = await api.creditNotes.create({ invoice: f.id, out_of_band_amount: 20000, lines: lignes, metadata: { remboursement: r.id } });
      console.log('AVOIR HORS STRIPE ok', a.number, a.total);
      assert.strictEqual(a.total, 20000);
    }
  });
}
