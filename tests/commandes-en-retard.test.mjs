// « Commande … toujours pas reçue » dans « À faire » (Tanguy, 29/12) : web/js/colis.js, commandesEnRetard.
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

// Les imports du navigateur ne servent pas aux fonctions pures.
const source = readFileSync(new URL('../web/js/colis.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const { commandesEnRetard, titreRetard, detailRetard } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

const JOUR = 864e5;
const le = (j) => new Date(2026, 11, 1, 12).getTime() + j * JOUR; // jour 0 = 1er décembre
const tablette = (depense, plus = {}) => ({ id: `t-${depense}`, etat: 'commandee', modele: 'Blackview Tab 60', depense, acheteeLe: le(0), ...plus });
const cas = (achat, plus = {}) => ({ stock: [tablette('a')], depenses: [{ id: 'a', fournisseur: 'Amazon (vendu par X)', date: le(0), ...achat }], ...plus });
const jours = (d, ...js) => js.filter((j) => commandesEnRetard(d, le(j)).length);

test('sans date annoncée : 10 jours après l\'achat ; avec une date : 2 jours après elle', () => {
  assert.deepEqual(jours(cas({}), 1, 9, 10, 11, 40), [11, 40]);
  assert.deepEqual(jours(cas({ livraisonPrevue: le(4) }), 4, 6, 7), [7]);
  assert.deepEqual(jours(cas({ livraisonPrevue: le(20) }), 11, 22, 23), [23]);
});
test('attendre encore : la ligne revient à la fin du délai, jamais plus tôt que prévu', () => {
  assert.deepEqual(jours(cas({ attendreJusqua: le(18) }), 11, 17, 19), [19]);
  assert.deepEqual(jours(cas({ attendreJusqua: le(8), livraisonPrevue: le(20) }), 9, 21, 23), [23]);
});
test('reçu, ou problème déjà signalé : pas de ligne ; problème réglé sans réception : elle revient', () => {
  assert.equal(commandesEnRetard({ ...cas({}), stock: [tablette('a', { etat: 'en-stock' })] }, le(40)).length, 0);
  assert.equal(commandesEnRetard(cas({ problemes: [{ cle: 'p', le: le(12), produits: [] }] }), le(40)).length, 0);
  assert.equal(commandesEnRetard(cas({ problemes: [{ cle: 'p', le: le(12), finiLe: le(13), produits: [] }] }), le(40)).length, 1);
});
test('une ligne par commande, tablettes, cartes SIM et articles ensemble ; une carte sans achat compte depuis son ajout', () => {
  const d = cas({ livraisonPrevue: le(4) }, { accessoires: [{ id: 'x', nom: 'Câble', attendus: [{ cle: 'k', depense: 'a', quantite: 5, le: le(0) }] }],
    sims: [{ id: 's', statut: 'commandee', operateur: 'Sosh', depense: 'a' }, { id: 's2', statut: 'commandee', operateur: 'Lyca', creeLe: le(3) }] });
  const l = commandesEnRetard(d, le(12));
  assert.equal(l.length, 1);
  assert.equal(titreRetard(l[0]), 'Commande Amazon du 01/12 toujours pas reçue');
  assert.equal(detailRetard(l[0]), '1 × Tab 60, 1 × Carte SIM Sosh, 5 × Câble, livraison prévue le 05/12');
  assert.equal(titreRetard(commandesEnRetard(d, le(14)).find((g) => !g.achat)), 'Commande Lyca du 04/12 toujours pas reçue');
});
