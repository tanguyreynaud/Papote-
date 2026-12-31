// Données privées de chaque famille (passe sécurité du 04/12), prouvées sur l'émulateur avec les vraies règles
// (firestore.rules, storage-eu.rules). Rien ne touche la vraie base.
//
// Ce fichier pose une famille complète (Emma) avec un document de chaque sorte, puis fait essayer TOUT à chacun de
// ceux qui n'ont rien à y faire : une autre famille (responsable et tablette), un proche en attente, un inconnu au
// compte vérifié, un compte anonyme, un compte à mot de passe qui se dit « julie@exemple.fr » sans l'avoir prouvé,
// quelqu'un de non connecté, et un ancien responsable retiré de la famille. Chaque lecture, liste, écriture,
// modification et suppression doit être refusée.
//
// Un témoin d'abord : les MÊMES écritures passent pour un vrai membre. Sans lui, un refus pourrait venir d'une
// faute de forme dans l'essai, et non du cloisonnement.
// Lancer : « npm test » dans tests/regles.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const {
  doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, collection, collectionGroup, query, where, onSnapshot,
  writeBatch, serverTimestamp, Timestamp, setLogLevel,
} = require('firebase/firestore');
const { ref, uploadString, getBytes, deleteObject, listAll, getMetadata } = require('firebase/storage');
const { badgeDe } = require('./badge');

setLogLevel('silent');

const FID = 'famille-emma';
const FID2 = 'famille-rose';
const CODE = 'ABCD2345';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
let env;

const GOOGLE = (uid) => ({ email: `${uid}@exemple.fr`, email_verified: true, firebase: { sign_in_provider: 'google.com' } });
const seau = (ctx) => ctx.storage('gs://demo-papote.appspot.com');

// Ceux qui n'ont rien à faire chez Emma. ctx() : le compte tel que les règles le voient.
const INTRUS = {
  'Ève, responsable d\'une autre famille': { uid: 'eve', ctx: (stk) => env.authenticatedContext('eve', { ...GOOGLE('eve'), stk }) },
  'la tablette d\'une autre famille': { uid: 'tab2', ctx: () => env.authenticatedContext('tab2', { email: 'tablette-x@tablette.papote', email_verified: false, firebase: { sign_in_provider: 'password' } }) },
  'Marc, proche en attente (pas encore accepté)': { uid: 'marc', ctx: (stk) => env.authenticatedContext('marc', { ...GOOGLE('marc'), stk }), enAttente: true },
  'un inconnu au compte vérifié': { uid: 'inconnu', ctx: (stk) => env.authenticatedContext('inconnu', { ...GOOGLE('inconnu'), stk }) },
  'un compte anonyme': { uid: 'anonyme', ctx: () => env.authenticatedContext('anonyme', { firebase: { sign_in_provider: 'anonymous' } }) },
  // Compte ouvert avec un mot de passe à l'adresse de Julie, jamais vérifiée : il ne doit rien obtenir d'elle.
  'un compte à mot de passe qui se dit julie@exemple.fr': { uid: 'faux-julie', ctx: () => env.authenticatedContext('faux-julie', { email: 'julie@exemple.fr', email_verified: false, firebase: { sign_in_provider: 'password' } }) },
  // Faux badge admin : seul « admin: true » (vrai/faux) compte, posé par Papote sur le compte de Tanguy.
  'un compte au faux badge admin': { uid: 'faux-admin', ctx: () => env.authenticatedContext('faux-admin', { ...GOOGLE('faux-admin'), admin: 'true', role: 'admin' }) },
  'quelqu\'un de non connecté': { uid: 'personne', ctx: () => env.unauthenticatedContext() },
  // Paul était responsable ; Julie l'a retiré. Son nom traîne encore dans la liste des responsables.
  'Paul, ancien responsable retiré de la famille': { uid: 'paul', ctx: (stk) => env.authenticatedContext('paul', { ...GOOGLE('paul'), stk }), retire: true },
};

// ---------- Les écritures d'un membre (bien formées : acceptées pour un membre, voir le témoin) ----------
const envoi = (uid) => ({ type: 'message', text: 'Coucou', authorUid: uid, authorName: uid, createdAt: serverTimestamp(), seenAt: null, hearts: 0, image: null });
const rappel = (uid) => ({ title: 'Médecin', kind: 'rdv', time: '10:00', repeat: 'once', date: '2026-12-20', createdBy: uid, auteur: uid, createdAt: serverTimestamp() });
const anniversaire = (uid) => ({ name: 'Léa', day: 1, month: 2, year: null, createdBy: uid, auteur: uid, createdAt: serverTimestamp() });
// callerName : le prénom des fiches posées plus bas (leur uid), sinon les règles diraient non pour cette seule raison.
const appel = (uid) => ({ callerUid: uid, callerName: uid, calleeUid: 'tab', calleeName: 'Mamie', state: 'ringing', createdAt: serverTimestamp() });
const ordre = (uid) => ({ type: 'restart', target: 'tab', createdBy: uid, createdAt: serverTimestamp(), state: 'pending' });
const invitation = (email) => ({ email, fid: FID, familyName: 'Mamie Emma', invitedBy: 'X', createdAt: serverTimestamp() });
const fiche = (uid, extra = {}) => ({ name: 'X', role: 'famille', code: CODE, uid, email: `${uid}@exemple.fr`, joinedAt: serverTimestamp(), ...extra });

// Tout ce qu'on peut écrire dans une famille, au nom de `uid`. Chaque entrée : [ce que c'est, () => promesse].
function ecritures(db, uid) {
  const f = `families/${FID}`;
  return [
    ['envoyer un message', () => setDoc(doc(db, `${f}/posts/n-${uid}`), envoi(uid))],
    ['créer un rappel', () => setDoc(doc(db, `${f}/reminders/n-${uid}`), rappel(uid))],
    ['créer un anniversaire', () => setDoc(doc(db, `${f}/birthdays/n-${uid}`), anniversaire(uid))],
    ['appeler la tablette', () => setDoc(doc(db, `${f}/calls/n-${uid}`), appel(uid))],
    ['ajouter une adresse réseau à un appel', () => setDoc(doc(db, `${f}/calls/c1/callerCandidates/n-${uid}`), { candidate: 'x' })],
    ['noter un rappel « c\'est fait »', () => updateDoc(doc(db, `${f}/reminders/r1`), { lastAck: '2026-12-04' })],
    ['changer l\'état d\'un appel', () => updateDoc(doc(db, `${f}/calls/c3`), { state: 'ended', endedAt: serverTimestamp() })],
    ['effacer un rappel', () => deleteDoc(doc(db, `${f}/reminders/r2`))],
    ['effacer un anniversaire', () => deleteDoc(doc(db, `${f}/birthdays/b2`))],
    ['prévenir la tablette (marqueur rev)', () => updateDoc(doc(db, f), { rev: 7 })],
  ];
}
// Ce que seul un responsable peut faire.
function ecrituresResponsable(db, uid) {
  const f = `families/${FID}`;
  return [
    ['inviter par e-mail', () => setDoc(doc(db, `${f}/invitations/ami-${uid}@exemple.fr`), invitation(`ami-${uid}@exemple.fr`))],
    ['accepter le proche en attente', () => updateDoc(doc(db, `${f}/members/marc2`), { status: 'active' })],
    ['retirer un proche', () => deleteDoc(doc(db, `${f}/members/lea2`))],
    ['renommer la tablette', () => updateDoc(doc(db, f), { name: 'Mamie Rosette' })],
    ['désigner un responsable', () => updateDoc(doc(db, f), { admins: ['paul', uid] })],
    ['régler la veille', () => updateDoc(doc(db, f), { veille: { active: true, de: 21, a: 7 }, rev: 8 })],
    ['envoyer un ordre à la tablette', () => setDoc(doc(db, `${f}/commands/n-${uid}`), ordre(uid))],
    ['effacer l\'envoi de quelqu\'un d\'autre', () => deleteDoc(doc(db, `${f}/posts/p2`))],
    ['effacer un appel', () => deleteDoc(doc(db, `${f}/calls/c2`))],
    ['effacer une invitation', () => deleteDoc(doc(db, `${f}/invitations/cousin@exemple.fr`))],
    ['donner le droit d\'appeler', () => updateDoc(doc(db, `${f}/members/lea`), { canCall: true })],
  ];
}

// Tous les documents d'Emma (un de chaque sorte) et toutes ses listes.
const DOCS = [
  '', '/members/julie', '/members/lea', '/members/tab', '/members/marc', '/members/julie/private/push',
  '/invitations/cousin@exemple.fr', '/posts/p1', '/posts/p1/media/image', '/compteurs/jour', '/reminders/r1',
  '/birthdays/b1', '/commands/o1', '/commands/o1/secret/wifi', '/logs/tab', '/calls/c1', '/calls/c1/callerCandidates/k1',
].map((s) => `families/${FID}${s}`);
const LISTES = [
  '/members', '/members/julie/private', '/invitations', '/posts', '/posts/p1/media', '/compteurs', '/reminders',
  '/birthdays', '/commands', '/commands/o1/secret', '/logs', '/calls', '/calls/c1/callerCandidates',
].map((s) => `families/${FID}${s}`);
// Collections du serveur (commandes, stock, cartes SIM, limites et codes de connexion, chat, clients…) : aucune appli.
const SERVEUR = ['commandes/sub_1', 'stock/t1', 'sims/s1', 'limites/code-connexion-abc', 'limites/connexion-total', 'contacts/c1',
  'paniers/p1', 'supportDemandes/d1', 'supportSansReponse/x1', 'incidentsAppels/i1', 'installations/jeton1',
  'clesTablettes/e1', 'validation/v1', 'depenses/d1', 'declarations/d1'];

async function poser() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const f = `families/${FID}`;
    const membre = (uid, extra = {}) => ({ name: uid, role: 'famille', code: CODE, uid, email: `${uid}@exemple.fr`, status: 'active', ...extra });
    await setDoc(doc(db, f), { name: 'Mamie Emma', code: CODE, createdBy: 'julie', admins: ['paul'], abonnement: { statut: 'actif' }, nbProches: 3, installation: { etape: 'fini' } });
    await setDoc(doc(db, `invites/${CODE}`), { fid: FID, createdBy: 'julie' });
    await setDoc(doc(db, `${f}/members/julie`), membre('julie'));
    await setDoc(doc(db, `${f}/members/lea`), membre('lea'));
    await setDoc(doc(db, `${f}/members/lea2`), membre('lea2'));
    await setDoc(doc(db, `${f}/members/tab`), { name: 'Tablette', role: 'tablette', pairing: 'QRST6789' });
    await setDoc(doc(db, `${f}/members/marc`), membre('marc', { status: 'pending' }));
    await setDoc(doc(db, `${f}/members/marc2`), membre('marc2', { status: 'pending' }));
    await setDoc(doc(db, `${f}/members/julie/private/push`), { tokens: ['jeton-du-telephone-de-julie'] });
    await setDoc(doc(db, `${f}/invitations/cousin@exemple.fr`), { email: 'cousin@exemple.fr', fid: FID, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: Timestamp.now() });
    for (const p of ['p1', 'p2']) {
      await setDoc(doc(db, `${f}/posts/${p}`), { type: 'photo', text: 'Les vacances', authorUid: 'julie', authorName: 'Julie', createdAt: Timestamp.now(), seenAt: null, hearts: 0, image: null, imageUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/a.png?alt=media&token=secret' });
    }
    await setDoc(doc(db, `${f}/posts/p1/media/image`), { data: 'photo en taille réelle' });
    await setDoc(doc(db, `${f}/posts/de-paul`), { type: 'message', text: 'Bonjour Mamie', authorUid: 'paul', authorName: 'Paul', createdAt: Timestamp.now(), seenAt: null, hearts: 0, image: null });
    await setDoc(doc(db, `${f}/posts/de-paul/media/image`), { data: 'photo de Paul' });
    await setDoc(doc(db, `${f}/compteurs/jour`), { messages: 3 });
    // r2 et b2 ajoutés par Léa : elle peut les effacer (droits du 16/12 : l'auteur ou un responsable).
    for (const r of ['r1', 'r2']) await setDoc(doc(db, `${f}/reminders/${r}`), { title: 'Cardiologue', kind: 'rdv', time: '10:00', repeat: 'once', date: '2026-12-20', createdBy: 'julie', auteur: r === 'r2' ? 'lea' : 'julie', createdAt: Timestamp.now() });
    for (const b of ['b1', 'b2']) await setDoc(doc(db, `${f}/birthdays/${b}`), { name: 'Léa', day: 3, month: 5, year: 2015, createdBy: 'julie', auteur: b === 'b2' ? 'lea' : 'julie', createdAt: Timestamp.now() });
    await setDoc(doc(db, `${f}/commands/o1`), { type: 'wifi', target: 'tab', createdBy: 'julie', createdAt: Timestamp.now(), state: 'pending', ssid: 'Livebox', security: 'wpa2' });
    await setDoc(doc(db, `${f}/commands/o1/secret/wifi`), { password: 'motdepasse-wifi', createdBy: 'julie', expireAt: Timestamp.fromMillis(Date.now() + 3600_000) });
    await setDoc(doc(db, `${f}/logs/tab`), { lines: 'journal', updatedAt: Timestamp.now() });
    for (const c of ['c1', 'c2']) await setDoc(doc(db, `${f}/calls/${c}`), { callerUid: 'julie', callerName: 'Julie', calleeUid: 'tab', calleeName: 'Mamie', state: 'ringing', createdAt: Timestamp.now() });
    // La tablette appelle toute la famille : n'importe quel proche peut répondre ou refuser.
    await setDoc(doc(db, `${f}/calls/c3`), { callerUid: 'tab', callerName: 'Mamie', calleeUid: null, calleeName: 'la famille', state: 'ringing', createdAt: Timestamp.now() });
    await setDoc(doc(db, `${f}/calls/c1/callerCandidates/k1`), { candidate: 'adresse réseau de Julie' });
    // L'autre famille (Rose) : Ève responsable, sa tablette.
    await setDoc(doc(db, `families/${FID2}`), { name: 'Mamie Rose', code: 'WXYZ6789', createdBy: 'eve', abonnement: { statut: 'actif' }, nbProches: 1 });
    await setDoc(doc(db, `families/${FID2}/members/eve`), membre('eve', { code: 'WXYZ6789' }));
    await setDoc(doc(db, `families/${FID2}/members/tab2`), { name: 'Tablette', role: 'tablette' });
    // Collections du serveur.
    for (const p of SERVEUR) await setDoc(doc(db, p), { email: 'client@exemple.fr', h: 'empreinte', secret: 'x' });
    await setDoc(doc(db, 'config/base'), { database: 'europe' });
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await uploadString(ref(seau(ctx), `families/${FID}/media/a.png`), PNG, 'data_url', { contentType: 'image/png', customMetadata: { auteur: 'julie' } });
    await uploadString(ref(seau(ctx), `families/${FID}/media/de-paul.png`), PNG, 'data_url', { contentType: 'image/png', customMetadata: { auteur: 'paul' } });
  });
}
// Paul, responsable désigné et membre actif (avant son retrait).
const poserPaul = () => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), {
  name: 'paul', role: 'famille', code: CODE, uid: 'paul', email: 'paul@exemple.fr', status: 'active',
}));

// Refus attendu, avec le nom de ce qui a été tenté si jamais ça passe.
async function refuse(promesse, quoi) {
  try { await assertFails(promesse); } catch (e) { assert.fail(`AURAIT DÛ ÊTRE REFUSÉ : ${quoi}`); }
}
async function accepte(promesse, quoi) {
  try { return await assertSucceeds(promesse); } catch (e) { return assert.fail(`aurait dû passer : ${quoi} (${e.code || e.message})`); }
}

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-papote',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8') },
    storage: { rules: fs.readFileSync(path.join(__dirname, '../../storage-eu.rules'), 'utf8').replace(/\/databases\/europe\//g, '/databases/(default)/') },
  });
});
test.after(() => env.cleanup());
test.beforeEach(async () => { await env.clearFirestore(); await env.clearStorage(); await poser(); });

// ---------- Témoin ----------

test('témoin : les mêmes gestes passent pour un vrai membre (Léa, proche) et pour une responsable (Julie)', async () => {
  const lea = env.authenticatedContext('lea', { ...GOOGLE('lea'), stk: await badgeDe(env, 'lea') });
  for (const chemin of DOCS.filter((d) => !/private|invitations|commands|logs|members\/marc/.test(d))) {
    await accepte(getDoc(doc(lea.firestore(), chemin)), `Léa lit ${chemin}`);
  }
  // « C'est fait » : la tablette seule (relecture du 24/12), pas un proche à sa place.
  const estFait = ([quoi]) => quoi.startsWith('noter un rappel');
  for (const [quoi, faire] of ecritures(lea.firestore(), 'lea').filter((e) => !estFait(e))) await accepte(faire(), `Léa : ${quoi}`);
  await accepte(getBytes(ref(seau(lea), `families/${FID}/media/a.png`)), 'Léa voit la photo');
  await accepte(uploadString(ref(seau(lea), `families/${FID}/media/lea.png`), PNG, 'data_url', { contentType: 'image/png', customMetadata: { auteur: 'lea' } }), 'Léa dépose une photo');
  const julie = env.authenticatedContext('julie', GOOGLE('julie'));
  for (const chemin of DOCS.filter((d) => !/secret|logs/.test(d))) await accepte(getDoc(doc(julie.firestore(), chemin)), `Julie lit ${chemin}`);
  // Le journal de la tablette (lignes techniques) est pour Papote seulement, même pas pour la responsable (Tanguy, 08/12).
  await refuse(getDoc(doc(julie.firestore(), `families/${FID}/logs/tab`)), 'Julie lit le journal de la tablette');
  for (const [quoi, faire] of ecrituresResponsable(julie.firestore(), 'julie')) await accepte(faire(), `Julie : ${quoi}`);
});

// ---------- 1. Aucune famille ne lit ni n'écrit les données d'une autre ----------

for (const [nom, intrus] of Object.entries(INTRUS)) {
  test(`cloisonnement : ${nom} ne lit rien, ne liste rien, n'écrit rien chez Emma (base et photos)`, async () => {
    if (intrus.retire) {
      // Retiré par Julie, avec les vraies règles : c'est le geste « Retirer de la famille » de l'appli.
      await poserPaul();
      await accepte(deleteDoc(doc(env.authenticatedContext('julie', GOOGLE('julie')).firestore(), `families/${FID}/members/paul`)), 'Julie retire Paul');
    }
    // Chacun avec le badge « stockage » que le serveur lui donnerait (aucune famille d'Emma pour un intrus).
    const ctx = intrus.ctx(await badgeDe(env, intrus.uid));
    const db = ctx.firestore();
    const uid = intrus.uid;
    const f = `families/${FID}`;
    // Lectures, une par une. Seule exception : le proche en attente relit SA fiche (pour savoir qu'il attend).
    for (const chemin of DOCS) {
      if (intrus.enAttente && chemin === `${f}/members/${uid}`) { await accepte(getDoc(doc(db, chemin)), 'sa propre fiche en attente'); continue; }
      await refuse(getDoc(doc(db, chemin)), `${nom} lit ${chemin}`);
    }
    for (const chemin of LISTES) await refuse(getDocs(collection(db, chemin)), `${nom} liste ${chemin}`);
    // Requêtes qui traversent toutes les familles.
    await refuse(getDocs(collection(db, 'families')), 'lister les familles');
    await refuse(getDocs(collection(db, 'invites')), 'lister les codes famille');
    await refuse(getDocs(query(collection(db, 'invites'), where('fid', '==', FID))), 'retrouver le code d\'Emma');
    for (const groupe of ['members', 'posts', 'media', 'reminders', 'birthdays', 'calls', 'commands', 'invitations', 'private', 'logs', 'secret']) {
      await refuse(getDocs(collectionGroup(db, groupe)), `tout lire dans « ${groupe} » de toutes les familles`);
    }
    await refuse(getDocs(query(collectionGroup(db, 'members'), where('uid', '==', 'julie'))), 'les familles de Julie');
    await refuse(getDocs(query(collectionGroup(db, 'members'), where('email', '==', 'julie@exemple.fr'))), 'chercher Julie par son adresse');
    await refuse(getDocs(query(collectionGroup(db, 'invitations'), where('email', '==', 'cousin@exemple.fr'))), 'les invitations d\'un autre');
    await refuse(getDocs(query(collectionGroup(db, 'posts'), where('authorUid', '==', 'julie'))), 'les envois de Julie');
    // Écritures : celles d'un membre, celles d'un responsable.
    for (const [quoi, faire] of [...ecritures(db, uid), ...ecrituresResponsable(db, uid)]) await refuse(faire(), `${nom} : ${quoi}`);
    // Et le reste : se donner une fiche active, écrire sur la fiche d'un autre, changer le code, effacer la famille…
    await refuse(setDoc(doc(db, `${f}/members/${uid}`), fiche(uid, { status: 'active' })), 'entrer seul comme membre actif');
    await refuse(setDoc(doc(db, `${f}/members/${uid}`), { name: 'Tablette', role: 'tablette', code: CODE, joinedAt: serverTimestamp() }), 'entrer comme tablette avec le code famille');
    await refuse(updateDoc(doc(db, `${f}/members/julie`), { name: 'Pirate' }), 'modifier la fiche de Julie');
    await refuse(updateDoc(doc(db, `${f}/members/julie`), { telephone: '06 00 00 00 00' }), 'changer le numéro de Julie');
    await refuse(updateDoc(doc(db, `${f}/members/tab`), { sos: { debut: 1, fin: '', uid: '', nom: '' } }), 'déclencher un SOS');
    await refuse(setDoc(doc(db, `${f}/members/julie/private/push`), { tokens: ['mon-telephone'] }), 'recevoir les appels de Julie');
    // Le proche en attente peut ranger le jeton de SON téléphone sous SA fiche (voulu : il sonnera dès qu'il sera
    // accepté). Tant qu'il attend, le serveur ne lui envoie rien : appels, alertes et rappels ne partent qu'aux
    // proches acceptés (functions/appels.js destinataires, responsables.js : lu dans le code, pas rejoué ici).
    if (!intrus.enAttente) await refuse(setDoc(doc(db, `${f}/members/${uid}/private/push`), { tokens: ['mon-telephone'] }), 'inscrire son téléphone aux sonneries');
    await refuse(setDoc(doc(db, `${f}/posts/p1/media/audio`), { data: 'x' }), 'ajouter un fichier à un envoi');
    await refuse(setDoc(doc(db, `${f}/logs/${uid}`), { lines: 'x', updatedAt: serverTimestamp() }), 'écrire un journal');
    await refuse(setDoc(doc(db, `${f}/commands/o1/secret/wifi`), { password: 'autre-mot-de-passe', createdBy: uid, expireAt: Timestamp.fromMillis(Date.now() + 60_000) }), 'remplacer le mot de passe du wifi');
    await refuse(updateDoc(doc(db, `${f}/commands/o1`), { state: 'done' }), 'répondre à un ordre à la place de la tablette');
    await refuse(updateDoc(doc(db, f), { code: 'NOUV3AU2' }), 'changer le code famille');
    await refuse(updateDoc(doc(db, f), { createdBy: uid }), 'devenir propriétaire');
    await refuse(updateDoc(doc(db, f), { abonnement: { statut: 'offert' } }), 'se donner un abonnement');
    await refuse(setDoc(doc(db, 'invites/NOUV3AU2'), { fid: FID, createdBy: uid }), 'créer un code pour la famille d\'Emma');
    await refuse(deleteDoc(doc(db, `invites/${CODE}`)), 'effacer le code famille');
    await refuse(deleteDoc(doc(db, `${f}/posts/p1`)), 'effacer un envoi');
    await refuse(deleteDoc(doc(db, `${f}/posts/p1/media/image`)), 'effacer une photo');
    await refuse(deleteDoc(doc(db, `${f}/members/julie`)), 'retirer Julie');
    await refuse(deleteDoc(doc(db, `${f}/members/tab`)), 'retirer la tablette');
    await refuse(deleteDoc(doc(db, f)), 'effacer la famille');
    await refuse(setDoc(doc(db, 'families/nouvelle'), { name: 'X', code: 'AAAA2222', createdBy: uid, createdAt: serverTimestamp() }), 'créer une famille');
    // Photos et vidéos (Storage).
    const s = seau(ctx);
    await refuse(getBytes(ref(s, `${f}/media/a.png`)), 'voir une photo');
    await refuse(getMetadata(ref(s, `${f}/media/a.png`)), 'lire la fiche d\'une photo (elle porte son adresse de téléchargement)');
    await refuse(listAll(ref(s, `${f}/media`)), 'lister les photos');
    await refuse(uploadString(ref(s, `${f}/media/n-${uid}.png`), PNG, 'data_url', { contentType: 'image/png' }), 'déposer une photo');
    await refuse(deleteObject(ref(s, `${f}/media/a.png`)), 'effacer une photo');
    // Collections du serveur : commandes, paiements, stock, codes de connexion, chat…
    for (const chemin of SERVEUR) {
      await refuse(getDoc(doc(db, chemin)), `lire ${chemin}`);
      await refuse(setDoc(doc(db, chemin), { x: 1 }), `écrire ${chemin}`);
      await refuse(getDocs(collection(db, chemin.split('/')[0])), `lister ${chemin.split('/')[0]}`);
    }
    await refuse(setDoc(doc(db, 'config/base'), { database: '(default)' }), 'changer le réglage de la base');
  });
}

// ---------- 2. Un proche retiré perd tout de suite l'accès ----------

test('proche retiré : tout marchait la seconde d\'avant, plus rien la seconde d\'après (même ses propres envois et photos)', async () => {
  await poserPaul();
  const ctx = env.authenticatedContext('paul', { ...GOOGLE('paul'), stk: await badgeDe(env, 'paul') });
  const paul = ctx.firestore();
  const f = `families/${FID}`;
  // Avant : Paul, responsable, lit, écrit, voit les photos.
  await accepte(getDoc(doc(paul, f)), 'avant : la famille');
  await accepte(getDocs(collection(paul, `${f}/posts`)), 'avant : les envois');
  await accepte(getBytes(ref(seau(ctx), `${f}/media/a.png`)), 'avant : une photo');
  await accepte(setDoc(doc(paul, `${f}/members/paul/private/push`), { tokens: ['telephone-de-paul'] }), 'avant : son téléphone sonne');
  await accepte(setDoc(doc(paul, `${f}/posts/avant`), envoi('paul')), 'avant : un message');
  // Julie le retire.
  await accepte(deleteDoc(doc(env.authenticatedContext('julie', GOOGLE('julie')).firestore(), `${f}/members/paul`)), 'Julie retire Paul');
  // Après, avec la MÊME connexion restée ouverte (même jeton) : plus rien.
  await refuse(getDoc(doc(paul, f)), 'après : la famille');
  await refuse(getDocs(collection(paul, `${f}/posts`)), 'après : les envois');
  await refuse(getDoc(doc(paul, `${f}/posts/avant`)), 'après : son propre message');
  await refuse(getDoc(doc(paul, `${f}/posts/p1/media/image`)), 'après : une photo en taille réelle');
  await refuse(getDocs(collection(paul, `${f}/members`)), 'après : les proches');
  // Storage lit le badge du jeton (19/12) : le serveur le retire dès le départ, il disparaît du téléphone au
  // renouvellement de la connexion (une heure au plus, accepté). Ici, la connexion renouvelée.
  const stockageApres = env.authenticatedContext('paul', { ...GOOGLE('paul'), stk: await badgeDe(env, 'paul') });
  await refuse(getBytes(ref(seau(stockageApres), `${f}/media/a.png`)), 'après : une photo (Storage)');
  await refuse(getBytes(ref(seau(stockageApres), `${f}/media/de-paul.png`)), 'après : sa propre photo (Storage)');
  await refuse(setDoc(doc(paul, `${f}/posts/apres`), envoi('paul')), 'après : envoyer');
  await refuse(setDoc(doc(paul, `${f}/calls/apres`), appel('paul')), 'après : appeler la tablette');
  // Ses anciens envois et ses anciennes photos : il ne les efface plus (ajouté le 04/12).
  await refuse(deleteDoc(doc(paul, `${f}/posts/de-paul`)), 'après : effacer son ancien envoi');
  await refuse(deleteDoc(doc(paul, `${f}/posts/de-paul/media/image`)), 'après : effacer la photo de son ancien envoi');
  await refuse(deleteObject(ref(seau(stockageApres), `${f}/media/de-paul.png`)), 'après : effacer sa photo dans Storage');
  // Encore dans la liste des responsables, il ne s'en sert pas : ni inviter, ni se rendre la place, ni lire le journal.
  await refuse(setDoc(doc(paul, `${f}/invitations/complice@exemple.fr`), invitation('complice@exemple.fr')), 'après : inviter');
  await refuse(setDoc(doc(paul, `${f}/members/paul`), fiche('paul', { status: 'active' })), 'après : revenir tout seul, actif');
  await refuse(updateDoc(doc(paul, `${f}/members/marc`), { status: 'active' }), 'après : accepter quelqu\'un');
  await refuse(getDoc(doc(paul, `${f}/logs/tab`)), 'après : le journal de la tablette');
  await refuse(setDoc(doc(paul, `${f}/members/paul/private/push`), { tokens: ['telephone-de-paul'] }), 'après : réinscrire son téléphone aux sonneries');
  // « Mes familles » ne rend plus celle-ci.
  const miennes = await accepte(getDocs(query(collectionGroup(paul, 'members'), where('uid', '==', 'paul'))), 'mes familles');
  assert.strictEqual(miennes.size, 0);
  // Il peut seulement redemander à entrer avec le code, et attend alors un responsable sans rien voir.
  await accepte(setDoc(doc(paul, `${f}/members/paul`), fiche('paul', { status: 'pending' })), 'redemander avec le code');
  await refuse(getDocs(collection(paul, `${f}/posts`)), 'en attente : toujours rien');
  await refuse(getBytes(ref(seau(env.authenticatedContext('paul', { ...GOOGLE('paul'), stk: await badgeDe(env, 'paul') })), `${f}/media/a.png`)), 'en attente : toujours aucune photo');
});

test('proche retiré, appli restée ouverte : ce qui arrive ensuite dans la famille ne lui parvient plus', async () => {
  await poserPaul();
  const paul = env.authenticatedContext('paul', GOOGLE('paul')).firestore();
  const julie = env.authenticatedContext('julie', GOOGLE('julie')).firestore();
  const f = `families/${FID}`;
  const recus = [];
  let coupe = null;
  let premier;
  const pret = new Promise((ok) => { premier = ok; });
  const arreter = onSnapshot(collection(paul, `${f}/posts`), (snap) => { recus.push(snap.docs.map((d) => d.id)); premier(); }, (e) => { coupe = e.code; premier(); });
  await pret;
  assert.ok(recus.length >= 1 && recus[0].includes('p1'), 'avant : Paul reçoit les envois en direct');
  await deleteDoc(doc(julie, `${f}/members/paul`));
  await setDoc(doc(julie, `${f}/posts/apres-le-retrait`), envoi('julie'));
  await new Promise((r) => setTimeout(r, 2500));
  arreter();
  assert.ok(!recus.some((ids) => ids.includes('apres-le-retrait')), 'le message envoyé après son retrait ne lui est pas parvenu');
  assert.strictEqual(coupe, 'permission-denied', 'son écoute en direct est coupée');
});

// ---------- 3. Seuls les responsables invitent ----------

test('inviter : une responsable oui ; un simple proche, la tablette, un proche en attente, non', async () => {
  const f = `families/${FID}`;
  const julie = env.authenticatedContext('julie', GOOGLE('julie')).firestore();
  await accepte(setDoc(doc(julie, `${f}/invitations/ami@exemple.fr`), invitation('ami@exemple.fr')), 'Julie invite');
  const autres = {
    lea: env.authenticatedContext('lea', GOOGLE('lea')).firestore(),
    marc: env.authenticatedContext('marc', GOOGLE('marc')).firestore(),
    tab: env.authenticatedContext('tab', { firebase: { sign_in_provider: 'password' } }).firestore(),
  };
  for (const [uid, db] of Object.entries(autres)) {
    await refuse(setDoc(doc(db, `${f}/invitations/x-${uid}@exemple.fr`), invitation(`x-${uid}@exemple.fr`)), `${uid} invite`);
    await refuse(setDoc(doc(db, `${f}/invitations/ami@exemple.fr`), invitation('ami@exemple.fr')), `${uid} renvoie une invitation`);
    await refuse(getDocs(collection(db, `${f}/invitations`)), `${uid} lit les invitations`);
    await refuse(updateDoc(doc(db, `${f}/members/marc2`), { status: 'active' }), `${uid} accepte une demande`);
    await refuse(updateDoc(doc(db, f), { admins: ['paul', uid] }), `${uid} se nomme responsable`);
    await refuse(setDoc(doc(db, 'invites/NOUV3AU2'), { fid: FID, createdBy: uid }), `${uid} crée un code famille`);
    await refuse(updateDoc(doc(db, f), { code: 'NOUV3AU2' }), `${uid} change le code famille`);
  }
  // L'invité n'entre qu'avec SON adresse vérifiée : un autre compte ne prend pas l'invitation de « ami@exemple.fr ».
  // (L'appli entre en un seul geste : sa fiche + l'invitation consommée. Même geste ici.)
  const entrer = (db, uid, email, statut = 'active') => {
    const lot = writeBatch(db);
    lot.set(doc(db, `${f}/members/${uid}`), { ...fiche(uid, { status: statut }), email });
    if (statut === 'active') lot.delete(doc(db, `${f}/invitations/ami@exemple.fr`));
    return lot.commit();
  };
  const voleur = env.authenticatedContext('voleur', GOOGLE('voleur')).firestore();
  await refuse(entrer(voleur, 'voleur', 'voleur@exemple.fr'), 'entrer avec l\'invitation d\'un autre');
  await refuse(entrer(voleur, 'voleur', 'ami@exemple.fr'), 'entrer en écrivant l\'adresse invitée sur sa fiche');
  await refuse(getDoc(doc(voleur, `${f}/invitations/ami@exemple.fr`)), 'lire l\'invitation d\'un autre');
  // Compte ouvert avec un mot de passe à l'adresse invitée, jamais vérifiée : ni par l'invitation, ni par le code.
  const fauxAmi = env.authenticatedContext('faux-ami', { email: 'ami@exemple.fr', email_verified: false, firebase: { sign_in_provider: 'password' } }).firestore();
  await refuse(entrer(fauxAmi, 'faux-ami', 'ami@exemple.fr'), 'entrer avec l\'adresse invitée sans l\'avoir prouvée');
  await refuse(entrer(fauxAmi, 'faux-ami', 'ami@exemple.fr', 'pending'), 'demander à entrer avec le code sans adresse prouvée');
  await refuse(getDoc(doc(fauxAmi, `${f}/invitations/ami@exemple.fr`)), 'lire l\'invitation sans adresse prouvée');
  // Le vrai invité, lui, entre, une seule fois : l'invitation est consommée.
  const ami = env.authenticatedContext('ami', GOOGLE('ami')).firestore();
  await accepte(entrer(ami, 'ami', 'ami@exemple.fr'), 'le vrai invité entre');
  let reste = true;
  await env.withSecurityRulesDisabled(async (ctx) => { reste = (await getDoc(doc(ctx.firestore(), `${f}/invitations/ami@exemple.fr`))).exists(); });
  assert.strictEqual(reste, false, 'invitation consommée');
});

// ---------- 4. L'admin : seulement le compte qui porte le vrai badge ----------

test('admin : ce que voit le tableau de bord est fermé à tout autre compte, même responsable d\'une famille', async () => {
  const tanguy = env.authenticatedContext('tanguy', { ...GOOGLE('tanguy'), admin: true }).firestore();
  await accepte(getDocs(collection(tanguy, 'families')), 'Tanguy liste les familles');
  await accepte(getDoc(doc(tanguy, 'commandes/sub_1')), 'Tanguy lit une commande');
  await accepte(getDocs(collectionGroup(tanguy, 'members')), 'Tanguy voit toutes les tablettes');
  const faux = {
    'responsable d\'une famille': GOOGLE('julie'),
    'admin écrit en texte': { ...GOOGLE('x1'), admin: 'true' },
    'admin: 1': { ...GOOGLE('x2'), admin: 1 },
    'role admin': { ...GOOGLE('x3'), role: 'admin', isAdmin: true },
    'adresse de Tanguy non vérifiée': { email: 'tanguy@exemple.fr', email_verified: false, firebase: { sign_in_provider: 'password' } },
  };
  for (const [nom, jeton] of Object.entries(faux)) {
    const db = env.authenticatedContext(nom === 'responsable d\'une famille' ? 'julie' : `faux-${nom.length}`, jeton).firestore();
    await refuse(getDocs(collection(db, 'families')), `${nom} : lister les familles`);
    await refuse(getDoc(doc(db, `families/${FID2}`)), `${nom} : lire une autre famille`);
    await refuse(getDoc(doc(db, 'commandes/sub_1')), `${nom} : lire une commande`);
    await refuse(getDocs(collection(db, 'commandes')), `${nom} : lister les commandes`);
    await refuse(getDocs(collectionGroup(db, 'members')), `${nom} : toutes les fiches`);
    await refuse(getDoc(doc(db, 'validation/v1')), `${nom} : espace Validation`);
    await refuse(deleteDoc(doc(db, `families/${FID2}`)), `${nom} : effacer une famille`);
    await refuse(updateDoc(doc(db, `families/${FID2}`), { createdBy: 'julie', admins: [] }), `${nom} : changer le propriétaire`);
    await refuse(setDoc(doc(db, `families/${FID2}/commands/x`), { type: 'usine', target: 'tab2', createdBy: 'julie', createdAt: serverTimestamp(), state: 'pending', serie: 'ABCD1234' }), `${nom} : remettre une tablette à zéro`);
  }
  // Même le vrai admin ne lit pas, depuis une appli, les codes de connexion, les jetons d'installation ni le stock.
  for (const chemin of ['limites/code-connexion-abc', 'installations/jeton1', 'clesTablettes/e1', 'stock/t1', 'sims/s1']) {
    await refuse(getDoc(doc(tanguy, chemin)), `admin : ${chemin} ne se lit que par le serveur`);
  }
  // Ni les jetons de téléphone, ni le mot de passe du wifi d'une famille.
  await refuse(getDoc(doc(tanguy, `families/${FID}/members/julie/private/push`)), 'admin : jeton du téléphone de Julie');
  await refuse(getDoc(doc(tanguy, `families/${FID}/commands/o1/secret/wifi`)), 'admin : mot de passe du wifi');
});

// ---------- 5. Entre proches de la même famille : ce qui reste privé ----------

test('dans la famille : le jeton du téléphone et le mot de passe du wifi restent privés, chacun n\'écrit que sa fiche', async () => {
  const f = `families/${FID}`;
  const lea = env.authenticatedContext('lea', GOOGLE('lea')).firestore();
  const julie = env.authenticatedContext('julie', GOOGLE('julie')).firestore();
  await refuse(getDoc(doc(lea, `${f}/members/julie/private/push`)), 'Léa lit le jeton de Julie');
  await refuse(getDocs(collection(lea, `${f}/members/julie/private`)), 'Léa liste le privé de Julie');
  await refuse(getDoc(doc(lea, `${f}/commands/o1/secret/wifi`)), 'Léa lit le mot de passe du wifi');
  await refuse(getDoc(doc(julie, `${f}/commands/o1/secret/wifi`)), 'même Julie, qui l\'a écrit, ne le relit pas');
  await accepte(getDoc(doc(env.authenticatedContext('tab', { firebase: { sign_in_provider: 'password' } }).firestore(), `${f}/commands/o1/secret/wifi`)), 'la tablette visée le lit');
  await refuse(getDoc(doc(lea, `${f}/logs/tab`)), 'Léa lit le journal de la tablette');
  await refuse(updateDoc(doc(lea, `${f}/members/julie`), { name: 'Autre' }), 'Léa modifie la fiche de Julie');
  await refuse(updateDoc(doc(lea, `${f}/members/lea`), { canCall: true }), 'Léa se donne le droit d\'appeler');
  await refuse(setDoc(doc(lea, `${f}/posts/usurpe`), envoi('julie')), 'Léa envoie au nom de Julie');
  await refuse(setDoc(doc(lea, `${f}/calls/usurpe`), appel('julie')), 'Léa appelle au nom de Julie');
});

// ---------- 6. Message de Papote à toutes les familles (30/12, functions/annonces.js) ----------

test('message à toutes les familles : lu par tout proche connecté, écrit par personne ; le suivi des envois reste au serveur', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'config/annonce'), { id: 'a1', titre: 'Panne', texte: 'x', le: 1, jusqua: 2 });
    await setDoc(doc(ctx.firestore(), 'annonces/a1'), { titre: 'Panne', par: 'tanguy@exemple.fr' });
    await setDoc(doc(ctx.firestore(), 'annonces/a1/envois/e1'), { etat: 'parti' });
  });
  const julie = env.authenticatedContext('julie', GOOGLE('julie')).firestore();
  const tanguy = env.authenticatedContext('tanguy', { ...GOOGLE('tanguy'), admin: true }).firestore();
  await accepte(getDoc(doc(julie, 'config/annonce')), 'Julie lit le message');
  await refuse(getDoc(doc(env.unauthenticatedContext().firestore(), 'config/annonce')), 'sans compte');
  for (const [nom, db] of [['Julie', julie], ['admin depuis une appli', tanguy]]) {
    await refuse(setDoc(doc(db, 'config/annonce'), { titre: 'Faux' }), `${nom} : écrire à toutes les familles`);
    await refuse(deleteDoc(doc(db, 'config/annonce')), `${nom} : retirer le message`);
    await refuse(getDoc(doc(db, 'annonces/a1')), `${nom} : lire qui a envoyé`);
    await refuse(getDocs(collection(db, 'annonces')), `${nom} : lister`);
    await refuse(getDocs(collection(db, 'annonces/a1/envois')), `${nom} : lister les envois`);
    await refuse(setDoc(doc(db, 'annonces/a2'), { titre: 'Faux', etat: 'encours' }), `${nom} : créer un envoi`);
  }
});
