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

test('Fenêtres du bas : un glissement vers le bas les ferme en douceur, un petit glissement les laisse, rien de commencé n\'est jeté', sansWebkit, async () => {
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

  // Une photo choisie : le glissement ferme la fenêtre, comme le Retour, et la photo est gardée (Tanguy, 22/12).
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Gardée' }));
  await p.locator('#previews img').first().waitFor();
  await p.fill('#post-text', 'Pour plus tard');
  await p.waitForTimeout(500);
  h = await poignee(julie, 'sheet-post');
  await glisser(julie, h.x, h.y, h.y + 260);
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.toast(julie, 'Gardé pour plus tard');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('#previews img').count(), 1, 'la photo est revenue');
  assert.strictEqual(await p.inputValue('#post-text'), 'Pour plus tard', 'la légende aussi');
  // Un toucher à côté ferme aussi, sans rien jeter.
  await p.waitForTimeout(400);
  await p.touchscreen.tap(h.x, Math.max(5, h.haut - 60)); // à côté, sur le fond gris
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('#previews img').count(), 1, 'toujours là');
  // « Annuler » et la croix (Tanguy, 29/12) : la même question ; « Continuer » et le Retour du téléphone n'oublient rien.
  for (const bouton of ['#post-retirer', '#post-close']) {
    await p.click(bouton);
    await p.getByText('Ne pas envoyer cette photo ?').waitFor();
    await g.repondre(julie, 'Continuer');
    await p.getByText('Ne pas envoyer cette photo ?').waitFor({ state: 'detached' });
    assert.ok(await p.locator('#sheet-post').isVisible(), `${bouton}, « Continuer » : la fenêtre reste`);
  }
  await p.click('#post-close');
  await p.getByText('Ne pas envoyer cette photo ?').waitFor();
  await p.goBack();
  await p.getByText('Ne pas envoyer cette photo ?').waitFor({ state: 'detached' });
  assert.ok(await p.locator('#sheet-post').isVisible(), 'Retour du téléphone : la question se ferme, pas la fenêtre');
  assert.strictEqual(await p.locator('#previews img').count(), 1, 'la photo est toujours là');
  assert.strictEqual(await p.inputValue('#post-text'), 'Pour plus tard', 'la légende aussi');
  // « Ne pas envoyer » : la fenêtre se ferme ; rouverte, elle est neuve.
  await p.click('#post-close');
  await g.repondre(julie, 'Ne pas envoyer');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.click('.fab[data-add="photo"]');
  await p.locator('#pickers').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('#previews img').count(), 0, 'plus de photo');
  assert.strictEqual(await p.inputValue('#post-text'), '', 'plus de légende');
  assert.ok(await p.locator('#post-retirer').isHidden(), '« Annuler » caché quand il n\'y a rien');
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });

  // Vide : un toucher à côté la ferme, comme avant.
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.waitForTimeout(400);
  await p.touchscreen.tap(h.x, Math.max(5, h.haut - 60));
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

test('Wi-Fi de la tablette : la feuille se ferme aussi en la glissant vers le bas (Tanguy, 14/12)', sansWebkit, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { s } = banc;
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'settings');
  await p.click('#wifi-modify');
  const scan = await g.attendreBase(async () => (await g.liste(`families/${fid}/commands`)).find((c) => c.type === 'wifiScan'), 'recherche');
  await s.db.doc(`families/${fid}/commands/${scan.id}`).update({ state: 'done', doneAt: s.Timestamp.now(), reseaux: [{ ssid: 'Livebox-Emma', security: 'wpa2', signal: 4 }] });
  await p.locator('#wifi-list .wifi-item').first().waitFor();
  await p.waitForTimeout(400);
  const h = await poignee(julie, 'sheet-wifi');
  await glisser(julie, h.x, h.y, h.y + 260);
  await p.locator('#sheet-wifi').waitFor({ state: 'hidden' });
});

test('Vidéo qui se prépare : un toucher à côté ferme sans l\'annuler ; partie sur l\'accueil du téléphone, elle attend puis reprend', async () => {
  // Un téléphone Android (Chromium même sous WebKit) : le WebKit de Playwright (Linux) n'a pas MediaRecorder, la
  // vidéo n'y serait jamais préparée (lot z, 13/12). Le cas vu par Tanguy est sur Android.
  const julie = await banc.telephone('Julie', { android: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  await p.locator('#video-hint').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 6, page: julie.page }));
  await p.locator('#video-prep').waitFor({ state: 'visible', timeout: 20_000 });

  // Un toucher sur le fond gris ferme la fenêtre ; la préparation continue derrière et reprend sa place à la réouverture.
  // La fenêtre monte en glissant quand la préparation puis sa première image la font grandir (famille.js, ResizeObserver) :
  // mesurée en route, elle est encore basse et le toucher « à côté » tombait dedans (machine chargée, 16 ratés en CI du
  // 14 au 24/12). On attend donc l'image, puis que la fenêtre ait fini de monter.
  await p.waitForFunction(() => { const i = document.getElementById('prep-image'); return !i.hidden && i.complete && i.naturalWidth > 0; });
  const b = await g.immobile(julie, '#sheet-post .sheet-body');
  await p.touchscreen.tap(b.x + b.width / 2, Math.max(5, b.y - 60));
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.toast(julie, 'Gardé pour plus tard');
  await p.waitForTimeout(800);
  await p.click('.fab[data-add="video"]');
  await p.locator('#video-prep').waitFor({ state: 'visible' });
  assert.ok(await p.locator('#pickers').isHidden(), 'pas de choix pendant la préparation reprise');
  assert.notStrictEqual(await p.locator('#prep-pct').innerText(), '0 %', 'la préparation a avancé fenêtre fermée');

  // L'accueil du téléphone : la page est cachée, la préparation se met en pause.
  const visibilite = (cachee) => p.evaluate((c) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => c });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (c ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, cachee);
  await visibilite(true);
  await p.waitForTimeout(300);
  const avant = await p.locator('#prep-pct').innerText();
  await p.waitForTimeout(2500);
  assert.strictEqual(await p.locator('#prep-pct').innerText(), avant, 'en pause pendant qu\'on est ailleurs');

  // Retour dans Papote : elle reprend et finit ; la vidéo garde toute sa durée.
  await visibilite(false);
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  await p.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  const [v] = await g.attendreBase(async () => { const l = await g.liste(`families/${fid}/posts`); const vs = l.filter((x) => x.type === 'video'); return vs.length ? vs : null; }, 'vidéo envoyée');
  assert.ok(v.duration >= 5 && v.duration <= 7, `durée ${v.duration}`);
});
