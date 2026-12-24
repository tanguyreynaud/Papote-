// Jeux de la tablette (07/12) : Les paires, Mots mêlés, allumés par la famille (options.jeux). Puzzle : puzzle.test.js. Solitaire retiré (Tanguy, 09/12 et 24/12).
// Vérifié : rien ne change sans le réglage, « Appeler » reste sur l'accueil, chaque jeu se joue jusqu'au bout sans
// erreur, un envoi passe devant puis la partie reprend, le retour à l'accueil attend 5 minutes, la nuit ferme le jeu.
// Lancement : node --test android/tests/jeux.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');

const PROCHES = {
  faces: {}, birthdays: [],
  people: [
    { uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true },
    { uid: 'paul', name: 'Paul', tel: '0700000000' },
  ],
};
const TOUS = { paires: true, mots: true };
const vues = (n) => Array.from({ length: n }, () => envoi({ seen: true }));
const avecJeux = (posts, jeux = TOUS) => lot(posts, { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux } });

async function erreurs(b) {
  return (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
}
async function demarrer(b, posts, jeux) {
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', jeux === null ? lot(posts) : avecJeux(posts, jeux));
  await b.android('onFamily', PROCHES);
  await b.avancer(2500);
}
// « Loisirs », puis « Jeux » dans le menu (24/12).
async function ouvrirJeux(b) { await b.toucher('.jeux-btn'); await b.toucher('[data-loisir=jeux]'); }
const etat = (b) => b.page.evaluate(() => window.PapoteJeux.etat());

test('sans réglage de la famille : pas de bouton « Jeux », l\'accueil ne change pas', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8), null);
    assert.ok(await b.visible('#view-home .call-btn'), '« Appeler » est là');
    assert.ok(!(await b.visible('.jeux-btn')), 'pas de bouton « Jeux »');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('jeux allumés : « Loisirs » à côté d\'« Appeler », qui reste ; le rami et la belote suivent l\'interrupteur des jeux', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    assert.ok(await b.visible('#view-home .call-btn'), '« Appeler » reste sur l\'accueil');
    assert.ok(await b.visible('#sos-btn'), '« SOS » reste sur l\'accueil');
    assert.ok(await b.visible('.jeux-btn'), 'bouton « Loisirs » affiché');
    assert.strictEqual(await b.texte('.jeux-btn'), 'Loisirs');
    // Les deux boutons tiennent côte à côte, en entier, dans la colonne de gauche.
    const boites = await b.page.evaluate(() => ['.call-btn', '.jeux-btn', '.home-left'].map((s) => { const r = document.querySelector('#view-home ' + s).getBoundingClientRect(); return { g: r.left, d: r.right, h: r.top }; }));
    assert.ok(boites[0].g >= boites[2].g && boites[1].d <= boites[2].d, 'aucun bouton ne dépasse');
    assert.ok(Math.abs(boites[0].h - boites[1].h) < 2, 'sur la même ligne');
    await ouvrirJeux(b);
    await b.avancer(400);
    assert.ok(await b.visible('#view-jeux'), 'écran des jeux');
    assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('.jx-tuile')].map((t) => t.getAttribute('data-jeu'))), ['rami', 'belote', 'jetons', 'puzzle', 'paires', 'mots'], 'six jeux au choix, les cartes en premier');
    await b.toucher('.jx-bas .jx-btn'); // Accueil
    assert.ok(await b.visible('#view-home'), 'retour à l\'accueil');
    // Vieux réglage (Mots mêlés seuls et un « solitaire » resté en base) : les autres jeux viennent avec, le solitaire ne revient pas.
    await b.android('onPosts', avecJeux(vues(8), { mots: true, solitaire: true }));
    await ouvrirJeux(b);
    await b.avancer(400);
    assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('.jx-tuile')].map((t) => t.getAttribute('data-jeu'))), ['rami', 'belote', 'jetons', 'puzzle', 'mots']);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Les paires : avec les photos de la tablette, jusqu\'à « Bravo » ; une carte retournée ne se perd pas', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=paires]');
    await b.avancer(400);
    const cles = await b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-carte .jx-face')).map((f) => f.style.backgroundImage));
    assert.strictEqual(cles.length, 12, '12 cartes');
    assert.ok(cles.every((c) => /photos\//.test(c)), 'les photos de la famille, pas des dessins');
    assert.strictEqual(new Set(cles).size, 6, '6 paires');
    const carte = (i) => b.page.evaluate((k) => document.querySelectorAll('.jx-carte')[k].click(), i);
    const classe = (i) => b.page.evaluate((k) => document.querySelectorAll('.jx-carte')[k].className, i);
    // Deux cartes différentes : visibles, puis retournées toutes seules.
    assert.ok(!(await b.visible('.jx-autre')), 'pas d\'« Autre partie » pendant la partie');
    const autre = cles.findIndex((c) => c !== cles[0]);
    await carte(0); await carte(autre);
    assert.match(await classe(0), /vue/); assert.match(await classe(autre), /vue/);
    await b.avancer(600);
    assert.match(await classe(0), /vue/, 'encore visible après une demi-seconde');
    await b.avancer(500);
    assert.match(await classe(0), /dos/, 'retournée après 1 s');
    // Toutes les paires, l'une après l'autre.
    for (const c of new Set(cles)) {
      const [i, j] = cles.map((x, k) => (x === c ? k : -1)).filter((k) => k >= 0);
      await carte(i); await carte(j);
      assert.match(await classe(i), /trouvee/);
    }
    assert.match(await b.texte('.jx-aide'), /Bravo/);
    assert.ok((await etat(b)).fini);
    assert.ok(await b.visible('.jx-autre'), '« Autre partie » arrive à la fin');
    assert.match(await b.page.evaluate(() => document.querySelector('.jx-autre').className), /plein/, '« Autre partie » mis en avant');
    await b.toucher('.jx-autre');
    assert.ok(!(await etat(b)).fini);
    assert.ok(!(await b.visible('.jx-autre')), 'nouvelle partie : le bouton repart');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('consignes courtes : une seule ligne en haut, sur chaque écran des jeux', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    for (const quoi of [null, 'paires', 'mots']) {
      if (quoi) { await b.toucher('[data-jeu=' + quoi + ']'); await b.avancer(400); }
      const { texte, lignes } = await b.page.evaluate(() => { const e = document.querySelector('.jx-aide'); return { texte: e.textContent, lignes: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) }; });
      assert.ok(texte.length <= 36, `« ${texte} » : quelques mots`);
      // Menu des jeux : rien d'écrit en haut (Tanguy 23/12 : « le texte gris pour expliquer est inutile »).
      if (!quoi) { assert.strictEqual(texte, ''); continue; }
      assert.strictEqual(lignes, 1, `« ${texte} » tient sur une ligne`);
      if (quoi === 'mots') {
        // La consigne suit le doigt : première lettre, puis dernière.
        assert.strictEqual(texte, 'Touchez la première lettre d’un mot');
        await b.page.evaluate(() => document.querySelectorAll('.jx-case')[0].click());
        assert.strictEqual(await b.texte('.jx-aide'), 'Puis touchez sa dernière lettre');
        await b.page.evaluate(() => document.querySelectorAll('.jx-case')[0].click());
        assert.strictEqual(await b.texte('.jx-aide'), 'Touchez la première lettre d’un mot');
      }
      if (quoi) await b.toucher('.jx-bas .jx-btn:nth-child(2)'); // Changer de jeu
    }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Les paires sans photo dans la tablette : des dessins à la place', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, []);
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=paires]');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte .jx-face svg').length), 12);
    assert.strictEqual(await b.texte('.jx-aide'), 'Trouvez deux dessins pareils');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Où est chaque mot de la liste dans la grille (de gauche à droite, de haut en bas, en biais) ?
function trouver(lettres, cols, mot) {
  const rangs = lettres.length / cols;
  for (let r = 0; r < rangs; r++) for (let c = 0; c < cols; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1]]) {
    const fr = r + dr * (mot.length - 1), fc = c + dc * (mot.length - 1);
    if (fr >= rangs || fc >= cols) continue;
    let ok = true;
    for (let k = 0; k < mot.length && ok; k++) ok = lettres[(r + dr * k) * cols + c + dc * k] === mot[k];
    if (ok) return [r * cols + c, fr * cols + fc];
  }
  return null;
}

test('Mots mêlés : 20 grilles de suite, chaque mot de la liste est dans la grille et se trouve en deux touchers', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=mots]');
    for (let partie = 0; partie < 20; partie++) {
      const { lettres, mots } = await b.page.evaluate(() => ({
        lettres: Array.from(document.querySelectorAll('.jx-case')).map((c) => c.textContent),
        mots: Array.from(document.querySelectorAll('.jx-mot-a-trouver')).map((m) => m.textContent),
      }));
      assert.strictEqual(lettres.length, 63, 'grille de 9 sur 7');
      assert.ok(mots.length >= 5, `au moins 5 mots (partie ${partie})`);
      const caseI = (i) => b.page.evaluate((k) => document.querySelectorAll('.jx-case')[k].click(), i);
      if (partie === 0) {
        // Un toucher à côté ne casse rien : la lettre touchée devient la première lettre.
        await caseI(0); await caseI(62);
        assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-case.debut').length), 1);
        await caseI(62); // la même lettre : plus rien de choisi
        assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-case.debut').length), 0);
      }
      for (const [n, mot] of mots.entries()) {
        const ou = trouver(lettres, 9, mot);
        assert.ok(ou, `« ${mot} » est dans la grille (partie ${partie})`);
        // Un mot sur deux touché de la fin vers le début : les deux sens marchent.
        if (n % 2) { await caseI(ou[1]); await caseI(ou[0]); } else { await caseI(ou[0]); await caseI(ou[1]); }
      }
      assert.match(await b.texte('.jx-aide'), /Bravo/, `partie ${partie} finie`);
      assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-mot-a-trouver.trouve').length), mots.length);
      await b.toucher('.jx-autre');
    }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('pendant un jeu : un envoi passe devant puis la partie reprend, accueil après 5 min, la partie est gardée', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    const posts = vues(8);
    await demarrer(b, posts);
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=mots]');
    await b.page.evaluate(() => document.querySelectorAll('.jx-case')[0].click()); // une première lettre choisie
    const photo = () => b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-case')).map((c) => c.className.replace(' jx-signe', '') + c.textContent).join('|'));
    const avant = await photo();
    // Un message arrive : il s'affiche par-dessus le jeu.
    posts.unshift(envoi({ type: 'message', image: null, text: 'Coucou Mamie' }));
    await b.android('onPosts', avecJeux(posts));
    await b.avancer(3000);
    assert.ok(await b.visible('#overlay'), 'l\'envoi est affiché');
    assert.match(await b.texte('#overlay-text'), /Coucou Mamie/);
    await b.toucher('#overlay-close');
    await b.avancer(1000);
    assert.ok(await b.visible('#view-jeux'), 'le jeu est toujours là');
    assert.strictEqual(await photo(), avant, 'la partie n\'a pas bougé');
    // 4 minutes sans toucher : toujours dans le jeu ; un peu plus de 5 : l'accueil (Tanguy, 09/12).
    await b.page.evaluate(() => document.dispatchEvent(new MouseEvent('mousedown')));
    await b.avancer(4 * 60000);
    assert.ok(await b.visible('#view-jeux'), 'encore dans le jeu après 4 min');
    await b.avancer(70000);
    assert.ok(await b.visible('#view-home'), 'accueil après 5 min');
    await b.toucher('.jeux-btn');
    assert.strictEqual((await etat(b)).ecran, 'mots', '« Jeux » rouvre la partie en cours');
    assert.strictEqual(await photo(), avant);
    // La famille éteint les jeux pendant la partie : rien ne bouge ; au retour à l'accueil, le bouton s'en va.
    await b.android('onPosts', lot(posts));
    assert.ok(await b.visible('#view-jeux'), 'la partie continue');
    await b.toucher('.jx-bas .jx-btn');
    await b.android('onPosts', lot(posts));
    assert.ok(!(await b.visible('.jeux-btn')), 'plus de bouton « Jeux »');
    assert.ok(await b.visible('#view-home .call-btn'), '« Appeler » toujours là');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('la nuit : la veille ferme le jeu et revient à l\'accueil', async () => {
  const b = await ouvrir('2026-10-26T22:50:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=mots]');
    assert.ok(await b.visible('#view-jeux'));
    await b.avancer(15 * 60000); // 23 h 05 : veille (réglée de 23 h à 7 h dans lot())
    assert.ok(!(await b.visible('#view-jeux')), 'le jeu est fermé pendant la veille');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Les paires : une photo supprimée par la famille ne reste pas dans la partie commencée (relecture du 24/12)', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  const images = () => b.page.evaluate(() => Array.from(document.querySelectorAll('#view-jeux .jx-face')).map((f) => f.style.backgroundImage));
  try {
    const photos = vues(6);
    await demarrer(b, photos, { paires: true });
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=paires]');
    await b.avancer(400);
    await b.toucher('.jx-carte');
    await b.avancer(400);
    const avant = await images();
    await b.toucher('.jx-bas .jx-btn');
    await b.android('onPosts', avecJeux(photos, { paires: true }));
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    assert.deepStrictEqual(await images(), avant, 'mêmes photos : la partie reprend');
    await b.toucher('.jx-bas .jx-btn');
    await b.android('onPosts', avecJeux(photos.slice(1), { paires: true }));
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    assert.strictEqual((await images()).length, 12, 'une nouvelle partie est ouverte');
    assert.ok(!(await images()).some((i) => i.includes(photos[0].image)), 'photo supprimée : nouvelle partie sans elle');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// ---------- Rami contre l'ordinateur (23/12) ----------
const cartesMain = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-carte-main')].map((e) => e.getAttribute('data-carte')));
const etatRami = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.jeux')).parties.rami.s);

test('Rami : prendre, jeter, puis l\'ordinateur joue ; chaque toucher a un effet, consignes d\'une ligne', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=rami]');
    await b.avancer(400);
    assert.strictEqual(await b.texte('.jx-aide'), 'Prenez une carte');
    assert.strictEqual((await cartesMain(b)).length, 13);
    // Toucher une carte avant d'avoir pioché : on le dit, rien ne bouge.
    await b.toucher('.jx-carte-main');
    assert.strictEqual(await b.texte('.jx-aide'), 'Prenez d’abord une carte');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte-main.choisie').length), 0);
    await b.toucher('[data-rami=pioche]');
    assert.strictEqual((await cartesMain(b)).length, 14);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte-main.nouvelle').length), 1, 'la carte prise est entourée');
    assert.ok(!(await b.visible('.jx-jeter')) && !(await b.visible('.jx-poser')));
    // Une carte choisie : elle monte et « Jeter » arrive ; deux : plus rien ; trois : « Poser ».
    const ids = await cartesMain(b);
    await b.toucher(`[data-carte="${ids[0]}"]`);
    assert.ok(await b.visible('.jx-jeter'));
    await b.toucher(`[data-carte="${ids[1]}"]`);
    assert.ok(!(await b.visible('.jx-jeter')) && !(await b.visible('.jx-poser')));
    assert.strictEqual(await b.texte('.jx-aide'), 'Il faut au moins 3 cartes pour poser');
    await b.toucher(`[data-carte="${ids[2]}"]`);
    assert.ok(await b.visible('.jx-poser'));
    // On enlève deux cartes (second toucher) et on jette la première.
    await b.toucher(`[data-carte="${ids[1]}"]`);
    await b.toucher(`[data-carte="${ids[2]}"]`);
    await b.toucher('.jx-jeter');
    assert.strictEqual((await cartesMain(b)).length, 13);
    assert.strictEqual(await b.texte('.jx-aide'), 'L’ordinateur joue…');
    assert.strictEqual((await etatRami(b)).tour, 1);
    await b.avancer(1500);
    assert.match(await b.texte('.jx-aide'), /^L’ordinateur a (jeté|posé, puis jeté) /);
    assert.strictEqual((await etatRami(b)).tour, 0, 'à Mamie de nouveau');
    await b.avancer(4000);
    assert.strictEqual(await b.texte('.jx-aide'), 'Prenez une carte');
    // Toutes les consignes tiennent sur une ligne.
    const lignes = await b.page.evaluate(() => { const e = document.querySelector('.jx-aide'); return Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)); });
    assert.strictEqual(lignes, 1);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Rami : poser sans les 51 points est refusé sans rien perdre ; la partie est gardée si Papote se relance', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=rami]');
    await b.avancer(400);
    // Une main préparée : trois 2 (6 points) et d'autres cartes.
    await b.page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem('papote.jeux'));
      const s = g.parties.rami.s;
      s.mains[0] = [{ id: 900, v: 2, c: 'P' }, { id: 901, v: 2, c: 'C' }, { id: 902, v: 2, c: 'K' }, { id: 903, v: 9, c: 'T' }].concat(s.mains[0].slice(4));
      localStorage.setItem('papote.jeux', JSON.stringify(g));
    });
    await b.page.reload();
    await demarrer(b, vues(8));
    await b.avancer(6000);
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    assert.strictEqual((await etat(b)).ecran, 'rami', 'la partie en cours se rouvre');
    await b.toucher('[data-rami=pioche]');
    for (const id of ['900', '901', '902']) await b.toucher(`[data-carte="${id}"]`);
    await b.toucher('.jx-poser');
    assert.strictEqual(await b.texte('.jx-aide'), 'Il faut 51 points (vous en avez 6)');
    assert.strictEqual((await cartesMain(b)).length, 14, 'aucune carte perdue');
    assert.strictEqual((await etatRami(b)).table.length, 0);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Rami : « Aide-moi » montre un coup sans le jouer, et l\'ordinateur joue en facile', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=rami]');
    await b.avancer(400);
    await b.page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem('papote.jeux'));
      const s = g.parties.rami.s;
      // Trois rois et une suite de trèfle (67 points) : de quoi poser la première fois.
      const prepa = [[13, 'P'], [13, 'C'], [13, 'K'], [8, 'T'], [9, 'T'], [10, 'T'], [11, 'T']].map(([v, c], i) => ({ id: 900 + i, v, c }));
      // Le reste de la main est fixé aussi (cartes qui ne vont avec rien) : le conseil ne dépend pas de la donne.
      const seules = [[2, 'P'], [6, 'P'], [5, 'C'], [9, 'C'], [7, 'K'], [4, 'T']].map(([v, c], i) => ({ id: 950 + i, v, c }));
      s.mains[0] = prepa.concat(seules);
      localStorage.setItem('papote.jeux', JSON.stringify(g));
    });
    await b.page.reload();
    await demarrer(b, vues(8));
    await b.avancer(6000);
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    assert.ok(await b.visible('.jx-aide-moi'), '« Aide-moi » est là pendant son tour');
    await b.toucher('.jx-aide-moi');
    assert.match(await b.texte('.jx-aide'), /^(La carte jetée vous sert|Prenez une carte dans la pioche)/);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-conseil').length), 1, 'une pile entourée');
    await b.toucher('[data-rami=pioche]');
    await b.toucher('.jx-aide-moi');
    assert.strictEqual(await b.texte('.jx-aide'), 'Ces cartes se posent : touchez « Poser »');
    const levees = await b.page.evaluate(() => [...document.querySelectorAll('.jx-carte-main.choisie')].map((e) => +e.getAttribute('data-carte')).sort());
    assert.ok([900, 901, 902, 903, 904, 905, 906].every((id) => levees.includes(id)), 'les 7 cartes sont levées');
    assert.strictEqual((await etatRami(b)).table.length, 0, 'rien n\'est posé à sa place');
    await b.toucher('.jx-poser');
    assert.ok((await etatRami(b)).table.length >= 2, 'Mamie pose elle-même');
    // Pendant le tour de l'ordinateur, pas d'« Aide-moi ».
    const reste = await cartesMain(b);
    await b.toucher(`[data-carte="${reste[0]}"]`);
    await b.toucher('.jx-jeter');
    assert.ok(!(await b.visible('.jx-aide-moi')));
    await b.avancer(1500);
    assert.ok(await b.visible('.jx-aide-moi'));
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// ---------- Rami à jetons contre l'ordinateur (23/12, version simple) ----------
const mainJetons = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-main .jx-carte-main')].map((e) => e.getAttribute('data-jeton')));
const etatJetons = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.jeux')).parties.jetons.s);
async function preparerJetons(b, prepa) {
  await demarrer(b, vues(8));
  await ouvrirJeux(b);
  await b.toucher('[data-jeu=jetons]');
  await b.avancer(400);
  await b.page.evaluate((prepa) => {
    const g = JSON.parse(localStorage.getItem('papote.jeux'));
    const s = g.parties.jetons.s;
    // Le reste de la main ne va avec rien : le conseil ne dépend pas de la donne.
    const seuls = [[5, 'B'], [9, 'B'], [8, 'R'], [12, 'R'], [13, 'V'], [7, 'V'], [1, 'N'], [4, 'N']];
    s.mains[0] = prepa.concat(seuls).slice(0, 14).map(([v, c], i) => ({ id: 900 + i, v, c }));
    localStorage.setItem('papote.jeux', JSON.stringify(g));
  }, prepa);
  await b.page.reload();
  await demarrer(b, vues(8));
  await b.avancer(6000);
  await b.toucher('.jeux-btn');
  await b.avancer(400);
}

test('Rami à jetons : moins de 30 points refusé sans rien perdre ; « Aide-moi » lève les jetons, Mamie pose, « J\'ai fini », l\'ordinateur joue ; partie gardée', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    // Trois 2 (6 points) et trois 11 (33 points).
    await preparerJetons(b, [[2, 'B'], [2, 'R'], [2, 'V'], [11, 'B'], [11, 'R'], [11, 'N']]);
    assert.strictEqual((await etat(b)).ecran, 'jetons', 'la partie en cours se rouvre');
    assert.strictEqual(await b.texte('.jx-finir'), 'Piocher');
    assert.ok(!(await b.visible('.jx-poser')), '« Poser » attend 3 jetons');
    for (const id of ['900', '901', '902']) await b.toucher(`[data-jeton="${id}"]`);
    assert.ok(await b.visible('.jx-poser'));
    assert.ok(!(await b.visible('.jx-finir')), 'un seul bouton bleu à la fois');
    await b.toucher('.jx-poser');
    assert.strictEqual(await b.texte('.jx-aide'), 'Il faut 30 points (vous en avez 6)');
    assert.strictEqual((await mainJetons(b)).length, 14, 'aucun jeton perdu');
    for (const id of ['900', '901', '902']) await b.toucher(`[data-jeton="${id}"]`);
    await b.toucher('.jx-aide-moi');
    assert.strictEqual(await b.texte('.jx-aide'), 'Ces jetons se posent : touchez « Poser »');
    const levees = await b.page.evaluate(() => [...document.querySelectorAll('.jx-carte-main.choisie')].map((e) => +e.getAttribute('data-jeton')));
    assert.ok([903, 904, 905].every((id) => levees.includes(id)), 'les trois 11 sont levés');
    assert.strictEqual((await etatJetons(b)).table.length, 0, 'rien n\'est posé à sa place');
    await b.toucher('.jx-poser');
    assert.ok((await etatJetons(b)).table.length >= 1, 'Mamie pose elle-même');
    assert.strictEqual(await b.texte('.jx-finir'), 'J’ai fini', 'après avoir posé, on finit son tour sans piocher');
    const avant = (await mainJetons(b)).length;
    await b.toucher('.jx-finir');
    assert.strictEqual((await mainJetons(b)).length, avant, 'pas de jeton pioché');
    assert.strictEqual(await b.texte('.jx-aide'), 'L’ordinateur joue…');
    assert.ok(!(await b.visible('.jx-aide-moi')), 'pas d\'« Aide-moi » pendant le tour de l\'ordinateur');
    await b.avancer(1600);
    assert.ok(await b.visible('.jx-aide-moi'));
    assert.match(await b.texte('.jx-aide'), /^L’ordinateur a (pioché|posé des jetons)$/);
    assert.strictEqual((await etatJetons(b)).tour, 0);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Rami à jetons : une partie entière en suivant « Aide-moi », jusqu\'à « Autre partie », sans erreur', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=jetons]');
    await b.avancer(400);
    let fini = false;
    for (let i = 0; i < 500 && !fini; i++) {
      if (await b.visible('.jx-autre')) { fini = true; break; }
      if (!(await b.visible('.jx-aide-moi'))) { await b.avancer(1600); continue; }
      await b.toucher('.jx-aide-moi');
      const t = await b.texte('.jx-aide');
      if (/Poser/.test(t)) await b.toucher('.jx-poser');
      else if (/entourée/.test(t)) await b.toucher('.jx-combi.jx-conseil');
      else await b.toucher('.jx-finir');
      assert.ok((await b.texte('.jx-aide')).length <= 36, 'consigne d\'une ligne');
    }
    assert.ok(fini, 'la partie va jusqu\'au bout');
    assert.match(await b.texte('.jx-aide'), /Bravo|gagne|fini/);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// ---------- Belote avec l'ordinateur (23/12) ----------
test('Belote : choisir l\'atout, jouer une donne entière jusqu\'au résultat ; une carte interdite est refusée en le disant', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=belote]');
    await b.avancer(400);
    let refusVu = false, fin = '';
    for (let i = 0; i < 300 && !fin; i++) {
      const e = await b.page.evaluate(() => ({
        prendre: !!document.querySelector('[data-prendre]'),
        permise: (document.querySelector('.jx-bel-main .jx-carte-main:not(.interdite)') || { getAttribute: () => null }).getAttribute('data-carte'),
        interdite: (document.querySelector('.jx-bel-main .jx-carte-main.interdite') || { getAttribute: () => null }).getAttribute('data-carte'),
        aide: document.querySelector('.jx-aide').textContent,
        autre: !!document.querySelector('.jx-autre:not([hidden])'),
      }));
      if (e.autre) { fin = e.aide; break; }
      if (e.prendre) { await b.toucher('[data-prendre]'); continue; }
      if (/^À vous/.test(e.aide) && e.permise) {
        if (e.interdite && !refusVu) {
          await b.toucher(`.jx-bel-main [data-carte="${e.interdite}"]`);
          assert.match(await b.texte('.jx-aide'), /^Il faut /, 'la raison du refus est dite');
          refusVu = true;
        }
        await b.toucher(`.jx-bel-main [data-carte="${e.permise}"]`);
        continue;
      }
      await b.avancer(1000);
    }
    assert.match(fin, /^(Bravo|L’autre équipe a fait)/, 'la donne se termine par une phrase simple : ' + fin);
    assert.ok(!/perdu/i.test(fin), 'jamais « perdu »');
    assert.strictEqual((await etat(b)).fini, true);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});
