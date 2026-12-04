// L'admin (cette branche) est publiée avec les fonctions de main. Le 29/11/2026, les fonctions ont cessé de renvoyer
// le réglage « tauxUrssaf » (passage à la SASU) alors que l'admin le lisait encore : « undefined % » dans Réglages,
// NaN dans la rentabilité. Ici : chaque réglage lu par l'admin doit exister dans REGLAGES de functions/gestion.js.
// Fonctions comparées, dans l'ordre : le fichier donné par PAPOTE_FONCTIONS, functions/gestion.js s'il est là (lot
// fusionné), sinon origin/main (récupéré par git). Sans dépendance : node --test tests/reglages-admin.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const racine = path.join(__dirname, '..');
// web/js/gestion.js est rangé par chapitres (web/js/gestion/, 04/12) : on lit tous ses chapitres.
const chapitresAdmin = path.join(racine, 'web', 'js', 'gestion');
const admin = fs.readdirSync(chapitresAdmin).sort().map((f) => fs.readFileSync(path.join(chapitresAdmin, f), 'utf8')).join('\n');

function fonctionsDeMain() {
  for (const f of [process.env.PAPOTE_FONCTIONS, path.join(racine, 'functions', 'gestion.js')]) {
    // Serveur rangé par chapitres (functions/gestion/, 04/12) : gestion.js ne contient plus que leur liste.
    if (f && fs.existsSync(f)) {
      const d = f.replace(/\.js$/, '');
      const chap = fs.existsSync(d) && fs.statSync(d).isDirectory() ? fs.readdirSync(d).filter((x) => x.endsWith('.js')).sort().map((x) => fs.readFileSync(path.join(d, x), 'utf8')) : [];
      return [fs.readFileSync(f, 'utf8'), ...chap].join('\n');
    }
  }
  const git = (...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] });
  try { git('fetch', '--quiet', '--depth=1', 'origin', 'main'); } catch { /* hors ligne : on tente la copie déjà là */ }
  for (const ref of ['FETCH_HEAD', 'origin/main']) {
    try {
      const entree = git('show', `${ref}:functions/gestion.js`);
      let chap = [];
      try { chap = git('ls-tree', '--name-only', ref, 'functions/gestion/').split('\n').filter((x) => x.endsWith('.js')).sort().map((x) => git('show', `${ref}:${x}`)); } catch { /* pas encore rangé */ }
      return [entree, ...chap].join('\n');
    } catch { /* référence absente */ }
  }
  return null;
}

// Clés de « const REGLAGES = { … } », plus les deux champs que lireReglages ajoute.
function reglagesServeur(source) {
  const bloc = /const REGLAGES = \{([\s\S]*?)\n\};/.exec(source);
  assert.ok(bloc, 'REGLAGES introuvable dans functions/gestion.js');
  return new Set([...bloc[1].matchAll(/^\s+(\w+):/gm)].map((m) => m[1]).concat(['expediteur', 'masquees']));
}

// Réglages lus par l'admin : « donnees.reglages.x », « r.x » dans les fonctions qui posent « const r = donnees.reglages; »
// (jusqu'à leur accolade de fin en début de ligne), et les clés enregistrées par reglage('Libellé', 'cle', …).
function reglagesLus(source) {
  const lus = new Set([...source.matchAll(/\breglages\.(\w+)/g)].map((m) => m[1]));
  for (const m of source.matchAll(/const r = donnees\.reglages;([\s\S]*?)\n\}/g)) {
    for (const x of m[1].matchAll(/\br\.(\w+)/g)) lus.add(x[1]);
  }
  for (const m of source.matchAll(/\breglage\('(?:[^'\\]|\\.)*', '(\w+)'/g)) lus.add(m[1]);
  return lus;
}

test('l\'analyse trouve bien les réglages lus par l\'admin', () => {
  const lus = reglagesLus(admin);
  for (const k of ['seuilTva', 'tauxIs', 'forfaitSim', 'vieTablette', 'miseEnService', 'fraisEnvoi', 'fraisRetour']) {
    assert.ok(lus.has(k), `réglage « ${k} » non repéré : l'analyse de ce test est à revoir`);
  }
  assert.deepStrictEqual([...reglagesLus('function f() {\n  const r = donnees.reglages;\n  return r.ancien + donnees.reglages.autre;\n}')].sort(), ['ancien', 'autre']);
});

test('l\'admin ne lit aucun réglage que les fonctions de main ne renvoient pas', (t) => {
  const source = fonctionsDeMain();
  if (!source) return t.skip('functions/gestion.js de main introuvable (pas de réseau) : comparaison non faite');
  const serveur = reglagesServeur(source);
  const inconnus = [...reglagesLus(admin)].filter((k) => !serveur.has(k));
  assert.deepStrictEqual(inconnus, [], `réglages lus par l'admin mais absents des fonctions : ${inconnus.join(', ')}`);
});

test('plus aucune trace de la micro-entreprise dans l\'admin (SASU à l\'impôt sur les sociétés)', () => {
  const page = fs.readFileSync(path.join(racine, 'web', 'admin.html'), 'utf8');
  assert.doesNotMatch(admin + page, /tauxUrssaf|URSSAF|2042-C-PRO|micro-entreprise/);
});
