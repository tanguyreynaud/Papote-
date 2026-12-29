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
  const le = (jour, hm) => messagesRapides(undefined, Date.parse(`2027-01-${jour}T${hm}:00+01:00`));
  assert.deepStrictEqual(le('04', '09:00'), ['Bonne semaine', 'Bonne journée', 'Je pense à toi', "Je t'appelle ce soir"]);
  assert.deepStrictEqual(le('02', '12:00'), ['Bon week-end', 'Bon appétit', 'Je pense à toi', "Je t'appelle ce soir"]);
  assert.deepStrictEqual(le('03', '15:00'), ['Bon dimanche', 'Bon après-midi', 'Je pense à toi', "Je t'appelle ce soir"]);
  for (const j of ['02', '03', '04']) assert.strictEqual(le(j, '20:00')[0], 'Bonne soirée', j);
  for (const j of ['05', '06', '07', '08']) assert.strictEqual(le(j, '09:00')[0], 'Bonne journée', j);
});

test('La nuit, le jour est celui du réveil', () => {
  const le = (jour, hm) => messagesRapides(undefined, Date.parse(`2027-01-${jour}T${hm}:00+01:00`))[0];
  assert.strictEqual(le('01', '23:30'), 'Bon week-end'); // vendredi soir
  assert.strictEqual(le('02', '03:00'), 'Bon week-end');
  assert.strictEqual(le('02', '23:30'), 'Bon dimanche');
  assert.strictEqual(le('03', '23:30'), 'Bonne semaine');
  assert.strictEqual(le('04', '23:30'), 'Bonne journée');
});
