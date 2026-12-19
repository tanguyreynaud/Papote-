// « Mamie Emma a vu vos 5 photos » (lot 5, Tanguy 19/12 : « ça serait top pour encourager à utiliser Papote ») :
// quand la tablette marque un envoi vu (families/{fid}/posts/{pid}.seenAt), celui qui l'a envoyé reçoit UNE notification.
// Jusqu'ici, il ne le voyait que dans la cloche de l'appli.
//
// - Seulement à l'auteur de l'envoi, une fois par envoi (5 photos envoyées ensemble = une seule notification).
// - Photo, vidéo ou message écrit ; jamais une réponse de la tablette, jamais un envoi sans auteur.
// - La nuit (22 h - 8 h à Paris), rien ne part : l'envoi attend dans vusEnAttente/{fid}_{pid}, et part à 8 h (taches.js).
// - Notification seulement, jamais d'e-mail ; sa propre place sur le téléphone (groupe « vu ») : elle ne remplace
//   aucune alerte de la tablette. Toucher ouvre l'écran de l'envoi (Photos, Vidéos ou Messages).

const { logger } = require('firebase-functions/v2');
const { db: base } = require('./base');
const { envoyer } = require('./push');

const NUIT_DEBUT = 22;
const NUIT_FIN = 8;
const ECRAN = { photo: 'photos', video: 'videos', message: 'messages' };
const deOuD = (nom) => (/^[aeiouyhàâäéèêëîïôöûüœ]/i.test(nom) ? 'd\'' : 'de ');

const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : t instanceof Date ? t.getTime() : Number.isFinite(t) ? t : null);

function heureParis(t) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t)));
}
const laNuit = (t) => { const h = heureParis(t); return h >= NUIT_DEBUT || h < NUIT_FIN; };

// « à 10 h 05 », « hier à 18 h 30 », « le 17 décembre », à Paris.
function quandEnClair(envoi, maintenant) {
  const jour = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(envoi)).map((x) => [x.type, x.value]));
  const heure = `${Number(p.hour)} h ${p.minute}`;
  if (jour(envoi) === jour(maintenant)) return `aujourd'hui à ${heure}`;
  if (jour(envoi) === jour(maintenant - 24 * 3600 * 1000)) return `hier à ${heure}`;
  return `le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }).format(new Date(envoi)).replace(/^1 /, '1er ')}`;
}

// Titre et texte de la notification, ou null si cet envoi n'en mérite pas.
function message(post, nom, maintenant) {
  if (!post || !ECRAN[post.type] || !post.authorUid) return null;
  const n = post.type === 'photo' && Array.isArray(post.photos) && post.photos.length > 1 ? post.photos.length : 1;
  const quoi = post.type === 'video' ? 'votre vidéo' : post.type === 'message' ? 'votre message' : n > 1 ? `vos ${n} photos` : 'votre photo';
  const envoye = post.type === 'message' ? 'Envoyé' : n > 1 ? 'Envoyées' : 'Envoyée';
  const cree = ms(post.createdAt);
  return {
    titre: `${nom || 'Votre proche'} a vu ${quoi}`,
    texte: cree ? `${envoye} ${quandEnClair(cree, maintenant)}` : 'Touchez pour le revoir',
    voir: ECRAN[post.type],
  };
}

// L'auteur est encore dans la famille ? (un proche retiré garde ses jetons de notification : on ne le prévient pas)
async function toujoursLa(db, fid, uid) {
  const m = await db.doc(`families/${fid}/members/${uid}`).get();
  return m.exists && (m.get('status') || 'active') === 'active';
}

// La tablette vient de marquer l'envoi vu : notification tout de suite, ou à 8 h si c'est la nuit.
async function envoiVu({ db = base(), fid, pid, avant, apres, maintenant = Date.now(), pousser = envoyer }) {
  if (!apres || (avant && avant.seenAt) || !apres.seenAt) return 'rien';
  const fam = await db.doc(`families/${fid}`).get();
  const m = message(apres, fam.exists ? fam.get('name') : '', maintenant);
  if (!m || !(await toujoursLa(db, fid, apres.authorUid))) return 'rien';
  if (laNuit(maintenant)) {
    await db.doc(`vusEnAttente/${fid}_${pid}`).set({ fid, pid, uid: apres.authorUid, le: maintenant });
    return 'attente';
  }
  await pousser(db, fid, [apres.authorUid], { type: 'alerte', groupe: 'vu', fid, ...m }, 12 * 3600);
  return 'envoye';
}

// 8 h (taches.js) : les envois vus pendant la nuit. Le texte est refait le matin (« hier à 18 h 30 »).
async function vusDuMatin({ db = base(), maintenant = Date.now(), pousser = envoyer } = {}) {
  const attente = await db.collection('vusEnAttente').get();
  let n = 0;
  for (const d of attente.docs) {
    const { fid, pid, uid } = d.data() || {};
    try {
      if (fid && pid && uid) {
        const [fam, post] = await Promise.all([db.doc(`families/${fid}`).get(), db.doc(`families/${fid}/posts/${pid}`).get()]);
        const m = post.exists ? message(post.data(), fam.exists ? fam.get('name') : '', maintenant) : null;
        // Effacé AVANT l'envoi : un raté d'effacement ne renvoie pas la même notification le lendemain.
        await d.ref.delete();
        if (m && (await toujoursLa(db, fid, uid))) { await pousser(db, fid, [uid], { type: 'alerte', groupe: 'vu', fid, ...m }, 12 * 3600); n += 1; }
      } else await d.ref.delete();
    } catch (e) {
      logger.error(`Vu ${d.id} : notification du matin pas partie`, e.message);
    }
  }
  if (n) logger.info(`Envois vus la nuit, annoncés le matin : ${n}`);
  return n;
}

module.exports = { envoiVu, vusDuMatin, message, laNuit, quandEnClair };
