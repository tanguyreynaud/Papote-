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
  assert.doesNotMatch(avec, /class="[^"]*sans-nova/);
  // Avec NOVA (24/12) : nouveau haut de page sans prix, « Ce que vous payez » avec le prix payé ; la FAQ reste.
  assert.match(avec, /pour papoter/);
  assert.match(avec, /id="questions"/);
  assert.doesNotMatch(avec, /Sans qu'elle touche à rien|id="tarifs"/);
});

test('NOVA : le prix payé en gros, le crédit d\'impôt à part (arrêté du 17 mars 2015, art. 5)', () => {
  const avec = nova.pageVisible(accueil, 'SAP123456789').match(/<main[\s\S]*<\/main>/)[0];
  // Jamais un prix après crédit d'impôt annoncé comme le prix : ni « À partir de 14,95 € », ni « 9,95 € » en gros.
  assert.doesNotMatch(avec, /À partir de/);
  assert.match(avec, /class="combien3"><small>Entre<\/small> 19,90&nbsp;€ <small>et<\/small> 29,90&nbsp;€<\/span><p class="credit3">soit 9,95&nbsp;€ à 14,95&nbsp;€ après crédit d'impôt<\/p>/);
  for (const m of avec.matchAll(/(9,95|14,95)/g)) assert.match(avec.slice(Math.max(0, m.index - 60), m.index + 60), /credit3/, 'un prix après crédit hors de sa ligne');
  // Le haut de page n'annonce aucun prix : deux boutons seulement.
  const haut = avec.match(/<section class="hero">[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(haut, /€/);
  assert.match(haut, /href="decouvrir\.html#prix">Voir mon prix<[\s\S]*href="decouvrir\.html">Comprendre Papote</);
});

test('NOVA : decouvrir.html (défilé, « Voir mon prix ») n\'existe pour personne tant que NOVA est vide', () => {
  const decouvrir = fs.readFileSync(path.join(__dirname, '..', 'vitrine', 'decouvrir.html'), 'utf8');
  assert.strictEqual(nova.numeroDuSite(decouvrir), '');
  assert.match(decouvrir, /var NOVA = '';\n\s*if \(!NOVA\) location\.replace\('\/'\);/);
  assert.match(decouvrir, /<meta name="robots" content="noindex">/);
  // Sans NOVA, l'accueil ne mène nulle part vers cette page.
  assert.doesNotMatch(nova.pageVisible(accueil, ''), /decouvrir\.html/);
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

test('NOVA : le guide du chat connaît les deux offres et annonce le prix payé avant le crédit d\'impôt', () => {
  const g = nova.guideNova('SAP123456789');
  assert.match(g, /29,90 € par mois avec la carte SIM/);
  assert.match(g, /19,90 € par mois quand la tablette passe par la box/);
  assert.match(g, /Ne jamais donner 14,95 € ou 9,95 € comme « le prix »/);
  assert.doesNotMatch(g, /au lieu de 29,90/);
});

test('chat du site : « Vérifier la connexion » n\'est proposé que lorsque la page existe pour les visiteurs (avec NOVA)', () => {
  const support = fs.readFileSync(path.join(__dirname, 'support.js'), 'utf8');
  assert.match(support, /if \(require\('\.\/nova'\)\.NUMERO\) reste\.connexion = CONNEXION_SITE;/);
  assert.strictEqual(nova.NUMERO, '', 'numéro rempli : vérifier aussi accueil.html, commande.html et decouvrir.html');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'vitrine', 'chat-support.js'), 'utf8'), /connexion: \['Vérifier la connexion', 'decouvrir\.html#connexion'\]/);
});

test('NOVA : le numéro du serveur et celui des trois pages du site sont les mêmes (site allumé + serveur oublié = box affichée, 29,90 € encaissés)', () => {
  for (const f of ['accueil.html', 'commande.html', 'decouvrir.html']) {
    const m = /var NOVA = '([^']*)';/.exec(fs.readFileSync(path.join(__dirname, '..', 'vitrine', f), 'utf8'));
    assert.ok(m, `${f} : « var NOVA = '…'; » introuvable`);
    assert.strictEqual(m[1], nova.NUMERO, `${f} et functions/nova.js n'ont pas le même numéro`);
  }
});
