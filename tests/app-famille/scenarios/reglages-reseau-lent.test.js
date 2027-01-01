// Réglages « La tablette » (4e passe, 01/01) : ce qui se passe pendant que « Enregistrer » attend le serveur.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const s = banc.s;

const form = (t, carte) => t.page.locator(`[data-reglage="${carte}"]`);
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
async function modifier(t, carte) {
  await t.page.click(`#${carte} .setting-modify`);
  await form(t, carte).waitFor({ state: 'visible' });
  await t.page.waitForTimeout(600); // une fenêtre neuve ignore un toucher pendant 0,5 s
}
async function preparer() {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'settings');
  await julie.page.locator('#sleep-card').waitFor({ state: 'visible' });
  return { julie, fid, ref: s.db.doc(`families/${fid}`), famille: () => g.lire(`families/${fid}`) };
}
/** La base répond, mais lentement : les écritures attendent jusqu'à lacher(). */
async function baseLente(t) {
  const r = banc.retenue();
  const motif = /\/google\.firestore\.v1\.Firestore\/Write\//;
  const tenir = (route) => r.tenir(route);
  await t.context.route(motif, tenir);
  return { lacher: async () => { r.lacher(); await t.context.unroute(motif, tenir).catch(() => {}); } };
}

test('Pendant l\'enregistrement, la fenêtre ne se quitte pas et rien ne s\'y change : ce qui est affiché est ce qui est enregistré', async () => {
  const { julie, famille } = await preparer();
  const lente = await baseLente(julie);
  await modifier(julie, 'volume-card');
  await julie.page.fill('#volume-sonnerie', '40');
  await form(julie, 'volume-card').locator('button[type=submit]').click();
  await form(julie, 'volume-card').locator('button', { hasText: 'Un instant…' }).waitFor();
  const etat = await julie.page.evaluate(() => ({
    barre: document.getElementById('volume-appel').disabled,
    annuler: document.querySelector('[data-reglage="volume-card"] .setting-cancel').disabled,
  }));
  await fenetre(julie).locator('.dialog-croix').click();
  await julie.page.waitForTimeout(300);
  const question = await form(julie, 'volume-card').locator('.quitter-mot').isVisible();
  console.log('ETAT', JSON.stringify({ etat, question }));
  await lente.lacher();
  assert.deepStrictEqual({ etat, question }, { etat: { barre: true, annuler: true }, question: false });
  await form(julie, 'volume-card').waitFor({ state: 'hidden', timeout: 8000 });
  await g.attendreBase(async () => (await famille()).volumeSonnerie === 40, 'volume écrit');
  await modifier(julie, 'volume-card');
  assert.strictEqual(await julie.page.locator('#volume-appel').isDisabled(), false, 'rouverte : tout se règle de nouveau');
  assert.strictEqual(await form(julie, 'volume-card').locator('.setting-cancel').isDisabled(), false);
});

test('Une sonnerie en écoute se tait quand un appel arrive', async () => {
  const { julie } = await preparer();
  await modifier(julie, 'sons-card');
  await julie.page.locator('.son-essai').nth(1).click();
  await julie.page.locator('.son-essai.en-cours').waitFor();
  await julie.page.evaluate(() => { document.getElementById('incoming').hidden = false; });
  await julie.page.waitForTimeout(200);
  const n = await julie.page.locator('.son-essai.en-cours').count();
  console.log('ECOUTE', n);
  await julie.page.evaluate(() => { document.getElementById('incoming').hidden = true; });
  assert.strictEqual(n, 0);
});

test('Plus responsable pendant qu\'une fenêtre de réglage est ouverte : elle se ferme', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const ref = s.db.doc(`families/${fid}`);
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const puid = (await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Paul').id;
  await ref.update({ admins: s.FieldValue.arrayUnion(puid) });
  await g.ouvrirTuile(paul, 'settings');
  await paul.page.locator('#sleep-card').waitFor({ state: 'visible' });
  await modifier(paul, 'sleep-card');
  await ref.update({ admins: s.FieldValue.arrayRemove(puid) });
  await paul.page.locator('#sleep-card').waitFor({ state: 'hidden' });
  await paul.page.waitForTimeout(700);
  const ouverte = await form(paul, 'sleep-card').isVisible();
  console.log('RETIRE', ouverte, await paul.page.locator('.dialog-back:not(.closing) .dialog').allInnerTexts());
  assert.strictEqual(ouverte, false);
});

test('Wi-Fi changé : un seul réseau est marqué « Connectée »', async () => {
  const { julie, fid } = await preparer();
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  const fiche = s.db.doc(`families/${fid}/members/${tab.id}`);
  await fiche.update({ lastOnline: s.Timestamp.now(), wifi: { ssid: 'Ancienne' } });
  const ordre = async (type) => { let o; await g.attendreBase(async () => { o = (await g.liste(`families/${fid}/commands`)).find((c) => c.type === type && c.state === 'pending'); return !!o; }, `ordre ${type}`); return s.db.doc(`families/${fid}/commands/${o.id}`); };
  await julie.page.locator('#wifi-modify').click();
  await (await ordre('wifiScan')).update({ state: 'done', reseaux: [{ ssid: 'Ancienne', security: 'wpa2', signal: 3 }, { ssid: 'Nouvelle', security: 'wpa2', signal: 4 }] });
  await julie.page.locator('.wifi-choice', { hasText: 'Nouvelle' }).click();
  await julie.page.fill('.mdp-wifi', 'motdepasse1');
  await julie.page.click('.wifi-join button[type=submit]');
  await (await ordre('wifi')).update({ state: 'done', issue: 'connectee', result: 'La tablette est sur « Nouvelle ».' });
  await fiche.update({ wifi: { ssid: 'Nouvelle' } });
  await julie.page.locator('.wifi-statut.ok').waitFor();
  await julie.page.locator('#wifi-current', { hasText: 'Nouvelle' }).waitFor({ state: 'attached' });
  const lignes = await julie.page.locator('.wifi-choice').evaluateAll((l) => l.map((b) => `${b.querySelector('.wifi-name').textContent}:${b.querySelector('.wifi-state').textContent}`));
  console.log('WIFI', lignes);
  if (process.env.CAP) await julie.page.screenshot({ path: `${process.env.CAP}/wifi.png` });
  assert.deepStrictEqual(lignes.sort(), ['Ancienne:', 'Nouvelle:Connectée']);
});
