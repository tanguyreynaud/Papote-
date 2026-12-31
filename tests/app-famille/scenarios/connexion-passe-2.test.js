// 2e passe connexion et première ouverture (31/12) : code par e-mail repris (appli Android fermée pendant qu'on lisait
// l'e-mail, flèche touchée), réseau coupé au moment du code, sortie de l'attente, double toucher, deux demandes.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;

const appliAndroid = (t) => t.context.addInitScript(() => {
  const u = `${navigator.userAgent} PapoteAndroid/1.2`;
  Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => u, configurable: true });
});
async function doubleToucher(p, sel, ecart) {
  const r = await p.locator(sel).boundingBox();
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  await p.mouse.click(x, y);
  await p.waitForTimeout(ecart);
  await p.mouse.click(x, y);
}

test('Appli Android, code par e-mail : appli rouverte = la page du code ; flèche puis « Taper le code reçu » ; réseau coupé : le code reste', async () => {
  const paul = await banc.telephone('Paul');
  await appliAndroid(paul);
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  const p = paul.page;
  await p.fill('#login-email', 'paul.code@exemple.fr');
  await p.click('#btn-email');
  await g.attendreVue(paul, 'view-code');
  assert.match(await p.locator('#code-renvoyer').innerText(), /^Renvoyer \(\d+ s\)$/);
  await p.goto(`${banc.origine}/`);
  await g.attendreVue(paul, 'view-code');
  assert.match(await p.locator('#code-envoye').innerText(), /paul\.code@exemple\.fr/);

  await p.click('#code-retour');
  await g.attendreVue(paul, 'view-login');
  assert.strictEqual(await p.inputValue('#login-email'), 'paul.code@exemple.fr');
  assert.strictEqual(await p.locator('#btn-email').innerText(), 'Taper le code reçu');
  await p.fill('#login-email', 'autre@exemple.fr');
  assert.strictEqual(await p.locator('#btn-email').innerText(), 'Recevoir le code', 'autre adresse : un nouveau code');
  await p.fill('#login-email', 'paul.code@exemple.fr');
  const envois = banc.appels.filter((a) => a.nom === 'lienConnexion').length;
  await p.click('#btn-email');
  await g.attendreVue(paul, 'view-code');
  assert.strictEqual(banc.appels.filter((a) => a.nom === 'lienConnexion').length, envois, 'aucun e-mail de plus');

  const code = g.codeRecu('paul.code@exemple.fr');
  await p.context().setOffline(true);
  await p.fill('#login-code', code);
  await p.locator('#code-error', { hasText: 'connexion internet' }).waitFor();
  assert.strictEqual(await p.inputValue('#login-code'), code, 'rien à retaper');
  await p.context().setOffline(false);
  await p.click('#btn-code');
  await g.attendreVue(paul, 'view-moi');
  banc.tolerer(paul, /FirebaseError: internal|ERR_INTERNET_DISCONNECTED/);
});

test('Double toucher : le 2e ne touche pas le bouton de la page suivante ; la flèche, elle, recule de deux pages', async () => {
  const lea = await banc.telephone('Léa');
  await g.ouvrir(lea);
  await g.seConnecter(lea, 'lea.double@exemple.fr');
  await g.moiPage(lea, 'prenom');
  const p = lea.page;
  await p.fill('#moi-prenom', 'Léa');
  await p.waitForTimeout(600);
  await doubleToucher(p, '#moi-suite', 200);
  await p.waitForTimeout(500);
  assert.ok(await p.locator('[data-moi="photo"]').isVisible());
  assert.strictEqual(await p.locator('.dialog-back').count(), 0, 'pas de « Appareil photo / Galerie » toute seule');
  await doubleToucher(p, '#moi-sans', 200);
  await p.waitForTimeout(500);
  assert.ok(await p.locator('[data-moi="tel"]').isVisible());
  assert.strictEqual(await p.locator('.dialog-back').count(), 0, 'pas de « Continuer sans numéro ? » toute seule');
  await doubleToucher(p, '#moi-retour', 200);
  await g.moiPage(lea, 'prenom');
});

test('En attente : « Ce n\'est pas la bonne famille ? » puis la flèche ramènent à l\'attente ; deux demandes : la dernière ouvre la famille', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const marc = await banc.telephone('Marc');
  await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme', suite: `?code=${code}&pour=Mamie%20Emma` });
  await g.attendreVue(marc, 'view-join');
  await marc.page.click('#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');
  await marc.page.waitForTimeout(600);
  await doubleToucher(marc.page, '.pending-sortie', 200);
  await g.attendreVue(marc, 'view-join');
  await marc.page.waitForTimeout(500);
  assert.strictEqual(await marc.page.locator('.dialog-back').count(), 0, 'pas de « Supprimer votre compte ? »');
  await marc.page.click('#btn-join-back');
  await g.attendreVue(marc, 'view-pending');

  // Une demande plus ancienne, dans une autre famille (mauvais code) : c'est la réponse de la dernière qui compte.
  const { id: uid, ...fiche } = (await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Marc');
  await s.db.doc('families/aaa-autre').set({ name: 'Papi Louis', code: 'ZZZZ2222', createdBy: 'x' });
  await s.db.doc(`families/aaa-autre/members/${uid}`).set({ ...fiche, joinedAt: s.Timestamp.fromMillis(Date.now() - 3_600_000) });
  await marc.page.goto(`${banc.origine}/`);
  await g.attendreVue(marc, 'view-pending');
  await s.db.doc(`families/${fid}/members/${uid}`).update({ status: 'active' });
  await g.attendreVue(marc, 'view-home');
});
