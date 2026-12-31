// Recherche de ville de l'appli : un service en panne ou muet, l'autre répond (Tanguy, 29/12).
import test from 'node:test';
import assert from 'node:assert';
import { chercherVilles, premierQuiRepond } from '../web/js/villes.js';

const PRIVAS = { nom: 'Privas', cp: '07000', departement: 'Ardèche', lat: 44.72, lon: 4.59, insee: '07186' };
const json = (d) => ({ ok: true, json: async () => d });
const annuaire = json([{ nom: 'Privas', code: '07186', codesPostaux: ['07000'], centre: { coordinates: [4.59, 44.72] }, departement: { nom: 'Ardèche' } }]);
const f = (name, postcode, citycode) => ({ geometry: { coordinates: [4.59, 44.72] }, properties: { name, postcode, citycode, context: '07, Ardèche, Auvergne-Rhône-Alpes' } });
const ign = json({ features: [f('Privas', '07000', '07186'), f('Ailleurs', '07001', '07999')] });

function avec(geo, geopf) {
  const vus = [];
  globalThis.fetch = async (url) => {
    const nom = String(url).includes('geo.api.gouv.fr') ? 'annuaire' : 'ign';
    vus.push(nom);
    return (nom === 'annuaire' ? geo : geopf)();
  };
  return vus;
}
const panne = () => { throw new TypeError('Failed to fetch'); };
const erreur503 = () => ({ ok: false, status: 503 });

test('tout va bien : un seul service interrogé', async () => {
  const vus = avec(() => annuaire, () => ign);
  assert.deepStrictEqual(await chercherVilles('privas'), [PRIVAS]);
  assert.deepStrictEqual(vus, ['annuaire']);
});

test('annuaire en panne : même réponse par l\'IGN, au nom comme au code postal', async () => {
  for (const casse of [panne, erreur503]) {
    avec(casse, () => ign);
    assert.deepStrictEqual(await chercherVilles('07000'), [PRIVAS], 'les communes d\'un autre code postal sont écartées');
    assert.deepStrictEqual((await chercherVilles('privas'))[0], PRIVAS);
  }
});

test('les deux en panne : une erreur, pour « La recherche n\'a pas abouti »', async () => {
  avec(erreur503, panne);
  await assert.rejects(chercherVilles('privas'), /communes 503/);
});

test('service muet : le secours part après le délai, la première réponse gagne', async () => {
  assert.strictEqual(await premierQuiRepond(() => new Promise(() => {}), async () => 'secours', 10), 'secours');
  let appele = false;
  assert.strictEqual(await premierQuiRepond(async () => 'premier', async () => { appele = true; return 'secours'; }, 5), 'premier');
  await new Promise((r) => { setTimeout(r, 20); });
  assert.strictEqual(appele, false);
});
