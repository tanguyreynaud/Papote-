// Compte de démonstration des examinateurs d'Apple et de Google Play (30/12, oui de Tanguy). Ils n'ont pas de tablette et
// ne lisent ni notre boîte mail ni nos SMS : une adresse et un code fixe ouvrent une famille entièrement inventée, dont la
// tablette est jouée par l'appli elle-même (web/js/tablette-demo.js, branche de l'appli).
//
//   gestionDemo    admin, responsable seulement : { action: 'etat' | 'ouvrir' | 'fermer' }. « ouvrir » fabrique l'adresse et
//                  le code et les rend UNE fois : seule l'empreinte du code est gardée. Rien n'est à écrire dans le dépôt.
//   tabletteDemo   appli, ce compte seul : { jeton } de la tablette inventée. Remet aussi la famille à neuf si elle ne l'a
//                  pas été depuis 20 h (ce qu'a envoyé l'examinateur d'avant s'en va, les dates redeviennent récentes).
//
// Ce que ce compte n'affaiblit pas chez les vraies familles :
//   - la connexion (connexion.js) n'accepte le code fixe que pour CETTE adresse et ne rend que CE compte (UID) ;
//   - l'adresse est tirée au hasard (examen.xxxxxxxxxx@…) : le code à 6 chiffres ne se cherche pas sans elle ;
//   - la famille a un identifiant fixe (FID), sans commande ni abonnement payant ; ses deux comptes ne sont membres de rien
//     d'autre ; aucun droit d'admin ; aucun e-mail ne part vers cette adresse (mail.js) ;
//   - fermé (cas normal) : reglages/compte-demo n'existe pas, tout se comporte comme avant.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const FID = 'demo-magasins';
const UID = 'demo-magasins-examinateur';
const UID_TABLETTE = 'demo-magasins-tablette';
const DOCUMENT = 'reglages/compte-demo';
const REMISE_MS = 20 * 3600 * 1000;
const VERROU_MS = 2 * 60e3;
const SEUL_MS = 10 * 60e3; // tablette simulée muette depuis : plus aucun examinateur n'a l'appli ouverte
const HEURE = 3600e3;
const JOUR = 24 * HEURE;

const ADRESSE = /^examen\.[a-z2-9]{10}@mapapote\.fr$/;
const estAdresseDemo = (email) => ADRESSE.test(String(email || '').trim().toLowerCase());
// Listes et comptes de l'admin : la famille inventée n'est pas un client.
const sansDemo = (snap) => ({ docs: snap.docs.filter((d) => d.id !== FID) });
const auHasard = (alphabet, n) => Array.from({ length: n }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
const nouvelleAdresse = () => `examen.${auHasard('abcdefghjkmnpqrstuvwxyz23456789', 10)}@mapapote.fr`;
// Ni une suite ni six fois le même chiffre : les premiers essayés.
function nouveauCode() {
  for (;;) {
    const c = auHasard('0123456789', 6);
    if (!/^(\d)\1+$/.test(c) && !'01234567890'.includes(c) && !'09876543210'.includes(c)) return c;
  }
}

// ---------- La famille inventée ----------

const image = (f) => `data:image/jpeg;base64,${fs.readFileSync(path.join(__dirname, 'demo', f)).toString('base64')}`;
// Numéros réservés par l'Arcep à la fiction (06 39 98 …) : personne ne les a.
const PROCHES = [
  { uid: UID, name: 'Julie', genre: 'femme', telephone: '06 39 98 01 01', face: 'julie.jpg' },
  { uid: 'demo-magasins-thomas', name: 'Thomas', genre: 'homme', telephone: '06 39 98 01 02', face: 'thomas.jpg' },
  { uid: 'demo-magasins-anne', name: 'Anne', genre: 'femme', telephone: '06 39 98 01 03', face: 'anne.jpg' },
];
const [JULIE, THOMAS, ANNE] = PROCHES;
const ENVOIS = [
  { id: 'demo-photo-1', type: 'photo', qui: JULIE, text: 'Première fois à la mer !', il: 3 * HEURE, image: 'plage.jpg', coeur: true },
  { id: 'demo-photo-2', type: 'photo', qui: THOMAS, text: 'Huit bougies pour Léo', il: 2 * JOUR, image: 'bougies.jpg', coeur: true },
  { id: 'demo-photo-3', type: 'photo', qui: ANNE, text: 'On pense à toi', il: 4 * JOUR, image: 'selfie.jpg' },
  { id: 'demo-message-1', type: 'message', qui: THOMAS, text: 'Bonjour Mamie ! On arrive dimanche vers midi.', il: JOUR },
  { id: 'demo-message-2', type: 'message', qui: ANNE, text: 'J\'apporte le gâteau au chocolat.', il: 20 * HEURE, coeur: true },
  { id: 'demo-message-3', type: 'message', qui: JULIE, text: 'Coucou Mamie, on pense fort à toi !', il: 2 * HEURE },
];
const RAPPEL = { kind: 'autre', title: 'Arroser les fleurs', time: '18:00', repeat: 'daily', days: [], avanceMin: 15, createdBy: 'Julie' };
const ANNIVERSAIRE = { name: 'Léo', day: 2, month: 11, year: 2018, createdBy: 'Julie' };

// Ce qu'un responsable peut régler et que la famille inventée n'a pas : remis comme au départ.
const REGLAGES = ['alertePasVueJours', 'forfaitSim', 'meteoVille', 'sansRaccrocher', 'sonAppel', 'sonArrivee', 'sosOrdre', 'textSize', 'volumeAppel'];

const fiche = (p, code, arrivee, email) => ({
  uid: p.uid, name: p.name, role: 'famille', status: 'active', code, joinedAt: arrivee, genre: p.genre,
  telephone: p.telephone, telephoneVerifieLe: arrivee, face: image(p.face), ...(p.uid === UID ? { email } : {}),
});

/** Pose la famille, ou la remet à neuf. Les fiches des membres ne sont jamais effacées puis recréées : l'appli ouverte de
 *  l'examinateur croirait qu'il a été retiré de la famille. */
async function remettre({ db, email, maintenant = Date.now(), codeNeuf = false }) {
  const { FieldValue } = require('firebase-admin/firestore');
  const { regles } = require('./installation');
  const famille = db.doc(`families/${FID}`);
  const arrivee = new Date(maintenant - 40 * JOUR);
  const avant = await famille.get();
  const ancien = avant.get('code');
  let code = ancien;
  if (!code || codeNeuf) {
    code = regles.codeAuHasard();
    for (let i = 0; i < 5 && (await db.doc(`invites/${code}`).get()).exists; i++) code = regles.codeAuHasard();
  }
  const champs = {
    name: 'Mamie Jeanne', demo: true, code, createdBy: UID, admins: [], createdAt: arrivee, rev: (avant.get('rev') || 0) + 1,
    options: regles.OPTIONS_PAR_DEFAUT, veille: regles.VEILLE_NOUVELLE_FAMILLE, volume: regles.VOLUME_NOUVELLE_FAMILLE,
    volumeSonnerie: 100, luminosite: regles.LUMINOSITE_PAR_DEFAUT, reglee: true, naissance: { day: 14, month: 5, year: 1941 },
    installation: { etape: 'fini' }, abonnement: { statut: 'offert', majLe: FieldValue.serverTimestamp() },
    ...Object.fromEntries(REGLAGES.map((c) => [c, FieldValue.delete()])),
  };
  await famille.set(champs, { mergeFields: Object.keys(champs) }); // ce que le serveur calcule (nombre de proches, voix, stockage) reste
  for (const d of (await db.collection('invites').where('fid', '==', FID).get()).docs) if (d.id !== code) await d.ref.delete();
  await db.doc(`invites/${code}`).set({ fid: FID, createdBy: UID });

  const gardes = { members: [UID_TABLETTE, ...PROCHES.map((p) => p.uid)], posts: ENVOIS.map((e) => e.id) };
  for (const c of ['posts', 'reminders', 'birthdays', 'calls', 'commands', 'invitations', 'compteurs', 'members']) {
    // La remise à neuf part à l'ouverture de l'appli : ce que l'examinateur vient d'envoyer pendant ce temps reste.
    const recents = codeNeuf ? [] : (await famille.collection(c).select().get()).docs.filter((d) => d.createTime.toMillis() > maintenant).map((d) => d.id);
    for (const d of await famille.collection(c).listDocuments()) {
      if (!(gardes[c] || []).includes(d.id) && !recents.includes(d.id)) await db.recursiveDelete(d);
    }
  }
  for (const p of PROCHES) await famille.collection('members').doc(p.uid).set(fiche(p, code, arrivee, email));
  const vue = new Date(maintenant);
  await famille.collection('members').doc(UID_TABLETTE).set({
    uid: UID_TABLETTE, name: 'Mamie Jeanne', role: 'tablette', canCall: true, callable: true, joinedAt: arrivee, telephone: null,
    lastOnline: vue, lastSeen: vue, lastActive: vue, battery: { level: 100, charging: true }, wifi: { ssid: 'Maison' }, appVersion: '2.99.999', face: image('mamie.jpg'),
  });
  for (const e of ENVOIS) {
    const le = new Date(maintenant - e.il);
    const ref = famille.collection('posts').doc(e.id);
    const jpeg = e.image && image(e.image);
    if (jpeg) await ref.collection('media').doc('image').set({ data: jpeg });
    await ref.set({
      type: e.type, text: e.text, image: null, authorUid: e.qui.uid, authorName: e.qui.name, createdAt: le,
      seenAt: new Date(le.getTime() + 20 * 60e3), hearts: e.coeur ? 1 : 0, ...(jpeg ? { thumb: jpeg, hasMedia: true } : {}),
    });
  }
  await famille.collection('reminders').doc('demo-rappel-1').set({ ...RAPPEL, createdAt: arrivee });
  await famille.collection('birthdays').doc('demo-anniversaire-1').set({ ...ANNIVERSAIRE, createdAt: arrivee });
}

// ---------- Ouvrir, fermer (admin) ----------

const siAbsent = (e) => { if (e.code !== 'auth/user-not-found') throw e; };

/** Le compte de l'examinateur tel qu'il doit être. Aussi à chaque connexion par le code fixe (connexion.js) : effacé ou
 *  changé par un examinateur, il se répare, sans nouveau code à donner aux magasins. */
async function assurerCompte(auth, email) {
  const compte = { email, emailVerified: true, displayName: 'Julie', disabled: false };
  try {
    // Rien à réparer : on n'y touche pas (changer l'adresse ferme les connexions des autres examinateurs).
    const u = await auth.getUser(UID);
    if (u.email === email && u.emailVerified && !u.disabled) return;
    await auth.updateUser(UID, compte);
  } catch (e) {
    siAbsent(e);
    await auth.createUser({ uid: UID, ...compte });
  }
}

/** À chaque connexion par le code fixe : le compte, et sa famille telle qu'un examinateur doit la trouver.
 *  Manquante (effacée, compte supprimé) : refaite, sinon l'appli montrerait « Rejoindre une famille ». Personne d'autre dans
 *  la démonstration (la tablette simulée bat chaque minute tant qu'une appli est ouverte) : à neuf aussi, l'examinateur
 *  d'avant a pu retirer des proches, changer les réglages ou effacer les photos. Quelqu'un d'autre l'utilise : on ne lui
 *  change rien, sauf si les deux proches sont partis, car « Signaler » et « Masquer » (exigés par les deux magasins)
 *  n'auraient plus personne à montrer. */
async function assurerEntree({ db, auth, email, maintenant = Date.now(), logger = console }) {
  await assurerCompte(auth, email);
  const famille = db.doc(`families/${FID}`);
  const membre = (uid) => famille.collection('members').doc(uid);
  const [f, moi, tablette, ...proches] = await Promise.all([famille, ...[UID, UID_TABLETTE, THOMAS.uid, ANNE.uid].map(membre)].map((r) => r.get()));
  if (!f.exists || !moi.exists) { await remettre({ db, email }); return; }
  try {
    if (!tablette.exists || maintenant - (ms(tablette.get('lastOnline')) || 0) > SEUL_MS) {
      await remettre({ db, email, maintenant });
      await db.doc(DOCUMENT).update({ remisLe: new Date(maintenant) });
    } else if (!proches.some((p) => p.exists)) {
      for (const p of [THOMAS, ANNE]) await membre(p.uid).set(fiche(p, f.get('code'), new Date(maintenant - 40 * JOUR), email));
    }
  } catch (e) {
    logger.error('Famille de démonstration : pas remise à neuf à la connexion', e); // il entre quand même
  }
}

/** Ouvre l'accès : { email, code }, montrés une seule fois. Rouvrir remplace les deux (les anciens ne marchent plus). */
async function ouvrir({ db, auth, par, maintenant = Date.now() }) {
  const { empreinte } = require('./connexion');
  const email = nouvelleAdresse();
  const code = nouveauCode();
  // L'ancien code ne vaut plus dès maintenant, même si la suite échoue. Le document reste, sans code : une remise à neuf
  // en cours ne croit pas la démonstration fermée.
  await db.doc(DOCUMENT).set({ ouverture: true });
  await auth.revokeRefreshTokens(UID_TABLETTE).catch(siAbsent);
  // Compte refait de zéro : un compte Google ou un mot de passe ajouté par quelqu'un qui avait l'ancien code part avec.
  await auth.deleteUser(UID).catch(siAbsent);
  await assurerCompte(auth, email);
  await auth.revokeRefreshTokens(UID);
  await require('./sessions').oublierTelephones(db, UID, maintenant);
  await db.recursiveDelete(db.collection(`families/${FID}/members/${UID}/private`)); // plus de notification aux anciens téléphones
  await remettre({ db, email, maintenant, codeNeuf: true });
  // En dernier : le code n'existe que si la famille est en place.
  await db.doc(DOCUMENT).set({ email, h: empreinte(email, code), le: new Date(maintenant), remisLe: new Date(maintenant), par: par || null });
  return { email, code };
}

/** Ferme l'accès, puis efface la famille, ses fichiers et ses deux comptes. effacerFamille : gestion.js. */
async function fermer({ db, auth, effacerFamille, par }) {
  await db.doc(DOCUMENT).delete();
  for (const uid of [UID, UID_TABLETTE]) {
    await auth.deleteUser(uid).catch(siAbsent);
  }
  const snap = await db.doc(`families/${FID}`).get();
  if (snap.exists) await effacerFamille({ fid: FID, snap, commandes: [], par });
}

const ms = (v) => (v && v.toMillis ? v.toMillis() : null);
async function etat(db) {
  const s = await db.doc(DOCUMENT).get();
  return s.exists && s.get('email') ? { ouvert: true, email: s.get('email'), le: ms(s.get('le')), par: s.get('par') || null, visiteLe: ms(s.get('visiteLe')) }
    // Ouverture ou fermeture interrompue : « Fermer » reste proposé tant que la famille est là.
    : { ouvert: false, ...(s.exists || (await db.doc(`families/${FID}`).get()).exists ? { reste: true } : {}) };
}

/** Appel de l'admin, une fois le droit vérifié (index.js, gestionDemo). */
async function gestion({ db, auth, effacerFamille, HttpsError, logger }, request) {
  const par = request.auth.token.email || request.auth.uid;
  const action = (request.data || {}).action;
  if (action === 'etat') return etat(db);
  if (action === 'ouvrir') {
    const r = await ouvrir({ db, auth, par });
    logger.warn(`Compte de démonstration ouvert par ${par}`); // jamais l'adresse ni le code dans le journal
    return { ...(await etat(db)), ...r };
  }
  if (action === 'fermer') {
    await fermer({ db, auth, effacerFamille, par });
    logger.warn(`Compte de démonstration fermé par ${par}`);
    return { ouvert: false };
  }
  throw new HttpsError('invalid-argument', 'Action inconnue.');
}

// ---------- La tablette inventée (appli) ----------

function brancherTablette({ db, auth, HttpsError, logger, effacerFamille }) {
  return async (request) => {
    const refus = () => new HttpsError('permission-denied', 'Réservé au compte de démonstration.');
    if (!request.auth || request.auth.uid !== UID) throw refus();
    const ref = db.doc(DOCUMENT);
    const maintenant = Date.now();
    // Une seule remise à neuf, même si deux téléphones s'ouvrent ensemble. Ratée, elle est refaite à l'ouverture suivante.
    const r = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists || !s.get('email')) return null;
      const aRemettre = maintenant - (ms(s.get('remisLe')) || 0) > REMISE_MS && maintenant - (ms(s.get('remiseEnCours')) || 0) > VERROU_MS;
      tx.update(ref, { visiteLe: new Date(maintenant), ...(aRemettre ? { remiseEnCours: new Date(maintenant) } : {}) });
      return { aRemettre, email: s.get('email') };
    });
    if (!r) throw refus();
    if (r.aRemettre) {
      try {
        await remettre({ db, email: r.email, maintenant });
        // Fermée ou rouverte pendant ce temps : rien ne doit rester de l'ancienne.
        const s = await ref.get();
        if (!s.exists) {
          const famille = await db.doc(`families/${FID}`).get();
          if (famille.exists) await effacerFamille({ fid: FID, snap: famille, commandes: [], par: 'démonstration' });
          throw refus();
        }
        if (s.get('email') !== r.email) throw refus();
        await ref.update({ remisLe: new Date(maintenant) });
      } catch (e) {
        if (e instanceof HttpsError) throw e;
        logger.error('Famille de démonstration : remise à neuf incomplète', e);
      }
    }
    return { jeton: await auth().createCustomToken(UID_TABLETTE) };
  };
}

module.exports = { FID, UID, UID_TABLETTE, DOCUMENT, REMISE_MS, estAdresseDemo, nouvelleAdresse, nouveauCode, assurerCompte, assurerEntree, sansDemo, remettre, ouvrir, fermer, etat, gestion, brancherTablette };
