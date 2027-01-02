// Première connexion des autres proches, 4e passe (01/01) : Mamie appelle pendant qu'une demande part, « Retour » touché
// pendant l'envoi, deux onglets, code déjà servi qui restait dans la case.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();
const { s } = banc;

const famille = async (fid, code, nom) => {
  await s.db.doc(`families/${fid}`).set({ name: nom, code, createdBy: 'x' });
  await s.db.doc(`invites/${code}`).set({ fid, createdBy: 'x' });
};
const rejoindre = (t) => t.page.click('#form-join button[type=submit]');
const revenir = (t) => t.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
// Réseau lent : chaque réponse met une seconde.
async function reseauLent(t) {
  if (banc.WEBKIT) { // pas de CDP : chaque réponse de l'émulateur est retenue de la même durée
    await t.context.route(/(127\.0\.0\.1|localhost):\d+\/(v1|google\.firestore|demo-papote)/, async (r) => { await new Promise((x) => { setTimeout(x, 900); }); return r.fallback().catch(() => {}); });
    return;
  }
  const c = await t.context.newCDPSession(t.page);
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 900, downloadThroughput: -1, uploadThroughput: -1 });
}
const ouvrirRejoindre = async (t) => {
  await t.page.evaluate(() => document.querySelector('[data-action="other-family"]').click());
  await g.attendreVue(t, 'view-join');
};

test('Mamie appelle pendant que la demande pour une autre famille part : rien ne couvre l\'appel, la réponse se dit après', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await famille('fa1', 'AAAA2222', 'Papi Jean');
  await ouvrirRejoindre(julie);
  await julie.page.fill('#join-code', 'AAAA2222');
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor();
  // La demande touchée juste avant que ça sonne répond pendant la sonnerie : la famille n'est pas rouverte.
  await julie.page.evaluate(() => {
    window.__recharge = false;
    new MutationObserver(() => { if (!document.getElementById('loading').hidden) window.__recharge = true; })
      .observe(document.getElementById('loading'), { attributes: true });
    document.getElementById('form-join').requestSubmit();
  });
  await g.attendreVue(julie, 'view-home');
  assert.ok(await julie.page.locator('#incoming').isVisible(), 'ça sonne toujours');
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor({ timeout: 20_000 });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await g.fenetresOuvertes(julie), 0, 'aucune fenêtre sur l\'appel');
  await julie.page.click('#call-hangup');
  await julie.page.locator('.dialog-back', { hasText: 'Demande envoyée' }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await julie.page.evaluate(() => window.__recharge), false);
  await mamie.arreterRelais();
});

test('« Retour » touché pendant que la demande part : on reste sur la page où l\'on est allé', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await famille('fb1', 'BBBB2222', 'Papi Jean');
  await ouvrirRejoindre(julie);
  await julie.page.fill('#join-code', 'BBBB2222');
  await julie.page.waitForTimeout(600);
  await reseauLent(julie);
  await rejoindre(julie);
  await julie.page.click('#btn-join-back');
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.locator('.dialog-back', { hasText: 'Demande envoyée' }).waitFor({ timeout: 25_000 });
  assert.strictEqual(await g.vue(julie), 'view-messages');
});

test('Deux onglets : la demande faite dans l\'un se voit dans l\'autre ; le code servi ne reste pas, ni l\'invitation reçue ensuite', async () => {
  await famille('fc1', 'CCCC2222', 'Papi Louis');
  await famille('fc2', 'CCCC3333', 'Mamie Emma');
  const k = await banc.telephone('Kevin');
  await g.inscrire(k, 'kevin@exemple.fr', 'Kevin', { genre: 'homme', suite: '?code=CCCC2222&pour=Papi%20Louis' });
  await g.attendreVue(k, 'view-join');
  const premier = k.page;
  const second = await k.context.newPage();
  k.page = second;
  await second.goto(`${banc.origine}/`);
  await g.attendreVue(k, 'view-join');
  await second.waitForTimeout(600);
  await rejoindre(k);
  await g.attendreVue(k, 'view-pending');
  k.page = premier;
  await premier.bringToFront();
  await revenir(k);
  await g.attendreVue(k, 'view-pending');
  await second.close();

  await premier.waitForTimeout(600);
  await premier.click('.pending-sortie');
  await g.attendreVue(k, 'view-join');
  assert.strictEqual(await premier.inputValue('#join-code'), '', 'pas le code de la mauvaise famille');
  // Invité par e-mail à la bonne famille : là au retour sur l'appli.
  await s.db.doc('families/fc2/invitations/kevin@exemple.fr').set({
    email: 'kevin@exemple.fr', fid: 'fc2', familyName: 'Mamie Emma', invitedBy: 'Zoé', createdAt: s.FieldValue.serverTimestamp(),
  });
  await revenir(k);
  await g.attendreVue(k, 'view-invited');

  // Code tapé, puis un autre compte sur ce téléphone : la case est vide.
  await premier.waitForTimeout(600);
  await premier.click('#btn-skip-invites');
  await g.attendreVue(k, 'view-pending');
  await premier.waitForTimeout(600);
  await premier.click('.pending-sortie');
  await g.attendreVue(k, 'view-join');
  await premier.fill('#join-code', 'CCCC');
  await premier.click('#join-logout');
  await g.repondre(k, 'Se déconnecter');
  await g.attendreVue(k, 'view-login');
  assert.strictEqual(await premier.inputValue('#join-code'), '');
});
