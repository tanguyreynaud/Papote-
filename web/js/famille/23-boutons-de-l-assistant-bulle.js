// famille.js, chapitre 23 : Boutons de l'assistant (bulle chat-support.js) : window.papoteAller(nom)
import { toDate } from '../firebase.js';
import { askConfirm, notice, avantDePartir } from '../ui.js';
import {
  FORMULES, ouvrirPortail, payer, inciterSepa, passerAuSepa, rattacherCommande, resilier, annulerResiliation,
} from '../abonnement.js';
import { filmerOuvert, fermerFilmer } from '../filmer.js';
import { $ } from './00-debut.js';
import { badgeDu, show, showError, toast } from './01-invitations-de-l-accueil-une.js';
import { openPage, goHome, sansAbonnement } from './03-navigation-l-accueil-et-une.js';
import {
  majReglagesChoix, montrerPanneauDe, niveau, empiler, VUES_PARCOURS, amFamilyAdmin,
} from './04-besoin-d-aide-l-assistant.js';
import { closeViewer } from './06-visionneuse.js';
import { closeSheets } from './10-ajouter-une-photo-ou-une.js';
import { avec1er, dateLongue, messageServeur, withAboError, ouvrirAbonnement } from './22-abonnement.js';
import { lierCarteReglages } from './liens.js';
import { session, fixerPage, stopPage, fixerStopPage, fixerReglagesPanneau } from './etat.js';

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
}; lierCarteReglages(carteReglages);
const ALLER_PAGE = (nom, apres) => ({ etat: { page: nom, onglet: false }, montrer: () => openPage(nom, false), apres });
const ALLER_ONGLET = (vue, carte) => ({
  etat: carte ? { vue, carte } : { vue },
  montrer: () => { stopPage?.(); fixerStopPage(null); fixerPage(null); show(`view-${vue}`); },
  apres: carte ? () => $(carte).scrollIntoView({ block: 'start' }) : null,
});
const ECRANS_ALLER = {
  depanner: ALLER_PAGE('settings', carteReglages('remote-card')),
  wifi: ALLER_PAGE('settings', carteReglages('wifi-card')),
  membres: ALLER_PAGE('settings', () => { fixerReglagesPanneau('famille'); majReglagesChoix('view-settings'); (!$('requests-card').hidden ? $('requests-card') : $('members').closest('.card')).scrollIntoView({ block: 'start' }); }),
  volumes: ALLER_PAGE('settings', carteReglages('volume-card')),
  nuit: ALLER_PAGE('settings', carteReglages('sleep-card')),
  options: ALLER_PAGE('settings', carteReglages('group-tablet')),
  inviter: ALLER_PAGE('invite'),
  abonnement: ALLER_ONGLET('profile', 'abo-card'),
  profil: ALLER_ONGLET('profile'),
  notifications: ALLER_ONGLET('notifs'),
  photos: ALLER_PAGE('photos'),
  messages: ALLER_PAGE('messages'),
  agenda: ALLER_PAGE('agenda'),
};
let allerEnAttente = null; // écran à empiler quand le retour à l'accueil sera fini

function papoteAller(nom) {
  if (typeof nom !== 'string' || !Object.hasOwn(ECRANS_ALLER, nom)) return false;
  const ecran = ECRANS_ALLER[nom];
  if (!session?.family || sansAbonnement() || !$('view-sans-abo').hidden) return false;
  if (!$('call').hidden || !$('incoming').hidden || document.querySelector('.guide-back')) return false;
  // Pas encore connecté, accueil pas prêt, question ouverte (Se déconnecter ?…) : false. La bulle qui reprend une
  // conversation venue du site (#chat=…) rappelle chaque seconde : l'écran s'ouvre dès que l'accueil est là.
  if (!$('loading').hidden || VUES_PARCOURS.some((v) => !$(v).hidden)) return false;
  if (document.querySelector('.dialog-back:not(.closing)')) return false;
  if (filmerOuvert()) fermerFilmer();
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
  if (!attendre) { empiler(ecran.etat); return true; }
  const enCours = { ecran };
  allerEnAttente = enCours;
  const finir = () => {
    window.removeEventListener('popstate', finir);
    clearTimeout(enCours.secours);
    if (allerEnAttente !== enCours) return;
    allerEnAttente = null;
    if (niveau()) return;
    empiler(enCours.ecran.etat);
    // Le retour de l'historique a pu remettre la page en haut (défilement restauré) : la carte revient sous les yeux.
    requestAnimationFrame(() => enCours.ecran.apres?.());
  };
  window.addEventListener('popstate', finir);
  enCours.secours = setTimeout(finir, 3000);
  return true;
}
window.papoteAller = papoteAller;
$('abo-banner-btn').addEventListener('click', () => {
  const abo = session.family.abonnement;
  // La page de paiement met quelques secondes à s'ouvrir : la promesse rendue fait tourner le bouton (retour.js).
  if (abo?.statut === 'impaye' || (abo?.statut === 'suspendu' && abo.stripeSubscriptionId && abo.stripeCustomerId)) return withAboError(() => ouvrirPortail(session.fid));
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
  const du = !!fid && amFamilyAdmin() && inciterSepa(fam);
  // SEPA actif : on oublie les petits mots gardés sur ce téléphone.
  if (fid && fam?.paiement?.moyen === 'sepa') ecrireSepa(SEPA_ENVOYE_KEY, fid, null);
  const masqueJusqua = Number(lireSepa(SEPA_PLUS_TARD_KEY)[fid]) || 0;
  const envoyeLe = Number(lireSepa(SEPA_ENVOYE_KEY)[fid]) || 0;
  // Mandat signé il y a moins d'une heure : le serveur le note dans quelques secondes.
  const enCours = envoyeLe && Date.now() - envoyeLe < 3600e3;
  const voir = du && Date.now() >= masqueJusqua && !enCours;
  badgeDu('sepa-encart', voir);
  if (!voir) return;
  const nom = fam?.name;
  $('sepa-texte').textContent = 'Avec le prélèvement sur votre compte, plus de carte à mettre à jour. Même montant, même date.';
}
$('sepa-oui').addEventListener('click', async () => {
  $('sepa-erreur').hidden = true;
  try {
    // La page Stripe met quelques secondes à s'ouvrir : la promesse rendue fait tourner le bouton (retour.js).
    await passerAuSepa(session.fid);
  } catch (err) {
    console.error(err);
    $('sepa-erreur').textContent = messageServeur(err) || "La page n'a pas pu s'ouvrir. Réessayez dans un instant.";
    $('sepa-erreur').hidden = false;
  }
});
$('sepa-plus-tard').addEventListener('click', () => {
  ecrireSepa(SEPA_PLUS_TARD_KEY, session.fid, Date.now() + SEPA_PLUS_TARD_MS);
  renderSepa();
  toast('D\'accord, nous vous le reproposerons dans quelques jours.');
});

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
  const quand = dateArret(session.family.abonnement);
  const nom = session.family.name;
  // Une seule étape avant la résiliation (la loi veut une résiliation en ligne simple).
  const suite = [quand
    ? `Papote s'arrêtera le ${quand}, à la fin du mois en cours. Ce dernier mois est prélevé à l'arrêt, puis plus rien.`
    : "Papote s'arrêtera à la fin du mois en cours. Ce dernier mois est prélevé à l'arrêt, puis plus rien."];
  if (session.family.abonnement?.tablette !== 'achetee') suite.push('La tablette sera à nous renvoyer, l\'étiquette est offerte.');
  const partir = await avantDePartir({
    intro: `En résiliant, ${nom} perdra :`,
    perdu: [
      'les photos et les vidéos de la famille sur sa tablette',
      `les appels vidéo avec ${nom}`,
      'les messages et les rappels de l\'agenda',
    ],
    suite,
  });
  if (!partir) { toast('Merci de rester avec Papote'); return; }
  await withAboError(async () => {
    const { le } = await resilier(session.fid);
    notice(`Résiliation enregistrée. Papote s'arrêtera le ${dateLongue(le) || quand || 'dernier jour du mois en cours'}. Un e-mail de confirmation part à l'adresse de la commande.`);
  });
});

// Décès du proche (audit « mauvais jours », 5/11) : pas d'« Avant de partir » ni de « Merci de rester », un seul
// geste, des mots justes ; le serveur envoie des e-mails de deuil et n'écrit plus de nouvelles à cette adresse.
$('btn-resilier-deces').addEventListener('click', async () => {
  const b = $('btn-resilier-deces');
  if (b.disabled) return;
  const quand = dateArret(session.family.abonnement);
  // Tablette prêtée : 60 jours pour la rendre après un décès (Tanguy, 5/11), au lieu de 30.
  const tablette = session.family.abonnement?.tablette !== 'achetee'
    ? ' La tablette sera à nous renvoyer sans frais, sans vous presser : vous aurez deux mois.' : '';
  const ok = await askConfirm(`Nous sommes sincèrement désolés. Papote s'arrêtera ${quand ? `le ${quand}` : 'à la fin du mois en cours'}, sans autre démarche ni justificatif. Les photos, les vidéos et les messages restent dans l'appli trois mois : vous pourrez tout garder avec « Tout télécharger », sur la page Photos.${tablette}`, 'Arrêter Papote');
  if (!ok || b.disabled) return;
  // Le temps de l'appel au serveur : bouton « Un instant… », un second appui ne fait rien.
  const libelle = b.textContent;
  b.disabled = true;
  b.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Un instant…');
  try {
    await withAboError(async () => {
      await resilier(session.fid, { motif: 'deces' });
      notice('C\'est noté. Toutes nos pensées vous accompagnent.');
    });
  } finally {
    b.disabled = false;
    b.textContent = libelle;
  }
});

$('btn-garder').addEventListener('click', () => withAboError(async () => {
  await annulerResiliation(session.fid);
  notice('Résiliation annulée : votre abonnement continue comme avant.');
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
        console.error(err);
        showError(erreur, "L'opération n'a pas pu aboutir. Réessayez dans un instant.");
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
    toast('Commande reliée : la tablette va démarrer');
  } catch (err) {
    console.warn('Commande du site non reliée', err);
  }
}


export { papoteAller, SEPA_ENVOYE_KEY, ecrireSepa, renderSepa, enAttenteEnvoi, useOrderCodeFromSite };
