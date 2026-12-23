// Statut « chez Papote » (chez-papote.js) : entrée pendant la préparation, sortie au premier allumage chez le client.
const test = require('node:test');
const assert = require('node:assert');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const cp = require('./chez-papote');
const fp = require('./famille-preparee');
const statuts = require('./statuts');
const { receptionDe } = require('./abonnement');

const H = 3600e3;
const J = 24 * H;
const T0 = Date.UTC(2027, 2, 1, 10);
const logger = { info() {}, warn() {}, error(...m) { throw new Error(m.join(' ')); } };

// Base en mémoire : requêtes, champs pointés, suppression de champ, transaction, lot.
function fausseBase(docs) {
  const base = new Map(Object.entries(docs));
  const lire = (d, champ) => champ.split('.').reduce((v, k) => (v == null ? undefined : v[k]), d);
  const instantane = (c) => ({ id: c.split('/').pop(), ref: ref(c), exists: base.has(c), data: () => (base.has(c) ? { ...base.get(c) } : undefined), get: (k) => lire(base.get(c), k) });
  const maj = (c, champs) => {
    if (!base.has(c)) throw new Error(`absent : ${c}`);
    const d = structuredClone(base.get(c));
    for (const [k, v] of Object.entries(champs)) {
      const cles = k.split('.'); const fin = cles.pop();
      const o = cles.reduce((x, p) => (x[p] = x[p] || {}), d);
      if (v && v.isEqual && v.isEqual(FieldValue.delete())) delete o[fin];
      else if (v && v.isEqual && v.isEqual(FieldValue.serverTimestamp())) o[fin] = Date.now();
      else if (v && v.isEqual && v.isEqual(FieldValue.increment(1))) o[fin] = (o[fin] || 0) + 1;
      else if (v instanceof Timestamp) o[fin] = v.toMillis();
      else if (v && v.constructor && /Union/.test(v.constructor.name)) o[fin] = [...(o[fin] || []), ...v.elements];
      else o[fin] = v;
    }
    base.set(c, d);
  };
  const ref = (c) => ({ path: c, id: c.split('/').pop(), get: async () => instantane(c), update: async (x) => maj(c, x), delete: async () => { base.delete(c); } });
  const requete = (nom, f = []) => ({
    where: (k, op, v) => requete(nom, [...f, [k, op, v]]), limit: () => requete(nom, f), orderBy: () => requete(nom, f),
    get: async () => {
      const l = [...base.keys()].filter((c) => c.startsWith(`${nom}/`) && !c.slice(nom.length + 1).includes('/'))
        .filter((c) => f.every(([k, op, v]) => (op === '!=' ? lire(base.get(c), k) != null : lire(base.get(c), k) === v))).map(instantane);
      return { docs: l, empty: !l.length };
    },
  });
  return {
    base, doc: ref, collection: (n) => requete(n), batch: () => { const f = []; return { update: (r, x) => f.push([r.path, x]), commit: async () => f.forEach(([c, x]) => maj(c, x)) }; },
    runTransaction: async (fn) => fn({ get: async (r) => r.get(), update: (r, x) => maj(r.path, x) }),
  };
}

const preparation = (plus = {}) => ({
  'stock/k4': { ref: 'T-004', etat: 'preparee', commande: 'sub_1', tabletUid: 'tab', serieAndroid: 'S4' },
  'commandes/sub_1': { fid: 'F1', expedition: 'a-preparer', famillePreparee: true, nom: 'Julie' },
  'families/F1': { name: 'Mamie Jeanne', installation: { preparee: true } },
  'pairings/CODE': { status: 'waiting', tabletUid: 'tab', callsUid: 'app', createdAt: Date.now() - 60e3 },
  'families/F1/members/tab': { role: 'tablette', pairing: 'CODE' },
  'families/F1/members/app': { role: 'tablette', pairing: 'CODE' },
  ...plus,
});
const deps = (db, retires = []) => ({ db, logger, retirer: async (t) => { retires.push(t); for (const u of [t.tabletUid, t.callsUid]) db.base.delete(`families/${t.fid}/members/${u}`); } });

test('relier : la tablette entre avec le statut, la commande n\'est ni « reçue » ni « arrivée »', async () => {
  const db = fausseBase(preparation());
  const r = await fp.relier(db, { stock: 'k4', commande: 'sub_1', attendre: 0 }, logger);
  assert.deepStrictEqual([r.ok, r.prete, r.famille], [true, true, 'Mamie Jeanne']);
  const fam = db.base.get('families/F1');
  assert.strictEqual(fam.chezPapote.CODE.motif, 'preparation');
  assert.deepStrictEqual(fam.chezPapote.CODE.uids, ['tab', 'app']);
  const c = db.base.get('commandes/sub_1');
  assert.ok(c.tabletteEntreeLe && !c.tabletteRelieeLe && !c.preparation);
  assert.deepStrictEqual([db.base.get('pairings/CODE').status, db.base.get('pairings/CODE').chezPapote], ['confirmed', true]);
  // Touché deux fois : même réponse, une seule entrée.
  assert.strictEqual((await fp.relier(db, { stock: 'k4', commande: 'sub_1', attendre: 0 }, logger)).ok, true);
  assert.strictEqual(Object.keys(db.base.get('families/F1').chezPapote).length, 1);
});

test('relier : pas encore entrée pour de vrai, on ne dit pas « vous pouvez éteindre »', async () => {
  const db = fausseBase(preparation());
  db.base.delete('families/F1/members/tab'); db.base.delete('families/F1/members/app');
  const r = await fp.relier(db, { stock: 'k4', commande: 'sub_1', attendre: 0 }, logger);
  assert.deepStrictEqual([r.ok, r.prete], [true, false]);
});

test('relier : tablette éteinte ou commande partie, rien n\'est écrit', async () => {
  const sans = fausseBase(preparation({ 'pairings/CODE': { status: 'waiting', tabletUid: 'tab', createdAt: Date.now() - 2 * H } }));
  assert.strictEqual((await fp.relier(sans, { stock: 'k4', commande: 'sub_1', attendre: 0 }, logger)).etat, 'silence');
  const partie = fausseBase(preparation({ 'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', famillePreparee: true } }));
  assert.strictEqual((await fp.relier(partie, { stock: 'k4', commande: 'sub_1', attendre: 0 }, logger)).ok, false);
  assert.strictEqual(partie.base.get('families/F1').chezPapote, undefined);
});

test('par tablette : seule celle qui est chez Papote est écartée ; sans le champ, rien ne change', () => {
  const doc = (id, d) => ({ id, data: () => d });
  const docs = [doc('vieille', { pairing: 'AAA' }), doc('neuve', { pairing: 'BBB' }), doc('app', {})];
  assert.strictEqual(cp.chezLaFamille({}, docs).length, 3, 'T-003 : aucun changement');
  const fam = { chezPapote: { BBB: { uids: ['neuve', 'app'] } } };
  assert.deepStrictEqual(cp.chezLaFamille(fam, docs).map((d) => d.id), ['vieille']);
});

test('arrivée : seulement un démarrage après « Colis déposé »', () => {
  const entree = { motif: 'preparation' };
  const envoyee = { expedition: 'envoyee', envoyeeLe: T0 };
  const m = (demarre, plus = {}) => ({ colis: { demarreLe: demarre }, lastOnline: demarre, ...plus });
  assert.strictEqual(cp.arrivee({ entree, commande: { expedition: 'a-preparer' }, membre: m(T0 + J) }), null, 'colis pas noté déposé');
  assert.strictEqual(cp.arrivee({ entree, commande: envoyee, membre: m(T0 - H) }), null, 'démarrée avant : c\'était chez Papote');
  assert.strictEqual(cp.arrivee({ entree, commande: envoyee, membre: m(T0 + 3 * J) }), T0 + 3 * J);
  // « Colis déposé » touché alors qu'elle est déjà allumée chez le client.
  const lit = m(T0 - J, { lastOnline: T0 + 7 * H, battery: { charging: true } });
  assert.strictEqual(cp.arrivee({ entree, commande: envoyee, membre: lit }), T0 + 7 * H);
  assert.strictEqual(cp.arrivee({ entree, commande: envoyee, membre: { ...lit, battery: { charging: false } } }), null);
  // Main propre : allumée devant le client.
  assert.strictEqual(cp.arrivee({ entree, commande: { ...envoyee, remise: 'main-propre' }, membre: m(T0 - H, { lastOnline: T0 - 10 * 60e3 }) }), T0);
});

test('arrivée d\'une tablette réparée : après son propre départ, pas celui de la commande', () => {
  const commande = { expedition: 'envoyee', envoyeeLe: T0 - 90 * J };
  const membre = { colis: { demarreLe: T0, eteinteLe: T0 - H }, lastOnline: T0 };
  assert.strictEqual(cp.arrivee({ entree: { motif: 'reparation' }, commande, membre }), null, 'allumée sur l\'établi');
  assert.strictEqual(cp.arrivee({ entree: { motif: 'reparation', renvoyeeLe: T0 - 2 * H }, commande, membre }), T0);
  assert.strictEqual(cp.arrivee({ entree: { motif: 'reparation' }, commande, membre: { colis: { eteinteLe: T0 - 2 * J, demarreLe: T0 } } }), T0, '« Colis déposé » oublié');
});

test('premier allumage : tout démarre, une seule fois ; envois d\'avant comptés vus sans le dire', async () => {
  const le = Date.now() - 60e3;
  const db = fausseBase(preparation({
    'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', envoyeeLe: le - 2 * J, tabletteEntreeLe: 1, famillePreparee: true },
    'stock/k4': { etat: 'envoyee', commande: 'sub_1', fid: 'F1' },
    'families/F1': { name: 'Mamie Jeanne', chezPapote: { CODE: { motif: 'preparation', stock: 'k4', commande: 'sub_1', uids: ['tab', 'app'] } } },
    'families/F1/members/tab': { role: 'tablette', pairing: 'CODE', lastOnline: le, colis: { demarreLe: le }, simHorsService: { sansAlerte: 'chez-papote' } },
    'families/F1/posts/p1': { type: 'photo', authorUid: 'julie' }, 'families/F1/posts/p2': { type: 'photo', seenAt: 5 },
  }));
  assert.deepStrictEqual(await cp.regarder(deps(db), 'F1'), [['CODE', 'arrivee']]);
  const c = db.base.get('commandes/sub_1');
  assert.deepStrictEqual([c.allumeeLe, c.tabletteRelieeLe, c.preparation.recuLe], [le, le, le]);
  assert.strictEqual(db.base.get('families/F1').chezPapote, undefined);
  assert.strictEqual(db.base.get('stock/k4').etat, 'chez-client');
  assert.strictEqual(db.base.get('families/F1/members/tab').simHorsService, undefined);
  const p1 = db.base.get('families/F1/posts/p1');
  assert.ok(p1.seenAt && p1.vuAvantArrivee);
  assert.strictEqual(db.base.get('families/F1/posts/p2').vuAvantArrivee, undefined);
  assert.deepStrictEqual(await cp.regarder(deps(db), 'F1'), []);
  const vu = await require('./vu-mamie').envoiVu({ db, fid: 'F1', pid: 'p1', avant: {}, apres: p1, pousser: () => { throw new Error('notification'); } });
  assert.strictEqual(vu, 'rien', 'pas de « Mamie a vu »');
});

test('réparation : le retour ne relance pas les 30 jours', async () => {
  const le = Date.now() - 60e3;
  const db = fausseBase(preparation({
    'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', envoyeeLe: 1, tabletteEntreeLe: 1, allumeeLe: 5, tabletteRelieeLe: 5, remplacement: { statut: 'reparation', nouvelle: 'k4' } },
    'stock/k4': { etat: 'envoyee', commande: 'sub_1', fid: 'F1' },
    'families/F1': { chezPapote: { CODE: { motif: 'reparation', renvoyeeLe: le - J, stock: 'k4', commande: 'sub_1', uids: ['tab', 'app'] } } },
    'families/F1/members/tab': { role: 'tablette', pairing: 'CODE', colis: { demarreLe: le }, lastOnline: le },
  }));
  assert.strictEqual((await cp.regarder(deps(db), 'F1')).length, 1);
  const c = db.base.get('commandes/sub_1');
  assert.deepStrictEqual([c.allumeeLe, c.tabletteRelieeLe, c.remplacement.statut], [5, 5, 'fait']);
});

test('colis perdu, autre tablette ou commande annulée : elle quitte la famille, la commande redevient vierge', async () => {
  for (const [stock, commande] of [
    [{ etat: 'perdue', commande: null, fid: 'F1' }, { expedition: 'a-preparer' }],
    [{ etat: 'en-stock', commande: null, fid: 'F1' }, { expedition: 'a-preparer' }],
    [{ etat: 'preparee', commande: 'sub_1', fid: 'F1' }, { expedition: 'annulee' }],
  ]) {
    const db = fausseBase(preparation({
      'stock/k4': stock, 'commandes/sub_1': { fid: 'F1', tabletteEntreeLe: 1, ...commande },
      'families/F1': { chezPapote: { CODE: { motif: 'preparation', stock: 'k4', commande: 'sub_1', uids: ['tab', 'app'] } } },
    }));
    const retires = [];
    assert.deepStrictEqual(await cp.regarder(deps(db, retires), 'F1'), [['CODE', 'ecartee']]);
    assert.deepStrictEqual([retires[0].tabletUid, retires[0].callsUid], ['tab', 'app']);
    assert.strictEqual(db.base.get('families/F1').chezPapote, undefined);
    assert.strictEqual(db.base.get('stock/k4').fid, null);
    assert.strictEqual(db.base.get('commandes/sub_1').tabletteEntreeLe, undefined);
  }
});

test('rallumée après l\'extinction, colis pas noté déposé : une ligne « À faire », levée ensuite', async () => {
  const t = Date.now();
  const db = fausseBase(preparation({
    'commandes/sub_1': { fid: 'F1', expedition: 'a-preparer', tabletteEntreeLe: 1 },
    'families/F1': { chezPapote: { CODE: { motif: 'preparation', stock: 'k4', commande: 'sub_1', uids: ['tab'] } } },
    'families/F1/members/tab': { role: 'tablette', pairing: 'CODE', lastOnline: t, colis: { eteinteLe: t - 5 * H, demarreLe: t - 2 * H } },
  }));
  await cp.regarder(deps(db), 'F1');
  assert.strictEqual(db.base.get('commandes/sub_1').alerteDepot, true);
  await db.doc('families/F1/members/tab').update({ colis: { eteinteLe: t, demarreLe: t - 2 * H } });
  await cp.regarder(deps(db), 'F1');
  assert.strictEqual(db.base.get('commandes/sub_1').alerteDepot, undefined);
});

test('remplaçante allumée chez Papote : elle entre avec le statut, l\'ancienne reste chez la famille', async () => {
  const db = fausseBase(preparation({
    'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', famillePreparee: true, tabletteRelieeLe: 5, remplacement: { statut: 'fait', kit: 'k3', nouvelle: 'k4' } },
    'stock/k4': { etat: 'envoyee', commande: 'sub_1', tabletUid: 'tab' },
    'families/F1/members/vieille': { role: 'tablette', pairing: 'VIEUX' },
  }));
  const b = fp.brancher({ db, logger, villeAvecCoordonnees: async () => null });
  await b.jumeler(db.doc('pairings/CODE'), db.base.get('pairings/CODE'));
  const fam = db.base.get('families/F1');
  assert.strictEqual(fam.chezPapote.CODE.motif, 'remplacement');
  assert.strictEqual(db.base.get('commandes/sub_1').tabletteRelieeLe, 5);
  assert.strictEqual(cp.estChezPapote(fam, 'vieille', { pairing: 'VIEUX' }), false);
});

test('30 jours : premier allumage, au plus tard 7 jours après le retrait (Tanguy, 23/12)', () => {
  const c = (o) => receptionDe({ tabletteEntreeLe: 1, preparation: { recuLe: T0 }, ...o });
  assert.strictEqual(c({ allumeeLe: T0 + 2 * J }), T0 + 2 * J);
  assert.strictEqual(c({}), T0 + 7 * J, 'jamais allumée');
  assert.strictEqual(c({ allumeeLe: T0 + 20 * J }), T0 + 7 * J);
  assert.strictEqual(receptionDe({ preparation: { recuLe: T0 } }), T0, 'commandes d\'avant : comme avant');
});

test('« Reprendre le colis » : permis si elle a été allumée chez Papote, refusé si le transporteur l\'a livrée', () => {
  const c = { expedition: 'envoyee', tabletteEntreeLe: 1, tabletteRelieeLe: 2 };
  assert.strictEqual(statuts.refusReprise({ ...c, preparation: { recuLe: 3, recuPar: 'tablette allumée' } }, { dansLaFamille: true }), '');
  assert.notStrictEqual(statuts.refusReprise({ ...c, preparation: { recuLe: 3, recuPar: 'suivi Mondial Relay' } }, { dansLaFamille: true }), '');
  assert.notStrictEqual(statuts.refusReprise({ ...c, tabletteEntreeLe: null, preparation: { recuLe: 3, recuPar: 'tablette allumée' } }, { dansLaFamille: true }), '', 'ancienne commande');
});

test('un démarrage se voit une fois, pas à chaque signe de vie', () => {
  const m = (d) => ({ role: 'tablette', colis: { demarreLe: d } });
  assert.strictEqual(cp.vientDeDemarrer({ role: 'tablette' }, m(T0)), true);
  assert.strictEqual(cp.vientDeDemarrer(m(T0), m(T0 + 30e3)), false);
  assert.strictEqual(cp.vientDeDemarrer(m(T0), { role: 'tablette' }), false);
});
