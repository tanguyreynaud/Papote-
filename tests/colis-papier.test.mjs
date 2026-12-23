// Photo du papier d'un colis (« J'ai reçu un colis ») : quelles commandes attendues sont cochées.
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

// colis.js importe des modules du navigateur : seule la partie sans page est lue ici.
const source = readFileSync(new URL('../web/js/colis.js', import.meta.url), 'utf8');
const bout = source.slice(source.indexOf('const simple ='), source.indexOf('const DESSINS'));
const { commandesDuPapier } = await import(`data:text/javascript,${encodeURIComponent(bout)}`);

const G = [
  { cle: 'a', numero: '26111914AB', vendeur: 'Cdiscount' }, { cle: 'b', numero: '26111915CD', vendeur: 'Cdiscount' }, { cle: 'c', numero: '902-118', vendeur: 'Amazon' },
];
const cles = (lu) => commandesDuPapier(G, lu).map((g) => g.cle).join('');

test('le n° lu coche sa commande, plusieurs n° en cochent plusieurs', () => {
  assert.equal(cles({ numeros: ['26111914-ab'], expediteur: 'Cdiscount' }), 'a');
  assert.equal(cles({ numeros: ['26111914AB', 'Cde 26111915CD'] }), 'ab');
});
test('sans n°, le vendeur suffit seulement s\'il n\'a qu\'une commande attendue', () => {
  assert.equal(cles({ numeros: [], expediteur: 'Amazon.fr' }), 'c');
  assert.equal(cles({ numeros: ['999999'], expediteur: 'Cdiscount' }), '');
  assert.equal(cles({ numeros: [], expediteur: null }), '');
  assert.equal(cles({ numeros: ['118'] }), '');
});
