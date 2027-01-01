// Une semaine de travail de Tanguy avec 20 clients (31/12) : ce que « À faire » et la nuit doivent dire d'une tablette
// de remplacement encore chez Papote, et des commandes qui dépassent le délai promis.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
brancher();
// Dates du serveur à l'heure simulée (sinon tout serait créé « maintenant » et aucun délai ne passerait).
s.FieldValue.serverTimestamp = () => s.Timestamp.fromMillis(Date.now());

const fiche = (t) => s.lire(`stock/${t.fiche}`);
const nuit = () => s.appeler('gestionAutomatiser', {}, a.TANGUY);
const ligne = async (id) => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === id);
async function recap() {
  s.boite.length = 0;
  await s.appeler('gestionRecapMaintenant', {}, a.TANGUY);
  return s.boite.map((m) => m.texte).join('\n');
}
async function enService() {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, carte: true });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(3);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  await a.allumer(t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  const n = await a.tablettePreparee();
  await a.simSurTablette(n);
  return { id, fid, t, n };
}
async function attendLeColis(id, n) {
  await nuit();
  await s.calme();
  assert.strictEqual((await fiche(n)).etat, 'envoyee', 'pas notée « Chez le client » par la nuit');
  assert.strictEqual((await ligne(id)).remplacement.aPartir, true);
  assert.match(await recap(), new RegExp(`Tablette ${n.ref} à renvoyer à Paul Martin`));
  await s.appeler('gestionStock', { action: 'renvoyee', commande: id }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await ligne(id)).remplacement.aPartir, false);
  assert.doesNotMatch(await recap(), /à renvoyer à/);
  // Allumée chez le client : là, elle est chez lui.
  s.avancer(2);
  await a.afficherCode(n);
  await s.calme();
  await a.entrerDansLaFamille(n);
  await a.allumer(n);
  await s.calme();
  assert.strictEqual((await fiche(n)).etat, 'chez-client');
  assert.ok((await commande(id)).remplacement.arriveeLe);
}

test('panne : la nouvelle tablette reste « à renvoyer » jusqu\'à « Colis déposé », même après la nuit', async () => {
  const { id, n } = await enService();
  const panne = (x) => s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'panne', ...x }, a.TANGUY);
  await panne({ motif: 'écran noir' });
  assert.strictEqual((await ligne(id)).remplacement.aPartir, false, 'panne déclarée : on attend l\'ancienne');
  s.avancer(3);
  await panne({ ancienneRecue: true });
  await s.calme();
  await attendLeColis(id, n);
});

test('casse payante : la remplaçante est « à renvoyer » elle aussi, et « Colis déposé » marche', async () => {
  const { id, n } = await enService();
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'casse', motif: 'tombée' }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(id)).remplacement.statut, 'preleve');
  await attendLeColis(id, n);
});

test('casse : jamais d\'envoi sans carte SIM dans la nouvelle tablette ; neuve ou déjà utilisée, les deux passent', async () => {
  const { id, t } = await enService();
  const vide = await a.tablettePreparee();
  const casser = (nouveau) => s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau, raison: 'casse', motif: 'tombée' }, a.TANGUY);
  const carteCassee = (await fiche(t)).simId;
  await assert.rejects(casser(vide.fiche), /Reliez d'abord une carte SIM.*celle de la tablette cassée est encore dedans/);
  assert.strictEqual((await commande(id)).remplacement, undefined, 'rien de prélevé ni de noté');
  assert.strictEqual((await fiche(t)).commande, id);
  // Carte déjà utilisée, sortie d'une autre tablette du stock.
  const autre = await a.tablettePreparee();
  await a.simSurTablette(autre);
  const usagee = (await fiche(autre)).simId;
  await s.appeler('gestionSim', { action: 'modifier', id: usagee, champs: { tablette: vide.fiche } }, a.TANGUY);
  await casser(vide.fiche);
  assert.strictEqual((await fiche(vide)).simId, usagee);
  assert.strictEqual((await fiche(t)).simId, carteCassee, 'la carte de la tablette cassée revient avec elle');
  assert.strictEqual((await s.lire(`sims/${carteCassee}`)).tablette, t.fiche);
  // La tablette cassée arrive, trop abîmée : sa carte, toujours payée, est la première à resservir.
  const etat = (e) => s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: e } }, a.TANGUY);
  await etat('revenue');
  assert.strictEqual((await s.lire(`sims/${carteCassee}`)).tablette, t.fiche, 'pas encore triée : rien ne bouge');
  await etat('a-reparer');
  const libre = await s.lire(`sims/${carteCassee}`);
  assert.deepStrictEqual([libre.statut, libre.tablette, libre.aSortirDe.ref], ['active', null, t.ref]);
  assert.strictEqual((await fiche(t)).simId, null);
  assert.doesNotMatch(await recap(), /réutiliser/, 'aucun envoi : pas de ligne pour rien');
  await a.commanderEtPayer({ email: 'lea@exemple.fr', nom: 'Léa Petit', carte: true });
  const avecEnvoi = await recap();
  assert.match(avecEnvoi, new RegExp(`Carte SIM déjà payée à réutiliser d'abord : .*à sortir de ${t.ref}`));
  assert.doesNotMatch(avecEnvoi, /cartes? SIM manquante/);
  const suivante = await a.tablettePreparee();
  await s.appeler('gestionSim', { action: 'modifier', id: carteCassee, champs: { tablette: suivante.fiche } }, a.TANGUY);
  assert.strictEqual((await s.lire(`sims/${carteCassee}`)).aSortirDe, undefined);
  assert.strictEqual((await fiche(suivante)).simId, carteCassee);
});

test('« À réparer » puis réparée : la tablette retrouve sa carte SIM restée dedans ; reprise ailleurs entre-temps, elle n\'en a plus', async () => {
  await s.db.doc('gestion/reglages').set({ seuilTablettes: 0, seuilSim: 0 }, { merge: true });
  const t = await a.tablettePreparee();
  await a.simSurTablette(t);
  const carte = (await fiche(t)).simId;
  const etat = (e, plus = {}) => s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: e, ...plus } }, a.TANGUY);
  await etat('a-reparer');
  assert.strictEqual((await fiche(t)).simId, null);
  assert.doesNotMatch(await recap(), /SIM/, 'rien à faire : la carte attend, elle n\'est pas « reliée à aucune tablette »');
  await etat('en-stock', { remiseAZero: true });
  assert.strictEqual((await fiche(t)).simId, carte);
  const l = await s.lire(`sims/${carte}`);
  assert.deepStrictEqual([l.tablette, l.statut, l.aSortirDe], [t.fiche, 'active', undefined]);
  // Prise pour une autre tablette pendant la réparation : elle y reste.
  await etat('a-reparer');
  const autre = await a.tablettePreparee();
  await s.appeler('gestionSim', { action: 'modifier', id: carte, champs: { tablette: autre.fiche } }, a.TANGUY);
  await etat('en-stock', { remiseAZero: true });
  assert.strictEqual((await fiche(t)).simId, null);
  assert.strictEqual((await fiche(autre)).simId, carte);
});

test('commandes hors délai : nommées, la plus ancienne d\'abord ; une fois parties, plus rien ; cartes SIM manquantes comptées', async () => {
  await s.db.doc('gestion/reglages').set({ seuilTablettes: 3, seuilSim: 3 }, { merge: true });
  const ids = [];
  for (const nom of ['Anne Robin', 'Karim Benali']) {
    ids.push((await a.commanderEtPayer({ email: `${nom.split(' ')[0].toLowerCase()}@exemple.fr`, nom, carte: true })).abonnement);
    s.avancer(1);
  }
  const avant = await recap();
  assert.doesNotMatch(avant, /Délai promis/);
  assert.match(avant, /2 cartes SIM manquantes en stock pour les envoyer/);
  s.avancer(5.5);
  assert.match(await recap(), /Délai promis dépassé \(3 à 5 jours ouvrés\), à envoyer d'abord : Anne Robin\n/);
  assert.deepStrictEqual([(await ligne(ids[0])).enRetard, (await ligne(ids[1])).enRetard], [true, false]);
  s.avancer(1);
  assert.match(await recap(), /à envoyer d'abord : Anne Robin, Karim Benali/);
  for (const id of ids) await a.preparerEtEnvoyer(id, await a.tablettePreparee());
  assert.doesNotMatch(await recap(), /Délai promis|manquante/);
});
