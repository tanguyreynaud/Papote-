const test = require('node:test');
const assert = require('node:assert');
const { apresJoursOuvres, estOuvre, feries, paques } = require('./jours-ouvres');

const paris = (iso) => Date.parse(iso); // avec décalage dans le texte
const jour = (ms) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date(ms));

test('Pâques et les jours fériés qui en dépendent', () => {
  assert.deepStrictEqual(paques(2027), [2, 28]); // 28 mars 2027
  assert.deepStrictEqual(paques(2028), [3, 16]); // 16 avril 2028
  const f = feries(2027);
  for (const j of ['2027-01-01', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-08', '2027-05-17', '2027-07-14', '2027-08-15', '2027-11-01', '2027-11-11', '2027-12-25']) assert.ok(f.has(j), j);
  assert.strictEqual(f.size, 11);
});

test('jours ouvrés : week-ends et jours fériés sautés', () => {
  assert.ok(estOuvre('2026-12-24'));
  assert.ok(!estOuvre('2026-12-25'));
  assert.ok(!estOuvre('2026-12-26'));
  // Lundi 7 décembre 2026 14 h + 3 jours ouvrés = jeudi 10.
  assert.strictEqual(jour(apresJoursOuvres(paris('2026-12-07T14:00:00+01:00'), 3)), '2026-12-10');
  // Vendredi 4 décembre + 3 = mercredi 9.
  assert.strictEqual(jour(apresJoursOuvres(paris('2026-12-04T14:00:00+01:00'), 3)), '2026-12-09');
  // Mercredi 23 décembre + 3 : 24, (25 férié, 26-27 week-end), 28, 29 → mardi 29.
  assert.strictEqual(jour(apresJoursOuvres(paris('2026-12-23T14:00:00+01:00'), 3)), '2026-12-29');
  // Mercredi 30 décembre + 3 : 31, (1er janvier férié, week-end), 4, 5 → mardi 5 janvier 2027.
  assert.strictEqual(jour(apresJoursOuvres(paris('2026-12-30T23:30:00+01:00'), 3)), '2027-01-05');
  // Jeudi 25 mars 2027 + 3 : 26, (week-end et passage à l'heure d'été, lundi de Pâques 29), 30, 31.
  assert.strictEqual(jour(apresJoursOuvres(paris('2027-03-25T10:00:00+01:00'), 3)), '2027-03-31');
});
