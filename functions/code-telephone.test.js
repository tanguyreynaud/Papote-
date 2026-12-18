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
  // Transactions : l'une après l'autre (comme Firestore, qui rejoue celle dont une lecture a changé), écritures
  // posées à la fin seulement, aucune si la fonction lève.
  let file = Promise.resolve();
  const runTransaction = (fn) => {
    const r = file.then(async () => {
      const ecritures = [];
      const tx = {
        get: (x) => x.get(),
        set: (ref, d) => { ecritures.push(() => ref.set(d)); },
        update: (ref, d) => { ecritures.push(() => ref.update(d)); },
        delete: (ref) => { ecritures.push(() => ref.delete()); },
      };
      const rendu = await fn(tx);
      for (const e of ecritures) await e();
      return rendu;
    });
    file = r.catch(() => {});
    return r;
  };
  return {
    docs,
    runTransaction,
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
const M = ct.ATTENTE_MS; // une minute entre deux SMS
// Faux envoi de SMS : note chaque SMS « parti ».
const boite = () => { const sms = []; const f = async (tel, texte) => { sms.push({ tel, texte }); }; f.sms = sms; return f; };
const dem = (db, o) => ct.demander({ db, fid: 'F1', envoyerSms: o.envoyerSms || (async () => {}), ...o });

test('demander : le numéro attend, le SMS part tout de suite (expéditeur Papote), le code seulement haché côté serveur', async () => {
  const db = base();
  const envoyerSms = boite();
  const r = await dem(db, { uid: 'U1', tel: '+33 6 12 34 56 78', maintenant: T0, tirer: () => 4829, envoyerSms });
  assert.deepStrictEqual(r, { envoye: true });
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephoneAVerifier, '06 12 34 56 78');
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephone, undefined, 'pas encore utilisable par la tablette');
  assert.deepStrictEqual(envoyerSms.sms, [{ tel: '0612345678', texte: 'Papote : votre code est 004 829. Il confirme votre numéro pour la tablette de Mamie Emma.' }]);
  assert.ok(![...db.docs.keys()].some((k) => k.includes('/commands/')), 'plus aucun ordre à la tablette');
  assert.ok(!JSON.stringify(db.docs.get('codesTel/U1')).includes('004829'), 'le code n\'est pas gardé en clair');
});

test('demander : un nouveau SMS au plus une fois par minute ; SMS raté = on peut réessayer tout de suite', async () => {
  const db = base();
  await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0 });
  await assert.rejects(dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0 + 30_000 }), (e) => e.message === 'attendre' && e.details.secondes === 30);
  await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0 + M });
  // Numéro corrigé : pas d'attente.
  await dem(db, { uid: 'U1', tel: '0698765432', maintenant: T0 + M + 1000 });
  const db2 = base();
  await assert.rejects(dem(db2, { uid: 'U1', tel: '0612345678', maintenant: T0, envoyerSms: async () => { throw new Error('Brevo SMS 402'); } }), /sms/);
  await dem(db2, { uid: 'U1', tel: '0612345678', maintenant: T0 + 1 });
});

test('verifier : bon code → telephone écrit, rev + 1 ; mauvais code → essais restants', async () => {
  const db = base();
  await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  assert.deepStrictEqual(await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '111111', maintenant: T0 }), { ok: false, restants: 4 });
  const r = await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '123 456', maintenant: T0 + 60000 });
  assert.deepStrictEqual(r, { ok: true, telephone: '06 12 34 56 78' });
  const m = db.docs.get('families/F1/members/U1');
  assert.strictEqual(m.telephone, '06 12 34 56 78');
  assert.strictEqual(m.telephoneAVerifier, undefined);
  assert.ok(m.telephoneVerifieLe);
  assert.strictEqual(db.docs.get('families/F1').rev, 4);
  assert.ok(!db.docs.has('codesTel/U1'));
});

test('verifier : 5 essais au plus, code de plus de 24 h refusé', async () => {
  const db = base();
  await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  for (let i = 0; i < 5; i++) await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '000000', maintenant: T0 });
  await assert.rejects(ct.verifier({ db, uid: 'U1', fid: 'F1', code: '123456', maintenant: T0 }), /trop/);
  assert.strictEqual(ct.VALIDITE_MS, 24 * 3600 * 1000);
  const db2 = base();
  await dem(db2, { uid: 'U1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  await assert.rejects(ct.verifier({ db: db2, uid: 'U1', fid: 'F1', code: '123456', maintenant: T0 + ct.VALIDITE_MS + 1 }), /expire/);
});

test('demander : numéro d\'un autre proche, numéro étranger, 6e code du jour → refusés', async () => {
  const db = base();
  await assert.rejects(dem(db, { uid: 'U1', tel: '06 11 11 11 11', maintenant: T0 }), /Paul/);
  await assert.rejects(dem(db, { uid: 'U1', tel: '+44 7700 900000', maintenant: T0 }), /06 ou 07/);
  for (let i = 0; i < ct.CODES_PAR_JOUR; i++) await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0 + i * M });
  await assert.rejects(dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0 + 10 * M }), /Trop de codes/);
  await assert.rejects(dem(db, { uid: 'U1', tel: '0698765432', maintenant: T0 + 10 * M }), /Trop de codes/, 'même en changeant de numéro');
});

test('demander sans tablette dans la famille : le SMS part quand même', async () => {
  const db = base();
  db.docs.delete('families/F1/members/T1');
  const envoyerSms = boite();
  await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0, envoyerSms });
  assert.strictEqual(envoyerSms.sms.length, 1);
});

test('verifier : des essais envoyés en rafale ne dépassent jamais 5', async () => {
  const db = base();
  await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  const rafale = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => ct.verifier({ db, uid: 'U1', fid: 'F1', code: String(200000 + i), maintenant: T0 })));
  assert.strictEqual(rafale.filter((r) => r.status === 'fulfilled').length, 5, '5 essais comptés, les 25 autres refusés');
  await assert.rejects(ct.verifier({ db, uid: 'U1', fid: 'F1', code: '123456', maintenant: T0 }), /trop/);
});

test('demander : des demandes en rafale = un seul SMS (une minute d\'écart)', async () => {
  const db = base();
  const envoyerSms = boite();
  const rafale = await Promise.allSettled(Array.from({ length: 12 }, () => dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0, envoyerSms })));
  assert.strictEqual(rafale.filter((r) => r.status === 'fulfilled').length, 1);
  assert.strictEqual(envoyerSms.sms.length, 1);
});

test('un numéro seulement « à vérifier » chez un autre ne bloque pas son vrai titulaire ; le premier bon code l\'emporte', async () => {
  const db = base();
  db.docs.set('families/F1/members/U3', { name: 'Léa', role: 'membre' });
  await dem(db, { uid: 'U1', tel: '0622222222', maintenant: T0, tirer: () => 111111 });
  await dem(db, { uid: 'U3', tel: '0622222222', maintenant: T0, tirer: () => 222222 });
  assert.deepStrictEqual(await ct.verifier({ db, uid: 'U3', fid: 'F1', code: '222222', maintenant: T0 }), { ok: true, telephone: '06 22 22 22 22' });
  await assert.rejects(ct.verifier({ db, uid: 'U1', fid: 'F1', code: '111111', maintenant: T0 }), /Léa/);
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephone, undefined);
});

test('envoyeurOvh : API SMS d\'OVH signée, expéditeur Papote, numéro international ; erreur si refusé', async () => {
  const appels = [];
  const f = async (url, o) => { appels.push({ url, o }); const ok = appels.length === 1; return { ok, status: ok ? 200 : 403, json: async () => ({ invalidReceivers: [] }) }; };
  const envoyer = ct.envoyeurOvh(JSON.stringify({ ak: 'AK', as: 'AS', ck: 'CK', compte: 'sms-ab1-1' }), f, () => 1700000000);
  await envoyer('0612345678', 'texte');
  assert.strictEqual(appels[0].url, 'https://eu.api.ovh.com/1.0/sms/sms-ab1-1/jobs');
  const h = appels[0].o.headers;
  assert.strictEqual(h['X-Ovh-Application'], 'AK');
  assert.strictEqual(h['X-Ovh-Timestamp'], '1700000000');
  const attendu = '$1$' + require('node:crypto').createHash('sha1').update(['AS', 'CK', 'POST', appels[0].url, appels[0].o.body, '1700000000'].join('+')).digest('hex');
  assert.strictEqual(h['X-Ovh-Signature'], attendu);
  const corps = JSON.parse(appels[0].o.body);
  assert.deepStrictEqual(corps.receivers, ['+33612345678']);
  assert.strictEqual(corps.sender, 'Papote');
  assert.strictEqual(corps.message, 'texte');
  await assert.rejects(envoyer('0612345678', 'texte'), /403/);
});

test('telephoneCodeLe : posé à la demande, retiré au bon code', async () => {
  const db = base();
  await dem(db, { uid: 'U1', tel: '0612345678', maintenant: T0, tirer: () => 123456 });
  assert.ok(db.docs.get('families/F1/members/U1').telephoneCodeLe);
  await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '123456', maintenant: T0 });
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephoneCodeLe, undefined);
});

test('étape après « Vos informations » : code confirmé avant d\'entrer, posé sur la fiche à l\'entrée sans nouveau SMS', async () => {
  const db = base();
  const envoyerSms = boite();
  // Ana n'est pas encore dans la famille (ou attend « Accepter ») : le SMS part quand même, sans nom de famille.
  db.docs.set('families/F1/members/U5', { name: 'Ana', role: 'membre', status: 'pending' });
  await dem(db, { uid: 'U5', fid: 'F1', tel: '0655555555', maintenant: T0, tirer: () => 123456, envoyerSms });
  assert.match(envoyerSms.sms[0].texte, /123 456/);
  assert.strictEqual(db.docs.get('families/F1/members/U5').telephoneAVerifier, undefined, 'fiche pas touchée');
  assert.deepStrictEqual(await ct.verifier({ db, uid: 'U5', fid: 'F1', code: '123456', maintenant: T0 }), { ok: true, telephone: '06 55 55 55 55' });
  assert.strictEqual(db.docs.get('families/F1/members/U5').telephone, undefined);
  assert.strictEqual(db.docs.get('telVerifies/U5').tel, '0655555555');
  // Acceptée : à l'entrée, le numéro confirmé va sur la fiche, aucun SMS.
  db.docs.set('families/F1/members/U5', { name: 'Ana', role: 'membre', status: 'active' });
  const r = await dem(db, { uid: 'U5', fid: 'F1', tel: '06 55 55 55 55', entree: true, maintenant: T0 + 5 * M, envoyerSms });
  assert.strictEqual(r.deja, true);
  assert.strictEqual(envoyerSms.sms.length, 1);
  assert.strictEqual(db.docs.get('families/F1/members/U5').telephone, '06 55 55 55 55');
  assert.ok(db.docs.get('families/F1/members/U5').telephoneVerifieLe);
  // Sans fid du tout (créateur avant la famille) : pareil.
  await dem(db, { uid: 'U6', fid: undefined, tel: '0666666666', maintenant: T0, envoyerSms });
  assert.strictEqual(envoyerSms.sms.length, 2);
});

test('« Je le ferai plus tard » : à l\'entrée, le code encore valable n\'est pas renvoyé ; « Renvoyer » en renvoie un', async () => {
  const db = base();
  const envoyerSms = boite();
  await dem(db, { uid: 'U1', fid: undefined, tel: '0612345678', maintenant: T0, tirer: () => 123456, envoyerSms });
  const r = await dem(db, { uid: 'U1', tel: '0612345678', entree: true, maintenant: T0 + 10_000, envoyerSms });
  assert.strictEqual(r.enAttente, true);
  assert.strictEqual(envoyerSms.sms.length, 1);
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephoneAVerifier, '06 12 34 56 78');
  assert.ok(db.docs.get('families/F1/members/U1').telephoneCodeLe);
  // Le même code marche une fois dans la famille, et pose le numéro.
  assert.strictEqual((await ct.verifier({ db, uid: 'U1', fid: 'F1', code: '123456', maintenant: T0 + 20_000 })).ok, true);
  assert.strictEqual(db.docs.get('families/F1/members/U1').telephone, '06 12 34 56 78');
});

// Relecture du 18/12 : plafonds de dépense, tous comptes confondus.
test('plafond : 5 SMS par jour vers un même numéro, quel que soit le compte qui demande', async () => {
  const db = base();
  const envoyerSms = boite();
  for (let i = 0; i < ct.SMS_PAR_NUMERO_JOUR; i++) await ct.demander({ db, uid: `X${i}`, tel: '0612345678', envoyerSms, maintenant: T0 });
  await assert.rejects(ct.demander({ db, uid: 'X9', tel: '0612345678', envoyerSms, maintenant: T0 }), /Trop de codes/);
  assert.strictEqual(envoyerSms.sms.length, ct.SMS_PAR_NUMERO_JOUR);
  // Un autre numéro part encore, et le lendemain le premier aussi.
  await ct.demander({ db, uid: 'X9', tel: '0698765432', envoyerSms, maintenant: T0 });
  await ct.demander({ db, uid: 'X9', tel: '0612345678', envoyerSms, maintenant: T0 + 24 * 3600 * 1000 });
  assert.strictEqual(envoyerSms.sms.length, ct.SMS_PAR_NUMERO_JOUR + 2);
});

test('plafond : 100 SMS par jour pour tout Papote, puis rien ne part et Papote est prévenu', async () => {
  const db = base();
  const envoyerSms = boite();
  const alertes = [];
  const num = (i) => `06${String(10000000 + i)}`;
  for (let i = 0; i < ct.SMS_PAR_JOUR; i++) await ct.demander({ db, uid: `X${i}`, tel: num(i), envoyerSms, maintenant: T0 });
  await assert.rejects(ct.demander({ db, uid: 'Y', tel: num(999), envoyerSms, alerter: (t) => alertes.push(t), maintenant: T0 }), /Trop de codes/);
  assert.strictEqual(envoyerSms.sms.length, ct.SMS_PAR_JOUR);
  assert.strictEqual(alertes.length, 1);
  assert.ok(!db.docs.has('codesTel/Y'), 'aucun code gardé pour un SMS qui ne part pas');
});

test('le nom de la famille n\'est dans le SMS que pour quelqu\'un qui y a sa fiche', async () => {
  const db = base();
  const envoyerSms = boite();
  await ct.demander({ db, uid: 'INCONNU', fid: 'F1', tel: '0612345678', envoyerSms, maintenant: T0, tirer: () => 4829 });
  assert.strictEqual(envoyerSms.sms[0].texte, 'Papote : votre code est 004 829. Il confirme votre numéro.');
  db.docs.set('families/F1/members/ATT', { name: 'Léa', role: 'membre', status: 'pending' });
  await ct.demander({ db, uid: 'ATT', fid: 'F1', tel: '0698765432', envoyerSms, maintenant: T0, tirer: () => 4829 });
  assert.match(envoyerSms.sms[1].texte, /pour la tablette de Mamie Emma\.$/);
});

test('OVH : message en 7 bits (1 crédit), crédits pris rendus', async () => {
  let corps;
  const envoyer = ct.envoyeurOvh({ ak: 'a', as: 'b', ck: 'c', compte: 'sms-x-1' }, async (url, o) => { corps = JSON.parse(o.body); return { ok: true, json: async () => ({ totalCreditsRemoved: 1, invalidReceivers: [] }) }; }, () => 1);
  assert.deepStrictEqual(await envoyer('0612345678', 'Papote : votre code est 004 829.'), { credits: 1 });
  assert.strictEqual(corps.coding, '7bit');
  assert.deepStrictEqual(corps.receivers, ['+33612345678']);
});
