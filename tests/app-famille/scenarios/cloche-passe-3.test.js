// La cloche, 3e passe (1er janvier) : la fin d'un SOS n'est jamais réécrite par le suivant, les appels d'une tablette
// remplacée restent ceux de Mamie, ses essais chez Papote ne se voient pas, rien d'une famille ne passe dans une autre.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();
const HEURE = 3600e3;
const le = (h) => s.Timestamp.fromMillis(Date.now() - h * HEURE);
const capture = async (t, nom) => { if (process.env.PAPOTE_CAPTURE) { await t.page.waitForTimeout(700); await t.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/${nom}.png` }); } };
const lignes = (p) => p.locator('#notifs li .notif-body p:first-child').allTextContents();
const ligne = (p, texte) => p.waitForFunction((x) => [...document.querySelectorAll('#notifs li .notif-body p:first-child')].some((e) => e.textContent.replace(/\u00a0/g, ' ') === x), texte, { timeout: 10_000 });

async function depart() {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const fam = s.db.doc(`families/${fid}`);
  const moi = (await fam.collection('members').get()).docs.find((d) => d.data().name === 'Julie');
  await moi.ref.update({ joinedAt: le(900) });
  const appel = (id, h, plus) => fam.collection('calls').doc(id).set({ state: 'missed', callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName: null, answer: null, createdAt: le(h), endedAt: le(h), ...plus });
  return { julie, p: julie.page, fid, tab, fam, moi, appel };
}

test('SOS : sa fin reste vraie après le SOS suivant ; un seul essai dont on ignore la fin n\'accuse personne', async () => {
  const { julie, p, tab, fam, appel } = await depart();
  const tablette = fam.collection('members').doc(tab.tabletUid);
  const a = Date.now() - 50 * HEURE;
  await appel('s0', 100, { calleeName: 'SOS', state: 'ended' });
  await appel('s1', 50, { calleeName: 'SOS' });
  await appel('s2', 49.99, { calleeName: 'SOS 2' });
  await tablette.update({ sos: { debut: a, fin: 'pris', uid: 'paul', nom: 'Paul' } });
  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await ligne(p, 'Mamie Emma a appuyé sur SOS : Paul s\'en occupe');
  await appel('s3', 1, { calleeName: 'SOS', state: 'ended' });
  await tablette.update({ sos: { debut: Date.now() - HEURE, fin: 'arrete', uid: '', nom: '' } });
  await ligne(p, 'Mamie Emma a appuyé sur SOS : SOS arrêté sur la tablette');
  await capture(julie, 'sos');
  const vues = await lignes(p);
  assert.ok(vues.includes('Mamie Emma a appuyé sur SOS : Paul s\'en occupe'), vues.join(' | '));
  assert.ok(vues.includes('Mamie Emma a appuyé sur SOS'), vues.join(' | '));
  assert.ok(!vues.some((x) => /personne n'a pu/.test(x)), vues.join(' | '));
  await p.locator('#notifs li.n-sos').last().click();
  const f = p.locator('.dialog-sos');
  await f.waitFor();
  assert.match(await f.innerText(), /Ce SOS est terminé/);
  await f.getByRole('button', { name: 'OK' }).click();
});

test('tablette remplacée : ses anciens appels restent ceux de Mamie ; essais chez Papote tus ; après un décès, pas d\'appel proposé', async () => {
  const { julie, p, tab, fam, moi, appel } = await depart();
  const vieille = { callerUid: 'ancienne' };
  await appel('v1', 60, { ...vieille, calleeName: 'SOS' });
  await appel('v2', 59.99, { ...vieille, calleeName: 'SOS 2' });
  await appel('v3', 30, vieille);
  await fam.collection('calls').doc('p').set({ state: 'missed', callerUid: 'parti', callerName: 'Paul', answer: null, createdAt: le(20), endedAt: le(20) });
  await p.click('#btn-bell');
  await g.attendreVue(julie, 'view-notifs');
  await ligne(p, 'Appel manqué de Mamie Emma');
  await capture(julie, 'remplacee');
  let vues = await lignes(p);
  assert.ok(vues.includes('Mamie Emma a appuyé sur SOS : personne n\'a pu répondre'), vues.join(' | '));
  assert.strictEqual(vues.filter((x) => x === 'Mamie Emma n\'a pas répondu').length, 1, vues.join(' | '));

  await fam.update({ chezPapote: { essai: { motif: 'reparation', depuis: Date.now() - 10 * HEURE, uids: [tab.tabletUid, tab.callsUid] } } });
  await p.waitForTimeout(800);
  await appel('e1', 2, { calleeName: 'SOS' });
  await appel('e2', 1.99, { calleeName: 'SOS 2' });
  await fam.collection('members').doc(tab.tabletUid).update({ sos: { debut: Date.now() - 2 * HEURE, fin: '', uid: '', nom: '' } });
  await p.waitForTimeout(1500);
  await capture(julie, 'essai');
  vues = await lignes(p);
  assert.strictEqual(vues.filter((x) => /SOS/.test(x)).length, 1, vues.join(' | '));

  await fam.update({ chezPapote: s.FieldValue.delete(), fin: { etat: 'deces' } });
  await moi.ref.update({ telephone: '0612345678' });
  await p.waitForTimeout(800);
  await appel('d', 0.5, {});
  await ligne(p, 'Appel manqué de Mamie Emma');
  await p.waitForTimeout(800);
  await p.locator('#notifs li', { hasText: 'Appel manqué' }).first().click();
  await p.waitForTimeout(500);
  await capture(julie, 'deces');
  assert.strictEqual(await g.fenetresOuvertes(julie), 0);
  assert.strictEqual(await p.locator('#view-notifs').isVisible(), true);
});

test('changer de famille : ni ligne ni chiffre de la précédente', async () => {
  const { julie, p } = await depart();
  const vu = await p.evaluate(async () => {
    const n = await import('./js/notifs.js');
    n.startNotifs({ fid: 'a', uid: 'x', family: { name: 'Mamie Emma' }, member: {} });
    n.setNotifMembers([{ id: 'paul', name: 'Paul', role: 'famille', joinedAt: new Date() }]);
    n.setNotifReminders([{ id: 'r', title: 'Cachets du matin', lastAck: '2026-12-31T08:00' }]);
    n.stopNotifs();
    n.startNotifs({ fid: 'b', uid: 'x', family: { name: 'Papi Jean' }, member: {} });
    n.setNotifAnniversaires([]);
    return [document.getElementById('notifs').textContent, document.getElementById('nav-badge').hidden];
  });
  banc.tolerer?.(julie, /./);
  assert.deepStrictEqual(vu, ['', true]);
});
