// Compte de démonstration d'Apple et de Google Play (30/12) : ouvert d'un clic dans l'admin, puis l'examinateur entre avec
// l'adresse et le code reçus, sans e-mail ni SMS ni tablette. La tablette simulée (web/js/tablette-demo.js) voit ses photos,
// décroche ses appels et répond à Dépanner. Une vraie famille ne charge rien de tout cela.
// Il faut les fonctions du même lot (compte-demo.js) : PAPOTE_FONCTIONS=<dossier functions>. PAPOTE_CAPTURES=<dossier>.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: attendre } = require('node:timers/promises'); // le banc accélère setTimeout
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CAPTURES = process.env.PAPOTE_CAPTURES || null;
const ABSENTES = fs.existsSync(path.join(process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions'), 'compte-demo.js'))
  ? false : 'fonctions sans compte-demo.js (à publier avant l\'appli)';

banc.brancher();

async function capture(t, nom) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(700);
  await t.page.screenshot({ path: path.join(CAPTURES, `${nom}.png`) });
}

async function admin(largeur = 1280) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone('ordinateur', { largeur, hauteur: 900 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html#outils/personnes`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}

async function entrer(t, email, code) {
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-login');
  await t.page.fill('#login-email', email);
  await t.page.click('#btn-email');
  await g.attendreVue(t, 'view-code');
  await t.page.fill('#login-code', code);
  if (await t.page.locator('#view-code').isVisible()) await t.page.click('#btn-code').catch(() => {});
}

test('zz appels', { skip: ABSENTES, timeout: 1500000 }, async () => {
  const tanguy = await admin();
  const carte = tanguy.page.locator('#carte-demo');
  await carte.locator('#demo-etat', { hasText: 'Fermée.' }).waitFor();
  await carte.locator('button', { hasText: 'Ouvrir' }).click();
  const fen = tanguy.page.locator('.dialog', { hasText: 'La démonstration est ouverte' });
  await fen.waitFor({ timeout: 30_000 });
  const [email, code] = await fen.locator('.demo-ligne strong').allInnerTexts();
  await tanguy.page.goto('about:blank');
  const N = Number(process.env.ZZ_TOURS || 12);
  let plante = 0; let bon = 0; let autre = 0;
  for (let i = 0; i < N; i++) {
    const t = await banc.telephone('Examinateur' + i);
    let crash = false; t.page.on('crash', () => { crash = true; });
    let etape = 'entrer';
    if (process.env.ZZ_SUIVI) await t.page.addInitScript(() => {
      const V = window.RTCPeerConnection; window.__pcs = [];
      window.RTCPeerConnection = class extends V { constructor(...x) { super(...x); window.__pcs.push(this); } };
    });
    await t.page.addInitScript((x) => {
      const d = CanvasRenderingContext2D.prototype.drawImage;
      if (x === 'sansvideo' || x === 'sansphoto') CanvasRenderingContext2D.prototype.drawImage = function (i, ...r) {
        const v = i instanceof HTMLVideoElement;
        if (v && x === 'sansvideo') { this.fillStyle = '#' + (Date.now() % 900 + 100); this.fillRect(0, 0, this.canvas.width, this.canvas.height); return undefined; }
        if (!v && x === 'sansphoto' && this.canvas.width === 640 && this.canvas.height === 480) { this.fillStyle = '#' + (Date.now() % 900 + 100); this.fillRect(0, 0, 640, 480); return undefined; }
        return d.call(this, i, ...r);
      };
      const m = /^(\d+)x(\d+)$/.exec(x || '');
      if (m) { const g = MediaDevices.prototype.getUserMedia; MediaDevices.prototype.getUserMedia = function (c) {
        return g.call(this, c.video ? { ...c, video: { ...c.video, width: { ideal: +m[1] }, height: { ideal: +m[2] } } } : c); }; }
    }, process.env.ZZ_X || '');
    try {
      await entrer(t, email, code);
      await g.attendreVue(t, 'view-home', 30_000);
      await t.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 20_000 });
      await g.fermerAccueil(t);
      if (process.env.ZZ_PHOTO) {
        etape = 'photo';
        await g.ouvrirTuile(t, 'photos');
        await t.page.locator('#photos li.shot').nth(2).waitFor();
        await t.page.click('.fab[data-add="photo"]');
        await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
        await t.page.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Essai' }));
        await g.visible(t, '#btn-send').waitFor();
        await t.page.fill('#post-text', 'Essai' + i);
        await t.page.click('#btn-send');
        await t.page.locator('#photos li.shot', { hasText: 'Essai' + i }).locator('.read-badge', { hasText: 'Vu ✓' }).waitFor({ timeout: 25_000 });
        await g.retourAccueil(t);
      }
      await t.page.evaluate(() => {
        window.__ev = []; const v = document.getElementById('call-remote'); const t0 = performance.now();
        for (const e of ['loadedmetadata', 'loadeddata', 'playing', 'resize', 'emptied', 'pause']) v.addEventListener(e, () => window.__ev.push(`${Math.round(performance.now() - t0)} ${e} ${v.videoWidth} ${v.currentTime.toFixed(2)}`));
        const c = document.getElementById('call-status'); new MutationObserver(() => window.__ev.push(`${Math.round(performance.now() - t0)} statut ${c.hidden ? '-' : c.textContent}`)).observe(c, { childList: true, attributes: true });
      });
      for (let k = 0; k < 2; k++) {
        etape = 'appel' + k;
        await t.page.click('#tile-call');
        await g.repondre(t, 'Appeler');
        await t.page.waitForFunction(() => { const v = document.getElementById('call-remote'); return v && v.videoWidth > 0 && v.currentTime > 1; }, null, { timeout: 30_000 });
        etape = 'image' + k;
        if (/image arrive/.test(await t.page.locator('#call-status').innerText())) { await t.page.waitForTimeout(2000); console.log('# ZZ PHRASE ' + JSON.stringify(await t.page.evaluate(() => [window.__ev, document.getElementById('call-status').textContent, document.getElementById('call').className]))); }
        await t.page.waitForTimeout(5_000);
        etape = 'raccrocher' + k;
        await t.page.locator('#call').click({ position: { x: 195, y: 200 } }).catch(() => {});
        await t.page.click('#call-hangup');
        await t.page.locator('#call').waitFor({ state: 'hidden', timeout: 20_000 });
        await t.page.waitForTimeout(1_500);
      }
      bon++;
      console.log(`# ZZ ${i} bon`);
    } catch (e) {
      if (crash) plante++; else autre++;
      if (!crash) console.log('# ZZ DIAG ' + JSON.stringify(await t.page.evaluate(() => window.__ev).catch(String)));
      console.log(`# ZZ ${i} ${crash ? 'PLANTE' : 'AUTRE'} ${etape} ${String(e.message).split('\n')[0]}`);
    }
    await t.context.close().catch(() => {});
  }
  console.log(`# ZZ BILAN bon=${bon} plante=${plante} autre=${autre}`);
});
