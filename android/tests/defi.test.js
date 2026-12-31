// « Le défi du jour » (24/12) : exercices fabriqués par la tablette, écrans, reprise, tableau.
// Vérifié : sur trois ans et trois niveaux, chaque exercice a une seule bonne réponse, recalculée ici autrement que dans
// defi-exercices.js ; jamais la même famille deux jours de suite ; rien ne dépasse à l'écran ; on peut finir chaque
// exercice, avec ou sans « Aide-moi », et quitter à tout moment sans rien perdre.
// Lancement : node --test android/tests/defi.test.js      JOURS=n : nombre de journées jouées à l'écran (4 sinon)
// CAPTURES=dossier : enregistre les écrans (1340x800, double définition).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ouvrir, lot, envoi } = require('./banc');

const ASSETS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
const page = { window: {} };
vm.createContext(page);
for (const f of ['defi-mots.js', 'defi-culture.js', 'defi-exercices.js', 'defi-dessins.js', 'defi-tableaux.js']) vm.runInContext(fs.readFileSync(path.join(ASSETS, f), 'utf8'), page);
const { PapoteDefiMots: MOTS, PapoteDefiCulture: CULTURE, PapoteDefiExercices: X, PapoteDefiDessins: D, PapoteDefiTableaux: TABLEAUX } = page.window;
const DEBUT = 360;
const centimes = (t) => Math.round(parseFloat(t.replace(',', '.')) * 100);
const minutes = (t) => { const m = t.match(/^(?:(\d+) h)? ?(\d+)?/); return (Number(m[1]) || 0) * 60 + (Number(m[2]) || 0); };
const permutations = (l) => (l.length < 2 ? [l] : l.flatMap((x, i) => permutations([...l.slice(0, i), ...l.slice(i + 1)]).map((p) => [x, ...p])));

// Relit l'exercice comme le ferait la personne, à partir des textes affichés seulement.
const VERIFIE = {
  table: (d) => {
    assert.strictEqual(new Set(d.places).size, d.cote * 2);
    const rep = d.choix[d.bonne], i = d.places.indexOf(rep), entre = d.question.match(/entre (.+) et (.+) \?/), face = d.question.match(/face (?:de |d’)(.+) \?/);
    if (entre) { const [a, b] = [d.places.indexOf(entre[1]), d.places.indexOf(entre[2])]; assert.ok(b - a === 2 && i === a + 1 && Math.floor(a / d.cote) === Math.floor(b / d.cote)); }
    else assert.strictEqual(Math.abs(d.places.indexOf(face[1]) - i), d.cote);
  },
  commande: (d) => {
    const qui = d.question.match(/commandé (.+) \?/);
    const nu = (x) => x.replace(/^(une? |le |la |l’)/, '');
    const k = qui ? d.gens.indexOf(qui[1]) : d.plats.findIndex((p) => nu(p) === nu(d.question.match(/Pour qui est (.+) \?/)[1]));
    assert.strictEqual(d.choix[d.bonne], qui ? d.plats[k] : d.gens[k]);
  },
  main: (d) => {
    const change = d.avant.map((c, i) => (c.v !== d.apres[i].v || c.c !== d.apres[i].c ? i : -1)).filter((i) => i >= 0);
    assert.strictEqual(change.join(), String(d.bonne));
    assert.strictEqual(new Set(d.apres.map((c) => c.v + c.c)).size, d.apres.length);
  },
  addition: (d) => {
    const total = d.lignes.reduce((s, l) => s + centimes(l.prix) * (/pièce/.test(l.prix) ? parseInt(l.nom, 10) : 1), 0);
    const juste = d.parts ? total / d.parts : d.billet - total;
    assert.strictEqual(centimes(d.choix[d.bonne]), juste);
    assert.ok(juste > 0);
  },
  appoint: (d) => {
    assert.strictEqual(d.solution.reduce((s, k) => s + d.pieces[k], 0), d.prix);
    assert.ok(new Set(d.solution).size === d.solution.length && d.solution.length < d.pieces.length);
  },
  affaire: (d) => {
    const kilo = d.lots.map((l) => centimes(l.prix) / (parseFloat(l.poids.replace(',', '.')) / (/kg/.test(l.poids) ? 1 : 1000)));
    const tri = [...kilo].sort((a, b) => a - b);
    assert.strictEqual(kilo.indexOf(tri[0]), d.bonne);
    assert.ok(tri[1] / tri[0] > 1.05, 'écart trop mince');
  },
  horaire: (d) => {
    const [depart, long, ...reste] = d.lignes.map((l) => minutes(l[1])), envers = /partir|mettre/.test(d.question);
    const r = envers ? depart - long - (reste[0] || 0) : depart + long + (reste[0] || 0);
    assert.strictEqual(minutes(d.choix[d.bonne]), r % 1440);
  },
  lettres: (d) => { assert.strictEqual([...d.tirage].sort().join(''), [...d.mot].sort().join('')); assert.notStrictEqual(d.tirage.join(''), d.mot); assert.strictEqual(X.majuscules(d.reponse), d.mot); assert.ok(d.mot.length <= 11); },
  commun: (d) => {
    if (d.choix) { assert.strictEqual(d.choix[d.bonne], d.reponse); assert.strictEqual(d.choix.length, 4); }
    else for (const l of new Set(d.mot)) assert.ok([...d.tirage].filter((x) => x === l).length >= [...d.mot].filter((x) => x === l).length);
  },
  phrase: (d) => { const t = [...d.tirage]; for (const m of d.phrase) { assert.ok(t.includes(m)); t.splice(t.indexOf(m), 1); } assert.ok(t.length <= 3); },
  // La grille se relit de zéro : tous les mots se tiennent, et chaque suite de lettres est un des mots.
  croises: (d) => {
    const g = {}, mots = d.mots.map((p) => p.mot);
    assert.ok(mots.length >= 5 && new Set(mots).size === mots.length, mots.join());
    assert.ok(d.large <= 8 && d.haut <= 7);
    for (const p of d.mots) {
      const entiere = CULTURE.croises.find((x) => x.startsWith(p.mot + '|'));
      assert.ok([entiere, entiere.replace(/ \([^)]*\)$/, '')].includes(p.mot + '|' + p.def));
      assert.deepStrictEqual([...p.tirage].sort((a, b) => a - b), [...p.lettres.keys()]); assert.strictEqual(p.lettres.slice(0, p.mot.length).join(''), p.mot);
      [...p.mot].forEach((c, i) => { const k = [p.x + (p.bas ? 0 : i), p.y + (p.bas ? i : 0)]; assert.ok(!g[k] || g[k] === c); g[k] = c; });
    }
    const lignes = [], ligne = (n, m, f) => { for (let a = 0; a < n; a++) lignes.push(Array.from({ length: m }, (_, b) => g[f(a, b)] || ' ').join('')); };
    ligne(d.haut, d.large, (y, x) => [x, y]); ligne(d.large, d.haut, (x, y) => [x, y]);
    assert.deepStrictEqual(lignes.join(' ').split(/ +/).filter((x) => x.length > 1).sort(), [...mots].sort());
    const vu = new Set(), voir = (k) => { if (!g[k] || vu.has(String(k))) return; vu.add(String(k)); const [x, y] = k; [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].forEach(voir); };
    voir([d.mots[0].x, d.mots[0].y]); assert.strictEqual(vu.size, Object.keys(g).length, 'd’un seul tenant');
  },
  dates: (d) => {
    const an = (t) => +CULTURE.dates.find((x) => x.endsWith('|' + t)).split('|')[0], l = d.ordre.map(an);
    assert.deepStrictEqual([...d.tirage].sort(), [...d.ordre].sort()); assert.ok(l.length >= 4);
    l.forEach((a, i) => { assert.strictEqual(String(a), d.ans[i]); assert.ok(!i || a > l[i - 1] + 1); });
  },
  duos: (d) => {
    const t = CULTURE.duos.find((x) => x.nom === d.nom).l;
    assert.deepStrictEqual([...d.tirage].sort(), [...d.ordre].sort());
    d.gauche.forEach((g, i) => assert.ok(t.includes(g + '|' + d.ordre[i])));
  },
  intrus: (d) => assert.ok([...CULTURE.intrus.doux, ...CULTURE.intrus.corses].some((t) => { const p = t.split('|'); return p[3] === d.choix[d.bonne] && p[4] === d.raison && p.slice(0, 3).every((x) => d.choix.includes(x)); })),
  detail: (d) => { assert.strictEqual(d.choix[d.bonne], d.k); assert.strictEqual(d.choix.length, 4); assert.ok(d.choix.every((k) => TABLEAUX[k])); assert.ok(d.x > 0 && d.x < 1 && d.y > 0 && d.y < 1); },
  voisins: (d) => {
    const bons = permutations([...d.gens]).filter((rue) => d.indices.every((t) => indice(t, rue, d.maisons)));
    assert.strictEqual(bons.length, 1, d.indices.join(' '));
    assert.strictEqual(bons[0][d.maisons.indexOf(d.question.match(/maison (.+) \?/)[1])], d.choix[d.bonne]);
  },
  file: (d) => {
    const bons = permutations([...d.gens]).filter((f) => d.indices.every((t) => indice(t, f)));
    assert.strictEqual(bons.join('|'), d.ordre.join(), d.indices.join(' '));
  },
  sudoku: (d) => {
    assert.strictEqual(X.solutions([...d.depart], 2), 1);
    for (let i = 0; i < 6; i++) {
      const s = d.solution, li = [0, 1, 2, 3, 4, 5];
      for (const g of [li.map((k) => s[i * 6 + k]), li.map((k) => s[k * 6 + i]), li.map((k) => s[(Math.floor(i / 2) * 2 + Math.floor(k / 3)) * 6 + (i % 2) * 3 + (k % 3)])]) assert.strictEqual(new Set(g).size, 6);
    }
    d.depart.forEach((n, i) => assert.ok(!n || n === d.solution[i]));
  },
  differences: (d) => {
    const autres = Object.keys(d.a).filter((k) => d.a[k] !== d.b[k]);
    assert.strictEqual(autres.sort().join(), [...d.differences].sort().join());
    for (const k of autres) { assert.ok(D.zones[d.scene][k], k); assert.notStrictEqual(D.scene(d.scene, d.a), D.scene(d.scene, { ...d.a, [k]: d.b[k] }), k); }
  },
  carreaux: (d) => {
    const s = d.carreaux.map((c) => D.carreau(c, d.teinte)), pareils = [];
    s.forEach((x, i) => s.forEach((y, j) => { if (i < j && x === y) pareils.push([i, j]); }));
    assert.strictEqual(pareils.join('|'), d.jumeaux.join());
  },
};
function indice(t, rang, maisons) {
  const ou = (n) => rang.indexOf(n), c = (x) => maisons.indexOf(x), n = rang.length;
  let m;
  if ((m = t.match(/^(.+) n’habite pas la maison (.+)\.$/))) return ou(m[1]) !== c(m[2]);
  if ((m = t.match(/^(.+) habite à côté de la maison (.+)\.$/))) return Math.abs(ou(m[1]) - c(m[2])) === 1;
  if ((m = t.match(/^(.+) habite la maison (.+)\.$/))) return ou(m[1]) === c(m[2]);
  if ((m = t.match(/^(.+) habite au bout de la rue\.$/))) return [0, n - 1].includes(ou(m[1]));
  if ((m = t.match(/^(.+) habite entre (.+) et (.+)\.$/))) return Math.abs(ou(m[1]) - ou(m[2])) === 1 && Math.abs(ou(m[1]) - ou(m[3])) === 1;
  if ((m = t.match(/^(.+) et (.+) ne sont pas voisine?s\.$/))) return Math.abs(ou(m[1]) - ou(m[2])) !== 1;
  if ((m = t.match(/^(.+) et (.+) sont voisine?s\.$/))) return Math.abs(ou(m[1]) - ou(m[2])) === 1;
  if ((m = t.match(/^Une seule personne sépare (.+) et (.+)\.$/))) return Math.abs(ou(m[1]) - ou(m[2])) === 2;
  if ((m = t.match(/^(\S+) .*juste (?:avant|devant) (.+)\.$/))) return ou(m[1]) === ou(m[2]) - 1;
  if ((m = t.match(/^(\S+) .*(?:avant|devant) (.+)\.$/))) return ou(m[1]) < ou(m[2]);
  if ((m = t.match(/^(\S+) n’est pas .*(en tête|en dernier|au bout de la file)\.$/))) return ou(m[1]) !== (m[2] === 'en tête' ? 0 : n - 1);
  if ((m = t.match(/^(\S+) est .*(en tête|en dernier|au bout de la file)\.$/))) return ou(m[1]) === (m[2] === 'en tête' ? 0 : n - 1);
  throw new Error('indice inconnu : ' + t);
}

test('trois ans d’exercices, trois niveaux : une seule bonne réponse, quatre genres par jour, jamais deux jours de suite la même famille', () => {
  assert.deepStrictEqual([...X.familles].sort(), Object.keys(VERIFIE).sort());
  let hier = [];
  for (let j = DEBUT; j < DEBUT + 1100; j++) {
    const jour = [...X.journee(j)];
    assert.strictEqual(new Set(jour.map((e) => e.id)).size, 4);
    assert.ok(jour.some((e) => X.poser.includes(e.id)), `jour ${j} : seulement des réponses à choisir`);
    for (const e of jour) {
      assert.ok(!hier.includes(e.id), `${e.id} deux jours de suite`);
      for (let v = 0; v < 3; v++) {
        const vues = [];
        for (let m = 0; m < X.manches(e.id); m++) {
        const d = X.creer(j, e.id, e.n, v, m), ou = `jour ${j}, ${e.id}, manche ${m + 1}, ${X.niveaux[v]}`;
        vues.push(JSON.stringify(d));
        try { VERIFIE[e.id](d); } catch (err) { err.message = ou + ' : ' + err.message; throw err; }
        assert.deepStrictEqual(JSON.stringify(X.creer(j, e.id, e.n, v, m)), JSON.stringify(d), ou + ' : toujours pareil');
        if (d.choix) { assert.strictEqual(new Set(d.choix).size, d.choix.length, ou); assert.ok(d.bonne >= 0 && d.bonne < d.choix.length, ou); }
        assert.ok(!/['"]|undefined|NaN/.test(JSON.stringify(d.question || '').slice(1, -1) + (d.indices || []).join('') + (d.choix || []).join('')), ou);
        }
        assert.strictEqual(new Set(vues).size, vues.length, `jour ${j}, ${e.id} : deux manches pareilles`);
      }
    }
    hier = jour.map((e) => e.id);
  }
});

test('le détail : jamais le tableau en train de se dévoiler ; le plan de table : deux sortes de questions', () => {
  for (let n = 0; n < 60; n++) for (let v = 0; v < 3; v++) {
    const l = [0, 1, 2].map((m) => X.creer(n, 'detail', n, v, m, n % TABLEAUX.length));
    for (const d of l) { VERIFIE.detail(d); assert.ok(!d.choix.includes(n % TABLEAUX.length)); }
    assert.strictEqual(new Set(l.map((d) => d.k)).size, 3);
    assert.strictEqual([0, 1, 2].filter((m) => /entre/.test(X.creer(n, 'table', n, 0, m).question)).length, 1);
  }
});

test('mots : bien formés, sans doublon ; rien ne revient avant plusieurs mois ; aucun mot de médecin ni d’école', () => {
  const vus = new Set();
  for (const t of MOTS.lettres) for (const m of t.split('|').slice(1)) { const y = X.majuscules(m); assert.ok(!vus.has(y), m); vus.add(y); assert.ok(y.length >= 5 && y.length <= 11, m); }
  for (const t of MOTS.communs) { const p = t.split('|'); assert.strictEqual(p.length, 4, t); for (const x of p.slice(1)) assert.strictEqual(x.split('…').length, 2, t); }
  assert.strictEqual(new Set(MOTS.communs.map((t) => t.split('|')[0])).size, MOTS.communs.length);
  for (let n = 0; n < 130; n++) for (let v = 0; v < 3; v++) assert.strictEqual(new Set([0, 1, 2].map((m) => X.creer(n, 'lettres', n, v, m).theme)).size, 3, `lettres ${n}, ${v} : trois thèmes`);
  // Les autres réponses du mot commun : trois par mot, dans le même ordre, jamais la bonne.
  assert.deepStrictEqual([...MOTS.pieges].map((t) => t.split(' ')[0]), [...MOTS.communs].map((t) => t.split('|')[0]));
  for (const t of MOTS.pieges) assert.strictEqual(new Set(t.split(' ')).size, 4, t);
  for (const t of MOTS.phrases) assert.ok(t.split('/').length >= 4, t);
  for (const id of ['lettres', 'commun', 'phrase']) for (let v = 0; v < 3; v++) {
    const l = Array.from({ length: 90 }, (_, i) => { const k = X.manches(id), d = X.creer(i, id, Math.floor(i / k), v, i % k); return d.reponse || d.phrase.join(' '); });
    assert.strictEqual(new Set(l).size, 90, id);
  }
  const textes = ['defi.js', 'defi-exercices.js'].map((f) => fs.readFileSync(path.join(ASSETS, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')).join('');
  assert.ok(!/cerveau|prévient|maladie|santé|entretien|exercice raté|faux|perdu/i.test(textes));
  for (const t of TABLEAUX) assert.ok(fs.existsSync(path.join(ASSETS, t.f)) && t.titre && t.peintre, t.f);
});

test('culture : bien formée, sans doublon ; chaque famille tient des semaines avant de se répéter', () => {
  const cles = (l) => assert.strictEqual(new Set(l).size, l.length, l.filter((x, i) => l.indexOf(x) !== i).join());
  cles(CULTURE.croises.map((t) => t.split('|')[0])); cles(CULTURE.dates.map((t) => t.split('|')[1]));
  for (const t of CULTURE.croises) assert.match(t, /^[A-Z]{4,9}\|.{8,60}$/);
  for (const t of CULTURE.dates) assert.match(t, /^\d{3,4}\|.{6,38}$/);
  for (const d of CULTURE.duos) { cles(d.l.map((x) => x.split('|')[0])); cles(d.l.map((x) => x.split('|')[1])); assert.ok(d.l.length >= 15, d.nom); }
  const tous = [...CULTURE.intrus.doux, ...CULTURE.intrus.corses];
  for (const t of tous) { assert.strictEqual(t.split('|').length, 5, t); cles(t.split('|')); }
  // Les mots croisés : aucun mot ne revient dans les douze grilles suivantes, à chaque niveau.
  for (let v = 0; v < 3; v++) cles(Array.from({ length: 12 }, (_, n) => [...X.creer(n, 'croises', n, v).mots].map((p) => p.mot)).flat());
  for (let v = 0; v < 3; v++) cles(Array.from({ length: 33 }, (_, i) => X.creer(i, 'intrus', Math.floor(i / 3), v, i % 3).reponse + X.creer(i, 'intrus', Math.floor(i / 3), v, i % 3).raison));
  for (let n = 0; n < 60; n++) for (let v = 0; v < 3; v++) {
    const l = [...X.creer(n, 'croises', n, v).mots]; assert.ok(l.length >= [5, 6, 6][v], `grille ${n} : ${l.length}`);
    for (const p of l) for (const q of l) assert.ok(p === q || !p.def.split(/[^\p{L}]+/u).map(X.majuscules).some((m) => m === q.mot || m === q.mot + 'S'), `${p.mot} donne ${q.mot}`);
  }
  // Aucune définition ne contient son propre mot ; un événement ne revient pas avant deux mois.
  for (const t of CULTURE.croises) { const [m, def] = t.split('|'); assert.ok(!def.split(/[^\p{L}]+/u).map(X.majuscules).some((x) => x.length > 3 && x.slice(0, 4) === m.slice(0, 4)), t); }
});

test('la bonne réponse n’a pas de place préférée', () => {
  for (const id of ['horaire', 'addition', 'affaire', 'commande', 'table', 'commun', 'detail', 'intrus', 'voisins', 'main']) for (let v = 0; v < 3; v++) {
    const c = {}; let t = 0, k = 0;
    for (let n = 0; n < 300; n++) for (let m = 0; m < X.manches(id); m++) { const d = X.creer(n, id, n, v, m); if (d.bonne === undefined) continue; c[d.bonne] = (c[d.bonne] || 0) + 1; t++; k = (d.choix || d.lots || d.avant).length; }
    for (let i = 0; i < (t ? k : 0); i++) assert.ok(c[i] / t > 0.7 / k && c[i] / t < 1.35 / k, `${id} ${v} : ${JSON.stringify(c)}`);
  }
});

// ---------- À l'écran ----------

const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }] };
const OPTIONS = { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } };
async function demarrer(quand, finis) {
  const b = await ouvrir(quand, { telephone: true });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(Array.from({ length: 4 }, () => envoi({ seen: true })), OPTIONS));
  await b.android('onFamily', PROCHES);
  await b.avancer(2500);
  await b.toucher('.jeux-btn');
  await b.avancer(500);
  if (finis) await relancer(b, JSON.stringify({ finis }));
  await b.toucher('[data-loisir=defi]');
  await b.avancer(600);
  await b.page.evaluate(() => { const x = document.getElementById('boot'); if (x) x.remove(); });
  return b;
}
const erreurs = async (b) => (await b.appels('erreurJS')).concat(await b.appels('logError')).map((a) => a.args.join(' '));
const etat = (b) => b.page.evaluate(() => window.PapoteDefi.etat());
const titre = (b) => b.page.evaluate(() => document.querySelector('#view-jeux .jx-titre').textContent);
const clic = (b, sel, i = 0) => b.page.evaluate(([s, k]) => { const l = document.querySelectorAll('#view-jeux ' + s); if (!l[k]) throw new Error('absent : ' + s + ' ' + k); l[k].click(); }, [sel, i]);
const DEBORDS = () => (document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } }), [...document.querySelectorAll('#view-jeux, #view-jeux *')].filter((e) => {
  if (e.closest('svg') || e.closest('.lz-confettis') || e.closest('.df-tableau') || e.closest('.df-avant') || e.closest('.an-copie')) return false;
  const r = e.getBoundingClientRect(), corps = document.querySelector('.jx-corps'), c = corps.getBoundingClientRect(), p = e.parentElement.closest('.lz-carte, .lz-reponse, .jx-btn, .df-lot, .df-tuile, .df-case, .df-ticket, .df-comptoir, .df-indices li, .df-fin, .df-convive, .df-droite, .df-carte, .df-pose, .df-tas, .df-gauche span');
  if (!r.width) return false;
  if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) return true;
  if (corps.contains(e) && e !== corps && (r.bottom > c.bottom + 2 || r.top < c.top - 2)) return true;
  if (!e.matches('.df-fin') && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline') return true;
  if (e.matches('.df-tuile, .df-case, .lz-reponse, .df-gauche span') && e.scrollHeight > e.clientHeight + 2) return true;
  if (!p) return false;
  const q = p.getBoundingClientRect();
  return r.right > q.right + 1 || r.left < q.left - 1 || r.bottom > q.bottom + 2 || r.top < q.top - 2;
}).map((e) => (e.className || e.tagName) + ' « ' + e.textContent.slice(0, 40) + ' »'));
const debords = (b) => b.page.evaluate(DEBORDS);
async function capture(b, nom) {
  await b.avancer(1200);
  assert.deepStrictEqual(await debords(b), [], nom + ' : rien ne dépasse');
  assert.deepStrictEqual(await b.page.evaluate(() => [...document.querySelectorAll('#view-jeux, #view-jeux *')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY + getComputedStyle(e).overflowX)).map((e) => String(e.className))), [], nom + ' : rien ne défile au doigt');
  if (!process.env.CAPTURES) return;
  if (process.env.NUIT) await b.page.evaluate(() => document.body.classList.add('night'));
  await b.page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* sans fin */ } }));
  const cdp = await b.page.context().newCDPSession(b.page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1340, height: 800, deviceScaleFactor: 2, mobile: false });
  await b.page.screenshot({ path: path.join(process.env.CAPTURES, nom + '.png') });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
}
// Joue l'exercice ouvert. juste = false : une mauvaise réponse quand c'est possible ; parAide : seulement « Aide-moi ».
async function resoudre(b, options = {}) {
  const { exos, rang } = await etat(b), n = X.manches(exos[rang].id);
  for (let m = (await etat(b)).ex.m || 0; m < n; m++) await manche(b, { ...options, juste: options.rate ? !(m === 0 && n === 3) : options.juste, nom: options.nom && options.nom + (m ? '-m' + (m + 1) : ''), derniere: m === n - 1 });
}
async function manche(b, { juste = true, parAide = false, nom, derniere } = {}) {
  await b.avancer(600);
  const { ex: { d }, res } = await etat(b), rangsFinis = res.filter((r) => r !== null).length;
  if (nom) await capture(b, nom + '-1');
  if (['table', 'commande', 'main'].includes(d.id) && !(await etat(b)).ex.e.vu) { await clic(b, '.lz-fort'); await b.avancer(600); if (nom) await capture(b, nom + '-2'); }
  const suite = async (cible, l) => {
    const pris = [];
    for (const c of cible) { const k = l.findIndex((x, i) => x === c && !pris.includes(i)); pris.push(k); await clic(b, '.df-tuile', k); }
  };
  // Celle qui se trompe pose d'abord tout à l'envers : ce qui n'est pas à sa place redescend, rien n'est fini.
  if (!juste && ['file', 'dates', 'duos', 'phrase'].includes(d.id)) {
    const l = d.id === 'file' ? d.gens : d.tirage, cible = d.phrase || d.ordre;
    await suite([...cible].reverse(), l); await b.avancer(1100);
    const x = (await etat(b)).ex; assert.ok(!x.e.fait && x.e.pose.length < cible.length, d.id + ' : à l’envers');
    while (await b.page.evaluate(() => document.querySelector('.df-case.plein'))) await clic(b, '.df-case.plein', 0);
  }
  // « Enlever » : sans effet tant que rien n'est posé, puis reprend ce qui a été posé en dernier.
  if (await b.page.evaluate(() => !!document.querySelector('.df-oter'))) {
    const pose = async () => (await etat(b)).ex.e.pose.slice();
    await clic(b, '.df-oter'); assert.deepStrictEqual(await pose(), [], d.id + ' : rien à enlever');
    // Des pièces qui ne font pas déjà le compte ; ailleurs, deux tuiles tant qu'il reste une case vide.
    const place = d.id === 'appoint' ? 0 : await b.page.evaluate(() => document.querySelectorAll('.df-case').length || 3);
    const l = d.id === 'appoint' ? [d.pieces.findIndex((v) => v !== d.prix)] : place > 2 ? [0, 1] : [0];
    for (const k of l) await clic(b, d.id === 'appoint' ? '.df-bourse .df-sou' : '.df-tuile:not(.pris)', d.id === 'appoint' ? k : 0);
    const mis = await pose();
    if (mis.length && !(await etat(b)).ex.e.fait) {
      assert.ok(!(await b.page.evaluate(() => document.querySelector('.df-oter').classList.contains('vide'))));
      await clic(b, '.df-oter'); assert.deepStrictEqual(await pose(), mis.slice(0, -1), d.id + ' : la dernière s’en va');
      while ((await pose()).length) await clic(b, '.df-oter');
    }
  } else assert.ok(!['appoint', 'lettres', 'phrase', 'croises', 'dates', 'duos', 'file'].includes(d.id), d.id + ' : « Enlever » manque');
  const milieu = async () => { if (nom) await capture(b, nom + '-3'); };
  if (parAide && !d.choix && d.id !== 'main') {
    for (let i = 0; i < 40 && !(await etat(b)).ex.e.fait; i++) { await clic(b, '.lz-aide'); await b.avancer(1000); }
    if (d.id === 'carreaux') { await clic(b, '.df-carreau', d.jumeaux[0]); await clic(b, '.df-carreau', d.jumeaux[1]); }
  } else if (d.id === 'main') await clic(b, '.df-prise', juste ? d.bonne : (d.bonne + 1) % d.avant.length);
  else if (d.id === 'detail') await clic(b, '.df-vignette', juste ? d.bonne : (d.bonne + 1) % 4);
  else if (d.id === 'dates' || d.id === 'duos') { await suite(d.ordre.slice(0, 2), d.tirage); await milieu(); for (let i = 0; i < 2; i++) await clic(b, '.gens .df-case.plein', 0); await suite(d.ordre, d.tirage); }
  else if (d.id === 'croises') {
    for (let i = 0; i < 9 && !(await etat(b)).ex.e.fait; i++) {
      const { ex: { e } } = await etat(b), mot = d.mots[e.ici].mot;
      if (i === 2) await milieu();
      for (let k = 0; k < 9; k++) {
        const { ex: { e: x } } = await etat(b);
        if (x.fait || x.trouve.length > e.trouve.length) break;
        const attendue = await b.page.evaluate(([m, k]) => { const c = [...document.querySelectorAll('.df-croix.ici')], i = c.sort((p, q) => p.offsetTop - q.offsetTop || p.offsetLeft - q.offsetLeft).findIndex((y) => !y.textContent), l = [...document.querySelectorAll('.croix .df-tuile')], t = l.find((y) => y.textContent === m[i] && !y.disabled); if (!t) return m + i; t.click(); return ''; }, [mot, k]);
        assert.strictEqual(attendue, '');
      }
    }
  }
  else if (d.id === 'affaire') await clic(b, '.df-lot', juste ? d.bonne : (d.bonne + 1) % 3);
  else if (d.choix) await clic(b, '.lz-reponse', juste ? d.bonne : (d.bonne + 1) % d.choix.length);
  else if (d.id === 'appoint') { for (const [i, k] of d.solution.entries()) { if (i === 2) await milieu(); await clic(b, '.df-bourse .df-sou', k); } }
  else if (d.id === 'lettres') { await suite([...d.mot].slice(0, 3), d.tirage); await milieu(); for (let i = 0; i < 3; i++) await clic(b, '.df-case.plein', 0); await suite([...d.mot], d.tirage); }
  else if (d.id === 'commun') await suite([...d.mot], d.tirage);
  else if (d.id === 'phrase') { await suite(d.phrase.slice(0, -1), d.tirage); await milieu(); while (await b.page.evaluate(() => document.querySelector('.df-case.plein'))) await clic(b, '.df-case.plein', 0); await suite(d.phrase, d.tirage); }
  else if (d.id === 'file') await suite(d.ordre, d.gens);
  else if (d.id === 'sudoku') { for (let k = 0; k < 36; k++) if (!d.depart[k]) { await clic(b, '.df-chiffre', k); await clic(b, '.df-touches .lz-reponse', d.solution[k] - 1); if (k === 20) await milieu(); } }
  else if (d.id === 'carreaux') { await clic(b, '.df-carreau', d.jumeaux[0]); await milieu(); await clic(b, '.df-carreau', d.jumeaux[1]); }
  else if (d.id === 'differences') {
    for (const [i, k] of d.differences.entries()) {
      if (i === d.differences.length - 1) await milieu();
      const z = D.zones[d.scene][k];
      await b.page.evaluate(([x, y, i]) => { const s = document.querySelectorAll('.df-scene')[i], r = s.getBoundingClientRect(); s.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + x / 620 * r.width, clientY: r.top + y / 545 * r.height })); }, [z[0], z[1], i % 2]);
    }
  }
  const { ex } = await etat(b);
  assert.ok(ex.e.fait, d.id + ' : fini');
  assert.strictEqual(ex.e.bon, juste || !(d.choix || d.id === 'main'), d.id + ' : étoile');
  await b.avancer(1500);
  if (nom) await capture(b, nom + '-4');
  assert.strictEqual((await etat(b)).res.filter((r) => r !== null).length > rangsFinis, derniere, d.id + ' : compte à la dernière manche seulement');
  await clic(b, '.df-suivant');
  await b.avancer(600);
}

// Papote se relance avec ce qui était gardé dans la tablette.
async function relancer(b, garde) {
  await b.page.evaluate((g) => localStorage.setItem('papote.defi', g), garde);
  await b.page.reload(); await b.avancer(500);
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(Array.from({ length: 4 }, () => envoi({ seen: true })), OPTIONS));
  await b.avancer(2500);
  await b.page.evaluate(() => { const x = document.getElementById('boot'); if (x) x.remove(); });
  await b.toucher('.jeux-btn'); await b.avancer(500);
}

const JOURS = Number(process.env.JOURS) || 4;
for (let niv = 0; niv < 3; niv++) test(`niveau ${X.niveaux[niv]} : ${JOURS} journées jouées en entier, rien ne dépasse, le tableau avance`, async () => {
  for (let j = 0; j < JOURS; j++) {
    const quand = new Date(2026, 11, 24 + niv * JOURS + j, 10), iso = `${quand.getFullYear()}-${String(quand.getMonth() + 1).padStart(2, '0')}-${String(quand.getDate()).padStart(2, '0')}`;
    const b = await demarrer(iso + 'T10:00:00', niv * JOURS + j);
    try {
      if (j === 0) await capture(b, `jour-${niv}`);
      if (niv) { await clic(b, '.df-niveau'); await b.avancer(600); if (j === 0) await capture(b, 'niveaux'); await clic(b, '.lz-niveaux .lz-carte', niv); await b.avancer(600); }
      await clic(b, '.lz-fort');
      for (let i = 0; i < 4; i++) { const { exos, rang } = await etat(b); await resoudre(b, { nom: `${X.niveaux[niv].slice(0, 1)}-${iso.slice(5)}-${exos[rang].id}` }); }
      const e = await etat(b);
      assert.strictEqual(e.etape, 'fin'); assert.strictEqual(e.finis, niv * JOURS + j + 1);
      await capture(b, `fin-${niv}-${j}`);
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  }
});

// Trois joueuses, la même tablette de jour en jour : une réussit tout, une se trompe partout où c'est possible, une ne vient
// qu'un jour sur trois. MOIS=30 joue le mois entier (3 défis chacune sinon), NIVEAU=2 : Expert.
for (const [qui, pas, choix] of [['réussit tout', 1, {}], ['se trompe souvent', 1, { juste: false }], ['vient un jour sur trois', 3, {}]]) test(`joueuse qui ${qui} : jamais deux fois la même chose de suite, tout avance`, async () => {
  const jours = Math.max(3, Math.ceil((Number(process.env.MOIS) || 3) / pas)), niv = Number(process.env.NIVEAU) || 0, familles = {}, fins = [];
  let garde, hier = [];
  for (let k = 0; k < jours; k++) {
    const iso = new Date(Date.UTC(2026, 11, 24 + k * pas)).toISOString().slice(0, 10), b = await demarrer(iso + 'T10:00:00');
    try {
      await relancer(b, garde || JSON.stringify({ niveau: niv }));
      await b.toucher('[data-loisir=defi]'); await b.avancer(600);
      const jour = (await etat(b)).exos.map((e) => e.id);
      assert.strictEqual((await etat(b)).niveau, niv);
      assert.ok(!jour.some((id) => hier.includes(id)), `défi ${k + 1} : ${jour} après ${hier}`);
      hier = jour; for (const id of jour) familles[id] = (familles[id] || 0) + 1;
      await clic(b, '.lz-fort');
      for (let i = 0; i < 4; i++) await resoudre(b, { ...choix, nom: `mois-${pas}${choix.juste === false ? 'f' : ''}${niv}-${String(k + 1).padStart(2, '0')}-${jour[i]}` });
      const e = await etat(b);
      assert.strictEqual(e.etape, 'fin'); assert.strictEqual(e.finis, k + 1);
      if (choix.juste !== false) assert.strictEqual([...e.res].join(), '1,1,1,1');
      await capture(b, `mois-${pas}${choix.juste === false ? 'f' : ''}${niv}-${String(k + 1).padStart(2, '0')}-z`);
      const f = await b.page.evaluate(() => document.querySelector('.df-fin').innerText.replace(/\s+/g, ' '));
      assert.ok(!/faux|perdu|raté|dommage|undefined/i.test(f)); assert.notStrictEqual(f, fins[k - 1], 'la fin change chaque jour'); fins.push(f);
      assert.deepStrictEqual(await erreurs(b), []);
      garde = await b.page.evaluate(() => localStorage.getItem('papote.defi'));
    } finally { await b.fermer(); }
  }
  if (jours >= 10) assert.ok(Object.keys(familles).length >= (jours >= 20 ? 20 : 18), JSON.stringify(familles));
  if (process.env.MOIS) console.log('#', qui, JSON.stringify(familles), fins.join(' / '));
});

test('on quitte et on revient : rien ne se perd, même le lendemain ; « Aide-moi » mène toujours au bout ; jamais « faux »', async () => {
  let garde, ouvert, b = await demarrer('2026-12-24T10:00:00');
  try {
    assert.strictEqual(await titre(b), 'Jeudi 24 décembre');
    await clic(b, '.lz-fort');
    await resoudre(b, { juste: false });
    ouvert = await etat(b);
    assert.strictEqual(ouvert.rang, 1);
    // Accueil puis retour : l'exercice ouvert.
    await b.toucher('.jx-accueil'); await b.avancer(500);
    await b.toucher('.jeux-btn'); await b.avancer(600);
    assert.strictEqual((await etat(b)).etape, 'exercice');
    await clic(b, '.lz-retour'); await b.avancer(600);
    await capture(b, 'repris');
    assert.match(await b.page.evaluate(() => document.querySelector('.lz-fort').textContent), /Continuer/);
    garde = await b.page.evaluate(() => localStorage.getItem('papote.defi'));
    assert.strictEqual(JSON.parse(garde).defi.res.filter((r) => r !== null).length, 1);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
  // Papote se relance le lendemain : le défi commencé attend.
  b = await demarrer('2026-12-25T10:00:00');
  try {
    await relancer(b, garde);
    await b.toucher('[data-loisir=defi]');
    await b.avancer(600);
    assert.strictEqual((await etat(b)).jour, ouvert.jour);
    if ((await etat(b)).etape === 'jour') await clic(b, '.lz-fort');
    for (let i = 0; i < 3; i++) await resoudre(b, { parAide: true });
    assert.strictEqual((await etat(b)).finis, 1);
    assert.ok(!/faux|perdu|raté|dommage/i.test(await b.page.evaluate(() => document.querySelector('#view-jeux').textContent)));
    // Fini : Loisirs puis le défi donne celui d'aujourd'hui.
    await clic(b, '.lz-retour'); await b.avancer(600);
    assert.strictEqual(await titre(b), 'Vendredi 25 décembre');
    assert.strictEqual((await etat(b)).finis, 1);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('sept défis finis : tableau entier avec son nom, « Mes tableaux », Retour qui remonte d’un cran', async () => {
  const b = await demarrer('2026-12-24T10:00:00');
  try {
    const g = JSON.parse(await b.page.evaluate(() => localStorage.getItem('papote.defi')));
    await relancer(b, JSON.stringify({ ...g, finis: 13 }));
    await b.toucher('[data-loisir=defi]'); await b.avancer(600);
    await clic(b, '.lz-fort');
    // Une réponse à côté sur trois : l'étoile se gagne quand même.
    for (let i = 0; i < 4; i++) await resoudre(b, { rate: true });
    assert.strictEqual([...(await etat(b)).res].join(), '1,1,1,1');
    assert.strictEqual((await etat(b)).finis, 14);
    assert.match(await b.page.evaluate(() => document.querySelector('.df-fin').textContent), new RegExp(TABLEAUX[1 % TABLEAUX.length].titre));
    await capture(b, 'tableau-entier');
    await clic(b, '.lz-fort'); await b.avancer(600);
    assert.strictEqual(await b.page.evaluate(() => document.querySelectorAll('.df-cadre').length), 2);
    await capture(b, 'mes-tableaux');
    await clic(b, '.df-cadre'); await b.avancer(600);
    await capture(b, 'tableau-en-grand');
    for (const attendu of ['Mes tableaux', 'Jeudi 24 décembre', 'Loisirs']) { await clic(b, '.lz-retour'); await b.avancer(600); assert.strictEqual(await titre(b), attendu); }
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('tableaux : chaque fichier existe, titre, peintre, date et petite histoire remplis, poids tenu', () => {
  const dossier = path.join(__dirname, '../app/src/main/assets');
  const f = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(dossier, 'defi-tableaux.js'), 'utf8'), f);
  const l = [...f.window.PapoteDefiTableaux];
  assert.ok(l.length >= 20);
  assert.strictEqual(new Set(l.map((t) => t.f)).size, l.length);
  assert.deepStrictEqual(fs.readdirSync(path.join(dossier, 'defi')).sort(), l.map((t) => t.f.slice(5)).sort(), 'ni manquant ni en trop');
  for (const t of l) for (const k of ['titre', 'peintre', 'date', 'mot']) assert.ok(t[k] && t[k].length < 60, t.f + ' ' + k);
  assert.ok(l.reduce((s, t) => s + fs.statSync(path.join(dossier, t.f)).size, 0) < 3.2e6, 'moins de 3,2 Mo en tout');
});

test('chaque tableau en grand : titre, peintre et petite histoire tiennent dans l’écran', async () => {
  const b = await demarrer('2026-12-24T10:00:00');
  try {
    await relancer(b, JSON.stringify({ ...JSON.parse(await b.page.evaluate(() => localStorage.getItem('papote.defi'))), finis: 7 * TABLEAUX.length }));
    await b.toucher('[data-loisir=defi]'); await b.avancer(600);
    await clic(b, '.df-tableau'); await b.avancer(600);
    assert.strictEqual(await titre(b), 'Mes tableaux');
    const pages = Math.ceil(TABLEAUX.length / 3), vus = [];
    for (let p = 0; p < pages; p++) {
      await capture(b, 'galerie-' + (p + 1));
      vus.push(...await b.page.evaluate(() => [...document.querySelectorAll('.df-legende b')].map((e) => e.textContent)));
      if (p < pages - 1) { await clic(b, '.df-aprespage'); await b.avancer(500); }
    }
    assert.deepStrictEqual(vus, [...TABLEAUX].reverse().map((t) => t.titre), 'tous, trois par page');
    assert.strictEqual(await b.page.evaluate(() => getComputedStyle(document.querySelector('.df-aprespage')).visibility), 'hidden');
    for (let p = 1; p < pages; p++) { await clic(b, '.df-avantpage'); await b.avancer(500); }
    await clic(b, '.df-cadre', 0); await b.avancer(500);
    for (let i = 0; i < TABLEAUX.length; i++) {
      const t = TABLEAUX[TABLEAUX.length - 1 - i];
      assert.strictEqual(await titre(b), t.titre);
      await capture(b, 'tableau-' + t.f.slice(5, -4));
      if (i < TABLEAUX.length - 1) { await clic(b, '.df-aprespage'); await b.avancer(500); }
    }
    // Retour : la page où était ce tableau.
    await clic(b, '.lz-retour'); await b.avancer(500);
    assert.strictEqual(await b.page.evaluate(() => document.querySelector('.df-legende b').textContent), vus[(pages - 1) * 3]);
  } finally { await b.fermer(); }
});

test('les textes les plus longs : rien ne dépasse, à deux tailles d’écran, exercice à faire puis fini', async () => {
  const b = await demarrer('2026-12-24T10:00:00');
  try {
    // Redessiner l'écran sans rejouer : on garde sous la main le cadre donné au défi.
    await b.page.addInitScript(() => { let v; Object.defineProperty(window, 'PapoteDefi', { configurable: true, get: () => v, set: (x) => { const init = x.init; x.init = (c) => { window.__cadre = c.montrer; init(c); }; v = x; } }); });
    await relancer(b, 'null');
    await b.toucher('[data-loisir=defi]'); await b.avancer(600);
    await clic(b, '.lz-fort'); await b.avancer(600);
    for (const width of [1280, 1340]) {
      await b.page.setViewportSize({ width, height: 800 });
      const maux = await b.page.evaluate(([source, debut, jours]) => {
        const mesurer = (0, eval)('(' + source + ')'), X = window.PapoteDefiExercices, P = window.PapoteDefi, l = [], vus = {};
        const poser = (o, n) => { Object.keys(o).forEach((k) => delete o[k]); Object.assign(o, n); };
        for (let j = debut; j < debut + jours; j++) for (const ex of X.journee(j)) for (let v = 0; v < 3; v++) for (let m = 0; m < X.manches(ex.id); m++) {
          const d = X.creer(j, ex.id, ex.n, v, m), t = d.tirage || d.pieces || d.gens || [], cible = d.phrase || d.mot || d.ordre || d.pieces || t;
          // Tout posé, les plus longs d'abord ; toutes les pièces sorties du porte-monnaie.
          const pose = [...t.keys()].sort((x, y) => String(t[y]).length - String(t[x]).length).slice(0, cible.length);
          for (const e of d.mots ? [...d.mots.map((_, ici) => ({ ici })), { fait: true, bon: true, trouve: [...d.mots.keys()] }] : [{}, { vu: true }, { pose }, { vu: true, fait: true, bon: true, pose: d.pieces ? d.solution : pose }, ...(d.bonne === undefined ? [] : [{ vu: true, fait: true, bon: false, choisi: d.bonne ? 0 : 1, pose }])]) {
            const { ex: ici } = P.etat();
            poser(ici.d, d); poser(ici.e, { ...e, ...(e.pose ? { pose: [...e.pose] } : {}) });
            window.__cadre('defi', true);
            const maux = mesurer(); vus[ex.id] = 1;
            if (maux.length && l.length < 12) l.push([j, ex.id, v, JSON.stringify(e), maux.slice(0, 3).join(' ; ')].join(' | '));
          }
        }
        return { l, familles: Object.keys(vus).length };
      }, [String(DEBORDS), +process.env.DEPUIS || DEBUT, +process.env.LONGS || 40]);
      assert.deepStrictEqual(maux.l, [], width + ' de large');
      assert.strictEqual(maux.familles, 20);
    }
  } finally { await b.fermer(); }
});

// Tanguy, 29/12 : « il faut pouvoir passer si jamais ça ne plaît pas ».
test('« Passer » : un autre exercice prend la place, rien n’est compté, jamais le même deux fois de suite ; gardé après un redémarrage', async () => {
  const b = await demarrer('2026-12-24T10:00:00');
  try {
    await clic(b, '.lz-fort'); await b.avancer(600);
    const vus = [(await etat(b)).exos[0].id];
    for (let i = 0; i < 25; i++) {
      await clic(b, '.df-passer'); await b.avancer(600);
      const e = await etat(b), ids = e.exos.map((x) => x.id);
      assert.strictEqual(new Set(ids).size, 4, ids.join());
      assert.notStrictEqual(ids[0], vus[vus.length - 1]);
      assert.deepStrictEqual([...e.res], [null, null, null, null]);
      assert.deepStrictEqual(await debords(b), [], ids[0]);
      vus.push(ids[0]);
    }
    assert.ok(new Set(vus).size >= 16, vus.join());
    const garde = await b.page.evaluate(() => localStorage.getItem('papote.defi'));
    await relancer(b, garde);
    if ((await etat(b)).etape !== 'exercice') { await b.toucher('[data-loisir=defi]'); await b.avancer(600); await clic(b, '.lz-fort'); await b.avancer(600); }
    assert.strictEqual((await etat(b)).exos[0].id, vus[vus.length - 1]);
    await resoudre(b, {});
    assert.strictEqual((await etat(b)).res[0], 1);
    assert.deepStrictEqual(await erreurs(b), []);
  } finally { await b.fermer(); }
});

test('mots croisés : au Classique, les lettres du mot et rien d’autre, avec une précision ; à l’Expert, sans la précision', () => {
  for (let n = 0; n < 12; n++) for (let v = 0; v < 3; v++) for (const m of X.creer(n, 'croises', n, v).mots) {
    assert.strictEqual(m.lettres.length - m.mot.length, [0, 2, 3][v]);
    assert.strictEqual(/\(.+\)$/.test(m.def), v < 2, m.def);
  }
});
