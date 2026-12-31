// Ce qui doit vraiment disparaître : l'historique de l'admin d'une famille supprimée, les compteurs du chat par personne.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');

brancher();

const lignes = async (fid) => (await s.db.collection(`historiqueAdmin/famille_${fid}/lignes`).get()).docs.map((d) => d.data());
const creer = (fid) => s.db.doc(`families/${fid}`).set({
  name: 'Mamie Rose', createdBy: 'x', admins: [], proprietaireEmail: 'fille.rose@exemple.fr', abonnement: { statut: 'aucun' },
});
const avant = (fid) => s.db.collection(`historiqueAdmin/famille_${fid}/lignes`)
  .add({ le: 1, qui: 'admin', fonction: 'admin', action: 'retire', champs: [{ champ: 'proche', avant: 'Cousin Jules', apres: null }] });

test('famille supprimée dans l\'admin : son historique part, la trace dit seulement qui et quand', async () => {
  await creer('famRose');
  await avant('famRose');
  await s.appeler('gestionSupprimerFamille', { fid: 'famRose', nom: 'Mamie Rose' }, a.TANGUY);
  assert.ok(!(await s.db.doc('families/famRose').get()).exists);
  const reste = await lignes('famRose');
  assert.ok(!/fille\.rose|Mamie Rose|Jules/.test(JSON.stringify(reste)), JSON.stringify(reste));
  assert.strictEqual(reste.length, 1);
  assert.strictEqual(reste[0].supprimee, true);
  assert.strictEqual((await s.db.collection('suppressions').where('fid', '==', 'famRose').get()).size, 1);
});

test('purge du mois : historique d\'une famille disparue et vieux compteurs du chat effacés, le reste gardé', async () => {
  await creer('famLa');
  await avant('famLa');
  await s.db.doc('historiqueAdmin/famille_famPartie').set({ dernierLe: 1 });
  await avant('famPartie');
  await s.db.doc('historiqueAdmin/commande_sub_1').set({ dernierLe: 1 });
  const jour = (n) => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10);
  for (const j of [jour(0), jour(20)]) {
    await s.db.doc(`supportQuota/${j}`).set({ n: 3, ia: { lu: 5 } });
    await s.db.doc(`supportQuota/${j}/visiteurs/abc`).set({ n: 3 });
    await s.db.doc(`supportQuota/${j}/declarations/def`).set({ n: 1 });
  }
  const bilan = await require('../purge')._test.purger(s.db, Date.now());
  assert.strictEqual(bilan.historiquesFamilles, 1);
  assert.strictEqual(bilan.compteursChat, 2);
  assert.strictEqual((await lignes('famPartie')).length, 0);
  assert.ok(!(await s.db.doc('historiqueAdmin/famille_famPartie').get()).exists);
  assert.strictEqual((await lignes('famLa')).length, 1);
  assert.ok((await s.db.doc('historiqueAdmin/commande_sub_1').get()).exists);
  assert.ok(!(await s.db.doc(`supportQuota/${jour(20)}/visiteurs/abc`).get()).exists);
  assert.strictEqual((await s.db.doc(`supportQuota/${jour(20)}`).get()).get('n'), 3, 'le total du jour reste');
  assert.ok((await s.db.doc(`supportQuota/${jour(0)}/visiteurs/abc`).get()).exists);
});
