// Règles Firestore (firestore.rules) et Storage (storage.rules), vérifiées sur l'émulateur : ce que l'appli
// famille et la tablette ont le droit d'écrire, et ce qui doit être refusé. Rien ne touche la vraie base.
// Deuxième partie (30/10, inspection « qui peut voir ou modifier quelle famille ») : une autre famille, un proche en
// attente, une invitation réutilisée, un responsable désigné, les ordres à la tablette, les photos dans Storage.
// Lancer : « npm test » dans tests/regles (Java nécessaire pour les émulateurs).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, collection, collectionGroup, query, where, writeBatch, serverTimestamp, deleteField, increment, Timestamp, setLogLevel } = require('firebase/firestore');
const { ref, uploadString, getBytes, deleteObject } = require('firebase/storage');
const { badgeDe } = require('./badge');

// Les refus attendus (assertFails) ne sont pas des erreurs : pas de journal.
setLogLevel('silent');

const FID = 'famille-emma';
const CODE = 'ABCD2345';
const PAIRING = 'QRST6789';
let env;

// Compte Google ou e-mail vérifié (l'appli famille) ; la tablette a un compte anonyme.
const proche = (uid) => env.authenticatedContext(uid, {
  email: `${uid}@exemple.fr`, email_verified: true, firebase: { sign_in_provider: 'google.com' },
}).firestore();
const tablette = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();

// Famille installée par Julie, tablette jumelée, abonnement actif, n proches.
async function famille({ statut = 'actif', nbProches = 1, etape = 'fini' } = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `families/${FID}`), {
      name: 'Mamie Emma', code: CODE, createdBy: 'julie', abonnement: { statut }, nbProches,
      installation: { etape, pairing: PAIRING },
    });
    await setDoc(doc(db, `invites/${CODE}`), { fid: FID, createdBy: 'julie' });
    await setDoc(doc(db, `families/${FID}/members/julie`), {
      name: 'Julie', role: 'famille', code: CODE, uid: 'julie', email: 'julie@exemple.fr', status: 'active',
    });
    await setDoc(doc(db, `families/${FID}/members/tab`), { name: 'Tablette', role: 'tablette', pairing: PAIRING });
    await setDoc(doc(db, `pairings/${PAIRING}`), {
      status: 'confirmed', fid: FID, tabletUid: 'tab', callsUid: 'tab-appels', name: 'Tablette',
      expiresAt: Timestamp.fromMillis(Date.now() + 20 * 60 * 1000), claimedBy: 'julie',
    });
  });
}

const fiche = (uid, extra = {}) => ({
  name: 'Paul', role: 'famille', code: CODE, uid, email: `${uid}@exemple.fr`, joinedAt: serverTimestamp(), ...extra,
});
const envoi = (uid, extra = {}) => ({
  type: 'photo', text: '', authorUid: uid, authorName: uid === 'julie' ? 'Julie' : 'Paul', createdAt: serverTimestamp(), seenAt: null, hearts: 0,
  image: null, imageUrl: 'https://firebasestorage.googleapis.com/v0/b/papote/o/a.jpg', storagePath: `families/${FID}/media/a.jpg`, ...extra,
});

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-papote',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8') },
    // Règles du bucket Europe, lues dans la base de l'émulateur (une seule base ici, « (default) »).
    storage: { rules: fs.readFileSync(path.join(__dirname, '../../storage-eu.rules'), 'utf8').replace(/\/databases\/europe\//g, '/databases/(default)/') },
  });
});
test.after(() => env.cleanup());
test.beforeEach(async () => { await env.clearFirestore(); await env.clearStorage(); });

// Notifications vues (badge de la cloche, Tanguy 20/11) : l'heure du dernier passage est gardée sur ma fiche, pour
// qu'elle survive à une déconnexion. Moi seul, horodatage serveur seulement ; un autre champ écrit ensuite passe toujours.
test('notifications vues : sur ma fiche seulement, horodatage serveur', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' }));
  });
  const julie = doc(proche('julie'), `families/${FID}/members/julie`);
  await assertSucceeds(updateDoc(julie, { notifsVues: serverTimestamp() }));
  // Une heure choisie par le téléphone (dans le futur : badge vidé pour toujours) est refusée.
  await assertFails(updateDoc(julie, { notifsVues: Timestamp.fromMillis(Date.now() + 365 * 24 * 3600e3) }));
  await assertFails(updateDoc(julie, { notifsVues: 'demain' }));
  // Le champ déjà là n'empêche pas d'écrire autre chose sur ma fiche ensuite.
  await assertSucceeds(updateDoc(julie, { lastActive: serverTimestamp() }));
  // Ni un autre proche, ni un responsable, ni la tablette ne l'écrivent pour moi.
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/julie`), { notifsVues: serverTimestamp() }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { notifsVues: serverTimestamp() }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/members/julie`), { notifsVues: serverTimestamp() }));
  // Un proche en attente ne touche pas à sa fiche, ce champ compris.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/marc`), fiche('marc', { name: 'Marc', status: 'pending' }));
  });
  await assertFails(updateDoc(doc(proche('marc'), `families/${FID}/members/marc`), { notifsVues: serverTimestamp() }));
});

// Tanguy, 27/11 : « je ne peux rien modifier sur mon profil ». Une valeur enregistrée avant un durcissement des règles
// (numéro dans un ancien format, genre d'un autre temps) bloquait TOUTE écriture de la fiche, prénom compris.
test('profil : une ancienne valeur hors règle ne bloque pas les autres champs, et se corrige', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/julie`), fiche('julie', { telephone: '+33612345678', genre: 'autre' }));
  });
  const moi = doc(proche('julie'), `families/${FID}/members/julie`);
  await assertSucceeds(updateDoc(moi, { name: 'Tanguy Reynaud' }));
  await assertSucceeds(updateDoc(moi, { face: 'data:image/jpeg;base64,AAAA' }));
  // Le champ fautif, lui, reste contrôlé dès qu'on y touche.
  await assertFails(updateDoc(moi, { telephone: '+33712345678' }));
  await assertFails(updateDoc(moi, { genre: 'neutre' }));
  // Depuis le 17/12, le proche ne fait que retirer son numéro : le serveur l'écrit après le code SMS.
  await assertSucceeds(updateDoc(moi, { telephone: null }));
  await assertSucceeds(updateDoc(moi, { genre: 'homme' }));
});

// Mon numéro de téléphone : depuis le 17/12, écrit par le SERVEUR seul après le code reçu par SMS
// (functions/code-telephone.js) ; le proche peut seulement le retirer, et effacer le numéro « à vérifier ».
test('numéro de téléphone du proche : jamais écrit par le proche, seulement retiré', async () => {
  await famille();
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/members/paul`), fiche('paul', { status: 'pending', telephone: '06 12 34 56 78' })));
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/members/paul`), fiche('paul', { status: 'pending' })));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: '0712345678' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: '06 12 34 56 78' }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: null }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: deleteField() }));
  // Numéro en attente du code : posé par le serveur, effacé seulement par le proche.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), `families/${FID}/members/julie`), { telephoneAVerifier: '06 12 34 56 78' });
  });
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephoneAVerifier: '07 12 34 56 78' }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephoneAVerifier: deleteField() }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephoneVerifieLe: serverTimestamp() }));
  // Jamais hors forfait : étranger, fixe, « +33 » brut (l'app le réécrit en 06) sont refusés.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: '+33612345678' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: '+32 470 12 34 56' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: '01 42 00 00 00' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: 'zéro six' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: '06 12 34 56 78 90 12 34 56' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { telephone: 12345678 }));
  // Le numéro d'un autre proche n'est pas à moi.
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/julie`), { telephone: '0612345678' }));
});

test('demande avec le code famille : « Vos informations » sur la fiche dès sa création (genre, photo, moi), rien d\'autre', async () => {
  await famille();
  const demande = (extra) => setDoc(doc(proche('paul'), `families/${FID}/members/paul`), fiche('paul', { status: 'pending', ...extra }));
  await assertFails(demande({ genre: 'autre' }));
  await assertFails(demande({ face: 'x'.repeat(200001) }));
  await assertFails(demande({ moi: { tel: '01 23 45 67 89' } }));
  await assertFails(demande({ moi: { day: 32, month: 5, year: 1985 } }));
  await assertFails(demande({ moi: { day: 12, month: 5, year: 1985, autre: 1 } }));
  await assertFails(demande({ canCall: true, genre: 'homme' }));
  await assertSucceeds(demande({ genre: 'homme', face: 'data:image/jpeg;base64,AAAA', moi: { tel: '06 12 34 56 78', day: 12, month: 5, year: 1985 } }));
  // En attente, il ne touche plus à sa fiche.
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/paul`), { genre: 'femme' }));
});

test('un proche arrivé avec le code famille attend l\'accord d\'un responsable', async () => {
  await famille();
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/members/paul`), fiche('paul', { status: 'pending' })));
  // En attente : il ne peut rien envoyer.
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/posts/p1`), envoi('paul')));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { status: 'active' }));
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/posts/p1`), envoi('paul')));
});

test('un proche invité par e-mail entre directement, en consommant son invitation', async () => {
  await famille();
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/invitations/paul@exemple.fr`), {
    email: 'paul@exemple.fr', fid: FID, familyName: 'Mamie Emma', createdAt: serverTimestamp(),
  }));
  const paul = proche('paul');
  // L'invitation doit disparaître dans la même écriture (compte.js acceptInvitation, firebase.js joinFamily).
  await assertFails(setDoc(doc(paul, `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  const lot = writeBatch(paul);
  lot.set(doc(paul, `families/${FID}/members/paul`), fiche('paul', { status: 'active' }));
  lot.delete(doc(paul, `families/${FID}/invitations/paul@exemple.fr`));
  await assertSucceeds(lot.commit());
});

test('le propriétaire met un proche en tête des appels ; un autre responsable non', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `families/${FID}`), { admins: ['paul'] }, { merge: true });
    await setDoc(doc(db, `families/${FID}/members/paul`), fiche('paul', { status: 'active' }));
    await setDoc(doc(db, `families/${FID}/members/lea`), fiche('lea', { name: 'Léa', status: 'active' }));
  });
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { enTete: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { enTete: deleteField() }));
  // Seulement l'heure du serveur, et rien d'autre en même temps.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { enTete: Timestamp.fromMillis(0) }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { enTete: serverTimestamp(), name: 'Pierre' }));
  // Un responsable qui n'est pas le propriétaire, ou le proche lui-même : refusé.
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/lea`), { enTete: serverTimestamp() }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/paul`), { enTete: serverTimestamp() }));
  // Pas la tablette.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { enTete: serverTimestamp() }));
});

test('31e proche refusé : ni par invitation, ni par le code, ni accepté par un responsable', async () => {
  await famille({ nbProches: 30 });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/invitations/paul@exemple.fr`), { email: 'paul@exemple.fr', fid: FID, createdAt: serverTimestamp() });
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/marc`), fiche('marc', { status: 'pending' }));
  });
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(setDoc(doc(proche('lea'), `families/${FID}/members/lea`), fiche('lea', { status: 'pending' })));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/marc`), { status: 'active' }));
  // Une place se libère (29 proches) : de nouveau possible.
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { nbProches: 29 }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/marc`), { status: 'active' }));
});

test('la tablette entre dans la famille par son jumelage confirmé, un autre compte non', async () => {
  await famille();
  const membre = { name: 'Tablette', role: 'tablette', pairing: PAIRING, canCall: true, joinedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(tablette('tab-appels'), `families/${FID}/members/tab-appels`), membre));
  await assertFails(setDoc(doc(tablette('pirate'), `families/${FID}/members/pirate`), membre));
});

test('la tablette entre encore quelques heures après la confirmation (wifi tombé pendant l\'installation)', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await deleteDoc(doc(db, `families/${FID}/members/tab`));
    // Code confirmé il y a 5 h (expiresAt = confirmation + 20 min) : la tablette n'a pas pu écrire sa fiche.
    await updateDoc(doc(db, `pairings/${PAIRING}`), { expiresAt: Timestamp.fromMillis(Date.now() - 5 * 3600 * 1000) });
  });
  const membre = { name: 'Tablette', role: 'tablette', pairing: PAIRING, canCall: true, joinedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/members/tab`), membre));
  // Deux jours plus tard, plus d'entrée pour le compte principal (ni pour un autre compte).
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await deleteDoc(doc(db, `families/${FID}/members/tab`));
    await updateDoc(doc(db, `pairings/${PAIRING}`), { expiresAt: Timestamp.fromMillis(Date.now() - 48 * 3600 * 1000) });
  });
  await assertFails(setDoc(doc(tablette('tab'), `families/${FID}/members/tab`), membre));
  await assertFails(setDoc(doc(tablette('pirate'), `families/${FID}/members/pirate`), membre));
});

test('fuseau horaire : la tablette remonte son fuseau dans sa fiche, un proche ne peut pas le changer', async () => {
  await famille();
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/members/tab`), { fuseau: 'Europe/Paris' }));
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/members/tab`), { fuseau: 'America/Montreal', appVersion: '2.99.109' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { fuseau: 'Europe/Paris' }));
});

test('mise à jour : la tablette remonte son canal, son numéro de version et où elle en est ; personne d\'autre', async () => {
  await famille();
  const fiche = doc(tablette('tab'), `families/${FID}/members/tab`);
  await assertSucceeds(updateDoc(fiche, { appVersion: '2.99.134', maj: { canal: 'stable', code: 241 } }));
  // Avec « en ligne », le fuseau et le reste, dans la même écriture (comme Sync.java).
  await assertSucceeds(updateDoc(fiche, { appVersion: '2.99.134', fuseau: 'Europe/Paris', lastOnline: serverTimestamp(),
    maj: { canal: 'test', code: 241, etat: 'Installation refusée par Android (5) : signature', etatLe: Timestamp.now() } }));
  await assertFails(updateDoc(fiche, { maj: { canal: 'autre', code: 241 } }));
  await assertFails(updateDoc(fiche, { maj: { canal: 'test', code: '241' } }));
  await assertFails(updateDoc(fiche, { maj: { canal: 'test' } }));
  await assertFails(updateDoc(fiche, { maj: { canal: 'test', code: 241, etat: 'x'.repeat(201) } }));
  await assertFails(updateDoc(fiche, { maj: { canal: 'test', code: 241, autre: 1 } }));
  // Un proche ne peut l'écrire ni sur la fiche de la tablette, ni sur la sienne.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { maj: { canal: 'test', code: 1 } }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { maj: { canal: 'test', code: 1 } }));
});

test('espace libre : la tablette remonte deux nombres en Mo, avec la batterie ; personne d\'autre (ap10)', async () => {
  await famille();
  const fiche = doc(tablette('tab'), `families/${FID}/members/tab`);
  await assertSucceeds(updateDoc(fiche, { appVersion: '2.99.144', battery: { level: 80, charging: true }, stockage: { libreMo: 40960, totalMo: 118000 } }));
  await assertFails(updateDoc(fiche, { stockage: { libreMo: '40960', totalMo: 118000 } }));
  await assertFails(updateDoc(fiche, { stockage: { libreMo: 1, totalMo: 0 } }));
  await assertFails(updateDoc(fiche, { stockage: { libreMo: 1, totalMo: 2, autre: 3 } }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { stockage: { libreMo: 1, totalMo: 2 } }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { stockage: { libreMo: 1, totalMo: 2 } }));
});

test('chez Papote (23/12) : la tablette dit ses démarrages (colis) ; personne d\'autre, et aucun client n\'écrit le statut de la famille', async () => {
  await famille();
  const fiche = doc(tablette('tab'), `families/${FID}/members/tab`);
  const le = Timestamp.fromMillis(Date.now() - 60_000);
  await assertSucceeds(updateDoc(fiche, { colis: { demarreLe: le } }));
  await assertSucceeds(updateDoc(fiche, { colis: { demarreLe: serverTimestamp(), eteinteLe: le }, lastOnline: serverTimestamp() }));
  const dans = (min) => Timestamp.fromMillis(Date.now() + min * 60_000);
  await assertSucceeds(updateDoc(fiche, { colis: { demarreLe: dans(3) } }));
  await assertFails(updateDoc(fiche, { colis: { demarreLe: dans(60) } }));
  await assertFails(updateDoc(fiche, { colis: { demarreLe: le, eteinteLe: dans(60) } }));
  await assertFails(updateDoc(fiche, { colis: { demarreLe: 'hier' } }));
  await assertFails(updateDoc(fiche, { colis: { demarreLe: le, autre: 1 } }));
  await assertFails(updateDoc(fiche, { colis: 'oui' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { colis: { demarreLe: le } }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { colis: { demarreLe: le } }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { chezPapote: {} }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), { chezPapote: {} }));
});

test('« la tablette a pris le réglage » : la tablette l\'écrit sur sa fiche à l\'heure du serveur ; personne d\'autre', async () => {
  await famille();
  const fiche = doc(tablette('tab'), `families/${FID}/members/tab`);
  await assertSucceeds(updateDoc(fiche, { reglagesVus: serverTimestamp() }));
  await assertFails(updateDoc(fiche, { reglagesVus: Timestamp.fromMillis(Date.now() + 3600_000) }));
  await assertFails(updateDoc(fiche, { reglagesVus: 'oui' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { reglagesVus: serverTimestamp() }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { reglagesVus: serverTimestamp() }));
});

test('compte des appels de la tablette : revient après l\'expiration du jumelage tant que la tablette est membre', async () => {
  await famille();
  // Jumelage expiré depuis longtemps (réinstallations), la tablette principale est toujours membre.
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `pairings/${PAIRING}`), {
    expiresAt: Timestamp.fromMillis(Date.now() - 48 * 3600 * 1000),
  }));
  const membre = { name: 'Tablette', role: 'tablette', pairing: PAIRING, canCall: true, joinedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(tablette('tab-appels'), `families/${FID}/members/tab-appels`), membre));
  // Pas le compte principal hors délai, ni un autre compte.
  await assertFails(setDoc(doc(tablette('pirate'), `families/${FID}/members/pirate`), membre));
  // Tablette principale retirée de la famille : plus d'entrée possible.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `families/${FID}/members/tab`), { name: 'Tablette', role: 'tablette', pairing: 'AUTRE1234' });
    await deleteDoc(doc(db, `families/${FID}/members/tab-appels`));
  });
  await assertFails(setDoc(doc(tablette('tab-appels'), `families/${FID}/members/tab-appels`), membre));
});

test('la tablette crée son code ; seul le serveur réserve et confirme', async () => {
  const db = tablette('tab2');
  const code = {
    status: 'waiting', tabletUid: 'tab2', callsUid: 'tab2-appels', name: 'Tablette', serie: 'SERIE1',
    createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000),
  };
  await assertSucceeds(setDoc(doc(db, 'pairings/NEWC0DE2'), code));
  await assertFails(setDoc(doc(db, 'pairings/NEWC0DE3'), { ...code, status: 'reserved' }));
  await assertFails(updateDoc(doc(proche('paul'), 'pairings/NEWC0DE2'), { status: 'reserved', claimedBy: 'paul', claimedName: 'Paul' }));
});

// 19/11 : la tablette donne son jeton de réveil à la création de son code (le serveur la prévient au lieu qu'elle
// relise sans arrêt). Une chaîne seulement, jamais changée après, et lue par la tablette et l'admin seulement.
test('jeton de réveil du jumelage : écrit par la tablette à la création, une chaîne, jamais modifié ensuite', async () => {
  const db = tablette('tab7');
  const code = {
    status: 'waiting', tabletUid: 'tab7', callsUid: 'tab7-appels', name: 'Tablette', serie: 'SERIE7',
    createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000),
  };
  await assertSucceeds(setDoc(doc(db, 'pairings/PUSH2345'), { ...code, push: 'jeton-fcm-de-tab7' }));
  await assertFails(setDoc(doc(db, 'pairings/PUSH2346'), { ...code, push: 42 }));
  await assertFails(setDoc(doc(db, 'pairings/PUSH2346'), { ...code, push: '' }));
  await assertFails(setDoc(doc(db, 'pairings/PUSH2346'), { ...code, push: 'x'.repeat(4097) }));
  await assertFails(setDoc(doc(db, 'pairings/PUSH2346'), { ...code, push: 'jeton', autre: 1 }));
  await assertFails(updateDoc(doc(db, 'pairings/PUSH2345'), { push: 'un-autre-jeton' }));
  await assertFails(updateDoc(doc(tablette('voleur'), 'pairings/PUSH2345'), { push: 'jeton-du-voleur' }));
  await assertFails(getDoc(doc(proche('paul'), 'pairings/PUSH2345')));
  await assertSucceeds(getDoc(doc(db, 'pairings/PUSH2345')));
});

// A29 (Tanguy 12/11) : « il ne doit y avoir aucune trace de l'ancien parcours », seul Papote relie une tablette.
// Un responsable ne réclame plus une tablette pour sa famille, la tablette n'accepte plus de réclamation, et un proche
// ne liste plus les réservations faites à son nom. La tablette garde « Recommencer » sur une réservation de Papote.
test('A29 : aucune appli de client ne relie une tablette, même un responsable pour sa propre famille', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const base = { tabletUid: 'tab9', callsUid: 'tab9-appels', name: 'Tablette', createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000) };
    await setDoc(doc(db, 'pairings/ATTE2345'), { ...base, status: 'waiting' });
    await setDoc(doc(db, 'pairings/RECL2345'), { ...base, status: 'claimed', fid: FID, familyName: 'Mamie Emma', claimedBy: 'julie', claimedName: 'Julie' });
    await setDoc(doc(db, 'pairings/RESA2345'), { ...base, status: 'reserved', claimedBy: 'julie', claimedName: 'Julie' });
  });
  const julie = proche('julie');
  await assertFails(updateDoc(doc(julie, 'pairings/ATTE2345'), { status: 'claimed', fid: FID, familyName: 'Mamie Emma', claimedBy: 'julie', claimedName: 'Julie' }));
  await assertFails(updateDoc(doc(julie, 'pairings/ATTE2345'), { status: 'confirmed', fid: FID }));
  await assertFails(updateDoc(doc(tablette('tab9'), 'pairings/RECL2345'), { status: 'confirmed' }));
  await assertFails(updateDoc(doc(tablette('tab9'), 'pairings/RECL2345'), { status: 'refused' }));
  await assertFails(getDocs(query(collection(julie, 'pairings'), where('claimedBy', '==', 'julie'))));
  // La tablette, devant soi, peut toujours recommencer une réservation faite par Papote.
  await assertSucceeds(updateDoc(doc(tablette('tab9'), 'pairings/RESA2345'), { status: 'cancelled' }));
});

// « Installer la carte SIM » (13/11) : le serveur écrit l'ordre dans le code de la tablette, la tablette y répond par
// simTest (ce seul champ, bien formé, à l'heure du serveur). L'ordre reste au serveur.
test('carte SIM : la tablette écrit simTest dans son code, rien d\'autre ; l\'ordre et les autres comptes refusés', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'pairings/SIMT2345'), {
      status: 'waiting', tabletUid: 'tab7', callsUid: 'tab7-appels', name: 'Tablette', serie: 'S7', createdAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000), ordre: { id: 'o1', type: 'simTest', demandeLe: Timestamp.now(), simAttendue: '8933150000000001234' },
    });
  });
  const ref = (db) => doc(db, 'pairings/SIMT2345');
  const ok = () => ({
    id: 'o1', le: serverTimestamp(), iccid: '8933150000000001234', mcc: '208', mnc: '01', operateur: 'Orange', etat: 'ok',
    inscrite: true, itinerance: false, donnees: { ok: true, ms: 230 },
  });
  await assertSucceeds(updateDoc(ref(tablette('tab7')), { simTest: ok() }));
  await assertSucceeds(updateDoc(ref(tablette('tab7')), { simTest: { id: 'o1-apres-pin', le: serverTimestamp(), etat: 'absente', iccid: null, mcc: null, mnc: null, operateur: null, inscrite: false, itinerance: false, donnees: { ok: false, ms: null } } }));
  await assertSucceeds(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), mcc: 208, mnc: 1 } }), 'mcc et mnc en nombres');
  // Pas un autre compte, ni la deuxième session de la tablette, ni un proche.
  await assertFails(updateDoc(ref(tablette('tab7-appels')), { simTest: ok() }));
  await assertFails(updateDoc(ref(tablette('intrus')), { simTest: ok() }));
  await assertFails(updateDoc(ref(proche('julie')), { simTest: ok() }));
  // L'ordre, le statut ou la famille ne s'écrivent pas avec.
  await assertFails(updateDoc(ref(tablette('tab7')), { ordre: { id: 'o2', type: 'simPin', demandeLe: serverTimestamp(), simAttendue: '1' } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: ok(), status: 'confirmed' }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: ok(), fid: 'f' }));
  // Champs vérifiés un par un.
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), etat: 'super' } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), le: Timestamp.fromMillis(Date.now() - 3600e3) } }), 'heure de la tablette');
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), id: '' } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), iccid: 'x'.repeat(33) } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), inscrite: 'oui' } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), itinerance: 1 } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), donnees: { ok: true, ms: 'vite' } } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), donnees: { ok: true, ms: 1, plus: 1 } } }));
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: { ...ok(), ok: true } }), 'pas de champ en plus (le verdict est au serveur)');
  await assertFails(updateDoc(ref(tablette('tab7')), { simTest: 'ok' }));
});

// SMS et appel d'essai (Tanguy, 17/11) : la tablette ajoute sms et appel à son résultat, chacun bien formé.
test('carte SIM : simTest accepte sms et appel bien formés, et rien d\'autre dedans', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'pairings/SIMA2345'), {
      status: 'waiting', tabletUid: 'tab8', callsUid: 'tab8-appels', name: 'Tablette', serie: 'S8', createdAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000),
      ordre: { id: 'o1', type: 'simTest', demandeLe: Timestamp.now(), simAttendue: '8933150000000001234',
        appel: { numero: '+33612345678', secondes: 20, texte: 'Papote : test de la carte SIM de T-001' } },
    });
  });
  const ecrire = (db, plus) => updateDoc(doc(db, 'pairings/SIMA2345'), { simTest: {
    id: 'o1', le: serverTimestamp(), iccid: '8933150000000001234', mcc: '208', mnc: '01', operateur: 'Orange', etat: 'ok',
    inscrite: true, itinerance: false, donnees: { ok: true, ms: 230 }, ...plus,
  } });
  const t8 = tablette('tab8');
  await assertSucceeds(ecrire(t8, { sms: { ok: true, code: -1, ms: 1800 }, appel: { ok: true, secondes: 20 } }));
  await assertSucceeds(ecrire(t8, { sms: { ok: false, code: -1, ms: 30000 }, appel: { ok: false, secondes: 2.5, raison: 'coupe' } }), 'durée réelle à virgule');
  for (const raison of ['refuse', 'sans-permission', 'erreur', 'numero']) {
    await assertSucceeds(ecrire(t8, { sms: { ok: false, code: 0, ms: 0 }, appel: { ok: false, secondes: 0, raison } }), raison);
  }
  await assertSucceeds(ecrire(t8, { sms: null, appel: null }));
  await assertSucceeds(ecrire(t8, { appel: { ok: false, secondes: null, raison: null } }));
  // Champs vérifiés un par un.
  await assertFails(ecrire(t8, { sms: { ok: 'oui', code: -1, ms: 1 } }));
  await assertFails(ecrire(t8, { sms: { ok: true, code: '-1', ms: 1 } }));
  await assertFails(ecrire(t8, { sms: { ok: true, code: -1, ms: -5 } }));
  await assertFails(ecrire(t8, { sms: { ok: true, code: -1, ms: 1, texte: 'x' } }), 'pas de champ en plus dans sms');
  await assertFails(ecrire(t8, { sms: 'ok' }));
  await assertFails(ecrire(t8, { appel: { ok: 1, secondes: 20 } }));
  await assertFails(ecrire(t8, { appel: { ok: true, secondes: '20' } }));
  await assertFails(ecrire(t8, { appel: { ok: true, secondes: 99999 } }));
  await assertFails(ecrire(t8, { appel: { ok: false, secondes: 0, raison: 'autre' } }));
  await assertFails(ecrire(t8, { appel: { ok: true, secondes: 20, numero: '+33612345678' } }), 'pas de champ en plus dans appel');
  await assertFails(ecrire(t8, { appel: true }));
  // Toujours la tablette seule.
  await assertFails(ecrire(tablette('tab8-appels'), { sms: { ok: true, code: -1, ms: 1 }, appel: { ok: true, secondes: 20 } }));
  await assertFails(ecrire(proche('julie'), { sms: { ok: true, code: -1, ms: 1 }, appel: { ok: true, secondes: 20 } }));
});

// Répondeur de la ligne coupé (##002#, Tanguy 19/11) : la tablette l'écrit à part, juste après son test, sur le seul
// champ simTest.repondeur (avec simTest.le à l'heure du serveur), comme Sync.ecrireRepondeur.
test('carte SIM : la tablette ajoute simTest.repondeur bien formé, et rien d\'autre dedans', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'pairings/SIMR2345'), {
      status: 'waiting', tabletUid: 'tab9', callsUid: 'tab9-appels', name: 'Tablette', serie: 'S9', createdAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000),
      ordre: { id: 'o1', type: 'simTest', demandeLe: Timestamp.now(), simAttendue: '8933150000000001234' },
      simTest: { id: 'o1', le: Timestamp.now(), iccid: '8933150000000001234', mcc: '208', mnc: '01', operateur: 'Orange', etat: 'ok',
        inscrite: true, itinerance: false, donnees: { ok: true, ms: 230 } },
    });
  });
  const r = (db) => doc(db, 'pairings/SIMR2345');
  const ecrire = (db, repondeur) => updateDoc(r(db), { 'simTest.repondeur': repondeur, 'simTest.le': serverTimestamp() });
  const t9 = tablette('tab9');
  await assertSucceeds(ecrire(t9, { ok: true, essais: 1 }));
  for (const raison of ['refuse', 'indisponible', 'delai', 'sans-permission', 'sans-reseau', 'occupe', 'erreur', 'envoye']) {
    await assertSucceeds(ecrire(t9, { ok: false, essais: 2, raison }), raison);
  }
  await assertFails(ecrire(t9, { ok: 'oui', essais: 1 }));
  await assertFails(ecrire(t9, { ok: true, essais: 50 }));
  await assertFails(ecrire(t9, { ok: false, essais: 1, raison: 'autre' }));
  await assertFails(ecrire(t9, { ok: true, essais: 1, code: '##002#' }), 'pas de champ en plus');
  await assertFails(ecrire(t9, true));
  await assertFails(updateDoc(r(t9), { 'simTest.repondeur': { ok: true, essais: 1 } }), 'le doit être l\'heure du serveur');
  await assertFails(ecrire(tablette('tab9-appels'), { ok: true, essais: 1 }));
  await assertFails(ecrire(proche('julie'), { ok: true, essais: 1 }));
});


test('envois : autorisés pendant l\'installation et avec un abonnement actif, bloqués une fois résilié', async () => {
  await famille({ statut: 'installation', etape: 'photo' });
  await assertSucceeds(setDoc(doc(proche('julie'), `families/${FID}/posts/p1`), envoi('julie')));
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), {
    abonnement: { statut: 'resilie' }, 'installation.etape': 'fini',
  }));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/p2`), envoi('julie')));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/m1`), envoi('julie', { type: 'message', text: 'Coucou' })));
});

test('anniversaire : photo facultative en JPEG (data URL), rien d\'autre', async () => {
  await famille();
  const db = proche('julie');
  const anniv = (photo) => ({ name: 'Léo', day: 2, month: 11, year: null, createdBy: 'Julie', auteur: 'julie', createdAt: serverTimestamp(), ...(photo === undefined ? {} : { photo }) });
  await assertSucceeds(setDoc(doc(db, `families/${FID}/birthdays/a1`), anniv()));
  await assertSucceeds(setDoc(doc(db, `families/${FID}/birthdays/a2`), anniv('data:image/jpeg;base64,AAAA')));
  await assertSucceeds(setDoc(doc(db, `families/${FID}/birthdays/a3`), anniv(null)));
  await assertFails(setDoc(doc(db, `families/${FID}/birthdays/a4`), anniv('javascript:alert(1)')));
  await assertFails(setDoc(doc(db, `families/${FID}/birthdays/a5`), anniv('data:image/jpeg;base64,' + 'A'.repeat(200001))));
});

test('envois : un inconnu ne peut ni lire ni écrire ; légende limitée à 60 caractères', async () => {
  await famille();
  await assertFails(getDoc(doc(proche('inconnu'), `families/${FID}`)));
  await assertFails(setDoc(doc(proche('inconnu'), `families/${FID}/posts/p1`), envoi('inconnu')));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/p1`), envoi('paul')));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/p1`), envoi('julie', { text: 'x'.repeat(61) })));
  await assertSucceeds(setDoc(doc(proche('julie'), `families/${FID}/posts/p1`), envoi('julie', { text: 'Au parc' })));
});

test('photo : copie légère pour la tablette sur SIM (ap42) acceptée, seulement vers Storage', async () => {
  await famille();
  const leger = { legerUrl: 'https://firebasestorage.googleapis.com/v0/b/papote/o/b.jpg', legerPath: `families/${FID}/media/b.jpg` };
  await assertSucceeds(setDoc(doc(proche('julie'), `families/${FID}/posts/l1`), envoi('julie', leger)));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/l2`), envoi('julie', { ...leger, legerUrl: 'javascript:alert(1)' })));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/l3`), envoi('julie', { ...leger, legerUrl: 'https://exemple.fr/b.jpg' })));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/l4`), envoi('julie', { ...leger, legerPath: 42 })));
});

test('appels : la tablette appelle quand l\'abonnement est actif, pas quand il est suspendu', async () => {
  await famille();
  const appel = {
    callerUid: 'tab', callerName: 'Mamie Emma', calleeUid: 'julie', calleeName: 'Julie',
    state: 'ringing', offer: null, answer: null, createdAt: serverTimestamp(), endedAt: null,
  };
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/calls/c1`), appel));
  // L'offre arrive ensuite, une seule fois, avec le réseau de la tablette (sim ou wifi, rien d'autre).
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/calls/c1`), { offer: { type: 'offer', sdp: 'x', reseau: '5g' } }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/calls/c1`), { offer: { type: 'offer', sdp: 'x', autre: 1 } }));
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/calls/c1`), { offer: { type: 'offer', sdp: 'x', reseau: 'wifi' } }));
  // Forfait SIM entamé : le régime eco, mini ou audio seulement.
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/calls/c3`), appel));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/calls/c3`), { offer: { type: 'offer', sdp: 'x', reseau: 'sim', regime: 'turbo' } }));
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/calls/c3`), { offer: { type: 'offer', sdp: 'x', reseau: 'sim', regime: 'mini' } }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/calls/c1`), { offer: { type: 'offer', sdp: 'y' } }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/c1`), { state: 'accepted', answer: { type: 'answer', sdp: 'x' } }));
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { abonnement: { statut: 'suspendu' } }));
  await assertFails(setDoc(doc(tablette('tab'), `families/${FID}/calls/c2`), appel));
});

// ap12 (Tanguy 19/12) : « Couper le micro » noté sur l'appel en cours, par celui qui appelle ou celui qui a répondu.
test('micro coupé : noté pendant l\'appel par l\'appelant ou celui qui a répondu, booléen seul', async () => {
  await famille();
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  const appel = (etat, extra = {}) => ({ callerUid: 'tab', callerName: 'Mamie Emma', calleeUid: null, calleeName: null, state: etat,
    offer: null, answer: etat === 'accepted' ? { type: 'answer', sdp: 'x', uid: 'julie', name: 'Julie' } : null, createdAt: serverTimestamp(), endedAt: null, ...extra });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/calls/a`), appel('accepted'));
    await setDoc(doc(ctx.firestore(), `families/${FID}/calls/r`), appel('ringing'));
    await setDoc(doc(ctx.firestore(), `families/${FID}/calls/j`), { ...appel('accepted'), callerUid: 'julie', answer: { type: 'answer', sdp: 'x' } });
  });
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/a`), { microCoupe: true }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/a`), { microCoupe: false }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/j`), { microCoupe: true })); // c'est elle qui appelle
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/calls/a`), { microCoupe: true })); // pas dans l'appel
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/calls/r`), { microCoupe: true })); // ça sonne encore
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/calls/a`), { microCoupe: 'oui' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/calls/a`), { microCoupe: true, state: 'ended' }));
});

// Tanguy 17/12 : un appel par la carte SIM, une fois fini, est noté par la tablette pour la cloche des proches.
// Rien ne sonne (jamais « ringing »), seule une tablette l'écrit, et personne ne le modifie ensuite.
test('appels SIM : la tablette note l\'appel fini, un proche ne peut ni l\'écrire ni le faire sonner', async () => {
  await famille();
  const sim = (extra = {}) => ({
    sim: true, callerUid: 'tab', callerName: 'Mamie Emma', calleeUid: 'julie', calleeName: 'Julie',
    state: 'ended', answer: { uid: 'julie', name: 'Julie' }, createdAt: serverTimestamp(), endedAt: serverTimestamp(), ...extra,
  });
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/calls/m1`), sim()));
  // Appel d'un proche vers Mamie, sans réponse.
  const manque = sim({ callerUid: 'julie', callerName: 'Julie', calleeUid: null, calleeName: null, state: 'missed' });
  delete manque.answer;
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/calls/m2`), manque));
  await assertFails(setDoc(doc(tablette('tab'), `families/${FID}/calls/m3`), sim({ state: 'ringing' })));
  await assertFails(setDoc(doc(tablette('tab'), `families/${FID}/calls/m4`), sim({ calleeUid: null, calleeName: 'SOS' })));
  await assertFails(setDoc(doc(tablette('tab'), `families/${FID}/calls/m5`), sim({ offer: null })));
  await assertFails(setDoc(doc(tablette('tab'), `families/${FID}/calls/m6`), sim({ callerUid: 'julie' })));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/calls/m7`), sim({ callerUid: 'julie', calleeUid: null, calleeName: null })));
  // Une fois noté, personne ne le remet à sonner.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/calls/m2`), { state: 'ringing' }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/calls/m1`), { state: 'ringing' }));
  assert.ok((await getDoc(doc(proche('julie'), `families/${FID}/calls/m1`))).exists());
});

// A47 (Tanguy 12/11) : le SOS est lancé par la tablette seule. Un proche ne peut ni créer un appel marqué SOS
// ('SOS', 'SOS 2' : functions/appels.js essaiSos), ni relancer un SOS fini (ringing → missed : l'alerte à toute la famille).
test('appels SOS : seule la tablette en crée ; un proche ne relance pas un SOS fini', async () => {
  await famille();
  const sos = (uid, calleeName) => ({
    callerUid: uid, callerName: 'Mamie Emma', calleeUid: null, calleeName,
    state: 'ringing', offer: null, answer: null, createdAt: serverTimestamp(), endedAt: null,
  });
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/calls/s1`), sos('tab', 'SOS')));
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/calls/s2`), sos('tab', 'SOS 2')));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/calls/s3`), sos('julie', 'SOS')));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/calls/s4`), sos('julie', 'SOS 2')));
  // Un appel ordinaire du proche (vers la tablette, sans calleeName) reste possible.
  await assertSucceeds(setDoc(doc(proche('julie'), `families/${FID}/calls/s5`), { ...sos('julie', null), callerName: 'Julie', calleeName: null }));
  // Le proche répond à un SOS qui sonne, ou le refuse : permis.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/s1`), { state: 'missed' }));
  // … mais ne le remet pas à sonner, ni ne change son marquage.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/calls/s1`), { state: 'ringing' }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/calls/s1`), { state: 'ringing' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/calls/s5`), { calleeName: 'SOS 2' }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/s2`), { state: 'accepted', answer: { type: 'answer', sdp: 'x' } }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/s2`), { state: 'ended' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/calls/s2`), { state: 'ringing' }));
  // Un appel ordinaire fini peut toujours être remis à sonner comme avant (rien d'autre ne change).
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/s5`), { state: 'ended' }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/calls/s5`), { state: 'ringing' }));
});

test('SOS jamais parti (members/{uid}.sosRetard) : la tablette seule, sur sa fiche, forme fixe', async () => {
  await famille();
  const retard = (extra = {}) => ({ debut: Date.now() - 60e3, sur: true, envoi: Date.now(), ...extra });
  const tab = doc(tablette('tab'), `families/${FID}/members/tab`);
  await assertSucceeds(updateDoc(tab, { sosRetard: retard() }));
  await assertSucceeds(updateDoc(tab, { sosRetard: retard({ sur: false }) }));
  await assertFails(updateDoc(tab, { sosRetard: retard({ debut: 0 }) }));
  await assertFails(updateDoc(tab, { sosRetard: retard({ envoi: 'x' }) }));
  await assertFails(updateDoc(tab, { sosRetard: retard({ sur: 'oui' }) }));
  await assertFails(updateDoc(tab, { sosRetard: retard({ nom: 'x' }) }));
  await assertFails(updateDoc(tab, { sosRetard: retard(), role: 'famille' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { sosRetard: retard() }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { sosRetard: retard() }));
});

test('SOS sur la fiche de la tablette (members/{uid}.sos) : la tablette seule, sur sa fiche, forme fixe ; sosPris jamais écrit par une appli', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), { name: 'Paul', role: 'famille', uid: 'paul', email: 'paul@exemple.fr', status: 'active' });
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/tab-appels`), { name: 'Tablette', role: 'tablette', pairing: PAIRING });
  });
  const debut = Date.now();
  const sos = (extra = {}) => ({ debut, fin: '', uid: '', nom: '', ...extra });
  const tab = doc(tablette('tab'), `families/${FID}/members/tab`);
  // La tablette : SOS parti, puis chacune des trois fins.
  await assertSucceeds(updateDoc(tab, { sos: sos() }));
  await assertSucceeds(updateDoc(tab, { sos: sos({ fin: 'repondu', uid: 'julie', nom: 'Julie' }) }));
  await assertSucceeds(updateDoc(tab, { sos: sos({ fin: 'arrete' }) }));
  await assertSucceeds(updateDoc(tab, { sos: sos({ fin: 'pris', uid: 'paul', nom: 'Paul' }) }));
  // Forme refusée : fin inconnue, debut pas entier, champ en trop ou manquant, nom trop long, pas une fiche.
  await assertFails(updateDoc(tab, { sos: sos({ fin: 'fini' }) }));
  await assertFails(updateDoc(tab, { sos: sos({ debut: String(debut) }) }));
  await assertFails(updateDoc(tab, { sos: sos({ debut: 0 }) }));
  await assertFails(updateDoc(tab, { sos: { ...sos(), tel: '0612345678' } }));
  await assertFails(updateDoc(tab, { sos: { debut, fin: '', uid: '' } }));
  await assertFails(updateDoc(tab, { sos: sos({ nom: 'x'.repeat(41) }) }));
  await assertFails(updateDoc(tab, { sos: 'en cours' }));
  // sos avec un autre champ que la tablette ne peut pas écrire (role) : refusé.
  await assertFails(updateDoc(tab, { sos: sos(), role: 'famille' }));
  // Personne d'autre : un proche (même responsable) sur la fiche de la tablette, ni sur la sienne ; l'autre compte de la
  // tablette sur la fiche principale.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), { sos: sos() }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/tab`), { sos: sos({ fin: 'pris', uid: 'paul', nom: 'Paul' }) }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { sos: sos() }));
  await assertFails(updateDoc(doc(tablette('tab-appels'), `families/${FID}/members/tab`), { sos: sos() }));
  // Les proches lisent le SOS de la tablette.
  await assertSucceeds(getDoc(doc(proche('paul'), `families/${FID}/members/tab`)));
  // « Je m'en occupe » (families/{fid}.sosPris) : écrit par le serveur seulement, lu par les membres.
  const pris = { uid: 'julie', nom: 'Julie', le: serverTimestamp(), debut };
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosPris: pris }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosPris: pris, rev: 2 }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { sosPris: pris }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), { sosPris: pris }));
  await assertFails(updateDoc(doc(admin(), `families/${FID}`), { sosPris: pris }));
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { sosPris: { ...pris, le: Timestamp.now() } }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { sosPris: deleteField() }));
  assert.strictEqual((await getDoc(doc(proche('paul'), `families/${FID}`))).get('sosPris.nom'), 'Julie');
  assert.strictEqual((await getDoc(doc(tablette('tab'), `families/${FID}`))).get('sosPris.uid'), 'julie');
});

// Tableau de bord (badge admin) : ordres à la tablette, fiche de membre, journal, volumes.
const admin = (uid = 'tanguy') => env.authenticatedContext(uid, {
  email: `${uid}@exemple.fr`, email_verified: true, admin: true, firebase: { sign_in_provider: 'google.com' },
}).firestore();

// Personnes de l'admin (21/12) : une personne ajoutée porte « espaces » dans son badge et n'écrit que là.
const personneAdmin = (uid, espaces, extra = {}) => env.authenticatedContext(uid, {
  email: `${uid}@exemple.fr`, email_verified: true, admin: true, espaces, ...extra, firebase: { sign_in_provider: 'google.com' },
}).firestore();

test('personnes de l\'admin : chacune écrit dans son espace seulement ; le badge d\'origine partout', async () => {
  await famille();
  const lea = personneAdmin('lea', ['stock']);
  const marc = personneAdmin('marc', ['compta']);
  const anna = personneAdmin('anna', ['exploitation']);
  // Photos, vidéos et messages des familles : exploitation (ou le badge d'origine), ni le stock ni la compta.
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/posts/pa1`), { ...envoi('julie'), createdAt: Timestamp.now() }));
  await assertFails(getDoc(doc(lea, `families/${FID}/posts/pa1`)));
  await assertFails(getDoc(doc(marc, `families/${FID}/posts/pa1`)));
  await assertFails(getDoc(doc(marc, `families/${FID}/posts/pa1/media/image`)));
  await assertSucceeds(getDoc(doc(anna, `families/${FID}/posts/pa1`)));
  await assertSucceeds(getDoc(doc(admin(), `families/${FID}/posts/pa1`)));
  await assertSucceeds(getDoc(doc(admin(), `families/${FID}/posts/pa1/media/image`)));
  // Ordres à la tablette : stock ou exploitation, pas la compta.
  await assertSucceeds(setDoc(doc(lea, `families/${FID}/commands/s1`), ordre('lea')));
  await assertSucceeds(setDoc(doc(anna, `families/${FID}/commands/s2`), ordre('anna')));
  await assertFails(setDoc(doc(marc, `families/${FID}/commands/s3`), ordre('marc')));
  // Nom de la famille et proche retiré : exploitation seulement.
  await assertFails(updateDoc(doc(lea, `families/${FID}`), { name: 'Mamie Rose' }));
  await assertFails(updateDoc(doc(marc, `families/${FID}`), { name: 'Mamie Rose' }));
  await assertSucceeds(updateDoc(doc(anna, `families/${FID}`), { name: 'Mamie Rose' }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(deleteDoc(doc(lea, `families/${FID}/members/paul`)));
  // Volumes : exploitation ou stock.
  await assertSucceeds(updateDoc(doc(lea, `families/${FID}`), { volume: 50 }));
  await assertFails(updateDoc(doc(marc, `families/${FID}`), { volume: 60 }));
  // Ancienne tablette retirée : stock seulement.
  await assertFails(deleteDoc(doc(anna, `families/${FID}/members/tab`)));
  await assertSucceeds(deleteDoc(doc(lea, `families/${FID}/members/tab`)));
  // Supprimer la famille : exploitation seulement.
  await assertFails(deleteDoc(doc(lea, `families/${FID}`)));
  await assertSucceeds(deleteDoc(doc(anna, `families/${FID}`)));
  // Espace Validation : responsable ou propriétaire.
  await assertFails(setDoc(doc(anna, 'validation/etat'), { e: {} }, { merge: true }));
  await assertSucceeds(setDoc(doc(personneAdmin('zoe', ['exploitation', 'stock', 'compta'], { responsable: true }), 'validation/etat'), { e: {} }, { merge: true }));
  await assertSucceeds(setDoc(doc(admin(), 'validation/etat'), { e: {} }, { merge: true }));
  // La liste des personnes de l'admin ne se lit ni ne s'écrit depuis un navigateur (serveur seulement).
  for (const db of [admin(), lea, proche('julie')]) {
    await assertFails(getDoc(doc(db, 'adminPersonnes/lea@exemple.fr')));
    await assertFails(setDoc(doc(db, 'adminPersonnes/eve@exemple.fr'), { prenom: 'Ève', espaces: ['compta'] }));
  }
});

test('luminosité de jour changée depuis l\'admin (23/12) : exploitation ou badge d\'origine, 40 à 100, rien d\'autre', async () => {
  await famille();
  const lea = personneAdmin('lea', ['stock']);
  const marc = personneAdmin('marc', ['compta']);
  const anna = personneAdmin('anna', ['exploitation']);
  await assertSucceeds(updateDoc(doc(admin(), `families/${FID}`), { luminosite: 100, rev: increment(1) }));
  await assertSucceeds(updateDoc(doc(anna, `families/${FID}`), { luminosite: 40, rev: increment(1) }));
  await assertFails(updateDoc(doc(lea, `families/${FID}`), { luminosite: 80, rev: increment(1) }));
  await assertFails(updateDoc(doc(marc, `families/${FID}`), { luminosite: 80, rev: increment(1) }));
  for (const v of [39, 101, 70.5, '70', null]) await assertFails(updateDoc(doc(admin(), `families/${FID}`), { luminosite: v, rev: increment(1) }));
  await assertFails(updateDoc(doc(admin(), `families/${FID}`), { luminosite: 70, abonnement: { statut: 'offert' } }));
});

test('erreurs signalées par les applis : l\'admin les lit une par une ; ni un proche ni la tablette, et personne n\'écrit', async () => {
  await famille();
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'incidentsAppels/i1'), { uid: 'julie', cote: 'famille', raison: 'erreur-appli', detail: 'stockage : x', le: Timestamp.now() }));
  await assertSucceeds(getDoc(doc(admin(), 'incidentsAppels/i1')));
  await assertSucceeds(getDocs(collection(admin(), 'incidentsAppels')));
  await assertFails(getDoc(doc(proche('julie'), 'incidentsAppels/i1')));
  await assertFails(getDoc(doc(tablette('tab'), 'incidentsAppels/i1')));
  await assertFails(setDoc(doc(admin(), 'incidentsAppels/i2'), { uid: 'tanguy' }));
  await assertFails(setDoc(doc(proche('julie'), 'incidentsAppels/i3'), { uid: 'julie' }));
});

test('tableau de bord : ordres à la tablette (redémarrer, état, mise à jour, canal, remise à zéro)', async () => {
  await famille();
  const ordre = (extra) => ({ type: 'restart', target: 'tab', createdBy: 'tanguy', createdAt: serverTimestamp(), state: 'pending', ...extra });
  await assertSucceeds(setDoc(doc(admin(), `families/${FID}/commands/o1`), ordre()));
  await assertSucceeds(setDoc(doc(admin(), `families/${FID}/commands/o2`), ordre({ type: 'maj' })));
  await assertSucceeds(setDoc(doc(admin(), `families/${FID}/commands/o3`), ordre({ type: 'canal', canal: 'test' })));
  await assertSucceeds(setDoc(doc(admin(), `families/${FID}/commands/o4`), ordre({ type: 'usine', serie: 'Tab60P15EEA026347' })));
  // Tablette perdue : verrouiller / déverrouiller, toujours avec le n° de série.
  await assertSucceeds(setDoc(doc(admin(), `families/${FID}/commands/o5`), ordre({ type: 'verrouiller', serie: 'Tab60P15EEA026347' })));
  await assertSucceeds(setDoc(doc(admin(), `families/${FID}/commands/o6`), ordre({ type: 'deverrouiller', serie: 'Tab60P15EEA026347' })));
  // « Redire Bonjour » (remise en main propre, 10/12) : admin seulement.
  await assertSucceeds(setDoc(doc(admin(), `families/${FID}/commands/o7`), ordre({ type: 'bonjour' })));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/commands/k8`), { ...ordre({ type: 'bonjour' }), createdBy: 'julie' }));
  await assertFails(setDoc(doc(admin(), `families/${FID}/commands/k0`), ordre({ type: 'verrouiller' })));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/commands/k7`), { ...ordre({ type: 'verrouiller', serie: 'X1234' }), createdBy: 'julie' }));
  // Garde-fous : canal inconnu, remise à zéro sans n° de série, ordre d'un autre, wifi (réservé à la famille), état faux.
  await assertFails(setDoc(doc(admin(), `families/${FID}/commands/k1`), ordre({ type: 'canal', canal: 'beta' })));
  await assertFails(setDoc(doc(admin(), `families/${FID}/commands/k2`), ordre({ type: 'usine' })));
  await assertFails(setDoc(doc(admin(), `families/${FID}/commands/k3`), ordre({ createdBy: 'julie' })));
  await assertFails(setDoc(doc(admin(), `families/${FID}/commands/k4`), ordre({ type: 'wifi', ssid: 'Box', security: 'wpa2', password: 'x' })));
  await assertFails(setDoc(doc(admin(), `families/${FID}/commands/k5`), ordre({ state: 'done' })));
  // Un proche sans badge ne peut pas envoyer « maj » ni « usine » (pas dans sa liste).
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/commands/k6`), { ...ordre({ type: 'usine', serie: 'X1234' }), createdBy: 'julie' }));
  // La tablette répond : « running » (redémarrage en cours) puis « done » ; l'admin lit et efface.
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/commands/o1`), { state: 'running', result: 'La tablette redémarre…', doneAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/commands/o1`), { state: 'done', result: 'Revenue en 38 s', doneAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/commands/o2`), { state: 'bizarre' }));
  await assertSucceeds(getDoc(doc(admin(), `families/${FID}/commands/o1`)));
  await assertSucceeds(deleteDoc(doc(admin(), `families/${FID}/commands/o1`)));
  await assertFails(getDoc(doc(proche('paul'), `families/${FID}/commands/o2`)));
});

test('tableau de bord : « Vu » sur l\'alerte réseau mobile, sur la fiche de la tablette seulement', async () => {
  await famille();
  const vu = (extra) => ({ reseauVu: { niveau: 1, dbm: -112, le: Date.now(), ...extra } });
  await assertSucceeds(updateDoc(doc(admin(), `families/${FID}/members/tab`), vu()));
  await assertSucceeds(updateDoc(doc(admin(), `families/${FID}/members/tab`), vu({ niveau: 3, dbm: null })));
  // La tablette continue d'écrire ses relevés sur sa fiche.
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/members/tab`), { battery: { level: 80, charging: true } }));
  // Rien d'autre sur la fiche, pas sur la fiche d'un proche, pas par un proche, pas de champ en plus.
  await assertFails(updateDoc(doc(admin(), `families/${FID}/members/tab`), { ...vu(), name: 'X' }));
  await assertFails(updateDoc(doc(admin(), `families/${FID}/members/julie`), vu()));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/tab`), vu()));
  await assertFails(updateDoc(doc(admin(), `families/${FID}/members/tab`), vu({ note: 'x' })));
  await assertFails(updateDoc(doc(admin(), `families/${FID}/members/tab`), vu({ niveau: 'faible' })));
  await assertFails(updateDoc(doc(admin(), `families/${FID}/members/tab`), { reseauVu: 'vu' }));
});

test('tableau de bord : fiche de la tablette, journal et volumes', async () => {
  await famille();
  await assertSucceeds(getDoc(doc(admin(), `families/${FID}/members/tab`)));
  await assertFails(getDoc(doc(proche('paul'), `families/${FID}/members/tab`)));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/logs/tab`), { lines: 'ok', version: '2.99.99' }));
  await assertSucceeds(getDoc(doc(admin(), `families/${FID}/logs/tab`)));
  await assertFails(getDoc(doc(proche('paul'), `families/${FID}/logs/tab`)));
  // Le journal est pour Papote seulement : même le responsable de la famille ne le lit pas (Tanguy, 08/12).
  await assertFails(getDoc(doc(proche('julie'), `families/${FID}/logs/tab`)));
  await assertFails(getDocs(collection(proche('julie'), `families/${FID}/logs`)));
  await assertSucceeds(updateDoc(doc(admin(), `families/${FID}`), { volume: 70, volumeAppel: 100, volumeSonnerie: 90, rev: 1 }));
  await assertFails(updateDoc(doc(admin(), `families/${FID}`), { volume: 5 }));
  await assertFails(updateDoc(doc(admin(), `families/${FID}`), { volume: 80, name: 'X' }));
  // Bouton « Raccrocher » de la tablette (13/12) : l'admin seul, un vrai oui/non.
  await assertSucceeds(updateDoc(doc(admin(), `families/${FID}`), { sansRaccrocher: true, rev: 2 }));
  await assertSucceeds(updateDoc(doc(admin(), `families/${FID}`), { sansRaccrocher: false, rev: 3 }));
  await assertFails(updateDoc(doc(admin(), `families/${FID}`), { sansRaccrocher: 'oui' }));
  // Un responsable aussi (Réglages de l'appli) ; un simple proche non, et jamais autre chose qu'un oui/non.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { sansRaccrocher: true, rev: 4 }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sansRaccrocher: 1, rev: 5 }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { sansRaccrocher: false, rev: 5 }));
});

test('espace Validation : l\'administrateur seul lit et écrit ses choix', async () => {
  const choix = { e: { xabc: { s: 'ok', c: '', h: 'h1', t: 1 } } };
  await assertSucceeds(setDoc(doc(admin(), 'validation/etat'), choix, { merge: true }));
  await assertSucceeds(getDoc(doc(admin(), 'validation/etat')));
  await assertFails(getDoc(doc(proche('julie'), 'validation/etat')));
  await assertFails(setDoc(doc(proche('julie'), 'validation/etat'), choix, { merge: true }));
  await assertFails(getDoc(doc(tablette('tab'), 'validation/etat')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'validation/etat')));
});

test('installation par QR : jetons et clés de tablette jamais lus ni écrits par une appli, même admin', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'installations/J'), { serie: null });
    await setDoc(doc(ctx.firestore(), 'clesTablettes/E'), { serie: 'S1' });
  });
  for (const db of [admin(), proche('julie'), tablette('tab'), env.unauthenticatedContext().firestore()]) {
    for (const chemin of ['installations/J', 'clesTablettes/E']) {
      await assertFails(getDoc(doc(db, chemin)));
      await assertFails(setDoc(doc(db, chemin), { serie: 'S2' }));
    }
    await assertFails(getDocs(collection(db, 'installations')));
  }
});

// Réglages de l'admin (gestion/reglages : numéro d'essai du test de la carte SIM, adresse d'expédition…) : jamais lus
// ni écrits par une appli, même admin. L'admin passe par ses fonctions (gestionStock simNumero, gestionReglages).
test('réglages de l\'admin (numéro d\'essai) : fermés à toutes les applis', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'gestion/reglages'), { numeroEssai: '+33612345678' }));
  for (const db of [admin(), proche('julie'), tablette('tab'), env.unauthenticatedContext().firestore()]) {
    await assertFails(getDoc(doc(db, 'gestion/reglages')));
    await assertFails(setDoc(doc(db, 'gestion/reglages'), { numeroEssai: '+33712345678' }, { merge: true }));
    await assertFails(getDocs(collection(db, 'gestion')));
  }
});

// Case « Hors-forfait bloqué chez l'opérateur » (Tanguy, 19/11 : sims/{id}.horsForfaitBloque, avec horsForfaitBloqueLe et
// horsForfaitBloquePar) : écrite seulement par le serveur (gestionSim, qui note la date et l'auteur), comme tout le
// registre des cartes SIM. Personne ne la coche en écrivant directement dans la base, pas même un compte admin :
// sinon une tablette pourrait partir avec une ligne cochée sans trace de qui l'a fait.
test('cartes SIM : « Hors-forfait bloqué » jamais écrit ni lu en direct, même par l\'admin', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'sims/s1'), { numero: '07 00 00 00 01', statut: 'active' }));
  const coche = { horsForfaitBloque: true, horsForfaitBloqueLe: Date.now(), horsForfaitBloquePar: 'tanguy@exemple.fr' };
  const adminDb = () => env.authenticatedContext('tanguy', { email: 'tanguy@exemple.fr', email_verified: true, admin: true, firebase: { sign_in_provider: 'google.com' } }).firestore();
  for (const [qui, db] of [['admin', adminDb()], ['proche', proche('julie')], ['tablette', tablette('tab')]]) {
    await assertFails(updateDoc(doc(db, 'sims/s1'), coche), `${qui} : pas de case cochée en direct`);
    await assertFails(updateDoc(doc(db, 'sims/s1'), { horsForfaitBloque: true }), `${qui} : pas même le seul champ`);
    await assertFails(setDoc(doc(db, 'sims/s2'), { numero: '07 00 00 00 02', ...coche }), `${qui} : pas de nouvelle ligne cochée`);
    await assertFails(getDoc(doc(db, 'sims/s1')), `${qui} : le registre se lit par le serveur`);
  }
  // Rien n'a bougé.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const l = (await getDoc(doc(ctx.firestore(), 'sims/s1'))).data();
    assert.strictEqual(l.horsForfaitBloque, undefined);
  });
});

test('commandes et abonnement : jamais écrits par l\'appli', async () => {
  await famille();
  await assertFails(getDoc(doc(proche('julie'), 'commandes/sub_1')));
  await assertFails(setDoc(doc(proche('julie'), 'commandes/sub_1'), { fid: FID }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { abonnement: { statut: 'offert' } }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { nbProches: 0 }));
});

// ---------- Qui peut voir ou modifier quelle famille (inspection du 30/10) ----------

const FID2 = 'famille-rose';
// Deuxième famille (Ève et sa tablette), et dans la famille d'Emma : Paul responsable désigné, Léa simple proche,
// Marc arrivé avec le code, en attente.
async function deuxFamilles() {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `families/${FID}`), { admins: ['paul'] }, { merge: true });
    await setDoc(doc(db, `families/${FID}/members/paul`), fiche('paul', { status: 'active' }));
    await setDoc(doc(db, `families/${FID}/members/lea`), fiche('lea', { name: 'Léa', status: 'active' }));
    await setDoc(doc(db, `families/${FID}/members/marc`), fiche('marc', { name: 'Marc', status: 'pending' }));
    await setDoc(doc(db, `families/${FID}/posts/p1`), { ...envoi('julie'), createdAt: Timestamp.now() });
    await setDoc(doc(db, `families/${FID}/commands/o1`), { type: 'status', target: 'tab', createdBy: 'paul', createdAt: Timestamp.now(), state: 'pending' });
    await setDoc(doc(db, `families/${FID}/logs/tab`), { lines: 'ok', version: '2.99.99' });
    await setDoc(doc(db, `families/${FID}/members/julie/private/push`), { tablette: 'jeton-julie' });
    await setDoc(doc(db, `families/${FID2}`), { name: 'Mamie Rose', code: 'ROSE2345', createdBy: 'eve', abonnement: { statut: 'actif' }, nbProches: 1 });
    await setDoc(doc(db, `invites/ROSE2345`), { fid: FID2, createdBy: 'eve' });
    await setDoc(doc(db, `families/${FID2}/members/eve`), fiche('eve', { name: 'Ève', code: 'ROSE2345', status: 'active' }));
    await setDoc(doc(db, `families/${FID2}/members/tab2`), { name: 'Tablette', role: 'tablette', pairing: 'AUTRE1234' });
  });
}
const ordre = (createdBy, extra = {}) => ({ type: 'restart', target: 'tab', createdBy, createdAt: serverTimestamp(), state: 'pending', ...extra });
const appel = (callerUid) => ({ callerUid, callerName: 'Ève', calleeUid: 'tab', calleeName: 'Tablette', state: 'ringing', offer: null, answer: null, createdAt: serverTimestamp(), endedAt: null });
const rappel = (createdBy) => ({ title: 'Cachet', kind: 'medicament', time: '12:00', repeat: 'daily', createdBy, auteur: createdBy, createdAt: serverTimestamp() });

test('une autre famille : Ève (responsable chez Rose) ne voit ni n\'écrit rien chez Emma', async () => {
  await deuxFamilles();
  const eve = proche('eve');
  await assertFails(getDoc(doc(eve, `families/${FID}`)));
  await assertFails(getDoc(doc(eve, `families/${FID}/posts/p1`)));
  await assertFails(getDocs(collection(eve, `families/${FID}/posts`)));
  await assertFails(getDocs(collection(eve, `families/${FID}/members`)));
  await assertFails(getDoc(doc(eve, `families/${FID}/members/julie`)));
  await assertFails(getDoc(doc(eve, `families/${FID}/logs/tab`)));
  await assertFails(getDoc(doc(eve, `families/${FID}/commands/o1`)));
  await assertFails(getDoc(doc(eve, `families/${FID}/members/julie/private/push`)));
  await assertFails(setDoc(doc(eve, `families/${FID}/posts/p2`), envoi('eve')));
  await assertFails(setDoc(doc(eve, `families/${FID}/reminders/r1`), rappel('eve')));
  await assertFails(setDoc(doc(eve, `families/${FID}/calls/c1`), appel('eve')));
  await assertFails(setDoc(doc(eve, `families/${FID}/commands/o2`), ordre('eve')));
  await assertFails(updateDoc(doc(eve, `families/${FID}`), { veille: { active: true, de: 21, a: 6 }, rev: 2 }));
  await assertFails(updateDoc(doc(eve, `families/${FID}`), { admins: ['eve'] }));
  await assertFails(updateDoc(doc(eve, `families/${FID}`), { name: 'Mamie Ève' }));
  await assertFails(setDoc(doc(eve, `families/${FID}/invitations/ami@exemple.fr`), { email: 'ami@exemple.fr', fid: FID, familyName: 'Mamie Emma', invitedBy: 'Ève', createdAt: serverTimestamp() }));
  await assertFails(deleteDoc(doc(eve, `families/${FID}/members/lea`)));
  await assertFails(updateDoc(doc(eve, `families/${FID}/members/marc`), { status: 'active' }));
  // Ni s'inviter elle-même, ni réclamer la tablette d'Emma pour sa famille, ni lister les codes d'Emma.
  await assertFails(setDoc(doc(eve, `families/${FID}/members/eve`), fiche('eve', { status: 'active' })));
  await assertFails(setDoc(doc(eve, `invites/NOUV3AU2`), { fid: FID, createdBy: 'eve' }));
  await assertFails(getDocs(query(collection(eve, 'invites'), where('fid', '==', FID))));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'pairings/LIBRE123'), {
    status: 'waiting', tabletUid: 'tab3', callsUid: 'tab3-appels', name: 'Tablette', createdAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000),
  }));
  await assertFails(updateDoc(doc(eve, 'pairings/LIBRE123'), { status: 'claimed', fid: FID, familyName: 'Mamie Emma', claimedBy: 'eve', claimedName: 'Ève' }));
  // Même pour sa propre famille : plus aucune appli ne relie une tablette (A29, voir le test dédié).
  await assertFails(updateDoc(doc(eve, 'pairings/LIBRE123'), { status: 'claimed', fid: FID2, familyName: 'Mamie Rose', claimedBy: 'eve', claimedName: 'Ève' }));
  // La requête « mes familles » (fiches membres qui portent mon uid) ne rend que les siennes.
  const miennes = await assertSucceeds(getDocs(query(collectionGroup(eve, 'members'), where('uid', '==', 'eve'))));
  assert.deepStrictEqual(miennes.docs.map((d) => d.ref.path), [`families/${FID2}/members/eve`]);
  await assertFails(getDocs(query(collectionGroup(eve, 'members'), where('uid', '==', 'julie'))));
  // La tablette de Rose ne lit pas la famille d'Emma et ne répond pas à ses ordres.
  await assertFails(getDoc(doc(tablette('tab2'), `families/${FID}`)));
  await assertFails(updateDoc(doc(tablette('tab2'), `families/${FID}/commands/o1`), { state: 'done', result: 'x', doneAt: serverTimestamp() }));
});

test('un proche en attente ne voit que sa fiche, et ne s\'accepte pas lui-même', async () => {
  await deuxFamilles();
  const marc = proche('marc');
  await assertSucceeds(getDoc(doc(marc, `families/${FID}/members/marc`)));
  await assertFails(getDoc(doc(marc, `families/${FID}`)));
  await assertFails(getDocs(collection(marc, `families/${FID}/posts`)));
  await assertFails(getDocs(collection(marc, `families/${FID}/members`)));
  await assertFails(setDoc(doc(marc, `families/${FID}/posts/p9`), envoi('marc')));
  await assertFails(setDoc(doc(marc, `families/${FID}/calls/c9`), appel('marc')));
  await assertFails(updateDoc(doc(marc, `families/${FID}/members/marc`), { status: 'active' }));
  // Un simple proche (Léa) ne l'accepte pas non plus ; un responsable (Paul) si.
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}/members/marc`), { status: 'active' }));
  await assertSucceeds(updateDoc(doc(proche('paul'), `families/${FID}/members/marc`), { status: 'active' }));
  await assertSucceeds(getDoc(doc(marc, `families/${FID}`)));
});

test('invitation par e-mail : à l\'adresse invitée seulement, consommée en entrant ; un proche retiré revient en attente', async () => {
  await deuxFamilles();
  const invitation = { email: 'paulo@exemple.fr', fid: FID, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(proche('julie'), `families/${FID}/invitations/paulo@exemple.fr`), invitation));
  // Une autre adresse ne sert pas de l'invitation ; l'adresse invitée voit la sienne (requête « mes invitations »).
  await assertFails(setDoc(doc(proche('lea2'), `families/${FID}/members/lea2`), fiche('lea2', { status: 'active' })));
  await assertFails(getDocs(query(collectionGroup(proche('lea2'), 'invitations'), where('email', '==', 'paulo@exemple.fr'))));
  const miennes = await assertSucceeds(getDocs(query(collectionGroup(proche('paulo'), 'invitations'), where('email', '==', 'paulo@exemple.fr'))));
  assert.strictEqual(miennes.size, 1);
  // Entrer sans consommer l'invitation : refusé (sinon elle resservirait après un départ). Entrer en l'effaçant : accepté.
  const paulo = proche('paulo');
  await assertFails(setDoc(doc(paulo, `families/${FID}/members/paulo`), fiche('paulo', { status: 'active' })));
  const lot = writeBatch(paulo);
  lot.set(doc(paulo, `families/${FID}/members/paulo`), fiche('paulo', { status: 'active' }));
  lot.delete(doc(paulo, `families/${FID}/invitations/paulo@exemple.fr`));
  await assertSucceeds(lot.commit());
  await assertSucceeds(getDoc(doc(paulo, `families/${FID}`)));
  // Retiré par un responsable : plus d'invitation, il ne revient qu'en attente (le code famille), jamais actif tout seul.
  await assertSucceeds(deleteDoc(doc(proche('paul'), `families/${FID}/members/paulo`)));
  await assertFails(getDoc(doc(proche('paulo'), `families/${FID}`)));
  await assertFails(setDoc(doc(proche('paulo'), `families/${FID}/members/paulo`), fiche('paulo', { status: 'active' })));
  await assertSucceeds(setDoc(doc(proche('paulo'), `families/${FID}/members/paulo`), fiche('paulo', { status: 'pending' })));
  await assertFails(getDoc(doc(proche('paulo'), `families/${FID}`)));
});

// Ordre d'appel du SOS (Réglages, « Ordre d'appel SOS ») : une liste d'uid posée par un responsable, rien d'autre.
test('ordre d\'appel SOS : posé ou effacé par un responsable, jamais par un proche ; liste d\'uid bornée, sans doublon', async () => {
  await deuxFamilles();
  // Julie (propriétaire) et Paul (responsable désigné) : posé, avec le marqueur de la tablette, puis effacé.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: ['paul', 'julie', 'lea'], rev: 3 }));
  await assertSucceeds(updateDoc(doc(proche('paul'), `families/${FID}`), { sosOrdre: ['lea', 'paul'] }));
  await assertSucceeds(updateDoc(doc(proche('paul'), `families/${FID}`), { sosOrdre: deleteField(), rev: 4 }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: [] }));
  // 30 proches au plus : 30 passe, 31 non.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: Array.from({ length: 30 }, (_, i) => `p${i}`) }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: Array.from({ length: 31 }, (_, i) => `p${i}`) }));
  // Léa (proche, pas responsable), Marc (en attente), Ève (autre famille), la tablette : refusé.
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}`), { sosOrdre: ['lea', 'julie'] }));
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}`), { sosOrdre: deleteField() }));
  await assertFails(updateDoc(doc(proche('marc'), `families/${FID}`), { sosOrdre: ['marc'] }));
  await assertFails(updateDoc(doc(proche('eve'), `families/${FID}`), { sosOrdre: ['eve'] }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), { sosOrdre: ['julie'] }));
  // Mal formé : pas une liste, un nombre, une chaîne vide ou trop longue, un doublon.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: 'paul' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: { paul: 1 } }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: ['paul', 12] }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: ['paul', ''] }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: ['x'.repeat(129)] }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: ['paul', 'lea', 'paul'] }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: ['paul/lea'] }));
  // Jamais avec un autre champ (le nom, les responsables) dans la même écriture.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { sosOrdre: ['paul'], admins: ['paul', 'lea'] }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { sosOrdre: ['paul'], createdBy: 'paul' }));
});

test('écran d\'accueil de la tablette (options.accueil) : « heure » ou « visages », par un responsable', async () => {
  await deuxFamilles();
  const options = (accueil) => ({ options: { lecture: true, sos: true, accueil }, rev: 2 });
  for (const a of ['heure', 'visages']) await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), options(a)));
  for (const a of ['', 'autre', 1, true, null]) await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), options(a)));
});

test('vitesse des photos de la tablette (options.diaporama, ap74) : « lent » ou « rapide », par un responsable', async () => {
  await deuxFamilles();
  const options = (diaporama) => ({ options: { lecture: true, sos: true, diaporama }, rev: 2 });
  for (const v of ['lent', 'rapide']) await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), options(v)));
  // Normal = pas de champ.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { options: { lecture: true, sos: true }, rev: 2 }));
  for (const v of ['normal', '', 'LENT', 2, true, null]) await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), options(v)));
  // Léa (proche, pas responsable) : refusé.
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}`), options('lent')));
});

test('son anniversaire à elle (naissance, 21/12) : jour, mois, année, par un responsable seulement', async () => {
  await deuxFamilles();
  const fiche = (naissance) => ({ naissance, rev: 2 });
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), fiche({ day: 3, month: 5, year: 1941 })));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), fiche({ day: 29, month: 2, year: 1940 })));
  for (const n of [{ day: 3, month: 5 }, { day: 0, month: 5, year: 1941 }, { day: 3, month: 13, year: 1941 }, { day: 3, month: 5, year: 1850 },
    { day: '3', month: 5, year: 1941 }, { day: 3, month: 5, year: 1941, name: 'x' }, null, 'mai']) {
    await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), fiche(n)));
  }
  // Avec un autre champ de la fiche : refusé.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { naissance: { day: 3, month: 5, year: 1941 }, name: 'Emma', rev: 2 }));
  // Léa (proche, pas responsable) : refusé.
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}`), fiche({ day: 3, month: 5, year: 1941 })));
});

test('durée d\'affichage sur la tablette (options.dureeAffichage) : 1 à 5 minutes entières, par un responsable', async () => {
  await deuxFamilles();
  const options = (duree) => ({ options: { lecture: true, sos: true, dureeAffichage: duree }, rev: 2 });
  for (const m of [1, 3, 5]) await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), options(m)));
  await assertSucceeds(updateDoc(doc(proche('paul'), `families/${FID}`), options(2)));
  // Sans ce réglage (appli d'avant, tablette à 3 minutes) : toujours accepté.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { options: { lecture: false, sos: true } }));
  // Hors bornes ou mal formé : refusé.
  for (const m of [0, 6, 30, -1, 2.5, '3', true, null, [3]]) await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), options(m)));
  // Léa (proche, pas responsable), Ève (autre famille), la tablette : refusé.
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}`), options(3)));
  await assertFails(updateDoc(doc(proche('eve'), `families/${FID}`), options(3)));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), options(3)));
});

test('responsables : désignés par un responsable, jamais au détriment du propriétaire ; un proche ne touche pas à la liste', async () => {
  await deuxFamilles();
  await assertSucceeds(updateDoc(doc(proche('paul'), `families/${FID}`), { admins: ['paul', 'lea'] }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { admins: ['paul'] }));
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}`), { admins: ['lea', 'marc'] }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { createdBy: 'paul' }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { admins: ['paul'], createdBy: 'paul' }));
  // Onze responsables : refusé (dix au plus).
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { admins: Array.from({ length: 11 }, (_, i) => `r${i}`) }));
  // Le propriétaire ne peut être retiré ni par un responsable, ni par Papote, ni partir lui-même.
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { admins: ['paul'] }));
  await assertFails(deleteDoc(doc(proche('paul'), `families/${FID}/members/julie`)));
  await assertFails(deleteDoc(doc(admin(), `families/${FID}/members/julie`)));
  await assertFails(deleteDoc(doc(proche('julie'), `families/${FID}/members/julie`)));
  // Un responsable retire un proche ou refuse une demande ; un proche part de lui-même ; Papote peut aussi retirer.
  await assertSucceeds(deleteDoc(doc(proche('paul'), `families/${FID}/members/marc`)));
  await assertFails(deleteDoc(doc(proche('lea'), `families/${FID}/members/paul`)));
  await assertSucceeds(deleteDoc(doc(proche('lea'), `families/${FID}/members/lea`)));
  await assertSucceeds(deleteDoc(doc(admin(), `families/${FID}/members/paul`)));
  // Papote désigne un nouveau propriétaire (secours), personne d'autre.
  await assertSucceeds(updateDoc(doc(admin(), `families/${FID}`), { createdBy: 'paul', admins: [] }));
  // Les fiches ne changent ni de rôle ni de compte.
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}/members/lea`), { role: 'tablette' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { uid: 'paul' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/julie`), { email: 'autre@exemple.fr' }));
});

// 6e passe « états de transition » (10/12) : Paul paie l'abonnement (payeurUid, écrit par le serveur). Julie, autre
// responsable, ne peut ni lui retirer son rôle ni le retirer de la famille, et Paul ne part pas de lui-même, tant que
// l'abonnement court : sinon il payait sans plus pouvoir ni régler ni résilier depuis l'appli. Abonnement arrêté : libre.
test('celui qui paie reste responsable et dans la famille tant que l\'abonnement court', async () => {
  await deuxFamilles();
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { payeurUid: 'paul', admins: ['paul', 'lea'] }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { admins: ['lea'] }));
  await assertFails(deleteDoc(doc(proche('julie'), `families/${FID}/members/paul`)));
  await assertFails(deleteDoc(doc(proche('paul'), `families/${FID}/members/paul`)));
  // Le reste ne change pas : Léa perd son rôle, un proche est retiré.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { admins: ['paul'] }));
  await assertSucceeds(deleteDoc(doc(proche('julie'), `families/${FID}/members/marc`)));
  // Le serveur seul écrit payeurUid.
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}`), { payeurUid: 'julie' }));
  // En pause pour impayé : toujours protégé. Abonnement arrêté : plus rien ne le retient.
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { 'abonnement.statut': 'suspendu' }));
  await assertFails(deleteDoc(doc(proche('julie'), `families/${FID}/members/paul`)));
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { 'abonnement.statut': 'resilie' }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}`), { admins: [] }));
  await assertSucceeds(deleteDoc(doc(proche('paul'), `families/${FID}/members/paul`)));
});

test('ordres à la tablette : un responsable de CETTE famille ; la tablette ne répond qu\'aux siens', async () => {
  await deuxFamilles();
  const wifi = (par) => ordre(par, { type: 'wifi', ssid: 'Box', security: 'wpa2' });
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/commands/w1`), wifi('paul')));
  await assertFails(setDoc(doc(proche('lea'), `families/${FID}/commands/w2`), wifi('lea')));
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/commands/w3`), wifi('julie')));
  await assertFails(setDoc(doc(proche('eve'), `families/${FID}/commands/w4`), wifi('eve')));
  // La tablette lit et termine ses ordres (le mot de passe disparaît), pas ceux d'une autre tablette.
  await assertSucceeds(getDoc(doc(tablette('tab'), `families/${FID}/commands/w1`)));
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/commands/w1`), { state: 'done', result: 'ok', issue: 'connectee', doneAt: serverTimestamp(), password: deleteField() }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/commands/w1`), { state: 'failed', issue: 'peut-etre' }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/commands/w1`), { state: 'done', target: 'tab2' }));
  await assertFails(updateDoc(doc(tablette('tab2'), `families/${FID}/commands/o1`), { state: 'done', result: 'x', doneAt: serverTimestamp() }));
  await assertFails(getDoc(doc(tablette('tab2'), `families/${FID}/commands/o1`)));
  // Un ordre visant une autre tablette : elle seule pourrait y répondre, elle ne le lit pas (autre famille).
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/commands/w5`), { ...wifi('paul'), target: 'tab2' }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}/commands/w5`), { state: 'done' }));
  await assertSucceeds(deleteDoc(doc(proche('paul'), `families/${FID}/commands/w5`)));
  await assertFails(deleteDoc(doc(proche('lea'), `families/${FID}/commands/w1`)));
});

test('« Écouter » des Volumes : sonnerie, voix ou appel, de 10 à 100, par un responsable', async () => {
  await deuxFamilles();
  const son = (quoi, extra = {}) => ordre('paul', { type: 'son', quoi, volume: 80, ...extra });
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/commands/s1`), son('sonnerie')));
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/commands/s2`), son('voix', { parle: 'Vous m\'entendez bien ?' })));
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/commands/s3`), son('appel', { parle: 'Vous m\'entendez bien ?' })));
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/commands/s4`), son('musique')));
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/commands/s5`), son('appel', { volume: 5 })));
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/commands/s6`), son('appel', { parle: 'x'.repeat(201) })));
  await assertFails(setDoc(doc(proche('lea'), `families/${FID}/commands/s7`), { ...son('appel'), createdBy: 'lea' }));
  // « Écouter » des Sonneries (Tanguy, 23/11) : la sonnerie ou le son d'arrivée essayé, parmi les sons connus.
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/commands/s8`), son('sonnerie', { son: 'autrefois' })));
  await assertSucceeds(setDoc(doc(proche('paul'), `families/${FID}/commands/s9`), son('arrivee', { son: 'cloche' })));
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/commands/s10`), son('arrivee', { son: 'https://exemple.fr/son.mp3' })));
});

// Tanguy, 14/12 : « Vérifier la caméra ». Un responsable le demande, la tablette visée dit ce qu'elle voit (vue).
test('« Vérifier la caméra » : demandé par un responsable, la tablette répond ce que sa caméra voit, parmi les mots connus', async () => {
  await deuxFamilles();
  const camera = (par, extra = {}) => ordre(par, { type: 'camera', ...extra });
  const c = (id) => `families/${FID}/commands/${id}`;
  await assertSucceeds(setDoc(doc(proche('paul'), c('c1')), camera('paul')));
  await assertFails(setDoc(doc(proche('lea'), c('c2')), camera('lea')));
  await assertFails(setDoc(doc(proche('eve'), c('c3')), camera('eve')));
  await assertFails(setDoc(doc(proche('paul'), c('c4')), camera('paul', { vue: 'bien' })));
  // La tablette : en direct, puis la fin.
  const tab = tablette('tab');
  await assertSucceeds(updateDoc(doc(tab, c('c1')), { state: 'running', vue: 'cherche' }));
  for (const vue of ['personne', 'loin', 'pres', 'haut', 'bas', 'cote', 'bien']) await assertSucceeds(updateDoc(doc(tab, c('c1')), { state: 'running', vue }));
  await assertFails(updateDoc(doc(tab, c('c1')), { state: 'running', vue: 'photo-de-la-piece' }));
  await assertFails(updateDoc(doc(tab, c('c1')), { state: 'running', vue: 'bien', image: 'data:…' }));
  await assertFails(updateDoc(doc(tablette('tab2'), c('c1')), { state: 'running', vue: 'bien' }));
  await assertSucceeds(updateDoc(doc(tab, c('c1')), { state: 'done', result: 'ok', vue: 'bien', doneAt: serverTimestamp() }));
  // Le proche ferme sa fenêtre : l'ordre est retiré (l'écran de la tablette se ferme).
  await assertSucceeds(deleteDoc(doc(proche('paul'), c('c1'))));
});

// Tanguy, 23/11 : son de l'appel et des envois (families/{fid}.sonAppel, sonArrivee), parmi les sons de la tablette.
test('sonneries : trois sons connus par usage, par un responsable seulement', async () => {
  await famille();
  const julie = proche('julie');
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}`), { sonAppel: 'autrefois', sonArrivee: 'cloche', rev: increment(1) }));
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}`), { sonAppel: 'tablette', sonArrivee: 'dingdong', rev: increment(1) }));
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}`), { sonAppel: 'horloge', sonArrivee: 'sonnette' }));
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}`), { sonAppel: 'titania' }));
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}`), { sonAppel: 'classique' }));
  for (const v of [{ sonAppel: 'cloche' }, { sonArrivee: 'autrefois' }, { sonAppel: 'x' }, { sonAppel: 1 }, { sonAppel: 'autrefois', name: 'X' }]) {
    await assertFails(updateDoc(doc(julie, `families/${FID}`), v)).catch((e) => { throw new Error(`${JSON.stringify(v)} : ${e.message}`); });
  }
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { sonAppel: 'autrefois', rev: increment(1) }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), { sonAppel: 'autrefois' }));
});

test('wifi depuis l\'appli (A36) : mot de passe jamais dans l\'ordre, à part, lisible de la seule tablette, expiré', async () => {
  await deuxFamilles();
  const heure = (h) => Timestamp.fromMillis(Date.now() + h * 3_600_000);
  const cmd = (id) => `families/${FID}/commands/${id}`;
  const wifi = (par, extra = {}) => ordre(par, { type: 'wifi', ssid: 'Freebox-Jardin', security: 'wpa2', ...extra });
  const secret = (par, extra = {}) => ({ password: 'bon-mot-de-passe', createdBy: par, expireAt: heure(1), ...extra });
  const envoyer = (db, id, par, extraCmd = {}, extraSecret = {}) => {
    const lot = writeBatch(db);
    lot.set(doc(db, cmd(id)), wifi(par, extraCmd));
    lot.set(doc(db, `${cmd(id)}/secret/wifi`), secret(par, extraSecret));
    return lot.commit();
  };
  // L'ancienne façon (mot de passe dans l'ordre, lisible de tous les responsables) est refusée.
  await assertFails(setDoc(doc(proche('paul'), cmd('v1')), wifi('paul', { password: 'bon-mot-de-passe' })));
  // L'ordre et son secret, ensemble, par un responsable de la famille.
  await assertSucceeds(envoyer(proche('paul'), 's1', 'paul'));
  // Pas un proche sans badge, pas une autre famille, pas au nom d'un autre, pas sur un autre ordre que wifi.
  await assertFails(envoyer(proche('lea'), 's2', 'lea'));
  await assertFails(envoyer(proche('eve'), 's3', 'eve'));
  await assertFails(envoyer(proche('paul'), 's4', 'paul', {}, { createdBy: 'julie' }));
  await assertFails(setDoc(doc(proche('julie'), `${cmd('s1')}/secret/wifi`), secret('julie')));
  await assertSucceeds(setDoc(doc(proche('paul'), cmd('r1')), ordre('paul')));
  await assertFails(setDoc(doc(proche('paul'), `${cmd('r1')}/secret/wifi`), secret('paul')));
  // Autre nom que « wifi », champ en plus, mot de passe trop court ou trop long, expiration absente, passée ou lointaine.
  const lot = (id, nom, extra) => {
    const db = proche('paul');
    const b = writeBatch(db);
    b.set(doc(db, cmd(id)), wifi('paul'));
    b.set(doc(db, `${cmd(id)}/secret/${nom}`), { ...secret('paul'), ...extra });
    return b.commit();
  };
  await assertFails(lot('x1', 'autre', {}));
  await assertFails(lot('x2', 'wifi', { ssid: 'Box' }));
  await assertFails(lot('x3', 'wifi', { password: 'court' }));
  await assertFails(lot('x4', 'wifi', { password: 'x'.repeat(64) }));
  await assertFails(lot('x5', 'wifi', { expireAt: null }));
  await assertFails(lot('x6', 'wifi', { expireAt: heure(-0.1) }));
  await assertFails(lot('x7', 'wifi', { expireAt: heure(3) }));
  // Lisible de la seule tablette visée : ni l'auteur, ni les autres responsables, ni une autre tablette.
  await assertSucceeds(getDoc(doc(tablette('tab'), `${cmd('s1')}/secret/wifi`)));
  await assertFails(getDoc(doc(proche('paul'), `${cmd('s1')}/secret/wifi`)));
  await assertFails(getDoc(doc(proche('julie'), `${cmd('s1')}/secret/wifi`)));
  await assertFails(getDoc(doc(tablette('tab2'), `${cmd('s1')}/secret/wifi`)));
  await assertFails(getDocs(collection(tablette('tab'), `${cmd('s1')}/secret`)));
  await assertFails(updateDoc(doc(proche('paul'), `${cmd('s1')}/secret/wifi`), { password: 'autre-mot-de-passe' }));
  // La tablette prend l'ordre (running, sans mot de passe) et efface le secret dans la même écriture.
  const tab = tablette('tab');
  const prise = writeBatch(tab);
  prise.update(doc(tab, cmd('s1')), { state: 'running', result: 'La tablette essaie « Freebox-Jardin »…' });
  prise.delete(doc(tab, `${cmd('s1')}/secret/wifi`));
  await assertSucceeds(prise.commit());
  await assertSucceeds(updateDoc(doc(tab, cmd('s1')), { state: 'failed', result: 'Mot de passe refusé', issue: 'mot-de-passe', doneAt: serverTimestamp() }));
  // Expiré : plus lisible, même par la tablette (la TTL de Firestore l'efface ensuite).
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), cmd('e1')), { ...wifi('paul'), createdAt: Timestamp.now() });
    await setDoc(doc(ctx.firestore(), `${cmd('e1')}/secret/wifi`), { ...secret('paul'), expireAt: heure(-0.01) });
  });
  await assertFails(getDoc(doc(tablette('tab'), `${cmd('e1')}/secret/wifi`)));
  // L'auteur le retire (fenêtre fermée avant que la tablette le prenne) ; un autre responsable ne peut pas.
  await assertSucceeds(envoyer(proche('paul'), 's5', 'paul'));
  await assertFails(deleteDoc(doc(proche('julie'), `${cmd('s5')}/secret/wifi`)));
  await assertFails(deleteDoc(doc(tablette('tab2'), `${cmd('s5')}/secret/wifi`)));
  await assertSucceeds(deleteDoc(doc(proche('paul'), `${cmd('s5')}/secret/wifi`)));
});

test('jeton de notification (private) : lisible et modifiable de soi seul', async () => {
  await deuxFamilles();
  await assertSucceeds(getDoc(doc(proche('julie'), `families/${FID}/members/julie/private/push`)));
  await assertSucceeds(setDoc(doc(proche('julie'), `families/${FID}/members/julie/private/push`), { tablette: 'nouveau' }));
  await assertFails(getDoc(doc(proche('paul'), `families/${FID}/members/julie/private/push`)));
  await assertFails(setDoc(doc(proche('paul'), `families/${FID}/members/julie/private/push`), { tablette: 'pirate' }));
  await assertFails(getDoc(doc(admin(), `families/${FID}/members/julie/private/push`)));
  await assertFails(getDoc(doc(tablette('tab'), `families/${FID}/members/julie/private/push`)));
});

test('tablette revenue (fiche retirée par Papote) : elle ne lit plus rien de la famille', async () => {
  await deuxFamilles();
  await assertSucceeds(getDoc(doc(tablette('tab'), `families/${FID}`)));
  await assertSucceeds(deleteDoc(doc(admin(), `families/${FID}/members/tab`)));
  await assertFails(getDoc(doc(tablette('tab'), `families/${FID}`)));
  await assertFails(getDocs(collection(tablette('tab'), `families/${FID}/posts`)));
  await assertFails(setDoc(doc(tablette('tab'), `families/${FID}/calls/c1`), appel('tab')));
  // Papote ne retire pas un proche propriétaire par ce chemin, et un proche simple si.
  await assertFails(deleteDoc(doc(admin(), `families/${FID}/members/julie`)));
  await assertSucceeds(deleteDoc(doc(admin(), `families/${FID}/members/lea`)));
});

// Code de tablette de remplacement (audit 8, R2 ; Tanguy 12/11) : créé par le serveur (gestionCodeRemplacement),
// une seule tablette, 7 jours. La tablette (Sync.java) prend le code dans la même écriture que sa fiche ; son compte
// des appels (appels.js) entre ensuite avec le même code.
const JOUR_MS = 24 * 3600 * 1000;
async function codeTablette(code, { fid = FID, expire = Date.now() + 7 * JOUR_MS, extra = {} } = {}) {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `invites/${code}`), {
    fid, createdBy: 'tanguy', kind: 'tablette', creeLe: Timestamp.fromMillis(Date.now()),
    ...(expire ? { expire: Timestamp.fromMillis(expire) } : {}), ...extra,
  }));
}
const membreTablette = (code) => ({ name: 'Tablette', role: 'tablette', code, canCall: true, joinedAt: serverTimestamp() });
// Écriture de la tablette (Sync.java, familyId) : sa fiche + le code pris, ensemble.
function prendre(uid, code, { fid = FID, calls = `${uid}-appels` } = {}) {
  const db = tablette(uid);
  const b = writeBatch(db);
  b.set(doc(db, `families/${fid}/members/${uid}`), membreTablette(code));
  b.update(doc(db, `invites/${code}`), { usedBy: uid, callsUid: calls, usedAt: serverTimestamp() });
  return b.commit();
}

test('code de tablette de remplacement : seul le serveur le crée, plus aucune appli (même admin)', async () => {
  await deuxFamilles();
  await assertFails(setDoc(doc(admin(), 'invites/TABL2345'), { fid: FID, createdBy: 'tanguy', kind: 'tablette' }));
  await assertFails(setDoc(doc(admin(), 'invites/TABL2345'), { fid: FID, createdBy: 'tanguy', kind: 'tablette', expire: Timestamp.fromMillis(Date.now() + JOUR_MS) }));
  await assertFails(setDoc(doc(proche('julie'), 'invites/TABL2346'), { fid: FID, createdBy: 'julie', kind: 'tablette' }));
  await assertFails(setDoc(doc(proche('eve'), 'invites/TABL2347'), { fid: FID, createdBy: 'eve', kind: 'tablette' }));
  // Le code famille, lui, se change toujours (responsable).
  await assertSucceeds(setDoc(doc(proche('julie'), 'invites/NOUV2345'), { fid: FID, createdBy: 'julie' }));
});

test('code de tablette de remplacement : une seule tablette, et à la bonne famille', async () => {
  await deuxFamilles();
  await codeTablette('TABL2345');
  // Sans prendre le code (ancienne façon), refusé ; une autre famille, refusé ; le code famille, refusé.
  await assertFails(setDoc(doc(tablette('tab9'), `families/${FID}/members/tab9`), membreTablette('TABL2345')));
  await assertFails(prendre('tab8', 'TABL2345', { fid: FID2 }));
  await assertFails(setDoc(doc(tablette('tab7'), `families/${FID}/members/tab7`), membreTablette(CODE)));
  // Un téléphone avec ce code : ni actif, ni en attente.
  await assertFails(setDoc(doc(proche('x'), `families/${FID}/members/x`), fiche('x', { code: 'TABL2345', status: 'active' })));
  await assertFails(setDoc(doc(proche('x'), `families/${FID}/members/x`), fiche('x', { code: 'TABL2345', status: 'pending' })));
  // Prendre le code sans entrer (ou entrer dans une autre famille) : refusé, le code reste libre.
  await assertFails(updateDoc(doc(tablette('tab6'), 'invites/TABL2345'), { usedBy: 'tab6', callsUid: 'tab6-appels', usedAt: serverTimestamp() }));
  // Première tablette : entre.
  await assertSucceeds(prendre('tab9', 'TABL2345'));
  await assertSucceeds(getDoc(doc(tablette('tab9'), `families/${FID}`)));
  // Deuxième tablette avec le même code : refusée, de toutes les façons.
  await assertFails(prendre('tab5', 'TABL2345'));
  await assertFails(setDoc(doc(tablette('tab5'), `families/${FID}/members/tab5`), membreTablette('TABL2345')));
  await assertFails(updateDoc(doc(tablette('tab5'), 'invites/TABL2345'), { usedBy: 'tab5' }));
  await assertFails(getDoc(doc(tablette('tab5'), `families/${FID}`)));
  // Même la tablette qui l'a pris ne le réécrit pas (ni l'appel d'un autre compte).
  await assertFails(updateDoc(doc(tablette('tab9'), 'invites/TABL2345'), { callsUid: 'intrus' }));
});

test('code de tablette de remplacement : la même tablette qui réessaie repasse, son compte des appels aussi', async () => {
  await deuxFamilles();
  await codeTablette('TABL2345');
  // Compte des appels trop tôt (avant que la tablette ait pris le code) : refusé, il réessaie (appels.js, 1 min).
  await assertFails(setDoc(doc(tablette('tab9-appels'), `families/${FID}/members/tab9-appels`), membreTablette('TABL2345')));
  await assertSucceeds(prendre('tab9', 'TABL2345'));
  // Réponse perdue : la tablette relit sa fiche (présente) ; fiche retirée entre-temps : elle repasse sans reprendre.
  await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), `families/${FID}/members/tab9`)));
  await assertFails(prendre('tab9', 'TABL2345'));
  await assertSucceeds(setDoc(doc(tablette('tab9'), `families/${FID}/members/tab9`), membreTablette('TABL2345')));
  // Compte des appels de cette tablette : entre avec le même code ; un autre compte, non.
  await assertSucceeds(setDoc(doc(tablette('tab9-appels'), `families/${FID}/members/tab9-appels`), membreTablette('TABL2345')));
  await assertFails(setDoc(doc(tablette('autre'), `families/${FID}/members/autre`), membreTablette('TABL2345')));
  // Compte des appels qui revient après 7 jours (fiche perdue) : oui tant que la tablette est membre…
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'invites/TABL2345'), { expire: Timestamp.fromMillis(Date.now() - JOUR_MS) });
    await deleteDoc(doc(ctx.firestore(), `families/${FID}/members/tab9-appels`));
  });
  await assertSucceeds(setDoc(doc(tablette('tab9-appels'), `families/${FID}/members/tab9-appels`), membreTablette('TABL2345')));
  // … le compte principal, lui, plus après l'échéance ; et la tablette retirée, son compte des appels non plus.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await deleteDoc(doc(ctx.firestore(), `families/${FID}/members/tab9`));
    await deleteDoc(doc(ctx.firestore(), `families/${FID}/members/tab9-appels`));
  });
  await assertFails(setDoc(doc(tablette('tab9'), `families/${FID}/members/tab9`), membreTablette('TABL2345')));
  await assertFails(setDoc(doc(tablette('tab9-appels'), `families/${FID}/members/tab9-appels`), membreTablette('TABL2345')));
});

test('code de tablette de remplacement : refusé après 7 jours, et un vieux code sans échéance aussi', async () => {
  await deuxFamilles();
  await codeTablette('EXPI2345', { expire: Date.now() - 60_000 });
  await assertFails(prendre('tab9', 'EXPI2345'));
  await assertFails(setDoc(doc(tablette('tab9'), `families/${FID}/members/tab9`), membreTablette('EXPI2345')));
  await codeTablette('VIEU2345', { expire: null });
  await assertFails(prendre('tab8', 'VIEU2345'));
  await assertFails(setDoc(doc(tablette('tab8'), `families/${FID}/members/tab8`), membreTablette('VIEU2345')));
  // Le compte des appels n'est pas noté par un intrus : sans fiche « usedBy », personne n'entre.
  await codeTablette('FAUX2345', { extra: { callsUid: 'intrus' } });
  await assertFails(setDoc(doc(tablette('intrus'), `families/${FID}/members/intrus`), membreTablette('FAUX2345')));
});

// ---------- Storage : photos et vidéos des familles ----------

const stockage = (ctx) => ctx.storage('gs://demo-papote.appspot.com');
// Le jeton porte le badge « stockage » que le serveur aurait posé (badge.js, functions/badge-calcul.js).
const procheStockage = async (uid) => stockage(env.authenticatedContext(uid, { email: `${uid}@exemple.fr`, email_verified: true, firebase: { sign_in_provider: 'google.com' }, stk: await badgeDe(env, uid) }));
const adminStockage = () => stockage(env.authenticatedContext('tanguy', { email: 'tanguy@exemple.fr', email_verified: true, admin: true, firebase: { sign_in_provider: 'google.com' } }));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test('photos (Storage) : les membres de la famille seulement, pas une autre famille ni un proche en attente', async () => {
  await deuxFamilles();
  await env.withSecurityRulesDisabled((ctx) => uploadString(ref(stockage(ctx), `families/${FID}/media/a.png`), PNG, 'data_url', { contentType: 'image/png' }));
  await assertSucceeds(getBytes(ref(await procheStockage('lea'), `families/${FID}/media/a.png`)));
  await assertSucceeds(getBytes(ref(adminStockage(), `families/${FID}/media/a.png`)));
  await assertFails(getBytes(ref(await procheStockage('eve'), `families/${FID}/media/a.png`)));
  await assertFails(getBytes(ref(await procheStockage('marc'), `families/${FID}/media/a.png`)));
  await assertFails(getBytes(ref(await procheStockage('inconnu'), `families/${FID}/media/a.png`)));
  await assertSucceeds(uploadString(ref(await procheStockage('lea'), `families/${FID}/media/b.png`), PNG, 'data_url', { contentType: 'image/png' }));
  await assertFails(uploadString(ref(await procheStockage('eve'), `families/${FID}/media/c.png`), PNG, 'data_url', { contentType: 'image/png' }));
  await assertFails(uploadString(ref(await procheStockage('marc'), `families/${FID}/media/d.png`), PNG, 'data_url', { contentType: 'image/png' }));
  // Seulement des images, vidéos et sons ; effacé par un responsable, pas par un simple proche ni un étranger (R4).
  // (Le remplacement d'un fichier existant, interdit par « allow update: if false », n'est pas vérifiable ici :
  // l'émulateur Storage le traite comme une création.)
  await assertFails(uploadString(ref(await procheStockage('lea'), `families/${FID}/media/e.txt`), 'coucou', 'raw', { contentType: 'text/plain' }));
  await assertFails(deleteObject(ref(await procheStockage('eve'), `families/${FID}/media/a.png`)));
  await assertFails(deleteObject(ref(await procheStockage('lea'), `families/${FID}/media/a.png`)));
  await assertSucceeds(deleteObject(ref(await procheStockage('paul'), `families/${FID}/media/a.png`)));
  // En dehors du dossier des familles : rien pour personne.
  await assertFails(uploadString(ref(await procheStockage('lea'), 'autre/x.png'), PNG, 'data_url', { contentType: 'image/png' }));
});

test('règles publiées : base « europe » pour les familles, ancienne base et ancien bucket fermés (audit 8, N3)', () => {
  const conf = JSON.parse(fs.readFileSync(path.join(__dirname, '../../firebase.json'), 'utf8'));
  const regles = Object.fromEntries(conf.firestore.map((b) => [b.database, b.rules]));
  assert.deepStrictEqual(regles, { '(default)': 'firestore-origine.rules', europe: 'firestore.rules' });
  const buckets = Object.fromEntries(conf.storage.map((b) => [b.bucket, b.rules]));
  assert.deepStrictEqual(buckets, { 'papote-famille.firebasestorage.app': 'storage.rules', 'papote-famille-eu': 'storage-eu.rules' });
  const ancien = fs.readFileSync(path.join(__dirname, '../../storage.rules'), 'utf8').replace(/^\/\/.*\n/gm, '');
  assert.match(ancien, /allow read, write: if false;/);
  assert.doesNotMatch(ancien, /if (?!false)/);
  // Le bucket Europe ne lit aucune base : les règles de Storage ne savent lire que la base (default), et les
  // familles sont dans « europe » (19/12 : tout proche était refusé). Membre, dépôt, responsable : badge du jeton.
  const eu = fs.readFileSync(path.join(__dirname, '../../storage-eu.rules'), 'utf8').replace(/^\s*\/\/.*\n/gm, '');
  assert.doesNotMatch(eu, /databases\/\(default\)/);
  assert.doesNotMatch(eu, /firestore\.(get|exists)/);
  assert.match(eu, /request\.auth\.token\.get\('stk'/);
});

// ---------- Audit 8 (11/11) ----------

test('S4 : famille résiliée, suspendue ou jamais abonnée : plus aucun dépôt dans Storage ; 30 Mo au plus', async () => {
  for (const statut of ['resilie', 'suspendu', 'aucun']) {
    await env.clearFirestore();
    await famille({ statut });
    await assertFails(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/${statut}.png`), PNG, 'data_url', { contentType: 'image/png' }));
  }
  await env.clearFirestore();
  await famille({ statut: 'aucun', etape: 'photo' });
  await assertFails(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/b.png`), PNG, 'data_url', { contentType: 'image/png' }));
  await env.clearFirestore();
  await famille({ statut: 'installation', etape: 'photo' });
  await assertSucceeds(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/c.png`), PNG, 'data_url', { contentType: 'image/png' }));
  await env.clearFirestore();
  await famille();
  await assertSucceeds(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/d.mp4`), 'x'.repeat(29 * 1024 * 1024), 'raw', { contentType: 'video/mp4' }));
  await assertFails(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/e.mp4`), 'x'.repeat(31 * 1024 * 1024), 'raw', { contentType: 'video/mp4' }));
  // Image : 5 Mo au plus (Tanguy, 20/11 ; l'appli n'envoie jamais plus de 3,2 Mo).
  await assertSucceeds(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/f.jpg`), 'x'.repeat(4 * 1024 * 1024), 'raw', { contentType: 'image/jpeg' }));
  await assertFails(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/g.jpg`), 'x'.repeat(6 * 1024 * 1024), 'raw', { contentType: 'image/jpeg' }));
  await assertSucceeds(uploadString(ref(await procheStockage('julie'), `families/${FID}/media/h.m4a`), 'x'.repeat(6 * 1024 * 1024), 'raw', { contentType: 'audio/mp4' }));
});

test('R-F2 : installation jamais finie passée « aucun » par le serveur : plus d\'envoi ni d\'appel', async () => {
  await famille({ statut: 'aucun', etape: 'photo' });
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/p1`), envoi('julie')));
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/calls/c1`), appel('julie')));
  await env.clearFirestore();
  await famille({ statut: 'installation', etape: 'photo' });
  await assertSucceeds(setDoc(doc(proche('julie'), `families/${FID}/posts/p1`), envoi('julie')));
});

test('R7 : jeton privé seulement « push », dans sa propre famille, champs connus et petits', async () => {
  await famille();
  const julie = proche('julie');
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { tokens: ['a'], majLe: serverTimestamp() }, { merge: true }));
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { natifs: ['n'], natifsV: 2, majLe: serverTimestamp() }, { merge: true }));
  // App iPhone (05/12) : champ « ios », 5 jetons au plus.
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { ios: ['i'], majLe: serverTimestamp() }, { merge: true }));
  await assertFails(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { ios: Array.from({ length: 6 }, (_, i) => `i${i}`) }, { merge: true }));
  await assertFails(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { ios: 'i' }, { merge: true }));
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/members/tab/private/push`), { tablette: ['t'], pingDemande: serverTimestamp() }, { merge: true }));
  await assertFails(setDoc(doc(julie, `families/${FID}/members/julie/private/nimporte`), { tokens: ['a'] }));
  // « Petits rappels » (20/11) : oui ou non, sur sa propre fiche seulement.
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { rappelsPhotos: false, majLe: serverTimestamp() }, { merge: true }));
  await assertFails(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { rappelsPhotos: 'non' }, { merge: true }));
  await assertFails(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { gros: 'z'.repeat(1000) }, { merge: true }));
  await assertFails(setDoc(doc(julie, `families/${FID}/members/julie/private/push`), { tokens: Array.from({ length: 21 }, (_, i) => `j${i}`) }, { merge: true }));
  // Compte sans fiche dans la famille, ou famille qui n'existe pas : refusé.
  await assertFails(setDoc(doc(tablette('inconnu'), `families/${FID}/members/inconnu/private/push`), { tablette: ['x'] }));
  await assertFails(setDoc(doc(tablette('inconnu'), 'families/aucune/members/inconnu/private/push'), { tablette: ['x'] }));
});

test('R8 : un jumelage confirmé ne s\'efface plus par un inconnu, même expiré', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `pairings/${PAIRING}`), { status: 'confirmed', fid: FID, tabletUid: 'tab', callsUid: 'tab-appels', name: 'Tablette', expiresAt: Timestamp.fromMillis(Date.now() - 60e3) });
    await setDoc(doc(ctx.firestore(), 'pairings/VIEU2345'), { status: 'waiting', tabletUid: 'autre', callsUid: 'autre', name: 'T', expiresAt: Timestamp.fromMillis(Date.now() - 60e3) });
  });
  await assertFails(deleteDoc(doc(tablette('inconnu'), `pairings/${PAIRING}`)));
  await assertSucceeds(deleteDoc(doc(tablette('inconnu'), 'pairings/VIEU2345')));
  // Règles 2 : même sa propre tablette n'efface plus un jumelage confirmé.
  await assertFails(deleteDoc(doc(tablette('tab'), `pairings/${PAIRING}`)));
});

// ---------- Règles 2 (Tanguy 12/11, 15 h 13) : R1, R3, R4, R8 ----------

test('R1 : aucune appli ne crée de famille, même un compte Google vérifié ; le serveur seul', async () => {
  const paul = proche('paul');
  const lot = writeBatch(paul);
  lot.set(doc(paul, 'families/nouvelle'), { name: 'Mamie', code: 'NOUV2345', createdBy: 'paul', createdAt: serverTimestamp() });
  lot.set(doc(paul, 'invites/NOUV2345'), { fid: 'nouvelle', createdBy: 'paul' });
  lot.set(doc(paul, 'families/nouvelle/members/paul'), fiche('paul', { code: 'NOUV2345', status: 'active' }));
  await assertFails(lot.commit());
  await assertFails(setDoc(doc(paul, 'families/nouvelle'), { name: 'Mamie', code: 'NOUV2345', createdBy: 'paul', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(tablette('anonyme'), 'families/autre'), { name: 'Mamie', code: 'AUTR2345', createdBy: 'anonyme', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(admin(), 'families/offerte'), { name: 'Mamie', code: 'OFFR2345', createdBy: 'tanguy', createdAt: serverTimestamp() }));
  // Famille préparée par le serveur au paiement (sans responsable) : le payeur invité par e-mail y entre.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'families/preparee'), { name: 'Votre proche', nomAChoisir: true, code: 'PREP2345', createdBy: null, installation: { preparee: true, etape: 'photo' }, abonnement: { statut: 'installation' } });
    await setDoc(doc(db, 'invites/PREP2345'), { fid: 'preparee', createdBy: null });
    await setDoc(doc(db, 'families/preparee/invitations/paul@exemple.fr'), { email: 'paul@exemple.fr', fid: 'preparee', familyName: 'Votre proche', invitedBy: 'Papote', preparee: true });
  });
  const entree = writeBatch(paul);
  entree.set(doc(paul, 'families/preparee/members/paul'), fiche('paul', { code: 'PREP2345', status: 'active' }));
  entree.delete(doc(paul, 'families/preparee/invitations/paul@exemple.fr'));
  await assertSucceeds(entree.commit());
  // … ou un proche à qui il a passé le code famille : en attente de l'accord de celui qui a payé (09/12).
  await assertSucceeds(setDoc(doc(proche('lea'), 'families/preparee/members/lea'), fiche('lea', { code: 'PREP2345', status: 'pending' })));
});

test('compte ouvert par le billet de la page « Merci » : la famille de sa commande seulement, tant que la boîte n\'est pas prouvée', async () => {
  await deuxFamilles();
  const billet = (marque) => env.authenticatedContext('nadia', {
    email: 'nadia@exemple.fr', email_verified: true, firebase: { sign_in_provider: 'custom' }, ...(marque ? { billet: true, billetFid: marque } : {}),
  }).firestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'families/sienne'), { name: 'Votre proche', nomAChoisir: true, code: 'SIEN2345', createdBy: null, installation: { preparee: true, etape: 'fini' }, abonnement: { statut: 'actif' } });
    await setDoc(doc(db, 'invites/SIEN2345'), { fid: 'sienne', createdBy: null });
    await setDoc(doc(db, 'families/sienne/invitations/nadia@exemple.fr'), { email: 'nadia@exemple.fr', fid: 'sienne', familyName: 'Votre proche', invitedBy: 'Papote', preparee: true });
    await setDoc(doc(db, `families/${FID}/invitations/nadia@exemple.fr`), { email: 'nadia@exemple.fr', fid: FID, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: serverTimestamp() });
  });
  const entrer = (db, fid, code) => {
    const lot = writeBatch(db);
    lot.set(doc(db, `families/${fid}/members/nadia`), fiche('nadia', { code, status: 'active' }));
    lot.delete(doc(db, `families/${fid}/invitations/nadia@exemple.fr`));
    return lot.commit();
  };
  // Le paiement ne prouve pas la boîte e-mail : l'invitation d'une AUTRE famille à cette adresse ne fait pas entrer.
  await assertFails(entrer(billet('sienne'), FID, ''));
  // … et il ne peut pas non plus l'effacer (passe sécurité 10/12) : la vraie personne la retrouve en se connectant.
  await assertFails(deleteDoc(doc(billet('sienne'), `families/${FID}/invitations/nadia@exemple.fr`)));
  // Une autre famille préparée pour la même adresse, ou une marque sans famille : non plus (24/12).
  for (const autre of ['ailleurs', true]) {
    await assertFails(entrer(billet(autre), 'sienne', ''));
    await assertFails(deleteDoc(doc(billet(autre), 'families/sienne/invitations/nadia@exemple.fr')));
  }
  // Lecture : comme l'appli (compte.js, myInvitations), une par une avec la marque, en liste sans elle.
  const lire = (db, fid) => getDoc(doc(db, `families/${fid}/invitations/nadia@exemple.fr`));
  const liste = (db) => getDocs(query(collectionGroup(db, 'invitations'), where('email', '==', 'nadia@exemple.fr')));
  await assertSucceeds(lire(billet('sienne'), 'sienne'));
  await assertFails(lire(billet('sienne'), FID));
  await assertFails(liste(billet('sienne')));
  await assertFails(lire(billet(true), 'sienne'));
  await assertSucceeds(lire(billet(false), FID));
  assert.strictEqual((await liste(billet(false))).size, 2);
  // La famille de sa commande : oui, tout de suite.
  await assertSucceeds(entrer(billet('sienne'), 'sienne', ''));
  assert.strictEqual((await lire(billet('sienne'), 'sienne')).exists(), false);
  // Boîte prouvée (marque retirée par le serveur) : l'autre invitation marche.
  await assertSucceeds(entrer(billet(false), FID, ''));
});

// Jeton d'émulateur non signé (accepté par l'émulateur Firestore seulement), pour l'API REST.
function jetonEmulateur(uid, extra = {}) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: 'https://securetoken.google.com/demo-papote', aud: 'demo-papote', iat: now, exp: now + 3600, auth_time: now,
    sub: uid, user_id: uid, ...extra,
  })}.`;
}

test('R3 : relais des appels (turn-worker) pour un proche actif ou une tablette, pas pour un autre compte', async () => {
  const { estMembre } = await import('../../turn-worker/src/membre.js');
  await deuxFamilles();
  // Fiches des tablettes : uid écrit par le serveur (functions/uid-tablette.js).
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/tab`), { uid: 'tab' }, { merge: true });
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/tab-appels`), { name: 'Tablette', role: 'tablette', pairing: PAIRING, uid: 'tab-appels' });
  });
  const base = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1`;
  const membre = (uid, extra) => estMembre({ base, projet: 'demo-papote', database: '(default)', uid, jeton: jetonEmulateur(uid, extra) });
  const google = { email_verified: true, firebase: { sign_in_provider: 'google.com' } };
  assert.strictEqual(await membre('julie', { email: 'julie@exemple.fr', ...google }), true);
  assert.strictEqual(await membre('lea', { email: 'lea@exemple.fr', ...google }), true);
  assert.strictEqual(await membre('tab', { firebase: { sign_in_provider: 'password' } }), true);
  assert.strictEqual(await membre('tab-appels', { firebase: { sign_in_provider: 'password' } }), true);
  // En attente, compte sans famille (anonyme ou Google) : pas de relais.
  assert.strictEqual(await membre('marc', { email: 'marc@exemple.fr', ...google }), false);
  assert.strictEqual(await membre('inconnu', { firebase: { sign_in_provider: 'anonymous' } }), false);
  assert.strictEqual(await membre('curieux', { email: 'curieux@exemple.fr', ...google }), false);
  // Demander pour un autre uid avec son propre jeton : refusé par les règles.
  await assert.rejects(estMembre({ base, projet: 'demo-papote', database: '(default)', uid: 'julie', jeton: jetonEmulateur('curieux', google) }), /firestore 403/);
  // Sans jeton : non.
  assert.strictEqual(await estMembre({ base, projet: 'demo-papote', database: '(default)', uid: 'julie', jeton: '' }), false);
});

test('R4 : un envoi (et ses fichiers) s\'efface par un responsable ou son auteur, jamais par un autre proche', async () => {
  await deuxFamilles();
  const vieux = Timestamp.fromMillis(Date.now() - 30 * 86_400_000);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const id of ['v1', 'v2', 'v3']) {
      await setDoc(doc(db, `families/${FID}/posts/${id}`), { ...envoi('julie'), createdAt: vieux });
      await setDoc(doc(db, `families/${FID}/posts/${id}/media/image`), { data: 'x' });
    }
    await setDoc(doc(db, `families/${FID}/posts/l1`), { ...envoi('lea'), createdAt: vieux });
  });
  const lea = proche('lea');
  // Léa, simple proche : ni l'envoi de Julie (même vieux de 30 jours), ni son image en taille réelle.
  await assertFails(deleteDoc(doc(lea, `families/${FID}/posts/v1`)));
  await assertFails(deleteDoc(doc(lea, `families/${FID}/posts/v1/media/image`)));
  await assertFails(deleteDoc(doc(tablette('tab'), `families/${FID}/posts/v1`)));
  // Ses propres envois : oui.
  await assertSucceeds(deleteDoc(doc(lea, `families/${FID}/posts/l1`)));
  // Julie (autrice) et Paul (responsable désigné) : oui.
  await assertSucceeds(deleteDoc(doc(proche('julie'), `families/${FID}/posts/v1/media/image`)));
  await assertSucceeds(deleteDoc(doc(proche('julie'), `families/${FID}/posts/v1`)));
  await assertSucceeds(deleteDoc(doc(proche('paul'), `families/${FID}/posts/v2/media/image`)));
  await assertSucceeds(deleteDoc(doc(proche('paul'), `families/${FID}/posts/v2`)));

  // Storage : le fichier porte son auteur (métadonnée « auteur », posée par l'appli).
  const photo = async (uid, nom, auteur = uid) => uploadString(ref(await procheStockage(uid), `families/${FID}/media/${nom}`), PNG, 'data_url',
    { contentType: 'image/png', customMetadata: { auteur } });
  await assertSucceeds(photo('lea', 'lea.png'));
  await assertSucceeds(photo('julie', 'julie.png'));
  await assertSucceeds(photo('julie', 'julie2.png'));
  // On ne se fait pas passer pour un autre auteur.
  await assertFails(photo('lea', 'faux.png', 'julie'));
  // Sans métadonnée (réponse vocale de la tablette, ancien fichier) : un responsable seulement.
  await assertSucceeds(uploadString(ref(await procheStockage('lea'), `families/${FID}/media/sans.png`), PNG, 'data_url', { contentType: 'image/png' }));
  await assertFails(deleteObject(ref(await procheStockage('lea'), `families/${FID}/media/julie.png`)));
  await assertFails(deleteObject(ref(await procheStockage('lea'), `families/${FID}/media/sans.png`)));
  await assertFails(deleteObject(ref(await procheStockage('marc'), `families/${FID}/media/lea.png`)));
  await assertSucceeds(deleteObject(ref(await procheStockage('lea'), `families/${FID}/media/lea.png`)));
  await assertSucceeds(deleteObject(ref(await procheStockage('julie'), `families/${FID}/media/julie.png`)));
  await assertSucceeds(deleteObject(ref(await procheStockage('paul'), `families/${FID}/media/julie2.png`)));
  await assertSucceeds(deleteObject(ref(await procheStockage('paul'), `families/${FID}/media/sans.png`)));
});

test('R8 : un jumelage n\'est lu que par sa tablette (e-mail de réservation caché), effacé seulement en attente', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `pairings/${PAIRING}`), {
      status: 'confirmed', fid: FID, tabletUid: 'tab', callsUid: 'tab-appels', name: 'Tablette', claimedBy: 'tanguy',
      claimedName: 'Tanguy', claimedEmail: 'tanguy@exemple.fr', attente: [{ uid: 'x', email: 'x@exemple.fr', prenom: 'X' }],
      expiresAt: Timestamp.fromMillis(Date.now() + 60e3),
    });
    await setDoc(doc(ctx.firestore(), 'pairings/ATTE2345'), { status: 'waiting', tabletUid: 'tab4', callsUid: 'tab4-appels', name: 'T', expiresAt: Timestamp.fromMillis(Date.now() + 60e3) });
    await setDoc(doc(ctx.firestore(), 'pairings/RESA2345'), { status: 'reserved', tabletUid: 'tab4', callsUid: 'tab4-appels', name: 'T', expiresAt: Timestamp.fromMillis(Date.now() - 60e3) });
  });
  // Qui connaît le code ne lit rien (ni l'e-mail, ni la famille) ; la tablette et son compte des appels oui.
  await assertFails(getDoc(doc(tablette('inconnu'), `pairings/${PAIRING}`)));
  await assertFails(getDoc(doc(proche('julie'), `pairings/${PAIRING}`)));
  await assertSucceeds(getDoc(doc(tablette('tab'), `pairings/${PAIRING}`)));
  await assertSucceeds(getDoc(doc(tablette('tab-appels'), `pairings/${PAIRING}`)));
  await assertSucceeds(getDoc(doc(admin(), `pairings/${PAIRING}`)));
  // Code disparu : « introuvable » pour la tablette, qui en recrée un (Sync.java pairingStep).
  const absent = await assertSucceeds(getDoc(doc(tablette('tab'), 'pairings/ABSE2345')));
  assert.strictEqual(absent.exists(), false);
  // Effacer : seulement un code en attente.
  await assertFails(deleteDoc(doc(tablette('tab4'), 'pairings/RESA2345')));
  await assertFails(deleteDoc(doc(tablette('inconnu'), 'pairings/RESA2345')));
  await assertFails(deleteDoc(doc(tablette('inconnu'), 'pairings/ATTE2345')));
  await assertSucceeds(deleteDoc(doc(tablette('tab4'), 'pairings/ATTE2345')));
  await assertFails(deleteDoc(doc(tablette('tab'), `pairings/${PAIRING}`)));
});

// A12 (Tanguy 12/11) : 50 messages écrits par jour et par famille, 10 rappels créés par jour. Le serveur (functions/limites.js)
// tient families/{fid}/compteurs/jour et y met l'heure de minuit (Paris) quand la limite est atteinte.
test('A12 : messages refusés jusqu\'à minuit une fois la journée pleine ; photos, réponses et « vu » toujours permis', async () => {
  await famille();
  const julie = proche('julie');
  const message = (extra = {}) => envoi('julie', { type: 'message', text: 'Coucou', image: null, imageUrl: null, storagePath: null, ...extra });
  // Sans compteur, ou compteur sans blocage : permis.
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/posts/m1`), message()));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/compteurs/jour`), { jour: '2026-11-12', messages: 12 }));
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/posts/m2`), message()));
  // Un message daté par l'appli (et non par le serveur) n'est pas accepté : le compteur ne le compterait pas.
  await assertFails(setDoc(doc(julie, `families/${FID}/posts/m3`), message({ createdAt: Timestamp.fromMillis(Date.now() - 86400e3) })));
  // Les membres lisent le compteur (message calme dans l'appli) ; personne ne l'écrit à part le serveur.
  await assertSucceeds(getDoc(doc(julie, `families/${FID}/compteurs/jour`)));
  await assertFails(getDoc(doc(proche('inconnu'), `families/${FID}/compteurs/jour`)));
  await assertFails(setDoc(doc(julie, `families/${FID}/compteurs/jour`), { jour: '2026-11-12', messages: 0 }));
  await assertFails(deleteDoc(doc(julie, `families/${FID}/compteurs/jour`)));

  // 50 atteints : bloqué jusqu'à minuit.
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}/compteurs/jour`), {
    messages: 50, bloqueJusqua: Timestamp.fromMillis(Date.now() + 3600e3),
  }));
  await assertFails(setDoc(doc(julie, `families/${FID}/posts/m4`), message()));
  await assertFails(updateDoc(doc(julie, `families/${FID}/compteurs/jour`), { bloqueJusqua: null }));
  // Les photos (quota mensuel), les réponses de la tablette, « vu » et bisous continuent.
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/posts/p1`), envoi('julie', { text: 'Plage' })));
  await assertSucceeds(setDoc(doc(tablette('tab'), `families/${FID}/posts/r1`), envoi('tab', { type: 'reply', text: 'Merci', image: null, imageUrl: null, storagePath: null })));
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/posts/m1`), { seenAt: serverTimestamp(), hearts: 1 }));
  // Minuit passé : de nouveau permis (sans attendre que le serveur remette le compteur à zéro).
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}/compteurs/jour`), {
    bloqueJusqua: Timestamp.fromMillis(Date.now() - 1000),
  }));
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/posts/m5`), message()));
});

test('A12 : rappels — création refusée après les 10 du jour, modifications et « c\'est fait » toujours permis', async () => {
  await famille();
  const julie = proche('julie');
  const r = { title: 'Cachet', kind: 'medicament', time: '12:00', repeat: 'daily', createdBy: 'Julie', auteur: 'julie', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/reminders/r1`), r));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/compteurs/jour`), {
    jour: '2026-11-12', rappels: 10, rappelsBloquesJusqua: Timestamp.fromMillis(Date.now() + 3600e3),
  }));
  await assertFails(setDoc(doc(julie, `families/${FID}/reminders/r2`), r));
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}/reminders/r1`), { title: 'Cachet du midi' }));
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/reminders/r1`), { lastAck: '2026-11-12 12:01' }));
  await assertSucceeds(deleteDoc(doc(julie, `families/${FID}/reminders/r1`)));
  // Les messages ne sont pas bloqués par les rappels.
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/posts/m1`), envoi('julie', { type: 'message', text: 'Coucou', image: null, imageUrl: null, storagePath: null })));
});

// R5 (Tanguy 12/11) : seul un responsable donne le droit d'appeler ; un proche en attente ne touche plus à sa fiche.
test('R5 : canCall donné par un responsable seulement ; la tablette garde le sien', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' }));
    await setDoc(doc(ctx.firestore(), `families/${FID}/members/lea`), fiche('lea', { name: 'Léa', status: 'active', canCall: true }));
  });
  // Un proche ne se donne pas le droit, ni à l'inscription, ni après ; il peut se l'ôter.
  await assertFails(setDoc(doc(proche('marc'), `families/${FID}/members/marc`), fiche('marc', { status: 'pending', canCall: true })));
  await assertFails(setDoc(doc(proche('marc'), `families/${FID}/members/marc`), fiche('marc', { status: 'pending', canCall: false })));
  await assertSucceeds(setDoc(doc(proche('marc'), `families/${FID}/members/marc`), fiche('marc', { status: 'pending' })));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/paul`), { canCall: true }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}/members/paul`), { name: 'Paulo', canCall: true }));
  await assertSucceeds(updateDoc(doc(proche('lea'), `families/${FID}/members/lea`), { canCall: false }));
  // Un autre proche (pas responsable) ne le donne pas non plus.
  await assertFails(updateDoc(doc(proche('lea'), `families/${FID}/members/paul`), { canCall: true }));
  // Le responsable le donne et le retire, et rien d'autre dans la même écriture.
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { canCall: true }));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { canCall: false }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { canCall: true, name: 'Paulo' }));
  await assertFails(updateDoc(doc(proche('julie'), `families/${FID}/members/paul`), { canCall: 'oui' }));
  // La tablette se déclare joignable pour ses appels (appels.js), comme avant.
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/members/tab`), { canCall: true }));
});

test('R5 : un proche en attente ne modifie plus sa fiche, mais peut partir', async () => {
  await famille();
  const marc = proche('marc');
  await assertSucceeds(setDoc(doc(marc, `families/${FID}/members/marc`), fiche('marc', { status: 'pending' })));
  await assertSucceeds(getDoc(doc(marc, `families/${FID}/members/marc`)));
  for (const champs of [{ name: 'Marco' }, { telephone: null }, { genre: 'homme' }, { face: null }, { lastActive: serverTimestamp() }]) {
    await assertFails(updateDoc(doc(marc, `families/${FID}/members/marc`), champs), JSON.stringify(champs));
  }
  await assertSucceeds(deleteDoc(doc(marc, `families/${FID}/members/marc`)));
  // Accepté par un responsable : il retrouve sa fiche.
  await assertSucceeds(setDoc(doc(marc, `families/${FID}/members/marc`), fiche('marc', { status: 'pending' })));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/members/marc`), { status: 'active' }));
  await assertSucceeds(updateDoc(doc(marc, `families/${FID}/members/marc`), { name: 'Marco' }));
});

// Tanguy, 17/11 : une famille réglée de 21 h à 20 h 30 laissait la tablette en nuit 23 h 30 sur 24. Le coucher se
// choisit le soir (19 h à 23 h 30), le réveil le matin (5 h à 10 h), par demi-heure ; rien d'autre n'est écrit.
test('veille : coucher de 19 h à minuit, réveil de 5 h à 10 h, par demi-heure ; tout le reste refusé', async () => {
  await famille();
  const julie = proche('julie');
  const veille = (v) => updateDoc(doc(julie, `families/${FID}`), { veille: v, rev: 3 });
  for (const v of [
    { active: true, de: 21, a: 6, aMin: 30 },
    { active: true, de: 19, a: 5 },
    { active: true, de: 23, deMin: 30, a: 10 },
    { active: true, de: 0, a: 5 }, // minuit, au plus tard (Tanguy, 15/12)
    { active: false, de: 22, deMin: 30, a: 7, aMin: 30 },
  ]) await assertSucceeds(veille(v));
  for (const v of [
    { active: true, de: 21, a: 20, aMin: 30 }, // le cas réel : nuit presque toute la journée
    { active: true, de: 0, deMin: 30, a: 6 },
    { active: true, de: 1, a: 6 },
    { active: true, de: 18, deMin: 30, a: 6 },
    { active: true, de: 21, a: 4, aMin: 30 },
    { active: true, de: 21, a: 10, aMin: 30 },
    { active: true, de: 21, a: 11 },
    { active: true, de: 21, deMin: 15, a: 6 },
    { active: true, de: 21.5, a: 6 },
    { active: 'oui', de: 21, a: 6 },
    { active: true, de: 21 },
    { active: true, de: 21, a: 6, nuit: true },
    'de 21 h à 6 h',
  ]) await assertFails(veille(v));
  // Un proche (pas responsable) ne la règle pas, même dans les bornes.
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { veille: { active: true, de: 21, a: 6 }, rev: 4 }));
});

// « Réglons la tablette » fini ou passé (10/12) : un responsable le note sur la famille, vrai seulement, lui seul.
test('reglee : un responsable note le guide de la tablette comme fait ; jamais faux, jamais un simple proche', async () => {
  await famille();
  const julie = proche('julie');
  await assertFails(updateDoc(doc(julie, `families/${FID}`), { reglee: false, rev: 5 }));
  await assertFails(updateDoc(doc(julie, `families/${FID}`), { reglee: true, name: 'Autre', rev: 5 }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { reglee: true, rev: 5 }));
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}`), { reglee: true, rev: 5 }));
});

// Tanguy, 18/11 : l'alerte « pas vue » (functions/alertes.js) se règle de 1 à 5 jours, par un responsable seulement.
test('délai de l\'alerte « pas vue » : entier de 1 à 5, par un responsable ; tout le reste refusé', async () => {
  await famille();
  const julie = proche('julie');
  const regler = (v, extra = {}) => updateDoc(doc(julie, `families/${FID}`), { alertePasVueJours: v, ...extra });
  for (const v of [1, 2, 3, 4, 5]) await assertSucceeds(regler(v));
  await assertSucceeds(regler(3, { rev: 7 }));
  for (const v of [0, 6, -1, 2.5, '3', true, null, [2], { jours: 2 }]) await assertFails(regler(v));
  await assertFails(regler(2, { name: 'Mamie Rose' })); // jamais avec un autre champ
  // Un proche (pas responsable) ne le règle pas, même dans les bornes ; la tablette non plus.
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { alertePasVueJours: 4 }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), { alertePasVueJours: 4 }));
});

// Tanguy, 19/12 : la qualité de l'image en appel sur la carte SIM (forfaitSim.visio) se règle par un responsable, 3 choix
// seulement ; le reste de forfaitSim (fin de forfait) reste réglé par Papote.
test('qualité de l\'image en appel : forfaitSim.visio, 3 choix, par un responsable ; le reste de forfaitSim intouchable', async () => {
  await famille();
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `families/${FID}`), { forfaitSim: { finForfait: 'reduit', jourReel: 31 } }));
  const julie = proche('julie');
  const regler = (v, extra = {}) => updateDoc(doc(julie, `families/${FID}`), { 'forfaitSim.visio': v, rev: increment(1), ...extra });
  await assertSucceeds(regler({ reception: 400, envoi: 160 }));
  await assertSucceeds(regler({ reception: 275, envoi: 120 }));
  await assertSucceeds(regler(deleteField()));
  for (const v of [{ reception: 1000, envoi: 160 }, { reception: 325, envoi: 160 }, { reception: 400 }, { reception: 400, envoi: 160, x: 1 }, 400, 'nette', null])
    await assertFails(regler(v));
  await assertFails(regler({ reception: 400, envoi: 160 }, { name: 'Mamie Rose' }));
  await assertFails(updateDoc(doc(julie, `families/${FID}`), { 'forfaitSim.finForfait': 'bloque' }));
  await assertFails(updateDoc(doc(julie, `families/${FID}`), { 'forfaitSim.visio': { reception: 400, envoi: 160 }, 'forfaitSim.jourReel': 1 }));
  await assertFails(updateDoc(doc(julie, `families/${FID}`), { forfaitSim: { visio: { reception: 400, envoi: 160 } } })); // efface finForfait
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { 'forfaitSim.visio': { reception: 400, envoi: 160 } }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), { 'forfaitSim.visio': { reception: 400, envoi: 160 } }));
  let apres;
  await env.withSecurityRulesDisabled(async (ctx) => { apres = (await getDoc(doc(ctx.firestore(), `families/${FID}`))).data(); });
  assert.deepEqual(apres.forfaitSim, { finForfait: 'reduit', jourReel: 31 });
});

// Tanguy, 17/11 : le nom de la tablette acceptait un numéro de téléphone, des émojis et des balises (V6). Une lettre
// au moins, jamais 4 chiffres, ni < >, ni émoji.
test('nom de la tablette : un prénom (accents, trait d\'union, apostrophe), jamais un numéro de téléphone', async () => {
  await famille();
  const nom = (name) => updateDoc(doc(proche('julie'), `families/${FID}`), { name });
  for (const n of ['Mamie Jeanne', 'Pépé d\'Émile-André 2', 'Mamie 75']) await assertSucceeds(nom(n));
  for (const n of ['06 12 34 56 78', '0612345678', '+33 6 12 34 56 78', 'Mamie 0612', '1234', '---', '', 'M'.repeat(41), 'Mamie 🙂', '🙂🙂', 'Mamie <b>Rose</b>', 'Mamie ♥', 'Mamie_Rose', 'Mamie\nRose']) await assertFails(nom(n)).catch((e) => { throw new Error(`« ${n} » : ${e.message}`); });
});

// Tanguy, 20/11 : luminosité de l'écran en journée (families/{fid}.luminosite), entier de 40 à 100 %, réglée par un
// responsable seulement (lue par la tablette, Luminosite.java).
test('luminosité de jour : entier de 40 à 100, par un responsable ; tout le reste refusé', async () => {
  await famille();
  const julie = proche('julie');
  const regler = (v, extra = {}) => updateDoc(doc(julie, `families/${FID}`), { luminosite: v, ...extra });
  await assertSucceeds(regler(70));
  await assertSucceeds(regler(40));
  await assertSucceeds(regler(100));
  await assertSucceeds(regler(85, { rev: 8 }));
  // Écriture du curseur de l'app famille : saveFamily({ luminosite }) avec rev: increment(1).
  await assertSucceeds(regler(60, { rev: increment(1) }));
  await assertFails(regler(101, { rev: increment(1) }));
  for (const v of [39, 101, 70.5, '70', 0, -1, true, null, [70], { jour: 70 }]) {
    await assertFails(regler(v)).catch((e) => { throw new Error(`${JSON.stringify(v)} : ${e.message}`); });
  }
  await assertFails(regler(70, { name: 'Mamie Rose' })); // jamais avec un autre champ
  await assertFails(updateDoc(doc(julie, `families/${FID}`), { luminosite: deleteField() }));
  // Un proche (pas responsable) ne la change pas, même dans les bornes (valeur actuelle : 60) ; la tablette non plus.
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}/members/paul`), fiche('paul', { status: 'active' })));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { luminosite: 70 }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { luminosite: 50, rev: 9 }));
  await assertFails(updateDoc(doc(proche('paul'), `families/${FID}`), { luminosite: 50, rev: increment(1) }));
  await assertFails(updateDoc(doc(tablette('tab'), `families/${FID}`), { luminosite: 70 }));
  // Un responsable désigné (admins) la règle aussi.
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `families/${FID}`), { admins: ['paul'] }, { merge: true }));
  await assertSucceeds(updateDoc(doc(proche('paul'), `families/${FID}`), { luminosite: 55, rev: 10 }));
});

// Historique des changements de l'admin (functions/historique-admin.js) : seul le serveur l'écrit ; même
// l'administrateur ne peut ni l'écrire, ni l'effacer, ni le réécrire depuis une page (il le lit par gestionHistorique).
test('historique des changements de l\'admin : jamais écrit ni effacé depuis une page, même par l\'admin', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'historiqueAdmin/sim_s1/lignes/l1'), { le: 1, qui: 'tanguy@exemple.fr', champs: [] });
  });
  const admin = env.authenticatedContext('tanguy', { email: 'tanguy@exemple.fr', email_verified: true, admin: true }).firestore();
  for (const db of [admin, proche('julie')]) {
    await assertFails(setDoc(doc(db, 'historiqueAdmin/sim_s1/lignes/l2'), { le: 2 }));
    await assertFails(updateDoc(doc(db, 'historiqueAdmin/sim_s1/lignes/l1'), { qui: 'autre' }));
    await assertFails(deleteDoc(doc(db, 'historiqueAdmin/sim_s1/lignes/l1')));
    await assertFails(getDoc(doc(db, 'historiqueAdmin/sim_s1/lignes/l1')));
  }
});

test('rappel et anniversaire qui ont leur voix (posée par le serveur) : toujours modifiables, voix intouchable', async () => {
  await famille();
  const julie = proche('julie');
  const r = { title: 'Cachet', kind: 'medicament', time: '12:00', repeat: 'daily', createdBy: 'Julie', auteur: 'julie', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/reminders/r1`), r));
  const b = { name: 'Léo', day: 2, month: 11, year: 2019, createdBy: 'Julie', auteur: 'julie', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(julie, `families/${FID}/birthdays/b1`), b));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), `families/${FID}/reminders/r1`), { voix: { url: 'https://x/v.mp3', texte: 'Cachet', nom: 'Kore' } });
    await updateDoc(doc(ctx.firestore(), `families/${FID}/birthdays/b1`), { voix: { url: 'https://x/a.mp3', texte: "Aujourd'hui, c'est l'anniversaire de Léo !" } });
  });
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}/reminders/r1`), { title: 'Cachet du midi' }));
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}/birthdays/b1`), { name: 'Léon' }));
  await assertFails(updateDoc(doc(julie, `families/${FID}/reminders/r1`), { voix: { url: 'https://ailleurs/v.mp3', texte: 'x' } }));
  await assertFails(updateDoc(doc(julie, `families/${FID}/birthdays/b1`), { voix: { url: 'https://ailleurs/a.mp3', texte: 'x' } }));
  await assertFails(setDoc(doc(julie, `families/${FID}/birthdays/b2`), { ...b, voix: { url: 'https://ailleurs/a.mp3', texte: 'x' } }));
});

// Tanguy, 16/12 : comme les photos et les messages, un rappel ou un anniversaire se modifie, se met en pause et
// s'efface par celui qui l'a ajouté ou par un responsable ; les autres proches le voient seulement. La tablette note
// toujours « vu » et « c'est fait ». Ajouté avant (sans auteur) : les responsables seulement.
test('rappels et anniversaires : l\'auteur ou un responsable les gère, pas les autres proches', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `families/${FID}/members/paul`), fiche('paul', { status: 'active' }));
    await setDoc(doc(db, `families/${FID}/members/lea`), fiche('lea', { name: 'Léa', status: 'active' }));
    await setDoc(doc(db, `families/${FID}/reminders/ancien`), { title: 'Ancien', kind: 'autre', time: '09:00', repeat: 'daily', createdBy: 'Paul', createdAt: Timestamp.now() });
  });
  const paul = proche('paul');
  const lea = proche('lea');
  const julie = proche('julie');
  const r = { title: 'Cachet', kind: 'medicament', time: '12:00', repeat: 'daily', createdBy: 'Paul', createdAt: serverTimestamp() };
  // Créer : tout proche, en son nom seulement.
  await assertFails(setDoc(doc(paul, `families/${FID}/reminders/sans`), r));
  await assertFails(setDoc(doc(paul, `families/${FID}/reminders/faux`), { ...r, auteur: 'lea' }));
  await assertSucceeds(setDoc(doc(paul, `families/${FID}/reminders/r1`), { ...r, auteur: 'paul' }));
  await assertSucceeds(setDoc(doc(paul, `families/${FID}/birthdays/b1`), { name: 'Léo', day: 2, month: 11, year: null, createdBy: 'Paul', auteur: 'paul', createdAt: serverTimestamp() }));
  // Un autre proche : ni modifier, ni pause, ni effacer, ni se l'approprier.
  await assertFails(updateDoc(doc(lea, `families/${FID}/reminders/r1`), { title: 'Autre' }));
  await assertFails(updateDoc(doc(lea, `families/${FID}/reminders/r1`), { enPauseJusquau: '9999-12-31' }));
  await assertFails(updateDoc(doc(lea, `families/${FID}/reminders/r1`), { auteur: 'lea' }));
  await assertFails(deleteDoc(doc(lea, `families/${FID}/reminders/r1`)));
  await assertFails(updateDoc(doc(lea, `families/${FID}/birthdays/b1`), { name: 'Autre' }));
  await assertFails(deleteDoc(doc(lea, `families/${FID}/birthdays/b1`)));
  // L'auteur : oui, sans changer d'auteur.
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/reminders/r1`), { title: 'Cachet du midi', enPauseJusquau: '2026-12-20' }));
  // « Seulement la prochaine fois » (19/12) : pauseUneFois vaut true ou n'existe pas ; un autre proche n'y touche pas.
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/reminders/r1`), { enPauseJusquau: '2026-12-22', pauseUneFois: true }));
  await assertFails(updateDoc(doc(paul, `families/${FID}/reminders/r1`), { pauseUneFois: 'oui' }));
  await assertFails(updateDoc(doc(lea, `families/${FID}/reminders/r1`), { enPauseJusquau: '2026-12-25', pauseUneFois: true }));
  await assertFails(updateDoc(doc(paul, `families/${FID}/reminders/r1`), { auteur: 'lea' }));
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/birthdays/b1`), { name: 'Léon' }));
  // « Paul a modifié … » (cloche des autres) : seulement en son propre nom, à l'heure du serveur.
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/reminders/r1`), { title: 'Cachet', modifiePar: 'paul', modifieNom: 'Paul', modifieLe: serverTimestamp() }));
  await assertFails(updateDoc(doc(paul, `families/${FID}/reminders/r1`), { title: 'Cachet', modifiePar: 'lea', modifieNom: 'Léa', modifieLe: serverTimestamp() }));
  await assertFails(updateDoc(doc(paul, `families/${FID}/reminders/r1`), { title: 'Cachet', modifiePar: 'paul', modifieNom: 'Paul', modifieLe: Timestamp.fromMillis(1) }));
  // La tablette note « c'est fait » ; un proche aussi peut seulement cocher ces deux champs.
  await assertSucceeds(updateDoc(doc(tablette('tab'), `families/${FID}/reminders/r1`), { lastAck: '2026-12-16 12:01' }));
  // Un responsable : oui. Un ancien rappel sans auteur : responsables seulement.
  await assertSucceeds(updateDoc(doc(julie, `families/${FID}/reminders/r1`), { title: 'Cachet' }));
  await assertFails(updateDoc(doc(paul, `families/${FID}/reminders/ancien`), { title: 'X' }));
  await assertFails(deleteDoc(doc(paul, `families/${FID}/reminders/ancien`)));
  await assertSucceeds(deleteDoc(doc(julie, `families/${FID}/reminders/ancien`)));
  await assertSucceeds(deleteDoc(doc(paul, `families/${FID}/reminders/r1`)));
  await assertSucceeds(deleteDoc(doc(julie, `families/${FID}/birthdays/b1`)));
});

// Réactions des proches sur une photo ou une vidéo (ap11, 21/12) : chacun sa case, rien d'autre ne change.
test('réactions : chacun pose, change et retire la sienne, jamais celle d\'un autre', async () => {
  await famille();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `families/${FID}/members/paul`), fiche('paul', { status: 'active' }));
    await setDoc(doc(db, `families/${FID}/posts/p1`), { ...envoi('julie'), createdAt: Timestamp.now() });
    await setDoc(doc(db, `families/${FID}/posts/m1`), { ...envoi('julie', { type: 'message', text: 'Coucou' }), createdAt: Timestamp.now() });
  });
  const paul = proche('paul');
  const r = (e, extra = {}) => ({ e, nom: 'Paul', le: serverTimestamp(), ...extra });
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/posts/p1`), 'reactions.paul', r('❤️')));
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/posts/p1`), 'reactions.paul', r('😂')));
  await assertSucceeds(updateDoc(doc(proche('julie'), `families/${FID}/posts/p1`), 'reactions.julie', { e: '👍', nom: 'Julie', le: serverTimestamp() }));
  // La case d'un autre, une heure choisie par le téléphone, un texte trop long, un autre champ en même temps : refusés.
  await assertFails(updateDoc(doc(paul, `families/${FID}/posts/p1`), 'reactions.julie', deleteField()));
  await assertFails(updateDoc(doc(paul, `families/${FID}/posts/p1`), 'reactions.paul', r('❤️', { le: Timestamp.now() })));
  await assertFails(updateDoc(doc(paul, `families/${FID}/posts/p1`), 'reactions.paul', r('x'.repeat(40))));
  await assertFails(updateDoc(doc(paul, `families/${FID}/posts/p1`), 'reactions.paul', r('❤️', { lien: 'x' })));
  await assertFails(updateDoc(doc(paul, `families/${FID}/posts/p1`), { 'reactions.paul': r('❤️'), text: 'Autre' }));
  // Sur un message écrit aussi (Tanguy 23/12), avec les mêmes limites.
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/posts/m1`), 'reactions.paul', r('❤️')));
  await assertFails(updateDoc(doc(paul, `families/${FID}/posts/m1`), { 'reactions.paul': r('😂'), text: 'Autre' }));
  // Un inconnu à la famille : refusé.
  await assertFails(updateDoc(doc(proche('eve'), `families/${FID}/posts/p1`), 'reactions.eve', { e: '❤️', nom: 'Eve', le: serverTimestamp() }));
  // Retirer la sienne.
  await assertSucceeds(updateDoc(doc(paul, `families/${FID}/posts/p1`), 'reactions.paul', deleteField()));
  // Un envoi ne naît pas avec des réactions.
  await assertFails(setDoc(doc(proche('julie'), `families/${FID}/posts/p2`), envoi('julie', { reactions: { julie: { e: '❤️', nom: 'Julie', le: serverTimestamp() } } })));
});
