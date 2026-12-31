// Lecteur d'écran, clavier d'ordinateur et petits écrans (relecture du 25/12) : une fenêtre ouverte prend la main et la
// rend, le message du bas est annoncé et ne couvre jamais « Appeler », l'adresse et le nom restent lisibles en petit.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const ouMain = (p, sel) => p.evaluate((s) => !!document.querySelector(s)?.contains(document.activeElement), sel);
const pageInerte = (p) => p.evaluate(() => [document.querySelector('main').inert, document.querySelector('nav').inert]);

test('Clavier et lecteur d\'écran : la feuille et la question prennent la main, Tab y reste, Échap ferme, la main revient', async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 780 });
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.retourAccueil(julie);

  // « Envoyer une photo ».
  await p.locator('#photo-nudge').focus();
  await p.keyboard.press('Enter');
  const feuille = p.getByRole('dialog', { name: /Envoyer une photo/ });
  await feuille.waitFor();
  assert.ok(await ouMain(p, '#sheet-post'), 'la main est dans la feuille');
  assert.deepStrictEqual(await pageInerte(p), [true, true], 'la page derrière ne se lit plus');
  for (let i = 0; i < 12; i++) {
    await p.keyboard.press(i < 8 ? 'Tab' : 'Shift+Tab');
    assert.ok(await ouMain(p, '#sheet-post'), `Tab n° ${i + 1} : toujours dans la feuille`);
  }
  await p.keyboard.press('Escape');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  assert.deepStrictEqual(await pageInerte(p), [false, false], 'la page revient');
  assert.ok(await ouMain(p, '#photo-nudge'), 'la main revient au bouton');
  assert.ok(await p.locator('#view-home').isVisible(), 'toujours sur l\'accueil');

  // La question de l'appel.
  await p.locator('#tile-call').focus();
  await p.keyboard.press('Enter');
  const question = p.getByRole('alertdialog', { name: /Appeler Mamie Emma/ });
  await question.waitFor();
  for (let i = 0; i < 5; i++) {
    await p.keyboard.press('Tab');
    assert.ok(await ouMain(p, '.dialog-back:not(.closing)'), `Tab n° ${i + 1} : toujours dans la question`);
  }
  await p.keyboard.press('Escape');
  await question.waitFor({ state: 'detached' });
  assert.deepStrictEqual(await pageInerte(p), [false, false]);
  assert.ok(await ouMain(p, '#tile-call'), 'la main revient sur « Appel vidéo »');

  // Une question par-dessus une feuille : Échap ferme la question seule, puis la feuille.
  await p.click('#photo-nudge');
  await p.locator('#sheet-post').waitFor();
  await p.evaluate(async () => { const { notice } = await import('/js/ui.js'); notice('Essai de message.'); });
  await p.locator('.dialog-back:not(.closing)').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.dialog-back').waitFor({ state: 'detached' });
  assert.ok(await p.locator('#sheet-post').isVisible(), 'la feuille reste');
  assert.deepStrictEqual(await pageInerte(p), [true, true], 'la page reste derrière la feuille');
  await p.keyboard.press('Escape');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  assert.deepStrictEqual(await pageInerte(p), [false, false]);
});

test('Petit téléphone : message du bas annoncé puis effacé par la question, adresse et nom lisibles en entier', async () => {
  const julie = await banc.telephone('Julie', { largeur: 320, hauteur: 568 });
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;

  await g.ouvrirTuile(julie, 'messages');
  await p.fill('#message-text', 'Coucou Mamie');
  await p.click('#btn-message');
  const carte = p.locator('#messages .msg:not(.en-route)');
  await carte.waitFor();
  await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))).then(() => true)); // la bulle a fini de monter
  await p.setViewportSize({ width: 277, height: 490 });
  const nom = await carte.locator('.msg-qui strong').evaluate((e) => ({ vu: e.clientWidth, entier: e.scrollWidth }));
  assert.ok(nom.vu >= nom.entier && nom.vu > 20, `« Vous » lisible en entier (${JSON.stringify(nom)})`);
  const bord = (sel) => carte.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), haut: Math.round(r.top), bas: Math.round(r.bottom) }; });
  const [texte, etat] = [await bord('.msg-texte'), await bord('.msg-vu')];
  assert.ok(Math.abs(etat.x - texte.x) <= 1 && etat.haut >= texte.bas, `« Envoyé, pas vu » sous le message, au même bord (${JSON.stringify({ texte, etat })})`);
  await p.setViewportSize({ width: 320, height: 568 });
  await g.retourAccueil(julie);

  // Un petit mot à l'écran, puis la question de l'appel : le mot s'efface.
  await p.click('#photo-nudge');
  await p.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'Jardin', nom: 'j.jpg' })]);
  await p.click('#btn-send');
  await p.getByRole('status').filter({ hasText: /Photo envoyée/ }).waitFor({ timeout: 30_000 });
  await p.click('#tile-call');
  await p.locator('.dialog-back:not(.closing)').waitFor();
  assert.strictEqual(await p.locator('#toast').getAttribute('hidden'), '', 'le petit mot s\'est effacé');
  await g.repondre(julie, 'Annuler');

  await p.click('#tile-invite');
  const champ = p.getByRole('textbox', { name: 'Adresse e-mail' });
  await champ.waitFor();
  const c = await champ.boundingBox();
  const b = await p.locator('#form-invite button').boundingBox();
  assert.ok(b.y >= c.y + c.height && c.width > 220, `champ entier, bouton dessous (${JSON.stringify({ c, b })})`);
  if (process.env.PAPOTE_IMAGES) await p.screenshot({ path: `${process.env.PAPOTE_IMAGES}/acces-inviter-320.png` });
});
