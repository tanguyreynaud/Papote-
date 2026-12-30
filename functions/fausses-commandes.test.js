const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { essaiPermis, raisonsDuDoute } = require('./fausses-commandes');

const empreinte = (x) => crypto.createHash('sha256').update(x).digest('hex');

test('commande d\'essai : seulement avec le bon code, jamais si l\'empreinte manque', () => {
  assert.strictEqual(essaiPermis('secret', empreinte('secret')), true);
  for (const faux of ['1', '', 'Secret', undefined, null, ['secret'], empreinte('secret')]) assert.strictEqual(essaiPermis(faux, empreinte('secret')), false, String(faux));
  for (const vide of ['', undefined, 'abc']) assert.strictEqual(essaiPermis('', vide) || essaiPermis('secret', vide), false);
});

test('commande d\'essai : l\'empreinte publiée n\'est pas celle d\'un code devinable', () => {
  const env = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  const [, publiee] = env.match(/^ESSAI_EMPREINTE=([0-9a-f]{64})$/m);
  for (const x of ['1', 'oui', 'essai', 'papote', 'test']) assert.notStrictEqual(publiee, empreinte(x));
});

const carte = (country, result, cvc = 'pass') => ({ outcome: { risk_level: 'normal' },
  payment_method_details: { card: { country, three_d_secure: result ? { result } : null, checks: { cvc_check: cvc } } } });

test('paiement douteux : ce qui se dit, et rien pour un client ordinaire', () => {
  assert.deepStrictEqual(raisonsDuDoute(null), []);
  assert.deepStrictEqual(raisonsDuDoute(carte('FR', 'authenticated')), []);
  assert.deepStrictEqual(raisonsDuDoute(carte('FR', null)), [], 'carte française dispensée par sa banque');
  assert.deepStrictEqual(raisonsDuDoute(carte('RE', null)), [], 'La Réunion');
  assert.deepStrictEqual(raisonsDuDoute(carte('CA', 'authenticated')), [], 'enfant au Canada, confirmé par sa banque');
  assert.deepStrictEqual(raisonsDuDoute({ outcome: { risk_level: 'normal' }, payment_method_details: { sepa_debit: { country: 'FR' } } }), []);
  assert.match(raisonsDuDoute(carte('US', null)).join(), /pays lointain \(US\)/);
  assert.match(raisonsDuDoute(carte('FR', 'authenticated', 'fail')).join(), /code au dos/);
  assert.match(raisonsDuDoute({ outcome: { risk_level: 'elevated' } }).join(), /risqué/);
});
