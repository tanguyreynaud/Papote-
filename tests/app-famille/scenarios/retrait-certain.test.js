// « Vous ne faites plus partie de la famille » (Tanguy, 25/12 : annoncé à tort en 4G, sa fiche était intacte). Seulement
// quand le serveur répond que la fiche n'existe plus ; jamais sur un refus passager ou une liste incomplète.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const REGLES = fs.readFileSync(path.join(__dirname, '..', '.regles', 'firestore.rules'), 'utf8');
const VOULU = /Entrée dans l'appli|Familles illisibles|permission|Could not reach Cloud Firestore|WebChannelConnection|net::ERR_FAILED|Failed to load resource|access control checks/i;
async function regles(content) {
  const hote = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8087';
  const r = await fetch(`http://${hote}/emulator/v1/projects/${banc.PROJET}/databases/europe:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
  });
  assert.ok(r.ok, `règles de l'émulateur : ${r.status} ${await r.text()}`);
}
// Les fiches des membres refusées à tout le monde, la sienne comprise ; le reste ne change pas.
const SANS_MEMBRES = REGLES.replace(/match \/members\/\{uid\} \{[\s\S]*?allow read: if isMember\(fid\);[\s\S]*?allow get: if signedIn\(\) && uid == request\.auth\.uid;/,
  (bloc) => bloc.replace('allow read: if isMember(fid);', '').replace(/allow read: if isAdmin\(\);(?=[^{}]*$)/, '').replace(/allow get: if signedIn\(\) && uid == request\.auth\.uid;$/, ''))
  .replace("allow read: if signedIn() && resource.data.get('uid', '') == request.auth.uid;", '');
test.beforeEach(() => regles(REGLES)); // aussi après un essai raté en plein refus

/** L'appli reste plus d'une minute derrière, puis revient : elle relit les membres. */
const revenir = (t) => t.page.evaluate(() => {
  const vrai = Date.now;
  const cacher = (v) => { Object.defineProperty(document, 'hidden', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
  cacher(true);
  Date.now = () => vrai() + 61_000;
  cacher(false);
  Date.now = vrai;
  delete document.hidden;
});
const annonce = (t) => t.page.getByText('Vous ne faites plus partie de la famille').count();
async function jamaisAnnonce(t, ms) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    assert.strictEqual(await annonce(t), 0, 'retrait annoncé alors que la fiche existe toujours');
    await t.page.waitForTimeout(100);
  }
}

async function traceRetrait(uid) {
  for (let i = 0; i < 100; i++) {
    const d = (await g.liste('incidentsAppels')).find((x) => x.raison === 'appli-retrait' && x.uid === uid);
    if (d) return d.detail;
    await new Promise((ok) => { setTimeout(ok, 300); });
  }
  return assert.fail('aucune trace du retrait écarté');
}
async function julieInstallee(avant = async () => {}) {
  const julie = await banc.telephone('Julie');
  await avant(julie);
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  return { julie, fid, uid };
}

test('Lecture des membres refusée un moment : aucun retrait annoncé, l\'appli reprend toute seule ; vrai retrait : annoncé', async () => {
  const { julie, fid, uid } = await julieInstallee();
  assert.notStrictEqual(SANS_MEMBRES, REGLES);
  const refus = julie.page.waitForEvent('console', { predicate: (m) => /Retrait non confirmé/.test(m.text()), timeout: 15_000 }).catch(() => null);
  await regles(SANS_MEMBRES);
  await revenir(julie);
  await jamaisAnnonce(julie, 4000);
  assert.ok(await refus, 'la lecture a bien été refusée');
  assert.strictEqual(await julie.page.evaluate(() => localStorage.getItem('papote.fid')), fid, 'la famille reste sur le téléphone');
  await g.attendreVue(julie, 'view-home');

  // Le serveur répond de nouveau : un changement de la base arrive à l'écran, sans rien toucher.
  await regles(REGLES);
  await s.db.doc(`families/${fid}/members/${uid}`).update({ name: 'Juliette' });
  // La trace pour Papote : ce qui a été refusé et l'état de la connexion, sans nom ni adresse.
  const trace = await traceRetrait(uid);
  assert.match(trace, /liste refusée \| fiche illisible permission-denied \| jeton valable \d+ min, revenu il y a -?\d+ s/);
  assert.doesNotMatch(trace, /Julie|@|Emma/);
  await g.ouvrirFamille(julie);
  await julie.page.locator('#members li', { hasText: 'Juliette' }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await annonce(julie), 0);

  banc.tolerer(julie, VOULU);
  // Fiche vraiment effacée : le message arrive.
  await s.db.doc(`families/${fid}/members/${uid}`).delete();
  assert.match(await g.texteFenetre(julie), /Vous ne faites plus partie de la famille de Mamie Emma/);
  await g.repondre(julie, 'OK');
  await g.attendreVue(julie, 'view-join');
});

test('Liste des membres arrivée sans ma fiche alors qu\'elle existe : aucun retrait annoncé, la liste est relue', async () => {
  // Une seule fois, au retour sur l'appli, la liste du serveur arrive sans Julie. Route posée AVANT le premier
  // chargement : WebKit garde sinon firebase.js en mémoire (même piège que mise-a-jour.test.js).
  const { julie } = await julieInstallee((t) => t.context.route('**/js/firebase.js*', async (route) => {
    const r = await route.fetch();
    const avant = await r.text();
    const body = avant.replace('callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })), fromCache);',
      'const sansMoi = !fromCache && window.__sansMoi; if (sansMoi) { window.__sansMoi = false; window.__faite = true; }'
      + ' callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => !sansMoi || m.id !== auth.currentUser.uid), fromCache);');
    assert.notStrictEqual(body, avant);
    await route.fulfill({ response: r, body, headers: { ...r.headers(), 'cache-control': 'no-store' } });
  }));
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.waitForTimeout(1500);
  await julie.page.evaluate(() => { window.__sansMoi = true; });
  await revenir(julie);
  await julie.page.waitForFunction(() => window.__faite);
  await jamaisAnnonce(julie, 6500);
  await g.ouvrirFamille(julie);
  await julie.page.locator('#members li', { hasText: 'Julie' }).waitFor();
});

// Ouverture : « Rejoindre une famille » seulement si le serveur a répondu qu'il n'y en a pas (25/12).
const JAMAIS_REJOINDRE = () => {
  addEventListener('DOMContentLoaded', () => {
    const v = document.getElementById('view-join');
    if (v) new MutationObserver(() => { if (!v.hidden) window.__rejoindre = true; }).observe(v, { attributes: true });
  });
};
async function ouvertureRatee(t) {
  await t.page.getByText('Papote n\'a pas pu s\'ouvrir').waitFor({ timeout: 40_000 })
    .catch(async () => assert.fail(`écran montré : ${await g.vue(t)}`));
  assert.ok(!await t.page.evaluate(() => window.__rejoindre), '« Rejoindre une famille » montré à un membre');
}
async function revenue(t) {
  await t.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await g.attendreVue(t, 'view-home');
  assert.ok(!await t.page.evaluate(() => window.__rejoindre), '« Rejoindre une famille » montré à un membre');
}

test('Ouverture pendant un refus passager : jamais « Rejoindre une famille », l\'accueil revient au retour sur l\'appli', async () => {
  const { julie, fid } = await julieInstallee();
  banc.prevoirIncidents(/entrée dans l'appli/);
  await julie.context.addInitScript(JAMAIS_REJOINDRE);
  await regles(SANS_MEMBRES);
  await g.ouvrir(julie);
  await ouvertureRatee(julie);
  assert.strictEqual(await julie.page.evaluate(() => localStorage.getItem('papote.fid')), fid);
  await regles(REGLES);
  await revenue(julie);
  banc.tolerer(julie, VOULU);
});

test('Ouverture sans réponse de la base, rien gardé sur le téléphone : jamais « Rejoindre une famille »', async () => {
  const { julie } = await julieInstallee();
  banc.prevoirIncidents(/entrée dans l'appli/);
  await julie.context.addInitScript(JAMAIS_REJOINDRE);
  // Copie locale de la base effacée, connexion et choix de la base gardés, famille oubliée ; puis base injoignable.
  await julie.page.goto(`${banc.origine}/manifest.webmanifest`);
  await julie.page.evaluate(async () => {
    localStorage.removeItem('papote.fid');
    const bases = (await indexedDB.databases()).filter((b) => b.name.startsWith('firestore/'));
    await Promise.all(bases.map((b) => new Promise((ok) => { const r = indexedDB.deleteDatabase(b.name); r.onsuccess = r.onerror = r.onblocked = ok; })));
  });
  let muette = true;
  await julie.context.route(/google\.firestore|databases\/europe/, (route) => (muette ? route.abort('failed') : route.fallback()));
  await g.ouvrir(julie);
  await ouvertureRatee(julie);
  muette = false;
  await revenue(julie);
  banc.tolerer(julie, VOULU);
});
