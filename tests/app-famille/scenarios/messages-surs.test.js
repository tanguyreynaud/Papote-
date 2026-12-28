// Les messages qui affirment quelque chose de grave (Tanguy, 25/12 : « Vous ne faites plus partie de la famille » était
// affiché à tort). Chacun n'est affiché que si le serveur l'a dit : jamais sur une coupure, une attente trop longue, une
// copie gardée dans le téléphone ou une horloge fausse.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;
banc.brancher();

const REGLES = fs.readFileSync(path.join(__dirname, '..', '.regles', 'firestore.rules'), 'utf8');
async function regles(content) {
  const hote = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8087';
  const r = await fetch(`http://${hote}/emulator/v1/projects/${banc.PROJET}/databases/europe:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
  });
  assert.ok(r.ok, `règles de l'émulateur : ${r.status} ${await r.text()}`);
}
test.beforeEach(() => regles(REGLES)); // aussi après un essai raté en plein refus

const FIRESTORE = /google\.firestore\.v1\.Firestore|firestore\.googleapis\.com/;
const VOULU = /permission|Could not reach Cloud Firestore|WebChannelConnection|net::ERR_FAILED|Failed to load resource|access control checks/i;
const ECRITURES = /Firestore\/Write\//;

/** Le téléphone se croit `minutes` plus tard (ou plus tôt) que l'heure vraie. */
const fausseHeure = (tel, minutes) => tel.context.addInitScript((ecart) => {
  const Vraie = Date;
  class Fausse extends Vraie {
    constructor(...a) { if (a.length) super(...a); else super(Vraie.now() + ecart); }
    static now() { return Vraie.now() + ecart; }
  }
  window.Date = Fausse;
}, minutes * 60_000);

/** Tout ce que l'écran d'appel a dit, dans l'ordre. */
const noterStatuts = (tel) => tel.page.evaluate(() => {
  window.__statuts = [];
  const el = document.getElementById('call-status');
  new MutationObserver(() => { const t = el.textContent.trim(); if (t && window.__statuts.at(-1) !== t) window.__statuts.push(t); })
    .observe(el, { childList: true, characterData: true, subtree: true });
});
const statuts = (tel) => tel.page.evaluate(() => window.__statuts);

async function famille(avant = async () => {}) {
  const julie = await banc.telephone('Julie');
  await avant(julie);
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const membres = await g.liste(`families/${fid}/members`);
  const uid = membres.find((m) => m.email === 'julie@exemple.fr').id;
  const tabUid = membres.find((m) => m.role === 'tablette' && m.lastOnline)?.id || membres.find((m) => m.role === 'tablette').id;
  return { julie, fid, tab, uid, tabUid };
}
const appelSansOffre = async (fid, tab, vers) => {
  const ref = s.db.collection(`families/${fid}/calls`).doc();
  await ref.set({ callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: vers, calleeName: null, state: 'ringing', offer: null, answer: null,
    createdAt: s.FieldValue.serverTimestamp(), endedAt: null });
  return ref;
};

test('« Répondre » alors que la tablette n\'arrive pas à préparer la liaison : personne n\'a répondu, jamais « Un autre proche a déjà répondu »', async () => {
  const { julie, fid, tab, uid } = await famille();
  await noterStatuts(julie);
  await appelSansOffre(fid, tab, uid);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 30_000 });
  const dits = await statuts(julie);
  assert.ok(!dits.some((t) => /autre proche/.test(t)), `personne n'a répondu : ${JSON.stringify(dits)}`);
  assert.match(dits.at(-1), /n'a pas pu démarrer/, JSON.stringify(dits));
});

test('Appel refusé ailleurs pendant « Connexion… » : « ne sonne plus », jamais « Un autre proche a déjà répondu »', async () => {
  const { julie, fid, tab, uid } = await famille();
  await noterStatuts(julie);
  const ref = await appelSansOffre(fid, tab, uid);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await julie.page.waitForTimeout(1_500);
  await ref.update({ state: 'declined', endedAt: s.FieldValue.serverTimestamp() });
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 30_000 });
  const dits = await statuts(julie);
  assert.ok(!dits.some((t) => /autre proche/.test(t)), `personne n'a répondu : ${JSON.stringify(dits)}`);
  assert.match(dits.at(-1), /ne sonne plus/, JSON.stringify(dits));
});

test('Notification « Mamie vous appelle » touchée sans que le serveur réponde : jamais « L\'appel est terminé », Mamie sonne encore', async () => {
  const { julie, fid, tab, uid } = await famille();
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`); // appli fermée
  const ref = await appelSansOffre(fid, tab, uid);
  await julie.context.route(FIRESTORE, (r) => r.abort());
  await julie.context.addInitScript(() => {
    window.__statuts = [];
    document.addEventListener('DOMContentLoaded', () => {
      const el = document.getElementById('call-status');
      if (el) new MutationObserver(() => { const t = el.textContent.trim(); if (t) window.__statuts.push(t); }).observe(el, { childList: true, characterData: true, subtree: true });
    });
  });
  await g.ouvrir(julie, `?appel=${ref.id}`);
  await julie.page.locator('#call').waitFor({ state: 'visible', timeout: 10_000 });
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 30_000 });
  const dits = await statuts(julie);
  assert.strictEqual((await ref.get()).get('state'), 'ringing');
  assert.ok(!dits.some((t) => /terminé/.test(t)), `Mamie sonne encore : ${JSON.stringify(dits)}`);
  assert.match(dits.at(-1), /n'a pas pu démarrer/, JSON.stringify(dits));
  await julie.context.unroute(FIRESTORE);
  banc.tolerer(julie, VOULU);
});

for (const minutes of [-10, 40]) {
  test(`Téléphone ${minutes < 0 ? 'en retard' : 'en avance'} de ${Math.abs(minutes)} minutes : le SOS de Mamie s'affiche quand même`, async () => {
    const { julie, fid, tabUid } = await famille((t) => fausseHeure(t, minutes));
    await s.db.doc(`families/${fid}/members/${tabUid}`).update({ sos: { debut: Date.now(), fin: '', uid: '', nom: '' } });
    await julie.page.locator('.dialog-back:not(.closing) .dialog.dialog-sos .dialog-title', { hasText: 'a appuyé sur SOS' })
      .waitFor({ timeout: 10_000 }).catch(() => assert.fail('SOS en cours jamais montré'));
  });
}

test('Téléphone en avance de 4 heures : jamais « La tablette ne répond plus » quand elle vient de donner signe', async () => {
  const { julie, fid, tabUid } = await famille((t) => fausseHeure(t, 240));
  await s.db.doc(`families/${fid}/members/${tabUid}`).update({ lastOnline: s.FieldValue.serverTimestamp(), battery: { level: 80, charging: true } });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.locator('#tablet-chip').waitFor();
  await julie.page.waitForTimeout(4_000);
  const mot = await julie.page.locator('#activity').textContent();
  assert.doesNotMatch(mot, /ne répond plus/, 'la tablette vient de donner signe');
  assert.match(await julie.page.locator('#tablet-chip').getAttribute('aria-label'), /en ligne/);
});

test('Message pas encore reçu par le serveur : « Envoi… » dans la conversation, « Envoyé, pas vu » seulement une fois arrivé', async () => {
  const { julie, fid } = await famille();
  const messages = async () => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'message');
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.locator('#message-text').waitFor();
  await julie.context.route(ECRITURES, (r) => r.abort());
  await julie.page.fill('#message-text', 'Bisous');
  await julie.page.click('#btn-message');
  const badge = julie.page.locator('#messages li.msg.mine:not(.en-route)', { hasText: 'Bisous' }).locator('.msg-vu');
  await badge.waitFor({ timeout: 25_000 });
  assert.strictEqual((await messages()).length, 0, 'rien n\'est arrivé');
  assert.strictEqual((await badge.textContent()).trim(), 'Envoi…');
  await julie.context.unroute(ECRITURES);
  await julie.page.locator('#messages li.msg.mine .msg-vu', { hasText: 'Envoyé, pas vu' }).waitFor({ timeout: 60_000 });
  assert.strictEqual((await messages()).length, 1);
  banc.tolerer(julie, VOULU);
});

test('Quitter la famille refusé par le serveur : pas dit comme fait, Paul est toujours dans la famille', async () => {
  const { julie, fid } = await famille();
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await regles(REGLES.replace(/allow delete: if signedIn\(\) && uid == request\.auth\.uid\s+&& get\(familyPath/, (m) => m.replace('signedIn()', 'false && signedIn()')));
  const erreur = await paul.page.evaluate(async (f) => {
    const m = await import('/js/firebase.js');
    try { await m.leaveFamily(f, m.auth.currentUser.uid); return ''; } catch (e) { return e.code || e.name; }
  }, fid);
  await regles(REGLES);
  assert.ok((await g.liste(`families/${fid}/members`)).some((m) => m.email === 'paul@exemple.fr'));
  assert.strictEqual(erreur, 'permission-denied', 'le départ n\'a pas eu lieu : l\'appli doit le savoir');
});

test('Cloche : SOS dont seul le 1er appel est fini (la tablette rappelle ou téléphone aux proches) : pas encore « personne n\'a pu répondre » ; dit après le 2e', async () => {
  const { julie, fid, tab } = await famille();
  const essai = (nom, state) => s.db.collection(`families/${fid}/calls`).add({ callerUid: tab.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName: nom,
    state, offer: null, answer: null, createdAt: s.FieldValue.serverTimestamp(), endedAt: s.FieldValue.serverTimestamp() });
  await essai('SOS', 'missed');
  const ligne = julie.page.locator('#notifs li.n-sos .notif-body p').first();
  await julie.page.waitForFunction(() => /a appuyé sur SOS/.test(document.getElementById('notifs').textContent), null, { timeout: 10_000 });
  assert.strictEqual(await ligne.textContent(), 'Mamie Emma a appuyé sur SOS');
  await essai('SOS 2', 'missed');
  await julie.page.waitForFunction(() => /appuyé sur SOS : personne n'a pu répondre/.test(document.getElementById('notifs').textContent), null, { timeout: 10_000 });
});
