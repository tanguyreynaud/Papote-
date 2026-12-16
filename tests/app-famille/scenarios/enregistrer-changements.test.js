// « Enregistrer vos changements ? » (Tanguy, 14/12) : un réglage modifié qu'on quitte sans toucher Annuler ni
// Enregistrer (Retour du téléphone, barre du bas, un autre réglage) demande d'abord, dans une fenêtre comme les autres :
// « Ne pas enregistrer » / « Enregistrer », côte à côte. Rien de changé : on part sans rien demander (règle du 07/12).
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
banc.brancher();

const fenetreOuverte = (t) => t.page.locator('.dialog-back:not(.closing) .dialog-enregistrer').count();
const ouvert = (t, carte) => t.page.locator(`#${carte} .setting-edit`).isVisible();

test('Réglage modifié : Retour, barre du bas ou autre réglage demandent « Enregistrer vos changements ? »', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.enregistrer@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  const nomAvant = (await p.locator('#family-name-value').textContent()).trim();

  // 1. Rien de changé : Retour referme sans rien demander.
  await p.click('#family-name-card h2');
  await p.locator('#form-family-name').waitFor();
  await p.waitForTimeout(500);
  await p.goBack();
  await p.waitForTimeout(600);
  assert.strictEqual(await fenetreOuverte(julie), 0, 'rien de changé : aucune question');
  assert.strictEqual(await ouvert(julie, 'family-name-card'), false, 'Retour referme le réglage');
  await g.attendreVue(julie, 'view-settings');

  // 2. Nom changé puis Retour du téléphone : la fenêtre ; la croix garde le réglage ouvert avec le nom tapé.
  await p.click('#family-name-card h2');
  await p.locator('#form-family-name').waitFor();
  await p.fill('#family-name', 'Mamie Rose');
  await p.goBack();
  await p.locator('.dialog-enregistrer').waitFor();
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /Enregistrer vos changements \?/);
  const boutons = await p.locator('.dialog-enregistrer .dialog-buttons button').evaluateAll((bs) => bs.map((b) => {
    const r = b.getBoundingClientRect();
    return { t: b.textContent.trim(), cls: b.className, y: Math.round(r.top), w: Math.round(r.width) };
  }));
  assert.deepStrictEqual(boutons.map((b) => b.t), ['Ne pas enregistrer', 'Enregistrer']);
  assert.match(boutons[1].cls, /primary/, 'Enregistrer en bleu');
  assert.strictEqual(boutons[0].y, boutons[1].y, 'côte à côte');
  assert.ok(Math.abs(boutons[0].w - boutons[1].w) <= 1, 'même taille');
  await p.waitForTimeout(600);
  await p.click('.dialog-enregistrer .dialog-croix');
  await p.waitForTimeout(400);
  assert.ok(await ouvert(julie, 'family-name-card'), 'croix : on reste dans le réglage');
  assert.strictEqual(await p.inputValue('#family-name'), 'Mamie Rose', 'le nom tapé est toujours là');
  await g.attendreVue(julie, 'view-settings');

  // 3. Retour puis « Ne pas enregistrer » : refermé, l'ancien nom reste.
  await p.goBack();
  await g.repondre(julie, 'Ne pas enregistrer');
  await p.waitForTimeout(600);
  assert.strictEqual(await ouvert(julie, 'family-name-card'), false);
  assert.strictEqual((await p.locator('#family-name-value').textContent()).trim(), nomAvant, 'rien enregistré');
  await g.attendreVue(julie, 'view-settings');

  // 4. Accueil de la barre du bas puis « Enregistrer » : enregistré, puis on arrive sur l'accueil.
  await p.click('#family-name-card h2');
  await p.locator('#form-family-name').waitFor();
  await p.fill('#family-name', 'Mamie Rose');
  await p.waitForTimeout(600);
  await p.click('.nav-item[data-tab="home"]');
  await p.locator('.dialog-enregistrer').waitFor();
  assert.ok(await p.locator('#view-settings').isVisible(), 'on ne part pas avant la réponse');
  // (« Enregistrer » est aussi dans « Ne pas enregistrer » : on vise le bouton bleu.)
  await p.waitForTimeout(600);
  await p.click('.dialog-enregistrer .dialog-buttons .primary');
  await g.attendreVue(julie, 'view-home');
  await p.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  await p.waitForFunction(() => document.getElementById('family-name-value').textContent.includes('Mamie Rose'));

  // 5. Un autre réglage touché pendant une modification : la même fenêtre, puis l'autre réglage s'ouvre.
  await p.click('#sleep-card h2');
  await p.locator('#form-sleep').waitFor();
  // Plus d'interrupteur Nuit (15/12) : on change l'heure du coucher.
  await p.selectOption('#sleep-from', '21:0');
  await p.waitForTimeout(600);
  await p.click('#sons-card h2');
  await p.locator('.dialog-enregistrer').waitFor();
  assert.match(await g.texteFenetre(julie), /« Nuit »/);
  await g.repondre(julie, 'Ne pas enregistrer');
  await p.locator('#sons-card .setting-edit').waitFor();
  assert.strictEqual(await ouvert(julie, 'sleep-card'), false, 'Nuit refermée sans rien enregistrer');

  // 6. Les trois choix de Réglages (« La famille ») sans rien changer : pas de question.
  await p.waitForTimeout(500);
  await g.panneau(julie, 'famille');
  assert.strictEqual(await fenetreOuverte(julie), 0);
});
