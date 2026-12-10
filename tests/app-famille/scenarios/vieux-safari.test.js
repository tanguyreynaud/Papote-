// Vieux téléphones, 2e passe (10/12) : ce que la 1re passe (vieux Chrome) n'a pas vu.
//   - iPhone 6s, 7 et SE restés en iOS 15 : Safari 15 ne connaît pas form.requestSubmit() (Safari 16). Sur la page du
//     code à 6 chiffres (appli installée sur iPhone), le 6e chiffre tapé ne faisait rien.
//   - Vieux Samsung Internet (16 et avant) ou Chrome d'avant la 93 : pas d'Object.hasOwn. Un lien d'e-mail « ?voir=… »
//     laissait l'appli sur l'écran Papote, sans fin.
//   - iPhone 6 et 5s (iOS 12), Android 4 à 6 : l'appli ne peut pas s'y ouvrir. La page restait sur « On y est presque… ».
//   - Petite mémoire : le téléphone recharge Papote pendant qu'on prend la photo ; au retour, la feuille se rouvrait
//     vide sans un mot. Sur iPhone, la vidéo filmée n'est pas dans Photos : « Galerie » n'était pas le bon conseil.
// Chaque vieux navigateur est joué en retirant ce qu'il n'a pas (vrai vieux navigateur impossible à lancer ici).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;
const mailsA = (email) => s.boite.filter((m) => m.a === email);
async function attendre(f, delai = 10_000) {
  const fin = Date.now() + delai;
  for (;;) {
    if (await f()) return;
    if (Date.now() > fin) throw new Error('délai dépassé');
    await new Promise((r) => setTimeout(r, 100));
  }
}

test('iOS 15 (pas de requestSubmit) : appli installée, le 6e chiffre du code connecte tout seul', async () => {
  const lea = await banc.telephone('Léa (iPhone 7, iOS 15)');
  await lea.context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1', configurable: true });
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
    delete HTMLFormElement.prototype.requestSubmit;
  });
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-login');
  const email = 'lea.ios15@exemple.fr';
  await lea.page.fill('#login-email', email);
  await lea.page.click('#btn-email');
  await g.attendreVue(lea, 'view-code');
  await attendre(() => mailsA(email).length > 0);
  const code = g.codeRecu(email);
  await lea.page.locator('#login-code').pressSequentially(code);
  await g.attendreVue(lea, 'view-moi');
});

test('Vieux Samsung Internet (pas d\'Object.hasOwn) : un lien « ?voir=photos » d\'e-mail ouvre bien les photos', async () => {
  const julie = await banc.telephone('Julie (Samsung Internet 16)', { android: true });
  await julie.context.addInitScript(() => { delete Object.hasOwn; });
  const { fid } = await g.familleInstallee(julie, { email: 'julie.samsung@exemple.fr', prenom: 'Julie' });
  await g.ouvrir(julie, `?famille=${fid}&voir=photos`);
  await g.attendreVue(julie, 'view-photos');
});

test('Téléphone trop ancien (iOS 12, vieil Android) : un mot calme à la place de « On y est presque… » sans fin', async () => {
  const marc = await banc.telephone('Marc (iPhone 6, iOS 12)');
  // Ce que voit ce Safari : il ne comprend ni « ??= » ni « 1_000 » : la sonde et l'appli ne s'exécutent pas.
  await marc.context.route(/\/(index\.html)?(\?.*)?$/, async (r) => {
    if (r.request().resourceType() !== 'document') return r.fallback();
    const rep = await r.fetch();
    const html = (await rep.text()).replace('a ??= 1_000;', 'a ??= 1_000; @@ erreur de syntaxe pour un vieux Safari;');
    return r.fulfill({ response: rep, body: html });
  });
  await marc.context.route(/\/js\/famille\.js/, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: 'let a = 1; a ?= 2;' }));
  await marc.page.goto(`${banc.origine}/`);
  await marc.page.locator('#splash-note').filter({ hasText: 'trop ancien' }).waitFor({ timeout: 5000 });
  assert.match(await marc.page.locator('#splash-note').innerText(), /^Ce téléphone est trop ancien pour Papote\. Mettez-le à jour si c'est possible, ou ouvrez Papote sur un autre téléphone, une tablette ou un ordinateur\.$/);
  assert.strictEqual(await marc.page.locator('#loading .splash-dots').isVisible(), false, 'plus de points qui tournent');
  // Ni « On y est presque… » à 4 s, ni l'écran « pas de connexion » à 8 s, ni rechargement.
  await marc.page.waitForTimeout(9500);
  assert.match(await marc.page.locator('#splash-note').innerText(), /trop ancien/);
  assert.strictEqual(await marc.page.locator('#hors-ligne').isVisible(), false);
  // Les deux erreurs de syntaxe voulues (sonde et appli), et rien d'autre.
  assert.strictEqual(marc.erreurs.length, 2, marc.erreurs.join('\n'));
  // Chromium : « Unexpected token » ; Safari : « Invalid character: '@' » pour la même ligne de la sonde.
  banc.tolerer(marc, /Unexpected token|Invalid or unexpected token|Invalid character/);
});

test('Téléphone récent : la sonde ne gêne pas, l\'appli s\'ouvre', async () => {
  const julie = await banc.telephone('Julie');
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-login');
  assert.strictEqual(await julie.page.evaluate(() => window.__papoteSyntaxe), true);
  assert.strictEqual(await julie.page.evaluate(() => !!window.__papoteTropAncien), false);
});

const UA_IPHONE_16 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
for (const [quoi, fab, iphone, attendu] of [
  ['photo', 'photo', false, /^La photo n'est pas arrivée\. Touchez « Appareil photo » pour la reprendre\.$/],
  ['vidéo (Android)', 'video', false, /^La vidéo filmée n'est pas arrivée \? Touchez « Galerie » pour la retrouver, ou filmez de nouveau\.$/],
  ['vidéo (iPhone)', 'video', true, /^La vidéo filmée n'est pas arrivée\. Touchez « Filmer » pour recommencer\.$/],
]) {
  test(`Petite mémoire : Papote rechargée pendant qu'on prend la ${quoi} : la feuille se rouvre et dit quoi faire`, async () => {
    const julie = await banc.telephone('Julie');
    // Sous Chromium, le banc est un Android : l'iPhone est joué par son agent (sous WebKit, c'est déjà un iPhone).
    if (iphone && !banc.WEBKIT) await julie.context.addInitScript((ua) => Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua, configurable: true }), UA_IPHONE_16);
    if (!iphone && banc.WEBKIT) return; // l'Android est joué sous Chromium
    // L'iPhone joué ici est récent (iOS 16, MediaRecorder depuis iOS 14.5) ; le WebKit de Playwright (Linux) n'a pas
    // MediaRecorder : sans cette ligne, Papote le prend pour un iPhone trop ancien (« trop ancien pour envoyer des
    // vidéos ») et l'appareil photo ne s'ouvre pas. Rien n'est filmé ni préparé dans cet essai.
    if (banc.WEBKIT) await julie.context.addInitScript(() => {
      if (typeof window.MediaRecorder !== 'function') window.MediaRecorder = function MediaRecorder() {};
      if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') HTMLCanvasElement.prototype.captureStream = function () { return new MediaStream(); };
    });
    await g.familleInstallee(julie, { email: `julie.memoire.${fab}${iphone ? '.i' : ''}@exemple.fr`, prenom: 'Julie' });
    const p = julie.page;
    banc.prevoirIncidents(/appli rechargée, feuille d'envoi ouverte/);
    await g.ouvrirTuile(julie, fab === 'photo' ? 'photos' : 'videos');
    await p.click(`.fab[data-add="${fab}"]`);
    await p.locator('#sheet-post').waitFor({ state: 'visible' });
    const choix = p.waitForEvent('filechooser');
    await p.click('#pick-camera');
    await choix;
    // Le téléphone ferme Papote pour faire de la place à l'appareil photo, puis la rouvre.
    await p.waitForTimeout(500);
    await p.reload();
    await p.locator('#sheet-post').waitFor({ state: 'visible', timeout: 15_000 });
    await p.locator('#post-status').waitFor({ state: 'visible' });
    assert.match(await p.locator('#post-status').innerText(), attendu);
    assert.ok(await p.locator('#pick-camera').isVisible(), 'le bouton pour recommencer est là');
    banc.tolerer(julie, /./); // le rechargement coupe les écoutes en cours
  });
}
