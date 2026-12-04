// famille.js, chapitre 4 : « Besoin d'aide ? » : l'assistant (Tanguy, 20/11)
import { query, where, orderBy, limit } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db, collection, onSnapshot } from '../firebase.js';
import { askConfirm, notice, noticeAide, fermerFenetre, demanderQuitter, partir, heureFr } from '../ui.js';
import { filmerOuvert, fermerFilmer } from '../filmer.js';
import { $ } from './00-debut.js';
import { entrer, show, toast } from './01-invitations-de-l-accueil-une.js';
import { openPage, goHome } from './03-navigation-l-accueil-et-une.js';
import {
  closeViewer, closeSheets, removePost, lierSurUnOnglet, lierOuvrirOnglet, lierMajReglagesChoix, lierVUES_REGLAGES,
  lierDefilementAGarder, lierResterEnHaut, lierFonduSousLesChoix, lierEmpiler, lierRemplacer,
  lierRedescendreSurAccueil, lierVUES_PARCOURS, lierWatchType, lierAmFamilyAdmin,
} from './liens.js';
import { session, fixerPage, stopPage, fixerStopPage, reglagesPanneau, fixerReglagesPanneau } from './etat.js';

lierSurUnOnglet(surUnOnglet);
lierOuvrirOnglet(ouvrirOnglet);
lierMajReglagesChoix(majReglagesChoix);
lierDefilementAGarder(defilementAGarder);
lierResterEnHaut(resterEnHaut);
lierFonduSousLesChoix(fonduSousLesChoix);
lierEmpiler(empiler);
lierRemplacer(remplacer);
lierRedescendreSurAccueil(redescendreSurAccueil);
lierWatchType(watchType);
lierAmFamilyAdmin(amFamilyAdmin);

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
  // retour visible ; déjà sur l'Aide (« Poser une question à l'assistant »), rien ne bougeait : on le dit
  // (banc du 21/11 : 4 proches ont abandonné sur ce bouton muet).
  if (!connecte || dejaSurAide) notice("L'assistant ne répond pas pour l'instant. Écrivez-nous à contact@mapapote.fr, nous vous répondons vite.");
}
async function noticeAvecAide(message) {
  if (await noticeAide(message) === 'aide') ouvrirAssistant(`J'ai ce message : « ${message} » Que faire ?`);
}
// « Besoin d'aide ? » de Réglages et de Mon profil ouvre la page Aide, sans lancer l'assistant (Tanguy, 27/11) : on y
// lit d'abord les réponses toutes prêtes ; « Poser une question à l'assistant » est là si elles ne suffisent pas.
document.querySelectorAll('[data-aide]').forEach((b) => b.addEventListener('click', () => {
  if (b.classList.contains('aide-pastille')) ouvrirOnglet('support');
  else ouvrirAssistant(b.dataset.aide || undefined);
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

// Notifications n'en est plus un : page à part avec une flèche retour, sans barre du bas (Tanguy, 23/11).
const VUES_ONGLETS = ['profile'];

// Une notification touchée ouvre ce dont elle parle (audit des touchers, 17/11 : rien ne se passait) ; un appel :
// l'accueil, où sont les tuiles d'appel.
$('notifs').addEventListener('click', (e) => {
  const li = e.target.closest('li.notif');
  if (!li?.dataset.page) return;
  if (li.dataset.page === 'home') { if (niveau() > 0) history.back(); else goHome(); return; }
  openPage(li.dataset.page);
});

// Sur un onglet de la barre du bas : Photos ou Messages ouverts par la barre, Notifications, Profil, Aide.
function surUnOnglet() {
  return document.body.classList.contains('depuis-barre') || VUES_ONGLETS.some((v) => !$(`view-${v}`).hidden);
}

// Notifications, Profil, Aide : une entrée d'historique au-dessus de l'accueil, remplacée d'un onglet à l'autre.
function ouvrirOnglet(nom) {
  // Déjà sur cette page (« Poser une question à l'assistant » depuis l'Aide, double toucher) : rien à empiler, sinon
  // il fallait autant de « retour » que de touchers pour quitter l'Aide (Tanguy, 27/11).
  if (history.state?.vue === nom && !$(`view-${nom}`).hidden) return;
  const etat = { vue: nom };
  // Aide et Notifications : pages à part (flèche retour), toujours empilées au-dessus de la page d'où l'on vient.
  if (nom !== 'support' && nom !== 'notifs' && surUnOnglet()) remplacer(etat);
  else empiler(etat);
  stopPage?.();
  fixerStopPage(null);
  fixerPage(null);
  show(`view-${nom}`);
}

// Réglages (barre du bas, Tanguy 20/11) : trois choix en haut des deux pages. « La tablette » (réglages de la tablette,
// responsables seulement) et « La famille » (membres, demandes, inviter) sont deux panneaux de la page Réglages ;
// « Mon profil » est l'onglet Profil. La barre ouvre toujours le premier choix : « La tablette » pour un responsable,
// « La famille » pour un proche (il n'a rien à régler sur la tablette).
const panneauReglages = () => (reglagesPanneau === 'tablette' && !amFamilyAdmin() ? 'famille' : reglagesPanneau);
function majReglagesChoix(view = $('view-profile').hidden ? 'view-settings' : 'view-profile') {
  // Page ouverte : le panneau montré reste le même si mes droits changent sous mes yeux (un proche sur « La famille »
  // nommé responsable ne saute pas sur « La tablette » ; le choix apparaît, c'est tout).
  if (!$('view-settings').hidden && session?.family) fixerReglagesPanneau(panneauReglages());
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
}
// Le haut de Réglages (en-tête, titre, les trois choix) ne bouge jamais d'un choix à l'autre (Tanguy, 02/12).
// La page un peu descendue quand on touche un choix : elle reste exactement où elle est (avant, elle remontait d'un
// coup et tout le haut sautait sous le doigt). Les trois choix déjà sortis de l'écran : on repart du haut.
const VUES_REGLAGES = ['view-settings', 'view-profile']; lierVUES_REGLAGES(VUES_REGLAGES);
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
    if (!surUnOnglet()) goHome();
    openPage('settings', true, true);
  }
  fixerReglagesPanneau(choix === 'famille' ? 'famille' : 'tablette');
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
  if (p) { fixerReglagesPanneau(p.dataset.reglagesPanneau); majReglagesChoix('view-settings'); }
}
document.querySelectorAll('[data-reglages-choix]').forEach((b) => b.addEventListener('click', () => {
  if (!b.classList.contains('active')) ouvrirReglages(b.dataset.reglagesChoix);
}));

// Barre du bas : on change d'onglet sans empiler l'historique.
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    const surOnglet = surUnOnglet();
    if (btn.id === 'nav-reglages') { ouvrirReglages(); return; }
    if (btn.dataset.page) { if (!surOnglet) goHome(); openPage(btn.dataset.page, true, true); return; }
    // Accueil depuis un onglet : comme « retour », l'entrée de l'onglet est juste au-dessus de l'accueil.
    if (btn.dataset.tab === 'home') { if (surOnglet) history.back(); else goHome(); return; }
    ouvrirOnglet(btn.dataset.tab);
  });
});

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
document.querySelectorAll('.page .back').forEach((btn) => {
  btn.addEventListener('click', () => history.back());
});

// Chaque entrée d'historique connaît sa hauteur au-dessus de l'accueil (niveau).
const niveau = () => history.state?.niveau || 0;
function empiler(etat) { history.pushState({ ...etat, niveau: niveau() + 1 }, ''); }
function remplacer(etat) { history.replaceState({ ...etat, niveau: niveau() }, ''); }

// Retours faits par l'app (history.forward, history.go) : leur popstate ne change rien à l'écran.
let retoursAnnules = 0;
function annulerRetour() {
  retoursAnnules++;
  history.forward();
}
function redescendreSurAccueil() {
  const n = niveau();
  if (!n) return;
  retoursAnnules++;
  history.go(-n);
}

window.addEventListener('popstate', (e) => {
  if (retoursAnnules > 0) { retoursAnnules--; return; }
  // Une fenêtre de l'app (question, menu) : « retour » vaut « Annuler », l'écran ne bouge pas.
  if (fermerFenetre()) { annulerRetour(); return; }
  // Appel en cours ou qui sonne, guide de départ : « retour » ne fait rien (Raccrocher, Passer…).
  if (!$('call').hidden || !$('incoming').hidden || document.querySelector('.guide-back')) { annulerRetour(); return; }
  // La caméra (Filmer) se ferme d'abord : on revient à la feuille d'envoi.
  if (filmerOuvert()) { fermerFilmer(); return; }
  // Une feuille ou la visionneuse ouverte se ferme d'abord.
  if (!$('viewer').hidden || !$('sheet-post').hidden || !$('sheet-reminder').hidden || !$('sheet-wifi').hidden) {
    closeSheets();
    closeViewer();
    return;
  }
  // Connexion, installation, rejoindre une famille… : pas de page derrière, l'écran garde sa place.
  const parcours = VUES_PARCOURS.find((v) => !$(v).hidden);
  if (parcours && retourParcours(parcours)) { annulerRetour(); return; }
  // Sous l'accueil : on demande avant de quitter (app Android).
  if (e.state?.sortie) { proposerDeQuitter(true); return; }
  // Retour vers un onglet (Profil, depuis « Abonnement et paiement ») : on y revient, à la même carte.
  if (e.state?.vue && session) {
    stopPage?.();
    fixerStopPage(null);
    fixerPage(null);
    show(`view-${e.state.vue}`);
    if (e.state.carte) $(e.state.carte).scrollIntoView({ block: 'start' });
    return;
  }
  const next = e.state?.page;
  if (next && session) openPage(next, false, !!e.state.onglet);
  else goHome();
});

const VUES_PARCOURS = ['view-login', 'view-code', 'view-link-email', 'view-moi', 'view-invited', 'view-pending', 'view-join']; lierVUES_PARCOURS(VUES_PARCOURS);

// « Retour » sur un écran de parcours : son propre bouton Retour s'il en a un, sinon « Voulez-vous quitter ? »
// (app Android). false : rien de prévu, l'historique suit son cours.
function retourParcours(vue) {
  const bouton = [$('btn-join-back'), $('join-later')].find((b) => !b.hidden && b.offsetParent);
  if (bouton) { bouton.click(); return true; }
  if (!dansAppAndroid() || !peutFermer()) return false;
  proposerDeQuitter(false);
  return true;
}

// App Android : une entrée « sortie » sous l'accueil ; y revenir demande « Voulez-vous quitter Papote ? ».
// Posée au premier toucher, sur l'accueil : Chrome saute au retour une entrée ajoutée sans geste.
let sortiePosee = false;
document.addEventListener('click', () => {
  if (sortiePosee || history.state || !dansAppAndroid()) return;
  sortiePosee = true;
  history.replaceState({ sortie: true }, '');
  history.pushState(null, '');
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
  // Ancienne app Android, qui ne sait pas se fermer : un second retour quitte.
  if (surSortie) notice('Appuyez encore une fois sur retour pour quitter Papote.');
}

// Les derniers envois d'un type, du plus récent au plus ancien.
// Sans l'index Firestore (type + date), on lit les derniers envois et on trie ici.
function watchType(types, max, callback) {
  const posts = collection(db, 'families', session.fid, 'posts');
  const read = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
  let stop = onSnapshot(
    query(posts, where('type', 'in', types), orderBy('createdAt', 'desc'), limit(max)),
    (snap) => callback(read(snap)),
    (err) => {
      if (err.code !== 'failed-precondition') { console.error('Lecture des envois impossible', err); return; }
      stop = onSnapshot(query(posts, orderBy('createdAt', 'desc'), limit(150)), (snap) => {
        callback(read(snap).filter((p) => types.includes(p.type)).slice(0, max));
      }, (e) => console.error('Lecture des envois impossible', e));
    },
  );
  return () => stop();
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
  return `${date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${hm}`;
}

// L'auteur supprime ses envois ; un responsable de la famille peut tout supprimer.
function canDelete(post) {
  return post.authorUid === session.uid || amFamilyAdmin();
}

// Propriétaire : celui qui a créé la famille (et payé la tablette) ; lui seul règle la tablette.
function amOwner() {
  return !!session?.family && session.family.createdBy === session.uid;
}

function amFamilyAdmin() {
  const f = session?.family;
  return !!f && (f.createdBy === session.uid || (f.admins || []).includes(session.uid));
}

async function confirmDelete(post, what, ligne = null) {
  if (!await askConfirm(`Supprimer ${what} de la tablette ?`)) return;
  const depart = partir(ligne);
  try {
    await depart.fini;
    await removePost(post);
    toast(post.type === 'video' ? 'Vidéo supprimée' : 'Photo supprimée');
  } catch (err) {
    depart.revenir();
    console.error(err);
    notice("La suppression a échoué. Vérifiez la connexion.");
  }
}


export {
  noticeAvecAide, faitPuisSuite, majReglagesChoix, ouvrirReglages, montrerPanneauDe, niveau, empiler, remplacer,
  VUES_PARCOURS, cleApp, timeLabelCourt, timeLabel, canDelete, amOwner, amFamilyAdmin, confirmDelete,
};
