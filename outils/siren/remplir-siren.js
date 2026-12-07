// Le jour du Kbis de Papote Famille : met le vrai numéro SIREN partout où le site, les e-mails et les CGV disent
// « [SIREN à compléter] », puis refait le PDF des CGV (joint à la confirmation de commande).
//
// Lancer depuis la racine du dépôt :  node outils/siren/remplir-siren.js 123456789
// (les 9 chiffres du SIREN, avec ou sans espaces). Ensuite : relire `git diff`, lancer les tests de functions/,
// pousser. Le test functions/identite-legale.test.js reste rouge tant qu'un blanc traîne.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const RACINE = path.join(__dirname, '..', '..');
const FICHIERS = ['vitrine/mentions.html', 'vitrine/confidentialite.html', 'vitrine/cgv.html', 'functions/mail.js'];
const BLANC = '[SIREN à compléter]';

const chiffres = String(process.argv.slice(2).join('')).replace(/\D/g, '');
if (chiffres.length !== 9) {
  console.error('Donnez les 9 chiffres du SIREN (sur le Kbis), par exemple : node outils/siren/remplir-siren.js 123 456 789');
  process.exit(1);
}
const siren = `${chiffres.slice(0, 3)} ${chiffres.slice(3, 6)} ${chiffres.slice(6)}`;

let total = 0;
for (const f of FICHIERS) {
  const p = path.join(RACINE, f);
  const avant = fs.readFileSync(p, 'utf8');
  const n = avant.split(BLANC).length - 1;
  if (n) fs.writeFileSync(p, avant.split(BLANC).join(siren));
  console.log(`${f} : ${n} blanc(s) rempli(s)`);
  total += n;
}
if (!total) { console.log('Aucun blanc trouvé : rien à faire.'); process.exit(0); }
console.log(`SIREN ${siren} mis en place. PDF des CGV…`);
execFileSync(process.execPath, [path.join(RACINE, 'outils', 'cgv-pdf', 'generer.js')], { stdio: 'inherit' });
console.log('Fini. Relisez `git diff`, puis lancez les tests de functions/.');
