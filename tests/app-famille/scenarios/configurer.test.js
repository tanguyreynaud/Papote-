// « Configurer votre téléphone » (Tanguy, 23/12) : dans l'appli Android (ici, une fausse appli qui pose
// window.PapoteAndroid comme Ouverture.java), une fois par téléphone, juste après la connexion. Seulement ce qui
// reste à faire ; « Autoriser » pose la question du téléphone et la ligne passe au vert ; refusée pour de bon :
// la fenêtre « Ouvrir les réglages de Papote » ; « Plus tard » laisse entrer ; la page revient le lendemain, 3 fois au plus.
// Dans le navigateur, rien ne change.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

async function dansLAppliAndroid(t, { notifications = 'a-demander', camera = 'bloque' } = {}) {
  await t.context.addInitScript(({ notifications, camera }) => {
    const etats = { notifications, camera, micro: camera };
    window.__appli = { etats, demandes: [], reglages: 0 };
    const ua = `${navigator.userAgent} PapoteAndroid/1.2`;
    Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
    window.PapoteAndroid = {
      autorisation: (q) => etats[q] || 'a-demander',
      demander: (q) => {
        window.__appli.demandes.push(q);
        setTimeout(() => {
          etats[q] = 'autorise';
          window.dispatchEvent(new CustomEvent('papote-autorisation', { detail: { quoi: q, etat: 'autorise' } }));
        }, 100);
      },
      reglages: () => { window.__appli.reglages++; },
      contact: () => {}, limitePhotos: () => {}, envoi: () => {}, version: () => '1.2',
    };
  }, { notifications, camera });
}

test('Appli Android : une étape par écran, « Autoriser » coche et passe à la suivante, refus pour de bon = réglages, « Plus tard » revient le lendemain, 3 fois au plus', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.config@exemple.fr', prenom: 'Julie' });

  await dansLAppliAndroid(julie);
  await g.rechargerAccueil(julie, 30_000);
  const page = julie.page.locator('#configurer');
  await page.waitFor({ timeout: 15_000 });
  // Numéro déjà vérifié (familleInstallee) : pas d'étape pour lui. Une étape par écran, la première = notifications.
  assert.strictEqual(await page.getAttribute('data-etape'), 'notifs');
  const etapes = await page.locator('.configurer-points i').count();
  assert.ok(etapes >= 2 && etapes <= 3, `notifications, caméra (et contact) : ${etapes}`);

  // Notifications : la question du téléphone tout de suite, la coche verte, puis l'étape suivante toute seule.
  await page.locator('.configurer-action').click();
  await page.locator('.configurer-action.fait').waitFor({ timeout: 5_000 });
  // La page se relit pendant que l'étape s'efface : l'étape faite n'est pas comptée deux fois (29/12, la caméra était
  // sautée et son bouton ne répondait pas, une fois sur dix environ).
  await julie.page.evaluate(() => {
    const m = setInterval(() => document.dispatchEvent(new Event('visibilitychange')), 20);
    setTimeout(() => clearInterval(m), 1500);
  });
  await julie.page.waitForFunction(() => document.querySelector('#configurer')?.dataset.etape === 'camera', null, { timeout: 5_000 });
  assert.deepStrictEqual(await julie.page.evaluate(() => window.__appli.demandes), ['notifications']);
  assert.strictEqual(await page.locator('.configurer-points i.fait').count(), 1);

  // Caméra refusée pour de bon : pas de question du téléphone (il ne la pose plus), la fenêtre des réglages.
  await page.locator('.configurer-action').click();
  const fenetre = julie.page.locator('.dialog-back:not(.closing) .dialog');
  await fenetre.waitFor({ timeout: 5_000 });
  assert.match(await fenetre.innerText(), /Ouvrir les réglages de Papote/);
  await g.repondre(julie, 'Annuler');
  assert.ok(!(await julie.page.evaluate(() => window.__appli.demandes)).includes('camera'));
  assert.strictEqual(await page.getAttribute('data-etape'), 'camera', 'refusée : on reste sur l\'étape');

  // Autorisée dans les réglages, retour dans Papote : coche verte et étape suivante, toutes seules.
  await julie.page.evaluate(() => { window.__appli.etats.camera = 'autorise'; });
  await julie.page.waitForFunction(() => document.querySelector('#configurer')?.dataset.etape !== 'camera', null, { timeout: 6_000 });
  if (await page.getAttribute('data-etape') === 'fin') {
    assert.match(await page.locator('h1').innerText(), /Tout\s*est\s*prêt/);
    await page.locator('.configurer-action').click();
  } else {
    // Le numéro du proche : « Déjà fait » à la place de « Plus tard », puis « Tout est prêt ! ».
    assert.strictEqual(await page.getAttribute('data-etape'), 'contact');
    assert.strictEqual((await page.locator('.configurer-tard').innerText()).trim(), 'Déjà fait');
    await page.locator('.configurer-tard').click();
    await julie.page.waitForFunction(() => document.querySelector('#configurer')?.dataset.etape === 'fin', null, { timeout: 5_000 });
    await page.locator('.configurer-action').click();
  }
  await page.waitFor({ state: 'detached', timeout: 5_000 });

  // Pas deux fois le même jour.
  await g.rechargerAccueil(julie, 30_000);
  await julie.page.waitForTimeout(2_000);
  assert.strictEqual(await page.count(), 0, 'la page ne revient pas le même jour');

  // Le lendemain, s'il reste quelque chose à faire, elle revient (trois fois en tout).
  const vieillir = () => julie.page.evaluate(() => {
    const v = JSON.parse(localStorage.getItem('papote.configure'));
    for (const k of Object.keys(v)) v[k].t -= 21 * 3600 * 1000;
    localStorage.setItem('papote.configure', JSON.stringify(v));
  });
  for (const fois of [2, 3]) {
    await vieillir();
    await julie.page.reload();
    await page.waitFor({ timeout: 30_000 });
    // « Plus tard » passe d'étape en étape, la dernière ferme la page.
    for (let i = 0; i < 6 && await page.count(); i++) {
      const fin = await julie.page.locator('#configurer[data-etape="fin"]').count();
      await page.locator(fin ? '.configurer-action' : '.configurer-tard').click();
      await julie.page.waitForTimeout(1200);
    }
    await page.waitFor({ state: 'detached', timeout: 5_000 });
  }
  await vieillir();
  await g.rechargerAccueil(julie, 30_000);
  await julie.page.waitForTimeout(2_000);
  assert.strictEqual(await page.count(), 0, 'plus après la 3e fois');
});

test('Navigateur : pas de page « Configurer votre téléphone »', async () => {
  const leo = await banc.telephone('Léo');
  await g.familleInstallee(leo, { email: 'leo.config@exemple.fr', prenom: 'Léo' });
  await g.rechargerAccueil(leo, 30_000);
  await leo.page.waitForTimeout(2_000);
  assert.strictEqual(await leo.page.locator('#configurer').count(), 0);
});

// Pixel de Tanguy (23/12) : la WebView de l'appli (« ; wv) ») était prise pour Messenger : carte « Pour rester
// connecté », lien par e-mail qui s'ouvrait dans Chrome. Dans l'appli : pas de carte, pas de Google, un code à 6 chiffres.
test('Appli Android, connexion : ni carte « autre appli » ni Google, un code à 6 chiffres ; Messenger : la carte, puis « ou »', async () => {
  const ua = 'Mozilla/5.0 (Linux; Android 16; Pixel 9a; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36';
  const avecUa = (t, u) => t.context.addInitScript((u) => {
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => u, configurable: true });
  }, u);

  const paul = await banc.telephone('Paul');
  await avecUa(paul, `${ua} PapoteAndroid/1.2`);
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  assert.ok(await paul.page.locator('#login-autre-appli').isHidden(), 'pas de carte « Pour rester connecté »');
  assert.ok(await paul.page.locator('#login-autre-appli-ou').isHidden());
  assert.ok(await paul.page.locator('#btn-google').isHidden(), 'Google refuse les WebView');
  assert.ok(await paul.page.locator('#login-install').isHidden(), 'déjà dans l\'appli : rien à installer');
  await paul.page.waitForTimeout(600); // fondu d'arrivée fini, pour la capture
  if (process.env.CAPTURES) await paul.page.screenshot({ path: `${process.env.CAPTURES}/appli-connexion.png` });
  await paul.page.fill('#login-email', 'paul.appli@exemple.fr');
  await paul.page.click('#btn-email');
  await g.attendreVue(paul, 'view-code');
  await paul.page.waitForTimeout(600);
  if (process.env.CAPTURES) await paul.page.screenshot({ path: `${process.env.CAPTURES}/appli-code.png` });

  const zoe = await banc.telephone('Zoé');
  await avecUa(zoe, `${ua} [FB_IAB/Orca-Android;FBAV/450.0]`);
  await g.ouvrir(zoe);
  await g.attendreVue(zoe, 'view-login');
  assert.match(await zoe.page.locator('#login-autre-appli').innerText(), /Pour rester connecté/);
  assert.ok(await zoe.page.locator('#login-autre-appli-ou').isVisible(), '« ou » entre la carte et le lien par e-mail');
  await zoe.page.waitForTimeout(600);
  if (process.env.CAPTURES) await zoe.page.screenshot({ path: `${process.env.CAPTURES}/messenger-connexion.png` });
});

// Relecture 24/12 (A8) : une notification touchée pendant que l'appli est ouverte ne recharge plus la page (qui
// coupait l'appel en cours) ; l'appli native passe l'adresse à window.papoteOuvrir. Non : l'appli recharge.
test('Applis : window.papoteOuvrir fait ce que dit la notification sans recharger ; lien de connexion = non', async () => {
  const lou = await banc.telephone('Lou');
  await g.familleInstallee(lou, { email: 'lou.ouvrir@exemple.fr', prenom: 'Lou' });
  await g.fermerAccueil(lou);
  await lou.page.evaluate(() => { window.__pasRechargee = true; });
  assert.strictEqual(await lou.page.evaluate(() => window.papoteOuvrir('/?voir=membres')), true);
  assert.strictEqual(await lou.page.evaluate(() => window.papoteOuvrir('https://app.mapapote.fr.exemple/?voir=membres')), false, 'autre site');
  assert.strictEqual(await lou.page.evaluate(() => window.papoteOuvrir('/?lien=1&adresse=lou%40exemple.fr')), false, 'connexion par lien : rechargement');
  assert.strictEqual(await lou.page.evaluate(() => window.papoteOuvrir('/?abonnement=ok')), false, 'retour de paiement : rechargement');
  assert.strictEqual(await lou.page.evaluate(() => window.papoteOuvrir('/')), false);
  assert.strictEqual(await lou.page.evaluate(() => window.__pasRechargee), true, 'la page n\'a pas été rechargée');
});

// iPhone : avant la question d'iOS, une page avec un seul bouton « Continuer », ni « Autoriser » ni sortie (règle d'Apple,
// Human Interface Guidelines, « Pre-alert screens »). Non répondu à iOS : étape suivante, jamais coincé.
async function dansLAppliIphone(t, reponses) {
  await t.context.addInitScript((reponses) => {
    window.__demandes = [];
    window.PapoteiOS = { jeton: '', notifs: 'a-demander', camera: 'a-demander', micro: 'a-demander', version: '1.0' };
    Object.defineProperty(navigator, 'standalone', { get: () => true, configurable: true });
    window.webkit = { messageHandlers: { papote: { postMessage: (m) => {
      window.__demandes.push(m.action);
      const r = reponses[m.action];
      if (r) setTimeout(() => { Object.assign(window.PapoteiOS, r); window.dispatchEvent(new CustomEvent('papote-ios', { detail: { ...window.PapoteiOS } })); }, 300);
    } } } };
  }, reponses);
}
test('Appli iPhone : « Continuer » seul avant la question d\'iOS ; « Ne pas autoriser » passe à la suite', async () => {
  const lea = await banc.telephone('Léa');
  await g.familleInstallee(lea, { email: 'lea.config@exemple.fr', prenom: 'Léa' });
  await dansLAppliIphone(lea, { notifications: { notifs: 'refusees' }, camera: { camera: 'autorisees', micro: 'autorisees' } });
  await g.rechargerAccueil(lea, 30_000);
  const page = lea.page.locator('#configurer');
  await page.waitFor({ timeout: 15_000 });
  const boutons = () => page.locator('button:visible').allInnerTexts();
  assert.strictEqual(await page.getAttribute('data-etape'), 'notifs');
  assert.deepStrictEqual(await boutons(), ['Continuer']);
  if (process.env.PAPOTE_CAPTURES) { await lea.page.waitForTimeout(3500); await lea.page.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/iphone-notifs.png` }); }
  await page.locator('.configurer-action').click();
  await lea.page.waitForFunction(() => document.querySelector('#configurer')?.dataset.etape === 'camera', null, { timeout: 5_000 });
  assert.deepStrictEqual(await boutons(), ['Continuer']);
  if (process.env.PAPOTE_CAPTURES) { await lea.page.waitForTimeout(3500); await lea.page.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/iphone-camera.png` }); }
  await page.locator('.configurer-action').click();
  await lea.page.waitForFunction(() => document.querySelector('#configurer')?.dataset.etape !== 'camera', null, { timeout: 6_000 });
});
