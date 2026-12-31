// La page Vidéos (passe du 31/12) : « Envoyer » visible sans défiler quand la vidéo est prête, téléphone debout ou couché ;
// pas d'« Annuler » muet pendant l'envoi ; une vidéo qui tarde à s'ouvrir ou à se charger le dit.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const SANS_IPHONE = { skip: banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux)') };

test('Vidéo prête : « Envoyer » à l\'écran, debout et couché ; vidéo lente à s\'ouvrir ou à se charger : dit', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 664, android: true });
  await g.familleInstallee(julie, { email: 'julie.videos@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('#view-videos .fab');

  // Le téléphone met du temps à ouvrir la vidéo : la fenêtre n'est pas vide.
  await p.evaluate(() => {
    const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
    window.remettreSrc = () => Object.defineProperty(HTMLMediaElement.prototype, 'src', d);
    Object.defineProperty(HTMLMediaElement.prototype, 'src', { ...d, set(v) { setTimeout(() => d.set.call(this, v), 3000); } });
  });
  await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 2, largeur: 360, hauteur: 640 }));
  await p.locator('#video-prep').waitFor({ state: 'visible', timeout: 2500 });
  assert.ok(await p.locator('#prep-image').isHidden(), 'pas encore d\'image');
  await p.evaluate(() => window.remettreSrc());

  await g.visible(julie, '#btn-send').waitFor();
  await p.waitForFunction(() => document.getElementById('video-preview').videoWidth > 0);
  const dansEcran = async (sel) => {
    const b = await p.locator(sel).boundingBox();
    const { height } = p.viewportSize();
    return !!b && b.y >= 0 && b.y + b.height <= height;
  };
  for (const taille of [{ width: 390, height: 664 }, { width: 740, height: 360 }]) {
    await p.setViewportSize(taille);
    await p.waitForTimeout(400);
    for (const sel of ['#post-title', '#post-close', '#btn-send', '#post-retirer']) assert.ok(await dansEcran(sel), `${sel} à l'écran (${taille.width} × ${taille.height})`);
  }
  await p.setViewportSize({ width: 390, height: 664 });

  // Pendant l'envoi : « Annuler » ne répondrait pas, il n'est plus là.
  await p.evaluate(() => {
    window.annulerVu = false;
    const suivre = () => {
      if (document.getElementById('form-post').classList.contains('busy') && getComputedStyle(document.getElementById('post-retirer')).visibility !== 'hidden') window.annulerVu = true;
      requestAnimationFrame(suivre);
    };
    suivre();
  });
  await p.click('#btn-send');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  assert.strictEqual(await p.evaluate(() => window.annulerVu), false);

  // En grand, la vidéo tarde : une roue ; elle s'en va quand la vidéo part.
  await p.locator('#videos li.shot').first().waitFor();
  await p.locator('.envol').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  let laisser;
  const attendre = new Promise((r) => { laisser = r; });
  await julie.context.route(/\.(webm|mp4)\?/, async (r) => { await attendre; await r.fallback(); });
  await p.locator('#videos .shot-frame').first().click();
  await p.locator('.viewer-image.attend').waitFor();
  laisser();
  await p.waitForFunction(() => document.getElementById('viewer-video').readyState >= 3);
  await p.locator('.viewer-image:not(.attend)').waitFor();
});
