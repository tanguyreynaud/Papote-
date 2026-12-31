// Messages tout prêts selon le moment de la journée (web/js/messages-rapides.js), à l'heure de Paris.
import test from 'node:test';
import assert from 'node:assert';
import { messagesRapides } from '../web/js/messages-rapides.js';

const hiver = (hm) => Date.parse(`2026-12-29T${hm}:00+01:00`);
const premier = (hm, veille) => messagesRapides({ veille }, hiver(hm))[0];

test('Chaque moment a sa première phrase, aux heures exactes', () => {
  for (const [hm, phrase] of [['05:00', 'Bonne journée'], ['10:59', 'Bonne journée'], ['11:00', 'Bon appétit'],
    ['13:59', 'Bon appétit'], ['14:00', 'Bon après-midi'], ['17:59', 'Bon après-midi'], ['18:00', 'Bonne soirée'],
    ['22:59', 'Bonne soirée'], ['23:00', 'Bonne journée'], ['00:00', 'Bonne journée'], ['04:59', 'Bonne journée']]) {
    assert.strictEqual(premier(hm), phrase, hm);
  }
});

test('« Bonne nuit » seulement le soir, tant que la tablette est allumée ; jamais « demain » la nuit', () => {
  for (let m = 0; m < 1440; m += 10) {
    const hm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const p = messagesRapides(undefined, hiver(hm));
    const soir = m >= 18 * 60 && m < 23 * 60;
    assert.strictEqual(p.includes('Bonne nuit'), soir, hm);
    assert.strictEqual(p.includes("Je t'appelle demain"), soir, hm);
    assert.strictEqual(new Set(p).size, 4, hm);
    assert.ok(p.includes('Je pense à toi'), hm);
  }
});

test('Le réglage Nuit de la famille est suivi', () => {
  const veille = { active: true, de: 20, deMin: 30, a: 8 };
  assert.ok(messagesRapides({ veille }, hiver('20:29')).includes('Bonne nuit'));
  assert.ok(messagesRapides({ veille }, hiver('20:30')).includes("Je t'appelle bientôt"));
  assert.ok(messagesRapides({ veille }, hiver('07:59')).includes("Je t'appelle bientôt"));
  assert.ok(messagesRapides({ veille }, hiver('08:00')).includes("Je t'appelle ce soir"));
  // Coucher à minuit (de: 0).
  assert.ok(messagesRapides({ veille: { active: true, de: 0, a: 5 } }, hiver('23:59')).includes('Bonne nuit'));
});

test("L'heure d'été est comptée", () => {
  assert.strictEqual(messagesRapides(undefined, Date.parse('2026-07-01T16:00:00Z'))[0], 'Bonne soirée');
});

test('Lundi, samedi, dimanche : le jour en premier, sauf le soir', () => {
  const le = (jour, hm) => messagesRapides(undefined, Date.parse(`2027-02-${jour}T${hm}:00+01:00`));
  assert.deepStrictEqual(le('08', '09:00'), ['Bonne semaine', 'Bonne journée', 'Je pense à toi', "Je t'appelle ce soir"]);
  assert.deepStrictEqual(le('06', '12:00'), ['Bon week-end', 'Bon appétit', 'Je pense à toi', "Je t'appelle ce soir"]);
  assert.deepStrictEqual(le('07', '15:00'), ['Bon dimanche', 'Bon après-midi', 'Je pense à toi', "Je t'appelle ce soir"]);
  for (const j of ['06', '07', '08']) assert.strictEqual(le(j, '20:00')[0], 'Bonne soirée', j);
  for (const j of ['09', '10', '11', '12']) assert.strictEqual(le(j, '09:00')[0], 'Bonne journée', j);
});

test('La nuit, le jour est celui du réveil', () => {
  const le = (jour, hm) => messagesRapides(undefined, Date.parse(`2027-02-${jour}T${hm}:00+01:00`))[0];
  assert.strictEqual(le('05', '23:30'), 'Bon week-end'); // vendredi soir
  assert.strictEqual(le('06', '03:00'), 'Bon week-end');
  assert.strictEqual(le('06', '23:30'), 'Bon dimanche');
  assert.strictEqual(le('07', '23:30'), 'Bonne semaine');
  assert.strictEqual(le('08', '23:30'), 'Bonne journée');
});

test('Noël et la nouvelle année : en premier, le soir aussi, avant le jour de la semaine', () => {
  const le = (iso) => messagesRapides(undefined, Date.parse(`${iso}:00+01:00`));
  assert.deepStrictEqual(le('2026-12-24T20:00'), ['Joyeux Noël', 'Bonne nuit', 'Je pense à toi', "Je t'appelle demain"]);
  assert.deepStrictEqual(le('2026-12-25T09:00'), ['Joyeux Noël', 'Bonne journée', 'Je pense à toi', "Je t'appelle ce soir"]);
  assert.strictEqual(le('2026-12-23T20:00')[0], 'Bonne soirée');
  assert.strictEqual(le('2026-12-23T23:30')[0], 'Joyeux Noël'); // lu le 24 au réveil
  assert.strictEqual(le('2026-12-25T23:30')[0], 'Bon week-end'); // lu samedi 26
  assert.strictEqual(le('2026-12-31T20:00')[0], 'Bonne soirée');
  assert.strictEqual(le('2026-12-31T23:30')[0], 'Bonne année');
  assert.strictEqual(le('2027-01-02T09:00')[0], 'Bonne année'); // un samedi
  assert.strictEqual(le('2027-01-07T20:00')[0], 'Bonne année');
  assert.strictEqual(le('2027-01-07T23:30')[0], 'Bonne journée');
  assert.strictEqual(le('2027-01-08T09:00')[0], 'Bonne journée');
});

test('Pâques et les fêtes de famille : bonnes dates chaque année', () => {
  const jours = (annee, name) => {
    const r = {};
    for (let t = Date.UTC(annee, 0, 8, 11); t < Date.UTC(annee, 11, 24); t += 86_400_000) {
      const p = messagesRapides({ name }, t)[0];
      if (/^(Joyeuses|Bonne fête)/.test(p)) (r[p] ||= []).push(new Date(t).toISOString().slice(5, 10));
    }
    return r;
  };
  assert.deepStrictEqual(jours(2027, 'Mamie Emma'), { 'Bonne fête des grands-mères': ['03-07'], 'Joyeuses Pâques': ['03-28', '03-29'], 'Bonne fête des mères': ['05-30'] });
  assert.deepStrictEqual(jours(2027, 'Papi Henri'), { 'Joyeuses Pâques': ['03-28', '03-29'], 'Bonne fête des pères': ['06-20'], 'Bonne fête des grands-pères': ['10-03'] });
  assert.deepStrictEqual(jours(2027, 'Maman'), { 'Joyeuses Pâques': ['03-28', '03-29'], 'Bonne fête des mères': ['05-30'] });
  assert.deepStrictEqual(Object.keys(jours(2027, 'Papi et Mamie')).length, 5);
  // Prénom seul, mot dans un mot : rien de deviné.
  for (const n of ['Emma', 'Henri', 'Papillon', 'Mme Papin', '', undefined]) assert.deepStrictEqual(Object.keys(jours(2027, n)), ['Joyeuses Pâques'], n);
  // Fête des mères repoussée à juin quand le dernier dimanche de mai est la Pentecôte (2012, 2023, 2034).
  for (const [annee, date] of [[2012, '06-03'], [2023, '06-04'], [2026, '05-31'], [2028, '05-28'], [2034, '06-04']]) assert.deepStrictEqual(jours(annee, 'Mémé')['Bonne fête des mères'], [date], annee);
  for (const [annee, date] of [[2024, '03-31'], [2025, '04-20'], [2026, '04-05'], [2028, '04-16'], [2038, '04-25']]) assert.strictEqual(jours(annee, 'Emma')['Joyeuses Pâques'][0], date, annee);
});

test('Son anniversaire, avant tout le reste', () => {
  const le = (iso, naissance) => messagesRapides({ name: 'Mamie Emma', naissance }, Date.parse(`${iso}:00+01:00`));
  assert.deepStrictEqual(le('2027-02-09T09:00', { day: 9, month: 2, year: 1933 }).slice(0, 2), ['Joyeux anniversaire', 'Bonne journée']);
  assert.deepStrictEqual(le('2027-02-09T20:00', { day: 9, month: 2, year: 1933 }).slice(0, 2), ['Joyeux anniversaire', 'Bonne nuit']);
  assert.strictEqual(le('2027-02-08T23:30', { day: 9, month: 2 })[0], 'Joyeux anniversaire'); // lu le 9 au réveil
  assert.strictEqual(le('2027-02-10T09:00', { day: 9, month: 2 })[0], 'Bonne journée');
  assert.strictEqual(le('2027-02-28T15:00', { day: 29, month: 2 })[0], 'Joyeux anniversaire');
  assert.strictEqual(le('2028-02-28T15:00', { day: 29, month: 2 })[0], 'Bonne semaine');
  assert.strictEqual(le('2028-02-29T15:00', { day: 29, month: 2 })[0], 'Joyeux anniversaire');
  assert.deepStrictEqual(le('2026-12-25T09:00', { day: 25, month: 12 }).slice(0, 2), ['Joyeux anniversaire', 'Joyeux Noël']);
});
