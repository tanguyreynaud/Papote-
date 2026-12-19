// Mise à jour toute seule (Tanguy, 19/12) : l'appli restée ouverte (iPhone, écran d'accueil) ou ouverte sans réseau
// sur sa copie gardait un ancien code. Au retour à l'écran, elle compare sa version à celle du serveur et se recharge
// si une plus récente existe, mais jamais pendant qu'une feuille d'envoi est ouverte ; dès qu'elle est fermée, oui.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Nouvelle version publiée : rechargement au retour à l\'écran, pas pendant une feuille d\'envoi ouverte', async () => {
  const julie = await banc.telephone('Julie');
  // Le code qui tourne porte la version « aaaaaaa » (écrite à la publication) ; le serveur annonce « bbbbbbb ».
  // Les routes sont posées AVANT le premier chargement : WebKit garde sinon famille.js en mémoire au rechargement.
  let serveur = 'aaaaaaa';
  await julie.context.route('**/js/famille.js*', async (route) => {
    const rep = await route.fetch();
    const corps = (await rep.text()).replace("const VERSION_APPLI = 'dev';", "const VERSION_APPLI = 'aaaaaaa 2026-12-19T10:00';");
    await route.fulfill({ response: rep, body: corps, headers: { ...rep.headers(), 'cache-control': 'no-store' } });
  });
  await julie.context.route('**/version.json*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: serveur, date: '2026-12-19T10:00:00Z' }) }));
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.attendreVue(julie, 'view-home');
  assert.strictEqual(await p.evaluate(() => window.__papoteVersion), 'aaaaaaa 2026-12-19T10:00');
  const retourALEcran = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.evaluate(() => { window.__pasRecharge = true; });
  const resteLa = async (ms) => { await p.waitForTimeout(ms); return p.evaluate(() => window.__pasRecharge === true); };

  // Même version : rien.
  await retourALEcran();
  assert.ok(await resteLa(1500), 'même version : pas de rechargement');

  // Nouvelle version, feuille d'envoi ouverte : elle attend.
  serveur = 'bbbbbbb';
  await p.evaluate(() => localStorage.removeItem('papote.majRechargee'));
  await p.click('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  // La vérification précédente date de moins d'une minute : on la force en simulant le retour du réseau 61 s plus tard.
  await p.evaluate(() => { const vrai = Date.now; Date.now = () => vrai() + 61_000; dispatchEvent(new Event('online')); });
  assert.ok(await resteLa(2000), 'feuille ouverte : pas de rechargement');

  // Feuille fermée : rechargement dans les 15 s.
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => window.__pasRecharge !== true, null, { timeout: 25_000 });
  await g.attendreVue(julie, 'view-home');
  banc.tolerer(julie, /update time that is in the future/); // horloge avancée de 61 s pour l'essai
});
