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
    runTransaction: async (fn) => fn({ get: async (r) => r.get(), update: (r, x) => maj(r.path, x), delete: (r) => { base.delete(r.path); } }),
  };
}

const preparation = (plus = {}) => ({
  'stock/k4': { ref: 'T-004', etat: 'preparee', commande: 'sub_1', tabletUid: 'tab', serieAndroid: 'S4' },
  'commandes/sub_1': { fid: 'F1', expedition: 'a-preparer', famillePreparee: true, nom: 'Julie' },
  'families/F1': { name: 'Mamie Jeanne', installation: { preparee: true } },
  'pairings/CODE': { status: 'waiting', tabletUid: 'tab', callsUid: 'app', version: 255, createdAt: Date.now() - 60e3 },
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

// T0 est dans le futur : l'heure du serveur est donnée.
const arrivee = (x) => cp.arrivee({ maintenant: T0 + 400 * J, ...x });
test('arrivée : seulement un démarrage après « Colis déposé »', () => {
  const entree = { motif: 'preparation' };
  const envoyee = { expedition: 'envoyee', envoyeeLe: T0 };
  const m = (demarre, plus = {}) => ({ colis: { demarreLe: demarre }, lastOnline: demarre, ...plus });
  assert.strictEqual(arrivee({ entree, commande: { expedition: 'a-preparer' }, membre: m(T0 + J) }), null, 'colis pas noté déposé');
  assert.strictEqual(arrivee({ entree, commande: envoyee, membre: m(T0 - H) }), null, 'démarrée avant : c\'était chez Papote');
  assert.strictEqual(arrivee({ entree, commande: envoyee, membre: m(T0 + 3 * J) }), T0 + 3 * J);
  // « Colis déposé » touché alors qu'elle est déjà allumée chez le client.
  const lit = m(T0 - J, { lastOnline: T0 + 7 * H, battery: { charging: true } });
  assert.strictEqual(arrivee({ entree, commande: envoyee, membre: lit }), T0 + 7 * H);
  assert.strictEqual(arrivee({ entree, commande: envoyee, membre: { ...lit, battery: { charging: false } } }), null);
  // Main propre : allumée devant le client.
  assert.strictEqual(arrivee({ entree, commande: { ...envoyee, remise: 'main-propre' }, membre: m(T0 - H, { lastOnline: T0 - 10 * 60e3 }) }), T0);
});

test('arrivée d\'une tablette réparée : après son propre départ, pas celui de la commande', () => {
  const commande = { expedition: 'envoyee', envoyeeLe: T0 - 90 * J };
  const membre = { colis: { demarreLe: T0, eteinteLe: T0 - H }, lastOnline: T0 };
  assert.strictEqual(arrivee({ entree: { motif: 'reparation' }, commande, membre }), null, 'allumée sur l\'établi');
  assert.strictEqual(arrivee({ entree: { motif: 'reparation', renvoyeeLe: T0 - 2 * H }, commande, membre }), T0);
  assert.strictEqual(arrivee({ entree: { motif: 'reparation' }, commande, membre: { colis: { eteinteLe: T0 - 3 * J, demarreLe: T0 } } }), null,
    'rallumée le lundi à l\'atelier : sans « Colis déposé », jamais dite arrivée toute seule (relecture du 24/12)');
});

test('arrivée : horloge de la tablette en avance', () => {
  const entree = { motif: 'preparation' };
  const commande = { expedition: 'envoyee', envoyeeLe: T0 };
  const m = (demarreLe, plus = {}) => ({ colis: { demarreLe }, lastOnline: T0 + H, ...plus });
  const a = (x) => arrivee({ maintenant: T0 + J, commande, entree, ...x });
  assert.strictEqual(a({ membre: m(T0 + 400 * J) }), null);
  assert.strictEqual(a({ membre: m(T0 + J + 5 * 60e3) }), T0 + J, 'quelques minutes : maintenant');
  assert.strictEqual(a({ membre: m(T0 - 5 * J) }), null);
  // Branchée et en ligne depuis plus de 6 h : elle est arrivée, à l'heure du serveur.
  assert.strictEqual(a({ membre: m(T0 + 400 * J, { lastOnline: T0 + 7 * H, battery: { charging: true } }) }), T0 + 7 * H);
  assert.strictEqual(a({ entree: { motif: 'reparation', renvoyeeLe: T0 }, membre: m(T0 + 400 * J) }), null);
});

test('premier allumage : tout démarre, une seule fois ; envois d\'avant comptés vus sans le dire', async () => {
  const le = Date.now() - 60e3;
  const db = fausseBase(preparation({
    'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', envoyeeLe: le - 2 * J, tabletteEntreeLe: 1, famillePreparee: true },
    'stock/k4': { etat: 'envoyee', commande: 'sub_1', fid: 'F1' },
    'families/F1': { name: 'Mamie Jeanne', chezPapote: { CODE: { motif: 'preparation', stock: 'k4', commande: 'sub_1', uids: ['tab', 'app'] } } },
    'families/F1/members/tab': { role: 'tablette', pairing: 'CODE', lastOnline: le, colis: { demarreLe: le }, simHorsService: { sansAlerte: 'chez-papote' } },
    'families/F1/posts/p1': { type: 'photo', authorUid: 'julie' }, 'families/F1/posts/p2': { type: 'photo', seenAt: 5 },
    'families/F1/posts/v1': { type: 'video' }, 'families/F1/posts/t1': { type: 'message', text: 'Bienvenue Mamie' }, 'families/F1/posts/a1': { type: 'voice' },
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
  // Message écrit ou vocal : pas dans le diaporama, la tablette le montre après « Bonjour » ; il sera vu à ce moment-là.
  assert.deepStrictEqual(['v1', 't1', 'a1'].map((p) => !!db.base.get(`families/F1/posts/${p}`).seenAt), [true, false, false]);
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
    'families/F1/posts/p1': { type: 'photo', authorUid: 'julie' },
  }));
  assert.strictEqual((await cp.regarder(deps(db), 'F1')).length, 1);
  const c = db.base.get('commandes/sub_1');
  assert.deepStrictEqual([c.allumeeLe, c.tabletteRelieeLe, c.remplacement.statut], [5, 5, 'fait']);
  assert.strictEqual(db.base.get('families/F1/posts/p1').seenAt, undefined, 'photo envoyée pendant la réparation : montrée en grand, pas comptée vue d\'office');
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

test('relier : tablette restée sur une version d\'avant « chez Papote » : refusé, rien n\'est écrit', async () => {
  for (const version of [undefined, 254]) {
    const db = fausseBase(preparation());
    db.base.get('pairings/CODE').version = version;
    const r = await fp.relier(db, { stock: 'k4', commande: 'sub_1', attendre: 0 }, logger);
    assert.deepStrictEqual([r.ok, r.etat], [false, 'ancienne-version']);
    assert.match(r.message, /^Mettez d'abord la tablette à jour\./);
    assert.strictEqual(db.base.get('families/F1').chezPapote, undefined);
    assert.strictEqual(db.base.get('pairings/CODE').status, 'waiting');
  }
});

const enReparation = (plus = {}) => preparation({
  'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', envoyeeLe: 1, famillePreparee: true, tabletteEntreeLe: 1, tabletteRelieeLe: 5, remplacement: { statut: 'reparation', nouvelle: 'k4', recueLe: 6 } },
  'stock/k4': { etat: 'en-retour', commande: 'sub_1', fid: 'F1', tabletUid: 'vieux', callsUid: 'vieuxA', serieAndroid: 'S4' },
  'families/F1': { installation: { preparee: true }, chezPapote: { ANCIEN: { motif: 'reparation', stock: 'k4', commande: 'sub_1', uids: ['vieux', 'vieuxA'] } } },
  'families/F1/members/vieux': { role: 'tablette', pairing: 'ANCIEN' }, 'families/F1/members/vieuxA': { role: 'tablette', pairing: 'ANCIEN' },
  'families/F1/members/julie': { role: 'famille' },
  'clesTablettes/x': { serie: 'S4', tabletUid: 'tab' },
  ...plus,
});

test('réparation avec remise à zéro : une seule ligne, dateese au dépôt, et elle arrive même 18 h après', async () => {
  const db = fausseBase(enReparation());
  db.base.get('pairings/CODE').serie = 'S4';
  const b = fp.brancher({ db, logger, villeAvecCoordonnees: async () => null });
  assert.strictEqual((await b.jumeler(db.doc('pairings/CODE'), db.base.get('pairings/CODE'))).etat, 'jumeler');
  const fam = db.base.get('families/F1');
  assert.deepStrictEqual(Object.keys(fam.chezPapote), ['CODE']);
  assert.ok(!db.base.has('families/F1/members/vieux') && !db.base.has('families/F1/members/vieuxA'), 'comptes d\'avant la remise à zéro partis');
  assert.ok(db.base.has('families/F1/members/julie') && db.base.has('families/F1/members/tab'));
  assert.strictEqual(fam.chezPapote.CODE.motif, 'reparation', 'la même tablette revient : derniers envois en grand');
  // « Colis déposé » (gestion.js renvoyee), puis allumée le lendemain midi.
  const depot = T0;
  const datees = cp.dater(fam, 'k4', depot);
  assert.strictEqual(datees.CODE.renvoyeeLe, depot);
  const membre = { colis: { eteinteLe: depot - H, demarreLe: depot + 18 * H }, lastOnline: depot + 18 * H };
  assert.strictEqual(arrivee({ entree: datees.CODE, commande: db.base.get('commandes/sub_1'), membre }), depot + 18 * H);
  // La date de la commande suffit, si la ligne ne la porte pas.
  const commande = { remplacement: { nouvelle: 'k4', renvoyeeLe: depot } };
  assert.strictEqual(arrivee({ entree: fam.chezPapote.CODE, commande, membre }), depot + 18 * H);
  assert.strictEqual(arrivee({ entree: { ...fam.chezPapote.CODE, stock: 'k9' }, commande, membre }), null, 'pas celle d\'une autre tablette');
});

test('« Colis déposé » date toutes les lignes de la tablette, et elle seule', () => {
  const fam = { chezPapote: { A: { stock: 'k4' }, B: { stock: 'k4' }, C: { stock: 'k5' } } };
  assert.deepStrictEqual(cp.dater(fam, 'k4', 9), { A: { stock: 'k4', renvoyeeLe: 9 }, B: { stock: 'k4', renvoyeeLe: 9 }, C: { stock: 'k5' } });
  assert.strictEqual(cp.dater(fam, 'k6', 9), null);
  assert.strictEqual(cp.dater({}, 'k4', 9), null);
});

test('réparée rallumée à l\'atelier sans « Colis déposé » : la ligne « partie ? », puis « Elle est encore chez moi » la lève', async () => {
  const t = Date.now();
  const colis = { eteinteLe: t - 60 * H, demarreLe: t - 2 * H };
  const db = fausseBase(enReparation({ 'families/F1/members/vieux': { role: 'tablette', pairing: 'ANCIEN', lastOnline: t, colis } }));
  assert.deepStrictEqual(await cp.regarder(deps(db), 'F1'), []);
  assert.strictEqual(db.base.get('commandes/sub_1').alerteDepot, true);
  assert.deepStrictEqual(await cp.encoreIci({ db }, 'sub_1', 'tanguy'), { ok: true });
  assert.strictEqual(db.base.get('commandes/sub_1').alerteDepot, undefined);
  await cp.regarder(deps(db), 'F1');
  assert.strictEqual(db.base.get('commandes/sub_1').alerteDepot, undefined, 'l\'extinction d\'avant ne compte plus');
  assert.ok(db.base.get('families/F1').chezPapote.ANCIEN, 'toujours chez Papote');
});

test('« Elle est encore chez moi » après une arrivée dite à tort : de nouveau chez Papote, puis elle repart', async () => {
  const t = Date.now();
  const db = fausseBase(enReparation({ 'families/F1/members/vieux': { role: 'tablette', pairing: 'ANCIEN', lastOnline: t, colis: { eteinteLe: t - 5 * H, demarreLe: t - H } } }));
  db.base.get('commandes/sub_1').remplacement.renvoyeeLe = t - 4 * H; // « Colis déposé », puis allumée pour vérifier
  assert.deepStrictEqual(await cp.regarder(deps(db), 'F1'), [['ANCIEN', 'arrivee']]);
  assert.strictEqual(db.base.get('commandes/sub_1').remplacement.statut, 'fait');
  assert.strictEqual((await cp.encoreIci({ db }, 'sub_1', 'tanguy')).ok, true);
  const c = db.base.get('commandes/sub_1');
  assert.deepStrictEqual([c.remplacement.statut, c.remplacement.renvoyeeLe, c.remplacement.arriveeLe], ['reparation', undefined, undefined]);
  assert.strictEqual(db.base.get('stock/k4').etat, 'en-retour');
  const e = db.base.get('families/F1').chezPapote.ANCIEN;
  assert.deepStrictEqual([e.motif, e.stock, e.uids], ['reparation', 'k4', ['vieux', 'vieuxA']]);
  assert.deepStrictEqual(await cp.regarder(deps(db), 'F1'), [], 'elle y reste');
});

test('« Elle est encore chez moi » refusé : premier colis noté parti, ou tablette chez le client depuis longtemps', async () => {
  const colis = fausseBase(preparation({
    'commandes/sub_1': { fid: 'F1', expedition: 'envoyee' },
    'families/F1': { chezPapote: { CODE: { motif: 'preparation', stock: 'k4', commande: 'sub_1', uids: ['tab'] } } },
  }));
  assert.match((await cp.encoreIci({ db: colis }, 'sub_1', 't')).message, /Reprendre le colis/);
  for (const arriveeLe of [undefined, Date.now() - 40 * J]) {
    const db = fausseBase(enReparation({ 'families/F1': {}, 'commandes/sub_1': { fid: 'F1', expedition: 'envoyee', remplacement: { statut: 'fait', nouvelle: 'k4', arriveeLe } } }));
    assert.strictEqual((await cp.encoreIci({ db }, 'sub_1', 't')).ok, false);
    assert.strictEqual(db.base.get('families/F1').chezPapote, undefined);
  }
});

test('remplaçante allumée, « Colis déposé » oublié : ligne « À faire » après une heure, même sans extinction notée', () => {
  const commande = { remplacement: { nouvelle: 'k9', statut: 'fait' } };
  const entree = { motif: 'remplacement', stock: 'k9' };
  const membre = { colis: { demarreLe: T0 }, lastOnline: T0 + 2 * H };
  const dit = (e, m, quand) => cp.allumeeSansDepot({ entree: e, commande, membre: m, maintenant: quand });
  assert.strictEqual(dit(entree, membre, T0 + 10 * 60e3), false, 'pas tout de suite');
  assert.strictEqual(dit(entree, membre, T0 + 3 * H), true);
  assert.strictEqual(dit({ ...entree, encoreIciLe: T0 + H }, membre, T0 + 3 * H), false, '« Elle est encore chez moi » la fait taire');
  assert.strictEqual(dit({ ...entree, renvoyeeLe: T0 - H }, membre, T0 + 3 * H), false, 'colis noté déposé');
  assert.strictEqual(dit({ ...entree, motif: 'reparation' }, membre, T0 + 3 * H), false, 'réparée : seulement après une extinction');
});

test('« Colis déposé » touché après l\'allumage chez le client : arrivée au premier signe de vie, 30 jours comptés du toucher', () => {
  for (const motif of ['preparation', 'reparation', 'remplacement']) {
    const depot = T0 + 4 * H;
    const prep = motif === 'preparation';
    const entree = { motif, stock: 'k4', ...(prep ? {} : { renvoyeeLe: depot }) };
    const commande = { expedition: 'envoyee', envoyeeLe: prep ? depot : T0 - 60 * J };
    const m = (plus = {}) => ({ lastOnline: depot + 20 * 60e3, colis: { eteinteLe: T0 - J, demarreLe: T0 }, ...plus });
    const dit = (membre) => arrivee({ entree, commande, membre });
    assert.strictEqual(dit(m()), depot, `${motif} : même débranchée`);
    assert.strictEqual(dit(m({ lastOnline: depot - 10 * 60e3 })), null, 'plus aucun signe depuis le toucher : éteinte à l\'atelier, dans son carton');
    assert.strictEqual(dit(m({ colis: { eteinteLe: depot - 30 * 60e3, demarreLe: T0 } })), null, 'éteinte pour le colis depuis');
    assert.strictEqual(dit(m({ colis: { eteinteLe: T0 - J, demarreLe: depot - 30 * 60e3 } })), null, 'allumée depuis moins d\'une heure');
  }
});

test('signe de vie après un démarrage récent : le statut est regardé, sans lecture de plus pour les autres tablettes', () => {
  const m = (signe, plus = {}) => ({ role: 'tablette', lastOnline: signe, colis: { demarreLe: T0 }, ...plus });
  assert.strictEqual(cp.suitUnDemarrage(m(T0), m(T0 + H)), true);
  assert.strictEqual(cp.suitUnDemarrage(m(T0 + H), m(T0 + H)), false, 'autre champ écrit');
  assert.strictEqual(cp.suitUnDemarrage(m(T0), m(T0 + 4 * J)), false, 'allumée depuis des jours');
  assert.strictEqual(cp.suitUnDemarrage(m(T0), m(T0 + H, { colis: undefined })), false, 'jamais passée chez Papote');
  assert.strictEqual(cp.suitUnDemarrage(m(T0), null), false);
});
