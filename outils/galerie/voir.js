// Outil de mise au point : ouvre une scène, fait des clics, exécute un bout de code, capture.
//   node voir.js <admin|famille> <src> "<titre de scène>" <pc|tel> <sortie.png> [--clic=sel]... [--js=code]
'use strict';
const path = require('path');
(async () => {
  const [partie, src, titre, court, sortie, ...reste] = process.argv.slice(2);
  const { chromium } = require('playwright');
  const { servir, fausseVideo } = require('./commun');
  const mod = require(`./${partie}`);
  const { url: base, close } = await servir(path.join(src, 'web'));
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--lang=fr-FR'] });
  let scene = mod.SCENES.find((s) => s.titre === titre) || mod.SCENES.find((s) => s.titre.includes(titre));
  if (!scene) { console.log('scène introuvable'); process.exit(1); }
  if (reste.includes('--sans-faire')) scene = { ...scene, faire: undefined };
  const taille = partie === 'admin' ? mod.TAILLES[court] : (court === 'tel' ? mod.TAILLES[0] : { nom: court, width: Number(court), height: 780, mobile: true });
  const o = partie === 'famille' ? await mod.ouvrir(browser, base, scene, taille, await fausseVideo(browser)) : await mod.ouvrir(browser, base, scene, taille);
  for (const a of reste) {
    if (a.startsWith('--clic=')) { await o.page.locator(a.slice(7)).first().click({ timeout: 4000 }).catch((e) => console.log('clic raté', a, e.message.split('\n')[0])); await o.page.waitForTimeout(500); }
    if (a.startsWith('--js=')) console.log(JSON.stringify(await o.page.evaluate(a.slice(5)), null, 1));
    if (a.startsWith('--attendre=')) await o.page.waitForTimeout(Number(a.slice(11)));
  }
  const clip = reste.find((a) => a.startsWith('--cadre='));
  if (clip) { const l = o.page.locator(clip.slice(8)).first(); await l.scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => console.log('cadre introuvable', clip)); await o.page.waitForTimeout(300); const b = await l.boundingBox(); if (b) await o.page.screenshot({ path: sortie, clip: { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: b.width + 24, height: b.height + 24 } }); } else await o.page.screenshot({ path: sortie, fullPage: reste.includes('--plein') });
  if (o.erreurs.length) console.log('ERREURS', o.erreurs);
  await browser.close(); close();
})();
