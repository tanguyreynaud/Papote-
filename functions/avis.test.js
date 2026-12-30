const test = require('node:test');
const assert = require('node:assert');
const { sectionAvis, pageAvecAvis } = require('./avis');

test('aucun avis visible : pas de section', () => {
  assert.strictEqual(sectionAvis([]), '');
  assert.strictEqual(sectionAvis([{ prenom: 'A', texte: 'x', visible: false }]), '');
  assert.strictEqual(pageAvecAvis('<main><!-- AVIS --></main>', []), '<main></main>');
});

test('avis visibles triés, échappés, avec note', () => {
  const html = sectionAvis([
    { prenom: 'Luc', texte: 'Deux', visible: true, ordre: 2 },
    { prenom: 'Anne <b>', relation: 'fille de Jeanne', ville: 'Lyon', texte: 'Un "super"', note: 4, visible: true, ordre: 1 },
  ]);
  assert.ok(html.indexOf('Anne') < html.indexOf('Luc'));
  assert.ok(html.includes('Anne &lt;b&gt;'));
  assert.ok(html.includes('fille de Jeanne, Lyon'));
  assert.ok(html.includes('★★★★☆'));
  assert.ok(!html.includes('<b>Anne <b>'));
});

// ---------- Page Témoignages (21/12) ----------
const { sectionTemoignages, pageAvecTemoignages } = require('./avis');
const fs = require('node:fs');
const path = require('node:path');

test('témoignages : seulement visibles, datés et avec accord', () => {
  const base = { prenom: 'Claire', texte: 'Merci', visible: true, accord: true, recueilliLe: '2027-02-10' };
  assert.ok(sectionTemoignages([base]).includes('Claire'));
  assert.strictEqual(sectionTemoignages([{ ...base, accord: false }]), '');
  assert.strictEqual(sectionTemoignages([{ ...base, accord: undefined }]), '');
  assert.strictEqual(sectionTemoignages([{ ...base, recueilliLe: null }]), '');
  assert.strictEqual(sectionTemoignages([{ ...base, visible: false }]), '');
  assert.ok(sectionTemoignages([base]).includes('Témoignage recueilli en février 2027'));
  assert.ok(sectionTemoignages([{ ...base, recueilliLe: { toDate: () => new Date('2027-03-05T10:00:00Z') } }]).includes('mars 2027'));
});

test('témoignages : texte échappé, photo https seulement', () => {
  const t = { prenom: 'A<b>', relation: 'fils de Paulette', ville: 'Valence', texte: '"ok" <script>', visible: true, accord: true, recueilliLe: '2027-01' };
  const html = sectionTemoignages([{ ...t, photo: 'javascript:alert(1)' }]);
  assert.ok(html.includes('A&lt;b&gt;') && html.includes('&lt;script&gt;') && !html.includes('<script>'));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('fils de Paulette · Valence'));
  assert.ok(sectionTemoignages([{ ...t, photo: 'https://exemple.fr/p.jpg' }]).includes('<img src="https://exemple.fr/p.jpg"'));
});

test('gabarit du site : le message d\'attente reste sans témoignage, disparaît avec', () => {
  const gabarit = fs.readFileSync(path.join(__dirname, '..', 'vitrine', 'temoignages.html'), 'utf8');
  assert.ok(gabarit.includes('<!-- /TEMOIGNAGES -->'));
  assert.strictEqual(pageAvecTemoignages(gabarit, []), gabarit);
  const rempli = pageAvecTemoignages(gabarit, [{ prenom: 'Claire', texte: 'Merci', visible: true, accord: true, recueilliLe: '2027-02-10' }]);
  assert.ok(rempli.includes('Claire') && !rempli.includes('Les premiers témoignages arrivent'));
});

test('témoignages : étoiles seulement si la famille a donné une note', () => {
  const t = { prenom: 'Claire', texte: 'Merci', visible: true, accord: true, recueilliLe: '2027-02-10' };
  assert.ok(!sectionTemoignages([t]).includes('★'));
  assert.ok(sectionTemoignages([{ ...t, note: 5 }]).includes('★★★★★'));
});

test('témoignages : moyenne « 4,7/5 » et nombre d\'avis en haut', () => {
  const t = (note) => ({ prenom: 'A', texte: 'B', visible: true, accord: true, recueilliLe: '2027-02-10', note });
  const html = sectionTemoignages([t(5), t(5), t(4)]);
  assert.ok(html.includes('<b>4,7</b>/5'));
  assert.ok(html.includes('3 avis de familles'));
  assert.ok(html.indexOf('resume-avis') < html.indexOf('class="temoignages"'));
});

test('témoignages : la moyenne compte aussi les notes non publiées', () => {
  const t = (note, o = {}) => ({ prenom: 'A', texte: 'B', visible: true, accord: true, recueilliLe: '2027-02-10', note, ...o });
  const html = sectionTemoignages([t(5), t(5), t(2, { visible: false, accord: false })]);
  assert.ok(html.includes('<b>4</b>/5'), html);
  assert.ok(html.includes('3 avis de familles'));
  assert.ok(html.includes('publiées ou non'));
  assert.strictEqual((html.match(/class="temoignage"/g) || []).length, 2);
  const seules = sectionTemoignages([t(3, { visible: false, accord: false })]);
  assert.ok(seules.includes('<b>3</b>/5') && !seules.includes('class="temoignages"'));
});
