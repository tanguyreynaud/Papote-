// mapapote.fr/appli (31/12) : l'adresse imprimée dans le QR code du papier du colis. Elle doit toujours exister, et mener
// au bon magasin dès qu'il est ouvert, à l'appli web sinon.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(racine, 'vitrine', 'appli.html'), 'utf8');
const script = page.match(/<script>([\s\S]*?var MAGASINS[\s\S]*?)<\/script>/)[1];
const ouvrir = (userAgent) => {
  let vers = null;
  const r = new Function('navigator', 'location', `${script}; return { destination, MAGASINS };`)({ userAgent }, { replace: (u) => { vers = u; } });
  return { vers, ...r };
};
const PIXEL = 'Mozilla/5.0 (Linux; Android 16; Pixel 9a) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36';
const WEB = 'https://app.mapapote.fr/';

test('adresse du papier du colis : bon magasin quand il est ouvert, appli web sinon', () => {
  const { destination, MAGASINS } = ouvrir(PC);
  const tout = (ouvert) => ({ android: { ...MAGASINS.android, ouvert }, iphone: { ...MAGASINS.iphone, ouvert } });
  assert.strictEqual(destination(PIXEL, tout(true)), 'https://play.google.com/store/apps/details?id=fr.mapapote.famille');
  assert.strictEqual(destination(IPHONE, tout(true)), 'https://apps.apple.com/fr/app/id6853249666');
  assert.strictEqual(destination(PC, tout(true)), WEB);
  for (const ua of [PIXEL, IPHONE, PC, '']) assert.strictEqual(destination(ua, tout(false)), WEB);
  // Un seul magasin ouvert : l'autre téléphone garde l'appli web.
  assert.strictEqual(destination(IPHONE, { ...tout(false), android: tout(true).android }), WEB);
});

test('adresse du papier du colis : la page part toute seule, avec le réglage en ligne', () => {
  for (const ua of [PIXEL, IPHONE, PC]) {
    const { vers, destination, MAGASINS } = ouvrir(ua);
    assert.strictEqual(vers, destination(ua, MAGASINS));
  }
});

test('adresse du papier du colis : /appli est servie, même écrite avec une majuscule', () => {
  const { rewrites } = JSON.parse(fs.readFileSync(path.join(racine, 'firebase.vitrine.json'), 'utf8')).hosting;
  const regle = rewrites.find((r) => r.destination === '/appli.html');
  for (const u of ['/appli', '/Appli', '/APPLI', '/appli/']) assert.match(u, new RegExp(regle.regex));
  assert.doesNotMatch('/application', new RegExp(regle.regex));
});
