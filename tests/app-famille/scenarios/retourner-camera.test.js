// « Retourner » pendant un appel vidéo (Tanguy, 13/12 : « pouvoir filmer de l'autre côté en vidéo ») et carte
// « Recevoir les appels » qui ne faisait rien (« rien ne se passe sur le tel de ma maman quand je clique »).
//
// Le banc n'a qu'une fausse caméra : on simule un téléphone à deux caméras (liste des caméras à deux entrées, caméra
// du dos = la même fausse caméra) et on note chaque caméra demandée. Ce qui compte : Mamie voit toujours une image
// qui bouge et entend toujours le proche après le changement, le bouton n'existe que là où il sert.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const appelsDe = async (fid, uid) => (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid);

// Téléphone à `n` caméras. dosRefuse : le téléphone n'ouvre pas la caméra du dos (elle est prise par une autre appli).
const cameras = (tel, { n = 2, dosRefuse = false } = {}) => tel.context.addInitScript(({ n, dosRefuse }) => {
  window.__faces = [];
  window.__capturees = [];
  // Sur le prototype : le WebKit de Playwright ne garde pas une fonction posée sur navigator.mediaDevices lui-même.
  if (typeof MediaDevices === 'undefined') return;
  const md = MediaDevices.prototype;
  const vraiGum = md.getUserMedia;
  const vraiEnum = md.enumerateDevices;
  md.enumerateDevices = async function () {
    const autres = (await vraiEnum.call(this)).filter((d) => d.kind !== 'videoinput');
    const cams = [{ deviceId: 'face', kind: 'videoinput', label: 'Caméra de face', groupId: 'a' },
      { deviceId: 'dos', kind: 'videoinput', label: 'Caméra arrière', groupId: 'b' }].slice(0, n);
    return [...autres, ...cams];
  };
  md.getUserMedia = async function (c) {
    const f = c && c.video && c.video.facingMode;
    const exact = f && typeof f === 'object' ? f.exact : null;
    if (c && c.video) window.__faces.push(exact ? `exact:${exact}` : String(f || ''));
    if (exact === 'environment' && (n < 2 || dosRefuse)) {
      const e = new Error('Pas de caméra du dos'); e.name = n < 2 ? 'OverconstrainedError' : 'NotReadableError'; throw e;
    }
    // La fausse caméra du banc n'a pas de « côté » : on la demande sans, comme si c'était l'autre caméra.
    const sans = c && c.video && typeof c.video === 'object' ? { ...c, video: { ...c.video, facingMode: undefined } } : c;
    const flux = await vraiGum.call(this, sans);
    window.__capturees.push(...flux.getTracks());
    return flux;
  };
}, { n, dosRefuse });

async function appelEnCours(nom, opts) {
  const tel = await banc.telephone(nom);
  await cameras(tel, opts);
  const email = `${nom.toLowerCase()}@exemple.fr`;
  const { fid, tab } = await g.familleInstallee(tel, { email, prenom: nom });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === email).id;
  const mamie = await tablette.ouvrir(fid, tab);
  await tel.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await tel.page.click('#tile-call');
  await g.repondre(tel, 'Appeler');
  await tel.page.locator('#call').waitFor({ state: 'visible' });
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await tel.page.locator('#call-status').waitFor({ state: 'hidden' });
  await tablette.mediaVivant(mamie);
  return { tel, mamie, appel };
}

const micros = (tel) => tel.page.evaluate(() => window.__capturees.filter((t) => t.kind === 'audio' && t.readyState === 'live').length);

test('Retourner pendant un appel vidéo : caméra du dos puis de face, Mamie voit et entend toujours', async () => {
  const { tel, mamie, appel } = await appelEnCours('Julie');
  const bouton = tel.page.locator('#call-retourner');
  await bouton.waitFor({ state: 'visible' });
  assert.ok(await tel.page.locator('#call-hangup').isVisible(), 'Raccrocher toujours là');
  assert.strictEqual(await tel.page.evaluate(() => getComputedStyle(document.getElementById('call-local')).transform !== 'none'), true, 'caméra de face : vignette en miroir');

  await bouton.click();
  await tel.page.locator('#call-local.dos').waitFor();
  assert.deepStrictEqual(await tel.page.evaluate(() => window.__faces.slice(-1)), ['exact:environment'], 'caméra du dos demandée');
  assert.strictEqual(await tel.page.evaluate(() => getComputedStyle(document.getElementById('call-local')).transform), 'none', 'caméra du dos : vignette à l\'endroit');
  assert.strictEqual(await bouton.getAttribute('aria-busy'), null, 'le bouton ne reste pas pâle');
  assert.strictEqual(await micros(tel), 1, 'le micro n\'a pas été coupé');
  await tablette.mediaVivant(mamie);

  // Double appui : un seul changement à la fois, et on revient à la caméra de face.
  const avant = await tel.page.evaluate(() => window.__faces.length);
  await g.doubleAppui(tel, '#call-retourner');
  await tel.page.waitForFunction(() => !document.getElementById('call-local').classList.contains('dos'));
  await tel.page.waitForTimeout(800);
  assert.deepStrictEqual(await tel.page.evaluate((a) => window.__faces.slice(a), avant), ['exact:user'], 'une seule caméra rouverte');
  await tablette.mediaVivant(mamie);
  assert.ok(await tel.page.locator('#call').isVisible(), 'l\'appel continue');

  await tel.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await tel.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await tel.page.waitForFunction(() => window.__capturees.every((t) => t.readyState === 'ended'), null, { timeout: 5_000 })
    .catch(() => assert.fail('une caméra ou le micro reste allumé après l\'appel'));
  assert.strictEqual(await tel.page.locator('#call-retourner').isHidden(), true);
  await mamie.arreterRelais();
});

test('Retourner : caméra du dos indisponible, un mot calme et l\'image de face continue', { skip: banc.nonCouvert('webkit', 'la même fausse caméra arrêtée puis rouverte tout de suite : le WebKit de Playwright (Linux) plante, comme pour appels.test.js « appli passée derrière » ; joué dans Chromium, à refaire sur un vrai iPhone') }, async () => {
  const { tel, mamie, appel } = await appelEnCours('Paul', { dosRefuse: true });
  await tel.page.locator('#call-retourner').click();
  await tel.page.locator('#call-status', { hasText: 'L\'autre caméra ne s\'est pas ouverte.' }).waitFor();
  assert.strictEqual(await tel.page.locator('#call-local.dos').count(), 0);
  await tablette.mediaVivant(mamie);
  await tel.page.locator('#call-status').waitFor({ state: 'hidden', timeout: 6_000 });
  await tel.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await mamie.arreterRelais();
});

test('Une seule caméra (ordinateur) : pas de bouton Retourner', async () => {
  const { tel, mamie, appel } = await appelEnCours('Leo', { n: 1 });
  await tel.page.waitForTimeout(1000);
  assert.strictEqual(await tel.page.locator('#call-retourner').isHidden(), true);
  await tel.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await mamie.arreterRelais();
});

test('Appel de Mamie passé en vidéo : Retourner apparaît seulement avec la caméra, et marche', async () => {
  const julie = await banc.telephone('Julie');
  await cameras(julie);
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.strictEqual(await julie.page.locator('#call-retourner').isHidden(), true, 'appel audio : pas de bouton');
  await julie.page.click('#call-video');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  await tablette.mediaVivant(mamie);
  // Pendant « Mamie Emma va vous voir… » (écran crème, sa propre image cachée), pas de bouton.
  assert.strictEqual(await julie.page.locator('#call-retourner').isVisible(), false, 'pas de bouton avant l\'image de Mamie');
  // La tablette allume sa caméra (comme la vraie, sur « answer.video ») : l'écran vidéo s'ouvre, le bouton avec.
  await mamie.page.evaluate(async () => {
    const f = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
    await window.voieVideo.sender.replaceTrack(f.getVideoTracks()[0]);
  });
  await julie.page.locator('#call-retourner').waitFor({ state: 'visible', timeout: 15_000 });
  await julie.page.click('#call-retourner');
  await julie.page.locator('#call-local.dos').waitFor();
  await tablette.mediaVivant(mamie);
  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

// ---------- « Recevoir les appels de … » ----------

// Navigateur où les notifications existent ; `reponse` : ce que donne la question du navigateur et après combien de ms.
async function telephoneNotifs(nom, { reponse, apresMs }) {
  const tel = await banc.telephone(nom);
  await tel.context.route('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js', (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' },
    body: `export async function isSupported() { return true; }
      export function getMessaging() { return {}; }
      export async function getToken() { return 'jeton-web-retourner-${'w'.repeat(40)}'; }`,
  }));
  await tel.context.addInitScript(({ reponse, apresMs }) => {
    window.__demandes = 0;
    class Notif {
      static get permission() { return localStorage.getItem('test.permission') || 'default'; }
      static async requestPermission() {
        window.__demandes++;
        await new Promise((ok) => setTimeout(ok, apresMs));
        if (reponse !== 'default') localStorage.setItem('test.permission', reponse);
        return reponse;
      }
    }
    window.Notification = Notif;
  }, { reponse, apresMs });
  const email = `${nom.toLowerCase()}@exemple.fr`;
  await g.familleInstallee(tel, { email, prenom: nom });
  await tel.page.reload();
  await g.attendreVue(tel, 'view-home', 30_000);
  return tel;
}

test('« Recevoir les appels » : Chrome n\'affiche plus sa question (fermée 3 fois) → la marche à suivre s\'ouvre', async () => {
  // Chrome répond « pas encore » tout de suite, sans rien montrer : avant, le toucher ne faisait rien du tout.
  const tel = await telephoneNotifs('Annie', { reponse: 'default', apresMs: 20 });
  await tel.page.locator('#push-nudge').waitFor({ state: 'visible', timeout: 15_000 });
  await tel.page.click('#push-nudge');
  assert.match(await g.texteFenetre(tel), /Autoriser les notifications[\s\S]*Pour que votre téléphone sonne/);
  assert.doesNotMatch(await g.texteFenetre(tel), /refus/i);
  assert.strictEqual(await tel.page.evaluate(() => window.__demandes), 1);
  await g.repondre(tel, 'Compris');
  assert.ok(await tel.page.locator('#push-nudge').isVisible(), 'la carte reste pour réessayer');
});

test('« Recevoir les appels » : question fermée sans répondre → un mot calme, la carte reste', async () => {
  const tel = await telephoneNotifs('Marc', { reponse: 'default', apresMs: 1500 });
  await tel.page.locator('#push-nudge').waitFor({ state: 'visible', timeout: 15_000 });
  await tel.page.click('#push-nudge');
  await g.toast(tel, 'Notifications pas encore autorisées');
  assert.strictEqual(await tel.page.locator('.dialog-back .dialog').count(), 0, 'pas de fenêtre');
  assert.ok(await tel.page.locator('#push-nudge').isVisible());
});

test('« Recevoir les appels » : bloquées → la marche à suivre (comme avant)', async () => {
  const tel = await telephoneNotifs('Rose', { reponse: 'denied', apresMs: 300 });
  await tel.page.locator('#push-nudge').waitFor({ state: 'visible', timeout: 15_000 });
  await tel.page.click('#push-nudge');
  assert.match(await g.texteFenetre(tel), /Notifications non autorisées/);
  await g.repondre(tel, 'Compris');
});
