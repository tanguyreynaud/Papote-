// Avant chaque publication de l'hébergement (firebase.json, hosting.predeploy) : écrit web/version.json avec le
// commit publié et sa date, que l'admin affiche en bas du menu (« Version du 02/11 à 21 h 05 · d1e42b0 »).
// Ne bloque jamais la publication : sans git, le fichier n'est pas écrit et l'admin n'affiche rien.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
try {
  const [sha, date] = execFileSync('git', ['log', '-1', '--format=%h %cI'], { cwd: ROOT, encoding: 'utf8' }).trim().split(' ');
  writeFileSync(resolve(ROOT, 'web/version.json'), `${JSON.stringify({ sha, date, publieeLe: new Date().toISOString() })}\n`);
  console.log(`Version publiée : ${sha} du ${date}`);
  // Sur la machine de publication (GitHub) seulement : la version est aussi écrite DANS js/famille.js, pour que chaque
  // erreur relevée dise quel code tournait sur le téléphone (Tanguy, 19/12). Pas en local : le fichier suivi par git
  // resterait modifié et risquerait d'être commité avec un numéro de version.
  if (process.env.GITHUB_ACTIONS === 'true') {
    const fichier = resolve(ROOT, 'web/js/famille.js');
    const avant = readFileSync(fichier, 'utf8');
    const apres = avant.replace(/const VERSION_APPLI = '[^']*';/, `const VERSION_APPLI = '${sha} ${date.slice(0, 16)}';`);
    if (apres === avant) console.warn('VERSION_APPLI introuvable dans js/famille.js : version non écrite dans l\'appli.');
    else writeFileSync(fichier, apres);
  }
} catch (e) {
  console.warn(`Version non notée (${e.message}) : la publication continue.`);
}
