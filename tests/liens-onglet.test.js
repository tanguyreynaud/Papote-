// Liens suivis en pleine tâche : nouvel onglet (Tanguy, 05/12 : « a chaque fois que ça propose un lien et que je suis
// déjà en train de faire un truc il faut que ce soit sur une nouvelle onglet »).
// Admin : un lien dans un formulaire, une fenêtre, un message d'erreur ou d'alerte, une aide ou une étape d'un parcours
// (« Préparer l'envoi »…) a target="_blank" et rel="noopener". Les menus, les fiches, les retours restent dans l'onglet.
// App famille installée (écran d'accueil, appli Android ou iPhone) : un nouvel onglet sortirait la personne de
// l'appli ; un lien target="_blank" n'y mène donc qu'à un autre site (il s'ouvre dehors), jamais à un écran de l'appli.
// Sans dépendance : node --test tests/liens-onglet.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const lire = (f) => fs.readFileSync(path.join(web, f), 'utf8');
const ligneDe = (src, i) => src.slice(0, i).split('\n').length;

// Adresses qui n'ouvrent pas de page : rien à décider.
const SANS_PAGE = /^(mailto:|tel:|intent:|javascript:|blob:|data:)/;

// ---------- HTML : un petit lecteur de balises, assez pour savoir dans quoi se trouve chaque <a> ----------
const VIDES = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const attr = (attrs, nom) => {
  const m = attrs.match(new RegExp(`(?:^|\\s)${nom}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[2] != null ? m[2] : m[3]) : null;
};
function liensHtml(src) {
  const propre = src.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, (c) => c.replace(/[^\n]/g, ' '));
  const pile = [];
  const liens = [];
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g;
  let m;
  while ((m = re.exec(propre))) {
    const [, fin, nomBrut, attrs] = m;
    const nom = nomBrut.toLowerCase();
    if (fin) {
      const i = pile.map((x) => x.nom).lastIndexOf(nom);
      if (i >= 0) pile.length = i;
      continue;
    }
    if (nom === 'a') liens.push({ attrs, ligne: ligneDe(propre, m.index), dans: pile.slice() });
    if (!VIDES.has(nom) && !attrs.trim().endsWith('/')) pile.push({ nom, classe: attr(attrs, 'class') || '', role: attr(attrs, 'role') || '', id: attr(attrs, 'id') || '' });
  }
  return liens;
}

// Ce qui fait d'un endroit une « tâche en cours » dans l'admin.
const ZONE_CLASSES = /(^|\s)(aide-liens|alerte[\w-]*|bandeau-erreur|error|erreur|pc-[\w-]+|dialogue-papote)(\s|$)/;
const zoneDe = (dans) => dans.find((x) => ['form', 'dialog'].includes(x.nom) || ['alert', 'alertdialog'].includes(x.role) || ZONE_CLASSES.test(x.classe));

// Exemptions, chacune avec sa raison (fichier, id ou href du lien).
const EXEMPTES_HTML = {
  'nv-retour': 'retour du formulaire d\'ajout (#nouveau/…) : un bouton retour reste dans l\'onglet',
};

const nouvelOnglet = (attrs) => attr(attrs, 'target') === '_blank' && /noopener/.test(attr(attrs, 'rel') || '');

test('admin.html : chaque lien d\'un formulaire, d\'une fenêtre, d\'une alerte ou de l\'aide s\'ouvre dans un nouvel onglet', () => {
  const fautifs = [];
  let vus = 0;
  for (const l of liensHtml(lire('admin.html'))) {
    const href = attr(l.attrs, 'href') || '';
    const zone = zoneDe(l.dans);
    if (!zone || SANS_PAGE.test(href) || attr(l.attrs, 'download') != null) continue;
    if (EXEMPTES_HTML[attr(l.attrs, 'id')]) continue;
    vus += 1;
    if (!nouvelOnglet(l.attrs)) fautifs.push(`admin.html:${l.ligne} ${href} (dans <${zone.nom} class="${zone.classe}">)`);
  }
  assert.ok(vus >= 16, `les liens de l'aide doivent être vus par ce test (${vus})`);
  assert.deepStrictEqual(fautifs, [], 'ajouter target="_blank" rel="noopener"');
});

// ---------- JS : les liens créés dans une étape de parcours, une réponse de l'aide ou un bloc d'alerte ----------
// Lecture de code sans analyseur : on saute chaînes, gabarits et commentaires pour apparier les accolades et
// parenthèses. Les regex littérales du code d'étape n'en contiennent pas ; si cela change, le test échoue (fin
// introuvable), il ne passe pas en silence.
function finDe(src, debut, ouvre, ferme) {
  let n = 0;
  for (let i = debut; i < src.length; i += 1) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (c === '\'' || c === '"' || c === '`') {
      for (i += 1; i < src.length && src[i] !== c; i += 1) if (src[i] === '\\') i += 1;
      continue;
    }
    if (c === ouvre) n += 1;
    else if (c === ferme) { n -= 1; if (!n) return i; }
  }
  throw new Error(`fin introuvable après le caractère ${debut}`);
}

// Création d'un lien : h('a', {…}), el('a', …), creer('a', {…}), createElement('a').
const CREATION = /\b(?:h|el|creer)\(\s*'a'\s*,|createElement\(\s*'a'\s*\)/g;
// Un lien est bon s'il passe par lienOnglet, ou si sa création dit target: '_blank' (attributs) ou
// .target = '_blank' juste après (createElement).
function liensFautifs(fichier, src, morceaux) {
  const fautifs = [];
  for (const [debut, fin] of morceaux) {
    const bout = src.slice(debut, fin);
    let m;
    CREATION.lastIndex = 0;
    while ((m = CREATION.exec(bout))) {
      const ici = debut + m.index;
      const suite = src.slice(ici, ici + 400);
      // Un target posé seulement sous condition (« ...(exterieur ? { target… } : {}) ») ne compte pas.
      const appel = (m[0].startsWith('createElement') ? suite : src.slice(ici, finDe(src, src.indexOf('(', ici), '(', ')') + 1))
        .replace(/\.\.\.\((?:[^()]|\([^()]*\))*\)/g, '');
      if (/download\b/.test(appel) || /href:\s*`?(tel|mailto):/.test(appel)) continue;
      if (/target:\s*'_blank'/.test(appel) && /rel:\s*'noopener'/.test(appel)) continue;
      if (/\.target\s*=\s*'_blank'/.test(suite) && /\.rel\s*=\s*'noopener'/.test(suite)) continue;
      fautifs.push(`${fichier}:${ligneDe(src, ici)}`);
    }
  }
  return fautifs;
}

// Corps des étapes « contenu(zone, …) { … } » des parcours.
const etapes = (src) => [...src.matchAll(/\bcontenu\(zone[^)]*\)\s*\{/g)].map((m) => {
  const debut = m.index + m[0].length - 1;
  return [debut, finDe(src, debut, '{', '}')];
});
// Corps d'une fonction nommée.
const fonction = (src, nom) => {
  const m = src.match(new RegExp(`function ${nom}\\(`));
  assert.ok(m, `fonction ${nom} introuvable`);
  const debut = src.indexOf('{', finDe(src, m.index + m[0].length - 1, '(', ')'));
  return [debut, finDe(src, debut, '{', '}')];
};
// Appels h('…', { class: '<zone>' …}, …) : alertes et aides construites en un seul appel.
const blocsZone = (src) => [...src.matchAll(/\bh\(\s*'\w+'\s*,\s*\{\s*class:\s*[`']([^`']*)/g)]
  .filter((m) => ZONE_CLASSES.test(m[1].replace(/\$\{.*$/, ' ')))
  .map((m) => [m.index, finDe(src, src.indexOf('(', m.index), '(', ')') + 1]);

test('admin : les liens des étapes de parcours, de l\'aide et des alertes s\'ouvrent dans un nouvel onglet', () => {
  const admin = lire('js/admin.js');
  const gestion = lire('js/gestion.js');
  const impaye = lire('js/impaye.js');
  const zonesAdmin = etapes(admin);
  const zonesGestion = [...etapes(gestion), fonction(gestion, 'ligneAide'), ...blocsZone(gestion)];
  assert.ok(zonesAdmin.length >= 8, `étapes de « Préparer l'envoi » trouvées : ${zonesAdmin.length}`);
  assert.ok(zonesGestion.length >= 7, `étapes et zones trouvées dans gestion.js : ${zonesGestion.length}`);
  const fautifs = [
    ...liensFautifs('admin.js', admin, zonesAdmin),
    ...liensFautifs('gestion.js', gestion, zonesGestion),
    ...liensFautifs('impaye.js', impaye, [fonction(impaye, 'blocImpaye')]),
  ];
  assert.deepStrictEqual(fautifs, [], 'passer par lienOnglet (gestion-api.js) ou ajouter target: \'_blank\', rel: \'noopener\'');
});

test('admin : un lien ajouté à un bloc d\'alerte après coup passe aussi par un nouvel onglet', () => {
  // Lignes qui créent un lien et le posent dans une zone nommée sur la même ligne (ex. .boutons-impaye).
  const fautifs = [];
  for (const f of ['js/admin.js', 'js/gestion.js']) {
    lire(f).split('\n').forEach((l, i) => {
      if (!/\.(boutons-impaye|alerte[\w-]*|aide-liens)\b/.test(l)) return;
      if (!/\b(?:h|el|creer)\(\s*'a'|createElement\(\s*'a'\s*\)/.test(l)) return;
      if (!/target:\s*'_blank'/.test(l)) fautifs.push(`${f}:${i + 1}`);
    });
  }
  assert.deepStrictEqual(fautifs, []);
});

test('admin : lienOnglet, la boîte « prevenir » et les erreurs du serveur mènent à un nouvel onglet', () => {
  const api = lire('js/gestion-api.js');
  const corps = api.slice(...fonction(api, 'lienOnglet'));
  assert.match(corps, /\.target = '_blank'/);
  assert.match(corps, /\.rel = 'noopener'/);
  assert.match(api.slice(...fonction(api, 'afficherErreur')), /lienOnglet\(/);
  const dialogue = lire('js/dialogue.js');
  assert.match(dialogue.slice(...fonction(dialogue, 'boite')), /a\.target = '_blank'|window\.open\([^)]*'_blank', 'noopener'\)/);
  // Les messages d'erreur des parcours et du test de la carte SIM gardent le lien du serveur.
  assert.match(lire('js/parcours.js'), /afficherErreur\(erreur, err\)/);
  assert.match(lire('js/admin.js'), /afficherErreur\(info, err, err\.message\)/);
  // Chaque écran que le serveur peut nommer (functions/, details) a son lien.
  for (const cle of ['simId', 'tablette', 'commande', 'ecran']) assert.match(api.slice(...fonction(api, 'lienErreur')), new RegExp(`d\\.${cle}\\b`));
});

// ---------- App famille ----------
test('app famille : un lien qui ouvre un nouvel onglet mène à un autre site, jamais à un écran de l\'appli', () => {
  // Appli installée : un nouvel onglet jetterait la personne dans le navigateur ; un écran de l'appli s'ouvre dans
  // l'appli (la progression est gardée). Un autre site (Stripe, Mondial Relay, mapapote.fr) s'ouvre dehors.
  const fautifs = [];
  for (const l of liensHtml(lire('index.html'))) {
    const href = attr(l.attrs, 'href');
    if (attr(l.attrs, 'target') !== '_blank') continue;
    // Sans href dans la page : posé par le code (#retour-etiquette : l'étiquette Mondial Relay, un autre site).
    if (href != null && !/^https:\/\//.test(href)) fautifs.push(`index.html:${l.ligne} ${href}`);
  }
  const famille = lire('js/famille.js');
  for (const m of famille.matchAll(/target:\s*'_blank'/g)) {
    const autour = famille.slice(Math.max(0, m.index - 200), m.index);
    if (!/href:\s*(lien|url|src)\b/.test(autour)) fautifs.push(`famille.js:${ligneDe(famille, m.index)}`);
  }
  assert.deepStrictEqual(fautifs, []);
});
