// gestion.js, chapitre 30 : Clients et e-mails d'information
import { demander } from '../dialogue.js';
import { appeler, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import {
  euros, jour, pluriel, codeCommande, h, remplirTable, filtresPastilles, nomEtDetail, miseEnFiche, badge,
} from './01-mise-en-forme.js';
import { csv } from './02-csv-pour-excel-separateur-virgule.js';
import { erreur } from './04-etat.js';
import { afficherFiche } from './05-navigation.js';
import { etatCommande, ETATS_COMMANDE, ABONNEMENTS, formuleTexte, etatTablette } from './08-calculs.js';
import { lierChargerClients, lierRemplirLiensFamille, lierRemplirClient } from './liens.js';
import { donnees, clients, fixerClients, fixerClientsLus } from './etat.js';

lierChargerClients(chargerClients);
lierRemplirLiensFamille(remplirLiensFamille);
lierRemplirClient(remplirClient);

// ---------- Clients et e-mails d'information ----------
// gestionClients fusionne commandes et paniers abandonnés par e-mail ; l'envoi ne part qu'aux personnes
// qui ont accepté (vérifié aussi par le serveur), avec un lien de désinscription.

// attente : « Être prévenu » du site quand il n'y a plus de tablette en stock (à rappeler à la main, aucun SMS automatique).
const TYPES_CLIENT = { client: 'Abonné', ancien: 'Ancien client', panier: 'Panier abandonné', attente: 'Liste d\'attente', contact: 'Contact', chat: 'Contact du chat' };
const STATUTS_CLIENT = {
  actif: 'actif', offert: 'offert', impaye: 'impayé', suspendu: 'suspendu', resilie: 'résilié', aucun: 'sans abonnement', installation: 'installation en cours', annulee: 'annulée',
};

// Rond de chargement au milieu de la zone, tant que les données ne sont pas arrivées.
function attente(texte = 'Chargement…') {
  return h('div', { class: 'attente', role: 'status' }, h('span', { class: 'roue' }), h('p', {}, texte));
}

let clientsEnCours = null;
async function chargerClients() {
  if (clientsEnCours) return clientsEnCours;
  if (!clients) $('kpi-clients').replaceChildren(attente('Chargement des clients…'));
  clientsEnCours = (async () => {
    try {
      fixerClients(await appeler('gestionClients'));
      fixerClientsLus(Date.now());
      afficherClients();
    } catch (e) {
      erreur(e);
    } finally {
      clientsEnCours = null;
    }
  })();
  return clientsEnCours;
}

function clientsAffiches() {
  if (!clients) return [];
  const filtre = $('filtre-clients').value;
  const q = $('cherche-clients').value.trim().toLowerCase();
  return clients.contacts.filter((c) => {
    if (filtre === 'accord' ? !(c.consentement && !c.desinscrit) : filtre && c.type !== filtre) return false;
    return !q || [c.nom, c.email, c.telephone].some((v) => v && v.toLowerCase().includes(q));
  });
}

function accordTexte(c) {
  if (c.desinscrit) return badge('Désinscrit', 'ko');
  return c.consentement ? badge('Oui', 'ok') : h('span', { class: 'muted' }, 'Non');
}

function afficherClients() {
  if (!clients) return;
  const tous = clients.contacts;
  const compte = (f) => tous.filter(f).length;
  const filtre = $('filtre-clients').value;
  filtresPastilles($('kpi-clients'), [
    { valeur: '', libelle: 'Tout le monde', n: tous.length },
    { valeur: 'client', libelle: 'Abonnés', n: compte((c) => c.type === 'client') },
    { valeur: 'attente', libelle: 'Liste d\'attente', n: compte((c) => c.type === 'attente') },
    { valeur: 'panier', libelle: 'Paniers abandonnés', n: compte((c) => c.type === 'panier') },
    { valeur: 'chat', libelle: 'Contacts du chat', n: compte((c) => c.type === 'chat') },
    { valeur: 'ancien', libelle: 'Anciens clients', n: compte((c) => c.type === 'ancien') },
    { valeur: 'accord', libelle: 'Acceptent les e-mails', n: compte((c) => c.consentement && !c.desinscrit) },
  ], filtre, (v) => { $('filtre-clients').value = v; afficherClients(); });
  // E-mail d'information : le même choix, posé là où l'on écrit (avant, il fallait le régler dans l'onglet Contacts).
  const accord = (c) => c.consentement && !c.desinscrit;
  $('campagne-a-qui').replaceChildren(...[
    ['', 'Tout le monde', () => true], ['client', 'Les abonnés', (c) => c.type === 'client'], ['attente', "La liste d'attente", (c) => c.type === 'attente'],
    ['panier', 'Les paniers abandonnés', (c) => c.type === 'panier'], ['chat', 'Les contacts du chat', (c) => c.type === 'chat'],
    ['ancien', 'Les anciens clients', (c) => c.type === 'ancien'],
  ].map(([valeur, libelle, f]) => h('option', { value: valeur }, `${libelle} (${compte((c) => f(c) && accord(c))})`)));
  $('campagne-a-qui').value = filtre === 'accord' ? '' : filtre;
  const desinscrits = compte((c) => c.desinscrit);
  $('clients-suite').textContent = desinscrits ? `${pluriel(desinscrits, 'personne')} désinscrite${desinscrits > 1 ? 's' : ''} des e-mails.` : '';
  const liste = clientsAffiches();
  const COULEURS = { client: 'ok', panier: 'warn', attente: 'info' };
  remplirTable($('t-clients'), [
    { titre: 'Contact' }, { titre: 'Situation' }, { titre: 'E-mail', classe: 'pc' }, { titre: 'Téléphone', classe: 'pc' },
    { titre: 'Depuis', classe: 'pc' }, { titre: 'E-mails', classe: 'pc' },
  ], liste.map((c) => ({
    cellules: [
      nomEtDetail(c.nom || c.email, c.nom ? c.email : null),
      // « Abonné (impayé) » en rouge ; pas de parenthèse pour un ancien client (« Ancien client (annulée) » était faux).
      badge([TYPES_CLIENT[c.type] || c.type || '', c.type === 'client' && c.statut && c.statut !== 'actif' ? ` (${STATUTS_CLIENT[c.statut] || c.statut})` : ''].join(''),
        c.type === 'client' && ['impaye', 'suspendu'].includes(c.statut) ? 'ko' : COULEURS[c.type]),
      c.email,
      // Toucher le numéro appelle (sans ouvrir la fiche).
      c.telephone ? h('a', { href: `tel:${c.telephone.replace(/\s/g, '')}`, onclick: (e) => e.stopPropagation() }, c.telephone) : '',
      jour(c.depuis), accordTexte(c),
    ],
    onclick: () => { location.hash = `#client/${encodeURIComponent(c.email)}`; },
  })), { vide: 'Personne pour ce filtre.', aucun: clients.contacts.length ? null : 'Aucun contact pour l\'instant.' });
  const cible = liste.filter((c) => c.consentement && !c.desinscrit).length;
  const sans = liste.length - cible;
  $('campagne-cible').replaceChildren(...(cible
    ? [h('strong', {}, `Partira à ${pluriel(cible, 'personne')}.`), sans ? ` ${pluriel(sans, 'autre')} n'${sans > 1 ? 'ont' : 'a'} pas accepté les e-mails.` : '']
    : [h('strong', {}, 'Personne à qui écrire.'), " Aucune de ces personnes n'a accepté les e-mails."]));
  $('campagne-envoyer').disabled = !cible;
  $('campagnes').replaceChildren(...(clients.campagnes.length
    ? clients.campagnes.map((k) => h('li', {}, h('strong', {}, k.objet), ` · ${jour(k.le)} · ${pluriel(k.envoyes || 0, 'envoi')}`,
      k.erreurs && k.erreurs.length ? h('span', { class: 'error' }, ` · ${pluriel(k.erreurs.length, 'échec')}`) : null))
    : [h('li', { class: 'muted' }, 'Aucun envoi pour l\'instant.')]));
  afficherFiche();
}

// Page d'une famille (admin.js) : qui l'a commandée, sa commande et sa tablette.
// Une ligne par commande (avec son client et sa tablette) ; les commandes finies ou annulées repliées en dessous.
function remplirLiensFamille(fid) {
  const commandes = donnees.commandes.filter((c) => c.fid === fid).sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0));
  const tablettes = donnees.stock.filter((t) => t.fid === fid || commandes.some((c) => c.id === t.commande));
  const ligneLien = (quoi, href, texte, detail) => h('li', {}, h('span', { class: 'll-quoi' }, quoi),
    h('a', { href }, texte), detail ? h('span', { class: 'muted small' }, detail) : null);
  const nomTablette = (t) => [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'Tablette';
  const blocCommande = (c) => {
    const t = tablettes.find((x) => x.commande === c.id);
    const [etat] = ETATS_COMMANDE[etatCommande(c)];
    return [
      ligneLien('Commande', `#commande/${encodeURIComponent(c.id)}`, `Commande ${codeCommande(c.code)}`,
        [c.offerte ? 'offerte' : null, etat.toLowerCase(), jour(c.creeLe)].filter(Boolean).join(' · ')),
      c.email ? ligneLien('Client', `#client/${encodeURIComponent(c.email.toLowerCase())}`, c.nom || c.email, c.nom ? c.email : '') : null,
      t ? ligneLien('Tablette', `#tablette/${encodeURIComponent(t.id)}`, nomTablette(t), donnees.etats[etatTablette(t)] || t.etat) : null,
    ].filter(Boolean);
  };
  const finie = (c) => ['terminee', 'annulee'].includes(etatCommande(c));
  const enCours = commandes.filter((c) => !finie(c));
  const finies = commandes.filter(finie);
  // Tablette de la famille sans commande rattachée (jumelée à la main, ancienne fiche).
  const seules = tablettes.filter((t) => !commandes.some((c) => c.id === t.commande));
  // Même numéro de portable pour deux proches de cette famille (functions/tel-unique.js) : dit en haut de la page.
  const doubles = (donnees.telDoubles || []).filter((d) => d.fid === fid);
  $('famille-liens').replaceChildren(...[
    ...doubles.map((d) => h('p', { class: 'tel-double' }, `Numéro en double : ${d.numero} (${d.prenoms.join(', ')}). `
      + 'Chaque proche doit avoir son propre numéro : demandez à l\'un d\'eux de corriger le sien dans Réglages, « Mon profil » (appli famille).')),
    h('h2', {}, 'Commande, client et tablette'),
    ...enCours.map((c) => h('ul', { class: 'liste-liens groupe-commande' }, ...blocCommande(c))),
    seules.length ? h('ul', { class: 'liste-liens groupe-commande' }, ...seules.map((t) => ligneLien('Tablette', `#tablette/${encodeURIComponent(t.id)}`,
      nomTablette(t), donnees.etats[etatTablette(t)] || t.etat))) : null,
    finies.length ? h('details', { class: 'anciennes' }, h('summary', {}, `${pluriel(finies.length, 'commande')} terminée${finies.length > 1 ? 's' : ''} ou annulée${finies.length > 1 ? 's' : ''}`),
      ...finies.map((c) => h('ul', { class: 'liste-liens groupe-commande' }, ...blocCommande(c)))) : null,
    commandes.length || tablettes.length ? null : h('p', { class: 'muted small' }, 'Aucune commande ni tablette rattachée à cette famille.'),
  ].filter(Boolean));
}

// Page d'un client : coordonnées, accord e-mails, commandes, famille, tablette et paiements.
let clientAffiche = null;
async function remplirClient(email) {
  const zone = $('dcl-corps');
  const c = clients && clients.contacts.find((x) => x.email === email);
  if (!clients) {
    zone.replaceChildren(attente('Chargement du client…'));
    return;
  }
  if (!c) {
    zone.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Client introuvable.')));
    return;
  }
  const commandes = donnees.commandes.filter((x) => (x.email || '').toLowerCase() === email)
    .sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0));
  const cle = JSON.stringify([c, commandes.map((x) => [x.id, etatCommande(x), x.fid, x.abonnement])]);
  // Mêmes informations déjà affichées : garder les paiements déjà lus.
  if (clientAffiche === cle && zone.children.length) return;
  clientAffiche = cle;
  document.title = `Papote · ${c.nom || c.email}`;
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  const accepte = c.consentement && !c.desinscrit;
  const familles = commandes.filter((x) => x.fid);
  const tablettes = commandes.map((x) => donnees.stock.find((t) => t.commande === x.id)).filter(Boolean);
  const paiements = h('div', {}, h('p', { class: 'muted small' }, commandes.length ? 'Lecture des paiements…' : 'Aucune commande, donc aucun paiement.'));
  zone.replaceChildren(
    h('div', { class: 'card' },
      h('div', { class: 'tete-fiche' }, h('h2', {}, c.nom || c.email)),
      h('dl', { class: 'fiche' },
        ligne('Situation', [TYPES_CLIENT[c.type] || '', c.statut && c.type !== 'panier' ? ` (${STATUTS_CLIENT[c.statut] || c.statut})` : ''].join('')),
        ligne('E-mail', h('a', { href: `mailto:${c.email}` }, c.email)),
        ligne('Téléphone', c.telephone ? h('a', { href: `tel:${c.telephone.replace(/\s/g, '')}` }, c.telephone) : null),
        ligne('Formule', c.formule ? (c.formule === 'sim' ? 'Tout compris (carte SIM)' : 'Wi-Fi (ancienne formule)') : null),
        ligne('Client depuis', jour(c.depuis)),
        // Fenêtres claires (29/11) : l'état en clair et un lien qui dit ce qu'il fait (il demande confirmation), à la
        // place d'un interrupteur qui ne basculait qu'après une fenêtre.
        // Interrupteur : il ne bascule qu'après la confirmation (changerAccord relit la liste).
        ligne('E-mails d\'information', h('label', { class: 'interrupteur' },
          h('input', { type: 'checkbox', class: 'toggle', checked: accepte, 'aria-label': 'Reçoit les e-mails d\'information',
            onchange: (e) => { e.target.checked = accepte; changerAccord(c); } }),
          h('span', {}, accepte ? 'Oui, il ou elle a donné son accord' : c.desinscrit ? 'Non, désinscrit' : 'Non'))))),
    h('div', { class: 'card' }, h('h2', {}, 'Commandes'),
      commandes.length ? h('ul', { class: 'liste-liens' }, commandes.map((x) => {
        const [texte, classe] = ETATS_COMMANDE[etatCommande(x)];
        return h('li', {}, h('a', { href: `#commande/${encodeURIComponent(x.id)}` }, `Commande ${codeCommande(x.code)}`),
          ` · ${jour(x.creeLe)} · ${formuleTexte(x)} `, badge(texte, classe));
      })) : h('p', { class: 'muted small' }, c.type === 'panier' ? 'Panier abandonné : pas de commande.' : 'Aucune commande.')),
    h('div', { class: 'card' }, h('h2', {}, familles.length > 1 ? 'Familles' : 'Famille'),
      familles.length ? h('ul', { class: 'liste-liens' }, familles.map((x) => h('li', {},
        h('a', { href: `#clients/familles/${encodeURIComponent(x.fid)}` }, x.famille || 'Famille sans nom'),
        x.abonnement ? ` · abonnement ${ABONNEMENTS[x.abonnement] || x.abonnement}` : ''))) :
        h('p', { class: 'muted small' }, commandes.length ? 'Pas encore de famille : la tablette n\'a pas été jumelée.' : 'Aucune famille.')),
    h('div', { class: 'card' }, h('h2', {}, tablettes.length > 1 ? 'Tablettes' : 'Tablette'),
      tablettes.length ? h('ul', { class: 'liste-liens' }, tablettes.map((t) => h('li', {},
        h('a', { href: `#tablette/${encodeURIComponent(t.id)}` }, [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'tablette'),
        ` · ${donnees.etats[etatTablette(t)] || t.etat}`))) :
        h('p', { class: 'muted small' }, 'Aucune tablette rattachée.')),
    h('div', { class: 'card' }, h('h2', {}, 'Paiements'), paiements),
  );
  // Coordonnées et paiements à gauche ; commandes, famille et tablette à droite.
  zone.insertBefore(zone.lastElementChild, zone.children[1]);
  miseEnFiche(zone, 'Coordonnées', 2);
  const payantes = commandes.filter((x) => !x.offerte);
  if (!payantes.length) {
    if (commandes.length) paiements.replaceChildren(h('p', { class: 'muted small' }, 'Commande offerte : aucun paiement.'));
    return;
  }
  try {
    const lus = await Promise.all(payantes.map((x) => appeler('gestionCommande', { commande: x.id })));
    const lignes = lus.flatMap((r) => r.paiements).sort((a, b) => b.le - a.le);
    const table = h('table');
    remplirTable(table, [{ titre: 'Date' }, { titre: 'Paiement' }, { titre: 'Montant', n: 1 }, { titre: 'Remboursé', n: 1 }, { titre: 'Statut' }, { titre: '' }],
      lignes.map((p) => [jour(p.le), p.description || (p.facture ? 'Abonnement' : 'Paiement'), euros(p.montant),
        p.rembourse ? euros(p.rembourse) : '', p.statut === 'succeeded' ? badge('payé', 'ok') : badge(p.statut, 'ko'),
        p.recu ? h('a', { href: p.recu, target: '_blank', rel: 'noopener' }, 'Reçu') : '']),
      { vide: 'Aucun paiement pour l\'instant.' });
    const total = lignes.filter((p) => p.statut === 'succeeded').reduce((s, p) => s + p.montant - (p.rembourse || 0), 0);
    // Beaucoup de paiements (un par mois) : les 5 derniers d'abord, le reste à la demande.
    const suite = [...table.querySelectorAll('tbody tr')].slice(5);
    suite.forEach((tr) => { tr.hidden = true; });
    const voir = suite.length ? h('button', { type: 'button', class: 'link small voir-suite', onclick: () => {
      suite.forEach((tr) => { tr.hidden = false; });
      voir.remove();
    } }, `Voir les ${suite.length} paiement${suite.length > 1 ? 's' : ''} plus ancien${suite.length > 1 ? 's' : ''}`) : null;
    const nPayes = lignes.filter((p) => p.statut === 'succeeded').length;
    paiements.replaceChildren(h('p', { class: 'total-paiements' }, h('strong', {}, `${pluriel(nPayes, 'prélèvement')} · ${euros(total)} payés au total`)),
      h('div', { class: 'table cartes paiements-courts' }, table), ...(voir ? [voir] : []));
  } catch (e) {
    paiements.replaceChildren(h('p', { class: 'error small' }, messageErreur(e)));
  }
}

async function changerAccord(c) {
  const accepte = c.consentement && !c.desinscrit;
  const question = accepte
    ? `Retirer son accord ?\n\n${c.nom || c.email} ne recevra plus les e-mails d'information.`
    : `Noter son accord ?\n\n${c.nom || c.email} a accepté de recevoir les e-mails d'information de Papote, de vive voix ou par écrit.${c.desinscrit ? '\n\nAttention : cette personne s\'était désinscrite.' : ''}`;
  if (!await demander(question, { oui: accepte ? 'Retirer l\'accord' : 'Oui, il ou elle a accepté' })) return;
  try {
    await appeler('gestionConsentement', { email: c.email, consentement: !accepte });
    clientAffiche = null;
    await chargerClients();
  } catch (e) {
    erreur(e);
  }
}

$('filtre-clients').addEventListener('change', afficherClients);
$('cherche-clients').addEventListener('input', afficherClients);
$('x-clients').addEventListener('click', () => {
  csv('clients', ['Nom', 'E-mail', 'Téléphone', 'Situation', 'Statut', 'Formule', 'Depuis', 'Accepte les e-mails'],
    clientsAffiches().map((c) => [c.nom, c.email, c.telephone, TYPES_CLIENT[c.type] || '', STATUTS_CLIENT[c.statut] || c.statut || '', c.formule || '',
      jour(c.depuis), c.desinscrit ? 'désinscrit' : c.consentement ? 'oui' : 'non']), false);
});

async function envoyerCampagne(test) {
  const form = $('f-campagne');
  const msg = form.querySelector('.f-msg');
  const objet = form.objet.value.trim();
  const message = form.message.value.trim();
  if (!objet || !message) { form.reportValidity(); return; }
  const emails = clientsAffiches().filter((c) => c.consentement && !c.desinscrit).map((c) => c.email);
  if (!test && !await demander(`Envoyer « ${objet} » à ${pluriel(emails.length, 'personne')} ? Pensez à vous envoyer un essai d'abord.`, { oui: 'Envoyer' })) return;
  const boutons = form.querySelectorAll('button');
  boutons.forEach((b) => { b.disabled = true; });
  msg.hidden = false;
  msg.className = 'f-msg small';
  msg.textContent = test ? 'Envoi de l\'essai…' : `Envoi à ${pluriel(emails.length, 'personne')}…`;
  try {
    const r = await appeler('gestionCampagne', { objet, message, emails, test });
    msg.textContent = test ? `Essai envoyé à ${r.a}.` : `${pluriel(r.envoyes, 'e-mail')} envoyé${r.envoyes > 1 ? 's' : ''}.${r.erreurs && r.erreurs.length ? ` Échecs : ${r.erreurs.join(' ; ')}` : ''}`;
    if (!test) { form.reset(); await chargerClients(); }
  } catch (e) {
    msg.className = 'f-msg small error';
    msg.textContent = messageErreur(e);
  }
  boutons.forEach((b) => { b.disabled = false; });
  if (clients) afficherClients();
}

$('campagne-test').addEventListener('click', () => envoyerCampagne(true));
$('campagne-a-qui').addEventListener('change', (e) => { $('filtre-clients').value = e.target.value; afficherClients(); });

// E-mail d'ouverture des commandes à la liste d'attente (lancementListeAttente, functions/index.js).
async function envoyerLancement(test) {
  if (!test && !await demander("Envoyer « Une tablette Papote est disponible » à la liste d'attente ?\n\n"
    + "Seules les personnes pas encore prévenues le reçoivent. Pensez à vous envoyer un essai d'abord.", { oui: 'Envoyer' })) return;
  const msg = $('lancement-msg');
  const boutons = [$('lancement-test'), $('lancement-envoyer')];
  boutons.forEach((b) => { b.disabled = true; });
  msg.hidden = false;
  msg.className = 'small';
  msg.textContent = test ? 'Envoi de l\'essai…' : 'Envoi à la liste d\'attente…';
  try {
    const r = await appeler('lancementListeAttente', test ? { test: true } : {});
    msg.textContent = test ? 'Essai envoyé à votre adresse.'
      : `${pluriel(r.envoyes || 0, 'e-mail')} envoyé${r.envoyes > 1 ? 's' : ''}${r.erreurs ? `, ${pluriel(r.erreurs, 'échec')} (voir les journaux)` : ''}.`;
    if (!test && r.erreurs) msg.className = 'small error';
  } catch (e) {
    msg.className = 'small error';
    msg.textContent = messageErreur(e);
  }
  boutons.forEach((b) => { b.disabled = false; });
}
$('lancement-test').addEventListener('click', () => envoyerLancement(true));
$('lancement-envoyer').addEventListener('click', () => envoyerLancement(false));
$('f-campagne').addEventListener('submit', (e) => { e.preventDefault(); return envoyerCampagne(false); });


