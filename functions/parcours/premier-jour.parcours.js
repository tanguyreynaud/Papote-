// Premier jour d'une famille qui n'y connaît rien, avec ses accidents (31/12) : faute de frappe dans l'adresse e-mail
// de la commande, corrigée par Papote dans l'admin (adresse-client.js).

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

brancher();
test.beforeEach(async () => {
  const { users } = await admin.auth().listUsers(1000);
  if (users.length) await admin.auth().deleteUsers(users.map((u) => u.uid));
});

const FAUSSE = 'paul@gmial.exemple';
const BONNE = 'paul@gmail.exemple';
const corriger = (id, email) => s.appeler('gestionCommande', { commande: id, action: 'corrigerEmail', email }, a.TANGUY);
const invitation = (fid, email) => s.lire(`families/${fid}/invitations/${email}`);

test('adresse fausse à la commande : corrigée, celui qui a payé reçoit sa confirmation et entre dans sa famille comme responsable', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: FAUSSE });
  const { fid } = await commande(id);
  assert.ok(await invitation(fid, FAUSSE));
  assert.deepStrictEqual(mailsA(BONNE), []);

  assert.deepStrictEqual(await corriger(id, ` ${BONNE.toUpperCase()} `), { ok: true, email: BONNE, stripe: 'fait' });
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.email, BONNE);
  assert.strictEqual((await s.lire(`families/${fid}`)).proprietaireEmail, BONNE);
  assert.ok(!(await invitation(fid, FAUSSE)), 'l\'inconnu de la fausse adresse n\'entre plus');
  const inv = await invitation(fid, BONNE);
  assert.strictEqual(inv.email, BONNE);
  assert.strictEqual(inv.preparee, true);
  assert.strictEqual(s.stripe.etat.clients.get(c.stripeCustomerId).email, BONNE, 'factures à la bonne adresse');
  assert.strictEqual(mailsA(BONNE).filter((m) => /^Merci pour votre commande/.test(m)).length, 1, 'confirmation renvoyée, une fois');
  assert.strictEqual(mailsA('contact@mapapote.fr').filter((m) => /commande/i.test(m)).length, 1, 'pas une 2e « nouvelle commande »');

  const paul = await s.compte('Paul', BONNE);
  await a.entrerParInvitation(paul, fid);
  assert.strictEqual((await s.lire(`families/${fid}`)).createdBy, paul.uid);
  await assert.rejects(corriger(id, BONNE), /déjà/);
  await assert.rejects(corriger(id, 'pas une adresse'), /invalide/);
});

test('adresse fausse, déjà entré par la page « Merci » : son compte passe à la bonne adresse, il garde sa famille', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: FAUSSE });
  const { fid } = await commande(id);
  const u = await admin.auth().createUser({ email: FAUSSE, emailVerified: true });
  await admin.auth().setCustomUserClaims(u.uid, { billet: true, billetFid: fid });
  await a.entrerParInvitation({ uid: u.uid, email: FAUSSE, prenom: 'Paul' }, fid);

  await corriger(id, BONNE);
  await s.calme();
  const compte = await admin.auth().getUser(u.uid);
  assert.strictEqual(compte.email, BONNE);
  assert.strictEqual(compte.customClaims.billet, true, 'la boîte reste à prouver');
  assert.strictEqual((await s.lire(`families/${fid}/members/${u.uid}`)).email, BONNE);
  assert.strictEqual((await s.lire(`families/${fid}`)).createdBy, u.uid);
  assert.ok(!(await invitation(fid, BONNE)), 'déjà dans la famille : pas d\'invitation en plus');
});

test('correction refusée : quelqu\'un lit vraiment l\'ancienne adresse et est dans la famille, bonne adresse déjà prise, commande annulée', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: FAUSSE });
  const { fid } = await commande(id);
  const u = await admin.auth().createUser({ email: FAUSSE, emailVerified: true });
  await a.entrerParInvitation({ uid: u.uid, email: FAUSSE, prenom: 'Paul' }, fid);
  await assert.rejects(corriger(id, BONNE), /Changer le payeur/);

  await admin.auth().setCustomUserClaims(u.uid, { billet: true, billetFid: fid });
  await admin.auth().createUser({ email: BONNE, emailVerified: true });
  await assert.rejects(corriger(id, BONNE), /déjà un compte/);
  assert.strictEqual((await commande(id)).email, FAUSSE, 'rien n\'a bougé');
  assert.strictEqual((await admin.auth().getUser(u.uid)).email, FAUSSE);

  await s.db.doc(`commandes/${id}`).update({ expedition: 'annulee' });
  await s.calme();
  await assert.rejects(corriger(id, BONNE), /annulée/);
});

test('proche venu par le code, puis invité par e-mail pendant qu\'il attend : il entre, au lieu de rester à la porte', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: BONNE });
  const { fid } = await commande(id);
  const paul = await s.compte('Paul', BONNE);
  await a.entrerParInvitation(paul, fid);
  const lea = await s.compte('Léa', 'lea@exemple.fr');
  const fiche = s.db.doc(`families/${fid}/members/${lea.uid}`);
  await fiche.set({
    name: 'Léa', role: 'famille', code: (await s.lire(`families/${fid}`)).code, uid: lea.uid, email: lea.email,
    status: 'pending', joinedAt: s.FieldValue.serverTimestamp(),
  });
  await s.calme();
  await s.db.doc(`families/${fid}/invitations/${lea.email}`).set({ email: lea.email, fid, familyName: 'Mamie', invitedBy: 'Paul', createdAt: s.FieldValue.serverTimestamp() });
  assert.deepStrictEqual(await s.appeler('inviterParEmail', { fid, email: 'Lea@exemple.fr' }, paul), { ok: true, acceptee: true });
  await s.calme();
  assert.strictEqual((await fiche.get()).get('status'), 'active');
  assert.ok(!(await invitation(fid, lea.email)));
  assert.strictEqual(mailsA(lea.email).length, 1, JSON.stringify(mailsA(lea.email)));
  assert.ok(!mailsA(lea.email).some((m) => /invite/i.test(m)), mailsA(lea.email)[0]);
});
