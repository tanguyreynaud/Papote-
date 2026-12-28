// Le stock de l'admin vu par l'installation (outils/gestion/preparer-tablette.js), sur une fausse base en fichier.
// Lancer : node --test installation/tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const OUTIL = path.join(__dirname, '..', '..', 'outils', 'gestion', 'preparer-tablette.js');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'papote-stock-'));
test.after(() => fs.rmSync(D, { recursive: true, force: true }));

// Faux firebase-admin : juste ce que l'outil utilise.
const FAUX = `
const fs = require('node:fs'), F = process.env.FAUX_BASE;
const lire = () => JSON.parse(fs.readFileSync(F, 'utf8')), ecrire = (b) => fs.writeFileSync(F, JSON.stringify(b));
const EFFACE = { op: 'efface' };
const poser = (d, maj) => { for (const [k, v] of Object.entries(maj)) {
  if (v && v.op === 'efface') delete d[k]; else if (v && v.op === 'union') d[k] = [...(d[k] || []), ...v.x];
  else if (v && v.op === 'heure') d[k] = Date.now(); else d[k] = v; } return d; };
const fiche = (chemin) => { const lu = () => lire()[chemin]; const ref = {
  update: async (m) => { const b = lire(); b[chemin] = poser(b[chemin], m); ecrire(b); } };
  return { id: chemin.split('/')[1], ref, get exists() { return !!lu(); }, data: () => lu(), get: (k) => (lu() || {})[k] }; };
const doc = (chemin) => ({ ...fiche(chemin).ref, chemin, get: async () => fiche(chemin) });
const requete = (c, filtres) => ({ where: (k, o, v) => requete(c, [...filtres, [k, o, v]]), limit: () => requete(c, filtres),
  get: async () => { const docs = Object.keys(lire()).filter((x) => x.startsWith(c + '/')).map(fiche)
    .filter((d) => filtres.every(([k, o, v]) => (o === 'in' ? v.includes(d.get(k)) : d.get(k) === v))); return { docs, empty: !docs.length }; } });
const db = { doc, collection: (c) => ({ ...requete(c, []), add: async (x) => { const b = lire(); b[c + '/nouvelle'] = poser({}, x); ecrire(b); } }),
  runTransaction: async (f) => f({ get: (r) => r.get(), set: (r, m) => { const b = lire(); b[r.chemin] = { ...b[r.chemin], ...m }; ecrire(b); } }) };
module.exports = { initializeApp() {}, credential: { cert: () => ({}) }, firestore: () => db, app: () => ({}),
  FieldValue: { delete: () => EFFACE, arrayUnion: (...x) => ({ op: 'union', x }), serverTimestamp: () => ({ op: 'heure' }) }, getFirestore: () => db };
`;
const mod = path.join(D, 'node_modules', 'firebase-admin');
fs.mkdirSync(mod, { recursive: true });
fs.writeFileSync(path.join(mod, 'index.js'), FAUX);
fs.writeFileSync(path.join(mod, 'firestore.js'), 'module.exports = require("./index.js");');
fs.writeFileSync(path.join(D, 'cle.json'), '{}');

let n = 0;
// Une base avec la fiche de la tablette SER1 ; lance l'outil plusieurs fois de suite.
function base(fiche) {
  const f = path.join(D, `base${n++}.json`);
  fs.writeFileSync(f, JSON.stringify(fiche ? { 'stock/a': { ref: 'T-007', serieAndroid: 'SER1', ...fiche } } : {}));
  return {
    lancer: (...args) => {
      const r = spawnSync(process.execPath, [OUTIL, '--serie', 'SER1', '--modele', 'Tab 60 Pro', ...args],
        { encoding: 'utf8', env: { ...process.env, NODE_PATH: path.join(D, 'node_modules'), PAPOTE_CLE_ADMIN: path.join(D, 'cle.json'), FAUX_BASE: f } });
      assert.strictEqual(r.stderr, '');
      return { code: r.status, sortie: r.stdout.trim() };
    },
    get a() { return JSON.parse(fs.readFileSync(f, 'utf8'))['stock/a']; },
    get tout() { return JSON.parse(fs.readFileSync(f, 'utf8')); },
  };
}
const HIER = Date.now() - 864e5;

test('tablette neuve inconnue : fiche créée, « Préparée », numéro donné', () => {
  const b = base(null);
  assert.deepStrictEqual(b.lancer('--etat', '--neuve'), { code: 0, sortie: '' });
  const r = b.lancer('--neuve');
  assert.strictEqual(r.code, 0);
  assert.match(r.sortie, />>> Écrivez T-001 sur le carton/);
  assert.strictEqual(b.tout['stock/nouvelle'].etat, 'preparee');
  assert.strictEqual(b.tout['stock/nouvelle'].enVente, false); // « Mettre en vente ? » est demandé dans Papote Admin
});

for (const etat of ['envoyee', 'chez-client', 'en-retour', 'perdue', 'hors-service', 'a-reparer']) {
  test(`fiche « ${etat} » : bloquée dès le début, jamais « Préparée », même vide`, () => {
    const b = base({ etat, commande: 'c1', fid: 'f1' }), avant = b.a;
    assert.match(b.lancer('--etat', '--neuve').sortie, /^BLOQUE\tTablette T-007 notée « /);
    assert.strictEqual(b.lancer('--neuve').code, 5);
    assert.deepStrictEqual(b.a, avant, 'rien changé');
  });
}

test('revenue, pas remise à zéro : refusée ; vide au départ : « Préparée », sans l’ancienne famille', () => {
  const b = base({ etat: 'revenue', commande: 'c1', fid: 'f1', tabletUid: 'u1', historique: [{ le: HIER, etat: 'revenue' }] });
  assert.match(b.lancer('--etat').sortie, /pas remise à zéro/);
  assert.strictEqual(b.lancer().code, 5);
  assert.strictEqual(b.a.fid, 'f1');
  assert.strictEqual(b.lancer('--etat', '--neuve').sortie, '');
  // Installation interrompue après la pose de Papote, puis relancée : la remise à zéro constatée compte toujours.
  assert.strictEqual(b.lancer('--etat').sortie, '');
  assert.strictEqual(b.lancer().code, 0);
  const { etat, commande, fid, tabletUid } = b.a;
  assert.deepStrictEqual({ etat, commande, fid, tabletUid }, { etat: 'preparee', commande: null, fid: null, tabletUid: null });
});

test('une remise à zéro d’avant le dernier client ne compte pas', () => {
  const b = base({ etat: 'revenue', remiseAZeroVue: HIER - 1000, historique: [{ le: HIER, etat: 'revenue' }] });
  assert.strictEqual(b.lancer().code, 5);
});

test('« Remise à zéro faite » dans l’admin (en stock) mais encore en kiosque : refusée ; jamais partie : acceptée', () => {
  assert.strictEqual(base({ etat: 'en-stock', historique: [{ le: HIER, etat: 'revenue' }, { le: HIER + 5, etat: 'en-stock' }] }).lancer().code, 5);
  const b = base({ etat: 'en-stock', commande: 'c9', historique: [{ le: HIER, etat: 'en-stock' }] });
  assert.strictEqual(b.lancer().code, 0);
  assert.strictEqual(b.a.etat, 'preparee');
  assert.strictEqual(b.a.commande, 'c9', 'la réservation reste');
});

test('contrôle raté : « Préparée » devient « À réparer », puis de nouveau « Préparée » après une installation réussie', () => {
  const b = base({ etat: 'preparee' });
  assert.match(b.lancer('--echec').sortie, /À réparer/);
  assert.strictEqual(b.a.etat, 'a-reparer');
  assert.strictEqual(b.lancer('--etat').sortie, '');
  assert.strictEqual(b.lancer().code, 0);
  assert.strictEqual(b.a.etat, 'preparee');
  assert.ok(!('controleRate' in b.a));
});

test('contrôle raté sur une tablette réservée ou chez un client : fiche pas changée', () => {
  for (const f of [{ etat: 'preparee', commande: 'c1' }, { etat: 'preparee', fid: 'f1' }, { etat: 'envoyee' }]) {
    const b = base(f), avant = b.a;
    assert.strictEqual(b.lancer('--echec').code, 0);
    assert.deepStrictEqual(b.a, avant);
  }
});

test('effacer : possible pour une tablette rendue ou libre, jamais pour celle d’un client ou réservée ; rien n’est changé', () => {
  for (const [fiche, attendu] of [
    [{ etat: 'revenue', commande: 'c1', fid: 'f1' }, /^FICHE\tT-007\tRevenue$/],
    [{ etat: 'a-reparer', fid: 'f1' }, /^FICHE\t/], [{ etat: 'en-stock' }, /^FICHE\t/], [{ etat: 'preparee' }, /^FICHE\t/],
    [{ etat: 'envoyee', commande: 'c1' }, /^BLOQUE\t.*à un client/], [{ etat: 'chez-client' }, /^BLOQUE\t.*à un client/],
    [{ etat: 'en-retour' }, /^BLOQUE\t.*reçu/], [{ etat: 'preparee', commande: 'c1' }, /^BLOQUE\t.*réservée/],
  ]) {
    const b = base(fiche), avant = b.a, r = b.lancer('--effacer');
    assert.strictEqual(r.code, 0);
    assert.match(r.sortie, attendu, fiche.etat);
    assert.deepStrictEqual(b.a, avant);
  }
  assert.strictEqual(base(null).lancer('--effacer').sortie, 'INCONNUE');
});
