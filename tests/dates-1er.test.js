// Passe « dates et heures » (09/12) : l'appli et l'admin écrivent « 1er décembre », jamais « 1 décembre » (aussi avec
// le jour de la semaine : « mardi 1er décembre »). Garde-fou sur le code : chaque format jour + mois en lettres est
// suivi, sur la même ligne, de la correction « 1er » (avec1er, ou .replace(/(^| )1 /, '$11er ')).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('appli et admin : les dates en toutes lettres écrivent « 1er »', () => {
  const dossier = path.join(__dirname, '..', 'web', 'js');
  const oublis = [];
  for (const f of fs.readdirSync(dossier).filter((n) => n.endsWith('.js'))) {
    fs.readFileSync(path.join(dossier, f), 'utf8').split('\n').forEach((ligne, i) => {
      if (/day: 'numeric'/.test(ligne) && /month: 'long'/.test(ligne) && !/1er/.test(ligne)) oublis.push(`${f}:${i + 1}`);
    });
  }
  assert.deepStrictEqual(oublis, []);
});
