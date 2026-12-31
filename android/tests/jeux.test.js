// Jeux de la tablette (07/12) : Les paires, Mots mêlés, allumés par la famille (options.jeux). Puzzle : puzzle.test.js. Solitaire retiré (Tanguy, 09/12 et 24/12).
// Vérifié : rien ne change sans le réglage, « Appeler » reste sur l'accueil, chaque jeu se joue jusqu'au bout sans
// erreur, un envoi passe devant puis la partie reprend, le retour à l'accueil attend 5 minutes, la nuit ferme le jeu.
// Lancement : node --test android/tests/jeux.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi, ORIGIN } = require('./banc');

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
// Jeux à niveaux (24/12) : le jeu, puis son niveau.
async function ouvrirNiveau(b, jeu, niveau = 'classique') { await b.toucher(`[data-jeu=${jeu}]`); await b.toucher(`[data-niveau=${niveau}]`); }
const retour = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-bas .jx-btn')].find((e) => e.textContent === 'Retour').click());
// Des photos vraiment différentes (24 cases au hasard, rejouables), envoyées chacune un jour différent ; « meme » : la même scène.
async function photosVraies(b) {
  await b.page.route('**/photos/vraie-*', (route) => {
    let s = +/vraie-(\d+)/.exec(route.request().url())[1] * 7919 + 13;
    let h = '';
    for (let i = 0; i < 64; i++) { s = (s * 16807) % 2147483647; h += `<rect x="${(i % 8) * 50}" y="${Math.floor(i / 8) * 40}" width="50" height="40" fill="${s % 2 ? '#fff' : '#246'}"/>`; }
    route.fulfill({ body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="320">${h}</svg>`, contentType: 'image/svg+xml' });
  });
}
const vraies = (n, memeJour) => Array.from({ length: n }, (_, i) => envoi({ seen: true, image: `${ORIGIN}/photos/vraie-${i}.svg`, createdAt: Date.parse('2026-10-25T09:00:00+01:00') - (memeJour ? i * 60000 : i * 86400000) }));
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
    assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('.jx-tuile')].map((t) => t.getAttribute('data-jeu'))), ['rami', 'belote', 'jetons', 'puzzle', 'paires', 'mots', 'dames', 'dominos'], 'les jeux au choix, les cartes en premier');
    await b.toucher('.jx-accueil'); // Accueil
    assert.ok(await b.visible('#view-home'), 'retour à l\'accueil');
    // Vieux réglage (Mots mêlés seuls et un « solitaire » resté en base) : les autres jeux viennent avec, le solitaire ne revient pas.
    await b.android('onPosts', avecJeux(vues(8), { mots: true, solitaire: true }));
    await ouvrirJeux(b);
    await b.avancer(400);
    assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('.jx-tuile')].map((t) => t.getAttribute('data-jeu'))), ['rami', 'belote', 'jetons', 'puzzle', 'mots', 'dames', 'dominos']);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Les paires : avec les photos de la tablette, jusqu\'à la dernière ; une carte retournée ne se perd pas', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await photosVraies(b);
    await demarrer(b, vraies(12));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'paires');
    await b.avancer(400);
    const cles = await b.page.evaluate(() => Array.from(document.querySelectorAll('.jx-carte .jx-face')).map((f) => f.style.backgroundImage));
    assert.strictEqual(cles.length, 18, '18 cartes');
    assert.ok(cles.every((c) => /photos\//.test(c)), 'les photos de la famille, pas des dessins');
    assert.strictEqual(new Set(cles).size, 9, '9 paires');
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
    assert.strictEqual(await b.texte('.jx-aide'), 'Tout est trouvé en 10 coups');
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
      if (quoi) { await ouvrirNiveau(b, quoi); await b.avancer(400); }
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
      if (quoi) for (const de of ['Retour au choix du niveau', 'puis au menu des jeux']) await b.page.evaluate((x) => [...document.querySelectorAll('.jx-bas .jx-btn')].find((e) => e.textContent === 'Retour').click(), de);
    }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('regard neuf (24/12) : les noms des jeux alignés, aucun choix poussé à la belote, le bouton bleu à droite au rami à jetons', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.avancer(900);
    // L'entrée des tuiles suit la vraie heure, pas l'horloge du banc : finie avant de mesurer.
    await b.page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } }));
    const noms = await b.page.evaluate(() => [...document.querySelectorAll('.jx-tuile .jx-nom')].map((e) => Math.round(e.getBoundingClientRect().top)));
    assert.strictEqual(new Set(noms.slice(0, 4)).size, 1, noms.join(' '));
    assert.strictEqual(new Set(noms.slice(4)).size, 1, noms.join(' '));
    await ouvrirNiveau(b, 'belote');
    for (let i = 0; i < 20 && !(await b.visible('[data-prendre]')); i++) await b.avancer(500);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-bel-choix .plein').length), 0, '« Prendre » et « Passer » se valent');
    await retour(b);
    await retour(b);
    await ouvrirNiveau(b, 'jetons');
    await b.avancer(3000);
    const droite = await b.page.evaluate(() => document.querySelector('.jx-bas').getBoundingClientRect().right - document.querySelector('.jx-finir').getBoundingClientRect().right);
    assert.ok(Math.abs(droite) < 2, '« Piocher » tout à droite : ' + droite);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

const faces = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-face')].map((f) => /url\("?(.*?)"?\)/.exec(f.style.backgroundImage)[1]));
test('Les paires : sans assez de photos, de belles images de la tablette complètent ; toutes se chargent et diffèrent', async () => {
  for (const [nb, attendues] of [[0, 0], [5, 5]]) {
    const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
    try {
      await photosVraies(b);
      await demarrer(b, vraies(nb));
      await b.patienter(2000);
      await ouvrirJeux(b);
      await ouvrirNiveau(b, 'paires', 'expert');
      const f = await faces(b);
      assert.strictEqual(new Set(f).size, 18);
      assert.strictEqual(new Set(f.filter((x) => /photos\//.test(x))).size, attendues, 'toutes les photos de la famille y sont');
      const chargees = await b.page.evaluate((l) => Promise.all(l.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth > 200); i.onerror = () => r(false); i.src = u; }))), [...new Set(f)]);
      assert.ok(chargees.every(Boolean));
      assert.strictEqual(await b.texte('.jx-aide'), 'Trouvez deux photos pareilles');
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  }
});

test('Les paires : jamais deux photos de la même scène, et une photo effacée depuis est remplacée des deux côtés', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await photosVraies(b);
    // La photo 3 envoyée quatre fois, d'autres jours, et neuf vraies photos différentes.
    const posts = vraies(9).concat([1, 2, 3].map((k) => envoi({ seen: true, image: `${ORIGIN}/photos/vraie-3.svg?autre=${k}`, createdAt: Date.parse('2026-09-0' + k + 'T09:00:00+01:00') })));
    await demarrer(b, posts);
    await b.patienter(8000);
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'paires', 'releve');
    const f = await faces(b);
    assert.strictEqual(new Set(f.filter((x) => /vraie-3/.test(x))).size, 1, 'une seule fois la même scène');
    assert.strictEqual(new Set(f.filter((x) => /photos\//.test(x))).size, 9);
    // Une partie commencée ; entre-temps une photo disparaît de la tablette.
    await b.page.evaluate(() => { const l = [...document.querySelectorAll('.jx-carte')]; const g = l.map((c) => c.querySelector('.jx-face').style.backgroundImage); l[0].click(); l[g.indexOf(g[0], 1)].click(); });
    await retour(b);
    await b.page.route('**/photos/vraie-5*', (route) => route.abort());
    await b.page.reload();
    await b.toucher('[data-niveau=releve]').catch(() => {});
    await demarrer(b, posts);
    await b.toucher('.jeux-btn');
    if (await b.visible('[data-loisir=jeux]')) { await b.toucher('[data-loisir=jeux]'); await b.toucher('[data-jeu=paires]'); await b.toucher('[data-niveau=releve]'); }
    await b.patienter(1500);
    const apres = await faces(b);
    assert.ok(!apres.some((x) => /vraie-5/.test(x)));
    assert.strictEqual(new Set(apres).size, 12);
    for (const u of new Set(apres)) assert.strictEqual(apres.filter((x) => x === u).length, 2);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte.trouvee').length), 2);
  } finally { await b.fermer(); }
});

// Où est chaque mot de la liste dans la grille (les huit directions) ?
function trouver(lettres, cols, mot, sens) {
  const rangs = lettres.length / cols;
  for (let r = 0; r < rangs; r++) for (let c = 0; c < cols; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]].slice(0, sens)) {
    const fr = r + dr * (mot.length - 1), fc = c + dc * (mot.length - 1);
    if (fr >= rangs || fc >= cols || fr < 0 || fc < 0) continue;
    let ok = true;
    for (let k = 0; k < mot.length && ok; k++) ok = lettres[(r + dr * k) * cols + c + dc * k] === mot[k];
    if (ok) return [r * cols + c, fr * cols + fc];
  }
  return null;
}

test('Mots mêlés : 8 grilles de suite à chaque niveau, chaque mot de la liste se trouve en deux touchers', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=mots]');
    assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('.lz-nom')].map((e) => e.textContent)), ['Classique', 'Relevé', 'Expert'], 'aucun niveau « facile »');
    // Du premier au dernier : plus de lettres, plus de mots, puis en biais, puis à l'envers.
    for (const [niveau, cols, rangs, nb, sens] of [['classique', 11, 8, 8, 2], ['releve', 13, 9, 11, 4], ['expert', 15, 10, 14, 8]]) {
      await b.toucher(`[data-niveau=${niveau}]`);
      for (let partie = 0; partie < 8; partie++) {
        const { lettres, mots, deborde } = await b.page.evaluate(() => ({
          lettres: Array.from(document.querySelectorAll('.jx-case')).map((c) => c.textContent),
          mots: Array.from(document.querySelectorAll('.jx-mot-a-trouver')).map((m) => m.textContent),
          deborde: (() => {
            document.getAnimations().forEach((x) => { try { x.finish(); } catch (_) { /* sans fin */ } });
            const c = document.querySelector('.jx-corps').getBoundingClientRect();
            const boites = [...document.querySelectorAll('.jx-mot-a-trouver')].map((m) => { const r = document.createRange(); m.classList.add('trouve'); r.selectNodeContents(m); const t = r.getBoundingClientRect(); m.classList.remove('trouve'); return [m.textContent, t]; });
            const derniere = [...document.querySelectorAll('.jx-case')].pop().getBoundingClientRect();
            const mauvais = boites.filter(([, t]) => t.bottom > c.bottom + 2 || t.right > c.right + 1).map((x) => x[0]);
            for (const [m, t] of boites) for (const [n, u] of boites) if (m !== n && t.left < u.left && t.right + 20 > u.left && Math.abs(t.top - u.top) < 10) mauvais.push(m + ' touche ' + n);
            return derniere.bottom > c.bottom + 1 ? ['la grille'] : mauvais;
          })(),
        }));
        assert.strictEqual(lettres.length, cols * rangs, `grille de ${cols} sur ${rangs}`);
        assert.ok(mots.length >= nb - 1, `${niveau} : ${mots.length} mots (partie ${partie})`);
        assert.deepStrictEqual(deborde, [], 'tout tient dans l\'écran');
        const caseI = (i) => b.page.evaluate((k) => document.querySelectorAll('.jx-case')[k].click(), i);
        if (partie === 0) {
          // Un toucher à côté ne casse rien : la lettre touchée devient la première lettre.
          await caseI(0); await caseI(cols + 2);
          assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-case.debut').length), 1);
          await caseI(cols + 2); // la même lettre : plus rien de choisi
          assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-case.debut').length), 0);
        }
        for (const [n, mot] of mots.entries()) {
          const ou = trouver(lettres, cols, mot, sens);
          assert.ok(ou, `« ${mot} » est dans la grille (${niveau}, partie ${partie})`);
          // Un mot sur deux touché de la fin vers le début : les deux sens marchent.
          if (n % 2) { await caseI(ou[1]); await caseI(ou[0]); } else { await caseI(ou[0]); await caseI(ou[1]); }
        }
        const reste = /^Il reste un mot caché de (\d) lettres$/.exec(await b.texte('.jx-aide'));
        assert.ok(reste, `partie ${partie} finie`);
        if (partie === 0 && niveau === 'classique') { await b.avancer(1800); assert.ok(!(await b.visible('.an-fete')), 'la fête attend le mot caché'); }
        // Le mot caché : « Aide-moi » deux fois montre son début et sa fin, sans l'écrire dans la liste.
        await b.toucher('.jx-aide-moi');
        assert.strictEqual(await b.texte('.jx-aide'), 'Le mot caché commence ici');
        await b.toucher('.jx-aide-moi');
        await b.toucher('.jx-case.indice');
        const cache = /^Le mot caché était ([A-Z]+)$/.exec(await b.texte('.jx-aide'))[1];
        assert.ok(cache.length === +reste[1] && !mots.includes(cache), cache);
        if (partie === 0) assert.ok(await b.visible('.an-fete'), 'mot caché trouvé : la fête');
        assert.ok(!(await b.visible('.jx-aide-moi')), 'plus rien à chercher');
        assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-mot-a-trouver.trouve').length), mots.length);
        await b.toucher('.jx-autre');
      }
      await b.toucher('.jx-bas .jx-btn'); // Retour
      assert.strictEqual(await b.texte(`[data-niveau=${niveau}] .lz-compte`), '8 grilles');
    }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('« Aide-moi » : la jumelle, puis une paire ; une partie aidée ne fait pas de record ; le début d\'un mot ; thèmes tous différents', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(4));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'paires');
    await b.toucher('.jx-carte');
    await b.toucher('.jx-aide-moi');
    assert.strictEqual(await b.texte('.jx-aide'), 'La même photo est ici');
    await b.toucher('.jx-carte.indice');
    assert.strictEqual(await b.texte('.jx-aide'), '1 paire sur 9');
    for (let i = 0; i < 8; i++) {
      await b.toucher('.jx-aide-moi');
      assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte.indice').length), 2);
      await b.page.evaluate(() => [...document.querySelectorAll('.jx-carte.indice')].forEach((c) => c.click()));
      if (i === 0) assert.strictEqual(await b.texte('.jx-aide'), 'Deux de suite !');
    }
    assert.strictEqual(await b.texte('.jx-aide'), 'Tout est trouvé en 9 coups');
    await retour(b);
    assert.strictEqual(await b.texte('[data-niveau=classique] .lz-compte'), '18 cartes', 'pas de record');
    await retour(b);
    await ouvrirNiveau(b, 'mots');
    const themes = [await b.texte('.jx-theme')];
    await b.toucher('.jx-aide-moi');
    assert.match(await b.texte('.jx-aide'), /^«.[A-Z]+.» commence ici$/);
    await b.toucher('.jx-aide-moi');
    await b.toucher('.jx-case.indice');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-mot-a-trouver.trouve').length), 1);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.indice, .cherche, .debut').length), 0);
    assert.ok(await b.page.evaluate(() => { const g = JSON.parse(localStorage['papote.jeux']); return g.themes.length === 21 && !!g.parties.mots.cache; }), 'thèmes et mot caché gardés');
    await retour(b);
    for (let i = 0; i < 21; i++) { await b.toucher('[data-niveau=releve]'); themes.push(await b.texte('.jx-theme')); await retour(b); }
    assert.strictEqual(new Set(themes).size, 22, 'tous les thèmes avant d\'en revoir un');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('niveaux : une partie commencée attend à son niveau, même si on en joue un autre et si Papote se relance', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  const photos = vues(12);
  try {
    await demarrer(b, photos);
    await ouvrirJeux(b);
    const cartes = () => b.page.evaluate(() => [...document.querySelectorAll('.jx-carte')].map((c) => c.querySelector('.jx-face').style.backgroundImage + c.querySelector('.jx-face').innerHTML + /trouvee/.test(c.className)));
    const retour = () => b.toucher('.jx-bas .jx-btn');
    await ouvrirNiveau(b, 'paires', 'expert');
    const avant = await cartes();
    assert.strictEqual(avant.length, 36);
    const j = avant.indexOf(avant[0], 1);
    await b.page.evaluate((k) => { const l = document.querySelectorAll('.jx-carte'); l[0].click(); l[k].click(); }, j);
    const commencee = await cartes();
    await retour();
    assert.strictEqual(await b.texte('[data-niveau=expert] .lz-compte'), 'Reprendre');
    assert.strictEqual(await b.texte('[data-niveau=releve] .lz-compte'), '24 cartes');
    await b.toucher('[data-niveau=releve]');
    assert.strictEqual((await cartes()).length, 24);
    await b.page.reload();
    await demarrer(b, photos);
    await b.toucher('.jeux-btn');
    if (!(await b.visible('.jx-carte'))) { await b.toucher('[data-loisir=jeux]'); await b.toucher('[data-jeu=paires]'); } else await retour();
    await b.toucher('[data-niveau=expert]');
    assert.deepStrictEqual(await cartes(), commencee, 'la partie Expert comme on l\'a laissée');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('« Retour » : même bouton à la même place dans tous les jeux, il remonte d\'un cran (Tanguy, 24/12)', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.avancer(400);
    const barre = () => b.page.evaluate(() => {
      document.getAnimations().forEach((x) => { try { x.finish(); } catch (_) { /* sans fin */ } });
      const l = [...document.querySelectorAll('.jx-bas .jx-btn:not([hidden])')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, g: Math.round(r.left), d: Math.round(r.right), h: Math.round(r.top), icone: !!e.querySelector('svg') }; }).sort((x, y) => x.g - y.g);
      const a = document.querySelector('.jx-accueil').getBoundingClientRect(), r = document.querySelector('.jeux').getBoundingClientRect();
      return { retour: l[0], accueil: { h: Math.round(a.top), g: Math.round(a.left), d: Math.round(r.right - a.right) }, colles: l.some((x, i) => l.some((y, k) => k < i && Math.abs(x.h - y.h) < 60 && x.g - y.d < 8)) }; // côte à côte ; aux dames, « Recommencer » est au-dessus
    });
    const menu = await barre();
    assert.strictEqual(menu.retour.t, 'Retour');
    assert.ok(menu.accueil.h < 60 && menu.accueil.d < 60, '« Accueil » en haut à droite');
    const retour = () => b.page.evaluate(() => [...document.querySelectorAll('.jx-bas .jx-btn')].find((e) => e.textContent === 'Retour').click());
    for (const jeu of ['rami', 'belote', 'jetons', 'paires', 'mots', 'dames', 'dominos']) {
      await b.toucher(`[data-jeu=${jeu}]`);
      assert.deepStrictEqual(await barre(), menu, jeu);
      await b.toucher('[data-niveau=classique]');
      if (jeu === 'rami') { await b.toucher('[data-rami=pioche]'); await b.toucher('.jx-carte-main'); } // « Jeter » en plus
      assert.deepStrictEqual(await barre(), menu, jeu + ' : dans la partie');
      await retour();
      assert.ok(await b.visible('[data-niveau=classique]'), jeu + ' : retour aux niveaux');
      await retour();
      assert.ok(await b.visible('.jx-tuile'), jeu + ' : retour aux jeux');
    }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Tanguy, 24/12 : « retour fait quitter ? il faut mettre un message ? » Non : rien ne se perd, dans aucun jeu.
for (const jeu of ['rami', 'belote', 'jetons', 'paires', 'mots', 'dames', 'dominos']) {
  test(`${jeu} : « Retour », « Accueil » et un redémarrage ne perdent jamais la partie commencée`, async () => {
    const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
    const photos = vues(3); // les mêmes après le redémarrage : une photo absente du lot a été supprimée
    try {
      await demarrer(b, photos);
      await ouvrirJeux(b);
      const niveau = ['belote', 'rami', 'jetons'].includes(jeu) ? 'releve' : 'expert';
      const ouvre = async () => { await b.toucher(`[data-jeu=${jeu}]`); await b.toucher(`[data-niveau=${niveau}]`); };
      await ouvre();
      // Un vrai coup dans chaque jeu.
      if (jeu === 'rami') await b.toucher('[data-rami=pioche]');
      if (jeu === 'jetons') { await b.toucher('.jx-finir'); await b.avancer(3000); }
      if (jeu === 'belote') { await b.page.evaluate(() => (document.querySelector('[data-prendre]') || document.querySelector('.jx-carte-main')).click()); await b.avancer(14000); }
      if (jeu === 'paires') await b.page.evaluate(() => { const l = [...document.querySelectorAll('.jx-carte')]; const g = l.map((c) => c.querySelector('.jx-face').style.backgroundImage); l[0].click(); l[g.indexOf(g[0], 1)].click(); });
      if (jeu === 'mots') await b.page.evaluate(() => { const x = JSON.parse(localStorage.getItem('papote.jeux')).parties.mots.places[0].cases; const l = document.querySelectorAll('.jx-case'); l[x[0]].click(); l[x[x.length - 1]].click(); });
      if (jeu === 'dames') { await b.toucher('.jx-aide-moi'); await b.toucher('.jx-da-but.conseil'); await b.avancer(8000); }
      if (jeu === 'dominos') { for (let i = 0; i < 6; i++) { await b.page.evaluate(() => { const e = document.querySelector('.jx-piocher:not([hidden])') || document.querySelector('.jx-do-main .jx-carte-main:not(.interdite)'); e.click(); const x = document.querySelector('.jx-do-but'); if (x) x.click(); }); await b.avancer(2500); } }
      const partie = () => b.page.evaluate((j) => { const p = { ...JSON.parse(localStorage.getItem('papote.jeux')).parties[j] }; return JSON.stringify(p); }, jeu);
      const avant = await partie();
      assert.ok(JSON.parse(avant).commence, 'partie commencée');
      await retour(b);
      assert.strictEqual(await b.texte(`[data-niveau=${niveau}] .lz-compte`), 'Reprendre');
      await retour(b);
      await ouvre();
      assert.strictEqual(await partie(), avant, 'après « Retour »');
      await b.toucher('.jx-accueil');
      await b.toucher('.jeux-btn');
      assert.strictEqual((await etat(b)).ecran, jeu, 'rouvert directement');
      assert.strictEqual(await partie(), avant, 'après « Accueil »');
      await retour(b);
      await retour(b);
      await b.page.reload();
      await demarrer(b, photos);
      await ouvrirJeux(b);
      await ouvre();
      assert.strictEqual(await partie(), avant, 'après un redémarrage');
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  });
}

test('Rami : « Relevé » joue contre un ordinateur plus fort que « Classique »', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.page.evaluate(() => {
      window.__forces = [];
      for (const M of [window.PapoteRami, window.PapoteJetons]) { const joue = M.ordiJoue; M.ordiJoue = (s, h, n) => { window.__forces.push(n); return joue(s, h, n); }; }
    });
    for (const niveau of ['classique', 'releve']) {
      await ouvrirNiveau(b, 'rami', niveau);
      await b.toucher('[data-rami=pioche]');
      await b.toucher('.jx-carte-main');
      await b.toucher('.jx-jeter');
      await b.avancer(2000);
      await b.toucher('.jx-bas .jx-btn');
      await b.toucher('.jx-bas .jx-btn');
    }
    assert.deepStrictEqual(await b.page.evaluate(() => window.__forces), ['facile', 'normal']);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('pendant un jeu : un envoi passe devant puis la partie reprend, accueil après 5 min, la partie est gardée', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    const posts = vues(8);
    await demarrer(b, posts);
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'mots');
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
    await b.toucher('.jx-accueil');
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
    await ouvrirNiveau(b, 'mots');
    assert.ok(await b.visible('#view-jeux'));
    await b.avancer(15 * 60000); // 23 h 05 : veille (réglée de 23 h à 7 h dans lot())
    assert.ok(!(await b.visible('#view-jeux')), 'le jeu est fermé pendant la veille');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// ---------- Rami contre l'ordinateur (23/12) ----------
const cartesMain = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-carte-main')].map((e) => e.getAttribute('data-carte')));
// L'ordinateur montre son tour geste par geste : « Aide-moi » revient quand il a fini.
async function finDuTour(b) {
  for (let i = 0; i < 40 && !(await b.visible('.jx-aide-moi')); i++) await b.avancer(300);
  assert.ok(await b.visible('.jx-aide-moi'), 'l’ordinateur rend la main');
}
const etatRami = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.jeux')).parties.rami.s);

const etapes = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-etape')].map((e) => e.className.replace(/jx-\w+/g, '').trim() + ':' + e.lastChild.textContent));

// Tanguy, 29/12 : « il bloque surtout si on jette pas, c'est normal ? »
for (const jeu of ['rami', 'jetons']) {
  test(`Rien ne bouge depuis un moment (${jeu}) : l'étape se redit doucement, trois fois au plus, et tout tient à l'écran`, async () => {
    const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
    try {
      await demarrer(b, vues(8));
      await ouvrirJeux(b);
      await ouvrirNiveau(b, jeu);
      await b.avancer(400);
      if (jeu === 'rami') await b.toucher('[data-rami=pioche]');
      const dit = jeu === 'rami' ? 'Pour finir votre tour, jetez une carte' : 'À vous : posez, ou piochez';
      await b.page.evaluate(() => { window.redits = 0; const a = DOMTokenList.prototype.add; DOMTokenList.prototype.add = function (c) { if (c === 'jx-rappel') window.redits++; return a.apply(this, arguments); }; });
      await b.avancer(15000);
      assert.notStrictEqual(await b.texte('.jx-aide'), dit);
      await b.avancer(6000);
      assert.strictEqual(await b.texte('.jx-aide'), dit);
      await b.avancer(100000);
      assert.strictEqual(await b.page.evaluate(() => window.redits), 3);
      const faute = await b.page.evaluate(() => {
        const r = (q) => document.querySelector(q).getBoundingClientRect(), e = r('.jx-etapes');
        const l = [...document.querySelectorAll('.jx-etape')].map((x) => x.getBoundingClientRect());
        if (l.some((x) => x.left < 0 || x.right > innerWidth)) return 'largeur';
        if (r('.jx-rami-haut').bottom > e.top + 1 || [...document.querySelectorAll('.jx-gauche > *')].some((x) => x.getBoundingClientRect().bottom > e.top + 1)) return 'dessus';
        return [...document.querySelectorAll('.jx-main .jx-carte-main')].some((x) => x.getBoundingClientRect().top < e.bottom - 1) ? 'main' : '';
      });
      assert.strictEqual(faute, '');
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  });
}

test('Rami : prendre, jeter, puis l\'ordinateur joue ; chaque toucher a un effet, consignes d\'une ligne', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'rami');
    await b.avancer(400);
    assert.strictEqual(await b.texte('.jx-aide'), 'Prenez une carte');
    assert.strictEqual((await cartesMain(b)).length, 13);
    assert.deepStrictEqual(await etapes(b), ['ici:Prenez une carte', ':Posez, si vous voulez', ':Jetez une carte']);
    // Toucher une carte avant d'avoir pioché : on le dit, rien ne bouge.
    await b.toucher('.jx-carte-main');
    assert.strictEqual(await b.texte('.jx-aide'), 'Prenez d’abord une carte');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte-main.choisie').length), 0);
    await b.toucher('[data-rami=pioche]');
    assert.strictEqual((await cartesMain(b)).length, 14);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-carte-main.nouvelle').length), 1, 'la carte prise est entourée');
    // « Jeter » est là tout de suite : c'est lui qui finit le tour. Sans carte levée, il dit quoi faire.
    assert.ok((await b.visible('.jx-jeter')) && !(await b.visible('.jx-poser')));
    assert.deepStrictEqual(await etapes(b), ['fait:Prenez une carte', 'libre:Posez, si vous voulez', 'ici:Jetez une carte']);
    await b.toucher('.jx-jeter');
    assert.strictEqual(await b.texte('.jx-aide'), 'Touchez d’abord la carte à jeter');
    // Une carte choisie : elle monte et « Jeter » devient bleu ; trois : « Poser ».
    const ids = await cartesMain(b);
    await b.toucher(`[data-carte="${ids[0]}"]`);
    assert.ok(await b.visible('.jx-jeter.plein'));
    await b.toucher(`[data-carte="${ids[1]}"]`);
    assert.ok(!(await b.visible('.jx-jeter.plein')) && !(await b.visible('.jx-poser')));
    assert.strictEqual(await b.texte('.jx-aide'), 'Il faut au moins 3 cartes pour poser');
    await b.toucher(`[data-carte="${ids[2]}"]`);
    assert.ok(await b.visible('.jx-poser'));
    // On enlève deux cartes (second toucher) et on jette la première.
    await b.toucher(`[data-carte="${ids[1]}"]`);
    await b.toucher(`[data-carte="${ids[2]}"]`);
    await b.toucher('.jx-jeter');
    assert.strictEqual((await cartesMain(b)).length, 13);
    assert.strictEqual(await b.texte('.jx-aide'), 'Anatole joue…');
    assert.strictEqual((await etatRami(b)).tour, 1);
    await b.avancer(1500);
    assert.strictEqual((await etatRami(b)).tour, 0, 'le tour entier est gardé avant d’être montré geste par geste');
    await finDuTour(b);
    assert.match(await b.texte('.jx-aide'), /^Anatole a (jeté|posé, puis jeté) /);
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
    await ouvrirNiveau(b, 'rami');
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
    await ouvrirNiveau(b, 'rami');
    await b.avancer(400);
    await b.page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem('papote.jeux'));
      const s = g.parties.rami.s;
      // Trois rois et une suite de trèfle (67 points) : de quoi poser la première fois.
      const prepa = [[13, 'P'], [13, 'C'], [13, 'K'], [8, 'T'], [9, 'T'], [10, 'T'], [11, 'T']].map(([v, c], i) => ({ id: 900 + i, v, c }));
      // Le reste de la main est fixé aussi (cartes qui ne vont avec rien) : le conseil ne dépend pas de la donne.
      const seules = [[2, 'P'], [6, 'P'], [5, 'C'], [9, 'C'], [7, 'K'], [4, 'T']].map(([v, c], i) => ({ id: 950 + i, v, c }));
      s.mains[0] = prepa.concat(seules);
      // La prochaine carte de la pioche aussi, quel que soit le bout où on la prend.
      s.pioche.push({ id: 990, v: 3, c: 'K' }); s.pioche.unshift({ id: 991, v: 3, c: 'K' });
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
    await finDuTour(b);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// ---------- Rami à jetons contre l'ordinateur (23/12, version simple) ----------
const mainJetons = (b) => b.page.evaluate(() => [...document.querySelectorAll('.jx-main .jx-carte-main')].map((e) => e.getAttribute('data-jeton')));
const etatJetons = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.jeux')).parties.jetons.s);
async function preparerJetons(b, prepa) {
  await demarrer(b, vues(8));
  await ouvrirJeux(b);
  await ouvrirNiveau(b, 'jetons');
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
    assert.ok((await b.visible('.jx-finir')) && !(await b.visible('.jx-finir.plein')), 'un seul bouton bleu à la fois ; rien n\'oblige à poser');
    assert.strictEqual(await b.texte('.jx-finir'), 'Piocher', '« J’ai fini » seulement après avoir posé');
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
    assert.strictEqual(await b.texte('.jx-aide'), 'Anatole joue…');
    assert.ok(!(await b.visible('.jx-aide-moi')), 'pas d\'« Aide-moi » pendant le tour de l\'ordinateur');
    await finDuTour(b);
    assert.match(await b.texte('.jx-aide'), /^Anatole a (pioché|posé des jetons)$/);
    assert.strictEqual((await etatJetons(b)).tour, 0);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Rami à jetons : on peut poser, mais on préfère piocher : un jeton de plus et le tour est fini', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await preparerJetons(b, [[2, 'B'], [2, 'R'], [2, 'V'], [11, 'B'], [11, 'R'], [11, 'N']]);
    await b.toucher('.jx-aide-moi');
    assert.strictEqual(await b.texte('.jx-finir'), 'Piocher');
    await b.toucher('.jx-finir');
    assert.strictEqual((await mainJetons(b)).length, 15);
    assert.strictEqual(await b.texte('.jx-aide'), 'Anatole joue…');
    assert.ok(!(await b.visible('.jx-finir')));
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : « on voit pas assez bien qu'Anatole tire une carte », « il faut cliquer un par un », la main qui vibre.
test('Rami : chaque geste d\'Anatole est dit et montré ; repiocher ne secoue pas la main ; plusieurs cartes d\'un coup sur la table', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'rami');
    await b.avancer(400);
    await b.page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem('papote.jeux')), s = g.parties.rami.s;
      const c = (l, d) => l.map(([v, k], i) => ({ id: d + i, v, c: k }));
      s.mains[0] = c([[11, 'T'], [12, 'T'], [2, 'P'], [6, 'C'], [13, 'K']], 900);
      s.table = [{ cartes: c([[8, 'T'], [9, 'T'], [10, 'T']], 920), places: [8, 9, 10], joueur: 1 }, { cartes: c([[4, 'P'], [4, 'C'], [4, 'K']], 930), places: [4, 4, 4], joueur: 0 }];
      s.aPose = [true, true]; g.parties.rami.commence = true;
      localStorage.setItem('papote.jeux', JSON.stringify(g));
    });
    await b.page.reload();
    await demarrer(b, vues(8));
    await b.toucher('.jeux-btn');
    await b.avancer(400);
    await b.toucher('[data-rami=pioche]');
    await b.toucher('[data-rami=pioche]');
    assert.strictEqual(await b.texte('.jx-aide'), 'Vous avez déjà pioché. Posez si vous voulez, sinon jetez une carte');
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-non').length), 0);
    const allumees = () => b.page.evaluate(() => [...document.querySelectorAll('.jx-combi.va')].map((e) => +e.getAttribute('data-combi')));
    await b.toucher('[data-carte="901"]');
    assert.deepStrictEqual(await allumees(), []);
    await b.toucher('[data-carte="900"]');
    assert.deepStrictEqual(await allumees(), [0]);
    assert.strictEqual(await b.texte('.jx-aide'), 'Posez-les sur ce qui s’allume');
    await b.toucher('[data-combi="0"]');
    assert.strictEqual((await etatRami(b)).table[0].cartes.length, 5);
    await b.toucher('[data-carte="904"]');
    await b.toucher('.jx-jeter');
    const vus = [];
    // 20 s au plus : le tour d'Anatole dure 3 s, et 2 s de plus par combinaison posée (les cartes sont au hasard).
    for (let i = 0; i < 200 && !(await b.visible('.jx-aide-moi')); i++) {
      await b.avancer(100);
      const t = await b.page.evaluate(() => [...document.querySelectorAll('.jx-etape.lui')].map((e) => e.textContent)[0]);
      if (t && vus[vus.length - 1] !== t) vus.push(t);
    }
    assert.strictEqual(vus[0], 'Anatole joue…');
    assert.match(vus[1], /^Anatole (pioche une carte|prend la carte jetée)$/);
    assert.match(await b.texte('.jx-aide'), /jeté/);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('« Règles » : à côté du titre pour les jeux qui en ont, tout tient, « Retour » rend la partie', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    for (const jeu of ['rami', 'jetons', 'belote', 'dames', 'dominos', 'paires', 'mots']) {
      await ouvrirNiveau(b, jeu);
      await b.avancer(400);
      const avec = !['paires', 'mots'].includes(jeu);
      assert.strictEqual(await b.visible('.jx-regles'), avec, jeu);
      if (avec) {
        const titre = await b.texte('.jx-titre'), place = await b.page.evaluate(() => document.querySelector('.jx-bas .jx-btn').getBoundingClientRect().toJSON());
        await b.toucher('.jx-regles');
        const r = await b.page.evaluate(() => ({
          place: document.querySelector('.jx-regles-retour').getBoundingClientRect().toJSON(),
          trop: [...document.querySelectorAll('.jx-regle')].filter((e) => [...e.children].some((x) => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().height > e.clientHeight)).map((e) => e.textContent)
        }));
        assert.deepStrictEqual(r.trop, []);
        for (const k of ['left', 'top', 'width', 'height']) assert.ok(Math.abs(r.place[k] - place[k]) < 2, `${jeu} : « Retour » à sa place (${k} ${r.place[k]} / ${place[k]})`);
        await b.toucher('.jx-regles-retour');
        assert.strictEqual(await b.texte('.jx-titre'), titre);
        assert.ok(!(await b.visible('.jx-regles-page')));
      }
      await b.toucher('.jx-bas .jx-btn');
      await b.toucher('.jx-bas .jx-btn');
      await b.avancer(300);
    }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : « je peux rien déplacer ni splitter ».
test('Rami à jetons : prendre un jeton de la table, la couper, « Tout remettre » ; bancale, le tour ne finit pas ; reprise après redémarrage', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await preparerJetons(b, [[8, 'B'], [8, 'R'], [5, 'V']]);
    const relancer = async () => { await b.page.evaluate(() => { window.onbeforeunload = null; }); await b.page.reload(); await demarrer(b, vues(8)); await b.toucher('.jeux-btn'); await b.avancer(400); };
    await b.page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem('papote.jeux')), s = g.parties.jetons.s;
      s.aPose = [true, true];
      s.table = [{ jetons: [3, 4, 5, 6, 7, 8, 9].map((v, i) => ({ id: 800 + i, v, c: 'V' })), places: [3, 4, 5, 6, 7, 8, 9], joueur: 1 }];
      localStorage.setItem('papote.jeux', JSON.stringify(g));
    });
    await relancer();
    const lue = async () => (await etatJetons(b)).table.map((t) => t.jetons.map((j) => j.v + j.c).join(' '));
    const debut = await lue();
    await b.toucher('[data-jeton="900"]');
    await b.toucher('[data-jeton="901"]');
    await b.page.evaluate(() => document.querySelector('.jx-combi [data-id="805"]').click());
    assert.strictEqual(await b.texte('.jx-aide'), 'Touchez « Poser »');
    await b.toucher('.jx-poser');
    assert.deepStrictEqual(await lue(), ['3V 4V 5V 6V 7V', '9V', '8B 8R 8V']);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-combi.bancale').length), 1);
    await b.toucher('.jx-finir');
    assert.strictEqual((await etatJetons(b)).tour, 0, 'la table bancale ne part pas');
    assert.strictEqual(await b.texte('.jx-aide'), 'Complétez ce qui est en orange');
    await relancer();
    assert.ok((await b.visible('.jx-remettre')) && !(await b.visible('.jx-recommencer')) && !(await b.visible('.jx-aide-moi')));
    await b.toucher('.jx-remettre');
    assert.deepStrictEqual(await lue(), debut);
    assert.strictEqual((await mainJetons(b)).length, 11);
    assert.ok(!(await b.visible('.jx-remettre')) && (await b.visible('.jx-recommencer')));
    // Un 5 vert sur 3 à 9 : elle s'allume et se coupe en deux.
    await b.toucher('[data-jeton="902"]');
    assert.ok(await b.visible('.jx-combi.va'));
    await b.toucher('[data-combi="0"]');
    assert.deepStrictEqual(await lue(), ['3V 4V 5V', '5V 6V 7V 8V 9V']);
    await b.toucher('.jx-finir');
    assert.strictEqual(await b.texte('.jx-aide'), 'Anatole joue…');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Rami à jetons : une partie entière en suivant « Aide-moi », jusqu\'à « Autre partie », sans erreur', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'jetons');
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
    assert.match(await b.texte('.jx-fin-mot'), /posé|gagne/);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// ---------- Table trop pleine : des pages, jamais de défilement (Tanguy, 24/12) ----------
for (const jeu of ['rami', 'jetons']) {
  test(`Table pleine (${jeu}) : « Précédent » et « Suivant », tout se voit, rien ne défile ; « Aide-moi » ouvre la bonne page`, async () => {
    const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
    const vue = () => b.page.evaluate(() => {
      document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } });
      const t = document.querySelector('.jx-table'), r = t.getBoundingClientRect();
      const l = [...t.querySelectorAll('.jx-combi')].filter((e) => e.offsetWidth);
      return {
        montrees: l.map((e) => +e.getAttribute('data-combi')),
        dedans: l.every((e) => { const q = e.getBoundingClientRect(); return q.bottom <= r.bottom + 1 && q.right <= r.right + 1 && q.top >= r.top; }),
        defile: t.scrollHeight > t.clientHeight + 2 || /auto|scroll/.test(getComputedStyle(t).overflowY),
        nb: (t.querySelector('.jx-pages-nb') || { textContent: '' }).textContent,
        avant: !!t.querySelector('.jx-avant:not([disabled])'), suite: !!t.querySelector('.jx-suite:not([disabled])'),
      };
    });
    try {
      await demarrer(b, vues(8));
      await ouvrirJeux(b);
      await ouvrirNiveau(b, jeu);
      await b.avancer(400);
      // Vingt-quatre combinaisons sur la table, plus qu'une vraie partie n'en montre jamais, et de quoi compléter la dernière.
      await b.page.evaluate((jeu) => {
        const g = JSON.parse(localStorage.getItem('papote.jeux')), s = g.parties[jeu].s, R = window[jeu === 'rami' ? 'PapoteRami' : 'PapoteJetons'];
        const couleurs = jeu === 'rami' ? ['P', 'C', 'K', 'T'] : [...new Set(s.pioche.map((j) => j.c))].filter((c) => c !== 'J');
        let id = 2000;
        s.table = Array.from({ length: 24 }, (_, i) => {
          const cartes = [0, 1, 2, 3, 4].map((k) => ({ id: id++, v: 3 + k, c: couleurs[i % 4] })), c = R.combinaison(cartes);
          return { [jeu === 'rami' ? 'cartes' : 'jetons']: c.cartes || c.jetons || cartes, places: c.places, joueur: i % 2 };
        });
        const der = couleurs[3];
        s.table.forEach((t, i) => { if (i < 23 && i % 4 === 3) s.table[i] = s.table[i - 1]; });
        s.mains[0] = [{ id: 900, v: 8, c: der }, { id: 901, v: 13, c: couleurs[0] }];
        s.aPose = [true, true]; s.tour = 0; s.etape = 'jouer';
        g.parties[jeu].commence = true;
        localStorage.setItem('papote.jeux', JSON.stringify(g));
      }, jeu);
      await b.page.reload();
      await demarrer(b, vues(8));
      await b.avancer(6000);
      await b.toucher('.jeux-btn');
      await b.avancer(400);
      const toutes = [];
      let v = await vue();
      assert.strictEqual(v.avant, false, 'première page : pas de « Précédent »');
      for (let i = 1; ; i++) {
        assert.ok(v.dedans && !v.defile, `page ${v.nb} : tout tient ${JSON.stringify(v)}`);
        assert.match(v.nb, new RegExp(`^${i} sur \\d+$`));
        toutes.push(...v.montrees);
        if (process.env.CAPTURES) await b.page.screenshot({ path: `${process.env.CAPTURES}/table-${jeu}-${i}.png` });
        if (!v.suite) break;
        await b.toucher('.jx-suite');
        v = await vue();
      }
      assert.deepStrictEqual(toutes, Array.from({ length: 24 }, (_, i) => i), 'chaque combinaison est sur une page, une seule fois');
      while ((await vue()).avant) await b.toucher('.jx-avant');
      assert.ok(!(await vue()).montrees.includes(23));
      // « Aide-moi » : la carte va sur la dernière combinaison, on y arrive tout seul.
      await b.toucher('.jx-aide-moi');
      assert.match(await b.texte('.jx-aide'), /touchez l’entourée/);
      assert.ok((await vue()).montrees.includes(23), 'la bonne page est ouverte');
      await b.toucher('.jx-combi.jx-conseil');
      await b.avancer(100);
      v = await vue();
      assert.ok(v.montrees.includes(23), 'on reste où l\'on vient de poser');
      assert.ok(v.dedans && !v.defile);
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  });
}

// ---------- Belote avec l'ordinateur (23/12) ----------
test('Belote : choisir l\'atout, jouer une donne entière jusqu\'au résultat ; une carte interdite est refusée en le disant', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'belote');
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
    assert.match(fin, /^(La donne est pour|Pour vous !|Tous les plis|Votre équipe est)/, 'la donne se termine par une phrase simple : ' + fin);
    assert.ok(!/perdu/i.test(fin), 'jamais « perdu »');
    // L'ardoise (25/12) : les points s'écrivent une seule fois, tiennent un redémarrage, et la donne suivante continue.
    const ardoise = () => b.page.evaluate(() => [...document.querySelectorAll('.jx-ardoise i')].map((e) => +e.textContent));
    const un = await ardoise();
    assert.ok(un[0] + un[1] >= 162, 'une donne vaut au moins 162 points : ' + un);
    assert.strictEqual(await b.texte('.jx-autre'), 'Donne suivante');
    assert.ok(!(await b.visible('.an-fete')), 'la fête attend 501');
    await b.page.reload();
    await demarrer(b, vues(8));
    await b.toucher('.jeux-btn');
    if (await b.visible('[data-loisir=jeux]')) await b.toucher('[data-loisir=jeux]');
    if (await b.visible('[data-jeu=belote]')) await b.toucher('[data-jeu=belote]');
    assert.deepStrictEqual(await ardoise(), un, 'gardée après un redémarrage, pas comptée deux fois');
    await b.toucher('.jx-autre');
    assert.deepStrictEqual(await ardoise(), un, 'la donne suivante continue la partie');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : « ça ne dit pas assez si quelqu'un refuse, c'est trop instantané » ; dans le sens des aiguilles d'une montre.
test('Belote : chacun dit s\'il passe ou prend, un joueur à la fois, dans le sens des aiguilles d\'une montre', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  const voir = () => b.page.evaluate(() => {
    const x = (j) => document.querySelector('.jx-bel-joueur.j' + j).getBoundingClientRect(), f = document.querySelector('.jeux').getBoundingClientRect();
    return {
      places: { gauche: x(1).left < f.width / 4, haut: x(2).bottom < f.height / 3, droite: x(3).right > f.width * 3 / 4 },
      bulles: [1, 2, 3].filter((j) => document.querySelector('.j' + j + ' .jx-bulle')),
      mots: [...document.querySelectorAll('.jx-bulle')].map((e) => e.textContent),
      dehors: [...document.querySelectorAll('.jx-bulle')].some((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > f.width || r.bottom > f.height; }),
      cartes: document.querySelectorAll('.jx-bel-main .jx-carte-main').length, info: document.querySelector('.jx-bel-info').textContent,
      passer: !!document.querySelector('.jx-passer'), aide: document.querySelector('.jx-aide').textContent,
    };
  });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'belote');
    await b.avancer(400);
    let pris = false, passes = 0;
    for (let donne = 0; donne < 12 && !(pris && passes > 2); donne++) {
      await b.toucher('.jx-passer');
      let avant = await voir(), depuis = 0;
      assert.deepStrictEqual(avant.places, { gauche: true, haut: true, droite: true });
      for (let i = 0; i < 40; i++) {
        await b.avancer(200); depuis += 200;
        const v = await voir();
        assert.ok(!v.dehors, 'bulle hors de l\'écran');
        if (v.passer) break;
        if (v.cartes > 5) {
          assert.ok(avant.mots.some((m) => /^Je prends/.test(m)), 'il l\'a dit avant : ' + avant.mots);
          assert.ok(depuis >= 2400, 'le temps de lire qui prend : ' + depuis);
          assert.match(v.info, /^Atout (pique|cœur|carreau|trèfle) [♠♥♦♣]Pris par/);
          pris = true; break;
        }
        if (v.mots.join() !== avant.mots.join()) {
          assert.strictEqual(v.bulles.length, avant.bulles.length + 1, 'une bulle à la fois');
          assert.strictEqual(v.bulles[v.bulles.length - 1], v.bulles.length, 'gauche, en face, droite : ' + v.bulles);
          assert.ok(depuis >= 1400, 'pas instantané : ' + depuis);
          if (v.mots.includes('Je passe')) passes++;
          avant = v; depuis = 0;
        }
      }
      if (pris && passes > 2) break;
      await b.toucher('.jx-recommencer');
      if (await b.visible('.jx-question')) await b.toucher('.jx-oui');
      await b.avancer(400);
    }
    assert.ok(pris && passes > 2, 'vu passer et prendre');
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : « ça propose pas de recommencer à zéro ».
for (const jeu of ['rami', 'belote', 'jetons', 'paires', 'mots', 'dames', 'dominos']) {
  test(`${jeu} : « Recommencer » demande avant d'effacer, « Garder ma partie » ne change rien`, async () => {
    const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
    try {
      const photos = vues(3); // les mêmes après le redémarrage
      await demarrer(b, photos);
      await ouvrirJeux(b);
      await ouvrirNiveau(b, jeu, 'releve');
      const lire = () => b.page.evaluate((j) => JSON.parse(localStorage.getItem('papote.jeux')).parties[j], jeu);
      const neuve = await lire();
      // Rien de joué : une autre partie tout de suite, sans question.
      await b.toucher('.jx-recommencer');
      assert.ok(!(await b.visible('.jx-question')));
      if (jeu !== 'dames') assert.notDeepStrictEqual(await lire(), neuve);
      await b.page.evaluate((j) => { const g = JSON.parse(localStorage.getItem('papote.jeux')); g.parties[j].commence = true; if (j === 'belote') g.parties[j].ardoise = [120, 80]; window.onbeforeunload = null; localStorage.setItem('papote.jeux', JSON.stringify(g)); }, jeu);
      await b.page.reload();
      await demarrer(b, photos);
      await b.toucher('.jeux-btn');
      if (await b.visible('[data-loisir=jeux]')) { await b.toucher('[data-loisir=jeux]'); await b.toucher(`[data-jeu=${jeu}]`); }
      const avant = await lire();
      assert.ok(avant.commence, 'commencée');
      await b.toucher('.jx-recommencer');
      assert.ok(await b.visible('.jx-question'));
      await b.avancer(5000);
      await b.toucher('.jx-garder');
      assert.ok(!(await b.visible('.jx-question')));
      assert.deepStrictEqual(await lire(), avant, 'gardée telle quelle');
      await b.toucher('.jx-recommencer');
      await b.toucher('.jx-oui');
      const apres = await lire();
      assert.ok(!apres.commence);
      assert.strictEqual(apres.niveau, 'releve', 'même niveau');
      if (jeu === 'belote') assert.deepStrictEqual(apres.ardoise, [0, 0]);
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  });
}

test('Belote en 501 : la partie s\'arrête à la bonne donne, la fête une seule fois, puis l\'ardoise repart de zéro', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'belote');
    for (let i = 0; i < 20 && !(await etat(b)).commence; i++) {
      await b.page.evaluate(() => { const e = document.querySelector('[data-prendre], .jx-bel-main .jx-carte-main:not(.interdite)'); if (e) e.click(); });
      await b.avancer(950);
    }
    // Une vraie donne arrêtée au dernier pli, à Mamie d'entamer : elle joue sa dernière carte et la donne finit sous ses yeux.
    const B = require('../app/src/main/assets/belote.js');
    let graine = 7;
    const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
    const dernierPli = (bonne) => {
      for (;;) {
        const s = B.nouvelleDonne(3, hasard);
        while (s.etape === 'enchere') B.ordiJoue(s);
        while (s.etape === 'jeu' && !(s.plis.length === 7 && !s.pli.length)) B.ordiJoue(s);
        if (s.etape !== 'jeu' || s.tour !== 0) continue;
        const t = JSON.parse(JSON.stringify(s));
        while (t.etape === 'jeu') B.ordiJoue(t);
        const m = t.resultat.marque;
        if (t.resultat.capot < 0 && t.resultat.reussi && (m[0] > m[1]) === bonne) return { s, m };
      }
    };
    // total : l’ardoise une fois cette donne comptée.
    const donneFinie = async (bonne, total) => {
      const { s, m } = dernierPli(bonne), ardoise = [total[0] - m[0], total[1] - m[1]];
      const garde = await b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.jeux')));
      Object.assign(garde.parties, { belote: { niveau: 'releve', commence: true, fini: false, compte: false, ardoise, s } });
      await b.page.evaluate((g) => { window.onbeforeunload = null; localStorage.setItem('papote.jeux', JSON.stringify(g)); }, garde);
      await b.page.reload();
      await demarrer(b, vues(8));
      await b.toucher('.jeux-btn');
      if (await b.visible('[data-loisir=jeux]')) await b.toucher('[data-loisir=jeux]');
      if (await b.visible('[data-jeu=belote]')) await b.toucher('[data-jeu=belote]');
      await b.avancer(700);
      await b.toucher('.jx-bel-main .jx-carte-main');
      for (let i = 0; i < 40 && !(await b.visible('.jx-autre')); i++) await b.avancer(500);
      await b.avancer(700);
    };
    const totaux = () => b.page.evaluate(() => [...document.querySelectorAll('.jx-ardoise i')].map((e) => +e.textContent));
    await donneFinie(true, [500, 432]);
    assert.deepStrictEqual(await totaux(), [500, 432]);
    assert.strictEqual(await b.texte('.jx-autre'), 'Donne suivante', '500 points : la partie continue');
    assert.strictEqual(await b.texte('.jx-aide'), 'La donne est pour vous !');
    assert.ok(!(await b.visible('.an-fete')));
    await donneFinie(false, [502, 590]);
    assert.deepStrictEqual(await totaux(), [502, 590]);
    assert.strictEqual(await b.texte('.jx-aide'), 'Anatole et Basile gagnent la partie');
    await donneFinie(true, [570, 372]);
    assert.deepStrictEqual(await totaux(), [570, 372]);
    assert.strictEqual(await b.texte('.jx-aide'), 'Vous gagnez la partie, bravo !');
    assert.ok(await b.visible('.an-fete'), 'la fête');
    assert.strictEqual(await b.texte('.jx-autre'), 'Autre partie');
    await b.toucher('.jx-autre');
    assert.deepStrictEqual(await totaux(), [0, 0]);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('Les paires : une photo supprimée par la famille ne reste pas dans la partie commencée, même après un redémarrage (relecture du 24/12)', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  // La partie commencée se rouvre toute seule ; mise de côté, elle se retrouve par son niveau.
  const rouvrir = async () => {
    await b.toucher('.jeux-btn');
    if (await b.visible('[data-loisir=jeux]')) { await b.toucher('[data-loisir=jeux]'); await ouvrirNiveau(b, 'paires'); }
    await b.avancer(400);
  };
  try {
    await photosVraies(b);
    const photos = vraies(9);
    await demarrer(b, photos);
    await b.patienter(4000);
    await ouvrirJeux(b);
    await ouvrirNiveau(b, 'paires');
    await b.avancer(400);
    await b.toucher('.jx-carte');
    await b.avancer(400);
    const avant = await faces(b);
    const deLaFamille = photos.filter((p) => avant.some((f) => f.includes(p.image)));
    assert.ok(deLaFamille.length >= 2, 'des photos de la famille dans la partie');
    await b.toucher('.jx-accueil');
    await b.android('onPosts', avecJeux(photos));
    await rouvrir();
    assert.deepStrictEqual(await faces(b), avant, 'mêmes photos : la partie reprend');
    await b.page.reload();
    await demarrer(b, photos);
    await rouvrir();
    assert.deepStrictEqual(await faces(b), avant, 'après un redémarrage aussi');
    await b.toucher('.jx-accueil');
    const sans = (p) => photos.filter((x) => x !== p);
    await b.android('onPosts', avecJeux(sans(deLaFamille[0])));
    await rouvrir();
    const apres = await faces(b);
    assert.ok(!apres.some((i) => i.includes(deLaFamille[0].image)), 'photo supprimée : nouvelle partie sans elle');
    // Supprimée pendant que la tablette était éteinte.
    const autre = sans(deLaFamille[0]).find((p) => apres.some((f) => f.includes(p.image)));
    await b.toucher('.jx-carte');
    await b.page.reload();
    await demarrer(b, sans(deLaFamille[0]).filter((x) => x !== autre));
    await rouvrir();
    assert.ok(!(await faces(b)).some((i) => i.includes(autre.image)));
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

// Vus sur la vraie T-004 le 30/12 : niveaux de la belote en blanc sur blanc, boutons d'atout hors du tapis, dominos sur « Pioche ».
test('niveaux : le nom se lit sur sa carte dans tous les jeux', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    for (const jeu of ['rami', 'belote', 'jetons', 'paires', 'mots', 'dames', 'dominos']) {
      await b.toucher(`[data-jeu=${jeu}]`);
      const clairs = await b.page.evaluate(() => [...document.querySelectorAll('.lz-niveaux .lz-carte')].map((e) => {
        const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
        const s = getComputedStyle(e), fonds = s.backgroundImage.match(/rgb\([^)]*\)/g) || [s.backgroundColor], a = lum(s.color);
        return Math.min(...fonds.map((f) => { const g = lum(f); return (Math.max(a, g) + 0.05) / (Math.min(a, g) + 0.05); }));
      }));
      assert.ok(clairs.length >= 2 && clairs.every((c) => c >= 3), jeu + ' : ' + clairs.map((c) => c.toFixed(1)));
      await b.page.evaluate(() => [...document.querySelectorAll('.jx-bas .jx-btn')].find((e) => e.textContent === 'Retour').click());
    }
  } finally { await b.fermer(); }
});

const croise = (b, A, B) => b.page.evaluate(([A, B]) => {
  document.getAnimations().forEach((x) => { try { x.finish(); } catch (_) { /* sans fin */ } });
  const l = (s) => [...document.querySelectorAll(s)].map((e) => [e, e.getBoundingClientRect()]), o = [];
  for (const [e, r] of l(A)) for (const [f, q] of l(B)) if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) o.push(e.textContent + ' sur ' + (f.textContent || f.className));
  return o;
}, [A, B]);

test('belote, 2e tour : les trois couleurs et « Passer » tiennent sur le tapis, sans toucher ni cartes ni bulles', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=belote]');
    await b.toucher('[data-niveau=classique]');
    for (let i = 0; i < 200 && await b.page.evaluate(() => document.querySelectorAll('[data-prendre]').length) < 3; i++) {
      if (await b.page.evaluate(() => /Pris par/.test(document.querySelector('.jx-corps').innerText))) {
        await b.toucher('.jx-recommencer');
        if (await b.visible('.jx-oui')) await b.toucher('.jx-oui');
      } else if (await b.visible('.jx-passer')) await b.toucher('.jx-passer');
      await b.avancer(700);
    }
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-bulle').length), 3);
    assert.deepStrictEqual(await croise(b, '.jx-bel-choix .jx-btn, .jx-bel-enchere .jx-pile-c', '.jx-bulle, .jx-bel-joueur, .jx-bel-main .jx-carte-main'), []);
    const m = await b.page.evaluate(() => { const t = document.querySelector('.jx-tapis').getBoundingClientRect(); return [...document.querySelectorAll('.jx-bel-choix .jx-btn')].every((e) => { const r = e.getBoundingClientRect(); return r.top > t.top + 8 && r.bottom < t.bottom - 8 && r.height > 65 && r.width > 80; }); });
    assert.ok(m, 'sur le tapis, et assez grands pour le doigt');
  } finally { await b.fermer(); }
});

test('dominos : ceux de Philomène ne couvrent jamais « Pioche », de 7 à 21', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { telephone: true });
  try {
    await demarrer(b, vues(8));
    await ouvrirJeux(b);
    await b.toucher('[data-jeu=dominos]');
    await b.toucher('[data-niveau=classique]');
    for (const n of [7, 8, 14, 21]) {
      await b.page.evaluate((n) => {
        const g = JSON.parse(localStorage.getItem('papote.jeux')), s = g.parties.dominos.s;
        while (s.mains[1].length < n) s.mains[1].push(s.pioche.pop());
        s.tour = 0; g.parties.dominos.commence = true;
        localStorage.setItem('papote.jeux', JSON.stringify(g));
      }, n);
      await b.page.reload();
      await demarrer(b, vues(8));
      await b.toucher('.jeux-btn');
      await b.avancer(400);
      assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-do-ordi i').length), n);
      assert.deepStrictEqual(await croise(b, '.jx-do-ordi i', '.jx-do-pioche, .jx-do-ardoise, .jx-face-a, .jx-do-table'), [], n + ' dominos');
    }
  } finally { await b.fermer(); }
});
