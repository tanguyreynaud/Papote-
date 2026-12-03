// Chaque marche à suivre suit le VRAI navigateur (Tanguy, 03/12). Ici, ce qui n'est ni l'installation
// (installer-navigateurs) ni la caméra, le micro et les notifications (autorisations) :
// - lien d'invitation touché dans Messenger, Facebook ou Instagram : la page s'ouvre à l'intérieur de cette appli, où
//   Google refuse de connecter un compte (page d'erreur en anglais). Papote le dit avant, avec les deux chemins qui
//   marchent ; dans un vrai navigateur, rien ne change ;
// - fiche contact de la tablette sur Android : le fichier téléchargé ne se retrouve pas au même endroit dans Chrome,
//   Samsung Internet et Firefox.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const capture = async (p, nom) => { if (!process.env.PAPOTE_CAPTURES) return; await p.waitForTimeout(500); await p.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, `${nom}.png`) }); };

const UA = {
  messengerIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerLiteForiOS;FBAV/485.0.0;FBDV/iPhone15,2]',
  instagramAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.52.192 Android',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
};

// Le téléphone se présente comme ce navigateur, dès le chargement de la page ; chaque appel à Google est noté.
async function seFairePasserPour(t, ua) {
  await t.context.addInitScript((agent) => {
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => agent, configurable: true });
  }, ua);
}

for (const [nom, cle, nav] of [['Messenger sur iPhone', 'messengerIphone', 'Safari'], ['Instagram sur Android', 'instagramAndroid', 'Chrome']]) {
  test(`« Continuer avec Google » dans ${nom} : Papote explique, Google n'est pas appelé`, async () => {
    const t = await banc.telephone('Lea');
    await seFairePasserPour(t, UA[cle]);
    // Un compte Google prêt : si l'app appelait Google, elle entrerait et le test le verrait.
    await t.context.addInitScript(() => { globalThis.__papoteGoogle = { email: 'lea.messenger@exemple.fr', nom: 'Léa' }; });
    await g.ouvrir(t);
    await g.attendreVue(t, 'view-login');
    await t.page.locator('#btn-google').click();
    const txt = await g.texteFenetre(t);
    await capture(t.page, `google-${cle}`);
    assert.match(txt, /Connexion avec Google/);
    assert.match(txt, /ouverte dans une autre appli : Google ne s'y connecte pas/);
    assert.match(txt, /Le plus simple : le lien par e[-\u2011]mail/);
    assert.match(txt, new RegExp(`Ou copiez le lien, puis ouvrez ${nav}`));
    assert.doesNotMatch(txt, /refus/i);
    // « Fermer » : on reste sur la connexion, le lien par e-mail est là, personne n'est entré.
    await g.repondre(t, 'Fermer');
    assert.strictEqual(await g.vue(t), 'view-login');
    assert.ok(await t.page.locator('#login-email').isVisible());
    // « Copier le lien » : le lien de la page (l'invitation y reste), et un mot qui dit où le coller.
    await t.context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await t.page.locator('#btn-google').click();
    await g.texteFenetre(t);
    await g.repondre(t, 'Copier le lien');
    if (!banc.WEBKIT) {
      await g.toast(t, `Lien copié. Collez-le dans ${nav}.`);
      assert.strictEqual(await t.page.evaluate(() => navigator.clipboard.readText()), await t.page.evaluate(() => location.href));
    }
    assert.strictEqual(await g.vue(t), 'view-login', 'toujours sur la connexion');
  });
}

test('« Continuer avec Google » dans un vrai navigateur : aucune fenêtre Papote, on entre', async () => {
  const t = await banc.telephone('Marc');
  await t.context.addInitScript(() => { globalThis.__papoteGoogle = { email: 'marc.navigateur@exemple.fr', nom: 'Marc' }; });
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-login');
  await t.page.locator('#btn-google').click();
  await t.page.locator('#view-login').waitFor({ state: 'hidden', timeout: 20_000 });
  assert.strictEqual(await t.page.locator('.dialog-back:not(.closing) .dialog-que-faire').count(), 0);
});

test('Fiche contact sur Android : les étapes de Chrome, de Samsung Internet et de Firefox', async () => {
  const t = await banc.telephone('Julie');
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-login');
  const etapes = async (nav) => {
    await t.page.evaluate((n) => { import('./js/ui.js').then((ui) => ui.etapesFicheContact('Mamie Emma', 'Mamie Emma.vcf', n)); }, nav);
    const txt = await g.texteFenetre(t);
    await capture(t.page, `contact-${nav.toLowerCase().replace(/\s/g, '-')}`);
    await g.repondre(t, 'Compris');
    await t.page.locator('.dialog-back').waitFor({ state: 'detached' });
    return txt;
  };
  // Les guillemets tiennent à leur mot par une espace insécable (ui.js) : \s accepte les deux espaces.
  const chrome = await etapes('Chrome');
  assert.match(chrome, /Ouvrez vos notifications/);
  assert.match(chrome, /l'appli «\sFichiers\s»/);
  const samsung = await etapes('Samsung Internet');
  assert.match(samsung, /Ouvrez vos notifications/);
  assert.match(samsung, /l'appli «\sMes fichiers\s»/);
  const firefox = await etapes('Firefox');
  assert.match(firefox, /Touchez «\sOuvrir\s», en bas de l'écran/);
  assert.match(firefox, /Menu ⋮ de Firefox/);
  assert.match(firefox, /«\sTéléchargements\s», et touchez «\sMamie Emma\.vcf\s»/);
  assert.doesNotMatch(firefox, /notifications/);
  for (const txt of [chrome, samsung, firefox]) assert.match(txt, /Choisissez Contacts/);
});
