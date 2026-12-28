// Petits défauts des photos (Tanguy, 22/12) : la photo en grand sans « petit chargement » (la vignette reste jusqu'à
// la grande, la voisine est préparée) ; appui long puis le doigt qui glisse : la page ne bouge plus, jamais la même
// photo deux fois ; « Nouveau code envoyé par SMS. » (et tout petit message) devant les fenêtres ; Réglages touché
// pendant que la liste défile encore : ouvert tout de suite, une seule fois.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
banc.brancher();

async function avecPhotos(nom, n) {
  const t = await banc.telephone(nom, { largeur: 411, hauteur: 823 });
  await g.familleInstallee(t, { email: `${nom.toLowerCase()}.defauts@exemple.fr`, prenom: nom });
  await g.ouvrirTuile(t, 'photos');
  for (let i = 0; i < n; i++) {
    await t.page.click('.fab[data-add="photo"]');
    await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
    await t.page.setInputFiles('#in-photo-gallery', await g.photo({ largeur: 3200, hauteur: 2400, texte: `Photo ${i + 1}`, nom: `p${i}.jpg` }));
    await g.visible(t, '#btn-send').waitFor();
    await t.page.click('#btn-send');
    await t.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 30_000 });
  }
  await t.page.waitForFunction((k) => document.querySelectorAll('#photos li.shot').length >= k, n, { timeout: 60_000 });
  await t.page.evaluate(() => scrollTo(0, 0));
  await t.page.waitForTimeout(3000); // le petit message « Photo envoyée » est reparti
  return t;
}

test('Petit message toujours devant les fenêtres, la photo en grand et le voile de l\'appui long', async () => {
  const julie = await banc.telephone('Julie', { largeur: 411, hauteur: 823 });
  await g.familleInstallee(julie, { email: 'julie.toast@exemple.fr', prenom: 'Julie' });
  const z = await julie.page.evaluate(() => {
    const de = (sel, cls) => {
      const el = document.createElement('div');
      el.className = cls;
      if (sel) el.id = sel;
      el.hidden = false;
      document.body.append(el);
      const v = Number(getComputedStyle(el).zIndex);
      el.remove();
      return v;
    };
    return { toast: Number(getComputedStyle(document.getElementById('toast')).zIndex), fenetre: de('', 'dialog-back'), feuille: de('', 'sheet'), voile: de('', 'reac-voile'), appel: de('', 'call'), photo: Number(getComputedStyle(document.getElementById('viewer')).zIndex) };
  });
  for (const [quoi, v] of Object.entries(z)) if (quoi !== 'toast') assert.ok(z.toast > v, `le petit message passe devant : ${quoi} (${v}) / toast (${z.toast})`);
});

test('Photo en grand : la vignette tout de suite, la grande ensuite sans trou ; la voisine arrive déjà nette', async () => {
  const julie = await avecPhotos('Lea', 3);
  // Comme en 4G : chaque photo de Storage met 0,9 s.
  await julie.page.route(/firebasestorage\.googleapis\.com/, async (r) => { await new Promise((ok) => setTimeout(ok, 900)); await r.fallback(); });
  await julie.page.evaluate(() => {
    window.__vue = [];
    const img = document.getElementById('viewer-img');
    const t0 = performance.now();
    document.addEventListener('click', () => { window.__clic = performance.now() - t0; }, { capture: true, once: true });
    const noter = () => { window.__vue.push({ t: performance.now() - t0, grand: !document.getElementById('viewer').hidden, vide: img.hidden || !img.currentSrc || !img.complete || !img.naturalWidth, w: img.naturalWidth }); if (performance.now() - t0 < 2500) requestAnimationFrame(noter); };
    requestAnimationFrame(noter);
  });
  await julie.page.locator('#photos li.shot .shot-frame').nth(1).click();
  await julie.page.waitForTimeout(2700);
  const { vue, clic } = await julie.page.evaluate(() => ({ vue: window.__vue, clic: window.__clic }));
  // Le toucher simple attend 250 ms (reactions.js, DELAI_DOUBLE_MS : un second toucher serait un « J'adore », Tanguy 27/12),
  // puis la photo s'ouvre : l'image se compte depuis l'ouverture, et l'ouverture depuis le toucher.
  const page = vue.findIndex((e) => e.grand);
  assert.ok(page >= 0 && vue[page].t - clic < 250 + 300, `la photo s'ouvre juste après le délai du double toucher : clic ${clic}, ${JSON.stringify(vue[page])}`);
  const ouvert = vue.findIndex((e, i) => i >= page && !e.vide);
  assert.ok(ouvert >= 0 && vue[ouvert].t - vue[page].t < 300, `une image dès l'ouverture : ${JSON.stringify(vue.slice(page, page + 8))}`);
  assert.ok(!vue.slice(ouvert).some((e) => e.vide), 'jamais de trou entre la vignette et la grande');
  assert.ok(vue.at(-1).w >= 2048, `la grande finit par venir : ${vue.at(-1).w}`);
  // La suivante (glissement ou flèche) : préparée pendant qu'on regardait, déjà grande à l'arrivée.
  await julie.page.waitForTimeout(1200);
  await julie.page.keyboard.press('ArrowRight');
  await julie.page.waitForTimeout(450);
  const w = await julie.page.evaluate(() => document.getElementById('viewer-img').naturalWidth);
  assert.ok(w >= 2048, `la voisine arrive déjà grande : ${w}`);
  await julie.page.unroute(/firebasestorage\.googleapis\.com/);
});

test('Appui long puis le doigt qui glisse : la page ne bouge plus, la copie reste sur la carte', { skip: banc.nonCouvert('webkit', 'appui long puis doigt qui glisse : le WebKit de Playwright n\'a pas de vrai doigt (pas de CDP), aucun défilement de la page à empêcher ; à refaire sur un vrai iPhone') }, async () => {
  const julie = await avecPhotos('Anne', 3);
  const cdp = await julie.context.newCDPSession(julie.page);
  const toucher = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const cadre = await julie.page.locator('#photos li.shot .shot-frame').nth(1).boundingBox();
  const x = cadre.x + cadre.width / 2;
  const y = cadre.y + cadre.height / 2;
  await toucher('touchStart', x, y);
  await julie.page.waitForTimeout(700);
  for (let i = 1; i <= 12; i++) await toucher('touchMove', x, y - i * 10);
  await julie.page.waitForTimeout(250);
  const etat = await julie.page.evaluate(() => ({
    voile: !!document.querySelector('.reac-voile'),
    defile: document.scrollingElement.scrollTop,
    copie: Math.round(document.querySelector('.reac-copie').getBoundingClientRect().top),
    carte: Math.round(document.querySelectorAll('#photos li.shot')[1].getBoundingClientRect().top),
  }));
  assert.ok(etat.voile, 'la barre des réactions est ouverte');
  assert.strictEqual(etat.defile, 0, 'la page n\'a pas défilé sous le voile');
  assert.ok(Math.abs(etat.copie - etat.carte) <= 1, `la copie couvre la carte : ${JSON.stringify(etat)}`);
  await toucher('touchEnd');
  await julie.page.waitForTimeout(300);
  assert.ok(await julie.page.locator('.reac-voile').isVisible(), 'le doigt levé laisse la barre ouverte');
  assert.ok(await julie.page.locator('#viewer').isHidden(), 'la photo ne s\'ouvre pas en grand');
  await julie.page.keyboard.press('Escape');
  await julie.page.waitForTimeout(400);
  assert.strictEqual(await julie.page.evaluate(() => document.documentElement.classList.contains('page-figee')), false, 'la page défile de nouveau');
  // Le doigt qui glisse AVANT la demi-seconde : la page défile, aucun appui long.
  await toucher('touchStart', x, y);
  for (let i = 1; i <= 10; i++) { await toucher('touchMove', x, y - i * 12); await julie.page.waitForTimeout(20); }
  await julie.page.waitForTimeout(700);
  await toucher('touchEnd');
  await julie.page.waitForTimeout(300);
  assert.strictEqual(await julie.page.locator('.reac-voile').count(), 0, 'pas de barre des réactions');
  await cdp.detach().catch(() => {});
});

test('Réglages touché pendant que la liste des photos défile encore : ouvert au premier toucher, une fois', { skip: banc.nonCouvert('webkit', 'toucher qui arrête une liste lancée : le WebKit de Playwright n\'a pas de vrai doigt (pas de CDP), la liste ne se lance pas ; à refaire sur un vrai iPhone') }, async () => {
  const julie = await avecPhotos('Paul', 4);
  const cdp = await julie.context.newCDPSession(julie.page);
  const toucher = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await toucher('touchStart', 200, 650);
  for (let k = 1; k <= 6; k++) await toucher('touchMove', 200, 650 - k * 70);
  await toucher('touchEnd');
  await julie.page.waitForTimeout(120);
  const r = await julie.page.locator('#nav-reglages').boundingBox();
  await julie.page.evaluate(() => {
    window.__ouvertures = 0;
    const o = new MutationObserver(() => { const v = document.getElementById('view-settings'); if (v && !v.hidden && !window.__vu) { window.__vu = performance.now(); window.__ouvertures++; } });
    o.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  });
  const avant = await julie.page.evaluate(() => history.length);
  await toucher('touchStart', r.x + r.width / 2, r.y + r.height / 2);
  await julie.page.waitForTimeout(60);
  await toucher('touchEnd');
  const leve = await julie.page.evaluate(() => performance.now());
  await julie.page.locator('#view-settings').waitFor({ state: 'visible', timeout: 3000 });
  await julie.page.waitForTimeout(800);
  const d = await julie.page.evaluate(() => ({ vu: window.__vu, ouvertures: window.__ouvertures, historique: history.length }));
  assert.strictEqual(d.ouvertures, 1, 'Réglages ouvert une seule fois');
  assert.ok(d.historique - avant <= 1, 'une seule entrée d\'historique');
  assert.ok(d.vu - leve < 100, `ouvert au doigt levé, sans attendre (${Math.round(d.vu - leve)} ms)`);
  await cdp.detach().catch(() => {});
});
