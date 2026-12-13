// Fermer une fenêtre du bas (« Envoyer une photo », « Ajouter aux rappels ») en la glissant vers le bas
// (Tanguy, 13/12) : la fenêtre suit le doigt, se ferme lâchée assez bas, remonte à sa place sinon, et un geste
// vers le haut ne la ferme jamais. Le vrai toucher de l'écran (CDP) : joué sous Chromium seulement, le WebKit de
// Playwright ne sait pas fabriquer de vrais touchers qui glissent.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const sansWebkit = { skip: banc.WEBKIT ? 'glissement du doigt (CDP) : joué sous Chromium' : false };

/** Un doigt posé en (x, y0) qui glisse jusqu'à y1 en quelques pas, puis se lève. */
async function glisser(t, x, y0, y1, { pas = 8, ms = 25 } = {}) {
  const cdp = await t.context.newCDPSession(t.page);
  const envoi = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x, y }] });
  await envoi('touchStart', y0);
  for (let i = 1; i <= pas; i++) { await t.page.waitForTimeout(ms); await envoi('touchMove', y0 + ((y1 - y0) * i) / pas); }
  const decalage = await t.page.evaluate(() => {
    const b = document.querySelector('.sheet:not([hidden]) .sheet-body');
    return b ? Math.round(b.getBoundingClientRect().top) : null;
  });
  await t.page.waitForTimeout(ms);
  await envoi('touchEnd');
  await cdp.detach().catch(() => {});
  return decalage; // le haut de la fenêtre juste avant de lever le doigt
}

async function poignee(t, id) {
  const b = await t.page.locator(`#${id} .sheet-body`).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + 8, haut: Math.round(b.y) };
}

test('Fenêtres du bas : un glissement vers le bas les ferme en douceur, un petit glissement les laisse', sansWebkit, async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;

  // « Envoyer une photo » : un petit glissement, elle suit le doigt puis remonte à sa place.
  await g.ouvrirTuile(julie, 'photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.waitForTimeout(400);
  let h = await poignee(julie, 'sheet-post');
  const pendant = await glisser(julie, h.x, h.y, h.y + 60, { ms: 60 });
  assert.ok(pendant > h.haut + 35, `la fenêtre suit le doigt (haut ${h.haut} → ${pendant})`);
  await p.waitForTimeout(500);
  assert.strictEqual(await p.locator('#sheet-post').isVisible(), true, 'petit glissement : elle reste');
  assert.ok(Math.abs((await poignee(julie, 'sheet-post')).haut - h.haut) <= 1, 'revenue à sa place');

  // Vers le haut : rien.
  await glisser(julie, h.x, h.y + 60, h.y - 100);
  await p.waitForTimeout(400);
  assert.strictEqual(await p.locator('#sheet-post').isVisible(), true, 'vers le haut : elle reste');

  // Un vrai glissement vers le bas : fermée, comme avec la croix (le Retour du téléphone n'a plus rien à fermer).
  h = await poignee(julie, 'sheet-post');
  await glisser(julie, h.x, h.y, h.y + 260);
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.attendreVue(julie, 'view-photos');

  // Rouverte aussitôt : à sa place, pas restée en bas.
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.waitForTimeout(400);
  assert.ok(Math.abs((await poignee(julie, 'sheet-post')).haut - h.haut) <= 1, 'rouverte à sa place');
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });

  // « Ajouter aux rappels » : pareil.
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'agenda');
  await p.click('#add-reminder');
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await p.waitForTimeout(400);
  h = await poignee(julie, 'sheet-reminder');
  await glisser(julie, h.x, h.y, h.y + 260);
  await p.locator('#sheet-reminder').waitFor({ state: 'hidden' });
});
