// « J'ai reçu un colis » (Papote Admin, 23/12) : numéros donnés à la réception, gardés à l'installation.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const { brancher } = require('./commun');

brancher();
const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };
const colis = (d) => s.appeler('gestionParcours', { type: 'colis', ...d }, TANGUY);
const stock = async () => (await s.db.collection('stock').get()).docs;

test('Colis : deux commandes dans un carton, rejeu sans doublon, boîtes sans facture', async () => {
  await assert.rejects(s.appeler('gestionParcours', { type: 'colis', ids: ['x'] }, null), /administrateur/);
  const achat = { action: 'ajouter', prixAchat: 12000, modele: 'Blackview Tab 60 Pro', fournisseur: 'Cdiscount', aRecevoir: true };
  await s.appeler('gestionStock', { ...achat, quantite: 1, numeroFacture: 'A1' }, TANGUY);
  await s.appeler('gestionStock', { ...achat, quantite: 2, numeroFacture: 'B2' }, TANGUY);
  const ids = (await stock()).map((x) => x.id);
  const r = await colis({ ids });
  assert.deepStrictEqual(r.boites.map((b) => b.ref), ['T-001', 'T-002', 'T-003']);
  for (const x of await stock()) {
    assert.strictEqual(x.get('etat'), 'en-stock');
    assert.strictEqual(x.get('historique').length, 2);
  }
  // Réponse perdue, on retouche le bouton : mêmes numéros.
  assert.deepStrictEqual((await colis({ ids })).boites, r.boites);

  const sans = { ids: [], sansFacture: 2, cle: 'abcd-1234-essai' };
  assert.deepStrictEqual((await colis(sans)).boites.map((b) => b.ref), ['T-004', 'T-005']);
  assert.deepStrictEqual((await colis(sans)).boites.map((b) => b.ref), ['T-004', 'T-005']);
  assert.strictEqual((await stock()).length, 5);
  // La facture arrive : elle complète les deux boîtes, sans en créer.
  const f = await s.appeler('gestionStock', { ...achat, quantite: 2, numeroFacture: 'C3' }, TANGUY);
  assert.strictEqual(f.completees, 2);
  assert.strictEqual((await stock()).length, 5);

  await assert.rejects(colis({ ids: [], sansFacture: 0 }), /boîtes/);
  await assert.rejects(colis({ ids: [], sansFacture: 1 }), /recommencez/);
  // Tout ou rien : une fiche disparue, aucun numéro consommé.
  const seule = await s.db.collection('stock').add({ etat: 'commandee', ref: null, commande: null });
  await assert.rejects(colis({ ids: [seule.id, 'disparue'] }), /plus dans le stock/);
  assert.strictEqual((await seule.get()).get('etat'), 'commandee');
  await seule.update({ commande: 'CMD-1' });
  await assert.rejects(colis({ ids: [seule.id] }), /plus à recevoir/);
  assert.strictEqual((await s.lire('gestion/compteurs')).tablettes, 5);
});

test('Colis : câbles et cartes SIM « commandés » avec la facture, en stock seulement à la réception', async () => {
  const accessoire = async (nom) => (await s.db.collection('accessoires').where('nom', '==', nom).get()).docs[0];
  const avant = await s.appeler('gestionAccessoire', { action: 'ajouter', champs: { nom: 'Câble USB-C', quantite: 2 } }, TANGUY);
  const facture = (numero, quantite) => s.appeler('gestionDepense', { action: 'ajouter', memeSiDoublon: true, date: Date.now(), categorie: 'materiel', fournisseur: 'Amazon', numero,
    libelle: 'Câbles', montant: 1990, materiel: { accessoires: [{ nom: 'Câble USB-C', quantite, prixUnitaire: 199 }], cartesSim: numero === 'M1' ? { quantite: 2, operateur: 'Sosh', iccids: [], numeros: [] } : null } }, TANGUY);
  const f = await facture('M1', 10);
  let cable = await accessoire('Câble USB-C');
  assert.strictEqual(cable.id, avant.id);
  assert.strictEqual(cable.get('quantite'), 2, 'pas encore en stock');
  assert.deepStrictEqual(cable.get('attendus').map((a) => [a.quantite, a.depense]), [[10, f.id]]);
  const cartes = async () => (await s.db.collection('sims').where('depense', '==', f.id).get()).docs;
  assert.deepStrictEqual((await cartes()).map((x) => x.get('statut')), ['commandee', 'commandee']);

  // Six câbles et une carte dans le premier carton ; le même envoi rejoué ne compte pas deux fois.
  const [une, deux] = (await cartes()).map((x) => x.id);
  const attendu = cable.get('attendus')[0].cle;
  const premier = { sims: [une], accessoires: [{ id: cable.id, cle: attendu, quantite: 6 }], cle: 'colis-mixte-1' };
  assert.deepStrictEqual((await colis(premier)).boites, []);
  await colis(premier);
  cable = await accessoire('Câble USB-C');
  assert.deepStrictEqual([cable.get('quantite'), cable.get('attendus')[0].quantite], [8, 4]);
  assert.strictEqual((await s.lire(`sims/${une}`)).statut, 'stock');
  assert.strictEqual((await s.lire(`sims/${deux}`)).statut, 'commandee');
  await colis({ sims: [deux], accessoires: [{ id: cable.id, cle: attendu, quantite: 4 }], cle: 'colis-mixte-2' });
  cable = await accessoire('Câble USB-C');
  assert.deepStrictEqual([cable.get('quantite'), cable.get('attendus')], [12, []]);
  await assert.rejects(colis({ accessoires: [{ id: cable.id, cle: attendu, quantite: 4 }], cle: 'colis-mixte-3' }), /déjà reçu/);

  // Commande annulée : plus attendue, le stock ne bouge pas.
  await facture('M2', 5);
  cable = await accessoire('Câble USB-C');
  await s.appeler('gestionAccessoire', { action: 'oublier', id: cable.id, cle: cable.get('attendus')[0].cle }, TANGUY);
  cable = await accessoire('Câble USB-C');
  assert.deepStrictEqual([cable.get('quantite'), cable.get('attendus')], [12, []]);
});
