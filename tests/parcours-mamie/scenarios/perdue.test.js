// La vie d'une tablette perdue ou volée, de l'admin à la tablette : l'ordre arrive-t-il vraiment ? Vraies fonctions,
// vraies règles, vrai code de la tablette : allumée, éteinte, sans réseau, rallumée, lue avant d'être sortie…

const fs = require('node:fs');
const path = require('node:path');
const { test, assert, banc, g, brancher, chezMamie, familleChezMamie, envoyerPhoto, diagnostic } = require('../commun');

brancher();
const { s, acteurs } = banc;

// Ces scénarios attendent la version de la tablette qui se verrouille et se vide même sortie de sa famille. Tant que les
// familles ont une version d'avant, ils sont sautés, et le journal le dit ; ils se jouent tout seuls dès que la branche de
// la tablette l'a. Avant cette mise à jour : les jouer avec PAPOTE_TABLETTE et PAPOTE_FONCTIONS (README).
const { sources } = JSON.parse(fs.readFileSync(path.join(__dirname, '../.tablette/pret.json'), 'utf8'));
const sync = fs.readFileSync(path.join(sources, 'android/app/src/main/java/com/papote/tablette/Sync.java'), 'utf8');
const skip = !sync.includes('deverrouillerRetrouvee') && 'attend la version de la tablette qui sait se verrouiller seule';

// Le déclencheur « l'ordre est exécuté » n'est pas rejoué par la simulation : ici, comme en ligne.
let arreterSuite = null;
test.beforeEach(() => {
  const avant = new Map();
  arreterSuite = s.db.collectionGroup('commands').onSnapshot((snap) => snap.docChanges().forEach((c) => {
    const vieux = avant.get(c.doc.ref.path);
    avant.set(c.doc.ref.path, c.doc);
    if (c.type === 'modified' && vieux) {
      s.fonctions.tabletteVoleeSuite.run({ data: { before: vieux, after: c.doc }, params: { fid: c.doc.ref.parent.parent.id, cid: c.doc.id } })
        .catch((e) => s.erreurs.push(`tabletteVoleeSuite : ${e.stack}`));
    }
  }));
});
test.afterEach(() => { if (arreterSuite) arreterSuite(); arreterSuite = null; });

const photos = (mamie) => { try { return fs.readdirSync(path.join(mamie.dossier, 'files', 'photos')); } catch (e) { return []; } };
const compte = async (uid) => { const u = await require(require.resolve('firebase-admin', { paths: [process.env.PAPOTE_FONCTIONS || path.join(__dirname, '../../app-famille/.fonctions/functions')] })).auth().getUser(uid); return u.disabled; };
const cles = async (tab) => (await s.db.collection('clesTablettes').where('serie', '==', tab.serie).get()).size;
const fiche = (tab) => s.lire(`stock/${tab.fiche}`);
const volee = (tab, plus = {}) => s.appeler('tabletteVolee', { serie: tab.serie, ...plus }, acteurs.TANGUY);

async function chezElle() {
  const x = await familleChezMamie();
  const { julie, mamie } = x;
  await envoyerPhoto(julie, { texte: 'A', legende: 'Photo A' });
  await chezMamie(mamie, '#overlay:not([hidden])', 60_000);
  await mamie.toucher('#overlay-close');
  await g.attendreBase(async () => photos(mamie).length > 0, 'photo sur la tablette', 20_000);
  assert.ok(photos(mamie).length > 0, 'la photo est sur la tablette');
  return { ...x, tab: mamie.tab };
}

async function verrouilleeEtVide(mamie, tab, delai = 30_000) {
  try {
    await g.attendreBase(async () => (await mamie.pont('perdue')) === true, 'tablette verrouillée', delai);
    await g.attendreBase(async () => photos(mamie).length === 0 && !(await mamie.pont('reglages')).fid, 'photos et famille effacées', delai);
  } catch (e) { throw new Error(`${e.message}\nPhotos : ${photos(mamie)}\n${await diagnostic(mamie)}`); }
  await chezMamie(mamie, '.perdue-screen', 20_000);
  // La page repart à neuf (famille perdue) : la recharger ou la rallumer pendant qu'elle s'ouvre la fige, dans le banc.
  await mamie.page.waitForTimeout(2000);
  await g.attendreBase(async () => (await compte(tab.tabletUid)) === true && (await cles(tab)) === 0, 'compte et clé coupés', 20_000);
}
// Compte coupé : la page des appels est refusée (400, 403) à chaque essai, y compris après la fin du scénario.
const REFUS = /status of 40[0-4]|permission|USER_DISABLED|user-disabled|client is offline|INTERNET_DISCONNECTED|code=unavailable|user-token-expired/i;
const finir = (mamie) => {
  banc.tolerer(mamie, REFUS);
  mamie.erreurs.push = (...l) => Array.prototype.push.apply(mamie.erreurs, l.filter((e) => !REFUS.test(e)));
};

test('Allumée : « tout couper » arrive au réveil suivant, survit au redémarrage', { timeout: 300_000, skip }, async () => {
  const { mamie, tab } = await chezElle();
  const r = await volee(tab);
  assert.ok(r.ordre);
  await mamie.pont('changed');
  await verrouilleeEtVide(mamie, tab);
  await mamie.rallumer();
  await chezMamie(mamie, '.perdue-screen', 30_000);
  assert.strictEqual((await fiche(tab)).etat, 'perdue');
  finir(mamie);
});

test('Éteinte et sans réseau pendant l\'ordre, rallumée sans réseau, puis réseau revenu', { timeout: 300_000, skip }, async () => {
  const { mamie, tab } = await chezElle();
  await mamie.reseau(false);
  await volee(tab);
  await s.calme();
  await mamie.rallumer();
  await mamie.page.waitForTimeout(3000);
  assert.ok(photos(mamie).length > 0, 'sans réseau, rien ne peut arriver');
  await mamie.reseau(true);
  await verrouilleeEtVide(mamie, tab, 60_000);
  finir(mamie);
});

test('Ordre lu AVANT d\'être sortie de la famille : photos effacées quand même', { timeout: 300_000, skip }, async () => {
  const { mamie, tab, fid } = await chezElle();
  // L'ordre et sa trace sur la fiche, écrits ensemble comme par « Déclarer perdue » : le serveur refuse alors son prochain code.
  const ordre = await s.db.collection(`families/${fid}/commands`).add({ type: 'verrouiller', target: tab.tabletUid, serie: tab.serie, state: 'pending', revoquer: true, createdBy: 'x', createdAt: s.FieldValue.serverTimestamp() });
  await s.db.doc(`stock/${tab.fiche}`).update({ revocation: { le: Date.now(), par: 'x', fid, tabletUid: tab.tabletUid, callsUid: tab.callsUid, ordre: ordre.path } });
  await s.db.doc(`families/${fid}`).update({ rev: s.FieldValue.increment(1) });
  await mamie.pont('changed');
  await g.attendreBase(async () => (await mamie.pont('perdue')) === true, 'verrouillée', 30_000);
  for (const u of [tab.tabletUid, tab.callsUid]) await s.db.doc(`families/${fid}/members/${u}`).delete();
  await chezMamie(mamie, '.perdue-screen', 20_000);
  await mamie.page.waitForTimeout(2000); // elle repart à neuf : la rallumer pendant ce temps la fige, dans le banc
  await mamie.rallumer();
  await mamie.pont('changed');
  await verrouilleeEtVide(mamie, tab);
  finir(mamie);
});

test('« Tout effacer » que la tablette n\'arrive pas à faire : verrouillée et vide quand même', { timeout: 300_000, skip }, async () => {
  const { mamie, tab } = await chezElle();
  await volee(tab, { effacer: true });
  await mamie.pont('changed');
  await verrouilleeEtVide(mamie, tab);
  finir(mamie);
});

test('Compte coupé sans que l\'ordre ait été lu : la tablette ne garde pas la famille pour toujours', { timeout: 300_000, skip }, async () => {
  const { mamie, tab } = await chezElle();
  await mamie.reseau(false);
  await volee(tab, { couperTout: true });
  await s.calme();
  await mamie.rallumer();
  await mamie.reseau(true);
  // 72 h de refus continu : on avance le compteur de la tablette au lieu d'attendre.
  await mamie.page.waitForTimeout(4000);
  const c = await mamie.pont('reglages');
  assert.ok(c.sortieDernier > 0, `le refus compte vers les 72 h (${JSON.stringify({ d: c.sortieDernier, c: c.sortieCumul })})\n${await diagnostic(mamie)}`);
  finir(mamie);
});

test('« Déclarer perdue » puis retrouvée : réponse notée sur sa fiche, un nouveau code la rouvre chez une autre famille', { timeout: 300_000, skip }, async () => {
  const { mamie, tab, fid } = await chezElle();
  await s.appeler('gestionStock', { action: 'modifier', id: tab.fiche, champs: { etat: 'perdue' } }, acteurs.TANGUY);
  await mamie.pont('changed');
  await verrouilleeEtVide(mamie, tab);
  await g.attendreBase(async () => (await fiche(tab)).revocation.suivi === 'done', 'réponse notée sur la fiche', 15_000);
  // Rallumée des jours plus tard, compte désactivé : toujours verrouillée, toujours vide.
  await mamie.rallumer();
  await mamie.page.waitForTimeout(3000);
  assert.strictEqual(await mamie.pont('perdue'), true);
  // Retrouvée : réinstallée par câble avec le code d'une autre famille.
  await s.db.doc('families/autre').set({ name: 'Autre', createdBy: 'x', rev: 1 });
  await s.db.doc('invites/ABCD2345').set({ fid: 'autre', kind: 'tablette', createdBy: 'x', creeLe: new Date(), expire: new Date(Date.now() + 7 * 86_400_000) });
  await mamie.pont('nouveauCode', 'ABCD2345');
  try {
    await g.attendreBase(async () => (await mamie.pont('reglages')).fid === 'autre', 'entrée dans l\'autre famille', 40_000);
  } catch (e) { throw new Error(`${e.message}\n${JSON.stringify(await mamie.pont('reglages'))}\n${await diagnostic(mamie)}`); }
  assert.strictEqual(await mamie.pont('perdue'), false, 'déverrouillée');
  assert.strictEqual((await compte(tab.tabletUid)), true, 'l\'ancien compte reste coupé');
  assert.strictEqual((await s.db.collection(`families/${fid}/members`).where('role', '==', 'tablette').get()).size, 0);
  finir(mamie);
});

// 1er janvier, 5e passe : réponse perdue, « Tout couper » touché une 2e fois pendant que la tablette est éteinte.
test('« Tout couper » deux fois sur une tablette éteinte : rallumée, elle se verrouille quand même', { timeout: 300_000, skip }, async () => {
  const { mamie, tab } = await chezElle();
  await mamie.reseau(false);
  const r1 = await volee(tab);
  const r2 = await volee(tab);
  await s.calme();
  assert.strictEqual(r2.ordre, r1.ordre);
  await mamie.rallumer();
  await mamie.reseau(true);
  await verrouilleeEtVide(mamie, tab, 60_000);
  await g.attendreBase(async () => (await fiche(tab)).revocation.suivi === 'done', 'réponse notée sur la fiche', 15_000);
  finir(mamie);
});

test('Retrouvée éteinte, réinstallée par câble dans la MÊME famille avant d\'avoir lu l\'ordre : elle reste en service', { timeout: 300_000, skip }, async () => {
  const { mamie, tab, fid } = await chezElle();
  await mamie.reseau(false);
  await s.appeler('gestionStock', { action: 'modifier', id: tab.fiche, champs: { etat: 'perdue' } }, acteurs.TANGUY);
  await s.appeler('gestionStock', { action: 'modifier', id: tab.fiche, champs: { etat: 'revenue' } }, acteurs.TANGUY);
  await s.calme();
  await s.db.doc('invites/ABCD2345').set({ fid, kind: 'tablette', createdBy: 'x', creeLe: new Date(), expire: new Date(Date.now() + 7 * 86_400_000) });
  await mamie.pont('nouveauCode', 'ABCD2345');
  await mamie.page.waitForTimeout(1000);
  await mamie.reseau(true);
  await g.attendreBase(async () => (await mamie.pont('reglages')).fid === fid, 'de retour dans sa famille', 40_000);
  await mamie.pont('changed');
  await mamie.page.waitForTimeout(6000);
  assert.strictEqual(await mamie.pont('perdue'), false, `pas verrouillée par le vieil ordre\n${await diagnostic(mamie)}`);
  assert.strictEqual((await mamie.pont('reglages')).fid, fid);
  // Ses appels aussi : l'ancien compte des appels est coupé, elle entre avec un neuf.
  await g.attendreBase(async () => {
    const l = (await s.db.collection(`families/${fid}/members`).where('role', '==', 'tablette').get()).docs.map((d) => d.id);
    return l.length === 2 && !l.includes(tab.tabletUid) && !l.includes(tab.callsUid);
  }, 'tablette et appels dans la famille, comptes neufs', 90_000);
  finir(mamie);
});

// 1er janvier, 6e passe : « Verrouiller » puis « Déverrouiller » touchés pendant qu'elle est éteinte. Firestore les rend
// dans l'ordre de leurs noms, tirés au hasard : les noms choisis ici sont le cas où l'ordre s'inverse.
const ordreAdmin = (fid, tab, nom, type, le) => s.db.doc(`families/${fid}/commands/${nom}`)
  .set({ type, target: tab.tabletUid, serie: tab.serie, state: 'pending', createdBy: 'x', createdAt: new Date(le) });

test('Verrouillée puis déverrouillée pendant qu\'elle est éteinte : rallumée, elle marche', { timeout: 300_000, skip }, async () => {
  const { mamie, tab, fid } = await chezElle();
  await mamie.reseau(false);
  await ordreAdmin(fid, tab, 'b', 'verrouiller', Date.now() - 60_000);
  await ordreAdmin(fid, tab, 'a', 'deverrouiller', Date.now() - 30_000);
  await s.db.doc(`families/${fid}`).update({ rev: s.FieldValue.increment(1) });
  await mamie.rallumer();
  await mamie.reseau(true);
  const etats = async () => (await s.db.collection(`families/${fid}/commands`).get()).docs.filter((d) => ['a', 'b'].includes(d.id)).map((d) => d.get('state'));
  await g.attendreBase(async () => (await etats()).every((e) => e === 'done'), 'les deux ordres suivis', 60_000);
  assert.strictEqual(await mamie.pont('perdue'), false, 'le dernier ordre demandé gagne');
  assert.strictEqual((await mamie.pont('reglages')).fid, fid);
  assert.ok(photos(mamie).length > 0, 'photos gardées');
});

test('« Déverrouiller » jamais reçu, puis « Tout couper » : elle reste verrouillée', { timeout: 300_000, skip }, async () => {
  const { mamie, tab, fid } = await chezElle();
  await mamie.reseau(false);
  await ordreAdmin(fid, tab, 'zzzz', 'deverrouiller', Date.now() - 60_000);
  await volee(tab);
  await s.calme();
  await mamie.rallumer();
  await mamie.reseau(true);
  await verrouilleeEtVide(mamie, tab, 60_000);
  assert.strictEqual(await mamie.pont('perdue'), true);
  finir(mamie);
});
