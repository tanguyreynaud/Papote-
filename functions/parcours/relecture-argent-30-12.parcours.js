// Relecture de l'argent par un œil neuf (30/12) : résilier depuis le site pendant l'arrêt automatique, matériel non rendu
// refusé tard par la banque (SEPA).

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');
const { abo, encaisse, abonnee, arreteePourImpaye, toutRegler, finir, abonnement } = require('./impaye-commun');

brancher();

const PAPOTE = 'contact@mapapote.fr';
const surLeSite = async (email, code, confirmer) => {
  const r = await s.requete('resilierSansCompte', { corps: { email, code, ...(confirmer ? { confirmer: true } : {}) }, depuis: '198.51.100.31' });
  await s.calme();
  return r;
};

test('Arrêt automatique annoncé, le client résilie depuis le site puis règle son retard : l\'abonnement s\'arrête, comme demandé', async () => {
  const f = await arreteePourImpaye('Odile');
  const { code } = await commande(f.id);
  s.boite.length = 0;
  const avant = await surLeSite(f.qui.email, code);
  assert.strictEqual(avant.json.etat, 'a-confirmer', JSON.stringify(avant.json));
  assert.strictEqual(avant.json.le, abo(f.id).cancel_at * 1000, 'même date que celle déjà annoncée');
  assert.ok(abo(f.id).metadata.arretAuto, 'rien ne change avant la confirmation');
  const r = await surLeSite(f.qui.email, code, true);
  assert.strictEqual(r.json.etat, 'resilie');
  assert.ok(!abo(f.id).metadata.arretAuto);
  assert.strictEqual(mailsA(f.qui.email).length, 1, JSON.stringify(mailsA(f.qui.email)));
  // Page rouverte : déjà demandé, pas de second e-mail.
  const encore = await surLeSite(f.qui.email, code, true);
  assert.strictEqual(encore.json.etat, 'deja');
  assert.strictEqual(mailsA(f.qui.email).length, 1);

  toutRegler(f.id);
  await s.calme();
  assert.ok(abo(f.id).cancel_at, 'le retard réglé ne fait pas repartir un abonnement résilié par le client');
  const n = encaisse().length;
  await finir(f.id);
  assert.strictEqual((await abonnement(f.fid)).statut, 'resilie');
  assert.strictEqual(encaisse().length, n, 'aucun mois de plus');
});

test('Matériel jamais rendu, prélevé par SEPA puis refusé quelques jours après : mise en demeure au client, une seule fois', async () => {
  const f = await abonnee('Ginette');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await finir(f.id);
  await s.tache('restitutions');
  await s.calme();
  s.avancer(32);
  await s.tache('restitutions');
  await s.calme();
  const c = await commande(f.id);
  assert.strictEqual(c.restitution.statut, 'facturee', JSON.stringify(c.restitution));
  s.boite.length = 0;
  s.avancer(4);
  const pi = s.stripe.etat.paiements.get(c.restitution.paiement);
  pi.status = 'requires_payment_method';
  const refus = { type: 'payment_intent.payment_failed', data: { object: { ...structuredClone(pi), last_payment_error: { message: 'Insufficient funds' } } } };
  s.stripe.etat.evenements.push({ ...refus, id: 'evt_relecture_1' });
  await s.calme();
  assert.strictEqual((await commande(f.id)).restitution.statut, 'echec');
  assert.deepStrictEqual(mailsA(f.qui.email), ['Mise en demeure : tablette Papote non rendue']);
  assert.strictEqual(mailsA(PAPOTE).filter((x) => /refusé/.test(x)).length, 1);
  assert.match(s.boite.find((m) => m.a === PAPOTE).texte, /200/);
  // Le même refus renvoyé par Stripe : rien de plus.
  s.stripe.etat.evenements.push({ ...refus, id: 'evt_relecture_2' });
  await s.calme();
  assert.strictEqual(mailsA(f.qui.email).length, 1);
  assert.strictEqual(mailsA(PAPOTE).filter((x) => /refusé/.test(x)).length, 1);
});

// Comme Stripe : un paiement que la banque a repris (contestation) ne se rembourse plus.
async function contestee(id, suite) {
  const f = [...s.stripe.etat.factures.values()].find((x) => x.subscription === id && x.status === 'paid');
  const pi = s.stripe.etat.paiements.get(f.payment_intent);
  s.stripe.etat.evenements.push({ id: `evt_litige_${id}`, type: 'charge.dispute.created', data: { object: { id: `dp_${id}`, amount: pi.amount, reason: 'fraudulent', payment_intent: pi.id } } });
  await s.calme();
  const vrai = s.stripe.api.refunds.create;
  s.stripe.api.refunds.create = async (p, o) => {
    if (p.payment_intent === pi.id) throw Object.assign(new Error('Charge ch_1 has been charged back; cannot issue a refund.'), { code: 'charge_disputed', type: 'StripeInvalidRequestError', statusCode: 400 });
    return vrai(p, o);
  };
  try { await suite(); } finally { s.stripe.api.refunds.create = vrai; }
}

test('Paiement contesté avant l\'envoi : Papote peut annuler la commande, rien n\'est rendu en plus', async () => {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'faux.client@exemple.fr' });
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);
  await contestee(id, async () => {
    s.boite.length = 0;
    const r = await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
    assert.deepStrictEqual([r.ok, r.rembourse, r.conteste], [true, 0, true]);
    await s.calme();
  });
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.strictEqual(abo(id).status, 'canceled');
  assert.strictEqual((await s.lire(`stock/${t.fiche}`)).commande, null, 'la tablette est de nouveau libre');
  assert.deepStrictEqual(mailsA('faux.client@exemple.fr'), [], 'pas de « Rien ne vous a été prélevé » à celui qui a contesté');
});

test('Premier prélèvement SEPA encore en route : commande annulée par Papote, puis la banque accepte : tout est rendu', async () => {
  await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: 'lent@exemple.fr', sepaEnAttente: true });
  await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
  await s.calme();
  s.avancer(4);
  s.stripe.banqueAccepte(session);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.strictEqual(s.stripe.rembourse(id), 6000, JSON.stringify(c.remboursement));
});

test('60 € contestés à la banque, puis changement d\'avis et tablette rendue : Papote ne les rend pas une deuxième fois', async () => {
  const paul = await s.compte('Paul', 'paul.conteste@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  await contestee(id, async () => {
    await s.appeler('retracter', { fid }, paul);
    s.avancer(5);
    s.boite.length = 0;
    await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
    await s.calme();
  });
  assert.ok(s.erreurs.length && s.erreurs.every((e) => /remboursement refusé/.test(e)), JSON.stringify(s.erreurs));
  s.erreurs.length = 0;
  const alerte = s.boite.find((m) => m.a === PAPOTE && /Remboursement/.test(m.sujet));
  assert.match(alerte.texte, /Ne rien rembourser à la main/);
  assert.doesNotMatch(alerte.texte, /Rembourser 60/);
  assert.strictEqual(s.stripe.rembourse(id), 0);
});
