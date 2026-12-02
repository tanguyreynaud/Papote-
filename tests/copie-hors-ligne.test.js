// La copie de l'appli gardée par le téléphone (web/sw.js, PRECACHE) contient tout ce que la page charge : sinon,
// après une seule visite, l'appli ne s'ouvre pas sans réseau (le fichier manquant fait échouer tout le chargement).
// Trouvé le 02/12 : js/retour.js, importé par famille.js, n'y était pas. Les essais de bout en bout coupent le
// service worker (sauf scenarios/premiere-visite.test.js) : ce contrôle-ci ne demande ni navigateur ni émulateur.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '../web');
const lire = (f) => fs.readFileSync(path.join(web, f), 'utf8');

/** Tous les fichiers de l'appli que js/famille.js charge, de proche en proche (imports fixes et à la demande). */
function graphe(depart) {
  const vus = new Set();
  const suivre = (f) => {
    if (vus.has(f)) return;
    vus.add(f);
    for (const m of lire(f).matchAll(/(?:import|export)\s[^;]*?from\s+'(\.[^']+)'|import\s+'(\.[^']+)'|import\(\s*'(\.[^']+)'\s*\)/g)) {
      suivre(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1] || m[2] || m[3])));
    }
  };
  suivre(depart);
  return [...vus].sort();
}

test('chaque fichier chargé par l\'appli est dans la copie hors ligne du service worker', () => {
  const sw = lire('sw.js');
  const page = lire('index.html');
  const modules = graphe('js/famille.js');
  assert.ok(modules.length > 10, `graphe des imports lu (${modules.length} fichiers)`);
  // Scripts et styles de la page elle-même (pas les icônes : la page s'ouvre sans elles).
  const dePage = [...page.matchAll(/<(?:script|link)[^>]+(?:src|href)="((?:js|css|vendor)\/[^"]+)"/g)].map((m) => m[1]);
  const absents = [...new Set([...modules, ...dePage])].filter((f) => !sw.includes(`'${f}'`));
  assert.deepStrictEqual(absents, [], 'fichiers chargés par l\'appli mais absents de PRECACHE (web/sw.js)');
  // Et rien dans la copie qui n'existe plus (une faute de frappe ne se verrait jamais : cache.add(...).catch()).
  const gardes = [...sw.matchAll(/'((?:js|css|vendor|icons|polices)\/[^']+)'/g)].map((m) => m[1]);
  assert.deepStrictEqual(gardes.filter((f) => !fs.existsSync(path.join(web, f))), [], 'fichiers de PRECACHE qui n\'existent pas');
});
