// Dames contre l'ordinateur (dames.js, 25/12) : les règles, des parties entières jouées par la machine, puis l'écran.
// Lancement : node --test android/tests/dames.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi } = require('./banc');
const D = require('../app/src/main/assets/dames.js');

const graine = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
// Damier préparé : { case: pièce }, à Mamie de jouer.
function damier(pieces, tour = 0) {
  const s = D.nouvellePartie();
  for (let i = 0; i < 50; i++) { s.t[i] = pieces[i] || 0; s.ids[i] = pieces[i] ? i + 1 : 0; }
  s.tour = tour;
  return s;
}
const lire = (l) => l.map((c) => c.de + '>' + c.chemin.join('>') + (c.pris.length ? ' x' + c.pris.join() : '')).sort();

test('les coups possibles : exactement ceux des dames françaises (décompte connu sur 6 coups)', () => {
  const compter = (s, n) => {
    const l = D.coups(s);
    if (n === 1) return l.length;
    let total = 0;
    for (const c of l) { const x = JSON.parse(JSON.stringify(s)); assert.ok(D.jouer(x, c)); total += compter(x, n - 1); }
    return total;
  };
  assert.deepStrictEqual([1, 2, 3, 4, 5].map((n) => compter(D.nouvellePartie(), n)), [9, 81, 658, 4265, 27117]);
});

test('prises : obligatoires, en arrière aussi, du côté qui prend le plus ; un pion qui passe par le bord ne devient pas dame', () => {
  // Le pion 27 peut en prendre un (21) ou deux (22 puis 12) : seul le plus long est permis.
  let s = damier({ 27: 1, 21: -1, 22: -1, 12: -1, 45: 1 });
  let l = D.coups(s);
  assert.ok(l.length && l.every((c) => c.de === 27 && c.pris.length === 2 && c.pris.includes(22)), lire(l).join(' / '));
  // En arrière.
  s = damier({ 17: 1, 22: -1, 0: -1 });
  assert.deepStrictEqual(D.coups(s).map((c) => c.pris), [[22]]);
  // La dame va loin et s'arrête où elle veut derrière la pièce prise.
  s = damier({ 46: 2, 28: -1, 5: -1 });
  l = D.coups(s);
  assert.ok(l.length > 1 && l.every((c) => c.pris.join() === '28' || c.pris.length > 1));
  // Le pion arrivé au bout devient dame.
  s = damier({ 6: 1, 49: -1 });
  D.jouer(s, D.coups(s)[0]);
  assert.strictEqual(s.t.filter((x) => x === 2).length, 1);
  assert.ok(s.dernier.dame);
  // Un coup inventé ne passe pas.
  s = D.nouvellePartie();
  assert.strictEqual(D.jouer(s, { de: 30, chemin: [20], pris: [] }), false);
});

test('« Annuler » remet tout comme avant ; dames qui tournent en rond : partie nulle', () => {
  const s = D.nouvellePartie(), avant = JSON.stringify([s.t, s.ids]);
  D.jouer(s, D.coups(s)[2]); D.jouer(s, D.choisir(s, 'classique', graine(3)));
  assert.ok(D.reprendreCoup(s));
  assert.strictEqual(JSON.stringify([s.t, s.ids]), avant);
  assert.strictEqual(s.tour, 0);
  assert.ok(!D.reprendreCoup(s), 'une seule fois');
  const r = damier({ 45: 2, 4: -2, 0: -2 });
  let n = 0;
  while (r.gagnant < 0 && n < 200) { const l = D.coups(r); const c = l.find((x) => !x.pris.length) || l[0]; D.jouer(r, c); n++; }
  assert.ok(r.gagnant >= 0, 'la partie finit toujours');
});

test('300 parties entières : toujours une fin, jamais de coup refusé ; chaque niveau est plus fort que le précédent', () => {
  const partie = (blancs, noirs, h) => {
    const s = D.nouvellePartie();
    let n = 0;
    while (s.gagnant < 0) {
      assert.ok(++n < 500, 'partie sans fin');
      const qui = s.tour ? noirs : blancs, l = D.coups(s);
      const c = qui === 'hasard' ? l[Math.floor(h() * l.length)] : D.choisir(s, qui, h);
      assert.ok(D.jouer(s, c));
      // Chaque pièce garde son numéro, et seulement les pièces.
      const ids = s.ids.filter(Boolean);
      assert.strictEqual(new Set(ids).size, ids.length);
      assert.ok(s.t.every((x, i) => !!x === !!s.ids[i]));
    }
    return s.gagnant;
  };
  const serie = (a, b, combien) => { const r = [0, 0, 0]; for (let i = 0; i < combien; i++) r[partie(a, b, graine(1000 + i * 77))]++; return r; };
  const hasard = serie('hasard', 'classique', 150), releve = serie('classique', 'releve', 130), expert = serie('releve', 'expert', 20);
  assert.ok(hasard[1] > 135, 'classique bat le hasard : ' + hasard);
  assert.ok(releve[1] > 100, 'relevé bat classique : ' + releve);
  assert.ok(expert[1] > 15, 'expert bat relevé : ' + expert);
});

// ---------- L'écran ----------

const etat = (b) => b.page.evaluate(() => JSON.parse(localStorage.getItem('papote.jeux')).parties.dames);
async function demarrer(b) {
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(Array.from({ length: 4 }, () => envoi({ seen: true })), { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } }));
  await b.avancer(9000);
}
async function ouvrirDames(b, niveau = 'classique') {
  await b.toucher('.jeux-btn'); await b.toucher('[data-loisir=jeux]'); await b.toucher('[data-jeu=dames]'); await b.toucher(`[data-niveau=${niveau}]`);
}
const milieu = (b, i, dx = 0) => b.page.evaluate(([i, dx]) => { const r = document.querySelector('.jx-damier').getBoundingClientRect(), D = window.PapoteDames, u = document.querySelector('.jx-damier').clientWidth / 10, m = (r.width - u * 10) / 2; return [r.left + m + (D.col(i) + 0.5 + dx) * u, r.top + m + (D.rang(i) + 0.5) * u]; }, [i, dx]);
const toucherEn = async (b, i, dx) => { const [x, y] = await milieu(b, i, dx); await b.page.evaluate(([x, y]) => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })), [x, y]); };
const erreurs = async (b) => (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));

test('écran : toucher un pion puis sa case, un peu à côté aussi ; pion bloqué dit ; glisser ; « Annuler »', async () => {
  const b = await ouvrir('2026-12-26T10:00:00', { telephone: true });
  try {
    await demarrer(b);
    await ouvrirDames(b);
    assert.strictEqual(await b.texte('.jx-aide'), 'À vous : touchez un pion');
    assert.ok(!(await b.visible('.jx-annuler')));
    await new Promise((r) => setTimeout(r, 1100)); // les pions ont fini d'arriver (animation en vrai temps)
    await toucherEn(b, 47);
    assert.strictEqual(await b.texte('.jx-aide'), 'Ce pion ne peut pas avancer');
    await toucherEn(b, 32);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.jx-da-but').length), 2);
    await toucherEn(b, 27, 0.45);
    assert.strictEqual((await etat(b)).s.t[27], 1, 'le pion a avancé');
    assert.strictEqual(await b.texte('.jx-aide'), 'Basile réfléchit…');
    await b.avancer(6000);
    assert.strictEqual((await etat(b)).s.tour, 0, 'l\'ordinateur a joué');
    await b.toucher('.jx-annuler');
    assert.strictEqual((await etat(b)).s.t[27], 0);
    assert.ok(!(await b.visible('.jx-annuler')));
    // Glisser le pion : loin de tout il revient, sur une case allumée il se pose.
    const glisser = async (de, vers) => b.page.evaluate(([x0, y0, x, y]) => {
      const e = document.elementFromPoint(x0, y0);
      const t = (nom, cx, cy) => { const f = new Touch({ identifier: 1, target: e, clientX: cx, clientY: cy }); e.dispatchEvent(new TouchEvent(nom, { bubbles: true, cancelable: true, touches: nom === 'touchend' ? [] : [f], changedTouches: [f] })); };
      t('touchstart', x0, y0); t('touchmove', (x0 + x) / 2, (y0 + y) / 2); t('touchmove', x, y); t('touchend', x, y);
    }, [...await milieu(b, de), ...await milieu(b, vers)]);
    await glisser(33, 14);
    assert.strictEqual((await etat(b)).s.t[33], 1, 'il revient');
    await new Promise((r) => setTimeout(r, 400));
    await glisser(33, 29);
    assert.strictEqual((await etat(b)).s.t[29], 1);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

for (const niveau of ['classique', 'releve', 'expert']) {
  test(`écran : une partie entière avec « Aide-moi » (${niveau}), rien ne dépasse, jamais bloquée`, async () => {
    const b = await ouvrir('2026-12-26T10:00:00', { telephone: true });
    try {
      await demarrer(b);
      await ouvrirDames(b, niveau);
      let prises = 0;
      for (let n = 0; n < 220 && !(await etat(b)).fini; n++) {
        for (let k = 0; k < 40 && /Basile (prend|réfléchit)/.test(await b.texte('.jx-aide')); k++) await b.avancer(300); // une rafle se montre saut par saut
        if ((await etat(b)).s.tour === 0) {
          prises += await b.page.evaluate(() => (document.querySelector('.jx-da-pion.doit') ? 1 : 0));
          await b.toucher('.jx-aide-moi');
          assert.strictEqual(await b.texte('.jx-aide'), 'Un bon coup : touchez la case entourée');
          await b.toucher('.jx-da-but.conseil');
        }
        await b.avancer(2000); // cinq minutes sans vrai toucher : la tablette reviendrait à l'accueil
      }
      const e = await etat(b);
      await new Promise((r) => setTimeout(r, 400)); // « Autre partie » arrive en douceur
      assert.ok(e.fini, 'la partie finit');
      assert.ok(prises > 0, 'les pions qui doivent prendre sont entourés');
      assert.ok(await b.visible('.jx-autre'));
      assert.ok(!(await b.visible('.jx-aide-moi')));
      const dehors = await b.page.evaluate(() => [...document.querySelectorAll('#view-jeux .jx-btn:not([hidden]), .jx-damier, .jx-da-pile, .jx-aide')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight); }).map((x) => x.className));
      assert.deepStrictEqual(dehors, []);
      await b.toucher('.jx-autre');
      assert.strictEqual((await etat(b)).s.t.filter(Boolean).length, 40);
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  });
}

// Tanguy, 29/12 : « il faut pas que ça saute deux d'un coup mais bien un à un ».
test('écran : une rafle se fait un saut à la fois, avec un arrêt sur chaque case, et chaque pièce part à son tour', async () => {
  const b = await ouvrir('2026-12-26T10:00:00', { telephone: true });
  try {
    await demarrer(b);
    await ouvrirDames(b);
    // À Basile de jouer : son pion 17 doit prendre 22 puis 32.
    const pieces = { 17: -1, 22: 1, 32: 1, 45: 1, 0: -1 };
    const s = damier(pieces, 1), attendu = D.coups(s)[0];
    assert.strictEqual(attendu.pris.length, 2, lire(D.coups(s)).join(' / '));
    await b.page.evaluate((x) => { const g = JSON.parse(localStorage.getItem('papote.jeux')); g.parties.dames.s = x; g.parties.dames.commence = true; window.onbeforeunload = null; localStorage.setItem('papote.jeux', JSON.stringify(g)); }, s);
    await b.page.reload();
    await demarrer(b);
    // Ce que l'animation fera, saut par saut, en ms.
    await b.page.evaluate(() => { window.vols = []; const a = Element.prototype.animate; Element.prototype.animate = function (k, o) { if (/jx-da-pion/.test(this.className)) window.vols.push({ classe: this.className, k: k.map((x) => ({ t: x.transform, o: x.offset })), o: { duration: o.duration, delay: o.delay || 0 } }); return a.call(this, k, o); }; });
    await b.toucher('.jeux-btn');
    if (await b.visible('[data-loisir=jeux]')) { await b.toucher('[data-loisir=jeux]'); await b.toucher('[data-jeu=dames]'); }
    for (let i = 0; i < 60 && (await etat(b)).s.tour === 1; i++) await b.avancer(100);
    assert.strictEqual(await b.texte('.jx-aide'), 'Basile prend 2 pièces…');
    // « Recommencer » ne couvre pas le damier (vu sur le film du 29/12).
    assert.ok(await b.page.evaluate(() => { const r = document.querySelector('.jx-recommencer').getBoundingClientRect(), d = document.querySelector('.jx-damier').getBoundingClientRect(); return r.width > 0 && r.right <= d.left; }), 'à côté du damier');
    const vols = await b.page.evaluate(() => window.vols), envols = vols.filter((v) => /envol/.test(v.classe)), saut = vols.find((v) => v.k.length === 6);
    assert.ok(saut, 'deux sauts et un arrêt : ' + JSON.stringify(vols));
    assert.strictEqual(saut.k[2].t, saut.k[3].t, 'il s\'arrête sur la case du milieu');
    assert.ok((saut.k[3].o - saut.k[2].o) * saut.o.duration > 400, 'le temps de le voir');
    assert.strictEqual(envols.length, 2);
    assert.ok(envols[0].o.delay <= saut.k[3].o * saut.o.duration && envols[1].o.delay >= saut.k[3].o * saut.o.duration, 'la deuxième pièce part après le deuxième saut');
    await b.avancer(3000);
    assert.match(await b.texte('.jx-aide'), /^(Basile a pris 2 pièces. )?À vous/);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});
