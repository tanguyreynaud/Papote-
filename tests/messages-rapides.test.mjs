// Messages tout prêts selon le moment de la journée (web/js/messages-rapides.js), à l'heure de Paris.
import test from 'node:test';
import assert from 'node:assert';
import { messagesRapides } from '../web/js/messages-rapides.js';

const hiver = (hm) => Date.parse(`2026-12-29T${hm}:00+01:00`);
const premier = (hm, veille) => messagesRapides(veille, hiver(hm))[0];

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
  assert.ok(messagesRapides(veille, hiver('20:29')).includes('Bonne nuit'));
  assert.ok(messagesRapides(veille, hiver('20:30')).includes("Je t'appelle bientôt"));
  assert.ok(messagesRapides(veille, hiver('07:59')).includes("Je t'appelle bientôt"));
  assert.ok(messagesRapides(veille, hiver('08:00')).includes("Je t'appelle ce soir"));
  // Coucher à minuit (de: 0).
  assert.ok(messagesRapides({ active: true, de: 0, a: 5 }, hiver('23:59')).includes('Bonne nuit'));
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
