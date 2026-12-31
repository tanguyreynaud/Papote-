// Argent relu par un 2e agent neuf (31/12) : prélèvement en route pendant le délai, arrêt demandé par la famille pendant
// l'arrêt automatique, tablette revenue mais un élément encore dû, colis jamais reçu, colis revenu avec un mois refusé.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { abonnee, finir, abonnement, encaisse, abo, arreteePourImpaye, ouvertes, sujets, deuxFois } = require('./impaye-commun');

brancher();

const reprendre = (f) => s.appeler('creerPaiement', { fid: f.fid, formule: 'sim', tablette: 'incluse', accord: true }, f.qui).then((r) => r, (e) => e.message);
// La banque traite le prélèvement de cette facture (SEPA : quelques jours).
function enRoute(facture) {
  const id = `pi_route_${facture.id}`;
  s.stripe.etat.paiements.set(id, { id, object: 'payment_intent', status: 'processing', customer: facture.customer, amount: facture.amount_due });
  facture.payment_intent = id;
  return s.stripe.etat.paiements.get(id);
}

test('Retard déjà en prélèvement à la banque : pas de pause ni d\'e-mail « en pause » le temps de sa réponse ; refusé, la pause vient', async () => {
  const f = await abonnee('Sepa');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  s.avancer(5);
  const pi = enRoute(ouvertes(f.id)[0]);
  s.boite.length = 0;
  s.avancer(3);
  await deuxFois('finDeGrace');
  assert.strictEqual((await abonnement(f.fid)).statut, 'impaye');
  assert.deepStrictEqual(sujets(f.qui.email), []);
  pi.status = 'requires_payment_method';
  await deuxFois('finDeGrace');
  assert.strictEqual((await abonnement(f.fid)).statut, 'suspendu');
  assert.strictEqual(sujets(f.qui.email).length, 1);
});

test('En pause depuis 30 jours, tout le retard en prélèvement à la banque : pas d\'arrêt automatique ce jour-là', async () => {
  const f = await abonnee('Pause');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  s.avancer(8);
  await deuxFois('finDeGrace');
  assert.strictEqual((await abonnement(f.fid)).statut, 'suspendu');
  s.avancer(29);
  const pi = enRoute(ouvertes(f.id)[0]);
  s.avancer(2);
  await deuxFois('restitutions');
  assert.ok(!abo(f.id).cancel_at, 'payé en route : pas arrêté');
  pi.status = 'requires_payment_method';
  await deuxFois('restitutions');
  assert.ok(abo(f.id).cancel_at, 'refusé : arrêté');
});

test('Arrêt automatique, puis la famille touche « Résilier », puis paie tout : elle peut reprendre seule', async () => {
  const f = await arreteePourImpaye('Rita');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await finir(f.id);
  assert.match(String(await reprendre(f)), /paiement en retard/);
  for (const x of ouvertes(f.id)) s.stripe.payerFacture(x.id);
  await s.calme();
  const r = await reprendre(f);
  assert.strictEqual(typeof r, 'object', `reprise après tout payé : ${r}`);
});

test('Arrêt automatique, puis Papote arrête à la main : toujours à voir avec Papote', async () => {
  const f = await arreteePourImpaye('Paul');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.appeler('resilierAbonnement', { fid: f.fid, commande: f.id, par: 'papote' }, a.TANGUY);
  await finir(f.id);
  for (const x of ouvertes(f.id)) s.stripe.payerFacture(x.id);
  await s.calme();
  assert.match(String(await reprendre(f)), /écrivez-nous/);
});

test('Tablette revenue sans son chargeur, 5 € refusés : pas de reprise « tablette déjà chez vous », la somme reste due', async () => {
  const f = await abonnee('Reste');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await finir(f.id);
  s.stripe.carteExpiree(f.id);
  const r = await s.appeler('tabletteRendue', { commande: f.id, manquants: ['chargeur'] }, a.TANGUY);
  assert.strictEqual(r.ok, false);
  await s.calme();
  const x = await reprendre(f);
  assert.match(typeof x === 'string' ? x : `page ouverte ${JSON.stringify(x)}`, /reste à régler/);
  assert.strictEqual((await commande(f.id)).restitution.statut, 'echec');
});

async function partieJamaisRecue(email) {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email, carte: true });
  await a.preparerEtEnvoyer(id, t);
  await s.calme();
  return id;
}
test('Colis jamais reçu : le premier mois attend, rien n\'est prélevé avant la réception', async () => {
  const id = await partieJamaisRecue('jamais.recu@exemple.fr');
  for (let j = 0; j < 40; j += 1) { s.avancer(1); await s.tache('restitutions'); }
  await s.calme();
  assert.ok(abo(id).trial_end * 1000 > Date.now(), `premier prélèvement prévu le ${new Date(abo(id).trial_end * 1000).toISOString()}, nous sommes le ${new Date().toISOString()}`);
  // Retiré enfin : 30 jours à partir de là, comme les autres.
  await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
  await s.calme();
  const jours = (abo(id).trial_end * 1000 - Date.now()) / s.JOUR;
  assert.ok(jours > 29.5 && jours < 37.5, `${jours} jours`);
});

test('Colis revenu sans avoir été retiré, un mois refusé par la banque : plus aucune facture à payer', async () => {
  const id = await partieJamaisRecue('revenu@exemple.fr');
  s.avancer(34);
  s.stripe.finirEssai(id);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  assert.ok(ouvertes(id).length, 'un mois refusé');
  await s.appeler('gestionAnnulerCommande', { commande: id, colisRevenu: true }, a.TANGUY);
  await s.calme();
  assert.strictEqual(ouvertes(id).length, 0);
});
