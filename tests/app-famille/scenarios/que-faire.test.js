// « Que faire ? » sous « La tablette ne répond plus » (Tanguy, 20/11) : 3 étapes concrètes dans une fenêtre,
// puis « Dépanner la tablette » en dessous (banc du 19/11 : on arrivait dans Dépanner sans consigne).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

test('Tablette muette : « Que faire ? » donne 3 étapes, puis mène à « Dépanner la tablette »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  // 4 h : au-delà de la tolérance de nuit (3 h, silence.js), quelle que soit l'heure du banc.
  const ilYa4h = s.Timestamp.fromMillis(Date.now() - 4 * 3600_000);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: ilYa4h, lastActive: ilYa4h });
  await julie.page.locator('#activity.warn', { hasText: 'ne répond plus' }).waitFor();
  // Bandeau sur une seule ligne, qu'on touche (Tanguy, 14/12) : plus de piste ni de bouton dans le bandeau.
  assert.strictEqual((await julie.page.locator('#activity').innerText()).trim(), 'La tablette ne répond plus');
  assert.strictEqual(await julie.page.locator('#activity button').count(), 0);
  // Tablette hors ligne : « Appel vidéo » se grise avec sa raison, et le toucher la redit au lieu de sonner dans le
  // vide en affichant « Ça sonne… » (Tanguy, 10/12).
  await julie.page.locator('#tile-call.tile-off .tile-note', { hasText: 'Tablette hors ligne' }).waitFor();
  await julie.page.locator('#tile-call').click();
  await g.toast(julie, 'La tablette de Mamie Emma est hors ligne. Vous pourrez l\'appeler en vidéo dès son retour.');
  assert.strictEqual(await julie.page.locator('#call').isHidden(), true);
  if (process.env.CAPTURE) await julie.page.screenshot({ path: process.env.CAPTURE });
  await julie.page.locator('#activity').click();
  const fenetre = await g.texteFenetre(julie);
  assert.match(fenetre, /Que faire \?/);
  // La durée n'est plus dans le bandeau (une ligne) : la fenêtre la dit sous son titre.
  assert.match(fenetre, /La tablette ne répond plus depuis 4 h\./);
  assert.match(fenetre, /Vous êtes loin \? Appelez Mamie Emma ou un voisin.*vérifier que la tablette est branchée et que son écran est allumé/s);
  assert.match(fenetre, /Écran noir : il faut la rallumer.*appuyer 3 secondes sur le bouton d'allumage/s);
  assert.match(fenetre, /Elle revient toute seule/);
  assert.strictEqual(await julie.page.locator('.dialog-etapes li').count(), 3);
  await julie.page.waitForTimeout(400);
  if (process.env.CAPTURE) await julie.page.screenshot({ path: process.env.CAPTURE });
  await g.repondre(julie, 'Plus d\'aide : dépanner la tablette');
  await julie.page.locator('#remote-card').waitFor({ state: 'visible' });
});

test('Assistant pas chargé : « Poser une question » le dit au lieu de ne rien faire', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.evaluate(() => { delete window.papoteChat; });
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  await julie.page.click('#view-settings [data-aide]');
  await g.attendreVue(julie, 'view-support');
  await julie.page.click('#support-assistant');
  assert.match(await g.texteFenetre(julie), /L'assistant ne répond pas pour l'instant/);
  // L'adresse se touche (elle ouvre la messagerie), on n'a pas à la recopier (lien direct, Tanguy 07/12).
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing) .dialog a').getAttribute('href'), 'mailto:contact@mapapote.fr');
  assert.match(await g.texteFenetre(julie), /Écrivez-nous à contact@mapapote\.fr, nous vous répondons vite\./);
});

// « Besoin d'aide ? » dans Réglages et Mon profil ouvre la page Aide sans lancer l'assistant (Tanguy, 27/11) ;
// l'assistant ne s'ouvre qu'avec « Poser une question », sans demande toute faite.
test('« Besoin d\'aide ? » dans Réglages et Mon profil : la page Aide s\'ouvre, l\'assistant seulement si on le demande', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.evaluate(() => { window.demandes = []; window.papoteChat = { ouvrir: (d) => window.demandes.push(d === undefined ? 'sans demande' : d) }; });
  const demandes = () => julie.page.evaluate(() => window.demandes);
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  // Un réglage s'ouvre dans une fenêtre (29/12) : refermée, la pastille répond.
  await julie.page.click('#sleep-card .setting-modify');
  await julie.page.locator('.dialog-back:not(.closing) .dialog').waitFor();
  await g.repondre(julie, 'Annuler');
  await julie.page.locator('.dialog-back').waitFor({ state: 'detached' });
  await julie.page.click('#view-settings .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  await julie.page.locator('#support-assistant').waitFor({ state: 'visible' });
  assert.deepStrictEqual(await demandes(), []);
  await julie.page.click('#view-support .page-head .back');
  await g.attendreVue(julie, 'view-settings');
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  assert.deepStrictEqual(await demandes(), []);
  await julie.page.click('#support-assistant');
  assert.deepStrictEqual(await demandes(), ['sans demande']);
});
