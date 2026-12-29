// Tanguy, 29/12 : « c'est mieux une version popup, c'est plus aéré […] tu peux faire une passe là-dessus ? ». Chaque
// réglage de l'appli s'ouvre dans SA fenêtre, la page derrière ne bouge pas ; quitter avec un changement pas enregistré
// le demande dans la même fenêtre, jamais dans une deuxième.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();
const capture = async (t, nom) => {
  if (!process.env.CAPTURES) return;
  await t.page.waitForTimeout(350);
  await t.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
};
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog-reglage');
const TABLETTE = { 'family-name-card': 'Photo et nom', 'volume-card': 'Volumes de la tablette', 'sons-card': 'Sonnerie', 'qualite-visio-card': 'Qualité des appels vidéo',
  'sleep-card': 'Nuit', 'diaporama-card': 'Défilement des photos', 'meteo-card': 'Météo', 'sos-ordre-card': 'Ordre d\'appel et SOS', 'alerte-pas-vue-card': 'Alerte d\'inactivité' };
const PROFIL = { 'my-name-card': 'Ma photo et mon prénom', 'my-tel-card': 'Mon numéro de portable', 'my-genre-card': 'Je suis' };

async function ouvrirChacun(t, cartes) {
  const { page } = t;
  for (const [carte, titre] of Object.entries(cartes)) {
    await page.locator(`#${carte}`).evaluate((c) => c.scrollIntoView({ block: 'center', behavior: 'instant' })); // sinon l'appui déplace lui-même la page
    const avant = await page.evaluate(() => [scrollY, document.documentElement.scrollHeight]);
    await page.click(`#${carte} .setting-modify`);
    await fenetre(t).waitFor();
    assert.strictEqual(await fenetre(t).locator('.dialog-title').innerText(), titre);
    assert.deepStrictEqual(await page.evaluate(() => [scrollY, document.documentElement.scrollHeight]), avant, `${carte} : la page ne bouge pas`);
    assert.ok(await page.evaluate(() => !document.activeElement.matches('input, textarea')), `${carte} : pas de clavier`);
    assert.ok(await fenetre(t).evaluate((e) => e.scrollWidth <= e.clientWidth), `${carte} : rien ne dépasse en largeur`);
    await capture(t, carte);
    await page.waitForTimeout(550);
    await fenetre(t).locator('.dialog-croix').click(); // rien changé : fermé sans question
    await fenetre(t).waitFor({ state: 'detached' });
    await page.waitForFunction((id) => !!document.querySelector(`#${id} .setting-edit[hidden]`), carte);
  }
}

test('Chaque réglage s\'ouvre dans sa fenêtre, la page derrière ne bouge pas', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  for (const [i, nom] of ['Paul', 'Anne', 'Thomas'].entries()) {
    await s.db.doc(`families/${fid}/members/fictif${i}`).set({ name: nom, role: 'proche', status: 'active', telephone: `+3361234560${i}`, joinedAt: s.Timestamp.now() });
  }
  await g.ouvrirTuile(julie, 'settings');
  await ouvrirChacun(julie, TABLETTE);
  await g.retourAccueil(julie);
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  await ouvrirChacun(julie, PROFIL);
});
