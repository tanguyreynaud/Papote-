const test = require('node:test');
const assert = require('node:assert');
const { file, groupe, prochain, heurePermise, DELAI_MS } = require('./liste-attente');

const H = 3600e3;
const T = Date.parse('2027-04-15T10:00:00+02:00');
const inscrit = (id, o = {}) => ({ id, email: `${id}@x.fr`, listeAttente: true, listeAttenteLe: T - 100 * H + id.charCodeAt(0) * 1000, ...o });
const noms = (l) => l.map((x) => x.id).join('');

test('dans l\'ordre d\'inscription, 2 par tablette ; rien sans tablette', () => {
  const l = file(['c', 'a', 'e', 'b', 'd'].map((x) => inscrit(x)), []);
  assert.strictEqual(noms(l), 'abcde');
  assert.strictEqual(noms(groupe(l, 0, T)), '');
  assert.strictEqual(noms(groupe(l, -1, T)), '');
  assert.strictEqual(noms(groupe(l, 1, T)), 'ab');
  assert.strictEqual(noms(groupe(l, 2, T)), 'abcd');
});

test('le groupe suivant : 2 jours après, ou dès qu\'une tablette s\'ajoute', () => {
  const l = file([inscrit('a', { lancementEnvoyeLe: T }), inscrit('b', { lancementEnvoyeLe: T + H }), inscrit('c'), inscrit('d'), inscrit('e')], []);
  assert.strictEqual(noms(groupe(l, 1, T + 47 * H)), '');
  assert.strictEqual(prochain(l, 1, T + 47 * H), T + DELAI_MS);
  assert.strictEqual(noms(groupe(l, 1, T + 48 * H)), 'c');
  assert.strictEqual(noms(groupe(l, 1, T + 49 * H)), 'cd');
  assert.strictEqual(noms(groupe(l, 2, T + 2 * H)), 'cd');
  assert.strictEqual(prochain(l, 0, T), null);
});

test('tablettes vendues à d\'autres : le suivant attend que assez de places se libèrent', () => {
  const l = file(['a', 'b', 'c', 'd'].map((x, i) => inscrit(x, { lancementEnvoyeLe: T + i * H })).concat(inscrit('e')), []);
  const quand = prochain(l, 1, T + 5 * H);
  assert.strictEqual(noms(groupe(l, 1, quand - 1)), '');
  assert.strictEqual(noms(groupe(l, 1, quand)), 'e');
});

test('a commandé, désinscrit, adresse refusée : jamais prévenus ; une commande d\'avant ou annulée ne compte pas', () => {
  const l = file([inscrit('a'), inscrit('b', { desinscritLe: 1 }), inscrit('c', { lancementEchecs: 3 }), inscrit('d'), inscrit('e')], [
    { email: 'A@x.fr ', creeLe: T }, { email: 'd@x.fr', creeLe: T, expedition: 'annulee' }, { email: 'e@x.fr', creeLe: T - 900 * H }]);
  assert.deepStrictEqual(l.map((x) => x.etat), ['commande', 'echec', 'attend', 'attend']);
  assert.strictEqual(noms(groupe(l, 5, T)), 'de');
});

test('de 9 h à 20 h, à Paris', () => {
  assert.deepStrictEqual(['08:59', '09:00', '19:59', '20:00'].map((h) => heurePermise(Date.parse(`2027-04-15T${h}:00+02:00`))), [false, true, true, false]);
});
