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

// 4e passe (1/01) : une longue vidéo en attente, refusée un moment par le serveur, était effacée avec « trop longue ».
test('Longue vidéo en attente, refusée un moment par le serveur : gardée, puis envoyée une seule fois', async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie.videos6@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.role !== 'tablette').id;
  const refuser = (r) => r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":{"code":401,"message":"x"}}', headers: { 'access-control-allow-origin': '*' } });
  await julie.context.route(/\/v0\/b\/[^/]+\/o/, refuser);
  const essayer = async () => {
    const refus = p.waitForResponse((r) => /\/v0\/b\/[^/]+\/o/.test(r.url()), { timeout: 15_000 });
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await refus;
    await p.waitForTimeout(1200);
  };
  const enAttente = (ajout) => p.evaluate((x) => new Promise((ok, ko) => {
    const q = indexedDB.open('papote-envois', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('envois', { keyPath: 'id', autoIncrement: true });
    q.onerror = ko;
    q.onsuccess = () => {
      const tx = q.result.transaction('envois', 'readwrite');
      const s = tx.objectStore('envois');
      if (x) s.add({ kind: 'video', text: 'Vacances', ...x, author: { authorUid: x.uid, authorName: 'Julie' }, video: { blob: new Blob([new Uint8Array(9e6)], { type: 'video/webm' }), mime: 'video/webm', thumb: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7', duration: 58 } });
      const lu = s.getAll();
      tx.oncomplete = () => { q.result.close(); ok(lu.result.map((i) => i.pid)); };
    };
  }), ajout);
  await enAttente({ fid, uid, pid: 'longue1' });
  for (let i = 0; i < 2; i++) { // le deuxième essai : Storage déjà mis de côté par le premier refus
    await essayer();
    assert.deepStrictEqual(await enAttente(), ['longue1'], 'toujours gardée');
    assert.strictEqual(await p.locator('.dialog', { hasText: 'trop longue' }).count(), 0);
  }
  await julie.context.unroute(/\/v0\/b\/[^/]+\/o/, refuser);
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((x) => x.type === 'video' && x.videoUrl), 'vidéo partie');
  await g.attendreBase(async () => !(await enAttente()).length, 'plus rien en attente');
  assert.strictEqual((await g.liste(`families/${fid}/posts`)).filter((x) => x.type === 'video').length, 1);
  banc.tolerer(julie, /401|storage\/|Storage|Envoi gardé/);
});

// 4e passe : la 2e vidéo qui n'arrivait pas (ou « Réessayer ») ne le disait plus ; la page sautait à l'arrivée d'une vidéo ;
// la flèche du clavier sur la barre de lecture changeait de vidéo ; un fichier effacé s'enregistrait quand même.
test('Liste et lecture : chaque attente est dite ; une vidéo qui arrive ne décale pas ; barre au clavier ; fichier absent', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie.videos7@exemple.fr', prenom: 'Julie' });
  const { refs } = await enregistrees(julie, fid, 5, 2);
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.locator('#videos li.shot').nth(4).waitFor();
  await p.evaluate(() => scrollTo(0, 700));
  await p.waitForTimeout(400);
  const repere = () => p.evaluate((id) => Math.round(document.querySelector(`#videos [data-post="${id}"]`).getBoundingClientRect().top), refs[2].id);
  const avant = await repere();
  await banc.s.db.collection(`families/${fid}/posts`).add({ ...(await refs[0].get()).data(), createdAt: banc.s.Timestamp.now() });
  await p.locator('#videos li.shot').nth(5).waitFor();
  await p.waitForTimeout(500);
  assert.ok(Math.abs(await repere() - avant) <= 2, 'la vidéo regardée n\'a pas bougé');

  await p.evaluate(() => scrollTo(0, 0));
  await p.locator('#videos .shot-frame').nth(1).click();
  await p.waitForFunction(() => document.getElementById('viewer-video').currentTime > 0.2);
  const rang = () => p.locator('#viewer-rang').innerText();
  const ici = await rang();
  await p.focus('#viewer-temps');
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(600);
  assert.strictEqual(await rang(), ici);

  const absent = (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } });
  await julie.context.route(/essai\d\.webm/, absent);
  await p.click('#viewer-save');
  await p.locator('.dialog', { hasText: 'n\'a pas pu être enregistrée' }).waitFor();
  await g.repondre(julie, 'OK');
  await julie.context.unroute(/essai\d\.webm/, absent);
  await p.click('#viewer-close');
  await p.locator('#viewer').waitFor({ state: 'hidden' });

  await julie.context.route(/essai\d\.webm/, () => {}); // plus rien n'arrive
  await p.evaluate(() => { const s = window.setTimeout; window.setTimeout = (f, ms, ...a) => s(f, ms === 12_000 ? 1500 : ms, ...a); });
  const dit = () => p.locator('#viewer-caption .viewer-rate', { hasText: 'n\'arrive pas' }).waitFor({ timeout: 6000 });
  await p.waitForTimeout(600);
  await p.locator('#videos .shot-frame').nth(2).click();
  await dit();
  await p.click('#viewer-caption button');
  await p.locator('#viewer-caption .viewer-rate').waitFor({ state: 'detached' });
  await dit();
  await p.locator('#viewer-apres').evaluate((e) => e.click());
  await p.waitForTimeout(500);
  await dit();
  banc.tolerer(julie, /404|essai/);
});

test('Vidéo abîmée, illisible fenêtre refermée, ou en attente de réseau : toujours dit', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  await g.familleInstallee(julie, { email: 'julie.videos8@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('#view-videos .fab');
  const bonne = await g.video({ secondes: 2 });
  // La lecture s'arrête net au milieu (erreur de décodage) : la préparation restait bloquée.
  await p.evaluate(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.enPreparation = this; return play.call(this); };
  });
  await p.setInputFiles('#in-video-gallery', bonne);
  await p.waitForFunction(() => window.enPreparation?.currentTime > 0.5);
  await p.evaluate(() => window.enPreparation.dispatchEvent(new Event('error')));
  await p.locator('#post-status', { hasText: 'ne s\'ouvre pas' }).waitFor({ timeout: 4000 });

  await p.evaluate(() => {
    const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
    window.remettreSrc = () => Object.defineProperty(HTMLMediaElement.prototype, 'src', d);
    Object.defineProperty(HTMLMediaElement.prototype, 'src', { ...d, set(v) { setTimeout(() => d.set.call(this, v), 2000); } });
  });
  await p.setInputFiles('#in-video-gallery', { name: 'x.mp4', mimeType: 'video/mp4', buffer: Buffer.from('pas une vidéo') });
  await p.waitForTimeout(400);
  await p.goBack();
  await g.toast(julie, 'Cette vidéo ne s\'ouvre pas');
  await p.evaluate(() => window.remettreSrc());

  await p.click('#view-videos .fab');
  await p.setInputFiles('#in-video-gallery', bonne);
  await g.visible(julie, '#btn-send').waitFor({ timeout: 20_000 });
  await g.reseau(julie, true);
  await p.click('#btn-send');
  await p.locator('#view-videos .outbox', { hasText: '1 envoi en attente' }).waitFor();
  assert.ok(await p.locator('#videos-empty').isHidden(), 'pas « Aucune vidéo » à côté');
  await g.reseau(julie, false);
  await p.locator('#videos li.shot').first().waitFor({ timeout: 20_000 });
  banc.tolerer(julie, /préparation annulée|AbortError|Event|ERR_|Failed to load|hors ligne|attente/);
});

// 4e passe (1/01), deux familles sur le même téléphone : « Vidéo envoyée à Papi Jean » alors qu'elle partait chez Mamie Emma ;
// les vidéos de l'une restaient à l'écran chez l'autre ; la vidéo commencée était jetée ; « Envoyer » touché pendant le
// changement de famille l'envoyait dans la mauvaise.
test('Deux familles : chaque vidéo reste dans la sienne, pendant l\'envoi, la préparation et le changement', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie.videos9@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const jean = 'famille-papi-jean';
  await enregistrees(julie, emma, 2, 2);
  await banc.s.db.doc(`families/${jean}`).set({ ...(await banc.s.db.doc(`families/${emma}`).get()).data(), name: 'Papi Jean', code: 'JEANJEAN' });
  for (const { id, ...m } of await g.liste(`families/${emma}/members`)) await banc.s.db.doc(`families/${jean}/members/${m.role === 'tablette' ? 'tablette-jean' : id}`).set(m);
  await g.rechargerAccueil(julie, 30_000);
  const passer = async (nom) => {
    await p.click('#family-switch');
    await g.repondre(julie, nom);
    await p.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor({ timeout: 15_000 });
    await g.attendreVue(julie, 'view-home');
    await p.waitForTimeout(700);
  };
  const ouvrirEnvoi = async () => { await g.ouvrirTuile(julie, 'videos'); await p.click('#view-videos .fab'); await p.waitForTimeout(400); };
  const accueil = async () => { await p.goBack(); await p.waitForTimeout(500); await p.goBack(); await g.attendreVue(julie, 'view-home'); await p.waitForTimeout(300); };
  const videos = async (fid) => (await g.liste(`families/${fid}/posts`)).filter((x) => x.type === 'video').length;
  const fichier = await g.video({ secondes: 2 });

  // Envoi lent pour Mamie Emma ; on passe chez Papi Jean pendant ce temps.
  let laisser;
  const attendre = new Promise((r) => { laisser = r; });
  await julie.context.route(/\/v0\/b\/[^/]+\/o\?name=/, async (r) => { await attendre; await r.continue(); });
  await ouvrirEnvoi();
  await p.setInputFiles('#in-video-gallery', fichier);
  await g.visible(julie, '#btn-send').waitFor({ timeout: 20_000 });
  await p.click('#btn-send');
  await p.waitForTimeout(500);
  await accueil();
  await passer('Papi Jean');
  laisser();
  await g.toast(julie, 'Vidéo envoyée à Mamie Emma');
  assert.deepStrictEqual([await videos(emma), await videos(jean)], [3, 0]);

  // Réseau coupé : la page de Papi Jean ne montre pas les vidéos de Mamie Emma.
  await g.reseau(julie, true);
  await p.locator('.tile[data-page="videos"]').click();
  await p.waitForTimeout(600);
  assert.strictEqual(await p.locator('#videos li.shot').count(), 0);
  await g.reseau(julie, false);
  await p.goBack();
  await g.attendreVue(julie, 'view-home');

  // Commencée pour Mamie Emma : pas chez Papi Jean, et toujours là au retour, même Papote rechargé entre-temps.
  await passer('Mamie Emma');
  await ouvrirEnvoi();
  await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 8 })); // pas encore prête au changement
  await p.waitForTimeout(600);
  await accueil();
  await passer('Papi Jean');
  await g.toast(julie, 'Votre vidéo pour Mamie Emma est prête');
  await ouvrirEnvoi();
  assert.ok(await p.locator('#btn-send').isHidden(), 'rien de Mamie Emma chez Papi Jean');
  await accueil();
  await g.rechargerAccueil(julie, 30_000);
  await passer('Mamie Emma');
  await ouvrirEnvoi();
  await g.visible(julie, '#btn-send').waitFor({ timeout: 5000 });

  // Notification de l'autre famille touchée, fenêtre d'envoi ouverte : elle se ferme, rien ne part au mauvais endroit.
  await p.evaluate((fid) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'appel-ouvert', url: `${location.origin}/?famille=${fid}` } })), jean);
  assert.ok(await p.evaluate(() => document.querySelector('#sheet-post').hidden), 'fenêtre refermée tout de suite');
  await p.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 2000 }); // le temps qu'elle glisse vers le bas
  await p.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor({ timeout: 15_000 });
  assert.deepStrictEqual([await videos(emma), await videos(jean)], [3, 0]);
  banc.tolerer(julie, /ERR_|Failed to load|offline|status of 40/);
});

// 5e passe (1/01) : une vidéo met du temps à monter, la fenêtre est refermée (« L'envoi continue »), une autre est choisie :
// « Envoyer » ne répondait plus tant que la première n'était pas partie. Et la première n'écrit pas son avancée sur la deuxième.
test('Deuxième vidéo envoyée pendant que la première monte encore ; un SOS pendant un glissement ne laisse pas de son', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie.videos9@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  const fichier = await g.video({ secondes: 2 });
  const laisser = [];
  await julie.context.route(/\/v0\/b\/[^/]+\/o\?/, async (r) => { await new Promise((ok) => { laisser.push(ok); }); await r.continue(); });
  const envoyer = async (legende) => {
    await p.click('#view-videos .fab');
    await p.setInputFiles('#in-video-gallery', fichier);
    await g.visible(julie, '#btn-send').waitFor({ timeout: 20_000 });
    await p.fill('#post-text', legende);
    await p.locator('#btn-send').dblclick(); // un double toucher n'envoie qu'une fois
    await p.waitForFunction(() => document.getElementById('form-post').classList.contains('busy'), null, { timeout: 3000 });
  };
  await envoyer('La première');
  await p.goBack();
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.waitForTimeout(400);
  await envoyer('La deuxième');
  await g.attendreBase(async () => laisser.length === 2, 'les deux transferts sont partis');
  laisser[0]();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((x) => x.text === 'La première'), 'première vidéo');
  await p.waitForTimeout(500);
  assert.match(await p.locator('#btn-send').innerText(), /0 %/, 'l\'avancée de la première ne s\'écrit pas sur la deuxième');
  laisser[1]();
  await p.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 15_000 });
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((x) => x.text === 'La deuxième'), 'deuxième vidéo');
  assert.strictEqual((await g.liste(`families/${fid}/posts`)).filter((x) => x.type === 'video').length, 2);

  // La vidéo d'à côté arrive au moment où la fenêtre du SOS s'ouvre : elle reste muette.
  await p.locator('.envol').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
  await enregistrees(julie, fid, 2);
  await p.locator('#videos li.shot').nth(3).waitFor();
  await p.locator('#videos .shot-frame').nth(2).click();
  await p.waitForFunction(() => document.getElementById('viewer-video').currentTime > 0.2);
  await p.evaluate(() => {
    new MutationObserver((_, o) => { if (document.querySelector('.dialog-sos')) { o.disconnect(); document.getElementById('viewer-apres').click(); } }).observe(document.body, { childList: true, subtree: true });
  });
  const uidTab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette').id;
  assert.ok(tab);
  await banc.s.db.doc(`families/${fid}/members/${uidTab}`).update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } });
  await p.locator('.dialog-sos').waitFor({ state: 'visible' });
  await p.waitForTimeout(1000);
  assert.ok(await p.evaluate(() => document.getElementById('viewer-video').paused), 'pas de son derrière le SOS');
});

// Deux familles : la galerie encore ouverte quand on passe à l'autre ; l'appli Android, qui ne prépare qu'une vidéo à la fois.
test('Deux familles : vidéo choisie trop tard, dit ; deux préparations à la suite, la première n\'est pas bloquée', SANS_IPHONE, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 740, android: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie.videos10@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const jean = 'fam-jean-v10';
  const fam = (await banc.s.db.doc(`families/${fid}`).get()).data();
  await banc.s.db.doc(`families/${jean}`).set({ ...fam, name: 'Papi Jean', code: 'JEANVID5' });
  let uid = '';
  for (const { id, ...m } of await g.liste(`families/${fid}/members`)) {
    if (m.role !== 'tablette') uid = id;
    await banc.s.db.doc(`families/${jean}/members/${m.role === 'tablette' ? 'tab-jean-v10' : id}`).set(m);
  }
  const fichier = await g.video({ secondes: 2 });
  await julie.context.addInitScript((moi) => {
    const ua = `${navigator.userAgent} PapoteAndroid/1.2`;
    localStorage.setItem('papote.configure', JSON.stringify({ [moi]: { n: 3, t: Date.now() } }));
    Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
    // Comme VideoPrete.java : une seule préparation ; la nouvelle arrête l'ancienne sans rien dire.
    let n = 0;
    let cours = null;
    window.__natif = (d) => cours && window.dispatchEvent(new CustomEvent('papote-video', { detail: { id: cours, ...d } }));
    window.PapoteAndroid = {
      autorisation: () => 'autorise', demander() {}, reglages() {}, contact() {}, limitePhotos() {}, envoi() {}, version: () => '1.2',
      preparerVideo: () => { n += 1; cours = `v${n}`; return cours; }, annulerVideo: () => { cours = null; },
    };
  }, uid);
  await p.route('**/__natif/video/*', (r) => r.fulfill({ contentType: 'video/mp4', body: fichier.buffer }));
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  const passer = async (f, nom) => {
    await p.evaluate((x) => { navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'appel-ouvert', url: `${location.origin}/?famille=${x}` } })); }, f);
    await p.locator('#family-switch', { hasText: nom }).waitFor({ timeout: 15_000 });
    await g.attendreVue(julie, 'view-home');
    await p.waitForTimeout(600);
  };
  const fenetre = async () => { await g.ouvrirTuile(julie, 'videos'); await p.click('#view-videos .fab'); };
  const choisir = async () => {
    await fenetre();
    await p.setInputFiles('#in-video-gallery', fichier);
    await p.locator('#video-prep').waitFor({ state: 'visible' });
    await p.evaluate(() => window.__natif({ part: 0.3 }));
  };
  await choisir(); // chez Mamie Emma
  await passer(jean, 'Papi Jean');
  await choisir();
  await p.evaluate(() => window.__natif({ fini: true }));
  await g.visible(julie, '#btn-send').waitFor({ timeout: 15_000 });
  await passer(fid, fam.name);
  await fenetre();
  await g.visible(julie, '#btn-send').waitFor({ timeout: 15_000 }); // avant : l'anneau restait à 30 % sans fin

  // La galerie encore ouverte, et Papote passe à l'autre famille : la vidéo choisie ensuite n'est pas perdue sans un mot.
  await passer(jean, 'Papi Jean');
  await p.setInputFiles('#in-video-gallery', fichier);
  await g.toast(julie, 'Vidéo pas ajoutée');
});
