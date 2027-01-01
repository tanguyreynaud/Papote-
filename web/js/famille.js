// App famille : envoyer photos, vidéos et messages vers la tablette.
import './page-a-jour.js'; // en premier : rien ne démarre sur une ancienne page gardée
import { libelleFormule, questionReprise, surBox, gesteArrivee, textesSos } from './prix-formule.js';
import './retour.js';
import './vieux-navigateur.js';
import { limiterGalerie, envoiCommence, envoiAvance, envoiFini, reglagesPuis, preparerVideoNative, dansAppliAndroid, sansTelechargement, enregistrerDansTelephone } from './appli-android.js';
import { configurerAFaire, ouvrirConfigurer } from './configurer.js';
import { moderationIci, chargerMasques, estMasque, sansMasques, masquer, surMasques, signaler } from './moderation.js';
import { suivreSelecteur, libererCameras, noter } from './boite-noire.js';
import './clavier.js';
// Version du code qui tourne sur CE téléphone, écrite à la publication par outils/web/version.mjs (« dev » ailleurs).
// Notée dans chaque erreur relevée (Tanguy, 19/12 : on ne savait pas si son frère avait déjà le correctif des photos).
// À ne pas confondre avec version.json (Aide), lu sur le serveur : la dernière version publiée, pas celle qui tourne.
const VERSION_APPLI = 'dev';
window.__papoteVersion = VERSION_APPLI;
import {
  query, where, orderBy, limit, getDocs, getDocFromServer, getCountFromServer, arrayUnion, arrayRemove, runTransaction,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { signInWithCustomToken } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import {
  getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-storage.js';
import {
  db, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, onSnapshot, ecouter, writeBatch, serverTimestamp, bumpRev, increment, deleteField,
  ecrireMaintenant, lireAuServeur, horsReseau, PasDeReseauError, finOuverture, ouvertureSurLaCopie, loadMembership, joinFamily, familleDuCode, leaveFamily, watchMembers, currentUser, savedFamilyId, saveFamilyId,
  addPost, deletePost, loadMedia, formatCode, normalizeCode, toDate, CodeInconnuError,
  MAX_VIDEO_CHUNKS, VIDEO_CHUNK,
  choisirBase, bucketUrl, auth, viderCacheLocal, changementEnAttente, suivreConnexion,
} from './firebase.js';
import { listeReactions, ligneReactions, fenetreQuiAReagi, barreReactions, reagir, doubleToucher, COEUR, MAMIE } from './reactions.js';
import { montrerCoeur, montrerEnvoi, montrerAdore, monterBulle, hauteurMontee, coeursBulle, fermerEnvol } from './envols.js';
import { feteAMontrer, montrerFete } from './fete.js';
import { habillerCarte, sceneInstaller, sceneDemande, sceneNumero, sceneCode, sceneContact, scenePhoto, sceneNotifs, scenePrelevement, scenePaiementRegle, sceneCarteExpire } from './scenes.js';
import { choisirAccueil, fermerFenetresTablette, ACCUEILS, fenetreEtapes, fenetreReessayer, fenetreAutoriser, askConfirm, demanderSuppression, notice, noticeAide, avantDePartir as poserAvantDePartir, chooseAction, fenetreFamilles, choisirPhoto, fermerFenetre, fermerQuestions, toujoursEnAppel, demanderQuitter, fenetreSos, fenetreSosSuivie, lireEtatTablette, fenetreEtatTablette, fenetreCamera, fenetreReglage, fenetreEcranTablette, fenetreQrRetour, fenetreDepanner, direReponseTablette, queFaireTablette, etapesInstaller, fonduNouveaux, glisserDebut, listeCourte, ligneVisible, refermerListe, replier, boutonReessayer, partir, heureFr, deOuD, hauteurDouce, voileSortie, appuiLong, fenetreForfait, fenetreChamp, fenetreContinuerSans, tenirLaMain, fenetreFaite, questionFaire as poserQuestion, questionAnnulation as poserAnnulation, Rate, GARDE } from './ui.js';
import { guideVu, guideDejaVu, premierEnvoiEnCours, premierEnvoiOuvert } from './guide.js';
import { poserScene, poserTitre, repondreScene, suivreMoi, erreurDouce, peindreCases } from './premiers-pas.js';
import { habillerLesListes, fermerListeOuverte } from './listes.js';
import { poserSansCoupure, garderLesNomsEntiers, queOuQu } from './ui.js'; // le petit message en bas d'écran
import { chercherVilles, sorteDeRecherche, detailVille } from './villes.js';
import { garderEcran, ecranGarde, rendreEcran } from './rafraichir.js';
habillerLesListes();
import { silenceTolereMs } from './silence.js';
import { suivreAnnonce, majAnnonce, arreterAnnonce } from './annonce.js'; // message de Papote à toutes les familles (30/12)
import { messagesRapides } from './messages-rapides.js';
import { listeParMorceaux, guetterBout, garderPlace } from './suite.js';
import {
  abonnementOk, FORMULES, LIBELLES, ouvrirPortail, payerRetard, payer, payerALaPlace, raisonSepa, finDeCarte, refusDeCarte, passerAuSepa, rattacherCommande, resilier, annulerResiliation,
  finDeContrat, facturesFamille, attestationsFamille, renvoyerTablette, retracter, inviterParEmail, nommerFamillePreparee,
} from './abonnement.js';
import { etatRetard, dessinerRetard, sommeRetard } from './retard.js';
import { reglerReceptionSim, startCall, watchTabletBusy, watchIncomingCalls, answerIncoming, annoncerReponse, reponduAilleurs, marquerPriseIci, warmUpCalls, heureServeur, declineIncoming, reportCallIncident, MEDIA_APPEL, MEDIA_MICRO, MEDIA_CAMERA } from './appel.js';
import { demanderMedia, autorisationManquante, bloqueParLeTelephone, messageMedia, messageNotifications, etapesCourtes, appareil, appareilPhotoNoirPossible, etatCamera } from './autorisations.js';
import { pushSupported, pushAllowed, pushRefused, enablePush, closeCallNotification, rememberNativeToken, inNativeApp, launchFromAndroidApp, inIosApp, appliIosPrete, nativeNotificationsOff, forgetThisPhone, sonnerieAVerifier, noterSonnerieVerifiee, jetonCeTelephone, raisonEchecPush, notifsNativesAutorisees } from './push.js';
import { prepareVideo, unlockVideo, apercuVideo } from './video.js';
import { startAgenda, stopAgenda, bloquerAgendaSi, fermerAgendaPar, limiteDuJour, agendaCommence, pageAgendaCommence, ongletAgenda, majAnniversaireSoi, rouvrirAgendaCommence, oublierAgendaCommence, oublierAgendaPartout, brouillonDeCetteFamille, oublierBrouillons } from './agenda.js';
import {
  isRealAccount, myEmail, signInGoogle, finishRedirect, sendEmailLink, isEmailLink, completeEmailLink, completeBillet, prouverBoite, pendingEmail, adresseDuLien, lienPourAppli, codePossible, codeAttendu, completeCode, oublierCode, attendreCode, logOut,
  myMemberships, familyBrief, tagLegacyMember, myInvitations, acceptInvitation,
  inviteByEmail, cancelInvitation, invitationExpiree, acceptMember, changeFamilyCode,
} from './compte.js';
import {
  startNotifs, stopNotifs, markNotifsRead, setNotifMembers, setNotifReminders, setNotifAnniversaires, pageVue, rangEnvoi, envoiRetire, voirAnciennes, notifsDepliees, replierNotifs,
} from './notifs.js';

const $ = (id) => document.getElementById(id);
// Action lancée sans que le bouton l'attende : si elle échoue sans message prévu, le filet de retour.js le dit quand même.
const sansAttendre = (bouton, promesse) => { Promise.resolve(promesse).catch((err) => window.__papoteEchec?.(bouton, err)); };

// Ouvre le sélecteur de photos ou de vidéos du téléphone, pendant le toucher (sinon l'iPhone ne l'ouvre pas), et note
// dans la boîte noire s'il ne s'est rien passé ensuite (boite-noire.js).
function ouvrirSelecteur(id) {
  const input = $(id);
  // Appareil photo du téléphone : l'iPhone ne prête pas la caméra à deux endroits à la fois. Hors appel, ce que la
  // page tient encore ouvert est fermé d'abord, sinon l'appareil photo s'ouvre sur un écran noir (vrai iPhone, 03/12).
  if (input.hasAttribute('capture') && !currentCall && !callStarting) libererCameras();
  // Appli Android : la galerie d'Android bloque elle-même au nombre de photos qui reste (5 par envoi, Tanguy 18/12).
  if (id === 'in-photo-gallery') limiterGalerie(photosMax() - pendingPhotos.length);
  suivreSelecteur(input);
  if (input.hasAttribute('capture')) guetterAppareilPasOuvert(input);
  input.click();
}
// Android : l'appareil photo du téléphone ne s'ouvre pas quand le téléphone ne l'autorise pas au navigateur (Paramètres
// du téléphone, pas ceux du site) : le toucher ne faisait alors rien du tout (relecture du 07/12, « Filmer » passé à
// l'appareil photo du téléphone ; règle du 04/12 : tout toucher a un effet visible). Le signe : le navigateur annule
// dans la seconde, sans que Papote soit jamais passé derrière une autre appli. Quelqu'un qui ouvre l'appareil photo
// puis revient fait toujours passer Papote derrière : il ne voit jamais ce mot.
function guetterAppareilPasOuvert(input) {
  const a = appareil();
  if (!a.android) return;
  const debut = performance.now();
  let derriere = document.hidden;
  const cache = () => { if (document.hidden) derriere = true; };
  const fin = () => {
    clearTimeout(delai);
    document.removeEventListener('visibilitychange', cache);
    input.removeEventListener('cancel', annule);
    input.removeEventListener('change', fin);
  };
  const annule = () => {
    fin();
    if (derriere || performance.now() - debut > 1000) return;
    notePhoto('appareil photo pas ouvert (Android)');
    const ou = a.nav === 'autre' ? 'l\'application où Papote est ouvert' : `« ${a.nav} »`;
    notice(`L'appareil photo ne s'est pas ouvert.\n1. Ouvrez les Paramètres du téléphone.\n2. Touchez « Applications », puis ${ou}.\n3. Touchez « Autorisations » et autorisez l'appareil photo.\n4. Revenez dans Papote et réessayez.`);
  };
  const delai = setTimeout(fin, 1500);
  document.addEventListener('visibilitychange', cache);
  input.addEventListener('cancel', annule);
  input.addEventListener('change', fin);
}
// Fichiers choisis : le champ n'est vidé (pour pouvoir rechoisir le même fichier) qu'APRÈS leur lecture. Sur iPhone,
// la photo choisie est une copie provisoire faite par Safari pour ce champ : le vider avant d'avoir fini de la lire
// pouvait la rendre illisible (nuit du 02/12).
async function avecFichiers(e, lire) {
  const input = e.target;
  const fichiers = Array.from(input.files || []);
  try { await lire(fichiers); } finally { input.value = ''; }
}

// Adresse publique de l'app pour les liens et QR codes partagés (la version test garde la sienne).
const APP_URL = /--|localhost/.test(location.hostname) ? location.origin : 'https://app.mapapote.fr';
// Réglages « Modifier / Enregistrer » : { fill, save } par carte (voir plus bas).
const SETTINGS = {};
// Jeux de la tablette, dans l'ordre de leur menu (réglage « Jeux »).
// Le solitaire a été retiré le 09/12 (Tanguy) : un ancien options.jeux.solitaire n'est plus montré ni lu.
const JEUX = [['paires', 'Les paires'], ['mots', 'Mots mêlés']];
const MAX_IMAGE_CHARS = 900_000; // un document Firestore est limité à 1 Mo

let session = null; // { fid, family, member, uid }
// Bulle d'aide (mapapote.fr/chat-support.js et chat-declaration.js, chargées dans cette page) : le serveur du chat
// vérifie qui écrit et dans quelle famille (fiche de la famille en lecture seule, demande guidée avec photos).
window.papoteJeton = () => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null));
window.papoteFamille = () => (session && session.fid) || null;
let stopMembers = null;
let stopTabletBusy = null;
let stopIncoming = null;

const VIEWS = ['view-bienvenue', 'view-moi', 'view-moi-tel', 'view-sans-abo', 'view-invite', 'view-abonnement', 'view-profile', 'loading', 'view-login', 'view-code', 'view-link-email', 'view-invited', 'view-pending', 'view-join', 'view-home', 'view-photos', 'view-videos', 'view-messages', 'view-agenda', 'view-settings', 'view-notifs', 'view-donnees', 'view-support'];

// ---------- Invitations de l'accueil : une seule à la fois ----------
// Tanguy (13/11) : les cartes « à faire » de l'accueil ne s'empilent plus. Chacune dit seulement si elle est due
// (badgeDu) ; majBadges montre la plus importante, chacune à sa taille. Une carte faite, ou repoussée par « Plus tard »,
// part tout de suite ; sa place reste vide, à sa hauteur, tant que le doigt est posé et un instant après (700 ms). Puis
// la suivante arrive et la place passe en douceur (250 ms) à sa hauteur : les tuiles glissent, jamais sous le doigt.
// Hors de la file : bandeau d'abonnement, nom à donner, tablette en route, « Envoyer une photo ».
// Les demandes pour rejoindre la famille sont DANS la file, en tête, une carte par demande (Tanguy, 14/12 : empilées
// au-dessus, trois demandes prenaient plus de la moitié de l'écran et poussaient les cases dessous). On glisse de l'une
// à l'autre ; « Accepter » ou « Refuser » fait partir la carte, la suivante prend sa place.
// « Installer Papote » (Tanguy, 04/12) : une carte de la liste, la première tant que l'appli n'est pas installée.
// Ordre (Tanguy, 23/12) : Installer, accepter un proche (les demandes), confirmer son numéro par SMS, enregistrer le
// numéro de la tablette, puis le reste. Plus de carte pour les notifications (« ça pollue plus qu'autre chose ») : elles
// se règlent dans Réglages > Ce téléphone, et l'appli des stores les demandera elle-même au premier lancement.
const BADGES = ['btn-install', 'carte-encart', 'tel-encart', 'contact-encart', 'pause-nudge', 'face-nudge', 'sepa-encart'];
const BADGE_PAUSE_MS = 700;
const BADGE_GLISSE_MS = 250;
const badgesDus = new Set();
let demandesDues = []; // ids des cartes « veut rejoindre la famille » (demande-<uid>), dans l'ordre d'arrivée
// Réglages : le choix sous lequel le fond bleu des trois choix est posé (placerIndicateur), tant qu'on y est.
let indicateurChoix = null;
let badgeMontre = ''; // les cartes visibles (leurs noms, dans l'ordre)
let badgeEnAttente = false; // une carte vient de partir : la suivante attend que le doigt soit levé
let badgeTimer = null;
let badgeGlisse = null;
let badgeDepuis = 0;
let doigtSurBadges = false;
let dernierGeste = 0;

function badgeDu(id, du) {
  if (du) badgesDus.add(id); else badgesDus.delete(id);
  majBadges();
}

// Toutes les cartes dues sont posées côte à côte, dans l'ordre de BADGES, une seule à l'écran : on glisse du doigt
// vers la suivante, et un point par carte dit combien il y en a (Tanguy, 03/12, à la place du compteur « 1 / 3 »).
function poserBadges(dus) {
  for (const id of BADGES) $(id).hidden = !dus.includes(id);
  for (const carte of document.querySelectorAll('#badges-liste > .join-card')) carte.hidden = !dus.includes(carte.id);
  const liste = $('badges-liste');
  const points = $('badges-points');
  if (dus.join(' ') !== badgesPoses) {
    liste.scrollLeft = 0; // la plus importante d'abord
    points.replaceChildren(...dus.map(() => document.createElement('span')));
  }
  points.hidden = dus.length < 2;
  // « À faire » et le nombre en pastille rouge, dans chaque carte : on voit qu'il reste quelque chose sans glisser.
  for (const n of $('badges-liste').querySelectorAll('.badges-nombre')) n.textContent = String(dus.length);
  badgesPoses = dus.join(' ');
  pointerBadge();
  habillerBientot();
}
// La petite scène de chaque carte (js/scenes.js), avec le vrai visage du proche et la vraie date de la carte bancaire.
let habillagePrevu = false;
function habillerBientot() { // une fois les textes des cartes posés
  if (habillagePrevu) return;
  habillagePrevu = true;
  queueMicrotask(() => { habillagePrevu = false; habillerCartes(); });
}
function habillerCartes() {
  if (!session?.family) return;
  const proche = { nom: nomDuProche() || 'Votre proche', photo: photoTablette() };
  const expire = raisonSepa(session.family) === 'expire';
  const sortes = {
    'btn-install': 'installer', 'carte-encart': 'carte', 'contact-encart': 'contact', 'pause-nudge': 'pause', 'face-nudge': 'photo',
    'tel-encart': telAVerifier() && !/^Confirmez|^Ajoutez/.test($('tel-titre').textContent) ? 'code' : 'numero', 'sepa-encart': expire ? 'expire' : 'prelevement',
  };
  for (const id of BADGES) if (!$(id).hidden) habillerCarte($(id), sortes[id], { ...proche, fin: session.family.paiement?.carteExpire });
  for (const carte of document.querySelectorAll('#badges-liste > .join-card')) {
    habillerCarte(carte, 'demande', { qui: carte.dataset.nom, visage: carte.querySelector('.af-icone img')?.src });
  }
}
let badgesPoses = '';
// Le point de la carte à l'écran.
function pointerBadge() {
  const n = numeroBadge();
  [...$('badges-points').children].forEach((p, i) => p.classList.toggle('ici', i === n));
}
const pasBadge = () => Math.max(1, $('badges-liste').clientWidth - 20); // une carte et l'écart qui la sépare de la suivante
const numeroBadge = () => Math.round(Math.abs($('badges-liste').scrollLeft) / pasBadge());
$('badges-liste').addEventListener('scroll', pointerBadge, { passive: true });

// Les flèches, partout (Tanguy, 22 et 24/12) ; à la souris, aussi les points ou la carte tirée. Au doigt, la liste
// glisse toute seule comme avant.
let badgeVise = null; // la carte vers laquelle une flèche emmène : deux touchers rapides avancent bien de deux cartes
let badgeViseFin = null;
const oublierVise = () => { clearTimeout(badgeViseFin); badgeVise = null; };
$('badges-liste').addEventListener('touchstart', oublierVise, { passive: true });
function allerBadge(n) {
  const cible = Math.max(0, Math.min(n, $('badges-points').children.length - 1));
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  oublierVise();
  badgeVise = cible;
  badgeViseFin = setTimeout(oublierVise, 600);
  $('badges-liste').scrollTo({ left: cible * pasBadge(), behavior: calme ? 'auto' : 'smooth' });
}
// Après la dernière, la première : une flèche fait toujours quelque chose.
const tournerBadge = (sens) => { const total = $('badges-points').children.length; allerBadge(((badgeVise ?? numeroBadge()) + sens + total) % total); };
$('badges-prec').addEventListener('click', () => tournerBadge(-1));
$('badges-suiv').addEventListener('click', () => tournerBadge(1));
$('badges-points').addEventListener('click', (e) => {
  const n = [...$('badges-points').children].indexOf(e.target);
  if (n >= 0) allerBadge(n);
});
{
  const liste = $('badges-liste');
  let tire = null; // { x, depart, n, bouge }
  let pose = null;
  const poser = () => { clearTimeout(pose); pose = null; liste.classList.remove('tiree'); };
  liste.addEventListener('dragstart', (e) => e.preventDefault());
  liste.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || $('badges-points').children.length < 2) return;
    poser();
    oublierVise();
    tire = { x: e.clientX, depart: liste.scrollLeft, n: numeroBadge(), bouge: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!tire) return;
    const dx = e.clientX - tire.x;
    if (!tire.bouge && Math.abs(dx) < 6) return; // un clic qui tremble reste un clic
    tire.bouge = true;
    liste.classList.add('tiree');
    liste.scrollLeft = tire.depart - dx;
  });
  const lacher = (e) => {
    if (!tire) return;
    const { x, n, bouge } = tire;
    tire = null;
    if (!bouge) return;
    // Le relâché d'un glissement n'ouvre pas la carte.
    const avaler = (c) => { c.preventDefault(); c.stopPropagation(); };
    window.addEventListener('click', avaler, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', avaler, { capture: true }), 0);
    const dx = e.clientX - x;
    allerBadge(e.type === 'pointercancel' || Math.abs(dx) < 40 ? n : n + (dx < 0 ? 1 : -1));
    // L'arrêt sur une carte revient une fois arrivé : remis tout de suite, il ferait sauter la liste.
    pose = setTimeout(poser, 500);
  };
  window.addEventListener('pointerup', lacher);
  window.addEventListener('pointercancel', lacher);
}

// Hauteur exacte : offsetHeight l'arrondit au pixel ; figer la place (ou le bouton « Un instant… ») à cet entier
// faisait bouger les tuiles d'un demi-pixel sous le doigt.
const hauteurExacte = (e) => e.getBoundingClientRect().height;

// La place des cartes tenue à cette hauteur (vide, ou la carte rognée par le bas pendant qu'elle glisse).
function figerCase(hauteur) {
  clearTimeout(badgeGlisse);
  const slot = $('badges');
  slot.style.transition = 'none';
  slot.style.height = `${hauteur}px`;
  slot.classList.add('figee');
}
function libererCase() {
  clearTimeout(badgeGlisse);
  const slot = $('badges');
  slot.style.transition = '';
  slot.style.height = '';
  slot.classList.remove('figee', 'attend');
}
// De la hauteur d'avant à celle de la carte qui vient d'arriver (ou à rien), en douceur.
function glisserCase(depart) {
  const slot = $('badges');
  libererCase();
  const arrivee = hauteurExacte(slot);
  if (Math.abs(arrivee - depart) < 1) return;
  figerCase(depart);
  void slot.offsetHeight;
  slot.style.transition = `height ${BADGE_GLISSE_MS}ms ease-in-out`;
  slot.style.height = `${arrivee}px`;
  badgeGlisse = setTimeout(libererCase, BADGE_GLISSE_MS + 50);
}

function majBadges() {
  habillerBientot();
  const slot = $('badges');
  // Sans connexion, pas d'installation possible : la carte « Installer Papote » sort de la liste, son point avec.
  const resilie = session?.family?.abonnement?.statut === 'resilie'; // l'installer ne sert plus (24/12, et mal venu après un décès)
  const horsLigne = !$('hors-ligne-bandeau').hidden || resilie;
  // Avant l'arrivée de la tablette, seule une demande à accepter se montre.
  const autres = avantArrivee() ? [] : BADGES.filter((id) => badgesDus.has(id) && !(horsLigne && id === 'btn-install'));
  const dus = session?.member?.role === 'tablette' ? []
    : autres[0] === 'btn-install' ? ['btn-install', ...demandesDues, ...autres.slice(1)] : [...demandesDues, ...autres];
  const cle = dus.join(' ');
  // Accueil pas à l'écran : on range tout de suite, sans attente ni glissement.
  if ($('view-home').hidden) {
    clearTimeout(badgeTimer);
    badgeTimer = null;
    badgeEnAttente = false;
    libererCase();
    badgeMontre = cle;
    poserBadges(dus);
    return;
  }
  if (!badgeEnAttente && badgeMontre && cle !== badgeMontre) {
    const doigt = doigtSurBadges || performance.now() - dernierGeste < BADGE_PAUSE_MS;
    if (doigt) {
      if (badgeMontre.split(' ').every((id) => badgesDus.has(id) || demandesDues.includes(id))) {
        // Une carte de plus arrive pendant qu'on touche la liste : rien ne change avant que le doigt soit levé.
        if (!badgeTimer) badgeTimer = setTimeout(attendreDoigtLeve, 120);
        return;
      }
      // Une carte faite ou « Plus tard » : la liste s'efface tout de suite, sa place reste à sa hauteur le temps de
      // lever le doigt (sinon la carte suivante glisserait sous le doigt et serait touchée par erreur).
      figerCase(hauteurExacte(slot));
      slot.classList.add('attend'); // l'accueil reste dessiné « avec une carte » tant que la place est tenue
      badgeMontre = '';
      badgeEnAttente = true;
      badgeDepuis = performance.now();
    }
  }
  if (badgeEnAttente) {
    poserBadges([]);
    if (!badgeTimer) badgeTimer = setTimeout(attendreDoigtLeve, 120);
    return;
  }
  // Liste changée, ou fin d'une attente (place tenue vide) : on glisse vers la nouvelle hauteur.
  const change = cle !== badgeMontre || slot.classList.contains('figee');
  // Rien n'a changé : on ne mesure rien. À l'ouverture de l'accueil, chaque carte redit son état une dizaine de fois
  // de suite ; mesurer la place à chaque fois refaisait toute la mise en page, l'écran restait figé plus longtemps
  // que le fondu d'entrée (160 ms) et l'accueil arrivait d'un coup (essai « rien de brusque », 04/12).
  if (!change) return;
  const depart = hauteurExacte(slot);
  badgeMontre = cle;
  poserBadges(dus);
  glisserCase(depart);
}

function attendreDoigtLeve() {
  badgeTimer = null;
  if (doigtSurBadges || performance.now() - Math.max(badgeDepuis, dernierGeste) < BADGE_PAUSE_MS) {
    badgeTimer = setTimeout(attendreDoigtLeve, 120);
    return;
  }
  badgeEnAttente = false;
  majBadges();
}

new MutationObserver(() => majBadges()).observe($('hors-ligne-bandeau'), { attributes: true, attributeFilter: ['hidden'] });
$('badges').addEventListener('pointerdown', () => { doigtSurBadges = true; dernierGeste = performance.now(); });
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, () => { doigtSurBadges = false; dernierGeste = performance.now(); }, true);
}

let splashNoteTimer = null;
// Accueil : le dessin des six cases (posé plus bas, « .souple ») se règle AVANT le fondu d'entrée de la page. Laissé à
// l'image suivante, il refaisait toute la mise en page pendant le fondu (160 ms) : sur un téléphone lent, l'accueil
// arrivait d'un coup, sans fondu (essai « rien de brusque » rouge une fois sur trois, 04/12).
let dessinerCases = null;
// Fondu d'entrée d'une page, d'un panneau de Réglages ou de la photo en grand : la classe repart à chaque ouverture.
function entrer(el, oui = true) {
  el.classList.remove('entre');
  if (el.__entree) { el.__entree = 0; el.style.opacity = ''; } // un fondu qui attendait encore (entrerAuCalme)
  if (!oui) return;
  el.offsetWidth; // repart de zéro si la même page se rouvre vite
  el.classList.add('entre');
}

// L'accueil, lui, attend que l'écran soit libre pour commencer son fondu. À son ouverture (entrée dans la famille,
// retour d'un autre écran), l'appli range tout ce qu'elle vient de recevoir et l'écran peut rester figé plus longtemps
// que le fondu (160 ms) : le fondu se jouait alors sans être vu et l'accueil arrivait d'un coup (essai « rien de
// brusque » rouge une fois sur trois, 04/12). La page reste invisible jusqu'à deux images de suite rapprochées, puis
// le fondu part. Jamais plus d'une seconde d'attente, même si le téléphone n'affiche rien (appli passée derrière).
let entreeNo = 0;
function entrerAuCalme(el) {
  entrer(el, false);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const no = el.__entree = ++entreeNo;
  el.style.opacity = '0';
  const debut = performance.now();
  let avant = 0;
  const partir = () => {
    if (el.__entree !== no) return;
    clearTimeout(secours);
    el.__entree = 0;
    el.style.opacity = '';
    entrer(el);
  };
  const image = (t) => {
    if (el.__entree !== no) return;
    if ((avant && t - avant < 50) || t - debut > 800) { partir(); return; }
    avant = t;
    requestAnimationFrame(image);
  };
  const secours = setTimeout(partir, 1000);
  requestAnimationFrame(image);
}

// Premiers pas illustrés (js/premiers-pas.js) : chaque page a son titre, qui arrive mot à mot, et sa scène.
const PAS = {
  'view-bienvenue': () => ['bienvenue-titre', 'Bienvenue sur Papote', 'Papote', 'bienvenue'],
  'view-login': () => ($('email-sent').hidden ? ['login-titre', 'Connectez-vous', '', 'connexion'] : ['login-titre', 'Regardez vos e-mails', '', 'mail']),
  'view-code': () => ['code-titre', 'Votre code', '', 'mailcode'],
  'view-link-email': () => ['', '', '', 'connexion'],
  'view-moi': () => ['moi-titre', PAGES_MOI[pageMoi].titre, '', PAGES_MOI[pageMoi].scene],
  'view-moi-tel': () => ['moi-code-titre', 'Votre code', '', 'code'],
  'view-invited': () => (invitationSeule?.preparee ? ['invited-titre', 'Votre espace famille Papote', 'Papote', 'espace']
    : invitationSeule ? ['invited-titre', `Rejoignez la famille ${deOuD(invitationSeule.familyName)}${invitationSeule.familyName}`, invitationSeule.familyName, 'invitation']
      : ['invited-titre', 'Rejoignez votre famille', '', 'invitation']),
  'view-pending': () => ['pending-titre', 'Il n\'y a plus qu\'à patienter', '', 'envoyee'],
  'view-join': () => {
    const pour = $('join-code-wrap').hidden && inviteCode() ? invitePour() : '';
    return ['join-title', pour ? `Rejoignez la famille ${deOuD(pour)}${pour}` : $('join-code-wrap').hidden ? 'Rejoignez la famille' : 'Rejoindre une famille', pour, 'invitation'];
  },
};
function dessinerPas(view) {
  const pas = PAS[view];
  if (!pas) return;
  const [h1, titre, em, scene] = pas();
  if (h1) poserTitre($(h1), titre, em);
  if (view === 'view-invited' && !photosInvitation) return; // les photos arrivent : demanderPhotosInvitation dessine
  const photo = visageGarde();
  poserScene($(view).querySelector('.pas-scene'), scene, {
    nom: nomDuProche() || 'Votre proche', prenom: $('moi-prenom').value.trim(), photo: view === 'view-moi' && pageMoi !== 'tel' ? photo : '', photos: view === 'view-invited' ? photosInvitation : [],
  }, { rejouer: photo && scene === 'photo' ? 'faite' : '' });
  if (view === 'view-moi') suivreMoi($(view), { prenom: $('moi-prenom').value.trim(), age: ageMoi() });
}
// Dans l'enveloppe : les vraies photos de la famille, données par le serveur à la seule personne invitée et connectée
// (functions/photos-invitation.js) ; sinon les photos d'exemple. null : on les attend encore, 2 s au plus.
let photosInvitation = [];
const ATTENTE_PHOTOS_MS = 2000;
async function demanderPhotosInvitation(inv) {
  photosInvitation = null;
  const photos = await Promise.race([
    httpsCallable(getFunctions(getApp(), 'europe-west1'), 'photosInvitation', { timeout: 10000 })({ fid: inv.fid }).then((r) => r.data?.photos, () => []),
    new Promise((ok) => setTimeout(() => ok([]), ATTENTE_PHOTOS_MS)),
  ]);
  if (invitationSeule !== inv) return;
  photosInvitation = (Array.isArray(photos) ? photos : []).filter((p) => typeof p === 'string' && p.startsWith('data:image/'));
  if (!$('view-invited').hidden) dessinerPas('view-invited');
}

// barre : la page est ouverte comme un onglet de la barre du bas (Photos, Réglages) : la barre reste affichée.
function show(view, barre = false) {
  // L'accueil ou un écran de parcours (connexion, rejoindre…) : on redescend sur l'entrée de l'accueil,
  // sinon « retour » rouvrirait la page quittée (ex. le Profil après « Rejoindre une autre famille »).
  // Sauf « Rejoindre une autre famille » ouvert depuis sa famille : l'écran d'origine garde son entrée, Retour y ramène.
  if (view === 'view-home' || view === 'view-sans-abo' || (VUES_PARCOURS.includes(view) && !(view === 'view-join' && rejoindreDepuis))) redescendreSurAccueil();
  // Rien ne surgit (24/11) : la page qui s'ouvre arrive en fondu très court (pas l'écran de démarrage, ni la même page).
  const change = $(view).hidden && view !== 'loading';
  // Entre Réglages et « Mon profil » (même haut : titre, « Besoin d'aide ? », les trois choix), le haut ne bouge pas
  // et ne clignote pas : seul ce qui est sous les trois choix arrive en fondu (Tanguy, 02/12).
  const memeHaut = change && VUES_REGLAGES.includes(view) && VUES_REGLAGES.some((v) => v !== view && !$(v).hidden);
  const garde = memeHaut ? defilementAGarder() : 0;
  // Un réglage resté ouvert sur la page quittée est refermé : on le retrouve fermé en revenant (Tanguy, 07/12).
  if (change) document.querySelectorAll('.setting.editing').forEach((c) => { if (!$(view).contains(c)) closeSetting(c); });
  for (const id of VIEWS) $(id).hidden = id !== view;
  if (view !== 'loading') window.__papoteOuverte = true; // l'appli a démarré : lu par la page (écran « Pas de connexion »)
  dessinerPas(view);
  if (view === 'view-home' && change) { dessinerCases?.(); entrerAuCalme($(view)); } else entrer($(view), change && !memeHaut);
  // Écran de démarrage revu (changement de famille…) : « On y est presque… » repart de zéro après 4 s.
  clearTimeout(splashNoteTimer);
  if (!window.__papoteBloquee) $('splash-note').textContent = '';
  if (view === 'loading') splashNoteTimer = setTimeout(() => { if (!$('loading').hidden && !window.__papoteBloquee) $('splash-note').textContent = 'On y est presque…'; }, 4000);
  document.body.classList.remove('chat-libre');
  document.body.classList.toggle('depuis-barre', barre);
  document.body.classList.toggle('on-support', view === 'view-support');
  // La barre du bas : Accueil, Profil, Aide, et les pages ouvertes comme un onglet (Photos, Réglages). Elle n'est
  // jamais cachée puis remontrée d'un onglet à l'autre : avant, show() la cachait (Photos n'est pas « tab-page »),
  // puis openPage la remontrait aussitôt, et son fondu d'entrée (.22 s, 03/12) repartait à chaque toucher. La barre
  // clignotait sur tous les onglets sauf Accueil (Tanguy, 07/12, sur Android).
  // Quand elle réapparaît (entrée dans la famille), elle attend comme l'accueil que l'écran soit libre : son fondu se
  // jouait pendant que l'appli rangeait tout, et la barre arrivait d'un coup sur un téléphone chargé (24/12).
  const navCachee = $('nav').hidden;
  $('nav').hidden = !barre && !$(view).classList.contains('tab-page');
  if (navCachee && !$('nav').hidden) entrerAuCalme($('nav'));
  const reglages = view === 'view-settings' || view === 'view-profile';
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', `view-${b.dataset.tab}` === view
    || (barre && `view-${b.dataset.page}` === view) || (reglages && b.id === 'nav-reglages')));
  // De retour sur l'accueil : Réglages rouvrira sur son premier choix (toujours le même écran au même bouton).
  if (view === 'view-home') { reglagesPanneau = 'tablette'; replierNotifs(); }
  if (VUES_PARCOURS.includes(view)) rendreEcran(null); // rechargée, mais il faut se connecter
  if (reglages) majReglagesChoix(view); else indicateurChoix = null; // revenu sur Réglages : le fond est déjà posé
  // « Ce téléphone » (notifications, petits rappels) est dans « Mon profil » : à jour à chaque ouverture.
  if (view === 'view-profile' && session?.family) { renderPhoneCard(); renderRappelsPhotos(); }
  if (view === 'view-notifs') markNotifsRead();
  if (memeHaut) fonduSousLesChoix(view);
  resterEnHaut(view, garde);
  // Retour sur l'accueil : la file repart à neuf (la carte du moment tout de suite, à sa taille).
  majBadges();
}

function showError(el, message) {
  el.textContent = message;
  el.hidden = !message;
  // Message sous le bouton, hors de l'écran sur un petit téléphone : on l'amène sous les yeux (banc utilisateurs
  // du 19/11 : « l'écran est presque pareil », la personne croyait que rien ne s'était passé).
  if (message) requestAnimationFrame(() => el.scrollIntoView?.({ block: 'nearest' }));
}

// Champ obligatoire laissé vide, adresse e-mail sans « @ » : le navigateur montrait SA bulle (« Veuillez renseigner ce
// champ », « Veuillez inclure "@" »), un élément du téléphone, souvent sous le clavier, qui s'efface seule (5e passe
// clavier, 10/12). La bulle est remplacée par un message Papote sous le champ, qui part dès qu'on écrit. L'envoi reste
// arrêté, comme avant : rien ne change pour un champ bien rempli.
// Adresse sans espace et en minuscules (clavier qui ajoute « . » + espace, majuscule : Tanguy, 14/12).
const melPropre = (v) => (window.papoteEmail?.nettoyer ? window.papoteEmail.nettoyer(v) : String(v || '').replace(/\s+/g, '').toLowerCase());
const ERREUR_DU_CHAMP = { 'login-email': 'login-error', 'paste-link': 'login-error', 'link-email': 'link-error', 'join-code': 'join-error' };
function messageInvalide(champ) {
  const vide = !String(champ.value || '').trim();
  if (champ.type === 'email') return vide ? 'Indiquez une adresse e-mail, par exemple prenom@exemple.fr.' : "Cette adresse e-mail n'est pas complète. Elle s'écrit comme prenom@exemple.fr.";
  if (champ.id === 'paste-link') return "Collez ici le lien de l'e-mail : appuyez longtemps sur le bouton de l'e-mail, puis « Copier le lien ».";
  if (champ.classList.contains('mdp-wifi')) return 'Tapez le mot de passe du Wi-Fi.';
  if (champ.id === 'join-code') return 'Tapez le code famille, par exemple ABCD-1234.';
  return vide ? 'Ce champ est à remplir.' : 'Vérifiez ce qui est écrit ici.';
}
document.addEventListener('invalid', (e) => {
  const champ = e.target;
  if (!champ?.matches?.('input, textarea')) return;
  e.preventDefault();
  if (champ.form && champ.form.querySelector(':invalid') !== champ) return; // un message à la fois : le premier champ
  let el = ERREUR_DU_CHAMP[champ.id] ? $(ERREUR_DU_CHAMP[champ.id]) : champ.form?.querySelector('.error');
  if (!el) {
    el = document.createElement('p');
    el.className = 'error small';
    (champ.closest('label') || (champ.form?.classList.contains('inline-field') ? champ.form : champ)).after(el);
  }
  const message = messageInvalide(champ);
  showError(el, message);
  champ.setAttribute('aria-invalid', 'true');
  champ.addEventListener('input', () => {
    champ.removeAttribute('aria-invalid');
    if (el.textContent === message) showError(el, '');
  }, { once: true });
}, true);

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function placerToast() {
  // Un bouton rond du bas (« Envoyer une photo »…) à l'écran : le petit mot se pose au-dessus, sans le cacher (23/12).
  const fab = document.documentElement.classList.contains('clavier-ouvert') ? null
    : [...document.querySelectorAll('.page:not([hidden]) > .fab')].find((f) => f.getClientRects().length && getComputedStyle(f).visibility !== 'hidden');
  // Messages : au-dessus de la zone d'écriture, sinon il cachait ce qu'on venait d'écrire (31/12).
  const haut = (fab || (page === 'messages' && !$('view-messages').hidden ? $('form-message') : null))?.getBoundingClientRect().top;
  // Une variable, pas « bottom » : le clavier ouvert ensuite garde le dernier mot (famille.css, .clavier-dessus .toast).
  // « La tablette est en route » (Tanguy, 31/12) : au-dessus d'« Envoyer des photos », sans cacher « Inviter la famille ».
  const photos = fab ? null : $('attente-photos');
  const hautPhotos = photos?.getClientRects().length ? photos.getBoundingClientRect().top : 0;
  const bas = haut > innerHeight / 2 ? innerHeight - haut + (fab ? 12 : 4)
    : hautPhotos > innerHeight / 2 && hautPhotos < innerHeight ? innerHeight - hautPhotos + 14 : 0;
  $('toast').style.setProperty('--toast-bas', bas ? `${Math.round(bas)}px` : '');
}
function toast(text, duree = 2500) {
  $('toast').classList.remove('attente');
  poserSansCoupure($('toast'), text);
  placerToast();
  $('toast').hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('toast').hidden = true; }, duree);
}

// « Nom enregistré » s'affiche juste avant que « La tablette est en route » arrive à l'écran : il se replace alors.
// La page finit de se mettre en place (dessin, barre du bas) pendant qu'il est là : il suit.
if (window.ResizeObserver) {
  const suivreToast = new ResizeObserver(() => { if (!$('toast').hidden) placerToast(); });
  for (const e of [$('attente-tablette'), $('attente-tablette').querySelector('.pas-scene')]) suivreToast.observe(e);
}

// Une fenêtre ou l'écran d'appel s'ouvre : le petit mot d'avant s'efface, il cachait « Appeler » ou « Raccrocher » (25/12).
// « La tablette applique le réglage… » reste : il attend une réponse.
const effacerToast = () => { if (!$('toast').classList.contains('attente')) $('toast').hidden = true; };
['call', 'incoming'].forEach((id) => new MutationObserver(() => { if (!$(id).hidden) { effacerToast(); fermerEnvol(); } })
  .observe($(id), { attributes: true, attributeFilter: ['hidden'] }));
tenirLaMain({
  auDessus: () => !$('call').hidden || !$('incoming').hidden || premier || !!document.querySelector('.guide-back'),
  ouverture: effacerToast,
  retour: () => history.back(),
});

// ---------- Rejoindre / créer ----------

// Seul le code famille fait entrer ici (le numéro de commande ne sert plus à entrer : A53, Tanguy 16/11 ; celui qui a
// payé entre par son invitation ou le lien de l'e-mail de confirmation). Un seul appel à la fois (double appui).
let dernierCodeRefuse = null;
const CODE_INCONNU = 'Ce n’est pas le bon code. Vérifiez-le, ou demandez à la personne de vous inviter.';
// 2e refus du même code : ton calme, et quoi vérifier (tests du 21/11 : « Toujours refusé » en rouge était vécu comme un échec).
const CODE_ENCORE_INCONNU = 'Ce code n’est toujours pas reconnu. Comparez‑le lettre par lettre, ou demandez à la personne de vous inviter par e‑mail.';
$('form-join').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  const libelle = button.textContent;
  button.textContent = 'Un instant…';
  const debutJoin = Date.now();
  showError($('join-error'), '');
  const code = normalizeCode($('join-code').value);
  const pour = inviteCode() ? invitePour() : null;
  try {
    const suite = { profil: profilPourLaFiche() };
    const fidRejoint = await joinFamily(code, savedPrenom(), 'famille', suite);
    if (suite.status === 'pending') noterAttente(fidRejoint, pour);
    // Invité aussi par e-mail : l'invitation est remplie, on l'efface.
    if (myEmail()) deleteDoc(doc(db, 'families', fidRejoint, 'invitations', myEmail())).catch(() => {});
    forgetInviteCode();
    $('join-code').value = ''; // servi : « Ce n'est pas la bonne famille ? » le reproposait (01/01)
    // Première famille, demande partie : « Demande envoyée » tout de suite (Tanguy, 14/12 : « le chargement est
    // long »). Avant, tout le démarrage de l'appli était rejoué (compte, base, familles, invitations : plusieurs
    // allers-retours en 4G) pour arriver à ce même écran, dont on connaît déjà la réponse.
    if (suite.status === 'pending' && joinSansFamille && authUser && !session) { showPending(fidRejoint); return; }
    // Déjà dans une autre famille : l'accueil s'ouvre sur celle-là et dit que la demande est partie.
    demandeEnvoyee = { fid: fidRejoint, pour };
    // Famille ouverte derrière : rien n'y change, elle n'est pas rouverte (01/01 : un appel de Mamie en train de sonner
    // s'arrêtait le temps du chargement, et « Retour » touché pendant l'envoi sortait de la page où l'on était revenu).
    if (suite.status === 'pending' && session) {
      if (!$('view-join').hidden) { rejoindreDepuis = null; goHome(); }
      annoncerDemande();
      return;
    }
    await enterApp();
  } catch (err) {
    // Réponse immédiate (code refusé) : « Un instant… » restait invisible et un 2e appui semblait ne rien faire
    // (banc d'utilisateurs du 19/11). Il reste au moins 0,6 s avant que le message revienne.
    await new Promise((r) => setTimeout(r, Math.max(0, 600 - (Date.now() - debutJoin))));
    if (err instanceof CodeInconnuError) {
      console.warn('Code refusé');
      // Code venu d'un lien : il était caché ; on le montre pour qu'il puisse être corrigé.
      forgetInviteCode();
      $('join-code-wrap').hidden = false;
      $('join-help').textContent = JOIN_AIDE; // plus « Un responsable va vous accepter » au-dessus d'un code refusé
      dessinerPas('view-join');
    } else console.error(err);
    // Même code refusé une 2e fois : le message change pour montrer que l'app a bien réessayé (banc du 19/11).
    const encore = err instanceof CodeInconnuError && dernierCodeRefuse === code;
    if (err instanceof CodeInconnuError) dernierCodeRefuse = code;
    erreurDouce($('join-error'), err instanceof CodeInconnuError ? $('join-code') : null, encore ? CODE_ENCORE_INCONNU : err instanceof CodeInconnuError ? CODE_INCONNU
      // Bon code mais entrée non autorisée par le serveur : 30 proches déjà là. La connexion n'y est pour rien.
      : err?.code === 'permission-denied' ? 'Impossible de rejoindre. La famille est peut-être complète : demandez à la personne qui vous a donné le lien.'
        : 'Impossible de rejoindre pour le moment. Vérifiez la connexion internet.');
  } finally {
    button.disabled = false;
    button.textContent = libelle;
  }
});
// Le code est retouché : l'ancien message d'erreur s'en va.
$('join-code').addEventListener('input', () => { if (!$('join-error').hidden) erreurDouce($('join-error'), $('join-code'), ''); });

// ---------- Navigation : l'accueil et une page par type d'envoi ----------
// Chaque page ouverte ajoute une entrée d'historique : le bouton retour d'Android ramène à l'écran
// d'avant. Les onglets de la barre du bas (Photos, Messages, Notifications, Profil, Aide) partagent
// une seule entrée au-dessus de l'accueil : « retour » depuis l'un d'eux ramène à l'accueil.

let page = null;
let stopPage = null;

// Photos et vidéos : 10 envois au départ, 10 de plus quand on arrive en bas du fil.
const FEED_STEP = 10;
let envoiVise = 0; // rang de l'envoi d'une notification touchée (notifs.js) : la page ouverte en charge au moins autant

// Une image n'arrive jamais d'un coup (Tanguy, 1/12) : son cadre gris respire tant qu'elle charge, puis elle vient en
// fondu. Une seule fois par image : la liste est redessinée en entier à chaque nouveauté, une image déjà montrée ne
// doit pas clignoter (cle = l'envoi, et le rang de la photo dans un envoi à plusieurs).
const imagesMontrees = new Map(); // cle → sa forme (largeur / hauteur)
function imageDouce(img, cle) {
  // Déjà montrée : sa vraie forme tout de suite. Avant, chaque liste redessinée la reprenait en 4:3 un instant (31/12).
  if (imagesMontrees.get(cle)) img.style.aspectRatio = `auto ${imagesMontrees.get(cle)}`;
  if (imagesMontrees.has(cle) || !img.getAttribute('src')) return;
  img.classList.add('charge');
  const fin = () => { imagesMontrees.set(cle, img.naturalHeight ? `${img.naturalWidth} / ${img.naturalHeight}` : ''); img.classList.remove('charge'); };
  img.addEventListener('load', fin, { once: true });
  img.addEventListener('error', fin, { once: true });
}

// Réseau lent : la page restait blanche plusieurs secondes, on pouvait croire qu'il n'y avait rien. Après une
// demi-seconde sans réponse, l'icône de la page vide et « Chargement… » (Tanguy, 29/11). Jamais « Aucune photo »
// avant la vraie réponse, et rien du tout si la liste est déjà là (page rouverte).
const ATTENTE_MAX_MS = window.__papoteChargementMs || 15_000; // au-delà : « pas pu être chargé », avec « Réessayer » ; une réponse tardive s'affiche quand même
const avantTropTard = (promesse) => Promise.race([promesse, new Promise((_, rate) => { setTimeout(() => rate(new Error('Pas de réponse')), ATTENTE_MAX_MS); })]);
function pageQuiCharge(nom, mot, rendre, ouvrir) {
  const bloc = $(`${nom}-empty`);
  const titre = bloc.querySelector('.vide-titre');
  const normal = titre.dataset.normal || (titre.dataset.normal = titre.textContent);
  // Jamais de bouton pendant un chargement (Tanguy, 1/12) : tant que la liste n'a pas répondu, « Envoyer une photo »,
  // les messages rapides et le champ sont effacés (classe sur la page), puis reviennent en fondu. Rien si la liste
  // est déjà là (page rouverte).
  const page = bloc.closest('.page');
  if (!$(nom).children.length && bloc.hidden) page.classList.add('liste-attend');
  let attente = null;
  let tropLong = null;
  let stop = null;
  const fin = () => {
    clearTimeout(attente);
    clearTimeout(tropLong);
    page.classList.remove('liste-attend');
    if (!bloc.classList.contains('charge')) return;
    bloc.classList.remove('rate');
    bloc.querySelector('.reessayer')?.remove();
    bloc.classList.remove('charge');
    titre.textContent = normal;
    bloc.hidden = true;
  };
  const essayer = () => {
    attente = setTimeout(() => {
      // Seulement mon message en attente (appli rouverte, serveur muet) : la zone d'écriture restait cachée (01/01).
      if ($(nom).children.length) { page.classList.remove('liste-attend'); return; }
      if (!bloc.hidden) return;
      bloc.classList.add('charge');
      titre.textContent = mot;
      bloc.hidden = false;
      // Toujours rien (31/12) : on le dit, avec « Réessayer ». La liste s'affiche quand même si elle finit par venir.
      // Écrire et envoyer redeviennent possibles : l'envoi attend le réseau tout seul.
      tropLong = setTimeout(() => {
        page.classList.remove('liste-attend');
        bloc.classList.add('rate');
        titre.textContent = `Les ${nom === 'videos' ? 'vidéos' : nom} n'ont pas pu être chargé${nom === 'messages' ? 's' : 'es'}.`;
        bloc.append(boutonReessayer(() => { fin(); stop?.(); essayer(); }));
      }, horsReseau() ? 0 : ATTENTE_MAX_MS);
    }, 500);
    stop = ouvrir((...a) => { fin(); rendre(...a); });
  };
  essayer();
  return () => { fin(); stop?.(); };
}

// La visionneuse arrive au bout des envois chargés : elle demande les 10 suivants, comme le défilement de la page.
const chargerPlusDEnvois = {}; // par type : photo, video
function watchFeed(type, render) {
  const fil = listeParMorceaux({
    el: $(type === 'photo' ? 'photos-more' : 'videos-more'),
    depart: Math.max(FEED_STEP, envoiVise),
    pas: FEED_STEP,
    lire: (max, rendre, reponse) => watchType([type], max, rendre, reponse),
    rendre: render,
  });
  chargerPlusDEnvois[type] = fil.plus;
  return () => { fil.fermer(); delete chargerPlusDEnvois[type]; };
}

// Messages : les plus récents sont en bas, la suite (les plus anciens) vient en remontant (25/12 ; avant, on ne voyait
// que les 60 derniers). messagesPoses : la page ouverte est déjà descendue sur le dernier message. Ensuite, une liste
// redessinée garde sa place si on est remonté lire (31/12 : mettre un ❤️ sur un ancien message renvoyait tout en bas).
const MESSAGES_PAS = 60;
let messagesPoses = false;
function watchMessages(render) {
  messagesPoses = false;
  // Message visé par une notification : un peu plus loin que lui, il n'est pas au bout de la liste.
  const depart = Math.max(MESSAGES_PAS, envoiVise ? envoiVise + 20 : 0);
  const fil = listeParMorceaux({
    el: $('messages-more'),
    depart,
    pas: MESSAGES_PAS,
    lire: (max, rendre, reponse) => watchType(['message', 'reply'], max, rendre, reponse),
    rendre: render,
  });
  return fil.fermer;
}

const PAGES = {
  photos: () => pageQuiCharge('photos', 'Chargement des photos…', renderPhotos, (r) => watchFeed('photo', r)),
  videos: () => pageQuiCharge('videos', 'Chargement des vidéos…', renderVideos, (r) => watchFeed('video', r)),
  messages: () => { poserMessagesRapides(); verifierLimiteMessages(); renderOutbox(); requestAnimationFrame(tailleMessage); return pageQuiCharge('messages', 'Chargement des messages…', renderMessages, watchMessages); },
  agenda: () => { refermerListe($('reminders')); refermerListe($('birthdays')); return null; },
  pair: () => { resetPairing(); return () => { stopPair?.(); stopPair = null; }; },
  settings: () => { renderSettings(); relireFin(); majReglagesChoix('view-settings'); return null; },
  invite: () => { renderSettings(); ouvrirInviter(); return null; },
  abonnement: () => { renderFactures(); relireFin(); return null; },
  donnees: () => { majSupprimerCompte(); return null; },
};

// onglet : ouverte depuis la barre du bas (Photos, Messages) : la barre reste, sans flèche retour.
// « anniversaires » (Tanguy, 21/12) : l'onglet Anniversaires de la page Rappels. L'historique garde l'onglet
// (page « anniversaires ») : retour depuis « Nouvel anniversaire », liens et notifications y ramènent.
function openPage(name, push = true, onglet = false) {
  const etatPage = name;
  if (name === 'agenda' || name === 'anniversaires') { ongletAgenda(name); name = 'agenda'; }
  // Réglages ouverts (tuile, barre du bas) : toujours sur le premier choix, quel que soit le dernier panneau regardé.
  // (Sauf un autre choix demandé : « La famille » touché depuis « Mon profil », ouvrirReglages.)
  if (name === 'settings' && push && $('view-settings').hidden) reglagesPanneau = panneauDemande || 'tablette';
  stopPage?.();
  stopPage = PAGES[name]();
  page = name;
  pageVue(etatPage); // ce qui y mène n'est plus compté sur la cloche
  // D'un onglet à l'autre, on remplace l'entrée d'historique : « retour » ramène à l'accueil.
  // Déjà sur cette page (double toucher sur une tuile ou sur « Inviter ») : une seule entrée, sinon le premier
  // « retour » ramenait sur la même page (balayage des retours, 27/11).
  const dejaLa = history.state?.page === etatPage && !history.state.sheet && !history.state.viewer && !$(`view-${name}`).hidden;
  // Barre du bas (Tanguy, 16/12) : chaque onglet touché est un écran de plus, « retour » ramène à l'onglet d'avant.
  if (push && dejaLa) remplacer({ page: etatPage, onglet });
  else if (push) empiler({ page: etatPage, onglet });
  show(`view-${name}`, onglet);
}

// Onglets de la page Rappels : on change d'onglet sans empiler d'écran (« retour » ramène à l'accueil).
document.querySelectorAll('#agenda-onglets .seg').forEach((b) => b.addEventListener('click', () => {
  if (b.classList.contains('active')) return;
  ongletAgenda(b.dataset.onglet);
  pageVue(b.dataset.onglet);
  if (history.state?.page === 'agenda' || history.state?.page === 'anniversaires') remplacer({ ...history.state, page: b.dataset.onglet });
  window.scrollTo(0, 0);
}));

function goHome() {
  stopPage?.();
  stopPage = null;
  page = null;
  closeSheets();
  closeViewer();
  if (!session) return;
  // Sans abonnement, rien n'est utilisable : une page claire à la place de l'accueil.
  if (sansAbonnement()) { renderSansAbo(); show('view-sans-abo'); } else show('view-home');
}

// Page rechargée : on rouvre celle où l'on était, avec la même entrée d'historique (« retour » mène au même endroit
// qu'avant). Une fenêtre d'envoi ou un réglage à part : l'accueil, comme avant, où ce qui était commencé se rouvre.
const VUES_A_ROUVRIR = ['photos', 'videos', 'messages', 'agenda', 'anniversaires', 'settings', 'abonnement', 'donnees'];
function rouvrirEcran() {
  const e = history.state;
  if (!ecranGarde() || !e || e.sheet || sansAbonnement() || window.PapoteNatif) return false;
  if (['profile', 'support', 'notifs'].includes(e.vue)) {
    show(`view-${e.vue}`, !!e.barre);
    if (e.vue === 'support') majVersionAide();
  } else if (VUES_A_ROUVRIR.includes(e.page)) {
    if (e.page === 'settings' && e.panneau && e.panneau !== 'profil') reglagesPanneau = e.panneau;
    openPage(e.page, false, !!e.onglet);
  } else return false;
  if (e.viewer) { retoursAnnules++; history.back(); } // la photo en grand est refermée : son entrée aussi
  return true;
}
// Ce qui est à l'écran en partant : une page de la famille, jamais la connexion ni un appel.
garderEcran(() => {
  if (!session?.family || !$('call').hidden || !$('incoming').hidden) return null;
  const v = VIEWS.find((id) => !$(id).hidden);
  return v && v !== 'loading' && !VUES_PARCOURS.includes(v) ? $(v) : null;
});

function sansAbonnement() {
  return session?.family?.abonnement?.statut === 'aucun';
}

// Première ouverture d'une famille, dans l'ordre (A43, Tanguy 12/11) : « Comment appelez-vous la personne ? » (carte
// de l'accueil, famille préparée), puis « Réglons la tablette » pour un responsable, puis le petit guide.
// Rien tant que le nom n'est pas donné : le guide dirait « Votre proche » (renderPreparee relance à l'arrivée du nom).
// Pas tant que la tablette attend son abonnement : le guide parlerait de choses encore impossibles.
// « Réglons la tablette » attend que la tablette soit chez la personne (Tanguy, 06/12 : « c'est bizarre » de régler une
// tablette pas encore reçue). Elle y est quand elle est entrée dans la famille : à son premier allumage après
// « Colis déposé », le serveur la reconnaît et l'y fait entrer seule (functions/famille-preparee.js, jumeler). On lit
// les fiches du serveur, jamais la copie gardée sur le téléphone : à l'ouverture, on les attend une fois.
function accueilPremiereFois(fichesAttendues = false) {
  if (!session || sansAbonnement() || document.querySelector('.guide-back') || window.PapoteNatif) return;
  if (session.family.nomAChoisir) return;
  if (membresDuCache && !fichesAttendues && introAFaire({ sansTablette: true })) {
    const fid = session.fid;
    // Les fiches arrivent parfois plusieurs secondes après l'accueil (réseau faible) : la personne a pu ouvrir autre
    // chose entre-temps (feuille d'envoi, appel, une fenêtre, une autre page). Rien ne s'ouvre alors par-dessus : le
    // guide ou « Réglons la tablette » attend le prochain retour sur l'appli (relecture du 07/12).
    membresServeur.then(() => { if (session?.fid === fid) setTimeout(() => { if (accueilLibre()) accueilPremiereFois(true); }, 0); });
    return;
  }
  if (!showIntroTablette()) montrerGuide();
}

// La tablette entrée dans la famille pendant que l'appli était ouverte : « Réglons la tablette » vient la prochaine
// fois que le responsable revient sur l'appli, pas en plein milieu de ce qu'il fait.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !session) return;
  // Seulement sur l'accueil nu : ni pendant un appel (ou un appel qui sonne), ni sur une feuille ou une fenêtre.
  if (!accueilLibre() || document.querySelector('.sheet:not([hidden])')) return;
  if (introAFaire()) accueilPremiereFois();
  // Appli ouverte sans réseau puis laissée plus d'une minute : l'écoute repart au retour et l'attente de l'ouverture est
  // perdue, rien ne s'ouvrait à ce retour-là. Les fiches du serveur le diront (tabletteVientDArriver, 1er/01).
  else if (membresDuCache && introAFaire({ sansTablette: true })) introAuRetour = session.fid;
});

// La tablette vient d'arriver, appli ouverte sur l'attente : tout l'accueil change d'un coup, un petit mot dit pourquoi.
// Installée pendant que le téléphone dormait, elle n'est connue qu'une ou deux secondes après le retour : trop tard pour
// l'écouteur ci-dessus, « La tablette est arrivée » attendait encore le retour suivant (31/12). Rien touché depuis : la voilà.
let attenduePour = null; // famille dont l'accueil montrait l'attente
let introAuRetour = null; // famille dont les questions attendent les fiches du serveur depuis ce retour
function tabletteVientDArriver() {
  if (membresDuCache || !tabletMembers.length) return;
  const attendue = attenduePour === session?.fid;
  const auRetour = introAuRetour === session?.fid;
  introAuRetour = null;
  if (!attendue && !auRetour) return;
  if (attendue) attenduePour = null;
  const { fid } = session;
  setTimeout(() => {
    if (session?.fid !== fid) return;
    const depuisRetour = Date.now() - revenuLe;
    if (depuisRetour < 15_000 && dernierGeste < performance.now() - depuisRetour && introAFaire()
      && accueilLibre() && !document.querySelector('.sheet:not([hidden])')) { accueilPremiereFois(); return; }
    // Une photo prête à partir : le mot cachait « Envoyer » pendant quatre secondes ; l'accueil changé parle de lui-même.
    if (attendue && !$('view-home').hidden && $('call').hidden && $('incoming').hidden && !document.querySelector('.sheet:not([hidden])')) toast('La tablette est arrivée', 4000);
  }, 0);
}

function montrerGuide() {
  if (!session || guideDejaVu() || document.querySelector('.guide-back') || !$('sheet-post').hidden) return;
  // Le petit guide est pour un nouveau venu. Quelqu'un qui est dans la famille depuis plus d'un jour l'a déjà vu : sur
  // un téléphone vidé (Safari d'iPhone, après 7 jours sans visite) ou neuf, il ne revient pas (nuit du 02/12).
  // (Les deux lignes ci-dessous, écrites le 02/12, avaient disparu dans une fusion : le guide revenait sur chaque
  // nouvel appareil. Vrai essai de Tanguy sur un nouveau PC, 10/12.)
  const arrivee = session.member?.joinedAt?.toMillis?.();
  if (typeof arrivee === 'number' && Date.now() - arrivee > UN_JOUR_MS) { guideVu(); return; }
  // Famille préparée dont la tablette n'est pas encore arrivée : pas de guide (l'accueil parle déjà des photos).
  // Vrai essai du 05/12 (iPhone, Papote ajouté à l'écran d'accueil) : l'appli de l'écran d'accueil n'a rien gardé de
  // Safari, les fiches des membres n'étaient pas encore là à l'ouverture (1,5 s au plus) et le guide disait « dès
  // son arrivée » alors que la tablette était dans la famille depuis une heure. Tant que le serveur n'a pas donné les
  // fiches (rien en mémoire, ou une copie d'avant l'arrivée de la tablette), on attend un peu ; toujours inconnu :
  // le guide attend l'ouverture suivante plutôt que de dire faux.
  if (session.family.installation?.preparee && !tabletMembers.length && membresDuCache) {
    const ouverte = session;
    Promise.race([membresServeur, new Promise((ok) => { setTimeout(ok, 4000); })]).then(() => {
      if (session !== ouverte || membresDuCache || !accueilLibre()) return;
      montrerGuide();
    });
    return;
  }
  // Tablette pas encore arrivée : l'accueil propose déjà d'envoyer des photos, le guide dirait deux fois la même chose.
  if (tabletteEnRoute()) return;
  // Famille en pause, arrêtée ou en deuil : rien ne peut partir. L'envoi, ouvert tout seul, refusait à chaque ouverture
  // (« Papote est en pause. Rien n'a été envoyé »). Le guide viendra si tout reprend.
  if (!abonnementOk(session.family) || enDeuil()) return;
  openAdd('photo', undefined, false, true);
}

// Rien d'autre à l'écran que l'accueil (pas d'appel, de feuille, de fenêtre ni de guide).
function accueilLibre() {
  return !$('view-home').hidden && $('call').hidden && $('incoming').hidden && $('sheet-post').hidden
    && $('sheet-reminder').hidden && !document.querySelector('.dialog-back:not(.closing), .guide-back, #configurer:not(.configurer-sort)');
}

// Famille préparée à la commande dont la tablette n'est vraiment pas encore entrée : seulement d'après les fiches
// données par le serveur. Une copie gardée sur le téléphone peut dater d'avant son arrivée (05/12).
// Fiches pas encore données par le serveur et aucune tablette dans la copie : on ne sait pas encore, rien de grisé.
function appelEnAttente() {
  return membresDuCache && !!session?.family?.installation?.preparee && !tabletMembers.some((m) => m.canCall);
}
// session.pasEncoreLa : le serveur l'a déjà dit depuis l'ouverture (fiches sans tablette, ou colis pas encore arrivé, écrit
// sur la famille et effacé quand elle y entre). Sans ça, un réseau lent ou coupé remettait l'accueil entier, « Appel
// vidéo » compris, à la place de l'attente (31/12).
// Pas après un arrêt (2e passe du 09/12) : commande annulée avant l'envoi, ou tablette rendue et sortie de la famille,
// la carte disait encore « La tablette est en route. À son arrivée, branchez-la » sous « L'abonnement est arrêté ».
function tabletteEnRoute() {
  const fam = session?.family;
  if (fam?.abonnement?.statut === 'resilie' || fam?.colis?.etape === 'annulee') return false;
  // Déjà réglée (reglee, écrit une fois la tablette là) puis sortie de la famille (remise à zéro, perte) : elle n'est plus
  // « en route ». installation.etape ne le dit pas : une famille préparée est « fini » dès la commande.
  // Retour sur l'appli après une minute : les fiches sont redemandées. Le serveur a déjà dit « pas encore là » : l'attente
  // reste, elle laissait place à l'accueil entier un instant (31/12).
  return !!((fam?.installation?.preparee && !fam.reglee) || fam?.chezPapote)
    && (!membresDuCache || attenduePour === session.fid || !!session.pasEncoreLa) && !tabletMembers.length;
}
// Tablette encore chez Papote (préparation du colis, réparation ; Tanguy, 23/12) : dans la famille, mais pour les proches
// elle n'est pas arrivée (jamais « en ligne », pas d'appel). Statut écrit par le serveur (functions/chez-papote.js).
function chezPapote(m, liste = session?.family?.chezPapote) {
  return Object.entries(liste || {}).some(([cle, e]) => cle === m.pairing || cle === m.id || (e.uids || []).includes(m.id));
}

function renderSansAbo() {
  const admin = amFamilyAdmin();
  document.querySelectorAll('.sans-abo-nom').forEach((e) => { const nom = session.family.nomAChoisir ? 'votre proche' : session.family.name; e.textContent = `${deOuD(nom)}${nom}`; });
  document.querySelectorAll('.sans-abo-admin').forEach((e) => { e.hidden = !admin; });
  $('sans-abo-membre').hidden = admin;
  $('sans-abo-changer').hidden = myFamilies.length < 2; // sinon plus aucun chemin vers l'autre famille
  // Un seul bouton plein par écran : « J'ai déjà un abonnement » pour un responsable, sinon « Poser une question ».
  $('sans-abo-aide').className = admin ? 'secondary wide' : 'primary wide';
}

$('sans-abo-changer').addEventListener('click', () => $('family-switch').click());

// Deux choix, un seul volet ouvert à la fois.
for (const quoi of ['deja', 'prendre']) {
  $(`sans-abo-${quoi}`).addEventListener('click', () => {
    $('sans-abo-panel-deja').hidden = quoi !== 'deja';
    $('sans-abo-panel-prendre').hidden = quoi !== 'prendre';
    $(`sans-abo-panel-${quoi}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
document.querySelectorAll('.bell-btn[data-tab]').forEach((b) => b.addEventListener('click', () => ouvrirOnglet(b.dataset.tab)));

// ---------- « Besoin d'aide ? » : l'assistant (Tanguy, 20/11) ----------
// En haut de Réglages, sous les erreurs de connexion, dans les messages d'échec (envoi, appel). Connecté : la page Aide
// (questions fréquentes) avec l'assistant ouvert par-dessus ; pas encore connecté : l'assistant seul, sur la page où
// l'on est. Sans assistant (pas de réseau, script pas chargé) : les questions fréquentes, ou l'adresse e-mail.
// La demande part toute seule (Tanguy, 24/11 : « ça envoie direct c'est mieux ») : la page d'où l'on vient dit déjà
// de quoi il s'agit. Sans demande (page Aide), le chat s'ouvre simplement. Un ancien chat ignore la demande.
function ouvrirAssistant(demande) {
  const connecte = !!session?.family && $('call').hidden && !VUES_PARCOURS.some((v) => !$(v).hidden) && $('loading').hidden;
  const dejaSurAide = !$('view-support').hidden;
  if (connecte) ouvrirOnglet('support');
  else document.body.classList.add('chat-libre');
  try { if (window.papoteChat) { window.papoteChat.ouvrir(typeof demande === 'string' ? demande : undefined); return; } } catch (e) { /* plus bas */ }
  // Assistant pas chargé (hors ligne, ou chat-support.js pas encore là) : connecté, la page Aide qui s'ouvre est le
  // retour visible ; déjà sur l'Aide (« Poser une question »), rien ne bougeait : on le dit
  // (banc du 21/11 : 4 proches ont abandonné sur ce bouton muet).
  if (!connecte || dejaSurAide) notice("L'assistant ne répond pas pour l'instant. Écrivez-nous à contact@mapapote.fr, nous vous répondons vite.");
}
async function noticeAvecAide(message) {
  if (await noticeAide(message) === 'aide') ouvrirAssistant(`J'ai ce message : « ${message} » Que faire ?`);
}
// Un réglage pas enregistré (23/12, Tanguy : « Réessayer » partout où quelque chose ne répond pas) : « Fermer » ou
// « Réessayer », qui refait la même écriture. true si elle a fini par passer, false si la personne a fermé.
// Sans réseau, rien n'est écrit (24/12) : gardé pour plus tard, un vieux réglage aurait pu effacer des heures après celui
// qu'un autre responsable venait de choisir. Réseau qui s'éteint en plein enregistrement : ecrireReglage.
const TEXTE_REGLAGE_RATE = 'Le réglage n\'a pas pu être enregistré. Vérifiez la connexion de ce téléphone, puis touchez « Réessayer ».';
async function enregistrerOuReessayer(ecrire, texte = TEXTE_REGLAGE_RATE) {
  const fid = session?.fid;
  for (;;) {
    try {
      if (horsReseau()) throw new PasDeReseauError();
      const avant = reglagesGardes;
      await ecrire();
      // Dit à la fin : il remplace « Volumes enregistrés », qui n'est pas encore vrai.
      if (reglagesGardes !== avant) toast(TOAST_REGLAGE_GARDE, 4000);
      return true;
    } catch (err) {
      (err?.code === 'pas-de-reseau' ? console.warn : console.error)(err);
      if (!await askConfirm(texte, 'Réessayer', 'Fermer')) return false;
      if (session?.fid !== fid) return false; // passé à une autre famille : ce réglage n'est pas pour elle
    }
  }
}
// La même écriture, faite dans la fenêtre qui l'a demandée (questionFaire) : l'échec s'y affiche, avec « Réessayer ».
const VERIFIER_RESEAU = 'Vérifiez la connexion de ce téléphone.';
async function enregistrerIci(ecrire, titre = 'Le réglage n\'a pas changé', phrase = VERIFIER_RESEAU) {
  try {
    if (horsReseau()) throw new PasDeReseauError();
    return await ecrire();
  } catch (err) {
    (err?.code === 'pas-de-reseau' ? console.warn : console.error)(err);
    throw new Rate(titre, phrase);
  }
}
// Couper un interrupteur : la question, l'attente et la réponse dans une seule fenêtre ; « Annuler », la croix ou un
// échec refermé remettent l'interrupteur allumé. ecrire(dire) rend la réponse à montrer.
async function couper(el, question, ecrire) {
  el.disabled = true;
  try {
    if (!await questionFaire(question, () => enregistrerIci(ecrire), undefined, undefined, null, { tablette: true })) el.checked = true;
  } finally {
    el.disabled = false;
    if (session?.family) renderOptions(); // un autre responsable a pu y toucher pendant la question
  }
}
// L'écriture d'un réglage, 15 s au plus : le serveur ne répond pas alors que le téléphone croit avoir du réseau. Elle est
// déjà dans la mémoire de l'appli et partira d'elle-même : le bouton est rendu et on le dit (comme les rappels,
// agenda.js), au lieu de tourner sans fin. Rend true si le serveur a répondu.
const TOAST_REGLAGE_GARDE = 'Pas de réseau : enregistré dès son retour';
const REGLAGE_FINALEMENT_REFUSE = 'Votre dernier changement n\'a pas pu être enregistré. Refaites-le, s\'il vous plaît.';
let reglagesGardes = 0;
async function ecrireReglage(ecriture, dire = true) {
  let minuterie;
  const parti = await Promise.race([ecriture.then(() => true), new Promise((r) => { minuterie = setTimeout(() => r(false), 15_000); })])
    .finally(() => clearTimeout(minuterie));
  if (!parti) {
    if (dire) { reglagesGardes++; toast(TOAST_REGLAGE_GARDE, 4000); }
    // « Enregistré dès son retour » a été dit : refusé finalement, ça se dit aussi (25/12).
    ecriture.catch((err) => { console.warn('Réglage : écriture en attente non autorisée', err); toast(REGLAGE_FINALEMENT_REFUSE, 6000); });
  }
  return parti;
}
// « Besoin d'aide ? » de Réglages et de Mon profil ouvre la page Aide, sans lancer l'assistant (Tanguy, 27/11) : on y
// lit d'abord les réponses toutes prêtes ; « Poser une question » est là si elles ne suffisent pas.
document.querySelectorAll('[data-aide]').forEach((b) => b.addEventListener('click', () => {
  if (b.classList.contains('aide-pastille')) ouvrirOnglet('support');
  else ouvrirAssistant(b.dataset.aide || undefined);
}));

// « Un gros problème avec la tablette ? » (ap59, Tanguy 21/12) : écran cassé, tablette éteinte pour de bon, perdue ou
// volée. La demande guidée à l'équipe s'ouvre tout droit sur le bon sujet (photo demandée pour la casse) ; « Elle ne
// s'allume plus » montre d'abord les deux gestes à faire sur place. Chat ancien ou pas chargé : l'assistant, avec la
// phrase toute prête.
const GROS_PB = {
  ecran: { motif: 'ecran', question: 'L\u2019écran de la tablette est cassé ou la tablette est abîmée. Que faire ?' },
  allume: { motif: 'panne', question: 'La tablette ne s\u2019allume plus. Que faire ?' },
  vol: { motif: 'vol', question: 'La tablette est perdue ou a été volée. Que faire ?' },
};
function prevenirEquipe(cas) {
  const c = GROS_PB[cas];
  try { if (window.papoteChat?.contacter && window.papoteChat.contacter(c.motif)) return; } catch (e) { /* plus bas */ }
  ouvrirAssistant(c.question);
}
document.querySelectorAll('[data-gros-pb]').forEach((b) => b.addEventListener('click', async () => {
  const cas = b.dataset.grosPb;
  if (cas === 'allume') {
    const ok = await askConfirm('La tablette ne s\u2019allume plus ?\nÀ faire par quelqu\u2019un à côté d\u2019elle. Toujours rien après ? Prévenez l\u2019équipe.\n1. Branchez-la sur son chargeur et attendez 30 minutes.\n2. Gardez le doigt 3 secondes sur le bouton d\u2019allumage, sur le côté.', 'Prévenir l\u2019équipe', 'Fermer');
    if (!ok) return;
  }
  prevenirEquipe(cas);
}));

// Un message d'alerte ou d'erreur ne s'affiche plus en un pavé tout en gras (contrôle mesuré du 24/11 : jusqu'à 5
// lignes) : la première phrase, le fait, reste en gras ; la suite passe en texte normal. Fait une fois pour tous les
// messages, quel que soit l'endroit qui les écrit ; le texte lu (textContent) ne change pas.
const ALERTES = '.error, .activity.warn, .activity.calme, .seen, .abo-banner > p, .doublon';
function faitPuisSuite(el) {
  if (!el || el.children.length) return;
  const m = /^(.+?[.!?])(\s+\S[\s\S]*)$/.exec(el.textContent);
  el.dataset.suite = el.textContent;
  if (!m) return;
  const suite = document.createElement('span');
  suite.className = 'alerte-suite';
  suite.textContent = m[2];
  el.replaceChildren(m[1], suite);
  el.dataset.suite = el.textContent;
}
new MutationObserver((ms) => {
  for (const m of ms) {
    const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest?.(ALERTES);
    if (el && !el.querySelector(':scope > :not(.alerte-suite)')) {
      if (el.children.length && el.dataset.suite === el.textContent) continue;
      if (el.children.length) el.textContent = el.textContent; // réécrit par-dessus notre découpe : on repart du texte
      faitPuisSuite(el);
    }
  }
}).observe(document.body, { subtree: true, childList: true, characterData: true });
document.querySelectorAll(ALERTES).forEach(faitPuisSuite);
garderLesNomsEntiers(); // après la découpe des alertes, qui part du texte seul

// Notifications n'en est plus un : page à part avec une flèche retour, sans barre du bas (Tanguy, 23/11). L'Aide en
// est un depuis le 07/12 (dans la barre du bas).
const VUES_ONGLETS = ['profile', 'support'];

// Une notification touchée ouvre ce dont elle parle (audit des touchers, 17/11 : rien ne se passait) ; un appel :
// l'accueil, où sont les tuiles d'appel.
// Et l'élément précis (Tanguy, 16/12 : « ça fasse scintiller l'élément en question ») : la photo, la vidéo ou le message
// dans son fil, le proche arrivé dans « La famille » (avant : la page Réglages, sur « La tablette »), s'éclairent un
// instant ; un appel manqué propose de rappeler (fenêtre de confirmation), un SOS rouvre sa fenêtre.
function ouvrirMembres() {
  panneauDemande = 'famille';
  try { openPage('settings'); } finally { panneauDemande = null; }
  reglagesPanneau = 'famille';
  majReglagesChoix('view-settings');
}
$('invite-voir-membres')?.addEventListener('click', () => { ouvrirMembres(); allerA(() => $('members')); });
// Touchée deux fois vite : le 2e toucher tombait sur la page qui vient de s'ouvrir (photo ouverte en grand, menu d'un
// proche avec « Retirer de la famille »). Au même endroit et dans la foulée, il est ignoré.
let notifTouchee = null;
document.addEventListener('click', (e) => {
  const t = notifTouchee;
  if (t && e.isTrusted && !e.target.closest('#notifs') && e.timeStamp - t.timeStamp < 400 && Math.hypot(e.clientX - t.clientX, e.clientY - t.clientY) < 40) { e.preventDefault(); e.stopPropagation(); }
}, true);
$('notifs').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.notif-body')) { e.preventDefault(); e.target.click(); }
});
$('notifs').addEventListener('click', (e) => {
  const li = e.target.closest('li.notif');
  if (!li?.dataset.page) return;
  notifTouchee = e;
  const { post, membre, rappeler, sos, sosFin, rappel, anniv } = li.dataset;
  // Appel manqué, SOS : la fenêtre « Rappeler … ? » (ou celle du SOS) s'ouvre tout de suite par-dessus les
  // notifications, sans repasser par l'accueil (Tanguy, 16/12 : « la popup doit directement apparaître »).
  // Un SOS auquel quelqu'un a répondu : la fenêtre dit qui, jamais « Personne n'a pu répondre » (31/12).
  if (sos) { offerCallBack({ quand: Number(sos) || 0, fini: sosFin ? JSON.parse(sosFin) : null, cloche: true }); return; }
  if (rappeler) { offerCallBack(); return; }
  // Appel décroché (« Mamie a appelé Thomas ») : le toucher propose d'appeler Mamie, au lieu de ramener à l'accueil sans
  // un mot (Tanguy, 31/12).
  if (li.dataset.appeler) { offerCallBack(null, 'Appeler'); return; }
  if (li.dataset.page === 'home') {
    if (niveau() > 0) history.back(); else goHome();
    return;
  }
  if (membre) {
    // Directement sur « La famille » (comme ouvrirReglages), mais empilée au-dessus des notifications : « retour » y
    // ramène (ouvrirReglages, fait pour la barre du bas, aurait remplacé l'onglet Notifications).
    ouvrirMembres();
    allerA(() => membreVisible(membre));
    return;
  }
  // Ancienne notification (25/12) : l'envoi est plus loin que les premiers chargés par sa page.
  envoiVise = post ? rangEnvoi(post) : 0;
  try { openPage(li.dataset.page); } finally { envoiVise = 0; }
  if (post) allerA(() => $(li.dataset.page).querySelector(`li[data-post="${CSS.escape(post)}"]`), li.dataset.page);
  else if (rappel) allerA(() => ligneVisible($('reminders').querySelector(`li[data-rappel="${CSS.escape(rappel)}"]`)), li.dataset.page);
  else if (anniv) allerA(() => ligneVisible($('birthdays').querySelector(`li[data-anniv="${CSS.escape(anniv)}"]`))); // la page ouverte est « agenda », pas « anniversaires »
});

// Cinq lignes, puis « Voir les plus anciennes » (Tanguy, 31/12). Une fois touché, la suite vient toute seule en
// arrivant en bas (Tanguy, 25/12), avec les mêmes points que les photos. Le bouton reste
// pour une liste plus courte que l'écran, et après un échec : pas de nouvel essai en boucle tant qu'il n'est pas touché
// ou que le réseau n'est pas revenu.
let anciennesRatees = false;
async function suiteDesNotifs() {
  try {
    const ajoutees = await voirAnciennes();
    anciennesRatees = false;
    $('notifs-plus').textContent = 'Voir les plus anciennes';
    if (ajoutees) guetNotifs.revoir();
  } catch (err) {
    anciennesRatees = true;
    console.warn('Notifications plus anciennes illisibles', err);
    $('notifs-plus').textContent = 'Réessayer';
    toast('Les plus anciennes n\'ont pas pu être chargées.', 4000);
  }
}
const guetNotifs = guetterBout($('notifs-suite'), () => {
  if (!anciennesRatees && notifsDepliees() && window.scrollY > 0 && !$('notifs-plus').hidden) suiteDesNotifs();
});
$('notifs-plus').addEventListener('click', suiteDesNotifs);
addEventListener('online', () => { if (anciennesRatees) { anciennesRatees = false; $('notifs-plus').textContent = 'Voir les plus anciennes'; guetNotifs.revoir(); } });


// Amène à l'écran l'élément que trouve `chercher` (il peut arriver un peu après l'ouverture de la page : fil des photos
// qui se charge), puis l'éclaire doucement deux fois. Rien s'il n'arrive pas en 4 s (envoi supprimé, trop ancien pour
// le fil chargé) : on reste simplement sur la page. Une autre page ouverte entre-temps : on s'arrête.
// À chaque notification touchée, pas seulement la première (Tanguy, 26/12) : sur une page déjà ouverte une fois, la
// ligne de la dernière visite est encore là, elle s'éclairait, puis la liste redessinée aussitôt la remplaçait par une
// ligne éteinte. L'élément est donc recherché tout au long de l'éclat, et sa remplaçante prend la suite.
const ECLAT_MS = 2700;
const eclatAllume = (ms) => ms < 750 || (ms >= 1250 && ms < 2000);
let eclatEnCours = null; // une notification touchée pendant l'éclat d'une autre : seule la dernière s'éclaire
function allerA(chercher, surPage = page) {
  eclatEnCours?.();
  const ici = session;
  let essais = 16;
  let el = null;
  let debut = 0;
  let minuteur = 0;
  const eteindre = () => el?.classList.remove('eclaire-pret', 'eclaire-notif');
  const arreter = () => { clearTimeout(minuteur); eteindre(); eclatEnCours = null; };
  const montrer = () => el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const suivre = () => {
    if (session !== ici || page !== surPage) { arreter(); return; }
    // Retour à l'accueil encore en route (papoteAller) : il remettrait la page en haut, on attend qu'il soit fini.
    const trouve = allerEnAttente ? null : chercher();
    if (!debut && !trouve) {
      if ((essais -= 1) > 0) minuteur = setTimeout(suivre, 250); else arreter();
      return;
    }
    if (!debut) debut = performance.now();
    const ms = performance.now() - debut;
    if (ms >= ECLAT_MS) { arreter(); return; }
    if (trouve && trouve !== el) {
      eteindre();
      el = trouve;
      // Deux allumages doux (transitions de .eclaire-pret, famille.css), puis plus rien. Jamais l'animation de la ligne :
      // la remplacer rejouait son arrivée à la fin (photo qui disparaissait d'un coup, Tanguy 17/12).
      el.classList.add('eclaire-pret');
      el.offsetWidth;
      // La liste redessinée a pu déplacer la ligne ; plus tard, la personne fait peut-être défiler elle-même.
      // Au dessin suivant : les messages redessinés descendent d'abord tout en bas (renderMessages).
      if (ms < 1250) requestAnimationFrame(montrer);
    }
    el.classList.toggle('eclaire-notif', eclatAllume(ms));
    minuteur = setTimeout(suivre, 50);
  };
  eclatEnCours = arreter;
  requestAnimationFrame(() => { if (eclatEnCours === arreter) suivre(); });
}

// Sur un onglet de la barre du bas : Photos ou Messages ouverts par la barre, Notifications, Profil, Aide.
function surUnOnglet() {
  return document.body.classList.contains('depuis-barre') || VUES_ONGLETS.some((v) => !$(`view-${v}`).hidden);
}

// Notifications, Profil, Aide : une entrée d'historique au-dessus de l'accueil, remplacée d'un onglet à l'autre.
// depuisBarre : touché dans la barre du bas (on change d'onglet) ; sinon un bouton de la page (« Besoin d'aide ? »).
function ouvrirOnglet(nom, depuisBarre = false) {
  // Déjà sur cette page (« Poser une question » depuis l'Aide, double toucher) : rien à empiler, sinon
  // il fallait autant de « retour » que de touchers pour quitter l'Aide (Tanguy, 27/11).
  if (history.state?.vue === nom && !$(`view-${nom}`).hidden) return;
  const etat = depuisBarre ? { vue: nom, barre: true } : { vue: nom };
  // Notifications : page à part (flèche retour), toujours empilée au-dessus de la page d'où l'on vient. L'Aide est un
  // onglet de la barre du bas depuis le 07/12 (Tanguy : « c'est vraiment ça qui peut coûter de l'argent ») : d'un
  // onglet à l'autre, elle remplace l'entrée, comme Photos ou Réglages ; « retour » ramène à l'accueil.
  // Ouverte par « Besoin d'aide ? » (Réglages, Mon profil) : empilée, « retour » ramène à la page d'où l'on vient.
  // Barre du bas comprise (Tanguy, 16/12) : empilée, « retour » ramène à l'écran d'avant, à la même place.
  noterDefilement();
  empiler(etat);
  stopPage?.();
  stopPage = null;
  page = null;
  show(`view-${nom}`, depuisBarre);
  if (nom === 'support') majVersionAide();
}

// Bas de la page Aide : « Version du 8 décembre à 22 h 24 · 3e2e1d8 · Tablette 2.99.133 » (Tanguy, 08/12), pour qu'une
// famille puisse la donner si elle nous contacte. web/version.json est écrit à chaque publication (outils/web/version.mjs).
// Lu une fois ; sans réseau ou sans ce fichier, la ligne ne s'affiche pas.
let versionAppli;
async function majVersionAide() {
  if (versionAppli === undefined) {
    versionAppli = null;
    try {
      const r = await fetch('version.json', { cache: 'no-store' });
      const v = r.ok ? await r.json() : null;
      const d = v && new Date(v.publieeLe || v.date);
      if (v?.sha && d && !Number.isNaN(d.getTime())) versionAppli = `Version du ${avec1er(d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))} à ${heureFr(d)} · ${String(v.sha).slice(0, 7)}`;
    } catch { versionAppli = undefined; /* pas de réseau : on réessaiera à la prochaine ouverture de l'Aide */ }
  }
  let tablette = '';
  try { tablette = targetTablet()?.appVersion || ''; } catch { /* pas encore de famille */ }
  const texte = [versionAppli, tablette && `Tablette ${tablette}`].filter(Boolean).join(' · ');
  $('aide-version').textContent = texte;
  $('aide-version').hidden = !texte;
}

// Réglages (barre du bas, Tanguy 20/11) : trois choix en haut des deux pages. « La tablette » (réglages de la tablette,
// responsables seulement) et « La famille » (membres, demandes, inviter) sont deux panneaux de la page Réglages ;
// « Mon profil » est l'onglet Profil. La barre ouvre toujours le premier choix : « La tablette » pour un responsable,
// « La famille » pour un proche (il n'a rien à régler sur la tablette).
let reglagesPanneau = 'tablette';
let panneauDemande = null; // le choix à ouvrir, le temps que la page Réglages s'ouvre
const panneauReglages = () => (reglagesPanneau === 'tablette' && !amFamilyAdmin() ? 'famille' : reglagesPanneau);
function majReglagesChoix(view = $('view-profile').hidden ? 'view-settings' : 'view-profile') {
  // Page ouverte : le panneau montré reste le même si mes droits changent sous mes yeux (un proche sur « La famille »
  // nommé responsable ne saute pas sur « La tablette » ; le choix apparaît, c'est tout).
  if (!$('view-settings').hidden && session?.family) reglagesPanneau = panneauReglages();
  const actif = view === 'view-profile' ? 'profil' : panneauReglages();
  const admin = amFamilyAdmin();
  document.querySelectorAll('[data-reglages-choix]').forEach((b) => {
    b.classList.toggle('active', b.dataset.reglagesChoix === actif);
    b.setAttribute('aria-pressed', String(b.dataset.reglagesChoix === actif));
    if (b.dataset.reglagesChoix === 'tablette') b.hidden = !admin;
  });
  document.querySelectorAll('[data-reglages-panneau]').forEach((p) => {
    const montre = p.dataset.reglagesPanneau === panneauReglages();
    // Le panneau qui remplace l'autre arrive en fondu (pas à l'ouverture de la page : elle a déjà le sien).
    if (montre && p.hidden && !$('view-settings').hidden) entrer(p);
    p.hidden = !montre;
  });
  placerIndicateur($(view).querySelector('.reglages-choix'));
}
// Le fond bleu des trois choix (Tanguy, 05/12 : de « Mon profil » à « La famille », le bleu passait par « La
// tablette » et clignotait avant de se poser). Chaque page a ses trois choix ; un seul fond bleu, posé sous le choix en
// cours, glisse d'un trait de l'ancien choix au nouveau, même d'une page à l'autre (même place à l'écran).
const poseTimers = new Map(); // le fond qui glisse, jusqu'à son arrivée (placerIndicateur)
function placerIndicateur(groupe) {
  const actif = groupe?.querySelector('.seg.active');
  if (!actif || !actif.offsetWidth) return;
  const segs = [...groupe.querySelectorAll('.seg')];
  const poser = (b) => {
    groupe.style.setProperty('--choix-x', `${b.offsetLeft}px`);
    groupe.style.setProperty('--choix-y', `${b.offsetTop}px`);
    groupe.style.setProperty('--choix-w', `${b.offsetWidth}px`);
    groupe.style.setProperty('--choix-h', `${b.offsetHeight}px`);
  };
  const depart = indicateurChoix && segs.find((b) => b.dataset.reglagesChoix === indicateurChoix && !b.hidden);
  indicateurChoix = actif.dataset.reglagesChoix;
  if (depart === actif && groupe.classList.contains('indicateur')) {
    poser(actif);
    if (!poseTimers.has(groupe)) groupe.classList.add('pose');
    return;
  }
  // Le départ tel qu'il était à l'écran (fond et couleurs de l'ancien choix), sans animation ; puis le glissement.
  clearTimeout(poseTimers.get(groupe));
  poseTimers.delete(groupe);
  groupe.classList.add('indicateur', 'sans-glisse');
  groupe.classList.remove('pose');
  const glisse = !!depart && depart !== actif;
  if (glisse) segs.forEach((b) => b.classList.toggle('active', b === depart));
  poser(depart || actif);
  void getComputedStyle(depart || actif).color;
  groupe.classList.remove('sans-glisse');
  segs.forEach((b) => b.classList.toggle('active', b === actif));
  poser(actif);
  // Arrivé : le choix reprend son propre fond bleu (le fond qui glisse s'efface dessous, rien ne bouge à l'écran). Le
  // texte blanc est ainsi sur un fond qui est le sien, comme partout ailleurs (balayage des gestes : contraste).
  if (!glisse) { groupe.classList.add('pose'); return; }
  poseTimers.set(groupe, setTimeout(() => { poseTimers.delete(groupe); groupe.classList.add('pose'); }, 320));
}
// Texte agrandi, téléphone tourné, police arrivée après : le fond suit son choix.
const suivreTaille = new ResizeObserver(() => {
  const g = VUES_REGLAGES.map($).find((v) => !v.hidden)?.querySelector('.reglages-choix.indicateur');
  const b = g?.querySelector('.seg.active');
  if (!b?.offsetWidth) return;
  g.style.setProperty('--choix-x', `${b.offsetLeft}px`);
  g.style.setProperty('--choix-w', `${b.offsetWidth}px`);
});
document.querySelectorAll('.reglages-choix').forEach((g) => suivreTaille.observe(g));
// Le haut de Réglages (en-tête, titre, les trois choix) ne bouge jamais d'un choix à l'autre (Tanguy, 02/12).
// La page un peu descendue quand on touche un choix : elle reste exactement où elle est (avant, elle remontait d'un
// coup et tout le haut sautait sous le doigt). Les trois choix déjà sortis de l'écran : on repart du haut.
const VUES_REGLAGES = ['view-settings', 'view-profile'];
function defilementAGarder() {
  const v = VUES_REGLAGES.map($).find((x) => !x.hidden);
  const choix = v?.querySelector('.reglages-choix');
  if (!choix || !window.scrollY) return 0;
  return choix.getBoundingClientRect().bottom > v.querySelector('.page-head').getBoundingClientRect().bottom + 8 ? window.scrollY : 0;
}
function resterEnHaut(view, y = 0) {
  for (const v of VUES_REGLAGES) $(v).querySelector('.page-pad').style.minHeight = '';
  if (y > 0) {
    // Le nouveau contenu est plus court que l'écran : la page garde de quoi rester à la même place.
    const pad = $(view).querySelector('.page-pad');
    const bas = parseFloat(getComputedStyle($(view)).paddingBottom) || 0;
    pad.style.minHeight = `${Math.ceil(y + window.innerHeight - bas - (pad.getBoundingClientRect().top + window.scrollY))}px`;
  }
  window.scrollTo(0, y);
}
// Ce qui est sous les trois choix arrive en fondu doux ; le haut reste tel quel.
function fonduSousLesChoix(view) {
  if (view === 'view-settings') { const p = document.querySelector('[data-reglages-panneau]:not([hidden])'); if (p) entrer(p); return; }
  const v = $(view);
  v.classList.remove('entre-dessous');
  v.offsetWidth;
  v.classList.add('entre-dessous');
}
function ouvrirReglages(choix = 'tablette') {
  if (choix === 'profil') { ouvrirOnglet('profile'); return; }
  // Déjà sur la page Réglages : on change de panneau sur place, sans toucher à l'historique.
  const dejaLa = !$('view-settings').hidden;
  const garde = defilementAGarder(); // aussi en venant de « Mon profil » : même haut, même place
  if (!dejaLa) {
    noterDefilement();
    // Le bon panneau dès l'ouverture : avant, la page s'ouvrait un instant sur « La tablette » (en bleu) puis
    // passait sur « La famille » (Tanguy, 05/12).
    panneauDemande = choix === 'famille' ? 'famille' : 'tablette';
    try { openPage('settings', true, true); } finally { panneauDemande = null; }
  }
  reglagesPanneau = choix === 'famille' ? 'famille' : 'tablette';
  majReglagesChoix('view-settings');
  if (dejaLa || garde) resterEnHaut('view-settings', garde);
}
// Une liste de lignes dont tout est caché disparaît (sinon un cadre vide). Fait ici et pas en CSS avec :has(), que
// Safari ne recalcule pas toujours quand une ligne réapparaît.
document.querySelectorAll('.rg-liste, .rg-abo-corps').forEach((liste) => {
  const maj = () => liste.classList.toggle('rg-vide', ![...liste.children].some((c) => !c.hidden));
  maj();
  new MutationObserver(maj).observe(liste, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
});
// Une carte de Réglages à montrer (assistant, raccourcis) : son panneau d'abord.
function montrerPanneauDe(el) {
  const p = el?.closest?.('[data-reglages-panneau]');
  if (p) { reglagesPanneau = p.dataset.reglagesPanneau; majReglagesChoix('view-settings'); }
}
// Les trois choix (La tablette, La famille, Mon profil) sont des écrans : chacun a son entrée d'historique, le Retour
// du téléphone ramène au choix vu juste avant (Tanguy, 16/12).
document.querySelectorAll('[data-reglages-choix]').forEach((b) => b.addEventListener('click', () => {
  if (b.classList.contains('active')) return;
  const vers = b.dataset.reglagesChoix;
  const de = $('view-profile').hidden ? panneauReglages() : 'profil';
  const n0 = niveau();
  const ancien = { ...history.state, panneau: de };
  history.replaceState(ancien, '');
  ouvrirReglages(vers);
  // Le choix s'est fait sur place ou en remplaçant l'entrée : on remet l'ancienne et on empile la nouvelle.
  if (niveau() === n0) {
    const nouveau = { ...history.state };
    history.replaceState(ancien, '');
    history.pushState({ ...nouveau, niveau: n0 + 1 }, '');
  }
  history.replaceState({ ...history.state, panneau: vers }, '');
}));
// Aide : un seul sujet et une seule question ouverts à la fois (Tanguy, 16/12 et 31/12). La ligne touchée ne bouge pas
// quand ce qui était ouvert au-dessus d'elle se replie. Un sujet replié oublie sa question ouverte.
document.querySelectorAll('.faq').forEach((faq) => faq.addEventListener('toggle', (e) => {
  const d = e.target;
  if (!d.open) { d.querySelectorAll('details[open]').forEach((x) => { x.open = false; }); return; }
  const haut = d.getBoundingClientRect().top;
  faq.querySelectorAll('details[open]').forEach((x) => { if (x !== d && !x.contains(d)) x.open = false; });
  const ecart = d.getBoundingClientRect().top - haut;
  if (ecart) window.scrollBy(0, ecart);
}, true));

// Le refermer se replie en douceur, comme il s'ouvre (31/12) : le navigateur, lui, cache la réponse d'un coup.
document.querySelectorAll('.faq').forEach((faq) => faq.addEventListener('click', (e) => {
  const d = e.target.closest('summary')?.parentElement;
  if (!d?.open) return;
  e.preventDefault();
  if (d.classList.contains('se-replie')) return;
  d.classList.add('se-replie'); // la flèche tourne tout de suite
  replier([...d.children].filter((x) => x.localName !== 'summary'), () => { d.open = false; d.classList.remove('se-replie'); });
}));

// Barre du bas : on change d'onglet sans empiler l'historique.
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    const surOnglet = surUnOnglet();
    if (btn.id === 'nav-reglages') { ouvrirReglages(); return; }
    if (btn.dataset.page) { closeSheets(); closeViewer(); noterDefilement(); openPage(btn.dataset.page, true, true); return; }
    // Accueil depuis un onglet : comme « retour », l'entrée de l'onglet est juste au-dessus de l'accueil.
    // Aide ouverte par « Besoin d'aide ? » au-dessus de Réglages (deux entrées) : on redescend d'un coup sur l'accueil.
    if (btn.dataset.tab === 'home') { fermerReglagesOuverts(); if (surOnglet && niveau() <= 1) history.back(); else goHome(); return; }
    ouvrirOnglet(btn.dataset.tab, true);
  });
});

// Barre du bas : un toucher qui glisse un peu compte quand même (Tanguy, 21/12 : « il faut que je clique 2 fois sur
// Aide, Réglages ou Photos »). Un doigt qui bouge de plus de quelques pixels pendant le toucher (pouce pressé, téléphone
// tenu d'une main) faisait défiler la page de dessous : le téléphone annulait le toucher, aucun clic, rien ne se passait.
// La barre ne fait plus défiler la page (touch-action: none, famille.css), et le doigt levé sur le même bouton, à
// moins de 40 px de là où il s'est posé, vaut un toucher : le clic est fait à la main dès le doigt levé.
// Le vrai clic qui arrive ensuite n'agit pas une 2e fois.
const NAV_GLISSE_PX = 40;
let navDoigt = null; // { id, bouton, x, y }
let navClicFait = null; // { bouton, t } : clic fait à la main, le vrai qui suivrait est ignoré
$('nav').addEventListener('pointerdown', (e) => {
  const bouton = e.target.closest('.nav-item');
  navDoigt = bouton && e.isPrimary ? { id: e.pointerId, bouton, x: e.clientX, y: e.clientY } : null;
});
$('nav').addEventListener('pointerup', (e) => {
  const d = navDoigt;
  navDoigt = null;
  if (!d || d.id !== e.pointerId || e.pointerType === 'mouse') return;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > NAV_GLISSE_PX) return;
  const sous = document.elementFromPoint(e.clientX, e.clientY)?.closest('.nav-item');
  if (sous !== d.bouton || !d.bouton.isConnected || $('nav').hidden) return;
  // Le clic est fait tout de suite, au doigt levé (Tanguy, 22/12 : « quand je suis en train de scroll dans image et que
  // je clique sur Réglages, il y a une micro latence »). Un toucher qui arrête une liste encore lancée ne donne jamais de
  // vrai clic (le téléphone le prend pour « arrêter le défilement ») : on attendait 120 ms ce clic avant de le faire à
  // la main. Le vrai clic, s'il vient quand même, est ignoré (navClicFait, ci-dessous).
  navClicFait = { bouton: d.bouton, t: performance.now() };
  d.bouton.click();
});
$('nav').addEventListener('pointercancel', () => { navDoigt = null; });
window.addEventListener('click', (e) => {
  const f = navClicFait;
  if (!f || !e.isTrusted || !f.bouton.contains(e.target)) return;
  navClicFait = null;
  if (performance.now() - f.t < 800) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

$('btn-invite').addEventListener('click', () => openPage('invite'));
$('btn-invite-famille').addEventListener('click', () => openPage('invite'));

document.querySelectorAll('.tile[data-page]').forEach((tile) => {
  // Réglages s'ouvre comme depuis la barre du bas (barre visible, pas de flèche) : sinon la flèche disparaissait en
  // passant sur « Mon profil » et le titre sautait (Tanguy, 23/11).
  // Photos aussi (cohérence, 23/11) : la page est dans la barre du bas, elle a donc toujours la même tête, barre
  // visible et pas de flèche, qu'on vienne de la tuile ou de la barre.
  tile.addEventListener('click', () => {
    if (tile.dataset.page === 'settings') ouvrirReglages();
    else openPage(tile.dataset.page, true, tile.dataset.page === 'photos');
  });
});
// Double toucher sur une case de l'accueil : le 2e tombait sur la page à peine ouverte, au même endroit (« Photos »
// ouvrait une photo en grand, « Vidéos » une vidéo ou ses réactions). Il est ignoré, comme dans une fenêtre (ui.js).
let quitteAccueil = null; // { x, y, t } du toucher qui vient de quitter l'accueil
$('view-home').addEventListener('click', (e) => {
  if (e.isTrusted && e.detail && $('view-home').hidden) quitteAccueil = { x: e.clientX, y: e.clientY, t: e.timeStamp };
});
window.addEventListener('click', (e) => {
  const q = quitteAccueil;
  if (!q || !e.isTrusted || !e.detail) return;
  quitteAccueil = null;
  if (!$('view-home').hidden || e.timeStamp - q.t >= 500 || Math.hypot(e.clientX - q.x, e.clientY - q.y) >= 40) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
// La flèche de la page et « Accueil » de la barre quittent la page, même avec un réglage ouvert : il est refermé d'abord
// (sinon le Retour, qui referme un réglage ouvert depuis le 07/12, s'arrêtait là).
function fermerReglagesOuverts() {
  document.querySelectorAll('.setting.editing').forEach((c) => closeSetting(c));
}
document.querySelectorAll('.page .back').forEach((btn) => {
  btn.addEventListener('click', () => { fermerReglagesOuverts(); history.back(); });
});

// Chaque entrée d'historique connaît sa hauteur au-dessus de l'accueil (niveau).
const niveau = () => history.state?.niveau || 0;
function empiler(etat) { history.pushState({ ...etat, niveau: niveau() + 1 }, ''); }
// Avant d'empiler une page (« Besoin d'aide ? », la cloche) : la page quittée note où elle en était, « retour » y ramène
// (Tanguy, 08/12 : « tant que le back renvoie bien au bon endroit »).
function noterDefilement() {
  if (!history.state) return;
  const defil = Math.round(window.scrollY);
  history.replaceState({ ...history.state, defil }, '');
}
function revenirAuDefilement(etat) {
  if (!etat?.defil) return;
  requestAnimationFrame(() => window.scrollTo(0, etat.defil));
}
function remplacer(etat) { history.replaceState({ ...etat, niveau: niveau() }, ''); }

// Retours faits par l'app (history.forward, history.go) : leur popstate ne change rien à l'écran.
let retoursAnnules = 0;
// À faire une fois ce history.forward() revenu : le navigateur y remet la place de défilement de l'entrée retrouvée
// (celle de l'écran qu'on quittait), ce qui effaçait la place rendue juste avant (Retour du téléphone sur « Rejoindre
// une famille », CI du lot u 10/12 : Mon profil revenait tout en haut).
let apresRetourAnnule = null;
function annulerRetour(apres = null) {
  retoursAnnules++;
  apresRetourAnnule = apres;
  history.forward();
}
// Fermer d'elle-même (sans toucher) la fenêtre d'envoi ou la photo en grand : directement, jamais par un « retour ».
// Un SOS ou un appel de Mamie arrivé par-dessus prenait ce retour pour lui : le SOS se fermait tout seul, et la fenêtre
// d'envoi restait ouverte avec une photo déjà partie (01/01).
const autreChoseDessus = () => !$('call').hidden || !$('incoming').hidden || !!document.querySelector('.dialog-back:not(.closing)');
function refermer(cle) {
  const entree = !!history.state?.[cle];
  if (cle === 'viewer') closeViewer(); else closeSheets();
  if (entree) { retoursAnnules++; history.back(); }
}
function redescendreSurAccueil() {
  const n = niveau();
  if (!n) return;
  retoursAnnules++;
  history.go(-n);
}

window.addEventListener('popstate', (e) => {
  if (retoursAnnules > 0) {
    retoursAnnules--;
    const apres = apresRetourAnnule;
    apresRetourAnnule = null;
    if (apres) requestAnimationFrame(apres);
    return;
  }
  // Une liste de choix déroulée (jour, heure…) : « retour » la replie seulement (avant : la page partait avec).
  if (fermerListeOuverte()) { annulerRetour(); return; }
  // Une fenêtre de l'app (question, menu, réglage) : « retour » vaut la croix, l'écran ne bouge pas.
  if (fermerFenetre()) { annulerRetour(); return; }
  // Une question ouverte dans l'Aide : « retour » la referme seulement (Tanguy, 16/12), puis son sujet.
  const question = [...document.querySelectorAll('section[id^="view-"]:not([hidden]) .faq details[open]')].pop();
  if (question) { question.open = false; annulerRetour(); return; }
  // L'assistant ouvert en plein écran (bulle chat-support.js) : « retour » le referme, l'écran derrière ne bouge pas
  // (07/12). Une ancienne bulle n'a pas estOuvert : rien ne change.
  // Retour (Tanguy, 17/12) : la demande à l'équipe ouverte dans le chat se referme d'abord (retour()), puis le chat.
  try { if (window.papoteChat?.estOuvert?.()) { if (window.papoteChat.retour) window.papoteChat.retour(); else window.papoteChat.fermer(); annulerRetour(); return; } } catch (err) { /* bulle pas chargée */ }
  // Appel en cours ou qui sonne : « retour » ne fait rien (Raccrocher).
  if (!$('call').hidden || !$('incoming').hidden) { annulerRetour(); return; }
  // Pages pleines posées sur l'accueil (« Configurer », petit guide, « Réglons la tablette ») : leur flèche s'il y en a
  // une ; à la première page, « retour » ne fait rien.
  const pleine = document.querySelector('.guide-back') || $('configurer');
  if (pleine) { const b = pleine.querySelector('.pas-retour, .fete-tard'); if (b && !b.hidden) b.click(); annulerRetour(); return; }
  // Une feuille ou la visionneuse ouverte se ferme d'abord.
  if (premier && premiereChoisie()) { annulerRetour(); retirerTout(); return; } // retour à la première page
  if (!$('viewer').hidden || !$('sheet-post').hidden || !$('sheet-reminder').hidden || !$('sheet-wifi').hidden || !$('sheet-zip').hidden) {
    closeSheets();
    closeViewer();
    return;
  }
  // Connexion, installation, rejoindre une famille… : pas de page derrière, l'écran garde sa place.
  const parcours = VUES_PARCOURS.find((v) => !$(v).hidden);
  if (parcours && retourParcours(parcours)) {
    const y = parcours === 'view-join' ? defilRetourRejoindre : null;
    defilRetourRejoindre = null;
    annulerRetour(y === null ? null : () => window.scrollTo(0, y));
    return;
  }
  // Sous l'accueil : « Voulez-vous quitter Papote ? », partout (Tanguy, 16/12).
  if (e.state?.sortie) { proposerDeQuitter(true); return; }
  // Retour vers un onglet (Profil, depuis « Abonnement et paiement ») : on y revient, à la même carte.
  if (e.state?.vue && session) {
    stopPage?.();
    stopPage = null;
    page = null;
    show(`view-${e.state.vue}`, !!e.state.barre);
    if (e.state.carte) $(e.state.carte).scrollIntoView({ block: 'start' });
    else revenirAuDefilement(e.state);
    return;
  }
  const next = e.state?.page;
  // Retour vers un autre des trois choix de Réglages (« La tablette » après « La famille ») : ce choix-là.
  if (next === 'settings' && e.state.panneau && e.state.panneau !== 'profil') reglagesPanneau = e.state.panneau;
  if (next && session) { openPage(next, false, !!e.state.onglet); revenirAuDefilement(e.state); }
  else goHome();
});

const VUES_PARCOURS = ['view-bienvenue', 'view-login', 'view-code', 'view-link-email', 'view-moi', 'view-moi-tel', 'view-invited', 'view-pending', 'view-join'];

// Double toucher sur un écran de parcours : le 2e tombait sur le bouton arrivé à la même place sur l'écran suivant
// (« Plus tard » ouvrait « Supprimer votre compte ? », « Commencer » ouvrait « Installer Papote »). Même endroit,
// moins d'une demi-seconde, écran changé entre-temps : ce toucher-là ne compte pas.
const ecranParcours = () => `${VUES_PARCOURS.find((v) => !$(v).hidden) || ''} ${pageMoi} ${$('configurer')?.dataset.etape || ''} ${page || ''}`;
let toucherParcours = null;
document.addEventListener('click', (e) => {
  if (!e.isTrusted || !e.detail) return; // touche Entrée, .click() : pas un doigt
  const t = performance.now();
  const d = toucherParcours;
  if (d && t - d.t < 500 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 30 && d.ecran !== ecranParcours()) {
    d.t = t;
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  // La flèche, elle, se touche deux fois exprès pour reculer de deux pages.
  toucherParcours = e.target.closest?.('.pas, #attente-tablette') && !e.target.closest('.pas-retour') ? { t, x: e.clientX, y: e.clientY, ecran: ecranParcours() } : null;
}, true);
document.addEventListener('input', () => { toucherParcours = null; }, true); // quelque chose rempli entre-temps

// « Retour » sur un écran de parcours : son propre bouton Retour s'il en a un, sinon « Voulez-vous quitter ? »
// (app Android). false : rien de prévu, l'historique suit son cours.
function retourParcours(vue) {
  // Le bouton de retour visible de l'écran : flèche « Retour » (code à 6 chiffres, confirmer l'adresse, rejoindre),
  // « Plus tard », ou « Changer d'adresse » quand le lien de connexion vient de partir (retour à l'adresse).
  const bouton = [...$(vue).querySelectorAll('.pas-retour, .back-pill, #join-later, #email-changer')].find((b) => !b.hidden && b.offsetParent);
  if (bouton) { bouton.click(); return true; }
  if (!dansAppAndroid() || !peutFermer()) return false;
  proposerDeQuitter(false);
  return true;
}

// Une marche « sortie » sous l'accueil, partout (app Android, appli installée, navigateur) : Tanguy, 16/12 : « le
// retour quitte l'application au lieu de fermer la popup ». Sans elle, une fenêtre, l'assistant, une liste ou un écran
// de connexion ouverts sur l'accueil n'avaient aucune entrée d'historique en dessous : le Retour du téléphone
// fermait l'appli au lieu de les refermer. Avec elle, le Retour arrive toujours ici (popstate) et referme d'abord
// ce qui est ouvert ; seul un Retour sur l'accueil, rien d'ouvert, mène à la sortie.
// Posée au premier toucher (Chrome saute au retour une entrée ajoutée sans geste), et reposée au toucher suivant
// quand on est resté sur la marche (« Appuyez encore une fois… » puis l'appli a continué).
document.addEventListener('click', () => {
  if (history.state && !history.state.sortie) return;
  // Sur la marche avec la question « Voulez-vous quitter ? » ouverte : « Rester » remonte de lui-même (history.forward).
  if (history.state?.sortie && (retoursAnnules > 0 || document.querySelector('.dialog-back:not(.closing)'))) return;
  // L'entrée de l'accueil, au-dessus de la marche, porte « accueil » : un toucher plus tard ne repose pas une marche.
  if (!history.state) history.replaceState({ sortie: true }, '');
  history.pushState({ accueil: true }, '');
}, true);

/** Clé de ce téléphone pour les liens vers l'app Android (vide pour une app d'avant la clé). */
function cleApp() {
  try { return sessionStorage.getItem('papote.cle') || ''; } catch (e) { return ''; }
}

function dansAppAndroid() {
  try { return sessionStorage.getItem('papote.app') === '1'; } catch (e) { return false; }
}

// surSortie : on est déjà descendu sur l'entrée « sortie » ; « Rester » remonte sur l'accueil.
let questionQuitter = false;
async function proposerDeQuitter(surSortie) {
  if (questionQuitter) return;
  questionQuitter = true;
  const quitter = await demanderQuitter();
  questionQuitter = false;
  if (quitter) quitterApp(surSortie);
  else if (surSortie) annulerRetour();
}

// L'app Android sait fermer Papote (activité Quitter, lien papote://quitter) : elle l'annonce par ?quitter=1.
function peutFermer() {
  try { return sessionStorage.getItem('papote.quitter') === '1'; } catch (e) { return false; }
}

function quitterApp(surSortie) {
  if (peutFermer()) { location.href = `intent://quitter${cleApp() ? `?cle=${encodeURIComponent(cleApp())}` : ''}#Intent;scheme=papote;package=fr.mapapote.famille;end`; return; }
  // Appli installée, navigateur, ancienne app Android : une page ne sait pas fermer l'appli. On essaie, puis on reste
  // sur la marche du bas : le Retour suivant quitte vraiment.
  try { window.close(); } catch (e) { /* refusé */ }
  if (surSortie) setTimeout(() => { if (document.visibilityState === 'visible') toast('Appuyez encore une fois sur Retour pour quitter Papote'); }, 300);
}

// Les derniers envois d'un type, du plus récent au plus ancien.
// Sans l'index Firestore (type + date), on lit les derniers envois et on trie ici.
// rendre(envois à montrer, nombre d'envois lus) : ceux d'une personne masquée (moderation.js) n'y sont pas, et la liste
// est redessinée dès qu'on masque ou qu'on remontre quelqu'un.
// reponse(serveur), facultatif : appelée à chaque réponse, true quand elle vient du serveur, false tant que ce n'est que
// la copie du téléphone (la suite d'une liste est encore en route, suite.js).
function watchType(types, max, rendre, reponse) {
  let lus = null;
  const callback = (liste) => { lus = liste; rendre(sansMasques(liste), liste.length); };
  const finMasques = surMasques(() => { if (lus) callback(lus); });
  const posts = collection(db, 'families', session.fid, 'posts');
  // enRoute : envoi encore seulement dans ce téléphone (le serveur ne l'a pas) : « Envoi… », pas « Envoyé » (25/12).
  const read = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }),
    enRoute: d.metadata.hasPendingWrites && !d.data().createdAt }));
  let dernier = '';
  // serveurSeul : la lecture de secours (sans index) compte toujours comme une réponse du serveur.
  const suivre = (rendre, serveurSeul) => (snap) => {
    // Avec les métadonnées, pour savoir quand un envoi est arrivé ; rien n'est redessiné si rien n'a changé à l'écran.
    // Rien dans le téléphone et pas de réponse du serveur : on ne sait pas s'il y a des envois. Jamais « Aucune photo »
    // pour autant (31/12 : réseau coupé, la page le disait à tort) ; pageQuiCharge dit que ce n'est pas chargé.
    if (!serveurSeul && dernier === '' && snap.empty && snap.metadata.fromCache) { reponse?.(false); return; }
    const cle = snap.docs.filter((d) => d.metadata.hasPendingWrites && !d.data().createdAt).map((d) => d.id).join();
    const pareil = dernier !== '' && !snap.docChanges().length && dernier === `:${cle}`;
    dernier = `:${cle}`;
    if (!pareil) rendre(snap);
    reponse?.(serveurSeul || !snap.metadata.fromCache);
  };
  let secours = null;
  const direct = ecouter(
    query(posts, where('type', 'in', types), orderBy('createdAt', 'desc'), limit(max)), { includeMetadataChanges: true },
    suivre((snap) => callback(read(snap))),
    (err) => {
      if (err.code !== 'failed-precondition') { console.error('Lecture des envois impossible', err); reponse?.(true); return true; }
      dernier = '';
      secours = ecouter(query(posts, orderBy('createdAt', 'desc'), limit(150)), { includeMetadataChanges: true }, suivre((snap) => {
        callback(read(snap).filter((p) => types.includes(p.type)).slice(0, max));
      }, true), (e) => { console.error('Lecture des envois impossible', e); });
      return false; // la lecture de secours la remplace
    },
  );
  return () => { finMasques(); direct(); secours?.(); };
}

// Date courte, toujours sur une ligne dans la carte d'une photo ou d'une vidéo, même à côté de « Envoyé, pas vu » :
// « à 09:30 » (aujourd'hui), « hier à 09:30 », « 24 oct. à 19:00 ».
function timeLabelCourt(date) {
  if (!date) return '';
  const now = new Date();
  const hm = heureFr(date);
  if (date.toDateString() === now.toDateString()) return `à ${hm}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `hier à ${hm}`;
  // Presque un an ou plus : « 24 oct. 2025 », sinon on la croit de cette année ; l'heure n'apprend plus rien.
  if (now - date > 300 * 86400000) return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${hm}`;
}

function timeLabel(date) {
  if (!date) return '';
  const now = new Date();
  const hm = heureFr(date);
  if (date.toDateString() === now.toDateString()) return `aujourd'hui à ${hm}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `hier à ${hm}`;
  return `${date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ')} à ${hm}`;
}

// L'auteur supprime ses envois ; un responsable de la famille peut tout supprimer.
function canDelete(post) {
  return post.authorUid === session.uid || amFamilyAdmin();
}

// Propriétaire : celui qui a créé la famille (et payé la tablette) ; lui seul règle la tablette.
function amOwner() {
  return !!session?.family && session.family.createdBy === session.uid;
}

// Une question parle de la famille ouverte au moment où elle est posée. Famille changée entre-temps (notification de
// l'autre touchée, retiré de celle-ci) : son bouton n'agit plus, ni tout de suite ni par « Réessayer » (01/01).
function pourCetteFamille(faire) {
  const fid = session?.fid;
  return async (...a) => {
    if (session?.fid !== fid) throw new Rate('Rien n\'a changé', 'Papote est maintenant ouvert sur une autre famille.', { reessayer: false });
    return faire(...a);
  };
}
const questionFaire = (message, faire, ...reste) => poserQuestion(message, pourCetteFamille(faire), ...reste);
const questionAnnulation = (message, faire, qui) => poserAnnulation(message, pourCetteFamille(faire), qui);
const avantDePartir = (contenu, faire) => poserAvantDePartir(contenu, pourCetteFamille(faire));

function amFamilyAdmin() {
  const f = session?.family;
  return !!f && (f.createdBy === session.uid || (f.admins || []).includes(session.uid));
}

// Question, attente, « Photo supprimée » ou l'échec avec « Réessayer » : dans la même fenêtre (Tanguy, 29/12). La réponse
// se referme seule. Rend true si c'est supprimé.
function confirmDelete(post, quoi, ligne = null) {
  // Un envoi de plusieurs photos part en entier : la question le dit (31/12 ; avant, « cette photo » en effaçait 5).
  const plusieurs = post.type === 'photo' && post.photos?.length > 1;
  const what = plusieurs ? `ces ${post.photos.length} photos` : quoi;
  const { fid } = session; // « Réessayer » touché après un changement de famille : toujours dans la sienne (01/01)
  return questionFaire(`Supprimer ${what} de la tablette ?`, async () => {
    const depart = partir(ligne);
    try {
      await depart.fini;
      await removePost(post, fid);
    } catch (err) {
      depart.revenir();
      console.error(err);
      throw new Rate(plusieurs ? 'Les photos sont toujours là' : `${post.type === 'video' ? 'La vidéo' : post.type === 'photo' ? 'La photo' : 'Le message'} est toujours là`, 'La suppression n\'a pas marché. Vérifiez la connexion de ce téléphone.');
    }
    return [plusieurs ? 'Photos supprimées' : post.type === 'video' ? 'Vidéo supprimée' : post.type === 'photo' ? 'Photo supprimée' : 'Message supprimé', '', { bref: true }];
  });
}

// ---------- Photos et vidéos : galerie ----------

function galleryItem(post, what, onOpen) {
  const li = document.createElement('li');
  li.className = 'shot';
  li.dataset.post = post.id; // touché sur la cloche : cette photo s'éclaire dans le fil (allerA)
  const frame = document.createElement('button');
  frame.type = 'button';
  frame.className = 'shot-frame';
  frame.setAttribute('aria-label', post.type === 'video' && post.duration ? `Voir ${what}, ${Math.max(1, Math.round(post.duration))} s` : `Voir ${what}`);
  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  // Vidéo partie sans image (appli Android, format que la page ne lit pas) : un fond uni, pas le dessin d'image cassée.
  if (post.type !== 'video' || post.thumb) {
    img.src = post.thumb || post.image || '';
    imageDouce(img, post.id);
  }
  frame.append(img);
  if (post.type === 'video') {
    const play = document.createElement('span');
    play.className = 'shot-play';
    play.append(icon('play'));
    frame.append(play);
    if (post.duration) {
      const d = document.createElement('span');
      d.className = 'shot-duration';
      d.textContent = `${Math.max(1, Math.round(post.duration))} s`; // envoyées par l'appli Android avant le 31/12 : « 12.3456 s »
      frame.append(d);
    }
  }
  // Toucher = en grand ; double toucher = « J'adore » (Tanguy, 27/12). La page quittée entre-temps : rien ne s'ouvre.
  const toucherImage = (bouton, ouvrir) => bouton.addEventListener('click', (e) => doubleToucher(e, post.id, {
    simple: () => { if ($(post.type === 'video' ? 'videos' : 'photos').offsetParent) ouvrir(); },
    double: () => aimer(post, bouton),
  }));
  toucherImage(frame, onOpen);
  // Le doigt posé : la grande photo commence à venir, avant même le toucher fini (visionneuse, preparerGrande).
  if (post.type !== 'video') frame.addEventListener('pointerdown', () => preparerGrande(post.imageUrl), { passive: true });
  li.append(frame);
  // Plusieurs photos dans un envoi : on les fait défiler du doigt, avec « 2 / 5 ».
  if (post.photos?.length > 1) {
    const strip = document.createElement('div');
    strip.className = 'shot-strip';
    post.photos.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'shot-frame';
      b.setAttribute('aria-label', `Voir la photo ${i + 1}`);
      const im = document.createElement('img');
      im.src = i === 0 ? (post.thumb || p.thumb) : p.thumb;
      im.alt = '';
      im.loading = 'lazy';
      imageDouce(im, `${post.id}/${i}`);
      b.append(im);
      toucherImage(b, () => openPhoto({ ...post, thumb: p.thumb, imageUrl: p.imageUrl }));
      b.addEventListener('pointerdown', () => preparerGrande(p.imageUrl), { passive: true });
      strip.append(b);
    });
    const count = document.createElement('span');
    count.className = 'shot-count';
    count.textContent = `1 / ${post.photos.length}`;
    strip.addEventListener('scroll', () => {
      count.textContent = `${Math.round(strip.scrollLeft / strip.clientWidth) + 1} / ${post.photos.length}`;
    }, { passive: true });
    const wrap = document.createElement('div');
    wrap.className = 'shot-multi';
    wrap.append(strip, count);
    frame.replaceWith(wrap);
  }

  const meta = document.createElement('div');
  meta.className = 'shot-meta';
  const info = document.createElement('div');
  info.className = 'shot-info';
  if (post.text) {
    const caption = document.createElement('p');
    caption.className = 'shot-caption';
    caption.textContent = post.text;
    info.append(caption);
  }
  // Qui a envoyé et quand, en tête de la carte : sa photo (ou son initiale), son prénom, puis la date dessous.
  const who = document.createElement('p');
  who.className = 'muted small shot-qui';
  const prenom = document.createElement('strong');
  prenom.textContent = post.authorName;
  const sep = document.createElement('span');
  sep.className = 'shot-sep';
  sep.textContent = ' · ';
  const quand = document.createElement('span');
  quand.className = 'shot-quand';
  quand.textContent = timeLabelCourt(toDate(post.createdAt));
  who.append(prenom, sep, quand);
  info.append(who);
  const tete = faces[post.authorUid] ? avatar(faces[post.authorUid]) : document.createElement('span');
  tete.classList.add('shot-tete');
  if (!faces[post.authorUid]) { tete.textContent = (post.authorName || '?').trim().charAt(0).toUpperCase(); tete.setAttribute('aria-hidden', 'true'); }
  meta.append(tete, info);
  const badge = document.createElement('span');
  badge.className = `read-badge ${post.seenAt ? 'read' : 'unread'}`;
  // « Envoyé, pas vu » puis « Vu ✓ » (Tanguy, 22/11 : « Envoyé » dit que c'est bien parti ; aux tests IA, « Envoyé ✓ » seul
  // ne disait pas si elle l'avait vue, et « Lu » surprenait pour une photo).
  // Vidéo pas vue alors que le forfait de la tablette est à 95 % : elle attend le Wi-Fi, ce n'est pas Mamie qui ne l'a pas
  // regardée (Tanguy, 07/12). Remis à jour quand la tablette change de réseau ou de forfait (majAttenteWifi).
  const creeLe = post.createdAt ? toDate(post.createdAt).getTime() : Date.now();
  if (!post.seenAt && !post.enRoute && post.type === 'video') badge.dataset.attenteWifi = String(creeLe);
  const retenue = badge.dataset.attenteWifi !== undefined ? videosEnAttenteWifi(creeLe) : null;
  badge.textContent = post.seenAt ? 'Vu ✓' : post.enRoute ? 'Envoi…' : retenue ? texteAttenteVideo(retenue, 'badge') : 'Envoyé, pas vu';
  // Touché : il dit quand (audit des touchers, 17/11 : il ne faisait rien).
  badge.setAttribute('role', 'button');
  badge.tabIndex = 0;
  badge.addEventListener('click', () => {
    const attente = !post.seenAt && post.type === 'video' ? videosEnAttenteWifi(creeLe) : null;
    toast(post.enRoute ? TOAST_SERVEUR_MUET : post.seenAt
      ? `Vu par ${session.family.name} ${timeLabel(toDate(post.seenAt))}.`
      : attente
        ? texteAttenteVideo(attente, 'envoi').replace(/^Vidéo envoyée\. /, '')
        : avantArrivee() ? 'Elle attend la tablette.' : `${session.family.name} ne l'a pas encore vue.`);
  });
  meta.append(badge);
  if (canDelete(post)) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn del';
    del.setAttribute('aria-label', `Supprimer ${post.type === 'photo' && post.photos?.length > 1 ? `ces ${post.photos.length} photos` : what}`);
    del.append(icon('trash'));
    del.addEventListener('click', () => confirmDelete(post, what, del.closest('li')));
    meta.append(del);
  }
  // Appui long sur la carte : la barre des réactions (ap11, Tanguy 21/12). Elle remplace l'ancienne fenêtre « Voir en
  // grand / Supprimer » : on touche l'image pour la voir en grand, la corbeille est sur la carte et dans la visionneuse.
  appuiLong(li, async () => {
    const actuel = listeReactions(post).find((x) => x.uid === session.uid)?.e || null;
    const choix = await barreReactions(li, actuel);
    if (choix !== undefined) poserReaction(post, choix);
  });
  aimerAuDouble(li, post, () => li.querySelector('.shot-multi, .shot-frame') || li);
  // La carte : qui et quand en haut, l'image, puis la légende dessous s'il y en a une.
  li.prepend(meta);
  const legende = info.querySelector('.shot-caption');
  if (legende) li.append(legende);
  // Envoyée « juste pour dire bonjour » (14/12) : une ligne en fin de carte dit en clair ce qu'en fait la tablette.
  if (post.garder === false) {
    const bonjour = document.createElement('p');
    bonjour.className = 'shot-bonjour';
    // « Afficher dans son diaporama : Non » (Tanguy, 17/12) : montrée une fois en grand, puis plus sur la tablette ;
    // elle reste ici, comme les autres.
    bonjour.textContent = 'Pas dans le diaporama';
    li.append(bonjour);
  }
  // Réactions des proches (ap11) : « ❤️ 😂 Julie et Paul », en bas de la carte ; touchée, qui a mis quoi.
  const reac = ligneReactions(post, session.uid, () => voirReactions(post), session.family.name);
  if (reac) li.append(reac);
  return li;
}
// Double toucher (Tanguy, 27/12) : ❤️, à la place de ma réaction s'il y en avait une autre. Déjà ❤️ : le cœur se montre, la
// réaction reste (deux doubles touchers de suite ne l'enlèvent pas) ; elle se retire par la ligne « ❤️ Vous » ou l'appui long.
function aimer(post, el) {
  // Le cœur va se poser sur la ligne « ❤️ Vous » de la carte, écrite entre-temps.
  montrerCoeur(el, () => [...document.querySelectorAll(`li[data-post="${CSS.escape(post.id)}"] .shot-reac-pastille.mien`)].find((e) => e.offsetParent));
  try { navigator.vibrate?.(12); } catch { /* rien */ }
  // En grand, l'envoi affiché date de son ouverture : la liste, elle, est à jour.
  const frais = [...dernieresPhotos, ...dernieresVideos].find((p) => p.id === post.id) || post;
  if (listeReactions(frais).find((x) => x.uid === session.uid)?.e !== COEUR) poserReaction(post, COEUR);
}
// Le reste de la carte (légende, texte du message, marges) : le double toucher compte aussi, le toucher simple ne fait rien.
function aimerAuDouble(li, post, cible = () => li) {
  li.addEventListener('click', (e) => {
    if (e.target.closest('button, a, input, .read-badge')) return;
    doubleToucher(e, post.id, { double: () => aimer(post, cible()) });
  });
}
async function voirReactions(post) {
  if (await fenetreQuiAReagi(post, session.uid, (uid) => (uid === MAMIE ? tabletMembers.map((m) => m.face).find(Boolean) : faces[uid]) || '', session.family.name) === 'retirer') poserReaction(post, null);
}

// Ma réaction posée (ou retirée) : la ligne de la carte change tout de suite (la base répond d'abord sur ce téléphone).
async function poserReaction(post, emoji) {
  try {
    await reagir(session.fid, post, session.uid, session.member?.name || '', emoji);
  } catch (err) {
    console.error(err);
    notice(emoji ? "La réaction n'est pas partie. Vérifiez la connexion." : "La réaction n'a pas pu être retirée. Vérifiez la connexion.");
  }
}

// Photo ou vidéo ouverte en grand, supprimée entre-temps par un autre proche (audit du 19/11) : la visionneuse se
// ferme, au lieu de montrer un envoi qui n'existe plus et dont « Enregistrer » ou « Supprimer » échoueraient.
let suppressionEnGrand = null; // l'envoi en grand dont la question « Supprimer ? » est ouverte
function visionneuseSuivre(posts) {
  const post = viewerPost;
  if ($('viewer').hidden || !post || post.portrait) return;
  if (suppressionEnGrand) return; // ma propre suppression, sa fenêtre encore ouverte : viewer-delete referme
  // Toujours là : la liste où l'on glisse et « Vu par … » suivent ce qui vient de changer (Mamie vient de la voir).
  const frais = posts.find((p) => p.id === post.id);
  if (frais) {
    if (frais.type === post.type) {
      viewerListe = viewerEntrees(posts);
      post.seenAt = frais.seenAt;
      viewerHabillerSansLegende(post);
    }
    return;
  }
  if (posts.length && posts[0].type !== post.type) return;
  getDoc(doc(db, 'families', session.fid, 'posts', post.id)).then((d) => {
    if (d.exists() || $('viewer').hidden || viewerPost !== post || suppressionEnGrand) return;
    refermer('viewer');
    toast(post.type === 'video' ? 'Cette vidéo a été retirée.' : 'Cette photo a été retirée.');
  }).catch(() => {});
}

function renderPhotos(posts) {
  dernieresPhotos = posts;
  visionneuseSuivre(posts);
  const glisser = glisserDebut($('photos'));
  // Rien ne bouge sous les yeux (31/12) : une photo ou un ❤️ qui arrive ne décale pas la page descendue plus bas, et un
  // envoi de plusieurs photos reste sur celle qu'on regardait (il revenait à la première).
  const replacer = window.scrollY > 120 ? garderPlace($('photos')) : null; // tout en haut : la nouvelle se montre
  const rangs = new Map([...$('photos').querySelectorAll('.shot-strip')].filter((e) => e.scrollLeft > 0)
    .map((e) => [e.closest('.shot').dataset.post, Math.round(e.scrollLeft / e.clientWidth)]));
  $('photos').replaceChildren(...posts.map((p) => galleryItem(p, 'cette photo', () => openPhoto(p))));
  for (const [id, rang] of rangs) {
    const bande = $('photos').querySelector(`[data-post="${CSS.escape(id)}"] .shot-strip`);
    if (bande) bande.scrollLeft = rang * bande.clientWidth;
  }
  fonduNouveaux($('photos'), posts.map((p) => p.id));
  replacer?.();
  glisser();
  $('photos-empty').hidden = posts.length > 0;
  // Rien à télécharger sur une page vide (testeur, V14 du 17/11) : le bouton revient avec la première photo.
  $('btn-photos-zip').hidden = !posts.length;
  annoncerCoeur();
}

function renderVideos(posts) {
  dernieresVideos = posts;
  visionneuseSuivre(posts);
  // Comme les photos : une vidéo qui arrive ou s'en va ne décale pas la page descendue plus bas (1/01).
  const glisser = glisserDebut($('videos'));
  const replacer = window.scrollY > 120 ? garderPlace($('videos')) : null;
  $('videos').replaceChildren(...posts.map((p) => galleryItem(p, 'cette vidéo', () => openVideo(p))));
  fonduNouveaux($('videos'), posts.map((p) => p.id));
  replacer?.();
  glisser();
  $('videos-empty').hidden = posts.length > 0;
  annoncerCoeur();
}

// « Mamie a adoré votre photo » (Tanguy, 30/12) : montré en grand une seule fois, pour MES envois aimés depuis moins de
// deux jours, dès que rien d'autre n'est à l'écran. Plusieurs d'un coup : le dernier seulement, la cloche a les autres.
const COEURS_VUS_KEY = 'papote.coeursVus';
function annoncerCoeur() {
  clearTimeout(annoncerCoeur.minuteur);
  annoncerCoeur.minuteur = setTimeout(() => {
    if (!session || document.visibilityState !== 'visible' || enDeuil()) return;
    if (!$('call').hidden || !$('incoming').hidden || !$('viewer').hidden
      || document.querySelector('.sheet:not([hidden]), .dialog-back:not(.closing), .guide-back, #configurer, .envol')) return;
    if ($('view-home').hidden && $('photos').offsetParent === null && $('videos').offsetParent === null) return;
    const quand = (p) => toDate(p.seenAt)?.getTime?.() || 0;
    const aimes = [...dernieresPhotos, ...dernieresVideos]
      .filter((p) => p.hearts > 0 && p.authorUid === session.uid && Date.now() - quand(p) < 2 * UN_JOUR_MS)
      .sort((a, b) => quand(b) - quand(a));
    let vus = [];
    try { vus = JSON.parse(localStorage.getItem(COEURS_VUS_KEY) || '[]'); } catch (e) { /* rien */ }
    const neufs = aimes.filter((p) => !vus.includes(p.id));
    if (!neufs.length) return;
    try { localStorage.setItem(COEURS_VUS_KEY, JSON.stringify([...neufs.map((p) => p.id), ...vus].slice(0, 60))); } catch (e) { return; }
    const p = neufs[0];
    montrerAdore({ kind: p.type, image: p.thumb || p.image, texte: p.text || '', auteur: session.member?.name || '', nom: session.family.name });
  }, 900);
}
document.addEventListener('visibilitychange', () => { if (session && document.visibilityState === 'visible') annoncerCoeur(); });

// Le jour de son anniversaire, à la première ouverture (fete.js). Seulement sur l'accueil nu, tablette arrivée.
function annoncerFete() {
  const fam = session?.family;
  if (!fam || !accueilLibre() || document.querySelector('#configurer, .envol') || enDeuil() || !abonnementOk(fam) || sansAbonnement() || tabletteEnRoute()) return;
  const nom = nomDuProche();
  if (!nom || !feteAMontrer(session.fid, fam.naissance)) return;
  montrerFete({
    fid: session.fid,
    nom,
    photo: photoTablette(),
    photos: dernieresPhotos.map((p) => p.thumb || p.image).filter(Boolean).slice(0, 2),
    appeler: appelImpossible() ? null : () => $('tile-call').click(),
    envoyer: () => openAdd('photo'),
  });
}
document.addEventListener('visibilitychange', () => { if (session && document.visibilityState === 'visible') annoncerFete(); });

// ---------- Visionneuse ----------

let viewerPost = null;
// Les photos (ou les vidéos) de la page d'où l'on vient, dans l'ordre de la liste : on passe de l'une à l'autre en
// glissant vers la gauche ou la droite, sans refermer (Tanguy, 08/12). Un envoi de plusieurs photos compte pour
// autant de photos.
let viewerListe = [];
let dernieresPhotos = [];
let dernieresVideos = [];
// Autre famille ouverte (« Changer de famille ») : les photos et vidéos de celle d'avant sont retirées tout de suite. Sans
// réseau, elles restaient affichées sous le nom de l'autre proche, et « a adoré votre photo » pouvait se tromper (01/01).
let mediasDe = null;
function mediasDeCetteFamille() {
  if (mediasDe && mediasDe !== session.fid) {
    dernieresPhotos = [];
    dernieresVideos = [];
    totalMedias.photos = totalMedias.videos = 0;
    for (const nom of ['photos', 'videos']) { $(nom).replaceChildren(); $(`${nom}-empty`).hidden = true; }
    $('btn-photos-zip').hidden = true;
    zipOublier(); // arrêté à moitié, il restait « en cours » pour toujours au retour dans sa famille
    zipDessiner();
  }
  mediasDe = session.fid;
}
const viewerEntrees = (posts) => posts.flatMap((p) => (p.type !== 'video' && p.photos?.length > 1
  ? p.photos.map((ph, i) => ({ ...p, thumb: i === 0 ? (p.thumb || ph.thumb) : ph.thumb, imageUrl: ph.imageUrl, rangDansEnvoi: i }))
  : [p]));
const viewerMeme = (a, b) => a.id === b.id && (a.rangDansEnvoi === undefined || a.imageUrl === b.imageUrl);
const viewerRang = () => viewerListe.findIndex((e) => viewerPost && viewerMeme(e, viewerPost));

// Qui, quand, la légende, « Vu par … » et la place dans la liste : tout ce qui entoure la photo ou la vidéo.
function viewerHabiller(post, racine = document) {
  // racine : la visionneuse elle-même, ou sa copie qui arrive pendant un glissement (mêmes éléments, mêmes textes).
  const q = (id) => racine.querySelector(`#${id}`);
  const tete = q('viewer-tete-photo');
  tete.replaceChildren();
  tete.textContent = '';
  if (faces[post.authorUid]) tete.append(avatar(faces[post.authorUid]));
  else tete.textContent = (post.authorName || '?').trim().charAt(0).toUpperCase();
  q('viewer-qui').textContent = post.authorName || '';
  q('viewer-quand').textContent = post.createdAt ? timeLabelCourt(toDate(post.createdAt)) : '';
  q('viewer-caption').textContent = post.text || '';
  q('viewer-caption').hidden = !post.text;
  viewerVu(post, q('viewer-vu'));
  const rang = viewerListe.findIndex((e) => viewerMeme(e, post));
  // Total vrai (Tanguy, 18/12) : l'onglet ne charge les envois que 10 par 10, et le chiffre comptait seulement ceux déjà
  // chargés (« 1 / 10 » puis « 1 / 20 » pour la même photo). Le serveur tient le nombre de photos et de vidéos de la
  // famille (functions/compteur-photos.js) ; tant qu'il n'est pas lu, ou s'il est en retard, la liste chargée compte.
  const total = Math.max(viewerListe.length, (post.type === 'video' ? totalMedias.videos : totalMedias.photos) || 0);
  q('viewer-rang').textContent = total > 1 && rang >= 0 ? `${rang + 1} / ${total}` : '';
  if (rang >= 0 && rang >= viewerListe.length - 3 && total > viewerListe.length) chargerPlusDEnvois[post.type === 'video' ? 'video' : 'photo']?.();
  q('viewer-avant').hidden = rang <= 0;
  q('viewer-apres').hidden = rang < 0 || rang >= viewerListe.length - 1;
  q('viewer-delete').hidden = !canDelete(post);
}
// « Vu par Mamie Jeanne hier à 11 h » (coche verte), « Pas encore vu par Mamie Jeanne », ou la vidéo retenue jusqu'au
// renouvellement du forfait (« Visible le 13 »).
// La liste a changé pendant qu'on regarde : la légende n'est pas touchée (« Chargement de la vidéo… » peut y être).
function viewerHabillerSansLegende(post) {
  const legende = $('viewer-caption').textContent;
  const cachee = $('viewer-caption').hidden;
  viewerHabiller(post);
  $('viewer-caption').textContent = legende;
  $('viewer-caption').hidden = cachee;
  direEchecViewer();
}
function viewerVu(post, vu = $('viewer-vu')) {
  const nom = session?.family?.name || 'la tablette';
  const creeLe = post.createdAt ? toDate(post.createdAt).getTime() : Date.now();
  const retenue = !post.seenAt && post.type === 'video' ? videosEnAttenteWifi(creeLe) : null;
  vu.replaceChildren();
  vu.classList.toggle('vu', !!post.seenAt);
  if (post.seenAt) vu.append(icon('check'));
  vu.append(post.seenAt ? `Vu par ${nom} ${timeLabelCourt(toDate(post.seenAt))}` : retenue ? texteAttenteVideo(retenue, 'badge') : `Pas encore vu par ${nom}`);
}

// Photo ronde (Mamie, ou la mienne dans Mon profil) en grand : la même visionneuse, en plus simple (le prénom et
// « Fermer » en haut ; ni date, ni « Vu par », ni Télécharger / Supprimer, rien à glisser).
function ouvrirPortrait(src, nom) {
  if (!src || !$('viewer').hidden) return;
  $('viewer').classList.add('viewer-portrait');
  const post = { id: 'portrait', portrait: true, type: 'photo', thumb: src, imageUrl: src, authorName: nom || '' };
  viewerPost = post;
  viewerListe = [post];
  entrer($('viewer'), true);
  $('viewer').hidden = false;
  couleurBarres();
  viewerMontrer(post);
  $('viewer-quand').textContent = '';
  empiler({ page, viewer: true });
}

// Nombre de photos et de vidéos de la famille (serveur), relu à chaque ouverture de la visionneuse (une lecture).
const totalMedias = { photos: 0, videos: 0 };
function lireTotalMedias() {
  if (!session?.fid) return;
  const { fid } = session;
  getDoc(doc(db, 'families', fid, 'compteurs', 'photos')).then((snap) => {
    if (session?.fid !== fid) return;
    totalMedias.photos = Number(snap.get('photos')) || 0;
    totalMedias.videos = Number(snap.get('videos')) || 0;
    if (!$('viewer').hidden && viewerPost && !viewerPost.portrait) { viewerHabiller(viewerPost); direEchecViewer(); }
  }).catch(() => { /* pas de compteur : la liste chargée compte */ });
}

function openViewer(post) {
  if (!$('viewer').hidden) return; // déjà ouvert (double toucher) : une seule entrée d'historique
  lireTotalMedias();
  viewerPost = post;
  viewerListe = viewerEntrees(post.type === 'video' ? dernieresVideos : dernieresPhotos);
  if (!viewerListe.some((e) => viewerMeme(e, post))) viewerListe = [post];
  entrer($('viewer'), $('viewer').hidden);
  $('viewer').hidden = false;
  couleurBarres();
  viewerMontrer(post);
  empiler({ page, viewer: true });
}

// Grandes photos déjà téléchargées ET décodées (Tanguy, 22/12 : « des fois il y a un petit chargement quand la photo
// s'affiche en grand »). Avant, la visionneuse posait la vignette puis, aussitôt, l'adresse de la grande : le
// téléphone abandonnait la vignette et la page restait vide le temps de télécharger 2 048 px. Maintenant la vignette
// reste à l'écran, la grande se prépare à part et la remplace d'un coup une fois prête. La grande est demandée dès que
// le doigt se pose sur la photo, et la voisine de chaque côté se prépare pendant qu'on regarde (sauf « Économiseur de
// données »). Les 5 dernières sont gardées.
const grandesPhotos = new Map(); // adresse -> { im, pret, promesse }
function preparerGrande(url) {
  if (!url) return Promise.resolve(null);
  let g = grandesPhotos.get(url);
  if (g) {
    grandesPhotos.delete(url);
    grandesPhotos.set(url, g);
    return g.promesse;
  }
  const im = new Image();
  im.decoding = 'async';
  im.src = url;
  const charge = im.decode ? im.decode() : new Promise((ok, ko) => { im.onload = ok; im.onerror = ko; });
  g = { im, pret: false, promesse: null };
  g.promesse = charge.then(() => { g.pret = true; return url; }, () => { grandesPhotos.delete(url); return null; });
  grandesPhotos.set(url, g);
  while (grandesPhotos.size > 5) grandesPhotos.delete(grandesPhotos.keys().next().value);
  return g.promesse;
}
const grandePrete = (url) => !!url && !!grandesPhotos.get(url)?.pret;
function preparerVoisines(post) {
  if (navigator.connection?.saveData) return;
  const rang = viewerListe.findIndex((e) => viewerMeme(e, post));
  if (rang < 0) return;
  for (const voisine of [viewerListe[rang + 1], viewerListe[rang - 1]]) {
    if (voisine && voisine.type !== 'video' && voisine.imageUrl) preparerGrande(voisine.imageUrl);
  }
}

// Pose une photo ou une vidéo dans la visionneuse déjà ouverte (à l'ouverture, puis à chaque glissement).
// depuis : reprise d'une vidéo dont le chargement s'était arrêté en route (secondes).
let roueLente = 0; // « La vidéo n'arrive pas », 12 s après le début de l'attente
async function viewerMontrer(post, depuis = 0) {
  viewerEchec = null;
  // Chaque vidéo montrée, « Réessayer » compris, a ses 12 s : après la première, la roue tournait sans fin (1/01).
  clearTimeout(roueLente);
  roueLente = 0;
  viewerPost = post;
  const v = $('viewer-video');
  v.pause();
  v.removeAttribute('src');
  v.hidden = true;
  $('viewer-play').hidden = true;
  // Plus de fond flou derrière la photo (Tanguy, 08/12 : « c'est moche ») : le fond du thème (famille.css).
  // La grande déjà prête (voisine préparée, photo revue) : posée tout de suite. Sinon la vignette (déjà sur le
  // téléphone) : jamais d'écran vide, pour une vidéo non plus.
  const vignette = (post.type !== 'video' && grandePrete(post.imageUrl) ? post.imageUrl : '') || post.thumb || post.image || '';
  $('viewer-img').hidden = !vignette;
  if (vignette) $('viewer-img').src = vignette; else $('viewer-img').removeAttribute('src');
  $('viewer').classList.toggle('est-video', post.type === 'video');
  // Vieux navigateurs sans :has() : la barre de lecture (0:00) ne reste jamais sur une photo (passe vieux téléphones).
  document.querySelector('.viewer-boite').hidden = post.type !== 'video';
  viewerHabiller(post);
  if (post.type === 'video') {
    const videoRatee = () => {
      v.hidden = true;
      $('viewer-play').hidden = true;
      document.querySelector('.viewer-boite').hidden = true;
      $('viewer-img').hidden = !vignette;
      rateViewer(post, 'La vidéo n\'a pas pu être chargée.');
    };
    $('viewer-caption').hidden = false;
    $('viewer-caption').textContent = 'Chargement de la vidéo…';
    try {
      const src = post.videoUrl || await loadMedia(session.fid, post, 'video');
      if ($('viewer').hidden || viewerPost !== post) return;
      $('viewer-caption').textContent = post.text || '';
      $('viewer-caption').hidden = !post.text;
      v.hidden = false;
      v.onerror = () => { if (viewerPost === post && v.getAttribute('src') === src) videoRatee(); };
      v.src = src;
      // L'image de la vidéo remplace la vignette dès qu'elle est là (pas de trou noir entre les deux).
      v.addEventListener('loadeddata', () => { if (viewerPost === post) $('viewer-img').hidden = true; }, { once: true });
      if (depuis) v.addEventListener('loadedmetadata', () => { if (viewerPost === post) v.currentTime = depuis; }, { once: true });
      if (rienNeSonne()) v.play().catch(() => {}); // un appel sonne, ou un SOS s'affiche, pendant qu'elle se charge : muette
    } catch (err) {
      console.error(err);
      if (viewerPost === post) videoRatee();
    }
    return;
  }
  try {
    const src = post.imageUrl || await loadMedia(session.fid, post, 'image');
    if (!src || $('viewer').hidden || viewerPost !== post) return;
    // La vignette reste tant que la grande n'est pas prête : elle la remplace d'un coup, sans trou.
    const img = $('viewer-img');
    if (src !== vignette && (await preparerGrande(src)) === null) {
      console.warn('Grande photo pas préparée : posée directement');
      // Vraiment pas venue : la petite reste à l'écran, et on le dit (31/12 ; avant, elle restait floue sans un mot).
      img.addEventListener('error', () => {
        if (viewerPost !== post) return;
        img.hidden = !vignette;
        if (vignette) img.src = vignette;
        rateViewer(post, 'La photo n\'a pas pu être chargée en grand.');
      }, { once: true });
    }
    if (!$('viewer').hidden && viewerPost === post) { img.hidden = false; img.src = src; }
    if (viewerPost === post) preparerVoisines(post);
  } catch (err) {
    console.error(err);
    if (viewerPost === post && !post.enRoute) rateViewer(post, 'La photo n\'a pas pu être chargée en grand.');
  }
}
// Sous la photo ou la vidéo : sa légende, ce qui a raté, et « Réessayer ».
let viewerEchec = null; // { post, mot, lente } : la légende peut être réécrite entre-temps (total relu, liste qui change)
function rateViewer(post, mot, lente = false) {
  viewerEchec = { post, mot, lente };
  direEchecViewer();
}
function direEchecViewer() {
  if (!viewerEchec || $('viewer').hidden || !viewerMeme(viewerPost, viewerEchec.post)) return;
  const { post, mot } = viewerEchec;
  const ligne = Object.assign(document.createElement('span'), { className: 'viewer-rate', textContent: mot });
  $('viewer-caption').replaceChildren(post.text || '', ligne, boutonReessayer(() => viewerMontrer(viewerPost, viewerPost.type === 'video' ? $('viewer-video').currentTime : 0)));
  $('viewer-caption').hidden = false;
}

function closeViewer() {
  $('viewer').hidden = true;
  $('viewer').classList.remove('viewer-portrait');
  couleurBarres();
  quitterPleinEcranVideo(); // retirée par un autre proche pendant le plein écran : il restait un écran noir
  $('viewer-video').pause();
  $('viewer-video').removeAttribute('src');
  $('viewer-video').load(); // vraiment lâchée : le bouton d'un casque ne la relance pas, elle ne se télécharge plus
  $('viewer-video').hidden = true;
  // La barre de lecture part avec la vidéo (sans :has(), un vieux Chrome la laissait sur chaque photo, 10/12).
  document.querySelector('.viewer-boite').hidden = true;
  $('viewer-img').hidden = true;
  $('viewer-img').removeAttribute('src');
  $('viewer').style.transform = '';
  document.querySelector('.viewer-fantome')?.remove();
  const dessous = document.querySelector('.viewer-dessous');
  if (dessous) dessous.hidden = true;
}

function openPhoto(post) { openViewer(post); }
function openVideo(post) { openViewer(post); }

// Glisser vers la gauche : la suivante ; vers la droite : la précédente. TOUT suit le doigt (Tanguy, 09/12 : « il y a
// tout qui bouge, pas que la photo ») : la photo, qui l'a envoyée, la date, la légende, « Vu par … » et les boutons
// partent ensemble, et la page d'à côté arrive entière, déjà habillée (une copie de la visionneuse, remplie pour la
// voisine, retirée à l'arrivée). Lâchée avant le quart du chemin (ou au bout de la liste), elle revient à sa place en
// douceur. Sur un ordinateur : les flèches du clavier, ou les deux flèches sur les côtés.
{
  const boite = $('viewer');
  const dessous = document.createElement('div'); // le fond du thème derrière les deux pages : jamais la liste entre elles
  dessous.className = 'viewer-dessous';
  dessous.hidden = true;
  boite.before(dessous);
  let fantome = null;
  const sansFantome = () => { fantome?.remove(); fantome = null; dessous.hidden = true; };
  const avecFantome = (cible) => {
    if (fantome?.cible === cible) return;
    fantome?.remove();
    fantome = boite.cloneNode(true);
    fantome.cible = cible;
    fantome.classList.add('viewer-fantome');
    // La copie ne rejoue pas le fondu d'ouverture de la visionneuse (classe « entre » recopiée avec le reste) : elle
    // arrivait à moitié transparente, et le fond clair du thème passait au travers, une bande claire sur le bord de la
    // page d'à côté (Tanguy, 16 et 18/12, sur son Android).
    fantome.classList.remove('entre');
    fantome.style.animation = 'none';
    fantome.style.opacity = '1';
    fantome.classList.toggle('est-video', cible.type === 'video');
    fantome.setAttribute('aria-hidden', 'true');
    fantome.inert = true;
    fantome.style.transition = 'none';
    const video = fantome.querySelector('video');
    video.removeAttribute('src');
    video.hidden = true;
    fantome.querySelector('#viewer-play').hidden = true;
    fantome.querySelector('.viewer-boite').classList.toggle('sans-video', cible.type !== 'video');
    const img = fantome.querySelector('#viewer-img');
    const vignette = (cible.type !== 'video' && grandePrete(cible.imageUrl) ? cible.imageUrl : '') || cible.thumb || cible.image || '';
    img.hidden = !vignette;
    if (vignette) img.src = vignette; else img.removeAttribute('src');
    viewerHabiller(cible, fantome);
    // Une copie n'a pas d'identifiants : il n'y a jamais deux « #viewer-… » dans la page (famille.css vise [data-v]).
    fantome.removeAttribute('id');
    for (const el of fantome.querySelectorAll('[id]')) { el.dataset.v = el.id; el.removeAttribute('id'); }
    dessous.hidden = false;
    boite.after(fantome);
  };
  // L'écart entre les deux pages : la largeur vraie, au pixel près, moins 1 px qui les fait se chevaucher. Avec
  // clientWidth (arrondi à l'entier), un téléphone à 2,6 pixels par point laissait voir un fil clair entre la photo qui
  // part et celle qui arrive (Tanguy, 16/12 : « une fine barre blanche »).
  const pas = () => Math.max(0, boite.getBoundingClientRect().width - 1);
  const glisser = (el, dx, doux) => { el.style.transition = doux ? 'transform .26s ease-out' : 'none'; el.style.transform = dx ? `translateX(${dx}px)` : ''; };
  const poser = (dx, doux) => glisser(boite, dx, doux);
  let enCours = false; // un glissement se termine : on n'en commence pas un autre
  const aller = (sens, depuis = 0) => {
    const rang = viewerRang();
    const cible = viewerListe[rang + sens];
    if (enCours || boite.hidden) return;
    const largeur = pas();
    if (rang < 0 || !cible) { poser(0, true); sansFantome(); return; }
    enCours = true;
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    avecFantome(cible);
    glisser(fantome, depuis + sens * largeur, false);
    void fantome.offsetWidth;
    poser(-sens * largeur, !calme);
    glisser(fantome, 0, !calme);
    setTimeout(() => {
      viewerMontrer(cible);
      poser(0, false);
      sansFantome();
      enCours = false;
    }, calme ? 0 : 270);
  };
  let depart = null;
  let aGlisse = false;
  // Souris : le navigateur ne doit pas « emporter » l'image à la place de notre glissement.
  boite.addEventListener('dragstart', (e) => e.preventDefault());
  boite.addEventListener('pointerdown', (e) => {
    aGlisse = false;
    if (enCours || e.target.closest('button, input, .viewer-barre, .viewer-actions') || document.fullscreenElement) return;
    depart = { x: e.clientX, y: e.clientY, id: e.pointerId, pris: false };
  });
  boite.addEventListener('pointermove', (e) => {
    if (!depart || e.pointerId !== depart.id) return;
    const dx = e.clientX - depart.x;
    const dy = e.clientY - depart.y;
    if (!depart.pris) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      depart.pris = true;
      aGlisse = true;
      try { boite.setPointerCapture(e.pointerId); } catch { /* pas grave */ }
    }
    const rang = viewerRang();
    const sens = dx < 0 ? 1 : -1;
    const cible = viewerListe[rang + sens];
    // Au bout de la liste (après la dernière, avant la première) : la page suit le doigt et le fil apparaît dessous ;
    // lâchée assez loin, elle part et la visionneuse se ferme (Tanguy, 16/12 : avant, elle rebondissait).
    poser(dx, false);
    if (cible) {
      avecFantome(cible);
      glisser(fantome, dx + sens * pas(), false);
    } else sansFantome();
  });
  const lacher = (e) => {
    if (!depart || e.pointerId !== depart.id) return;
    const dx = e.clientX - depart.x;
    const pris = depart.pris;
    depart = null;
    if (!pris) return;
    const sens = dx < 0 ? 1 : -1;
    const assez = e.type === 'pointerup' && Math.abs(dx) > Math.min(90, boite.clientWidth / 4);
    if (assez && viewerListe[viewerRang() + sens]) { aller(sens, dx); return; }
    // La suite de la liste est encore en route (réseau lent ou coupé) : ce n'est pas le bout, la photo revient (01/01).
    const suite = sens > 0 && $(viewerPost?.type === 'video' ? 'videos-more' : 'photos-more').classList.contains('attend');
    if (assez && !enCours && !suite) {
      // Plus rien de ce côté : la page finit de partir, puis la visionneuse se ferme (comme « Fermer »).
      enCours = true;
      const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
      poser(-sens * boite.getBoundingClientRect().width, !calme);
      setTimeout(() => { enCours = false; if (!boite.hidden) refermer('viewer'); }, calme ? 0 : 270);
      return;
    }
    poser(0, true);
    if (fantome) { glisser(fantome, sens * pas(), true); setTimeout(() => { if (!enCours && !depart) sansFantome(); }, 270); }
  };
  boite.addEventListener('pointerup', lacher);
  boite.addEventListener('pointercancel', lacher);
  // Après un glissement, le toucher qui suit ne lance pas la vidéo et ne cache pas les textes.
  boite.addEventListener('click', (e) => { if (aGlisse) { e.stopPropagation(); e.preventDefault(); aGlisse = false; } }, true);
  $('viewer-avant').addEventListener('click', () => aller(-1));
  $('viewer-apres').addEventListener('click', () => aller(1));
  document.addEventListener('keydown', (e) => {
    if (boite.hidden || document.querySelector('dialog[open], .dialog-back:not([hidden])')) return;
    if (e.target === $('viewer-temps')) return; // la barre de lecture tient les flèches : elles avancent dans la vidéo
    if (e.key === 'ArrowLeft') aller(-1);
    else if (e.key === 'ArrowRight') aller(1);
  });
}

$('viewer-close').addEventListener('click', () => history.back());

// Vidéo en grand : nos boutons plutôt que ceux du téléphone (Tanguy, 24/11), comme pour l'aperçu avant envoi.
// Toucher la vidéo la lance ou la met en pause ; la barre avance avec la vidéo et se déplace au doigt.
{
  const v = $('viewer-video');
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const duree = () => (Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0);
  // Le bouton répond tout de suite (il s'estompe le temps que la vidéo parte) ; si elle ne peut pas être lue, on le dit
  // au lieu de laisser un bouton muet (balayage des boutons du 24/11).
  const attendre = (oui) => { $('viewer-play').classList.toggle('attend', oui); $('viewer-play').setAttribute('aria-busy', String(oui)); };
  const basculer = () => {
    if (!v.paused) { v.pause(); return; }
    if (v.ended) v.currentTime = 0;
    attendre(true);
    v.play().then(() => attendre(false), (err) => {
      attendre(false);
      if (err?.name !== 'AbortError') toast("La vidéo ne peut pas être lue pour l'instant.");
    });
  };
  const maj = () => {
    const arret = v.paused;
    $('viewer-play').hidden = !arret || v.hidden;
    const d = duree();
    const part = d ? Math.min(1, v.currentTime / d) : 0;
    $('viewer-temps').value = String(Math.round(part * 1000));
    $('viewer-temps').style.setProperty('--part', `${part * 100}%`);
    $('viewer-duree').textContent = d ? `${mmss(v.currentTime)} / ${mmss(d)}` : mmss(v.currentTime || 0);
  };
  for (const ev of ['play', 'pause', 'ended', 'emptied', 'timeupdate', 'loadedmetadata', 'durationchange', 'seeked']) v.addEventListener(ev, maj);
  // Réseau lent : la vidéo doit partir mais n'est pas encore là, une roue le dit (31/12 ; avant, une image figée).
  // Au bout de 12 s, on le dit, avec « Réessayer » : réseau coupé en pleine lecture, la roue tournait sans fin (31/12).
  const roue = () => {
    const attend = v.parentElement.classList.toggle('attend', !v.hidden && !v.paused && !v.ended && v.readyState < 3);
    if (attend) {
      const post = viewerPost;
      roueLente ||= setTimeout(() => { rateViewer(post, 'La vidéo n\'arrive pas. Vérifiez votre connexion.', true); }, 12_000);
      return;
    }
    clearTimeout(roueLente);
    roueLente = 0;
    if (viewerEchec?.lente && !v.paused) { viewerEchec = null; viewerHabiller(viewerPost); } // elle est repartie
  };
  for (const ev of ['play', 'waiting', 'seeking', 'playing', 'canplay', 'timeupdate', 'pause', 'ended', 'emptied', 'error']) v.addEventListener(ev, roue);
  // Double toucher, en grand aussi : « J'adore » (Tanguy, 27/12). Le toucher simple sur la vidéo la met en pause ou la relance.
  $('viewer').addEventListener('click', (e) => {
    const post = viewerPost;
    if (!post || e.target.closest('button, a, input, .viewer-tete, .viewer-barre, .viewer-actions')) return;
    const simple = e.target === v ? () => { if (viewerPost === post && !$('viewer').hidden) basculer(); } : undefined;
    if (post.portrait) { simple?.(); return; } // photo de profil : pas un envoi
    doubleToucher(e, post.id, { simple, double: () => aimer(post, $('viewer')) });
  });
  $('viewer-play').addEventListener('click', basculer);
  $('viewer-temps').addEventListener('input', () => { const d = duree(); if (d) v.currentTime = (Number($('viewer-temps').value) / 1000) * d; });
  $('viewer-plein').addEventListener('click', () => {
    // iPhone : seul le plein écran propre à la vidéo existe (webkitEnterFullscreen).
    if (!v.requestFullscreen && !v.webkitEnterFullscreen) { toast("Le plein écran n'existe pas sur ce téléphone."); return; }
    Promise.resolve(ouvrirPleinEcran(v)).catch((err) => { console.warn('Plein écran refusé', err); toast("Le plein écran n'a pas pu s'ouvrir."); });
  });
  document.addEventListener('fullscreenchange', () => $('viewer').classList.toggle('en-plein', document.fullscreenElement === v.parentElement));
  maj();
}

// Un appel ou un SOS arrive : la vidéo regardée (en grand, ou l'aperçu avant l'envoi) se tait (31/12) et quitte le plein
// écran. Rien ne se montre par-dessus un plein écran : ni « Mamie vous appelle », ni la fenêtre du SOS (3e passe, 31/12).
const rienNeSonne = () => $('call').hidden && $('incoming').hidden && !sosFen && !sosRetardFen;
function videosEnPause() {
  for (const v of [$('viewer-video'), $('video-preview')]) if (!v.paused) v.pause();
}
function quitterPleinEcranVideo() {
  // Celui d'un appel (toute la page) n'est pas touché.
  if (document.fullscreenElement && document.fullscreenElement !== document.documentElement) document.exitFullscreen().catch(() => {});
  // iPhone : le plein écran de la vidéo est celui du téléphone.
  for (const v of [$('viewer-video'), $('video-preview')]) if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen?.();
}
function videosSeTaisent() {
  videosEnPause();
  arreterEcoute(); // la sonnerie essayée dans Réglages aussi (01/01) : elle couvrait l'appel
  quitterPleinEcranVideo();
}
for (const id of ['incoming', 'call']) {
  new MutationObserver(() => { if (!$(id).hidden) videosSeTaisent(); }).observe($(id), { attributes: true, attributeFilter: ['hidden'] });
}
// Appli Android quittée pendant qu'un envoi continue : la page n'y est pas mise en pause (Ouverture.java), le son restait.
document.addEventListener('visibilitychange', () => { if (document.hidden && dansAppliAndroid()) videosEnPause(); });
// L'appli Android n'ouvre pas de plein écran : pas de bouton qui ne ferait rien. La vidéo prend déjà presque tout l'écran.
if (dansAppliAndroid() && !document.fullscreenEnabled) for (const id of ['viewer-plein', 'video-plein']) $(id).hidden = true;

$('viewer-delete').addEventListener('click', async () => {
  const post = viewerPost;
  const what = post.type === 'video' ? 'cette vidéo' : 'cette photo';
  // L'image reste derrière jusqu'à la réponse, puis se referme.
  // Tant que la fenêtre est là, visionneuseSuivre ne ferme rien : sa marche arrière fermait la fenêtre à la place de la
  // vidéo, qui restait ouverte alors qu'elle n'existait plus (31/12). La vidéo se tait pendant la question.
  const v = $('viewer-video');
  const lisait = post.type === 'video' && !v.paused;
  if (lisait) v.pause();
  suppressionEnGrand = post;
  let fait = false;
  try { fait = await confirmDelete(post, what); } finally { suppressionEnGrand = null; }
  if ($('viewer').hidden || viewerPost !== post) return;
  if (fait) { refermer('viewer'); return; }
  if (lisait && rienNeSonne()) v.play().catch(() => {});
  visionneuseSuivre(post.type === 'video' ? dernieresVideos : dernieresPhotos); // retirée par un autre proche entre-temps ?
});

// Enregistrer sur le téléphone : feuille de partage sur iPhone (« Enregistrer l'image »),
// téléchargement ailleurs (la photo arrive dans la galerie, dossier Téléchargements).
$('viewer-save').addEventListener('click', async () => {
  const post = viewerPost;
  const video = post.type === 'video';
  $('viewer-save').disabled = true;
  // Une vidéo met plusieurs secondes à venir : le bouton le dit (31/12 ; avant, rien ne bougeait).
  const mot = [...$('viewer-save').childNodes];
  if (video) $('viewer-save').replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Un instant…');
  try {
    const src = (video ? post.videoUrl : post.imageUrl) || await loadMedia(session.fid, post, video ? 'video' : 'image');
    // Appli Android qui ne sait pas encore ranger un fichier : le navigateur du téléphone l'ouvre, et lui sait.
    if (sansTelechargement()) {
      if (!/^https:\/\//i.test(String(src))) { notice(`Pour l'enregistrer, ouvrez ${location.host} dans votre navigateur.`); return; }
      toast(video ? 'La vidéo s\'ouvre dans votre navigateur. Touchez les trois points, puis « Télécharger ».' : 'La photo s\'ouvre dans votre navigateur. Appuyez longuement dessus pour l\'enregistrer.', 7000);
      const a = document.createElement('a');
      a.href = src;
      document.body.append(a);
      a.click();
      a.remove();
      return;
    }
    let blob;
    try {
      const reponse = await fetch(src);
      // Fichier effacé entre-temps : la page d'erreur était rangée comme une vidéo, « Enregistré » à l'appui (1/01).
      if (!reponse.ok) { notice(`${video ? 'La vidéo' : 'La photo'} n'a pas pu être enregistrée.`); return; }
      blob = await reponse.blob();
    } catch (err) {
      // Storage refuse la lecture depuis la page (réglage CORS absent) : on ouvre le fichier,
      // un appui long permet alors de l'enregistrer.
      // Jamais autre chose qu'une adresse https (un envoi modifié pourrait contenir « javascript: »).
      if (!/^https:\/\//i.test(String(src))) { notice(video ? "La vidéo n'a pas pu être enregistrée." : "La photo n'a pas pu être enregistrée."); return; }
      window.open(src, '_blank', 'noopener');
      toast(`Appuyez longuement sur la ${video ? 'vidéo' : 'photo'} pour l'enregistrer.`);
      return;
    }
    const ext = video ? ((post.mime || blob.type).includes('mp4') ? 'mp4' : 'webm') : 'jpg';
    // Chaque photo d'un même envoi a son nom : sinon le téléphone croyait la 2e déjà enregistrée (01/01).
    const rang = video ? -1 : (post.photos || []).findIndex((ph) => ph.imageUrl === post.imageUrl);
    const file = new File([blob], `papote-${post.id}${rang > 0 ? `-${rang + 1}` : ''}.${ext}`, { type: blob.type || (video ? 'video/mp4' : 'image/jpeg') });
    // Appli iPhone : le fichier passe par le téléchargement, que l'appli remet à la feuille de partage d'iOS
    // (« Enregistrer l'image », « Enregistrer dans Fichiers ») ; le partage web n'y est pas garanti.
    if (await enregistrerDansTelephone(file, file.name)) toast('Enregistré dans le téléphone');
    else if (isIos() && !inIosApp() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (err) {
        // Réseau lent : le fichier a mis plus de quelques secondes à arriver, l'iPhone ne relie plus le partage au
        // toucher et le refuse (NotAllowedError). Avant : « L'enregistrement a échoué », à chaque essai. Le fichier
        // est là : un toucher de plus suffit (nuit du 02/12).
        if (err.name !== 'NotAllowedError') throw err;
        if (await askConfirm(video ? 'La vidéo est prête.' : 'La photo est prête.', 'Enregistrer sur ce téléphone')) await navigator.share({ files: [file] });
      }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      // Le fichier part dans les téléchargements du navigateur : sur Android il arrive dans la galerie, sur un
      // ordinateur dans le dossier Téléchargements (« dans le téléphone » y était faux, 03/12).
      if (!inIosApp()) toast(isAndroid() ? 'Enregistré dans le téléphone' : 'Enregistré dans vos téléchargements');
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error(err);
      askConfirm("L'enregistrement a échoué. Vérifiez la connexion.", 'Réessayer', 'Fermer')
        .then((oui) => { if (oui && viewerPost === post && !$('viewer').hidden) $('viewer-save').click(); });
    }
  } finally {
    $('viewer-save').replaceChildren(...mot);
    $('viewer-save').disabled = false;
  }
});

// ---------- Messages ----------

// Écran refait (Tanguy, 23/12 : « elle est pas à notre niveau ») : chaque message est un envoi à la tablette, posé
// comme une carte de photo (qui, quand, « Envoyé, pas vu » / « Vu ✓ »), dans une seule colonne : plus de bulles à
// gauche et à droite qui faisaient croire à une conversation entre proches. Les jours sont séparés (« Hier »,
// « Aujourd'hui »), l'heure seule reste sur la carte. Plus de corbeille sur chaque message : appui long = réactions
// (comme les photos) + Copier / Supprimer.
function jourDe(date) {
  if (!date) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return "Aujourd'hui";
  const hier = new Date(now);
  hier.setDate(now.getDate() - 1);
  if (date.toDateString() === hier.toDateString()) return 'Hier';
  // Presque un an ou plus : l'année à la place du jour de la semaine, sinon on le croit de cette année (31/12).
  const vieux = now - date > 300 * 86400000;
  const j = date.toLocaleDateString('fr-FR', { ...(vieux ? { year: 'numeric' } : { weekday: 'long' }), day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ');
  return j.charAt(0).toUpperCase() + j.slice(1);
}

function carteMessage(post, grand) {
  const mine = post.authorUid === session.uid;
  const li = document.createElement('li');
  li.className = `msg ${mine ? 'mine' : 'theirs'}${post.type === 'reply' ? ' reply' : ''}`;
  li.dataset.post = post.id; // touché sur la cloche : ce message s'éclaire (allerA)
  const tete = document.createElement('div');
  tete.className = 'msg-tete';
  const nom = post.type === 'reply' ? grand : mine ? 'Vous' : post.authorName;
  const rond = faces[post.authorUid] ? avatar(faces[post.authorUid]) : document.createElement('span');
  rond.classList.add('msg-rond');
  if (!faces[post.authorUid]) { rond.textContent = (nom || '?').trim().charAt(0).toUpperCase(); rond.setAttribute('aria-hidden', 'true'); }
  const qui = document.createElement('p');
  qui.className = 'msg-qui';
  const prenom = document.createElement('strong');
  prenom.textContent = nom;
  if ((nom || '').length <= 12) li.classList.add('nom-court'); // jamais coupé, même texte agrandi (famille.css)
  const heure = document.createElement('span');
  heure.className = 'msg-heure';
  heure.textContent = post.createdAt ? heureFr(toDate(post.createdAt)) : '';
  qui.append(prenom, heure);
  tete.append(rond, qui);
  if (post.type === 'message') {
    const badge = document.createElement('span');
    badge.className = `read-badge msg-vu ${post.seenAt ? 'read' : 'unread'}`;
    badge.textContent = post.seenAt ? 'Vu ✓' : post.enRoute ? 'Envoi…' : 'Envoyé, pas vu';
    badge.setAttribute('role', 'button');
    badge.tabIndex = 0;
    badge.addEventListener('click', () => toast(post.enRoute ? TOAST_SERVEUR_MUET : post.seenAt
      ? `Vu par ${grand} ${timeLabel(toDate(post.seenAt)).replace(/(\d+) h(?: (\d+))?$/, (m, h, min) => `${h}\u00a0h${min ? `\u00a0${min}` : ''}`)}.`
      : `${grand} ne l'a pas encore vu.`));
    tete.append(badge);
  }
  li.append(tete);
  if (post.text) {
    const text = document.createElement('p');
    text.className = 'msg-texte';
    text.textContent = post.text;
    li.append(text);
  }
  const reac = ligneReactions(post, session.uid, () => voirReactions(post), session.family.name);
  if (reac) { reac.classList.add('msg-reac'); li.append(reac); }
  // Appui long : les réactions (comme sur une photo) et, dessous, Copier / Supprimer (Tanguy, 07/12 puis 23/12).
  appuiLong(li, async () => {
    if (!li.isConnected) return; // la liste vient d'être redessinée sous le doigt : cette carte n'est plus à l'écran
    const actions = [];
    if (post.text && navigator.clipboard?.writeText) actions.push({ label: 'Copier', value: 'copier', icone: 'copie' });
    if (canDelete(post)) actions.push({ label: 'Supprimer', value: 'supprimer', icone: 'trash', danger: true });
    const actuel = listeReactions(post).find((x) => x.uid === session.uid)?.e || null;
    const choix = await barreReactions(li, actuel, actions);
    if (choix && typeof choix === 'object') {
      if (choix.action === 'copier') navigator.clipboard.writeText(post.text).then(() => toast('Message copié'), () => toast("Le message n'a pas pu être copié."));
      else if (choix.action === 'supprimer') confirmDelete(post, 'ce message', li);
    } else if (choix !== undefined) poserReaction(post, choix);
  });
  aimerAuDouble(li, post);
  return li;
}

// Mes propres messages (balayage fluide du lot X, 23/12 : les cartes prennent toute la largeur, elles apparaissaient
// d'un coup) : la carte « Envoi… » arrive en fondu, puis la vraie carte qui la remplace, UNE fois. Pas le fondu
// « arrive » des messages des autres (fonduNouveaux) : la liste est redessinée en entier à chaque nouveauté, seul un
// message vu pour la première fois s'anime ; un fondu en cours reprend où il en était (jamais de clignotement).
const FONDU_MOI_MS = 180;
const mesMessagesVus = new Map(); // id du message → début de son fondu (performance.now()), -Infinity : sans fondu
let mesMessagesFamille = null;
function fonduDepuis(el, debut) {
  const age = performance.now() - debut;
  if (!(age < FONDU_MOI_MS) || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FONDU_MOI_MS, delay: -age, easing: 'ease-out', fill: 'backwards' });
}
function fonduMesMessages(list, mesCartes) {
  // Autre famille, ou liste pas encore dessinée ni à l'écran : ce qui est là n'arrive pas, c'est la page qui s'ouvre.
  const premiere = mesMessagesFamille !== session.fid || list.offsetParent === null;
  mesMessagesFamille = session.fid;
  const maintenant = performance.now();
  for (const [li, id] of mesCartes) {
    if (!mesMessagesVus.has(id)) mesMessagesVus.set(id, premiere ? -Infinity : maintenant);
    if (!premiere && montee && maintenant - montee < MONTEE_MS && mesMessagesVus.get(id) >= montee) monter(li);
    else fonduDepuis(li, mesMessagesVus.get(id));
  }
}
// Le message que je viens d'envoyer monte du champ de saisie (Tanguy, 30/12) : la bulle « Envoi… », puis la vraie qui la
// remplace en plein vol, continuent le même mouvement.
let montee = null; // performance.now() de l'envoi
const MONTEE_MS = 1000;
let monteeDy = 40;
// Tout de suite, sans attendre l'image suivante : la carte serait déjà posée, puis repartirait d'en bas.
const monter = (li) => monterBulle(li, monteeDy, performance.now() - montee, MONTEE_MS);

let messagesDessines = null; // { fid, posts, jour } : redessinés au retour sur l'appli si le jour a changé
document.addEventListener('visibilitychange', () => {
  const m = messagesDessines;
  if (document.visibilityState !== 'visible' || page !== 'messages' || !m || m.fid !== session?.fid) return;
  if (m.jour !== new Date().toDateString()) renderMessages(m.posts); // les messages d'hier restaient sous « Aujourd'hui »
});
function renderMessages(posts) {
  messagesDessines = { fid: session.fid, posts, jour: new Date().toDateString() };
  const list = $('messages');
  const grand = session.family.name;
  // Les messages vocaux n'existent plus : les anciens ne sont pas montrés.
  const shown = posts.filter((p) => p.type !== 'voice');
  const items = [];
  const cles = [];
  const mesCartes = [];
  let jour = null;
  for (const post of shown.slice().reverse()) {
    const j = jourDe(post.createdAt ? toDate(post.createdAt) : new Date());
    if (j !== jour) {
      jour = j;
      const sep = document.createElement('li');
      sep.className = 'msg-jour';
      sep.textContent = j;
      items.push(sep);
      cles.push(null);
    }
    const carte = carteMessage(post, grand);
    items.push(carte);
    const moi = post.authorUid === session.uid && post.type !== 'reply';
    cles.push(moi ? null : post.id);
    if (moi) mesCartes.push([carte, post.id]);
  }
  // Un message en route que la base renvoie : sa bulle grise s'efface. Reconnu à son identifiant, jamais à son texte :
  // deux « Bonne nuit » de suite, le second encore en attente disparaissait avec le premier (31/12).
  for (const b of bullesEnRoute.slice()) if (shown.some((p) => p.id === b.pid)) retirerBulleEnRoute(b);
  // Remonté lire les anciens : rien ne bouge sous les yeux. Sinon, en bas, sur le dernier.
  const enBas = document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 300;
  const replacer = messagesPoses && !enBas ? garderPlace(list) : null;
  list.replaceChildren(...items);
  // Mon propre message était déjà là en gris (« en route ») : seuls ceux des autres arrivent en fondu.
  fonduNouveaux(list, cles);
  fonduMesMessages(list, mesCartes);
  $('messages-empty').hidden = shown.length > 0;
  montrerBullesEnRoute(!replacer);
  if (replacer) replacer();
  else requestAnimationFrame(() => { window.scrollTo(0, document.body.scrollHeight); messagesPoses = page === 'messages'; });
}

function compterMessage() {
  const left = 160 - $('message-text').value.length;
  $('message-count').textContent = left <= 40 ? `${left}` : '';
  tailleMessage();
}
function updateCount() {
  compterMessage();
  garderBrouillonMessage();
}
// La zone de texte grandit avec le message ; au-delà de sa taille maximale elle défile (31/12 : le début d'un long
// message n'était plus relisible). La liste garde la place au-dessus d'elle, et reste sur le dernier message.
function tailleMessage() {
  const champ = $('message-text');
  if (!champ.offsetParent) return; // page pas à l'écran : mesurée à son ouverture
  const enBas = document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 40;
  champ.style.height = 'auto';
  champ.style.height = `${champ.scrollHeight}px`;
  champ.style.overflowY = champ.scrollHeight > champ.clientHeight + 4 ? 'auto' : '';
  $('view-messages').style.setProperty('--msg-barre', `${$('form-message').offsetHeight}px`);
  if (enBas) window.scrollTo(0, document.body.scrollHeight);
}
// ---------- Ce qui est commencé est gardé sur le téléphone ----------
// Un message, « Vos informations », une photo choisie, un rappel en cours d'écriture : gardés sur ce téléphone dès la
// première lettre, pour ce compte seulement, et remis en place à la prochaine ouverture, que la page ait été
// rechargée par le téléphone, que l'appli ait été fermée ou que le réseau ait disparu (Tanguy, 04/12 : « c'est
// important d'enregistrer »). Avant : gardés pour l'onglet seulement (sessionStorage), donc perdus appli fermée.
// 24 h au plus ; effacés dès que c'est envoyé, enregistré ou refermé par la personne, et à la déconnexion.
// Rien de secret n'y va : ni mot de passe du Wi-Fi, ni code de connexion.
const BROUILLON_MS = 24 * 3600 * 1000;
// Revenu dans l'heure : l'écran où l'on écrivait se rouvre tout seul. Plus tard, le texte attend dans son champ.
const REPRISE_ECRAN_MS = 60 * 60 * 1000;
function brouillonEcrire(cle, v) {
  try {
    if (v) localStorage.setItem(cle, JSON.stringify({ ...v, le: Date.now() }));
    else localStorage.removeItem(cle);
  } catch (e) { /* mémoire du téléphone indisponible : rien n'est gardé, rien ne casse */ }
}
/** Le brouillon de ce compte (uid), s'il a moins de 24 h ; sinon il est oublié. */
function brouillonLire(cle, uid) {
  try {
    const b = JSON.parse(localStorage.getItem(cle) || 'null');
    if (!b) return null;
    if (!uid || b.uid !== uid || !(Date.now() - b.le < BROUILLON_MS)) { localStorage.removeItem(cle); return null; }
    return b;
  } catch (e) { return null; }
}
const brouillonRecent = (b) => !!b && Date.now() - b.le < REPRISE_ECRAN_MS;

// Brouillon du message : un téléphone recharge parfois la page quand Papote revient de derrière (appel reçu, autre
// appli, écran verrouillé longtemps), ou ferme l'appli. Le message commencé revient, au lieu d'être à retaper (passe
// « interruptions » du 04/12). Gardé pour ce compte et cette famille ; effacé dès que le champ est vide (message envoyé).
const MESSAGE_BROUILLON_KEY = 'papote-message-brouillon';
function garderBrouillonMessage() {
  if (!session) return;
  const texte = $('message-text').value;
  brouillonDeCetteFamille(MESSAGE_BROUILLON_KEY, session); // celui commencé pour une autre de mes familles l'attend toujours
  brouillonEcrire(MESSAGE_BROUILLON_KEY, texte.trim() ? { uid: session.uid, fid: session.fid, texte } : null);
}
// Autre famille ouverte (01/01) : le message commencé pour Mamie Emma restait dans le champ et pouvait partir chez Papi
// Jean ; et sans réponse du serveur, les messages de l'une s'affichaient chez l'autre. Le texte attend dans sa famille.
// Rend true si l'on vient de changer de famille.
let messagesFamille = null;
const messagesAilleurs = new Map(); // famille → message commencé, tant que l'appli reste ouverte
function messagesDeCetteFamille() {
  const autre = !!messagesFamille && messagesFamille !== session.fid;
  if (autre) {
    messagesAilleurs.set(messagesFamille, $('message-text').value);
    brouillonDeCetteFamille(MESSAGE_BROUILLON_KEY, session);
    const garde = messagesAilleurs.get(session.fid);
    $('message-text').value = (garde ?? brouillonLire(MESSAGE_BROUILLON_KEY, session.uid)?.texte) || '';
    if (garde === undefined) compterMessage(); else updateCount(); // relu du téléphone : il garde l'heure où il a été écrit
    $('messages').replaceChildren();
    $('messages-empty').hidden = true;
    messagesDessines = null;
    montrerLimiteMessages(null);
  }
  messagesFamille = session.fid;
  return autre;
}
/** Remet le message commencé dans son champ. Rend true s'il vient d'être écrit (moins d'une heure). */
function reprendreBrouillonMessage() {
  try { sessionStorage.removeItem(MESSAGE_BROUILLON_KEY); } catch (e) { /* version d'avant */ }
  brouillonDeCetteFamille(MESSAGE_BROUILLON_KEY, session);
  const b = brouillonLire(MESSAGE_BROUILLON_KEY, session.uid);
  if (!b || b.fid !== session.fid || typeof b.texte !== 'string' || $('message-text').value) return false;
  $('message-text').value = b.texte.slice(0, 160);
  updateCount();
  // Remis en place, pas retapé : il garde l'heure où il a été écrit (sinon il ne vieillirait jamais).
  try { localStorage.setItem(MESSAGE_BROUILLON_KEY, JSON.stringify(b)); } catch (e) { /* rien */ }
  return brouillonRecent(b);
}
$('message-text').addEventListener('input', updateCount);
// Texte collé (ou dicté d'un coup) plus long que ce que le champ accepte : le navigateur garde le début et jette la fin
// SANS RIEN DIRE (message de 160 caractères, légende de 60). Un long texte collé depuis WhatsApp partait coupé, sans que
// le proche le voie (7e passe clavier, 10/12). Il est maintenant prévenu, le texte reste dans le champ pour être raccourci.
document.addEventListener('beforeinput', (e) => {
  const champ = e.target;
  if (!champ?.matches?.('#message-text, #post-text') || !(champ.maxLength > 0)) return;
  const arrive = e.data ?? e.dataTransfer?.getData?.('text/plain') ?? '';
  if (arrive.length < 2) return; // une lettre tapée : le compteur suffit
  const garde = champ.value.length - Math.abs((champ.selectionEnd ?? 0) - (champ.selectionStart ?? 0));
  if (garde + arrive.length <= champ.maxLength) return;
  setTimeout(() => toast(`Trop long : seuls les ${champ.maxLength} premiers caractères sont gardés.`), 0);
}, true);

$('form-message').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('message-text').value.trim();
  if (!text) {
    if (performance.now() - montee < 1000 && montee) return; // second toucher d'un double toucher sur « Envoyer »
    // « Envoyer » sans rien d'écrit : sur ordinateur, le champ prend la main ; sur téléphone (pas de clavier tout
    // seul), le champ s'éclaire un instant, comme dans le chat : le toucher a un effet visible (relecture du 07/12).
    const zone = $('message-text');
    zone.focus();
    if (document.activeElement !== zone) { zone.classList.remove('champ-eclaire'); zone.getBoundingClientRect(); zone.classList.add('champ-eclaire'); }
    return;
  }
  // Pas attendu par le bouton (on peut écrire le message suivant pendant que celui-ci part) : son échec est dit quand même.
  sansAttendre($('btn-message'), envoyerMessage(text));
});

// Envoie un message écrit. Le champ est vidé tout de suite : le message s'affiche dans la conversation
// sans attendre le serveur (réseau lent : sinon le texte reste écrit et donne envie de le renvoyer).
// Plusieurs messages peuvent être en route en même temps (un message rapide juste après un message
// écrit, ou deux écrits à la suite) : le bouton reste utilisable (31/12 : grisé jusqu'à 15 s sur un réseau lent, le
// message suivant ne partait pas). Le champ vidé tout de suite suffit contre un double toucher.
// Bulles « en route » : le message apparaît dans la conversation à l'instant où on touche Envoyer,
// en gris avec « Envoi… », et devient indigo quand la base le renvoie (4 s de vide sinon en 4G,
// relecture du 28/10). Sans réseau, la bulle reste avec « En attente de réseau ».
const bullesEnRoute = [];
// Celles de ce compte et de cette famille seulement (31/12 : un message en attente pour une famille se montrait dans la
// conversation de l'autre).
const bullesDIci = () => bullesEnRoute.filter((b) => b.fid === session?.fid && b.uid === session?.uid);
function bulleEnRoute(text, etat) {
  // Même carte que les messages partis (écran refait le 23/12), en pointillés, avec « Envoi… » à la place de « Vu ».
  const li = document.createElement('li');
  li.className = 'msg mine en-route';
  li.__fondu = performance.now(); // arrive en fondu (montrerBullesEnRoute), une fois
  const t = document.createElement('p');
  t.className = 'msg-texte';
  t.textContent = text;
  const foot = document.createElement('p');
  foot.className = 'msg-etat';
  foot.textContent = etat;
  li.append(t, foot);
  return li;
}
// Mon message en attente de réseau (19/11 : sans réseau, on ne pouvait pas supprimer ses propres messages, alors que
// la poubelle restait sur ceux des autres pour un responsable) : on peut le retirer avant qu'il ne parte.
function poubelleEnAttente(bulle, id) {
  const foot = bulle.li.querySelector('.msg-etat');
  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'bubble-del';
  del.setAttribute('aria-label', 'Supprimer ce message');
  del.append(icon('trash'));
  del.addEventListener('click', async () => {
    if (del.disabled) return;
    del.disabled = true;
    await questionFaire('Supprimer ce message ? Il ne partira pas.', async () => {
      const encore = await outbox('readonly', (store) => store.get(id));
      if (!encore || pidQuiPart === bulle.pid) {
        // Déjà parti entre-temps : il est dans la conversation, avec sa propre poubelle.
        retirerBulleEnRoute(bulle);
        throw new Rate('Ce message venait de partir', 'Vous pouvez le supprimer dans la conversation.', { reessayer: false });
      }
      await outbox('readwrite', (store) => store.delete(id)).catch((err) => { console.error(err); throw new Rate('Le message est toujours là', 'La suppression n\'a pas marché.'); });
      retirerBulleEnRoute(bulle);
      renderOutbox();
      return ['Message supprimé', '', { bref: true }];
    });
    del.disabled = false;
  });
  foot.prepend(del);
}
function montrerBullesEnRoute(descendre = true) {
  const list = $('messages');
  list.querySelectorAll('.en-route').forEach((e) => e.remove());
  const bulles = bullesDIci();
  if (!bulles.length) return;
  list.append(...bulles.map((b) => b.li));
  for (const b of bulles) if (b.li.__fondu != null) fonduDepuis(b.li, b.li.__fondu);
  $('messages-empty').hidden = true;
  // Remonté lire les anciens pendant qu'un message attend le réseau : la page ne redescend pas toute seule.
  if (descendre) requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
}
// Messages encore en attente sur ce téléphone (31/12) : appli fermée puis rouverte sans réseau, ils n'étaient plus dans
// la liste et semblaient perdus. Leur carte revient, avec sa corbeille ; elle s'en va quand il ne reste rien à envoyer.
const etatEnAttente = () => (!abonnementOk(session?.family) ? 'En attente' : horsReseau() ? 'En attente de réseau' : 'Nouvel essai automatique');
function bullesGardees(attente) {
  for (const b of bullesEnRoute.slice()) if (b.gardee && b.fid === session.fid && !attente.some((x) => x.pid === b.pid)) retirerBulleEnRoute(b);
  if (page !== 'messages') return;
  // Le réseau est revenu mais l'envoi attend encore : « En attente de réseau » n'est plus vrai.
  for (const b of bullesEnRoute) if (b.gardee && b.fid === session.fid) b.li.querySelector('.msg-etat').lastChild.data = etatEnAttente();
  let plus = false;
  for (const item of attente) {
    if (item.kind !== 'message' || !item.pid || bullesEnRoute.some((b) => b.pid === item.pid)) continue;
    // En train de partir (réseau lent) : sa vraie carte « Envoi… » est déjà dans la liste (01/01 : il y était deux fois).
    if ($('messages').querySelector(`[data-post="${CSS.escape(item.pid)}"]`)) continue;
    const b = { text: item.text, li: bulleEnRoute(item.text, etatEnAttente()), depuis: Date.now(), uid: session.uid, fid: item.fid, pid: item.pid, gardee: true };
    poubelleEnAttente(b, item.id);
    bullesEnRoute.push(b);
    plus = true;
  }
  // Ou déjà connue mais plus dans la liste (vidée en passant par une autre de mes familles, 01/01).
  if (plus || bullesEnRoute.some((b) => b.fid === session.fid && !b.li.isConnected)) montrerBullesEnRoute();
}
function retirerBulleEnRoute(b) {
  const i = bullesEnRoute.indexOf(b);
  if (i >= 0) bullesEnRoute.splice(i, 1);
  b.li.remove();
  // C'était le seul : « Aucun message », pas une page blanche (01/01).
  if (messagesDessines && messagesDessines.fid === session?.fid && !$('messages').children.length) $('messages-empty').hidden = false;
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
async function verifierLimiteMessages(fid = session?.fid) {
  if (!fid) return false;
  const fin = await limiteDuJour(fid, 'bloqueJusqua');
  if (session?.fid === fid) montrerLimiteMessages(fin);
  return !!fin;
}
// Refusé parce que la journée est pleine, et son texte ne peut pas revenir dans le champ : on le dit, avec le texte.
const direJourneePleine = (text) => notice(`Votre message « ${text} » n'est pas parti : ${TEXTE_LIMITE_MESSAGES.charAt(0).toLowerCase()}${TEXTE_LIMITE_MESSAGES.slice(1)}`);
// Écriture refusée : est-ce la limite du jour ?
const refusParLimite = async (err, fid = session?.fid) => err?.code === 'permission-denied' && verifierLimiteMessages(fid);

// Pas parti : son texte revient dans le champ, s'il est libre. Rend false si rien n'a pu être rendu.
function rendreAuChamp(text, fid) {
  const champ = $('message-text');
  if (session?.fid !== fid) return false;
  if (!champ.value) { champ.value = text; updateCount(); }
  return champ.value === text;
}

// toutPret : message rapide ; ce qui était en train d'être écrit reste dans le champ (31/12 : il était effacé).
async function envoyerMessage(text, toutPret = false) {
  if (paused()) return;
  if (finLimiteMessages && finLimiteMessages > new Date()) { montrerLimiteMessages(finLimiteMessages); return; }
  const item = { kind: 'message', text, author: { authorUid: session.uid, authorName: session.member.name }, pid: nouvelIdEnvoi() };
  if (!toutPret) { $('message-text').value = ''; updateCount(); }
  const bulle = { text, li: bulleEnRoute(text, 'Envoi…'), depuis: Date.now(), uid: session.uid, fid: session.fid, pid: item.pid };
  bullesEnRoute.push(bulle);
  montee = performance.now();
  montrerBullesEnRoute();
  window.scrollTo(0, document.body.scrollHeight); // sa place définitive, pour partir du champ de saisie
  monteeDy = hauteurMontee(bulle.li, $('form-message'));
  monter(bulle.li);
  try {
    if (horsReseau()) throw new Error('hors ligne');
    const envoi = envoyerGarde(item);
    if (await serveurMuet(envoi)) {
      // Le serveur ne répond pas : le message est déjà dans la conversation (mémoire de l'appli) et partira tout
      // seul. On retire la bulle « Envoi… » (sinon il serait affiché deux fois), on le dit, et rien n'est remis en
      // attente (ce serait envoyé deux fois).
      retirerBulleEnRoute(bulle);
      toast(TOAST_SERVEUR_MUET);
      envoi.catch(async (err) => {
        if (await refusParLimite(err, item.fid)) { oublierEnvoi(item); direJourneePleine(text); return; } // 01/01 : il disparaissait sans un mot
        console.warn('Message mis en attente', err);
        queue(item);
      });
      return;
    }
    coeursBulle([...$('messages').querySelectorAll('.msg.mine')].pop());
    // La base renvoie le message tout de suite après : la vraie bulle prend la place de celle-ci.
    setTimeout(() => retirerBulleEnRoute(bulle), 1500);
  } catch (err) {
    // Journée pleine : le message n'est pas mis en attente (il serait refusé à chaque essai) ; son texte revient
    // dans le champ, rien n'est perdu.
    // La famille du message, pas celle ouverte maintenant : on a pu en changer pendant l'envoi (01/01).
    if (await refusParLimite(err, bulle.fid)) {
      await oublierEnvoi(item);
      retirerBulleEnRoute(bulle);
      const perdu = !toutPret && !rendreAuChamp(text, bulle.fid); // le suivant est déjà commencé
      // Page quittée pendant « Envoi… » : la barre qui le dit n'est plus à l'écran (01/01).
      if (perdu || page !== 'messages' || session?.fid !== bulle.fid) direJourneePleine(text);
      return;
    }
    console.warn('Message mis en attente', err);
    bulle.li.querySelector('.msg-etat').textContent = etatEnAttente();
    const id = await queue(item);
    if (id != null) { poubelleEnAttente(bulle, id); bulle.gardee = true; }
    // Pas gardé (téléphone plein, l'échec vient d'être dit) : il ne partirait jamais, sa carte « En attente » mentait (01/01).
    else if (toutPret || rendreAuChamp(text, bulle.fid)) retirerBulleEnRoute(bulle);
  }
}

// Le serveur ne répond pas (panne Firebase : ce n'est pas « hors ligne », le téléphone a du réseau). L'écriture
// reste dans la mémoire de l'appli (cache persistant) et partira d'elle-même dès que le serveur revient, même si
// l'appli est fermée entre-temps. Au bout de 15 s, on ferme la fenêtre et on le dit, plutôt que de laisser
// « Envoi… » tourner sans fin. Rien n'est remis en attente (outbox) : ce serait envoyé deux fois (inspection 5, 3/11).
const SERVEUR_MUET_MS = 15_000;
const TOAST_SERVEUR_MUET = 'Envoi en cours, il se termine automatiquement.'; // (Tanguy, 19/12 : « tout seul » faisait peu pro)
// Un transfert qui avance (photo ou vidéo sur une 4G faible) n'est pas un serveur muet : les 15 s se comptent
// depuis le dernier progrès du transfert (passe réseau du 04/12 : une photo ou une vidéo qui mettait plus de 15 s à
// monter voyait sa fenêtre se refermer en plein envoi, à 47 %, avec « partira tout seul dans un instant »).
let dernierProgres = 0;
function serveurMuet(promesse) {
  const debut = Date.now();
  let veille;
  const muet = new Promise((r) => {
    veille = setInterval(() => { if (Date.now() - Math.max(debut, dernierProgres) >= SERVEUR_MUET_MS) r(true); }, 500);
  });
  return Promise.race([promesse.then(() => false), muet]).finally(() => clearInterval(veille));
}

// ---------- Première ouverture : régler la tablette pas à pas (responsable) ----------
// La nuit (22 h – 7 h), le son, le SOS : proposé une fois à chaque responsable, sur ce téléphone, tant qu'il ne
// l'a jamais vu. Famille préparée à la commande : toujours (elle naît avec ses options, M4 du 12/11) ; famille d'avant
// toute neuve (ni veille, ni options) aussi. Tout reste modifiable ensuite dans Réglages > La tablette.
const INTRO_KEY = 'papote.introTablette.';
const UN_JOUR_MS = 24 * 3600 * 1000;
// Heures proposées à une nouvelle famille (Tanguy, 29/12) ; le serveur les pose à la création (functions/installation.js,
// VEILLE_NOUVELLE_FAMILLE). Une famille d'avant sans réglage garde 23 h – 5 h (VEILLE_DEFAUT).
const NUIT_PROPOSEE = { active: true, de: 22, a: 7 };
// Après un changement de page, le 2e appui d'un double appui ne compte pas (il sauterait une page).
const INTRO_PAUSE_MS = 400;
// Le souvenir n'était gardé que sur l'appareil : sur un nouveau PC, « Réglons la tablette » revenait à un responsable
// d'une famille réglée depuis des jours (vrai essai de Tanguy, 10/12). Deux souvenirs qui suivent la famille partout :
// families/{fid}.reglee, écrit dès qu'un responsable a fini ou passé ce guide (plus personne ne le revoit), et, pour
// les familles d'avant ce champ, la tablette entrée dans la famille depuis plus d'un jour.
// Depuis le 24/12, la tablette entre dans la famille chez Papote, des jours avant d'arriver : sa date d'entrée ne dit plus
// rien, et « La tablette est arrivée » ne s'ouvrait plus pour personne (31/12). Seul reglee compte alors.
const ENTREE_CHEZ_PAPOTE_DEPUIS = Date.UTC(2026, 11, 24);
function tabletteDejaReglee() {
  if (session.family.reglee) return true;
  const entrees = tabletMembers.map((m) => m.joinedAt?.toMillis?.()).filter((t) => typeof t === 'number');
  const entree = Math.min(...entrees);
  return entrees.length > 0 && entree < ENTREE_CHEZ_PAPOTE_DEPUIS && Date.now() - entree > UN_JOUR_MS;
}

function introAFaire({ sansTablette = false } = {}) {
  const f = session.family;
  if (!amFamilyAdmin() || f.nomAChoisir) return false;
  // En deuil, arrêtée ou bloquée : « Mamie entend bien ? » serait déplacé. Les questions viendront si tout reprend.
  if (enDeuil() || !abonnementOk(f)) return false;
  if (!sansTablette && (membresDuCache || !tabletMembers.length)) return false;
  if (!f.installation?.preparee && (f.veille || f.options)) return false;
  // Fiches du serveur seulement (la copie gardée peut dater d'avant) ; avec sansTablette, on ne sait pas encore.
  if (!membresDuCache && tabletMembers.length && tabletteDejaReglee()) return false;
  try { return localStorage.getItem(INTRO_KEY + session.fid) !== '1'; } catch (e) { return false; }
}

function introVue() {
  try { localStorage.setItem(INTRO_KEY + session.fid, '1'); } catch (e) { /* rien */ }
  // Pour tous les appareils et tous les responsables. Un échec (hors ligne) n'empêche rien : le souvenir de cet
  // appareil et la règle « depuis plus d'un jour » restent.
  if (!session.family.reglee) {
    updateDoc(doc(db, 'families', session.fid), { reglee: true, rev: increment(1) })
      .catch((err) => console.warn('Guide de la tablette : souvenir non écrit', err));
  }
}

// Une question sur la personne par page (Tanguy, 30/12 : « Mamie est à l'aise, réglez le son… »), avec sa scène
// (js/premiers-pas.js). « Mamie entend bien ? » règle les trois volumes d'un coup ; le détail reste dans Réglages.
const NIVEAUX_SON = {
  bien: { volumeSonnerie: 75, volume: 75, volumeAppel: 75 }, // chiffres de Tanguy (30/12)
  moyen: { volumeSonnerie: 85, volume: 85, volumeAppel: 85 },
  mal: { volumeSonnerie: 100, volume: 100, volumeAppel: 100 },
};
const SONS_DE_DEPART = { volumeSonnerie: 100, volume: 80, volumeAppel: 100 }; // une tablette jamais réglée
const PAGES_INTRO = [
  { cle: 'arrivee', titre: () => 'La tablette est arrivée', scene: 'boite', bouton: 'Commencer', autre: 'Plus tard' },
  { cle: 'aise', titre: (nom) => `${nom} est à l'aise ?`, scene: 'regle-aise',
    choix: [['oui', 'Oui'], ['non', 'Pas vraiment']] },
  { cle: 'son', titre: (nom) => `${nom} entend bien ?`, scene: 'regle-son', phrase: 'La tablette sonnera et parlera au bon volume.',
    choix: [['bien', 'Très bien'], ['moyen', 'Moyen'], ['mal', 'Mal']] },
  { cle: 'voix', titre: (nom) => `Lire les messages à ${nom} ?`, scene: 'regle-voix', phrase: 'La tablette les affiche toujours. Elle peut aussi les lire à voix haute.',
    choix: [['oui', 'Oui, à voix haute'], ['non', 'Non']] },
  { cle: 'nuit', titre: (nom) => `Quand dort ${nom} ?`, scene: 'regle-nuit', phrase: 'La nuit, l\'écran s\'éteint. Un toucher, un appel ou un rappel le rallume.' },
  { cle: 'sos', titre: (nom) => `Un bouton SOS pour ${nom} ?`, scene: 'regle-sos',
    choix: [['oui', 'Oui'], ['non', 'Non']] },
  { cle: 'pret', scene: 'proches', bouton: 'Inviter la famille', autre: 'Terminer' },
];

function showIntroTablette() {
  if (!introAFaire()) return false;
  const { fid } = session;
  const nom = session.family.name;
  const sonsActuels = () => ({ volumeSonnerie: sonnerieActuelle(), volume: volumeActuel(), volumeAppel: appelActuel() });
  // Les réglages déjà en place (famille préparée : SOS allumé, lecture…) ; sinon ceux de départ.
  const enPlace = () => {
    const o = session.family.options || {};
    const sons = sonsActuels();
    const memesSons = (n) => Object.entries(n).every(([c, v]) => sons[c] === v);
    return {
      aise: JEUX.some(([j]) => o.jeux?.[j]) ? 'oui' : 'non',
      // Tablette jamais réglée : « Moyen » est proposé, et ses volumes sont écrits à la fin (la réponse cochée dit
      // toujours le vrai). Volumes réglés autrement dans Réglages : rien de coché, rien n'est changé sans un toucher.
      son: Object.keys(NIVEAUX_SON).find((k) => memesSons(NIVEAUX_SON[k])) || (memesSons(SONS_DE_DEPART) ? 'moyen' : ''),
      voix: o.lecture !== false ? 'oui' : 'non',
      sos: o.sos !== false ? 'oui' : 'non',
    };
  };
  const reponses = enPlace();
  // Un autre responsable répond en même temps : seules les réponses touchées ici comptent, les autres suivent la famille
  // (1er/01 : « Continuer » sans rien toucher remettait les réglages d'avant à la place des siens).
  const touchees = new Set();
  const suivreFamille = () => {
    for (const [c, v] of Object.entries(enPlace())) if (!touchees.has(c)) reponses[c] = v;
    if (touchees.has('nuit')) return;
    const veille = session.family.veille ? veilleActuelle() : NUIT_PROPOSEE;
    de.value = valeurHeure(veille.de, veille.deMin);
    a.value = valeurHeure(veille.a, veille.aMin);
  };
  const back = document.createElement('div');
  back.className = 'guide-back intro-back pas pas-plein';
  back.setAttribute('role', 'dialog');
  back.setAttribute('aria-modal', 'true');
  back.setAttribute('aria-labelledby', 'intro-titre');
  const carte = ({ cle, choix }) => (choix ? `<div class="intro-choix" role="radiogroup" aria-labelledby="intro-titre">${choix.map(([v, mot]) => `<button type="button" role="radio" data-reponse="${v}">${mot}</button>`).join('')}</div>` : '')
    + (cle === 'son' ? `<div class="setup-son-ligne intro-essai"><div class="setup-son-ctrl"><input type="range" min="10" max="100" step="5" hidden><button type="button" class="setup-essai volume-essai" data-essai="sonnerie" aria-label="Faire sonner la tablette"><svg aria-hidden="true"><use href="#i-play"/></svg><span>Faire sonner</span></button></div><p class="volume-aide muted small" aria-live="polite"></p></div>` : '')
    + (cle === 'nuit' ? `<div class="sleep-hours"><label>De <select id="intro-de">${OPTIONS_COUCHER}</select></label><label>à <select id="intro-a">${OPTIONS_REVEIL}</select></label></div>` : '');
  back.innerHTML = `<button type="button" class="pas-retour" aria-label="Retour" hidden><svg aria-hidden="true"><use href="#i-back"/></svg></button>
    <div class="pas-etapes" aria-hidden="true">${PAGES_INTRO.slice(1, -1).map(() => '<i></i>').join('')}</div>
    <form class="intro-form" novalidate>
      <div class="pas-corps">
        <div class="pas-haut"><h1 id="intro-titre" tabindex="-1"></h1><p class="pas-phrase"></p></div>
        ${PAGES_INTRO.slice(1, -1).map((p) => `<div class="pas-carte intro-page" data-page="${p.cle}" hidden>${carte(p)}</div>`).join('')}
        <p class="error intro-error" role="alert" hidden></p>
        <div class="pas-scene"></div>
      </div>
      <div class="pas-pied">
        <button type="submit" class="primary intro-next"></button>
        <button type="button" class="link intro-prev"></button>
      </div>
    </form>`;
  const $i = (sel) => back.querySelector(sel);
  const scene = $i('.pas-scene');
  const etapes = [...back.querySelectorAll('.pas-etapes i')];
  const de = $i('#intro-de');
  const a = $i('#intro-a');
  // Le même essai que Réglages > Volumes : sur sa ligne, avec « Arrêter », sans fenêtre par-dessus (Tanguy, 29/12).
  const barre = $i('.intro-essai input');
  brancherEssai($i('.intro-essai'));

  let i = 0;
  let changeeLe = -Infinity;
  // La réponse cochée, et la scène qui la montre.
  const montrer = () => {
    const { cle } = PAGES_INTRO[i];
    back.querySelectorAll(`[data-page="${cle}"] [data-reponse]`).forEach((b) => {
      const oui = b.dataset.reponse === reponses[cle];
      b.setAttribute('aria-checked', String(oui));
      b.tabIndex = oui || !reponses[cle] ? 0 : -1;
    });
    barre.value = String((NIVEAUX_SON[reponses.son] || sonsActuels()).volumeSonnerie);
    barre.dispatchEvent(new Event('input')); // ce qui était dit d'un essai à un autre volume s'efface
    repondreScene(scene, reponses[cle] || '', { de: de.selectedOptions[0]?.textContent, a: a.selectedOptions[0]?.textContent });
  };
  const render = () => {
    arreterEssai(); // étape quittée : la tablette se tait
    suivreFamille();
    changeeLe = performance.now();
    const page = PAGES_INTRO[i];
    const bout = i === 0 || i === PAGES_INTRO.length - 1;
    back.dataset.page = page.cle;
    back.querySelectorAll('.intro-page').forEach((p) => { p.hidden = p.dataset.page !== page.cle; });
    etapes.forEach((e, k) => { e.className = k < i - 1 ? 'fait' : k === i - 1 ? 'ici' : ''; });
    $i('.pas-etapes').hidden = bout;
    $i('.pas-retour').hidden = bout;
    $i('.intro-prev').hidden = !bout;
    $i('.intro-next').textContent = page.bouton || 'Continuer';
    $i('.intro-prev').textContent = page.autre || '';
    $i('.intro-error').hidden = true;
    let titre = page.titre?.(nom);
    let { phrase } = page;
    // La vraie page de SA tablette : jamais de Loisirs promis à une tablette qui n'a encore que les jeux.
    const loisirs = tabletteALoisirs();
    if (page.cle === 'aise') phrase = loisirs ? 'Si oui, des loisirs s\'ajoutent sur sa tablette : jeux, quiz, journal.' : 'Si oui, des jeux s\'ajoutent sur sa tablette.';
    if (page.cle === 'sos') phrase = `Il ${textesSos(surBox(session.family.abonnement)).option.replace(/^./, (l) => l.toLowerCase())}`;
    if (page.cle === 'arrivee') phrase = `Quelques questions sur ${nom}. Tout reste réglable plus tard, dans Réglages.`;
    // Le dernier mot dit le vrai (testeur, V7 du 17/11) : « est réglée » seulement si la tablette est là ; en route,
    // les réglages l'attendent. Fiches pas encore données par le serveur : on ne dit pas « dès son arrivée » (05/12).
    if (page.cle === 'pret') {
      const arrivee = tabletMembers.length > 0 || membresDuCache;
      titre = arrivee ? "C'est prêt !" : "C'est noté !";
      phrase = arrivee
        ? `Invitez la famille pour ${queOuQu(nom)}${nom} reçoive des photos de tout le monde.`
        : `La tablette prendra ces réglages dès son arrivée. Invitez la famille pour ${queOuQu(nom)}${nom} reçoive des photos.`;
    }
    poserTitre($i('h1'), titre, titre.includes(nom) ? nom : '');
    $i('.pas-phrase').textContent = phrase;
    poserScene(scene, page.scene, { prenom: session.member.name || 'Julie', jeux: reponses.aise === 'oui', loisirs });
    montrer();
    back.scrollTop = 0;
  };
  const aller = (k) => { i = k; render(); $i('h1').focus({ preventScroll: true }); };
  // Le bouton du bas ne bouge pas, mais une page en remplace une autre : le 2e appui d'un double appui ne compte pas.
  back.addEventListener('click', (e) => {
    if (performance.now() - changeeLe < INTRO_PAUSE_MS && e.target.closest('.pas-pied, .pas-retour')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  back.addEventListener('click', (e) => {
    const b = e.target.closest('[data-reponse]');
    if (b?.closest('.intro-choix')) { const { cle } = PAGES_INTRO[i]; touchees.add(cle); reponses[cle] = b.dataset.reponse; montrer(); }
    // « + » de la dernière page (Tanguy, 30/12) : comme « Inviter la famille ».
    if (e.target.closest('.pp-plus')) $i('.intro-next').click();
  });
  back.addEventListener('keydown', (e) => { // flèches du clavier, comme de vrais boutons radio
    const b = e.target.closest?.('.intro-choix button');
    const sens = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!b || !sens) return;
    e.preventDefault();
    const tous = [...b.parentElement.children];
    const autre = tous[(tous.indexOf(b) + sens + tous.length) % tous.length];
    autre.click();
    autre.focus();
  });
  for (const s of [de, a]) s.addEventListener('change', () => { touchees.add('nuit'); montrer(); });
  // Une seule fenêtre au démarrage (testeur, V8 du 17/11 : 5 écrans de réglages puis 3 de guide) : après les
  // réglages, pas de petit guide ; l'accueil le remplace (« Envoyer une photo », les tuiles).
  const close = () => { arreterEssai(); introVue(); guideVu(); back.remove(); };
  // Famille quittée, changée (notification d'une autre famille touchée) ou plus responsable : les questions partent sans
  // rien écrire. Restées ouvertes, leurs réponses allaient dans l'autre famille, SOS compris (1er/01).
  back.papoteRetirer = () => { arreterEssai(); back.remove(); };

  async function enregistrer() {
    suivreFamille();
    const sons = sonsActuels();
    const options = { ...sansVocal(session.family.options), lecture: reponses.voix === 'oui', sos: reponses.sos === 'oui' };
    // Jeux : seulement si la réponse a changé (29/12 : « Suivant » coupait les jeux d'une famille qui les avait).
    if (reponses.aise !== enPlace().aise) options.jeux = Object.fromEntries(JEUX.map(([id]) => [id, reponses.aise === 'oui']));
    const volumes = Object.fromEntries(Object.entries(NIVEAUX_SON[reponses.son] || {}).filter(([c, v]) => v !== sons[c]));
    // Une écriture par réglage : chaque règle n'accepte qu'un champ (avec rev) à la fois.
    const ecrire = (data) => updateDoc(doc(db, 'families', fid), { ...data, rev: increment(1) });
    // Sans réseau, l'écriture n'échoue pas, elle attend : « Continuer » restait gris sans un mot (31/12). Réseau perdu en
    // route : gardé, dit après 15 s, comme les réglages.
    if (horsReseau()) throw new PasDeReseauError();
    await ecrireReglage(Promise.all([ecrire({ veille: veilleChoisie(de, a) }),
      ...(Object.keys(volumes).length ? [ecrire(volumes)] : []), ecrire({ options })]));
  }

  $i('.pas-retour').addEventListener('click', () => aller(i - 1));
  $i('.intro-prev').addEventListener('click', () => {
    // « Plus tard » : SOS famille est quand même activé, comme à l'installation complète.
    if (i === 0 && !session.family.options) {
      updateDoc(doc(db, 'families', session.fid), { options: { sos: true }, rev: increment(1) })
        .catch((err) => console.warn('SOS non activé', err));
    }
    close();
  });
  $i('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const suivant = $i('.intro-next');
    if (suivant.disabled) return;
    if (i === PAGES_INTRO.length - 1) { close(); openPage('invite'); return; }
    if (i === PAGES_INTRO.length - 2) {
      suivant.disabled = true;
      $i('.pas-retour').disabled = true;
      try {
        await enregistrer();
      } catch (err) {
        (err?.code === 'pas-de-reseau' ? console.warn : console.error)(err);
        showError($i('.intro-error'), "L'enregistrement a échoué. Vérifiez la connexion et réessayez.");
        return;
      } finally {
        suivant.disabled = false;
        $i('.pas-retour').disabled = false;
      }
      if (!back.isConnected) return; // famille changée pendant l'enregistrement
      // Noté dès que les réponses sont gardées : l'appli fermée sur « C'est prêt ! » reposait toutes les questions.
      introVue();
      guideVu();
    }
    aller(i + 1);
  });
  effacerToast(); // « La tablette est arrivée » cachait « Commencer »
  document.body.append(back); // d'abord dans la page : la scène se mesure
  render();
  changeeLe = -Infinity; // la première page répond tout de suite
  majEcouter();
  return true;
}

// ---------- Tout télécharger : photos, vidéos et messages (fichier .zip) ----------
// Tout ce que la famille a envoyé, pour le garder (au-delà des 1 000 derniers envois de photos, ou avant l'effacement des
// données trois mois après l'arrêt de l'abonnement). Chaque .zip est assemblé petit à petit (zip.js) : les vidéos ne
// sont jamais recopiées en mémoire.

const sansCaracteresInterdits = (t) => String(t || '').replace(/[\/\\:*?"<>|]/g, '').trim();
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Les messages, du plus ancien au plus récent : « 5 novembre 2026 à 14:02, Julie : Coucou ».
function messagesEnTexte(posts) {
  const grand = session.family.name;
  const lignes = posts.map((p) => {
    const quand = toDate(p.createdAt);
    const date = quand ? `${quand.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')} à ${heureFr(quand)}` : '';
    return `${date}, ${p.type === 'reply' ? grand : (p.authorName || 'Papote')} : ${p.text}`;
  });
  return `Messages de la famille ${deOuD(grand)}${grand} sur Papote\r\n\r\n${lignes.join('\r\n')}\r\n`;
}

// Tout télécharger mois par mois (ap41, Tanguy 20/12 : « robuste avec 1 000 photos et 150 vidéos, surtout sur
// iPhone »). Avant : un seul .zip de tout (jusqu'à 2 Go), que le téléphone devait garder entier avant de l'enregistrer,
// sans reprise : un iPhone perdait tout à la moindre coupure ou au passage dans une autre appli. Maintenant :
// - un fichier par mois (coupé en « (1) », « (2) »… au-delà de 300 Mo, ce qu'un iPhone enregistre sans peine) ;
// - chaque fichier récupéré est réessayé trois fois ; appli passée derrière : on attend son retour, sans rien compter ;
// - connexion perdue : le mois s'arrête où il en est (« Réessayer » repart de là, rien n'est refait) ;
// - les mois déjà téléchargés restent marqués sur ce téléphone (« Téléchargé ») : on reprend où on en était ;
// - iPhone : le fichier prêt s'enregistre d'un toucher (« Enregistrer »), l'iPhone n'enregistre bien qu'au toucher.
// window.__papoteZipMax : plus petit pour les essais (découpage en parties sans 300 Mo de photos).
// iPhone : 150 Mo, Safari garde en mémoire le fichier enregistré pendant que le suivant se remplit.
const zipMax = () => window.__papoteZipMax || (isIos() ? 150 : 300) * 1024 * 1024;
const ZIP_FAITS_KEY = 'papote.zipFaits';
// tour : change à chaque arrêt (déconnexion, autre famille) ; un téléchargement d'un tour passé s'arrête sans rien toucher.
const zip$ = { fid: null, mois: [], file: [], actif: null, charge: false, verrou: null, ouvertLe: 0, tour: 0, bougeLe: 0 };
const zipPause = (ms) => new Promise((r) => { setTimeout(r, ms); });

function zipFaits() {
  try {
    const o = JSON.parse(localStorage.getItem(ZIP_FAITS_KEY) || 'null');
    return o && o.uid === session.uid ? (o.familles || {})[session.fid] || {} : {};
  } catch (e) { return {}; }
}
function zipNoterFait(m) {
  try {
    let o = JSON.parse(localStorage.getItem(ZIP_FAITS_KEY) || 'null');
    if (!o || o.uid !== session.uid) o = { uid: session.uid, familles: {} };
    o.familles[session.fid] = { ...(o.familles[session.fid] || {}), [m.cle]: m.signature };
    localStorage.setItem(ZIP_FAITS_KEY, JSON.stringify(o));
  } catch (e) { /* téléphone plein ou navigation privée : le mois sera seulement proposé de nouveau */ }
}

// Les envois de la famille rangés par mois (le plus récent en haut).
function zipRanger(posts) {
  const parMois = new Map();
  const faits = zipFaits();
  for (const p of posts) {
    const quand = toDate(p.createdAt) || new Date();
    const cle = `${quand.getFullYear()}-${String(quand.getMonth() + 1).padStart(2, '0')}`;
    if (!parMois.has(cle)) {
      const titre = quand.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      parMois.set(cle, { cle, titre: titre.charAt(0).toUpperCase() + titre.slice(1), sources: [], messages: [], photos: 0, videos: 0 });
    }
    const m = parMois.get(cle);
    const base = `${cle}-${String(quand.getDate()).padStart(2, '0')} ${sansCaracteresInterdits(p.authorName) || 'Papote'}`;
    if (p.type === 'video') {
      const ext = String(p.mime || '').includes('webm') ? 'webm' : 'mp4';
      m.sources.push({ nom: `Vidéos/${base} ${p.id.slice(0, 4)}.${ext}`, url: p.videoUrl, post: p, video: true, quand });
      m.videos += 1;
    } else if (p.type === 'photo') {
      const urls = (p.photos || []).map((x) => x.imageUrl).filter(Boolean);
      if (!urls.length && p.imageUrl) urls.push(p.imageUrl);
      if (urls.length) urls.forEach((u, i) => m.sources.push({ nom: `Photos/${base} ${p.id.slice(0, 4)}-${i + 1}.jpg`, url: u, quand }));
      else m.sources.push({ nom: `Photos/${base} ${p.id.slice(0, 4)}.jpg`, post: p, quand });
      m.photos += urls.length || 1;
    } else if (p.text) m.messages.push(p);
  }
  return [...parMois.values()].filter((m) => m.sources.length || m.messages.length)
    .sort((a, b) => (a.cle < b.cle ? 1 : -1))
    .map((m) => {
      // Le contenu, pas seulement le nombre (24/12) : une photo supprimée et une autre ajoutée passaient inaperçues.
      // Un mois téléchargé avant (nombre seul) reste « Téléchargé ».
      const nombre = m.sources.length + m.messages.length;
      const contenu = [...m.sources.map((s) => s.nom), ...m.messages.map((p) => p.id)].join('|');
      m.signature = `${nombre}-${[...contenu].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0).toString(36)}`;
      return Object.assign(m, { etat: faits[m.cle] === m.signature || faits[m.cle] === nombre ? 'fait' : 'a_faire', index: 0, partie: 0, zip: null, faits: 0, manquants: 0 });
    });
}

function zipContenu(m) {
  const t = [];
  if (m.photos) t.push(pluriel(m.photos, 'photo'));
  if (m.videos) t.push(pluriel(m.videos, 'vidéo'));
  if (m.messages.length) t.push('messages');
  return t.join(' · ');
}

// Une ligne par mois. La ligne est gardée d'un dessin à l'autre : le bouton ne change jamais sous le doigt.
function zipDessiner() {
  const liste = $('zip-mois');
  const vues = new Map([...liste.children].map((li) => [li.dataset.cle, li]));
  zip$.mois.forEach((m, i) => {
    let li = vues.get(m.cle);
    if (!li) {
      li = document.createElement('li');
      li.className = 'zip-ligne';
      li.dataset.cle = m.cle;
      li.innerHTML = '<div class="zip-txt"><b class="zip-titre"></b><span class="zip-contenu"></span><span class="zip-note" hidden></span></div>'
        + '<button type="button" class="zip-btn"></button><div class="zip-barre" hidden><i></i></div>';
      li.querySelector('.zip-btn').addEventListener('click', () => zipToucher(m.cle));
    }
    if (liste.children[i] !== li) liste.insertBefore(li, liste.children[i] || null);
    li.querySelector('.zip-titre').textContent = m.titre;
    li.querySelector('.zip-contenu').textContent = zipContenu(m);
    const note = li.querySelector('.zip-note');
    const btn = li.querySelector('.zip-btn');
    const total = m.sources.length || 1;
    const textes = {
      a_faire: ['Télécharger', ''],
      attente: ['En attente', ''],
      encours: [`${Math.min(m.index, total)} / ${total}`, ''],
      pret: ['Enregistrer', 'Prêt : touchez « Enregistrer ».'],
      fait: ['Téléchargé', ''],
      partiel: ['Réessayer', `${pluriel(m.manquants, 'fichier')} n'${m.manquants > 1 ? 'ont' : 'a'} pas pu être récupéré${m.manquants > 1 ? 's' : ''}.`],
      echec: ['Réessayer', 'Interrompu : la connexion a été perdue.'],
    }[m.etat];
    btn.textContent = textes[0];
    if (m.etat === 'fait') btn.insertAdjacentHTML('afterbegin', '<svg aria-hidden="true"><use href="#i-check"/></svg>');
    btn.className = `zip-btn zip-${m.etat}`;
    note.textContent = textes[1];
    note.hidden = !textes[1];
    const barre = li.querySelector('.zip-barre');
    barre.hidden = m.etat !== 'encours';
    barre.firstChild.style.width = `${Math.round((Math.min(m.index, total) / total) * 100)}%`;
  });
  for (const [cle, li] of vues) if (!zip$.mois.some((m) => m.cle === cle)) li.remove();
  const restants = zip$.mois.filter((m) => m.etat === 'a_faire' || m.etat === 'echec' || m.etat === 'partiel').length;
  $('zip-tout').hidden = restants < 2;
  $('zip-tout').textContent = restants === zip$.mois.length ? 'Télécharger tous les mois' : `Télécharger les ${restants} mois restants`;
  $('zip-garder').hidden = !zip$.actif;
  $('zip-info').textContent = zip$.mois.length ? 'Un fichier par mois, avec ses photos, ses vidéos et ses messages.' : "Il n'y a encore rien à télécharger.";
  // Le bouton de la page Photos dit où on en est, fenêtre fermée ; un toucher la rouvre.
  const head = $('btn-photos-zip');
  const actif = zip$.mois.find((m) => m.cle === zip$.actif);
  const aReprendre = zip$.fid === session?.fid && zip$.mois.some((x) => x.etat === 'echec' || x.etat === 'partiel');
  head.lastChild.textContent = actif ? (actif.etat === 'pret' ? 'Prêt à enregistrer' : `${Math.min(actif.index, actif.sources.length)} / ${actif.sources.length}`)
    : aReprendre ? 'À reprendre' : 'Tout télécharger';
}

async function zipCharger() {
  $('zip-attente').hidden = false;
  $('zip-mois').hidden = true;
  $('zip-tout').hidden = true;
  $('zip-info').hidden = true;
  try {
    const fid = session.fid;
    const snap = await getDocs(query(collection(db, 'families', fid, 'posts'), where('type', 'in', ['photo', 'video', 'message', 'reply'])));
    if (session?.fid !== fid || $('sheet-zip').hidden) return;
    // Un téléchargement est parti entre-temps (fenêtre fermée puis rouverte) : sa liste reste.
    if (zip$.fid === fid && (zip$.actif || zip$.file.length)) { $('zip-attente').hidden = true; $('zip-mois').hidden = false; $('zip-info').hidden = false; zipDessiner(); return; }
    const posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0));
    zip$.fid = fid;
    zip$.mois = zipRanger(posts);
    zip$.charge = true;
  } catch (err) {
    console.error(err);
    if ($('sheet-zip').hidden) return;
    $('zip-attente').hidden = true;
    if (await fenetreDepanner('Liste pas chargée', 'Vérifiez la connexion, puis réessayez.', { reessayer: true })) { if (!$('sheet-zip').hidden) zipCharger(); }
    else if (!$('sheet-zip').hidden) history.back();
    return;
  }
  $('zip-attente').hidden = true;
  $('zip-mois').hidden = false;
  $('zip-info').hidden = false;
  zipDessiner();
}

function ouvrirZip() {
  if (!$('sheet-zip').hidden) return;
  if (sansTelechargement()) { notice(`Pour tout télécharger, ouvrez ${location.host} dans votre navigateur.`); return; }
  zip$.ouvertLe = Date.now();
  $('sheet-zip').hidden = false;
  empiler({ page: 'photos', sheet: true });
  if (zip$.fid !== session.fid) zipArreter();
  // Un téléchargement en cours, prêt ou à reprendre garde sa liste (« Réessayer » repart où il s'était arrêté) ;
  // sinon elle est relue (nouveaux envois depuis).
  const aGarder = zip$.actif || zip$.file.length || zip$.mois.some((m) => m.etat === 'echec' || m.etat === 'partiel' || m.pret);
  if (zip$.fid === session.fid && aGarder) {
    $('zip-attente').hidden = true; $('zip-mois').hidden = false; $('zip-info').hidden = false;
    zipDessiner();
  } else { zip$.charge = false; zipCharger(); }
}
$('btn-photos-zip').addEventListener('click', ouvrirZip);
$('zip-close').addEventListener('click', () => history.back());
$('sheet-zip').addEventListener('click', (e) => { if (aCoteDeLaFeuille(e) && Date.now() - zip$.ouvertLe > 500) history.back(); });
$('zip-tout').addEventListener('click', () => {
  for (const m of zip$.mois) if (['a_faire', 'echec', 'partiel'].includes(m.etat)) zipMettreEnFile(m);
  zipDessiner();
  zipSuite();
});

async function zipToucher(cle) {
  const m = zip$.mois.find((x) => x.cle === cle);
  if (!m) return;
  if (m.etat === 'encours') { toast('Téléchargement en cours…'); return; }
  if (m.etat === 'attente') { toast('Il partira juste après le mois en cours.'); return; }
  if (m.etat === 'pret') { zipEnregistrer(m); return; }
  if (m.etat === 'fait' && !(await askConfirm(`${m.titre} est déjà téléchargé. Le télécharger de nouveau ?`, 'Télécharger'))) return;
  if (m.etat === 'fait' || m.etat === 'partiel') Object.assign(m, { index: 0, partie: 0, zip: null, faits: 0, manquants: 0 });
  zipMettreEnFile(m);
  zipDessiner();
  zipSuite();
}

function zipMettreEnFile(m) {
  if (zip$.actif === m.cle || zip$.file.includes(m.cle)) return;
  if (m.etat === 'partiel') Object.assign(m, { index: 0, partie: 0, zip: null, faits: 0, manquants: 0 });
  m.etat = 'attente';
  zip$.file.push(m.cle);
}

// Écran gardé allumé pendant le téléchargement : un iPhone qui se verrouille met la page en pause.
async function zipEcran(allume) {
  try {
    if (allume && !zip$.verrou && navigator.wakeLock && document.visibilityState === 'visible') {
      zip$.verrou = await navigator.wakeLock.request('screen');
      zip$.verrou.addEventListener?.('release', () => { zip$.verrou = null; });
    } else if (!allume && zip$.verrou) {
      const v = zip$.verrou;
      zip$.verrou = null;
      await v.release();
    }
  } catch (e) { zip$.verrou = null; }
}
document.addEventListener('visibilitychange', () => {
  zip$.bougeLe = Date.now();
  if (!zip$.actif) return;
  zipEcran(true);
  // Revenu dans l'appli avec un fichier prêt, fenêtre fermée : on le redit.
  const pret = zip$.mois.find((m) => m.pret);
  if (pret && document.visibilityState === 'visible' && $('sheet-zip').hidden) zipDirePret(pret);
});

// L'appli passée derrière (autre appli, écran verrouillé) : on attend qu'elle revienne.
function zipVisible() {
  if (document.visibilityState === 'visible') return Promise.resolve();
  return new Promise((r) => {
    const f = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', f); r(); } };
    document.addEventListener('visibilitychange', f);
  });
}

// Un fichier : trois essais. null = il n'existe plus (envoi effacé entre-temps), rien à faire.
async function zipRecuperer(src) {
  for (let essai = 1; ; essai++) {
    await zipVisible();
    const debut = Date.now();
    try {
      const url = src.url || await loadMedia(session.fid, src.post, src.video ? 'video' : 'image');
      if (!url) return null;
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const t = setTimeout(() => ctl?.abort(), src.video ? 300_000 : 90_000);
      try {
        const r = await fetch(url, ctl ? { signal: ctl.signal } : {});
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.blob();
      } finally { clearTimeout(t); }
    } catch (err) {
      // Coupé parce que l'appli est passée derrière : ça ne compte pas comme un essai. Un iPhone gèle la page et ne
      // rend l'erreur qu'au retour : un passage derrière pendant cet essai compte aussi.
      if (document.visibilityState !== 'visible' || zip$.bougeLe >= debut) { essai -= 1; await zipPause(1000); continue; }
      if (essai >= 3) throw err;
      await zipPause(essai === 1 ? 1500 : 4000);
    }
  }
}

function zipNomFichier(m, derniere) {
  const famille = sansCaracteresInterdits(session.family.name) || 'famille';
  const partie = m.partie > 1 || !derniere ? ` (${m.partie})` : '';
  // Sans accents : le Chromium des essais (et peut-être de vieux navigateurs) remplace un nom accentué par « download ».
  return `Papote - ${famille} - ${m.titre}${partie}.zip`.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

let zipAttendreToucher = null;
// Le fichier d'un mois (ou d'une partie) est prêt : il part dans les téléchargements. Sur iPhone, d'un toucher.
async function zipLivrer(m, derniere) {
  const blob = m.zip.fermer();
  const nom = zipNomFichier(m, derniere);
  m.zip = null;
  // Un fichier ne part tout seul que juste après un toucher : sinon Chrome demande « télécharger plusieurs fichiers »
  // et jette les suivants si on refuse, et l'iPhone n'enregistre bien qu'au toucher. Sinon : « Enregistrer ».
  if (isIos() || !navigator.userActivation?.isActive) {
    m.pret = { blob, nom };
    m.etat = 'pret';
    zipDessiner();
    if ($('sheet-zip').hidden) zipDirePret(m);
    await new Promise((r) => { zipAttendreToucher = r; });
    m.etat = 'encours';
    return true;
  }
  zipTelecharger(blob, nom);
  return true;
}
function zipDirePret(m) {
  toast(!$('view-photos').hidden ? `${m.titre} est prêt : touchez « Prêt à enregistrer ».` : `${m.titre} est prêt : enregistrez-le depuis Photos, « Tout télécharger ».`, 5000);
}
function zipTelecharger(blob, nom) {
  if (dansAppliAndroid()) {
    enregistrerDansTelephone(blob, nom).then(() => toast('Enregistré dans le téléphone'),
      (err) => { console.error(err); notice('Le fichier n\'a pas pu être enregistré. Vérifiez la place qui reste sur le téléphone.'); });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 120_000);
}
function zipEnregistrer(m) {
  if (!m.pret) return;
  zipTelecharger(m.pret.blob, m.pret.nom);
  m.pret = null;
  const r = zipAttendreToucher;
  zipAttendreToucher = null;
  r?.();
}

let ratesZip = 0;
async function zipMois(m) {
  const tour = zip$.tour;
  const stop = () => tour !== zip$.tour || session?.fid !== zip$.fid;
  // Chrome garde l'échec d'un module : au nouvel essai, une autre adresse.
  const { creerZip } = await import(`./zip.js${ratesZip ? `?essai=${ratesZip}` : ''}`).catch((err) => { ratesZip += 1; throw err; });
  const total = m.sources.length;
  if (!m.zip) {
    m.zip = creerZip();
    m.partie += 1;
    if (m.partie === 1 && m.messages.length) {
      await m.zip.ajouter('Messages.txt', new Blob([messagesEnTexte(m.messages)], { type: 'text/plain;charset=utf-8' }));
    }
  }
  // Les deux fichiers suivants arrivent pendant qu'on range le premier : 1 000 photos ne se suivent pas une à une.
  const avance = new Map();
  const lancer = (i) => {
    if (i < total && !avance.has(i)) avance.set(i, zipRecuperer(m.sources[i]).then((b) => ({ b }), (e) => ({ e })));
  };
  let ratesDeSuite = 0;
  for (; m.index < total; m.index++) {
    if (stop()) return 'arret';
    lancer(m.index); lancer(m.index + 1); lancer(m.index + 2);
    const r = await avance.get(m.index);
    avance.delete(m.index);
    if (stop()) return 'arret';
    if (r.e) {
      console.warn('Fichier non récupéré', m.sources[m.index].nom, r.e);
      // Plus de réseau, ou trois fichiers ratés d'affilée : la connexion est perdue, le mois s'arrête ici.
      // Les ratés juste avant sont repris aussi à « Réessayer » (ils ne sont plus comptés comme manquants).
      ratesDeSuite += 1;
      if (horsReseau() || ratesDeSuite >= 3) {
        m.index -= ratesDeSuite - 1;
        m.manquants -= ratesDeSuite - 1;
        return 'echec';
      }
      m.manquants += 1;
      zipDessiner();
      continue;
    }
    ratesDeSuite = 0;
    if (r.b) {
      if (m.zip.nombre && m.zip.taille + r.b.size > zipMax()) {
        await zipLivrer(m, false);
        if (stop()) return 'arret';
        m.zip = creerZip();
        m.partie += 1;
      }
      await m.zip.ajouter(m.sources[m.index].nom, r.b, m.sources[m.index].quand);
      m.faits += 1;
    }
    zipDessiner();
  }
  if (m.zip.nombre) await zipLivrer(m, true);
  if (stop()) return 'arret';
  m.zip = null;
  return m.manquants ? 'partiel' : 'fait';
}

async function zipSuite() {
  if (zip$.actif) return;
  const tour = zip$.tour;
  zipEcran(true);
  while (zip$.file.length) {
    const cle = zip$.file.shift();
    const m = zip$.mois.find((x) => x.cle === cle);
    if (!m) continue;
    zip$.actif = cle;
    m.etat = 'encours';
    zipDessiner();
    let fin;
    try { fin = await zipMois(m); } catch (err) { console.error(err); fin = 'echec'; }
    // Arrêté (déconnexion, autre famille) : un autre tour a peut-être déjà la main, on ne touche plus à rien.
    if (fin === 'arret' || tour !== zip$.tour) return;
    m.etat = fin;
    if (fin === 'fait') {
      zipNoterFait(m);
      toast(`${m.titre} : téléchargé.`);
    }
    if (fin === 'echec') {
      // Connexion perdue : les mois en attente restent à faire, rien ne repart tout seul.
      for (const c of zip$.file) { const x = zip$.mois.find((y) => y.cle === c); if (x) x.etat = 'a_faire'; }
      zip$.file = [];
    }
    if ((fin === 'echec' || fin === 'partiel') && $('sheet-zip').hidden) {
      toast(`${m.titre} : pas terminé. Touchez « À reprendre » sur la page Photos pour réessayer.`, 6000);
    }
    zip$.actif = null;
    zipDessiner();
  }
  zip$.actif = null;
  zipEcran(false);
  zipDessiner();
}
// Tout ce qui se télécharge s'arrête (déconnexion, autre famille).
function zipArreter() {
  zip$.tour += 1;
  zip$.file = [];
  zip$.actif = null;
  for (const m of zip$.mois) { m.zip = null; m.pret = null; }
  const r = zipAttendreToucher;
  zipAttendreToucher = null;
  r?.();
  zipEcran(false);
}
// Déconnexion, autre famille : ce qui se téléchargeait s'arrête, rien de la famille ne reste dans la fenêtre.
function zipOublier() {
  zipArreter();
  zip$.mois = [];
  zip$.fid = null;
  $('zip-mois').replaceChildren();
}

// Messages rapides : un toucher envoie le message tel quel.
// Un message rapide part même si le précédent est encore en route : il appelle l'envoi directement,
// sans passer par un « submit » du formulaire (retour.js ignorait ce submit tant que le message
// précédent partait : message perdu, vu par le test « Messages » le 31/10, corrigé aussi dans retour.js).
// Un double appui sur le même bouton n'en envoie qu'un.
// Les phrases suivent le moment de la journée (messages-rapides.js). Posées à l'ouverture de la page et au retour sur
// l'appli, jamais pendant qu'on regarde : un bouton ne change pas de texte sous le doigt.
function poserMessagesRapides() {
  const phrases = messagesRapides(session?.family);
  document.querySelectorAll('.quick-msg').forEach((b, i) => { b.textContent = phrases[i]; });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && page === 'messages') poserMessagesRapides();
});
document.querySelectorAll('.quick-msg').forEach((b) => b.addEventListener('click', () => {
  if (Date.now() - (b.dernier || 0) < 2000) return;
  b.dernier = Date.now();
  sansAttendre(b, envoyerMessage(b.textContent, true));
}));

// ---------- Ajouter une photo ou une vidéo ----------

let addMode = null; // 'photo' | 'video'
// Chaque ouverture de la feuille d'envoi a son numéro : un envoi qui finit après la fermeture de sa feuille ne touche
// plus à l'écran (voir le formulaire d'envoi). envoiDeFeuille : la feuille dont l'envoi montre son avancement.
let feuilleNo = 0;
let envoiDeFeuille = 0;
let pendingPhotos = []; // { full, thumb } : data URLs prêtes à envoyer
let pendingVideo = null; // { base64, mime, thumb, duration }
let photosAPreparer = 0; // photos choisies, pas encore prêtes : une case qui respire chacune (19/12)
let preparationPhoto = 0; // préparations de photos en cours (témoin de « Envoyer une photo »)

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = (err) => { URL.revokeObjectURL(url); reject(err); };
    img.src = url;
  });
}

function resize(img, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const dessin = canvas.getContext('2d');
  // Dessin ou capture à fond transparent : sur du blanc. Une photo envoyée n'a pas de transparence, tout devenait noir (01/01).
  dessin.fillStyle = '#fff';
  dessin.fillRect(0, 0, canvas.width, canvas.height);
  dessin.drawImage(img, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', quality);
  // Vieux iPhone (2 Go) : Safari ne rend la mémoire d'une image dessinée que bien plus tard. Cinq photos de 12 Mpx
  // préparées d'affilée pouvaient le faire recharger la page en pleine préparation. La toile vidée la rend tout de suite.
  canvas.width = 0;
  canvas.height = 0;
  return url;
}

// Avec Storage, pas de limite de 1 Mo : photo plus nette (2048 px). Sinon, on reste sous 1 Mo.
function fullSize(img, forBase = false) {
  if (storage && !forBase) return resize(img, 2048, 0.88);
  let maxSide = 1600;
  let quality = 0.82;
  for (;;) {
    const dataUrl = resize(img, maxSide, quality);
    if (dataUrl.length <= MAX_IMAGE_CHARS || maxSide <= 600) return dataUrl;
    if (quality > 0.6) quality -= 0.1;
    else maxSide -= 200;
  }
}

// Copie légère (ap42, Tanguy 19/12) : la même photo en 1 280 px, téléchargée par la tablette seulement quand elle
// passe par sa carte SIM (en Wi-Fi, elle garde la 2 048). L'écran de la tablette fait 1 280 × 800 et Mamie ne zoome
// pas : à l'écran, la différence ne se voit pas, et la photo pèse 2,5 fois moins sur le forfait (plus de minutes
// d'appel). Les proches voient toujours la 2 048. Rien n'est affiché nulle part. Pas de copie pour une photo de
// 1 600 px ou moins : la copie pèserait presque autant (double envoi pour un gain nul, relecture Fable du 19/12).
const LEGER_COTE = 1280;
const LEGER_A_PARTIR_DE = 1600;

async function compressPhoto(file) {
  const img = await loadImage(file);
  // small : aperçu léger quand la photo fait partie d'un envoi de plusieurs photos.
  const versions = { full: fullSize(img), thumb: resize(img, 800, 0.72), small: resize(img, 480, 0.65) };
  if (Math.max(img.naturalWidth, img.naturalHeight) > LEGER_A_PARTIR_DE) versions.leger = resize(img, LEGER_COTE, 0.88);
  img.removeAttribute('src'); // l'image de 12 Mpx décodée est rendue tout de suite (même raison que resize)
  return versions;
}

// Témoin de « Envoyer une photo » (essai iPhone du 2/12 : bouton sans effet à la première connexion, cause non
// trouvée sur les téléphones imités) : chaque étape est notée ici. Un toucher sans effet, une galerie refermée sans
// réponse, une photo illisible ou une préparation qui ne finit pas partent au relevé des incidents (boîte noire de
// index.html) avec les dernières étapes. Rien ne change à l'écran ; 3 relevés au plus par ouverture de l'appli.
const filPhoto = [];
let alertesPhoto = 0;
let ouverturePhoto = 0; // dernière ouverture de la feuille d'envoi
let refusPhoto = 0; // dernier « en pause » (un mot est déjà affiché : pas un toucher sans effet)
// Feuille d'envoi ouverte : le fil est gardé le temps de l'onglet. Un iPhone à court de mémoire recharge la page au
// retour de l'appareil photo (la photo est perdue, l'accueil revient : « ça n'a rien fait ») : au rechargement, le fil
// resté là le dit au relevé.
const FIL_PHOTO_KEY = 'papote.filPhoto';
let feuillePhoto = false;
function notePhoto(mot) {
  filPhoto.push(`${Math.round(performance.now() / 100) / 10} ${mot}`);
  if (filPhoto.length > 10) filPhoto.shift();
  if (feuillePhoto) { try { sessionStorage.setItem(FIL_PHOTO_KEY, filPhoto.join(' > ')); } catch (e) { /* rien */ } }
}
function finFeuillePhoto() {
  feuillePhoto = false;
  try { sessionStorage.removeItem(FIL_PHOTO_KEY); } catch (e) { /* rien */ }
}
try {
  const avant = sessionStorage.getItem(FIL_PHOTO_KEY);
  sessionStorage.removeItem(FIL_PHOTO_KEY);
  if (avant) { alertesPhoto++; window.__papoteNoter?.(`photo : appli rechargée, feuille d'envoi ouverte | ${avant}`); }
} catch (e) { /* rien */ }
function alertePhoto(quoi) {
  if (alertesPhoto >= 3) return;
  alertesPhoto++;
  try { window.__papoteNoter?.(`photo : ${quoi} | ${filPhoto.join(' > ')}`); } catch (e) { /* rien */ }
}
const decrire = (el) => (el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`.slice(0, 60) : 'rien');
// Un vrai toucher sur un bouton « Envoyer une photo » qui n'ouvre rien en 0,8 s : relevé, avec ce qui était dessus.
// Pas pendant un défilement, ni sous une fenêtre visible (petit guide, question, appel) : là, c'est normal.
let doigtPhoto = null;
document.addEventListener('pointerdown', (e) => { doigtPhoto = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
document.addEventListener('pointerup', (e) => {
  const depart = doigtPhoto;
  doigtPhoto = null;
  if (!depart || Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 10 || !$('sheet-post').hidden) return;
  const bouton = [$('photo-nudge'), ...document.querySelectorAll('.fab[data-add="photo"]')].find((b) => {
    const r = b.getClientRects()[0];
    return r && getComputedStyle(b).visibility !== 'hidden' && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if (!bouton) return;
  const dessus = document.elementFromPoint(e.clientX, e.clientY);
  if (dessus?.closest('.guide-back, .dialog-back, dialog, .sheet, #call, #incoming, #viewer, .liste-papote-menu, #hors-ligne, .toast')) return;
  notePhoto('toucher');
  const quand = performance.now();
  setTimeout(() => {
    if (!$('sheet-post').hidden || refusPhoto >= quand || ouverturePhoto >= quand) return; // >= : l'horloge d'un iPhone est arrondie à la milliseconde
    alertePhoto(`toucher sans effet (dessus : ${decrire(dessus)}${bouton.contains(dessus) ? '' : ', hors du bouton'})`);
  }, 800);
}, { capture: true, passive: true });
// Galerie ou appareil photo demandés : si l'on retouche l'appli sans qu'aucune photo ni annulation ne soit arrivée.
let choixAttendu = 0;
function attendreChoix(quoi) {
  notePhoto(quoi);
  choixAttendu = performance.now();
}
document.addEventListener('pointerdown', () => {
  if (!choixAttendu || performance.now() - choixAttendu < 1500) return;
  const depuis = choixAttendu;
  setTimeout(() => {
    if (choixAttendu !== depuis) return;
    choixAttendu = 0;
    alertePhoto('galerie ou appareil photo refermés sans photo ni annulation');
    if (dernierChoix === 'camera') appareilPhotoSansPhoto();
  }, 1500);
}, { capture: true, passive: true });
for (const id of ['in-photo-camera', 'in-photo-gallery']) {
  $(id).addEventListener('cancel', () => { choixAttendu = 0; notePhoto('annulé'); if (id === 'in-photo-camera') appareilPhotoSansPhoto(); });
}

// Appareil photo noir (vrai iPhone, Chrome, 03/12). Sur iPhone, Chrome, Firefox et Edge ouvrent l'appareil photo du
// téléphone sur un écran noir quand l'iPhone ne le leur autorise pas, et la page n'en sait rien : Papote ne peut ni
// le voir ni le redemander. Deux protections :
//   - le navigateur dit lui-même que la caméra n'est pas autorisée : la fenêtre Papote s'ouvre à la place, avec le
//     chemin dans les Réglages de l'iPhone pour CE navigateur ;
//   - sinon, si l'appareil photo revient sans photo, une ligne « L'appareil photo est resté noir ? » ouvre cette
//     même fenêtre. « Réessayer » rouvre l'appareil photo pendant le toucher.
let cameraSue = null;
let dernierChoix = '';
function montrerCameraNoire(oui) {
  const el = $('camera-noire');
  if (el.hidden === !oui) return;
  hauteurDouce($('form-post'), () => { el.hidden = !oui; });
}
function appareilPhotoSansPhoto() {
  if (!appareilPhotoNoirPossible() || addMode !== 'photo' || $('sheet-post').hidden || pendingPhotos.length) return;
  notePhoto('appareil photo revenu sans photo');
  montrerCameraNoire(true);
}
async function expliquerCameraNoire() {
  notePhoto('fenêtre appareil photo non autorisé');
  // Deux causes possibles, que la page ne sait pas distinguer : un appel en cours sur le téléphone (la caméra est
  // prise), ou l'appareil photo pas autorisé à ce navigateur dans les Réglages.
  const m = messageMedia({ camera: 'bloque' }, 'photo');
  // « Réessayer » rouvre l'appareil photo, sans recharger Papote (la photo en cours serait perdue).
  const etapes = m.etapes.map((e, i, t) => (i === t.length - 1 ? { ...e, texte: 'Touchez « C\'est fait ».' } : e));
  const v = { ...m, etapes, titre: 'Appareil photo resté noir', texte: 'Vous êtes en appel ? Raccrochez d\'abord. Sinon, pour autoriser l\'appareil photo :' };
  await fenetreAutoriser(v, async () => {
    attendreChoix('appareil photo');
    dernierChoix = 'camera';
    noterFilmParti(true, 'photo');
    ouvrirSelecteur('in-photo-camera');
    return {};
  });
}
$('camera-noire').addEventListener('click', expliquerCameraNoire);

// L'envoi commencé de cette sorte (photos, vidéo prête ou en préparation, légende) revient tel qu'il a été laissé,
// fenêtre refermée ou appli fermée (24 h, voir « Envois commencés »). repris : rouverte toute seule à l'ouverture
// de l'appli, parce qu'elle était ouverte quand l'appli a été fermée ou rechargée.
// Le tout premier envoi (Tanguy, 30/12) : la même fenêtre, en page pleine dans le style des premiers pas, de
// « Envoyez votre première photo » à « Envoyer à … ». Une seule photo, pas de question sur le diaporama. Tout le reste
// (appareil photo pas autorisé, réseau coupé, Papote fermée pendant la photo) est celui de la fenêtre d'envoi.
let premier = false;
const photosMax = () => (premier ? 1 : MAX_PHOTOS);
const premiereChoisie = () => !!commence && !commence.fini && !$('form-post').classList.contains('busy') && pendingPhotos.length + photosAPreparer > 0;
function modePremier(oui) {
  if (premier === oui) return;
  premier = oui;
  $('sheet-post').classList.toggle('premier', oui);
  $('in-photo-gallery').multiple = !oui;
  $('post-text').placeholder = oui ? 'Votre petit mot (facultatif)' : 'Légende (facultative)';
  $('btn-send').textContent = motEnvoyer();
  if (oui) premierEnvoiOuvert(); else guideVu();
}
const motEnvoyer = () => (premier ? `Envoyer à ${session?.family?.name || 'la tablette'}` : 'Envoyer');
function peindrePremier(choisie) {
  const nom = session?.family?.name || 'Votre proche';
  $('sheet-post').classList.toggle('choisie', choisie);
  $('premier-pied').hidden = choisie;
  poserTitre($('premier-titre'), choisie ? 'Ajoutez un petit mot' : 'Envoyez votre première photo');
  $('premier-phrase').textContent = choisie ? `${nom} le lira à côté de la photo.` : `${nom} la voit tout de suite sur sa tablette.`;
  if (!choisie) poserScene($('premier-scene'), 'guide-photo');
  else $('premier-scene').firstElementChild?.classList.add('fixe'); // au retour, le dessin est déjà posé
}
$('premier-retour').addEventListener('click', () => { if (premiereChoisie()) retirerTout(); else history.back(); });
$('premier-tard').addEventListener('click', () => history.back());
// Un seul grand bouton (Tanguy, 30/12) : « Appareil photo » ou « Galerie » se choisit ensuite, comme pour sa photo.
$('premier-envoyer').addEventListener('click', async () => {
  const choix = await choisirPhoto('Votre première photo');
  if (choix && premier && !$('sheet-post').hidden) $(`pick-${choix}`).click();
});

function openAdd(kind, titre, repris = false, enPremier = false) {
  if (paused()) { refusPhoto = performance.now(); notePhoto('en pause'); return; }
  if (!$('sheet-post').hidden) { notePhoto('déjà ouverte'); return; } // double toucher : une seule entrée d'historique
  feuillePhoto = !enPremier; // ouverte toute seule : rien n'est encore commencé (pas de relevé si l'appli est rechargée)
  notePhoto(`ouverte ${kind}`);
  ouverturePhoto = performance.now();
  addMode = kind;
  const b = commenceDe(kind);
  commence = b;
  b.titre = titre || (kind === 'photo' ? 'Envoyer une photo' : 'Envoyer une vidéo');
  pendingPhotos = b.photos;
  photosAPreparer = b.aPreparer;
  pendingVideo = b.video;
  $('post-title').textContent = b.titre;
  $('pick-camera-label').textContent = kind === 'photo' ? 'Appareil photo' : 'Filmer';
  $('pick-gallery-label').textContent = 'Galerie';
  $('post-text').value = String(b.text || '').slice(0, LEGENDE_MAX);
  textesGarder(kind, b.garder !== false);
  brouillonPid = b.pid;
  if (aDuContenu(b)) notePhoto('reprise');
  oublierApercuVideo();
  if (pendingVideo) $('video-preview').src = URL.createObjectURL(pendingVideo.blob);
  compterLegende();
  if (b.erreur) direVideoRatee(); else setStatus('');
  b.erreur = '';
  // Vidéo encore en préparation (fenêtre refermée entre-temps) : l'anneau reprend où elle en est.
  if (b.prep) {
    $('pickers').hidden = true;
    $('video-hint').hidden = true;
    preparationVideo(b.prep.part, b.prep.image);
  }
  if (b.toucher) { $('video-prep').hidden = true; $('video-go').hidden = false; }
  $('camera-noire').hidden = true;
  cameraSue = null;
  cameraVerifieeLe = -Infinity;
  if (kind === 'photo' && appareilPhotoNoirPossible()) etatCamera().then((e) => { cameraSue = e; });
  // Feuille rouverte après que le téléphone a fermé Papote pendant qu'on filmait ou prenait la photo : rien n'est revenu.
  if (repris && kind === 'video' && !pendingVideo && filmPartiSansRetour('video')) {
    // Sur iPhone, ce qui est filmé depuis une page n'est pas rangé dans Photos : inutile de l'y chercher.
    setStatus(appareil().ios ? 'La vidéo filmée n\'est pas arrivée. Touchez « Filmer » pour recommencer.'
      : 'La vidéo filmée n\'est pas arrivée ? Touchez « Galerie » pour la retrouver, ou filmez de nouveau.');
  }
  if (repris && kind === 'photo' && !pendingPhotos.length && filmPartiSansRetour('photo')) setStatus('La photo n\'est pas arrivée. Touchez « Appareil photo » pour la reprendre.');
  noterFilmParti(false);
  modePremier(kind === 'photo' && (enPremier || (repris && premierEnvoiEnCours())));
  $('sheet-post').hidden = false;
  brouillonReprise = true; // remis en place, pas retouché : l'envoi commencé garde son heure
  syncAddSheet();
  brouillonReprise = false;
  empiler({ page, sheet: true });
}

// Légende : 60 caractères au plus (5 lignes à côté de la photo sur la tablette).
const LEGENDE_MAX = 60;
function compterLegende() {
  $('post-text-compte').textContent = `${$('post-text').value.length} / ${LEGENDE_MAX}`;
}
$('post-text').addEventListener('input', compterLegende);
$('post-text').addEventListener('input', () => garderBrouillonEnvoi(false));

// Avant le choix : les deux boutons ; après : l'aperçu, la légende et « Envoyer ».
function syncAddSheet() {
  const chosen = addMode === 'photo' ? pendingPhotos.length + photosAPreparer > 0 : !!pendingVideo;
  // Vidéo en préparation (son anneau est affiché) : les deux choix restent cachés.
  const enPreparation = addMode === 'video' && !chosen && !!(commence?.prep || commence?.toucher);
  $('pickers').hidden = chosen || enPreparation;
  if (chosen) $('camera-noire').hidden = true;
  $('video-hint').hidden = addMode !== 'video' || chosen || enPreparation;
  // « Filmer » ouvre l'appareil photo du téléphone, qui ne s'arrête pas seul à 1 minute : on le dit avant (Tanguy, 07/12).
  $('video-hint').textContent = '1 minute au maximum, le reste est coupé.';
  $('post-extra').hidden = !chosen;
  $('previews').hidden = addMode !== 'photo';
  if (premier) peindrePremier(chosen);
  $('video-review').hidden = addMode !== 'video' || !chosen;
  renderPreviews();
  // Photos encore en préparation : « Envoyer » attend qu'elles soient toutes prêtes.
  if (!$('form-post').classList.contains('busy')) $('btn-send').disabled = addMode === 'photo' && photosAPreparer > 0;
  $('post-retirer').hidden = !aUnMedia(commence) || $('form-post').classList.contains('busy');
  garderBrouillonEnvoi(true);
}


// garder : on change de famille (notification touchée), le rappel commencé attend dans la sienne.
function closeSheets(garder = false) {
  if (!$('sheet-post').hidden) {
    notePhoto(`fermée${pendingPhotos.length ? ` avec ${pendingPhotos.length} photo(s)` : ''}`);
    choixAttendu = 0;
    finFeuillePhoto();
    // Fermée pendant « Envoi… » : l'envoi continue derrière ; la feuille, elle, se rouvrira neuve.
    feuilleNo++;
    if ($('form-post').classList.contains('busy')) { setBusy(''); toast('L\'envoi continue', 3000); }
    // Refermée par la personne (Retour, toucher à côté, glissement) : rien n'est jeté (Tanguy, 22/12). Photos,
    // vidéo prête ou qui se prépare encore, légende : tout est gardé 24 h et revient en rouvrant « Envoyer une
    // photo » ou « Envoyer une vidéo ». « Annuler » et la croix, eux, demandent puis oublient tout. Envoi parti : plus rien à garder.
    const b = commence;
    commence = null;
    if (b && !b.fini && aDuContenu(b)) {
      clearTimeout(brouillonEnvoiTimer);
      lireFeuilleDans(b);
      b.ouverte = false;
      ecrireCommence(b, false);
      toast('Gardé pour plus tard', 3000);
    } else if (b && !b.fini) oublierCommence(b);
    noterFilmParti(false);
  }
  $('sheet-post').hidden = true;
  modePremier(false);
  $('video-go').hidden = true;
  preparationVideo(null);
  $('form-post').classList.remove('video-attend');
  if (!$('sheet-reminder').hidden && !garder) oublierAgendaCommence();
  $('sheet-reminder').hidden = true;
  $('sheet-wifi').hidden = true;
  $('sheet-zip').hidden = true;
  stopScan?.();
  stopScan = null;
  arreterSuiviWifi();
  oublierApercuVideo();
  pendingPhotos = [];
  pendingVideo = null;
}

document.querySelectorAll('.fab[data-add]').forEach((fab) => {
  fab.addEventListener('click', () => openAdd(fab.dataset.add));
});
$('photo-nudge').addEventListener('click', () => openAdd('photo'));
// Un toucher à côté (ou un glissement vers le bas) ferme la fenêtre, comme le Retour : ce qui est commencé est gardé
// (Tanguy, 22/12, à la place de « Pour fermer sans envoyer, touchez la croix »). Une vidéo qui se prépare continue
// derrière, tant que Papote est à l'écran.
const gardesFeuille = new Map();
// À côté : tout ce qui n'est pas la fenêtre elle-même. Le cadre de la barre de défilement (.defil) peut dépasser un
// instant au-dessus de la fenêtre quand elle change de taille : un toucher là tombait sur lui et ne faisait rien.
const aCoteDeLaFeuille = (e) => !e.target.closest('.sheet-body');
$('sheet-post').addEventListener('click', (e) => {
  // Un bouton retiré de la page par son propre toucher (la croix d'une photo, aussitôt redessinée) n'est plus dans la
  // fenêtre quand le toucher arrive ici : ce n'est pas un toucher à côté.
  if (!e.target.isConnected || !aCoteDeLaFeuille(e)) return;
  history.back();
});
// « Annuler » et la croix (Tanguy, 29/12) : la même question avant de renoncer, « Ne pas envoyer cette photo ? ». Oui :
// photos, vidéo (même en préparation) et légende sont oubliées, la fenêtre se ferme. Rien de choisi, ou un envoi déjà
// parti (il continue derrière) : la croix ferme sans question. Pas le mot « effacer » : on croyait que la photo
// allait disparaître de la tablette. Le Retour, un toucher à côté et le glissement ferment en gardant tout 24 h.
function aUnMedia(b) {
  return !!b && (b.photos.length > 0 || b.aPreparer > 0 || !!(b.video || b.enCours || b.prep || b.toucher));
}
function questionNePasEnvoyer(b) {
  if (b.kind === 'video') return 'Ne pas envoyer cette vidéo ?';
  return b.photos.length + b.aPreparer > 1 ? 'Ne pas envoyer ces photos ?' : 'Ne pas envoyer cette photo ?';
}
async function renoncerEnvoi() {
  const b = commence;
  const feuille = feuilleNo;
  // Envoi refusé (vidéo trop longue) : plus rien à garder, la fenêtre se ferme.
  if (b?.fini && !$('form-post').classList.contains('busy')) { history.back(); return; }
  const libre = () => b && commence === b && !b.fini && feuilleNo === feuille && !$('form-post').classList.contains('busy');
  if (!libre()) return;
  videosEnPause(); // pas de son derrière la question
  if (!await askConfirm(questionNePasEnvoyer(b), 'Ne pas envoyer', 'Continuer') || !libre()) return;
  notePhoto('pas envoyée');
  oublierCommence(b); // marqué fini : la fermeture qui suit ne garde rien
  refermer('sheet');
}
$('post-retirer').addEventListener('click', renoncerEnvoi);
$('post-close').addEventListener('click', () => {
  if (aUnMedia(commence) && !$('form-post').classList.contains('busy')) renoncerEnvoi(); else history.back();
});
// Page du tout premier envoi (« Retour ») : photos et légende oubliées, la page redevient neuve, sans se fermer.
function retirerTout() {
  const b = commence;
  if (!b || $('form-post').classList.contains('busy')) return false;
  notePhoto('tout retiré');
  oublierCommence(b);
  const neuf = commenceDe(b.kind);
  neuf.titre = b.titre;
  commence = neuf;
  brouillonPid = neuf.pid;
  pendingPhotos = neuf.photos;
  photosAPreparer = 0;
  pendingVideo = null;
  oublierApercuVideo();
  preparationVideo(null);
  $('video-go').hidden = true;
  $('form-post').classList.remove('video-attend');
  $('post-text').value = '';
  compterLegende();
  textesGarder(b.kind, true);
  setStatus('');
  syncAddSheet();
  return true;
}

function oublierApercuVideo() {
  const v = $('video-preview');
  quitterPleinEcranVideo();
  v.pause();
  if (v.src.startsWith('blob:')) URL.revokeObjectURL(v.src);
  v.removeAttribute('src');
  v.load();
}

// Aperçu de la vidéo avant envoi : nos boutons plutôt que ceux du navigateur (petits, et leur plein
// écran ne s'ouvrait plus). Toucher la vidéo la lance ou la met en pause.
function lireApercu(depuisDebut) {
  const v = $('video-preview');
  if (depuisDebut || v.ended) v.currentTime = 0;
  v.play().catch(() => {});
}
$('video-play').addEventListener('click', () => lireApercu(false));
$('video-preview').addEventListener('click', () => {
  const v = $('video-preview');
  if (v.paused) lireApercu(false); else v.pause();
});
for (const ev of ['play', 'pause', 'ended', 'emptied']) {
  $('video-preview').addEventListener(ev, () => { $('video-play').hidden = !$('video-preview').paused; });
}
$('video-plein').addEventListener('click', () => {
  const v = $('video-preview');
  // iPhone : seul le plein écran propre à la vidéo existe (webkitEnterFullscreen).
  Promise.resolve(ouvrirPleinEcran(v)).catch((err) => console.warn('Plein écran refusé', err)).finally(() => lireApercu(v.ended));
});
// Plein écran sur la boîte de la vidéo (la vidéo et notre « Fermer »), pas sur la vidéo seule : dans Chrome Android il
// n'y avait aucun bouton pour sortir (vrai essai de Tanguy, 10/12). iPhone : seul le plein écran propre à la vidéo
// existe (webkitEnterFullscreen), avec la croix d'iOS.
function ouvrirPleinEcran(v) {
  const boite = v.parentElement;
  if (boite.requestFullscreen) return boite.requestFullscreen({ navigationUI: 'hide' });
  return Promise.resolve(v.webkitEnterFullscreen?.());
}
document.querySelectorAll('[data-plein-fermer]').forEach((b) => b.addEventListener('click', (e) => {
  e.stopPropagation();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}));
// Changer de vidéo : « Refilmer » rouvre la caméra, « Galerie » la galerie du téléphone. La vidéo d'avant
// reste tant qu'aucune autre ne la remplace (caméra annulée, rien choisi dans la galerie).
$('video-refilmer').addEventListener('click', () => filmer());
$('video-autre').addEventListener('click', () => {
  if (videoImpossible()) { notice(VIDEO_IMPOSSIBLE); return; }
  videosEnPause();
  unlockVideo();
  ouvrirSelecteur('in-video-gallery');
});

// Vieux téléphones, 3e passe (10/12) : iPhone resté en iOS 14.0 à 14.4 (Safari sans MediaRecorder, arrivé avec iOS
// 14.5) ou navigateur sans enregistreur : la vidéo ne peut pas être préparée. Avant, on filmait 30 s pour rien, puis
// « Cette vidéo n'a pas pu être préparée. », sans issue. On le dit avant d'ouvrir l'appareil photo ou la galerie.
const videoImpossible = () => typeof window.MediaRecorder !== 'function'
  || typeof HTMLCanvasElement.prototype.captureStream !== 'function';
const VIDEO_IMPOSSIBLE = 'Ce téléphone est trop ancien pour envoyer des vidéos. Mettez-le à jour si c\'est possible. Les photos, elles, partent bien.';
// « Filmer » : l'appareil photo du téléphone, partout, comme pour la photo. Sur iPhone depuis le 05/12 (écran noir
// dans l'appli installée), sur Android depuis le 07/12 (Tanguy : la caméra dans Papote se figeait en filmant et en
// retournant la caméra). La vidéo est ensuite préparée à 1 minute au plus, comme une vidéo de la galerie. Avant
// d'ouvrir, la même vérification que pour la photo (ouvrirAppareilVerifie : appel en cours, caméra non autorisée).
function filmer() {
  if (currentCall || callStarting) { notice('Un appel est en cours. Raccrochez, puis réessayez.'); return; }
  if (videoImpossible()) { notice(VIDEO_IMPOSSIBLE); return; }
  videosEnPause();
  ouvrirAppareilVerifie(CIBLE_FILM);
}

// Vérification AVANT d'ouvrir l'appareil photo (Tanguy, 04/12 : « on devrait lancer d'abord un check et afficher une
// popup, plutôt que de dire écran noir »). Là où l'appareil photo peut s'ouvrir noir (Chrome, Firefox, Edge d'iPhone),
// Papote allume la caméra une fraction de seconde pour savoir si elle répond :
//   - pas autorisée : la fenêtre Papote avec le chemin dans les Réglages, l'appareil photo ne s'ouvre pas ;
//   - déjà prise (appel en cours) : un mot pour raccrocher d'abord ;
//   - elle répond : l'appareil photo s'ouvre, comme avant.
// Ailleurs (Safari, appli installée, Android), l'appareil photo du téléphone n'a pas besoin de cette autorisation :
// rien n'est vérifié, pour ne pas faire apparaître une demande d'autorisation inutile.
// Depuis la revue « chaque bouton vérifie avant d'ouvrir » (04/12), TOUS les boutons qui ouvrent l'appareil photo du
// téléphone passent par ouvrirAppareilVerifie : photo à envoyer, film (repli, message vidéo après un appel sans
// réponse, vieux téléphone), ma photo, photo de la tablette. cible : { id du champ, usage ('photo' ou 'film'),
// encore() : l'écran d'où l'on a touché est toujours là, avant() : à noter juste avant l'ouverture, redire : le petit
// mot si le toucher est périmé et que le bouton est encore sous le doigt }.
let cameraVerifieeLe = -Infinity;
let verificationCamera = false;
const cameraVerifiee = () => performance.now() - cameraVerifieeLe < 120_000;
const CIBLE_PHOTO = {
  id: 'in-photo-camera', usage: 'photo',
  encore: () => addMode === 'photo' && !$('sheet-post').hidden,
  avant: () => { attendreChoix('appareil photo'); dernierChoix = 'camera'; noterFilmParti(true, 'photo'); },
  redire: 'C\'est autorisé. Touchez de nouveau « Appareil photo ».',
};
// Vieux téléphone (Android, ou iPhone de 2 Go) : pendant qu'on filme ou qu'on prend la photo, le téléphone peut fermer
// Papote pour faire de la place. Au retour, Papote se recharge, la feuille d'envoi se rouvre (brouillon), mais la photo
// ou la vidéo n'est pas revenue. On note qu'on est parti à l'appareil photo, pour le dire à la réouverture (openAdd).
// Valeur : « photo:heure » ou « video:heure » (une ancienne valeur sans type compte pour la vidéo).
const FILM_PARTI_CLE = 'papote-film-parti';
const FILM_PARTI_MS = 15 * 60 * 1000;
function noterFilmParti(oui, quoi = 'video') {
  try {
    if (oui) localStorage.setItem(FILM_PARTI_CLE, `${quoi}:${Date.now()}`);
    else localStorage.removeItem(FILM_PARTI_CLE);
  } catch (e) { /* rien */ }
}
function filmPartiSansRetour(quoi) {
  try {
    const v = String(localStorage.getItem(FILM_PARTI_CLE) || '');
    const [type, quand] = v.includes(':') ? v.split(':') : ['video', v];
    return type === quoi && Date.now() - Number(quand || 0) < FILM_PARTI_MS;
  } catch (e) { return false; }
}
for (const id of ['in-video-camera', 'in-photo-camera']) {
  for (const type of ['change', 'cancel']) $(id).addEventListener(type, () => noterFilmParti(false));
}
const CIBLE_FILM = {
  id: 'in-video-camera', usage: 'film',
  encore: () => addMode === 'video' && !$('sheet-post').hidden,
  avant: () => { unlockVideo(); noterFilmParti(true, 'video'); },
  redire: 'C\'est autorisé. Touchez de nouveau « Filmer ».',
};
function ouvrirAppareilDirect(cible) {
  cible.avant?.();
  ouvrirSelecteur(cible.id);
}
// Lève l'erreur de la caméra si elle ne répond pas ; sinon ouvre l'appareil photo du téléphone.
async function verifierPuisOuvrir(cible) {
  if (verificationCamera) return;
  verificationCamera = true;
  try {
    const flux = await demanderMedia({ video: true, audio: false }, true);
    flux.getTracks().forEach((t) => t.stop());
  } finally {
    verificationCamera = false;
  }
  cameraVerifieeLe = performance.now();
  notePhoto('caméra vérifiée');
  if (cible.encore && !cible.encore()) return;
  // Le téléphone n'ouvre l'appareil photo que « pendant un toucher ». Si la demande d'autorisation a duré, le toucher
  // est périmé : on le dit, et le toucher suivant ouvre tout de suite (plus rien à vérifier).
  if (navigator.userActivation && !navigator.userActivation.isActive) {
    if (cible.redire) { toast(cible.redire); return; }
    // Le bouton touché n'est plus à l'écran (fenêtre refermée) : un bouton pour ouvrir, pendant ce nouveau toucher.
    if (await askConfirm('L\'appareil photo est autorisé.', 'Ouvrir l\'appareil photo')) ouvrirAppareilDirect(cible);
    return;
  }
  ouvrirAppareilDirect(cible);
}
async function cameraPasPrete(err, cible) {
  if (!autorisationManquante(err)) {
    notePhoto(`caméra pas prête : ${err && err.name}`);
    await notice(err && err.name === 'NotFoundError' ? 'Aucune caméra n\'a été trouvée sur ce téléphone.' : 'La caméra est déjà prise, peut-être par un appel en cours. Raccrochez, puis réessayez.');
    return;
  }
  notePhoto('fenêtre appareil photo non autorisé (avant ouverture)');
  const m = messageMedia(err.media, cible.usage);
  // « Réessayer » revérifie puis ouvre l'appareil photo, sans recharger Papote.
  const v = m.etapes
    ? { ...m, titre: 'Appareil photo non autorisé', texte: 'Pour autoriser l\'appareil photo :', etapes: m.etapes.map((e, i, t) => (i === t.length - 1 ? { ...e, texte: 'Touchez « C\'est fait ».' } : e)) }
    : m;
  const r = await fenetreAutoriser(v, async () => { await verifierPuisOuvrir(cible); return { getTracks: () => [] }; });
  if (r && r.err) await cameraPasPrete(r.err, cible);
}
async function ouvrirAppareilVerifie(cible, su = null) {
  // Pendant un appel, la caméra et le micro servent à l'appel : l'appareil photo s'ouvrirait noir ou couperait l'appel
  // (possible quand une fenêtre « Appareil photo / Galerie » était ouverte au moment où l'appel a commencé).
  if (currentCall || callStarting) { await notice('Un appel est en cours. Raccrochez, puis réessayez.'); return; }
  // Rien à vérifier : Safari, appli installée, Android (l'appareil photo du téléphone n'a pas besoin de l'autorisation).
  if (!appareilPhotoNoirPossible() || cameraVerifiee()) { ouvrirAppareilDirect(cible); return; }
  // Le navigateur dit déjà que la caméra n'est pas autorisée : la fenêtre tout de suite.
  if (su === 'denied') { const err = new Error('caméra non autorisée'); err.name = 'NotAllowedError'; err.media = { camera: 'bloque' }; await cameraPasPrete(err, cible); return; }
  try { await verifierPuisOuvrir(cible); } catch (err) { await cameraPasPrete(err, cible); }
}
$('pick-camera').addEventListener('click', () => {
  feuillePhoto = true;
  if (addMode === 'video') { filmer(); return undefined; }
  return ouvrirAppareilVerifie(CIBLE_PHOTO, cameraSue);
});
$('pick-gallery').addEventListener('click', () => {
  feuillePhoto = true;
  dernierChoix = 'galerie';
  if (addMode === 'video' && videoImpossible()) { notice(VIDEO_IMPOSSIBLE); return; }
  if (addMode === 'video') unlockVideo();
  else attendreChoix('galerie');
  ouvrirSelecteur(addMode === 'photo' ? 'in-photo-gallery' : 'in-video-gallery');
});

// iPhone : si le téléphone bloque la lecture de la vidéo (son), un toucher la relance. Fenêtre refermée entre-temps :
// le bouton attend dans l'envoi commencé (b.toucher) et revient à la réouverture.
function demanderToucherVideo(lancer, b) {
  return new Promise((resolve, reject) => {
    b.toucher = () => {
      b.toucher = null;
      $('video-go').hidden = true;
      if (commence === b) $('video-prep').hidden = false;
      lancer().then(resolve, reject);
    };
    if (commence === b && !$('sheet-post').hidden) {
      setStatus('');
      $('video-prep').hidden = true;
      $('video-go').hidden = false;
    }
  });
}
$('video-go').addEventListener('click', () => commence?.toucher?.());

// La vidéo choisie se prépare (elle est relue en entier : 20 s de vidéo = 20 s d'attente). Aucun chiffre (Tanguy,
// 05/12 : « 10 s sur 20 » n'était pas beau) : l'image de la vidéo vient déjà à la place de l'aperçu, et un anneau
// bleu se remplit là où sera le bouton de lecture, avec un petit pourcentage au centre (Tanguy, 06/12). part : 0..1, null pour fermer.
function preparationVideo(part, image) {
  const bloc = $('video-prep');
  if (part === null) {
    bloc.hidden = true;
    bloc.style.removeProperty('--part');
    $('prep-image').hidden = true;
    $('prep-image').removeAttribute('src');
    return;
  }
  if (image) { $('prep-image').src = image; $('prep-image').hidden = false; }
  const borne = Math.min(1, Math.max(0, part));
  bloc.style.setProperty('--part', String(Math.round(borne * 1000) / 10));
  $('prep-pct').textContent = `${Math.round(borne * 100)} %`;
  if ($('video-go').hidden) bloc.hidden = false;
}

function renderPreviews() {
  const box = $('previews');
  box.replaceChildren();
  pendingPhotos.forEach((photo, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'preview';
    const img = document.createElement('img');
    img.src = photo.thumb;
    img.alt = '';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.append(icon('close'));
    remove.setAttribute('aria-label', 'Retirer cette photo');
    remove.addEventListener('click', () => {
      pendingPhotos.splice(i, 1);
      syncAddSheet();
    });
    wrap.append(img, remove);
    box.append(wrap);
  });
  // Une case qui « respire » par photo encore en préparation, là où elle va apparaître, comme dans le fil Photos
  // (Tanguy, 19/12 : le mot « Préparation… » faisait ancienne version).
  for (let i = 0; i < photosAPreparer; i++) {
    const attente = document.createElement('div');
    attente.className = 'preview preview-attente';
    attente.setAttribute('aria-hidden', 'true');
    box.append(attente);
  }
}

function setBusy(label) {
  const btn = $('btn-send');
  for (const id of ['btn-send', 'post-text', 'pick-camera', 'pick-gallery', 'video-refilmer', 'video-autre']) $(id).disabled = !!label;
  $('form-post').classList.toggle('busy', !!label);
  btn.replaceChildren();
  if (label) {
    const spin = document.createElement('span');
    spin.className = 'spinner';
    btn.append(spin, label);
  } else {
    btn.textContent = motEnvoyer();
    $('send-progress').hidden = true;
    $('send-progress').firstElementChild.style.width = '0';
  }
}

function setStatus(text) {
  $('post-status').textContent = text;
  $('post-status').hidden = !text;
  $('post-status').classList.remove('encadre-rate');
}

// Vidéo illisible (Tanguy, 31/12) : le fait en rouge et en gras, puis quoi faire, dans un encadré rouge pâle.
const VIDEO_RATEE = 'Cette vidéo ne s\'ouvre pas.';
function direVideoRatee() {
  setStatus(' ');
  const fait = document.createElement('strong');
  fait.textContent = VIDEO_RATEE;
  $('post-status').replaceChildren(fait, ' Choisissez-en une autre, ou filmez-la de nouveau.');
  $('post-status').classList.add('encadre-rate');
}

async function onPhotosChosen(e) {
  const files = Array.from(e.target.files || []);
  choixAttendu = 0;
  notePhoto(`${files.length} fichier(s) ${files.slice(0, 2).map((f) => `${f.type || '?'} ${Math.round(f.size / 1000)} ko`).join(', ')}`);
  if (!files.length) alertePhoto('aucun fichier reçu');
  // Le champ n'est vidé qu'APRÈS la lecture des fichiers (copie provisoire de Safari, voir avecFichiers).
  try { await addPhotoFiles(files); } finally { e.target.value = ''; }
}

const MAX_PHOTOS = 5;

async function addPhotoFiles(all) {
  if (!all.length) return;
  const room = photosMax() - pendingPhotos.length;
  const files = all.slice(0, Math.max(0, room));
  if (all.length > room) {
    const gardees = files.length === 0 ? 'Aucune autre n\'est ajoutée' : files.length === 1 ? 'Seule la première est gardée' : `Les ${files.length} premières sont gardées`;
    notice(premier ? 'Une seule photo pour commencer : la première est gardée.' : `${MAX_PHOTOS} photos au plus par envoi. ${gardees}.`);
  }
  setStatus('');
  preparationPhoto++;
  // La fenêtre refermée pendant la préparation (croix, Retour, toucher à côté) : les photos continuent de se préparer
  // dans l'envoi commencé et seront là à la réouverture (Tanguy, 22/12). Elles n'arrivent jamais dans « Envoyer une
  // vidéo », ni dans un envoi parti ou retiré entre-temps (Tanguy, 10/12 : rien ne passe d'une fenêtre à l'autre).
  const b = commence;
  const { ici, vivant } = suiviCommence(b);
  const tropLong = setTimeout(() => alertePhoto('préparation de plus de 20 s'), 20_000);
  let restantes = files.length;
  let illisibles = 0;
  b.aPreparer += restantes;
  photosAPreparer = b.aPreparer;
  syncAddSheet();
  for (const file of files) {
    if (!vivant()) break;
    try {
      const photo = await compressPhoto(file);
      if (vivant()) b.photos.push(photo);
    } catch (err) {
      console.error(err);
      if (!vivant()) break;
      alertePhoto(`photo illisible (${file.type || '?'}, ${Math.round(file.size / 1000)} ko)`);
      illisibles++;
    }
    restantes--;
    b.aPreparer = Math.max(0, b.aPreparer - 1); // sa case se remplit
    if (ici()) { photosAPreparer = b.aPreparer; syncAddSheet(); }
  }
  b.aPreparer = Math.max(0, b.aPreparer - restantes);
  clearTimeout(tropLong);
  preparationPhoto--;
  if (!vivant()) return;
  notePhoto(`prêtes ${b.photos.length}`);
  // Une seule fenêtre à la fin, sans nom de fichier (31/12 : « IMG_2026…heic » débordait, et une fenêtre par photo).
  if (illisibles && ici()) {
    const reste = b.photos.length ? 'Les autres sont gardées.' : illisibles > 1 ? 'Choisissez-en d\'autres.' : 'Choisissez-en une autre.';
    noticeAvecAide(`${illisibles > 1 ? `${illisibles} photos ne s'ouvrent pas.` : files.length > 1 ? 'Une photo ne s\'ouvre pas.' : 'Cette photo ne s\'ouvre pas.'} ${reste}`);
  }
  if (ici()) { photosAPreparer = b.aPreparer; syncAddSheet(); return; }
  // Prêtes fenêtre fermée : gardées sur le téléphone, pour la réouverture même après une fermeture de l'appli.
  if (illisibles && session) toast(`${illisibles > 1 ? `${illisibles} photos ne s'ouvrent` : 'Une photo ne s\'ouvre'} pas. ${b.photos.length ? 'Les autres sont gardées.' : 'Choisissez-en une autre.'}`, 7000); // (01/01 : rien n'était dit)
  if (!aDuContenu(b)) { oublierCommence(b); return; }
  b.le = Date.now();
  ecrireCommence(b, true);
}

function onVideoChosen(e) {
  return avecFichiers(e, ([file]) => {
    // Galerie encore ouverte, et Papote passé à l'autre famille (sa notification touchée) : la vidéo choisie n'allait
    // nulle part, sans un mot (1/01).
    if (file && commence?.kind !== 'video') { toast('Vidéo pas ajoutée. Touchez « Envoyer une vidéo » pour la choisir de nouveau.', 6000); return undefined; }
    return addVideoFile(file);
  });
}

// Une préparation (photos, vidéo) appartient à un envoi commencé. vivant : il n'a été ni retiré, ni envoyé, ni remplacé
// (déconnexion, 24 h passées) ; ici : il est en plus à l'écran, dans la fenêtre ouverte (rouverte compte aussi).
function suiviCommence(b) {
  const vivant = () => !!b && (commences[b.kind] === b || commencesAilleurs.get(cleAilleurs(b)) === b) && !b.fini;
  return { vivant, ici: () => vivant() && commence === b && !$('sheet-post').hidden };
}

async function addVideoFile(file) {
  if (!file) return;
  if (videoImpossible()) { notice(VIDEO_IMPOSSIBLE); return; }
  // Fenêtre refermée pendant « Votre vidéo se prépare » : la préparation continue tant que Papote est à l'écran, et
  // la vidéo prête attend dans « Envoyer une vidéo » (Tanguy, 22/12). « Annuler » ou un envoi parti l'arrêtent.
  // Elle n'arrive jamais dans « Envoyer une photo » (vrai essai de Tanguy du 10/12).
  const b = commence;
  const suivi = suiviCommence(b);
  const tour = b.tour = (b.tour || 0) + 1; // une autre vidéo choisie depuis : celle-ci ne prend plus sa place
  const vivant = () => suivi.vivant() && b.tour === tour;
  const ici = () => suivi.ici() && b.tour === tour;
  // La nouvelle vidéo remplace l'ancienne : plus d'aperçu ni d'« Envoyer » pendant sa préparation.
  b.video = null;
  b.enCours = true;
  b.erreur = '';
  pendingVideo = null;
  oublierApercuVideo();
  syncAddSheet();
  setStatus('');
  // Jusqu'à la première image (moins d'une seconde), les deux choix s'effacent sur place : la feuille ne saute pas.
  const feuille = $('form-post');
  feuille.classList.add('video-attend');
  // Vidéo longue à ouvrir : la fenêtre ne reste pas vide, « Votre vidéo se prépare » vient sans l'image (31/12).
  const lente = setTimeout(() => montrer(null), 900);
  const montrer = (image) => {
    clearTimeout(lente);
    if (!vivant()) return;
    b.prep = { part: b.prep?.part || 0, image }; // déjà avancée sans l'image : l'anneau ne revient pas à 0
    if (!ici()) return;
    feuille.classList.remove('video-attend');
    $('pickers').hidden = true;
    $('video-hint').hidden = true;
    preparationVideo(b.prep.part, image);
  };
  try {
    // Appli Android : le téléphone prépare la vidéo lui-même, même Papote quittée (23/12). Sinon, la page (video.js).
    // Fenêtre refermée : elle continue aussi (30/12 : elle était annulée, alors que l'appli disait « Gardé pour plus tard »).
    const natif = preparerVideoNative(file, MAX_VIDEO_SECONDS, session?.family?.name, (part) => {
      if (!vivant()) return false; // retirée ou envoi parti : le téléphone s'arrête
      if (b.prep) b.prep.part = part;
      if (ici()) preparationVideo(part);
      return true;
    });
    if (natif) {
      const apercu = await apercuVideo(file, MAX_VIDEO_SECONDS).catch(() => null);
      montrer(apercu ? apercu.thumb : null);
      // Échec du téléphone (format qu'il ne sait pas lire) : la page la prépare elle-même, comme avant.
      const blob = await natif.catch(() => null);
      if (!vivant()) return;
      if (blob) {
        // L'original illisible pour la page (format récent) : l'image et la durée viennent de la vidéo prête, elle lisible.
        const vue = apercu || await apercuVideo(blob, MAX_VIDEO_SECONDS).catch(() => null);
        if (!vivant()) return;
        b.video = { blob, mime: 'video/mp4', thumb: vue?.thumb || '', duration: vue ? Math.max(1, Math.round(vue.duration)) : 0 };
        b.le = Date.now();
        if (ici()) {
          pendingVideo = b.video;
          oublierApercuVideo();
          $('video-preview').src = URL.createObjectURL(blob);
          setStatus('');
        }
        return;
      }
    }
    // On dit ce qui se passe et que rien n'est encore parti (banc du 19/11). « Restez sur cet écran » sonnait comme
    // un envoi en cours qu'on n'osait plus fermer (tests du 21/11 : Marc, Paul).
    const result = await prepareVideo(file, (done, total) => {
      if (!vivant()) return false; // retirée ou envoi parti : la préparation s'arrête (video.js)
      const part = total > 0 ? done / total : 0;
      if (b.prep) b.prep.part = part;
      if (ici()) preparationVideo(part);
      return true;
    }, MAX_VIDEO_SECONDS, (lancer) => (vivant() ? demanderToucherVideo(lancer, b) : Promise.reject(new Error('vidéo retirée'))), montrer);
    if (!vivant()) return;
    b.video = { blob: result.blob, mime: result.mime, thumb: result.thumb, duration: result.duration };
    b.le = Date.now();
    if (ici()) {
      pendingVideo = b.video;
      oublierApercuVideo();
      $('video-preview').src = URL.createObjectURL(result.blob);
      setStatus('');
    }
  } catch (err) {
    if (!vivant()) return; // retirée, ou échec après un envoi : plus rien à dire
    console.error(err);
    if (ici()) direVideoRatee();
    else {
      // « Gardé pour plus tard », puis plus rien à la réouverture : on dit qu'elle n'a pas pu l'être (1/01).
      b.erreur = VIDEO_RATEE;
      if (session) toast(`${VIDEO_RATEE} Choisissez-en une autre, ou filmez-la de nouveau.`, 7000);
    }
  } finally {
    clearTimeout(lente);
    if (b.tour === tour) { b.enCours = false; b.prep = null; b.toucher = null; }
    if (ici()) {
      feuille.classList.remove('video-attend');
      preparationVideo(null);
      syncAddSheet();
    } else if (vivant()) {
      if (aDuContenu(b)) ecrireCommence(b, true);
      else oublierCommence(b);
      if (b.video && session && b.fid !== session.fid) toast(`Votre vidéo pour ${b.pour || 'l\'autre famille'} est prête. Elle attend dans ses « Vidéos ».`, 5000);
      else if (b.video && session) toast(page === 'videos' ? 'Votre vidéo est prête. Touchez « Envoyer une vidéo » pour l\'envoyer.' : 'Votre vidéo est prête. Elle attend dans « Vidéos ».', 5000);
    }
  }
}

$('in-photo-camera').addEventListener('change', onPhotosChosen);
$('in-photo-gallery').addEventListener('change', onPhotosChosen);
$('in-video-camera').addEventListener('change', onVideoChosen);
$('in-video-gallery').addEventListener('change', onVideoChosen);

// ---------- « Partager vers Papote » depuis la galerie du téléphone (Android) ----------
// Le service worker reçoit les fichiers partagés, les garde dans un cache et rouvre l'app avec ?partage=1.

async function openShared() {
  try {
    const cache = await caches.open('papote-partage');
    const meta = await cache.match('/partage/meta');
    if (!meta) return;
    // Le texte joint par l'appli d'origine (titre, nom du fichier, « Photo de … ») n'est pas repris :
    // il arrivait en légende sans qu'on l'ait écrit (Tanguy, 11/11). La légende reste vide.
    const { count } = await meta.json();
    const files = [];
    for (let i = 0; i < count; i++) {
      const res = await cache.match(`/partage/${i}`);
      if (!res) continue;
      const blob = await res.blob();
      files.push(new File([blob], decodeURIComponent(res.headers.get('X-Name') || `partage-${i}`), { type: blob.type }));
    }
    await caches.delete('papote-partage');
    const video = files.find((f) => f.type.startsWith('video/'));
    const photos = files.filter((f) => f.type.startsWith('image/'));
    if (!video && !photos.length) return;
    openPage(video ? 'videos' : 'photos');
    if (video) oublierCommence(commences.video); // une seule vidéo par envoi : celle qu'on partage remplace l'autre
    openAdd(video ? 'video' : 'photo');
    if ($('sheet-post').hidden) return; // en pause : sa fenêtre le dit
    compterLegende();
    if (video) await addVideoFile(video);
    else await addPhotoFiles(photos);
  } catch (err) {
    console.error('Partage illisible', err);
  }
}

// « Afficher dans son diaporama ? » Oui / Non, sur une ligne (retour d'un proche testeur, 14/12 ; libellé choisi par Tanguy le 17/12).
// « Oui » est coché à chaque ouverture
// (c'est ce que faisait Papote jusqu'ici) ; un envoi « bonjour » porte garder: false, la tablette ne le met ni sur
// l'accueil, ni dans ses photos, ni dans les jeux, une fois vu.
function textesGarder(kind, garder = true) {
  document.querySelector(`input[name="garder"][value="${garder ? 'oui' : 'non'}"]`).checked = true;
  $('garder-choix').hidden = tabletteEnRoute();
}
// Pas encore arrivée : ce qui part avant va tout droit au diaporama (Tanguy, 23/12), la question n'a pas de sens.
// « Non » n'aurait été montré nulle part (24/12).
function garderChoisi() { return tabletteEnRoute() || document.querySelector('input[name="garder"]:checked')?.value !== 'non'; }
document.querySelectorAll('input[name="garder"]').forEach((i) => i.addEventListener('change', () => garderBrouillonEnvoi(false)));

// Le bouton n'attend que l'envoi de SA fenêtre (01/01) : refermée pendant « Envoi… » puis rouverte pour une autre photo,
// « Envoyer » tournait sans rien envoyer jusqu'à la fin du premier (retour.js gardait le bouton occupé).
let feuilleQuiEnvoie = null;
$('form-post').addEventListener('submit', (e) => {
  e.preventDefault();
  if (feuilleQuiEnvoie === feuilleNo || $('form-post').classList.contains('busy')) return; // envoi déjà en cours
  const feuille = feuilleQuiEnvoie = feuilleNo;
  sansAttendre($('btn-send'), envoyerFeuille().finally(() => { if (feuilleQuiEnvoie === feuille) feuilleQuiEnvoie = null; }));
});
async function envoyerFeuille() {
  const text = $('post-text').value.trim();
  // « Juste pour dire bonjour » : garder: false voyage avec l'auteur jusqu'au document de l'envoi.
  const kind = addMode;
  if (!session) return; // famille en train de changer
  const author = { authorUid: session.uid, authorName: session.member.name, ...(garderChoisi() ? {} : { garder: false }) };
  setStatus('');
  if (kind === 'video' ? !pendingVideo : !pendingPhotos.length) return;
  videosEnPause(); // l'aperçu ne continue pas à parler pendant l'envoi
  // Parti : l'envoi commencé n'est plus à garder (la fenêtre refermée ne le remet pas de côté). Il est effacé du
  // téléphone une fois l'envoi noté dans papote-envois, plus bas.
  const commenceEnvoye = commence;
  if (commenceEnvoye) {
    commenceEnvoye.fini = true;
    if (commences[kind] === commenceEnvoye) commences[kind] = null;
    clearTimeout(brouillonEnvoiTimer);
  }
  // Une photo à la fois : en cas de coupure, seules les photos restantes sont mises en attente.
  const items = kind === 'video'
    ? [{ kind, text, video: pendingVideo, author, pid: brouillonPid }]
    : [{ kind, text, photos: pendingPhotos.slice(0, MAX_PHOTOS), author, pid: brouillonPid }];
  noterOrigine(items[0]); // à qui il part, même si on change de famille pendant l'envoi
  const photosEnvoyees = pendingPhotos.slice(0, MAX_PHOTOS); // l'envoi vide sa liste au fur et à mesure
  let sent = 0;
  // Feuille fermée pendant « Envoi… » (croix, retour du téléphone) : l'envoi continue derrière. Il ne doit alors plus
  // toucher à l'écran : ni revenir une page de trop en arrière à la fin (04/12 : on se retrouvait sur l'accueil, ou
  // devant « Voulez-vous quitter Papote ? »), ni griser la feuille rouverte pour une autre photo.
  const feuille = feuilleNo;
  envoiDeFeuille = feuille;
  const ici = () => feuilleNo === feuille && !$('sheet-post').hidden;
  const fermer = () => { if (ici()) { setBusy(''); refermer('sheet'); } };
  try {
    for (const item of items) {
      if (horsReseau()) throw new Error('hors ligne');
      setBusy(kind === 'video' ? 'Envoi de la vidéo…' : pendingPhotos.length > 1 ? `Envoi des ${pendingPhotos.length} photos…` : 'Envoi…');
      const envoi = envoyerGarde(item);
      // L'envoi est noté sur le téléphone (papote-envois) : c'est lui qui repartira, plus le brouillon de la feuille.
      enVol.get(item.pid)?.then(() => oublierCommence(commenceEnvoye));
      if (await serveurMuet(envoi)) {
        fermer();
        toast(TOAST_SERVEUR_MUET);
        envoi.then(() => pruneOld(kind, item.fid)).catch(async (err) => {
          console.warn('Envoi mis en attente', err);
          if (/trop lourde/.test(err.message)) await oublierEnvoi(item);
          else { item.reseauBloque = !!err.reseauBloque; item.photosEnAttente = !!err.photosEnAttente; item.photosRefusees = !!err.photosRefusees; item.refuse = refusServeur(err); await queue(item); }
        });
        return;
      }
      sent++;
    }
    // Où était l'image dans la feuille : elle s'envole de là (envols.js). Feuille déjà refermée : le petit mot suffit.
    const depuis = ici() ? $(kind === 'video' ? 'video-preview' : 'previews').querySelector('img, video')?.getBoundingClientRect() || $('video-preview').getBoundingClientRect() : null;
    const apercu = kind === 'video' ? pendingVideo?.thumb : photosEnvoyees[0]?.thumb || photosEnvoyees[0]?.full;
    fermer();
    // Dit quoi et à qui, et reste 5 s : en 2,5 s, une personne qui lit lentement ou voit mal le ratait et croyait
    // que rien n'était parti (banc utilisateurs du 19/11).
    // La famille de l'envoi, pas celle ouverte entre-temps : « envoyée à Papi » pour une photo partie chez Mamie (01/01).
    const qui = items[0].pour || 'la tablette';
    // Forfait de la tablette à 95 % (sur la carte SIM) : la vidéo est bien partie, mais la tablette ne la télécharge
    // qu'au retour du Wi-Fi ou du forfait (Forfait.java). Le dire tout de suite (Tanguy, 07/12 : sinon « pas vu » sans raison).
    const attente = kind === 'video' && items[0].fid === session?.fid ? videosEnAttenteWifi(Date.now()) : null;
    // Un SOS, un appel ou une question est à l'écran : rien par-dessus, le petit mot attend qu'il soit refermé (01/01).
    const ouverte = session;
    const direPlusTard = (mot, duree) => { if (autreChoseDessus()) setTimeout(() => { if (session === ouverte) direPlusTard(mot, duree); }, 500); else toast(mot, duree); };
    if (attente) direPlusTard(texteAttenteVideo(attente, 'envoi'), 7000);
    else if (depuis && !autreChoseDessus() && montrerEnvoi({ kind, image: apercu, texte: text, auteur: session?.member?.name || '', nom: qui, nombre: photosEnvoyees.length, depuis })) { /* l'animation le dit */ }
    else direPlusTard(kind === 'video' ? `Vidéo envoyée à ${qui}` : (items[0]?.photos?.length || 0) > 1 ? `Photos envoyées à ${qui}` : `Photo envoyée à ${qui}`, 4000);
    pruneOld(kind, items[0].fid);
  } catch (err) {
    if (ici()) setBusy('');
    if (/trop lourde/.test(err.message)) {
      for (const item of items.slice(sent)) await oublierEnvoi(item);
      const trop = 'Cette vidéo est trop longue pour le moment : gardez-la sous 40 secondes.';
      if (ici()) {
        setStatus(trop);
        // La fenêtre reste ouverte pour en choisir une plus courte : un envoi neuf, avec la même légende (31/12 ; avant,
        // « Refilmer » et « Galerie » ne donnaient plus rien).
        const neuf = commenceDe(kind);
        lireFeuilleDans(neuf);
        neuf.video = pendingVideo;
        commence = neuf;
        brouillonPid = neuf.pid;
      } else notice(trop);
      return;
    }
    console.warn('Envoi mis en attente', err);
    for (const item of items.slice(sent)) { item.reseauBloque = !!err.reseauBloque; item.photosEnAttente = !!err.photosEnAttente; item.photosRefusees = !!err.photosRefusees; item.refuse = refusServeur(err); await queue(item); }
    // Notée dans les envois en attente : elle partira de là. L'envoi commencé, lui, s'efface, sinon la même photo revenait
    // dans la fenêtre à la réouverture, comme si elle n'était pas partie (30/12).
    if (items.slice(sent).every((item) => item.id != null)) oublierCommence(commenceEnvoye);
    else if (ici() && commenceEnvoye) {
      // Téléphone plein : rien n'a pu être noté. La fenêtre reste ouverte avec ses photos, pour réessayer (01/01 ; avant,
      // « L'envoi a échoué, réessayez », et la photo n'était plus là).
      commenceEnvoye.fini = false;
      commences[kind] = commenceEnvoye;
      return;
    }
    fermer();
  } finally {
    if (ici()) setBusy('');
  }
}

// ---------- Envois commencés : gardés sur le téléphone ----------
// Photos choisies, vidéo préparée, légende : un envoi commencé par sorte (photo, vidéo), gardé 24 h depuis la dernière
// retouche. Fenêtre refermée (croix, Retour, toucher à côté), il attend : en rouvrant « Envoyer une photo » ou
// « Envoyer une vidéo », tout est là (Tanguy, 22/12 : « la prochaine fois qu'il ouvre vidéo ou photo elle est déjà
// prête »). Une vidéo ou des photos qui se préparent continuent derrière, tant que Papote est à l'écran. Il est aussi
// écrit dans la mémoire du téléphone (papote-brouillons) : l'appli fermée, rechargée par le téléphone ou tuée derrière
// une autre, il revient pareil ; si la fenêtre était ouverte à ce moment-là, elle se rouvre toute seule (Tanguy, 04/12).
// Effacé par « Annuler », par l'envoi, à la déconnexion, et après 24 h. Deux lignes par sorte : la légende
// (réécrite à chaque lettre) et les images (seulement quand elles changent, elles sont lourdes). pid : l'identifiant du
// futur envoi ; s'il est déjà dans papote-envois, c'est que « Envoyer » a été touché juste avant la fermeture : l'envoi
// part tout seul et rien ne revient (pas de doublon).
const commences = { photo: null, video: null };
let commence = null; // celui de la fenêtre ouverte
let brouillonPid = null;
let brouillonReprise = false; // openAdd est en train de remettre la fenêtre en place
let fileBrouillons = Promise.resolve();
let baseBrouillons = null;
function brouillons(mode, fn) {
  const op = fileBrouillons.then(async () => {
    if (!baseBrouillons) {
      baseBrouillons = new Promise((resolve, reject) => {
        const req = indexedDB.open('papote-brouillons', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('brouillons', { keyPath: 'cle' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      baseBrouillons.catch(() => { baseBrouillons = null; });
    }
    const dbi = await baseBrouillons;
    return new Promise((resolve, reject) => {
      const tx = dbi.transaction('brouillons', mode);
      const req = fn(tx.objectStore('brouillons'));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
  fileBrouillons = op.catch(() => {});
  return op;
}
function nouveauCommence(kind) {
  return { kind, uid: session?.uid, fid: session?.fid, pour: session?.family?.name || '', pid: nouvelIdEnvoi(), le: Date.now(), titre: '', text: '', garder: true,
    photos: [], video: null, aPreparer: 0, enCours: false, prep: null, toucher: null, erreur: '', ouverte: false, fini: false };
}
const commenceValable = (b) => !!b && !!session && b.uid === session.uid && b.fid === session.fid && Date.now() - b.le < BROUILLON_MS;
// Deux familles sur le même téléphone (1/01) : l'envoi commencé pour l'une attend pendant qu'on est dans l'autre. Avant,
// ouvrir « Envoyer une vidéo » dans la deuxième jetait celui de la première, gardé « pour plus tard ».
const commencesAilleurs = new Map(); // famille/sorte → envoi commencé
const cleAilleurs = (b) => `${b.fid}/${b.kind}`;
function rangerCommences() {
  if (!session) return;
  for (const kind of ['photo', 'video']) {
    const b = commences[kind];
    if (b && !b.fini && b.uid === session.uid && b.fid !== session.fid) {
      if (aDuContenu(b)) commencesAilleurs.set(cleAilleurs(b), b); else b.fini = true;
      commences[kind] = null;
    }
    const cle = cleAilleurs({ fid: session.fid, kind });
    const garde = commencesAilleurs.get(cle);
    if (garde && (!commences[kind] || commences[kind].fini)) commences[kind] = garde;
    if (garde) commencesAilleurs.delete(cle);
  }
}
/** L'envoi commencé de cette sorte pour ce compte et cette famille, ou un neuf. */
function commenceDe(kind) {
  rangerCommences();
  const b = commences[kind];
  if (commenceValable(b) && !b.fini) return b;
  if (b) b.fini = true; // 24 h passées, autre compte ou autre famille : ses préparations s'arrêtent
  commences[kind] = nouveauCommence(kind);
  return commences[kind];
}
/** Quelque chose à garder : photo ou vidéo (prête ou en préparation), légende. */
function aDuContenu(b) {
  return !!b && (b.photos.length > 0 || b.aPreparer > 0 || !!b.video || b.enCours || String(b.text || '').trim() !== '');
}
// La fenêtre ouverte recopiée dans son envoi commencé (légende, choix « diaporama », titre).
function lireFeuilleDans(b) {
  b.text = $('post-text').value;
  b.garder = garderChoisi();
  b.titre = $('post-title').textContent;
}
// Une ligne par sorte et par famille (envoi-video-<famille>) ; les anciennes (« envoi », avant le 22/12 ; sans la famille,
// avant le 1/01) sont remplacées.
function effacerSiPareil(store, cle, pid) {
  const req = store.get(cle);
  req.onsuccess = () => { if (req.result?.pid === pid) store.delete(cle); };
}
function ecrireCommence(b, avecMedias) {
  if (!b || b.fini || !b.uid) return;
  const meta = { cle: `envoi-${b.kind}-${b.fid}`, uid: b.uid, fid: b.fid, kind: b.kind, pid: b.pid, le: b.le, text: b.text, titre: b.titre,
    garder: b.garder, ouverte: b.ouverte, pour: b.pour };
  const lourd = avecMedias ? { cle: `envoi-medias-${b.kind}-${b.fid}`, pid: b.pid, photos: b.photos.slice(0, MAX_PHOTOS), video: b.video } : null;
  brouillons('readwrite', (store) => {
    store.delete('envoi');
    store.delete('envoi-medias');
    for (const cle of [`envoi-${b.kind}`, ...(lourd ? [`envoi-medias-${b.kind}`] : [])]) effacerSiPareil(store, cle, b.pid);
    store.put(meta);
    if (lourd) store.put(lourd);
  }).catch(() => {});
}
let brouillonEnvoiTimer = 0;
// medias : les photos ou la vidéo ont changé (sinon seule la légende est réécrite, un tiers de seconde après la frappe).
function garderBrouillonEnvoi(medias) {
  const b = commence;
  if (!session || !b || b.fini || $('sheet-post').hidden || $('form-post').classList.contains('busy')) return;
  const ecrire = (avecMedias) => {
    if (commence !== b || b.fini || $('sheet-post').hidden || $('form-post').classList.contains('busy')) return;
    lireFeuilleDans(b);
    b.ouverte = true;
    ecrireCommence(b, avecMedias);
  };
  clearTimeout(brouillonEnvoiTimer);
  // Fenêtre remise en place et pas encore retouchée : l'envoi commencé garde l'heure où il a été laissé.
  if (!brouillonReprise) b.le = Date.now();
  if (medias) ecrire(true);
  else brouillonEnvoiTimer = setTimeout(() => ecrire(false), 300);
}
/** Oublie cet envoi commencé (retiré, envoyé), sur le téléphone aussi, sans toucher à celui qui l'aurait remplacé. */
function oublierCommence(b) {
  if (!b) return Promise.resolve();
  b.fini = true;
  if (commences[b.kind] === b) commences[b.kind] = null;
  if (commencesAilleurs.get(cleAilleurs(b)) === b) commencesAilleurs.delete(cleAilleurs(b));
  if (commence === b) clearTimeout(brouillonEnvoiTimer);
  return brouillons('readwrite', (store) => {
    for (const cle of [`envoi-${b.kind}-${b.fid}`, `envoi-medias-${b.kind}-${b.fid}`, `envoi-${b.kind}`, `envoi-medias-${b.kind}`, 'envoi', 'envoi-medias']) effacerSiPareil(store, cle, b.pid);
  }).catch(() => {});
}
/** Oublie tous les envois commencés (déconnexion). */
function oublierBrouillonEnvoi() {
  clearTimeout(brouillonEnvoiTimer);
  for (const kind of ['photo', 'video']) { if (commences[kind]) commences[kind].fini = true; commences[kind] = null; }
  for (const b of commencesAilleurs.values()) b.fini = true;
  commencesAilleurs.clear();
  commence = null;
  brouillonPid = null;
  return brouillons('readwrite', (store) => store.clear()).catch(() => {});
}
/** Remet en mémoire les envois commencés gardés sur le téléphone (ouverture de l'appli). Rend la liste chargée. */
async function chargerCommences() {
  const ouverte = session;
  let lignes = [];
  try {
    // 2 s au plus : une mémoire du téléphone qui ne répond pas ne retarde pas l'accueil.
    lignes = await Promise.race([
      brouillons('readonly', (store) => store.getAll()),
      new Promise((r) => setTimeout(() => r([]), 2000)),
    ]) || [];
  } catch (e) { return []; }
  if (!session || session !== ouverte) return [];
  const partis = await outbox('readonly', (store) => store.getAll()).catch(() => []);
  if (session !== ouverte) return [];
  const charges = [];
  rangerCommences();
  for (const meta of lignes) {
    if (!meta || !/^envoi(?!-medias)/.test(meta.cle) || !['photo', 'video'].includes(meta.kind)) continue;
    const medias = lignes.find((l) => l && /^envoi-medias/.test(l.cle) && l.pid === meta.pid) || null;
    const b = { ...nouveauCommence(meta.kind), uid: meta.uid, fid: meta.fid, pid: meta.pid, le: meta.le, titre: meta.titre || '',
      text: String(meta.text || '').slice(0, LEGENDE_MAX), garder: meta.garder !== false, ouverte: meta.ouverte !== false, pour: meta.pour || '' };
    b.photos = Array.isArray(medias?.photos) ? medias.photos.filter((ph) => ph && typeof ph.full === 'string').slice(0, MAX_PHOTOS) : [];
    b.video = meta.kind === 'video' && medias?.video?.blob instanceof Blob ? medias.video : null;
    const ailleurs = b.uid === session.uid && b.fid !== session.fid; // il attend qu'on revienne dans sa famille
    if (!commenceValable(ailleurs ? { ...b, fid: session.fid } : b) || pidsPartis.has(b.pid) || (partis || []).some((i) => i.pid === b.pid)) { oublierCommence(b); continue; }
    if (ailleurs) { if (!commencesAilleurs.has(cleAilleurs(b))) commencesAilleurs.set(cleAilleurs(b), b); continue; }
    // Déjà en mémoire (fenêtre ouverte ou fermée depuis le chargement de la page) : c'est la plus récente.
    if (commences[b.kind] && !commences[b.kind].fini) continue;
    commences[b.kind] = b;
    charges.push(b);
  }
  return charges;
}
/** À l'ouverture de l'appli : la fenêtre d'envoi ouverte au moment de la fermeture se rouvre. Rend true si elle est rouverte. */
async function rouvrirEnvoiCommence() {
  const charges = await chargerCommences();
  // La plus récente des fenêtres laissées ouvertes ; une fenêtre refermée par la personne attend qu'on la rouvre.
  const b = charges.filter((c) => c.ouverte).sort((x, y) => y.le - x.le)[0];
  if (!b) return false;
  const aDesMedias = b.photos.length > 0 || !!b.video;
  // Fenêtre restée vide (ni photo, ni légende) : elle ne revient que si le téléphone a fermé Papote pendant qu'on était à
  // l'appareil photo. Sinon elle se rouvrait toute seule par-dessus l'accueil (relevé le 24/12). Une légende : dans l'heure.
  if (!aDesMedias && !(b.text ? brouillonRecent(b) : filmPartiSansRetour(b.kind))) { oublierCommence(b); return false; }
  // Abonnement en pause ou arrêté : rien ne se rouvre, en silence (paused() montrerait sa fenêtre à l'ouverture).
  if (!$('sheet-post').hidden || !abonnementOk(session?.family) || sansAbonnement() || $('view-home').hidden) return false;
  if (document.querySelector('.dialog-back:not(.closing), .guide-back') || !$('call').hidden || !$('incoming').hidden) return false;
  openAdd(b.kind, /^Message vidéo pour /.test(b.titre || '') ? b.titre : undefined, true);
  return !$('sheet-post').hidden;
}

// ---------- Envois en attente de réseau ----------
// Sans réseau (ou si l'envoi échoue), l'envoi est gardé sur le téléphone et part tout seul
// dès que la connexion revient, même si l'app a été fermée entre-temps.

// item.pid : l'identifiant de l'envoi dans la base, choisi d'avance. Le même envoi rejoué (appli fermée au milieu,
// puis rouverte) retombe sur le même identifiant : il ne peut pas arriver deux fois chez Mamie.
// item.fid, item.uid : la famille et le compte de l'envoi, notés dès le départ (24/12). Tout le transfert s'y tient, même
// si l'appli change de famille entre-temps ou s'ouvre sur une autre.
const compteEnvoi = (item) => item.uid || item.author?.authorUid || null; // gardé avant le 24/12 : l'auteur
const envoiAMoi = (item) => !!session && (!compteEnvoi(item) || compteEnvoi(item) === session.uid);
function noterOrigine(item) {
  if (!item.fid) item.fid = session.fid;
  if (!item.uid) item.uid = session.uid;
  if (!item.pour && item.fid === session?.fid) item.pour = session.family?.name || '';
}
function sendItem(item) {
  // Resté en attente pendant que le prénom changeait : signé du prénom d'aujourd'hui, sinon la base le refuse (31/12).
  if (item.author && item.fid === session?.fid && item.author.authorUid === session.uid && session.member?.name) item.author.authorName = session.member.name;
  const feuille = envoiDeFeuille; // deux envois en route : chacun n'avance que dans sa fenêtre (01/01)
  const avance = item.silencieux ? null : (quoi, part) => avancementEnvoi(quoi, part, feuille);
  if (item.kind === 'message') return addPost(item.fid, { type: 'message', text: item.text, ...item.author, id: item.pid });
  if (item.kind === 'video') return sendVideo(item.video, item.text, item.author, avance, item.pid, item.fid);
  if (!item.photos) item.photos = [item.photo]; // envois en attente d'une ancienne version
  return sendPhotos(item, avance);
}

// Tout envoi est noté sur le téléphone (papote-envois) AVANT de partir, et n'en est retiré qu'une fois arrivé
// (passe « interruptions » du 04/12). Avant : il n'y était mis qu'après un échec vu par la page ; l'appli fermée,
// rechargée par le téléphone ou tuée en arrière-plan pendant « Envoi… », la photo était perdue sans un mot.
// enVol : les envois que CETTE page est en train de faire (pid → fin de l'écriture sur le téléphone) ; l'envoi de
// fond (flushOutbox) et le compteur « en attente de réseau » les laissent de côté.
const enVol = new Map();
function nouvelIdEnvoi() { return doc(collection(db, 'families')).id; }
function envoyerGarde(item) {
  noterOrigine(item);
  if (!item.pid) item.pid = nouvelIdEnvoi();
  const pid = item.pid;
  // La copie est prise tout de suite (avant que l'envoi ne retire les photos parties), l'écriture se fait pendant
  // l'envoi : aucun temps perdu.
  // 3 s au plus : une mémoire du téléphone qui ne répond pas (vu sur un iPhone 13) ne retient jamais l'envoi.
  const garde = Promise.race([
    outbox('readwrite', (store) => store.add({ ...item })).then((id) => { item.id = id; return id; }, () => null),
    new Promise((r) => setTimeout(() => r(null), 3000)),
  ]);
  enVol.set(pid, garde);
  const envoi = sendItem(item);
  // Appli Android : l'envoi continue appli quittée, son avancée reste dans le volet du téléphone (appli-android.js).
  if (item.kind === 'video' || item.kind === 'photo' || item.photos) {
    const quoi = item.kind === 'video' ? 'video' : 'photos';
    const n = (item.photos || []).length || 1;
    const qui = session?.family?.name || 'la tablette';
    envoiCommence(quoi, n, qui);
    envoi.then(() => envoiFini(true, quoi, n, qui), () => envoiFini(false, quoi, n, qui));
  }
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
  return (await getDoc(doc(db, 'families', item.fid, 'posts', item.pid))).exists();
}

// Une seule connexion, gardée ouverte (24/12 : rouverte à chaque appel, jamais refermée). L'iPhone la coupe parfois
// (appli endormie) : la suivante est rouverte.
let baseEnvois = null;
function outboxDb() {
  if (!baseEnvois) {
    baseEnvois = new Promise((resolve, reject) => {
      const req = indexedDB.open('papote-envois', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('envois', { keyPath: 'id', autoIncrement: true });
      req.onsuccess = () => {
        req.result.onclose = () => { baseEnvois = null; };
        req.result.onversionchange = () => { req.result.close(); baseEnvois = null; };
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
    baseEnvois.catch(() => { baseEnvois = null; });
  }
  return baseEnvois;
}

async function outbox(mode, fn) {
  let tx;
  try {
    tx = (await outboxDb()).transaction('envois', mode);
  } catch (err) {
    if (err?.name !== 'InvalidStateError') throw err;
    baseEnvois = null; // connexion coupée sans prévenir
    tx = (await outboxDb()).transaction('envois', mode);
  }
  return new Promise((resolve, reject) => {
    // Mémoire du téléphone pleine : l'écriture est abandonnée (onabort, sans onerror). Avant le 24/12, elle ne répondait
    // jamais : ni « en attente », ni « l'envoi a échoué ».
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Mémoire du téléphone : écriture abandonnée'));
    const req = fn(tx.objectStore('envois'));
  });
}

// Storage bloqué par le réseau : seules les vidéos assez légères pour la base passent (50 s environ ; on dit 40 pour
// garder de la marge). La vidéo reste en attente (Tanguy, 04/12).
const TEXTE_RESEAU_BLOQUE = 'Ce réseau ne laisse passer que les vidéos de moins de 40 secondes. La vôtre partira toute seule dès qu\'un autre réseau le permettra.';
const refusServeur = (err) => err?.code === 'permission-denied' || !!err?.videoRefusee; // le serveur, pas le réseau
async function queue(item) {
  let id = null;
  try {
    noterOrigine(item);
    await lacherEnvoi(item);
    // Mis en attente sans être parti (hors ligne) : il reçoit son identifiant ici, pour qu'un essai interrompu
    // (base muette, appli fermée) ne puisse pas arriver deux fois à la reprise (passe réseau du 04/12).
    if (!item.pid) item.pid = nouvelIdEnvoi();
    // Déjà noté au départ (envoyerGarde) : la même ligne est mise à jour, avec ce qui est déjà fait.
    if (item.id != null) { id = item.id; await outbox('readwrite', (store) => store.put({ ...item })); }
    else id = item.id = await outbox('readwrite', (store) => store.add({ ...item }));
    // Vidéo que le réseau ne laisse pas passer (Tanguy, 04/12) : on le dit en clair, elle reste en attente.
    if (item.reseauBloque && !item.silencieux) notice(TEXTE_RESEAU_BLOQUE);
    // Plusieurs photos sur un réseau trop faible : elles attendent pour partir ensemble, en un seul envoi (17/12).
    // Refusées par Storage (pas un souci de réseau) : rien sur la connexion, qui n'y est pour rien (Tanguy, 19/12 : son
    // frère voyait « réseau trop faible » alors que Storage refusait).
    else if (item.photosEnAttente && item.photosRefusees && !item.silencieux) toast(`Vos ${item.photos.length} photos partiront automatiquement dans un instant.`, 7000);
    else if (item.photosEnAttente && !item.silencieux) toast(`Connexion instable. Vos ${item.photos.length} photos seront envoyées automatiquement dès que possible.`, 7000);
    // Repoussé par le serveur, pas par le réseau (25/12) : on n'accuse pas la connexion.
    else if (item.refuse) toast('Pas encore envoyé. Nouvel essai automatique dans un instant.');
    // Le téléphone a du réseau (serveur muet, erreur passagère) : « Pas de réseau » serait faux (25/12).
    else if (!horsReseau()) toast('Pas encore envoyé. Nouvel essai automatique dans un instant.');
    else toast("Pas de réseau. L'envoi partira automatiquement dès son retour.");
  } catch (err) {
    console.error(err);
    noticeAvecAide("L'envoi a échoué. Vérifiez la connexion et réessayez.");
  }
  renderOutbox();
  return id;
}

async function renderOutbox() {
  // Seulement ceux de ce compte, pour la famille ouverte (24/12). Les envois en route dans cette page ne sont pas « en
  // attente de réseau ».
  const attente = (await outbox('readonly', (store) => store.getAll()).catch(() => []))
    .filter((item) => envoiAMoi(item) && item.fid === session.fid && !enVol.has(item.pid));
  const count = attente.length;
  if (session) bullesGardees(attente);
  // Retenus par autre chose que le réseau (24/12) : la vraie raison, sans parler de réseau.
  const suite = session && !abonnementOk(session.family) ? ' : départ à la reprise de l\'abonnement'
    : count && attente.every((item) => item.refuse) ? ', nouvel essai automatique…' : ' de réseau…';
  // Une photo attend de partir : « Aucune photo pour l'instant » faisait croire qu'elle était perdue (31/12).
  $('photos-empty').classList.toggle('photo-attend', attente.some((item) => item.kind === 'photo'));
  $('videos-empty').classList.toggle('video-attente', attente.some((item) => item.kind === 'video'));
  // Sur l'accueil et sur les pages d'envoi : un message envoyé sans réseau ne doit pas sembler perdu.
  document.querySelectorAll('.outbox').forEach((e) => {
    e.hidden = !count;
    e.textContent = count > 1 ? `${count} envois en attente${suite}` : `1 envoi en attente${suite}`;
  });
}

// Envoi en attente reparti tout seul : ce qui est parti, en clair (Tanguy, 19/12).
function texteEnvoiParti({ kind, photos }) {
  if (kind === 'message') return 'Votre message a bien été envoyé.';
  if (kind === 'video') return 'Votre vidéo a bien été envoyée.';
  return photos > 1 ? `Vos ${photos} photos ont bien été envoyées.` : 'Votre photo a bien été envoyée.';
}

const QUOI_ENVOI = { message: 'Votre message', photo: 'Votre photo', video: 'Votre vidéo' };
// Seulement sur une réponse claire du serveur : « cette fiche n'existe pas ». Chacun peut toujours lire sa propre fiche,
// même retiré (firestore.rules) : un refus, comme une coupure, est une panne passagère, jamais la preuve d'un retrait.
async function plusDansLaFamille(fid, siIllisible = () => {}) {
  try {
    return !(await getDocFromServer(doc(db, 'families', fid, 'members', session.uid))).exists();
  } catch (err) {
    siIllisible(err);
    return false;
  }
}
/** Mes envois pas encore partis, toutes familles confondues (déconnexion). */
async function mesEnvoisGardes(uid = session?.uid) {
  return (await outbox('readonly', (store) => store.getAll()).catch(() => [])).filter((item) => (compteEnvoi(item) || uid) === uid);
}
let flushing = false;
// Envois de fond partis depuis l'ouverture : la fenêtre commencée du même envoi ne se rouvre pas, même si elle est relue
// juste après qu'il a quitté la file (24/12).
const pidsPartis = new Set();
let pidQuiPart = null; // l'envoi que flushOutbox fait partir en ce moment : trop tard pour le retirer de l'attente
async function flushOutbox() {
  if (flushing || !session || horsReseau()) return;
  flushing = true;
  try {
    const items = await outbox('readonly', (store) => store.getAll());
    let partis = 0;
    let dernierParti = null; // ce qui est parti, pour le dire en clair (Tanguy, 19/12 : « Envoi en attente parti » peu pro)
    const verrous = navigator.locks?.request ? navigator.locks : null;
    for (const item of items) {
      pidQuiPart = null;
      if (!session) break; // déconnecté pendant l'envoi de fond
      // D'un autre compte de ce téléphone : il l'attend (24/12), sans partir sous le nom de celui-ci.
      if (!envoiAMoi(item)) continue;
      // Envoi mis en attente par une version d'avant, sans identifiant : il en reçoit un, gardé avant tout essai.
      if (!item.pid) { item.pid = nouvelIdEnvoi(); await outbox('readwrite', (store) => store.put(item)); }
      if (item.pid && enVol.has(item.pid)) continue; // en route dans cette page
      // En route dans un autre onglet (ou dans l'appli installée) : il s'en occupe.
      if (verrous && item.pid && !await verrous.request(`papote-envoi-${item.pid}`, { ifAvailable: true }, async (v) => !!v)) continue;
      // Pour une autre de ses familles (24/12 : il était effacé sans un mot) : il part vers la sienne. Seul un proche qui
      // n'en fait plus partie le perd, et on le lui dit.
      if (item.fid !== session.fid && await plusDansLaFamille(item.fid)) {
        await outbox('readwrite', (store) => store.delete(item.id));
        notice(`${QUOI_ENVOI[item.kind] || 'Votre envoi'} n'est pas parti : vous ne faites plus partie de la famille${item.pour ? ` ${deOuD(item.pour)}${item.pour}` : ''}.`);
        continue;
      }
      // Parti pour de bon juste avant que l'appli ne soit fermée : rien à refaire.
      if (await dejaArrive(item)) { pidsPartis.add(item.pid); await outbox('readwrite', (store) => store.delete(item.id)); continue; }
      // Message supprimé de l'attente pendant que les précédents partaient (01/01) : il partait quand même.
      if (item.kind === 'message') {
        pidQuiPart = item.pid;
        if (!await outbox('readonly', (store) => store.get(item.id))) continue;
      }
      const parti = { kind: item.kind, photos: item.photos?.length || 0 }; // avant l'envoi, qui vide item.photos
      item.silencieux = true; // envoi de fond : pas d'avancement sur le bouton Envoyer
      const envoi = sendItem(item);
      // Appli Android : le volet du téléphone disait « en attente » et n'apprenait jamais que c'était parti ; et l'appli
      // quittée arrêtait ce nouvel essai (31/12). Un envoi déjà refusé n'y revient pas à chaque essai.
      if ((parti.photos || item.kind !== 'message') && !item.refuse) {
        const suivi = [item.kind === 'video' ? 'video' : 'photos', parti.photos || 1, item.pour || session.family?.name || 'la tablette'];
        envoiCommence(...suivi);
        envoi.then(() => envoiFini(true, ...suivi), () => envoiFini(false, ...suivi));
      }
      if (verrous && item.pid) verrous.request(`papote-envoi-${item.pid}`, () => envoi.then(() => {}, () => {}));
      try {
        await envoi;
      } catch (err) {
        // Message écrit refusé parce que la journée est pleine (50) : retiré de l'attente (il serait refusé à chaque
        // essai), et on le dit une fois.
        if (item.kind === 'message' && item.fid === session?.fid && await refusParLimite(err)) {
          await outbox('readwrite', (store) => store.delete(item.id)).catch(() => {});
          direJourneePleine(item.text);
          continue;
        }
        // Vidéo trop lourde pour partir sans Storage : elle serait refusée à chaque essai, sans un mot. Retirée de
        // l'attente, avec la même phrase que sur la fenêtre d'envoi.
        if (/trop lourde/.test(err?.message || '')) {
          await outbox('readwrite', (store) => store.delete(item.id)).catch(() => {});
          notice('Cette vidéo est trop longue pour le moment : gardez-la sous 40 secondes.');
          continue;
        }
        // Ce qui est déjà fait (photos transférées ou parties) est gardé pour le prochain essai.
        // Pas le réseau (abonnement en pause, Storage qui repousse) : noté, et les envois suivants partent quand même
        // (24/12 : un seul envoi repoussé arrêtait toute la file).
        item.refuse = refusServeur(err);
        await outbox('readwrite', (store) => store.put(item)).catch(() => {});
        if (!horsReseau() && (item.refuse || err?.reseauBloque || err?.photosEnAttente)) {
          console.warn('Envoi gardé, nouvel essai plus tard', err);
          continue;
        }
        throw err;
      }
      pidsPartis.add(item.pid);
      await outbox('readwrite', (store) => store.delete(item.id));
      partis++;
      dernierParti = parti;
      if (item.fid === session?.fid) pruneOld(item.kind === 'message' ? null : item.kind);
    }
    if (partis) toast(partis > 1 ? 'Tous vos envois sont partis.' : texteEnvoiParti(dernierParti), 4000);
  } catch (err) {
    console.warn('Envois en attente : nouvel essai plus tard', err);
  } finally {
    flushing = false;
    pidQuiPart = null;
    renderOutbox();
  }
}

window.addEventListener('online', flushOutbox);
// Retour sur l'appli (téléphone déverrouillé, mode avion enlevé pendant qu'elle dormait) : sans attendre la minute.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flushOutbox(); });

// ---------- Mise à jour toute seule (Tanguy, 19/12) ----------
// L'appli ne prend une nouvelle version qu'en se rechargeant. Sur iPhone, l'appli posée sur l'écran d'accueil peut
// rester ouverte des jours, et une appli ouverte sans réseau démarre sur la copie gardée par sw.js : elle pouvait
// garder un ancien code longtemps après une publication. Au retour à l'écran (et au retour du réseau), elle compare
// sa version (VERSION_APPLI, écrite à la publication) à celle du serveur (version.json) ; si une plus récente existe,
// elle se recharge, mais seulement quand rien n'est en cours : ni appel, ni envoi, ni feuille ou fenêtre ouverte, ni
// saisie. Sinon elle attend que ce soit fini. Une fois par 10 minutes au plus : jamais en boucle (copie gardée qui
// revient si le réseau retombe pendant le rechargement). Les applis des stores chargent la même appli : pareil.
let majVerifieeLe = 0;
let majAttendue = false;
let majMinuterie = 0;
async function verifierMiseAJour() {
  if (!/^[0-9a-f]{7,}/.test(VERSION_APPLI) || horsReseau() || document.visibilityState !== 'visible') return;
  if (!majAttendue) {
    if (Date.now() - majVerifieeLe < 60_000) return;
    majVerifieeLe = Date.now();
    try {
      // ?verif : sw.js laisse passer sans sa copie gardée. Sinon, sur un réseau qui hésite, il rendait un vieux
      // version.json gardé (celui d'avant la dernière publication) : version « différente », donc un rechargement
      // pour rien, puis un autre toutes les 10 minutes (relecture du 19/12).
      const r = await fetch('version.json?verif=maj', { cache: 'no-store' });
      const v = r.ok ? await r.json() : null;
      if (!v?.sha || VERSION_APPLI.split(' ')[0] === String(v.sha)) return;
      majAttendue = true;
    } catch { return; /* pas de réseau : au prochain retour */ }
  }
  // Pas à l'instant du retour à l'écran : une notification touchée (« Mamie vous appelle », SOS, « Envoyer une
  // photo ») arrive juste après et doit être vue d'abord (voir majPasAvant).
  clearTimeout(majMinuterie);
  majMinuterie = setTimeout(rechargerSiLibre, 1500);
}
// Notification touchée, appli déjà ouverte : ce qu'elle demande (répondre à l'appel, rappeler après un SOS, ouvrir
// l'envoi) n'est écrit nulle part, un rechargement à cet instant le perdrait. Pas de rechargement dans la minute.
let majPasAvant = 0;
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'appel-ouvert') majPasAvant = Date.now() + 60_000; });
function rienEnCours() {
  // + photo ou vidéo en grand (vidéo en cours de lecture), fenêtre Wi-Fi, réglage ouvert en modification (changements
  // pas encore enregistrés, même sans le doigt dans un champ) : relecture du 19/12. Seulement sur l'accueil : le
  // rechargement ramène à l'accueil, il ne doit pas sortir quelqu'un de Photos, des Messages ou de l'Aide ; il attend
  // qu'il y revienne (vérifié toutes les 15 s).
  return !!session?.family && !$('view-home').hidden && Date.now() >= majPasAvant && $('loading').hidden && $('call').hidden && $('incoming').hidden
    && $('sheet-post').hidden && $('sheet-reminder').hidden && $('sheet-wifi').hidden && $('viewer').hidden
    && !document.querySelector('.dialog-back:not(.closing), .guide-back, .editing')
    && !enVol.size && !flushing && !preparationPhoto
    && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
}
function rechargerSiLibre() {
  clearTimeout(majMinuterie);
  if (!majAttendue || document.visibilityState !== 'visible') return;
  if (!rienEnCours()) { majMinuterie = setTimeout(rechargerSiLibre, 15_000); return; }
  try {
    if (Date.now() - (+localStorage.getItem('papote.majRechargee') || 0) < 600_000) return;
    localStorage.setItem('papote.majRechargee', String(Date.now()));
  } catch { return; /* sans mémoire locale, pas de garde-fou contre une boucle : on ne recharge pas */ }
  try { sessionStorage.setItem('papote.discret', '1'); } catch { /* la fine barre se verra */ }
  location.reload();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifierMiseAJour(); });
addEventListener('online', () => verifierMiseAJour());
// Ouverte sur la copie gardée (réseau trop lent) : une version plus neuve est maintenant sur le téléphone (sw.js).
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'copie-a-jour') verifierMiseAJour(); });
setInterval(() => verifierMiseAJour(), 10 * 60_000); // appli laissée ouverte à l'écran (ordinateur)
setInterval(flushOutbox, 60_000);

// ---------- Fichiers dans Firebase Storage ----------
// Photos et vidéos vont dans Storage (moins cher, vidéos jusqu'à 2 minutes) ; l'envoi garde un petit
// aperçu (thumb) et l'adresse du fichier. Si Storage n'est pas disponible, on repasse par la base.

const MAX_VIDEO_SECONDS = 60;
let storage = null;
// Plusieurs photos : nouveaux essais pendant 2 minutes au plus (10 s avant le 19/12). Avec 10 s, la librairie
// n'essayait presque plus : un seul raté pendant une photo d'1 Mo (train qui change d'antenne) faisait échouer l'envoi
// et afficher le message de connexion (Tanguy, 19/12). Elles ne partent plus par la base : rien à gagner à abandonner vite.
const ESSAIS_PLUSIEURS_MS = 120_000;
function ouvrirStorage(bucket) {
  storage = getStorage(getApp(), bucket);
  // Sans réponse de Storage, une photo seule ou une vidéo bascule vite sur la base plutôt que de réessayer 10 minutes.
  // Plusieurs photos réessaient plus longtemps (ESSAIS_PLUSIEURS_MS, voir upload).
  storage.maxUploadRetryTime = 10_000;
  storage.maxOperationRetryTime = 10_000;
}
try {
  ouvrirStorage(bucketUrl());
} catch (e) { /* Storage indisponible */ }

// Badge « stockage » du compte (19/12) : les règles de Storage ne savent pas lire la base « europe » ; elles lisent
// dans le jeton les familles posées par le serveur (functions/badge-stockage.js : stk.m membre, stk.e dépôt, stk.r
// responsable). Avant, tout proche était refusé (storage/unauthorized) et ses photos partaient par la base, une par
// envoi. Un jeton qui n'a pas encore le badge de la famille ouverte (compte d'avant le badge, famille rejointe à
// l'instant) le demande au serveur puis se renouvelle. Une demande à la fois, une toutes les 30 s au plus.
let badgeEnCours = null;
let badgeDemandeLe = 0;
async function badgeDuJeton(liste, fid) {
  try {
    const c = (await auth.currentUser.getIdTokenResult()).claims || {};
    return c.admin === true || (Array.isArray(c.stk?.[liste]) && c.stk[liste].includes(fid));
  } catch (e) {
    return false;
  }
}
async function assurerBadge(liste = 'e', forcer = false, fid = session?.fid) {
  if (!auth.currentUser || !fid) return;
  if (!forcer && await badgeDuJeton(liste, fid)) return;
  if (!badgeEnCours) {
    if (Date.now() - badgeDemandeLe < 30_000) return;
    badgeDemandeLe = Date.now();
    badgeEnCours = (async () => {
      try {
        await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'badgeStockage', { timeout: 15000 })({});
        await auth.currentUser?.getIdToken(true);
      } catch (e) {
        console.warn('Badge stockage non reçu', e);
      } finally {
        badgeEnCours = null;
      }
    })();
  }
  await badgeEnCours;
}

// Storage n'a pas répondu (coupure, 4G trop faible, téléphone verrouillé en plein transfert) : ce n'est pas un refus.
// Une coupure passagère ne condamne plus Storage pour toute la session (passe réseau du 04/12 : après UN transfert
// raté, toutes les photos suivantes passaient par la base, en plus petit, et une vidéo de plus de 50 s était refusée
// avec « trop longue »). À la deuxième coupure de suite (réseau qui bloque Storage : hôtel, hôpital), ou sur un vrai
// refus du serveur, on s'en passe comme avant. Renvoie true si c'était une coupure.
let coupuresStorage = 0;
// storageCoupe : Storage mis de côté parce que le réseau ne le laisse pas passer (pas parce qu'il a refusé). Une
// vidéo trop lourde pour la base continue de l'essayer : elle attend le bon réseau au lieu d'être refusée.
let storageCoupe = null;
// Une ligne par téléphone et par jour au plus dans le relevé des incidents de l'admin (Tanguy, 18/12 : « faut pas que
// ça vienne polluer l'admin »). Jamais dans « À faire », jamais d'e-mail (surveillance.js : erreurs de l'appli).
function noterStockage(quoi) {
  try {
    const jour = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('papote.stockageNote') === jour) return;
    localStorage.setItem('papote.stockageNote', jour);
  } catch (e) { /* sans stockage local : la boîte noire dédoublonne déjà dans la session */ }
  try { window.__papoteNoter?.(`stockage : ${quoi}`); } catch (e) { /* rien */ }
}

// Seul un vrai refus du serveur (STORAGE_REFUSE) met Storage de côté pour toute la session. Avant, n'importe quelle
// autre erreur (storage/unknown, fréquente sur un réseau mobile qui hésite) le faisait aussi, sur une simple photo ou
// une vidéo : tous les envois de plusieurs photos qui suivaient partaient alors une photo par envoi (Tanguy, 18/12 :
// 2 envois de son frère arrivés photo par photo, dans Photos comme dans la cloche).
function storageSansReponse(err) {
  const coupure = !STORAGE_REFUSE.includes(err?.code);
  // Boîte noire (relevé des incidents, « erreur-appli ») : le code de l'erreur de Storage, pour savoir enfin pourquoi
  // un envoi est passé par le chemin de secours (Tanguy, 18/12 : « on n'a pas la moindre idée de pourquoi »).
  // Le bucket visé, en clair : la preuve directe d'un téléphone resté sur l'ancien (19/12).
  noterStockage(`${err?.code || err?.name || 'erreur'} [${bucketUrl() || 'bucket d\'origine'}] ${String(err?.message || '').slice(0, 120)}`);
  if (coupure && ++coupuresStorage >= 2 && storage) { storageCoupe = storage; storage = null; }
  if (!coupure) { storage = null; storageCoupe = null; }
  return coupure;
}

let transfertsLongs = 0; // envois de plusieurs photos en route (voir upload)
function reglerEssais(st) {
  st.maxUploadRetryTime = st.maxOperationRetryTime = transfertsLongs > 0 ? (window.__papoteEssaisStorageMs || ESSAIS_PLUSIEURS_MS) : 10_000;
}

// avancement(0..1) : appelé pendant le transfert pour l'afficher (« Photo 1 sur 2 · 40 % »).
// « auteur » : l'auteur peut effacer son fichier, comme un responsable (storage-eu.rules, règles 2, R4).
async function upload(fid, blob, ext, avancement, st = storage, longtemps = false, rejoue = false) {
  await assurerBadge('e', rejoue, fid);
  const path = `families/${fid}/media/${doc(collection(db, 'families')).id}.${ext}`;
  const fileRef = ref(st, path);
  const meta = { contentType: blob.type, customMetadata: { auteur: auth.currentUser.uid } };
  // Durée des nouveaux essais (essais du banc : window.__papoteEssaisStorageMs, plus courte). Le réglage est sur
  // l'instance Storage, partagée, et la librairie le relit à CHAQUE requête (chaque morceau de 256 Ko), pas une fois
  // par transfert : une photo seule ou une vidéo lancée pendant un envoi de plusieurs photos (feuille refermée au bout
  // de 15 s, envoi de fond) le remettait à 10 s pour la suite de cet envoi. Il reste donc long tant qu'un envoi de
  // plusieurs photos est en route, et ne revient à 10 s qu'après le dernier (relecture du 19/12).
  if (longtemps) transfertsLongs++;
  reglerEssais(st);
  // Toujours un transfert qu'on peut arrêter : le téléphone qui perd le réseau n'attend pas la fin des 2 minutes de
  // nouveaux essais, l'envoi passe tout de suite « en attente de réseau » (19/12).
  const tache = uploadBytesResumable(fileRef, blob, meta);
  let arrives = 0;
  const stop = tache.on('state_changed', (etat) => {
    if (etat.bytesTransferred > arrives) { arrives = etat.bytesTransferred; window.papoteConnexion?.vivant(); }
    avancement?.(etat.totalBytes ? etat.bytesTransferred / etat.totalBytes : 0);
  }, () => {});
  let arrete = false;
  const horsLigne = () => { arrete = true; tache.cancel(); };
  addEventListener('offline', horsLigne);
  try {
    await tache;
    coupuresStorage = 0;
    if (!storage && st === storageCoupe) { storage = st; storageCoupe = null; } // le réseau le laisse de nouveau passer
    return { path, url: await getDownloadURL(fileRef) };
  } catch (err) {
    // Arrêté par nous à la perte du réseau : à traiter comme « hors ligne » même si le réseau est déjà revenu quand
    // l'erreur arrive (sinon : compté comme une panne de Storage, photo seule repartie en petit par la base).
    if (arrete && err && typeof err === 'object') err.horsLigne = true;
    // Refus : le jeton n'avait peut-être pas encore le bon badge (retiré puis rendu, abonnement repris). Une seule
    // nouvelle demande au serveur, puis un seul nouvel essai.
    if (!rejoue && err?.code === 'storage/unauthorized') return upload(fid, blob, ext, avancement, st, longtemps, true);
    throw err;
  } finally {
    stop?.();
    removeEventListener('offline', horsLigne);
    if (longtemps) transfertsLongs--;
    reglerEssais(st);
  }
}

// Avancement de l'envoi (bouton + barre) : « Photo 1 sur 2 · 40 % », « Vidéo · 70 % ».
function avancementEnvoi(quoi, part, feuille) {
  if (part > 0) dernierProgres = Date.now(); // le transfert avance : le serveur n'est pas « muet » (voir serveurMuet)
  envoiAvance(quoi, part); // appli Android : barre dans le volet du téléphone, même feuille fermée
  if (feuille !== feuilleNo || $('sheet-post').hidden) return; // feuille fermée : l'envoi continue sans elle
  const pct = Math.round(Math.min(1, Math.max(0, part)) * 100);
  setBusy(`${quoi} · ${pct} %`);
  $('send-progress').hidden = false;
  $('send-progress').firstElementChild.style.width = `${pct}%`;
}

// Copie légère d'une photo (voir LEGER_COTE) : jamais bloquante. Ratée (réseau qui hésite), l'envoi part sans
// elle et la tablette prend la grande, comme avant. Pas d'avancement affiché (elle pèse ≈ 150 à 250 Ko), mais son
// transfert compte comme un progrès : sur une 4G faible, la fenêtre ne se ferme pas avec « partira tout seul dans un
// instant » pendant qu'elle monte (voir serveurMuet, relecture Fable du 19/12).
async function uploadLeger(fid, photo, st = storage) {
  if (!photo.leger || !st) return {};
  dernierProgres = Date.now();
  try {
    const f = await upload(fid, await (await fetch(photo.leger)).blob(), 'jpg', (part) => { if (part > 0) dernierProgres = Date.now(); }, st);
    return { legerUrl: f.url, legerPath: f.path };
  } catch (err) {
    console.warn('Copie légère non envoyée', err);
    return {};
  }
}

function cheminsLegers(data) {
  return [data.legerPath, ...(Array.isArray(data.photos) ? data.photos : []).map((p) => p && p.legerPath)].filter(Boolean);
}

async function ecrireStoragePost(fid, data, pid) {
  const batch = writeBatch(db);
  const posts = collection(db, 'families', fid, 'posts');
  batch.set(pid ? doc(posts, pid) : doc(posts), {
    ...data, image: null, createdAt: serverTimestamp(), seenAt: null, hearts: 0,
  });
  bumpRev(batch, fid);
  await batch.commit();
}

async function addStoragePost(fid, data, pid) {
  try {
    await ecrireStoragePost(fid, data, pid);
  } catch (err) {
    // Règles du serveur pas encore à jour (copie légère inconnue) : l'envoi part sans elle plutôt que d'échouer.
    const legers = cheminsLegers(data);
    if (err?.code !== 'permission-denied' || !legers.length) throw err;
    const { legerUrl, legerPath, ...reste } = data;
    if (Array.isArray(reste.photos)) reste.photos = reste.photos.map(({ legerUrl: u, legerPath: c, ...ph }) => ph);
    await ecrireStoragePost(fid, reste, pid);
    if (storage) for (const c of legers) deleteObject(ref(storage, c)).catch(() => {});
  }
}

// Jusqu'à 5 photos dans un seul envoi : la première reste dans imageUrl/thumb (les anciennes
// tablettes l'affichent seule), la liste complète est dans photos[] { imageUrl, storagePath, thumb }.
// L'envoi (item) garde ce qui est déjà fait : si le réseau coupe à la 3e photo, la reprise repart de
// la 3e, sans renvoyer ni laisser traîner les deux premières ; en repli par la base, les photos déjà
// parties sont retirées de l'envoi, pour ne jamais en envoyer une deux fois.
// Refus net de Storage (pas une coupure) : seul cas où un envoi de plusieurs photos part en plusieurs morceaux.
const STORAGE_REFUSE = ['storage/unauthorized', 'storage/unauthenticated', 'storage/quota-exceeded', 'storage/project-not-found', 'storage/bucket-not-found', 'storage/invalid-default-bucket'];
async function sendPhotos(item, avance) {
  const { photos, text, author, fid } = item;
  // storageCoupe : Storage mis de côté pour un réseau qui hésite ; plusieurs photos l'attendent quand même (voir plus bas).
  // Sans Storage du tout (refus plus tôt dans la session, ou pas ouvert au lancement) : on le rouvre et on réessaie,
  // plutôt que de couper l'envoi en une photo par envoi. Seul un nouveau refus net le coupe (voir plus bas).
  if (photos.length > 1 && !item.parLaBase && !storage && !storageCoupe) {
    noterStockage('rouvert avant un envoi de plusieurs photos');
    try { ouvrirStorage(bucketUrl()); } catch (e) { /* toujours indisponible */ }
  }
  const st = item.parLaBase ? null : photos.length > 1 ? storage || storageCoupe : storage;
  if (photos.length === 1 || !st) {
    while (photos.length) {
      // La première porte la légende et l'identifiant de l'envoi ; les suivantes (repli sans Storage) ont le leur.
      const premiere = !item.legendeEnvoyee;
      await sendPhoto(fid, photos[0], premiere ? text : '', author, avance, premiere ? item.pid : null);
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
      const file = await upload(fid, await (await fetch(photo.full)).blob(), 'jpg',
        avance && ((part) => avance(`Photo ${n} sur ${total}`, part)), st, true);
      const leger = await uploadLeger(fid, photo, st);
      uploaded.push({ imageUrl: file.url, storagePath: file.path, thumb: photo.small || photo.thumb, ...leger });
    }
  } catch (err) {
    if (horsReseau() || err?.horsLigne) throw err; // les fichiers déjà transférés serviront à la reprise
    // Réseau qui hésite (Storage sans réponse 10 s, 4G faible) : l'envoi n'est plus coupé en une photo par envoi.
    // Avant, 5 photos devenaient 5 envois : 5 cartes dans Photos, 10 lignes dans la cloche, 5 arrivées et 5 sons
    // chez Mamie (Tanguy, 17/12). Les photos déjà transférées sont gardées ; l'envoi attend et repart en un seul
    // bloc dès que Storage répond (envois en attente, toutes les minutes).
    // Un refus peut n'être que passager : sur iPhone, l'appli quittée pendant l'envoi revient avec une connexion
    // périmée (storage/unauthenticated, unauthorized) le temps qu'elle se renouvelle (Tanguy, 18/12 : envois de son
    // frère, iPhone, arrivés photo par photo). L'envoi attend donc aussi, et Storage est rouvert au prochain essai ;
    // il n'est coupé en une photo par envoi qu'après 3 refus de suite, à une minute d'écart au moins.
    const refus = STORAGE_REFUSE.includes(err?.code);
    // Un refus n'est compté qu'une fois par minute : au retour sur l'appli, trois essais peuvent se suivre en quelques
    // secondes (retour à l'écran, réseau revenu, minute échue pendant que le téléphone dormait), avant que la
    // connexion n'ait eu le temps de se renouveler (relecture du 18/12).
    if (refus && Date.now() - (item.dernierRefus || 0) > 50_000) {
      item.refusStorage = (item.refusStorage || 0) + 1;
      item.dernierRefus = Date.now();
    }
    if (!refus || item.refusStorage < 3) {
      storageSansReponse(err);
      err.photosEnAttente = true;
      err.photosRefusees = refus; // refus (pas le réseau) : le message ne parle pas de connexion (Tanguy, 19/12)
      throw err;
    }
    console.warn('Storage indisponible, une photo par envoi', err);
    for (const f of uploaded) for (const c of [f.storagePath, f.legerPath].filter(Boolean)) deleteObject(ref(st, c)).catch(() => {});
    item.uploaded = [];
    storageSansReponse(err);
    item.parLaBase = true; // cet envoi-ci finit par la base, une photo à la fois
    return sendPhotos(item, avance);
  }
  await addStoragePost(fid, {
    type: 'photo', text, thumb: photos[0].thumb, imageUrl: uploaded[0].imageUrl,
    storagePath: uploaded[0].storagePath, photos: uploaded, ...author,
    ...(uploaded[0].legerUrl ? { legerUrl: uploaded[0].legerUrl, legerPath: uploaded[0].legerPath } : {}),
  }, item.pid);
}

async function sendPhoto(fid, photo, text, author, avance, pid) {
  if (storage) {
    try {
      const file = await upload(fid, await (await fetch(photo.full)).blob(), 'jpg', avance && ((part) => avance('Photo', part)));
      const leger = await uploadLeger(fid, photo);
      await addStoragePost(fid, { type: 'photo', text, thumb: photo.thumb, imageUrl: file.url, storagePath: file.path, ...leger, ...author }, pid);
      return;
    } catch (err) {
      console.warn('Storage indisponible, envoi par la base', err);
      if (horsReseau() || err?.horsLigne) throw err;
      storageSansReponse(err); // refus, ou 2e coupure de suite : sans Storage pour les envois suivants de cette session
    }
  }
  // Repli sur la base : la photo doit tenir sous 1 Mo.
  const full = photo.full.length <= MAX_IMAGE_CHARS ? photo.full
    : fullSize(await loadImage(await (await fetch(photo.full)).blob()), true);
  await addPost(fid, { type: 'photo', text, image: full, thumb: photo.thumb, ...author, id: pid });
}

function toBase64(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.readAsDataURL(blob);
  });
}

async function sendVideo(video, text, author, avance, pid, fid) {
  const ext = video.mime.includes('mp4') ? 'mp4' : 'webm';
  // Trop lourde pour passer par la base (plus de 50 s environ) : elle ne peut partir que par Storage.
  const lourde = video.blob.size * 4 / 3 > MAX_VIDEO_CHUNKS * VIDEO_CHUNK;
  // Storage fermé après un refus : rouvert, elle n'a pas d'autre chemin (1/01).
  if (lourde && !storage && !storageCoupe) try { ouvrirStorage(bucketUrl()); } catch (e) { /* toujours indisponible */ }
  const st = storage || (lourde ? storageCoupe : null);
  if (st) {
    try {
      const file = await upload(fid, new Blob([video.blob], { type: video.mime }), ext, avance && ((part) => avance('Vidéo', part)), st);
      await addStoragePost(fid, {
        type: 'video', text, thumb: video.thumb, videoUrl: file.url, storagePath: file.path,
        mime: video.mime, duration: video.duration, ...author,
      }, pid);
      return;
    } catch (err) {
      console.warn('Storage indisponible, envoi par la base', err);
      if (horsReseau() || err?.horsLigne) throw err;
      // Le réseau n'a pas laissé passer la vidéo et elle est trop lourde pour la base : elle attend et repartira
      // par Storage (avant : « trop longue… gardez-la sous 30 secondes », alors que seul le réseau était en cause).
      // reseauBloque : on le dit en clair (voir queue).
      const coupure = storageSansReponse(err);
      if (coupure && lourde) { err.reseauBloque = true; throw err; }
      // Refusée un moment (iPhone revenu avec une connexion périmée, abonnement en pause) : elle attend aussi. Avant, elle
      // était effacée de l'attente avec « trop longue » (1/01).
      if (lourde) { err.videoRefusee = true; throw err; }
    }
  }
  const base64 = await toBase64(video.blob);
  if (base64.length > MAX_VIDEO_CHUNKS * VIDEO_CHUNK) throw new Error('Vidéo trop lourde pour la base');
  await addPost(fid, {
    type: 'video', text, video: base64, mime: video.mime, thumb: video.thumb, duration: video.duration, ...author, id: pid,
  });
}

async function removePost(post, fid = session.fid) {
  // Sans réseau : dit tout de suite, et rien n'est supprimé plus tard tout seul (25/12 : le toucher restait sans réponse).
  if (horsReseau()) throw new PasDeReseauError();
  try {
    await deletePost(fid, post);
    envoiRetire(post.id);
  } catch (err) {
    // Déjà supprimé par un autre proche au même instant : les règles refusent d'effacer ce qui n'existe plus,
    // mais le résultat voulu est là (inspection 5, 3/11).
    if (err?.code === 'permission-denied' && !(await getDoc(doc(db, 'families', fid, 'posts', post.id))).exists()) return;
    throw err;
  }
  // Les fichiers après, jamais avant : suppression refusée, la photo restait affichée mais ses fichiers étaient déjà
  // effacés (25/12). Le serveur les efface aussi (functions/menage-fichiers.js) : premier essai, sans attendre.
  effacerFichiers(post);
}
async function effacerFichiers(post) {
  const paths = new Set([post.storagePath, ...(post.photos || []).map((p) => p.storagePath), ...cheminsLegers(post)].filter(Boolean));
  if (!storage || !paths.size) return;
  try { await assurerBadge('m'); } catch (err) { console.warn('Fichiers laissés au serveur', err); return; }
  for (const path of paths) {
    try { await deleteObject(ref(storage, path)); } catch (err) { console.warn('Fichier déjà absent', err); }
  }
}

// ---------- Support ----------

// Le chat d'aide « Une question ? » n'apparaît que sur la page Support (voir famille.css).

// ---------- Photo de profil ----------
// Petite photo carrée gardée dans la fiche du membre : la tablette l'affiche à côté des envois et des appels.

let faces = {}; // uid -> photo
let myFace = null;
// Photo choisie ou retirée mais pas encore enregistrée (Tanguy, 14/12 : « ça devrait mettre la nouvelle et valider que
// s'il y a un clic sur Enregistrer ») : carte (my-name-card, family-name-card) -> { face } (null = retirée). Montrée en
// aperçu dans la carte ; « Enregistrer » l'écrit avec le reste, « Annuler », la croix ou le Retour remettent l'ancienne.
const photoEnAttente = new Map();
const PHOTO_ATTENTE = { photo: 'Touchez Enregistrer pour la garder.', retiree: 'Touchez Enregistrer pour la retirer.' };
function montrerAttente(id, carte) {
  const attente = photoEnAttente.get(carte);
  $(id).hidden = !attente;
  // Pour les lecteurs d'écran seulement : à l'écran, la photo et « Enregistrer » suffisent (Tanguy, 30/12).
  if (attente) $(id).textContent = attente.face ? PHOTO_ATTENTE.photo : PHOTO_ATTENTE.retiree;
}

function avatar(src) {
  const img = document.createElement('img');
  img.className = 'avatar';
  img.src = src;
  img.alt = '';
  return img;
}

function renderFace() {
  const face = photoEnAttente.has('my-name-card') ? photoEnAttente.get('my-name-card').face : myFace;
  $('face-img').hidden = !face;
  $('face-empty').hidden = !!face;
  if (!face && !$('face-apercu').hidden) fonduDepuis($('face-vide'), performance.now()); // photo retirée : le rond vide arrive en fondu
  $('face-apercu').hidden = !face;
  if (face) $('face-apercu').src = face;
  $('face-remove').hidden = !face;
  if (face) $('face-img').src = face;
  montrerAttente('face-attente', 'my-name-card');
  badgeDu('face-nudge', !myFace);
}

// La tablette ne relit les proches que si families/{fid}.rev change : sans ça, photo, prénom et genre changés n'y
// arrivaient qu'au prochain envoi ou 6 h plus tard (audit 17/11, V3).
async function saveFace(face) {
  await updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { face });
  bumpFamilyRev();
}

// Carré de 640 px pris au centre, sans déformer le visage (JPEG en data URL) : net en grand sur l'écran
// d'appel de la tablette. Qualité baissée si besoin pour rester sous 190 000 caractères (règle : 200 000),
// soit ~80 Ko par fiche en pratique (photos de test), lue une fois puis gardée par l’écouteur.
const VISAGE_COTE = 640;
const VISAGE_MAX = 190000;
async function visageCarre(file) {
  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const cote = Math.min(VISAGE_COTE, side);
  const canvas = document.createElement('canvas');
  canvas.width = cote;
  canvas.height = cote;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, cote, cote);
  let url = '';
  for (const q of [0.85, 0.75, 0.65, 0.5]) {
    url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= VISAGE_MAX) return url;
  }
  // Photo très chargée : on repasse en 320 px, toujours sous la limite.
  const petit = document.createElement('canvas');
  petit.width = 320;
  petit.height = 320;
  petit.getContext('2d').drawImage(canvas, 0, 0, 320, 320);
  return petit.toDataURL('image/jpeg', 0.8);
}

// Photo choisie : seulement montrée (aperçu dans la carte, petite ligne « Touchez Enregistrer… ») ; rien n'est écrit
// avant « Enregistrer ».
async function photoChoisie(carte, file) {
  if (!file) return;
  const fid = session?.fid;
  let face;
  try {
    face = await visageCarre(file);
  } catch (err) {
    console.error(err);
    notice("Cette photo n'a pas pu être ouverte.\nEssayez avec une autre photo.");
    return;
  }
  if (session?.fid !== fid) return; // passé à une autre famille pendant la préparation de la photo
  mettreEnAttente(carte, face);
}
function mettreEnAttente(carte, face) {
  const card = $(carte);
  if (!card.classList.contains('editing')) openSetting(card);
  photoEnAttente.set(carte, { face });
  renderFace();
  renderTabletFace();
  // La barre du haut reprend sa couleur crème (Chrome en appli Android la laissait noire au retour de l'appareil photo).
  setTimeout(recolorerBarres, 300);
}
function onFaceChosen(e) { return avecFichiers(e, ([file]) => photoChoisie('my-name-card', file)); }

// Photo de la personne qui a la tablette : écrite sur ses fiches (role 'tablette') par un responsable.
function renderTabletFace() {
  const face = photoEnAttente.has('family-name-card') ? photoEnAttente.get('family-name-card').face
    : tabletMembers.map((m) => m.face).find(Boolean) || null;
  $('tablet-face-card').hidden = !amFamilyAdmin() || !tabletMembers.length;
  $('tface-img').hidden = !face;
  if (face) $('tface-img').src = face;
  $('tface-empty').hidden = !!face;
  if (!face && !$('tface-apercu').hidden) fonduDepuis($('tface-vide'), performance.now()); // photo retirée : le rond vide arrive en fondu
  $('tface-apercu').hidden = !face;
  if (face) $('tface-apercu').src = face;
  $('tface-remove').hidden = !face;
  montrerAttente('tface-attente', 'family-name-card');
  habillerBientot(); // son visage sur les cartes de l'accueil
}

async function saveTabletFace(face) {
  const batch = writeBatch(db);
  tabletMembers.forEach((m) => batch.update(doc(db, 'families', session.fid, 'members', m.id), { face }));
  await ecrireReglage(batch.commit());
}

function onTabletFaceChosen(e) { return avecFichiers(e, ([file]) => photoChoisie('family-name-card', file)); }

// Changer une photo : « Appareil photo », « Galerie » et la croix sont dans la fenêtre du réglage (29/12 ; avant, une
// deuxième fenêtre les proposait). Ouverts dans le toucher même, sinon le navigateur refuse.
for (const prefixe of ['face', 'tface']) {
  $(`${prefixe}-galerie`).addEventListener('click', () => ouvrirSelecteur(`in-${prefixe}-gallery`));
  // Vérifié avant d'ouvrir, comme « Envoyer une photo » (04/12).
  $(`${prefixe}-camera`).addEventListener('click', () => ouvrirAppareilVerifie({ id: `in-${prefixe}-camera`, usage: 'photo' }));
}
// La croix de la photo : elle disparaît de l'aperçu, « Annuler » la rend ;
// seul « Enregistrer » la retire vraiment. Sans photo enregistrée, il n'y a rien à retirer : l'essai est oublié.
function photoVide(prefixe, champ) {
  $(`${prefixe}-vide`).textContent = [...$(champ).value.trim()][0]?.toUpperCase() || '';
  $(`${prefixe}-vide`).parentElement.classList.toggle('sans-coeur', enDeuil());
}
for (const [prefixe, carte, champ, enregistree] of [['face', 'my-name-card', 'my-name', () => myFace], ['tface', 'family-name-card', 'family-name', () => photoTablette()]]) {
  const oublier = () => { photoEnAttente.delete(carte); renderFace(); renderTabletFace(); };
  $(`${prefixe}-remove`).addEventListener('click', () => {
    if (enregistree()) mettreEnAttente(carte, null); else oublier();
    $(`${prefixe}-galerie`).focus({ preventScroll: true });
  });
  $(champ).addEventListener('input', () => photoVide(prefixe, champ));
}
const photoTablette = () => tabletMembers.map((m) => m.face).find(Boolean) || null;
// La photo touchée s'ouvre en grand, dans la visionneuse des photos (Tanguy, 14/12) ; « Modifier » reste là pour la
// changer. Sans photo, le rond vide ouvre la fenêtre du réglage, comme toute la ligne.
$('tface-img').addEventListener('click', (e) => { e.stopPropagation(); ouvrirPortrait($('tface-img').src, session.family.name); });
$('in-tface-camera').addEventListener('change', onTabletFaceChosen);
$('in-tface-gallery').addEventListener('change', onTabletFaceChosen);

$('face-img').addEventListener('click', (e) => { e.stopPropagation(); ouvrirPortrait($('face-img').src, session.member.name); });
$('in-face-camera').addEventListener('change', onFaceChosen);
$('in-face-gallery').addEventListener('change', onFaceChosen);
// Choisir une photo depuis une page entière : la fenêtre se ferme dans le même toucher qui ouvre l'appareil photo ou la
// galerie (sinon le navigateur refuse de les ouvrir). Dans Réglages, les deux boutons sont déjà dans la fenêtre.
async function menuPhoto(titre, prefixe) {
  const choix = await choisirPhoto(titre);
  if (choix === 'gallery') ouvrirSelecteur(`in-${prefixe}-gallery`);
  // Vérifié avant d'ouvrir, comme « Envoyer une photo » (04/12).
  else if (choix === 'camera') await ouvrirAppareilVerifie({ id: `in-${prefixe}-camera`, usage: 'photo' });
}
// Le Profil s'ouvre sous le doigt : le 2e appui d'un double appui n'y touche rien (sinon « Galerie » s'ouvrait).
// Depuis le 29/12, une fenêtre montre d'abord à quoi elle sert ; « Choisir ma photo » ouvre le Profil et sa fenêtre
// « Photo et prénom », où sont « Appareil photo » et « Galerie ».
$('face-nudge').addEventListener('click', async () => {
  const ouverte = session;
  const nom = nomDuProche() || 'Votre proche';
  const oui = await fenetreChamp('Ajoutez votre photo', `${nom} vous reconnaîtra tout de suite.`, null, [
    { label: 'Choisir ma photo', value: true, cls: 'primary' },
    { label: 'Plus tard', value: false, cls: 'link' },
  ], 'user', { scene: scenePhoto() });
  if (!oui || session !== ouverte) return;
  document.documentElement.classList.add('sans-appui');
  setTimeout(() => document.documentElement.classList.remove('sans-appui'), 400);
  ouvrirReglages('profil');
  openSetting($('my-name-card'));
});

// ---------- Nettoyage : rester dans le quota gratuit de Firebase ----------
// On garde les dernières photos et vidéos ; au-delà, les plus anciennes (plus de 7 jours) sont effacées.
// Environ 0,5 Mo par photo et 7 Mo au plus par vidéo. Tanguy, 17/12 : l'appli garde bien plus que la tablette (qui
// n'a que ses 60 derniers envois) : 1 000 envois de photos et 150 vidéos, ≈ 1,5 à 3,5 Go par famille au plus
// (quelques centimes par mois ; plafonds du serveur au-dessus : functions/quota.js).
// Depuis le téléphone d'un responsable seulement : lui seul efface l'envoi d'un autre (règles 2, R4).

const KEEP = { photo: 1000, video: 150 };
const WEEK = 7 * 86_400_000;

async function pruneOld(type, de = session?.fid) {
  // Autre famille ouverte depuis l'envoi : le ménage de la sienne attendra le prochain (01/01).
  if (!KEEP[type] || de !== session?.fid || !amFamilyAdmin()) return;
  try {
    const posts = collection(db, 'families', de, 'posts');
    const count = (await getCountFromServer(query(posts, where('type', '==', type)))).data().count;
    const excess = count - KEEP[type];
    if (excess <= 0) return;
    const oldest = await getDocs(query(posts, where('type', '==', type), orderBy('createdAt', 'asc'), limit(Math.min(excess, 20))));
    for (const d of oldest.docs) {
      const post = { id: d.id, ...d.data() };
      if (!post.createdAt || Date.now() - toDate(post.createdAt).getTime() < WEEK) break;
      if (session?.fid !== de) return;
      await removePost(post, de);
    }
  } catch (err) {
    console.warn('Nettoyage des anciens envois impossible', err);
  }
}

// ---------- Réglages ----------

function inviteLink(famille = session.family) {
  return `${APP_URL}/?code=${formatCode(famille.code)}&pour=${encodeURIComponent(famille.name)}`;
}

let qrLoading = null;
function loadQr() {
  qrLoading = qrLoading || new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'vendor/qrcode.js';
    script.onload = resolve;
    // Pas chargé (réseau coupé) : on réessaiera à la prochaine ouverture, au lieu de garder l'échec pour toujours.
    script.onerror = (e) => { qrLoading = null; script.remove(); reject(e); };
    document.head.append(script);
  });
  return qrLoading;
}
// « Inviter » s'ouvrait après un petit temps la première fois : le QR code attendait vendor/qrcode.js (Tanguy, 05/12).
// Chargé en fond une fois l'accueil à l'écran, quand le téléphone n'a rien d'autre à faire : la page s'ouvre prête.
function prechargerQr() {
  const charger = () => loadQr().catch(() => { /* réessayé à l'ouverture d'Inviter */ });
  if (window.requestIdleCallback) requestIdleCallback(charger, { timeout: 3000 });
  else setTimeout(charger, 1500);
}

// Réglages > Ce téléphone : deux interrupteurs, notifications et (app Android) arrière-plan.
// Le site ne peut pas couper ces réglages d'Android : un interrupteur allumé le reste.
async function renderPhoneCard() {
  if (!session) return;
  const nom = session.family.name;
  const push = $('phone-push');
  push.checked = pushAllowed();
  push.disabled = false;
  if (nativeNotificationsOff()) {
    $('phone-push-text').textContent = 'Bloquées pour Papote sur ce téléphone. Touchez ici pour les autoriser.';
    push.disabled = true;
  } else if (sonnerieAVerifier()) {
    // Autorisées pour le navigateur, mais Android peut les bloquer pour l'appli installée sans que la page le voie
    // (Tanguy, 11/12) : on ne promet rien tant qu'un essai n'a pas été reçu et touché sur ce téléphone.
    $('phone-push-text').textContent = 'Pas encore vérifié sur ce téléphone.';
  } else if (pushAllowed()) {
    // App Android ou app iPhone : elles disent elles-mêmes si leurs notifications sont coupées. Navigateur : essai réussi.
    const verifie = !inIosApp() && !inNativeApp() ? 'Vérifié : ' : '';
    $('phone-push-text').textContent = isIos()
      ? `${verifie}${verifie ? 'une' : 'Une'} notification vous prévient quand ${nom} appelle. Gardez le son du téléphone allumé.`
      : `${verifie}${verifie ? 'votre' : 'Votre'} téléphone sonne quand ${nom} appelle.`;
  }
  else if (pushRefused()) {
    // Non autorisées : la ligne reste touchable, elle ouvre la marche à suivre pour ce téléphone et ce navigateur.
    // Une ligne courte et un « Comment faire ? » qui se voit touchable (Tanguy, 21/12 : « limite un truc cliquable »).
    const lien = document.createElement('span');
    lien.className = 'rg-lien';
    lien.textContent = 'Comment faire ?';
    $('phone-push-text').replaceChildren('Non autorisées. ', lien);
  } else if (!await pushSupported()) {
    $('phone-push-text').textContent = iphoneSansNotifs()
      ? `Votre iPhone est trop ancien pour sonner quand ${nom} appelle. Mettez-le à jour si c'est possible (Réglages, Général, Mise à jour logicielle).`
      : isIos()
      ? `Pour que votre iPhone sonne quand ${nom} appelle, installez Papote sur l'écran d'accueil.`
      : `Pour que votre téléphone sonne quand ${nom} appelle, ouvrez Papote dans Chrome.`;
    push.disabled = true;
  } else $('phone-push-text').textContent = `Pour que votre téléphone sonne quand ${nom} appelle.`;
  // L'app Android dit (?pause=1 ou 0) si Android peut encore la mettre en pause.
  let pause = null;
  try { pause = sessionStorage.getItem('papote.pause'); } catch (e) { /* rien */ }
  // Seulement dans l'app Android elle-même : Chrome partage le jeton natif avec elle, et le lien
  // papote:// y ouvrirait le Play Store.
  let ouvertParApp = false;
  try { ouvertParApp = sessionStorage.getItem('papote.app') === '1'; } catch (e) { /* rien */ }
  $('phone-pause').hidden = !ouvertParApp;
  $('phone-pause-toggle').checked = pause === '0';
  // Déjà réglé, ou impossible d'ici : l'interrupteur reste bleu mais grisé, on voit qu'il ne sert à rien de le
  // toucher (Tanguy, 05/12) ; le toucher dit quand même pourquoi (voir plus bas).
  $('phone-pause-toggle').classList.toggle('fige', pause === '0');
  push.classList.toggle('fige', push.checked);
  $('phone-pause-text').textContent = pause === '0'
    ? `Votre téléphone sonne à chaque appel ${deOuD(nom)}${nom}.`
    : `Pour que votre téléphone sonne à chaque appel ${deOuD(nom)}${nom}.`;
  renderEssaiSonnerie();
}

// « Tester la sonnerie » (Tanguy, 11/12) : le serveur envoie une notification d'essai à CE téléphone seulement
// (functions/sonnerie-essai.js) ; touchée, elle rouvre l'appli avec ?sonnerie=ok (web/sw.js) et la carte dit « Vérifié ».
// Rien de touché en 25 s : où rallumer les notifications de l'appli.
const essai = { etat: 'repos', message: '', minuterie: null };
const ESSAI_ATTENTE_MS = 25_000;
function renderEssaiSonnerie() {
  const montrer = !!session && sonnerieAVerifier();
  $('phone-essai').hidden = !montrer;
  if (!montrer) {
    clearTimeout(essai.minuterie);
    essai.etat = 'repos';
    return;
  }
  const rien = isIos()
    ? 'Rien reçu ? Ouvrez les Réglages de l\'iPhone, Notifications, Papote, et autorisez-les. Puis touchez Réessayer.'
    : 'Rien reçu ? Ouvrez les Réglages du téléphone, Applications, Papote, Notifications, et autorisez-les. Puis touchez Réessayer.';
  const textes = { envoi: 'Envoi de l\'essai…', attente: 'Une notification arrive. Touchez-la.', rien, erreur: essai.message };
  const aide = $('phone-essai-aide');
  aide.textContent = textes[essai.etat] || '';
  aide.hidden = !aide.textContent;
  const btn = $('phone-essai-btn');
  btn.textContent = essai.etat === 'repos' ? 'Tester la sonnerie' : 'Réessayer';
  btn.disabled = essai.etat === 'envoi';
  btn.toggleAttribute('aria-busy', essai.etat === 'envoi');
}
const demanderEssai = (jeton) => httpsCallable(getFunctions(getApp(), 'europe-west1'), 'essaiSonnerie', { timeout: 20000 })({ fid: session.fid, jeton })
  .then((r) => r.data || {});
$('phone-essai-btn').addEventListener('click', () => lancerEssai());
async function lancerEssai() {
  if (essai.etat === 'envoi' || !session) return;
  clearTimeout(essai.minuterie);
  essai.etat = 'envoi';
  renderEssaiSonnerie();
  const ouverte = session;
  let r;
  try {
    const jeton = await jetonCeTelephone();
    // Pas de jeton : le téléphone n'accepte pas les notifications de Papote.
    if (!jeton) r = { ok: false, raison: 'rien' };
    else {
      r = await demanderEssai(jeton);
      // Jeton pas encore rangé avec le compte (premier lancement) : on le range, puis un seul nouvel essai.
      if (!r.ok && r.raison === 'inconnu' && await enablePush(fidsDuCompte(), session.uid)) r = await demanderEssai(jeton);
    }
  } catch (e) {
    console.warn('Essai de sonnerie', e);
    r = { ok: false, raison: 'reseau' };
  }
  if (session !== ouverte && essai.etat === 'envoi') { essai.etat = 'repos'; if (session) renderEssaiSonnerie(); }
  if (session !== ouverte || essai.etat !== 'envoi') return;
  if (r.ok) {
    essai.etat = 'attente';
    essai.minuterie = setTimeout(() => {
      if (essai.etat === 'attente') { essai.etat = 'rien'; renderEssaiSonnerie(); }
    }, ESSAI_ATTENTE_MS);
  } else if (['rien', 'inconnu', 'refuse'].includes(r.raison)) essai.etat = 'rien'; // jeton refusé par Google : pareil
  else {
    essai.etat = 'erreur';
    essai.message = r.raison === 'trop-tot'
      ? 'Un essai vient de partir. Attendez quelques secondes, puis touchez Réessayer.'
      : 'L\'essai n\'a pas pu partir. Vérifiez la connexion, puis touchez Réessayer.';
  }
  renderEssaiSonnerie();
}
// Notification d'essai touchée (?sonnerie=ok, à l'ouverture ou appli déjà ouverte).
function sonnerieConfirmee() {
  noterSonnerieVerifiee();
  clearTimeout(essai.minuterie);
  essai.etat = 'repos';
  if (!session) return;
  renderPhoneCard();
  toast(`C'est bon : ce téléphone reçoit les appels ${deOuD(session.family.name)}${session.family.name}. Gardez le son allumé.`);
}
// Chaque toucher sur ces lignes a un effet visible (Tanguy 17/11 : allumées, elles semblaient ne rien faire) :
// la demande d'autorisation si elle est possible, sinon une phrase qui dit pourquoi et où le régler.
$('phone-push').closest('.toggle-row').addEventListener('click', (e) => {
  e.preventDefault();
  const push = $('phone-push');
  push.checked = pushAllowed();
  // Appli Android aux notifications bloquées : la ligne ouvre leur réglage dans Android (lien intent, voir
  // telephone/ReglageNotifs), une seule fois pendant qu'il s'ouvre (avant le 23/12, c'était une carte de l'accueil).
  if (nativeNotificationsOff()) {
    if (Date.now() - (ouvrirReglageNotifs.le || 0) < 3000) return;
    ouvrirReglageNotifs.le = Date.now();
    ouvrirReglageNotifs();
  } else if (!pushAllowed() && pushRefused()) fenetreEtapes(fenetreNotifs(session.family.name));
  else if (push.disabled) toast($('phone-push-text').textContent);
  else if (sonnerieAVerifier()) $('phone-essai-btn').click(); // « Pas encore vérifié » : le toucher lance l'essai (11/12)
  else if (pushAllowed()) toast('Pour couper les notifications, passez par les réglages du téléphone.');
  else activerNotifications();
});
function ouvrirReglageNotifs() { location.href = 'intent://notifications#Intent;scheme=papote;package=fr.mapapote.famille;end'; }
$('phone-pause').addEventListener('click', (e) => {
  e.preventDefault();
  let pause = null;
  try { pause = sessionStorage.getItem('papote.pause'); } catch (err) { /* rien */ }
  $('phone-pause-toggle').checked = pause === '0';
  if (pause === '0') toast("C'est déjà réglé : votre téléphone sonne à chaque appel.");
  else ouvrirReglagePause('reglages');
});

// « Petits rappels » (Tanguy, 20/11) : « Mamie Emma n'a rien reçu depuis 7 jours (2 jours avant le 14/12) », à un seul proche par jour, à tour de rôle (08-09/12),
// et depuis le 16/12 « Un petit coucou pour Mamie Emma ? » au proche qui n'a rien envoyé depuis 14 jours (serveur,
// relances-photos.js). Allumé au départ ; coupé, c'est noté dans ma fiche privée de cette famille (private/push,
// lisible de moi seul), là où le serveur lit déjà mes jetons de notification.
const prefsPush = () => doc(db, 'families', session.fid, 'members', session.uid, 'private', 'push');
async function renderRappelsPhotos() {
  const row = $('rappels-photos-row');
  row.hidden = !session || session.member?.role !== 'famille';
  if (row.hidden) return;
  let actif = true;
  const ouverte = session;
  try { actif = (await getDoc(prefsPush())).data()?.rappelsPhotos !== false; } catch (e) { /* hors ligne : allumé par défaut */ }
  if (session !== ouverte || !session) return; // déconnecté pendant la lecture (sans réseau, elle traîne)
  $('rappels-photos').checked = actif;
  $('rappels-photos-text').textContent = actif
    ? `Pour penser à envoyer à ${session.family.nomAChoisir ? 'votre proche' : session.family.name}`
    : 'Coupés';
}
// Couper demande d'abord une confirmation, rallumer non (Tanguy, 14/12, comme la lecture à voix haute) : « Annuler »
// ou la croix remet l'interrupteur allumé, rien n'est écrit.
$('rappels-photos').addEventListener('change', async () => {
  const el = $('rappels-photos');
  const actif = el.checked;
  const ecrire = (dire) => ecrireReglage(setDoc(prefsPush(), { rappelsPhotos: actif, majLe: serverTimestamp() }, { merge: true }), dire);
  if (!actif) {
    const qui = session.family.nomAChoisir ? 'votre proche' : session.family.name;
    await couper(el, `Couper ces rappels ? Papote ne vous préviendra plus quand ${qui} n'a rien reçu depuis 7 jours, ni quand vous n'avez rien envoyé depuis 14 jours.`,
      async () => reponseReglage(await ecrire(false), 'Rappels d\'envoi coupés'));
    renderRappelsPhotos();
    return;
  }
  if (await enregistrerOuReessayer(() => ecrire(true))) {
    toast('Rappels d\'envoi activés');
  } else $('rappels-photos').checked = !actif;
  renderRappelsPhotos();
});

async function renderSettings() {
  renderPhoneCard();
  renderRappelsPhotos();
  $('settings-code').textContent = formatCode(session.family.code);
  // QR code du lien d'invitation : l'appareil photo du téléphone ouvre l'app avec le code déjà rempli.
  try {
    await loadQr();
    const qr = window.qrcode(0, 'M');
    qr.addData(inviteLink());
    qr.make();
    $('invite-qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch (err) {
    console.error(err);
    const mot = Object.assign(document.createElement('span'), { className: 'muted small', textContent: 'QR code pas chargé' });
    $('invite-qr').replaceChildren(mot, boutonReessayer((b) => { b.disabled = true; renderSettings(); }));
  }
}

$('btn-share').addEventListener('click', async () => {
  const text = `${enDeuil() ? 'Rejoins la famille sur Papote pour retrouver les photos et les messages' : `Rejoins la famille sur Papote pour envoyer des photos à ${session.family.name} !`} Code famille : ${formatCode(session.family.code)}`;
  const url = inviteLink();
  let partage = !!navigator.share;
  if (partage) {
    // Fermé par la personne (AbortError) : rien à dire. Tout autre échec (page ouverte dans Messenger, Instagram… où
    // le partage existe mais ne s'ouvre pas) : avant, le toucher restait sans effet ; maintenant le lien est copié.
    try { await navigator.share({ title: 'Papote', text, url }); } catch (e) { if (e && e.name !== 'AbortError') partage = false; }
  }
  if (!partage) {
    // Presse-papiers refusé (navigateur ancien, permission) : le lien s'affiche, à copier à la main.
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      fenetreFaite('Lien copié', 'Collez-le dans un SMS ou un e-mail.');
    } catch (e) {
      notice(`Envoyez ce lien par SMS ou par e-mail : ${url}`);
    }
  }
});

// « Supprimer mon compte » (exigé par Apple et Google Play ; décision de Tanguy du 05/12) : le compte est effacé et le
// proche quitte toutes ses familles ; ses photos et messages déjà envoyés restent dans l'album de la tablette. Le
// serveur refuse s'il paie un abonnement en cours (supprimerMonCompte, functions/suppression-compte.js) et dit quoi faire.
// Aussi sous « Se déconnecter » sur les pages d'avant la famille (Vos informations, Rejoindre, Demande envoyée) : un
// compte sans famille doit pouvoir se supprimer (Apple 5.1.1(v), relecture du 05/12).
let suppressionEnCours = false;
// Ce que le téléphone sait déjà (la famille ouverte) et qui empêche de supprimer le compte : mêmes règles et mêmes
// phrases que le serveur (functions/suppression-compte.js, refus). Le bouton est alors grisé dès le départ et le
// toucher dit pourquoi, tout de suite (Tanguy, 09/12 : avant, le bouton avait l'air normal, puis Papote repassait
// par son écran de chargement avant d'afficher le refus). Le serveur reste le juge pour le reste (autres familles,
// commande en cours).
function pourquoiPasSupprimer() {
  const f = session?.family;
  const abo = f?.abonnement;
  if (!f || !abo) return '';
  const nom = f.nomAChoisir || !f.name ? '' : ` ${deOuD(f.name)}${f.name}`;
  const enCours = ['actif', 'impaye', 'suspendu'].includes(abo.statut);
  const fin = abo.resiliationLe && abo.statut !== 'suspendu' ? abo.resiliationLe : null;
  const paie = !!myEmail() && String(f.proprietaireEmail || '').trim().toLowerCase() === myEmail();
  if (paie && enCours) {
    return fin
      ? `Votre abonnement${nom} est résilié et s'arrête le ${avec1er(toDate(fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))}. Vous pourrez supprimer votre compte à partir de ce jour-là.`
      : `Vous payez l'abonnement${nom}. Résiliez-le d'abord dans « Abonnement », puis supprimez votre compte.`;
  }
  if (!estResponsable(session.uid)) return '';
  if (enCours && !fin) {
    return `Vous êtes responsable de la famille${nom}, et son abonnement est en cours. Résiliez-le d'abord dans « Abonnement », ou demandez à un autre responsable de vous retirer ce rôle. Ensuite, supprimez votre compte.`;
  }
  const proches = allMembers.filter((m) => m.role !== 'tablette' && m.id !== session.uid && (!m.status || m.status === 'active'));
  if (proches.length && !proches.some((m) => estResponsable(m.id))) {
    return `Vous êtes le seul responsable de la famille${nom}.\nNommez d'abord un autre responsable.\n1. Ouvrez Réglages, puis « La famille ».\n2. Touchez un proche, puis « Rendre responsable ».\n3. Revenez supprimer votre compte.`;
  }
  return '';
}
// Grisé, mais toujours un bouton qu'on touche : le toucher explique (règle du 09/12, « on grise avec une explication »).
function majSupprimerCompte() {
  const grise = !!pourquoiPasSupprimer();
  document.querySelectorAll('#btn-supprimer-compte, [data-action=supprimer-compte]').forEach((b) => b.classList.toggle('grise-explique', grise));
}
async function supprimerMonCompte() {
  if (suppressionEnCours) return;
  suppressionEnCours = true;
  try {
    const raison = pourquoiPasSupprimer();
    // Un titre court, puis la raison en texte normal : trois phrases en gras, c'était un pavé (31/12).
    if (raison) { await notice(`Pas encore possible.\n${raison}`); return; }
    // Ses envois : gardés par la famille (Tanguy, 05/12), sauf si la personne coche la case (28/12 : une seule fenêtre,
    // qui parle d'abord du compte ; Apple exige de pouvoir effacer ce qu'on a partagé). Sans famille, pas de case.
    // L'attente (jusqu'à 2 minutes), l'échec avec « Réessayer » et « Votre compte est supprimé » restent dans cette
    // fenêtre (Tanguy, 29/12) ; la page derrière ne change qu'une fois le compte supprimé.
    await demanderSuppression(!!session?.fid || myFamilies.length > 0, effacerCompte);
  } finally {
    suppressionEnCours = false;
  }
}
async function effacerCompte(effacerEnvois) {
  const uid = session?.uid || authUser?.uid;
  const fids = [...new Set([...myFamilies.map((f) => f.fid), session?.fid].filter(Boolean))];
  let r = null;
  try {
    r = (await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'supprimerMonCompte', { timeout: effacerEnvois ? 120000 : 30000 })({ effacerEnvois })).data || {};
  } catch (e) {
    // Réponse perdue ou trop longue : le compte est peut-être déjà supprimé. Le serveur le dit (25/12).
    const parti = await authUser?.reload?.().then(() => false, (err) => /user-not-found|user-token-expired|user-disabled/.test(err?.code || ''));
    if (!parti) throw new Rate('Votre compte n\'a pas pu être supprimé', VERIFIER_RESEAU);
    r = {};
  }
  if (r.refus) throw new Rate('Votre compte n\'est pas supprimé', r.refus, { reessayer: false });
  stopSession();
  // Compte supprimé : ses envois pas encore partis ne partiront plus. Sans attendre : la mémoire du téléphone ne
  // retient jamais la suite.
  mesEnvoisGardes(uid).then((l) => l.forEach((item) => outbox('readwrite', (store) => store.delete(item.id)).catch(() => {})));
  clearTimeout(toast.timer);
  $('toast').hidden = true;
  show('loading');
  await forgetThisPhone(fids, uid, 800);
  try { await logOut(); } catch (e) { /* compte déjà effacé : la session locale part quand même */ }
  myFamilies = [];
  oublierCompte();
  menageEnCours = viderCacheLocal().then(() => true, () => true);
  showLogin(false);
  return ['Votre compte est supprimé'];
}
$('btn-supprimer-compte').addEventListener('click', supprimerMonCompte);
// « Vos données » : une page à part, « Supprimer mon compte » tout en bas (Tanguy, 23/12).
$('btn-donnees').addEventListener('click', () => { if ($('view-donnees').hidden) openPage('donnees'); });
$('btn-donnees-aide').addEventListener('click', () => ouvrirOnglet('support'));
document.querySelectorAll('[data-action=supprimer-compte]').forEach((btn) => btn.addEventListener('click', supprimerMonCompte));

$('btn-leave').addEventListener('click', async () => {
  const { fid, uid } = session;
  // Le départ d'abord, la session s'arrête après le oui du serveur (24/12 : sans réseau, l'appli restait figée sur « Mon
  // profil », plus rien ne répondait). departVoulu : l'écoute des membres voit la fiche partir au même instant.
  const parti = await questionFaire(`Quitter la famille ${deOuD(session.family.name)}${session.family.name} ? Il faudra une nouvelle invitation pour revenir.`, () => {
    departVoulu = fid;
    return enregistrerIci(async () => { await leaveFamily(fid, uid); }, 'Vous êtes toujours dans la famille');
  });
  if (!parti) return;
  await finirDepart(fid);
});

// ---------- Appel vidéo ----------

let currentCall = null;

// ---------- Appel dans l'app Android ----------
// Dans Chrome (l'app Android ouvre l'app famille dans Chrome), Android coupe le micro et la caméra
// dès qu'on passe à une autre app. L'app Android a donc son propre écran d'appel (AppelEnCours,
// telephone/) : cette même page dans une WebView, avec la notification « Appel en cours » qui garde
// micro et caméra en arrière-plan, comme WhatsApp.
// - Dans cette WebView (window.PapoteNatif) : la page dit à l'app où en est l'appel.
// - Dans Chrome ouvert par l'app : « Répondre » et « Appel vidéo » passent la main à cet écran,
//   connecté au même compte par un jeton du serveur (jetonAppelNatif). Sans jeton, l'appel reste ici.
function etatNatif(etat, video) {
  if (!window.PapoteNatif) return;
  try { window.PapoteNatif.etat(etat, (session && session.family && session.family.name) || '', !!video); } catch (e) { /* rien */ }
}
function finNatif() {
  if (!window.PapoteNatif) return;
  try { window.PapoteNatif.fin(); } catch (e) { /* rien */ }
}
// Bouton « Raccrocher » de la notification de l'app.
window.papoteRaccrocher = () => {
  hangupCall();
  leaveCallScreen();
};

function ouvertParAppAndroid() {
  if (window.PapoteNatif) return false;
  try { return sessionStorage.getItem('papote.app') === '1'; } catch (e) { return false; }
}
let jetonNatif = null; // { connexion, le } : valable 1 h, redemandé toutes les 50 min
async function chargerJetonNatif() {
  if (!ouvertParAppAndroid() || !session) return;
  try {
    const r = await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'jetonAppelNatif')({});
    jetonNatif = r.data && r.data.connexion ? { connexion: r.data.connexion, le: Date.now() } : null;
  } catch (err) {
    console.warn('Jeton de l\'écran d\'appel de l\'app Android', err);
    jetonNatif = null;
  }
}
setInterval(chargerJetonNatif, 50 * 60_000);
/** Passe l'appel à l'écran d'appel de l'app Android ; false s'il doit rester dans cette page. */
function appelDansApp(chemin) {
  if (!ouvertParAppAndroid() || !jetonNatif || Date.now() - jetonNatif.le > 55 * 60_000) return false;
  location.href = `intent://appel?u=${encodeURIComponent(chemin)}&connexion=${encodeURIComponent(jetonNatif.connexion)}${cleApp() ? `&cle=${encodeURIComponent(cleApp())}` : ''}`
    + '#Intent;scheme=papote;package=fr.mapapote.famille;end';
  return true;
}

const CALL_MESSAGES = {
  // La tablette n'a pas encore dit « je sonne » (ap23, 18/12) : pas de tonalité, pas de « Ça sonne… » mensonger.
  appel: () => `Appel vers ${session?.family?.name || 'la tablette'}…`,
  ringing: () => 'Ça sonne…', // le nom est déjà écrit en grand juste au-dessus
  accepted: () => 'Connexion…',
  connected: () => '',
  // Liaison perdue en cours d'appel (réseau qui change ou qui coupe) : elle se refait toute seule (appel.js).
  reconnecting: () => 'Reconnexion…',
};
const END_MESSAGES = {
  ended: 'Appel terminé',
  // Jamais « refusé » (règle de Tanguy) : le nom est écrit juste au-dessus, la phrase le continue.
  declined: 'Ne peut pas répondre pour le moment',
  missed: 'Pas de réponse',
  failed: 'La connexion vidéo a échoué',
};

// La tablette dit « je sonne » (appel.sonneA) depuis l’APK 2.99.142 (ap23, 18/12). Avant, elle ne le dit jamais :
// attendre sa réponse arrêterait tous les appels. Numéro à ajuster si l'APK sort sous un autre numéro.
const TABLETTE_SONNE_DES = [2, 99, 142];
// La version est sur la fiche principale de la tablette, pas sur celle de son compte des appels : on prend toutes les
// fiches « tablette » qui portent une version.
const tabletteDitSonne = () => tablettesDepuis(TABLETTE_SONNE_DES);
// La page « Loisirs » (défi, jeux, journal, météo, quiz) est sur la tablette depuis l'APK 2.99.149 ; avant : « Jeux ».
const TABLETTE_LOISIRS_DES = [2, 99, 149];
const tabletteALoisirs = () => tablettesDepuis(TABLETTE_LOISIRS_DES);
function tablettesDepuis(seuil) {
  // Toutes les tablettes de la famille doivent savoir le faire (une ancienne qui sonnerait serait coupée à tort).
  const versions = tabletMembers.filter((m) => m.appVersion);
  return versions.length > 0 && versions.every((m) => {
    const v = String(m.appVersion || '').split('.').map((n) => parseInt(n, 10));
    if (!m.appVersion || v.some(Number.isNaN)) return false;
    for (let i = 0; i < seuil.length; i++) {
      const a = v[i] || 0;
      if (a !== seuil[i]) return a > seuil[i];
    }
    return true;
  });
}
// Question à propos d'un appel (« Appeler ? », « Rappeler ? », « Lui laisser un message vidéo ? »…) : si Mamie appelle
// pendant qu'elle est ouverte, elle se ferme (réponse : non). On va se parler, elle n'a plus de sens après.
let questionAppelOuverte = false;
async function questionAppel(...question) {
  questionAppelOuverte = true;
  try { return await askConfirm(...question); } finally { questionAppelOuverte = false; setTimeout(sosSuivre, 0); }
}
// « Appel terminé », « Pas de réponse »… : l'écran de fin, sans bouton, se ferme tout seul. Un nouvel appel qui arrive
// avant prend la place tout de suite : sinon il s'affichait sans « Raccrocher », ou l'écran se fermait en plein appel.
let finEcran = 0;
function apresFin(delai, suite) {
  clearTimeout(finEcran);
  finEcran = setTimeout(suite, delai);
}
// On passe à une autre famille : une question d'appel ou de SOS encore ouverte ne vaut plus rien. « Appeler », touché
// ensuite, appelait l'autre, et la notification touchée n'ouvrait rien (01/01).
function fermerQuestionsAppel() {
  cederAppel?.();
  if (!questionAppelOuverte && !rappelOuvert && !sosFen && !sansReseauOuverte) return;
  questionAppelOuverte = false;
  fermerFenetre();
}
function quitterFin() {
  clearTimeout(finEcran);
  if (!$('call').hidden && $('call-hangup').hidden && !currentCall) leaveCallScreen();
}
async function tabletteInjoignable() {
  stopTonalite();
  leaveCallScreen();
  tuileLibre();
  if (session && sansInternet()) { appelConfirme = true; appelSansReseau(); return; } // c'est ce téléphone, pas la tablette
  sosSuivre();
  if (sosFen) return; // elle a appuyé sur SOS : sa fenêtre propose déjà « Rappeler »
  const nom = session?.family?.name || '';
  const reessayer = await questionAppel(`La tablette ${deOuD(nom)}${nom} ne répond pas. Elle n'a peut-être plus de réseau.`, 'Réessayer', 'Fermer');
  if (!reessayer || !session || currentCall || callStarting) return;
  appelConfirme = true; // « Réessayer » vaut confirmation : pas de 2e question « Appeler … en vidéo ? »
  $('tile-call').click();
}

// Appel qui n'a pas pu démarrer (23/12) : « Fermer » ou « Réessayer », qui relance l'appel sans redemander
// « Appeler … en vidéo ? ». Pas attendue par l'appel raté : la fenêtre s'ouvre quand il a fini de se ranger.
async function relancerAppel() {
  const reessayer = await questionAppel('L\'appel n\'a pas pu démarrer. Vérifiez la connexion internet de ce téléphone, puis touchez « Réessayer ».', 'Réessayer', 'Fermer');
  if (!reessayer || !session || currentCall || callStarting) return;
  appelConfirme = true;
  $('tile-call').click();
}

// On se parlait, et le réseau a coupé pour de bon : « Rappeler » tout de suite, au lieu de l'accueil sans un mot
// (Tanguy, 31/12). video : l'appel avait été lancé en vidéo ; sinon Mamie appelait, on la rappelle comme pour un SOS.
async function appelCoupe(video) {
  if (!session || currentCall || callStarting) return;
  leaveCallScreen({ garderNatif: true }); // appli Android : son écran d'appel reste le temps de la question
  if (!$('incoming').hidden) { finNatif(); return; } // Mamie rappelle déjà
  sosSuivre();
  if (sosFen) { finNatif(); return; } // elle a appuyé sur SOS : sa fenêtre propose déjà « Rappeler »
  const rappeler = await questionAppel(`L'appel avec ${session.family.name} a été coupé.${sansInternet() ? ' Il n\'y a plus de réseau sur ce téléphone.' : ''}`, 'Rappeler', 'Fermer');
  if (currentCall || callStarting) return;
  if (!rappeler || !session) { finNatif(); return; }
  await rappelerTablette(video);
}

// Fin d'appel (ou appel qui n'a pas pu se faire) : l'écran crème avec la photo, le nom et la raison,
// sans bouton (il se ferme tout seul), quel que soit l'écran d'avant (vidéo, audio, sonnerie).
function finDAppel(texte) {
  stopTonalite();
  noteAppel = '';
  $('call').classList.remove('audio');
  $('call').classList.add('sonne');
  $('call-hangup').hidden = true;
  setCallStatus(texte);
}

// Forfait internet de la tablette entamé (« regime » de l'appel, écrit par la tablette) : à 70 % puis 88 %
// l'image est réduite, à 95 % l'appel passe sans image. On le dit sous le nom tant qu'aucun autre
// message ne s'affiche.
let noteAppel = '';
const NOTES_REGIME = {
  // Sans pourcentage (04/12) : les paliers de la tablette ont changé (65, 70 et 80 %) et peuvent encore changer.
  // Ils arrivent aussi PENDANT l'appel (la tablette relit son forfait chaque minute) : même phrase, même calme.
  eco: 'Image réduite pour ménager le forfait internet de la tablette.',
  mini: 'Image très réduite pour ménager le forfait internet de la tablette.',
  audio: 'Appel sans image pour ménager le forfait internet de la tablette.',
};
function setCallStatus(text) {
  const t = text || noteAppel;
  $('call-status').textContent = t;
  $('call-status').hidden = !t;
}
function regimeAppel(regime) {
  if (!NOTES_REGIME[regime] || $('call').hidden) return;
  noteAppel = NOTES_REGIME[regime];
  if (regime === 'audio') {
    $('call').classList.add('audio');
    $('call').classList.remove('sonne');
    $('call-video').disabled = true;
    $('call-video').hidden = true;
  }
  setCallStatus('');
}

// Pendant l'appel : plein écran, et l'écran d'appel reste dans le sens où le téléphone est tenu (iPhone et Android :
// plus de verrou à l'horizontale non plus, un Android tenu debout arrivait couché de la même façon). Avant le 03/12 il était tourné d'un quart de tour
// quand le téléphone était debout, et l'image envoyée tournée avec lui : un proche qui gardait son iPhone debout
// arrivait couché sur la tablette (vrai essai du 03/12). Une page ne sait pas comment le téléphone est tenu quand
// l'écran ne tourne pas : on ne devine plus. Ce que le proche voit dans sa petite image est ce que la tablette reçoit.
// Vrai plein écran (barres du téléphone cachées) aussi dans l'app Android (Tanguy, 28/10). En sortant du
// plein écran, Chrome en TWA laissait la barre du haut noire aux icônes foncées : on lui redonne sa
// couleur (theme-color) une fois sorti, et le plein écran ne reste jamais en dehors d'un appel.
function enterCallScreen() {
  const el = document.documentElement;
  if (!el.requestFullscreen || document.fullscreenElement) return;
  el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

function recolorerBarres() {
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const copie = m.cloneNode();
    m.replaceWith(copie);
  });
}
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) {
    // Plein écran de l'appel resté après sa fin (appel fini app en arrière-plan…) : on en sort.
    // Seulement celui de l'appel (toute la page) : le plein écran d'une vidéo (aperçu avant envoi,
    // visionneuse) se fermait sinon aussitôt ouvert (29/10).
    if ($('call').hidden && document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
    return;
  }
  setTimeout(recolorerBarres, 300);
});
// Retour dans l'appli (appareil photo, galerie, autre appli) : la barre du haut reprend sa couleur (Tanguy, 23/11).
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(recolorerBarres, 300); });

// Pendant un appel, l'écran reste allumé : sinon le téléphone se verrouille au bout de 30 s, et
// sur iPhone, l'app mise en veille coupe l'appel. Le verrou tombe tout seul si l'app passe derrière.
let verrouEcran = null;
async function garderEcranAllume() {
  const allume = !$('call').hidden;
  if (verrouEcran?.released) verrouEcran = null;
  try {
    if (allume && !verrouEcran && navigator.wakeLock && document.visibilityState === 'visible') {
      verrouEcran = await navigator.wakeLock.request('screen');
    } else if (!allume && verrouEcran) {
      const v = verrouEcran;
      verrouEcran = null;
      await v.release();
    }
  } catch (e) { verrouEcran = null; }
}
new MutationObserver(garderEcranAllume).observe($('call'), { attributes: true, attributeFilter: ['hidden'] });
document.addEventListener('visibilitychange', garderEcranAllume);
// Retour dans l'appli pendant un appel : un iPhone met parfois en pause l'image et le son reçus quand la page passe
// derrière ; ils repartent d'eux-mêmes au retour (sinon : image figée, plus de son, alors que l'appel continue).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || $('call').hidden) return;
  for (const id of ['call-remote', 'call-local', 'call-audio']) {
    const lecteur = $(id);
    if (lecteur.srcObject && lecteur.paused) lecteur.play().catch(() => {});
  }
});
// Le petit cadre où l'on se voit : Safari laisse en pause un lecteur posé pendant que l'écran d'appel était caché
// (cadre vide pendant tout l'appel, 04/12). À chaque changement de l'écran d'appel (affiché, ça sonne, en ligne,
// audio puis vidéo), il repart s'il est en pause.
new MutationObserver(() => {
  const moi = $('call-local');
  if (!$('call').hidden && moi.srcObject && moi.paused) moi.play().catch(() => {});
}).observe($('call'), { attributes: true, attributeFilter: ['hidden', 'class'] });

// Rien de brusque (01/12) : l'écran d'appel (« ça sonne », « X vous appelle ») arrive en fondu et repart en fondu,
// au lieu de remplacer l'accueil d'un coup. De « X vous appelle » à l'appel lui-même : le fond glisse
// d'une couleur à l'autre et le contenu arrive en fondu (on ne voit jamais l'accueil au travers). L'état de l'app ne change pas : on regarde seulement `hidden`.
{
  const ecrans = [$('call'), $('incoming')];
  let visible = ecrans.some((e) => !e.hidden);
  let couleur = '#fdfaf5';
  let precedent = ecrans.find((e) => !e.hidden) || null;
  const fondu = (e) => { e.classList.remove('entre-doux'); void e.offsetWidth; e.classList.add('entre-doux'); };
  const suivre = new MutationObserver(() => {
    const montre = ecrans.find((e) => !e.hidden);
    if (montre) {
      // Le fondu ne rejoue pas quand l'écran change seulement d'état (ça sonne → en ligne).
      if (!visible) fondu(montre);
      else if (precedent && montre !== precedent && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // « X vous appelle » → l'appel (03/12, balayage fluide.js : l'écran d'appel arrivait d'un coup) : le fond du
        // nouvel écran part de la couleur de l'ancien et son contenu arrive en fondu ; on ne voit jamais l'accueil.
        montre.style.setProperty('--fond-avant', couleur);
        montre.classList.remove('entre-depuis');
        void montre.offsetWidth;
        montre.classList.add('entre-depuis');
        // Retirée après le fondu : elle remplace les animations des enfants (pouls du visage…) pendant qu'elle est là.
        clearTimeout(montre.finDepuis);
        montre.finDepuis = setTimeout(() => montre.classList.remove('entre-depuis'), 300);
      }
      couleur = getComputedStyle(montre).backgroundColor;
    } else if (visible) voileSortie(couleur);
    visible = !!montre;
    precedent = montre || null;
  });
  for (const e of ecrans) suivre.observe(e, { attributes: true, attributeFilter: ['hidden', 'class'] });
}

// Visio avec une tablette sur SIM : toutes les 10 minutes, un petit bandeau discret rappelle au proche
// que l'appel passe par le forfait de la tablette (Tanguy, 28/10). Rien sur la tablette, ni en Wi-Fi.
const FORFAIT_TOUTES_MIN = 10;
let visio = { reseau: null, debut: 0, timer: null, cache: null, deja: 0 };
// Appel oublié (Tanguy, 04/12) : au bout de 15 min quand la tablette est sur sa carte SIM (puis 30, 45… : toutes les 15 min) (environ 7,5 Mo par minute
// au plus sur son forfait de 1 Go), 45 min en Wi-Fi, le proche lit « Toujours là ? ». « Continuer » repart pour la
// même durée ; sans réponse pendant 1 min, l'appel est raccroché (Mamie voit « Appel terminé », comme d'habitude).
const TOUJOURS_LA_MIN = { sim: 15, wifi: 45 };
const TOUJOURS_LA_REPONSE_MS = 60_000;
let questionSuivante = 0;
let veilleAppel = null;
// Lancée dès que l'appel est établi (image de Mamie reçue, ou appel de Mamie décroché) ; une seule par appel.
function veillerAppel() {
  if (veilleAppel) return;
  montrerMicro(true);
  const debut = Date.now();
  questionSuivante = 0;
  veilleAppel = setInterval(() => {
    // Le réseau de la tablette arrive juste après le début : la durée est fixée au premier passage qui le connaît.
    if (!questionSuivante && (visio.reseau || Date.now() - debut > 10_000)) questionSuivante = debut + dureeToujoursLa();
    if (questionSuivante && Date.now() >= questionSuivante) demanderToujoursLa();
  }, 1000);
}
function finVeilleAppel() {
  clearInterval(veilleAppel);
  veilleAppel = null;
  // L'appel finit pendant « Toujours là ? » : la question s'en va avec lui.
  if (toujoursLa) { toujoursLa.fini = true; toujoursLa = null; fermerFenetre(); }
}
let toujoursLa = null; // { sansReponse, fini } pendant que la question est à l'écran
const dureeToujoursLa = () => (window.__papoteToujoursLaMs || (visio.reseau === 'wifi' ? TOUJOURS_LA_MIN.wifi : TOUJOURS_LA_MIN.sim) * 60_000);
async function demanderToujoursLa() {
  if (toujoursLa || $('call').hidden) return;
  const q = toujoursLa = { sansReponse: false, fini: false };
  const nom = (session && session.family && session.family.name) || 'la tablette';
  const delai = setTimeout(() => { if (toujoursLa === q) { q.sansReponse = true; fermerFenetre(); } }, window.__papoteToujoursLaReponseMs || TOUJOURS_LA_REPONSE_MS);
  // « Continuer » est aussi la réponse du retour du téléphone : seul le silence raccroche.
  const raccrocher = await toujoursEnAppel(`Sans réponse d'ici une minute, l'appel avec ${nom} se termine.`);
  clearTimeout(delai);
  if (toujoursLa === q) toujoursLa = null;
  if (q.fini || $('call').hidden) return;
  if (raccrocher || q.sansReponse) { $('call-hangup').click(); return; }
  questionSuivante = Date.now() + dureeToujoursLa();
}
// ap05 : le message reste au milieu de l'écran jusqu'au toucher du proche (« OK » ou n'importe où dessus).
$('call-forfait').addEventListener('click', () => { $('call-forfait').hidden = true; });
function noterReseauAppel(reseau) {
  visio.reseau = reseau;
}
function debutVisio() {
  if (visio.debut) return;
  veillerAppel();
  visio.debut = Date.now();
  visio.timer = setInterval(() => {
    const minutes = Math.floor((Date.now() - visio.debut) / (window.__papoteMinuteAppelMs || 60_000));
    const palier = Math.floor(minutes / FORFAIT_TOUTES_MIN) * FORFAIT_TOUTES_MIN;
    if (visio.reseau !== 'sim' || palier < FORFAIT_TOUTES_MIN || palier <= visio.deja) return;
    visio.deja = palier;
    // ap05 (Tanguy 19/12) : reste jusqu'à ce que le proche le touche (le suivant le remplace 10 minutes plus tard).
    const f = forfaitTablette();
    // Minutes de cet appel pas encore comptées par la tablette (elle écrit sa conso toutes les 20 min, sim.vuLe).
    const vuLe = targetTablet()?.sim?.vuLe ? toDate(targetTablet().sim.vuLe).getTime() : 0;
    const nonComptees = Math.floor((Date.now() - Math.max(visio.debut, vuLe)) / (window.__papoteMinuteAppelMs || 60_000));
    const reste = minutesVisioRestantes(Math.max(0, nonComptees));
    // Dès le début, à chaque appel sur SIM (Tanguy 19/12 : « il faut les aider à gérer leur temps de vidéo »).
    // Forfait inconnu ou déjà reparti (compte pas encore remis à zéro) : sans estimation.
    const sansReste = !f || reste === null || (f.depuis && !f.fin);
    $('call-forfait-texte').textContent = sansReste ? `Déjà ${palier} min d'appel sur le forfait de la tablette.`
      : reste < 10 || f.pourCent >= 80
      ? `Déjà ${palier} min d'appel.\nBientôt l'appel continuera sans image, jusqu'au prochain forfait.`
      : `Déjà ${palier} min d'appel.\nIl reste environ ${dureeMinutes(reste)} ce mois-ci.`;
    $('call-forfait').classList.add('touchable');
    $('call-forfait').hidden = false;
  }, 5_000);
}
function finVisio() {
  finVeilleAppel();
  clearInterval(visio.timer);
  clearTimeout(visio.cache);
  visio = { reseau: null, debut: 0, timer: null, cache: null, deja: 0 };
  $('call-forfait').hidden = true;
}

let fermerAutorisationAppel = null; // fenêtre « Autoriser la caméra » ouverte pendant un appel (« Passer en vidéo »)
function leaveCallScreen({ garderNatif = false } = {}) {
  stopTonalite();
  fermerAutorisationAppel?.();
  fermerAutorisationAppel = null;
  if (!garderNatif) finNatif();
  noteAppel = '';
  finVisio();
  $('call').hidden = true;
  $('call').classList.remove('audio', 'sonne');
  $('call-hangup').hidden = false;
  $('call-video').disabled = false;
  $('call-video').hidden = false;
  $('call-remote').srcObject = null;
  $('call-local').srcObject = null;
  $('call-local').classList.remove('dos');
  $('call-retourner').hidden = true;
  $('call-retourner').setAttribute('aria-label', 'Retourner la caméra');
  montrerMicro(false);
  $('call').classList.remove('force-landscape');
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* rien */ }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

// Caméra et micro déjà autorisés ? Sinon, la demande d'autorisation passe avant le plein écran,
// qui la ferait disparaître en faisant tourner l'écran.
async function cameraAllowed() {
  try {
    const [cam, mic] = await Promise.all(['camera', 'microphone'].map((name) => navigator.permissions.query({ name })));
    return cam.state === 'granted' && mic.state === 'granted';
  } catch (e) {
    return false;
  }
}

// Caméra ou micro pas encore autorisé, ou bloqué (Tanguy, 2/12) : la fenêtre Papote dit lequel, et son bouton
// relance la vraie demande du téléphone pendant le toucher. Elle reste tant que ce n'est pas autorisé.
// Rend le flux, 'repli' (2e bouton), ou null si la personne renonce. Une autre panne est relancée telle quelle.
async function autoriserMedia(err, contraintes, usage, repli = null, garde = null) {
  let manque = err;
  for (;;) {
    const msg = messageMedia(manque.media, usage, undefined, !!manque.telephone);
    // Appli Android : « Ouvrir les réglages de Papote » ouvre la bonne page d'Android ; au retour, on redemande.
    const demander = msg.reglages ? () => reglagesPuis(() => demanderMedia(contraintes, false)) : () => demanderMedia(contraintes, true);
    const r = await fenetreAutoriser(msg, demander, repli, garde);
    if (!r) return null;
    if (r === 'repli') return 'repli';
    if (r.flux) return r.flux;
    if (!autorisationManquante(r.err)) throw r.err;
    // Plus de boucle (maman de Tanguy, 17/12) : « Autoriser » touché dans la fenêtre Papote, la demande du téléphone
    // encore sans effet, et rien ne prouve un blocage. C'est le téléphone qui bloque dans ses Paramètres : la fenêtre
    // suivante le dit, avec le chemin, au lieu de reposer la même question sans fin.
    const prouve = (e) => Object.values(e.media || {}).includes('bloque');
    if (!prouve(r.err) && (manque.telephone || !prouve(manque))) bloqueParLeTelephone(r.err);
    // iPhone : Safari garde son « non » tant que la page n'est pas rechargée, même une fois le réglage rouvert (vu sur
    // un vrai iPhone le 03/12). « Réessayer » encore sans succès : Papote se recharge, la demande suivante passera.
    const ferme = (e) => Object.values(e.media || {}).includes('bloque');
    // Jamais pendant un appel en cours (« Passer en vidéo ») : il serait coupé.
    if (usage !== 'video' && appareil().ios && ferme(manque) && ferme(r.err)) { location.reload(); return null; }
    manque = r.err;
  }
}
const fermerFlux = (flux) => { try { flux.getTracks().forEach((t) => t.stop()); } catch (e) { /* rien */ } };

function callErrorMessage(err) {
  if (err && err.name === 'BusyError') return `${session.family.name} est déjà en communication avec un proche. Réessayez un peu plus tard.`;
  if (err && err.name === 'NotAllowedError') return "La caméra ou le micro n'est pas autorisé pour Papote.";
  if (err && (err.name === 'NotReadableError' || err.name === 'AbortError')) return 'La caméra est déjà prise, peut-être par un appel en cours. Raccrochez, puis réessayez.';
  if (err && err.name === 'NotFoundError') return "Aucune caméra ou aucun micro n'a été trouvé.";
  // Le détail reste dans la console : il ne dit rien à la famille.
  if (err) console.warn('Appel non démarré', err);
  return "L'appel n'a pas pu démarrer. Vérifiez la connexion internet, puis réessayez dans un instant.";
}

// Bouton d'appel : grisé si la tablette ne sait pas recevoir d'appel (vraiment désactivé), ou estompé si elle est
// déjà en communication (« Déjà en appel »).
let tabletCanCall = false;
let tabletInCall = false;
// La tablette est déjà en communication : appel vidéo Papote (qui sonne ou décroché, families/{fid}/calls, suivi par
// watchTabletBusy) ou appel par la carte SIM. Mamie au téléphone par la carte SIM (Tanguy, 04/12) : la tablette
// l'écrit sur sa fiche (callable.occupe, appels.js de la tablette). Oubli de la tablette (éteinte en plein appel) :
// plus compté après 2 h, ni après 50 min sans signe de vie de la tablette (25/12 : éteinte en plein appel, elle
// restait « déjà en appel » deux heures ; allumée, elle se signale toutes les 45 min). Mon propre appel ne compte pas.
function tabletteOccupee() {
  const auTelephone = tabletMembers.some((m) => {
    const c = m.callable;
    const depuis = c && c.occupe && c.depuis && c.depuis.toMillis ? c.depuis.toMillis() : 0;
    const signe = Math.max(depuis, m.lastOnline ? toDate(m.lastOnline).getTime() : 0);
    return !!depuis && heureServeur() - depuis < 2 * 3600_000 && heureServeur() - signe < 50 * 60_000;
  });
  return (tabletInCall || auTelephone) && !currentCall && !callStarting;
}
// Vrai essai du 05/12 (iPhone) : « Appeler » et « Appel vidéo » ne disaient rien alors que Mamie était déjà en appel.
// Les deux tuiles restent à leur place, estompées dans leur couleur, avec « Déjà en appel » (lu aussi par un lecteur
// d'écran) ; les toucher dit calmement pourquoi, sans rien lancer (Tanguy : un bouton qui ne sert à rien se voit, et
// chaque toucher répond). Ni disabled ni aria-disabled : la tuile reste un bouton qu'on touche.
function direOccupee() {
  const nom = session?.family?.name || 'Votre proche';
  toast(`${nom} est déjà en appel. Réessayez dans un moment.`, 4000);
}
// La tablette n'a plus donné signe de vie depuis trop longtemps (même règle que la pastille de l'accueil) : l'appel
// vidéo sonnerait dans le vide en disant « Ça sonne… » (parcours rejoué le 09/12 ; Tanguy, 10/12 : la tuile se grise).
// Une tablette qui ne s'est encore jamais signalée, ou la copie d'avant la réponse du serveur, ne comptent pas.
addEventListener('papote-heure', () => { if (session) { renderActivity(); sosSuivre(); } });
function tabletteHorsLigne() {
  return tabletMembers.length > 0 && !membresDuCache && !!targetTablet()?.lastOnline && !tabletteEnLigne();
}
function direAppelImpossible() {
  const nom = session?.family?.name || '';
  if (tabletCanCall && tabletteHorsLigne()) {
    toast(`La tablette ${deOuD(nom)}${nom} est hors ligne. Vous pourrez l'appeler en vidéo dès son retour.`, 5000);
    return;
  }
  if (!tabletMembers.length) toast(`Vous pourrez appeler ${nom || 'en vidéo'} dès que la tablette sera branchée.`, 4000);
  else toast(`La tablette ${deOuD(nom)}${nom} ne peut pas recevoir d'appel vidéo pour le moment.`, 4000);
}
function renderCallTile() {
  const busy = tabletteOccupee();
  const tile = $('tile-call');
  // Appel impossible pour le moment (passe « états de transition », 09/12) : la tuile était seulement grisée, sans
  // un mot, et la toucher ne faisait rien. Elle reste un bouton qu'on touche (comme « Appeler » sans numéro) : grisée
  // avec sa raison écrite dessous, et le toucher la redit. Le plus courant : la tablette n'est pas encore arrivée.
  const horsLigne = tabletCanCall && tabletteHorsLigne();
  const off = !tabletCanCall || horsLigne;
  tile.disabled = false;
  tile.classList.toggle('tile-off', off);
  tile.classList.toggle('tile-occupee', busy && !off);
  const noteAppel = tile.querySelector('.tile-note');
  // Abonnement arrêté ou commande annulée : aucune tablette n'arrivera, pas de « À son arrivée » (le bandeau le dit).
  const arrete = session?.family?.abonnement?.statut === 'resilie' || session?.family?.colis?.etape === 'annulee';
  noteAppel.textContent = horsLigne ? 'Tablette hors ligne'
    : off ? (tabletMembers.length ? 'Pas possible pour le moment' : 'À son arrivée') : 'Déjà en appel';
  noteAppel.hidden = !(off || busy) || (off && arrete && !tabletMembers.length);
  // « Appeler » (la carte SIM de la tablette) : même état, sauf pour un proche sans numéro (sa tuile dit déjà quoi faire).
  const tel = $('tile-phone');
  const occupeTel = busy && !tel.classList.contains('tile-off');
  tel.classList.toggle('tile-occupee', occupeTel);
  const note = tel.querySelector('.tile-note');
  if (!tel.classList.contains('tile-off')) {
    note.textContent = 'Déjà en appel';
    note.hidden = !occupeTel;
  }
  noterTuilesArretees();
}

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
let ringTone = null;   // { taire, timer }

// iPhone : un son (Web Audio) ne peut démarrer qu'après un toucher dans la page. Le son est donc
// débloqué au premier toucher dans l'app, puis remis en veille ; la sonnerie le réveille ensuite.
let sonCtx = null;
function sonPartage() {
  try {
    // « playback » : une réserve de son plus grande. Le réglage d'office (« interactive ») n'en garde que quelques
    // millisecondes : un téléphone occupé à ouvrir l'appel en manquait, et la note grésillait.
    sonCtx = sonCtx && sonCtx.state !== 'closed' ? sonCtx
      : new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
  } catch (e) { sonCtx = null; }
  return sonCtx;
}

// Les notes d'une sonnerie (Tanguy, 30/12 : « le bip a un très léger grésillement »). Chaque note monte et descend en
// 20 ms ou plus : allumée ou coupée d'un coup, elle claque. Toutes passent par une même sortie, qu'on baisse en 30 ms
// à l'arrêt avant de remettre le son en veille : mis en veille en pleine note, il claquait, et le reste de la note
// repartait par-dessus l'appel suivant.
function sortieNotes(ctx) {
  const sortie = ctx.createGain();
  sortie.connect(ctx.destination);
  const notes = new Set();
  return {
    note(freq, force, debut, duree, fondu = 0.02) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0;
      gain.gain.setValueAtTime(0, debut);
      gain.gain.linearRampToValueAtTime(force, debut + fondu);
      gain.gain.setValueAtTime(force, debut + duree - fondu);
      gain.gain.linearRampToValueAtTime(0, debut + duree);
      // Branchements séparés : connect() ne rend pas toujours le nœud suivant (Web Audio préfixé des vieux Safari,
      // webkitAudioContext) ; « connect(gain).connect(…) » y lèverait une erreur : sonnerie muette.
      osc.connect(gain);
      gain.connect(sortie);
      osc.start(debut);
      osc.stop(debut + duree + 0.05);
      notes.add(osc);
      osc.onended = () => { notes.delete(osc); gain.disconnect(); };
    },
    taire() {
      const t = ctx.currentTime + 0.05; // un peu plus tard : l'horloge lue ici retarde sur le son déjà préparé
      try {
        sortie.gain.setValueAtTime(1, t);
        sortie.gain.linearRampToValueAtTime(0, t + 0.03);
      } catch (e) { /* les notes s'arrêtent quand même, juste après */ }
      for (const osc of notes) { try { osc.stop(t + 0.04); } catch (e) { /* déjà finie */ } }
      setTimeout(() => {
        try { sortie.disconnect(); } catch (e) { /* rien */ }
        // Le son de l'appel (WebRTC) ne passe pas par ici : on peut remettre en veille, sauf si une autre sonnerie joue.
        if (!ringTone && !tonalite) ctx.suspend().catch(() => {});
      }, 200);
    },
  };
}
function debloquerSon() {
  const ctx = sonPartage();
  if (!ctx || ringTone || tonalite) return;
  ctx.resume().then(() => { if (!ringTone && !tonalite) ctx.suspend(); }).catch(() => {});
}
// Appli Android derrière quand Mamie appelait (c'est le téléphone qui sonne), puis rouverte par son icône : « vous
// appelle » s'affiche, au lieu de l'accueil sans un mot (01/01).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && incoming && !currentCall && !callStarting && answerPending !== incoming.id) $('incoming').hidden = false;
  if (document.visibilityState === 'visible') revoirAppelPasse();
});
// « Répondre » passé à l'écran d'appel de l'appli Android, et la réponse y a raté (micro pris, réseau) : il se ferme, on
// revient ici, et Mamie sonnait encore sans que rien ne le montre (01/01). Demandé au serveur : au retour d'un appel
// normal, la liste d'ici peut dater d'avant.
async function revoirAppelPasse() {
  const call = ouvertParAppAndroid() && session && !incoming && !attenteMicro && !answerPending && appelAMontrer();
  if (!call) return;
  const snap = await getDocFromServer(doc(db, 'families', session.fid, 'calls', call.id)).catch(() => null);
  if (snap?.data()?.state === 'ringing' && appelAMontrer()?.id === call.id && !attenteMicro && !answerPending) reprendreSonnerie();
}
document.addEventListener('pointerdown', () => { if (isIos()) debloquerSon(); }, { capture: true, passive: true });

function startRingTone() {
  if (ringTone) return;
  const ctx = sonPartage();
  ctx?.resume().catch(() => {});
  let sortie = null;
  const beep = () => {
    try { navigator.vibrate?.([600, 300, 600]); } catch (e) { /* pas de vibreur */ }
    if (!ctx) return;
    try {
      sortie = sortie || sortieNotes(ctx);
      for (const at of [0.05, 0.5]) sortie.note(880, 0.25, ctx.currentTime + at, 0.3);
    } catch (e) { /* son impossible : l'écran « vous appelle » et le vibreur restent */ }
  };
  beep();
  ringTone = { taire: () => sortie?.taire(), timer: setInterval(beep, 2000) };
}

function stopRingTone() {
  if (!ringTone) return;
  const { taire, timer } = ringTone;
  ringTone = null;
  clearInterval(timer);
  try { navigator.vibrate?.(0); } catch (e) { /* rien */ }
  taire();
}

// Tonalité d'attente (Tanguy, 13/12 : « pas de sonnerie quand j'ai appelé ») : quand le proche appelle la tablette,
// son téléphone fait entendre « ça sonne » comme un appel ordinaire (440 Hz, 1,5 s de son puis 3,5 s de silence, la
// tonalité française), doucement, avec un fondu au début et à la fin de chaque note (rien de brusque). Elle s'arrête
// dès que Mamie décroche, que l'appel finit ou qu'on raccroche. Même son partagé que la sonnerie (débloqué au
// toucher sur « Appeler », iPhone compris).
let tonalite = null; // { taire, timer }
function startTonalite() {
  if (tonalite) return;
  const ctx = sonPartage();
  if (!ctx) return;
  ctx.resume().catch(() => {});
  let sortie = null;
  const note = () => {
    try {
      sortie = sortie || sortieNotes(ctx);
      sortie.note(440, 0.12, ctx.currentTime + 0.05, 1.5, 0.04);
    } catch (e) { /* son impossible : « Ça sonne… » reste écrit */ }
  };
  note();
  tonalite = { taire: () => sortie?.taire(), timer: setInterval(note, 5000) };
}
function stopTonalite() {
  if (!tonalite) return;
  const { taire, timer } = tonalite;
  tonalite = null;
  clearInterval(timer);
  taire();
}

// Revue du 04/12 : une fenêtre déjà ouverte (une question, « Appareil photo / Galerie »…) restait AU-DESSUS de
// « Mamie vous appelle » et de l'écran d'appel : « Répondre » était couvert, impossible à toucher, même pour un SOS.
// Quand un appel arrive, ces fenêtres passent dessous (elles sont toujours là une fois l'appel fini) et une liste
// ouverte se referme. Les fenêtres ouvertes ensuite par l'appel lui-même (« Autoriser le micro ») restent au-dessus.
function fenetresSousAppel() {
  if (questionAppelOuverte) { questionAppelOuverte = false; fermerFenetre(); }
  document.querySelectorAll('.dialog-back:not(.closing)').forEach((f) => f.classList.add('sous-appel'));
  fermerListeOuverte();
}
// L'assistant (bulle d'aide, chat-support.js) est posé au-dessus de tout : ouvert quand Mamie appelle, il cachait
// l'écran « vous appelle » (on écrivait sa question, on ne voyait pas l'appel ; 5e passe clavier, 10/12). Il se range
// le temps de l'appel, sa conversation et le texte commencé restent, et il revient tel quel quand l'appel est fini.
let assistantAvantAppel = false;
for (const id of ['incoming', 'call']) {
  new MutationObserver(() => {
    if ($('incoming').hidden && $('call').hidden) {
      document.querySelectorAll('.dialog-back.sous-appel').forEach((f) => f.classList.remove('sous-appel'));
      if (assistantAvantAppel) {
        assistantAvantAppel = false;
        // Seulement si l'on est resté sur la même page (sinon l'assistant ne s'y montre pas).
        const ici = document.body.classList.contains('on-support') || document.body.classList.contains('chat-libre');
        try { if (ici && !window.papoteChat?.estOuvert?.()) window.papoteChat?.ouvrir?.(); } catch (e) { /* bulle pas chargée */ }
      }
      return;
    }
    try {
      if (window.papoteChat?.estOuvert?.()) { lacherChamp(); window.papoteChat.fermer(); assistantAvantAppel = true; }
    } catch (e) { /* bulle pas chargée */ }
  }).observe($(id), { attributes: true, attributeFilter: ['hidden'] });
}

/** Le champ où l'on écrivait est lâché : le clavier du téléphone se range. */
function lacherChamp() {
  const a = document.activeElement;
  if (a && a !== document.body && a.matches && a.matches('input, textarea, select, [contenteditable]')) a.blur();
}

function showIncoming(call) {
  // « Appeler … ? » ou « Autoriser la caméra » encore à l'écran : rien n'est parti, l'appel de Mamie passe devant.
  // Avant, il ne s'affichait pas et ne sonnait pas, même un SOS (la notification se tait, l'appli étant ouverte).
  if (call && !currentCall) cederAppel?.();
  if (currentCall || callStarting) call = null; // déjà en communication
  if (call && incoming && incoming.id === call.id) return;
  if (call) { quitterFin(); fenetresSousAppel(); }
  // On écrivait (clavier ouvert) : le champ est lâché, le clavier se range et l'écran « vous appelle » a toute la
  // hauteur. Sinon il s'affichait dans la moitié d'écran au-dessus du clavier, en disposition « téléphone couché »
  // (09/12). Le texte tapé reste dans son champ.
  if (call && !(incoming && incoming.id === call.id)) lacherChamp();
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
  // Ses notifications coupées, l'appli Android ne sonne pas : la page ouverte sonne elle-même (01/01).
  if (!natif || nativeNotificationsOff()) startRingTone();
}

// microOuvert : le micro tout juste autorisé depuis la fenêtre Papote (2e essai).
async function answerFromTablet(microOuvert = null) {
  const call = incoming;
  if (!call) { if (microOuvert) fermerFlux(microOuvert); return; }
  showIncoming(null);
  ecartes.delete(call.id);
  closeCallNotification(call.id);
  annoncerReponse(session.fid, call.id, session.uid); // les autres écrans se taisent tout de suite (ap22)
  if (appelDansApp(`/?appel=${call.id}&famille=${session.fid}`)) return;
  const moi = { id: call.id, abandonne: false }; // cette réponse-ci : abandonnée, elle ne touche plus à l'écran
  reponse = moi;
  // Le micro est demandé tout de suite, pendant le toucher sur « Répondre » (sinon l'iPhone peut dire non sans rien afficher).
  const micro = microOuvert ? Promise.resolve(microOuvert) : demanderMedia(MEDIA_MICRO, true);
  micro.catch(() => {});
  let manque = null;
  callStarting = true;
  etatNatif('connexion', false);
  const caller = call.callerName || session.family.name;
  // Écran remis à neuf : un appel précédent passé en vidéo ne doit rien laisser derrière lui.
  // « Vidéo » arrive une fois l'appel pris : touché avant, il disparaissait pour tout l'appel.
  $('call-video').disabled = true;
  $('call-remote').srcObject = null;
  $('call-local').srcObject = null;
  $('call').classList.add('audio');
  $('call').classList.remove('sonne');
  $('call-hangup').hidden = false;
  $('call-name').textContent = caller;
  setCallFace($('call-face'), caller);
  lacherChamp(); // clavier rangé : l'écran d'appel a toute la hauteur (09/12)
  $('call').hidden = false;
  setCallStatus('Connexion…');
  bloquerRaccrocher();
  let relie = false; // on s'est vraiment parlé
  let finie = false;
  try {
    const pris = await answerIncoming(session.fid, call.id, { uid: session.uid, name: session.member.name }, {
      audio: $('call-audio'),
      micro,
      abandonne: () => moi.abandonne,
      onState: (state) => {
        if (moi.abandonne) return;
        noterLiaison(state === 'reconnecting');
        // Liaison perdue puis revenue : « Reconnexion… », et la durée de l'appel continue (elle ne repart pas de zéro).
        if (state === 'reconnecting') { setCallStatus(CALL_MESSAGES.reconnecting()); return; }
        relie = true;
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
        finie = true;
        if (moi.abandonne) return;
        currentCall = null;
        stopCallTimer();
        finDAppel(reason === 'failed' ? 'La connexion a été perdue' : 'Appel terminé');
        renderCallTile();
        const coupe = reason === 'failed' && relie;
        apresFin(2000, () => {
          if (currentCall) return;
          if (coupe) appelCoupe(false); else { leaveCallScreen(); sosSuivre(); }
        });
        noterLiaison(false);
        reprendreSonnerie();
      },
    });
    // « Raccrocher » touché juste quand la réponse partait : l'appel pris est coupé aussitôt (sinon il continuait,
    // micro ouvert, écran fermé).
    if (moi.abandonne) { pris.hangup(); return; }
    currentCall = finie ? null : pris;
    if (currentCall) $('call-video').disabled = false;
    majRetourner();
  } catch (err) {
    if (moi.abandonne) return;
    currentCall = null;
    // Pris par un autre, ou fini : il ne revient pas. Tout autre échec (micro pris, réseau) : Mamie sonne encore, son
    // appel revient à l'écran après le message (01/01 : il ne sonnait plus, même un SOS).
    if (err && ['TakenError', 'EndedError'].includes(err.name)) ecartes.add(call.id);
    if (autorisationManquante(err)) {
      manque = err;
      leaveCallScreen();
    } else {
      if (!err || !['TakenError', 'EndedError'].includes(err.name)) reportCallIncident('reponse-audio', `${err && err.name}: ${err && err.message}`, call.id);
      finDAppel(err && err.name === 'TakenError' ? 'Un autre proche a déjà répondu.'
        : err && err.name === 'EndedError' ? (err.raccroche ? `${caller} a raccroché.` : `L'appel ${deOuD(caller)}${caller} ne sonne plus.`)
          : callErrorMessage(err));
      apresFin(3000, () => { if (!currentCall) { leaveCallScreen(); reprendreSonnerie(); sosSuivre(); } });
    }
  } finally {
    if (reponse === moi) { reponse = null; callStarting = false; }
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
let appelsVus = []; // les mêmes, en entier
let attenteMicro = null;
let reponse = null; // { id, abandonne } : réponse à Mamie en train de partir (answerFromTablet)
const ecartes = new Set(); // appels refusés, abandonnés ou finis pour ce téléphone : ils ne resonnent pas ici
function appelsEntrants(list) {
  appelsQuiSonnent = new Set(list.map((c) => c.id));
  appelsVus = list;
  if (attenteMicro && !appelsQuiSonnent.has(attenteMicro.id)) attenteMicro.fermer?.();
  const call = appelAMontrer();
  if (call && liaisonPerdue) { laisserLaPlace(); return; }
  showIncoming(call);
}
// Celui que la notification touchée attend, sinon le plus récent.
const appelAMontrer = () => appelsVus.find((c) => c.id === answerPending) || appelsVus.filter((c) => !ecartes.has(c.id)).pop() || null;
// « Reconnexion… » et Mamie appelle : sa tablette n'est plus dans l'ancien appel (redémarrée, ou elle a raccroché sans
// réseau). Il s'arrête, le nouveau passe devant ; avant, un SOS ne s'affichait jamais, ni pendant ni après (01/01).
let liaisonPerdue = false;
let lienApresAppel = null; // { url, quand, appel } : notification d'une autre famille touchée pendant un appel
function noterLiaison(perdue) {
  liaisonPerdue = perdue;
  if (perdue && (appelAMontrer() || lienApresAppel)) laisserLaPlace();
}
function laisserLaPlace() {
  liaisonPerdue = false;
  hangupCall(); // sa fin (onEnd) montre l'appel qui sonne
  reprendreSonnerie();
}
// « Cette page sonne-t-elle pour cet appel ? » (web/sw.js : la notification ne se tait que sur ce oui). Oui aussi si
// l'on y répond déjà, si on l'a refusé, ou si un autre proche est en train de répondre. Un son que le navigateur
// bloque (page jamais touchée) ne compte pas : la notification sonne.
const sonneIci = (cid) => (!!ringTone && incoming?.id === cid && !$('incoming').hidden && sonCtx?.state === 'running')
  || [answerPending, reponse?.id, attenteMicro?.id].includes(cid) || ecartes.has(cid) || reponduAilleurs(cid);

// Mon appel n'est pas parti (caméra refusée, tablette occupée…) : Mamie sonnait peut-être pendant ce temps.
function reprendreSonnerie() {
  if (lienApresAppel && session && !currentCall && !callStarting) {
    const { url, quand, appel } = lienApresAppel;
    lienApresAppel = null;
    // Un appel ne sonne qu'une minute : plus tard, on ne change pas de famille pour rien.
    if (!appel || Date.now() - quand < 120_000) { setTimeout(() => ouvrirSansRecharger(url), 0); return; }
  }
  const call = appelAMontrer();
  if (call && !incoming && !currentCall && !callStarting) showIncoming(call);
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
  } catch (e) { return; } // pas de réseau : l'attente de 15 s, sans dire que l'appel est fini
  if (answerPending !== cid || etat === 'ringing' || currentCall || callStarting) return;
  answerPending = null;
  finDAppel(etat === 'accepted' ? 'Un autre proche a déjà répondu.' : "L'appel est terminé");
  apresFin(2000, () => { if (!currentCall && !callStarting) { leaveCallScreen(); sosSuivre(); } });
}
function answerOnArrival(cid) {
  if (!currentCall) cederAppel?.();
  // Déjà en communication (notification touchée après avoir décroché dans l'appli) : l'appel continue, sans que son
  // écran repasse sur « Connexion… » avec l'image cachée et « Raccrocher » bloqué (30/12).
  if (currentCall || callStarting) return;
  quitterFin();
  answerPending = cid;
  marquerPriseIci(cid); // la marque « je réponds » posée par l'autre écran ne doit pas cacher l'appel ici
  fenetresSousAppel();
  etatNatif('connexion', false);
  bloquerRaccrocher();
  // À l'écran, ou déjà arrivé (une première réponse a raté) : il n'arrivera pas une 2e fois.
  const deja = incoming && incoming.id === cid ? incoming : appelsVus.find((c) => c.id === cid);
  if (deja) {
    answerPending = null;
    incoming = deja;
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
  lacherChamp(); // clavier rangé : l'écran d'appel a toute la hauteur (09/12)
  $('call').hidden = false;
  setCallStatus('Connexion…');
  verifierAppelAttendu(cid);
  setTimeout(() => {
    if (answerPending !== cid) return;
    answerPending = null;
    if (currentCall || callStarting) return;
    // Fini, verifierAppelAttendu l'aurait déjà dit : ici, le serveur n'a pas répondu et Mamie sonne peut-être encore (25/12).
    finDAppel(callErrorMessage(new Error('Appel attendu, sans réponse du serveur')));
    apresFin(3000, () => { if (!currentCall && !callStarting) { leaveCallScreen(); sosSuivre(); } });
  }, 15000);
}

// Appel audio de Mamie : « Passer en vidéo » allume la caméra, la tablette suit toute seule.
$('call-video').addEventListener('click', async () => {
  // Pas d'appel en cours : le bouton se grise plutôt que de ne rien faire (aucun bouton sans effet visible).
  if (!currentCall || !currentCall.enableVideo) { $('call-video').disabled = true; return; }
  // Comme un appel vidéo lancé depuis l'app : écran à l'horizontale (plein écran et verrouillage,
  // sinon l'écran d'appel tourné en CSS), même si la rotation automatique est bloquée.
  // La caméra est demandée pendant le toucher même.
  const demande = demanderMedia(MEDIA_CAMERA, true);
  demande.catch(() => {});
  const appel = currentCall;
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
      camera = await autoriserMedia(err, MEDIA_CAMERA, 'video', null, (fermer) => { fermerAutorisationAppel = fermer; });
      fermerAutorisationAppel = null;
      if (!camera || !currentCall || !currentCall.enableVideo) {
        if (camera) fermerFlux(camera);
        $('call-video').disabled = !currentCall;
        return;
      }
      enterCallScreen();
    }
    // Mamie a raccroché pendant que la caméra s'ouvrait : elle restait allumée, et un message d'erreur s'ouvrait (01/01).
    if (appel !== currentCall) { fermerFlux(camera); return; }
    $('call-local').srcObject = await appel.enableVideo(camera);
    $('call-local').play().catch(() => {});
    etatNatif('en_cours', true);
    majRetourner();
    $('call').classList.remove('audio');
    if (!$('call-remote').srcObject) {
      $('call').classList.add('sonne');
      setCallStatus(`${session.family.name} va vous voir…`);
    }
  } catch (err) {
    if (appel !== currentCall) return; // l'appel est fini : plus rien à dire
    console.error(err);
    reportCallIncident('camera-audio', `${err && err.name}: ${err && err.message}`);
    $('call-video').disabled = false;
    notice(err && ['NotReadableError', 'AbortError', 'NotFoundError'].includes(err.name) ? callErrorMessage(err) : "La caméra n'a pas pu s'allumer. Réessayez dans un instant.");
  }
});

// Toutes les familles du proche (2e passe notifications, 10/12) : le jeton du téléphone est rangé dans chacune, pour que
// chaque tablette le fasse sonner, pas seulement celle de la famille ouverte.
function fidsDuCompte() {
  return [...new Set([session?.fid, ...myFamilies.map((f) => f.fid)].filter(Boolean))];
}
// Notifications autorisées (ou retirées) dans les réglages du téléphone pendant que l'appli était derrière (2e passe,
// 10/12) : au retour, la carte disait encore « Non autorisées » et le téléphone ne sonnait pas avant une réouverture
// complète de l'appli. Maintenant le jeton est rangé tout de suite et les cartes suivent.
let etatNotifs = null;
const etatAutorisationNotifs = () => (pushAllowed() ? 'oui' : pushRefused() ? 'non' : 'a-demander');
function suivreAutorisationNotifs() {
  if (!session || etatNotifs === null) return;
  const maintenant = etatAutorisationNotifs();
  if (maintenant === etatNotifs) return;
  etatNotifs = maintenant;
  if (maintenant === 'oui') enablePush(fidsDuCompte(), session.uid);
  renderPhoneCard();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') suivreAutorisationNotifs(); });
try {
  navigator.permissions?.query({ name: 'notifications' }).then((p) => { p.onchange = suivreAutorisationNotifs; }, () => { /* navigateur sans ce suivi */ });
} catch (e) { /* rien */ }

// Notifications (Tanguy, 23/12) : plus de carte sur l'accueil ni d'essai de sonnerie envoyé tout seul à l'ouverture
// (« ça pollue plus qu'autre chose »). Elles se demandent et se vérifient dans Réglages > Ce téléphone ; l'appli des
// stores les demandera elle-même au premier lancement.
let sonnerieOkPending = false; // ouverte par la notification d'essai touchée (appli fermée) : le dire à l'accueil
let pushEnCours = false;
let toursPush = 0; // seule la dernière demande (un « Réessayer » pendant qu'une autre attend encore) agit sur l'écran
let fenetrePush = null; // fenêtre « pas de réponse » ou « Réessayer » ouverte, refermée si l'autorisation arrive
// Le téléphone de la maman de Tanguy (13/12) : « Recevoir les appels » touché, rien ne se passait. Chrome ne montre
// plus sa question après plusieurs « Non » (ou la réduit à une petite cloche barrée, invisible dans l'appli
// installée) : la demande restait sans réponse, la carte restait pâle, et un 2e toucher était ignoré. Maintenant
// chaque issue se voit : autorisé (message), non autorisé ou pas de question affichée (où les autoriser + Réessayer),
// inscription ratée (Réessayer). Sans réponse au bout de quelques secondes, on montre déjà où les autoriser.
const PUSH_ATTENTE_MS = 6000;
// « Activez les notifications » en images (29/12) : les étapes de ce téléphone, l'image du même chemin.
function fenetreNotifs(nom) {
  const a = appareil();
  const par = a.ios || (a.android && a.nav === 'autre' && !a.installee) || (a.android && a.appli) ? 'reglages' : a.android && a.installee ? 'icone' : 'adresse';
  return { ...messageNotifications(nom), etapes: etapesCourtes(messageNotifications(nom, a).etapes), titre: 'Activez les notifications', texte: `Pour que votre téléphone sonne quand ${nom} appelle.`, scene: sceneNotifs({ nom, par, chrome: a.nav === 'Chrome' }) };
}
async function activerNotifications() {
  if (pushEnCours || !session) return;
  pushEnCours = true;
  const tour = ++toursPush;
  fenetrePush?.fermer();
  fenetrePush = null;
  const ouverte = session;
  const nom = session.family.name;
  const carte = $('phone-push').closest('.toggle-row');
  carte.setAttribute('aria-busy', 'true');
  let fini = false;
  // enAttente : la question n'a toujours pas de réponse (sinon : fenêtre du téléphone fermée sans choisir).
  const sansReponse = (enAttente = false) => {
    // Seulement des chemins qui existent à coup sûr sur ce téléphone (Tanguy 14/12 : « il n'y a pas de bouton Gérer ») :
    // appli installée, les infos de l'appli ; navigateur, les réglages du site. Rien sur ce que Chrome affiche ou non.
    fenetrePush = fenetreReessayer({
      ...fenetreNotifs(nom),
      texte: enAttente ? `Votre téléphone n'a pas affiché la demande. Pour qu'il sonne quand ${nom} appelle :` : `Pour que votre téléphone sonne quand ${nom} appelle.`,
    }, activerNotifications);
  };
  // Pas de réponse du téléphone : la carte redevient touchable et la marche à suivre s'affiche.
  const minuterie = setTimeout(() => {
    if (fini || session !== ouverte || tour !== toursPush) return;
    pushEnCours = false;
    carte.removeAttribute('aria-busy');
    sansReponse(true);
  }, PUSH_ATTENTE_MS);
  // La carte disparaît dès l'autorisation donnée ; le jeton s'enregistre ensuite en arrière-plan.
  let ok = false;
  try {
    ok = await enablePush(fidsDuCompte(), session.uid, () => {
      fenetrePush?.fermer();
      fenetrePush = null;
    });
  } catch (e) {
    console.warn('Notifications', e);
  } finally {
    fini = true;
    clearTimeout(minuterie);
    if (tour === toursPush) {
      pushEnCours = false;
      carte.removeAttribute('aria-busy');
    }
  }
  if (session !== ouverte) return;
  if (tour !== toursPush) { if (ok) toast(`Notifications activées : ${nom} pourra vous appeler.`); return; }
  if (etatNotifs !== null) etatNotifs = etatAutorisationNotifs();
  await renderPhoneCard();
  if (ok) {
    fenetrePush?.fermer();
    fenetrePush = null;
    toast(`Notifications activées : ${nom} pourra vous appeler.`);
    // Autorisées par le navigateur : reste à vérifier que ce téléphone sonne vraiment (Android peut les couper pour
    // l'appli installée sans que la page le voie, Tanguy 17/12).
    if (sonnerieAVerifier()) lancerEssai();
    return;
  }
  const raison = raisonEchecPush();
  if (raison === 'refuse' || pushRefused()) {
    fenetrePush?.fermer();
    fenetrePush = null;
    fenetreEtapes(fenetreNotifs(nom));
  } else if (raison === 'jeton') {
    fenetrePush?.fermer();
    fenetrePush = fenetreReessayer({
      titre: 'Presque fini',
      texte: `Les notifications sont autorisées, mais votre téléphone n'a pas pu s'inscrire. Vérifiez la connexion, puis touchez « Réessayer ».`,
    }, activerNotifications);
  } else if (raison === 'non-supporte') {
    notice($('phone-push-text').textContent);
  } else if (!fenetrePush) sansReponse(); // fenêtre fermée sans choisir, ou question jamais affichée
}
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
// « Plus tard » : la sonnerie s'arrête ici, les autres proches peuvent encore répondre.
// « Refuser » : l'appel s'arrête tout de suite, la tablette affiche que vous n'avez pas pu répondre.
$('incoming-decline').addEventListener('click', () => {
  const call = incoming;
  showIncoming(null);
  if (call) {
    ecartes.add(call.id);
    closeCallNotification(call.id);
    declineIncoming(session.fid, call.id);
  }
});

/** « Pas de réseau sur ce téléphone », la suite en une phrase, « Réessayer ». Rend true si « Réessayer » est touché. */
const fenetrePasDeReseau = (suite) => askConfirm(`Pas de réseau sur ce téléphone. ${suite}`, 'Réessayer', 'Fermer');
// Plus d'internet ici : le téléphone le dit, ou « Pas de connexion » est affiché (Wi-Fi sans internet).
const sansInternet = () => horsReseau() || !$('hors-ligne-bandeau').hidden;
let sansReseauOuverte = false;
// relancer : ce que fait « Réessayer » (la tuile « Appel vidéo » sinon).
async function appelSansReseau(relancer = null) {
  if (sansReseauOuverte) return; // double toucher : une seule fenêtre
  sansReseauOuverte = true;
  const confirme = appelConfirme; // « Rappeler » déjà confirmé : « Réessayer » ne redemande pas
  appelConfirme = false;
  let encore = false;
  try { encore = await fenetrePasDeReseau(`Vous pourrez appeler ${session.family.name} dès qu'il revient.`); } finally { sansReseauOuverte = false; }
  if (!encore || !session || currentCall || callStarting) { finNatif(); return; }
  if (relancer) { relancer(); return; }
  appelConfirme = confirme;
  $('tile-call').click();
}

let callAbort = null; // annule un appel encore en train de démarrer
let callStarting = false; // un seul démarrage à la fois, même annulé
let appelConfirme = false; // « Rappeler » a déjà demandé confirmation
let cederAppel = null; // une question précède encore mon appel : la ferme et laisse la place à Mamie qui appelle

$('tile-call').addEventListener('click', async () => {
  if (currentCall || callStarting) return;
  // Pas encore dans une famille (« Vos informations » encore affiché, vrai iPhone 03/12) : sans ce garde-fou, la
  // confirmation plantait et le bouton restait mort jusqu'au rechargement.
  if (!session) return;
  if (paused()) return;
  // Sans réseau sur ce téléphone : dit tout de suite, avant la caméra (24/12 : « Préparation de la caméra… » sans fin,
  // puis la tablette sonnait toute seule à la réouverture de l'appli).
  if (horsReseau()) { appelSansReseau(); return; }
  // Grisée : le toucher dit pourquoi (tablette pas encore arrivée, ou qui ne sait pas recevoir d'appel).
  if ($('tile-call').classList.contains('tile-off')) { if (sansInternet()) appelSansReseau(); else direAppelImpossible(); return; }
  // Déjà en train d'attendre le serveur (2e toucher pendant l'attente) : une seule demande, une seule fenêtre.
  if ($('tile-call').classList.contains('tile-attente') || $('tile-call').classList.contains('tile-demande')) return;
  if (appelEnAttente()) {
    // Le toucher se voit (tuile estompée) le temps que le serveur dise si la tablette peut recevoir l'appel.
    const tuile = $('tile-call');
    const ouverte = session;
    tuile.classList.add('tile-attente');
    tuile.setAttribute('aria-busy', 'true');
    await Promise.race([membresServeur, new Promise((r) => { setTimeout(r, 8000); })]);
    tuile.classList.remove('tile-attente');
    tuile.removeAttribute('aria-busy');
    const confirme = appelConfirme;
    appelConfirme = false; // abandonné ici : le prochain toucher redemande
    // Déconnecté, autre famille, autre page ou appel arrivé pendant l'attente : on ne lance rien dans le dos.
    if (!session || session.fid !== ouverte.fid || $('view-home').hidden || currentCall || callStarting || !$('incoming').hidden) return;
    // Le serveur n'a toujours pas répondu (8 s) : c'est la connexion, pas la tablette (Tanguy, 07/12).
    if (appelEnAttente() && sansInternet()) { appelSansReseau(); return; }
    if (appelEnAttente()) { notice('La connexion est lente. Réessayez dans un instant.'); return; }
    if (tuile.classList.contains('tile-off')) { direAppelImpossible(); return; }
    appelConfirme = confirme;
  }
  if (tabletteOccupee()) { appelConfirme = false; direOccupee(); return; }
  callStarting = true;
  let cede = false;
  const ceder = (fermer) => {
    cederAppel = () => { cede = true; cederAppel = null; callStarting = false; fermer(); };
  };
  // Pas d'appel par erreur : on confirme avant de faire sonner la tablette.
  const dejaConfirme = appelConfirme;
  appelConfirme = false;
  // Appli ouverte depuis plus de 30 min : le relais de l'appel est redemandé pendant qu'on lit « Appeler ? », pas après.
  warmUpCalls();
  const minutes = ligneMinutesAppel(); // ap04 : seulement quand il reste peu (Tanguy 19/12)
  if (!dejaConfirme) {
    ceder(() => {}); // fermée par fenetresSousAppel
    const oui = await questionAppel(`Appeler ${session.family.name} en vidéo ?${minutes ? `\n${minutes}` : ''}`, 'Appeler');
    if (cede) return;
    cederAppel = null;
    if (!oui) { callStarting = false; sosSuivre(); return; }
  }
  if (appelDansApp(`/?appeler=video&famille=${session.fid}`)) { callStarting = false; return; }
  // Caméra et micro demandés tout de suite, pendant le toucher sur « Appeler » (Tanguy, 2/12) : le téléphone affiche
  // sa fenêtre « Autoriser ». Demandés plus tard (après la lecture de la base), l'iPhone répondait non sans rien montrer.
  // « pendant un toucher » (17/12) : la demande part dans le toucher sur « Appeler ». Rejetée aussitôt, sans que le
  // téléphone ait montré sa question : il ne la posera plus (déjà dit non, ou bloqué). La fenêtre Papote passe alors
  // directement aux étapes, sans proposer un « Autoriser » qui ne ferait rien.
  const demande = demanderMedia(MEDIA_APPEL, true);
  demande.catch(() => {});
  const abort = new AbortController();
  callAbort = abort;
  // Écran crème (photo, nom, état) de la préparation jusqu'à ce que Mamie apparaisse, et à la fin :
  // jamais d'écran noir avec une ligne de texte. Il s'affiche AVANT le plein écran et la rotation
  // (1,5 s d'écran noir couché sinon, relecture du 28/10).
  const ecranPreparation = () => {
    quitterFin();
    etatNatif('connexion', true);
    $('call-remote').srcObject = null;
    $('call-local').srcObject = null;
    $('call').classList.remove('audio');
    $('call').classList.add('sonne');
    setCallFace($('call-face'), session.family.name);
    $('call-name').textContent = session.family.name;
    lacherChamp(); // clavier rangé : l'écran d'appel a toute la hauteur (09/12)
    $('call').hidden = false;
    setCallStatus('Préparation de la caméra…');
  };
  // Règle de Tanguy (04/12, rappelée le 17/12) : rien ne s'ouvre avant l'autorisation. L'écran d'appel n'apparaît
  // tout de suite que si le navigateur dit déjà « autorisé » pour la caméra ET le micro. Sinon la tuile s'estompe
  // (le toucher se voit), la question du téléphone se pose sur l'accueil, et l'écran d'appel n'arrive qu'une fois
  // la caméra donnée. Avant : « APPEL PAPOTE, Préparation de la caméra… » s'affichait derrière la question.
  const allowed = await cameraAllowed();
  const tuileAppel = $('tile-call');
  // Jamais estompée pendant la question d'autorisation (Tanguy, 17/12) : « tile-demande » ne change rien à l'écran,
  // elle évite seulement un 2e appel si la tuile est touchée deux fois.
  const attendreTuile = (oui) => { tuileAppel.classList.toggle('tile-demande', oui); if (oui) tuileAppel.setAttribute('aria-busy', 'true'); else tuileAppel.removeAttribute('aria-busy'); };
  let relie = false; // on s'est vraiment parlé
  // La question du téléphone reste parfois ouverte longtemps : rien n'est parti, Mamie qui appelle passe devant (01/01).
  if (allowed) { ecranPreparation(); enterCallScreen(); } else { attendreTuile(true); ceder(() => { callAbort = null; }); }
  if (abort.signal.aborted) { demande.then(fermerFlux, () => {}); callStarting = false; attendreTuile(false); leaveCallScreen(); return; }
  try {
    let camera;
    try { camera = await demande; if (cede) { fermerFlux(camera); return; } cederAppel = null; } catch (err) {
      if (cede) return;
      cederAppel = null;
      attendreTuile(false);
      if (!autorisationManquante(err) || abort.signal.aborted) throw err;
      // Pas encore autorisé, ou bloqué : la fenêtre Papote, sur l'accueil ; autorisé, l'appel part.
      leaveCallScreen();
      camera = await autoriserMedia(err, MEDIA_APPEL, 'appel', null, ceder).finally(() => { if (!cede) cederAppel = null; });
      if (!camera || abort.signal.aborted) {
        if (camera) fermerFlux(camera);
        callAbort = null;
        return;
      }
    }
    attendreTuile(false);
    if ($('call').hidden) ecranPreparation();
    const appel = await startCall(session.fid, { uid: session.uid, name: session.member.name }, {
      camera,
      signal: abort.signal,
      local: $('call-local'),
      remote: $('call-remote'),
      onRegime: regimeAppel,
      onReseau: noterReseauAppel,
      // Tablette qui sait dire « je sonne » (APK TABLETTE_SONNE_DES et après) : « Ça sonne… » attend sa réponse.
      attendreSonnerie: tabletteDitSonne(),
      onState: (state) => {
        if (state === 'connected') relie = true;
        noterLiaison(state === 'reconnecting');
        if (!allowed && (state === 'ringing' || state === 'appel')) enterCallScreen();
        etatNatif(state === 'connected' || state === 'reconnecting' ? 'en_cours' : state === 'ringing' ? 'sonne' : 'connexion', true);
        // L'écran crème reste jusqu'à la première image de Mamie (voir « playing » plus bas) : pas d'écran noir.
        // « Reconnexion… » s'écrit par-dessus la dernière image, sans revenir à l'écran crème.
        if (state !== 'connected' && state !== 'reconnecting' && !$('call').classList.contains('audio')) $('call').classList.add('sonne');
        setCallStatus((CALL_MESSAGES[state] || CALL_MESSAGES.connected)());
        if (state === 'ringing') startTonalite(); else stopTonalite();
        // Appel sans image (forfait presque épuisé) : aucune image de Mamie n'arrivera, le bouton micro et
        // « Toujours là ? » partent dès que l'appel est établi (relecture lot 5).
        if (state === 'connected' && $('call').classList.contains('audio')) veillerAppel();
      },
      onEnd: (reason) => {
        currentCall = null;
        callAbort = null;
        noterLiaison(false);
        // Mamie appelle pendant ce temps : son appel prend la place de toute question sur le mien.
        if ((appelAMontrer() || lienApresAppel) && !callStarting) {
          finDAppel(END_MESSAGES[reason] || 'Appel terminé');
          // Notification de l'autre famille trop vieille : rien ne prend la place. « Appel terminé », sans bouton, restait
          // à l'écran pour toujours (4e passe, 01/01).
          apresFin(2000, () => { if (!currentCall) { leaveCallScreen(); sosSuivre(); } });
          tuileLibre();
          reprendreSonnerie();
          return;
        }
        // La tablette n'a jamais sonné (ap23, Tanguy 18/12) : on le dit calmement, avec Réessayer et Fermer.
        if (reason === 'injoignable') { tabletteInjoignable(); return; }
        // On se parlait déjà : la connexion « a été perdue », elle n'a pas « échoué » (même phrase que l'appel sans image).
        const coupe = reason === 'failed' && relie;
        finDAppel(coupe ? 'La connexion a été perdue' : END_MESSAGES[reason] || 'Appel terminé');
        apresFin(2000, () => {
          if (currentCall) return;
          if (coupe) { tuileLibre(); appelCoupe(true); return; }
          leaveCallScreen();
          tuileLibre();
          sosSuivre();
          if (!sosFen && (reason === 'missed' || reason === 'declined')) offerVideoMessage(reason);
        });
      },
    });
    // Raccroché pendant que l'appel s'écrivait : il est déjà fini. Gardé ici, il bloquait tout jusqu'au rechargement
    // (plus d'appel possible, et Mamie qui appelait ne s'affichait pas ; 31/12).
    currentCall = abort.signal.aborted ? null : appel;
    majRetourner();
  } catch (err) {
    currentCall = null;
    callAbort = null;
    if (abort.signal.aborted || (err && err.name === 'AbortError')) {
      leaveCallScreen();
      return;
    }
    // Tablette déjà en communication : un cas prévu, dit à l'écran, pas une panne.
    if (err && err.name === 'PasDeReseauError') console.warn('Appel non parti', err);
    else if (!err || err.name !== 'BusyError') {
      console.error(err);
      reportCallIncident('depart-video', `${err && err.name}: ${err && err.message}`);
    }
    // Tablette occupée : dit sur l'écran d'appel, qui se ferme seul. Vrai échec : l'écran se ferme et le message reste,
    // avec « Besoin d'aide ? » (Tanguy, 20/11 : l'aide là où l'on bloque).
    if (err && err.name === 'BusyError') {
      finDAppel(callErrorMessage(err));
      apresFin(4000, () => { if (!currentCall) leaveCallScreen(); });
    } else {
      leaveCallScreen();
      // Rien de précis (connexion, serveur, tablette muette au départ) : « Réessayer » relance l'appel (Tanguy 23/12).
      // Caméra prise, introuvable ou non autorisée : « Réessayer » n'y changerait rien, l'aide reste.
      if (err && ['NotAllowedError', 'NotReadableError', 'AbortError', 'NotFoundError'].includes(err.name)) noticeAvecAide(callErrorMessage(err));
      else relancerAppel();
    }
  } finally {
    attendreTuile(false);
    if (!cede) {
      callStarting = false;
      reprendreSonnerie();
      sosSuivre();
    }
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
// La tuile grisée reste un bouton qu'on touche depuis le 09/12 (jamais « disabled ») : c'est sa classe qui le dit.
const appelImpossible = () => $('tile-call').classList.contains('tile-off');
async function offerCallBack(sos = null, mot = 'Rappeler') {
  try { history.replaceState(history.state, '', location.pathname); } catch (e) { /* rien */ }
  // Notification « Personne n'a pu répondre » touchée, la fenêtre de ce SOS déjà ouverte : elle le dit aussi, au lieu
  // de rester sur « La tablette prévient la famille. » (31/12).
  if (sos && sosFen && (!sos.quand || sos.quand === sosFen.debut)) { sosFen.notif = true; sosMaj(); return; }
  if (!session || currentCall || callStarting || rappelOuvert || sosFen) return;
  if (sosRetardFen) {
    if (sos && sosJamaisParti(sos.quand)?.envoi === sosRetardFen.envoi) return; // la même, déjà à l'écran
    sosRetardFen.fermer();
  }
  const ici = session;
  rappelOuvert = true;
  try {
    if (sos) {
      // App ouverte par la notification : la fiche de la tablette (son SOS en direct) arrive d'abord, 4 s au plus.
      await Promise.race([membresServeur, new Promise((r) => { setTimeout(r, 4000); })]);
      if (session !== ici || currentCall || callStarting || sosFen) return;
      // SOS suivi par la tablette (members/{uid}.sos) : la même fenêtre, avec « Je m'en occupe » s'il court encore,
      // ou comment il s'est terminé.
      // Ce SOS-là n'est jamais parti (internet coupé) : sa fenêtre à lui, même si un autre SOS est récent.
      const retard = sosJamaisParti(sos.quand);
      // Ligne de la cloche d'un SOS d'avant, alors que le dernier est fini : celui qu'on a touché, pas l'autre (01/01).
      const dernier = sosDeLaTablette();
      const unAutre = !!dernier && !!sos.cloche && sos.quand < dernier.debut && !!sosOuEnEst(dernier).fin;
      const suivi = (retard && sos.quand) || unAutre ? null : dernier;
      if (suivi) { await sosFenetre(suivi, { notif: true }); return; }
      if (retard) { sosRetardFenetre(retard); return; }
      if (sos.fini) { await sosFenetre({ debut: sos.quand, ...sos.fini }, { notif: true }); return; }
      videosSeTaisent();
      const reponse = fenetreSos(session.family.name, quandSos(sos.quand), false, (a) => { sosAncienFen = a; });
      const choix = await reponse.finally(() => { sosAncienFen = null; });
      if (session !== ici || choix === 'place') return;
      // Réseau lent : sa fiche a pu dire entre-temps, ou dira plus tard, que ce SOS n'était jamais parti. Pas deux fois.
      sosRetardAvantFiche = { quand: sos.quand, repondu: !!choix };
      if (choix !== true) return;
      await rappelerTablette();
      return;
    }
    // Déjà en appel : on le dit tout de suite, sans demander « Rappeler ? » pour rien.
    if (tabletteOccupee()) { notice(`${session.family.name} est déjà en appel. Réessayez dans un moment.`); return; }
    if (telephonePossible()) {
      if (!await questionAppel(`${mot} ${session.family.name} par téléphone ?`, 'Appeler')) return;
      $('tile-phone').click();
      return;
    }
    // Tablette hors ligne ou déjà en appel : on le dit, au lieu de ne rien faire (revue du 04/12).
    // Fiches de la famille pas encore arrivées (notification touchée, appli fermée) : on les attend un peu.
    if (appelImpossible()) await Promise.race([membresServeur, new Promise((r) => { setTimeout(r, 4000); })]);
    if (session !== ici) return; // déconnecté, ou autre famille
    if (appelImpossible() && sansInternet()) { appelSansReseau(() => offerCallBack(null, mot)); return; }
    if (appelImpossible()) { notice(`La tablette ${deOuD(session.family.name)}${session.family.name} ne peut pas recevoir d'appel pour le moment.`); return; }
    if (!await questionAppel(`${mot} ${session.family.name} en vidéo ?`, 'Appeler')) return;
    appelConfirme = true;
    $('tile-call').click();
  } finally {
    rappelOuvert = false;
    sosSuivre();
  }
}
// « Rappeler <Prénom> » d'une fenêtre SOS (déjà confirmé par ce toucher) : téléphone si la tablette a un numéro, sinon
// vidéo. Le choix se fait après l'appui : la fiche de la tablette a eu le temps d'arriver.
let rappelDuSos = false;
// Par téléphone : la tablette a un numéro, et ce proche aussi. Sans le sien (à l'étranger, pas encore confirmé), elle ne
// décrocherait pas : on rappelle en vidéo, au lieu de lui demander son numéro puis un code en plein SOS (01/01).
const telephonePossible = () => !!numeroTablette() && !$('tile-phone').classList.contains('tile-off') && !$('tile-phone').dataset.sansNumero;
async function rappelerTablette(video = false) {
  if (!session || currentCall || callStarting) return;
  const ici = session.fid;
  const nom = session.family.name;
  if (!video && telephonePossible()) {
    // SOS qui court : la tablette appelle sans arrêt, elle est donc « déjà en appel », mais elle laisse la place au proche
    // qui la rappelle (26/12). On lisait « déjà en appel », la fenêtre partie et rien de composé (4e passe, 01/01).
    const s = sosDeLaTablette();
    rappelDuSos = !!s && !sosOuEnEst(s).fin;
    try { $('tile-phone').click(); } finally { rappelDuSos = false; }
    return;
  }
  // Pas de réseau sur ce téléphone : dit tout de suite, sans 15 s d'attente ni accuser la tablette (Tanguy, 31/12).
  const sansReseau = () => appelSansReseau(() => rappelerTablette(video));
  if (sansInternet()) { sansReseau(); return; }
  // Une sonnerie qui finit (SOS) libère la tablette en quelques secondes : on l'attend un peu. Dit à l'écran : la fenêtre
  // vient de se fermer, et rien ne bougeait pendant 15 s (31/12).
  const attendre = appelImpossible() || tabletteOccupee();
  if (attendre) toast(`On essaie de joindre ${nom}…`, 16_000);
  for (let i = 0; i < 60 && !sansInternet() && $('incoming').hidden && (appelImpossible() || tabletteOccupee()); i++) await new Promise((r) => { setTimeout(r, 250); });
  if (attendre) $('toast').hidden = true;
  if (session?.fid !== ici || currentCall || callStarting || !$('incoming').hidden) return; // Mamie rappelle d'elle-même, ou autre famille
  if (sansInternet()) { sansReseau(); return; }
  if (appelImpossible()) { notice(`La tablette ${deOuD(nom)}${nom} ne peut pas recevoir d'appel pour le moment.`); finNatif(); return; }
  if (tabletteOccupee()) { notice(`${nom} est déjà en appel. Réessayez dans un moment.`); finNatif(); return; }
  appelConfirme = true;
  $('tile-call').click();
}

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
let sosAncienFen = null; // fenêtre d'un SOS d'avant (« Hier… Personne n'a pu répondre. ») : un SOS qui court prend sa place
let sosFen = null; // fenêtre SOS ouverte : { debut, s, notif, cle, maj }
let sosRetour = null; // réponse du serveur à « Je m'en occupe » : { debut, fin, uid, nom, message }
let sosDemande = null; // { debut, erreur } : demande en cours (erreur : '' tant qu'elle attend)

// Le SOS de la tablette s'il a moins de 30 min (horloge de la tablette : 2 min d'avance tolérées), sinon null.
function sosDeLaTablette() {
  const s = tabletMembers.map((m) => m.sos).filter((x) => x && Number.isSafeInteger(x.debut) && x.debut > 0)
    .sort((a, b) => b.debut - a.debut)[0];
  if (!s) return null;
  const age = heureServeur() - s.debut; // jamais l'heure du téléphone : en retard de 3 min, il cachait le SOS (25/12)
  return age < SOS_SUIVI_MS && age > -2 * 60_000 ? s : null;
}
// La notification parle-t-elle d'un SOS jamais parti (internet coupé) ? La tablette l'a écrit sur sa fiche : sosRetard =
// { debut, sur, envoi }. quand vaut 0 si l'heure de la tablette n'était pas sûre (functions/sos-retard.js).
// Négatif : -envoi, d'une ligne de la cloche sans heure sûre (notifs.js).
function sosJamaisParti(quand) {
  return tabletMembers.map((m) => m.sosRetard).find((r) => r && r.envoi > 0 && (quand < 0 ? r.envoi === -quand
    : quand ? r.debut === quand : heureServeur() - r.envoi < SOS_RETARD_REVIENT_MS)) || null;
}
// Sa fenêtre revient à chaque ouverture de l'appli, 24 h au plus, tant que ce proche n'a pas touché « Rappeler »,
// « Plus tard » ou la croix (Tanguy, 31/12 : la notification touchée, puis l'appli quittée, on ne la revoyait plus).
// Le Retour du téléphone ou un toucher à côté ne répond pas : elle revient à l'ouverture suivante. Elle attend que
// l'écran soit libre (jamais par-dessus un appel, une autre fenêtre ou un envoi commencé) et laisse sa place à un SOS
// qui court ou à une notification touchée.
const SOS_RETARD_REVIENT_MS = 24 * 3600_000;
const SOS_RETARD_ATTENTE_MS = 2000;
let sosRetardPret = null; // la session dont l'ouverture est finie : le lien touché passe d'abord (enterApp)
let sosRetardMinuterie = 0;
let sosRetardFen = null; // ouverte : { envoi, fermer }
let sosRetardRemis = 0; // envoi de celle fermée sans réponse : pas avant la prochaine ouverture
let sosRetardVu = 0; // envoi de la dernière répondue ici, si le téléphone refuse de le garder
let sosRetardAvantFiche = null; // fenêtre montrée avant que la fiche arrive : { quand (0 sans heure sûre), repondu }
const sosRetardCle = () => `papote.sosRetardVu.${session.fid}.${session.uid}`;
function sosRetardRepondu(r) {
  sosRetardVu = r.envoi;
  try { localStorage.setItem(sosRetardCle(), String(r.envoi)); } catch (e) { /* navigation privée : sosRetardVu */ }
}
function sosRetardSansReponse() {
  if (!session || sosRetardPret !== session || membresDuCache || session.member?.role === 'tablette' || enDeuil()) return null;
  const r = tabletMembers.map((m) => m.sosRetard).filter((x) => x && x.envoi > 0).sort((a, b) => b.envoi - a.envoi)[0];
  if (!r || r.envoi === sosRetardRemis || r.envoi === sosRetardVu) return null;
  const age = heureServeur() - r.envoi;
  if (age > SOS_RETARD_REVIENT_MS || age < -10 * 60_000) return null;
  const vue = sosRetardAvantFiche;
  if (vue && (vue.quand ? r.debut === vue.quand : !r.sur)) {
    sosRetardAvantFiche = null;
    if (vue.repondu) sosRetardRepondu(r); else sosRetardRemis = r.envoi;
    return null;
  }
  // Arrivé dans la famille depuis, ou un autre SOS parti depuis : celui-ci n'est plus d'actualité.
  const arrivee = toDate(allMembers.find((m) => m.id === session.uid)?.joinedAt);
  if (arrivee && arrivee.getTime() > r.envoi) return null;
  if (tabletMembers.some((m) => m.sos?.debut > (r.sur ? r.debut : r.envoi))) return null;
  try { if (localStorage.getItem(sosRetardCle()) === String(r.envoi)) return null; } catch (e) { /* rien de gardé */ }
  return r;
}
function sosRetardSuivre() {
  clearTimeout(sosRetardMinuterie);
  const r = sosRetardFen ? null : sosRetardSansReponse();
  if (!r) return;
  const libre = !currentCall && !callStarting && !rappelOuvert && !sosFen && !appelDuLien
    && ['loading', 'call', 'incoming', 'viewer'].every((id) => $(id).hidden)
    && !document.querySelector('.dialog-back:not(.closing), .guide-back, #configurer, .sheet:not([hidden]), .editing')
    && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  if (libre) sosRetardFenetre(r); else sosRetardMinuterie = setTimeout(sosRetardSuivre, SOS_RETARD_ATTENTE_MS);
}
async function sosRetardFenetre(r) {
  const ici = session;
  let api = null;
  videosSeTaisent();
  const reponse = fenetreSos(session.family.name, r.sur ? quandSos(r.debut) : '', true, (a) => { api = a; });
  const fen = { envoi: r.envoi, fermer: () => { sosRetardFen = null; api?.fermer('place'); } };
  sosRetardFen = fen;
  const choix = await reponse;
  if (sosRetardFen === fen) sosRetardFen = null;
  if (session !== ici) return;
  if (choix === true || choix === 'non') sosRetardRepondu(r);
  else if (choix !== 'place') sosRetardRemis = r.envoi;
  if (choix === true && !rappelOuvert) {
    rappelOuvert = true;
    try { await rappelerTablette(); } finally { rappelOuvert = false; }
  }
  sosSuivre();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  sosRetardRemis = 0;
  sosRetardSuivre();
});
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
    const detail = e.message || (e.fin === 'repondu' && e.uid === session.uid ? 'Vous avez répondu.' : e.fin === 'repondu' && e.nom ? `${e.nom} a répondu.` : moi ? 'C\'est noté.' : '');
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
    cle: `cours|${s.debut}|${attente}|${erreur}|${notif}`,
    titre: `${nom} a appuyé sur SOS`,
    texte: quand ? `${quand}. ${suite}` : suite,
    boutons: [
      { label: `Rappeler ${nom}`, value: 'rappeler', cls: 'primary' },
      { label: attente ? 'Un instant…' : 'Je m\'en occupe', cls: `secondary sos-prendre${attente ? ' en-cours' : ''}`, action: (b) => sosPrendre(s, b) },
      { label: 'Plus tard', value: false, cls: 'secondary' },
    ].map((b) => ({ ...b, disabled: attente && !!b.action })),
  };
}
// « Je m'en occupe » : une seule demande (bouton coupé dès le toucher), la fenêtre dit la réponse. « Rappeler » reste
// touchable : sur un réseau lent, l'attente durait plus d'une minute, tous les boutons grisés.
async function sosPrendre(s, bouton) {
  // Une demande pour ce SOS-ci. Celle d'un SOS d'avant, encore en route sur un réseau lent, ne bloque pas le nouveau.
  if (sosDemande?.debut === s.debut && !sosDemande.erreur) return;
  const demande = sosDemande = { debut: s.debut, erreur: '' };
  bouton.disabled = true;
  bouton.textContent = 'Un instant…';
  bouton.classList.add('en-cours');
  try {
    const r = (await httpsCallable(getFunctions(getApp(), 'europe-west1'), 'sosJeMenOccupe', { timeout: 20_000 })({ fid: session.fid, debut: s.debut })).data || {};
    if (sosDemande !== demande) return;
    if (r.ok) sosRetour = { debut: s.debut, fin: 'pris', uid: session.uid, nom: r.nom || '', message: '' };
    else if (r.raison === 'deja') sosRetour = { debut: s.debut, fin: 'pris', uid: r.uid || '', nom: r.nom || '', message: r.message || '' };
    else sosRetour = { debut: s.debut, fin: r.fin || 'termine', uid: r.uid || '', nom: r.nom || '', message: r.fin ? '' : (r.message || '') };
    sosDemande = null;
  } catch (e) {
    console.warn('« Je m\'en occupe » non enregistré', e);
    if (sosDemande !== demande) return;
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
  if (recent && recent.debut > Math.max(sosFen.debut, sosFen.apres)) {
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
  if (c.cle.startsWith('fin|') && !(sosFen.apres > s.debut)) sosVuNoter({ fid: session.fid, debut: s.debut, fin: true });
}
// Ouvre la fenêtre du SOS ; « Rappeler » lance l'appel une fois la fenêtre fermée.
async function sosFenetre(s, { notif = false } = {}) {
  if (sosFen) return;
  videosSeTaisent();
  const c = sosContenu(s, notif);
  // apres : un SOS plus récent, déjà fini, quand on regarde celui d'avant depuis la cloche. La fenêtre n'y saute pas.
  const recent = sosDeLaTablette();
  const apres = recent && recent.debut > s.debut && sosOuEnEst(recent).fin ? recent.debut : 0;
  sosFen = { debut: s.debut, s, notif, cle: c.cle, apres, ...fenetreSosSuivie(c) };
  if (!apres) sosVuNoter({ fid: session.fid, debut: s.debut, fin: c.cle.startsWith('fin|') });
  let choix = false;
  try { choix = await sosFen.fin; } finally { sosFen = null; }
  if (choix === 'rappeler') await rappelerTablette();
}
// Appelée à chaque nouvelle fiche des membres ou de la famille : ouvre la fenêtre d'un SOS qui court et que ce
// téléphone n'a pas encore montré ; un SOS fermé par « Plus tard » qui se termine ensuite est dit une fois.
function sosSuivre() {
  if (!session || session.member?.role === 'tablette') return;
  setTimeout(sosRetardSuivre, 0); // après la fenêtre d'un SOS qui court, jamais par-dessus
  if (sosFen) { sosMaj(); return; }
  const s = sosDeLaTablette();
  // Notification de son appel touchée, il arrive : la fenêtre s'ouvrait par-dessus « Connexion… » (01/01).
  if (!s || currentCall || answerPending) return;
  // « Appeler … ? », « Rappeler … ? » ou « Autoriser » encore à l'écran, rien n'est parti : un SOS qui court passe
  // devant (01/01 : sa fenêtre ne s'ouvrait pas, et plus du tout s'il finissait pendant ce temps).
  const question = questionAppelOuverte || !!cederAppel || !!sosAncienFen;
  if ((callStarting || rappelOuvert) && !question) return;
  const e = sosOuEnEst(s);
  const fini = !!e.fin;
  const vu = sosVuLire();
  const dejaVu = vu && vu.fid === session.fid && vu.debut === s.debut;
  // La fin d'un SOS (dite dans les 30 min, sosDeLaTablette) n'est jamais redite à celui qui a répondu ou s'en occupe :
  // il le sait (Tanguy, 11/12 : « Tanguy a répondu » affiché à Tanguy un quart d'heure après). Notée vue, sans fenêtre.
  if (fini && dejaVu && !vu.fin && e.uid === session.uid) {
    sosVuNoter({ fid: session.fid, debut: s.debut, fin: true });
    return;
  }
  if (fini && question) return; // sa fin attend
  if ((!fini && !dejaVu) || (fini && dejaVu && !vu.fin)) {
    cederAppel?.();
    if (questionAppelOuverte) { questionAppelOuverte = false; fermerFenetre(); }
    sosRetardFen?.fermer();
    sosAncienFen?.fermer('place');
    sosFenetre(s);
  }
}
// ?sos=1&quand=<ms> d'une adresse « Rappeler » : { quand } (0 si l'heure manque), ou null pour un appel manqué ordinaire.
function sosDe(params) {
  return params.get('sos') === '1' ? { quand: /^\d{1,15}$/.test(params.get('quand') || '') ? Number(params.get('quand')) : 0 } : null;
}
// « Aujourd'hui à 14:32 », « Hier à 09:05 », « Le lundi 17 novembre à 22:10 » ; '' sans heure.
function quandSos(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const hm = heureFr(d).replace(/ /g, '\u00a0'); // « 11 h 04 » jamais coupé en fin de ligne
  const jour = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(new Date()) - jour(d)) / 86_400_000);
  if (ecart === 0) return `Aujourd'hui à ${hm}`;
  if (ecart === 1) return `Hier à ${hm}`;
  return `Le ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ')} à ${hm}`;
}
// Écran d'appel de l'app Android (?appeler=video) : l'appel déjà confirmé dans Chrome part dès que la tablette
// est connue (la tuile reste grisée tant que sa fiche n'est pas arrivée).
let appelDuLien = false; // il attend la tablette : aucune fenêtre ne s'ouvre d'elle-même devant lui
async function appelerDesQuePossible() {
  const ici = session?.fid;
  appelDuLien = true;
  for (let i = 0; i < 60 && (!session || session.fid === ici) && appelImpossible() && !sansInternet(); i++) await new Promise((r) => setTimeout(r, 250));
  appelDuLien = false;
  if (session?.fid !== ici) return; // autre famille ouverte pendant l'attente : ce n'est pas elle qu'on voulait appeler (01/01)
  if (sansInternet()) { appelSansReseau(appelerDesQuePossible); return; }
  if (appelImpossible()) {
    notice(`La tablette ${deOuD(session.family.name)}${session.family.name} ne peut pas recevoir d'appel pour le moment.`);
    finNatif();
    return;
  }
  if (tabletteOccupee()) {
    notice(`${session.family.name} est déjà en appel. Réessayez dans un moment.`);
    finNatif();
    return;
  }
  appelConfirme = true;
  $('tile-call').click();
}
// App déjà ouverte : le service worker la prévient au lieu de la rouvrir.
navigator.serviceWorker?.addEventListener('message', (e) => {
  // « Sonnez-vous pour cet appel ? » (web/sw.js, appliSonne ; relecture du lot v, 10/12) : oui seulement si cette fenêtre
  // est à l'écran, connectée, et ouverte sur la famille qui appelle. La notification ne se tait que sur ce « oui » :
  // ouverte sur une autre famille ou sur la page de connexion, l'appli ne sonne pas, c'est donc la notification qui sonne.
  if (e.data && e.data.type === 'sonnez-vous') {
    const fidAppel = String(e.data.fid || '');
    // Et seulement si elle sonne vraiment pour cet appel (01/01) : réseau endormi, autre appel en cours ou son bloqué,
    // elle disait oui et le téléphone restait muet. L'appel peut arriver juste après sa notification : 0,5 s d'attente.
    const ici = () => !!session?.fid && !!session.family && document.visibilityState === 'visible' && (!fidAppel || fidAppel === session.fid);
    const cid = String(e.data.cid || '');
    const port = e.ports?.[0];
    const limite = Date.now() + 500;
    const dire = () => {
      const oui = ici() && sonneIci(cid);
      if (!oui && ici() && Date.now() < limite) { setTimeout(dire, 50); return; }
      try { port?.postMessage(oui); } catch (err) { /* rien */ }
    };
    dire();
    return;
  }
  const url = e.data && e.data.type === 'appel-ouvert' ? String(e.data.url || '') : '';
  if (url) ouvrirSansRecharger(url);
});

// Notification touchée (ou lien), l'appli déjà ouverte : fait ce qu'elle dit sans recharger la page, donc sans couper
// un appel ou un envoi en cours. Service worker (message « appel-ouvert ») et applis Papote (window.papoteOuvrir).
function ouvrirSansRecharger(url) {
  if (url && new URL(url, location.origin).searchParams.get('sonnerie') === 'ok') { sonnerieConfirmee(); return; }
  // Appel à prendre ou à rendre, l'appli ouverte mais pas encore dans la famille (page d'invitation, « Vos
  // informations », chargement) : la page repart avec cet appel, comme à l'ouverture (30/12 : rien ne se passait).
  if (url && !session && /[?&](appel|rappeler)=/.test(url) && isRealAccount(auth.currentUser)) { location.assign(url); return; }
  // De même toute notification touchée pendant le chargement : Papote s'ouvrait sur l'autre famille, sans la photo (01/01).
  if (url && !session && !$('loading').hidden && /[?&]famille=/.test(url) && isRealAccount(auth.currentUser)) { location.assign(url); return; }
  // Notification d'une autre famille, l'appli déjà ouverte : on bascule dessus. Même si elle n'est pas dans la liste
  // lue à l'ouverture (acceptée depuis, 30/12) : l'entrée relit ses familles, et reste dans une des siennes sinon.
  const famille = url && new URL(url, location.origin).searchParams.get('famille');
  if (famille && session && famille !== session.fid) {
    // En communication : changer de famille maintenant mélangeait l'écran d'appel et la famille suivante (30/12).
    fermerQuestionsAppel(); // « Appeler Mamie ? » n'est pas un appel : elle laisse la place, même à l'autre famille
    if (currentCall || callStarting) {
      // La notification a disparu en la touchant : son appel (ou son SOS) est pris dès que celui-ci finit (01/01).
      const urgent = /[?&](appel|rappeler)=/.test(url);
      if (urgent) lienApresAppel = { url, quand: Date.now(), appel: /[?&]appel=/.test(url) };
      if (urgent && liaisonPerdue) { laisserLaPlace(); return; }
      toast(urgent ? 'Un appel est en cours. Raccrochez pour passer à l\'autre.' : 'Un appel est en cours. Raccrochez, puis réessayez.', urgent ? 5000 : undefined);
      return;
    }
    quitterFin();
    reglagesPending = url.includes('reglages');
    abonnementPending = url.includes('abonnement=1');
    envoyerPending = url.includes('envoyer=photo');
    voirPending = voirDe(new URL(url, location.origin).searchParams);
    postPending = postDe(new URL(url, location.origin).searchParams);
    rappelerPending = url.includes('rappeler=1');
    sosPending = sosDe(new URL(url, location.origin).searchParams);
    // Appel d'une autre famille (passe notifications, 10/12) : on bascule, puis on répond comme à l'ouverture.
    const cidAutre = new URL(url, location.origin).searchParams.get('appel');
    // Fenêtre d'envoi ou photo en grand de la famille d'avant : refermées tout de suite, ce qui est commencé est gardé. « Envoyer »
    // touché pendant le changement partait dans la nouvelle famille (1/01).
    closeSheets(true);
    closeViewer();
    try { if (window.papoteChat?.estOuvert?.()) window.papoteChat.fermer(); } catch (e) { /* bulle pas chargée */ } // elle parlait de l'autre tablette
    fermerQuestions(); // elles parlaient de l'autre famille
    saveFamilyId(famille);
    enterApp();
    if (cidAutre) answerOnArrival(cidAutre);
    return;
  }
  // « Mamie a vu votre photo » touchée le premier jour : ce retour ouvrait « La tablette est arrivée » juste avant, et la
  // notification se perdait dessous. Elle passe d'abord, comme à l'ouverture ; les questions reviennent au retour suivant.
  const questions = document.querySelector('.intro-back');
  if (questions?.dataset.page === 'arrivee' && /[?&](voir|envoyer|abonnement)=/.test(url)) questions.papoteRetirer();
  if (url.includes('rappeler=1') && session) offerCallBack(sosDe(new URL(url, location.origin).searchParams));
  if (url.includes('abonnement=1') && session) ouvrirAbonnement();
  if (url.includes('envoyer=photo') && session && !sansAbonnement()) openAdd('photo');
  // « X veut rejoindre la famille », appli déjà ouverte sur cette famille : l'écran des proches (10/12).
  const voir = url && voirDe(new URL(url, location.origin).searchParams);
  if (voir && session) voirDesQuePossible(voir, 12, postDe(new URL(url, location.origin).searchParams));
  const cid = url && new URL(url, location.origin).searchParams.get('appel');
  if (cid && session) answerOnArrival(cid);
}

// Applis Android et iPhone (relecture 24/12, A8) : une notification touchée pendant que la page est affichée passe
// par ici au lieu de recharger toute la page (qui coupait l'appel vidéo en cours). Vrai = fait ici ; faux = l'appli
// recharge comme avant (connexion par lien, adresse inconnue, pas encore connecté).
// post (« Mamie a vu votre photo », réactions) et quand (SOS) manquaient : ces notifications rechargeaient tout (30/12).
const PARAMS_SANS_RECHARGER = new Set(['famille', 'voir', 'post', 'envoyer', 'rappeler', 'sos', 'quand', 'appel', 'sonnerie', 'abonnement']);
window.papoteOuvrir = (lien) => {
  try {
    const u = new URL(String(lien || ''), location.origin);
    if (u.origin !== location.origin || !session) return false;
    const noms = [...u.searchParams.keys()];
    if (!noms.length || noms.some((n) => !PARAMS_SANS_RECHARGER.has(n))) return false;
    if (u.searchParams.get('abonnement') && u.searchParams.get('abonnement') !== '1') return false;
    ouvrirSansRecharger(u.href);
    return true;
  } catch (e) {
    return false;
  }
};

// Mamie n'a pas répondu : proposer de lui laisser un petit message vidéo à la place.
async function offerVideoMessage(reason) {
  const name = session.family.name;
  const quoi = reason === 'declined' ? 'ne peut pas répondre pour le moment' : "n'a pas répondu";
  if (!await questionAppel(`${name} ${quoi}. Lui laisser un message vidéo ?`, 'Filmer')) return;
  // La feuille d'envoi s'ouvre là où l'on était (l'accueil) : « Fermer » y ramène, au lieu d'une page Vidéos
  // jamais demandée (banc utilisateurs du 19/11).
  // Le titre dit pour qui et pourquoi : « Envoyer une vidéo » tout court faisait croire à une erreur d'écran juste
  // après l'appel (tests du 21/11 : Léa, Thomas).
  openAdd('video', `Message vidéo pour ${name}`);
  // Comme le bouton « Filmer » : l'appareil photo du téléphone, après la même vérification (appel, autorisation).
  if (!$('sheet-post').hidden) filmer();
}

// Raccrocher, même pendant le démarrage : l'appel est annulé, la caméra s'éteint.
function hangupCall() {
  stopTonalite();
  const abort = callAbort;
  callAbort = null;
  if (abort) abort.abort();
  if (currentCall) currentCall.hangup();
}

// L'app fermée : on raccroche. Passer en arrière-plan ne coupe pas l'appel.
window.addEventListener('pagehide', hangupCall);

// C'est moi qui raccroche : l'écran se ferme tout de suite (pas de « Appel terminé » à attendre).
// « Couper le micro » (ap12, Tanguy 19/12) : un toucher coupe, un autre remet. Visible dès que l'appel est établi.
function montrerMicro(visible) {
  $('call-micro').hidden = !visible;
  $('call-micro').setAttribute('aria-pressed', 'false');
  $('call-micro').setAttribute('aria-label', 'Couper le micro');
  $('call-micro-etat').hidden = true;
}
$('call-micro').addEventListener('click', () => {
  if (!currentCall || !currentCall.micro) return;
  const coupe = $('call-micro').getAttribute('aria-pressed') !== 'true';
  $('call-micro').setAttribute('aria-pressed', String(coupe));
  $('call-micro').setAttribute('aria-label', coupe ? 'Remettre le micro' : 'Couper le micro');
  $('call-micro-etat').hidden = !coupe;
  currentCall.micro(coupe);
});
$('call-hangup').addEventListener('click', () => {
  // Réponse à Mamie encore en route (pas d'appel à annuler) : elle sera raccrochée dès qu'elle est prise.
  // Rien n'est encore écrit : elle ne l'est pas, et le prochain appel sonne tout de suite (un micro ou un réseau lent
  // bloquait tout plus d'une minute, 2e essai du SOS compris). Mamie continue de sonner chez les autres.
  if (reponse && !currentCall) {
    const r = reponse;
    const call = appelsVus.find((c) => c.id === r.id);
    r.abandonne = true;
    reponse = null;
    callStarting = false;
    ecartes.add(r.id);
    if (call && call.calleeUid === session?.uid) declineIncoming(session.fid, r.id); // c'est moi qu'elle appelait
  }
  answerPending = null; // appel attendu depuis la notification : il ne se décroche plus tout seul en arrivant
  hangupCall();
  leaveCallScreen();
  tuileLibre();
  reprendreSonnerie();
  sosSuivre();
});
// Appel fini de notre côté : la tuile redevient « Appel vidéo » tout de suite, sans attendre que la
// tablette se dise libre (« Déjà en appel » restait affiché plusieurs secondes, relecture du 28/10).
function tuileLibre() {
  tabletInCall = false;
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
// sa largeur), coupés surtout en bas pour garder le visage ; un fond crème uni remplit ce qui reste (09/12, Tanguy :
// « le faux flou derrière, il faut l'enlever et juste mettre crème » ; avant, la même vidéo agrandie et floutée).
// Si l'écran et l'image ont presque la même forme, elle remplit tout l'écran (.remplit).
// Téléphone couché (Tanguy, 07/12 : « ça zoome un peu trop Mamie et on perd beaucoup le bas ») : 10 % au plus,
// coupés autant en haut qu'en bas. Téléphone debout : 40 % coupés sur les côtés depuis le 09/12 (25 avant : Mamie
// tenait dans un carré au milieu de l'écran, « petite » ; plein écran refusé par Tanguy, « je vais rien voir »).
// Elle prend maintenant plus de la moitié de la hauteur et garde les 60 % du milieu de son image.
const COUPE_MAX = 0.40;
const COUPE_MAX_COUCHE = 0.10;
const cadrerImage = () => {
  const video = $('call-remote');
  const call = $('call');
  const W = call.clientWidth;
  const H = call.clientHeight;
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h || !W || !H) return;
  const entiere = Math.min(W / w, H / h);
  const remplie = Math.max(W / w, H / h);
  const echelle = Math.min(remplie, entiere / (1 - (W > H ? COUPE_MAX_COUCHE : COUPE_MAX)));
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
  // Ce qui dépasse est coupé moitié en haut, moitié en bas (avant : deux tiers en bas, on perdait le bas de Mamie).
  video.style.top = `${(H - hauteur) / 2}px`;
};
for (const evenement of ['playing', 'resize', 'emptied']) $('call-remote').addEventListener(evenement, cadrerImage);
window.addEventListener('resize', cadrerImage);
// Sa propre image, en petit : elle a la forme de ce qui part vraiment (debout quand le téléphone est tenu debout et que
// la tablette sait le montrer, couchée sinon).
const formeMonImage = () => {
  const v = $('call-local');
  $('call-local').classList.toggle('debout', v.videoHeight > v.videoWidth);
};
for (const evenement of ['loadedmetadata', 'resize', 'emptied']) $('call-local').addEventListener(evenement, formeMonImage);

// « Retourner » pendant un appel vidéo (Tanguy, 13/12 : « pouvoir filmer de l'autre côté ») : la caméra du dos montre
// à Mamie ce que le proche a devant lui (le jardin, un gâteau, les enfants). Le bouton n'apparaît que si le téléphone
// a au moins deux caméras (un ordinateur n'en a souvent qu'une) et que sa caméra part vers la tablette.
let deuxCameras = null; // null : pas encore regardé ; la liste n'a les caméras qu'une fois la caméra autorisée
async function aDeuxCameras() {
  if (deuxCameras !== null) return deuxCameras;
  try {
    const liste = await navigator.mediaDevices.enumerateDevices();
    const n = liste.filter((d) => d.kind === 'videoinput').length;
    // Liste vide de noms : caméra pas encore autorisée, la réponse n'est pas sûre ; on regardera au prochain appel.
    if (liste.some((d) => d.kind === 'videoinput' && d.label)) deuxCameras = n >= 2;
    return n >= 2;
  } catch (e) { return false; }
}
async function majRetourner() {
  const b = $('call-retourner');
  const possible = !$('call').hidden && !!currentCall && !!currentCall.retourner && !!$('call-local').srcObject;
  b.hidden = !(possible && await aDeuxCameras());
}
$('call-local').addEventListener('loadedmetadata', majRetourner);
let retournement = false;
$('call-retourner').addEventListener('click', async () => {
  const b = $('call-retourner');
  // Plus d'appel (fin pendant le toucher) : le bouton s'en va plutôt que de ne rien faire.
  if (!currentCall || !currentCall.retourner) { b.hidden = true; return; }
  if (retournement) return;
  retournement = true;
  const touche = Date.now();
  b.setAttribute('aria-busy', 'true');
  const appel = currentCall;
  try {
    const change = await appel.retourner();
    if (appel !== currentCall) return;
    const dos = appel.faceCamera() === 'environment';
    $('call-local').classList.toggle('dos', dos);
    b.setAttribute('aria-label', dos ? 'Revenir à la caméra de face' : 'Retourner la caméra');
    if (!change) {
      // Le téléphone n'a pas ouvert l'autre caméra : on le dit sur l'image, calmement, puis ça s'efface.
      setCallStatus('L\'autre caméra ne s\'est pas ouverte.');
      setTimeout(() => { if ($('call-status').textContent === 'L\'autre caméra ne s\'est pas ouverte.') setCallStatus(''); }, 3000);
    }
  } catch (err) {
    reportCallIncident('retourner', `${err && err.name}: ${err && err.message}`);
    if (appel === currentCall) {
      setCallStatus('La caméra n\'a pas pu changer. Réessayez dans un instant.');
      setTimeout(() => { if (/pas pu changer/.test($('call-status').textContent)) setCallStatus(''); }, 3000);
    }
  } finally {
    // Double appui sur un téléphone rapide : le 2e toucher arrivait après le changement et remettait la première caméra.
    setTimeout(() => { retournement = false; }, Math.max(0, 600 - (Date.now() - touche)));
    b.removeAttribute('aria-busy');
  }
});

let allMembers = [];

// 30 proches au plus par famille (la tablette ne compte pas) : vérifié aussi par les règles.
const MAX_PROCHES = 30;
let familyFull = false;

// Réglages d'un proche qui n'a pas installé la tablette : dire qui peut la régler.
function renderTabletOwnerNote() {
  if (!session) return;
  // Abonnement et réglages de la tablette : tout responsable (propriétaire et responsables nommés).
  $('tablet-owner-note').hidden = amFamilyAdmin();
  // Tous les responsables, pas seulement celui qui a créé la famille : n'importe lequel peut le faire (31/12).
  const noms = nomsResponsables();
  $('tablet-owner-text').textContent = noms.length
    ? `Ils se changent depuis le téléphone d'un responsable : ${noms.length > 1 ? `${noms.slice(0, -1).join(', ')} ou ${noms[noms.length - 1]}` : noms[0]}.`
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
  // Trois lignes courtes, chiffres en gras (Tanguy, 15/12 : la phrase d'avant était trop chargée).
  const ligne = (nombre, texte) => {
    const p = document.createElement('span');
    p.className = 'appels-ligne';
    if (nombre !== null) { const b = document.createElement('strong'); b.textContent = nombre; p.append(b, ' '); }
    p.append(texte);
    return p;
  };
  const lignes = [
    n ? ligne(n, `proche${pluriel(n, '', 's')} joignable${pluriel(n, '', 's')} par la tablette`)
      : ligne(null, 'Aucun proche joignable par la tablette : chacun ajoute son numéro de portable dans Réglages, « Mon profil »'),
    n && sans ? ligne(sans, `proche${pluriel(sans, '', 's')} sans numéro de portable`) : null,
    !proches.some((m) => typeof m.recoitAppels === 'boolean') ? null
      : notifs ? ligne(notifs, `téléphone${pluriel(notifs, ' reçoit', 's reçoivent')} les notifications de Papote`)
        : ligne(null, 'Aucun téléphone ne reçoit les notifications de Papote'),
  ].filter(Boolean);
  el.replaceChildren(...lignes);
  // Une seule liste d'ordre (Tanguy, 30/11) : « Appeler » et le SOS suivent le même ordre, réglé dans les Réglages ;
  // ce lien y mène depuis la liste de la famille (6 proches sur 9 le cherchaient ici, banc du 30/11).
  // Un vrai petit bouton, pour les responsables seulement (la carte leur est réservée).
  if (n && amFamilyAdmin()) {
    // Une ligne calme comme celles de « La tablette » (icône, titre, chevron), pas un bouton (Tanguy, 23/12 : il
    // ressemblait trop à « Voir les 30 membres » et « Gérer » stressait).
    // Le même bouton d'un dessin à l'autre (balayage fluide du lot X, 23/12) : refait à chaque changement de la
    // famille (un proche retiré), il réapparaissait d'un coup.
    if (!lienOrdreAppel) {
      const lien = document.createElement('button');
      lien.type = 'button'; lien.className = 'ordre-appel-btn';
      // Le même dessin que la ligne « Ordre d'appel et SOS » de « La tablette », où ce bouton mène (Tanguy, 25/12).
      lien.innerHTML = '<span class="rg-ico" aria-hidden="true"><svg><use href="#i-sos"/></svg></span>'
        + '<span class="ordre-appel-texte"><span class="rg-titre">Ordre d\'appel</span><span>Pour les appels et le SOS</span></span>'
        + '<svg class="rg-chev" aria-hidden="true"><use href="#i-chev"/></svg>';
      // Un seul toucher : la carte s'ouvre directement sur la liste à ranger (pas seulement la ligne à retoucher).
      lien.addEventListener('click', () => {
        carteReglages('sos-ordre-card')();
        const carte = $('sos-ordre-card');
        if (!carte.hidden && !carte.classList.contains('editing')) carte.querySelector('.setting-modify').click();
      });
      lienOrdreAppel = lien;
    }
    el.append(lienOrdreAppel);
  }
}
let lienOrdreAppel = null;

function renderMembers(all) {
  allMembers = all;
  if (session?.family) renderRetard(); // un proche lit qui peut régler
  renderTelEncart(); // un proche vient de donner (ou de retirer) son numéro
  // « Qui paie » (page « Abonnement et paiement ») nomme le payeur : la liste vient d'arriver ou de changer.
  if (session?.family) renderPayeur(amFamilyAdmin(), session.family.abonnement);
  majSupprimerCompte();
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
  // Famille complète (Tanguy, 31/12) : plus d'e-mail ni de lien grisés, une seule carte et « Voir les membres ».
  $('invite-full').hidden = !familyFull;
  $('invite-full-texte').textContent = `30 proches au maximum. ${amFamilyAdmin() ? 'Retirez un membre' : 'Un responsable peut retirer un membre'} pour en inviter un autre.`;
  $('view-invite').classList.toggle('famille-complete', familyFull);
  // Vraiment désactivés (pas seulement estompés) : rien à toucher, et le bouton n'est plus pris pour un bouton illisible.
  $('invite-email').disabled = familyFull;
  $('form-invite').querySelector('button[type=submit]').disabled = familyFull;
  dessinerVisages();
  renderRequests(pending);
  tabletMembers = members.filter((m) => m.role === 'tablette' && !chezPapote(m));
  stopIncoming?.revoir(); // un appel déjà là n'attend pas 5 s que sa tablette soit connue
  majEcouter();
  tabletteAPris();
  renderPreparee();
  renderTabletFace();
  renderMeteo();
  renderWifi();
  faces = Object.fromEntries(members.filter((m) => m.face).map((m) => [m.id, m.face]));
  myFace = faces[session.uid] || null;
  renderFace();
  setNotifMembers(members);
  renderTelephonesAppels(members);
  renderSosOrdre();
  sosSuivre();
  renderActivity();
  majAttenteWifi();
  renderRemote();
  // Le bouton d'appel n'apparaît que si une tablette sait recevoir les appels (Android 5 et plus).
  const canCall = members.some((m) => m.role === 'tablette' && m.canCall && !chezPapote(m));
  // Vrai test du 05/12 (appli de l'écran d'accueil, copie des fiches d'avant l'arrivée de la tablette) : « Appel vidéo »
  // grisé jusqu'à la réponse du serveur. Tant que seule la copie est là, on ne grise pas ; le toucher attend le serveur.
  tabletCanCall = (canCall || appelEnAttente()) && !!navigator.mediaDevices;
  renderCallTile();
  const list = $('members');
  const glisser = glisserDebut(list);
  list.replaceChildren();
  // La tablette n'est pas comptée parmi les proches ; la première ligne est la personne elle-même (« Mamie Emma »), avec
  // son numéro à remettre dans ses contacts quand on veut (Tanguy, 26/12) : voir renderNumeroMamie.
  // Ordre (22/12) : vous, puis les responsables (celui qui a créé la famille d'abord), puis les autres, chaque groupe
  // par prénom. Une famille de 30 proches faisait une liste de 30 lignes : voir membresRepli plus bas.
  const fam = session.family || {};
  const rang = (m) => (m.id === session.uid ? 0 : fam.createdBy === m.id ? 1 : (fam.admins || []).includes(m.id) ? 2 : 3);
  const proches = members.filter((m) => m.role !== 'tablette')
    .sort((a, b) => rang(a) - rang(b) || (a.name || '').localeCompare(b.name || '', 'fr', { sensitivity: 'base' }));
  for (const m of proches) {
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
    if (m.id === session.uid) { const v = document.createElement('span'); v.className = 'member-vous'; v.textContent = 'Vous'; name.append(' ', v); } // majuscule comme « Responsable » (Tanguy, 06/12)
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
        // Écran très étroit : l'adresse se coupe avant « @ », pas au milieu d'un mot.
        const [avant, apres = ''] = m.email.split(/(?=@)/);
        mail.append(avant, document.createElement('wbr'), apres);
        name.append(mail);
      }
      // Les responsables gèrent les autres membres. Le créateur reste toujours responsable et ne peut
      // pas être retiré (règles Firestore) : pas de « ⋮ » pour lui.
      // Celui qui paie non plus, tant que l'abonnement court (payeurProtege, 6e passe du 10/12) : retiré ou privé de son
      // rôle, il payait encore sans plus pouvoir ni régler ni résilier depuis l'appli.
      // Applis à installer : chacun peut aussi signaler un proche ou masquer ses envois (moderation.js).
      const gerable = amFamilyAdmin() && m.id !== session.uid && !isCreator && !payeurProtege(m.id);
      const moderable = moderationIci() && m.id !== session.uid;
      if (estMasque(m.id)) {
        const cache = document.createElement('span');
        cache.className = 'badge badge-masque';
        cache.textContent = 'Envois masqués';
        name.append(cache);
      }
      if (gerable || moderable) {
        // Un bouton « ⋮ » ouvre les actions possibles, chacune confirmée avant d'agir.
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'icon-btn member-more';
        more.setAttribute('aria-label', `Actions pour ${m.name}`);
        more.textContent = '⋮';
        more.addEventListener('click', async () => {
          const options = [];
          if (gerable) options.push({ label: isAdmin ? 'Retirer le rôle de responsable' : 'Rendre responsable', value: 'admin', icone: 'bouclier' });
          if (moderable) {
            options.push({ label: estMasque(m.id) ? 'Remontrer ses envois' : 'Masquer ses envois', value: 'masquer', icone: estMasque(m.id) ? 'eye' : 'oeil-barre' });
            options.push({ label: 'Signaler', value: 'signaler', icone: 'drapeau' });
          }
          if (gerable) options.push({ label: 'Retirer de la famille', value: 'remove', danger: true, icone: 'user-moins' });
          const choix = await chooseAction(m.name, options, { photo: faces[m.id] || '', sous: amFamilyAdmin() ? m.email || '' : '' });
          if (choix === 'admin') {
            const msg = isAdmin
              ? `Retirer le rôle de responsable à ${m.name} ? Cette personne ne pourra plus accepter de membres, changer les réglages ni gérer l'abonnement.`
              : `Rendre ${m.name} responsable ? Cette personne pourra accepter des membres, changer les réglages de la tablette et gérer l'abonnement.`;
            questionFaire(msg, async () => {
              const { fid } = session; // la même famille jusqu'au bout, même si l'on en change pendant la lecture
              if (!isAdmin) await encoreDansLaFamille(fid, m);
              await setFamilyAdmin(fid, m.id, !isAdmin);
              return [isAdmin ? `${m.name} n'est plus responsable` : `${m.name} est responsable`];
            }, isAdmin ? 'Retirer le rôle' : 'Rendre responsable');
          } else if (choix === 'remove') {
            removeMember(m);
          } else if (choix === 'signaler') {
            signaler({ fid: session.fid, qui: { uid: m.id, nom: m.name } });
          } else if (choix === 'masquer') {
            if (estMasque(m.id)) { masquer(m.id, false); toast(`Les envois ${deOuD(m.name)}${m.name} sont de nouveau là`); }
            else if (await askConfirm(`Masquer les envois ${deOuD(m.name)}${m.name} ?\nSes photos, vidéos et messages ne s'affichent plus sur ce téléphone. La tablette ne change pas.`, 'Masquer')) masquer(m.id, true);
          }
        });
        li.append(more);
      }
    }
    li.dataset.uid = m.id;
    list.append(li);
  }
  membresRepli();
  renderNumeroMamie();
  glisser();
}

// « Mamie Emma », son numéro et « Ajouter », en premier dans « La famille » (Tanguy, 26/12) : la carte de l'accueil ne
// revient pas après « C'est déjà fait », et un proche qui change de téléphone n'avait plus où reprendre le numéro.
// Rien tant que la tablette n'a pas de numéro, ni une fois l'abonnement arrêté (la carte SIM ne répond plus).
let numeroSuiteVue = null; // { fid, tel, le } : la marche à suivre d'Android, sous la ligne, jusqu'au retour des Contacts
let ligneMamie = null; // gardée quand la liste est redessinée : ni le bouton touché ni la marche à suivre ne disparaissent
function renderNumeroMamie() {
  const list = $('members');
  const tel = numeroTablette();
  let li = ligneMamie;
  if (!session?.family || !tel || session.family.abonnement?.statut === 'resilie') { li?.remove(); return; }
  const nom = session.family.name || 'La tablette';
  const face = tabletMembers.map((m) => m.face).find(Boolean) || '';
  const cle = JSON.stringify([session.fid, nom, tel, face]);
  if (!li) {
    li = ligneMamie = document.createElement('li');
    li.id = 'numero-mamie';
    li.innerHTML = '<span class="member-name"><span class="numero-mamie-nom"></span><span class="numero-mamie-tel"></span></span>'
      + '<button type="button" class="secondary numero-mamie-btn"><svg aria-hidden="true"><use href="#i-user-plus"/></svg><span>Ajouter</span></button>'
      + '<p class="contact-suite" role="status" hidden></p>';
  }
  if (li.dataset.cle !== cle) { // renderActivity repasse chaque minute : rien n'est redessiné sous le doigt
    li.dataset.cle = cle;
    li.querySelector('.avatar')?.remove();
    let rond;
    if (face) rond = avatar(face);
    else {
      rond = document.createElement('span');
      rond.className = 'avatar avatar-empty';
      rond.innerHTML = '<svg><use href="#i-user"/></svg>';
    }
    li.prepend(rond);
    li.querySelector('.numero-mamie-nom').textContent = nom;
    li.querySelector('.numero-mamie-tel').textContent = tel.replace(/ /g, '\u00a0');
    li.querySelector('.numero-mamie-btn').setAttribute('aria-label', `Ajouter le numéro ${deOuD(nom)}${nom} à mes contacts`);
  }
  if (!numeroSuiteVue || numeroSuiteVue.fid !== session.fid || numeroSuiteVue.tel !== tel) li.querySelector('.contact-suite').hidden = true;
  if (list.firstElementChild !== li) list.prepend(li);
}
function ajouterNumeroMamie() {
  const tel = numeroTablette();
  const bouton = $('numero-mamie')?.querySelector('.numero-mamie-btn');
  if (!tel || !session?.fid || !bouton || bouton.disabled) return;
  enregistrerContact(session.family.name, tel, bouton, $('numero-mamie').querySelector('.contact-suite'));
  noterContact(session.fid, tel); // la carte de l'accueil n'a plus à le demander
  renderContact();
}

// Liste des membres repliée (Tanguy, 22/12 : 30 proches = une liste sans fin ; version choisie le 23/12) : jusqu'à
// MEMBRES_ENTIERE membres, tout est montré ; au-delà, les MEMBRES_REPLI premiers, puis un seul bouton centré
// « Voir les N membres » qui ouvre tout, et « Voir moins » en bas pour refermer. membresOuverts survit aux nouvelles
// fiches (un proche qui arrive ne referme pas la liste qu'on lit).
const MEMBRES_REPLI = 5;
const MEMBRES_ENTIERE = 7;
let membresOuverts = false;
function membresRepli() {
  const list = $('members');
  list.querySelector('li.members-plus')?.remove();
  const lignes = [...list.querySelectorAll('li.member-row')];
  const n = lignes.length;
  const replie = n > MEMBRES_ENTIERE && !membresOuverts;
  lignes.forEach((li, i) => { li.hidden = replie && i >= MEMBRES_REPLI; });
  list.classList.toggle('members-coupee', replie);
  if (n <= MEMBRES_ENTIERE) return;
  const li = document.createElement('li');
  li.className = 'members-plus';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'secondary members-plus-btn';
  b.textContent = replie ? `Voir les ${n} membres` : 'Voir moins';
  b.setAttribute('aria-expanded', String(!replie));
  b.addEventListener('click', () => {
    if (!replie) { // « Voir moins » : les lignes se replient en douceur, au lieu de disparaître d'un coup (31/12)
      b.disabled = true;
      replier(lignes.slice(MEMBRES_REPLI), () => { membresOuverts = false; membresRepli(); });
      list.closest('.card')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    membresOuverts = true;
    membresRepli();
    // Les membres dévoilés arrivent en fondu, pas d'un coup (balayage fluide du lot X, 23/12).
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const l of lignes.slice(MEMBRES_REPLI)) l.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
    lignes[MEMBRES_REPLI]?.querySelector('button')?.focus({ preventScroll: true });
  });
  li.append(b);
  list.append(li);
}

// Un lien vers un membre (notification « X a rejoint la famille ») : sa ligne est peut-être repliée.
function membreVisible(uid) {
  const li = $('members').querySelector(`li[data-uid="${CSS.escape(uid)}"]`);
  if (li?.hidden) { membresOuverts = true; membresRepli(); }
  return li;
}

// Personne masquée ou remontrée (moderation.js) : sa ligne le dit tout de suite.
surMasques(() => { if (session && allMembers.length) renderMembers(allMembers); });

// Une ligne de la liste des membres touchée (audit des touchers, 17/11 : rien ne se passait) : les actions du « ⋮ »
// s'il y en a ; soi-même : où changer ses informations ; sinon un mot.
$('members').addEventListener('click', (e) => {
  // Mamie : toute la ligne fait comme son bouton « Ajouter ».
  if (e.target.closest('#numero-mamie')) { if (!e.target.closest('.contact-suite')) ajouterNumeroMamie(); return; }
  const li = e.target.closest('li.member-row');
  if (!li || e.target.closest('a, button')) return;
  const more = li.querySelector('.member-more');
  if (more) { more.click(); return; }
  const m = allMembers.find((x) => x.id === li.dataset.uid);
  if (!m) return;
  if (m.id === session.uid) { toast(`C'est vous. Votre prénom, votre photo${$('btn-leave').hidden ? ' et votre numéro' : ', votre numéro et « Quitter cette famille »'} sont dans « Mon profil ».`); return; }
  const f = session.family;
  toast(f.createdBy === m.id ? `${m.name} a créé la famille : son rôle de responsable ne change pas.`
    : payeurProtege(m.id) ? `${m.name} paie l'abonnement : son rôle de responsable ne change pas tant que l'abonnement court.`
    : `${m.name} fait partie de la famille. Seul un responsable peut changer son rôle.`);
});

// Mon rôle retiré par un autre responsable pendant que la question était ouverte : la base refuse. Le dire, au lieu de
// « Vérifiez la connexion » (01/01).
const plusResponsable = (fid) => session?.fid === fid && !amFamilyAdmin();
const rateIci = (fid, titre) => (plusResponsable(fid) ? new Rate(titre, 'Vous n\'êtes plus responsable de cette famille.', { reessayer: false }) : new Rate(titre, VERIFIER_RESEAU));
async function enResponsable(fid, titre, ecrire) {
  if (plusResponsable(fid)) throw rateIci(fid, titre);
  try { return await enregistrerIci(ecrire, titre); } catch (err) { throw rateIci(fid, titre); }
}

async function setFamilyAdmin(fid, uid, on) {
  // arrayUnion / arrayRemove, pas la liste entière : deux responsables qui en nomment chacun un au même instant
  // gardent les deux (audit du 19/11 : la liste écrite par l'un effaçait le choix de l'autre).
  await enResponsable(fid, 'Rien n\'a changé',
    () => ecrireMaintenant((tx) => tx.update(doc(db, 'families', fid), { admins: on ? arrayUnion(uid) : arrayRemove(uid) })));
}

// Retiré par un autre responsable (ou parti) pendant que la fenêtre était ouverte : « Lea est responsable » s'affichait, et
// son rôle restait noté pour le jour où cette personne reviendrait (31/12).
async function encoreDansLaFamille(fid, m) {
  const la = await enregistrerIci(async () => (await getDocFromServer(doc(db, 'families', fid, 'members', m.id))).exists(), 'Rien n\'a changé');
  if (!la) throw new Rate(`${m.name} n'est plus dans la famille`, '', { reessayer: false });
}

async function removeMember(m) {
  await questionFaire(`Retirer ${m.name} de la famille ? Son téléphone ne recevra plus rien.\nPour revenir, il faudra l'inviter de nouveau.`, () => retirerProche(m));
}
async function retirerProche(m) {
  // Jamais gardé pour plus tard (24/12) : ce proche aurait été retiré à la réouverture de l'appli, sans prévenir.
  // Son rôle de responsable part avec sa fiche, d'un seul coup : resté noté (réseau coupé entre les deux), il revenait tout
  // seul le jour où cette personne était réinvitée (31/12).
  const { fid, family } = session;
  await enResponsable(fid, `${m.name} est toujours dans la famille`, () => ecrireMaintenant((tx) => {
    tx.delete(doc(db, 'families', fid, 'members', m.id));
    if ((family.admins || []).includes(m.id)) tx.update(doc(db, 'families', fid), { admins: arrayRemove(m.id) });
  }));
  return [`${m.name} ne fait plus partie de la famille`];
}

// ---------- Famille : nom de la personne, responsables ----------

// ---------- Responsables : demandes, invitations par e-mail, tablette, code ----------

// Le code famille ne se change qu'une fois toutes les tablettes à jour (elles retenaient l'ancien code).
const CHANGE_CODE_READY = false;
let stopInvitations = null;

function renderRequests(pending) {
  const admin = amFamilyAdmin();
  $('requests-card').hidden = !admin || !pending.length;
  // Accueil : une carte par demande en tête des cartes « à faire », avec Refuser / Accepter. Même chose dans Réglages.
  poserDemandes(admin ? pending : []);
  if (!admin) return;
  $('requests').replaceChildren(...pending.map(requestCard));
}

// Les cartes des demandes dans la file de l'accueil. Une carte déjà là reste la même (on ne la redessine pas sous le
// doigt) ; une demande réglée part tout de suite, et majBadges fait arriver la suivante comme pour toute carte faite.
function poserDemandes(pending) {
  const liste = $('badges-liste');
  const garde = new Map([...liste.querySelectorAll(':scope > .join-card')].map((c) => [c.id, c]));
  const ids = [];
  // Juste après « Installer Papote », avant toutes les autres (Tanguy, 23/12).
  let avant = $('btn-install').nextElementSibling;
  for (const m of pending) {
    const id = `demande-${m.id}`;
    ids.push(id);
    let carte = garde.get(id);
    garde.delete(id);
    if (!carte) {
      carte = requestCard(m);
      carte.id = id;
      carte.dataset.badge = '';
      carte.hidden = true; // montrée par poserBadges, à son tour
    }
    if (carte !== avant) liste.insertBefore(carte, avant); else avant = carte.nextElementSibling;
  }
  for (const carte of garde.values()) carte.remove();
  demandesDues = ids;
  majBadges();
}

// Demande pour rejoindre la famille : carte compacte comme les autres (Tanguy, 23/12), sa photo ou son initiale dans
// le rond. Le toucher ouvre une petite fenêtre « Refuser / Accepter » : elle tient lieu de la question d'avant.
function requestCard(m) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'card af join-card';
  card.innerHTML = '<span class="af-titre">À faire <span class="badges-nombre"></span></span><span class="af-ligne">'
    + '<span class="af-icone" aria-hidden="true"></span><span class="af-texte"><strong></strong>'
    + '<span class="small">Accepter ou refuser</span></span><svg class="af-chev" aria-hidden="true"><use href="#i-chev"/></svg></span>';
  const rond = card.querySelector('.af-icone');
  if (m.face) {
    const img = document.createElement('img');
    img.src = m.face;
    img.alt = '';
    rond.append(img);
  } else rond.textContent = (m.name || '?').trim().charAt(0).toUpperCase();
  card.dataset.nom = m.name || '';
  card.querySelector('strong').textContent = `${m.name} veut nous rejoindre`;
  card.addEventListener('click', () => fenetreDemande(m));
  return card;
}
// Rôle de responsable retiré pendant que la fenêtre était ouverte : ce n'est pas la connexion (01/01).
const PLUS_RESPONSABLE = ['Vous n\'êtes plus responsable', 'Un responsable de la famille peut répondre à cette demande.'];
async function fenetreDemande(m) {
  const fid = session?.fid;
  if (!fid) return;
  const ref = doc(db, 'families', fid, 'members', m.id);
  // Son adresse e-mail sous la phrase, entière, dans sa pastille (comme dans les autres fenêtres).
  let adresse = null;
  if (m.email) {
    adresse = document.createElement('p');
    adresse.className = 'dialog-adresse';
    adresse.textContent = m.email;
  }
  await fenetreChamp(`${m.name} veut rejoindre la famille`,
    'Cette personne verra les photos et pourra en envoyer sur la tablette.', adresse, [
    { label: 'Accepter', cls: 'primary', action: (b, api) => occupe(b, 'Un instant…', async () => {
      if (familyFull) { api.ratee('La famille est complète', '30 proches au maximum.'); return; }
      const accepter = async () => {
        try { await acceptMember(fid, m.id); api.faite(`${m.name} a rejoint la famille`); } catch (err) {
          // Demande refusée entre-temps par un autre responsable : rien à accepter.
          // Sans réseau, rien à relire : la lecture attendait jusqu'à 12 s avant de dire l'échec.
          if (plusResponsable(fid)) { api.ratee(...PLUS_RESPONSABLE); return; }
          const parti = err?.code === 'not-found'
            || (err?.name !== 'PasDeReseauError' && !(await getDoc(ref).then((d) => d.exists()).catch(() => true)));
          if (parti) { api.ratee('Demande déjà déclinée', `Un autre responsable a déjà répondu à ${m.name}.`); return; }
          console.error(err);
          const e = rateIci(fid, `${m.name} n'est pas encore dans la famille`);
          api.ratee(e.titre, e.phrase, e.reessayer ? accepter : null);
        }
      };
      await accepter();
    }) },
    { label: 'Refuser', cls: 'secondary', action: (b, api) => occupe(b, 'Un instant…', async () => {
      const refuser = async () => {
        try { api.faite(...await refuserDemande(m, ref, fid)); } catch (e) { api.ratee(e.titre, e.phrase, e.reessayer ? refuser : null); }
      };
      await refuser();
    }) },
  ], 'user-plus', { scene: sceneDemande({ nom: m.name, photo: m.face }) });
}
async function refuserDemande(m, ref, fid) {
  // Un autre responsable a pu accepter pendant que la fenêtre était ouverte (audit du 19/11) : on ne retire jamais
  // un proche déjà entré, seulement une demande encore en attente.
  try {
    if (horsReseau()) throw new PasDeReseauError();
    const etat = await runTransaction(db, async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists()) return 'parti';
      if (d.data().status !== 'pending') return 'entre';
      tx.delete(ref);
      return 'refuse';
    });
    if (etat === 'entre') throw new Rate('Demande déjà acceptée', `Un autre responsable a fait entrer ${m.name} dans la famille.`, { reessayer: false });
    return ['Demande non acceptée', `${m.name} ne voit rien de la famille.`];
  } catch (err) {
    if (err instanceof Rate) throw err;
    if (plusResponsable(ref.parent.parent.id)) throw new Rate(...PLUS_RESPONSABLE, { reessayer: false });
    console.error(err);
    throw rateIci(fid, 'Votre réponse n\'est pas partie');
  }
}

// Invitations par e-mail pas encore utilisées (refonte du 23/11, Tanguy) : l'adresse tient sur une ligne, la date
// d'envoi dessous, « Annuler » demande confirmation, et une invitation qui part n'apparaît qu'une fois l'e-mail
// envoyé, en douceur (avant : la ligne surgissait pendant que le bouton tournait encore).
let invitationsRecues = null; // dernières invitations lues dans la base, la plus récente en tête
let invitationsAffichees = null; // adresses déjà à l'écran : une nouvelle arrive en glissant
const envoisEnCours = new Set(); // adresses dont l'e-mail est en train de partir : leur ligne attend la fin
// Adresses dont l'e-mail vient de partir : leur ligne s'éclaire. Elle dit tout de suite « Envoyée aujourd'hui » : la fenêtre
// a déjà dit que c'est fait (Tanguy, 29/12 : « à l'instant » puis « aujourd'hui » en quelques secondes, bizarre).
const invitationsFraiches = new Set();
const SANS_ANIMATION = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function invitationQuand(inv) {
  const t = inv.createdAt?.toMillis?.();
  if (!t) return 'Envoyée aujourd’hui'; // l'heure du serveur arrive dans l'instant
  const minuit = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const jours = Math.round((minuit(new Date()) - minuit(new Date(t))) / 86400000);
  return jours <= 0 ? 'Envoyée aujourd’hui' : jours === 1 ? 'Envoyée hier' : `Envoyée il y a ${jours} jours`;
}

// Sur la ligne : le jour seul, la carte dit déjà « en attente » (« Hier », « Il y a 3 jours »).
function invitationJour(inv) {
  const jour = invitationQuand(inv).replace('Envoyée ', '');
  return jour.charAt(0).toUpperCase() + jour.slice(1);
}

// Dans la fenêtre de l'invitation : le jour ET l'heure du dernier envoi (« Envoyée aujourd'hui à 19 h 37 »).
function invitationQuandPrecis(inv) {
  const t = inv.createdAt?.toMillis?.();
  if (!t) return 'E-mail d’invitation envoyé.';
  const quand = invitationQuand(inv).replace('Envoyée', 'E-mail d’invitation envoyé');
  return `${quand}${/aujourd|hier/.test(quand) ? ` à ${heureFr(new Date(t))}` : ''}.`;
}

// Pas deux e-mails d'invitation à la même adresse à moins de 10 minutes d'écart : un e-mail met parfois quelques
// minutes à arriver, et une rafale de renvois finit dans les courriers indésirables. Le serveur garde ses 20 par jour.
const RENVOI_DELAI_MS = 10 * 60 * 1000;

async function renvoyerInvitation(inv) {
  const email = inv.email;
  const cle = (email || '').toLowerCase();
  if (envoisEnCours.has(cle)) return;
  const depuis = Date.now() - (inv.createdAt?.toMillis?.() || 0);
  if (!invitationExpiree(inv) && depuis < RENVOI_DELAI_MS) {
    const reste = Math.max(1, Math.ceil((RENVOI_DELAI_MS - depuis) / 60000));
    notice(`L’e-mail vient de partir. Vous pourrez le renvoyer dans ${reste} minute${reste > 1 ? 's' : ''}.\nUn e-mail met parfois quelques minutes à arriver. La personne peut aussi regarder dans ses courriers indésirables.`);
    return;
  }
  // Tanguy, 16/12 : une fenêtre de confirmation avant de renvoyer ; « Réessayer » y reste après un échec (29/12).
  await questionFaire('Renvoyer l’e-mail d’invitation ? Un nouvel e-mail part avec le lien.', () => renvoyerVraiment(inv, cle), 'Renvoyer', 'Annuler', email);
}
async function renvoyerVraiment(inv, cle) {
  const email = inv.email;
  if (envoisEnCours.has(cle)) return null;
  envoisEnCours.add(cle);
  dessinerInvitations();
  let parti = false;
  let erreur = null;
  const { fid, family, member } = session; // famille changée pendant l'envoi : l'invitation reste celle de la première
  try {
    await inviterParEmail(fid, email);
    parti = true;
    // La date de l'invitation devient celle de ce renvoi (« Envoyée aujourd'hui ») et ses 30 jours repartent
    // (firestore.rules : « update » = renvoyer). Invitation préparée par la commande : la base refuse de la réécrire,
    // l'e-mail est parti quand même.
    await inviteByEmail(fid, family, email, member.name).catch(() => {});
  } catch (err) {
    console.warn('E-mail d\'invitation non renvoyé', err);
    erreur = err;
  } finally {
    envoisEnCours.delete(cle);
    if (parti) {
      invitationsFraiches.add(cle);
      setTimeout(() => invitationsFraiches.delete(cle), 6000);
    }
    dessinerInvitations();
  }
  if (parti) return ['E-mail renvoyé', `À ${email}`];
  const code = erreur?.code || '';
  if (code.endsWith('resource-exhausted')) throw new Rate('Trop d’invitations aujourd’hui', 'Vous pourrez renvoyer l’e-mail demain.', { reessayer: false });
  if (code.endsWith('failed-precondition') && messageServeur(erreur)) throw new Rate('L’e-mail n’est pas parti', messageServeur(erreur), { reessayer: false });
  throw rateIci(fid, 'L’e-mail n’est pas parti');
}

function ligneInvitation(inv) {
  const email = (inv.email || '').toLowerCase();
  const li = document.createElement('li');
  li.className = 'invitation';
  li.dataset.email = email;
  const rond = document.createElement('span');
  rond.className = 'avatar invitation-rond';
  rond.setAttribute('aria-hidden', 'true');
  rond.append(initialeDe(inv.email), icon('mail'));
  const name = document.createElement('span');
  name.className = 'invitation-email';
  name.textContent = inv.email;
  name.title = inv.email;
  const etat = document.createElement('span');
  etat.className = 'invitation-etat';
  const expiree = invitationExpiree(inv);
  etat.textContent = expiree ? 'Invitation expirée' : invitationJour(inv);
  const actions = document.createElement('span');
  actions.className = 'invitation-actions';
  // Deux boutons distincts sur la ligne, « Renvoyer » et « Annuler » (Tanguy, 16/12 : un seul bouton
  // « Renvoyer ou annuler » qui ouvre une fenêtre, c'est perturbant). Annuler demande une confirmation.
  if (expiree) li.classList.add('invitation-expiree');
  if (envoisEnCours.has(email)) {
    // Renvoi en cours : la ligne le dit à la place des boutons.
    etat.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Envoi de l’e-mail…');
  } else {
    const renvoyer = document.createElement('button');
    renvoyer.type = 'button';
    renvoyer.className = 'invitation-renvoyer';
    renvoyer.textContent = 'Renvoyer';
    renvoyer.setAttribute('aria-label', `Renvoyer l’e-mail d’invitation à ${inv.email}`);
    renvoyer.addEventListener('click', () => renvoyerInvitation(inv));
    const annuler = document.createElement('button');
    annuler.type = 'button';
    annuler.className = 'invitation-annuler';
    annuler.textContent = 'Annuler';
    annuler.setAttribute('aria-label', `Annuler l’invitation de ${inv.email}`);
    annuler.addEventListener('click', () => annulerInvitation(inv, li));
    actions.append(renvoyer, annuler);
  }
  const bas = document.createElement('span');
  bas.className = 'invitation-bas';
  bas.append(etat, actions);
  li.append(rond, name, bas);
  return li;
}

function dessinerInvitations() {
  if (!invitationsRecues) return;
  // Une adresse dont l'e-mail part encore n'est pas montrée (sauf si elle y était déjà : renvoi).
  const visibles = invitationsRecues.filter((inv) => {
    const email = (inv.email || '').toLowerCase();
    if (email === inviteEnVol && !invitationsAffichees?.has(email)) return false; // l'enveloppe n'est pas encore arrivée
    return !envoisEnCours.has(email) || invitationsAffichees?.has(email);
  });
  const avant = invitationsAffichees;
  const n = visibles.length;
  const carteCachee = $('invitations-carte').hidden;
  $('invitations-carte').hidden = !n;
  const expirees = n > 0 && visibles.every((inv) => invitationExpiree(inv));
  const etat = expirees ? (n > 1 ? 'expirées' : 'expirée') : 'en attente';
  $('invitations-titre').textContent = n > 1 ? `${n} invitations ${etat}` : `Invitation ${etat}`;
  $('invitations-phrase').textContent = expirees ? `Renvoyez l’e-mail pour ${n > 1 ? 'les' : 'la'} relancer.`
    : n > 1 ? 'Ils entrent dans la famille dès leur première connexion.' : 'Cette personne entre dans la famille dès sa première connexion.';
  // Trois lignes, puis « Voir les N autres » : une longue liste ne repousse pas le bas de la page.
  const montrees = invitationsToutes || n <= INVITATIONS_MONTREES ? n : INVITATIONS_MONTREES;
  $('invitations-toutes').hidden = montrees === n;
  $('invitations-toutes').textContent = n - montrees > 1 ? `Voir les ${n - montrees} autres` : 'Voir la dernière';
  $('invitations-sent').replaceChildren(...visibles.map((inv, k) => {
    const li = ligneInvitation(inv);
    li.hidden = k >= montrees;
    // Nouvelle depuis le dernier dessin (pas à l'ouverture de la page) : elle glisse et s'éclaire un instant.
    if (avant && !avant.has(li.dataset.email)) { if (!carteCachee) li.classList.add('invitation-arrive'); }
    else if (invitationsFraiches.has(li.dataset.email)) li.classList.add('invitation-eclaire');
    return li;
  }));
  if (carteCachee) $('invitations-carte').classList.toggle('invitation-arrive', !!avant && n > 0);
  invitationsAffichees = new Set(visibles.map((inv) => (inv.email || '').toLowerCase()));
  dessinerPlaceVide();
}
$('invitations-toutes').addEventListener('click', () => {
  const premiere = $('invitations-sent').querySelector('li[hidden]');
  invitationsToutes = true;
  const email = premiere?.dataset.email;
  dessinerInvitations();
  // Le bouton touché disparaît : le lecteur d'écran et le clavier continuent sur la première ligne révélée.
  [...$('invitations-sent').children].find((li) => li.dataset.email === email)?.querySelector('button')?.focus({ preventScroll: true });
});

// ---------- Haut de la page « Inviter la famille » (Tanguy, 29/12) ----------
// La tablette, les vrais visages de la famille autour, et une place vide que prend la personne invitée.
const INVITATIONS_MONTREES = 3;
let invitationsToutes = false; // « Voir les N autres » touché
let inviteEnVol = null; // adresse dont l'enveloppe vole vers la place vide
let inviteArrivee = null; // dernière adresse invitée depuis l'ouverture de la page : elle garde la place, avec sa coche
let visagesDessines = '';
const initialeDe = (texte) => ([...(texte || '').trim()][0] || '?').toUpperCase();

function ouvrirInviter() {
  invitationsToutes = false;
  inviteArrivee = null;
  dessinerVisages();
  dessinerInvitations();
}

function dessinerVisages() {
  if (!session?.family) return;
  const deuil = enDeuil();
  const nom = session.family.nomAChoisir ? 'votre proche' : session.family.name;
  $('invite-accroche').textContent = deuil ? 'Invitez la famille à retrouver les photos et les messages.'
    : `Plus vous êtes nombreux, plus ${nom} ${/ et /.test(nom) ? 'reçoivent' : 'reçoit'} de photos.`;
  $('invite-accroche').hidden = familyFull;
  // Après un décès : ni tablette qui s'anime, ni cœurs.
  $('invite-scene').hidden = deuil;
  // Les autres d'abord, ceux qui ont une photo devant ; soi-même en dernier.
  const rang = (m) => (m.id === session.uid ? 2 : m.face ? 0 : 1);
  const proches = allMembers.filter((m) => m.role === 'famille' && m.status !== 'pending').sort((a, b) => rang(a) - rang(b))
    .slice(0, familyFull ? 4 : 3);
  const cle = JSON.stringify([familyFull, proches.map((m) => [m.id, m.name, m.face])]);
  if (cle === visagesDessines) return; // rien n'a changé : les visages ne rejouent pas leur arrivée
  visagesDessines = cle;
  const ronds = [];
  for (let k = 0; k < 4; k += 1) {
    const m = proches[k];
    if (!m && k < 3) continue; // une seule place vide, celle de la prochaine personne
    // La place vide est l'étiquette du champ « Par e-mail » : la toucher y mène, clavier ouvert (Tanguy, 30/12).
    const rond = document.createElement(k === 3 && !m ? 'label' : 'span');
    if (k === 3 && !m) rond.htmlFor = 'invite-email';
    rond.className = `inv-rond p${k + 1}`;
    if (m?.face) rond.append(avatar(m.face));
    else if (m) rond.append(initialeDe(m.name));
    else rond.classList.add('vide');
    if (k === 3 && !m) rond.id = 'invite-place';
    ronds.push(rond);
  }
  $('invite-visages').replaceChildren(...ronds);
  dessinerPlaceVide();
}

// La place vide : « + », l'initiale de la personne invitée, ou « +3 » quand trois invitations attendent.
function dessinerPlaceVide() {
  const place = $('invite-place');
  if (!place) return;
  const emails = (invitationsRecues || []).map((inv) => inv.email)
    .filter((email) => (email || '').toLowerCase() !== inviteEnVol);
  const texte = inviteArrivee ? initialeDe(inviteArrivee) : !emails.length ? '+' : emails.length === 1 ? initialeDe(emails[0]) : `+${emails.length}`;
  place.classList.toggle('prise', texte !== '+');
  if (place.dataset.texte === texte + !!inviteArrivee) return;
  place.dataset.texte = texte + !!inviteArrivee;
  place.replaceChildren(texte);
  if (inviteArrivee) {
    const coche = document.createElement('span');
    coche.className = 'inv-coche';
    coche.append(icon('check'));
    place.append(coche);
  }
}

// L'enveloppe part du bouton « Inviter » et rejoint la place vide. Seulement une fois l'e-mail vraiment parti ;
// déplacement, taille et transparence seulement, une fois. Rien n'attend la fin : la page reste utilisable.
async function envolerInvitation(email) {
  const place = $('invite-place');
  const visible = !$('view-invite').hidden && !$('invite-scene').hidden && place;
  if (visible && !SANS_ANIMATION() && place.animate) {
    const depart = $('form-invite').querySelector('button[type=submit]').getBoundingClientRect();
    if (window.scrollY) window.scrollTo({ top: 0, behavior: 'smooth' });
    const arrivee = place.getBoundingClientRect();
    const dx = arrivee.left + arrivee.width / 2 - (depart.left + depart.width / 2);
    const dy = arrivee.top + window.scrollY + arrivee.height / 2 - (depart.top + depart.height / 2);
    const lettre = document.createElement('span');
    lettre.className = 'inv-lettre';
    lettre.setAttribute('aria-hidden', 'true');
    lettre.style.left = `${depart.left + depart.width / 2 - 37}px`;
    lettre.style.top = `${depart.top + depart.height / 2 - 26}px`;
    lettre.innerHTML = '<svg viewBox="0 0 64 44"><rect width="64" height="44" rx="8" fill="#db2777" stroke="none"/><path d="M4 6l22 19q6 5 12 0L60 6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>';
    document.body.append(lettre);
    try {
      await lettre.animate([
        { opacity: 0, transform: 'translate(0, 0) scale(.4)' },
        { opacity: 1, transform: 'translate(-10px, -26px) scale(1.05) rotate(-8deg)', offset: 0.2 },
        { opacity: 1, transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) scale(.62) rotate(7deg)`, offset: 0.85 },
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(.45) rotate(9deg)` },
      ], { duration: 1200, easing: 'cubic-bezier(.45, .05, .3, 1)' }).finished;
    } catch { /* animation interrompue : on montre le résultat */ }
    lettre.remove();
  }
  if (visible) inviteArrivee = email;
  inviteEnVol = null;
  dessinerInvitations();
  dessinerPlaceVide(); // aussi quand la liste n'est pas encore lue
}

function watchInvitations() {
  stopInvitations?.();
  stopInvitations = null;
  invitationsRecues = null;
  invitationsAffichees = null;
  if (!amFamilyAdmin()) return;
  stopInvitations = ecouter(collection(db, 'families', session.fid, 'invitations'), {}, (snap) => {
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
  }, (err) => console.warn('Invitations illisibles', err));
}

// « Annuler » une invitation : on demande d'abord, puis la ligne se replie avant de disparaître.
async function annulerInvitation(inv, li) {
  await questionFaire("Annuler l'invitation ? Son lien ne marchera plus.", () => retirerInvitation(inv, li), 'Oui, annuler', 'Garder', inv.email);
}
async function retirerInvitation(inv, li) {
  const { fid } = session;
  li.style.height = `${li.offsetHeight}px`;
  li.offsetHeight; // la hauteur de départ est posée avant le repli
  li.classList.add('invitation-part');
  if (!SANS_ANIMATION()) await new Promise((r) => setTimeout(r, 260));
  try {
    await cancelInvitation(fid, inv.email);
    return ['Invitation annulée'];
  } catch (err) {
    console.error(err);
    li.classList.remove('invitation-part');
    li.style.height = '';
    throw rateIci(fid, 'L\'invitation n\'est pas annulée');
  }
}

$('form-invite').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = melPropre($('invite-email').value);
  if (familyFull) { notice('La famille est complète : 30 proches au maximum.'); return; }
  if (adresseIncomplete(email)) { notice(ADRESSE_INCOMPLETE); return; }
  const bouton = $('form-invite').querySelector('button[type=submit]');
  if (bouton.disabled) return;
  // On demande avant d'écrire à quelqu'un : une faute de frappe se voit ici (Tanguy, 23/11).
  // L'attente et « Invitation envoyée » dans cette même fenêtre (24/12) ; la page derrière est figée pendant l'envoi.
  let partie = false;
  const faite = await questionFaire('Inviter cette personne ? Elle reçoit un e-mail avec un lien.', async () => {
    bouton.disabled = true;
    $('invite-email').disabled = true;
    try {
      inviteEnVol = email.toLowerCase();
      partie = await envoyerInvitation(email);
      return partie ? ['Invitation envoyée', `À ${email}`]
        : ['Invitation prête', `${email} peut se connecter à Papote.`];
    } finally {
      bouton.disabled = familyFull;
      $('invite-email').disabled = familyFull;
    }
  }, 'Inviter', 'Annuler', email);
  if (faite && partie) envolerInvitation(email); // sans l'attendre : le bouton « Inviter » resservira tout de suite
  else if (inviteEnVol) { inviteEnVol = null; dessinerInvitations(); }
});

async function envoyerInvitation(email) {
  const cle = email.toLowerCase();
  envoisEnCours.add(cle);
  let partie = false;
  try {
    partie = await envoyerInvitationVraiment(email);
  } finally {
    envoisEnCours.delete(cle);
    if (partie) {
      invitationsFraiches.add(cle);
      setTimeout(() => invitationsFraiches.delete(cle), 6000);
    }
    dessinerInvitations();
  }
  return partie;
}

/** Enregistre l'invitation et envoie l'e-mail. true : parti ; false : le lien est à partager soi-même ; sinon lance Rate. */
async function envoyerInvitationVraiment(email) {
  const { fid, family, member } = session; // la même famille jusqu'au bout, même si l'on en change pendant l'envoi
  try {
    await inviteByEmail(fid, family, email, member.name);
  } catch (err) {
    // Déjà invitée (on renvoie l'e-mail parce qu'elle ne l'a pas reçu, ou un autre responsable l'a invitée au même
    // instant) : la base refuse de réécrire l'invitation, mais elle existe ; on renvoie seulement l'e-mail, au lieu de
    // « n'a pas pu être enregistrée » sous une invitation bien affichée (audit du 19/11).
    const deja = err?.code === 'permission-denied'
      && await getDoc(doc(db, 'families', fid, 'invitations', email.toLowerCase())).then((d) => d.exists()).catch(() => false);
    if (!deja) {
      console.error(err);
      throw rateIci(fid, 'L\'invitation n\'est pas partie');
    }
  }
  // Un vrai e-mail part de Papote ; si l'envoi n'est pas possible, on partage le lien soi-même.
  try {
    await inviterParEmail(fid, email);
    $('invite-email').value = '';
    return true;
  } catch (err) {
    console.warn('E-mail d\'invitation non envoyé', err);
    const code = err.code || '';
    if (code.endsWith('invalid-argument')) throw new Rate('L\'invitation n\'est pas partie', 'Cette adresse e-mail ne semble pas correcte.', { reessayer: false });
    if (code.endsWith('resource-exhausted')) throw new Rate('Trop d\'invitations aujourd\'hui', 'Réessayez demain.', { reessayer: false });
    // Abonnement arrêté pendant que l'onglet était ouvert (6e passe, 10/12) : le serveur dit pourquoi ; avant, on
    // lisait « Invitation prête » et le partage s'ouvrait pour une invitation qui ne mène plus à rien.
    if (code.endsWith('failed-precondition') && messageServeur(err)) throw new Rate('L\'invitation n\'est pas partie', messageServeur(err), { reessayer: false });
    if (session?.fid === fid) $('invite-email').value = ''; // autre famille ouverte depuis : le lien partagé reste celui de la première
    if (navigator.share) {
      navigator.share({
        title: 'Papote',
        text: `${family.fin?.etat === 'deces' ? 'Je t\'invite sur Papote pour retrouver les photos et les messages de la famille' : `Je t'invite sur Papote pour envoyer des photos à ${family.name}`}. Connecte-toi avec ${email} :`,
        url: inviteLink(family),
      }).catch(() => {});
    }
    return false;
  }
}


$('btn-new-code').addEventListener('click', async () => {
  await questionFaire("Changer le code famille ? L'ancien code et l'ancien QR code ne permettront plus de rejoindre la famille.", async () => {
    await enregistrerIci(() => changeFamilyCode(session.fid, session.family.code), 'Le code n\'a pas changé');
    return ['Nouveau code famille', 'C\'est lui qu\'il faut donner maintenant.'];
  });
});

// ---------- Apparence : clair, sombre ou automatique (propre à ce téléphone) ----------

const THEME_KEY = 'papote.theme';

function currentTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; }
}

// Barres du téléphone (cohérence, 23/11) : toujours la couleur du fond de l'écran. « Sombre » ou « Clair » choisi dans
// Réglages sur un téléphone réglé à l'inverse : la barre du haut suit l'app (avant, barre claire sur app sombre).
// Photo ou vidéo ouverte en grand (fond noir) : barre noire, puis sa couleur revient à la fermeture.
const COULEUR_BARRE = { light: '#fdfaf5', dark: '#121110' };
function couleurBarres() {
  const force = document.documentElement.dataset.theme;
  // Photo ou vidéo en grand : son fond est celui du thème (Tanguy, 09/12), les barres gardent donc leur couleur.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.content = COULEUR_BARRE[force || (m.media.includes('dark') ? 'dark' : 'light')];
  });
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  couleurBarres();
  document.querySelectorAll('[data-theme-choice]').forEach((b) => b.classList.toggle('active', b.dataset.themeChoice === theme));
  $('apparence-value').textContent = theme === 'light' ? 'Clair' : theme === 'dark' ? 'Sombre' : 'Auto';
}

document.querySelectorAll('[data-theme-choice]').forEach((btn) => btn.addEventListener('click', () => {
  try { localStorage.setItem(THEME_KEY, btn.dataset.themeChoice); } catch (e) { /* rien */ }
  applyTheme(btn.dataset.themeChoice);
}));
applyTheme(currentTheme());

// ---------- Abonnement ----------

const ABO_OK_KEY = 'papote.retourPaiement';
// « 1er novembre », pas « 1 novembre » (relecture du 26/11).
const avec1er = (date) => date.replace(/(^| )1 /, '$11er '); // aussi « mardi 1er décembre »
const dateLongue = (ts) => (ts ? avec1er(toDate(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })) : '');

// Décès déclaré (families/{fid}.fin, functions/colis-famille.js) : on n'écrit plus « envoyer des photos à Mamie »
// dans une invitation (6e passe « états de transition », 10/12) ; la famille peut encore faire venir un proche
// pour retrouver les photos.
const enDeuil = () => session?.family?.fin?.etat === 'deces';

// Abonnement arrêté : la famille l'a voulu, jamais « doit être réglé » (lu par une famille en deuil).
const TEXTE_ARRETE = "L'abonnement Papote est arrêté. La tablette ne reçoit plus de photos ni d'appels. Les photos, les vidéos et les messages restent ici quelque temps : vous pouvez tout télécharger depuis la page Photos.";
// Le même en court, sur l'accueil : les cases grisées disent déjà ce qui ne marche plus (31/12).
const BANDEAU_ARRETE = "L'abonnement Papote est arrêté. Photos, vidéos et messages restent ici quelque temps\u00a0: téléchargez-les depuis la page Photos.";

// Commande annulée avant que la tablette arrive (families/{fid}.colis « annulee », functions/colis-famille.js) :
// aucune tablette n'a jamais rien reçu, on ne parle ni d'elle ni de photos à télécharger.
const TEXTE_ANNULEE = 'Votre commande est annulée : aucune tablette ne partira, et plus rien ne sera prélevé.';
const texteArrete = () => (session?.family?.colis?.etape === 'annulee' ? TEXTE_ANNULEE : TEXTE_ARRETE);

// Abonnement en pause : envois, agenda et appels bloqués, avec une explication.
// Qui peut régler l'abonnement : les prénoms des responsables, jamais « un responsable » anonyme (tests IA, 21/11).
function nomsResponsables() {
  return (allMembers || []).filter((m) => m.role !== 'tablette' && estResponsable(m.id) && m.name).map((m) => m.name);
}
function quiRegle() {
  const n = nomsResponsables();
  if (!n.length) return "Seul un responsable de la famille peut régler l'abonnement.";
  if (n.length === 1) return `C'est ${n[0]} qui peut régler l'abonnement : pensez à lui en parler.`;
  return `Ce sont ${n.slice(0, -1).join(', ')} et ${n[n.length - 1]} qui peuvent régler l'abonnement : pensez à leur en parler.`;
}
function paused() {
  if (abonnementOk(session?.family)) return false;
  // Abonnement arrêté (résiliation voulue, décès, EHPAD) : rien n'est à régler (audit « mauvais jours », 5/11).
  if (session?.family?.abonnement?.statut === 'resilie') { notice(texteArrete()); return true; }
  // Un paiement à régler : le bouton est sur l'accueil, pour celui qui paie comme pour un autre responsable.
  if (retardAffiche()?.type && amFamilyAdmin()) { notice('Papote est en pause.\nTouchez « Accueil », puis « Régler » : tout revient dès que c\'est réglé.'); return true; }
  notice(amFamilyAdmin()
    ? "Papote est en pause : l'abonnement de la famille doit être réglé.\n1. Touchez Réglages, en bas de l'écran.\n2. Touchez « Mon profil ».\n3. Touchez « Abonnement »."
    : `Papote est en pause. Rien n'a été envoyé.\n${quiRegle()}\nTout repartira tout seul ensuite.`);
  return true;
}

bloquerAgendaSi(paused); // rappels et anniversaires
fermerAgendaPar(() => refermer('sheet'));

// Abonnement arrêté (Tanguy, 09/12) : tout ce qui part vers la tablette reste à sa place, grisé (même liste dans
// famille.css), et le toucher dit pourquoi au lieu d'ouvrir un écran qui ne servirait à rien. Ce qui reste utile ne
// change pas : regarder, télécharger, supprimer, son profil, l'abonnement, l'aide.
const ARRETE_GRIS = '[data-page="invite"], #btn-invite-famille, #photo-nudge, #tile-phone, #tile-call, .fab[data-add], #add-reminder, #add-birthday, #anniv-soi-ajouter, #birthdays [data-anniv="personne"] .member-more, #form-message .quick-msg, #form-message .chat-field, #btn-message, #group-tablet .rg, #group-tablet label.rg-ligne, .ordre-appel-btn';
const aboArrete = () => document.body.classList.contains('abo-arrete');
document.addEventListener('click', (e) => {
  if (!aboArrete() || !e.target.closest?.(ARRETE_GRIS)) return;
  e.preventDefault();
  e.stopPropagation();
  paused();
}, true);
function noterTuilesArretees() {
  if (!aboArrete()) return;
  for (const id of ['tile-phone', 'tile-call']) {
    const note = $(id).querySelector('.tile-note');
    note.textContent = 'Abonnement arrêté';
    note.hidden = false;
  }
}

// Message écrit pour le client par le serveur (« La tablette est déjà en retour… », « Nous n'avons pas d'adresse… ») :
// il dit quoi faire, mieux qu'un « n'a pas pu aboutir » (Tanguy, 30/10). Les erreurs techniques restent génériques.
function messageServeur(err) {
  const codes = ['failed-precondition', 'permission-denied', 'already-exists', 'invalid-argument', 'internal'];
  const code = String(err?.code || '').replace(/^functions\//, '');
  // Le SDK ajoute le statut HTTP au message (« … [400] », « internal [0] » sans réseau) : jamais montré.
  const texte = String(err?.message || '').replace(/\s*\[\d{1,3}\]$/, '').trim();
  return codes.includes(code) && /\s/.test(texte) && /[a-zà-ÿ]/.test(texte) && texte.length < 300 ? texte : '';
}

// La même chose pour une action demandée dans une fenêtre : son échec s'y affiche (Tanguy, 29/12). Une réponse du serveur
// écrite pour le client ne se réessaie pas : la refaire dirait la même chose.
async function aboIci(titre, fn) {
  $('abo-error').hidden = true;
  $('abo-page-error').hidden = true;
  try { return await fn(); } catch (err) {
    if (err instanceof Rate) throw err;
    console.error(err);
    const dit = messageServeur(err);
    throw new Rate(titre, dit || VERIFIER_RESEAU, { reessayer: !dit });
  }
}
async function withAboError(fn) {
  // Sur la page « Abonnement et paiement », l'erreur s'affiche sur cette page.
  const zone = $(page === 'abonnement' ? 'abo-page-error' : 'abo-error');
  $('abo-error').hidden = true;
  $('abo-page-error').hidden = true;
  try {
    await fn();
  } catch (err) {
    console.error(err);
    zone.textContent = horsReseau() ? 'Pas de réseau. Vérifiez la connexion de ce téléphone, puis réessayez.'
      : err.code === 'functions/not-found'
      ? `Aucun paiement trouvé pour ${myEmail()}. Utilisez la même adresse que sur le site.`
      : messageServeur(err) || "L'opération n'a pas pu aboutir. Réessayez dans un instant.";
    zone.hidden = false;
    zone.scrollIntoView({ block: 'nearest' }); // sous les factures, hors de l'écran : le bouton semblait ne rien faire (31/12)
  }
}

// La page Stripe met quelques secondes à s'ouvrir : le bouton le montre tout de suite.
// Page sécurisée de Stripe (régler un retard, changer de carte ou de compte).
const TEXTES_PORTAIL = { 'btn-portail': 'Régler', 'btn-portail-retard': 'Régler', 'btn-portail-page': 'Changer de moyen de paiement' };
// Celui qui paie l'abonnement (Tanguy, 10/12 : la page Stripe, avec sa carte et son adresse, est à lui seul ; le serveur
// le vérifie aussi, portailClient). Même règle que le serveur : l'adresse du payeur (proprietaireEmail), sinon le payeur
// noté (payeurUid) ou le principal.
function jePaie() {
  const f = session?.family || {};
  const adresse = String(f.proprietaireEmail || '').trim().toLowerCase();
  if (adresse) return !!myEmail() && adresse === myEmail();
  return !!session?.uid && session.uid === (f.payeurUid || f.createdBy);
}
// Payeur changé par Papote (functions/carte-attendue.js, 24/12) : la carte du nouveau payeur n'est pas encore ajoutée,
// celle de l'ancien sert toujours. → families/{fid}.carteAttendue, ou null.
let carteAjouteeLe = 0; // retour de la page Stripe : le serveur efface la note dans quelques secondes
function carteAttendue() {
  const n = session?.family?.carteAttendue;
  const abo = session?.family?.abonnement;
  if (!n || !abo?.stripeCustomerId || n.commande !== abo.stripeSubscriptionId || !['actif', 'impaye', 'suspendu'].includes(abo.statut)) return null;
  return Date.now() - carteAjouteeLe < 10 * 60e3 ? null : n;
}
const maCarteAttendue = () => carteAttendue()?.uid === session?.uid && !!session?.uid;
const textePortail = (id) => (maCarteAttendue() ? 'Ajouter ma carte' : id !== 'btn-portail-page' && regleAttendu ? 'Paiement en cours…' : TEXTES_PORTAIL[id]);
function direPasLePayeur() {
  const nom = nomDuPayeur();
  notice(`${nom ? `${nom} paie l'abonnement.\nSeule cette personne` : 'Seule la personne qui paie l\'abonnement'} peut ouvrir la page de paiement, où sont sa carte et son adresse.${$('payeur-carte').hidden ? '' : '\nPour payer vous-même, touchez « Payer à la place », plus bas sur la page « Abonnement et paiement ».'}`);
}
// Grisé avec une explication (règle du 09/12) : un autre responsable voit le bouton, le toucher dit pourquoi.
function majBoutonsPortail() {
  const grise = !jePaie();
  for (const id of Object.keys(TEXTES_PORTAIL)) {
    $(id).classList.toggle('grise-explique', grise);
    if (!$(id).disabled) $(id).textContent = textePortail(id);
  }
  const n = carteAttendue();
  const moi = maCarteAttendue();
  $('btn-portail-page').classList.toggle('primary', moi);
  $('btn-portail-page').classList.toggle('secondary', !moi);
  $('moyen-titre').textContent = moi ? 'Ajoutez votre carte' : 'Moyen de paiement';
  $('moyen-texte').textContent = moi
    ? `Vous payez maintenant l'abonnement. En attendant votre carte, celle ${n.ancien ? `${deOuD(n.ancien)}${n.ancien}` : 'de l\'ancien payeur'} est encore prélevée.`
    : 'Sur la page sécurisée de Stripe.';
}
for (const id of Object.keys(TEXTES_PORTAIL)) {
  $(id).addEventListener('click', async () => {
    const b = $(id);
    if (b.disabled) return;
    if (!jePaie()) {
      // Dans « Mon profil » : la page où il peut payer à la place du payeur. Sur cette page : elle dit pourquoi.
      if (id === 'btn-portail') { b.blur(); ouvrirAbonnement(); } else direPasLePayeur();
      return;
    }
    if (regleAttendu && id !== 'btn-portail-page') return;
    b.disabled = true;
    b.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Ouverture…');
    await withAboError(() => (maCarteAttendue() ? payerALaPlace(session.fid) : id === 'btn-portail-page' ? ouvrirPortail(session.fid) : reglerRetard()));
    // En cas d'erreur, le bouton redevient normal ; sinon il garde « Ouverture… » jusqu'à Stripe.
    if (!$('abo-error').hidden || !$('abo-page-error').hidden || toutRegle) { toutRegle = false; b.disabled = false; b.textContent = textePortail(id); }
  });
}
// « Régler » (Tanguy, 29/12) : une carte, toute la somme. Au retour de Stripe (?regle=ok), le serveur prélève chaque mois dû
// en quelques secondes : le bouton attend, puis l'état de la famille le confirme. Refusé par la banque : on relit la somme.
let toutRegle = false;
let regleAttendu = 0;
async function reglerRetard() {
  const { fid } = session;
  const suite = await payerRetard(fid);
  if (suite === 'page' || session?.fid !== fid) return; // autre famille ouverte entre-temps
  toutRegle = true;
  finCle = null;
  renderAbonnement();
  if (suite === 'rien') toast('Tout est réglé.');
  else notice('Votre banque traite déjà le prélèvement.\nComptez quelques jours. Rien d\'autre à faire.');
}
const retardAffiche = () => {
  const abo = session?.family?.abonnement;
  return etatRetard({ abo, admin: amFamilyAdmin(), retard: finInfo?.retard, qui: abo?.statut === 'suspendu' && !amFamilyAdmin() ? quiRegle() : null });
};
function renderRetard() {
  const etat = retardAffiche();
  const enPause = !!etat && etat.type !== 'refuse';
  document.body.classList.toggle('abo-pause', enPause);
  dessinerRetard($('abo-retard'), etat, { plein: true });
  dessinerRetard($('abo-profil-retard'), etat);
  dessinerRetard($('abo-page-retard'), etat);
  $('abo-banner').classList.toggle('retard-carte', !!etat && !enPause);
  $('abo-banner').classList.toggle('retard-scene', enPause);
  // Prélèvement déjà parti chez la banque : plus rien à régler, on attend.
  if (etat?.enRoute) for (const id of ['abo-banner-btn', 'btn-portail', 'btn-portail-retard']) $(id).hidden = true;
  $('abo-card').classList.toggle('a-regler', !!etat);
  $('abo-page-resume').classList.toggle('a-regler', !!etat);
  if (!etat) { $('abo-banner-btn').textContent = 'Régler'; return; }
  $('abo-banner-btn').textContent = maCarteAttendue() ? 'Ajouter ma carte' : regleAttendu ? 'Paiement en cours…'
    : enPause && etat.montant ? `Régler ${sommeRetard(etat.montant)}` : 'Régler';
}
function annoncerRegle() {
  regleAttendu = Date.now();
  finCle = null;
  renderAbonnement();
  setTimeout(() => {
    if (!regleAttendu) return;
    regleAttendu = 0;
    finCle = null;
    renderAbonnement();
    if (retardAffiche()) notice('Le paiement n\'est pas encore passé.\nSi votre banque l\'a refusé, réessayez avec une autre carte.');
  }, 30e3);
}
// « Qui paie » (page « Abonnement et paiement », Tanguy 09/12) : un responsable qui ne paie pas voit qui paie, et
// peut payer à sa place. Il met sa carte sur la page Stripe ; c'est seulement là que tout bascule (serveur).
function nomDuPayeur() {
  const f = session.family || {};
  const adresse = String(f.proprietaireEmail || '').trim().toLowerCase();
  const p = (adresse && allMembers.find((m) => m.role === 'famille' && String(m.email || '').toLowerCase() === adresse))
    || allMembers.find((m) => m.id === (f.payeurUid || f.createdBy));
  return p?.name || '';
}
function renderPayeur(admin, abo) {
  majBoutonsPortail();
  const voir = admin && !!abo?.stripeCustomerId && !!abo.stripeSubscriptionId && ['actif', 'impaye', 'suspendu'].includes(abo.statut)
    && !jePaie();
  $('payeur-carte').hidden = !voir;
  if (!voir) return;
  const nom = nomDuPayeur();
  // Sa carte pas encore ajoutée : dire laquelle est prélevée, surtout à celui dont c'est la carte.
  const attendue = carteAttendue();
  $('payeur-texte').textContent = attendue && nom
    ? `${nom} paie bientôt l'abonnement. En attendant sa carte, ${attendue.ancienUid === session.uid ? 'la vôtre' : `celle ${attendue.ancien ? `${deOuD(attendue.ancien)}${attendue.ancien}` : 'de l\'ancien payeur'}`} est encore prélevée.`
    : nom ? `${nom} paie l'abonnement. Les factures sont à son nom.` : 'Un autre responsable paie l\'abonnement.';
  const b = $('btn-payer-a-la-place');
  if (!b.disabled) b.textContent = nom ? `Payer à la place ${deOuD(nom)}${nom}` : 'Payer à la place';
}
$('btn-payer-a-la-place').addEventListener('click', async () => {
  const b = $('btn-payer-a-la-place');
  if (b.disabled) return;
  const nom = nomDuPayeur();
  await questionFaire(`Payer l'abonnement à la place ${nom ? `${deOuD(nom)}${nom}` : 'de l\'autre responsable'} ? Vous mettez votre moyen de paiement sur la page sécurisée de Stripe.\nEnsuite, l'abonnement est prélevé chez vous, les factures sont à votre nom et vous devenez responsable principal.\n${nom || 'Il'} reste responsable et reçoit un e-mail.`,
    () => aboIci('La page de paiement ne s\'est pas ouverte', () => payerALaPlace(session.fid)), 'Continuer');
});
// Retour arrière depuis Stripe (page gardée en cache) : les boutons redeviennent normaux.
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  for (const id of Object.keys(TEXTES_PORTAIL)) { $(id).disabled = false; $(id).textContent = textePortail(id); }
  $('btn-payer-a-la-place').disabled = false;
  renderPayeur(amFamilyAdmin(), session?.family?.abonnement);
});
$('btn-abo-page').addEventListener('click', () => {
  if (!$('view-abonnement').hidden) return; // double toucher : déjà ouverte
  // « Retour » ramène au Profil, à la carte de l'abonnement.
  remplacer({ vue: 'profile', carte: 'abo-card' });
  openPage('abonnement');
});

// Le PDF d'une facture : un rond avec la flèche de téléchargement, comme dans les applis de banque, au lieu du mot
// « Télécharger » en bleu (Tanguy, 23/12 : « ça fait très admin »). La ligne entière reste touchable.
function lienPdf(lien, nom) {
  const a = Object.assign(document.createElement('a'), { className: 'facture-lien facture-pdf', href: lien, target: '_blank', rel: 'noopener' });
  a.setAttribute('aria-label', nom);
  a.innerHTML = '<svg aria-hidden="true"><use href="#i-download"/></svg>';
  return a;
}
// Factures de la famille, avec leur PDF (page « Abonnement et paiement »).
let lectureFactures = 0;
async function renderFactures() {
  const liste = $('factures-liste');
  const { fid } = session;
  const lecture = ++lectureFactures; // page rouverte pendant l'attente : seule la dernière réponse s'affiche
  liste.replaceChildren();
  refermerListe(liste);
  listeCourte(liste);
  $('factures-vide').hidden = true;
  $('factures-reessayer').hidden = true;
  $('factures-chargement').hidden = false;
  $('abo-page-error').hidden = true;
  let factures = [];
  const ratees = () => {
    if (lecture !== lectureFactures) return;
    $('factures-chargement').hidden = true;
    $('factures-vide').hidden = false;
    $('factures-reessayer').hidden = false;
    direFinRatee();
  };
  // Réseau qui ne répond pas : la fonction attend plus d'une minute. On le dit avant ; une réponse tardive s'affiche.
  const tropLong = setTimeout(ratees, ATTENTE_MAX_MS);
  try {
    factures = await facturesFamille(fid);
  } catch (err) {
    console.warn('Factures illisibles', err);
    ratees();
    return;
  } finally { clearTimeout(tropLong); }
  if (lecture !== lectureFactures || session?.fid !== fid) return;
  // Les factures arrivent (01/12) : la carte grandit en douceur et les lignes viennent en fondu, au lieu de pousser
  // d'un coup « Résilier » vers le bas.
  hauteurDouce(liste.closest('.card') || liste, () => {
  $('factures-chargement').hidden = true;
  $('factures-reessayer').hidden = true;
  $('factures-vide').textContent = 'Aucune facture pour l\u2019instant.';
  $('factures-vide').hidden = factures.length > 0;
  for (const f of factures) {
    const li = document.createElement('li');
    const quand = Object.assign(document.createElement('span'), { className: 'facture-quand', textContent: jourMois(f.le) });
    if (f.statut === 'a-payer') quand.append(Object.assign(document.createElement('small'), { textContent: 'À régler' }));
    else if (f.numero) quand.append(Object.assign(document.createElement('small'), { textContent: `Facture ${f.numero}` }));
    li.append(quand, Object.assign(document.createElement('span'), { className: 'facture-montant', textContent: euros(f.montant || 0) }));
    const lien = f.statut === 'a-payer' ? f.page : (f.pdf || f.page);
    if (lien) {
      li.append(f.statut === 'a-payer'
        ? Object.assign(document.createElement('a'), { className: 'facture-lien facture-regler', href: lien, target: '_blank', rel: 'noopener', textContent: 'Régler' })
        : lienPdf(lien, `Télécharger la facture du ${jourMois(f.le)}`));
      // La ligne entière touchée : comme son lien (audit des touchers, 17/11).
      li.classList.add('ligne-touchable');
      li.addEventListener('click', (e) => { if (!e.target.closest('a')) li.querySelector('.facture-lien').click(); });
    }
    // Les factures arrivent l'une après l'autre en fondu, comme les autres listes (Tanguy, 1/12 : rien n'arrive brut).
    li.classList.add('arrive');
    li.style.animationDelay = `${Math.min(liste.children.length, 5) * 60}ms`;
    liste.append(li);
  }
  listeCourte(liste, { dernier: 'Voir la dernière' });
  direFinRatee();
  });
  renderAttestations(liste);
}
// Le réseau revient pendant qu'on regarde la page : les factures aussi, sans avoir à toucher « Réessayer » (31/12).
window.addEventListener('online', () => {
  if (!session || $('view-abonnement').hidden || $('factures-reessayer').hidden) return;
  $('abo-page-error').hidden = true;
  $('factures-reessayer').click();
});
$('factures-reessayer')?.addEventListener('click', () => { if (finRatee) relireFin(); renderFactures(); });
// Attestations fiscales (NOVA, functions/attestations.js) : en tête des factures, au payeur seulement. Rien tant que
// Papote n'a pas de numéro : la liste du serveur est vide. Une erreur ne cache pas les factures.
async function renderAttestations(liste) {
  // La famille porte attestationFiscale (année de la dernière) dès qu'une est partie : sinon, aucun appel au serveur.
  if (!jePaie() || !session?.family?.attestationFiscale) return;
  let attestations = [];
  const lecture = lectureFactures;
  try { attestations = await attestationsFamille(session.fid); } catch (err) {
    console.warn('Attestations illisibles', err);
    if (lecture !== lectureFactures) return;
    const li = Object.assign(document.createElement('li'), { className: 'arrive' });
    li.append(Object.assign(document.createElement('span'), { className: 'facture-quand', textContent: 'Attestation fiscale pas chargée' }),
      boutonReessayer(() => { li.remove(); renderAttestations(liste); }));
    liste.prepend(li);
    listeCourte(liste, { dernier: 'Voir la dernière' });
    return;
  }
  if (lecture !== lectureFactures) return;
  for (const a of [...attestations].reverse()) {
    const li = document.createElement('li');
    const quand = Object.assign(document.createElement('span'), { className: 'facture-quand', textContent: `Attestation fiscale ${a.annee}` });
    quand.append(Object.assign(document.createElement('small'), { textContent: 'Pour votre déclaration de revenus' }));
    li.append(quand, Object.assign(document.createElement('span'), { className: 'facture-montant', textContent: a.montant }));
    const lien = a.lien; // PDF dans Storage : un autre site, il s'ouvre dehors
    li.append(lienPdf(lien, `Télécharger l'attestation fiscale ${a.annee}`));
    li.classList.add('ligne-touchable', 'arrive');
    li.addEventListener('click', (e) => { if (!e.target.closest('a')) li.querySelector('.facture-lien').click(); });
    liste.prepend(li);
  }
  if (attestations.length) $('factures-vide').hidden = true;
  listeCourte(liste, { dernier: 'Voir la dernière' });
}
// Commande payée sur le site : un responsable la relie avec son code, ou avec l'e-mail du compte.
document.querySelectorAll('[data-order-form]').forEach((form) => form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = form.querySelector('.order-code');
  const btn = form.querySelector('button');
  btn.disabled = true;
  try {
    await rattacherCommande(session.fid, input.value);
    input.value = '';
    toast('La commande est reliée à votre famille.');
  } catch (err) {
    console.error(err);
    const code = err.code || '';
    notice(code.endsWith('not-found')
      ? (input.value.trim()
        ? "Ce code de commande est inconnu. Vérifiez-le dans l'e-mail de confirmation."
        : `Aucune commande trouvée pour ${myEmail()}. Entrez le code de commande, il est sur la page de confirmation et sur la facture.`)
      : code.endsWith('invalid-argument') ? 'Ce code de commande n\'a pas le bon format (8 lettres, comme ABCD-EFGH).'
        : code.endsWith('failed-precondition') ? 'Cette famille a déjà un abonnement.'
          : code.endsWith('permission-denied') ? 'Seul un responsable de la famille peut relier une commande.'
            : 'La vérification a échoué. Réessayez dans un instant.');
  } finally {
    btn.disabled = false;
  }
}));

// L'abonnement est dans Profil.
function ouvrirAbonnement() {
  ouvrirReglages('profil');
  requestAnimationFrame(() => $('abo-card').scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

// ---------- Boutons de l'assistant (bulle chat-support.js) : window.papoteAller(nom) ----------
// La bulle propose « Ouvrir “Dépanner la tablette” »… sous sa réponse ; le bouton appelle papoteAller(nom).
// On montre l'écran tout de suite et on rend true ; false si ce n'est pas possible maintenant (la bulle retire
// alors le bouton). Rien n'est jamais fait à la place de la personne : on ouvre l'écran, elle appuie.
// Historique : on redescend d'abord sur l'accueil (history.go, asynchrone), puis on empile UNE entrée pour l'écran,
// au popstate de ce retour : « retour » ramène donc à l'accueil, et deux appels de suite n'empilent rien de plus.
const carteReglages = (id) => () => {
  const carte = $(id);
  // Carte réservée aux responsables (cachée) : la page Réglages, avec sa note « Réglages de la tablette » si elle est là.
  const cible = carte && !carte.hidden ? carte : (!$('tablet-owner-note').hidden ? $('tablet-owner-note') : $('view-settings'));
  montrerPanneauDe(cible);
  if (cible.tagName === 'DETAILS') cible.open = true; // « Dépanner » : la ligne s'ouvre
  cible.scrollIntoView({ block: 'start' });
};
// Tanguy, 23/12 : le bouton du chat ouvre directement le réglage (« Météo » déjà déplié, sans clavier) ; une ligne
// sans fenêtre à déplier (interrupteur, « Vérifier la caméra ») s'éclaire doucement pour qu'on la voie tout de suite.
// Une seule fois, l'écran posé (sinon le retour en cours refermerait le réglage).
const deplierOuEclairer = (id) => () => {
  const debut = Date.now();
  const essayer = () => {
    const carte = $(id);
    const pret = carte && !carte.hidden && carte.offsetParent && !$('view-settings').hidden;
    if (!pret) { if (Date.now() - debut < 2500) setTimeout(essayer, 100); return; }
    const modifier = carte.classList.contains('setting') && carte.querySelector('.setting-modify');
    if (modifier) { if (!carte.classList.contains('editing')) modifier.click(); return; }
    // Ligne basse de la page : amenée au milieu de l'écran, pas sous l'en-tête fixe.
    carte.scrollIntoView({ block: 'center' });
    carte.classList.remove('eclaire');
    void carte.offsetWidth; // l'éclairage repart s'il était déjà là
    carte.classList.add('eclaire');
    setTimeout(() => carte.classList.remove('eclaire'), 2200);
  };
  essayer();
};
const ALLER_REGLAGE = (id) => ({ ...ALLER_PAGE('settings', carteReglages(id)), ensuite: deplierOuEclairer(id) });
const ALLER_PAGE = (nom, apres) => ({ etat: { page: nom, onglet: false }, montrer: () => openPage(nom, false), apres });
const ALLER_ONGLET = (vue, carte) => ({
  etat: carte ? { vue, carte } : { vue },
  montrer: () => { stopPage?.(); stopPage = null; page = null; show(`view-${vue}`); },
  apres: carte ? () => $(carte).scrollIntoView({ block: 'start' }) : null,
});
const ECRANS_ALLER = {
  depanner: ALLER_PAGE('settings', carteReglages('remote-card')),
  wifi: ALLER_REGLAGE('wifi-card'),
  membres: ALLER_PAGE('settings', () => { reglagesPanneau = 'famille'; majReglagesChoix('view-settings'); (!$('requests-card').hidden ? $('requests-card') : $('members').closest('.card')).scrollIntoView({ block: 'start' }); }),
  // Le numéro de Mamie, à remettre dans ses contacts (Tanguy, 26/12). Pas encore de numéro : le haut de « La famille ».
  numero: { ...ALLER_PAGE('settings', () => { reglagesPanneau = 'famille'; majReglagesChoix('view-settings'); ($('numero-mamie') || $('members').closest('.card')).scrollIntoView({ block: 'center' }); }), ensuite: deplierOuEclairer('numero-mamie') },
  volumes: ALLER_REGLAGE('volume-card'),
  nuit: ALLER_REGLAGE('sleep-card'),
  // Tanguy, 23/12 : chaque bouton du chat mène droit au réglage cité (la météo, pas le haut des réglages).
  sonnerie: ALLER_REGLAGE('sons-card'),
  lecture: ALLER_REGLAGE('opt-lecture-ligne'),
  camera: ALLER_REGLAGE('btn-verif-camera'),
  qualite: ALLER_REGLAGE('qualite-visio-card'),
  accueil: ALLER_REGLAGE('accueil-card'),
  defilement: ALLER_REGLAGE('diaporama-card'),
  meteo: ALLER_REGLAGE('meteo-card'),
  jeux: ALLER_REGLAGE('opt-jeux-ligne'),
  sos: ALLER_REGLAGE('sos-ordre-card'),
  alerte: ALLER_REGLAGE('alerte-pas-vue-card'),
  // « Redémarrer la tablette » : « Dépanner » ouvert, puis la fenêtre « Redémarrer la tablette de … ? » du bouton
  // lui-même (c'est la personne qui confirme). Tablette injoignable : le bouton est caché, « Dépanner » le dit.
  redemarrer: { ...ALLER_PAGE('settings', carteReglages('remote-card')), ensuite: () => {
    // Réglages s'affiche en fondu : on attend (2,5 s au plus) que « Dépanner » soit ouvert et son bouton visible.
    const debut = Date.now();
    const essayer = () => {
      const b = document.querySelector('#remote-card [data-cmd="restart"]');
      const pret = b && !b.hidden && !b.disabled && $('remote-card').open && !$('view-settings').hidden && b.offsetParent;
      if (document.querySelector('.dialog-back:not(.closing)')) return;
      if (pret) { b.click(); return; }
      if (Date.now() - debut < 2500) setTimeout(essayer, 100);
    };
    essayer();
  } },
  options: ALLER_PAGE('settings', carteReglages('group-tablet')),
  inviter: ALLER_PAGE('invite'),
  abonnement: ALLER_ONGLET('profile', 'abo-card'),
  profil: ALLER_ONGLET('profile'),
  notifications: ALLER_ONGLET('notifs'),
  photos: ALLER_PAGE('photos'),
  videos: ALLER_PAGE('videos'), // « Mamie a vu votre vidéo » (19/12)
  messages: ALLER_PAGE('messages'),
  agenda: ALLER_PAGE('agenda'),
  anniversaires: ALLER_PAGE('anniversaires'), // notification de 9 h « C'est l'anniversaire de X » (21/12)
};
let allerEnAttente = null; // écran à empiler quand le retour à l'accueil sera fini

// Object.hasOwn n'existe pas avant Chrome 93 (Samsung Internet 16) : un lien « ?voir=… » d'un e-mail bloquait
// l'ouverture de l'appli sur l'écran Papote.
const aEcran = (nom) => Object.prototype.hasOwnProperty.call(ECRANS_ALLER, nom);
function papoteAller(nom) {
  if (typeof nom !== 'string' || !aEcran(nom)) return false;
  const ecran = ECRANS_ALLER[nom];
  if (!session?.family || sansAbonnement() || !$('view-sans-abo').hidden) return false;
  if (!$('call').hidden || !$('incoming').hidden || document.querySelector('.guide-back')) return false;
  // Pas encore connecté, accueil pas prêt, question ouverte (Se déconnecter ?…) : false. La bulle qui reprend une
  // conversation venue du site (#chat=…) rappelle chaque seconde : l'écran s'ouvre dès que l'accueil est là.
  if (!$('loading').hidden || VUES_PARCOURS.some((v) => !$(v).hidden)) return false;
  if (document.querySelector('.dialog-back:not(.closing)')) return false;
  // Deuxième appel avant la fin du retour à l'accueil : pas de second history.go ; le dernier écran l'emporte.
  if (allerEnAttente) {
    closeSheets();
    closeViewer();
    allerEnAttente.ecran = ecran;
    ecran.montrer();
    requestAnimationFrame(() => ecran.apres?.());
    return true;
  }
  const attendre = niveau() > 0;
  goHome(); // ferme feuilles et visionneuse ; au-dessus de l'accueil, lance history.go(-n)
  ecran.montrer();
  requestAnimationFrame(() => ecran.apres?.());
  // ensuite (« Redémarrer ») : une seule fois, l'historique calme, sinon le retour en cours fermerait sa fenêtre.
  if (!attendre) { empiler(ecran.etat); requestAnimationFrame(() => requestAnimationFrame(() => ecran.ensuite?.())); return true; }
  const enCours = { ecran };
  allerEnAttente = enCours;
  const debut = Date.now();
  const finir = (e) => {
    // WebKit (iPhone) peut rendre history.go(-2) en deux popstate : empiler au premier faisait effacer l'entrée de
    // l'écran par le second (retour = rien, 19/12, iPhone SE). On attend que l'historique soit calme 300 ms.
    if (e) { clearTimeout(enCours.calme); enCours.calme = setTimeout(finir, 300); return; }
    // Secours sans popstate alors que le retour n'est pas encore arrivé (WebKit lent sur history.go(-2), Mon profil
    // ouvert depuis Réglages) : on attend encore, jusqu'à 10 s, au lieu d'abandonner l'entrée de l'écran.
    if (!e && niveau() && Date.now() - debut < 10_000 && allerEnAttente === enCours) { enCours.secours = setTimeout(finir, 500); return; }
    window.removeEventListener('popstate', finir);
    clearTimeout(enCours.secours);
    clearTimeout(enCours.calme);
    if (allerEnAttente !== enCours) return;
    allerEnAttente = null;
    if (niveau()) return;
    empiler(enCours.ecran.etat);
    // Le retour de l'historique a pu remettre la page en haut (défilement restauré) : la carte revient sous les yeux.
    requestAnimationFrame(() => { enCours.ecran.apres?.(); requestAnimationFrame(() => enCours.ecran.ensuite?.()); });
  };
  window.addEventListener('popstate', finir);
  enCours.secours = setTimeout(finir, 3000);
  return true;
}
window.papoteAller = papoteAller;
$('abo-banner-btn').addEventListener('click', () => {
  const abo = session.family.abonnement;
  // La page de paiement met quelques secondes à s'ouvrir : la promesse rendue fait tourner le bouton (retour.js).
  // Un autre responsable que le payeur : la page « Abonnement et paiement », où il peut payer à sa place (10/12).
  if (regleAttendu) return undefined;
  if (jePaie() && retardAffiche() && abo.stripeCustomerId) {
    return (maCarteAttendue() ? payerALaPlace(session.fid) : reglerRetard()).catch((err) => {
      console.error(err);
      const dit = messageServeur(err);
      if (dit) { notice(dit); return; }
      fenetreDepanner('La page de paiement ne s\'ouvre pas', VERIFIER_RESEAU, { reessayer: true }).then((oui) => { if (oui) retoucher($('abo-banner-btn')); });
    });
  }
  return ouvrirAbonnement();
});
// Encart doré « Passer au prélèvement » (Tanguy, 10/11) : responsables d'une famille qui paie par carte, 15 jours
// après le premier prélèvement. « Plus tard » le masque 7 jours sur ce téléphone ; il disparaît dès le SEPA actif.
// Au retour de la page Stripe (?sepa=ok), il reste caché le temps que le serveur note le nouveau moyen.
const SEPA_PLUS_TARD_KEY = 'papote.sepaPlusTard';
const SEPA_ENVOYE_KEY = 'papote.sepaEnvoye';
const SEPA_PLUS_TARD_MS = 7 * 24 * 3600 * 1000;
function lireSepa(cle) {
  try { return JSON.parse(localStorage.getItem(cle) || '{}') || {}; } catch (e) { return {}; }
}
function ecrireSepa(cle, fid, valeur) {
  const v = lireSepa(cle);
  if (valeur == null) delete v[fid]; else v[fid] = valeur;
  try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* rien : l'encart revient simplement */ }
}
function renderSepa() {
  const fid = session.fid;
  const fam = session.family;
  // Payeur changé par Papote : d'abord sa carte. L'encart mène à la page qui dit pourquoi, avec le bouton.
  // Décès déclaré : l'accueil ne le réclame plus, la page « Abonnement et paiement » le propose encore.
  badgeDu('carte-encart', !!fid && amFamilyAdmin() && maCarteAttendue() && !enDeuil());
  // Prélèvements en pause (hospitalisation) : pas d'encart « passez au prélèvement » à ce moment-là (3e passe, 10/12).
  // Seulement à celui qui paie (10/12) : le compte bancaire devient celui de l'abonnement (le serveur le vérifie aussi).
  const raison = raisonSepa(fam);
  const du = !!fid && amFamilyAdmin() && jePaie() && !!raison && !finInfo?.pause && !carteAttendue();
  // SEPA actif : on oublie les petits mots gardés sur ce téléphone.
  if (fid && fam?.paiement?.moyen === 'sepa') ecrireSepa(SEPA_ENVOYE_KEY, fid, null);
  const masqueJusqua = Number(lireSepa(SEPA_PLUS_TARD_KEY)[fid]) || 0;
  const envoyeLe = Number(lireSepa(SEPA_ENVOYE_KEY)[fid]) || 0;
  // Mandat signé il y a moins d'une heure : le serveur le note dans quelques secondes.
  const enCours = envoyeLe && Date.now() - envoyeLe < 3600e3;
  // « Plus tard » touché avant un refus de la carte : la proposition revient une fois le retard réglé (Tanguy, 29/12).
  const masque = Date.now() < masqueJusqua && !(raison === 'refus' && refusDeCarte(fam) > masqueJusqua - SEPA_PLUS_TARD_MS);
  const voir = du && !masque && !enCours;
  if (voir) {
    const carte = raison === 'expire' ? finDeCarte(fam) : null;
    const [titre, phrase] = carte ? [carte.passe ? 'Votre carte a expiré' : 'Votre carte expire', `${carte.passe ? 'Depuis fin' : 'Fin'} ${carte.mois} : à changer`]
      : ['Passer au prélèvement', raison === 'refus' ? 'Un RIB n\'expire pas' : 'Plus jamais de souci de carte'];
    if ($('sepa-titre').textContent !== titre) $('sepa-titre').textContent = titre;
    if ($('sepa-phrase').textContent !== phrase) $('sepa-phrase').textContent = phrase;
  }
  badgeDu('sepa-encart', voir);
}
// Les trois prochains mois, pour l'image du prélèvement (« Janvier », « Février », « Mars »).
function moisSuivants() {
  const d = new Date();
  return [1, 2, 3].map((n) => {
    const m = new Date(d.getFullYear(), d.getMonth() + n, 1).toLocaleDateString('fr-FR', { month: 'long' });
    return m[0].toUpperCase() + m.slice(1);
  });
}
$('carte-encart').addEventListener('click', () => { ouvrirReglages('profil'); $('btn-abo-page').click(); });
// La carte compacte ouvre la question en petite fenêtre (Tanguy, 23/12) : les deux boutons d'avant, la phrase en dessus.
$('sepa-encart').addEventListener('click', async () => {
  const fid = session?.fid;
  const err = document.createElement('p');
  err.className = 'error';
  err.setAttribute('role', 'alert');
  err.hidden = true;
  const raison = raisonSepa(session?.family);
  const carte = raison === 'expire' ? finDeCarte(session.family) : null;
  const [titre, phrase] = carte ? [carte.passe ? `Votre carte a expiré fin ${carte.mois}` : `Votre carte expire fin ${carte.mois}`,
    'Le plus simple : le prélèvement sur votre compte. Un RIB n\'expire pas. Même montant, même date.']
    : raison === 'refus' ? ['Votre paiement est réglé, merci', 'Pour les prochains mois, choisissez le prélèvement sur votre compte : un RIB n\'expire pas. Même montant, même date.']
      : ['Plus jamais de souci de carte', 'Avec le prélèvement sur votre compte, plus de carte à mettre à jour. Même montant, même date.'];
  const r = await fenetreChamp(titre, phrase, err, [
      { label: 'Passer au prélèvement', cls: 'primary', action: (b) => occupe(b, 'Un instant…', async () => {
        showError(err, '');
        try {
          // La page Stripe met quelques secondes à s'ouvrir : la promesse rendue fait tourner le bouton (retour.js).
          await passerAuSepa(fid); // occupé jusqu'à la page Stripe : un 2e toucher en demandait une autre
        } catch (e) {
          console.error(e);
          showError(err, messageServeur(e) || "La page n'a pas pu s'ouvrir. Réessayez dans un instant.");
        }
      }) },
      ...(carte ? [{ label: 'Changer de carte', cls: 'secondary', action: (b) => occupe(b, 'Un instant…', async () => {
        showError(err, '');
        try {
          await ouvrirPortail(fid);
        } catch (e) {
          console.error(e);
          showError(err, messageServeur(e) || "La page n'a pas pu s'ouvrir. Réessayez dans un instant.");
        }
      }) }] : []),
      { label: 'Plus tard', value: 'plus-tard', cls: 'link' },
    ], 'carte', { corpsApres: true, scene: carte ? sceneCarteExpire({ fin: session.family.paiement.carteExpire })
      : raison === 'refus' ? scenePaiementRegle() : scenePrelevement({ mois: moisSuivants() }) });
  if (r !== 'plus-tard' || session?.fid !== fid) return;
  ecrireSepa(SEPA_PLUS_TARD_KEY, fid, Date.now() + SEPA_PLUS_TARD_MS);
  renderSepa();
  toast('D\'accord, nous vous le reproposerons dans quelques jours.');
});

// En pause, arrêt automatique annoncé et pas encore passé : régler avant fait continuer l'abonnement (Tanguy, 29/12).
const arretPourImpaye = (abo) => !!(abo && abo.statut === 'suspendu' && abo.arretImpaye === true && abo.resiliationLe && toDate(abo.resiliationLe) > new Date());

// Essai de plus de 31 jours : la tablette n'est pas encore partie (le premier mois sera recalé à la réception).
function enAttenteEnvoi(abo) {
  return !!(abo && abo.essaiJusqua && toDate(abo.essaiJusqua) - Date.now() > 31 * 24 * 3600 * 1000);
}
// Date d'arrêt annoncée avant de résilier (sans engagement) : fin du mois en cours, prélevé à l'arrêt.
function dateArret(abo) {
  const fin = [abo.essaiJusqua, abo.finPeriode].map((t) => (t ? toDate(t) : null)).filter(Boolean)
    .sort((a, b) => b - a)[0];
  return fin ? avec1er(fin.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })) : null;
}

$('btn-resilier').addEventListener('click', async () => {
  const { fid } = session;
  const nom = session.family.name;
  // Décès du proche : un choix de « Résilier l'abonnement » (Tanguy, 18/12), plus un lien à part sur la page.
  // La croix ferme sans rien résilier.
  const quiSansNom = session.family.nomAChoisir || !nom ? 'Votre proche' : nom;
  const raison = await chooseAction('Pourquoi arrêtez-vous Papote ?', [
    { label: `${quiSansNom} nous a quittés`, value: 'deces' },
    { label: 'Une autre raison', value: 'autre' },
  ], null, 'help'); // le petit logo rond des autres fenêtres (Tanguy, 18/12)
  if (raison === 'deces') { await resilierDeces(); return; }
  if (raison !== 'autre') return;
  const quand = dateArret(session.family.abonnement);
  // Retard réglé après l'annonce de l'arrêt : jusqu'à la date qui était prévue, plus aucun mois (functions, regleAvant).
  const regleAvant = session.family.abonnement?.regleAvant;
  // En retard : la somme due le reste. En pause, le dernier mois n'est prélevé que si elle est réglée (l'e-mail le détaille).
  const { statut, gratuit } = session.family.abonnement || {};
  // Code promo « tout gratuit » (gratuit, functions) : aucun dernier mois non plus.
  const ensuite = gratuit || (regleAvant && toDate(regleAvant) > new Date()) ? 'Plus rien ne sera prélevé.'
    : statut === 'suspendu' ? 'Les mois en retard restent à régler.'
      : `${statut === 'impaye' ? 'Le paiement en retard reste à régler. ' : ''}Ce dernier mois est prélevé à l'arrêt, puis plus rien.`;
  // Une seule étape avant la résiliation (la loi veut une résiliation en ligne simple).
  const suite = [`Papote s'arrêtera ${quand ? `le ${quand}, ` : ''}à la fin du mois en cours. ${ensuite}`];
  if (session.family.abonnement?.tablette !== 'achetee') suite.push('La tablette sera à nous renvoyer. Le retour est offert.');
  let confirme = false;
  await avantDePartir({
    intro: `En résiliant, ${nom} perdra :`,
    perdu: [
      'les photos et les vidéos de la famille sur sa tablette',
      'les appels vidéo avec vous',
      'les messages et les rappels de l\'agenda',
    ],
    suite,
  }, () => {
    confirme = true;
    return aboIci('La résiliation n\'est pas confirmée', async () => {
      const { le, annulee } = await resilier(session.fid);
      // Commande encore annulable (écran resté ouvert) : le serveur l'annule, plus avantageux que la résiliation.
      if (annulee) return ['Votre commande est annulée', 'Aucun mois n\'est prélevé et ce que vous avez payé vous est remboursé.\nUn e-mail de confirmation part à l\'adresse de la commande.'];
      return ['Résiliation enregistrée', `Papote s'arrêtera le ${dateLongue(le) || quand || 'dernier jour du mois en cours'}.\nUn e-mail de confirmation part à l'adresse de la commande.`];
    });
  });
  if (!confirme && session?.fid === fid) toast('Merci de rester avec Papote.');
});

// Décès du proche (audit « mauvais jours », 5/11) : pas d'« Avant de partir » ni de « Merci de rester », un seul
// geste, des mots justes ; le serveur envoie des e-mails de deuil et n'écrit plus de nouvelles à cette adresse.
// annulation : { jusqua, montant } pendant les 30 premiers jours. Le serveur annule alors la commande (rien n'est prélevé,
// tout est remboursé), avec les e-mails de deuil et 60 jours pour rendre la tablette.
async function resilierDeces(annulation = null) {
  const quand = dateArret(session.family.abonnement);
  // Tablette prêtée : 60 jours pour la rendre après un décès (Tanguy, 5/11), au lieu de 30.
  const tablette = session.family.abonnement?.tablette !== 'achetee'
    ? '\nMerci de nous renvoyer la tablette dans les deux mois. Le retour est offert.' : '';
  const garder = 'Les photos, les vidéos et les messages restent dans l\'appli trois mois : vous pourrez tout garder avec « Tout télécharger », sur la page Photos.';
  const chezLui = !annulation || (annulation.jusqua !== null && annulation.jusqua !== undefined);
  const rendu = annulation?.montant ? ` Les ${euros(annulation.montant)} payés vous sont remboursés ${chezLui ? 'à son retour' : 'tout de suite'}.` : '';
  const question = annulation
    ? `Nous sommes sincèrement désolés. Papote s'arrête tout de suite, sans autre démarche ni justificatif, et rien n'est prélevé.\n${chezLui ? `${garder}${tablette}${rendu}` : rendu.trim()}`
    : `Nous sommes sincèrement désolés. Papote s'arrêtera ${quand ? `le ${quand}` : 'à la fin du mois en cours'}, sans autre démarche ni justificatif.\n${garder}${tablette}`;
  await questionFaire(question, () => aboIci('Ce n\'est pas encore enregistré', async () => {
    const { fid } = session;
    await resilier(fid, { motif: 'deces' });
    if (annulation && session?.fid === fid) { finCle = null; await renderFinDeContrat(session.family.abonnement); }
    return ['C\'est noté', 'Toutes nos pensées vous accompagnent.', { sobre: true }];
  }), 'Arrêter Papote', annulation ? 'Retour' : 'Annuler'); // « Annuler » tout court : la commande, ou la fenêtre ?
}

$('btn-garder').addEventListener('click', () => withAboError(async () => {
  await annulerResiliation(session.fid);
  fenetreFaite('Résiliation annulée', 'Votre abonnement continue comme avant.');
}));


// Boutons des formules. La page Stripe met quelques secondes à s'ouvrir : le bouton choisi
// tourne tout de suite et les autres attendent, pour qu'on ne clique pas deux fois.
function boutonsFormules(liste, erreur) {
  const boutons = FORMULES.map((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'abo-formule';
    const remettre = () => {
      const titre = document.createElement('strong');
      titre.textContent = f.titre;
      const prix = document.createElement('span');
      prix.textContent = f.prix;
      b.replaceChildren(titre, prix);
      b.classList.remove('en-cours');
    };
    remettre();
    b.remettre = remettre;
    b.addEventListener('click', async () => {
      if (b.disabled) return;
      erreur.hidden = true;
      boutons.forEach((x) => { x.disabled = true; });
      const titre = document.createElement('strong');
      titre.append(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Ouverture du paiement…');
      const prix = document.createElement('span');
      prix.textContent = f.titre;
      b.replaceChildren(titre, prix);
      b.classList.add('en-cours');
      try {
        await payer(session.fid, f.formule, f.tablette);
        // Sinon le bouton garde « Ouverture du paiement… » jusqu'à la page Stripe.
      } catch (err) {
        // Le serveur dit pourquoi il refuse (7e passe « états de transition », 10/12) : abonnement arrêté par Papote,
        // mois resté impayé, tablette déjà en route vers Papote, plus de tablette en stock. Avant, on lisait
        // « Réessayez dans un instant » et chaque nouvel essai répondait la même chose.
        const complet = String(err?.code || '').endsWith('resource-exhausted') && /\s/.test(String(err?.message || ''))
          ? String(err.message).replace(/\s*\[\d{1,3}\]$/, '') : '';
        const dit = messageServeur(err) || complet;
        if (dit) console.warn('Paiement refusé par le serveur', dit); else console.error(err);
        showError(erreur, dit || "L'opération n'a pas pu aboutir. Réessayez dans un instant.");
        // Plus de tablette en stock (10/12) : le message renvoie vers « Être prévenu » du site, le lien direct suit
        // (nouvel onglet : l'appli reste où elle en est ; Tanguy, 05/12).
        if (complet) {
          const lien = 'https://mapapote.fr/?complet=1#prevenir'; // un autre site : le nouvel onglet est permis
          erreur.append(' ', Object.assign(document.createElement('a'), {
            href: lien, target: '_blank', rel: 'noopener', textContent: 'Être prévenu',
          }));
        }
        boutons.forEach((x) => { x.disabled = false; x.remettre(); });
      }
    });
    return b;
  });
  liste.replaceChildren(...boutons);
  return boutons;
}
const boutonsAbo = [...boutonsFormules($('abo-formules'), $('abo-error')), ...boutonsFormules($('sans-abo-formules'), $('sans-abo-error'))];
// Retour arrière depuis Stripe (page gardée en cache) : les boutons redeviennent normaux.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) boutonsAbo.forEach((b) => { b.disabled = false; b.remettre(); });
});

// Code de commande arrivé par le lien du site : prérempli, et relié tout seul si la famille l'attend.
let autoLinkTried = false;
async function useOrderCodeFromSite(statut, owner) {
  let code = null;
  try { code = localStorage.getItem('papote.codeCommande'); } catch (e) { /* rien */ }
  if (!code) return;
  document.querySelectorAll('.order-code').forEach((input) => { if (!input.value) input.value = code; });
  if (!owner || statut !== 'aucun' || autoLinkTried) return;
  autoLinkTried = true;
  try {
    await rattacherCommande(session.fid, code);
    try { localStorage.removeItem('papote.codeCommande'); } catch (e) { /* rien */ }
    toast('La commande est reliée à votre famille.');
  } catch (err) {
    console.warn('Commande du site non reliée', err);
  }
}

// ---------- Fin de contrat : annulation de commande et tablette à rendre ----------

let finCle = null;
let finInfo = null;
let finLuLe = 0;
let finRatee = false;
let finFamille = null;
const FIN_RELIRE_MS = 5 * 60_000;
// Retour de la tablette, remboursement : calculés par le serveur, sans écoute en direct. Relus en ouvrant les Réglages
// ou « Abonnement et paiement » quand la réponse a plus de 5 minutes, ou n'est pas venue ; l'écran ne montre rien.
let finMuette = false; // ce qui manque concerne ce proche (responsable, avec un abonnement)
// Même panne pour les factures : une seule phrase et un seul « Réessayer » pour tout (31/12). essai : on vient de toucher.
function direFinRatee(essai = false) {
  const abo = session?.family?.abonnement;
  const factures = !$('factures-reessayer').hidden;
  if (factures) $('factures-vide').textContent = `Les factures${finMuette ? ' et la suite de votre commande' : ''} n'ont pas pu être chargées.`;
  $('fin-ratee').hidden = !finMuette || factures;
  $('fin-ratee-profil').hidden = !finMuette || !(abo?.resiliationLe || abo?.statut === 'resilie');
  for (const id of ['fin-ratee', 'fin-ratee-profil']) {
    const b = $(id).querySelector('.reessayer');
    b.disabled = essai;
    b.textContent = essai ? 'Un instant…' : 'Réessayer';
  }
}
function relireFin() {
  if (!session?.family?.abonnement || !(finRatee || Date.now() - finLuLe > FIN_RELIRE_MS)) return;
  finCle = null;
  renderFinDeContrat(session.family.abonnement);
}
for (const id of ['fin-ratee', 'fin-ratee-profil']) {
  $(id)?.querySelector('.reessayer').addEventListener('click', () => {
    direFinRatee(true);
    relireFin();
  });
}
let resilierPossible = false; // calculé par renderAbonnement
const euros = (centimes) => `${(centimes / 100).toLocaleString('fr-FR', { minimumFractionDigits: centimes % 100 ? 2 : 0 })} €`;
const jourMois = (ms) => avec1er(new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }));

// Pause des prélèvements pendant une hospitalisation (posée par Papote, e-mail « Vos prélèvements sont en pause ») :
// la page disait encore « Prochain prélèvement le … » à celui qui arrivait par le bouton de cet e-mail (2e passe
// du 09/12). Même phrase que l'e-mail, à la place de la date. Appelée quand finInfo arrive et à chaque rendu.
function direPause(abo) {
  if (!finInfo?.pause || abo?.statut !== 'actif' || abo.resiliationLe) return;
  // Un mois n'est offert qu'au-delà de 2 semaines d'hôpital : la date du prochain vrai prélèvement vient du serveur.
  const pause = [`Hospitalisation notée jusqu'au ${jourMois(finInfo.pause)}`,
    ...(finInfo.pauseProchain ? [`Prochain prélèvement le ${sansAnnee(jourMois(finInfo.pauseProchain))}`] : [])];
  direLignesAbo(lignesAbo.filter((t) => !/^(Prochain|Premier) prélèvement|^Hospitalisation notée/.test(t)).concat(pause));
  $('abo-page-resume').hidden = false;
}

// « La tablette est à nous renvoyer » (7e passe « états de transition », 10/12) : la phrase restait sous « Résilié »
// pour toujours, même une fois la tablette bien reçue (à côté de « Tablette bien reçue, merci ») et après une commande
// annulée avant l'envoi (aucune tablette n'était venue). Arrêt prévu : elle sera à renvoyer. Arrêté : seulement tant
// que Papote l'attend (fiche du retour pour un responsable, families/{fid}.fin pour tous).
const RENVOYER_TABLETTE = 'La tablette est à nous renvoyer, sans frais';
function tabletteARendreDite(abo) {
  if (arretPourImpaye(abo)) return false; // il peut encore régler et la garder
  if (abo?.statut !== 'resilie') return true;
  if (session.family.colis?.etape === 'annulee') return false;
  const r = finInfo?.restitution?.statut;
  if (r) return ['attendue', 'echec', 'facturee'].includes(r);
  return ['retour', 'deces'].includes(session.family.fin?.etat);
}
// Une information par ligne (Tanguy, 31/12), dans « Mon profil » et en tête de « Abonnement et paiement » : une seule source.
let lignesAbo = [];
function direLignesAbo(lignes) {
  lignesAbo = lignes;
  for (const id of ['abo-details', 'abo-page-details']) {
    $(id).replaceChildren(...lignes.map((t) => Object.assign(document.createElement('span'), { className: 'abo-ligne', textContent: t })));
  }
}
const sansAnnee = (date) => date.replace(/ \d{4}$/, '');
function direTablette(abo) {
  if (!abo?.resiliationLe || abo.tablette === 'achetee') return;
  direLignesAbo(lignesAbo.filter((t) => t !== RENVOYER_TABLETTE).concat(tabletteARendreDite(abo) ? RENVOYER_TABLETTE : []));
  $('abo-page-resume').hidden = !lignesAbo.length && abo.statut !== 'resilie';
}

// Demandé au serveur une fois par état d'abonnement (pas à chaque mise à jour de la famille).
async function renderFinDeContrat(abo) {
  const cle = `${session.fid}|${JSON.stringify(abo || null)}`;
  if (!abo || !amFamilyAdmin()) {
    finCle = cle;
    finInfo = null;
  } else if (cle !== finCle) {
    finCle = cle;
    finLuLe = Date.now();
    const { fid } = session;
    let lu;
    // Pas de réponse : ce qu'on savait de cette famille reste affiché.
    const demande = finDeContrat(fid);
    try { lu = await avantTropTard(demande); } catch (err) { console.warn('Fin de contrat illisible', err); }
    // La réponse arrive après qu'on a dit « pas chargé » : elle s'affiche quand même.
    if (lu === undefined) {
      demande.then((tard) => {
        if (cle !== finCle || !finRatee || session?.fid !== fid) return;
        finRatee = false;
        finInfo = tard;
        finFamille = fid;
        renderFinDeContrat(session.family.abonnement);
      }, () => {});
    }
    if (cle !== finCle) return;
    finRatee = lu === undefined;
    finInfo = finRatee ? (finFamille === fid ? finInfo : null) : lu;
    finFamille = fid;
  }
  // Pas de réponse : ce qui manque (annuler la commande, renvoyer la tablette) ne se devine pas, on le dit (31/12).
  finMuette = finRatee && !!abo && amFamilyAdmin();
  direFinRatee();
  if (finInfo?.restitution) $('btn-garder').hidden = true;
  renderRetard();
  direTablette(abo);
  direPause(abo);
  if (finInfo?.pause) renderSepa();
  // Tant que la commande peut être annulée (et remboursée), c'est le seul bouton proposé :
  // il arrête aussi l'abonnement. Ensuite, il ne reste que « Résilier l'abonnement ».
  const r = finInfo?.retractation;
  $('btn-retracter').hidden = !r;
  $('btn-resilier').hidden = !resilierPossible || !!r;
  $('retract-info').hidden = !r;
  if (r) {
    $('retract-info').textContent = r.jusqua
      ? `Annulation possible jusqu'au ${jourMois(r.jusqua)} : la tablette nous revient, vous ne payez rien et tout ce que vous avez payé est remboursé, 60 € de mise en service compris. Ensuite, vous pourrez résilier à tout moment.`
      : 'La tablette n\'est pas encore partie : en annulant, vous ne payez rien et les 60 € de mise en service sont remboursés tout de suite.';
  }
  const rest = finInfo?.restitution;
  const remb = finInfo?.remboursement;
  // Résilié, tablette pas encore rendue : on peut la garder et reprendre, sans nouvelle mise en service (C3).
  $('btn-reprendre').hidden = !reprisePossible();
  if (reprisePossible()) $('abo-choices').hidden = true;
  const box = $('retour-box');
  box.hidden = true;
  $('btn-retour-bon').hidden = true;
  $('retour-info').hidden = true;
  $('retour-aide').hidden = true;
  $('btn-renvoyer').hidden = true;
  // Matériel non rendu déjà prélevé (Tanguy, 12/11, A6) : la tablette peut encore revenir, et c'est remboursé.
  const preleve = rest?.statut === 'facturee';
  if (rest && (['attendue', 'echec'].includes(rest.statut) || preleve)) {
    box.hidden = false;
    $('retour-text').textContent = preleve ? 'Tablette pas encore rendue'
      : rest.avant ? `Tablette à nous rendre avant le ${jourMois(rest.avant)}` : 'Tablette à nous rendre';
    // Chacun n'est créé qu'au premier appui, au moment de déposer le colis. Un autre proche voit ceux qui existent.
    montrerChoixRetour(rest);
    const infos = [];
    if (remb?.statut === 'au-retour') infos.push(`${euros(remb.montant)} remboursés dès réception de la tablette.`);
    if (preleve && rest.preleve) infos.push(`${euros(rest.preleve)} ont été prélevés pour le matériel non rendu : ils vous sont remboursés dès que la tablette nous parvient, ou si vous reprenez l'abonnement.`);
    $('retour-info').textContent = infos.join(' ');
    $('retour-info').hidden = !infos.length;
  } else if (finInfo?.retourAnticipe && amFamilyAdmin()) {
    // Arrêt prévu : renvoyer la tablette sans attendre la date d'arrêt (Tanguy, 30/10). Elle marche jusqu'au dépôt.
    box.hidden = false;
    $('retour-text').textContent = 'Vous pouvez nous renvoyer la tablette dès maintenant';
    montrerChoixRetour(null);
  } else if (rest?.statut === 'reste-du') {
    // Colis reçu, prélèvement de ce qui manquait pas passé : plus rien à renvoyer, une somme à régler.
    box.hidden = false;
    $('abo-choices').hidden = true; // pas de nouvel abonnement proposé sous une somme à régler
    $('retour-text').textContent = 'Colis bien reçu, merci';
    $('retour-info').textContent = `Il manquait : ${rest.manquants.join(', ')}. Il reste ${euros(rest.resteDu)} à régler : vérifiez votre moyen de paiement, puis nous relançons le prélèvement.`;
    $('retour-info').hidden = false;
  } else if (rest?.statut === 'rendue') {
    box.hidden = false;
    $('retour-text').textContent = 'Tablette bien reçue, merci';
    if (remb && ['en-cours', 'fait'].includes(remb.statut)) {
      $('retour-info').textContent = `${euros(remb.montant)} remboursés.`;
      $('retour-info').hidden = false;
    }
  }
  // Les champs d'adresse restent ouverts (et remplis) tant que le bouton Mondial Relay est là.
  if ($('btn-renvoyer').hidden) $('retour-adresse').hidden = true;
}

// Mondial Relay, toujours (Tanguy, 31/10 : la main propre ne se propose jamais à la famille).
// QR code à montrer ou bon à imprimer (PDF), et les deux si la famille veut (Tanguy, 29/12 : le QR code seul « peut
// perdre les gens »). Sans adresse connue, le premier appui ouvre les champs d'adresse.
const BOUTONS_RETOUR = { qr: ['btn-renvoyer', 'Afficher le QR code'], bon: ['btn-retour-bon', 'Imprimer le bon de retour'] };
// Ce qui est déjà créé. Serveur d'avant le 29/12 : pas de « bon », l'étiquette sans QR code en est un.
const retourPret = (rest, forme) => (forme === 'qr' ? rest?.qr : rest?.bon || (!rest?.qr && rest?.etiquette)) || null;
function montrerChoixRetour(rest) {
  for (const [forme, [id]] of Object.entries(BOUTONS_RETOUR)) $(id).hidden = !amFamilyAdmin() && !retourPret(rest, forme);
  $('retour-aide').hidden = $('btn-renvoyer').hidden && $('btn-retour-bon').hidden;
}
function ouvrirAdresse() {
  $('retour-adresse').hidden = false;
  $('retour-rue').focus();
  // Les champs viennent au milieu de l'écran : ils restent visibles quand le clavier s'ouvre (l'abonnement est
  // plus haut dans « Mon profil » depuis le 21/11).
  $('retour-adresse').scrollIntoView({ block: 'center' });
}

// Le PDF s'ouvre à part. Juste après sa création, le téléphone peut bloquer l'ouverture (le toucher est trop loin) :
// une fenêtre le propose, et ce toucher-là l'ouvre.
async function ouvrirBon(url) {
  if (window.open(url, '_blank')) return;
  if (await askConfirm('Votre bon de retour est prêt.\nImprimez-le et collez-le sur le carton. Il est aussi dans votre e-mail.', 'Ouvrir le PDF', 'Fermer')) window.open(url, '_blank');
}
const montrerRetour = (forme, url) => (forme === 'qr' ? fenetreQrRetour(url) : ouvrirBon(url));

async function demanderRetour(forme) {
  const boutons = Object.values(BOUTONS_RETOUR).map(([id]) => $(id));
  if (boutons.some((x) => x.disabled)) return;
  const pret = retourPret(finInfo?.restitution, forme);
  if (pret) { montrerRetour(forme, pret); return; }
  if (finInfo && finInfo.adresse === false && $('retour-adresse').hidden) { ouvrirAdresse(); return; }
  const adresse = $('retour-adresse').hidden ? null
    : { rue: $('retour-rue').value, cp: $('retour-cp').value.trim(), ville: $('retour-ville').value };
  const b = $(BOUTONS_RETOUR[forme][0]);
  for (const x of boutons) x.disabled = true;
  b.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Un instant…');
  let cree = null;
  await withAboError(async () => {
    const { fid } = session;
    try {
      cree = await renvoyerTablette(fid, adresse, forme);
    } catch (err) {
      if (err?.details?.adresse) ouvrirAdresse();
      throw err;
    }
    if (session?.fid !== fid) { cree = null; return; } // autre famille ouverte depuis : pas son bon ici
    $('retour-adresse').hidden = true;
    finCle = null;
    await renderFinDeContrat(session.family.abonnement);
  });
  for (const x of boutons) x.disabled = false;
  b.textContent = BOUTONS_RETOUR[forme][1];
  // Bon collé à la main par Papote : pas de QR code, c'est lui qui s'ouvre.
  if (cree) montrerRetour(cree.qr ? 'qr' : 'bon', cree.qr || cree.etiquette);
}
$('btn-renvoyer').addEventListener('click', () => demanderRetour('qr'));
$('btn-retour-bon').addEventListener('click', () => demanderRetour('bon'));

let choixOuvertPour = null; // famille dont « Reprendre un abonnement » a été touché
$('btn-reprendre-abo')?.addEventListener('click', () => {
  choixOuvertPour = session.fid;
  hauteurDouce($('abo-choices'), () => { $('btn-reprendre-abo').hidden = true; $('abo-choix-corps').hidden = false; });
  $('abo-choix-corps').querySelector('button')?.focus({ preventScroll: true });
});
function reprisePossible() {
  return session?.family?.abonnement?.statut === 'resilie' && amFamilyAdmin()
    && ['attendue', 'echec', 'facturee'].includes(finInfo?.restitution?.statut);
}
$('btn-reprendre').addEventListener('click', async () => {
  const abo = session.family.abonnement || {};
  // La formule qu'avait la famille (box ou carte SIM) : le serveur la reprend aussi de lui-même (formuleDeReprise).
  const formule = abo.formule === 'wifi' ? 'wifi' : 'sim';
  const rembourse = finInfo?.restitution?.statut === 'facturee' && finInfo.restitution.preleve
    ? `\nLes ${euros(finInfo.restitution.preleve)} prélevés vous sont remboursés.` : '';
  await questionFaire(questionReprise(formule, rembourse),
    () => aboIci('L\'abonnement n\'a pas repris', () => payer(session.fid, formule, abo.tablette || 'incluse')), 'Reprendre');
});

$('btn-retracter').addEventListener('click', async () => {
  const r = finInfo?.retractation;
  if (!r) return;
  const quand = r.jusqua === null || r.jusqua === undefined ? 'tout de suite' : 'dès que la tablette nous revient';
  const montant = r.montant ? ` Tout ce que vous avez payé (${euros(r.montant)}) vous est remboursé ${quand}.` : '';
  // « Annuler » à côté d'« Annuler ma commande » ne disait pas lequel des deux garde Papote (24/12).
  let mener = false;
  const qui = session.family.nomAChoisir || !session.family.name ? 'Votre proche' : session.family.name;
  const fait = await questionAnnulation(`Annuler votre commande ? Votre abonnement s'arrête tout de suite.${montant}`, () => aboIci('L\'annulation n\'est pas confirmée', async () => {
    const { fid } = session;
    // Réponse perdue en route, ou commande déjà annulée par un autre responsable : « pas annulée », puis « le délai de 30
    // jours est dépassé » au deuxième essai, alors qu'elle l'était et remboursée (01/01). On le demande au serveur.
    const res = await retracter(fid).catch(async (err) => {
      const lu = await avantTropTard(finDeContrat(fid)).catch(() => null);
      if (!lu?.remboursement || lu.retractation) throw err;
      return { montant: lu.remboursement.montant, remboursement: lu.remboursement.statut === 'au-retour' ? 'au-retour' : 'fait' };
    });
    // Relu tout de suite : une lecture partie pendant l'annulation était jetée, et « Je renvoie la tablette » manquait
    // jusqu'à la réouverture de l'appli (24/12).
    if (session?.fid === fid) { finCle = null; await renderFinDeContrat(session.family.abonnement); }
    if (res?.remboursement === 'fait') return ['Commande annulée', res.montant ? `${euros(res.montant)} vous sont remboursés.` : ''];
    mener = true;
    return ['Commande annulée', 'Quand le colis est prêt, affichez le QR code ou imprimez le bon de retour : le retour est offert, et vous êtes remboursé dès sa réception.'];
  }), qui);
  if (fait === 'deces') { await resilierDeces(r); return; }
  // Le bouton du retour est dans « Mon profil » : on y mène, au lieu de laisser sur une page qui n'en dit rien (24/12).
  if (!fait || !mener || page !== 'abonnement') return;
  history.back();
  setTimeout(() => { if (!$('retour-box').hidden) $('retour-box').scrollIntoView({ block: 'center' }); }, 600);
});

let dernierFin;
function renderAbonnement() {
  const abo = session.family.abonnement;
  renderFinDeContrat(abo);
  useOrderCodeFromSite(abo?.statut, amFamilyAdmin());
  const admin = amFamilyAdmin(); // l'abonnement : tout responsable de la famille (Tanguy, 27/10)
  const statut = abo?.statut;
  // Bloc Abonnement du Profil (avant « Mon compte ») : tout le monde voit l'état ; tout responsable, qu'il paie ou
  // non, peut payer, changer de carte ou de compte, voir les factures, résilier ou garder (Tanguy, 18/11). Un
  // simple proche, non. L'abonnement reste celui du client Stripe qui paie : le responsable agit pour la famille.
  $('abo-card').hidden = false;
  $('abo-titre').hidden = false;
  $('abo-readonly').hidden = admin || !abo;
  $('btn-portail-page').closest('.card').hidden = !admin; // rôle retiré pendant qu'on regarde la page
  if (!abo) {
    $('abo-page-resume').hidden = true;
    $('abo-status').textContent = 'Formule d\u2019origine, sans abonnement payant';
    $('abo-status').className = 'abo-status s-offert';
    direLignesAbo(['Rien à régler pour cette famille.']);
    resilierPossible = false;
    for (const id of ['btn-portail', 'btn-portail-retard', 'btn-abo-page', 'btn-resilier', 'btn-garder']) $(id).hidden = true;
    $('abo-choices').hidden = true;
  }
  if (abo) {
    // Arrêt demandé (par le client ou par Papote) : on dit la date d'arrêt, pas « Actif » à côté de « Résilié ».
    const arretPrevu = abo.resiliationLe && ['actif', 'impaye'].includes(statut);
    // Commande annulée avant que la tablette arrive (colis « annulee ») : « Commande annulée », pas « Résilié »
    // (3e passe « états de transition », 10/12 : l'accueil disait déjà « Votre commande est annulée »).
    const annulee = statut === 'resilie' && session.family.colis?.etape === 'annulee';
    $('abo-status').textContent = arretPrevu ? `Arrêt prévu le ${dateLongue(abo.resiliationLe)}` : (annulee ? 'Commande annulée' : (LIBELLES[statut] || statut));
    $('abo-status').className = `abo-status s-${arretPrevu ? 'arret' : statut}`;
    const details = [];
    // Famille offerte (celle de Mamie, 6e passe du 10/12) : la commande garde sa formule, mais « 29,90 € par mois » sous
    // « Offert » faisait croire à un prélèvement.
    // Pareil avec un code promo qui rend tout gratuit : un vrai abonnement, mais ni prix ni prochain prélèvement.
    if (statut === 'offert' || abo.gratuit) details.push(surBox(abo) ? 'Tout compris, sur la box de la maison : rien à régler' : 'Tout compris, carte SIM incluse : rien à régler');
    // Résilié : plus de prix, il faisait croire que ça continue ; il est sur « Reprendre un abonnement ».
    else if (abo.formule && statut !== 'resilie') details.push(libelleFormule(abo.formule), ...(abo.tablette === 'achetee' ? ['Tablette achetée'] : []));
    const futur = (t) => t && toDate(t) > new Date();
    // Une seule phrase par date (sans engagement : plus de date d'engagement).
    if (arretPourImpaye(abo)) details.push(`Arrêt prévu le ${dateLongue(abo.resiliationLe)}. Réglez avant : l'abonnement continue`);
    else if (abo.resiliationLe && abo.arretPar === 'papote') details.push('Arrêté par Papote');
    if (abo.resiliationLe && !arretPourImpaye(abo)) {
      if (abo.tablette === 'achetee') details.push('Plus rien ne sera prélevé ensuite');
      else if (tabletteARendreDite(abo)) details.push(RENVOYER_TABLETTE);
    }
    // Chaque mois est payé une fois écoulé : le premier prélèvement tombe à la fin du premier mois.
    else if (abo.gratuit) { /* aucun prélèvement à annoncer */ }
    else if (statut === 'actif' && enAttenteEnvoi(abo)) {
      // Avant l'envoi, l'essai Stripe court 90 jours par sécurité : la vraie date n'est connue qu'à la réception.
      details.push('Premier prélèvement 30 jours après le premier allumage de la tablette');
    } else if (statut === 'actif' && (futur(abo.essaiJusqua) || abo.finPeriode)) {
      details.push(`Prochain prélèvement le ${sansAnnee(dateLongue(futur(abo.essaiJusqua) ? abo.essaiJusqua : abo.finPeriode))}`);
    }
    direLignesAbo(details);
    // Les mêmes mots en tête de la page « Abonnement et paiement » : une seule source, rien de recalculé.
    $('abo-page-etat').textContent = $('abo-status').textContent;
    // Même couleur aussi (Tanguy, 05/12) : « Actif » en vert ; en retard, en pause, résilié en rouge.
    $('abo-page-etat').className = `abo-page-etat ${$('abo-status').className}`;
    $('abo-page-resume').hidden = !details.length && statut !== 'resilie'; // « Résilié » se lit aussi sur cette page
    // En retard et déjà en train de s'arrêter : la date d'arrêt reste sous « Paiement refusé » (31/12).
    for (const id of ['abo-card', 'abo-page-resume']) $(id).classList.toggle('arret-prevu', !!arretPrevu);
    direPause(abo);
    const enCours = ['actif', 'impaye'].includes(statut);
    // En pause avec son abonnement Stripe : un seul geste, régler le paiement (plus de choix de formule).
    const aRegler = statut === 'impaye' || (statut === 'suspendu' && !!abo.stripeSubscriptionId);
    // Le reste (moyen de paiement, factures, résilier) est sur la page « Abonnement et paiement ».
    $('btn-portail').hidden = !admin || !abo.stripeCustomerId || !aRegler;
    // Le même bouton en tête de « Abonnement et paiement » : en retard, on y arrive pour payer.
    $('btn-portail-retard').hidden = $('btn-portail').hidden;
    $('btn-abo-page').hidden = !admin || !abo.stripeCustomerId || statut === 'offert';
    // Arrêt déjà demandé ou passé : plus rien à résilier sur cette page.
    $('btn-abo-page').querySelector('.rg-titre').textContent = statut === 'resilie' || abo.resiliationLe ? 'Factures et paiement' : 'Factures et résiliation';
    renderPayeur(admin, abo);
    // En pause pour impayé aussi (Tanguy, 07/12 : « oui pour le bouton résilier ») : comme la page Résilier du site.
    resilierPossible = admin && (enCours || statut === 'suspendu') && !abo.resiliationLe && !!abo.stripeSubscriptionId;
    $('btn-resilier').hidden = !resilierPossible || !!finInfo?.retractation;
      // Arrêté par Papote (impayé…) : le client ne peut pas le reprendre seul.
    // Tablette déjà en retour : plus de « Garder » (il faudrait la renvoyer au client).
    $('btn-garder').hidden = !admin || !enCours || !abo.resiliationLe || abo.arretPar === 'papote' || !!finInfo?.restitution;
    // Après un décès déclaré (7e passe, 10/12) : plus de « La tablette est prêtée… 60 € de mise en service » ni de
    // formules à choisir sous « Résilié ». Une famille qui veut Papote pour un autre proche passe par le site.
    $('abo-choices').hidden = !admin || aRegler || reprisePossible() || session.family.fin?.etat === 'deces'
      || finInfo?.restitution?.statut === 'reste-du' // une somme à régler : jamais de nouvel abonnement dessous, même le temps d'une relecture
      || !['aucun', 'resilie', 'suspendu', 'installation'].includes(statut);
    // Résilié (Tanguy, 31/12) : la proposition tient en un bouton, le détail s'ouvre si on le touche.
    const replie = statut === 'resilie' && choixOuvertPour !== session.fid;
    $('btn-reprendre-abo').hidden = !replie;
    $('abo-choix-corps').hidden = replie;
  }
  // Abonnement arrêté (Tanguy, 09/12 : « oui, les retirer ») : plus d'« Inviter » ni d'« Envoyer une photo » sur
  // l'accueil, ils ne peuvent plus servir. Restent le message d'arrêt, les photos à télécharger et les réglages.
  document.body.classList.toggle('abo-arrete', statut === 'resilie');
  renderTuileTelephone();
  // Arrêt, décès, retour ou panne déclarée (families/{fid}.fin) : l'état de la tablette se dit autrement (texteFin).
  const cleFin = JSON.stringify([session.family.fin || null, statut || null]);
  if (cleFin !== dernierFin) { dernierFin = cleFin; renderActivity(); majBadges(); }
  // Bandeaux : retard de paiement (responsables), pause (tout le monde).
  let text = '';
  if (statut === 'impaye' && admin) {
    // Dessiné par renderRetard ; ce texte ne reste que pour une famille sans abonnement Stripe.
    text = `Paiement refusé. La tablette se mettra en pause ${abo.graceJusqua ? `le ${dateLongue(abo.graceJusqua)}` : 'très bientôt'}.`;
  } else if (statut === 'resilie') {
    text = session.family.colis?.etape === 'annulee' ? TEXTE_ANNULEE : BANDEAU_ARRETE;
  } else if (!abonnementOk(session.family)) {
    text = admin
      ? "Papote est en pause. Réglez l'abonnement : tout revient tout seul."
      : `Papote est en pause. ${quiRegle()}`;
  }
  // Sans abonnement en cours : un responsable peut relier une commande déjà payée sur le site.
  const sansAbo = ['aucun', 'resilie', 'suspendu', 'installation'].includes(statut) && admin;
  // Fin d'installation sans commande reliée : dire quoi faire, pas seulement « en attente ».
  if (statut === 'aucun' && admin) text = "Aucune commande n'est reliée à cette tablette. Pas encore commandé ? Choisissez un abonnement dans Réglages, « Mon profil ».";
  // Installation finie sans commande reliée (B3) : tout fonctionne 48 h, le temps d'entrer le code.
  if (statut === 'installation' && admin) {
    text = `Reliez votre commande à cette tablette.${abo.toleranceJusqua ? ` Tout fonctionne jusqu'au ${sansAnnee(dateLongue(abo.toleranceJusqua))}.` : ''}`;
  }
  const retard = !!retardAffiche();
  $('abo-banner').hidden = !text && !retard;
  $('abo-banner-text').textContent = retard ? '' : text;
  $('abo-banner-text').hidden = retard;
  // « Régler » seulement s'il y a quelque chose à régler (pas après un arrêt : reprendre se fait dans Profil).
  $('abo-banner-btn').hidden = !admin || ['aucun', 'installation', 'resilie'].includes(statut);
  // Après un arrêt (souvent un décès), pas de « Déjà commandé ? » sous le bandeau : la reprise reste dans Profil.
  // En pause avec son abonnement (un paiement à régler) : un seul geste, « Régler » ; pas de « Déjà commandé ? » en
  // plus, il n'y a aucune commande à relier (passe du 09/12).
  $('abo-banner-paid').hidden = !sansAbo || statut === 'resilie' || (statut === 'suspendu' && !!abo?.stripeSubscriptionId);
  if (regleAttendu && !retard) {
    regleAttendu = 0;
    if (statut === 'actif') notice('Merci, c\'est réglé.\nPapote continue.');
  }
  renderRetard();
  renderSepa();
  // Retour de la page de paiement : on confirme dès que le serveur a activé l'abonnement.
  let waiting = false;
  try { waiting = localStorage.getItem(ABO_OK_KEY) === '1'; } catch (e) { /* rien */ }
  if (waiting && statut === 'actif') {
    try { localStorage.removeItem(ABO_OK_KEY); } catch (e) { /* rien */ }
    fenetreFaite('Abonnement activé', 'Merci !');
  }
  // Commande reliée ou abonnement perdu pendant qu'on regarde : on passe à la bonne page.
  const surAccueil = !$('view-home').hidden, surSansAbo = !$('view-sans-abo').hidden;
  if ((surAccueil || surSansAbo) && surSansAbo !== sansAbonnement()) {
    goHome();
    if (surSansAbo) accueilPremiereFois();
  }
}

// ---------- Tablette à distance (responsables) ----------
// families/{fid}/commands/{cid} : la tablette exécute la commande à sa prochaine synchro
// (le changement de rev l'appelle tout de suite), puis écrit state, result et doneAt.

let stopCommand = null;

// La tablette visée : sa fiche la plus récemment en ligne (elle en a deux, synchro et appels).
function targetTablet() {
  return tabletMembers.filter((m) => m.lastOnline)
    .sort((a, b) => toDate(b.lastOnline) - toDate(a.lastOnline))[0] || tabletMembers[0] || null;
}

function showRemote(text, cls = '') {
  $('remote-result').textContent = text;
  $('remote-result').className = `remote-result ${cls}`;
  $('remote-result-box').hidden = !text;
  // Le résultat est sous les boutons, parfois hors de l'écran : on l'amène sous les yeux (banc du 19/11).
  if (text) requestAnimationFrame(() => $('remote-result-box').scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));
}

// Tanguy, 08/12 : une tablette débranchée laissait « en attente de la tablette… » tourner 90 s, puis promettait que
// l'ordre « partirait à son retour ». Maintenant, chaque demande attend la tablette 15 s au plus, le bouton touché
// tourne pendant ce temps, puis un mot calme dit qu'elle ne répond pas, avec « Réessayer ». Tant qu'elle ne répond
// pas, on ne propose plus ce qui n'a pas de sens sans elle (Redémarrer, changer le Wi-Fi).
const REPONSE_MS = 15_000;
// Une tablette lente (carte SIM) peut répondre juste après : sa réponse à « Vérifier » est encore affichée pendant
// une minute. Un redémarrage resté sans réponse, lui, est retiré tout de suite : il ne partira pas plus tard, à l'improviste.
const TARDIF_MS = 60_000;
const SANS_REPONSE = 'Vérifiez sur place qu\'elle est allumée et branchée.';

// La tablette n'a pas répondu à la dernière demande : vrai jusqu'à sa prochaine réponse ou son prochain signe de vie.
let muetteDepuis = 0;
function tabletteMuette() {
  if (!muetteDepuis) return false;
  const vue = targetTablet()?.lastOnline ? toDate(targetTablet().lastOnline).getTime() : 0;
  if (vue > muetteDepuis) muetteDepuis = 0;
  return !!muetteDepuis;
}
// Joignable : elle vient de répondre à une demande (10 min), ou son dernier signe de vie est récent et aucune
// demande n'est restée sans réponse depuis.
let reponduLe = 0;
function tabletteJoignable() {
  if (tabletteMuette()) return false;
  return tabletteEnLigne() || (!!reponduLe && heureServeur() - reponduLe < 600_000);
}
// Famille quittée (autre famille, déconnexion) : rien de ce qu'on réglait ou demandait à sa tablette ne suit (01/01). Avant,
// « Écran d'accueil », « Redémarrer » ou le Wi-Fi restés ouverts s'adressaient à la tablette de l'autre famille, et une
// tablette muette rendait muette celle d'à côté.
function quitterReglagesTablette() {
  [...fenetresReglage.keys()].forEach(closeSetting);
  fermerFenetresTablette();
  $('sheet-wifi').hidden = true;
  stopScan?.();
  stopScan = null;
  arreterSuiviWifi();
  stopCommand?.();
  stopCommand = null;
  clearTimeout(timerRetour);
  muetteDepuis = 0;
  reponduLe = 0;
  if (attenteTablette) {
    clearTimeout(attenteTablette.timer);
    if (!attenteTablette.ligne) $('toast').hidden = true;
    attenteTablette = null;
  }
  document.querySelectorAll('#group-tablet .dit').forEach((l) => l.classList.remove('dit'));
}
function noterReponse(repond) {
  muetteDepuis = repond ? 0 : heureServeur();
  reponduLe = repond ? heureServeur() : 0;
  renderRemote();
}

// De quoi arrêter un ordre dès qu'on le demande, aussi pendant qu'il part (réseau lent, 10 s au plus) : refermé ou refait à ce
// moment-là, il est retiré dès qu'il arrive (01/01 ; avant, il restait, et le Wi-Fi changeait fenêtre fermée).
// poser reçoit la fonction qui arrête ; rend « arret » d'ordreTablette. retirer : l'ordre est-il encore à effacer ?
function arretDesLeDepart(poser, retirer = () => true) {
  let voulu = false;
  let stop = null;
  poser(() => { voulu = true; stop?.(retirer()); });
  return (s) => { stop = s; if (voulu) s(true); };
}

/**
 * Écrit un ordre pour la tablette et attend sa réponse, 15 s au plus.
 * Rend { etat: 'pas-partie' | 'muette' | 'repondu' | 'arrete', cmd }. « suite » reçoit chaque réponse de la tablette
 * (y compris une réponse arrivée après les 15 s, tant que l'ordre est gardé : tardifMs) ; « arret » reçoit de quoi
 * tout arrêter (ordre retiré s'il n'a pas eu de réponse finale).
 * « page » : un ordre que la page de la tablette exécute (son, caméra). La tablette a deux comptes, Android et sa page,
 * et rien ne dit d'ici lequel est lequel (seul Android écrit lastOnline, donc targetTablet le choisit toujours) : un
 * exemplaire part à chacun, le premier qui répond compte, et tous sont effacés ensemble (29/12 : l'exemplaire resté sans
 * lecteur attendait pour toujours).
 */
async function ordreTablette(type, { extra = {}, secret = null, suite = () => {}, tardifMs = 0, arret = () => {}, page = false } = {}) {
  const tablet = targetTablet();
  if (!tablet) return { etat: 'sans-tablette' };
  const exemplaires = (page ? tabletMembers : [tablet]).map((t) => [doc(collection(db, 'families', session.fid, 'commands')), t.id]);
  const ref2 = exemplaires[0][0];
  const { fid, uid } = session;
  const secretRef = secret ? doc(db, 'families', session.fid, 'commands', ref2.id, 'secret', 'wifi') : null;
  const effacer = () => {
    exemplaires.forEach(([x]) => deleteDoc(x).catch(() => {}));
    if (secretRef) deleteDoc(secretRef).catch(() => {}); // déjà effacé par la tablette, d'habitude
  };
  // Un ordre part maintenant ou jamais (24/12) : touché sans réseau, il restait gardé par l'appli et la tablette
  // redémarrait à l'improviste à sa réouverture. La tablette ne peut pas le reconnaître : createdAt est l'heure du serveur.
  try {
    await ecrireMaintenant((tx) => {
      exemplaires.forEach(([x, target]) => tx.set(x, { type, target, createdBy: uid, createdAt: serverTimestamp(), state: 'pending', ...extra }));
      if (secretRef) tx.set(secretRef, secret);
      // Un ordre pour la page la réveille par lui-même (functions/reveil.js, reveilOrdre) : pas de tour de synchronisation.
      if (!page) bumpRev(tx, fid);
    }, { repere: ref2, siTard: effacer });
  } catch (err) {
    console.warn('Ordre pas parti', err);
    return { etat: 'pas-partie' };
  }
  // Passé à une autre famille entre-temps : plus personne n'attend la réponse, l'ordre est retiré.
  if (session?.fid !== fid) { effacer(); return { etat: 'arrete' }; }
  return new Promise((resolve) => {
    let repondu = false;
    let fini = false;
    let tard = null;
    let unsub = () => {};
    const stop = (retirer) => {
      if (fini) return;
      fini = true;
      clearTimeout(delai);
      clearTimeout(tard);
      unsub();
      if (retirer) effacer();
      resolve({ etat: 'arrete' });
    };
    const delai = setTimeout(() => {
      noterReponse(false);
      resolve({ etat: 'muette' });
      if (tardifMs) tard = setTimeout(() => stop(true), tardifMs);
      else stop(true);
    }, REPONSE_MS);
    const ecoutes = exemplaires.map(([x]) => onSnapshot(x, (snap) => {
      const cmd = snap.data();
      if (fini || !cmd || cmd.state === 'pending') return;
      clearTimeout(delai);
      clearTimeout(tard);
      const tardive = !repondu && tabletteMuette();
      repondu = true;
      noterReponse(true);
      resolve({ etat: 'repondu', cmd });
      suite(cmd, { tardive });
      // Réponse finale affichée : l'ordre n'a plus besoin d'être gardé.
      if (cmd.state !== 'running') stop(true);
    }, (err) => console.warn('Ordre illisible', err)));
    unsub = () => ecoutes.forEach((f) => f());
    // En dernier : une fenêtre fermée pendant l'envoi arrête et efface l'ordre tout de suite.
    arret((retirer = true) => stop(retirer));
  });
}

// ---------- « Vérifier la caméra » ----------
// Tanguy, 14/12 : la tablette a été déplacée, le proche est à côté d'elle. Il touche « Vérifier la caméra » : la
// tablette montre l'image de sa caméra, avec un cadre là où doit se trouver le visage, vert quand il est bien vu.
// Ce téléphone suit la même chose en direct, dans une seule fenêtre : la tablette écrit sur l'ordre
// (commands/{id}, type 'camera') state 'running' + vue, puis 'done' ou 'failed' + result (détail : appels.js de la
// tablette). Fenêtre fermée ici (croix, « Terminer ») : l'ordre est retiré, l'écran de la tablette se ferme aussi.
// Échecs : tablette muette 15 s (comme Dépanner), occupée, caméra pas ouverte, tablette pas encore à jour.
const CAMERA_TARDIF_MS = 45_000;
// La tablette referme son écran au bout de 2 minutes ; sans nouvelle d'elle un peu après, on ne laisse pas tourner.
const CAMERA_SILENCE_MS = 135_000;
let cameraOuverte = false;
async function verifierCamera() {
  if (cameraOuverte) return;
  cameraOuverte = true;
  const nom = session.family?.name || 'votre proche';
  let stop = null;
  let garde = null;
  let tour = 0;
  let f = null;
  const fermer = { label: 'Fermer', value: false, cls: 'secondary' };
  const encore = (label = 'Réessayer') => [{ label, cls: 'primary', action: () => lancer() }, fermer];
  const VUES = {
    cherche: ['La caméra s\'ouvre…', 'L\'image arrive sur la tablette.'],
    personne: ['On ne voit personne', `Installez ${nom} devant la tablette, à sa place habituelle.`],
    loin: ['Visage trop loin', 'Rapprochez la tablette.'],
    pres: ['Visage trop près', 'Reculez un peu la tablette.'],
    haut: ['Visage trop haut dans l\'image', 'Relevez un peu la tablette.'],
    bas: ['Visage trop bas dans l\'image', 'Baissez un peu la tablette.'],
    cote: ['Visage sur le bord de l\'image', `Tournez la tablette vers ${nom}.`],
    bien: ['Visage bien vu', 'Ne bougez plus la tablette…'],
  };
  const enDirect = (vue) => {
    const [titre, texte] = VUES[vue] || VUES.cherche;
    return { titre, texte, bien: vue === 'bien', attente: !VUES[vue] || vue === 'cherche', boutons: [{ label: 'Terminer', value: false, cls: 'secondary' }] };
  };
  const fini = (cmd) => {
    const r = String(cmd.result || '');
    if (cmd.state === 'done' && r === 'ok') return { titre: 'Visage bien vu', texte: 'La tablette est bien placée.', bien: true, boutons: [{ label: 'OK', value: true, cls: 'primary' }] };
    if (r === 'fermee') return { titre: 'Vérification arrêtée', texte: 'L\'écran a été fermé sur la tablette, avant que le visage soit bien vu.', boutons: encore('Recommencer') };
    if (r === 'duree') return { titre: 'Vérification arrêtée', texte: 'Le visage n\'a pas été bien vu en 2 minutes. La tablette est revenue à son accueil.', boutons: encore('Recommencer') };
    if (r === 'appel' || r === 'interrompue') return { titre: 'Vérification arrêtée', texte: 'La tablette avait autre chose à montrer. Vous pouvez recommencer.', boutons: encore('Recommencer') };
    if (r === 'occupee') return { titre: 'La tablette est occupée', texte: 'Un appel est en cours. Réessayez juste après.', boutons: encore() };
    if (r === 'camera') return { titre: 'La caméra ne s\'est pas ouverte', texte: 'Réessayez dans un instant.', boutons: encore() };
    if (r === 'ancienne') return { titre: 'La demande est arrivée trop tard', texte: 'La tablette vient seulement de la recevoir. Réessayez.', boutons: encore() };
    // Tablette d'avant cette nouveauté : elle répond sans rien montrer (« Ordre inconnu. », ou « fait » sans résultat).
    return { titre: 'Pas encore sur cette tablette', texte: 'Cette vérification arrive avec la prochaine mise à jour de la tablette.', boutons: [{ label: 'OK', value: false, cls: 'primary' }] };
  };
  async function lancer() {
    tour += 1;
    const moi = tour;
    stop?.();
    stop = null;
    clearTimeout(garde);
    f.maj({ titre: 'Vérifier la caméra', texte: 'On attend la réponse de la tablette…', attente: true, boutons: [] });
    const r = await ordreTablette('camera', {
      page: true,
      tardifMs: CAMERA_TARDIF_MS,
      arret: (s) => { if (moi === tour && f.ouverte()) stop = s; else s(true); },
      suite: (cmd) => {
        if (moi !== tour || !f.ouverte()) return;
        clearTimeout(garde);
        if (cmd.state === 'running') {
          f.maj(enDirect(cmd.vue));
          garde = setTimeout(() => { if (moi !== tour) return; stop?.(); stop = null; f.maj(fini({ state: 'done', result: 'duree' })); }, window.__papoteCameraSilenceMs || CAMERA_SILENCE_MS);
          return;
        }
        stop = null;
        f.maj(fini(cmd));
      },
    });
    if (moi !== tour || !f.ouverte()) return;
    if (r.etat === 'pas-partie') f.maj({ titre: 'La demande n\'est pas partie', texte: 'Vérifiez la connexion de ce téléphone, puis réessayez.', boutons: encore() });
    else if (r.etat === 'muette') f.maj({ titre: 'La tablette ne répond pas pour le moment', texte: SANS_REPONSE, boutons: encore() });
    else if (r.etat === 'sans-tablette') f.maj({ titre: 'Aucune tablette', texte: 'Aucune tablette n\'est reliée à cette famille.', boutons: [fermer] });
  }
  f = fenetreCamera({
    titre: 'Vérifier la caméra',
    // Dit en gros que ça se passe chez Mamie (Tanguy, 14/12 : le petit texte n'est jamais lu).
    texte: `La caméra de la tablette va s'allumer là\u2011bas. Installez ${nom} à sa place habituelle : à l'écran de la tablette, le rond devient vert quand son visage est bien vu.`,
    boutons: [{ label: 'Allumer la caméra', cls: 'primary', action: () => lancer() }, { label: 'Annuler', value: false, cls: 'secondary' }],
  });
  await f.fin;
  // Fenêtre fermée (croix, à côté, « Terminer », « OK ») : plus rien n'attend, et l'écran de la tablette se ferme.
  tour += 1;
  clearTimeout(garde);
  stop?.();
  cameraOuverte = false;
}
$('btn-verif-camera').addEventListener('click', () => { verifierCamera(); });

// Dépanner (Tanguy, 14/12 : « une popup à chaque fois ») : les boutons gardent leur nom, tournent pendant l'attente
// (15 s au plus), puis la réponse ou l'échec s'ouvre dans une fenêtre ; plus aucun texte sous les boutons.
// Une réponse arrivée quand on est parti ailleurs n'ouvre rien par-dessus (la ligne d'état du haut suffit).
// Ni par-dessus un SOS : sa fenêtre passe avant tout (01/01).
const depannerVisible = () => !sosFen && $('remote-card').open && !!$('remote-card').getClientRects().length;
// « La tablette a redémarré. Papote est de retour. » : la 1re phrase en titre, la suite en dessous.
function fenetreTexte(phrase, opts) {
  const m = /^(.+?)[.!]\s+(\S[\s\S]*)$/.exec(String(phrase || ''));
  return fenetreDepanner(m ? m[1] : String(phrase || '').replace(/[.…]$/, ''), m ? m[2] : '', opts);
}
// « Réessayer » repasse par le bouton lui-même : il tourne de nouveau pendant l'attente.
function retoucher(btn) { if (btn && !btn.hidden && btn.isConnected) btn.click(); }
const AUCUNE_TABLETTE = ['Aucune tablette reliée', 'Aucune tablette n\'est reliée à cette famille pour le moment.'];

let timerRetour = null;
// dansFenetre (« Redémarrer ») : la première réponse est rendue pour la fenêtre de la question, l'échec lancé (Rate).
async function sendCommand(type, dansFenetre = false) {
  let premiere = dansFenetre;
  const btn = document.querySelector(`#remote-card [data-cmd="${type}"]`);
  if (!targetTablet()) {
    if (dansFenetre) throw new Rate(...AUCUNE_TABLETTE, { reessayer: false });
    fenetreDepanner(...AUCUNE_TABLETTE);
    return undefined;
  }
  stopCommand?.();
  stopCommand = null;
  clearTimeout(timerRetour);
  showRemote('');
  const fin = (cmd) => {
    const dejaDite = premiere;
    premiere = false;
    // La tablette redémarre : elle dira elle-même quand Papote est revenue (jusqu'à 4 min).
    if (cmd.state === 'running') {
      if (!dejaDite && depannerVisible()) fenetreDepanner('La tablette redémarre', 'Elle revient dans une à quatre minutes.');
      clearTimeout(timerRetour);
      timerRetour = setTimeout(() => {
        if (depannerVisible()) fenetreDepanner('La tablette n\'est pas encore revenue', 'Si elle reste éteinte, vérifiez son chargeur.');
      }, 240_000);
      return;
    }
    clearTimeout(timerRetour);
    stopCommand = null;
    if (dejaDite || !depannerVisible()) return;
    // « Vérifier la tablette » : sa réponse en mots de tous les jours, dans une fenêtre (Tanguy, 11/12).
    const etat = type === 'status' && cmd.state === 'done' ? lireEtatTablette(cmd.result) : null;
    if (etat) { fenetreEtatTablette(etat); return; }
    const ok = cmd.state === 'done';
    fenetreTexte(direReponseTablette(cmd.result) || (ok ? 'C\'est fait.' : 'La tablette n\'a pas pu le faire.'), { ok });
  };
  const r = await ordreTablette(type, {
    // Un redémarrage sans réponse est retiré tout de suite ; une vérification peut encore recevoir sa réponse.
    tardifMs: type === 'restart' ? 0 : TARDIF_MS,
    arret: arretDesLeDepart((stop) => { stopCommand = stop; }),
    suite: fin,
  });
  if (dansFenetre) {
    if (r.etat === 'arrete') return undefined;
    if (r.etat === 'pas-partie') throw new Rate('La demande n\'est pas partie', VERIFIER_RESEAU);
    if (r.etat !== 'repondu') throw new Rate('La tablette n\'a pas redémarré', `Elle ne répond pas pour le moment. ${SANS_REPONSE}`, { reessayer: false });
    if (r.cmd.state === 'failed') throw new Rate('La tablette n\'a pas redémarré', direReponseTablette(r.cmd.result) || 'Réessayez dans un instant.');
    return r.cmd.state === 'running' ? ['La tablette redémarre', 'Elle revient dans une à quatre minutes.'] : ['La tablette a redémarré', 'Papote est de retour.'];
  }
  // Parti de Dépanner pendant l'attente (15 s) : pas de fenêtre qui surgit ailleurs, comme pour la réponse (fin).
  if (!depannerVisible()) return undefined;
  if (r.etat === 'pas-partie') {
    if (await fenetreDepanner('La demande n\'est pas partie', 'Vérifiez la connexion de ce téléphone, puis réessayez.', { reessayer: true })) retoucher(btn);
  } else if (r.etat === 'muette') {
    // Tant qu'elle ne répond pas, « Redémarrer » et « Voir l'écran » sont retirés ; « Vérifier » dira quand elle est revenue.
    fenetreDepanner(type === 'restart' ? 'La tablette n\'a pas redémarré' : 'La tablette ne répond pas',
      `${type === 'restart' ? 'Elle ne répond pas pour le moment. ' : ''}${SANS_REPONSE}`);
  }
}

document.querySelectorAll('[data-cmd]').forEach((btn) => btn.addEventListener('click', async () => {
  if (btn.dataset.cmd === 'restart') { await questionFaire(`Redémarrer la tablette ${deQuiRaccrocher()} ? Elle s'éteint et se rallume toute seule : Papote revient en une à quatre minutes.`, () => sendCommand('restart', true), 'Redémarrer', 'Annuler', null, { tablette: true }); return; }
  // Attendue jusqu'à la réponse de la tablette (15 s au plus) : le bouton tourne et ne se touche plus pendant ce temps.
  await sendCommand(btn.dataset.cmd);
}));

// « Voir l'écran de la tablette » (Tanguy, 14/12) : quand Mamie dit « ça marche pas », un
// responsable voit ce que la tablette affiche. La tablette prend une photo de son écran (JPEG léger, ≈ 100 Ko : carte
// SIM de 1 Go) et la met dans l'ordre lui-même ; l'ordre est effacé dès la réponse, la photo n'est gardée nulle part.
// Réservé aux responsables, comme tout Dépanner (règles : seul un responsable crée l'ordre et le lit).
// Tanguy (14/12, avant/après) : le bouton garde son nom, et chaque échec s'ouvre dans une fenêtre (pas de ligne en bas).
const ECRAN_RATE = {
  veille: { titre: 'La tablette dort pour la nuit', texte: 'Son écran est éteint. Réessayez au réveil de la tablette.', reessayer: false },
  'pas-devant': { titre: 'L\'écran n\'a pas pu être vu', texte: 'Réessayez dans un instant. Si cela continue, redémarrez la tablette.' },
  appel: { titre: 'Un appel est en cours', texte: 'L\'écran ne se voit pas pendant un appel. Réessayez quand il est fini.' },
  // Muette : « Voir l'écran » est retiré comme « Redémarrer » ; « Vérifier la tablette » dira quand elle est revenue.
  muette: { titre: 'La tablette ne répond pas', texte: SANS_REPONSE, reessayer: false },
  'pas-partie': { titre: 'La demande n\'est pas partie', texte: 'Vérifiez la connexion de ce téléphone, puis réessayez.' },
};
async function rateEcran(cle) {
  if (!depannerVisible()) return;
  const v = ECRAN_RATE[cle] || ECRAN_RATE['pas-devant'];
  // « Réessayer » repasse par le bouton lui-même : il tourne de nouveau pendant l'attente.
  if (await fenetreDepanner(v.titre, v.texte, { reessayer: v.reessayer !== false })) retoucher($('btn-ecran'));
}
async function voirEcran() {
  if (!targetTablet()) { fenetreDepanner(...AUCUNE_TABLETTE); return; }
  stopCommand?.();
  stopCommand = null;
  clearTimeout(timerRetour); // elle a redémarré : plus de « pas encore revenue » après avoir vu son écran
  showRemote('');
  const montrer = (cmd) => {
    stopCommand = null;
    if (cmd.state === 'done' && typeof cmd.image === 'string' && cmd.image.startsWith('data:image/jpeg;base64,')) {
      if (depannerVisible()) fenetreEcranTablette(cmd.image, heureFr(new Date()));
      return;
    }
    rateEcran(cmd.result);
  };
  // Le bouton tourne tant qu'on attend (15 s au plus) : c'est le seul signe d'attente, rien n'est écrit en bas.
  const r = await ordreTablette('ecran', { tardifMs: TARDIF_MS, arret: arretDesLeDepart((stop) => { stopCommand = stop; }), suite: montrer });
  if (r.etat === 'pas-partie' || r.etat === 'muette') rateEcran(r.etat);
}
$('btn-ecran').addEventListener('click', () => voirEcran());

// Journal de la tablette : ses dernières lignes d'erreur, envoyées au plus toutes les heures
// (et juste après une demande d'état).
$('btn-logs').addEventListener('click', () => {
  if (!$('logs-box').hidden) { $('logs-box').hidden = true; return; }
  $('logs-box').hidden = false;
  lireJournal();
});
async function lireJournal() {
  $('logs-info').textContent = 'Chargement…';
  $('logs').textContent = '';
  try {
    // Lu sur le serveur : la copie du téléphone, vide, faisait dire « aucun journal » quand le réseau manquait (31/12).
    const snap = await lireAuServeur(collection(db, 'families', session.fid, 'logs'), ATTENTE_MAX_MS);
    const latest = snap.docs.map((d) => d.data())
      .sort((a, b) => (toDate(b.updatedAt)?.getTime() || 0) - (toDate(a.updatedAt)?.getTime() || 0))[0];
    if (!latest) { $('logs-info').textContent = "La tablette n'a encore envoyé aucun journal."; return; }
    $('logs-info').textContent = `Envoyé ${ago(toDate(latest.updatedAt).getTime())}${latest.version ? ` · version ${latest.version}` : ''}. Touchez « Vérifier la tablette » pour en recevoir un tout neuf.`;
    $('logs').textContent = latest.lines || '(vide)';
  } catch (err) {
    console.error(err);
    $('logs-info').replaceChildren("Le journal n'a pas pu être lu.", boutonReessayer(lireJournal));
  }
}

// Chaque encadré (état, journal, Wi-Fi) se ferme par sa croix.
document.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => {
  $(btn.dataset.close).hidden = true;
}));

// Wi-Fi : une fenêtre comme celle d'un téléphone. La tablette cherche les réseaux (commande
// wifiScan, réponse reseaux [{ ssid, security, signal 0-4 }]) ; on touche un réseau, on tape
// le mot de passe s'il en faut un, et « Se connecter » envoie la commande wifi.
function wifiCourant() { return tabletMembers.map((m) => m.wifi?.ssid).find(Boolean) || null; }

function barres(signal) {
  const n = Math.max(1, Math.min(4, signal || 1));
  return `<span class="bars" aria-label="Signal ${n} sur 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
}

let wifiOuvertLe = 0;
function ouvrirWifi() {
  if (!$('sheet-wifi').hidden) return; // déjà ouverte (double clic) : pas de 2e recherche de réseaux
  wifiOuvertLe = Date.now();
  $('sheet-wifi').hidden = false;
  empiler({ page: 'settings', sheet: true });
  chercherReseaux();
}
$('wifi-modify').addEventListener('click', ouvrirWifi);
// Le titre ou le réseau actuel touchés : comme « Modifier » ; tablette hors ligne : le mot reste affiché, un rappel en bas.
document.querySelectorAll('#wifi-card .rg-ico, #wifi-card h2, #wifi-current').forEach((el) => el.addEventListener('click', () => {
  if (!$('wifi-modify').hidden) ouvrirWifi();
  else toast(tabletteEnLigne() ? 'La tablette ne répond pas : le Wi-Fi se change directement sur la tablette.' : 'Tablette hors ligne : le Wi-Fi se change directement sur la tablette.');
}));
$('wifi-close').addEventListener('click', () => history.back());
// Le 2e clic d'un double clic sur « Modifier » tombe sur le voile : il ne referme pas la fenêtre à peine ouverte.
$('sheet-wifi').addEventListener('click', (e) => { if (aCoteDeLaFeuille(e) && Date.now() - wifiOuvertLe > 500) history.back(); });

// Changer le wifi (A36, Tanguy 12/11) : la tablette ne quitte son wifi que si le nouveau donne internet, et
// n'oublie jamais l'ancien. La fenêtre reste ouverte et montre le vrai résultat qu'elle renvoie (issue).
// Le mot de passe ne va pas dans l'ordre (lisible des autres responsables) mais dans commands/{id}/secret/wifi :
// lisible de la seule tablette, effacé par elle dès qu'elle l'a lu, illisible au bout d'une heure (firestore.rules).
const ISSUES_WIFI = {
  connectee: { titre: 'Connectée', ok: true },
  deja: { titre: 'Connectée', ok: true },
  'mot-de-passe': { titre: 'Mot de passe incorrect' },
  introuvable: { titre: 'Réseau introuvable' },
  'sans-internet': { titre: 'Pas d\'internet sur ce réseau' },
  echec: { titre: 'Connexion impossible' },
};
const WIFI_ESSAI_MS = 180_000; // la tablette essaie (60 s au plus), revient sur l'ancien réseau (30 s), répond
let stopWifi = null;

function arreterSuiviWifi() {
  stopWifi?.();
  stopWifi = null;
}

async function connecter(r, password, statut) {
  if (!targetTablet()) throw new Error('Aucune tablette');
  const dire = (texte, cls = '', titre = '') => {
    statut.hidden = false;
    statut.className = `wifi-statut ${cls}`;
    statut.replaceChildren();
    if (titre) {
      const t = document.createElement('strong');
      t.textContent = titre;
      statut.append(t, document.createElement('br'));
    }
    if (cls === 'attente') {
      const roue = document.createElement('span');
      roue.className = 'spinner-inline';
      statut.append(roue);
    }
    statut.append(texte);
  };
  dire('On attend la réponse de la tablette…', 'attente');
  arreterSuiviWifi();
  let timer = null;
  let pris = false;
  const r2 = await ordreTablette('wifi', {
    extra: { ssid: r.ssid, security: r.security },
    secret: r.security !== 'open' ? { password, createdBy: session.uid, expireAt: new Date(Date.now() + 3_600_000) } : null,
    // Fenêtre fermée avant que la tablette prenne l'ordre : il est retiré avec le mot de passe.
    arret: arretDesLeDepart((stop) => { stopWifi = () => { clearTimeout(timer); stop(); }; }, () => !pris),
    suite: (cmd) => {
      if (cmd.state === 'running') {
        if (pris) return;
        pris = true;
        dire(cmd.result || `La tablette essaie « ${r.ssid} »…`, 'attente');
        timer = setTimeout(() => dire(`La tablette n'a pas encore répondu. Elle reste sur son ancien Wi-Fi tant que « ${r.ssid} » ne marche pas.`, 'attente'), WIFI_ESSAI_MS);
        return;
      }
      clearTimeout(timer);
      stopWifi = null;
      const issue = ISSUES_WIFI[cmd.issue] || (cmd.state === 'done' ? ISSUES_WIFI.connectee : ISSUES_WIFI.echec);
      // La tablette écrit « Mot de passe refusé par … » : jamais « refusé » à l'écran (règle de Tanguy).
      dire(String(cmd.result || '').replace(/^Mot de passe refusé/, 'Mot de passe incorrect'), issue.ok ? 'ok' : 'refus', issue.titre);
      if (issue.ok) marquerConnectee(r.ssid);
      statut.dispatchEvent(new CustomEvent('fini', { detail: { ok: !!issue.ok, garder: ['introuvable', 'sans-internet', 'echec'].includes(cmd.issue) } }));
    },
  });
  if (r2.etat === 'pas-partie') throw new Error('Ordre wifi pas parti');
  if (r2.etat === 'muette') {
    // Jamais prise en 15 s : l'ordre est retiré (la tablette ne changera pas de réseau plus tard, à l'improviste).
    stopWifi = null;
    dire(`Rien n'a changé. ${SANS_REPONSE}`, '', 'La tablette ne répond pas');
    statut.dispatchEvent(new CustomEvent('fini', { detail: { ok: false, garder: true } }));
  }
}

function ligneReseau(r, actuel) {
  const li = document.createElement('li');
  li.className = 'wifi-item';
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'wifi-choice';
  b.innerHTML = '<span class="wifi-text"><span class="wifi-name"></span><span class="wifi-state"></span></span><span class="wifi-meta"></span>';
  b.querySelector('.wifi-name').textContent = r.ssid;
  b.querySelector('.wifi-name').title = r.ssid;
  b.querySelector('.wifi-state').textContent = actuel ? 'Connectée' : '';
  b.querySelector('.wifi-meta').innerHTML = (r.security === 'open' ? '' : '<svg><use href="#i-lock"/></svg>') + barres(r.signal);
  li.append(b);
  b.setAttribute('aria-expanded', 'false');
  // Double appui : le 2e toucher (moins de 0,4 s après) ne referme pas ce que le 1er vient d'ouvrir.
  let toucheLe = 0;
  const doublon = () => { const maintenant = Date.now(); const oui = maintenant - toucheLe < 400; if (!oui) toucheLe = maintenant; return oui; };
  // Réseau actuel : touché, il répond par un mot (Tanguy, 17/11 : il ne faisait rien). La tablette ne sait pas
  // oublier un réseau sur ordre (Sync.java : wifi, wifiScan) ; on dit comment en changer, sans rien couper.
  // Relu à chaque toucher : la tablette vient peut-être de changer de réseau (marquerConnectee).
  li.dataset.ssid = r.ssid;
  li.classList.toggle('wifi-actuel', actuel);
  const direActuel = () => {
    const info = document.createElement('div');
    info.className = 'wifi-join wifi-info';
    info.setAttribute('role', 'status');
    const p1 = document.createElement('p');
    p1.textContent = `La tablette est connectée à « ${r.ssid} ». Pour changer de réseau, touchez-en un autre dans la liste : elle ne quitte celui-ci que si le nouveau marche.`;
    info.append(p1);
    li.append(info);
  };
  b.addEventListener('click', () => {
    if (doublon()) return;
    const ouvert = li.querySelector('.wifi-join');
    document.querySelectorAll('.wifi-join').forEach((x) => x.remove());
    document.querySelectorAll('.wifi-choice[aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
    if (ouvert) return;
    b.setAttribute('aria-expanded', 'true');
    if (li.classList.contains('wifi-actuel')) { direActuel(); return; }
    const form = document.createElement('form');
    form.className = 'wifi-join';
    form.innerHTML = (r.security === 'open'
      ? '<p class="muted small">Réseau ouvert, sans mot de passe.</p>'
      // 6e passe clavier (10/12) : un vrai champ « mot de passe » réveille le gestionnaire de mots de passe du
      // téléphone (Chrome, Samsung, trousseau d'iPhone), qui ne tient pas compte de autocomplete="off" : clé et
      // « Mots de passe enregistrés » au-dessus du clavier, puis « Enregistrer le mot de passe pour app.mapapote.fr ? »
      // après « Se connecter » (un élément du téléphone, et le mot de passe du Wi-Fi de Mamie gardé comme celui du
      // site). Champ texte, caché par des points (.mdp-masque), sans majuscule ni correcteur (un mot de passe Wi-Fi
      // compte chaque lettre), et « Afficher » pour relire une longue clé de box avant de l'envoyer.
      : '<div class="mdp-ligne"><input class="mdp-wifi mdp-masque" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore placeholder="Mot de passe" aria-label="Mot de passe du Wi-Fi" required>'
        + '<button type="button" class="link mdp-voir" aria-pressed="false">Afficher</button></div>')
      + '<button type="submit" class="primary wide">Se connecter</button><p class="error small" hidden></p>'
      + '<p class="wifi-statut" role="status" aria-live="polite" hidden></p>';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input.mdp-wifi');
      const err = form.querySelector('.error');
      if (input && input.value.length < 8) { showError(err, 'Le mot de passe Wi-Fi fait au moins 8 caractères.'); return; }
      form.querySelector('button[type=submit]').disabled = true;
      err.hidden = true;
      const statut = form.querySelector('.wifi-statut');
      statut.addEventListener('fini', (ev) => {
        // Refusé ou réussi : le mot de passe tapé est effacé. Le mot de passe n'y est pour rien (tablette muette, réseau
        // introuvable) : il reste, on ne retape pas toute la clé de la box pour réessayer.
        if (input && !ev.detail.garder) input.value = '';
        form.querySelector('button[type=submit]').disabled = ev.detail.ok;
        if (!ev.detail.ok) input?.focus();
      }, { once: true });
      try {
        await connecter(r, input?.value || '', statut);
      } catch (error) {
        console.error(error);
        showError(err, "L'envoi a échoué. Vérifiez la connexion.");
        form.querySelector('button[type=submit]').disabled = false;
      }
    });
    // Mot de passe collé (copié d'un SMS, d'une photo de la box) : l'espace ou le retour à la ligne pris avec lui au
    // début ou à la fin est retiré, sinon la tablette se faisait refuser (5e passe clavier, 10/12). Les espaces tapées
    // restent : un mot de passe Wi-Fi peut en contenir.
    // « Afficher » / « Cacher » : le champ garde la main (le clavier reste ouvert, le curseur à sa place).
    const voir = form.querySelector('.mdp-voir');
    voir?.addEventListener('mousedown', (e) => e.preventDefault());
    voir?.addEventListener('click', () => {
      const champ = form.querySelector('input.mdp-wifi');
      const montre = champ.classList.toggle('mdp-masque') === false;
      voir.textContent = montre ? 'Cacher' : 'Afficher';
      voir.setAttribute('aria-pressed', String(montre));
    });
    form.querySelector('input.mdp-wifi')?.addEventListener('paste', (e) => {
      const colle = e.clipboardData?.getData('text');
      if (colle == null || colle === colle.trim()) return;
      e.preventDefault();
      const champ = e.target;
      const debut = champ.selectionStart ?? champ.value.length;
      const fin = champ.selectionEnd ?? debut;
      champ.setRangeText(colle.trim(), debut, fin, 'end');
      champ.dispatchEvent(new Event('input', { bubbles: true }));
    });
    li.append(form);
    form.querySelector('input.mdp-wifi')?.focus();
  });
  return li;
}

// La tablette a changé de réseau : « Connectée » passe sur la bonne ligne (01/01 ; il restait sur l'ancien réseau, qui
// répondait encore « La tablette est connectée à… »).
function marquerConnectee(ssid) {
  document.querySelectorAll('#wifi-list .wifi-item').forEach((li) => {
    const oui = li.dataset.ssid === ssid;
    li.classList.toggle('wifi-actuel', oui);
    li.querySelector('.wifi-state').textContent = oui ? 'Connectée' : '';
  });
}

let stopScan = null;
async function chercherReseaux() {
  const info = $('wifi-scan-info');
  const encore = $('btn-wifi-scan');
  $('wifi-list').replaceChildren();
  encore.hidden = true;
  if (!targetTablet()) { info.textContent = ''; fenetreDepanner(...AUCUNE_TABLETTE); return; }
  stopScan?.();
  stopScan = null;
  info.innerHTML = '<span class="spinner-inline"></span>La tablette cherche les réseaux autour d\'elle…';
  const montrer = (cmd) => {
    stopScan = null;
    encore.textContent = 'Chercher à nouveau';
    encore.hidden = false;
    const vus = new Map();
    for (const r of cmd.reseaux || []) {
      if (r?.ssid && (!vus.has(r.ssid) || (r.signal || 0) > (vus.get(r.ssid).signal || 0))) vus.set(r.ssid, r);
    }
    const actuel = wifiCourant();
    const reseaux = [...vus.values()]
      .map((r) => ({ ...r, security: ['wpa2', 'wpa3', 'open'].includes(r.security) ? r.security : 'wpa2' }))
      .sort((x, y) => (y.ssid === actuel) - (x.ssid === actuel) || (y.signal || 0) - (x.signal || 0));
    if (cmd.state !== 'done') { info.textContent = ''; rateScan('La tablette n\'a pas pu chercher les réseaux', 'Réessayez dans un instant.'); return; }
    if (!reseaux.length) { info.textContent = 'Aucun réseau trouvé autour de la tablette.'; return; }
    info.textContent = 'Réseaux autour de la tablette';
    $('wifi-list').replaceChildren(...reseaux.map((r) => ligneReseau(r, r.ssid === actuel)));
  };
  // La recherche elle-même prend quelques secondes sur la tablette : une réponse arrivée juste après les 15 s est encore montrée.
  let moi;
  const r = await ordreTablette('wifiScan', { tardifMs: TARDIF_MS, arret: arretDesLeDepart((stop) => { stopScan = moi = stop; }), suite: montrer });
  if (stopScan !== moi) return; // fenêtre refermée, ou une autre recherche l'a remplacée
  if (r.etat === 'pas-partie' || r.etat === 'muette') {
    info.textContent = '';
    if (r.etat === 'muette') rateScan('La tablette ne répond pas', SANS_REPONSE);
    else rateScan('La demande n\'est pas partie', 'Vérifiez la connexion de ce téléphone, puis réessayez.');
  }
}
// Recherche Wi-Fi ratée (Tanguy, 14/12 : « une popup à chaque fois ») : une fenêtre, « Fermer » et « Réessayer » ;
// le lien garde son nom (« Chercher à nouveau »), rien n'est écrit dans la feuille. « Fermer » referme aussi la feuille
// Wi-Fi, vide sans réseaux : on revient sur Réglages.
async function rateScan(titre, texte) {
  if (!$('sheet-wifi') || $('sheet-wifi').hidden) return;
  $('btn-wifi-scan').textContent = 'Chercher à nouveau';
  $('btn-wifi-scan').hidden = false;
  if (sosFen) { $('wifi-scan-info').textContent = `${titre}.`; return; } // jamais par-dessus un SOS
  if (await fenetreDepanner(titre, texte, { reessayer: true })) retoucher($('btn-wifi-scan'));
  // Pas par un « retour » : un SOS ouvert entre-temps le prenait pour lui et se fermait tout seul (01/01).
  else if (!$('sheet-wifi').hidden && !$('wifi-list').children.length) refermer('sheet');
}
$('btn-wifi-scan').addEventListener('click', chercherReseaux);

// Réseau actuel (la tablette le publie sur sa fiche : wifi = { ssid }). Hors ligne, elle ne
// recevrait pas le changement : il se fait alors directement sur la tablette.
function renderWifi() {
  const joignable = tabletteJoignable();
  $('wifi-modify').hidden = !joignable;
  $('wifi-current').textContent = joignable
    // Tablette sur sa carte SIM (le cas de toutes les familles au départ) : pas « pas encore connu », elle n'en a pas.
    ? (wifiCourant() || (targetTablet()?.sim ? 'Aucun' : 'Réseau actuel pas encore connu'))
    // Hors ligne ou sans réponse (Tanguy 19/12 : « on peut juste mettre aucun ») : le dernier connu, sinon « Aucun ».
    // L'état de la tablette est déjà dit en haut de la page (« Hors ligne »).
    : (wifiCourant() || 'Aucun');
}


// Journal de la tablette : lignes techniques, pour l'équipe Papote seulement (compte admin).
let siteAdmin = { uid: null, oui: false };
async function renderLogsButton() {
  if (authUser && siteAdmin.uid !== authUser.uid) {
    let oui = false;
    try { oui = !!(await authUser.getIdTokenResult()).claims?.admin; } catch (e) { /* rien */ }
    siteAdmin = { uid: authUser.uid, oui };
  }
  $('btn-logs').hidden = !authUser || siteAdmin.uid !== authUser.uid || !siteAdmin.oui;
}

function renderRemote() {
  const admin = amFamilyAdmin();
  const tablet = targetTablet();
  $('remote-card').hidden = !admin || !tablet;
  $('wifi-card').hidden = !admin || !tablet;
  $('btn-verif-camera').hidden = !admin || !tablet;
  renderWifi();
  $('group-tablet').hidden = !admin;
  $('group-connexion').hidden = !tablet;
  // Le nom que porte le bouton sur SA tablette (« Loisirs » depuis l'APK 2.99.149, « Jeux » avant).
  const loisirs = tabletteALoisirs();
  $('opt-jeux-titre').textContent = loisirs ? 'Loisirs' : 'Jeux';
  $('opt-jeux-sous').textContent = loisirs ? 'Jeux, quiz, journal' : 'Paires et mots mêlés';
  const vue = tablet?.lastOnline ? toDate(tablet.lastOnline) : null;
  const joignable = !!tablet && tabletteJoignable();
  $('tablette-etat').className = `rg-etat${joignable ? ' en-ligne' : ''}`;
  if (!avantArrivee()) $('tablette-etat').textContent = !tablet ? 'Pas encore de tablette reliée'
    : joignable ? `En ligne${vue ? ` ${ago(vue.getTime())}` : ''}`
      : tabletteEnLigne() ? 'Ne répond pas pour le moment'
        : membresDuCache ? 'Mise à jour…' // pas « Hors ligne » sur une vieille copie (25/12)
        : `Hors ligne${vue ? `, vue ${vueCourt(vue.getTime())}` : ''}`;
  // Tablette pas connectée ou muette : redémarrer n'a pas de sens, seul « Vérifier » (ou « Réessayer ») reste.
  const redemarrer = document.querySelector('#remote-card [data-cmd="restart"]');
  redemarrer.hidden = !joignable;
  redemarrer.parentElement.classList.toggle('seul', !joignable);
  $('btn-ecran').hidden = !joignable;
  $('remote-resume').textContent = joignable ? 'Vérifier, voir l\'écran, redémarrer' : 'Vérifier';
  renderLogsButton();
  if (tablet) {
    const online = tablet.lastOnline ? toDate(tablet.lastOnline) : null;
    // Pas connectée : dit clairement, une ligne en gras puis quoi faire (Tanguy, 08/12 ; avant : « ces actions
    // partiront à son retour », et « Redémarrer » semblait marcher sur une tablette débranchée).
    const p = $('remote-tablet');
    p.classList.toggle('muted', joignable);
    p.classList.toggle('small', joignable);
    p.classList.toggle('remote-absente', !joignable);
    if (joignable) {
      p.textContent = online && tabletteEnLigne() ? `Tablette vue en ligne ${ago(online.getTime())}.` : 'La tablette répond.';
    } else {
      const titre = document.createElement('strong');
      titre.textContent = tabletteEnLigne() ? 'La tablette ne répond pas pour le moment.'
        : membresDuCache ? 'Mise à jour de l\'état de la tablette…' : 'La tablette n\'est pas connectée.';
      if (membresDuCache && !tabletteEnLigne()) p.replaceChildren(titre);
      else p.replaceChildren(titre, ` ${!tabletteEnLigne() && online ? `Vue ${ago(online.getTime())}. ` : ''}${SANS_REPONSE}`);
    }
  }
}

// ---------- Réglages : chaque valeur s'affiche, « Modifier » ouvre le champ, « Enregistrer » envoie ----------


// Chaque réglage s'ouvre dans sa fenêtre (Tanguy, 29/12 : « c'est mieux une version popup, c'est plus aéré » ; avant, il se
// dépliait dans la page). Son formulaire (.setting-edit) vit dans la carte, passe dans la fenêtre à l'ouverture et revient
// dans la carte à la fermeture : ses champs gardent leurs id et ce qui les remplit ne change pas.
// SETTINGS[id] : fill() à l'ouverture, ouvert() une fois à l'écran, save() (false : erreur sous un champ), ferme(), etat(), titre, fondInerte.
const formes = new Map(); // carte → son formulaire
const fenetresReglage = new Map(); // carte ouverte → sa fenêtre
// Ce que contient le formulaire d'un réglage (pour savoir si quelque chose a changé depuis son ouverture).
const etatReglage = (card) => JSON.stringify([...Array.from(formes.get(card).querySelectorAll('input, select, textarea'))
  .map((c) => (c.type === 'checkbox' || c.type === 'radio' ? c.checked : c.type === 'file' ? '' : c.value)), photoEnAttente.has(card.id),
  SETTINGS[card.id]?.etat?.() ?? null]);
const etatsOuverture = new WeakMap();
const REGLAGE_RATE = 'Pas enregistré. Vérifiez la connexion de ce téléphone, puis réessayez.';

// « Enregistrer » d'un réglage : true s'il est enregistré (false : erreur sous un champ, ou pas de connexion, dite dans
// la même fenêtre). Sans réseau, rien n'est écrit (voir enregistrerOuReessayer).
// Pendant que l'écriture attend le serveur (jusqu'à 15 s), la fenêtre tient comme celles des actions (ui.js, tenir) : rien
// ne s'y change et elle ne se quitte pas (01/01). Avant, une barre bougée pendant ce temps était oubliée sous « ✓ Enregistré »,
// et la croix proposait « Ne pas enregistrer » pour un réglage déjà parti.
const reglagesTenus = new Map(); // carte → ses champs et boutons grisés le temps de l'écriture
function tenirReglage(card) {
  const champs = [...formes.get(card).querySelectorAll('input, select, textarea, button')].filter((c) => !c.disabled);
  champs.forEach((c) => { c.disabled = true; });
  reglagesTenus.set(card, champs);
}
function rendreReglage(card) {
  reglagesTenus.get(card)?.forEach((c) => { c.disabled = false; });
  reglagesTenus.delete(card);
}
async function enregistrerReglage(card) {
  const form = formes.get(card);
  const fenetre = fenetresReglage.get(card);
  const btn = form.querySelector('button[type=submit]');
  const rate = form.querySelector('.reglage-rate');
  rate.hidden = true;
  btn.disabled = true;
  // Presque toujours écrit en un clin d'œil : « Un instant… » n'apparaît que si ça dure.
  const lent = setTimeout(() => { btn.textContent = 'Un instant…'; }, 300);
  let fait = false;
  try {
    if (horsReseau()) throw new PasDeReseauError();
    const avant = reglagesGardes;
    reglageEcrit = card;
    const ecriture = SETTINGS[card.id].save(); // lit les champs tout de suite ; une erreur sous un champ y met la main
    tenirReglage(card);
    const rendu = await ecriture;
    // 'suite' : pas fini, la suite arrive (code du numéro de portable) ; la fenêtre se ferme sans dire « Enregistré ».
    fait = rendu !== false && rendu !== 'suite' && reglagesGardes === avant;
    // Dit à la fin : il remplace « Volumes enregistrés », qui n'est pas encore vrai.
    if (reglagesGardes !== avant) toast(TOAST_REGLAGE_GARDE, 4000);
    return rendu !== false && fenetresReglage.get(card) === fenetre;
  } catch (err) {
    (err?.code === 'pas-de-reseau' ? console.warn : console.error)(err);
    // Fenêtre partie entre-temps (une notification touchée ouvre une autre page) : l'échec se dit quand même.
    if (fenetresReglage.get(card) !== fenetre) { toast(REGLAGE_RATE, 6000); return false; }
    rate.textContent = REGLAGE_RATE;
    rate.hidden = false;
    form.querySelector('.setting-actions').scrollIntoView({ block: 'nearest' });
    return false;
  } finally {
    clearTimeout(lent);
    reglageEcrit = null;
    // Enregistré : tout reste grisé jusqu'à la fermeture (closeSetting), un 2e appui ne fait rien. Fenêtre partie ou
    // rouverte entre-temps : elle n'est plus à cet enregistrement, on n'y touche pas.
    if (fenetresReglage.get(card) === fenetre) {
      if (fait) montrerEnregistre(card, btn);
      else { rendreReglage(card); btn.disabled = false; btn.textContent = 'Enregistrer'; }
    }
  }
}
// Enregistré (Tanguy, 30/12) : le bouton devient vert, « ✓ Enregistré », puis la fenêtre se ferme et la ligne du réglage
// s'éclaire un instant avec sa nouvelle valeur. Le petit message du bas ne le répète pas (direFait) ; il reste pour ce
// qui apprend quelque chose : la tablette applique, elle est hors ligne, pas de réseau.
const ENREGISTRE_MS = 750;
let reglageEcrit = null; // la carte dont « Enregistrer » est en train d'écrire
function montrerEnregistre(card, btn) {
  btn.classList.add('enregistre');
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>Enregistré';
  etatsOuverture.set(card, etatReglage(card)); // croix ou Retour pendant ce temps : plus rien à demander
}
async function fermerEnregistre(card) {
  const fenetre = fenetresReglage.get(card);
  const btn = formes.get(card).querySelector('button[type=submit]');
  if (!btn.classList.contains('enregistre')) { closeSetting(card); return; }
  await new Promise((r) => { setTimeout(r, ENREGISTRE_MS); });
  if (fenetresReglage.get(card) === fenetre) closeSetting(card); // pas celle qu'on aurait rouverte entre-temps
  card.classList.remove('vient-de-changer');
  void card.offsetWidth;
  card.classList.add('vient-de-changer');
}
document.addEventListener('animationend', (e) => { if (e.animationName === 'reglage-eclaire') e.target.classList.remove('vient-de-changer'); });
// « Photo enregistrée » et les autres : dit dans la fenêtre (et aux lecteurs d'écran), sinon en bas comme avant.
function direFait(texte, ligne = null) {
  const mot = reglageEcrit && formes.get(reglageEcrit).querySelector('.reglage-fait');
  if (mot) mot.textContent = texte; else direSurLigne(ligne, texte);
}

// On quitte un réglage modifié sans toucher Annuler ni Enregistrer (croix, Retour du téléphone, toucher à côté) : la même
// fenêtre demande « Enregistrer vos changements ? » (Tanguy, 14/12), sans en ouvrir une autre (29/12). Redemandé : on part.
function demanderAvantDePartir(form, oui) {
  form.classList.toggle('quitter', oui);
  form.querySelector('.quitter-mot').hidden = !oui;
  form.querySelector('.setting-cancel').textContent = oui ? 'Ne pas enregistrer' : 'Annuler';
  if (oui) form.querySelector('.setting-actions').scrollIntoView({ block: 'nearest' });
}

function openSetting(card) {
  if (fenetresReglage.has(card)) return;
  [...fenetresReglage.keys()].forEach(closeSetting); // un seul réglage ouvert à la fois
  const reglage = SETTINGS[card.id];
  const form = formes.get(card);
  reglage.fill?.();
  form.querySelector('.reglage-rate').hidden = true;
  form.querySelector('.reglage-fait').textContent = '';
  const enregistrer = form.querySelector('button[type=submit]');
  enregistrer.classList.remove('enregistre');
  enregistrer.disabled = false;
  enregistrer.textContent = 'Enregistrer';
  demanderAvantDePartir(form, false);
  // Ancien numéro : sélectionné quand la personne touche le champ, ce qu'elle tape le remplace (banc du 20/11 : Paul
  // et Inès tapaient à la suite ; Tanguy, 20/11).
  const tel = form.querySelector('input[type=tel]');
  if (tel) tel.dataset.aSelectionner = '1';
  form.hidden = false;
  card.classList.add('editing');
  const fenetre = fenetreReglage(reglage.titre || card.querySelector('.setting-head h2').textContent.trim(), form, {
    fondInerte: !!reglage.fondInerte,
    retenir: () => {
      if (reglagesTenus.has(card)) { // en train d'enregistrer : elle bouge à peine, « attendez »
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) form.closest('.dialog')?.animate?.([{ transform: 'none' }, { transform: 'scale(1.015)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
        return true;
      }
      if (form.classList.contains('quitter') || etatsOuverture.get(card) === etatReglage(card)) return false;
      demanderAvantDePartir(form, true);
      return true;
    },
  });
  fenetre.fond = form.closest('.dialog-back');
  fenetresReglage.set(card, fenetre);
  reglage.ouvert?.(); // à l'écran : les hauteurs se mesurent
  etatsOuverture.set(card, etatReglage(card));
  fenetre.fin.then(() => { if (fenetresReglage.get(card) === fenetre) closeSetting(card); });
}
document.addEventListener('focusin', (e) => {
  const champ = e.target;
  if (!champ?.dataset?.aSelectionner) return;
  delete champ.dataset.aSelectionner;
  // Après le toucher : le téléphone pose le curseur sous le doigt juste après la prise de main.
  setTimeout(() => { if (document.activeElement === champ && champ.value) champ.select(); }, 60);
});

function closeSetting(card) {
  const fenetre = fenetresReglage.get(card);
  if (!fenetre) return;
  rendreReglage(card);
  fenetresReglage.delete(card);
  etatsOuverture.delete(card);
  card.classList.remove('editing');
  // Photo choisie pas enregistrée (Annuler, croix, Retour, autre page) : l'ancienne revient.
  if (photoEnAttente.delete(card.id)) { renderFace(); renderTabletFace(); }
  SETTINGS[card.id].ferme?.();
  fenetre.fermer();
  // Le formulaire reste dans la fenêtre pendant qu'elle s'efface (150 ms), puis revient dans sa carte juste avant qu'elle
  // ne soit retirée. Déjà rouvert : il est dans sa nouvelle fenêtre.
  const form = formes.get(card);
  setTimeout(() => {
    if (form.closest('.dialog-back') !== fenetre.fond) return;
    form.hidden = true;
    card.append(form);
  }, 120);
}

document.querySelectorAll('.setting').forEach((card) => {
  const form = card.querySelector('.setting-edit');
  formes.set(card, form);
  form.dataset.reglage = card.id;
  const actions = form.querySelector('.setting-actions');
  const mot = document.createElement('p');
  mot.className = 'quitter-mot';
  mot.setAttribute('role', 'status');
  mot.textContent = 'Enregistrer vos changements ?';
  mot.hidden = true;
  const rate = document.createElement('p');
  rate.className = 'error small reglage-rate';
  rate.setAttribute('role', 'alert');
  rate.hidden = true;
  const fait = document.createElement('p');
  fait.className = 'sr-only reglage-fait';
  fait.setAttribute('role', 'status');
  actions.before(rate, mot, fait);
  // Toute la ligne (icône, titre, valeur, chevron) ouvre le réglage.
  card.addEventListener('click', () => openSetting(card));
  form.addEventListener('input', () => { if (form.classList.contains('quitter')) demanderAvantDePartir(form, false); });
  form.querySelector('.setting-cancel').addEventListener('click', () => closeSetting(card));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (await enregistrerReglage(card)) await fermerEnregistre(card);
  });
});

// Réglage de la tablette (Tanguy, 09/12 : « ça affiche envoyé, mais rien ne dit de patienter ni quand c'est fait ») :
// une fois le réglage enregistré, une roue « La tablette applique le réglage… » reste jusqu'à ce que la tablette
// réponde (sa fiche : reglagesVus, écrit dès qu'elle a pris un réglage), puis « C'est fait ». Sans réponse en 30 s
// (tablette sans réseau, éteinte) : un message calme, le réglage est gardé et pris plus tard. Une tablette d'avant
// ne répond jamais (pas de reglagesVus sur sa fiche) : le message d'avant, sans roue.
const REGLAGES_TABLETTE = ['luminosite', 'volume', 'volumeSonnerie', 'volumeAppel', 'sonAppel', 'sonArrivee', 'textSize', 'veille', 'options', 'meteoVille', 'reglagesAppel', 'sansRaccrocher'];
const ATTENTE_TABLETTE_MS = 30_000;
let attenteTablette = null; // { avant, timer, ligne }
// Réglages du son (Tanguy, 29/12 : « on respecte pas la règle de tout dans la popup ») : ce que devient un réglage
// s'écrit sur SA ligne, à la place de sa valeur, pas en bas de l'écran. ligne : la carte ou la ligne à interrupteur ;
// sans elle, le petit message du bas, comme pour les autres réglages.
const TIMERS_LIGNE = new WeakMap();
function direSurLigne(ligne, texte, duree = 2500, attente = false) {
  if (!ligne) { toast(texte, duree); return; }
  let mot = ligne.querySelector('.reglage-etat');
  if (!mot) {
    const valeur = ligne.querySelector('.setting-value, .toggle-text > span');
    mot = document.createElement(valeur.tagName);
    mot.className = 'reglage-etat';
    mot.setAttribute('role', 'status');
    valeur.after(mot);
  }
  clearTimeout(TIMERS_LIGNE.get(ligne));
  mot.textContent = texte;
  mot.classList.toggle('attente', attente);
  ligne.classList.add('dit');
  if (!attente) TIMERS_LIGNE.set(ligne, setTimeout(() => { ligne.classList.remove('dit'); mot.textContent = ''; }, duree));
}
const reglagesVus = () => Math.max(0, ...tabletMembers.map((m) => (m.reglagesVus ? toDate(m.reglagesVus).getTime() : 0)));
function attendreTablette(avant, ligne = null) {
  clearTimeout(attenteTablette?.timer);
  // Un autre réglage attendait encore sur sa ligne : la même réponse vaudra pour les deux, sa ligne reprend sa valeur.
  if (attenteTablette?.ligne && attenteTablette.ligne !== ligne) attenteTablette.ligne.classList.remove('dit');
  attenteTablette = {
    avant,
    ligne,
    timer: setTimeout(() => {
      attenteTablette = null;
      direSurLigne(ligne, 'La tablette n\'a pas encore répondu. Le réglage est gardé : elle le prendra dès qu\'elle sera en ligne.', 7000);
    }, ATTENTE_TABLETTE_MS),
  };
  if (ligne) direSurLigne(ligne, 'La tablette applique le réglage…', 0, true);
  else {
    clearTimeout(toast.timer);
    $('toast').textContent = 'La tablette applique le réglage…';
    $('toast').classList.add('attente');
    $('toast').hidden = false;
  }
  tabletteAPris(); // déjà répondu pendant l'enregistrement
}
// À chaque lecture des fiches de la famille : la tablette a-t-elle répondu depuis le réglage ?
function tabletteAPris() {
  if (!attenteTablette || reglagesVus() <= attenteTablette.avant) return;
  clearTimeout(attenteTablette.timer);
  const { ligne } = attenteTablette;
  attenteTablette = null;
  direSurLigne(ligne, 'C\'est fait : la tablette a pris le réglage.', 3500);
}
// La réponse d'un réglage coupé dans une fenêtre : elle se referme seule, sauf s'il y a quelque chose à lire.
const reponseReglage = (parti, message, horsLigne = false) => (!parti ? GARDE
  : horsLigne ? [message, 'La tablette est hors ligne : elle prendra ce réglage à son retour.'] : [message, '', { bref: true }]);
// ou : la ligne du réglage, où la réponse s'écrit ; true : la réponse est rendue pour la fenêtre (couper), rien ne
// s'affiche ailleurs ; null : en bas de l'écran.
// fid : la famille du réglage, quand il s'écrit en deux fois (on a pu passer à une autre famille entre les deux).
const saveFamily = (data, message, ou = null, fid = session.fid) => {
  if (session?.fid !== fid) return ecrireReglage(updateDoc(doc(db, 'families', fid), { ...data, rev: increment(1) }), false);
  const dansFenetre = ou === true;
  const ligne = dansFenetre ? null : ou;
  const avant = reglagesVus();
  // Seulement si un réglage change vraiment : la tablette ne répond pas à un réglage identique.
  const change = Object.keys(data).some((k) => {
    const [champ, option] = k.split('.');
    const enPlace = option ? session.family?.[champ]?.[option] : session.family?.[champ];
    return REGLAGES_TABLETTE.includes(champ) && JSON.stringify(data[k]) !== JSON.stringify(enPlace);
  });
  const pourLaTablette = avant > 0 && change;
  // Tablette hors ligne : pas de roue (elle ne répondra pas tout de suite) ni de « envoyé » qui laisse croire que
  // c'est fait. Le réglage est gardé, et on dit qu'elle le prendra à son retour.
  const horsLigne = change && tabletMembers.length > 0 && !membresDuCache && !tabletteEnLigne();
  return ecrireReglage(updateDoc(doc(db, 'families', fid), { ...data, rev: increment(1) }), !dansFenetre).then((parti) => {
    if (!dansFenetre && session?.fid !== fid) return; // rien à en dire chez l'autre famille
    if (dansFenetre) return reponseReglage(parti, message, horsLigne);
    if (!parti) return; // gardé : ecrireReglage le dit
    if (horsLigne) direSurLigne(ligne, `${String(message).replace(/\.$/, '')}. La tablette est hors ligne : elle prendra ce réglage à son retour.`, 6000);
    else if (pourLaTablette) attendreTablette(avant, ligne);
    else direFait(message, ligne);
  });
};

// Nom de la tablette (nom de la personne) : un prénom, jamais un numéro de téléphone (Tanguy, 17/11). Refusé s'il n'a
// aucune lettre, s'il a 4 chiffres ou plus (un numéro, même écrit « 06 12 … » ou « +33 6… »), plus de chiffres que de
// lettres, des balises (< >) ou des émojis (mal affichés sur la tablette et dans les SMS : V6 du 17/11). Accents,
// traits d'union, apostrophes et espaces vont bien (« Mamie Jeanne-Marie », « Pépé d'Émile », « Mamie 2 »). Rien
// (champ vide) : le message de chaque formulaire. firestore.rules (nomTabletteOk) refuse la même chose.
function nomRefuse(nom) {
  if (!nom) return '';
  const chiffres = (nom.match(/\d/g) || []).length;
  const lettres = (nom.match(/\p{L}/gu) || []).length;
  if (chiffres >= 4 || (chiffres && chiffres >= lettres)) {
    return 'Ce nom ressemble à un numéro de téléphone. Écrivez plutôt comment vous appelez la personne, par exemple « Mamie Emma ».';
  }
  if (/[<>]/.test(nom)) return 'Les signes < et > ne vont pas dans un nom. Écrivez simplement comment vous l\'appelez, par exemple « Mamie Emma ».';
  if (/[\p{Extended_Pictographic}\p{So}]/u.test(nom)) {
    return 'Les émojis s\'affichent mal sur la tablette et dans les SMS. Écrivez le nom avec des lettres, par exemple « Mamie Emma ».';
  }
  if (!lettres) return 'Écrivez le nom avec des lettres, par exemple « Mamie Emma ».';
  if (!/^[\p{L}\p{M}\d '’.,()-]+$/u.test(nom)) {
    return 'Écrivez le nom avec des lettres (accents, traits d\'union et apostrophes vont bien), par exemple « Mamie Emma ».';
  }
  return '';
}
$('family-name').addEventListener('input', () => showError($('family-name-error'), ''));
$('nom-prepare-input').addEventListener('input', () => showError($('nom-prepare-error'), ''));

// Nom de la tablette (nom de la famille).
// Dans chaque fenêtre, ce qui n'a pas été touché n'est pas écrit : « Enregistrer » ne remet pas comme avant ce qu'un autre
// responsable vient de changer (31/12, 3e passe).
let nomDepart = '';
SETTINGS['family-name-card'] = {
  titre: 'Photo et nom',
  fill() {
    nomDepart = session.family.name;
    $('family-name').value = nomDepart;
    showError($('family-name-error'), '');
    photoVide('tface', 'family-name');
  },
  async save() {
    const { fid, family } = session;
    const name = $('family-name').value.trim();
    showError($('family-name-error'), name ? nomRefuse(name) : 'Indiquez le nom de la tablette, par exemple « Mamie Emma ».');
    if (!$('family-name-error').hidden) { $('family-name').focus(); return false; }
    // Photo choisie dans la carte : écrite maintenant, sur les fiches de la tablette.
    const photo = photoEnAttente.get('family-name-card');
    if (photo) {
      await saveTabletFace(photo.face);
      photoEnAttente.delete('family-name-card');
      // La base a pu répondre pendant l'écriture (photo encore « en attente ») : la carte est redessinée sans la ligne.
      renderTabletFace();
    }
    // La famille d'où l'on a touché « Enregistrer », même si on est passé à une autre pendant l'envoi de la photo.
    const enPlace = session?.fid === fid ? session.family : family;
    const nomChange = (name !== nomDepart && name !== enPlace.name) || !!enPlace.nomAChoisir;
    if (nomChange) {
      // Famille préparée : le serveur enlève aussi le nom d'attente et renomme la fiche de la tablette.
      if (enPlace.nomAChoisir) await nommerFamillePreparee(fid, name);
      else await ecrireReglage(updateDoc(doc(db, 'families', fid), { name }));
    }
    if (photo || nomChange) direFait(messagePhoto(photo, nomChange, 'Nom enregistré', 'Photo et nom enregistrés'));
    return true;
  },
};

// Message après « Enregistrer » d'une carte avec photo : ce qui a vraiment changé.
const messagePhoto = (photo, autreChange, seulAutre, lesDeux) => (photo && autreChange ? lesDeux
  : photo ? (photo.face ? 'Photo enregistrée' : 'Photo retirée') : seulAutre);

// Ma photo et mon prénom (Profil) : écrits ensemble, en une fois, au toucher de « Enregistrer ».
SETTINGS['my-name-card'] = {
  titre: 'Photo et prénom',
  fill() { $('my-name').value = session.member.name; showError($('my-name-error'), ''); photoVide('face', 'my-name'); },
  async save() {
    const name = prenomPropre($('my-name').value);
    // Vide (ou sans lettre) : refusé avec un mot, le prénom d'avant reste (audit 17/11 : ignoré sans rien dire).
    showError($('my-name-error'), /\p{L}/u.test(name) ? '' : PRENOM_MANQUANT);
    if (!/\p{L}/u.test(name)) return false;
    const photo = photoEnAttente.get('my-name-card');
    const ouverte = session; // famille changée pendant l'écriture : le prénom reste celui de la première
    const champs = {};
    if (name !== session.member.name) champs.name = name;
    if (photo) champs.face = photo.face;
    if (!Object.keys(champs).length) return true;
    // La tablette ne relit les proches que si families/{fid}.rev change (audit 17/11, V3).
    await ecrireReglage(updateDoc(doc(db, 'families', ouverte.fid, 'members', ouverte.uid), champs));
    bumpFamilyRev(ouverte.fid);
    if (champs.name) {
      ouverte.member.name = name;
      renommerMonAnniversaire(name, ouverte);
      rememberPrenom(name);
    }
    if (photo) rememberVisage(photo.face || SANS_VISAGE);
    if (session !== ouverte) return true;
    if (champs.name) $('my-name-value').textContent = name;
    if (photo) {
      photoEnAttente.delete('my-name-card');
      myFace = photo.face;
      renderFace();
    }
    direFait(messagePhoto(photo, !!champs.name, 'Prénom enregistré', 'Photo et prénom enregistrés'));
    return true;
  },
};

// Mon numéro de téléphone (Profil) : members/{uid}.telephone, pour les appels de la tablette par la carte SIM.
const renderTel = () => {
  if (!session?.member) return;
  // Numéro tapé mais pas encore confirmé par le code SMS : la tablette ne l'utilise pas encore (17/12).
  const aVerif = telAVerifier();
  $('my-tel-value').textContent = aVerif ? `${aVerif} · à vérifier` : telPropre(session.member.telephone) || 'Non renseigné';
  renderTelEncart();
};

SETTINGS['my-tel-card'] = {
  fill() {
    // Le numéro montré sur la ligne : celui qui attend son code, sinon il fallait le retaper pour finir (31/12).
    $('my-tel').value = (telAVerifier() || telPropre(session.member.telephone)).replace(/ /g, '');
    showError($('my-tel-error'), '');
  },
  async save() {
    const tel = telPropre($('my-tel').value);
    showError($('my-tel-error'), tel ? '' : $('my-tel').value.trim() ? TEL_INVALIDE : TEL_MANQUANT);
    if (!tel) return false;
    if (tel === telPropre(session.member.telephone) && session.member.telephoneVerifieLe) return true;
    if (tel === telAVerifier() && !codeTelADemander()) { setTimeout(fenetreCodeTel, 300); return 'suite'; }
    // Un numéro par proche dans la famille (Tanguy, 13/11) : déjà celui d'un autre proche → refusé, rien n'est écrit.
    const ouverte = session; // famille changée en route : le numéro n'est demandé que dans la première
    const pris = await telPrisPar(tel);
    if (pris) { showError($('my-tel-error'), telDouble(pris)); return false; }
    // Plus écrit tel quel (17/12) : le serveur le garde « à vérifier » et la tablette envoie un code par SMS.
    const erreur = await demanderCodeTel(tel, { ouverte });
    if (erreur) { showError($('my-tel-error'), erreur); return false; }
    rememberTel(tel);
    if (session !== ouverte) return 'suite';
    setTimeout(fenetreCodeTel, 300); // la carte du réglage se referme d'abord
    return 'suite';
  },
};

// Je suis une femme / un homme (Profil) : members/{uid}.genre, pour la voix qui lit mes messages sur la tablette.
const GENRES = { femme: 'Une femme', homme: 'Un homme' };
const renderGenre = () => { $('my-genre-value').textContent = GENRES[session.member.genre] || 'Non précisé'; };

SETTINGS['my-genre-card'] = {
  fill() {
    document.querySelectorAll('input[name="my-genre"]').forEach((r) => { r.checked = r.value === (session.member.genre || GENRE_PAR_DEFAUT); });
  },
  async save() {
    const genre = document.querySelector('input[name="my-genre"]:checked')?.value;
    if (!genre) return false;
    if (genre === session.member.genre) return true;
    const ouverte = session;
    await ecrireReglage(updateDoc(doc(db, 'families', ouverte.fid, 'members', ouverte.uid), { genre }));
    bumpFamilyRev(ouverte.fid);
    ouverte.member.genre = genre;
    rememberGenre(genre);
    if (session !== ouverte) return true;
    renderGenre();
    direFait('Enregistré');
    return true;
  },
};

// Mise en veille : families/{fid}.veille = { active, de, a } en heures, plus deMin / aMin (30) pour les demi-heures
// (absents = pile). Sans réglage, l'écran s'éteint de 23 h à 5 h (Tanguy, 17/11 ; avant : 21 h à 6 h 30) ; une famille
// créée depuis le 29/12 naît avec 22 h – 7 h écrit dans sa fiche (serveur, et NUIT_PROPOSEE plus haut). Le coucher (De) se choisit le soir, de 19 h à
// minuit (de: 0), et le réveil (à) le matin, de 5 h à 10 h, par demi-heure (Tanguy, 17/11 : de 0 h 30 à 23 h 30 pour les
// deux n'avait pas de sens ; une famille réglée de 21 h à 20 h 30 laissait la tablette en nuit 23 h 30 sur 24).
// La nuit est TOUJOURS active (Tanguy, 15/12 : plus d'interrupteur, seule l'heure se règle) : « active » est toujours
// écrit à true, et un ancien « active: false » n'est plus suivi (ni ici, ni par la tablette, ni par le serveur).
// firestore.rules refuse toute autre valeur.
const VEILLE_DEFAUT = { active: true, de: 23, a: 5 };
const heureVeille = (h, m) => (!h && !m ? 'minuit' : m ? `${h} h ${m}` : `${h} h`);
const HEURES_COUCHER = { de: 19 * 60, a: 24 * 60 }; // 24 h = minuit, gardé de: 0
const HEURES_REVEIL = { de: 5 * 60, a: 10 * 60 };
const optionsHeures = ({ de, a }) => {
  const options = [];
  for (let m = de; m <= a; m += 30) {
    const h = Math.floor(m / 60) % 24;
    options.push(`<option value="${h}:${m % 60}">${heureVeille(h, m % 60)}</option>`);
  }
  return options.join('');
};
const OPTIONS_COUCHER = optionsHeures(HEURES_COUCHER);
const OPTIONS_REVEIL = optionsHeures(HEURES_REVEIL);
// Une heure gardée hors des bornes (réglée avant, par exemple 0 h 30 ou 20 h 30) est simplement bornée, comme sur la
// tablette (Veille.java bornerDebut / bornerFin) et au serveur (veilleSure) : pour le coucher, une heure du matin compte
// après minuit (0 h 30 ou 3 h → minuit, 12 h → 19 h) ; 20 h 30 ou 12 h → 10 h pour le réveil. Une heure illisible :
// celle par défaut. En minutes depuis minuit (minuit = 0).
function heureSure(h, m, bornes, defaut) {
  if (!Number.isInteger(h) || h < 0 || h > 23) return defaut;
  let t = h * 60 + (m === 30 ? 30 : 0);
  if (bornes.a >= 24 * 60 && t < 12 * 60) t += 24 * 60; // coucher : le petit matin compte après minuit
  return Math.min(bornes.a, Math.max(bornes.de, t)) % (24 * 60);
}
// La veille gardée, ramenée dans les bornes : { veille (forme de la base), corrigee (elle était hors bornes) }.
function veilleSure(v) {
  const brute = v && typeof v === 'object' ? v : VEILLE_DEFAUT;
  const de = heureSure(brute.de, brute.deMin, HEURES_COUCHER, VEILLE_DEFAUT.de * 60);
  const a = heureSure(brute.a, brute.aMin, HEURES_REVEIL, VEILLE_DEFAUT.a * 60);
  const veille = { active: true, de: Math.floor(de / 60), a: Math.floor(a / 60) };
  if (de % 60) veille.deMin = 30;
  if (a % 60) veille.aMin = 30;
  const corrigee = !!v && (veille.active !== v.active || veille.de !== v.de || veille.a !== v.a
    || (veille.deMin || 0) !== (v.deMin || 0) || (veille.aMin || 0) !== (v.aMin || 0)
    || Object.keys(v).some((k) => !['active', 'de', 'a', 'deMin', 'aMin'].includes(k)));
  return { veille, corrigee };
}
const veilleActuelle = () => veilleSure(session.family.veille).veille;
const valeurHeure = (h, m) => `${h}:${m === 30 ? 30 : 0}`;
// Deux listes De / à -> { active: true, de, a, deMin?, aMin? } (rien pour une heure pile, comme avant).
function veilleChoisie(selDe, selA) {
  const [de, deMin] = selDe.value.split(':').map(Number);
  const [a, aMin] = selA.value.split(':').map(Number);
  const veille = { active: true, de, a };
  if (deMin) veille.deMin = deMin;
  if (aMin) veille.aMin = aMin;
  return veille;
}

// Veille gardée hors des bornes (réglée avant le 17/11) qui garde la tablette en nuit plus longtemps que tout réglage
// possible (19 h → 10 h : 15 h), ou illisible : un responsable qui ouvre l'app l'envoie ramenée dans les bornes (une
// fois pour chaque valeur), pour que la tablette ne reste pas en nuit presque toute la journée (T-003 : 23 h 30 sur
// 24). Une nuit plus courte hors bornes (écrite par le serveur ou un essai) est seulement affichée ramenée.
const NUIT_MAX = (24 * 60 - HEURES_COUCHER.de) + HEURES_REVEIL.a;
function nuitTropLongue(v) {
  if (!v) return false;
  const de = v.de * 60 + (v.deMin || 0);
  const a = v.a * 60 + (v.aMin || 0);
  if (!Number.isFinite(de) || !Number.isFinite(a)) return true;
  return ((a - de + 1440) % 1440 || 1440) > NUIT_MAX;
}
const veillesCorrigees = new Set();
function corrigerVeille() {
  const { veille, corrigee } = veilleSure(session.family.veille);
  const cle = `${session.fid} ${JSON.stringify(session.family.veille)}`;
  if (!corrigee || !nuitTropLongue(session.family.veille) || !amFamilyAdmin() || veillesCorrigees.has(cle)) return;
  veillesCorrigees.add(cle);
  updateDoc(doc(db, 'families', session.fid), { veille, rev: increment(1) })
    .catch((err) => console.warn('Veille hors bornes non corrigée', err));
}

function renderSleep() {
  const v = veilleActuelle();
  $('sleep-value').textContent = `Écran éteint de ${heureVeille(v.de, v.deMin)} à ${heureVeille(v.a, v.aMin)}`;
  corrigerVeille();
}

$('sleep-from').innerHTML = OPTIONS_COUCHER;
$('sleep-to').innerHTML = OPTIONS_REVEIL;
let nuitDepart = ['', '']; // les deux heures à l'ouverture
SETTINGS['sleep-card'] = {
  fill() {
    const v = veilleActuelle();
    nuitDepart = [valeurHeure(v.de, v.deMin), valeurHeure(v.a, v.aMin)];
    [$('sleep-from').value, $('sleep-to').value] = nuitDepart;
  },
  async save() {
    // L'heure pas touchée suit la base : un autre responsable a pu la changer pendant que la fenêtre était ouverte.
    const v = veilleActuelle();
    if ($('sleep-from').value === nuitDepart[0]) $('sleep-from').value = valeurHeure(v.de, v.deMin);
    if ($('sleep-to').value === nuitDepart[1]) $('sleep-to').value = valeurHeure(v.a, v.aMin);
    const veille = veilleChoisie($('sleep-from'), $('sleep-to'));
    // Les heures dans le message : on relit « de 21 h à 8 h » sans chercher la ligne (tests du 21/11, Paul).
    await saveFamily({ veille }, `Enregistré : écran éteint de ${heureVeille(veille.de, veille.deMin)} à ${heureVeille(veille.a, veille.aMin)}`);
    return true;
  },
};

// Alerte « pas vue » (functions/alertes.js, chaque jour à 10 h) : families/{fid}.alertePasVueJours, entier de 1 à 5,
// 5 par défaut (Tanguy, 21/11 ; 2 avant) : c'est le filet quand la famille n'envoie rien ; quand elle envoie,
// l'alerte « n'a pas vu vos 3 derniers envois » prévient bien plus tôt. Réglée par un responsable (firestore.rules) ;
// toute autre valeur est lue comme 5 jours, comme le fait le serveur, ou ramenée dans les bornes.
const JOURS_PAS_VUE_DEFAUT = 5;
function joursPasVue() {
  const v = session.family?.alertePasVueJours;
  if (typeof v !== 'number' || !Number.isFinite(v)) return JOURS_PAS_VUE_DEFAUT;
  return Math.min(5, Math.max(1, Math.round(v)));
}
const joursTexte = (n) => (n === 1 ? '1 jour' : `${n} jours`);
function renderAlertePasVue() {
  $('alerte-pas-vue-value').textContent = `Si pas touchée pendant ${joursTexte(joursPasVue())}`;
}
let alertePasVueEnCours = false;
let alerteDepart = 0;
SETTINGS['alerte-pas-vue-card'] = {
  fill() {
    alerteDepart = joursPasVue();
    $('alerte-pas-vue-liste').value = String(alerteDepart);
  },
  async save() {
    // Double appui : le second envoi ne part jamais (le bouton est aussi désactivé pendant l'envoi).
    if (alertePasVueEnCours) return false;
    const choisi = Number($('alerte-pas-vue-liste').value);
    if (!Number.isInteger(choisi) || choisi < 1 || choisi > 5) return false;
    const message = `Alerte enregistrée : après ${joursTexte(choisi)}`;
    if (choisi === alerteDepart || choisi === session.family?.alertePasVueJours) { direFait(message); return true; }
    alertePasVueEnCours = true;
    try {
      await saveFamily({ alertePasVueJours: choisi }, message);
    } finally {
      alertePasVueEnCours = false;
    }
    return true;
  },
};

// Qualité de l'image en appel sur la carte SIM (ap03, Tanguy 19/12) : families/{fid}.forfaitSim.visio = { reception, envoi }
// en kbit/s, lu par la tablette (appels.js visioSim) et par ce téléphone (appel.js, image envoyée à la tablette).
// Nette = pas de champ (325 / 160, réglage normal). Les durées du mois et les Mo par minute sont des estimations
// (banc + 10 % pour le réel, place gardée pour les photos et vidéos du mois) : à recaler sur un vrai appel.
// Seuls les responsables changent ce réglage (firestore.rules), il vaut pour toute la famille.
const QUALITES_VISIO = {
  tresNette: { nom: 'Très nette', reception: 400, envoi: 160, moMin: 4.9, duree: '2 h 30' },
  nette: { nom: 'Nette', reception: 325, envoi: 160, moMin: 4.1, duree: '3 h' },
  econome: { nom: 'Économe', reception: 275, envoi: 120, moMin: 3.5, duree: '3 h 30' },
};
function qualiteVisio() {
  const v = session?.family?.forfaitSim?.visio;
  if (!v) return 'nette';
  const cle = Object.keys(QUALITES_VISIO).find((k) => QUALITES_VISIO[k].reception === v.reception && QUALITES_VISIO[k].envoi === v.envoi);
  return cle || 'essai'; // réglage d'essai posé par Papote (outils/admin/visio-sim)
}
function receptionSim() {
  const v = session?.family?.forfaitSim?.visio;
  return (v && v.reception) || QUALITES_VISIO.nette.reception;
}
function renderQualiteVisio() {
  const q = qualiteVisio();
  $('qualite-visio-value').textContent = q === 'essai' ? 'Réglage d\'essai de Papote'
    : `${QUALITES_VISIO[q].nom} : environ ${QUALITES_VISIO[q].duree} par mois`;
  reglerReceptionSim(receptionSim());
}
let qualiteVisioEnCours = false;
let qualiteDepart = '';
SETTINGS['qualite-visio-card'] = {
  fill() {
    const q = qualiteVisio();
    qualiteDepart = q;
    document.querySelectorAll('input[name="qualite-visio"]').forEach((r) => { r.checked = r.value === q; });
  },
  async save() {
    if (qualiteVisioEnCours) return false;
    const choisi = document.querySelector('input[name="qualite-visio"]:checked')?.value;
    if (!QUALITES_VISIO[choisi]) return false;
    const message = `Image des appels : ${QUALITES_VISIO[choisi].nom}`;
    if (choisi === qualiteDepart || choisi === qualiteVisio()) { direFait(message); return true; }
    const q = QUALITES_VISIO[choisi];
    qualiteVisioEnCours = true;
    try {
      // Chemin pointé : le reste de forfaitSim (réglé par Papote) n'est pas touché.
      await saveFamily({ 'forfaitSim.visio': choisi === 'nette' ? deleteField() : { reception: q.reception, envoi: q.envoi } }, message);
    } finally {
      qualiteVisioEnCours = false;
    }
    return true;
  },
};
// Minutes d'appel vidéo encore possibles ce mois-ci sur la carte SIM (ap04, ap05) : jusqu'à 80 % du forfait (la tablette
// passe alors en voix seule), à la vitesse du réglage choisi jusqu'à 65 %, puis image réduite (65-70 %) et très réduite
// (70-80 %). null : pas de forfait connu. dejaMin : minutes de l'appel en cours, pas encore comptées par la tablette.
const MO_MIN_REDUIT = { eco: 3.6, mini: 2.4 };
function minutesVisioRestantes(dejaMin = 0) {
  const f = forfaitTablette();
  if (!f) return null;
  const moMin = (QUALITES_VISIO[qualiteVisio()] || QUALITES_VISIO.nette).moMin;
  const conso = f.conso + dejaMin * moMin;
  const paliers = [[0.65, moMin], [0.70, Math.min(MO_MIN_REDUIT.eco, moMin)], [0.80, Math.min(MO_MIN_REDUIT.mini, moMin)]];
  let min = 0;
  let bas = 0;
  for (const [haut, vitesse] of paliers) {
    const debut = Math.max(conso, bas * f.plafond);
    const fin = haut * f.plafond;
    if (fin > debut) min += (fin - debut) / vitesse;
    bas = haut;
  }
  return Math.max(0, Math.floor(min));
}
// « 45 min », « 1 h 20 » ; arrondi aux 5 minutes.
function dureeMinutes(min) {
  const m = Math.max(5, Math.round(min / 5) * 5);
  // Espaces insécables : « 1 h 10 » ne se coupe jamais en fin de ligne.
  if (m < 60) return `${m}\u00a0min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}\u00a0h\u00a0${String(r).padStart(2, '0')}` : `${h}\u00a0h`;
}
// Ligne sous « Appeler … en vidéo ? » (ap04) : seulement quand il reste moins d'1 h, ou que l'image est déjà coupée.
function ligneMinutesAppel() {
  const f = forfaitTablette();
  if (!f || targetTablet()?.wifi?.ssid) return ''; // tablette en Wi-Fi : l'appel ne touche pas au forfait
  if (f.depuis && !f.fin) return ''; // forfait déjà reparti, la tablette n'a pas encore envoyé le nouveau compte
  if (f.niveau >= 3 || f.pourCent >= 80) return `Forfait presque épuisé : l'appel se fera sans image ${f.fin ? `jusqu'au ${f.fin}` : 'jusqu\'au prochain forfait'}.`;
  const min = minutesVisioRestantes();
  if (min === null || min >= 58) return ''; // 58-59 s'arrondiraient à « 1 h »
  if (min < 10) return 'Il reste moins de 10 min d\'appel vidéo ce mois-ci.';
  return `Il reste environ ${dureeMinutes(min)} d'appel vidéo ce mois-ci.`;
}

// Options de la tablette : families/{fid}.options = { lecture, sos, meteo, rappelsAccueil, dureeAffichage, jeux { paires, mots } }.
// La radio a été retirée le 07/12 (Tanguy) : un ancien réglage options.radio est effacé au prochain enregistrement.
// dureeAffichage : plus réglable depuis le 14/12 (Tanguy) ; la tablette garde 5 minutes sans réglage, et une ancienne
// valeur est effacée au prochain enregistrement des options, comme la radio.

const optionsActuelles = () => session.family.options || {};
// Anciennes options (messages vocaux supprimés, radio, durée d'un envoi) : plus jamais réécrites.
function sansVocal(options) {
  const { reponseVocale, radio, dureeAffichage, ...reste } = options || {};
  return reste;
}

// Les anciennes « Options de la tablette » (une seule carte, six réglages sans rapport) sont rangées par sujet
// (Tanguy, 20/11) : lecture à voix haute avec le son, durée d'un envoi avec l'écran, météo, prochain rappel et jeux
// avec l'accueil de la tablette, SOS avec son ordre d'appel. Tout reste écrit dans families/{fid}.options.
function renderOptions() {
  const o = optionsActuelles();
  const admin = amFamilyAdmin();
  // Écran d'accueil de la tablette (14/12) : « Heure en grand » sans réglage, ou « Proches à appeler ».
  $('accueil-card').hidden = !admin;
  $('accueil-value').textContent = ACCUEILS.find(([id]) => id === accueilChoisi(o))[1];
  // Vitesse des photos de la tablette (ap74) : réglée par un responsable, comme l'écran d'accueil.
  $('diaporama-card').hidden = !admin;
  $('diaporama-value').textContent = VITESSES_DIAPORAMA[vitesseDiaporama(o)];
  // Interrupteurs à effet immédiat : ils suivent la base, sauf pendant leur propre envoi.
  for (const [id, on] of [['opt-lecture', o.lecture !== false], ['opt-rappels-accueil', o.rappelsAccueil !== false],
    ['opt-jeux', JEUX.some(([j]) => o.jeux?.[j])]]) {
    if (!$(id).disabled) $(id).checked = on;
  }
  // Bouton « Raccrocher » de la tablette (13/12) : allumé sauf si un responsable (ou Papote) l'a enlevé.
  if (!$('opt-raccrocher').disabled) $('opt-raccrocher').checked = session.family?.sansRaccrocher !== true;
  // Dire chez qui (Tanguy, 14/12) : c'est le bouton de la tablette de Mamie, pas celui du téléphone du proche.
  // Textes courts, sur une ligne (Tanguy 19/12) : la page dit déjà « La tablette ».
  // « Pour bien cadrer <nom> » : le nom est un .grand-name (rempli avec le nom de la famille, vidé à la déconnexion).
}

const accueilChoisi = (o) => (o?.accueil === 'visages' ? 'visages' : 'heure');
// Vitesse des photos sur la tablette (ap74, Tanguy 17/12) : options.diaporama = 'lent' | 'rapide' ; absent = normal (le
// rythme de toujours). La tablette (Sync.java, tablette.js) en tire la photo de l'accueil et le diaporama. Pas de secondes à l'écran.
const VITESSES_DIAPORAMA = { lent: 'Lent', normal: 'Normal', rapide: 'Rapide' };
const vitesseDiaporama = (o) => (o?.diaporama === 'lent' || o?.diaporama === 'rapide' ? o.diaporama : 'normal');
let diaporamaEnCours = false;
let diaporamaDepart = '';
SETTINGS['diaporama-card'] = {
  fill() {
    const v = vitesseDiaporama(optionsActuelles());
    diaporamaDepart = v;
    document.querySelectorAll('input[name="vitesse-diaporama"]').forEach((r) => { r.checked = r.value === v; });
  },
  async save() {
    if (diaporamaEnCours) return false;
    const choisi = document.querySelector('input[name="vitesse-diaporama"]:checked')?.value;
    if (!VITESSES_DIAPORAMA[choisi]) return false;
    const message = `Défilement des photos : ${VITESSES_DIAPORAMA[choisi].toLowerCase()}`;
    if (choisi === diaporamaDepart || choisi === vitesseDiaporama(optionsActuelles())) { direFait(message); return true; }
    diaporamaEnCours = true;
    try {
      // Normal = pas de champ : une famille qui n'a jamais touché au réglage et celle qui y revient sont pareilles.
      await saveOptions({ diaporama: choisi === 'normal' ? deleteField() : choisi }, message);
    } finally {
      diaporamaEnCours = false;
    }
    return true;
  },
};
// Seule l'option touchée est écrite : tout réécrire remettait comme avant ce qu'un autre responsable venait de changer.
// Les anciennes options (reponseVocale, radio, dureeAffichage) sont effacées au passage.
const OPTIONS_RETIREES = ['reponseVocale', 'radio', 'dureeAffichage'];
function champsOptions(patch) {
  const champs = Object.fromEntries(Object.entries(patch).map(([c, v]) => [`options.${c}`, v]));
  for (const c of OPTIONS_RETIREES) if (c in optionsActuelles()) champs[`options.${c}`] = deleteField();
  return champs;
}
const saveOptions = (patch, message, ou = null) => saveFamily(champsOptions(patch), message, ou);
// Lecture à voix haute, prochain rappel : un toucher, c'est envoyé (comme « Notifications » dans Mon profil).
// Pendant l'envoi l'interrupteur ne répond plus (double appui) ; en cas d'échec il revient à sa place.
// Couper demande d'abord une confirmation, allumer non (Tanguy, 12/12) : « Annuler » ou la croix remet
// l'interrupteur allumé, rien n'est envoyé.
for (const [id, champ, oui, non, question] of [
  ['opt-lecture', 'lecture', 'Lecture à voix haute activée', 'Lecture à voix haute coupée',
    'Couper la lecture à voix haute ? La tablette affichera toujours les messages et les rappels, mais ne les lira plus à voix haute.'],
  ['opt-rappels-accueil', 'rappelsAccueil', 'Prochain rappel affiché sur l\'accueil', 'Prochain rappel enlevé de l\'accueil',
    'Enlever le prochain rappel de l\'accueil ? Les rappels arriveront quand même à leur heure sur la tablette.'],
]) {
  $(id).addEventListener('change', async () => {
    const el = $(id);
    const on = el.checked;
    if (!on) { await couper(el, question, () => saveOptions({ [champ]: false }, non, true)); return; }
    el.disabled = true;
    if (!await enregistrerOuReessayer(() => saveOptions({ [champ]: true }, oui, champ === 'lecture' ? $('opt-lecture-ligne') : null))) el.checked = false;
    el.disabled = false;
    if (session?.family) renderOptions(); // suit la base, aussi après un changement de famille
  });
}

// Bouton « Raccrocher » de la tablette (Tanguy, 13/12) : pour une personne qui touche l'écran n'importe comment et
// coupe ses appels, un responsable l'enlève d'ici. families/{fid}.sansRaccrocher, un champ à part des options. La
// tablette cache alors « Raccrocher » partout (appel reçu, appel lancé, SOS) ; « Décrocher » et « Annuler » du SOS
// restent. Enlever demande une confirmation, remettre non.
const deQuiRaccrocher = () => (session.family?.nomAChoisir || !session.family?.name ? 'de votre proche' : `${deOuD(session.family.name)}${session.family.name}`);
$('opt-raccrocher').addEventListener('change', async () => {
  const el = $('opt-raccrocher');
  const on = el.checked;
  if (!on) {
    await couper(el, `Enlever le bouton « Raccrocher » de la tablette ${deQuiRaccrocher()} ? C'est vous qui raccrocherez. Un appel sans réponse ou sans image s'arrête toujours tout seul.`,
      () => saveFamily({ sansRaccrocher: true }, 'Bouton « Raccrocher » enlevé de la tablette', true));
    return;
  }
  el.disabled = true;
  if (!await enregistrerOuReessayer(() => saveFamily({ sansRaccrocher: false }, 'Bouton « Raccrocher » remis sur la tablette'))) el.checked = false;
  el.disabled = false;
  if (session?.family) renderOptions(); // suit la base, aussi après un changement de famille
});

// Écran d'accueil de la tablette (14/12, Tanguy) : une ligne toute simple ouvre une fenêtre avec les deux accueils
// dessinés en grand. options.accueil = 'visages' : les proches à toucher pour appeler, la photo, et un bandeau avec
// l'heure et la date ; 'heure' ou rien : l'accueil de toujours. La tablette le reçoit avec ses autres options.
let accueilOuvert = false;
async function ouvrirAccueil() {
  if (accueilOuvert) return; // double toucher : une seule fenêtre
  accueilOuvert = true;
  try {
    const avant = accueilChoisi(optionsActuelles());
    const choix = await choisirAccueil(avant, tabletteALoisirs());
    if (!choix || choix === avant) return;
    await enregistrerOuReessayer(() => saveOptions({ accueil: choix }, 'Écran d\'accueil envoyé à la tablette'),
      'L\'écran d\'accueil n\'a pas pu être enregistré. Vérifiez la connexion de ce téléphone, puis touchez « Réessayer ».');
  } catch (err) {
    console.error(err);
  } finally {
    accueilOuvert = false;
  }
}
document.querySelectorAll('#accueil-card .setting-head, #accueil-value').forEach((el) => el.addEventListener('click', ouvrirAccueil));

// Jeux de la tablette (07/12) : éteints au départ ; dès qu'ils sont allumés, le bouton « Jeux » apparaît sur l'accueil
// de la tablette. Ils sont dans la tablette : ni Wi-Fi ni forfait. Un seul interrupteur pour les deux jeux (Tanguy,
// 14/12 : plus de choix jeu par jeu). Comme les autres interrupteurs : un toucher, c'est envoyé ; enlever demande
// d'abord une confirmation.
$('opt-jeux').addEventListener('change', async () => {
  const el = $('opt-jeux');
  const on = el.checked;
  const jeux = Object.fromEntries(JEUX.map(([id]) => [id, on]));
  const nom = tabletteALoisirs() ? 'Loisirs' : 'Jeux';
  if (!on) {
    await couper(el, `Enlever les ${nom.toLowerCase()} de la tablette ? Le bouton « ${nom} » disparaîtra de son accueil.`, () => saveOptions({ jeux }, `${nom} enlevés de la tablette`, true));
    return;
  }
  el.disabled = true;
  if (!await enregistrerOuReessayer(() => saveOptions({ jeux }, `${nom} ajoutés sur la tablette`))) el.checked = false;
  el.disabled = false;
  if (session?.family) renderOptions(); // suit la base, aussi après un changement de famille
});
// Durée d'un envoi à l'écran et luminosité du jour : plus réglables (Tanguy, 14/12). La tablette garde 5 minutes
// (options.dureeAffichage absent, une ancienne valeur est effacée au prochain enregistrement des options) et les 70 %
// posés par le serveur à la création de la famille, adoucis le soir.

// Ordre d'appel du SOS (Tanguy, 18/11) : families/{fid}.sosOrdre = [uid…], choisi par un responsable dans Réglages.
// La tablette (tablette.js, startSosTelephone) envoie un SMS aux 5 premiers proches qui ont un portable enregistré,
// puis les appelle un par un (Tanguy, 22/12 : SMS et appels aux 5 premiers seulement). Par défaut : les responsables d'abord, puis l'ordre de « Qui voulez-vous appeler ? » (ceux mis
// en tête, le créateur, puis les prénoms par ordre alphabétique : Sync.trierProches). Un proche absent de sosOrdre
// (arrivé après, numéro ajouté après) est appelé après ceux de la liste, dans l'ordre par défaut. Rien d'enregistré
// (« Revenir à l'ordre par défaut ») : le champ est effacé. firestore.rules (sosOrdreOk) borne la liste.
const SOS_ORDRE_PAUSE_MS = 450; // après un ↑/↓, les flèches ignorent un 2e appui (double appui, doigt qui insiste)
const alphaFr = new Intl.Collator('fr', { sensitivity: 'base' });
const enTeteMs = (m) => (m.enTete && typeof m.enTete.toMillis === 'function' ? m.enTete.toMillis() : 0);
// Celui qui paie (families/{fid}.payeurUid, écrit par le serveur) : protégé comme le créateur tant que l'abonnement
// court (mêmes règles que firestore.rules, payeurProtege).
const payeurProtege = (uid) => !!uid && session?.family?.payeurUid === uid
  && ['actif', 'impaye', 'suspendu'].includes(session.family.abonnement?.statut);
const estResponsable = (uid) => !!session?.family && (session.family.createdBy === uid || (session.family.admins || []).includes(uid));

// Les proches que la tablette appelle au SOS : pas une tablette, pas une demande en attente, un portable 06/07.
const prochesAppelables = () => allMembers.filter((m) => m.role !== 'tablette' && (!m.status || m.status === 'active') && telPropre(m.telephone));

function ordreSosDefaut(proches) {
  const createur = session?.family?.createdBy;
  const tries = [...proches].sort((a, b) => {
    const ta = enTeteMs(a);
    const tb = enTeteMs(b);
    if ((ta > 0) !== (tb > 0)) return ta > 0 ? -1 : 1;
    if (ta > 0 && ta !== tb) return ta - tb;
    if ((a.id === createur) !== (b.id === createur)) return a.id === createur ? -1 : 1;
    return alphaFr.compare(a.name || '', b.name || '');
  });
  // Tri stable : les responsables d'abord, chacun gardant sa place (comme phonePeople sur la tablette).
  return tries.sort((a, b) => Number(estResponsable(b.id)) - Number(estResponsable(a.id)));
}

// L'ordre suivi par la tablette : celui choisi, puis les autres dans l'ordre par défaut.
function ordreSos(proches, choisi = session?.family?.sosOrdre) {
  const defaut = ordreSosDefaut(proches);
  if (!Array.isArray(choisi)) return defaut;
  const parUid = new Map(proches.map((m) => [m.id, m]));
  const tete = [...new Set(choisi)].map((uid) => parUid.get(uid)).filter(Boolean);
  return [...tete, ...defaut.filter((m) => !tete.includes(m))];
}

function renderSosOrdre() {
  const carte = $('sos-ordre-card');
  if (!carte || !session?.family) return;
  carte.hidden = !amFamilyAdmin();
  if (carte.hidden) return;
  const proches = ordreSos(prochesAppelables());
  const val = $('sos-ordre-value');
  const actif = !!optionsActuelles().sos;
  if (!proches.length) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = 'Personne n\'a encore de numéro de portable enregistré : chacun l\'ajoute dans Réglages, « Mon profil ».';
    val.replaceChildren(p);
    return;
  }
  // Replié, une seule information : « SOS activé » ou « SOS désactivé » (Tanguy, 18/12 : la liste des proches est de
  // trop ici). L'ordre d'appel et qui est hors des 5 premiers se voient en dépliant.
  const etat = document.createElement('p');
  etat.className = 'sos-etat';
  etat.textContent = actif ? 'SOS activé' : 'SOS désactivé';
  val.replaceChildren(etat);
}

// SMS et appels du SOS : les 5 premiers de l'ordre seulement (Tanguy, 22/12 ; tablette.js SOS_APPELS_MAX). Les suivants
// ne sont prévenus que par l'appli, si aucun des 5 n'a répondu (Tanguy, 23/12 : dernier recours gardé).
const SOS_APPELS_MAX = 5;
let sosDepart = false; // le bouton SOS à l'ouverture de la fenêtre
let sosOrdreEdit = []; // uids dans l'ordre affiché pendant la modification
let sosOrdreDefautDemande = false;
let sosOrdreTouche = false; // une flèche a été touchée depuis l'ouverture
let sosOrdreDernierAppui = 0;
let sosOrdreBouge = null; // uid du proche qui vient de changer de place (mis en valeur)

const FLECHE_MONTER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';

// Au plus 5 lignes à la fois (Tanguy, 31/12) : la liste défile dans son cadre, la ligne d'après dépasse à moitié pour
// le montrer. Sur un petit écran, une ou deux lignes de moins, pour que « Enregistrer » reste à l'écran. Au bout de la
// liste, le doigt continue de faire défiler la fenêtre (rien ne reste bloqué).
const SOS_LIGNES_VUES = 5;
const SOS_LIGNES_MIN = 3;
function cadrerSosOrdre() {
  const liste = $('sos-ordre-liste');
  liste.style.maxHeight = '';
  liste.classList.remove('defile');
  liste.removeAttribute('tabindex');
  const boite = liste.closest('.dialog');
  const lignes = liste.children;
  if (!boite || !liste.offsetHeight || lignes.length <= SOS_LIGNES_MIN + 1) return;
  liste.classList.add('defile');
  const jusqua = (n) => lignes[n].offsetTop + Math.round(lignes[n].offsetHeight / 2);
  const fond = boite.parentElement;
  const style = getComputedStyle(fond);
  const place = fond.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - (boite.scrollHeight - liste.offsetHeight);
  let n = SOS_LIGNES_VUES;
  if (lignes.length <= n) {
    if (liste.scrollHeight <= place) { liste.classList.remove('defile'); return; }
    n = lignes.length - 1;
  }
  while (n > SOS_LIGNES_MIN && jusqua(n) > place) n -= 1;
  liste.style.maxHeight = `${jusqua(n)}px`;
  liste.tabIndex = 0; // au clavier, les flèches font défiler
}
addEventListener('resize', () => { if (fenetresReglage.has($('sos-ordre-card'))) cadrerSosOrdre(); });

function dessinerSosOrdre(focus) {
  const parUid = new Map(prochesAppelables().map((m) => [m.id, m]));
  sosOrdreEdit = sosOrdreEdit.filter((uid) => parUid.has(uid));
  const liste = $('sos-ordre-liste');
  const glisser = glisserDebut(liste);
  const defile = liste.scrollTop;
  liste.replaceChildren(...sosOrdreEdit.map((uid, i) => {
    const m = parUid.get(uid);
    const li = document.createElement('li');
    li.className = `sos-ordre-ligne${uid === sosOrdreBouge ? ' vient-de-bouger' : ''}`;
    li.dataset.uid = uid;
    const rang = document.createElement('span');
    rang.className = 'sos-ordre-rang';
    rang.textContent = String(i + 1);
    const nom = document.createElement('span');
    nom.className = 'sos-ordre-nom';
    const prenom = document.createElement('span');
    prenom.className = 'sos-ordre-prenom';
    prenom.textContent = m.name || 'Proche';
    nom.append(prenom);
    // Deux proches au même prénom (Tanguy, 27/11) : la photo les distingue ; le numéro aussi, en gris.
    const tete = m.face ? avatar(m.face) : document.createElement('span');
    tete.classList.add('sos-ordre-tete');
    if (!m.face) { tete.textContent = (m.name || '?').trim().charAt(0).toUpperCase(); tete.setAttribute('aria-hidden', 'true'); }
    const memeNom = (x) => (x.name || '').trim().toLocaleLowerCase('fr') === (m.name || '').trim().toLocaleLowerCase('fr');
    const tel = telPropre(m.telephone);
    if (tel && [...parUid.values()].filter(memeNom).length > 1) {
      const fin = document.createElement('span');
      fin.className = 'sos-ordre-role';
      fin.textContent = tel;
      nom.append(fin);
    }
    if (i === 0 && sosOrdreEdit.length > 1) {
      const premier = document.createElement('span');
      premier.className = 'sos-ordre-premier';
      premier.textContent = 'En premier';
      nom.append(premier);
    }
    if (i >= SOS_APPELS_MAX) {
      const apres = document.createElement('span');
      apres.className = 'sos-ordre-apres';
      apres.textContent = 'Dernier recours';
      nom.append(apres);
    }
    li.append(rang, tete, nom);
    // Une seule flèche, pour faire monter (Tanguy, 29/12 : beaucoup de flèches) ; le premier n'en a pas.
    if (i > 0) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sos-ordre-btn monter';
      b.innerHTML = FLECHE_MONTER;
      b.setAttribute('aria-label', `Faire monter ${m.name || 'ce proche'}`);
      b.addEventListener('click', () => monterSos(uid));
      li.append(b);
    }
    return li;
  }));
  cadrerSosOrdre();
  const ligne = focus ? liste.querySelector(`li[data-uid="${CSS.escape(focus)}"]`) : null;
  liste.scrollTop = ligne ? defile : 0;
  // La ligne qui monte reste entière dans le cadre, avec celle du dessus : on voit derrière qui elle est passée.
  if (ligne) {
    const haut = (ligne.previousElementSibling || ligne).offsetTop;
    if (haut < liste.scrollTop) liste.scrollTop = haut;
  }
  glisser();
  if (focus) {
    // Arrivé en premier, il n'a plus de flèche : la ligne elle-même garde le repère (lecteur d'écran, clavier).
    const cible = ligne?.querySelector('.monter') || ligne;
    if (cible === ligne && ligne) ligne.tabIndex = -1;
    cible?.focus({ preventScroll: true });
  }
}

function monterSos(uid) {
  // Double appui : la ligne a déjà bougé, le 2e appui tomberait sur le proche d'à côté. Ignoré.
  if (Date.now() - sosOrdreDernierAppui < SOS_ORDRE_PAUSE_MS) return;
  const i = sosOrdreEdit.indexOf(uid);
  const j = i - 1;
  if (j < 0) return;
  sosOrdreDernierAppui = Date.now();
  [sosOrdreEdit[i], sosOrdreEdit[j]] = [sosOrdreEdit[j], sosOrdreEdit[i]];
  sosOrdreDefautDemande = false;
  sosOrdreTouche = true;
  sosOrdreBouge = uid;
  dessinerSosOrdre(uid);
  const m = allMembers.find((x) => x.id === uid);
  $('sos-ordre-annonce').textContent = `${m?.name || 'Ce proche'} passe en n° ${j + 1}`;
}

$('sos-ordre-defaut').addEventListener('click', () => {
  sosOrdreEdit = ordreSosDefaut(prochesAppelables()).map((m) => m.id);
  sosOrdreDefautDemande = true;
  sosOrdreBouge = null;
  dessinerSosOrdre();
  $('sos-ordre-annonce').textContent = 'Ordre par défaut remis';
});

// Sous « Qui la tablette appelle en premier » : bouton SOS coupé (enregistré, ou à l'instant dans la fenêtre), on ne
// raconte plus ce que fait un SOS ; l'ordre sert toujours à « Appeler ».
function majTexteSos() {
  const box = surBox(session.family.abonnement);
  const actif = fenetresReglage.has($('sos-ordre-card')) ? $('opt-sos').checked : !!optionsActuelles().sos;
  $('sos-ordre-aide').textContent = actif ? textesSos(box).ordre : '« Appeler » suit cet ordre sur la tablette.';
  $('sos-ordre-fin').hidden = box || !actif; // box : les proches sont déjà tous appelés en même temps
}
$('opt-sos').addEventListener('change', () => { majTexteSos(); cadrerSosOrdre(); });

SETTINGS['sos-ordre-card'] = {
  // L'ordre en cours de modification n'est pas dans un champ : il compte aussi pour « quelque chose a changé ».
  etat: () => sosOrdreEdit.join(','),
  fill() {
    const proches = prochesAppelables();
    sosDepart = !!optionsActuelles().sos;
    $('opt-sos').checked = sosDepart;
    sosOrdreEdit = ordreSos(proches).map((m) => m.id);
    sosOrdreTouche = false;
    sosOrdreDefautDemande = false;
    sosOrdreBouge = null;
    sosOrdreDernierAppui = 0;
    $('sos-ordre-annonce').textContent = '';
    const sans = allMembers.filter((m) => m.role !== 'tablette' && (!m.status || m.status === 'active') && !telPropre(m.telephone));
    $('sos-ordre-sans').hidden = !sans.length;
    $('sos-ordre-sans').textContent = sans.length
      ? `Sans numéro de portable, pas appelé${sans.length > 1 ? 's' : ''} par la tablette : ${sans.map((m) => m.name || 'Proche').join(', ')}. Chacun ajoute son numéro dans Réglages, « Mon profil ».`
      : '';
    $('sos-ordre-defaut').hidden = proches.length < 2;
    majTexteSos();
    dessinerSosOrdre();
  },
  ouvert: cadrerSosOrdre,
  async save() {
    // L'ordre n'est écrit que s'il a été touché : ouvrir la ligne pour couper ou remettre le bouton ne fige pas l'ordre
    // par défaut. Le bouton non plus : un autre responsable a pu le changer pendant que la fenêtre était ouverte.
    const { fid } = session;
    const sos = $('opt-sos').checked;
    const ordre = sosOrdreDefautDemande ? { sosOrdre: deleteField() } : sosOrdreTouche ? { sosOrdre: [...sosOrdreEdit] } : null;
    if (sos !== sosDepart) {
      // Les deux à la fois : deux écritures, comme la ville et la météo (les règles refusent les deux dans la même).
      if (ordre) await ecrireReglage(updateDoc(doc(db, 'families', fid), { ...champsOptions({ sos }), rev: increment(1) }));
      else await saveOptions({ sos }, sos ? 'SOS famille activé sur la tablette' : 'SOS famille enlevé de la tablette');
    }
    if (ordre) await saveFamily(ordre, sosOrdreDefautDemande ? 'Ordre par défaut envoyé à la tablette' : 'Ordre d\'appel envoyé à la tablette', null, fid);
    return true;
  },
};

// Volumes : families/{fid}.volume (vidéos, messages lus), volumeSonnerie (appels qui arrivent)
// et volumeAppel (voix du proche en visio et au téléphone, au plus fort si absent), de 10 à 100.
const volumeActuel = () => (Number.isInteger(session.family.volume) ? session.family.volume : 80);
const sonnerieActuelle = () => (Number.isInteger(session.family.volumeSonnerie) ? session.family.volumeSonnerie : 100);
const appelActuel = () => (Number.isInteger(session.family.volumeAppel) ? session.family.volumeAppel : 100);

function renderVolume() {
  $('volume-text').textContent = `Sonnerie\u00a0${sonnerieActuelle()} · Vidéos\u00a0${volumeActuel()} · Appels\u00a0${appelActuel()}`;
}

// Pas encore de tablette dans la famille (elle est en route) : rien ne peut sonner. Les boutons sont grisés, avec une
// ligne qui dit pourquoi, au lieu d'un message après coup (Tanguy, 09/12).
function majEcouter() {
  const sans = !tabletMembers.length;
  // Les sonneries s'écoutent sur le téléphone (09/12) : seuls les essais de volume attendent la tablette.
  document.querySelectorAll('.volume-essai').forEach((b) => { b.disabled = sans; });
  document.querySelectorAll('.ecouter-plus-tard').forEach((p) => { p.hidden = !sans; });
  $('volumes-ou').hidden = sans; // une seule des deux phrases
}
// L'essai d'un volume (Tanguy, 29/12 : « il y a un décalage », « il y a pas de stop », puis « on est dans une fenêtre
// qui ouvre une fenêtre ») : tout se passe sur la ligne du volume. Le bouton « Faire sonner » devient « Arrêter », et le
// petit texte de la ligne dit ce que la tablette fait vraiment : « On attend la tablette… », puis « La tablette sonne »
// quand elle répond que le son a commencé, puis la fin. Glisser une barre ne fait rien sonner (Tanguy, 19/11).
// La tablette répond sur l'ordre : 'running' quand le son commence, puis 'done' + result 'fini' ; ou 'failed' +
// 'occupee', 'ancienne', 'son' (appels.js de la tablette).
// « Arrêter » ou la fenêtre fermée : l'ordre est effacé, la tablette se tait. Sans réponse en 15 s, il est effacé aussi :
// rien ne sonnera plus tard, à l'improviste.
// Tablette d'avant (APK sans cette réponse) : elle écrit 'done' sans result au moment où le son commence, ne dit pas quand
// il finit et ne sait pas se taire : « La tablette sonne » le temps du son, bouton grisé.
const ESSAI_ANCIEN_MS = { sonnerie: 3000, voix: 4500, appel: 4500 };
const ESSAI_SILENCE_MS = 40_000; // plus de nouvelles d'elle après le début du son
const ESSAIS_RATES = {
  occupee: 'La tablette est en appel. Réessayez juste après.',
  ancienne: 'Demande arrivée trop tard. Réessayez.',
  son: 'Le son n\'a pas pu être joué. Réessayez.',
  appel: 'Essai arrêté : un appel arrive sur la tablette.',
  remplace: 'Essai arrêté : un autre proche essaie le son.',
};
let essaiEnCours = null; // arrête l'essai qui passe (un seul à la fois)
const arreterEssai = () => essaiEnCours?.();
function brancherEssai(ligne) {
  const b = ligne.querySelector('.volume-essai');
  const barre = ligne.querySelector('input');
  const aide = ligne.querySelector('.volume-aide');
  const { essai: quoi } = b.dataset;
  const mot = b.querySelector('span').textContent;
  const nomBouton = b.getAttribute('aria-label');
  const base = aide.textContent;
  aide.dataset.base = base;
  const sonne = quoi === 'sonnerie';
  const verbe = sonne ? 'sonne' : 'parle';
  let enCours = false;
  let depuis = 0;
  let volume = 0;
  let tour = 0;
  let stop = null;
  let garde = null;
  const dire = (texte, attente = false) => {
    aide.textContent = texte || base;
    aide.classList.toggle('dit', !!texte);
    aide.classList.toggle('attente', attente);
  };
  const montrer = (oui) => {
    enCours = oui;
    b.classList.toggle('en-cours', oui);
    b.disabled = !tabletMembers.length;
    b.querySelector('span').textContent = oui ? 'Arrêter' : mot;
    b.querySelector('use').setAttribute('href', oui ? '#i-stop' : '#i-play');
    b.setAttribute('aria-label', oui ? 'Arrêter le son sur la tablette' : nomBouton);
  };
  // L'essai est terminé, quelle qu'en soit la raison : la tablette se tait, plus rien n'attend.
  const finir = (texte = '') => {
    tour += 1;
    clearTimeout(garde);
    stop?.();
    stop = null;
    essaiEnCours = null;
    montrer(false);
    dire(texte);
  };
  async function lancer() {
    arreterEssai();
    // Ce qui était dit sur une autre ligne ne reste pas affiché.
    ligne.parentElement.querySelectorAll('.volume-aide.dit').forEach((a) => { a.textContent = a.dataset.base; a.classList.remove('dit'); });
    if (horsReseau()) { dire('Pas de réseau sur ce téléphone.'); return; }
    // Hors ligne (09/12) : on le dit avant, sans rien demander à la tablette.
    if (!membresDuCache && !tabletteEnLigne()) { dire('La tablette est hors ligne.'); return; }
    tour += 1;
    const moi = tour;
    const ici = () => moi === tour;
    volume = Number(barre.value);
    depuis = performance.now();
    essaiEnCours = finir;
    montrer(true);
    dire('On attend la tablette…', true);
    const extra = { quoi, volume };
    if (!sonne) extra.parle = `Bonjour ${session.family.name}, c'est ${session.member.name}. Vous m'entendez bien ?`.slice(0, 200);
    const r = await ordreTablette('son', {
      extra,
      page: true,
      arret: (s) => { if (ici()) stop = s; else s(true); },
      suite: (cmd) => {
        if (!ici()) return;
        clearTimeout(garde);
        if (cmd.state === 'running') {
          dire(`La tablette ${verbe} à ${volume} %.`);
          garde = setTimeout(() => finir('La tablette ne répond plus.'), ESSAI_SILENCE_MS);
          return;
        }
        stop = null; // elle a fini : plus rien à lui demander
        if (cmd.state === 'done' && !cmd.result) {
          dire(`La tablette ${verbe} à ${volume} %.`);
          b.disabled = true;
          garde = setTimeout(() => finir(`Fini. C'était à ${volume} %.`), ESSAI_ANCIEN_MS[quoi]);
          return;
        }
        finir(ESSAIS_RATES[cmd.result] || (cmd.state === 'failed' ? ESSAIS_RATES.son : `Fini. C'était à ${volume} %.`));
      },
    });
    if (!ici()) return;
    if (r.etat === 'pas-partie') finir('La demande n\'est pas partie. Vérifiez la connexion de ce téléphone.');
    else if (r.etat === 'muette') finir('La tablette ne répond pas. Réessayez.');
    else if (r.etat === 'sans-tablette') finir('Aucune tablette n\'est reliée à cette famille.');
  }
  b.addEventListener('click', () => {
    if (!enCours) { lancer(); return; }
    if (performance.now() - depuis < 600) return; // le 2e toucher d'un double appui n'arrête pas ce qu'il vient de lancer
    finir(horsReseau() ? 'Pas de réseau : la tablette va se taire d\'elle-même.' : `Arrêté. C'était à ${volume} %.`);
  });
  const val = ligne.querySelector('.setup-son-val'); // pas de chiffre dans le guide
  const chiffre = () => { if (val) val.textContent = `${barre.value} %`; };
  barre.addEventListener('input', () => { chiffre(); if (!enCours) dire(''); });
  chiffre();
}
// Les trois volumes, dans la fenêtre de Réglages et dans le guide « Réglons la tablette » : mêmes textes, mêmes essais.
// prefixe : devant les id (les deux ne sont jamais à l'écran ensemble, mais un id reste unique).
// changes() : seulement les volumes touchés, prêts à enregistrer.
function lignesVolumes(dans, prefixe = '') {
  const depart = { volumeSonnerie: sonnerieActuelle(), volume: volumeActuel(), volumeAppel: appelActuel() };
  const champs = { sonnerie: 'volumeSonnerie', voix: 'volume', appel: 'volumeAppel' };
  const copie = $('volumes-lignes').content.cloneNode(true);
  if (prefixe) copie.querySelectorAll('[id]').forEach((e) => { e.id = `${prefixe}${e.id}`; });
  const barres = {};
  const lignes = [...copie.querySelectorAll('.setup-son-ligne')];
  dans.append(copie);
  for (const ligne of lignes) {
    const champ = champs[ligne.querySelector('.volume-essai').dataset.essai];
    barres[champ] = ligne.querySelector('input');
    barres[champ].value = String(depart[champ]);
    brancherEssai(ligne);
  }
  return { changes: () => Object.fromEntries(Object.entries(barres).map(([c, e]) => [c, Number(e.value)]).filter(([c, v]) => v !== depart[c])) };
}
let volumesOuverts = null;
SETTINGS['volume-card'] = {
  fondInerte: true, // une barre lâchée à côté de la fenêtre ne la ferme pas
  fill() {
    $('volumes-ou').textContent = `Les essais s'entendent chez ${session.family.name}.`;
    $('volumes').replaceChildren();
    volumesOuverts = lignesVolumes($('volumes'));
    majEcouter();
  },
  ferme: () => arreterEssai(), // la tablette se tait
  async save() {
    arreterEssai();
    const changes = volumesOuverts.changes();
    if (Object.keys(changes).length) await saveFamily(changes, 'Volumes enregistrés', $('volume-card'));
    return true;
  },
};

// Sonnerie d'appel (Tanguy, 23/11) : families/{fid}.sonAppel, choisie par un responsable parmi les sons embarqués
// dans la tablette. Rien à régler sur la tablette elle-même. Absent ou inconnu = « Défaut » (valeur `tablette`).
// 14/12 (Tanguy) : Défaut n'est plus la sonnerie du système (elle dépendait de la marque de la tablette) mais
// Ring_Synth_04 d'Android (Apache 2.0), rangée dans l'appli et l'APK, qui s'écoute ici comme les autres.
// Nouvelles « Classique » (synthèse Papote) et « Titania » (Android, Apache 2.0). Carillon d'horloge retiré (une
// famille qui l'avait choisi entend Défaut). Le son des envois
// (photo, message, rappel) est figé : le ding-dong, plus de choix (sonArrivee n'est plus écrit, la tablette l'ignore).
// « Écouter » joue le son SUR CE TÉLÉPHONE (Tanguy, 09/12), jamais sur la tablette : seuls les essais de volume
// (carte Volumes) font sonner la tablette. Le son passe deux fois puis s'arrête (Tanguy, 14/12). Un seul son à la
// fois : en lancer un autre, retoucher le bouton (« Arrêter »), fermer la carte, quitter l'écran ou l'appli coupe
// le son. Chaque son a son bouton « Écouter ».
const SONS_APPEL = [
  { id: 'tablette', nom: 'Défaut', aide: 'La sonnerie habituelle', fichier: 'sons/sonnerie_defaut.mp3' },
  { id: 'autrefois', nom: 'Téléphone d\'autrefois', aide: 'Sonnerie à cloches, comme avant', fichier: 'sons/sonnerie_autrefois.mp3' },
  { id: 'classique', nom: 'Classique', aide: 'Quelques notes douces et claires', fichier: 'sons/sonnerie_classique.mp3' },
  { id: 'titania', nom: 'Titania', aide: 'Une mélodie douce', fichier: 'sons/sonnerie_titania.mp3' },
];
const ECOUTES = 2; // « Écouter » : le son passe deux fois, puis s'arrête
const sonChoisi = () => {
  const v = session.family?.sonAppel;
  return SONS_APPEL.some((x) => x.id === v) ? v : SONS_APPEL[0].id;
};
const nomSon = (id) => SONS_APPEL.find((x) => x.id === id)?.nom || SONS_APPEL[0].nom;
function renderSons() {
  $('sons-value').textContent = nomSon(sonChoisi());
}
let ecoute = null; // { audio, bouton, veille } : le son qui joue sur ce téléphone
function arreterEcoute() {
  if (!ecoute) return;
  const { audio, bouton, veille } = ecoute;
  ecoute = null;
  clearInterval(veille);
  try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { /* déjà arrêté */ }
  bouton.classList.remove('en-cours');
  bouton.removeAttribute('aria-pressed');
  icoEcoute(bouton, false);
  motEcoute(bouton, '');
}
// Un petit bouton rond (Tanguy, 30/12 : quatre gros « Écouter », c'était chargé) : ▶, puis ■ pendant le son.
function icoEcoute(bouton, joue) {
  bouton.innerHTML = `<svg aria-hidden="true"><use href="#i-${joue ? 'stop' : 'play'}"/></svg>`;
  bouton.setAttribute('aria-label', `${joue ? 'Arrêter' : 'Écouter sur ce téléphone'} : ${bouton.dataset.nom}`);
}
// Un mot sous le nom du son, à la place de son petit texte (Tanguy, 29/12). Une page web ne peut pas lire le volume du
// téléphone : pendant l'écoute, elle rappelle seulement de le monter.
const MONTER_LE_SON = 'Vous n\'entendez rien ? Montez le son de votre téléphone.';
function motEcoute(bouton, texte) {
  const ligne = bouton.closest('.son-ligne');
  const mot = ligne?.querySelector('.son-mot');
  if (!mot || mot.textContent === texte) return;
  hauteurDouce(ligne, () => {
    mot.textContent = texte;
    mot.hidden = !texte;
    ligne.querySelector('.son-aide').hidden = !!texte;
  });
}
function ecouterSon(bouton, fichier) {
  const memeBouton = ecoute?.bouton === bouton;
  arreterEcoute(); // un seul son à la fois
  document.querySelectorAll('.son-essai').forEach((b) => motEcoute(b, '')); // l'échec d'avant s'efface
  if (memeBouton) return; // « Arrêter »
  const audio = new Audio(fichier);
  const veille = setInterval(() => { if (!bouton.offsetParent) arreterEcoute(); }, 250); // carte fermée, écran quitté
  ecoute = { audio, bouton, veille };
  bouton.classList.add('en-cours');
  bouton.setAttribute('aria-pressed', 'true');
  icoEcoute(bouton, true);
  motEcoute(bouton, MONTER_LE_SON);
  let passes = 1;
  const fini = () => {
    if (ecoute?.audio !== audio) return;
    if (passes >= ECOUTES) { arreterEcoute(); return; }
    passes += 1;
    audio.currentTime = 0;
    audio.play().catch((err) => { if (err?.name !== 'AbortError') rate(); });
  };
  audio.addEventListener('ended', fini);
  const rate = () => {
    if (ecoute?.audio !== audio) return;
    arreterEcoute();
    motEcoute(bouton, 'Le son n\'a pas pu être joué. Vérifiez la connexion internet, puis réessayez.');
  };
  audio.addEventListener('error', rate);
  audio.play().catch((err) => { if (err?.name !== 'AbortError') rate(); });
}
// Appli mise de côté ou téléphone verrouillé : le son se tait.
document.addEventListener('visibilitychange', () => { if (document.hidden) arreterEcoute(); });
window.addEventListener('pagehide', arreterEcoute);
$('sons-appel').replaceChildren(...SONS_APPEL.map((x) => {
  const ligne = document.createElement('div');
  ligne.className = 'son-ligne';
  const label = document.createElement('label');
  label.className = 'choix-rond';
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'son-appel';
  radio.value = x.id;
  const texte = document.createElement('span');
  texte.className = 'son-texte';
  const nom = document.createElement('strong');
  nom.textContent = x.nom;
  const aide = document.createElement('span');
  aide.className = 'muted small son-aide';
  aide.textContent = x.aide;
  const mot = document.createElement('span');
  mot.className = 'small son-mot';
  mot.setAttribute('role', 'status');
  mot.hidden = true;
  texte.append(nom, aide, mot);
  label.append(radio, texte);
  // Écouter le son n'est pas le choisir (Tanguy, 09/12 : « choisir ou écouter ») : la coche ne bouge pas.
  if (!x.fichier) { ligne.append(label); return ligne; }
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'son-essai';
  b.dataset.nom = x.nom;
  icoEcoute(b, false);
  b.addEventListener('click', () => ecouterSon(b, x.fichier));
  ligne.append(label, b);
  return ligne;
}));
let sonDepart = '';
SETTINGS['sons-card'] = {
  ferme: () => arreterEcoute(),
  fill() {
    const id = sonChoisi();
    sonDepart = id;
    document.querySelectorAll('.son-essai').forEach((b) => motEcoute(b, ''));
    document.querySelectorAll('#sons-appel input').forEach((r) => { r.checked = r.value === id; });
  },
  async save() {
    arreterEcoute(); // le son se tait dès « Enregistrer »
    const sonAppel = document.querySelector('#sons-appel input:checked')?.value || SONS_APPEL[0].id;
    if (sonAppel === sonDepart || sonAppel === sonChoisi()) { direFait('Sonnerie enregistrée', $('sons-card')); return true; }
    await saveFamily({ sonAppel }, 'Sonnerie enregistrée', $('sons-card'));
    return true;
  },
};

// Ville de la météo : families/{fid}.meteoVille = { nom, lat, lon }. Posée à la commande (ville de l'adresse de
// livraison), changée ici par un responsable ; la tablette publie la sienne sur sa fiche, celle de la famille l'emporte.
// Un seul champ, « Ville ou code postal » (Tanguy, 09/12), qui montre la ville en place : on tape un nom ou un code
// postal (toutes ses communes), et on touche la ville dans la liste (villes.js, comme sur la page de commande).
const villeMeteo = () => session.family?.meteoVille || tabletMembers.map((m) => m.meteoVille).find(Boolean) || null;
let meteoDepart = { ville: '', affichee: true }; // à l'ouverture de la fenêtre
let villeChoisie = null; // la ville touchée dans la liste, pas encore enregistrée
let rechercheVille = 0;

function renderMeteo() {
  const famille = session.family.meteoVille;
  const tablette = tabletMembers.map((m) => m.meteoVille).find(Boolean);
  const ville = famille?.nom
    || (tablette?.nom ? `${tablette.nom} (choisie sur la tablette)` : 'Ville pas encore choisie');
  $('meteo-current').textContent = optionsActuelles().meteo === false ? `Enlevée de l'accueil · ${ville}` : ville;
}

function montrerVilles(villes) {
  const liste = $('meteo-villes');
  liste.replaceChildren(...villes.map((v) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ville-choix';
    const nom = document.createElement('strong');
    nom.textContent = v.nom;
    const detail = document.createElement('span');
    detail.textContent = detailVille(v);
    b.append(nom, detail);
    b.addEventListener('click', () => {
      rechercheVille += 1;
      villeChoisie = v;
      $('meteo-ville').value = v.nom;
      $('meteo-ville').blur(); // le clavier se range, « Enregistrer » revient sous les yeux
      $('meteo-error').hidden = true;
      liste.hidden = true;
      // Le nom entier dessous : un nom long est coupé dans le champ.
      $('meteo-choisie').textContent = [v.nom, detailVille(v)].filter(Boolean).join(' · ');
      $('meteo-choisie').hidden = false;
    });
    return b;
  }));
  liste.hidden = !villes.length;
}

$('meteo-ville').addEventListener('input', () => {
  // Code postal collé avec une espace (« 07 200 », 5e passe clavier) : les 5 chiffres, pour que la recherche le reconnaisse.
  if (/^\s*\d{2}\s\d{3}\s*$/.test($('meteo-ville').value)) $('meteo-ville').value = $('meteo-ville').value.replace(/\s/g, '');
  villeChoisie = null;
  $('meteo-choisie').hidden = true;
  $('meteo-error').hidden = true;
  const texte = $('meteo-ville').value;
  const ici = ++rechercheVille;
  if (!sorteDeRecherche(texte)) { $('meteo-villes').hidden = true; return; }
  setTimeout(async () => {
    if (ici !== rechercheVille) return;
    let villes;
    try {
      villes = await chercherVilles(texte);
    } catch (err) {
      console.warn('Recherche de ville impossible', err);
      if (ici === rechercheVille) { $('meteo-villes').hidden = true; showError($('meteo-error'), 'La recherche n\'a pas abouti. Vérifiez la connexion internet.');
        $('meteo-error').append(boutonReessayer(() => $('meteo-ville').dispatchEvent(new Event('input')))); }
      return;
    }
    // Une réponse en retard ne remplace jamais la liste d'une recherche plus récente.
    if (ici !== rechercheVille) return;
    montrerVilles(villes || []);
    if (villes && !villes.length) showError($('meteo-error'), 'Aucune ville trouvée. Vérifiez l\'orthographe, ou tapez son code postal.');
  }, 250);
});
// Code postal collé avec une espace ou la ville (« 07 200 », « Aubenas 07200 ») : seuls les 5 chiffres restent. Le champ
// n'a plus de longueur maximale, qui coupait le texte collé avant que l'appli le lise (« 07 20 », 5e passe clavier).
const cpDansTexte = (brut) => { const m = String(brut || '').match(/(?:^|\D)(\d{2})\s?(\d{3})(?!\d)/); return m ? m[1] + m[2] : String(brut || '').replace(/\D/g, '').slice(0, 5); };
$('retour-cp').addEventListener('input', () => { const c = cpDansTexte($('retour-cp').value); if (c !== $('retour-cp').value) $('retour-cp').value = c; });
// Le champ montre la ville en place : au toucher, elle est sélectionnée, ce qu'on tape la remplace.
$('meteo-ville').addEventListener('focus', () => { if (!villeChoisie && $('meteo-ville').value === (villeMeteo()?.nom || '')) $('meteo-ville').select(); });
SETTINGS['meteo-card'] = {
  fill() {
    meteoDepart = { ville: villeMeteo()?.nom || '', affichee: optionsActuelles().meteo !== false };
    $('opt-meteo').checked = meteoDepart.affichee;
    rechercheVille += 1;
    villeChoisie = null;
    $('meteo-ville').value = meteoDepart.ville;
    $('meteo-villes').hidden = true;
    $('meteo-choisie').hidden = true;
    $('meteo-error').hidden = true;
  },
  async save() {
    const enPlace = meteoDepart.ville;
    const texte = $('meteo-ville').value.trim();
    const meteo = $('opt-meteo').checked;
    const bascule = meteo !== meteoDepart.affichee;
    // Un nom tapé sans toucher la liste : on ne devine pas la ville (deux communes peuvent porter le même nom).
    // Champ vidé : pas « Enregistré » en gardant l'ancienne ville (sauf pour enlever la météo, où la ville ne compte pas).
    if (!villeChoisie && texte !== enPlace && (texte || meteo)) {
      showError($('meteo-error'), $('meteo-villes').hidden ? 'Tapez le nom de la ville ou son code postal, puis touchez-la dans la liste.' : 'Touchez la ville dans la liste.');
      return false;
    }
    const c = villeChoisie;
    const { fid } = session;
    // La place compte, pas seulement le nom : Saint-Denis (93) et Saint-Denis de La Réunion.
    const v = session.family.meteoVille;
    const nouvelle = !!c && (c.nom.slice(0, 80) !== v?.nom || c.lat !== v?.lat || c.lon !== v?.lon);
    // Seulement l'interrupteur touché (la ville en place n'a pas changé) : il part seul.
    if (!nouvelle) {
      if (bascule) await saveOptions({ meteo }, meteo ? 'Météo affichée sur l\'accueil' : 'Météo enlevée de l\'accueil');
      else if (enPlace) direFait(`Météo : ${enPlace}`);
      else { toast('Ville pas encore choisie'); return 'suite'; }
      return true;
    }
    // Nouvelle ville ET interrupteur touché : deux écritures. Les règles n'acceptent pas la ville et les options
    // dans la même (vu le 09/12 : « Le réglage n'a pas pu être enregistré » en remettant la météo avec une autre ville).
    if (bascule) await ecrireReglage(updateDoc(doc(db, 'families', fid), { ...champsOptions({ meteo }), rev: increment(1) }));
    await saveFamily({ meteoVille: { nom: c.nom.slice(0, 80), lat: c.lat, lon: c.lon } }, 'Ville envoyée à la tablette', null, fid);
    return true;
  },
};

// ---------- Supprimer la famille et toutes ses données ----------

// Suppression de la famille : sur demande au support, jamais en un bouton (c'est définitif pour tous).
$('btn-delete-family').addEventListener('click', () => {
  const sujet = `Suppression des données de la famille ${deOuD(session.family.name)}${session.family.name}`;
  const corps = `Bonjour,

Je souhaite supprimer la famille ${deOuD(session.family.name)}${session.family.name} et toutes ses données.

---
Code famille : ${session.family.code || session.fid}
Prénom : ${session.member.name}`;
  $('btn-delete-family').href = `mailto:contact@mapapote.fr?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
});

let responsableDe = null; // la famille dont j'étais responsable au dernier affichage
function applyFamily() {
  renderAbonnement();
  renderRemote();
  const admin = amFamilyAdmin();
  renderTabletOwnerNote();
  // Plus responsable pendant qu'un réglage de la tablette est ouvert : sa fenêtre se ferme et on dit pourquoi (01/01 ;
  // « Enregistrer » y répondait « Vérifiez la connexion de ce téléphone »).
  // Le Wi-Fi et les questions de ces réglages aussi, au moment où le rôle est retiré.
  const plusResponsable = !admin && responsableDe === session.fid;
  responsableDe = admin ? session.fid : null;
  if (!admin) {
    const ouverts = [...fenetresReglage.keys()].filter((c) => $('group-tablet').contains(c));
    ouverts.forEach(closeSetting);
    const questions = plusResponsable ? fermerFenetresTablette() : 0;
    const wifi = plusResponsable && !$('sheet-wifi').hidden;
    if (wifi) refermer('sheet');
    if (ouverts.length || questions || wifi) toast('Vous n\'êtes plus responsable : ce réglage n\'a pas changé.', 5000);
  }
  // Un responsable ne quitte pas sa famille (il pourrait ne plus jamais revenir).
  $('btn-leave').hidden = admin;
  majSupprimerCompte();
  $('my-name-value').textContent = session.member.name;
  renderGenre();
  $('sleep-card').hidden = !amFamilyAdmin();
  renderSleep();
  $('alerte-pas-vue-card').hidden = !amFamilyAdmin();
  renderAlertePasVue();
  // Sur la box, pas de carte SIM : cette qualité ne règle rien.
  $('qualite-visio-card').hidden = !amFamilyAdmin() || surBox(session.family?.abonnement);
  renderQualiteVisio();
  $('volume-card').hidden = !amFamilyAdmin();
  renderVolume();
  $('sons-card').hidden = !amFamilyAdmin();
  renderSons();
  renderOptions();
  majReglagesChoix();
  renderSosOrdre();
  $('meteo-card').hidden = !amFamilyAdmin();
  renderMeteo();
  $('delete-family-info').hidden = !amOwner();
  $('invite-email-card').hidden = !admin;
  if (!admin) $('invitations-carte').hidden = true;
  $('btn-new-code').hidden = !admin || !CHANGE_CODE_READY;
  if (admin && !stopInvitations) watchInvitations();
  else if (!admin && (stopInvitations || invitationsRecues)) watchInvitations(); // rôle retiré : liste oubliée, relue s'il revient
  if (!$('view-settings').hidden) renderSettings();
  // Pas encore de nom (famille préparée) : « Votre espace famille », « votre proche » en minuscules dans les
  // phrases, jamais « Pour Votre proche » ni « la tablette de Votre proche » (testeur, V7 du 17/11).
  const sansNom = !!session.family.nomAChoisir;
  const name = sansNom ? 'votre proche' : session.family.name;
  $('family-title').textContent = sansNom ? 'Votre espace famille' : `Pour ${name}`;
  // Plusieurs familles : le bouton « Pour … · Changer » et la liste prennent aussi le nouveau nom (famille
  // préparée nommée, nom changé dans les réglages) ; ils gardaient le nom lu à l'ouverture (« Votre proche »).
  const actuelle = myFamilies.find((f) => f.fid === session.fid);
  if (actuelle && !sansNom && name && actuelle.name !== name) {
    actuelle.name = name;
    renderFamilySwitch(session.fid);
  }
  // data-avant : le petit mot d'avant est écrit avec le nom, pour l'élision (« d'Essai T-004 », « qu'Anne »).
  const avant = { de: deOuD(name), que: queOuQu(name) };
  document.querySelectorAll('.grand-name').forEach((el) => {
    el.textContent = `${avant[el.dataset.avant] || ''}${name}`;
    el.classList.toggle('sans-coupure', name.length <= 17); // un nom court reste entier : « d'Essai / T-004 » aussi (29/12)
  });
  // En tête de phrase : « Mamie Emma vous appelle à ce numéro. » (« Votre proche » sans nom).
  document.querySelectorAll('.grand-name-maj').forEach((el) => { el.textContent = name[0].toUpperCase() + name.slice(1); });
  $('message-text').placeholder = name.length > 16 ? 'Écrire un message…' : `Écrire à ${name}…`; // nom long : coupé dans le champ
  $('family-name-card').hidden = !amFamilyAdmin();
  // Plus responsable : ses réponses seraient refusées. Décès déclaré ou abonnement arrêté entre-temps : « Mamie entend
  // bien ? » ne reste pas à l'écran (même règle qu'introAFaire).
  if (!amFamilyAdmin() || enDeuil() || !abonnementOk(session.family)) document.querySelector('.intro-back')?.papoteRetirer?.();
  $('family-name-value').textContent = sansNom ? 'Pas encore choisi' : name;
  if (allMembers.length) renderMembers(allMembers);
  renderPreparee();
  sosSuivre(); // « Je m'en occupe » d'un autre proche (sosPris) : la fenêtre SOS ouverte le dit tout de suite
}

// Famille préparée dès la commande (functions/famille-preparee.js) : le nom à donner, puis « tablette en route »
// tant qu'elle n'est pas entrée dans la famille.
let nomPour = null; // famille dont la carte du nom est remplie
function nomPret() { $('nom-prepare-btn').disabled = false; $('nom-prepare-btn').textContent = 'Enregistrer'; }
let nomAttendu = false; // famille ouverte sans nom : la première ouverture reprend dès qu'il arrive
function renderPreparee() {
  const fam = session?.family || {};
  if (fam.nomAChoisir) nomAttendu = true;
  else if (nomAttendu && session) {
    nomAttendu = false;
    if (!$('view-home').hidden) setTimeout(accueilPremiereFois, 0);
  }
  const nomADonner = !!fam.nomAChoisir && amFamilyAdmin();
  if ($('nom-prepare').hidden && nomADonner) $('nom-prepare-error').hidden = true;
  // Deux familles à nommer : le nom tapé pour l'une attendait dans la carte de l'autre, prêt à être enregistré (01/01).
  if (nomADonner && nomPour !== session.fid) {
    if (nomPour) { $('nom-prepare-input').value = ''; $('nom-prepare-error').hidden = true; nomPret(); }
    nomPour = session.fid;
  }
  $('nom-prepare').hidden = !nomADonner;
  // Seulement d'après les fiches du serveur (vrai essai du 05/12 : la carte s'affichait à l'ouverture de l'appli
  // de l'écran d'accueil, avant les fiches, alors que la tablette était dans la famille).
  const enRoute = tabletteEnRoute();
  // En réparation : la petite carte, l'accueil reste entier. Première tablette : l'accueil n'est que cette attente.
  const reparation = enRoute ? texteReparation(fam) : null;
  $('tablette-en-route').hidden = !reparation;
  $('tablette-en-route').textContent = reparation || '';
  renderAttente(enRoute && !reparation, fam, nomADonner);
  if (enRoute && !reparation) attenduePour = session.fid;
  else if (fam.abonnement?.statut === 'resilie') attenduePour = null; // commande annulée en route : plus rien à fêter
  else tabletteVientDArriver();
  majTexteSos();
  $('aide-sos').textContent = textesSos(surBox(fam.abonnement)).aide;
}
// Avant l'arrivée de la tablette (Tanguy, 29/12) : « je veux juste qu'elle puisse envoyer des photos ou inviter ».
// Restent aussi un problème de paiement, un envoi pas parti et une demande à accepter. La barre du bas ne change pas.
function avantArrivee() { return document.body.classList.contains('attente-tab'); }
// Le nom pas encore donné : sa carte prend la place de la scène, sans l'accueil entier dessous (« Messages », « Rappels »).
function renderAttente(oui, fam, nomADonner = false) {
  if (oui !== avantArrivee()) { document.body.classList.toggle('attente-tab', oui); majBadges(); }
  $('attente-tablette').hidden = !oui || nomADonner;
  // Réglages de la tablette : montrés en grisé, à régler dès son arrivée.
  $('rg-avant-arrivee').hidden = !oui;
  let apres = false;
  for (const e of $('group-tablet').children) { if (apres) e.inert = oui; if (e === $('rg-avant-arrivee')) apres = true; }
  if (!oui) return;
  const colis = fam.colis || {};
  const etape = session.selonCopie ? 'inconnue' : ATTENTE[colis.etape] ? colis.etape : 'en-route';
  const { titre, scene, etat } = ATTENTE[etape];
  // Un simple proche n'a ni la tablette ni la banque entre les mains : pas de geste à faire ni de paiement à lui dire.
  const phrase = (!amFamilyAdmin() && PHRASE_PROCHE[etape]) || ATTENTE[etape].phrase;
  const prenom = (session.member?.name || savedPrenom() || '').trim().split(' ')[0];
  if (titre) poserTitre($('attente-titre'), titre); else poserTitre($('attente-titre'), prenom ? `Bienvenue ${prenom}` : 'Bienvenue sur Papote', prenom || 'Papote');
  $('attente-phrase').textContent = typeof phrase === 'function' ? phrase(surBox(fam.abonnement)) : phrase;
  $('attente-phrase').hidden = !phrase;
  $('tablette-etat').textContent = etat;
  // « lien » : un autre site (Mondial Relay), vérifié juste ici ; tests/liens-onglet.test.js reconnaît ce nom.
  const lien = etape === 'en-route' && typeof colis.suivi === 'string' && /^https:\/\/www\.mondialrelay\.fr\//.test(colis.suivi) ? colis.suivi : null;
  $('attente-suivi').hidden = !lien;
  if (lien) $('attente-suivi').href = lien; else $('attente-suivi').removeAttribute('href');
  if (!lien && etape === 'en-route') { $('attente-phrase').textContent = 'Envoyez déjà vos photos.'; $('attente-phrase').hidden = false; }
  poserScene($('attente-tablette').querySelector('.pas-scene'), scene);
}
$('attente-photos').addEventListener('click', () => openAdd('photo'));
$('attente-inviter').addEventListener('click', () => openPage('invite'));
$('group-tablet').addEventListener('click', (e) => {
  if (e.target === $('group-tablet') && avantArrivee()) $('rg-avant-arrivee').animate?.([{ transform: 'none' }, { transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 260 });
});

// Où en est vraiment le colis (families/{fid}.colis, recopié par le serveur à chaque étape de la commande,
// functions/colis-famille.js). Avant le 09/12 la carte disait toujours « La tablette est en route », même pas encore
// partie ou déjà retirée au point relais. Famille d'avant (pas de champ) : la phrase d'avant.
const ATTENTE = {
  paiement: { phrase: 'La tablette partira dès que la banque aura confirmé, d\'ici quelques jours. Envoyez déjà vos photos.', scene: 'preparation', etat: 'Tablette en préparation' },
  preparation: { phrase: 'Nous préparons la tablette. Envoyez déjà vos photos.', scene: 'preparation', etat: 'Tablette en préparation' },
  'en-route': { titre: 'La tablette est en route', phrase: '', scene: 'route', etat: 'Tablette en route' },
  arrivee: { titre: 'La tablette est arrivée', phrase: (box) => gesteArrivee(box).replace(/^b/, 'B'), scene: 'boite', etat: 'Tablette à brancher' },
};
// Le serveur n'a pas encore répondu : rien sur la tablette, la copie du téléphone peut dater (règle du 05/12).
ATTENTE.inconnue = { phrase: 'Envoyez déjà vos photos.', scene: 'preparation', etat: 'Mise à jour…' };
const PHRASE_PROCHE = { paiement: ATTENTE.preparation.phrase, arrivee: 'Il reste à la brancher. Envoyez déjà vos photos.' };
// En réparation chez Papote, ou une autre part à sa place : le colis d'origine (fam.colis) ne parle plus de celle-ci.
function texteReparation(fam) {
  const e = Object.values(fam.chezPapote || {}).find((x) => x.motif === 'reparation' || x.motif === 'remplacement');
  if (!e) return null;
  if (e.renvoyeeLe) return `La tablette est en route. À son arrivée, ${gesteArrivee(surBox(fam.abonnement))}`;
  return e.motif === 'reparation' ? `La tablette ${deOuD(fam.name)}${fam.name} est chez Papote pour une réparation. Vos envois l'attendent.`
    : `Nous préparons une autre tablette pour ${fam.name}. Vos envois l'attendent.`;
}

$('nom-prepare').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('nom-prepare-btn');
  if (btn.disabled) return; // double appui : un seul appel
  const nom = $('nom-prepare-input').value.trim();
  $('nom-prepare-error').hidden = true;
  if (!nom) { showError($('nom-prepare-error'), 'Indiquez comment vous l\'appelez, par exemple « Mamie Emma ».'); return; }
  const refus = nomRefuse(nom);
  if (refus) { showError($('nom-prepare-error'), refus); $('nom-prepare-input').focus(); return; }
  btn.disabled = true;
  btn.textContent = 'Enregistrement…';
  const { fid } = session; // passé à une autre famille entre-temps : rien de celle-ci ne s'y dit
  try {
    await avantTropTard(nommerFamillePreparee(fid, nom)); // réseau muet : « Enregistrement… » tournait plus d'une minute
    if (session?.fid === fid) toast('Nom enregistré');
  } catch (err) {
    console.error(err);
    if (nomPour === fid) showError($('nom-prepare-error'), 'L\'enregistrement a échoué. Vérifiez la connexion internet et réessayez.');
  } finally {
    if (nomPour === fid) nomPret();
  }
});

let stopFamily = null;
function watchFamily() {
  stopFamily?.();
  stopFamily = ecouter(doc(db, 'families', session.fid), {}, (snap) => {
    if (!snap.exists()) return;
    // Le document tel qu'il est : un champ effacé par le serveur disparaît aussi ici (nomAChoisir effacé quand le
    // nom de la famille préparée est donné ; gardé par une fusion, « Comment appelez-vous la personne ? » restait).
    session.family = snap.data();
    suivreAnnonce(() => session?.family, () => session?.uid);
    applyFamily();
    majAnniversaireSoi(); // onglet Anniversaires : sa date, son nom, la carte pour les responsables
  }, (err) => {
    // Retiré de la famille : la lecture est refusée, l'écoute des membres s'occupe de la sortie.
    if (err?.code === 'permission-denied') console.warn('Famille illisible', err);
    // Copie locale effacée par une autre fenêtre (déconnexion, retrait d'une famille) : la base est fermée ici aussi.
    else if (/shutting down|already been terminated/i.test(err?.message || '')) repartirSiCompteChange(true);
    else console.error('Famille illisible', err);
  });
}

// ---------- Ajouter à l'écran d'accueil ----------

let installPrompt = null;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Vieux téléphones, 3e passe (10/12) : un iPhone d'avant iOS 16.4 (iPhone 6s, 7 et SE restés en iOS 15, iPhone 8 ou X
// pas mis à jour) ne reçoit aucune notification d'une appli web, même installée sur l'écran d'accueil. Avant, Réglages
// disait « installez Papote sur l'écran d'accueil »… à quelqu'un qui l'avait déjà installée, et l'encart promettait
// « Pour que votre téléphone sonne ». L'appli iPhone (App Store) a ses propres notifications : pas concernée.
function versionIos(ua = navigator.userAgent) {
  const m = /iP(?:hone|ad|od).*? OS (\d+)_(\d+)/.exec(ua) || /Version\/(\d+)\.(\d+)/.exec(ua);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
function iphoneSansNotifs() {
  if (!isIos() || inIosApp()) return false;
  const v = versionIos();
  return !!v && (v[0] < 16 || (v[0] === 16 && v[1] < 4));
}
// Lancée depuis l'icône de l'écran d'accueil (Android, iPhone) ?
function launchedFromHomeScreen() {
  return ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia(`(display-mode: ${m})`).matches)
    || navigator.standalone === true
    || document.referrer.startsWith('android-app://');
}

// Les endroits qui proposent l'installation : l'encart du haut de l'accueil et la connexion.
const PROPOSITIONS_INSTALL = ['btn-install', 'login-install', 'phone-install'];
function rememberInstalled() {
  for (const id of PROPOSITIONS_INSTALL) {
    const el = $(id);
    if (id === 'btn-install' ? !badgesDus.has(id) : el.hidden) continue;
    // Rien ne disparaît d'un coup : l'encart s'efface et sa place se referme avant d'être rangé.
    // L'encart de l'accueil est une carte de la file : c'est elle qui le range.
    const ranger = () => { if (id === 'btn-install') badgeDu(id, false); else el.hidden = true; };
    if (el.offsetHeight) {
      const depart = partir(el);
      depart.fini.then(() => { ranger(); depart.revenir(); });
    } else ranger();
  }
}

// Chrome Android propose l'installation : on garde l'invitation pour notre bouton.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener('appinstalled', rememberInstalled);

// « Installer Papote » ne s'affiche que si l'app n'est pas déjà sur l'écran d'accueil.
// Ouverte dans l'app Android, ou installée et lancée de son icône : rien à proposer. Avant, inNativeApp() suffisait à
// tout cacher, mais son jeton est gardé par Chrome (même stockage que l'app) : une fois l'app Android ouverte, Papote
// dans Chrome ne proposait plus jamais l'installation, même après avoir désinstallé l'app (Tanguy, 05/12).
// Appli Papote Android (WebView, 23/12) et iPhone : déjà l'appli, rien à installer.
const appliInstalleeOuverte = () => launchedFromHomeScreen() || dansAppAndroid() || !!window.PapoteNatif || dansAppliAndroid() || inIosApp() || /PapoteAndroid\//.test(navigator.userAgent);
async function renderInstallCard() {
  if (appliInstalleeOuverte()) { badgeDu('btn-install', false); $('login-install').hidden = true; $('phone-install').hidden = true; return; }
  // L'ancien souvenir « déjà installée » cachait le bouton même après une désinstallation.
  try { localStorage.removeItem('papote.installed'); } catch (e) { /* rien */ }
  // Sur iPhone, une appli web ne reçoit de notification qu'une fois sur l'écran d'accueil : c'est la raison qui compte.
  // Sauf sur un iPhone d'avant iOS 16.4 : là, même installée, Papote ne peut pas le faire sonner (on ne le promet pas).
  if (isIos() && !iphoneSansNotifs()) $('install-raison').textContent = 'Pour que votre téléphone sonne';
  if (isIos() && !iphoneSansNotifs()) $('phone-install').querySelector('.rg-valeur').textContent = 'Pour que votre iPhone sonne quand on vous appelle';
  // Chrome Android sait dire si l'app est déjà installée, même ouverte dans le navigateur : on attend sa réponse
  // (une seconde au plus) pour ne pas montrer l'encart puis le retirer.
  try {
    const apps = await Promise.race([navigator.getInstalledRelatedApps?.(), new Promise((r) => setTimeout(r, 1000))]);
    if (apps && apps.length) return;
  } catch (e) { /* non pris en charge */ }
  badgeDu('btn-install', true);
  $('login-install').hidden = false;
  // Aussi dans Réglages, « Ce téléphone », à côté des notifications : la carte de l'accueil peut avoir laissé la place
  // à une autre ; ici, le bouton reste tant que l'appli n'est pas installée.
  $('phone-install').hidden = false;
}

// App Android famille sur le Play Store : à remplir une fois validée. Tant que c'est vide,
// tout le monde (Android, iPhone, ordinateur) installe l'app web.
const PLAY_STORE_URL = '';
const isAndroid = () => /android/i.test(navigator.userAgent);
// Le navigateur Android réellement utilisé, pour les marches à suivre qui en dépendent (fiche contact).
const navigateurAndroid = (ua = navigator.userAgent) => (/SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /EdgA/.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : 'Chrome');
// Page ouverte à l'intérieur d'une autre appli (lien d'invitation touché dans Messenger, Facebook, Instagram…) : ce
// n'est pas un vrai navigateur. Google refuse d'y connecter un compte (sa page d'erreur est en anglais), on ne peut
// pas y installer Papote, et rien n'y est gardé d'une fois sur l'autre.
// « ; wv) » = une WebView Android : aussi celle de l'appli Papote, qui n'est pas « une autre appli » (Tanguy 23/12, Pixel).
const dansUneAutreAppli = (ua = navigator.userAgent) => !/PapoteAndroid\//.test(ua)
  && /FBAN|FBAV|FB_IAB|Instagram|; wv\)|Line\/|LinkedInApp|Snapchat|musical_ly|BytedanceWebview|MicroMessenger/.test(ua);

async function installerApp() {
  if (PLAY_STORE_URL && isAndroid() && !inNativeApp()) {
    const code = session?.family?.code ? `&referrer=${encodeURIComponent(`code=${session.family.code}`)}` : '';
    location.href = PLAY_STORE_URL + code;
    return;
  }
  if (installPrompt) {
    // Invitation déjà utilisée ou retirée par Chrome (13/12, passe « toucher sans effet ») : prompt() lève une erreur et
    // le toucher restait sans effet. On passe alors aux étapes à suivre, comme sans invitation.
    const invitation = installPrompt;
    installPrompt = null;
    let outcome = null;
    try {
      invitation.prompt();
      ({ outcome } = await invitation.userChoice);
    } catch (e) { outcome = null; }
    if (outcome === 'accepted') rememberInstalled();
    if (outcome) return;
  }
  // Pas d'invitation du navigateur (iPhone, Firefox, ou Chrome qui ne l'a pas proposée) : on montre le chemin.
  const [ou, etapes, autre, secours, image] = cheminInstaller(navigator.userAgent, isIos());
  if (await etapesInstaller(ou, etapes, secours ? 'secours' : !!autre, 'Installer Papote', sceneInstaller(image)) !== 'copier') return;
  try {
    await navigator.clipboard.writeText(location.origin);
    toast(`Lien copié. Collez-le dans ${autre}.`, 4000);
  } catch (e) {
    notice(`Tapez cette adresse dans ${autre} : ${location.host}`);
  }
}

// Où se trouve « Ajouter à l'écran d'accueil ». Huit navigateurs ont leurs étapes (Tanguy, 30/11 et 1/12) : Chrome,
// Samsung Internet, Firefox, Edge et Opera sur Android ; Safari, Chrome et Firefox sur iPhone. Tous les autres (Edge
// sur iPhone, dont le chemin n'a pas pu être confirmé, DuckDuckGo, page ouverte dans Facebook ou WhatsApp…) : un seul message, passer par Chrome ou Safari, avec « Copier le lien ».
// Rend [phrase, étapes, autre navigateur, secours, image] ; image : où est le bouton et ce qu'on choisit (js/scenes.js).
function cheminInstaller(ua, iphone) {
  const POURQUOI = iphone ? 'Pour que votre téléphone sonne.' : 'Pour l\'ouvrir d\'un toucher.';
  const ECRAN = 'Ajouter à l\'écran d\'accueil';
  const e = (icone, titre, texte) => ({ icone, titre, texte });
  const autre = /FxiOS|EdgiOS|OPiOS|OPT\/|OPR\/|EdgA|Firefox|DuckDuckGo|MiuiBrowser|HuaweiBrowser|YaBrowser|UCBrowser|; wv\)|FBAN|FBAV|FB_IAB|Instagram|GSA\//.test(ua);
  const repli = (nav, intro, detail) => [intro, [
    e('i-copie', `Copiez le lien, puis ouvrez ${nav}`, detail),
    e('i-haut', 'Collez le lien dans la barre d\'adresse', 'Puis touchez « Installer Papote » : Papote vous guide.'),
  ], nav, false, { ligne: '' }];
  if (iphone) {
    const fin = e('i-check', 'Touchez « Ajouter »', '');
    // Page ouverte depuis Gmail ou une autre appli : elle se présente comme Safari, mais « Sur l'écran d'accueil » n'y
    // est pas proposé. La boussole, en bas à droite, l'ouvre dans le vrai Safari.
    const ecran = e('i-home', '« Sur l\'écran d\'accueil »', 'Plus bas dans la liste. Absent\u00a0? Touchez d\'abord la boussole, en bas à droite.');
    // Chrome et Firefox : même feuille de partage que Safari, mais « Sur l'écran d'accueil » n'y est pas toujours
    // (iPhone d'avant iOS 16.4, version du navigateur) : secours par Safari, avec le lien copié.
    const ailleurs = e('i-home', '« Sur l\'écran d\'accueil »', 'Plus bas dans la liste.');
    const partage = { signe: 'partage', ligne: 'Sur l\'écran d\'accueil' };
    if (/CriOS/.test(ua)) return [POURQUOI, [e('i-haut', 'Touchez le bouton Partager de Chrome', 'Le carré avec une flèche, au bout de l\'adresse.'), ailleurs, fin], 'Safari', true, partage];
    // Aide de Mozilla (« Add a website shortcut to your home screen on iOS ») : Partager est dans la barre d'adresse.
    if (/FxiOS/.test(ua)) return [POURQUOI, [e('i-haut', 'Touchez le bouton Partager de Firefox', 'Le carré avec une flèche, dans la barre d\'adresse.'), ailleurs, fin], 'Safari', true, partage];
    if (autre || !/Safari\//.test(ua)) return repli('Safari', 'Le plus simple sur iPhone : passez par Safari.', 'Safari, c\'est la boussole bleue.');
    return [POURQUOI, [e('i-haut', 'Touchez le bouton Partager de Safari', 'Le carré avec une flèche, en bas. Absent\u00a0? Touchez d\'abord « ⋯ ».'), ecran, fin], undefined, false, { ...partage, place: 'bas' }];
  }
  if (/SamsungBrowser/.test(ua)) {
    return [POURQUOI, [e('i-menu', 'Touchez le menu ☰ de Samsung Internet', 'Les trois traits, en bas à droite.'),
      e('i-home', 'Choisissez « Ajouter à », puis « Écran d\'accueil »', 'Ou « Ajouter la page à ».'),
      e('i-check', 'Touchez « Ajouter »', '')], undefined, false, { place: 'bas', signe: '☰', ligne: 'Ajouter à' }];
  }
  const ajouter = e('i-check', 'Touchez « Ajouter »', '');
  if (/Firefox/.test(ua)) return [POURQUOI, [e('i-points', 'Touchez le menu ⋮ de Firefox', 'Les trois points, à droite de l\'adresse.'), e('i-home', '« Ajouter à l\'écran d\'accueil »', 'Ou « Ajouter l\'appli à l\'écran d\'accueil ».'), ajouter], undefined, false, { ligne: ECRAN }];
  if (/EdgA/.test(ua)) return [POURQUOI, [e('i-points', 'Touchez le menu d\'Edge', 'En bas à droite : trois traits ou trois points.'), e('i-home', '« Ajouter au téléphone »', 'Ou « Ajouter à l\'écran d\'accueil ».'), ajouter], undefined, false, { place: 'bas', signe: '☰', ligne: 'Ajouter au téléphone' }];
  if (/OPR\//.test(ua)) return [POURQUOI, [e('i-points', 'Touchez le menu ⋮ d\'Opera', 'Les trois points, à côté de l\'adresse.'), e('i-home', 'Choisissez « Ajouter à », puis « Écran d\'accueil »', 'Faites défiler le menu s\'il le faut.'), ajouter], undefined, false, { ligne: 'Ajouter à' }];
  if (autre || !/Chrome\//.test(ua)) return repli('Chrome', 'Le plus simple : passez par Chrome.', 'Pas de Chrome ? Cherchez « Ajouter à l\'écran d\'accueil » dans le menu de ce navigateur.');
  return [POURQUOI, [e('i-points', 'Touchez le menu ⋮ de Chrome', 'Les trois points, en haut à droite.'),
    e('i-home', '« Ajouter à l\'écran d\'accueil »', 'Ou « Installer l\'application ».'),
    e('i-check', 'Touchez « Installer »', '')], undefined, false, { ligne: ECRAN }];
}
for (const id of ['btn-install', 'login-install', 'phone-install']) $(id).addEventListener('click', installerApp);
// Dès l'ouverture : la connexion et la fin de l'installation le proposent aussi (Tanguy, 27/10).
renderInstallCard();

// ---------- Veille : activité de la tablette ----------

let tabletMembers = [];

// Durée courte pour une ligne ou une valeur (« 45 min », « 5 h », « 3 jours ») : au-delà d'un jour, ago() donne la
// date entière, trop longue pour un bandeau d'une ligne (14/12).
function dureeCourte(ms) {
  const min = Math.round((heureServeur() - ms) / 60000);
  if (min < 2) return '';
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.floor(min / 60)} h`;
  const j = Math.floor(min / 1440);
  return j > 1 ? `${j} jours` : '1 jour';
}
const ilYACourt = (ms) => (dureeCourte(ms) ? `il y a ${dureeCourte(ms)}` : "à l'instant");
// À côté du nom de la tablette, la place d'une ligne ou deux : « hier à 8 h », « dimanche à 8 h », puis « le 25 octobre ».
function vueCourt(ms) {
  if (heureServeur() - ms < 86_400_000) return ago(ms);
  const d = new Date(ms);
  const minuit = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const jours = Math.round((minuit(new Date(heureServeur())) - minuit(d)) / 86_400_000);
  if (jours <= 1) return `hier à ${heureFr(d)}`;
  if (jours < 7) return `${d.toLocaleDateString('fr-FR', { weekday: 'long' })} à ${heureFr(d)}`;
  return `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ')}`;
}
function ago(ms) {
  const min = Math.round((heureServeur() - ms) / 60000);
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = new Date(ms);
  return `le ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ')} à ${heureFr(d)}`;
}

// Petit indicateur de l'accueil : en ligne (Wi-Fi ou carte SIM), branchée, batterie.
// Au-delà, « ne répond plus » : la tablette se signale toutes les 30 min le jour, toutes les 2 h pendant la veille
// (silence.js : 1 h 40 le jour, 3 h la nuit, comme alertes.js).
const enLigneMs = () => silenceTolereMs(session?.family?.veille);
// Fiches des membres (dont l'état de la tablette) : écoute relancée si elle tombe en erreur
// ou au retour sur l'app, pour ne jamais afficher un état périmé.
let membresDuCache = true;
let relanceMembres = null;
// Résolue dès que le serveur a donné les membres (ou en cas d'erreur) : l'ouverture l'attend un peu,
// sinon l'état de la tablette arrive après l'accueil et pousse les tuiles vers le bas.
let membresServeur = Promise.resolve();
function abonnerMembres() {
  stopMembers?.();
  clearTimeout(relanceMembres);
  membresDuCache = true;
  attendreMiseAJour();
  const fid = session.fid;
  let pret;
  membresServeur = new Promise((ok) => { pret = ok; });
  stopMembers = watchMembers(fid, (all, fromCache) => {
    membresDuCache = fromCache;
    if (!fromCache) { pret(); if (session) { session.selonCopie = false; session.pasEncoreLa = !all.some((m) => m.role === 'tablette' && m.status !== 'pending' && !chezPapote(m)); } }
    // Ma fiche n'y est plus : retiré par un responsable ? Vérifié auprès du serveur avant de le dire.
    if (!fromCache && !all.some((m) => m.id === session.uid)) { verifierRetrait(fid, `liste sans moi (${all.length})`); return; }
    renderMembers(all);
    renderActivity();
  }, (err) => {
    pret();
    // Plus le droit de lire : on vérifie si l'on fait encore partie de la famille.
    if (err?.code === 'permission-denied') { verifierRetrait(fid, 'liste refusée'); return; }
    console.warn('Membres illisibles, nouvelle écoute dans 5 s', err);
    relancerMembres(fid);
  });
}
function relancerMembres(fid) {
  clearTimeout(relanceMembres);
  relanceMembres = setTimeout(() => { if (session?.fid === fid) abonnerMembres(); }, 5000);
}
/** L'état de la connexion au moment du doute : compte, validité du jeton, retour sur l'appli, réseau. */
function etatConnexion() {
  const u = auth.currentUser;
  const fin = u?.stsTokenManager?.expirationTime;
  const min = Number(fin) ? Math.round((fin - Date.now()) / 60_000) : null;
  return [
    !u ? 'aucun compte' : min === null ? 'jeton inconnu' : min > 0 ? `jeton valable ${min} min` : `jeton expiré depuis ${-min} min`,
    revenuLe ? `revenu il y a ${Math.round((Date.now() - revenuLe) / 1000)} s` : 'jamais quittée',
    navigator.connection?.type || navigator.connection?.effectiveType || 'réseau inconnu',
  ].join(', ');
}
// « Vous ne faites plus partie de la famille » seulement si le serveur répond que ma fiche n'existe plus. Un refus ou
// une coupure n'est pas une réponse (Tanguy, 25/12 : annoncé à tort en 4G, sa fiche était là) : on réessaie sans rien dire.
async function verifierRetrait(fid, cause) {
  const etat = etatConnexion();
  let reponse = '';
  const retire = await plusDansLaFamille(fid, (err) => { reponse = `fiche illisible ${err?.code || err?.name || ''}`; });
  // Trace pour comprendre la prochaine fois (Tanguy, 25/12), sans nom ni contenu. Fausse alerte : partie un peu plus
  // tard, une fois la connexion revenue.
  const trace = () => noter('appli-retrait', `${cause} | ${retire ? 'fiche absente' : reponse || 'fiche présente'} | ${etat}`);
  if (retire) trace(); else setTimeout(trace, 15_000);
  if (!retire) {
    console.warn('Retrait non confirmé par le serveur, nouvelle écoute dans 5 s');
    if (session?.fid === fid) relancerMembres(fid);
    return;
  }
  quitterFamilleRetire(fid);
}

// Famille que la personne a demandé à quitter : sa fiche qui disparaît n'est pas un retrait par un responsable, même si
// le serveur n'a répondu qu'après « Vérifiez la connexion ».
let departVoulu = null;
async function finirDepart(fid) {
  if (session?.fid !== fid) return; // déjà fait (l'écoute des membres, ou la réponse du serveur)
  departVoulu = null;
  stopSession();
  saveFamilyId(null);
  await enterApp();
}
let quitteEnCours = false;
async function quitterFamilleRetire(fid) {
  if (quitteEnCours || session?.fid !== fid) return;
  if (departVoulu === fid) { await finirDepart(fid); return; }
  quitteEnCours = true;
  const nom = session.family?.name || '';
  fermerQuestions(); // « Retirer Paul ? », un réglage ouvert : plus rien à y faire
  stopSession();
  if (savedFamilyId() === fid) saveFamilyId(null);
  // Retiré : plus rien de cette famille ne reste sur ce téléphone, ni dans la page (même caché), ni dans la copie
  // locale de la base, ni dans les photos gardées en taille réelle (question de Tanguy, 03/12).
  viderEcransFamille();
  oublierChat();
  oublierBrouillons(MESSAGE_BROUILLON_KEY, fid);
  oublierAgendaPartout(fid);
  // Sans dire « un responsable vous a retiré » (25/12) : la fiche a pu partir autrement (départ demandé sur un autre
  // téléphone, famille effacée). Mêmes mots que l'e-mail (functions/mail.js retireDeLaFamille).
  // Le message d'abord, le ménage pendant qu'il est lu. Avant (vrai iPhone, 03/12) le ménage passait en premier : il
  // dure plusieurs secondes sur un iPhone, le proche avait le temps de retaper le code de la famille, et le message
  // « Vous ne faites plus partie… » arrivait alors par-dessus sa nouvelle demande, à contretemps.
  const menage = viderCacheLocal().then(() => true, () => true);
  await notice(`Vous ne faites plus partie de la famille${nom ? ` ${deOuD(nom)}${nom}` : ''}. Si c'est une erreur, demandez à un proche de vous inviter de nouveau.`);
  // « OK » touché avant la fin du ménage : on l'attend (8 s au plus) ; s'il ne finit pas, Papote se recharge propre.
  const fini = await Promise.race([menage, new Promise((r) => setTimeout(() => r(false), 8000))]);
  quitteEnCours = false;
  if (!fini) { location.reload(); return; }
  enterApp();
}

let cacheDepuis = 0;
let revenuLe = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { cacheDepuis = Date.now(); return; }
  revenuLe = Date.now();
  if (session && cacheDepuis && Date.now() - cacheDepuis > 60_000) abonnerMembres();
});

function tabletteEnLigne() {
  const t = targetTablet();
  return !!(t?.lastOnline && heureServeur() - toDate(t.lastOnline).getTime() < enLigneMs());
}

// Garde-fou du forfait de la carte SIM (tablette, members/{uid}.sim : dataCycleMo, plafondMo, niveau,
// cycleDebut) : à 80 %, l'accueil prévient la famille, calmement. Sur le Wi-Fi, rien ne change jamais.
// Au bout du forfait (families/{fid}.forfaitSim.finForfait, réglé par Papote) : 'reduit' = plus lent, 'bloque' =
// internet coupé jusqu'au forfait suivant (fin : 30 jours après pour un pass « debut », le mois suivant sinon).
const FORFAIT_ALERTE = 80;
function forfaitTablette() {
  const sim = targetTablet()?.sim;
  if (!sim || !(sim.plafondMo > 0) || !(sim.dataCycleMo >= 0)) return null;
  const pourCent = Math.round((sim.dataCycleMo * 100) / sim.plafondMo);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sim.cycleDebut || '');
  const reglage = session?.family?.forfaitSim || {};
  const jourMois = (d) => avec1er(d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }));
  const debut = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)) : null;
  // Mois suivant, au jour du début du cycle (ou jourReel, 29-31, qu'un mois court a ramené au dernier jour), borné au
  // dernier du mois : un forfait du 31 repart le 28 février (avant : « 31 février » = 3 mars), comme
  // functions/forfait-alerte.js finDuCycle (09/12).
  const jourForfait = reglage.jourReel || (m ? +m[3] : 1);
  const finMs = debut ? (reglage.debut ? Date.UTC(+m[1], +m[2] - 1, +m[3] + 30, 12)
    : Date.UTC(+m[1], +m[2], Math.min(jourForfait, new Date(Date.UTC(+m[1], +m[2] + 1, 0)).getUTCDate()), 12)) : null;
  return {
    pourCent, conso: sim.dataCycleMo, plafond: sim.plafondMo, niveau: sim.niveau || 0,
    depuis: debut ? jourMois(debut) : null,
    // Jour où le forfait repart (null s'il est déjà reparti : la tablette enverra le nouveau).
    fin: finMs && finMs > Date.now() ? jourMois(new Date(finMs)) : null,
    coupe: reglage.finForfait === 'bloque',
  };
}
// Forfait à 95 % (niveau 4), ou enveloppe des vidéos du mois atteinte (20 % du forfait, 07/12), et tablette réellement sur la
// carte SIM : les vidéos attendent le forfait suivant (Forfait.java).
// La tablette écrit depuis quand (sim.videosRetenuesDepuis, 07/12) : une vidéo envoyée avant, déjà sur la tablette, n'est pas
// retenue. Tablette pas encore à jour (champ absent) : forfait à 95 % sans Wi-Fi. Renvoie le forfait ({ fin, … }) ou null.
function videosEnAttenteWifi(creeLeMs) {
  const f = forfaitTablette();
  if (!f) return null;
  const sim = targetTablet()?.sim || {};
  if ('videosRetenuesDepuis' in sim) {
    if (!sim.videosRetenuesDepuis) return null;
    return creeLeMs >= toDate(sim.videosRetenuesDepuis).getTime() ? f : null;
  }
  return f.niveau >= 4 && !targetTablet()?.wifi?.ssid ? f : null;
}
// Textes de la vidéo retenue (Tanguy, 07/12 : « en attente du Wi-Fi » ne dit rien à un proche, qui ne sait pas que la
// tablette peut avoir du Wi-Fi) : QUAND Mamie la verra (jour où le forfait repart). Choix de Tanguy (07/12) : le badge
// « Visible le X » et le message « Elle s'affichera chez … quand le forfait de la tablette se renouvelle ».
function texteAttenteVideo(f, quoi) {
  const nom = session?.family?.name || 'la tablette';
  const quand = f.fin ? `le ${f.fin}` : 'au renouvellement du forfait';
  return {
    badge: f.fin ? `Visible le ${f.fin}` : 'Visible plus tard',
    envoi: `Vidéo envoyée. Elle s'affichera chez ${nom} ${quand}, quand le forfait de la tablette se renouvelle.`,
    accueil: `Les vidéos attendront ${quand}. Photos et messages passent toujours.`,
  }[quoi];
}
function majAttenteWifi() {
  document.querySelectorAll('.read-badge[data-attente-wifi]').forEach((b) => {
    const f = videosEnAttenteWifi(Number(b.dataset.attenteWifi) || 0);
    b.textContent = f ? texteAttenteVideo(f, 'badge') : 'Envoyé, pas vu';
  });
}
// Forfait « internet coupé » passé 95 % : si la tablette se tait, c'est sans doute le forfait, pas une panne.
function coupeeParForfait() {
  const f = forfaitTablette();
  return f && f.coupe && f.fin && f.pourCent >= 95 ? f : null;
}
// Numéro de téléphone de la tablette : posé par l'admin avec la carte SIM (members/{uid}.telephone),
// sinon lu par la tablette elle-même (sim.numero, pas toujours connu).
function numeroTablette() {
  const t = tabletMembers.find((m) => telPropre(m.telephone) || telPropre(m.sim?.numero));
  return t ? telPropre(t.telephone) || telPropre(t.sim?.numero) : '';
}
const enGoOuMo = (mo) => (mo >= 1000 ? `${(mo / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : `${Math.round(mo)} Mo`);
// Bandeau du forfait sur l'accueil (Tanguy, 14/12) : une seule ligne, qu'on touche ; le détail s'ouvre dans une fenêtre
// en lignes, comme « La tablette va bien » (avant : jusqu'à quatre phrases dans le bandeau).
// Paliers de la tablette (Forfait.java, Tanguy 04/12) : 65 % image réduite, 70 % très réduite, 80 % son seul,
// 95 % (niveau 4) les vidéos attendent aussi le forfait suivant. Une tablette pas encore mise à jour garde ses anciens
// paliers (70, 88, 95 %) : elle peut encore dire « image réduite » au-dessus de 80 %.
const ligneForfait = (f) => `Forfait internet utilisé à ${Math.min(f.pourCent, 100)} %`;
function etatForfait(f) {
  const lignes = [
    { icone: 'call', nom: 'Appels vidéo', valeur: f.niveau >= 3 ? 'Sans image' : f.niveau >= 2 ? 'Image très réduite' : 'Image réduite' },
  ];
  if (f.niveau >= 4) lignes.push({ icone: 'video', nom: 'Vidéos', valeur: f.fin ? `Vues le ${f.fin}` : 'Vues plus tard' });
  lignes.push({ icone: 'photo', nom: 'Photos et messages', valeur: 'Normal' });
  lignes.push({ icone: 'forfait', nom: 'Forfait internet', valeur: `${enGoOuMo(f.conso)} sur ${enGoOuMo(f.plafond)}` });
  if (f.fin) lignes.push({ icone: 'agenda', nom: 'Il repart', valeur: `le ${f.fin}` });
  return { titre: `Forfait utilisé à ${Math.min(f.pourCent, 100)} %`, texte: 'La tablette ménage son forfait internet.', lignes };
}
// Chaque bandeau de l'accueil tient en une ligne qu'on touche (Tanguy, 14/12, après celui du forfait : « Tablette
// débranchée est sur une ligne, etc. ? ») : poserBandeau écrit la ligne et sa flèche, et garde ce que le toucher ouvre.
let ouvrirBandeau = null;
function poserBandeau(el, ligne, ouvrir) {
  el.classList.add('une-ligne');
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.textContent = ligne;
  el.insertAdjacentHTML('beforeend', '<svg class="activity-chev" aria-hidden="true"><use href="#i-chev"/></svg>');
  ouvrirBandeau = ouvrir;
}
// Fenêtre d'un bandeau : même dessin que « La tablette va bien », avec « Appeler … par téléphone » si on a son numéro.
async function fenetreBandeau(etat, proposerAppel) {
  const name = session?.family?.name || 'la tablette';
  const appel = proposerAppel && numeroTablette() ? `Appeler ${name} par téléphone` : '';
  // Par la tuile « Appeler » (1er janvier) : la tablette ne décroche que les numéros confirmés de la famille. Composé d'ici
  // sans numéro confirmé, l'appel était refusé sans un mot ; la tuile demande d'abord le numéro, ou dit « déjà en appel ».
  if (await fenetreForfait(etat, appel) === 'tel' && session) $('tile-phone').click();
}
$('activity').addEventListener('click', (e) => {
  if (!$('activity').classList.contains('une-ligne') || e.target.closest('a') || !ouvrirBandeau) return;
  ouvrirBandeau();
});
$('activity').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && $('activity').classList.contains('une-ligne')) { e.preventDefault(); $('activity').click(); }
});

function renderTabletChip() {
  const chip = $('tablet-chip');
  const t = targetTablet();
  if (!t?.lastOnline) { chip.hidden = true; return; }
  // Tant que le serveur n'a pas confirmé (retour sur l'app), ni rouge ni vert : gris, on ne sait pas encore.
  const enLigne = tabletteEnLigne();
  const pasSure = !enLigne && membresDuCache;
  const b = t.battery || {};
  const parSim = !t.wifi?.ssid && !!t.sim;
  const niveau = Number.isFinite(b.level) ? Math.max(0, Math.min(100, b.level)) : null;
  const bas = niveau !== null && niveau < 15 && !b.charging;
  chip.className = `tablet-chip${enLigne ? '' : pasSure ? ' pas-sure' : ' off'}`;
  chip.innerHTML = `<span class="chip-part${enLigne ? ' ok' : pasSure ? '' : ' bad'}"><svg><use href="#${parSim ? 'i-signal' : 'i-wifi'}"/></svg></span>`
    + (b.charging ? '<span class="chip-part ok"><svg><use href="#i-plug"/></svg></span>' : '')
    + (niveau !== null ? `<span class="chip-part${bas ? ' bad' : ''}"><span class="batt"><span style="width:${niveau}%"></span></span>${niveau} %</span>` : '');
  chip.setAttribute('aria-label', `État de la tablette : ${enLigne ? 'en ligne' : pasSure ? 'mise à jour…' : 'hors ligne'}${b.charging ? ', en charge' : ''}${niveau !== null ? `, batterie ${niveau} %` : ''}`);
  chip.hidden = false;
}

// Fenêtre de la pastille (Tanguy, 14/12 : « pas très lisible », tout était entassé en un paragraphe) : le titre dit si
// elle est en ligne, puis une ligne par sujet (dessin, nom, valeur), comme « La tablette va bien » de Dépanner.
$('tablet-chip').addEventListener('click', () => {
  const t = targetTablet();
  if (!t) return;
  const b = t.battery || {};
  const enLigne = tabletteEnLigne();
  const pasSure = !enLigne && membresDuCache; // copie d'avant la réponse du serveur : ni « en ligne », ni « hors ligne » (25/12)
  const parSim = !t.wifi?.ssid && !!t.sim;
  const lignes = [];
  if (enLigne) lignes.push({ icone: parSim ? 'signal' : 'wifi', nom: 'Connexion', valeur: t.wifi?.ssid ? `Wi-Fi « ${t.wifi.ssid} »` : t.sim ? 'Carte SIM' : 'En ligne' });
  else lignes.push({ icone: 'chrono', nom: 'Dernier signe', valeur: ago(toDate(t.lastOnline).getTime()) });
  if (b.charging === true || b.charging === false) lignes.push({ icone: 'plug', nom: 'Chargeur', valeur: b.charging ? 'Branché' : 'Débranché' });
  if (Number.isFinite(b.level)) lignes.push({ icone: 'batterie', nom: 'Batterie', valeur: `${b.level} %` });
  const f = forfaitTablette();
  if (f) lignes.push({ icone: 'forfait', nom: 'Forfait internet', valeur: `${enGoOuMo(f.conso)} sur ${enGoOuMo(f.plafond)}` });
  if (f?.fin) lignes.push({ icone: 'agenda', nom: 'Il repart', valeur: `le ${f.fin}` });
  fenetreEtatTablette({
    ok: enLigne || pasSure,
    titre: enLigne ? 'La tablette est en ligne' : pasSure ? 'Mise à jour de l\'état de la tablette…' : 'La tablette est hors ligne',
    texte: enLigne || pasSure ? '' : b.charging === true ? 'Le réseau a sans doute coupé : elle se reconnecte toute seule.' : 'Elle est peut-être éteinte : il faut la brancher.',
    lignes,
    apres: f?.fin && f.coupe ? ['Internet est coupé si le forfait est épuisé avant.'] : null,
  });
});

// Fiche contact (vCard 3.0) du numéro de la tablette : « Mamie Emma (Papote) », portable en +33.
export function vcardTablette(nom, tel) {
  const propre = String(nom || 'Tablette').replace(/[\r\n;,\\]/g, ' ').trim() || 'Tablette';
  const intl = `+33${telPropre(tel).replace(/\s/g, '').slice(1)}`;
  return ['BEGIN:VCARD', 'VERSION:3.0', `FN:${propre} (Papote)`, `N:;${propre} (Papote);;;`,
    `TEL;TYPE=CELL:${intl}`, 'NOTE:Tablette Papote', 'END:VCARD', ''].join('\r\n');
}
// Un site ne peut pas écrire lui-même dans les contacts : c'est toujours le téléphone qui montre la fiche et demande
// « Enregistrer ». iPhone : la fiche Apple « Créer un contact » s'ouvre tout de suite. Android : Chrome n'a pas d'autre
// chemin que le fichier ; sa barre « Ouvrir » n'apparaît pas partout (Tanguy, 27/11), donc 3 étapes qui passent par
// la notification de téléchargement ou l'app Fichiers, présentes sur tous les Android. Ordinateur : le fichier seul.
// ligne : où écrire la marche à suivre d'Android (la ligne de Mamie dans « La famille ») ; sinon la carte de l'accueil.
function enregistrerContact(nom, tel, bouton, ligne = null) {
  // Appli Android Papote : la fiche « Créer un contact » du téléphone, comme dans « Configurer votre téléphone ». Le
  // fichier n'y arrive jamais (30/12 : le toucher ne faisait rien, et la marche à suivre parlait d'un fichier absent).
  if (dansAppliAndroid() && typeof window.PapoteAndroid.contact === 'function') {
    window.PapoteAndroid.contact(`${String(nom || 'Tablette').trim().slice(0, 50)} (Papote)`, `+33${String(tel).replace(/\D/g, '').slice(1)}`);
    return;
  }
  bouton.disabled = true;
  const mot = bouton.querySelector('span') || bouton; // bouton avec un dessin : seul son mot change
  const texte = mot.textContent;
  // « Un instant… » tient sur une ligne : le bouton garde sa hauteur, rien ne bouge en dessous.
  bouton.style.minHeight = `${hauteurExacte(bouton)}px`;
  // Petit bouton de la ligne de Mamie : il garde sa largeur, sinon il pousserait le numéro sur un écran étroit.
  if (ligne) bouton.style.minWidth = `${Math.ceil(bouton.getBoundingClientRect().width)}px`;
  mot.textContent = ligne ? '…' : 'Un instant…';
  try {
    const url = URL.createObjectURL(new Blob([vcardTablette(nom, tel)], { type: 'text/vcard' }));
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (isIos()) {
      // Sans « download » : Safari (et l'app de l'écran d'accueil) affichent la fiche Apple par-dessus la page au
      // lieu de ranger un fichier dans « Fichiers ».
      location.href = url;
    } else {
      const fichier = `${String(nom || 'Tablette').replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'Tablette'}.vcf`;
      const a = document.createElement('a');
      a.href = url;
      a.download = fichier;
      document.body.append(a);
      a.click();
      a.remove();
      // Android : le navigateur montre déjà sa propre fenêtre de téléchargement. Plus de fenêtre Papote en plus (deux
      // fenêtres pour un seul toucher, Tanguy le 05/12) : une ligne calme sous le bouton dit quoi toucher ensuite.
      if (isAndroid()) suiteContact(fichier, navigateurAndroid(), ligne);
    }
  } catch (e) {
    console.error(e);
    notice("La fiche contact n'a pas pu être créée. Notez le numéro : " + tel);
  } finally {
    setTimeout(() => { bouton.disabled = false; mot.textContent = texte; bouton.style.minHeight = ''; bouton.style.minWidth = ''; }, 1500);
  }
}

// Ce qu'il reste à faire sur Android, sous les boutons de la carte (mêmes mots que etapesFicheContact, en court) :
// où trouver le fichier dépend du navigateur.
let contactSuiteVue = null; // { fid, tel } : la carte reste à l'écran avec sa ligne, le temps de la lire
function suiteContact(fichier, nav, ligne = null) {
  const el = ligne || $('contact-suite');
  const titre = document.createElement('strong');
  const g = (mot) => `«\u00a0${mot}\u00a0»`; // guillemets qui tiennent à leur mot
  const texte = nav === 'Firefox'
    ? `Puis choisissez Contacts. Disparu ? Menu ⋮ de Firefox, ${g('Téléchargements')}.`
    : `Glissez un doigt du haut de l'écran, touchez ${g(fichier)}, puis Contacts. Sinon : appli ${g(nav === 'Samsung Internet' ? 'Mes fichiers' : 'Fichiers')}, Téléchargements.`;
  titre.textContent = nav === 'Firefox' ? `Ensuite, touchez ${g('Ouvrir')} en bas de l'écran` : 'Ensuite, ouvrez vos notifications';
  const vue = { fid: session?.fid, tel: numeroTablette(), le: Date.now() };
  if (ligne) numeroSuiteVue = vue; else contactSuiteVue = vue;
  hauteurDouce(ligne ? ligne.closest('li') : $('badges'), () => {
    el.replaceChildren(titre, document.createElement('br'), texte);
    el.hidden = false;
  });
  entrer(el);
}
// Revenu dans Papote après être passé par Contacts (ou Fichiers) : c'est fait, la carte laisse la place. Pas dans les
// 3 premières secondes : la fenêtre de téléchargement du navigateur peut faire passer la page derrière un instant.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (numeroSuiteVue && Date.now() - numeroSuiteVue.le >= 3000) { numeroSuiteVue = null; renderNumeroMamie(); }
  if (!contactSuiteVue || Date.now() - contactSuiteVue.le < 3000) return;
  contactSuiteVue = null;
  renderContact();
});

// Dès que la tablette a un numéro (carte SIM), la tuile Photos laisse la place à
// « Appeler » (par téléphone, à gauche ; Photos reste dans la barre du bas) : six tuiles, jamais cinq.
// Proche sans numéro (« Je n'ai pas de numéro, ou un numéro étranger ») : la tablette ne décroche que les numéros
// de la famille, son appel serait refusé. La tuile reste à sa place, jamais grisée ; la toucher ouvre la fenêtre du
// numéro puis du code SMS (Tanguy, 17/12 ; avant : grisée, menait à Profil).
function renderTuileTelephone() {
  const tel = numeroTablette();
  // Proche sans numéro vérifié : la tuile n'est plus grisée (Tanguy, 17/12), elle ouvre la fenêtre du numéro.
  const sansMonNumero = !!tel && !!session?.member && !telPropre(session.member.telephone);
  const tuile = $('tile-phone');
  tuile.href = tel && !sansMonNumero ? `tel:${tel.replace(/\s/g, '')}` : 'tel:';
  tuile.hidden = !tel;
  tuile.classList.remove('tile-off');
  tuile.dataset.sansNumero = sansMonNumero ? '1' : '';
  tuile.querySelector('.tile-note').hidden = true;
  $('tile-photo').hidden = !!tel;
  renderCallTile(); // « Déjà en appel » (Mamie déjà en communication)
}
$('tile-phone').addEventListener('click', (e) => {
  if (!$('tile-phone').dataset.sansNumero) {
    // Mamie déjà en appel : le téléphone ne compose rien, un mot calme le dit (vrai essai du 05/12).
    if (tabletteOccupee() && !rappelDuSos) { e.preventDefault(); direOccupee(); }
    return;
  }
  e.preventDefault();
  // Numéro en attente du code : la fenêtre du code ; pas de numéro du tout : celle du numéro, puis le code (17/12).
  if (!telAVerifier()) { fenetreMonNumero(); return; }
  // Numéro à vérifier pour lequel aucun code n'est encore parti : il est demandé maintenant, puis la fenêtre du code.
  if (codeTelADemander()) {
    const tuile = $('tile-phone');
    if (tuile.dataset.occupe) return;
    const { fid } = session;
    tuile.dataset.occupe = '1';
    // Le toucher se voit, comme sur « Appel vidéo » : réseau lent, rien ne bougeait pendant 20 s (01/01).
    tuile.classList.add('tile-attente');
    tuile.setAttribute('aria-busy', 'true');
    demanderCodeTel(telAVerifier()).then((erreur) => { if (session?.fid !== fid) return; if (erreur) toast(erreur, 5000); else fenetreCodeTel(); })
      .finally(() => { tuile.dataset.occupe = ''; tuile.classList.remove('tile-attente'); tuile.removeAttribute('aria-busy'); });
    return;
  }
  fenetreCodeTel();
});

// ---------- Numéro du proche vérifié par un code SMS (Tanguy, 17/12) ----------
// Une faute de frappe dans le numéro, et la tablette appelait un inconnu au SOS et décrochait ses appels sous le nom du
// proche. Le serveur garde le numéro tapé « à vérifier » (members/{uid}.telephoneAVerifier, functions/code-telephone.js)
// et envoie un code par SMS (OVH SMS, expéditeur « Papote ») ; telephone n'est écrit qu'au bon code. Les proches d'avant
// (telephone sans telephoneVerifieLe) gardent leur numéro ; une carte leur demande de le confirmer, sans date limite.
const ATTENTE_CODE_MS = 60_000; // « Renvoyer un code » : au moins une minute entre deux SMS (Tanguy, 17/12)
let codeEnvoyeLe = 0; // dernier SMS demandé depuis ce téléphone (le serveur tient la même minute de son côté)
function telAVerifier() {
  const m = session?.member;
  return m && m.role !== 'tablette' ? telPropre(m.telephoneAVerifier) : '';
}
// Numéro « à vérifier » pour lequel aucun code n'a encore été demandé (telephoneCodeLe, posé par le serveur à chaque
// demande) : la carte propose « Recevoir le code » au lieu d'annoncer un code qui n'est pas parti.
function codeTelADemander() {
  return !!telAVerifier() && !session.member.telephoneCodeLe;
}
function telEnGrace() {
  const m = session?.member;
  return !!m && m.role !== 'tablette' && !!telPropre(m.telephone) && !m.telephoneVerifieLe;
}
const fonctionCodeTel = (nom, data) => httpsCallable(getFunctions(getApp(), 'europe-west1'), nom, { timeout: 20000 })(data);
// Le message d'une erreur du serveur, en mots simples.
// Le SDK ajoute le statut HTTP au message du serveur (« … [400] ») : jamais montré ni comparé.
const sansStatut = (err) => String(err?.message || '').replace(/\s*\[\d{1,3}\]$/, '').trim();
function texteErreurCodeTel(err) {
  const code = String(err?.code || '').replace('functions/', '');
  if (code === 'already-exists') return telDouble(err.message || 'quelqu\'un d\'autre');
  if (code === 'resource-exhausted') return 'Trop de codes demandés aujourd\'hui. Réessayez demain.';
  // Numéro qu'OVH ne sait pas joindre (23/12) : ce n'est pas qu'il est incomplet.
  if (code === 'invalid-argument' && sansStatut(err) === 'numero-refuse') return 'Ce numéro ne reçoit pas de SMS. Vérifiez qu\'il s\'agit bien de votre portable.';
  if (code === 'invalid-argument') return TEL_INVALIDE;
  if (code === 'failed-precondition') return 'L\'abonnement Papote est arrêté.';
  if (code === 'unavailable' && err.details?.secondes) return `Un code vient de partir. Attendez ${err.details.secondes} s avant d'en demander un autre.`;
  if (code === 'internal') return 'Le SMS n\'a pas pu partir. Réessayez dans un instant.';
  return 'Le code n\'a pas pu être demandé. Vérifiez votre connexion, puis réessayez.';
}
// Demande un code pour ce numéro. '' si le SMS est parti, sinon le message à montrer.
async function demanderCodeTel(tel, { entree = false, ouverte = session } = {}) {
  try {
    const r = (await fonctionCodeTel('demanderCodeTelephone', { fid: ouverte.fid, tel, entree, code: inviteCode() || null })).data || {};
    if (r.deja) {
      ouverte.member.telephone = r.telephone;
      ouverte.member.telephoneVerifieLe = true;
      delete ouverte.member.telephoneAVerifier;
      delete ouverte.member.telephoneCodeLe;
      rememberTel(r.telephone);
    } else {
      if (r.envoye) codeEnvoyeLe = Date.now();
      ouverte.member.telephoneAVerifier = telPropre(tel);
      ouverte.member.telephoneCodeLe = true;
    }
    if (session !== ouverte) return ''; // famille changée pendant la demande : rien à montrer sur l'autre
    renderTel();
    renderTuileTelephone();
    renderContact();
    return '';
  } catch (err) {
    console.warn('Code du numéro', err);
    // OVH refuse l'envoi (23/12) : c'est Papote qui est en panne, pas le proche. Une fenêtre le dit, avec « Réessayer »
    // (le serveur a déjà prévenu Papote et n'a rien compté). Pas à l'entrée dans la famille (demande faite en silence).
    if (String(err?.code || '').endsWith('internal') && err.details?.raison === 'ovh' && !entree && session === ouverte) {
      if (await askConfirm(TEXTE_SMS_PANNE, 'Réessayer', 'Fermer')) return demanderCodeTel(tel, { ouverte });
      return 'Le SMS n\'est pas parti. Réessayez dans un moment.';
    }
    return texteErreurCodeTel(err);
  }
}
const TEXTE_SMS_PANNE = 'Le SMS n\'est pas parti.\nCe n\'est pas votre faute : l\'envoi des SMS de Papote a un souci, nous sommes prévenus.\nRéessayez dans un moment, ou plus tard dans Réglages.';
// « Renvoyer un code » grisé avec les secondes qui restent, pendant la minute qui suit un envoi.
function attenteRenvoi(bouton) {
  if (bouton.dataset.attente) return;
  bouton.dataset.attente = '1';
  const texte = 'Renvoyer un code'; // toujours ce bouton (carte, fenêtre, étape)
  const tour = () => {
    const reste = Math.ceil((codeEnvoyeLe + ATTENTE_CODE_MS - Date.now()) / 1000);
    if (reste <= 0 || !bouton.isConnected) {
      bouton.disabled = false;
      bouton.textContent = texte;
      delete bouton.dataset.attente;
      return;
    }
    bouton.disabled = true;
    bouton.textContent = `Renvoyer (${reste} s)`;
    setTimeout(tour, 1000);
  };
  tour();
}
function numeroEnGras(tel) {
  const n = document.createElement('span');
  n.className = 'numero';
  n.textContent = tel;
  return n;
}
// Aucun proche n'a de numéro : la tablette n'appelle personne, SOS compris, et seul Réglages le disait (24/12).
function personneJoignable() {
  if (!session?.fid || !session.member || membresDuCache) return false;
  return !telPropre(session.member.telephone) && !allMembers.some((m) => m.role !== 'tablette' && m.status === 'active' && telPropre(m.telephone));
}
function renderTelEncart() {
  if (!$('tel-encart')) return;
  const aVerif = telAVerifier();
  const grace = !aVerif && telEnGrace();
  const personne = !aVerif && !grace && personneJoignable();
  const voir = !!(session?.fid && session.member && (aVerif || grace || personne) && session.family?.abonnement?.statut !== 'resilie');
  badgeDu('tel-encart', voir);
  if (!voir) return;
  const nom = nomDuProche() || 'votre proche';
  if (personne) {
    $('tel-titre').textContent = 'Ajoutez votre numéro';
    $('tel-texte').textContent = 'Pour ses appels et le SOS';
    return;
  }
  // Carte compacte (Tanguy, 23/12) : le toucher ouvre la fenêtre « Confirmez votre numéro », ou celle du code s'il
  // est déjà parti.
  if (grace || codeTelADemander()) {
    $('tel-titre').textContent = 'Confirmez votre numéro';
    $('tel-texte').textContent = `Pour les appels ${deOuD(nom)}${nom}`;
    return;
  }
  $('tel-titre').textContent = 'Tapez le code reçu par SMS';
  $('tel-texte').replaceChildren('Envoyé au ', numeroEnGras(aVerif));
}
$('tel-encart').addEventListener('click', () => {
  if (!telAVerifier() && !telEnGrace()) fenetreMonNumero();
  else if (telEnGrace() || codeTelADemander()) fenetreConfirmerNumero(); else fenetreCodeTel();
});
// Vérifie le code tapé. '' si le numéro est vérifié (fiche, tuile et cartes remises à jour), sinon le message.
async function verifierCodeTel(saisi) {
  const code = String(saisi || '').replace(/\D/g, '');
  if (code.length !== 6) return 'Le code a 6 chiffres.';
  const ouverte = session;
  try {
    const r = (await fonctionCodeTel('verifierCodeTelephone', { fid: ouverte.fid, code })).data || {};
    if (!r.ok) {
      return r.restants > 0 ? `Code incorrect. Encore ${r.restants} essai${r.restants > 1 ? 's' : ''}.`
        : 'Code incorrect. Touchez « Renvoyer un code ».';
    }
    ouverte.member.telephone = r.telephone;
    ouverte.member.telephoneVerifieLe = true;
    delete ouverte.member.telephoneAVerifier;
    delete ouverte.member.telephoneCodeLe;
    rememberTel(r.telephone);
    if (session !== ouverte) return '';
    renderTel();
    renderTuileTelephone();
    renderContact();
    return '';
  } catch (err) {
    const c = String(err?.code || '').replace('functions/', '');
    return c === 'deadline-exceeded' || c === 'failed-precondition' ? 'Ce code n\'est plus valable. Touchez « Renvoyer un code ».'
      : c === 'resource-exhausted' ? 'Trop d\'essais. Touchez « Renvoyer un code ».'
        : 'Le code n\'a pas pu être vérifié. Vérifiez la connexion, puis réessayez.';
  }
}
// Étape « Confirmez votre numéro » (view-moi-tel, Tanguy 17/12) : juste après « Vos informations », avant la famille
// (ou pendant que l'invité attend « Accepter »). Le serveur garde le numéro confirmé (telVerifies) et le pose sur la
// fiche à l'entrée. Ce téléphone note le numéro confirmé pour ne pas redemander l'étape.
const TEL_VERIFIE_KEY = 'papote.telVerifie';
function telVerifieIci() { try { const v = JSON.parse(localStorage.getItem(TEL_VERIFIE_KEY) || 'null'); return v && v.uid === authUser?.uid ? v.tel : ''; } catch (e) { return ''; } }
function noterTelVerifieIci(tel) { try { localStorage.setItem(TEL_VERIFIE_KEY, JSON.stringify({ uid: authUser?.uid, tel })); } catch (e) { /* rien */ } }
let moiTel = '';
// Un code SMS ne part que pour quelqu'un qui a un lien avec une vraie famille (serveur, lienFamille, 18/12) : déjà dans
// une famille, arrivé par un lien d'invitation ou un QR code (code famille gardé), ou invité par e-mail. Sans lien
// (compte ouvert sans aucune invitation), l'étape du code est passée : il sera demandé à l'entrée dans la famille.
const SANS_FAMILLE = 'sans-famille';
let inviteParEmail = false;
let fidFicheMoi = ''; // famille où ce compte a déjà sa fiche (même en attente), sans y être encore entré
const lienFamilleIci = () => !!(session?.fid || inviteCode() || inviteParEmail);
// Le code ne sert plus (trop d'essais, trop vieux) : le bouton principal devient « Renvoyer un code ».
function codeMoiMort(mort) {
  $('moi-code-valider').hidden = mort;
  $('moi-code-renvoyer').className = mort ? 'primary' : 'link';
}
function erreurCodeMoi(texte) { erreurDouce($('moi-code-error'), $('moi-code').closest('.code-cases'), texte); }
let envoiCodeMoi = null; // { tel, fini } : demande de SMS en route
async function envoyerCodeMoi(encore = true) {
  erreurCodeMoi('');
  const b = $('moi-code-renvoyer');
  const tel = moiTel;
  // Numéro corrigé pendant que le SMS du premier partait encore (réseau lent) : aucun code ne partait au bon numéro, et
  // la page disait le contraire (01/01). La demande d'avant finit d'abord : le dernier code demandé est le seul valable.
  while (envoiCodeMoi) {
    if (envoiCodeMoi.tel === tel) return;
    await envoiCodeMoi.fini;
    if (moiTel !== tel || $('view-moi-tel').hidden) return;
  }
  // Numéro corrigé pendant la minute d'attente : le décompte du numéro d'avant ne bloque pas le nouveau.
  if (b.dataset.tel !== b.dataset.envoyeA) { if (b.dataset.attente) b.disabled = false; codeEnvoyeLe = 0; }
  b.dataset.envoyeA = b.dataset.tel;
  let finie;
  envoiCodeMoi = { tel, fini: new Promise((ok) => { finie = ok; }) };
  const erreur = await occupe(b, 'Envoi…', async () => {
    try {
      await fonctionCodeTel('demanderCodeTelephone', { fid: session?.fid || fidFicheMoi || null, tel, code: inviteCode() || null });
      if (moiTel === tel) codeEnvoyeLe = Date.now();
      return '';
    } catch (err) {
      console.warn('Code du numéro', err);
      const c = String(err?.code || '').replace('functions/', '');
      // Le serveur ne voit aucun lien avec une famille (lien d'invitation changé entre-temps…) : pas de SMS, l'étape
      // est passée, le code sera demandé à l'entrée dans la famille.
      if (c === 'permission-denied') return SANS_FAMILLE;
      if (c === 'already-exists') return telDejaPris(sansStatut(err));
      return texteErreurCodeTel(err);
    }
  }).finally(() => { envoiCodeMoi = null; finie(); });
  if (moiTel !== tel) return; // réponse pour le numéro d'avant
  if (erreur === SANS_FAMILLE) { if (!$('view-moi-tel').hidden) apresTelMoi(); return; }
  if (erreur === undefined || $('view-moi-tel').hidden) return;
  // Une sortie si le SMS n'arrive pas : « Je le ferai plus tard », après un nouvel envoi ou un envoi raté.
  if (erreur || encore) $('moi-code-plus-tard').hidden = false;
  if (erreur) { erreurCodeMoi(erreur); return; }
  codeMoiMort(false);
  if (encore) $('moi-code').value = ''; // premier envoi : ce qui est déjà tapé (SMS lu avant la réponse du serveur) reste
  if (encore || !$('moi-code').value) codeMoiTape();
  garderBrouillonMoi();
  attenteRenvoi(b);
}
function showMoiTel(tel) {
  moiTel = tel;
  $('moi-tel-numero').textContent = tel;
  $('moi-code').value = '';
  codeMoiTape();
  codeMoiMort(false);
  $('moi-code-plus-tard').hidden = true;
  show('view-moi-tel');
  // Un code déjà parti pour ce numéro il y a moins d'une minute (retour sur l'étape), ou page rechargée le temps de
  // lire le SMS : pas de nouveau SMS, « Renvoyer un code » est là.
  const b = $('moi-code-renvoyer');
  const brouillon = brouillonLire(MOI_BROUILLON_KEY, authUser?.uid);
  const deja = brouillon?.codeTel === tel && Date.now() - brouillon.codeLe < 10 * 60_000;
  if (deja && !(b.dataset.tel === tel)) { codeEnvoyeLe = brouillon.codeLe; b.dataset.envoyeA = tel; }
  b.dataset.tel = tel;
  if (deja || Date.now() < codeEnvoyeLe + ATTENTE_CODE_MS && b.dataset.envoyeA === tel) attenteRenvoi(b);
  else envoyerCodeMoi(false);
  garderBrouillonMoi();
}
// Les six cases suivent ce qui est tapé ; « Valider » est gris tant que les six chiffres n'y sont pas.
function codeMoiTape() {
  const c = chiffresDuCode($('moi-code').value);
  $('moi-code').value = c;
  peindreCases($('moi-code'));
  erreurCodeMoi('');
  $('moi-code-valider').classList.toggle('incomplet', c.length !== 6);
}
// Au 6e chiffre, le code part tout seul, comme celui reçu par e-mail (Tanguy, 31/12). « Valider » reste.
$('moi-code').addEventListener('input', () => {
  codeMoiTape();
  if ($('moi-code').value.length === 6 && !$('moi-code-valider').hidden) $('moi-code-valider').click();
});
const manqueChiffres = (n) => (n > 1 ? `Il manque ${n} chiffres` : 'Il manque 1 chiffre');
$('form-moi-tel').addEventListener('submit', async (e) => {
  e.preventDefault();
  if ($('view-moi-tel').hidden || $('moi-code-valider').hidden) return;
  erreurCodeMoi('');
  let mort = false;
  let essaye = false;
  const demande = moiTel;
  const erreur = await occupe($('moi-code-valider'), 'Vérification…', async () => {
    const code = $('moi-code').value.replace(/\D/g, '');
    if (!code) return 'Tapez le code reçu par SMS';
    if (code.length !== 6) return manqueChiffres(6 - code.length);
    essaye = true;
    const tel = moiTel;
    try {
      const r = (await fonctionCodeTel('verifierCodeTelephone', { fid: session?.fid || fidFicheMoi || null, code })).data || {};
      if (!r.ok) { mort = !(r.restants > 0); return mort ? 'Ce code n\'est plus valable' : 'Ce n\'est pas le bon code'; }
      noterTelVerifieIci(tel);
      return '';
    } catch (err) {
      const c = String(err?.code || '').replace('functions/', '');
      if (c === 'already-exists') return telDejaPris(sansStatut(err));
      mort = ['deadline-exceeded', 'failed-precondition', 'resource-exhausted'].includes(c);
      return mort ? 'Ce code n\'est plus valable' : 'Le code n\'a pas pu être vérifié. Vérifiez la connexion, puis réessayez.';
    }
  });
  if (erreur === undefined || $('view-moi-tel').hidden || moiTel !== demande) return;
  if (erreur) {
    codeMoiMort(mort);
    // Mauvais code : les cases se vident, sinon les chiffres retapés ne s'y mettaient pas (comme le code par e-mail).
    if (essaye && !/connexion/.test(erreur)) { $('moi-code').value = ''; codeMoiTape(); }
    erreurCodeMoi(erreur);
    if (essaye) $('moi-code-plus-tard').hidden = false; // code refusé : une sortie
    return;
  }
  toast('Numéro vérifié');
  apresTelMoi();
});
$('moi-code-renvoyer').addEventListener('click', () => envoyerCodeMoi());
// « Modifier mon numéro » et la flèche : la page du numéro, tout le reste gardé. Le clavier ne s'ouvre pas tout seul.
for (const id of ['moi-code-modifier', 'moi-code-retour']) $(id).addEventListener('click', () => allerPageMoi('tel'));
$('moi-code-plus-tard').addEventListener('click', () => { if (!$('view-moi-tel').hidden) apresTelMoi(); });

// Bouton occupé pendant une demande au serveur : grisé, son mot change (« Vérification… »), jamais deux fois.
async function occupe(bouton, mot, faire) {
  if (bouton.disabled) return undefined;
  const texte = bouton.textContent;
  bouton.disabled = true;
  bouton.textContent = mot;
  try { return await faire(); } finally { bouton.disabled = false; bouton.textContent = texte; }
}

// Fenêtres du numéro (Tanguy, 17/12 : la tuile « Appeler » n'est plus grisée, elle ouvre ces fenêtres) : le numéro,
// puis le code reçu par SMS. Les mêmes que la carte de l'accueil, pour qui touche « Appeler » ou enregistre dans Profil.
function champFenetre(id, type, mode, indice, valeur = '') {
  const corps = document.createElement('div');
  corps.className = 'tel-code';
  const champ = document.createElement('input');
  Object.assign(champ, { id, type, inputMode: mode, placeholder: indice, value: valeur, spellcheck: false });
  champ.setAttribute('autocorrect', 'off');
  champ.setAttribute('aria-label', indice);
  if (id === 'fen-code') { champ.autocomplete = 'one-time-code'; champ.maxLength = 7; } else champ.autocomplete = 'tel';
  const err = document.createElement('p');
  err.className = 'error';
  err.hidden = true;
  corps.append(champ, err);
  return { corps, champ, err };
}
async function fenetreMonNumero() {
  const nom = nomDuProche() || 'votre proche';
  const { corps, champ, err } = champFenetre('fen-tel', 'tel', 'tel', '06 12 34 56 78');
  const r = await fenetreChamp('Votre numéro de portable',
    `Pour ${queOuQu(nom)}${nom} puisse vous appeler. Vous recevrez un code par SMS.`,
    corps, [
      { label: 'Recevoir le code par SMS', cls: 'primary', action: (b, api) => occupe(b, 'Envoi…', async () => {
        showError(err, '');
        const tel = telPropre(champ.value);
        if (!tel) { showError(err, champ.value.trim() ? TEL_INVALIDE : TEL_MANQUANT); return; }
        const ouverte = session;
        const pris = await telPrisPar(tel).catch(() => '');
        if (pris) { showError(err, telDouble(pris)); return; }
        const fid = ouverte?.fid;
        const erreur = await demanderCodeTel(tel, { ouverte });
        if (erreur) { showError(err, erreur); return; }
        rememberTel(tel);
        if (session?.fid !== fid) { api.fermer(false); return; } // une notification a ouvert l'autre famille
        if (telAVerifier()) api.fermer('code'); else api.faite(...NUMERO_VERIFIE());
      }) },
    ], 'phone', { scene: sceneNumero({ nom, photo: photoTablette() }) });
  if (r === 'code') fenetreCodeTel();
}
// Le numéro vient d'être confirmé : dit dans la fenêtre où l'on a tapé le code.
const NUMERO_VERIFIE = () => ['Numéro vérifié', `${nomDuProche() || 'Votre proche'} peut maintenant vous appeler.`];
async function fenetreCodeTel() {
  const aVerif = telAVerifier();
  if (!aVerif) return;
  const { corps, champ, err } = champFenetre('fen-code', 'text', 'numeric', 'Code à 6 chiffres');
  let renvoyer = null;
  const attendre = () => { if (!renvoyer) renvoyer = [...document.querySelectorAll('.dialog-back:not(.closing) .dialog button')].find((x) => x.textContent.startsWith('Renvoyer')); if (renvoyer) attenteRenvoi(renvoyer); };
  setTimeout(attendre, 0);
  // Au 6e chiffre, il part tout seul ; refusé, il ne repart que si on le change.
  champ.addEventListener('input', () => {
    if (champ.value.replace(/\D/g, '').length === 6) [...document.querySelectorAll('.dialog-back:not(.closing) .dialog button')].find((x) => x.textContent === 'Valider')?.click();
  });
  await fenetreChamp('Tapez le code reçu par SMS', `Code envoyé par SMS au ${aVerif.replace(/ /g, '\u00a0')}.`,
    corps, [
      { label: 'Valider', cls: 'primary', action: (b, api) => occupe(b, 'Vérification…', async () => {
        showError(err, '');
        const erreur = await verifierCodeTel(champ.value);
        if (erreur) showError(err, erreur); else api.faite(...NUMERO_VERIFIE());
      }) },
      { label: 'Renvoyer un code', cls: 'secondary', action: (b, api) => occupe(b, 'Envoi…', async () => {
        showError(err, '');
        const erreur = await demanderCodeTel(telAVerifier());
        if (erreur) showError(err, erreur); else api.texte(`Nouveau code envoyé par SMS au ${aVerif.replace(/ /g, '\u00a0')}.`);
      }).then(() => attenteRenvoi(b)) },
    ], 'phone', { scene: sceneCode() });
}
// « Confirmez votre numéro » en petite fenêtre à l'ouverture (Tanguy, 23/12 : son frère n'avait pas vu la carte, il
// faisait ce qu'il voulait sans la regarder). Une phrase et un bouton ; « Plus tard » la ferme et la carte reste sur
// l'accueil. Une fois par jour au plus et par téléphone, seulement sur l'accueil libre (pas par-dessus le petit guide,
// un appel ou une autre fenêtre : elle attend alors l'ouverture suivante), jamais juste après un code demandé.
const CLE_FENETRE_TEL = 'papote.fenetreTel';
const FENETRE_TEL_APRES_MS = 1200; // après les fenêtres de l'ouverture (petit guide, « Réglons la tablette »…)
const FENETRE_TEL_CODE_RECENT_MS = 10 * 60_000;
function fenetreTelOuverture() {
  const ouverte = session;
  const depuis = performance.now();
  // Les fiches du serveur d'abord (8 s au plus) : « Réglons la tablette » et le petit guide en dépendent, ils passent
  // avant elle même sur un réseau lent (lot du 23/12 : elle s'ouvrait à leur place, et sur la question d'appel).
  Promise.race([membresServeur, new Promise((ok) => { setTimeout(ok, 8000); })]).then(() => setTimeout(async () => {
    if (session !== ouverte || !session?.member || !accueilLibre()) return;
    // Un geste déjà commencé (« Appel vidéo » qui attend le serveur, appel qui démarre) ou « Réglons la tablette »
    // encore dû : elle attend l'ouverture suivante, comme par-dessus une autre fenêtre.
    // La personne a déjà touché l'écran depuis l'ouverture (fiches lentes à venir) : elle ne vient pas sous son doigt.
    if (dernierGeste > depuis || callStarting || $('tile-call').classList.contains('tile-attente') || $('tile-call').classList.contains('tile-demande')) return;
    if (!window.PapoteNatif && introAFaire()) return;
    if (!(telAVerifier() || telEnGrace()) || session.family?.abonnement?.statut === 'resilie') return;
    if (Date.now() < codeEnvoyeLe + FENETRE_TEL_CODE_RECENT_MS) return;
    const cle = `${session.uid}|${new Date().toLocaleDateString('fr-CA')}`;
    try {
      if (localStorage.getItem(CLE_FENETRE_TEL) === cle) return;
      localStorage.setItem(CLE_FENETRE_TEL, cle);
    } catch (e) { return; }
    fenetreConfirmerNumero();
  }, FENETRE_TEL_APRES_MS));
}
// « Confirmez votre numéro » : à l'ouverture (ci-dessus) et au toucher de la carte de l'accueil.
async function fenetreConfirmerNumero() {
  const ouverte = session;
  const nom = nomDuProche() || 'votre proche';
  const tel = telPropre(session.member.telephone) || telAVerifier();
  const err = Object.assign(document.createElement('p'), { className: 'error', hidden: true });
  err.setAttribute('role', 'alert');
  const r = await fenetreChamp('Confirmez votre numéro', `Pour ${queOuQu(nom)}${nom} puisse vous appeler.`, err, [
    { label: 'Recevoir le code', cls: 'primary', action: (b, api) => occupe(b, 'Envoi…', async () => {
      showError(err, '');
      const erreur = await demanderCodeTel(tel);
      if (erreur) showError(err, erreur);
      else if (session?.fid !== ouverte?.fid) api.fermer(false);
      else if (telAVerifier()) api.fermer('code');
      else api.faite(...NUMERO_VERIFIE()); // déjà confirmé à l'inscription, sur un autre téléphone : posé tout de suite
    }) },
    { label: 'Plus tard', value: false, cls: 'link' },
  ], 'phone', { scene: sceneNumero({ nom, photo: photoTablette() }) });
  if (r === 'code' && session === ouverte) fenetreCodeTel();
}

// Ce que la page « Configurer votre téléphone » (configurer.js) doit savoir de la famille et de ce compte.
function configurationTelephone() {
  return {
    uid: session?.uid,
    nom: nomDuProche() || session?.family?.name || '',
    photo: () => photoTablette(),
    monNumero: () => telPropre(session?.member?.telephone),
    sansNumero: () => savedTel() === SANS_TEL,
    ajouterNumero: () => (telAVerifier() ? fenetreCodeTel() : fenetreMonNumero()),
    contactAFaire: () => {
      const tel = numeroTablette();
      return !!(session?.fid && tel && session.member && session.member.role !== 'tablette'
        && session.family?.abonnement?.statut !== 'resilie' && lireContact()[session.fid] !== tel);
    },
    telTablette: () => numeroTablette(),
    noterContact: () => { noterContact(session.fid, numeroTablette()); renderContact(); },
    notifsAutorisees: () => {
      notifsNativesAutorisees();
      if (!session) return null;
      return enablePush(fidsDuCompte(), session.uid).then(() => { etatNotifs = etatAutorisationNotifs(); }).catch(() => {});
    },
  };
}

// « Enregistrez le numéro de Mamie Emma » sur l'accueil (M8, Tanguy 12/11) : ses appels arrivent du numéro de la
// carte SIM, que beaucoup ne décrochent pas s'il est inconnu. Fermé une fois sur ce téléphone, revient si le numéro change.
const CONTACT_KEY = 'papote.contactTablette';
function lireContact() { try { return JSON.parse(localStorage.getItem(CONTACT_KEY) || '{}') || {}; } catch (e) { return {}; } }
function noterContact(fid, tel) {
  const v = lireContact();
  v[fid] = tel;
  try { localStorage.setItem(CONTACT_KEY, JSON.stringify(v)); } catch (e) { /* rien : la carte reviendra simplement */ }
}
function renderContact() {
  const tel = numeroTablette();
  // Proche sans numéro : la tablette ne l'appellera jamais, la carte n'a pas de sens pour lui.
  const suite = !!contactSuiteVue && contactSuiteVue.fid === session?.fid && contactSuiteVue.tel === tel;
  // Abonnement arrêté : la tablette n'appelle plus, « Enregistrez son numéro » ne sert plus à rien (passe du 09/12) ;
  // après un décès non plus, même si l'abonnement court encore quelques semaines.
  const voir = !!(session?.fid && tel && session.member && session.member.role !== 'tablette'
    && session.family?.abonnement?.statut !== 'resilie' && !enDeuil()
    && telPropre(session.member.telephone) && (lireContact()[session.fid] !== tel || suite));
  // La ligne s'efface avec sa carte (la place des cartes glisse depuis sa hauteur), jamais avant : les tuiles
  // auraient sauté. Revenue pour un nouveau numéro, la carte repart sans elle.
  if (voir && !suite) $('contact-suite').hidden = true;
  badgeDu('contact-encart', voir);
  if (!voir) return;
  $('contact-sous').textContent = 'Pour reconnaître ses appels';
}
// Carte compacte (Tanguy, 23/12) : le numéro et les deux boutons d'avant dans une petite fenêtre. Le numéro d'un
// seul tenant, jamais coupé en fin de ligne (testeur, V13 du 17/11).
$('contact-encart').addEventListener('click', async () => {
  const tel = numeroTablette();
  if (!tel || !session?.fid) return;
  const fid = session.fid;
  const nom = session.family.name;
  const numero = tel.replace(/ /g, '\u00a0');
  const r = await fenetreChamp('Reconnaissez ses appels',
    `${nom} vous appelle du ${numero}. Enregistrez-le dans vos contacts.`, null, [
      { label: 'Enregistrer', cls: 'primary', action: (b, api) => {
        enregistrerContact(nom, tel, b);
        noterContact(fid, tel);
        setTimeout(() => { api.fermer('oui'); renderContact(); }, 600);
      } },
      { label: 'C\'est déjà fait', value: 'fait', cls: 'link' },
    ], 'user-plus', { gras: numero, scene: sceneContact({ nom, photo: photoTablette(), tel }) });
  if (r !== 'fait' || session?.fid !== fid) return;
  contactSuiteVue = null;
  noterContact(fid, tel);
  renderContact();
  toast('C\'est noté.');
});

// Alerte « n'a pas vu vos 3 derniers envois » posée par le serveur (families/{fid}.alerteNonVus = { le, depuis, nombre })
// et toujours d'actualité : aucun signe de vie (toucher ou visage) depuis.
function nonVusEnCours(dernierSigne) {
  const a = session.family?.alerteNonVus;
  if (!a || !a.depuis) return false;
  return !(dernierSigne > toDate(a.depuis).getTime() + 1000);
}

// Ce que dit l'accueil sur l'état de la tablette pendant une fin ou un remplacement : null = rien de spécial (les
// avertissements habituels), '' = rien du tout. eteinte : hors ligne ou débranchée.
function texteFin(eteinte) {
  const fam = session.family;
  const etat = fam?.fin?.etat;
  if (etat === 'panne') {
    // 6e passe (10/12) : l'étiquette part à l'adresse de la commande seulement. Un simple proche, ou un responsable qui
    // n'a pas commandé, lisait « Renvoyez-la avec l'étiquette reçue par e-mail » sans avoir rien reçu.
    return eteinte ? 'Tablette déclarée en panne. Le bon de retour offert est dans l\'e-mail de la personne qui a commandé. La nouvelle part dès que nous recevons l\'ancienne.' : null;
  }
  // Pause hospitalisation notée par Papote, tant que sa date n'est pas passée (4e passe, 10/12) : l'accueil disait
  // « Aucun signe de Mamie depuis 5 jours. Un petit appel ? » ou « demandez à Mamie de la brancher » pendant qu'elle
  // était à l'hôpital. Allumée : rien à dire ; éteinte : on ne s'en inquiète pas.
  if (etat === 'hospitalisation' && Number(fam.fin.jusqua) > Date.now()) {
    return eteinte ? `Pause hospitalisation jusqu'au ${sansAnnee(dateLongue(new Date(Number(fam.fin.jusqua))))}. Pas d'inquiétude si la tablette reste éteinte.` : '';
  }
  if (etat === 'deces' || etat === 'retour' || fam?.abonnement?.statut === 'resilie') {
    // Tablette encore allumée : on n'en dit rien (ni batterie ni forfait). Rangée : on ne s'en inquiète pas.
    return eteinte && etat !== 'deces' ? 'La tablette est hors ligne. C\'est normal si elle est déjà rangée pour le retour.' : '';
  }
  return null;
}

// La réponse du serveur tarde vraiment : plus de 3 s qu'on l'attend, et le téléphone a du réseau.
const MISE_A_JOUR_MS = 3000;
let attenteDepuis = 0; // posé par abonnerMembres et au retour du réseau
let attenteTimer = null;
function attendreMiseAJour() {
  attenteDepuis = Date.now();
  clearTimeout(attenteTimer);
  attenteTimer = setTimeout(() => { if (session && membresDuCache) renderActivity(); }, MISE_A_JOUR_MS + 50);
}
const miseAJourLongue = () => $('hors-ligne-bandeau').hidden && Date.now() - attenteDepuis >= MISE_A_JOUR_MS;
new MutationObserver(() => { attendreMiseAJour(); if (session) renderActivity(); }).observe($('hors-ligne-bandeau'), { attributes: true, attributeFilter: ['hidden'] });

function renderActivity() {
  majAnnonce();
  renderTabletChip();
  renderCallTile(); // « Tablette hors ligne » suit la pastille, minute par minute
  renderTuileTelephone();
  renderContact();
  renderNumeroMamie(); // nom changé, abonnement arrêté
  renderWifi();
  const el = $('activity');
  const latest = (field) => Math.max(0, ...tabletMembers.map((m) => (m[field] ? toDate(m[field]).getTime() : 0)));
  const online = latest('lastOnline');
  // Dernier signe de vie : toucher ou visage vu (Tanguy, 21/11 : ne pas toucher n'est pas grave si rien n'a été reçu).
  const active = Math.max(latest('lastActive'), latest('lastSeen'));
  // Ni l'Aide ni Notifications ne répètent l'état de la tablette (Tanguy, 24/11) : il est sur l'accueil.
  const copies = [];
  if (!online) { el.hidden = true; copies.forEach((id) => { $(id).hidden = true; }); return; }
  const name = session.family.name;
  // L'heure du serveur, comme la pastille : un téléphone en avance annonçait en rouge « La tablette ne répond plus » (25/12).
  const now = heureServeur();
  el.hidden = false;
  el.classList.remove('warn', 'calme', 'attente', 'forfait', 'une-ligne');
  ouvrirBandeau = null;
  el.removeAttribute('role');
  el.removeAttribute('tabindex');
  // Batterie : envoyée par la tablette ({ level, charging, unpluggedAt }).
  const battery = tabletMembers.filter((m) => m.battery && m.lastOnline)
    .sort((a, b) => toDate(b.lastOnline) - toDate(a.lastOnline))[0]?.battery;
  // Fin ou remplacement en cours (families/{fid}.fin, functions/colis-famille.js ; ou abonnement arrêté) : la tablette
  // est peut-être déjà dans son carton. 3e passe « états de transition » (10/12) : l'accueil disait en rouge « La
  // tablette ne répond plus… demandez à Mamie de la brancher » ou « Pensez à rebrancher son chargeur », même après
  // un décès. Les alertes du serveur sont déjà coupées dans ces cas-là (alertes.finEnCours) : l'appli dit pareil.
  const fin = texteFin(now - online > enLigneMs() || (battery && battery.charging === false));
  if (fin !== null) {
    el.classList.add('calme');
    el.textContent = fin;
    el.hidden = !fin;
  } else if (now - online > enLigneMs() && membresDuCache && !miseAJourLongue()) {
    // Retour sur l'appli : la réponse arrive presque toujours en moins de 3 s. La phrase passait en un éclair et faisait
    // sauter toutes les tuiles. Sans réseau, « Pas de connexion » est déjà écrit en haut (31/12). La pastille, elle, est grise.
    el.hidden = true;
    return;
  } else if (now - online > enLigneMs() && membresDuCache) {
    // Données pas encore confirmées par le serveur (retour sur l'app) : on ne crie pas au loup.
    // Point bleu (Tanguy, 10/12) : le vert veut dire « tout va bien », et on ne le sait pas encore.
    el.classList.add('attente');
    el.textContent = "Mise à jour de l'état de la tablette…";
  } else if (now - online > enLigneMs() && coupeeParForfait()) {
    // Forfait « internet coupé » épuisé : pas de panique « ne répond plus », la vraie raison et la date.
    el.classList.add('calme');
    const f = coupeeParForfait();
    poserBandeau(el, 'Forfait internet de la tablette épuisé', () => fenetreBandeau({
      icone: 'forfait', titre: 'La tablette n\'a sans doute plus internet',
      texte: 'Son forfait est épuisé : elle reviendra toute seule le jour où il repart.',
      lignes: [
        { icone: 'forfait', nom: 'Forfait internet', valeur: `${enGoOuMo(f.conso)} sur ${enGoOuMo(f.plafond)}` },
        { icone: 'agenda', nom: 'Il repart', valeur: `le ${f.fin}` },
        { icone: 'chrono', nom: 'Dernier signe', valeur: ilYACourt(online) },
      ],
    }, true));
  } else if (now - online > enLigneMs() && tabletMembers.some((m) => m.alerteRetenue)) {
    // Muette en même temps que beaucoup d'autres : sans doute une panne de Papote (functions/panne-tablettes.js, 25/12).
    // On ne demande pas à Mamie de brancher sa tablette.
    el.classList.add('calme');
    poserBandeau(el, 'Plusieurs tablettes ne répondent plus', () => fenetreBandeau({
      icone: 'chrono', titre: 'Plusieurs tablettes ne répondent plus',
      texte: `Le problème vient sans doute de Papote, pas de chez ${name}. En attendant, vous pouvez essayer par téléphone.`,
      lignes: [{ icone: 'chrono', nom: 'Dernier signe', valeur: ilYACourt(online) }],
    }, true));
  } else if (now - online > enLigneMs()) {
    // Une ligne en rouge ; la toucher ouvre « Que faire ? » (Tanguy, 20/11 puis 14/12), qui dit depuis quand et les
    // trois choses à faire.
    el.classList.add('warn');
    poserBandeau(el, 'La tablette ne répond plus', async () => {
      if (await queFaireTablette(name, ago(online).replace('il y a ', '')) === 'depanner' && !papoteAller('depanner')) openPage('settings', false);
    });
  } else if (battery && battery.charging === false && battery.unpluggedAt) {
    // Débranchée (tablette 2.50+) : unpluggedAt est posé dès que le chargeur est retiré.
    el.classList.add('warn');
    const depuis = dureeCourte(toDate(battery.unpluggedAt).getTime());
    const aLInstant = !depuis;
    poserBandeau(el, aLInstant ? 'Tablette débranchée à l\'instant' : `Tablette débranchée depuis ${depuis}`, () => fenetreBandeau({
      icone: 'plug', titre: 'La tablette est débranchée', texte: 'Pensez à rebrancher son chargeur.',
      lignes: [
        { icone: 'plug', nom: 'Débranchée', valeur: aLInstant ? 'à l\'instant' : `depuis ${depuis}` },
        ...(Number.isFinite(battery.level) ? [{ icone: 'batterie', nom: 'Batterie', valeur: `${battery.level} %` }] : []),
      ],
    }, true));
  } else if (battery && battery.level < 15 && !battery.charging) {
    el.classList.add('warn');
    poserBandeau(el, `Batterie de la tablette faible : ${battery.level} %`, () => fenetreBandeau({
      icone: 'batterie', titre: 'La batterie est faible', texte: 'Pensez à brancher la tablette.',
      lignes: [{ icone: 'batterie', nom: 'Batterie', valeur: `${battery.level} %` }, { icone: 'plug', nom: 'Chargeur', valeur: 'Débranché' }],
    }, true));
  } else if (forfaitTablette()?.pourCent >= FORFAIT_ALERTE) {
    // Ton calme (Tanguy, 5/11) : une information, pas une alerte rouge. Une seule ligne, qu'on touche pour le détail.
    el.classList.add('calme', 'forfait');
    poserBandeau(el, ligneForfait(forfaitTablette()), () => {
      const f = forfaitTablette();
      // Appels sans image (80 %) : mieux vaut l'appeler par téléphone, ça ne coûte rien au forfait.
      if (f) fenetreBandeau(etatForfait(f), f.niveau >= 3);
    });
  } else if (nonVusEnCours(active)) {
    // 3 envois ou rappels de suite pas vus (functions/alertes.js alerteNonVus, qui a aussi prévenu les responsables).
    el.classList.add('warn');
    const n = session.family.alerteNonVus.nombre || 3;
    poserBandeau(el, `${n} envois pas encore vus`, () => fenetreBandeau({
      icone: 'oeil-barre', titre: `${name} n'a pas vu vos ${n} derniers envois`, texte: 'Un petit appel ?',
      lignes: [
        { icone: 'oeil-barre', nom: 'Envois pas vus', valeur: `${n}` },
        ...(active ? [{ icone: 'chrono', nom: 'Dernier signe', valeur: ilYACourt(active) }] : []),
      ],
    }, true));
  } else if (active && now - active >= joursPasVue() * 86400_000) {
    // Aucun signe de vie depuis le nombre de jours réglé (« Tablette pas utilisée », 5 par défaut) : la même règle que
    // l'alerte envoyée aux responsables.
    el.classList.add('warn');
    const jours = joursTexte(Math.floor((now - active) / 86400_000));
    poserBandeau(el, `Aucun signe depuis ${jours}`, () => fenetreBandeau({
      icone: 'chrono', titre: `Aucun signe ${deOuD(name)}${name} depuis ${jours}`,
      texte: 'Personne n\'a touché la tablette ni n\'est passé devant. Un petit appel ?',
      lignes: [
        { icone: 'chrono', nom: 'Dernier signe', valeur: ilYACourt(active) },
        { icone: 'wifi', nom: 'Tablette', valeur: 'En ligne' },
      ],
    }, true));
  } else {
    // Tout va bien : rien à dire (Tanguy, 24/11 : « il vaut mieux aucune info »). Avant : « Tablette en ligne.
    // Mamie était devant la tablette hier à 20:22 », qui inquiétait pour rien.
    el.hidden = true;
    copies.forEach((id) => { $(id).hidden = true; });
    return;
  }
  // Même état de la tablette en haut de Notifications, sans les mots du bouton « Que faire ? » (là-bas ce n'est pas
  // un bouton : ils restaient collés au bout de la phrase).
  const sansBouton = el.cloneNode(true);
  sansBouton.querySelectorAll('button').forEach((b) => b.remove());
  for (const id of copies) {
    $(id).hidden = false;
    $(id).classList.toggle('warn', el.classList.contains('warn'));
    $(id).classList.toggle('calme', el.classList.contains('calme'));
    $(id).textContent = sansBouton.textContent.trim();
  }
}

setInterval(() => { if (session) renderActivity(); }, 60_000);

// ---------- Démarrage ----------

// ---------- Vos informations : prénom, genre, photo, numéro, anniversaire ----------
// Une seule fois, juste après l'inscription ; gardées sur ce téléphone puis écrites sur ma fiche dans chaque famille.
// Aucune tablette ne se relie depuis l'appli (Tanguy 12/11, A29) : elle entre seule dans la famille de sa commande.

const PRENOM_KEY = 'papote.prenom';
// Mon numéro de téléphone (obligatoire depuis le 29/10 : la tablette appelle ses proches par la carte SIM,
// et n'accepte que les appels des numéros de la famille) : gardé sur ce téléphone puis écrit dans members/{uid}.telephone.
const TEL_KEY = 'papote.telephone';
function savedTel() { try { return localStorage.getItem(TEL_KEY) || ''; } catch (e) { return ''; } }
// « Je n'ai pas de numéro, ou je vis à l'étranger » coché dans « Vos informations » (M5) : rien n'est écrit sur la fiche.
const SANS_TEL = 'aucun';
const telGarde = () => (savedTel() === SANS_TEL ? '' : savedTel());
function rememberTel(t) { try { localStorage.setItem(TEL_KEY, t); } catch (e) { /* rien */ } }
// « 06 12 34 56 78 », « +33 6 12 34 56 78 », « 0033 7… » : seulement un portable français, rendu « 06 12 34 56 78 ».
// Rien d'autre (étranger, fixe, numéro spécial) : la tablette appelle et envoie ses SMS dans le forfait, jamais au-delà (Tanguy, 29/10).
function telPropre(v) {
  let t = String(v || '').replace(/[^\d+]/g, '');
  if (t.startsWith('+')) t = t.slice(1);
  else if (t.startsWith('00')) t = t.slice(2);
  if (t.startsWith('33')) t = `0${t.slice(2).replace(/^0/, '')}`;
  if (!/^0[67]\d{8}$/.test(t)) return '';
  return t.replace(/(\d{2})(?=\d)/g, '$1 ');
}
const TEL_MANQUANT = 'Indiquez votre numéro de portable.';
// Deux proches d'une même famille n'ont jamais le même numéro (Tanguy, 13/11) : la tablette reconnaît chacun par le sien.
// Les règles Firestore ne peuvent pas le vérifier : l'appli lit les fiches de la famille avant d'écrire un numéro
// (Profil, et juste après l'entrée dans la famille) ; l'admin montre un doublon resté (functions/tel-unique.js).
// Le message dit quoi faire (Tanguy 17/11) : son propre numéro, ou, dans « Vos informations », la case sans numéro.
const telDouble = (prenom, caseSansTel = false) => `Ce numéro est déjà celui ${deOuD(prenom)}${prenom} dans la famille. Indiquez votre propre numéro de portable${
  caseSansTel ? ', ou laissez le champ vide' : ''}.`;
// Prénom de l'autre proche (pas la tablette, pas moi) qui a déjà ce numéro, sinon ''.
function telPrisDans(membres, tel, uid) {
  const t = telPropre(tel);
  const autre = t && membres.find((m) => m.id !== uid && m.role !== 'tablette' && telPropre(m.telephone) === t);
  return autre ? (String(autre.name || '').trim() || 'quelqu\'un d\'autre') : '';
}
// Lu dans la base au moment d'écrire (pas la liste affichée, qui peut dater ou venir d'une autre famille).
async function telPrisPar(tel) {
  const snap = await getDocs(collection(db, 'families', session.fid, 'members'));
  return telPrisDans(snap.docs.map((d) => ({ id: d.id, ...d.data() })), tel, session.uid);
}
// Juste après l'entrée dans la famille (code famille, invitation, demande acceptée) : le numéro
// donné dans « Vos informations » n'est écrit sur ma fiche que s'il n'est celui d'aucun autre proche. Sinon
// « Vos informations » revient, le numéro refusé et le message affichés, pour en donner un autre (ou cocher
// « Je n'ai pas de numéro »). true si c'est le cas : l'ouverture de la famille s'arrête là.
async function telALEntree() {
  const tel = telGarde();
  if (!session?.member || session.member.role === 'tablette' || telPropre(session.member.telephone) || telAVerifier() || !tel) return false;
  const ici = session;
  let pris;
  try {
    pris = await telPrisPar(tel);
  } catch (err) {
    console.warn('Numéros de la famille illisibles : numéro écrit à la prochaine ouverture', err);
    return false;
  }
  if (session !== ici) return false;
  if (!pris) {
    // Gardé « à vérifier » par le serveur, code envoyé par SMS par Papote (17/12) : la carte de l'accueil attend le code.
    // Déjà confirmé à l'étape d'après « Vos informations » : posé tout de suite ; sinon le code encore valable reste
    // (pas de nouveau SMS) et la carte de l'accueil l'attend.
    demanderCodeTel(tel, { entree: true }).then((erreur) => { if (erreur) console.warn('Code du numéro pas demandé', erreur); });
    return false;
  }
  // Écran d'appel de l'app Android (sans « Vos informations ») : rien n'est écrit, la famille s'ouvre quand même.
  if (window.PapoteNatif) return false;
  stopSession();
  showMoi();
  $('moi-tel').value = telPropre(tel) || tel;
  allerPageMoi('tel');
  erreurMoi(telDejaPris(pris));
  return true;
}
// Première installation : la phrase courte (Tanguy, 29/12, piste 1). Dans Réglages, telDouble garde la phrase entière.
const telDejaPris = (prenom) => `C'est déjà le numéro ${deOuD(prenom || 'un')}${prenom || 'un autre proche'}`;
// Ce qui ne va pas dans un numéro tapé ('' s'il est bon) : ce qui manque, ou le bon genre de numéro.
function motTel(v) {
  if (telPropre(v)) return '';
  let c = String(v || '').replace(/[^\d+]/g, '');
  if (!c || c === '+') return 'Tapez votre numéro';
  if (/^(\+|00)33/.test(c)) c = `0${c.replace(/^(\+|00)33/, '')}`;
  if ((c === '0' || /^0[67]/.test(c)) && c.length < 10) return manqueChiffres(10 - c.length);
  return 'Il faut un 06 ou 07 français';
}
// L'erreur d'une page de « Vos informations » : son champ en rose clair, le petit « ! » et la phrase dessous.
function erreurMoi(texte) {
  const champ = { prenom: $('moi-prenom'), photo: null, tel: $('moi-tel'), anniv: document.querySelector('#form-moi .moi-date') }[pageMoi];
  erreurDouce($('moi-error'), champ, texte);
}
const TEL_INVALIDE = 'Numéro incomplet. Il faut 10 chiffres (06 ou 07), ou +33 et 9 chiffres.';
// À la frappe : seulement des chiffres, avec « + » possible en tête ; 10 caractères (06…) ou 12 (+33…), rien d'autre.
// Collé d'une signature d'e-mail ou d'un annuaire : « +33 (0)6 12 34 56 78 » et « 0033 6 12 34 56 78 » donnaient un
// chiffre de trop, et le dernier était coupé : « Numéro incomplet » (5e passe clavier, 10/12). Ramenés à +33 6….
function telALaFrappe(el) {
  let v = el.value.replace(/\(\s*0\s*\)/, '');
  if (/^\s*00\s*33/.test(v)) v = v.replace(/^\s*00\s*33/, '+33');
  const plus = v.trimStart().startsWith('+');
  let chiffres = v.replace(/\D/g, '');
  if (plus && /^330\d{9}$/.test(chiffres)) chiffres = `33${chiffres.slice(3)}`;
  const propre = (plus ? `+${chiffres}` : chiffres).slice(0, plus ? 12 : 10);
  if (propre === el.value) return;
  // Numéro proposé avec ses espaces, corrigé au milieu : le curseur reste au même chiffre (sinon il sautait à la fin).
  const place = el.selectionStart === null ? null : el.value.slice(0, el.selectionStart).replace(plus ? /[^\d+]/g : /\D/g, '').length;
  el.value = propre;
  if (place !== null && document.activeElement === el) el.setSelectionRange(place, place);
}
document.addEventListener('input', (e) => {
  if (e.target.type === 'tel' && e.target.autocomplete === 'tel') telALaFrappe(e.target);
}, true);
// « lucas » ou « jean-pierre » tapé tout en minuscules : enregistré « Lucas », « Jean-Pierre » (Tanguy, 07/12 : c'est ce
// prénom que lisent la famille, la tablette et les e-mails). Un prénom qui a déjà une majuscule n'est pas touché (« McKenzie »).
function prenomPropre(p) {
  const t = String(p || '').replace(/\s+/g, ' ').trim();
  return t === t.toLocaleLowerCase('fr-FR') ? t.replace(/(^|[\s-])(\p{Ll})/gu, (m, avant, l) => avant + l.toLocaleUpperCase('fr-FR')) : t;
}
function rememberPrenom(p) { try { localStorage.setItem(PRENOM_KEY, prenomPropre(p)); } catch (e) { /* rien */ } }
function savedPrenom() { try { return localStorage.getItem(PRENOM_KEY) || ''; } catch (e) { return ''; } }

// Je suis une femme / un homme : demandé avec le prénom (installation, rejoindre une famille),
// gardé sur ce téléphone puis écrit dans members/{uid}.genre dès que la famille est ouverte.
const GENRE_KEY = 'papote.genre';
// « Une femme » déjà touché au départ (Tanguy, 14/12 : rien de coché, « pas très beau ») ; un toucher sur « Un homme » le change.
const GENRE_PAR_DEFAUT = 'femme';
const VISAGE_KEY = 'papote.visage';
function savedVisage() { try { return localStorage.getItem(VISAGE_KEY) || ''; } catch (e) { return ''; } }
// Photo retirée dans Profil : notée ainsi, pour ne pas la remettre sur ma fiche à l'ouverture suivante (elle revenait).
const SANS_VISAGE = 'aucune';
const visageGarde = () => (savedVisage() === SANS_VISAGE ? '' : savedVisage());
function rememberVisage(v) { try { localStorage.setItem(VISAGE_KEY, v); } catch (e) { /* rien */ } }
const ANNIV_KEY = 'papote.anniversaire'; // { day, month, year? }
function savedAnniv() { try { return JSON.parse(localStorage.getItem(ANNIV_KEY) || 'null'); } catch (e) { return null; } }
function rememberAnniv(a) { try { localStorage.setItem(ANNIV_KEY, JSON.stringify(a)); } catch (e) { /* rien */ } }
function savedGenre() { try { return localStorage.getItem(GENRE_KEY) || ''; } catch (e) { return ''; } }
function rememberGenre(g) { try { localStorage.setItem(GENRE_KEY, g); } catch (e) { /* rien */ } }
// « Vos informations » gardées sur ce téléphone appartiennent à UN compte (Tanguy 17/11 : déconnecté puis connecté
// avec un autre compte Google, l'autre compte reprenait le prénom, la photo, le numéro et la famille du premier, et
// arrivait sur « Vos informations » avec le numéro du premier refusé en rouge). Autre compte : tout est oublié.
const MOI_DE_KEY = 'papote.moiDe';
// « Vos informations » validées : prénom, photo et genre choisis là sont écrits sur ma fiche même si elle en a déjà
// (Tanguy 17/11 : photo changée après le numéro refusé, seul le numéro était enregistré).
const MOI_A_ECRIRE_KEY = 'papote.moiAEcrire';
function identiteDuCompte(uid) {
  let de = null;
  try { de = localStorage.getItem(MOI_DE_KEY); } catch (e) { return; }
  if (de && de !== uid) {
    for (const cle of [PRENOM_KEY, GENRE_KEY, VISAGE_KEY, ANNIV_KEY, TEL_KEY, MOI_A_ECRIRE_KEY]) {
      try { localStorage.removeItem(cle); } catch (e) { /* rien */ }
    }
    saveFamilyId(null);
    document.querySelectorAll('.genre-choix').forEach((g) => marquerGenre(g, GENRE_PAR_DEFAUT));
  }
  try { localStorage.setItem(MOI_DE_KEY, uid); } catch (e) { /* rien */ }
}
// Déconnexion : tout ce qui est propre au compte est effacé de ce téléphone (audit 17/11). Ce qui est propre au téléphone
// (thème, guide vu, cartes fermées par famille, jeton de l'app Android) reste.
// Écrans de la famille vidés : rien d'elle ne reste dans la page, même caché (déconnexion, retrait de la famille).
function viderEcransFamille() {
  for (const s of document.querySelectorAll('.af-scene')) s.remove(); // petites scènes : elles portent le nom et le visage du proche
  for (const id of ['invite-accroche', 'members', 'invitations', 'photos', 'videos', 'messages', 'notifs', 'birthdays', 'reminders', 'invitations-sent', 'factures-liste', 'sos-ordre-value', 'sos-ordre-liste', 'sos-ordre-annonce', 'sos-ordre-sans', 'opt-raccrocher-sous']) $(id)?.replaceChildren();
  document.querySelectorAll('main img[src^="data:"], main img[src^="blob:"]').forEach((img) => img.removeAttribute('src'));
  zipOublier();
}
// Conversation avec l'assistant (bulle d'aide, mapapote.fr/chat-support.js, gardée 7 jours sur le téléphone) : elle
// parle de la tablette et de l'abonnement de la famille. Elle part à la déconnexion et au retrait de la famille, comme
// le reste (passe sécurité du 04/12 : elle restait lisible par la personne suivante sur ce téléphone, ou par le proche
// retiré). Les clés sont effacées ici aussi, pour que rien ne reste même si la bulle n'est pas chargée (hors ligne).
function oublierChat() {
  try { window.papoteChat?.oublier?.(); } catch (e) { /* bulle pas chargée */ }
  for (const cle of ['papote-support', 'papote-support-suite', 'papote-support-contact', 'papote-support-brouillon',
    'papote-support-demande', 'papote-support-remarque', 'papote-support-image']) {
    try { localStorage.removeItem(cle); } catch (e) { /* rien */ }
    try { sessionStorage.removeItem(cle); } catch (e) { /* rien */ }
  }
}
function oublierCompte() {
  familleLue = null;
  oublierChat();
  zipOublier();
  for (const cle of [PRENOM_KEY, GENRE_KEY, VISAGE_KEY, ANNIV_KEY, TEL_KEY, MOI_A_ECRIRE_KEY, MOI_DE_KEY,
    'papote.codeCommande', 'papote.retourPaiement', 'papote.notifsLues', INVITE_CODE_KEY, `${INVITE_CODE_KEY}.pour`, ATTENTE_KEY, ZIP_FAITS_KEY]) {
    try { localStorage.removeItem(cle); } catch (e) { /* rien */ }
  }
  // Ce qui était commencé (message, « Vos informations », photo choisie, rappel) ne reste pas pour le compte suivant.
  brouillonEcrire(MOI_BROUILLON_KEY, null);
  oublierBrouillons(MESSAGE_BROUILLON_KEY);
  bullesEnRoute.length = 0; // ses envois en attente restent gardés pour lui (mesEnvoisGardes)
  oublierAgendaPartout();
  oublierBrouillonEnvoi();
  $('message-text').value = '';
  $('join-code').value = ''; // le code tapé par ce compte
  messagesAilleurs.clear();
  messagesFamille = null;
  skipInvites = false; // « Plus tard » de ce compte : le suivant voit ses propres invitations
  saveFamilyId(null);
  document.querySelectorAll('.genre-choix').forEach((g) => marquerGenre(g, GENRE_PAR_DEFAUT));
  viderEcransFamille();
  // Textes écrits pour ce compte (prénom, adresse, famille) et photos : réécrits à l'arrivée du compte suivant.
  for (const id of ['tablet-owner-text', 'my-name-value', 'my-tel-value', 'my-genre-value', 'account-email', 'phone-push-text', 'phone-pause-text',
    'family-title', 'family-switch', 'contact-titre', 'family-name-value', 'rappels-photos-text', 'anniv-soi-de']) if ($(id)) $(id).textContent = '';
  document.querySelectorAll('.grand-name, .grand-name-maj').forEach((e) => { e.textContent = ''; });
  document.querySelectorAll('main img[src^="data:"], main img[src^="blob:"]').forEach((img) => img.removeAttribute('src'));
  for (const id of ['moi-prenom', 'moi-tel', 'my-name', 'my-tel', 'family-name']) if ($(id)) $(id).value = '';
  authUser = null;
}
const moiAEcrire = () => { try { return localStorage.getItem(MOI_A_ECRIRE_KEY) === '1'; } catch (e) { return false; } };
// Revenu sur ce téléphone après un autre compte : mon anniversaire est relu dans l'agenda de ma famille
// (le reste revient de ma fiche, connaitMoi) ; « Vos informations » ne redemande rien.
async function retrouverAnniv(memberships) {
  if (savedAnniv()?.year) return;
  const m = memberships.find((x) => x.status !== 'pending');
  if (!m) return;
  try {
    const snap = await getDoc(doc(db, 'families', m.fid, 'birthdays', `membre-${authUser.uid}`));
    const b = snap.exists() ? snap.data() : null;
    if (b?.day && b?.month && b?.year) rememberAnniv({ day: b.day, month: b.month, year: b.year });
  } catch (e) { /* demandé dans « Vos informations » */ }
}
function genreDe(form) { return form.querySelector('.genre-btn[aria-checked="true"]')?.dataset.genre || ''; }
function marquerGenre(form, g) {
  form.querySelectorAll('.genre-btn').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.genre === g)));
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.genre-btn');
  if (!b) return;
  marquerGenre(b.closest('.genre-choix'), b.dataset.genre);
  rememberGenre(b.dataset.genre);
});
document.querySelectorAll('.genre-choix').forEach((g) => marquerGenre(g, savedGenre() || GENRE_PAR_DEFAUT));
// « Vos informations » : une fois, juste après l'inscription (ou repris d'une famille déjà rejointe).
function connaitMoi(memberships) {
  const fiche = memberships.map((m) => m.member).find((m) => m && m.role !== 'tablette' && m.name);
  if (!savedPrenom() && fiche) rememberPrenom(fiche.name);
  const genre = memberships.map((m) => m.member?.genre).find((g) => ['femme', 'homme'].includes(g));
  if (!savedGenre() && genre) rememberGenre(genre);
  const visage = memberships.map((m) => m.member?.face).find(Boolean);
  if (!savedVisage() && visage) rememberVisage(visage);
  // Numéro et date de naissance donnés avant une demande encore en attente (fiche.moi, 14/12).
  const tel = memberships.map((m) => m.member?.telephone || m.member?.moi?.tel).find((t) => telPropre(t));
  if (!savedTel() && tel) rememberTel(telPropre(tel));
  const moi = memberships.map((m) => m.member?.moi).find((x) => x && x.day && x.month && x.year);
  if (!savedAnniv()?.year && moi) rememberAnniv({ day: moi.day, month: moi.month, year: moi.year });
  // Déjà dans une famille (fiche acceptée, avec prénom et « Vous êtes ») : « Vos informations » n'est plus redemandé
  // (Tanguy, 03/12). Sur un téléphone vidé (Safari d'iPhone efface tout après 7 jours sans visite, appli de l'écran
  // d'accueil, téléphone neuf), le formulaire revenait à chaque reconnexion, photo obligatoire, pour qui avait choisi
  // « Je n'ai pas de numéro » ou retiré sa photo. Les cartes de l'accueil rappellent le numéro et la photo.
  // De même pour une demande encore en attente dont la fiche porte déjà le prénom et « Vous êtes » (Tanguy, 14/12 :
  // déconnecté pendant l'attente, puis reconnecté, il a dû tout remplir de nouveau).
  const dejaMembre = memberships.some((m) => m.member && m.member.role !== 'tablette'
    && m.member.name && ['femme', 'homme'].includes(m.member.genre));
  if (dejaMembre && savedPrenom() && savedGenre()) {
    if (!savedTel()) rememberTel(SANS_TEL);
    if (!savedVisage()) rememberVisage(SANS_VISAGE);
    return true;
  }
  return infosMoiGardees();
}
const infosMoiGardees = () => !!savedPrenom() && !!savedGenre() && !!savedVisage() && !!savedAnniv()?.year && !!savedTel();
// « Vos informations » finies dans une autre fenêtre (le lien de l'e-mail en ouvre une nouvelle, et celle d'avant entre
// aussi toute seule) : revenu ici, tout était redemandé (01/01). On entre avec ce qui vient d'être donné. Ouvertes avec
// tout déjà rempli (numéro refusé, à changer) : rien ne bouge.
let moiAFinir = false;
function moiFiniAilleurs() {
  if (!moiAFinir || document.hidden || ($('view-moi').hidden && $('view-moi-tel').hidden) || fenetreMoiOuverte()) return;
  let de = null;
  try { de = localStorage.getItem(MOI_DE_KEY); } catch (e) { return; }
  if (!authUser?.uid || de !== authUser.uid || !infosMoiGardees()) return;
  moiAFinir = false;
  enterApp();
}
const fenetreMoiOuverte = () => !!document.querySelector('.dialog-back:not(.closing)');
// De même l'invitation acceptée, ou la demande faite, dans l'autre fenêtre : celle-ci la proposait encore.
let rejointAilleurs = false;
function suivreAutreFenetre() {
  moiFiniAilleurs();
  if (!rejointAilleurs || document.hidden) return;
  rejointAilleurs = false;
  if (!session && authUser && !fenetreMoiOuverte() && (!$('view-invited').hidden || !$('view-join').hidden)) enterApp();
}
document.addEventListener('visibilitychange', suivreAutreFenetre);
addEventListener('storage', (e) => {
  if (['papote.fid', ATTENTE_KEY].includes(e.key) && e.newValue) rejointAilleurs = true;
  setTimeout(suivreAutreFenetre, 300);
});
// « Vos informations » de ce téléphone, pour la fiche créée par une demande (joinFamily) : genre, photo, et « moi »
// (numéro et date de naissance). Le numéro n'est pas écrit dans « telephone » : il n'y entre qu'à l'arrivée dans la
// famille, une fois vérifié qu'aucun autre proche ne l'a (telALEntree).
function profilPourLaFiche() {
  const p = {};
  if (['femme', 'homme'].includes(savedGenre())) p.genre = savedGenre();
  const v = visageGarde();
  if (v && v.length <= 200000) p.face = v;
  const moi = {};
  const tel = telPropre(telGarde());
  if (tel) moi.tel = tel;
  const a = savedAnniv();
  if (a && Number.isInteger(a.day) && Number.isInteger(a.month) && Number.isInteger(a.year)) Object.assign(moi, { day: a.day, month: a.month, year: a.year });
  if (Object.keys(moi).length) p.moi = moi;
  return p;
}
// Numéro tapé à la commande (24/12), proposé dans « Vos informations » à celui qui a payé, lui seul. Il le confirme par
// le code SMS, le change ou l'efface ; rien n'en est écrit sur sa fiche avant.
let telCommande = '';
// propose, tel : prénom et numéro de celui qui a payé, donnés à la commande (invitation préparée) ; ils restent modifiables.
function showMoi(propose = '', tel = '') {
  moiAFinir = !infosMoiGardees();
  telCommande = savedTel() ? '' : telPropre(tel);
  $('moi-prenom').value = (savedPrenom() || defaultName() || propose).replace(HORS_PRENOM, '').trim().slice(0, 40);
  marquerGenre($('form-moi'), savedGenre() || GENRE_PAR_DEFAUT);
  montrerVisage(visageGarde());
  const a = savedAnniv();
  $('moi-jour').value = a ? String(a.day) : '';
  $('moi-mois').value = a ? String(a.month) : '';
  $('moi-annee').value = a?.year ? String(a.year) : '';
  $('moi-tel').value = telGarde() || telCommande; // « 06 12 34 56 78 », plus facile à relire
  const b = reprendreBrouillonMoi();
  // Page rechargée pendant qu'on lisait le SMS : la page du code, directement.
  const tape = telPropre($('moi-tel').value);
  if (b?.page === 'code' && tape && b.codeTel === tape && lienFamilleIci() && telVerifieIci() !== tape) { pageMoi = 'tel'; showMoiTel(tape); return; }
  // Rechargée pendant que le SMS partait encore : le numéro, pas tout depuis le prénom.
  allerPageMoi(PAGES_MOI[b?.page] ? b.page : b?.page === 'code' && tape ? 'tel' : 'prenom');
}

// Une question par page (Tanguy, 29/12) : prénom, photo, numéro (puis son code SMS, view-moi-tel), anniversaire.
// Chaque page dit à quoi ça sert : ce que le proche verra sur la tablette. « Continuer » est gris tant que ce n'est pas
// rempli ; il se touche quand même et dit ce qui manque. La flèche revient en arrière, les réponses restent.
const PAGES_MOI = {
  prenom: { titre: 'Votre prénom', scene: 'prenom', phrase: (qui) => `${qui} saura que c'est vous.` },
  photo: { titre: 'Votre photo', scene: 'photo', phrase: (qui) => `${qui} vous reconnaîtra tout de suite.` },
  tel: { titre: 'Votre numéro', scene: 'numero', phrase: (qui) => `${qui} pourra vous appeler. Seule la famille le voit.` },
  anniv: { titre: 'Votre anniversaire', scene: 'anniversaire', phrase: (qui) => `${qui} pensera à vous le souhaiter.` },
};
const ORDRE_MOI = Object.keys(PAGES_MOI);
let pageMoi = 'prenom';
const nomPourMoi = () => nomDuProche() || 'Votre proche';
function allerPageMoi(p) {
  pageMoi = p;
  const ou = ORDRE_MOI.indexOf(p);
  $('form-moi').querySelectorAll('[data-moi]').forEach((e) => { e.hidden = e.dataset.moi !== p; });
  [...$('moi-etapes').children].forEach((i, k) => { i.className = k < ou ? 'fait' : k === ou ? 'ici' : ''; });
  $('moi-retour').hidden = ou === 0;
  $('moi-compte').hidden = ou !== 0;
  $('moi-phrase').textContent = PAGES_MOI[p].phrase(nomPourMoi());
  for (const q of ORDRE_MOI) { pageMoi = q; erreurMoi(''); }
  pageMoi = p;
  moiComplet();
  if ($('view-moi').hidden) show('view-moi');
  else { document.activeElement?.blur?.(); dessinerPas('view-moi'); entrer($('form-moi')); window.scrollTo(0, 0); }
  serrerDateMoi();
  garderBrouillonMoi();
}
$('moi-retour').addEventListener('click', () => allerPageMoi(ORDRE_MOI[Math.max(0, ORDRE_MOI.indexOf(pageMoi) - 1)]));
// Âge que la personne aura à son prochain anniversaire (écrit sur la tablette dessinée) ; 0 tant que la date est à choisir.
function ageMoi() {
  const [j, m, a] = ['moi-jour', 'moi-mois', 'moi-annee'].map((id) => Number($(id).value));
  if (!j || !m || !a) return 0;
  const n = new Date();
  const passe = n.getMonth() + 1 > m || (n.getMonth() + 1 === m && n.getDate() > j);
  return n.getFullYear() - a + (passe ? 1 : 0);
}
const dateMoiExiste = () => {
  const d = new Date(Number($('moi-annee').value), Number($('moi-mois').value) - 1, Number($('moi-jour').value));
  return d.getMonth() + 1 === Number($('moi-mois').value);
};
// Brouillon de « Vos informations » : un iPhone recharge souvent la page au retour de l'appareil photo ou de la boîte
// mail (mémoire reprise par Safari). Ce qui était déjà tapé revient (nuit du 02/12 : le prénom et le numéro étaient
// à retaper), même appli fermée entre-temps (04/12). Effacé à « Continuer » et à la déconnexion.
const MOI_BROUILLON_KEY = 'papote-moi-brouillon';
function garderBrouillonMoi() {
  if (!authUser?.uid) return;
  brouillonEcrire(MOI_BROUILLON_KEY, {
    uid: authUser.uid, // le brouillon d'un compte ne revient jamais chez un autre (déconnexion, autre compte)
    prenom: $('moi-prenom').value, tel: $('moi-tel').value,
    jour: $('moi-jour').value, mois: $('moi-mois').value, annee: $('moi-annee').value, genre: genreDe($('form-moi')) || '',
    page: $('view-moi-tel').hidden ? pageMoi : 'code',
    ...(moiTel && codeEnvoyeLe ? { codeTel: moiTel, codeLe: codeEnvoyeLe } : {}),
  });
}
function reprendreBrouillonMoi() {
  try {
    sessionStorage.removeItem(MOI_BROUILLON_KEY); // version d'avant
    const b = brouillonLire(MOI_BROUILLON_KEY, authUser?.uid);
    if (!b) return null;
    if (b.prenom) $('moi-prenom').value = String(b.prenom).replace(HORS_PRENOM, '').slice(0, 40);
    // Numéro de la commande effacé avant le rechargement : il ne revient pas.
    if (b.tel || telCommande) $('moi-tel').value = String(b.tel || '').slice(0, 20);
    for (const [id, v] of [['moi-jour', b.jour], ['moi-mois', b.mois], ['moi-annee', b.annee]]) if (v) $(id).value = String(v);
    if (['femme', 'homme'].includes(b.genre)) marquerGenre($('form-moi'), b.genre);
    return b;
  } catch (e) { return null; }
}
// Numéro et photo facultatifs (Tanguy, 17/12) : laissés vides, « Continuer » demande une fois « Continuer sans… ? ».
// « Ajouter » (en bleu) ferme la fenêtre et amène au champ en cause (la photo d'abord, plus haut) ; « Continuer » passe.
// Nom du proche de la tablette (« Mamie Emma ») dès qu'il est connu : famille ouverte, lien d'invitation, invitation
// par e-mail. Tanguy, 18/12 : son nom plutôt que « la tablette » ou « votre proche ». '' s'il n'est pas encore connu.
let nomInvitationMoi = '';
function nomDuProche() {
  if (session?.family?.name && !session.family.nomAChoisir) return session.family.name;
  return invitePour() || nomInvitationMoi || '';
}
// « Je n'en ai pas » (numéro) : une question, une fois (Tanguy, 17/12 et 29/12). La photo, elle, se passe d'un toucher.
function continuerSansNumero() {
  return fenetreContinuerSans(`Continuer sans numéro ?\n${nomPourMoi()} ne pourra pas vous appeler.\nVous pourrez l'ajouter plus tard dans Réglages.`);
}
let moiEnCours = false;
$('form-moi').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('view-moi').hidden || moiEnCours) return undefined;
  if (pageMoi === 'prenom') {
    if (!/\p{L}/u.test($('moi-prenom').value)) { erreurMoi('Indiquez votre prénom'); $('moi-prenom').focus(); return undefined; }
    return allerPageMoi('photo');
  }
  if (pageMoi === 'photo') return visageGarde() ? allerPageMoi('tel') : menuPhoto('Votre photo', 'moi');
  if (pageMoi === 'tel') {
    const mot = motTel($('moi-tel').value);
    if (mot) { erreurMoi(mot); $('moi-tel').focus(); return undefined; }
    // Numéro pas encore confirmé sur ce téléphone : le code SMS tout de suite (Tanguy, 17/12).
    const tel = telPropre($('moi-tel').value);
    if (lienFamilleIci() && telVerifieIci() !== tel) return showMoiTel(tel);
    return apresTelMoi();
  }
  const manque = [['moi-jour', 'le jour'], ['moi-mois', 'le mois'], ['moi-annee', 'l\'année']].filter(([id]) => !$(id).value).map(([, mot]) => mot);
  if (manque.length === 3) { erreurMoi('Choisissez votre date de naissance'); return undefined; }
  if (manque.length) { erreurMoi(`Il manque ${manque.join(' et ')}`); return undefined; }
  if (!dateMoiExiste()) { erreurMoi('Cette date n\'existe pas'); return undefined; }
  return finirMoi();
});
$('moi-sans').addEventListener('click', async () => {
  if ($('view-moi').hidden || moiEnCours) return;
  if (pageMoi === 'photo') { if (visageGarde()) menuPhoto('Votre photo', 'moi'); else allerPageMoi('tel'); return; }
  moiEnCours = true;
  const choix = await continuerSansNumero().finally(() => { moiEnCours = false; });
  if (choix !== 'continuer' || $('view-moi').hidden) return;
  $('moi-tel').value = '';
  apresTelMoi();
});
// Après le numéro : l'anniversaire, sauf s'il est déjà connu (numéro déjà pris, à changer à l'entrée dans la famille).
function apresTelMoi() {
  if (savedAnniv()?.year && savedPrenom()) return finirMoi();
  return allerPageMoi('anniv');
}
function finirMoi() {
  moiAFinir = false;
  const tel = telPropre($('moi-tel').value);
  if (!visageGarde()) rememberVisage(SANS_VISAGE);
  rememberAnniv({ day: Number($('moi-jour').value), month: Number($('moi-mois').value), year: Number($('moi-annee').value) });
  rememberPrenom($('moi-prenom').value.trim());
  rememberGenre(genreDe($('form-moi')));
  rememberTel(tel || SANS_TEL);
  try { localStorage.setItem(MOI_A_ECRIRE_KEY, '1'); } catch (e) { /* rien */ }
  brouillonEcrire(MOI_BROUILLON_KEY, null);
  return enterApp();
}

// Listes du jour, du mois et de l'année (l'âge s'affiche sur la tablette).
(() => {
  const opt = (v, t) => Object.assign(document.createElement('option'), { value: String(v), textContent: t });
  for (let j = 1; j <= 31; j++) $('moi-jour').append(opt(j, String(j)));
  ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
    .forEach((m, k) => $('moi-mois').append(opt(k + 1, m)));
  const an = new Date().getFullYear();
  for (let y = an - 10; y >= an - 100; y--) $('moi-annee').append(opt(y, String(y)));
})();

// « Continuer » gris tant que la page n'est pas bien remplie ; il reste touchable : l'appui dit ce qui manque.
function moiComplet() {
  const b = $('moi-suite');
  const photo = !!visageGarde();
  const bon = pageMoi === 'prenom' ? /\p{L}/u.test($('moi-prenom').value)
    : pageMoi === 'tel' ? !!telPropre($('moi-tel').value)
      : pageMoi === 'photo' || !!($('moi-jour').value && $('moi-mois').value && $('moi-annee').value && dateMoiExiste());
  b.disabled = false;
  b.classList.toggle('incomplet', !bon);
  b.textContent = pageMoi === 'photo' && !photo ? 'Ajouter ma photo' : 'Continuer';
  $('moi-sans').hidden = !['photo', 'tel'].includes(pageMoi);
  $('moi-sans').textContent = pageMoi === 'tel' ? 'Je n\'en ai pas' : photo ? 'Changer ma photo' : 'Plus tard';
  $('moi-visage').setAttribute('aria-label', photo ? 'Changer ma photo' : 'Ajouter ma photo');
}
// Texte agrandi : « Jour » et « Année » se lisaient « J… » et « An… ». L'année passe alors dessous.
function serrerDateMoi() {
  const d = document.querySelector('#form-moi .moi-date');
  d.classList.remove('serre');
  d.classList.toggle('serre', [...d.querySelectorAll('.liste-papote-texte')].some((e) => e.scrollWidth > e.clientWidth + 1));
}
function moiChange() {
  if (pageMoi === 'anniv') requestAnimationFrame(serrerDateMoi);
  erreurMoi('');
  moiComplet();
  suivreMoi($('view-moi'), { prenom: $('moi-prenom').value.trim(), age: ageMoi() });
}
// Prénom : seulement des lettres (accents compris), espace, tiret et apostrophe.
const HORS_PRENOM = /[^\p{L}\p{M} '’-]/gu;
// Prénom vide ou sans lettre (« Vos informations », Profil) : ce mot sous le champ, parti dès qu'une lettre est tapée.
const PRENOM_MANQUANT = 'Indiquez votre prénom. La famille le verra.';
for (const [champ, erreur] of [['my-name', 'my-name-error']]) {
  $(champ).addEventListener('input', () => { if (/\p{L}/u.test($(champ).value)) $(erreur).hidden = true; });
}
// Pas pendant que le clavier tient un mot (dictée « Jean-Pierre. ») : récrire le champ à ce moment-là fait perdre le
// fil au clavier d'Android. Le nettoyage se fait quand le mot est validé (5e passe clavier, 10/12).
document.addEventListener('compositionend', (e) => {
  if (e.target?.autocomplete === 'given-name') setTimeout(() => e.target.dispatchEvent(new Event('input', { bubbles: true })), 0);
}, true);
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.autocomplete !== 'given-name' || e.isComposing) return;
  const propre = el.value.replace(HORS_PRENOM, '');
  if (propre === el.value) return;
  const pos = el.value.slice(0, el.selectionStart).replace(HORS_PRENOM, '').length;
  el.value = propre;
  el.setSelectionRange(pos, pos);
}, true);
for (const id of ['moi-prenom', 'moi-tel', 'moi-jour', 'moi-mois', 'moi-annee']) {
  // Pas « change » pour un texte : il part aussi quand le clavier se range, et effaçait l'erreur tout juste écrite.
  $(id).addEventListener($(id).matches('select') ? 'change' : 'input', moiChange);
}
$('form-moi').addEventListener('click', (e) => { if (e.target.closest('.genre-btn')) requestAnimationFrame(() => { moiComplet(); garderBrouillonMoi(); }); });
$('form-moi').addEventListener('input', garderBrouillonMoi);
$('form-moi').addEventListener('change', garderBrouillonMoi);

function montrerVisage(v) {
  $('moi-photo').hidden = !v;
  $('moi-photo-vide').toggleAttribute('hidden', !!v); // SVG : pas de propriété hidden
  if (v) $('moi-photo').src = v;
}
// « Appareil photo » ou « Galerie » (Tanguy, 29/12), comme partout ; la photo saute dans son rond, puis « Continuer ».
$('moi-visage').addEventListener('click', () => menuPhoto('Votre photo', 'moi'));
for (const id of ['in-moi-camera', 'in-moi-gallery']) $(id).addEventListener('change', (e) => avecFichiers(e, async ([file]) => {
  if (!file) return;
  try {
    const v = await visageCarre(file);
    rememberVisage(v);
    montrerVisage(v);
    moiChange();
    dessinerPas('view-moi');
  } catch (err) {
    console.error(err);
    erreurMoi('Cette photo ne peut pas être lue. Essayez-en une autre.');
  }
}));

// Mon anniversaire donné à l'inscription : ajouté une fois à l'agenda de chaque famille (id = mon compte).
async function ajouterMonAnniversaire() {
  const a = savedAnniv();
  if (!session?.fid || !a?.day || !a?.month) return;
  const ici = session;
  const ref = doc(db, 'families', session.fid, 'birthdays', `membre-${session.uid}`);
  try {
    if ((await getDoc(ref)).exists() || session !== ici) return; // autre famille ouverte : à sa prochaine ouverture
    const batch = writeBatch(db);
    batch.set(ref, {
      name: (session.member?.name || savedPrenom()).slice(0, 40), day: a.day, month: a.month,
      // auteur : droits du 16/12 (lui et les responsables le modifient) ; createdBy : le prénom, comme dans l'agenda.
      ...(a.year ? { year: a.year } : {}), createdBy: (session.member?.name || savedPrenom()).slice(0, 40), auteur: session.uid, createdAt: serverTimestamp(),
    });
    bumpRev(batch, session.fid); // la tablette recharge l'agenda
    await batch.commit();
  } catch (err) {
    console.warn('Anniversaire non ajouté', err);
  }
}

// Prénom changé : mon anniversaire dans l'agenda prend le nouveau (audit 17/11 : il gardait l'ancien).
async function renommerMonAnniversaire(name, { fid, uid } = session || {}) {
  if (!fid) return;
  const ref = doc(db, 'families', fid, 'birthdays', `membre-${uid}`);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists() || snap.data().name === name.slice(0, 40)) return;
    const batch = writeBatch(db);
    batch.update(ref, { name: name.slice(0, 40) });
    bumpRev(batch, fid); // la tablette recharge l'agenda
    await batch.commit();
  } catch (err) {
    console.warn('Anniversaire non renommé', err);
  }
}

// Famille ouverte : le genre choisi sur ce téléphone rejoint ma fiche si elle n'en a pas.
function appliquerGenre() {
  // Photo choisie à l'inscription : elle rejoint ma fiche si je n'en ai jamais eu (null : retirée exprès, peut-être
  // depuis un autre téléphone, elle revenait à chaque ouverture ; 01/01), ou si je viens de la changer dans
  // « Vos informations » (de même le prénom et le genre, plus bas).
  const forcer = moiAEcrire() && session?.member && session.member.role !== 'tablette';
  try { localStorage.removeItem(MOI_A_ECRIRE_KEY); } catch (e) { /* rien */ }
  const v = visageGarde();
  if (session?.member && v && ((!session.member.face && session.member.face !== null) || (forcer && session.member.face !== v))) {
    session.member.face = v;
    saveFace(v).catch((err) => console.warn('Photo non enregistrée', err));
  }
  const prenom = savedPrenom();
  if (forcer && prenom && prenom !== session.member.name) {
    session.member.name = prenom;
    $('my-name-value').textContent = prenom;
    updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { name: prenom })
      .then(() => { bumpFamilyRev(); return renommerMonAnniversaire(prenom); })
      .catch((err) => console.warn('Prénom non enregistré', err));
  }
  ajouterMonAnniversaire();
  // Mon numéro de téléphone, donné à l'inscription : déjà rejoint ma fiche s'il y manquait (telALEntree).
  renderTel();
  const g = savedGenre();
  if (!session?.member || (session.member.genre && !forcer) || session.member.genre === g || !['femme', 'homme'].includes(g)) return;
  session.member.genre = g;
  updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { genre: g })
    .then(() => bumpFamilyRev())
    .catch((err) => console.warn('Genre non enregistré', err));
}
// La tablette relit les numéros de la famille quand la fiche de la famille bouge (rev).
function bumpFamilyRev(fid = session?.fid) {
  if (!fid) return Promise.resolve();
  return updateDoc(doc(db, 'families', fid), { rev: increment(1) }).catch(() => null);
}

// Le tiret se met tout seul pendant la frappe (ABCD-1234), comme sur la tablette et dans l'e-mail de commande.
// 5e passe clavier (10/12) :
// - jamais pendant que le clavier tient un mot (souligné) : récrire le champ à ce moment-là fait perdre le fil au
//   clavier d'Android (lettres en double, « AABABC », clavier Samsung surtout) ; la mise en forme se fait quand le mot
//   est validé ;
// - le curseur reste où il était (une lettre corrigée au milieu ne renvoie plus le curseur à la fin) ;
// - un texte collé avec des mots autour (« Code famille : ABCD-1234 ») : seul le code est gardé.
function codeDansTexte(brut) {
  const m = String(brut || '').toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z0-9]{4})[-\s]?([A-Z0-9]{4})(?![A-Z0-9])/);
  return m ? m[1] + m[2] : null;
}
function miseEnFormeCode(input) {
  const brut = input.value;
  const c = ((brut.length > 9 && codeDansTexte(brut)) || normalizeCode(brut)).slice(0, 8);
  const propre = c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
  if (propre === brut) return;
  // Place du curseur comptée en lettres et chiffres, puis remise au même endroit dans le code mis en forme.
  const avant = normalizeCode(brut.slice(0, input.selectionStart ?? brut.length)).length;
  input.value = propre;
  const pos = brut.length > 9 ? propre.length : Math.min(propre.length, avant + (avant > 4 ? 1 : 0));
  try { if (document.activeElement === input) input.setSelectionRange(pos, pos); } catch (e) { /* champ sans curseur */ }
}
for (const input of [$('join-code'), ...document.querySelectorAll('.order-code')]) {
  input.addEventListener('input', (e) => { if (!e.isComposing) miseEnFormeCode(input); });
  input.addEventListener('compositionend', () => setTimeout(() => miseEnFormeCode(input), 0));
  input.addEventListener('blur', () => miseEnFormeCode(input));
}

// ---------- Connexion et choix de la famille ----------

const INVITE_CODE_KEY = 'papote.codeInvite';
let myFamilies = []; // [{ fid, name, veille, chezPapote, photo, etat }] (photo et etat : voir lireTablettesDesFamilles)
let skipInvites = false;
let parInvitationDirecte = false; // connecté à l'instant par le bouton de l'e-mail d'invitation (lien direct)
// Demande pour rejoindre une famille faite alors qu'on est déjà dans une autre : dite une fois sur l'accueil.
let demandeEnvoyee = null;
let stopPending = null;
let sharedPending = false;
let rappelerPending = false; // ouvert par « Rappeler » sur une notification d'appel manqué
let sosPending = null; // … ou sur celle d'un SOS resté sans réponse (?sos=1) : { quand }
let appelerPending = false; // écran d'appel de l'app Android : l'appel vidéo part dès l'arrivée
let reglagesPending = false; // rouvert par l'app Android après le réglage de mise en pause
let envoyerPending = false; // notification « Une photo pour Mamie ? » : ouvre l'envoi d'une photo
let avisPending = false; // « Donner mon avis » de l'e-mail « un mois après » (?avis=1) : la carte « Votre remarque ou idée »
let abonnementPending = false; // notification d'abonnement (paiement en retard, pause) : ouvre l'abonnement
// Bouton d'un e-mail qui parle d'un écran précis (?voir=membres : « X veut rejoindre la famille » ; ?voir=photos :
// « Vos photos seront effacées ») : l'appli s'ouvre sur cet écran, pas sur l'accueil (lien direct, Tanguy 07/12).
let voirPending = null;
const voirDe = (params) => { const nom = params.get('voir'); return nom && aEcran(nom) ? nom : null; };
// + l'envoi précis à faire briller sur Photos, Vidéos ou Messages (?post=… : « Mamie a vu votre photo », « Paul a réagi ❤️ à
// votre photo », 23/12), comme une ligne de la cloche.
let postPending = null;
const postDe = (params) => { const p = params.get('post'); return p && /^[A-Za-z0-9_-]{1,64}$/.test(p) ? p : null; };
const PAGES_ENVOIS = ['photos', 'videos', 'messages'];
// L'accueil finit de s'installer (fondu, fenêtre qui se ferme) : papoteAller rend false tant que ce n'est pas possible,
// on réessaie quelques secondes puis on laisse l'accueil. Un appel, un autre écran ouvert entre-temps : on s'arrête.
function voirDesQuePossible(nom, essais = 12, post = null) {
  const ici = session;
  // Notification du téléphone touchée alors qu'une page est restée ouverte (Photos, après la notification d'avant) : on y
  // va aussi (Tanguy, 26/12 ; avant, rien ne se passait). Jamais par-dessus un envoi, un rappel ou un réglage en cours.
  const depart = page;
  if (depart && document.querySelector('.sheet:not([hidden]), section[id^="view-"]:not([hidden]) .setting.editing')) return;
  const essayer = () => {
    if (session !== ici || page !== depart || !$('call').hidden || !$('incoming').hidden) return;
    if (papoteAller(nom) === true) {
      if (post && PAGES_ENVOIS.includes(nom)) allerA(() => $(nom).querySelector(`li[data-post="${CSS.escape(post)}"]`), nom);
      return;
    }
    // Questions sur la tablette déjà commencées : on les laisse finir, puis on y va.
    if (!document.querySelector('.intro-back') && (essais -= 1) <= 0) return;
    setTimeout(essayer, 500);
  };
  essayer();
}
let adresseInvitee = ''; // lien de l'e-mail d'invitation (?code=…&email=…) : préremplit la connexion
let sepaOkPending = false; // retour de la page du mandat SEPA (?sepa=ok)
let regleOkPending = false; // retour de la page « Régler » (?regle=ok)
let payeurOkPending = false; // retour de la page Stripe de « Payer à la place de… » (?payeur=ok)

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
// Demande en attente gardée sur ce téléphone : la famille se dit pendant l'attente (« Ce n'est pas la bonne famille ? »
// sans dire laquelle), et une demande refusée appli fermée se dit à la réouverture (aucun e-mail ne part pour un refus).
const ATTENTE_KEY = 'papote.attente'; // { uid, fid, pour }
let refusADire = false;
function noterAttente(fid, pour) {
  const avant = attenteNotee();
  try { localStorage.setItem(ATTENTE_KEY, JSON.stringify({ uid: authUser?.uid, fid, pour: pour || (avant?.fid === fid && avant.pour) || '' })); } catch (e) { /* rien */ }
}
function attenteNotee() {
  try { const a = JSON.parse(localStorage.getItem(ATTENTE_KEY) || 'null'); return a && a.uid === authUser?.uid ? a : null; } catch (e) { return null; }
}
function oublierAttente() { try { localStorage.removeItem(ATTENTE_KEY); } catch (e) { /* rien */ } }
async function verifierAttente(memberships) {
  refusADire = false;
  const a = attenteNotee();
  const m = a && memberships.find((x) => x.fid === a.fid);
  if (!a || m?.status === 'pending') return;
  // Fiche absente : un refus seulement si le serveur le dit, jamais sur une copie du téléphone ou une coupure.
  if (!m) {
    const snap = await avantTropTard(getDocFromServer(doc(db, 'families', a.fid, 'members', a.uid))).catch(() => null);
    if (!snap || snap.exists()) return;
    refusADire = true;
  }
  oublierAttente();
}
function direRefus() {
  if (!refusADire) return;
  refusADire = false;
  notice(DEMANDE_REFUSEE);
}
const DEMANDE_REFUSEE = 'Votre demande n\'a pas été acceptée pour le moment.';
function forgetInviteCode() {
  try { localStorage.removeItem(INVITE_CODE_KEY); localStorage.removeItem(`${INVITE_CODE_KEY}.pour`); localStorage.removeItem(`${INVITE_CODE_KEY}.de`); } catch (e) { /* rien */ }
}

function stopSession() {
  arreterAnnonce();
  document.querySelector('.intro-back')?.papoteRetirer?.(); // « La tablette est arrivée » de cette famille-là
  stopPage?.();
  stopPage = null;
  stopMembers?.();
  stopMembers = null;
  stopTabletBusy?.();
  stopTabletBusy = null;
  stopIncoming?.();
  stopIncoming = null;
  appelsEntrants([]);
  stopFamily?.();
  stopFamily = null;
  stopInvitations?.();
  stopInvitations = null;
  stopPending?.();
  stopPending = null;
  nomAttendu = false;
  quitterReglagesTablette();
  stopAgenda();
  stopNotifs();
  clearTimeout(sosRetardMinuterie);
  session = null;
  appelConfirme = false; // « Rappeler » l'une ne dispense pas de demander avant d'appeler l'autre (01/01)
  sosRetardAvantFiche = null;
  sosRetardFen?.fermer();
  // Autre compte ou autre famille ensuite : ses invitations seront recalculées.
  badgesDus.clear();
  poserDemandes([]);
  // Ses proches et sa tablette aussi (1er janvier) : gardés, l'ouverture de la famille suivante se dessinait d'abord avec
  // eux. Un SOS de Mamie encore en cours s'ouvrait chez l'autre famille, à son nom (« Papi Jean a appuyé sur SOS »), et
  // « Rappeler » l'appelait, lui.
  allMembers = [];
  tabletMembers = [];
  membresDuCache = true;
  tabletInCall = false;
  tabletCanCall = false;
  familyFull = false;
  dernierFin = undefined;
}
// Autre famille que la précédente : ce qui était attendu ou ouvert pour l'autre ne se dit pas ici (fenêtre de son SOS,
// son paiement en cours, la somme qu'elle doit). La même famille rouverte garde tout.
let familleAvant = null;
function oublierFamilleAvant() {
  const change = familleAvant && familleAvant !== session.fid;
  familleAvant = session.fid;
  if (!change) return;
  sosFen?.fermer();
  regleAttendu = 0;
  carteAjouteeLe = 0;
  finInfo = null;
  finCle = null;
}

function showLoginError(message) {
  // Un mot à lire (lien trop vieux, réseau) : la connexion tout de suite, pas « Bienvenue ».
  if (message && !$('view-bienvenue').hidden) show('view-login');
  $('login-error').textContent = message;
  $('login-error').hidden = !message;
}

// Appli iPhone : Google refuse de connecter un compte dans une appli, et Apple exigerait alors « Se connecter avec
// Apple » (règle 4.8). La connexion y passe par l'e-mail et le code à 6 chiffres, comme l'appli de l'écran d'accueil.
// Appli Android Papote (23/12) : Google refuse aussi de se connecter dans une WebView (« disallowed_useragent »).
if (inIosApp() || dansAppliAndroid() || /PapoteAndroid\//.test(navigator.userAgent)) {
  $('btn-google').hidden = true;
  const ou = $('btn-google').nextElementSibling;
  if (ou && ou.classList.contains('or')) ou.hidden = true;
}
// Règles acceptées avant le premier envoi (Google Play et Apple l'exigent des applis où l'on partage des photos).
if (moderationIci() && $('login-regles')) $('login-regles').hidden = false;
// Messenger, Facebook, Instagram… (navigateur intégré à une autre appli) : Google n'y connecte pas. Le bouton n'y est
// plus montré du tout, seul le lien par e-mail reste (Tanguy, 14/12 : une fenêtre d'explication à la place ne servait
// à rien). Dans Chrome, Safari et l'appli Papote, rien ne change.
if (dansUneAutreAppli() && !inNativeApp()) {
  $('btn-google').hidden = true;
  const ou = $('btn-google').nextElementSibling;
  if (ou && ou.classList.contains('or')) ou.hidden = true;
  // Ce mini-navigateur a sa propre mémoire, séparée de Chrome ou Safari : connecté ici, on ne l'est pas là-bas, et
  // inversement (Tanguy, 14/12 : « ça me demande une deuxième fois »). On dit comment ouvrir Papote au bon endroit.
  // Le menu de Messenger dit « Ouvrir dans le navigateur » (vrai Android, Tanguy 17/12), pas le nom du navigateur.
  // Court (Tanguy, 17/12 : « trop textuel ») : une ligne en gras, puis le geste.
  const titre = document.createElement('strong');
  titre.textContent = 'Pour rester connecté';
  $('login-autre-appli').replaceChildren(titre, document.createElement('br'), 'Touchez ••• en haut à droite, puis « Ouvrir dans le navigateur ».');
  $('login-autre-appli').hidden = false;
  // Deux chemins : le navigateur, OU le lien par e-mail juste en dessous (Tanguy 23/12 : « un ou entre les deux »).
  $('login-autre-appli-ou').hidden = false;
}
// L'appli iPhone redonne son état au démarrage, puis à chaque changement (jeton, notifications autorisées dans les
// Réglages) : la carte « Ce téléphone » suit, et le nouveau jeton est rangé.
appliIosPrete();
window.addEventListener('papote-ios', () => {
  if (!session) return;
  if (pushAllowed()) enablePush(fidsDuCompte(), session.uid);
  renderPhoneCard();
});

$('btn-google').addEventListener('click', async () => {
  showLoginError('');
  // Dans Messenger, Facebook, Instagram… : Google afficherait une erreur en anglais. On le dit avant, avec les deux
  // chemins qui marchent : le lien par e-mail (juste en dessous), ou le vrai navigateur du téléphone (03/12).
  if (dansUneAutreAppli() && !inNativeApp()) {
    const nav = isIos() ? 'Safari' : 'Chrome';
    const choix = await etapesInstaller('Cette page est ouverte dans une autre appli : Google ne s\'y connecte pas.', [
      { icone: 'i-mail', titre: 'Le plus simple : le lien par e\u2011mail', texte: 'Fermez cette fenêtre, tapez votre adresse e\u2011mail dans la case sous « Continuer avec Google », puis touchez « Recevoir le lien ».' },
      { icone: 'i-copie', titre: `Ou copiez le lien, puis ouvrez ${nav}`, texte: 'Collez-le dans la barre d\'adresse : Google s\'y connecte.' },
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
  const echec = (err) => {
    if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') return;
    console.error(err);
    showLoginError(err.code === 'auth/popup-blocked'
      ? 'La fenêtre de Google n\'a pas pu s\'ouvrir. Réessayez, ou recevez un lien par e\u2011mail juste en dessous.'
      : 'La connexion a échoué. Vérifiez la connexion internet et réessayez.');
  };
  // null : la page part vers Google et reviendra (redirection).
  const essai = signInGoogle().then((user) => (user ? enterApp() : null), echec);
  // Vrai essai de Tanguy (11/12) : fenêtre de Google fermée par Retour, la roue tournait encore 6 à 7 s (Firebase attend
  // 8 s un éventuel retour de Google avant de dire « fenêtre fermée »). Dès qu'on revient sur Papote, le bouton redevient
  // libre au bout d'une seconde et demie ; si Google répond quand même ensuite, la connexion se fait comme d'habitude.
  await Promise.race([essai, retourSurLaPage(1500)]);
});

// Résolue quand la page, quittée (onglet ou fenêtre de Google au premier plan), revient au premier plan depuis `delai` ms.
function retourSurLaPage(delai) {
  return new Promise((fini) => {
    let parti = document.visibilityState === 'hidden' || !document.hasFocus();
    const fin = () => { removeEventListener('blur', quitte); removeEventListener('focus', revient); document.removeEventListener('visibilitychange', change); fini(); };
    const quitte = () => { parti = true; };
    const revient = () => { if (parti && document.visibilityState === 'visible') setTimeout(fin, delai); };
    const change = () => { if (document.visibilityState === 'hidden') quitte(); else revient(); };
    addEventListener('blur', quitte);
    addEventListener('focus', revient);
    document.addEventListener('visibilitychange', change);
  });
}

// Faute de frappe dans l'adresse (« gmial.com », « orange.f ») : « Vouliez-vous dire … ? » avec « Corriger », comme sur
// le site (js/email-correcteur.js) ; rien n'est jamais bloqué (Tanguy, 20/11).
for (const id of ['login-email', 'invite-email']) window.papoteEmail?.brancher($(id));
// Champ et bouton « Inviter » sur une ligne : la proposition va sous la ligne, pas entre les deux.
{ const b = $('invite-email').nextElementSibling; if (b?.classList.contains('mel-suggestion')) $('form-invite').after(b); }

// Une adresse e-mail se termine par un point suivi de lettres (« .fr », « .com ») après l'arobase.
const adresseIncomplete = (email) => /@/.test(email) && !/@[^@\s]+\.[^@\s.]{2,}$/.test(email);
const ADRESSE_INCOMPLETE = "Cette adresse e-mail semble incomplète : il manque la fin, par exemple « .fr » ou « .com ».";

// Lien de connexion non parti (fonction lienConnexion) : trop de demandes (message du serveur), adresse refusée, ou
// réseau et serveur indisponibles : le bouton touché redevient libre pour réessayer.
function erreurLien(err) {
  const code = String(err?.code || '').replace(/^functions\//, '');
  // Trop de demandes, d'où que vienne le refus (notre serveur, Google) : toujours une phrase Papote, jamais le message
  // technique (vrai iPhone, 03/12 : un « [429] » s'affichait). Celle du serveur seulement si c'est bien la nôtre.
  if (code === 'resource-exhausted' || /too-many-requests|throttled|quota/i.test(code) || /\b429\b/.test(String(err?.message || ''))) {
    return /^Trop de demandes de lien[^[\]{}<>]*$/.test(err?.message || '') ? err.message : 'Trop de demandes de lien en peu de temps. Attendez une heure, puis réessayez.';
  }
  if (code === 'invalid-argument') return "L'e-mail n'a pas pu être envoyé. Vérifiez l'adresse.";
  return "L'e-mail n'est pas parti. Vérifiez la connexion internet, puis réessayez.";
}

// Le lien est parti : la carte ne montre plus que « Regardez vos e-mails », l'adresse, et de quoi renvoyer le lien ou
// changer d'adresse (Tanguy, 08/12). Appli installée sur iPhone, e-mail sans code (secours) : on ne dit pas de
// toucher le lien (il s'ouvrirait dans Safari), on le colle dessous.
function montrerLienParti(email, coller) {
  const adresse = document.createElement('strong');
  adresse.textContent = email;
  $('email-sent-texte').replaceChildren('Le lien de connexion est parti à ', adresse);
  lienParti(true);
  $('form-paste-link').hidden = !coller;
}
// La même page dans ses deux états : se connecter, ou « Regardez vos e-mails ».
function lienParti(oui) {
  const change = !$('view-login').hidden && $('view-login').classList.contains('envoye') !== oui;
  $('view-login').classList.toggle('envoye', oui);
  for (const id of ['login-choix', 'login-phrase']) $(id).hidden = oui;
  for (const id of ['email-sent', 'email-sent-texte']) $(id).hidden = !oui;
  if (!$('view-login').hidden) { dessinerPas('view-login'); window.scrollTo(0, 0); }
  // Ce qui change arrive en fondu, l'image aussi (déjà vue, elle ne se rejoue pas : elle apparaissait d'un coup).
  if (change) for (const e of [$('login-choix'), $('login-phrase'), $('email-sent'), $('email-sent-texte'), $('view-login').querySelector('.pas-scene')]) if (!e.hidden) fonduDepuis(e, performance.now());
}
// Un lien renvoyé à la même adresse au plus toutes les 60 s (Tanguy, 17/12) : le bouton dit « Renvoyer dans 42 s » et
// compte à rebours, puis redevient lui-même. L'heure du dernier envoi est gardée sur le téléphone : la page rechargée
// (« Recevoir le lien » avec l'adresse déjà remplie) attend aussi. Une autre adresse n'attend pas.
const ATTENTE_LIEN = 60_000;
const CLE_LIEN = 'papote.lienEnvoye';
function noterLienEnvoye(email) {
  try { localStorage.setItem(CLE_LIEN, JSON.stringify({ a: email.toLowerCase(), t: Date.now() })); } catch (e) { /* rien */ }
}
function resteAvantRenvoi(email) {
  try {
    const d = JSON.parse(localStorage.getItem(CLE_LIEN) || 'null');
    if (!d || !email || d.a !== email.toLowerCase()) return 0;
    const reste = d.t + ATTENTE_LIEN - Date.now();
    return reste > 0 && reste <= ATTENTE_LIEN ? reste : 0;
  } catch (e) { return 0; }
}
let minuteurLien = null;
function majAttenteLien() {
  const email = melPropre($('login-email').value);
  const reste = resteAvantRenvoi(email);
  for (const b of [$('email-renvoyer'), $('btn-email')]) {
    if (!b.dataset.texte) b.dataset.texte = b.textContent;
    // Revenu en arrière depuis la page du code, même adresse : le code reçu marche encore, on peut le taper.
    if (reste && codeLaisse === email.toLowerCase()) {
      b.disabled = false;
      b.classList.remove('attente-renvoi');
      b.textContent = 'Taper le code reçu';
    } else if (reste) {
      b.disabled = true;
      b.classList.add('attente-renvoi');
      b.textContent = `Renvoyer dans ${Math.ceil(reste / 1000)} s`;
    } else if (b.classList.contains('attente-renvoi') || b.textContent === 'Taper le code reçu') {
      b.disabled = false;
      b.classList.remove('attente-renvoi');
      b.textContent = b.dataset.texte;
    }
    if (!reste) delete b.dataset.texte;
  }
  clearTimeout(minuteurLien);
  if (reste) minuteurLien = setTimeout(majAttenteLien, Math.min(1000, reste % 1000 || 1000));
}
let codeLaisse = ''; // adresse dont la page du code a été quittée par la flèche
$('login-email').addEventListener('input', majAttenteLien);

async function demanderLien(email) {
  showLoginError('');
  if (resteAvantRenvoi(email)) {
    if (codeLaisse === email.toLowerCase()) { attendreCode(email); showCode(email); return true; }
    majAttenteLien();
    return false;
  }
  try {
    await sendEmailLink(email);
    noterLienEnvoye(email);
    setTimeout(majAttenteLien, 0);
    // Appli installée sur iPhone : elle ne s'ouvre pas par un lien. L'e-mail porte un code à taper, sur sa page à part
    // (Tanguy, 03/12) ; en secours (e-mail sans code), on colle ici le lien reçu.
    if (codeAttendu()) { showCode(email); return true; }
    montrerLienParti(email, isIos() && launchedFromHomeScreen());
    return true;
  } catch (err) {
    console.error(err);
    showLoginError(erreurLien(err));
    return false;
  }
}
// Pas de bouton grisé à la main : la roue de retour.js tourne sur le bouton touché tant que l'e-mail part, et
// compte.js ne fait partir qu'un e-mail au double appui.
// Clavier ouvert sur la page de connexion : « Recevoir le lien » restait caché dessous (parcours rejoué le 09/12, 360 x 780 ;
// Tanguy, 10/12). Tant que le champ a le doigt, le bouton est remonté juste au-dessus du clavier : sur Android la page
// rétrécit (resize), sur iPhone le clavier passe par-dessus (visualViewport). Rien ne bouge si le bouton est déjà visible.
{
  const champ = $('login-email');
  const bouton = $('btn-email');
  const vue = $('view-login');
  const montrer = () => {
    if (document.activeElement !== champ || bouton.hidden) return;
    const vv = window.visualViewport;
    const bas = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const manque = Math.ceil(bouton.getBoundingClientRect().bottom + 12 - bas);
    if (manque <= 0) return;
    // De quoi défiler même si la page est courte (iPhone : le clavier ne raccourcit pas la page).
    const reste = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
    if (reste < manque) vue.style.paddingBottom = `${(parseFloat(vue.style.paddingBottom) || 0) + manque - reste}px`;
    window.scrollBy({ top: manque, behavior: 'auto' });
  };
  const bientot = () => { requestAnimationFrame(montrer); setTimeout(montrer, 350); };
  champ.addEventListener('focus', bientot);
  champ.addEventListener('blur', () => { vue.style.paddingBottom = ''; });
  window.addEventListener('resize', bientot);
  window.visualViewport?.addEventListener('resize', bientot);
  // « Vouliez-vous dire … ? » (faute de frappe dans l'adresse) s'ouvre sous le champ PENDANT la frappe, clavier ouvert :
  // il poussait « Recevoir le lien » sous le clavier (7e passe clavier, 10/12). Le bouton remonte aussi à ce moment-là.
  const proposition = champ.closest('label')?.nextElementSibling;
  if (proposition?.classList.contains('mel-suggestion')) {
    new MutationObserver(bientot).observe(proposition, { attributes: true, attributeFilter: ['hidden'] });
  }
}
$('form-email').addEventListener('submit', (e) => {
  e.preventDefault();
  showLoginError('');
  const email = melPropre($('login-email').value);
  // « paul@exemple » (sans « .fr ») : le navigateur l'accepte, le lien partirait vers une adresse qui n'existe pas et le
  // proche attendrait un e-mail qui ne vient jamais (audit du 19/11).
  if (adresseIncomplete(email)) { showLoginError(ADRESSE_INCOMPLETE); return undefined; }
  return demanderLien(email);
});
$('email-renvoyer').addEventListener('click', async () => {
  if (await demanderLien(melPropre($('login-email').value))) toast('Lien renvoyé');
});
$('email-changer').addEventListener('click', () => {
  oublierCode();
  showLoginError('');
  $('form-paste-link').hidden = true;
  lienParti(false);
});

// ---------- Code à 6 chiffres (appli installée sur l'écran d'accueil d'un iPhone) ----------
// Une page à part : l'adresse où le code est parti, les 6 chiffres, « Entrer ». Le serveur dit en clair ce qui ne va
// pas (mauvais code, code qui ne marche plus, trop d'essais) ; sinon c'est le réseau. L'erreur est sous le champ.
let adresseDuCode = '';
function erreurCodeMail(texte) { erreurDouce($('code-error'), $('login-code').closest('.code-cases'), texte); peindreCases($('login-code')); }
function showCode(email) {
  adresseDuCode = email;
  codeLaisse = '';
  majAttenteCode();
  const adresse = document.createElement('strong');
  adresse.textContent = email;
  $('code-envoye').replaceChildren('Il est parti à ', adresse, ' Pensez aux courriers indésirables.');
  $('login-code').value = '';
  erreurCodeMail('');
  $('btn-code').classList.add('incomplet');
  show('view-code');
  $('login-code').focus();
}
// Un nouveau code par minute au plus, comme le lien et le SMS (Tanguy, 17/12) : chaque envoi annule le code d'avant, et
// le serveur n'en laisse partir que quelques-uns par heure.
let minuteurCode = null;
function majAttenteCode() {
  const b = $('code-renvoyer');
  const reste = resteAvantRenvoi(adresseDuCode);
  b.disabled = !!reste;
  b.textContent = reste ? `Renvoyer (${Math.ceil(reste / 1000)} s)` : 'Renvoyer un code';
  clearTimeout(minuteurCode);
  if (reste) minuteurCode = setTimeout(majAttenteCode, Math.min(1000, reste % 1000 || 1000));
}
// Un chiffre par case ; le 6e chiffre valide tout seul.
// Collé avec des mots autour (« Votre code : 123 456 », 5e passe clavier, 10/12) : les 6 chiffres du code sont pris,
// pas les chiffres d'une date ou d'une durée écrites à côté. Le champ n'a plus de longueur maximale : elle coupait
// le texte collé AVANT que l'appli le lise (il ne restait que « Votre c »).
function chiffresDuCode(brut) {
  const s = String(brut || '');
  const m = s.length > 7 && s.match(/(?:^|\D)(\d{3})[\s\u00a0.-]?(\d{3})(?!\d)/);
  return m ? m[1] + m[2] : s.replace(/\D/g, '').slice(0, 6);
}
$('login-code').addEventListener('input', () => {
  const c = chiffresDuCode($('login-code').value);
  $('login-code').value = c;
  $('btn-code').classList.toggle('incomplet', c.length !== 6);
  erreurCodeMail('');
  // requestSubmit n'existe pas avant Safari 16 (iPhone 6s, 7 : iOS 15 au plus) : le 6e chiffre ne faisait rien.
  if (c.length === 6) { const f = $('form-code'); if (f.requestSubmit) f.requestSubmit(); else $('btn-code').click(); }
});
let codeEnCours = false;
$('form-code').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (codeEnCours) return;
  const code = $('login-code').value.replace(/\D/g, '');
  if (code.length !== 6) { erreurCodeMail('Tapez les 6 chiffres reçus par e-mail.'); return; }
  codeEnCours = true;
  erreurCodeMail('');
  try {
    await completeCode(adresseDuCode, code);
    await enterApp();
  } catch (err) {
    console.error(err);
    const refus = String(err?.code || '').replace(/^functions\//, '');
    // Le message du serveur, sans le « [403] » technique que le téléphone peut y coller (vrai iPhone, 03/12).
    const mot = String(err?.message || '').replace(/\s*\[\d+\]\s*$/, '');
    const clair = ['permission-denied', 'not-found', 'resource-exhausted', 'invalid-argument', 'failed-precondition'].includes(refus) && /^[^[\]{}<>]{5,160}$/.test(mot);
    erreurCodeMail(clair ? mot.replace(/^(Ce n'est pas le bon code)\. .*$/, '$1').replace('« Recevoir un nouveau code »', '« Renvoyer un code »') : "La connexion n'a pas pu se faire. Vérifiez la connexion internet, puis réessayez.");
    // Pas de réseau : le code reste, « Valider » le renvoie. Refusé : les cases se vident et le bouton redevient gris.
    if (clair) { $('login-code').value = ''; $('btn-code').classList.add('incomplet'); }
    peindreCases($('login-code'));
    $('login-code').focus();
  } finally {
    codeEnCours = false;
  }
});
$('code-renvoyer').addEventListener('click', async () => {
  erreurCodeMail('');
  try {
    await sendEmailLink(adresseDuCode);
    noterLienEnvoye(adresseDuCode);
    setTimeout(majAttenteCode, 0);
    if (!codeAttendu()) { showLogin(false); return; } // secours : un lien est parti à la place, il se colle
    $('login-code').value = '';
    $('btn-code').classList.add('incomplet');
    peindreCases($('login-code'));
    toast('Nouveau code envoyé');
  } catch (err) {
    console.error(err);
    erreurCodeMail(erreurLien(err).replace(/lien/g, 'code').replace('« Recevoir le code »', '« Renvoyer un code »'));
  }
});
$('code-retour').addEventListener('click', () => {
  oublierCode();
  $('login-email').value = adresseDuCode;
  codeLaisse = adresseDuCode.toLowerCase();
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
  // Collé avec du texte autour (« Lien : https://… », 5e passe clavier) : seul le lien est pris.
  const colle = $('paste-link').value.trim();
  const lien = (colle.match(/https?:\/\/\S+/) || [colle])[0].replace(/[)>».,;]+$/, '');
  if (!isEmailLink(lien)) {
    showLoginError("Ce n'est pas le lien de connexion. Dans l'e-mail, appuyez longtemps sur le lien et touchez « Copier le lien ».");
    return;
  }
  try {
    const user = await completeEmailLink(melPropre($('login-email').value), lien);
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
  $('link-direct').hidden = true;
  $('link-appli').hidden = !oui;
  $('btn-copy-appli').hidden = !oui;
  $('link-confirmer').hidden = oui;
  $('link-email').disabled = oui;
  $('link-entrer').hidden = oui;
  $('link-ios').hidden = oui || !isIos() || launchedFromHomeScreen();
  $('link-error').hidden = true;
  show('view-link-email');
}

// Lien ouvert dans un autre navigateur que celui qui l'a demandé (demandé dans Messenger, ouvert dans Chrome par
// l'appli Gmail…), 14/12 : l'adresse est montrée, un seul bouton « Se connecter ». La connexion ne se fait pas toute
// seule à l'ouverture : les messageries qui ouvrent chaque lien pour le vérifier (Outlook, Hotmail, antivirus…)
// usaient le lien (il ne sert qu'une fois) avant que la personne le touche, d'où « Ce lien ne fonctionne plus ».
// Même navigateur que la demande : connexion directe, comme avant (un robot n'a pas la mémoire de ce navigateur).
function showLienDirect(adresse) {
  $('link-appli').hidden = true;
  $('btn-copy-appli').hidden = true;
  $('link-confirmer').hidden = true;
  $('link-ios').hidden = true;
  $('link-error').hidden = true;
  $('link-email').disabled = false;
  $('link-email').value = adresse;
  const a = document.createElement('strong');
  a.textContent = adresse;
  $('link-direct-texte').replaceChildren('Touchez «\u00a0Se connecter\u00a0» pour ouvrir Papote avec ', a, '.');
  $('link-direct').hidden = false;
  $('link-entrer').hidden = false;
  show('view-link-email');
}

// Le lien n'a pas marché : la raison en clair. Déjà servi ou trop vieux, ou pas d'internet à ce moment-là.
function lienQuiNeMarchePas(err) {
  const code = String(err?.code || '');
  if (/network|unavailable|timeout/i.test(code)) return "Pas de connexion internet. Vérifiez-la, puis touchez de nouveau le bouton de l'e\u2011mail.";
  return 'Ce lien ne marche plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.';
}

$('btn-copy-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    notice("Lien copié.\n1. Ouvrez Papote depuis l'écran d'accueil.\n2. Touchez « Recevoir le lien » si besoin.\n3. Collez le lien.");
  } catch (e) {
    notice("Le lien n'a pas pu être copié.\n1. Touchez la barre d'adresse, en haut.\n2. Copiez l'adresse.\n3. Collez-la dans l'appli Papote.");
  }
});
// La suite s'écrit à la place de la consigne, sans fenêtre par-dessus : une chose à la fois.
$('btn-copy-appli').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('link-appli-titre').textContent = 'Lien copié';
    $('link-appli-texte').textContent = "Ouvrez maintenant Papote depuis l'écran d'accueil et collez le lien.";
  } catch (e) {
    notice("Le lien n'a pas pu être copié.\n1. Touchez la barre d'adresse, en haut.\n2. Copiez l'adresse.\n3. Collez-la dans l'appli Papote.");
  }
});

$('form-link-email').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('link-error').hidden = true;
  try {
    await completeEmailLink(melPropre($('link-email').value));
    await enterApp();
  } catch (err) {
    console.error(err);
    // Réseau coupé à ce moment-là : le lien n'a pas servi, le même bouton le renvoie (avant : retour à la connexion, et
    // l'e-mail à rouvrir).
    if (/network|unavailable|timeout/i.test(String(err?.code || '')) && !isRealAccount(auth.currentUser)) {
      showError($('link-error'), 'Vérifiez la connexion internet, puis réessayez.');
      return;
    }
    // Une autre adresse que celle qui a reçu le lien : le lien marche toujours, on reste ici pour corriger.
    if (/invalid-email/.test(String(err?.code || '')) && $('link-direct').hidden) {
      $('link-error').textContent = "Ce n'est pas l'adresse qui a reçu le lien. Vérifiez-la, puis réessayez.";
      $('link-error').hidden = false;
      return;
    }
    // Déjà connecté dans ce navigateur (lien touché deux fois, page rechargée pendant la connexion) : on entre.
    if (isRealAccount(await currentUser().catch(() => null))) { history.replaceState(null, '', location.pathname); await enterApp(); return; }
    // Lien déjà utilisé ou trop vieux : retour à la connexion, l'adresse déjà remplie, « Recevoir le lien » sous la
    // phrase (vrai iPhone, 03/12 : « Demandez-en un nouveau » sans aucun bouton pour le faire).
    const adresse = melPropre($('link-email').value);
    history.replaceState(null, '', location.pathname);
    showLogin(false);
    if (adresse) $('login-email').value = adresse;
    showLoginError(lienQuiNeMarchePas(err));
  }
});

// Avant de se déconnecter, ce téléphone est retiré des sonneries du compte, dans chacune de ses familles
// (sinon il sonnerait encore pour lui après un changement de compte). Au plus 3 s : hors ligne, on se
// déconnecte quand même (le serveur rattrape, functions/jeton-unique.js). Un double appui ne fait qu'une
// déconnexion (retour.js bloque déjà le même bouton ; ce verrou couvre aussi les « Se déconnecter » des autres
// écrans pendant l'attente).
let deconnexionEnCours = false;
// Ménage de la copie locale lancé par une déconnexion, pas encore fini (la base est fermée le temps qu'il dure).
let menageEnCours = null;
document.querySelectorAll('[data-action=logout]').forEach((btn) => btn.addEventListener('click', async () => {
  if (deconnexionEnCours) return;
  deconnexionEnCours = true;
  try {
    // Un envoi pas encore parti reste sur ce téléphone, pour ce compte seulement (24/12) : on le dit avant.
    const gardes = session ? (await mesEnvoisGardes()).length : 0;
    const reste = !gardes ? '' : gardes > 1 ? `\n${gardes} envois ne sont pas encore partis. Ils partiront quand vous vous reconnecterez ici.`
      : '\n1 envoi n\'est pas encore parti. Il partira quand vous vous reconnecterez ici.';
    // Un rappel ajouté sans réseau vit dans la copie locale de la base, effacée à la déconnexion : on le dit avant (choix
    // de Tanguy, 31/12). Un envoi en route dans cette page (enVol) est gardé à part, la phrase d'avant le dit déjà.
    const perdu = session && !enVol.size && await Promise.race([
      changementEnAttente([...new Set([...myFamilies.map((f) => f.fid), session.fid])]),
      new Promise((ok) => setTimeout(() => ok(false), 2500))]).catch(() => false)
      ? '\nUn changement n\'est pas encore enregistré. Il sera perdu.' : '';
    await poserQuestion(`Se déconnecter de Papote sur ce téléphone ?${reste}${perdu}`, async () => {
      const uid = session?.uid || authUser?.uid;
      const fids = [...new Set([...myFamilies.map((f) => f.fid), session?.fid].filter(Boolean))];
      // Pas encore de famille et arrivé par un lien d'invitation (mauvaise adresse, on se déconnecte pour en changer) :
      // l'invitation est celle du téléphone, pas du compte ; elle reste pour la connexion suivante (14/12). Avant, elle
      // était oubliée avec le compte, et le nouveau compte arrivait sur « Entrez le code famille ».
      const invitation = !session && inviteCode() ? [inviteCode(), invitePour(), invitePar()] : null;
      stopSession();
      // Un bandeau du compte qui part (« Photo envoyée à Mamie Emma », 4 s) ne reste pas sous les yeux du suivant.
      clearTimeout(toast.timer);
      $('toast').hidden = true;
      show('loading');
      // Une seconde au plus (Tanguy, 09/12 : « On y est presque… » s'affichait, la déconnexion attendait jusqu'à 3 s le
      // retrait des sonneries, puis l'effacement de la copie locale de la base, plusieurs secondes sur un téléphone).
      // Le retrait des sonneries a 0,8 s (le serveur rattrape, functions/jeton-unique.js) ; la page de connexion
      // s'affiche dès que le compte est sorti, et le ménage de la copie locale se finit derrière elle : la prochaine
      // entrée dans l'appli l'attend (enterApp).
      await forgetThisPhone(fids, uid, 800);
      await logOut();
      // Appli Android : notifications affichées et nom de la personne dans « Partager » s'effacent aussi (absent des versions d'avant).
      try { window.PapoteAndroid?.deconnexion?.(); } catch (e) { /* rien */ }
      myFamilies = [];
      // Tout ce qui est propre au compte est oublié sur ce téléphone : « Vos informations », famille, copie locale de la base.
      oublierCompte();
      if (invitation) rememberInviteCode(...invitation);
      menageEnCours = viderCacheLocal().then(() => true, () => true);
      showLogin(false);
    });
  } finally {
    deconnexionEnCours = false;
  }
}));

// L'écran d'où part « Rejoindre une autre famille » (et où ramène son Retour) : la page, sa barre du bas, sa place.
let rejoindreDepuis = null;
let defilRetourRejoindre = null; // place rendue par revenirDeRejoindre, remise après le forward du Retour du téléphone
document.querySelectorAll('[data-action=other-family]').forEach((btn) => btn.addEventListener('click', () => {
  const vue = VIEWS.find((v) => v !== 'loading' && !$(v).hidden);
  rejoindreDepuis = session && vue && !VUES_PARCOURS.includes(vue)
    ? { session, vue, barre: document.body.classList.contains('depuis-barre'), defil: window.scrollY } : null;
  showJoin(myFamilies.length > 0, { attente: vue === 'view-pending' });
}));

// « Retour » et « Plus tard » : le lien d'invitation est oublié (sinon il serait reproposé aussitôt).
// Venu de sa famille (« Rejoindre une autre famille » de Mon profil, de Réglages…) : on revient à l'écran d'où l'on
// vient, à la même place, sans rien recharger. Avant (Tanguy, 09/12 : « il actualise l'app et renvoie sur accueil »),
// Retour relançait tout le démarrage de l'appli : écran de chargement, relecture des familles, puis l'accueil.
function revenirDeRejoindre() {
  // Venu de « Il n'y a plus qu'à patienter » : la demande court toujours, on y revient.
  if (attenteLaissee) { attenteLaissee = false; forgetInviteCode(); if (stopPending) { show('view-pending'); return undefined; } return enterApp(); }
  if (invitationLaissee) { invitationLaissee = false; skipInvites = false; return enterApp(); }
  forgetInviteCode();
  const d = rejoindreDepuis;
  rejoindreDepuis = null;
  defilRetourRejoindre = null;
  if (!d || !session || d.session !== session) return enterApp();
  show(d.vue, d.barre);
  defilRetourRejoindre = d.defil;
  // La place d'avant, reposée aussi juste après : par le Retour du téléphone, le navigateur remet parfois la page en
  // haut en rejouant son propre historique, une fraction de seconde plus tard.
  const replacer = () => { if (!$(d.vue).hidden && session === d.session) window.scrollTo(0, d.defil); };
  requestAnimationFrame(replacer);
  for (const ms of [120, 350]) setTimeout(replacer, ms);
  return undefined;
}
$('btn-join-back').addEventListener('click', revenirDeRejoindre);
$('join-later').addEventListener('click', revenirDeRejoindre);
$('btn-skip-invites').addEventListener('click', () => { skipInvites = true; return enterApp(); });

// Plusieurs familles : le nom en haut de l'accueil ouvre la liste, dans la page. Chaque famille y a la photo de la
// personne et l'état de sa tablette (Tanguy, 29/12 : une seule ligne de texte, « on peut faire mieux que ça »).
const SANS_ETAT = { texte: 'État de la tablette inconnu', ok: false };
const initialeFamille = (nom) => ((nom || '').trim().split(/\s+/).pop()[0] || '?').toUpperCase(); // « Mamie Emma » : E
/** Ce que la carte d'une famille montre de sa tablette, d'après ses fiches (role 'tablette'). */
function carteTablette(tablettes, veille, colis) {
  const vue = Math.max(0, ...tablettes.map((t) => (t.lastOnline ? toDate(t.lastOnline).getTime() : 0)));
  const ok = !!vue && heureServeur() - vue < silenceTolereMs(veille);
  return {
    photo: tablettes.map((t) => t.face).find(Boolean) || null,
    etat: { ok, texte: !tablettes.length ? ATTENTE[colis?.etape]?.etat || 'Pas encore de tablette' : ok ? 'Tablette en ligne' : 'Tablette hors ligne' },
  };
}
/** Lit la tablette de chaque autre famille et la garde dans myFamilies ; pret(f) à chaque réponse. */
function lireTablettesDesFamilles(pret = () => {}) {
  for (const f of myFamilies.filter((x) => x.fid !== session?.fid)) {
    // Sa famille relue aussi (01/01) : restée comme à l'ouverture de Papote, la carte disait encore « Tablette en
    // préparation » quand le colis était parti, et même une fois la tablette allumée chez la personne.
    Promise.all([getDocs(query(collection(db, 'families', f.fid, 'members'), where('role', '==', 'tablette'))), familyBrief(f.fid)]).then(([snap, lue]) => {
      if (lue.name) Object.assign(f, { veille: lue.veille, chezPapote: lue.chezPapote, colis: lue.colis });
      // Réponse de la copie du téléphone (sans réseau) : la photo sert, l'état serait périmé.
      const c = carteTablette(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((t) => !chezPapote(t, f.chezPapote || {})), f.veille, f.colis);
      f.photo = c.photo || (snap.metadata?.fromCache ? f.photo : null);
      f.etat = snap.metadata?.fromCache ? null : c.etat;
      pret(f);
    }).catch(() => { f.etat = null; pret(f); });
  }
}
$('family-switch').addEventListener('click', async () => {
  const ici = session?.fid;
  const sansNom = !!session?.family?.nomAChoisir;
  const actuelle = carteTablette(tabletMembers, session?.family?.veille, session?.family?.colis);
  // Celle qui est ouverte en premier, puis les autres dans leur ordre habituel.
  const lignes = [...myFamilies].sort((a, b) => (b.fid === ici) - (a.fid === ici)).map((f) => (f.fid === ici
    ? { fid: f.fid, nom: sansNom ? 'Votre espace famille' : f.name, initiale: initialeFamille(sansNom ? 'Famille' : f.name), ouverte: true, photo: actuelle.photo, etat: membresDuCache ? SANS_ETAT : actuelle.etat }
    : { fid: f.fid, nom: f.name, initiale: initialeFamille(f.name), photo: f.photo, etat: f.etat }));
  const fenetre = fenetreFamilles(lignes);
  // Sans réponse (pas de réseau) : jamais un état deviné, seulement ce que fait la carte.
  const attente = setTimeout(() => lignes.forEach((l) => { if (!l.ouverte && !myFamilies.find((f) => f.fid === l.fid)?.etat) fenetre.maj(l.fid, { etat: SANS_ETAT }); }), 4000);
  lireTablettesDesFamilles((f) => fenetre.maj(f.fid, { photo: f.photo, etat: f.etat || SANS_ETAT }));
  const choix = await fenetre.fin;
  clearTimeout(attente);
  if (!choix || choix === ici) return;
  saveFamilyId(choix);
  const nom = lignes.find((l) => l.fid === choix)?.nom;
  // Retiré de celle-là entre-temps : Papote rouvre l'autre ; sans un mot, le toucher semblait ne rien faire (01/01).
  enterApp().then(() => {
    if (session && session.fid !== choix && !myFamilies.some((f) => f.fid === choix)) notice(`Vous ne faites plus partie de la famille${nom ? ` ${deOuD(nom)}${nom}` : ''}.`);
  });
});

function showLogin(legacy) {
  $('login-legacy').hidden = !legacy;
  lienParti(false);
  // iPhone, app installée, rouverte après être allée chercher le lien dans l'e-mail : on peut le coller.
  const attendu = isIos() && launchedFromHomeScreen() ? pendingEmail() : '';
  // Appli rouverte après être allée lire le code dans l'e-mail : la page du code, directement (Android aussi).
  if (codeAttendu() && (attendu || codePossible())) { showCode(pendingEmail()); return; }
  $('form-paste-link').hidden = !attendu;
  // Appli installée sur iPhone : on y reçoit un code, pas un lien.
  // Sur une seule ligne, même sur un petit téléphone (Tanguy, 18/12 : deux lignes « font un peu tache »).
  $('login-email-titre').textContent = codePossible() ? 'Recevoir un code par e‑mail' : 'Recevoir un lien par e‑mail';
  $('btn-email').textContent = codePossible() ? 'Recevoir le code' : 'Recevoir le lien';
  if (attendu) $('login-email').value = attendu;
  else if (adresseInvitee && !$('login-email').value) $('login-email').value = adresseInvitee;
  // Lien demandé puis page rechargée ou appli fermée avant de l'avoir touché (04/12) : l'adresse est déjà là, il n'y
  // a qu'à toucher « Recevoir le lien » si l'e-mail n'est pas arrivé.
  else if (!$('login-email').value && pendingEmail()) $('login-email').value = pendingEmail();
  phraseInvitation();
  showLoginError('');
  // La toute première ouverture commence par « Bienvenue sur Papote » (Tanguy, 29/12), une fois par téléphone.
  show(legacy || bienvenueVue() || attendu || pendingEmail() ? 'view-login' : 'view-bienvenue');
  majAttenteLien();
}
const BIENVENUE_KEY = 'papote.bienvenueVue';
function bienvenueVue() { try { return localStorage.getItem(BIENVENUE_KEY) === '1'; } catch (e) { return false; } }
function noterBienvenueVue() { try { localStorage.setItem(BIENVENUE_KEY, '1'); } catch (e) { /* rien */ } }
// Flèche de la connexion : retour à « Bienvenue », ou à l'adresse quand le lien vient de partir (30/12).
$('login-retour').addEventListener('click', () => { if ($('email-sent').hidden) show('view-bienvenue'); else $('email-changer').click(); });
$('bienvenue-ok').addEventListener('click', () => { noterBienvenueVue(); show('view-login'); });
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
let joinSansFamille = false; // « Rejoindre » ouvert pour quelqu'un qui n'a encore aucune famille
let invitationLaissee = false;
let attenteLaissee = false; // « Ce n'est pas la bonne famille ? » touché pendant l'attente
function showJoin(canGoBack, { lienInconnu = false, laissee = false, attente = false } = {}) {
  invitationLaissee = laissee;
  attenteLaissee = attente;
  joinSansFamille = !canGoBack;
  erreurDouce($('join-error'), $('join-code'), '');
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
  // « Plus tard » sur une invitation, sans autre famille : la flèche y ramène (avant, seul le code était proposé).
  $('btn-join-back').hidden = invitationLaissee || attenteLaissee ? false : !canGoBack || proposition;
  $('join-logout').hidden = canGoBack;
  $('join-supprimer').hidden = canGoBack;
  // Lien d'invitation d'un proche : le code est déjà là, il n'y a qu'à toucher « Rejoindre ».
  $('join-code-wrap').hidden = !!code;
  $('join-help').textContent = !code ? JOIN_AIDE
    : `Un responsable de la famille va vous accepter.${proposition ? ' Vous gardez aussi vos autres familles.' : ''}`;
  $('form-join').querySelector('button[type=submit]').textContent = code ? 'Rejoindre la famille' : 'Rejoindre';
  show('view-join');
}

function defaultName() {
  const user = currentAuthUser();
  return (user?.displayName || '').split(' ')[0] || '';
}

let authUser = null;
const currentAuthUser = () => authUser;

let invitationSeule = null;
async function rejoindreInvitation(inv, bouton, erreur) {
  const mot = bouton.textContent;
  showError(erreur, '');
  // Réseau lent : le bouton grisé seul ne disait pas que ça travaille (revue du 28/11).
  bouton.disabled = true;
  bouton.textContent = 'Un instant…';
  try {
    await acceptInvitation(inv, savedPrenom());
    saveFamilyId(inv.fid);
    await enterApp();
  } catch (err) {
    console.error(err);
    showError(erreur, err?.code === 'pas-de-reseau' ? 'Vérifiez la connexion internet, puis réessayez.'
      // Annulée, trop vieille ou famille complète : réessayer n'y changera rien, seule une nouvelle invitation.
      : err?.code === 'permission-denied' ? `Cette invitation ne fonctionne plus. Demandez à ${inv.invitedBy || 'la personne'} de vous en envoyer une autre.`
        : 'Impossible de rejoindre pour le moment. Réessayez dans un instant.');
  } finally {
    bouton.textContent = mot;
    bouton.disabled = false;
  }
}
// Une invitation : toute la page pour elle. Plusieurs familles : une carte chacune, au-dessus de l'enveloppe.
function showInvitations(invitations) {
  const seule = invitations.length === 1 ? invitations[0] : null;
  invitationSeule = seule;
  photosInvitation = [];
  if (seule && !seule.preparee) demanderPhotosInvitation(seule);
  showError($('invited-error'), '');
  // Famille préparée à la commande (functions/famille-preparee.js) : c'est l'espace de celui qui a payé.
  $('invited-phrase').textContent = seule?.preparee ? 'Votre commande est bien enregistrée.'
    : seule ? `${seule.invitedBy || 'Un responsable'} vous invite.` : `${invitations.length} familles vous invitent.`;
  $('invited-rejoindre').hidden = !seule;
  $('invited-rejoindre').textContent = seule?.preparee ? 'Entrer dans ma famille' : 'Rejoindre la famille';
  $('invitations').replaceChildren(...(seule ? [] : invitations.map((inv) => {
    const carte = document.createElement('div');
    carte.className = 'pas-carte pas-invitation';
    carte.innerHTML = '<div><strong></strong><span></span></div><button type="button" class="primary">Rejoindre</button>';
    carte.querySelector('strong').textContent = inv.preparee ? 'Votre espace famille' : `Famille ${deOuD(inv.familyName)}${inv.familyName}`;
    carte.querySelector('span').textContent = inv.preparee ? 'Votre commande est enregistrée.' : `${inv.invitedBy || 'Un responsable'} vous invite.`;
    const b = carte.querySelector('button');
    if (inv.preparee) b.textContent = 'Entrer';
    b.addEventListener('click', () => rejoindreInvitation(inv, b, $('invited-error')));
    return carte;
  })));
  $('btn-skip-invites').hidden = false;
  show('view-invited');
}
$('invited-rejoindre').addEventListener('click', () => { if (invitationSeule) rejoindreInvitation(invitationSeule, $('invited-rejoindre'), $('invited-error')); });

// En attente : on écoute sa propre fiche, l'app s'ouvre dès qu'un responsable accepte.
function showPending(fid) {
  stopPending?.();
  $('join-code').value = ''; // demande faite dans un autre onglet : le code du lien était encore ici
  let vue = false; // la demande a bien été vue : sa fiche qui disparaît est une réponse, pas une écriture pas encore faite
  stopPending = onSnapshot(doc(db, 'families', fid, 'members', authUser.uid), { includeMetadataChanges: true }, (snap) => {
    if (!snap.exists()) {
      if (!vue && snap.metadata.fromCache) return; // demande tout juste écrite, pas encore dans la copie du téléphone
      stopPending?.();
      stopPending = null;
      // Dit calmement (24/12) : le proche retombait sur « Rejoindre une famille » sans un mot.
      const reponse = vue && !snap.metadata.fromCache;
      if (reponse) oublierAttente();
      enterApp().then(() => { if (reponse) notice(DEMANDE_REFUSEE); });
      return;
    }
    vue = true;
    if (snap.data().status !== 'pending') {
      stopPending?.();
      stopPending = null;
      saveFamilyId(fid);
      enterApp();
    }
  }, () => {});
  const note = attenteNotee();
  const nom = note?.fid === fid ? note.pour : '';
  const fort = document.createElement('strong');
  fort.textContent = nom;
  $('pending-phrase').replaceChildren('Un responsable de la famille ', ...(nom ? [deOuD(nom), fort, ' '] : []), 'doit vous accepter. Vous recevrez un e‑mail dès que c\'est fait.');
  show('view-pending');
}

// Retour sur l'appli pendant « Rejoindre une famille » (qui dit de demander une invitation par e-mail) ou pendant
// l'attente : l'invitation reçue entre-temps s'affiche, et une autre demande déjà acceptée ouvre sa famille. Avant, il
// fallait fermer l'appli et la rouvrir. Un code en train d'être tapé n'est jamais interrompu.
async function revoirArrivee() {
  const compte = authUser;
  const vue = () => (!$('view-pending').hidden ? 'attente'
    : !$('view-join').hidden && joinSansFamille && !inviteCode() && !$('join-code').value.trim()
      && !$('form-join').querySelector('button[type=submit]').disabled ? 'rejoindre' : '');
  const depart = vue();
  if (document.hidden || !depart || session || !compte) return;
  const [memberships, invitations] = await Promise.all([myMemberships().catch(() => null), myInvitations()]);
  if (!memberships || vue() !== depart || session || authUser !== compte || document.querySelector('.dialog-back:not(.closing)')) return;
  const acceptee = memberships.find((m) => m.status !== 'pending');
  if (acceptee) saveFamilyId(acceptee.fid);
  else if (skipInvites || !invitations.some((inv) => !memberships.some((m) => m.fid === inv.fid))) return;
  enterApp();
}
document.addEventListener('visibilitychange', revoirArrivee);

// L'entrée dans l'appli ne reste jamais bloquée sur l'écran de démarrage (09/12). Avant, une erreur imprévue pendant
// l'entrée (lecture refusée juste après une connexion, base pas encore rouverte…) laissait les trois points et
// « On y est presque… » pour toujours : le message d'erreur s'écrivait sur la page de connexion, cachée derrière.
// Il fallait actualiser. Maintenant : un nouvel essai tout seul une seconde plus tard ; s'il échoue aussi, la page de
// connexion revient avec un mot simple (et l'appli réessaie dès qu'on revient dessus). L'erreur part dans la boîte noire.
let entreeRatee = 0;
async function enterApp() {
  try {
    await entrerDansLAppli();
    entreeRatee = 0;
    finOuverture();
  } catch (err) {
    console.error('Entrée dans l\'appli', err);
    try { window.__papoteNoter?.(`entrée dans l'appli : ${err?.code || err?.name || ''} ${err?.message || err}`); } catch (e) { /* rien */ }
    entreeRatee++;
    // La copie du téléphone n'a pas suffi (26/12) : le nouvel essai attend le serveur.
    finOuverture();
    if (entreeRatee <= 1) {
      await new Promise((r) => setTimeout(r, 1000));
      return enterApp();
    }
    entreeRatee = 0;
    stopSession();
    showLogin(false);
    showLoginError('Papote n\'a pas pu s\'ouvrir. Vérifiez la connexion internet, puis touchez à nouveau le bouton.');
  }
  return undefined;
}
// Ouverte sans internet (26/12) : ce qu'elle demande une seule fois au serveur à l'ouverture (relais des appels, sonnerie
// de ce téléphone) est redemandé au retour du réseau, sans recharger la page.
let ouverteSansReseau = false;
addEventListener('online', () => {
  if (!ouverteSansReseau || !session) return;
  ouverteSansReseau = false;
  warmUpCalls();
  if (pushAllowed() || inNativeApp()) enablePush(fidsDuCompte(), session.uid);
  chargerJetonNatif();
});
// Autre famille que la dernière ouverte : ses membres, ses invitations et la fin de sa commande ne servent pas pour
// celle-ci en attendant le serveur (01/01 : « Annuler ma commande » de l'une restait sur la page de l'autre, et ses
// membres décidaient quelles invitations étaient devenues inutiles).
let familleLue = null;
function oublierFamilleLue() {
  allMembers = [];
  tabletMembers = [];
  membresDuCache = true;
  faces = {};
  myFace = null;
  membresOuverts = false;
  invitationsRecues = null;
  invitationsAffichees = null;
  finCle = null;
  finInfo = null;
  for (const id of ['members', 'invitations-sent']) $(id).replaceChildren();
  for (const id of ['invitations-carte', 'btn-retracter', 'retract-info', 'btn-reprendre', 'retour-box']) $(id).hidden = true;
}
async function entrerDansLAppli() {
  stopSession();
  show('loading');
  // Déconnexion juste avant : la copie locale de la base finit de s'effacer avant toute lecture (8 s au plus ; un
  // ménage qui ne finit pas : Papote se recharge propre, comme après un retrait de la famille).
  if (menageEnCours) {
    const menage = menageEnCours;
    const fini = await Promise.race([menage, new Promise((r) => setTimeout(() => r(false), 8000))]);
    if (menageEnCours === menage) menageEnCours = null;
    if (!fini) { location.reload(); return; }
  }
  authUser = await currentUser();
  if (!isRealAccount(authUser)) { showLogin(!!savedFamilyId()); return; }
  // Compte ouvert par le billet de la page « Merci », entré cette fois par un lien d'e-mail ou par Google : sa boîte
  // est prouvée, le serveur ferme les connexions d'avant (compte.js). Sans la marque : aucun appel, rien ne change.
  await prouverBoite();
  identiteDuCompte(authUser.uid);
  noterBienvenueVue(); // déjà entré sur ce téléphone : après « Se déconnecter », la connexion directement
  // Bascule en Europe : la bonne base et le bon bucket avant toute lecture.
  await choisirBase();
  if (bucketUrl()) ouvrirStorage(bucketUrl());
  // Lectures de l'ouverture faites en même temps plutôt que l'une après l'autre : deux allers-retours vers la
  // base au lieu de six avant d'afficher la famille.
  let lectureSession = null;
  let illisible = null;
  let urgent = false;
  try {
    const saved = savedFamilyId();
    const [completee, lues, invitationsLues] = await Promise.all([
      saved ? tagLegacyMember(saved) : false,
      myMemberships(),
      myInvitations(),
    ]);
    // Fiche d'avant tout juste complétée (uid ajouté) : elle n'était pas encore dans la liste.
    const memberships = completee ? await myMemberships() : lues;
    await verifierAttente(memberships);
    await retrouverAnniv(memberships);
    // Celui qui a payé a donné le nom à la commande : le sien aussi, sauf le nom d'attente (functions/famille-preparee.js).
    nomInvitationMoi = invitationsLues.find((inv) => inv.familyName && !(inv.preparee && inv.familyName === 'Votre proche'))?.familyName || '';
    // Lien avec une famille pour le code SMS : une invitation, ou une fiche même en attente (« Rejoindre » refusé pour
    // un numéro déjà pris : la fiche existe, l'invitation est effacée ; serveur, lienFamille).
    fidFicheMoi = memberships.find((m) => m.member && m.member.role !== 'tablette')?.fid || '';
    inviteParEmail = invitationsLues.length > 0 || !!fidFicheMoi;
    const active = memberships.filter((m) => m.status !== 'pending');
    // Un appel à prendre ou à rendre (notification touchée, écran d'appel de l'appli Android) passe avant tout : la
    // page d'invitation d'une autre famille, un lien gardé ou un numéro à revoir le laissaient sonner derrière
    // (30/12). Ils reviennent à l'ouverture d'après.
    urgent = active.length > 0
      && !!(window.PapoteNatif || answerPending || rappelerPending || appelerPending || currentCall || callStarting);
    // « Vos informations » : jamais dans l'écran d'appel de l'app Android, ni devant un appel.
    if (!window.PapoteNatif && !connaitMoi(memberships) && !urgent) { const commande = invitationsLues.find((inv) => inv.preparee); showMoi(commande?.prenom, commande?.telephone); return; }
    const invitations = invitationsLues.filter((inv) => !memberships.some((m) => m.fid === inv.fid));
    // Arrivé par le bouton « Rejoindre la famille » de l'e-mail d'invitation, qui vient de le connecter (03/12) : il
    // a déjà dit oui, pas de 2e « Rejoindre la famille » pour cette famille-là. Échec : l'invitation est montrée.
    if (parInvitationDirecte && invitations.length && inviteCode()) {
      parInvitationDirecte = false;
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
    if (invitations.length && !skipInvites && !urgent) { showInvitations(invitations); return; }
    if (!active.length) {
      // Deux demandes (mauvaise famille d'abord) : la dernière faite, c'est sa réponse qu'on attend.
      const quand = (m) => m.member?.joinedAt?.toMillis?.() ?? Infinity;
      const pending = memberships.filter((m) => m.status === 'pending').sort((a, b) => quand(b) - quand(a))[0];
      // Lien d'une autre famille ouvert pendant l'attente (mauvais code d'abord, puis le bon lien) : il était oublié
      // sans un mot. La flèche ramène à l'attente.
      const lien = pending && inviteCode();
      const fidLien = lien ? await familleDuCode(lien) : null;
      const deja = fidLien && memberships.find((m) => m.fid === fidLien);
      if (lien && !deja) { showJoin(false, { lienInconnu: fidLien === null, attente: true }); return; }
      if (deja) { noterAttente(fidLien, invitePour()); forgetInviteCode(); }
      if (pending) showPending((deja || pending).fid);
      else showJoin(false, { laissee: invitations.length > 0 });
      direRefus();
      return;
    }
    // Lien ou QR code d'invitation ouvert par un proche qui a déjà sa famille (Tanguy, 18/11) : avant, il était
    // oublié sans un mot. Déjà dans cette famille : l'appli s'y ouvre. Demande déjà faite ou invitation par e-mail
    // laissée pour plus tard : rien de plus. Sinon : « Rejoindre la famille de X » (Rejoindre / Plus tard).
    let choisie = saved;
    const lien = urgent ? null : inviteCode();
    if (lien) {
      const fidLien = await familleDuCode(lien);
      if (fidLien && active.some((m) => m.fid === fidLien)) choisie = fidLien;
      else if (fidLien && memberships.some((m) => m.fid === fidLien)) demandeEnvoyee = { fid: fidLien, pour: invitePour(), deja: true };
      else if (!fidLien || !invitationsLues.some((inv) => inv.fid === fidLien)) {
        showJoin(true, { lienInconnu: fidLien === null });
        return;
      }
      forgetInviteCode();
    }
    const chosen = active.find((m) => m.fid === choisie) || active[0];
    saveFamilyId(chosen.fid);
    lectureSession = loadMembership();
    lectureSession.catch(() => {}); // attendue plus bas : son erreur y est traitée
    myFamilies = await Promise.all(active.map(async (m) => { const f = await familyBrief(m.fid); return { fid: m.fid, name: f.name || 'Famille', veille: f.veille, chezPapote: f.chezPapote, colis: f.colis }; }));
    renderFamilySwitch(chosen.fid);
  } catch (err) {
    console.error('Familles illisibles', err);
    illisible = err;
  }
  session = await (lectureSession || loadMembership());
  // « Rejoindre une famille » seulement si le serveur a répondu ; sinon enterApp réessaie, puis le dit (25/12).
  if (!session && illisible) throw illisible;
  if (!session) { showJoin(false); return; }
  if (familleLue !== session.fid) { familleLue = session.fid; oublierFamilleLue(); }
  // Mon numéro, s'il manque à ma fiche : écrit seulement s'il n'est celui d'aucun autre proche de la famille.
  if (!urgent) {
    const entree = session;
    if (await telALEntree()) return;
    if (session !== entree) return; // autre famille touchée entre-temps : c'est elle qui s'ouvre
    forgetInviteCode();
  }
  mediasDeCetteFamille();
  oublierFamilleAvant();
  const familleChangee = messagesDeCetteFamille();
  applyFamily();
  watchFamily();
  abonnerMembres();
  stopTabletBusy?.();
  stopTabletBusy = watchTabletBusy(session.fid, (busy) => { tabletInCall = busy; renderCallTile(); });
  stopIncoming?.();
  stopIncoming = watchIncomingCalls(session.fid, session.uid,
    (uid) => tabletMembers.some((m) => m.id === uid), appelsEntrants);
  renderPauseNudge();
  // App Android aux notifications coupées : enablePush retire son jeton (le serveur prévient autrement).
  if (pushAllowed() || inNativeApp()) enablePush(fidsDuCompte(), session.uid);
  etatNotifs = etatAutorisationNotifs();
  if (sonnerieOkPending) {
    sonnerieOkPending = false;
    toast(`C'est bon : ce téléphone reçoit les appels ${deOuD(session.family.name)}${session.family.name}. Gardez le son allumé.`);
  }
  warmUpCalls();
  startAgenda(session, setNotifReminders, visageCarre, setNotifAnniversaires);
  chargerMasques(session.fid, session.uid);
  startNotifs(session);
  const install = renderInstallCard();
  renderAccount();
  appliquerGenre();
  // L'accueil s'affiche une fois complet (état de la tablette, cartes, bouton « Installer l'app ») :
  // rien ne s'ajoute ensuite au-dessus des tuiles. 1,5 s au plus, même sans réseau.
  const ouverte = session;
  ouverteSansReseau = ouvertureSurLaCopie() || horsReseau();
  await Promise.race([Promise.all([membresServeur, install]), new Promise((ok) => setTimeout(ok, ouverteSansReseau ? 300 : 1500))]);
  if (session !== ouverte) return;
  // Arrivé par un lien (e-mail « Merci ! », mandat SEPA, « Rappeler », notification « Une photo ? ») : ce lien passe
  // d'abord. Le petit guide de bienvenue ne s'ouvre pas par-dessus (vrai iPhone, 03/12 : deux fenêtres l'une sur
  // l'autre sur un nouveau téléphone) ; il attend la prochaine ouverture de l'appli.
  let retourPaiement = false;
  try { retourPaiement = localStorage.getItem(ABO_OK_KEY) === '1'; } catch (e) { /* rien */ }
  const parLien = sharedPending || sepaOkPending || payeurOkPending || regleOkPending || appelerPending || rappelerPending || reglagesPending
    || abonnementPending || envoyerPending || !!voirPending || avisPending || retourPaiement;
  const rouvert = !parLien && rouvrirEcran();
  if (!rouvert) goHome();
  rendreEcran($(VIEWS.find((v) => !$(v).hidden)));
  prechargerQr();
  if (myFamilies.length > 1) lireTablettesDesFamilles(); // photos prêtes avant d'ouvrir « Changer de famille »
  const messageRecent = reprendreBrouillonMessage() && !familleChangee; // revenu sur cette famille : l'accueil, pas Messages
  renderOutbox();
  flushOutbox();
  annoncerDemande();
  if (!parLien) { sosRetardPret = session; sosRetardSuivre(); } // avant le petit guide et les autres fenêtres d'ouverture
  if (!parLien && !rouvert && !document.querySelector('.dialog-back:not(.closing)')) {
    // Applis Papote : « Configurer votre téléphone » une fois, avant tout le reste (Tanguy, 23/12) ; le petit guide
    // vient ensuite, s'il a encore lieu d'être.
    const config = configurationTelephone();
    if (configurerAFaire(config)) ouvrirConfigurer(config).then(() => { if (session === ouverte && accueilLibre()) accueilPremiereFois(); });
    else accueilPremiereFois();
    // Un instant pour les photos de la famille ; rien ne s'ouvre par-dessus autre chose (accueilLibre).
    setTimeout(() => { if (session === ouverte) annoncerFete(); }, 700);
  }
  // Là où l'on en était (04/12) : la feuille d'envoi, le rappel ou le message commencés reviennent à l'écran.
  if (!parLien) reprendreEcran(messageRecent, familleChangee);
  else if (!sharedPending && !envoyerPending) chargerCommences(); // mis de côté : là quand on rouvrira la fenêtre (01/01)
  if (sharedPending) {
    sharedPending = false;
    // Une photo mise de côté avant : relue d'abord, comme ci-dessous ; la partagée s'y ajoute au lieu de l'effacer (01/01).
    if (sansAbonnement()) openShared();
    else chargerCommences().then(() => { if (session === ouverte) openShared(); });
  }
  if (sepaOkPending) {
    sepaOkPending = false;
    try { history.replaceState(history.state, '', location.pathname); } catch (e) { /* rien */ }
    ecrireSepa(SEPA_ENVOYE_KEY, session.fid, Date.now());
    renderSepa();
    annoncerSepa();
  }
  if (regleOkPending) {
    regleOkPending = false;
    try { history.replaceState(history.state, '', location.pathname); } catch (e) { /* rien */ }
    annoncerRegle();
  }
  if (payeurOkPending) {
    payeurOkPending = false;
    try { history.replaceState(history.state, '', location.pathname); } catch (e) { /* rien */ }
    carteAjouteeLe = Date.now();
    renderSepa();
    renderPayeur(amFamilyAdmin(), session.family?.abonnement);
    annoncerPayeur();
  }
  chargerJetonNatif();
  if (appelerPending) { appelerPending = false; appelerDesQuePossible(); }
  else if (rappelerPending) { rappelerPending = false; const sos = sosPending; sosPending = null; offerCallBack(sos); }
  else if (reglagesPending) { reglagesPending = false; ouvrirReglages('profil'); } // « Arrière-plan » est dans Mon profil
  else if (abonnementPending) {
    // « Arrêter l'abonnement » d'un e-mail : la page où se trouve « Résilier l'abonnement ».
    const page = abonnementPending === 'arreter' && !$('btn-abo-page').hidden;
    abonnementPending = false;
    if (page) { ouvrirReglages('profil'); $('btn-abo-page').click(); } else ouvrirAbonnement();
  }
  else if (envoyerPending) {
    envoyerPending = false;
    // Une photo mise de côté avant de fermer Papote : relue d'abord, sinon la fenêtre s'ouvrait vide et l'effaçait (01/01).
    if (!sansAbonnement()) chargerCommences().then(() => { if (session === ouverte) openAdd('photo'); });
  }
  else if (voirPending) { const nom = voirPending; const post = postPending; voirPending = null; postPending = null; voirDesQuePossible(nom, 12, post); }
  else if (avisPending) { avisPending = false; ouvrirAvis(); }
  if (parLien) { sosRetardPret = session; sosRetardSuivre(); }
  if (!parLien) fenetreTelOuverture();
}

// Retour de la page « Passer au prélèvement » : « c'est noté » seulement quand le serveur l'a écrit sur la famille
// (25/12 ; l'adresse de retour ne le prouve pas). Après 20 s, on dit que c'est en cours.
async function annoncerSepa() {
  const ouverte = session;
  for (let i = 0; i < 40 && session === ouverte; i++) {
    if (session.family?.paiement?.moyen === 'sepa') {
      fenetreFaite('C\'est fait', 'Les prochains mois seront prélevés sur votre compte. Merci !');
      return;
    }
    await new Promise((ok) => setTimeout(ok, 500));
  }
  if (session === ouverte) notice('Votre demande de prélèvement est en cours. Elle s\'affichera dans « Abonnement » dans quelques minutes.');
}

// Retour de la page de paiement de « Payer à la place de… » : « vous payez maintenant » seulement quand le serveur l'a
// noté (25/12 ; l'adresse de retour seule ne le prouve pas). Il lui faut quelques secondes ; au bout de 20, on dit où on en est.
async function annoncerPayeur() {
  const ouverte = session;
  for (let i = 0; i < 40 && session === ouverte; i++) {
    if ((session.family?.payeurUid || session.family?.createdBy) === session.uid) {
      fenetreFaite('C\'est fait', 'Vous payez maintenant l\'abonnement. Les prochaines factures seront à votre nom.');
      return;
    }
    await new Promise((ok) => setTimeout(ok, 500));
  }
  if (session === ouverte) notice('Le changement de payeur est en cours. Il s\'affichera dans « Abonnement » dans quelques minutes.');
}

// « Donner mon avis » (e-mail « Papote, un mois après », Tanguy 16/12) : la page Aide s'ouvre, puis l'assistant sur
// la carte « Votre remarque ou idée » (mapapote.fr/chat-support.js, chargé à part : on l'attend jusqu'à 10 s).
// Assistant introuvable : la page Aide reste ouverte et un message donne l'adresse de l'équipe.
function ouvrirAvis(essai = 0) {
  if (!session?.family) return;
  if (essai === 0) ouvrirOnglet('support');
  let fait = false;
  try { fait = !!(window.papoteChat && window.papoteChat.remarque && window.papoteChat.remarque('', 'un-mois')); } catch (e) { fait = false; }
  if (fait) return;
  if (essai < 20) { setTimeout(() => ouvrirAvis(essai + 1), 500); return; }
  notice("L'assistant ne répond pas pour l'instant. Pour nous donner votre avis, écrivez-nous à contact@mapapote.fr : nous lisons chaque message.");
}

// Revenu sur l'appli après une fermeture ou un rechargement : l'écran où l'on écrivait se rouvre. Un seul à la fois,
// dans cet ordre : la photo ou la vidéo prête à partir, le rappel en cours, le message commencé (dans l'heure).
async function reprendreEcran(messageRecent, familleChangee) {
  const ouverte = session;
  const libre = () => session === ouverte && !$('view-home').hidden && $('sheet-post').hidden && $('sheet-reminder').hidden
    && !document.querySelector('.dialog-back:not(.closing), .guide-back') && $('call').hidden && $('incoming').hidden;
  // Vérifié sans paused() : à l'ouverture, une famille en pause ou résiliée n'a pas de fenêtre « arrêté » en plus.
  if (!session || sansAbonnement() || !abonnementOk(session.family) || window.PapoteNatif) return;
  if (await rouvrirEnvoiCommence()) return;
  if (!libre()) return;
  if (!familleChangee && agendaCommence(session, REPRISE_ECRAN_MS)) { openPage(pageAgendaCommence(session)); rouvrirAgendaCommence(); return; }
  if (messageRecent && $('message-text').value) openPage('messages');
}

function annoncerDemande() {
  if (!demandeEnvoyee && !refusADire) return;
  // Jamais par-dessus un appel : la fenêtre couvrait « Raccrocher » (01/01). Dit dès qu'il est fini.
  if (currentCall || callStarting || !$('call').hidden || !$('incoming').hidden) {
    const ici = session;
    setTimeout(() => { if (session === ici) annoncerDemande(); }, 1000);
    return;
  }
  direRefus();
  const demande = demandeEnvoyee;
  demandeEnvoyee = null;
  if (!demande || demande.fid === session?.fid) return;
  const famille = demande.pour ? `la famille ${deOuD(demande.pour)}${demande.pour}` : 'cette famille';
  if (demande.deja) notice(`Vous avez déjà demandé à rejoindre ${famille} : un responsable doit accepter votre arrivée.`);
  else fenetreFaite('Demande envoyée', `Un responsable de ${famille} va accepter votre arrivée. Elle apparaîtra ici, avec vos autres familles.`);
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
  sharedPending = params.has('partage');
  rappelerPending = params.has('rappeler');
  sosPending = sosDe(params);
  // Notification « la sonnerie marche » touchée, appli fermée (web/sw.js) : noté avant tout, la carte le dira.
  // Retiré de l'adresse : une page rechargée plus tard (jeton changé entre-temps) ne le redit pas.
  if (params.get('sonnerie') === 'ok') {
    noterSonnerieVerifiee();
    sonnerieOkPending = true;
    try {
      const sans = new URLSearchParams(location.search);
      sans.delete('sonnerie');
      history.replaceState(history.state, '', location.pathname + (sans.toString() ? `?${sans}` : ''));
    } catch (e) { /* rien */ }
  }
  reglagesPending = params.has('reglages');
  appelerPending = params.get('appeler') === 'video';
  abonnementPending = params.get('abonnement') === 'arreter' ? 'arreter' : params.get('abonnement') === '1';
  envoyerPending = params.get('envoyer') === 'photo';
  voirPending = voirDe(params);
  postPending = postDe(params);
  avisPending = params.get('avis') === '1';
  // Retiré de l'adresse : la carte ne se rouvre pas à chaque rechargement de la page.
  if (avisPending) {
    try {
      const sans = new URLSearchParams(location.search);
      sans.delete('avis');
      history.replaceState(history.state, '', location.pathname + (sans.toString() ? `?${sans}` : '') + location.hash);
    } catch (e) { /* rien */ }
  }
  // Retour de la page du mandat SEPA : merci, et l'encart reste caché le temps que le serveur note le compte.
  sepaOkPending = params.get('sepa') === 'ok';
  payeurOkPending = params.get('payeur') === 'ok';
  regleOkPending = params.get('regle') === 'ok';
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
  if (params.get('code') && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(invite)) adresseInvitee = invite;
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
    // Lien d'une autre adresse (téléphone partagé, deuxième adresse) : on entrait dans le compte d'ici sans un mot, et
    // Anne écrivait sous le nom de Marc (01/01). Le lien n'a pas servi : il marche encore une fois déconnecté.
    const autre = adresseDuLien();
    history.replaceState(null, '', location.pathname);
    if (autre && autre.toLowerCase() !== myEmail()) {
      await notice(`Ce téléphone est déjà connecté avec ${myEmail()}.\nPour entrer avec ${autre}, déconnectez-vous dans Réglages, puis touchez de nouveau le bouton de l'e\u2011mail.`);
    }
  } else if (isEmailLink()) {
    // L'adresse voyage dans le lien (Tanguy, 03/12) : connexion directe, sur n'importe quel téléphone ou navigateur.
    // Seule exception : lien demandé depuis l'appli de l'écran d'accueil d'un iPhone, à copier pour l'appli.
    if (lienPourAppli() && adresseDuLien() && isIos() && !launchedFromHomeScreen()) { showLienPourAppli(true); return; }
    const adresse = adresseDuLien();
    // Demandé dans un autre navigateur (ou par personne : robot d'une messagerie) : un toucher avant de se connecter.
    if (adresse && pendingEmail().toLowerCase() !== adresse.toLowerCase()) {
      parInvitationDirecte = !!params.get('code');
      showLienDirect(adresse);
      return;
    }
    try {
      const user = await completeEmailLink();
      if (!user) { showLienPourAppli(false); return; }
      parInvitationDirecte = !!params.get('code');
    } catch (err) {
      console.error(err);
      history.replaceState(null, '', location.pathname);
      // Déjà connecté malgré l'erreur (page rechargée pendant la connexion) : on entre.
      if (isRealAccount(await currentUser().catch(() => null))) { await enterApp(); return; }
      showLogin(false);
      // L'adresse du lien est déjà remplie : il reste à toucher « Recevoir le lien ».
      if (adresse && !$('login-email').value) $('login-email').value = adresse;
      showLoginError(lienQuiNeMarchePas(err));
      return;
    }
  } else if (params.get('billet') && params.get('code')) {
    // Bouton « Ouvrir l'appli Papote » de la page « Merci » du site : celui qui vient de payer entre sans se connecter
    // (Tanguy, 09/12). Déjà connecté sur ce téléphone : rien de plus, il garde son compte. Billet sans effet (adresse
    // déjà connue de Papote, trop vieux) : la connexion habituelle, l'adresse de la commande déjà remplie.
    history.replaceState(null, '', location.pathname);
    if (!isRealAccount(await currentUser().catch(() => null)) && await completeBillet(params.get('billet'))) parInvitationDirecte = true;
  } else if (params.toString()) {
    history.replaceState(null, '', location.pathname);
  }
  await enterApp();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Connecté ailleurs que dans cet onglet (Tanguy, 09/12 : « on est obligé d'actualiser »). Le bouton de l'e-mail ouvre
// Papote dans un NOUVEL onglet, et c'est lui qui est connecté ; l'onglet où le lien a été demandé restait sur
// « Regardez vos e-mails » jusqu'à ce qu'on l'actualise. Le téléphone prévient chaque onglet du changement de compte :
// un onglet resté sur la connexion entre alors tout seul dans l'appli. Une connexion faite ici même (Google, code,
// lien collé) entre déjà par son propre bouton : on laisse 0,4 s, et on ne fait rien si elle a déjà quitté la page.
const VUES_CONNEXION = ['view-bienvenue', 'view-login', 'view-code', 'view-link-email'];
const surLaConnexion = () => VUES_CONNEXION.some((v) => !$(v).hidden);
let entreeSeule = null;
function entrerSiConnecteAilleurs(user) {
  if (!isRealAccount(user) || !surLaConnexion() || entreeSeule) return;
  entreeSeule = setTimeout(() => {
    entreeSeule = null;
    if (!surLaConnexion() || !isRealAccount(auth.currentUser) || deconnexionEnCours) return;
    // Le lien resté dans l'adresse de cet onglet a servi ailleurs : il n'y a plus rien à en faire.
    if (isEmailLink()) history.replaceState(null, '', location.pathname);
    enterApp();
  }, 400);
}

// L'inverse : compte sorti (ou changé) dans une autre fenêtre du téléphone. Celle-ci gardait l'accueil d'avant, où plus
// rien ne partait, sans un mot ; et « Vos informations » de Marc, finies ici, devenaient celles d'Anne (01/01). Elle
// repart du compte d'aujourd'hui. Un appel en cours finit d'abord. baseFermee : même compte, mais plus rien ne se lit.
let suiteCompte = null;
function repartirSiCompteChange(baseFermee = false) {
  if (suiteCompte) return;
  const change = () => !!authUser?.uid && (baseFermee || auth.currentUser?.uid !== authUser.uid) && !surLaConnexion()
    && !deconnexionEnCours && !suppressionEnCours && !window.PapoteNatif;
  const voir = () => {
    suiteCompte = null;
    if (!change()) return;
    if (currentCall || callStarting) { suiteCompte = setTimeout(voir, 2000); return; }
    stopSession();
    show('loading');
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* rien */ }
    location.reload();
  };
  if (change()) suiteCompte = setTimeout(voir, 400);
}

start().finally(() => {
  suivreConnexion((user) => { entrerSiConnecteAilleurs(user); repartirSiCompteChange(); });
  // Onglet laissé derrière pendant qu'on lisait l'e-mail : au retour dessus, on regarde aussi (un onglet caché est
  // parfois prévenu en retard par le téléphone).
  document.addEventListener('visibilitychange', () => { if (!document.hidden) entrerSiConnecteAilleurs(auth.currentUser); });
  // Déjà connecté, renvoyé ici faute de réseau (enterApp) : l'appli s'ouvre dès que la connexion revient.
  addEventListener('online', () => entrerSiConnecteAilleurs(auth.currentUser));
});

// ---------- Barres de défilement visibles ----------
// Le téléphone cache sa barre : on en dessine une (rail clair, curseur indigo) sur les listes
// qui peuvent dépasser, comme sur la tablette.
function barreDefilement(el) {
  const wrap = document.createElement('div');
  wrap.className = `defil${el.classList.contains('sheet-body') ? ' defil-sheet' : ''}`;
  el.parentNode.insertBefore(wrap, el);
  wrap.append(el);
  el.classList.add('defil-zone');
  const rail = document.createElement('div');
  rail.className = 'defil-rail';
  rail.innerHTML = '<span></span>';
  wrap.append(rail);
  const pouce = rail.firstChild;
  const maj = () => {
    const { scrollHeight: h, clientHeight: c, scrollTop: t } = el;
    rail.hidden = h <= c + 2;
    if (rail.hidden) return;
    const H = rail.clientHeight;
    const ph = Math.max(28, (H * c) / h);
    pouce.style.height = `${ph}px`;
    pouce.style.transform = `translateY(${((H - ph) * t) / (h - c)}px)`;
  };
  el.addEventListener('scroll', maj, { passive: true });
  new ResizeObserver(maj).observe(el);
  new MutationObserver(maj).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  maj();
}
['wifi-list', 'logs', 'form-post', 'form-reminder'].forEach((id) => barreDefilement($(id)));
barreDefilement(document.querySelector('#sheet-wifi .sheet-body'));
barreDefilement(document.querySelector('#sheet-zip .sheet-body'));

// Gros caractères du téléphone (revue du 28/11) : si un mot des cases de l'accueil ne tient plus à côté de son icône
// (« Messages » sortait de l'écran dès +30 % sur un petit Android), l'icône passe au-dessus du mot. Rien ne change
// tant que tout tient.
{
  const cases = document.querySelector('#view-home .tiles');
  const mesurer = () => {
    if (!cases || !cases.clientWidth) return;
    cases.classList.remove('serre');
    const bord = cases.getBoundingClientRect().right + 1;
    const deborde = cases.scrollWidth > cases.clientWidth + 1
      || [...cases.children].some((c) => c.getBoundingClientRect().right > bord || c.scrollWidth > c.clientWidth + 1);
    cases.classList.toggle('serre', deborde);
  };
  // Les cases prennent la place qui reste sur l'accueil (Tanguy, 04/12 ; famille.css, « .souple ») : leur dessin suit
  // la hauteur des trois rangées. Réglé tout de suite, avant que l'écran soit peint : rien ne change à l'œil après coup.
  const dessiner = () => {
    const h = cases.clientHeight;
    cases.classList.toggle('cases-hautes', h >= 310);
    cases.classList.toggle('cases-moyennes', h >= 250 && h < 310);
  };
  if (cases && window.ResizeObserver) {
    let prevu = 0;
    cases.classList.add('souple');
    dessinerCases = dessiner;
    new ResizeObserver(() => { dessiner(); cancelAnimationFrame(prevu); prevu = requestAnimationFrame(mesurer); }).observe(cases);
    document.fonts?.ready.then(mesurer);
  }
}

// Fermer une fenêtre du bas en la glissant vers le bas, comme partout sur un téléphone (Tanguy, 13/12 : « on peut
// pas scroller vers le bas pour l'enlever, c'est bizarre »). La fenêtre suit le doigt ; lâchée assez bas (ou d'un
// geste vif), elle finit de descendre en douceur et se ferme comme avec la croix ; sinon elle remonte à sa place.
// Seulement quand son contenu est tout en haut : sinon le doigt fait défiler le contenu, comme avant. Pas depuis un
// champ ni une vidéo (on y écrit, on y règle).
document.querySelectorAll('.sheet-body').forEach((el) => {
  const feuille = el.closest('.sheet');
  const croix = feuille?.querySelector('.sheet-head .icon-btn');
  if (!feuille || !croix) return;
  const bloc = el.closest('.defil') || el; // la barre de défilement dessinée descend avec la fenêtre
  const doux = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let y0 = 0; let x0 = 0; let t0 = 0; let suit = false; let ecart = 0; let pret = false; let dernier = [0, 0];
  const poser = (y, transition) => {
    bloc.style.transition = transition || 'none';
    bloc.style.transform = y ? `translateY(${y}px)` : '';
  };
  el.addEventListener('touchstart', (e) => {
    pret = false; suit = false; ecart = 0;
    if (e.touches.length !== 1 || feuille.hidden || el.scrollTop > 0) return;
    if (e.target.closest('input, textarea, select, video, [contenteditable]')) return;
    pret = true; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now(); dernier = [y0, t0];
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!pret) return;
    const y = e.touches[0].clientY; const dy = y - y0;
    if (!suit) {
      // Le geste se décide aux premiers pixels : vers le bas, la fenêtre suit ; vers le haut ou de côté, on laisse faire.
      if (Math.abs(dy) < 8 && Math.abs(e.touches[0].clientX - x0) < 8) return;
      if (dy <= 0 || Math.abs(e.touches[0].clientX - x0) > dy || el.scrollTop > 0) { pret = false; return; }
      suit = true; y0 = y; el.getAnimations?.().forEach((a) => a.cancel());
    }
    e.preventDefault(); // pas de défilement ni de « tirer pour actualiser » de Chrome pendant ce temps
    const now = performance.now();
    if (now - dernier[1] > 40) dernier = [y, now];
    ecart = Math.max(0, y - y0);
    poser(ecart);
  }, { passive: false });
  const lacher = (annule) => {
    if (!suit) { pret = false; return; }
    pret = false; suit = false;
    const vitesse = (ecart - (dernier[0] - y0)) / Math.max(1, performance.now() - dernier[1]); // px/ms, récent
    const assez = !annule && (ecart > Math.min(120, bloc.offsetHeight * 0.3) || (ecart > 30 && vitesse > 0.5));
    if (!assez) { poser(0, doux() ? 'transform .2s ease-out' : 'none'); return; }
    // Quelque chose en cours (vidéo qui se prépare, photo choisie…) : elle remonte et dit d'utiliser la croix.
    if (gardesFeuille.get(feuille.id)?.()) { poser(0, doux() ? 'transform .25s ease-out' : 'none'); toast('Pour fermer sans envoyer, touchez la croix.', 3000); return; }
    poser(bloc.offsetHeight + 20, doux() ? 'transform .22s ease-out' : 'none');
    // La croix, pas un raccourci : tout ce qu'elle fait (brouillon oublié, Retour du téléphone remis d'accord) se fait.
    // Photo ou vidéo : la croix demande « Ne pas envoyer… ? » (29/12) ; le glissement, lui, ferme en gardant tout.
    setTimeout(() => { if (feuille.id === 'sheet-post') history.back(); else croix.click(); }, doux() ? 150 : 0);
    setTimeout(() => poser(0), 600); // la fenêtre est cachée depuis longtemps : prête pour la prochaine fois
  };
  el.addEventListener('touchend', () => lacher(false));
  el.addEventListener('touchcancel', () => lacher(true));
  // Rouverte très vite après un glissement : elle revient à sa place, pas restée en bas.
  new MutationObserver(() => { if (!feuille.hidden && !suit) poser(0); }).observe(feuille, { attributes: true, attributeFilter: ['hidden'] });
});

// Rien de brusque (02/12) : une fenêtre du bas dont le contenu grandit ou rétrécit (photos choisies, « Chaque
// semaine », une erreur) glisse à sa nouvelle place au lieu de faire sauter son haut d'un coup. Rien n'attend la fin
// du mouvement. Pas à l'ouverture (elle arrive déjà en glissant), ni quand c'est l'écran qui change (clavier).
// La fenêtre est déplacée (transform), jamais redimensionnée : changer la taille de ce qu'on observe ici déclenchait
// sur iPhone l'erreur « ResizeObserver loop completed with undelivered notifications » (CI du lot, 02/12).
if (window.ResizeObserver) document.querySelectorAll('.sheet-body').forEach((el) => {
  // L'écran : la partie vraiment visible. Sur iPhone, le clavier ne change pas la page, seulement cette partie ; la
  // feuille, posée dessus, rétrécissait alors en « glissant » d'un coup vers le bas (4e passe clavier, 10/12).
  const ecranVu = () => Math.round(window.visualViewport?.height ?? window.innerHeight);
  let hauteur = 0; let ecran = ecranVu(); let anim = null;
  new ResizeObserver(() => {
    const avant = hauteur; const memeEcran = ecran === ecranVu();
    hauteur = el.offsetHeight; ecran = ecranVu();
    const ecart = hauteur - avant;
    if (!avant || !hauteur || !memeEcran || Math.abs(ecart) < 4 || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Elle grandit : elle part de sa place d'avant (plus bas) et monte. Elle rétrécit : elle descend, et une bande
    // de sa couleur garde le bas de l'écran rempli pendant le mouvement.
    // Le contenu change encore pendant le mouvement (les photos choisies arrivent en deux temps) : on repart de là
    // où la fenêtre se trouve à l'instant.
    let depart = ecart;
    if (anim && anim.playState === 'running') { depart += new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 || 0; anim.cancel(); }
    const bande = depart < 0 ? { boxShadow: `0 ${-depart}px 0 0 var(--surface)` } : {};
    anim = el.animate([{ transform: `translateY(${depart}px)`, ...bande }, { transform: 'translateY(0)', ...bande }], { duration: 220, easing: 'ease-out' });
  }).observe(el);
});
