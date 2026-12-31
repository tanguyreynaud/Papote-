// Sans photo, le dessin d'une grand-mère ou d'un grand-père seulement si le nom le dit en toutes lettres (29/12).
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../web/js/ui.js', import.meta.url), 'utf8');
const dessinDuNom = new Function(`${/export (function dessinDuNom[\s\S]*?\n\})/.exec(source)[1]}; return dessinDuNom;`)();

test('dessin par défaut : mot entier sans ambiguïté, sinon l\'initiale', () => {
  for (const n of ['Mamie Emma', 'MAMY', 'Mémé Lucette', 'meme', 'Emma (mamie)', 'Grand-mère']) assert.strictEqual(dessinDuNom(n), 'grand-mere', n);
  for (const n of ['Papi Henri', 'papy', 'Pépé Jean', 'Grand-père']) assert.strictEqual(dessinDuNom(n), 'grand-pere', n);
  for (const n of ['Papi et Mamie', 'Essai T-004', 'Emma', 'Henri', 'Papillon', 'Mamiette', 'Mme Papin', '', null]) assert.strictEqual(dessinDuNom(n), '', String(n));
});
