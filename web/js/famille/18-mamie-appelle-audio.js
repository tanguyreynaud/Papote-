// famille.js, chapitre 18 : Mamie appelle (audio)
import { db, doc, getDoc } from '../firebase.js';
import { fenetreEtapes, askConfirm, notice, fenetreSos, deOuD } from '../ui.js';
import { fermerListeOuverte } from '../listes.js';
import {
  startCall, answerIncoming, warmUpCalls, heureServeur, declineIncoming, reportCallIncident, MEDIA_APPEL, MEDIA_MICRO,
  MEDIA_CAMERA,
} from '../appel.js';
import { demanderMedia, autorisationManquante, messageNotifications } from '../autorisations.js';
import {
  pushSupported, pushAllowed, pushRefused, enablePush, closeCallNotification, inNativeApp, nativeNotificationsOff,
} from '../push.js';
import { $ } from './00-debut.js';
import { badgeDu, toast } from './01-invitations-de-l-accueil-une.js';
import { noticeAvecAide } from './04-besoin-d-aide-l-assistant.js';
import { renderPhoneCard } from './16-reglages.js';
import {
  etatNatif, appelDansApp, CALL_MESSAGES, END_MESSAGES, finDAppel, setCallStatus, regimeAppel, enterCallScreen,
  veillerAppel, noterReseauAppel, debutVisio, leaveCallScreen, cameraAllowed, autoriserMedia, fermerFlux,
  callErrorMessage, renderCallTile,
} from './17-appel-video.js';
import {
  sosDeLaTablette, sosFenetre, quandSos, offerVideoMessage, tuileLibre, paused, isIos, numeroTablette,
  lierOuvrirReglagePause,
} from './liens.js';
import {
  session, currentCall, fixerCurrentCall, fixerFermerAutorisationAppel, reponseAbandonnee, fixerReponseAbandonnee,
  fixerCallAbort, callStarting, fixerCallStarting, appelConfirme, fixerAppelConfirme, sosFen, tabletMembers,
  membresServeur,
} from './etat.js';

lierOuvrirReglagePause(ouvrirReglagePause);

// ---------- Mamie appelle (audio) ----------
// Photo de la tablette (ou initiale) et durée de l'appel, pour un écran comme un vrai téléphone.
function setCallFace(el, name) {
  const face = tabletMembers.map((m) => m.face).find(Boolean);
  el.replaceChildren();
  if (face) {
    const img = document.createElement('img');
    img.src = face;
    img.alt = '';
    el.appendChild(img);
  } else {
    el.textContent = (name || '?').trim().charAt(0).toUpperCase();
  }
}

let callTimer = null;
function startCallTimer() {
  stopCallTimer();
  const start = Date.now();
  veillerAppel();
  const show = () => {
    const s = Math.floor((Date.now() - start) / 1000);
    $('call-timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  show();
  callTimer = setInterval(show, 1000);
}
function stopCallTimer() {
  clearInterval(callTimer);
  callTimer = null;
  $('call-timer').textContent = '';
}
// Une sonnerie en plein écran tant que l'appel sonne pour moi ; « Répondre » ouvre un appel
// audio. Si un autre proche répond avant, la sonnerie s'arrête toute seule.
let incoming = null;   // appel qui sonne (données de la tablette)
let ringTone = null;   // { ctx, timer }

// iPhone : un son (Web Audio) ne peut démarrer qu'après un toucher dans la page. Le son est donc
// débloqué au premier toucher dans l'app, puis remis en veille ; la sonnerie le réveille ensuite.
let sonCtx = null;
function sonPartage() {
  try {
    sonCtx = sonCtx && sonCtx.state !== 'closed' ? sonCtx : new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) { sonCtx = null; }
  return sonCtx;
}
function debloquerSon() {
  const ctx = sonPartage();
  if (!ctx || ringTone) return;
  ctx.resume().then(() => { if (!ringTone) ctx.suspend(); }).catch(() => {});
}
document.addEventListener('pointerdown', () => { if (isIos()) debloquerSon(); }, { capture: true, passive: true });

function startRingTone() {
  if (ringTone) return;
  const ctx = sonPartage();
  ctx?.resume().catch(() => {});
  const beep = () => {
    try { navigator.vibrate?.([600, 300, 600]); } catch (e) { /* pas de vibreur */ }
    if (!ctx) return;
    [0, 0.45].forEach((at) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.25;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.3);
    });
  };
  beep();
  ringTone = { ctx, timer: setInterval(beep, 2000) };
}

function stopRingTone() {
  if (!ringTone) return;
  clearInterval(ringTone.timer);
  try { navigator.vibrate?.(0); } catch (e) { /* rien */ }
  ringTone.ctx?.suspend().catch(() => {});
  ringTone = null;
}

// Revue du 04/12 : une fenêtre déjà ouverte (une question, « Appareil photo / Galerie »…) restait AU-DESSUS de
// « Mamie vous appelle » et de l'écran d'appel : « Répondre » était couvert, impossible à toucher, même pour un SOS.
// Quand un appel arrive, ces fenêtres passent dessous (elles sont toujours là une fois l'appel fini) et une liste
// ouverte se referme. Les fenêtres ouvertes ensuite par l'appel lui-même (« Autoriser le micro ») restent au-dessus.
function fenetresSousAppel() {
  document.querySelectorAll('.dialog-back:not(.closing)').forEach((f) => f.classList.add('sous-appel'));
  fermerListeOuverte();
}
for (const id of ['incoming', 'call']) {
  new MutationObserver(() => {
    if ($('incoming').hidden && $('call').hidden) document.querySelectorAll('.dialog-back.sous-appel').forEach((f) => f.classList.remove('sous-appel'));
  }).observe($(id), { attributes: true, attributeFilter: ['hidden'] });
}

function showIncoming(call) {
  if (currentCall || callStarting) call = null; // déjà en communication
  if (call && incoming && incoming.id === call.id) return;
  if (call) fenetresSousAppel();
  incoming = call;
  // « Répondre » déjà touché sur la notification ou l'app Android : on décroche directement.
  if (call && answerPending === call.id) {
    answerPending = null;
    answerFromTablet();
    return;
  }
  // Dans l'app Android, le téléphone sonne déjà par elle : pas de deuxième sonnerie, et l'écran
  // « X vous appelle » de l'app seulement si on est dessus (sinon on répond depuis Android).
  const natif = inNativeApp();
  $('incoming').hidden = !call || (natif && document.visibilityState !== 'visible');
  if (!call) { stopRingTone(); return; }
  const caller = call.callerName || session.family.name;
  $('incoming-name').textContent = caller;
  // Bouton SOS de la tablette (calleeName « SOS » ou « SOS 2 ») : l'écran le dit, comme la notification
  // (« SOS : Mamie vous appelle »). Avant, app ouverte, rien ne le distinguait d'un appel ordinaire.
  $('incoming').querySelector('.incoming-kind').textContent = /^SOS\b/.test(call.calleeName || '') ? 'SOS' : 'Appel Papote';
  setCallFace($('incoming-face'), caller);
  warmUpCalls();
  if (!natif) startRingTone();
}

// microOuvert : le micro tout juste autorisé depuis la fenêtre Papote (2e essai).
async function answerFromTablet(microOuvert = null) {
  const call = incoming;
  if (!call) { if (microOuvert) fermerFlux(microOuvert); return; }
  showIncoming(null);
  closeCallNotification(call.id);
  if (appelDansApp(`/?appel=${call.id}&famille=${session.fid}`)) return;
  // Le micro est demandé tout de suite, pendant le toucher sur « Répondre » (sinon l'iPhone peut dire non sans rien afficher).
  const micro = microOuvert ? Promise.resolve(microOuvert) : demanderMedia(MEDIA_MICRO);
  micro.catch(() => {});
  let manque = null;
  fixerCallStarting(true);
  etatNatif('connexion', false);
  const caller = call.callerName || session.family.name;
  // Écran remis à neuf : un appel précédent passé en vidéo ne doit rien laisser derrière lui.
  $('call-video').disabled = false;
  $('call-remote').srcObject = null;
  $('call-local').srcObject = null;
  $('call').classList.add('audio');
  $('call-name').textContent = caller;
  setCallFace($('call-face'), caller);
  $('call').hidden = false;
  setCallStatus('Connexion…');
  fixerReponseAbandonnee(false);
  bloquerRaccrocher();
  try {
    fixerCurrentCall(await answerIncoming(session.fid, call.id, { uid: session.uid, name: session.member.name }, {
      audio: $('call-audio'),
      micro,
      onState: (state) => {
        // Liaison perdue puis revenue : « Reconnexion… », et la durée de l'appel continue (elle ne repart pas de zéro).
        if (state === 'reconnecting') { setCallStatus(CALL_MESSAGES.reconnecting()); return; }
        setCallStatus('');
        if (!callTimer) startCallTimer();
        etatNatif('en_cours', !!$('call-local').srcObject);
      },
      onRegime: regimeAppel,
      onReseau: noterReseauAppel,
      // Mamie répond à notre caméra : on passe à l'écran vidéo.
      onVideo: (track) => {
        $('call-remote').srcObject = new MediaStream([track]);
        $('call-remote').play().catch(() => {});
        $('call').classList.remove('audio', 'sonne');
        setCallStatus('');
        debutVisio();
      },
      onEnd: (reason) => {
        fixerCurrentCall(null);
        stopCallTimer();
        finDAppel(reason === 'failed' ? 'La connexion a été perdue' : 'Appel terminé');
        renderCallTile();
        setTimeout(() => { if (!currentCall) leaveCallScreen(); }, 2000);
      },
    }));
    // « Raccrocher » touché pendant « Connexion… » : l'appel pris est coupé aussitôt (sinon il continuait, micro
    // ouvert, écran fermé).
    if (reponseAbandonnee) {
      const pris = currentCall;
      fixerCurrentCall(null);
      pris.hangup();
    }
  } catch (err) {
    fixerCurrentCall(null);
    if (autorisationManquante(err)) {
      manque = err;
      leaveCallScreen();
    } else {
      if (!err || !['TakenError', 'EndedError'].includes(err.name)) reportCallIncident('reponse-audio', `${err && err.name}: ${err && err.message}`, call.id);
      finDAppel(err && err.name === 'TakenError' ? 'Un autre proche a déjà répondu.'
        : err && err.name === 'EndedError' ? (err.raccroche ? `${caller} a raccroché.` : `L'appel ${deOuD(caller)}${caller} ne sonne plus.`)
          : callErrorMessage(err));
      setTimeout(() => { if (!currentCall) leaveCallScreen(); }, 3000);
    }
  } finally {
    fixerCallStarting(false);
    renderCallTile();
  }
  if (!manque) return;
  // Micro pas autorisé : l'appel sonne encore chez Mamie. On le demande, puis on décroche ; si la personne
  // renonce, l'écran « vous appelle » revient tant que ça sonne.
  // Mamie raccroche pendant ce temps (le proche est parti dans les Réglages du téléphone) : la fenêtre se ferme,
  // un petit mot le dit, et rien ne sonne ni ne s'ouvre pour cet appel fini (revue du 03/12 : « Annuler » ramenait
  // « Mamie vous appelle » avec la sonnerie, « Autoriser » ouvrait l'écran d'appel sur « Un autre proche a déjà
  // répondu »).
  attenteMicro = { id: call.id, fermer: null };
  const attente = attenteMicro;
  const flux = await autoriserMedia(manque, MEDIA_MICRO, 'micro', null, (fermer) => { attente.fermer = fermer; }).catch(() => null);
  if (attenteMicro === attente) attenteMicro = null;
  if (currentCall || callStarting) { if (flux) fermerFlux(flux); return; }
  if (!appelsQuiSonnent.has(call.id)) {
    if (flux) fermerFlux(flux);
    toast(`L'appel ${deOuD(caller)}${caller} ne sonne plus.`, 4000);
    return;
  }
  if (flux) { incoming = call; await answerFromTablet(flux); return; }
  const age = call.createdAt && call.createdAt.toMillis ? heureServeur() - call.createdAt.toMillis() : 0;
  if (age < 60_000) showIncoming(call);
}
// Appels de Mamie qui sonnent encore pour moi (watchIncomingCalls), et la fenêtre « Autoriser le micro » ouverte pour
// l'un d'eux.
let appelsQuiSonnent = new Set();
let attenteMicro = null;
function appelsEntrants(list) {
  appelsQuiSonnent = new Set(list.map((c) => c.id));
  if (attenteMicro && !appelsQuiSonnent.has(attenteMicro.id)) attenteMicro.fermer?.();
  showIncoming(list[list.length - 1] || null);
}

$('incoming-answer').addEventListener('click', () => answerFromTablet());

// Ouvert par « Répondre » (?appel=<id>) : l'écran d'appel s'affiche tout de suite, avant même
// l'accueil, et l'appel est pris dès qu'il arrive. S'il ne sonne plus, on le dit.
let answerPending = null;
// « Raccrocher » est à la place de « Répondre » : il ne répond pas pendant 4 s après la réponse, pour qu'un
// double appui ne raccroche pas aussitôt (un SOS surtout ; décision Tanguy 4/11). Grisé le temps de l'attente.
let finBlocageRaccrocher = null;
function bloquerRaccrocher() {
  const b = $('call-hangup');
  b.disabled = true;
  clearTimeout(finBlocageRaccrocher);
  finBlocageRaccrocher = setTimeout(() => { b.disabled = false; }, 4000);
}
// Notification touchée trop tard (Mamie a raccroché, ou un autre proche a répondu) : on le dit dès que la famille est
// chargée, au lieu de laisser « Connexion… » 15 s devant un appel fini (passe du 03/12).
async function verifierAppelAttendu(cid) {
  for (let i = 0; i < 40 && answerPending === cid && !session; i++) await new Promise((ok) => setTimeout(ok, 250));
  if (answerPending !== cid || !session) return;
  let etat;
  try {
    const snap = await getDoc(doc(db, 'families', session.fid, 'calls', cid));
    etat = snap.exists() ? snap.data().state : 'absent';
  } catch (e) { return; } // pas de réseau : l'attente de 15 s décide, comme avant
  if (answerPending !== cid || etat === 'ringing' || currentCall || callStarting) return;
  answerPending = null;
  finDAppel(etat === 'accepted' ? 'Un autre proche a déjà répondu.' : "L'appel est terminé");
  setTimeout(() => { if (!currentCall && !callStarting) leaveCallScreen(); }, 2000);
}
function answerOnArrival(cid) {
  answerPending = cid;
  fenetresSousAppel();
  etatNatif('connexion', false);
  bloquerRaccrocher();
  if (incoming && incoming.id === cid) {
    answerPending = null;
    answerFromTablet();
    return;
  }
  $('call-video').disabled = true;
  $('call').classList.add('audio');
  // Ouvert avant l'accueil : la famille n'est peut-être pas encore chargée (photo et nom viennent après).
  const nom = (session && session.family && session.family.name) || '';
  $('call-name').textContent = nom;
  if (nom) setCallFace($('call-face'), nom);
  else $('call-face').replaceChildren();
  $('call').hidden = false;
  setCallStatus('Connexion…');
  verifierAppelAttendu(cid);
  setTimeout(() => {
    if (answerPending !== cid) return;
    answerPending = null;
    if (currentCall || callStarting) return;
    finDAppel("L'appel est terminé");
    setTimeout(() => { if (!currentCall && !callStarting) leaveCallScreen(); }, 2000);
  }, 15000);
}

// Appel audio de Mamie : « Passer en vidéo » allume la caméra, la tablette suit toute seule.
$('call-video').addEventListener('click', async () => {
  // Pas d'appel en cours : le bouton se grise plutôt que de ne rien faire (aucun bouton sans effet visible).
  if (!currentCall || !currentCall.enableVideo) { $('call-video').disabled = true; return; }
  // Comme un appel vidéo lancé depuis l'app : écran à l'horizontale (plein écran et verrouillage,
  // sinon l'écran d'appel tourné en CSS), même si la rotation automatique est bloquée.
  // La caméra est demandée pendant le toucher même.
  const demande = demanderMedia(MEDIA_CAMERA);
  demande.catch(() => {});
  enterCallScreen();
  $('call-video').disabled = true;
  try {
    let camera;
    try { camera = await demande; } catch (err) {
      if (!autorisationManquante(err)) throw err;
      // Pas autorisée : l'écran reprend son sens le temps de la fenêtre Papote, l'appel audio continue.
      $('call').classList.remove('force-landscape');
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* rien */ }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      // Mamie raccroche pendant la fenêtre : elle se ferme avec l'écran d'appel (leaveCallScreen), au lieu de rester
      // seule sur l'accueil à demander la caméra pour un appel fini (revue du 03/12).
      camera = await autoriserMedia(err, MEDIA_CAMERA, 'video', null, (fermer) => { fixerFermerAutorisationAppel(fermer); });
      fixerFermerAutorisationAppel(null);
      if (!camera || !currentCall || !currentCall.enableVideo) {
        if (camera) fermerFlux(camera);
        $('call-video').disabled = !currentCall;
        return;
      }
      enterCallScreen();
    }
    $('call-local').srcObject = await currentCall.enableVideo(camera);
    $('call-local').play().catch(() => {});
    etatNatif('en_cours', true);
    $('call').classList.remove('audio');
    if (!$('call-remote').srcObject) {
      $('call').classList.add('sonne');
      setCallStatus(`${session.family.name} va vous voir…`);
    }
  } catch (err) {
    console.error(err);
    reportCallIncident('camera-audio', `${err && err.name}: ${err && err.message}`);
    $('call-video').disabled = false;
    notice(err && ['NotReadableError', 'AbortError', 'NotFoundError'].includes(err.name) ? callErrorMessage(err) : "La caméra n'a pas pu s'allumer. Réessayez dans un instant.");
  }
});

// Notifications : sans elles, la tablette ne peut faire sonner le téléphone que si l'app est ouverte.
async function renderPushNudge() {
  badgeDu('push-nudge', !!session && !pushAllowed() && !pushRefused() && await pushSupported());
  // iPhone : une notification avec un seul son, pas une sonnerie qui dure comme sur Android.
  if (isIos()) $('push-nudge-text').textContent = 'Une notification vous prévient même app fermée, et si la tablette est débranchée';
}
let pushEnCours = false;
$('push-nudge').addEventListener('click', async () => {
  // Un seul appel à la fois (double appui) ; la carte pâlit pendant que le téléphone demande l'autorisation.
  if (pushEnCours) return;
  pushEnCours = true;
  $('push-nudge').setAttribute('aria-busy', 'true');
  // La carte disparaît dès l'autorisation donnée ; le jeton s'enregistre ensuite en arrière-plan.
  let ok = false;
  try {
    ok = await enablePush(session.fid, session.uid, () => {
      badgeDu('push-nudge', false);
      toast(`Notifications activées : ${session.family.name} pourra vous appeler`);
    });
  } finally {
    pushEnCours = false;
    $('push-nudge').removeAttribute('aria-busy');
  }
  renderPushNudge();
  renderPhoneCard();
  if (!ok && pushRefused()) {
    fenetreEtapes(messageNotifications(session.family.name));
  }
});
// App Android : tant qu'Android peut la mettre en pause (?pause=1), elle risque de ne plus sonner
// si on ne l'ouvre pas pendant quelques mois. La carte ouvre le bon réglage par l'app elle-même.
function renderPauseNudge() {
  let pausable = false;
  try { pausable = sessionStorage.getItem('papote.pause') === '1'; } catch (e) { /* rien */ }
  badgeDu('pause-nudge', !!session && pausable);
}
// depuis=reglages : une fois réglé, l'app rouvre Réglages avec ?pause=0 (interrupteur activé).
function ouvrirReglagePause(depuis) {
  // Double appui : le réglage d'Android ne s'ouvre qu'une fois (le temps qu'il s'ouvre).
  if (Date.now() - (ouvrirReglagePause.le || 0) < 3000) return;
  ouvrirReglagePause.le = Date.now();
  try { sessionStorage.removeItem('papote.pause'); } catch (e) { /* rien */ }
  renderPauseNudge();
  location.href = `intent://sans-pause?depuis=${depuis}#Intent;scheme=papote;package=fr.mapapote.famille;end`;
}
$('pause-nudge').addEventListener('click', () => ouvrirReglagePause('accueil'));
// App Android aux notifications bloquées (?notifs=0) : elle ne peut pas sonner. La carte indigo
// (un lien intent://notifications, voir telephone/ReglageNotifs) ouvre leur réglage dans Android.
function renderNotifsNudge() {
  let ouvertParApp = false;
  try { ouvertParApp = sessionStorage.getItem('papote.app') === '1'; } catch (e) { /* rien */ }
  badgeDu('notifs-nudge', !!session && ouvertParApp && nativeNotificationsOff());
}
// Elle reste là tant qu'Android n'a pas rouvert l'app avec les notifications permises ; l'appui la fait pâlir
// 3 secondes, le temps qu'Android ouvre son réglage, et un 2e appui pendant ce temps n'ouvre rien de plus.
$('notifs-nudge').addEventListener('click', (e) => {
  const carte = $('notifs-nudge');
  if (carte.getAttribute('aria-busy') === 'true') { e.preventDefault(); return; }
  carte.setAttribute('aria-busy', 'true');
  setTimeout(() => carte.removeAttribute('aria-busy'), 3000);
});
// « Plus tard » : la sonnerie s'arrête ici, les autres proches peuvent encore répondre.
// « Refuser » : l'appel s'arrête tout de suite, la tablette affiche que vous n'avez pas pu répondre.
$('incoming-decline').addEventListener('click', () => {
  const call = incoming;
  showIncoming(null);
  if (call) {
    closeCallNotification(call.id);
    declineIncoming(session.fid, call.id);
  }
});


$('tile-call').addEventListener('click', async () => {
  if (currentCall || callStarting) return;
  // Pas encore dans une famille (« Vos informations » encore affiché, vrai iPhone 03/12) : sans ce garde-fou, la
  // confirmation plantait et le bouton restait mort jusqu'au rechargement.
  if (!session) return;
  if (paused()) return;
  fixerCallStarting(true);
  // Pas d'appel par erreur : on confirme avant de faire sonner la tablette.
  const dejaConfirme = appelConfirme;
  fixerAppelConfirme(false);
  if (!dejaConfirme && !await askConfirm(`Appeler ${session.family.name} en vidéo ?`, 'Appeler')) { fixerCallStarting(false); return; }
  if (appelDansApp(`/?appeler=video&famille=${session.fid}`)) { fixerCallStarting(false); return; }
  // Caméra et micro demandés tout de suite, pendant le toucher sur « Appeler » (Tanguy, 2/12) : le téléphone affiche
  // sa fenêtre « Autoriser ». Demandés plus tard (après la lecture de la base), l'iPhone répondait non sans rien montrer.
  const demande = demanderMedia(MEDIA_APPEL);
  demande.catch(() => {});
  const abort = new AbortController();
  fixerCallAbort(abort);
  // Écran crème (photo, nom, état) de la préparation jusqu'à ce que Mamie apparaisse, et à la fin :
  // jamais d'écran noir avec une ligne de texte. Il s'affiche AVANT le plein écran et la rotation
  // (1,5 s d'écran noir couché sinon, relecture du 28/10).
  const ecranPreparation = () => {
    etatNatif('connexion', true);
    $('call-remote').srcObject = null;
    $('call-local').srcObject = null;
    $('call').classList.remove('audio');
    $('call').classList.add('sonne');
    setCallFace($('call-face'), session.family.name);
    $('call-name').textContent = session.family.name;
    $('call').hidden = false;
    setCallStatus('Préparation de la caméra…');
  };
  ecranPreparation();
  const allowed = await cameraAllowed();
  if (abort.signal.aborted) { demande.then(fermerFlux, () => {}); fixerCallStarting(false); leaveCallScreen(); return; }
  if (allowed) enterCallScreen();
  try {
    let camera;
    try { camera = await demande; } catch (err) {
      if (!autorisationManquante(err) || abort.signal.aborted) throw err;
      // Pas encore autorisé, ou bloqué : la fenêtre Papote à la place de l'écran d'appel ; autorisé, l'appel repart.
      leaveCallScreen();
      camera = await autoriserMedia(err, MEDIA_APPEL, 'appel');
      if (!camera || abort.signal.aborted) {
        if (camera) fermerFlux(camera);
        fixerCallAbort(null);
        return;
      }
      ecranPreparation();
    }
    fixerCurrentCall(await startCall(session.fid, { uid: session.uid, name: session.member.name }, {
      camera,
      signal: abort.signal,
      local: $('call-local'),
      remote: $('call-remote'),
      onRegime: regimeAppel,
      onReseau: noterReseauAppel,
      onState: (state) => {
        if (!allowed && state === 'ringing') enterCallScreen();
        etatNatif(state === 'connected' || state === 'reconnecting' ? 'en_cours' : state === 'ringing' ? 'sonne' : 'connexion', true);
        // L'écran crème reste jusqu'à la première image de Mamie (voir « playing » plus bas) : pas d'écran noir.
        // « Reconnexion… » s'écrit par-dessus la dernière image, sans revenir à l'écran crème.
        if (state !== 'connected' && state !== 'reconnecting' && !$('call').classList.contains('audio')) $('call').classList.add('sonne');
        setCallStatus((CALL_MESSAGES[state] || CALL_MESSAGES.connected)());
      },
      onEnd: (reason) => {
        fixerCurrentCall(null);
        fixerCallAbort(null);
        finDAppel(END_MESSAGES[reason] || 'Appel terminé');
        setTimeout(() => {
          if (currentCall) return;
          leaveCallScreen();
          tuileLibre();
          if (reason === 'missed' || reason === 'declined') offerVideoMessage(reason);
        }, 2000);
      },
    }));
  } catch (err) {
    fixerCurrentCall(null);
    fixerCallAbort(null);
    if (abort.signal.aborted || (err && err.name === 'AbortError')) {
      leaveCallScreen();
      return;
    }
    // Tablette déjà en communication : un cas prévu, dit à l'écran, pas une panne.
    if (!err || err.name !== 'BusyError') {
      console.error(err);
      reportCallIncident('depart-video', `${err && err.name}: ${err && err.message}`);
    }
    // Tablette occupée : dit sur l'écran d'appel, qui se ferme seul. Vrai échec : l'écran se ferme et le message reste,
    // avec « Besoin d'aide ? » (Tanguy, 20/11 : l'aide là où l'on bloque).
    if (err && err.name === 'BusyError') {
      finDAppel(callErrorMessage(err));
      setTimeout(() => { if (!currentCall) leaveCallScreen(); }, 4000);
    } else {
      leaveCallScreen();
      noticeAvecAide(callErrorMessage(err));
    }
  } finally {
    fixerCallStarting(false);
  }
});

// « Rappeler » depuis la notification d'appel manqué : un appel téléphonique dès que la tablette a un
// numéro (Tanguy, 2/11 : rappeler, c'est appeler, pas lancer une visio), sinon l'appel vidéo comme avec
// la tuile. Une confirmation d'abord : elle sert aussi de geste pour le téléphone, la caméra et le plein écran.
// SOS resté sans réponse (?rappeler=1&sos=1&quand=<ms>, notification « <Prénom> a appuyé sur SOS ») : la fenêtre le
// dit, avec l'heure, et « Rappeler <Prénom> » (Tanguy, 20/11 : avant, toucher la notification menait juste à l'accueil).
// Une seule fenêtre à la fois (notification touchée deux fois, ou app ouverte puis prévenue par le service worker) :
// jamais deux fenêtres, jamais deux appels.
let rappelOuvert = false;
async function offerCallBack(sos = null) {
  try { history.replaceState(history.state, '', location.pathname); } catch (e) { /* rien */ }
  if (!session || currentCall || callStarting || rappelOuvert || sosFen) return;
  rappelOuvert = true;
  try {
    if (sos) {
      // App ouverte par la notification : la fiche de la tablette (son SOS en direct) arrive d'abord, 4 s au plus.
      await Promise.race([membresServeur, new Promise((r) => { setTimeout(r, 4000); })]);
      if (!session || currentCall || callStarting || sosFen) return;
      // SOS suivi par la tablette (members/{uid}.sos) : la même fenêtre, avec « Je m'en occupe » s'il court encore,
      // ou comment il s'est terminé.
      const suivi = sosDeLaTablette();
      if (suivi) { await sosFenetre(suivi, { notif: true }); return; }
      if (!await fenetreSos(session.family.name, quandSos(sos.quand))) return;
      await rappelerTablette();
      return;
    }
    if (numeroTablette() && !$('tile-phone').classList.contains('tile-off')) {
      if (!await askConfirm(`Rappeler ${session.family.name} par téléphone ?`, 'Appeler')) return;
      $('tile-phone').click();
      return;
    }
    // Tablette hors ligne ou déjà en appel : on le dit, au lieu de ne rien faire (revue du 04/12).
    if ($('tile-call').disabled) { notice(`La tablette ${deOuD(session.family.name)}${session.family.name} ne peut pas recevoir d'appel pour le moment.`); return; }
    if (!await askConfirm(`Rappeler ${session.family.name} en vidéo ?`, 'Appeler')) return;
    fixerAppelConfirme(true);
    $('tile-call').click();
  } finally {
    rappelOuvert = false;
  }
}
// « Rappeler <Prénom> » d'une fenêtre SOS (déjà confirmé par ce toucher) : téléphone si la tablette a un numéro, sinon
// vidéo. Le choix se fait après l'appui : la fiche de la tablette a eu le temps d'arriver.
async function rappelerTablette() {
  if (!session || currentCall || callStarting) return;
  const nom = session.family.name;
  if (numeroTablette() && !$('tile-phone').classList.contains('tile-off')) { $('tile-phone').click(); return; }
  for (let i = 0; i < 60 && $('tile-call').disabled; i++) await new Promise((r) => { setTimeout(r, 250); });
  if ($('tile-call').disabled) { notice(`La tablette ${deOuD(nom)}${nom} ne peut pas recevoir d'appel pour le moment.`); return; }
  if (currentCall || callStarting) return;
  fixerAppelConfirme(true);
  $('tile-call').click();
}


export {
  appelsEntrants, answerOnArrival, renderPushNudge, renderPauseNudge, renderNotifsNudge, rappelOuvert, offerCallBack,
  rappelerTablette,
};
