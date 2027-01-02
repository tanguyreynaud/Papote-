// Réglages « La tablette » (5e passe, 01/01) : deux choses en même temps. Un SOS pendant une demande à la tablette, le
// Wi-Fi refermé pendant que la demande part, le rôle de responsable retiré fenêtre ouverte.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;

const fenetres = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const RESEAUX = { state: 'done', reseaux: [{ ssid: 'Box', security: 'wpa2', signal: 3 }, { ssid: 'Neuve', security: 'wpa2', signal: 4 }] };

async function preparer(avant = null) {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await avant?.(julie, fid);
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  const fiche = s.db.doc(`families/${fid}/members/${tab.id}`);
  await fiche.update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Box' } });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#wifi-modify').waitFor({ state: 'visible' });
  const ordres = () => g.liste(`families/${fid}/commands`);
  const ordre = async (type) => {
    const o = await g.attendreBase(async () => (await ordres()).find((c) => c.type === type && c.state === 'pending'), `ordre ${type}`);
    return s.db.doc(`families/${fid}/commands/${o.id}`);
  };
  const sos = async () => {
    await fiche.update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } });
    await julie.page.locator('.dialog-sos').waitFor();
  };
  return { julie, fid, ordres, ordre, sos };
}
/** Les demandes partent, mais lentement : elles attendent jusqu'à la fonction rendue. */
async function demandesLentes(t) {
  const r = banc.retenue();
  const motif = /documents:commit/;
  const tenir = (route) => r.tenir(route);
  await t.context.route(motif, tenir);
  return async () => { r.lacher(); await t.context.unroute(motif, tenir).catch(() => {}); };
}

test('SOS pendant « Vérifier la tablette » : la réponse ne vient pas par-dessus sa fenêtre', async () => {
  const { julie, ordre, sos } = await preparer();
  await julie.page.click('#remote-card summary');
  await julie.page.click('#remote-card [data-cmd=status]');
  const o = await ordre('status');
  await sos();
  await o.update({ state: 'done', result: 'Wifi « Box », internet OK. Batterie 80 %.' });
  await julie.page.waitForTimeout(1500);
  assert.match((await fenetres(julie).allInnerTexts()).join('|'), /^Mamie Emma a appuyé sur SOS[^|]*$/);
});

test('SOS pendant une recherche de Wi-Fi qui rate : sa fenêtre reste, jusqu\'à ce qu\'on y réponde', async () => {
  const { julie, ordre, sos } = await preparer();
  await julie.page.click('#wifi-modify');
  const o = await ordre('wifiScan');
  await sos();
  await o.update({ state: 'failed', result: 'x' });
  await julie.page.waitForTimeout(1500);
  const fermer = fenetres(julie).locator('button', { hasText: 'Fermer' });
  if (await fermer.count()) await fermer.last().click();
  await julie.page.waitForTimeout(1000);
  assert.strictEqual(await julie.page.locator('.dialog-sos').isVisible(), true);
  await julie.page.locator('.dialog-sos button', { hasText: 'Plus tard' }).click();
  await julie.page.locator('#wifi-scan-info', { hasText: 'n\'a pas pu chercher' }).waitFor();
  // Sans SOS : « Fermer » referme aussi la feuille, et le Retour suivant quitte Réglages comme d'habitude.
  await julie.page.click('#btn-wifi-scan');
  await (await ordre('wifiScan')).update({ state: 'failed', result: 'x' });
  await fermer.waitFor();
  await julie.page.waitForTimeout(600);
  await fermer.click();
  await julie.page.locator('#sheet-wifi').waitFor({ state: 'hidden' });
  await julie.page.waitForTimeout(400);
  assert.strictEqual(await julie.page.locator('#view-settings').isVisible(), true);
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home');
});

test('Wi-Fi refermé pendant que la demande part : la tablette ne change pas de réseau', async () => {
  const { julie, ordres, ordre } = await preparer();
  await julie.page.click('#wifi-modify');
  await (await ordre('wifiScan')).update(RESEAUX);
  await julie.page.locator('.wifi-choice', { hasText: 'Neuve' }).click();
  await julie.page.fill('.mdp-wifi', 'motdepasse1');
  const lacher = await demandesLentes(julie);
  await julie.page.click('.wifi-join button[type=submit]');
  await julie.page.waitForTimeout(800);
  await julie.page.click('#wifi-close');
  await julie.page.waitForTimeout(300);
  await lacher();
  await julie.page.waitForTimeout(2500);
  assert.deepStrictEqual((await ordres()).filter((c) => c.type === 'wifi'), []);
});

test('Wi-Fi refermé puis rouvert pendant que la recherche part : une seule recherche, le mot de passe tapé reste', async () => {
  const { julie, ordres, fid } = await preparer();
  const lacher = await demandesLentes(julie);
  await julie.page.click('#wifi-modify');
  await julie.page.waitForTimeout(700);
  await julie.page.click('#wifi-close');
  await julie.page.locator('#sheet-wifi').waitFor({ state: 'hidden' });
  await julie.page.click('#wifi-modify');
  await julie.page.waitForTimeout(700);
  await lacher();
  await julie.page.waitForTimeout(2000);
  const [premiere, seconde] = await ordres();
  const repondre = (c) => s.db.doc(`families/${fid}/commands/${c.id}`).update(RESEAUX);
  await repondre(premiere);
  await julie.page.locator('.wifi-choice', { hasText: 'Neuve' }).click();
  await julie.page.fill('.mdp-wifi', 'motdepasse1');
  if (seconde) await repondre(seconde);
  await julie.page.waitForTimeout(1000);
  assert.strictEqual(seconde, undefined);
  assert.strictEqual(await julie.page.locator('.mdp-wifi').inputValue(), 'motdepasse1');
});

test('Plus responsable, Wi-Fi ou question ouverte : tout se ferme', async () => {
  let paul;
  const { fid } = await preparer(async (julie, f) => {
    paul = await banc.telephone('Paul');
    await g.rejoindre(julie, f, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  });
  const puid = (await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Paul').id;
  const ref = s.db.doc(`families/${fid}`);
  await ref.update({ admins: s.FieldValue.arrayUnion(puid) });
  await g.ouvrirTuile(paul, 'settings');
  for (const bouton of ['#wifi-modify', '#opt-raccrocher']) {
    await ref.update({ admins: s.FieldValue.arrayUnion(puid) });
    await paul.page.locator('[data-reglages-choix="tablette"]:visible').click();
    await paul.page.click(bouton);
    await paul.page.waitForTimeout(600);
    await ref.update({ admins: s.FieldValue.arrayRemove(puid) });
    await paul.page.locator('#toast', { hasText: 'plus responsable' }).waitFor();
    await paul.page.waitForTimeout(300);
    assert.strictEqual(await fenetres(paul).count() + Number(await paul.page.locator('#sheet-wifi').isVisible()), 0, bouton);
    await paul.page.locator('#toast').waitFor({ state: 'hidden' });
  }
});
