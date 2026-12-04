// famille.js, chapitre 31 : Connexion et choix de la famille
import { notice, etapesInstaller } from '../ui.js';
import { inNativeApp } from '../push.js';
import { stopAgenda } from '../agenda.js';
import { signInGoogle, sendEmailLink, codeAttendu } from '../compte.js';
import { stopNotifs } from '../notifs.js';
import { $ } from './00-debut.js';
import { badgesDus, majBadges, toast } from './01-invitations-de-l-accueil-une.js';
import { appelsEntrants } from './18-mamie-appelle-audio.js';
import { isIos, launchedFromHomeScreen, dansUneAutreAppli } from './28-ajouter-a-l-ecran-d.js';
import {
  showCode, enterApp, lierINVITE_CODE_KEY, lierInvitePour, lierInviteCode, lierForgetInviteCode, lierStopSession,
  lierAdresseIncomplete, lierADRESSE_INCOMPLETE,
} from './liens.js';
import {
  fixerSession, stopMembers, fixerStopMembers, stopTabletBusy, fixerStopTabletBusy, stopIncoming, fixerStopIncoming,
  stopPage, fixerStopPage, stopInvitations, fixerStopInvitations, fixerNomAttendu, stopFamily, fixerStopFamily,
  stopPending, fixerStopPending,
} from './etat.js';

lierInvitePour(invitePour);
lierInviteCode(inviteCode);
lierForgetInviteCode(forgetInviteCode);
lierStopSession(stopSession);

// ---------- Connexion et choix de la famille ----------

const INVITE_CODE_KEY = 'papote.codeInvite'; lierINVITE_CODE_KEY(INVITE_CODE_KEY);
// Demande pour rejoindre une famille faite alors qu'on est déjà dans une autre : dite une fois sur l'accueil.

function rememberInviteCode(code, pour, de) {
  try {
    localStorage.setItem(INVITE_CODE_KEY, code);
    if (pour) localStorage.setItem(`${INVITE_CODE_KEY}.pour`, pour.slice(0, 40));
    // Prénom de celui qui invite (lien de l'e-mail d'invitation) : seulement des lettres, pour la phrase de la connexion.
    const prenom = (de || '').trim().slice(0, 30);
    if (/^[\p{L}][\p{L} '’-]*$/u.test(prenom)) localStorage.setItem(`${INVITE_CODE_KEY}.de`, prenom);
    else localStorage.removeItem(`${INVITE_CODE_KEY}.de`);
  } catch (e) { /* rien */ }
}
function invitePar() {
  try { return localStorage.getItem(`${INVITE_CODE_KEY}.de`); } catch (e) { return null; }
}
function invitePour() {
  try { return localStorage.getItem(`${INVITE_CODE_KEY}.pour`); } catch (e) { return null; }
}
function inviteCode() {
  try { return localStorage.getItem(INVITE_CODE_KEY); } catch (e) { return null; }
}
function forgetInviteCode() {
  try { localStorage.removeItem(INVITE_CODE_KEY); localStorage.removeItem(`${INVITE_CODE_KEY}.pour`); localStorage.removeItem(`${INVITE_CODE_KEY}.de`); } catch (e) { /* rien */ }
}

function stopSession() {
  stopPage?.();
  fixerStopPage(null);
  stopMembers?.();
  fixerStopMembers(null);
  stopTabletBusy?.();
  fixerStopTabletBusy(null);
  stopIncoming?.();
  fixerStopIncoming(null);
  appelsEntrants([]);
  stopFamily?.();
  fixerStopFamily(null);
  stopInvitations?.();
  fixerStopInvitations(null);
  stopPending?.();
  fixerStopPending(null);
  fixerNomAttendu(false);
  stopAgenda();
  stopNotifs();
  fixerSession(null);
  // Autre compte ou autre famille ensuite : ses invitations seront recalculées.
  badgesDus.clear();
  majBadges();
}

function showLoginError(message) {
  $('login-error').textContent = message;
  $('login-error').hidden = !message;
}

$('btn-google').addEventListener('click', async () => {
  showLoginError('');
  // Dans Messenger, Facebook, Instagram… : Google afficherait une erreur en anglais. On le dit avant, avec les deux
  // chemins qui marchent : le lien par e-mail (juste en dessous), ou le vrai navigateur du téléphone (03/12).
  if (dansUneAutreAppli() && !inNativeApp()) {
    const nav = isIos() ? 'Safari' : 'Chrome';
    const choix = await etapesInstaller('Cette page est ouverte dans une autre appli : Google ne s\'y connecte pas.', [
      { icone: 'i-mail', titre: 'Le plus simple : le lien par e\u2011mail', texte: 'Juste sous ce bouton. Il marche ici.' },
      { icone: 'i-expand', titre: `Ou copiez le lien, puis ouvrez ${nav}`, texte: 'Collez-le dans la barre d\'adresse : Google s\'y connecte.' },
    ], true, 'Connexion avec Google');
    if (choix !== 'copier') return;
    try {
      await navigator.clipboard.writeText(location.href);
      toast(`Lien copié. Collez-le dans ${nav}.`, 4000);
    } catch (e) {
      notice(`Tapez cette adresse dans ${nav} : ${location.host}`);
    }
    return;
  }
  try {
    // null : la page part vers Google et reviendra (redirection).
    if (await signInGoogle()) await enterApp();
  } catch (err) {
    if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') return;
    console.error(err);
    showLoginError(err.code === 'auth/popup-blocked'
      ? 'Le téléphone a bloqué la fenêtre de connexion. Autorisez les fenêtres pour Papote et réessayez.'
      : 'La connexion a échoué. Vérifiez la connexion internet et réessayez.');
  }
});

// Faute de frappe dans l'adresse (« gmial.com », « orange.f ») : « Vouliez-vous dire … ? » avec « Corriger », comme sur
// le site (js/email-correcteur.js) ; rien n'est jamais bloqué (Tanguy, 20/11).
for (const id of ['login-email', 'invite-email']) window.papoteEmail?.brancher($(id));
// Champ et bouton « Inviter » sur une ligne : la proposition va sous la ligne, pas entre les deux.
{ const b = $('invite-email').nextElementSibling; if (b?.classList.contains('mel-suggestion')) $('form-invite').after(b); }

// Une adresse e-mail se termine par un point suivi de lettres (« .fr », « .com ») après l'arobase.
const adresseIncomplete = (email) => /@/.test(email) && !/@[^@\s]+\.[^@\s.]{2,}$/.test(email); lierAdresseIncomplete(adresseIncomplete);
const ADRESSE_INCOMPLETE = "Cette adresse e-mail semble incomplète : il manque la fin, par exemple « .fr » ou « .com »."; lierADRESSE_INCOMPLETE(ADRESSE_INCOMPLETE);

// Lien de connexion non parti (fonction lienConnexion) : trop de demandes (message du serveur), adresse refusée, ou
// réseau et serveur indisponibles : le bouton « Recevoir le lien » se réactive pour réessayer.
function erreurLien(err) {
  const code = String(err?.code || '').replace(/^functions\//, '');
  // Trop de demandes, d'où que vienne le refus (notre serveur, Google) : toujours une phrase Papote, jamais le message
  // technique (vrai iPhone, 03/12 : un « [429] » s'affichait). Celle du serveur seulement si c'est bien la nôtre.
  if (code === 'resource-exhausted' || /too-many-requests|throttled|quota/i.test(code) || /\b429\b/.test(String(err?.message || ''))) {
    return /^Trop de demandes de lien[^[\]{}<>]*$/.test(err?.message || '') ? err.message : 'Trop de demandes de lien en peu de temps. Attendez une heure, puis réessayez.';
  }
  if (code === 'invalid-argument') return "L'e-mail n'a pas pu être envoyé. Vérifiez l'adresse.";
  return "L'e-mail n'est pas parti. Vérifiez la connexion internet, puis touchez à nouveau « Recevoir le lien ».";
}

$('form-email').addEventListener('submit', async (e) => {
  e.preventDefault();
  showLoginError('');
  const email = $('login-email').value.trim();
  // « paul@exemple » (sans « .fr ») : le navigateur l'accepte, le lien partirait vers une adresse qui n'existe pas et le
  // proche attendrait un e-mail qui ne vient jamais (audit du 19/11).
  if (adresseIncomplete(email)) { showLoginError(ADRESSE_INCOMPLETE); return; }
  $('btn-email').disabled = true;
  try {
    await sendEmailLink(email);
    // Appli installée sur iPhone : elle ne s'ouvre pas par un lien. L'e-mail porte un code à taper ici ; en secours
    // (e-mail sans code), on y colle le lien reçu.
    const parCode = codeAttendu();
    const coller = !parCode && isIos() && launchedFromHomeScreen();
    $('email-sent').textContent = parCode ? '' : coller
        ? `Lien envoyé à ${email} (pensez aux courriers indésirables).`
        : `Lien envoyé à ${email}. Ouvrez l'e-mail sur ce téléphone et touchez le lien (pensez aux courriers indésirables).`;
    $('email-sent').hidden = parCode;
    $('form-paste-link').hidden = !coller;
    // Le code se tape sur sa page à part (Tanguy, 03/12).
    if (parCode) showCode(email);
  } catch (err) {
    console.error(err);
    showLoginError(erreurLien(err));
  } finally {
    $('btn-email').disabled = false;
  }
});


export {
  rememberInviteCode, invitePar, invitePour, inviteCode, forgetInviteCode, stopSession, showLoginError, erreurLien,
};
