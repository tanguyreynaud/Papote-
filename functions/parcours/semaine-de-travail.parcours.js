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
