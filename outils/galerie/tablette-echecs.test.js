// Tablette : tout toucher a un effet, échec compris (Tanguy, 04/12). Les échecs d'Android sont joués par la fausse app
// Android de la galerie : Android qui tarde à raccrocher, Android qui ne prend pas l'appel, la voix du guide.
// Lancer : node --test outils/galerie/tablette-echecs.test.js   (PAPOTE_TABLETTE=<branche ou commit> pour une autre source)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { chromium } = require('playwright');
const { servir, extraire } = require('./commun');
const T = require('./tablette');

const SOURCE = process.env.PAPOTE_TABLETTE || 'origin/claude/project-thread-cmnwxy';
let browser, srv;
test.before(async () => {
  browser = await chromium.launch();
  srv = await servir(extraire(SOURCE, 'android/app/src/main/assets').dir);
});
test.after(async () => { srv.close(); await browser.close(); });

const scene = (motif) => T.SCENES.find((s) => motif.test(s.titre));
async function ouvrir(motif) {
  const s = scene(motif);
  assert.ok(s, `scène de la galerie introuvable : ${motif}`);
  const { ctx, page, erreurs } = await T.ouvrir(browser, srv.url, s, T.TAILLES[0]);
  assert.deepStrictEqual(erreurs, [], 'la scène s\'ouvre sans erreur');
  return { ctx, page };
}

test('« Raccrocher » par téléphone, Android tarde à répondre : « Fin de l\'appel… » aussitôt, le bouton s\'efface puis revient', async () => {
  const { ctx, page } = await ouvrir(/^Par téléphone : en ligne avec Julie/);
  try {
    await page.waitForTimeout(1200); // la première seconde, « Raccrocher » est sourd exprès (double appui)
    const bouton = page.locator('.call-out .call-hangup');
    await bouton.click();
    await page.waitForTimeout(300);
    assert.match(await page.locator('.call-out').innerText(), /Fin de l’appel…/);
    assert.strictEqual(await bouton.evaluate((b) => getComputedStyle(b).visibility), 'hidden', 'pas de bouton pendant l\'attente');
    // Android ne dit toujours rien : le bouton revient, Mamie peut réessayer.
    await page.waitForTimeout(4200);
    assert.strictEqual(await bouton.evaluate((b) => getComputedStyle(b).visibility), 'visible');
  } finally { await ctx.close(); }
});

test('« Décrocher » par téléphone, Android ne prend pas l\'appel : le bouton ne reste pas grisé', async () => {
  const { ctx, page } = await ouvrir(/^Julie appelle la tablette par téléphone/);
  try {
    await page.evaluate(() => { window.PapoteAndroid.phoneAnswer = () => false; });
    const bouton = page.locator('button:visible', { hasText: /Décrocher|Répondre/ }).first();
    await bouton.click();
    assert.strictEqual(await bouton.isDisabled(), true, 'grisé tout de suite : l\'appui est pris');
    await page.waitForTimeout(1900);
    assert.strictEqual(await bouton.isDisabled(), false, 'revenu : on peut réessayer');
  } finally { await ctx.close(); }
});

test('« Réécouter » de l\'installation : le haut-parleur s\'éclaire le temps de la phrase', async () => {
  const { ctx, page } = await ouvrir(/^Bienvenue \(étape 1\)/);
  try {
    const hp = page.locator('.welcome-listen');
    await hp.click();
    assert.match(await hp.getAttribute('class'), /\bparle\b/);
    await page.waitForTimeout(2800);
    assert.doesNotMatch(await hp.getAttribute('class'), /\bparle\b/);
  } finally { await ctx.close(); }
});
