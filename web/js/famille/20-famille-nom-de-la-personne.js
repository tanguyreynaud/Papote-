// famille.js, chapitre 20 : Famille : nom de la personne, responsables
import { runTransaction } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db, doc, getDoc, collection, onSnapshot } from '../firebase.js';
import { askConfirm, notice, fonduNouveaux, deOuD } from '../ui.js';
import { inviterParEmail } from '../abonnement.js';
import { inviteByEmail, cancelInvitation, invitationExpiree, acceptMember, changeFamilyCode } from '../compte.js';
import { $ } from './00-debut.js';
import { icon, toast } from './01-invitations-de-l-accueil-une.js';
import { amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { inviteLink } from './16-reglages.js';
import { allMembers, familyFull } from './19-sos-suivi-en-direct-un.js';
import { adresseIncomplete, ADRESSE_INCOMPLETE, lierRenderRequests } from './liens.js';
import { session, stopInvitations, fixerStopInvitations } from './etat.js';

lierRenderRequests(renderRequests);

// ---------- Famille : nom de la personne, responsables ----------

// ---------- Responsables : demandes, invitations par e-mail, tablette, code ----------

// Le code famille ne se change qu'une fois toutes les tablettes à jour (elles retenaient l'ancien code).
const CHANGE_CODE_READY = false;

function renderRequests(pending) {
  const admin = amFamilyAdmin();
  $('requests-card').hidden = !admin || !pending.length;
  $('pending-banner').hidden = !admin || !pending.length;
  if (!admin) return;
  // Accueil : une carte par demande, bien en vue, avec Refuser / Accepter. Même chose dans Réglages.
  $('pending-banner').replaceChildren(...pending.map(requestCard));
  fonduNouveaux($('pending-banner'), pending.map((m) => m.id));
  $('requests').replaceChildren(...pending.map(requestCard));
}

function requestCard(m) {
  const card = document.createElement('article');
  card.className = 'join-card';
  const head = document.createElement('div');
  head.className = 'join-head';
  const av = document.createElement('span');
  av.className = 'avatar join-avatar';
  if (m.face) {
    const img = document.createElement('img');
    img.src = m.face;
    img.alt = '';
    av.append(img);
  } else {
    av.textContent = (m.name || '?').trim().charAt(0).toUpperCase();
  }
  const txt = document.createElement('div');
  txt.className = 'join-text';
  const who = document.createElement('strong');
  who.textContent = m.name;
  const what = document.createElement('span');
  what.textContent = 'veut rejoindre la famille';
  txt.append(who, what);
  if (m.email) {
    const mail = document.createElement('span');
    mail.className = 'join-mail';
    mail.textContent = m.email;
    txt.append(mail);
  }
  head.append(av, txt);
  const actions = document.createElement('div');
  actions.className = 'join-actions';
  const no = document.createElement('button');
  no.type = 'button';
  no.className = 'secondary join-no';
  no.textContent = 'Refuser';
  no.addEventListener('click', async () => {
    if (!await askConfirm(`Refuser la demande ${deOuD(m.name)}${m.name} ?`, 'Refuser')) return;
    // Un autre responsable a pu accepter pendant que la question était ouverte (audit du 19/11) : on ne retire jamais
    // un proche déjà entré, seulement une demande encore en attente.
    const ref = doc(db, 'families', session.fid, 'members', m.id);
    try {
      const etat = await runTransaction(db, async (tx) => {
        const d = await tx.get(ref);
        if (!d.exists()) return 'parti';
        if (d.data().status !== 'pending') return 'entre';
        tx.delete(ref);
        return 'refuse';
      });
      toast(etat === 'entre' ? `La demande ${deOuD(m.name)}${m.name} a déjà été acceptée par un autre responsable.` : 'Demande refusée');
    } catch (err) { console.error(err); notice("Le refus n'a pas pu être enregistré."); }
  });
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'primary join-ok';
  ok.textContent = 'Accepter';
  ok.disabled = familyFull;
  ok.addEventListener('click', async () => {
    if (familyFull) { notice('La famille est complète : 30 proches au maximum.'); return; }
    if (!await askConfirm(`Accepter ${m.name} dans la famille ? Cette personne verra les photos et pourra en envoyer sur la tablette.`, 'Accepter')) return;
    ok.disabled = true;
    try { await acceptMember(session.fid, m.id); toast(`${m.name} a rejoint la famille`); } catch (err) {
      // Demande refusée entre-temps par un autre responsable : rien à accepter.
      const parti = err?.code === 'not-found'
        || !(await getDoc(doc(db, 'families', session.fid, 'members', m.id)).then((d) => d.exists()).catch(() => true));
      if (parti) { toast(`La demande ${deOuD(m.name)}${m.name} a déjà été refusée par un autre responsable.`); return; }
      console.error(err); notice("L'acceptation a échoué."); ok.disabled = false;
    }
  });
  actions.append(no, ok);
  card.append(head, actions);
  return card;
}

// Invitations par e-mail pas encore utilisées (refonte du 23/11, Tanguy) : l'adresse tient sur une ligne, la date
// d'envoi dessous, « Annuler » demande confirmation, et une invitation qui part n'apparaît qu'une fois l'e-mail
// envoyé, en douceur (avant : la ligne surgissait pendant que le bouton tournait encore).
let invitationsRecues = null; // dernières invitations lues dans la base, la plus récente en tête
let invitationsAffichees = null; // adresses déjà à l'écran : une nouvelle arrive en glissant
const envoisEnCours = new Set(); // adresses dont l'e-mail est en train de partir : leur ligne attend la fin
const invitationsFraiches = new Map(); // adresse → « Envoyée à l'instant » (ou « Renvoyée ») pendant quelques secondes
const SANS_ANIMATION = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function invitationQuand(inv) {
  const t = inv.createdAt?.toMillis?.();
  if (!t) return 'Envoyée';
  const minuit = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const jours = Math.round((minuit(new Date()) - minuit(new Date(t))) / 86400000);
  return jours <= 0 ? 'Envoyée aujourd’hui' : jours === 1 ? 'Envoyée hier' : `Envoyée il y a ${jours} jours`;
}

function ligneInvitation(inv) {
  const email = (inv.email || '').toLowerCase();
  const li = document.createElement('li');
  li.className = 'invitation';
  li.dataset.email = email;
  const rond = document.createElement('span');
  rond.className = 'avatar invitation-rond';
  rond.setAttribute('aria-hidden', 'true');
  rond.textContent = (inv.email || '?').charAt(0).toUpperCase();
  const name = document.createElement('span');
  name.className = 'invitation-email';
  name.textContent = inv.email;
  name.title = inv.email;
  const etat = document.createElement('span');
  etat.className = 'invitation-etat';
  const expiree = invitationExpiree(inv);
  const fraiche = invitationsFraiches.get(email);
  if (fraiche) {
    etat.classList.add('invitation-ok');
    etat.append(icon('check'), fraiche);
  } else {
    etat.textContent = expiree ? 'Invitation expirée' : invitationQuand(inv);
  }
  const actions = document.createElement('span');
  actions.className = 'invitation-actions';
  // Plus de 30 jours : elle ne fait plus entrer (firestore.rules). On le dit, avec « Renvoyer » (Tanguy, 20/11).
  if (expiree) {
    li.classList.add('invitation-expiree');
    const renvoyer = document.createElement('button');
    renvoyer.type = 'button';
    renvoyer.className = 'link small invitation-renvoyer';
    renvoyer.textContent = 'Renvoyer';
    renvoyer.addEventListener('click', async () => {
      renvoyer.disabled = true;
      renvoyer.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Envoi…');
      try { await envoyerInvitation(inv.email, 'Renvoyée à l’instant'); } finally { dessinerInvitations(); }
    });
    actions.append(renvoyer);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'link small invitation-annuler';
  cancel.textContent = 'Annuler';
  cancel.setAttribute('aria-label', `Annuler l'invitation de ${inv.email}`);
  cancel.addEventListener('click', () => annulerInvitation(inv, li));
  actions.append(cancel);
  li.append(rond, name, etat, actions);
  return li;
}

function dessinerInvitations() {
  if (!invitationsRecues) return;
  // Une adresse dont l'e-mail part encore n'est pas montrée (sauf si elle y était déjà : renvoi).
  const visibles = invitationsRecues.filter((inv) => {
    const email = (inv.email || '').toLowerCase();
    return !envoisEnCours.has(email) || invitationsAffichees?.has(email);
  });
  const avant = invitationsAffichees;
  const titreCache = $('invitations-titre').hidden;
  $('invitations-titre').hidden = !visibles.length;
  $('invitations-sent').replaceChildren(...visibles.map((inv) => {
    const li = ligneInvitation(inv);
    // Nouvelle depuis le dernier dessin (pas à l'ouverture de la page) : elle glisse et s'éclaire un instant.
    if (avant && !avant.has(li.dataset.email)) li.classList.add('invitation-arrive');
    else if (invitationsFraiches.has(li.dataset.email)) li.classList.add('invitation-eclaire');
    return li;
  }));
  $('invitations-titre').classList.toggle('invitation-arrive', !!avant && titreCache && visibles.length > 0);
  invitationsAffichees = new Set(visibles.map((inv) => (inv.email || '').toLowerCase()));
}

function watchInvitations() {
  stopInvitations?.();
  fixerStopInvitations(null);
  invitationsRecues = null;
  invitationsAffichees = null;
  if (!amFamilyAdmin()) return;
  fixerStopInvitations(onSnapshot(collection(db, 'families', session.fid, 'invitations'), (snap) => {
    // Une personne invitée qui est déjà dans la famille (arrivée par le code, par exemple) :
    // son invitation n'a plus lieu d'être, on l'efface.
    const deja = new Set(allMembers.map((m) => (m.email || '').toLowerCase()).filter(Boolean));
    const restantes = snap.docs.filter((d) => {
      const email = (d.data().email || '').toLowerCase();
      if (!deja.has(email)) return true;
      cancelInvitation(session.fid, email).catch((err) => console.warn('Invitation non effacée', err));
      return false;
    });
    // Invitations pas encore utilisées, la plus récente en haut.
    restantes.sort((a, b) => (b.data().createdAt?.toMillis?.() || 0) - (a.data().createdAt?.toMillis?.() || 0));
    invitationsRecues = restantes.map((d) => d.data());
    dessinerInvitations();
  }, (err) => console.warn('Invitations illisibles', err)));
}

// « Annuler » une invitation : on demande d'abord, puis la ligne se replie avant de disparaître.
async function annulerInvitation(inv, li) {
  if (!await askConfirm("Annuler l'invitation ? Son lien ne marchera plus.", 'Oui, annuler', 'Garder', inv.email)) return;
  li.style.height = `${li.offsetHeight}px`;
  li.offsetHeight; // la hauteur de départ est posée avant le repli
  li.classList.add('invitation-part');
  if (!SANS_ANIMATION()) await new Promise((r) => setTimeout(r, 260));
  try {
    await cancelInvitation(session.fid, inv.email);
    toast('Invitation annulée');
  } catch (err) {
    console.error(err);
    li.classList.remove('invitation-part');
    li.style.height = '';
    notice("L'invitation n'a pas pu être annulée. Vérifiez la connexion, puis réessayez.");
  }
}

$('form-invite').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('invite-email').value.trim();
  if (familyFull) { notice('La famille est complète : 30 proches au maximum.'); return; }
  if (adresseIncomplete(email)) { notice(ADRESSE_INCOMPLETE); return; }
  const bouton = $('form-invite').querySelector('button[type=submit]');
  if (bouton.disabled) return;
  // On demande avant d'écrire à quelqu'un : une faute de frappe se voit ici (Tanguy, 23/11).
  if (!await askConfirm('Inviter cette personne ? Elle reçoit un e-mail avec un lien.', 'Inviter', 'Annuler', email)) return;
  // Le temps d'enregistrer l'invitation et d'envoyer l'e-mail : le bouton garde sa taille et tourne, le champ est figé.
  const libelle = bouton.textContent;
  bouton.style.minWidth = `${bouton.offsetWidth}px`;
  bouton.disabled = true;
  $('invite-email').disabled = true;
  bouton.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }));
  bouton.setAttribute('aria-label', 'Envoi en cours');
  try {
    await envoyerInvitation(email);
  } finally {
    bouton.disabled = familyFull;
    $('invite-email').disabled = familyFull;
    bouton.textContent = libelle;
    bouton.removeAttribute('aria-label');
    bouton.style.minWidth = '';
  }
});

// mot : ce que la ligne dit quelques secondes une fois l'e-mail parti (« Envoyée à l'instant »).
async function envoyerInvitation(email, mot = 'Envoyée à l’instant') {
  const cle = email.toLowerCase();
  envoisEnCours.add(cle);
  let partie = false;
  try {
    partie = await envoyerInvitationVraiment(email);
  } finally {
    envoisEnCours.delete(cle);
    if (partie) {
      invitationsFraiches.set(cle, mot);
      setTimeout(() => { if (invitationsFraiches.delete(cle)) dessinerInvitations(); }, 6000);
    }
    dessinerInvitations();
  }
}

/** Enregistre l'invitation et envoie l'e-mail. Rend true si l'e-mail est parti. */
async function envoyerInvitationVraiment(email) {
  try {
    await inviteByEmail(session.fid, session.family, email, session.member.name);
  } catch (err) {
    // Déjà invitée (on renvoie l'e-mail parce qu'elle ne l'a pas reçu, ou un autre responsable l'a invitée au même
    // instant) : la base refuse de réécrire l'invitation, mais elle existe ; on renvoie seulement l'e-mail, au lieu de
    // « n'a pas pu être enregistrée » sous une invitation bien affichée (audit du 19/11).
    const deja = err?.code === 'permission-denied'
      && await getDoc(doc(db, 'families', session.fid, 'invitations', email.toLowerCase())).then((d) => d.exists()).catch(() => false);
    if (!deja) {
      console.error(err);
      notice("L'invitation n'a pas pu être enregistrée.");
      return false;
    }
  }
  // Un vrai e-mail part de Papote ; si l'envoi n'est pas possible, on partage le lien soi-même.
  try {
    await inviterParEmail(session.fid, email);
    $('invite-email').value = '';
    toast(`Invitation envoyée à ${email}`, 4000);
    return true;
  } catch (err) {
    console.warn('E-mail d\'invitation non envoyé', err);
    const code = err.code || '';
    if (code.endsWith('invalid-argument')) { notice("Cette adresse e-mail ne semble pas correcte."); return false; }
    if (code.endsWith('resource-exhausted')) { notice("Trop d'invitations aujourd'hui. Réessayez demain."); return false; }
    $('invite-email').value = '';
    toast(`Invitation prête : ${email} peut se connecter à Papote`, 4000);
    if (navigator.share) {
      navigator.share({
        title: 'Papote',
        text: `Je t'invite sur Papote pour envoyer des photos à ${session.family.name}. Connecte-toi avec ${email} :`,
        url: inviteLink(),
      }).catch(() => {});
    }
    return false;
  }
}


$('btn-new-code').addEventListener('click', async () => {
  if (!await askConfirm("Changer le code famille ? L'ancien code et l'ancien QR code ne permettront plus de rejoindre la famille.")) return;
  try {
    await changeFamilyCode(session.fid, session.family.code);
    toast('Nouveau code famille');
  } catch (err) {
    console.error(err);
    notice("Le code n'a pas pu être changé.");
  }
});


export { CHANGE_CODE_READY, watchInvitations };
