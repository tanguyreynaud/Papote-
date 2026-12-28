// PC relié à Papote, sans la clé d'administration (outils/gestion/poste.js) : mêmes lignes et mêmes codes de sortie que
// d'habitude pour installer-tablette.ps1 et remettre-a-zero.ps1. Lancer : node --test installation/tests/poste.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const OUTILS = path.join(__dirname, '..', '..', 'outils');
let recu = [];
let repondre;
const serveur = http.createServer((q, r) => {
  let t = '';
  q.on('data', (x) => { t += x; });
  q.on('end', () => {
    recu.push(JSON.parse(t).data);
    const [statut, corps] = repondre();
    r.writeHead(statut, { 'content-type': 'application/json' }).end(JSON.stringify(corps));
  });
});
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'papote-poste-'));
test.before(() => new Promise((ok) => { serveur.listen(0, '127.0.0.1', ok); }));
test.after(() => { serveur.close(); fs.rmSync(D, { recursive: true, force: true }); });

function lancer(outil, args, url = `http://127.0.0.1:${serveur.address().port}/`) {
  recu = [];
  return new Promise((ok) => {
    execFile(process.execPath, [path.join(OUTILS, outil), ...args], { env: { ...process.env, HOME: D, USERPROFILE: D, PAPOTE_CLE_ADMIN: path.join(D, 'absente.json'), PAPOTE_POSTE_URL: url, NO_PROXY: '*' } },
      (e, stdout, stderr) => ok({ code: e ? e.code : 0, stdout: stdout.trim(), stderr: stderr.trim() }));
  });
}
const NON = () => [403, { error: { status: 'PERMISSION_DENIED', message: 'Ce PC n\'est pas relié à Papote.' } }];

test('sans aucune clé : l\'outil le dit, comme avant', async () => {
  const r = await lancer('gestion/preparer-tablette.js', ['--serie', 'S1']);
  assert.strictEqual(r.code, 1);
  assert.match(r.stderr, /Clé introuvable/);
});

test('première vérification : une clé est tirée une fois pour toutes, seule l\'empreinte est affichée', async () => {
  repondre = NON;
  const a = await lancer('gestion/poste.js', ['--verifier']);
  assert.match(a.stdout, /^A-RELIER\t[0-9a-f]{64}$/);
  const { cle } = JSON.parse(fs.readFileSync(path.join(D, '.papote', 'cle-pc.json'), 'utf8'));
  assert.ok(!a.stdout.includes(cle));
  assert.strictEqual((await lancer('gestion/poste.js', ['--verifier'])).stdout, a.stdout);
  repondre = () => [200, { result: { lignes: [], code: 0, attente: false, personne: 'absente' } }];
  assert.match((await lancer('gestion/poste.js', ['--verifier'])).stdout, /^QUI\t[0-9a-f]{64}$/);
  repondre = () => [200, { result: { lignes: [], code: 0, attente: false, personne: 'sans-droit' } }];
  assert.strictEqual((await lancer('gestion/poste.js', ['--verifier'])).stdout, 'SANS-DROIT');
  repondre = () => [200, { result: { lignes: [], code: 0, attente: false, personne: 'ok' } }];
  assert.strictEqual((await lancer('gestion/poste.js', ['--verifier'])).stdout, 'RELIE');
  assert.deepStrictEqual(recu, [{ cle, action: 'verifier' }]);
  repondre = () => [200, { result: { lignes: [], code: 0, attente: true } }];
  assert.strictEqual((await lancer('gestion/poste.js', ['--verifier'])).stdout, 'ATTENTE');
  assert.match((await lancer('gestion/poste.js', ['--verifier'], 'http://127.0.0.1:1/')).stdout, /^INJOIGNABLE\t/);
});

test('stock : réponse et code du serveur rendus tels quels ; refus = code 1 et raison', async () => {
  repondre = () => [200, { result: { lignes: ['CHOIX\ta1\tTab 60'], code: 3 } }];
  const r = await lancer('gestion/preparer-tablette.js', ['--serie', 'S1', '--modele', 'Tab 60', '--neuve', '--achat', 'a1']);
  assert.deepStrictEqual([r.code, r.stdout, r.stderr], [3, 'CHOIX\ta1\tTab 60', '']);
  assert.deepStrictEqual({ ...recu[0], cle: '' }, { cle: '', action: 'noter', serie: 'S1', modele: 'Tab 60', neuve: true, numero: '', achat: 'a1' });
  for (const m of ['etat', 'effacer', 'echec']) { await lancer('gestion/preparer-tablette.js', ['--serie', 'S1', `--${m}`]); assert.strictEqual(recu[0].action, m); }
  repondre = NON;
  const n = await lancer('gestion/preparer-tablette.js', ['--serie', 'S1']);
  assert.strictEqual(n.code, 1);
  assert.match(n.stderr, /pas relié/);
});

test('clé de la tablette : une ligne CLE=, sans firebase-admin installé', async () => {
  repondre = () => [200, { result: { lignes: [], code: 0, cleTablette: 'x'.repeat(43) } }];
  assert.strictEqual((await lancer('admin/cle-tablette.js', ['--serie', 'S1'])).stdout, `CLE=${'x'.repeat(43)}`);
  assert.strictEqual(recu[0].action, 'cle');
  await lancer('admin/cle-tablette.js', ['--retirer', 'S1']);
  assert.strictEqual(recu[0].action, 'retirer-cle');
});

test('suivi d\'une installation : envoyé par le serveur ; n° de série illisible, rien ne part ; panne sans bruit', async () => {
  repondre = () => [200, { result: { lignes: [], code: 0 } }];
  const suivre = async (d) => {
    process.env.PAPOTE_SUIVI = Buffer.from(JSON.stringify(d)).toString('base64');
    try { return await lancer('gestion/suivre-installation.js', []); } finally { delete process.env.PAPOTE_SUIVI; }
  };
  const r = await suivre({ serie: 'SER123', modele: 'Tab 60', etape: 4, essai: false, etat: 'arretee', raisons: 'La fenêtre a été fermée.' });
  assert.deepStrictEqual([r.code, r.stdout, r.stderr], [0, '', '']);
  assert.deepStrictEqual([recu[0].action, recu[0].serie, recu[0].etat, recu[0].raisons], ['suivi', 'SER123', 'arretee', ['La fenêtre a été fermée.']]);
  await suivre({ serie: '../x', etat: 'finie' });
  assert.strictEqual(recu.length, 0);
  repondre = NON;
  assert.deepStrictEqual([(await suivre({ serie: 'SER123', etat: 'finie' })).stderr], ['']);
});
