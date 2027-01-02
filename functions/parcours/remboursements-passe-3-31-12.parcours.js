// Remboursements, troisième passe (31/12) : Stripe en panne un instant, sommes contestées, e-mails qui oubliaient une somme.
// Stripe imité.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { abonnee, finir } = require('./impaye-commun');

brancher();

const PHOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');
const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const casses = () => [...s.stripe.etat.paiements.values()].filter((p) => p.metadata && p.metadata.casse);
const materiel = () => [...s.stripe.etat.paiements.values()].filter((p) => /non rendu \(/.test(p.description || ''));
const premier = (id) => [...s.stripe.etat.paiements.values()].find((p) => p.invoice && s.stripe.etat.factures.get(p.invoice).subscription === id);
const matin = async (jours = 0) => { if (jours) s.avancer(jours); await s.tache('restitutions'); await s.calme(); };
const heure = async () => { s.avancer(1 / 24); await s.tache('finDeGrace'); await s.calme(); };
const geste = (id, action, extra = {}) => s.appeler('gestionCasse', { action, commande: id, ...extra }, a.TANGUY);
const textes = (email) => s.boite.filter((m) => m.a === email).map((m) => m.texte).join('\n');
const recue = async (f, donnees = {}) => { await s.appeler('tabletteRendue', { commande: f.id, ...donnees }, a.TANGUY); await s.calme(); };

// Commande payée ; envoyee : tablette chez le client, puis changement d'avis.
async function client(prenom, { envoyee = true } = {}) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.passe3@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  const f = { qui, id, code: (await commande(id)).code };
  if (envoyee) {
    await a.preparerEtEnvoyer(id, t);
    s.avancer(2);
    await a.afficherCode(t);
    const fid = await a.installer(qui, t);
    s.avancer(5);
    await s.appeler('retracter', { fid }, qui);
    await s.calme();
    s.avancer(4);
  }
  s.boite.length = 0;
  return f;
}
// Les n prochains remboursements n'ont pas de réponse de Stripe.
function panne(n = 1) {
  const { refunds } = s.stripe.api;
  const vrai = refunds.create;
  let reste = n;
  refunds.create = async (...x) => {
    if (reste > 0) { reste -= 1; throw Object.assign(new Error('Stripe injoignable'), { type: 'StripeAPIError', statusCode: 500 }); }
    refunds.create = vrai;
    return vrai(...x);
  };
}

test('Stripe en panne au retour de la tablette : les 60 € partent tout seuls l\'heure suivante', async () => {
  const f = await client('Panne');
  panne();
  await recue(f);
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'au-retour');
  assert.ok(!s.boite.some((m) => /à la main/.test(m.sujet)), 'rien n\'est demandé à Papote');
  s.erreurs.length = 0;
  await heure();
  await heure();
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'fait');
  assert.match(textes(f.qui.email), /rembourser 60 €/);
});

test('Stripe en panne à l\'annulation avant l\'envoi : le remboursement part tout seul l\'heure suivante, une seule fois', async () => {
  const f = await client('Avant', { envoyee: false });
  panne();
  await s.requete('resilierSansCompte', { methode: 'POST', corps: { email: f.qui.email, code: f.code, confirmer: true } });
  await s.calme();
  assert.ok(!s.boite.some((m) => /à la main/.test(m.sujet)));
  s.erreurs.length = 0;
  await heure();
  await heure();
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'fait');
});

test('Vrai refus de Stripe : Papote est toujours prévenu pour rendre à la main', async () => {
  const f = await client('Refus');
  const { refunds } = s.stripe.api;
  const vrai = refunds.create;
  refunds.create = async () => { throw Object.assign(new Error('Refus net'), { type: 'StripeInvalidRequestError', statusCode: 400 }); };
  try { await recue(f); } finally { refunds.create = vrai; }
  s.erreurs.length = 0;
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'echec');
  assert.ok(s.boite.some((m) => /à la main/.test(m.sujet)));
});

test('Deux remboursements de la même somme le même jour : les deux partent', async () => {
  const f = await client('Memesomme');
  // Mise en service à 10 € (code promo) : 5 € de chargeur cassé retirés, 5 € rendus, puis la casse est annulée.
  const p = premier(f.id);
  p.amount = 1000; p.latest_charge.amount = 1000;
  await recue(f, { abimee: true });
  await geste(f.id, 'annoncer', { cas: ['chargeur'], photos: [PHOTO] });
  await s.calme();
  assert.deepStrictEqual(rendus(), [500]);
  await geste(f.id, 'annuler');
  await s.calme();
  assert.deepStrictEqual(rendus(), [500, 500]);
});

test('Casse jamais facturable (abonnement offert par un code) : remboursé tout de suite, sans attendre 7 jours', async () => {
  const f = await client('Offert');
  await s.db.doc(`commandes/${f.id}`).update({ codePromo: { pourcent: 100, mois: null, reduction: 100, duree: 'forever' } });
  const regles = require('../abonnement');
  assert.ok(regles.materielOffert(await commande(f.id)), 'code qui offre l\'abonnement');
  await recue(f, { abimee: true });
  assert.deepStrictEqual(rendus(), [6000]);
});

test('60 € contestés à la banque, tablette rendue sans son chargeur : les 5 € sont prélevés, pas retenus sur rien', async () => {
  const f = await client('Conteste');
  s.stripe.contester(premier(f.id).id, 'lost');
  await s.calme();
  await recue(f, { manquants: ['chargeur'] });
  s.erreurs.length = 0;
  assert.deepStrictEqual(materiel().map((p) => p.amount), [500]);
  assert.strictEqual((await commande(f.id)).restitution.retenue, undefined);
});

test('60 € contestés, chargeur prélevé à part, litige gagné : 60 € rendus, le chargeur payé une seule fois', async () => {
  const f = await client('Contestegagne');
  const litige = s.stripe.contester(premier(f.id).id);
  await s.calme();
  await recue(f, { manquants: ['chargeur'] });
  s.erreurs.length = 0;
  s.stripe.clore(litige, 'won');
  await s.calme();
  assert.deepStrictEqual([materiel().map((p) => p.amount), rendus()], [[500], [6000]]);
});

for (const issue of ['lost', 'won']) {
  test(`Casse : 70 € contestés à la banque, « Rembourser » touché, litige ${issue === 'won' ? 'gagné' : 'perdu'} : le client retrouve 130 €, une seule fois`, async () => {
    const f = await client(`Casse${issue}`);
    await recue(f, { abimee: true });
    await geste(f.id, 'annoncer', { cas: ['ecran'], photos: [PHOTO] });
    await s.calme();
    await matin(14.1);
    assert.deepStrictEqual(casses().map((p) => p.amount), [7000]);
    const litige = s.stripe.contester(casses()[0].id, issue === 'won' ? undefined : 'lost');
    await s.calme();
    await geste(f.id, 'rembourser');
    await s.calme();
    assert.strictEqual((await commande(f.id)).casse.statut, 'remboursee');
    assert.deepStrictEqual(rendus(), [6000], 'les 70 € sont déjà revenus par la banque');
    if (issue === 'won') {
      s.stripe.clore(litige, 'won');
      await s.calme();
      s.stripe.clore(litige, 'won');
      await s.calme();
      assert.deepStrictEqual(rendus(), [6000, 7000]);
    }
  });
}

test('200 € prélevés puis tablette rendue : l\'e-mail dit la somme rendue', async () => {
  for (const [prenom, manquants, somme] of [['Entiere', [], 200], ['Sanscable', ['cable'], 195]]) {
    const f = await abonnee(prenom);
    await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
    await s.calme();
    await finir(f.id);
    await matin(31);
    s.boite.length = 0;
    await recue(f, { manquants });
    assert.match(textes(f.qui.email), new RegExp(`rembourser ${somme} €`));
  }
});

test('Annulation par Papote coupée après le remboursement, puis retouchée : l\'e-mail dit bien 60 € rendus', async () => {
  const f = await client('Coupee', { envoyee: false });
  await s.stripe.api.refunds.create({ payment_intent: premier(f.id).id });
  const r = await s.appeler('gestionAnnulerCommande', { commande: f.id }, a.TANGUY);
  await s.calme();
  assert.strictEqual(r.rembourse, 6000);
  assert.deepStrictEqual(rendus(), [6000]);
  assert.match(textes(f.qui.email), /60 €/);
  assert.strictEqual((await commande(f.id)).remboursement.montant, 6000);
});

test('Remboursement raté faute d\'argent sur le compte Stripe : on ne demande pas un autre compte au client', async () => {
  const f = await client('Vide');
  await recue(f);
  s.boite.length = 0;
  await s.requete('stripeWebhook', { entetes: { 'stripe-signature': 'faux' }, corps: { id: 'evt_vide', type: 'refund.failed', data: { object: { id: 're_vide', amount: 6000, status: 'failed', failure_reason: 'insufficient_funds', metadata: { commande: f.id, motif: 'annulation' } } } } });
  await s.calme();
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'echec');
  const alerte = s.boite.find((m) => /Remboursement/.test(m.sujet));
  assert.ok(alerte && /Alimenter/.test(alerte.texte) && !/autre compte/.test(alerte.texte), alerte && alerte.texte);
});
