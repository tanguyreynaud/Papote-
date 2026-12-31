const test = require('node:test');
const assert = require('node:assert');
const c = require('./contestations');
const euros = (x) => `${x / 100} €`;

test('Paiement contesté : montré tant qu\'il n\'est ni gagné ni réglé, sans limite de temps', () => {
  const de = (x, plus = {}) => c.ligne({ nom: 'Paul', contestations: [{ id: 'dp', montant: 6000, le: 0, ...x }], ...plus }, euros);
  assert.match(de({}), /contesté à la banque : Paul \(60 €\)/);
  assert.match(de({ issue: 'perdue' }), /Paul doit encore 60 €/);
  assert.strictEqual(de({ issue: 'gagnee' }), null);
  assert.strictEqual(de({ issue: 'perdue', regleeLe: 1 }), null);
  assert.match(de({}, { expedition: 'annulee' }), /litige/, 'commande annulée, litige encore ouvert');
  assert.strictEqual(de({ issue: 'perdue' }, { expedition: 'annulee' }), null, 'commande annulée : rien à récupérer');
  assert.strictEqual(c.ligne({ nom: 'Paul' }, euros), null);
});
