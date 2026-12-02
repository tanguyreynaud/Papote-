const test = require('node:test');
const assert = require('node:assert');
const { reveiller, aChange, changements, doitPinger } = require('./reveil');
require('./push')._test.reglerPause(0); // le nouvel essai n'attend pas pendant les essais

// Base imitée : membres d'une famille et leurs jetons privés.
function base(membres, jetons) {
  const maj = [];
  const ref = (chemin) => ({ chemin, update: async (d) => { maj.push({ chemin, d }); } });
  return {
    maj,
    collection: (chemin) => ({
      where: (champ, op, valeur) => ({
        get: async () => {
          const docs = membres.filter((m) => m[champ] === valeur).map((m) => ({ id: m.id }));
          return { empty: !docs.length, docs };
        },
      }),
    }),
    doc: (chemin) => ref(chemin),
    getAll: async (...refs) => refs.map((r) => {
      const uid = r.chemin.split('/')[3];
      const j = jetons[uid];
      return { exists: !!j, get: (champ) => (j ? j[champ] : undefined) };
    }),
  };
}
const messagerie = (reponses, envois) => () => ({
  sendEachForMulticast: async (m) => { envois.push(m); return { responses: reponses }; },
});

test('réveil : seules les tablettes de la famille sont réveillées, en priorité haute', async () => {
  const db = base([{ id: 't1', role: 'tablette' }, { id: 'julie', role: 'famille' }], { t1: { tablette: ['jeton-t1'] }, julie: { natifs: ['jeton-julie'] } });
  const envois = [];
  const n = await reveiller(db, 'F1', { type: 'appel', id: 'c1' }, 60, messagerie([{ success: true }], envois));
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(envois[0].tokens, ['jeton-t1']);
  assert.strictEqual(envois[0].android.priority, 'high');
  assert.strictEqual(envois[0].android.ttl, 60_000);
  assert.deepStrictEqual(envois[0].data, { type: 'appel', id: 'c1' });
});

test('réveil : tablette sans jeton (ancienne version) : rien envoyé, rien ne casse', async () => {
  const db = base([{ id: 't1', role: 'tablette' }], {});
  const envois = [];
  assert.strictEqual(await reveiller(db, 'F1', { type: 'famille' }, 600, messagerie([], envois)), 0);
  assert.strictEqual(envois.length, 0);
});

test('réveil : un jeton périmé est oublié', async () => {
  const db = base([{ id: 't1', role: 'tablette' }, { id: 't2', role: 'tablette' }], { t1: { tablette: ['vieux'] }, t2: { tablette: ['bon'] } });
  const envois = [];
  const n = await reveiller(db, 'F1', { type: 'famille' }, 600,
    messagerie([{ success: false, error: { code: 'messaging/registration-token-not-registered' } }, { success: true }], envois));
  assert.strictEqual(n, 1);
  assert.strictEqual(db.maj.length, 1);
  assert.strictEqual(db.maj[0].chemin, 'families/F1/members/t1/private/push');
});

test('réveil : réseau coupé entre le serveur et Google (erreur passagère) : aucun jeton oublié, la tablette garde son réveil', async () => {
  const db = base([{ id: 't1', role: 'tablette' }], { t1: { tablette: ['bon'] } });
  const envois = [];
  const n = await reveiller(db, 'F1', { type: 'famille' }, 600, messagerie([{ success: false, error: { code: 'messaging/unavailable' } }], envois));
  assert.strictEqual(n, 0, 'aucune tablette atteinte');
  assert.strictEqual(envois.length, 2, 'un nouvel essai, un seul');
  assert.deepStrictEqual(db.maj, [], 'le jeton reste : il resservira au prochain réveil');
  const n2 = await reveiller(db, 'F1', { type: 'famille' }, 600, messagerie([{ success: false, error: { code: 'messaging/internal-error' } }], envois));
  assert.strictEqual(n2, 0);
  assert.deepStrictEqual(db.maj, []);
});

test('réveil : service de notifications injoignable : l\'erreur remonte (la fonction échoue, rien n\'est effacé)', async () => {
  const db = base([{ id: 't1', role: 'tablette' }], { t1: { tablette: ['bon'] } });
  let essais = 0;
  const panne = () => ({ sendEachForMulticast: async () => { essais += 1; throw new Error('getaddrinfo ENOTFOUND fcm.googleapis.com'); } });
  await assert.rejects(reveiller(db, 'F1', { type: 'famille' }, 600, panne), /ENOTFOUND/);
  assert.strictEqual(essais, 2, 'un nouvel essai avant d\'abandonner');
  assert.deepStrictEqual(db.maj, []);
});

test('réveil : hoquet du réseau au premier essai : le deuxième réveille la tablette', async () => {
  const db = base([{ id: 't1', role: 'tablette' }], { t1: { tablette: ['bon'] } });
  let essais = 0;
  const hoquet = () => ({ sendEachForMulticast: async () => { essais += 1; if (essais === 1) throw new Error('socket hang up'); return { responses: [{ success: true }] }; } });
  assert.strictEqual(await reveiller(db, 'F1', { type: 'appel', id: 'c1' }, 60, hoquet), 1);
});

test('réveil : jeton rangé en texte seul, en double ou abîmé : la tablette est réveillée une fois, rien ne casse', async () => {
  const db = base([{ id: 't1', role: 'tablette' }, { id: 't2', role: 'tablette' }, { id: 't3', role: 'tablette' }],
    { t1: { tablette: 'jeton-seul' }, t2: { tablette: ['double', 'double', '', 7, null] }, t3: { tablette: { a: 1 } } });
  const envois = [];
  const n = await reveiller(db, 'F1', { type: 'famille', n: 3 }, 600, messagerie([{ success: true }, { success: true }], envois));
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(envois[0].tokens, ['jeton-seul', 'double']);
  assert.deepStrictEqual(envois[0].data, { type: 'famille', n: '3' }, 'les données partent en texte');
});

test('fiche de la famille : un compte tenu par le serveur ne réveille pas la tablette', () => {
  assert.strictEqual(aChange({ name: 'Mamie', nbProches: 3 }, { name: 'Mamie', nbProches: 4 }), false);
  assert.strictEqual(aChange({ name: 'Mamie', rev: 1 }, { name: 'Mamie', rev: 2 }), true);
  assert.strictEqual(aChange({ name: 'Mamie' }, { name: 'Mamie', veille: { de: 22, a: 7 } }), true);
  assert.strictEqual(aChange(undefined, { name: 'Mamie' }), true);
  assert.deepStrictEqual(changements({ name: 'Mamie', rev: 1, updatedAt: 1 }, { name: 'Mamie', rev: 2, updatedAt: 2 }), ['rev']);
});

test('auto-contrôle : ping seulement quand pingDemande change et qu\'un jeton existe', () => {
  const t = (ms) => ({ toMillis: () => ms });
  assert.strictEqual(doitPinger(null, { tablette: ['j'], pingDemande: t(1) }), true);
  assert.strictEqual(doitPinger({ tablette: ['j'], pingDemande: t(1) }, { tablette: ['j'], pingDemande: t(2) }), true);
  assert.strictEqual(doitPinger({ tablette: ['j'], pingDemande: t(1) }, { tablette: ['j'], pingDemande: t(1) }), false, 'rien de neuf');
  assert.strictEqual(doitPinger({ tablette: ['j'] }, { tablette: ['j', 'k'] }), false, 'jeton ajouté sans demande');
  assert.strictEqual(doitPinger(null, { tablette: [], pingDemande: t(1) }), false, 'pas de jeton');
  assert.strictEqual(doitPinger(null, { tablette: 'j', pingDemande: t(1) }), true, 'jeton en texte seul');
  assert.strictEqual(doitPinger(null, { tablette: [3], pingDemande: t(1) }), false, 'jeton abîmé');
  assert.strictEqual(doitPinger({ tablette: ['j'], pingDemande: t(1) }, null), false, 'document effacé');
});
