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
for (const f of ['defi-mots.js', 'defi-exercices.js', 'defi-dessins.js', 'defi-tableaux.js']) vm.runInContext(fs.readFileSync(path.join(ASSETS, f), 'utf8'), page);
const { PapoteDefiMots: MOTS, PapoteDefiExercices: X, PapoteDefiDessins: D, PapoteDefiTableaux: TABLEAUX } = page.window;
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
    for (const e of jour) {
      assert.ok(!hier.includes(e.id), `${e.id} deux jours de suite`);
      for (let v = 0; v < 3; v++) {
        const d = X.creer(j, e.id, e.n, v), ou = `jour ${j}, ${e.id}, ${X.niveaux[v]}`;
        try { VERIFIE[e.id](d); } catch (err) { err.message = ou + ' : ' + err.message; throw err; }
        assert.deepStrictEqual(JSON.stringify(X.creer(j, e.id, e.n, v)), JSON.stringify(d), ou + ' : toujours pareil');
        if (d.choix) { assert.strictEqual(new Set(d.choix).size, d.choix.length, ou); assert.ok(d.bonne >= 0 && d.bonne < d.choix.length, ou); }
        assert.ok(!/['"]|undefined|NaN/.test(JSON.stringify(d.question || '').slice(1, -1) + (d.indices || []).join('') + (d.choix || []).join('')), ou);
      }
    }
    hier = jour.map((e) => e.id);
  }
});

test('mots : bien formés, sans doublon ; rien ne revient avant plusieurs mois ; aucun mot de médecin ni d’école', () => {
  const vus = new Set();
  for (const t of MOTS.lettres) for (const m of t.split('|').slice(1)) { const y = X.majuscules(m); assert.ok(!vus.has(y), m); vus.add(y); assert.ok(y.length >= 5 && y.length <= 11, m); }
  for (const t of MOTS.communs) { const p = t.split('|'); assert.strictEqual(p.length, 4, t); for (const x of p.slice(1)) assert.strictEqual(x.split('…').length, 2, t); }
  assert.strictEqual(new Set(MOTS.communs.map((t) => t.split('|')[0])).size, MOTS.communs.length);
  for (const t of MOTS.phrases) assert.ok(t.split('/').length >= 4, t);
  for (const id of ['lettres', 'commun', 'phrase']) for (let v = 0; v < 3; v++) {
    const l = Array.from({ length: 70 }, (_, n) => { const d = X.creer(n, id, n, v); return d.reponse || d.phrase.join(' '); });
    assert.strictEqual(new Set(l).size, 70, id);
  }
  const textes = ['defi.js', 'defi-exercices.js'].map((f) => fs.readFileSync(path.join(ASSETS, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')).join('');
  assert.ok(!/cerveau|prévient|maladie|santé|entretien|exercice raté|faux|perdu/i.test(textes));
  for (const t of TABLEAUX) assert.ok(fs.existsSync(path.join(ASSETS, t.f)) && t.titre && t.peintre, t.f);
});

// ---------- À l'écran ----------

const PROCHES = { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie', tel: '0612345678', responsable: true }] };
const OPTIONS = { options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true, jeux: { paires: true, mots: true } } };
async function demarrer(quand) {
  const b = await ouvrir(quand, { telephone: true });
  await b.android('onStatus', { state: 'ok' });
  await b.android('onPosts', lot(Array.from({ length: 4 }, () => envoi({ seen: true })), OPTIONS));
  await b.android('onFamily', PROCHES);
  await b.avancer(2500);
  await b.toucher('.jeux-btn');
  await b.avancer(500);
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
  const r = e.getBoundingClientRect(), corps = document.querySelector('.jx-corps'), c = corps.getBoundingClientRect(), p = e.parentElement.closest('.lz-carte, .lz-reponse, .jx-btn, .df-lot, .df-tuile, .df-case, .df-ticket, .df-comptoir, .df-indices li, .df-fin, .df-convive, .df-droite, .df-carte, .df-pose, .df-tas');
  if (!r.width) return false;
  if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) return true;
  if (corps.contains(e) && e !== corps && (r.bottom > c.bottom + 2 || r.top < c.top - 2)) return true;
  if (!e.matches('.df-fin') && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline') return true;
  if (e.matches('.df-tuile, .df-case, .lz-reponse') && e.scrollHeight > e.clientHeight + 2) return true;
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
async function resoudre(b, { juste = true, parAide = false, nom } = {}) {
  await b.avancer(600);
  const { ex: { d } } = await etat(b);
  if (nom) await capture(b, nom + '-1');
  if (['table', 'commande', 'main'].includes(d.id)) { await clic(b, '.lz-fort'); await b.avancer(600); if (nom) await capture(b, nom + '-2'); }
  const suite = async (cible, l) => {
    const pris = [];
    for (const c of cible) { const k = l.findIndex((x, i) => x === c && !pris.includes(i)); pris.push(k); await clic(b, '.df-tuile', k); }
  };
  const milieu = async () => { if (nom) await capture(b, nom + '-3'); };
  if (parAide && !d.choix && d.id !== 'main') {
    for (let i = 0; i < 40 && !(await etat(b)).ex.e.fait; i++) { await clic(b, '.lz-aide'); await b.avancer(1000); }
    if (d.id === 'carreaux') { await clic(b, '.df-carreau', d.jumeaux[0]); await clic(b, '.df-carreau', d.jumeaux[1]); }
  } else if (d.id === 'main') await clic(b, '.df-prise', juste ? d.bonne : (d.bonne + 1) % d.avant.length);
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
    const b = await demarrer(iso + 'T10:00:00');
    try {
      if (j === 0) await capture(b, `jour-${niv}`);
      if (niv) { await clic(b, '.df-niveau'); await b.avancer(600); if (j === 0) await capture(b, 'niveaux'); await clic(b, '.lz-niveaux .lz-carte', niv); await b.avancer(600); }
      await clic(b, '.lz-fort');
      for (let i = 0; i < 4; i++) { const { exos, rang } = await etat(b); await resoudre(b, { nom: `${X.niveaux[niv].slice(0, 1)}-${iso.slice(5)}-${exos[rang].id}` }); }
      const e = await etat(b);
      assert.strictEqual(e.etape, 'fin'); assert.strictEqual(e.finis, 1);
      await capture(b, `fin-${niv}-${j}`);
      assert.deepStrictEqual(await erreurs(b), []);
    } finally { await b.fermer(); }
  }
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
    for (let i = 0; i < 4; i++) await resoudre(b);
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
        for (let j = debut; j < debut + jours; j++) for (const ex of X.journee(j)) for (let v = 0; v < 3; v++) {
          const d = X.creer(j, ex.id, ex.n, v), t = d.tirage || d.pieces || d.gens || [], cible = d.phrase || d.mot || d.pieces || t;
          // Tout posé, les plus longs d'abord ; toutes les pièces sorties du porte-monnaie.
          const pose = [...t.keys()].sort((x, y) => String(t[y]).length - String(t[x]).length).slice(0, cible.length);
          for (const e of [{}, { vu: true }, { pose }, { vu: true, fait: true, bon: true, pose: d.pieces ? d.solution : pose }]) {
            const { ex: ici } = P.etat();
            poser(ici.d, d); poser(ici.e, { ...e, ...(e.pose ? { pose: [...e.pose] } : {}) });
            window.__cadre('defi', true);
            const m = mesurer(); vus[ex.id] = 1;
            if (m.length && l.length < 12) l.push([j, ex.id, v, JSON.stringify(e), m.slice(0, 3).join(' ; ')].join(' | '));
          }
        }
        return { l, familles: Object.keys(vus).length };
      }, [String(DEBORDS), DEBUT, +process.env.LONGS || 40]);
      assert.deepStrictEqual(maux.l, [], width + ' de large');
      assert.strictEqual(maux.familles, 15);
    }
  } finally { await b.fermer(); }
});
