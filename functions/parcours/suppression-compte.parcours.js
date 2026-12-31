// « Supprimer mon compte » (supprimerMonCompte, suppression-compte.js), sur une vraie base (relecture du 05/12).
// Ce qui ne doit jamais arriver : toucher une autre famille ou un autre proche, perdre un envoi, laisser une
// famille sans responsable alors qu'il reste des proches, laisser partir celui qui paie, effacer une tablette.

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');

brancher();

const existe = async (chemin) => (await s.db.doc(chemin).get()).exists;
const compteExiste = (uid) => admin.auth().getUser(uid).then(() => true, (e) => { if (e.code === 'auth/user-not-found') return false; throw e; });

// Famille offerte installée par Julie (tablette dedans), Paul a rejoint.
async function famille() {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY);
  await a.rejoindre(paul, fid);
  await s.calme();
  return { fid, t, julie, paul };
}

test('un simple proche supprime son compte : sa fiche et ses jetons partent, ses envois restent, personne d\'autre n\'est touché', async () => {
  const { fid, julie, paul } = await famille();
  // Paul est aussi dans une autre famille, avec Léa.
  const lea = await s.compte('Léa', 'lea@exemple.fr');
  await s.db.doc('families/F2').set({ name: 'Papi', code: 'AUTRE234', createdBy: lea.uid });
  await a.rejoindre(lea, 'F2');
  await a.rejoindre(paul, 'F2');
  for (const f of [fid, 'F2']) {
    await s.db.doc(`families/${f}/members/${paul.uid}/private/push`).set({ tokens: ['jeton-de-paul'] });
    await s.db.doc(`families/${f}/members/${paul.uid}/private/sonnerie`).set({ appel: 1 });
  }
  await s.db.doc(`families/${fid}/members/${julie.uid}/private/push`).set({ tokens: ['jeton-de-julie'] });
  // Numéro confirmé par SMS et dernier code (code-telephone.js), rangés par compte.
  for (const u of [paul.uid, julie.uid]) {
    await s.db.doc(`telVerifies/${u}`).set({ tel: '0612345678', le: new Date() });
    await s.db.doc(`codesTel/${u}`).set({ uid: u, tel: '0612345678', essais: 0 });
  }
  await s.db.doc(`families/${fid}/posts/p1`).set({ type: 'message', text: 'Bisous', authorUid: paul.uid, authorName: 'Paul', createdAt: new Date() });
  await s.calme();
  const tablette = (await s.db.collection(`families/${fid}/members`).where('role', '==', 'tablette').get()).docs[0];

  const r = await s.appeler('supprimerMonCompte', {}, paul);
  await s.calme();
  assert.deepStrictEqual(r, { familles: 2 });
  for (const f of [fid, 'F2']) {
    assert.strictEqual(await existe(`families/${f}/members/${paul.uid}`), false, 'fiche partie');
    assert.strictEqual(await existe(`families/${f}/members/${paul.uid}/private/push`), false, 'jetons partis');
    assert.strictEqual(await existe(`families/${f}/members/${paul.uid}/private/sonnerie`), false, 'rien ne traîne sous la fiche');
  }
  assert.strictEqual(await compteExiste(paul.uid), false, 'compte de connexion effacé');
  assert.strictEqual(await existe(`telVerifies/${paul.uid}`), false, 'son numéro confirmé est parti');
  assert.strictEqual(await existe(`codesTel/${paul.uid}`), false, 'son dernier code SMS est parti');
  assert.ok(await existe(`telVerifies/${julie.uid}`) && await existe(`codesTel/${julie.uid}`), 'le numéro de Julie reste');
  assert.ok(await existe(`families/${fid}/posts/p1`), 'son envoi reste dans l\'album');
  assert.ok(await existe(`families/${fid}/members/${julie.uid}/private/push`), 'les jetons de Julie restent');
  assert.ok(await existe(tablette.ref.path), 'la tablette reste');
  assert.ok(await existe(`families/F2/members/${lea.uid}`), 'Léa reste');
  assert.ok(await compteExiste(julie.uid) && await compteExiste(lea.uid), 'les autres comptes restent');
  assert.strictEqual((await s.lire(`families/${fid}`)).createdBy, julie.uid);
});

test('« Effacer aussi mes envois » : ses photos et messages partent de toutes ses familles, ceux des autres restent (25/12)', async () => {
  const { fid, julie, paul } = await famille();
  const poser = (id, qui) => s.db.doc(`families/${fid}/posts/${id}`).set({ type: 'message', text: 'Bisous', authorUid: qui.uid, authorName: qui.nom || 'X', createdAt: new Date() });
  await poser('p1', paul);
  await poser('p2', paul);
  await poser('j1', julie);
  await s.db.doc(`families/${fid}/posts/p2/media/image`).set({ data: 'x' });
  await s.calme();
  const revAvant = (await s.lire(`families/${fid}`)).rev || 0;
  const r = await s.appeler('supprimerMonCompte', { effacerEnvois: true }, paul);
  await s.calme();
  assert.deepStrictEqual(r, { familles: 1, envois: 2 });
  assert.strictEqual(await existe(`families/${fid}/posts/p1`), false);
  assert.strictEqual(await existe(`families/${fid}/posts/p2`), false);
  assert.strictEqual(await existe(`families/${fid}/posts/p2/media/image`), false, 'le média suit');
  assert.ok(await existe(`families/${fid}/posts/j1`), 'l\'envoi de Julie reste');
  assert.ok((await s.lire(`families/${fid}`)).rev > revAvant, 'la tablette relit son album');
  assert.strictEqual(await compteExiste(paul.uid), false);
});

test('« Effacer aussi mes envois » demandé par qui paie un abonnement en cours : rien n\'est effacé (25/12)', async () => {
  const { fid, paul } = await famille();
  await s.db.doc(`families/${fid}/posts/p1`).set({ type: 'message', text: 'Bisous', authorUid: paul.uid, createdAt: new Date() });
  await s.db.doc('commandes/sub_paul').set({ email: paul.email, fid, statutStripe: 'active' });
  await s.db.doc(`families/${fid}`).update({ abonnement: { statut: 'actif', stripeSubscriptionId: 'sub_paul' } });
  await s.calme();
  const r = await s.appeler('supprimerMonCompte', { effacerEnvois: true }, paul);
  assert.match(r.refus, /Vous payez l'abonnement/);
  assert.ok(await existe(`families/${fid}/posts/p1`));
});

test('celui qui paie un abonnement en cours ne peut pas supprimer son compte, même sans proprietaireEmail sur la famille', async () => {
  const { fid, julie, paul } = await famille();
  await s.db.doc('commandes/sub_paul').set({ email: paul.email, fid, statutStripe: 'active' });
  await s.db.doc(`families/${fid}`).update({ abonnement: { statut: 'actif', stripeSubscriptionId: 'sub_paul' } });
  await s.calme();
  const r = await s.appeler('supprimerMonCompte', {}, paul);
  assert.match(r.refus, /Vous payez l'abonnement/);
  assert.ok(await existe(`families/${fid}/members/${paul.uid}`), 'rien n\'est effacé');
  assert.ok(await compteExiste(paul.uid));
  // Julie, qui a installé mais ne paie pas : elle est seule responsable et Paul est encore là.
  const rj = await s.appeler('supprimerMonCompte', {}, julie);
  assert.match(rj.refus, /responsable de la famille.*abonnement est en cours/);
  assert.ok(await existe(`families/${fid}/members/${julie.uid}`), 'rien n\'est effacé');
  assert.ok(await compteExiste(julie.uid));
});

test('celle qui a créé la famille part : un autre responsable encore là devient propriétaire', async () => {
  const { fid, julie, paul } = await famille();
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid] });
  await s.calme();
  const r = await s.appeler('supprimerMonCompte', {}, julie);
  await s.calme();
  assert.deepStrictEqual(r, { familles: 1 });
  const fam = await s.lire(`families/${fid}`);
  assert.strictEqual(fam.createdBy, paul.uid, 'Paul reprend la famille');
  assert.ok(!(fam.admins || []).includes(julie.uid));
  assert.strictEqual(await existe(`families/${fid}/members/${julie.uid}`), false);
  assert.strictEqual(await compteExiste(julie.uid), false);
  assert.ok(await existe(`families/${fid}/members/${paul.uid}`));
});

test('fiche d\'avant le champ « uid » : retrouvée par la famille, elle part avec le compte', async () => {
  const { fid, julie, paul } = await famille();
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid] });
  await s.db.doc(`families/${fid}/members/${julie.uid}`).update({ uid: s.FieldValue.delete() });
  await s.calme();
  const r = await s.appeler('supprimerMonCompte', {}, julie);
  await s.calme();
  assert.deepStrictEqual(r, { familles: 1 });
  assert.strictEqual(await existe(`families/${fid}/members/${julie.uid}`), false);
});

test('le compte d\'une tablette ne se supprime jamais par cette fonction', async () => {
  const { fid } = await famille();
  const tablette = (await s.db.collection(`families/${fid}/members`).where('role', '==', 'tablette').get()).docs[0];
  // Sans adresse vérifiée (cas réel d'une tablette) : non connecté pour cette fonction.
  await assert.rejects(s.fonctions.supprimerMonCompte.run({ data: {}, auth: { uid: tablette.id, token: {} }, rawRequest: { headers: {} } }));
  // Même avec une adresse : la fiche « tablette » arrête tout.
  await tablette.ref.update({ uid: tablette.id });
  const r = await s.appeler('supprimerMonCompte', {}, { uid: tablette.id, email: 'tablette@exemple.fr' });
  assert.match(r.refus, /tablette/);
  assert.ok(await existe(tablette.ref.path));
});

test('le compte de démonstration des examinateurs s\'efface vraiment, et le même code le refait', async () => {
  const demo = require('../compte-demo');
  const { email, code } = await s.appeler('gestionDemo', { action: 'ouvrir' }, a.TANGUY);
  const entrer = () => s.appeler('connexionParCode', { email, code });
  await entrer();
  await s.calme();
  const envoi = `families/${demo.FID}/posts/a-lui`;
  await s.db.doc(envoi).set({ type: 'message', text: 'test', authorUid: demo.UID, authorName: 'Julie', createdAt: new Date() });
  const r = await s.appeler('supprimerMonCompte', { effacerEnvois: true }, { uid: demo.UID, email });
  assert.strictEqual(r.refus, undefined);
  assert.strictEqual(await compteExiste(demo.UID), false);
  assert.strictEqual(await existe(`families/${demo.FID}/members/${demo.UID}`), false);
  assert.strictEqual(await existe(envoi), false);
  await entrer();
  assert.strictEqual(await compteExiste(demo.UID), true);
  assert.ok(await existe(`families/${demo.FID}/members/${demo.UID}`), 'de nouveau dans la famille');
  await s.appeler('gestionDemo', { action: 'fermer' }, a.TANGUY);
});
