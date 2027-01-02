// Tablette perdue, côté admin (31/12) : « Déclarer perdue » sur une tablette encore dans une famille se confirme en tapant
// son numéro (Mamie resterait devant un écran verrouillé), et sa page dit si elle a reçu l'ordre.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

test('admin : « Déclarer perdue » demande le numéro, puis la page dit si la tablette s\'est verrouillée', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(1);
  await a.afficherCode(tablette);
  await a.installer(paul, tablette);
  await s.calme();
  const fiche = () => s.lire(`stock/${tablette.fiche}`);
  const { ref, fid, tabletUid } = await fiche();
  assert.ok(fid);

  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone('ordinateur', { largeur: 1280, hauteur: 900 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html#tablette/${tablette.fiche}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  const p = t.page;
  await p.locator('#dashboard').waitFor({ state: 'visible' });
  const capture = async (nom) => { if (process.env.PAPOTE_CAPTURE) { await p.waitForTimeout(600); await p.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/${nom}.png` }); } };
  await p.locator('#dt-infos', { hasText: 'Carte SIM' }).waitFor();
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  const declarer = async (saisie, texte) => {
    await p.waitForFunction(() => !document.querySelector('.dialog-back'));
    // Un seul menu ⋮ une fois la famille de la tablette chargée : chaque geste est rangé dans son groupe.
    await p.locator('#dt-agir-menu button.menu-points-bouton').click();
    await p.locator('.menu-points-groupe:visible', { hasText: 'La fiche' }).click();
    await p.locator('.menu-points-item:visible', { hasText: 'Déclarer perdue' }).click();
    if (texte) await fenetre.getByText(texte).waitFor();
    await fenetre.locator('input').fill(saisie);
    await capture(`perdue-1-${saisie}`);
    await fenetre.getByRole('button', { name: 'Déclarer perdue' }).click();
  };
  // Version d'avant la 2.99.155 : sortie de sa famille, elle ne lirait plus l'ordre ; la question ne promet rien de plus.
  const version = async (v) => { await s.db.doc(`families/${fid}/members/${tabletUid}`).update({ appVersion: v }); await p.getByText(v).first().waitFor({ state: 'attached' }); };
  await version('2.99.147');
  await declarer('T-998', /Verrouillez-la d'abord/);
  await fenetre.getByText('Ce n\'est pas le bon numéro').waitFor();
  await fenetre.getByRole('button').last().click();
  await version('2.99.155');
  await declarer('T-999', /Elle se verrouille, efface les photos/);
  await fenetre.getByText('Ce n\'est pas le bon numéro').waitFor();
  assert.strictEqual((await fiche()).etat, 'chez-client', 'mauvais numéro : rien n\'est fait');
  await fenetre.getByRole('button').last().click();

  await declarer(ref.toLowerCase());
  await p.locator('#dt-infos', { hasText: 'pas encore reçu, gardez sa carte SIM active' }).waitFor();
  await capture('perdue-2-attend');
  const { etat, revocation } = await fiche();
  assert.strictEqual(etat, 'perdue');
  assert.ok(revocation.ordre.startsWith(`families/${fid}/commands/`));

  // La tablette a suivi l'ordre (tabletteVoleeSuite) : la page donne la date.
  await s.db.doc(`stock/${tablette.fiche}`).update({ 'revocation.suivi': 'done', 'revocation.suiviLe': Date.now() });
  await p.reload();
  await p.locator('#dt-infos', { hasText: /fait le \d/ }).waitFor();
  await capture('perdue-3-fait');
  await p.goto(`${banc.origine}/admin.html#accueil`);
  await p.getByText('1 client dont la tablette est perdue').first().waitFor();
  await capture('perdue-4-a-faire');
});
