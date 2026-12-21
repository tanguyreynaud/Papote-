const test = require('node:test');
const assert = require('node:assert');
const { permisEnNombre, jourParis, PLAFOND_JOUR, RESERVE_URGENTS } = require('./quota-courriels');

test('sans plafond par jour (Postmark, 21/12) : tout part, rien n\'est retenu', { skip: Boolean(process.env.BREVO_PLAFOND_JOUR) }, () => {
  const { confortPermis } = require('./quota-courriels');
  assert.strictEqual(PLAFOND_JOUR, 0);
  assert.strictEqual(RESERVE_URGENTS, 0);
  assert.strictEqual(permisEnNombre(0, 5000), 5000);
  assert.strictEqual(permisEnNombre(4000, 20), 20);
  assert.strictEqual(confortPermis(0), true);
  assert.strictEqual(confortPermis(10000), true);
});

test('avec Brevo (BREVO_PLAFOND_JOUR=300) : jamais les 100 derniers e-mails du jour', () => {
  assert.strictEqual(permisEnNombre(0, 500, 300), 200);
  assert.strictEqual(permisEnNombre(150, 500, 300), 50);
  assert.strictEqual(permisEnNombre(150, 20, 300), 20);
  assert.strictEqual(permisEnNombre(250, 20, 300), 0);
  assert.strictEqual(permisEnNombre(400, 20, 300), 0);
});

test('compteur du jour à l\'heure de Paris (Brevo remet à zéro chaque jour)', () => {
  assert.strictEqual(jourParis(Date.parse('2027-01-31T23:30:00Z')), '2027-02-01');
  assert.strictEqual(jourParis(Date.parse('2027-07-31T21:59:00Z')), '2027-07-31');
});

test('e-mails de confort avec Brevo : jamais dans les 100 derniers envois du jour', () => {
  const { confortPermis } = require('./quota-courriels');
  assert.strictEqual(confortPermis(0, 300), true);
  assert.strictEqual(confortPermis(199, 300), true);
  assert.strictEqual(confortPermis(200, 300), false);
  assert.strictEqual(confortPermis(450, 300), false);
});

test('confortAutorise : retenu avec une ligne de journal, compteur illisible = envoyé', async () => {
  const { confortAutorise } = require('./quota-courriels');
  const lignes = [];
  const logger = { warn: (...x) => lignes.push(x.join(' ')) };
  const db = (n, panne = false) => ({ doc: () => ({ get: async () => { if (panne) throw new Error('panne'); return { exists: true, get: () => n }; } }) });
  assert.strictEqual(await confortAutorise(db(10), { a: 'x@exemple.fr', sujet: 'Bienvenue' }, logger), true);
  // Le plafond du jour vient de functions/.env (BREVO_PLAFOND_JOUR, Brevo seulement) : sans lui, rien n'est retenu.
  const { PLAFOND_JOUR } = require('./quota-courriels');
  assert.strictEqual(await confortAutorise(db(200), { a: 'x@exemple.fr', sujet: 'Bienvenue' }, logger), !(PLAFOND_JOUR > 0));
  if (PLAFOND_JOUR > 0) assert.match(lignes[0], /non envoyé à x@exemple\.fr/);
  assert.strictEqual(await confortAutorise(db(0, true), {}, logger), true);
});

// ---------- Plafond par mois (Postmark gratuit : 100 e-mails, 07/12) ----------

test('mois de quota : il repart le jour réglé, à l\'heure de Paris', () => {
  const { cycleParis } = require('./quota-courriels');
  assert.strictEqual(cycleParis(Date.parse('2026-12-12T10:00:00Z'), 7), '2026-12-07');
  assert.strictEqual(cycleParis(Date.parse('2027-01-06T22:00:00Z'), 7), '2026-12-07');
  assert.strictEqual(cycleParis(Date.parse('2027-01-06T23:30:00Z'), 7), '2027-01-07');
  assert.strictEqual(cycleParis(Date.parse('2027-03-15T10:00:00Z'), 1), '2027-03-01');
});

test('e-mails de confort : jamais dans les 30 derniers pour cent du mois ; sans plafond par mois, toujours', () => {
  const { confortPermisMois } = require('./quota-courriels');
  assert.strictEqual(confortPermisMois(69, 100), true);
  assert.strictEqual(confortPermisMois(70, 100), false);
  assert.strictEqual(confortPermisMois(5000, 0), true);
});

test('Papote est prévenu une fois à 70 % et une fois à 90 % du mois', () => {
  const { seuilFranchi } = require('./quota-courriels');
  assert.strictEqual(seuilFranchi(69, 1, 100), null);
  assert.strictEqual(seuilFranchi(70, 1, 100), 0.7);
  assert.strictEqual(seuilFranchi(71, 1, 100), null);
  assert.strictEqual(seuilFranchi(90, 1, 100), 0.9);
  assert.strictEqual(seuilFranchi(95, 30, 100), 0.9, 'un envoi en nombre qui saute les deux seuils : un seul e-mail');
  assert.strictEqual(seuilFranchi(500, 1, 0), null);
});

test('compterMois : compte dans le document du mois et prévient Papote au seuil', async () => {
  const fichier = require.resolve('./quota-courriels');
  delete require.cache[fichier];
  process.env.MAIL_PLAFOND_MOIS = '100';
  process.env.MAIL_JOUR_CYCLE = '7';
  const q = require('./quota-courriels');
  try {
    const docs = {};
    const db = { doc: (chemin) => ({
      set: async (v) => { docs[chemin] = (docs[chemin] || 0) + v.n.operand; },
      get: async () => ({ exists: chemin in docs, get: () => docs[chemin] }),
    }) };
    const alertes = [];
    q.surSeuilDuMois(async (titre, detail) => { alertes.push({ titre, detail }); });
    const logger = { warn: () => {} };
    for (let i = 0; i < 69; i++) await q.compterMois(db, 1, logger);
    assert.deepStrictEqual(alertes, []);
    await q.compterMois(db, 1, logger);
    assert.strictEqual(alertes.length, 1);
    assert.match(alertes[0].titre, /70 envoyés sur 100 ce mois-ci/);
    assert.strictEqual(Object.keys(docs).length, 1);
    assert.match(Object.keys(docs)[0], /^interne\/courriels-mois-\d{4}-\d{2}-07$/);
    // Compteur du mois à 70 : un e-mail de confort est retenu, même si la journée est calme.
    const lignes = [];
    const dbConfort = { doc: (chemin) => ({ get: async () => ({ exists: true, get: () => (/mois/.test(chemin) ? 70 : 3) }) }) };
    assert.strictEqual(await q.confortAutorise(dbConfort, { a: 'x@exemple.fr', sujet: 'Bienvenue' }, { warn: (...x) => lignes.push(x.join(' ')) }), false);
    assert.match(lignes[0], /70 partis ce mois-ci sur 100/);
  } finally {
    delete process.env.MAIL_PLAFOND_MOIS;
    delete process.env.MAIL_JOUR_CYCLE;
    delete require.cache[fichier];
  }
});

test('envois en nombre : jamais les 30 derniers pour cent du mois quand l\'envoyeur est plafonné par mois', () => {
  const { permisEnNombreCeMois } = require('./quota-courriels');
  assert.strictEqual(permisEnNombreCeMois(0, 150, 100), 70);
  assert.strictEqual(permisEnNombreCeMois(60, 150, 100), 10);
  assert.strictEqual(permisEnNombreCeMois(60, 5, 100), 5);
  assert.strictEqual(permisEnNombreCeMois(70, 5, 100), 0);
  assert.strictEqual(permisEnNombreCeMois(95, 5, 100), 0);
  // Sans plafond par mois : seul le plafond du jour compte.
  assert.strictEqual(permisEnNombreCeMois(5000, 150, 0), 150);
});

test('réserve entamée : par le jour, ou par le mois quand l\'envoyeur est plafonné par mois', async () => {
  const q = require('./quota-courriels');
  const base = (jour, mois) => ({ doc: (chemin) => ({ get: async () => ({ exists: true, get: () => (/courriels-mois-/.test(chemin) ? mois : jour) }) }) });
  assert.strictEqual(await q.reserveEntamee(base(10, 10)), false);
  // Le plafond du jour vient de functions/.env (BREVO_PLAFOND_JOUR) : sans lui (Postmark), le jour ne compte pas.
  assert.strictEqual(await q.reserveEntamee(base(200, 10)), q.PLAFOND_JOUR > 0, 'les 100 derniers du jour');
  // Le plafond du mois vient de functions/.env (MAIL_PLAFOND_MOIS) : sans lui, seul le jour compte.
  assert.strictEqual(await q.reserveEntamee(base(10, 5000)), q.PLAFOND_MOIS > 0);
});
