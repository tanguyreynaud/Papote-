// « Plus que 2 tablettes disponibles » (Tanguy, 29/12) avec la vraie base : le repère suit les réassorts, pas les retours.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');

brancher();

const modifier = (id, champs) => s.appeler('gestionStock', { action: 'modifier', id, champs }, a.TANGUY);
const site = async () => (await s.requete('stockDisponible')).json;
const repere = async () => (await s.lire('gestion/stock'))?.repere;
async function acheter(quantite) {
  const avant = new Set((await s.db.collection('stock').get()).docs.map((d) => d.id));
  await s.appeler('gestionStock', { action: 'ajouter', quantite, prixAchat: 12000, modele: 'Blackview Tab 60 Pro', fournisseur: 'Cdiscount' }, a.TANGUY);
  return (await s.db.collection('stock').get()).docs.map((d) => d.id).filter((id) => !avant.has(id));
}
// Vendues : elles sortent du stock.
const partir = async (ids) => { for (const id of ids) await s.db.doc(`stock/${id}`).update({ etat: 'envoyee', enVente: false }); };

test('réassort de 21 : rien jusqu\'à 3, « reste 2 », puis paiement en cours, retour et nouveau réassort', async () => {
  const ids = await acheter(21);
  for (const id of ids) await modifier(id, { enVente: true });
  assert.strictEqual(await repere(), 21, 'mises en vente une par une : le repère est le total');
  await partir(ids.slice(0, 18));
  assert.ok(!('reste' in await site()), '3 sur 21 : pas encore');
  await partir(ids.slice(18, 19));
  assert.deepStrictEqual(await site(), { disponible: true, ouvert: true, precommande: false, attenteLongue: false, reste: 2, bientot: false });

  // Un paiement s'ouvre : une de moins tout de suite.
  await a.commanderSurLeSite({ email: 'b@exemple.fr' });
  assert.strictEqual((await site()).reste, 1);
  assert.strictEqual(await repere(), 21);

  // Une tablette revient d'un client : pas un réassort, le repère reste. Pas encore en vente : la phrase se tait.
  await modifier(ids[0], { etat: 'revenue' });
  await modifier(ids[0], { etat: 'en-stock', remiseAZero: true });
  assert.ok(!('reste' in await site()), 'une autre tablette est là, pas encore en vente');
  await modifier(ids[0], { enVente: true });
  assert.strictEqual(await repere(), 21);
  assert.ok(!('reste' in await site()), '3 si le paiement échoue : pas encore');

  // Retirée puis remise en vente : pas un réassort non plus.
  await modifier(ids[20], { enVente: false });
  await modifier(ids[20], { enVente: true });
  assert.strictEqual(await repere(), 21);

  // Petit réassort de 2 : le repère repart du stock du moment (3 + 2, paiement en cours compris), plus de phrase.
  for (const id of await acheter(2)) await modifier(id, { enVente: true });
  assert.strictEqual(await repere(), 5);
  assert.ok(!('reste' in await site()));
});
