// Du bouton « Payer » à la commande enregistrée (passe du 31/12, agent neuf) : ce que la page « Merci » reçoit et les
// e-mails, selon que la banque a répondu ou pas, qu'elle refuse, ou qu'un code promo rend tout gratuit.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const stock = require('../stock');
const { brancher, mailsA, commande } = require('./commun');

brancher();

const EMAIL = 'paul@exemple.fr';
const RECUE = 'Votre commande Papote est bien reçue';
const CONFIRMEE = 'Merci pour votre commande Papote';
const merci = async (session) => (await s.requete('codeCommande', { query: { session } })).json;

test('prélèvement bancaire : « reçue » tout de suite, l\'appli et la confirmation seulement quand la banque a dit oui', async () => {
  await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: EMAIL, sepaEnAttente: true });
  let m = await merci(session);
  assert.deepStrictEqual([m.etat, m.famille], ['attente', null], 'pas d\'espace famille à ouvrir pour l\'instant');
  assert.deepStrictEqual(mailsA(EMAIL), [RECUE]);
  const mail = s.boite.find((x) => x.a === EMAIL);
  assert.match(mail.texte, /Votre banque doit encore confirmer le prélèvement/);
  assert.match(mail.texte, /prélèvement de 60 € de mise en service/);
  assert.ok(mail.texte.includes(m.code), 'le même numéro de commande que sur la page');

  // Le même message de Stripe reçu une deuxième fois : pas de deuxième e-mail.
  s.stripe.etat.evenements.push({ id: 'evt_rejoue', type: 'checkout.session.completed', data: { object: structuredClone(s.stripe.etat.sessions.get(session)) } });
  await s.calme();
  assert.deepStrictEqual(mailsA(EMAIL), [RECUE]);

  s.avancer(4);
  s.stripe.banqueAccepte(session);
  await s.calme();
  m = await merci(session);
  assert.strictEqual(m.etat, 'payee');
  assert.match(m.famille, /\?code=/);
  assert.deepStrictEqual(mailsA(EMAIL), [RECUE, CONFIRMEE]);
  assert.strictEqual((await commande(id)).expedition, 'a-preparer');
});

test('prélèvement refusé par la banque : la page « Merci » rouverte ne dit plus que la commande est enregistrée', async () => {
  await a.tablettePreparee();
  const { session } = await a.commanderEtPayer({ email: EMAIL, sepaEnAttente: true });
  s.avancer(4);
  s.stripe.banqueRefuse(session);
  await s.calme();
  const m = await merci(session);
  assert.deepStrictEqual([m.etat, m.famille], ['refusee', null]);
  assert.deepStrictEqual(mailsA(EMAIL), [RECUE, 'Votre paiement Papote n\'a pas abouti']);
});

test('carte : payée tout de suite, un seul e-mail au client, rien ne parle de code promo', async () => {
  await a.tablettePreparee();
  const { session } = await a.commanderEtPayer({ email: EMAIL, carte: true });
  const m = await merci(session);
  assert.deepStrictEqual([m.etat, m.payeCentimes, m.promo], ['payee', 6000, undefined]);
  assert.deepStrictEqual(mailsA(EMAIL), [CONFIRMEE]);
});

test('code promo : la page « Merci » dit la même chose que l\'e-mail, même avant le message de Stripe', async () => {
  await a.tablettePreparee();
  s.stripe.etat.coupons.set('toujours', { id: 'toujours', object: 'coupon', valid: true, percent_off: 100, duration: 'forever' });
  const session = await a.commanderSurLeSite({ email: EMAIL });
  s.stripe.payerSession(session, { email: EMAIL, carte: true, coupon: 'toujours' });
  for (const quand of ['avant', 'après']) {
    const { promo, payeCentimes } = await merci(session);
    assert.strictEqual(payeCentimes, 0);
    assert.strictEqual(promo.offert, true, `${quand} le message de Stripe`);
    assert.match(promo.ensuite, /couvre aussi l'abonnement/);
    await s.calme();
  }
  assert.ok(s.boite.find((x) => x.a === EMAIL).texte.includes((await merci(session)).promo.ensuite));

  await a.tablettePreparee();
  s.stripe.etat.coupons.set('unefois', { id: 'unefois', object: 'coupon', valid: true, percent_off: 100, duration: 'once' });
  const { session: b } = await a.commanderEtPayer({ email: 'zoe@exemple.fr', carte: true, coupon: 'unefois' });
  const { promo } = await merci(b);
  assert.deepStrictEqual([promo.regle, promo.ensuite, promo.offert], ['rien (code promo)', null, false], 'les mois restent au prix normal');
});

test('toute page de paiement se ferme au bout de 30 minutes, même sans tablette mise de côté', async () => {
  for (let i = 0; i <= stock.RESERVATIONS_MAX; i += 1) await a.tablettePreparee();
  for (let i = 0; i <= stock.RESERVATIONS_MAX; i += 1) await a.commanderSurLeSite({ email: `voisin${i}@exemple.fr` });
  const pages = [...s.stripe.etat.sessions.values()];
  assert.strictEqual(pages.length, stock.RESERVATIONS_MAX + 1);
  assert.strictEqual(pages.filter((p) => !p.params.metadata.reservation).length, 1, 'la dernière n\'a rien mis de côté');
  for (const p of pages) assert.ok(p.params.expires_at * 1000 <= Date.now() + stock.DUREE_PAIEMENT_MS + 60e3, 'fermée chez Stripe au bout de 30 minutes');
});
