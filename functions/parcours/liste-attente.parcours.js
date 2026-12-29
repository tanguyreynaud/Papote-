// Liste d'attente prévenue toute seule (Tanguy, 29/12) : par la tâche de chaque heure, 2 personnes par tablette en vente,
// dans l'ordre d'inscription, les suivants 2 jours après.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA } = require('./commun');

brancher();

const HEURE = 1 / 24;
const mail = (n) => `attente${n}@exemple.fr`;
const prevenus = (n) => [...Array(n)].map((_, i) => mailsA(mail(i + 1)).filter((m) => /est disponible/.test(m)).length).join('');
const passage = async () => { await s.tache('prevenirListeAttente'); await s.calme(); };
const lire = () => s.appeler('gestionListeAttente', { action: 'lire' }, a.TANGUY);
async function inscrire(n) {
  for (let i = 1; i <= n; i++) {
    await s.requete('listeAttente', { corps: { email: mail(i), accord: false }, depuis: `192.0.2.${i}` });
    s.avancer(HEURE / 60);
  }
  await s.calme();
}
// Avance jusqu'à une heure de la journée où les e-mails partent.
const matin = () => { while (!require('../liste-attente').heurePermise(Date.now())) s.avancer(HEURE); };

test('liste d\'attente : rien sans tablette, puis 2 par tablette, les suivants 2 jours après, jamais deux fois', async () => {
  await inscrire(5);
  matin();
  await passage();
  assert.strictEqual(prevenus(5), '00000');
  await a.tablettePreparee();
  await passage();
  assert.strictEqual(prevenus(5), '11000');
  await passage();
  assert.strictEqual(prevenus(5), '11000');
  const e = await lire();
  assert.deepStrictEqual([e.ouvert, e.arrete, e.libres], [true, false, 1]);
  assert.deepStrictEqual(e.personnes.map((p) => p.etat), ['prevenu', 'prevenu', 'attend', 'attend', 'attend']);
  assert.ok(e.prochainLe > Date.now());
  s.avancer(2 + HEURE);
  matin();
  await passage();
  assert.strictEqual(prevenus(5), '11110');
  // Deux passages en même temps : une seule fois chacun.
  s.avancer(2 + HEURE);
  matin();
  await Promise.all([passage(), s.tache('prevenirListeAttente')]);
  await s.calme();
  assert.strictEqual(prevenus(5), '11111');
});

test('liste d\'attente : arrêtée dans l\'admin, commandes fermées ou nuit, rien ne part', async () => {
  await a.tablettePreparee();
  await inscrire(2);
  matin();
  assert.strictEqual((await s.appeler('gestionListeAttente', { action: 'arreter' }, a.TANGUY)).arrete, true);
  await passage();
  assert.strictEqual(prevenus(2), '00');
  await s.appeler('gestionListeAttente', { action: 'reprendre' }, a.TANGUY);
  process.env.COMMANDES_OUVERTES = 'non';
  try {
    await passage();
    assert.strictEqual((await lire()).ouvert, false);
    assert.strictEqual(prevenus(2), '00');
  } finally { process.env.COMMANDES_OUVERTES = 'oui'; }
  while (require('../liste-attente').heurePermise(Date.now())) s.avancer(HEURE);
  await passage();
  assert.strictEqual(prevenus(2), '00');
  matin();
  await passage();
  assert.strictEqual(prevenus(2), '11');
});

test('liste d\'attente : se réinscrire garde sa place ; déjà prévenu puis réinscrit, on repart à la fin et on est prévenu de nouveau', async () => {
  await inscrire(3);
  await s.requete('listeAttente', { corps: { email: mail(1) }, depuis: '192.0.2.9' });
  assert.deepStrictEqual((await lire()).personnes.map((p) => p.email), [mail(1), mail(2), mail(3)]);
  await a.tablettePreparee();
  matin();
  await passage();
  assert.strictEqual(prevenus(3), '110');
  s.avancer(HEURE);
  await s.requete('listeAttente', { corps: { email: mail(1) }, depuis: '192.0.2.9' });
  const { personnes } = await lire();
  assert.deepStrictEqual(personnes.map((p) => [p.email, p.etat]), [[mail(2), 'prevenu'], [mail(3), 'attend'], [mail(1), 'attend']]);
});

test('liste d\'attente : réservée à l\'exploitation', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await assert.rejects(s.appeler('gestionListeAttente', { action: 'lire' }, paul));
});
