// Envois signés d'un autre, datés d'ailleurs, ou qui montrent une image d'un autre site (passe sécurité du 31/12).
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, writeBatch, increment, serverTimestamp, Timestamp, setLogLevel } = require('firebase/firestore');

setLogLevel('silent');
const F = 'families/f1';
let env;
const compte = (uid, provider = 'google.com') => env.authenticatedContext(uid, { email: `${uid}@exemple.fr`, email_verified: true, firebase: { sign_in_provider: provider } }).firestore();
const URL_OK = 'https://firebasestorage.googleapis.com/v0/b/papote/o/a.jpg';
const APERCU = 'data:image/jpeg;base64,AAAA';
const envoi = (extra = {}) => ({
  type: 'photo', text: '', image: null, thumb: APERCU, imageUrl: URL_OK, storagePath: `${F}/media/a.jpg`,
  authorUid: 'paul', authorName: 'Paul', createdAt: serverTimestamp(), seenAt: null, hearts: 0, ...extra,
});
const photo = (extra = {}) => ({ imageUrl: URL_OK, storagePath: `${F}/media/a.jpg`, thumb: APERCU, legerUrl: URL_OK, legerPath: `${F}/media/b.jpg`, ...extra });

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-papote',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8086 },
  });
});
test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, F), { name: 'Mamie', createdBy: 'julie', abonnement: { statut: 'actif' } });
    for (const [uid, name] of [['julie', 'Julie'], ['paul', 'Paul']]) await setDoc(doc(db, `${F}/members/${uid}`), { uid, name, role: 'famille', status: 'active' });
    await setDoc(doc(db, `${F}/members/tab`), { name: 'Tablette', role: 'tablette' });
    await setDoc(doc(db, `${F}/posts/p0`), { ...envoi(), createdAt: Timestamp.now() });
  });
});
test.after(() => env.cleanup());

test('ce que l\'appli envoie passe : photo, cinq photos, message, réponse de la tablette', async () => {
  const paul = compte('paul');
  await assertSucceeds(setDoc(doc(paul, `${F}/posts/a`), envoi()));
  await assertSucceeds(setDoc(doc(paul, `${F}/posts/b`), envoi({ legerUrl: URL_OK, legerPath: 'x', photos: [photo(), photo(), photo(), photo(), { imageUrl: URL_OK, storagePath: 'x', thumb: APERCU }] })));
  await assertSucceeds(setDoc(doc(paul, `${F}/posts/v`), envoi({ type: 'video', thumb: '', imageUrl: null, videoUrl: URL_OK, mime: 'video/mp4', duration: 3 }))); // vidéo sans aperçu
  await assertSucceeds(setDoc(doc(paul, `${F}/posts/c`), { type: 'message', text: 'Coucou', image: null, authorUid: 'paul', authorName: 'Paul', createdAt: serverTimestamp(), seenAt: null, hearts: 0 }));
  await assertSucceeds(setDoc(doc(compte('tab', 'anonymous'), `${F}/posts/d`), { type: 'reply', text: 'Merci', image: null, replyTo: null, authorUid: 'tab', authorName: 'Mamie', createdAt: serverTimestamp(), seenAt: null, hearts: 0 }));
  await assertSucceeds(updateDoc(doc(paul, `${F}/posts/p0`), 'reactions.paul', { e: '❤️', nom: 'Paul', le: serverTimestamp() }));
});
// La base refuse une écriture qui demande plus de 1 000 calculs : les plus gros envois de l'appli, en un seul lot comme elle.
test('les plus gros envois passent en un seul lot : cinq photos ; vidéo en 14 morceaux', async () => {
  for (const qui of ['paul', 'julie']) {
    const db = compte(qui);
    const nom = qui === 'paul' ? 'Paul' : 'Julie';
    let lot = writeBatch(db);
    lot.set(doc(db, `${F}/posts/5-${qui}`), envoi({ authorUid: qui, authorName: nom, garder: false, legerUrl: URL_OK, legerPath: 'x', photos: Array.from({ length: 5 }, () => photo()) }));
    lot.update(doc(db, F), { rev: increment(1) });
    await assertSucceeds(lot.commit());
    lot = writeBatch(db);
    lot.set(doc(db, `${F}/posts/14-${qui}`), { type: 'video', text: '', image: null, thumb: APERCU, hasMedia: true, duration: 9, chunks: 14, mime: 'video/mp4', authorUid: qui, authorName: nom, createdAt: serverTimestamp(), seenAt: null, hearts: 0 });
    for (let i = 0; i < 14; i++) lot.set(doc(db, `${F}/posts/14-${qui}/media/video${i}`), { data: 'x' });
    lot.update(doc(db, F), { rev: increment(1) });
    await assertSucceeds(lot.commit());
  }
});
test('un proche ne signe pas « Julie » un envoi', async () => {
  await assertFails(setDoc(doc(compte('paul'), `${F}/posts/a`), envoi({ authorName: 'Julie' })));
});
test('un proche ne signe pas « Julie » une réaction', async () => {
  await assertFails(updateDoc(doc(compte('paul'), `${F}/posts/p0`), 'reactions.paul', { e: '❤️', nom: 'Julie', le: serverTimestamp() }));
});
test('photo datée de l\'an prochain : refusée', async () => {
  await assertFails(setDoc(doc(compte('paul'), `${F}/posts/a`), envoi({ createdAt: Timestamp.fromMillis(Date.now() + 365 * 86400e3) })));
});
test('image d\'un autre site dans la 2e à la 5e photo : refusée', async () => {
  const paul = compte('paul');
  for (const champ of ['imageUrl', 'legerUrl', 'thumb']) {
    await assertFails(setDoc(doc(paul, `${F}/posts/${champ}`), envoi({ photos: [photo(), photo(), photo(), photo(), photo({ [champ]: 'https://espion.example/x.gif' })] })));
  }
});
test('image d\'un autre site comme aperçu : refusée', async () => {
  const paul = compte('paul');
  await assertFails(setDoc(doc(paul, `${F}/posts/a`), envoi({ thumb: 'https://espion.example/x.gif' })));
  await assertFails(setDoc(doc(paul, `${F}/posts/b`), envoi({ image: 'https://espion.example/x.gif' })));
});
