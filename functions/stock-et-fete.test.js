// Les deux petites lignes de la page de commande (vitrine/stock-et-fete.js, Tanguy 22/12) et le nombre donné par /api/stock.
const test = require('node:test');
const assert = require('node:assert');
const { FETES, phraseFete, phraseStock } = require('../vitrine/stock-et-fete.js');
const { apresJoursOuvres } = require('./jours-ouvres');
const { peuDeTablettes } = require('./stock');

test('« Plus que 2 tablettes » : seulement à 3 ou moins, jamais à celui qui paie déjà la sienne', () => {
  assert.strictEqual(phraseStock({ disponible: true, reste: 3, bientot: false }), 'Plus que 3 tablettes disponibles.');
  assert.strictEqual(phraseStock({ disponible: true, reste: 2, bientot: true }), 'Plus que 2 tablettes disponibles. Les suivantes arrivent bientôt.');
  assert.strictEqual(phraseStock({ disponible: true, reste: 1 }), 'Dernière tablette disponible.');
  for (const d of [null, {}, { disponible: true }, { disponible: true, reste: 4 }, { disponible: false, reste: 0 }, { disponible: true, sienne: true, reste: 1 }]) assert.strictEqual(phraseStock(d), '');
});

test('/api/stock ne donne le nombre qu\'à 3 tablettes ou moins, sans lire la base sinon', async () => {
  let lectures = 0;
  const db = (vide) => ({ collection: () => ({ where: () => ({ limit: () => ({ get: async () => { lectures++; return { empty: vide }; } }) }) }) });
  for (const n of [-2, 0, 4, 50]) assert.deepStrictEqual(await peuDeTablettes(db(true), n), {});
  assert.strictEqual(lectures, 0);
  assert.deepStrictEqual(await peuDeTablettes(db(true), 3), { reste: 3, bientot: false });
  assert.deepStrictEqual(await peuDeTablettes(db(false), 1), { reste: 1, bientot: true });
});

test('« Commandez avant le 12 mai » : arrive le 15 avril, part seule le 12 mai (heure de Paris)', () => {
  const texte = 'Commandez avant le 12\u00a0mai pour l\u2019offrir à la fête des mères.';
  assert.strictEqual(phraseFete(Date.parse('2027-04-14T23:59:00+02:00')), '');
  assert.strictEqual(phraseFete(Date.parse('2027-04-15T00:01:00+02:00')), texte);
  assert.strictEqual(phraseFete(Date.parse('2027-05-11T23:59:00+02:00')), texte);
  assert.strictEqual(phraseFete(Date.parse('2027-05-12T00:01:00+02:00')), '');
});

test('La date promise tient : 10 jours ouvrés après la dernière commande, le colis attend au moins 3 jours avant la fête', () => {
  for (const f of FETES) {
    const derniere = Date.parse(`${f.avant}T12:00:00Z`) - 864e5;
    const arrivee = apresJoursOuvres(apresJoursOuvres(derniere, 5), 5);
    assert.ok(Date.parse(`${f.jour}T12:00:00Z`) - arrivee >= 4 * 864e5, `${f.nom} : ${new Date(arrivee).toISOString()}`);
  }
});

test('Fête des mères : le dernier dimanche de mai', () => {
  const f = new Date(`${FETES[0].jour}T12:00:00Z`);
  assert.deepStrictEqual([f.getUTCDay(), f.getUTCMonth()], [0, 4]);
  assert.ok(f.getUTCDate() > 24);
});
