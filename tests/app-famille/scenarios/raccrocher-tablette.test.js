// Bouton « Raccrocher » de la tablette (Tanguy, 13/12) : un responsable l'enlève ou le remet depuis Réglages > La
// tablette (families/{fid}.sansRaccrocher), pour une personne qui touche l'écran n'importe comment.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Réglages de la tablette : enlever puis remettre le bouton « Raccrocher »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#rg-tablette').waitFor({ state: 'visible' });
  await julie.page.locator('#opt-raccrocher-ligne').scrollIntoViewIfNeeded();
  assert.strictEqual(await julie.page.isChecked('#opt-raccrocher'), true, 'bouton affiché au départ');
  assert.strictEqual(await julie.page.innerText('#opt-raccrocher-sous'), 'Pendant les appels');
  const rev0 = (await g.lire(`families/${fid}`)).rev || 0;

  // Enlever demande une confirmation ; « Annuler » ne change rien.
  await julie.page.click('#opt-raccrocher-ligne .toggle-text');
  assert.match(await g.texteFenetre(julie), /Enlever le bouton « Raccrocher » de la tablette de Mamie Emma \? C'est vous qui raccrocherez\./);
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(await julie.page.isChecked('#opt-raccrocher'), true, 'Annuler : le bouton reste');
  assert.strictEqual((await g.lire(`families/${fid}`)).rev || 0, rev0, 'Annuler : rien d\'écrit');

  await julie.page.click('#opt-raccrocher-ligne .toggle-text');
  await g.texteFenetre(julie);
  await g.repondre(julie, 'Enlever');
  await g.faitBref(julie, 'enlevé de la tablette');
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).sansRaccrocher === true, '« Raccrocher » enlevé');
  assert.strictEqual(await julie.page.isChecked('#opt-raccrocher'), false);
  // Les autres réglages de la tablette ne bougent pas (champ à part des options).
  assert.notStrictEqual((await g.lire(`families/${fid}`)).options, undefined);

  // Remettre : sans question.
  await julie.page.locator('#opt-raccrocher:not([disabled])').waitFor({ state: 'attached' });
  await julie.page.click('#opt-raccrocher-ligne .toggle-text');
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).sansRaccrocher === false, '« Raccrocher » remis');
  assert.strictEqual(await julie.page.isChecked('#opt-raccrocher'), true);
});
