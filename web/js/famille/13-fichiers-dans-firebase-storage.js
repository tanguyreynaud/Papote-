// famille.js, chapitre 13 : Fichiers dans Firebase Storage
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  getStorage, ref, uploadBytes, uploadBytesResumable, getDownloadURL, deleteObject,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-storage.js';
import {
  db, doc, getDoc, collection, writeBatch, serverTimestamp, bumpRev, addPost, deletePost, MAX_VIDEO_CHUNKS,
  VIDEO_CHUNK, bucketUrl,
} from '../firebase.js';
import { $, MAX_IMAGE_CHARS } from './00-debut.js';
import { feuilleNo, loadImage, fullSize, setBusy } from './10-ajouter-une-photo-ou-une.js';
import { lierMAX_VIDEO_SECONDS, lierSendPhotos, lierSendVideo, lierRemovePost } from './liens.js';
import { session, fixerDernierProgres, envoiDeFeuille, storage, fixerStorage } from './etat.js';

lierSendPhotos(sendPhotos);
lierSendVideo(sendVideo);
lierRemovePost(removePost);

// ---------- Fichiers dans Firebase Storage ----------
// Photos et vidéos vont dans Storage (moins cher, vidéos jusqu'à 2 minutes) ; l'envoi garde un petit
// aperçu (thumb) et l'adresse du fichier. Si Storage n'est pas disponible, on repasse par la base.

const MAX_VIDEO_SECONDS = 60; lierMAX_VIDEO_SECONDS(MAX_VIDEO_SECONDS);
function ouvrirStorage(bucket) {
  fixerStorage(getStorage(getApp(), bucket));
  // Sans réponse de Storage, on bascule vite sur la base plutôt que de réessayer 10 minutes.
  storage.maxUploadRetryTime = 10_000;
  storage.maxOperationRetryTime = 10_000;
}
try {
  ouvrirStorage(bucketUrl());
} catch (e) { /* Storage indisponible */ }

// Storage n'a pas répondu (coupure, 4G trop faible, téléphone verrouillé en plein transfert) : ce n'est pas un refus.
// Une coupure passagère ne condamne plus Storage pour toute la session (passe réseau du 04/12 : après UN transfert
// raté, toutes les photos suivantes passaient par la base, en plus petit, et une vidéo de plus de 50 s était refusée
// avec « trop longue »). À la deuxième coupure de suite (réseau qui bloque Storage : hôtel, hôpital), ou sur un vrai
// refus du serveur, on s'en passe comme avant. Renvoie true si c'était une coupure.
let coupuresStorage = 0;
// storageCoupe : Storage mis de côté parce que le réseau ne le laisse pas passer (pas parce qu'il a refusé). Une
// vidéo trop lourde pour la base continue de l'essayer : elle attend le bon réseau au lieu d'être refusée.
let storageCoupe = null;
function storageSansReponse(err) {
  const coupure = err?.code === 'storage/retry-limit-exceeded' || err?.code === 'storage/canceled';
  if (coupure && ++coupuresStorage >= 2 && storage) { storageCoupe = storage; fixerStorage(null); }
  if (!coupure) { fixerStorage(null); storageCoupe = null; }
  return coupure;
}

// avancement(0..1) : appelé pendant le transfert pour l'afficher (« Photo 1 sur 2 · 40 % »).
// « auteur » : l'auteur peut effacer son fichier, comme un responsable (storage-eu.rules, règles 2, R4).
async function upload(blob, ext, avancement, st = storage) {
  const path = `families/${session.fid}/media/${doc(collection(db, 'families')).id}.${ext}`;
  const fileRef = ref(st, path);
  const meta = { contentType: blob.type, customMetadata: { auteur: session.uid } };
  if (avancement) {
    const tache = uploadBytesResumable(fileRef, blob, meta);
    const stop = tache.on('state_changed', (etat) => avancement(etat.totalBytes ? etat.bytesTransferred / etat.totalBytes : 0));
    try { await tache; } finally { stop(); }
  } else {
    await uploadBytes(fileRef, blob, meta);
  }
  coupuresStorage = 0;
  if (!storage && st === storageCoupe) { fixerStorage(st); storageCoupe = null; } // le réseau le laisse de nouveau passer
  return { path, url: await getDownloadURL(fileRef) };
}

// Avancement de l'envoi (bouton + barre) : « Photo 1 sur 2 · 40 % », « Vidéo · 70 % ».
function avancementEnvoi(quoi, part) {
  if (part > 0) fixerDernierProgres(Date.now()); // le transfert avance : le serveur n'est pas « muet » (voir serveurMuet)
  if (envoiDeFeuille !== feuilleNo || $('sheet-post').hidden) return; // feuille fermée : l'envoi continue sans elle
  const pct = Math.round(Math.min(1, Math.max(0, part)) * 100);
  setBusy(`${quoi} · ${pct} %`);
  $('send-progress').hidden = false;
  $('send-progress').firstElementChild.style.width = `${pct}%`;
}

async function addStoragePost(data, pid) {
  const batch = writeBatch(db);
  const posts = collection(db, 'families', session.fid, 'posts');
  batch.set(pid ? doc(posts, pid) : doc(posts), {
    ...data, image: null, createdAt: serverTimestamp(), seenAt: null, hearts: 0,
  });
  bumpRev(batch, session.fid);
  await batch.commit();
}

// Jusqu'à 5 photos dans un seul envoi : la première reste dans imageUrl/thumb (les anciennes
// tablettes l'affichent seule), la liste complète est dans photos[] { imageUrl, storagePath, thumb }.
// L'envoi (item) garde ce qui est déjà fait : si le réseau coupe à la 3e photo, la reprise repart de
// la 3e, sans renvoyer ni laisser traîner les deux premières ; en repli par la base, les photos déjà
// parties sont retirées de l'envoi, pour ne jamais en envoyer une deux fois.
async function sendPhotos(item) {
  const { photos, text, author } = item;
  if (photos.length === 1 || !storage) {
    while (photos.length) {
      // La première porte la légende et l'identifiant de l'envoi ; les suivantes (repli sans Storage) ont le leur.
      const premiere = !item.legendeEnvoyee;
      await sendPhoto(photos[0], premiere ? text : '', author, item.silencieux, premiere ? item.pid : null);
      photos.shift();
      item.legendeEnvoyee = true;
    }
    return;
  }
  const uploaded = item.uploaded || (item.uploaded = []);
  const total = photos.length;
  try {
    for (const photo of photos.slice(uploaded.length)) {
      const n = uploaded.length + 1;
      const file = await upload(await (await fetch(photo.full)).blob(), 'jpg',
        item.silencieux ? null : (part) => avancementEnvoi(`Photo ${n} sur ${total}`, part));
      uploaded.push({ imageUrl: file.url, storagePath: file.path, thumb: photo.small || photo.thumb });
    }
  } catch (err) {
    if (!navigator.onLine) throw err; // les fichiers déjà transférés serviront à la reprise
    console.warn('Storage indisponible, une photo par envoi', err);
    const st = storage;
    for (const f of uploaded) deleteObject(ref(st, f.storagePath)).catch(() => {});
    item.uploaded = [];
    storageSansReponse(err);
    const ensuite = storage; // simple coupure : les envois suivants réessaieront Storage
    fixerStorage(null); // cet envoi-ci finit par la base, une photo à la fois
    try { return await sendPhotos(item); } finally { fixerStorage(ensuite); }
  }
  await addStoragePost({
    type: 'photo', text, thumb: photos[0].thumb, imageUrl: uploaded[0].imageUrl,
    storagePath: uploaded[0].storagePath, photos: uploaded, ...author,
  }, item.pid);
}

async function sendPhoto(photo, text, author, silencieux, pid) {
  if (storage) {
    try {
      const file = await upload(await (await fetch(photo.full)).blob(), 'jpg', silencieux ? null : (part) => avancementEnvoi('Photo', part));
      await addStoragePost({ type: 'photo', text, thumb: photo.thumb, imageUrl: file.url, storagePath: file.path, ...author }, pid);
      return;
    } catch (err) {
      console.warn('Storage indisponible, envoi par la base', err);
      if (!navigator.onLine) throw err;
      storageSansReponse(err); // refus, ou 2e coupure de suite : sans Storage pour les envois suivants de cette session
    }
  }
  // Repli sur la base : la photo doit tenir sous 1 Mo.
  const full = photo.full.length <= MAX_IMAGE_CHARS ? photo.full
    : fullSize(await loadImage(await (await fetch(photo.full)).blob()), true);
  await addPost(session.fid, { type: 'photo', text, image: full, thumb: photo.thumb, ...author, id: pid });
}

function toBase64(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.readAsDataURL(blob);
  });
}

async function sendVideo(video, text, author, silencieux, pid) {
  const ext = video.mime.includes('mp4') ? 'mp4' : 'webm';
  // Trop lourde pour passer par la base (plus de 50 s environ) : elle ne peut partir que par Storage.
  const lourde = video.blob.size * 4 / 3 > MAX_VIDEO_CHUNKS * VIDEO_CHUNK;
  const st = storage || (lourde ? storageCoupe : null);
  if (st) {
    try {
      const file = await upload(new Blob([video.blob], { type: video.mime }), ext, silencieux ? null : (part) => avancementEnvoi('Vidéo', part), st);
      await addStoragePost({
        type: 'video', text, thumb: video.thumb, videoUrl: file.url, storagePath: file.path,
        mime: video.mime, duration: video.duration, ...author,
      }, pid);
      return;
    } catch (err) {
      console.warn('Storage indisponible, envoi par la base', err);
      if (!navigator.onLine) throw err;
      // Le réseau n'a pas laissé passer la vidéo et elle est trop lourde pour la base : elle attend et repartira
      // par Storage (avant : « trop longue… gardez-la sous 30 secondes », alors que seul le réseau était en cause).
      // reseauBloque : on le dit en clair (voir queue).
      if (storageSansReponse(err) && lourde) { err.reseauBloque = true; throw err; }
    }
  }
  const base64 = await toBase64(video.blob);
  if (base64.length > MAX_VIDEO_CHUNKS * VIDEO_CHUNK) throw new Error('Vidéo trop lourde pour la base');
  await addPost(session.fid, {
    type: 'video', text, video: base64, mime: video.mime, thumb: video.thumb, duration: video.duration, ...author, id: pid,
  });
}

async function removePost(post) {
  const paths = new Set([post.storagePath, ...(post.photos || []).map((p) => p.storagePath)].filter(Boolean));
  if (storage) {
    for (const path of paths) {
      try { await deleteObject(ref(storage, path)); } catch (err) { console.warn('Fichier déjà absent', err); }
    }
  }
  try {
    await deletePost(session.fid, post);
  } catch (err) {
    // Déjà supprimé par un autre proche au même instant : les règles refusent d'effacer ce qui n'existe plus,
    // mais le résultat voulu est là (inspection 5, 3/11).
    if (err?.code === 'permission-denied' && !(await getDoc(doc(db, 'families', session.fid, 'posts', post.id))).exists()) return;
    throw err;
  }
}


export { ouvrirStorage, removePost };
