// « Installer une tablette » par le câble (web/js/installer-pc.js) : l'adresse ouverte sur le PC a exactement la forme que
// ouvrir-depuis-admin.ps1 accepte (branche de la tablette, installation/). Changer l'une sans l'autre casse tout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nouvelleLiaison, fichierPour } from '../web/js/installer-pc.js';

const lire = (f) => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');

test('port entre 20000 et 45000, jeton de 32 caractères, même adresse pour le programme et le cadre', () => {
  for (const o of [0, 1, 127, 255]) {
    const { lien, page, origine } = nouvelleLiaison((n) => new Uint8Array(n).fill(o));
    const m = lien.match(/^papote-installer:(\d{5})\/([0-9a-f]{32})$/);
    assert.ok(m, lien);
    assert.ok(+m[1] >= 20000 && +m[1] <= 45000, m[1]);
    assert.equal(origine, `http://localhost:${m[1]}`);
    assert.equal(page, `${origine}/?k=${m[2]}`);
  }
  assert.notEqual(nouvelleLiaison().lien, nouvelleLiaison().lien);
});

test('la croix de cette fenêtre passe par la question « Fermer l\'installation ? », pas par la fermeture commune', () => {
  assert.match(lire('admin.html'), /id="d-installer-pc"[\s\S]{0,200}class="fermer fermer-pc"/);
  assert.match(lire('js/gestion.js'), /'dialog \.fermer:not\(\.fermer-pc\)'/);
});

test('PC neuf : « Préparer ce PC » se télécharge depuis l\'aide, et le fichier ouvre bien le programme de Papote', () => {
  assert.match(lire('admin.html'), /href="Preparer-ce-PC\.bat" download/);
  const bat = lire('Preparer-ce-PC.bat');
  assert.match(bat, /raw\.githubusercontent\.com\/tanguyreynaud\/Papote-\/installation-pc\/installation\/preparer-pc\.ps1/);
  const { lien } = nouvelleLiaison();
  assert.ok(fichierPour(bat, lien).includes(`\r\nset "LIEN=${lien}"\r\n`));
  assert.match(bat, /-Lien \$env:LIEN"\r\n/);
  assert.match(bat, /^[\x00-\x7f]*$/, 'accents illisibles dans la console');
  assert.ok(!/[^\r]\n/.test(bat), 'fins de ligne Windows');
});

test('un clic à côté de la fenêtre ne coupe pas l\'installation (28/12, chez Tanguy)', () => {
  assert.match(lire('admin.html'), /id="d-installer-pc" class="[^"]*\binstaller-pc\b/);
  assert.match(lire('js/gestion.js'), /'dialog:not\(\.installer-pc\)'\)\.forEach\(\(d\) => d\.addEventListener\('click'/);
});

test('« Reprendre » : le bouton d\'une nouvelle tablette n\'en reprend jamais une autre, et les listes suivent l\'installation', () => {
  const js = lire('js/installer-pc.js');
  assert.match(js, /reprise = tablette\?\.serie \? /, 'un clic simple passe un évènement, sans n° de série');
  assert.match(js, /reprise && etat === 'ouverte'/);
  assert.match(lire('js/gestion.js'), /action: 'installations'/);
});

test('« Mettre en vente ? » : la fiche est relue avant, et seul gestionStock (ses droits, ses refus) la met en vente', () => {
  const js = lire('js/gestion.js');
  assert.match(js, /aVendre: async \(ref\) => \{\s+signalerChangement\(\);[\s\S]{0,200}tabletteLibre\(t\) && t\.enVente === false/);
  assert.match(js, /vendre: async \(t\) => \{\s+try \{ await appeler\('gestionStock', \{ action: 'modifier', id: t\.id, champs: \{ enVente: true \} \}\)/);
});
