// « Comprendre Papote » puis « Voir mon prix » (vitrine/decouvrir.html), avec NOVA allumé pour l'essai seulement :
// au clavier seul, avec ce qu'un lecteur d'écran entend, et en gros caractères (24/12).
//
// Lancer : node --test outils/galerie/decouvrir.test.js   (playwright installé, NODE_PATH si global)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { servir, RACINE } = require('./commun');

const CORS = { 'Access-Control-Allow-Origin': '*' };
const LYON = { type: 'FeatureCollection', features: [{ geometry: { type: 'Point', coordinates: [4.835, 45.758] }, properties: { label: 'Lyon', name: 'Lyon', city: 'Lyon', postcode: '69001', citycode: '69123', type: 'municipality' } }] };
let srv, nav;
test.before(async () => { srv = await servir(path.join(RACINE, 'vitrine')); nav = await chromium.launch(); });
test.after(async () => { await nav.close(); srv.close(); });

async function ouvrir({ gros, couverture = { status: 200, json: { eligible: true, part: 1 } }, attente = 0 } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce', locale: 'fr-FR' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (r) => {
    const u = r.request().url();
    if (/geocodage/.test(u)) return r.fulfill({ headers: CORS, json: LYON });
    if (/couverture/.test(u)) { await new Promise((ok) => setTimeout(ok, attente)); return r.fulfill({ headers: CORS, ...couverture }); }
    return r.fulfill({ status: 204, headers: CORS });
  });
  await ctx.route('**/decouvrir.html*', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(RACINE, 'vitrine', 'decouvrir.html'), 'utf8').replace("var NOVA = '';", "var NOVA = 'SAP000000000';") }));
  const page = await ctx.newPage();
  await page.goto(srv.url + '/decouvrir.html');
  if (gros) await page.addStyleTag({ content: `html { font-size: ${gros}% !important; }` });
  return page;
}
const actif = (page) => page.evaluate(() => document.activeElement.innerText || document.activeElement.id || '');
// Loisirs reste caché tant que LOISIRS est à false : 4 étapes aujourd'hui, 5 demain.
const etapes = (page) => page.locator('#barres > *').count();
const dit = (page) => page.locator('#dit').textContent();
async function tabJusqua(page, re) {
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); if (re.test(await actif(page))) return; }
  throw new Error('jamais atteint avec Tab : ' + re);
}
async function valider(page, ecran) { await page.keyboard.press('Enter'); await page.locator('#' + ecran + '.on').waitFor(); }

test('Au clavier seul, du défilé jusqu\'à « Commander » : chaque écran prend la main sur sa question, les étapes sont dites', async () => {
  const page = await ouvrir();
  await tabJusqua(page, /^Suivant$/);
  const total = await etapes(page);
  assert.ok(total >= 4, 'étapes trouvées : ' + total);
  for (let n = 2; n <= total; n++) {
    await page.keyboard.press('Enter');
    await page.waitForFunction(({ n, total }) => document.getElementById('dit').textContent.startsWith('Étape ' + n + ' sur ' + total + '.'), { n, total });
    assert.equal(await page.locator('.dia:not([aria-hidden])').count(), 1, 'une seule étape doit être lue à la fois');
  }
  assert.match(await actif(page), /Voir mon prix/, 'à la dernière étape, « Suivant » disparaît : le clavier passe à « Voir mon prix »');
  await valider(page, 'e1');
  assert.match(await actif(page), /sa propre box/);
  assert.match(await dit(page), /Votre prix, pour l'instant : 29,90/);
  await tabJusqua(page, /^Non/); await valider(page, 'cxv');
  await tabJusqua(page, /^ville$/); await page.keyboard.type('lyon');
  await page.locator('#villes button').waitFor();
  assert.match(await dit(page), /1 ville proposée/);
  await tabJusqua(page, /Lyon/); await valider(page, 'cxb');
  assert.match(await actif(page), /ça marche/);
  await tabJusqua(page, /Voir mon prix/); await valider(page, 'e2');
  await tabJusqua(page, /Quelqu'un d'autre/); await valider(page, 'e3');
  await tabJusqua(page, /^Non/); await valider(page, 'e5');
  await tabJusqua(page, /moi-même/);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('[data-qui=proche]').getAttribute('aria-checked'), 'true', 'les flèches passent d\'un choix à l\'autre');
  await tabJusqua(page, /Continuer/); await valider(page, 'e4');
  assert.match(await actif(page), /Votre prix/);
  await tabJusqua(page, /Commander/);
  await page.context().close();
});

test('Ville choisie : un mot d\'attente pendant la vérification, et la phrase d\'avant revient si elle échoue', async () => {
  const page = await ouvrir({ couverture: { status: 500, body: '' }, attente: 800 });
  const avant = await page.locator('#ville-aide').textContent();
  await page.evaluate(() => { location.hash = '#prix'; }); await page.reload();
  await page.click('[data-box=non]'); await page.fill('#ville', 'lyon'); await page.click('#villes button');
  assert.match(await page.locator('#ville-aide').textContent(), /Un instant, nous regardons si le réseau passe bien à Lyon/);
  await page.locator('#ville-erreur:not([hidden])').waitFor();
  assert.equal(await page.locator('#ville-aide').textContent(), avant);
  await page.context().close();
});

test('Texte deux fois plus gros : rien ne dépasse à droite, et chaque étape commence par le haut', async () => {
  const page = await ouvrir({ gros: 200 });
  const large = async (ou) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'la page dépasse à droite : ' + ou);
  const total = await etapes(page);
  assert.ok(total >= 4, 'étapes trouvées : ' + total);
  for (let n = 2; n <= total; n++) {
    await page.click('#suivant');
    await page.waitForFunction((n) => document.getElementById('dit').textContent.startsWith('Étape ' + n), n);
    assert.equal(await page.evaluate(() => scrollY), 0, 'étape ' + n + ' : la page reste en bas');
    await large('étape ' + n);
  }
  await page.click('#fin-prix'); await large('e1');
  await page.click('.ecran.on [data-box=oui]'); await large('e2');
  await page.click('.ecran.on [data-paie=autre]'); await large('e3');
  await page.click('.ecran.on [data-apa=non]'); await page.click('[data-qui=proche]'); await large('e5');
  await page.click('#valider-qui'); await large('e4');
  const [prix, cadre] = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#e4 .js-prix')); return [r.getBoundingClientRect().right, document.querySelector('.votre-prix').getBoundingClientRect().right]; });
  assert.ok(prix <= cadre, 'le prix sort de son cadre');
  await page.context().close();
});
