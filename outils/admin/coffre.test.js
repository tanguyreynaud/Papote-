// Répétition complète de la copie de secours, sur l'émulateur et des données inventées : la base, les comptes et les
// photos sont déposés dans un faux coffre (functions/coffre.js), tout est effacé, puis récupéré (coffre-recuperer.js)
// et restauré (sauvegarde-lib.js). On compare. Lancement : comme sauvegarde.test.js.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable, Writable } = require('stream');
const admin = require('firebase-admin');
const { getFirestore, Timestamp, GeoPoint } = require('firebase-admin/firestore');
const lib = require('./sauvegarde-lib');
const { lister, recuperer } = require('./coffre-recuperer');
const { copieDeLaNuit } = require('../../functions/coffre');

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('À lancer sur l\'émulateur (FIRESTORE_EMULATOR_HOST).');
const projet = process.env.GCLOUD_PROJECT || 'demo-papote';
const app = admin.initializeApp({ projectId: projet }, 'coffre');
const db = getFirestore(app, 'europe');
const auth = admin.auth(app);
test.after(async () => { await app.delete(); });

const md5 = (b) => crypto.createHash('md5').update(b).digest('base64');
const erreur = (code, message) => Object.assign(new Error(message), { code });

async function vider() {
  for (const url of [
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projet}/databases/europe/documents`,
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${projet}/accounts`,
  ]) assert.ok((await fetch(url, { method: 'DELETE' })).ok);
}

// Faux stockage. « depotSeul » : comme le vrai coffre vu de Papote, tout sauf créer un nouvel objet est refusé.
let generation = 1000;
function fauxBucket({ depotSeul = false, objets = new Map() } = {}) {
  const creer = (name, contenu, o) => {
    if (depotSeul && objets.has(name)) throw erreur(412, 'conditionNotMet');
    objets.set(name, { contenu, metadata: { generation: String(generation += 1), md5Hash: md5(contenu), size: String(contenu.length), timeCreated: new Date(o.cree || Date.now()).toISOString(), contentType: o.contentType, storageClass: o.storageClass, metadata: o.metadata } });
  };
  const lire = (name) => {
    if (depotSeul) throw erreur(403, 'storage.objects.get');
    if (!objets.has(name)) throw erreur(404, 'No such object');
    return objets.get(name).contenu;
  };
  const b = {
    objets,
    poser: (name, contenu, o = {}) => creer(name, contenu, o),
    file: (name) => ({
      name, bucket: b,
      get metadata() { return objets.get(name).metadata; },
      createWriteStream(o) {
        assert.strictEqual(o.preconditionOpts.ifGenerationMatch, 0);
        const m = [];
        return new Writable({ write(c, _, ok) { m.push(c); ok(); }, final(ok) { try { creer(name, Buffer.concat(m), { ...o, storageClass: o.metadata.storageClass, metadata: undefined }); ok(); } catch (e) { ok(e); } } });
      },
      async save(c, o) { creer(name, Buffer.from(c), { ...o, storageClass: o.metadata.storageClass, metadata: undefined }); },
      async copy(vers, o) { assert.strictEqual(o.preconditionOpts.ifGenerationMatch, 0); vers.bucket.poser(vers.name, objets.get(name).contenu, o); },
      async download() { return [lire(name)]; },
      createReadStream: () => Readable.from([lire(name)]),
    }),
    async getFiles({ prefix = '' } = {}) {
      if (depotSeul) throw erreur(403, 'storage.objects.list');
      return [[...objets.keys()].filter((n) => n.startsWith(prefix)).map((n) => b.file(n))];
    },
    async upload(local, { destination, contentType, metadata }) { creer(destination, fs.readFileSync(local), { contentType, metadata: metadata && metadata.metadata }); },
  };
  return b;
}

const TABLETTE = 'tablette-appels-essai@tablettes.papote-famille.web.app';
const PHRASE = 'une phrase pour les essais';
const HACHAGE = { algorithm: 'SCRYPT', base64_signer_key: 'Y2xl', base64_salt_separator: 'Bw==', rounds: 8, mem_cost: 14 };

test('copie de la nuit → tout effacer → récupérer → restaurer : tout revient à l\'identique', async () => {
  await vider();
  await db.doc('families/fam1').set({
    name: 'Mamie Essai', createdAt: Timestamp.fromMillis(1_761_800_000_123), fin: new Timestamp(1_761_800_000, 123_456_000), avant70: Timestamp.fromMillis(-1500),
    nombre: 3, virgule: 6.5, entierLong: 1_761_800_000_123, negatif: -4, rien: null, faux: false, vide: '', listeVide: [], carteVide: {},
    lieu: new GeoPoint(44.9369, 0), createur: db.doc('families/fam1/members/julie'), photo: Buffer.from([1, 2, 3, 250]),
    tags: ['a', { b: Timestamp.fromMillis(5), c: [1] }], '@type': 'piège', carte: { '@type': 'x', 'clé avec espace': 1 }, accents: 'Bisous ❤️ « été »',
  });
  await db.doc('families/fam1/members/julie').set({});
  await db.doc('families/fam1/members/absent/private/push').set({ jeton: 'abc' }); // parent absent
  await db.doc('gestion/reponses/pieces/p1').set({ montant: 12 }); // parent absent
  await db.doc('families/fam1/posts/p1/media/image').set({ data: Buffer.alloc(700_000, 7) });
  await db.doc('interne/sauvegarde').set({ nom: 'du dimanche' });
  for (let i = 0; i < 230; i += 1) await db.doc(`stock/t${i}`).set({ i });
  await auth.createUser({ uid: 'julie', email: 'julie@exemple.fr', displayName: 'Julie', emailVerified: true });
  await auth.createUser({ uid: 'tab1', email: TABLETTE, password: 'motdepasse-au-hasard' });

  const bucket = fauxBucket();
  const meta = { firebaseStorageDownloadTokens: 'jeton-du-lien' };
  bucket.poser('families/fam1/posts/a b.jpg', Buffer.alloc(5000, 1), { contentType: 'image/jpeg', metadata: meta });
  bucket.poser('gestion/ventes/2026/F-1.pdf', Buffer.from('facture'), { contentType: 'application/pdf' });
  const coffre = fauxBucket({ depotSeul: true });
  const nuit = (maintenant) => copieDeLaNuit({
    db, auth, bucket, coffre, projet, base: 'europe', jeton: async () => 'owner', maintenant, page: 100, recul: 0, hachage: async () => HACHAGE, logger: { info() {}, warn() {} },
  });

  const avant = await lib.toutLire(db);
  assert.strictEqual(avant.length, 236);
  assert.ok(avant.some((d) => d.chemin === 'gestion/reponses/pieces/p1'), 'la sauvegarde du dimanche voit aussi les documents sous un parent absent');
  const t1 = Date.now();
  const b1 = await nuit(t1);
  assert.deepStrictEqual([b1.documents, b1.comptes, b1.fichiers, b1.copies, b1.restants, b1.sansMotDePasse], [236, 2, 2, 2, 0, 0]);
  assert.strictEqual((await db.doc('interne/sauvegarde').get()).get('nom'), 'du dimanche', 'le relevé du dimanche reste');

  // Écrit APRÈS l'instant de la copie : n'y est pas (image d'un seul instant). Et une 2e nuit ne recopie que le nouveau.
  bucket.poser('families/fam1/posts/b.mp4', Buffer.alloc(9000, 2), { contentType: 'video/mp4', metadata: meta });
  await db.doc('stock/plus-tard').set({ i: 1 });
  await new Promise((ok) => setTimeout(ok, 1100));
  const b2 = await nuit(Date.now());
  assert.strictEqual(b2.copies, 1);

  const lisible = fauxBucket({ objets: coffre.objets });
  assert.strictEqual((await lister(lisible)).length, 2);
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'papote-coffre-'));
  const r = await recuperer({ coffre: lisible, copie: b1.nom, dossier, phrase: PHRASE });
  assert.deepStrictEqual([r.fichiers, r.manquants, r.acces], [2, [], 1]);
  assert.ok(!fs.readdirSync(r.dossier).includes('mots-de-passe.jsonl'), 'jamais en clair sur le disque');

  await vider();
  const vide = fauxBucket();
  const sauvegarde = await lib.lireSauvegarde(r.dossier);
  const fait = await lib.restaurer({ attenteDebut: 0, attenteFin: 0, db, auth, sauvegarde, phrase: PHRASE });
  assert.deepStrictEqual([fait.comptes, fait.avecMotDePasse, fait.sansMotDePasse], [2, 1, 0]);
  const sansInterne = (l) => l.filter((d) => !d.chemin.startsWith('interne/'));
  assert.deepStrictEqual(sansInterne(await lib.toutLire(db)), sansInterne(avant));
  assert.strictEqual((await auth.getUser('julie')).displayName, 'Julie');
  assert.strictEqual((await lib.restaurerFichiers({ bucket: vide, dossier: sauvegarde.dossierFichiers })).remis, 2);
  const photo = vide.objets.get('families/fam1/posts/a b.jpg');
  assert.ok(photo.contenu.equals(Buffer.alloc(5000, 1)));
  assert.deepStrictEqual([photo.metadata.contentType, photo.metadata.metadata], ['image/jpeg', meta], 'le lien enregistré dans la base s\'ouvre encore');

  // Une photo absente du coffre est dite, pas passée sous silence.
  for (const n of [...coffre.objets.keys()]) if (n.includes('a b.jpg')) coffre.objets.delete(n);
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'papote-coffre-'));
  assert.deepStrictEqual((await recuperer({ coffre: lisible, dossier: d2 })).manquants, ['families/fam1/posts/a b.jpg']);
  await assert.rejects(recuperer({ coffre: lisible, copie: 'papote-2020-01-01-00-00-00', dossier: d2 }), /introuvable/);
  fs.rmSync(dossier, { recursive: true }); fs.rmSync(d2, { recursive: true });
});

test('une nuit coupée ne compte pas : pas d\'entete.json, l\'échec est noté, la nuit suivante repart', async () => {
  const bucket = fauxBucket();
  const coffre = fauxBucket({ depotSeul: true });
  const options = { db, auth, bucket, coffre, projet, base: 'europe', jeton: async () => 'owner', logger: { info() {}, warn() {} }, hachage: async () => HACHAGE, recul: 0 };
  await assert.rejects(copieDeLaNuit({ ...options, bucket: { getFiles: async () => { throw new Error('stockage en panne'); } }, maintenant: Date.now() }), /en panne/);
  assert.strictEqual((await lister(fauxBucket({ objets: coffre.objets }))).length, 0);
  assert.match((await db.doc('interne/sauvegarde').get()).get('coffre').erreur, /en panne/);
  await new Promise((ok) => setTimeout(ok, 1100));
  await copieDeLaNuit({ ...options, maintenant: Date.now() });
  const c = (await db.doc('interne/sauvegarde').get()).get('coffre');
  assert.strictEqual(c.erreur, undefined);
  assert.ok(c.derniereReussie);
});
