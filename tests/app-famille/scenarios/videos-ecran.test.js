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

// 2e passe du 31/12 : supprimée depuis « en grand », la vidéo restait ouverte et continuait de jouer, avec « Cette vidéo a
// été retirée. » (la page fermait la fenêtre à la place de la vidéo). Et la vidéo se tait quand Mamie appelle.
test('En grand : supprimer ferme la vidéo ; retirée par un autre pendant la question ; un appel la fait taire', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 360, hauteur: 640, android: true });
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie.videos2@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  const fichier = await g.video({ secondes: 6 });
  await p.click('#view-videos .fab');
  await p.setInputFiles('#in-video-gallery', fichier);
  await g.visible(julie, '#btn-send').waitFor({ timeout: 20_000 });
  await p.click('#btn-send');
  await p.locator('#videos li.shot').first().waitFor();
  await p.locator('.envol').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
  // Deux de plus, d'hier, pas vues : la date reste entière à côté de « Envoyé, pas vu ».
  const vraie = await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((x) => x.type === 'video' && x.videoUrl), 'vidéo dans la base');
  const { id, ...copie } = vraie;
  const hier = new Date(); hier.setDate(hier.getDate() - 1); hier.setHours(18, 45, 0, 0);
  const autres = [];
  for (let i = 0; i < 2; i++) {
    autres.push(await banc.s.db.collection(`families/${fid}/posts`).add({ ...copie, storagePath: `x/${i}`, videoUrl: `data:video/webm;base64,${fichier.buffer.toString('base64')}`, createdAt: banc.s.Timestamp.fromMillis(hier.getTime() - i * 60_000) }));
  }
  await p.locator('#videos li.shot').nth(2).waitFor();
  assert.ok(await p.locator('#videos .shot-quand').nth(1).evaluate((e) => e.scrollWidth <= e.clientWidth), 'date entière');

  const joue = () => p.evaluate(() => !document.getElementById('viewer-video').paused);
  const ouvrirGrand = async () => {
    await p.locator('#videos .shot-frame').first().click();
    await p.waitForFunction(() => document.getElementById('viewer-video').currentTime > 0.2);
  };
  const surLaListe = async (n) => {
    await p.locator('#viewer').waitFor({ state: 'hidden', timeout: 6000 });
    await p.waitForTimeout(700);
    assert.ok(await p.locator('#view-videos').isVisible(), 'toujours sur la page Vidéos');
    assert.strictEqual(await p.locator('#videos li.shot').count(), n);
  };

  // Un appel arrive pendant qu'on regarde : la vidéo se met en pause.
  await ouvrirGrand();
  const tablette = await require('../tablette').ouvrir(fid, tab);
  const cid = await require('../tablette').appeler(tablette);
  await p.locator('#incoming').waitFor({ state: 'visible', timeout: 20_000 });
  await p.waitForTimeout(300);
  assert.strictEqual(await joue(), false, 'la vidéo se tait pendant la sonnerie');
  await require('../tablette').raccrocher(tablette, cid);
  await p.locator('#incoming').waitFor({ state: 'hidden', timeout: 20_000 });

  // Supprimer : la question met la vidéo en pause ; « Annuler » la relance ; « Supprimer » la ferme, sans autre mot.
  await p.click('#viewer-play');
  await p.waitForFunction(() => !document.getElementById('viewer-video').paused);
  await p.click('#viewer-delete');
  await p.waitForTimeout(600);
  assert.strictEqual(await joue(), false, 'pas de son derrière la question');
  await g.repondre(julie, 'Annuler');
  await p.waitForFunction(() => !document.getElementById('viewer-video').paused || document.getElementById('viewer-video').ended);
  await p.evaluate(() => {
    window.motRetiree = false;
    const t = document.getElementById('toast');
    new MutationObserver(() => { if (/a été retirée/.test(t.textContent)) window.motRetiree = true; }).observe(t, { childList: true, characterData: true, subtree: true, attributes: true });
  });
  await p.click('#viewer-delete');
  await p.waitForTimeout(600);
  await p.locator('.dialog button', { hasText: 'Supprimer' }).click();
  await surLaListe(2);
  assert.strictEqual(await p.evaluate(() => window.motRetiree), false, 'pas « Cette vidéo a été retirée. » pour sa propre suppression');

  // Retirée par un autre proche pendant que la question est ouverte : « Annuler » referme aussi la vidéo.
  await ouvrirGrand();
  await p.click('#viewer-delete');
  await p.waitForTimeout(600);
  await autres[0].delete();
  await p.locator('#videos li.shot').nth(1).waitFor({ state: 'detached' });
  await g.repondre(julie, 'Annuler');
  await g.toast(julie, 'Cette vidéo a été retirée');
  await surLaListe(1);
});
