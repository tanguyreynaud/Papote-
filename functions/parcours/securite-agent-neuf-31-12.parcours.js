// Passe sécurité du 31/12 par un agent neuf : ce que pouvaient encore faire une personne retirée de l'admin, un proche
// retiré de la famille, un inconnu sur le site et un proche fâché avec une appli modifiée.

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');

brancher();

const REFUS = /ne comprend pas/;
const appel = (nom, data, auth) => s.enFonction(nom, () => s.fonctions[nom].run({ data, auth, rawRequest: { headers: {} } }));

async function famille() {
  const julie = await s.compte('Julie', `julie-${Date.now()}@exemple.fr`);
  const paul = await s.compte('Paul', `paul-${Date.now()}@exemple.fr`);
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await a.rejoindre(paul, fid);
  await s.calme();
  return { fid, julie, paul, fam: s.db.doc(`families/${fid}`) };
}

test('personne retirée de l\'admin : son ancien badge n\'inscrit plus son téléphone, n\'écrit plus aux clients, ne lit plus rien', async () => {
  const lea = await s.compte('Lea', 'lea.admin@exemple.fr');
  const auth = { uid: lea.uid, token: { email: lea.email, email_verified: true, admin: true, espaces: ['exploitation', 'stock', 'compta'], responsable: true } };
  await s.appeler('adminPersonnes', { action: 'ajouter', prenom: 'Léa', email: lea.email, responsable: true }, a.TANGUY);
  assert.ok((await appel('gestionNotifAdmin', { action: 'ajouter', jeton: 'jeton-lea' }, auth)).ok, 'en poste : ça marche');
  await s.appeler('adminPersonnes', { action: 'retirer', email: lea.email }, a.TANGUY);
  const echappes = [];
  for (const [nom, data] of [
    ['gestionNotifAdmin', { action: 'ajouter', jeton: 'jeton-lea' }],
    ['gestionCampagne', { objet: 'Bonjour', message: 'Texte', test: true }],
    ['gestionConsentement', { email: 'rose@exemple.fr', consentement: true }],
    ['gestionDemo', { action: 'etat' }],
    ['gestionClients', {}],
    ['gestionDonnees', {}],
    ['jetonInstallation', {}],
    ['iaAdmin', { question: 'Combien de clients ?' }],
    ['tabletteVolee', {}],
  ]) {
    const r = await appel(nom, data, auth).then(() => 'passé', (e) => (REFUS.test(e.message) ? 'refusé' : e.message));
    if (r !== 'refusé') echappes.push(`${nom} : ${r}`);
  }
  assert.deepStrictEqual(echappes, []);
  assert.strictEqual((await s.db.collection('adminPush').doc(lea.uid).get()).exists, false);
  assert.ok((await s.appeler('gestionDonnees', {}, a.TANGUY)), 'le propriétaire, sans fiche, passe toujours');
});

test('responsable retiré : l\'invitation qu\'il s\'était préparée à une 2e adresse part avec lui', async () => {
  const f = await famille();
  await f.fam.update({ admins: [f.paul.uid] });
  const avant = new Date(Date.now() - 60000);
  const inv = (email) => f.fam.collection('invitations').doc(email);
  const poser = (email, plus = {}) => inv(email).set({ email, fid: f.fid, familyName: 'Mamie Emma', invitedBy: 'Paul', createdAt: avant, ...plus });
  await poser('paul.cache@exemple.fr'); // écrite directement par son appli, sans passer par le serveur
  await poser('cousin.paul@exemple.fr', { par: f.paul.uid });
  await poser('tante.julie@exemple.fr', { par: f.julie.uid });
  await poser('payeur@exemple.fr', { preparee: true });
  await f.fam.collection('members').doc(f.paul.uid).delete();
  await s.calme();
  const reste = (await f.fam.collection('invitations').get()).docs.map((d) => d.id).sort();
  assert.deepStrictEqual(reste, ['payeur@exemple.fr', 'tante.julie@exemple.fr']);
});

test('inviterParEmail note qui invite', async () => {
  const f = await famille();
  const email = 'cousine@exemple.fr';
  const ref = f.fam.collection('invitations').doc(email);
  await ref.set({ email, fid: f.fid, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: new Date() });
  await s.appeler('inviterParEmail', { fid: f.fid, email }, f.julie);
  assert.strictEqual((await ref.get()).get('par'), f.julie.uid);
});

test('« Être prévenu » rempli par un autre : ne redonne pas l\'accord d\'une personne désinscrite, ne change pas son numéro', async () => {
  const email = 'desinscrite@exemple.fr';
  await s.requete('listeAttente', { corps: { email, accord: true, prenom: 'Rose', telephone: '06 11 22 33 44' }, depuis: '192.0.2.1' });
  await s.calme();
  const ref = (await s.db.collection('contacts').where('email', '==', email).get()).docs[0].ref;
  await ref.update({ consentement: false, desinscritLe: Date.now() });
  await s.requete('listeAttente', { corps: { email, accord: true, prenom: 'Moqueur', telephone: '06 99 88 77 66' }, depuis: '192.0.2.2' });
  await s.calme();
  const c = (await ref.get()).data();
  assert.strictEqual(c.consentement, false);
  assert.strictEqual(c.telephone.replace(/ /g, ''), '0611223344');
  assert.strictEqual(c.prenom, 'Rose');
  assert.strictEqual(c.listeAttente, true, 'elle est bien prévenue du retour des tablettes');
});

test('envoi en trop qui nomme la photo d\'un autre : la photo de l\'autre reste', async () => {
  const f = await famille();
  const poubelle = admin.storage().bucket();
  const { file } = poubelle;
  poubelle.file = (nom) => ({ ...file(nom), getMetadata: async () => [{ metadata: { auteur: /julie/.test(nom) ? f.julie.uid : f.paul.uid } }] });
  try {
    const envoi = (storagePath) => ({ type: 'video', text: '', image: null, authorUid: f.paul.uid, authorName: 'Paul', createdAt: new Date(), seenAt: null, hearts: 0, storagePath });
    const lot = s.db.batch();
    for (let i = 0; i < 200; i++) lot.set(f.fam.collection('posts').doc(`v${i}`), envoi(null));
    await lot.commit();
    await s.calme();
    await f.fam.collection('posts').doc('piege').set(envoi(`families/${f.fid}/media/photo-de-julie.jpg`));
    await s.calme();
    await f.fam.collection('posts').doc('sien').set(envoi(`families/${f.fid}/media/video-de-paul.mp4`));
    await s.calme();
    assert.ok(s.fichiersEffaces.includes(`families/${f.fid}/media/video-de-paul.mp4`), 'le sien est effacé');
    assert.ok(!s.fichiersEffaces.includes(`families/${f.fid}/media/photo-de-julie.jpg`), 'celle de Julie reste');
  } finally { poubelle.file = file; }
});
