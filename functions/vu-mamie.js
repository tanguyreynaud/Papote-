// « Mamie Emma a vu vos 5 photos » (lot 5, Tanguy 19/12 : « ça serait top pour encourager à utiliser Papote ») :
// quand la tablette marque un envoi vu (families/{fid}/posts/{pid}.seenAt), celui qui l'a envoyé reçoit une notification.
// Jusqu'ici, il ne le voyait que dans la cloche de l'appli.
//
// - Seulement à l'auteur de l'envoi (5 photos envoyées ensemble = un seul envoi).
// - Photo, vidéo ou message écrit ; jamais une réponse de la tablette, jamais un envoi sans auteur.
// - Regroupées (Tanguy, 22-23/12, maquette notifications-photos-23-12) : la première part tout de suite ; les envois vus
//   dans les 2 heures qui suivent partent ENSEMBLE, en une seule notification, 2 heures après la première (« Mamie Emma
//   a vu vos 4 photos et votre vidéo », « Vues entre 10 h 40 et 11 h 15 »). Fenêtre : vusFenetre/{fid}_{uid}, vidée
//   toutes les 5 minutes (vusGroupes, lancée par alertes.alertesTablettes). Avant, chaque envoi vu faisait vibrer le
//   téléphone, et la nouvelle notification effaçait la précédente.
// - La nuit (22 h - 8 h à Paris), rien ne part : les envois attendent dans vusEnAttente/{fid}_{pid}, et partent à 8 h
//   (taches.js), en UNE notification par proche ; elle ouvre une nouvelle fenêtre de 2 heures.
// - Notification seulement, jamais d'e-mail ; groupe « vu » : elle ne remplace aucune alerte de la tablette. Chaque
//   notification a sa propre place (place = envoi), la seconde ne remplace plus la première. Toucher ouvre l'écran de
//   l'envoi (Photos, Vidéos ou Messages) et le fait briller.
//
// Cœur de Mamie (idée de Tanguy, 15/12) : sur la tablette, un rond à côté de « OK » (posts/{pid}.hearts passe à 1).
// L'auteur reçoit « Mamie Emma a adoré votre photo ❤️ » tout de suite, à la place de « a vu » du même envoi. D'autres
// cœurs dans les 2 heures : la même notification se met à jour, sans son (« a adoré vos 3 photos ❤️ »). Fenêtre :
// coeursFenetre/{fid}_{uid}, effacée le matin. La nuit, avec les « vus », à 8 h.
//
// Réactions (Tanguy 22/12 : « ça fait plaisir… une petite notif (pas spamé) ») : quand un proche réagit (❤️, 😂…) à une
// photo ou une vidéo, son auteur reçoit UNE notification pour cet envoi, mise à jour à chaque nouvelle réaction
// (« Paul, Anaïs et 2 autres ont réagi ❤️😂 »), SANS son ni vibration (discret). Jamais pour sa propre réaction. La nuit,
// elle attend 8 h (reactionsEnAttente/{fid}_{pid}).

const { logger } = require('firebase-functions/v2');
const { db: base } = require('./base');
const { envoyer } = require('./push');

const NUIT_DEBUT = 22;
const NUIT_FIN = 8;
const FENETRE_MS = 2 * 3600e3;
const ECRAN = { photo: 'photos', video: 'videos', message: 'messages' };
const ID = /^[A-Za-z0-9_-]{1,64}$/;

const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : t instanceof Date ? t.getTime() : Number.isFinite(t) ? t : null);

function heureParis(t) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t)));
}
const laNuit = (t) => { const h = heureParis(t); return h >= NUIT_DEBUT || h < NUIT_FIN; };

// « 10 h 05 » à Paris.
function heureEnClair(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${Number(p.hour)} h ${p.minute}`;
}

// « aujourd'hui à 10 h 05 », « hier à 18 h 30 », « le 17 décembre », à Paris.
function quandEnClair(envoi, maintenant) {
  const jour = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));
  const heure = heureEnClair(envoi);
  if (jour(envoi) === jour(maintenant)) return `aujourd'hui à ${heure}`;
  if (jour(envoi) === jour(maintenant - 24 * 3600 * 1000)) return `hier à ${heure}`;
  return `le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }).format(new Date(envoi)).replace(/^1 /, '1er ')}`;
}

const nbPhotos = (post) => (post.type === 'photo' && Array.isArray(post.photos) && post.photos.length > 1 ? post.photos.length : 1);
const notifiable = (post) => !!(post && ECRAN[post.type] && post.authorUid);

// « votre photo », « vos 5 photos », « votre vidéo », « votre message ».
function quoiDe(post) {
  const n = nbPhotos(post);
  return post.type === 'video' ? 'votre vidéo' : post.type === 'message' ? 'votre message' : n > 1 ? `vos ${n} photos` : 'votre photo';
}
function envoyeDe(post) {
  return post.type === 'message' ? 'Envoyé' : nbPhotos(post) > 1 ? 'Envoyées' : 'Envoyée';
}

// Titre et texte de la notification d'UN envoi vu, ou null si cet envoi n'en mérite pas.
function message(post, nom, maintenant) {
  if (!notifiable(post)) return null;
  const cree = ms(post.createdAt);
  return {
    titre: `${nom || 'Votre proche'} a vu ${quoiDe(post)}`,
    texte: cree ? `${envoyeDe(post)} ${quandEnClair(cree, maintenant)}` : 'Touchez pour le revoir',
    voir: ECRAN[post.type],
  };
}

const enListe = (morceaux) => (morceaux.length > 1 ? `${morceaux.slice(0, -1).join(', ')} et ${morceaux[morceaux.length - 1]}` : morceaux[0] || '');

// Plusieurs envois vus ensemble : « Mamie Emma a vu vos 4 photos et votre vidéo », « Vues entre 10 h 40 et 11 h 15 »
// (« Vues cette nuit » le matin). Un seul envoi : le même texte qu'avant (message).
// posts : [{ id, ...données }] ; null si aucun ne mérite une notification.
function messageGroupe(posts, nom, maintenant, { nuit = false } = {}) {
  const bons = (posts || []).filter(notifiable);
  if (!bons.length) return null;
  if (bons.length === 1) return message(bons[0], nom, maintenant);
  const messages = bons.filter((p) => p.type === 'message').length;
  // Un message dans le lot : accord au masculin (« Vus »), sinon « Vues ».
  const vu = messages ? 'Vus' : 'Vues';
  const heures = bons.map((p) => ms(p.seenAt)).filter(Number.isFinite).sort((a, b) => a - b);
  let texte = 'Touchez pour les revoir';
  if (nuit) texte = `${vu} cette nuit`;
  else if (heures.length) {
    const [a, b] = [heureEnClair(heures[0]), heureEnClair(heures[heures.length - 1])];
    texte = a === b ? `${vu} à ${a}` : `${vu} entre ${a} et ${b}`;
  }
  return { titre: `${nom || 'Votre proche'} a vu ${quoiDeTous(bons)}`, texte, voir: ecranDeTous(bons) };
}

// « vos 4 photos et votre vidéo ».
function quoiDeTous(bons) {
  const photos = bons.filter((p) => p.type === 'photo').reduce((n, p) => n + nbPhotos(p), 0);
  const videos = bons.filter((p) => p.type === 'video').length;
  const messages = bons.filter((p) => p.type === 'message').length;
  const morceaux = [];
  if (photos) morceaux.push(photos > 1 ? `vos ${photos} photos` : 'votre photo');
  if (videos) morceaux.push(videos > 1 ? `vos ${videos} vidéos` : 'votre vidéo');
  if (messages) morceaux.push(messages > 1 ? `vos ${messages} messages` : 'votre message');
  return enListe(morceaux);
}
function ecranDeTous(bons) {
  const types = new Set(bons.map((p) => p.type));
  return types.size === 1 ? ECRAN[bons[0].type] : types.has('photo') ? 'photos' : 'videos';
}

// L'auteur est encore dans la famille ? (un proche retiré garde ses jetons de notification : on ne le prévient pas)
async function toujoursLa(db, fid, uid) {
  const m = await db.doc(`families/${fid}/members/${uid}`).get();
  return m.exists && (m.get('status') || 'active') === 'active';
}

// Données de la notification « vu » : sa propre place (l'envoi), l'envoi à faire briller.
const donneesVu = (fid, m, pid) => ({ type: 'alerte', groupe: 'vu', fid, ...m, ...(ID.test(pid || '') ? { place: pid, post: pid } : {}) });

// La tablette vient de marquer l'envoi vu : notification tout de suite si c'est la première depuis 2 heures, sinon
// l'envoi rejoint la fenêtre (vusGroupes l'annonce avec les autres) ; la nuit, il attend 8 h.
async function envoiVu({ db = base(), fid, pid, avant, apres, maintenant = Date.now(), pousser = envoyer }) {
  // Envoi fait avant l'arrivée de la tablette (chez-papote.js) : compté vu, sans le dire.
  if (!apres || (avant && avant.seenAt) || !apres.seenAt || apres.vuAvantArrivee) return 'rien';
  const fam = await db.doc(`families/${fid}`).get();
  const m = message(apres, fam.exists ? fam.get('name') : '', maintenant);
  if (!m || !(await toujoursLa(db, fid, apres.authorUid))) return 'rien';
  if (laNuit(maintenant)) {
    await db.doc(`vusEnAttente/${fid}_${pid}`).set({ fid, pid, uid: apres.authorUid, le: maintenant });
    return 'attente';
  }
  // Transaction : deux envois vus au même instant ne partent pas tous les deux « en premier ».
  const ref = db.doc(`vusFenetre/${fid}_${apres.authorUid}`);
  const premier = await db.runTransaction(async (tx) => {
    const f = await tx.get(ref);
    const fin = f.exists ? Number(f.get('fin')) : 0;
    if (f.exists && fin > maintenant) {
      const pids = Array.isArray(f.get('pids')) ? f.get('pids') : [];
      if (!pids.includes(pid)) tx.update(ref, { pids: [...pids, pid].slice(-200) });
      return false;
    }
    tx.set(ref, { fid, uid: apres.authorUid, debut: maintenant, fin: maintenant + FENETRE_MS, pids: [] });
    return true;
  });
  if (!premier) return 'groupe';
  await pousser(db, fid, [apres.authorUid], donneesVu(fid, m, pid), 12 * 3600);
  return 'envoye';
}

// Les envois d'une liste de pids, dans l'ordre, sans ceux qui ont disparu.
async function lirePosts(db, fid, pids) {
  const ok = [...new Set(pids)].filter((p) => ID.test(p || ''));
  if (!ok.length) return [];
  const docs = await db.getAll(...ok.map((p) => db.doc(`families/${fid}/posts/${p}`)));
  return docs.filter((d) => d.exists).map((d) => ({ id: d.id, ...d.data() }));
}

// ── Le cœur de Mamie ───────────────────────────────────────────────────────────────────────────────────────────────

const aUnCoeur = (post) => !!(post && post.hearts > 0);
const nouveauCoeur = (avant, apres) => aUnCoeur(apres) && !aUnCoeur(avant) && notifiable(apres);

// « Mamie Emma a adoré votre photo ❤️ » / « Envoyée hier à 18 h 30 » ; plusieurs : « … a adoré vos 3 photos ❤️ ».
function messageCoeur(posts, nom, maintenant) {
  const bons = (posts || []).filter(notifiable);
  if (!bons.length) return null;
  const titre = `${nom || 'Votre proche'} a adoré ${quoiDeTous(bons)} ❤️`;
  if (bons.length === 1) return { ...message(bons[0], nom, maintenant), titre };
  return { titre, texte: 'Touchez pour les revoir', voir: ecranDeTous(bons) };
}

// Mamie vient de mettre un cœur. La nuit, l'envoi attend 8 h avec les « vus » (vusDuMatin y lit son cœur).
async function coeurDonne({ db = base(), fid, pid, avant, apres, maintenant = Date.now(), pousser = envoyer }) {
  if (!ID.test(pid || '') || !nouveauCoeur(avant, apres) || !(await toujoursLa(db, fid, apres.authorUid))) return 'rien';
  const uid = apres.authorUid;
  if (laNuit(maintenant)) {
    await db.doc(`vusEnAttente/${fid}_${pid}`).set({ fid, pid, uid, le: maintenant });
    return 'attente';
  }
  const ref = db.doc(`coeursFenetre/${fid}_${uid}`);
  const pids = await db.runTransaction(async (tx) => {
    const f = await tx.get(ref);
    if (f.exists && Number(f.get('fin')) > maintenant) {
      const tous = [...new Set([...(f.get('pids') || []), pid])].slice(-50);
      tx.update(ref, { pids: tous });
      return tous;
    }
    tx.set(ref, { fid, uid, fin: maintenant + FENETRE_MS, pids: [pid] });
    return [pid];
  });
  const [fam, posts] = await Promise.all([db.doc(`families/${fid}`).get(), pids.length > 1 ? lirePosts(db, fid, pids) : [apres]]);
  const m = messageCoeur(posts.filter((p) => p.authorUid === uid), fam.exists ? fam.get('name') : '', maintenant);
  if (!m) return 'rien';
  // Même place que « a vu » du premier envoi : le cœur la remplace. Les suivants la mettent à jour, sans son.
  await pousser(db, fid, [uid], { ...donneesVu(fid, m, pids[0]), ...(pids.length > 1 ? { discret: '1' } : {}) }, 12 * 3600);
  return pids.length > 1 ? 'mise à jour' : 'envoye';
}

// Toutes les 5 minutes (alertes.alertesTablettes) : les fenêtres de 2 heures terminées. Les envois vus pendant la
// fenêtre partent ensemble, en une notification. Fenêtre finie la nuit : ses envois rejoignent ceux de 8 h.
async function vusGroupes({ db = base(), maintenant = Date.now(), pousser = envoyer } = {}) {
  const finies = await db.collection('vusFenetre').where('fin', '<=', maintenant).get();
  let n = 0;
  for (const d of finies.docs) {
    try {
      // Effacée AVANT l'envoi : un raté d'effacement ne renvoie pas la même notification 5 minutes plus tard. Relue au
      // même instant (24/12) : un envoi vu depuis la lecture a pu ouvrir une nouvelle fenêtre au même endroit ; elle
      // reste, et les envois de la fenêtre finie partent quand même.
      const ref = db.doc(`vusFenetre/${d.id}`);
      const { fid, uid, pids } = await db.runTransaction(async (tx) => {
        const f = await tx.get(ref);
        if (!f.exists) return {}; // déjà traitée
        if (Number(f.get('fin')) > maintenant) return d.data();
        const finie = f.data();
        tx.delete(ref);
        return finie;
      });
      if (!fid || !uid || !Array.isArray(pids) || !pids.length) continue;
      // Un envoi qui a reçu un cœur entre-temps est déjà annoncé (« a adoré ») : pas une deuxième fois.
      const posts = (await lirePosts(db, fid, pids)).filter((p) => !aUnCoeur(p));
      if (laNuit(maintenant)) {
        await Promise.all(posts.map((p) => p.id).map((pid) => db.doc(`vusEnAttente/${fid}_${pid}`).set({ fid, pid, uid, le: maintenant })));
        continue;
      }
      const fam = await db.doc(`families/${fid}`).get();
      const siens = posts.filter((p) => p.authorUid === uid);
      const m = messageGroupe(siens, fam.exists ? fam.get('name') : '', maintenant);
      if (m && (await toujoursLa(db, fid, uid))) {
        await pousser(db, fid, [uid], donneesVu(fid, m, siens[0].id), 12 * 3600);
        n += 1;
      }
    } catch (e) {
      logger.error(`Vus regroupés ${d.id} : notification pas partie`, e.message);
    }
  }
  if (n) logger.info(`Envois vus regroupés : ${n} notification(s)`);
  return n;
}

// 8 h (taches.js) : les envois vus pendant la nuit, en UNE notification par proche (texte « Vues cette nuit », ou le
// texte d'un seul envoi : « Envoyée hier à 18 h 30 ») ; elle ouvre une fenêtre de 2 heures. Puis les réactions de la nuit.
async function vusDuMatin({ db = base(), maintenant = Date.now(), pousser = envoyer } = {}) {
  // Fenêtres des cœurs d'hier : finies, effacées.
  const coeurs = await db.collection('coeursFenetre').where('fin', '<=', maintenant).get();
  for (const d of coeurs.docs) await d.ref.delete().catch((e) => logger.error(`Cœurs ${d.id} : pas effacé`, e.message));
  const attente = await db.collection('vusEnAttente').get();
  const parProche = new Map();
  for (const d of attente.docs) {
    const { fid, pid, uid } = d.data() || {};
    // Effacé AVANT l'envoi : un raté d'effacement ne renvoie pas la même notification le lendemain.
    try { await d.ref.delete(); } catch (e) { logger.error(`Vu ${d.id} : pas effacé`, e.message); continue; }
    if (!fid || !pid || !uid) continue;
    const cle = `${fid}_${uid}`;
    if (!parProche.has(cle)) parProche.set(cle, { fid, uid, pids: [] });
    parProche.get(cle).pids.push(pid);
  }
  let n = 0;
  for (const [cle, { fid, uid, pids }] of parProche) {
    try {
      const [fam, posts] = await Promise.all([db.doc(`families/${fid}`).get(), lirePosts(db, fid, pids)]);
      const siens = posts.filter((p) => p.authorUid === uid);
      if (!siens.length || !(await toujoursLa(db, fid, uid))) continue;
      const nom = fam.exists ? fam.get('name') : '';
      const [aimes, vus] = [siens.filter(aUnCoeur), siens.filter((p) => !aUnCoeur(p))];
      const lots = [[messageCoeur(aimes, nom, maintenant), aimes], [messageGroupe(vus, nom, maintenant, { nuit: true }), vus]].filter(([m]) => m);
      if (lots.length) await db.doc(`vusFenetre/${cle}`).set({ fid, uid, debut: maintenant, fin: maintenant + FENETRE_MS, pids: [] });
      for (const [m, lot] of lots) {
        await pousser(db, fid, [uid], donneesVu(fid, m, lot[0].id), 12 * 3600);
        n += 1;
      }
    } catch (e) {
      logger.error(`Vus ${cle} : notification du matin pas partie`, e.message);
    }
  }
  if (n) logger.info(`Envois vus la nuit, annoncés le matin : ${n}`);
  n += await reactionsDuMatin({ db, maintenant, pousser }).catch((e) => { logger.error('Réactions du matin', e.message); return 0; });
  return n;
}

// ── Réactions ──────────────────────────────────────────────────────────────────────────────────────────────────────

// Réactions des AUTRES proches, de la plus ancienne à la plus récente : [{ uid, e, nom }].
function reactionsDesAutres(post) {
  const r = post && post.reactions && typeof post.reactions === 'object' ? post.reactions : {};
  return Object.entries(r)
    .filter(([uid, v]) => uid !== post.authorUid && v && typeof v.e === 'string' && v.e)
    .map(([uid, v]) => ({ uid, e: v.e, nom: (typeof v.nom === 'string' && v.nom.trim()) || 'Un proche', le: ms(v.le) || 0 }))
    .sort((a, b) => a.le - b.le || a.uid.localeCompare(b.uid));
}

// « Paul a réagi ❤️ à votre photo » / « Envoyée aujourd'hui à 9 h 10 » ; à plusieurs : « Paul, Anaïs et 2 autres ont
// réagi ❤️😂 » / « À votre photo envoyée aujourd'hui à 9 h 10 ». null : rien à dire.
function messageReactions(post, maintenant) {
  if (!post || (post.type !== 'photo' && post.type !== 'video') || !post.authorUid) return null;
  const liste = reactionsDesAutres(post);
  if (!liste.length) return null;
  const emojis = [...new Set(liste.map((r) => r.e))].slice(0, 3).join('');
  const quoi = quoiDe(post);
  const cree = ms(post.createdAt);
  const envoye = envoyeDe(post);
  const voir = ECRAN[post.type];
  if (liste.length === 1) {
    return { titre: `${liste[0].nom} a réagi ${liste[0].e} à ${quoi}`, texte: cree ? `${envoye} ${quandEnClair(cree, maintenant)}` : 'Touchez pour la revoir', voir };
  }
  const noms = liste.length > 3 ? [liste[0].nom, liste[1].nom, `${liste.length - 2} autres`] : liste.map((r) => r.nom);
  const a = quoi.charAt(0).toUpperCase() + quoi.slice(1);
  return { titre: `${enListe(noms)} ont réagi ${emojis}`, texte: cree ? `À ${quoi} ${envoye.toLowerCase()} ${quandEnClair(cree, maintenant)}` : a, voir };
}

// Une réaction nouvelle (ou changée) d'un autre proche entre avant et après ?
function nouvelleReaction(avant, apres) {
  const r0 = (avant && avant.reactions) || {};
  return reactionsDesAutres(apres).some((r) => !r0[r.uid] || r0[r.uid].e !== r.e);
}

const donneesReaction = (fid, m, pid) => ({ type: 'alerte', groupe: 'reaction', fid, ...m, place: pid, post: pid, discret: '1' });

// Un proche vient de réagir : notification discrète à l'auteur (mise à jour, même place) ; la nuit, attend 8 h.
async function reactionAjoutee({ db = base(), fid, pid, avant, apres, maintenant = Date.now(), pousser = envoyer }) {
  if (!apres || !ID.test(pid || '') || !nouvelleReaction(avant, apres)) return 'rien';
  const m = messageReactions(apres, maintenant);
  if (!m || !(await toujoursLa(db, fid, apres.authorUid))) return 'rien';
  if (laNuit(maintenant)) {
    await db.doc(`reactionsEnAttente/${fid}_${pid}`).set({ fid, pid, uid: apres.authorUid, le: maintenant });
    return 'attente';
  }
  await pousser(db, fid, [apres.authorUid], donneesReaction(fid, m, pid), 12 * 3600);
  return 'envoye';
}

// 8 h : une notification discrète par envoi qui a reçu des réactions pendant la nuit (texte refait le matin).
async function reactionsDuMatin({ db = base(), maintenant = Date.now(), pousser = envoyer } = {}) {
  const attente = await db.collection('reactionsEnAttente').get();
  let n = 0;
  for (const d of attente.docs) {
    const { fid, pid, uid } = d.data() || {};
    try {
      await d.ref.delete();
      if (!fid || !ID.test(pid || '') || !uid) continue;
      const post = await db.doc(`families/${fid}/posts/${pid}`).get();
      const m = post.exists && post.get('authorUid') === uid ? messageReactions(post.data(), maintenant) : null;
      if (m && (await toujoursLa(db, fid, uid))) { await pousser(db, fid, [uid], donneesReaction(fid, m, pid), 12 * 3600); n += 1; }
    } catch (e) {
      logger.error(`Réactions ${d.id} : notification du matin pas partie`, e.message);
    }
  }
  return n;
}

module.exports = {
  envoiVu, coeurDonne, nouveauCoeur, messageCoeur, vusGroupes, vusDuMatin, reactionAjoutee, reactionsDuMatin,
  message, messageGroupe, messageReactions, nouvelleReaction, laNuit, quandEnClair, FENETRE_MS,
};
