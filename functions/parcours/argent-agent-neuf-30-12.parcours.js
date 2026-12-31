// Argent relu par un agent neuf (30/12) : code promo « tout gratuit » et « mise en service seule » jusqu'à l'arrêt, paiement
// repris par la banque suivi jusqu'au bout, retour de tablette déjà remboursé ou contesté, reprise pendant une dette.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');
const { abonnee, finir, famille, encaisse, abo, arreteePourImpaye, ouvertes } = require('./impaye-commun');

brancher();

const PAPOTE = 'contact@mapapote.fr';
const payes = (id) => [...s.stripe.etat.factures.values()].filter((f) => f.subscription === id && f.status === 'paid' && f.amount_paid > 0).map((f) => f.payment_intent);
const messages = (email) => s.boite.filter((m) => m.a === email).map((m) => m.texte).join('\n');

// Un proche commande sur le site avec un code promo, installe, résilie, puis ne rend jamais la tablette.
async function vieAvecCode(formule, coupon) {
  s.stripe.etat.coupons.set('c1', { id: 'c1', object: 'coupon', valid: true, ...coupon });
  const qui = await s.compte('Jean', `jean.${formule}.${coupon.duration}@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: 'Jean Test', formule, carte: true, coupon: 'c1' });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(3);
  await a.afficherCode(t);
  const fid = await a.installer(qui, t);
  s.avancer(31);
  const pendant = (await famille(fid)).abonnement;
  await s.appeler('resilierAbonnement', { fid }, qui);
  await finir(id);
  await s.tache('restitutions');
  await s.calme();
  s.avancer(35);
  await s.tache('restitutions');
  await s.calme();
  return { qui, id, fid, pendant, c: await commande(id) };
}

for (const formule of ['sim', 'wifi']) {
  test(`Code « tout gratuit » (${formule}) : jamais un prix ni un prélèvement annoncé au client, rien de pris jusqu'au bout`, async () => {
    const r = await vieAvecCode(formule, { percent_off: 100, duration: 'forever' });
    assert.deepStrictEqual(encaisse().filter((x) => x > 0), []);
    assert.strictEqual(r.pendant.gratuit, true, 'l\'appli sait que rien n\'est à régler');
    const lu = messages(r.qui.email);
    assert.match(lu, /plus rien ne sera prélevé/);
    assert.doesNotMatch(lu, /€|est prélevé|seront prélevés/);
  });

  test(`Code « mise en service seule » (${formule}) : 0 € à la commande, puis les mois et le matériel au prix habituel`, async () => {
    // Même un code « une fois » pas limité à la mise en service, et encore noté sur l'abonnement : il a déjà servi.
    const r = await vieAvecCode(formule, { percent_off: 100, duration: 'once' });
    assert.deepStrictEqual(encaisse().filter((x) => x > 0), formule === 'sim' ? [2990, 20000] : [1990, 16000]);
    assert.strictEqual(r.pendant.gratuit, null);
    assert.match(messages(r.qui.email), new RegExp(`Ensuite : ${formule === 'sim' ? '29,90' : '19,90'} € par mois`));
  });
}

test('Mois repris par la banque : montré à Papote tant qu\'il n\'est ni gagné ni noté réglé, même des mois après', async () => {
  const f = await abonnee('Lucie');
  const [, mois] = payes(f.id);
  s.boite.length = 0;
  const litige = s.stripe.contester(mois);
  await s.calme();
  s.stripe.clore(litige, 'lost');
  await s.calme();
  assert.strictEqual(mailsA(PAPOTE).length, 2, JSON.stringify(mailsA(PAPOTE)));
  assert.match(mailsA(PAPOTE)[1], /repris par la banque \(29,90 €\)/);
  // Même issue renvoyée par Stripe : rien de plus.
  s.stripe.clore(litige, 'lost');
  await s.calme();
  assert.strictEqual(mailsA(PAPOTE).length, 2);
  s.avancer(120);
  const lire = async () => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === f.id);
  assert.match((await lire()).contestationAFaire, /doit encore 29,90 €/);
  await s.appeler('gestionCommande', { commande: f.id, action: 'contestationReglee' }, a.TANGUY);
  assert.strictEqual((await lire()).contestationAFaire, null);
  await assert.rejects(s.appeler('gestionCommande', { commande: f.id, action: 'contestationReglee' }, a.TANGUY), /rechargez/);
});

test('Litige gagné, message de fin reçu avant celui du début : plus rien à suivre', async () => {
  const f = await abonnee('Marc');
  const litige = s.stripe.contester(payes(f.id)[1], 'won');
  s.stripe.etat.evenements.length = 0;
  s.stripe.clore(litige, 'won');
  await s.calme();
  s.stripe.etat.evenements.push({ id: 'evt_debut', type: 'charge.dispute.created', data: { object: { ...litige, status: 'needs_response' } } });
  await s.calme();
  const c = await commande(f.id);
  assert.strictEqual(c.contestations.length, 1);
  assert.strictEqual(c.contestations[0].issue, 'gagnee');
});

// Matériel non rendu prélevé (200 €), puis la tablette arrive.
async function nonRendue(prenom) {
  const f = await abonnee(prenom);
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await finir(f.id);
  await s.tache('restitutions');
  s.avancer(32);
  await s.tache('restitutions');
  await s.calme();
  return { ...f, paiement: (await commande(f.id)).restitution.paiement };
}
test('200 € déjà rendus à la main dans Stripe, puis la tablette arrive : le retour s\'enregistre, rien n\'est rendu deux fois', async () => {
  const f = await nonRendue('Alice');
  await s.stripe.api.refunds.create({ payment_intent: f.paiement });
  const r = await s.appeler('tabletteRendue', { commande: f.id, manquants: [] }, a.TANGUY);
  assert.strictEqual(r.ok, true);
  assert.strictEqual((await commande(f.id)).restitution.statut, 'rendue');
  assert.strictEqual(s.stripe.etat.remboursements.length, 1);
});
test('200 € contestés à la banque, puis la tablette arrive : le retour s\'enregistre', async () => {
  const f = await nonRendue('Bruno');
  s.stripe.contester(f.paiement);
  await s.calme();
  const r = await s.appeler('tabletteRendue', { commande: f.id, manquants: [] }, a.TANGUY);
  assert.strictEqual(r.ok, true);
  assert.strictEqual((await commande(f.id)).restitution.rembourse.conteste, true);
});

test('Dernier mois refusé : pas de reprise tant qu\'il est dû ; facture annulée par Papote : reprise possible ; refus reçu en retard ignoré', async () => {
  const f = await abonnee('Diane');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  s.stripe.carteExpiree(f.id);
  await finir(f.id);
  const ref = s.db.doc(`commandes/${f.id}`);
  const { facture } = (await commande(f.id)).dernierMois;
  assert.ok(facture);
  const reprendre = () => s.appeler('creerPaiement', { fid: f.fid, formule: 'sim', tablette: 'incluse', accord: true }, f.qui).then(() => '', (e) => e.message);
  // Écriture du serveur passée après le refus de Stripe : « en-attente » alors que rien n'est en route.
  await ref.update({ 'dernierMois.statut': 'en-attente' });
  assert.match(await reprendre(), /paiement en retard/);
  await ref.update({ 'dernierMois.statut': 'echec' });
  assert.match(await reprendre(), /paiement en retard/);
  const f0 = structuredClone(s.stripe.etat.factures.get(facture));
  s.stripe.payerFacture(facture);
  await s.calme();
  assert.strictEqual((await commande(f.id)).dernierMois.statut, 'fait');
  s.stripe.etat.evenements.push({ id: 'evt_retard', type: 'invoice.payment_failed', data: { object: f0 } });
  await s.calme();
  assert.strictEqual((await commande(f.id)).dernierMois.statut, 'fait');
  await ref.update({ 'dernierMois.statut': 'echec' });
  s.stripe.etat.factures.get(facture).status = 'void';
  assert.doesNotMatch(await reprendre(), /paiement/);
});

test('Commande annulée, puis la banque annonce une carte volée : noté, mais pas « tablette déjà partie »', async () => {
  await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'annule.fraude@exemple.fr', carte: true });
  const [pi] = payes(id);
  await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
  await s.calme();
  s.boite.length = 0;
  s.stripe.etat.evenements.push({ id: 'evt_efw', type: 'radar.early_fraud_warning.created', data: { object: { id: 'issfr_9', payment_intent: pi } } });
  await s.calme();
  assert.ok((await commande(id)).alerteFraude);
  assert.deepStrictEqual(mailsA(PAPOTE), []);
});

test('Changement d\'avis, un paiement contesté parmi d\'autres : les autres sont rendus', async () => {
  const f = await abonnee('Hugo');
  // Deux paiements (60 € et un mois) ; commande de nouveau annulable, tablette rendue.
  const [mise, mois] = payes(f.id);
  s.stripe.contester(mise);
  await s.calme();
  await s.db.doc(`commandes/${f.id}`).update({ remboursement: { statut: 'au-retour', montant: 8990 }, retractation: { le: Date.now(), montant: 8990 }, restitution: { statut: 'attendue', avant: s.Timestamp.fromMillis(Date.now() + 30 * s.JOUR), mailLe: Date.now() } });
  await s.calme();
  await s.appeler('tabletteRendue', { commande: f.id, manquants: [] }, a.TANGUY);
  await s.calme();
  s.erreurs.length = 0;
  assert.deepStrictEqual(s.stripe.etat.remboursements.map((r) => [r.payment_intent, r.amount]), [[mois, 2990]]);
});

// Tanguy, 31/12 : « il peut reprendre Papote s'il paie le mois impayé + le dernier ».
test('Arrêt automatique pour impayé : reprise possible seulement une fois TOUT payé, sans écrire à Papote', async () => {
  const f = await arreteePourImpaye('Nadia');
  await finir(f.id);
  const reprendre = () => s.appeler('creerPaiement', { fid: f.fid, formule: 'sim', tablette: 'incluse', accord: true }, f.qui).then((r) => r, (e) => e.message);
  const dues = ouvertes(f.id);
  assert.strictEqual(dues.length, 2);
  assert.match(await reprendre(), /paiement en retard/);
  s.stripe.payerFacture(dues[0].id);
  await s.calme();
  assert.match(await reprendre(), /paiement en retard/, 'un seul des deux mois payé');
  s.stripe.etat.factures.get(dues[1].id).status = 'uncollectible';
  assert.match(await reprendre(), /paiement en retard/, 'notée perdue dans Stripe : toujours due');
  s.stripe.etat.factures.get(dues[1].id).status = 'open';
  s.stripe.payerFacture(dues[1].id);
  await s.calme();
  const r = await reprendre();
  assert.strictEqual(typeof r, 'object', `reprise après tout payé : ${r}`);
});

test('Arrêt décidé par Papote à la main : la famille ne reprend toujours pas seule', async () => {
  const f = await abonnee('Oscar');
  await s.appeler('resilierAbonnement', { fid: f.fid, commande: f.id, par: 'papote' }, a.TANGUY);
  assert.strictEqual(abo(f.id).metadata.arretPar, 'papote');
  await finir(f.id);
  await assert.rejects(s.appeler('creerPaiement', { fid: f.fid, formule: 'sim', tablette: 'incluse', accord: true }, f.qui), /écrivez-nous/);
});
