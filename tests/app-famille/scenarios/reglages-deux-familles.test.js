// Réglages « La tablette » (4e passe, 01/01) : un proche responsable de deux familles touche une notification de l'autre
// famille pendant un réglage. Rien de ce qu'il réglait chez Mamie Emma ne doit arriver chez Papi Jean.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

async function paulDansDeuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const { fid: jean } = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  // Paul, déjà connu, entre chez Mamie Emma comme responsable.
  const fiche = (await g.liste(`families/${jean}/members`)).find((m) => m.email === 'paul@exemple.fr');
  const { id: uid, ...champs } = fiche;
  await s.db.doc(`families/${emma}/members/${uid}`).set(champs);
  await s.db.doc(`families/${emma}`).update({ admins: [uid], 'options.sos': false, sosOrdre: s.FieldValue.delete() });
  await s.db.doc(`families/${jean}`).update({ 'options.sos': false, sosOrdre: s.FieldValue.delete() });
  for (const fid of [emma, jean]) {
    const tab = (await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'tablette');
    for (const m of tab) await s.db.doc(`families/${fid}/members/${m.id}`).update({ lastOnline: s.Timestamp.now(), wifi: { ssid: fid === emma ? 'Box-Emma' : 'Box-Jean' } });
  }
  const sur = async (fid, nom, ferme = true) => {
    await paul.page.evaluate((f) => window.papoteOuvrir(`/?famille=${f}`), fid);
    await paul.page.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor({ state: 'attached' });
    await g.attendreVue(paul, 'view-home');
    if (ferme) await g.fermerAccueil(paul);
  };
  const versJean = (ferme) => sur(jean, 'Papi Jean', ferme);
  const versEmma = async () => { await sur(emma, 'Mamie Emma'); await g.ouvrirTuile(paul, 'settings'); await paul.page.locator('#sos-ordre-card').waitFor({ state: 'visible' }); };
  await versEmma();
  return { paul, emma, jean, versJean, versEmma };
}

test('Deux familles : une fenêtre de réglage ouverte ne suit pas dans l\'autre famille', async () => {
  const { paul, emma, jean, versJean, versEmma } = await paulDansDeuxFamilles();
  const restees = {};
  const ouvrirs = {
    accueil: async () => { await paul.page.click('#accueil-modify'); await fenetre(paul).locator('[data-accueil=visages]').waitFor(); await paul.page.waitForTimeout(600); await fenetre(paul).locator('[data-accueil=visages]').click(); },
    raccrocher: async () => { await paul.page.click('#opt-raccrocher'); await fenetre(paul).locator('button', { hasText: 'Enlever' }).waitFor(); },
    redemarrer: async () => { await paul.page.click('#remote-card summary'); await paul.page.click('#remote-card [data-cmd=restart]'); await fenetre(paul).locator('button', { hasText: 'Redémarrer' }).waitFor(); },
    camera: async () => { await paul.page.click('#btn-verif-camera'); await fenetre(paul).waitFor(); },
    wifi: async () => { await paul.page.click('#wifi-modify'); await paul.page.locator('#sheet-wifi').waitFor({ state: 'visible' }); },
  };
  for (const [nom, ouvrir] of Object.entries(ouvrirs)) {
    await ouvrir();
    await versJean(false);
    await paul.page.waitForTimeout(300);
    if (process.env.CAP) await paul.page.screenshot({ path: `${process.env.CAP}/familles-${nom}.png` });
    restees[nom] = await fenetre(paul).count() + Number(await paul.page.locator('#sheet-wifi').isVisible());
    if (restees[nom] && nom === 'accueil') {
      await paul.page.waitForTimeout(600);
      await fenetre(paul).locator('button', { hasText: 'Enregistrer' }).click();
      await paul.page.waitForTimeout(1500);
      console.log('CHEZ JEAN', JSON.stringify((await g.lire(`families/${jean}`)).options), 'CHEZ EMMA', JSON.stringify((await g.lire(`families/${emma}`)).options));
    }
    await paul.page.reload();
    await g.attendreVue(paul, 'view-home');
    await versEmma();
  }
  console.log('RESTEES', JSON.stringify(restees));
  assert.deepStrictEqual(restees, { accueil: 0, raccrocher: 0, redemarrer: 0, camera: 0, wifi: 0 });
  assert.notStrictEqual((await g.lire(`families/${jean}`)).options?.accueil, 'visages');
});

test('Deux familles : SOS et ordre d\'appel en train de s\'enregistrer vont chez Mamie Emma, jamais chez Papi Jean', async () => {
  const { paul, emma, jean, versJean } = await paulDansDeuxFamilles();
  await paul.page.click('#sos-ordre-card .setting-modify');
  await paul.page.locator('[data-reglage="sos-ordre-card"]').waitFor({ state: 'visible' });
  await paul.page.waitForTimeout(600);
  await paul.page.click('#sos-ordre-liste .monter');
  await paul.page.locator('#opt-sos').setChecked(true);
  const r = banc.retenue();
  const motif = /\/google\.firestore\.v1\.Firestore\/Write\//;
  const tenir = (route) => r.tenir(route);
  await paul.context.route(motif, tenir);
  await paul.page.click('[data-reglage="sos-ordre-card"] button[type=submit]');
  await paul.page.waitForTimeout(500);
  await versJean();
  r.lacher();
  await paul.context.unroute(motif, tenir).catch(() => {});
  await paul.page.waitForTimeout(4000);
  const [e, j] = [await g.lire(`families/${emma}`), await g.lire(`families/${jean}`)];
  console.log('ORDRE', JSON.stringify({ emma: [e.options?.sos, e.sosOrdre?.length], jean: [j.options?.sos, j.sosOrdre?.length] }));
  assert.deepStrictEqual([e.options?.sos, e.sosOrdre?.length], [true, 2]);
  assert.strictEqual(j.sosOrdre, undefined);
});

test('Deux familles : la tablette muette de Mamie Emma ne rend pas muette celle de Papi Jean', async () => {
  const { paul, versJean } = await paulDansDeuxFamilles();
  await paul.page.click('#remote-card summary');
  await paul.page.click('#remote-card [data-cmd=status]');
  await paul.page.locator('#tablette-etat', { hasText: 'Ne répond pas' }).waitFor({ timeout: 20_000 });
  await g.repondre(paul, 'OK');
  await versJean();
  await g.ouvrirTuile(paul, 'settings');
  await paul.page.locator('#sos-ordre-card').waitFor({ state: 'visible' });
  await paul.page.waitForTimeout(1000);
  const etat = await paul.page.locator('#tablette-etat').innerText();
  console.log('ETATJEAN', etat);
  assert.match(etat, /En ligne/);
});
