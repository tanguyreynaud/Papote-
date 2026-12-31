// « Enregistrer vos changements ? » (Tanguy, 14/12) : un réglage modifié qu'on quitte sans toucher Annuler ni Enregistrer
// (Retour du téléphone, croix, toucher à côté) le demande d'abord, DANS sa fenêtre (29/12 : jamais une fenêtre par-dessus
// une fenêtre). Rien de changé : on part sans rien demander (règle du 07/12). Pas de réseau : dit au même endroit.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
banc.brancher();

const NOM = '[data-reglage="family-name-card"]';
const capture = async (t, nom) => {
  if (!process.env.CAPTURES) return;
  await t.page.waitForTimeout(350);
  await t.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
};

test('Réglage modifié : croix, Retour ou toucher à côté demandent « Enregistrer vos changements ? » dans la même fenêtre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.enregistrer@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const question = p.locator(`${NOM} .quitter-mot`);
  const ferme = () => p.locator('.dialog-back').waitFor({ state: 'detached' });
  const ouvrir = async () => {
    await p.click('#family-name-card h2');
    await p.locator(NOM).waitFor();
    await p.waitForTimeout(600);
  };
  await p.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  const nomAvant = (await p.locator('#family-name-value').textContent()).trim();

  // 1. Rien de changé : Retour ferme sans rien demander, on reste dans Réglages.
  await ouvrir();
  await p.goBack();
  await ferme();
  await g.attendreVue(julie, 'view-settings');

  // 2. Nom changé, toucher à côté : la question dans la même fenêtre, le nom tapé reste.
  await ouvrir();
  await p.fill('#family-name', 'Mamie Rose');
  await p.mouse.click(5, 5);
  await question.waitFor();
  assert.strictEqual(await question.innerText(), 'Enregistrer vos changements ?');
  assert.strictEqual(await p.locator('.dialog-back').count(), 1, 'une seule fenêtre');
  assert.deepStrictEqual(await p.locator(`${NOM} .setting-actions button`).allInnerTexts(), ['Ne pas enregistrer', 'Enregistrer']);
  const hauts = await p.locator(`${NOM} .setting-actions button`).evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
  assert.strictEqual(hauts[0], hauts[1], 'côte à côte');
  assert.strictEqual(await p.inputValue('#family-name'), 'Mamie Rose');
  await capture(julie, 'quitter');
  await p.waitForTimeout(600);
  await p.click(`${NOM} .setting-cancel`);
  await ferme();
  assert.strictEqual((await p.locator('#family-name-value').textContent()).trim(), nomAvant, 'rien enregistré');

  // 3. Retour du téléphone, puis « Enregistrer ».
  await ouvrir();
  assert.strictEqual(await question.isVisible(), false, 'rouvert : plus de question');
  assert.strictEqual(await p.locator(`${NOM} .setting-cancel`).innerText(), 'Annuler');
  await p.fill('#family-name', 'Mamie Rose');
  await p.goBack();
  await question.waitFor();
  await g.attendreVue(julie, 'view-settings');
  await p.waitForTimeout(600);
  await p.click(`${NOM} button[type=submit]`);
  await ferme();
  await p.waitForFunction(() => document.getElementById('family-name-value').textContent.includes('Mamie Rose'));
  assert.strictEqual((await g.lire(`families/${fid}`)).name, 'Mamie Rose');

  // 4. La croix deux fois : la question, puis on part sans enregistrer.
  await ouvrir();
  await p.fill('#family-name', 'Mamie Lili');
  await p.click('.dialog-croix');
  await question.waitFor();
  await p.waitForTimeout(600);
  await p.click('.dialog-croix');
  await ferme();
  assert.match(await p.locator('#family-name-value').textContent(), /Mamie Rose/);

  // 5. Pas de réseau : dit dans la fenêtre, ce qui est tapé reste ; réseau revenu, « Enregistrer » marche.
  await ouvrir();
  await p.fill('#family-name', 'Mamie Lili');
  await julie.context.setOffline(true);
  await p.click(`${NOM} button[type=submit]`);
  await p.locator(`${NOM} .reglage-rate`, { hasText: 'Pas enregistré. Vérifiez la connexion de ce téléphone, puis réessayez.' }).waitFor();
  assert.strictEqual(await p.locator('.dialog-back').count(), 1, 'une seule fenêtre');
  assert.strictEqual(await p.inputValue('#family-name'), 'Mamie Lili');
  await capture(julie, 'pas-enregistre');
  await julie.context.setOffline(false);
  await p.waitForTimeout(600);
  await p.click(`${NOM} button[type=submit]`);
  await ferme();
  await p.waitForFunction(() => document.getElementById('family-name-value').textContent.includes('Mamie Lili'));
});
