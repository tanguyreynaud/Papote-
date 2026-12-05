// famille.js, chapitre 32 : Code à 6 chiffres (appli installée sur l'écran d'accueil d'un iPhone)
import { signInWithCustomToken } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  db, doc, onSnapshot, loadMembership, familleDuCode, currentUser, savedFamilyId, saveFamilyId, formatCode,
  normalizeCode, choisirBase, bucketUrl, auth, viderCacheLocal,
} from '../firebase.js';
import { askConfirm, notice, chooseAction, deOuD } from '../ui.js';
import { watchTabletBusy, watchIncomingCalls, warmUpCalls } from '../appel.js';
import {
  pushAllowed, enablePush, rememberNativeToken, inNativeApp, launchFromAndroidApp, forgetThisPhone,
} from '../push.js';
import { startAgenda } from '../agenda.js';
import {
  isRealAccount, myEmail, finishRedirect, sendEmailLink, isEmailLink, completeEmailLink, pendingEmail, adresseDuLien,
  lienPourAppli, codePossible, codeAttendu, completeCode, oublierCode, logOut, myMemberships, familyName,
  tagLegacyMember, myInvitations, acceptInvitation,
} from '../compte.js';
import { startNotifs, setNotifReminders } from '../notifs.js';
import { $ } from './00-debut.js';
import { show, showError, toast } from './01-invitations-de-l-accueil-une.js';
import { CODE_INCONNU } from './02-rejoindre-creer.js';
import { goHome, sansAbonnement, accueilPremiereFois } from './03-navigation-l-accueil-et-une.js';
import { ouvrirReglages } from './04-besoin-d-aide-l-assistant.js';
import { reprendreBrouillonMessage } from './07-messages.js';
import { openAdd } from './10-ajouter-une-photo-ou-une.js';
import { openShared } from './11-partager-vers-papote-depuis-la.js';
import { renderOutbox, flushOutbox } from './12-envois-en-attente-de-reseau.js';
import { ouvrirStorage } from './13-fichiers-dans-firebase-storage.js';
import { visageCarre } from './14-support.js';
import { chargerJetonNatif, renderCallTile } from './17-appel-video.js';
import {
  appelsEntrants, answerOnArrival, renderPushNudge, renderPauseNudge, renderNotifsNudge, offerCallBack,
} from './18-mamie-appelle-audio.js';
import { sosDe, appelerDesQuePossible } from './19-sos-suivi-en-direct-un.js';
import { ABO_OK_KEY, ouvrirAbonnement } from './22-abonnement.js';
import { SEPA_ENVOYE_KEY, ecrireSepa, renderSepa } from './23-boutons-de-l-assistant-bulle.js';
import { applyFamily, watchFamily } from './27-supprimer-la-famille-et-toutes.js';
import { isIos, launchedFromHomeScreen, renderInstallCard } from './28-ajouter-a-l-ecran-d.js';
import { abonnerMembres } from './29-veille-activite-de-la-tablette.js';
import {
  telALEntree, savedPrenom, identiteDuCompte, oublierCompte, retrouverAnniv, connaitMoi, showMoi, appliquerGenre,
} from './30-demarrage.js';
import {
  rememberInviteCode, invitePar, invitePour, inviteCode, forgetInviteCode, stopSession, showLoginError, erreurLien,
} from './31-connexion-et-choix-de-la.js';
import { lierShowCode, lierDefaultName, lierEnterApp, lierRenderFamilySwitch } from './liens.js';
import {
  session, fixerSession, stopTabletBusy, fixerStopTabletBusy, stopIncoming, fixerStopIncoming, fixerTabletInCall,
  tabletMembers, membresServeur, myFamilies, fixerMyFamilies, skipInvites, fixerSkipInvites, parInvitationDirecte,
  fixerParInvitationDirecte, demandeEnvoyee, fixerDemandeEnvoyee, stopPending, fixerStopPending, sharedPending,
  fixerSharedPending, rappelerPending, fixerRappelerPending, sosPending, fixerSosPending, appelerPending,
  fixerAppelerPending, reglagesPending, fixerReglagesPending, envoyerPending, fixerEnvoyerPending, abonnementPending,
  fixerAbonnementPending, adresseInvitee, fixerAdresseInvitee, sepaOkPending, fixerSepaOkPending, authUser,
  fixerAuthUser,
} from './etat.js';

lierShowCode(showCode);
lierDefaultName(defaultName);
lierEnterApp(enterApp);
lierRenderFamilySwitch(renderFamilySwitch);

// ---------- Code à 6 chiffres (appli installée sur l'écran d'accueil d'un iPhone) ----------
// Une page à part : l'adresse où le code est parti, les 6 chiffres, « Entrer ». Le serveur dit en clair ce qui ne va
// pas (mauvais code, code qui ne marche plus, trop d'essais) ; sinon c'est le réseau. L'erreur est sous le champ.
let adresseDuCode = '';
function showCode(email) {
  adresseDuCode = email;
  $('code-envoye').textContent = `Envoyé à ${email}. Pensez aux courriers indésirables.`;
  $('login-code').value = '';
  showError($('code-error'), '');
  show('view-code');
  $('login-code').focus();
}
// Les chiffres se rangent en « 123 456 » pendant la frappe ; le 6e chiffre valide tout seul.
$('login-code').addEventListener('input', () => {
  const c = $('login-code').value.replace(/\D/g, '').slice(0, 6);
  $('login-code').value = c.length > 3 ? `${c.slice(0, 3)} ${c.slice(3)}` : c;
  showError($('code-error'), '');
  if (c.length === 6) $('form-code').requestSubmit();
});
let codeEnCours = false;
$('form-code').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (codeEnCours) return;
  const code = $('login-code').value.replace(/\D/g, '');
  if (code.length !== 6) { showError($('code-error'), 'Tapez les 6 chiffres reçus par e-mail.'); return; }
  codeEnCours = true;
  showError($('code-error'), '');
  try {
    await completeCode(adresseDuCode, code);
    await enterApp();
  } catch (err) {
    console.error(err);
    const refus = String(err?.code || '').replace(/^functions\//, '');
    // Le message du serveur, sans le « [403] » technique que le téléphone peut y coller (vrai iPhone, 03/12).
    const mot = String(err?.message || '').replace(/\s*\[\d+\]\s*$/, '');
    const clair = ['permission-denied', 'not-found', 'resource-exhausted', 'invalid-argument'].includes(refus) && /^[^[\]{}<>]{5,160}$/.test(mot);
    showError($('code-error'), clair ? mot : "La connexion n'a pas pu se faire. Vérifiez la connexion internet, puis réessayez.");
    $('login-code').value = '';
    $('login-code').focus();
  } finally {
    codeEnCours = false;
  }
});
$('code-renvoyer').addEventListener('click', async () => {
  showError($('code-error'), '');
  try {
    await sendEmailLink(adresseDuCode);
    if (!codeAttendu()) { showLogin(false); return; } // secours : un lien est parti à la place, il se colle
    $('login-code').value = '';
    toast('Nouveau code envoyé');
  } catch (err) {
    console.error(err);
    showError($('code-error'), erreurLien(err).replace(/lien/g, 'code').replace('« Recevoir le code »', '« Recevoir un nouveau code »'));
  }
});
$('code-retour').addEventListener('click', () => {
  oublierCode();
  showLogin(false);
});
// « Confirmez votre adresse » (lien de connexion ouvert sans adresse) : Retour ramène à la connexion, le lien oublié.
$('link-retour').addEventListener('click', () => {
  history.replaceState(history.state, '', location.pathname);
  showLogin(false);
});

$('form-paste-link').addEventListener('submit', async (e) => {
  e.preventDefault();
  showLoginError('');
  const lien = $('paste-link').value.trim();
  if (!isEmailLink(lien)) {
    showLoginError("Ce n'est pas le lien de connexion. Dans l'e-mail, appuyez longtemps sur le lien et touchez « Copier le lien ».");
    return;
  }
  try {
    const user = await completeEmailLink($('login-email').value.trim(), lien);
    if (!user) { showLoginError("Retapez votre adresse e-mail en haut, puis collez à nouveau le lien."); return; }
    $('form-paste-link').hidden = true;
    $('paste-link').value = '';
    await enterApp();
  } catch (err) {
    console.error(err);
    showLoginError('Ce lien ne fonctionne plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.');
  }
});

// Lien demandé depuis l'appli de l'écran d'accueil d'un iPhone et ouvert dans le navigateur (compte.js, « appli=1 ») :
// le navigateur ne se connecte pas à la place de l'appli. Une seule chose à faire : copier le lien (un seul bouton).
function showLienPourAppli(oui) {
  $('link-appli').hidden = !oui;
  $('link-confirmer').hidden = oui;
  $('link-email').disabled = oui;
  $('link-entrer').hidden = oui;
  $('link-ios').hidden = oui || !isIos() || launchedFromHomeScreen();
  $('link-error').hidden = true;
  show('view-link-email');
}

$('btn-copy-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    notice("Lien copié. Ouvrez Papote depuis l'écran d'accueil, touchez « Recevoir le lien » si besoin, puis collez-le.");
  } catch (e) {
    notice("Touchez la barre d'adresse en haut, copiez l'adresse, puis collez-la dans l'appli Papote.");
  }
});
// La suite s'écrit à la place de la consigne, sans fenêtre par-dessus : une chose à la fois.
$('btn-copy-appli').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('link-appli-titre').textContent = 'Lien copié';
    $('link-appli-texte').textContent = "Ouvrez maintenant Papote depuis l'écran d'accueil et collez le lien.";
  } catch (e) {
    notice("Touchez la barre d'adresse en haut, copiez l'adresse, puis collez-la dans l'appli Papote.");
  }
});

$('form-link-email').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('link-error').hidden = true;
  try {
    await completeEmailLink($('link-email').value.trim());
    await enterApp();
  } catch (err) {
    console.error(err);
    // Une autre adresse que celle qui a reçu le lien : le lien marche toujours, on reste ici pour corriger.
    if (/invalid-email/.test(String(err?.code || ''))) {
      $('link-error').textContent = "Ce n'est pas l'adresse qui a reçu le lien. Vérifiez-la, puis réessayez.";
      $('link-error').hidden = false;
      return;
    }
    // Lien déjà utilisé ou trop vieux : retour à la connexion, l'adresse déjà remplie, « Recevoir le lien » sous la
    // phrase (vrai iPhone, 03/12 : « Demandez-en un nouveau » sans aucun bouton pour le faire).
    const adresse = $('link-email').value.trim();
    history.replaceState(null, '', location.pathname);
    showLogin(false);
    if (adresse) $('login-email').value = adresse;
    showLoginError('Ce lien ne fonctionne plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.');
  }
});

// Avant de se déconnecter, ce téléphone est retiré des sonneries du compte, dans chacune de ses familles
// (sinon il sonnerait encore pour lui après un changement de compte). Au plus 3 s : hors ligne, on se
// déconnecte quand même (le serveur rattrape, functions/jeton-unique.js). Un double appui ne fait qu'une
// déconnexion (retour.js bloque déjà le même bouton ; ce verrou couvre aussi les « Se déconnecter » des autres
// écrans pendant l'attente).
let deconnexionEnCours = false;
document.querySelectorAll('[data-action=logout]').forEach((btn) => btn.addEventListener('click', async () => {
  if (deconnexionEnCours) return;
  deconnexionEnCours = true;
  try {
    if (!await askConfirm('Se déconnecter de Papote sur ce téléphone ?')) return;
    const uid = session?.uid || authUser?.uid;
    const fids = [...new Set([...myFamilies.map((f) => f.fid), session?.fid].filter(Boolean))];
    stopSession();
    // Un bandeau du compte qui part (« Photo envoyée à Mamie Emma », 4 s) ne reste pas sous les yeux du suivant.
    clearTimeout(toast.timer);
    $('toast').hidden = true;
    show('loading');
    await forgetThisPhone(fids, uid);
    await logOut();
    fixerMyFamilies([]);
    // Tout ce qui est propre au compte est oublié sur ce téléphone : « Vos informations », famille, copie locale de la base.
    oublierCompte();
    await viderCacheLocal();
    showLogin(false);
  } finally {
    deconnexionEnCours = false;
  }
}));

document.querySelectorAll('[data-action=other-family]').forEach((btn) => btn.addEventListener('click', () => {
  showJoin(myFamilies.length > 0);
}));

// « Retour » et « Plus tard » : le lien d'invitation est oublié (sinon il serait reproposé aussitôt).
$('btn-join-back').addEventListener('click', () => { forgetInviteCode(); return enterApp(); });
$('join-later').addEventListener('click', () => { forgetInviteCode(); return enterApp(); });
$('btn-skip-invites').addEventListener('click', () => { fixerSkipInvites(true); return enterApp(); });

// Plusieurs familles : le nom en haut de l'accueil ouvre la liste, dans la page.
$('family-switch').addEventListener('click', async () => {
  const autres = myFamilies.filter((f) => f.fid !== session?.fid);
  const choix = await chooseAction('Changer de famille', autres.map((f) => ({ label: `Famille ${deOuD(f.name)}${f.name}`, value: f.fid })));
  if (!choix) return;
  saveFamilyId(choix);
  enterApp();
});

function showLogin(legacy) {
  $('login-legacy').hidden = !legacy;
  $('email-sent').hidden = true;
  // iPhone, app installée, rouverte après être allée chercher le lien dans l'e-mail : on peut le coller.
  const attendu = isIos() && launchedFromHomeScreen() ? pendingEmail() : '';
  // Appli rouverte après être allée lire le code dans l'e-mail : la page du code, directement.
  if (attendu && codeAttendu()) { showCode(attendu); return; }
  $('form-paste-link').hidden = !attendu;
  // Appli installée sur iPhone : on y reçoit un code, pas un lien.
  $('login-email-titre').textContent = codePossible() ? 'Recevoir un code par e-mail' : 'Recevoir un lien de connexion par e-mail';
  $('btn-email').textContent = codePossible() ? 'Recevoir le code' : 'Recevoir le lien';
  if (attendu) $('login-email').value = attendu;
  else if (adresseInvitee && !$('login-email').value) $('login-email').value = adresseInvitee;
  phraseInvitation();
  showLoginError('');
  show('view-login');
}
// Arrivé par un lien d'invitation : la connexion dit tout de suite dans quelle famille on entre (vrai iPhone, 03/12 :
// l'adresse était remplie mais rien ne disait qui invitait ni où). Sinon, la phrase habituelle.
const PHRASE_CONNEXION = $('login-phrase').textContent;
function phraseInvitation() {
  const p = $('login-phrase');
  const famille = inviteCode() && invitePour();
  p.classList.toggle('muted', !famille);
  if (!famille) { p.textContent = PHRASE_CONNEXION; return; }
  const nom = document.createElement('strong');
  nom.textContent = famille;
  const qui = invitePar();
  p.replaceChildren(qui ? `${qui} vous invite dans la famille ${deOuD(famille)}` : `Connectez-vous pour rejoindre la famille ${deOuD(famille)}`, nom, '.');
}

// Code famille : un responsable accepte l'arrivée.
const JOIN_AIDE = 'Entrez le code famille reçu. Pas de code ? Demandez à un proche de vous inviter par e-mail.';

// lienInconnu : lien ou QR code d'invitation dont le code ne correspond à aucune famille (code montré, avec le mot).
function showJoin(canGoBack, { lienInconnu = false } = {}) {
  showError($('join-error'), '');
  let code = inviteCode();
  const pour = code ? invitePour() : null;
  if (lienInconnu) {
    forgetInviteCode();
    $('join-code').value = formatCode(normalizeCode(code));
    showError($('join-error'), CODE_INCONNU);
    code = null;
  } else if (code) $('join-code').value = formatCode(normalizeCode(code));
  // Lien d'invitation reçu par quelqu'un qui a déjà sa famille (Tanguy, 18/11) : « Rejoindre » ou « Plus tard ».
  const proposition = !!code && canGoBack;
  $('join-later').hidden = !proposition;
  // Venu de sa famille : « Retour » en haut à droite (sauf quand « Plus tard » est là), pas de déconnexion ici.
  $('btn-join-back').hidden = !canGoBack || proposition;
  $('join-logout').hidden = canGoBack;
  // Lien d'invitation d'un proche : le code est déjà là, il n'y a qu'à toucher « Rejoindre ».
  $('join-code-wrap').hidden = !!code;
  $('join-title').textContent = code
    ? (pour ? `Rejoindre la famille ${deOuD(pour)}${pour}` : 'Rejoindre la famille')
    : 'Rejoindre une famille'; // pas « Vous êtes invité » : il ne l'est peut-être pas (V7 du 17/11)
  $('join-help').textContent = !code ? JOIN_AIDE
    : proposition
      ? 'Touchez « Rejoindre » : un responsable de la famille acceptera votre arrivée. Vous gardez aussi vos autres familles.'
      : 'Touchez « Rejoindre » : un responsable de la famille acceptera votre arrivée.';
  show('view-join');
}

function defaultName() {
  const user = currentAuthUser();
  return (user?.displayName || '').split(' ')[0] || '';
}

const currentAuthUser = () => authUser;

function showInvitations(invitations) {
  const box = $('invitations');
  box.replaceChildren(...invitations.map((inv) => {
    const card = document.createElement('form');
    card.className = 'card';
    card.innerHTML = '<h2></h2><p class="muted"></p>'
      + '<button type="submit" class="primary wide">Rejoindre la famille</button><p class="error" hidden></p>';
    // Famille préparée à la commande (functions/famille-preparee.js) : c'est l'espace de celui qui a payé.
    card.querySelector('h2').textContent = inv.preparee ? 'Votre espace famille Papote' : `Famille ${deOuD(inv.familyName)}${inv.familyName}`;
    card.querySelector('p.muted').textContent = inv.preparee
      ? 'Votre commande est bien enregistrée.'
      : `${inv.invitedBy || 'Un responsable'} vous invite à rejoindre la famille.`;
    if (inv.preparee) card.querySelector('button[type=submit]').textContent = 'Entrer dans ma famille';
    card.addEventListener('submit', async (e) => {
      e.preventDefault();
      const entrer = card.querySelector('button[type=submit]');
      const mot = entrer.textContent;
      entrer.disabled = true;
      // Réseau lent : le bouton grisé seul ne disait pas que ça travaille (revue du 28/11).
      entrer.textContent = 'Un instant…';
      try {
        await acceptInvitation(inv, savedPrenom());
        saveFamilyId(inv.fid);
        await enterApp();
      } catch (err) {
        console.error(err);
        const p = card.querySelector('.error');
        p.textContent = "Impossible de rejoindre pour le moment. L'invitation a peut-être été annulée.";
        p.hidden = false;
        entrer.textContent = mot;
        entrer.disabled = false;
      }
    });
    return card;
  }));
  $('btn-skip-invites').hidden = false;
  show('view-invited');
}

// En attente : on écoute sa propre fiche, l'app s'ouvre dès qu'un responsable accepte.
function showPending(fid) {
  stopPending?.();
  fixerStopPending(onSnapshot(doc(db, 'families', fid, 'members', authUser.uid), (snap) => {
    if (!snap.exists()) { stopPending?.(); fixerStopPending(null); enterApp(); return; }
    if (snap.data().status !== 'pending') {
      stopPending?.();
      fixerStopPending(null);
      saveFamilyId(fid);
      enterApp();
    }
  }, () => {}));
  show('view-pending');
}

async function enterApp() {
  stopSession();
  show('loading');
  fixerAuthUser(await currentUser());
  if (!isRealAccount(authUser)) { showLogin(!!savedFamilyId()); return; }
  identiteDuCompte(authUser.uid);
  // Bascule en Europe : la bonne base et le bon bucket avant toute lecture.
  await choisirBase();
  if (bucketUrl()) ouvrirStorage(bucketUrl());
  // Lectures de l'ouverture faites en même temps plutôt que l'une après l'autre : deux allers-retours vers la
  // base au lieu de six avant d'afficher la famille.
  let lectureSession = null;
  try {
    const saved = savedFamilyId();
    const [completee, lues, invitationsLues] = await Promise.all([
      saved ? tagLegacyMember(saved) : false,
      myMemberships(),
      myInvitations(),
    ]);
    // Fiche d'avant tout juste complétée (uid ajouté) : elle n'était pas encore dans la liste.
    const memberships = completee ? await myMemberships() : lues;
    await retrouverAnniv(memberships);
    // Écran d'appel de l'app Android (WebView neuve, sans la fiche « Moi » du téléphone) : seulement l'appel.
    if (!window.PapoteNatif && !connaitMoi(memberships)) { showMoi(); return; }
    const invitations = invitationsLues.filter((inv) => !memberships.some((m) => m.fid === inv.fid));
    // Arrivé par le bouton « Rejoindre la famille » de l'e-mail d'invitation, qui vient de le connecter (03/12) : il
    // a déjà dit oui, pas de 2e « Rejoindre la famille » pour cette famille-là. Échec : l'invitation est montrée.
    if (parInvitationDirecte && invitations.length && inviteCode()) {
      fixerParInvitationDirecte(false);
      const fidLien = await familleDuCode(inviteCode()).catch(() => null);
      const inv = fidLien && invitations.find((i) => i.fid === fidLien);
      if (inv) {
        try {
          await acceptInvitation(inv, savedPrenom());
          saveFamilyId(inv.fid);
          forgetInviteCode();
          await enterApp();
          return;
        } catch (err) { console.error('Invitation directe', err); }
      }
    }
    if (invitations.length && !skipInvites) { showInvitations(invitations); return; }
    const active = memberships.filter((m) => m.status !== 'pending');
    if (!active.length) {
      const pending = memberships.find((m) => m.status === 'pending');
      if (pending) showPending(pending.fid);
      else showJoin(false);
      return;
    }
    // Lien ou QR code d'invitation ouvert par un proche qui a déjà sa famille (Tanguy, 18/11) : avant, il était
    // oublié sans un mot. Déjà dans cette famille : l'appli s'y ouvre. Demande déjà faite ou invitation par e-mail
    // laissée pour plus tard : rien de plus. Sinon : « Rejoindre la famille de X » (Rejoindre / Plus tard).
    let choisie = saved;
    const lien = inviteCode();
    if (lien) {
      const fidLien = await familleDuCode(lien);
      if (fidLien && active.some((m) => m.fid === fidLien)) choisie = fidLien;
      else if (fidLien && memberships.some((m) => m.fid === fidLien)) fixerDemandeEnvoyee({ fid: fidLien, pour: invitePour(), deja: true });
      else if (!fidLien || !invitationsLues.some((inv) => inv.fid === fidLien)) {
        showJoin(true, { lienInconnu: fidLien === null });
        return;
      }
      forgetInviteCode();
    }
    const chosen = active.find((m) => m.fid === choisie) || active[0];
    saveFamilyId(chosen.fid);
    lectureSession = loadMembership();
    fixerMyFamilies(await Promise.all(active.map(async (m) => ({ fid: m.fid, name: await familyName(m.fid) || 'Famille' }))));
    renderFamilySwitch(chosen.fid);
  } catch (err) {
    console.error('Familles illisibles', err);
  }
  fixerSession(await (lectureSession || loadMembership()));
  if (!session) { showJoin(false); return; }
  // Mon numéro, s'il manque à ma fiche : écrit seulement s'il n'est celui d'aucun autre proche de la famille.
  if (await telALEntree()) return;
  forgetInviteCode();
  applyFamily();
  watchFamily();
  abonnerMembres();
  stopTabletBusy?.();
  fixerStopTabletBusy(watchTabletBusy(session.fid, (busy) => { fixerTabletInCall(busy); renderCallTile(); }));
  stopIncoming?.();
  fixerStopIncoming(watchIncomingCalls(session.fid, session.uid,
    (uid) => tabletMembers.some((m) => m.id === uid), appelsEntrants));
  const nudge = renderPushNudge();
  renderPauseNudge();
  // App Android aux notifications coupées : enablePush retire son jeton (le serveur prévient autrement).
  if (pushAllowed() || inNativeApp()) enablePush(session.fid, session.uid);
  renderNotifsNudge();
  warmUpCalls();
  startAgenda(session, setNotifReminders, visageCarre);
  startNotifs(session);
  const install = renderInstallCard();
  renderAccount();
  appliquerGenre();
  // L'accueil s'affiche une fois complet (état de la tablette, cartes, bouton « Installer l'app ») :
  // rien ne s'ajoute ensuite au-dessus des tuiles. 1,5 s au plus, même sans réseau.
  const ouverte = session;
  await Promise.race([Promise.all([membresServeur, nudge, install]), new Promise((ok) => setTimeout(ok, 1500))]);
  if (session !== ouverte) return;
  goHome();
  reprendreBrouillonMessage();
  renderOutbox();
  flushOutbox();
  annoncerDemande();
  // Arrivé par un lien (e-mail « Merci ! », mandat SEPA, « Rappeler », notification « Une photo ? ») : ce lien passe
  // d'abord. Le petit guide de bienvenue ne s'ouvre pas par-dessus (vrai iPhone, 03/12 : deux fenêtres l'une sur
  // l'autre sur un nouveau téléphone) ; il attend la prochaine ouverture de l'appli.
  let retourPaiement = false;
  try { retourPaiement = localStorage.getItem(ABO_OK_KEY) === '1'; } catch (e) { /* rien */ }
  const parLien = sharedPending || sepaOkPending || appelerPending || rappelerPending || reglagesPending
    || abonnementPending || envoyerPending || retourPaiement;
  if (!parLien && !document.querySelector('.dialog-back:not(.closing)')) accueilPremiereFois();
  if (sharedPending) { fixerSharedPending(false); openShared(); }
  if (sepaOkPending) {
    fixerSepaOkPending(false);
    try { history.replaceState(history.state, '', location.pathname); } catch (e) { /* rien */ }
    ecrireSepa(SEPA_ENVOYE_KEY, session.fid, Date.now());
    renderSepa();
    notice('C\'est noté : les prochains mois seront prélevés sur votre compte. Merci !');
  }
  chargerJetonNatif();
  if (appelerPending) { fixerAppelerPending(false); appelerDesQuePossible(); }
  else if (rappelerPending) { fixerRappelerPending(false); const sos = sosPending; fixerSosPending(null); offerCallBack(sos); }
  else if (reglagesPending) { fixerReglagesPending(false); ouvrirReglages('profil'); } // « Arrière-plan » est dans Mon profil
  else if (abonnementPending) { fixerAbonnementPending(false); ouvrirAbonnement(); }
  else if (envoyerPending) { fixerEnvoyerPending(false); if (!sansAbonnement()) openAdd('photo'); }
}

function annoncerDemande() {
  const demande = demandeEnvoyee;
  fixerDemandeEnvoyee(null);
  if (!demande || demande.fid === session?.fid) return;
  const famille = demande.pour ? `la famille ${deOuD(demande.pour)}${demande.pour}` : 'cette famille';
  notice(demande.deja
    ? `Vous avez déjà demandé à rejoindre ${famille} : un responsable doit accepter votre arrivée.`
    : `Demande envoyée pour rejoindre ${famille} : un responsable va accepter votre arrivée. Elle apparaîtra ici, avec vos autres familles.`);
}

function renderFamilySwitch(current) {
  const btn = $('family-switch');
  const actuelle = myFamilies.find((f) => f.fid === current);
  btn.textContent = actuelle?.fid === session?.fid && session.family.nomAChoisir ? 'Votre espace famille' : `Pour ${actuelle?.name || ''}`;
  // L'intitulé lu reprend le texte affiché (règle WCAG « label in name »).
  btn.setAttribute('aria-label', `${btn.textContent}, changer de famille`);
  btn.hidden = myFamilies.length < 2;
  $('family-title').hidden = myFamilies.length >= 2;
}

function renderAccount() {
  $('account-email').textContent = myEmail();
}

// Écran d'appel de l'app Android (#connexion=<jeton>) : connecté au compte du proche par le jeton
// du serveur, avant de choisir entre connexion et accueil. Le jeton ne reste pas dans l'adresse.
// Seulement dans l'écran d'appel de l'app Android (window.PapoteNatif) : ailleurs, un lien piégé connecterait la
// page au compte de quelqu'un d'autre sans qu'on le voie (audit sécurité du 11/11, L3). Le jeton est ignoré.
async function connexionAppAndroid() {
  const jeton = new URLSearchParams(location.hash.slice(1)).get('connexion');
  if (!jeton) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (!window.PapoteNatif) return;
  try {
    const b64 = jeton.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const uid = JSON.parse(atob(b64)).uid;
    const user = await currentUser();
    if (!user || user.uid !== uid) await signInWithCustomToken(auth, jeton);
  } catch (err) {
    console.error("Connexion de l'écran d'appel de l'app Android", err);
  }
}

async function start() {
  await connexionAppAndroid();
  const params = new URLSearchParams(location.search);
  fixerSharedPending(params.has('partage'));
  fixerRappelerPending(params.has('rappeler'));
  fixerSosPending(sosDe(params));
  fixerReglagesPending(params.has('reglages'));
  fixerAppelerPending(params.get('appeler') === 'video');
  fixerAbonnementPending(params.get('abonnement') === '1');
  fixerEnvoyerPending(params.get('envoyer') === 'photo');
  // Retour de la page du mandat SEPA : merci, et l'encart reste caché le temps que le serveur note le compte.
  fixerSepaOkPending(params.get('sepa') === 'ok');
  if (params.get('appel')) answerOnArrival(params.get('appel'));
  // Notification d'une autre famille (« veut rejoindre », « a rejoint ») : l'appli s'ouvre sur cette famille.
  if (params.get('famille')) saveFamilyId(params.get('famille'));
  // Ouvert par l'app Android Papote : ce téléphone sonnera par elle (voir push.js). Ces paramètres
  // ne sont crus que venant de l'app elle-même : un lien piégé ne fait rien.
  const parApp = launchFromAndroidApp(params);
  if (parApp && parApp.natif) rememberNativeToken(parApp.natif, parApp.notifsOff);
  // Rouvert par l'app Android : ?pause=1 tant que le réglage n'est pas fait (sinon absent).
  if (parApp && (parApp.natif || params.get('pause') || params.get('quitter'))) {
    try { sessionStorage.setItem('papote.app', '1'); } catch (e) { /* rien */ }
    // L'app Android sait se fermer (« Voulez-vous quitter Papote ? » puis « Quitter »).
    if (params.get('quitter')) try { sessionStorage.setItem('papote.quitter', '1'); } catch (e) { /* rien */ }
    // Clé de ce téléphone (app Android, Lien.java) : remise dans les liens papote://appel et papote://quitter,
    // sans elle l'app ne fait rien (un lien piégé d'une autre page ne peut ni appeler ni fermer, audit A2).
    if (params.get('cle')) try { sessionStorage.setItem('papote.cle', params.get('cle')); } catch (e) { /* rien */ }
    try { sessionStorage.setItem('papote.pause', params.get('pause') === '1' ? '1' : '0'); } catch (e) { /* rien */ }
  }
  // Arrivé par le lien ou le QR code d'invitation : le code est gardé le temps de se connecter.
  if (params.get('code')) rememberInviteCode(params.get('code'), params.get('pour'), params.get('de'));
  // Lien de l'e-mail d'invitation : l'adresse invitée arrive déjà remplie, il reste à toucher « Recevoir le lien »
  // (15 lettres de moins à taper et plus de faute de frappe, Tanguy, 29/11).
  const invite = (params.get('email') || '').trim().slice(0, 120);
  if (params.get('code') && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(invite)) fixerAdresseInvitee(invite);
  // Lien du site après une commande : le code est gardé jusqu'à ce que la famille existe.
  if (params.get('commande')) {
    try { localStorage.setItem('papote.codeCommande', params.get('commande')); } catch (e) { /* rien */ }
  }
  if (params.get('abonnement') === 'ok') {
    try { localStorage.setItem('papote.retourPaiement', '1'); } catch (e) { /* rien */ }
  }
  // Ancienne installation par le QR de la tablette (?tablette=…) : retirée le 12/11 (A29), le paramètre ne fait plus
  // rien. Un code gardé sur ce téléphone par une version d'avant est oublié.
  try { localStorage.removeItem('papote.codeTablette'); } catch (e) { /* rien */ }
  try {
    await finishRedirect();
  } catch (err) {
    console.error('Retour de connexion Google', err);
  }
  // Lien de connexion encore dans l'adresse alors qu'on est déjà connecté : page rechargée par le téléphone
  // (iPhone qui reprend l'onglet après l'arrière-plan, essai du 02/12). On entre, sans redemander l'adresse.
  // Adresse encore mémorisée ou non : le code du lien est déjà utilisé, le redonner afficherait « ne fonctionne plus ».
  if (isEmailLink() && isRealAccount(await currentUser().catch(() => null))) {
    history.replaceState(null, '', location.pathname);
  } else if (isEmailLink()) {
    // L'adresse voyage dans le lien (Tanguy, 03/12) : connexion directe, sur n'importe quel téléphone ou navigateur.
    // Seule exception : lien demandé depuis l'appli de l'écran d'accueil d'un iPhone, à copier pour l'appli.
    if (lienPourAppli() && adresseDuLien() && isIos() && !launchedFromHomeScreen()) { showLienPourAppli(true); return; }
    const adresse = adresseDuLien();
    try {
      const user = await completeEmailLink();
      if (!user) { showLienPourAppli(false); return; }
      fixerParInvitationDirecte(!!params.get('code'));
    } catch (err) {
      console.error(err);
      history.replaceState(null, '', location.pathname);
      showLogin(false);
      // L'adresse du lien est déjà remplie : il reste à toucher « Recevoir le lien ».
      if (adresse && !$('login-email').value) $('login-email').value = adresse;
      showLoginError('Ce lien ne fonctionne plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.');
      return;
    }
  } else if (params.toString()) {
    history.replaceState(null, '', location.pathname);
  }
  await enterApp();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

start();

