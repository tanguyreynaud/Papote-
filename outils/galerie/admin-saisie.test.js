// Rien de brusque dans l'admin (relecture du 03/12) : taper dans une recherche qui filtre en direct ne fait jamais
// clignoter le tableau (son opacité ne passe jamais sous 0,4), alors qu'un filtre touché le fait bien arriver en
// fondu doux. Mesure image par image sur la vraie page admin (web/ de la branche, copié à côté de l'outil en CI).
// Lancer : node --test admin-saisie.test.js   (WEB_REF=<branche> pour prendre web/ d'une branche en local)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { chromium } = require('playwright');
const { servir, extraire, RACINE } = require('./commun');
const admin = require('./admin');

let browser, srv;
test.before(async () => {
  browser = await chromium.launch();
  srv = await servir(process.env.WEB_REF ? extraire(process.env.WEB_REF, 'web').dir : path.join(RACINE, 'web'));
});
test.after(async () => { srv.close(); await browser.close(); });

async function ouvrir() {
  const scene = admin.SCENES.find((s) => s.titre === 'Clients : liste');
  const r = await admin.ouvrir(browser, srv.url, scene, admin.TAILLES.pc);
  await r.page.emulateMedia({ reducedMotion: 'no-preference' });
  await r.page.waitForTimeout(800);
  // Plus basse opacité du tableau visible, et nombre d'animations vues dessus, depuis la remise à zéro.
  await r.page.evaluate(() => {
    const w = window;
    w.__mesure = { min: 1, animes: 0 };
    const tb = () => [...document.querySelectorAll('table')].find((t) => t.offsetParent)?.tBodies[0];
    const tour = () => {
      const t = tb();
      if (t) {
        w.__mesure.min = Math.min(w.__mesure.min, +getComputedStyle(t).opacity);
        if (t.getAnimations().some((a) => a.playState === 'running')) w.__mesure.animes++;
      }
      requestAnimationFrame(tour);
    };
    requestAnimationFrame(tour);
  });
  return r;
}
const lignes = (page) => page.evaluate(() => [...document.querySelectorAll('table')].find((t) => t.offsetParent)?.tBodies[0].rows.length);

test('taper « martin » lettre par lettre dans la recherche des clients : le tableau filtre sans clignoter', async () => {
  const { ctx, page } = await ouvrir();
  try {
    const avant = await lignes(page);
    await page.click('#cherche-clients');
    await page.evaluate(() => { window.__mesure = { min: 1, animes: 0 }; });
    for (const c of 'martin') { await page.keyboard.type(c); await page.waitForTimeout(450); }
    const apres = await lignes(page);
    const m = await page.evaluate(() => window.__mesure);
    assert.ok(apres < avant, `la recherche doit filtrer (${avant} → ${apres} lignes)`);
    assert.ok(m.min >= 0.39, `le tableau est retombé à une opacité de ${m.min.toFixed(2)} pendant la saisie`);
  } finally { await ctx.close(); }
});

test('toucher un filtre (« Abonnés ») : le tableau arrive en fondu doux, sans repartir du vide', async () => {
  const { ctx, page } = await ouvrir();
  try {
    await page.evaluate(() => { window.__mesure = { min: 1, animes: 0 }; });
    await page.locator('button', { hasText: /^Abonnés/ }).first().click();
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => window.__mesure);
    assert.ok(m.animes > 0, 'aucun fondu vu sur le tableau après le filtre');
    assert.ok(m.min >= 0.39, `le tableau est retombé à une opacité de ${m.min.toFixed(2)}`);
  } finally { await ctx.close(); }
});
