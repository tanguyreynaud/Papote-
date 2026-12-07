// Jeux de la tablette (07/12) : Les paires, Mots mêlés, Solitaire, allumés par la famille (options.jeux).
// Vérifié : rien ne change sans le réglage, « Appeler » reste sur l'accueil, chaque jeu se joue jusqu'au bout sans
// erreur, un envoi passe devant puis la partie reprend, le retour à l'accueil attend 10 minutes, la nuit ferme le jeu.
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
const TOUS = { paires: true, mots: true, solitaire: true };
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

test('jeux allumés : « Jeux » à côté d\'« Appeler », qui reste ; un seul jeu allumé s\'ouvre tout droit', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    assert.ok(await b.visible('#view-home .call-btn'), '« Appeler » reste sur l\'accueil');
    assert.ok(await b.visible('#sos-btn'), '« SOS » reste sur l\'accueil');
    assert.ok(await b.visible('.jeux-btn'), 'bouton « Jeux » affiché');
    // Les deux boutons tiennent côte à côte, en entier, dans la colonne de gauche.
    const boites = await b.page.evaluate(() => ['.call-btn', '.jeux-btn', '.home-left'].map((s) => { const r = document.querySelector('#view-home ' + s).getBoundingClientRect(); return { g: r.left, d: r.right, h: r.top }; }));
    assert.ok(boites[0].g >= boites[2].g && boites[1].d <= boites[2].d, 'aucun bouton ne dépasse');
    assert.ok(Math.abs(boites[0].h - boites[1].h) < 2, 'sur la même ligne');
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    assert.ok(await b.visible('#view-jeux'), 'écran des jeux');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-tuile').length), 3, 'trois jeux au choix');
    await b.toucher('.jx-bas .jx-btn'); // Accueil
    assert.ok(await b.visible('#view-home'), 'retour à l\'accueil');
    // La famille ne garde que le Solitaire : plus d'écran de choix, plus de « Changer de jeu ».
    await b.android('onPosts', avecJeux(vues(8), { solitaire: true }));
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    assert.strictEqual((await etat(b)).ecran, 'solitaire');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-bas .jx-btn').length), 2, 'Accueil et Autre partie');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Les paires : avec les photos de la tablette, jusqu\'à « Bravo » ; une carte retournée ne se perd pas', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await b.toucher('.jeux-btn');
    await b.toucher('[data-jeu=paires]');
    await b.avancer(400);
    const cles = await b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-carte .jx-face')).map((f) => f.style.backgroundImage));
    assert.strictEqual(cles.length, 12, '12 cartes');
    assert.ok(cles.every((c) => /photos\//.test(c)), 'les photos de la famille, pas des dessins');
    assert.strictEqual(new Set(cles).size, 6, '6 paires');
    const carte = (i) => b.page.evaluate((k) => document.querySelectorAll('.jx-carte')[k].click(), i);
    const classe = (i) => b.page.evaluate((k) => document.querySelectorAll('.jx-carte')[k].className, i);
    // Deux cartes différentes : visibles, puis retournées toutes seules.
    const autre = cles.findIndex((c) => c !== cles[0]);
    await carte(0); await carte(autre);
    assert.match(await classe(0), /vue/); assert.match(await classe(autre), /vue/);
    await b.avancer(2600);
    assert.match(await classe(0), /dos/, 'retournée après 2,5 s');
    // Toutes les paires, l'une après l'autre.
    for (const c of new Set(cles)) {
      const [i, j] = cles.map((x, k) => (x === c ? k : -1)).filter((k) => k >= 0);
      await carte(i); await carte(j);
      assert.match(await classe(i), /trouvee/);
    }
    assert.match(await b.texte('.jx-aide'), /Bravo/);
    assert.ok((await etat(b)).fini);
    assert.match(await b.page.evaluate(() => document.querySelector('.jx-autre').className), /plein/, '« Autre partie » mis en avant');
    // Partie finie : « Autre partie » repart sans poser de question.
    await b.toucher('.jx-autre');
    assert.ok(!(await b.visible('.jx-question')));
    assert.ok(!(await etat(b)).fini);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Les paires sans photo dans la tablette : des dessins à la place', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, []);
    await b.toucher('.jeux-btn');
    await b.toucher('[data-jeu=paires]');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte .jx-face svg').length), 12);
    assert.match(await b.texte('.jx-aide'), /même dessin/);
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
    await b.toucher('.jeux-btn');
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

test('Solitaire : 30 parties jouées au hasard, toujours 52 cartes, aucune erreur, au moins une gagnée', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await b.toucher('.jeux-btn');
    await b.toucher('[data-jeu=solitaire]');
    let gagnees = 0;
    for (let graine = 1; graine <= 30; graine++) {
      // Hasard rejouable : la même graine donne la même donne.
      await b.page.evaluate((g) => { let a = g * 7919; Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, graine);
      await b.toucher('.jx-autre');
      if (await b.visible('.jx-question')) await b.toucher('.jx-choix .plein');
      assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-jeu-carte').length), 52, '52 cartes');
      assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-jeu-carte.dos').length), 52 - 7, `7 cartes visibles au départ (graine ${graine})`);
      for (let tour = 0; tour < 60 && !(await etat(b)).fini; tour++) {
        // Mamie touche toutes les cartes visibles, puis le talon.
        await b.page.evaluate(() => {
          document.dispatchEvent(new MouseEvent('mousedown')); // un vrai toucher repousse le retour à l'accueil
          document.querySelectorAll('.jx-jeu-carte:not(.dos)').forEach((c) => c.click());
          document.querySelector('[data-place=talon]').click();
        });
        await b.avancer(600); // les cartes finissent de se ranger seules quand tout est retourné
      }
      await b.avancer(15000);
      await b.page.evaluate(() => document.dispatchEvent(new MouseEvent('mousedown')));
      const fin = await b.page.evaluate(() => ({
        cartes: document.querySelectorAll('.jx-jeu-carte').length,
        uniques: new Set(Array.from(document.querySelectorAll('.jx-jeu-carte')).map((c) => c.getAttribute('data-carte'))).size,
      }));
      assert.deepStrictEqual(fin, { cartes: 52, uniques: 52 }, `graine ${graine} : aucune carte perdue ni en double`);
      if ((await etat(b)).fini) { gagnees++; assert.match(await b.texte('.jx-aide'), /gagné/); }
    }
    assert.ok(gagnees >= 1, `au moins une partie gagnée sur 30 (gagnées : ${gagnees})`);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Solitaire : une carte qui ne peut pas bouger le dit calmement ; « Autre partie » demande avant d\'effacer', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await b.toucher('.jeux-btn');
    await b.toucher('[data-jeu=solitaire]');
    // Une carte cachée d'une colonne (pas celles du talon, en haut à gauche).
    await b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-jeu-carte.dos')).find((c) => c.style.top !== '0px').click());
    assert.match(await b.texte('.jx-aide'), /ne peut pas bouger/);
    await b.avancer(4000);
    assert.match(await b.texte('.jx-aide'), /se range toute seule/, 'le message s\'efface seul');
    await b.toucher('[data-place=talon]');
    assert.ok((await etat(b)).commence);
    const avant = await b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-jeu-carte')).map((c) => c.className + c.style.left + c.style.top).join('|'));
    await b.toucher('.jx-autre');
    assert.ok(await b.visible('.jx-question'), '« Commencer une autre partie ? »');
    await b.toucher('.jx-choix .jx-btn'); // Non, continuer
    assert.ok(!(await b.visible('.jx-question')));
    assert.strictEqual(await b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-jeu-carte')).map((c) => c.className + c.style.left + c.style.top).join('|')), avant, 'la partie n\'a pas bougé');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('pendant un jeu : un envoi passe devant puis la partie reprend, accueil après 10 min, la partie est gardée', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    const posts = vues(8);
    await demarrer(b, posts);
    await b.toucher('.jeux-btn');
    await b.toucher('[data-jeu=solitaire]');
    await b.toucher('[data-place=talon]');
    const photo = () => b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-jeu-carte')).map((c) => c.className + c.style.left + c.style.top).join('|'));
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
    // 9 minutes sans toucher : toujours dans le jeu ; un peu plus de 10 : l'accueil.
    await b.page.evaluate(() => document.dispatchEvent(new MouseEvent('mousedown')));
    await b.avancer(9 * 60000);
    assert.ok(await b.visible('#view-jeux'), 'encore dans le jeu après 9 min');
    await b.avancer(70000);
    assert.ok(await b.visible('#view-home'), 'accueil après 10 min');
    await b.toucher('.jeux-btn');
    assert.strictEqual((await etat(b)).ecran, 'solitaire', '« Jeux » rouvre la partie en cours');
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
    await b.toucher('.jeux-btn');
    await b.toucher('[data-jeu=mots]');
    assert.ok(await b.visible('#view-jeux'));
    await b.avancer(15 * 60000); // 23 h 05 : veille (réglée de 23 h à 7 h dans lot())
    assert.ok(!(await b.visible('#view-jeux')), 'le jeu est fermé pendant la veille');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});
