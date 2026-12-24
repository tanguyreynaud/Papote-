const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const nova = require('./nova');

const accueil = fs.readFileSync(path.join(__dirname, '..', 'vitrine', 'accueil.html'), 'utf8');
const guide = fs.readFileSync(path.join(__dirname, 'support-connaissances.md'), 'utf8');

test('NOVA : éteint dans le dépôt (site et serveur), rien n\'est promis avant le numéro', () => {
  assert.strictEqual(nova.NUMERO, '');
  assert.strictEqual(nova.numeroDuSite(accueil), '');
  const commande = fs.readFileSync(path.join(__dirname, '..', 'vitrine', 'commande.html'), 'utf8');
  assert.strictEqual(nova.numeroDuSite(commande), '');
  assert.match(commande, /var NOVA = '';/);
});

test('NOVA : seul un numéro plausible allume le site', () => {
  assert.strictEqual(nova.numeroDuSite("var NOVA = 'SAP123456789';"), 'SAP123456789');
  assert.strictEqual(nova.numeroDuSite("var NOVA = 'oui';"), '');
  assert.strictEqual(nova.numeroDuSite("var NOVA = 'SAP000';"), '');
});

test('NOVA : le chat ne lit pas le texte caché (sans numéro) ni l\'ancien prix (avec)', () => {
  const main = (h) => h.match(/<main[\s\S]*<\/main>/)[0]; // le chat ne lit que <main> (support.js)
  const sans = main(nova.pageVisible(accueil, ''));
  assert.doesNotMatch(sans, /crédit d'impôt|14,95/);
  assert.match(sans, /29,90&nbsp;€/);
  const avec = main(nova.pageVisible(accueil, 'SAP123456789'));
  assert.match(avec, /14,95/);
  assert.doesNotMatch(avec, /class="[^"]*sans-nova/);
  // Rien d'autre n'a disparu : la FAQ et les tarifs restent.
  assert.match(avec, /id="tarifs"/);
  assert.match(avec, /Sans qu'elle touche à rien/);
});

test('NOVA : balises imbriquées retirées entières', () => {
  const h = '<p>a</p><div class="x avec-nova"><div>b</div><p>c</p></div><p>d</p><li class="avec-nova">e <b>f</b></li>';
  assert.strictEqual(nova.sansClasse(h, 'avec-nova'), '<p>a</p><p>d</p>');
});

test('NOVA : guide du chat inchangé sans numéro ; avec, plus de « aucun avantage fiscal »', () => {
  assert.strictEqual(nova.connaissances(guide, ''), guide);
  for (const re of nova.LIGNES_SANS_NOVA) assert.match(guide, re, 'ligne à remplacer toujours dans le guide');
  const g = nova.connaissances(guide, 'SAP123456789');
  assert.doesNotMatch(g, /aucun avantage fiscal/);
  assert.match(g, /n° SAP123456789/);
  assert.match(g, /14,95 € par mois/);
  assert.match(g, /APA/);
  assert.match(g, /En EHPAD .*à confirmer avec le centre des impôts/);
});

test('NOVA : EHPAD « à confirmer » partout où le site montre le prix après crédit d\'impôt (Tanguy 23/12)', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'vitrine', f), 'utf8');
  assert.match(lire('eligible.js'), /EHPAD_OK = false/);
  assert.match(lire('eligible.js'), /Où vit la personne/);
  assert.match(accueil, /En EHPAD, à confirmer avec vos impôts/i);
  assert.match(lire('commande.html'), /En EHPAD, à confirmer avec vos impôts/);
});
