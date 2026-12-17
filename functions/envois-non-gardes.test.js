const test = require('node:test');
const assert = require('node:assert');
const { nonGardeExpire, effacerNonGardes, NON_GARDE_MS } = require('./envois-non-gardes');

const JOUR = 86400e3;
const T = Date.parse('2027-03-01T09:00:00Z');
const vu = (jours) => ({ toMillis: () => T - jours * JOUR });

test('non gardé : effacé environ 30 jours après avoir été vu', () => {
  assert.strictEqual(NON_GARDE_MS, 30 * JOUR);
  assert.strictEqual(nonGardeExpire({ garder: false, seenAt: vu(31), createdAt: vu(35) }, T), true);
  assert.strictEqual(nonGardeExpire({ garder: false, seenAt: vu(29) }, T), false);
});

test('jamais vu, ou gardé : jamais effacé par cette tâche', () => {
  assert.strictEqual(nonGardeExpire({ garder: false, seenAt: null }, T), false);
  assert.strictEqual(nonGardeExpire({ garder: false }, T), false);
  assert.strictEqual(nonGardeExpire({ garder: true, seenAt: vu(400) }, T), false);
  assert.strictEqual(nonGardeExpire({ seenAt: vu(400) }, T), false, 'envoi d\'avant le champ : gardé');
  assert.strictEqual(nonGardeExpire(null, T), false);
});

test('fausse date de vue : un envoi de moins de 30 jours n\'est jamais effacé, ni un envoi sans date', () => {
  assert.strictEqual(nonGardeExpire({ garder: false, seenAt: vu(4000), createdAt: vu(2) }, T), false);
  assert.strictEqual(nonGardeExpire({ garder: false, seenAt: vu(40) }, T), false);
  assert.strictEqual(nonGardeExpire({ garder: false, seenAt: '2020-01-01T00:00:00Z', createdAt: T - 31 * JOUR }, T), true);
});

test('effacement : envoi, ses fichiers de la famille, et rev + 1 pour la tablette', async () => {
  const effaces = [];
  const fichiers = [];
  const majs = [];
  const post = (id, data) => ({ id, data: () => data, ref: { id } });
  const posts = [
    post('vieux', { garder: false, seenAt: vu(40), createdAt: vu(45), storagePath: 'families/f1/media/a.jpg',
      photos: [{ storagePath: 'families/f1/media/b.jpg' }, { storagePath: 'families/AUTRE/media/c.jpg' }] }),
    post('recent', { garder: false, seenAt: vu(3), storagePath: 'families/f1/media/d.jpg' }),
  ];
  const famille = (id, liste) => ({
    id,
    ref: {
      update: async (m) => majs.push([id, m]),
      collection: () => ({ where: (champ, op, v) => {
        assert.deepStrictEqual([champ, op, v], ['garder', '==', false]);
        return { select: () => ({ get: async () => ({ docs: liste }) }) };
      } }),
    },
  });
  const db = {
    collection: () => ({ select: () => ({ get: async () => ({ docs: [famille('f1', posts), famille('f2', [])] }) }) }),
    recursiveDelete: async (ref) => effaces.push(ref.id),
  };
  const bucket = { file: (c) => ({ delete: async () => fichiers.push(c) }) };
  const n = await effacerNonGardes(db, bucket, T, Date.now() + 60e3);
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(effaces, ['vieux']);
  assert.deepStrictEqual(fichiers.sort(), ['families/f1/media/a.jpg', 'families/f1/media/b.jpg']);
  assert.strictEqual(majs.length, 1);
  assert.strictEqual(majs[0][0], 'f1');
});
