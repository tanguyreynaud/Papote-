// Compte de l'app famille : connexion Google ou lien par e-mail, en gardant le profil anonyme
// d'avant (même uid), puis la liste de ses familles et de ses invitations.
import {
  GoogleAuthProvider, EmailAuthProvider, signInWithPopup, linkWithPopup, signInWithCredential,
  signInWithRedirect, linkWithRedirect, getRedirectResult,
  linkWithCredential, isSignInWithEmailLink, signInWithEmailLink, sendSignInLinkToEmail, signOut, signInWithCustomToken,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import {
  collectionGroup, query, where, getDocs,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import {
  auth, db, doc, getDoc, updateDoc, serverTimestamp, redirectionGooglePossible, ecrireMaintenant,
} from './firebase.js';

const EMAIL_KEY = 'papote.emailLien';
const ALREADY_USED = ['auth/credential-already-in-use', 'auth/email-already-in-use', 'auth/provider-already-linked'];

export const isRealAccount = (user) => !!user && !user.isAnonymous && !!user.email;

export function myEmail() {
  return (auth.currentUser?.email || '').toLowerCase();
}

// ---------- Connexion ----------

export async function signInGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const user = auth.currentUser;
  try {
    if (user && user.isAnonymous) {
      // On rattache le compte Google au profil actuel : même uid, la famille est gardée.
      try {
        return (await linkWithPopup(user, provider)).user;
      } catch (err) {
        if (!ALREADY_USED.includes(err.code)) throw err;
        // Ce compte Google sert déjà ailleurs : on se connecte avec lui.
        const cred = GoogleAuthProvider.credentialFromError(err);
        if (cred) return (await signInWithCredential(auth, cred)).user;
      }
    }
    return (await signInWithPopup(auth, provider)).user;
  } catch (err) {
    // Fenêtre bloquée (app installée, certains téléphones) : on passe par une redirection.
    if (err.code !== 'auth/popup-blocked' && err.code !== 'auth/operation-not-supported-in-this-environment') throw err;
    // Sauf si la redirection ne peut pas aboutir ici (firebase.js) : l'erreur remonte, la page le dit avec des mots
    // simples et propose le lien par e-mail, au lieu d'envoyer vers une page blanche en anglais.
    if (!redirectionGooglePossible) throw Object.assign(err, { code: 'auth/popup-blocked' });
    if (user && user.isAnonymous) await linkWithRedirect(user, provider);
    else await signInWithRedirect(auth, provider);
    return null;
  }
}

/** Retour d'une connexion par redirection (voir signInGoogle). */
export async function finishRedirect() {
  try {
    return (await getRedirectResult(auth))?.user || null;
  } catch (err) {
    if (!ALREADY_USED.includes(err.code)) throw err;
    const cred = GoogleAuthProvider.credentialFromError(err);
    return cred ? (await signInWithCredential(auth, cred)).user : null;
  }
}

// Le lien de connexion part de Papote, en français (fonction lienConnexion, functions/connexion.js), plus de
// l'e-mail anglais de Firebase (Tanguy, 20/11). Si la fonction échoue, l'erreur remonte et la personne réessaie
// (famille.js, form-email) : pas de repli sur une panne. Un seul repli, demandé par le serveur lui-même
// (« repli: true », Tanguy 27/11) : plus de 100 liens partis de Papote aujourd'hui, ou réserve des e-mails urgents
// entamée. Le lien est alors demandé à Firebase, en français (e-mail de Google, mêmes réglages de retour) :
// personne n'est bloqué, et les e-mails d'alerte et de SOS gardent leur place. Un double appui pendant l'envoi reçoit la même
// réponse : un seul e-mail part.
//
// L'adresse voyage dans le lien (« adresse= », Tanguy 03/12) : celui qui touche le lien de son e-mail est connecté tout
// de suite, même sur un autre téléphone ou dans un autre navigateur, sans « Confirmez votre adresse ». Le lien reste à
// usage unique et de courte durée (code de Firebase) ; l'adresse, elle, est déjà connue de qui a reçu l'e-mail.
// « appli=1 » : demandé depuis l'appli de l'écran d'accueil d'un iPhone, où le lien s'ouvrira dans le navigateur ;
// la page propose alors de le copier pour l'appli au lieu de connecter le navigateur à sa place (famille.js).
const appliIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
// Arrivé par un lien ou un QR code d'invitation (« ?code=…&pour=… », gardé sur ce téléphone par famille.js) : le code
// voyage aussi dans le lien de connexion (Tanguy, 14/12). Avant, il ne restait que dans la mémoire du navigateur où
// l'invitation avait été ouverte ; le bouton de l'e-mail ouvert ailleurs (Gmail réglé sur un autre navigateur,
// invitation ouverte dans WhatsApp ou Messenger, e-mail lu sur un autre appareil) arrivait sur « Entrez le code
// famille », le champ vide. Le serveur refuse une adresse de retour de plus de 300 caractères : le code passe
// toujours, le nom de la famille et le prénom de celui qui invite seulement s'ils tiennent.
const INVITE_KEY = 'papote.codeInvite';
function suiteInvitation(place) {
  let code; let pour; let de;
  try {
    code = localStorage.getItem(INVITE_KEY);
    pour = localStorage.getItem(`${INVITE_KEY}.pour`);
    de = localStorage.getItem(`${INVITE_KEY}.de`);
  } catch (e) { return ''; }
  if (!code || !/^[A-Za-z0-9-]{4,20}$/.test(code)) return '';
  let suite = `&code=${encodeURIComponent(code)}`;
  if (suite.length > place) return '';
  for (const [cle, valeur] of [['pour', pour], ['de', de]]) {
    const plus = valeur ? `&${cle}=${encodeURIComponent(valeur)}` : '';
    if (plus && suite.length + plus.length <= place) suite += plus;
  }
  return suite;
}
export function retourDuLien(email) {
  const base = `${location.origin}/?lien=1&adresse=${encodeURIComponent(email)}${appliIphone() ? '&appli=1' : ''}`;
  return base + suiteInvitation(300 - base.length);
}
/** L'adresse portée par un lien de connexion (lien de connexion : adresse= ; e-mail d'invitation : code= et email=). */
export function adresseDuLien(lien = location.href) {
  try {
    // Lien copié dans l'e-mail (appui long) : c'est l'adresse de Firebase, la nôtre est dans « continueUrl ».
    const u = new URL(lien);
    const q = u.searchParams.get('continueUrl') ? new URL(u.searchParams.get('continueUrl')).searchParams : u.searchParams;
    const a = (q.get('adresse') || (q.get('code') && q.get('email')) || '').trim().slice(0, 120);
    return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(a) ? a : '';
  } catch (e) { return ''; }
}
/** Lien demandé depuis l'appli de l'écran d'accueil (iPhone) et ouvert ici, dans le navigateur. */
export function lienPourAppli(lien = location.href) {
  try { return new URL(lien).searchParams.get('appli') === '1'; } catch (e) { return false; }
}

let envoiEnCours = null;
export function sendEmailLink(email) {
  if (envoiEnCours) return envoiEnCours;
  envoiEnCours = (async () => {
    const retour = retourDuLien(email);
    // Appli de l'écran d'accueil d'un iPhone : un lien ne peut pas l'ouvrir (règle d'Apple), on demande un code à
    // 6 chiffres à taper ici (Tanguy, 03/12). Le serveur répond « code: true » s'il l'a envoyé ; sinon (repli sur
    // l'e-mail de Firebase, serveur d'avant) c'est un lien, à coller comme avant.
    const demande = { email, retour };
    if (codePossible()) demande.code = true;
    const { data } = await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'lienConnexion')(demande);
    if (data && data.repli === true) {
      auth.languageCode = 'fr';
      await sendSignInLinkToEmail(auth, email, { url: retour, handleCodeInApp: true });
    }
    try {
      localStorage.setItem(EMAIL_KEY, email);
      if (data && data.code === true) localStorage.setItem(`${EMAIL_KEY}.code`, '1'); else localStorage.removeItem(`${EMAIL_KEY}.code`);
    } catch (e) { /* stockage indisponible */ }
  })().finally(() => { envoiEnCours = null; });
  return envoiEnCours;
}

/** Adresse à qui un lien de connexion a été envoyé depuis ce téléphone (lien pas encore utilisé). */
export function pendingEmail() {
  try { return localStorage.getItem(EMAIL_KEY) || ''; } catch (e) { return ''; }
}

/** Appli de l'écran d'accueil d'un iPhone : la connexion passe par un code à taper (pas pour un ancien profil sans
 *  compte, qui garde le lien pour conserver son profil). */
// Appli Android Papote (23/12) : un lien de l'e-mail s'ouvrirait dans Chrome, pas dans l'appli → le code aussi.
const appliAndroid = () => /PapoteAndroid\//.test(navigator.userAgent);
export const codePossible = () => (appliIphone() || appliAndroid()) && !(auth.currentUser && auth.currentUser.isAnonymous);
/** Un code à 6 chiffres a été envoyé à pendingEmail() et pas encore utilisé. */
export function codeAttendu() {
  try { return localStorage.getItem(`${EMAIL_KEY}.code`) === '1' && !!localStorage.getItem(EMAIL_KEY); } catch (e) { return false; }
}
/** « Changer d'adresse » : le code attendu est oublié, retour à la connexion. */
export function oublierCode() {
  try { localStorage.removeItem(EMAIL_KEY); localStorage.removeItem(`${EMAIL_KEY}.code`); } catch (e) { /* rien */ }
}
/** Revenu taper le code déjà envoyé à cette adresse. */
export function attendreCode(email) {
  try { localStorage.setItem(EMAIL_KEY, email); localStorage.setItem(`${EMAIL_KEY}.code`, '1'); } catch (e) { /* rien */ }
}
/** Termine la connexion avec le code reçu par e-mail (fonction connexionParCode). */
let codeAccepte = null; // { email, code, jeton }
export async function completeCode(email, code) {
  // Code accepté par le serveur (il ne sert qu'une fois), puis réseau coupé avant la connexion : « Valider » disait
  // « Ce code ne marche plus » (01/01). Le jeton reçu est gardé pour ce même code, le temps de la page.
  if (codeAccepte?.email !== email || codeAccepte.code !== code) {
    const { data } = await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'connexionParCode')({ email, code });
    codeAccepte = { email, code, jeton: data.jeton };
  }
  let user;
  try {
    ({ user } = await signInWithCustomToken(auth, codeAccepte.jeton));
  } catch (err) {
    if (!/network|timeout/i.test(String(err?.code || ''))) codeAccepte = null;
    throw err;
  }
  codeAccepte = null;
  try { localStorage.removeItem(EMAIL_KEY); localStorage.removeItem(`${EMAIL_KEY}.code`); localStorage.removeItem('papote.lienEnvoye'); } catch (e) { /* rien */ }
  return user;
}

/**
 * Billet de la page « Merci » du site (Tanguy, 09/12) : celui qui vient de payer entre sans se connecter. Le serveur
 * (connexionParBillet) l'échange contre une connexion, une seule fois ; adresse déjà connue de Papote, billet trop
 * vieux ou déjà servi : null, et la page de connexion s'affiche, l'adresse déjà remplie.
 */
export async function completeBillet(billet) {
  try {
    const { data } = await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'connexionParBillet')({ billet });
    if (!data || !data.jeton) return null;
    return (await signInWithCustomToken(auth, data.jeton)).user;
  } catch (err) {
    console.warn('Billet de la page Merci', err);
    return null;
  }
}

/** Compte ouvert par ce billet (marque « billet ») : la boîte e-mail n'est pas encore prouvée. */
async function marqueBillet(user = auth.currentUser) {
  if (!isRealAccount(user)) return null;
  try {
    const r = await user.getIdTokenResult();
    return r.claims && r.claims.billet === true ? r : null;
  } catch (e) { return null; }
}

// Code du lien de connexion qui vient de servir, gardé jusqu'à la réponse du serveur (réseau coupé : à la prochaine ouverture).
const CODE_LIEN_KEY = 'papote.codeLien';
let codeLien = null;
function garderCodeLien(lien) {
  try { codeLien = new URL(lien).searchParams.get('oobCode'); } catch (e) { codeLien = null; }
  try { if (codeLien) localStorage.setItem(CODE_LIEN_KEY, codeLien); else localStorage.removeItem(CODE_LIEN_KEY); } catch (e) { /* gardé en mémoire */ }
}
function codeLienGarde() {
  if (codeLien) return codeLien;
  try { return localStorage.getItem(CODE_LIEN_KEY) || null; } catch (e) { return null; }
}
function oublierCodeLien() {
  codeLien = null;
  try { localStorage.removeItem(CODE_LIEN_KEY); } catch (e) { /* rien */ }
}

/**
 * Compte ouvert par le billet, qui vient d'entrer par un lien d'e-mail ou par Google. Le serveur (boiteProuvee) vérifie
 * la preuve (le code du lien reçu, ou un compte Google de la même adresse), retire la marque, ferme les connexions
 * d'avant et rend une connexion neuve pour celle-ci.
 * Rien à faire dans tous les autres cas (aucun appel au serveur). Un échec ne bloque jamais l'entrée.
 */
export async function prouverBoite() {
  const r = await marqueBillet();
  if (!r) { if (isRealAccount(auth.currentUser) && navigator.onLine !== false) oublierCodeLien(); return; }
  const code = codeLienGarde();
  if (r.signInProvider === 'custom' || (r.signInProvider === 'password' && !code)) return;
  try {
    const { data } = await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'boiteProuvee')(code ? { code } : {});
    oublierCodeLien();
    if (data && data.jeton) await signInWithCustomToken(auth, data.jeton);
  } catch (err) {
    console.warn('Boîte prouvée', err);
  }
}

export const isEmailLink = (lien = location.href) => isSignInWithEmailLink(auth, lien);

/**
 * Termine la connexion par lien e-mail. Sans adresse mémorisée, il faut la redemander.
 * lien : l'adresse de la page (lien touché), ou le lien collé dans l'app installée sur iPhone.
 */
export async function completeEmailLink(emailTyped, lien = location.href) {
  // Dans l'ordre : l'adresse retapée (correction), celle que porte le lien, celle gardée sur ce téléphone.
  let email = emailTyped || adresseDuLien(lien);
  if (!email) {
    try { email = localStorage.getItem(EMAIL_KEY); } catch (e) { /* rien */ }
  }
  if (!email) return null;
  const href = lien;
  const user = auth.currentUser;
  let result;
  if (user && user.isAnonymous) {
    try {
      result = (await linkWithCredential(user, EmailAuthProvider.credentialWithLink(email, href))).user;
    } catch (err) {
      if (!ALREADY_USED.includes(err.code)) throw err;
    }
  }
  if (!result) result = (await signInWithEmailLink(auth, email, href)).user;
  garderCodeLien(href);
  // Connecté : l'attente de 60 s avant un nouveau lien (famille.js, papote.lienEnvoye) est levée, pour une reconnexion.
  try { localStorage.removeItem(EMAIL_KEY); localStorage.removeItem(`${EMAIL_KEY}.code`); localStorage.removeItem('papote.lienEnvoye'); } catch (e) { /* rien */ }
  if (href === location.href) history.replaceState(null, '', location.pathname);
  return result;
}

export function logOut() {
  return signOut(auth);
}

// ---------- Mes familles et mes invitations ----------

// Compte dont le serveur a répondu, depuis l'ouverture de la page, qu'il n'est dans aucune famille.
let sansFamille = null;
/** Les familles où je suis inscrit : [{ fid, status, member }]. */
export async function myMemberships() {
  const uid = auth.currentUser.uid;
  const snap = await getDocs(query(collectionGroup(db, 'members'), where('uid', '==', uid)));
  // Vide sans réponse du serveur (réseau faible, rien gardé sur ce téléphone) : on ne sait pas, ce n'est pas « aucune ».
  // Sauf si le serveur l'a déjà dit à l'instant : première inscription, réseau coupé pendant « Vos informations ».
  if (!snap.metadata.fromCache) sansFamille = snap.empty ? uid : null;
  else if (snap.empty && sansFamille !== uid) throw new Error('Familles pas encore lues : le serveur n\'a pas répondu');
  return snap.docs.map((d) => {
    const member = d.data();
    return { fid: d.ref.parent.parent.id, status: member.status || 'active', member };
  });
}

/** Le nom d'une de mes familles et ce qu'il faut pour dire si sa tablette est en ligne dans « Changer de famille »
 *  (heures de nuit, tablette encore chez Papote). Vide si la fiche ne se lit pas. */
export async function familyBrief(fid) {
  try {
    const snap = await getDoc(doc(db, 'families', fid));
    return snap.exists() ? { name: snap.data().name, veille: snap.data().veille, chezPapote: snap.data().chezPapote, colis: snap.data().colis } : {};
  } catch (e) {
    return {};
  }
}

/** Les fiches d'avant n'ont ni uid ni e-mail : on les ajoute pour retrouver la famille partout.
 *  Vrai si la fiche vient d'être complétée (la liste de mes familles est alors à relire). */
export async function tagLegacyMember(fid) {
  const user = auth.currentUser;
  const ref = doc(db, 'families', fid, 'members', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const data = snap.data();
    if (data.uid === user.uid && data.email === myEmail()) return false;
    await updateDoc(ref, { uid: user.uid, email: myEmail() });
    return true;
  } catch (err) {
    console.warn('Fiche membre non complétée', err);
    return false;
  }
}

/**
 * Invitation par e-mail de plus de 30 jours : elle ne fait plus entrer (même règle que firestore.rules,
 * invitationValable). Celle de la famille préparée à la commande n'expire pas. Date pas encore connue
 * (écriture en cours) : pas expirée.
 */
export const INVITATION_JOURS = 30;
export function invitationExpiree(inv, maintenant = Date.now()) {
  if (!inv || inv.preparee) return false;
  const creee = inv.createdAt?.toMillis?.();
  return typeof creee === 'number' && maintenant - creee >= INVITATION_JOURS * 24 * 3600 * 1000;
}

export async function myInvitations() {
  const email = myEmail();
  if (!email) return [];
  try {
    // Compte ouvert par le billet de la page « Merci », boîte pas encore prouvée : seule la famille de sa commande,
    // lue directement (firestore.rules). Les autres invitations reviennent dès qu'il entre par un lien d'e-mail.
    const billet = await marqueBillet();
    if (billet) {
      if (!billet.claims.billetFid) return [];
      const inv = await getDoc(doc(db, 'families', billet.claims.billetFid, 'invitations', email));
      return inv.exists() && inv.data().preparee ? [inv.data()] : [];
    }
    const snap = await getDocs(query(collectionGroup(db, 'invitations'), where('email', '==', email)));
    // Une invitation expirée ne fait plus entrer (firestore.rules) : on ne la propose pas.
    return snap.docs.map((d) => d.data()).filter((inv) => !invitationExpiree(inv));
  } catch (err) {
    console.warn('Invitations illisibles', err);
    return [];
  }
}

/** Accepter une invitation par e-mail : membre actif tout de suite. */
export async function acceptInvitation(invitation, name) {
  const user = auth.currentUser;
  const email = myEmail();
  // Fiche créée et invitation effacée d'un seul coup : la règle Firestore l'exige (une invitation ne sert qu'une fois).
  const fiche = doc(db, 'families', invitation.fid, 'members', user.uid);
  await ecrireMaintenant((tx) => {
    tx.set(fiche, {
      name, role: 'famille', code: '', joinedAt: serverTimestamp(),
      uid: user.uid, email, status: 'active',
    });
    tx.delete(doc(db, 'families', invitation.fid, 'invitations', email));
    // Une simple demande encore en attente n'est pas une entrée : l'échec est dit, au lieu d'ouvrir une famille fermée.
  }, { repere: fiche, fait: (d) => d.exists() && d.data().status !== 'pending' });
}

// ---------- Côté responsable ----------

export function inviteByEmail(fid, family, rawEmail, invitedBy) {
  const email = rawEmail.trim().toLowerCase();
  return ecrireMaintenant((tx) => tx.set(doc(db, 'families', fid, 'invitations', email), {
    email, fid, familyName: family.name, invitedBy, createdAt: serverTimestamp(),
  }));
}

export function cancelInvitation(fid, email) {
  return ecrireMaintenant((tx) => tx.delete(doc(db, 'families', fid, 'invitations', email)));
}

export function acceptMember(fid, uid) {
  return ecrireMaintenant((tx) => tx.update(doc(db, 'families', fid, 'members', uid), { status: 'active' }));
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** Nouveau code famille : l'ancien ne permet plus de rejoindre. */
export async function changeFamilyCode(fid, oldCode) {
  const code = randomCode();
  // Maintenant ou jamais (25/12) : sans réseau, le code changeait plus tard, sans un mot, et l'ancien déjà donné ne marchait plus.
  const nouveau = doc(db, 'invites', code);
  await ecrireMaintenant((tx) => {
    tx.set(nouveau, { fid, createdBy: auth.currentUser.uid });
    tx.update(doc(db, 'families', fid), { code });
    if (oldCode) tx.delete(doc(db, 'invites', oldCode));
  }, { repere: nouveau });
  return code;
}
