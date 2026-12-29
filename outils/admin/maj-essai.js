// Demande « Mettre à jour maintenant » à la tablette de la famille d'essai T-004, et à elle seule : le même ordre que
// le bouton de l'admin. node maj-essai.js [--en-ligne] ; sans --en-ligne, rien n'est écrit.
const { initializeApp, cert } = require('firebase-admin/app');
const { FieldValue } = require('firebase-admin/firestore');
const os = require('os');
const path = require('path');
const { ouvrirBase } = require('./base');

const FID = 'essai-t-004';
const REF = 'T-004';

(async () => {
  const app = initializeApp({ credential: cert(require(path.join(os.homedir(), '.papote', 'cle-admin-firebase.json'))) });
  const db = await ouvrirBase(app);
  const fiches = await db.collection('stock').where('ref', '==', REF).get();
  const t = fiches.size === 1 ? fiches.docs[0].data() : null;
  if (!t || t.essai !== true || t.fid !== FID || !t.tabletUid) throw new Error('Refus : pas la tablette d\'essai attendue.');
  const famille = db.doc(`families/${FID}`);
  const [f, m] = await Promise.all([famille.get(), famille.collection('members').doc(t.tabletUid).get()]);
  if (!m.exists || m.get('role') !== 'tablette') throw new Error('Refus : cette tablette n\'est pas dans la famille d\'essai.');
  console.log(`${REF} : version ${m.get('appVersion')}, canal ${(m.get('maj') || {}).canal}`);
  if ((m.get('maj') || {}).canal !== 'test') throw new Error('Refus : elle n\'est pas sur le canal test.');
  if (!process.argv.includes('--en-ligne')) { console.log('Rien n\'est écrit.'); return; }
  const ref = famille.collection('commands').doc();
  await ref.set({ type: 'maj', target: t.tabletUid, createdBy: f.get('createdBy'), createdAt: FieldValue.serverTimestamp(), state: 'pending' });
  await famille.update({ rev: FieldValue.increment(1) });
  console.log('Ordre envoyé.');
  for (let i = 0; i < 60; i += 1) {
    await new Promise((r) => setTimeout(r, 3000));
    const c = (await ref.get()).data();
    if (c && c.state !== 'pending') { console.log(`Réponse : ${c.state} · ${c.result || ''}`); return; }
  }
  console.log('Pas de réponse après 3 min : l\'ordre reste en attente.');
})().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
