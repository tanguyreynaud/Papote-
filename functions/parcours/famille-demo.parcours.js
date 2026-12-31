// Compte de démonstration des examinateurs d'Apple et de Google (compte-demo.js), sur une vraie base : ouvert depuis
// l'admin, le code fixe connecte le bon compte autant de fois qu'il faut, une vraie famille n'est pas touchée, la famille
// se remet à neuf entre deux examens, tout s'efface à la fermeture.

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const { brancher } = require('./commun');
const demo = require('../compte-demo');

brancher();
const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };
const EXAMINATEUR = (email) => ({ uid: demo.UID, email, prenom: 'Julie' });
const existe = async (chemin) => (await s.db.doc(chemin).get()).exists;
const entrer = (email, code) => s.fonctions.connexionParCode.run({ data: { email, code }, rawRequest: { headers: {}, ip: '1.2.3.4' } });
const uidDu = (r) => JSON.parse(Buffer.from(r.jeton.split('.')[1], 'base64url')).uid;
const refus = (p) => assert.rejects(p, (e) => e.code === 'permission-denied' || e.code === 'functions/permission-denied');

test('ouvrir, se connecter, remettre à neuf, rouvrir, fermer', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  await s.db.doc('families/VRAIE').set({ name: 'Mamie Jo', code: 'ABCD2345', createdBy: julie.uid });

  // Réservé aux responsables de l'admin, et la tablette inventée au seul compte de démonstration.
  await refus(s.appeler('gestionDemo', { action: 'ouvrir' }, julie));
  await refus(s.appeler('tabletteDemo', {}, julie));
  await refus(s.appeler('tabletteDemo', {}, EXAMINATEUR('x@exemple.fr'))); // fermé : même ce compte n'obtient rien
  assert.deepStrictEqual(await s.appeler('gestionDemo', { action: 'etat' }, TANGUY), { ouvert: false });

  const { email, code } = await s.appeler('gestionDemo', { action: 'ouvrir' }, TANGUY);
  await s.calme();
  assert.ok(demo.estAdresseDemo(email));
  assert.match(code, /^\d{6}$/);
  const garde = JSON.stringify((await s.db.doc(demo.DOCUMENT).get()).data());
  assert.ok(!garde.includes(code), 'le code n\'est gardé nulle part');
  assert.strictEqual((await s.appeler('gestionDemo', { action: 'etat' }, TANGUY)).code, undefined);
  const fam = await s.lire(`families/${demo.FID}`);
  assert.strictEqual(fam.nbProches, 3);
  assert.ok(await existe(`invites/${fam.code}`));
  const posts = () => s.db.collection(`families/${demo.FID}/posts`).get();
  assert.strictEqual((await posts()).size, 6);
  for (const d of (await posts()).docs) assert.ok(JSON.stringify(d.data()).length < 900_000);

  for (let i = 0; i < 2; i++) assert.strictEqual(uidDu(await entrer(email, code)), demo.UID);
  await assert.rejects(entrer(email, code === '482916' ? '482917' : '482916'));
  assert.strictEqual(s.boite ? s.boite.filter((m) => m.a === email).length : 0, 0, 'aucun e-mail vers cette adresse');

  // La tablette inventée : un autre compte, seulement dans cette famille.
  const examinateur = EXAMINATEUR(email);
  assert.strictEqual(uidDu(await s.appeler('tabletteDemo', {}, examinateur)), demo.UID_TABLETTE);

  // Ce qu'un examinateur laisse derrière lui : là tant que l'examen dure, parti au suivant.
  await s.db.doc(`families/${demo.FID}/posts/a-lui`).set({ type: 'message', text: 'test', authorUid: demo.UID, authorName: 'Julie', createdAt: new Date() });
  await s.db.doc(`families/${demo.FID}/members/invite`).set({ uid: 'invite', name: 'Bob', role: 'famille', status: 'active' });
  await s.appeler('tabletteDemo', {}, examinateur);
  assert.ok(await existe(`families/${demo.FID}/posts/a-lui`));
  await s.db.doc(demo.DOCUMENT).update({ remisLe: new Date(Date.now() - demo.REMISE_MS - 1000) });
  await Promise.all([s.appeler('tabletteDemo', {}, examinateur), s.appeler('tabletteDemo', {}, examinateur)]);
  await s.calme();
  assert.strictEqual(await existe(`families/${demo.FID}/posts/a-lui`), false);
  assert.strictEqual(await existe(`families/${demo.FID}/members/invite`), false);
  assert.strictEqual((await posts()).size, 6);
  assert.strictEqual((await s.lire(`families/${demo.FID}`)).nbProches, 3);

  // Aucune alerte « ne répond plus » pour une tablette qui n'existe pas.
  await s.db.doc(`families/${demo.FID}/members/${demo.UID_TABLETTE}`).update({ lastOnline: new Date(Date.now() - 5 * 86400e3) });
  assert.ok((await require('../alertes').famillesEnPause(s.db, Date.now())).has(demo.FID));

  // Rien ne part vers des inconnus : ni e-mail d'invitation, ni SMS.
  const mailsAvant = s.boite ? s.boite.length : 0;
  assert.deepStrictEqual(await s.appeler('inviterParEmail', { fid: demo.FID, email: 'inconnu@exemple.fr' }, examinateur), { ok: true });
  await assert.rejects(s.appeler('demanderCodeTelephone', { fid: demo.FID, tel: '0612345678' }, examinateur), /aucun SMS/);
  await assert.rejects(s.appeler('demanderCodeTelephone', { tel: '0612345678', code: fam.code }, julie), /aucun SMS/);
  const bob = await s.compte('Bob', 'bob@exemple.fr'); // invité par l'examinateur : pas de SMS non plus
  await s.db.doc(`families/${demo.FID}/invitations/bob`).set({ email: 'bob@exemple.fr', fid: demo.FID });
  await assert.rejects(s.appeler('demanderCodeTelephone', { tel: '0612345678' }, bob), /sans-famille/);
  assert.strictEqual(s.boite ? s.boite.length : 0, mailsAvant);
  assert.ok((await s.db.collection('smsSimules').get()).empty);
  // Réglages changés : comme au départ après une remise à neuf.
  await s.db.doc(`families/${demo.FID}`).update({ textSize: 'grande', 'options.accueil': 'visages' });
  // Compte effacé par l'examinateur : le même code le répare.
  await admin.auth().deleteUser(demo.UID);
  assert.strictEqual(uidDu(await entrer(email, code)), demo.UID);
  assert.strictEqual((await admin.auth().getUser(demo.UID)).email, email);
  // Famille effacée par erreur : le même code la refait aussi (sinon l'appli dirait « Rejoindre une famille »).
  await s.db.recursiveDelete(s.db.doc(`families/${demo.FID}`));
  await s.calme();
  assert.strictEqual(uidDu(await entrer(email, code)), demo.UID);
  assert.strictEqual((await posts()).size, 6);
  assert.ok(await existe(`families/${demo.FID}/members/${demo.UID}`));
  // L'examinateur d'avant a retiré les deux proches et effacé des photos : le suivant, qui entre quand personne n'y est
  // plus, retrouve tout. Si l'autre est encore là, seuls les proches reviennent (« Signaler » a besoin de quelqu'un).
  const M = `families/${demo.FID}/members`;
  const vider = async () => {
    for (const p of ['thomas', 'anne']) await s.db.doc(`${M}/demo-magasins-${p}`).delete();
    await s.db.doc(`families/${demo.FID}/posts/demo-photo-1`).delete();
    await s.calme();
  };
  await vider();
  await s.db.doc(`${M}/${demo.UID_TABLETTE}`).update({ lastOnline: new Date() });
  await entrer(email, code);
  assert.ok(await existe(`${M}/demo-magasins-thomas`) && await existe(`${M}/demo-magasins-anne`), 'proches revenus');
  assert.strictEqual((await posts()).size, 5, 'rien d\'autre ne change pour l\'examinateur en cours');
  await s.db.doc(`${M}/demo-magasins-thomas`).delete();
  await entrer(email, code);
  assert.strictEqual(await existe(`${M}/demo-magasins-thomas`), false, 'un seul proche retiré : son geste tient');
  await vider();
  await s.db.doc(`${M}/${demo.UID_TABLETTE}`).update({ lastOnline: new Date(Date.now() - 11 * 60e3) });
  await entrer(email, code);
  await s.calme();
  assert.ok(await existe(`${M}/demo-magasins-thomas`) && await existe(`${M}/demo-magasins-anne`));
  assert.strictEqual((await posts()).size, 6);
  // Remise à neuf : ce qui est envoyé après son départ reste.
  await s.db.doc(`families/${demo.FID}/posts/pendant`).set({ type: 'message', text: 'à l\'instant', authorUid: demo.UID, authorName: 'Julie', createdAt: new Date() });
  await demo.remettre({ db: s.db, email, maintenant: Date.now() - 60e3 });
  assert.ok(await existe(`families/${demo.FID}/posts/pendant`));
  // « Signaler », « Perdue ou volée » : dans l'admin, déjà traité, sans e-mail à l'équipe.
  const avantDeclaration = s.boite.length;
  const decl = await require('../declaration').declarer({ qui: { uid: demo.UID, fid: demo.FID, role: 'proprietaire', email }, db: s.db, stockage: () => null, envoyerMail: async () => { throw new Error('aucun e-mail attendu'); },
    corps: { motif: 'signalement', cle: 'sig-essai-demo-01', reponses: [{ question: 'Raison', reponse: 'Autre raison' }] } });
  assert.strictEqual(decl.status, 200);
  const fiche = await s.lire(`declarations/${decl.corps.id}`);
  assert.strictEqual(fiche.statut, 'traitee');
  assert.match(fiche.famille, /Démonstration/);
  assert.strictEqual(s.boite.length, avantDeclaration);
  // Pas un client : absente des familles de l'admin.
  const donnees = await s.appeler('gestionDonnees', {}, TANGUY);
  assert.ok(donnees.familles.some((f) => f.id === 'VRAIE' || f.fid === 'VRAIE'));
  assert.ok(!JSON.stringify(donnees.familles).includes(demo.FID));
  await s.db.doc(`families/${demo.FID}/members/${demo.UID}/private/push`).set({ jetons: ['ancien'] });
  await admin.auth().updateUser(demo.UID, { password: 'connu-de-l-autre' });

  // Rouvrir : l'ancien couple ne vaut plus.
  const neuf = await s.appeler('gestionDemo', { action: 'ouvrir' }, TANGUY);
  assert.notStrictEqual(neuf.email, email);
  await assert.rejects(entrer(email, code));
  assert.strictEqual(uidDu(await entrer(neuf.email, neuf.code)), demo.UID);
  await s.calme();
  assert.strictEqual(await existe(`families/${demo.FID}/members/${demo.UID}/private/push`), false);
  assert.deepStrictEqual((await admin.auth().getUser(demo.UID)).providerData.filter((x) => x.providerId === 'password'), []);
  const famNeuve = await s.lire(`families/${demo.FID}`);
  assert.strictEqual(famNeuve.textSize, undefined);
  assert.strictEqual(famNeuve.options.accueil, undefined);
  assert.notStrictEqual(famNeuve.code, fam.code);
  assert.strictEqual(await existe(`invites/${fam.code}`), false);

  await s.appeler('gestionDemo', { action: 'fermer' }, TANGUY);
  await s.calme();
  await assert.rejects(entrer(neuf.email, neuf.code));
  for (const c of [demo.DOCUMENT, `families/${demo.FID}`, `families/${demo.FID}/posts/demo-photo-1`, `families/${demo.FID}/members/${demo.UID}`, `invites/${famNeuve.code}`]) {
    assert.strictEqual(await existe(c), false, c);
  }
  for (const uid of [demo.UID, demo.UID_TABLETTE]) await assert.rejects(admin.auth().getUser(uid));
  assert.ok(await existe('families/VRAIE'), 'une vraie famille n\'est pas touchée');
  assert.strictEqual((await admin.auth().getUserByEmail('julie@exemple.fr')).uid, julie.uid);
});
