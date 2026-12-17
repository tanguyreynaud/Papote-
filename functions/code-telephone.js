// Vérification du numéro de portable d'un proche par un code SMS (Tanguy, 17/12).
//
// Avant : le numéro tapé dans « Vos informations » ou Profil allait tel quel sur members/{uid}.telephone. Une faute de
// frappe, et la tablette appelait un inconnu au SOS, lui envoyait les SMS d'alerte, et décrochait ses appels sous le nom
// et la photo du proche. Maintenant :
//   demanderCodeTelephone  onCall { fid, tel } -> { tablette: bool }
//     Le numéro attend sur members/{uid}.telephoneAVerifier ; un code à 6 chiffres part par SMS DE LA TABLETTE de la
//     famille (choix de Tanguy : gratuit, et le SMS vient du numéro de Mamie) : ordre families/{fid}/commands « codeTel »,
//     le code dans commands/{id}/secret/code (lisible de la seule tablette, comme le mot de passe du wifi). Tablette
//     éteinte : l'ordre attend, il part à son retour (24 h au plus). Pas de tablette encore : rien ne part,
//     « Renvoyer un code » une fois qu'elle est là.
//   verifierCodeTelephone  onCall { fid, code } -> { ok: true, telephone } | { ok: false, restants }
//     Bon code : members/{uid}.telephone = le numéro (seul le serveur l'écrit désormais, firestore.rules), puis
//     families/{fid}.rev + 1 pour que la tablette relise ses proches.
// Le code n'est gardé que haché, dans codesTel/{fid}_{uid}, que personne ne lit (aucune règle) : le proche ne peut pas
// le retrouver sans le SMS. 5 essais par code, 5 codes par jour et par proche.

const crypto = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { telNormalise } = require('./tel-unique');

const VALIDITE_MS = 24 * 3600 * 1000;
const ESSAIS = 5;
const CODES_PAR_JOUR = 5;

// « 0612345678 » → « 06 12 34 56 78 » : la forme de members/{uid}.telephone (firestore.rules, telephoneValide).
const espace = (t) => t.replace(/(\d{2})(?=\d)/g, '$1 ');
const empreinte = (uid, code) => crypto.createHash('sha256').update(`${uid}:${code}`).digest('hex');
const jourDe = (ms) => new Date(ms).toISOString().slice(0, 10);

async function membreDe(db, fid, uid) {
  if (typeof fid !== 'string' || !fid || fid.includes('/')) throw new HttpsError('invalid-argument', 'Famille manquante.');
  const [famille, membre] = await Promise.all([db.doc(`families/${fid}`).get(), db.doc(`families/${fid}/members/${uid}`).get()]);
  if (!famille.exists || !membre.exists) throw new HttpsError('permission-denied', 'Vous ne faites pas partie de cette famille.');
  const m = membre.data();
  if (m.role === 'tablette' || (m.status && m.status !== 'active')) throw new HttpsError('permission-denied', 'Vous ne faites pas partie de cette famille.');
  return { famille: famille.data(), membre: m };
}

// Prénom de l'autre proche qui a déjà ce numéro (vérifié ou en attente), sinon ''.
async function prisPar(db, fid, uid, t) {
  const snap = await db.collection(`families/${fid}/members`).get();
  const autre = snap.docs.find((d) => d.id !== uid && d.get('role') !== 'tablette'
    && (telNormalise(d.get('telephone')) === t || telNormalise(d.get('telephoneAVerifier')) === t));
  return autre ? (String(autre.get('name') || '').trim() || 'quelqu\'un d\'autre') : '';
}

async function demander({ db, uid, fid, tel, maintenant = Date.now(), tirer = () => crypto.randomInt(0, 1000000) }) {
  const { famille } = await membreDe(db, fid, uid);
  if (famille.abonnement && famille.abonnement.statut === 'resilie') {
    throw new HttpsError('failed-precondition', 'L\'abonnement Papote est arrêté.');
  }
  const t = telNormalise(tel);
  if (!t) throw new HttpsError('invalid-argument', 'Numéro de portable français attendu (06 ou 07).');
  const pris = await prisPar(db, fid, uid, t);
  if (pris) throw new HttpsError('already-exists', pris);
  const refCode = db.doc(`codesTel/${fid}_${uid}`);
  const avant = await refCode.get();
  const a = avant.exists ? avant.data() : {};
  const jour = jourDe(maintenant);
  const n = a.jour === jour ? (a.n || 0) : 0;
  if (n >= CODES_PAR_JOUR) throw new HttpsError('resource-exhausted', 'Trop de codes demandés aujourd\'hui. Réessayez demain.');
  // Un seul code valable à la fois : l'ordre d'avant encore en attente (tablette éteinte) est retiré.
  if (a.commande) {
    const ancien = db.doc(`families/${fid}/commands/${a.commande}`);
    await Promise.all([ancien.delete().catch(() => {}), db.doc(`families/${fid}/commands/${a.commande}/secret/code`).delete().catch(() => {})]);
  }
  const tablettes = await db.collection(`families/${fid}/members`).where('role', '==', 'tablette').get();
  const tablette = tablettes.docs.find((d) => !d.get('status') || d.get('status') === 'active');
  const code = String(tirer()).padStart(6, '0');
  const expire = Timestamp.fromMillis(maintenant + VALIDITE_MS);
  let commande = null;
  if (tablette) {
    const ref = db.collection(`families/${fid}/commands`).doc();
    commande = ref.id;
    await ref.set({ type: 'codeTel', target: tablette.id, tel: t, pour: uid, createdBy: uid, state: 'pending', createdAt: FieldValue.serverTimestamp() });
    await db.doc(`families/${fid}/commands/${commande}/secret/code`).set({ code, createdBy: 'serveur', expireAt: expire });
  }
  await refCode.set({ fid, uid, tel: t, empreinte: empreinte(uid, code), essais: 0, expireLe: expire, jour, n: n + 1, commande });
  await db.doc(`families/${fid}/members/${uid}`).update({ telephoneAVerifier: espace(t) });
  return { tablette: !!tablette, commande };
}

async function verifier({ db, uid, fid, code, maintenant = Date.now() }) {
  await membreDe(db, fid, uid);
  const refCode = db.doc(`codesTel/${fid}_${uid}`);
  const snap = await refCode.get();
  if (!snap.exists) throw new HttpsError('failed-precondition', 'aucun');
  const c = snap.data();
  if (c.expireLe && c.expireLe.toMillis() < maintenant) throw new HttpsError('deadline-exceeded', 'expire');
  if ((c.essais || 0) >= ESSAIS) throw new HttpsError('resource-exhausted', 'trop');
  const propre = String(code || '').replace(/\D/g, '');
  if (propre.length !== 6 || empreinte(uid, propre) !== c.empreinte) {
    await refCode.update({ essais: (c.essais || 0) + 1 });
    return { ok: false, restants: Math.max(0, ESSAIS - (c.essais || 0) - 1) };
  }
  // Pris entre-temps par un autre proche (deux écritures en même temps) : refusé, rien n'est écrit.
  const pris = await prisPar(db, fid, uid, c.tel);
  if (pris) throw new HttpsError('already-exists', pris);
  const telephone = espace(c.tel);
  await db.doc(`families/${fid}/members/${uid}`).update({
    telephone, telephoneVerifieLe: Timestamp.fromMillis(maintenant),
    telephoneAVerifier: FieldValue.delete(), telephoneGraceLe: FieldValue.delete(),
  });
  await refCode.delete();
  await db.doc(`families/${fid}`).update({ rev: FieldValue.increment(1) });
  return { ok: true, telephone };
}

// Proches inscrits avant le 17/12 (numéro jamais vérifié) : 14 jours pour le confirmer (carte « Confirmez votre numéro »
// dans l'appli), puis le numéro repasse « à vérifier » : la tablette ne les appelle plus et refuse leurs appels tant
// que le code n'est pas tapé. Chaque jour (index.js, telephonesAVerifier). Renvoie le nombre de numéros mis de côté.
const GRACE_MS = 14 * 24 * 3600 * 1000;
async function grace({ db, maintenant = Date.now() }) {
  const snap = await db.collectionGroup('members').get();
  const familles = new Set();
  let retires = 0;
  for (const d of snap.docs) {
    const parent = d.ref.parent && d.ref.parent.parent;
    if (!parent || !parent.parent || parent.parent.id !== 'families') continue;
    const m = d.data();
    if (m.role === 'tablette' || !m.telephone || m.telephoneVerifieLe) continue;
    if (!m.telephoneGraceLe) { await d.ref.update({ telephoneGraceLe: Timestamp.fromMillis(maintenant) }); continue; }
    if (m.telephoneGraceLe.toMillis() + GRACE_MS > maintenant) continue;
    await d.ref.update({ telephoneAVerifier: m.telephone, telephone: FieldValue.delete(), telephoneGraceLe: FieldValue.delete() });
    familles.add(parent.id);
    retires++;
  }
  await Promise.all([...familles].map((fid) => db.doc(`families/${fid}`).update({ rev: FieldValue.increment(1) }).catch(() => {})));
  return retires;
}

module.exports = { demander, verifier, grace, GRACE_MS, empreinte, espace, VALIDITE_MS, ESSAIS, CODES_PAR_JOUR };
