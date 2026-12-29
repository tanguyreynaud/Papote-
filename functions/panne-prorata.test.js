const test = require('node:test');
const assert = require('node:assert');
const p = require('./panne-prorata');

const le = (d, h = '12:00') => Date.parse(`${d}T${h}:00Z`);
const mois = (debut, fin, plus = {}) => ({ debut: le(debut), fin: le(fin), statut: 'paid', paye: 2990, ...plus });
const partage = (debut, fin, ...liste) => {
  const r = p.partager({ debut: le(debut), fin: le(fin) }, liste);
  return [r.jours, r.lignes.map((l) => [l.jours, l.sur])];
};

test('jours sans tablette : le jour du signalement compte, celui du retour non, un jour au moins', () => {
  const janvier = mois('2027-01-05', '2027-02-05');
  assert.deepStrictEqual(partage('2027-01-10', '2027-01-24', janvier), [14, [[14, 31]]]);
  assert.deepStrictEqual(partage('2027-01-10', '2027-01-10', janvier), [1, [[1, 31]]]);
  // Jours de Paris : signalée à 23 h 30 à Paris le 10, l'heure d'été ne change rien au compte.
  assert.strictEqual(p.numeroJour(le('2027-01-10', '22:30')), p.numeroJour(le('2027-01-10')));
  assert.strictEqual(p.numeroJour(le('2027-03-29')) - p.numeroJour(le('2027-03-27')), 2);
});

test('panne à cheval sur deux mois : chaque jour dans son mois, jamais compté deux fois', () => {
  assert.deepStrictEqual(partage('2027-01-28', '2027-02-11', mois('2027-01-05', '2027-02-05'), mois('2027-02-05', '2027-03-05')), [14, [[8, 31], [6, 28]]]);
  // Prélèvements tous les 30 jours : les mois se chevauchent d'un jour, la panne n'en gagne pas un.
  assert.deepStrictEqual(partage('2027-02-01', '2027-02-10', mois('2027-01-05', '2027-02-05'), mois('2027-02-04', '2027-03-06')), [9, [[4, 31], [5, 30]]]);
});

test('ce qui est une panne finie, ou pas', () => {
  const r = (x, plus = {}) => p.panneEnCours({ remplacement: { raison: 'panne', le: 100, ...x }, ...plus.c }, plus.finLe);
  assert.deepStrictEqual(r({ statut: 'attente-retour' }), { debut: 100, fin: null });
  assert.deepStrictEqual(r({ statut: 'fait', le: 300, demandeLe: 100, arriveeLe: 500 }), { debut: 100, fin: 500 });
  assert.deepStrictEqual(r({ statut: 'reparation' }), { debut: 100, fin: null });
  assert.strictEqual(r({ statut: 'annule' }), null, 'elle remarche');
  assert.strictEqual(r({ statut: 'fait', raison: 'casse', arriveeLe: 500 }), null);
  assert.deepStrictEqual(r({ statut: 'fait' }, { finLe: 400 }), { debut: 100, fin: 400, arret: true }, 'arrêt avant la nouvelle tablette');
  assert.strictEqual(r({ statut: 'sans-suite' }, { finLe: 400 }), null, 'jamais rendue');
  assert.deepStrictEqual(r({ statut: 'sans-suite' }, { finLe: 400, c: { restitution: { recueLe: 600 } } }), { debut: 100, fin: 400, arret: true });
});

test('nouvelle panne : la précédente, finie, est gardée ; pas finie, elle continue ; décidée, elle est oubliée', () => {
  const c = (x, plus) => ({ remplacement: { raison: 'panne', statut: 'fait', le: 300, demandeLe: 100, ...x }, ...plus });
  assert.deepStrictEqual(p.avantDeRemplacer(c({ arriveeLe: 500 })), { champs: { pannesPassees: [{ debut: 100, fin: 500 }] }, depuis: null });
  assert.deepStrictEqual(p.avantDeRemplacer(c({})), { champs: {}, depuis: 100 });
  assert.deepStrictEqual(p.avantDeRemplacer(c({ arriveeLe: 500 }, { pannesReglees: [{ debut: 100, statut: 'non' }] })), { champs: {}, depuis: null });
  assert.deepStrictEqual(p.avantDeRemplacer({}), { champs: {}, depuis: null });
});
