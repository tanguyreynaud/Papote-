// Demande pour rejoindre la famille restée sans réponse : e-mail aux responsables 10 minutes après la notification,
// une seule fois, et rien si un responsable a déjà répondu (demande-relance.js ; Tanguy 14/12).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { relancer, encoreEnAttente, DELAI_MS } = require('./demande-relance');

const T0 = Date.UTC(2026, 11, 14, 15);
const muet = { info() {}, warn() {}, error() {} };

// Base imitée : documents par chemin, et la seule requête dont la relance a besoin.
function base(docs) {
  const instantane = (chemin) => { const d = docs[chemin]; return { id: chemin.split('/').pop(), ref: ref(chemin), exists: !!d, data: () => d, get: (c) => (d || {})[c] }; };
  const ref = (chemin) => ({ chemin, get: async () => instantane(chemin), update: async (d) => { Object.assign(docs[chemin], d); } });
  return {
    docs,
    doc: ref,
    getAll: async (...refs) => refs.map((r) => instantane(r.chemin)),
    collection: (nom) => ({ where: (champ, op, v) => ({ limit: () => ({ get: async () => ({
      docs: Object.keys(docs).filter((c) => c.startsWith(`${nom}/`) && typeof docs[c][champ] === 'number' && docs[c][champ] <= v).map(instantane),
    }) }) }) }),
  };
}
const famille = (demande, marque) => base({
  'families/f': { name: 'Mamie Jeanne', createdBy: 'paul', admins: ['julie', 'parti'] },
  'families/f/members/paul': { name: 'Paul', role: 'famille', status: 'active', email: 'paul@exemple.fr' },
  'families/f/members/julie': { name: 'Julie', role: 'famille', status: 'active', email: 'julie@exemple.fr' },
  ...(demande ? { 'families/f/members/anne': demande } : {}),
  'limites/demande-f-anne': marque,
  'limites/invitations-f': { n: 3 },
});
const boite = () => { const b = []; b.ecrire = async (db, fid, uids, contenuPour) => { b.push({ fid, uids, contenu: contenuPour() }); return uids.length; }; return b; };
const enAttente = { name: 'Anne', role: 'famille', status: 'pending', email: 'anne@exemple.fr' };

test('toujours en attente 10 minutes après la notification : un e-mail aux responsables encore là, une seule fois', async () => {
  const db = famille(enAttente, { fid: 'f', uid: 'anne', relance: T0 + DELAI_MS });
  const b = boite();
  assert.strictEqual(await relancer(db, { maintenant: T0 + DELAI_MS - 1, ecrire: b.ecrire, logger: muet }), 0, 'pas avant les 10 minutes');
  assert.strictEqual(await relancer(db, { maintenant: T0 + DELAI_MS, ecrire: b.ecrire, logger: muet }), 2);
  assert.deepStrictEqual(b[0].uids, ['paul', 'julie'], 'l\'ancien responsable parti n\'est pas prévenu');
  assert.match(b[0].contenu.subject, /Anne/);
  assert.match(b[0].contenu.html, /famille=f&amp;voir=membres|famille=f&voir=membres/);
  assert.strictEqual(await relancer(db, { maintenant: T0 + 3 * DELAI_MS, ecrire: b.ecrire, logger: muet }), 0, 'jamais deux fois');
  assert.strictEqual(b.length, 1);
});

test('demande déjà acceptée, refusée (fiche effacée) ou famille disparue : aucun e-mail', async () => {
  for (const fiche of [{ ...enAttente, status: 'active' }, null]) {
    const db = famille(fiche, { fid: 'f', uid: 'anne', relance: T0 });
    const b = boite();
    assert.strictEqual(await relancer(db, { maintenant: T0 + 1, ecrire: b.ecrire, logger: muet }), 0);
    assert.strictEqual(b.length, 0);
    assert.strictEqual(db.docs['limites/demande-f-anne'].relance, null, 'la marque ne repasse pas toutes les 5 minutes');
  }
  assert.strictEqual(encoreEnAttente(null, null), false);
});

test('une marque abîmée ou une panne d\'e-mail n\'arrête pas les autres demandes', async () => {
  const db = famille(enAttente, { fid: 'f', uid: 'anne', relance: T0 });
  db.docs['limites/demande-x-y'] = { fid: 'a/b', uid: 7, relance: T0 };
  const b = boite();
  assert.strictEqual(await relancer(db, { maintenant: T0, ecrire: b.ecrire, logger: muet }), 2);
  const casse = famille(enAttente, { fid: 'f', uid: 'anne', relance: T0 });
  assert.strictEqual(await relancer(casse, { maintenant: T0, ecrire: async () => { throw new Error('panne'); }, logger: muet }), 0);
});

test('branchements : la demande notée à relancer quand la notification est partie, la relance toutes les 5 minutes', () => {
  const index = fs.readFileSync(require.resolve('./index.js'), 'utf8');
  assert.match(index, /create\(\{ le: FieldValue\.serverTimestamp\(\), fid, uid \}\)/);
  assert.match(index, /update\(\{ relance: Date\.now\(\) \+ require\('\.\/demande-relance'\)\.DELAI_MS \}\)/);
  const alertes = fs.readFileSync(require.resolve('./alertes.js'), 'utf8');
  assert.match(alertes, /every 5 minutes[^\n]*secrets: \[require\('\.\/sonnerie-perdue'\)\.MAIL_MOT_DE_PASSE\]/);
  assert.match(alertes, /require\('\.\/demande-relance'\)\.relancer\(db, \{ maintenant \}\)/);
});
