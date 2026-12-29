// Panne de tablette : jours sans tablette remboursés au prorata du mois payé, proposés dans « À faire », jamais sans le
// oui de Tanguy (29/12, panne-prorata.js).

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const abo = (id) => s.stripe.etat.abonnements.get(id);
const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const facturesMois = (id) => [...s.stripe.etat.factures.values()].filter((f) => f.subscription === id && f.billing_reason === 'subscription_cycle');
const mailsPanne = (email) => s.boite.filter((m) => m.a === email && /Panne de la tablette/.test(m.sujet));
const vue = async (id) => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === id);
const geste = (id, d) => s.appeler('gestionCommande', { commande: id, ...d }, a.TANGUY);
const stock = (d) => s.appeler('gestionStock', d, a.TANGUY);
const remplacer = (id, neuve, extra = {}) => stock({ action: 'remplacer', commande: id, element: 'tablette', nouveau: neuve && neuve.fiche, raison: 'panne', motif: 'écran noir', ...extra });
async function matin() { await s.tache('restitutions'); await s.calme(); }
async function finDuMois(id) {
  s.avancer((abo(id).current_period_end * 1000 - Date.now()) / s.JOUR + 0.01);
  s.stripe.prelevementMensuel(id);
  await s.calme();
  await matin();
}
async function abonnee(email) {
  const paul = await s.compte('Paul', email);
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { paul, id, fid, t };
}
// Panne signalée, tablette réparée et renvoyée, rallumée chez le client « jours » jours après le signalement.
async function reparee(id, t, jours) {
  await remplacer(id, null);
  s.avancer(jours - 4);
  await stock({ action: 'reparee', commande: id });
  s.avancer(2);
  await stock({ action: 'renvoyee', commande: id });
  s.avancer(2);
  await a.allumer(t);
  await s.calme();
}
const jours = (id, i = 0) => vue(id).then((c) => (c.pannesProposees || [])[i] || null);

test('panne de 12 jours réparée : proposée après le prélèvement du mois, rendue une seule fois, un e-mail, l\'avoir juste', async () => {
  const { paul, id, t } = await abonnee('douze@exemple.fr');
  s.avancer(5);
  await reparee(id, t, 12);
  assert.ok((await commande(id)).remplacement.arriveeLe, 'arrivée notée au premier allumage');
  await matin();
  assert.strictEqual(await jours(id), null, 'mois pas encore prélevé : rien à proposer');
  await finDuMois(id);
  const p = await jours(id);
  assert.strictEqual(p.jours, 12);
  const [l] = p.lignes;
  assert.strictEqual(p.montant, Math.round(2990 * 12 / l.sur));
  assert.match(p.texte, /^Panne de tablette chez .* : rembourser \d+,\d\d € pour 12 jours sans tablette \?$/);
  assert.deepStrictEqual(rendus(), [], 'rien sans le oui de Tanguy');
  await matin();
  assert.deepStrictEqual(rendus(), []);

  await assert.rejects(geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant + 100 }), /montant a changé/);
  assert.deepStrictEqual(rendus(), []);
  await Promise.all([1, 2].map(() => geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant })));
  await geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant });
  await s.calme();
  assert.deepStrictEqual(rendus(), [p.montant]);
  assert.strictEqual(mailsPanne(paul.email).length, 1);
  assert.match(mailsPanne(paul.email)[0].texte, /12 jours sans tablette/);
  const c = await commande(id);
  assert.deepStrictEqual(c.moisRembourses.map((m) => [m.montant, m.motif, m.jours]), [[p.montant, 'panne', 12]]);
  assert.strictEqual(await jours(id), null);
  await finDuMois(id);
  assert.strictEqual(await jours(id), null);
  assert.strictEqual((await commande(id)).panneSuivie, undefined, 'plus rien à suivre');
  await s.tache('gestionAutomatique');
  assert.deepStrictEqual(s.stripe.etat.avoirs.map((v) => v.amount), [p.montant]);
  assert.strictEqual(facturesMois(id).length, 3);
});

test('« Ne pas rembourser » : plus rien ; tablette qui remarche : jamais proposée', async () => {
  const { id, t } = await abonnee('non@exemple.fr');
  await reparee(id, t, 6);
  await finDuMois(id);
  const p = await jours(id);
  await geste(id, { action: 'panneNon', debut: p.debut });
  await matin();
  assert.strictEqual(await jours(id), null);
  await remplacer(id, null);
  s.avancer(3);
  await stock({ action: 'annulerPanne', commande: id });
  await finDuMois(id);
  assert.strictEqual(await jours(id), null);
  assert.deepStrictEqual(rendus(), []);
});

test('panne à cheval sur deux mois : attend le second prélèvement, une somme par facture', async () => {
  const { id, t } = await abonnee('cheval@exemple.fr');
  s.avancer(22);
  await remplacer(id, null);
  s.avancer(2);
  await stock({ action: 'reparee', commande: id });
  await finDuMois(id);
  s.avancer(1);
  await stock({ action: 'renvoyee', commande: id });
  s.avancer(5);
  await a.allumer(t);
  await matin();
  assert.strictEqual(await jours(id), null, 'le second mois n\'est pas prélevé');
  await finDuMois(id);
  const p = await jours(id);
  assert.strictEqual(p.lignes.length, 2);
  assert.strictEqual(p.lignes.reduce((n, l) => n + l.jours, 0), p.jours);
  await geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant });
  assert.strictEqual(rendus().length, 2);
  assert.strictEqual(rendus().reduce((x, y) => x + y, 0), p.montant);
});

test('banque qui coupe au milieu : le nouvel essai finit, rien rendu deux fois, même après des jours', async () => {
  const { id, t } = await abonnee('coupe@exemple.fr');
  s.avancer(22);
  await remplacer(id, null);
  await stock({ action: 'reparee', commande: id });
  await finDuMois(id);
  await stock({ action: 'renvoyee', commande: id });
  s.avancer(5);
  await a.allumer(t);
  await finDuMois(id);
  const p = await jours(id);
  const vrai = s.stripe.api.refunds.create;
  let n = 0;
  s.stripe.api.refunds.create = async (...x) => { if (++n === 2) throw new Error('coupure'); return vrai(...x); };
  await assert.rejects(geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant }), /coupure/).finally(() => { s.stripe.api.refunds.create = vrai; });
  assert.strictEqual(rendus().length, 1);
  s.stripe.etat.remboursements.forEach((r) => { delete r.cle; }); // clé oubliée par Stripe
  s.avancer(3);
  await geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant });
  assert.strictEqual(rendus().length, 2);
  assert.strictEqual(rendus().reduce((x, y) => x + y, 0), p.montant);
});

test('mois déjà rendu en entier (Papote ou Stripe) : la panne ne propose plus rien ; après un prorata, « Rembourser un mois » rend le reste', async () => {
  const { id, t } = await abonnee('deja@exemple.fr');
  await reparee(id, t, 6);
  await finDuMois(id);
  const p = await jours(id);
  await geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant });
  const r = await geste(id, { action: 'rembourserMois' });
  assert.strictEqual(r.montant, 2990 - p.montant);
  assert.strictEqual((await geste(id, { action: 'rembourserMois' })).deja, true);
  assert.strictEqual(rendus().reduce((x, y) => x + y, 0), 2990);

  await reparee(id, t, 6);
  await finDuMois(id);
  const q = await jours(id);
  await geste(id, { action: 'rembourserMois' });
  await assert.rejects(geste(id, { action: 'rembourserPanne', debut: q.debut, montant: q.montant }), /montant a changé/);
  assert.strictEqual(await jours(id), null);
  assert.strictEqual(rendus().reduce((x, y) => x + y, 0), 2 * 2990);
});

test('mois d\'hôpital pendant la panne : le mois n\'est pas prélevé, la panne n\'ajoute rien', async () => {
  const { id, t } = await abonnee('hopital@exemple.fr');
  await s.appeler('pauseHospitalisation', { commande: id, jusqua: Date.now() + 20 * s.JOUR }, a.TANGUY);
  await reparee(id, t, 10);
  await finDuMois(id);
  assert.strictEqual(facturesMois(id).at(-1).status, 'void');
  assert.strictEqual(await jours(id), null);
  assert.strictEqual((await commande(id)).pannesReglees[0].statut, 'rien');
});

test('deux pannes : la première, pas encore décidée, n\'est pas perdue', async () => {
  const { id, t } = await abonnee('deux@exemple.fr');
  await reparee(id, t, 6);
  s.avancer(3);
  await reparee(id, t, 5);
  await finDuMois(id);
  const c = await vue(id);
  assert.deepStrictEqual(c.pannesProposees.map((p) => p.jours), [6, 5]);
  for (const p of c.pannesProposees) await geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant });
  assert.strictEqual(rendus().length, 2);
});

test('réparation ratée, une autre tablette part : les jours comptent depuis le premier signalement', async () => {
  const { id } = await abonnee('ratee@exemple.fr');
  const neuve = await a.tablettePreparee();
  await a.simSurTablette(neuve);
  await remplacer(id, null);
  s.avancer(4);
  await stock({ action: 'reparee', commande: id });
  s.avancer(4);
  await remplacer(id, neuve, { ancienneRecue: true });
  await a.afficherCode(neuve);
  await s.calme();
  await a.entrerDansLaFamille(neuve);
  await stock({ action: 'renvoyee', commande: id });
  s.avancer(3);
  await a.allumer(neuve);
  await s.calme();
  await finDuMois(id);
  assert.strictEqual((await jours(id)).jours, 11);
});

test('résiliation avant l\'arrivée de la nouvelle tablette : jours comptés jusqu\'à l\'arrêt, sur le dernier mois', async () => {
  const { paul, id, fid } = await abonnee('arret@exemple.fr');
  s.avancer(20);
  await remplacer(id, null);
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  await matin();
  assert.strictEqual(await jours(id), null, 'tablette pas revenue : panne pas confirmée');
  s.avancer(4);
  await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
  await matin();
  const p = await jours(id);
  assert.ok(p.jours >= 8 && p.jours <= 11, `${p.jours} jours`);
  await geste(id, { action: 'rembourserPanne', debut: p.debut, montant: p.montant });
  assert.ok(rendus().includes(p.montant));
});
