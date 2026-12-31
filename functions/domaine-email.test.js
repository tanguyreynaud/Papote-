// L'adresse d'une commande peut-elle recevoir des e-mails ? (domaine-email.js, Tanguy 31/12)
const test = require('node:test');
const assert = require('node:assert');
const { recoitDesEmails, _vus } = require('./domaine-email');

const erreur = (code) => Object.assign(new Error(code), { code });
const non = (code = 'ENOTFOUND') => async () => { throw erreur(code); };
const muet = { warn() {} };
const annuaire = (r) => ({ resolveMx: async (d) => (d === 'gmail.com' ? [{ exchange: 'mx.google.com' }] : (r.mx || non())(d)), resolve4: r.a || non(), resolve6: r.aaaa || non() });
const essai = (r, x = {}) => { _vus.clear(); return recoitDesEmails('marie@exemple-test.fr', { resolveur: annuaire(r), logger: muet, ...x }); };

test('domaine qui n\'existe pas, ou qui dit ne rien recevoir : refusé', async () => {
  assert.strictEqual(await essai({}), false);
  assert.strictEqual(await essai({ mx: async () => [{ exchange: '', priority: 0 }] }), false);
});
test('boîte aux lettres, ou serveur sans MX : accepté', async () => {
  assert.strictEqual(await essai({ mx: async () => [{ exchange: 'mx.ovh.net' }] }), true);
  assert.strictEqual(await essai({ mx: non('ENODATA'), a: async () => ['1.2.3.4'] }), true);
  assert.strictEqual(await essai({ mx: non('ENODATA'), aaaa: async () => ['::1'] }), true);
});
test('annuaire en panne ou trop lent : l\'adresse passe, la commande n\'est jamais bloquée à tort', async () => {
  assert.strictEqual(await essai({ mx: non('ESERVFAIL') }), true);
  assert.strictEqual(await essai({ mx: non('ETIMEOUT') }), true);
  assert.strictEqual(await essai({ mx: () => new Promise(() => {}) }, { delai: 30 }), true);
  _vus.clear();
  assert.strictEqual(await recoitDesEmails('a@gmail.com', { resolveur: { resolveMx: non(), resolve4: non(), resolve6: non() }, logger: muet }), true, 'même Gmail introuvable : c\'est l\'annuaire');
});
