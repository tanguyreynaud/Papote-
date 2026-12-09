// Passe « dates et heures » (09/12) : toute date écrite en toutes lettres (« 1er décembre ») par le serveur dit « 1er »
// et non « 1 », dans les e-mails, l'admin et le chat. Garde-fou sur le code : chaque format jour + mois en lettres
// est suivi, sur la même ligne, de la correction « 1er ».
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('les dates en toutes lettres écrivent « 1er », jamais « 1 décembre »', () => {
  const oublis = [];
  for (const f of fs.readdirSync(__dirname).filter((n) => n.endsWith('.js') && !n.endsWith('.test.js'))) {
    fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').forEach((ligne, i) => {
      if (/day: 'numeric'/.test(ligne) && /month: 'long'/.test(ligne) && !/1er/.test(ligne)) oublis.push(`${f}:${i + 1}`);
    });
  }
  assert.deepStrictEqual(oublis, []);
});

test('la correction « 1er » ne touche ni le 11, ni le 21, ni les heures', () => {
  const premier = (t) => t.replace(/(^| )1 /, '$11er ');
  assert.strictEqual(premier('1 janvier'), '1er janvier');
  assert.strictEqual(premier('vendredi 1 janvier à 01:30'), 'vendredi 1er janvier à 01:30');
  assert.strictEqual(premier('11 janvier'), '11 janvier');
  assert.strictEqual(premier('mardi 21 décembre'), 'mardi 21 décembre');
  const d = new Date(Date.UTC(2026, 11, 31, 23, 30)); // 31 décembre 23 h 30 UTC = 1er janvier 0 h 30 à Paris
  assert.strictEqual(premier(d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })), '1er janvier 2027');
});
