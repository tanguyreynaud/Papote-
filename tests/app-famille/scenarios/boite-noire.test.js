// Boîte noire (02/12) : sur un vrai téléphone, une erreur de l'appli (un bouton qui ne fait rien) ne laissait aucune
// trace : « Envoyer une photo » sans effet sur l'iPhone du frère de Tanguy, cause jamais trouvée. Chaque erreur non
// rattrapée part maintenant au relevé des incidents (fonction incidentAppel, raison « erreur-appli »), au plus 5 par
// ouverture de l'appli, et seulement une fois connecté.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const incidents = () => banc.appels.filter((a) => a.nom === 'incidentAppel' && a.data.raison === 'erreur-appli');
async function attendre(f, quoi, delai = 10_000) {
  const fin = Date.now() + delai;
  while (!(await f())) {
    if (Date.now() > fin) assert.fail(quoi);
    await new Promise((r) => setTimeout(r, 100));
  }
}

test('une erreur de l\'appli sur le téléphone part au relevé des incidents : erreur dans un bouton, promesse rejetée, 5 au plus', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  assert.strictEqual(incidents().length, 0, 'rien à signaler tant que tout va bien');

  // Un bouton dont le code plante (ce qui, sur un vrai téléphone, donne « je touche, rien ne se passe »).
  await julie.page.evaluate(() => {
    document.getElementById('photo-nudge').addEventListener('click', () => { throw new TypeError('essai de la boîte noire'); }, { once: true });
  });
  await julie.page.click('#photo-nudge');
  await attendre(() => incidents().length === 1, 'l\'erreur du bouton n\'est pas partie au relevé');
  const [un] = incidents();
  assert.match(un.data.detail, /essai de la boîte noire/);
  assert.strictEqual(un.data.cote, 'famille');
  assert.match(un.data.navigateur, /Mozilla/, 'le navigateur est noté (iPhone, Chrome…)');
  assert.ok(un.uid, 'rattachée au compte');

  // Une promesse rejetée que personne ne rattrape.
  await julie.page.evaluate(() => { Promise.reject(Object.assign(new Error('refus en essai'), { code: 'essai/refus' })); });
  await attendre(() => incidents().length === 2, 'la promesse rejetée n\'est pas partie au relevé');
  assert.match(incidents()[1].data.detail, /promesse : essai\/refus refus en essai/);

  // La même erreur en boucle, puis dix autres : jamais plus de 5 par ouverture de l'appli.
  await julie.page.evaluate(() => {
    for (let i = 0; i < 10; i++) setTimeout(() => { throw new Error(`erreur en série ${i}`); });
    for (let i = 0; i < 10; i++) setTimeout(() => { throw new Error('toujours la même'); });
  });
  await julie.page.waitForTimeout(4000);
  await banc.s.calme();
  assert.strictEqual(incidents().length, 5, 'plafond de 5 par ouverture');
  await g.attendreBase(async () => (await g.liste('incidentsAppels')).filter((i) => i.raison === 'erreur-appli').length === 5, 'les 5 incidents gardés dans la base pour être relus');
  banc.tolerer(julie, /essai de la boîte noire|refus en essai|erreur en série|toujours la même/);
});

test('erreur avant la connexion : gardée sur le téléphone, rien ne part sans compte', async () => {
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  await paul.page.evaluate(() => { setTimeout(() => { throw new Error('avant la connexion'); }); });
  await paul.page.waitForTimeout(2500);
  assert.strictEqual(incidents().length, 0, 'pas de compte : rien ne part (le serveur refuserait)');
  assert.deepStrictEqual(await paul.page.evaluate(() => window.__papoteErreurs.length), 1, 'gardée sur le téléphone');
  banc.tolerer(paul, /avant la connexion/);
});
