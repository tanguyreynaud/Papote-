// Une action reste dans la fenêtre où on l'a demandée (Tanguy, 29/12 : « garder au même endroit les actions, éviter que
// quelqu'un parte ») : la question, l'attente, « C'est fait » ou l'échec avec « Réessayer ». Pendant l'action, la croix,
// le fond et le Retour du téléphone ne la ferment pas ; si elle dure, on peut fermer, et la réponse s'affiche quand même.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const RESEAU = /pas-de-reseau|Pas de réseau|ERR_|net::|Failed to fetch|FirebaseError|internal|unavailable|WebChannel|Could not reach|NetworkError|access control|supprimerMonCompte|connection/i;
const fenetre = (t, texte) => t.page.locator('.dialog-back:not(.closing) .dialog', texte ? { hasText: texte } : {});
const bouton = (t, mot) => fenetre(t).locator('button', { hasText: mot });

async function leoSeul(email) {
  const leo = await banc.telephone('Léo');
  await g.inscrire(leo, email, 'Léo', { genre: 'homme' });
  await g.attendreVue(leo, 'view-join');
  return leo;
}

test('Pendant l\'action : croix, fond et Retour du téléphone ne ferment pas ; échec puis « Réessayer » au même endroit', async () => {
  const leo = await leoSeul('leo.tenir@exemple.fr');
  let muet = await g.serveurMuet(leo, 'supprimerMonCompte');
  await leo.page.click('#join-supprimer');
  await g.texteFenetre(leo);
  await leo.page.waitForTimeout(600);
  await bouton(leo, 'Supprimer').click();
  await bouton(leo, 'Un instant…').waitFor();
  assert.strictEqual(await bouton(leo, 'Annuler').isDisabled(), true);
  await leo.page.click('.dialog-croix');
  await leo.page.mouse.click(8, 8);
  await leo.page.goBack();
  await leo.page.waitForTimeout(400);
  assert.strictEqual(await g.fenetresOuvertes(leo), 1, 'la fenêtre reste');
  assert.strictEqual(muet.attente, 1, 'une seule demande');
  assert.strictEqual(await g.vue(leo), 'view-join');

  await muet.couper();
  await fenetre(leo, 'n\'a pas pu être supprimé').waitFor({ timeout: 20_000 });
  assert.strictEqual(await g.fenetresOuvertes(leo), 1, 'l\'échec dans la même fenêtre');
  await g.repondre(leo, 'Réessayer', { fait: 'Votre compte est supprimé' });
  banc.tolerer(leo, RESEAU);
});

test('Action longue : on peut fermer, et la réponse s\'affiche quand elle arrive', async () => {
  const leo = await leoSeul('leo.long@exemple.fr');
  await leo.page.evaluate(() => { window.__papoteTenirMs = 800; });
  const muet = await g.serveurMuet(leo, 'supprimerMonCompte');
  await leo.page.click('#join-supprimer');
  await g.texteFenetre(leo);
  await leo.page.waitForTimeout(600);
  await bouton(leo, 'Supprimer').click();
  await fenetre(leo, 'Vous pouvez fermer').waitFor();
  await leo.page.click('.dialog-croix');
  await leo.page.locator('.dialog-back').waitFor({ state: 'detached' });
  await muet.lacher();
  await g.fait(leo, 'Votre compte est supprimé');
  banc.tolerer(leo, RESEAU);
});

test('Couper un réglage sans réseau : l\'échec dans la fenêtre, « Fermer » remet l\'interrupteur ; avec le réseau, la réponse', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#rg-tablette').waitFor({ state: 'visible' });
  await julie.page.locator('#opt-raccrocher-ligne').scrollIntoViewIfNeeded();
  await julie.context.setOffline(true);
  await julie.page.click('#opt-raccrocher-ligne .toggle-text');
  await g.texteFenetre(julie);
  await bouton(julie, 'Enlever').first().waitFor();
  await julie.page.waitForTimeout(600);
  await bouton(julie, 'Enlever').click();
  await fenetre(julie, 'Le réglage n\'a pas changé').waitFor();
  assert.strictEqual(await g.fenetresOuvertes(julie), 1);
  await g.repondre(julie, 'Fermer');
  await julie.page.waitForFunction(() => document.getElementById('opt-raccrocher').checked);
  await julie.context.setOffline(false);
  await julie.page.waitForTimeout(1000);
  await julie.page.click('#opt-raccrocher-ligne .toggle-text');
  await g.texteFenetre(julie);
  await julie.page.waitForTimeout(600);
  await bouton(julie, 'Enlever').click();
  await fenetre(julie, 'enlevé de la tablette').waitFor();
  assert.strictEqual((await g.lire(`families/${fid}`)).sansRaccrocher, true);
  banc.tolerer(julie, RESEAU);
});
