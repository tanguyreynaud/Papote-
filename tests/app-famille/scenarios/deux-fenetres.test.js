// Vrai essai de Tanguy (10/12, Android) : Papote ouvert dans Chrome, puis retour à l'appli installée restée sur Photos
// en arrière-plan : tout était figé, il a fallu la fermer et la rouvrir. Les deux fenêtres partagent la mémoire du
// téléphone ; la copie locale de la base était réservée à une seule fenêtre : pendant que l'appli installée dormait,
// Chrome la prenait, et au retour Firestore mourait dans l'appli installée (plus rien ne se lisait ni ne s'écrivait).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Appli endormie en arrière-plan, Papote ouvert dans un autre onglet : au retour, tout répond et un message part', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'photos');
  const installee = julie.page;
  // L'appli installée dort : plus aucun code ne tourne pendant 20 s (Android gèle une appli en arrière-plan).
  const sommeil = installee.evaluate(() => { const fin = Date.now() + 20_000; while (Date.now() < fin); }).catch(() => {});
  // Pendant ce temps, Papote dans Chrome, sur le même téléphone : accueil, puis Réglages.
  const chrome = await julie.context.newPage();
  await chrome.waitForTimeout(8_000); // au-delà de ce que la copie locale attend d'une fenêtre muette (5 s)
  await chrome.goto(`${banc.origine}/`);
  await chrome.locator('#view-home:not([hidden])').waitFor({ timeout: 30_000 });
  await chrome.click('#nav-reglages');
  await chrome.locator('#view-settings:not([hidden])').waitFor();
  await sommeil;
  // Retour à l'appli installée : elle répond, et ce qu'on y fait arrive bien.
  await installee.bringToFront();
  await installee.waitForTimeout(3_000);
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'messages');
  await installee.fill('#message-text', 'Coucou Mamie');
  await installee.click('#btn-message');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).some((p) => p.text === 'Coucou Mamie'), 'message parti de l\'appli installée');
  // L'onglet Chrome le reçoit aussi : les deux fenêtres vivent ensemble.
  await chrome.click('.nav-item[data-tab="home"]');
  await chrome.click('.tile.t-message');
  await chrome.locator('#view-messages', { hasText: 'Coucou Mamie' }).waitFor({ timeout: 15_000 });
  await chrome.close();
  // Mots de Firestore pendant le passage de témoin entre fenêtres : attendus, sans effet pour la personne.
  banc.tolerer(julie, /Failed to obtain primary lease/);
});

test('Base locale morte en cours de route : la page se recharge une fois toute seule et reste sur la même page', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'photos');
  banc.prevoirIncidents(/INTERNAL ASSERTION FAILED/);
  await julie.page.evaluate(() => { window.__avant = true; });
  await julie.page.evaluate(() => { setTimeout(() => { throw new Error('FIRESTORE (12.19.0) INTERNAL ASSERTION FAILED: Unexpected state (essai)'); }, 0); });
  await julie.page.waitForFunction(() => !window.__avant, null, { timeout: 15_000 });
  await g.attendreVue(julie, 'view-photos', 30_000); // la même page (29/12), pas l'accueil
  // Jamais en boucle : la même erreur dans la minute ne recharge plus.
  await julie.page.evaluate(() => { window.__avant = true; setTimeout(() => { throw new Error('FIRESTORE (12.19.0) INTERNAL ASSERTION FAILED: Unexpected state (essai)'); }, 0); });
  await julie.page.waitForTimeout(2_000);
  assert.strictEqual(await julie.page.evaluate(() => window.__avant), true, 'pas de deuxième rechargement dans la minute');
  banc.tolerer(julie, /INTERNAL ASSERTION FAILED/);
});
