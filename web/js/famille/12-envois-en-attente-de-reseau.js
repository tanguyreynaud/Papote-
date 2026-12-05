// famille.js, chapitre 12 : Envois en attente de réseau
import { db, doc, getDoc, collection, addPost } from '../firebase.js';
import { notice } from '../ui.js';
import { toast } from './01-invitations-de-l-accueil-une.js';
import { noticeAvecAide } from './04-besoin-d-aide-l-assistant.js';
import { TEXTE_LIMITE_MESSAGES, refusParLimite } from './07-messages.js';
import {
  sendPhotos, sendVideo, pruneOld, lierEnvoyerGarde, lierOublierEnvoi, lierOutbox, lierQueue, lierRenderOutbox,
} from './liens.js';
import { session } from './etat.js';

lierEnvoyerGarde(envoyerGarde);
lierOublierEnvoi(oublierEnvoi);
lierOutbox(outbox);
lierQueue(queue);
lierRenderOutbox(renderOutbox);

// ---------- Envois en attente de réseau ----------
// Sans réseau (ou si l'envoi échoue), l'envoi est gardé sur le téléphone et part tout seul
// dès que la connexion revient, même si l'app a été fermée entre-temps.

// item.pid : l'identifiant de l'envoi dans la base, choisi d'avance. Le même envoi rejoué (appli fermée au milieu,
// puis rouverte) retombe sur le même identifiant : il ne peut pas arriver deux fois chez Mamie.
function sendItem(item) {
  if (item.kind === 'message') return addPost(session.fid, { type: 'message', text: item.text, ...item.author, id: item.pid });
  if (item.kind === 'video') return sendVideo(item.video, item.text, item.author, item.silencieux, item.pid);
  if (!item.photos) item.photos = [item.photo]; // envois en attente d'une ancienne version
  return sendPhotos(item);
}

// Tout envoi est noté sur le téléphone (papote-envois) AVANT de partir, et n'en est retiré qu'une fois arrivé
// (passe « interruptions » du 04/12). Avant : il n'y était mis qu'après un échec vu par la page ; l'appli fermée,
// rechargée par le téléphone ou tuée en arrière-plan pendant « Envoi… », la photo était perdue sans un mot.
// enVol : les envois que CETTE page est en train de faire (pid → fin de l'écriture sur le téléphone) ; l'envoi de
// fond (flushOutbox) et le compteur « en attente de réseau » les laissent de côté.
const enVol = new Map();
function nouvelIdEnvoi() { return doc(collection(db, 'families')).id; }
function envoyerGarde(item) {
  if (!item.pid) item.pid = nouvelIdEnvoi();
  const pid = item.pid;
  // La copie est prise tout de suite (avant que l'envoi ne retire les photos parties), l'écriture se fait pendant
  // l'envoi : aucun temps perdu.
  // 3 s au plus : une mémoire du téléphone qui ne répond pas (vu sur un iPhone 13) ne retient jamais l'envoi.
  const garde = Promise.race([
    outbox('readwrite', (store) => store.add({ ...item, fid: session.fid })).then((id) => { item.id = id; return id; }, () => null),
    new Promise((r) => setTimeout(() => r(null), 3000)),
  ]);
  enVol.set(pid, garde);
  const envoi = sendItem(item);
  // Un autre onglet (ou l'appli installée, qui partage la même mémoire) ne reprend pas cet envoi tant qu'il est en
  // route ici ; le verrou tombe tout seul si cette page disparaît.
  try { navigator.locks?.request(`papote-envoi-${pid}`, () => envoi.then(() => {}, () => {})); } catch (e) { /* vieux navigateur */ }
  return envoi.then(async (r) => { await oublierEnvoi(item); return r; });
}
// L'envoi n'est plus en route dans cette page (arrivé, mis en attente, ou refusé).
async function lacherEnvoi(item) {
  const garde = enVol.get(item.pid);
  if (garde) await garde;
  enVol.delete(item.pid);
}
// Arrivé, ou refusé pour de bon : il quitte le téléphone.
async function oublierEnvoi(item) {
  await lacherEnvoi(item);
  if (item.id == null) return;
  const id = item.id;
  item.id = null;
  await outbox('readwrite', (store) => store.delete(id)).catch(() => {});
}
// Déjà arrivé à un essai d'avant (appli fermée juste après) ? Seulement pour un envoi dont rien n'est encore parti
// à part, sous un autre identifiant (photos une à une, sans Storage).
async function dejaArrive(item) {
  if (!item.pid || item.legendeEnvoyee) return false;
  return (await getDoc(doc(db, 'families', session.fid, 'posts', item.pid))).exists();
}

function outboxDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('papote-envois', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('envois', { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function outbox(mode, fn) {
  const dbi = await outboxDb();
  return new Promise((resolve, reject) => {
    const tx = dbi.transaction('envois', mode);
    const req = fn(tx.objectStore('envois'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

// Storage bloqué par le réseau : seules les vidéos assez légères pour la base passent (50 s environ ; on dit 40 pour
// garder de la marge). La vidéo reste en attente (Tanguy, 04/12).
const TEXTE_RESEAU_BLOQUE = 'Ce réseau ne laisse passer que les vidéos de moins de 40 secondes. La vôtre partira toute seule dès qu\'un autre réseau le permettra.';
async function queue(item) {
  let id = null;
  try {
    await lacherEnvoi(item);
    // Mis en attente sans être parti (hors ligne) : il reçoit son identifiant ici, pour qu'un essai interrompu
    // (base muette, appli fermée) ne puisse pas arriver deux fois à la reprise (passe réseau du 04/12).
    if (!item.pid) item.pid = nouvelIdEnvoi();
    // Déjà noté au départ (envoyerGarde) : la même ligne est mise à jour, avec ce qui est déjà fait.
    if (item.id != null) { id = item.id; await outbox('readwrite', (store) => store.put({ ...item, fid: session.fid })); }
    else id = item.id = await outbox('readwrite', (store) => store.add({ ...item, fid: session.fid }));
    // Vidéo que le réseau ne laisse pas passer (Tanguy, 04/12) : on le dit en clair, elle reste en attente.
    if (item.reseauBloque && !item.silencieux) notice(TEXTE_RESEAU_BLOQUE);
    else toast("Pas de réseau : l'envoi partira tout seul");
  } catch (err) {
    console.error(err);
    noticeAvecAide("L'envoi a échoué. Vérifiez la connexion et réessayez.");
  }
  renderOutbox();
  return id;
}

async function renderOutbox() {
  let count = 0;
  try { count = await outbox('readonly', (store) => store.count()); } catch (e) { /* stockage indisponible */ }
  // Les envois en route dans cette page ne sont pas « en attente de réseau ».
  for (const garde of [...enVol.values()]) { if (count > 0 && await garde != null) count--; }
  // Sur l'accueil et sur les pages d'envoi : un message envoyé sans réseau ne doit pas sembler perdu.
  document.querySelectorAll('.outbox').forEach((e) => {
    e.hidden = !count;
    e.textContent = count > 1 ? `${count} envois en attente de réseau…` : '1 envoi en attente de réseau…';
  });
}

let flushing = false;
async function flushOutbox() {
  if (flushing || !session || !navigator.onLine) return;
  flushing = true;
  try {
    const items = await outbox('readonly', (store) => store.getAll());
    let partis = 0;
    const verrous = navigator.locks?.request ? navigator.locks : null;
    for (const item of items) {
      // Envoi mis en attente par une version d'avant, sans identifiant : il en reçoit un, gardé avant tout essai.
      if (!item.pid && item.fid === session.fid) { item.pid = nouvelIdEnvoi(); await outbox('readwrite', (store) => store.put(item)); }
      if (item.pid && enVol.has(item.pid)) continue; // en route dans cette page
      // En route dans un autre onglet (ou dans l'appli installée) : il s'en occupe.
      if (verrous && item.pid && !await verrous.request(`papote-envoi-${item.pid}`, { ifAvailable: true }, async (v) => !!v)) continue;
      if (item.fid !== session.fid) { await outbox('readwrite', (store) => store.delete(item.id)); continue; }
      // Parti pour de bon juste avant que l'appli ne soit fermée : rien à refaire.
      if (await dejaArrive(item)) { await outbox('readwrite', (store) => store.delete(item.id)); continue; }
      item.silencieux = true; // envoi de fond : pas d'avancement sur le bouton Envoyer
      const envoi = sendItem(item);
      if (verrous && item.pid) verrous.request(`papote-envoi-${item.pid}`, () => envoi.then(() => {}, () => {}));
      try {
        await envoi;
      } catch (err) {
        // Message écrit refusé parce que la journée est pleine (50) : retiré de l'attente (il serait refusé à chaque
        // essai), et on le dit une fois.
        if (item.kind === 'message' && await refusParLimite(err)) {
          await outbox('readwrite', (store) => store.delete(item.id)).catch(() => {});
          notice(`Votre message « ${item.text} » n'est pas parti : ${TEXTE_LIMITE_MESSAGES.charAt(0).toLowerCase()}${TEXTE_LIMITE_MESSAGES.slice(1)}`);
          continue;
        }
        // Vidéo trop lourde pour partir sans Storage : elle serait refusée à chaque essai, sans un mot. Retirée de
        // l'attente, avec la même phrase que sur la fenêtre d'envoi.
        if (/trop lourde/.test(err?.message || '')) {
          await outbox('readwrite', (store) => store.delete(item.id)).catch(() => {});
          notice('Cette vidéo est trop longue pour le moment : gardez-la sous 30 secondes.');
          continue;
        }
        // Ce qui est déjà fait (photos transférées ou parties) est gardé pour le prochain essai.
        await outbox('readwrite', (store) => store.put(item)).catch(() => {});
        throw err;
      }
      await outbox('readwrite', (store) => store.delete(item.id));
      partis++;
      pruneOld(item.kind === 'message' ? null : item.kind);
    }
    if (partis) toast(partis > 1 ? 'Envois en attente partis' : 'Envoi en attente parti');
  } catch (err) {
    console.warn('Envois en attente : nouvel essai plus tard', err);
  } finally {
    flushing = false;
    renderOutbox();
  }
}

window.addEventListener('online', flushOutbox);
// Retour sur l'appli (téléphone déverrouillé, mode avion enlevé pendant qu'elle dormait) : sans attendre la minute.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flushOutbox(); });
setInterval(flushOutbox, 60_000);


export { renderOutbox, flushOutbox };
