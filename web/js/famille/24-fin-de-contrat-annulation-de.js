// famille.js, chapitre 24 : Fin de contrat : annulation de commande et tablette à rendre
import { toDate } from '../firebase.js';
import { askConfirm, notice } from '../ui.js';
import { abonnementOk, LIBELLES, payer, finDeContrat, renvoyerTablette, retracter } from '../abonnement.js';
import { $ } from './00-debut.js';
import { goHome, sansAbonnement, accueilPremiereFois } from './03-navigation-l-accueil-et-une.js';
import { amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { ABO_OK_KEY, avec1er, dateLongue, TEXTE_ARRETE, quiRegle, withAboError } from './22-abonnement.js';
import { renderSepa, enAttenteEnvoi, useOrderCodeFromSite } from './23-boutons-de-l-assistant-bulle.js';
import { lierEuros, lierJourMois } from './liens.js';
import { session } from './etat.js';

// ---------- Fin de contrat : annulation de commande et tablette à rendre ----------

let finCle = null;
let finInfo = null;
let resilierPossible = false; // calculé par renderAbonnement
const euros = (centimes) => `${(centimes / 100).toLocaleString('fr-FR', { minimumFractionDigits: centimes % 100 ? 2 : 0 })} €`; lierEuros(euros);
const jourMois = (ms) => avec1er(new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })); lierJourMois(jourMois);

// Demandé au serveur une fois par état d'abonnement (pas à chaque mise à jour de la famille).
async function renderFinDeContrat(abo) {
  const cle = `${session.fid}|${JSON.stringify(abo || null)}`;
  if (!abo || !amFamilyAdmin()) {
    finCle = cle;
    finInfo = null;
  } else if (cle !== finCle) {
    finCle = cle;
    try { finInfo = await finDeContrat(session.fid); } catch (err) { console.warn('Fin de contrat illisible', err); finInfo = null; }
    if (cle !== finCle) return;
  }
  if (finInfo?.restitution) $('btn-garder').hidden = true;
  // Tant que la commande peut être annulée (et remboursée), c'est le seul bouton proposé :
  // il arrête aussi l'abonnement. Ensuite, il ne reste que « Résilier l'abonnement ».
  const r = finInfo?.retractation;
  $('btn-retracter').hidden = !r;
  $('btn-resilier').hidden = !resilierPossible || !!r;
  $('btn-resilier-deces').hidden = $('btn-resilier').hidden;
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
  $('retour-etiquette').hidden = true;
  $('retour-info').hidden = true;
  $('retour-aide').hidden = true;
  $('btn-renvoyer').hidden = true;
  $('retour-qr-box').hidden = true;
  // Matériel non rendu déjà prélevé (Tanguy, 12/11, A6) : la tablette peut encore revenir, et c'est remboursé.
  const preleve = rest?.statut === 'facturee';
  if (rest && (['attendue', 'echec'].includes(rest.statut) || preleve)) {
    box.hidden = false;
    $('retour-text').textContent = preleve ? 'Tablette pas encore rendue'
      : rest.avant ? `Tablette à nous rendre avant le ${jourMois(rest.avant)}` : 'Tablette à nous rendre';
    // Le QR code n'est créé qu'au moment de déposer le colis (« Je renvoie la tablette »).
    if (rest.qr) {
      $('retour-qr').src = rest.qr;
      $('retour-qr-box').hidden = false;
    } else if (rest.etiquette) {
      $('retour-etiquette').href = rest.etiquette;
      $('retour-etiquette').hidden = false;
    } else if (amFamilyAdmin()) {
      montrerChoixRetour();
    }
    const infos = [];
    if (remb?.statut === 'au-retour') infos.push(`${euros(remb.montant)} remboursés dès réception de la tablette.`);
    if (preleve && rest.preleve) infos.push(`${euros(rest.preleve)} ont été prélevés pour le matériel non rendu : ils vous sont remboursés dès que la tablette nous parvient, ou si vous reprenez l'abonnement.`);
    $('retour-info').textContent = infos.join(' ');
    $('retour-info').hidden = !infos.length;
  } else if (finInfo?.retourAnticipe && amFamilyAdmin()) {
    // Arrêt prévu : renvoyer la tablette sans attendre la date d'arrêt (Tanguy, 30/10). Elle marche jusqu'au dépôt.
    box.hidden = false;
    $('retour-text').textContent = 'Vous pouvez nous renvoyer la tablette dès maintenant';
    montrerChoixRetour();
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
// Sans adresse connue, le premier appui ouvre les champs d'adresse et le bouton devient « Créer le QR code ».
const texteRenvoyer = () => ($('retour-adresse').hidden ? 'Je renvoie la tablette' : 'Créer le QR code');
function montrerChoixRetour() {
  $('retour-aide').hidden = false;
  $('btn-renvoyer').hidden = false;
  $('btn-renvoyer').textContent = texteRenvoyer();
}
function ouvrirAdresse() {
  $('retour-adresse').hidden = false;
  $('btn-renvoyer').textContent = texteRenvoyer();
  $('retour-rue').focus();
  // Les champs viennent au milieu de l'écran : ils restent visibles quand le clavier s'ouvre (l'abonnement est
  // plus haut dans « Mon profil » depuis le 21/11).
  $('retour-adresse').scrollIntoView({ block: 'center' });
}

$('btn-renvoyer').addEventListener('click', async () => {
  const b = $('btn-renvoyer');
  if (b.disabled) return;
  if (finInfo && finInfo.adresse === false && $('retour-adresse').hidden) { ouvrirAdresse(); return; }
  const adresse = $('retour-adresse').hidden ? null
    : { rue: $('retour-rue').value, cp: $('retour-cp').value.trim(), ville: $('retour-ville').value };
  b.disabled = true;
  b.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Un instant…');
  await withAboError(async () => {
    try {
      await renvoyerTablette(session.fid, adresse);
    } catch (err) {
      if (err?.details?.adresse) ouvrirAdresse();
      throw err;
    }
    finCle = null;
    await renderFinDeContrat(session.family.abonnement);
  });
  b.disabled = false;
  b.textContent = texteRenvoyer();
});

function reprisePossible() {
  return session?.family?.abonnement?.statut === 'resilie' && amFamilyAdmin()
    && ['attendue', 'echec', 'facturee'].includes(finInfo?.restitution?.statut);
}
$('btn-reprendre').addEventListener('click', async () => {
  const abo = session.family.abonnement || {};
  const formule = 'sim'; // offre unique (29/10/2026)
  const rembourse = finInfo?.restitution?.statut === 'facturee' && finInfo.restitution.preleve
    ? ` Les ${euros(finInfo.restitution.preleve)} prélevés pour le matériel vous sont remboursés.` : '';
  if (!await askConfirm(`Garder la tablette ? L'abonnement reprend (25 € par mois, tout compris). Pas de nouvelle mise en service à payer, et plus besoin de nous la renvoyer.${rembourse}`, 'Reprendre')) return;
  await withAboError(() => payer(session.fid, formule, abo.tablette || 'incluse'));
});

$('btn-retracter').addEventListener('click', async () => {
  const r = finInfo?.retractation;
  if (!r) return;
  const quand = r.jusqua === null || r.jusqua === undefined ? 'tout de suite' : 'dès que la tablette nous revient';
  const montant = r.montant ? ` Tout ce que vous avez payé (${euros(r.montant)}) vous est remboursé ${quand}.` : '';
  if (!await askConfirm(`Annuler votre commande ? Votre abonnement s'arrête tout de suite.${montant}`, 'Annuler ma commande')) return;
  // Attendu : le bouton tourne pendant l'appel et un 2e appui ne repose pas la question (retour.js).
  await withAboError(async () => {
    const res = await retracter(session.fid);
    finCle = null;
    notice(res?.remboursement === 'fait'
      ? `Commande annulée. ${res.montant ? `${euros(res.montant)} vous sont remboursés.` : ''}`
      : "Commande annulée. Vous recevez par e-mail les instructions pour nous renvoyer la tablette ; le remboursement suit sa réception.");
  });
});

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
  if (!abo) {
    $('abo-page-resume').hidden = true;
    $('abo-status').textContent = 'Formule d\u2019origine, sans abonnement payant';
    $('abo-status').className = 'abo-status s-offert';
    $('abo-details').textContent = 'Rien à régler pour cette famille.';
    resilierPossible = false;
    for (const id of ['btn-portail', 'btn-portail-retard', 'btn-abo-page', 'btn-resilier', 'btn-garder']) $(id).hidden = true;
    $('abo-choices').hidden = true;
  }
  if (abo) {
    // Arrêt demandé (par le client ou par Papote) : on dit la date d'arrêt, pas « Actif » à côté de « Résilié ».
    const arretPrevu = abo.resiliationLe && ['actif', 'impaye'].includes(statut);
    $('abo-status').textContent = arretPrevu ? `Arrêt prévu le ${dateLongue(abo.resiliationLe)}` : (LIBELLES[statut] || statut);
    $('abo-status').className = `abo-status s-${arretPrevu ? 'arret' : statut}`;
    const details = [];
    if (abo.formule) details.push(`${abo.formule === 'wifi' ? 'Avec le Wi-Fi de la maison, 20 € par mois' : 'Tout compris, 25 € par mois'}, ${abo.tablette === 'achetee' ? 'tablette achetée' : 'tablette prêtée'}`);
    const futur = (t) => t && toDate(t) > new Date();
    // Une seule phrase par date (sans engagement : plus de date d'engagement).
    if (abo.resiliationLe && abo.arretPar === 'papote') details.push('Arrêté par Papote');
    if (abo.resiliationLe) details.push(abo.tablette === 'achetee' ? 'Plus rien ne sera prélevé ensuite' : 'La tablette est à nous renvoyer, sans frais');
    // Chaque mois est payé une fois écoulé : le premier prélèvement tombe à la fin du premier mois.
    else if (statut === 'actif' && enAttenteEnvoi(abo)) {
      // Avant l'envoi, l'essai Stripe court 90 jours par sécurité : la vraie date n'est connue qu'à la réception.
      details.push('Premier prélèvement 30 jours après la réception de la tablette, pour le mois écoulé');
    } else if (statut === 'actif' && (futur(abo.essaiJusqua) || abo.finPeriode)) {
      details.push(`Prochain prélèvement le ${dateLongue(futur(abo.essaiJusqua) ? abo.essaiJusqua : abo.finPeriode)}, pour le mois écoulé`);
    }
    $('abo-details').textContent = details.join(' · ');
    // Les mêmes mots en tête de la page « Abonnement et paiement » : une seule source, rien de recalculé.
    $('abo-page-etat').textContent = $('abo-status').textContent;
    $('abo-page-details').textContent = details.join(' · ');
    $('abo-page-resume').hidden = !details.length;
    const enCours = ['actif', 'impaye'].includes(statut);
    // En pause avec son abonnement Stripe : un seul geste, régler le paiement (plus de choix de formule).
    const aRegler = statut === 'impaye' || (statut === 'suspendu' && !!abo.stripeSubscriptionId);
    // Le reste (moyen de paiement, factures, résilier) est sur la page « Abonnement et paiement ».
    $('btn-portail').hidden = !admin || !abo.stripeCustomerId || !aRegler;
    // Le même bouton en tête de « Abonnement et paiement » : en retard, on y arrive pour payer.
    $('btn-portail-retard').hidden = $('btn-portail').hidden;
    $('btn-abo-page').hidden = !admin || !abo.stripeCustomerId || statut === 'offert';
    resilierPossible = admin && enCours && !abo.resiliationLe && !!abo.stripeSubscriptionId;
    $('btn-resilier').hidden = !resilierPossible || !!finInfo?.retractation;
    $('btn-resilier-deces').hidden = $('btn-resilier').hidden;
    // Arrêté par Papote (impayé…) : le client ne peut pas le reprendre seul.
    // Tablette déjà en retour : plus de « Garder » (il faudrait la renvoyer au client).
    $('btn-garder').hidden = !admin || !enCours || !abo.resiliationLe || abo.arretPar === 'papote' || !!finInfo?.restitution;
    $('abo-choices').hidden = !admin || aRegler || reprisePossible() || !['aucun', 'resilie', 'suspendu', 'installation'].includes(statut);
  }
  // Bandeaux : retard de paiement (responsables), pause (tout le monde).
  let text = '';
  if (statut === 'impaye' && admin) {
    text = `Le dernier paiement a échoué. La tablette se mettra en pause ${abo.graceJusqua ? `le ${dateLongue(abo.graceJusqua)}` : 'très bientôt'}.`;
  } else if (statut === 'resilie') {
    text = TEXTE_ARRETE;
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
    text = `Reliez votre commande à cette tablette.${abo.toleranceJusqua ? ` Papote fonctionne en attendant, jusqu'au ${dateLongue(abo.toleranceJusqua)}.` : ''}`;
  }
  $('abo-banner').hidden = !text;
  $('abo-banner-text').textContent = text;
  // « Régler » seulement s'il y a quelque chose à régler (pas après un arrêt : reprendre se fait dans Profil).
  $('abo-banner-btn').hidden = !admin || ['aucun', 'installation', 'resilie'].includes(statut);
  // Après un arrêt (souvent un décès), pas de « Déjà commandé ? » sous le bandeau : la reprise reste dans Profil.
  $('abo-banner-paid').hidden = !sansAbo || statut === 'resilie';
  renderSepa();
  // Retour de la page de paiement : on confirme dès que le serveur a activé l'abonnement.
  let waiting = false;
  try { waiting = localStorage.getItem(ABO_OK_KEY) === '1'; } catch (e) { /* rien */ }
  if (waiting && statut === 'actif') {
    try { localStorage.removeItem(ABO_OK_KEY); } catch (e) { /* rien */ }
    notice('Abonnement activé. Merci !');
  }
  // Commande reliée ou abonnement perdu pendant qu'on regarde : on passe à la bonne page.
  const surAccueil = !$('view-home').hidden, surSansAbo = !$('view-sans-abo').hidden;
  if ((surAccueil || surSansAbo) && surSansAbo !== sansAbonnement()) {
    goHome();
    if (surSansAbo) accueilPremiereFois();
  }
}


export { renderAbonnement };
