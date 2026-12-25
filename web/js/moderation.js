// « Signaler » et « Masquer ses envois » (25/12), dans les applis Android et iPhone seulement. Google Play et Apple
// l'exigent de toute appli où des personnes publient ce que d'autres voient, même en famille : signaler un envoi ou une
// personne à l'éditeur, et ne plus voir quelqu'un. Dans un navigateur, rien ne change.
//
//   signaler : même chemin que les demandes du chat d'aide (declarationChat, functions/declaration.js) : l'équipe la
//              reçoit par e-mail et dans l'admin (Clients > Déclarations). La personne signalée n'est pas prévenue.
//   masquer  : ses photos, vidéos et messages disparaissent de CE téléphone (et de la cloche), pour ce compte et cette
//              famille. La tablette et les autres proches ne changent pas ; un responsable peut supprimer ou retirer.
import { dansAppliAndroid } from './appli-android.js';
import { inIosApp } from './push.js';
import { dialog, chooseAction } from './ui.js';

const API = 'https://europe-west1-papote-famille.cloudfunctions.net/declarationChat';
const DELAI_MS = 25_000;

/** Les deux gestes existent-ils ici ? */
export const moderationIci = () => dansAppliAndroid() || inIosApp();

// ---------- Masquer ----------

let cle = null;
let masques = new Set();
const ecoutes = new Set();

/** Famille et compte ouverts (startSession) : la liste des personnes masquées sur ce téléphone. */
export function chargerMasques(fid, uid) {
  cle = `papote-masques:${fid}:${uid}`;
  masques = new Set();
  if (!moderationIci()) return;
  try {
    const lu = JSON.parse(localStorage.getItem(cle) || '[]');
    if (Array.isArray(lu)) masques = new Set(lu.filter((x) => typeof x === 'string'));
  } catch (e) { /* mémoire indisponible : personne n'est masqué */ }
}

export const estMasque = (uid) => masques.has(uid);

/** Les envois à montrer : sans ceux des personnes masquées. */
export const sansMasques = (posts) => (masques.size ? posts.filter((p) => !masques.has(p.authorUid)) : posts);

export function masquer(uid, oui) {
  if (oui) masques.add(uid); else masques.delete(uid);
  try { localStorage.setItem(cle, JSON.stringify([...masques])); } catch (e) { /* vaut jusqu'à la fermeture */ }
  ecoutes.forEach((f) => f());
}

/** f est rappelée quand la liste change. Renvoie de quoi arrêter. */
export function surMasques(f) {
  ecoutes.add(f);
  return () => ecoutes.delete(f);
}

// ---------- Signaler ----------

const RAISONS = [
  { label: 'Contenu choquant', value: 'Contenu choquant' },
  { label: 'Insultes ou harcèlement', value: 'Insultes ou harcèlement' },
  { label: 'Arnaque ou publicité', value: 'Arnaque ou publicité' },
  { label: 'Autre raison', value: 'Autre raison' },
];
const QUOI = { photo: 'cette photo', video: 'cette vidéo', message: 'ce message', reply: 'ce message' };

async function envoyer(corps) {
  const jeton = await window.papoteJeton?.();
  if (!jeton) throw new Error('pas connecté');
  const coupe = new AbortController();
  const delai = setTimeout(() => coupe.abort(), DELAI_MS);
  try {
    const rep = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` },
      body: JSON.stringify(corps),
      signal: coupe.signal,
    });
    const lu = await rep.json().catch(() => ({}));
    // 429 : trop de demandes aujourd'hui ; le serveur donne la phrase à montrer.
    if (rep.status === 429 && lu.erreur) return { phrase: lu.erreur };
    if (!rep.ok) throw new Error(lu.erreur || `HTTP ${rep.status}`);
    return { ok: true };
  } finally { clearTimeout(delai); }
}

/**
 * Signale un envoi (post) ou une personne (post absent). qui : { uid, nom } ; peutMasquer : faux pour la tablette.
 * Tout se passe dans une seule fenêtre : « Envoi… », puis « C'est signalé », ou « Réessayer ».
 */
export async function signaler({ fid, post = null, qui, peutMasquer = true }) {
  const quoi = post ? QUOI[post.type] || 'cet envoi' : qui.nom;
  const raison = await chooseAction(`Signaler ${quoi}`, RAISONS);
  if (!raison) return;
  const corps = {
    famille: fid,
    // Une clé par signalement : « Réessayer » après une réponse perdue n'en crée pas un deuxième.
    cle: `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12).padEnd(10, '0')}`,
    motif: 'signalement',
    reponses: [
      { question: 'Raison', reponse: raison },
      { question: 'Personne signalée', reponse: `${qui.nom} (${qui.uid})` },
      ...(post ? [{ question: 'Envoi signalé', reponse: `${post.type} ${post.id}` }] : []),
      ...(post?.text ? [{ question: 'Texte de l\'envoi', reponse: post.text }] : []),
    ],
    photos: [],
    conversation: [],
  };
  let f = null;
  const tenter = async () => {
    f.titre('Envoi du signalement…');
    f.texte('');
    f.boutons([]);
    f.classe('signaler-attente', true);
    let r;
    try { r = await envoyer(corps); } catch (e) { r = null; }
    if (!f.ouverte()) return;
    f.classe('signaler-attente', false);
    if (r?.phrase) {
      f.titre('Pas envoyé');
      f.texte(r.phrase);
      f.boutons([{ label: 'OK', value: false, cls: 'primary' }]);
    } else if (!r) {
      f.titre('Le signalement n\'est pas parti');
      f.texte('Vérifiez la connexion.');
      f.boutons([{ label: 'Réessayer', cls: 'primary', action: tenter }]);
    } else {
      const proposer = peutMasquer && !estMasque(qui.uid);
      f.titre('C\'est signalé');
      f.texte('L\'équipe Papote regarde sous 24 heures. La personne n\'est pas prévenue.');
      f.boutons([
        ...(proposer ? [{ label: 'Masquer ses envois', value: 'masquer', cls: 'secondary' }] : []),
        { label: 'OK', value: false, cls: 'primary' },
      ]);
    }
  };
  const fin = dialog('', [], { title: 'Envoi du signalement…', api: (a) => { f = a; } });
  tenter();
  if (await fin === 'masquer') masquer(qui.uid, true);
}
