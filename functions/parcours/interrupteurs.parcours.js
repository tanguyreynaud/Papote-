// Tâches que Tanguy coupe et rallume depuis l'admin (interrupteurs.js, gestionTache) : rien ne part tant que c'est coupé,
// tout ce qui manque est fait une seule fois après, et le reste de la tâche continue.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);
const abo = (id) => s.stripe.etat.abonnements.get(id);
const preleveMateriel = () => [...s.stripe.etat.paiements.values()].filter((p) => /non rendu/.test(p.description || ''));

// Famille abonnée depuis plus d'un mois (premier mois prélevé), adresse de Papote renseignée : { id, fid, t }.
async function familleAbonnee(acheteur) {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: acheteur.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(acheteur, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  return { id, fid, t };
}

// Arrêt demandé, date d'arrêt passée : la tablette est attendue en retour. { id, fid, t, le }.
async function finDeContrat(paul) {
  const { id, fid, t } = await familleAbonnee(paul);
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
  return { id, fid, t, le };
}

const tacheAdmin = (action, id, qui = a.TANGUY) => s.appeler('gestionTache', { action, id }, qui);
const etat = () => s.lire('gestion/taches');

test('« Prélever le matériel » coupé : le rappel part, l\'argent non ; rallumé : montré d\'abord, prélevé une seule fois', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await finDeContrat(paul);
  s.boite.length = 0;
  await tacheAdmin('couper', 'materiel');
  await tacheAdmin('couper', 'materiel'); // double toucher
  s.avancer(24);
  await s.tache('restitutions');
  assert.deepStrictEqual(mailsA(paul.email), ['Pensez à nous rendre la tablette Papote']);
  s.avancer(12);
  await s.tache('restitutions');
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(preleveMateriel(), []);
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
  assert.strictEqual((await commande(id)).restitution.prelevementTenteLe, undefined);

  const { lignes } = await tacheAdmin('apercu', 'materiel');
  assert.deepStrictEqual(lignes.map((l) => l.montant), [20000]);
  await tacheAdmin('rallumer', 'materiel');
  await tacheAdmin('rallumer', 'materiel');
  assert.deepStrictEqual(preleveMateriel(), [], 'rallumer ne prélève pas tout de suite');
  await s.tache('restitutions');
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(preleveMateriel().map((p) => p.amount), [20000]);
  const e = await etat();
  assert.deepStrictEqual(e.coupees, {});
  assert.strictEqual(e.resultats.materiel.dernier.n, 1);
});

test('« Factures et avoirs » coupé 60 jours : l\'avoir du premier jour est quand même fait, une seule fois ; les autres tâches gardent leur état', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await a.commanderEtPayer({ email: paul.email });
  await s.calme();
  await tacheAdmin('couper', 'anniversaires');
  await tacheAdmin('couper', 'factures');
  const pi = [...s.stripe.etat.paiements.values()][0];
  await s.stripe.api.refunds.create({ payment_intent: pi.id, amount: 1000 });
  s.avancer(60);
  await s.tache('gestionAutomatique');
  assert.strictEqual(s.stripe.etat.avoirs.length, 0);
  await tacheAdmin('rallumer', 'factures');
  assert.ok((await etat()).reprises.factures);
  await s.tache('gestionAutomatique');
  await s.tache('gestionAutomatique');
  assert.deepStrictEqual(s.stripe.etat.avoirs.map((x) => x.amount), [1000]);
  const e = await etat();
  assert.deepStrictEqual(e.reprises, {}, 'rattrapage fini');
  assert.deepStrictEqual(Object.keys(e.coupees), ['anniversaires']);
  assert.strictEqual(e.resultats.factures.dernier.n, 1);
});

test('dépenses du mois coupées 2 mois puis « Lancer » : chaque mois ajouté une fois, à sa date', async () => {
  await s.db.collection('depenses').add({ recurrence: 'mensuelle', libelle: 'Postmark', montant: 1390, categorie: 'logiciel', jourRecurrence: 1, prochaine: s.Timestamp.fromMillis(Date.now()) });
  await tacheAdmin('couper', 'depenses');
  s.avancer(40);
  await s.tache('gestionAutomatique');
  await assert.rejects(tacheAdmin('lancer', 'depenses'), /coupée/);
  const copies = async () => (await s.db.collection('depenses').where('creePar', '==', 'automatique').get()).size;
  assert.strictEqual(await copies(), 0);
  await tacheAdmin('rallumer', 'depenses');
  const { n } = await tacheAdmin('lancer', 'depenses');
  assert.ok(n >= 2, String(n));
  await tacheAdmin('lancer', 'depenses');
  assert.strictEqual(await copies(), n);
});

test('impayés coupés : la tablette reste allumée ; rallumés : montrée puis mise en pause', async () => {
  await s.db.doc('families/f1').set({ name: 'Mamie', abonnement: { statut: 'impaye', graceJusqua: s.Timestamp.fromMillis(Date.now() - 1000) }, rev: 1 });
  await tacheAdmin('couper', 'impayes');
  await s.tache('finDeGrace');
  assert.strictEqual((await s.lire('families/f1')).abonnement.statut, 'impaye');
  assert.deepStrictEqual((await tacheAdmin('apercu', 'impayes')).lignes, [{ nom: 'Mamie', quoi: 'en pause' }]);
  await tacheAdmin('rallumer', 'impayes');
  await s.tache('finDeGrace');
  assert.strictEqual((await s.lire('families/f1')).abonnement.statut, 'suspendu');
});

test('messages coupés : rien ne part ; droits : jamais un proche, jamais une tâche de sécurité', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await assert.rejects(tacheAdmin('couper', 'factures', paul), /administrateur/);
  await assert.rejects(tacheAdmin('couper', 'tablettes'), /inconnue/);
  await assert.rejects(tacheAdmin('lancer', 'materiel'), /inconnue/);
  for (const id of ['recap', 'photos', 'anniversaires', 'demarrage', 'paniers', 'sepa', 'forfait']) await tacheAdmin('couper', id);
  s.boite.length = 0;
  for (const t of ['gestionRecap', 'relancesPhotos', 'anniversaires', 'rappelsJumelage', 'relancesPaniers', 'relancesSepa', 'alerteForfait']) await s.tache(t);
  assert.deepStrictEqual(s.boite, []);
  const d = await s.appeler('gestionDonnees', {}, a.TANGUY);
  assert.strictEqual(d.taches.taches.length, 14);
  assert.strictEqual(d.taches.taches.filter((t) => t.coupee).length, 7);
  assert.strictEqual(d.taches.securite.length, 6);
});
