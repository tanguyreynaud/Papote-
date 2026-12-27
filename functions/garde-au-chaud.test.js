// Fonctions gardées éveillées (garde-au-chaud.js) : le signe part vers les bonnes, ne lance jamais rien, n'échoue jamais.
const test = require('node:test');
const assert = require('node:assert');
const chaud = require('./garde-au-chaud');

const MIDI = Date.parse('2026-12-27T11:00:00Z');
const NUIT = Date.parse('2026-12-27T02:00:00Z');
function reseau(reponse = {}) {
  const vus = [];
  const appel = async (url, o = {}) => {
    vus.push({ url, methode: o.method || 'GET', entetes: o.headers || {} });
    if (url.startsWith('http://metadata')) return { ok: true, status: 200, text: async () => 'JETON' };
    return { status: reponse[url] || (o.method === 'OPTIONS' ? 204 : 404) };
  };
  return { vus: () => vus.filter((v) => !v.url.startsWith('http://metadata')), appel };
}

test('le jour : tout le monde ; la nuit : les appels et le SOS seulement', async () => {
  const jour = reseau();
  assert.deepStrictEqual((await chaud.garder({ maintenant: MIDI, appel: jour.appel, enLigne: true })).rates, []);
  assert.strictEqual(jour.vus().length, chaud.TOUJOURS.length + chaud.LE_JOUR.length + chaud.DECLENCHEURS.length + chaud.DECLENCHEURS_LE_JOUR.length);
  const nuit = reseau();
  await chaud.garder({ maintenant: NUIT, appel: nuit.appel, enLigne: true });
  assert.strictEqual(nuit.vus().length, chaud.TOUJOURS.length + chaud.DECLENCHEURS.length);
  assert.ok(nuit.vus().some((v) => v.url.includes('appelssonnerie')));
});

test('jamais un POST : une fonction ne peut pas être lancée par le signe', async () => {
  const r = reseau();
  await chaud.garder({ maintenant: MIDI, appel: r.appel, enLigne: true });
  for (const v of r.vus()) {
    const prive = v.url.includes('.run.app');
    assert.strictEqual(v.methode, prive ? 'PUT' : 'OPTIONS', v.url);
    assert.strictEqual(v.entetes.Authorization, prive ? 'Bearer JETON' : undefined, 'jeton seulement vers nos services privés');
  }
});

test('refus, panne ou hors ligne : aucune erreur, la surveillance des tablettes continue', async () => {
  const r = await chaud.garder({ maintenant: MIDI, enLigne: true, appel: async () => { throw new Error('coupé'); } });
  assert.strictEqual(r.rates.length, r.signes);
  assert.deepStrictEqual(await chaud.garder({ appel: () => assert.fail('rien hors de Google') }), { signes: 0, rates: [] });
});

test('chaque nom existe dans index.js ; les publiques répondent 204 à OPTIONS sans rien faire', async () => {
  process.env.STRIPE_SECRET = 'sk_live_faux';
  const f = require('./index');
  for (const nom of [...chaud.DECLENCHEURS, ...chaud.DECLENCHEURS_LE_JOUR]) assert.ok(f[nom].__endpoint.eventTrigger, nom);
  for (const nom of [...chaud.TOUJOURS, ...chaud.LE_JOUR]) {
    assert.ok(f[nom].__endpoint.httpsTrigger || f[nom].__endpoint.callableTrigger, nom);
    const statut = await new Promise((fini, rate) => {
      const res = {
        statusCode: 200, setHeader() {}, getHeader() {}, set() { return this; }, on() { return this; },
        status(c) { this.statusCode = c; return this; }, send() { fini(this.statusCode); }, json() { fini(this.statusCode); }, end() { fini(this.statusCode); },
        redirect(c) { fini(c); },
      };
      const req = { method: 'OPTIONS', headers: { origin: 'https://mapapote.fr', 'access-control-request-method': 'POST' }, query: {}, header: () => undefined, on() {} };
      Promise.resolve(f[nom](req, res)).catch(rate);
    });
    assert.strictEqual(statut, 204, nom);
  }
});
