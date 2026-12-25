const test = require('node:test');
const assert = require('node:assert');
const { deLaFamille, apresChangement, ouverte, ligne, relanceDue } = require('./carte-attendue');

const JOUR = 86400e3;
const paul = { uid: 'paul', nom: 'Paul Martin', prenom: 'Paul', email: 'paul@exemple.fr' };
const lea = { uid: 'lea', nom: 'Léa Durand', prenom: 'Léa', email: 'lea@exemple.fr' };
const marc = { uid: 'marc', nom: 'Marc', prenom: 'Marc', email: 'marc@exemple.fr' };

test('apresChangement : la carte reste celle du premier payeur, même après deux changements', () => {
  const n = apresChangement({ avant: null, ancien: paul, nouveau: lea, maintenant: 1 });
  assert.deepStrictEqual(n, { ...lea, ancien: paul, le: 1, relances: 0, preleves: [] });
  assert.strictEqual(apresChangement({ avant: n, ancien: lea, nouveau: lea, maintenant: 2 }), n, 'double appui : rien ne bouge');
  const n2 = apresChangement({ avant: { ...n, preleves: [{ montant: 2990 }] }, ancien: lea, nouveau: marc, maintenant: 3 });
  assert.deepStrictEqual([n2.uid, n2.ancien.uid, n2.preleves.length], ['marc', 'paul', 1]);
  assert.strictEqual(apresChangement({ avant: n2, ancien: marc, nouveau: paul, maintenant: 4 }), null, 'de retour à Paul : c\'est sa carte');
  assert.strictEqual(apresChangement({ avant: null, ancien: paul, nouveau: { ...lea, email: 'PAUL@exemple.fr' }, maintenant: 5 }), null, 'même adresse : même personne');
});

test('deLaFamille : seulement pour l\'abonnement en cours', () => {
  const fam = { abonnement: { stripeSubscriptionId: 'sub_1', statut: 'actif' }, carteAttendue: { commande: 'sub_1', uid: 'lea' } };
  assert.ok(deLaFamille(fam));
  assert.strictEqual(deLaFamille({ ...fam, abonnement: { stripeSubscriptionId: 'sub_2', statut: 'actif' } }), null);
  assert.strictEqual(deLaFamille({ ...fam, abonnement: { stripeSubscriptionId: 'sub_1', statut: 'resilie' } }), null);
  assert.strictEqual(deLaFamille({}), null);
});

test('ligne « À faire » : dite tant que quelque chose peut être prélevé, avec la somme une fois prélevée', () => {
  const c = { carteAttendue: { ...lea, ancien: paul, preleves: [] } };
  assert.strictEqual(ligne(c, 'actif'), 'Carte de Léa Durand pas encore ajoutée : celle de Paul Martin est encore prélevée');
  assert.strictEqual(ligne({ carteAttendue: { ...c.carteAttendue, preleves: [{ montant: 2990 }] } }, 'impaye'), 'Carte de Léa Durand pas encore ajoutée : 29,90 € prélevés chez Paul Martin');
  assert.strictEqual(ligne(c, 'resilie'), null);
  assert.strictEqual(ouverte({ ...c, restitution: { statut: 'attendue' } }, 'resilie'), true, 'le matériel peut encore être prélevé');
  assert.strictEqual(ouverte({ ...c, statutStripe: 'canceled' }, 'actif'), false, 'ancien abonnement d\'une famille qui a repris');
  assert.strictEqual(ligne({}, 'actif'), null);
});

test('relanceDue : J+3, J+10, puis plus rien', () => {
  const n = { le: 0, relances: 0 };
  assert.deepStrictEqual([2, 3].map((j) => relanceDue(n, j * JOUR)), [false, true]);
  assert.deepStrictEqual([9, 10].map((j) => relanceDue({ ...n, relances: 1 }, j * JOUR)), [false, true]);
  assert.strictEqual(relanceDue({ ...n, relances: 2 }, 99 * JOUR), false);
});

test('compteDe : la carte de l\'ancien payeur, puis une somme rendue à celui qui l\'avait payée', () => {
  const { compteDe } = require('./carte-attendue');
  const payeurs = [{ avant: { email: 'paul@x.fr' }, apres: { email: 'lea@x.fr' } }];
  assert.deepStrictEqual(compteDe({}), { change: false, chez: null });
  assert.deepStrictEqual(compteDe({ payeurs: [{ avant: { email: 'Lea@x.fr' }, apres: { email: 'lea@x.fr' } }] }), { change: false, chez: null }, 'même adresse');
  assert.deepStrictEqual(compteDe({ payeurs }), { change: true, chez: null }, 'carte ajoutée');
  assert.deepStrictEqual(compteDe({ payeurs, carteAttendue: { ancien: { prenom: 'Paul' } } }), { change: true, chez: 'Paul' });
});
