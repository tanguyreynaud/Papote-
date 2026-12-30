// Copie de secours (coffre.js), sans émulateur. L'aller-retour complet est dans outils/admin/coffre.test.js.
const test = require('node:test');
const assert = require('node:assert');
const { constat, _test: c } = require('./coffre');

const fichier = (name, cree, copier) => ({ name, metadata: { generation: '7', size: '10', timeCreated: new Date(cree).toISOString(), contentType: 'image/jpeg', metadata: { firebaseStorageDownloadTokens: 'j' } }, copy: copier });
const coffre = { file: (name) => ({ name }) };
const T = Date.parse('2027-01-20T02:30:00Z');

test('périodes de 2 mois, et rangement : la compta à part', () => {
  assert.deepStrictEqual(['2027-01-01', '2027-02-28', '2027-03-01', '2027-12-31'].map((d) => c.periode(Date.parse(d))), ['2027-01', '2027-01', '2027-03', '2027-11']);
  assert.strictEqual(c.cheminCoffre(fichier('gestion/ventes/2027/F-1.pdf', T), '2027-01'), 'compta/gestion/ventes/2027/F-1.pdf~7');
  assert.strictEqual(c.cheminCoffre(fichier('gestion/casses/x.jpg', T), '2027-01'), 'medias/2027-01/gestion/casses/x.jpg~7');
  assert.strictEqual(c.cheminCoffre(fichier('families/f/p.jpg', T), '2027-01'), 'medias/2027-01/families/f/p.jpg~7');
});

test('photos : seulement les nouvelles, tout au changement de période, déjà là ou effacée = rien, autre refus = erreur', async () => {
  const demandes = [];
  const ok = (nom) => async (vers, o) => { demandes.push([nom, o]); };
  const lancer = (fichiers, curseur, autre = {}) => c.copierFichiers({ coffre, fichiers, curseur, maintenant: T, horloge: () => 0, limite: 1, noter: async (x) => { lancer.note = x; }, ...autre });
  const J = 864e5;
  const liste = [fichier('families/a', T - 10 * J, ok('a')), fichier('families/b', T - J / 2, ok('b')), fichier('gestion/depenses/d', T - J / 4, ok('d'))];
  assert.deepStrictEqual(await lancer(liste, { periode: '2027-01', jusque: T - J }), { copies: 2, octets: 20, restants: 0 });
  assert.deepStrictEqual(demandes.map((d) => [d[0], d[1].storageClass, d[1].preconditionOpts.ifGenerationMatch, d[1].metadata.firebaseStorageDownloadTokens]), [['b', 'COLDLINE', 0, 'j'], ['d', 'ARCHIVE', 0, 'j']]);
  assert.deepStrictEqual(lancer.note, { periode: '2027-01', jusque: T - J / 4 });
  assert.strictEqual((await lancer(liste, { periode: '2026-11', jusque: T - J })).copies, 3);
  // Plus de temps : le reste la nuit suivante, le repère ne saute rien.
  assert.strictEqual((await lancer(liste, null, { horloge: () => 5 })).restants, 3);
  assert.ok(lancer.note.jusque <= T - 10 * J);
  const refus = (code, message) => async () => { throw Object.assign(new Error(message), { code }); };
  for (const [code, message] of [[412, 'conditionNotMet'], [403, 'x does not have storage.objects.delete access'], [404, 'No such object']]) {
    assert.strictEqual((await lancer([fichier('families/a', T, refus(code, message))], null)).copies, 0);
  }
  await assert.rejects(lancer([fichier('families/a', T, refus(403, 'x does not have storage.objects.create access'))], null), /create/);
});

test('sans BUCKET_COFFRE, la fonction ne fait rien', async () => {
  delete process.env.BUCKET_COFFRE;
  assert.strictEqual(await require('./index').copieCoffre.run({}), null);
});

test('État de Papote : absent si pas ouvert, vert, orange pour une nuit ratée, rouge et un e-mail après 48 h', () => {
  const H = 3600e3;
  const outils = { ms: (v) => v || null, heureParis: () => 'JOUR' };
  const etat = (x) => { const r = constat(x, T, outils); return r && [r.ligne.etat, r.probleme ? r.probleme.cle : null]; };
  assert.strictEqual(etat(undefined), null);
  assert.deepStrictEqual(etat({ premierEssai: 1, derniereReussie: T - H }), ['ok', null]);
  assert.deepStrictEqual(etat({ premierEssai: 1, derniereReussie: T - 25 * H, erreur: 'x', dernierEchec: T - H }), ['attention', null]);
  assert.deepStrictEqual(etat({ premierEssai: 1, derniereReussie: T - H, restants: 3 }), ['attention', null]);
  assert.deepStrictEqual(etat({ premierEssai: 1, derniereReussie: T - H, sansMotDePasse: 1 }), ['attention', null]);
  assert.deepStrictEqual(etat({ premierEssai: 1, derniereReussie: T - 49 * H }), ['panne', `coffre:${T - 49 * H}`]);
  assert.deepStrictEqual(etat({ premierEssai: T - 49 * H, erreur: 'x' }), ['panne', 'coffre:0']);
});
