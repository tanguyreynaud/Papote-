// Tanguy, 31/12 : cinq lignes au plus par liste, puis « Voir les N autres » ; et « Réessayer » partout où quelque
// chose peut ne pas se charger (factures, suite de la commande, photo et vidéo en grand, ville de la météo).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const PIXEL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const jour = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

test('Rappels : rendez-vous datés d\'abord, cinq lignes, « Voir les 2 autres », et refermés à la réouverture', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const lot = s.db.batch();
  const rappel = (title, time, date = null, finLe = null) => lot.set(s.db.collection(`families/${fid}/reminders`).doc(), {
    title, kind: date ? 'rdv' : 'autre', time, repeat: date ? 'once' : 'daily', date, days: [], finLe,
    createdBy: 'Julie', createdAt: s.Timestamp.now(), lastAck: null,
  });
  rappel('Terminé', '06:00', null, jour(-2));
  rappel('Matin', '08:00');
  rappel('Midi', '12:00');
  rappel('Soir', '19:00');
  rappel('Nuit', '21:00');
  rappel('Kiné', '07:30', jour(9));
  rappel('Docteur', '15:30', jour(3));
  await lot.commit();
  await g.ouvrirTuile(julie, 'agenda');
  const titres = () => julie.page.locator('#reminders .reminder-title:visible').allInnerTexts();
  const plus = julie.page.locator('.voir-autres:visible');
  await plus.waitFor();
  assert.deepStrictEqual(await titres(), ['Docteur', 'Kiné', 'Matin', 'Midi', 'Soir']);
  assert.strictEqual(await plus.innerText(), 'Voir les 2 autres');
  // L'autre onglet n'a pas ce bouton.
  await julie.page.click('#agenda-onglets [data-onglet="anniversaires"]');
  assert.strictEqual(await plus.count(), 0);
  await julie.page.click('#agenda-onglets [data-onglet="agenda"]');
  await plus.click();
  assert.deepStrictEqual(await titres(), ['Docteur', 'Kiné', 'Matin', 'Midi', 'Soir', 'Nuit', 'Terminé']);
  assert.strictEqual(await plus.count(), 0);
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'agenda');
  assert.strictEqual((await titres()).length, 5, 'page rouverte : cinq lignes');
  // Un rappel tout neuf qui tomberait sous le bouton : la liste s'ouvre, on le voit arriver.
  await s.db.collection(`families/${fid}/reminders`).add({ title: 'Tisane', kind: 'autre', time: '20:00', repeat: 'daily', date: null, days: [], createdBy: 'Paul', createdAt: s.Timestamp.now(), lastAck: null });
  await julie.page.locator('#reminders li', { hasText: 'Tisane' }).waitFor({ state: 'visible' });
});

test('Factures et suite de la commande pas chargées : « Réessayer » les ramène', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const coupe = /\/(facturesFamille|finDeContrat)/;
  await julie.page.route(coupe, (r) => r.abort());
  await g.ouvrirProfil(julie);
  await julie.page.click('#btn-abo-page');
  await g.attendreVue(julie, 'view-abonnement');
  const encore = julie.page.locator('#factures-reessayer');
  await encore.waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#factures-vide').innerText(), 'Les factures n\'ont pas pu être chargées.');
  await julie.page.unroute(coupe);
  await encore.click();
  await julie.page.locator('#factures-liste li', { hasText: '60 €' }).waitFor();
  assert.strictEqual(await encore.isVisible(), false);
  banc.tolerer(julie, /Failed to load resource|net::|illisible|FunctionsError|access control/i);
});

test('Photo et vidéo en grand pas chargées : la petite reste, avec « Réessayer »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const envoi = (type, champ, i) => s.db.collection(`families/${fid}/posts`).add({
    type, text: `Envoi ${type}`, thumb: PIXEL, [champ]: `https://exemple.invalid/${type}`, authorUid: 'x', authorName: 'Marc',
    createdAt: banc.admin.firestore.Timestamp.fromMillis(Date.now() - i * 60_000), seenAt: null, hearts: 0,
  });
  const photo = (await envoi('photo', 'imageUrl', 1)).id;
  const video = (await envoi('video', 'videoUrl', 2)).id;
  let coupe = true;
  await julie.page.route('https://exemple.invalid/photo', (r) => (coupe ? r.abort() : r.fulfill({ contentType: 'image/jpeg', body: Buffer.from(PIXEL.split(',')[1], 'base64') })));
  await julie.page.route('https://exemple.invalid/video', (r) => r.abort());
  const legende = julie.page.locator('#viewer-caption');
  const encore = legende.locator('.reessayer');
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.locator(`#photos li[data-post="${photo}"] .shot-frame`).click();
  await encore.waitFor({ state: 'visible' });
  assert.match(await legende.innerText(), /Envoi photo\s*La photo n'a pas pu être chargée en grand\./);
  assert.match(await julie.page.getAttribute('#viewer-img', 'src'), /^data:/, 'la petite reste');
  coupe = false;
  await encore.click();
  await julie.page.waitForFunction(() => /exemple\.invalid/.test(document.getElementById('viewer-img').src) && !document.querySelector('#viewer-caption .reessayer'));
  assert.strictEqual(await legende.innerText(), 'Envoi photo');
  await julie.page.goBack();
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'videos');
  await julie.page.locator(`#videos li[data-post="${video}"] .shot-frame`).click();
  await encore.waitFor({ state: 'visible' });
  assert.match(await legende.innerText(), /La vidéo n'a pas pu être chargée\./);
  assert.strictEqual(await julie.page.locator('#viewer-img').isVisible(), true, 'sa vignette, pas un carré vide');
  banc.tolerer(julie, /Failed to load resource|net::|Grande photo|MediaError|access control/i);
});

test('QR code d\'invitation et ville de la météo pas chargés : « Réessayer » les ramène', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.prevoirIncidents(/script non chargé : qrcode\.js/);
  const { page } = julie;
  await page.route(/vendor\/qrcode\.js/, (r) => r.abort());
  await page.evaluate(() => { delete window.qrcode; });
  await g.rechargerAccueil(julie);
  await g.ouvrirTuile(julie, 'invite');
  const qr = page.locator('#invite-qr .reessayer');
  await qr.waitFor({ state: 'visible' });
  await page.unroute(/vendor\/qrcode\.js/);
  await qr.click();
  await page.locator('#invite-qr svg').waitFor({ state: 'visible' });
  await g.retourAccueil(julie);

  const villes = /geo\.api\.gouv\.fr|data\.geopf\.fr/;
  await page.route(villes, (r) => r.abort());
  await g.ouvrirTuile(julie, 'settings');
  await page.click('#meteo-card .setting-modify');
  await page.fill('#meteo-ville', '69650');
  const encore = page.locator('#meteo-error .reessayer');
  await encore.waitFor({ state: 'visible' });
  await page.unroute(villes);
  await encore.click();
  await page.locator('#meteo-villes button', { hasText: 'Quincieux' }).waitFor({ state: 'visible' });
  assert.strictEqual(await page.locator('#meteo-error').isVisible(), false);
  banc.tolerer(julie, /Failed to load resource|net::|Recherche de ville|console\.error : Event |access control/i);
});
