// Argent de l'abonnement, situations qui se croisent (31/12), avec le Stripe et le Sendcloud imités.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');
const { abo, abonnee, finir } = require('./impaye-commun');

brancher();

const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const paiements = (id) => [...s.stripe.etat.paiements.values()].filter((p) => p.invoice && s.stripe.etat.factures.get(p.invoice).subscription === id);
const materiel = () => [...s.stripe.etat.paiements.values()].filter((p) => /non rendu/.test(p.description || ''));
const derniers = () => [...s.stripe.etat.factures.values()].filter((f) => (f.metadata || {}).dernierMois);

// Commande payée, colis noté parti, pas encore retiré.
async function enRoute(prenom) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.passe2@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(1);
  s.boite.length = 0;
  return { qui, id, t, code: (await commande(id)).code, fid: (await commande(id)).fid };
}
const annuler = (f) => s.requete('resilierSansCompte', { methode: 'POST', corps: { email: f.qui.email, code: f.code, confirmer: true } });
// Abonnement arrêté, retour jamais fait : les 200 € sont prélevés.
async function deuxCents(prenom) {
  const f = await abonnee(prenom);
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  await finir(f.id);
  s.avancer(31);
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(materiel().map((p) => p.amount), [20000]);
  s.boite.length = 0;
  return f;
}

test('Annulée pendant que le colis roule, colis jamais retiré et revenu : 60 € rendus, jamais 200 € prélevés', async () => {
  const f = await enRoute('Revenu');
  await annuler(f);
  await s.calme();
  assert.strictEqual((await commande(f.id)).restitution.statut, 'attendue');
  s.avancer(15);
  s.boite.length = 0;
  await s.appeler('gestionAnnulerCommande', { commande: f.id, colisRevenu: true }, a.TANGUY);
  await s.calme();
  assert.deepStrictEqual(rendus(), [6000]);
  for (let i = 0; i < 4; i += 1) { s.avancer(11); await s.tache('restitutions'); await s.calme(); }
  const c = await commande(f.id);
  assert.deepStrictEqual(materiel(), []);
  assert.strictEqual(c.restitution.statut, 'annulee');
  assert.strictEqual(c.remboursement.statut, 'fait');
  assert.strictEqual(mailsA(f.qui.email).length, 1, 'un seul e-mail : colis revenu');
});

test('Commande déjà restée ainsi avant la correction : la tâche du matin ne prélève rien', async () => {
  const f = await enRoute('Ancienne');
  await annuler(f);
  await s.calme();
  await s.db.doc(`commandes/${f.id}`).update({ expedition: 'annulee', annulation: 'colis-revenu', 'restitution.mailLe': s.Timestamp.now() });
  await s.calme();
  s.avancer(40);
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(materiel(), []);
});

test('200 € contestés, tablette rendue, puis litige gagné par Papote : les 200 € sont rendus', async () => {
  const f = await deuxCents('Gagne');
  const litige = s.stripe.contester(materiel()[0].id);
  await s.calme();
  await s.appeler('tabletteRendue', { commande: f.id }, a.TANGUY);
  await s.calme();
  assert.deepStrictEqual(rendus(), []);
  s.stripe.clore(litige, 'won');
  await s.calme();
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(rendus(), [20000]);
  assert.strictEqual((await commande(f.id)).restitution.rembourse.statut, 'fait');
});

test('200 € contestés, tablette rendue sans son chargeur, litige gagné : 195 € rendus, le chargeur payé une seule fois', async () => {
  const f = await deuxCents('Gagnesans');
  const litige = s.stripe.contester(materiel()[0].id);
  await s.calme();
  await s.appeler('tabletteRendue', { commande: f.id, manquants: ['chargeur'] }, a.TANGUY);
  await s.calme();
  s.stripe.clore(litige, 'won');
  await s.calme();
  await s.tache('restitutions');
  await s.calme();
  const encaisse = materiel().reduce((t, p) => t + p.amount, 0);
  assert.strictEqual(encaisse - rendus().reduce((t, x) => t + x, 0), 500);
});

test('Commande annulée pendant une contestation, puis litige gagné : les 60 € sont rendus', async () => {
  const f = await enRoute('Annulelitige');
  const litige = s.stripe.contester(paiements(f.id)[0].id);
  await s.calme();
  await s.appeler('gestionAnnulerCommande', { commande: f.id, colisRevenu: true }, a.TANGUY);
  await s.calme();
  assert.deepStrictEqual(rendus(), []);
  s.boite.length = 0;
  s.stripe.clore(litige, 'won');
  await s.calme();
  const mail = s.boite.find((m) => /Litige gagné/.test(m.sujet));
  assert.ok(mail);
  assert.match(mail.sujet, /due au client/);
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'fait');
});

test('Papote arrête l\'abonnement, colis jamais retiré : aucun dernier mois prélevé', async () => {
  const f = await enRoute('Jamais');
  await s.appeler('resilierAbonnement', { fid: f.fid, par: 'papote' }, a.TANGUY);
  await s.calme();
  const encaisse = paiements(f.id).length;
  await finir(f.id);
  assert.strictEqual(paiements(f.id).length, encaisse);
  assert.deepStrictEqual(derniers(), []);
});

test('« Matériel reçu » coupé juste après le remboursement partiel, puis retouché : une seule fois', async () => {
  const f = await deuxCents('Coupe');
  await s.stripe.api.refunds.create({ payment_intent: materiel()[0].id, amount: 19500 }, { idempotencyKey: `restitution-rendue-${f.id}-19500` });
  await s.appeler('tabletteRendue', { commande: f.id, manquants: ['chargeur'] }, a.TANGUY);
  await s.calme();
  assert.deepStrictEqual(rendus(), [19500]);
  assert.strictEqual(materiel().length, 1);
  assert.strictEqual((await commande(f.id)).restitution.statut, 'rendue');
});

test('Changement d\'avis contesté, tablette rendue, puis litige gagné : les 60 € sont rendus une seule fois', async () => {
  const f = await enRoute('Avis');
  await s.db.doc(`commandes/${f.id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
  await annuler(f);
  await s.calme();
  const litige = s.stripe.contester(paiements(f.id)[0].id);
  await s.calme();
  await s.appeler('tabletteRendue', { commande: f.id }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'echec');
  assert.match(s.erreurs.join(), /charged back/);
  s.erreurs.length = 0; // attendu : la banque a l'argent, rien à rendre pour l'instant
  s.stripe.clore(litige, 'won');
  await s.calme();
  s.stripe.clore(litige, 'won');
  await s.calme();
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'fait');
});

test('Litige gagné sur un mois d\'un client qui continue : rien n\'est rendu', async () => {
  const f = await abonnee('Continue');
  const litige = s.stripe.contester(paiements(f.id).at(-1).id);
  await s.calme();
  s.boite.length = 0;
  s.stripe.clore(litige, 'won');
  await s.calme();
  assert.deepStrictEqual(rendus(), []);
  assert.ok(s.boite.some((m) => /^Litige gagné \(/.test(m.sujet)));
});

for (const refuse of [false, true]) {
  test(`Tablette reçue pendant que les 200 € partent (${refuse ? 'refusés' : 'acceptés'}) : rien ne reste pris ni réclamé`, async () => {
    const f = await abonnee(refuse ? 'Croiseno' : 'Croise');
    await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
    await s.calme();
    await finir(f.id);
    s.avancer(31);
    s.boite.length = 0;
    const { create } = s.stripe.api.paymentIntents;
    s.stripe.api.paymentIntents.create = async (...x) => {
      s.stripe.api.paymentIntents.create = create;
      await s.appeler('tabletteRendue', { commande: f.id }, a.TANGUY);
      if (refuse) throw Object.assign(new Error('Your card was declined.'), { code: 'card_declined', type: 'StripeCardError', statusCode: 402 });
      return create(...x);
    };
    try { await s.tache('restitutions'); } finally { s.stripe.api.paymentIntents.create = create; }
    await s.calme();
    assert.strictEqual((await commande(f.id)).restitution.statut, 'rendue');
    assert.deepStrictEqual(rendus(), refuse ? [] : [20000]);
    assert.ok(!mailsA(f.qui.email).some((x) => /demeure|prélev/i.test(x)), mailsA(f.qui.email).join(' | '));
  });
}

test('Mois déjà remboursé puis changement d\'avis, chargeur manquant : les 5 € restent retenus', async () => {
  const f = await enRoute('Retenue');
  await s.db.doc(`commandes/${f.id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
  s.avancer(20);
  s.stripe.finirEssai(f.id);
  await s.calme();
  const mois = paiements(f.id).at(-1);
  assert.strictEqual(mois.amount, 2990);
  await s.stripe.api.refunds.create({ payment_intent: mois.id });
  await annuler(f);
  await s.calme();
  await s.appeler('tabletteRendue', { commande: f.id, manquants: ['chargeur'] }, a.TANGUY);
  await s.calme();
  assert.deepStrictEqual(rendus(), [2990, 5500]);
});

test('« Colis revenu » touché après « Matériel reçu » sans chargeur : refusé, les 5 € restent gardés', async () => {
  const f = await enRoute('Doublebouton');
  await annuler(f);
  await s.calme();
  await s.appeler('tabletteRendue', { commande: f.id, manquants: ['chargeur'] }, a.TANGUY);
  await s.calme();
  await assert.rejects(s.appeler('gestionAnnulerCommande', { commande: f.id, colisRevenu: true }, a.TANGUY), /déjà noté reçu/);
  await s.calme();
  assert.deepStrictEqual(rendus(), [5500]);
});
