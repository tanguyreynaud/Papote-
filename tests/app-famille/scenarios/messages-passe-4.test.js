// Écran Messages, 4e passe (01/01) : message commencé retrouvé après « Changer de famille » même si l'appli a été fermée ;
// premier message en attente, appli rouverte : on peut encore écrire ; téléphone plein sans réseau : le texte revient ;
// journée pleine, page quittée : dit ; Mamie appelle ou lance un SOS pendant le menu d'un message.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const RESEAU = /ERR_|net::|WebChannel|Could not reach|mis en attente|nouvel essai|permission|PERMISSION|insufficient|Envoi gardé|console\.error : null|AbortError|écriture abandonnée|Failed to fetch/i;
const ecrits = async (fid) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'message');
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const image = (t, nom) => (process.env.IMAGES ? t.page.screenshot({ path: `${process.env.IMAGES}/${nom}.png` }) : null);
const lienDe = (code, pour) => `?code=${code}&pour=${encodeURIComponent(pour)}`;
async function changer(t, nom) {
  await t.page.click('#family-switch');
  await fenetre(t).locator('.famille-carte', { hasText: nom }).waitFor();
  await g.repondre(t, nom);
  await t.page.locator('#family-switch', { hasText: `Pour ${nom}` }).waitFor();
  await g.attendreVue(t, 'view-home');
}
async function julieSeule() {
  const julie = await banc.telephone('Julie');
  const famille = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  banc.tolerer(julie, RESEAU);
  return { julie, p: julie.page, ...famille };
}

test('Deux familles : message commencé chez Emma, appli fermée puis rouverte chez Jean : il est retrouvé chez Emma', async () => {
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const uid = (await g.lire(`families/${await paul.page.evaluate(() => localStorage.getItem('papote.fid'))}`)).createdBy;
  await banc.s.db.doc(`families/${emma}/members/${uid}`).set({ name: 'Paul', genre: 'homme', role: 'member', status: 'active', uid, email: 'paul@exemple.fr', joinedAt: banc.s.Timestamp.now() });
  banc.tolerer(paul, RESEAU);
  const { code } = await g.lire(`families/${emma}`);
  await g.ouvrir(paul, lienDe(code, 'Mamie Emma'));
  await paul.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  await g.fermerAccueil(paul);
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.fill('#message-text', 'Mamie, on arrive samedi');
  await g.retourAccueil(paul);
  await changer(paul, 'Papi Jean');
  await g.fermerAppli(paul);
  await g.ouvrir(paul);
  await paul.page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
  await g.attendreVue(paul, 'view-home');
  await g.ouvrirTuile(paul, 'messages');
  assert.strictEqual(await paul.page.inputValue('#message-text'), '');
  await g.retourAccueil(paul);
  await changer(paul, 'Mamie Emma');
  await g.ouvrirTuile(paul, 'messages');
  assert.strictEqual(await paul.page.inputValue('#message-text'), 'Mamie, on arrive samedi');

  // Réseau qui ne laisse rien passer, un message en attente chez Jean (aucun autre message) : sa carte est toujours là après un détour chez Emma.
  await g.retourAccueil(paul);
  await changer(paul, 'Papi Jean');
  await g.reseau(paul, true);
  await g.ouvrirTuile(paul, 'messages');
  await paul.page.fill('#message-text', 'Salut Papi');
  await paul.page.click('#btn-message');
  let muet = true;
  await paul.context.route(/google\.firestore/, (route) => (muet ? route.abort('failed') : route.fallback()));
  const carte = paul.page.locator('#messages .en-route', { hasText: 'Salut Papi' });
  await carte.locator('.bubble-del').waitFor();
  await g.reseau(paul, false);
  await g.retourAccueil(paul);
  await changer(paul, 'Mamie Emma');
  await g.ouvrirTuile(paul, 'messages');
  assert.strictEqual(await carte.count(), 0);
  await g.retourAccueil(paul);
  await changer(paul, 'Papi Jean');
  await g.ouvrirTuile(paul, 'messages');
  await carte.waitFor({ timeout: 8000 });
  muet = false;
  banc.tolerer(paul, RESEAU);
});

test('Premier message en attente, appli rouverte avec un serveur muet : on peut encore écrire ; supprimé, la page n\'est pas blanche', async () => {
  const { julie, p } = await julieSeule();
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#messages-empty').waitFor();
  await g.reseau(julie, true);
  await p.fill('#message-text', 'Le premier');
  await p.click('#btn-message');
  await p.locator('#messages .en-route .bubble-del').waitFor();
  let muet = true;
  await julie.context.route(/google\.firestore/, (route) => (muet ? route.abort('failed') : route.fallback()));
  await g.reseau(julie, false);
  await g.fermerAppli(julie);
  await g.ouvrir(julie);
  const q = julie.page;
  await g.attendreVue(julie, 'view-home', 60_000);
  await g.ouvrirTuile(julie, 'messages');
  await q.locator('#messages .en-route .bubble-del').waitFor();
  await q.waitForTimeout(2500);
  await image(julie, 'rouverte');
  const ecrire = await q.locator('#message-text').isVisible();
  muet = false;
  banc.tolerer(julie, RESEAU);
  assert.ok(ecrire, 'le champ est là');
});

test('Seul message en attente supprimé : « Aucun message » revient', async () => {
  const { julie, p } = await julieSeule();
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#messages-empty').waitFor();
  await g.reseau(julie, true);
  await p.fill('#message-text', 'Le premier');
  await p.click('#btn-message');
  await p.locator('#messages .en-route .bubble-del').click();
  await g.repondre(julie, 'Supprimer');
  await g.faitBref(julie, 'Message supprimé');
  await p.waitForTimeout(500);
  await image(julie, 'vide');
  assert.ok(await p.locator('#messages-empty').isVisible());
  await g.reseau(julie, false);
  banc.tolerer(julie, RESEAU);
});

test('Téléphone plein et sans réseau : le message revient dans le champ, pas de carte « En attente » qui ne partira jamais', async () => {
  const { julie, p, fid } = await julieSeule();
  await g.ouvrirTuile(julie, 'messages');
  await p.evaluate(() => {
    const ajouter = IDBObjectStore.prototype.add;
    window.__rendre = () => { IDBObjectStore.prototype.add = ajouter; };
    IDBObjectStore.prototype.add = function plein(...v) { const r = ajouter.apply(this, v); this.transaction.abort(); return r; };
  });
  await g.reseau(julie, true);
  await p.fill('#message-text', 'On passe à 15 h');
  await p.click('#btn-message');
  await fenetre(julie).filter({ hasText: "L'envoi a échoué" }).waitFor();
  await fenetre(julie).locator('button').last().click();
  await p.waitForTimeout(500);
  await image(julie, 'plein');
  assert.deepStrictEqual({ champ: await p.inputValue('#message-text'), cartes: await p.locator('#messages .en-route').count() }, { champ: 'On passe à 15 h', cartes: 0 });
  await p.evaluate(() => window.__rendre());
  await g.reseau(julie, false);
  await p.click('#btn-message');
  await g.attendreBase(async () => (await ecrits(fid)).length === 1, 'parti');
  banc.tolerer(julie, RESEAU);
});

test('Journée pleine, page quittée pendant « Envoi… » : le refus est dit, message tout prêt compris', async () => {
  const { julie, p, fid } = await julieSeule();
  await g.ouvrirTuile(julie, 'messages');
  await p.waitForTimeout(1500);
  const retenues = [];
  let lent = true;
  await julie.context.route(/\/google\.firestore\.v1\.Firestore\/Write/, (route) => { if (lent) retenues.push(route); else route.fallback(); });
  await banc.s.db.doc(`families/${fid}/compteurs/jour`).set({ bloqueJusqua: banc.s.Timestamp.fromMillis(Date.now() + 3600_000) }, { merge: true });
  const mot = await p.locator('.quick-msg').nth(2).textContent();
  await p.locator('.quick-msg').nth(2).click();
  await g.retourAccueil(julie);
  lent = false;
  for (const r of retenues) r.fallback().catch(() => {});
  await fenetre(julie).filter({ hasText: mot }).waitFor({ timeout: 15_000 });
  banc.tolerer(julie, RESEAU);
});

for (const [quoi, sonner, ecran] of [
  ['appelle', ({ fid, tab }) => banc.s.db.collection(`families/${fid}/calls`).add({ callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName: null,
    state: 'ringing', offer: null, answer: null, createdAt: banc.s.FieldValue.serverTimestamp(), endedAt: null }), '#incoming-answer'],
  ['lance un SOS', ({ fid, tab }) => banc.s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } }), '.dialog-sos button'],
]) {
  test(`Mamie ${quoi} pendant le menu d'un message : rien ne reste par-dessus`, async () => {
    const f = await julieSeule();
    const { julie, p, fid } = f;
    await banc.s.db.doc(`families/${fid}/posts/m1`).set({ type: 'message', text: 'Bravo Mamie', authorUid: 'u-lea', authorName: 'Léa', createdAt: banc.s.Timestamp.now(), seenAt: null, hearts: 0 });
    await g.ouvrirTuile(julie, 'messages');
    await p.locator('#messages li[data-post="m1"]').waitFor();
    await p.waitForTimeout(800);
    await g.appuiLong(julie, '#messages li[data-post="m1"] .msg-texte', 800);
    await p.locator('.reac-barre').waitFor();
    await sonner(f);
    await p.locator(ecran).first().waitFor();
    await p.waitForTimeout(700);
    await image(julie, quoi.replace(/ /g, '-'));
    const dessus = await p.locator(ecran).first().evaluate((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.contains(e) ? 'bouton' : e.className; });
    assert.strictEqual(dessus, 'bouton', 'le toucher arrive sur l\'appel');
    assert.strictEqual(await p.locator('.reac-voile').count(), 0);
    banc.tolerer(julie, RESEAU);
  });
}
