// gestion.js, chapitre 10 : Commandes
import { blocImpaye, estImpaye } from '../impaye.js';
import { demander, saisir, prevenir, menuPoints, boutonCharge, patienter } from '../dialogue.js';
import { appeler, donnees as lireDonnees, signalerChangement, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import {
  euros, jour, pluriel, codeCommande, h, remplirTable, filtresPastilles, blocFiche, badge,
} from './01-mise-en-forme.js';
import { csvMontant, csv } from './02-csv-pour-excel-separateur-virgule.js';
import { afficherFiche } from './05-navigation.js';
import { afficherTout } from './06-chargement.js';
import {
  tabletteDansLaFamille, etatCommande, ETATS_COMMANDE, ABONNEMENTS, RETOURS, REMBOURSEMENTS, formuleTexte,
  etatTablette, tabletteLibre,
} from './08-calculs.js';
import {
  fin4, ouvrirSim, ouvrirTablette, allerNouveau, fermerNouveau, enregistrer, lierAfficherCommandes,
  lierRemplirCommande,
} from './liens.js';
import { donnees, fixerDonnees, vueCommandes, fixerVueCommandes } from './etat.js';

lierAfficherCommandes(afficherCommandes);
lierRemplirCommande(remplirCommande);

// ---------- Commandes ----------


function afficherCommandes() {
  const toutes = donnees.commandes.slice().sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0));
  const parEtat = {};
  for (const c of toutes) parEtat[etatCommande(c)] = (parEtat[etatCommande(c)] || 0) + 1;
  // Les chiffres servent d'onglets : chaque statut montre sa liste, « au total » et « en service » le tableau.
  if (!vueCommandes) fixerVueCommandes(parEtat['a-envoyer'] ? 'a-envoyer' : parEtat.retour ? 'retour' : parEtat['en-route'] ? 'en-route' : 'toutes');
  // Pastilles : chaque statut montre sa liste (à envoyer, en route, à récupérer) ; les autres filtrent le tableau.
  const actuel = vueCommandes === 'toutes' ? `toutes|${$('filtre-commandes').value}` : vueCommandes;
  filtresPastilles($('kpi-commandes'), [
    { valeur: 'toutes|', libelle: 'Tous', n: toutes.length },
    { valeur: 'a-envoyer', libelle: 'À envoyer', n: parEtat['a-envoyer'] || 0 },
    { valeur: 'toutes|paiement', libelle: 'Paiement en attente', n: parEtat.paiement || 0 },
    { valeur: 'en-route', libelle: 'En route', n: parEtat['en-route'] || 0 },
    { valeur: 'toutes|active', libelle: 'En service', n: parEtat.active || 0 },
    { valeur: 'retour', libelle: 'À récupérer', n: parEtat.retour || 0 },
    { valeur: 'toutes|arret', libelle: 'Arrêt prévu', n: parEtat.arret || 0 },
    { valeur: 'toutes|terminee', libelle: 'Terminées', n: parEtat.terminee || 0 },
    { valeur: 'toutes|annulee', libelle: 'Annulées', n: parEtat.annulee || 0 },
  ], actuel, (v) => {
    const [vue, filtre] = v.split('|');
    fixerVueCommandes(vue);
    if (vue === 'toutes') $('filtre-commandes').value = filtre || '';
    afficherCommandes();
  });
  document.querySelectorAll('[data-panneau="commandes"] [data-vue]').forEach((c) => { c.hidden = c.dataset.vue !== vueCommandes; });
  const filtre = $('filtre-commandes').value;
  const tablettes = new Map(donnees.stock.filter((t) => t.commande).map((t) => [t.commande, t]));
  remplirTable($('t-commandes'), [
    { titre: 'Client' }, { titre: 'État' }, { titre: 'Famille', classe: 'pc' }, { titre: 'Tablette', classe: 'pc' },
    { titre: 'Commandé le', classe: 'pc court' },
  ], toutes.filter((c) => !filtre || etatCommande(c) === filtre).map((c) => {
    const [texte, classe] = ETATS_COMMANDE[etatCommande(c)];
    const t = tablettes.get(c.id);
    return {
      onclick: () => ouvrirCommande(c),
      cellules: [
        h('div', {}, h('strong', {}, c.nom || c.email || codeCommande(c.code)),
          h('small', {}, [codeCommande(c.code), formuleTexte(c), c.famille ? h('span', { class: 'tel-inline' }, c.famille) : null]
            .filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x])))),
        badge(texte, classe),
        c.famille || h('span', { class: 'muted' }, '—'),
        t ? t.ref || t.numero || t.modele || 'affectée' : h('span', { class: 'muted' }, '—'),
        jour(c.creeLe),
      ],
    };
  }), { vide: 'Aucune commande ici.', aucun: toutes.length ? null : 'Aucune commande pour l\'instant.' });
}
$('filtre-commandes').addEventListener('change', afficherCommandes);

// Commande offerte (les mamies) : sans paiement, avec sa famille et sa tablette.
function preparerOfferte() {
  const f = $('f-offerte');
  f.reset();
  f.fid.replaceChildren(h('option', { value: '' }, 'Pas encore de famille'),
    ...donnees.familles.filter((x) => !['actif', 'impaye', 'suspendu'].includes(x.statut))
      .filter((x) => !donnees.commandes.some((c) => c.fid === x.id && c.expedition !== 'annulee'))
      .map((x) => h('option', { value: x.id }, x.nom || x.id)));
  f.tablette.replaceChildren(h('option', { value: '' }, 'Plus tard'),
    ...donnees.stock.filter((t) => !t.commande && !['perdue', 'hors-service'].includes(t.etat))
      .map((t) => h('option', { value: t.id }, [t.ref, t.numero, t.modele].filter(Boolean).join(' · '))));
  f.querySelector('.f-msg').hidden = true;
}
$('b-offerte').addEventListener('click', () => {
  preparerOfferte();
  allerNouveau('offerte');
});

$('f-offerte').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  await enregistrer(f, async () => {
    await appeler('gestionCommandeOfferte', {
      nom: f.nom.value, email: f.email.value, telephone: f.telephone.value, formule: f.formule.value,
      fid: f.fid.value || null, tablette: f.tablette.value || null, dejaInstallee: f.installee.checked,
    });
    fermerNouveau();
  });
});

$('x-commandes').addEventListener('click', () => {
  const tablettes = new Map(donnees.stock.filter((t) => t.commande).map((t) => [t.commande, t]));
  csv('commandes', ['Date', 'Code', 'Nom', 'E-mail', 'Téléphone', 'Formule', 'État', 'N° de suivi', 'Envoyée le',
    'Famille', 'Abonnement', 'Tablette', 'Retour', 'Remboursement'],
  donnees.commandes.slice().sort((a, b) => (a.creeLe || 0) - (b.creeLe || 0)).map((c) => {
    const t = tablettes.get(c.id);
    return [jour(c.creeLe), codeCommande(c.code), c.nom, c.email, c.telephone, formuleTexte(c),
      ETATS_COMMANDE[etatCommande(c)][0], c.suivi, jour(c.envoyeeLe), c.famille, ABONNEMENTS[c.abonnement] || c.abonnement,
      t ? t.numero || t.modele : '', c.restitution ? RETOURS[c.restitution.statut] || c.restitution.statut : '',
      c.remboursement ? `${csvMontant(c.remboursement.montant)} ${REMBOURSEMENTS[c.remboursement.statut] || c.remboursement.statut}` : ''];
  }), false);
});

function livraisonTexte(c) {
  const l = c.livraison || {};
  if (l.transporteur === 'mondial-relay') {
    return `Point relais ${l.nom || ''} (n° ${l.id || '?'}), ${[l.adresse, `${l.cp || ''} ${l.ville || ''}`.trim()].filter(Boolean).join(', ')}${l.destinataire ? `, retrait par ${l.destinataire}` : ''}`;
  }
  const a = l.adresse || {};
  return [l.nom, a.line1, a.line2, `${a.postal_code || ''} ${a.city || ''}`.trim()].filter(Boolean).join(', ') || '—';
}

const STATUTS_FACTURE = {
  paid: ['Payée', 'ok'], open: ['À payer', 'info'], uncollectible: ['Irrécouvrable', 'ko'],
  void: ['Annulée', ''], draft: ['Brouillon', ''],
};

// Fiche d'une commande : client, livraison, tablette, factures et paiements Stripe.
function ouvrirCommande(c) {
  location.hash = `#commande/${encodeURIComponent(c.id)}`;
}

// Page d'une commande : ce qu'il faut savoir, puis les actions possibles, chacune expliquée.
let commandeAffichee = null;
async function remplirCommande(id) {
  const c = donnees.commandes.find((x) => x.id === id);
  if (!c) {
    $('dc-corps').replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Commande introuvable.')));
    return;
  }
  // Même commande déjà affichée : garder les factures déjà lues et ce qui est en cours de saisie.
  const cle = JSON.stringify([c.id, etatCommande(c), c.preparation, c.fid, c.tabletteRelieeLe || null, c.etiquettes]);
  if (commandeAffichee === cle && $('dc-corps').children.length) return;
  commandeAffichee = cle;
  const t = donnees.stock.find((x) => x.commande === c.id);
  const [texte, classe] = ETATS_COMMANDE[etatCommande(c)];
  document.title = `Papote · Commande ${codeCommande(c.code)}`;
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  const factures = h('div', {}, h('p', { class: 'muted small' }, 'Lecture des factures…'));
  const partie = !['a-preparer', 'paiement-en-attente', 'annulee'].includes(c.expedition);
  // Remplacement d'un élément du kit : ouvert depuis le ⋮, sous l'en-tête.
  const zoneRemplacement = h('div', { class: 'zone-remplacement', hidden: true },
    t && partie ? formulaireRemplacement(c, t) : null);
  const etape = prochaineEtape(c, t);
  // Retour du matériel : coché ici seulement (la liste « à récupérer » ne fait qu'ouvrir la commande).
  // Tablette arrivée après le prélèvement des 140 € : « Matériel reçu » la note rendue et rembourse (Tanguy, 5/11).
  const recueApres = !!(c.restitution && c.restitution.statut === 'facturee');
  const aRecuperer = etatCommande(c) === 'retour' || recueApres;
  const zoneReception = aRecuperer ? zoneMaterielRecu(c, t) : null;
  zoneReceptionAffichee = zoneReception;
  const sansEtiquette = !(c.etiquettes && c.etiquettes.retour) && !(c.restitution && c.restitution.etiquette);
  const rest = c.restitution || {};
  const etiquetteDabord = etatCommande(c) === 'retour' && sansEtiquette && !c.offerte && !rest.mainPropreLe
    && !['a-recuperer', 'echec'].includes(rest.statut);
  const annonce = annonceCommande;
  annonceCommande = null;
  const doublon = c.alerteDoublon;
  const liv = c.livraison || {};
  const relais = liv.transporteur === 'mondial-relay';
  // Impayé (30/11) : dit en haut de la page, avec ce qu'on peut faire. L'alerte de l'accueil ouvre cette page.
  const fam = c.fid ? donnees.familles.find((f) => f.id === c.fid) : null;
  const statutPaiement = fam && estImpaye(fam.statut) ? fam.statut : estImpaye(c.abonnement) ? c.abonnement : null;
  const impaye = statutPaiement && !c.offerte && ['active', 'arret', 'en-route'].includes(etatCommande(c)) ? blocImpaye({
    statut: statutPaiement === 'past_due' ? 'impaye' : statutPaiement, graceJusqua: fam && fam.graceJusqua, suspenduLe: fam && (fam.suspenduLe || (fam.statut === 'suspendu' ? fam.majLe : null)),
    resiliationLe: c.resiliationLe, payeur: c.nom, telephone: c.telephone, email: c.email,
    stripe: c.stripeCustomerId ? `https://dashboard.stripe.com/customers/${encodeURIComponent(c.stripeCustomerId)}` : null,
    arreter: c.fid && tabletteDansLaFamille(c) && !c.resiliationLe && !annulableApresEnvoi(c) ? () => lancerActionCommande(() => arreterAbonnement(c)) : null,
  }) : null;
  $('dc-corps').replaceChildren(...[
    annonce ? h('p', { class: 'annonce', role: 'status' }, annonce) : null,
    // En-tête : le client en titre, l'état en pastille, les actions rares dans le ⋮.
    h('div', { class: 'tete-fiche' }, h('h2', {}, c.nom || c.email || `Commande ${codeCommande(c.code)}`), badge(texte, classe),
      h('div', { class: 'tete-actions' },
        // Le bouton plein est celui de « Prochaine étape » : l'étiquette tant qu'elle manque, sinon « Matériel reçu ».
        aRecuperer ? h('button', { type: 'button', class: `${etiquetteDabord ? 'secondary' : 'primary'} small-btn no-print`, onclick: () => zoneReception.ouvrir(false) }, 'Matériel reçu') : null,
        // L'étiquette de retour est créée toute seule ; ce bouton ne sert que si elle manque.
        aRecuperer && sansEtiquette && !c.offerte ? boutonEtiquetteRetour(c, etiquetteDabord) : null,
        menuCommande(c, t && partie && ['active', 'en-route'].includes(etatCommande(c)) ? zoneRemplacement : null,
          partie && !aRecuperer && sansEtiquette && t && t.etat === 'en-retour'))),
    h('p', { class: 'sous-titre sous-fiche' }, `Commande ${codeCommande(c.code)}${c.offerte ? ' (offerte)' : ''} du ${jour(c.creeLe)} · ${formuleTexte(c)}`),
    c.couvertureAVerifier && c.expedition !== 'annulee' ? blocCouverture(c) : null,
    impaye,
    // E-mail au client rejeté par Brevo ou non parti (A3) : corriger l'adresse ci-dessous efface ce bandeau.
    c.mailErreur ? h('div', { class: 'alerte-doublon', role: 'alert' },
      h('strong', {}, 'Un e-mail à ce client n\'est pas arrivé'),
      h('p', {}, `${c.mailErreur}${c.mailErreurLe ? ` (le ${jour(c.mailErreurLe)})` : ''}. Vérifier l'adresse avec le client.`)) : null,
    doublon ? h('div', { class: `alerte-doublon${doublon.mauvaisPayeur ? ' grave' : ''}`, role: 'alert' },
      h('strong', {}, doublon.mauvaisPayeur ? '⚠ Client déjà mauvais payeur : ne pas envoyer avant vérification' : 'Ce client a déjà commandé'),
      doublon.mauvaisPayeur ? h('p', {}, `Sur une commande précédente : ${doublon.raisons.join(', ')}.`) : null,
      h('p', {}, 'Même IBAN, e-mail, téléphone ou adresse que : ',
        ...doublon.commandes.flatMap((x, i) => [i ? ', ' : null, h('a', { href: `#commande/${encodeURIComponent(x.id)}` }, [x.code, x.nom].filter(Boolean).join(' · ') || 'commande')]))) : null,
    zoneRemplacement,
    zoneReception,
    h('div', { class: 'deux-colonnes' },
      // À gauche ce qui avance (parcours, paiements) ; à droite ce qui ne bouge pas (client, livraison, matériel).
      h('div', {},
        h('div', { class: 'card' }, h('h2', {}, 'Parcours'),
          // Frise : l'étape, sa date dessous ; la prochaine étape en dernier, avec son bouton.
          h('ol', { class: 'frise' }, ...parcoursCommande(c).map(([le, texteEtape, date]) => {
            const quand = Number.isFinite(le) ? le : date;
            return h('li', {}, h('span', { class: 'frise-date' }, quand ? jour(quand) : ''), h('span', { class: 'frise-texte' }, texteEtape));
          }), etape ? h('li', { class: 'frise-suite' }, h('span', { class: 'frise-date' }, 'À venir'),
            h('span', { class: 'frise-texte' }, h('strong', {}, 'Prochaine étape : '), etape[0], etape[1] ? h('span', { class: 'frise-action' }, etape[1]) : null)) : null)),
        h('div', { class: 'card' }, h('h2', {}, 'Paiements'), factures)),
      h('div', {},
        blocFiche('Client',
          // Le nom ouvre la fiche du client (ses autres commandes, sa famille, ses paiements).
          ligne('Nom', c.email ? h('a', { href: `#client/${encodeURIComponent(c.email.toLowerCase())}` }, c.nom || c.email) : c.nom),
          ligne('E-mail', c.nom ? c.email : null),
          ligne('Téléphone', c.telephone),
          // Souvent un proche (compte joint, gendre…) : à regarder avant l'envoi, sans rien bloquer.
          ligne('Titulaire de l\'IBAN', c.titulaire),
          // Famille : un lien vers sa page (proches, code, photos), pour tout avoir depuis le client.
          ligne('Famille', c.famille ? (c.fid
            ? h('a', { href: `#clients/familles/${encodeURIComponent(c.fid)}` }, `${c.famille}${c.abonnement ? ` (${ABONNEMENTS[c.abonnement] || c.abonnement})` : ''}`)
            : `${c.famille}${c.abonnement ? ` (${ABONNEMENTS[c.abonnement] || c.abonnement})` : ''}`) : null)),
        blocFiche('Livraison',
          ...(relais ? [ligne('Point relais', `${liv.nom || ''} (n° ${liv.id || '?'})`),
            ligne('Adresse', [liv.adresse, `${liv.cp || ''} ${liv.ville || ''}`.trim(), liv.pays && liv.pays !== 'FR' ? liv.pays : null].filter(Boolean).join(', ')),
            ligne('Retrait par', liv.destinataire)] : [ligne('Livraison', livraisonTexte(c))]),
          ligne('Chez le proche', c.proche && c.proche.adresse),
          ligne('Suivi', c.suivi ? `${c.suivi}${c.envoyeeLe ? `, envoyée le ${jour(c.envoyeeLe)}` : ''}` : null),
          ligne('Reçue le', c.preparation && c.preparation.recuLe ? `${jour(c.preparation.recuLe)}${c.preparation.recuPar ? ` (${c.preparation.recuPar})` : ''}` : null),
          ligne('Étiquettes', etiquettesDe(c))),
        blocFiche('Matériel',
          ligne('Tablette', t ? h('button', { type: 'button', class: 'link', onclick: () => ouvrirTablette(t.id) },
            (t.ref ? [t.ref, donnees.etats[etatTablette(t)]] : [t.numero || 'sans n° de série', t.modele, donnees.etats[etatTablette(t)]]).filter(Boolean).join(' · ')) : null),
          ligne('Carte SIM', simDuKit(t)),
          ligne('Accessoires', t && (t.accessoires || []).length ? t.accessoires.join(', ') : null),
          ligne('Remplacement', c.remplacement && c.remplacement.statut === 'attente-retour'
            ? `tablette en panne attendue en retour (depuis le ${jour(c.remplacement.le)}) : à sa réception, « Remplacer » → la tablette → Panne → « Ancienne reçue : envoyer la nouvelle »` : null)),
        blocFiche('Retour et remboursements',
          ligne('Retour', c.restitution ? `${RETOURS[c.restitution.statut] || c.restitution.statut}${c.restitution.avant && c.restitution.statut === 'attendue' ? ` avant le ${jour(c.restitution.avant)}${c.restitution.prolongations ? ' (délai prolongé)' : ''}` : ''}` : null),
          ligne('Suivi du retour', suiviRetourDe(c)),
          ligne('Remboursement', c.remboursement ? `${euros(c.remboursement.montant)} ${REMBOURSEMENTS[c.remboursement.statut] || c.remboursement.statut}` : null),
          ligne('Annulation possible', tabletteDansLaFamille(c) && annulableApresEnvoi(c) ? `jusqu'au ${jour(limiteAnnulation(c))}` : null),
          ligne('Pause', c.pause && c.pause.jusqua > Date.now() ? `hospitalisation jusqu'au ${jour(c.pause.jusqua)} (mois offert au-delà de 2 semaines)` : null),
          ligne('Mois remboursés', (c.moisRembourses || []).length ? c.moisRembourses.map((m) => `${euros(m.montant)} le ${jour(m.le)}`).join(', ') : null),
          ligne('140 € remboursés', c.restitution && c.restitution.rembourse ? (c.restitution.rembourse.statut === 'fait' ? `oui (${euros(c.restitution.rembourse.montant)}, abonnement repris)` : 'à faire (Stripe a refusé, nouvel essai chaque matin)') : null),
          ligne('Dernier mois', c.dernierMois ? `${euros(c.dernierMois.montant)} ${DERNIER_MOIS[c.dernierMois.statut] || c.dernierMois.statut}${c.dernierMois.erreur ? ` : ${c.dernierMois.erreur}` : ''}` : null),
          ligne('Prélèvement refusé', c.restitution && c.restitution.statut === 'echec' ? `matériel non rendu${c.restitutionErreur ? ` : ${c.restitutionErreur}` : ''}` : null),
          ligne('Contesté', (c.contestations || []).length ? c.contestations.map((x) => `${euros(x.montant)} le ${jour(x.le)}`).join(', ') : null)))),
  ].filter(Boolean));
  if (c.offerte) {
    factures.replaceChildren(h('p', { class: 'muted small' }, 'Commande offerte : aucun paiement.'));
    return;
  }
  try {
    const r = await appeler('gestionCommande', { commande: c.id });
    r.factures = r.factures || [];
    r.paiements = r.paiements || [];
    const table = h('table');
    remplirTable(table, [{ titre: 'Date' }, { titre: 'N°' }, { titre: 'Détail' }, { titre: 'Montant', n: 1 }, { titre: 'Statut' }, { titre: '' }],
      r.factures.sort((a, b) => b.le - a.le).map((f) => {
        const [s, cl] = STATUTS_FACTURE[f.statut] || [f.statut, ''];
        return [jour(f.le), f.numero || '—', f.lignes, euros(f.total), badge(s, cl),
          f.lienPdf ? h('a', { href: f.lienPdf, target: '_blank', rel: 'noopener' }, 'PDF') : ''];
      }), { vide: 'Aucune facture pour cette commande.' });
    // Paiements sans facture (tablette non rendue) et remboursements.
    const autres = r.paiements.filter((p) => !p.facture || p.rembourse);
    const table2 = h('table');
    if (autres.length) {
      remplirTable(table2, [{ titre: 'Date' }, { titre: 'Paiement' }, { titre: 'Montant', n: 1 }, { titre: 'Remboursé', n: 1 }, { titre: '' }],
        autres.map((p) => [jour(p.le), p.description || (p.facture ? 'Abonnement' : 'Paiement'), euros(p.montant),
          p.rembourse ? euros(p.rembourse) : '', p.recu ? h('a', { href: p.recu, target: '_blank', rel: 'noopener' }, 'Reçu') : '']));
    }
    const paye = r.paiements.filter((p) => p.statut === 'succeeded').reduce((s, p) => s + p.montant - (p.rembourse || 0), 0);
    // Abonnement introuvable chez Stripe : en général une commande de test, ou un abonnement effacé de Stripe.
    const inconnue = r.erreur && /No such/i.test(r.erreur);
    if (inconnue || (!r.factures.length && !r.paiements.length)) {
      factures.replaceChildren(h('p', { class: 'muted small' }, inconnue
        ? 'Stripe ne retrouve pas l\'abonnement de cette commande (commande de test, ou abonnement effacé dans Stripe) : aucun paiement à afficher.'
        : r.erreur || 'Aucun paiement pour l\'instant.'));
      return;
    }
    // Ce que Stripe attend encore : dit dans le bloc « Impayé » du haut (montant, depuis quand, quelle facture).
    const dues = r.factures.filter((f) => f.statut === 'open');
    if (impaye && dues.length) {
      const premiere = dues.reduce((a, f) => (f.le < a.le ? f : a));
      impaye.montant(`${euros(dues.reduce((n, f) => n + f.total, 0))} à payer depuis le ${jour(premiere.le)}${dues.length === 1 && premiere.numero ? ` (facture ${premiere.numero})` : dues.length > 1 ? ` (${dues.length} factures)` : ''}.`);
    }
    // Une ligne en gras qui compte les prélèvements, puis chaque tableau sous son titre (tests du 30/11 : une facture
    // et son paiement, l'un sous l'autre sans titre, se lisaient comme deux prélèvements).
    const reussis = r.paiements.filter((p) => p.statut === 'succeeded');
    factures.replaceChildren(...[r.erreur ? h('p', { class: 'muted small' }, r.erreur) : null,
      h('p', { class: 'total-paiements' }, h('strong', {}, `${pluriel(reussis.length, 'prélèvement')} · ${euros(paye)} payés au total`)),
      r.factures.length ? h('h3', { class: 'titre-table' }, 'Factures') : null,
      r.factures.length ? h('div', { class: 'table cartes' }, table) : null,
      autres.length ? h('h3', { class: 'titre-table' }, 'Paiements sans facture et remboursements') : null,
      autres.length ? h('div', { class: 'table cartes' }, table2) : null].filter(Boolean));
  } catch (e) {
    // Jamais le texte brut de l'erreur : un mot humain et « Réessayer » (relecture du 28/10).
    console.warn('Factures de la commande', e);
    factures.replaceChildren(h('p', { class: 'muted small' }, 'Stripe ne répond pas pour le moment : les factures et paiements de cette commande ne peuvent pas être lus.'),
      h('button', { type: 'button', class: 'secondary', onclick: () => remplirCommande(c.id) }, 'Réessayer'));
  }
}

// Actions rares ou définitives de la commande, rangées dans le ⋮ ; chacune s'explique dans sa confirmation.
let actionCommandeEnCours = false; // une action du ⋮ à la fois : un double appui ne lance pas deux appels
async function lancerActionCommande(faire) {
  {
    if (actionCommandeEnCours) return;
    actionCommandeEnCours = true;
    try {
      annonceCommande = await faire();
      commandeAffichee = null;
      fixerDonnees(await patienter('Mise à jour de la page…', () => lireDonnees(true)));
      afficherTout();
      signalerChangement();
    } catch (e) {
      if (e !== 'non') prevenir(messageErreur(e));
    } finally {
      actionCommandeEnCours = false;
    }
  }
}
function menuCommande(c, zoneRemplacement, etiquette) {
  const lancer = lancerActionCommande;
  // Tablette entrée dans la famille : avant, le colis est en route (« Colis revenu » s'il revient jamais retiré).
  const enCours = c.fid && tabletteDansLaFamille(c) && !c.offerte && !c.resiliationLe && ['actif', 'impaye', 'suspendu', 'active', 'trialing', 'past_due'].includes(c.abonnement);
  // Pendant les 30 jours après la réception : « Annuler la commande » (rien à payer, tout remboursé au
  // retour) ; ensuite seulement « Arrêter l'abonnement » (fin du mois, dernier mois prélevé).
  const annulable = enCours && annulableApresEnvoi(c);
  const enPause = c.pause && c.pause.jusqua > Date.now();
  const items = [
    ['a-preparer', 'paiement-en-attente'].includes(c.expedition)
      ? { libelle: 'Annuler la commande', danger: true, faire: () => lancer(() => annulerCommande(c)) } : null,
    annulable ? { libelle: 'Annuler la commande (30 jours)', danger: true, faire: () => lancer(() => annulerApresEnvoi(c)) } : null,
    c.expedition === 'envoyee' && !tabletteDansLaFamille(c) && c.remise !== 'main-propre'
      ? { libelle: 'Colis revenu (jamais retiré)', danger: true, faire: () => lancer(() => colisRevenu(c)) } : null,
    enCours && !annulable
      ? { libelle: 'Arrêter l\'abonnement', danger: true, faire: () => lancer(() => arreterAbonnement(c)) } : null,
    // Retour demandé par le client avant la date d'arrêt : Papote peut encore reprendre (annulerResiliation l'annule).
    c.fid && c.resiliationLe && c.resiliationLe > Date.now()
      && (!c.restitution || (c.restitution.anticipe && c.restitution.statut === 'attendue' && !c.restitution.mainPropreLe))
      ? { libelle: 'Reprendre l\'abonnement', faire: () => lancer(() => reprendreAbonnement(c)) } : null,
    enCours && !annulable && !enPause ? { libelle: 'Pause hospitalisation…', faire: () => lancer(() => pauseHospitalisation(c)) } : null,
    enPause ? { libelle: 'Reprendre les prélèvements', faire: () => lancer(() => reprendrePrelevements(c)) } : null,
    // A7 (Tanguy, 12/11) : la tablette n'est pas encore revenue, le client a besoin de quelques jours de plus.
    c.restitution && c.restitution.statut === 'attendue' && c.restitution.avant && !c.offerte
      ? { libelle: 'Laisser plus de temps (15 jours)', faire: () => lancer(() => plusDeTemps(c)) } : null,
    // A9 (Tanguy, 12/11) : un mois rendu au client (remplacement trop long d'une tablette vraiment en panne…).
    !c.offerte && String(c.id).startsWith('sub_') && c.expedition === 'envoyee'
      ? { libelle: 'Rembourser un mois (25 €)', faire: () => lancer(() => rembourserMois(c)) } : null,
    zoneRemplacement ? { libelle: 'Remplacer un élément du kit (cassé ou perdu)…', faire: () => {
      zoneRemplacement.hidden = false;
      zoneRemplacement.querySelector('select').focus();
    } } : null,
    // Retour en main propre : seulement ici, jamais proposé à la famille (Tanguy, 31/10). Le noter, c'est que la
    // tablette est déjà dans les mains de Papote (Tanguy, 4/11) : on enregistre le retour tout de suite, rien à facturer.
    c.restitution && ['attendue', 'echec'].includes(c.restitution.statut) && zoneReceptionAffichee
      ? { libelle: 'Reçue en main propre…', faire: () => zoneReceptionAffichee.ouvrir(true) } : null,
    // Retour PRÉVU en main propre (30/11, proposé après les tests : le client dit « je vous la rends samedi » et rien
    // ne permettait de le noter sans valider une réception). La date limite ne bouge pas : la confirmation le dit.
    c.restitution && c.restitution.statut === 'attendue' && !c.restitution.mainPropreLe
      ? { libelle: 'Retour prévu en main propre…', faire: () => lancer(async () => {
        const limite = c.restitution.avant && !c.offerte ? `\n\nLa date limite reste le ${jour(c.restitution.avant)} : passé ce jour, le matériel est prélevé. « Laisser plus de temps » dans ce menu la repousse de 15 jours.` : '';
        if (!await demander(`Noter un retour prévu en main propre ?\n\n${c.nom || 'Le client'} vous rendra la tablette en main. Le jour où vous l'avez, touchez « Matériel reçu ». Le client n'est pas prévenu.${limite}`, { oui: 'Noter le retour prévu' })) throw 'non';
        return retourEnMain(c, true);
      }) } : null,
    // Retour prévu en main propre : on peut encore revenir à Mondial Relay.
    c.restitution && ['attendue', 'echec'].includes(c.restitution.statut) && c.restitution.mainPropreLe
      ? { libelle: 'Retour par Mondial Relay', faire: () => lancer(() => retourEnMain(c, false)) } : null,
    etiquette ? { libelle: 'Créer l\'étiquette de retour', faire: () => lancer(async () => {
      if (!await demander(`Créer l'étiquette de retour ?\n\nUne étiquette Mondial Relay est envoyée à ${c.email || 'ce client'}.`, { oui: 'Créer et envoyer' })) throw 'non';
      const r = await patienter('Création de l\'étiquette de retour…', () => appeler('gestionEtiquette', { commande: c.id, sens: 'retour' }));
      return r.envoyee ? 'Étiquette de retour créée et envoyée au client.' : 'Étiquette de retour créée (pas d\'e-mail client connu).';
    }) } : null,
  ].filter(Boolean);
  return items.length ? menuPoints(items, `Actions pour la commande ${codeCommande(c.code)}`) : null;
}

let zoneReceptionAffichee = null; // « Matériel reçu » de la commande affichée (aussi ouvert par « Reçue en main propre »)
let annonceCommande = null; // Résultat de la dernière action, affiché en haut de la page commande rechargée.

// « Couverture à vérifier » (proposé le 10/11, validé par Tanguy le 12/11) : petite commune, commande acceptée sur la
// ville seule, ou adresse près d'une zone sans bonne 4G Bouygues. Tanguy regarde la carte de l'ARCEP « Mon réseau
// mobile » à l'adresse du proche (copiée d'un appui), puis coche « Vu ». La carte ne se centre pas d'elle-même.
const RAISONS_COUVERTURE = {
  'commune-seule': () => 'commande acceptée sur la ville seule, sans la rue',
  'petite-commune': (v) => `petite commune${v.commune ? ` (${v.commune}${Number.isFinite(v.population) ? `, ${v.population.toLocaleString('fr-FR')} habitants` : ''})` : ''}`,
  'bord-de-zone': () => 'adresse à moins de 200 m d\'une zone sans bonne 4G Bouygues',
  'population-inconnue': () => 'nombre d\'habitants inconnu (service de l\'IGN indisponible au paiement)',
};
function blocCouverture(c) {
  const v = c.couvertureAVerifier;
  const raisons = (v.raisons || []).map((r) => (RAISONS_COUVERTURE[r] ? RAISONS_COUVERTURE[r](v) : r));
  const adresse = c.proche && c.proche.adresse;
  const copier = adresse ? h('button', { type: 'button', class: 'secondary small-btn', onclick: async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(adresse); b.textContent = 'Adresse copiée'; } catch (_) { b.textContent = 'Copie impossible : sélectionnez l\'adresse'; }
    setTimeout(() => { b.textContent = 'Copier l\'adresse'; }, 2500);
  } }, 'Copier l\'adresse') : null;
  const vu = !!c.couvertureVueLe;
  // Fenêtres claires (29/11) : plus de case qui enregistre dès qu'on la coche ; un bouton dit ce qu'il fait.
  const noter = async (voulu, b) => {
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await appeler('gestionCommande', { commande: c.id, action: 'couvertureVue', vu: voulu });
      commandeAffichee = null;
      fixerDonnees(await lireDonnees(true));
      afficherTout();
      signalerChangement();
    } catch (e) {
      b.disabled = false;
      boutonCharge(b, false);
      prevenir(messageErreur(e));
    }
  };
  // Épuration du 24/11 : une fois vérifiée, il ne reste qu'une ligne (« Revoir » rouvre le détail).
  if (vu) return h('div', { class: 'alerte-couverture vue' }, h('span', {}, `Couverture 4G vérifiée le ${jour(c.couvertureVueLe)}`),
    h('button', { type: 'button', class: 'action-directe', 'aria-label': 'Revoir la couverture 4G', onclick: (e) => noter(false, e.currentTarget) }, 'Revoir'));
  const pourquoi = raisons.join(', ');
  return h('div', { class: 'alerte-couverture', role: 'status' },
    h('strong', {}, 'Couverture 4G à vérifier avant l\'envoi'),
    pourquoi ? h('p', {}, pourquoi.charAt(0).toUpperCase() + pourquoi.slice(1) + '.') : null,
    adresse ? h('p', {}, h('b', { class: 'selectionnable' }, adresse)) : h('p', {}, 'Adresse du proche inconnue.'),
    h('div', { class: 'boutons-couverture' },
      h('a', { class: 'secondary small-btn', href: v.carte || 'https://monreseaumobile.arcep.fr/', target: '_blank', rel: 'noopener' }, 'Carte de l\'ARCEP'),
      copier,
      h('a', { class: 'secondary small-btn', href: 'https://www.cartoradio.fr/', target: '_blank', rel: 'noopener' }, 'Antennes')),
    h('p', { class: 'small' }, 'Sur la carte : Bouygues Telecom, 4G, puis collez l\'adresse.'),
    h('div', { class: 'boutons-couverture-fin' }, h('button', { type: 'button', class: 'primary small-btn', onclick: (e) => noter(true, e.currentTarget) }, 'La couverture est bonne')));
}

async function retourEnMain(c, main) {
  await patienter(main ? 'Retour en main propre…' : 'Retour par Mondial Relay…',
    () => appeler('gestionCommande', { commande: c.id, action: 'retourEnMain', main }));
  return main ? 'Retour en main propre noté : récupérez la tablette, puis « Matériel reçu ». Le client n\'est pas prévenu.'
    : 'Retour par Mondial Relay : le client garde son QR code dans l\'appli.';
}

async function annulerCommande(c) {
  if (!await demander(`Annuler la commande ${codeCommande(c.code)} de ${c.nom || c.email || 'ce client'} ?\n\n${c.offerte
    ? 'La tablette n\'est pas encore partie : la commande est annulée et la tablette mise de côté revient au stock.'
    : 'La tablette n\'est pas encore partie : l\'abonnement s\'arrête, tout ce qui a été payé est remboursé, la tablette mise de côté revient au stock et le client reçoit un e-mail.'}`, { oui: 'Annuler la commande', non: 'Garder la commande', danger: true })) throw 'non';
  const r = await patienter('Annulation de la commande…', () => appeler('gestionAnnulerCommande', { commande: c.id }));
  return [`Commande annulée.`, r.stripeIntrouvable ? 'Stripe ne connaissait pas son abonnement (commande de test ?) : rien à rembourser, pas d\'e-mail au client.' : null,
    r.rembourse ? `${euros(r.rembourse)} remboursés.` : null,
    r.mailEnvoye ? 'Le client a reçu un e-mail.' : null].filter(Boolean).join(' ');
}

// Colis jamais retiré au relais et revenu chez Papote (A3) : la commande est annulée et remboursée, la tablette revient.
async function colisRevenu(c) {
  if (!await demander(`Le colis de ${c.nom || c.email || 'ce client'} est revenu sans avoir été retiré ?\n\nLa commande ${codeCommande(c.code)} est annulée, tout ce qui a été payé est remboursé, et la tablette passe « Revenue, à vérifier ».`,
    { oui: 'Colis revenu : annuler', non: 'Garder la commande', danger: true })) throw 'non';
  const r = await patienter('Annulation de la commande…', () => appeler('gestionAnnulerCommande', { commande: c.id, colisRevenu: true }));
  return ['Commande annulée, colis revenu.', r.rembourse ? `${euros(r.rembourse)} remboursés.` : null,
    r.mailEnvoye ? 'Le client a reçu un e-mail.' : null].filter(Boolean).join(' ');
}

// Date limite pour « Annuler la commande » une fois la tablette partie : 30 jours après la réception
// (la vraie si on la connaît, sinon envoi + 3 jours). Même règle que limiteRetractation (functions/abonnement.js).
function limiteAnnulation(c) {
  const recue = c.preparation && c.preparation.recuLe;
  const reception = recue || (c.envoyeeLe ? c.envoyeeLe + 3 * 864e5 : 0);
  return Math.max(c.creeLe || 0, reception) + 30 * 864e5;
}
const annulableApresEnvoi = (c) => c.expedition === 'envoyee' && !c.retractation && !c.restitution && Date.now() <= limiteAnnulation(c);

async function annulerApresEnvoi(c) {
  if (!await demander(`Annuler la commande ${codeCommande(c.code)} de ${c.nom || c.email || 'ce client'} ?\n\nLa tablette est chez le client depuis moins de 30 jours (jusqu'au ${jour(limiteAnnulation(c))}) : l'abonnement s'arrête tout de suite, rien n'est prélevé, et tout ce qui a été payé (60 € compris) est remboursé dès que la tablette revient. Le client reçoit l'étiquette de retour par e-mail.`,
    { oui: 'Annuler la commande', non: 'Garder la commande', danger: true })) throw 'non';
  // La commande ouverte est transmise (commande: c.id) : une famille peut avoir deux commandes, le serveur ne doit pas
  // deviner laquelle d'après « l'abonnement de la famille » (audit du 30/10, cas 8X9K-EB7T / EJ4N-DVBA).
  const r = await patienter('Annulation de la commande…', () => appeler('retracter', { fid: c.fid, commande: c.id }));
  return `Commande annulée. ${euros(r.montant)} seront remboursés au retour de la tablette.`;
}

// « 15/12/2026 » ou « 15/12 » → millisecondes (midi), ou null.
function dateReprise(t) {
  const m = String(t || '').trim().match(/^(\d{1,2})[/. -](\d{1,2})(?:[/. -](\d{2,4}))?$/);
  if (!m) return null;
  const n = new Date();
  let annee = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : n.getFullYear();
  let d = new Date(annee, Number(m[2]) - 1, Number(m[1]), 12);
  if (!m[3] && d < n) d = new Date(++annee, Number(m[2]) - 1, Number(m[1]), 12);
  return d.getDate() === Number(m[1]) ? d.getTime() : null;
}

async function pauseHospitalisation(c) {
  // Règle de Tanguy (12/11, A8) : un mois pendant lequel la tablette est en pause hospitalisation plus de 2 semaines
  // n'est pas prélevé, le dernier mois à l'arrêt compris. Le serveur fait le calcul (pauseHospitalisation).
  const prochain = c.prochainPrelevement && c.prochainPrelevement > Date.now() ? `\nProchain prélèvement prévu : ${jour(c.prochainPrelevement)}.` : '';
  const saisie = await saisir(`Pause pour hospitalisation de ${c.famille || c.nom || 'ce client'} (justificatif reçu).\n\nUn mois qui compte plus de 2 semaines d'hospitalisation n'est pas prélevé (le dernier mois à l'arrêt compris). Papote fait le calcul ; la tablette continue de marcher.${prochain}\n\nDate de sortie prévue (JJ/MM/AAAA) :`, '', { oui: 'Mettre en pause' });
  if (saisie == null || saisie === false) throw 'non';
  const jusqua = dateReprise(saisie);
  if (!jusqua) throw new Error('Date illisible : écrivez par exemple 15/12/2026.');
  const r = await patienter('Hospitalisation notée…', () => appeler('pauseHospitalisation', { commande: c.id, jusqua }));
  return `Hospitalisation notée jusqu'au ${jour(jusqua)}. ${r && r.prochainOffert ? 'Le prochain prélèvement est annulé (plus de 2 semaines dans le mois).' : 'Le prochain prélèvement reste dû pour l\'instant (moins de 2 semaines dans le mois) ; Papote recalcule chaque matin.'}`;
}

// A7 : 15 jours de plus pour rendre la tablette. La date vue est envoyée : un double appui ne repousse qu'une fois.
async function plusDeTemps(c) {
  if (!await demander(`Laisser 15 jours de plus à ${c.nom || c.email || 'ce client'} pour renvoyer la tablette ?\n\nDate limite actuelle : ${jour(c.restitution.avant)}. Le matériel non rendu ne sera prélevé qu'après la nouvelle date ; le rappel repart 7 jours avant.`, { oui: 'Laisser 15 jours de plus' })) throw 'non';
  const r = await patienter('Nouvelle date limite…', () => appeler('gestionCommande', { commande: c.id, action: 'plusDeTemps', avant: c.restitution.avant }));
  return `Nouvelle date limite du retour : ${jour(r.avant)}.`;
}

// A9 : 25 € remboursés sur le dernier mois payé (une seule fois par mois payé, même en double appui).
async function rembourserMois(c) {
  if (!await demander(`Rembourser un mois (25 €) à ${c.nom || c.email || 'ce client'} ?\n\nLe remboursement est fait sur son dernier mois payé, par Stripe, sur le même moyen de paiement.`, { oui: 'Rembourser 25 €' })) throw 'non';
  const r = await patienter('Remboursement en cours…', () => appeler('gestionCommande', { commande: c.id, action: 'rembourserMois' }));
  return r.deja ? `Ce mois était déjà remboursé (${euros(r.montant)}) : rien de plus.` : `${euros(r.montant)} remboursés sur le dernier mois payé.`;
}

async function reprendrePrelevements(c) {
  if (!await demander(`Fin de l'hospitalisation de ${c.famille || c.nom || 'ce client'} aujourd'hui ?\n\nLes jours déjà passés à l'hôpital comptent encore pour le mois en cours.`, { oui: 'Reprendre' })) throw 'non';
  await patienter('Reprise des prélèvements…', () => appeler('pauseHospitalisation', { commande: c.id, jusqua: null }));
  return 'Hospitalisation finie : les prélèvements reprennent.';
}

async function arreterAbonnement(c) {
  if (!await demander(`Arrêter l'abonnement de ${c.nom || c.email || 'ce client'} ?\n\nComme si le client résiliait lui-même dans l'appli : l'abonnement prend fin à la fin du mois en cours, prélevé à l'arrêt.`, { oui: 'Arrêter l\'abonnement', non: 'Garder', danger: true })) throw 'non';
  // L'abonnement de cette commande, même si la famille en a un autre (Tanguy, 30/10).
  const r = await patienter('Arrêt de l\'abonnement…', () => appeler('resilierAbonnement', { fid: c.fid, commande: c.id, par: 'papote' }));
  return `Abonnement arrêté : il prend fin le ${jour(r.le)}.`;
}

async function reprendreAbonnement(c) {
  const retour = c.restitution ? '\n\nLe retour de la tablette demandé par le client est annulé aussi (son QR code de retour, s\'il n\'est pas encore déposé).' : '';
  if (!await demander(`Reprendre l'abonnement de ${c.nom || c.email || 'ce client'} ?\n\nL'arrêt prévu le ${jour(c.resiliationLe)} est annulé : l'abonnement continue comme avant et le client reçoit un e-mail.${retour}`, { oui: 'Reprendre' })) throw 'non';
  await patienter('Reprise de l\'abonnement…', () => appeler('annulerResiliation', { fid: c.fid, commande: c.id }));
  return 'Abonnement repris : il continue comme avant.';
}

// Colis de retour : n° de suivi (lien Mondial Relay) et où il en est, mis à jour chaque nuit.
const ETAPES_COLIS = { 'Delivered': 'arrivé chez Papote', 'Awaiting customer pickup': 'au point relais', 'En route to sorting center': 'en route',
  'Being sorted': 'au centre de tri', 'Driver en route': 'en livraison', 'Ready to send': 'étiquette créée, pas encore déposé',
  'Announced': 'étiquette créée, pas encore déposé' };
function suiviRetourDe(c) {
  const r = c.etiquettes && c.etiquettes.retour;
  if (!r || !r.colis) return null;
  const etape = r.livre ? 'arrivé chez Papote' : r.etape ? (ETAPES_COLIS[r.etape] || r.etape) : 'étiquette créée, pas encore déposé';
  const numero = r.lienSuivi ? h('a', { href: r.lienSuivi, target: '_blank', rel: 'noopener' }, r.suivi || 'Suivre le colis') : (r.suivi || null);
  return [badge(etape, r.livre ? 'ok' : 'info'), numero ? ' ' : null, numero];
}

// Étiquettes Sendcloud de la commande, en liens PDF.
function etiquettesDe(c) {
  const e = c.etiquettes || {};
  const liens = [['aller', 'Envoi'], ['retour', 'Retour']].filter(([k]) => e[k] && e[k].url)
    .map(([k, nom]) => h('a', { href: e[k].url, target: '_blank', rel: 'noopener' }, `${nom} du ${jour(e[k].le)}`));
  return liens.length ? liens.flatMap((a, i) => (i ? [' · ', a] : [a])) : null;
}

// Matériel revenu : ce qui manque est prélevé au client (tabletteRendue, index.js), la tablette passe
// « Revenue » (à vérifier) ou « Perdue » si elle manque.
const PRIX_MATERIEL = { tablette: 130, chargeur: 10 };
function zoneMaterielRecu(c, t) {
  const cases = [['tablette', 'la tablette'], ['chargeur', 'le chargeur et son câble']]
    .map(([k, v]) => h('label', { class: 'case' }, h('input', { type: 'checkbox', value: k }), ` ${v} (${PRIX_MATERIEL[k]} €)`));
  const msg = h('p', { class: 'small error', hidden: true });
  const titre = h('strong', {}, 'Colis de retour reçu. ');
  let enMain = false;
  const zone = h('div', { class: 'zone-remplacement no-print', hidden: true },
    h('p', {}, titre, c.offerte ? 'Cochez ce qui manque (commande offerte : rien n\'est prélevé).' : 'Cochez ce qui manque, ce sera prélevé au client :'),
    c.restitution && c.restitution.statut === 'facturee' ? h('p', { class: 'small' }, 'Le matériel non rendu a déjà été prélevé : il sera remboursé au client en enregistrant le retour.') : null,
    ...cases, msg);
  zone.ouvrir = (main) => {
    enMain = main;
    titre.textContent = main ? 'Tablette reçue en main propre. ' : 'Colis de retour reçu. ';
    zone.hidden = false;
    (zone.querySelector('input') || valider).focus();
  };
  const valider = h('button', { type: 'button', class: 'primary small-btn' }, 'Enregistrer le retour');
  valider.addEventListener('click', async () => {
    const manquants = [...zone.querySelectorAll('input:checked')].map((i) => i.value);
    const total = c.offerte ? 0 : manquants.reduce((s, m) => s + PRIX_MATERIEL[m], 0);
    if (!await demander(total
      ? `Prélever ${total} € à ${c.email || 'ce client'} pour le matériel manquant (${manquants.join(', ')}) ?`
      : manquants.length ? `Noter comme manquant : ${manquants.join(', ')} ?` : 'Tout le matériel est bien revenu ?', { oui: 'Enregistrer' })) return;
    valider.disabled = true;
    msg.hidden = true;
    try {
      const r = await patienter('Enregistrement du retour…', async () => {
        if (enMain && !(c.restitution && c.restitution.mainPropreLe)) await appeler('gestionCommande', { commande: c.id, action: 'retourEnMain', main: true });
        const res = await appeler('tabletteRendue', { commande: c.id, manquants });
        if (t) await appeler('gestionStock', { action: 'modifier', id: t.id, champs: { etat: manquants.includes('tablette') ? 'perdue' : 'revenue' } }).catch(() => null);
        fixerDonnees(await lireDonnees(true));
        return res;
      });
      annonceCommande = r && r.erreur ? `Prélèvement refusé : ${r.erreur}. À relancer depuis Stripe.`
        : c.restitution && c.restitution.statut === 'facturee' ? 'Retour enregistré : le matériel prélevé est remboursé au client.'
        : `Retour enregistré.${t && !manquants.includes('tablette') ? ' La tablette est à vérifier avant de repartir.' : ''}`;
      commandeAffichee = null;
      afficherTout();
      signalerChangement();
    } catch (e) {
      msg.hidden = false;
      msg.textContent = messageErreur(e);
      valider.disabled = false;
    }
  });
  zone.append(h('div', { class: 'boutons' }, valider,
    h('button', { type: 'button', class: 'secondary small-btn', onclick: () => { zone.hidden = true; } }, 'Annuler')));
  return zone;
}

// Étiquette de retour Sendcloud (élément remplacé, fin de contrat) : envoyée au client par e-mail.
function boutonEtiquetteRetour(c, plein) {
  const msg = h('p', { class: 'small muted', hidden: true });
  const bouton = h('button', { type: 'button', class: `${plein ? 'primary' : 'secondary'} small-btn` }, 'Étiquette de retour au client');
  bouton.addEventListener('click', async () => {
    if (!await demander(`Créer l'étiquette de retour ?\n\nUne étiquette Mondial Relay est envoyée à ${c.email || 'ce client'}.`, { oui: 'Créer et envoyer' })) return;
    const fenetre = window.open('', '_blank');
    bouton.disabled = true;
    msg.hidden = false;
    msg.className = 'small muted';
    msg.textContent = '';
    try {
      const r = await patienter('Création de l\'étiquette de retour…', async () => {
        const res = await appeler('gestionEtiquette', { commande: c.id, sens: 'retour' });
        fixerDonnees(await lireDonnees(true));
        return res;
      });
      if (fenetre) fenetre.location = r.url;
      msg.textContent = r.envoyee ? 'Étiquette créée et envoyée au client.' : 'Étiquette créée (pas d\'e-mail client connu).';
    } catch (err) {
      if (fenetre) fenetre.close();
      msg.className = 'small error';
      msg.textContent = messageErreur(err);
      bouton.disabled = false;
    }
  });
  return h('div', { class: 'bouton-message no-print' }, bouton, msg);
}

// Client qui a perdu son code de commande (pour relier la tablette avec une autre adresse e-mail).
function boutonRenvoyerCode(c) {
  const msg = h('p', { class: 'small muted', hidden: true });
  const bouton = h('button', { type: 'button', class: 'secondary small-btn' }, 'Renvoyer le code au client');
  bouton.addEventListener('click', async () => {
    const email = await saisir('Adresse e-mail où envoyer le code de commande :', c.email || '');
    if (email == null) return;
    bouton.disabled = true;
    msg.hidden = false;
    msg.className = 'small muted';
    try {
      const r = await patienter('Envoi du code…', () => appeler('gestionRenvoyerCode', { commande: c.id, email }));
      msg.textContent = `Code envoyé à ${r.a}.`;
    } catch (err) {
      msg.className = 'small error';
      msg.textContent = messageErreur(err);
    }
    bouton.disabled = false;
  });
  return h('div', { class: 'remplacement no-print' }, bouton, msg);
}

// Carte SIM de la tablette d'un client, cliquable vers sa fiche.
function simDuKit(t) {
  if (!t || !t.sim) return null;
  const l = t.simId && donnees.sims.find((x) => x.id === t.simId);
  const texte = [t.sim, l && l.iccid ? `ICCID ${fin4(l.iccid)}` : null, t.simOperateur].filter(Boolean).join(' · ');
  return l ? h('button', { type: 'button', class: 'link', onclick: () => ouvrirSim(l.id) }, texte) : texte;
}

// Remplacer un élément du kit chez le client : tablette, carte SIM ou accessoire.
function formulaireRemplacement(c, t) {
  const choix = h('select', { 'aria-label': 'Élément à remplacer' },
    h('option', { value: '' }, 'Remplacer…'),
    h('option', { value: 'tablette' }, 'la tablette'),
    h('option', { value: 'sim' }, 'la carte SIM'),
    h('option', { value: 'accessoire' }, 'un accessoire'));
  const nouveau = h('select', { 'aria-label': 'Remplacé par', hidden: true });
  // Raison du remplacement de la tablette (Tanguy, 11/11) : même barème que functions/abonnement.js (montantRemplacement).
  const prixPerte = 140;
  const RAISONS = { panne: 0, casse: 130, perte: prixPerte };
  const gratuit = (r) => c.offerte || !RAISONS[r];
  const raison = h('select', { 'aria-label': 'Raison du remplacement', hidden: true },
    h('option', { value: '' }, 'Raison…'),
    h('option', { value: 'panne' }, 'Panne (gratuit)'),
    h('option', { value: 'casse' }, c.offerte ? 'Casse (offerte : gratuit)' : 'Casse (130 €)'),
    h('option', { value: 'perte' }, c.offerte ? 'Perte ou vol (offerte : gratuit)' : `Perte ou vol (${prixPerte} €)`));
  const motif = h('input', { placeholder: 'Motif (ex. écran cassé)', hidden: true });
  const bouton = h('button', { type: 'submit', class: 'secondary small-btn', hidden: true }, 'Remplacer');
  const msg = h('p', { class: 'small muted', hidden: true });
  const libres = {
    tablette: () => donnees.stock.filter(tabletteLibre)
      .map((x) => [x.id, [x.ref, x.numero || (x.ref ? null : 'sans n° de série'), x.modele].filter(Boolean).join(' · ')]),
    sim: () => donnees.sims.filter((l) => !l.tablette && ['stock', 'active'].includes(l.statut) && (l.numero || l.iccid))
      .map((l) => [l.id, [l.numero || `ICCID ${fin4(l.iccid)}`, l.operateur].filter(Boolean).join(' · ')]),
    accessoire: () => donnees.accessoires.map((a) => [a.id, `${a.nom} (${a.quantite || 0} en stock)`]),
  };
  const AIDE = {
    tablette: 'Panne : d\'abord le retour de la tablette en panne (étiquette envoyée au client) ; la nouvelle ne part qu\'une fois l\'ancienne reçue. Casse : la tablette actuelle passe « en retour » et sa carte SIM passe dans la nouvelle. Perte ou vol : elle passe « perdue », et la nouvelle part avec sa propre carte SIM. Casse, perte ou vol : prélevé au client avant l\'envoi.',
    sim: 'L\'ancienne carte passe « suspendue » : pense à la résilier chez l\'opérateur.',
    accessoire: 'L\'accessoire sort du stock.',
  };
  choix.addEventListener('change', () => {
    const k = choix.value;
    const options = k ? libres[k]() : [];
    nouveau.replaceChildren(...(options.length ? options.map(([v, x]) => h('option', { value: v }, x))
      : [h('option', { value: '' }, 'Rien de disponible en stock')]));
    for (const el of [nouveau, motif, bouton, msg]) el.hidden = !k;
    raison.hidden = k !== 'tablette';
    msg.className = 'small muted';
    msg.textContent = k ? AIDE[k] : '';
  });
  // Panne (Tanguy, 12/11, A9) : 1er temps « Demander le retour » (pas de nouvelle tablette à choisir), puis, l'ancienne
  // reçue, « Ancienne reçue : envoyer la nouvelle ».
  const attenteRetour = !!(c.remplacement && c.remplacement.statut === 'attente-retour');
  const panneSansNouvelle = () => choix.value === 'tablette' && raison.value === 'panne' && !attenteRetour;
  const majPanne = () => {
    if (choix.value !== 'tablette') { bouton.textContent = 'Remplacer'; return; }
    nouveau.hidden = panneSansNouvelle();
    bouton.textContent = raison.value !== 'panne' ? 'Remplacer' : attenteRetour ? 'Ancienne reçue : envoyer la nouvelle' : 'Demander le retour (panne)';
  };
  raison.addEventListener('change', majPanne);
  choix.addEventListener('change', majPanne);
  const form = h('form', { class: 'remplacement no-print' }, choix, raison, nouveau, motif, bouton, msg);
  // Tablette en panne déjà attendue : le formulaire s'ouvre sur le 2e temps.
  if (attenteRetour) {
    choix.value = 'tablette';
    choix.dispatchEvent(new Event('change'));
    raison.value = 'panne';
    majPanne();
  }
  let enCours = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enCours || (!nouveau.value && !panneSansNouvelle())) return;
    const tablette = choix.value === 'tablette';
    const panne = tablette && raison.value === 'panne';
    if (tablette && !raison.value) {
      msg.className = 'small error';
      msg.textContent = 'Choisissez la raison : panne, casse, ou perte et vol.';
      raison.focus();
      return;
    }
    enCours = true;
    bouton.disabled = true;
    if (tablette && !gratuit(raison.value) && !await demander(`Prélever ${RAISONS[raison.value]} € à ${c.email || 'ce client'} (${raison.value === 'casse' ? 'tablette cassée' : 'tablette perdue ou volée'}), puis envoyer la nouvelle tablette ?\n\nSi la banque refuse, rien n'est remplacé.`, { oui: `Prélever ${RAISONS[raison.value]} €` })) {
      enCours = false;
      bouton.disabled = false;
      return;
    }
    // Ouverte avant toute attente, sinon le navigateur la bloque : elle recevra l'étiquette d'envoi.
    const fenetre = panne && !attenteRetour ? null : window.open('', '_blank');
    msg.className = 'small muted';
    msg.textContent = panne && !attenteRetour ? 'Retour de la tablette en panne demandé…' : 'Remplacement en cours…';
    try {
      await patienter(tablette && !gratuit(raison.value) ? 'Prélèvement puis remplacement…' : panne && !attenteRetour ? 'Retour de la tablette en panne…' : 'Remplacement en cours…', () => appeler('gestionStock', {
        action: 'remplacer', commande: c.id, element: choix.value, nouveau: nouveau.value || null, motif: motif.value, ...(tablette ? { raison: raison.value } : {}),
        ...(panne && attenteRetour ? { ancienneRecue: true } : {}),
      }));
      // Étiquettes faites tout de suite : l'aller pour le colis de remplacement, le retour (envoyé au client par
      // e-mail) pour la tablette remplacée.
      msg.className = 'small muted';
      msg.textContent = 'Remplacement noté. Création des étiquettes chez Sendcloud…';
      // Perte ou vol : rien à renvoyer.
      // Panne : le retour d'abord (1er temps), l'envoi une fois l'ancienne reçue (2e temps).
      const sens = panne ? [attenteRetour ? 'aller' : 'retour'] : tablette && raison.value !== 'perte' ? ['aller', 'retour'] : ['aller'];
      const faites = [];
      for (const s of sens) {
        try {
          const r = await patienter('Création des étiquettes…', () => appeler('gestionEtiquette', { commande: c.id, sens: s }));
          faites.push([s, r.url]);
        } catch (err) {
          prevenir(`Étiquette ${s === 'aller' ? 'd\'envoi' : 'de retour'} impossible : ${messageErreur(err)}. Faites-la depuis la commande.`);
        }
      }
      const aller = faites.find(([s]) => s === 'aller');
      if (fenetre) { if (aller) fenetre.location = aller[1]; else fenetre.close(); }
      fixerDonnees(await patienter('Mise à jour de la page…', () => lireDonnees(true)));
      afficherTout();
      commandeAffichee = null;
      afficherFiche();
    } catch (err) {
      if (fenetre) fenetre.close();
      msg.className = 'small error';
      msg.textContent = messageErreur(err);
      bouton.disabled = false;
    } finally {
      enCours = false;
    }
  });
  return form;
}

const DERNIER_MOIS = { 'en-cours': 'en cours de prélèvement', 'en-attente': 'prélevé, en attente de la banque', fait: 'prélevé', echec: 'refusé par la banque' };

// Ce qu'il reste à faire sur la commande, d'après son état : [texte, bouton éventuel], ou null si rien.
function prochaineEtape(c, t) {
  const nom = t ? [t.ref, t.modele || t.numero].filter(Boolean).join(' ') : '';
  const r = c.etiquettes && c.etiquettes.retour;
  switch (etatCommande(c)) {
    case 'annulee': return null;
    case 'paiement': return ['attendre que la banque confirme le prélèvement SEPA. Ne rien envoyer avant.'];
    case 'a-envoyer': {
      if (t && t.etat === 'commandee') return [`attendre la tablette ${nom}, commandée chez le fournisseur et pas encore reçue. Ensuite : préparer l'envoi.`];
      const preparer = h('button', { type: 'button', class: 'primary small-btn', onclick: (e) => document.dispatchEvent(
        new CustomEvent('papote:preparer-envoi', { detail: { commande: c, bouton: e.currentTarget } })) },
      c.preparation && Object.keys(c.preparation.faits || {}).length ? 'Reprendre la préparation' : 'Préparer l\'envoi');
      // La 4G se vérifie sur la commande, avant le colis (30/11) : le Parcours le dit tant que ce n'est pas vu.
      const couverture = c.couvertureAVerifier && !c.couvertureVueLe ? 'vérifier d\'abord la couverture 4G (encadré en haut de la page), puis ' : '';
      return [couverture + (t ? 'préparer le colis : tablette, carte SIM, accessoires, étiquette Mondial Relay.'
        : 'choisir une tablette du stock pendant la préparation du colis.'), preparer];
    }
    case 'en-route': return [c.famillePreparee ? 'attendre que la tablette entre dans sa famille (allumée chez le client, ou QR code scanné par un proche).'
      : 'attendre que la famille relie la tablette avec son code de commande.', c.code ? boutonRenvoyerCode(c) : null];
    case 'active':
      if (c.resiliationLe) return [`l'abonnement s'arrête le ${jour(c.resiliationLe)}. Le client recevra alors l'étiquette pour rendre la tablette.`];
      if (estImpaye(c.abonnement)) return ['faire régler le client : voir « Impayé » en haut de la page.'];
      if (t && !t.jumeleeLe && c.envoyeeLe) return ['attendre que la tablette soit reliée à la famille.', c.code ? boutonRenvoyerCode(c) : null];
      return ['rien à faire, la tablette est chez le client.'];
    case 'retour':
      if (c.restitution.statut === 'a-recuperer') return ['reprendre la tablette et ses accessoires chez le proche, puis, sur la page de la tablette, « Modifier » et choisir « Revenue, à vérifier ».'];
      if (c.restitution.statut === 'echec') return ['la tablette n\'a pas été rendue et le prélèvement a échoué : contacter le client.'];
      if (c.restitution.mainPropreLe && !(r && r.colis)) return ['récupérer la tablette en main propre chez le client, puis « Matériel reçu ».'];
      return [r && r.colis ? 'attendre le colis de retour (suivi ci-dessus).' : 'envoyer au client l\'étiquette de retour (bouton en haut).'];
    default: return null;
  }
}

// Grandes étapes d'une commande, de la commande au retour de la tablette (seulement ce qui s'est passé).
function parcoursCommande(c) {
  // La commande ouvre toujours le parcours, même créée dans la même seconde que la réservation.
  const etapes = [[-Infinity, c.offerte ? `Commande offerte créée${c.famille ? ` pour la famille ${c.famille}` : ''}` : 'Commande passée', c.creeLe]];
  if (c.envoyeeLe) etapes.push([c.envoyeeLe, c.remise === 'main-propre' ? 'Tablette remise en main propre' : `Tablette envoyée${c.suivi ? ` (suivi ${c.suivi})` : ''}`]);
  for (const t of donnees.stock) {
    for (const x of t.historique || []) {
      if (!x.le || x.commande !== c.id) continue;
      if (x.remplacement || x.sim) {
        const quoi = x.sim ? `carte SIM ${x.sim}` : x.accessoires ? x.accessoires.join(', ') : `tablette ${t.numero || t.modele || ''}`;
        etapes.push([x.le, `Remplacement : ${quoi}${x.etat === 'en-retour' ? ' à récupérer' : ' envoyée'}${x.motif ? ` (${x.motif})` : ''}`]);
      } else if (x.etat !== 'envoyee') {
        const nom = [t.ref, t.modele || t.numero].filter(Boolean).join(' ');
        const texte = {
          commandee: `Tablette ${nom} réservée pour cette commande (commandée chez le fournisseur, pas encore reçue)`,
          'en-stock': `Tablette ${nom} mise de côté pour cette commande`,
          preparee: `Tablette ${nom} préparée`,
          'chez-client': `Tablette ${nom} chez le client`,
        }[x.etat] || `Tablette ${nom} : ${(donnees.etats[x.etat] || x.etat).toLowerCase()}`;
        etapes.push([x.le, texte]);
      }
    }
    // Jumelage réel : la tablette s'est reliée à la famille (pas seulement la famille choisie à la commande).
    if (t.commande === c.id && t.jumeleeLe) etapes.push([t.jumeleeLe, `Tablette reliée à la famille ${c.famille || ''}`.trim()]);
  }
  if (c.resiliationLe) etapes.push([null, `Abonnement arrêté, fin le ${jour(c.resiliationLe)}`]);
  if (c.expedition === 'annulee') etapes.push([null, 'Commande annulée']);
  if (c.restitution?.mainPropreLe) etapes.push([c.restitution.mainPropreLe, 'Retour en main propre prévu']);
  // La date du retour est une date limite, pas celle d'un événement : à la suite, dans le texte.
  if (c.restitution) etapes.push([null, `${RETOURS[c.restitution.statut] || c.restitution.statut}${c.restitution.avant && c.restitution.statut === 'attendue' ? `, à rendre avant le ${jour(c.restitution.avant)}` : ''}`]);
  if (c.remboursement) etapes.push([null, `${euros(c.remboursement.montant)} ${REMBOURSEMENTS[c.remboursement.statut] || c.remboursement.statut}`]);
  // Étapes sans date (jumelage, remboursement) à la suite des autres.
  return etapes.filter(([, texte]) => texte).sort((a, b) => (a[0] || Infinity) - (b[0] || Infinity));
}


export { preparerOfferte, STATUTS_FACTURE, ouvrirCommande, simDuKit };
