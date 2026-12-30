// Remise à zéro du lancement, sur l'émulateur : l'essai à blanc n'écrit rien, les refus arrêtent tout, et après le
// vrai passage il ne reste que ce qui devait rester. Lancement (depuis functions, après « npm install » dans outils/admin) :
//   npx firebase-tools@14 emulators:exec --only firestore,auth --project demo-papote --config parcours/firebase.json
//     "node --test ../outils/admin/remise-a-zero-lancement.test.js"
const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const lib = require('./sauvegarde-lib');
const { preparer, executer, controlerSauvegarde, compterDocuments } = require('./remise-a-zero-lancement');

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('À lancer sur l\'émulateur (FIRESTORE_EMULATOR_HOST).');
const app = admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-papote' });
const db = getFirestore(app, 'europe');
const auth = admin.auth(app);

async function vider() {
  const projet = process.env.GCLOUD_PROJECT || 'demo-papote';
  for (const url of [
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projet}/databases/europe/documents`,
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${projet}/accounts`,
  ]) {
    const r = await fetch(url, { method: 'DELETE' });
    assert.ok(r.ok, `vidage ${url} : ${r.status}`);
  }
}

function fauxBucket(noms) {
  const fichiers = new Set(noms);
  return {
    fichiers,
    getFiles: async ({ prefix }) => [[...fichiers].filter((n) => n.startsWith(prefix)).map((name) => ({ name }))],
    deleteFiles: async ({ prefix }) => { for (const n of [...fichiers]) if (n.startsWith(prefix)) fichiers.delete(n); },
  };
}

// Une base d'essais comme celle du 27/11 : une famille reliée à T-003, deux commandes, quatre achats, des journaux.
async function remplir() {
  await vider();
  const le = Timestamp.fromMillis(1_792_500_000_000);
  const lot = db.batch();
  const poser = (chemin, donnees) => lot.set(db.doc(chemin), donnees);
  poser('depenses/achatTablette', { date: le, fournisseur: 'Cdiscount', libelle: '1 tablette', montant: 12999, pieces: [{ chemin: 'gestion/depenses/achatTablette/f.pdf' }] });
  poser('depenses/achatSim', { date: le, fournisseur: 'Sosh', libelle: 'Carte SIM', montant: 1000 });
  poser('depenses/achatLot', { date: le, fournisseur: 'eBay', libelle: 'Lot de 10 cartes SIM', montant: 1300, pieces: [{ chemin: 'gestion/depenses/achatLot/c.txt' }] });
  poser('depenses/achatDoublon', { date: le, fournisseur: 'Sosh', libelle: 'Carte SIM (doublon)', montant: 1000 });
  poser('stock/ficheT3', { ref: 'T-003', serieAndroid: 'SERIE3', etat: 'chez-client', depense: 'achatTablette', fid: 'fam1', commande: 'sub_1', tabletUid: 'tab1', callsUid: 'appels1', simId: 'simSosh', jumeleeLe: 5, historique: [] });
  poser('stock/ficheT2', { ref: 'T-002', serieAndroid: 'SERIE2', etat: 'en-stock' });
  poser('sims/simSosh', { operateur: 'Sosh', numero: '0600000000', depense: 'achatSim', tablette: 'ficheT3', statut: 'stock' });
  poser('sims/simLyca', { operateur: 'Lycamobile', depense: 'achatLot', statut: 'stock' });
  poser('accessoires/prise', { nom: 'Prise', quantite: 2, depenses: ['achatLot'] });
  poser('families/fam1', { name: 'Mamie Essai', abonnement: { statut: 'actif' } });
  poser('families/fam1/members/tab1', { role: 'tablette', name: 'Mamie Essai' });
  poser('families/fam1/members/appels1', { role: 'tablette', name: 'Tablette' });
  poser('families/fam1/members/proche1', { role: 'famille', name: 'Julie', email: 'julie@example.com' });
  poser('families/fam1/posts/p1', { texte: 'Coucou' });
  poser('families/fam1/posts/p1/media/photo', { octets: 3 });
  poser('commandes/sub_1', { code: 'ABCD1234', nom: 'Essai', expedition: 'envoyee', fid: 'fam1' });
  poser('commandes/sub_1/journal/j1', { quoi: 'payée' });
  poser('invites/CODE', { fid: 'fam1' });
  poser('pairings/PAIR', { tabletUid: 'tab1', callsUid: 'appels1', fid: 'fam1' });
  poser('alertes/a1', { genre: 'silence' });
  poser('supportQuota/2026-11-01/visiteurs/v1', { n: 1 });
  poser('statistiques/2026-11', { visites: 3 });
  poser('gestion/reglages', { poidsColis: 1500 });
  poser('gestion/compteurs', { tablettes: 3 });
  poser('gestion/courrierVus', { ids: ['<a@b>'] });
  poser('gestion/archives', { mois: { '2026-10': {} } });
  poser('gestion/ventes/pieces/in_1', { type: 'facture' });
  poser('gestion/mystere', { x: 1 });
  poser('config/version', { stable: 171 });
  poser('interne/sauvegarde', { nom: 'papote-x' });
  poser('clesTablettes/empreinte', { serie: 'SERIE3' });
  poser('validation/etat', { f: {} });
  poser('collectionNouvelle/doc', { inconnue: true });
  await lot.commit();
  await auth.createUser({ uid: 'tab1', email: 'tab1@tablette.example.com', password: 'motdepasse-1' });
  await auth.createUser({ uid: 'appels1', email: 'appels1@tablette.example.com', password: 'motdepasse-2' });
  await auth.createUser({ uid: 'anonyme1' });
  await auth.createUser({ uid: 'proche1', email: 'julie@example.com' });
  await auth.createUser({ uid: 'patron', email: 'patron@example.com' });
  await auth.setCustomUserClaims('patron', { admin: true });
  return fauxBucket(['families/fam1/p1.jpg', 'gestion/depenses/achatTablette/f.pdf', 'gestion/depenses/achatLot/c.txt',
    'gestion/ventes/2026/facture-1.pdf', 'gestion/etiquettes/sub_1-aller-1.pdf', 'gestion/archives/2026-10/livre.csv', 'autre/gardé.txt']);
}

const chemins = async () => (await lib.toutLire(db)).map((d) => d.chemin);
const BONS = { tablettes: ['T-003'], garderAchats: ['achatTablette', 'achatSim'] };

test.after(async () => { await app.delete(); });

test('essai à blanc : tout est montré, rien n\'est écrit, ni dans la base, ni dans le stockage, ni dans les comptes', async () => {
  const bucket = await remplir();
  const avant = JSON.stringify(await lib.toutLire(db));
  const plan = await preparer({ db, auth, bucket, ...BONS });
  assert.deepStrictEqual(plan.refus, []);
  assert.strictEqual(JSON.stringify(await lib.toutLire(db)), avant);
  assert.strictEqual(bucket.fichiers.size, 7);
  assert.strictEqual((await auth.listUsers()).users.length, 5);
  const texte = plan.lignes.join('\n');
  assert.match(texte, /\[GARDÉ \].*Cdiscount/);
  assert.match(texte, /\[effacé\].*eBay/);
  assert.match(texte, /\[GARDÉE\] T-003.*déliée.*« preparee »/);
  assert.match(texte, /\[effacée\] T-002/);
  assert.match(plan.avertissements.join('\n'), /collectionNouvelle/);
  assert.match(plan.avertissements.join('\n'), /mystere/);
  assert.strictEqual(plan.fichiers, 5);
});

test('refus : achat ou tablette introuvable, achat d\'une tablette gardée ou de sa carte SIM non gardé', async () => {
  const bucket = await remplir();
  const refus = async (options) => (await preparer({ db, auth, bucket, ...options })).refus.join('\n');
  assert.match(await refus({ tablettes: ['T-003'], garderAchats: ['achatTablette', 'achatSim', 'inconnu'] }), /Achat « inconnu » introuvable/);
  assert.match(await refus({ tablettes: ['T-009'], garderAchats: [] }), /T-009 introuvable/);
  assert.match(await refus({ tablettes: ['T-003'], garderAchats: ['achatSim'] }), /T-003 est gardée mais pas son achat/);
  assert.match(await refus({ tablettes: ['T-003'], garderAchats: ['achatTablette'] }), /carte SIM Sosh.*pas son achat/);
  // Pas de choix d'achats (essai à blanc sans option) : aucun refus à ce stade, la ligne de commande exige l'option avec --oui.
  assert.strictEqual(await refus({ tablettes: ['T-003'], garderAchats: null }), '');
});

test('vrai passage : il reste les achats gardés, T-003 déliée, sa carte SIM, les réglages ; l\'inconnu n\'est pas touché', async () => {
  const bucket = await remplir();
  const plan = await preparer({ db, auth, bucket, ...BONS });
  const releve = await executer({ db, auth, bucket, plan, attente: 0 });
  assert.deepStrictEqual(await chemins(), [
    'clesTablettes/empreinte', 'collectionNouvelle/doc', 'config/version', 'depenses/achatSim', 'depenses/achatTablette',
    'gestion/compteurs', 'gestion/courrierVus', 'gestion/mystere', 'gestion/reglages', 'interne/restauration', 'interne/sauvegarde',
    'sims/simSosh', 'stock/ficheT3', 'validation/etat',
  ]);
  const t3 = (await db.doc('stock/ficheT3').get()).data();
  assert.strictEqual(t3.etat, 'preparee');
  assert.strictEqual(t3.fid, null);
  assert.strictEqual(t3.commande, null);
  assert.strictEqual(t3.tabletUid, null);
  assert.strictEqual(t3.callsUid, null);
  assert.strictEqual(t3.jumeleeLe, undefined);
  assert.strictEqual(t3.ref, 'T-003');
  assert.strictEqual(t3.depense, 'achatTablette');
  assert.strictEqual(t3.simId, 'simSosh');
  assert.strictEqual(t3.historique.at(-1).par, 'remise à zéro du lancement');
  assert.deepStrictEqual([...bucket.fichiers].sort(), ['autre/gardé.txt', 'gestion/depenses/achatTablette/f.pdf']);
  assert.deepStrictEqual((await auth.listUsers()).users.map((u) => u.uid).sort(), ['patron', 'proche1']);
  const drapeau = (await db.doc('interne/restauration').get()).data();
  assert.strictEqual(drapeau.enCours, false);
  assert.ok(drapeau.debut && drapeau.fin);
  assert.ok(releve.documents.includes('depenses/achatLot') && releve.documents.includes('families/*'));
  assert.deepStrictEqual(releve.comptes.sort(), ['anonyme1', 'appels1', 'tab1']);
});

test('« aucun » achat gardé et aucune tablette : tout le stock part, les réglages restent', async () => {
  const bucket = await remplir();
  const plan = await preparer({ db, auth, bucket, tablettes: [], garderAchats: [] });
  assert.deepStrictEqual(plan.refus, []);
  await executer({ db, auth, bucket, plan, attente: 0 });
  const reste = await chemins();
  assert.ok(!reste.some((c) => /^(depenses|stock|sims|accessoires|families|commandes)\//.test(c)), reste.join(' '));
  assert.ok(reste.includes('gestion/reglages') && reste.includes('gestion/compteurs') && reste.includes('config/version'));
});

test('--comptes admin-seul : seul l\'administrateur reste ; sans administrateur, refus', async () => {
  const bucket = await remplir();
  const plan = await preparer({ db, auth, bucket, ...BONS, comptesAdminSeul: true });
  assert.deepStrictEqual(plan.refus, []);
  assert.match(plan.lignes.join('\n'), /\[GARDÉ \] patron@example\.com \(administrateur\)/);
  assert.strictEqual((await auth.listUsers()).users.length, 5);
  await executer({ db, auth, bucket, plan, attente: 0 });
  assert.deepStrictEqual((await auth.listUsers()).users.map((u) => u.uid), ['patron']);
  await remplir();
  await auth.setCustomUserClaims('patron', null);
  const sans = await preparer({ db, auth, bucket, ...BONS, comptesAdminSeul: true });
  assert.match(sans.refus.join('\n'), /aucun compte ne porte le badge administrateur/);
});

test('le drapeau de silence est levé même si l\'effacement plante', async () => {
  const bucket = await remplir();
  const plan = await preparer({ db, auth, bucket, ...BONS });
  bucket.deleteFiles = async () => { throw new Error('stockage en panne'); };
  await assert.rejects(executer({ db, auth, bucket, plan, attente: 0 }), /stockage en panne/);
  assert.strictEqual((await db.doc('interne/restauration').get()).get('enCours'), false);
  // Le stockage passe en premier : rien n'a encore été effacé dans la base ni dans les comptes.
  assert.ok((await chemins()).includes('families/fam1'));
  assert.strictEqual((await auth.listUsers()).users.length, 5);
});

test('sauvegarde exigée : complète, même projet, même base, avec photos, de moins de 6 heures, pas plus petite que la base', async () => {
  const maintenant = Date.parse('2026-12-05T09:00:00Z');
  const bonne = { complete: true, projet: 'papote-famille', base: 'europe', photos: true, le: '2026-12-05T08:30:00Z', documents: { lignes: 3000 } };
  const controle = (entete, documentsBase = 3000) => controlerSauvegarde(entete, { base: 'europe', projet: 'papote-famille', documentsBase, maintenant }).join('\n');
  assert.strictEqual(controle(bonne), '');
  assert.strictEqual(controle(bonne, 3100), '');
  assert.match(controle(null), /pas complète/);
  assert.match(controle({ ...bonne, complete: false }), /pas complète/);
  assert.match(controle({ ...bonne, projet: 'demo' }), /projet « demo »/);
  assert.match(controle({ ...bonne, base: '(default)' }), /base « \(default\) »/);
  assert.match(controle({ ...bonne, photos: false }), /--photos/);
  assert.match(controle({ ...bonne, le: '2026-12-04T08:30:00Z' }), /moins de 6 heures/);
  assert.match(controle({ ...bonne, le: '2026-12-05T10:30:00Z' }), /moins de 6 heures/);
  assert.match(controle(bonne, 4000), /incomplète/);
});

test('compterDocuments compte aussi les sous-collections', async () => {
  await remplir();
  assert.strictEqual(await compterDocuments(db), (await chemins()).length);
});
