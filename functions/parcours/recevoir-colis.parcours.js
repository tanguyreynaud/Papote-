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
