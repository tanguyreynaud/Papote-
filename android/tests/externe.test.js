// Rien d'autre que les vraies données ne vient d'internet (Tanguy, 09/12 : le détecteur de visage, 13 Mo, était
// téléchargé par la page après une mise à jour, en plein appel, sur la carte SIM ; Firebase venait aussi d'un site).
// Tout le CODE de l'écran (scripts, styles, polices, modèles, sons, images de l'interface) doit être dans l'APK.
// Deux vérifications :
//   1. dans les fichiers : aucune adresse d'un site extérieur dans assets/, hors la petite liste ci-dessous ;
//   2. en vrai : la page démarre SANS internet avec le vrai Firebase rangé dans la tablette, les appels et la
//      détection de visage se chargent, et tout ce qui a essayé de sortir est une vraie donnée (jamais un fichier).
// Pour autoriser une nouvelle adresse : l'ajouter ici EN DISANT POURQUOI. Un fichier de programme ne s'autorise pas :
// il se range dans assets/vendor/ (Firebase) ou assets/visage/ (détecteur de visage).
// Lancement : node --test android/tests/externe.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ouvrir } = require('./banc');

const ASSETS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');

// Adresses écrites dans les fichiers de l'écran, et pourquoi elles ont le droit d'y être.
const ADRESSES_PERMISES = {
  'www.w3.org': 'nom de format dans les dessins SVG, jamais appelé',
  'app.mapapote.fr': 'adresse de l\'appli des proches, seulement AFFICHÉE (code d\'installation)',
  'exemple.invalid': 'fausse radio de l\'écran de contrôle',
  'firestore.googleapis.com': 'écran de contrôle : la tablette joint-elle les serveurs ?',
  'firebasestorage.googleapis.com': 'écran de contrôle : idem',
  'papote-maj.web.app': 'écran de contrôle : idem (mises à jour)',
};
// Vraies données : ce que la page a le droit d'appeler une fois lancée (identité, base, fonctions de Papote).
const DONNEES_PERMISES = [
  /^identitytoolkit\.googleapis\.com$/, /^securetoken\.googleapis\.com$/, /^firestore\.googleapis\.com$/,
  /^firebasestorage\.googleapis\.com$/, /^content-firebaseappcheck\.googleapis\.com$/, /\.cloudfunctions\.net$/,
  /^firebaseinstallations\.googleapis\.com$/,
];
const FICHIER_DE_PROGRAMME = /\.(m?js|wasm|tflite|css|ttf|woff2?|otf|binarypb|task|json)(\?|$)/i;

function fichiers(dossier) {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dossier, e.name);
    return e.isDirectory() ? fichiers(f) : [f];
  });
}

test('fichiers de l\'écran : aucune adresse d\'un site extérieur hors la liste', () => {
  const soucis = [];
  fichiers(ASSETS).filter((f) => /\.(m?js|html|css|svg|json)$/.test(f)).forEach((f) => {
    const nom = path.relative(ASSETS, f).replace(/\\/g, '/');
    const texte = fs.readFileSync(f, 'utf8');
    if (/^(vendor|visage)\//.test(nom)) {
      // Bibliothèque rangée telle quelle (Firebase dans vendor/, détecteur de visage MediaPipe dans visage/) : elle cite des adresses (documentation, options non utilisées), mais
      // elle ne doit jamais ALLER CHERCHER un autre fichier de programme sur internet.
      const imports = texte.match(/(?:from\s*|import\s*\(?\s*|importScripts\s*\(\s*)["'`]https?:\/\/[^"'`]+/g) || [];
      imports.forEach((i) => soucis.push(`${nom} : ${i.slice(0, 120)}`));
      return;
    }
    (texte.match(/(?:https?:)?\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s"'`)<>]*/gi) || []).forEach((adresse) => {
      if (!/^https?:/.test(adresse) && !new RegExp(`["'(=]\\s*${adresse.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(texte)) return; // « // commentaire.fr » n'est pas une adresse
      const hote = adresse.replace(/^(https?:)?\/\//, '').split(/[/:?#]/)[0].toLowerCase();
      if (!ADRESSES_PERMISES[hote]) soucis.push(`${nom} : ${adresse.slice(0, 120)}`);
    });
  });
  assert.deepStrictEqual(soucis, [], 'Adresse extérieure dans l\'écran de la tablette : ranger le fichier dans assets/vendor/ (ou dire pourquoi dans ADRESSES_PERMISES)');
});

test('la page démarre sans internet : appels et détection de visage chargés, rien d\'autre que des données ne sort', async () => {
  const etat = { firebase: true, vraiSdk: true, visage: true, code: 'ABCD-1234', reseau: { wifi: '', internet: false, mobile: false, sim: true, via: 'aucun' } };
  const erreurs = [];
  const b = await ouvrir('2026-12-09T10:00:00', etat);
  try {
    b.page.on('pageerror', (e) => erreurs.push(String(e)));
    for (let i = 0; i < 40 && !(await b.page.evaluate(() => typeof window.papoteCallFamily === 'function')); i += 1) await b.patienter(250);
    assert.ok(await b.page.evaluate(() => typeof window.papoteCallFamily === 'function'), 'appels.js ne s\'est pas chargé sans internet (Firebase doit être dans assets/vendor/firebase)');
    // La détection de visage (décrocher, lecture quand Mamie passe devant) se prépare sans rien télécharger.
    const visage = await b.page.evaluate(() => Promise.race([
      window.papoteFaceDetector().then((d) => (d ? 'ok' : 'absent')),
      new Promise((r) => setTimeout(() => r('trop long'), 20000)),
    ]));
    await b.patienter(1000);
    const sorties = etat.sorties || [];
    const fichiersSortis = sorties.filter((u) => FICHIER_DE_PROGRAMME.test(new URL(u).pathname));
    assert.deepStrictEqual(fichiersSortis, [], 'La page a voulu télécharger un fichier de programme sur internet');
    const inconnues = sorties.filter((u) => !DONNEES_PERMISES.some((r) => r.test(new URL(u).hostname)));
    assert.deepStrictEqual(inconnues, [], 'La page a appelé un site extérieur non prévu');
    assert.strictEqual(visage, 'ok', 'Le détecteur de visage ne se charge pas sans internet');
  } finally {
    await b.fermer();
  }
});
