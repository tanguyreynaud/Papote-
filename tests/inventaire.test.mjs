// Rappel de l'inventaire annuel (web/js/inventaire.js).
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

// Le module importe Firebase par gestion-api.js : seule la fonction pure est lue ici.
const source = readFileSync(new URL('../web/js/inventaire.js', import.meta.url), 'utf8');
const debut = source.indexOf('const PREMIER_EXERCICE');
const fin = source.indexOf('// outils :');
const { inventaireAFaire } = await import(`data:text/javascript,${encodeURIComponent(source.slice(debut, fin))}`);

test('inventaire : rappelé du 15 décembre au 31 janvier, une fois par exercice', () => {
  assert.equal(inventaireAFaire([], new Date(2026, 11, 23)), null); // premier exercice clos fin 2027
  assert.equal(inventaireAFaire([], new Date(2027, 0, 10)), null);
  assert.equal(inventaireAFaire([], new Date(2027, 11, 14)), null);
  assert.match(inventaireAFaire([], new Date(2027, 11, 15)), /Inventaire 2027/);
  assert.match(inventaireAFaire([{ le: new Date(2027, 5, 1).getTime() }], new Date(2028, 0, 20)), /Inventaire 2027/);
  assert.equal(inventaireAFaire([{ le: new Date(2027, 11, 31).getTime() }], new Date(2028, 0, 20)), null);
  assert.equal(inventaireAFaire([], new Date(2028, 1, 1)), null);
});
