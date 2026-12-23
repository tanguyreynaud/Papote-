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

test('Appli Android : la page s\'ouvre une fois, « Autoriser » passe au vert, refus pour de bon = réglages, « Plus tard » revient le lendemain, 3 fois au plus', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.config@exemple.fr', prenom: 'Julie' });

  await dansLAppliAndroid(julie);
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  const page = julie.page.locator('#configurer');
  await page.waitFor({ timeout: 15_000 });
  // Numéro déjà vérifié (familleInstallee) : pas de ligne pour lui.
  assert.strictEqual(await page.locator('[data-ligne="tel"]').count(), 0, 'numéro déjà confirmé : pas de ligne');
  assert.strictEqual(await page.locator('[data-ligne="notifs"]').count(), 1);
  assert.strictEqual(await page.locator('[data-ligne="camera"]').count(), 1);

  // Notifications : la question du téléphone tout de suite, puis la ligne en vert, sans son bouton.
  await page.locator('[data-ligne="notifs"] button').click();
  await page.locator('[data-ligne="notifs"].ok').waitFor({ timeout: 5_000 });
  assert.deepStrictEqual(await julie.page.evaluate(() => window.__appli.demandes), ['notifications']);
  assert.strictEqual(await page.locator('[data-ligne="notifs"] button').count(), 0);

  // Caméra refusée pour de bon : pas de question du téléphone (il ne la pose plus), la fenêtre des réglages.
  await page.locator('[data-ligne="camera"] button').click();
  const fenetre = julie.page.locator('.dialog-back:not(.closing) .dialog');
  await fenetre.waitFor({ timeout: 5_000 });
  assert.match(await fenetre.innerText(), /Ouvrir les réglages de Papote/);
  await g.repondre(julie, 'Annuler');
  assert.ok(!(await julie.page.evaluate(() => window.__appli.demandes)).includes('camera'));

  // Autorisée dans les réglages, retour dans Papote : la ligne passe au vert toute seule.
  await julie.page.evaluate(() => { window.__appli.etats.camera = 'autorise'; });
  await page.locator('[data-ligne="camera"].ok').waitFor({ timeout: 5_000 });

  await page.locator('.configurer-continuer, .configurer-tard').first().click();
  await page.waitFor({ state: 'detached', timeout: 5_000 });

  // Pas deux fois le même jour.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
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
    await page.locator('.configurer-tard').click();
    await page.waitFor({ state: 'detached', timeout: 5_000 });
  }
  await vieillir();
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(2_000);
  assert.strictEqual(await page.count(), 0, 'plus après la 3e fois');
});

test('Navigateur : pas de page « Configurer votre téléphone »', async () => {
  const leo = await banc.telephone('Léo');
  await g.familleInstallee(leo, { email: 'leo.config@exemple.fr', prenom: 'Léo' });
  await leo.page.reload();
  await g.attendreVue(leo, 'view-home', 30_000);
  await leo.page.waitForTimeout(2_000);
  assert.strictEqual(await leo.page.locator('#configurer').count(), 0);
});
