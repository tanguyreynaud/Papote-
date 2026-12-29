// PC d'installation (postes.js) : ce qu'un PC relié peut faire, et surtout ce qu'il ne peut pas.
const test = require('node:test');
const assert = require('node:assert');
const { FieldValue } = require('firebase-admin/firestore');
const droits = require('./droits-admin');
const { HttpsError } = require('firebase-functions/v2/https');
const { empreinte } = require('./appcheck');
const { brancher } = require('./postes');

// Base en mémoire : seulement ce que postes.js et stock-installation.js utilisent.
function fausseBase(b) {
  let n = 0;
  const poser = (d, maj) => {
    for (const [k, v] of Object.entries(maj)) {
      const op = v && v.constructor && v.constructor.name;
      if (v instanceof FieldValue && v.isEqual(FieldValue.delete())) delete d[k];
      else if (op === 'ArrayUnionTransform') d[k] = [...(d[k] || []), ...v.elements];
      else if (v instanceof FieldValue) d[k] = Date.now();
      else d[k] = v;
    }
    return d;
  };
  const doc = (c) => ({
    id: c.split('/')[1], get exists() { return !!b[c]; }, data: () => b[c], get: (k) => (k ? (b[c] || {})[k] : Promise.resolve(fiche(c))),
    set: async (m, o) => { b[c] = poser(o && o.merge ? { ...b[c] } : {}, m); }, update: async (m) => { b[c] = poser({ ...b[c] }, m); }, delete: async () => { delete b[c]; },
  });
  const fiche = (c) => { const d = doc(c); return { id: d.id, ref: d, exists: d.exists, data: d.data, get: (k) => (b[c] || {})[k] }; };
  const requete = (c, f) => ({
    where: (k, o, v) => requete(c, [...f, [k, o, v]]), limit: () => requete(c, f),
    get: async () => { const docs = Object.keys(b).filter((x) => x.startsWith(`${c}/`)).map(fiche).filter((d) => f.every(([k, o, v]) => (o === 'in' ? v.includes(d.get(k)) : d.get(k) === v))); return { docs, empty: !docs.length }; },
  });
  return {
    doc, collection: (c) => ({ ...requete(c, []), doc: (id) => doc(`${c}/${id}`), add: async (m) => { b[`${c}/n${n += 1}`] = poser({}, m); } }),
    runTransaction: async (f) => f({ get: (r) => r.get(), set: (r, m, o) => r.set(m, o) }),
  };
}

const CLE = 'k'.repeat(43);
const LEA = { uid: 'lea', token: { admin: true, espaces: ['stock'], email: 'lea@exemple.fr' } };
const MARC = { uid: 'marc', token: { admin: true, espaces: ['compta'], email: 'marc@exemple.fr' } };
const PATRON = { uid: 'patron', token: { admin: true, email: 'patron@exemple.fr' } };

function monter(stock = {}) {
  const b = { ...stock };
  const prevenus = [];
  const comptes = { lea: { customClaims: LEA.token }, marc: { customClaims: MARC.token }, patron: { customClaims: PATRON.token } };
  const p = brancher({
    db: () => base, logger: { info() {} }, verifierAdmin: (r, f) => droits.exigerDroit(r, f, HttpsError),
    prevenir: async (m) => { prevenus.push(m); },
    auth: () => ({ getUser: async (uid) => { if (!comptes[uid]) throw Object.assign(new Error('?'), { code: 'auth/user-not-found' }); return comptes[uid]; } }),
  });
  const base = fausseBase(b);
  return {
    b, comptes, prevenus, admin: (data, auth) => p.gestionPoste({ auth, data }), pc: (action, plus = {}) => p.posteTablette({ data: { cle: CLE, passe: b.passeTest, action, serie: 'SER1', modele: 'Tab 60 Pro', ...plus } }),
    demander: () => p.gestionPoste({ auth: LEA, data: { action: 'relier', empreinte: empreinte(CLE), nom: 'PC de Léa' } }),
    async relier() { await this.demander(); await this.admin({ action: 'autoriser', id: empreinte(CLE) }, PATRON); await this.ouvrir(LEA); },
    async ouvrir(auth) { b.passeTest = (await p.gestionPoste({ auth, data: { action: 'ouvrir', empreinte: empreinte(CLE) } })).passe; },
  };
}
const code = (c) => (e) => e.code === c;

test('pas relié : rien ne passe ; relié : la clé du PC n\'est jamais gardée', async () => {
  const m = monter();
  for (const a of ['verifier', 'noter', 'cle']) await assert.rejects(m.pc(a), code('permission-denied'));
  await assert.rejects(m.pc('verifier', { cle: 'courte' }), code('invalid-argument'));
  await m.relier();
  assert.deepStrictEqual(await m.pc('verifier'), { lignes: [], code: 0, attente: false, personne: 'ok' });
  const { passeTest, ...base } = m.b;
  assert.ok(!JSON.stringify(base).includes(CLE) && !JSON.stringify(base).includes(passeTest));
});

test('relier : « Stocks et envois » seulement ; lister et retirer : responsables seulement', async () => {
  const m = monter();
  const relier = { action: 'relier', empreinte: 'a'.repeat(64), nom: 'PC' };
  await assert.rejects(m.admin(relier, undefined), code('permission-denied'));
  await assert.rejects(m.admin(relier, MARC), code('permission-denied'));
  await assert.rejects(m.admin({ ...relier, empreinte: '../x' }, LEA), code('invalid-argument'));
  await m.relier();
  for (const action of ['lister', 'autoriser', 'retirer']) await assert.rejects(m.admin({ action, id: empreinte(CLE) }, LEA), code('permission-denied'));
  assert.strictEqual((await m.admin({ action: 'lister' }, PATRON)).postes[0].nom, 'PC de Léa');
  await m.admin({ action: 'retirer', id: empreinte(CLE) }, PATRON);
  await assert.rejects(m.pc('verifier'), code('permission-denied'));
});

test('nouveau PC : bloqué tant qu\'un responsable ne l\'a pas autorisé (Tanguy, 28/12)', async () => {
  const m = monter({ 'stock/a': { etat: 'en-stock', modele: 'Tab 60 Pro' } });
  assert.deepStrictEqual(await m.demander(), { ok: true, attente: true });
  const avant = structuredClone(m.b['stock/a']);
  assert.strictEqual((await m.pc('verifier')).attente, true);
  for (const a of ['noter', 'etat', 'effacer', 'echec', 'cle', 'retirer-cle']) await assert.rejects(m.pc(a), code('permission-denied'));
  assert.deepStrictEqual(m.b['stock/a'], avant);
  assert.deepStrictEqual(m.prevenus, [{ titre: 'Nouveau PC à autoriser', texte: 'lea@exemple.fr veut relier « PC de Léa » à Papote.' }]);
  // Redemander ne prévient pas deux fois ; une personne du stock ne s'autorise pas elle-même.
  await m.demander();
  assert.strictEqual(m.prevenus.length, 1);
  await assert.rejects(m.admin({ action: 'autoriser', id: empreinte(CLE) }, LEA), code('permission-denied'));
  await assert.rejects(m.ouvrir(LEA), code('failed-precondition'));
  await m.admin({ action: 'autoriser', id: empreinte(CLE) }, PATRON);
  await m.ouvrir(LEA);
  assert.strictEqual((await m.pc('noter', { neuve: true })).code, 0);
  assert.deepStrictEqual(await m.demander(), { ok: true, attente: false }, 'autorisation gardée');
  // Pas autorisé : la demande disparaît, le PC reste dehors.
  const n = monter();
  await n.demander();
  await n.admin({ action: 'retirer', id: empreinte(CLE) }, PATRON);
  await assert.rejects(n.pc('verifier'), code('permission-denied'));
  await assert.rejects(n.admin({ action: 'autoriser', id: empreinte(CLE) }, PATRON), code('not-found'));
});

test('un responsable qui relie un PC l\'autorise du même geste ; une fiche abîmée n\'ouvre rien', async () => {
  const m = monter();
  assert.deepStrictEqual(await m.admin({ action: 'relier', empreinte: empreinte(CLE), nom: 'PC' }, PATRON), { ok: true, attente: false });
  await m.ouvrir(PATRON);
  assert.strictEqual((await m.pc('noter', { neuve: true })).code, 0);
  assert.strictEqual(m.prevenus.length, 0);
  delete m.b[`postes/${empreinte(CLE)}`].attente;
  await assert.rejects(m.pc('cle'), code('permission-denied'));
});

test('PC partagé : les droits sont ceux de la personne connectée, pas de celle qui l\'a relié (Tanguy, 28/12)', async () => {
  const m = monter();
  await m.relier();
  // La clé du PC seule n'ouvre rien ; un laissez-passer inventé non plus.
  for (const passe of [undefined, 'x'.repeat(43)]) await assert.rejects(m.pc('noter', { passe }), code('permission-denied'));
  // Une personne sans « Stocks et envois » n'entre pas, et l'ancien laissez-passer reste celui de Léa.
  await assert.rejects(m.ouvrir(MARC), code('permission-denied'));
  // Le patron se connecte sur le même PC : le laissez-passer de Léa ne sert plus.
  const deLea = m.b.passeTest;
  await m.ouvrir(PATRON);
  assert.strictEqual((await m.pc('verifier', { passe: deLea })).personne, 'absente');
  // Léa, qui avait relié le PC, quitte Papote : le PC marche encore avec le compte du patron.
  delete m.comptes.lea;
  assert.strictEqual((await m.pc('noter', { neuve: true })).code, 0);
  // 12 h après, il faut rouvrir depuis Papote Admin.
  m.b[`postes/${empreinte(CLE)}`].passeFin = Date.now() - 1;
  await assert.rejects(m.pc('noter'), code('permission-denied'));
});

test('la personne connectée perd son accès, ou son compte disparaît : le PC est coupé tout de suite', async () => {
  for (const changer of [(c) => { c.lea = { customClaims: {} }; }, (c) => { delete c.lea; }, (c) => { c.lea.disabled = true; }, (c) => { c.lea = { customClaims: MARC.token }; }]) {
    const m = monter();
    await m.relier();
    changer(m.comptes);
    await assert.rejects(m.pc('noter'), code('permission-denied'));
  }
});

test('tablette neuve : notée « Préparée » avec son numéro ; plusieurs achats : la question ; boîte numérotée : le numéro', async () => {
  let m = monter();
  await m.relier();
  assert.match((await m.pc('noter', { neuve: true })).lignes.join('\n'), />>> Écrivez T-001 sur le carton/);
  assert.strictEqual(Object.entries(m.b).find(([c, v]) => c.startsWith('stock/') && v.ref === 'T-001')[1].enVente, false);
  const libre = { etat: 'en-stock', modele: 'Tab 60 Pro' };
  m = monter({ 'stock/a': { ...libre, fournisseur: 'Cdiscount' }, 'stock/b': { ...libre, fournisseur: 'Amazon' } });
  await m.relier();
  let r = await m.pc('noter');
  assert.strictEqual(r.code, 3);
  assert.deepStrictEqual(r.lignes.map((l) => l.split('\t')[1]), ['a', 'b']);
  r = await m.pc('noter', { achat: 'b' });
  assert.strictEqual(r.code, 0);
  assert.strictEqual(m.b['stock/b'].etat, 'preparee');
  assert.strictEqual(m.b['stock/a'].etat, 'en-stock');
  m = monter({ 'stock/a': { ...libre, ref: 'T-005' }, 'stock/b': { ...libre, ref: 'T-006' } });
  await m.relier();
  assert.strictEqual((await m.pc('noter')).code, 4);
  await m.pc('noter', { numero: 'T-006' });
  assert.strictEqual(m.b['stock/b'].serieAndroid, 'SER1');
  await assert.rejects(monter().pc('noter', { numero: 'T-099' }));
});

test('tablette chez un client : ni préparée, ni effacée, ni nouvelle clé, ni clé retirée', async () => {
  for (const etat of ['envoyee', 'chez-client', 'en-retour']) {
    const m = monter({ 'stock/a': { ref: 'T-003', serieAndroid: 'SER1', etat, commande: 'c1', fid: 'f1' }, 'clesTablettes/x': { serie: 'SER1' } });
    await m.relier();
    const avant = structuredClone(m.b['stock/a']);
    assert.strictEqual((await m.pc('noter', { neuve: true })).code, 5);
    assert.match((await m.pc('effacer')).lignes[0], /^BLOQUE\t/);
    assert.match((await m.pc('etat')).lignes[0], /^BLOQUE\t/);
    for (const a of ['cle', 'retirer-cle']) await assert.rejects(m.pc(a), code('failed-precondition'));
    assert.deepStrictEqual(m.b['stock/a'], avant);
    assert.ok(m.b['clesTablettes/x']);
  }
});

test('clé d\'une tablette : donnée au PC, seule l\'empreinte est gardée ; retirée à l\'effacement', async () => {
  const m = monter();
  await m.relier();
  const { cleTablette } = await m.pc('cle');
  assert.strictEqual(m.b[`clesTablettes/${empreinte(cleTablette)}`].serie, 'SER1');
  assert.ok(!JSON.stringify(m.b).includes(cleTablette));
  await m.pc('retirer-cle');
  assert.ok(!m.b[`clesTablettes/${empreinte(cleTablette)}`]);
});

test('revenue puis remise à zéro : « Préparée » sans l\'ancienne famille ; contrôle raté : « À réparer »', async () => {
  const m = monter({ 'stock/a': { ref: 'T-004', serieAndroid: 'SER1', etat: 'revenue', commande: 'c1', fid: 'f1', historique: [{ le: 1, etat: 'revenue' }] } });
  await m.relier();
  assert.match((await m.pc('effacer')).lignes[0], /^FICHE\tT-004\tRevenue$/);
  assert.strictEqual((await m.pc('noter')).code, 5);
  assert.strictEqual((await m.pc('noter', { neuve: true })).code, 0);
  assert.strictEqual(m.b['stock/a'].etat, 'preparee');
  assert.strictEqual(m.b['stock/a'].fid, null);
  await m.pc('echec');
  assert.strictEqual(m.b['stock/a'].etat, 'a-reparer');
});

test('suivi : étape gardée, arrêt avec sa raison, muette = arrêtée, finie = effacée ; refusé sans accord', async () => {
  const m = monter();
  const { lister, MUETTE_MS } = require('./suivi-installation');
  await m.demander();
  await assert.rejects(m.pc('suivi', { etat: 'en-cours', etape: 3 }), code('permission-denied'));
  await m.relier();
  await assert.rejects(m.pc('suivi', { etat: 'autre' }), code('invalid-argument'));
  await m.pc('suivi', { etat: 'en-cours', etape: 4, essai: true, code: 'ABCD2345', pc: 'faux' });
  const f = m.b['suiviInstallations/SER1'];
  assert.deepStrictEqual([f.etat, f.etape, f.essai, f.pc, f.modele], ['en-cours', 4, true, 'PC de Léa', 'Tab 60 Pro']);
  assert.ok(!JSON.stringify(f).includes('ABCD2345'));
  const base = { collection: () => ({ get: async () => ({ docs: [{ data: () => f }] }) }) };
  assert.strictEqual((await lister(base))[0].etat, 'en-cours');
  assert.strictEqual((await lister(base, f.vuLe + MUETTE_MS + 1))[0].etat, 'arretee');
  await m.pc('suivi', { etat: 'arretee', etape: 4, raisons: ['La fenêtre a été fermée.', 'x'.repeat(900)] });
  const g = m.b['suiviInstallations/SER1'];
  assert.deepStrictEqual([g.etat, g.raisons[0], g.raisons[1].length, g.debutLe], ['arretee', 'La fenêtre a été fermée.', 200, f.debutLe]);
  await assert.rejects(m.admin({ action: 'oublier-installation', serie: 'SER1' }, MARC), code('permission-denied'));
  assert.strictEqual((await m.admin({ action: 'installations' }, LEA)).installations.length, 1);
  await m.pc('suivi', { etat: 'finie' });
  assert.ok(!m.b['suiviInstallations/SER1']);
  await m.pc('suivi', { etat: 'en-cours', etape: 3 });
  await m.admin({ action: 'oublier-installation', serie: 'SER1' }, LEA);
  assert.ok(!m.b['suiviInstallations/SER1']);
});

test('tablette d\'essai : notée comme telle, plus proposée ; réinstallée normalement, elle le redevient', async () => {
  const m = monter({ 'stock/a': { etat: 'en-stock', modele: 'Tab 60 Pro', ref: 'T-004', serieAndroid: 'SER1' } });
  await m.relier();
  await m.pc('noter', { essai: true });
  assert.deepStrictEqual([m.b['stock/a'].etat, m.b['stock/a'].essai], ['preparee', true]);
  await m.pc('noter');
  assert.deepStrictEqual([m.b['stock/a'].etat, m.b['stock/a'].essai], ['preparee', undefined]);
  await m.pc('noter', { essai: true });
  assert.strictEqual(m.b['stock/a'].essai, true);
});
