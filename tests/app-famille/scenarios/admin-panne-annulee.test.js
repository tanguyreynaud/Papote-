// 5e passe « états de transition » (10/12) : une panne déclarée ne pouvait pas être annulée. La tablette qui remarche
// restait « en panne, retour attendu » pour toujours. ⋮ de la commande « La tablette remarche (annuler la panne) » :
// une question d'abord, « Ne rien changer » ne touche à rien, puis la panne est close et la ligne le dit.
// Fonctions : gestionStock action « annulerPanne » (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur: 1280, hauteur: 900 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  t.context.on('page', (autre) => { if (autre !== t.page) autre.close().catch(() => {}); });
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}

test('admin : « La tablette remarche » demande d\'abord, puis la panne est annulée', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(1);
  await a.afficherCode(tablette);
  await a.installer(paul, tablette);
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', raison: 'panne', motif: 'écran noir' }, a.TANGUY);
  await s.calme();

  const t = await ouvrirAdmin('ordinateur', `#commande/${id}`);
  const p = t.page;
  const capture = async (nom) => { if (process.env.PAPOTE_CAPTURE) { await p.waitForTimeout(600); await p.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/${nom}.png` }); } };
  await p.locator('#dc-corps', { hasText: 'Paul Martin' }).waitFor();
  assert.match(await p.locator('#dc-corps').innerText(), /si elle remarche, ⋮ « La tablette remarche »/);
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  const annulations = () => banc.appels.filter((x) => x.nom === 'gestionStock' && x.data && x.data.action === 'annulerPanne').length;
  const ouvrirMenu = async () => {
    await p.locator('.dialog-back').waitFor({ state: 'detached' }); // la fenêtre d'avant a fini de s'effacer
    const direct = p.locator('#dc-corps .menu-points-direct button', { hasText: 'La tablette remarche' });
    if (await direct.count()) return direct.first();
    await p.locator('[title^="Actions pour la commande"]').first().click();
    return p.locator('.menu-points-liste:not([hidden])').getByText('La tablette remarche (annuler la panne)');
  };

  await capture('panne-1-fiche');
  await (await ouvrirMenu()).click();
  await fenetre.waitFor();
  assert.match(await fenetre.innerText(), /remarche \?/);
  assert.match(await fenetre.innerText(), /Gardez votre tablette/);
  await capture('panne-2-question');
  await fenetre.getByRole('button', { name: 'Ne rien changer' }).click();
  assert.strictEqual(annulations(), 0, 'rien après « Ne rien changer »');

  await (await ouvrirMenu()).click();
  await fenetre.getByRole('button', { name: 'Annuler la panne' }).click();
  await p.waitForFunction(() => /panne annulée le/.test(document.querySelector('#dc-corps').innerText), null, { timeout: 15_000 });
  await s.calme();
  assert.strictEqual(annulations(), 1);
  const c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.remplacement.statut, 'annule');
  assert.strictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'chez-client');
  assert.ok(s.boite.some((m) => m.a === paul.email && m.sujet === 'Gardez votre tablette Papote'));
  await capture('panne-3-apres');
});
