// Appels : vidéo du téléphone vers la tablette (vraie liaison WebRTC avec une tablette simulée),
// appel de Mamie vers un proche ou toute la famille (audio, puis vidéo), refus, tablette occupée.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;

banc.brancher();

const appelsDe = async (fid, uid) => (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid);

async function lancerAppel(t) {
  await t.page.locator('#tile-call:not([disabled])').waitFor();
  await t.page.click('#tile-call');
  assert.match(await g.texteFenetre(t), /Appeler Mamie Emma en vidéo/);
  await g.repondre(t, 'Appeler');
  await t.page.locator('#call').waitFor({ state: 'visible' });
}

// Note chaque réglage de débit vidéo demandé par l'app (RTCRtpSender.setParameters).
const espionnerDebit = (tel) => tel.page.evaluate(() => {
  window.__debits = window.__debits || [];
  if (RTCRtpSender.prototype.setParameters.__espion) return;
  const vrai = RTCRtpSender.prototype.setParameters;
  RTCRtpSender.prototype.setParameters = function (params) {
    if (this.track && this.track.kind === 'video' && params.encodings && params.encodings[0]) {
      const { maxBitrate, maxFramerate, scaleResolutionDownBy } = params.encodings[0];
      window.__debits.push({ maxBitrate, maxFramerate, scaleResolutionDownBy });
    }
    return vrai.call(this, params);
  };
  RTCRtpSender.prototype.setParameters.__espion = true;
});
// Le dernier réglage noté, une fois qu'il vaut `debit`.
async function dernierDebit(tel, debit) {
  await tel.page.waitForFunction((d) => { const l = window.__debits || []; return l.length && l[l.length - 1].maxBitrate === d; }, debit, { timeout: 10_000 })
    .catch(async () => assert.fail(`débit attendu ${debit}, réglages notés : ${JSON.stringify(await tel.page.evaluate(() => window.__debits))}`));
  return tel.page.evaluate(() => window.__debits[window.__debits.length - 1]);
}

// Ce que le proche voit et entend vraiment sur son téléphone (pas seulement « la vidéo a une taille ») : l'image de
// `idVideo` avance et n'est pas noire, le son du flux de `idSon` n'est pas du silence.
async function procheVoitEtEntend(tel, { idVideo = null, idSon }) {
  const r = await tel.page.evaluate(async ({ idVideo: iv, idSon: is }) => {
    const out = { avance: null, clairs: null, son: 0, mesure: true };
    const v = iv && document.getElementById(iv);
    const t0 = v ? v.currentTime : 0;
    const flux = document.getElementById(is).srcObject;
    const ctx = new AudioContext();
    await ctx.resume().catch(() => {});
    // Certains navigateurs sans écran ne démarrent pas la mesure du son sans un toucher : on le dit, on ne devine pas.
    out.mesure = ctx.state === 'running';
    const analyse = ctx.createAnalyser();
    ctx.createMediaStreamSource(flux).connect(analyse);
    const tampon = new Float32Array(analyse.fftSize);
    const fin = performance.now() + 2500;
    while (performance.now() < fin) {
      await new Promise((ok) => setTimeout(ok, 100));
      analyse.getFloatTimeDomainData(tampon);
      for (const x of tampon) out.son = Math.max(out.son, Math.abs(x));
    }
    await ctx.close().catch(() => {});
    if (v) {
      out.avance = v.currentTime - t0;
      const c = document.createElement('canvas');
      c.width = 160; c.height = 90;
      const g = c.getContext('2d');
      g.drawImage(v, 0, 0, 160, 90);
      const d = g.getImageData(0, 0, 160, 90).data;
      out.clairs = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 > 40) out.clairs++;
    }
    return out;
  }, { idVideo, idSon });
  if (idVideo) {
    assert.ok(r.avance > 1, `${tel.nom} : l'image de Mamie avance (${JSON.stringify(r)})`);
    assert.ok(r.clairs > 160 * 90 * 0.005, `${tel.nom} : l'image de Mamie n'est pas noire (${JSON.stringify(r)})`);
  }
  if (!r.mesure) console.log(`# NON MESURÉ sous ${banc.MOTEUR} : le son reçu par ${tel.nom} (mesure du son pas démarrée par le navigateur)`);
  else assert.ok(r.son > 0.001, `${tel.nom} : on entend Mamie (${JSON.stringify(r)})`);
}

// Le téléphone coupe caméra et micro quand l'appli passe derrière (iPhone) : pistes finies, puis retour au premier plan.
const arrierePlanPuisRetour = (tel) => tel.page.evaluate(() => {
  const vus = new Set();
  for (const el of document.querySelectorAll('video, audio')) {
    const f = el.srcObject;
    if (f) f.getTracks().forEach((t) => vus.add(t));
  }
  window.__coupees = 0;
  // Seulement ce qui vient du téléphone lui-même (caméra, micro) : pas le dessin envoyé, pas ce qui vient de Mamie.
  for (const t of window.__capturees || []) { if (t.readyState === 'live') { t.stop(); window.__coupees++; } }
  document.dispatchEvent(new Event('visibilitychange'));
  return window.__coupees;
});
// Note chaque piste de caméra ou de micro ouverte par l'appli (à poser avant l'appel).
const noterCaptures = (tel) => tel.page.evaluate(() => {
  if (navigator.mediaDevices.__note) return;
  window.__capturees = [];
  const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const f = await vrai(c); window.__capturees.push(...f.getTracks()); return f; };
  navigator.mediaDevices.__note = true;
});

test('Appel vidéo vers la tablette : ça sonne, la tablette décroche, image reçue, on raccroche', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);

  await lancerAppel(julie);
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  assert.strictEqual(appel.state, 'ringing');
  assert.strictEqual(appel.callerName, 'Julie');
  assert.strictEqual(appel.offer.type, 'offer');

  await tablette.decrocher(mamie, appel.id);
  // Liaison établie : plus de message, l'image de Mamie s'affiche.
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  await julie.page.waitForFunction(() => {
    const v = document.getElementById('call-remote');
    return v.srcObject && v.readyState >= 2 && v.videoWidth > 0;
  }, null, { timeout: 15_000 });
  assert.deepStrictEqual((await tablette.pistes(mamie)).sort(), ['audio', 'video'], 'la tablette reçoit le son et l\'image');
  // De vraies images arrivent, en VP8 (le H264 d'un iPhone est mal décodé par la tablette, essai du 02/12).
  const recu = await tablette.imagesRecues(mamie);
  assert.ok(recu.images >= 10, `la tablette décode des images (${JSON.stringify(recu)})`);
  assert.match(recu.codec, /vp8/i, 'vidéo en VP8');
  // Et pas seulement « des images » : une image qui bouge, pas noire, et le son de Julie (essai du 02/12 : la piste
  // existait, Mamie ne voyait rien). Dans l'autre sens, Julie voit et entend Mamie.
  await tablette.mediaVivant(mamie);
  await procheVoitEtEntend(julie, { idVideo: 'call-remote', idSon: 'call-remote' });

  // Cadrage de l'image de Mamie : entière avec la même vidéo floutée derrière quand l'écran a une autre forme,
  // agrandie jusqu'à 25 % coupés, plein écran si ça suffit à remplir l'écran ; Raccrocher toujours visible.
  const cadrage = () => julie.page.evaluate(() => {
    const video = document.getElementById('call-remote');
    const fond = document.getElementById('call-remote-fond');
    return {
      remplit: video.classList.contains('remplit'),
      ajustement: getComputedStyle(video).objectFit,
      memeImage: !!video.srcObject && fond.srcObject === video.srcObject,
      fondVisible: getComputedStyle(fond).display !== 'none',
    };
  });
  await julie.page.waitForFunction(() => document.getElementById('call-remote-fond').srcObject);
  const tailles = () => julie.page.evaluate(() => {
    const v = document.getElementById('call-remote');
    const c = document.getElementById('call');
    return `image ${v.videoWidth}x${v.videoHeight}, appel ${c.clientWidth}x${c.clientHeight}, fenêtre ${innerWidth}x${innerHeight}, plein écran ${!!document.fullscreenElement}`;
  });
  if (banc.WEBKIT) {
    // Safari d'iPhone : ni plein écran ni verrou de l'orientation ; l'écran d'appel est tourné d'un quart de tour
    // (force-landscape) tant que le téléphone est tenu debout. L'image remplit l'écran couché si elle y perd au plus
    // 25 % (iPhone 15 : 659 × 393 pour 640 × 480), sinon elle est entière sur le fond flouté (iPhone SE : 667 × 375).
    const d = await julie.page.evaluate(() => {
      const v = document.getElementById('call-remote');
      const c = document.getElementById('call');
      return { tourne: c.classList.contains('force-landscape'), W: c.clientWidth, H: c.clientHeight, w: v.videoWidth, h: v.videoHeight };
    });
    assert.ok(d.tourne && d.W > d.H, `iPhone : écran d'appel à l'horizontale (${await tailles()})`);
    const remplit = Math.min(d.W / d.w, d.H / d.h) / 0.75 >= Math.max(d.W / d.w, d.H / d.h) - 1e-6;
    assert.deepStrictEqual(await cadrage(), remplit
      ? { remplit: true, ajustement: 'cover', memeImage: true, fondVisible: false }
      : { remplit: false, ajustement: 'contain', memeImage: true, fondVisible: true }, `iPhone : cadrage (${await tailles()})`);
  } else {
    assert.deepStrictEqual(await cadrage(), { remplit: false, ajustement: 'contain', memeImage: true, fondVisible: true }, `téléphone : image entière sur fond flouté (${await tailles()})`);
  }
  assert.ok(await julie.page.locator('#call-hangup').isVisible(), 'Raccrocher visible');
  // L'appel vidéo passe en plein écran : le navigateur refuse alors de changer la taille de la page.
  await julie.page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  // Écran couché de la même forme que l'image reçue (la fausse caméra n'est pas forcément en 4:3).
  const { largeurImage, hauteurImage } = await julie.page.evaluate(() => {
    const v = document.getElementById('call-remote');
    return { largeurImage: v.videoWidth, hauteurImage: v.videoHeight };
  });
  await julie.page.setViewportSize({ width: 1000, height: Math.round((1000 * hauteurImage) / largeurImage) });
  await julie.page.waitForFunction(() => document.getElementById('call-remote').classList.contains('remplit'), null, { timeout: 5_000 })
    .catch(async () => assert.fail(`pas de plein écran : ${await julie.page.evaluate(() => {
      const v = document.getElementById('call-remote');
      const c = document.getElementById('call');
      return `image ${v.videoWidth}x${v.videoHeight}, appel ${c.clientWidth}x${c.clientHeight}, classes « ${c.className} »`;
    })}`));
  assert.deepStrictEqual(await cadrage(), { remplit: true, ajustement: 'cover', memeImage: true, fondVisible: false }, 'écran de même forme : plein écran');
  assert.ok(await julie.page.locator('#call-hangup').isVisible(), 'Raccrocher visible en plein écran');

  // Qualité de la vidéo envoyée selon le réseau de la tablette (answer.reseau, écrit par la tablette avec sa réponse).
  await espionnerDebit(julie);
  await tablette.ref(mamie, appel.id).update({ 'answer.reseau': 'wifi' });
  assert.deepStrictEqual(await dernierDebit(julie, 1_200_000), { maxBitrate: 1_200_000, maxFramerate: 20, scaleResolutionDownBy: 1 }, 'tablette en Wi-Fi : pleine qualité');
  await tablette.ref(mamie, appel.id).update({ 'answer.reseau': 'sim' });
  assert.deepStrictEqual(await dernierDebit(julie, 500_000), { maxBitrate: 500_000, maxFramerate: 15, scaleResolutionDownBy: 1.5 }, 'tablette sur SIM : économe');

  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
});

test('Appel refusé par la tablette : proposition de laisser un message vidéo ; raccrocher pendant la sonnerie', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;

  await lancerAppel(julie);
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await s.db.doc(`families/${fid}/calls/${appel.id}`).update({ state: 'declined', endedAt: s.FieldValue.serverTimestamp() });
  await julie.page.locator('#call-status', { hasText: 'L\'appel a été refusé' }).waitFor();
  assert.match(await g.texteFenetre(julie), /Mamie Emma ne peut pas répondre pour le moment\. Lui laisser un message vidéo/);
  await g.repondre(julie, 'Annuler');
  await g.attendreVue(julie, 'view-home');

  // Raccrocher pendant que ça sonne : l'appel s'arrête aussi chez Mamie.
  await lancerAppel(julie);
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await appelsDe(fid, uid)).filter((c) => c.state === 'ended').length === 1, 'appel annulé');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Mamie appelle Julie : sonnerie, réponse audio, passage en vidéo, Mamie raccroche', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);

  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#incoming-name').innerText(), 'Mamie Emma');
  // Tablette sur SIM : la vidéo envoyée en passant en vidéo reste économe.
  await tablette.ref(mamie, cid).update({ 'offer.reseau': 'sim' });
  await espionnerDebit(julie);
  await julie.page.click('#incoming-answer');
  const reponse = await tablette.prendreReponse(mamie, cid);
  assert.deepStrictEqual([reponse.uid, reponse.name], [uid, 'Julie']);
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.strictEqual(await julie.page.locator('#call-name').innerText(), 'Mamie Emma');
  // Ils se parlent vraiment : Mamie entend Julie, Julie entend Mamie (avant, seul le minuteur était regardé).
  await tablette.mediaVivant(mamie, { image: false });
  await procheVoitEtEntend(julie, { idSon: 'call-audio' });

  // « Passer en vidéo » : la caméra s'allume, la tablette est prévenue.
  await julie.page.click('#call-video');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  await julie.page.waitForFunction(() => document.getElementById('call-local').srcObject);
  // L'image de Julie arrive vraiment chez Mamie, en VP8 (avant, seul le signal « vidéo » était regardé).
  const vu = await tablette.mediaVivant(mamie);
  assert.match(vu.codec, /vp8/i, 'passage en vidéo : VP8');
  assert.deepStrictEqual(await dernierDebit(julie, 500_000), { maxBitrate: 500_000, maxFramerate: 15, scaleResolutionDownBy: 1.5 }, 'tablette sur SIM : vidéo économe');

  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call-status', { hasText: 'Appel terminé' }).waitFor();
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Mamie appelle toute la famille : Paul répond, la sonnerie s\'arrête chez Julie, tablette occupée', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const mamie = await tablette.ouvrir(fid, tab);

  const cid = await tablette.appeler(mamie);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await paul.page.locator('#incoming').waitFor({ state: 'visible' });
  await paul.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  // Pendant l'appel, Julie voit que la tablette est occupée.
  await julie.page.locator('#tile-call', { hasText: 'Déjà en appel' }).waitFor();
  assert.strictEqual(await julie.page.locator('#tile-call').isDisabled(), true);

  await paul.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().state === 'ended', 'appel terminé');
  await julie.page.locator('#tile-call', { hasText: 'Appel vidéo' }).waitFor();
  await mamie.arreterRelais();
});

test('Refuser l\'appel de Mamie : il s\'arrête pour la tablette', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-decline');
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().state === 'declined', 'appel refusé');
  await mamie.arreterRelais();
});

test('Appel vidéo : si le téléphone ne sait pas redresser l\'image, la caméra brute part au bout de 4 s (jamais d\'écran sans image)', async () => {
  const leo = await banc.telephone('Léo');
  const { fid, tab } = await g.familleInstallee(leo, { email: 'leo@exemple.fr', prenom: 'Léo' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'leo@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  // Comme l'iPhone de l'essai du 02/12 : le dessin redressé ne produit aucune image.
  await leo.page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = function () {}; });
  await lancerAppel(leo);
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await leo.page.locator('#call-status').waitFor({ state: 'hidden' });
  const recu = await tablette.imagesRecues(mamie, 10, 20_000);
  assert.ok(recu.images >= 10, `la caméra brute arrive à la tablette (${JSON.stringify(recu)})`);
  await leo.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await leo.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
});

test('Passer en vidéo pendant un appel de Mamie : si le téléphone ne sait pas redresser l\'image, la caméra brute part au bout de 4 s', async () => {
  const leo = await banc.telephone('Léo');
  const { fid, tab } = await g.familleInstallee(leo, { email: 'leo@exemple.fr', prenom: 'Léo' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'leo@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await leo.page.locator('#incoming').waitFor({ state: 'visible' });
  await leo.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await leo.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  // Comme l'iPhone de l'essai du 02/12 : le dessin redressé ne produit aucune image.
  await leo.page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = function () {}; });
  await leo.page.click('#call-video');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  const recu = await tablette.imagesRecues(mamie, 10, 20_000);
  assert.ok(recu.images >= 10, `la caméra brute arrive à la tablette (${JSON.stringify(recu)})`);
  await tablette.raccrocher(mamie, cid);
  await leo.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Appel vidéo, appli passée derrière puis revenue (iPhone) : caméra et micro rallumés, Mamie revoit et réentend', { skip: banc.nonCouvert('webkit', 'caméra et micro coupés puis rouverts : le WebKit de Playwright (Linux, fausse caméra) plante ou coupe lui-même la capture à ce moment, une fois sur deux ; joué dans Chromium seulement, et à refaire sur un vrai iPhone (essais du vendredi, partie A)') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await noterCaptures(julie);
  await lancerAppel(julie);
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  await tablette.mediaVivant(mamie);

  assert.strictEqual(await arrierePlanPuisRetour(julie), 2, 'caméra et micro coupés par le téléphone');
  await julie.page.waitForFunction(() => window.__capturees.filter((t) => t.readyState === 'live').length === 2, null, { timeout: 10_000 })
    .catch(() => assert.fail('caméra et micro pas rallumés au retour'));
  await tablette.mediaVivant(mamie);
  assert.ok(await julie.page.locator('#call').isVisible(), 'l\'appel continue');

  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.strictEqual(await julie.page.evaluate(() => window.__capturees.filter((t) => t.readyState === 'live').length), 0, 'caméra et micro éteints après l\'appel');
  await mamie.arreterRelais();
});

test('Appel de Mamie passé en vidéo, appli passée derrière puis revenue (iPhone) : micro et caméra rallumés', { skip: banc.nonCouvert('webkit', 'caméra et micro coupés puis rouverts : le WebKit de Playwright (Linux, fausse caméra) plante ou coupe lui-même la capture à ce moment, une fois sur deux ; joué dans Chromium seulement, et à refaire sur un vrai iPhone (essais du vendredi, partie A)') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await noterCaptures(julie);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await tablette.mediaVivant(mamie, { image: false });

  // Appel audio : le micro coupé par le téléphone est rallumé au retour.
  assert.strictEqual(await arrierePlanPuisRetour(julie), 1, 'micro coupé par le téléphone');
  await tablette.mediaVivant(mamie, { image: false });

  // Passé en vidéo : caméra et micro coupés, puis rallumés.
  await julie.page.click('#call-video');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  await tablette.mediaVivant(mamie);
  assert.strictEqual(await arrierePlanPuisRetour(julie), 2, 'caméra et micro coupés par le téléphone');
  await tablette.mediaVivant(mamie);

  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await julie.page.waitForFunction(() => window.__capturees.filter((t) => t.readyState === 'live').length === 0, null, { timeout: 5_000 })
    .catch(() => assert.fail('caméra ou micro encore allumés après l\'appel'));
});
