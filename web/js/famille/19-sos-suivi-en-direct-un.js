// famille.js, chapitre 19 : SOS suivi en direct (un seul message de fin par SOS, Tanguy 20/11)
import { arrayUnion, arrayRemove } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import { db, doc, updateDoc, deleteDoc, saveFamilyId } from '../firebase.js';
import { askConfirm, notice, chooseAction, fenetreSosSuivie, glisserDebut, heureFr, deOuD } from '../ui.js';
import { setNotifMembers } from '../notifs.js';
import { $ } from './00-debut.js';
import { toast } from './01-invitations-de-l-accueil-une.js';
import { sansAbonnement } from './03-navigation-l-accueil-et-une.js';
import { amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { openAdd, filmer } from './10-ajouter-une-photo-ou-une.js';
import { avatar, renderFace, renderTabletFace } from './14-support.js';
import { finNatif, setCallStatus, debutVisio, leaveCallScreen, renderCallTile } from './17-appel-video.js';
import { answerOnArrival, rappelOuvert, offerCallBack, rappelerTablette } from './18-mamie-appelle-audio.js';
import {
  renderRequests, ouvrirAbonnement, carteReglages, renderWifi, renderRemote, renderTel, renderGenre, renderSosOrdre,
  renderMeteo, renderPreparee, renderActivity, telPropre, enterApp, lierSosDeLaTablette, lierSosFenetre, lierQuandSos,
  lierOfferVideoMessage, lierHangupCall, lierTuileLibre,
} from './liens.js';
import {
  session, faces, fixerFaces, fixerMyFace, currentCall, fixerTabletCanCall, fixerTabletInCall, fixerReponseAbandonnee,
  callAbort, fixerCallAbort, callStarting, fixerAppelConfirme, sosFen, fixerSosFen, tabletMembers, fixerTabletMembers,
  myFamilies, fixerRappelerPending, fixerSosPending, fixerReglagesPending, fixerEnvoyerPending,
  fixerAbonnementPending,
} from './etat.js';

lierSosDeLaTablette(sosDeLaTablette);
lierSosFenetre(sosFenetre);
lierQuandSos(quandSos);
lierOfferVideoMessage(offerVideoMessage);
lierHangupCall(hangupCall);
lierTuileLibre(tuileLibre);

// ---------- SOS suivi en direct (un seul message de fin par SOS, Tanguy 20/11) ----------
// La tablette signale son SOS sur sa fiche : members/{uid}.sos = { debut (ms), fin, uid, nom }, fin vide tant qu'il
// court, puis 'repondu' (quelqu'un au téléphone), 'arrete' (arrêté sur la tablette) ou 'pris' (« Je m'en occupe »).
// Lu par l'écoute des membres déjà ouverte (rien de plus à lire : carte SIM de 1 Go). Un SOS de moins de 30 min qui
// court ouvre la fenêtre « Mamie a appuyé sur SOS » avec « Rappeler » et « Je m'en occupe » ; une fois fini, la même
// fenêtre dit comment, avec OK seulement. « Je m'en occupe » passe par le serveur (functions/sos-pris.js,
// sosJeMenOccupe) : le premier proche gagne, les autres voient « Julie s'en occupe » (families/{fid}.sosPris, lu par
// l'écoute de la famille déjà ouverte). Une seule fenêtre, jamais deux demandes pour un double appui.
const SOS_SUIVI_MS = 30 * 60_000;
const SOS_VU_CLE = 'papote.sosVu';
let sosRetour = null; // réponse du serveur à « Je m'en occupe » : { debut, fin, uid, nom, message }
let sosDemande = null; // { debut, erreur } : demande en cours (erreur : '' tant qu'elle attend)

// Le SOS de la tablette s'il a moins de 30 min (horloge de la tablette : 2 min d'avance tolérées), sinon null.
function sosDeLaTablette() {
  const s = tabletMembers.map((m) => m.sos).filter((x) => x && Number.isSafeInteger(x.debut) && x.debut > 0)
    .sort((a, b) => b.debut - a.debut)[0];
  if (!s) return null;
  const age = Date.now() - s.debut;
  return age < SOS_SUIVI_MS && age > -2 * 60_000 ? s : null;
}
// Où en est ce SOS : { fin, uid, nom, message }. Un « Je m'en occupe » enregistré par le serveur (sosPris du même SOS)
// compte tout de suite, sans attendre que la tablette l'ait lu ; la réponse du serveur à mon toucher aussi.
function sosOuEnEst(s) {
  if (s.fin) return { fin: s.fin, uid: s.uid || '', nom: s.nom || '', message: '' };
  const p = session.family?.sosPris;
  if (p && p.debut === s.debut) {
    const message = sosRetour?.debut === s.debut ? sosRetour.message : '';
    return { fin: 'pris', uid: p.uid || '', nom: p.nom || '', message };
  }
  if (sosRetour?.debut === s.debut) return sosRetour;
  return { fin: '', uid: '', nom: '', message: '' };
}
function sosVuLire() {
  try { return JSON.parse(localStorage.getItem(SOS_VU_CLE) || 'null'); } catch (e) { return null; }
}
function sosVuNoter(v) {
  try { localStorage.setItem(SOS_VU_CLE, JSON.stringify(v)); } catch (e) { /* navigation privée : rien de gardé */ }
}
// Contenu de la fenêtre pour ce SOS : { cle (change seulement si l'affichage change), titre, texte, boutons }.
function sosContenu(s, notif) {
  const nom = session.family.name;
  const quand = quandSos(s.debut);
  const quandMin = quand ? quand.charAt(0).toLowerCase() + quand.slice(1) : '';
  const e = sosOuEnEst(s);
  if (e.fin) {
    const moi = e.fin === 'pris' && e.uid === session.uid;
    const titre = e.fin === 'repondu' ? `${nom} a eu quelqu'un au téléphone`
      : e.fin === 'arrete' ? `${nom} a arrêté le SOS`
        : e.fin === 'pris' ? (moi ? 'Vous vous en occupez' : `${e.nom || 'Un proche'} s'en occupe`)
          : 'Ce SOS est terminé';
    const detail = e.message || (e.fin === 'repondu' && e.nom ? `${e.nom} a répondu.` : moi ? 'C\'est noté.' : '');
    return {
      cle: `fin|${s.debut}|${e.fin}|${e.uid}|${e.nom}|${e.message}`,
      titre,
      texte: [detail, quandMin ? `SOS : ${quandMin}.` : ''].filter(Boolean).join(' '),
      boutons: [{ label: 'OK', value: false, cls: 'primary' }],
    };
  }
  const attente = sosDemande?.debut === s.debut && !sosDemande.erreur;
  const erreur = sosDemande?.debut === s.debut ? sosDemande.erreur : '';
  const suite = erreur || (notif ? 'Personne n\'a pu répondre.' : 'La tablette prévient la famille.');
  return {
    cle: `cours|${s.debut}|${attente}|${erreur}`,
    titre: `${nom} a appuyé sur SOS`,
    texte: quand ? `${quand}. ${suite}` : suite,
    boutons: [
      { label: `Rappeler ${nom}`, value: 'rappeler', cls: 'primary' },
      { label: attente ? 'Un instant…' : 'Je m\'en occupe', cls: `secondary sos-prendre${attente ? ' en-cours' : ''}`, action: (b) => sosPrendre(s, b) },
      { label: 'Plus tard', value: false, cls: 'secondary' },
    ].map((b) => ({ ...b, disabled: attente })),
  };
}
// « Je m'en occupe » : une seule demande (boutons coupés dès le toucher), la fenêtre dit la réponse.
async function sosPrendre(s, bouton) {
  if (sosDemande && !sosDemande.erreur) return;
  sosDemande = { debut: s.debut, erreur: '' };
  bouton.closest('.dialog-buttons')?.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  bouton.textContent = 'Un instant…';
  bouton.classList.add('en-cours');
  try {
    const r = (await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'sosJeMenOccupe')({ fid: session.fid, debut: s.debut })).data || {};
    if (r.ok) sosRetour = { debut: s.debut, fin: 'pris', uid: session.uid, nom: r.nom || '', message: '' };
    else if (r.raison === 'deja') sosRetour = { debut: s.debut, fin: 'pris', uid: r.uid || '', nom: r.nom || '', message: r.message || '' };
    else sosRetour = { debut: s.debut, fin: r.fin || 'termine', uid: r.uid || '', nom: r.nom || '', message: r.fin ? '' : (r.message || '') };
    sosDemande = null;
  } catch (e) {
    console.warn('« Je m\'en occupe » non enregistré', e);
    sosDemande = { debut: s.debut, erreur: 'Pas de réponse, vérifiez la connexion et réessayez.' };
  }
  sosMaj();
}
// La fenêtre ouverte suit le SOS (fiche de la tablette, sosPris, réponse du serveur) ; ne change que si l'affichage change.
function sosMaj() {
  if (!sosFen || !session) return;
  // Nouveau SOS pendant que la fenêtre du précédent est encore ouverte (« … a eu quelqu'un au téléphone » pas encore
  // fermé) : la fenêtre passe au nouveau, qui s'affiche (sinon il restait caché derrière l'ancien, jamais montré).
  const recent = sosDeLaTablette();
  if (recent && recent.debut > sosFen.debut) {
    sosFen.debut = recent.debut;
    sosFen.notif = false;
  }
  const s = tabletMembers.map((m) => m.sos).find((x) => x && x.debut === sosFen.debut) || sosFen.s;
  sosFen.s = s;
  const c = sosContenu(s, sosFen.notif);
  if (c.cle !== sosFen.cle) {
    sosFen.cle = c.cle;
    sosFen.maj(c);
  }
  if (c.cle.startsWith('fin|')) sosVuNoter({ fid: session.fid, debut: s.debut, fin: true });
}
// Ouvre la fenêtre du SOS ; « Rappeler » lance l'appel une fois la fenêtre fermée.
async function sosFenetre(s, { notif = false } = {}) {
  if (sosFen) return;
  const c = sosContenu(s, notif);
  fixerSosFen({ debut: s.debut, s, notif, cle: c.cle, ...fenetreSosSuivie(c) });
  sosVuNoter({ fid: session.fid, debut: s.debut, fin: c.cle.startsWith('fin|') });
  let choix = false;
  try { choix = await sosFen.fin; } finally { fixerSosFen(null); }
  if (choix === 'rappeler') await rappelerTablette();
}
// Appelée à chaque nouvelle fiche des membres ou de la famille : ouvre la fenêtre d'un SOS qui court et que ce
// téléphone n'a pas encore montré ; un SOS fermé par « Plus tard » qui se termine ensuite est dit une fois.
function sosSuivre() {
  if (!session || session.member?.role === 'tablette') return;
  if (sosFen) { sosMaj(); return; }
  const s = sosDeLaTablette();
  if (!s || currentCall || callStarting || rappelOuvert) return;
  const fini = !!sosOuEnEst(s).fin;
  const vu = sosVuLire();
  const dejaVu = vu && vu.fid === session.fid && vu.debut === s.debut;
  if ((!fini && !dejaVu) || (fini && dejaVu && !vu.fin)) sosFenetre(s);
}
// ?sos=1&quand=<ms> d'une adresse « Rappeler » : { quand } (0 si l'heure manque), ou null pour un appel manqué ordinaire.
function sosDe(params) {
  return params.get('sos') === '1' ? { quand: /^\d{1,15}$/.test(params.get('quand') || '') ? Number(params.get('quand')) : 0 } : null;
}
// « Aujourd'hui à 14:32 », « Hier à 09:05 », « Le lundi 17 novembre à 22:10 » ; '' sans heure.
function quandSos(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const hm = heureFr(d);
  const jour = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(new Date()) - jour(d)) / 86_400_000);
  if (ecart === 0) return `Aujourd'hui à ${hm}`;
  if (ecart === 1) return `Hier à ${hm}`;
  return `Le ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${hm}`;
}
// Écran d'appel de l'app Android (?appeler=video) : l'appel déjà confirmé dans Chrome part dès que la tablette
// est connue (la tuile reste grisée tant que sa fiche n'est pas arrivée).
async function appelerDesQuePossible() {
  for (let i = 0; i < 60 && $('tile-call').disabled; i++) await new Promise((r) => setTimeout(r, 250));
  if ($('tile-call').disabled) {
    notice(`La tablette ${deOuD(session.family.name)}${session.family.name} ne peut pas recevoir d'appel pour le moment.`);
    finNatif();
    return;
  }
  fixerAppelConfirme(true);
  $('tile-call').click();
}
// App déjà ouverte : le service worker la prévient au lieu de la rouvrir.
navigator.serviceWorker?.addEventListener('message', (e) => {
  const url = e.data && e.data.type === 'appel-ouvert' ? String(e.data.url || '') : '';
  // Notification d'une autre famille, l'appli déjà ouverte : on bascule dessus.
  const famille = url && new URL(url, location.origin).searchParams.get('famille');
  if (famille && session && famille !== session.fid && myFamilies.some((f) => f.fid === famille)) {
    fixerReglagesPending(url.includes('reglages'));
    fixerAbonnementPending(url.includes('abonnement=1'));
    fixerEnvoyerPending(url.includes('envoyer=photo'));
    fixerRappelerPending(url.includes('rappeler=1'));
    fixerSosPending(sosDe(new URL(url, location.origin).searchParams));
    saveFamilyId(famille);
    enterApp();
    return;
  }
  if (url.includes('rappeler=1') && session) offerCallBack(sosDe(new URL(url, location.origin).searchParams));
  if (url.includes('abonnement=1') && session) ouvrirAbonnement();
  if (url.includes('envoyer=photo') && session && !sansAbonnement()) openAdd('photo');
  const cid = url && new URL(url, location.origin).searchParams.get('appel');
  if (cid && session) answerOnArrival(cid);
});

// Mamie n'a pas répondu : proposer de lui laisser un petit message vidéo à la place.
async function offerVideoMessage(reason) {
  const name = session.family.name;
  const quoi = reason === 'declined' ? 'ne peut pas répondre pour le moment' : "n'a pas répondu";
  if (!await askConfirm(`${name} ${quoi}. Lui laisser un message vidéo ?`, 'Filmer')) return;
  // La feuille d'envoi s'ouvre là où l'on était (l'accueil) : « Fermer » y ramène, au lieu d'une page Vidéos
  // jamais demandée (banc utilisateurs du 19/11).
  // Le titre dit pour qui et pourquoi : « Envoyer une vidéo » tout court faisait croire à une erreur d'écran juste
  // après l'appel (tests du 21/11 : Léa, Thomas).
  openAdd('video', `Message vidéo pour ${name}`);
  // Comme le bouton « Filmer » : la caméra dans Papote, qui demande l'autorisation et dit clairement s'il en manque une
  // (avant le 04/12 : l'appareil photo du téléphone, ouvert sans rien vérifier).
  if (!$('sheet-post').hidden) filmer();
}

// Raccrocher, même pendant le démarrage : l'appel est annulé, la caméra s'éteint.
function hangupCall() {
  const abort = callAbort;
  fixerCallAbort(null);
  if (abort) abort.abort();
  if (currentCall) currentCall.hangup();
}

// L'app fermée : on raccroche. Passer en arrière-plan ne coupe pas l'appel.
window.addEventListener('pagehide', hangupCall);

// C'est moi qui raccroche : l'écran se ferme tout de suite (pas de « Appel terminé » à attendre).
$('call-hangup').addEventListener('click', () => {
  // Réponse à Mamie encore en route (pas d'appel à annuler) : elle sera raccrochée dès qu'elle est prise.
  if (callStarting && !currentCall && !callAbort) fixerReponseAbandonnee(true);
  hangupCall();
  leaveCallScreen();
  tuileLibre();
});
// Appel fini de notre côté : la tuile redevient « Appel vidéo » tout de suite, sans attendre que la
// tablette se dise libre (« Déjà en appel » restait affiché plusieurs secondes, relecture du 28/10).
function tuileLibre() {
  fixerTabletInCall(false);
  renderCallTile();
}

// La première image de Mamie est là : on quitte l'écran crème pour la vidéo (jamais avant, sinon écran noir).
const premiereImage = () => {
  const call = $('call');
  if (!call.hidden && !call.classList.contains('audio') && !$('call-hangup').hidden && $('call-remote').videoWidth) {
    call.classList.remove('sonne');
    setCallStatus('');
    debutVisio();
  }
};
$('call-remote').addEventListener('playing', premiereImage);
$('call-remote').addEventListener('resize', premiereImage);

// Cadrage de l'image du proche : un juste milieu entre l'image entière et le plein écran (Tanguy, 28/10 :
// « le haut et le bas comptent peu »). On l'agrandit jusqu'à couper au plus 25 % de sa hauteur (ou de
// sa largeur), coupés surtout en bas pour garder le visage ; la même vidéo floutée remplit ce qui reste.
// Si l'écran et l'image ont presque la même forme, elle remplit tout l'écran (.remplit).
const COUPE_MAX = 0.25;
const cadrerImage = () => {
  const video = $('call-remote');
  const fond = $('call-remote-fond');
  if (fond.srcObject !== video.srcObject) {
    fond.srcObject = video.srcObject;
    if (fond.srcObject) fond.play().catch(() => {});
  }
  const call = $('call');
  const W = call.clientWidth;
  const H = call.clientHeight;
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h || !W || !H) return;
  const entiere = Math.min(W / w, H / h);
  const remplie = Math.max(W / w, H / h);
  const echelle = Math.min(remplie, entiere / (1 - COUPE_MAX));
  const remplit = echelle >= remplie - 1e-6;
  video.classList.toggle('remplit', remplit);
  if (remplit) {
    video.style.removeProperty('width');
    video.style.removeProperty('height');
    video.style.removeProperty('left');
    video.style.removeProperty('top');
    return;
  }
  const largeur = w * echelle;
  const hauteur = h * echelle;
  video.style.width = `${largeur}px`;
  video.style.height = `${hauteur}px`;
  video.style.left = `${(W - largeur) / 2}px`;
  // Ce qui dépasse en hauteur est coupé pour un tiers en haut et deux tiers en bas.
  video.style.top = `${hauteur > H ? (H - hauteur) / 3 : (H - hauteur) / 2}px`;
};
for (const evenement of ['playing', 'resize', 'emptied']) $('call-remote').addEventListener(evenement, cadrerImage);
window.addEventListener('resize', cadrerImage);

let allMembers = [];

// 30 proches au plus par famille (la tablette ne compte pas) : vérifié aussi par les règles.
const MAX_PROCHES = 30;
let familyFull = false;

// Réglages d'un proche qui n'a pas installé la tablette : dire qui peut la régler.
function renderTabletOwnerNote() {
  if (!session) return;
  const owner = allMembers.find((m) => m.id === session.family.createdBy);
  // Abonnement et réglages de la tablette : tout responsable (propriétaire et responsables nommés).
  $('tablet-owner-note').hidden = amFamilyAdmin();
  $('tablet-owner-text').textContent = owner?.name
    ? `Ils se changent depuis le téléphone d'un responsable : ${owner.name}.`
    : "Ils se changent depuis le téléphone d'un responsable de la famille.";
}

// Qui la tablette peut appeler (Tanguy 17/11 : « 1 téléphone reçoit les appels » restait affiché après l'ajout d'un
// numéro). La tablette appelle toujours par sa carte SIM, et seulement les portables français (06, 07) enregistrés sur
// les fiches (members/{uid}.telephone, relus par la tablette). Les notifications (recoitAppels, posé par le serveur
// quand le téléphone a un jeton) sont autre chose : comptées à part. Suit la liste des membres en direct.
function renderTelephonesAppels(members) {
  const proches = members.filter((m) => m.role === 'famille');
  const el = $('appels-telephones');
  el.hidden = !tabletMembers.length || !proches.length;
  const n = proches.filter((m) => telPropre(m.telephone)).length;
  const sans = proches.length - n;
  const notifs = proches.filter((m) => m.recoitAppels === true).length;
  const pluriel = (k, un, plusieurs) => (k > 1 ? plusieurs : un);
  el.textContent = [
    n ? `La tablette peut appeler ${n} proche${pluriel(n, '', 's')} : ${pluriel(n, 'celui', 'ceux')} dont le numéro de portable est enregistré.`
      : 'La tablette ne peut encore appeler personne : chacun ajoute son numéro de portable dans Réglages, « Mon profil ».',
    n && sans ? `${sans} proche${pluriel(sans, " n'a", "s n'ont")} pas encore de numéro.` : '',
    proches.some((m) => typeof m.recoitAppels === 'boolean')
      ? `Notifications de Papote activées sur ${notifs} téléphone${pluriel(notifs, '', 's')}.` : '',
  ].filter(Boolean).join(' ');
  // Une seule liste d'ordre (Tanguy, 30/11) : « Appeler » et le SOS suivent le même ordre, réglé dans les Réglages ;
  // ce lien y mène depuis la liste de la famille (6 proches sur 9 le cherchaient ici, banc du 30/11).
  // Un vrai petit bouton, pour les responsables seulement (la carte leur est réservée).
  if (n && amFamilyAdmin()) {
    const lien = document.createElement('button');
    lien.type = 'button'; lien.className = 'secondary small-btn ordre-appel-btn'; lien.textContent = 'Gérer l\'ordre d\'appel';
    // Un seul toucher : la carte s'ouvre directement sur la liste à ranger (pas seulement la ligne à retoucher).
    lien.addEventListener('click', () => {
      carteReglages('sos-ordre-card')();
      const carte = $('sos-ordre-card');
      if (!carte.hidden && !carte.classList.contains('editing')) carte.querySelector('.setting-modify').click();
    });
    el.append(lien);
  }
}

function renderMembers(all) {
  allMembers = all;
  // Ma fiche telle que la base la donne (numéro ajouté par l'admin ou depuis un autre téléphone, photo, prénom) :
  // Profil, tuile « Appeler » et carte « Enregistrez le numéro » suivent sans actualiser.
  const moi = all.find((m) => m.id === session.uid);
  if (moi && session.member) {
    const { id, ...fiche } = moi;
    session.member = fiche;
    renderTel();
    $('my-name-value').textContent = fiche.name || '';
    renderGenre();
  }
  renderTabletOwnerNote();
  // Les demandes en attente sont à part : seuls les responsables les voient et les acceptent.
  const pending = all.filter((m) => m.status === 'pending');
  const members = all.filter((m) => m.status !== 'pending');
  familyFull = members.filter((m) => m.role === 'famille').length >= MAX_PROCHES;
  $('family-full').hidden = !familyFull || !pending.length;
  $('invite-full').hidden = !familyFull;
  $('invite-email-card').classList.toggle('disabled-card', familyFull);
  // Vraiment désactivés (pas seulement estompés) : rien à toucher, et le bouton n'est plus pris pour un bouton illisible.
  $('invite-email').disabled = familyFull;
  $('form-invite').querySelector('button[type=submit]').disabled = familyFull;
  renderRequests(pending);
  fixerTabletMembers(members.filter((m) => m.role === 'tablette'));
  renderPreparee();
  renderTabletFace();
  renderMeteo();
  renderWifi();
  fixerFaces(Object.fromEntries(members.filter((m) => m.face).map((m) => [m.id, m.face])));
  fixerMyFace(faces[session.uid] || null);
  renderFace();
  setNotifMembers(members);
  renderTelephonesAppels(members);
  renderSosOrdre();
  sosSuivre();
  renderActivity();
  renderRemote();
  // Le bouton d'appel n'apparaît que si une tablette sait recevoir les appels (Android 5 et plus).
  const canCall = members.some((m) => m.role === 'tablette' && m.canCall);
  fixerTabletCanCall(canCall && !!navigator.mediaDevices);
  renderCallTile();
  const list = $('members');
  const glisser = glisserDebut(list);
  list.replaceChildren();
  // La tablette n'est pas un membre (Tanguy, 30/11 : sa ligne perturbait, et son numéro sous la liste aussi) : seuls
  // les proches sont listés. Son numéro reste sur l'accueil (tuile « Appeler », carte « Enregistrez le numéro »).
  for (const m of members) {
    if (m.role === 'tablette') continue;
    const li = document.createElement('li');
    li.className = 'member-row';
    if (m.face) li.append(avatar(m.face));
    else {
      const empty = document.createElement('span');
      empty.className = 'avatar avatar-empty';
      empty.innerHTML = '<svg><use href="#i-user"/></svg>';
      li.append(empty);
    }
    const name = document.createElement('span');
    name.className = 'member-name';
    name.textContent = m.name;
    if (m.id === session.uid) { const v = document.createElement('span'); v.className = 'member-vous'; v.textContent = 'vous'; name.append(' ', v); }
    li.append(name);
    if (m.role === 'famille') {
      const f = session.family;
      const isCreator = f.createdBy === m.id;
      const isAdmin = isCreator || (f.admins || []).includes(m.id);
      if (isAdmin) {
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'Responsable';
        name.append(badge);
      }
      // L'adresse de chaque proche, pour les responsables seulement (A43) : deux fiches au même prénom (entré avec
      // deux adresses), on voit laquelle retirer.
      if (amFamilyAdmin() && m.email) {
        const mail = document.createElement('span');
        mail.className = 'member-email';
        mail.textContent = m.email;
        name.append(mail);
      }
      // Les responsables gèrent les autres membres. Le créateur reste toujours responsable et ne peut
      // pas être retiré (règles Firestore) : pas de « ⋮ » pour lui.
      if (amFamilyAdmin() && m.id !== session.uid && !isCreator) {
        // Un bouton « ⋮ » ouvre les actions possibles, chacune confirmée avant d'agir.
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'icon-btn member-more';
        more.setAttribute('aria-label', `Actions pour ${m.name}`);
        more.textContent = '⋮';
        more.addEventListener('click', async () => {
          const options = [];
          options.push({ label: isAdmin ? 'Retirer le rôle de responsable' : 'Rendre responsable', value: 'admin', icone: 'bouclier' });
          options.push({ label: 'Retirer de la famille', value: 'remove', danger: true, icone: 'sortie' });
          const choix = await chooseAction(m.name, options, { photo: faces[m.id] || '', sous: m.email || '' });
          if (choix === 'admin') {
            const msg = isAdmin
              ? `Retirer le rôle de responsable à ${m.name} ? Cette personne ne pourra plus accepter de membres, changer les réglages ni gérer l'abonnement.`
              : `Rendre ${m.name} responsable ? Cette personne pourra accepter des membres, changer les réglages de la tablette et gérer l'abonnement.`;
            if (await askConfirm(msg, isAdmin ? 'Retirer le rôle' : 'Rendre responsable')) setFamilyAdmin(m.id, !isAdmin);
          } else if (choix === 'remove') {
            removeMember(m);
          }
        });
        li.append(more);
      }
    }
    li.dataset.uid = m.id;
    list.append(li);
  }
  glisser();
}

// Une ligne de la liste des membres touchée (audit des touchers, 17/11 : rien ne se passait) : les actions du « ⋮ »
// s'il y en a ; soi-même : où changer ses informations ; sinon un mot.
$('members').addEventListener('click', (e) => {
  const li = e.target.closest('li.member-row');
  if (!li || e.target.closest('a, button')) return;
  const more = li.querySelector('.member-more');
  if (more) { more.click(); return; }
  const m = allMembers.find((x) => x.id === li.dataset.uid);
  if (!m) return;
  if (m.id === session.uid) { toast('C\'est vous. Votre prénom, votre photo, votre numéro et « Quitter cette famille » sont dans « Mon profil ».'); return; }
  const f = session.family;
  toast(f.createdBy === m.id ? `${m.name} a créé la famille : son rôle de responsable ne change pas.`
    : `${m.name} fait partie de la famille. Seul un responsable peut changer son rôle.`);
});

async function setFamilyAdmin(uid, on) {
  // arrayUnion / arrayRemove, pas la liste entière : deux responsables qui en nomment chacun un au même instant
  // gardent les deux (audit du 19/11 : la liste écrite par l'un effaçait le choix de l'autre).
  try {
    await updateDoc(doc(db, 'families', session.fid), { admins: on ? arrayUnion(uid) : arrayRemove(uid) });
  } catch (err) {
    console.error(err);
    notice("Le changement n'a pas pu être enregistré.");
  }
}

async function removeMember(m) {
  if (!await askConfirm(`Retirer ${m.name} de la famille ? Son téléphone ne recevra plus rien. Pour revenir, il faudra l'inviter de nouveau.`)) return;
  try {
    await deleteDoc(doc(db, 'families', session.fid, 'members', m.id));
    if ((session.family.admins || []).includes(m.id)) await setFamilyAdmin(m.id, false);
    toast(`${m.name} ne fait plus partie de la famille`);
  } catch (err) {
    console.error(err);
    notice("Ce membre n'a pas pu être retiré.");
  }
}


export { sosSuivre, sosDe, appelerDesQuePossible, allMembers, familyFull, renderTabletOwnerNote, renderMembers };
