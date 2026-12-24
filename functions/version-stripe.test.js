// Le script qui prépare Stripe fige la forme des messages envoyés aux fonctions : la même que leur bibliothèque.
// Une bibliothèque Stripe mise à jour fait échouer cet essai : changer aussi VERSION_API, puis relancer le script.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('Les messages de Stripe ont la forme attendue par la bibliothèque des fonctions', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'outils', 'stripe', 'installer-stripe.js'), 'utf8');
  const voulue = script.match(/const VERSION_API = '([^']+)'/)[1];
  const fichier = path.join(__dirname, 'node_modules', 'stripe', 'cjs', 'apiVersion.js');
  assert.strictEqual(voulue, fs.readFileSync(fichier, 'utf8').match(/ApiVersion = '([^']+)'/)[1]);
  const index = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
  for (const [, type] of index.matchAll(/event\.type === '([^']+)'/g)) assert.ok(script.includes(`'${type}'`), `${type} écouté par la fonction mais pas demandé à Stripe`);
});
