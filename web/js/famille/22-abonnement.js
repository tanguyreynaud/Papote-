// famille.js, chapitre 22 : Abonnement
import { toDate } from '../firebase.js';
import { notice, hauteurDouce } from '../ui.js';
import { abonnementOk, ouvrirPortail, rattacherCommande, facturesFamille } from '../abonnement.js';
import { myEmail } from '../compte.js';
import { $ } from './00-debut.js';
import { toast } from './01-invitations-de-l-accueil-une.js';
import { openPage } from './03-navigation-l-accueil-et-une.js';
import { ouvrirReglages, remplacer, amFamilyAdmin } from './04-besoin-d-aide-l-assistant.js';
import { allMembers } from './19-sos-suivi-en-direct-un.js';
import { euros, jourMois, estResponsable, lierPaused, lierRenderFactures, lierOuvrirAbonnement } from './liens.js';
import { session, page } from './etat.js';

lierPaused(paused);
lierRenderFactures(renderFactures);
lierOuvrirAbonnement(ouvrirAbonnement);

// ---------- Abonnement ----------

const ABO_OK_KEY = 'papote.retourPaiement';
// « 1er novembre », pas « 1 novembre » (relecture du 26/11).
const avec1er = (date) => date.replace(/^1 /, '1er ');
const dateLongue = (ts) => (ts ? avec1er(toDate(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })) : '');

// Abonnement arrêté : la famille l'a voulu, jamais « doit être réglé » (lu par une famille en deuil).
const TEXTE_ARRETE = "L'abonnement Papote est arrêté : la tablette ne reçoit plus de photos ni d'appels. Les photos, les vidéos et les messages restent ici quelque temps : vous pouvez tout télécharger depuis la page Photos.";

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
  if (session?.family?.abonnement?.statut === 'resilie') { notice(TEXTE_ARRETE); return true; }
  notice(amFamilyAdmin()
    ? "Papote est en pause : l'abonnement de la famille doit être réglé. Touchez Réglages en bas de l'écran, puis « Mon profil », puis Abonnement."
    : `Papote est en pause. Rien n'a été envoyé. ${quiRegle()} Tout repartira tout seul ensuite.`);
  return true;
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

async function withAboError(fn) {
  // Sur la page « Abonnement et paiement », l'erreur s'affiche sur cette page.
  const zone = $(page === 'abonnement' ? 'abo-page-error' : 'abo-error');
  $('abo-error').hidden = true;
  $('abo-page-error').hidden = true;
  try {
    await fn();
  } catch (err) {
    console.error(err);
    zone.textContent = err.code === 'functions/not-found'
      ? `Aucun paiement trouvé pour ${myEmail()}. Utilisez la même adresse que sur le site.`
      : messageServeur(err) || "L'opération n'a pas pu aboutir. Réessayez dans un instant.";
    zone.hidden = false;
  }
}

// La page Stripe met quelques secondes à s'ouvrir : le bouton le montre tout de suite.
// Page sécurisée de Stripe (régler un retard, changer de carte ou de compte).
const TEXTES_PORTAIL = { 'btn-portail': 'Régler le paiement', 'btn-portail-retard': 'Régler le paiement', 'btn-portail-page': 'Changer de moyen de paiement' };
for (const [id, texte] of Object.entries(TEXTES_PORTAIL)) {
  $(id).addEventListener('click', async () => {
    const b = $(id);
    if (b.disabled) return;
    b.disabled = true;
    b.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner-inline' }), 'Ouverture…');
    await withAboError(() => ouvrirPortail(session.fid));
    // En cas d'erreur, le bouton redevient normal ; sinon il garde « Ouverture… » jusqu'à Stripe.
    if (!$('abo-error').hidden || !$('abo-page-error').hidden) { b.disabled = false; b.textContent = texte; }
  });
}
// Retour arrière depuis Stripe (page gardée en cache) : les boutons redeviennent normaux.
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  for (const [id, texte] of Object.entries(TEXTES_PORTAIL)) { $(id).disabled = false; $(id).textContent = texte; }
});
$('btn-abo-page').addEventListener('click', () => {
  if (!$('view-abonnement').hidden) return; // double toucher : déjà ouverte
  // « Retour » ramène au Profil, à la carte de l'abonnement.
  remplacer({ vue: 'profile', carte: 'abo-card' });
  openPage('abonnement');
});

// Factures de la famille, avec leur PDF (page « Abonnement et paiement »).
async function renderFactures() {
  const liste = $('factures-liste');
  liste.replaceChildren();
  $('factures-vide').hidden = true;
  $('factures-chargement').hidden = false;
  $('abo-page-error').hidden = true;
  let factures = [];
  try {
    factures = await facturesFamille(session.fid);
  } catch (err) {
    console.warn('Factures illisibles', err);
    $('factures-chargement').hidden = true;
    $('factures-vide').textContent = 'Les factures n\u2019ont pas pu être chargées. Réessayez dans un instant.';
    $('factures-vide').hidden = false;
    return;
  }
  // Les factures arrivent (01/12) : la carte grandit en douceur et les lignes viennent en fondu, au lieu de pousser
  // d'un coup « Résilier » vers le bas.
  hauteurDouce(liste.closest('.card') || liste, () => {
  $('factures-chargement').hidden = true;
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
      li.append(Object.assign(document.createElement('a'), {
        className: 'facture-lien', href: lien, target: '_blank', rel: 'noopener',
        textContent: f.statut === 'a-payer' ? 'Régler' : 'Télécharger',
      }));
      // La ligne entière touchée : comme son lien (audit des touchers, 17/11).
      li.classList.add('ligne-touchable');
      li.addEventListener('click', (e) => { if (!e.target.closest('a')) li.querySelector('.facture-lien').click(); });
    }
    // Les factures arrivent l'une après l'autre en fondu, comme les autres listes (Tanguy, 1/12 : rien n'arrive brut).
    li.classList.add('arrive');
    li.style.animationDelay = `${Math.min(liste.children.length, 5) * 60}ms`;
    liste.append(li);
  }
  });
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
    toast('Commande reliée : la tablette va démarrer');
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


export { ABO_OK_KEY, avec1er, dateLongue, TEXTE_ARRETE, quiRegle, messageServeur, withAboError, ouvrirAbonnement };
