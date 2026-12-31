// Argent relu par un 3e agent neuf (31/12) : les situations qui se croisent. Prélèvement encore à la banque quand la tablette
// revient, quand Papote est repris ou quand la commande s'annule ; payeur changé pendant un retard.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { abonnee, finir, sujets, ouvertes, encaisse, abonnement } = require('./impaye-commun');

brancher();

const PAPOTE = 'contact@mapapote.fr';
const nonRendus = () => [...s.stripe.etat.paiements.values()].filter((p) => /non rendu/.test(p.description || ''));
const rendu = (pi) => s.stripe.etat.remboursements.filter((r) => r.payment_intent === pi).reduce((t, r) => t + r.amount, 0);

// Résiliée, pas rendue à temps : 200 € partis en prélèvement SEPA, la banque n'a pas encore répondu.
async function materielEnRoute(prenom) {
  const f = await abonnee(prenom);
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await finir(f.id);
  s.stripe.banqueLente(f.id);
  s.avancer(31);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual((await commande(f.id)).restitution.statut, 'facturee');
  assert.strictEqual(nonRendus()[0].status, 'processing');
  s.avancer(2);
  s.boite.length = 0;
  return { ...f, pi: nonRendus()[0].id };
}

test('Tablette revenue pendant que les 200 € sont à la banque : le retour s\'enregistre, les 200 € sont rendus dès qu\'ils arrivent', async () => {
  const f = await materielEnRoute('Tard');
  const r = await s.appeler('tabletteRendue', { commande: f.id, manquants: [] }, a.TANGUY);
  assert.strictEqual(r.ok, true);
  await s.calme();
  assert.strictEqual((await commande(f.id)).restitution.statut, 'rendue');
  s.avancer(1);
  await s.tache('restitutions');
  assert.strictEqual(rendu(f.pi), 0, 'pas encore arrivés');
  s.stripe.banqueRepond(f.pi, true);
  await s.calme();
  for (let j = 0; j < 2; j += 1) { s.avancer(1); await s.tache('restitutions'); }
  await s.calme();
  assert.strictEqual(rendu(f.pi), 20000, 'rendus une fois');
  assert.strictEqual((await commande(f.id)).restitution.rembourse.statut, 'fait');
});

test('Tablette revenue pendant que les 200 € sont à la banque, puis la banque refuse : rien n\'est dû, rien n\'est réclamé', async () => {
  const f = await materielEnRoute('Refus');
  await s.appeler('tabletteRendue', { commande: f.id, manquants: [] }, a.TANGUY);
  await s.calme();
  s.boite.length = 0;
  s.stripe.banqueRepond(f.pi, false);
  await s.calme();
  s.avancer(1);
  await s.tache('restitutions');
  await s.calme();
  const c = await commande(f.id);
  assert.strictEqual(c.restitution.statut, 'rendue');
  assert.notStrictEqual((c.restitution.rembourse || {}).statut, 'a-faire', 'plus rien à rendre');
  assert.deepStrictEqual([...sujets(f.qui.email), ...sujets(PAPOTE)], []);
});

test('Papote repris pendant que les 200 € sont à la banque, puis la banque refuse : plus de remboursement réessayé chaque matin', async () => {
  const f = await materielEnRoute('Reprise');
  const { url } = await s.appeler('creerPaiement', { fid: f.fid, formule: 'sim', tablette: 'incluse', accord: true }, f.qui);
  s.stripe.payerSession(url.split('/').pop(), { email: f.qui.email, carte: true });
  await s.calme();
  assert.strictEqual((await commande(f.id)).restitution.statut, 'annulee');
  s.stripe.banqueRepond(f.pi, false);
  await s.calme();
  s.avancer(1);
  await s.tache('restitutions');
  assert.notStrictEqual((await commande(f.id)).restitution.rembourse.statut, 'a-faire');
});

// Colis jamais retiré, un mois parti en SEPA, puis le colis revient : commande annulée.
async function annuleeMoisEnRoute(email) {
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email, carte: true });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(34);
  const pi = s.stripe.moisEnRoute(id);
  await s.calme();
  await s.appeler('gestionAnnulerCommande', { commande: id, colisRevenu: true }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(id)).remboursement.montant, 6000);
  s.boite.length = 0;
  return { id, pi };
}
test('Commande annulée pendant qu\'un mois est à la banque : le mois est rendu dès qu\'il arrive', async () => {
  const { id, pi } = await annuleeMoisEnRoute('annulee.sepa@exemple.fr');
  s.stripe.banqueRepond(pi, true);
  await s.calme();
  assert.strictEqual(rendu(pi), 2990);
  assert.strictEqual((await commande(id)).remboursement.montant, 8990);
});
test('Commande annulée pendant qu\'un mois est à la banque, puis refusé : la facture ne reste pas à payer', async () => {
  const { id, pi } = await annuleeMoisEnRoute('annulee.refus@exemple.fr');
  s.stripe.banqueRepond(pi, false);
  await s.calme();
  assert.strictEqual(ouvertes(id).length, 0);
});

// Un mois refusé, puis l'admin fait de Léa le payeur.
const lienDe = (m) => { const l = /regler\?c=(\w+)&j=([0-9a-f]{32})/.exec(m.texte); return { c: l[1], j: l[2] }; };
async function payeurChangeEnRetard(prenom) {
  const f = await abonnee(prenom);
  const lea = await s.compte('Lea', `lea.${prenom.toLowerCase()}@exemple.fr`);
  await a.rejoindre(lea, f.fid);
  s.avancer(30);
  s.boite.length = 0;
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  const ancien = lienDe(s.boite.find((m) => m.a === f.qui.email));
  const changer = () => s.appeler('gestionChangerPayeur', { fid: f.fid, uid: lea.uid, nom: 'Léa Durand' }, a.TANGUY).then(() => s.calme());
  return { ...f, lea, ancien, changer };
}
const pageDe = (r) => (r.redirection || '').split('/').pop();

test('Payeur changé pendant un retard : le lien « Régler » de l\'ancien payeur ne reprend plus l\'abonnement sur sa carte', async () => {
  const f = await payeurChangeEnRetard('Ancien');
  await f.changer();
  assert.strictEqual((await s.requete('regler', { query: f.ancien })).statut, 404);
});

test('Page « Régler » ouverte par l\'ancien payeur, validée après le changement : rien n\'est prélevé chez lui', async () => {
  const f = await payeurChangeEnRetard('Onglet');
  const page = pageDe(await s.requete('regler', { query: f.ancien }));
  await f.changer();
  const avant = encaisse().length;
  const moyen = s.stripe.etat.abonnements.get(f.id).default_payment_method;
  s.stripe.mettreSaCarte(page);
  await s.calme();
  assert.strictEqual(encaisse().length, avant);
  assert.strictEqual(s.stripe.etat.abonnements.get(f.id).default_payment_method, moyen);
});

test('Nouveau payeur, carte pas encore ajoutée : « Régler » l\'emmène ajouter sa carte dans l\'appli, qui règle le retard', async () => {
  const f = await payeurChangeEnRetard('Neuve');
  await f.changer();
  s.boite.length = 0;
  s.avancer(8);
  await s.tache('finDeGrace');
  await s.calme();
  const mail = s.boite.find((m) => m.a === f.lea.email && /pause/i.test(m.sujet));
  const r = await s.requete('regler', { query: lienDe(mail) });
  assert.match(r.redirection || '', /^https:\/\/app\.mapapote\.fr\/\?abonnement=1/);
  const { url } = await s.appeler('payerALaPlace', { fid: f.fid }, f.lea);
  s.stripe.mettreSaCarte(url.split('/').pop());
  await s.calme();
  assert.strictEqual((await abonnement(f.fid)).statut, 'actif');
  assert.strictEqual((await commande(f.id)).carteAttendue, undefined);
});
