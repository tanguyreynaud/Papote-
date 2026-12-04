// gestion.js, chapitre 16 : Comptabilité
import { demander, prevenir, menuPoints, annoncer, boutonCharge, patienter, ligneModifiable } from '../dialogue.js';
import { appeler, donnees as lireDonnees, signalerChangement, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import {
  euros, jour, moisNom, pluriel, h, remplirTable, stat, filtresPastilles, nomEtDetail, badge,
} from './01-mise-en-forme.js';
import { csvMontant, csv } from './02-csv-pour-excel-separateur-virgule.js';
import { envoyerPieces, lienPiece } from './03-pieces-jointes.js';
import { afficherTout } from './06-chargement.js';
import { dansPeriode } from './07-periode.js';
import { ENCAISSEMENTS, totaux, depensesPeriode, recettes, bilanMensuel, etatTablette } from './08-calculs.js';
import { fin4, dateChamp, convertirEuros, saisieEnCours } from './12-lignes-sim.js';
import { exporterFactures } from './15-factures.js';
import { dateSaisie, enEuros, lierAfficherBilan, lierAfficherCompta, lierRemplirPageDepense } from './liens.js';
import { donnees, fixerDonnees, stripe, filtreDepenses, fixerFiltreDepenses } from './etat.js';

lierAfficherBilan(afficherBilan);
lierAfficherCompta(afficherCompta);
lierRemplirPageDepense(remplirPageDepense);

// ---------- Comptabilité ----------

function afficherBilan() {
  const t = totaux(stripe.mouvements, depensesPeriode());
  const abos = stripe.abonnements;
  const enCours = abos.filter((a) => ['active', 'trialing', 'past_due'].includes(a.statut));
  const mrr = enCours.filter((a) => a.statut !== 'trialing').reduce((s, a) => s + a.mensuel, 0);
  const commandes = donnees.commandes.filter((c) => dansPeriode(c.creeLe));
  // Quatre chiffres en haut (ce qui compte), le reste en lignes sur le côté.
  $('kpi-argent').replaceChildren(
    stat(euros(t.encaisse), 'encaissé', pluriel(stripe.mouvements.filter((m) => ENCAISSEMENTS.includes(m.nature)).length, 'paiement')),
    stat(euros(t.depenses), 'dépenses'),
    stat(euros(t.resultat), 'résultat', null, t.resultat < 0 ? 'neg' : null),
    stat(euros(mrr), 'revenu mensuel', 'abonnements payants'),
  );
  const detail = (texte, valeur, precision) => h('div', { class: 'ligne-kv' },
    h('span', {}, texte, precision ? h('small', {}, precision) : null), h('span', { class: 'n' }, valeur));
  $('kpi-activite').replaceChildren(
    detail('Remboursé', euros(t.rembourse)),
    detail('Frais Stripe', euros(t.frais)),
    detail('Net encaissé', euros(t.net)),
    detail('Abonnements en cours', String(enCours.length),
      `${enCours.filter((a) => a.statut === 'trialing').length} au premier mois · ${enCours.filter((a) => a.statut === 'past_due').length} impayé(s)`),
    detail('Commandes', String(commandes.length), `${commandes.filter((c) => c.formule === 'sim').length} tout compris`),
    detail('Abonnements terminés', String(abos.filter((a) => dansPeriode(a.finLe)).length)),
  );
  const montant = (c) => h('span', { class: c < 0 ? 'neg' : null }, euros(c));
  const mois = bilanMensuel();
  const sansMouvement = (l) => !l.encaisse && !l.rembourse && !l.frais && !l.depenses;
  remplirTable($('t-bilan'), [
    { titre: 'Mois' }, { titre: 'Encaissé', n: 1 }, { titre: 'Remboursé', n: 1 }, { titre: 'Frais Stripe', n: 1 },
    { titre: 'Net', n: 1 }, { titre: 'Dépenses', n: 1 }, { titre: 'Résultat', n: 1 },
  ], mois.map((l) => ({ classe: sansMouvement(l) ? 'mois-vide' : null, cellules: [moisNom(l.cle), euros(l.encaisse), euros(l.rembourse), euros(l.frais), euros(l.net),
    euros(l.depenses), montant(l.resultat)] })),
  { total: ['Total', euros(t.encaisse), euros(t.rembourse), euros(t.frais), euros(t.net), euros(t.depenses), montant(t.resultat)] });
  // Les mois sans aucun mouvement sont repliés (ils restent dans l'export et à l'impression).
  const vides = mois.filter(sansMouvement).length;
  const montrer = vides === mois.length || bilanVidesOuverts;
  $('t-bilan').classList.toggle('vides-caches', !montrer);
  $('bilan-vides').hidden = !vides || vides === mois.length;
  $('btn-bilan-vides').textContent = montrer ? 'Cacher les mois sans mouvement' : `Voir ${vides > 1 ? `les ${vides} mois` : 'le mois'} sans mouvement`;
}
let bilanVidesOuverts = false;
$('btn-bilan-vides').addEventListener('click', () => {
  bilanVidesOuverts = !bilanVidesOuverts;
  afficherBilan();
  // Les mois montrés ou cachés : le tableau arrive en fondu (même texte, seules des lignes se montrent : 03/12, fluide.js).
  $('t-bilan').tBodies[0]?.classList.add('adoucit');
});

const NATURES = {
  abonnement: 'Abonnement Papote',
  'tablette-non-rendue': 'Matériel non rendu',
  remboursement: 'Remboursement',
  litige: 'Contestation bancaire',
  virement: 'Virement vers la banque',
  frais: 'Frais Stripe',
  autre: 'Autre',
};

function numeroFacture(id) {
  const f = id && stripe.factures.find((x) => x.id === id);
  return f ? f.numero : '';
}

let fichierDepense = null; // dépense à laquelle ajouter une pièce
let boutonFichier = null; // bouton qui a ouvert le choix : sa roue tourne pendant l'envoi
const choixFichier = h('input', { type: 'file', accept: 'application/pdf,image/*', multiple: true, hidden: true });
document.body.append(choixFichier);
choixFichier.addEventListener('change', async () => {
  const fichiers = [...choixFichier.files];
  const bouton = boutonFichier;
  choixFichier.value = '';
  boutonFichier = null;
  if (!fichiers.length || !fichierDepense) return;
  boutonCharge(bouton, true);
  try {
    // Envoi visible même sans bouton (⋮ d'une ligne de tableau) : fenêtre « Envoi… » le temps de l'envoi.
    await patienter(fichiers.length > 1 ? `Envoi des ${fichiers.length} fichiers…` : 'Envoi du fichier…', () => envoyerPieces('depenses', fichierDepense, fichiers));
    fixerDonnees(await lireDonnees(true));
    afficherTout();
    annoncer(fichiers.length > 1 ? `${fichiers.length} fichiers ajoutés` : 'Fichier ajouté');
  } catch (e) {
    prevenir(messageErreur(e));
  } finally {
    boutonCharge(bouton, false);
  }
});

// Dépenses : filtre « Matériel » = les achats chez les vendeurs (ancien Stock > Achats). filtreDepenses : plus haut.
const estAchat = (d) => ['tablettes', 'materiel'].includes(d.categorie) || (d.materiel || []).length > 0;
const FILTRES_DEPENSES = {
  materiel: estAchat,
  verifier: (d) => d.aVerifier,
  'sans-piece': (d) => !(d.pieces || []).length && !d.justificatif,
};

function afficherCompta() {
  // La plus récente en haut (Tanguy, 19/11). Les exports (registre des achats) restent dans l'ordre des dates.
  const toutes = depensesPeriode().sort((a, b) => (b.date || 0) - (a.date || 0));
  if (filtreDepenses && !FILTRES_DEPENSES[filtreDepenses]) fixerFiltreDepenses('');
  const deps = filtreDepenses ? toutes.filter(FILTRES_DEPENSES[filtreDepenses]) : toutes;
  const nb = (k) => toutes.filter(FILTRES_DEPENSES[k]).length;
  filtresPastilles($('filtres-depenses'), [
    { valeur: '', libelle: 'Toutes', n: toutes.length },
    { valeur: 'materiel', libelle: 'Matériel', n: nb('materiel') },
    { valeur: 'verifier', libelle: 'À vérifier', n: nb('verifier') },
    { valeur: 'sans-piece', libelle: 'Sans justificatif', n: nb('sans-piece') },
  ], filtreDepenses, (v) => { fixerFiltreDepenses(v); afficherCompta(); });
  const etat = (d) => {
    if (d.aVerifier) return badge('à vérifier', 'ko');
    if (estAchat(d) && d.confirmation) return badge('facture attendue', 'info');
    if (!(d.pieces || []).length && !d.justificatif) return badge('sans justificatif', 'warn');
    return null;
  };
  remplirTable($('t-achats'), [
    { titre: 'Dépense' }, { titre: 'État' }, { titre: 'Date', classe: 'pc' }, { titre: 'Catégorie', classe: 'pc' },
    { titre: 'TTC', n: 1 }, { titre: '', classe: 'pc' },
  ], deps.map((d) => {
    const tablettes = estAchat(d) ? donnees.stock.filter((t) => t.depense === d.id).length : 0;
    return { onclick: ouvrirDepense(d), cellules: [
      (() => { const c = nomEtDetail(d.libelle || d.fournisseur || 'Dépense', d.fournisseur, jour(d.date), euros(d.montant));
        c.append(h('small', { class: 'categorie' }, [d.fournisseur, donnees.categories[d.categorie] || d.categorie].filter(Boolean).join(' · '))); return c; })(),
      etat(d) || '', jour(d.date),
      h('span', {}, donnees.categories[d.categorie] || d.categorie || '',
        tablettes ? h('small', { class: 'muted' }, ` · ${pluriel(tablettes, 'tablette')}`) : null),
      euros(d.montant),
      h('div', { class: 'no-print' }, menuPoints([
        { libelle: 'Joindre un justificatif', faire: () => { fichierDepense = d.id; choixFichier.click(); } },
        d.recurrence ? { libelle: 'Ne plus l\'ajouter chaque mois', faire: () => arreterDepense(d) } : null,
        { libelle: 'Supprimer la dépense', danger: true, faire: () => supprimerDepense(d) },
      ], `Actions pour « ${d.libelle} »`))] };
  }),
  {
    total: deps.length ? ['Total', '', '', '', euros(deps.reduce((s, d) => s + d.montant, 0)), ''] : null,
    vide: filtreDepenses ? 'Aucune dépense de ce genre sur cette période.' : 'Aucune dépense sur cette période.',
  });

  const parCat = {};
  for (const d of deps) parCat[d.categorie] = (parCat[d.categorie] || 0) + d.montant;
  const cats = Object.entries(parCat).sort((a, b) => b[1] - a[1]);
  if (cats.length) {
    remplirTable($('t-categories'), [{ titre: 'Par catégorie' }, { titre: 'Montant', n: 1 }],
      cats.map(([k, v]) => [donnees.categories[k] || k, euros(v)]));
  } else {
    $('t-categories').replaceChildren();
  }
  $('carte-categories').hidden = !cats.length;

  const lignes = recettes().sort((a, b) => a.le - b.le);
  const somme = (k) => lignes.reduce((s, m) => s + m[k], 0);
  const signe = (c) => h('span', { class: c < 0 ? 'neg' : null }, euros(c));
  remplirTable($('t-recettes'), [
    { titre: 'Date' }, { titre: 'Facture' }, { titre: 'Client' }, { titre: 'Nature' },
    { titre: 'Montant', n: 1 }, { titre: 'Frais', n: 1 }, { titre: 'Net', n: 1 },
  ], lignes.map((m) => [jour(m.le), numeroFacture(m.facture), m.client || m.email || '', NATURES[m.nature] || m.nature,
    signe(m.montant), euros(m.frais), signe(m.net)]),
  { total: lignes.length ? ['Total', '', '', '', signe(somme('montant')), euros(somme('frais')), signe(somme('net'))] : null });

  const virements = stripe.mouvements.filter((m) => m.nature === 'virement').sort((a, b) => a.le - b.le);
  remplirTable($('t-virements'), [{ titre: 'Date' }, { titre: 'Arrivée prévue' }, { titre: 'Montant', n: 1 }],
    virements.map((m) => [jour(m.le), jour(m.disponibleLe), euros(-m.montant)]),
    { vide: 'Aucun virement sur cette période.' });
}

// Ligne de tableau → page de la dépense (sauf un clic sur un lien, un bouton ou le ⋮ de la ligne).
const ouvrirDepense = (d) => (e) => {
  if (e && e.target && e.target.closest && e.target.closest('a, button, input, .menu-points')) return;
  location.hash = `#depense/${encodeURIComponent(d.id)}`;
};

const ACHATS = ['tablettes', 'materiel'];

// Page d'une dépense : pour un achat chez un vendeur, sa commande (n°, facture, tablettes reçues).
function remplirPageDepense(id) {
  const zone = $('dd-corps');
  const d = donnees.depenses.find((x) => x.id === id);
  if (!d) {
    zone.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Dépense introuvable (supprimée ?).')));
    return;
  }
  const achat = ACHATS.includes(d.categorie) || (d.materiel || []).length;
  const titre = achat ? `Achat chez ${d.fournisseur || 'le vendeur'}` : d.libelle || 'Dépense';
  $('titre-page').textContent = achat ? 'Achat' : 'Dépense';
  document.title = `Papote · ${titre}`;
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  if (saisieEnCours(zone)) return;
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { ...opts,
    enregistrer: (v) => modifierDepense(d, { [champ]: v }) });
  const tablettes = donnees.stock.filter((t) => t.depense === d.id);
  const sims = donnees.sims.filter((l) => l.depense === d.id);
  const pieces = [...(d.pieces || []).map(lienPiece),
    d.justificatif ? h('a', { href: d.justificatif, target: '_blank', rel: 'noopener' }, 'Lien') : null].filter(Boolean);
  const valider = d.aVerifier ? h('button', { type: 'button', class: 'primary small-btn no-print', onclick: () => verifierDepense(d) }, 'Valider') : null;
  const facture = d.confirmation ? ['Pas reçue', 'facture', 'seule la confirmation de commande est arrivée', 'neg']
    : pieces.length ? ['Reçue', 'facture', pieces.length > 1 ? `${pieces.length} documents joints` : '1 document joint', 'pos']
      : ['Aucun', 'justificatif', 'à ajouter pour la comptabilité', 'neg'];
  zone.replaceChildren(...[
    h('div', { class: 'tete-fiche' }, h('h2', {}, titre), d.aVerifier ? badge('à vérifier', 'ko') : null, h('span', { class: 'espace' }),
      h('div', { class: 'tete-actions' }, valider, h('div', { class: 'no-print' }, menuPoints([
          { libelle: 'Joindre un justificatif', faire: () => { fichierDepense = d.id; choixFichier.click(); } },
          d.recurrence ? { libelle: 'Ne plus l\'ajouter chaque mois', faire: () => arreterDepense(d) } : null,
          { libelle: 'Supprimer la dépense', danger: true, faire: async () => { if (await supprimerDepense(d)) location.hash = '#compta/depenses'; } },
        ], `Actions pour « ${d.libelle} »`)))),
    h('p', { class: 'sous-fiche muted' }, [achat ? d.libelle : d.fournisseur, jour(d.date), donnees.categories[d.categorie] || d.categorie].filter(Boolean).join(' · ')),
    d.aVerifier ? h('div', { class: 'bandeau a-verifier' }, h('ul', { class: 'bandeau-liste' },
      h('li', {}, sourceDepense(d), ' : vérifiez le montant, la date et le vendeur.'),
      d.remarque ? h('li', {}, d.remarque) : null)) : null,
    h('div', { class: 'card' }, h('div', { class: 'tuiles trois' },
      stat(euros(d.montant), 'montant TTC', d.recurrence ? 'chaque mois' : null),
      stat(d.tva != null ? euros(d.tva) : 'Aucune', 'TVA', d.tva != null && d.montant ? `hors taxes : ${euros(d.montant - d.tva)}` : null),
      stat(...facture))),
    h('div', { class: 'deux-colonnes egales' },
      h('div', {},
        h('div', { class: 'card' }, h('h2', {}, achat ? 'L\'achat' : 'La dépense'),
          h('dl', { class: 'fiche kv' },
        // Chaque information se corrige avec son crayon (facture mal lue, faute de frappe).
        ...modif('Date', jour(d.date), 'date', { valeur: dateChamp(d.date), type: 'date', convertir: (v) => {
          if (!v) throw new Error('Date manquante.');
          return dateSaisie(v);
        } }),
        ...modif('Vendeur', d.fournisseur, 'fournisseur', { valeur: d.fournisseur || '' }),
        ...modif(achat ? 'Ce qui a été acheté' : 'Libellé', d.libelle, 'libelle', { valeur: d.libelle || '' }),
        ...modif('N° de commande', d.numero, 'numero', { valeur: d.numero || '', vide: 'aucun' }),
        ...modif('Catégorie', donnees.categories[d.categorie] || d.categorie, 'categorie', { valeur: d.categorie, options: Object.entries(donnees.categories) }),
        ...modif('Montant TTC', euros(d.montant), 'montant', { valeur: enEuros(d.montant), mode: 'decimal', suffixe: '€', convertir: (v) => {
          const c = convertirEuros(v);
          if (!c) throw new Error('Montant manquant.');
          return c;
        } }),
        ...modif('dont TVA', d.tva != null ? euros(d.tva) : null, 'tva', { valeur: enEuros(d.tva), mode: 'decimal', suffixe: '€', vide: 'aucune',
          convertir: (v) => (String(v).trim() ? convertirEuros(v) : null) }),
        ligne('Chaque mois', d.recurrence ? 'oui, ajoutée automatiquement chaque mois' : null),
        ligne('Entré au stock', (d.materiel || []).length ? d.materiel.join(', ') : null)))),
      h('div', {}, ...[
        h('div', { class: 'card carte-facture' }, h('h2', {}, 'La facture'),
          h('dl', { class: 'fiche kv' },
            ...ligneFacture(d, pieces),
            ligne('Documents', pieces.length ? h('div', { class: 'pieces-liste' }, pieces) : null),
        ...(d.categorie === 'sim' && !sims.length ? modif('Carte SIM rechargée', simDe(d.sim), 'sim', { valeur: d.sim || '', vide: 'aucune',
          options: [['', 'Aucune'], ...donnees.sims.filter((l) => l.statut !== 'resiliee' || l.id === d.sim)
            .map((l) => [l.id, [l.operateur, l.numero || fin4(l.iccid)].filter(Boolean).join(' · ') || 'Carte SIM'])],
          convertir: (v) => v || null }) : []),
          )),
    // Ce que l'achat a fait entrer : les tablettes (achat de tablettes) ou les cartes SIM, chacune vers sa page.
    sims.length ? h('div', { class: 'card' }, h('h2', {}, sims.length > 1 ? `Les ${sims.length} cartes SIM de cet achat` : 'La carte SIM de cet achat'),
      h('ul', { class: 'liste-liens' }, ...sims.map((l) => h('li', {}, h('span', { class: 'll-quoi' }, 'Carte SIM'),
        h('a', { href: `#sim/${encodeURIComponent(l.id)}` }, l.numero || (l.iccid ? `ICCID ${fin4(l.iccid)}` : 'numéro à saisir')),
        h('span', { class: 'muted small' }, donnees.statutsSim[l.statut] || l.statut))))) : null,
    achat && (d.categorie === 'tablettes' || tablettes.length) ? h('div', { class: 'card' }, h('h2', {}, tablettes.length > 1 ? 'Tablettes de cet achat' : 'Tablette de cet achat'),
      tablettes.length ? h('ul', { class: 'liste-liens' }, ...tablettes.map((t) => h('li', {}, h('span', { class: 'll-quoi' }, 'Tablette'),
        h('a', { href: `#tablette/${encodeURIComponent(t.id)}` }, [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'Tablette'),
        h('span', { class: 'muted small' }, donnees.etats[etatTablette(t)] || t.etat))))
        : h('p', { class: 'muted small' }, 'Aucune tablette rattachée à cet achat.')) : null,
      ].filter(Boolean))),
  ].filter(Boolean));
}

// Ligne « Facture » de la page d'un achat : toute la ligne et son crayon ouvrent le choix du fichier.
function ligneFacture(d, pieces) {
  const ajouter = d.confirmation || !pieces.length ? 'Ajouter la facture' : 'Ajouter un document';
  const crayon = h('button', { type: 'button', class: 'crayon no-print', id: 'dd-ajouter-facture', title: ajouter, 'aria-label': ajouter }, '✎');
  const ouvrir = () => {
    if (crayon.classList.contains('charge')) return;
    fichierDepense = d.id;
    boutonFichier = crayon;
    choixFichier.click();
  };
  crayon.addEventListener('click', ouvrir);
  const dd = h('dd', { class: 'modifiable' },
    h('span', { class: 'valeur' }, d.confirmation
      ? [badge('pas encore reçue', 'info'), ' ', h('span', { class: 'small' }, 'Touchez le crayon pour ajouter la facture, ou transférez-la à factures@mapapote.fr.')]
      : pieces.length ? [badge('reçue', 'ok'), ...(d.source ? [' ', boutonPasLaFacture(d)] : [])]
        : h('span', { class: 'muted' }, 'aucun justificatif : touchez le crayon pour en ajouter un')),
    crayon);
  dd.addEventListener('click', (e) => { if (!e.target.closest('a, button')) ouvrir(); });
  return [h('dt', { class: 'modifiable' }, 'Facture'), dd];
}

// Pièce lue automatiquement par erreur comme la facture (« Justificatif d'achat » Sosh, 8/11) : l'achat repasse
// en « facture pas encore reçue » (rappel, et la vraie facture reçue par e-mail le rejoindra).
function boutonPasLaFacture(d) {
  const b = h('button', { type: 'button', class: 'secondary small-btn no-print', id: 'dd-pas-la-facture' }, 'Ce n\'est pas la facture');
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (b.disabled) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await appeler('gestionDepense', { action: 'attendreFacture', id: d.id });
      fixerDonnees(await lireDonnees(true));
      afficherTout();
      signalerChangement();
      annoncer('Facture marquée « pas encore reçue »');
    } catch (err) {
      b.disabled = false;
      boutonCharge(b, false);
      prevenir(messageErreur(err));
    }
  });
  return b;
}

// Lien vers la page de la carte SIM rechargée par une dépense.
function simDe(id) {
  const l = id && donnees.sims.find((x) => x.id === id);
  return l ? h('a', { href: `#sim/${encodeURIComponent(l.id)}` }, [l.operateur, l.numero || fin4(l.iccid)].filter(Boolean).join(' · ') || 'Carte SIM') : null;
}

// « e-mail de "Tanguy Reynaud" <adresse> » → « Lue dans l'e-mail de Tanguy Reynaud ».
function sourceDepense(d) {
  const s = String(d.source || '');
  const qui = (s.match(/^e-mail de\s+"?([^"<]+?)"?\s*(<|$)/) || [])[1];
  return qui ? `Lue dans l'e-mail de ${qui.trim()}` : (s || 'Reçue par e-mail');
}

async function verifierDepense(d) {
  try {
    await patienter('Enregistrement…', () => appeler('gestionDepense', { action: 'verifier', id: d.id }));
    signalerChangement();
  } catch (e) {
    prevenir(messageErreur(e));
  }
}

async function modifierDepense(d, champs) {
  try {
    const r = await appeler('gestionDepense', { action: 'modifier', id: d.id, champs });
    fixerDonnees(await lireDonnees(true));
    afficherTout();
    signalerChangement();
    annoncer('Dépense corrigée');
    // Mois déjà clôturé : ses livres envoyés ne contiennent pas la correction.
    for (const m of (r && r.moisClos) || []) {
      const [a, n] = m.split('-').map(Number);
      const nom = new Date(a, n - 1, 15).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      if (await demander(`Refaire la clôture de ${nom} ?\n\n${nom[0].toUpperCase()}${nom.slice(1)} est déjà clôturé : le livre des achats envoyé ne contient pas cette correction. De nouveaux fichiers partent par e-mail.`, { oui: 'Refaire la clôture', non: 'Plus tard' })) {
        await patienter('Clôture en cours…', () => appeler('gestionCloturer', { mois: m }));
        annoncer(`Clôture de ${nom} refaite`);
      }
    }
    return true;
  } catch (e) {
    prevenir(messageErreur(e));
    return false;
  }
}

async function arreterDepense(d) {
  if (!await demander(`Ne plus ajouter « ${d.libelle} » chaque mois ? Les dépenses déjà inscrites restent.`, { oui: 'Arrêter' })) return;
  try {
    await patienter('Enregistrement…', () => appeler('gestionDepense', { action: 'arreter', id: d.id }));
    signalerChangement();
  } catch (e) {
    prevenir(messageErreur(e));
  }
}

async function supprimerDepense(d) {
  if (!await demander(`Supprimer cette dépense ?\n\n« ${d.libelle} », ${euros(d.montant)}. Ses justificatifs sont supprimés aussi.`, { oui: 'Supprimer', danger: true })) return;
  try {
    await patienter('Suppression de la dépense…', () => appeler('gestionDepense', { action: 'supprimer', id: d.id }));
    signalerChangement();
    return true;
  } catch (e) {
    prevenir(messageErreur(e));
    return false;
  }
}

$('imprimer').addEventListener('click', () => window.print());

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
$('x-tout').addEventListener('click', async () => {
  const t = totaux(stripe.mouvements, depensesPeriode());
  const exports = [
    () => csv('bilan', ['Mois', 'Encaissé', 'Remboursé', 'Frais Stripe', 'Net', 'Dépenses', 'Résultat'],
      [...bilanMensuel().map((x) => [moisNom(x.cle), csvMontant(x.encaisse), csvMontant(x.rembourse), csvMontant(x.frais),
        csvMontant(x.net), csvMontant(x.depenses), csvMontant(x.resultat)]),
      ['Total', csvMontant(t.encaisse), csvMontant(t.rembourse), csvMontant(t.frais), csvMontant(t.net),
        csvMontant(t.depenses), csvMontant(t.resultat)]]),
    () => csv('livre-des-recettes', ['Date', 'Facture', 'Client', 'E-mail', 'Nature', 'Mode de règlement', 'Montant', 'Frais Stripe', 'Net', 'Référence Stripe'],
      recettes().sort((a, b) => a.le - b.le).map((m) => [jour(m.le), numeroFacture(m.facture), m.client, m.email,
        NATURES[m.nature] || m.nature, 'Carte bancaire (Stripe)', csvMontant(m.montant), csvMontant(m.frais), csvMontant(m.net), m.source || m.id])),
    () => csv('registre-des-achats', ['Date', 'Fournisseur', 'N° de facture', 'Libellé', 'Catégorie', 'Montant TTC', 'dont TVA', 'Justificatifs'],
      depensesPeriode().map((d) => [jour(d.date), d.fournisseur, d.numero, d.libelle, donnees.categories[d.categorie] || d.categorie,
        csvMontant(d.montant), csvMontant(d.tva), [...(d.pieces || []).map((p) => p.nom), d.justificatif].filter(Boolean).join(', ')])),
    exporterFactures,
    () => csv('releve-stripe', ['Date', 'Disponible le', 'Type', 'Nature', 'Description', 'Client', 'Montant', 'Frais', 'Net', 'Référence'],
      stripe.mouvements.slice().sort((a, b) => a.le - b.le).map((m) => [jour(m.le), jour(m.disponibleLe), m.type,
        NATURES[m.nature] || m.nature, m.description, m.client || m.email, csvMontant(m.montant), csvMontant(m.frais),
        csvMontant(m.net), m.id])),
  ];
  // Petit délai entre les fichiers : certains navigateurs bloquent plusieurs téléchargements d'un coup.
  for (const f of exports) {
    f();
    await attendre(600);
  }
});

