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
  assert.match(avec, /Toute la famille réunie/);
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
});

test('NOVA : le même numéro sur toutes les pages ; la page du crédit d\'impôt cachée sans lui, trouvable avec', () => {
  const page = (f) => fs.readFileSync(path.join(__dirname, '..', 'vitrine', f), 'utf8');
  const lu = (f) => { const m = /var NOVA = '([^']*)';/.exec(page(f)); assert.ok(m, `${f} : var NOVA`); return m[1]; };
  const numero = lu('accueil.html');
  for (const f of ['commande.html', 'decouvrir.html', 'credit-impot.html']) assert.strictEqual(lu(f), numero, f);
  const credit = page('credit-impot.html');
  assert.match(credit, /html:not\(\.nova\) body[^{]*\{ display: none !important; \}/);
  assert.match(credit, /else location\.replace\('\/'\)/);
  assert.strictEqual(/<meta name="robots" content="noindex">/.test(credit), !numero, 'noindex tant que NOVA est vide, retiré ensuite');
  assert.strictEqual(page('sitemap.xml').includes('credit-impot.html'), !!numero, 'sitemap : seulement avec NOVA');
  // Aucun lien visible sans numéro : chaque lien vers la page est dans un bloc .avec-nova.
  const dossier = path.join(__dirname, '..', 'vitrine');
  for (const f of fs.readdirSync(dossier).filter((x) => x.endsWith('.html') && x !== 'credit-impot.html')) {
    assert.doesNotMatch(nova.pageVisible(page(f), ''), /href="[^"]*credit-impot/, f);
  }
});
