// famille.js, chapitre 7 : Messages
import { toDate } from '../firebase.js';
import { askConfirm, notice, fonduNouveaux } from '../ui.js';
import { limiteDuJour } from '../agenda.js';
import { $, sansAttendre } from './00-debut.js';
import { icon, toast } from './01-invitations-de-l-accueil-une.js';
import { timeLabel, canDelete, confirmDelete } from './04-besoin-d-aide-l-assistant.js';
import {
  envoyerGarde, oublierEnvoi, outbox, queue, renderOutbox, avatar, paused, lierRenderMessages,
  lierVerifierLimiteMessages,
} from './liens.js';
import { session, dernierProgres, faces } from './etat.js';

lierRenderMessages(renderMessages);
lierVerifierLimiteMessages(verifierLimiteMessages);

// ---------- Messages ----------

function renderMessages(posts) {
  const list = $('messages');
  const grand = session.family.name;
  // Les messages vocaux n'existent plus : les anciens ne sont pas montrés.
  const shown = posts.filter((p) => p.type !== 'voice');
  const items = shown.slice().reverse().map((post) => {
    const mine = post.authorUid === session.uid;
    const li = document.createElement('li');
    li.className = `bubble ${mine ? 'mine' : 'theirs'}${post.type === 'reply' ? ' reply' : ''}`;
    if (!mine && post.type !== 'reply' && faces[post.authorUid]) {
      li.classList.add('with-face');
      li.append(avatar(faces[post.authorUid]));
    }
    if (!mine) {
      const who = document.createElement('p');
      who.className = 'bubble-who';
      who.textContent = post.type === 'reply' ? grand : post.authorName;
      li.append(who);
    }
    if (post.text) {
      const text = document.createElement('p');
      text.className = 'bubble-text';
      text.textContent = post.text;
      li.append(text);
    }
    const foot = document.createElement('p');
    foot.className = 'bubble-foot';
    let label = timeLabel(toDate(post.createdAt));
    if (post.type === 'message') label += post.seenAt ? ' · Vu' : '';
    foot.textContent = label;
    if (canDelete(post)) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'bubble-del';
      del.setAttribute('aria-label', 'Supprimer ce message');
      del.append(icon('trash'));
      del.addEventListener('click', () => confirmDelete(post, 'ce message', del.closest('li')));
      foot.prepend(del);
    }
    li.append(foot);
    return li;
  });
  // Un message en route que la base renvoie (le mien, même texte) : sa bulle grise s'efface.
  for (const b of bullesEnRoute.slice()) {
    const arrive = shown.some((p) => p.authorUid === session.uid && p.type === 'message' && p.text === b.text
      && (!p.createdAt || toDate(p.createdAt).getTime() >= b.depuis - 60_000));
    if (arrive) retirerBulleEnRoute(b);
  }
  list.replaceChildren(...items);
  // Mon propre message était déjà là en gris (« en route ») : seuls ceux des autres arrivent en fondu.
  fonduNouveaux(list, shown.slice().reverse().map((p) => (p.authorUid === session.uid && p.type !== 'reply' ? null : p.id)));
  $('messages-empty').hidden = shown.length > 0;
  montrerBullesEnRoute();
  requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}

function updateCount() {
  const left = 160 - $('message-text').value.length;
  $('message-count').textContent = left <= 40 ? `${left}` : '';
  // La zone de texte grandit avec le message.
  $('message-text').style.height = 'auto';
  $('message-text').style.height = `${$('message-text').scrollHeight}px`;
  garderBrouillonMessage();
}
// Brouillon du message : un téléphone recharge parfois la page quand Papote revient de derrière (appel reçu, autre
// appli, écran verrouillé longtemps). Le message commencé revient, au lieu d'être à retaper (passe « interruptions »
// du 04/12). Gardé pour cet onglet, ce compte et cette famille ; effacé dès que le champ est vide (message envoyé).
const MESSAGE_BROUILLON_KEY = 'papote-message-brouillon';
function garderBrouillonMessage() {
  if (!session) return;
  try {
    const texte = $('message-text').value;
    if (texte.trim()) sessionStorage.setItem(MESSAGE_BROUILLON_KEY, JSON.stringify({ uid: session.uid, fid: session.fid, texte }));
    else sessionStorage.removeItem(MESSAGE_BROUILLON_KEY);
  } catch (e) { /* rien */ }
}
function reprendreBrouillonMessage() {
  try {
    const b = JSON.parse(sessionStorage.getItem(MESSAGE_BROUILLON_KEY) || 'null');
    if (!b || b.uid !== session.uid || b.fid !== session.fid || typeof b.texte !== 'string' || $('message-text').value) return;
    $('message-text').value = b.texte.slice(0, 160);
    updateCount();
  } catch (e) { /* rien */ }
}
$('message-text').addEventListener('input', updateCount);

$('form-message').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('message-text').value.trim();
  if (!text) { $('message-text').focus(); return; }
  // Pas attendu par le bouton (on peut écrire le message suivant pendant que celui-ci part) : son échec est dit quand même.
  sansAttendre($('btn-message'), envoyerMessage(text));
});

// Envoie un message écrit. Le champ est vidé tout de suite : le message s'affiche dans la conversation
// sans attendre le serveur (réseau lent : sinon le texte reste écrit et donne envie de le renvoyer).
// Plusieurs messages peuvent être en route en même temps (un message rapide juste après un message
// écrit) : le bouton reste grisé tant qu'il en reste un.
let messagesEnRoute = 0;
// Bulles « en route » : le message apparaît dans la conversation à l'instant où on touche Envoyer,
// en gris avec « Envoi… », et devient indigo quand la base le renvoie (4 s de vide sinon en 4G,
// relecture du 28/10). Sans réseau, la bulle reste avec « En attente de réseau ».
const bullesEnRoute = [];
function bulleEnRoute(text, etat) {
  const li = document.createElement('li');
  li.className = 'bubble mine en-route';
  const t = document.createElement('p');
  t.className = 'bubble-text';
  t.textContent = text;
  const foot = document.createElement('p');
  foot.className = 'bubble-foot';
  foot.textContent = etat;
  li.append(t, foot);
  return li;
}
// Mon message en attente de réseau (19/11 : sans réseau, on ne pouvait pas supprimer ses propres messages, alors que
// la poubelle restait sur ceux des autres pour un responsable) : on peut le retirer avant qu'il ne parte.
function poubelleEnAttente(bulle, id) {
  const foot = bulle.li.querySelector('.bubble-foot');
  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'bubble-del';
  del.setAttribute('aria-label', 'Supprimer ce message');
  del.append(icon('trash'));
  del.addEventListener('click', async () => {
    if (del.disabled) return;
    del.disabled = true;
    if (!await askConfirm('Supprimer ce message ? Il ne partira pas.')) { del.disabled = false; return; }
    try {
      const encore = await outbox('readonly', (store) => store.get(id));
      if (encore) {
        await outbox('readwrite', (store) => store.delete(id));
        retirerBulleEnRoute(bulle);
        renderOutbox();
        toast('Message supprimé');
      } else {
        // Déjà parti entre-temps : il est dans la conversation, avec sa propre poubelle.
        retirerBulleEnRoute(bulle);
        toast('Ce message venait de partir : supprimez-le dans la conversation');
      }
    } catch (err) {
      console.error(err);
      del.disabled = false;
      notice("La suppression a échoué. Réessayez.");
    }
  });
  foot.prepend(del);
}
function montrerBullesEnRoute() {
  const list = $('messages');
  list.querySelectorAll('.en-route').forEach((e) => e.remove());
  if (!bullesEnRoute.length) return;
  list.append(...bullesEnRoute.map((b) => b.li));
  $('messages-empty').hidden = true;
  requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}
function retirerBulleEnRoute(b) {
  const i = bullesEnRoute.indexOf(b);
  if (i >= 0) bullesEnRoute.splice(i, 1);
  b.li.remove();
}
// 50 messages écrits par jour et par famille (A12, Tanguy 12/11 ; serveur : functions/limites.js) : au-delà, les règles
// refusent jusqu'à minuit (heure de Paris). La barre d'écriture laisse place à un mot calme, qui s'en va à minuit.
const TEXTE_LIMITE_MESSAGES = "50 messages aujourd'hui : c'est le maximum pour la journée. Vous pourrez écrire de nouveau demain.";
let finLimiteMessages = null;
function montrerLimiteMessages(fin) {
  finLimiteMessages = fin;
  $('form-message').classList.toggle('limite', !!fin);
  $('messages-limite').textContent = fin ? TEXTE_LIMITE_MESSAGES : '';
  $('messages-limite').hidden = !fin;
  clearTimeout(montrerLimiteMessages.minuit);
  if (fin) montrerLimiteMessages.minuit = setTimeout(() => montrerLimiteMessages(null), Math.min(Math.max(0, fin - Date.now()) + 1000, 2 ** 31 - 1));
}
// Lit le compteur du jour (une lecture) : true si la journée est pleine.
async function verifierLimiteMessages() {
  if (!session) return false;
  const fid = session.fid;
  const fin = await limiteDuJour(fid, 'bloqueJusqua');
  if (session?.fid === fid) montrerLimiteMessages(fin);
  return !!fin;
}
// Écriture refusée : est-ce la limite du jour ?
const refusParLimite = async (err) => err?.code === 'permission-denied' && verifierLimiteMessages();

async function envoyerMessage(text) {
  if (paused()) return;
  if (finLimiteMessages && finLimiteMessages > new Date()) { montrerLimiteMessages(finLimiteMessages); return; }
  messagesEnRoute++;
  $('btn-message').disabled = true;
  const item = { kind: 'message', text, author: { authorUid: session.uid, authorName: session.member.name } };
  $('message-text').value = '';
  updateCount();
  const bulle = { text, li: bulleEnRoute(text, 'Envoi…'), depuis: Date.now() };
  bullesEnRoute.push(bulle);
  montrerBullesEnRoute();
  try {
    if (!navigator.onLine) throw new Error('hors ligne');
    const envoi = envoyerGarde(item);
    if (await serveurMuet(envoi)) {
      // Le serveur ne répond pas : le message est déjà dans la conversation (mémoire de l'appli) et partira tout
      // seul. On retire la bulle « Envoi… » (sinon il serait affiché deux fois), on le dit, et rien n'est remis en
      // attente (ce serait envoyé deux fois).
      retirerBulleEnRoute(bulle);
      toast(TOAST_SERVEUR_MUET);
      envoi.catch(async (err) => {
        if (await refusParLimite(err)) { oublierEnvoi(item); return; }
        console.warn('Message mis en attente', err);
        queue(item);
      });
      return;
    }
    // La base renvoie le message tout de suite après : la vraie bulle prend la place de celle-ci.
    setTimeout(() => retirerBulleEnRoute(bulle), 1500);
  } catch (err) {
    // Journée pleine : le message n'est pas mis en attente (il serait refusé à chaque essai) ; son texte revient
    // dans le champ, rien n'est perdu.
    if (await refusParLimite(err)) {
      await oublierEnvoi(item);
      retirerBulleEnRoute(bulle);
      if (!$('message-text').value) { $('message-text').value = text; updateCount(); }
      return;
    }
    console.warn('Message mis en attente', err);
    bulle.li.querySelector('.bubble-foot').textContent = 'En attente de réseau';
    const id = await queue(item);
    if (id != null) poubelleEnAttente(bulle, id);
  } finally {
    if (--messagesEnRoute === 0) $('btn-message').disabled = false;
  }
}

// Le serveur ne répond pas (panne Firebase : ce n'est pas « hors ligne », le téléphone a du réseau). L'écriture
// reste dans la mémoire de l'appli (cache persistant) et partira d'elle-même dès que le serveur revient, même si
// l'appli est fermée entre-temps. Au bout de 15 s, on ferme la fenêtre et on le dit, plutôt que de laisser
// « Envoi… » tourner sans fin. Rien n'est remis en attente (outbox) : ce serait envoyé deux fois (inspection 5, 3/11).
const SERVEUR_MUET_MS = 15_000;
const TOAST_SERVEUR_MUET = "L'envoi partira tout seul dans un instant";
// Un transfert qui avance (photo ou vidéo sur une 4G faible) n'est pas un serveur muet : les 15 s se comptent
// depuis le dernier progrès du transfert (passe réseau du 04/12 : une photo ou une vidéo qui mettait plus de 15 s à
// monter voyait sa fenêtre se refermer en plein envoi, à 47 %, avec « partira tout seul dans un instant »).
function serveurMuet(promesse) {
  const debut = Date.now();
  let veille;
  const muet = new Promise((r) => {
    veille = setInterval(() => { if (Date.now() - Math.max(debut, dernierProgres) >= SERVEUR_MUET_MS) r(true); }, 500);
  });
  return Promise.race([promesse.then(() => false), muet]).finally(() => clearInterval(veille));
}


export {
  reprendreBrouillonMessage, TEXTE_LIMITE_MESSAGES, refusParLimite, envoyerMessage, TOAST_SERVEUR_MUET, serveurMuet,
};
