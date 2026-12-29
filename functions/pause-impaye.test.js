const test = require('node:test');
const assert = require('node:assert');
const p = require('./pause-impaye');
const { partager } = require('./panne-prorata');

const t = (x) => Date.parse(`${x}T09:00:00+02:00`);

test('jours de pause : le jour de la mise en pause compte, pas celui où tout revient', () => {
  const pauses = p.joursEnPause({ pausesImpaye: [{ debut: t('2027-04-08'), fin: t('2027-04-20') }] });
  assert.strictEqual(pauses.size, 12);
  assert.deepStrictEqual(p.auProrata(2990, t('2027-05-01'), pauses), { montant: 1794, jours: 12, sur: 30 });
  assert.deepStrictEqual(p.auProrata(2990, t('2027-04-01'), pauses), { montant: 2990, jours: 0, sur: 31 });
  // Le même jour : rien à retirer.
  assert.strictEqual(p.joursEnPause({ pausesImpaye: [{ debut: t('2027-04-08'), fin: t('2027-04-08') + 3600e3 }] }).size, 0);
});

test('pause encore en cours : 7 jours sur 30 à payer, soit 6,98 € ; tout le mois en pause : rien', () => {
  const ab = { statut: 'suspendu', suspenduLe: t('2027-04-08') };
  assert.deepStrictEqual(p.auProrata(2990, t('2027-05-01'), p.joursEnPause({}, ab, t('2027-05-01'))), { montant: 698, jours: 23, sur: 30 });
  assert.strictEqual(p.auProrata(2990, t('2027-06-01'), p.joursEnPause({}, ab, t('2027-06-01'))).montant, 0);
  assert.strictEqual(p.joursEnPause({}, { ...ab, statut: 'actif' }).size, 0);
});

test('facture : ajustée une fois, jamais si elle n\'est plus en brouillon, jamais à 0 €', async () => {
  const faits = [];
  let f = { id: 'in_1', status: 'draft', billing_reason: 'subscription_cycle', total: 2990, amount_due: 2990, created: t('2027-05-01') / 1000, customer: 'cus_1', currency: 'eur', lines: { data: [] } };
  const stripe = {
    invoices: { retrieve: async () => f, finalizeInvoice: async (id, o) => faits.push(['finalise', o.auto_advance]), voidInvoice: async () => faits.push(['annule']) },
    invoiceItems: { create: async (x) => { faits.push([x.amount, x.description]); f.lines.data.push(x); } },
  };
  const appel = (debut) => p.ajuster({ stripe, facture: 'in_1', commande: 'sub_1', c: { pausesImpaye: [{ debut: t(debut), fin: t('2027-05-01') }] } });
  assert.strictEqual(await appel('2027-04-08'), 'ajustee');
  assert.strictEqual(await appel('2027-04-08'), null);
  assert.deepStrictEqual(faits, [[-2292, 'Jours de pause non comptés : 23 sur 30']]);
  f = { ...f, status: 'open', lines: { data: [] } };
  assert.strictEqual(await appel('2027-04-08'), null);
  f = { ...f, status: 'draft' };
  assert.strictEqual(await appel('2027-03-20'), 'annulee');
  assert.deepStrictEqual(faits.slice(1), [['finalise', false], ['annule']]);
});

test('panne pendant un mois en partie en pause : un jour de pause, déjà retiré, n\'est pas rendu une deuxième fois', () => {
  const pauses = p.joursEnPause({ pausesImpaye: [{ debut: t('2027-04-11'), fin: t('2027-04-21') }] });
  const r = partager({ debut: t('2027-04-16'), fin: t('2027-04-26') }, [{ debut: t('2027-04-01'), fin: t('2027-05-01') }], pauses);
  assert.deepStrictEqual([r.lignes[0].jours, r.lignes[0].sur], [5, 20]);
});

test('abonnement du 30 : le mois prélevé le 28 février va du 30 janvier au 28 février (29 jours), pas du 28 au 28', () => {
  const pauses = p.joursEnPause({ pausesImpaye: [{ debut: t('2027-02-07'), fin: t('2027-03-10') }] });
  const fin = t('2027-02-28');
  assert.deepStrictEqual(p.auProrata(2990, fin, pauses, t('2027-01-30') / 1000), { montant: 825, jours: 21, sur: 29 });
  // Date de Stripe absente ou sans rapport avec un mois : le même jour du mois d'avant.
  for (const debut of [null, t('2027-02-10') / 1000, t('2026-12-20') / 1000]) assert.strictEqual(p.auProrata(2990, fin, pauses, debut).sur, 31);
});
