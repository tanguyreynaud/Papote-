// Écran du puzzle photo (24/12), dans la page de la tablette.
// Lancement : node --test android/tests/puzzle.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }] };
const vues = (n) => Array.from({ length: n }, () => envoi({ seen: true }));
async function demarrer(b, posts) {
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(posts, { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } }));
  await b.android('onFamily', PROCHES);
  await b.avancer(2500);
}
async function ouvrirJeu(b, jeu, posts = vues(8)) {
  await demarrer(b, posts);
  await b.toucher('.jeux-btn'); await b.toucher('[data-loisir=jeux]'); await b.toucher(`[data-jeu=${jeu}]`);
  await b.avancer(400);
}
const erreurs = async (b) => (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
const etat = (b) => b.page.evaluate(() => window.PapoteJeux.etat());
const garde = (b, jeu) => b.page.evaluate((j) => JSON.parse(localStorage.getItem('papote.jeux')).parties[j], jeu);
// Doigt posé sur un élément puis glissé jusqu'à un point.
const glisser = (b, sel, x, y) => b.page.evaluate(([sel, x, y]) => {
  const e = document.querySelector(sel), r = e.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + 12;
  const t = (nom, cx, cy) => {
    const doigt = new Touch({ identifier: 1, target: e, clientX: cx, clientY: cy });
    e.dispatchEvent(new TouchEvent(nom, { bubbles: true, cancelable: true, touches: nom === 'touchend' ? [] : [doigt], changedTouches: [doigt] }));
  };
  t('touchstart', x0, y0); t('touchmove', (x0 + x) / 2, (y0 + y) / 2); t('touchmove', x, y);
  const enVol = e.getBoundingClientRect();
  t('touchend', x, y);
  return Math.abs(enVol.left + enVol.width / 2 - x);
}, [sel, x, y]);

const pieces = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-piece')].map((e) => +e.getAttribute('data-piece')));
const posees = (b) => b.page.evaluate(() => document.querySelectorAll('.jx-pz-piece.posee').length);
const toucherCase = (b, i) => b.page.evaluate((i) => {
  const c = document.querySelector('.jx-pz-cadre'), r = c.getBoundingClientRect(), j = JSON.parse(localStorage.getItem('papote.jeux')).parties.puzzle.jeu;
  const d = window.PapotePuzzle.decouper(j.nb, j.format, j.graine);
  c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + (i % d.cols + 0.5) * r.width / d.cols, clientY: r.top + (Math.floor(i / d.cols) + 0.5) * r.height / d.rangs }));
}, i);

test('Puzzle : avec les photos de la tablette ; mauvaise place sans effet, bonne place posée ; partie gardée ; « Bravo »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    const fonds = await b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-photo')].map((e) => e.style.backgroundImage));
    assert.strictEqual(new Set(fonds).size, 6);
    assert.ok(fonds.every((f) => /photos\//.test(f)), 'les photos de la famille');
    assert.strictEqual(await b.texte('.jx-pz-nb .plein'), '12');
    await b.toucher('[data-nb="6"]');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    assert.strictEqual((await pieces(b)).length, 6);
    await toucherCase(b, 0);
    assert.strictEqual(await b.texte('.jx-aide'), 'Touchez d’abord une pièce');
    await b.toucher('[data-piece="0"]');
    assert.strictEqual(await b.texte('.jx-aide'), 'Touchez sa place');
    await toucherCase(b, 4);
    assert.strictEqual(await b.texte('.jx-aide'), 'Essayez une autre place');
    assert.strictEqual(await posees(b), 0);
    await toucherCase(b, 0);
    assert.strictEqual(await posees(b), 1);
    // Papote se relance : la pièce posée l'est toujours.
    await b.page.reload();
    await demarrer(b, vues(8));
    await b.avancer(6000);
    await b.toucher('.jeux-btn');
    await b.page.waitForSelector('.jx-pz-piece');
    assert.strictEqual((await etat(b)).ecran, 'puzzle');
    assert.strictEqual(await posees(b), 1);
    // « Aide-moi » choisit une pièce et entoure sa place, sans la poser.
    await b.toucher('.jx-aide-moi');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-pz-piece.choisie').length), 1);
    assert.ok(await b.visible('.jx-pz-cible'));
    assert.strictEqual(await posees(b), 1);
    // « Autre photo » ne perd rien : le puzzle commencé est le premier de la liste.
    await b.toucher('.jx-pz-autre');
    assert.strictEqual(await b.texte('.jx-pz-photo'), 'Continuer');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    assert.strictEqual(await posees(b), 1);
    for (const i of [1, 2, 3, 4, 5]) { await b.toucher(`[data-piece="${i}"]`); await toucherCase(b, i); }
    assert.ok((await etat(b)).fini);
    assert.strictEqual(await b.texte('.jx-aide'), 'Bravo, la photo est finie !');
    await b.toucher('.jx-autre');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-pz-photo').length), 6);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Puzzle sans photo : nos dessins ; 20 pièces dans l\'écran sans se chevaucher ; une pièce se glisse', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle', []);
    assert.ok((await b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-photo')].map((e) => e.style.backgroundImage))).every((f) => /svg/.test(f)));
    await b.toucher('[data-nb="20"]');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    await new Promise((r) => setTimeout(r, 3200)); // les pièces ont fini de se ranger (animation en vrai temps)
    const boites = await b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-piece')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    const cadre = await b.page.evaluate(() => { const r = document.querySelector('.jx-pz-cadre').getBoundingClientRect(), z = document.querySelector('.jx-corps').getBoundingClientRect(); return [r.right, z.top, z.right, z.bottom]; });
    assert.strictEqual(boites.length, 20);
    for (const [i, q] of boites.entries()) {
      assert.ok(q[0] >= cadre[0] && q[1] >= cadre[1] && q[2] <= cadre[2] && q[3] <= cadre[3], `pièce ${i} dans la place de droite`);
      assert.ok(q[2] - q[0] > 55, 'assez grande pour le doigt');
      for (const w of boites.slice(i + 1)) assert.ok(q[2] <= w[0] || w[2] <= q[0] || q[3] <= w[1] || w[3] <= q[1], 'pas l\'une sur l\'autre');
    }
    // Lâchée loin de sa place : elle revient ; lâchée dessus : elle s'y pose.
    const but = (i) => b.page.evaluate((i) => { const r = document.querySelector('.jx-pz-cadre canvas').getBoundingClientRect(); return [r.left + (i % 5 + 0.5) * r.width / 5, r.top + (Math.floor(i / 5) + 0.35) * r.height / 4]; }, i);
    await glisser(b, '[data-piece="7"]', ...(await but(14)));
    assert.strictEqual(await posees(b), 0);
    assert.strictEqual(await b.texte('.jx-aide'), 'Essayez une autre place');
    await new Promise((r) => setTimeout(r, 600));
    await glisser(b, '[data-piece="7"]', ...(await but(7)));
    assert.strictEqual(await posees(b), 1);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Puzzle : photo effacée depuis de la tablette, on en choisit une autre', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    await b.page.evaluate(() => { const g = JSON.parse(localStorage.getItem('papote.jeux')); g.parties.puzzle.jeu.photo = 'https://appassets.androidplatform.net/disparue.jpg'; localStorage.setItem('papote.jeux', JSON.stringify(g)); });
    await b.page.reload();
    await demarrer(b, vues(8));
    await b.avancer(6000);
    await b.toucher('.jeux-btn');
    await b.page.waitForSelector('.jx-pz-photo');
    assert.strictEqual(await b.texte('.jx-aide'), 'Choisissez une photo');
    assert.ok(!(await b.page.evaluate(() => document.querySelector('.jx-corps').textContent)).includes('Continuer'));
  } finally { await b.fermer(); }
});
