'use strict';

const test = require('node:test');
const assert = require('node:assert');
const p = require('./push-admin');
const mail = require('./mail');

// Base imitée : documents par chemin, transactions immédiates.
function fausseBase(depart = {}) {
  const docs = new Map(Object.entries(depart));
  const ref = (chemin) => ({
    chemin,
    async get() { const v = docs.get(chemin); return { exists: !!v, data: () => v, get: (k) => v && v[k] }; },
    async update(x) { docs.set(chemin, { ...docs.get(chemin), ...x }); },
  });
  return {
    docs,
    doc: ref,
    collection: (nom) => ({ async get() {
      return { docs: [...docs.keys()].filter((k) => k.startsWith(`${nom}/`)).map((k) => ({ ref: ref(k), get: (c) => docs.get(k)[c] })) };
    } }),
    async runTransaction(f) {
      return f({ get: (r) => r.get(), set: (r, v) => docs.set(r.chemin, v) });
    },
  };
}
const messagerie = (envoyes, erreurs = {}) => () => ({
  async sendEachForMulticast(m) {
    envoyes.push(m);
    const responses = m.tokens.map((t) => (erreurs[t] ? { success: false, error: { code: erreurs[t] } } : { success: true }));
    return { responses, successCount: responses.filter((r) => r.success).length };
  },
});
const PAPOTE = 'contact@mapapote.fr';

test('aNotifier : un e-mail d\'alerte à contact@ oui ; récap, e-mail aux familles, confort non', () => {
  assert.strictEqual(p.aNotifier({ a: PAPOTE, contenu: mail.alerteAdmin({ titre: 'Tablette muette', detail: 'x' }) }, PAPOTE), true);
  assert.strictEqual(p.aNotifier({ a: 'claire@exemple.fr', contenu: mail.alerteAdmin({ titre: 'x', detail: 'x' }) }, PAPOTE), false);
  assert.strictEqual(p.aNotifier({ a: PAPOTE, contenu: Object.defineProperty({ subject: 'Récap' }, 'sansNotification', { value: true }) }, PAPOTE), false);
});

test('lienDuMail : la commande du bouton « Ouvrir la commande », sinon l\'accueil', () => {
  const c = mail.alerteAdmin({ titre: 'SEPA refusé', detail: 'x', commande: 'abc_123' });
  assert.match(p.lienDuMail(c), /^#commande\/abc_123$/);
  assert.strictEqual(p.lienDuMail({ html: '<a href="https://evil.example/x">' }), '#accueil');
});

test('envoyer : tous les téléphones une fois, même titre pas renotifié, jetons périmés retirés', async () => {
  const db = fausseBase({ 'adminPush/t': { tokens: ['A', 'B'] }, 'adminPush/m': { tokens: ['B', 'C'] } });
  const envoyes = [];
  const n = await p.envoyer(db, { titre: 'Nouvel abonnement 7JSM', texte: 'Claire', lien: '#commande/x' },
    { messagerie: messagerie(envoyes, { C: 'messaging/registration-token-not-registered' }), maintenant: 1e12 });
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(envoyes[0].tokens, ['A', 'B', 'C']);
  assert.deepStrictEqual(envoyes[0].data, { type: 'admin', titre: 'Nouvel abonnement 7JSM', texte: 'Claire', lien: '#commande/x' });
  assert.deepStrictEqual(db.docs.get('adminPush/m').tokens, ['B']);
  assert.strictEqual(await p.envoyer(db, { titre: 'Nouvel abonnement 7JSM' }, { messagerie: messagerie(envoyes), maintenant: 1e12 + 60e3 }), 0);
  assert.strictEqual(envoyes.length, 1);
});

test('envoyer : plafond du jour', async () => {
  const db = fausseBase({ 'adminPush/t': { tokens: ['A'] }, 'gestion/notifAdmin': { jour: '2001-09-09', n: p.PAR_JOUR } });
  assert.strictEqual(await p.envoyer(db, { titre: 'x' }, { messagerie: messagerie([]), maintenant: 1e12 }), 0);
});

test('ranger : ajout sans doublon, 5 téléphones au plus, retrait', async () => {
  const db = fausseBase();
  for (const j of ['1', '2', '3', '2', '4', '5', '6']) await p.ranger(db, 'u', 't@x', { action: 'ajouter', jeton: j });
  assert.deepStrictEqual(db.docs.get('adminPush/u').tokens, ['3', '2', '4', '5', '6']);
  await p.ranger(db, 'u', 't@x', { action: 'retirer', jeton: '4' });
  assert.deepStrictEqual(db.docs.get('adminPush/u').tokens, ['3', '2', '5', '6']);
  await assert.rejects(p.ranger(db, 'u', 't@x', { action: 'ajouter', jeton: '' }));
});
