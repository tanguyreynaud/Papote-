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
const PROFIL = { 'my-name-card': 'Photo et prénom', 'my-tel-card': 'Mon numéro de portable', 'my-genre-card': 'Je suis' };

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

// Passe du 31/12 : ce que disent les réglages suit la tablette et ce qu'on vient de toucher.
test('Loisirs ou Jeux selon la tablette, SOS coupé sans promesse de SMS, dernière fois vue en court, petit écran', async () => {
  const julie = await banc.telephone('Julie');
  const { page } = julie;
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const fiche = s.db.doc(`families/${fid}/members/${tab.tabletUid}`);
  await fiche.update({ appVersion: '2.99.140' });
  await g.ouvrirTuile(julie, 'settings');
  await page.locator('#opt-jeux-ligne', { hasText: 'Jeux' }).filter({ hasText: 'Paires et mots mêlés' }).waitFor();
  await fiche.update({ appVersion: '2.99.153' });
  await page.locator('#opt-jeux-ligne', { hasText: 'Loisirs' }).filter({ hasText: 'Jeux, quiz, journal' }).waitFor();
  await page.click('#opt-jeux-ligne .toggle-text');
  await g.toast(julie, 'Loisirs ajoutés sur la tablette');
  await g.attendreBase(async () => (await g.lire(`families/${fid}`)).options.jeux?.paires === true, 'loisirs allumés');

  await page.click('#sos-ordre-card .setting-modify');
  await fenetre(julie).waitFor();
  const promesse = page.locator('#sos-ordre-aide', { hasText: 'un SMS part aux 5 premiers' });
  if (!await page.isChecked('#opt-sos')) await page.click('#form-sos-ordre .toggle-row');
  await promesse.waitFor();
  await page.click('#form-sos-ordre .toggle-row');
  await promesse.waitFor({ state: 'detached' });
  await page.locator('#sos-ordre-fin').waitFor({ state: 'hidden' });
  await page.click('#form-sos-ordre .setting-cancel');
  await fenetre(julie).waitFor({ state: 'detached' });

  // Écran court : « Enregistrer » se voit tout de suite, et la question « Enregistrer vos changements ? » aussi.
  const taille = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click('#volume-card .setting-modify');
  await fenetre(julie).waitFor();
  const visible = (sel) => page.locator(sel).evaluate((e) => {
    const r = e.getBoundingClientRect();
    const b = e.closest('.dialog').getBoundingClientRect();
    return r.height > 0 && r.top >= b.top && r.bottom <= b.bottom && e.contains(document.elementFromPoint(r.x + 5, r.y + r.height / 2));
  });
  await page.waitForFunction(() => document.querySelector('.dialog-reglage').getAnimations().length === 0);
  assert.ok(await visible('#form-volume button[type=submit]'), '« Enregistrer » à l\'écran');
  await page.locator('#volume-sonnerie').fill('50');
  await fenetre(julie).locator('.dialog-croix').click();
  assert.ok(await visible('#form-volume .quitter-mot'), 'la question à l\'écran');
  assert.ok(await visible('#form-volume button[type=submit]'), 'et ses boutons');
  await page.click('#form-volume .setting-cancel');
  await fenetre(julie).waitFor({ state: 'detached' });
  await page.setViewportSize(taille);

  const vue = new Date(Date.now() - 10 * 86_400_000);
  await fiche.update({ lastOnline: s.Timestamp.fromDate(vue) });
  await page.locator('#tablette-etat', { hasText: /^Hors ligne, vue le \d+(er)? \S+$/ }).waitFor();
});
