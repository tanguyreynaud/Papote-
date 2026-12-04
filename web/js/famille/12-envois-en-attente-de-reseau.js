// famille.js, chapitre 12 : Envois en attente de réseau
import { addPost } from '../firebase.js';
import { notice } from '../ui.js';
import { toast } from './01-invitations-de-l-accueil-une.js';
import { noticeAvecAide } from './04-besoin-d-aide-l-assistant.js';
import { TEXTE_LIMITE_MESSAGES, refusParLimite } from './07-messages.js';
import { sendPhotos, sendVideo, pruneOld, lierSendItem, lierOutbox, lierQueue, lierRenderOutbox } from './liens.js';
import { session } from './etat.js';

lierSendItem(sendItem);
lierOutbox(outbox);
lierQueue(queue);
lierRenderOutbox(renderOutbox);

// ---------- Envois en attente de réseau ----------
// Sans réseau (ou si l'envoi échoue), l'envoi est gardé sur le téléphone et part tout seul
// dès que la connexion revient, même si l'app a été fermée entre-temps.

function sendItem(item) {
  if (item.kind === 'message') return addPost(session.fid, { type: 'message', text: item.text, ...item.author });
  if (item.kind === 'video') return sendVideo(item.video, item.text, item.author, item.silencieux);
  if (!item.photos) item.photos = [item.photo]; // envois en attente d'une ancienne version
  return sendPhotos(item);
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

async function queue(item) {
  let id = null;
  try {
    id = await outbox('readwrite', (store) => store.add({ ...item, fid: session.fid }));
    toast("Pas de réseau : l'envoi partira tout seul");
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
    for (const item of items) {
      if (item.fid !== session.fid) { await outbox('readwrite', (store) => store.delete(item.id)); continue; }
      item.silencieux = true; // envoi de fond : pas d'avancement sur le bouton Envoyer
      try {
        await sendItem(item);
      } catch (err) {
        // Message écrit refusé parce que la journée est pleine (50) : retiré de l'attente (il serait refusé à chaque
        // essai), et on le dit une fois.
        if (item.kind === 'message' && await refusParLimite(err)) {
          await outbox('readwrite', (store) => store.delete(item.id)).catch(() => {});
          notice(`Votre message « ${item.text} » n'est pas parti : ${TEXTE_LIMITE_MESSAGES.charAt(0).toLowerCase()}${TEXTE_LIMITE_MESSAGES.slice(1)}`);
          continue;
        }
        // Ce qui est déjà fait (photos transférées ou parties) est gardé pour le prochain essai.
        await outbox('readwrite', (store) => store.put(item)).catch(() => {});
        throw err;
      }
      await outbox('readwrite', (store) => store.delete(item.id));
      pruneOld(item.kind === 'message' ? null : item.kind);
    }
    if (items.length) toast(items.length > 1 ? 'Envois en attente partis' : 'Envoi en attente parti');
  } catch (err) {
    console.warn('Envois en attente : nouvel essai plus tard', err);
  } finally {
    flushing = false;
    renderOutbox();
  }
}

window.addEventListener('online', flushOutbox);
setInterval(flushOutbox, 60_000);


export { renderOutbox, flushOutbox };
