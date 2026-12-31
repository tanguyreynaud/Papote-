// Données toujours à jour (Tanguy, 29/12 : « un gros problème de logique d'actualisation »). Une lecture en direct refusée un
// moment (jeton expiré au retour en 4G) reprend toute seule ; avant, messages et rappels restaient figés jusqu'à la réouverture.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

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
const SANS_LECTURE = REGLES.replace(/(match \/(?:posts\/\{pid\}|reminders\/\{rid\}) \{\s*)allow read: if isMember\(fid\);/g, '$1');
test.beforeEach(() => regles(REGLES)); // aussi après un essai raté en plein refus

test('Messages et rappels refusés un moment : ils reprennent tout seuls, sans toucher ni rouvrir', async () => {
  assert.strictEqual(SANS_LECTURE.split('allow read: if isMember(fid);').length, REGLES.split('allow read: if isMember(fid);').length - 2, 'les deux lectures sont bien retirées');
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await regles(SANS_LECTURE);
  const refus = julie.page.waitForEvent('console', { predicate: (m) => /Rappels illisibles/.test(m.text()), timeout: 20_000 });
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await refus;
  await g.ouvrirTuile(julie, 'messages');
  await regles(REGLES);
  await s.db.collection(`families/${fid}/posts`).add({ type: 'message', text: 'Coucou du serveur', image: null, authorUid: 'autre', authorName: 'Paul',
    createdAt: new Date(), seenAt: null, hearts: 0 });
  await julie.page.locator('#view-messages').getByText('Coucou du serveur').waitFor({ timeout: 25_000 });
  await s.db.collection(`families/${fid}/reminders`).add({ title: 'Prendre le cachet', time: '08:00', repeat: 'daily', kind: 'medicament', auteur: 'autre', authorName: 'Paul' });
  await julie.page.locator('#view-agenda').getByText('Prendre le cachet').first().waitFor({ state: 'attached', timeout: 25_000 });
  // Les refus voulus de cet essai, écrits dans la console de l'appli.
  banc.tolerer(julie, /illisibles|Lecture des envois impossible|permission|Failed to load resource/i);
});
