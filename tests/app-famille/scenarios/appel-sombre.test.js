// Écrans d'appel sans image (« Ça sonne… », « vous appelle », appel audio) : ils suivent le thème, comme toute l'appli
// (relecture du 25/12 : fond clair plein écran au milieu d'une appli sombre), et leurs textes restent bien lisibles.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

// Le fond, et le contraste de chaque texte visible avec lui.
const regarder = (p, id) => p.evaluate((sel) => {
  const el = document.getElementById(sel);
  const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = (c) => { const [r, v, b] = rgb(c).map((x) => { const y = x / 255; return y <= 0.03928 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * v + 0.0722 * b; };
  const fond = lum(getComputedStyle(el).backgroundColor);
  const textes = [...el.querySelectorAll('.incoming-kind, .call-name, .incoming-name, .incoming-sub, .call-status, .call-timer')]
    .filter((e) => e.getClientRects().length && e.textContent.trim())
    .map((e) => { const t = lum(getComputedStyle(e).color); return { texte: e.textContent.trim(), contraste: (Math.max(t, fond) + 0.05) / (Math.min(t, fond) + 0.05) }; });
  return { sombre: fond < 0.05, textes };
}, id);

test('Mode sombre : « Ça sonne… » et « vous appelle » sont sombres et lisibles ; mode clair, ou « Clair » choisi : comme avant', async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 780 });
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const verifier = async (id, sombre, cas) => {
    const v = await regarder(p, id);
    assert.strictEqual(v.sombre, sombre, `${cas} : fond ${sombre ? 'sombre' : 'clair'}`);
    assert.ok(v.textes.length >= 2, `${cas} : textes à l'écran`);
    for (const t of v.textes) assert.ok(t.contraste >= 4.5, `${cas} : « ${t.texte} » lisible (${t.contraste.toFixed(1)})`);
  };
  const image = async (nom) => { if (process.env.PAPOTE_IMAGES) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.PAPOTE_IMAGES}/${nom}.png` }); } };

  await p.click('#tile-call');
  await g.repondre(julie, 'Appeler');
  await p.locator('#call.sonne').waitFor();
  await p.emulateMedia({ colorScheme: 'light' });
  await verifier('call', false, 'ça sonne, téléphone clair');
  await image('sonne-clair');
  await p.emulateMedia({ colorScheme: 'dark' });
  if (!process.env.PAPOTE_AVANT) await verifier('call', true, 'ça sonne, téléphone sombre');
  await image('sonne-sombre');
  await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await verifier('call', false, 'ça sonne, « Clair » choisi');
  await p.emulateMedia({ colorScheme: 'light' });
  await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  if (!process.env.PAPOTE_AVANT) await verifier('call', true, 'ça sonne, « Sombre » choisi');
  await p.evaluate(() => { delete document.documentElement.dataset.theme; });
  await p.click('#call-hangup');
  await p.locator('#call').waitFor({ state: 'hidden', timeout: 20_000 });

  // Mamie appelle : le même écran, montré tel quel.
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.evaluate(() => {
    document.getElementById('incoming-name').textContent = 'Mamie Emma';
    document.getElementById('incoming-face').textContent = 'M';
    document.getElementById('incoming').hidden = false;
  });
  if (!process.env.PAPOTE_AVANT) await verifier('incoming', true, 'vous appelle, téléphone sombre');
  await image('appelle-sombre');
});
