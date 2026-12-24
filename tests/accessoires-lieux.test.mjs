// Où sont les accessoires (Tanguy, 24/12) : déduit de la tablette avec laquelle ils sont partis ; obligatoire ou en option.
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../web/js/quantites.js', import.meta.url), 'utf8');
const { lieux, oublies, prevusParColis } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
const avec = (etat, plus = {}) => ({ etat, articlesPartis: [{ id: 'x', n: 1 }], ...plus });
const ou = (stock, commandes = []) => { const l = lieux({ id: 'x', quantite: 5, jetes: 2 }, { stock, commandes }); return [l.nous, l.aller, l.retour, l.clients, l.jetes]; };
const retour = (r, statut = 'attendue') => [{ id: 'C', restitution: { statut }, etiquettes: { retour: r } }];

test('chez nous, en transit, chez les clients, jetés', () => {
  assert.deepStrictEqual(ou([avec('envoyee'), avec('chez-client'), avec('chez-client'), avec('preparee'), { etat: 'chez-client' }]), [5, 1, 0, 2, 2]);
});
test('retour : en transit seulement une fois le colis remis au transporteur, jusqu\'à « Matériel reçu »', () => {
  const t = [avec('chez-client', { commande: 'C' })];
  assert.deepStrictEqual(ou(t, retour({ colis: 1 })), [5, 0, 0, 1, 2]);
  assert.deepStrictEqual(ou(t, retour({ colis: 1, etape: 'Ready to send' })), [5, 0, 0, 1, 2]);
  assert.deepStrictEqual(ou(t, retour({ colis: 1, etape: 'Being sorted' })), [5, 0, 1, 0, 2]);
  assert.deepStrictEqual(ou(t, retour({ colis: 1, livre: true })), [5, 0, 1, 0, 2]);
  assert.deepStrictEqual(ou(t, retour({ colis: 1, livre: true }, 'annulee')), [5, 0, 0, 1, 2]);
});
test('tablette en panne qui revient seule : le chargeur reste chez le client', () => {
  assert.deepStrictEqual(ou([avec('en-retour', { remplaceePour: 'C' })]), [5, 0, 0, 1, 2]);
  assert.deepStrictEqual(ou([avec('en-retour')]), [5, 0, 1, 0, 2]);
});
test('obligatoire bloque à 0, en option jamais', () => {
  const articles = [{ id: 'a', nom: 'Chargeur', parEnvoi: 'tous' }, { id: 'b', nom: 'Verre trempé', parEnvoi: 'option' }, { id: 'c', nom: 'Hub', parEnvoi: '' }, { id: 'd', nom: 'Clé', parEnvoi: 'sim', parColis: 2 }];
  assert.deepStrictEqual(prevusParColis(articles, 'sim'), { a: 1, b: 0, d: 2 });
  assert.deepStrictEqual(prevusParColis(articles, 'wifi'), { a: 1, b: 0 });
  assert.deepStrictEqual(oublies(articles, { a: 1, b: 0, d: 2 }, 'sim'), []);
  assert.deepStrictEqual(oublies(articles, { a: 0, b: 0 }, 'wifi'), ['Chargeur']);
});
