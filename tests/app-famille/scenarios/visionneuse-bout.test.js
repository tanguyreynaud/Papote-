// Visionneuse (Tanguy, 16/12) : pas de fil clair entre deux photos pendant le glissement ; glisser après la dernière
// ferme la visionneuse et ramène au fil ; aucune icône « projeter » sur la vidéo.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
banc.brancher();
const DOSSIER = process.env.VIS_DOSSIER || require('node:os').tmpdir();

test('Visionneuse : glisser entre deux photos, puis après la dernière', async () => {
  const julie = await banc.telephone('Julie', { largeur: 411, hauteur: 823 });
  await g.familleInstallee(julie, { email: 'julie.vis@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'photos');
  for (const [texte, fond] of [['Une', 'p1'], ['Deux', 'p2']]) {
    await julie.page.click('.fab[data-add="photo"]');
    await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
    await julie.page.setInputFiles('#in-photo-gallery', await g.photo({ texte, nom: `${fond}.jpg` }));
    await g.visible(julie, '#btn-send').waitFor();
    await julie.page.click('#btn-send');
    await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 30_000 });
  }
  await julie.page.waitForFunction(() => document.querySelectorAll('#photos li.shot').length >= 2, null, { timeout: 30_000 });
  await julie.page.locator('#photos li.shot .shot-frame').first().click();
  await julie.page.locator('#viewer').waitFor({ state: 'visible' });
  await julie.page.waitForTimeout(600);
  // Chromium : vrais touchers (CDP). WebKit n'a pas de CDP : le même glissement au pointeur (la visionneuse écoute les
  // événements pointer, toucher ou souris pareil).
  const cdp = banc.WEBKIT ? null : await julie.context.newCDPSession(julie.page);
  const toucher = async (type, x, y) => {
    if (cdp) return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    if (type === 'touchStart') { await julie.page.mouse.move(x, y); return julie.page.mouse.down(); }
    if (type === 'touchMove') return julie.page.mouse.move(x, y);
    return julie.page.mouse.up();
  };
  // 1. Vers la suivante, arrêté au milieu : la jonction des deux pages.
  await toucher('touchStart', 300, 400);
  await toucher('touchMove', 290, 400);
  await toucher('touchMove', 270, 400);
  // Dès son arrivée, la page d'à côté est opaque (avant : le fondu d'ouverture se rejouait sur la copie, 18/12).
  const opacite = await julie.page.evaluate(() => {
    const f = document.querySelector('.viewer-fantome');
    return f ? getComputedStyle(f).opacity : null;
  });
  await toucher('touchMove', 250, 400);
  await julie.page.screenshot({ path: `${DOSSIER}/0-arrivee-de-la-voisine.png` });
  console.log('opacite', opacite);
  assert.strictEqual(opacite, '1', 'la page d\'à côté arrive opaque, sans fondu');
  for (let x = 240; x >= 100; x -= 10) await toucher('touchMove', x, 400);
  await julie.page.waitForTimeout(150);
  await julie.page.screenshot({ path: `${DOSSIER}/1-entre-deux-photos.png` });
  const jonction = await julie.page.evaluate(() => {
    const a = document.getElementById('viewer').getBoundingClientRect();
    const b = document.querySelector('.viewer-fantome')?.getBoundingClientRect();
    return b ? { finA: a.right, debutB: b.left } : null;
  });
  assert.ok(jonction && jonction.debutB < jonction.finA, `les deux pages se chevauchent : ${JSON.stringify(jonction)}`);
  for (let x = 90; x >= 30; x -= 15) await toucher('touchMove', x, 400);
  await toucher('touchEnd');
  await julie.page.waitForTimeout(700);
  const rangDe = async () => /(\d+) \/ (\d+)/.exec(await julie.page.locator('#viewer').innerText());
  for (let i = 0; i < 5; i++) {
    const m = await rangDe();
    if (m[1] === m[2]) break;
    await toucher('touchStart', 300, 400);
    for (let x = 280; x >= 40; x -= 20) await toucher('touchMove', x, 400);
    await toucher('touchEnd');
    await julie.page.waitForTimeout(700);
  }
  console.log('rang', (await rangDe())[0]);
  // 2. Après la dernière : on glisse encore.
  await toucher('touchStart', 300, 400);
  for (let x = 290; x >= 120; x -= 10) await toucher('touchMove', x, 400);
  await julie.page.waitForTimeout(150);
  await julie.page.screenshot({ path: `${DOSSIER}/2-apres-la-derniere-doigt-pose.png` });
  for (let x = 110; x >= 30; x -= 20) await toucher('touchMove', x, 400);
  await toucher('touchEnd');
  await julie.page.waitForTimeout(900);
  await julie.page.screenshot({ path: `${DOSSIER}/3-apres-la-derniere-lache.png` });
  assert.strictEqual(await julie.page.locator('#viewer').isVisible(), false, 'glisser après la dernière ferme la visionneuse');
  const vid = await julie.page.evaluate(() => [...document.querySelectorAll('video')].map((v) => `${v.id}:${v.disableRemotePlayback}`).join(' '));
  assert.ok(!vid.includes(':false'), `aucune vidéo projetable : ${vid}`);
  if (cdp) await cdp.detach().catch(() => {});
});
