// « Tablette volée : tout couper » (functions/tablette-volee.js) : l'ordre est écrit, puis la tablette sort aussitôt de la
// famille. Elle doit encore lire SES ordres et y répondre (Sync.java, ordresHorsFamille), et rien d'autre.
// Lancer : « npm test » dans tests/regles.
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, getDoc, getDocs, collection, query, where, limit, serverTimestamp, setLogLevel } = require('firebase/firestore');

setLogLevel('silent');

test('tablette sortie de la famille : ses ordres seulement', async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-papote',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'families/volee'), { name: 'Emma', createdBy: 'julie', admins: ['julie'], rev: 1 });
      await setDoc(doc(db, 'families/volee/posts/p1'), { type: 'message', text: 'Coucou', authorUid: 'julie' });
      const ordre = { type: 'verrouiller', serie: 'BV123456', state: 'pending', createdBy: 'admin', revoquer: true };
      await setDoc(doc(db, 'families/volee/commands/o1'), { ...ordre, target: 'tab' });
      await setDoc(doc(db, 'families/volee/commands/o2'), { ...ordre, target: 'autre' });
    });
    const db = env.authenticatedContext('tab', { email: 'tablette-x@tablette.papote', email_verified: false, firebase: { sign_in_provider: 'password' } }).firestore();
    const ordres = collection(db, 'families/volee/commands');
    await assertSucceeds(getDocs(query(ordres, where('target', '==', 'tab'), where('state', '==', 'pending'), limit(20))));
    await assertSucceeds(updateDoc(doc(db, 'families/volee/commands/o1'), { state: 'done', result: 'La tablette est verrouillée', doneAt: serverTimestamp() }));
    await assertFails(getDocs(query(ordres, where('target', '==', 'autre'), limit(20))));
    await assertFails(getDoc(doc(db, 'families/volee')));
    await assertFails(getDocs(collection(db, 'families/volee/posts')));
  } finally { await env.cleanup(); }
});
