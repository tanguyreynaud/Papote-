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
    try {
      await entrer(t, email, code);
      await g.attendreVue(t, 'view-home', 30_000);
      await t.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 20_000 });
      await g.fermerAccueil(t);
      for (let k = 0; k < 2; k++) {
        etape = 'appel' + k;
        await t.page.click('#tile-call');
        await g.repondre(t, 'Appeler');
        await t.page.waitForFunction(() => { const v = document.getElementById('call-remote'); return v && v.videoWidth > 0 && v.currentTime > 1; }, null, { timeout: 30_000 });
        etape = 'image' + k;
        await t.page.waitForTimeout(9_000);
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
      console.log(`# ZZ ${i} ${crash ? 'PLANTE' : 'AUTRE'} ${etape} ${String(e.message).split('\n')[0]}`);
    }
    await t.context.close().catch(() => {});
  }
  console.log(`# ZZ BILAN bon=${bon} plante=${plante} autre=${autre}`);
});
