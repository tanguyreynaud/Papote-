const test = require('node:test');
const assert = require('node:assert');
const { familleDuFichier, depasse, envoiEnTrop } = require('./quota');

test('seuls les fichiers des familles sont comptés', () => {
  assert.strictEqual(familleDuFichier('families/abc/media/x.jpg'), 'abc');
  assert.strictEqual(familleDuFichier('families/abc/autre/x.jpg'), null);
  assert.strictEqual(familleDuFichier('families/abc/media/sous/x.jpg'), null);
  assert.strictEqual(familleDuFichier(undefined), null);
});

test('plafond : 6 Go ou 11 000 fichiers (1 000 envois de photos avec leurs copies légères et 150 vidéos tiennent dessous)', () => {
  assert.strictEqual(depasse({ octets: 4.5 * 1024 ** 3, fichiers: 10150 }), false);
  assert.strictEqual(depasse({ octets: 6 * 1024 ** 3 + 1, fichiers: 10 }), true);
  assert.strictEqual(depasse({ octets: 10, fichiers: 11001 }), true);
});

test('envois : 1 200 photos et 200 vidéos au plus (au-dessus des 1 000 et 150 de l\'appli), messages libres', () => {
  assert.strictEqual(envoiEnTrop('photo', 1200), false);
  assert.strictEqual(envoiEnTrop('photo', 1201), true);
  assert.strictEqual(envoiEnTrop('video', 200), false);
  assert.strictEqual(envoiEnTrop('video', 201), true);
  assert.strictEqual(envoiEnTrop('message', 5000), false);
});

test('envoi en trop : seuls les fichiers de cette famille sont effacés, jamais ceux d\'une autre', () => {
  const { fichiersDeLEnvoi } = require('./quota');
  const post = {
    storagePath: 'families/abc/media/a.mp4',
    photos: [{ storagePath: 'families/abc/media/b.jpg' }, { storagePath: 'families/autre/media/c.jpg' }, null, {}],
  };
  assert.deepStrictEqual([...fichiersDeLEnvoi(post, 'abc')].sort(), ['families/abc/media/a.mp4', 'families/abc/media/b.jpg']);
  // Un envoi qui ne nomme que les fichiers d'une autre famille, ou un chemin hors du dossier des envois : rien.
  assert.strictEqual(fichiersDeLEnvoi({ storagePath: 'families/autre/media/x.jpg' }, 'abc').size, 0);
  assert.strictEqual(fichiersDeLEnvoi({ storagePath: 'families/abc/declarations/x.jpg' }, 'abc').size, 0);
  assert.strictEqual(fichiersDeLEnvoi({ storagePath: '../families/abc/media/x.jpg' }, 'abc').size, 0);
  // Champs mal formés (écrits par une appli modifiée) : pas d'erreur, rien d'effacé.
  assert.strictEqual(fichiersDeLEnvoi({ photos: 'families/abc/media/x.jpg' }, 'abc').size, 0);
  assert.strictEqual(fichiersDeLEnvoi({ storagePath: 42 }, 'abc').size, 0);
  assert.strictEqual(fichiersDeLEnvoi({ storagePath: 'families/abc/media/a.jpg' }, '').size, 0);
});

test('envoi en trop : les copies légères (tablette sur SIM, ap42) partent avec la photo, jamais celles d\'une autre famille', () => {
  const { fichiersDeLEnvoi } = require('./quota');
  const post = {
    storagePath: 'families/abc/media/a.jpg', legerPath: 'families/abc/media/a-l.jpg',
    photos: [{ storagePath: 'families/abc/media/a.jpg', legerPath: 'families/abc/media/a-l.jpg' },
      { storagePath: 'families/abc/media/b.jpg', legerPath: 'families/autre/media/b-l.jpg' }, { storagePath: 'families/abc/media/c.jpg' }],
  };
  assert.deepStrictEqual([...fichiersDeLEnvoi(post, 'abc')].sort(),
    ['families/abc/media/a-l.jpg', 'families/abc/media/a.jpg', 'families/abc/media/b.jpg', 'families/abc/media/c.jpg']);
});
