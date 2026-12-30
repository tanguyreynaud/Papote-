// firebase-admin 14 : tout passe par admin-sdk.js (voir ce fichier). Un « require('firebase-admin') » oublié ne se
// verrait qu'en ligne, au premier appel de la fonction.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('aucun fichier ne charge firebase-admin sans passer par admin-sdk.js ou une entrée précise', () => {
  const fichiers = ['.', 'parcours'].flatMap((d) => fs.readdirSync(path.join(__dirname, d)).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f)));
  const fautifs = fichiers.filter((f) => /require\(\s*['"]firebase-admin['"]\s*\)/.test(fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^\s*\/\/.*$/gm, '')));
  assert.deepStrictEqual(fautifs, []);
});

test('admin-sdk.js rend chaque service employé par les fonctions', () => {
  const admin = require('./admin-sdk');
  for (const nom of ['initializeApp', 'auth', 'firestore', 'storage', 'messaging', 'appCheck']) assert.strictEqual(typeof admin[nom], 'function', nom);
  assert.strictEqual(typeof admin.credential.applicationDefault, 'function');
  const { FieldValue, FieldPath, Timestamp } = require('firebase-admin/firestore');
  assert.strictEqual(admin.firestore.FieldValue, FieldValue);
  assert.strictEqual(admin.firestore.FieldPath, FieldPath);
  assert.strictEqual(admin.firestore.Timestamp, Timestamp);
});
