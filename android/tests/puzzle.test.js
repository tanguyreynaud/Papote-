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
const HUIT = vues(8), DOUZE = vues(12); // les mêmes photos après un redémarrage : une photo absente du lot a été supprimée
async function ouvrirJeu(b, jeu, posts = HUIT) {
  await demarrer(b, posts);
  await b.toucher('.jeux-btn'); await b.toucher('[data-loisir=jeux]'); await b.toucher(`[data-jeu=${jeu}]`);
  await b.avancer(400);
}
const retour = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-bas .jx-btn')].find((e) => e.textContent === 'Retour').click());
const erreurs = async (b) => (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
const etat = (b) => b.page.evaluate(() => window.PapoteJeux.etat());
const garde = (b, jeu) => b.page.evaluate((j) => JSON.parse(localStorage.getItem('papote.jeux')).parties[j], jeu);
// Doigt posé sur un élément puis glissé jusqu'à un point.
const glisser = (b, sel, x, y) => b.page.evaluate(([sel, x, y]) => {
  const e = document.querySelector(sel), r = e.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
  const t = (nom, cx, cy) => {
    const doigt = new Touch({ identifier: 1, target: e, clientX: cx, clientY: cy });
    e.dispatchEvent(new TouchEvent(nom, { bubbles: true, cancelable: true, touches: nom === 'touchend' ? [] : [doigt], changedTouches: [doigt] }));
  };
  t('touchstart', x0, y0); t('touchmove', (x0 + x) / 2, (y0 + y) / 2); t('touchmove', x, y);
  t('touchend', x, y);
}, [sel, x, y]);

const pieces = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-piece:not(.posee)')].map((e) => +e.getAttribute('data-piece')));
const posees = async (b) => ((await garde(b, 'puzzle')).jeu || { poses: [] }).poses.length;
// Le milieu de la place de la pièce i, sur la photo.
const placeDe = (b, i) => b.page.evaluate((i) => {
  const r = document.querySelector('.jx-pz-cadre canvas').getBoundingClientRect(), j = JSON.parse(localStorage.getItem('papote.jeux')).parties.puzzle.jeu;
  const d = window.PapotePuzzle.decouper(j.nb, j.format, j.graine);
  return [r.left + (i % d.cols + 0.5) * r.width / d.cols, r.top + (Math.floor(i / d.cols) + 0.5) * r.height / d.rangs];
}, i);
const toucherCase = async (b, i) => b.page.evaluate(([x, y]) => document.querySelector('.jx-pz-cadre').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })), await placeDe(b, i));
const poserPiece = async (b, i) => { await b.toucher(`[data-piece="${i}"]`); await toucherCase(b, i); };
const auBord = (i, c, r) => i < c || i >= c * (r - 1) || i % c === 0 || i % c === c - 1;

test('découpe : 24, 48 et 100 pièces, toutes une fois ; d\'abord tout le tour, puis l\'intérieur, 8 à la fois au plus', () => {
  const P = require('../app/src/main/assets/puzzle.js');
  for (const nb of [24, 48, 100]) for (const format of [0.5, 0.75, 1, 4 / 3, 2]) for (const graine of [1, 77, 999999]) {
    const d = P.decouper(nb, format, graine), toutes = d.vagues.flat();
    assert.strictEqual(d.cols * d.rangs, nb);
    assert.deepStrictEqual(toutes.slice().sort((a, b) => a - b), [...Array(nb).keys()]);
    assert.ok(d.vagues.every((v) => v.length >= 4 && v.length <= 8));
    d.vagues.forEach((v, n) => v.forEach((i) => assert.strictEqual(auBord(i, d.cols, d.rangs), n < d.bords)));
    assert.deepStrictEqual(P.decouper(nb, format, graine), d, 'la même graine redonne la même découpe');
    assert.strictEqual(P.vague(d, []), 0);
    assert.strictEqual(P.vague(d, d.vagues[0]), 1);
    assert.strictEqual(P.vague(d, toutes), -1);
  }
});

test('Puzzle : les bords d\'abord ; mauvaise place sans effet, bonne place posée ; tout est gardé le lendemain ; « Bravo »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    const fonds = await b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-photo')].map((e) => e.style.backgroundImage));
    assert.strictEqual(new Set(fonds).size, 6);
    assert.ok(fonds.every((f) => /photos\//.test(f)), 'les photos de la famille');
    assert.strictEqual(await b.texte('.jx-pz-nb .plein'), '24 pièces');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    assert.strictEqual(await b.texte('.jx-aide'), 'On commence par les bords');
    let vague = await pieces(b);
    assert.strictEqual(vague.length, 8);
    const cols = 6;
    assert.ok(vague.every((i) => auBord(i, cols, 4)), 'que des bords');
    await toucherCase(b, vague[0]);
    assert.strictEqual(await b.texte('.jx-aide'), 'Touchez d’abord une pièce');
    await b.toucher(`[data-piece="${vague[0]}"]`);
    assert.strictEqual(await b.texte('.jx-aide'), 'Touchez sa place');
    await toucherCase(b, 23 - vague[0]);
    assert.strictEqual(await b.texte('.jx-aide'), 'Essayez une autre place');
    assert.strictEqual(await posees(b), 0);
    await toucherCase(b, vague[0]);
    assert.strictEqual(await posees(b), 1);
    // « Aide-moi » choisit une pièce et entoure sa place, sans la poser.
    await b.toucher('.jx-aide-moi');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-pz-piece.choisie').length), 1);
    assert.ok(await b.visible('.jx-pz-cible'));
    assert.strictEqual(await posees(b), 1);
    // La nuit passe, la tablette redémarre : le puzzle se rouvre où il en était.
    await b.avancer(6 * 60000);
    assert.ok(await b.visible('#view-home'));
    await b.page.reload();
    await demarrer(b, HUIT);
    await b.avancer(6000);
    await b.toucher('.jeux-btn');
    await b.page.waitForSelector('.jx-pz-piece');
    assert.strictEqual((await etat(b)).ecran, 'puzzle');
    assert.strictEqual(await posees(b), 1);
    assert.deepStrictEqual((await pieces(b)).sort(), vague.slice(1).sort(), 'les mêmes pièces à poser');
    // Une vague finie, la suivante arrive ; les bords finis, l'intérieur.
    for (const i of vague.slice(1)) await poserPiece(b, i);
    await b.avancer(700);
    vague = await pieces(b);
    assert.ok(vague.length === 8 && vague.every((i) => auBord(i, cols, 4)));
    for (const i of vague) await poserPiece(b, i);
    await b.avancer(700);
    assert.strictEqual(await b.texte('.jx-aide'), 'Les bords sont faits !');
    vague = await pieces(b);
    assert.ok(vague.length === 8 && vague.every((i) => !auBord(i, cols, 4)));
    for (const i of vague) await poserPiece(b, i);
    assert.ok((await etat(b)).fini);
    assert.strictEqual(await b.texte('.jx-aide'), 'Bravo, quelle belle photo !');
    await b.avancer(700);
    assert.ok(await b.visible('.jx-pz-entiere'));
    assert.match(await b.texte('.jx-pz-legende'), /^Photo de Julie(, |\n)26\soctobre$/);
    assert.ok(!(await b.page.evaluate(() => !!document.querySelector('.an-bravo'))), 'rien ne cache la photo');
    await b.toucher('.jx-autre');
    assert.ok(!(await b.page.evaluate(() => document.querySelector('.jx-corps').textContent)).includes('Continuer'), 'une photo finie n\'est plus à continuer');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Puzzle : commencer une autre photo ne perd pas le puzzle commencé', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    await b.toucher('[data-nb="100"]');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    const premiere = (await garde(b, 'puzzle')).jeu.photo;
    for (const i of (await pieces(b)).slice(0, 3)) await poserPiece(b, i);
    await retour(b);
    assert.strictEqual(await b.texte('.jx-pz-photo span'), 'Continuer');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-pz-photo').length), 6);
    await b.toucher('[data-nb="24"]');
    await b.toucher('.jx-pz-photo:nth-child(2)');
    await b.page.waitForSelector('.jx-pz-piece');
    await poserPiece(b, (await pieces(b))[0]);
    await retour(b);
    await b.toucher('.jx-pz-photo:nth-child(2)');
    await b.page.waitForSelector('.jx-pz-piece');
    const j = (await garde(b, 'puzzle')).jeu;
    assert.deepStrictEqual([j.photo, j.nb, j.poses.length], [premiere, 100, 3]);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Puzzle : « Retour » mène aux photos, puis aux jeux ; six puzzles commencés, « Accueil » et un redémarrage : aucun perdu', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle', DOUZE);
    for (let n = 1; n <= 6; n++) {
      await b.toucher(`.jx-pz-photo:nth-child(${n})`); // les commencés sont devant
      await b.page.waitForSelector('.jx-pz-piece');
      await poserPiece(b, (await pieces(b))[0]);
      await retour(b);
      assert.strictEqual(await b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-photo')].filter((e) => /Continuer/.test(e.textContent)).length), n);
    }
    const gardes = async () => JSON.stringify((await garde(b, 'puzzle')).gardes);
    const avant = await gardes();
    assert.ok(JSON.parse(avant).every((j) => j.poses.length === 1));
    await retour(b);
    await b.toucher('[data-jeu=puzzle]');
    await b.toucher('.jx-accueil');
    await b.page.reload();
    await demarrer(b, DOUZE);
    await b.toucher('.jeux-btn'); // rouvre directement le puzzle
    assert.strictEqual(await gardes(), avant);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-pz-photo span').length), 6);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Puzzle de 100 pièces : grosses dans la réserve, sans se chevaucher ; lâchée à peu près au bon endroit, une pièce s\'aimante', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    await b.toucher('[data-nb="100"]');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    await new Promise((r) => setTimeout(r, 2700)); // les pièces ont fini de se ranger (animation en vrai temps)
    const boites = await b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-piece')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    const cadre = await b.page.evaluate(() => { const r = document.querySelector('.jx-pz-cadre').getBoundingClientRect(), z = document.querySelector('.jx-corps').getBoundingClientRect(); return [r.right, z.top, z.right, z.bottom]; });
    for (const [i, q] of boites.entries()) {
      assert.ok(q[0] >= cadre[0] && q[1] >= cadre[1] && q[2] <= cadre[2] && q[3] <= cadre[3], `pièce ${i} dans la place de droite`);
      assert.ok(Math.min(q[2] - q[0], q[3] - q[1]) > 88, `au moins 1,5 cm pour le doigt (${q[2] - q[0]} × ${q[3] - q[1]} px)`);
      for (const w of boites.slice(i + 1)) assert.ok(q[2] <= w[0] || w[2] <= q[0] || q[3] <= w[1] || w[3] <= q[1], 'pas l\'une sur l\'autre');
    }
    const [i, k] = await pieces(b);
    let [x, y] = await placeDe(b, 55);
    await glisser(b, `[data-piece="${i}"]`, x, y);
    assert.strictEqual(await posees(b), 0, 'loin de sa place : elle revient');
    assert.strictEqual(await b.texte('.jx-aide'), 'Essayez une autre place');
    await new Promise((r) => setTimeout(r, 500));
    [x, y] = await placeDe(b, i);
    await glisser(b, `[data-piece="${i}"]`, x + 40, y + 35); // 7 mm à côté
    assert.strictEqual(await posees(b), 1, 'à peu près au bon endroit : elle se pose');
    [x, y] = await placeDe(b, k);
    await glisser(b, `[data-piece="${k}"]`, x, y);
    assert.strictEqual(await posees(b), 2);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Puzzle : sans photo il n\'est pas au menu ; photo effacée depuis, on en choisit une autre', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, []);
    await b.toucher('.jeux-btn'); await b.toucher('[data-loisir=jeux]');
    assert.ok(!(await b.visible('[data-jeu=puzzle]')));
    await b.toucher('.jx-accueil');
    await ouvrirJeu(b, 'puzzle').catch(async () => { await b.toucher('[data-jeu=puzzle]'); });
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    await poserPiece(b, (await pieces(b))[0]);
    await b.page.evaluate(() => { const g = JSON.parse(localStorage.getItem('papote.jeux')), z = g.parties.puzzle; z.jeu.photo = z.gardes[0].photo = 'https://appassets.androidplatform.net/disparue.jpg'; localStorage.setItem('papote.jeux', JSON.stringify(g)); });
    await b.page.reload();
    await demarrer(b, HUIT);
    await b.avancer(6000);
    await b.toucher('.jeux-btn');
    await b.page.waitForSelector('.jx-pz-photo');
    assert.strictEqual(await b.texte('.jx-aide'), 'Choisissez une photo');
    assert.ok(!(await b.page.evaluate(() => document.querySelector('.jx-corps').textContent)).includes('Continuer'));
  } finally { await b.fermer(); }
});

test('Puzzle : une photo supprimée par la famille ne se propose plus, et son puzzle commencé part avec elle', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    await b.toucher('.jx-pz-photo');
    await b.patienter(700);
    const { photo } = (await garde(b, 'puzzle')).jeu;
    const reste = HUIT.filter((p) => p.image !== photo);
    await b.toucher('.jx-accueil');
    await b.page.reload();
    await demarrer(b, reste);
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    const vues = () => b.page.evaluate(() => [...document.querySelectorAll('.jx-pz-photo')].map((e) => e.style.backgroundImage));
    assert.strictEqual((await vues()).length, 6, 'le choix d\'une photo');
    assert.ok(!(await vues()).some((v) => v.includes(photo)));
    assert.ok(!JSON.stringify(await garde(b, 'puzzle')).includes(photo));
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : du rouge quand ce n'est pas la bonne place, pouvoir agrandir les 100 pièces, pouvoir enlever un puzzle commencé.
test('Puzzle de 100 pièces : « Agrandir » montre le groupe en cours en plus grand, on y pose et on finit pareil ; mauvaise place en rouge', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    await b.toucher('[data-nb="100"]');
    await b.toucher('.jx-pz-photo');
    await b.page.waitForSelector('.jx-pz-piece');
    await b.avancer(3000);
    // Les animations vont en vrai temps : on mesure une fois tout en place.
    const cadre = () => b.page.evaluate(() => { document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } }); const r = document.querySelector('.jx-pz-cadre').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); });
    const large = () => b.page.evaluate(() => { document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } }); return document.querySelector('.jx-pz-cadre canvas').getBoundingClientRect().width; });
    const c0 = await cadre(), l0 = await large();
    const [choisie] = await pieces(b);
    await b.toucher(`[data-piece="${choisie}"]`);
    assert.strictEqual(await b.texte('.jx-pz-loupe'), 'Agrandir');
    await b.toucher('.jx-pz-loupe');
    assert.strictEqual(await b.texte('.jx-pz-loupe'), 'Voir tout');
    assert.strictEqual(await b.texte('.jx-aide'), 'Touchez sa place', 'la pièce choisie le reste');
    const [px] = await placeDe(b, choisie); // une case du cadre, à l'autre bout
    await b.page.evaluate(([x, y]) => document.querySelector('.jx-pz-cadre').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })), [px < (c0[0] + c0[2]) / 2 ? c0[2] - 30 : c0[0] + 30, c0[1] + 60]);
    assert.ok(await b.visible('.jx-pz-rouge'));
    assert.ok(await b.visible('.jx-pz-piece.ratee'));
    assert.strictEqual(await b.texte('.jx-aide'), 'Essayez une autre place');
    await b.avancer(1000);
    assert.ok(!(await b.visible('.jx-pz-rouge')));
    await b.toucher(`[data-piece="${choisie}"]`); // reposée
    // Tout le puzzle, de près : le cadre ne bouge pas, chaque place est dans le cadre, rien ne dépasse.
    for (let tour = 0; tour < 30; tour++) {
      const l = await pieces(b);
      if (!l.length) break;
      assert.deepStrictEqual(await cadre(), c0);
      assert.ok(await large() > l0 * 1.25, `agrandi : ${await large()} / ${l0}`);
      for (const i of l) {
        const [x, y] = await placeDe(b, i);
        assert.ok(x > c0[0] + 25 && x < c0[2] - 25 && y > c0[1] + 25 && y < c0[3] - 25, `la place de la pièce ${i} se voit`);
        await poserPiece(b, i);
      }
      await b.avancer(900);
      if ((await garde(b, 'puzzle')).fini) break;
      // Un morceau fini : la photo entière revient d'elle-même, sans pièces, puis on s'approche du suivant (Tanguy, 29/12).
      assert.strictEqual(Math.round(await large()), Math.round(l0), `la photo entière, tour ${tour}, ${await pieces(b)}`);
      assert.deepStrictEqual(await pieces(b), []);
      if (tour === 1) await toucherCase(b, 55); // pressée : un toucher sur la photo suffit
      else if (tour === 2) { await b.toucher('.jx-aide-moi'); assert.ok(await b.visible('.jx-pz-cible')); await b.toucher('.jx-pz-piece'); }
      else if (tour === 4) { await retour(b); await b.toucher('.jx-pz-photo'); await b.page.waitForSelector('.jx-pz-piece'); } // partie au milieu : rien ne manque
      else await b.avancer(3000);
      if (tour === 3) { await b.toucher('.jx-pz-loupe'); assert.strictEqual(Math.round(await large()), Math.round(l0)); await b.toucher('.jx-pz-loupe'); }
    }
    await b.avancer(1500);
    assert.strictEqual((await garde(b, 'puzzle')).fini, true);
    assert.strictEqual(Math.round(await large()), Math.round(l0), 'fini : la photo entière');
    assert.ok(!(await b.visible('.jx-pz-loupe')));
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Puzzle : « Annuler » demande d\'abord, puis le puzzle commencé laisse sa place à une autre photo', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await ouvrirJeu(b, 'puzzle');
    for (const n of [1, 2]) {
      await b.toucher(`.jx-pz-photo:nth-child(${n})`);
      await b.page.waitForSelector('.jx-pz-piece');
      await poserPiece(b, (await pieces(b))[0]);
      await retour(b);
    }
    const gardes = async () => (await garde(b, 'puzzle')).gardes.map((j) => j.photo);
    const [recent, ancien] = await gardes();
    await b.toucher('.jx-pz-annuler');
    assert.strictEqual(await b.texte('.jx-question h2'), 'Effacer ce puzzle ?');
    await b.toucher('.jx-garder');
    assert.deepStrictEqual(await gardes(), [recent, ancien]);
    await b.toucher('.jx-pz-annuler');
    await b.toucher('.jx-oui');
    assert.deepStrictEqual(await gardes(), [ancien]);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-pz-photo').length), 6);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-pz-annuler').length), 1);
    await b.toucher('.jx-pz-photo span');
    await b.page.waitForSelector('.jx-pz-piece');
    assert.strictEqual((await garde(b, 'puzzle')).jeu.photo, ancien);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});
