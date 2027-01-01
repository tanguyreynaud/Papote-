// Ce que le faux Stripe ne peut pas montrer du paiement d'une commande (passe du 31/12) : la vraie page Stripe quand on
// revient en arrière, quand la banque refuse la carte, et le prélèvement bancaire accepté ou refusé plus tard.
// Même bac à sable et même garde-fou que vrai-stripe.reel.js. Sans STRIPE_REEL, l'essai est sauté.

const test = require('node:test');
const assert = require('node:assert');

if (!process.env.STRIPE_REEL) {
  test('vrai Stripe : sauté (secret STRIPE_BAC_A_SABLE absent)', { skip: true }, () => {});
} else {
  const s = require('./simulation');
  const a = require('./acteurs');
  const { mailsA, commande } = require('./commun');
  const api = s.stripeReel.api;
  const { tarifsDuBacASable, payerSurLaVraiePage } = require('./page-stripe');
  const clients = [];
  test.before(async () => { await s.demarrer(); await tarifsDuBacASable(api); });
  test.after(async () => {
    for (const c of clients) await api.customers.del(c).catch(() => null);
    await s.arreter();
  }, { timeout: 60_000 });
  // L'erreur tout de suite dans le journal : le résumé de node ne vient qu'à la fin de tous les fichiers.
  const essai = (nom, corps) => test(nom, () => corps().catch((e) => { console.log(`${nom}\n${e.stack}`); throw e; }));
  const merci = async (session) => (await s.requete('codeCommande', { query: { session } })).json;
  const jusqua = async (vrai, tours) => {
    for (let i = 0; i < tours; i += 1) { await s.calme(); if (await vrai()) return true; }
    return false;
  };

  // Commande sur le site, payée sur la vraie page : { email, session, id }.
  async function commander(nom, options) {
    await s.remettreAZero();
    await a.tablettePreparee();
    const email = `${nom}.${Date.now()}@exemple.fr`;
    const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email } });
    assert.match(r.redirection || '', /^https:\/\/checkout\.stripe\.com\//);
    const session = (await s.db.collection('reservations').get()).docs[0].get('session');
    s.stripeReel.nos.add(session);
    try {
      await payerSurLaVraiePage(r.redirection, { email, prefixe: `${nom}-`, ...options });
    } finally {
      const fin = await api.checkout.sessions.retrieve(session);
      if (fin.customer) { clients.push(fin.customer); s.stripeReel.nos.add(fin.customer); }
      if (fin.status === 'open') await api.checkout.sessions.expire(session).catch(() => null);
    }
    // La page « Merci » s'ouvre souvent avant le message de Stripe : elle doit déjà dire vrai.
    const tout = await merci(session);
    let id = null;
    assert.ok(await jusqua(async () => { id = ((await s.db.collection('commandes').where('email', '==', email).get()).docs[0] || {}).id; return id; }, 10), 'commande créée');
    return { email, session, id, tout };
  }
  const sansErreur = () => {
    s.secretsLus.forEach((m) => s.erreurs.splice(s.erreurs.indexOf(m), 1));
    assert.deepStrictEqual(s.erreurs, [], 'erreurs des fonctions');
  };

  essai('P1. retour en arrière, puis carte refusée, puis bonne carte : une seule commande, 60 € une seule fois', async () => {
    const c = await commander('refus', { retourDAbord: true, refusDAbord: true });
    assert.strictEqual(c.tout.etat, 'payee');
    assert.strictEqual((await s.db.collection('commandes').get()).size, 1);
    const cmd = await commande(c.id);
    assert.strictEqual(cmd.expedition, 'a-preparer');
    const encaisse = (await api.charges.list({ customer: cmd.stripeCustomerId, limit: 10 })).data.filter((x) => x.status === 'succeeded');
    assert.deepStrictEqual(encaisse.map((x) => x.amount), [6000]);
    assert.deepStrictEqual(mailsA(c.email), ['Merci pour votre commande Papote']);
    sansErreur();
  });

  essai('P2. prélèvement bancaire accepté plus tard : « reçue », puis confirmée', async () => {
    const c = await commander('sepaoui', { iban: 'FR3020041010050500013M02609' });
    assert.deepStrictEqual([c.tout.etat, c.tout.famille], ['attente', null]);
    assert.deepStrictEqual(mailsA(c.email), ['Votre commande Papote est bien reçue']);
    assert.ok(await jusqua(async () => (await merci(c.session)).etat === 'payee' && (await commande(c.id)).expedition === 'a-preparer', 100), 'la banque de test a dit oui');
    await s.calme();
    assert.match((await merci(c.session)).famille || '', /\?code=/);
    assert.deepStrictEqual(mailsA(c.email), ['Votre commande Papote est bien reçue', 'Merci pour votre commande Papote']);
    sansErreur();
  });

  essai('P3. prélèvement bancaire refusé plus tard : commande annulée, la page « Merci » le dit', async () => {
    const c = await commander('sepanon', { iban: 'FR7920041010050500013M02600' });
    assert.strictEqual(c.tout.etat, 'attente');
    const refus = await jusqua(async () => (await merci(c.session)).etat === 'refusee', 100);
    if (!refus) { // ce que Stripe et Papote en disent, dans le journal
      const cmd = await commande(c.id);
      const abo = await api.subscriptions.retrieve(c.id, { expand: ['latest_invoice.payment_intent'] });
      const pi = (abo.latest_invoice || {}).payment_intent || {};
      console.log('P3, pas de refus vu :', JSON.stringify({ merci: await merci(c.session), expedition: cmd.expedition, statut: cmd.statut, abo: abo.status, facture: (abo.latest_invoice || {}).status, paiement: pi.status, mails: mailsA(c.email), erreurs: s.erreurs.map(String), evenements: (await api.events.list({ limit: 40 })).data.map((e) => e.type) }));
    }
    assert.ok(refus, 'la banque de test a dit non');
    assert.deepStrictEqual(mailsA(c.email), ['Votre commande Papote est bien reçue', 'Votre paiement Papote n\'a pas abouti']);
    assert.strictEqual((await api.subscriptions.retrieve(c.id)).status, 'canceled');
    sansErreur();
  });
}
