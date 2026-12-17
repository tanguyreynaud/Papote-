const test = require('node:test');
const assert = require('node:assert');
const { Timestamp } = require('firebase-admin/firestore');
const ct = require('./code-telephone');

// Base en mémoire : assez de Firestore pour code-telephone.js (doc, collection, where, collectionGroup, FieldValue).
function fausseBase(depart = {}) {
  const docs = new Map(Object.entries(depart));
  let auto = 0;
  const appliquer = (avant, d) => {
    const r = { ...(avant || {}) };
    for (const [k, v] of Object.entries(d)) {
      const m = v && v.methodName;
      if (m === 'FieldValue.delete') delete r[k];
      else if (m === 'FieldValue.increment') r[k] = (r[k] || 0) + v.operand;
      else if (m === 'FieldValue.serverTimestamp') r[k] = Timestamp.fromMillis(0);
      else r[k] = v;
    }
    return r;
  };
  const refDe = (chemin) => {
    const morceaux = chemin.split('/');
    const parentRef = (c) => {
      const p = c.split('/');
      return { id: p[p.length - 1], parent: p.length > 2 ? { id: p[p.length - 3], parent: parentDe(p.slice(0, -2).join('/')) } : null };
    };
    const parentDe = (c) => {
      const p = c.split('/');
      return { id: p[p.length - 1], parent: p.length > 1 ? { id: p[p.length - 2] } : null };
    };
    return {
      id: morceaux[morceaux.length - 1], chemin,
      parent: { id: morceaux[morceaux.length - 2], parent: morceaux.length > 2 ? { id: morceaux[morceaux.length - 3], parent: morceaux.length > 3 ? { id: morceaux[morceaux.length - 4] } : null } : null },
      get: async () => snap(chemin),
      set: async (d) => { docs.set(chemin, appliquer({}, d)); },
      update: async (d) => { if (!docs.has(chemin)) throw new Error(`absent ${chemin}`); docs.set(chemin, appliquer(docs.get(chemin), d)); },
      delete: async () => { docs.delete(chemin); },
      _p: parentRef,
    };
  };
  const snap = (chemin) => ({ id: chemin.split('/').pop(), exists: docs.has(chemin), data: () => docs.get(chemin), get: (k) => (docs.get(chemin) || {})[k], ref: refDe(chemin) });
  const enfants = (col) => [...docs.keys()].filter((k) => k.startsWith(`${col}/`) && !k.slice(col.length + 1).includes('/')).map(snap);
  const requete = (liste) => ({
    get: async () => { const d = liste(); return { docs: d, empty: !d.length }; },
    where: (champ, op, v) => requete(() => liste().filter((s) => s.get(champ) === v)),
  });
  return {
    docs,
    doc: refDe,
    collection: (col) => ({ ...requete(() => enfants(col)), doc: () => refDe(`${col}/auto${++auto}`) }),
    collectionGroup: (nom) => requete(() => [...docs.keys()].filter((k) => { const p = k.split('/'); return p.length % 2 === 0 && p[p.length - 2] === nom; }).map(snap)),
  };
}

const base = () => fausseBase({
  'families/F1': { name: 'Mamie Emma', rev: 3 },
  'families/F1/members/U1': { name: 'Julie', role: 'membre' },
  'families/F1/members/U2': { name: 'Paul', role: 'membre', telephone: '06 11 11 11 11', telephoneVerifieLe: Timestamp.fromMillis(1) },
  'families/F1/members/T1': { name: 'Tablette', role: 'tablette' },
});
const T0 = Date.UTC(2026, 11, 17, 16, 0);

test('demander : le numéro attend, la tablette reçoit l\'ordre et le code (seulement haché côté serveur)', async () => {
  const db = base();
  const r = await ct.demander({ db, uid: 'U1', fid: 'F1', tel: '+33 6 12 34 56 78', maintenant: T0, tirer: () => 4829 });
  assert.deepStrictEqual(r.tablette, true);
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephoneAVerifier, '06 12 34 56 78');
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephone, undefined, 'pas encore utilisable par la tablette');
  const ordre = db.docs.get(`families/F1/commands/${r.commande}`);
  assert.strictEqual(ordre.type, 'codeTel');
  assert.strictEqual(ordre.target, 'T1');
  assert.strictEqual(ordre.tel, '0612345678');
  assert.strictEqual(ordre.state, 'pending');
  assert.strictEqual(db.docs.get(`families/F1/commands/${r.commande}/secret/code`).code, '004829');
  const garde = db.docs.get('codesTel/F1_U1');
  assert.ok(!JSON.stringify(garde).includes('004829'), 'le code n\'est pas gardé en clair');
});

test('verifier : bon code → telephone écrit, rev + 1 ; mauvais code → essais restants', async () => {
  const db = base();
  await ct.demander({ db, uid: 'U1', fid: 'F1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  assert.deepStrictEqual(await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '111111', maintenant: T0 }), { ok: false, restants: 4 });
  const r = await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '123 456', maintenant: T0 + 60000 });
  assert.deepStrictEqual(r, { ok: true, telephone: '06 12 34 56 78' });
  const m = db.docs.get('families/F1/members/U1');
  assert.strictEqual(m.telephone, '06 12 34 56 78');
  assert.strictEqual(m.telephoneAVerifier, undefined);
  assert.ok(m.telephoneVerifieLe);
  assert.strictEqual(db.docs.get('families/F1').rev, 4);
  assert.ok(!db.docs.has('codesTel/F1_U1'));
});

test('verifier : 5 essais au plus, code de plus de 24 h refusé', async () => {
  const db = base();
  await ct.demander({ db, uid: 'U1', fid: 'F1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  for (let i = 0; i < 5; i++) await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '000000', maintenant: T0 });
  await assert.rejects(ct.verifier({ db, uid: 'U1', fid: 'F1', code: '123456', maintenant: T0 }), /trop/);
  const db2 = base();
  await ct.demander({ db: db2, uid: 'U1', fid: 'F1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  await assert.rejects(ct.verifier({ db: db2, uid: 'U1', fid: 'F1', code: '123456', maintenant: T0 + ct.VALIDITE_MS + 1 }), /expire/);
});

test('demander : numéro d\'un autre proche, numéro étranger, tablette, 6e code du jour → refusés', async () => {
  const db = base();
  await assert.rejects(ct.demander({ db, uid: 'U1', fid: 'F1', tel: '06 11 11 11 11', maintenant: T0 }), /Paul/);
  await assert.rejects(ct.demander({ db, uid: 'U1', fid: 'F1', tel: '+44 7700 900000', maintenant: T0 }), /06 ou 07/);
  await assert.rejects(ct.demander({ db, uid: 'T1', fid: 'F1', tel: '0612345678', maintenant: T0 }), /permission|partie/);
  await assert.rejects(ct.demander({ db, uid: 'X', fid: 'F1', tel: '0612345678', maintenant: T0 }), /partie/);
  for (let i = 0; i < ct.CODES_PAR_JOUR; i++) await ct.demander({ db, uid: 'U1', fid: 'F1', tel: '0612345678', maintenant: T0 });
  await assert.rejects(ct.demander({ db, uid: 'U1', fid: 'F1', tel: '0612345678', maintenant: T0 }), /Trop de codes/);
  // Un seul ordre en attente à la fois : les précédents sont retirés.
  assert.strictEqual([...db.docs.keys()].filter((k) => /^families\/F1\/commands\/[^/]+$/.test(k)).length, 1);
});

test('demander sans tablette dans la famille : le numéro attend, aucun ordre', async () => {
  const db = base();
  db.docs.delete('families/F1/members/T1');
  const r = await ct.demander({ db, uid: 'U1', fid: 'F1', tel: '0612345678', maintenant: T0 });
  assert.strictEqual(r.tablette, false);
  assert.ok(![...db.docs.keys()].some((k) => k.includes('/commands/')));
});

test('grâce : un numéro jamais vérifié marche 14 jours, puis repasse « à vérifier »', async () => {
  const db = base();
  db.docs.set('families/F1/members/U1', { name: 'Julie', role: 'membre', telephone: '06 12 34 56 78' });
  assert.strictEqual(await ct.grace({ db, maintenant: T0 }), 0);
  assert.ok(db.docs.get('families/F1/members/U1').telephoneGraceLe);
  assert.strictEqual(await ct.grace({ db, maintenant: T0 + ct.GRACE_MS - 1 }), 0);
  assert.strictEqual(await ct.grace({ db, maintenant: T0 + ct.GRACE_MS + 1 }), 1);
  const m = db.docs.get('families/F1/members/U1');
  assert.strictEqual(m.telephone, undefined);
  assert.strictEqual(m.telephoneAVerifier, '06 12 34 56 78');
  assert.strictEqual(db.docs.get('families/F1').rev, 4);
  assert.strictEqual(db.docs.get('families/F1/members/U2').telephone, '06 11 11 11 11', 'numéro vérifié : jamais touché');
});
