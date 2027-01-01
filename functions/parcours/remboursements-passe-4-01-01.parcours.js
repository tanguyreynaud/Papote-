// Remboursements, quatrième passe (01/01) : deux gestes en même temps, tablette déjà rendue, Stripe en panne au mauvais moment.
// Stripe imité.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const abo = (id) => s.stripe.etat.abonnements.get(id);
const premier = (id) => [...s.stripe.etat.paiements.values()].find((p) => p.invoice && s.stripe.etat.factures.get(p.invoice).subscription === id);
const matin = async (jours = 0) => { if (jours) s.avancer(jours); await s.tache('restitutions'); await s.calme(); };
const heure = async () => { s.avancer(1 / 24); await s.tache('finDeGrace'); await s.calme(); };
const textes = (email) => s.boite.filter((m) => m.a === email).map((m) => m.texte).join('\n');
const recue = async (f, donnees = {}) => { await s.appeler('tabletteRendue', { commande: f.id, ...donnees }, a.TANGUY); await s.calme(); };

// Commande payée ; installee : tablette chez le client depuis 5 jours.
async function client(prenom, { installee = true } = {}) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.passe4@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  const f = { qui, id, t };
  if (installee) {
    await a.preparerEtEnvoyer(id, t);
    s.avancer(2);
    await a.afficherCode(t);
    f.fid = await a.installer(qui, t);
    s.avancer(5);
  }
  s.boite.length = 0;
  return f;
}
// Les n prochains appels de cette commande Stripe n'ont pas de réponse.
function panne(objet, methode, n = 1) {
  const o = s.stripe.api[objet];
  const vrai = o[methode];
  let reste = n;
  o[methode] = async (...x) => {
    if (reste > 0) { reste -= 1; if (!reste) o[methode] = vrai; throw Object.assign(new Error('Stripe injoignable'), { type: 'StripeAPIError', statusCode: 500 }); }
    return vrai(...x);
  };
}

test('Arrêté par Papote, tablette déjà rendue, puis le client annule dans les 30 jours : 60 € rendus, rien de réclamé', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const f = await client('Deja');
  await s.appeler('resilierAbonnement', { fid: f.fid, commande: f.id, par: 'papote' }, a.TANGUY);
  await s.calme();
  await s.appeler('renvoyerTablette', { fid: f.fid }, f.qui);
  await s.calme();
  s.avancer(5);
  await recue(f);
  assert.strictEqual((await commande(f.id)).restitution.statut, 'rendue');
  s.boite.length = 0;
  await s.appeler('retracter', { fid: f.fid }, f.qui);
  await s.calme();
  const c = await commande(f.id);
  assert.strictEqual(c.restitution.statut, 'rendue', 'la tablette est déjà là');
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual(c.remboursement.statut, 'fait');
  assert.match(textes(f.qui.email), /60 €/);
  assert.doesNotMatch(textes(f.qui.email), /200 €/);
  await matin(31);
  assert.ok(![...s.stripe.etat.paiements.values()].some((p) => /non rendu/.test(p.description || '')), 'pas de 200 €');
});

test('Stripe muet au moment d\'arrêter l\'abonnement : « Annuler la commande » échoue au lieu de laisser courir l\'abonnement', async () => {
  const f = await client('Muet', { installee: false });
  panne('subscriptions', 'retrieve');
  await assert.rejects(s.appeler('gestionAnnulerCommande', { commande: f.id }, a.TANGUY));
  s.erreurs.length = 0;
  await s.appeler('gestionAnnulerCommande', { commande: f.id }, a.TANGUY);
  await s.calme();
  assert.strictEqual(abo(f.id).status, 'canceled');
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual((await commande(f.id)).expedition, 'annulee');
});

test('Papote et le client annulent au même moment : un seul remboursement, pas de « à faire à la main »', async () => {
  const f = await client('Ensemble', { installee: false });
  // Le client touche « Annuler » pendant que l'annulation de Papote attend Stripe.
  const { refunds } = s.stripe.api;
  const vrai = refunds.create;
  let duClient;
  refunds.create = async (...x) => {
    refunds.create = vrai;
    duClient = s.appeler('retracter', { commande: f.id }, a.TANGUY).then(() => 'fait', (e) => e.message);
    await duClient;
    return vrai(...x);
  };
  await s.appeler('gestionAnnulerCommande', { commande: f.id }, a.TANGUY);
  await s.calme();
  assert.match(await duClient, /déjà en cours/);
  assert.deepStrictEqual(rendus(), [6000]);
  const c = await commande(f.id);
  assert.strictEqual(c.remboursement.statut, 'fait');
  assert.strictEqual(s.boite.filter((m) => m.a === f.qui.email && /annul/i.test(m.sujet)).length, 1);
  assert.ok(!s.boite.some((m) => /à la main/.test(m.sujet)));
});

test('Prélèvement confirmé après l\'annulation, Stripe en panne : rendu tout seul, rien à faire à la main', async () => {
  const qui = await s.compte('Lente', 'lente.passe4@exemple.fr');
  const { session, abonnement: id } = await a.commanderEtPayer({ email: qui.email, sepaEnAttente: true });
  await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
  await s.calme();
  s.boite.length = 0;
  panne('refunds', 'create');
  s.stripe.banqueAccepte(typeof session === 'string' ? session : session.id);
  const message = { ...s.stripe.etat.evenements[0] };
  await s.calme();
  s.erreurs.length = 0;
  assert.ok(!s.boite.some((m) => /à la main/.test(m.texte)), 'rien de demandé à Papote');
  // Stripe renvoie son message plus tard.
  s.avancer(1 / 24);
  s.stripe.etat.evenements.push(message);
  await s.calme();
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual((await commande(id)).remboursement.statut, 'fait');
});

test('Un des deux paiements contesté, carte SIM manquante : son prix est gardé sur l\'autre paiement', async () => {
  const f = await client('Litige');
  s.stripe.finirEssai(f.id); // un mois déjà payé
  await s.calme();
  await s.appeler('retracter', { fid: f.fid }, f.qui);
  await s.calme();
  s.stripe.contester(premier(f.id).id, 'lost');
  await s.calme();
  s.avancer(4);
  await recue(f, { manquants: ['sim'] });
  s.erreurs.length = 0;
  assert.deepStrictEqual(rendus(), [1990], 'le mois de 29,90 € moins la carte SIM à 10 €');
});

test('Retour déjà commencé, puis annulation dans les 30 jours : le même QR code, une seule étiquette payée', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const f = await client('Retour');
  await s.appeler('resilierAbonnement', { fid: f.fid, commande: f.id, par: 'papote' }, a.TANGUY);
  await s.calme();
  const qr = await s.appeler('renvoyerTablette', { fid: f.fid }, f.qui);
  await s.calme();
  await s.appeler('retracter', { fid: f.fid }, f.qui);
  await s.calme();
  assert.strictEqual((await commande(f.id)).restitution.qr, qr.qr);
  assert.strictEqual((await s.appeler('renvoyerTablette', { fid: f.fid }, f.qui)).qr, qr.qr);
  assert.strictEqual([...s.sendcloud.colis.values()].filter((c) => c.sens !== 'aller').length, 1);
  await recue(f);
  assert.deepStrictEqual(rendus(), [6000]);
});
