// 3e semaine jouée (31/12) : ce que le transporteur perd ne se facture jamais au client, une tablette retrouvée garde sa
// carte SIM, et une tablette écartée pendant la préparation ne passe plus pour celle du client.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande, mailsA } = require('./commun');
brancher();

const stock = (d) => s.appeler('gestionStock', d, a.TANGUY);
const etat = (t, e, x = {}) => stock({ action: 'modifier', id: t.fiche, champs: { etat: e, ...x } });
const fiche = (t) => s.lire(`stock/${t.fiche}`);
const sim = (id) => s.lire(`sims/${id}`);
const remplacer = (id, n, x) => stock({ action: 'remplacer', commande: id, element: 'tablette', nouveau: n && n.fiche, ...x });
const ligne = async (id) => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === id);
const materiel = () => [...s.stripe.etat.paiements.values()].filter((p) => /remplac|non rendu/.test(p.description || '')).map((p) => p.amount);
async function prete() { const t = await a.tablettePreparee(); t.sim = await a.simSurTablette(t); return t; }
async function enService() {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await prete();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, carte: true });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(3);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  await a.allumer(t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { id, fid, t, paul };
}
async function arrive(n) {
  s.avancer(2);
  await a.afficherCode(n);
  await a.entrerDansLaFamille(n);
  await a.allumer(n);
  await s.calme();
}

test('casse : la remplaçante perdue par le transporteur, une autre part, gratuite, avec sa nouvelle étiquette', async () => {
  const { id, t, paul } = await enService();
  const [n, m] = [await prete(), await prete()];
  await assert.rejects(remplacer(id, m, { raison: 'transport' }), /Aucune tablette de remplacement/);
  await remplacer(id, n, { raison: 'casse' });
  await assert.rejects(remplacer(id, m, { raison: 'transport' }), /Aucune tablette de remplacement/, 'encore chez Papote');
  const e1 = await s.appeler('gestionEtiquette', { commande: id, sens: 'aller' }, a.TANGUY);
  await stock({ action: 'renvoyee', commande: id });
  await s.calme();
  assert.strictEqual((await ligne(id)).remplacement.enRoute, true);
  s.avancer(21);
  s.boite.length = 0;
  await s.appeler('gestionRecapMaintenant', {}, a.TANGUY);
  assert.match(s.boite.map((x) => x.texte).join('\n'), /Tablette renvoyée à Paul Martin depuis 20 jours, toujours pas allumée/);
  const avant = materiel();
  assert.deepStrictEqual(avant, [13000]);
  assert.deepStrictEqual(await remplacer(id, m, { raison: 'transport' }), { ok: true, montant: 0, retour: false });
  assert.strictEqual((await remplacer(id, m, { raison: 'transport' })).deja, true, 'double clic');
  await s.calme();
  assert.deepStrictEqual(materiel(), avant, 'rien de plus prélevé');
  assert.strictEqual((await fiche(n)).etat, 'perdue');
  assert.strictEqual((await fiche(n)).commande, null);
  assert.strictEqual((await sim(n.sim)).statut, 'suspendue');
  assert.strictEqual((await fiche(t)).etat, 'en-retour', 'la cassée est toujours à récupérer');
  const c = await commande(id);
  assert.strictEqual(c.remplacement.raison, 'casse');
  assert.strictEqual(c.remplacement.statut, 'preleve');
  assert.strictEqual((await ligne(id)).remplacement.aPartir, true);
  assert.ok(mailsA(paul.email).some((x) => /s'est perdu, une autre tablette part/.test(x)));
  const e2 = await s.appeler('gestionEtiquette', { commande: id, sens: 'aller' }, a.TANGUY);
  assert.notStrictEqual(e2.suivi, e1.suivi);
  await stock({ action: 'renvoyee', commande: id });
  await arrive(m);
  assert.strictEqual((await fiche(m)).etat, 'chez-client');
  await assert.rejects(remplacer(id, await prete(), { raison: 'transport' }), /Aucune tablette de remplacement/, 'arrivée');
});

test('panne réparée puis perdue en revenant : elle sort de la famille, une autre part, les jours sans tablette comptent toujours', async () => {
  const { id, fid, t } = await enService();
  await remplacer(id, null, { raison: 'panne' });
  const debut = (await commande(id)).remplacement.le;
  await stock({ action: 'reparee', commande: id });
  await stock({ action: 'renvoyee', commande: id });
  await s.calme();
  const m = await prete();
  await remplacer(id, m, { raison: 'transport' });
  await s.calme();
  assert.strictEqual((await fiche(t)).etat, 'perdue');
  assert.strictEqual((await fiche(t)).fid, null);
  assert.ok(!(await s.lire(`families/${fid}/members/${t.tabletUid}`)));
  await stock({ action: 'renvoyee', commande: id });
  await arrive(m);
  const c = await commande(id);
  const p = require('../panne-prorata').aDecider(c)[0];
  assert.strictEqual(p.debut, debut);
  assert.ok(p.fin > debut);
  assert.deepStrictEqual(materiel(), []);
});

test('fin de contrat : colis de retour perdu par le transporteur, rien n\'est prélevé au client', async () => {
  const { id, fid, t, paul } = await enService();
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  const perdu = () => s.appeler('tabletteRendue', { commande: id, manquants: ['tablette', 'chargeur', 'cable', 'sim'], perduEnRoute: true }, a.TANGUY);
  await assert.rejects(perdu(), /Aucun colis de retour/);
  await s.appeler('renvoyerTablette', { fid }, paul);
  await s.calme();
  assert.strictEqual((await perdu()).montant, 0);
  await etat(t, 'perdue');
  await s.calme();
  assert.deepStrictEqual(materiel(), []);
  const c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'rendue');
  assert.strictEqual((await ligne(id)).restitution.perduEnRoute, true);
  assert.strictEqual((await sim(t.sim)).statut, 'suspendue');
  const m = s.boite.find((x) => x.a === paul.email && /colis de retour s'est perdu/.test(x.sujet));
  assert.ok(m);
  assert.match(m.texte, /pas facturée/);
  assert.doesNotMatch(m.texte, /Il manquait/);
  // Retrouvé plus tard : la carte SIM revient avec elle, et ne repart qu'une fois réactivée.
  await etat(t, 'revenue');
  assert.strictEqual((await fiche(t)).simId, t.sim);
  assert.strictEqual((await sim(t.sim)).statut, 'suspendue');
});

test('« Déclarer perdue » suspend la carte SIM ; retrouvée, elle la retrouve ; « à sortir de » une tablette perdue ne se propose plus', async () => {
  const t = await prete();
  await etat(t, 'perdue');
  let l = await sim(t.sim);
  assert.deepStrictEqual([l.statut, l.tablette, l.perdueDans], ['suspendue', null, t.fiche]);
  await etat(t, 'revenue');
  l = await sim(t.sim);
  assert.deepStrictEqual([l.statut, l.tablette, l.perdueDans], ['suspendue', t.fiche, undefined]);
  await etat(t, 'en-stock', { remiseAZero: true });
  const { abonnement: id } = await a.commanderEtPayer({ email: 'lea@exemple.fr', carte: true });
  await stock({ action: 'modifier', id: t.fiche, champs: { commande: id } });
  await assert.rejects(s.appeler('gestionEtiquette', { commande: id, sens: 'aller' }, a.TANGUY), /suspendue : réactivez-la/);
  const x = await prete();
  await etat(x, 'a-reparer');
  assert.strictEqual((await sim(x.sim)).aSortirDe.fiche, x.fiche);
  await etat(x, 'perdue');
  l = await sim(x.sim);
  assert.deepStrictEqual([l.statut, l.aSortirDe], ['suspendue', undefined]);
});

test('écartée pendant la préparation : la commande l\'oublie, et une panne vise bien la tablette du client', async () => {
  const ecartees = [];
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const { abonnement: id } = await a.commanderEtPayer({ email: 'lea@exemple.fr', carte: true });
  for (let i = 0; i < 4; i += 1) {
    const x = await prete();
    await stock({ action: 'modifier', id: x.fiche, champs: { commande: id } });
    await etat(x, 'a-reparer');
    ecartees.push(x);
  }
  for (const x of ecartees) assert.strictEqual((await fiche(x)).commande, null);
  const bonne = await prete();
  await a.preparerEtEnvoyer(id, bonne);
  await remplacer(id, null, { raison: 'panne' });
  assert.strictEqual((await fiche(bonne)).etat, 'en-retour');
  for (const x of ecartees) assert.strictEqual((await fiche(x)).etat, 'a-reparer');
});

test('fin de contrat avant le départ de la remplaçante : pas de 200 € pour une tablette restée chez Papote', async () => {
  const { id, fid, paul } = await enService();
  const n = await prete();
  await remplacer(id, n, { raison: 'casse' });
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  s.avancer(40);
  s.boite.length = 0;
  await s.tache('restitutions');
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(materiel(), [13000], 'la casse seulement');
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
  assert.strictEqual(s.boite.filter((m) => /Rien prélevé, la tablette de remplacement est chez vous/.test(m.sujet)).length, 1);
  await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
  await etat(n, 'revenue');
  assert.strictEqual((await fiche(n)).simId, n.sim);
});

test('en panne dès l\'arrivée : la remplaçante allumée chez Papote n\'est pas « arrivée », puis elle l\'est chez le client', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const lea = await s.compte('Lea', 'lea@exemple.fr');
  const t = await prete();
  const { abonnement: id } = await a.commanderEtPayer({ email: lea.email, carte: true });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(4);
  await remplacer(id, null, { raison: 'panne' });
  const n = await prete();
  await remplacer(id, n, { raison: 'panne', ancienneRecue: true });
  await a.afficherCode(n);
  const fid = await a.installer(lea, n);
  await s.calme();
  let c = await commande(id);
  assert.ok(!c.tabletteRelieeLe, 'allumée chez Papote : pas encore chez le client');
  assert.ok((await s.lire(`families/${fid}`)).chezPapote[n.code]);
  await stock({ action: 'renvoyee', commande: id });
  s.avancer(2);
  await a.allumer(n);
  c = await commande(id);
  assert.ok(c.tabletteRelieeLe && c.remplacement.arriveeLe, 'arrivée : la panne est finie');
  assert.strictEqual((await fiche(n)).etat, 'chez-client');
  assert.strictEqual((await ligne(id)).remplacement.enRoute, false);
});
