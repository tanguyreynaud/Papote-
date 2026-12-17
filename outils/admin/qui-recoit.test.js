// node --test outils/admin/qui-recoit.test.js
const test = require('node:test');
const assert = require('node:assert');
const { quiRecoit } = require('./qui-recoit');

test('soir du 08/12 : version de test publiée, aucune tablette sur le canal test → alerte claire', () => {
  const r = quiRecoit([{ nom: 'Mamie Emma', version: '2.99.132', code: null, canal: null }], { stable: 239, test: 240 });
  assert.strictEqual(r.alerte, true);
  assert.ok(r.lignes.some((l) => /aucune tablette n'est sur le canal test/.test(l) && /240/.test(l) && /AUCUNE/.test(l)));
  assert.ok(r.lignes.some((l) => /promouvoir-mise-a-jour\.ps1/.test(l)));
  assert.ok(r.lignes.some((l) => /Canal non remonté/.test(l) && /Mamie Emma/.test(l)));
});

test('version de test avec une tablette de test : elle est nommée, pas d\'alerte', () => {
  const r = quiRecoit([
    { nom: 'Essai', version: '2.99.132', code: 239, canal: 'test' },
    { nom: 'Mamie Emma', version: '2.99.132', code: 239, canal: 'stable' },
  ], { stable: 239, test: 240 });
  assert.strictEqual(r.alerte, false);
  assert.ok(r.lignes.some((l) => /240 sera reçue par 1 tablette de test : Essai\./.test(l)));
  assert.ok(r.lignes.some((l) => /1 autres restent sur la version 239/.test(l)));
});

test('version pour toutes les tablettes : pas d\'alerte', () => {
  const r = quiRecoit([{ nom: 'Mamie Emma', code: 239, canal: 'stable' }], { stable: 240, test: 240 });
  assert.strictEqual(r.alerte, false);
  assert.ok(r.lignes.some((l) => /240 sera reçue par toutes les tablettes \(1\)/.test(l)));
});

test('aucune tablette en service : alerte quand même pour une version de test', () => {
  assert.strictEqual(quiRecoit([], { stable: 239, test: 240 }).alerte, true);
  assert.strictEqual(quiRecoit([], { stable: 240, test: 240 }).alerte, false);
});

test('fiche sans signe de vie depuis plus de 30 jours : pas comptée, nommée à part (17/12)', () => {
  const T = Date.UTC(2026, 11, 17);
  const r = quiRecoit([
    { nom: 'Mamie Emma', code: 248, canal: 'stable', vu: T - 3600e3 },
    { nom: 'Vieil essai', code: null, canal: null, vu: T - 40 * 86400e3 },
  ], { stable: 248, test: 248 }, T);
  assert.ok(r.lignes[0].startsWith('Tablettes reliées à une famille : 1 (canal normal : 1, canal test : 0).'));
  assert.ok(r.lignes.some((l) => /Pas comptée\(s\).*Vieil essai/.test(l)));
  assert.ok(!r.lignes.some((l) => /Canal non remonté/.test(l)));
});
