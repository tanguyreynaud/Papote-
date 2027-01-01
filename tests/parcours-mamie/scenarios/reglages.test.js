// Chaque réglage de « La tablette » changé dans la vraie appli, puis lu par le vrai code de la tablette (Sync.java) et son
// écran : la base, ce que la tablette garde, ce que Mamie voit. Aussi plusieurs réglages à la suite, et par deux responsables.
// La notification qui réveille la tablette est jouée par « changed » (le banc n'a pas de vraies notifications).

const { test, assert, g, s, brancher, familleChezMamie, diagnostic } = require('../commun');

brancher();

const formulaire = (carte) => `[data-reglage="${carte}"]`;

test('Chaque réglage de la tablette : enregistré, pris par la tablette, vu par Mamie', { timeout: 400_000 }, async () => {
  const { julie, mamie, fid } = await familleChezMamie();
  const { page } = julie;
  const ref = s.db.doc(`families/${fid}`);
  const famille = () => g.lire(`families/${fid}`);
  const reglages = () => mamie.pont('reglages');
  const options = () => (mamie.envois() || {}).options || {};
  const prendre = async (quoi, vrai) => {
    await mamie.pont('changed').catch(() => {});
    await g.attendreBase(async () => { try { return await vrai(); } catch (e) { return false; } }, `la tablette prend : ${quoi}`, 25_000)
      .catch(async (e) => { throw new Error(`${e.message}\n${await diagnostic(mamie)}`); });
    console.log(`# pris : ${quoi}`);
  };
  const fermee = (carte) => page.locator(formulaire(carte)).waitFor({ state: 'hidden', timeout: 8000 });
  const regler = async (carte, geste) => {
    await page.click(`#${carte} .setting-modify`);
    await page.locator(formulaire(carte)).waitFor({ state: 'visible' });
    await page.waitForTimeout(600); // une fenêtre neuve ignore un toucher pendant 0,5 s
    await geste();
    await page.click(`${formulaire(carte)} button[type=submit]`);
    await fermee(carte);
  };
  const couper = async (id, bouton) => { await page.click(`#${id}-ligne .toggle-text`); await g.repondre(julie, bouton); await page.locator('.dialog-back').first().waitFor({ state: 'detached', timeout: 15_000 }); };
  const allumer = async (id) => { await page.click(`#${id}-ligne .toggle-text`); await page.waitForFunction((i) => !document.getElementById(i).disabled && document.getElementById(i).checked, id); };
  const radio = (nom, v) => page.click(`label:has(input[name="${nom}"][value="${v}"])`);

  await g.ouvrirTuile(julie, 'settings');
  await page.locator('#sos-ordre-card').waitFor({ state: 'visible' });
  await prendre('réglages de départ', async () => options().lecture === true);

  await regler('volume-card', async () => { for (const [id, v] of [['volume-sonnerie', '55'], ['volume', '35'], ['volume-appel', '70']]) await page.fill(`#${id}`, v); });
  await prendre('trois volumes', async () => { const r = await reglages(); return r.volumeSonnerie === 55 && r.volume === 35 && r.volumeAppel === 70; });
  await regler('sons-card', () => radio('son-appel', 'autrefois'));
  await prendre('sonnerie', async () => (await reglages()).sonAppel === 'autrefois');
  await regler('sleep-card', async () => { await page.selectOption('#sleep-from', '0:0'); await page.selectOption('#sleep-to', '6:30'); });
  await prendre('nuit', async () => { const r = await reglages(); return r.veille_debut === 0 && r.veille_fin === 390; });
  await regler('diaporama-card', () => radio('vitesse-diaporama', 'rapide'));
  await prendre('photos rapides', async () => options().diaporama === 'rapide');
  await regler('diaporama-card', () => radio('vitesse-diaporama', 'normal'));
  await prendre('photos normales', async () => !('diaporama' in options()));
  await regler('qualite-visio-card', () => radio('qualite-visio', 'econome'));
  await g.attendreBase(async () => (await famille()).forfaitSim?.visio?.reception === 275, 'qualité écrite');
  await regler('alerte-pas-vue-card', () => page.selectOption('#alerte-pas-vue-liste', '2'));
  await g.attendreBase(async () => (await famille()).alertePasVueJours === 2, 'alerte écrite');

  await couper('opt-lecture', 'Couper');
  await prendre('lecture coupée', async () => options().lecture === false);
  await allumer('opt-lecture');
  await prendre('lecture remise', async () => options().lecture === true);
  await couper('opt-rappels-accueil', 'Enlever');
  await prendre('prochain rappel enlevé', async () => options().rappelsAccueil === false);
  await allumer('opt-jeux');
  await prendre('jeux', async () => options().jeux?.paires === true && options().jeux?.mots === true && await mamie.page.locator('#view-home button', { hasText: /Jeux|Loisirs/ }).first().isVisible());
  await couper('opt-raccrocher', 'Enlever');
  await prendre('« Raccrocher » enlevé', async () => options().raccrocher === false && await mamie.page.evaluate(() => document.documentElement.classList.contains('sans-raccrocher')));
  await allumer('opt-raccrocher');
  await prendre('« Raccrocher » remis', async () => !('raccrocher' in options()) && await mamie.page.evaluate(() => !document.documentElement.classList.contains('sans-raccrocher')));

  const sosAvant = await page.locator('#sos-ordre-value').innerText();
  await regler('sos-ordre-card', () => page.click('#form-sos-ordre .toggle-row'));
  await prendre('bouton SOS', async () => options().sos === !/SOS activé/.test(sosAvant));

  await page.route('https://geo.api.gouv.fr/**', (r) => r.fulfill({ json: [
    { nom: 'Aubenas', code: '07019', codesPostaux: ['07200'], departement: { nom: 'Ardèche' }, centre: { coordinates: [4.39, 44.62] } }] }));
  await regler('meteo-card', async () => { await page.click('#form-meteo .toggle-row'); await page.fill('#meteo-ville', '07200'); await page.click('#meteo-villes .ville-choix'); });
  await prendre('météo enlevée et ville', async () => options().meteo === false && /Aubenas/.test(JSON.stringify(await reglages())));

  await page.click('#accueil-card .setting-modify');
  await page.locator('.dialog-back:not(.closing) .dialog').waitFor();
  await page.waitForTimeout(600);
  await page.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Proches à appeler' }).first().click();
  const valider = page.locator('.dialog-back:not(.closing) .dialog button.primary');
  if (await valider.count()) { await page.waitForTimeout(550); await valider.first().click(); }
  await prendre('accueil avec les proches', async () => options().accueil === 'visages');

  await regler('family-name-card', () => page.fill('#family-name', 'Mamie Rose'));
  await prendre('nom', async () => (await reglages()).nomFamille === 'Mamie Rose');

  // Plusieurs à la suite sans attendre la tablette, pendant qu'un autre responsable en change aussi : tout reste.
  await regler('diaporama-card', () => radio('vitesse-diaporama', 'lent'));
  await ref.update({ 'options.rappelsAccueil': true, volume: 90, rev: s.FieldValue ? s.FieldValue.increment(1) : 999 });
  await regler('sons-card', () => radio('son-appel', 'titania'));
  await regler('volume-card', () => page.fill('#volume-sonnerie', '25'));
  await couper('opt-lecture', 'Couper');
  await ref.update({ 'options.sos': true });
  await regler('sleep-card', () => page.selectOption('#sleep-to', '9:0'));
  await prendre('six réglages d\'affilée, à deux', async () => {
    const r = await reglages(); const o = options();
    return o.diaporama === 'lent' && o.rappelsAccueil === true && o.lecture === false && o.sos === true && o.accueil === 'visages' && o.jeux?.mots === true
      && r.volume === 90 && r.volumeSonnerie === 25 && r.volumeAppel === 70 && r.sonAppel === 'titania' && r.veille_debut === 0 && r.veille_fin === 540;
  });

  // Tablette éteinte pendant les changements : elle les prend en se rallumant.
  await mamie.reseau(false);
  await regler('volume-card', () => page.fill('#volume-appel', '40'));
  await couper('opt-jeux', 'Enlever');
  await mamie.reseau(true);
  await prendre('changés pendant qu\'elle était coupée', async () => (await reglages()).volumeAppel === 40 && !options().jeux);
  // Elle le dit à l'appli (« C'est fait : la tablette a pris le réglage ») ; elle a deux fiches, l'écran et les appels.
  assert.ok((await g.liste(`families/${fid}/members`)).some((m) => m.role === 'tablette' && m.reglagesVus), 'elle a dit qu\'elle a pris les réglages');
});
