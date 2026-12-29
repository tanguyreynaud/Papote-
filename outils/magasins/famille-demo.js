// Famille inventée et compte de démonstration pour les examinateurs d'Apple et de Google Play. Ils ne lisent pas notre
// boîte mail : l'adresse choisie se connecte avec un code fixe (reglages/compte-demo, functions/connexion.js).
//
//   node outils/magasins/famille-demo.js --cle=<clé admin.json> --email=<adresse> --code=<6 chiffres> [--en-ligne]
//   node outils/magasins/famille-demo.js --cle=<clé admin.json> --effacer [--en-ligne]
//
// Sans --en-ligne : dit ce qui serait fait et n'écrit rien. La clé et le code ne vont ni dans le dépôt, qui est public,
// ni dans un message : le code se colle seulement dans « Accès à l'appli » (Play) et « Connexion requise » (Apple).
// Famille à part (families/demo-magasins), sans abonnement ni commande : aucune vraie famille n'est lue ni changée.
// La tablette d'essai s'ajoute ensuite depuis l'appli, avec ce compte, comme chez un client.
// Essai : functions/parcours/famille-demo.parcours.js.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FID = 'demo-magasins';
const UID = 'demo-magasins-examinateur';
const VITRINE = path.join(__dirname, '..', '..', 'vitrine');
// Même calcul que functions/connexion.js (empreinte), vérifié par l'essai.
const empreinte = (email, code) => crypto.createHash('sha256').update(`code-connexion:${email}:${code}`).digest('hex');

const HEURE = 3600e3;
const JOUR = 24 * HEURE;
const PROCHES = [
  { uid: UID, name: 'Camille' },
  { uid: 'demo-magasins-thomas', name: 'Thomas' },
  { uid: 'demo-magasins-anne', name: 'Anne' },
];

function envois(maintenant) {
  const [camille, thomas, anne] = PROCHES;
  const image = (f) => `data:image/jpeg;base64,${fs.readFileSync(path.join(VITRINE, f)).toString('base64')}`;
  return [
    { id: 'demo-photo-1', type: 'photo', qui: camille, text: 'Regarde qui se tient debout !', il: 3 * HEURE, image: image('bebe.jpg') },
    { id: 'demo-photo-2', type: 'photo', qui: thomas, text: 'Mamie et sa tablette', il: 2 * JOUR, image: image('mamie.jpg') },
    { id: 'demo-message-1', type: 'message', qui: thomas, text: 'Bonjour Mamie ! On arrive dimanche vers midi.', il: JOUR },
    { id: 'demo-message-2', type: 'message', qui: anne, text: 'J\'apporte le gâteau au chocolat', il: 20 * HEURE },
    { id: 'demo-message-3', type: 'message', qui: camille, text: 'Coucou Mamie, on pense fort à toi !', il: HEURE },
  ].map((e) => ({ ...e, le: new Date(maintenant - e.il) }));
}

/** Pose (ou repose à neuf) la famille de démonstration. auth : admin.auth(). */
async function poser({ db, auth, email, code, maintenant = Date.now() }) {
  const adresse = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(adresse)) throw new Error('--email : une adresse complète.');
  if (!/^\d{6}$/.test(String(code || '')) || /^(\d)\1{5}$|^123456$/.test(code)) throw new Error('--code : 6 chiffres, pas une suite facile.');
  // Jamais l'adresse d'une vraie personne : elle deviendrait accessible avec le code fixe.
  const deja = await auth.getUserByEmail(adresse).then((u) => u.uid, () => null);
  if (deja && deja !== UID) throw new Error('Cette adresse a déjà un compte Papote : en choisir une réservée à la démonstration.');
  if (deja) await auth.updateUser(UID, { displayName: 'Camille' });
  else await auth.createUser({ uid: UID, email: adresse, emailVerified: true, displayName: 'Camille' });

  const arrivee = new Date(maintenant - 40 * JOUR);
  const famille = db.doc(`families/${FID}`);
  const avant = await famille.get();
  await famille.set({
    name: 'Mamie Jeanne', createdBy: UID, admins: [], rev: (avant.get('rev') || 0) + 1, demo: true,
    ...(avant.exists ? {} : { code: crypto.randomBytes(6).toString('hex').toUpperCase().replace(/[01]/g, 'X').slice(0, 8), createdAt: arrivee, abonnement: { statut: 'offert' } }),
  }, { merge: true });
  const famCode = (await famille.get()).get('code');
  for (const p of PROCHES) {
    await famille.collection('members').doc(p.uid).set({
      uid: p.uid, name: p.name, role: 'famille', status: 'active', code: famCode, joinedAt: arrivee, ...(p.uid === UID ? { email: adresse } : {}),
    }, { merge: true });
  }
  for (const e of envois(maintenant)) {
    const ref = famille.collection('posts').doc(e.id);
    if (e.image) await ref.collection('media').doc('image').set({ data: e.image });
    await ref.set({
      type: e.type, text: e.text, image: null, authorUid: e.qui.uid, authorName: e.qui.name, createdAt: e.le,
      seenAt: new Date(e.le.getTime() + 20 * 60e3), hearts: 0, ...(e.image ? { thumb: e.image, hasMedia: true } : {}),
    });
  }
  await famille.collection('reminders').doc('demo-rappel-1').set({ kind: 'autre', title: 'Arroser les fleurs', time: '18:00', repeat: 'daily', days: [], avanceMin: 15, createdBy: 'Camille', createdAt: arrivee });
  await famille.collection('birthdays').doc('demo-anniversaire-1').set({ name: 'Léo', day: 2, month: 11, year: 2019, createdBy: 'Camille', createdAt: arrivee });
  // En dernier : la connexion par code fixe n'existe que si la famille est en place.
  await db.doc('reglages/compte-demo').set({ email: adresse, h: empreinte(adresse, code), le: new Date(maintenant) });
  return { fid: FID, uid: UID };
}

/** Ferme l'accès des examinateurs et efface la famille inventée (la tablette d'essai en est sortie d'abord). */
async function effacer({ db, auth }) {
  await db.doc('reglages/compte-demo').delete();
  const famille = db.doc(`families/${FID}`);
  const tablettes = await famille.collection('members').where('role', '==', 'tablette').get();
  if (!tablettes.empty) throw new Error('Accès fermé. Retirer d\'abord la tablette d\'essai de cette famille (admin), puis relancer.');
  await db.recursiveDelete(famille);
  await auth.deleteUser(UID).catch((e) => { if (e.code !== 'auth/user-not-found') throw e; });
}

module.exports = { poser, effacer, empreinte, FID, UID };

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const lire = (nom) => (args.find((a) => a.startsWith(`--${nom}=`)) || '').slice(nom.length + 3);
    const cle = lire('cle');
    if (!cle) throw new Error('--cle=<chemin de la clé admin> manque.');
    const quoi = args.includes('--effacer') ? 'effacer la famille de démonstration et fermer l\'accès' : `poser la famille « Mamie Jeanne » et l'accès par code pour ${lire('email') || '(adresse manquante)'}`;
    if (!args.includes('--en-ligne')) { console.log(`Rien n'est écrit. Avec --en-ligne : ${quoi}.`); return; }
    const admin = require(require.resolve('firebase-admin', { paths: [path.join(__dirname, '..', '..', 'functions')] }));
    const { getFirestore } = require(require.resolve('firebase-admin/firestore', { paths: [path.join(__dirname, '..', '..', 'functions')] }));
    const app = admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(cle, 'utf8'))) });
    const ctx = { db: getFirestore(app, 'europe'), auth: admin.auth() };
    if (args.includes('--effacer')) await effacer(ctx); else await poser({ ...ctx, email: lire('email'), code: lire('code') });
    console.log(`Fait : ${quoi}.`);
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
