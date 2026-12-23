// Historique des changements de l'admin (historique-admin.js), avec une base en mémoire : ce qui est noté, ce qui
// ne l'est pas (lectures, proches), et qu'une panne de l'historique ne bloque jamais le changement.
const test = require('node:test');
const assert = require('node:assert');
const base = require('./base');

// Base en mémoire : doc(chemin).get/set/update, collection(x).doc(id).collection(y).doc(), batch().
function baseMemoire(initial = {}) {
  const docs = new Map(Object.entries(initial));
  let auto = 0;
  const snap = (chemin) => ({ exists: docs.has(chemin), data: () => docs.get(chemin), get: (k) => (docs.get(chemin) || {})[k] });
  const ref = (chemin) => ({
    chemin,
    get: async () => snap(chemin),
    set: async (v, o) => { docs.set(chemin, o && o.merge ? { ...(docs.get(chemin) || {}), ...v } : v); },
    collection: (c) => ({ doc: (id) => ref(`${chemin}/${c}/${id || `auto${++auto}`}`), add: async (v) => { docs.set(`${chemin}/${c}/auto${++auto}`, v); } }),
  });
  return {
    docs,
    doc: (chemin) => ref(chemin),
    collection: (c) => ({ doc: (id) => ref(`${c}/${id}`) }),
    batch: () => {
      const ops = [];
      return { set: (r, v, o) => ops.push(() => r.set(v, o)), commit: async () => { for (const op of ops) await op(); } };
    },
  };
}
const lignes = (memoire, cle) => [...memoire.docs.entries()].filter(([k]) => k.startsWith(`historiqueAdmin/${cle}/lignes/`)).map(([, v]) => v);
const admin = (data) => ({ data, auth: { uid: 'tanguy', token: { admin: true, email: 'tanguy@exemple.fr' } } });

let memoire;
base.db = () => memoire;
const h = require('./historique-admin');

test('differences : seulement ce qui a changé, valeurs courtes, champs automatiques ignorés', () => {
  const d = h.differences({ numero: '0601', go: 1, historique: [1], rev: 3, note: 'a' }, { numero: '0602', go: 1, historique: [1, 2], rev: 4 });
  assert.deepStrictEqual(d, [{ champ: 'numero', avant: '0601', apres: '0602' }, { champ: 'note', avant: 'a', apres: null }]);
  assert.strictEqual(h.court('x'.repeat(500)).length, 160);
  assert.strictEqual(h.court({ toMillis: () => 42 }), 42);
});

test('carte SIM modifiée : avant → après noté sur la carte, avec qui et quand', async () => {
  memoire = baseMemoire({ 'sims/s1': { numero: '0601', statut: 'active', tablette: 't1' } });
  const fn = h.avecHistorique('gestionSim', async (r) => { await memoire.doc('sims/s1').set({ numero: r.data.champs.numero }, { merge: true }); return { ok: true }; });
  assert.deepStrictEqual(await fn(admin({ action: 'modifier', id: 's1', champs: { numero: '0602' } })), { ok: true });
  const l = lignes(memoire, 'sim_s1');
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].qui, 'tanguy@exemple.fr');
  assert.strictEqual(l[0].action, 'modifier');
  assert.deepStrictEqual(l[0].champs, [{ champ: 'numero', avant: '0601', apres: '0602' }]);
  assert.ok(Date.now() - l[0].le < 5000);
  // La tablette où est la carte n'a pas changé : rien sur elle.
  assert.strictEqual(lignes(memoire, 'tablette_t1').length, 0);
});

test('carte déplacée : la tablette quittée et la nouvelle sont notées aussi', async () => {
  memoire = baseMemoire({ 'sims/s1': { tablette: 't1' }, 'stock/t1': { simId: 's1' }, 'stock/t2': {} });
  const fn = h.avecHistorique('gestionSim', async () => {
    await memoire.doc('sims/s1').set({ tablette: 't2' }, { merge: true });
    await memoire.doc('stock/t1').set({ simId: null }, { merge: true });
    await memoire.doc('stock/t2').set({ simId: 's1' }, { merge: true });
    return { ok: true };
  });
  await fn(admin({ action: 'modifier', id: 's1', champs: { tablette: 't2' } }));
  assert.deepStrictEqual(lignes(memoire, 'sim_s1')[0].champs, [{ champ: 'tablette', avant: 't1', apres: 't2' }]);
  assert.deepStrictEqual(lignes(memoire, 'tablette_t1')[0].champs, [{ champ: 'simId', avant: 's1', apres: null }]);
  assert.deepStrictEqual(lignes(memoire, 'tablette_t2')[0].champs, [{ champ: 'simId', avant: null, apres: 's1' }]);
});

test('geste sans changement de fiche (remboursement) : une ligne pour en garder la trace', async () => {
  memoire = baseMemoire({ 'commandes/sub_1': { email: 'a@b.fr' } });
  const fn = h.avecHistorique('gestionCommande', async () => ({ ok: true }));
  await fn(admin({ commande: 'sub_1', action: 'rembourserMois' }));
  const l = lignes(memoire, 'commande_sub_1');
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].action, 'rembourserMois');
  assert.deepStrictEqual(l[0].champs, []);
});

test('rien n\'est noté pour une lecture, un réveil ou un appel d\'un proche', async () => {
  memoire = baseMemoire({ 'commandes/sub_1': {} });
  const fn = h.avecHistorique('gestionCommande', async () => ({ factures: [] }));
  await fn(admin({ commande: 'sub_1' }));
  await fn(admin({ action: 'reveil' }));
  const proche = h.avecHistorique('resilierAbonnement', async () => ({ ok: true }));
  await proche({ data: { commande: 'sub_1' }, auth: { uid: 'julie', token: {} } });
  assert.strictEqual([...memoire.docs.keys()].filter((k) => k.startsWith('historiqueAdmin/')).length, 0);
});

test('fiche supprimée : notée « supprimée », la ligne reste', async () => {
  memoire = baseMemoire({ 'sims/s1': { numero: '0601' } });
  const fn = h.avecHistorique('gestionSim', async () => { memoire.docs.delete('sims/s1'); return { ok: true }; });
  await fn(admin({ action: 'supprimer', id: 's1' }));
  assert.strictEqual(lignes(memoire, 'sim_s1')[0].supprimee, true);
});

test('une panne de l\'historique ne bloque pas le changement ; un refus du serveur n\'est pas noté', async () => {
  memoire = baseMemoire({ 'sims/s1': {} });
  memoire.batch = () => ({ set() {}, commit: async () => { throw new Error('base en panne'); } });
  const fn = h.avecHistorique('gestionSim', async () => ({ ok: true }), { warn() {} });
  assert.deepStrictEqual(await fn(admin({ action: 'modifier', id: 's1', champs: {} })), { ok: true });
  memoire = baseMemoire({ 'sims/s1': {} });
  const refus = h.avecHistorique('gestionSim', async () => { throw new Error('non autorisé'); });
  await assert.rejects(refus(admin({ action: 'modifier', id: 's1', champs: {} })), /non autorisé/);
  assert.strictEqual([...memoire.docs.keys()].filter((k) => k.startsWith('historiqueAdmin/')).length, 0);
});

test('geste fait dans la page (nom de famille) : relu par le serveur, noté sur la famille', async () => {
  memoire = baseMemoire({ 'families/f1': { name: 'Dupont' } });
  assert.deepStrictEqual(await h.noterGesteFamille(admin({ fid: 'f1', geste: 'nom', avant: 'Dupond' })), { ok: true });
  assert.deepStrictEqual(lignes(memoire, 'famille_f1')[0].champs, [{ champ: 'name', avant: 'Dupond', apres: 'Dupont' }]);
  assert.deepStrictEqual(await h.noterGesteFamille(admin({ fid: 'f1', geste: 'inconnu' })), { ok: false });
});

test('luminosité changée dans la page famille : avant envoyé, après relu sur la fiche', async () => {
  memoire = baseMemoire({ 'families/f1': { name: 'Dupont', luminosite: 90 } });
  assert.deepStrictEqual(await h.noterGesteFamille(admin({ fid: 'f1', geste: 'luminosite', avant: null })), { ok: true });
  assert.deepStrictEqual(lignes(memoire, 'famille_f1')[0].champs, [{ champ: 'luminosite', avant: 'par défaut', apres: '90 %' }]);
});

test('chaque fonction enveloppée a ses fiches connues', () => {
  const fs = require('node:fs');
  for (const fichier of ['gestion.js', 'index.js']) {
    const texte = fs.readFileSync(require('node:path').join(__dirname, fichier), 'utf8');
    for (const m of texte.matchAll(/avecHistorique\('(\w+)'/g)) assert.ok(h.CIBLES[m[1]], `${m[1]} sans fiches dans CIBLES`);
  }
});

test('lecture de l\'historique d\'une fiche : type connu seulement', async () => {
  const lignesLues = [{ le: 2, action: 'modifier' }, { le: 1, action: 'ajouter' }];
  memoire = { collection: (c) => ({ doc: (cle) => ({ collection: () => ({ orderBy: (k, sens) => ({ limit: (n) => ({ get: async () => {
    assert.deepStrictEqual([c, cle, k, sens, n], ['historiqueAdmin', 'sim_s1', 'le', 'desc', 60]);
    return { docs: lignesLues.map((x) => ({ data: () => x })) };
  } }) }) }) }) }) };
  assert.deepStrictEqual(await h.lireHistorique(admin({ type: 'sim', id: 's1' })), { lignes: lignesLues });
  assert.deepStrictEqual(await h.lireHistorique(admin({ type: 'users', id: 's1' })), { lignes: [] });
});

test('fiche créée : « ajoutée », sans la liste de ses informations', async () => {
  memoire = baseMemoire({});
  const fn = h.avecHistorique('gestionSim', async () => { await memoire.doc('sims/n1').set({ numero: '07', creePar: 'tanguy', creeLe: 1 }); return { ok: true, id: 'n1' }; });
  await fn(admin({ action: 'ajouter', champs: { numero: '07' } }));
  const l = lignes(memoire, 'sim_n1');
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].creee, true);
  assert.deepStrictEqual(l[0].champs, []);
});
