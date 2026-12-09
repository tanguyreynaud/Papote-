const test = require('node:test');
const assert = require('node:assert');
const { adminsApres, refusPayeur } = require('./payeur');

test('adminsApres : le nouveau principal sort des responsables nommés, l\'ancien y entre s\'il est encore là', () => {
  assert.deepStrictEqual(adminsApres(['lea', 'marc'], 'lea', 'paul', true), ['paul', 'marc']);
  assert.deepStrictEqual(adminsApres(['lea'], 'lea', 'paul', false), [], 'ancien principal parti ou décédé retiré : pas remis');
  assert.deepStrictEqual(adminsApres(undefined, 'lea', null, false), []);
  assert.deepStrictEqual(adminsApres(['lea', 'paul', '', 3], 'lea', 'paul', true), ['paul'], 'sans doublon ni entrée abîmée');
  assert.deepStrictEqual(adminsApres(['a'], 'lea', 'lea', true), ['a'], 'déjà principal : la liste ne bouge pas');
  const dix = Array.from({ length: 10 }, (_, i) => `u${i}`);
  const r = adminsApres(dix, 'lea', 'paul', true);
  assert.strictEqual(r.length, 10, 'jamais plus de 10');
  assert.strictEqual(r[0], 'paul', 'l\'ancien principal passe devant');
});

test('refusPayeur : seul un proche actif avec une adresse peut devenir le payeur', () => {
  assert.strictEqual(refusPayeur({ role: 'famille', status: 'active', email: 'lea@exemple.fr' }), '');
  assert.strictEqual(refusPayeur({ role: 'famille', email: 'lea@exemple.fr' }), '', 'fiche d\'avant le champ status');
  assert.match(refusPayeur(null), /ne fait plus partie/);
  assert.match(refusPayeur({ role: 'tablette', email: 'x@y.fr' }), /tablette/);
  assert.match(refusPayeur({ role: 'famille', status: 'pending', email: 'x@y.fr' }), /Acceptez d'abord/);
  assert.match(refusPayeur({ role: 'famille', status: 'active' }), /adresse e-mail/);
});
