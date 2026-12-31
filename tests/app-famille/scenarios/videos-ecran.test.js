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

// 3e passe du 31/12 : rien ne se montre par-dessus un plein écran. Mamie appelait, ou appuyait sur SOS, et l'écran restait
// sur la vidéo. Et l'appli Android quittée pendant qu'un envoi continue gardait le son.
const enregistrees = async (t, fid, n, secondes = 8) => {
  const fichier = await g.video({ secondes, largeur: 360, hauteur: 640 });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.role !== 'tablette').id;
  await t.context.route(/essai\d\.webm/, (r) => r.fulfill({ contentType: 'video/webm', body: fichier.buffer }));
  const refs = [];
  for (let i = 0; i < n; i++) {
    refs.push(await banc.s.db.collection(`families/${fid}/posts`).add({ type: 'video', text: 'Le vélo', authorUid: uid, authorName: 'Julie', thumb: '', mime: 'video/webm', duration: secondes, storagePath: `x/${i}`,
      videoUrl: `https://firebasestorage.googleapis.com/v0/b/x/o/essai${i}.webm?alt=media`, createdAt: banc.s.Timestamp.fromMillis(Date.now() - (i + 1) * 3600_000) }));
  }
  return { refs, fichier };
};
test('Plein écran : un appel ou un SOS le quitte et fait taire la vidéo ; retirée par un autre proche : pas d\'écran noir', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie.videos3@exemple.fr', prenom: 'Julie' });
  const { refs } = await enregistrees(julie, fid, 1);
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.locator('#videos .shot-frame').first().click();
  const plein = async () => {
    await p.evaluate(() => { const v = document.getElementById('viewer-video'); v.currentTime = 0; v.play().catch(() => {}); }); // finie entre-temps : depuis le début
    await p.click('#viewer-plein');
    await p.waitForFunction(() => document.fullscreenElement && !document.getElementById('viewer-video').paused);
    await p.waitForTimeout(300);
  };
  const quitte = async (dessus) => {
    await p.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 });
    await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => document.getElementById('viewer-video').paused), 'la vidéo se tait');
    if (dessus) assert.ok(await p.evaluate((s) => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(s), dessus), `${dessus} se voit`);
  };
  const tablette = require('../tablette');
  const mamie = await tablette.ouvrir(fid, tab);
  await plein();
  const cid = await tablette.appeler(mamie);
  await p.waitForFunction(() => !document.getElementById('incoming').hidden, null, { timeout: 20_000 });
  await quitte('#incoming');
  await tablette.raccrocher(mamie, cid);
  await p.locator('#incoming').waitFor({ state: 'hidden', timeout: 20_000 });

  await plein();
  const uidTab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette').id;
  await banc.s.db.doc(`families/${fid}/members/${uidTab}`).update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } });
  await p.locator('.dialog-sos').waitFor({ state: 'visible' });
  await quitte('.dialog-back');
  await g.repondre(julie, 'Plus tard');

  await plein();
  await refs[0].delete();
  await p.waitForFunction(() => document.getElementById('viewer').hidden);
  await quitte();
});

test('Vidéo préparée : arrêtée par le téléphone elle repart ; sans image elle n\'est pas acceptée ; l\'aperçu se tait', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  await g.familleInstallee(julie, { email: 'julie.videos4@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('#view-videos .fab');
  // Le navigateur n'en lit que le son : une image vide serait partie chez Mamie.
  const son = await p.evaluate(async () => {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const d = ctx.createMediaStreamDestination();
    o.connect(d); o.start();
    const r = new MediaRecorder(d.stream, { mimeType: 'audio/webm' });
    const morceaux = [];
    r.ondataavailable = (e) => morceaux.push(e.data);
    const fin = new Promise((ok) => { r.onstop = ok; });
    r.start();
    await new Promise((ok) => { setTimeout(ok, 1000); });
    r.stop();
    await fin;
    ctx.close();
    return Array.from(new Uint8Array(await new Blob(morceaux).arrayBuffer()));
  });
  await p.setInputFiles('#in-video-gallery', { name: 'son.webm', mimeType: 'video/webm', buffer: Buffer.from(son) });
  await p.locator('#post-status', { hasText: 'ne s\'ouvre pas' }).waitFor({ timeout: 10_000 });
  banc.tolerer(julie, /image de la vidéo illisible/);

  await p.evaluate(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.enPreparation = this; return play.call(this); };
  });
  await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 4 }));
  await p.waitForFunction(() => window.enPreparation?.currentTime > 1);
  await p.evaluate(() => window.enPreparation.pause()); // appel du téléphone en bandeau, casque débranché
  await g.visible(julie, '#btn-send').waitFor({ timeout: 15_000 });

  const parle = () => p.evaluate(() => !document.getElementById('video-preview').paused);
  await p.click('#video-play');
  await p.waitForFunction(() => document.getElementById('video-preview').currentTime > 0.1);
  await p.click('#post-close');
  await p.waitForTimeout(400);
  assert.strictEqual(await parle(), false, 'pas de son derrière la question');
  await g.repondre(julie, 'Continuer');
});

// Safari donnait à l'image de la vidéo toute la hauteur de l'écran : elle recouvrait les textes tant que la vidéo chargeait.
test('En grand, vidéo qui charge : son image ne recouvre ni la légende ni les boutons', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.videos5@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.role !== 'tablette').id;
  const thumb = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 540; c.height = 960; c.getContext('2d').fillRect(0, 0, 540, 960); return c.toDataURL('image/jpeg'); });
  let laisser;
  const attendre = new Promise((r) => { laisser = r; });
  await julie.context.route(/essai0\.webm/, async (r) => { await attendre; await r.abort().catch(() => {}); });
  await banc.s.db.collection(`families/${fid}/posts`).add({ type: 'video', text: 'Le vélo', authorUid: uid, authorName: 'Julie', thumb, mime: 'video/webm', duration: 5, storagePath: 'x/0',
    videoUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/essai0.webm?alt=media', createdAt: banc.s.Timestamp.now() });
  await g.ouvrirTuile(julie, 'videos');
  await p.locator('#videos .shot-frame').first().click();
  await p.locator('#viewer-img').waitFor({ state: 'visible' });
  await p.waitForTimeout(500);
  const bas = await p.evaluate(() => document.getElementById('viewer-img').getBoundingClientRect().bottom);
  const haut = await p.evaluate(() => document.querySelector('.viewer-barre').getBoundingClientRect().top);
  assert.ok(bas <= haut + 1, `image jusqu'à ${bas}, barre à ${haut}`);
  // 12 s sans rien : on le dit, avec « Réessayer ».
  await p.locator('#viewer-caption .viewer-rate', { hasText: 'n\'arrive pas' }).waitFor({ timeout: 16_000 });
  assert.ok(await p.locator('#viewer-caption button').isVisible());
  await p.click('#viewer-close');
  laisser();
  banc.tolerer(julie, /essai0|ERR_|Failed to load|Load failed|access control/);
});
