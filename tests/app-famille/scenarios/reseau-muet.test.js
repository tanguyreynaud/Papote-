// Troisième passe de l'appli (31/12) : ce qui n'est pas chargé n'est jamais dit « vide ». Réseau qui ne répond pas :
// listes jamais ouvertes sur ce téléphone, journal de la tablette, suite de la commande ; chaque « Réessayer » ramène tout.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, admin } = banc;
const { Timestamp } = admin.firestore;

banc.brancher();

const RESEAU = /Could not reach Cloud Firestore|WebChannelConnection|Failed to load resource|net::|illisible|Pas de réponse|FunctionsError|access control|unavailable|offline|TransportError|FirebaseError|PasDeReseau/i;
const visible = (t) => t.page.locator('.page:not([hidden])');

/** La base ne répond plus (requêtes sans réponse), jusqu'à rendre(). L'appli rouvre sur sa copie du téléphone. */
async function baseMuette(t, avant) {
  const base = new RegExp(process.env.FIRESTORE_EMULATOR_HOST.replace(/\./g, '\\.'));
  const pendues = [];
  let muette = true;
  await t.page.goto('about:blank');
  await t.context.route(base, (r) => { if (muette) pendues.push(r); else r.fallback(); });
  await avant();
  await t.page.addInitScript(() => { window.__papoteChargementMs = 3_000; });
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-home', 40_000);
  return async () => { muette = false; for (const r of pendues.splice(0)) await r.abort().catch(() => {}); };
}

test('Listes jamais ouvertes, réseau muet : « pas pu être chargé » et « Réessayer », jamais « Aucune vidéo »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { page } = julie;
  const rendre = await baseMuette(julie, async () => {
    const lot = s.db.batch();
    const envoi = (type, text) => lot.set(s.db.collection(`families/${fid}/posts`).doc(), {
      type, text, thumb: null, authorUid: 'x', authorName: 'Marc', createdAt: Timestamp.now(), seenAt: null, hearts: 0,
    });
    envoi('video', 'La plage');
    envoi('message', 'Bonjour de Marc');
    lot.set(s.db.collection(`families/${fid}/reminders`).doc(), {
      title: 'Kiné', kind: 'autre', time: '08:00', repeat: 'daily', date: null, days: [], createdBy: 'Marc', createdAt: Timestamp.now(), lastAck: null,
    });
    await lot.commit();
  });
  await g.ouvrirTuile(julie, 'videos');
  await page.locator('#videos-empty.rate', { hasText: 'Les vidéos n\'ont pas pu être chargées.' }).waitFor();
  assert.doesNotMatch(await visible(julie).innerText(), /Aucune/);
  assert.strictEqual(await page.locator('#view-videos .fab').isVisible(), true, 'on peut quand même envoyer');
  await page.locator('#videos-empty .reessayer').click();
  await page.locator('#videos-empty', { hasText: 'Chargement des vidéos…' }).waitFor();
  await page.locator('#videos-empty.rate').waitFor();
  await g.retourAccueil(julie);

  await g.ouvrirTuile(julie, 'messages');
  await page.locator('#messages-empty.rate', { hasText: 'Les messages n\'ont pas pu être chargés.' }).waitFor();
  assert.strictEqual(await page.locator('#message-text').isVisible(), true, 'on peut quand même écrire');
  await g.retourAccueil(julie);

  await g.ouvrirTuile(julie, 'agenda');
  await page.locator('#agenda-rate', { hasText: 'Les rappels n\'ont pas pu être chargés.' }).waitFor();
  assert.doesNotMatch(await visible(julie).innerText(), /Aucun rappel/);
  await page.click('#agenda-reessayer');
  await page.locator('#reminders-empty', { hasText: 'Chargement des rappels…' }).waitFor();
  await page.locator('#agenda-rate').waitFor();
  await rendre();
  await page.click('#agenda-reessayer');
  await page.locator('#reminders li', { hasText: 'Kiné' }).waitFor({ timeout: 40_000 });
  assert.strictEqual(await page.locator('#agenda-rate').isVisible(), false);
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'videos');
  await page.locator('#videos li', { hasText: 'La plage' }).waitFor();
  assert.strictEqual(await page.locator('#videos-empty').isVisible(), false);
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'messages');
  await page.locator('#messages', { hasText: 'Bonjour de Marc' }).waitFor();
  banc.tolerer(julie, RESEAU);
});

test('Listes vraiment vides : « Aucune vidéo », « Aucun rappel »', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'videos');
  await julie.page.locator('#videos-empty', { hasText: 'Aucune vidéo pour l\'instant.' }).waitFor();
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.locator('#reminders-empty', { hasText: 'Aucun rappel pour l\'instant.' }).waitFor();
});

test('Factures, suite de la commande et attestation : un seul « Réessayer » pour la même panne, serveur muet compris', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.doc(`families/${fid}`).update({ attestationFiscale: 2026 });
  const { page } = julie;
  let mode = 'muet';
  const pendues = [];
  await page.route(/\/(facturesFamille|finDeContrat|mesAttestations)$/, (r) => {
    if (mode === 'muet') pendues.push(r);
    else if (mode === 'coupe' || (mode === 'attestation' && /mesAttestations/.test(r.request().url()))) r.abort();
    else r.fallback();
  });
  await page.addInitScript(() => { window.__papoteChargementMs = 3_000; });
  await page.reload();
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirProfil(julie);
  await page.click('#btn-abo-page');
  await g.attendreVue(julie, 'view-abonnement');
  await page.locator('#factures-vide', { hasText: 'Les factures et la suite de votre commande n\'ont pas pu être chargées.' }).waitFor();
  const boutons = page.locator('#view-abonnement .reessayer:visible, #factures-reessayer:visible');
  assert.strictEqual(await boutons.count(), 1, 'un seul « Réessayer »');
  // Réponse tardive : elle s'affiche sans toucher à rien.
  mode = 'attestation';
  for (const r of pendues.splice(0)) await r.fallback();
  await page.locator('#factures-liste li', { hasText: '60 €' }).waitFor();
  await page.locator('#btn-retracter').waitFor();
  assert.strictEqual(await page.locator('#fin-ratee').isVisible(), false);
  // L'attestation seule manque : son bouton la redemande, les factures restent.
  const attestation = page.locator('#factures-liste li', { hasText: 'Attestation fiscale pas chargée' });
  await attestation.waitFor();
  mode = 'ok';
  await attestation.locator('.reessayer').click();
  await attestation.waitFor({ state: 'detached' });
  await page.locator('#factures-liste li', { hasText: '60 €' }).waitFor();
  banc.tolerer(julie, RESEAU);
});

test('Tablette à rendre pas chargée : « Un instant… » pendant l\'essai, puis elle revient', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { page } = julie;
  const pendues = [];
  let mode = 'coupe';
  await page.route(/\/finDeContrat$/, (r) => (mode === 'coupe' ? r.abort() : mode === 'tenir' ? pendues.push(r) : r.fallback()));
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'resilie', 'abonnement.resiliationLe': Timestamp.now() });
  await g.ouvrirProfil(julie);
  const b = page.locator('#fin-ratee-profil .reessayer');
  await b.waitFor();
  mode = 'tenir';
  await b.click();
  await page.locator('#fin-ratee-profil .reessayer', { hasText: 'Un instant…' }).waitFor();
  mode = 'ok';
  for (const r of pendues.splice(0)) await r.fallback();
  await page.locator('#fin-ratee-profil').waitFor({ state: 'hidden' });
  banc.tolerer(julie, RESEAU);
});

test('Journal de la tablette sans réseau : « pas pu être lu », jamais « aucun journal », puis il revient', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.collection(`families/${fid}/logs`).add({ updatedAt: Timestamp.now(), version: '2.99', lines: 'erreur 12' });
  const { page } = julie;
  // Réservé à l'équipe Papote : Julie en a le badge ici.
  const uid = await page.evaluate(() => import('./js/firebase.js').then((m) => m.auth.currentUser.uid));
  await admin.auth().setCustomUserClaims(uid, { admin: true });
  await page.evaluate(() => import('./js/firebase.js').then((m) => m.auth.currentUser.getIdToken(true)));
  await page.evaluate(() => { document.getElementById('btn-logs').hidden = false; });
  await g.reseau(julie, true);
  await page.evaluate(() => document.getElementById('btn-logs').click());
  await page.waitForFunction(() => /n'a pas pu être lu/.test(document.getElementById('logs-info').textContent), null, { timeout: 20_000 });
  await g.reseau(julie, false);
  await page.evaluate(() => document.querySelector('#logs-info .reessayer').click());
  await page.waitForFunction(() => /erreur 12/.test(document.getElementById('logs').textContent), null, { timeout: 20_000 });
  banc.tolerer(julie, RESEAU);
});

test('Feuille « Envoyer une photo » laissée vide : elle ne se rouvre pas toute seule, sauf retour de l\'appareil photo', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { page } = julie;
  banc.prevoirIncidents(/feuille d'envoi ouverte/);
  const feuille = page.locator('#sheet-post');
  await g.ouvrirTuile(julie, 'photos');
  await page.click('.fab[data-add="photo"]');
  await feuille.waitFor();
  await page.waitForTimeout(800);
  await page.reload();
  await g.attendreVue(julie, 'view-home');
  await page.waitForTimeout(3_000);
  assert.strictEqual(await feuille.isVisible(), false, 'rien n\'était commencé');
  // Le téléphone a fermé Papote pendant la photo : la feuille revient et le dit.
  await g.ouvrirTuile(julie, 'photos');
  await page.click('.fab[data-add="photo"]');
  await feuille.waitFor();
  await page.waitForTimeout(800);
  await page.evaluate(() => localStorage.setItem('papote-film-parti', `photo:${Date.now()}`));
  await page.reload();
  await feuille.waitFor();
  await feuille.locator('text=La photo n\'est pas arrivée').waitFor();
});

test('Invitation annulée alors qu\'une demande attend encore : jamais pris pour une entrée dans la famille', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await s.db.doc(`families/${fid}/invitations/paul@exemple.fr`).set({ email: 'paul@exemple.fr', fid, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: Timestamp.now() });
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme' });
  await g.attendreVue(paul, 'view-invited');
  const uid = await paul.page.evaluate(() => import('./js/firebase.js').then((m) => m.auth.currentUser.uid));
  await s.db.doc(`families/${fid}/invitations/paul@exemple.fr`).delete();
  await s.db.doc(`families/${fid}/members/${uid}`).set({ name: 'Paul', role: 'famille', code: 'X', joinedAt: Timestamp.now(), uid, email: 'paul@exemple.fr', status: 'pending' });
  await paul.page.click('#invited-rejoindre');
  await paul.page.locator('#invited-error', { hasText: 'Impossible de rejoindre pour le moment' }).waitFor();
  banc.tolerer(paul, /permission|insufficient|Failed to load resource|FirebaseError/i);
});
