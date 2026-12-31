// Vidéo préparée par le téléphone dans l'appli Android (VideoPrete.java ; ici une fausse appli) : la fenêtre refermée
// pendant la préparation ne la perd pas (relecture du 30/12 : « Gardé pour plus tard » s'affichait et la vidéo était
// annulée), « Annuler » l'arrête, et une vidéo prête survit à la fermeture de l'appli.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const uidDe = async (fid) => (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
async function appliAndroid(t, uid, video) {
  await t.context.addInitScript((uid) => {
    const ua = `${navigator.userAgent} PapoteAndroid/1.2`;
    localStorage.setItem('papote.configure', JSON.stringify({ [uid]: { n: 3, t: Date.now() } })); // « Configurer votre téléphone » déjà vu
    Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
    window.__annulees = 0;
    window.__natif = (detail) => window.dispatchEvent(new CustomEvent('papote-video', { detail: { id: 'v1', ...detail } }));
    window.PapoteAndroid = {
      autorisation: () => 'autorise', demander() {}, reglages() {}, contact() {}, limitePhotos() {}, envoi() {}, version: () => '1.2',
      preparerVideo: () => 'v1', annulerVideo: () => { window.__annulees++; },
    };
  }, uid);
  await t.page.route('**/__natif/video/*', (r) => r.fulfill({ contentType: 'video/mp4', body: video }));
}

test('appli Android : fenêtre refermée pendant la préparation, la vidéo est là au retour, même appli fermée', { skip: banc.nonCouvert('webkit', 'Fichiers de l\'appli Android (WebView) : cette appli n\'existe pas sur iPhone, qui a la sienne (Telechargements.swift)') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const fichier = await g.video({ secondes: 2 });
  await appliAndroid(julie, await uidDe(fid), fichier.buffer);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  await p.setInputFiles('#in-video-gallery', fichier);
  await p.locator('#video-prep').waitFor({ state: 'visible' });
  await p.evaluate(() => window.__natif({ part: 0.3 }));
  await p.goBack(); // fenêtre refermée
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.evaluate(() => window.__natif({ part: 0.6 }));
  assert.strictEqual(await p.evaluate(() => window.__annulees), 0, 'le téléphone continue');
  await p.evaluate(() => window.__natif({ fini: true }));
  await g.toast(julie, 'Votre vidéo est prête');
  await p.waitForTimeout(500);

  await g.ouvrir(julie); // appli fermée puis rouverte
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  await p.locator('#video-review').waitFor({ state: 'visible' });
  await p.click('#btn-send');
  const envoi = await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((x) => x.type === 'video'), 'vidéo');
  assert.ok(envoi);

  // « Annuler » pendant la préparation : le téléphone s'arrête, rien ne revient.
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.locator('.envol').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  await p.click('.fab[data-add="video"]');
  await p.setInputFiles('#in-video-gallery', fichier);
  await p.locator('#video-prep').waitFor({ state: 'visible' });
  await p.click('#post-retirer');
  await g.repondre(julie, 'Ne pas envoyer');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.evaluate(() => window.__natif({ part: 0.5 }));
  assert.strictEqual(await p.evaluate(() => window.__annulees), 1, 'retirée : arrêtée');

  // Format que la page ne sait pas lire : l'image et la durée viennent de la vidéo préparée (31/12). Durée ronde.
  await p.evaluate(() => {
    const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration');
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', { configurable: true, get() { const x = d.get.call(this); return x === Infinity ? 12.3456 : x; } });
  });
  await p.click('.fab[data-add="video"]');
  await p.setInputFiles('#in-video-gallery', { name: 'recente.mp4', mimeType: 'video/mp4', buffer: Buffer.from('illisible ici') });
  await p.locator('#video-prep').waitFor({ state: 'visible' });
  await p.waitForTimeout(500);
  await p.evaluate(() => window.__natif({ fini: true }));
  await g.visible(julie, '#btn-send').waitFor();
  await p.click('#btn-send');
  const recente = await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((x) => x.type === 'video' && x.id !== envoi.id), 'vidéo récente');
  assert.strictEqual(recente.duration, 12);
  assert.match(recente.thumb, /^data:image\/jpeg/);
  await p.locator('.shot-duration', { hasText: /^12 s$/ }).waitFor();
});
