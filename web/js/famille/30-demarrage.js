// famille.js, chapitre 30 : Démarrage
import { getDocs } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import {
  db, doc, getDoc, updateDoc, collection, writeBatch, serverTimestamp, bumpRev, increment, saveFamilyId,
  normalizeCode,
} from '../firebase.js';
import { deOuD } from '../ui.js';
import { $, ouvrirSelecteur, avecFichiers } from './00-debut.js';
import { show, showError } from './01-invitations-de-l-accueil-une.js';
import { saveFace, visageCarre } from './14-support.js';
import { renderTel } from './26-reglages-chaque-valeur-s-affiche.js';
import {
  INVITE_CODE_KEY, stopSession, defaultName, enterApp, lierRememberTel, lierTelPropre, lierTEL_MANQUANT,
  lierTelDouble, lierTelPrisPar, lierTEL_INVALIDE, lierRememberPrenom, lierSavedPrenom, lierSANS_VISAGE,
  lierRememberVisage, lierRememberGenre, lierViderEcransFamille, lierPRENOM_MANQUANT, lierRenommerMonAnniversaire,
  lierBumpFamilyRev,
} from './liens.js';
import { session, authUser, fixerAuthUser } from './etat.js';

lierRememberTel(rememberTel);
lierTelPropre(telPropre);
lierTelPrisPar(telPrisPar);
lierRememberPrenom(rememberPrenom);
lierSavedPrenom(savedPrenom);
lierRememberVisage(rememberVisage);
lierRememberGenre(rememberGenre);
lierViderEcransFamille(viderEcransFamille);
lierRenommerMonAnniversaire(renommerMonAnniversaire);
lierBumpFamilyRev(bumpFamilyRev);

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
const TEL_MANQUANT = 'Indiquez votre numéro de portable.'; lierTEL_MANQUANT(TEL_MANQUANT);
// Deux proches d'une même famille n'ont jamais le même numéro (Tanguy, 13/11) : la tablette reconnaît chacun par le sien.
// Les règles Firestore ne peuvent pas le vérifier : l'appli lit les fiches de la famille avant d'écrire un numéro
// (Profil, et juste après l'entrée dans la famille) ; l'admin montre un doublon resté (functions/tel-unique.js).
// Le message dit quoi faire (Tanguy 17/11) : son propre numéro, ou, dans « Vos informations », la case sans numéro.
const telDouble = (prenom, caseSansTel = false) => `Ce numéro est déjà celui ${deOuD(prenom)}${prenom} dans la famille. Indiquez votre propre numéro de portable${
  caseSansTel ? ", ou cochez « Je n'ai pas de numéro, ou un numéro étranger »" : ''}.`; lierTelDouble(telDouble);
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
  if (!session?.member || session.member.role === 'tablette' || telPropre(session.member.telephone) || !tel) return false;
  let pris;
  try {
    pris = await telPrisPar(tel);
  } catch (err) {
    console.warn('Numéros de la famille illisibles : numéro écrit à la prochaine ouverture', err);
    return false;
  }
  if (!pris) {
    session.member.telephone = tel;
    updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { telephone: tel })
      .then(() => bumpFamilyRev()).catch((err) => console.warn('Numéro non enregistré', err));
    return false;
  }
  // Écran d'appel de l'app Android (sans « Vos informations ») : rien n'est écrit, la famille s'ouvre quand même.
  if (window.PapoteNatif) return false;
  stopSession();
  showMoi();
  $('moi-tel').value = tel.replace(/ /g, '');
  erreurMoi(telDouble(pris, true), '#moi-tel');
  moiComplet();
  return true;
}
// L'erreur de « Vos informations » s'affiche juste sous le champ concerné (Tanguy, 24/11 : « numéro incomplet » était
// tout en bas, sous « Continuer »).
function erreurMoi(texte, sous) {
  const cible = typeof sous === 'string' ? document.querySelector(sous) : sous;
  if (cible) cible.after($('moi-error'));
  showError($('moi-error'), texte);
}
const TEL_INVALIDE = 'Numéro incomplet. Il faut 10 chiffres (06 ou 07), ou +33 et 9 chiffres.'; lierTEL_INVALIDE(TEL_INVALIDE);
const TEL_ETRANGER = 'Pas de portable français ? Cochez « Je n\'ai pas de numéro, ou un numéro étranger ».';
// À la frappe : seulement des chiffres, avec « + » possible en tête ; 10 caractères (06…) ou 12 (+33…), rien d'autre.
function telALaFrappe(el) {
  const plus = el.value.trimStart().startsWith('+');
  const chiffres = el.value.replace(/\D/g, '');
  const propre = (plus ? `+${chiffres}` : chiffres).slice(0, plus ? 12 : 10);
  if (propre !== el.value) el.value = propre;
}
document.addEventListener('input', (e) => {
  if (e.target.type === 'tel' && e.target.autocomplete === 'tel') telALaFrappe(e.target);
}, true);
function rememberPrenom(p) { try { localStorage.setItem(PRENOM_KEY, p); } catch (e) { /* rien */ } }
function savedPrenom() { try { return localStorage.getItem(PRENOM_KEY) || ''; } catch (e) { return ''; } }

// Je suis une femme / un homme : demandé avec le prénom (installation, rejoindre une famille),
// gardé sur ce téléphone puis écrit dans members/{uid}.genre dès que la famille est ouverte.
const GENRE_KEY = 'papote.genre';
const GENRE_MANQUANT = 'Indiquez si vous êtes une femme ou un homme : la tablette choisit la voix qui lira vos messages.';
const VISAGE_KEY = 'papote.visage';
function savedVisage() { try { return localStorage.getItem(VISAGE_KEY) || ''; } catch (e) { return ''; } }
// Photo retirée dans Profil : notée ainsi, pour ne pas la remettre sur ma fiche à l'ouverture suivante (elle revenait).
const SANS_VISAGE = 'aucune'; lierSANS_VISAGE(SANS_VISAGE);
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
    document.querySelectorAll('.genre-choix').forEach((g) => marquerGenre(g, ''));
  }
  try { localStorage.setItem(MOI_DE_KEY, uid); } catch (e) { /* rien */ }
}
// Déconnexion : tout ce qui est propre au compte est effacé de ce téléphone (audit 17/11). Ce qui est propre au téléphone
// (thème, guide vu, cartes fermées par famille, jeton de l'app Android) reste.
// Écrans de la famille vidés : rien d'elle ne reste dans la page, même caché (déconnexion, retrait de la famille).
function viderEcransFamille() {
  for (const id of ['members', 'invitations', 'photos', 'videos', 'messages', 'notifs', 'birthdays', 'reminders', 'invitations-sent', 'factures-liste', 'sos-ordre-value', 'sos-ordre-liste', 'sos-ordre-annonce', 'sos-ordre-sans']) $(id)?.replaceChildren();
  document.querySelectorAll('main img[src^="data:"], main img[src^="blob:"]').forEach((img) => img.removeAttribute('src'));
}
function oublierCompte() {
  for (const cle of [PRENOM_KEY, GENRE_KEY, VISAGE_KEY, ANNIV_KEY, TEL_KEY, MOI_A_ECRIRE_KEY, MOI_DE_KEY,
    'papote.codeCommande', 'papote.retourPaiement', 'papote.notifsLues', INVITE_CODE_KEY, `${INVITE_CODE_KEY}.pour`]) {
    try { localStorage.removeItem(cle); } catch (e) { /* rien */ }
  }
  saveFamilyId(null);
  document.querySelectorAll('.genre-choix').forEach((g) => marquerGenre(g, ''));
  viderEcransFamille();
  // Textes écrits pour ce compte (prénom, adresse, famille) et photos : réécrits à l'arrivée du compte suivant.
  for (const id of ['tablet-owner-text', 'my-name-value', 'my-tel-value', 'my-genre-value', 'account-email', 'phone-push-text', 'phone-pause-text',
    'family-title', 'family-switch', 'contact-titre', 'family-name-value', 'rappels-photos-text']) if ($(id)) $(id).textContent = '';
  document.querySelectorAll('.grand-name').forEach((e) => { e.textContent = ''; });
  document.querySelectorAll('main img[src^="data:"], main img[src^="blob:"]').forEach((img) => img.removeAttribute('src'));
  for (const id of ['moi-prenom', 'moi-tel', 'my-name', 'my-tel', 'family-name']) if ($(id)) $(id).value = '';
  fixerAuthUser(null);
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
document.querySelectorAll('.genre-choix').forEach((g) => marquerGenre(g, savedGenre()));
// « Vos informations » : une fois, juste après l'inscription (ou repris d'une famille déjà rejointe).
function connaitMoi(memberships) {
  const fiche = memberships.map((m) => m.member).find((m) => m && m.role !== 'tablette' && m.name);
  if (!savedPrenom() && fiche) rememberPrenom(fiche.name);
  const genre = memberships.map((m) => m.member?.genre).find((g) => ['femme', 'homme'].includes(g));
  if (!savedGenre() && genre) rememberGenre(genre);
  const visage = memberships.map((m) => m.member?.face).find(Boolean);
  if (!savedVisage() && visage) rememberVisage(visage);
  const tel = memberships.map((m) => m.member?.telephone).find((t) => telPropre(t));
  if (!savedTel() && tel) rememberTel(telPropre(tel));
  // Déjà dans une famille (fiche acceptée, avec prénom et « Vous êtes ») : « Vos informations » n'est plus redemandé
  // (Tanguy, 03/12). Sur un téléphone vidé (Safari d'iPhone efface tout après 7 jours sans visite, appli de l'écran
  // d'accueil, téléphone neuf), le formulaire revenait à chaque reconnexion, photo obligatoire, pour qui avait choisi
  // « Je n'ai pas de numéro » ou retiré sa photo. Les cartes de l'accueil rappellent le numéro et la photo.
  const dejaMembre = memberships.some((m) => m.status !== 'pending' && m.member && m.member.role !== 'tablette'
    && m.member.name && ['femme', 'homme'].includes(m.member.genre));
  if (dejaMembre && savedPrenom() && savedGenre()) {
    if (!savedTel()) rememberTel(SANS_TEL);
    if (!savedVisage()) rememberVisage(SANS_VISAGE);
    return true;
  }
  return !!savedPrenom() && !!savedGenre() && !!savedVisage() && !!savedAnniv()?.year && !!savedTel();
}
function showMoi() {
  $('moi-prenom').value = (savedPrenom() || defaultName()).replace(HORS_PRENOM, '').trim();
  marquerGenre($('form-moi'), savedGenre());
  montrerVisage(visageGarde());
  const a = savedAnniv();
  $('moi-jour').value = a ? String(a.day) : '';
  $('moi-mois').value = a ? String(a.month) : '';
  $('moi-annee').value = a?.year ? String(a.year) : '';
  $('moi-tel').value = telGarde().replace(/ /g, '');
  $('moi-sans-tel').checked = savedTel() === SANS_TEL;
  sansTelAffiche();
  $('moi-error').hidden = true;
  $('moi-prenom-error').hidden = true;
  reprendreBrouillonMoi();
  moiComplet();
  show('view-moi');
}
// Brouillon de « Vos informations » : un iPhone recharge souvent la page au retour de l'appareil photo ou de la boîte
// mail (mémoire reprise par Safari). Ce qui était déjà tapé revient (nuit du 02/12 : le prénom et le numéro étaient
// à retaper). Gardé pour cet onglet seulement, effacé à « Continuer ».
const MOI_BROUILLON_KEY = 'papote-moi-brouillon';
function garderBrouillonMoi() {
  try {
    sessionStorage.setItem(MOI_BROUILLON_KEY, JSON.stringify({
      uid: authUser?.uid || '', // le brouillon d'un compte ne revient jamais chez un autre (déconnexion, autre compte)
      prenom: $('moi-prenom').value, tel: $('moi-tel').value, sansTel: $('moi-sans-tel').checked,
      jour: $('moi-jour').value, mois: $('moi-mois').value, annee: $('moi-annee').value, genre: genreDe($('form-moi')) || '',
    }));
  } catch (e) { /* rien */ }
}
function reprendreBrouillonMoi() {
  try {
    const b = JSON.parse(sessionStorage.getItem(MOI_BROUILLON_KEY) || 'null');
    if (!b || !b.uid || b.uid !== authUser?.uid) return;
    if (b.prenom) $('moi-prenom').value = String(b.prenom).replace(HORS_PRENOM, '').slice(0, 40);
    if (b.sansTel) $('moi-sans-tel').checked = true;
    else if (b.tel) $('moi-tel').value = String(b.tel).slice(0, 20);
    sansTelAffiche();
    for (const [id, v] of [['moi-jour', b.jour], ['moi-mois', b.mois], ['moi-annee', b.annee]]) if (v) $(id).value = String(v);
    if (['femme', 'homme'].includes(b.genre)) marquerGenre($('form-moi'), b.genre);
  } catch (e) { /* rien */ }
}
$('form-moi').addEventListener('submit', (e) => {
  e.preventDefault();
  // Double appui sur « Continuer » : la famille ne s'ouvre qu'une fois (l'écran est déjà parti au premier).
  if ($('view-moi').hidden) return;
  const prenom = $('moi-prenom').value.trim();
  // Vide (ou sans lettre) : le mot sous le champ, pas en bas sous « Continuer » où on ne le voyait pas (18/11).
  if (!/\p{L}/u.test(prenom)) {
    $('moi-error').hidden = true;
    showError($('moi-prenom-error'), PRENOM_MANQUANT);
    $('moi-prenom').focus();
    return;
  }
  if (!genreDe($('form-moi'))) { erreurMoi(GENRE_MANQUANT, '#form-moi .genre-choix'); return; }
  if (!visageGarde()) { erreurMoi('Ajoutez une photo de vous : votre proche vous reconnaîtra sur la tablette.', '#moi-visage'); return; }
  const sansTel = $('moi-sans-tel').checked;
  if (!sansTel && !$('moi-tel').value.trim()) { erreurMoi(`${TEL_MANQUANT} ${TEL_ETRANGER}`, '#moi-tel'); return; }
  if (!sansTel && !telPropre($('moi-tel').value)) { erreurMoi(`${TEL_INVALIDE} ${TEL_ETRANGER}`, '#moi-tel'); return; }
  if (!$('moi-jour').value || !$('moi-mois').value || !$('moi-annee').value) {
    erreurMoi('Indiquez votre date de naissance : jour, mois et année.', '#form-moi .moi-date');
    return;
  }
  rememberAnniv({ day: Number($('moi-jour').value), month: Number($('moi-mois').value), year: Number($('moi-annee').value) });
  rememberPrenom(prenom);
  rememberGenre(genreDe($('form-moi')));
  rememberTel(sansTel ? SANS_TEL : telPropre($('moi-tel').value));
  try { localStorage.setItem(MOI_A_ECRIRE_KEY, '1'); } catch (e) { /* rien */ }
  try { sessionStorage.removeItem(MOI_BROUILLON_KEY); } catch (e) { /* rien */ }
  return enterApp();
});

// Listes du jour, du mois et de l'année (l'âge s'affiche sur la tablette).
(() => {
  const opt = (v, t) => Object.assign(document.createElement('option'), { value: String(v), textContent: t });
  for (let j = 1; j <= 31; j++) $('moi-jour').append(opt(j, String(j)));
  ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
    .forEach((m, k) => $('moi-mois').append(opt(k + 1, m)));
  const an = new Date().getFullYear();
  for (let y = an - 10; y >= an - 100; y--) $('moi-annee').append(opt(y, String(y)));
})();

// « Continuer » a l'air grisé tant qu'il manque le prénom, le genre, la photo, le numéro ou l'anniversaire ; il reste
// touchable : l'appui dit ce qui manque (audit 17/11, V11 : un bouton éteint ne disait rien).
function moiComplet() {
  const b = $('form-moi').querySelector('button[type=submit]');
  b.disabled = false;
  b.classList.toggle('incomplet', !($('moi-prenom').value.trim()
    && genreDe($('form-moi')) && visageGarde() && ($('moi-tel').value.trim() || $('moi-sans-tel').checked) && $('moi-jour').value && $('moi-mois').value && $('moi-annee').value));
  // « Changer ma photo » une fois la photo choisie (V12).
  $('moi-visage-titre').textContent = visageGarde() ? 'Changer ma photo' : 'Ajouter ma photo';
}
// Prénom : seulement des lettres (accents compris), espace, tiret et apostrophe.
const HORS_PRENOM = /[^\p{L}\p{M} '’-]/gu;
// Prénom vide ou sans lettre (« Vos informations », Profil) : ce mot sous le champ, parti dès qu'une lettre est tapée.
const PRENOM_MANQUANT = 'Indiquez votre prénom : la famille le verra.'; lierPRENOM_MANQUANT(PRENOM_MANQUANT);
for (const [champ, erreur] of [['moi-prenom', 'moi-prenom-error'], ['my-name', 'my-name-error']]) {
  $(champ).addEventListener('input', () => { if (/\p{L}/u.test($(champ).value)) $(erreur).hidden = true; });
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.autocomplete !== 'given-name') return;
  const propre = el.value.replace(HORS_PRENOM, '');
  if (propre === el.value) return;
  const pos = el.value.slice(0, el.selectionStart).replace(HORS_PRENOM, '').length;
  el.value = propre;
  el.setSelectionRange(pos, pos);
}, true);
for (const id of ['moi-prenom', 'moi-tel', 'moi-jour', 'moi-mois', 'moi-annee']) {
  $(id).addEventListener('input', moiComplet);
  $(id).addEventListener('change', moiComplet);
}
$('form-moi').addEventListener('click', (e) => { if (e.target.closest('.genre-btn')) requestAnimationFrame(() => { moiComplet(); garderBrouillonMoi(); }); });
$('form-moi').addEventListener('input', garderBrouillonMoi);
$('form-moi').addEventListener('change', garderBrouillonMoi);
// Case cochée : le champ du numéro est vidé et grisé, l'erreur éventuelle disparaît.
function sansTelAffiche() {
  const coche = $('moi-sans-tel').checked;
  $('moi-tel').disabled = coche;
  if (coche) $('moi-tel').value = '';
}
$('moi-sans-tel').addEventListener('change', () => {
  sansTelAffiche();
  $('moi-error').hidden = true;
  moiComplet();
});

function montrerVisage(v) {
  $('moi-photo').hidden = !v;
  $('moi-photo-vide').toggleAttribute('hidden', !!v); // SVG : pas de propriété hidden
  if (v) $('moi-photo').src = v;
}
// Un seul bouton : le téléphone propose lui-même l'appareil photo ou la galerie.
$('moi-visage').addEventListener('click', () => ouvrirSelecteur('moi-in'));
$('moi-in').addEventListener('change', (e) => avecFichiers(e, async ([file]) => {
  if (!file) return;
  try {
    const v = await visageCarre(file);
    rememberVisage(v);
    montrerVisage(v);
    $('moi-error').hidden = true;
    moiComplet();
  } catch (err) {
    console.error(err);
    erreurMoi('Cette photo ne peut pas être lue. Essayez-en une autre.', '#moi-visage');
  }
}));

// Mon anniversaire donné à l'inscription : ajouté une fois à l'agenda de chaque famille (id = mon compte).
async function ajouterMonAnniversaire() {
  const a = savedAnniv();
  if (!session?.fid || !a?.day || !a?.month) return;
  const ref = doc(db, 'families', session.fid, 'birthdays', `membre-${session.uid}`);
  try {
    if ((await getDoc(ref)).exists()) return;
    const batch = writeBatch(db);
    batch.set(ref, {
      name: (session.member?.name || savedPrenom()).slice(0, 40), day: a.day, month: a.month,
      ...(a.year ? { year: a.year } : {}), createdBy: session.uid, createdAt: serverTimestamp(),
    });
    bumpRev(batch, session.fid); // la tablette recharge l'agenda
    await batch.commit();
  } catch (err) {
    console.warn('Anniversaire non ajouté', err);
  }
}

// Prénom changé : mon anniversaire dans l'agenda prend le nouveau (audit 17/11 : il gardait l'ancien).
async function renommerMonAnniversaire(name) {
  if (!session?.fid) return;
  const ref = doc(db, 'families', session.fid, 'birthdays', `membre-${session.uid}`);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists() || snap.data().name === name.slice(0, 40)) return;
    const batch = writeBatch(db);
    batch.update(ref, { name: name.slice(0, 40) });
    bumpRev(batch, session.fid); // la tablette recharge l'agenda
    await batch.commit();
  } catch (err) {
    console.warn('Anniversaire non renommé', err);
  }
}

// Famille ouverte : le genre choisi sur ce téléphone rejoint ma fiche si elle n'en a pas.
function appliquerGenre() {
  // Photo choisie à l'inscription : elle rejoint ma fiche si je n'en ai pas, ou si je viens de la changer dans
  // « Vos informations » (de même le prénom et le genre, plus bas).
  const forcer = moiAEcrire() && session?.member && session.member.role !== 'tablette';
  try { localStorage.removeItem(MOI_A_ECRIRE_KEY); } catch (e) { /* rien */ }
  const v = visageGarde();
  if (session?.member && v && (!session.member.face || (forcer && session.member.face !== v))) {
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
function bumpFamilyRev() {
  if (!session?.fid) return Promise.resolve();
  return updateDoc(doc(db, 'families', session.fid), { rev: increment(1) }).catch(() => null);
}

// Le tiret se met tout seul pendant la frappe (ABCD-1234), comme sur la tablette et dans l'e-mail de commande.
for (const input of [$('join-code'), ...document.querySelectorAll('.order-code')]) {
  input.addEventListener('input', () => {
    const c = normalizeCode(input.value).slice(0, 8);
    input.value = c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
  });
}


export {
  telALEntree, savedPrenom, identiteDuCompte, oublierCompte, retrouverAnniv, connaitMoi, showMoi, appliquerGenre,
};
