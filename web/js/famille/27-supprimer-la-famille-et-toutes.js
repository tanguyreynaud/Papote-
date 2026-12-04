// famille.js, chapitre 27 : Supprimer la famille et toutes ses données
import { db, doc, onSnapshot } from '../firebase.js';
import { deOuD } from '../ui.js';
import { nommerFamillePreparee } from '../abonnement.js';
import { $ } from './00-debut.js';
import { showError, toast } from './01-invitations-de-l-accueil-une.js';
import { accueilPremiereFois } from './03-navigation-l-accueil-et-une.js';
import { majReglagesChoix, amOwner, amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { renderSettings } from './16-reglages.js';
import { sosSuivre, allMembers, renderTabletOwnerNote, renderMembers } from './19-sos-suivi-en-direct-un.js';
import { CHANGE_CODE_READY, watchInvitations } from './20-famille-nom-de-la-personne.js';
import { renderAbonnement } from './24-fin-de-contrat-annulation-de.js';
import { renderRemote } from './25-tablette-a-distance-responsables.js';
import {
  nomRefuse, renderGenre, renderSleep, renderAlertePasVue, renderOptions, renderSosOrdre, renderVolume, renderSons,
  renderLuminosite, renderMeteo,
} from './26-reglages-chaque-valeur-s-affiche.js';
import { renderFamilySwitch, lierRenderPreparee } from './liens.js';
import {
  session, stopInvitations, nomAttendu, fixerNomAttendu, stopFamily, fixerStopFamily, tabletMembers, myFamilies,
} from './etat.js';

lierRenderPreparee(renderPreparee);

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

function applyFamily() {
  renderAbonnement();
  renderRemote();
  const admin = amFamilyAdmin();
  // Réglages : pour tout le monde ; seuls les responsables y voient la famille à gérer,
  // et les responsables les réglages de la tablette.
  $('tile-settings').hidden = false;
  renderTabletOwnerNote();
  // Un responsable ne quitte pas sa famille (il pourrait ne plus jamais revenir).
  $('btn-leave').hidden = admin;
  $('my-name-value').textContent = session.member.name;
  renderGenre();
  $('sleep-card').hidden = !amFamilyAdmin();
  renderSleep();
  $('alerte-pas-vue-card').hidden = !amFamilyAdmin();
  renderAlertePasVue();
  $('volume-card').hidden = !amFamilyAdmin();
  renderVolume();
  $('sons-card').hidden = !amFamilyAdmin();
  renderSons();
  $('luminosite-card').hidden = !amFamilyAdmin();
  renderLuminosite();
  renderOptions();
  majReglagesChoix();
  renderSosOrdre();
  $('meteo-card').hidden = !amFamilyAdmin();
  renderMeteo();
  $('delete-family-info').hidden = !amOwner();
  $('invite-email-card').hidden = !admin;
  $('btn-new-code').hidden = !admin || !CHANGE_CODE_READY;
  if (admin && !stopInvitations) watchInvitations();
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
  document.querySelectorAll('.grand-name').forEach((el) => { el.textContent = name; });
  $('message-text').placeholder = `Écrire à ${name}…`;
  $('family-name-card').hidden = !amFamilyAdmin();
  $('family-name-value').textContent = sansNom ? 'Pas encore choisi' : name;
  if (allMembers.length) renderMembers(allMembers);
  renderPreparee();
  sosSuivre(); // « Je m'en occupe » d'un autre proche (sosPris) : la fenêtre SOS ouverte le dit tout de suite
}

// Famille préparée dès la commande (functions/famille-preparee.js) : le nom à donner, puis « tablette en route »
// tant qu'elle n'est pas entrée dans la famille.
function renderPreparee() {
  const fam = session?.family || {};
  if (fam.nomAChoisir) fixerNomAttendu(true);
  else if (nomAttendu && session) {
    fixerNomAttendu(false);
    if (!$('view-home').hidden) setTimeout(accueilPremiereFois, 0);
  }
  const nomADonner = !!fam.nomAChoisir && amFamilyAdmin();
  if ($('nom-prepare').hidden && nomADonner) $('nom-prepare-error').hidden = true;
  $('nom-prepare').hidden = !nomADonner;
  $('tablette-en-route').hidden = nomADonner || !fam.installation?.preparee || tabletMembers.length > 0;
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
  try {
    await nommerFamillePreparee(session.fid, nom);
    toast('Nom enregistré');
  } catch (err) {
    console.error(err);
    showError($('nom-prepare-error'), 'L\'enregistrement a échoué. Vérifiez la connexion internet et réessayez.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Enregistrer';
  }
});

function watchFamily() {
  stopFamily?.();
  fixerStopFamily(onSnapshot(doc(db, 'families', session.fid), (snap) => {
    if (!snap.exists()) return;
    // Le document tel qu'il est : un champ effacé par le serveur disparaît aussi ici (nomAChoisir effacé quand le
    // nom de la famille préparée est donné ; gardé par une fusion, « Comment appelez-vous la personne ? » restait).
    session.family = snap.data();
    applyFamily();
  }, (err) => {
    // Retiré de la famille : la lecture est refusée, l'écoute des membres s'occupe de la sortie.
    if (err?.code === 'permission-denied') console.warn('Famille illisible', err);
    else console.error('Famille illisible', err);
  }));
}


export { applyFamily, watchFamily };
