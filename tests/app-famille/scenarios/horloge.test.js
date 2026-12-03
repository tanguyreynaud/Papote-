// Horloge du téléphone fausse (03/12) : des proches règlent leur téléphone à la main, quelques minutes en avance.
// L'appli comparait l'heure de l'appel (heure du serveur) à l'heure du téléphone : 5 minutes d'avance, et l'appel de
// Mamie ne sonnait jamais dans l'appli ouverte (jugé « vieux de 5 minutes »). Jamais joué : le banc et les vrais
// téléphones d'essai sont toujours à l'heure.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

/** Le téléphone se croit `minutes` plus tard (ou plus tôt) que l'heure vraie. */
async function fausseHeure(tel, minutes) {
  await tel.context.addInitScript((ecart) => {
    const Vraie = Date;
    class Fausse extends Vraie {
      constructor(...a) { if (a.length) super(...a); else super(Vraie.now() + ecart); }
      static now() { return Vraie.now() + ecart; }
    }
    window.Date = Fausse;
  }, minutes * 60_000);
}

for (const minutes of [5, -5]) {
  test(`téléphone ${minutes > 0 ? 'en avance' : 'en retard'} de 5 minutes : l'appel de Mamie sonne quand même, un vieil appel resté « en train de sonner » ne sonne pas`, async () => {
    const julie = await banc.telephone('Julie');
    await fausseHeure(julie, minutes);
    const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
    const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
    assert.ok(Math.abs(await julie.page.evaluate(() => Date.now()) - Date.now() - minutes * 60_000) < 5_000, 'le téléphone a bien la fausse heure');
    const mamie = await tablette.ouvrir(fid, tab);

    // Un appel resté « ringing » il y a 3 minutes (tablette éteinte en pleine sonnerie) : il ne doit pas sonner.
    await banc.s.db.collection(`families/${fid}/calls`).add({
      callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName: null, state: 'ringing', offer: null, answer: null,
      createdAt: new Date(Date.now() - 180_000), endedAt: null,
    });
    await julie.page.waitForTimeout(6_500);
    assert.ok(await julie.page.locator('#incoming').isHidden(), 'un appel vieux de 3 minutes ne sonne pas');

    // Mamie appelle maintenant : ça sonne, Julie répond, elles se parlent.
    const cid = await tablette.appeler(mamie, { vers: uid });
    await julie.page.locator('#incoming').waitFor({ state: 'visible', timeout: 10_000 })
      .catch(() => assert.fail('l\'appel de Mamie ne sonne pas sur un téléphone qui n\'est pas à l\'heure'));
    await julie.page.click('#incoming-answer');
    await tablette.prendreReponse(mamie, cid);
    await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
    await tablette.mediaVivant(mamie, { image: false });
    await julie.page.click('#call-hangup');
    await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().state === 'ended', 'appel terminé');
    await mamie.arreterRelais();
  });
}

// Copie gardée par un cache (CDN) : la réponse garde l'en-tête Date d'origine (40 min plus tôt) et dit son âge
// (« Age: 2400 »). Sans tenir compte de l'âge, l'appli croirait le serveur 40 min en retard : un vieil appel resté
// « en train de sonner » paraîtrait tout neuf et sonnerait (relecture Fable, 03/12).
test('heure du serveur lue sur une copie du cache (Date vieille de 40 min, Age: 2400) : rien ne se décale, un vieil appel ne sonne pas, celui de Mamie sonne', async () => {
  const julie = await banc.telephone('Julie');
  await julie.context.route('**/manifest.webmanifest?heure=*', (r) => r.fulfill({ status: 200, body: '', headers: {
    date: new Date(Date.now() - 2_400_000).toUTCString(), age: '2400', 'content-type': 'application/manifest+json',
  } }));
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await julie.page.reload(); // la mesure se fait au lancement de l'appli
  await g.attendreVue(julie, 'view-home', 30_000);

  await banc.s.db.collection(`families/${fid}/calls`).add({
    callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName: null, state: 'ringing', offer: null, answer: null,
    createdAt: new Date(Date.now() - 180_000), endedAt: null,
  });
  await julie.page.waitForTimeout(6_500);
  assert.ok(await julie.page.locator('#incoming').isHidden(), 'un appel vieux de 3 minutes ne sonne pas (l\'âge de la copie est compté)');

  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible', timeout: 10_000 });
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().state === 'ended', 'appel terminé');
  await mamie.arreterRelais();
});
