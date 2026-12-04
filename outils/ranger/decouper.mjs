#!/usr/bin/env node
// Découpe un très gros module (web/js/famille.js…) en un module par chapitre, sans retaper une ligne (Tanguy, 04/12).
// Usage : node decouper.mjs <gros fichier> <dossier des chapitres> [--ecrire]
// Sans --ecrire : contrôle seulement et dit ce qui serait fait.
//
// Principe (rien ne change pour le navigateur) :
//  - un chapitre commence à une ligne « // ---------- Titre ---------- » (moins de 10 lignes : reste avec le suivant) ;
//  - le fichier d'entrée charge les mêmes bibliothèques dans le même ordre, puis les chapitres dans l'ordre du
//    fichier : les instructions exécutées au chargement tournent donc dans le même ordre qu'avant ;
//  - un chapitre n'importe directement que des chapitres PRÉCÉDENTS (sinon l'ordre de chargement changerait) ;
//    ce qu'il utilise d'un chapitre suivant passe par liens.js, rempli quand ce chapitre suivant se charge ;
//  - une variable modifiée par plusieurs chapitres (ou lue par un chapitre précédent) va dans etat.js avec une
//    fonction « fixerXxx » : un import ne peut pas être modifié, seule l'affectation est donc réécrite.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import _traverse from '@babel/traverse';
const traverse = _traverse.default;

const [fichier, dossier] = process.argv.slice(2);
const ECRIRE = process.argv.includes('--ecrire');
// --accepte=f1,f2 : fonctions dont on a vérifié à la main qu'elles n'atteignent aucun chapitre suivant pendant le
// chargement (raison à écrire dans le message du commit). L'outil ne regarde pas ce qu'elles appellent ; tout autre
// chemin vers un chapitre suivant reste signalé.
const ACCEPTE = new Set((process.argv.find((a) => a.startsWith('--accepte=')) || '').slice(10).split(',').filter(Boolean));
const src = fs.readFileSync(fichier, 'utf8');
const base = path.basename(fichier, '.js');
const MARQUE = /^\/\/ -{6,} (.+?)(?: -{4,}.*)?$/;
const MINI = 10;
const fail = (m) => { console.error('ARRÊT : ' + m); process.exit(1); };

// ---- chapitres (par lignes) ----
const lignes = src.split('\n');
const coupes = [0];
lignes.forEach((l, i) => { if (i > 0 && MARQUE.test(l) && i - coupes[coupes.length - 1] >= MINI) coupes.push(i); });
const debutLigne = [0]; for (const l of lignes) debutLigne.push(debutLigne[debutLigne.length - 1] + l.length + 1);
const nomDe = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 5).join('-') || 'suite';
const chap = coupes.map((d, k) => ({
  k, debut: debutLigne[d], fin: k + 1 < coupes.length ? debutLigne[coupes[k + 1]] : src.length,
  nom: `${String(k).padStart(2, '0')}-${k === 0 ? 'debut' : nomDe(MARQUE.exec(lignes[d])[1])}.js`,
  titre: k === 0 ? 'Début' : MARQUE.exec(lignes[d])[1],
}));
const chapDe = (pos) => { let k = 0; while (k + 1 < chap.length && chap[k + 1].debut <= pos) k++; return k; };

// ---- analyse ----
const ast = parse(src, { sourceType: 'module' });
let prog; traverse(ast, { Program(p) { prog = p; p.stop(); } });
for (const n of ast.program.body) if (chapDe(n.start) !== chapDe(n.end - 1)) fail(`une instruction chevauche deux chapitres (ligne ${n.loc.start.line})`);
traverse(ast, {
  AwaitExpression(p) { if (!p.getFunctionParent()) fail(`await au premier niveau ligne ${p.node.loc.start.line}`); },
  MetaProperty(p) { fail(`import.meta ligne ${p.node.loc.start.line}`); },
});
const B = prog.scope.bindings;
const edits = []; // { pos, fin, texte } sur src ; fin === pos : insertion
const ins = (pos, texte, ordre = 0) => edits.push({ pos, fin: pos, texte, ordre });
const rem = (pos, fin, texte) => edits.push({ pos, fin, texte, ordre: 0 });

// Imports d'origine
const importsOrigine = ast.program.body.filter((n) => n.type === 'ImportDeclaration');
for (const n of importsOrigine) if (chapDe(n.start) !== 0) fail('import hors du début');
const exportsOrigine = [];
for (const n of ast.program.body) {
  if (n.type === 'ExportNamedDeclaration' && n.declaration && !n.source) {
    const d = n.declaration;
    const noms = d.type === 'VariableDeclaration' ? d.declarations.map((x) => x.id.name) : [d.id.name];
    exportsOrigine.push(...noms.map((nom) => ({ nom, k: chapDe(n.start) })));
    rem(n.start, d.start, ''); // « export » retiré ici, remis dans la liste d'export du chapitre et dans l'entrée
  } else if (/^Export/.test(n.type)) fail(`forme d'export non gérée ligne ${n.loc.start.line}`);
}

const PUR = (n) => !n || ['NullLiteral', 'BooleanLiteral', 'NumericLiteral', 'StringLiteral'].includes(n.type)
  || (n.type === 'Identifier' && n.name === 'undefined')
  || (n.type === 'UnaryExpression' && PUR(n.argument))
  || (n.type === 'ArrayExpression' && n.elements.length === 0) || (n.type === 'ObjectExpression' && n.properties.length === 0)
  || (n.type === 'NewExpression' && n.callee.type === 'Identifier' && ['Map', 'Set', 'WeakMap', 'WeakSet'].includes(n.callee.name) && n.arguments.length === 0)
  || (n.type === 'TemplateLiteral' && n.expressions.length === 0);
const maj = (s) => s[0].toUpperCase() + s.slice(1);

const info = {}; // nom -> { d, genre: 'fonction'|'const'|'let', etat, users:Set, avant:bool, apres:bool }
for (const [nom, b] of Object.entries(B)) {
  if (b.kind === 'module') continue;
  const t = b.path.node.type;
  const genre = t === 'FunctionDeclaration' ? 'fonction' : t === 'ClassDeclaration' ? 'const' : b.kind === 'const' ? 'const' : 'let';
  if (t === 'VariableDeclarator' && b.path.node.id.type !== 'Identifier') fail(`déclaration déstructurée au premier niveau : ${nom}`);
  if (t === 'VariableDeclarator' && b.path.parentPath.node.kind === 'var') fail(`var au premier niveau : ${nom}`);
  if (genre !== 'let' && b.constantViolations.length) fail(`${nom} réaffecté alors que ce n'est pas un let`);
  const d = chapDe(b.path.node.start);
  const lecteurs = new Set(b.referencePaths.map((r) => chapDe(r.node.start)));
  const ecrivains = new Set(b.constantViolations.map((r) => chapDe(r.node.start)));
  const users = new Set([...lecteurs, ...ecrivains]); users.delete(d);
  const avant = [...users].some((c) => c < d);
  const etat = genre === 'let' && ([...ecrivains].some((c) => c !== d) || avant);
  info[nom] = { d, genre, etat, users, avant, b };
}

// ---- etat.js : variables partagées ----
const etatLignes = [];
const fixer = (nom) => 'fixer' + maj(nom);
const declsVues = new Set();
for (const [nom, i] of Object.entries(info).sort((a, b) => a[1].b.path.node.start - b[1].b.path.node.start)) {
  if (!i.etat) continue;
  if (B[fixer(nom)]) fail(`nom déjà pris : ${fixer(nom)}`);
  const decl = i.b.path.node; const stmt = i.b.path.parentPath.node;
  i.pur = PUR(decl.init);
  // Le commentaire de fin de ligne suit la variable (« let session = null; // { fid, family… } »).
  const finL = src.indexOf('\n', stmt.end) < 0 ? src.length : src.indexOf('\n', stmt.end);
  const suite = src.slice(stmt.end, finL).trim();
  const note = suite.startsWith('//') && stmt.declarations.every((x) => info[x.id.name].etat && PUR(x.init)) && stmt.declarations[0] === decl ? ' ' + suite : '';
  etatLignes.push(`export let ${nom}${decl.init && i.pur ? ' = ' + src.slice(decl.init.start, decl.init.end) : ''};${note}`);
  etatLignes.push(`export function ${fixer(nom)}(v) { return ${nom} = v; }`);
  if (declsVues.has(stmt)) continue; declsVues.add(stmt);
  // La déclaration d'origine : ce qui reste sur place
  const morceaux = [];
  for (const dcl of stmt.declarations) {
    const j = info[dcl.id.name];
    if (!j.etat) morceaux.push(`${stmt.kind} ${src.slice(dcl.start, dcl.end)};`);
    else if (dcl.init && !PUR(dcl.init)) morceaux.push(`${fixer(dcl.id.name)}(${src.slice(dcl.init.start, dcl.init.end)});`);
  }
  if (src[stmt.end - 1] !== ';') fail(`déclaration sans point-virgule ligne ${stmt.loc.start.line}`);
  if (morceaux.length) rem(stmt.start, stmt.end, morceaux.join(' '));
  else {
    // ligne entière si elle ne porte que cette déclaration
    const dl = src.lastIndexOf('\n', stmt.start) + 1; let fl = src.indexOf('\n', stmt.end); if (fl < 0) fl = src.length;
    const reste = src.slice(stmt.end, fl).trim();
    if (src.slice(dl, stmt.start).trim() === '' && (reste === '' || reste.startsWith('//'))) rem(dl, fl + 1, '');
    else rem(stmt.start, stmt.end, '');
  }
  // Affectations (partout, chapitre d'origine compris)
}
const reecritures = [];
for (const [nom, i] of Object.entries(info)) {
  if (!i.etat) continue;
  for (const v of i.b.constantViolations) {
    const n = v.node; const f = fixer(nom);
    if (n.type === 'VariableDeclarator') continue;
    if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && n.left.name === nom) {
      const op = n.operator;
      if (op === '=') { rem(n.start, n.right.start, `${f}(`); ins(n.end, ')', -1); }
      else if (['||=', '&&=', '??='].includes(op)) { rem(n.start, n.right.start, `(${nom} ${op.slice(0, -1)} ${f}(`); ins(n.end, '))', -1); }
      else { rem(n.start, n.right.start, `${f}(${nom} ${op.slice(0, -1)} (`); ins(n.end, '))', -1); }
    } else if (n.type === 'UpdateExpression' && n.argument.type === 'Identifier') {
      const seul = v.parentPath.isExpressionStatement() || (v.parentPath.isForStatement() && v.key === 'update');
      if (!n.prefix && !seul) fail(`${nom}${n.operator} utilisé comme valeur ligne ${n.loc.start.line}`);
      rem(n.start, n.end, `${f}(${nom} ${n.operator[0]} 1)`);
    } else fail(`affectation non gérée de ${nom} ligne ${n.loc.start.line} (${n.type})`);
    reecritures.push(n.loc.start.line);
  }
}

// ---- import() relatifs : un cran plus haut ----
traverse(ast, {
  Import(p) {
    const a = p.parentPath.node.arguments[0];
    if (a.type !== 'StringLiteral') fail(`import() calculé ligne ${a.loc.start.line}`);
    if (a.value.startsWith('./')) rem(a.start, a.end, `'../${a.value.slice(2)}'`);
    else if (a.value.startsWith('.')) fail('import() relatif inattendu');
  },
});

// ---- liens : ce qu'un chapitre précédent utilise d'un chapitre suivant ----
const lies = Object.entries(info).filter(([, i]) => !i.etat && i.avant).map(([nom]) => nom);
for (const nom of lies) {
  const i = info[nom];
  if (B['lier' + maj(nom)]) fail('nom déjà pris : lier' + maj(nom));
  // lu au chargement par un chapitre précédent : impossible à garantir
  for (const r of i.b.referencePaths) if (chapDe(r.node.start) < i.d && !r.findParent((q) => q.isFunction())) fail(`${nom} lu au chargement avant son chapitre (ligne ${r.node.loc.start.line})`);
  if (i.genre !== 'fonction') {
    const stmt = i.b.path.parentPath.node;
    ins(stmt.end, ` lier${maj(nom)}(${nom});`, 1);
  }
}

// ---- contrôle : rien d'exécuté au chargement n'atteint un chapitre suivant ----
// Exécuté au chargement : le premier niveau, plus les fonctions passées à forEach/map/… ou appelées sur place.
const SYNC = new Set(['forEach', 'map', 'filter', 'some', 'every', 'find', 'findIndex', 'reduce', 'flatMap', 'sort', 'then0']);
const auChargement = (p) => {
  for (let q = p.parentPath; q; q = q.parentPath) {
    if (!q.isFunction()) continue;
    if (q.isFunctionDeclaration()) return q.parentPath.isProgram() ? q.node.id.name : null;
    const par = q.parentPath;
    // « const f = () => … » au premier niveau : suivie comme une fonction nommée (relecture du 04/12).
    if (par.isVariableDeclarator() && par.node.init === q.node && par.node.id.type === 'Identifier' && par.parentPath.parentPath.isProgram()) return par.node.id.name;
    const surPlace = par.isCallExpression() && (par.node.callee === q.node
      || (par.node.arguments.includes(q.node) && par.node.callee.type === 'MemberExpression' && SYNC.has(par.node.callee.property.name))
      || (par.node.arguments.includes(q.node) && par.isNewExpression?.()));
    const promesse = par.isNewExpression() && par.node.callee.name === 'Promise';
    if (!surPlace && !promesse) return null;
  }
  return '@';
};
const appels = new Map(); // fonction ou '@k' -> noms référencés pendant son exécution directe
for (const [nom, i] of Object.entries(info)) {
  for (const r of i.b.referencePaths) {
    const ou = auChargement(r);
    if (ou === null) continue;
    const cle = ou === '@' ? '@' + chapDe(r.node.start) : ou;
    // une fonction seulement citée (passée en écouteur) n'est pas exécutée ; un appel direct oui
    const appel = r.parentPath.isCallExpression() && r.parentPath.node.callee === r.node;
    if (i.genre === 'fonction' && !appel && cle.startsWith('@')) { if (i.d > chapDe(r.node.start)) fail(`${nom} cité au chargement avant son chapitre`); continue; }
    if (!appels.has(cle)) appels.set(cle, new Set());
    appels.get(cle).add(nom);
  }
}
const atteintes = [];
for (const c of chap) {
  const vus = new Map(); const pile = [...(appels.get('@' + c.k) || [])].map((n) => [n, 'chargement']);
  while (pile.length) { const [n, par] = pile.pop(); if (vus.has(n)) continue; vus.set(n, par); if (appels.has(n) && !ACCEPTE.has(n)) for (const m of appels.get(n) || []) pile.push([m, n]); }
  const chemin = (n) => { const l = [n]; while (vus.get(l[0]) !== 'chargement') l.unshift(vus.get(l[0])); return l.join(' > '); };
  for (const n of vus.keys()) if (info[n].d > c.k && !info[n].etat && !ACCEPTE.has(n)) atteintes.push(`chapitre ${c.k} (${c.nom}) peut atteindre ${n} (${info[n].genre}, chapitre ${info[n].d}) pendant le chargement : ${chemin(n)}`);
}

// ---- texte de chaque chapitre ----
edits.sort((a, b) => a.pos - b.pos || a.fin - b.fin || a.ordre - b.ordre);
for (let i = 1; i < edits.length; i++) if (edits[i].pos < edits[i - 1].fin) fail(`deux réécritures se chevauchent vers ${src.slice(edits[i].pos, edits[i].pos + 60)}`);
const corps = (c) => {
  let out = ''; let pos = c.debut;
  const finImports = c.k === 0 && importsOrigine.length ? null : null;
  for (const e of edits) {
    if (e.pos < c.debut || e.pos >= c.fin && !(e.pos === c.fin && e.fin === e.pos && e.ordre !== 0 && chapDe(e.pos - 1) === c.k)) continue;
    if (e.pos === c.debut && e.fin === e.pos && e.ordre !== 0 && c.k > 0) continue; // insertion de fin du chapitre précédent
    out += src.slice(pos, e.pos) + e.texte; pos = e.fin;
  }
  return out + src.slice(pos, c.fin);
};
// imports d'origine retirés du début (texte), remis par chapitre selon l'usage
for (const n of importsOrigine) { let f = n.end; if (src[f] === '\n') f++; rem(n.start, f, ''); }
edits.sort((a, b) => a.pos - b.pos || a.fin - b.fin || a.ordre - b.ordre);

const sorties = {};
const specTexte = (s) => (s.type === 'ImportDefaultSpecifier' ? null : s.imported.name === s.local.name ? s.local.name : `${s.imported.name} as ${s.local.name}`);
const chemin = (v) => (v.startsWith('./') ? '../' + v.slice(2) : v);
const plier = (debut, noms, fin) => {
  const une = `${debut}{ ${noms.join(', ')} }${fin}`;
  if (une.length <= 120) return une;
  const l = []; let cur = ' ';
  for (const n of noms) { if ((cur + ' ' + n + ',').length > 118) { l.push(cur); cur = ' '; } cur += ' ' + n + ','; }
  l.push(cur);
  return `${debut}{\n${l.join('\n')}\n}${fin}`;
};
for (const c of chap) {
  const tete = [];
  // bibliothèques
  for (const n of importsOrigine) {
    const utiles = n.specifiers.filter((s) => B[s.local.name].referencePaths.some((r) => chapDe(r.node.start) === c.k));
    if (n.specifiers.some((s) => s.type !== 'ImportSpecifier')) fail('import par défaut ou * non géré');
    if (utiles.length) tete.push(plier('import ', utiles.map(specTexte), ` from '${chemin(n.source.value)}';`));
  }
  const utilise = (nom) => { const b = info[nom].b; return [...b.referencePaths, ...b.constantViolations].some((r) => chapDe(r.node.start) === c.k); };
  // chapitres précédents
  for (const p of chap) {
    if (p.k >= c.k) break;
    const noms = Object.keys(info).filter((n) => info[n].d === p.k && !info[n].etat && utilise(n));
    if (noms.length) tete.push(plier('import ', noms, ` from './${p.nom}';`));
  }
  // chapitres suivants, par liens.js
  const suiv = lies.filter((n) => info[n].d > c.k && utilise(n));
  const aLier = lies.filter((n) => info[n].d === c.k);
  const deLiens = [...suiv, ...aLier.map((n) => 'lier' + maj(n))];
  if (deLiens.length) tete.push(plier('import ', deLiens, " from './liens.js';"));
  // état partagé
  const et = Object.keys(info).filter((n) => info[n].etat).flatMap((n) => {
    const b = info[n].b; const lit = b.referencePaths.some((r) => chapDe(r.node.start) === c.k);
    const ecrit = b.constantViolations.some((r) => chapDe(r.node.start) === c.k && (r.node.type !== 'VariableDeclarator' || !info[n].pur));
    // une affectation composée lit aussi la variable
    const compose = b.constantViolations.some((r) => chapDe(r.node.start) === c.k && (r.node.type === 'UpdateExpression' || (r.node.type === 'AssignmentExpression' && r.node.operator !== '=')));
    return [...(lit || compose ? [n] : []), ...(ecrit ? [fixer(n)] : [])];
  });
  if (et.length) tete.push(plier('import ', et, " from './etat.js';"));
  // fonctions de ce chapitre utilisées par un chapitre précédent : liées dès le chargement du chapitre
  const lierFonctions = aLier.filter((n) => info[n].genre === 'fonction').map((n) => `lier${maj(n)}(${n});`);
  let texte = corps(c);
  if (c.k === 0) texte = texte; // l'en-tête du fichier reste en tête du premier chapitre
  const exp = Object.keys(info).filter((n) => info[n].d === c.k && !info[n].etat && ([...info[n].users].some((u) => u > c.k) || exportsOrigine.some((e) => e.nom === n)));
  const pied = exp.length ? '\n' + plier('export ', exp, ';') + '\n' : '';
  const liaison = lierFonctions.length ? lierFonctions.join('\n') + '\n\n' : '';
  if (c.k === 0) {
    // garder le commentaire d'en-tête en première ligne
    const m = /^((?:\/\/[^\n]*\n)+)/.exec(texte); const ent = m ? m[1] : '';
    sorties[c.nom] = ent + tete.join('\n') + '\n\n' + liaison + texte.slice(ent.length).replace(/^\n+/, '') + pied;
  } else {
    sorties[c.nom] = `// ${base}.js, chapitre ${c.k} : ${c.titre}\n` + (tete.length ? tete.join('\n') + '\n\n' : '\n') + liaison + texte + pied;
  }
}
sorties['liens.js'] = [
  `// Ce qu'un chapitre de ${base}.js utilise d'un chapitre chargé APRÈS lui (fichier écrit par outils/ranger/decouper.mjs).`,
  '// Les chapitres se chargent dans l\'ordre de leur numéro ; un chapitre n\'importe donc directement que les précédents.',
  '// Chaque valeur ci-dessous est posée par son chapitre au moment où il se charge, et ne sert qu\'ensuite (au toucher,',
  '// à l\'arrivée d\'une donnée…), comme quand tout était dans un seul fichier.',
  ...lies.sort((a, b) => info[a].d - info[b].d || a.localeCompare(b)).flatMap((n) => [`export let ${n}; // ${chap[info[n].d].nom}`, `export function lier${maj(n)}(v) { ${n} = v; }`]),
  '',
].join('\n');
sorties['etat.js'] = [
  `// Variables de ${base}.js que plusieurs chapitres modifient, ou qu'un chapitre lit avant celui qui les déclarait`,
  '// (fichier écrit par outils/ranger/decouper.mjs). Un import ne peut pas être modifié : on passe par « fixerXxx ».',
  ...etatLignes, '',
].join('\n');
const entree = [
  ...(/^((?:\/\/[^\n]*\n)+)/.exec(src)?.[1].trimEnd().split('\n') || []),
  `// Rangé par chapitres le 04/12 (dossier ${base}/). Ce fichier charge les bibliothèques puis les chapitres, dans`,
  '// l\'ordre d\'avant : ne pas changer cet ordre. Nouveau chapitre : l\'ajouter ici, dans les modulepreload de la page,',
  '// et dans PRECACHE (web/sw.js) si ce fichier y est (c\'est le cas de l\'appli, pas de l\'admin).',
  ...importsOrigine.map((n) => `import '${n.source.value}';`).filter((l, i, a) => a.indexOf(l) === i),
  `import './${base}/etat.js';`, `import './${base}/liens.js';`,
  ...chap.map((c) => `import './${base}/${c.nom}';`),
  ...exportsOrigine.map((e) => `export { ${e.nom} } from './${base}/${chap[e.k].nom}';`),
  '',
].join('\n');

// ---- contrôles sur le résultat ----
const problemes = [];
for (const [nom, texte] of Object.entries({ ...sorties, [`../${base}.js`]: entree })) {
  let a; try { a = parse(texte, { sourceType: 'module' }); } catch (e) { problemes.push(`${nom} : ${e.message}`); continue; }
  traverse(a, {
    Program(p) {
      for (const [n, b] of Object.entries(p.scope.bindings)) {
        if (b.kind === 'module' && b.constantViolations.length) problemes.push(`${nom} : affectation d'un import (${n})`);
        if (b.kind === 'module' && !b.referenced && !/^\.\.\//.test(nom)) problemes.push(`${nom} : import inutile (${n})`);
      }
      for (const g of Object.keys(p.scope.globals)) if (info[g] || B[g]) problemes.push(`${nom} : ${g} n'est plus relié`);
    },
  });
}
// Lignes : tout ce qui n'est pas import/export/liaison doit venir tel quel du fichier d'origine
const origine = new Map(); for (const l of lignes) origine.set(l, (origine.get(l) || 0) + 1);
const nouvelles = [];
for (const [nom, texte] of Object.entries(sorties)) {
  if (nom === 'liens.js' || nom === 'etat.js') continue;
  for (const l of texte.split('\n')) { if (origine.get(l) > 0) origine.set(l, origine.get(l) - 1); else nouvelles.push(`${nom}: ${l}`); }
}
const perdues = [...origine].filter(([, n]) => n > 0).flatMap(([l, n]) => Array(n).fill(l));

const bilan = {
  chapitres: chap.length, variablesEtat: etatLignes.length / 2, liens: lies.length, affectationsReecrites: reecritures.length,
  lignesOrigine: lignes.length, lignesNouvellesOuChangees: nouvelles.length, lignesOrigineDisparues: perdues.length,
  atteintes, problemes,
};
if (ECRIRE) {
  if (problemes.length) fail(problemes.join('\n'));
  if (atteintes.length) fail('exécuté au chargement avant son chapitre :\n' + atteintes.join('\n'));
  fs.rmSync(dossier, { recursive: true, force: true }); fs.mkdirSync(dossier, { recursive: true });
  for (const [nom, texte] of Object.entries(sorties)) fs.writeFileSync(path.join(dossier, nom), texte);
  fs.writeFileSync(fichier, entree);
}
fs.writeFileSync(process.env.RAPPORT || '/dev/null', JSON.stringify({ ...bilan, nouvelles, perdues }, null, 1));
console.log(JSON.stringify(bilan, null, 1));
