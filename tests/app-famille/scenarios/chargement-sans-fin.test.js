// Un proche, 01/01 : « le chargement charge dans le vide », avec un bon réseau. Quand la mémoire du compte ou celle
// des messages ne répond pas (défaut de Safari), ou qu'un script n'arrive jamais, l'appli tournait sans fin et sans un
// mot. La page se relance maintenant une fois toute seule ; encore bloquée, elle le dit et propose « Réessayer ».
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

// La mémoire dont le nom commence par `nom` ne répond jamais ; `fois` : seulement aux premiers chargements de la page.
const bloquerMemoire = (t, nom, fois = 99) => t.context.addInitScript(([debut, max]) => {
  if (window.top !== window) return;
  const n = Number(localStorage.getItem('essai.chargements') || 0) + 1;
  localStorage.setItem('essai.chargements', n);
  addEventListener('papote-erreur', () => localStorage.setItem('essai.traces', (localStorage.getItem('essai.traces') || '') + window.__papoteErreurs.join('|')));
  if (n > max) return;
  const ouvrir = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (base, ...reste) {
    return String(base).startsWith(debut) ? new EventTarget() : ouvrir.call(this, base, ...reste);
  };
}, [nom, fois]);

async function rouvrir(t) {
  await t.page.close();
  t.page = await t.context.newPage();
  t.page.goto(banc.origine, { waitUntil: 'commit' }).catch(() => {}); // un script muet retient la page : on n'attend pas
}
const installee = async (nom) => {
  const t = await banc.telephone(nom);
  await g.familleInstallee(t, { email: `${nom.replace(/\W+/g, '-').toLowerCase()}@exemple.fr`, prenom: 'Julie' });
  return t;
};
const accueil = (t, ms) => t.page.waitForFunction(() => document.getElementById('view-home')?.hidden === false && document.getElementById('loading').hidden, null, { timeout: ms });
const message = (t, ms) => t.page.waitForFunction(() => /n'arrive pas à s'ouvrir/.test(document.getElementById('splash-note')?.textContent || ''), null, { timeout: ms });
const chargements = (t) => t.page.evaluate(() => Number(localStorage.getItem('essai.chargements')));

test('Mémoire des messages muette : une relance toute seule, et l\'appli s\'ouvre sans elle', { timeout: 120_000 }, async () => {
  const t = await installee('Memoire messages');
  await bloquerMemoire(t, 'firestore');
  await rouvrir(t);
  await accueil(t, 45_000);
  assert.strictEqual(await chargements(t), 2);
  const garde = await t.page.evaluate(() => [sessionStorage.getItem('papote.relance'), sessionStorage.getItem('papote.sans-memoire')]);
  assert.deepStrictEqual(garde, [null, null], 'le lancement suivant reprend la mémoire normale');
  banc.tolerer(t, /./);
});

test('Mémoire du compte muette une fois : la relance suffit', { timeout: 120_000 }, async () => {
  const t = await installee('Memoire compte');
  await bloquerMemoire(t, 'firebaseLocalStorageDb', 1);
  await rouvrir(t);
  await accueil(t, 45_000);
  assert.strictEqual(await chargements(t), 2);
  assert.match(await t.page.evaluate(() => localStorage.getItem('essai.traces')) || '', /ouverture bloquée, rouverte : mémoire compte/, 'la cause part au relevé des incidents');
  banc.tolerer(t, /./);
});

test('Mémoire du compte toujours muette : un seul rechargement, puis le mot et « Réessayer », jamais de boucle', { timeout: 120_000 }, async () => {
  const t = await installee('Compte bloque');
  await bloquerMemoire(t, 'firebaseLocalStorageDb', 2);
  await rouvrir(t);
  await message(t, 60_000);
  assert.strictEqual(await chargements(t), 2);
  assert.ok(await t.page.locator('#loading .splash-dots').isHidden());
  await t.page.waitForTimeout(3000);
  assert.strictEqual(await chargements(t), 2, 'pas de boucle');
  if (process.env.IMAGE) await t.page.screenshot({ path: process.env.IMAGE });
  await t.page.locator('#splash-reessayer').click(); // cette fois la mémoire répond
  await accueil(t, 30_000);
  banc.tolerer(t, /./);
});

test('Un script qui n\'arrive jamais : relance, puis l\'appli s\'ouvre', { timeout: 120_000 }, async () => {
  const t = await installee('Script muet');
  let demandes = 0;
  await t.context.route((u) => u.pathname === '/js/agenda.js', (r) => { demandes += 1; return demandes === 1 ? new Promise(() => {}) : r.continue(); });
  await rouvrir(t);
  await accueil(t, 50_000);
  assert.ok(demandes >= 2);
  banc.tolerer(t, /./);
});

test('Mémoire des envois muette (photo en attente) : l\'appli s\'ouvre sans relance', { timeout: 120_000 }, async () => {
  const t = await installee('Envois muets');
  await bloquerMemoire(t, 'papote-envois');
  await rouvrir(t);
  await accueil(t, 20_000);
  assert.strictEqual(await chargements(t), 1);
  assert.ok(await t.page.locator('#splash-reessayer').isHidden());
  banc.tolerer(t, /./);
});
