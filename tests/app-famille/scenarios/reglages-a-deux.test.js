// Réglages « La tablette » (2e passe du 31/12) : bouton SOS et ordre d'appel changés ensemble ; un réglage changé par un
// autre responsable pendant qu'une fenêtre est ouverte n'est pas remis comme avant ; deux villes du même nom.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const s = banc.s;

const formulaire = (carte) => `[data-reglage="${carte}"]`;
async function modifier(t, carte) {
  await t.page.click(`#${carte} .setting-modify`);
  await t.page.locator(formulaire(carte)).waitFor({ state: 'visible' });
  await t.page.waitForTimeout(600); // une fenêtre neuve ignore un toucher pendant 0,5 s
}
async function enregistrer(t, carte) {
  await t.page.click(`${formulaire(carte)} button[type=submit]`);
  await t.page.locator(formulaire(carte)).waitFor({ state: 'hidden', timeout: 8000 });
}
async function preparer() {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#sos-ordre-card').waitFor({ state: 'visible' });
  return { julie, fid, ref: s.db.doc(`families/${fid}`), famille: () => g.lire(`families/${fid}`) };
}

test('Bouton SOS et ordre d\'appel changés dans la même fenêtre : les deux sont enregistrés', async () => {
  const { julie, famille } = await preparer();
  const avant = !!(await famille()).options?.sos;
  await modifier(julie, 'sos-ordre-card');
  await julie.page.click('#sos-ordre-liste .monter');
  await julie.page.locator('#opt-sos').setChecked(!avant);
  await enregistrer(julie, 'sos-ordre-card');
  await g.attendreBase(async () => { const f = await famille(); return f.options.sos === !avant && f.sosOrdre?.length === 2; }, 'SOS et ordre écrits');
});

test('Un autre responsable change la même chose pendant que la fenêtre est ouverte : son choix reste', async () => {
  const { julie, ref, famille } = await preparer();
  await ref.update({ 'options.sos': true, 'options.meteo': true, 'options.rappelsAccueil': true });
  await julie.page.locator('#sos-ordre-value', { hasText: 'SOS activé' }).waitFor();

  // SOS coupé par l'autre ; Julie ne change que l'ordre.
  await modifier(julie, 'sos-ordre-card');
  await julie.page.click('#sos-ordre-liste .monter');
  await ref.update({ 'options.sos': false });
  await julie.page.locator('#sos-ordre-value', { hasText: 'SOS désactivé' }).waitFor({ state: 'attached' });
  await enregistrer(julie, 'sos-ordre-card');
  assert.strictEqual((await famille()).options.sos, false, 'le SOS coupé par l\'autre reste coupé');

  // Prochain rappel enlevé par l'autre pendant la question ; Julie annule : l'interrupteur dit vrai.
  await julie.page.click('#opt-rappels-accueil-ligne .toggle-text');
  await g.texteFenetre(julie);
  await ref.update({ 'options.rappelsAccueil': false });
  await julie.page.waitForTimeout(700);
  await g.repondre(julie, 'Annuler');
  await julie.page.waitForTimeout(400);
  assert.strictEqual(await julie.page.isChecked('#opt-rappels-accueil'), false, 'interrupteur accordé à la base');

  // Au même instant, chacun un réglage différent : les deux restent.
  for (let i = 0; i < 4; i += 1) {
    const vers = i % 2 === 1;
    await Promise.all([ref.update({ 'options.sos': !vers }), julie.page.locator('#opt-jeux').evaluate((e) => e.click())]);
    if (vers) { await g.repondre(julie, 'Enlever'); await g.faitBref(julie, 'enlevés de la tablette'); }
    await g.attendreBase(async () => !!(await famille()).options.jeux?.mots === !vers, 'jeux écrits');
    assert.strictEqual((await famille()).options.sos, !vers, 'le SOS de l\'autre n\'est pas écrasé');
    await julie.page.waitForTimeout(1500);
  }
});

test('Météo : deux villes du même nom, champ vidé, ville changée par un autre', async () => {
  const { julie, ref, famille } = await preparer();
  await ref.update({ meteoVille: { nom: 'Saint-Denis', lat: 48.93, lon: 2.35 } });
  await julie.page.locator('#meteo-current', { hasText: 'Saint-Denis' }).waitFor();
  await julie.page.route('https://geo.api.gouv.fr/**', (r) => r.fulfill({ json: [
    { nom: 'Saint-Denis', code: '97411', codesPostaux: ['97400'], departement: { nom: 'La Réunion' }, centre: { coordinates: [55.44, -20.93] } }] }));
  await modifier(julie, 'meteo-card');
  await julie.page.fill('#meteo-ville', '97400');
  await julie.page.click('#meteo-villes .ville-choix');
  await enregistrer(julie, 'meteo-card');
  await g.attendreBase(async () => (await famille()).meteoVille.lat < 0, 'la ville touchée est celle enregistrée');

  // Champ vidé : on ne dit pas « Enregistré » en gardant l'ancienne ville.
  await modifier(julie, 'meteo-card');
  await julie.page.fill('#meteo-ville', '');
  await julie.page.click(`${formulaire('meteo-card')} button[type=submit]`);
  await julie.page.locator('#meteo-error', { hasText: 'Tapez le nom de la ville' }).waitFor();
  await julie.page.click(`${formulaire('meteo-card')} .setting-cancel`);
  await julie.page.locator(formulaire('meteo-card')).waitFor({ state: 'hidden' });

  // L'autre change la ville pendant que Julie enlève la météo.
  await modifier(julie, 'meteo-card');
  await julie.page.locator('#opt-meteo').setChecked(false);
  await ref.update({ meteoVille: { nom: 'Privas', lat: 44.73, lon: 4.6 } });
  await julie.page.locator('#meteo-current', { hasText: 'Privas' }).waitFor({ state: 'attached' });
  await enregistrer(julie, 'meteo-card');
  const f = await famille();
  assert.strictEqual(f.options.meteo, false);
  assert.strictEqual(f.meteoVille.nom, 'Privas');
});
