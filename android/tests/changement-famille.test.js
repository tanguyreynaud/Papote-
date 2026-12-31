// La tablette quitte sa famille (famille supprimée, code neuf par câble, départ) : la page n'en garde rien et repart à
// neuf, mais jamais au milieu d'un SOS. Lancement : node --test android/tests/changement-famille.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'paul', name: 'Paul', tel: '0700000000', responsable: true }] };
const TRACES = ['papote.appels.fid', 'papote.rappelsFaits', 'papote.envoisFermes', 'papote.jeux', 'papote.sosSms', 'bday-2026-10-26-paul'];

async function tablette() {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  await b.android('onPosts', lot([]));
  await b.android('onFamily', PROCHES);
  await b.avancer(8000);
  await b.page.evaluate((cles) => {
    cles.forEach((k) => localStorage.setItem(k, '{}'));
    localStorage.setItem('papote.angleVisage', '90');
    localStorage.setItem('firebase:authUser:x', 'compte');
    window.__avant = true;
  }, TRACES);
  return b;
}
const restes = (b) => b.page.evaluate((cles) => cles.filter((k) => localStorage.getItem(k) !== null), TRACES);
const memePage = (b) => b.page.evaluate(() => window.__avant === true);

async function verifierNeuve(b) {
  assert.strictEqual(await memePage(b), false, 'la page est repartie à neuf');
  assert.deepStrictEqual(await restes(b), []);
  assert.strictEqual(await b.page.evaluate(() => localStorage.getItem('papote.angleVisage')), '90', 'réglage de la tablette gardé');
  assert.strictEqual(await b.page.evaluate(() => localStorage.getItem('firebase:authUser:x')), 'compte', 'compte de la tablette gardé');
  assert.deepStrictEqual(await b.appels('erreurJS'), []);
}

test('famille perdue : plus rien d’elle dans la page', async () => {
  const b = await tablette();
  try {
    await Promise.all([b.page.waitForEvent('load'), b.android('onFamilyLost', {}).catch(() => {})]);
    await verifierNeuve(b);
  } finally { await b.fermer(); }
});

test('départ sans internet : la page oublie quand même, au bout de 8 s', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => { window.papoteAppelsLeave = () => new Promise(() => {}); });
    await b.android('onLeave', {});
    await b.avancer(5000);
    assert.strictEqual(await memePage(b), true);
    await Promise.all([b.page.waitForEvent('load'), b.avancer(4000).catch(() => {})]);
    await verifierNeuve(b);
  } finally { await b.fermer(); }
});

test('famille perdue pendant un SOS : le SOS continue, l’oubli attend', async () => {
  const b = await tablette();
  try {
    await b.toucher('#sos-btn');
    await b.avancer(5500);
    assert.strictEqual((await b.appels('phoneCall')).length, 1);
    await b.android('onFamilyLost', {});
    await b.avancer(60000);
    assert.strictEqual(await memePage(b), true, 'pas de rechargement pendant le SOS');
    assert.ok(await b.page.evaluate(() => localStorage.getItem('papote.sos')), 'l’état du SOS est gardé');
  } finally { await b.fermer(); }
});
