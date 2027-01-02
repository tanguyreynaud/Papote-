// Page « Notifications » : les derniers événements de la famille, racontés en phrases.
import {
  query, orderBy, limit, startAfter,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import {
  db, collection, ecouter, lireAuServeur, toDate, doc, updateDoc, serverTimestamp,
} from './firebase.js';
import { heureFr, deOuD, poserSansCoupure } from './ui.js';
import { signeSuite } from './suite.js';
import { heureServeur } from './appel.js';
import { sansMasques, surMasques } from './moderation.js';

const $ = (id) => document.getElementById(id);
const WHAT = { photo: 'une photo', video: 'une vidéo', message: 'un message' };
// Appels d'un même SOS (« SOS », « SOS 2 », relances) : regroupés sur 30 min, comme le suivi du SOS dans l'app.
const SOS_MEME_MS = 30 * 60_000;
const WHAT_OF = { photo: 'la photo', video: 'la vidéo', message: 'le message' };

let session = null;
let stops = [];
let posts = [];
let calls = [];
let members = [];
let reminders = [];
// Historique (Tanguy, 25/12 : « pourquoi les notifs disparaissent au bout d'un moment ? »). La page s'ouvre sur les
// 5 dernières ; « Voir les plus anciennes » montre les récentes, puis, en bas de la liste, la suite est lue dans la base, une page à la fois : rien de
// plus à l'ouverture. Un envoi supprimé, ou un appel de plus de 3 mois (functions/menage.js), ne revient pas.
const VIVANTS = 30; // derniers envois et derniers appels suivis en direct
const LIGNES_DEPART = 5; // lignes montrées à l'ouverture (Tanguy, 31/12 : 4 ou 5 lignes au plus par liste)
const LIGNES = 50; // lignes récentes : comptées par la cloche, montrées au premier « Voir les plus anciennes »
const PAGE_ANCIENS = 30; // envois ou appels lus à la fois
const LIGNES_DE_PLUS = 30; // lignes ajoutées à chaque fois
const LECTURES_MAX = 8; // par fois : des envois sans aucune ligne (les miens, pas encore vus) ne font pas tout lire
const sourceVide = () => ({ plus: false, dernier: null, anciens: new Map() });
// Par collection : reste-t-il plus ancien dans la base, où reprendre, et ce qui a déjà été relu (id -> fiche).
let sources = { posts: sourceVide(), calls: sourceVide() };
let montreJusqua = null; // date de la plus ancienne ligne montrée, une fois l'historique ouvert
let depliee = false; // « Voir les plus anciennes » touché : la suite vient ensuite toute seule en descendant
let chargeAnciennes = false;
let anniversaires = []; // agenda.js (16/12 : « X a ajouté l'anniversaire de … »)
// Notifications vues : l'heure du dernier passage est gardée sur ma fiche (notifsVues, horodatage serveur), et non
// plus sur le téléphone. Avant, la déconnexion l'effaçait avec le reste du compte et tout revenait en non lu à la
// reconnexion (Tanguy 20/11) ; elle suit aussi le compte sur un autre téléphone, et un autre compte connecté ensuite
// sur ce téléphone n'hérite de rien. vuIci : passage de cette session, le temps que la fiche revienne de la base.
let vuIci = 0;
// Heure du passage d'avant, tant que la page Notifications reste ouverte : ce qui était nouveau en l'ouvrant reste en
// gras pendant qu'on la lit (Tanguy 18/12 : « ce qui n'a pas été vu en gras ») ; avant, le gras s'effaçait à l'ouverture.
let luAvantOuverture = null;
let envoisLus = false;
let lus = { posts: false, calls: false }; // listes arrivées pour de vrai : une copie vide du téléphone ne dit rien (31/12)
let dessinee = null; // la liste affichée, pour ne pas la redessiner à l'identique
// Déjà vu ailleurs que sur la cloche (Tanguy, 24/11 : « le badge ne doit compter que ce que je n'ai pas vu, où que ce
// soit ») : ouvrir Messages, Photos, Vidéos, Rappels ou Réglages (par la tuile, la barre ou une notification du
// téléphone) vaut lecture de ce qui y mène. L'heure de chaque page est gardée sur ce téléphone, pour ce compte et cette
// famille ; la cloche, elle, reste gardée sur la fiche (tous les téléphones).
const PAGES_LUES = ['photos', 'videos', 'messages', 'agenda', 'anniversaires', 'settings'];
let vuPages = {};
const clePages = () => `papote.notifsPages.${session.fid}.${session.uid}`;
function lirePages() {
  vuPages = {};
  try {
    const lu = JSON.parse(localStorage.getItem(clePages()) || '{}');
    if (lu && typeof lu === 'object') for (const p of PAGES_LUES) if (Number.isFinite(lu[p])) vuPages[p] = lu[p];
  } catch (e) { /* stockage indisponible : la cloche seule */ }
}
export function pageVue(page) {
  if (!session || !PAGES_LUES.includes(page)) return;
  vuPages[page] = heureServeur(); // un téléphone en avance ne tait pas les nouvelles des minutes d'après
  try { localStorage.setItem(clePages(), JSON.stringify(vuPages)); } catch (e) { /* rien */ }
  render();
}

// Comment se sont terminés les derniers SOS : { debut, fin, uid, nom }, du plus récent au plus ancien. La fiche de la
// tablette ne garde que le dernier : au SOS suivant, « Paul s'en occupe » devenait « personne n'a pu répondre ».
const SOS_GARDES = 10;
const cleSos = () => `papote.notifsSos.${session.fid}.${session.uid}`;
let finsSos = [];
function lireSos() {
  finsSos = [];
  try {
    const lu = JSON.parse(localStorage.getItem(cleSos()) || '[]');
    if (Array.isArray(lu)) finsSos = lu.filter((f) => f && Number.isSafeInteger(f.debut) && typeof f.fin === 'string' && f.fin);
  } catch (e) { /* stockage indisponible */ }
}
function noterSos() {
  const pris = session.family?.sosPris;
  let neuf = false;
  for (const { sos } of members) {
    if (!sos || !Number.isSafeInteger(sos.debut) || sos.debut <= 0) continue;
    const f = sos.fin ? sos : pris?.debut === sos.debut ? { ...pris, fin: 'pris' } : null;
    const garde = finsSos.find((x) => x.debut === sos.debut);
    if (!f || (garde && garde.fin === f.fin && garde.uid === (f.uid || ''))) continue;
    finsSos = [{ debut: sos.debut, fin: f.fin, uid: f.uid || '', nom: f.nom || '' }, ...finsSos.filter((x) => x !== garde)]
      .sort((a, b) => b.debut - a.debut).slice(0, SOS_GARDES);
    neuf = true;
  }
  if (neuf) try { localStorage.setItem(cleSos(), JSON.stringify(finsSos)); } catch (e) { /* vaut jusqu'à la fermeture */ }
}

const dernierDe = (l) => l[l.length - 1]; // pas de .at() : vieux navigateurs
const heure = (ts) => toDate(ts)?.getTime() || 0;
// Copie sur ce téléphone de l'heure du dernier passage (Tanguy, 27/11 : sur son Pixel, le « 9+ » revenait à chaque
// actualisation). Quand l'écriture sur la fiche est refusée ou n'est pas encore partie (hors ligne, fiche ancienne),
// la cloche ne retombe plus en « non lu » : le plus récent des deux fait foi.
const cleVues = () => `papote.notifsVues.${session.fid}.${session.uid}`;
let vuLocal = 0;
function lireVues() {
  vuLocal = 0;
  try {
    const lu = Number(localStorage.getItem(cleVues()));
    if (Number.isFinite(lu) && lu > 0 && lu <= Date.now() + 60_000) vuLocal = lu;
  } catch (e) { /* stockage indisponible : la fiche seule */ }
}
function lastRead() {
  const moi = members.find((m) => m.id === session.uid);
  return Math.max(vuIci, vuLocal, heure(session.member?.notifsVues), heure(moi?.notifsVues));
}

// Page Notifications ouverte : une écriture au plus par ouverture, et seulement s'il y avait du nouveau (données
// mobiles comptées).
export function markNotifsRead() {
  if (!session) return;
  const avant = lastRead();
  // Revenu ici depuis une notification touchée : les autres nouvelles restent en gras, et annoncées par le bouton.
  if (luAvantOuverture === null) luAvantOuverture = avant;
  const nouveau = !envoisLus || !avant || events().some((e) => !e.mine && !e.info && e.date.getTime() > avant);
  noterVu();
  render();
  if (nouveau) ecrireVu();
}
function noterVu(jusqua = 0) {
  vuIci = Math.max(heureServeur(), jusqua);
  vuLocal = vuIci;
  try { localStorage.setItem(cleVues(), String(vuIci)); } catch (e) { /* rien */ }
}
function ecrireVu() {
  updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { notifsVues: serverTimestamp() })
    .catch((err) => console.warn('Notifications vues non enregistrées', err));
}

// L'appli revient à l'écran : ce qui est arrivé entre-temps sur la page ouverte est vu (ici, ou dans Photos, Messages…,
// 01/01 : la cloche l'annonçait encore de retour sur l'accueil), et « 18 h » d'hier devient « hier, 18 h ».
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });

// Page ouverte quand on touche la notification (famille.js) : ce dont elle parle.
const PAGE = {
  photo: 'photos', video: 'videos', message: 'messages', call: 'home', phone: 'home', sos: 'home', member: 'settings', agenda: 'agenda',
};

// La personne « Mamie » d'une ligne de la cloche (photo de la tablette).
const MAMIE = '__mamie__';

function who(uid, name) {
  return uid === session.uid ? 'Vous' : name;
}

// Les envois ou les appels connus, du plus récent au plus ancien : ceux suivis en direct, puis l'historique relu.
function tous(nom) {
  const directs = nom === 'posts' ? posts : calls;
  const vus = new Set(directs.map((d) => d.id));
  return [...directs, ...[...sources[nom].anciens.values()].filter((d) => !vus.has(d.id)).sort((a, b) => heure(b.createdAt) - heure(a.createdAt))];
}

function essaiChezPapote(uid, ms) {
  const pairing = members.find((m) => m.id === uid)?.pairing;
  return Object.entries(session.family.chezPapote || {}).some(([cle, e]) => e && (cle === uid || (pairing && cle === pairing) || (e.uids || []).includes(uid))
    && ms >= (Number(e.depuis) || 0));
}

// historique : toutes les lignes connues. Sinon les dernières seulement : c'est sur elles que compte la cloche.
function events(historique = false) {
  const envois = historique ? tous('posts') : posts;
  // Tablette essayée chez Papote (préparation du colis, réparation) : aucun téléphone ne sonne (functions/appels.js) ; la
  // cloche n'annonce pas non plus « Mamie a appuyé sur SOS » à la famille. Ses appels d'avant la réparation restent.
  const appels = (historique ? tous('calls') : calls).filter((c) => !essaiChezPapote(c.callerUid, heure(c.createdAt)));
  const grand = session.family.name;
  const list = [];
  // mine : ce que vous avez fait vous-même ne compte pas comme nouveau.
  // missed : appel manqué, affiché en rouge.
  // info : simple nouvelle (« Mamie a vu… », appel décroché, rappel confirmé) : dans la liste, mais pas dans le chiffre
  // de la cloche. Avant, tout comptait : quelques envois vus par Mamie dans la journée et la cloche affichait « 9+ » à
  // chaque ouverture de l'app, sans rien à lire (Tanguy, 24/11). Le chiffre ne compte plus que ce qui vous attend :
  // réponse de Mamie, envoi d'un autre proche, appel manqué ou SOS, nouveau proche.
  // cible : l'élément précis dont parle la ligne (Tanguy, 16/12 : toucher une notification amène sur LA photo, LE proche
  // arrivé, et un appel manqué propose de rappeler) : { post }, { membre }, { rappeler }, { sos }.
  // qui : la personne dont parle la ligne, montrée en photo avec une pastille (Tanguy, 17/12) : un uid, ou MAMIE.
  const add = (date, icon, text, mine = false, missed = false, page = PAGE[icon], info = false, cible = null, qui = null) => {
    if (date) list.push({ date, icon, text, mine, missed, page, info, cible, qui });
  };
  const addInfo = (date, icon, text, page = PAGE[icon], cible = null, qui = null) => add(date, icon, text, false, false, page, true, cible, qui);
  for (const p of sansMasques(envois)) {
    if (p.type === 'reply') {
      add(toDate(p.createdAt), 'message', `${grand} a répondu : « ${p.text} »`, false, false, PAGE.message, false, { post: p.id }, MAMIE);
      continue;
    }
    if (!WHAT[p.type]) continue; // anciens messages vocaux : plus montrés
    const author = who(p.authorUid, p.authorName);
    const verb = author === 'Vous' ? 'avez' : 'a';
    const text = p.type === 'message'
      ? `${author} ${verb} écrit : « ${p.text} »`
      : `${author} ${verb} envoyé ${p.photos?.length > 1 ? `${p.photos.length} photos` : WHAT[p.type]}${p.text ? ` : « ${p.text} »` : ''}`;
    // Ce que j'ai envoyé moi-même n'est pas une nouvelle pour moi (Tanguy, 16/12 : lignes inutiles retirées) ; seul
    // « Mamie a vu … que vous avez envoyé » reste.
    if (author !== 'Vous') add(toDate(p.createdAt), p.type, text, false, false, PAGE[p.type], false, { post: p.id }, p.authorUid);
    // Envoi fait avant l'arrivée de la tablette : compté comme vu, mais elle ne l'a pas encore regardé (24/12).
    if (p.seenAt && !p.vuAvantArrivee) {
      // Envoi de plusieurs photos : une seule ligne, « a vu les 5 photos de Emmanuel » (Tanguy, 17/12).
      const plusieurs = p.type === 'photo' && p.photos?.length > 1;
      const quoi = plusieurs ? `les ${p.photos.length} photos` : WHAT_OF[p.type];
      const of = p.authorUid === session.uid
        ? `que vous avez ${plusieurs ? 'envoyées' : p.type === 'message' ? 'envoyé' : 'envoyée'}`
        : `${deOuD(p.authorName)}${p.authorName}`;
      // Son cœur sur la tablette : la même ligne, avec ❤️ en pastille.
      const adore = p.hearts > 0;
      addInfo(toDate(p.seenAt), adore ? 'coeur' : 'seen', `${grand} a ${adore ? 'adoré' : 'vu'} ${quoi} ${of}`, PAGE[p.type], { post: p.id }, MAMIE);
    }
    // Réactions des autres proches sur MES photos, vidéos (ap11, 21/12) et messages (23/12) : une simple nouvelle, hors
    // du chiffre et sans notification du téléphone (« sans sonnerie ») ; la pastille montre l'emoji.
    if (p.authorUid === session.uid && ['photo', 'video', 'message'].includes(p.type) && p.reactions && typeof p.reactions === 'object') {
      const plusieurs = p.type === 'photo' && p.photos?.length > 1;
      const quoi = plusieurs ? `vos ${p.photos.length} photos` : p.type === 'video' ? 'votre vidéo' : p.type === 'message' ? 'votre message' : 'votre photo';
      for (const [uid, r] of Object.entries(p.reactions)) {
        if (uid === session.uid || !r || typeof r.e !== 'string' || !r.e) continue;
        const date = toDate(r.le);
        if (date) list.push({ date, icon: 'reaction', emoji: r.e, text: `${r.nom || 'Un proche'} a réagi ${r.e} à ${quoi}`, mine: false, missed: false, page: PAGE[p.type], info: true, cible: { post: p.id }, qui: uid });
      }
    }
  }
  // La tablette appelle un proche (calleeUid), ou toute la famille et le SOS (sans calleeUid, comme les appels
  // des proches vers la tablette : on les reconnaît à l'appelant).
  const tablettes = new Set(members.filter((m) => m.role === 'tablette').map((m) => m.id));
  // Tablette remplacée ou rendue (1er janvier) : sa fiche est effacée, mais ses appels restent. Ils étaient pris pour ceux
  // d'un proche : un SOS d'avant devenait « Mamie Emma n'a pas répondu ». Seule une tablette écrit calleeUid (même vide :
  // l'appel d'un proche n'a pas ce champ) ou un SOS (règles de la base). Les appels SIM, eux, ont toujours ce champ.
  const deTablette = (c) => !!c.calleeUid || tablettes.has(c.callerUid) || /^SOS/.test(c.calleeName || '')
    || (!c.sim && c.calleeUid === null);
  // SOS : une seule ligne par SOS, avec sa vraie fin. Avant, chaque essai d'appel (« SOS », « SOS 2 ») faisait sa
  // ligne, et un SOS réglé au téléphone ou par « Je m'en occupe » restait écrit « personne n'a pu répondre », ou
  // n'apparaissait pas s'il n'était plus dans les derniers appels (Tanguy, 27/11). Le dernier SOS est lu sur la fiche
  // de la tablette (sos : { debut, fin, uid, nom }) et sur families.sosPris ; les plus anciens, sur leurs appels.
  const soses = []; // { debut, fin, uid, nom } du plus récent au plus ancien
  const sosFiche = members.filter((m) => m.role === 'tablette' && !essaiChezPapote(m.id, m.sos?.debut)).map((m) => m.sos)
    .filter((x) => x && Number.isSafeInteger(x.debut) && x.debut > 0).sort((a, b) => b.debut - a.debut)[0];
  // SOS jamais parti (internet coupé), signalé par la tablette au retour d'internet (sosRetard, 31/12) : à l'heure où la
  // famille l'a su, pour que la cloche le compte ; l'heure de l'appui est dans la phrase (absente si l'horloge était fausse).
  const retards = members.filter((m) => m.role === 'tablette' && !essaiChezPapote(m.id, m.sosRetard?.envoi)).map((m) => m.sosRetard).filter((r) => r && r.envoi > 0);
  for (const r of retards) {
    const appui = new Date(r.debut);
    const jour = appui.toDateString() === new Date(r.envoi).toDateString() ? ''
      : ` le ${appui.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ')}`;
    add(new Date(r.envoi), 'sos', `${grand} a appuyé sur SOS${r.sur ? `${jour} à ${heureFr(appui).replace(/ /g, '\u00a0')}` : ''}, internet était coupé`,
      false, true, PAGE.sos, false, { sos: r.sur ? r.debut : -r.envoi });
  }
  if (sosFiche && !retards.some((r) => r.debut === sosFiche.debut)) {
    const pris = session.family.sosPris;
    const s = { debut: sosFiche.debut, fin: sosFiche.fin || '', uid: sosFiche.uid || '', nom: sosFiche.nom || '' };
    if (!s.fin && pris && pris.debut === s.debut) Object.assign(s, { fin: 'pris', uid: pris.uid || '', nom: pris.nom || '' });
    soses.push({ ...s, fiche: true });
  }
  // Un nouveau SOS remplace le précédent sur la fiche : la fin du précédent, vue sur ce téléphone, est gardée ici.
  for (const f of finsSos) if (!soses.some((x) => x.debut === f.debut)) soses.push({ ...f });
  soses.sort((a, b) => b.debut - a.debut);
  const appelsSos = appels.filter((c) => !c.calleeUid && /^SOS/.test(c.calleeName || '') && toDate(c.createdAt))
    .sort((a, b) => toDate(a.createdAt) - toDate(b.createdAt));
  for (const c of appelsSos) {
    const t = toDate(c.createdAt).getTime();
    // Les appels d'un même SOS se suivent en quelques minutes (horloge de la tablette : 2 min d'écart tolérées).
    let s = soses.find((x) => t > x.debut - 2 * 60_000 && t < x.debut + SOS_MEME_MS);
    if (!s) { s = { debut: t, fin: '', uid: '', nom: '' }; soses.push(s); }
    if (c.state === 'ringing') s.sonne = true;
    else s.essais = (s.essais || 0) + 1;
    if (!s.fin && c.answer?.uid) Object.assign(s, { fin: 'repondu', uid: c.answer.uid, nom: c.answer.name || '' });
  }
  for (const s of soses) {
    if (!s.fiche && !s.sonne && !s.essais) continue; // gardé ici, mais ses appels ne sont pas (ou plus) dans la liste
    // Plus sur la fiche, et un seul essai : arrêté sur la tablette, ou pris par un proche ; personne n'a été alerté que
    // « personne n'a pu répondre » (le serveur ne le dit qu'après le 2e essai). On ne l'affirme donc pas.
    if (!s.fiche && !s.fin && !s.sonne && !(s.essais > 1) && heureServeur() - s.debut >= SOS_MEME_MS) s.fin = 'termine';
    const moi = !!s.uid && s.uid === session.uid;
    const qui = s.nom || 'un proche';
    const suite = s.fin === 'repondu' ? (moi ? 'vous avez répondu' : `${qui} a répondu`)
      : s.fin === 'pris' ? (moi ? 'vous vous en occupez' : `${qui} s'en occupe`)
        : s.fin === 'arrete' ? 'SOS arrêté sur la tablette' : s.fin === 'termine' ? ''
          // Sans fin connue : rien de plus tant que ça sonne, ni avant la fin du 2e essai sur un SOS récent : après le
          // 1er, la tablette rappelle ou téléphone aux proches un par un (25/12 : « personne n'a pu répondre » trop tôt).
          : s.sonne || (!(s.essais > 1) && heureServeur() - s.debut < SOS_MEME_MS) ? '' : 'personne n\'a pu répondre';
    add(new Date(s.debut), 'sos', `${grand} a appuyé sur SOS${suite ? ` : ${suite}` : ''}`, moi, !s.fin, PAGE.sos, false, { sos: s.debut, sosFin: s.fin ? { fin: s.fin, uid: s.uid, nom: s.nom } : null });
  }
  // La tablette appelle un proche (calleeUid), ou toute la famille (sans calleeUid, comme les appels des proches vers
  // la tablette : on les reconnaît à l'appelant). Ces appels sont en audio : icône téléphone, pas caméra.
  // « en vidéo » écrit quand l'appel en était une (Tanguy, 14/12 : « Christine a appelé Mamie Emma » ne disait pas
  // lequel ; « préciser juste vidéo, l'autre ça découle ») : l'appel de la tablette part par la voix et ne devient
  // vidéo que si le proche l'a allumée (answer.video, appel.js) ; l'appel d'un proche est en vidéo, sauf forfait
  // de la tablette presque épuisé (regime 'audio', écrit par la tablette dans sa réponse, Forfait.java).
  const modeTablette = (c) => (c.answer?.video === true ? ' en vidéo' : '');
  const voixSeule = (c) => c.answer?.regime === 'audio' || c.offer?.regime === 'audio';
  // Appel par la carte SIM, noté par la tablette (sim: true, Tanguy 17-18/12) : texte simple, jamais « en vidéo » ;
  // « par téléphone » refusé (Tanguy 18/12 : « ça fait cheap »), la pastille du téléphone suffit.
  for (const c of appels) {
    const fromTablet = deTablette(c);
    const date = toDate(c.endedAt) || toDate(c.createdAt);
    // Un appel sans réponse (personne n'a décroché, ou refusé) est un appel manqué.
    const manque = !c.answer && ['missed', 'declined', 'ended'].includes(c.state);
    if (fromTablet && !c.calleeUid) {
      if (c.state === 'ringing' || /^SOS/.test(c.calleeName || '')) continue;
      const moi = c.answer?.uid === session.uid;
      const qui = c.answer?.uid ? who(c.answer.uid, c.answer.name) : null;
      const repondu = qui && (qui === 'Vous' ? 'vous avez répondu' : `${qui} a répondu`);
      // Appel d'un autre proche : compté dans la cloche (Tanguy, 17/12 : seules les lignes d'appel comptent).
      if (repondu) add(date, c.answer?.video === true ? 'call' : 'phone', `${grand} a appelé toute la famille${modeTablette(c)} : ${repondu}`, moi, false, PAGE.call, moi, { appeler: true }, MAMIE);
      else if (manque) add(date, 'phone', `Appel manqué ${deOuD(grand)}${grand}`, false, true, PAGE.phone, false, { rappeler: true }, MAMIE);
    } else if (fromTablet) {
      if (c.state === 'ringing') continue;
      const to = who(c.calleeUid, c.calleeName);
      if (manque) add(date, 'phone', to === 'Vous' ? `Appel manqué ${deOuD(grand)}${grand}` : `${to} n'a pas répondu`, false, true, PAGE.phone, false, { rappeler: true }, MAMIE);
      else if (to === 'Vous') add(date, c.answer?.video === true ? 'call' : 'phone', `${grand} vous a appelé${modeTablette(c)}`, false, false, PAGE.call, true, { appeler: true }, MAMIE);
      // Appel décroché entre Mamie et un autre proche : de nouveau dans la cloche, et compté (Tanguy, 17/12, revient
      // sur le 16/12 : « on peut afficher les appels des autres »). Sans durée.
      else if (c.answer) add(date, c.answer?.video === true ? 'call' : 'phone', `${grand} a appelé ${to}${modeTablette(c)}`, false, false, PAGE.call, false, { appeler: true }, MAMIE);
    } else {
      // Mon propre appel (même sans réponse de la tablette) n'est pas une nouveauté pour moi : hors du chiffre.
      const moi = c.callerUid === session.uid;
      const from = who(c.callerUid, c.callerName);
      const sonSeul = c.sim || voixSeule(c);
      const enVideo = sonSeul ? '' : ' en vidéo';
      // Une notification tient sur une ligne (Tanguy 18/12) : la photo est celle de qui a appelé, le texte dit qui n'a
      // pas répondu (« Mamie Emma n'a pas répondu ») ; la pastille dit téléphone ou vidéo.
      if (c.state === 'missed') add(date, sonSeul ? 'phone' : 'call', `${grand} n'a pas répondu`, moi, true, PAGE.call, false, { rappeler: true }, c.callerUid);
      else if (c.state === 'declined') add(date, sonSeul ? 'phone' : 'call', `${grand} n'a pas pu répondre`, moi, true, PAGE.call, false, { rappeler: true }, c.callerUid);
      // Appel décroché d'un autre proche : de nouveau dans la cloche, et compté (Tanguy, 17/12). Le mien aussi, pour
      // suivre qui a appelé quand, mais hors du chiffre (Tanguy, 17/12 : « on peut mettre ses propres appels »).
      else if (c.answer) add(date, sonSeul ? 'phone' : 'call', moi ? `Vous avez appelé ${grand}${enVideo}` : `${from} a appelé ${grand}${enVideo}`, moi, false, PAGE.call, moi, { appeler: true }, c.callerUid);
    }
  }
  // Un nouveau ne voit pas « Tanguy a rejoint la famille » pour ceux qui étaient là avant lui : seulement sa propre
  // arrivée, puis celles d'après (Tanguy, 04/12).
  const monArrivee = toDate((members.find((m) => m.id === session.uid) || {}).joinedAt);
  for (const m of members) {
    if (m.role === 'tablette' || !m.joinedAt) continue;
    if (m.id !== session.uid && monArrivee && toDate(m.joinedAt) < monArrivee) continue;
    add(toDate(m.joinedAt), 'member', m.id === session.uid ? 'Vous avez rejoint la famille' : `${m.name} a rejoint la famille`, m.id === session.uid, false, PAGE.member, false, { membre: m.id }, m.id);
  }
  // Rappel ou anniversaire ajouté, puis modifié, par un autre proche (Tanguy, 16/12) : une simple nouvelle, hors du
  // chiffre. Pas ceux d'avant le 16/12 (sans auteur), qui reviendraient tous d'un coup.
  const parUnAutre = (x) => x.auteur && x.auteur !== session.uid;
  for (const r of reminders) {
    if (parUnAutre(r) && r.createdBy) addInfo(toDate(r.createdAt), 'agenda', `${r.createdBy} a ajouté le rappel « ${r.title} »`, PAGE.agenda, { rappel: r.id }, r.auteur);
    if (r.modifiePar && r.modifiePar !== session.uid && r.modifieNom) addInfo(toDate(r.modifieLe), 'agenda', `${r.modifieNom} a modifié le rappel « ${r.title} »`, PAGE.agenda, { rappel: r.id }, r.modifiePar);
  }
  for (const b of anniversaires) {
    if (String(b.id).startsWith('membre-')) continue; // l'anniversaire donné en arrivant : « X a rejoint » suffit
    if (parUnAutre(b) && b.createdBy) addInfo(toDate(b.createdAt), 'agenda', `${b.createdBy} a ajouté l'anniversaire ${deOuD(b.name)}${b.name}`, 'anniversaires', { anniv: b.id }, b.auteur);
    if (b.modifiePar && b.modifiePar !== session.uid && b.modifieNom) addInfo(toDate(b.modifieLe), 'agenda', `${b.modifieNom} a modifié l'anniversaire ${deOuD(b.name)}${b.name}`, 'anniversaires', { anniv: b.id }, b.modifiePar);
  }
  for (const r of reminders) {
    if (!r.lastAck) continue;
    const date = new Date(`${r.lastAck.slice(0, 10)}T${r.lastAck.slice(11, 16) || '00:00'}`);
    if (!Number.isNaN(date.getTime())) addInfo(date, 'agenda', `${grand} a confirmé le rappel « ${r.title} »`, PAGE.agenda, { rappel: r.id }, MAMIE);
  }
  list.sort((a, b) => b.date - a.date);
  return historique ? list : list.slice(0, LIGNES);
}

// Date jusqu'où tout est connu : la plus récente des fins de lecture. Plus loin, il manquerait des envois ou des appels
// entre deux lignes.
function complet() {
  return Math.max(...Object.keys(sources).map((nom) => (sources[nom].plus ? heure(dernierDe(tous(nom))?.createdAt) : 0)));
}

export const notifsDepliees = () => depliee;
/** De retour sur l'accueil : la page se rouvrira sur ses 5 lignes. */
export function replierNotifs() {
  luAvantOuverture = null;
  if (!depliee || chargeAnciennes) return;
  depliee = false;
  render();
}
function lignesMontrees(recentes) {
  if (!depliee) return recentes.slice(0, LIGNES_DEPART);
  return montreJusqua === null ? recentes : events(true).filter((e) => e.date.getTime() >= montreJusqua);
}

async function lireAnciens(nom) {
  const source = sources[nom];
  const q = query(collection(db, 'families', session.fid, nom), orderBy('createdAt', 'desc'), startAfter(source.dernier), limit(PAGE_ANCIENS));
  // Le serveur, jamais la copie du téléphone : sans réseau, elle ferait croire que l'historique s'arrête là.
  const snap = await lireAuServeur(q);
  for (const d of snap.docs) source.anciens.set(d.id, { id: d.id, ...d.data() });
  source.plus = snap.docs.length === PAGE_ANCIENS;
  if (snap.docs.length) source.dernier = dernierDe(snap.docs);
}

/** La suite de l'historique ; rend true si des lignes sont arrivées. Échoue si la base ne répond pas (famille.js le dit) ; rien ne change alors à l'écran. */
export async function voirAnciennes() {
  if (!session || chargeAnciennes) return false;
  if (!depliee) {
    depliee = true;
    if (events().length > LIGNES_DEPART) { sansBouger(render); return true; } // déjà là : rien à lire
  }
  const ici = sources; // une autre famille ouverte entre-temps : ses sources sont neuves
  const avant = lignesMontrees(events());
  const derniere = dernierDe(avant)?.date.getTime() ?? Infinity;
  chargeAnciennes = true;
  majBouton();
  try {
    // Lignes sûres sous la dernière montrée ; on lit d'abord la collection qui s'arrête le plus tôt.
    const suite = () => events(true).filter((e) => e.date.getTime() < derniere && e.date.getTime() >= complet());
    for (let i = 0; i < LECTURES_MAX && suite().length < LIGNES_DE_PLUS && (sources.posts.plus || sources.calls.plus); i++) {
      const fin = (nom) => (sources[nom].plus ? heure(dernierDe(tous(nom))?.createdAt) : -1);
      await lireAnciens(fin('posts') >= fin('calls') ? 'posts' : 'calls');
      if (sources !== ici) return false;
    }
    const lignes = suite();
    // Rien de plus que des envois sans ligne : la limite descend quand même, le bouton reste.
    montreJusqua = lignes.length ? lignes[Math.min(LIGNES_DE_PLUS, lignes.length) - 1].date.getTime() : Math.min(derniere, complet());
    return lignes.length > 0;
  } catch (err) {
    if (sources !== ici) return false;
    throw err;
  } finally {
    if (sources === ici) { chargeAnciennes = false; sansBouger(render); }
  }
}

// Une ligne peut s'ajouter plus haut (un vieil appel entre deux envois) : la dernière ligne regardée garde sa place.
function sansBouger(dessiner) {
  const reperes = $('notifs').children;
  const rang = reperes.length - 1;
  const cle = reperes[rang]?.dataset.cle;
  const haut = reperes[rang]?.getBoundingClientRect().top;
  const avant = new Set([...reperes].map((x) => x.dataset.cle));
  dessiner();
  // Les plus anciennes arrivent en fondu, pas d'un coup (31/12).
  if (avant.size && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const x of $('notifs').children) if (!avant.has(x.dataset.cle)) x.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }
  if (!cle || $('view-notifs').hidden) return;
  const li = [...$('notifs').children].find((x) => x.dataset.cle === cle);
  if (li) window.scrollBy(0, li.getBoundingClientRect().top - haut);
}

let signe = null; // les points d'attente, à la place du bouton
// Listes pas encore arrivées et presque rien à montrer : les points d'attente, jamais « Rien de nouveau ».
const enRoute = (recentes) => recentes.length < LIGNES_DEPART && !(lus.posts && lus.calls);
function majBouton(recentes = events()) {
  const connues = montreJusqua === null ? null : events(true);
  const reste = (!depliee && recentes.length > LIGNES_DEPART) || sources.posts.plus || sources.calls.plus
    || (connues ? connues.some((e) => e.date.getTime() < montreJusqua) : events(true).length > recentes.length);
  const bouton = $('notifs-plus');
  bouton.hidden = !reste || chargeAnciennes;
  if (!signe) signe = signeSuite($('notifs-more'));
  if (chargeAnciennes || enRoute(recentes)) signe.attend(); else signe.fermer();
  $('notifs-fin').hidden = reste || montreJusqua === null;
}

// Rang d'un envoi parmi ceux de sa page (1 = le dernier) : la page Photos, Vidéos ou Messages, ouverte depuis sa ligne,
// en charge assez pour l'atteindre. 0 : inconnu.
export function rangEnvoi(id) {
  const liste = tous('posts');
  const p = liste.find((x) => x.id === id);
  if (!p) return 0;
  const types = ['message', 'reply'].includes(p.type) ? ['message', 'reply'] : [p.type];
  return liste.filter((x) => types.includes(x.type)).findIndex((x) => x.id === id) + 1;
}

// Envoi supprimé d'ici : sa ligne part aussi de l'historique relu (le direct, lui, suit tout seul).
export function envoiRetire(id) {
  if (sources.posts.anciens.delete(id)) render();
}

function when(date) {
  const now = new Date();
  const hm = heureFr(date);
  // Une ligne de l'an dernier (l'historique remonte jusqu'au premier envoi) : l'année, plutôt que l'heure.
  if (now - date > 300 * 86_400_000) return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
  if (date.toDateString() === now.toDateString()) return hm;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `hier, ${hm}`;
  return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ')}, ${hm}`;
}

function render() {
  if (!session) return;
  noterSos();
  const recentes = events();
  const list = lignesMontrees(recentes);
  const read = lastRead();
  // Arrivé pendant qu'on regarde la page où il s'affiche (réponse de Mamie, Messages ouvert) : vu aussi.
  // Rappels et Anniversaires : deux onglets de la même page (21/12), c'est la liste montrée qui compte.
  const montree = (id) => document.getElementById(id)?.hidden === false;
  const ouverte = PAGES_LUES.find((p) => (p === 'agenda' || p === 'anniversaires'
    ? montree('view-agenda') && montree(p === 'agenda' ? 'reminders' : 'birthdays') : montree(`view-${p}`)));
  if (ouverte && document.visibilityState === 'visible') {
    vuPages[ouverte] = heureServeur();
    try { localStorage.setItem(clePages(), JSON.stringify(vuPages)); } catch (e) { /* rien */ }
  }
  // Ce qui s'est passé avant mon arrivée dans la famille reste dans la liste, mais n'est pas une nouveauté pour moi :
  // un proche qui s'installe pendant un repas de famille ne trouve pas déjà « 4 » sur sa cloche (remise du 12/12).
  const arrivee = toDate((members.find((m) => m.id === session.uid) || {}).joinedAt);
  const depuis = arrivee ? arrivee.getTime() : 0;
  const isFresh = (e) => !e.mine && !e.info && e.date.getTime() > Math.max(read, vuPages[e.page] || 0, depuis);
  let fresh = recentes.filter(isFresh).length;
  // Gras : nouveau au moment d'ouvrir la page (le chiffre, lui, est déjà remis à zéro).
  const pageOuverte = document.getElementById('view-notifs')?.hidden === false;
  // Arrivé pendant qu'on regarde la liste : vu, sinon la cloche l'annonçait encore de retour sur l'accueil.
  if (fresh && pageOuverte && luAvantOuverture !== null && document.visibilityState === 'visible') {
    noterVu(recentes.find(isFresh).date.getTime());
    ecrireVu();
    fresh = 0;
  }
  const lireDepuis = pageOuverte && luAvantOuverture !== null ? luAvantOuverture : read;
  const enGras = (e) => !e.mine && !e.info && e.date.getTime() > Math.max(lireDepuis, vuPages[e.page] || 0, depuis);
  $('nav-badge').textContent = fresh > 9 ? '9+' : String(fresh);
  $('nav-badge').hidden = fresh === 0;
  $('notifs-empty').hidden = list.length > 0 || enRoute(recentes);
  // Des nouvelles sous les 5 lignes (un appel manqué, par exemple) : le bouton le dit, la cloche vient d'être remise à zéro.
  const dessous = depliee ? 0 : recentes.slice(LIGNES_DEPART).filter(enGras).length;
  if (!depliee) $('notifs-plus').textContent = dessous ? `Voir ${dessous > 1 ? `les ${dessous} autres nouvelles` : 'l\'autre nouvelle'}` : 'Voir les plus anciennes';
  majBouton(recentes);
  // À l'ouverture de l'app, chaque arrivée (envois, appels, membres, rappels, puis leur version du serveur) redemandait
  // toute la liste : elle n'est redessinée que si elle a changé.
  // Chaque ligne montre la personne dont elle parle (Tanguy, 17/12, « l'image de la personne concernée ») : sa photo,
  // ou l'initiale de son prénom dans un rond, avec l'icône en petite pastille dans le coin (ce qui s'est passé).
  // Mamie : la photo de la tablette. SOS, ou personne inconnue (proche parti) : l'icône seule, comme avant.
  const personne = (e) => {
    if (!e.qui || e.icon === 'sos') return null;
    if (e.qui === MAMIE) {
      const t = members.find((m) => m.role === 'tablette' && m.face);
      return { face: t?.face || '', nom: session.family.name || '' };
    }
    const m = members.find((x) => x.id === e.qui);
    return m ? { face: m.face || '', nom: m.name || '' } : null;
  };
  const cle = new Date().toDateString() + list.map((e) => { const q = personne(e); return `${e.date.getTime()}|${e.text}|${enGras(e)}|${e.missed}|${q ? `${q.face}|${q.nom}` : ''}`; }).join('\n');
  if (cle === dessinee) return;
  dessinee = cle;
  // Une nouvelle arrive en haut pendant qu'on lit plus bas : la ligne lue reste sous le doigt.
  const repere = pageOuverte && window.scrollY > 0 ? [...$('notifs').children].find((x) => x.getBoundingClientRect().top > 60) : null;
  const haut = repere?.getBoundingClientRect().top;
  $('notifs').replaceChildren(...list.map((e) => {
    const li = document.createElement('li');
    li.className = `notif n-${e.icon}${enGras(e) ? ' fresh' : ''}${e.missed ? ' missed' : ''}`;
    li.dataset.cle = `${e.date.getTime()}|${e.text}`;
    // Après un décès, toucher un ancien appel ne propose pas d'appeler Mamie.
    const touchable = !!e.page && !(e.page === 'home' && session.family.fin?.etat === 'deces');
    if (touchable) li.dataset.page = e.page;
    if (e.cible?.post) li.dataset.post = e.cible.post;
    if (e.cible?.membre) li.dataset.membre = e.cible.membre;
    if (e.cible?.rappeler) li.dataset.rappeler = '1';
    if (e.cible?.appeler) li.dataset.appeler = '1';
    if (e.cible?.sos) li.dataset.sos = String(e.cible.sos);
    if (e.cible?.sosFin) li.dataset.sosFin = JSON.stringify(e.cible.sosFin);
    if (e.cible?.rappel) li.dataset.rappel = e.cible.rappel;
    if (e.cible?.anniv) li.dataset.anniv = e.cible.anniv;
    const symbole = e.icon === 'reaction' || e.icon === 'coeur' ? '' : `<svg><use href="#i-${e.missed && e.icon !== 'sos' ? 'manque' : {
      photo: 'photo', video: 'video', message: 'message', seen: 'eye', call: 'call', phone: 'phone', sos: 'sos', member: 'user', agenda: 'agenda',
    }[e.icon]}"/></svg>`;
    const q = personne(e);
    if (!q) {
      li.innerHTML = `<span class="notif-icon">${symbole}</span>`;
      if (e.icon === 'reaction' || e.icon === 'coeur') li.querySelector('.notif-icon').textContent = e.emoji || '❤️';
    }
    else {
      li.innerHTML = `<span class="notif-icon avec-visage"><span class="notif-rond"></span><span class="notif-pastille">${symbole}</span></span>`;
      // Réaction : l'emoji lui-même dans la pastille (texte posé à part : il vient de la base).
      if (e.icon === 'reaction' || e.icon === 'coeur') li.querySelector('.notif-pastille').textContent = e.emoji || '❤️';
      const rond = li.querySelector('.notif-rond');
      const initiale = () => { rond.textContent = (q.nom || '?').trim().charAt(0).toUpperCase(); };
      if (q.face) {
        const img = document.createElement('img');
        img.className = 'notif-visage';
        img.alt = '';
        img.src = q.face;
        // Photo illisible (retirée entre-temps) : l'initiale à la place.
        img.addEventListener('error', () => { img.remove(); initiale(); }, { once: true });
        rond.append(img);
      } else initiale();
    }
    const body = document.createElement('div');
    body.className = 'notif-body';
    if (touchable) { body.setAttribute('role', 'button'); body.tabIndex = 0; } // lecteur d'écran, clavier
    const text = document.createElement('p');
    poserSansCoupure(text, e.text); // « jamais seul en fin ou en début de ligne
    const time = document.createElement('p');
    time.className = 'muted small notif-heure';
    time.textContent = when(e.date);
    body.append(text, time);
    li.append(body);
    return li;
  }));
  if (!repere) return;
  const li = [...$('notifs').children].find((x) => x.dataset.cle === repere.dataset.cle);
  if (li) window.scrollBy(0, li.getBoundingClientRect().top - haut);
}

export function setNotifMembers(list) { members = list; render(); }
export function setNotifReminders(list) { reminders = list; render(); }
export function setNotifAnniversaires(list) { anniversaires = list; render(); }

export function startNotifs(current) {
  arreter();
  session = current;
  vuIci = 0;
  lirePages();
  lireVues();
  lireSos();
  const base = (name) => collection(db, 'families', session.fid, name);
  const read = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
  stops.push(surMasques(() => render()));
  // Tant que l'historique n'est pas ouvert, il reprend après le dernier suivi en direct. Une fois ouvert, un envoi que
  // les nouveaux poussent hors du direct est gardé (il n'est pas supprimé) : pas de trou au milieu de la liste.
  const suivre = (nom, avant, snap) => {
    const source = sources[nom];
    if (!source.anciens.size && montreJusqua === null && !chargeAnciennes) {
      source.dernier = dernierDe(snap.docs) || null;
      source.plus = snap.docs.length === VIVANTS;
      return;
    }
    if (snap.docs.length < VIVANTS) return;
    const bout = heure(dernierDe(snap.docs).data({ serverTimestamps: 'estimate' }).createdAt);
    const encore = new Set(snap.docs.map((d) => d.id));
    for (const x of avant) if (!encore.has(x.id) && heure(x.createdAt) <= bout) source.anciens.set(x.id, x);
  };
  // Métadonnées écoutées pour savoir quand le serveur a répondu ; sans rien de neuf dans la liste, rien n'est redessiné.
  const arrivee = (nom, snap) => {
    const deja = lus[nom];
    if (!snap.empty || !snap.metadata.fromCache) lus[nom] = true;
    return !deja || snap.docChanges().length > 0;
  };
  stops.push(ecouter(query(base('posts'), orderBy('createdAt', 'desc'), limit(VIVANTS)), { includeMetadataChanges: true },
    (snap) => { if (!arrivee('posts', snap)) return; suivre('posts', posts, snap); posts = read(snap); envoisLus = lus.posts; render(); },
    (err) => console.error('Notifications : envois illisibles', err)));
  stops.push(ecouter(query(base('calls'), orderBy('createdAt', 'desc'), limit(VIVANTS)), { includeMetadataChanges: true },
    (snap) => { if (!arrivee('calls', snap)) return; suivre('calls', calls, snap); calls = read(snap); render(); },
    (err) => console.error('Notifications : appels illisibles', err)));
}

/** Famille quittée ou changée : rien d'elle ne reste (ses membres et ses rappels se mêlaient à la cloche de la suivante). */
export function stopNotifs() {
  arreter();
  session = null;
  members = [];
  reminders = [];
  anniversaires = [];
  finsSos = [];
  $('notifs').replaceChildren();
  $('nav-badge').hidden = true;
}

function arreter() {
  stops.forEach((stop) => stop());
  stops = [];
  posts = [];
  calls = [];
  sources = { posts: sourceVide(), calls: sourceVide() };
  montreJusqua = null;
  depliee = false;
  chargeAnciennes = false;
  vuIci = 0;
  envoisLus = false;
  lus = { posts: false, calls: false };
  dessinee = null;
  luAvantOuverture = null;
  vuPages = {};
  vuLocal = 0;
}
