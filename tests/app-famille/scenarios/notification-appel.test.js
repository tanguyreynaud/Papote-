// « Mamie vous appelle » : la notification touchée ouvre l'appli sur /?appel=<id> (web/sw.js). C'est le chemin de
// tous les jours quand le téléphone est dans la poche, et il n'était joué que pour l'app Android (03/12).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

async function familleAppliFermee() {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`); // appli fermée
  return { julie, fid, uid, mamie };
}

test('notification touchée, appli fermée : l\'appli s\'ouvre sur l\'appel, répond toute seule, Mamie entend Julie', async () => {
  const { julie, uid, mamie } = await familleAppliFermee();
  const cid = await tablette.appeler(mamie, { vers: uid });
  await g.ouvrir(julie, `?appel=${cid}`);
  // L'écran d'appel tout de suite, pas l'accueil puis une sonnerie à retoucher.
  await julie.page.locator('#call').waitFor({ state: 'visible', timeout: 10_000 });
  assert.ok(await julie.page.locator('#incoming').isHidden(), 'pas de 2e « Répondre » à toucher');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor({ timeout: 20_000 });
  await tablette.mediaVivant(mamie, { image: false });
  await g.voitEtEntend(julie, { idSon: 'call-audio' });
  assert.ok(!julie.page.url().includes('appel='), 'l\'adresse ne garde pas l\'appel (un rechargement ne redécroche pas)');
  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.strictEqual(await g.vue(julie), 'view-home');
});

test('notification touchée trop tard (Mamie a raccroché) : « L\'appel est terminé » vite, puis l\'accueil', async () => {
  const { julie, uid, mamie } = await familleAppliFermee();
  const cid = await tablette.appeler(mamie, { vers: uid });
  await tablette.raccrocher(mamie, cid);
  const debut = Date.now();
  await g.ouvrir(julie, `?appel=${cid}`);
  await julie.page.locator('#call-status', { hasText: /terminé/ }).waitFor({ timeout: 25_000 });
  const attente = Date.now() - debut;
  console.log(`# « L'appel est terminé » affiché après ${Math.round(attente / 100) / 10} s`);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.strictEqual(await g.vue(julie), 'view-home');
  assert.ok(attente < 8_000, `dit vite (${attente} ms) : personne ne regarde « Connexion… » 15 s pour un appel fini`);
});

test('notification touchée alors qu\'un autre proche a déjà répondu : c\'est dit, puis l\'accueil', async () => {
  const { julie, fid, mamie } = await familleAppliFermee();
  const paul = await banc.telephone('Paul');
  // Julie accepte Paul depuis son téléphone : elle rouvre l'appli le temps de le faire.
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`);
  const cid = await tablette.appeler(mamie);
  await paul.page.locator('#incoming').waitFor({ state: 'visible' });
  await paul.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await paul.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  const debut = Date.now();
  await g.ouvrir(julie, `?appel=${cid}`);
  await julie.page.locator('#call-status', { hasText: 'Un autre proche a déjà répondu' }).waitFor({ timeout: 8_000 });
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 25_000 });
  console.log(`# autre proche déjà en ligne : écran d'appel quitté après ${Math.round((Date.now() - debut) / 100) / 10} s ; dernier mot : ${JSON.stringify(await julie.page.evaluate(() => (window.__toastsVus || []).map((t) => t.texte)))}`);
  assert.strictEqual(await g.vue(julie), 'view-home');
  await paul.page.click('#call-hangup');
  await mamie.arreterRelais();
});
