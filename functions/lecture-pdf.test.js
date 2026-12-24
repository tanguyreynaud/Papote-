// Pages lues d'un PDF et factures séparées (lecture-pdf.js, 24/12), avec de vrais PDF.
const test = require('node:test');
const assert = require('node:assert');
const { PDFDocument } = require('pdf-lib');
const { lirePdf, decoupage, ouvrir, extraire } = require('./lecture-pdf');

// Page i : 100 + i points de large, pour la reconnaître après un découpage.
const pdfDe = async (n) => {
  const d = await PDFDocument.create();
  for (let i = 1; i <= n; i++) d.addPage([100 + i, 200]);
  return Buffer.from(await d.save());
};
const pagesDe = async (b) => (await ouvrir(b)).getPages().map((p) => p.getWidth() - 100);
const facture = (x = {}) => ({ facture: true, pourPapote: true, factures: [{ debut: 1, fin: 1 }], remarque: null, ...x });
// lectures : une réponse par appel. lues : pages envoyées à chaque appel.
const lecteur = (...reponses) => {
  const lues = [];
  return { lues, lire: async (b) => { lues.push((await pagesDe(b)).length); return reponses[lues.length - 1]; } };
};

test('extraire : les bonnes pages, dans un PDF lisible', async () => {
  assert.deepStrictEqual(await pagesDe(await extraire(await ouvrir(await pdfDe(5)), 2, 4)), [2, 3, 4]);
  assert.strictEqual(await ouvrir(Buffer.from('pas un pdf')), null);
});

test('découpage : pages justes seulement', () => {
  assert.deepStrictEqual(decoupage([{ debut: 1, fin: 3 }], 3), {});
  assert.deepStrictEqual(decoupage([{ debut: 3, fin: 3 }, { debut: 1, fin: 2 }], 3), { parties: [{ debut: 1, fin: 2 }, { debut: 3, fin: 3 }] });
  assert.deepStrictEqual(decoupage([{ debut: 1, fin: 1 }, { debut: 1, fin: 1 }], 1), { melees: true });
  assert.deepStrictEqual(decoupage([{ debut: 1, fin: 2 }, { debut: 3, fin: 9 }], 3), { melees: true });
});

test('facture OVH de 3 pages : une seule lecture', async () => {
  const l = lecteur(facture({ factures: [{ debut: 1, fin: 3 }] }));
  const { r } = await lirePdf(await pdfDe(3), l);
  assert.ok(r.facture);
  assert.deepStrictEqual(l.lues, [3]);
});

test('5 factures en 5 pages : séparées', async () => {
  const cinq = [1, 2, 3, 4, 5].map((n) => ({ debut: n, fin: n }));
  const l = lecteur(facture({ factures: cinq.slice(0, 4) }), facture({ factures: cinq }));
  assert.deepStrictEqual(await lirePdf(await pdfDe(5), l), { parties: cinq });
  assert.deepStrictEqual(l.lues, [4, 5]);
});

test('long PDF : la suite n\'est lue que si le début est une facture pour Papote', async () => {
  for (const debut of [facture({ facture: false }), facture({ pourPapote: false })]) {
    const l = lecteur(debut);
    assert.deepStrictEqual(await lirePdf(await pdfDe(18), l), { r: debut });
    assert.deepStrictEqual(l.lues, [4]);
  }
  const long = lecteur(facture());
  assert.match((await lirePdf(await pdfDe(30), long)).aTrier, /30 pages, trop long/);
  assert.deepStrictEqual(long.lues, [4]);
  const force = lecteur(facture());
  assert.match((await lirePdf(await pdfDe(30), { ...force, force: true })).r.remarque, /20 premières pages sur 30/);
  assert.deepStrictEqual(force.lues, [20]);
});

test('coût : le budget de l\'e-mail arrête la lecture, sans rien perdre', async () => {
  const budget = { pages: 9 };
  const l = lecteur(facture({ facture: false }), facture({ facture: false }));
  const long = await pdfDe(50);
  await lirePdf(long, { ...l, budget });
  await lirePdf(long, { ...l, budget });
  assert.match((await lirePdf(long, { ...l, budget })).aTrier, /trop de pages/);
  assert.deepStrictEqual(l.lues, [4, 4]);
  assert.match((await lirePdf(await pdfDe(6), { ...lecteur(), budget, seule: true })).aTrier, /trop de pages/);
});

test('deux tickets sur une page, PDF protégé : à trier, « Ranger quand même » en range un', async () => {
  const deux = [{ debut: 1, fin: 1 }, { debut: 1, fin: 1 }];
  assert.match((await lirePdf(await pdfDe(1), lecteur(facture({ factures: deux })))).aTrier, /ne sait pas séparer/);
  assert.match((await lirePdf(await pdfDe(1), { ...lecteur(facture({ factures: deux })), force: true })).r.remarque, /plusieurs factures/);
  const illisible = { compter: () => 8, lire: async () => facture() };
  assert.match((await lirePdf(Buffer.from('protégé'), illisible)).aTrier, /8 pages, protégé/);
  assert.ok((await lirePdf(Buffer.from('protégé'), { ...illisible, force: true })).r.facture);
});
