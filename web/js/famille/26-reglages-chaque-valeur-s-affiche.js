// famille.js, chapitre 26 : Réglages : chaque valeur s'affiche, « Modifier » ouvre le champ, « Enregistrer » envoie
import { db, doc, setDoc, updateDoc, collection, serverTimestamp, increment, deleteField } from '../firebase.js';
import { notice, glisserDebut, hauteurDouce } from '../ui.js';
import { nommerFamillePreparee } from '../abonnement.js';
import { $, SETTINGS } from './00-debut.js';
import { showError, toast } from './01-invitations-de-l-accueil-une.js';
import { amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { avatar } from './14-support.js';
import { allMembers } from './19-sos-suivi-en-direct-un.js';
import { wifiCourant } from './25-tablette-a-distance-responsables.js';
import {
  renderTuileTelephone, renderContact, rememberTel, telPropre, TEL_MANQUANT, telDouble, telPrisPar, TEL_INVALIDE,
  rememberPrenom, rememberGenre, PRENOM_MANQUANT, renommerMonAnniversaire, bumpFamilyRev, lierEtatReglage,
  lierEtatsOuverture, lierCloseSetting, lierRenderTel, lierRenderGenre, lierOPTIONS_COUCHER, lierOPTIONS_REVEIL,
  lierVeilleActuelle, lierValeurHeure, lierVeilleChoisie, lierRADIOS, lierSansVocal, lierRenderRadioCarte,
  lierEstResponsable, lierRenderSosOrdre, lierVolumeActuel, lierSonnerieActuelle, lierAppelActuel, lierRenderMeteo,
} from './liens.js';
import { session, tabletMembers } from './etat.js';

lierCloseSetting(closeSetting);
lierVeilleChoisie(veilleChoisie);
lierSansVocal(sansVocal);
lierRenderRadioCarte(renderRadioCarte);
lierRenderSosOrdre(renderSosOrdre);
lierRenderMeteo(renderMeteo);

// ---------- Réglages : chaque valeur s'affiche, « Modifier » ouvre le champ, « Enregistrer » envoie ----------


// Ce que contient le formulaire d'un réglage (pour savoir si quelque chose a changé depuis son ouverture).
const etatReglage = (card) => JSON.stringify(Array.from(card.querySelectorAll('.setting-edit input, .setting-edit select, .setting-edit textarea'))
  .map((c) => (c.type === 'checkbox' || c.type === 'radio' ? c.checked : c.type === 'file' ? '' : c.value))); lierEtatReglage(etatReglage);
const etatsOuverture = new WeakMap(); lierEtatsOuverture(etatsOuverture);

function openSetting(card) {
  // Un autre réglage ouvert avec un changement pas enregistré : on ne le referme plus en silence (tests du 21/11,
  // étape 3 : Sylvie a perdu ses volumes en ouvrant « Nuit »). On y revient et on le dit.
  const enCours = Array.from(document.querySelectorAll('.setting.editing')).find((other) => other !== card
    && etatsOuverture.has(other) && etatsOuverture.get(other) !== etatReglage(other));
  if (enCours) {
    const titre = enCours.querySelector('.setting-head h2')?.textContent.trim();
    toast(titre ? `« ${titre} » n'est pas encore enregistré : touchez Enregistrer ou Annuler.` : 'Ce réglage n\'est pas encore enregistré : touchez Enregistrer ou Annuler.');
    enCours.querySelector('.setting-actions')?.scrollIntoView({ block: 'center' });
    return;
  }
  document.querySelectorAll('.setting.editing').forEach((other) => { if (other !== card) closeSetting(other); });
  SETTINGS[card.id]?.fill?.();
  // La carte s'ouvre en glissant (01/12) : ce qui est dessous descend en douceur au lieu de sauter.
  hauteurDouce(card, () => {
    card.classList.add('editing');
    card.querySelector('.setting-edit').hidden = false;
    // En tête de liste (la personne, moi), le nom et la photo restent affichés pendant la modification.
    const valeur = card.querySelector('.setting-value');
    if (valeur) valeur.hidden = true;
    card.querySelector('.setting-modify').hidden = true;
  });
  // Sans preventScroll, le premier champ (parfois tout en bas, comme le volume des options) faisait défiler
  // jusqu'à lui : on arrive sur le titre de la carte, juste sous l'en-tête collant (Tanguy, 27/10).
  const champ = card.querySelector('.setting-edit input:not([type=checkbox]), .setting-edit select');
  champ?.focus({ preventScroll: true });
  // Ancien numéro sélectionné : ce qu'on tape le remplace (banc du 20/11 : Paul et Inès tapaient à la suite ; Tanguy, 20/11).
  if (champ?.type === 'tel' && champ.value) champ.select();
  const entete = card.closest('section')?.querySelector('.page-head');
  const haut = card.getBoundingClientRect().top + window.scrollY - (entete ? entete.getBoundingClientRect().height : 0) - 12;
  window.scrollTo({ top: Math.max(0, haut), behavior: 'smooth' });
  etatsOuverture.set(card, etatReglage(card));
}

function closeSetting(card) {
  etatsOuverture.delete(card);
  hauteurDouce(card, () => {
    card.classList.remove('editing');
    card.querySelector('.setting-edit').hidden = true;
    const valeur = card.querySelector('.setting-value');
    if (valeur) valeur.hidden = false;
    card.querySelector('.setting-modify').hidden = false;
  });
}

document.querySelectorAll('.setting').forEach((card) => {
  // Toute la ligne (icône, titre, valeur, chevron) ouvre le réglage ; ouverte, seuls ses champs répondent.
  card.addEventListener('click', (e) => {
    if (card.classList.contains('editing') || e.target.closest('.setting-edit')) return;
    openSetting(card);
  });
  card.querySelector('.setting-cancel').addEventListener('click', () => closeSetting(card));
  card.querySelector('.setting-edit').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = card.querySelector('.setting-edit button[type=submit]');
    btn.disabled = true;
    try {
      if (await SETTINGS[card.id].save() !== false) closeSetting(card);
    } catch (err) {
      console.error(err);
      notice("Le réglage n'a pas pu être enregistré. Vérifiez la connexion.");
    } finally {
      btn.disabled = false;
    }
  });
});

const saveFamily = (data, message) => updateDoc(doc(db, 'families', session.fid), { ...data, rev: increment(1) })
  .then(() => toast(message));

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
SETTINGS['family-name-card'] = {
  fill() {
    $('family-name').value = session.family.name;
    showError($('family-name-error'), '');
  },
  async save() {
    const name = $('family-name').value.trim();
    showError($('family-name-error'), name ? nomRefuse(name) : 'Indiquez le nom de la tablette, par exemple « Mamie Emma ».');
    if (!$('family-name-error').hidden) { $('family-name').focus(); return false; }
    if (name === session.family.name && !session.family.nomAChoisir) return true;
    // Famille préparée : le serveur enlève aussi le nom d'attente et renomme la fiche de la tablette.
    if (session.family.nomAChoisir) await nommerFamillePreparee(session.fid, name);
    else await updateDoc(doc(db, 'families', session.fid), { name });
    toast('Nom enregistré');
    return true;
  },
};

// Mon prénom (Profil).
SETTINGS['my-name-card'] = {
  fill() { $('my-name').value = session.member.name; showError($('my-name-error'), ''); },
  async save() {
    const name = $('my-name').value.trim();
    // Vide (ou sans lettre) : refusé avec un mot, le prénom d'avant reste (audit 17/11 : ignoré sans rien dire).
    showError($('my-name-error'), /\p{L}/u.test(name) ? '' : PRENOM_MANQUANT);
    if (!/\p{L}/u.test(name)) return false;
    if (name === session.member.name) return true;
    await updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { name });
    bumpFamilyRev();
    session.member.name = name;
    renommerMonAnniversaire(name);
    rememberPrenom(name);
    $('my-name-value').textContent = name;
    toast('Prénom enregistré');
    return true;
  },
};

// Mon numéro de téléphone (Profil) : members/{uid}.telephone, pour les appels de la tablette par la carte SIM.
const renderTel = () => { if (session?.member) $('my-tel-value').textContent = telPropre(session.member.telephone) || 'Non renseigné'; }; lierRenderTel(renderTel);

SETTINGS['my-tel-card'] = {
  fill() {
    $('my-tel').value = telPropre(session.member.telephone).replace(/ /g, '');
    showError($('my-tel-error'), '');
  },
  async save() {
    const tel = telPropre($('my-tel').value);
    showError($('my-tel-error'), tel ? '' : $('my-tel').value.trim() ? TEL_INVALIDE : TEL_MANQUANT);
    if (!tel) return false;
    if (tel === telPropre(session.member.telephone)) return true;
    // Un numéro par proche dans la famille (Tanguy, 13/11) : déjà celui d'un autre proche → refusé, rien n'est écrit.
    const pris = await telPrisPar(tel);
    if (pris) { showError($('my-tel-error'), telDouble(pris)); return false; }
    await updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { telephone: tel });
    session.member.telephone = tel;
    renderTuileTelephone();
    renderContact();
    rememberTel(tel);
    await bumpFamilyRev();
    renderTel();
    toast('Numéro enregistré');
    return true;
  },
};

// Je suis une femme / un homme (Profil) : members/{uid}.genre, pour la voix qui lit mes messages sur la tablette.
const GENRES = { femme: 'Une femme', homme: 'Un homme' };
const renderGenre = () => { $('my-genre-value').textContent = GENRES[session.member.genre] || 'Non précisé'; }; lierRenderGenre(renderGenre);

SETTINGS['my-genre-card'] = {
  fill() {
    document.querySelectorAll('input[name="my-genre"]').forEach((r) => { r.checked = r.value === session.member.genre; });
  },
  async save() {
    const genre = document.querySelector('input[name="my-genre"]:checked')?.value;
    if (!genre) return false;
    if (genre === session.member.genre) return true;
    await updateDoc(doc(db, 'families', session.fid, 'members', session.uid), { genre });
    bumpFamilyRev();
    session.member.genre = genre;
    rememberGenre(genre);
    renderGenre();
    toast('Enregistré');
    return true;
  },
};

// Mise en veille : families/{fid}.veille = { active, de, a } en heures, plus deMin / aMin (30) pour les demi-heures
// (absents = pile). Par défaut, l'écran s'éteint de 23 h à 5 h (Tanguy, 17/11 ; avant : 21 h à 6 h 30). Le coucher (De) se choisit le soir, de 19 h à
// 23 h 30, et le réveil (à) le matin, de 5 h à 10 h, par demi-heure (Tanguy, 17/11 : de 0 h 30 à 23 h 30 pour les
// deux n'avait pas de sens ; une famille réglée de 21 h à 20 h 30 laissait la tablette en nuit 23 h 30 sur 24).
// firestore.rules refuse toute autre valeur.
const VEILLE_DEFAUT = { active: true, de: 23, a: 5 };
const heureVeille = (h, m) => (m ? `${h} h ${m}` : `${h} h`);
const HEURES_COUCHER = { de: 19 * 60, a: 23 * 60 + 30 };
const HEURES_REVEIL = { de: 5 * 60, a: 10 * 60 };
const optionsHeures = ({ de, a }) => {
  const options = [];
  for (let m = de; m <= a; m += 30) options.push(`<option value="${Math.floor(m / 60)}:${m % 60}">${heureVeille(Math.floor(m / 60), m % 60)}</option>`);
  return options.join('');
};
const OPTIONS_COUCHER = optionsHeures(HEURES_COUCHER); lierOPTIONS_COUCHER(OPTIONS_COUCHER);
const OPTIONS_REVEIL = optionsHeures(HEURES_REVEIL); lierOPTIONS_REVEIL(OPTIONS_REVEIL);
// Une heure gardée hors des bornes (réglée avant, par exemple 0 h 30 ou 20 h 30) est simplement bornée, comme sur la
// tablette (Veille.java bornerDebut / bornerFin) et au serveur (veilleSure) : 0 h 30 → 19 h pour le coucher ;
// 20 h 30 ou 12 h → 10 h pour le réveil. Une heure illisible : celle par défaut. En minutes.
function heureSure(h, m, bornes, defaut) {
  if (!Number.isInteger(h) || h < 0 || h > 23) return defaut;
  return Math.min(bornes.a, Math.max(bornes.de, h * 60 + (m === 30 ? 30 : 0)));
}
// La veille gardée, ramenée dans les bornes : { veille (forme de la base), corrigee (elle était hors bornes) }.
function veilleSure(v) {
  const brute = v && typeof v === 'object' ? v : VEILLE_DEFAUT;
  const de = heureSure(brute.de, brute.deMin, HEURES_COUCHER, VEILLE_DEFAUT.de * 60);
  const a = heureSure(brute.a, brute.aMin, HEURES_REVEIL, VEILLE_DEFAUT.a * 60);
  const veille = { active: brute.active !== false, de: Math.floor(de / 60), a: Math.floor(a / 60) };
  if (de % 60) veille.deMin = 30;
  if (a % 60) veille.aMin = 30;
  const corrigee = !!v && (veille.active !== v.active || veille.de !== v.de || veille.a !== v.a
    || (veille.deMin || 0) !== (v.deMin || 0) || (veille.aMin || 0) !== (v.aMin || 0)
    || Object.keys(v).some((k) => !['active', 'de', 'a', 'deMin', 'aMin'].includes(k)));
  return { veille, corrigee };
}
const veilleActuelle = () => veilleSure(session.family.veille).veille; lierVeilleActuelle(veilleActuelle);
const valeurHeure = (h, m) => `${h}:${m === 30 ? 30 : 0}`; lierValeurHeure(valeurHeure);
// Deux listes De / à -> { active, de, a, deMin?, aMin? } (rien pour une heure pile, comme avant).
function veilleChoisie(active, selDe, selA) {
  const [de, deMin] = selDe.value.split(':').map(Number);
  const [a, aMin] = selA.value.split(':').map(Number);
  const veille = { active, de, a };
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
  if (!v || v.active === false) return false;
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
  $('sleep-value').textContent = v.active === false ? "L'écran reste allumé la nuit"
    : `Écran éteint de ${heureVeille(v.de, v.deMin)} à ${heureVeille(v.a, v.aMin)}`;
  corrigerVeille();
}

$('sleep-from').innerHTML = OPTIONS_COUCHER;
$('sleep-to').innerHTML = OPTIONS_REVEIL;
$('sleep-on').addEventListener('change', () => { $('sleep-hours').hidden = !$('sleep-on').checked; });
SETTINGS['sleep-card'] = {
  fill() {
    const v = veilleActuelle();
    $('sleep-on').checked = v.active !== false;
    $('sleep-from').value = valeurHeure(v.de, v.deMin);
    $('sleep-to').value = valeurHeure(v.a, v.aMin);
    $('sleep-hours').hidden = !$('sleep-on').checked;
  },
  async save() {
    const veille = veilleChoisie($('sleep-on').checked, $('sleep-from'), $('sleep-to'));
    // Les heures dans le message : on relit « de 21 h à 8 h » sans chercher la ligne (tests du 21/11, Paul).
    await saveFamily({ veille }, veille.active === false ? "Enregistré : l'écran reste allumé la nuit"
      : `Enregistré : écran éteint de ${heureVeille(veille.de, veille.deMin)} à ${heureVeille(veille.a, veille.aMin)}`);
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
  $('alerte-pas-vue-value').textContent = `Alerte aux responsables après ${joursTexte(joursPasVue())}`;
}
let alertePasVueEnCours = false;
SETTINGS['alerte-pas-vue-card'] = {
  fill() {
    $('alerte-pas-vue-liste').value = String(joursPasVue());
  },
  async save() {
    // Double appui : le second envoi ne part jamais (le bouton est aussi désactivé pendant l'envoi).
    if (alertePasVueEnCours) return false;
    const choisi = Number($('alerte-pas-vue-liste').value);
    if (!Number.isInteger(choisi) || choisi < 1 || choisi > 5) return false;
    const message = `Alerte enregistrée : après ${joursTexte(choisi)}`;
    if (choisi === session.family?.alertePasVueJours) { toast(message); return true; }
    alertePasVueEnCours = true;
    try {
      await saveFamily({ alertePasVueJours: choisi }, message);
    } finally {
      alertePasVueEnCours = false;
    }
    return true;
  },
};

// Options de la tablette : families/{fid}.options = { lecture, sos, meteo, rappelsAccueil, dureeAffichage, radio { active, nom, url } }.
// dureeAffichage (Tanguy, 19/11) : minutes pendant lesquelles un envoi ou un rappel pas encore vu reste à l'écran,
// caméra allumée ; 1 à 5, 3 sans réglage (mêmes bornes dans firestore.rules, Sync.java et tablette.js).
const RADIOS = [
  { nom: 'France Inter', url: 'https://icecast.radiofrance.fr/franceinter-midfi.mp3' },
  { nom: 'franceinfo', url: 'https://icecast.radiofrance.fr/franceinfo-midfi.mp3' },
  { nom: 'ici chanson française', url: 'https://icecast.radiofrance.fr/fbchansonfrancaise-midfi.mp3' },
  { nom: 'France Musique', url: 'https://icecast.radiofrance.fr/francemusique-midfi.mp3' },
  { nom: 'FIP', url: 'https://icecast.radiofrance.fr/fip-midfi.mp3' },
  { nom: 'RTL', url: 'https://icecast.rtl.fr/rtl-1-44-128' },
  { nom: 'RTL2', url: 'https://icecast.rtl2.fr/rtl2-1-44-128' },
  { nom: 'Europe 1', url: 'https://stream.europe1.fr/europe1.mp3' },
  { nom: 'Nostalgie', url: 'https://streaming.nrjaudio.fm/oug7girb92oc' },
  { nom: 'Chérie FM', url: 'https://cdnradio.streamakaci.com/cheriefm1.mp3' },
  { nom: 'RFM', url: 'https://stream.rfm.fr/rfm.mp3' },
  { nom: 'Radio Classique', url: 'https://radioclassique.ice.infomaniak.ch/radioclassique-high.mp3' },
  { nom: 'Rire et Chansons', url: 'https://streaming.nrjaudio.fm/ou8o8xgk7oiu' },
  { nom: 'ici Paris', url: 'https://icecast.radiofrance.fr/fb1071-midfi.mp3', locale: true },
  { nom: 'ici Alsace', url: 'https://icecast.radiofrance.fr/fbalsace-midfi.mp3', locale: true },
  { nom: 'ici Armorique', url: 'https://icecast.radiofrance.fr/fbarmorique-midfi.mp3', locale: true },
  { nom: 'ici Auxerre', url: 'https://icecast.radiofrance.fr/fbauxerre-midfi.mp3', locale: true },
  { nom: 'ici Azur', url: 'https://icecast.radiofrance.fr/fbazur-midfi.mp3', locale: true },
  { nom: 'ici Béarn Bigorre', url: 'https://icecast.radiofrance.fr/fbbearn-midfi.mp3', locale: true },
  { nom: 'ici Belfort-Montbéliard', url: 'https://icecast.radiofrance.fr/fbbelfort-midfi.mp3', locale: true },
  { nom: 'ici Berry', url: 'https://icecast.radiofrance.fr/fbberry-midfi.mp3', locale: true },
  { nom: 'ici Besançon', url: 'https://icecast.radiofrance.fr/fbbesancon-midfi.mp3', locale: true },
  { nom: 'ici Bourgogne', url: 'https://icecast.radiofrance.fr/fbbourgogne-midfi.mp3', locale: true },
  { nom: 'ici Breizh Izel', url: 'https://icecast.radiofrance.fr/fbbreizizel-midfi.mp3', locale: true },
  { nom: 'ici Champagne-Ardenne', url: 'https://icecast.radiofrance.fr/fbchampagne-midfi.mp3', locale: true },
  { nom: 'ici Cotentin', url: 'https://icecast.radiofrance.fr/fbcotentin-midfi.mp3', locale: true },
  { nom: 'ici Creuse', url: 'https://icecast.radiofrance.fr/fbcreuse-midfi.mp3', locale: true },
  { nom: 'ici Drôme Ardèche', url: 'https://icecast.radiofrance.fr/fbdromeardeche-midfi.mp3', locale: true },
  { nom: 'ici Gard Lozère', url: 'https://icecast.radiofrance.fr/fbgardlozere-midfi.mp3', locale: true },
  { nom: 'ici Gascogne', url: 'https://icecast.radiofrance.fr/fbgascogne-midfi.mp3', locale: true },
  { nom: 'ici Gironde', url: 'https://icecast.radiofrance.fr/fbgironde-midfi.mp3', locale: true },
  { nom: 'ici Hérault', url: 'https://icecast.radiofrance.fr/fbherault-midfi.mp3', locale: true },
  { nom: 'ici Isère', url: 'https://icecast.radiofrance.fr/fbisere-midfi.mp3', locale: true },
  { nom: 'ici La Rochelle', url: 'https://icecast.radiofrance.fr/fblarochelle-midfi.mp3', locale: true },
  { nom: 'ici Limousin', url: 'https://icecast.radiofrance.fr/fblimousin-midfi.mp3', locale: true },
  { nom: 'ici Loire Océan', url: 'https://icecast.radiofrance.fr/fbloireocean-midfi.mp3', locale: true },
  { nom: 'ici Lorraine Nord', url: 'https://icecast.radiofrance.fr/fblorrainenord-midfi.mp3', locale: true },
  { nom: 'ici Maine', url: 'https://icecast.radiofrance.fr/fbmaine-midfi.mp3', locale: true },
  { nom: 'ici Mayenne', url: 'https://icecast.radiofrance.fr/fbmayenne-midfi.mp3', locale: true },
  { nom: 'ici Nord', url: 'https://icecast.radiofrance.fr/fbnord-midfi.mp3', locale: true },
  { nom: 'ici Normandie (Caen)', url: 'https://icecast.radiofrance.fr/fbbassenormandie-midfi.mp3', locale: true },
  { nom: 'ici Normandie (Rouen)', url: 'https://icecast.radiofrance.fr/fbhautenormandie-midfi.mp3', locale: true },
  { nom: 'ici Orléans', url: 'https://icecast.radiofrance.fr/fborleans-midfi.mp3', locale: true },
  { nom: 'ici Pays Basque', url: 'https://icecast.radiofrance.fr/fbpaysbasque-midfi.mp3', locale: true },
  { nom: "ici Pays d'Auvergne", url: 'https://icecast.radiofrance.fr/fbpaysdauvergne-midfi.mp3', locale: true },
  { nom: 'ici Pays de Savoie', url: 'https://icecast.radiofrance.fr/fbpaysdesavoie-midfi.mp3', locale: true },
  { nom: 'ici Périgord', url: 'https://icecast.radiofrance.fr/fbperigord-midfi.mp3', locale: true },
  { nom: 'ici Picardie', url: 'https://icecast.radiofrance.fr/fbpicardie-midfi.mp3', locale: true },
  { nom: 'ici Poitou', url: 'https://icecast.radiofrance.fr/fbpoitou-midfi.mp3', locale: true },
  { nom: 'ici Provence', url: 'https://icecast.radiofrance.fr/fbprovence-midfi.mp3', locale: true },
  { nom: 'ici Roussillon', url: 'https://icecast.radiofrance.fr/fbroussillon-midfi.mp3', locale: true },
  { nom: 'ici Sud Lorraine', url: 'https://icecast.radiofrance.fr/fbsudlorraine-midfi.mp3', locale: true },
  { nom: 'ici Toulouse', url: 'https://icecast.radiofrance.fr/fbtoulouse-midfi.mp3', locale: true },
  { nom: 'ici Touraine', url: 'https://icecast.radiofrance.fr/fbtouraine-midfi.mp3', locale: true },
  { nom: 'ici Vaucluse', url: 'https://icecast.radiofrance.fr/fbvaucluse-midfi.mp3', locale: true },
]; lierRADIOS(RADIOS);

(function remplirRadios() {
  const nat = document.createElement('optgroup');
  nat.label = 'Nationales';
  const loc = document.createElement('optgroup');
  loc.label = 'Locales (ex-France Bleu)';
  RADIOS.forEach((r, i) => (r.locale ? loc : nat).append(new Option(r.nom, String(i))));
  $('opt-radio-station').append(nat, loc);
}());

const optionsActuelles = () => session.family.options || {};
const DUREE_AFFICHAGE_DEFAUT = 5; // Tanguy, 27/11 (avant : 3)
function dureeAffichage(options) {
  const m = Math.round(Number(options?.dureeAffichage));
  return m >= 1 && m <= 5 ? m : DUREE_AFFICHAGE_DEFAUT;
}
// Ancienne option des messages vocaux (supprimés) : plus jamais réécrite.
function sansVocal(options) {
  const { reponseVocale, ...reste } = options || {};
  return reste;
}

// Les anciennes « Options de la tablette » (une seule carte, six réglages sans rapport) sont rangées par sujet
// (Tanguy, 20/11) : lecture à voix haute avec le son, durée d'un envoi avec l'écran, météo, prochain rappel et radio
// avec l'accueil de la tablette, SOS avec son ordre d'appel. Tout reste écrit dans families/{fid}.options.
function renderOptions() {
  const o = optionsActuelles();
  const admin = amFamilyAdmin();
  $('duree-card').hidden = !admin;
  renderRadioCarte();
  const m = dureeAffichage(o);
  $('duree-value').textContent = `${m} minute${m > 1 ? 's' : ''}`;
  $('radio-value').textContent = o.radio?.active ? (o.radio.nom || 'Activée') : 'Désactivée';
  // Interrupteurs à effet immédiat : ils suivent la base, sauf pendant leur propre envoi.
  for (const [id, on] of [['opt-lecture', o.lecture !== false], ['opt-rappels-accueil', o.rappelsAccueil !== false]]) {
    if (!$(id).disabled) $(id).checked = on;
  }
}
// Radio seulement en Wi-Fi (Tanguy, 23/11) : la tablette ne la joue jamais sur la carte SIM (forfait de 1 Go). Le
// réglage est caché tant que la tablette n'a pas de Wi-Fi, et revient dès qu'elle en a un. Une radio déjà activée
// reste visible (Wi-Fi coupé un moment) : on peut toujours l'enlever.
function renderRadioCarte() {
  $('radio-card').hidden = !amFamilyAdmin() || !(wifiCourant() || optionsActuelles().radio?.active);
}
const saveOptions = (patch, message) => saveFamily({ options: { ...sansVocal(optionsActuelles()), ...patch } }, message);
// Lecture à voix haute, prochain rappel : un toucher, c'est envoyé (comme « Notifications » dans Mon profil).
// Pendant l'envoi l'interrupteur ne répond plus (double appui) ; en cas d'échec il revient à sa place.
for (const [id, champ, oui, non] of [
  ['opt-lecture', 'lecture', 'Lecture à voix haute activée', 'Lecture à voix haute coupée'],
  ['opt-rappels-accueil', 'rappelsAccueil', 'Prochain rappel affiché sur l\'accueil', 'Prochain rappel enlevé de l\'accueil'],
]) {
  $(id).addEventListener('change', async () => {
    const el = $(id);
    const on = el.checked;
    el.disabled = true;
    try {
      await saveOptions({ [champ]: on }, on ? oui : non);
    } catch (err) {
      console.error(err);
      el.checked = !on;
      notice("Le réglage n'a pas pu être enregistré. Vérifiez la connexion.");
    } finally {
      el.disabled = false;
    }
  });
}

$('opt-radio').addEventListener('change', () => { $('opt-radio-wrap').hidden = !$('opt-radio').checked; });

// Écouter la station choisie ici, sur le téléphone, pour vérifier qu'elle marche.
let ecouteRadio = null;
function arreterEcoute() {
  ecouteRadio?.pause();
  ecouteRadio = null;
  $('opt-radio-test').textContent = 'Écouter ici';
}
$('opt-radio-test').addEventListener('click', () => {
  if (ecouteRadio) { arreterEcoute(); return; }
  const r = RADIOS[Number($('opt-radio-station').value)] || RADIOS[0];
  ecouteRadio = new Audio(r.url);
  $('opt-radio-test').textContent = 'Chargement…';
  ecouteRadio.addEventListener('playing', () => { $('opt-radio-test').textContent = 'Arrêter'; });
  ecouteRadio.play().catch(() => { arreterEcoute(); notice(`${r.nom} ne répond pas pour le moment.`); });
});
$('opt-radio-station').addEventListener('change', () => { if (ecouteRadio) arreterEcoute(); });
document.querySelectorAll('#radio-card .setting-cancel, #form-radio').forEach((el) => el.addEventListener(el.tagName === 'FORM' ? 'submit' : 'click', arreterEcoute));
SETTINGS['radio-card'] = {
  fill() {
    const o = optionsActuelles();
    $('opt-radio').checked = !!o.radio?.active;
    const i = RADIOS.findIndex((r) => r.url === o.radio?.url);
    $('opt-radio-station').value = String(i >= 0 ? i : 0);
    $('opt-radio-wrap').hidden = !$('opt-radio').checked;
  },
  async save() {
    const r = RADIOS[Number($('opt-radio-station').value)] || RADIOS[0];
    const o = optionsActuelles();
    const active = $('opt-radio').checked;
    await saveOptions({ radio: { ...(o.radio || {}), active, nom: r.nom, url: r.url } }, active ? 'Radio envoyée à la tablette' : 'Radio enlevée de la tablette');
    return true;
  },
};
SETTINGS['duree-card'] = {
  fill() { $('opt-duree-affichage').value = String(dureeAffichage(optionsActuelles())); },
  async save() {
    await saveOptions({ dureeAffichage: dureeAffichage({ dureeAffichage: $('opt-duree-affichage').value }) }, 'Durée envoyée à la tablette');
    return true;
  },
};

// Ordre d'appel du SOS (Tanguy, 18/11) : families/{fid}.sosOrdre = [uid…], choisi par un responsable dans Réglages.
// La tablette (tablette.js, startSosTelephone) envoie un SMS à tous puis appelle un par un les proches qui ont un
// portable enregistré. Par défaut : les responsables d'abord, puis l'ordre de « Qui voulez-vous appeler ? » (ceux mis
// en tête, le créateur, puis les prénoms par ordre alphabétique : Sync.trierProches). Un proche absent de sosOrdre
// (arrivé après, numéro ajouté après) est appelé après ceux de la liste, dans l'ordre par défaut. Rien d'enregistré
// (« Revenir à l'ordre par défaut ») : le champ est effacé. firestore.rules (sosOrdreOk) borne la liste.
const SOS_ORDRE_PAUSE_MS = 450; // après un ↑/↓, les flèches ignorent un 2e appui (double appui, doigt qui insiste)
const alphaFr = new Intl.Collator('fr', { sensitivity: 'base' });
const enTeteMs = (m) => (m.enTete && typeof m.enTete.toMillis === 'function' ? m.enTete.toMillis() : 0);
const estResponsable = (uid) => !!session?.family && (session.family.createdBy === uid || (session.family.admins || []).includes(uid)); lierEstResponsable(estResponsable);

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
  // Une seule ligne : « Activé · Julie, Anne, Thomas » (l'ordre d'appel). Au-delà des 5 premiers, appelés par la
  // tablette (SOS_APPELS_MAX, Tanguy, 27/11), les suivants ne reçoivent que le SMS : « SMS seulement : … ».
  const nomDe = (m) => m.name || 'Proche';
  const etat = document.createElement('p');
  etat.className = 'sos-etat';
  // Une seule liste (Tanguy, 30/11) : l'ordre sert à « Appeler » même quand le SOS est coupé.
  etat.textContent = actif ? `SOS activé · ${proches.slice(0, SOS_APPELS_MAX).map(nomDe).join(', ')}`
    + (proches.length > SOS_APPELS_MAX ? ` · SMS seulement : ${proches.slice(SOS_APPELS_MAX).map(nomDe).join(', ')}` : '')
    : `SOS désactivé · ${proches.map(nomDe).join(', ')}`;
  val.replaceChildren(etat);
}

// La tablette appelle les 5 premiers de l'ordre ; tout le monde reçoit le SMS (Tanguy, 27/11 ; tablette.js SOS_APPELS_MAX).
const SOS_APPELS_MAX = 5;
let sosOrdreEdit = []; // uids dans l'ordre affiché pendant la modification
let sosOrdreDefautDemande = false;
let sosOrdreTouche = false; // une flèche a été touchée depuis l'ouverture
let sosOrdreDernierAppui = 0;
let sosOrdreBouge = null; // uid du proche qui vient de changer de place (mis en valeur)

const FLECHE = (haut) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${haut ? 'M12 19V5M5 12l7-7 7 7' : 'M12 5v14M5 12l7 7 7-7'}"/></svg>`;

function dessinerSosOrdre(focus) {
  const parUid = new Map(prochesAppelables().map((m) => [m.id, m]));
  sosOrdreEdit = sosOrdreEdit.filter((uid) => parUid.has(uid));
  const liste = $('sos-ordre-liste');
  const glisser = glisserDebut(liste);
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
    if (i >= SOS_APPELS_MAX) {
      const sms = document.createElement('span');
      sms.className = 'sos-ordre-sms';
      sms.textContent = 'SMS seulement';
      nom.append(sms);
    }
    const fleches = document.createElement('span');
    fleches.className = 'sos-ordre-fleches';
    for (const [sens, haut] of [[-1, true], [1, false]]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `sos-ordre-btn ${haut ? 'monter' : 'descendre'}`;
      b.innerHTML = FLECHE(haut);
      b.setAttribute('aria-label', `${haut ? 'Monter' : 'Descendre'} ${m.name || 'ce proche'}`);
      b.disabled = haut ? i === 0 : i === sosOrdreEdit.length - 1;
      b.addEventListener('click', () => deplacerSos(uid, sens));
      fleches.append(b);
    }
    li.append(rang, tete, nom, fleches);
    return li;
  }));
  glisser();
  if (focus) liste.querySelector(`li[data-uid="${CSS.escape(focus.uid)}"] .${focus.haut ? 'monter' : 'descendre'}:not(:disabled)`)?.focus({ preventScroll: true });
}

function deplacerSos(uid, sens) {
  // Double appui : la ligne a déjà bougé, le 2e appui tomberait sur le proche d'à côté. Ignoré.
  if (Date.now() - sosOrdreDernierAppui < SOS_ORDRE_PAUSE_MS) return;
  const i = sosOrdreEdit.indexOf(uid);
  const j = i + sens;
  if (i < 0 || j < 0 || j >= sosOrdreEdit.length) return;
  sosOrdreDernierAppui = Date.now();
  [sosOrdreEdit[i], sosOrdreEdit[j]] = [sosOrdreEdit[j], sosOrdreEdit[i]];
  sosOrdreDefautDemande = false;
  sosOrdreTouche = true;
  sosOrdreBouge = uid;
  dessinerSosOrdre({ uid, haut: sens < 0 });
  const m = allMembers.find((x) => x.id === uid);
  $('sos-ordre-annonce').textContent = `${m?.name || 'Ce proche'} passe en n° ${j + 1} (pas encore enregistré).`;
}

$('sos-ordre-defaut').addEventListener('click', () => {
  sosOrdreEdit = ordreSosDefaut(prochesAppelables()).map((m) => m.id);
  sosOrdreDefautDemande = true;
  sosOrdreBouge = null;
  dessinerSosOrdre();
  $('sos-ordre-annonce').textContent = 'Ordre par défaut remis (pas encore enregistré).';
});

SETTINGS['sos-ordre-card'] = {
  fill() {
    const proches = prochesAppelables();
    $('opt-sos').checked = !!optionsActuelles().sos;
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
    dessinerSosOrdre();
  },
  async save() {
    // Le bouton SOS et l'ordre d'appel partent ensemble. L'ordre n'est écrit que s'il a été touché : ouvrir la
    // ligne pour couper ou remettre le bouton ne fige pas l'ordre par défaut.
    const sos = $('opt-sos').checked;
    const data = {};
    if (sos !== !!optionsActuelles().sos) data.options = { ...sansVocal(optionsActuelles()), sos };
    if (sosOrdreDefautDemande) data.sosOrdre = deleteField();
    else if (sosOrdreTouche) data.sosOrdre = [...sosOrdreEdit];
    if (!Object.keys(data).length) return true;
    await saveFamily(data, data.options && !('sosOrdre' in data)
      ? (sos ? 'SOS famille activé sur la tablette' : 'SOS famille enlevé de la tablette')
      : sosOrdreDefautDemande ? 'Ordre par défaut envoyé à la tablette' : 'Ordre d\'appel envoyé à la tablette');
    return true;
  },
};

// Volumes : families/{fid}.volume (vidéos, messages lus, radio), volumeSonnerie (appels qui arrivent)
// et volumeAppel (voix du proche en visio et au téléphone, au plus fort si absent), de 10 à 100.
const volumeActuel = () => (Number.isInteger(session.family.volume) ? session.family.volume : 80); lierVolumeActuel(volumeActuel);
const sonnerieActuelle = () => (Number.isInteger(session.family.volumeSonnerie) ? session.family.volumeSonnerie : 100); lierSonnerieActuelle(sonnerieActuelle);
const appelActuel = () => (Number.isInteger(session.family.volumeAppel) ? session.family.volumeAppel : 100); lierAppelActuel(appelActuel);

function renderVolume() {
  $('volume-text').textContent = `Sonnerie ${sonnerieActuelle()} · Vidéos ${volumeActuel()} · Appels ${appelActuel()}`;
}

function syncVolumes() {
  $('volume-sonnerie-val').textContent = `${$('volume-sonnerie').value} %`;
  $('volume-value').textContent = `${$('volume').value} %`;
  $('volume-appel-val').textContent = `${$('volume-appel').value} %`;
}

// Écouter : la tablette sonne ou parle au niveau de la barre (commande « son »), puis reprend d'elle-même
// le niveau enregistré si on n'enregistre pas. Envoyée à chaque compte de la tablette : seul celui des
// appels l'écoute. Seulement sur « Écouter » (Tanguy, 19/11) : glisser une barre ne fait plus rien sonner,
// et la tablette coupe le son d'avant (un seul son à la fois). « appel » : une phrase au volume des appels ;
// une tablette d'avant la dit au même niveau, comme « voix ».
const ESSAIS = {
  sonnerie: { barre: 'volume-sonnerie', mot: 'Écoutez la tablette : elle sonne.' },
  voix: { barre: 'volume', mot: 'Écoutez la tablette : elle parle.' },
  appel: { barre: 'volume-appel', mot: 'Écoutez la tablette : elle parle comme pendant un appel.' },
};
const ESSAI_MS = 3000; // le temps du son : un deuxième appui ne renvoie rien
async function ecouterVolume(quoi) {
  if (!tabletMembers.length) { toast('Aucune tablette dans la famille pour le moment.'); return; }
  const volume = Number($(ESSAIS[quoi].barre).value);
  const data = {
    type: 'son', quoi, volume, createdBy: session.uid, createdAt: serverTimestamp(), state: 'pending',
  };
  if (quoi !== 'sonnerie') data.parle = `Bonjour ${session.family.name}, c'est ${session.member.name}. Vous m'entendez bien ?`.slice(0, 200);
  toast(ESSAIS[quoi].mot);
  try {
    await Promise.all(tabletMembers.map((t) => setDoc(doc(collection(db, 'families', session.fid, 'commands')), { ...data, target: t.id })));
  } catch (err) {
    console.error(err);
    toast('La tablette n\'a pas pu être prévenue. Vérifiez la connexion internet.');
  }
}
$('volume-sonnerie').addEventListener('input', syncVolumes);
$('volume').addEventListener('input', syncVolumes);
$('volume-appel').addEventListener('input', syncVolumes);
// Un appui = une demande : le bouton passe tout de suite à « Écoute… » (plein indigo) le temps du son,
// et les appuis suivants pendant ce temps ne renvoient rien.
document.querySelectorAll('.volume-essai').forEach((b) => b.addEventListener('click', () => {
  if (b.classList.contains('en-cours')) return;
  b.classList.add('en-cours');
  b.setAttribute('aria-busy', 'true');
  const libelle = b.querySelector('span');
  libelle.textContent = 'Écoute…';
  setTimeout(() => { b.classList.remove('en-cours'); b.removeAttribute('aria-busy'); libelle.textContent = 'Écouter'; }, ESSAI_MS);
  return ecouterVolume(b.dataset.essai);
}));
SETTINGS['volume-card'] = {
  fill() {
    $('volume').value = String(volumeActuel());
    $('volume-sonnerie').value = String(sonnerieActuelle());
    $('volume-appel').value = String(appelActuel());
    syncVolumes();
  },
  async save() {
    await saveFamily({ volume: Number($('volume').value), volumeSonnerie: Number($('volume-sonnerie').value), volumeAppel: Number($('volume-appel').value) }, 'Volumes enregistrés');
    return true;
  },
};

// Sonneries (Tanguy, 23/11) : families/{fid}.sonAppel (appel qui arrive) et sonArrivee (photo, message ou rappel
// qui arrive), choisis par un responsable parmi trois sons embarqués dans la tablette. Rien à régler sur la
// tablette elle-même. Absent = le son d'avant (sonnerie de la tablette, ding-dong de Papote). « Écouter » joue le
// son essayé sur la tablette, au volume de la barre qui va avec (Sonnerie, ou Vidéos et messages lus).
const SONS = {
  appel: [
    { id: 'tablette', nom: 'Sonnerie de la tablette', aide: 'Le son d\'origine' },
    { id: 'autrefois', nom: 'Téléphone d\'autrefois', aide: 'Sonnerie à cloches, comme avant' },
    { id: 'horloge', nom: 'Carillon d\'horloge', aide: 'Quatre notes de cloche' },
  ],
  arrivee: [
    { id: 'dingdong', nom: 'Ding-dong', aide: 'Le son d\'origine' },
    { id: 'cloche', nom: 'Cloche', aide: 'Deux coups, plus graves' },
    { id: 'sonnette', nom: 'Sonnette', aide: 'Comme une sonnette de porte' },
  ],
};
const sonChoisi = (quoi) => {
  const v = session.family?.[quoi === 'appel' ? 'sonAppel' : 'sonArrivee'];
  return SONS[quoi].some((x) => x.id === v) ? v : SONS[quoi][0].id;
};
const nomSon = (quoi, id) => SONS[quoi].find((x) => x.id === id)?.nom || SONS[quoi][0].nom;
function renderSons() {
  $('sons-value').textContent = `Appel : ${nomSon('appel', sonChoisi('appel'))} · Envois : ${nomSon('arrivee', sonChoisi('arrivee'))}`;
}
async function ecouterSon(quoi, son) {
  if (!tabletMembers.length) { toast('Aucune tablette dans la famille pour le moment.'); return; }
  const volume = quoi === 'appel' ? sonnerieActuelle() : volumeActuel();
  const data = {
    type: 'son', quoi: quoi === 'appel' ? 'sonnerie' : 'arrivee', son, volume,
    createdBy: session.uid, createdAt: serverTimestamp(), state: 'pending',
  };
  toast('Écoutez la tablette : elle sonne.');
  try {
    await Promise.all(tabletMembers.map((t) => setDoc(doc(collection(db, 'families', session.fid, 'commands')), { ...data, target: t.id })));
  } catch (err) {
    console.error(err);
    toast('La tablette n\'a pas pu être prévenue. Vérifiez la connexion internet.');
  }
}
for (const quoi of ['appel', 'arrivee']) {
  $(`sons-${quoi}`).replaceChildren(...SONS[quoi].map((x) => {
    const ligne = document.createElement('div');
    ligne.className = 'son-ligne';
    const label = document.createElement('label');
    label.className = 'choix-rond';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = `son-${quoi}`;
    radio.value = x.id;
    const texte = document.createElement('span');
    texte.className = 'son-texte';
    const nom = document.createElement('strong');
    nom.textContent = x.nom;
    const aide = document.createElement('span');
    aide.className = 'muted small';
    aide.textContent = x.aide;
    texte.append(nom, aide);
    label.append(radio, texte);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'setup-essai son-essai';
    b.setAttribute('aria-label', `Écouter : ${x.nom}`);
    b.innerHTML = '<svg><use href="#i-play"/></svg><span>Écouter</span>';
    // Comme les Volumes : un appui = une demande, « Écoute… » le temps du son.
    b.addEventListener('click', () => {
      if (b.classList.contains('en-cours')) return;
      b.classList.add('en-cours');
      b.setAttribute('aria-busy', 'true');
      b.querySelector('span').textContent = 'Écoute…';
      setTimeout(() => { b.classList.remove('en-cours'); b.removeAttribute('aria-busy'); b.querySelector('span').textContent = 'Écouter'; }, ESSAI_MS);
      radio.checked = true;
      return ecouterSon(quoi, x.id);
    });
    ligne.append(label, b);
    return ligne;
  }));
}
const sonCoche = (quoi) => document.querySelector(`#sons-${quoi} input:checked`)?.value || SONS[quoi][0].id;
SETTINGS['sons-card'] = {
  fill() {
    for (const quoi of ['appel', 'arrivee']) {
      const id = sonChoisi(quoi);
      document.querySelectorAll(`#sons-${quoi} input`).forEach((r) => { r.checked = r.value === id; });
    }
  },
  async save() {
    const sonAppel = sonCoche('appel');
    const sonArrivee = sonCoche('arrivee');
    if (sonAppel === sonChoisi('appel') && sonArrivee === sonChoisi('arrivee')) { toast('Sonneries enregistrées'); return true; }
    await saveFamily({ sonAppel, sonArrivee }, 'Sonneries enregistrées');
    return true;
  },
};

// Luminosité de l'écran le jour (Tanguy, 20/11) : families/{fid}.luminosite, entier de 40 à 100 (%), réglé par un
// responsable (firestore.rules). La tablette l'applique le jour et la limite à 55 % le soir ; sans réglage, elle garde
// la sienne. 70 % proposé par défaut.
const LUMINOSITE_DEFAUT = 70;
function luminositeReglee() {
  const v = session.family?.luminosite;
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(40, Math.round(v))) : null;
}
function renderLuminosite() {
  const v = luminositeReglee();
  $('luminosite-value').textContent = v == null ? 'Pas encore réglée' : `${v} % le jour`;
}
// Pas de phrase « pas encore enregistré » sous le curseur (Tanguy, 24/11 : le bouton Enregistrer est juste dessous) ;
// quitter sans enregistrer reste signalé par le petit message commun à tous les réglages.
const majLuminositeVal = () => {
  $('luminosite-val').textContent = `${Number($('luminosite').value)} %`;
};
$('luminosite').addEventListener('input', majLuminositeVal);
SETTINGS['luminosite-card'] = {
  fill() {
    $('luminosite').value = String(luminositeReglee() ?? LUMINOSITE_DEFAUT);
    majLuminositeVal();
  },
  async save() {
    const v = Number($('luminosite').value);
    if (!Number.isInteger(v) || v < 40 || v > 100) return false;
    if (v === session.family?.luminosite) { toast(`Luminosité : ${v} %`); return true; }
    await saveFamily({ luminosite: v }, `Luminosité envoyée à la tablette : ${v} %`);
    return true;
  },
};

// Ville de la météo : families/{fid}.meteoVille = { nom, lat, lon }, choisie par code postal ;
// la tablette publie la sienne sur sa fiche membre, celle de la famille l'emporte.
let communes = [];

function renderMeteo() {
  const famille = session.family.meteoVille;
  const tablette = tabletMembers.map((m) => m.meteoVille).find(Boolean);
  const ville = famille?.nom
    || (tablette?.nom ? `${tablette.nom} (choisie sur la tablette)` : 'Ville pas encore choisie');
  $('meteo-current').textContent = optionsActuelles().meteo === false ? `Enlevée de l'accueil · ${ville}` : ville;
}

async function chercherCommunes() {
  const cp = $('meteo-cp').value.trim();
  communes = [];
  $('meteo-commune-wrap').hidden = true;
  $('meteo-error').hidden = true;
  if (!/^\d{5}$/.test(cp)) return;
  try {
    const r = await fetch(`https://geo.api.gouv.fr/communes?codePostal=${cp}&fields=nom,centre,departement&format=json`);
    communes = (await r.json()).filter((c) => c.centre?.coordinates);
  } catch (err) {
    console.warn('Recherche de commune impossible', err);
    showError($('meteo-error'), 'La recherche a échoué. Vérifiez la connexion.');
    return;
  }
  if ($('meteo-cp').value.trim() !== cp) return;
  if (!communes.length) { showError($('meteo-error'), 'Aucune commune pour ce code postal.'); return; }
  // Une ligne par commune, qui passe à la ligne au besoin (une liste déroulante coupait net les noms longs,
  // « Saint-Germain-au-Mont-d'Or » : Tanguy, 17/11). Une seule commune : déjà choisie.
  $('meteo-commune').replaceChildren(...communes.map((c, i) => {
    const label = document.createElement('label');
    label.className = 'choix-rond';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'meteo-commune';
    radio.value = String(i);
    radio.checked = communes.length === 1;
    const texte = document.createElement('span');
    texte.textContent = [c.nom, cp, c.departement?.nom].filter(Boolean).join(' · ');
    label.append(radio, texte);
    return label;
  }));
  $('meteo-commune-wrap').hidden = false;
}

$('meteo-cp').addEventListener('input', () => {
  $('meteo-cp').value = $('meteo-cp').value.replace(/\D/g, '').slice(0, 5);
  chercherCommunes();
});
SETTINGS['meteo-card'] = {
  fill() {
    $('opt-meteo').checked = optionsActuelles().meteo !== false;
    $('meteo-cp').value = '';
    communes = [];
    $('meteo-commune-wrap').hidden = true;
    $('meteo-error').hidden = true;
  },
  async save() {
    const choisie = document.querySelector('#meteo-commune input:checked');
    const c = choisie ? communes[Number(choisie.value)] : null;
    const meteo = $('opt-meteo').checked;
    const bascule = meteo !== (optionsActuelles().meteo !== false);
    // Seulement l'interrupteur touché (aucun code postal tapé) : il part seul, la ville ne change pas.
    if (!c && bascule && !$('meteo-cp').value.trim()) {
      await saveOptions({ meteo }, meteo ? 'Météo affichée sur l\'accueil' : 'Météo enlevée de l\'accueil');
      return true;
    }
    if (!c) { showError($('meteo-error'), communes.length ? 'Touchez la commune de la tablette dans la liste.' : 'Tapez le code postal puis choisissez la commune.'); return false; }
    const [lon, lat] = c.centre.coordinates;
    const data = { meteoVille: { nom: c.nom.slice(0, 80), lat, lon } };
    if (bascule) data.options = { ...sansVocal(optionsActuelles()), meteo };
    await saveFamily(data, 'Ville envoyée à la tablette');
    return true;
  },
};


export {
  openSetting, nomRefuse, renderTel, renderGenre, renderSleep, joursPasVue, joursTexte, renderAlertePasVue,
  renderOptions, renderSosOrdre, renderVolume, renderSons, renderLuminosite, renderMeteo,
};
