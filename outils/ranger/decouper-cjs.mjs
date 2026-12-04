#!/usr/bin/env node
// Découpe un très gros fichier du serveur (functions/gestion.js, functions/index.js : modules « require ») en un
// fichier par chapitre, sans retaper une ligne (Tanguy, 04/12).
// Usage : node decouper-cjs.mjs <gros fichier> <dossier des chapitres> [--ecrire] [--accepte=f1,f2]
//
// Principe :
//  - un chapitre commence à une ligne « // ---------- Titre ---------- » (moins de 10 lignes : reste avec le suivant) ;
//  - le fichier d'entrée charge les chapitres dans l'ordre du fichier et réunit leurs « exports.xxx » dans le même
//    ordre : les fonctions publiées gardent leur nom, les instructions du chargement leur ordre ;
//  - un chapitre lit ce dont il a besoin des chapitres PRÉCÉDENTS par « require('./NN-…')._interne » ;
//  - une fonction d'un chapitre SUIVANT est appelée à travers un relais d'une ligne, qui ne va la chercher qu'au
//    moment de l'appel (tous les chapitres sont alors chargés) ;
//  - le texte du code n'est pas modifié, sauf le chemin des require relatifs (« ./mail » devient « ../mail »).
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import _traverse from '@babel/traverse';
const traverse = _traverse.default;

const [fichier, dossier] = process.argv.slice(2);
const ECRIRE = process.argv.includes('--ecrire');
const ACCEPTE = new Set((process.argv.find((a) => a.startsWith('--accepte=')) || '').slice(10).split(',').filter(Boolean));
const src = fs.readFileSync(fichier, 'utf8');
const base = path.basename(fichier, '.js');
const sous = path.basename(dossier);
const MARQUE = /^\/\/ -{6,} (.+?)(?: -{4,}.*)?$/;
const MINI = 10;
const fail = (m) => { console.error('ARRÊT : ' + m); process.exit(1); };

const lignes = src.split('\n');
const coupes = [0];
lignes.forEach((l, i) => { if (i > 0 && MARQUE.test(l) && i - coupes[coupes.length - 1] >= MINI) coupes.push(i); });
const debutLigne = [0]; for (const l of lignes) debutLigne.push(debutLigne[debutLigne.length - 1] + l.length + 1);
const nomDe = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 5).join('-') || 'suite';
const chap = coupes.map((d, k) => ({
  k, debut: debutLigne[d], fin: k + 1 < coupes.length ? debutLigne[coupes[k + 1]] : src.length,
  nom: `${String(k).padStart(2, '0')}-${k === 0 ? 'debut' : nomDe(MARQUE.exec(lignes[d])[1])}`,
  titre: k === 0 ? 'Début' : MARQUE.exec(lignes[d])[1],
}));
const chapDe = (pos) => { let k = 0; while (k + 1 < chap.length && chap[k + 1].debut <= pos) k++; return k; };

const ast = parse(src, { sourceType: 'script' });
let prog; traverse(ast, { Program(p) { prog = p; p.stop(); } });
for (const n of ast.program.body) if (chapDe(n.start) !== chapDe(n.end - 1)) fail(`une instruction chevauche deux chapitres (ligne ${n.loc.start.line})`);
if (ast.program.directives.length) fail('directive en tête de fichier non gérée');
const edits = [];
traverse(ast, {
  ThisExpression(p) { if (!p.getFunctionParent()) fail(`this au premier niveau ligne ${p.node.loc.start.line}`); },
  Identifier(p) {
    const n = p.node.name;
    if (['__dirname', '__filename', 'module'].includes(n) && p.isReferencedIdentifier() && !p.scope.hasBinding(n)) fail(`${n} ligne ${p.node.loc.start.line}`);
    if (n === 'exports' && p.isReferencedIdentifier() && !p.scope.hasBinding(n)) {
      const m = p.parentPath; const affect = m.isMemberExpression() && m.parentPath.isAssignmentExpression() && m.parentPath.node.left === m.node && m.parentPath.parentPath.isExpressionStatement() && m.parentPath.parentPath.parentPath.isProgram();
      // Accepté aussi : « Object.assign(exports, require('./x')) » au premier niveau (le chapitre publie ces noms).
      const assign = m.isCallExpression() && m.node.arguments[0] === p.node && m.parentPath.isExpressionStatement() && m.parentPath.parentPath.isProgram()
        && m.node.callee.type === 'MemberExpression' && m.node.callee.object.name === 'Object' && m.node.callee.property.name === 'assign';
      if (!affect && !assign) fail(`« exports » lu ou affecté ailleurs qu'au premier niveau ligne ${p.node.loc.start.line}`);
    }
  },
  CallExpression(p) {
    const c = p.node.callee;
    if (c.type === 'Identifier' && c.name === 'require' && !p.scope.hasBinding('require')) {
      const a = p.node.arguments[0];
      if (!a || a.type !== 'StringLiteral') fail(`require calculé ligne ${p.node.loc.start.line}`);
      if (a.value.startsWith('./')) edits.push({ pos: a.start, fin: a.end, texte: `'../${a.value.slice(2)}'` });
      else if (a.value.startsWith('.')) fail(`require relatif inattendu ligne ${p.node.loc.start.line}`);
    } else if (c.type === 'MemberExpression' && c.object.name === 'require') fail(`require.${c.property.name} ligne ${p.node.loc.start.line}`);
  },
});
const B = prog.scope.bindings;
const info = {};
for (const [nom, b] of Object.entries(B)) {
  const t = b.path.node.type;
  const genre = t === 'FunctionDeclaration' ? 'fonction' : b.kind === 'let' ? 'let' : 'const';
  if (b.path.parentPath.node.kind === 'var') fail(`var au premier niveau : ${nom}`);
  const d = chapDe(b.path.node.start);
  const refs = [...b.referencePaths, ...b.constantViolations];
  const users = new Set(refs.map((r) => chapDe(r.node.start))); users.delete(d);
  if (genre === 'let' && users.size) fail(`variable « let » partagée entre chapitres : ${nom}`);
  if (genre === 'fonction' && b.constantViolations.length) fail(`fonction réaffectée : ${nom}`);
  info[nom] = { d, genre, users, avant: [...users].some((c) => c < d), b };
}
// Ce qu'un chapitre précédent utilise d'un chapitre suivant : seulement des fonctions, seulement appelées.
const enAvant = Object.entries(info).filter(([, i]) => i.avant).map(([nom]) => nom);
const relais = []; const cites = [];
for (const nom of enAvant) {
  const i = info[nom];
  const avant = i.b.referencePaths.filter((r) => chapDe(r.node.start) < i.d);
  for (const r of avant) if (!r.findParent((q) => q.isFunction())) fail(`${nom} lu au chargement avant son chapitre (ligne ${r.node.loc.start.line})`);
  const init = i.b.path.node.init;
  const estFonction = i.genre === 'fonction' || (i.genre === 'const' && init && ['ArrowFunctionExpression', 'FunctionExpression'].includes(init.type));
  const fn = i.genre === 'fonction' ? i.b.path : estFonction ? i.b.path.get('init') : null;
  let special = false;
  if (fn) fn.traverse({ ThisExpression(p) { special = true; }, Identifier(p) { if (p.node.name === 'arguments') special = true; } });
  if (fn && fn.node.generator) special = true;
  const tousAppels = avant.every((r) => r.parentPath.isCallExpression() && r.parentPath.node.callee === r.node);
  if (estFonction && tousAppels && !special) { relais.push(nom); continue; }
  // Sinon (une constante, ou une fonction citée sans être appelée) : chaque lecture va chercher la valeur au moment où elle sert.
  for (const r of avant) {
    if (r.parentPath.isObjectProperty() && r.parentPath.node.shorthand) fail(`${nom} en écriture abrégée { ${nom} } ligne ${r.node.loc.start.line}`);
    edits.push({ pos: r.node.start, fin: r.node.end, texte: `require('./${chap[i.d].nom}')._interne.${nom}` });
    cites.push(`${nom} ligne ${r.node.loc.start.line}`);
  }
}
// Contrôle : rien d'exécuté au chargement n'atteint un chapitre suivant (le relais le chargerait trop tôt).
const SYNC = new Set(['forEach', 'map', 'filter', 'some', 'every', 'find', 'findIndex', 'reduce', 'flatMap', 'sort']);
const auChargement = (p) => {
  for (let q = p.parentPath; q; q = q.parentPath) {
    if (!q.isFunction()) continue;
    if (q.isFunctionDeclaration()) return q.parentPath.isProgram() ? q.node.id.name : null;
    const par = q.parentPath;
    // « const f = () => … » au premier niveau : suivie comme une fonction nommée (relecture du 04/12).
    if (par.isVariableDeclarator() && par.node.init === q.node && par.node.id.type === 'Identifier' && par.parentPath.parentPath.isProgram()) return par.node.id.name;
    const surPlace = par.isCallExpression() && (par.node.callee === q.node || (par.node.arguments.includes(q.node) && par.node.callee.type === 'MemberExpression' && SYNC.has(par.node.callee.property.name)));
    const promesse = par.isNewExpression() && par.node.callee.name === 'Promise';
    if (!surPlace && !promesse) return null;
  }
  return '@';
};
const appels = new Map();
for (const [nom, i] of Object.entries(info)) for (const r of i.b.referencePaths) {
  const ou = auChargement(r); if (ou === null) continue;
  const cle = ou === '@' ? '@' + chapDe(r.node.start) : ou;
  const appel = r.parentPath.isCallExpression() && r.parentPath.node.callee === r.node;
  if (i.genre === 'fonction' && !appel && cle.startsWith('@')) continue;
  if (!appels.has(cle)) appels.set(cle, new Set()); appels.get(cle).add(nom);
}
const atteintes = [];
for (const c of chap) {
  const vus = new Map(); const pile = [...(appels.get('@' + c.k) || [])].map((n) => [n, 'chargement']);
  while (pile.length) { const [n, par] = pile.pop(); if (vus.has(n)) continue; vus.set(n, par); if (appels.has(n) && !ACCEPTE.has(n)) for (const m of appels.get(n) || []) pile.push([m, n]); }
  const chemin = (n) => { const l = [n]; while (vus.get(l[0]) !== 'chargement') l.unshift(vus.get(l[0])); return l.join(' > '); };
  for (const n of vus.keys()) if (info[n].d > c.k && !ACCEPTE.has(n)) atteintes.push(`chapitre ${c.k} (${c.nom}) peut atteindre ${n} (${info[n].genre}, chapitre ${info[n].d}) pendant le chargement : ${chemin(n)}`);
}

edits.sort((a, b) => a.pos - b.pos);
const corps = (c) => { let out = ''; let pos = c.debut; for (const e of edits) { if (e.pos < c.debut || e.pos >= c.fin) continue; out += src.slice(pos, e.pos) + e.texte; pos = e.fin; } return out + src.slice(pos, c.fin); };
const plier = (debut, noms, fin) => {
  const une = `${debut}{ ${noms.join(', ')} }${fin}`;
  if (une.length <= 120) return une;
  const l = []; let cur = ' ';
  for (const n of noms) { if ((cur + ' ' + n + ',').length > 118) { l.push(cur); cur = ' '; } cur += ' ' + n + ','; }
  l.push(cur);
  return `${debut}{\n${l.join('\n')}\n}${fin}`;
};
const sorties = {};
const exportsParChap = chap.map(() => []);
for (const n of ast.program.body) if (n.type === 'ExpressionStatement' && n.expression.type === 'AssignmentExpression' && n.expression.left.type === 'MemberExpression' && n.expression.left.object.name === 'exports') exportsParChap[chapDe(n.start)].push(n.expression.left.property.name);
for (const c of chap) {
  const tete = [];
  const utilise = (nom) => { const b = info[nom].b; return [...b.referencePaths, ...b.constantViolations].some((r) => chapDe(r.node.start) === c.k); };
  for (const p of chap) {
    if (p.k >= c.k) break;
    const noms = Object.keys(info).filter((n) => info[n].d === p.k && utilise(n));
    if (noms.length) tete.push(plier('const ', noms, ` = require('./${p.nom}')._interne;`));
  }
  const rel = relais.filter((n) => info[n].d > c.k && utilise(n));
  const sansEntete = new Set(enAvant.filter((n) => !relais.includes(n)));
  if (rel.length) {
    tete.push('// Fonctions d\'un chapitre chargé après celui-ci : cherchées seulement au moment de l\'appel.');
    for (const n of rel) tete.push(`const ${n} = (...a) => require('./${chap[info[n].d].nom}')._interne.${n}(...a);`);
  }
  const interne = Object.keys(info).filter((n) => info[n].d === c.k && info[n].users.size);
  const pied = interne.length ? '\n// Ce que les autres chapitres utilisent d\'ici (pas publié : seul « exports.xxx » l\'est).\n' + plier('Object.defineProperty(exports, \'_interne\', { value: ', interne, ' });') + '\n' : '';
  const texte = corps(c);
  if (c.k === 0) {
    const m = /^((?:\/\/[^\n]*\n)+)/.exec(texte); const ent = m ? m[1] : '';
    sorties[c.nom + '.js'] = ent + (tete.length ? tete.join('\n') + '\n' : '') + texte.slice(ent.length) + pied;
  }
  else sorties[c.nom + '.js'] = `// ${base}.js, chapitre ${c.k} : ${c.titre}\n` + (tete.length ? tete.join('\n') + '\n\n' : '\n') + texte + pied;
}
const enTete = /^((?:\/\/[^\n]*\n)+)/.exec(src)?.[1] || '';
const entree = enTete
  + `//\n// Rangé par chapitres le 04/12 (dossier ${sous}/, outils/ranger/decouper-cjs.mjs). Ce fichier charge les chapitres dans\n`
  + '// l\'ordre d\'avant et réunit ce qu\'ils publient : ne pas changer cet ordre.\n'
  + 'Object.assign(exports,\n' + chap.map((c) => `  require('./${sous}/${c.nom}'),`).join('\n') + '\n);\n';

const problemes = [];
for (const [nom, texte] of Object.entries({ ...sorties, entree })) {
  let a; try { a = parse(texte, { sourceType: 'script' }); } catch (e) { problemes.push(`${nom} : ${e.message}`); continue; }
  traverse(a, { Program(p) {
    for (const g of Object.keys(p.scope.globals)) if (info[g]) problemes.push(`${nom} : ${g} n'est plus relié`);
    for (const [n, b] of Object.entries(p.scope.bindings)) if (!b.referenced && b.path.findParent((q) => q.isVariableDeclaration())?.node.start < (a.program.body.find((s) => s.type !== 'VariableDeclaration')?.start ?? 0) && nom !== chap[0].nom + '.js' && /_interne|=> require/.test(texte.slice(b.path.parentPath.node.start, b.path.parentPath.node.end))) problemes.push(`${nom} : ${n} importé pour rien`);
  } });
}
const origine = new Map(); for (const l of lignes) origine.set(l, (origine.get(l) || 0) + 1);
const nouvelles = [];
for (const [nom, texte] of Object.entries(sorties)) for (const l of texte.split('\n')) { if (origine.get(l) > 0) origine.set(l, origine.get(l) - 1); else nouvelles.push(`${nom}: ${l}`); }
const perdues = [...origine].filter(([, n]) => n > 0).flatMap(([l, n]) => Array(n).fill(l));
const bilan = { chapitres: chap.length, relais: relais.length, lecturesReecrites: cites, requireDeplaces: edits.length, publiees: exportsParChap.flat().length, lignesOrigine: lignes.length, lignesNouvellesOuChangees: nouvelles.length, lignesOrigineDisparues: perdues.length, atteintes, problemes };
if (ECRIRE) {
  if (problemes.length) fail(problemes.join('\n'));
  if (atteintes.length) fail(atteintes.join('\n'));
  fs.rmSync(dossier, { recursive: true, force: true }); fs.mkdirSync(dossier, { recursive: true });
  for (const [nom, texte] of Object.entries(sorties)) fs.writeFileSync(path.join(dossier, nom), texte);
  fs.writeFileSync(fichier, entree);
}
fs.writeFileSync(process.env.RAPPORT || '/dev/null', JSON.stringify({ ...bilan, nouvelles, perdues }, null, 1));
console.log(JSON.stringify(bilan, null, 1));
