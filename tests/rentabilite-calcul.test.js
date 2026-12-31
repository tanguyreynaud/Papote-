// Rentabilité (31/12) : le total « Avec N abonnés » suit ce que chacun paie et coûte vraiment (offre sur la box à 19,90 €
// sans carte SIM, abonnement à 0 € d'un code promo). Lance le vrai calcul de gestion.js avec de fausses données.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '../web/js/gestion.js'), 'utf8');
const code = source.slice(source.indexOf('function calculRentabilite()'), source.indexOf('function afficherRentabilite()'));
const calcul = (abonnements) => new Function('donnees', 'stripe', 'ENCAISSEMENTS', 'lignesSim', 'coutSim', 'prixAccessoire', `${code}; return calculRentabilite();`)(
  { reglages: { forfaitSim: 700, dureeClient: 24, pertesMois: 150, acquisition: 3000, fraisFixes: 21500, fraisEnvoi: 800, fraisRetour: 800, miseEnService: 6000 },
    stock: [], accessoires: [] },
  { mouvements: [], abonnements }, ['abonnement'], () => [], () => 0, (a) => a.prixAchat);
const sim = { statut: 'active', formule: 'sim', mensuel: 2990 };
const box = { statut: 'active', formule: 'wifi', mensuel: 1990 };
const total = (c) => c.n * c.parMois;

test('un client sur la box : 19,90 € reçus et aucune carte SIM payée', () => {
  const un = calcul([sim]);
  const b = calcul([box]);
  assert.deepStrictEqual([b.prix, b.sim], [1990, 0]);
  assert.ok(Math.abs(total(calcul([sim, box])) - (un.parMois + b.parMois)) <= 2, `${total(calcul([sim, box]))} au lieu de ${un.parMois + b.parMois}`);
});

test('un abonnement à 0 € (code promo « tout gratuit ») ne baisse pas le prix des autres', () => {
  const c = calcul([sim, { ...sim, mensuel: 0 }]);
  assert.deepStrictEqual([c.prix, c.n, c.seuil], [2990, 1, calcul([sim]).seuil]);
});

test('sans aucun abonné : l\'offre avec carte SIM, comme avant', () => {
  const c = calcul([]);
  assert.deepStrictEqual([c.prix, c.sim, c.n], [2990, 700, 0]);
});

test('la tablette est répartie sur sa durée de vie (6 ans), pas sur les 2 ans d\'un client', () => {
  const c = (vieTablette) => new Function('donnees', 'stripe', 'ENCAISSEMENTS', 'lignesSim', 'coutSim', 'prixAccessoire', `${code}; return calculRentabilite();`)(
    { reglages: { forfaitSim: 700, dureeClient: 24, vieTablette, pertesMois: 150, acquisition: 3000, fraisFixes: 21500, fraisEnvoi: 800, fraisRetour: 800, miseEnService: 6000 },
      stock: [{ prixAchat: 15000 }], accessoires: [{ nom: 'Chargeur', prixAchat: 600, parEnvoi: 'tous', retour: true }, { nom: 'Carton', prixAchat: 100, parEnvoi: 'tous' }] },
    { mouvements: [], abonnements: [sim] }, ['abonnement'], () => [], () => 0, (a) => a.prixAchat);
  const six = c(72);
  const deux = c(24);
  assert.deepStrictEqual([six.materiel, six.vie], [15600, 72]);
  // Le chargeur revient : il compte avec la tablette ; le carton part à chaque client.
  assert.strictEqual(six.parMois - deux.parMois, Math.round(15600 / 24) - Math.round(15600 / 72));
});
