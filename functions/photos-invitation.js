// « Marie vous invite » : trois vraies photos de la famille dans l'enveloppe de l'invitation (Tanguy, 29/12).
// Les envois ne sont lisibles que par les membres : cette fonction donne seulement de petits aperçus, et seulement à la
// personne CONNECTÉE avec l'adresse invitée, boîte prouvée, tant que son invitation est valable. Jamais sur simple lien
// ni sur QR code : l'appli montre alors ses photos d'exemple.

// Même durée que firestore.rules (invitationValable) et l'appli (compte.js, INVITATION_JOURS).
const VALABLE_MS = 30 * 24 * 3600 * 1000;
const NOMBRE = 3;
const TROP_LOURD = 150_000; // caractères : un aperçu en fait 20 000 à 60 000

const apercu = (p) => {
  const t = p.thumb || (Array.isArray(p.photos) && p.photos[0] && p.photos[0].thumb) || '';
  return typeof t === 'string' && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(t) && t.length <= TROP_LOURD ? t : null;
};

/** { photos: [aperçus] } ; vide sans invitation valable. token : le jeton de connexion (request.auth.token). */
async function photosInvitation({ db, maintenant = () => Date.now() }, token, { fid } = {}) {
  const rien = { photos: [] };
  if (!token || !token.email || !token.email_verified || token.billet) return rien; // billet : boîte pas encore prouvée
  if (typeof fid !== 'string' || !/^[A-Za-z0-9_-]{1,60}$/.test(fid)) return rien;
  const inv = await db.doc(`families/${fid}/invitations/${token.email.toLowerCase()}`).get();
  if (!inv.exists) return rien;
  const creee = inv.get('createdAt');
  if (inv.get('preparee') || !creee || maintenant() - creee.toMillis() >= VALABLE_MS) return rien;
  // Quelques-unes de plus : un envoi ancien sans aperçu ne laisse pas l'enveloppe vide.
  const envois = await db.collection(`families/${fid}/posts`).where('type', '==', 'photo').orderBy('createdAt', 'desc').limit(NOMBRE * 2).get();
  return { photos: envois.docs.map((d) => apercu(d.data())).filter(Boolean).slice(0, NOMBRE) };
}

module.exports = { photosInvitation, VALABLE_MS, NOMBRE };
