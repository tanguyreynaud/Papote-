// Du bouton « Payer » à la page « Merci », 2e passe (agent neuf, 01/01) : ce qui arrive quand le réseau, Stripe ou la
// banque flanche au mauvais moment.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

brancher();

const EMAIL = 'paul@exemple.fr';
const payerLeSite = (plus = {}) => s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, pnom: 'Mamie', email: EMAIL, essai: '', ...plus } });
const pages = () => s.stripe.etat.sessions.size;
// Une méthode de Stripe qui échoue une fois, comme une coupure.
function enPanneUneFois(objet, methode, avant = () => { throw Object.assign(new Error('Connexion à Stripe coupée'), { type: 'StripeConnectionError' }); }) {
  const vraie = objet[methode];
  objet[methode] = async (...x) => { objet[methode] = vraie; await avant(...x); return vraie(...x); };
}

test('payé, mais le retour vers « Merci » se perd : « Payer » retouché ne fait pas payer une deuxième fois', async () => {
  for (let i = 0; i < 4; i += 1) await a.tablettePreparee();
  const r = await payerLeSite();
  s.stripe.payerSession(r.redirection.split('/').pop(), { email: EMAIL, carte: true });

  // Le message de Stripe n'est pas encore arrivé, la case « nouvelles de Papote » a changé entre-temps.
  let encore = await payerLeSite({ accord: '1' });
  assert.match(encore.redirection, /commande\.html\?deja=1$/);
  await s.calme();
  encore = await payerLeSite();
  assert.match(encore.redirection, /commande\.html\?deja=1$/);
  assert.strictEqual(pages(), 1, 'une seule page de paiement ouverte en tout');

  // Une autre tablette, pour une autre personne : possible tout de suite.
  assert.match((await payerLeSite({ pnom: 'Papi' })).redirection, /checkout\.stripe\.test/);
});

test('payé puis annulé : la même commande peut être repassée tout de suite', async () => {
  for (let i = 0; i < 2; i += 1) await a.tablettePreparee();
  const r = await payerLeSite();
  const { abonnement: id } = s.stripe.payerSession(r.redirection.split('/').pop(), { email: EMAIL, sepaEnAttente: true });
  await s.calme();
  assert.match((await payerLeSite()).redirection, /deja=1$/, 'prélèvement en attente : déjà passée aussi');
  s.stripe.banqueRefuse(r.redirection.split('/').pop());
  await s.calme();
  assert.strictEqual((await commande(id)).expedition, 'annulee');
  assert.match((await payerLeSite()).redirection, /checkout\.stripe\.test/);
});

test('page « Merci » : Stripe coupé un instant n\'est pas un « paiement inconnu », la page redemande', async () => {
  await a.tablettePreparee();
  const { session } = await a.commanderEtPayer({ email: EMAIL, carte: true });
  const lire = () => s.requete('codeCommande', { query: { session } });
  enPanneUneFois(s.stripe.api.checkout.sessions, 'retrieve');
  assert.strictEqual((await lire()).statut, 503);
  const r = await lire();
  assert.deepStrictEqual([r.statut, r.json.etat], [200, 'payee']);
  assert.strictEqual((await s.requete('codeCommande', { query: { session: 'cs_inconnue' } })).statut, 404);
});

test('prélèvement refusé, Stripe coupé à ce moment-là : l\'abonnement est arrêté au message suivant, un seul e-mail', async () => {
  await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: EMAIL, sepaEnAttente: true });
  s.avancer(4);
  enPanneUneFois(s.stripe.api.subscriptions, 'cancel');
  s.stripe.banqueRefuse(session);
  await s.calme().catch(() => null);
  s.erreurs.length = 0; // l'échec voulu
  s.avancer(0.01);
  s.stripe.banqueRefuse(session); // Stripe renvoie son message
  await s.calme();
  assert.strictEqual(s.stripe.etat.abonnements.get(id).status, 'canceled', 'plus aucun mois ne sera prélevé');
  assert.strictEqual(mailsA(EMAIL).filter((x) => /n'a pas abouti/.test(x)).length, 1);
});

test('messages de Stripe dans le désordre : le refus arrivé avant la commande n\'est pas perdu', async () => {
  await a.tablettePreparee();
  const session = await a.commanderSurLeSite({ email: EMAIL });
  const { abonnement: id } = s.stripe.payerSession(session, { email: EMAIL, sepaEnAttente: true });
  const retard = s.stripe.etat.evenements.splice(0);
  s.stripe.banqueRefuse(session);
  const refus = s.stripe.etat.evenements.shift();
  const envoyer = () => s.requete('stripeWebhook', { corps: refus, entetes: { 'stripe-signature': 'faux' } });
  assert.strictEqual((await envoyer()).statut, 500, 'Stripe renverra ce message');
  s.erreurs.length = 0;
  s.stripe.etat.evenements.push(...retard);
  await s.calme();
  s.avancer(0.01);
  assert.strictEqual((await envoyer()).statut, 200);
  await s.calme();
  assert.strictEqual((await commande(id)).expedition, 'annulee');
});

test('commande annulée pendant que Papote note l\'accord de la banque : elle reste annulée, tout est rendu', async () => {
  await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: EMAIL, sepaEnAttente: true });
  s.avancer(4);
  enPanneUneFois(s.stripe.api.customers, 'update', async () => {
    await s.db.doc(`commandes/${id}`).update({ expedition: 'annulee', retractation: { le: s.Timestamp.now(), montant: 0 } });
  });
  s.stripe.banqueAccepte(session);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'annulee', 'pas remise « à préparer »');
  assert.strictEqual(s.stripe.rembourse(id), 6000);
  assert.ok(!mailsA(EMAIL).includes('Merci pour votre commande Papote'));
});

test('retour sur une page de paiement qui va se fermer : une page neuve ; sinon la même', async () => {
  for (let i = 0; i < 2; i += 1) await a.tablettePreparee();
  const premiere = (await payerLeSite()).redirection;
  s.avancer(15 / 1440);
  assert.strictEqual((await payerLeSite()).redirection, premiere);
  s.avancer(10 / 1440);
  assert.notStrictEqual((await payerLeSite()).redirection, premiere);
  assert.strictEqual(s.stripe.etat.sessions.get(premiere.split('/').pop()).status, 'expired', 'l\'ancienne ne peut plus être payée');
});

test('serveur lent à ouvrir le paiement : la page dure toujours au moins 30 minutes, comme Stripe l\'exige', async () => {
  await a.tablettePreparee();
  enPanneUneFois(s.stripe.api.prices, 'list', async () => s.avancer(15 / 86400));
  const r = await payerLeSite();
  assert.match(r.redirection, /checkout\.stripe\.test/);
});
