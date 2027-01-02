// Espace d'administration, partie gestion : navigation entre les sections, accueil « À faire »,
// commandes, stock de tablettes, factures et comptabilité. Tout passe par les fonctions serveur
// gestion* (functions/gestion.js) : l'argent vient de Stripe, le stock et les dépenses de Firestore.
// Les factures déposées sont lues et rangées automatiquement (gestionLireFacture, factures-deposees.js).
// La connexion et les sections familles, envois et maintenance sont dans admin.js.
import './retour.js';
import { rangerTableau, PAR_PAGE } from './tableaux.js';
import { silenceTolereMs } from './silence.js';
import { blocImpaye, estImpaye } from './impaye.js';
import { blocPlainte } from './declarations.js';
import { reponseTablette } from './reponse-tablette.js';
import { blocCasse, ouvrirCasseApres } from './casse.js';
import { enReclamation, blocsReclamation, reprendreReclamation } from './reclamation.js';
import { modifierCarte, confirmerEtFaire, choisirReponse, proposerAnnuler, retirerAnnuler, suivreAction, montrerListe, demanderApp, demander, choisirDansListe, choisirDates, saisir, prevenir, menuPoints, menusDansLaPage, annoncer, DUREE_ANNULER, boutonCharge, patienter, ligneModifiable, faitEnGras, iconeCrayon, propositionsSous, modifierDansFenetre } from './dialogue.js';
// Ordinateur (au-delà de 860 px, comme couperAuTelephone) : style « Lecture d'abord » (29/12).
const surOrdinateur = matchMedia('(min-width: 861px)');
import { voirDocument } from './visionneuse.js';
import { creerTachesAdmin } from './taches-admin.js';
import { getApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  appeler, donnees as lireDonnees, donneesConnues, signalerChangement, messageErreur, reveiller, afficherErreur, lienErreur, lienOnglet,
} from './gestion-api.js';
import { carteHistorique } from './historique.js';
import { installerDepot, ajouterFactures, rangerATrier } from './factures-deposees.js';
import { pagePermise, tachePermise, mesDroits } from './droits.js';
import {
  getFirestore, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp, increment,
  query, orderBy, limit, where, collectionGroup,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { montrerListeAttente } from './liste-attente.js';
import { montrerPrevenir } from './prevenir.js';
import { creerPageColis, problemesOuverts, problemeEnClair, commandesEnRetard, titreRetard, detailRetard } from './colis.js';
import { creerInstallationPc, surPc } from './installer-pc.js';
import { lieux, listeQuantites } from './quantites.js';
import { creerPageInventaire, inventaireAFaire } from './inventaire.js';
import { reseauConseille, simVue, texteBloquee, reseauMobile, reseauAVoir, reseauVuDe, noterReseauVu, modePush, go as enGo, consoForfait, moOuGo, BLOCAGES_SIM, blocagesFaits, CASE_HORS_FORFAIT, horsForfaitBloque } from './sim.js';

const $ = (id) => document.getElementById(id);

// ---------- Mise en forme ----------

// Un montant qui n'est pas encore calculé (base vide, donnée absente) : un tiret, jamais « NaN € » (relecture du 28/10).
// Ponctuation française jamais seule en début de ligne (« ? », « ! », « : », « » ») ni guillemet ouvrant seul en fin.
const sansCoupure = (t) => (typeof t === 'string' ? t.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : t);
// Numéro français écrit comme on le lit : +33611000185 → 06 11 00 01 85 (les autres restent tels quels).
const telLisible = (v) => {
  if (!v) return v;
  const d = String(v).replace(/[^\d+]/g, '');
  const n = /^\+33\d{9}$/.test(d) ? `0${d.slice(3)}` : /^0\d{9}$/.test(d) ? d : null;
  return n ? n.replace(/(\d{2})(?=\d)/g, '$1 ') : v;
};
const euros = (c) => (c == null ? '' : !Number.isFinite(c) ? '—' : (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }));
const jour = (ms) => (ms ? new Date(ms).toLocaleDateString('fr-FR') : '');
const moisCle = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const moisNom = (cle) => {
  const [a, m] = cle.split('-').map(Number);
  const t = new Date(a, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const codeCommande = (c) => (c && c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c || '');

// « 89,90 », « 89.9 », « 1 200 » → centimes ; null si vide, NaN si illisible.
function enCentimes(saisie) {
  const t = String(saisie || '').replace(/\s|€/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}

// Élément HTML ; les textes passent par textContent (jamais d'HTML venu des données).
function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) {
    if (e == null || e === false) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
  return el;
}

// Rien ne surgit (24/11, comme l'app famille) : une liste redessinée en entier à chaque lecture des données n'anime
// que la ligne vraiment nouvelle (jamais vue dans cette liste depuis l'ouverture de l'admin), et seulement si la liste
// s'allonge. Premier dessin, filtre changé, plus de 3 nouvelles lignes d'un coup : rien ne bouge, rien ne clignote.
// Une ligne est reconnue à son texte. Les fondus eux-mêmes sont dans admin-ui.css (.arrive, .arrive-tout).
const listesVues = new WeakMap();
const DUREE_ARRIVEE = 300; // ms, comme .arrive dans admin-ui.css
function fonduNouveaux(liste, lignes) {
  const cles = lignes.map((e) => e.textContent.replace(/\s+/g, ' ').trim());
  const avant = listesVues.get(liste);
  if (!avant) { listesVues.set(liste, { vues: new Set(cles), n: lignes.length, arrivees: new Map() }); return; }
  const maintenant = performance.now();
  const nouvelles = lignes.filter((_, i) => !avant.vues.has(cles[i]));
  if (lignes.length > avant.n && nouvelles.length <= 3) nouvelles.forEach((e) => avant.arrivees.set(cles[lignes.indexOf(e)], maintenant));
  cles.forEach((c) => avant.vues.add(c));
  avant.n = lignes.length;
  // La liste est souvent redessinée deux ou trois fois de suite (données, puis chiffres du mois) : une ligne en train
  // d'arriver reprend son fondu là où il en était, au lieu de recommencer ou de s'arrêter net.
  lignes.forEach((e, i) => {
    const t = avant.arrivees.get(cles[i]);
    if (t == null) return;
    const ecoule = maintenant - t;
    if (ecoule >= DUREE_ARRIVEE) { avant.arrivees.delete(cles[i]); return; }
    e.classList.add('arrive');
    e.style.animationDelay = `-${Math.round(ecoule)}ms`;
  });
}
// Cartes « chargement » remplacées par les vrais chiffres ou la vraie liste : le bloc entier arrive en fondu, une fois.
function remplaceFantomes(zone) {
  return !!zone.querySelector('.fantome, .fantome-ligne');
}
function fonduApresFantomes(zone, etaitFantome) {
  if (etaitFantome) zone.classList.add('arrive-tout');
}

// Tableau : colonnes [{ titre, n (nombre aligné à droite) }], lignes de cellules (texte ou Node).
// lignes peut contenir { cellules, onclick } pour une ligne cliquable.
// aucun : la liste entière est vide (pas seulement le filtre choisi). Une phrase en gras, sa suite éventuelle
// (« Touchez + Ajouter… »), et pas de titres de colonnes au-dessus de rien (revue des écrans vides, 1/12).
function remplirTable(table, colonnes, lignes, { total, vide = 'Rien sur cette période.', aucun = null } = {}) {
  const premier = !lignes.length && aucun ? [].concat(aucun) : null;
  table.classList.toggle('sans-ligne', !!premier);
  const ligne = (l) => {
    const cellules = Array.isArray(l) ? l : l.cellules;
    const tr = h('tr', l.onclick ? { tabIndex: 0, onclick: l.onclick, onkeydown: (e) => e.key === 'Enter' && l.onclick() } : {},
      cellules.map((v, i) => h('td', { class: [colonnes[i].n ? 'n' : '', colonnes[i].classe || ''].join(' ').trim() || null, 'data-titre': colonnes[i].titre }, v ?? '')));
    if (l.classe) tr.className = l.classe;
    return tr;
  };
  const tete = h('thead', {}, h('tr', {}, colonnes.map((c) => h('th', { class: [c.n ? 'n' : '', c.classe || ''].join(' ').trim() || null }, c.titre))));
  const corps = h('tbody', {},
      lignes.length ? lignes.map(ligne) : h('tr', {}, premier
        ? h('td', { class: 'vide premier', colSpan: colonnes.length }, h('strong', {}, premier[0]), premier[1] ? h('span', {}, premier[1]) : null)
        : h('td', { class: 'vide', colSpan: colonnes.length }, vide)),
      total ? h('tr', { class: 'total' }, total.map((v, i) => h('td', { class: colonnes[i].n ? 'n' : null }, v ?? ''))) : null);
  // Même tableau qu'à l'instant (un mois ouvert dans la liste d'à côté redessine toute la page) : on garde celui à
  // l'écran, sinon il est remplacé par un double exact qui « surgit » (balayage fluide, 29/12).
  const signature = `${matchMedia('(max-width: 860px)').matches}|${tete.outerHTML}${corps.outerHTML}`;
  if (table.signature === signature && table.tBodies[0]) return;
  table.signature = signature;
  table.replaceChildren(tete, corps);
  fonduNouveaux(table, [...table.querySelectorAll('tbody > tr:not(.total)')].filter((tr) => !tr.querySelector('td.vide')));
  couperAuTelephone(table);
}

// Listes : 5 lignes puis « Voir 5 de plus » (Tanguy 31/12), tri par colonne, filtre (Tanguy 30/12, web/js/tableaux.js).
const LIGNES_TELEPHONE = PAR_PAGE;
const LIGNES_ORDINATEUR = PAR_PAGE;
// Les dépenses rangées par mois gardent leur ordre et ne se coupent pas.
const couperAuTelephone = (table) => (table.classList.contains('par-mois') ? rangerTableau(table, { trier: false, couper: false }) : rangerTableau(table));

function stat(valeur, texte, detail, classe) {
  // La police des gros chiffres n'a pas l'espace fine des milliers (« 1658,69 € » collé) : espace insécable ordinaire.
  const v = typeof valeur === 'string' ? valeur.replace(/\u202f/g, '\u00a0') : valeur;
  return h('div', { class: 'stat' }, h('span', { class: classe }, v), h('p', {}, texte), detail ? h('small', {}, detail) : null);
}

// Un chiffre qui ouvre la liste correspondante.
function cliquable(el, faire) {
  el.classList.add('onglet');
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.addEventListener('click', faire);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); faire(); } });
  return el;
}

// Filtres en pastilles (« Toutes 13 », « À vérifier 3 ») au-dessus d'une liste : [{ valeur, libelle, n }].
// Une pastille à 0 est cachée, sauf la première (« Toutes ») et celle choisie.
function filtresPastilles(zone, choix, actuel, choisir) {
  // Liste entièrement vide : pas de pastille « Toutes 0 » seule au-dessus.
  if (choix.every((c) => !c.n)) { zone.replaceChildren(); return; }
  zone.replaceChildren(...choix.filter((c, i) => i === 0 || c.n || c.valeur === actuel).map((c) => h('button', {
    type: 'button', class: c.valeur === actuel ? 'actif' : null, 'aria-pressed': String(c.valeur === actuel),
    onclick: () => choisir(c.valeur),
  }, c.libelle, c.n != null ? h('span', { class: 'n' }, String(c.n)) : null)));
}

// Première cellule d'une liste courte : le nom en gras, une ligne de détail en dessous.
// Le détail complet ne s'affiche que sur téléphone (sur ordinateur, les colonnes le disent déjà) : class « tel ».
const nomEtDetail = (nom, ...details) => {
  const d = details.filter(Boolean);
  return h('div', {}, h('strong', {}, nom),
    d.length ? h('small', { class: 'tel' }, ...d.flatMap((x, i) => (i ? [' · ', x] : [x]))) : null);
};

// Bloc d'une fiche : un titre et ses lignes « libellé … valeur » ; rien si toutes les lignes sont vides.
// Page d'une fiche (carte SIM, accessoire, dépense, client) : le nom et le ⋮ en tête de page, puis deux colonnes
// de cartes courtes comme sur la tablette et la commande. `gauche` = le nombre de cartes de la colonne de gauche.
function miseEnFiche(zone, titreCarte, gauche = 1) {
  const cartes = [...zone.children];
  const tete = cartes[0] && cartes[0].querySelector(':scope > .tete-fiche');
  if (!tete) return;
  zone.querySelectorAll('dl.fiche').forEach((d) => d.classList.add('kv'));
  if (titreCarte) cartes[0].prepend(h('h2', {}, titreCarte));
  const g = cartes.slice(0, gauche);
  const d = cartes.slice(gauche);
  zone.replaceChildren(tete, d.length
    ? h('div', { class: 'deux-colonnes egales' }, h('div', {}, ...g), h('div', {}, ...d))
    : h('div', { class: 'colonne-seule' }, ...g));
}

const blocFiche = (titre, ...lignes) => {
  const l = lignes.flat();
  return l.length ? h('div', { class: 'card' }, h('h2', {}, titre), h('dl', { class: 'fiche kv' }, l)) : null;
};

const badge = (texte, classe) => h('span', { class: `badge ${classe || ''}` }, texte);

// ---------- CSV pour Excel (séparateur « ; », virgule décimale, BOM UTF-8) ----------

const csvMontant = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

function csv(nom, entetes, lignes, avecPeriode = true) {
  const cellule = (v) => {
    let t = v == null ? '' : String(v);
    // Un nom venu d'ailleurs ne devient jamais une formule dans Excel (comme csvTexte, functions/gestion.js).
    if (/^[=+\-@\t\r]/.test(t) && !/^[+-]?[\d\s.,]+$/.test(t)) t = `'${t}`;
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const texte = [entetes, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿', texte], { type: 'text/csv;charset=utf-8' }));
  const suffixe = avecPeriode ? etiquettePeriode() : new Date().toLocaleDateString('sv-SE');
  const a = h('a', { href: url, download: `papote-${nom}-${suffixe}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- Pièces jointes ----------

const MAX_PIECE = 6 * 1024 * 1024;

function lireFichier(fichier) {
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => ko(r.error);
    r.readAsDataURL(fichier);
  });
}

// Photo de téléphone trop lourde : réduite à 2000 px en JPEG.
async function alleger(fichier) {
  if (!/^image\/(jpeg|png|webp)$/.test(fichier.type) || fichier.size < 2 * 1024 * 1024) return fichier;
  try {
    const image = await createImageBitmap(fichier);
    const k = Math.min(1, 2000 / Math.max(image.width, image.height));
    const canvas = h('canvas', { width: Math.round(image.width * k), height: Math.round(image.height * k) });
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
    return blob ? new File([blob], fichier.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : fichier;
  } catch (e) {
    return fichier;
  }
}

async function envoyerPieces(collection, id, fichiers, genre) {
  for (const brut of fichiers) {
    const fichier = await alleger(brut);
    if (fichier.size > MAX_PIECE) throw new Error(`${fichier.name} dépasse 6 Mo.`);
    await appeler('gestionPiece', {
      action: 'ajouter', collection, id, nom: fichier.name, type: fichier.type, contenu: await lireFichier(fichier), ...(genre ? { genre } : {}),
    });
  }
}

// Document reçu à factures@ que Papote n'a pas rangé (functions/factures-a-trier.js).
const documentRecu = async (d) => {
  const { contenu, type } = await appeler('gestionPiece', { action: 'lire', chemin: d.chemin });
  return new File([Uint8Array.from(atob(contenu), (c) => c.charCodeAt(0))], d.nom, { type });
};
// « Pas pour Papote » : la ligne part tout de suite, « Annuler » la remet ; le document est effacé au bout de 30 jours.
async function repondrePoste(p, oui, bouton) {
  boutonCharge(bouton, true);
  try {
    await appeler('gestionPoste', { action: oui ? 'autoriser' : 'retirer', id: p.id });
    donnees.postesAAutoriser = donnees.postesAAutoriser.filter((x) => x.id !== p.id);
    afficherAccueil();
    annoncer(oui ? 'PC autorisé' : 'PC pas autorisé');
  } catch (e) {
    boutonCharge(bouton, false);
    prevenir(messageErreur(e), { lien: lienErreur(e) });
  }
}
// Commande toujours pas reçue (Tanguy, 29/12) : les trois réponses dans une fenêtre.
async function repondreRetard(g) {
  const id = encodeURIComponent(g.cle);
  const r = await choisirReponse(titreRetard(g), `${detailRetard(g)}.`, [
    { libelle: 'J\'ai reçu', valeur: 'recu', principal: true },
    ...(g.achat ? [
      { libelle: 'Attendre encore 7 jours', valeur: 'attendre', enCours: 'Un instant…', fait: 'C\'est noté', suite: 'Le rappel revient dans 7 jours si rien n\'est arrivé.', erreur: messageErreur,
        travail: async () => { g.achat.attendreJusqua = (await appeler('gestionParcours', { type: 'attendre', depense: g.achat.id })).attendreJusqua; } },
      { libelle: 'Pas arrivé', valeur: 'pas-arrive' },
    ] : []),
  ]);
  if (r === 'recu') location.hash = `#colis/recu/${id}`;
  else if (r === 'pas-arrive') location.hash = `#colis/probleme/${id}/pas-arrive`;
  else if (r === 'attendre') afficherAccueil();
}
async function ecarterDocument(d) {
  const trier = (action) => appeler('gestionLireFacture', { trier: d.id, action });
  try {
    await patienter('Document écarté…', () => trier('ecarter'));
    donnees.documentsATrier = donnees.documentsATrier.filter((x) => x.id !== d.id);
    afficherAccueil();
    proposerAnnuler(async () => {
      try {
        await patienter('Document remis…', () => trier('remettre'));
        donnees.documentsATrier.push(d);
        afficherAccueil();
      } catch (e) { prevenir(messageErreur(e), { lien: lienErreur(e) }); }
    }, 'Document écarté');
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
  }
}

// Le document s'ouvre dans l'admin (visionneuse : Télécharger, Imprimer, Fermer), plus dans un autre onglet (29/12).
async function ouvrirPiece(piece) {
  try {
    const { contenu, type } = await patienter('Ouverture…', () => appeler('gestionPiece', { action: 'lire', chemin: piece.chemin }));
    const octets = Uint8Array.from(atob(contenu), (c) => c.charCodeAt(0));
    await voirDocument({ nom: piece.nom, type, octets });
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
  }
}
// Étiquettes et autres documents rangés chez Firebase (lien direct) : ouverts dans la visionneuse aussi.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="https://firebasestorage.googleapis.com/"]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  voirDocument({ nom: (a.textContent || 'Document').trim(), url: a.href });
});

const GENRES_PIECE = { photo: 'Photo', garantie: 'Bon de garantie', facture: 'Facture d\'achat', autre: 'Autre document' };

// Choix du type de fichier avant de le prendre : null si annulé.
function choisirGenre() {
  return choisirDansListe('Quel fichier ajoutez-vous ?', Object.entries(GENRES_PIECE).map(([valeur, titre]) => ({ valeur, titre })))
    .then((v) => v ?? null);
}

// Fenêtre de choix de fichiers (PDF ou photo) : liste vide si rien n'est choisi.
function prendreFichiers(genre) {
  return new Promise((resoudre) => {
    const champ = h('input', { type: 'file', accept: genre === 'photo' ? 'image/*' : 'application/pdf,image/*', multiple: true, hidden: true });
    champ.addEventListener('change', () => { resoudre([...champ.files]); champ.remove(); });
    champ.addEventListener('cancel', () => { resoudre([]); champ.remove(); });
    document.body.append(champ);
    champ.click();
  });
}

function lienPiece(piece) {
  return h('button', { type: 'button', class: 'piece', title: piece.nom, onclick: (e) => { e.stopPropagation(); return ouvrirPiece(piece); } },
    h('span', { class: 'piece-icone', 'aria-hidden': 'true' }, '📎'), h('span', { class: 'piece-nom' }, piece.nom));
}

// ---------- État ----------

let donnees = null; // gestionDonnees
// « À faire » qui compte plusieurs éléments d'une liste (Tanguy 31/12 : « pourquoi ça ne le met pas en surbrillance ») :
// la liste ouverte fait ressortir ceux-là, en haut, pendant 2 minutes. Un seul : la ligne ouvre directement sa fiche.
let aMontrer = null; // { ids: Set, jusqua: ms }
const montre = (id) => !!aMontrer && aMontrer.jusqua > Date.now() && aMontrer.ids.has(id);
const enHaut = (id) => (montre(id) ? 0 : 1);
// Après l'ouverture de la liste : redessinée avec ces lignes en haut, la première à l'écran.
function montrerDans(ids) {
  aMontrer = { ids: new Set(ids), jusqua: Date.now() + 120000 };
  setTimeout(() => {
    try { afficherStock(); afficherSim(); afficherAccessoires(); } catch (e) { console.warn('Lignes à voir', e); }
    const tr = [...document.querySelectorAll('tr.a-voir')].find((x) => x.offsetParent);
    if (tr) tr.scrollIntoView({ block: 'center' });
  }, 80);
}
let stripe = null; // gestionStripe pour la période choisie
let stripeMois = null; // le mois en cours (accueil), tiré de stripeAnnee
let stripeAnnee = null; // gestionStripe pour l'année civile en cours (franchise de TVA)
let stripeTotal = null; // gestionStripe depuis le début de Papote (résultat total de l'accueil)
const DEBUT_PAPOTE = new Date(2026, 0, 1).getTime();
let periode = null; // { debut, fin } en millisecondes, fin exclue

// Une alerte : la première phrase en gras, la suite en noir, puis son bouton (épuration du 24/11).
function alerteEnGras(texte, bouton) {
  const p = h('p', { class: 'error' });
  faitEnGras(p, texte);
  if (bouton) p.append(' ', bouton);
  return p;
}

// Page qu'on quitte ou recharge : Safari coupe les appels en cours (« internal »), ce n'est pas une panne à afficher.
let pageQuittee = false;
addEventListener('pagehide', () => { pageQuittee = true; });
addEventListener('beforeunload', () => { pageQuittee = true; });
addEventListener('pageshow', () => { pageQuittee = false; });
function erreur(e) {
  if (pageQuittee) return;
  console.error(e);
  if (!donnees || !stripe) { chargementRate = true; majAttente(); }
  faitEnGras($('erreur'), messageErreur(e));
  $('erreur').hidden = false;
}

// ---------- Navigation ----------

const memoire = {
  lire: (k, defaut) => { try { return localStorage.getItem(k) || defaut; } catch (e) { return defaut; } },
  ecrire: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* navigation privée */ } },
};

// Menus « + Ajouter » et « ⋯ » écrits dans admin.html : montés une fois, leurs boutons gardent leur id.
menusDansLaPage();

let prenomAdmin = ''; // prénom du compte connecté, pour « Bonjour Tanguy » sur l'accueil
const TITRES = {
  accueil: 'Accueil',
  commandes: 'Clients',
  envois: 'Envois',
  colis: 'Stocks et envois',
  clients: 'Clients',
  stock: 'Matériel',
  compta: 'Comptabilité',
  statistiques: 'Site internet',
  validation: 'Validation',
  outils: 'Réglages',
  aide: 'Aide', // guide des pépins courants (admin.html, section « aide »)
  tablette: 'Tablette',
  commande: 'Commande',
  client: 'Client',
  depense: 'Dépense',
  sim: 'Carte SIM',
  accessoire: 'Article',
  inventaire: 'Inventaire',
  services: 'Services',
  service: 'Service',
  nouveau: 'Ajouter',
};
// Pages d'une fiche (#tablette/id, #commande/id) : le menu garde sa section allumée.
const PARENTS = { tablette: 'stock', commande: 'commandes', client: 'commandes', depense: 'compta', sim: 'stock', accessoire: 'stock', inventaire: 'stock', service: 'services', nouveau: 'compta', validation: 'outils' };
// Six rubriques (organisation du 20/11) : certaines rassemblent plusieurs pages, reliées par une barre d'onglets-liens
// en haut (<nav data-sous>). [libellé, adresse, page, onglet] ; l'onglet allumé est celui de l'adresse en cours.
const SOUS_MENUS = {
  clients: [['Clients', '#commandes', 'commandes'], ['Familles', '#clients/familles', 'clients', 'familles'], ['Demandes', '#clients/declarations', 'clients', 'declarations'], ['Remarques', '#clients/remarques', 'clients', 'remarques'],
    ['Prévenir', '#clients/prevenir', 'clients', 'prevenir']],
  site: [['Statistiques', '#statistiques', 'statistiques'], ['Contacts', '#clients/liste', 'clients', 'liste'], ['Liste d\'attente', '#clients/attente', 'clients', 'attente'], ['E-mail', '#clients/email', 'clients', 'email']],
  reglages: [['Automatique', '#outils/automatique', 'outils', 'automatique'], ['Personnes', '#outils/personnes', 'outils', 'personnes'], ['Expédition', '#outils/expedition', 'outils', 'expedition'],
    // Maintenance et Validation (jamais au quotidien, 25/12) : hors des onglets, toujours ouvrables par leur adresse.
    ['Calculs', '#outils/calculs', 'outils', 'calculs']],
};
// Onglets de la page Clients rangés dans la rubrique Site (contacts sans commande, liste d'attente, e-mail d'information).
const ONGLETS_SITE = ['liste', 'attente', 'email'];
document.querySelectorAll('nav[data-sous]').forEach((nav) => {
  nav.replaceChildren(...SOUS_MENUS[nav.dataset.sous].map(([texte, href, page, onglet]) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = texte;
    a.dataset.page = page;
    if (onglet === 'prevenir') a.dataset.responsable = ''; // écrit à toutes les familles : responsables de l'admin (droits.js)
    if (onglet) a.dataset.versOnglet = onglet; // pas data-onglet : ce lien n'est pas un onglet de choisirOnglet
    return a;
  }));
});
// Anciennes pages devenues des onglets (liens déjà notés, favoris) : #familles → #clients/familles.
// Stock > Achats est devenu le filtre « Matériel » des dépenses ; Rentabilité est dans Bilan, Registres dans Déclarations.
const ANCIENNES = {
  familles: 'clients/familles', factures: 'compta/factures', 'stock/achats': 'compta/depenses',
  'compta/rentabilite': 'compta/bilan/rentabilite', 'compta/registres': 'compta/impots/registres',
  // Ancien nom de l'onglet des déclarations, devenu « impots » (SASU, 28/11/2026).
  'compta/urssaf': 'compta/impots',
};
const AVEC_PERIODE = ['compta'];
let filtreDepenses = ''; // filtre en pastille des dépenses ('' = toutes, 'materiel'…), posé aussi par #stock/achats

let connecte = false; // connexion admin faite (onAuthStateChanged plus bas)

function pageCourante() {
  const p = location.hash.slice(1).split('/')[0];
  // « Envois » (21/12, menu en 3 espaces) : la même page que les commandes, réduite au colis (à envoyer, en route,
  // à récupérer). Clients garde le reste.
  if (p === 'envois') return 'commandes';
  return TITRES[p] ? p : 'accueil';
}
const pageEnvois = () => location.hash.slice(1).split('/')[0] === 'envois';

// Onglets d'une page (#compta/impots) : un seul bloc affiché à la fois, le dernier choisi est retenu.
function choisirOnglet(page, nom) {
  const panneau = document.querySelector(`[data-panneau="${page}"]`);
  const boutons = [...panneau.querySelectorAll('.onglets [data-onglet]')];
  if (!boutons.length) return;
  const noms = boutons.map((b) => b.dataset.onglet);
  if (!noms.includes(nom)) nom = memoire.lire(`papote-onglet-${page}`, noms[0]);
  if (!noms.includes(nom)) nom = noms[0];
  memoire.ecrire(`papote-onglet-${page}`, nom);
  for (const b of boutons) {
    b.classList.toggle('actif', b.dataset.onglet === nom);
    b.setAttribute('aria-selected', String(b.dataset.onglet === nom));
  }
  panneau.querySelectorAll('[data-onglet]:not(button)').forEach((el) => { el.hidden = el.dataset.onglet !== nom; });
  panneau.dataset.ongletActif = nom; // la période des chiffres se cache sur Déclarations (CSS)
}
document.querySelectorAll('[data-panneau] .onglets [data-onglet]').forEach((b) => {
  b.setAttribute('role', 'tab');
  b.addEventListener('click', () => {
    const page = b.closest('[data-panneau]').dataset.panneau;
    history.replaceState(null, '', `#${page}/${b.dataset.onglet}`);
    choisirOnglet(page, b.dataset.onglet);
    montrerRecherche(page);
  });
});
// Rangées de pastilles et d'onglets qui défilent (téléphone) : la classe « suite » estompe le bord droit tant qu'il
// reste quelque chose à voir de ce côté (admin-ui.css). Recalculé quand la page change, qu'on défile ou qu'on tourne l'écran.
let suitePrevue = false;
function majSuites() {
  suitePrevue = false;
  for (const r of document.querySelectorAll('.filtres, .onglets')) {
    if (!r.clientWidth) continue;
    // L'onglet ou la pastille en cours doit se voir : on l'amène dans la rangée quand il change.
    const actif = r.querySelector(':scope > .actif');
    if (actif && actifVu.get(r) !== actif) {
      actifVu.set(r, actif);
      const debut = actif.offsetLeft - r.offsetLeft;
      if (debut < r.scrollLeft || debut + actif.offsetWidth > r.scrollLeft + r.clientWidth - 28) r.scrollLeft = Math.max(0, debut - 16);
    }
    r.classList.toggle('suite', r.scrollLeft + r.clientWidth < r.scrollWidth - 2);
  }
}
const actifVu = new WeakMap();
function prevoirSuites() { if (!suitePrevue) { suitePrevue = true; requestAnimationFrame(majSuites); } }
new MutationObserver(prevoirSuites).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
window.addEventListener('resize', prevoirSuites);
document.addEventListener('scroll', (e) => { if (e.target.classList?.contains('filtres') || e.target.classList?.contains('onglets')) prevoirSuites(); }, true);
prevoirSuites();

// La recherche (commandes, tablettes, dépenses) ne sert pas sur les pages de chiffres : Site, et Comptabilité hors Dépenses.
function montrerRecherche(page) {
  const onglet = document.querySelector(`[data-panneau="${page}"] .onglets button[data-onglet].actif`)?.dataset.onglet;
  const site = page === 'statistiques' || (page === 'clients' && ONGLETS_SITE.includes(onglet));
  document.querySelector('.contenu-tete .recherche').hidden = site || (page === 'compta' && onglet !== 'depenses') || ['services', 'service', 'colis', 'inventaire', 'outils'].includes(page)
    || (page === 'accessoire' && location.hash.endsWith('/mouvements')); // cette page a sa propre recherche
}

// Adresses qui ouvrent une page sur un bloc précis (id de l'élément) plutôt qu'en haut.
const ANCRES = { 'compta/depenses/releve': 'courrier', 'compta/depenses/banque': 'carte-banque', 'compta/bilan/rentabilite': 'rentabilite', 'compta/impots/registres': 'registres' };

let pageVue = null; // dernière page affichée (afficherPage), pour n'animer le titre que quand on en change
function afficherPage() {
  const morceaux = location.hash.slice(1).split('/');
  const ancienne = ANCIENNES[morceaux.slice(0, 2).join('/')] || ANCIENNES[morceaux[0]];
  if (ancienne) history.replaceState(null, '', `#${ancienne}`);
  if (morceaux.slice(0, 2).join('/') === 'stock/achats') filtreDepenses = 'materiel';
  // Page hors des espaces de la personne (lien gardé, adresse tapée) : retour à l'accueil (web/js/droits.js).
  if (!pagePermise(pageEnvois() ? 'envois' : pageCourante())) history.replaceState(null, '', '#accueil');
  const page = pageCourante();
  document.querySelectorAll('[data-panneau]').forEach((p) => { p.hidden = p.dataset.panneau !== page; });
  if (page === 'colis' && donnees) dessinerColis(donnees);
  if (page === 'inventaire' && donnees) dessinerInventaire(donnees);
  // Page d'une famille (#clients/familles/fid) : titre « Famille », pas « Clients ».
  const [, onglet, fiche] = location.hash.slice(1).split('/');
  choisirOnglet(page, location.hash.slice(1).split('/')[1]);
  // Onglet vraiment montré (celui de l'adresse, ou le dernier choisi) : il dit dans quelle rubrique on est.
  const ongletVu = document.querySelector(`[data-panneau="${page}"] .onglets button[data-onglet].actif`)?.dataset.onglet || onglet;
  const menu = pageEnvois() ? 'envois' : page === 'clients' ? (ONGLETS_SITE.includes(ongletVu) ? 'statistiques' : 'commandes') : PARENTS[page] || page;
  document.querySelectorAll('.nav a[data-page]').forEach((a) => {
    a.classList.toggle('actif', a.dataset.page === menu);
  });
  document.querySelectorAll(`[data-panneau="${page}"] nav[data-sous]`).forEach((nav) => {
    const rubrique = { commandes: 'clients', statistiques: 'site', outils: 'reglages' }[menu];
    nav.hidden = nav.dataset.sous !== rubrique;
    nav.querySelectorAll('a').forEach((a) => a.classList.toggle('actif', a.dataset.page === page && (!a.dataset.versOnglet || a.dataset.versOnglet === ongletVu)));
  });
  const titre = page === 'clients' && onglet === 'familles' && fiche ? 'Famille' : menu === 'statistiques' ? 'Site internet' : menu === 'envois' ? 'Envois' : page === 'colis' && onglet ? (onglet === 'envoi' ? 'J\'envoie un colis' : onglet === 'probleme' ? 'Un problème' : 'J\'ai reçu un colis') : TITRES[page];
  const texteTitre = page === 'accueil' ? `Bonjour${prenomAdmin ? ` ${prenomAdmin}` : ''}` : titre;
  // Le grand titre arrive en fondu avec sa page, seulement quand il change vraiment (pas au premier affichage).
  if ($('titre-page').textContent !== texteTitre && pageVue && pageVue !== page) {
    $('titre-page').classList.remove('change');
    void $('titre-page').offsetWidth; // relance le fondu
    $('titre-page').classList.add('change');
  }
  pageVue = page;
  $('titre-page').textContent = texteTitre;
  document.title = `Papote Admin · ${titre}`;
  // Fiche (commande, tablette, carte SIM…) : son propre titre suffit, le lien « ‹ Clients » remonte à la place du grand titre.
  document.querySelector('.contenu').classList.toggle('page-fiche', !!document.querySelector(`[data-panneau="${page}"] > p > a.retour`));
  $('periode').hidden = !AVEC_PERIODE.includes(page);
  montrerRecherche(page);
  $('p-etat').hidden = !AVEC_PERIODE.includes(page);
  // Adresse avec une ancre (ANCRES) : la page s'ouvre sur ce bloc ; sinon en haut.
  const ancre = ANCRES[location.hash.slice(1)];
  const placer = () => {
    if (!ancre) { window.scrollTo(0, 0); return; }
    if ($(ancre).tagName === 'DETAILS') $(ancre).open = true; // bloc replié (rentabilité) : l'ouvrir en y arrivant
    // Bloc dans le détail du Bilan, caché au téléphone : ouvrir le détail d'abord (regard neuf 31/12).
    const zoneBilan = $(ancre).closest('#bilan-zone');
    if (zoneBilan && $(ancre).closest('.bilan-detail') && !zoneBilan.classList.contains('detail-ouvert')) { zoneBilan.classList.add('detail-ouvert'); try { afficherMoisCompta(); } catch { /* données pas encore lues */ } }
    $(ancre).scrollIntoView({ block: 'center' });
  };
  placer();
  // Téléphone : le menu ☰ se replie juste après et la page restait un peu descendue (titre sous la barre).
  requestAnimationFrame(placer);
  // Clients déjà lus : affichés tout de suite, relus en fond s'ils datent de plus d'une minute.
  // Clients et Envois partagent la page : ses pastilles changent avec l'adresse.
  if (page === 'commandes' && donnees) afficherCommandes();
  if (page === 'clients' && ongletVu === 'attente' && connecte) montrerListeAttente();
  if (page === 'clients' && ongletVu === 'prevenir' && connecte) montrerPrevenir();
  if ((page === 'clients' || page === 'client') && connecte && (!clients || Date.now() - clientsLus > 60_000)) chargerClients();
  afficherFiche();
}

// Page tablette : relevés en direct (déclarés ici, afficherFiche les coupe dès le premier affichage).
let stopReleves = null;
let stopOrdre = null;
let minuterieOrdre = null; // « Pas de réponse » de l'ordre en cours : arrêtée avec lui quand on change de tablette
let membreTablette = null; // dernière fiche de membre lue (version, batterie, SIM, en ligne)
let familleTablette = null; // volumes de la famille

// Fiche ouverte dans l'adresse (#tablette/id ou #commande/id), redessinée à chaque nouvelle lecture des données.
function afficherFiche() {
  const [page, id, sous] = location.hash.slice(1).split('/');
  if (page !== 'tablette' && stopReleves) { stopReleves(); stopReleves = null; $('dt-agir').dataset.id = ''; }
  if (!donnees || !id) return;
  if (page === 'clients' && id === 'familles' && sous) remplirLiensFamille(decodeURIComponent(sous));
  if (page === 'tablette') remplirTablette(decodeURIComponent(id));
  if (page === 'commande') remplirCommande(decodeURIComponent(id));
  if (page === 'client') remplirClient(decodeURIComponent(id));
  if (page === 'depense') remplirPageDepense(decodeURIComponent(id));
  if (page === 'sim') remplirPageSim(decodeURIComponent(id));
  if (page === 'accessoire') (sous === 'mouvements' ? remplirPageMouvements : remplirPageAccessoire)(decodeURIComponent(id));
  if (page === 'service') remplirPageService(decodeURIComponent(id));
  if (page === 'nouveau') remplirNouveau(id);
}
window.addEventListener('hashchange', afficherPage);
// Le bloc « À faire » de la page des commandes suit « Envois » ou « Clients ».
window.addEventListener('hashchange', () => { if (donnees && /^#(envois|clients|commandes|commande\/|compta)/.test(location.hash)) afficherAccueil(); });
// Droits lus après la connexion (web/js/droits.js) : le menu, la page et « À faire » se recalent.
window.addEventListener('droits-admin', () => { afficherPage(); if (donnees) afficherAccueil(); });

// Téléphone : menu ☰ qui se déplie sous la barre du haut, refermé dès qu'on choisit une page.
function ouvrirMenu(ouvert) {
  document.querySelector('.nav').classList.toggle('ouvert', ouvert);
  $('nav-menu').setAttribute('aria-expanded', String(ouvert));
}
$('nav-menu').addEventListener('click', () => ouvrirMenu(!document.querySelector('.nav').classList.contains('ouvert')));
window.addEventListener('hashchange', () => ouvrirMenu(false));
// pointerdown, pas click : Safari iPhone n'envoie pas de click sur un simple texte, le menu restait ouvert.
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.nav')) ouvrirMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ouvrirMenu(false); });
afficherPage();

// ---------- Chargement ----------

// Tant que les données ne sont pas arrivées, chaque page montre des lignes fantômes sous ses onglets (comme l'accueil),
// au lieu d'une page blanche ou de cartes vides avec leur seul titre (revue des écrans de chargement, 1/12). La
// comptabilité attend aussi Stripe. statistiques.js pose la même classe « attend » sur sa page.
const PAGES_QUI_ATTENDENT = ['stock', 'compta', 'statistiques', 'outils', 'tablette', 'client', 'sim', 'nouveau', 'accessoire', 'inventaire', 'depense', 'commande', 'services', 'service'];
for (const nom of PAGES_QUI_ATTENDENT) {
  const page = document.querySelector(`[data-panneau="${nom}"]`);
  if (!page || page.querySelector(':scope > .fantome-page')) continue;
  const carte = () => h('div', { class: 'card' }, h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }));
  page.insertBefore(h('div', { class: 'fantome-page', role: 'status', 'aria-label': 'Chargement' }, carte(), carte()),
    page.querySelector(':scope > :not(.onglets):not(p):not(h2)'));
}
let chargementRate = false; // erreur du serveur : le bandeau rouge le dit, plus de lignes fantômes sans fin
function majAttente() {
  for (const nom of PAGES_QUI_ATTENDENT) {
    if (nom === 'statistiques') continue;
    document.querySelector(`[data-panneau="${nom}"]`)?.classList.toggle('attend', connecte && !chargementRate && (!donnees || (nom === 'compta' && !stripe)));
  }
}

// L'écran d'ouverture s'efface en fondu dès les premières données (ou sans connexion).
function fermerChargement() {
  const e = $('chargement');
  if (e.hidden || e.classList.contains('parti')) return;
  e.classList.add('parti');
  setTimeout(() => { e.hidden = true; }, 300);
}

onAuthStateChanged(getAuth(getApp('admin')), async (user) => {
  // Compte sans le badge administrateur : rien n'est chargé (admin.js le déconnecte et l'explique).
  if (user && (await user.getIdTokenResult().catch(() => null))?.claims?.admin !== true) user = null;
  connecte = !!user;
  prenomAdmin = ((user && user.displayName) || '').trim().split(/\s+/)[0] || '';
  if (!user) { fermerChargement(); return; }
  // La page apparaît tout de suite (menu, titres, cartes fantômes) ; les chiffres arrivent dedans,
  // au lieu d'un logo qui attend que toutes les données soient là (relecture du 28/10).
  if (!donnees) {
    $('kpi-mois').replaceChildren(...[0, 1, 2, 3].map(() => h('div', { class: 'stat fantome', 'aria-hidden': 'true' }, h('span', {}, '0'), h('p', {}, 'chargement'))));
    $('a-faire').replaceChildren(h('li', {}, h('div', { role: 'status', 'aria-label': 'Chargement' }, h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }), h('span', { class: 'fantome-ligne' }))));
  }
  majAttente();
  fermerChargement();
  reveiller();
  // Lus dès la connexion, pour que la page Clients s'ouvre sans attendre.
  chargerClients();
  const ongletClients = pageCourante() === 'clients' && document.querySelector('[data-panneau="clients"] .onglets button.actif')?.dataset.onglet;
  if (ongletClients === 'attente') montrerListeAttente();
  if (ongletClients === 'prevenir') montrerPrevenir();
  chargerDonnees();
  chargerMois();
  changerPeriode();
});

// Relevés des tablettes lus après les données de gestion : l'accueil reprend leurs alertes de réseau mobile.
document.addEventListener('papote:sim', () => { if (donnees) afficherAccueil(); });

// Toutes les 2 minutes quand la page est à l'écran : commandes, dépenses, À faire relus en silence (une lecture de
// gestionDonnees, quelques centaines de documents).
setInterval(async () => {
  if (!connecte || document.hidden || !donnees) return;
  try { donnees = await lireDonnees(true, { discret: true }); redessiner(); } catch (e) { /* réseau coupé : la prochaine fois */ }
}, 120_000);
// Connexion revenue : relecture, et le bandeau « Pas de connexion » s'en va.
window.addEventListener('online', async () => {
  if (!donnees) return;
  try { donnees = await lireDonnees(true); $('erreur').hidden = true; redessiner(); } catch (e) { /* encore coupé */ }
});
document.addEventListener('papote:maj', () => {
  chargerDonnees();
  chargerMois();
  changerPeriode();
});

// Une saisie en cours (champ touché, fenêtre ouverte) : la page ne se redessine pas sous les doigts ; les nouvelles
// données attendent la fin de la saisie (29/12 : relire souvent, sans que ça se voie).
const pageEnSaisie = () => !!document.querySelector('dialog[open]')
  || (document.activeElement && document.activeElement.matches('input:not([type=checkbox]):not([type=radio]), textarea, select'));
let redessinAttendu = false;
function redessiner() {
  if (pageEnSaisie()) { redessinAttendu = true; return; }
  redessinAttendu = false;
  const y = window.scrollY;
  preparerFormulaires();
  afficherTout();
  // Même endroit de la page, même si une liste a changé de hauteur pendant le dessin.
  if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
}
document.addEventListener('focusout', () => setTimeout(() => { if (redessinAttendu) redessiner(); }, 300));
document.addEventListener('close', () => setTimeout(() => { if (redessinAttendu) redessiner(); }, 300), true);

async function chargerDonnees() {
  chargementRate = false;
  // Rechargement de la page : les dernières données connues de cet onglet tout de suite, les nouvelles derrière.
  if (!donnees) {
    const connues = donneesConnues();
    if (connues) { donnees = connues; preparerFormulaires(); afficherTout(); fermerChargement(); }
  }
  try {
    const premiere = !donnees;
    donnees = await lireDonnees();
    $('erreur').hidden = true;
    if (premiere) { preparerFormulaires(); afficherTout(); } else redessiner();
  } catch (e) {
    // Données déjà affichées (celles de la dernière visite) : on le dit simplement, sans laisser croire que c'est à jour.
    if (donnees && !navigator.onLine) { faitEnGras($('erreur'), 'Pas de connexion. La page se mettra à jour dès son retour.'); $('erreur').hidden = false; }
    else erreur(e);
  }
  // Premier chargement terminé (ou en erreur) : l'indicateur d'ouverture disparaît.
  fermerChargement();
}

async function chargerMois() {
  const n = new Date();
  try {
    stripeAnnee = await lireStripeAnnee(true);
    const debutMois = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
    stripeMois = { ...stripeAnnee, mouvements: stripeAnnee.mouvements.filter((m) => m.le >= debutMois) };
    afficherAccueil();
    if (donnees) afficherImpots();
    // Les années précédentes ne sont lues qu'à partir de 2027 : avant, l'année en cours est le total.
    stripeTotal = n.getFullYear() > new Date(DEBUT_PAPOTE).getFullYear()
      ? await appeler('gestionStripe', { debut: DEBUT_PAPOTE, fin: new Date(n.getFullYear() + 1, 0, 1).getTime() }) : stripeAnnee;
    afficherAccueil();
  } catch (e) {
    console.warn('Stripe (mois en cours)', e);
  }
}

function afficherTout() {
  majAttente();
  if (donnees) {
    afficherAccueil();
    dessinerColis(donnees);
    dessinerInventaire(donnees);
    afficherStock();
    afficherSim();
    afficherAccessoires();
    afficherServices();
    afficherCommandes();
    afficherExpediteur();
    afficherReglagesCalculs();
    afficherFiche();
  }
  if (donnees && stripe) {
    afficherBilan();
    afficherFactures();
    afficherCompta();
    afficherGraphiques();
    afficherImpots();
    afficherRentabilite();
  }
}

// ---------- Période ----------

function calculerPeriode() {
  const n = new Date();
  const a = n.getFullYear();
  const m = n.getMonth();
  switch ($('p-choix').value) {
    case 'mois': return { debut: new Date(a, m, 1), fin: new Date(a, m + 1, 1) };
    case 'mois-1': return { debut: new Date(a, m - 1, 1), fin: new Date(a, m, 1) };
    case 'trimestre': {
      const t = Math.floor(m / 3) * 3;
      return { debut: new Date(a, t, 1), fin: new Date(a, t + 3, 1) };
    }
    case 'annee-1': return { debut: new Date(a - 1, 0, 1), fin: new Date(a, 0, 1) };
    case 'perso': {
      const du = $('p-du').value;
      const au = $('p-au').value;
      if (!du || !au) return null;
      const [y1, m1, d1] = du.split('-').map(Number);
      const [y2, m2, d2] = au.split('-').map(Number);
      return { debut: new Date(y1, m1 - 1, d1), fin: new Date(y2, m2 - 1, d2 + 1) };
    }
    default: return { debut: new Date(a, 0, 1), fin: new Date(a + 1, 0, 1) };
  }
}

function etiquettePeriode() {
  if (!periode) return '';
  const iso = (ms) => new Date(ms).toLocaleDateString('sv-SE');
  return `${iso(periode.debut)}_${iso(periode.fin - 1)}`;
}

const dans = (p, ms) => ms != null && ms >= p.debut && ms < p.fin;
const dansPeriode = (ms) => dans(periode, ms);

// Stripe est lu une seule fois pour l'année en cours, partagé par l'accueil et le bilan : une période qui tient dans
// l'année (ce mois-ci, ce trimestre, cette année…) en est tirée sans nouvel appel, avec le même filtre par date
// que le serveur. Avant, l'ouverture et chaque modification relisaient deux fois la même année dans Stripe.
let anneeStripe = null;
function bornesAnnee() {
  const a = new Date().getFullYear();
  return { debut: new Date(a, 0, 1).getTime(), fin: new Date(a + 1, 0, 1).getTime() };
}
function lireStripeAnnee(relire = false) {
  const b = bornesAnnee();
  if (relire || !anneeStripe || anneeStripe.debut !== b.debut) {
    const promesse = appeler('gestionStripe', b);
    anneeStripe = { debut: b.debut, promesse };
    promesse.catch(() => { if (anneeStripe && anneeStripe.promesse === promesse) anneeStripe = null; });
  }
  return anneeStripe.promesse;
}
function lireStripe(p) {
  const b = bornesAnnee();
  if (p.debut < b.debut || p.fin > b.fin) return appeler('gestionStripe', p);
  return lireStripeAnnee().then((a) => ({
    ...a,
    factures: a.factures.filter((f) => dans(p, f.le)),
    mouvements: a.mouvements.filter((m) => dans(p, m.le)),
  }));
}

let demande = 0;
async function changerPeriode() {
  const perso = $('p-choix').value === 'perso';
  $('p-du-l').hidden = !perso;
  $('p-au-l').hidden = !perso;
  const p = calculerPeriode();
  if (!p || p.fin <= p.debut) {
    $('p-etat').textContent = p ? 'La date de fin est avant la date de début.' : 'Choisissez les deux dates.';
    return;
  }
  periode = { debut: p.debut.getTime(), fin: p.fin.getTime() };
  $('bilan-titre').textContent = `Bilan Papote du ${jour(periode.debut)} au ${jour(periode.fin - 1)}`;
  $('p-etat').textContent = 'Lecture de Stripe…';
  const n = ++demande;
  try {
    const r = await lireStripe(periode);
    if (n !== demande) return;
    stripe = r;
    $('p-etat').textContent = `Du ${jour(periode.debut)} au ${jour(periode.fin - 1)}`;
    afficherTout();
  } catch (e) {
    if (n === demande) {
      $('p-etat').textContent = '';
      erreur(e);
    }
  }
}
$('p-choix').addEventListener('change', changerPeriode);
$('p-du').addEventListener('change', changerPeriode);
$('p-au').addEventListener('change', changerPeriode);

// ---------- Calculs ----------

const ENCAISSEMENTS = ['abonnement', 'tablette-non-rendue'];

function totaux(mouvements, depenses) {
  const t = { encaisse: 0, rembourse: 0, frais: 0, depenses: 0 };
  for (const m of mouvements) {
    if (ENCAISSEMENTS.includes(m.nature)) t.encaisse += m.montant;
    else if (m.nature === 'remboursement' || m.nature === 'litige') t.rembourse += -m.montant;
    if (m.nature !== 'virement') t.frais += m.frais;
    if (m.nature === 'frais') t.frais += -m.montant;
  }
  for (const d of depenses) t.depenses += d.montant;
  t.net = t.encaisse - t.rembourse - t.frais;
  t.resultat = t.net - t.depenses;
  return t;
}

const depensesDe = (p) => donnees.depenses.filter((d) => dans(p, d.date)).sort((a, b) => a.date - b.date);
const depensesPeriode = () => depensesDe(periode);
const recettes = () => stripe.mouvements.filter((m) => ENCAISSEMENTS.includes(m.nature) || m.nature === 'remboursement' || m.nature === 'litige');

function moisDeLaPeriode() {
  const cles = [];
  const d = new Date(periode.debut);
  d.setDate(1);
  // Pas de mois à venir dans le bilan.
  const fin = Math.min(periode.fin, Date.now());
  while (d.getTime() < fin) {
    cles.push(moisCle(d.getTime()));
    d.setMonth(d.getMonth() + 1);
  }
  return cles;
}

function bilanMensuel() {
  const deps = depensesPeriode();
  return moisDeLaPeriode().map((cle) => ({
    cle,
    ...totaux(stripe.mouvements.filter((m) => moisCle(m.le) === cle), deps.filter((d) => moisCle(d.date) === cle)),
  }));
}

// La tablette de cette commande est-elle chez sa famille ? Même règle que le serveur (functions/famille-preparee.js,
// tabletteDansLaFamille) : depuis la « famille préparée » (05/11), la commande a sa famille dès le paiement, c'est
// l'entrée de la tablette qui compte (tabletteRelieeLe) ; avant, la commande reliée (audit du 11/11, point 1).
const tabletteDansLaFamille = (c) => !!c && (c.famillePreparee ? !!c.tabletteRelieeLe : !!c.fid);

// Colis noté parti mais sa tablette encore « Préparée » (sortie du stock ratée) : la tablette, sinon null. Même règle
// que « Finir le départ » sur la page de la tablette.
function departPasFini(c) {
  if (!c || c.expedition !== 'envoyee' || !donnees) return null;
  const liees = donnees.stock.filter((x) => x.commande === c.id);
  if (liees.some((x) => !['en-stock', 'preparee'].includes(x.etat))) return null;
  return liees.find((x) => x.etat === 'preparee') || null;
}

// Matériel reçu, mais le prélèvement de ce qui manquait a été refusé : la somme encore due (centimes), 0 sinon. Une part
// peut déjà avoir été gardée sur le remboursement (retenue, functions/index.js tabletteRendue).
function resteDuAuRetour(c) {
  const r = c.restitution || {};
  return r.statut === 'echec' && r.recueLe ? Math.max(0, (r.montant || 0) - (r.retenue || 0)) : 0;
}

// État d'une commande pour le suivi.
function etatCommande(c) {
  if (c.expedition === 'annulee') return 'annulee';
  const r = c.restitution && c.restitution.statut;
  // Matériel reçu mais ce qui manquait pas payé (recueLe, 24/12) : la tablette n'est plus à récupérer.
  if (r === 'echec' && c.restitution.recueLe) return 'terminee';
  if (r === 'attendue' || r === 'echec') return 'retour';
  // Commande offerte d'une famille supprimée : finie dès que sa tablette n'est plus chez le proche.
  if (r === 'a-recuperer') {
    const t = donnees && donnees.stock.find((x) => x.commande === c.id);
    return t && !['envoyee', 'chez-client', 'en-retour'].includes(t.etat) ? 'terminee' : 'retour';
  }
  if (r === 'rendue' || r === 'facturee' || ['resilie', 'canceled'].includes(c.abonnement)) return 'terminee';
  if (c.expedition === 'a-preparer') return 'a-envoyer';
  // Prélèvement SEPA pas encore confirmé par la banque : ne pas envoyer.
  if (c.expedition === 'paiement-en-attente') return 'paiement';
  if (c.expedition === 'envoyee' && !tabletteDansLaFamille(c)) return 'en-route';
  // Résiliation demandée (par le client ou depuis l'admin) : encore en service jusqu'à la date d'arrêt.
  if (c.resiliationLe) return 'arret';
  return 'active';
}
const ETATS_COMMANDE = {
  'a-envoyer': ['À envoyer', 'info'],
  paiement: ['Paiement en attente', ''],
  'en-route': ['En route', 'info'],
  active: ['En service', 'ok'],
  arret: ['Arrêt prévu', 'info'],
  retour: ['Tablette à récupérer', 'ko'],
  terminee: ['Terminée', ''],
  annulee: ['Annulée', ''],
};
const ABONNEMENTS = {
  offert: 'offert', actif: 'actif', impaye: 'impayé', suspendu: 'suspendu', resilie: 'résilié', aucun: 'sans abonnement', installation: 'installation en cours',
  canceled: 'résilié', active: 'actif', trialing: 'premier mois', past_due: 'impayé',
};
const RETOURS = {
  attendue: 'Retour attendu', 'a-recuperer': 'Matériel offert encore à récupérer', echec: 'Non rendue, prélèvement non autorisé', rendue: 'Tablette rendue', facturee: 'Matériel non rendu, prélevé',
};
const REMBOURSEMENTS = {
  'en-cours': 'en cours de remboursement', 'au-retour': 'remboursés au retour', fait: 'remboursés', echec: 'à rembourser depuis Stripe',
};
// Offre unique depuis le 29/10/2026 : « wifi » ne reste que pour les anciennes commandes de test.
const FORMULES = { sim: 'Tout compris', wifi: 'Sur la box' };
const formuleTexte = (c) => [FORMULES[c.formule] || c.formule, c.tablette === 'achetee' ? 'tablette achetée' : null,
  c.offerte ? 'offerte' : null]
  .filter(Boolean).join(', ');
// Matériel reçu mais manquant pas payé : la tablette est rendue, seul ce qui manque reste dû.
const retourTexte = (r) => (r.perduEnRoute ? 'Colis de retour perdu, rien facturé' : r.statut === 'echec' && r.recueLe ? 'Revenue, matériel manquant pas payé' : RETOURS[r.statut] || r.statut);
const nomCommande = (c) => [codeCommande(c.code), c.nom || c.email].filter(Boolean).join(' · ') || c.id;

// État affiché d'une tablette : « Envoyée » devient « Chez le client » dès qu'elle est entrée dans la famille.
function etatTablette(t) {
  const c = t.commande && donnees.commandes.find((x) => x.id === t.commande);
  if (t.etat === 'envoyee' && tabletteDansLaFamille(c)) return 'chez-client';
  return t.etat;
}
const ETATS_OK = ['chez-client'];
const ETATS_KO = ['perdue', 'hors-service', 'a-reparer', 'revenue'];
// Une couleur par étape, la même partout (Tanguy 29/12 : « préparée est de la même couleur que pas encore reçue ») :
// classe etat-… (admin-ui.css), en plus de ok/ko gardés pour le reste de la page.
const classeEtat = (e) => `${ETATS_OK.includes(e) ? 'ok' : ETATS_KO.includes(e) ? 'ko' : e === 'en-stock' ? 'info' : 'neutre'} etat-${e}`;

// Pièces d'une tablette : les siennes et celles de son achat.
function piecesTablette(t) {
  const achat = t.depense && donnees.depenses.find((d) => d.id === t.depense);
  return [...(t.pieces || []), ...((achat && achat.pieces) || [])];
}

const DISPONIBLES = ['en-stock', 'preparee'];
// Tablette jumelée à une famille sans commande (la tablette de test dans la « famille test ») : jamais à vendre,
// sans rien à cocher (Tanguy, 5/11). Elle sort d'elle-même du stock libre, comme sur le site (functions/stock.js).
const dansUneFamille = (t) => !!t.fid && !t.commande;
const nomFamille = (fid) => ((donnees.familles || []).find((f) => f.id === fid) || {}).nom || 'sans nom';
const pasAVendre = (t) => `Dans la famille ${nomFamille(t.fid)} : pas à vendre`;
// Libre pour un client : en stock ou préparée, sans commande, dans aucune famille,
// ni d'essai ni hors critères pas gardée (installation par QR), comme functions/stock.js.
const tabletteLibre = (t) => DISPONIBLES.includes(t.etat) && !t.commande && !t.fid && t.essai !== true && !t.horsCriteres;
// Alerte notée au jumelage. « Jumelée sans commande » n'en est plus une : la tablette n'est simplement pas à vendre.
const alerteJumelage = (t) => (t.alerteJumelage === 'jumelée sans commande' ? null : t.alerteJumelage || null);
// Tablettes du stock qui peuvent partir : libres, ou déjà réservées à une commande pas encore envoyée.
function tablettesPretes() {
  const aEnvoyer = new Set(donnees.commandes.filter((c) => etatCommande(c) === 'a-envoyer').map((c) => c.id));
  return donnees.stock.filter((t) => tabletteLibre(t) || (DISPONIBLES.includes(t.etat) && t.commande && aEnvoyer.has(t.commande)));
}

// Installation par QR (functions/installation-qr.js) : ce que la tablette a signalé, bien visible.
function badgesInstallation(t) {
  return [
    t.horsCriteres ? badge('hors critères', 'ko') : null,
    t.simPin ? badge('SIM avec code PIN', 'ko') : null,
    t.essai === true ? badge('tablette d\'essai', 'info') : null,
  ].filter(Boolean);
}

// ---------- Accueil ----------

let filtreTaches = null; // pastille choisie au-dessus de « À faire » (null : pas encore choisie)
let tachesToutes = false; // « Voir les autres » touché

let suiviMasqueesEnCours = false; // un seul appel de suivi des lignes vues à la fois
// Pannes de Papote, comptées avec « Services » (la sauvegarde en retard a déjà sa ligne « À faire »).
const pannesPapote = () => ((donnees.etat && donnees.etat.lignes) || []).filter((l) => l.etat === 'panne' && !(l.sujet === 'sauvegarde' && donnees.sauvegardeAFaire));

// « Prévenez-moi sur ce téléphone » (25/12) : proposé à l'accueil tant que ce téléphone ne reçoit pas les
// notifications de l'admin ; « Plus tard » la range 14 jours. L'état est lu une fois, puis gardé.
let notifProposee = null;
import('./notif-admin.js').then(async (n) => {
  const etat = await n.etatNotif();
  $('btn-notif-couper').hidden = etat !== 'actif';
  if (etat === 'actif') n.rafraichirNotif(appeler).catch((e) => console.warn('Notification de l\'admin', e));
  return n.aProposer();
}).then((oui) => { notifProposee = oui; if (oui && donnees) afficherAccueil(); }).catch(() => { notifProposee = false; });
$('btn-notif-couper').addEventListener('click', async () => {
  try {
    await patienter('Arrêt des notifications…', async () => (await import('./notif-admin.js')).couperNotif(appeler));
    $('btn-notif-couper').hidden = true;
    annoncer('Ce téléphone ne sera plus prévenu');
  } catch (e) {
    prevenir(messageErreur(e));
  }
});
let notifPreparee = false;
function carteNotif() {
  if (!notifProposee) return null;
  // Préparé pendant qu'on lit la carte : le service worker s'installe, la fonction du serveur se réveille.
  if (!notifPreparee) {
    notifPreparee = true;
    import('./notif-admin.js').then((n) => n.preparerNotif()).catch(() => {});
    appeler('gestionNotifAdmin', { action: 'reveil' }).catch(() => {});
  }
  const activer = h('button', { type: 'button', class: 'primary' }, 'Me prévenir ici');
  activer.addEventListener('click', async () => {
    boutonCharge(activer, true);
    try {
      const n = await import('./notif-admin.js');
      const ok = await n.activerNotif(appeler);
      notifProposee = false;
      $('btn-notif-couper').hidden = !ok;
      afficherAccueil();
      if (ok) annoncer('Ce téléphone sera prévenu'); else prevenir('Les notifications sont refusées sur ce téléphone. Autorisez-les dans les réglages du navigateur, puis réessayez.');
    } catch (e) {
      boutonCharge(activer, false);
      prevenir(messageErreur(e), { lien: lienErreur(e) });
    }
  });
  return h('div', { class: 'carte-maintenant cm-notif' },
    h('p', { class: 'cm-titre' }, 'Être prévenu sur ce téléphone'),
    h('p', { class: 'cm-detail' }, 'Une nouvelle commande, une tablette muette, une remarque : une notification, sans ouvrir l\'admin.'),
    h('div', { class: 'cm-boutons' }, activer,
      h('button', { type: 'button', class: 'secondary', onclick: async () => { (await import('./notif-admin.js')).repousser(); notifProposee = false; afficherAccueil(); } }, 'Plus tard')));
}


// « Prévenir » vient de changer le message affiché (prevenir.js) : l'accueil suit sans attendre.
document.addEventListener('annonce-lue', (e) => {
  if (!donnees || JSON.stringify(donnees.annonceAFaire || null) === JSON.stringify(e.detail)) return;
  donnees.annonceAFaire = e.detail;
  afficherAccueil();
});

function afficherAccueil() {
  if (!donnees) return;
  const cmd = donnees.commandes;
  const aEnvoyer = cmd.filter((c) => etatCommande(c) === 'a-envoyer').length;
  const sansJumelage = cmd.filter((c) => etatCommande(c) === 'en-route' && c.envoyeeLe && Date.now() - c.envoyeeLe > 20 * 864e5).length;
  const aRembourser = cmd.filter((c) => c.remboursement && c.remboursement.statut === 'echec').length;
  const dispo = tablettesPretes().length;
  const manque = Math.max(0, aEnvoyer - dispo);
  const aVerifier = donnees.stock.filter((t) => t.etat === 'revenue').length;
  const tachesCoupees = ((donnees.taches && donnees.taches.taches) || []).filter((t) => t.argent && t.coupee);
  const problemes = donnees.automatique ? (donnees.automatique.erreurs || []).length : 0;
  const simsAResilierListe = lignesSim().filter((l) => l.aResilier).map((l) => donnees.sims.find((x) => x.id === l.t.simId) || l.t);
  const simsAResilier = simsAResilierListe.length;
  const simsARegarderListe = donnees.sims.filter((l) => alertesSim(l).length);
  const simsARegarder = simsARegarderListe.length;
  const remplacees = donnees.stock.filter((t) => t.etat === 'en-retour' && t.remplaceePour).length;
  const parCommande = new Map(donnees.stock.filter((t) => t.commande).map((t) => [t.commande, t]));
  const clientsSansSimListe = cmd.filter((c) => c.expedition !== 'annulee' && c.formule === 'sim' && parCommande.get(c.id)
    && ['envoyee', 'chez-client', 'en-retour'].includes(parCommande.get(c.id).etat) && !parCommande.get(c.id).sim).map((c) => parCommande.get(c.id));
  const clientsSansSim = clientsSansSimListe.length;
  // Déclarée perdue et rien derrière : le client continue de payer sans tablette (même règle qu'incoherences, serveur).
  const autres = new Set(donnees.stock.filter((t) => t.commande && t.etat !== 'perdue').map((t) => t.commande));
  const clientsPerdue = cmd.filter((c) => c.expedition !== 'annulee' && parCommande.has(c.id) && !autres.has(c.id) && !c.restitution);
  const accessoires = accessoiresAPrevoir().filter((a) => a.manque || a.bas);
  const bas = stockBas();
  const services = servicesAFaire();
  // Achats enregistrés depuis la confirmation de commande : facture à télécharger chez le vendeur (après 7 jours, Tanguy
  // 24/12 : le même délai partout, le temps de recevoir les factures).
  const jumelagesAVoir = donnees.stock.filter(alerteJumelage);
  const aRappeler = donnees.annonceAFaire;
  const annonce = aRappeler && { titre: aRappeler.titre, detail: `${aRappeler.qui} lisent ce message ${aRappeler.depuis}` };
  // Même règle que aFaire (functions/gestion.js) : batterie usée, la tablette revenue ne repart pas.
  const usees = donnees.stock.filter((t) => t.etat === 'revenue' && t.usure);
  const facturesAttendues = donnees.depenses.filter((d) => d.confirmation && !d.depuis && Date.now() - (d.date || 0) > JOURS_FACTURE_MANQUANTE * 864e5);
  // Dépense « chaque mois » sans sa facture 7 jours après sa date (Tanguy 21/12), même texte que le récap du serveur.
  const facturesMensuelles = donnees.depenses.filter((d) => d.depuis && etatFactureMois(d) === 'manque');
  const aVerifierMail = donnees.depenses.filter((d) => d.aVerifier);
  // Même règle que sansFacture (functions/gestion.js).
  const sansFactureListe = donnees.stock.filter((t) => t.prixAchat == null && !t.acheteeLe && !t.depense
    && !['perdue', 'hors-service'].includes(t.etat) && (t.creeLe || t.preparee || Date.now()) < Date.now() - JOURS_FACTURE_MANQUANTE * 864e5);
  // Tablette installée alors que son achat attend sur une autre fiche : une seule ligne, sur la tablette, au lieu de
  // « reçue sans facture » + « facture à télécharger » pour la même tablette (Tanguy, 2026-10-27).
  const aRelier = sansFactureListe.filter((t) => fichesAchetees(t).length);
  const achatsARelier = new Set(aRelier.flatMap((t) => fichesAchetees(t).map((x) => x.depense)).filter(Boolean));
  const sansFactureSeules = sansFactureListe.filter((t) => !aRelier.includes(t));
  const sansFacture = sansFactureSeules.length;
  // Ajoutée depuis moins de 7 jours : la facture peut encore arriver.
  const attendAchat = (x) => (x.creeLe || 0) > Date.now() - JOURS_FACTURE_MANQUANTE * 864e5;
  const simsSansAchatListe = donnees.sims.filter((l) => !l.depense && l.statut !== 'resiliee' && !attendAchat(l));
  const simsSansAchat = simsSansAchatListe.length;
  const accessoiresSansAchatListe = donnees.accessoires.filter((x) => !(x.depenses || []).length && (x.quantite || 0) > 0 && !x.gratuit && !attendAchat(x));
  const sansDepense = (donnees.services || []).filter((x) => x.etatDepense === 'manque');
  // Seulement pour qui a la compta : le serveur refuse « Pas une dépense » aux autres (relecture admin-8, point 10).
  const sansFactureBanque = mesDroits().espaces.includes('compta') ? ((donnees.banque && donnees.banque.sansFacture) || []) : [];
  const erreursMail = donnees.courrier ? (donnees.courrier.erreurs || []).length : 0;
  const tva = franchiseTva();

  // Liens précis : une ligne par tablette ou commande concernée, qui ouvre sa page.
  const tabletteDe = (c) => donnees.stock.find((t) => t.commande === c.id);
  const nomT = (t) => `Tablette ${t.ref || t.numero || t.modele || ''}`.trim();
  const versTablette = (t) => `#tablette/${encodeURIComponent(t.id)}`;
  const versCommande = (c) => `#commande/${encodeURIComponent(c.id)}`;
  const versSim = (l) => (donnees.sims.includes(l) ? `#sim/${encodeURIComponent(l.id)}` : versTablette(l));
  const versAccessoire = (a) => `#accessoire/${encodeURIComponent(a.id)}`;
  // Une ligne qui compte des éléments : un seul, sa fiche ; plusieurs, la liste où ils ressortent.
  const vers = (liste, fiche, page) => (liste.length === 1 ? fiche(liste[0]) : page);
  const montrer = (liste) => (liste.length > 1 ? { montrer: liste.map((x) => x.id) } : undefined);
  const versReclamation = (c) => (enReclamation(c) && c.email ? `#client/${encodeURIComponent(c.email.toLowerCase())}` : versCommande(c));
  const aReclamer = (c) => !c.reclamation || !!c.reclamation.prochaine;
  let taches = [
    // Paiement douteux (fausses-commandes.js) : à regarder avant l'envoi, jusqu'à « C'est vérifié ».
    ...cmd.filter((c) => paiementDouteux(c) && ['a-preparer', 'paiement-en-attente'].includes(c.expedition))
      .map((c) => [1, `Vérifier avant d'envoyer : ${c.nom || c.email || 'client'}`, versCommande(c), 'ko', null, 'argent']),
    // Client qui recommande (même IBAN, e-mail, téléphone ou adresse), avant l'envoi : gros signal s'il a déjà mal payé.
    ...cmd.filter((c) => c.alerteDoublon && ['a-preparer', 'paiement-en-attente'].includes(c.expedition))
      .map((c) => (c.alerteDoublon.mauvaisPayeur
        ? [1, `⚠ Ne pas envoyer avant vérification : ${c.nom || c.email || 'client'} a déjà été mauvais payeur (${c.alerteDoublon.raisons.join(', ')})`, versCommande(c), 'ko']
        : [1, `2e commande du même client : ${c.nom || c.email || 'client'}, vérifier avant d'envoyer`, versCommande(c), ''])),
    // Le travail du jour (tests du 30/11 : l'envoi était caché derrière la pastille « Urgent ») : une ligne par
    // commande à envoyer, toujours en tête, qui ouvre la commande et son bouton « Préparer l'envoi ». Au-delà de 3,
    // une seule ligne vers la liste.
    ...(aEnvoyer <= 3 ? cmd.filter((c) => etatCommande(c) === 'a-envoyer')
      // Délai promis dépassé (serveur : enRetard) : en premier, en rouge.
      .sort((a, b) => (b.enRetard === true) - (a.enRetard === true))
      .map((c) => [1, `Commande à envoyer : ${c.nom || c.email || 'client'}${c.enRetard ? ', délai promis dépassé' : c.preparation && Object.keys(c.preparation.faits || {}).length ? ', préparation commencée' : ''}`, versCommande(c), manque || c.enRetard ? 'ko' : '', null, 'envoi'])
      : [(() => { const r = cmd.filter((c) => etatCommande(c) === 'a-envoyer' && c.enRetard).length;
        return [aEnvoyer, `${aEnvoyer} commandes à envoyer${r ? `, dont ${r} en retard` : ''}`, '#envois', manque || r ? 'ko' : '', null, 'envoi']; })()]),
    [manque, `Il manque ${pluriel(manque, 'tablette')} en stock pour les envoyer`, '#stock', 'ko'],
    // Cartes SIM qui manquent pour les envois avec carte SIM (semaine de 20 clients, 31/12 : 20 commandes, 0 carte).
    ...(() => {
      const besoin = cmd.filter((c) => etatCommande(c) === 'a-envoyer' && c.formule !== 'wifi' && !(donnees.stock.find((t) => t.commande === c.id) || {}).sim).length;
      // Comme le serveur : cartes libres (neuves ou déjà payées) et cartes déjà dans une tablette libre.
      const libres = (donnees.sims || []).filter((l) => ['stock', 'active'].includes(l.statut) && !l.tablette).length
        + donnees.stock.filter((t) => tabletteLibre(t) && (t.simId || t.sim)).length;
      const n = Math.max(0, besoin - libres);
      return n ? [[n, `Il manque ${n} ${n > 1 ? 'cartes SIM' : 'carte SIM'} en stock pour les envoyer`, '#stock/sim', 'ko']] : [];
    })(),
    // Tablette de remplacement ou réparée prête à repartir (serveur : remplacement.aPartir) : le client est sans tablette.
    // Remplaçante partie depuis 20 jours sans arriver (serveur : remplacement.enRoute) : perdue en route ? (comme le récap).
    ...cmd.filter((c) => c.remplacement && c.remplacement.enRoute && c.remplacement.renvoyeeLe && Date.now() - c.remplacement.renvoyeeLe > 20 * 864e5)
      .map((c) => [1, `Tablette de remplacement pas arrivée après 20 jours : ${c.nom || c.email || 'client'}`, versCommande(c), 'ko', null, 'argent']),
    ...cmd.filter((c) => c.remplacement && c.remplacement.aPartir === true && !c.remplacement.renvoyeeLe)
      .map((c) => [1, `Client sans tablette : renvoyer celle de ${c.nom || c.email || 'client'}`, versCommande(c), 'ko', null, 'argent']),
    // Colis suivi jamais noté retiré : il est perdu ou il revient (les deux gestes sont sur la commande).
    ...cmd.filter((c) => etatCommande(c) === 'en-route' && c.envoyeeLe && Date.now() - c.envoyeeLe > 20 * 864e5 && jamaisRetire(c))
      .map((c) => [1, `Colis pas retiré après 20 jours : ${c.nom || c.email || 'client'}, regarder le suivi, puis « Colis perdu » ou « Colis revenu »`, versCommande(c), 'ko']),
    // Tablettes pas jumelées : une seule ligne au-delà de 2 (semaine de 20 clients, 31/12 : six lignes pareilles).
    ...(() => {
      const l = cmd.filter((c) => etatCommande(c) === 'en-route' && c.envoyeeLe && Date.now() - c.envoyeeLe > 20 * 864e5 && !jamaisRetire(c));
      return l.length > 2 ? [[l.length, `${l.length} tablettes pas jumelées après 20 jours : appeler ${l.map((c) => c.nom || c.email || 'client').join(', ')}`, '#commandes', 'ko']]
        : l.map((c) => [1, `Tablette pas jumelée après 20 jours : ${c.nom || c.email || 'client'}, l'appeler`, versCommande(c), 'ko']);
    })(),
    ...cmd.filter((c) => etatCommande(c) === 'retour' && c.restitution.statut !== 'echec').map((c) => {
      const t = tabletteDe(c);
      const main = c.restitution.mainPropreLe ? ' (en main propre)' : '';
      return [1, `${t ? nomT(t) : 'Tablette'} à récupérer chez ${c.nom || c.email || 'le client'}${main}`, t ? versTablette(t) : versCommande(c), ''];
    }),
    // Matériel noté reçu, mais la fiche de la tablette dit encore qu'elle est chez le client (suite interrompue).
    ...cmd.filter((c) => c.restitution && c.restitution.recueLe).map((c) => [c, tabletteDe(c)])
      .filter(([, t]) => t && ['chez-client', 'envoyee', 'en-retour'].includes(t.etat))
      .map(([c, t]) => [1, `${nomT(t)} revenue chez Papote : noter sa fiche « Revenue, à vérifier »`, versTablette(t), '']),
    ...donnees.stock.filter((t) => t.etat === 'revenue' && !t.usure)
      .map((t) => [1, `${nomT(t)} revenue, à vérifier avant de remettre en stock`, versTablette(t), '']),
    ...cmd.filter((c) => c.remboursement && c.remboursement.statut === 'echec')
      .map((c) => [1, `Remboursement échoué : ${c.nom || c.email || 'un client'}, à faire depuis Stripe`, versCommande(c), 'ko']),
    // Impayés et pauses : plus de ligne (Tanguy, 08/12 : « minimiser mon travail ») ; relances, pause à 7 jours et arrêt
    // à 30 jours se font seuls. La page de la famille garde son bloc « Impayé ».
    // Seul cas gardé (relecture du 08/12, même texte que aFaire de functions/gestion.js) : l'arrêt automatique à
    // 30 jours de pause n'a pas marché depuis 2 jours. Sans cette ligne, la famille resterait en pause sans fin.
    // Arrêt des impayés coupé (Réglages > Automatique) : la ligne « Tâche coupée » suffit.
    ...(tachesCoupees.some((t) => t.id === 'impayes') ? [] : donnees.familles).filter((f) => f.statut === 'suspendu' && !f.resiliationLe && (f.suspenduLe || f.majLe) && Date.now() - (f.suspenduLe || f.majLe) >= 32 * 864e5).map((f) => {
      const c = cmd.find((x) => x.fid === f.id && x.expedition !== 'annulee');
      return [1, `Famille ${f.nom || 'sans nom'} en pause pour impayé depuis ${Math.floor((Date.now() - (f.suspenduLe || f.majLe)) / 864e5)} jours : l'arrêt automatique n'a pas marché, toucher « Arrêter l'abonnement » sur sa commande`,
        c ? versCommande(c) : `#clients/familles/${encodeURIComponent(f.id)}`, 'ko'];
    }),
    // Colis jamais retiré au relais, revenu à l'expéditeur d'après Sendcloud (A3).
    ...cmd.filter((c) => etatCommande(c) === 'en-route' && c.etiquettes && c.etiquettes.aller && c.etiquettes.aller.retourExpediteur)
      .map((c) => [1, `Colis de ${c.nom || c.email || 'un client'} en retour chez vous (jamais retiré) : « Colis revenu » dans le ⋮ de la commande l'annule et rembourse`, versCommande(c), 'ko']),
    ...cmd.filter((c) => c.dernierMois && c.dernierMois.statut === 'echec')
      .map((c) => [1, `Dernier mois non autorisé par la banque : ${c.nom || c.email || 'client'}, le contacter`, versCommande(c), 'ko']),
    // Mois impayés toujours pas réglés 30 jours après l'arrêt pour impayé, malgré 2 nouveaux essais et 2 e-mails
    // (functions/dette.js, Tanguy 10/12 : « il faut les réclamer »). Même texte que aFaire de functions/gestion.js.
    // La ligne ouvre la fiche du client, où sont les étapes (reclamation.js) ; elle se tait pendant les 15 jours de la lettre.
    ...cmd.filter((c) => c.dette && c.dette.statut === 'a-voir' && aReclamer(c) && !(c.restitution && c.restitution.statut === 'echec'))
      .map((c) => [1, `Mois impayés pas réglés : appeler ${c.nom || c.email || 'la famille'} (${euros(c.dette.montant)} à régler)`, versReclamation(c), 'ko']),
    // Payeur changé, sa carte pas encore ajoutée : l'ancienne est encore prélevée (functions/carte-attendue.js, ligne).
    ...cmd.filter((c) => c.carteAttendue).map((c) => [1, c.carteAttendue.texte, versCommande(c), 'ko']),
    // Panne finie : jours sans tablette à rembourser, oui ou non (functions/panne-prorata.js).
    ...cmd.flatMap((c) => (c.pannesProposees || []).map((p) => [2, p.texte, versCommande(c)])),
    // Contrôle de nuit Stripe ↔ base (functions/abonnement.js, ecartsStripe), mêmes textes que le récap du lundi. Seul le
    // récap les montrait. Réglé dans la journée (commande offerte ou annulée depuis) : la ligne part sans attendre la nuit.
    ...((donnees.automatique && donnees.automatique.rapprochement) || []).filter((l) => l.texte).map((l) => ({ ...l, c: donnees.commandes.find((x) => x.id === l.commande) }))
      .filter((l) => !(l.c && l.inconnu && (l.c.offerte || l.c.expedition === 'annulee')))
      .map((l) => [1, l.texte, l.c ? versCommande(l.c) : l.famille ? `#clients/familles/${encodeURIComponent(l.famille)}` : '#commandes', 'ko']),
    // Après un décès, rien n'est prélevé tout seul (Tanguy, 09/12) : en rouge, à lui d'appeler la famille.
    ...cmd.filter((c) => c.restitution && c.restitution.statut === 'attendue' && c.restitution.deuilAVoirLe)
      .map((c) => [1, `Tablette pas rendue 60 jours après un décès : appeler ${c.nom || c.email || 'la famille'}, rien n'a été prélevé`, versCommande(c), 'ko']),
    // Colis noté déposé mais la tablette pas sortie du stock (réseau coupé, fenêtre fermée ; 24/12).
    ...cmd.filter((c) => departPasFini(c)).map((c) => [1, `Départ pas fini : ${nomT(departPasFini(c))} est encore « Préparée » alors que le colis de ${c.nom || c.email || 'la commande'} est déposé`, versTablette(departPasFini(c)), 'ko']),
    ...cmd.filter((c) => c.restitution && c.restitution.statut === 'echec' && aReclamer(c))
      .map((c) => [1, c.restitution.recueLe
        ? `Matériel manquant pas payé (${euros(resteDuAuRetour(c))}) : ${c.nom || c.email || 'client'}, le contacter`
        : `Tablette pas rendue ni payée : réclamer l'argent à ${c.nom || c.email || 'client'}`, versReclamation(c), 'ko']),
    // Paiement contesté : montré jusqu'à ce qu'il soit gagné ou noté réglé, sans limite de temps (functions/contestations.js).
    ...donnees.commandes.filter((c) => c.contestationAFaire).map((c) => [1, c.contestationAFaire, versCommande(c), 'ko', null, 'argent']),
    [simsAResilier, `${simsAResilier} ${simsAResilier > 1 ? 'forfaits SIM payés' : 'forfait SIM payé'} depuis 30 jours pour une tablette sans client : à réutiliser, sinon à résilier`, vers(simsAResilierListe, versSim, '#stock/sim'), 'ko', montrer(simsAResilierListe)],
    ...donnees.stock.filter((t) => t.etat === 'en-retour' && t.remplaceePour)
      .map((t) => [1, `${nomT(t)} remplacée, à récupérer chez le client`, versTablette(t), '']),
    [clientsPerdue.length, `${clientsPerdue.length} client${clientsPerdue.length > 1 ? 's' : ''} dont la tablette est perdue : la remplacer, ou arrêter l'abonnement`,
      clientsPerdue.length === 1 ? `#commande/${encodeURIComponent(clientsPerdue[0].id)}` : '#stock/tablettes', 'ko'],
    [clientsSansSim, `${clientsSansSim} client${clientsSansSim > 1 ? 's' : ''} sans carte SIM notée sur sa tablette`, vers(clientsSansSimListe, versTablette, '#stock'), 'ko', montrer(clientsSansSimListe)],
    // Réseau mobile faible chez un client et notifications d'une tablette en secours : plus de ligne (Tanguy, 08/12) ;
    // la page de la tablette les montre toujours, et la tablette continue de marcher (secours toutes les 5 min).
    [simsARegarder, `${simsARegarder} carte${simsARegarder > 1 ? 's' : ''} SIM à regarder`, vers(simsARegarderListe, versSim, '#stock/sim'), 'ko', montrer(simsARegarderListe)],
    ...accessoires.map((a) => [1, a.manque ? `${a.nom} : il en manque ${a.manque} pour les envois` : `${a.nom} : stock bas (${a.quantite || 0})`, `#stock/${ONGLET_RAYON[rayonDe(a)]}`, a.manque ? 'ko' : '', { racheter: a.lien }]),
    // Stock bas sous le seuil réglé sur la page Matériel (Tanguy, 21/12).
    [bas.tablette ? 1 : 0, bas.tablette, '#stock', '', { racheter: donnees.reglages.lienTablette }],
    [bas.sim ? 1 : 0, bas.sim, '#stock/sim', '', { racheter: donnees.reglages.lienSim }],
    // Services à renouveler à la main dans les 30 jours (page Services).
    ...services.map((x) => [1, x.texte, `#service/${encodeURIComponent(x.id)}`, x.passe ? 'ko' : '']),
    ...jumelagesAVoir.map((t) => [1, `${nomT(t)} ${alerteJumelage(t)}`, versTablette(t), 'ko']),
    ...usees.map((t) => [1, `${nomT(t)} revenue : ${t.usure}, à retirer du parc`, versTablette(t), 'ko']),
    // Une ligne par achat, qui ouvre la page de cet achat.
    ...aRelier.map((t) => {
      const achats = fichesAchetees(t);
      const de = [...new Set(achats.map((x) => x.fournisseur).filter(Boolean))].join(' ou ');
      return [1, `${nomT(t)} n'est reliée à aucun achat : sur sa fiche, ligne « Achat », choisir la tablette achetée${de ? ` chez ${de}` : ''}`, versTablette(t), 'ko'];
    }),
    ...facturesAttendues.filter((d) => !achatsARelier.has(d.id)).map((d) => [1, `Facture ${d.fournisseur || 'du vendeur'} à télécharger : ${d.libelle || 'achat'}${d.numero ? `, commande ${d.numero}` : ''}. La télécharger chez le vendeur puis la glisser ici ou l'envoyer à factures@`,
      // Une facture à aller chercher peut attendre : « à faire », pas « urgent » (Tanguy 23/12, urgent = familles et tablettes).
      `#depense/${encodeURIComponent(d.id)}`, '']),
    ...facturesMensuelles.map((d) => [1, factureMensuelle(d), `#depense/${encodeURIComponent(d.id)}`, '']),
    // Chaque carte SIM et chaque accessoire doit avoir son achat (Tanguy, 2026-10-22).
    [simsSansAchat, `${simsSansAchat} carte${simsSansAchat > 1 ? 's' : ''} SIM sans achat lié : ouvrir la carte et choisir son achat`, vers(simsSansAchatListe, versSim, '#stock/sim'), '', montrer(simsSansAchatListe)],
    // Une ligne par onglet de Matériel (accessoires, emballage, bureau) : la liste ouverte montre bien tous ceux comptés.
    ...Object.keys(RAYONS).map((r) => accessoiresSansAchatListe.filter((x) => rayonDe(x) === r)).filter((l) => l.length)
      .map((l) => [l.length, `${rayonDe(l[0]) === 'bureau' ? `${l.length} article${l.length > 1 ? 's' : ''} de bureau` : pluriel(l.length, rayonDe(l[0]) === 'emballage' ? 'emballage' : 'accessoire')} sans achat lié : ouvrir ${l.length > 1 ? 'chacun' : 'sa fiche'} et ajouter son achat`,
        vers(l, versAccessoire, `#stock/${ONGLET_RAYON[rayonDe(l[0])]}`), '', montrer(l)]),
    // Plus sortis que comptés en stock (24/12) : le stock s'est arrêté à 0, à recompter.
    ...(donnees.accessoires || []).filter((x) => x.aRecompter).map((x) => [1, `${x.nom || 'Article'} : plus sortis que le stock n'en comptait, à recompter`, `#accessoire/${encodeURIComponent(x.id)}`, '']),
    // Commandée depuis trop longtemps et toujours pas reçue (Tanguy, 29/12) : une ligne par commande.
    ...commandesEnRetard(donnees).map((g) => [1, `${titreRetard(g)} : ${detailRetard(g)}`, `#colis/recu/${encodeURIComponent(g.cle)}`, '', { retard: g }]),
    // Commande pas arrivée ou abîmée : à réclamer au vendeur jusqu'à ce que ce soit réglé.
    ...problemesOuverts(donnees.depenses).map((x) => [1, `${problemeEnClair(x)} : à réclamer au vendeur`, `#colis/probleme/${encodeURIComponent(x.achat.id)}`, '']),
    [inventaireAFaire(donnees.inventaires) ? 1 : 0, inventaireAFaire(donnees.inventaires), '#inventaire', ''],
    // Reçu à factures@, pas lu ou douteux : rien ne disparaît en silence (Tanguy, 24/12). Toucher la ligne ouvre le document.
    ...(donnees.documentsATrier || []).map((d) => [1, `Document reçu à trier : ${d.nom}. ${[[d.fournisseur, d.montant != null ? euros(d.montant) : null].filter(Boolean).join(', '),
      d.reste ? `encore ${pluriel(d.reste, 'facture')} à ranger` : d.raison].filter(Boolean).join('. ').replace(/(^|\. )([a-z])/g, (x, p, c) => p + c.toUpperCase())}. Reçu le ${jour(d.le)}`,
      '#compta/depenses', '', { document: d }]),
    // Prélèvement de la banque sans sa dépense (Tanguy, 15/12 et 25/12) : une ligne par débit, « Pas une dépense » dans le ⋮.
    // Plus de 5 (premier relevé) : une seule ligne, la liste est sur la carte du relevé.
    ...(sansFactureBanque.length > 5 ? [[1, `${sansFactureBanque.length} prélèvements sans facture : glisser les factures ici ou les envoyer à factures@, ou marquer « Pas une dépense »`, '#compta/depenses/banque', '']]
      : sansFactureBanque.map((o) => [1, `Prélèvement sans facture : ${o.libelle}, ${euros(-o.montant)} le ${jour(o.date)}. Glisser la facture ici ou l'envoyer à factures@`,
        '#compta/depenses', '', { libelle: 'Pas une dépense', faire: () => ignorerOperation(o.id) }])),
    // Services payants sans dépense : une seule ligne (Tanguy, 24/12), même texte que ligneSansDepense (functions/services.js).
    [sansDepense.length, `${pluriel(sansDepense.length, 'service')} payant${sansDepense.length > 1 ? 's' : ''} sans dépense depuis plus de 7 jours : ${[...new Set(sansDepense
      .map((x) => String(x.fournisseur || x.nom).replace(/\s*\(.*?\)/g, '')))].join(', ')}. Glisser la facture ici ou l'envoyer à factures@`,
    sansDepense.length === 1 ? `#service/${encodeURIComponent(sansDepense[0].id)}` : '#services', ''],
    [sansFacture, `${pluriel(sansFacture, 'tablette')} reçue${sansFacture > 1 ? 's' : ''} sans facture depuis 7 jours : transférez la facture du vendeur à factures@mapapote.fr`, vers(sansFactureSeules, versTablette, '#stock'), '', montrer(sansFactureSeules)],
    ...aVerifierMail.map((d) => [1, `Facture ${d.fournisseur || ''} à vérifier : ${[d.libelle, euros(d.montant)].filter(Boolean).join(', ')}${/^e-mail/.test(d.source || '') ? ', reçue par e-mail' : ''}`.replace('  ', ' '),
      `#depense/${encodeURIComponent(d.id)}`, '']),
    // Le détail est sous la liste des dépenses (Compta > Dépenses, #courrier) : le lien y ouvre et y descend
    // (ANCRES, afficherPage). Avant, il pointait sur #accueil et un clic ne faisait rien (Tanguy, 19/11).
    [erreursMail, `${pluriel(erreursMail, 'problème')} au dernier relevé de factures@mapapote.fr : détail sous la liste des dépenses`, '#compta/depenses/releve', 'ko'],
    [tva && tva.alerte ? 1 : 0, tva ? tva.alerte : '', '#compta/impots', 'ko'],
    // Nouveau PC d'installation (functions/postes.js) : rien ne marche dessus avant l'accord d'un responsable.
    ...(donnees.postesAAutoriser || []).map((p) => [1, `Nouveau PC à autoriser : « ${p.nom} », demandé par ${p.qui}`, '#outils/personnes', 'ko', { poste: p }]),
    // Une tâche d'argent coupée reste rappelée jusqu'au rallumage (functions/interrupteurs.js, lignesAFaire).
    ...tachesCoupees.map((t) => [1, `Tâche coupée : ${t.nom}`, '#outils/automatique', '']),
    [problemes, `${pluriel(problemes, 'problème')} lors du dernier passage automatique`, '#outils/automatique', 'ko'],
    // Contrôle des factures de vente à la clôture (Tanguy, 10/11) : une ligne par point, du mois le plus récent.
    ...controleVentes().map((t) => [1, t, '#compta/impots/registres', 'ko']),
    // E-mails rejetés par Brevo ou non partis après un second essai (A3) : une ligne par adresse, mêmes textes que le
    // récap du lundi ; « Réglé » dans le ⋮ la retire (corriger l'adresse sur la commande la retire aussi).
    ...courrielsAFaire().map(({ texte, ids, commande }) => [1, texte, commande ? versCommande({ id: commande }) : '#commandes', 'ko',
      { libelle: 'Réglé', faire: () => courrielsRegles(ids) }]),
    // Panne annoncée aux familles et toujours affichée (annonces.js, Tanguy 31/12). Le texte change chaque jour : masquée,
    // la ligne revient le lendemain.
    ...(annonce ? [[1, `${annonce.titre} ${annonce.detail}`, '#clients/prevenir', 'ko', annonce]] : []),
    // Sauvegarde du dimanche sans réussite depuis plus de 8 jours (texte calculé par le serveur, sauvegarde-alerte.js).
    [donnees.sauvegardeAFaire ? 1 : 0, donnees.sauvegardeAFaire || '', '#accueil', 'ko'],
    // Carte SIM d'une tablette sans réseau depuis plus de 2 h (texte du serveur, sim-hors-service.js), levée au retour.
    ...(donnees.simAFaire || []).map((texte) => [1, texte, '#stock', 'ko']),
    // Déclarations des familles pas encore traitées (texte du serveur, declaration.js) : ouvre Clients > Déclarations.
    // « Remarque à lire… » (remarques et idées des familles, 16/12) : vers l'onglet Remarques.
    ...(donnees.declarationsAFaire || []).map((texte) => [1, texte, /^Remarque/.test(texte) ? '#clients/remarques' : '#clients/declarations', 'ko']),
    // Casse contestée, refusée par la banque, ou e-mail pas confirmé (texte du serveur, functions/casse.js) : ouvre la commande.
    ...(donnees.casseAFaire || []).map(({ texte, commande }) => [1, texte, versCommande({ id: commande }), 'ko']),
    // Même numéro de portable pour deux proches d'une famille (tel-unique.js) : plus dans « À faire » (Tanguy, 08/12 :
    // l'affaire de la famille, pas la sienne) ; le mot reste sur la page de la famille.
  ].filter(([n]) => n > 0);
  // Lignes « vues » par l'admin (gestionReglages, masquer). Depuis le 08/12 (Tanguy : « si je fais vu, ça revient au
  // bout d'une semaine ? ») : une ligne vue ne revient plus toute seule. Sa clé contient son texte : un texte qui
  // change (un compte, une date, un nom) est une nouvelle ligne et se montre. Une ligne partie plus d'un jour
  // (problème réglé) est oubliée par le serveur : si le même problème revient plus tard, il se montre aussi.
  // jusqua 0 = sans fin ; les anciens masquages de 7 jours finissent seuls.
  const cleTache = ([, texte, lien]) => `${lien}|${texte}`;
  const enCours = ((donnees.reglages && donnees.reglages.masquees) || []).filter((m) => m.jusqua === 0 || m.jusqua > Date.now());
  const masquees = new Set(enCours.map((m) => m.cle));
  const nMasquees = taches.filter((t) => masquees.has(cleTache(t))).length;
  // « Plus tard » (date de retour) et « vue » (jusqu'à du nouveau) ne se disent pas pareil.
  const plusTardCles = new Set(enCours.filter((m) => m.jusqua > 0).map((m) => m.cle));
  const nPlusTard = taches.filter((t) => plusTardCles.has(cleTache(t))).length;
  const nVues = nMasquees - nPlusTard;
  const texteMasquees = [nVues ? `${pluriel(nVues, 'ligne')} vue${nVues > 1 ? 's' : ''}, masquée${nVues > 1 ? 's' : ''} tant qu'il n'y a rien de nouveau` : null,
    nPlusTard ? `${pluriel(nPlusTard, 'ligne')} remise${nPlusTard > 1 ? 's' : ''} à plus tard, de retour dans 3 jours au plus` : null].filter(Boolean).join(' ; ');
  // Dit au serveur, sans rien montrer, quelles lignes vues ont quitté la liste ou y sont revenues.
  const presentes = new Set(taches.map(cleTache));
  const suivi = {
    absentes: enCours.filter((m) => m.jusqua === 0 && !presentes.has(m.cle) && (!m.absente || Date.now() - m.absente > 864e5)).map((m) => m.cle),
    revenues: enCours.filter((m) => m.absente && presentes.has(m.cle)).map((m) => m.cle),
  };
  // Seulement quand tout est chargé (Stripe compris) : une liste encore incomplète ferait croire à des lignes parties.
  if (stripe && (suivi.absentes.length || suivi.revenues.length) && !suiviMasqueesEnCours) {
    suiviMasqueesEnCours = true;
    appeler('gestionReglages', { masquer: { suivi } }).then((r) => { if (r && r.masquees) donnees.reglages.masquees = r.masquees; })
      .catch(() => {}).finally(() => { setTimeout(() => { suiviMasqueesEnCours = false; }, 60000); });
  }
  const masquer = async (cle, jours) => {
    try {
      const r = await patienter(jours ? 'Ligne notée comme vue…' : 'Lignes réaffichées…',
        () => appeler('gestionReglages', { masquer: jours ? { cle, sansFin: true } : { tout: true, jours: 0 } }));
      donnees.reglages.masquees = r.masquees || [];
      afficherAccueil();
      annoncer(jours ? 'Ligne vue' : 'Tout est réaffiché');
    } catch (e) {
      prevenir(messageErreur(e), { lien: lienErreur(e) });
    }
  };
  taches = taches.filter((t) => !masquees.has(cleTache(t)));
  // Personnes de l'admin (21/12) : chacune ne voit que les lignes de ses espaces.
  taches = taches.filter((t) => tachePermise(t[2], t[5], t[1]));
  // Une seule liste courte : l'urgent d'abord, le reste à un toucher (pastilles « Tout », « Clients », « Matériel »…).
  // Chaque ligne : un titre court, le détail en dessous, un point rouge si c'est urgent, sa rubrique à droite.
  // Un envoi va dans « Envois » (espace Stock et envois, 23/12), comme dans le menu.
  const groupe = (lien, tache) => (tache && tache[5] === 'envoi' ? 'Envois' : /^#(commande|client)/.test(lien) ? 'Clients'
    : (tache && tache[4] && tache[4].poste) || /^#(tablette|stock|sim|colis\/recu)/.test(lien) ? 'Matériel' : /^#(depense|compta|service)/.test(lien) ? 'Comptabilité' : 'Fonctionnement');
  // « Urgent » = ce qui presse (point rouge) et ce qui part aujourd'hui (les envois, point bleu), envois en tête.
  const envois = taches.filter((t) => t[5] === 'envoi');
  // La panne annoncée passe avant tout le reste, puis l'argent (regard neuf 31/12) : paiement contesté et paiement à vérifier ne passent jamais sous « Voir les autres ».
  const estAnnonce = (t) => annonce && t[4] === annonce;
  const argent = taches.filter((t) => t[5] === 'argent' && !estAnnonce(t));
  const urgentes = [...taches.filter(estAnnonce), ...argent, ...envois, ...taches.filter((t) => t[3] === 'ko' && t[5] !== 'envoi' && t[5] !== 'argent' && !estAnnonce(t))];
  // Même nombre en haut de l'accueil et sur la pastille « Urgent » (2e passe téléphone, 10/12 : « 12 choses urgentes »
  // en haut, « Urgent 14 » juste dessous). Une ligne « 5 commandes à envoyer » compte pour 5.
  const nEnvois = envois.length ? aEnvoyer : 0;
  const nUrgent = nEnvois + urgentes.length - envois.length;
  const parGroupe = (g) => taches.filter((t) => groupe(t[2], t) === g);
  // Compte d'un groupe : la ligne « N commandes à envoyer » compte pour N, comme en haut de l'accueil (25/12).
  const compteGroupe = (g) => { const l = parGroupe(g); const e = l.filter((t) => t[5] === 'envoi').length; return l.length - e + (e ? nEnvois : 0); };
  // 5 lignes au plus, puis « Voir les N autres » (Tanguy 31/12 : « max 4/5 lignes, sinon ça fait peur […] la montagne
  // de travail »). Les urgentes passent en premier ; celles qui restent cachées sont dites sur le bouton.
  const COURT = 5;
  if (filtreTaches === null || (filtreTaches !== 'tout' && filtreTaches !== 'urgent' && !parGroupe(filtreTaches).length)) filtreTaches = urgentes.length && taches.length > COURT ? 'urgent' : 'tout';
  if (filtreTaches === 'urgent' && !urgentes.length) filtreTaches = 'tout';
  const montrees = filtreTaches === 'urgent' ? urgentes : filtreTaches === 'tout' ? [...urgentes, ...taches.filter((t) => !urgentes.includes(t))] : parGroupe(filtreTaches);
  $('filtres-taches').hidden = taches.length <= COURT;
  filtresPastilles($('filtres-taches'), [
    { valeur: 'tout', libelle: 'Tout', n: taches.length - envois.length + nEnvois },
    { valeur: 'urgent', libelle: 'Urgent', n: nUrgent },
    ...['Clients', 'Envois', 'Matériel', 'Comptabilité', 'Fonctionnement'].map((g) => ({ valeur: g, libelle: g, n: compteGroupe(g) })),
  ], filtreTaches, (v) => { filtreTaches = v; tachesToutes = false; afficherAccueil(); });
  const ligneTache = (tache) => {
    const [, texte, lien, classe] = tache;
    const i = texte.indexOf(' : ');
    const doc = tache[4] && tache[4].document;
    if (doc) {
      return h('li', { class: 'ligne-tache a-trier' }, h('a', { href: lien, title: 'Voir le document', onclick: (e) => { e.preventDefault(); ouvrirPiece(doc); } },
        h('span', { class: 'pastille-tache', 'aria-hidden': 'true' }),
        h('span', { class: 'tache' }, h('span', { class: 'tache-titre' }, texte.slice(0, i)), h('span', { class: 'tache-detail' }, h('strong', {}, doc.nom), texte.slice(i + 3 + doc.nom.length))),
        h('span', { class: 'badge rubrique', 'aria-hidden': 'true' }, groupe(lien, tache))),
      h('div', { class: 'tache-boutons' },
        h('button', { type: 'button', class: 'secondary small-btn', onclick: () => { location.hash = '#compta/depenses'; rangerATrier(doc); } }, doc.devise ? 'Écrire le montant' : 'Ranger quand même'),
        h('button', { type: 'button', class: 'secondary small-btn', onclick: () => ecarterDocument(doc) }, 'Pas pour Papote')));
    }
    const poste = tache[4] && tache[4].poste;
    if (poste) {
      return h('li', { class: 'ligne-tache a-trier' }, h('a', { href: lien, class: 'urgent' },
        h('span', { class: 'pastille-tache', 'aria-hidden': 'true' }),
        h('span', { class: 'tache' }, h('span', { class: 'tache-titre' }, texte.slice(0, i)), h('span', { class: 'tache-detail' }, texte.slice(i + 3))),
        h('span', { class: 'badge rubrique', 'aria-hidden': 'true' }, groupe(lien, tache))),
      h('div', { class: 'tache-boutons' },
        h('button', { type: 'button', class: 'primary small-btn', onclick: (e) => repondrePoste(poste, true, e.currentTarget) }, 'Autoriser'),
        h('button', { type: 'button', class: 'secondary small-btn', onclick: (e) => repondrePoste(poste, false, e.currentTarget) }, 'Ne pas autoriser')));
    }
    const [titre, detail] = tache[4] && tache[4].detail ? [tache[4].titre, tache[4].detail] : i > 0 ? [texte.slice(0, i), texte.slice(i + 3)] : [texte, null];
    const retard = tache[4] && tache[4].retard;
    const aVoir = tache[4] && tache[4].montrer;
    return h('li', { class: 'ligne-tache' }, h('a', { href: lien, onclick: retard ? (e) => { e.preventDefault(); repondreRetard(retard); } : aVoir ? () => { montrerDans(aVoir); } : null, class: [classe === 'ko' ? 'urgent' : '', tache[5] === 'envoi' ? 'envoi' : ''].filter(Boolean).join(' ') },
      h('span', { class: 'pastille-tache', 'aria-hidden': 'true' }),
      h('span', { class: 'tache' }, h('span', { class: 'tache-titre' }, titre.charAt(0).toUpperCase() + titre.slice(1)),
        detail ? h('span', { class: 'tache-detail' }, detail.charAt(0).toUpperCase() + detail.slice(1)) : null),
      h('span', { class: 'badge rubrique', 'aria-hidden': 'true' }, groupe(lien, tache))),
    racheter(tache[4] && tache[4].racheter),
    menuPoints([tache[4] && tache[4].faire ? tache[4] : null, mesDroits().responsable ? { libelle: 'Masquer pendant 7 jours', court: 'Masquer', discret: true, faire: () => masquer(cleTache(tache), 7) } : null].filter(Boolean), 'Actions pour cette ligne'),
    h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'));
  };
  const vues = tachesToutes ? montrees : montrees.slice(0, COURT);
  const reste = montrees.length - vues.length;
  const tachesFantomes = remplaceFantomes($('a-faire'));
  $('a-faire').replaceChildren(...(taches.length ? vues.map(ligneTache) : [h('li', { class: 'vide' }, 'Rien à faire pour le moment.')]),
    ...(reste > 0 ? [h('li', { class: 'voir-plus' }, h('button', { type: 'button', class: 'link', onclick: () => { tachesToutes = true; afficherAccueil(); } },
      `Voir ${reste > 1 ? `les ${reste} autres` : 'la dernière'}${(() => { const u = montrees.slice(vues.length).filter((t) => urgentes.includes(t)).length; return u && filtreTaches !== 'urgent' && u < reste ? `, dont ${u} urgente${u > 1 ? 's' : ''}` : ''; })()}`))] : []),
    ...(nMasquees ? [h('li', { class: 'muted small masquees' }, `${texteMasquees} · `,
      h('button', { type: 'button', class: 'link', onclick: () => masquer(null, 0) }, 'Tout réafficher'))] : []));
  fonduApresFantomes($('a-faire'), tachesFantomes);
  fonduNouveaux($('a-faire'), [...$('a-faire').querySelectorAll(':scope > li.ligne-tache')]);
  // Téléphone (Tanguy, 23/12) : chaque espace a son « À faire », l'accueil ne garde que ses tuiles. Les
  // soucis de fonctionnement de Papote sont dans « Services ».
  for (const bloc of document.querySelectorAll('[data-taches]')) {
    // « Envois » et « Clients » partagent la même page : sur « Envois », ce bloc montre les envois, pas les remarques.
    const noms = bloc.closest('[data-panneau="commandes"]') && pageEnvois() ? ['Envois'] : bloc.dataset.taches.split(',');
    if (bloc.dataset.vue !== noms.join()) { bloc.dataset.vue = noms.join(); bloc.replaceChildren(); }
    const siennes = [...urgentes, ...taches.filter((t) => !urgentes.includes(t))].filter((t) => noms.includes(groupe(t[2], t)));
    const COURTE = 3;
    const ouvert = bloc.dataset.ouvert === 'oui' || siennes.length <= COURTE + 1;
    // Comptabilité : « À faire » en haut du Bilan seulement, pas répété sur Recettes, Dépenses, Déclarations (25/12).
    const autreOngletCompta = bloc.closest('[data-panneau="compta"]') && !/^#compta(\/bilan)?$/.test(location.hash);
    bloc.hidden = !siennes.length || !!autreOngletCompta;
    // La liste et les lignes qui n'ont pas changé restent en place : rien ne réapparaît d'un coup quand une ligne part.
    if (!bloc.firstChild) bloc.append(h('h2', { class: 'titre-bloc' }, bloc.dataset.taches === 'Fonctionnement' ? 'Papote a un souci' : 'À faire'), h('ul', { class: 'a-faire liste-courte' }));
    const enPlace = new Map([...bloc.lastChild.children].map((li) => [li.dessin, li])); // dessin : la ligne telle qu'écrite, sans son fondu
    const garder = (li) => { li.dessin = li.outerHTML; const deja = enPlace.get(li.dessin); enPlace.delete(li.dessin); return deja || li; };
    bloc.lastChild.replaceChildren(...[...(ouvert ? siennes : siennes.slice(0, COURTE)).map((t) => garder(ligneTache(t))),
      ouvert ? null : h('li', { class: 'voir-plus' }, h('button', { type: 'button', class: 'link', onclick: () => { bloc.dataset.ouvert = 'oui'; afficherAccueil(); } }, `Voir les ${siennes.length - COURTE} autres`))].filter(Boolean));
    fonduNouveaux(bloc.lastChild, [...bloc.lastChild.querySelectorAll(':scope > li.ligne-tache')]);
  }
  // Téléphone (25/12, admin « la plus simple possible ») : ce qu'il y a à faire maintenant, une carte à la fois.
  // « Être prévenu sur ce téléphone », sous les tuiles (l'accueil « Maintenant » n'a pas été retenu, Tanguy 25/12).
  $('annonce-accueil').replaceChildren(...(annonce && mesDroits().responsable ? [h('a', { href: '#clients/prevenir' }, h('span', {}, h('small', {}, annonce.detail), h('b', {}, annonce.titre)), h('i', { 'aria-hidden': 'true' }, '›'))] : []));
  if ($('notif-accueil')) $('notif-accueil').replaceChildren(...[carteNotif()].filter(Boolean));
  // Sous le titre : la date du jour et ce qui presse.
  const ceJour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ');
  if (pageCourante() === 'accueil' && prenomAdmin) $('titre-page').textContent = `Bonjour ${prenomAdmin}`;
  const envoisTexte = nEnvois > 1 ? `${nEnvois} envois` : '1 envoi';
  // Les chiffres se recoupent (passe « lundi chargé », 24/12) : la phrase compte comme les tuiles, une ligne par chose,
  // et chaque commande à envoyer pour une.
  const total = taches.length - envois.length + nEnvois;
  // Pas de « 27 choses à faire » en haut (Tanguy 31/12, la « montagne ») : seulement ce qui presse.
  const resume = nUrgent ? `${pluriel(nUrgent, 'urgence')}${nEnvois ? `, dont ${envoisTexte}` : ''}` : (total ? 'rien d\'urgent' : '');
  $('sous-accueil').textContent = `${ceJour.charAt(0).toUpperCase()}${ceJour.slice(1)}${resume ? ` · ${resume}` : ''}`;

  const pastille = (id, n) => {
    $(id).hidden = !n;
    $(id).textContent = n || '';
  };
  // Le menu dit ce qui presse, pas la « montagne » (Tanguy 31/12).
  pastille('n-accueil', nUrgent);
  // Tuiles du téléphone : autant que de lignes « À faire » de chaque espace.
  pastille('te-stock', compteGroupe('Envois') + compteGroupe('Matériel'));
  pastille('te-clients', parGroupe('Clients').length);
  pastille('te-compta', parGroupe('Comptabilité').length);
  // Pannes de Papote : comptées avec « Services » (la sauvegarde en retard a déjà sa ligne « À faire »).
  pastille('te-services', parGroupe('Fonctionnement').length + pannesPapote().length);
  pastille('n-envois', compteGroupe('Envois')); // le même nombre que la pastille « Envois » de « À faire » (25/12)
  // Le même nombre que « Matériel » dans « À faire » (regard neuf 31/12 : 12 contre 11, comptés à part).
  pastille('n-stock', compteGroupe('Matériel'));
  pastille('n-services', services.length);
  blocEtat($('etat-papote'), donnees.etat);
  // Téléphone : la carte n'est plus sur l'accueil ; elle est dans « Services », seulement quand quelque chose ne va pas.
  const souci = donnees.etat && (donnees.etat.lignes || []).some((l) => l.etat !== 'ok');
  blocEtat($('etat-papote-tel'), souci ? donnees.etat : null);
  // « Alertes envoyées aux familles » n'est plus sur l'accueil (Tanguy, 08/12 : la vie des familles n'a rien à faire
  // chez lui, à 1 000 familles) : les siennes restent sur la page de chaque tablette. Une panne des notifications se
  // voit dans « État de Papote » (seuil proportionnel, functions/surveillance.js).
  afficherAutomatique();
  afficherCourrier();
  afficherBanque();
  afficherArchives();
  afficherTva(tva);

  if (stripeMois) {
    const n = new Date();
    const mois = { debut: new Date(n.getFullYear(), n.getMonth(), 1).getTime(), fin: new Date(n.getFullYear(), n.getMonth() + 1, 1).getTime() };
    const t = totaux(stripeMois.mouvements, depensesDe(mois));
    const tTotal = stripeTotal ? totaux(stripeTotal.mouvements, donnees.depenses) : null;
    // Abonnés : d'après l'état des familles écrit par le serveur (les offertes à part).
    // Famille préparée payée mais dont la tablette n'est pas encore entrée (à envoyer ou en route) : pas encore un
    // abonné servi, comptée à part (audit du 11/11, point 1).
    const enAttente = (f) => {
      const siennes = cmd.filter((c) => c.fid === f.id && c.expedition !== 'annulee');
      return siennes.length > 0 && siennes.every((c) => !tabletteDansLaFamille(c));
    };
    const abonnes = donnees.familles.filter((f) => ['actif', 'impaye', 'suspendu'].includes(f.statut));
    const payants = abonnes.filter((f) => !enAttente(f)).length;
    const attente = abonnes.length - payants;
    const offerts = donnees.familles.filter((f) => f.statut === 'offert').length;
    // Chaque chiffre du mois ouvre sa page, réglée sur « Ce mois-ci ».
    const argent = (onglet) => () => {
      if ($('p-choix').value !== 'mois') { $('p-choix').value = 'mois'; changerPeriode(); }
      location.hash = `#compta/${onglet}`;
    };
    // Bilan sur toute la vie de Papote (période « Autre » depuis le début).
    const depuisLeDebut = () => {
      $('p-choix').value = 'perso';
      $('p-du').value = new Date(DEBUT_PAPOTE).toLocaleDateString('sv-SE');
      $('p-au').value = n.toLocaleDateString('sv-SE');
      changerPeriode();
      location.hash = '#compta/bilan';
    };
    const kpiFantomes = remplaceFantomes($('kpi-mois'));
    $('kpi-mois').replaceChildren(
      cliquable(stat(String(payants), payants > 1 ? 'abonnés' : 'abonné', [offerts ? `+ ${offerts} offert${offerts > 1 ? 's' : ''}` : null,
        attente ? `+ ${attente} tablette${attente > 1 ? 's' : ''} pas encore installée${attente > 1 ? 's' : ''}` : null].filter(Boolean).join(', ') || null),
      () => { location.hash = '#clients/familles'; }),
      cliquable(stat(String(cmd.filter((c) => dans(mois, c.creeLe)).length), 'nouvelles commandes ce mois'), () => {
        vueCommandes = 'toutes';
        $('filtre-commandes').value = '';
        location.hash = '#commandes';
        afficherCommandes();
      }),
      cliquable(stat(euros(t.resultat), 'résultat ce mois', `${euros(t.encaisse)} encaissés, ${euros(t.depenses)} dépensés`, t.resultat < 0 ? 'neg' : null), argent('bilan')),
      tTotal ? cliquable(stat(euros(tTotal.resultat), 'résultat total', 'depuis le début de Papote', tTotal.resultat < 0 ? 'neg' : null), depuisLeDebut) : null,
    );
    fonduApresFantomes($('kpi-mois'), kpiFantomes);
  }
}

// ---------- Commandes ----------

// Tablette branchée au PC : le programme du PC s'ouvre et s'affiche dans Papote Admin (28/12).
const installerParPc = creerInstallationPc($('d-installer-pc'), {
  demander,
  responsable: () => mesDroits().responsable,
  ouvrir: async (empreinte) => {
    try { return await appeler('gestionPoste', { action: 'ouvrir', empreinte }); } catch (e) { return { raison: messageErreur(e) }; }
  },
  // La fiche vient d'être écrite par l'installation : relue avant de proposer la vente (« Mettre en vente », gestionStock).
  aVendre: async (ref) => {
    signalerChangement();
    const t = (await lireDonnees()).stock.find((x) => x.ref === ref);
    return t && tabletteLibre(t) && t.enVente === false ? t : null;
  },
  vendre: async (t) => {
    try { await appeler('gestionStock', { action: 'modifier', id: t.id, champs: { enVente: true } }); } catch (e) { throw new Error(messageErreur(e)); }
    signalerChangement();
  },
  // Le PC dit au serveur où il s'est arrêté dans les secondes qui suivent.
  fini: () => [1500, 6000, 14000].forEach((ms) => setTimeout(relireInstallations, ms)),
  relier: async (empreinte, nom) => {
    try { const r = await appeler('gestionPoste', { action: 'relier', empreinte, nom }); annoncer(r.attente ? 'Demande envoyée' : 'PC relié'); } catch (e) { prevenir(messageErreur(e), { lien: lienErreur(e) }); }
  },
});
$('btn-installer-pc').addEventListener('click', installerParPc);
// Tablettes en cours d'installation (functions/suivi-installation.js) : relues seules, « Stocks et envois » à l'écran. Le reste
// de l'admin n'est pas rechargé.
const surColis = () => !document.hidden && location.hash.slice(1) === 'colis' && !$('page-colis').hidden;
async function relireInstallations() {
  if (!donnees) return;
  let liste;
  try { ({ installations: liste } = await appeler('gestionPoste', { action: 'installations' })); } catch { return; } // au prochain tour
  if (JSON.stringify(liste) === JSON.stringify(donnees.installations || [])) return;
  donnees.installations = liste;
  if (surColis()) dessinerColis(donnees);
}
setInterval(() => { if (surColis()) relireInstallations(); }, 20000);
// Au téléphone : ni câble, ni QR code.
for (const id of ['btn-installer-pc', 'btn-installer-qr']) $(id).hidden = !surPc();

const dessinerColis = creerPageColis($('page-colis'), { h, etatCommande: (c) => etatCommande(c), installer: surPc() ? installerParPc : null,
  async oublierInstallation(serie) {
    await appeler('gestionPoste', { action: 'oublier-installation', serie });
    donnees.installations = (donnees.installations || []).filter((i) => i.serie !== serie);
    dessinerColis(donnees);
  },
  annoncer,
  async lirePhoto(brut) {
    const fichier = await alleger(brut);
    if (!/^image\/(png|jpeg|webp)$/.test(fichier.type)) throw new Error('Photo JPEG ou PNG seulement.');
    if (fichier.size > MAX_PIECE) throw new Error('Photo trop lourde (6 Mo au plus).');
    return appeler('gestionLireFacture', { usage: 'colis', type: fichier.type, contenu: await lireFichier(fichier) });
  },
  releverMails: () => appeler('gestionCourrierMaintenant'),
  async joindreCommande(brut) {
    const fichier = await alleger(brut);
    if (!TYPES_LECTURE.test(fichier.type)) throw new Error('PDF, JPEG ou PNG seulement.');
    if (fichier.size > MAX_PIECE) throw new Error('Document trop lourd (6 Mo au plus).');
    return appeler('gestionLireFacture', { usage: 'commande', nom: fichier.name, type: fichier.type, contenu: await lireFichier(fichier) });
  } });

const dessinerInventaire = creerPageInventaire($('page-inventaire'), { h, euros, jour, csv, csvMontant, rayonDe: (a) => rayonDe(a), RAYONS: { tablette: 'Accessoires', emballage: 'Emballage' }, annoncer });

let vueCommandes = null; // liste affichée dans Commandes (a-envoyer, en-route, retour, toutes)
const VUES_ENVOIS = ['a-envoyer', 'en-route', 'retour'];

// Abonnement impayé ou en pause pour impayé, sur une commande pas encore terminée (même règle que blocImpaye).
const commandeImpayee = (c) => !c.offerte && estImpaye(c.abonnement) && ['active', 'arret', 'en-route'].includes(etatCommande(c));

function afficherCommandes() {
  const toutes = donnees.commandes.slice().sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0));
  const parEtat = {};
  for (const c of toutes) parEtat[etatCommande(c)] = (parEtat[etatCommande(c)] || 0) + 1;
  const impayes = toutes.filter(commandeImpayee).length;
  // Menu en 3 espaces (21/12) : « Envois » montre les colis (à envoyer, en route, à récupérer), chacun avec sa liste ;
  // « Clients » montre le tableau de toutes les commandes, filtré par les autres pastilles.
  const envois = pageEnvois();
  if (envois && !VUES_ENVOIS.includes(vueCommandes)) vueCommandes = parEtat['a-envoyer'] ? 'a-envoyer' : parEtat.retour ? 'retour' : parEtat['en-route'] ? 'en-route' : 'a-envoyer';
  if (!envois) vueCommandes = 'toutes';
  const actuel = vueCommandes === 'toutes' ? `toutes|${$('filtre-commandes').value}` : vueCommandes;
  filtresPastilles($('kpi-commandes'), envois ? [
    { valeur: 'a-envoyer', libelle: 'À envoyer', n: parEtat['a-envoyer'] || 0 },
    { valeur: 'en-route', libelle: 'En route', n: parEtat['en-route'] || 0 },
    { valeur: 'retour', libelle: 'À récupérer', n: parEtat.retour || 0 },
  ] : [
    { valeur: 'toutes|', libelle: 'Tous', n: toutes.length },
    { valeur: 'toutes|paiement', libelle: 'Paiement en attente', n: parEtat.paiement || 0 },
    { valeur: 'toutes|active', libelle: 'En service', n: parEtat.active || 0 },
    // Impayés, pauses comprises (Tanguy, 21/12) : rien n'est à faire (relances et pause automatiques), mais on les voit.
    ...(impayes || $('filtre-commandes').value === 'impayes' ? [{ valeur: 'toutes|impayes', libelle: 'Impayés', n: impayes }] : []),
    { valeur: 'toutes|arret', libelle: 'Arrêt prévu', n: parEtat.arret || 0 },
    { valeur: 'toutes|terminee', libelle: 'Terminées', n: parEtat.terminee || 0 },
    { valeur: 'toutes|annulee', libelle: 'Annulées', n: parEtat.annulee || 0 },
  ], actuel, (v) => {
    const [vue, filtre] = v.split('|');
    vueCommandes = vue;
    if (vue === 'toutes') $('filtre-commandes').value = filtre || '';
    afficherCommandes();
  });
  // « + Commande offerte » et « Exporter » restent côté Clients.
  $('b-offerte').hidden = envois;
  document.querySelector('[data-panneau="commandes"] .menu-actions')?.toggleAttribute('hidden', envois);
  document.querySelectorAll('[data-panneau="commandes"] [data-vue]').forEach((c) => { c.hidden = c.dataset.vue !== vueCommandes; });
  const filtre = $('filtre-commandes').value;
  const tablettes = new Map(donnees.stock.filter((t) => t.commande).map((t) => [t.commande, t]));
  remplirTable($('t-commandes'), [
    { titre: 'Client' }, { titre: 'État' }, { titre: 'Famille', classe: 'pc' }, { titre: 'Tablette', classe: 'pc' },
    { titre: 'Commandé le', classe: 'pc court' },
  ], toutes.filter((c) => !filtre || (filtre === 'impayes' ? commandeImpayee(c) : etatCommande(c) === filtre)).map((c) => {
    const [texte, classe] = commandeImpayee(c) ? [c.abonnement === 'suspendu' ? 'En pause, impayé' : 'Impayé', 'ko'] : ETATS_COMMANDE[etatCommande(c)];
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
      t ? t.numero || t.modele : '', c.restitution ? retourTexte(c.restitution) : '',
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
  const cle = JSON.stringify([c.id, etatCommande(c), c.preparation, c.fid, c.tabletteRelieeLe || null, c.etiquettes, c.casse && [c.casse.statut, c.casse.actions], c.carteAttendue || null, c.pannesProposees || null]);
  if (commandeAffichee === cle && $('dc-corps').children.length) return;
  commandeAffichee = cle;
  const t = donnees.stock.find((x) => x.commande === c.id);
  // Même mot que la liste des clients (regard neuf 31/12) : une commande impayée n'est pas « En service » en vert.
  const [texte, classe] = commandeImpayee(c) ? [c.abonnement === 'suspendu' ? 'En pause, impayé' : 'Impayé', 'ko'] : ETATS_COMMANDE[etatCommande(c)];
  document.title = `Papote Admin · Commande ${codeCommande(c.code)}`;
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  const factures = h('div', {}, h('p', { class: 'muted small' }, 'Lecture des factures…'));
  const partie = !['a-preparer', 'paiement-en-attente', 'annulee'].includes(c.expedition);
  // Remplacement d'un élément du kit : ouvert depuis le ⋮, sous l'en-tête.
  const zoneRemplacement = h('div', { class: 'zone-remplacement', hidden: true },
    t && partie ? formulaireRemplacement(c, t) : null);
  const etape = prochaineEtape(c, t);
  // Retour du matériel : coché ici seulement (la liste « à récupérer » ne fait qu'ouvrir la commande).
  // Tablette arrivée après le prélèvement du matériel non rendu : « Matériel reçu » la note rendue et rembourse (Tanguy, 5/11).
  const recueApres = !!(c.restitution && c.restitution.statut === 'facturee');
  const aRecuperer = etatCommande(c) === 'retour' || recueApres;
  // Carte refusée pour ce qui manquait : « Matériel reçu » se retouche, il prélève le reste ou rembourse l'objet retrouvé.
  const zoneReception = aRecuperer || resteDuAuRetour(c) ? zoneMaterielRecu(c, t) : null;
  zoneReceptionAffichee = zoneReception;
  const sansEtiquette = !(c.etiquettes && c.etiquettes.retour) && !(c.restitution && c.restitution.etiquette);
  const annonce = annonceCommande;
  annonceCommande = null;
  const rouge = annonceRouge;
  annonceRouge = false;
  const doublon = c.alerteDoublon;
  const liv = c.livraison || {};
  const relais = liv.transporteur === 'mondial-relay';
  // Impayé (30/11) : dit en haut de la page, avec ce qu'on peut faire. L'alerte de l'accueil ouvre cette page.
  const fam = c.fid ? donnees.familles.find((f) => f.id === c.fid) : null;
  const statutPaiement = fam && estImpaye(fam.statut) ? fam.statut : estImpaye(c.abonnement) ? c.abonnement : null;
  const impaye = statutPaiement && !c.offerte && ['active', 'arret', 'en-route'].includes(etatCommande(c)) ? blocImpaye({
    statut: statutPaiement === 'past_due' ? 'impaye' : statutPaiement, graceJusqua: fam && fam.graceJusqua, suspenduLe: fam && (fam.suspenduLe || (fam.statut === 'suspendu' ? fam.majLe : null)),
    resiliationLe: c.resiliationLe, payeur: c.nom, telephone: telLisible(c.telephone), email: c.email,
    relances: c.relances || [], noter: (moyen) => appeler('gestionCommande', { commande: c.id, action: 'relance', moyen }),
    stripe: c.stripeCustomerId ? `https://dashboard.stripe.com/customers/${encodeURIComponent(c.stripeCustomerId)}` : null,
    arreter: c.fid && tabletteDansLaFamille(c) && !c.resiliationLe && !annulableApresEnvoi(c) ? () => lancerActionCommande(() => arreterAbonnement(c)) : null,
  }) : null;
  // Le rare de la fiche (Tanguy 29/12) : dans les trois points, ouvert dans une fenêtre.
  const ligneLiv = (k, v) => (v ? [k, v] : null);
  const detailLivraison = [
    ...(relais ? [ligneLiv('Point relais', `${liv.nom || ''} (n° ${liv.id || '?'})`),
      ligneLiv('Adresse', [liv.adresse, `${liv.cp || ''} ${liv.ville || ''}`.trim(), liv.pays && liv.pays !== 'FR' ? liv.pays : null].filter(Boolean).join(', ')),
      ligneLiv('Retrait par', liv.destinataire)] : [ligneLiv('Livraison', livraisonTexte(c))]),
    ligneLiv('Chez le proche', c.proche && c.proche.adresse),
    ligneLiv('Suivi', c.suivi ? `${c.suivi}${c.envoyeeLe ? `, envoyée le ${jour(c.envoyeeLe)}` : ''}` : null),
    ligneLiv('Reçue le', c.preparation && c.preparation.recuLe ? `${jour(c.preparation.recuLe)}${c.preparation.recuPar ? ` (${c.preparation.recuPar})` : ''}` : null),
    ligneLiv('Étiquettes', etiquettesDe(c)),
    ligneLiv('Accessoires', t && (t.accessoires || []).length ? t.accessoires.join(', ') : null),
  ].filter(Boolean);
  const raresCommande = [
    { libelle: c.offerte ? 'Paiements (commande offerte)' : 'Paiements et factures', faire: async () => {
      const place = factures.parentNode;
      await montrerListe('Paiements et factures', factures);
      if (place) place.append(factures);
    } },
    { libelle: 'Livraison et colis', faire: () => montrerListe('Livraison et colis', grossesLignes(detailLivraison) || h('p', {}, 'Rien à dire sur la livraison.')) },
    { libelle: 'Historique des changements', faire: () => { const d = carteHistorique('commande', c.id, { traduire: traduireHistorique }); montrerListe('Historique des changements', d); d.open = true; } },
  ];
  $('dc-corps').replaceChildren(...[
    annonce ? h('p', { class: `annonce${rouge ? ' annonce-ko' : ''}`, role: 'status' }, annonce) : null,
    // En-tête : le client en titre, l'état en pastille, les actions rares dans le ⋮.
    h('div', { class: 'tete-fiche' }, h('h2', {}, c.nom || c.email || `Commande ${codeCommande(c.code)}`), badge(texte, classe),
      // Passe téléphone (24/12) : plus de boutons sur la ligne du nom, seulement l'état et le ⋮. Ce qu'il y a à faire
      // est dans la carte « À faire » juste dessous ; l'étiquette de retour (secours : le client la crée dans l'appli) est dans le ⋮.
      h('div', { class: 'tete-actions' },
        menuCommande(c, t && partie && ['active', 'en-route'].includes(etatCommande(c)) ? zoneRemplacement : null,
          partie && sansEtiquette && !c.offerte && (aRecuperer || (t && t.etat === 'en-retour')), raresCommande))),
    h('p', { class: 'sous-titre sous-fiche' }, `Commande ${codeCommande(c.code)}${c.offerte ? ' (offerte)' : ''} du ${jour(c.creeLe)} · ${formuleTexte(c)}`),
    // Paiement douteux et paiement contesté (Tanguy 31/12 : « les adapter au nouvel admin ») : des cartes « À faire » rouges,
    // avant les autres ; « Préparer l'envoi » attend la vérification. Mêmes textes et mêmes règles qu'avant.
    ...cartesArgent(c),
    // La carte « À faire » (24/12) : la question et ses boutons, en haut ; l'impayé en est une, en rouge.
    // Une carte d'argent rouge au-dessus : pas de « Rien pour l'instant » dessous, et l'envoi n'est plus le bouton plein
    // tant que le paiement est à vérifier (regard neuf 31/12).
    ...cartesAFaire(c, impaye || carteAFaireCommande(c, t, { etape, aRecuperer, recueApres, zoneReception }))
      .filter((carte) => !(carte && cartesArgent(c).length && carte.classList.contains('a-faire-rien')))
      .map((carte) => { if (carte && paiementDouteux(c)) for (const b of carte.querySelectorAll('.a-faire-actions > .primary')) b.classList.replace('primary', 'secondary'); return carte; }),
    // Fiche « en gros » (Tanguy 29/12) : la tablette en grands chiffres, les lignes utiles, le rare dans les trois points.
    ...ficheGrosCommande(c, t, relais, liv),
    // E-mail au client rejeté par Brevo ou non parti (A3) : corriger l'adresse ci-dessous efface ce bandeau.
    c.mailErreur ? blocMailErreur(c) : null,
    doublon ? h('div', { class: `alerte-doublon${doublon.mauvaisPayeur ? ' grave' : ''}`, role: 'alert' },
      h('strong', {}, doublon.mauvaisPayeur ? '⚠ Client déjà mauvais payeur : ne pas envoyer avant vérification' : 'Ce client a déjà commandé'),
      doublon.mauvaisPayeur ? h('p', {}, `Sur une commande précédente : ${doublon.raisons.join(', ')}.`) : null,
      // Ce qui est pareil, quand l'admin peut le voir (2e passe téléphone, 10/12 : « Même IBAN, e-mail, téléphone ou
      // adresse » ne disait pas lequel). Sinon : le moyen de paiement ou l'adresse de facturation (vus par le serveur seul).
      ...doublon.commandes.map((x) => {
        const autre = donnees.commandes.find((o) => o.id === x.id) || {};
        const chiffres = (t) => String(t || '').replace(/\D/g, '').slice(-9);
        const pareil = [
          c.email && autre.email && c.email.toLowerCase() === autre.email.toLowerCase() ? 'même e-mail' : null,
          chiffres(c.telephone).length === 9 && chiffres(c.telephone) === chiffres(autre.telephone) ? 'même téléphone' : null,
        ].filter(Boolean);
        const quoi = pareil.length ? pareil.join(' et ') : 'même IBAN, carte ou adresse de facturation';
        return h('p', {}, `${quoi.charAt(0).toUpperCase()}${quoi.slice(1)} que `,
          h('a', { href: `#commande/${encodeURIComponent(x.id)}`, target: '_blank', rel: 'noopener' }, [x.code, x.nom].filter(Boolean).join(' · ') || 'commande'));
      })) : null,
    zoneRemplacement,
    zoneReception,
    // Matériel rendu cassé (casse.js) : « Facturer la casse » une fois le retour enregistré, puis son suivi.
    blocCasse(c, async (texte) => {
      annonceCommande = texte;
      commandeAffichee = null;
      donnees = await lireDonnees(true);
      afficherTout();
      signalerChangement();
    }),
    carteEchanges(c, { sansBoutons: !!impaye }),
    h('div', {},
        blocFicheReplie('Retour et remboursements', c.restitution ? retourTexte(c.restitution) : c.remboursement ? 'remboursement' : null,
          ligne('Retour', c.restitution ? `${retourTexte(c.restitution)}${c.restitution.avant && c.restitution.statut === 'attendue' ? ` avant le ${jour(c.restitution.avant)}${c.restitution.prolongations ? ' (délai prolongé)' : ''}` : ''}` : null),
          ligne('Suivi du retour', suiviRetourDe(c)),
          ligne('Remboursement', c.remboursement ? `${euros(c.remboursement.montant)} ${REMBOURSEMENTS[c.remboursement.statut] || c.remboursement.statut}` : null),
          ligne('Annulation possible', tabletteDansLaFamille(c) && annulableApresEnvoi(c) ? `jusqu'au ${jour(limiteAnnulation(c))}` : null),
          ligne('Pause', c.pause && c.pause.jusqua > Date.now() ? `hospitalisation jusqu'au ${jour(c.pause.jusqua)} (mois offert au-delà de 2 semaines)` : null),
          ligne('Mois remboursés', (c.moisRembourses || []).length ? c.moisRembourses.map((m) => `${euros(m.montant)} le ${jour(m.le)}${m.motif === 'hospitalisation' ? ' (hospitalisation)' : m.motif === 'panne' ? ` (panne, ${m.jours} jour${m.jours > 1 ? 's' : ''})` : ''}`).join(', ') : null),
          ligne('Matériel non rendu remboursé', c.restitution && c.restitution.rembourse ? (!c.restitution.rembourse.statut ? (c.restitution.rembourse.conteste ? 'non, la banque a déjà repris cette somme' : c.restitution.rembourse.deja ? 'oui, déjà fait avant dans Stripe' : `oui (${euros(c.restitution.rembourse.montant)}, tablette revenue)`)
            : c.restitution.rembourse.statut === 'fait' ? `oui (${euros(c.restitution.rembourse.montant)}, abonnement repris)` : 'à faire (pas encore passé, nouvel essai chaque matin)') : null),
          ligne('Dernier mois', c.dernierMois ? `${euros(c.dernierMois.montant)} ${DERNIER_MOIS[c.dernierMois.statut] || c.dernierMois.statut}${c.dernierMois.erreur ? ` : ${c.dernierMois.erreur}` : ''}` : null),
          ligne('Mois impayés', c.dette && c.dette.montant ? `${euros(c.dette.montant)} ${DETTES[c.dette.statut] || c.dette.statut}${c.dette.statut === 'due' ? ` (${c.dette.relances || 0} rappel${(c.dette.relances || 0) > 1 ? 's' : ''} sur 2)` : ''}` : null),
          ligne('Prélèvement non autorisé', c.restitution && c.restitution.statut === 'echec' ? `matériel non rendu${c.restitutionErreur ? ` : ${c.restitutionErreur}` : ''}` : null),
          ligne('Contesté', (c.contestations || []).length ? c.contestations.map((x) => `${euros(x.montant)} le ${jour(x.le)}${x.regleeLe ? ' (réglé)' : x.issue === 'gagnee' ? ' (gagné)' : x.issue === 'perdue' ? ' (repris par la banque)' : ''}`).join(', ') : null))),
  ].filter(Boolean));
  $('dc-corps').classList.add('fiche-gros');
  // Commande payée devenue offerte : ses anciennes factures restent lisibles.
  if (c.offerte && !String(c.id).startsWith('sub_')) {
    factures.replaceChildren(h('p', { class: 'muted small' }, 'Commande offerte : aucun paiement.'));
    return;
  }
  try {
    const r = await appeler('gestionCommande', { commande: c.id });
    r.factures = r.factures || [];
    r.paiements = r.paiements || [];
    // Adresse donnée à la commande, puis celle du compte prélevé s'il est à quelqu'un d'autre (à qui écrire en cas d'impayé).
    const qui = (x) => (x ? [x.nom, x.adresse || 'adresse pas donnée'].filter(Boolean).join(', ') : '');
    const [commandee, prelevee] = [qui(r.aCommande), qui(r.comptePreleve)];
    const lignesClient = $('dc-corps').querySelector('.fg-lignes');
    if (lignesClient && commandeAffichee && !lignesClient.dataset.adresses) {
      lignesClient.dataset.adresses = '1';
      const rang = (k) => [...lignesClient.children].find((x) => x.firstChild.textContent === k);
      const apres = rang('E-mail') || rang('Téléphone') || rang('Client');
      apres.after(...[['Adresse', commandee], ['Compte prélevé', prelevee !== commandee && prelevee]].filter(([, v]) => v)
        .map(([k, v]) => h('div', { class: 'fg-ligne' }, h('span', { class: 'fg-libelle' }, k), h('b', { class: classeValeur(v) }, v))));
      const iban = prelevee && rang('Titulaire de l\'IBAN');
      if (iban) iban.remove();
    }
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
      // Reste dû (« du ») d'abord, sinon le total ; montant inconnu : la phrase sans montant plutôt qu'un « — ».
      const reste = dues.reduce((n, f) => n + (Number.isFinite(f.du) ? f.du : f.total), 0);
      impaye.montant(`${Number.isFinite(reste) ? `${euros(reste)} à payer` : 'À payer'} depuis le ${jour(premiere.le)}${dues.length === 1 && premiere.numero ? ` (facture ${premiere.numero})` : dues.length > 1 ? ` (${dues.length} factures)` : ''}.`);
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
const paiementDouteux = (c) => !!c.alerteFraude && !c.alerteFraude.verifieeLe;
async function lancerActionCommande(faire) {
  {
    if (actionCommandeEnCours) return;
    actionCommandeEnCours = true;
    try {
      annonceCommande = await faire();
      commandeAffichee = null;
      donnees = await patienter('Mise à jour de la page…', () => lireDonnees(true));
      afficherTout();
      signalerChangement();
    } catch (e) {
      if (e !== 'non') prevenir(messageErreur(e), { lien: lienErreur(e) });
    } finally {
      actionCommandeEnCours = false;
    }
  }
}
function menuCommande(c, zoneRemplacement, etiquette, rares = []) {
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
    // « Colis déposé » touché trop tôt, colis encore chez Tanguy (09/12) : possible tant que la tablette n'est pas
    // entrée dans sa famille et que le suivi ne dit pas le colis arrivé (même règle que le serveur, refusReprise).
    c.expedition === 'envoyee' && !tabletteDansLaFamille(c) && !(c.preparation && c.preparation.recuLe && c.remise !== 'main-propre')
      ? { libelle: 'Reprendre le colis', faire: () => lancer(() => reprendreColis(c)) } : null,
    // Rallumée ou dite arrivée alors qu'elle est sur l'établi (24/12) : elle redevient « chez Papote », muette.
    encoreChezMoiPossible(c) ? { libelle: 'Elle est encore chez moi', faire: () => lancer(() => encoreChezMoi(c)) } : null,
    c.expedition === 'envoyee' && !tabletteDansLaFamille(c) && c.remise !== 'main-propre'
      ? { libelle: 'Colis revenu (jamais retiré)', danger: true, faire: () => lancer(() => colisRevenu(c)) } : null,
    // Panne déclarée puis la tablette remarche (5e passe « états de transition », 10/12) : on revient en arrière.
    c.remplacement && c.remplacement.statut === 'attente-retour'
      ? { libelle: 'La tablette remarche (annuler la panne)', faire: () => lancer(() => annulerPanne(c)) } : null,
    // Colis perdu par Mondial Relay (passe chaîne commande, 10/12) : une autre tablette part, rien n'est facturé.
    c.expedition === 'envoyee' && !tabletteDansLaFamille(c) && c.remise !== 'main-propre'
      ? { libelle: 'Colis perdu : envoyer une autre tablette', faire: () => lancer(() => colisPerdu(c)) } : null,
    enCours && !annulable
      ? { libelle: 'Arrêter l\'abonnement', danger: true, faire: () => lancer(() => arreterAbonnement(c)) } : null,
    // Retour demandé par le client avant la date d'arrêt : Papote peut encore reprendre (annulerResiliation l'annule).
    c.fid && c.resiliationLe && c.resiliationLe > Date.now()
      && (!c.restitution || (c.restitution.anticipe && c.restitution.statut === 'attendue' && !c.restitution.mainPropreLe))
      ? { libelle: 'Reprendre l\'abonnement', faire: () => lancer(() => reprendreAbonnement(c)) } : null,
    // Dès l'arrivée de la tablette (le premier mois suit la même règle), et encore après un arrêt : le certificat arrive tard.
    !c.offerte && String(c.id).startsWith('sub_') && c.expedition === 'envoyee' && c.fid
      ? { libelle: enPause ? 'Changer les dates d\'hospitalisation…' : 'Noter une hospitalisation…', faire: () => lancer(() => pauseHospitalisation(c)) } : null,
    c.expedition !== 'annulee' ? { libelle: 'Corriger l\'adresse e-mail', faire: () => lancer(() => corrigerEmail(c)) } : null,
    enPause ? { libelle: 'Reprendre les prélèvements', faire: () => lancer(() => reprendrePrelevements(c)) } : null,
    // A7 (Tanguy, 12/11) : la tablette n'est pas encore revenue, le client a besoin de quelques jours de plus.
    c.restitution && c.restitution.statut === 'attendue' && c.restitution.avant && !c.offerte
      ? { libelle: 'Laisser plus de temps (15 jours)', faire: () => lancer(() => plusDeTemps(c)) } : null,
    // A9 (Tanguy, 12/11) : un mois rendu au client (remplacement trop long d'une tablette vraiment en panne…).
    !c.offerte && String(c.id).startsWith('sub_') && c.expedition === 'envoyee' && mesDroits().espaces.includes('exploitation')
      ? { libelle: 'Rembourser un mois', faire: () => lancer(() => rembourserMois(c)) } : null,
    // Remplaçante ou tablette réparée perdue en route (3e semaine rejouée, 31/12) : une autre part, sans rien facturer.
    zoneRemplacement && c.remplacement && c.remplacement.enRoute ? { libelle: 'Colis perdu : envoyer une autre tablette…', faire: () => {
      zoneRemplacement.hidden = false;
      const quoi = zoneRemplacement.querySelector('select');
      const raison = zoneRemplacement.querySelector('select[aria-label="Raison du remplacement"]');
      quoi.value = 'tablette'; quoi.dispatchEvent(new Event('change'));
      raison.value = 'transport'; raison.dispatchEvent(new Event('change'));
      raison.focus();
    } } : null,
    zoneRemplacement ? { libelle: 'Remplacer un élément du kit (cassé ou perdu)…', faire: () => {
      zoneRemplacement.hidden = false;
      zoneRemplacement.querySelector('select').focus();
    } } : null,
    // Retour en main propre : seulement ici, jamais proposé à la famille (Tanguy, 31/10). Le noter, c'est que la
    // tablette est déjà dans les mains de Papote (Tanguy, 4/11) : on enregistre le retour tout de suite, rien à facturer.
    c.restitution && ['attendue', 'echec'].includes(c.restitution.statut) && !c.restitution.recueLe && zoneReceptionAffichee
      ? { libelle: 'Reçue en main propre…', faire: () => zoneReceptionAffichee.ouvrir(true) } : null,
    // Retour PRÉVU en main propre (30/11, proposé après les tests : le client dit « je vous la rends samedi » et rien
    // ne permettait de le noter sans valider une réception). La date limite ne bouge pas : la confirmation le dit.
    c.restitution && c.restitution.statut === 'attendue' && !c.restitution.mainPropreLe
      ? { libelle: 'Retour prévu en main propre…', faire: () => lancer(async () => {
        const limite = c.restitution.avant && !c.offerte ? `\nLa date limite reste le **${jour(c.restitution.avant)}**.` : '';
        if (!await demander(`${c.nom || 'Le client'} vous rendra la tablette en main ?\n\nLe jour où vous l'avez, touchez « Matériel reçu ». Le client n'est pas prévenu.${limite}`, { oui: 'Noter le retour en main' })) throw 'non';
        return retourEnMain(c, true);
      }) } : null,
    // Retour prévu en main propre : on peut encore revenir à Mondial Relay.
    c.restitution && ['attendue', 'echec'].includes(c.restitution.statut) && !c.restitution.recueLe && c.restitution.mainPropreLe
      ? { libelle: 'Retour par Mondial Relay', faire: () => lancer(async () => {
        if (!await demander(`Repasser le retour par Mondial Relay ?\n\n${c.nom || 'Le client'} renverra la tablette en point relais, avec le QR code de son appli.`, { oui: 'Passer par Mondial Relay' })) throw 'non';
        return retourEnMain(c, false);
      }) } : null,
    etiquette ? { libelle: 'Créer l\'étiquette de retour', faire: () => lancer(async () => {
      if (!await demander(`Envoyer l'étiquette de retour au client ?\n\nUne étiquette Mondial Relay part à ${c.email || 'son adresse'}.`, { oui: 'Envoyer l\'étiquette' })) throw 'non';
      const r = await patienter('Création de l\'étiquette de retour…', () => appeler('gestionEtiquette', { commande: c.id, sens: 'retour' }));
      return r.envoyee ? 'Étiquette de retour créée et envoyée au client.' : 'Étiquette de retour créée (pas d\'e-mail client connu).';
    }) } : null,
  ].filter(Boolean);
  // Toujours le ⋮ en tête de fiche, même pour une seule action (« Annuler la commande » ne doit pas être le bouton qu'on voit).
  const tous = rares.length ? [...rares, ...(items.length ? [{ section: '' }, ...items] : [])] : items;
  return tous.length ? menuPoints(tous, `Actions pour la commande ${codeCommande(c.code)}`, { menu: true }) : null;
}

let zoneReceptionAffichee = null; // « Matériel reçu » de la commande affichée (aussi ouvert par « Reçue en main propre »)
let annonceCommande = null; // Résultat de la dernière action, affiché en haut de la page commande rechargée.
let annonceRouge = false; // cette phrase annonce un échec : en rouge

// Raison d'un e-mail non parti, en mots simples : les mêmes que le serveur (courriels-perdus.js, raisonSimple). Les
// commandes notées avant le 08/12 gardent le message technique entre parenthèses (« Invalid login: 535… ») : il est
// traduit ici (Tanguy, 09/12 : « ça me met ça mais j'ai rien pour l'enlever »).
function raisonMailSimple(brut) {
  if (/\b535\b|EAUTH|authentication|invalid login|unauthorized|\b401\b/i.test(brut)) return 'le service d\'envoi n\'acceptait pas la connexion de Papote';
  if (/ECONN|ETIMEDOUT|ESOCKET|ENOTFOUND|EAI_AGAIN|injoignable|unreachable|timeout|timed out|socket|\b421\b/i.test(brut)) return 'le service d\'envoi ne répondait pas';
  if (/quota|limit|too many|\b429\b/i.test(brut)) return 'la limite d\'envoi du service était atteinte';
  return null;
}

// Bandeau « Un e-mail à ce client n'est pas arrivé » : un texte simple, le bon conseil, et « Réglé » pour l'enlever.
// « non parti » = panne de notre service d'envoi (l'adresse n'y est pour rien) ; sinon la messagerie du client l'a
// rejeté (adresse fausse, boîte pleine) : vérifier l'adresse. Le bandeau s'en va aussi seul dès qu'un e-mail suivant
// part vers ce client (serveur, envoiReussi), ou quand l'adresse est corrigée.
function blocMailErreur(c) {
  let texte = String(c.mailErreur).trim();
  texte = texte.replace(/,? le \d{1,2} \S+ (?:à )?\d{1,2}:\d{2}$/, '');
  const tech = /\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/.exec(texte);
  if (tech) texte = `${texte.slice(0, tech.index)} : ${raisonMailSimple(tech[1]) || tech[1].replace(/[\s:;,.]+$/, '')}`;
  // Textes notés avant le 10/12 : jamais « refusé » à l'écran (règle de Tanguy).
  texte = texte.replace(/refusée par la messagerie/g, 'non acceptée par la messagerie').replace(/refusé pour l'instant/g, 'pas accepté pour l\'instant')
    .replace(/refusait la connexion de Papote/g, 'n\'acceptait pas la connexion de Papote').replace(/le service d'envoi l'a refusé/g, 'le service d\'envoi ne l\'a pas accepté');
  const panne = /\bnon parti\b/.test(texte);
  const quand = c.mailErreurLe ? ` (le ${jour(c.mailErreurLe)})` : '';
  const sujet = (/« [^»]+ »/.exec(texte) || ['Un e-mail'])[0];
  // Panne de notre service d'envoi : court (le détail est dans « À faire ») ; 6 lignes au téléphone avant.
  const raison = texte.includes(' : ') ? texte.slice(texte.lastIndexOf(' : ') + 3) : '';
  const phrases = panne
    ? [`${sujet}${c.mailErreurLe ? `, le ${jour(c.mailErreurLe)}` : ''} : panne de notre service d'envoi, pas un souci d'adresse.`, 'Le bandeau s\'en va seul au prochain e-mail envoyé.']
    : [`${sujet} non reçu${quand}${raison ? ` : ${raison}` : ''}.`, c.telephone ? 'Demandez-lui sa bonne adresse.' : 'Vérifier l\'adresse avec le client.'];
  // Le joindre tout de suite, numéro en clair (Tanguy, 31/12) : l'e-mail ne marche pas, il reste le téléphone. « SMS » seulement
  // pour un portable français.
  const tel = panne || !c.telephone ? '' : String(c.telephone).replace(/[^\d+]/g, '');
  const portable = /^(?:0|\+33|0033)[67]\d{8}$/.test(tel);
  const sms = `Bonjour, ici Papote. Nos e-mails n'arrivent pas à l'adresse ${c.email || 'donnée à la commande'}. Quelle est la bonne ? Merci !`;
  const regler = async (e) => {
    const b = e.currentTarget;
    if (b.disabled) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await appeler('gestionMailErreurRegle', { commande: c.id });
      commandeAffichee = null;
      donnees = await lireDonnees(true);
      afficherTout();
      signalerChangement();
      annoncer('Réglé');
    } catch (err) {
      b.disabled = false;
      boutonCharge(b, false);
      prevenir(`Le bandeau n'a pas pu être retiré.\n\n${messageErreur(err)}`);
    }
  };
  return h('div', { class: 'alerte-doublon alerte-mail', role: 'alert' },
    h('strong', {}, 'Un e-mail à ce client n\'est pas arrivé'),
    ...phrases.map((t) => h('p', {}, t)),
    h('div', { class: 'actions-alerte' },
      tel ? h('a', { class: 'primary small-btn no-print', href: `tel:${tel}` }, `Appeler le ${telLisible(c.telephone)}`) : null,
      portable ? h('a', { class: 'secondary small-btn no-print', href: `sms:${tel}?body=${encodeURIComponent(sms)}` }, 'SMS') : null,
      panne || c.expedition === 'annulee' ? null : h('button', { type: 'button', class: 'secondary small-btn no-print', onclick: () => lancerActionCommande(() => corrigerEmail(c)) }, 'Corriger l\'adresse'),
      h('button', { type: 'button', class: 'secondary small-btn no-print', onclick: regler }, 'Réglé')));
}

async function retourEnMain(c, main) {
  await patienter(main ? 'Retour en main propre…' : 'Retour par Mondial Relay…',
    () => appeler('gestionCommande', { commande: c.id, action: 'retourEnMain', main }));
  return main ? 'Retour en main propre noté : récupérez la tablette, puis « Matériel reçu ». Le client n\'est pas prévenu.'
    : 'Retour par Mondial Relay : le client garde son QR code dans l\'appli.';
}

async function annulerCommande(c) {
  if (!await demander(`Annuler la commande de ${c.nom || c.email || 'ce client'} ?\n\n${c.offerte
    ? 'La tablette mise de côté revient en stock.'
    : '**Tout est remboursé** et la tablette revient en stock. Le client reçoit un e-mail.'}`, { oui: 'Annuler la commande', non: 'Garder', danger: true })) throw 'non';
  const r = await patienter('Annulation de la commande…', () => appeler('gestionAnnulerCommande', { commande: c.id }));
  return [`Commande annulée.`, r.stripeIntrouvable ? 'Stripe ne connaissait pas son abonnement (commande de test ?) : rien à rembourser, pas d\'e-mail au client.' : null,
    r.rembourse ? `${euros(r.rembourse)} remboursés.` : null,
    r.mailEnvoye ? 'Le client a reçu un e-mail.' : null].filter(Boolean).join(' ');
}

// « Colis déposé » (ou « Tablette remise ») touché trop tôt : le colis est encore chez Tanguy. La commande revient
// dans « À préparer » ; la tablette peut être rallumée sans entrer dans la famille (gestionReprendreColis).
async function reprendreColis(c) {
  const enMain = c.remise === 'main-propre';
  if (!await demander(`${enMain ? 'La tablette' : 'Le colis'} de ${c.nom || c.email || 'ce client'} est encore chez vous ?\n\nLa commande revient dans « À préparer ». Vous pouvez rallumer la tablette : elle ne sonnera pas, et rien ne change pour la famille.`,
    { oui: 'Reprendre le colis', non: 'Ne rien changer' })) throw 'non';
  const r = await patienter('Reprise du colis…', () => appeler('gestionReprendreColis', { commande: c.id }));
  return ['Colis repris : la commande est de nouveau dans « À préparer ».',
    r.mailDejaParti ? 'Le client a déjà reçu l\'e-mail de départ : il n\'en recevra pas un deuxième.' : null].filter(Boolean).join(' ');
}

// Mêmes cas que le serveur (functions/chez-papote.js encoreIci) : ligne « partie ? », ou réparée / remplaçante notée
// déposée ou arrivée depuis moins de 30 jours. Le premier colis déjà noté parti passe par « Reprendre le colis ».
function encoreChezMoiPossible(c) {
  const r = c.remplacement || {};
  const repart = r.nouvelle && ['preleve', 'fait', 'reparation'].includes(r.statut);
  if (repart && (r.renvoyeeLe || r.arriveeLe)) return !r.arriveeLe || Date.now() - r.arriveeLe < 30 * 86400e3;
  return c.alerteDepot === true && (repart || c.expedition !== 'envoyee');
}
async function encoreChezMoi(c) {
  if (!await demander(`La tablette de ${c.famille || c.nom || 'ce client'} est encore chez vous ?\n\nElle reste dans la famille, mais rien ne sonne. Quand elle part, touchez « Colis déposé ».`,
    { oui: 'Elle est chez moi', non: 'Ne rien changer' })) throw 'non';
  const r = await patienter('Enregistrement…', () => appeler('gestionStock', { action: 'encoreIci', commande: c.id }));
  if (!r.ok) { prevenir(r.message); throw 'non'; }
  return 'C\'est noté : la tablette est chez vous.';
}

// Même règle que le serveur (livraison.js, arriveeTablette) : étiquette Sendcloud, et retrait jamais noté.
const jamaisRetire = (c) => !!(c.etiquettes && c.etiquettes.aller && c.etiquettes.aller.colis) && !(c.preparation && c.preparation.recuLe);
// Colis perdu par le transporteur (10/12) : la tablette partie passe « Perdue » et sa carte SIM « suspendue » ; la
// commande revient dans « À préparer », le parcours d'envoi repart du choix de la tablette (nouvelle étiquette). Le
// client reçoit le nouveau numéro de suivi au dépôt, comme pour un premier envoi. Rien n'est remboursé ni prélevé.
async function colisPerdu(c) {
  if (!await demander(`Le colis de ${c.nom || c.email || 'ce client'} est perdu ?\n\nLa tablette et sa carte SIM sont bloquées. La commande revient dans « À préparer », avec une autre tablette.\nLe client reçoit un e-mail. **Rien ne lui est facturé.**`,
    { oui: 'Envoyer une autre tablette', non: 'Ne rien changer' })) throw 'non';
  const r = await patienter('Colis perdu…', () => appeler('gestionReprendreColis', { commande: c.id, perdu: true }));
  return [`${r.tablette ? `${r.tablette} notée perdue. ` : ''}La commande est de nouveau dans « À préparer ».`,
    r.mailPerte ? 'Le client a reçu un e-mail.' : null,
    'Pensez à déclarer la perte à Mondial Relay depuis Sendcloud, et à faire suspendre la ligne chez l\'opérateur.'].filter(Boolean).join(' ');
}

// Panne déclarée par erreur, ou la tablette remarche (5e passe « états de transition », 10/12) : avant, rien ne
// permettait de revenir en arrière (alertes coupées, appli qui la disait en panne, étiquette de retour valable).
async function annulerPanne(c) {
  if (!await demander(`La tablette de ${c.famille || c.nom || 'ce client'} remarche ?\n\nLa panne et le retour sont annulés. ${c.email ? 'Le client reçoit un e-mail « Gardez votre tablette ».' : 'Le client n\'a pas d\'e-mail : prévenez-le.'}`,
    { oui: 'Annuler la panne', non: 'Ne rien changer' })) throw 'non';
  const r = await patienter('Annulation de la panne…', () => appeler('gestionStock', { action: 'annulerPanne', commande: c.id }));
  return ['Panne annulée : la tablette reste chez le client.',
    r.etiquette === 'annulee' ? 'Étiquette de retour annulée.' : null,
    r.etiquette === 'a-annuler' ? 'Sendcloud n\'a pas répondu : annulez l\'étiquette de retour depuis Sendcloud.' : null,
    r.prevenu && !r.deja ? 'Le client a reçu un e-mail.' : null].filter(Boolean).join(' ');
}

// Colis jamais retiré au relais et revenu chez Papote (A3) : la commande est annulée et remboursée, la tablette revient.
async function colisRevenu(c) {
  if (!await demander(`Le colis de ${c.nom || c.email || 'ce client'} est revenu sans être retiré ?\n\nLa commande est annulée et **tout est remboursé**. La tablette est à vérifier.`,
    { oui: 'Annuler la commande', non: 'Garder', danger: true })) throw 'non';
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
  if (!await demander(`Annuler la commande de ${c.nom || c.email || 'ce client'} ?\n\nL'abonnement s'arrête tout de suite. **Tout est remboursé**, 60 € compris, dès que la tablette revient.\nLe client reçoit l'étiquette de retour par e-mail.`,
    { oui: 'Annuler la commande', non: 'Garder', danger: true })) throw 'non';
  // La commande ouverte est transmise (commande: c.id) : une famille peut avoir deux commandes, le serveur ne doit pas
  // deviner laquelle d'après « l'abonnement de la famille » (audit du 30/10, cas 8X9K-EB7T / EJ4N-DVBA).
  const r = await patienter('Annulation de la commande…', () => appeler('retracter', { fid: c.fid, commande: c.id }));
  return `Commande annulée. ${euros(r.montant)} seront remboursés au retour de la tablette.`;
}

// Hospitalisation : date d'entrée et date de sortie, passées ou non (le certificat arrive souvent après la sortie). Un
// mois avec plus de 2 semaines à l'hôpital n'est pas dû, le premier et le dernier compris (Tanguy, 12/11, A8) ; déjà
// prélevé, il est remboursé. Le serveur calcule (pauseHospitalisation) : un aperçu d'abord, rien n'est rendu sans le voir.
async function pauseHospitalisation(c) {
  const qui = c.famille || c.nom || 'ce client';
  const aujourdhui = Date.now();
  const enPause = c.pause && c.pause.jusqua > aujourdhui ? c.pause : null;
  const saisie = await choisirDates(`${enPause ? 'Changer les dates d\'hospitalisation' : 'Noter une hospitalisation'}\n\n${majuscule(qui)} : un mois avec plus de 2 semaines à l'hôpital n'est pas dû.`, [
    { nom: 'entree', libelle: 'Entrée à l\'hôpital', valeur: dateChamp(enPause ? enPause.debut || enPause.le : aujourdhui), max: dateChamp(aujourdhui), min: dateChamp(aujourdhui - 365 * 864e5) },
    { nom: 'sortie', libelle: 'Sortie, prévue ou passée', valeur: enPause ? dateChamp(enPause.jusqua) : '', min: dateChamp(aujourdhui - 365 * 864e5), max: dateChamp(aujourdhui + 185 * 864e5) },
  ]);
  if (!saisie) throw 'non';
  if (!saisie.entree || !saisie.sortie) throw new Error('Choisissez la date d\'entrée et la date de sortie.');
  if (saisie.sortie <= saisie.entree) throw new Error('La sortie doit être après l\'entrée.');
  const jusqua = dateSaisie(saisie.sortie);
  const envoi = { commande: c.id, jusqua, ...(saisie.entree < dateChamp(aujourdhui) || enPause ? { depuis: Math.min(dateSaisie(saisie.entree), aujourdhui) } : {}) };
  const vu = await patienter('Calcul des mois…', () => appeler('pauseHospitalisation', { ...envoi, apercu: true }));
  const lignes = vu.mois.map((m) => (m.action === 'rembourser' ? `**${euros(m.montant)} remboursés** pour le mois fini le ${jour(m.mois)}, déjà prélevé.`
    : m.action === 'annuler' ? `**${euros(m.montant)} annulés** pour le mois fini le ${jour(m.mois)}, refusé par la banque.`
      : `**${euros(m.montant)} remboursés** pour le mois fini le ${jour(m.mois)}, dès que la banque aura répondu.`));
  if (vu.prochain) lignes.push(`Le prélèvement du ${jour(vu.prochain)} est **${vu.prochainOffert ? 'annulé' : 'gardé'}**.`);
  if (!await demander(`${qui}, à l'hôpital du ${jour(dateSaisie(saisie.entree))} au ${jour(jusqua)} ?\n\n${lignes.join('\n')}${c.email ? '\nLe client reçoit un e-mail.' : ''}`, { oui: vu.mois.some((m) => m.action === 'rembourser') ? 'Noter et rembourser' : 'Noter l\'hospitalisation' })) throw 'non';
  const r = await patienter('Hospitalisation notée…', () => appeler('pauseHospitalisation', envoi));
  const somme = (liste) => euros((liste || []).reduce((t, m) => t + m.montant, 0));
  if ((r.echecs || []).length) throw new Error(`Hospitalisation notée, mais ${somme(r.echecs)} n'ont pas pu être remboursés : Papote réessaie chaque matin.`);
  return `Hospitalisation notée.${(r.rembourses || []).length ? ` ${somme(r.rembourses)} remboursés.` : ''}${r.prochainOffert ? ' Le prochain prélèvement est annulé.' : ''}`;
}

// A7 : 15 jours de plus pour rendre la tablette. La date vue est envoyée : un double appui ne repousse qu'une fois.
async function plusDeTemps(c) {
  if (!await demander(`Laisser 15 jours de plus à ${c.nom || c.email || 'ce client'} ?\n\nLa date limite du retour passe du ${jour(c.restitution.avant)} au **${jour(c.restitution.avant + 15 * 864e5)}**. Rien n'est prélevé avant.`, { oui: 'Laisser 15 jours de plus' })) throw 'non';
  const r = await patienter('Nouvelle date limite…', () => appeler('gestionCommande', { commande: c.id, action: 'plusDeTemps', avant: c.restitution.avant }));
  return `Nouvelle date limite du retour : ${jour(r.avant)}.`;
}

// Faute de frappe dans l'adresse donnée à la commande (31/12) : corrigée partout d'un coup, la confirmation repart (serveur,
// adresse-client.js). Avant, le bandeau disait de vérifier l'adresse, sans rien pour la changer.
async function corrigerEmail(c) {
  const email = await saisir(`Corriger l'adresse de ${c.nom || 'ce client'} ?\n\nLa confirmation de commande repart à la bonne adresse, avec le bouton pour entrer dans l'appli.`, c.email || '', { oui: 'Corriger l\'adresse' });
  if (email === null) throw 'non';
  const r = await patienter('Correction de l\'adresse…', () => appeler('gestionCommande', { commande: c.id, action: 'corrigerEmail', email }));
  return `Adresse corrigée : ${r.email}. La confirmation de commande repart à cette adresse.${r.stripe === 'echec' ? '\n\nMais Stripe n\'a pas pris la nouvelle adresse : corrigez-la sur la fiche du client dans Stripe.' : ''}`;
}

// A9 : le dernier mois payé est remboursé, au prix payé (29,90 €, 19,90 € sur une box) (une seule fois par mois payé, même en double appui).
async function rembourserMois(c) {
  if (!await demander(`Rembourser un mois à ${c.nom || c.email || 'ce client'} ?\n\nSon dernier mois payé est remboursé au prix qu'il a payé, sur le même moyen de paiement.`, { oui: 'Rembourser' })) throw 'non';
  const r = await patienter('Remboursement en cours…', () => appeler('gestionCommande', { commande: c.id, action: 'rembourserMois' }));
  return r.deja ? `Ce mois était déjà remboursé (${euros(r.montant)}) : rien de plus.` : `${euros(r.montant)} remboursés sur le dernier mois payé.`;
}

async function reprendrePrelevements(c) {
  if (!await demander(`${c.famille || c.nom || 'Ce client'} sort de l'hôpital aujourd'hui ?\n\nLes prélèvements reprennent. Les jours passés à l'hôpital comptent encore pour ce mois.`, { oui: 'Reprendre les prélèvements' })) throw 'non';
  await patienter('Reprise des prélèvements…', () => appeler('pauseHospitalisation', { commande: c.id, jusqua: null }));
  return 'Hospitalisation finie : les prélèvements reprennent.';
}

async function arreterAbonnement(c) {
  if (!await demander(`Arrêter l'abonnement de ${c.nom || c.email || 'ce client'} ?\n\nComme s'il résiliait dans l'appli : l'abonnement s'arrête à la fin du mois, ce mois-ci est prélevé.`, { oui: 'Arrêter l\'abonnement', non: 'Garder', danger: true })) throw 'non';
  // L'abonnement de cette commande, même si la famille en a un autre (Tanguy, 30/10).
  const r = await patienter('Arrêt de l\'abonnement…', () => appeler('resilierAbonnement', { fid: c.fid, commande: c.id, par: 'papote' }));
  return `Abonnement arrêté : il prend fin le ${jour(r.le)}.`;
}

async function reprendreAbonnement(c) {
  const retour = c.restitution ? '\nLe retour de la tablette est annulé aussi.' : '';
  if (!await demander(`Reprendre l'abonnement de ${c.nom || c.email || 'ce client'} ?\n\nL'arrêt du **${jour(c.resiliationLe)}** est annulé. Le client reçoit un e-mail.${retour}`, { oui: 'Reprendre l\'abonnement' })) throw 'non';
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
  const liens = [['aller', 'Envoi'], ['remplacement', 'Renvoi'], ['retour', 'Retour']].filter(([k]) => e[k] && e[k].url)
    .map(([k, nom]) => h('a', { href: e[k].url, target: '_blank', rel: 'noopener' }, `${nom} du ${jour(e[k].le)}`));
  return liens.length ? liens.flatMap((a, i) => (i ? [' · ', a] : [a])) : null;
}

// Matériel revenu : ce qui manque est prélevé au client (tabletteRendue, index.js), la tablette passe
// « Revenue » (à vérifier) ou « Perdue » si elle manque.
// Carte SIM : 10 € si elle ne revient pas (Tanguy, 09/12), sauf ancienne commande « wifi » (sans carte, comme le serveur).
const PRIX_MATERIEL = { tablette: 130, chargeur: 5, cable: 5, sim: 10 };
// Tablette jamais rendue (Tanguy, 29/12) : 200 € en tout, 160 € sans carte SIM. Comme le serveur (functions/abonnement.js,
// PRIX_NON_RENDU) : seulement les commandes passées depuis (bareme 2), perdue comprise, mais pas volée avec un dépôt de plainte.
const PRIX_NON_RENDU = { ...PRIX_MATERIEL, tablette: 150, sim: 40 };
// Article du stock facturé quand il ne revient pas (24/12) : reconnu à son nom, comme le câble de 2 m acheté à part.
const articleFacture = (nom) => (/chargeur/i.test(nom || '') ? 'chargeur' : /c[âa]ble/i.test(nom || '') ? 'cable' : null);
function zoneMaterielRecu(c, t) {
  const cases = [['tablette', 'la tablette'], ['chargeur', 'le chargeur'], ['cable', 'le câble'], ['sim', 'la carte SIM']]
    .filter(([k]) => k !== 'sim' || c.formule !== 'wifi')
    .map(([k, v]) => h('label', { class: 'case' }, h('input', { type: 'checkbox', value: k }), h('span', { 'data-prix': k, 'data-nom': v }, `${v} (${PRIX_MATERIEL[k]} €)`)));
  // Tablette manquante : sa carte SIM est dedans, cochée avec elle (décochable si la carte est revenue seule).
  const caseDe = (k) => cases.map((l) => l.querySelector('input')).find((i) => i.value === k);
  // Rouvert après un refus de la banque : ce qui était noté manquant est déjà coché. Décocher veut dire « retrouvé ».
  const dejaManquants = c.restitution && c.restitution.statut === 'echec' ? (c.restitution.manquants || []).filter((k) => caseDe(k)) : [];
  for (const k of dejaManquants) caseDe(k).checked = true;
  if (caseDe('sim')) caseDe('tablette').addEventListener('change', (e) => { caseDe('sim').checked = e.target.checked; });
  // Tablette manquante : jamais rendue ou perdue, ou volée avec un dépôt de plainte (moins cher). La question ne
  // s'affiche que là, avec la demande de la famille et sa photo si elle en a envoyé une.
  const nouveauxPrix = Number(c.bareme) >= 2 && !c.offerte;
  const volee = h('input', { type: 'checkbox', value: 'vol' });
  volee.checked = !!(dejaManquants.includes('tablette') && c.restitution.vol);
  const plainte = h('div', {});
  const zoneVol = h('div', {}, h('label', { class: 'case' }, volee, h('span', {}, 'Volée, dépôt de plainte reçu (moins cher)')), plainte);
  // Colis de retour perdu par le transporteur (étiquette de retour faite) : rien n'est facturé au client (3e semaine
  // rejouée, 31/12 ; serveur tabletteRendue perduEnRoute).
  const avecEtiquette = !!((c.etiquettes && c.etiquettes.retour) || (c.restitution && c.restitution.etiquette));
  const perduRoute = h('input', { type: 'checkbox', value: 'perdu-en-route' });
  const zonePerdu = avecEtiquette ? h('label', { class: 'case' }, perduRoute, h('span', {}, 'Perdu par le transporteur : rien n\'est facturé')) : null;
  // La tablette montre déjà son prix avant d'être cochée ; la carte SIM ne passe au sien que si la tablette manque aussi.
  const prixDe = (k) => (perduRoute.checked ? 0 : (nouveauxPrix && !volee.checked && (k === 'tablette' || caseDe('tablette').checked) ? PRIX_NON_RENDU : PRIX_MATERIEL)[k]);
  const majPrix = () => {
    if (zonePerdu) { zonePerdu.hidden = enMain || !caseDe('tablette').checked; if (zonePerdu.hidden) perduRoute.checked = false; }
    zoneVol.hidden = !nouveauxPrix || !caseDe('tablette').checked || perduRoute.checked;
    if (!zoneVol.hidden && !plainte.firstChild && c.fid) plainte.append(blocPlainte(c.fid));
    for (const l of cases) { const s = l.querySelector('[data-prix]'); s.textContent = perduRoute.checked ? s.dataset.nom : `${s.dataset.nom} (${prixDe(s.dataset.prix)} €)`; }
  };
  caseDe('tablette').addEventListener('change', majPrix);
  volee.addEventListener('change', majPrix);
  perduRoute.addEventListener('change', majPrix);
  let enMain = false;
  majPrix();
  // Articles partis avec la tablette : ceux qui se réutilisent sont comptés revenus, à corriger ici.
  const partis = ((t && t.articlesPartis) || []).map((a) => ({ ...a, fiche: donnees.accessoires.find((x) => x.id === a.id) })).filter((a) => a.fiche && !a.fiche.colle);
  const revenus = Object.fromEntries(partis.map((a) => [a.id, a.fiche.retour && !dejaManquants.includes(articleFacture(a.fiche.nom)) ? a.n : 0]));
  // Un article coché manquant n'est pas compté revenu, et inversement s'il est décoché.
  const liste = h('div', {});
  const listerRevenus = () => { if (partis.length) liste.replaceChildren(listeQuantites(partis.map((a) => ({ id: a.id, nom: a.fiche.nom, sansStock: true })), revenus)); };
  listerRevenus();
  for (const k of ['chargeur', 'cable']) caseDe(k).addEventListener('change', (e) => {
    for (const a of partis.filter((x) => articleFacture(x.fiche.nom) === k)) revenus[a.id] = e.target.checked || !a.fiche.retour ? 0 : a.n;
    listerRevenus();
  });
  const msg = h('p', { class: 'small error', hidden: true });
  // Revenu abîmé (casse.js, 21/12) : le retour s'enregistre d'abord, puis « Facturer la casse » s'ouvre sur la commande.
  const abime = c.offerte || c.materielOffert ? null : h('label', { class: 'case case-abime' }, h('input', { type: 'checkbox', value: 'abime' }), ' Revenu abîmé : facturer la casse ensuite (photo demandée)');
  const titre = h('strong', {}, 'Colis de retour reçu. ');
  // Commande annulée dans les 30 jours : ce qui manque est retiré du remboursement, seul le reste est prélevé (tabletteRendue).
  // Reste refusé par la banque : ce qui a été gardé la première fois compte toujours.
  const dejaGarde = !c.offerte && c.restitution && c.restitution.statut === 'echec' ? (c.restitution.retenue || 0) / 100 : 0;
  const aRendre = dejaGarde || (!c.offerte && c.remboursement && c.remboursement.statut === 'au-retour' ? (c.remboursement.montant || 0) / 100 : 0);
  const zone = h('div', { class: 'zone-remplacement no-print', hidden: true },
    h('p', {}, titre, dejaManquants.length ? 'Ce qui manquait est déjà coché : décochez seulement ce qui est retrouvé. ' : '',
      c.offerte ? 'Cochez ce qui manque (commande offerte : rien n\'est prélevé).' : dejaManquants.length && !dejaGarde ? 'Le reste sera prélevé au client :' : dejaGarde ? `${dejaManquants.length ? '' : 'Cochez ce qui manque. '}${dejaGarde} € déjà gardés sur le remboursement : seul le reste est prélevé.` : aRendre ? `Cochez ce qui manque, ce sera déduit des ${aRendre} € à rembourser :` : 'Cochez ce qui manque, ce sera prélevé au client :'),
    c.restitution && c.restitution.statut === 'facturee' ? h('p', { class: 'small' }, 'Le matériel non rendu a déjà été prélevé : il sera remboursé au client en enregistrant le retour.') : null,
    ...cases, zonePerdu, zoneVol, partis.length ? h('p', {}, h('strong', {}, 'Ce qui revient en bon état'), ' rentre en stock. Un article réutilisable qui ne revient pas est compté perdu :') : null,
    partis.length ? liste : null, abime, msg);
  zone.ouvrir = (main) => {
    enMain = main;
    titre.textContent = main ? 'Tablette reçue en main propre. ' : 'Colis de retour reçu. ';
    majPrix();
    zone.hidden = false;
    (zone.querySelector('input') || valider).focus();
  };
  const valider = h('button', { type: 'button', class: 'primary small-btn' }, 'Enregistrer le retour');
  valider.addEventListener('click', async () => {
    const manquants = [...zone.querySelectorAll('input:checked')].map((i) => i.value).filter((v) => !['abime', 'vol', 'perdu-en-route'].includes(v));
    const perduEnRoute = manquants.includes('tablette') && perduRoute.checked;
    const facturerCasse = !!(abime && abime.querySelector('input').checked);
    const total = c.offerte ? 0 : manquants.reduce((s, m) => s + prixDe(m), 0);
    const plainteRecue = manquants.includes('tablette') && volee.checked;
    const nommer = (l) => l.map((m) => ({ sim: 'carte SIM', cable: 'câble' })[m] || m).join(', ');
    const noms = nommer(manquants);
    const retrouves = dejaManquants.filter((m) => !manquants.includes(m));
    // Tablette cochée manquante : elle passe « Perdue » et sort de sa famille (plus de photos ni d'appels). La fenêtre
    // le dit, pour qu'une case cochée par erreur se voie avant (passe « erreurs de manip », 04/12).
    const perte = t && manquants.includes('tablette')
      ? `\n\nLa tablette ${t.ref || ''} sera notée perdue : elle sort de sa famille.`.replace('  ', ' ') : '';
    const reste = Math.max(0, total - aRendre);
    const questionRetrouve = `Tout est retrouvé ?\n\nRetrouvé : **${nommer(retrouves)}**. Les ${resteDuAuRetour(c) / 100} € qui restaient dus ne seront plus demandés${dejaGarde ? `, et les ${dejaGarde} € gardés sont remboursés au client` : ''}.`;
    // Tout est revenu, rien à prélever ni à rendre : plus de fenêtre « Tout le matériel est revenu ? » (passe « moins de
    // touchers », 24/12). Le bouton « Enregistrer le retour » suffit.
    const rien = !manquants.length && !retrouves.length;
    if (!rien && !await demander((perduEnRoute
      ? `Colis de retour perdu par le transporteur ?\n\nRien n'est facturé au client, et il reçoit un e-mail.`
      : total && dejaGarde && reste
      ? `Prélever ${reste} € pour le matériel manquant ?\n\nManquant : **${noms}**, ${total} €. ${dejaGarde} € sont déjà gardés sur le remboursement, seul le reste part sur le moyen de paiement du client.`
      : total && aRendre
      ? `Déduire ${Math.min(total, aRendre)} € du remboursement ?\n\nManquant : **${noms}**. ${reste ? `Le reste, ${reste} €, est prélevé sur le moyen de paiement du client.` : `Le client est remboursé de ${aRendre - total} €.`}`
      : total
      ? `Prélever ${total} € pour le matériel manquant ?\n\nManquant : **${noms}**. Le prélèvement part sur le moyen de paiement du client.`
      : manquants.length ? `Noter le matériel manquant ?\n\nManquant : **${noms}**.` : retrouves.length ? questionRetrouve : 'Tout le matériel est revenu ?')
      + (total && retrouves.length ? `\n\nRetrouvé : **${nommer(retrouves)}**, plus demandé au client.` : '') + perte,
    { oui: dejaGarde && reste ? `Prélever ${reste} €` : total && aRendre ? 'Enregistrer le retour' : total ? `Prélever ${total} €` : 'Enregistrer le retour', danger: !!perte })) return;
    valider.disabled = true;
    msg.hidden = true;
    try {
      const r = await patienter('Enregistrement du retour…', async () => {
        if (enMain && !(c.restitution && c.restitution.mainPropreLe)) await appeler('gestionCommande', { commande: c.id, action: 'retourEnMain', main: true });
        let res;
        try {
          res = await appeler('tabletteRendue', { commande: c.id, manquants, ...(perduEnRoute ? { perduEnRoute: true } : {}), ...(plainteRecue && !perduEnRoute ? { vol: true } : {}), ...(retrouves.length ? { retrouves } : {}) });
        } catch (err) {
          // Réponse perdue au 1er appui : le retour est déjà noté chez Papote. On finit la suite (la fiche de la tablette)
          // au lieu de s'arrêter sur « déjà noté rendu ».
          const frais = (await lireDonnees(true)).commandes.find((x) => x.id === c.id);
          const r0 = frais && frais.restitution;
          if (!(r0 && r0.recueLe && (!c.restitution || !c.restitution.recueLe))) throw err;
          res = { ok: r0.statut === 'rendue', erreur: r0.statut === 'echec' ? r0.erreur || 'prélèvement refusé' : null };
        }
        // Avant, un échec ici était avalé : la page disait « Retour enregistré » et la fiche restait « Chez le client ».
        let ficheKo = null;
        if (t) {
          await appeler('gestionStock', { action: 'modifier', id: t.id, champs: { etat: manquants.includes('tablette') ? 'perdue' : 'revenue', ...(partis.length ? { articlesRevenus: revenus } : {}) } })
            .catch((err) => { ficheKo = err; });
        }
        donnees = await lireDonnees(true);
        return { ...(res || {}), ficheKo };
      });
      const suite = r.ficheKo
        ? ` Attention : la fiche de la tablette n'a pas changé (${messageErreur(r.ficheKo)}). Sur sa page : ${manquants.includes('tablette') ? '⋮ puis « Déclarer perdue »' : '« Revenue, à vérifier »'}.`
        : '';
      annonceRouge = !!(r && r.erreur);
      annonceCommande = (annonceRouge ? 'Retour enregistré, mais le prélèvement n\'est pas passé.'
        : c.restitution && c.restitution.statut === 'facturee' ? 'Retour enregistré : le matériel prélevé est remboursé au client.'
        : `Retour enregistré.${t && !manquants.includes('tablette') && !r.ficheKo ? ' La tablette est à vérifier avant de repartir.' : ''}`) + suite;
      if (facturerCasse) ouvrirCasseApres(c.id); // même si le prélèvement de ce qui manque est refusé : le colis est reçu
      commandeAffichee = null;
      afficherTout();
      signalerChangement();
    } catch (e) {
      msg.hidden = false;
      afficherErreur(msg, e);
      valider.disabled = false;
    }
  });
  zone.append(h('div', { class: 'boutons' }, valider,
    h('button', { type: 'button', class: 'secondary small-btn', onclick: () => { zone.hidden = true; } }, 'Annuler')));
  return zone;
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
      msg.textContent = `Code envoyé à ${(r && r.a) || email}.`;
    } catch (err) {
      msg.className = 'small error';
      afficherErreur(msg, err);
    }
    bouton.disabled = false;
  });
  return h('div', { class: 'remplacement no-print' }, bouton, msg);
}

// Carte SIM de la tablette d'un client, cliquable vers sa fiche.
function simDuKit(t) {
  if (!t || !t.sim) return null;
  const l = t.simId && donnees.sims.find((x) => x.id === t.simId);
  const texte = [t.sim, l && l.iccid ? `ICCID\u00a0${fin4(l.iccid)}` : null, t.simOperateur].filter(Boolean).join(' · ');
  return l ? h('button', { type: 'button', class: 'link', onclick: () => ouvrirSim(l.id) }, texte) : texte;
}

// Remplacer un élément du kit chez le client : tablette, carte SIM ou accessoire.
function formulaireRemplacement(c, t) {
  const choix = h('select', { 'aria-label': 'Élément à remplacer' },
    h('option', { value: '' }, 'Remplacer…'),
    // Abonnement fini (tablette attendue en retour, rendue ou prélevée) : plus de tablette de remplacement
    // (functions/statuts.js, refusRemplacement ; 2e passe du 10/12).
    c.restitution && c.restitution.statut ? null : h('option', { value: 'tablette' }, 'la tablette'),
    h('option', { value: 'sim' }, 'la carte SIM'),
    h('option', { value: 'accessoire' }, 'un accessoire'));
  const nouveau = h('select', { 'aria-label': 'Remplacé par', hidden: true });
  // Raison du remplacement de la tablette (Tanguy, 11/11) : même barème que functions/abonnement.js (montantRemplacement).
  // Perdue : le prix d'une tablette jamais rendue. Volée avec un dépôt de plainte : moins cher (Tanguy, 29/12).
  const totalDe = (prix) => Object.entries(prix).reduce((s, [k, v]) => s + (k === 'sim' && c.formule === 'wifi' ? 0 : v), 0);
  // Remplaçante ou tablette réparée perdue par le transporteur (serveur : remplacement.enRoute) : une autre part, gratuite.
  const enRoute = !!(c.remplacement && c.remplacement.enRoute);
  const RAISONS = { transport: 0, panne: 0, casse: 130, perte: totalDe(Number(c.bareme) >= 2 ? PRIX_NON_RENDU : PRIX_MATERIEL), vol: totalDe(PRIX_MATERIEL) };
  const sansRetour = (r) => r === 'perte' || r === 'vol' || r === 'transport';
  const gratuit = (r) => c.offerte || !RAISONS[r];
  const raison = h('select', { 'aria-label': 'Raison du remplacement', hidden: true },
    h('option', { value: '' }, 'Raison…'),
    enRoute ? h('option', { value: 'transport' }, 'Colis perdu par le transporteur (gratuit)') : null,
    h('option', { value: 'panne' }, 'Panne (gratuit)'),
    h('option', { value: 'casse' }, c.offerte ? 'Casse (offerte : gratuit)' : 'Casse (130 €)'),
    h('option', { value: 'perte' }, c.offerte ? 'Perdue (offerte : gratuit)' : `Perdue, ou volée sans plainte (${RAISONS.perte} €)`),
    h('option', { value: 'vol' }, c.offerte ? 'Volée (offerte : gratuit)' : `Volée, plainte reçue (${RAISONS.vol} €)`));
  const plainte = h('div', { hidden: true });
  const motif = h('input', { placeholder: 'Motif (Ex. : écran cassé)', hidden: true });
  const combien = h('input', { type: 'number', min: '1', max: '100', value: '1', inputmode: 'numeric', 'aria-label': 'Combien', hidden: true });
  // Tablette : ce qui part avec la nouvelle (rien par défaut, le client garde son chargeur et son support).
  const articles = {};
  const avec = h('div', { class: 'remplacement-articles', hidden: true }, h('strong', {}, 'Dans le colis, en plus de la tablette'), listeQuantites(donnees.accessoires.filter((x) => rayonDe(x) !== 'bureau'), articles));
  const bouton = h('button', { type: 'submit', class: 'secondary small-btn', hidden: true }, 'Remplacer');
  const msg = h('p', { class: 'small muted', hidden: true });
  const simDe = (x) => {
    const l = x.simId && (donnees.sims || []).find((y) => y.id === x.simId);
    return l ? `SIM ${l.numero || `ICCID\u00a0${fin4(l.iccid)}`}` : x.sim ? `SIM ${x.sim}` : x.simId ? 'avec carte SIM' : 'sans carte SIM';
  };
  const libres = {
    tablette: () => donnees.stock.filter(tabletteLibre)
      // La nouvelle part avec sa propre carte : on la montre, ou « sans carte SIM » (Tanguy 31/12 : jamais gaspiller une carte).
      .map((x) => [x.id, [x.ref, x.numero || (x.ref ? null : 'sans n° de série'), x.modele,
        simDe(x)].filter(Boolean).join(' · ')]),
    // Déjà payées d'abord, puis les neuves.
    sim: () => donnees.sims.filter((l) => !l.tablette && ['stock', 'active'].includes(l.statut) && (l.numero || l.iccid))
      .sort((a, b) => (a.statut === 'active' ? 0 : 1) - (b.statut === 'active' ? 0 : 1))
      .map((l) => [l.id, [l.numero || `ICCID\u00a0${fin4(l.iccid)}`, l.operateur, l.aSortirDe && l.aSortirDe.ref ? `à sortir de ${l.aSortirDe.ref}` : null].filter(Boolean).join(' · ')]),
    accessoire: () => donnees.accessoires.map((a) => [a.id, `${a.nom} (${a.quantite || 0} en stock)`]),
  };
  const AIDE = {
    tablette: 'Panne : d\'abord le retour de la tablette en panne (étiquette envoyée au client) ; la nouvelle ne part qu\'une fois l\'ancienne reçue. Casse : la tablette actuelle passe « en retour » et revient avec sa carte SIM. Perdue ou volée : elle passe « perdue ». Casse, perte ou vol : la nouvelle part avec sa propre carte SIM, neuve ou déjà payée, et c\'est prélevé au client avant l\'envoi.',
    sim: 'L\'ancienne carte passe « suspendue » : pense à la résilier chez l\'opérateur.',
    accessoire: 'Le nouveau sort du stock. L\'ancien est compté jeté.',
  };
  choix.addEventListener('change', () => {
    const k = choix.value;
    const options = k ? libres[k]() : [];
    nouveau.replaceChildren(...(options.length ? options.map(([v, x]) => h('option', { value: v }, x))
      : [h('option', { value: '' }, 'Rien de disponible en stock')]));
    for (const el of [nouveau, motif, bouton, msg]) el.hidden = !k;
    raison.hidden = k !== 'tablette';
    combien.hidden = k !== 'accessoire';
    msg.className = 'small muted';
    msg.textContent = k ? AIDE[k] : '';
  });
  // Panne (Tanguy, 12/11, A9) : 1er temps « Demander le retour » (pas de nouvelle tablette à choisir), puis, l'ancienne
  // reçue, « Ancienne reçue : envoyer la nouvelle ». Réparation ratée (23/12) : une autre tablette part, même 2e temps.
  const attenteRetour = !!(c.remplacement && ['attente-retour', 'reparation'].includes(c.remplacement.statut));
  const panneSansNouvelle = () => choix.value === 'tablette' && raison.value === 'panne' && !attenteRetour;
  const majPanne = () => {
    plainte.hidden = choix.value !== 'tablette' || !['perte', 'vol'].includes(raison.value) || !c.fid;
    if (!plainte.hidden && !plainte.firstChild) plainte.append(blocPlainte(c.fid));
    avec.hidden = choix.value !== 'tablette' || !raison.value || panneSansNouvelle() || !donnees.accessoires.length;
    if (choix.value !== 'tablette') { bouton.textContent = 'Remplacer'; return; }
    nouveau.hidden = panneSansNouvelle();
    bouton.textContent = raison.value !== 'panne' ? 'Remplacer' : attenteRetour ? 'Ancienne reçue : envoyer la nouvelle' : 'Demander le retour (panne)';
  };
  raison.addEventListener('change', majPanne);
  choix.addEventListener('change', majPanne);
  const form = h('form', { class: 'remplacement no-print' }, choix, raison, plainte, nouveau, combien, motif, avec, bouton, msg);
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
      msg.textContent = 'Choisissez la raison : panne, casse, perdue ou volée.';
      raison.focus();
      return;
    }
    enCours = true;
    bouton.disabled = true;
    if (tablette && !gratuit(raison.value) && !await demander(`Prélever ${RAISONS[raison.value]} € pour la tablette ${{ casse: 'cassée', perte: 'perdue', vol: 'volée' }[raison.value]} ?\n\nLa nouvelle tablette part ensuite. Si la banque refuse le paiement, rien n'est remplacé.`, { oui: `Prélever ${RAISONS[raison.value]} €` })) {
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
        action: 'remplacer', commande: c.id, element: choix.value, nouveau: nouveau.value || null, motif: motif.value, ...(tablette ? { raison: raison.value, articles } : {}),
        ...(choix.value === 'accessoire' ? { quantite: Number(combien.value) || 1 } : {}),
        ...(panne && attenteRetour ? { ancienneRecue: true } : {}),
      }));
      // Étiquettes faites tout de suite : l'aller pour le colis de remplacement, le retour (envoyé au client par
      // e-mail) pour la tablette remplacée.
      msg.className = 'small muted';
      msg.textContent = 'Remplacement noté. Création des étiquettes chez Sendcloud…';
      // Perte ou vol : rien à renvoyer.
      // Panne : le retour d'abord (1er temps), l'envoi une fois l'ancienne reçue (2e temps).
      const sens = panne ? [attenteRetour ? 'aller' : 'retour'] : tablette && !sansRetour(raison.value) ? ['aller', 'retour'] : ['aller'];
      const faites = [];
      for (const s of sens) {
        try {
          const r = await patienter('Création des étiquettes…', () => appeler('gestionEtiquette', { commande: c.id, sens: s }));
          faites.push([s, r.url]);
        } catch (err) {
          prevenir(`L'étiquette ${s === 'aller' ? 'd\'envoi' : 'de retour'} n'a pas pu être créée.\n\n${messageErreur(err)}\nFaites-la depuis la commande.`, { lien: lienErreur(err) });
        }
      }
      const aller = faites.find(([s]) => s === 'aller');
      if (fenetre) { if (aller) fenetre.location = aller[1]; else fenetre.close(); }
      donnees = await patienter('Mise à jour de la page…', () => lireDonnees(true));
      afficherTout();
      commandeAffichee = null;
      afficherFiche();
    } catch (err) {
      if (fenetre) fenetre.close();
      msg.className = 'small error';
      afficherErreur(msg, err);
      bouton.disabled = false;
    } finally {
      enCours = false;
    }
  });
  return form;
}

// Mois impayés réclamés après l'arrêt pour impayé (functions/dette.js).
const DETTES = { due: 'à régler (essai et rappel à 7 et 21 jours)', 'a-voir': 'pas réglés après 30 jours : appeler la famille', reglee: 'réglés' };
const DERNIER_MOIS = { 'en-cours': 'en cours de prélèvement', 'en-attente': 'prélevé, en attente de la banque', fait: 'prélevé', echec: 'non autorisé par la banque' };

// Tablette en panne reçue (Tanguy, 23/12 : « il faut pouvoir faire les deux ») : la même repart réparée, ou une autre.
const boutonAction = (texte, faire, classe = 'secondary') => h('button', { type: 'button', class: `${classe} small-btn`, onclick: () => lancerActionCommande(faire) }, texte);
const boutonAutreTablette = () => h('button', { type: 'button', class: 'secondary small-btn', onclick: () => {
  const zone = document.querySelector('#dc-corps .zone-remplacement');
  zone.hidden = false;
  zone.scrollIntoView({ block: 'center' });
  zone.querySelector('select').focus();
} }, 'J\'envoie une autre tablette');
function choixPanne(c) {
  return h('span', { class: 'choix-panne' }, boutonAction('Réparée, je renvoie la même', async () => {
    if (!await demander(`Renvoyer la même tablette à ${c.famille || c.nom || 'ce client'} ?\n\nElle reste dans la famille, avec sa carte SIM. Rien ne sonne tant qu'elle est chez vous.`,
      { oui: 'Renvoyer la même', non: 'Ne rien changer' })) throw 'non';
    await patienter('Enregistrement…', () => appeler('gestionStock', { action: 'reparee', commande: c.id }));
    return 'Tablette en réparation chez vous. L\'appli de la famille le dit.';
  }, 'primary'), boutonAutreTablette());
}
function boutonsRenvoi(c, reparee) {
  return h('span', { class: 'choix-panne' },
    boutonAction('Colis déposé', async () => {
      if (!await demander(`Le colis de ${c.nom || c.famille || 'ce client'} est déposé au relais ?\n\nAu prochain allumage, la tablette dira « Bonjour » et reprendra sa place dans la famille.`,
        { oui: 'Colis déposé', non: 'Pas encore' })) throw 'non';
      await patienter('Enregistrement…', () => appeler('gestionStock', { action: 'renvoyee', commande: c.id }));
      return 'Colis déposé : la tablette est en route.';
    }, 'primary'),
    boutonAction('Créer l\'étiquette d\'envoi', async () => {
      const r = await patienter('Création de l\'étiquette…', () => appeler('gestionEtiquette', { commande: c.id, sens: 'aller' }));
      return r.url ? 'Étiquette prête : ouvrez-la dans « Étiquettes », plus bas.' : 'Étiquette prête.';
    }),
    reparee ? boutonAutreTablette() : null);
}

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
      // Le réseau est choisi à la commande, sur le site (29/12) : l'admin dit seulement quelle carte mettre.
      const reseau = reseauConseille(c);
      const sim = c.formule === 'wifi' ? null : reseau ? `carte SIM ${reseau}` : 'carte SIM (réseau à vérifier)';
      return [(t ? `préparer le colis : ${['tablette', sim, 'accessoires', 'étiquette Mondial Relay'].filter(Boolean).join(', ')}.`
        : `choisir une tablette du stock${sim ? ` et une ${sim}` : ''} pendant la préparation du colis.`), preparer];
    }
    case 'en-route': return [c.tabletteEntreeLe ? 'attendre le premier allumage de la tablette chez le client.'
      : c.famillePreparee ? 'attendre que la tablette entre dans sa famille : elle y entre seule, allumée chez le client.'
      : 'attendre que la famille relie la tablette avec son code de commande.', c.code && !c.tabletteEntreeLe ? boutonRenvoyerCode(c) : null];
    case 'active':
      if (c.resiliationLe) return [`l'abonnement s'arrête le ${jour(c.resiliationLe)}. Le client recevra alors l'étiquette pour rendre la tablette.`];
      if (estImpaye(c.abonnement)) return ['faire régler le client.'];
      // Panne déclarée (5e passe « états de transition », 10/12) : avant, « rien à faire » pendant qu'on attend la tablette.
      if (c.remplacement && c.remplacement.statut === 'attente-retour') {
        return [r && r.colis ? 'attendre la tablette en panne (étiquette de retour envoyée au client). Vous l\'avez reçue ?'
          : 'envoyer au client l\'étiquette de retour de la tablette en panne (⋮ « Créer l\'étiquette de retour »), ou, si elle remarche, ⋮ « La tablette remarche ». Vous avez déjà la tablette ?', choixPanne(c)];
      }
      // Réparée ou remplacée (23/12) : elle est « chez Papote » jusqu'à son premier allumage après « Colis déposé ».
      // Le serveur dit si elle est à partir (remplacement.aPartir, 31/12 : casse, perte ou vol payés compris) ; sans lui, comme avant.
      if (c.remplacement && c.remplacement.nouvelle && !c.remplacement.renvoyeeLe && (c.remplacement.aPartir != null ? c.remplacement.aPartir : ['reparation', 'fait'].includes(c.remplacement.statut))) {
        const reparee = c.remplacement.statut === 'reparation';
        return [`${reparee ? 'réparer la tablette' : `envoyer la tablette ${nom}`}, l'éteindre avec « Éteindre pour le colis », puis la déposer au relais.`, boutonsRenvoi(c, reparee)];
      }
      if (c.remplacement && c.remplacement.renvoyeeLe && !c.remplacement.arriveeLe && ['reparation', 'fait'].includes(c.remplacement.statut)) {
        return ['attendre l\'arrivée du colis : la tablette est repartie.'];
      }
      if (t && !t.jumeleeLe && !relieeAUneFamille(t) && c.envoyeeLe) return ['attendre que la tablette soit reliée à la famille.', c.code ? boutonRenvoyerCode(c) : null];
      return ['rien à faire, la tablette est chez le client.'];
    case 'retour':
      if (c.restitution.statut === 'a-recuperer') return ['reprendre la tablette et ses accessoires chez le proche, puis, sur la page de la tablette, « Modifier » et choisir « Revenue, à vérifier ».'];
      if (c.restitution.statut === 'echec') return ['la tablette n\'a pas été rendue et le prélèvement a échoué : contacter le client.'];
      if (c.restitution.mainPropreLe && !(r && r.colis)) return ['récupérer la tablette en main propre chez le client, puis « Matériel reçu ».'];
      return [r && r.colis ? 'attendre le colis de retour.' : 'attendre que le client renvoie la tablette.'];
    default: return null;
  }
}

// Carte « À faire » (passe téléphone, 24/12) : en haut de chaque fiche, la question et ses boutons. « Rien pour
// l'instant » quand on attend quelqu'un d'autre. Fond blanc, bord violet ; rouge quand c'est urgent (impayé).
function carteAFaire({ rien = false, urgent = false, titre = null, texte = null, corps = [], actions = [], apres = [], note = null, classe = '' }) {
  const boutons = [].concat(actions).filter(Boolean);
  return h('div', { class: `card carte-a-faire${urgent ? ' urgent' : ''}${rien ? ' a-faire-rien' : ''}${classe ? ` ${classe}` : ''}`, role: 'region', 'aria-label': 'À faire' },
    h('p', { class: 'a-faire-quoi' }, rien ? 'À faire : rien pour l\'instant' : 'À faire'),
    titre ? h('h2', {}, titre) : null,
    texte ? h('p', { class: 'a-faire-texte' }, texte) : null,
    ...[].concat(corps).filter(Boolean),
    boutons.length ? h('div', { class: 'a-faire-actions no-print' }, ...boutons) : null,
    ...[].concat(apres).filter(Boolean),
    note ? h('p', { class: 'small muted a-faire-note' }, note) : null);
}

// Paiement à vérifier (fraude possible) et paiement repris par la banque (functions/contestations.js) : cartes « À faire »
// rouges, un bouton « Appeler » et un bouton qui retire la carte. Le résultat s'affiche dans la fenêtre de confirmation.
function cartesArgent(c) {
  // Appeler d'abord (regard neuf 31/12) : le bouton plein, comme sur « Mensualité impayée ».
  const appelerClient = c.telephone ? h('a', { class: 'primary', href: `tel:${String(c.telephone).replace(/[^\d+]/g, '')}` }, `Appeler le ${telLisible(c.telephone)}`) : null;
  const geste = (libelle, action, message, question) => h('button', { type: 'button', class: c.telephone ? 'secondary' : 'primary', onclick: () => lancerActionCommande(async () => {
    if (question && !await demander(question, { oui: libelle })) throw 'non';
    await patienter('Enregistrement…', () => appeler('gestionCommande', { commande: c.id, action }));
    return message;
  }) }, libelle);
  return [
    paiementDouteux(c) ? carteAFaire({ urgent: true, titre: c.envoyeeLe ? 'Paiement à vérifier' : 'Paiement à vérifier avant d\'envoyer la tablette',
      texte: `Pourquoi : ${c.alerteFraude.raisons.join(' ; ')}.`,
      corps: [h('p', { class: 'a-faire-texte' }, 'Appelez le client : est-ce bien lui qui a commandé, et pour qui ? Au moindre doute, annulez la commande, il est remboursé.')],
      actions: [appelerClient, geste('C\'est vérifié', 'paiementVerifie', 'Paiement vérifié. L\'alerte est retirée.', 'C\'est bien le client qui a commandé ?\n\nOui si vous l\'avez eu au téléphone. La tablette pourra partir.')] }) : null,
    c.contestationAFaire ? carteAFaire({ urgent: true, titre: 'Paiement contesté à la banque',
      texte: `${c.contestationAFaire}.`,
      actions: [appelerClient, h('button', { type: 'button', class: c.telephone ? 'secondary' : 'primary', onclick: () => lancerActionCommande(async () => {
        if (!await demander('Ce paiement est réglé ?\n\nOui si le client a payé autrement, ou si vous ne le réclamez plus. La ligne quitte « À faire ».', { oui: 'C\'est réglé' })) throw 'non';
        await patienter('Enregistrement…', () => appeler('gestionCommande', { commande: c.id, action: 'contestationReglee' }));
        return 'Paiement noté réglé.';
      }) }, 'C\'est réglé')] }) : null,
  ].filter(Boolean);
}
// La carte du nouveau payeur attendue (« Changer le payeur ») passe avant une carte « rien pour l'instant », sinon après.
function cartesAFaire(c, carte) {
  const autres = [c.carteAttendue ? carteDuPayeur(c) : null, ...(mesDroits().espaces.includes('exploitation') ? c.pannesProposees || [] : []).map((p) => cartePanne(c, p))].filter(Boolean);
  if (!autres.length) return [carte];
  return !carte || carte.classList.contains('a-faire-rien') ? autres : [carte, ...autres];
}
// Panne finie : les jours sans tablette, au prorata du mois payé (Tanguy, 29/12). Rien n'est remboursé sans son oui.
function cartePanne(c, p) {
  const duree = (n) => `${n} jour${n > 1 ? 's' : ''}`;
  const geste = (libelle, action, donnees) => patienter(libelle, () => appeler('gestionCommande', { commande: c.id, action, debut: p.debut, ...donnees }));
  // Un mois entier rendu à la main depuis la panne : à Tanguy de voir s'il ajoute ces jours.
  const mois = (c.moisRembourses || []).find((m) => !m.motif && m.le >= p.debut);
  return carteAFaire({ titre: `Rembourser ${duree(p.jours)} sans tablette ?`,
    texte: `Panne signalée le ${jour(p.debut)}, ${p.arret ? 'abonnement arrêté' : 'tablette de nouveau chez le client'} le ${jour(p.fin)}.`,
    corps: [
      ...p.lignes.map((l) => h('p', { class: 'a-faire-texte' }, `${duree(l.jours)} sur ${l.sur} d'un mois payé ${euros(l.paye)} : ${euros(l.montant)}.`)),
      mois ? h('p', { class: 'a-faire-texte' }, `Vous avez déjà remboursé un mois le ${jour(mois.le)} (${euros(mois.montant)}).`) : null,
    ],
    actions: [
      h('button', { type: 'button', class: 'primary', onclick: () => lancerActionCommande(async () => {
        if (!await demander(`Rembourser ${euros(p.montant)} à ${c.nom || c.email || 'ce client'} ?\n\nLa somme revient sur son moyen de paiement. ${c.email ? 'Le client reçoit un e-mail.' : ''}`, { oui: 'Rembourser' })) throw 'non';
        await geste('Remboursement en cours…', 'rembourserPanne', { montant: p.montant });
        return `${euros(p.montant)} remboursés.`;
      }) }, `Rembourser ${euros(p.montant)}`),
      h('button', { type: 'button', class: 'secondary', onclick: () => lancerActionCommande(async () => {
        await geste('Enregistrement…', 'panneNon');
        return 'Noté : ces jours ne sont pas remboursés.';
      }) }, 'Ne pas rembourser'),
    ] });
}
function carteDuPayeur(c) {
  const n = c.carteAttendue;
  const nom = n.nom || n.email;
  const ancien = n.ancien.nom || 'l\'ancien payeur';
  const envoyer = (action, message) => () => lancerActionCommande(async () => {
    if (action === 'deja' && !await demander(`C'est déjà la carte de ${nom} ?\n\nÀ choisir seulement si la carte prélevée est bien la sienne. Papote ne lui demandera plus rien.`, { oui: 'C\'est déjà sa carte' })) throw 'non';
    await patienter('Enregistrement…', () => appeler('gestionCartePayeur', { commande: c.id, action }));
    return message;
  });
  const dernier = (n.preleves || []).slice(-1)[0];
  const prochain = c.prochainPrelevement && c.prochainPrelevement > Date.now() ? ` Prochain prélèvement le ${jour(c.prochainPrelevement)}.` : '';
  return carteAFaire({ urgent: true, titre: 'Carte du payeur à ajouter',
    texte: `${nom} paie depuis le ${jour(n.le)}, mais sa carte manque : celle de ${ancien} est encore prélevée.${prochain}`,
    corps: [
      dernier ? h('p', { class: 'a-faire-texte' }, `Déjà prélevé chez ${ancien} : ${n.preleves.map((p) => `${euros(p.montant)} le ${jour(p.le)}`).join(', ')}.`) : null,
      n.mailErreur ? h('p', { class: 'a-faire-texte' }, `L'e-mail à ${n.email} n'est pas parti.`) : null,
    ],
    actions: [
      h('button', { type: 'button', class: 'primary', onclick: envoyer('renvoyer', `Demande renvoyée à ${n.email}.`) }, 'Renvoyer la demande'),
      h('button', { type: 'button', class: 'secondary', onclick: envoyer('deja', 'Noté : c\'est déjà sa carte.') }, 'C\'est déjà sa carte'),
    ],
    note: n.demandeLe && !n.mailErreur ? `Dernier e-mail le ${jour(n.demandeLe)}.` : null });
}

const majuscule = (x) => (typeof x === 'string' && x ? x.charAt(0).toUpperCase() + x.slice(1) : x);

// La carte « À faire » d'une commande : ce que disait « Prochaine étape » du Parcours, avec son bouton. La tablette qui
// revient a la sienne : le client crée lui-même le QR code dans l'appli, l'admin n'a rien à envoyer (Tanguy, 24/12).
function carteAFaireCommande(c, t, { etape, aRecuperer, recueApres, zoneReception }) {
  const restit = c.restitution || {};
  const reclamer = enReclamation(c) && c.email ? h('a', { class: 'primary', href: `#client/${encodeURIComponent(c.email.toLowerCase())}` }, 'Réclamer l\'argent') : null;
  const pasFinie = departPasFini(c);
  if (pasFinie) {
    return carteAFaire({ urgent: true, titre: 'Finir le départ', texte: `Le colis est noté déposé, mais ${nomTablette(pasFinie)} n'est pas encore sortie du stock.`,
      actions: h('a', { class: 'primary', href: `#tablette/${encodeURIComponent(pasFinie.id)}` }, 'Ouvrir la tablette') });
  }
  // Matériel reçu, mais le prélèvement de ce qui manquait a été refusé (24/12) : rien à récupérer, de l'argent à demander.
  if (restit.statut === 'echec' && restit.recueLe) {
    const noms = { tablette: 'tablette', chargeur: 'chargeur', cable: 'câble', sim: 'carte SIM' };
    const quoi = (restit.manquants || []).map((m) => noms[m] || m).join(', ');
    return carteAFaire({ urgent: true, titre: 'Matériel manquant pas payé',
      texte: `Retour reçu le ${jour(restit.recueLe)}${quoi ? ` sans : ${quoi}` : ''}. Le prélèvement de ${euros(resteDuAuRetour(c))} n'est pas passé\u00a0: contactez le client. Carte changée ou matériel retrouvé\u00a0: «\u00a0Matériel reçu\u00a0».`,
      actions: [reclamer,
        c.telephone ? h('a', { class: reclamer ? 'secondary' : 'primary', href: `tel:${String(c.telephone).replace(/[^\d+]/g, '')}` }, `Appeler le ${telLisible(c.telephone)}`) : null,
        h('div', { class: 'a-faire-deux' },
          c.email ? h('a', { class: 'secondary', href: `mailto:${c.email}` }, 'E-mail') : null,
          c.stripeCustomerId ? h('a', { class: 'secondary', href: `https://dashboard.stripe.com/customers/${encodeURIComponent(c.stripeCustomerId)}`, target: '_blank', rel: 'noopener' }, 'Stripe') : null),
        zoneReception ? h('button', { type: 'button', class: 'secondary', onclick: () => zoneReception.ouvrir(!!restit.mainPropreLe) }, 'Matériel reçu') : null,
      ] });
  }
  if (aRecuperer) {
    const rest = c.restitution || {};
    const r = c.etiquettes && c.etiquettes.retour;
    const recu = h('button', { type: 'button', class: 'primary', onclick: () => zoneReception.ouvrir(false) }, 'Matériel reçu');
    const titre = `La tablette ${t && t.ref ? `${t.ref} ` : ''}revient`;
    const avant = rest.avant && rest.statut === 'attendue' && !c.offerte ? ` avant le ${jour(rest.avant)}` : '';
    const menuMain = ['attendue', 'echec'].includes(rest.statut) ? 'main propre : dans le ⋮.' : null;
    if (recueApres) {
      return carteAFaire({ rien: true, titre, texte: 'Le matériel non rendu a déjà été prélevé. Si la tablette arrive quand même, « Matériel reçu » rembourse le client.', actions: recu });
    }
    if (rest.statut === 'a-recuperer') return carteAFaire({ titre, texte: majuscule(etape && etape[0]), actions: recu });
    if (rest.statut === 'echec') {
      return carteAFaire({ urgent: true, titre: 'Tablette pas rendue', texte: 'Le prélèvement du matériel a échoué. Si elle arrive : « Matériel reçu ».', actions: [reclamer,
        c.telephone ? h('a', { class: 'secondary', href: `tel:${String(c.telephone).replace(/[^\d+]/g, '')}` }, `Appeler le ${telLisible(c.telephone)}`) : null, reclamer ? h('button', { type: 'button', class: 'secondary', onclick: () => zoneReception.ouvrir(false) }, 'Matériel reçu') : recu], note: menuMain && `Étiquette, ${menuMain}` });
    }
    if (rest.mainPropreLe && !(r && r.colis)) {
      return carteAFaire({ titre: 'Récupérer la tablette', texte: `${c.nom || 'Le client'} vous la rend en main propre${avant}. Quand vous l'avez :`, actions: recu,
        note: 'Repasser par Mondial Relay : dans le ⋮.' });
    }
    if (r && r.colis) {
      // Étiquette déjà créée (le plus souvent par le client, dans l'appli) : le serveur en refuserait une 2e.
      const parClient = !!r.qr || (r.par && c.email && String(r.par).toLowerCase() === c.email.toLowerCase());
      const etapeColis = r.livre ? 'arrivé chez Papote' : r.etape ? (ETAPES_COLIS[r.etape] || r.etape) : '';
      const ou = `colis ${!etapeColis || /^étiquette/.test(etapeColis) ? 'pas encore déposé' : etapeColis}`;
      const suivi = r.lienSuivi ? h('a', { href: r.lienSuivi, target: '_blank', rel: 'noopener' }, r.suivi || 'Suivre le colis') : r.suivi;
      return carteAFaire({ rien: !r.livre, titre, texte: [`Étiquette créée ${parClient ? 'par le client' : 'par vous'}${r.le ? ` le ${jour(r.le)}` : ''}, ${ou}`,
        suivi ? ['. Suivi ', suivi] : null, '. Quand elle arrive :'].flat().filter(Boolean), actions: recu,
      note: menuMain && majuscule(menuMain) });
    }
    return carteAFaire({ rien: true, titre, texte: `Le client la renvoie depuis l'appli (QR code Mondial Relay)${avant}. Quand elle arrive :`, actions: recu,
      note: c.offerte ? null : `Étiquette envoyée par vous, ${menuMain || 'dans le ⋮.'}` });
  }
  if (!etape) return null;
  const [texte, action] = etape;
  return carteAFaire({ rien: /^(attendre|rien à faire)/.test(texte), texte: majuscule(texte), actions: action });
}

// Grandes étapes d'une commande, de la commande au retour de la tablette (seulement ce qui s'est passé).
// ---------- Une famille = une fiche (25/12, admin « la plus simple possible ») ----------
// Bloc qui se replie au téléphone : le titre et une ligne de résumé ; le détail au toucher. L'ordinateur montre tout.
// Carte déjà construite (titre h2 en tête) rendue repliable au téléphone, avec son résumé sous le titre.
// Carte repliable qu'on ouvre : son contenu arrive en fondu (balayage fluide), une seule fois, au toucher.
function ouvreEnFondu(carte) {
  carte.classList.remove('vient-ouvrir');
  void carte.offsetWidth;
  carte.classList.add('vient-ouvrir');
  setTimeout(() => carte.classList.remove('vient-ouvrir'), 400);
}
function replierCarte(carte, resume, ouvert = false) {
  const titre = carte && carte.querySelector(':scope > h2');
  if (!titre) return carte;
  carte.classList.add('repliable');
  carte.classList.toggle('ouvert', ouvert);
  const tete = h('button', { type: 'button', class: 'repliable-tete', 'aria-expanded': String(ouvert), onclick: () => {
    const o = carte.classList.toggle('ouvert');
    tete.setAttribute('aria-expanded', String(o));
    if (o) ouvreEnFondu(carte);
  } }, h('span', {}, titre.cloneNode(true), resume ? h('small', {}, resume) : null), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›'));
  titre.replaceWith(tete);
  return carte;
}

function blocFicheReplie(titre, resume, ...lignes) {
  const l = lignes.flat();
  if (!l.length) return null;
  const carte = h('div', { class: 'card repliable' });
  carte.append(h('button', { type: 'button', class: 'repliable-tete', 'aria-expanded': 'false', onclick: (e) => {
    const ouvert = carte.classList.toggle('ouvert');
    e.currentTarget.setAttribute('aria-expanded', String(ouvert));
    if (ouvert) ouvreEnFondu(carte);
  } }, h('span', {}, h('h2', {}, titre), resume ? h('small', {}, resume) : null), h('span', { class: 'fleche', 'aria-hidden': 'true' }, '›')),
  l.every((x) => x && ['DT', 'DD'].includes(x.tagName)) ? h('dl', { class: 'fiche kv' }, l) : h('div', {}, ...l));
  return carte;
}

// Fiche d'une commande « en gros » (Tanguy 29/12) : la tablette en trois grands chiffres, puis une seule liste de
// lignes utiles (client, téléphone, famille, tablette, carte SIM, livraison) ; Redémarrer / Dépanner juste dessous.
function ficheGrosCommande(c, t, relais, liv) {
  const reliee = t && relieeAUneFamille(t);
  const b = (t && t.batterie) || {};
  const enLigne = b.enLigneLe || null;
  const retard = enLigne && Date.now() - enLigne > silenceTolereMs();
  const chiffres = reliee ? [
    { valeur: enLigne ? ilYA(enLigne).replace(/^il y a /, '') : '—', texte: enLigne ? (retard ? 'sans nouvelles de la tablette' : 'depuis le dernier signe de vie') : 'pas encore de nouvelles', rouge: retard },
    { valeur: b.niveau != null ? `${b.niveau} %` : '—', texte: b.enCharge ? 'batterie, en charge' : 'batterie', rouge: b.niveau != null && b.niveau <= 15 && !b.enCharge },
    { valeur: jourCourt(c.creeLe), texte: 'commandée le' },
  ] : [];
  const sim = t && t.simId && donnees.sims.find((x) => x.id === t.simId);
  const famille = c.famille ? `${c.famille}${c.abonnement ? ` (${ABONNEMENTS[c.abonnement] || c.abonnement})` : ''}` : null;
  const lignes = [
    ['Client', c.nom || c.email || '—', c.email ? `#client/${encodeURIComponent(c.email.toLowerCase())}` : null],
    c.telephone ? ['Téléphone', telLisible(c.telephone)] : null,
    c.email && c.nom ? ['E-mail', c.email] : null,
    c.titulaire && c.nom && c.titulaire.trim().toLowerCase() !== c.nom.trim().toLowerCase() ? ['Titulaire de l\'IBAN', c.titulaire] : null,
    famille ? ['Famille', famille, c.fid ? `#clients/familles/${encodeURIComponent(c.fid)}` : null] : null,
    // Remplaçante pas encore partie : « À envoyer », pas l'état « chez le client » de la commande (3e semaine rejouée, 31/12).
    t ? ['Tablette', [t.ref || t.numero || 'tablette', c.remplacement && c.remplacement.aPartir === true && c.remplacement.nouvelle === t.id && !c.remplacement.renvoyeeLe ? 'À envoyer' : donnees.etats[etatTablette(t)]].filter(Boolean).join(', '), `#tablette/${encodeURIComponent(t.id)}`] : null,
    sim ? ['Carte SIM', [sim.numero || `ICCID\u00a0${fin4(sim.iccid)}`, sim.operateur].filter(Boolean).join(', '), `#sim/${encodeURIComponent(sim.id)}`] : t && t.sim ? ['Carte SIM', t.sim] : null,
    ['Livraison', relais ? (liv.nom || 'point relais') : livraisonTexte(c)],
    c.suivi && !(c.preparation && c.preparation.recuLe) ? ['Suivi', c.suivi] : null,
    (() => {
      const r = c.remplacement;
      const v = r && r.statut === 'attente-retour'
        ? (c.motif === 'deces' || (c.restitution && c.restitution.statut && c.restitution.statut !== 'annulee')
          // Arrêt demandé depuis la panne (4e passe, 10/12) : aucune nouvelle tablette ne part (refusé par le serveur).
          ? `tablette en panne attendue en retour (depuis le ${jour(r.le)}) : abonnement arrêté, pas de nouvelle tablette ; à sa réception, « Matériel reçu »`
          : `tablette en panne attendue en retour (depuis le ${jour(r.le)}) : à sa réception, deux choix en haut de la page ; si elle remarche, ⋮ « La tablette remarche »`)
        : r && r.statut === 'reparation' ? `tablette en réparation chez Papote (reçue le ${jour(r.recueLe)})`
        : r && r.annulePar === 'la tablette remarche' ? `panne annulée le ${jour(r.annuleLe)} : la tablette remarchait` : null;
      return v ? ['Remplacement', v] : null;
    })(),
  ].filter(Boolean);
  const agir = (type) => {
    ouvrirTablette(t.id);
    if (!type) return;
    let n = 0;
    // « Dépanner » (regard neuf 31/12) : ouvre le menu de la tablette sur « Dépannage », pas seulement sa fiche.
    if (type === 'depannage') {
      const ouvrir = () => {
        const menu = document.querySelector('#dt-agir-menu > .menu-points > button, #dt-agir-menu button[aria-haspopup]');
        if (!menu || !menu.offsetParent) { if (n++ < 30) setTimeout(ouvrir, 100); return; }
        menu.click();
        setTimeout(() => [...document.querySelectorAll('.menu-points-liste button')].find((b) => /^Dépannage/.test(b.textContent.trim()))?.click(), 60);
      };
      ouvrir();
      return;
    }
    const essai = () => {
      const bouton = document.querySelector(`#dt-agir-menu button[data-ordre="${type}"]:not(:disabled)`);
      if (bouton) bouton.click(); else if (n++ < 30) setTimeout(essai, 100);
    };
    essai();
  };
  return [
    chiffres.length ? h('div', { class: 'fg-chiffres' }, ...chiffres.map((x) => h('div', { class: `fg-chiffre${x.rouge ? ' rouge' : ''}` }, h('b', {}, x.valeur), h('span', {}, x.texte)))) : null,
    h('div', { class: 'fg-lignes' }, ...lignes.map(([k, v, lien]) => h(lien ? 'a' : 'div', { class: 'fg-ligne', href: lien || null },
      h('span', { class: 'fg-libelle' }, k), h('b', { class: classeValeur(v) }, v), lien ? h('span', { class: 'fg-fleche', 'aria-hidden': 'true' }, '›') : null))),
    reliee ? h('div', { class: 'fg-boutons carte-tablette-client no-print' },
      h('button', { type: 'button', class: 'secondary fg-bouton', onclick: () => agir('restart') }, 'Redémarrer la tablette'),
      h('button', { type: 'button', class: 'secondary fg-bouton', onclick: () => agir('depannage') }, 'Dépanner')) : null,
  ];
}

// Échanges avec la famille, du plus récent au plus ancien : ce qui s'est passé (parcours), les appels et relances
// notés, les remarques et demandes du chat. « Joint » / « Pas de réponse » se notent ici après un appel.
// Listes posées sur une fiche (Tanguy 30/12 « la liste est trop longue, il faut un voir plus ») : 3 lignes, puis
// « Voir 5 de plus ».
const LIGNES_FICHE = 3;
const ECHANGES_COURT = LIGNES_FICHE;
// sansBoutons : la carte « À faire » (impayé) a déjà « Appeler » et « E-mail », pas deux fois.
// Appel noté encore annulable, par commande. Un 2e appui pendant l'« Annuler » du premier (« Pas de réponse » puis
// « Joint ») le corrige : une seule relance. Gardé hors de la carte, redessinée à chaque note.
const appelsEnAttente = new Map();
// E-mails de contact@ avec la famille (25/12), gardés 5 minutes : la fiche est redessinée souvent, la boîte lue une fois.
const mailsLus = new Map();
const echangesTousVus = new Map();
const mailsOuverts = new Set();
const coupe = (t) => (t.length > 300 ? `${t.slice(0, 300).trimEnd()}…` : t);
const MAILS_GARDES_MS = 5 * 60e3;
function lireMails(c) {
  const deja = mailsLus.get(c.id);
  if (deja && Date.now() - deja.le < MAILS_GARDES_MS) return deja.promesse;
  const promesse = appeler('gestionEchangesMail', { commande: c.id, action: 'lire' }).then((r) => {
    if (r && r.injoignable) throw new Error('La boîte contact@ ne répond pas.');
    return (r && r.messages) || [];
  });
  mailsLus.set(c.id, { le: Date.now(), promesse });
  promesse.catch(() => mailsLus.delete(c.id));
  return promesse;
}
function carteEchanges(c, { sansBoutons = false } = {}) {
  const prenom = (c.nom || '').split(' ')[0] || 'le client';
  const liste = h('ol', { class: 'echanges' });
  const pied = h('div', {});
  const ecrire = h('div', { class: 'ecrire-mail', hidden: true });
  let remarques = [];
  let mails = null;
  let mailsEnPanne = false;
  let combien = echangesTousVus.get(c.id) || ECHANGES_COURT; // « Voir 5 de plus » tient quand la fiche est redessinée
  // Écrire ou répondre à la famille, de contact@, sans quitter la fiche. Répondre garde la conversation (même fil).
  const ouvrirEcrire = (m = null) => {
    const zone = h('textarea', { rows: 7, 'aria-label': `E-mail à ${prenom}` });
    zone.value = `Bonjour ${prenom},\n\n\n\nBien à vous,\nTanguy, Papote`;
    const envoyer = h('button', { type: 'button', class: 'primary' }, 'Envoyer');
    envoyer.addEventListener('click', async () => {
      const texte = zone.value.trim();
      if (!texte || envoyer.disabled) return;
      envoyer.disabled = true;
      boutonCharge(envoyer, true);
      try {
        const r = await appeler('gestionEchangesMail', { commande: c.id, action: 'repondre', texte,
          ...(m ? { reponseA: m.id, references: m.references || [], sujet: m.sujet } : {}) });
        // Même réponse encore en route (page restée sans réponse, puis renvoyée) : rien n'est dit parti.
        if (r && r.deja === 'en-cours') {
          envoyer.disabled = false;
          boutonCharge(envoyer, false);
          prevenir('Cette réponse est déjà en train de partir. Attendez une minute, puis rouvrez la fiche pour la voir.');
          return;
        }
        const sujet = m ? (/^re\s*:/i.test(m.sujet) ? m.sujet : `Re: ${m.sujet}`) : 'Votre commande Papote';
        mails = [{ id: `local-${Date.now()}`, le: Date.now(), sens: 'envoye', sujet, texte }, ...(mails || [])];
        c.relances = [...(c.relances || []), { le: Date.now(), moyen: 'e-mail', sujet, texte }];
        mailsLus.delete(c.id);
        ecrire.hidden = true;
        ecrire.replaceChildren();
        dessiner();
        annoncer(r && r.deja === 'parti' ? `Cette réponse était déjà partie à ${prenom}` : `E-mail envoyé à ${prenom}`);
        signalerChangement();
      } catch (e) {
        envoyer.disabled = false;
        boutonCharge(envoyer, false);
        prevenir(messageErreur(e), { lien: lienErreur(e) });
      }
    });
    ecrire.replaceChildren(
      h('p', { class: 'small muted' }, m ? `Réponse à « ${m.sujet} », de contact@mapapote.fr` : `À ${c.email}, de contact@mapapote.fr`),
      zone,
      h('div', { class: 'boutons-fiche' }, envoyer,
        h('button', { type: 'button', class: 'secondary', onclick: () => { ecrire.hidden = true; ecrire.replaceChildren(); } }, 'Annuler')));
    ecrire.hidden = false;
    zone.focus();
    zone.setSelectionRange(`Bonjour ${prenom},\n\n`.length, `Bonjour ${prenom},\n\n`.length);
  };
  const dessiner = () => {
    // E-mails : ceux de la boîte quand elle est lue (« Envoyés » compris) ; sinon ceux notés à l'envoi.
    const appels = (c.relances || []).filter((r) => !(mails && r.moyen === 'e-mail')).map((r) => [r.le, r.moyen === 'appel'
      ? `Appel${r.resultat === 'joint' ? ' : joint' : r.resultat === 'sans-reponse' ? ' : pas de réponse' : ''}`
      : r.moyen === 'e-mail' ? `E-mail envoyé${r.sujet ? ` : ${r.sujet}` : ''}` : 'Relance', 'moi']);
    const courriels = (mails || []).map((m) => (m.sens === 'recu'
      ? [m.le, sansCoupure(`« ${mailsOuverts.has(m.id) ? String(m.texte || m.sujet) : coupe(String(m.texte || m.sujet))} »`), 'elle', m.indesirable ? `classé indésirable : vérifier que c'est bien ${prenom}` : `e-mail de ${prenom}`, m]
      : [m.le, `E-mail envoyé : ${m.sujet}`, 'moi', null, m]));
    const parcours = parcoursCommande(c).map(([le, texte, date]) => [Number.isFinite(le) ? le : date, texte, 'auto']);
    const mots = remarques.map((d) => [d.creeLe, sansCoupure(`« ${String(d.message || d.libelle || '').slice(0, 160)} »`), 'elle', d.auteur && d.auteur.prenom
      ? `${d.motif === 'remarque' ? 'remarque' : (d.libelle || 'demande').toLowerCase()} de ${d.auteur.prenom}` : null]);
    const tous = [...appels, ...parcours, ...mots, ...courriels].filter((x) => x[0]).sort((a, b) => b[0] - a[0]);
    const vus = tous.slice(0, combien);
    liste.replaceChildren(...vus.map(([le, texte, qui, sous, m]) => h('li', { class: qui }, texte,
      h('small', {}, [jour(le), sous].filter(Boolean).join(' · '),
        // Un e-mail long se lit en entier avant d'y répondre (relecture admin-8, point 12).
        m && m.sens === 'recu' && !mailsOuverts.has(m.id) && coupe(String(m.texte || '')) !== String(m.texte || '')
          ? [' · ', h('button', { type: 'button', class: 'link', onclick: () => { mailsOuverts.add(m.id); dessiner(); } }, 'Lire la suite')] : null,
        m && m.sens === 'recu' ? [' · ', h('button', { type: 'button', class: 'link', onclick: () => ouvrirEcrire(m) }, 'Répondre')] : null))));
    if (mailsEnPanne) liste.append(h('li', { class: 'auto muted small' }, 'E-mails de contact@ pas lus pour l\'instant (boîte injoignable).'));
    pied.replaceChildren(...[tous.length > vus.length ? h('button', { type: 'button', class: 'link', onclick: () => { combien = vus.length + PAR_PAGE; echangesTousVus.set(c.id, combien); dessiner(); } },
      `Voir ${Math.min(PAR_PAGE, tous.length - vus.length)} de plus`) : null].filter(Boolean));
  };
  // Noté tout de suite à l'écran (la carte « À faire » aussi), écrit au serveur après le délai d'« Annuler » :
  // un appui de trop ne compte pas comme une relance. Page quittée avant : écrit aussitôt.
  const noter = (resultat) => {
    // Les données ont pu être relues depuis le dessin de la carte (e-mail envoyé…) : la commande à jour.
    c = donnees.commandes.find((x) => x.id === c.id) || c;
    const precedent = appelsEnAttente.get(c.id);
    if (precedent) precedent();
    const note = { le: Date.now(), moyen: 'appel', resultat };
    c.relances = [...(c.relances || []), note];
    let fait = false;
    const ecrire = () => {
      if (fait) return;
      fait = true;
      clearTimeout(minuterie);
      removeEventListener('pagehide', ecrire);
      appeler('gestionCommande', { commande: c.id, action: 'relance', moyen: 'appel', resultat })
        .then(() => signalerChangement())
        .catch((e) => { c.relances = (c.relances || []).filter((x) => x !== note); redessiner(); prevenir(messageErreur(e), { lien: lienErreur(e) }); });
    };
    const retirer = () => {
      if (fait) return false;
      fait = true;
      clearTimeout(minuterie);
      removeEventListener('pagehide', ecrire);
      c.relances = (c.relances || []).filter((x) => x !== note);
      if (appelsEnAttente.get(c.id) === retirer) appelsEnAttente.delete(c.id);
      return true;
    };
    const minuterie = setTimeout(() => { if (appelsEnAttente.get(c.id) === retirer) appelsEnAttente.delete(c.id); ecrire(); }, DUREE_ANNULER);
    addEventListener('pagehide', ecrire);
    appelsEnAttente.set(c.id, retirer);
    redessiner();
    proposerAnnuler(() => {
      if (!retirer()) return false;
      redessiner();
    }, resultat === 'joint' ? 'Appel noté : joint' : 'Appel noté : pas de réponse');
  };
  // Toute la fiche (carte « À faire » : « Relancé N fois ») suit la note, pas seulement Échanges.
  const redessiner = () => { commandeAffichee = null; afficherTout(); };
  dessiner();
  if (c.fid) {
    appeler('gestionDeclarations', { action: 'lister' }).then((r) => {
      remarques = ((r && r.declarations) || []).filter((d) => d.fid === c.fid);
      if (remarques.length) dessiner();
    }).catch(() => {});
  }
  if (c.email) {
    lireMails(c).then((l) => { mails = l; dessiner(); }).catch(() => { mailsEnPanne = true; dessiner(); });
  }
  const tel = c.telephone ? String(c.telephone).replace(/[^\d+]/g, '') : null;
  return h('div', { class: 'card carte-echanges' }, h('h2', {}, 'Échanges'), liste, pied, ecrire,
    h('div', { class: 'boutons-fiche' },
      tel && !sansBoutons ? h('a', { class: 'primary', href: `tel:${tel}` }, `Appeler ${prenom}`) : null,
      c.email ? h('button', { type: 'button', class: 'secondary', onclick: () => ouvrirEcrire() }, `Écrire à ${prenom}`) : null),
    h('p', { class: 'noter-appel' }, 'Après un appel : ',
      h('button', { type: 'button', class: 'link', onclick: () => noter('joint') }, 'Joint'), ' · ',
      h('button', { type: 'button', class: 'link', onclick: () => noter('sans-reponse') }, 'Pas de réponse')));
}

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
  if (c.restitution) etapes.push([null, `${retourTexte(c.restitution)}${c.restitution.avant && c.restitution.statut === 'attendue' ? `, à rendre avant le ${jour(c.restitution.avant)}` : ''}`]);
  if (c.remboursement) etapes.push([null, `${euros(c.remboursement.montant)} ${REMBOURSEMENTS[c.remboursement.statut] || c.remboursement.statut}`]);
  // Étapes sans date (jumelage, remboursement) à la suite des autres.
  return etapes.filter(([, texte]) => texte).sort((a, b) => (a[0] || Infinity) - (b[0] || Infinity));
}

// ---------- Stock bas (Tanguy, 21/12) ----------

// Mêmes règles et mêmes textes que le récap (functions/gestion.js, aFaire et stockBasTexte) : tablettes libres une
// fois les commandes à envoyer servies, cartes SIM en stock reliées à aucune tablette, au seuil réglé ou en dessous.
function stockBasTexte(quoi, n) {
  if (quoi === 'tablette') return n ? `Stock bas : il reste ${n} tablette${n > 1 ? 's' : ''} libre${n > 1 ? 's' : ''}, à commander` : "Stock bas : plus aucune tablette d'avance (celles en stock sont déjà promises aux commandes), à commander";
  return n ? `Stock bas : il reste ${n} carte${n > 1 ? 's' : ''} SIM en stock, à commander` : 'Stock bas : plus aucune carte SIM en stock, à commander';
}
function stockBas() {
  const r = donnees.reglages || {};
  const aEnvoyer = donnees.commandes.filter((c) => etatCommande(c) === 'a-envoyer').length;
  const tablettes = tablettesPretes().length - aEnvoyer;
  // Cartes libres : neuves, et déjà payées dans aucune tablette (elles resservent d'abord, Tanguy 31/12).
  const sims = (donnees.sims || []).filter((l) => ['stock', 'active'].includes(l.statut) && !l.tablette).length;
  return {
    tablette: r.seuilTablettes > 0 && tablettes >= 0 && tablettes <= r.seuilTablettes ? stockBasTexte('tablette', tablettes) : null,
    sim: r.seuilSim > 0 && sims <= r.seuilSim ? stockBasTexte('sim', sims) : null,
  };
}
// Bandeau : « Stock bas » en gras, la suite en texte normal (une alerte = une ligne en gras puis du texte noir).
const bandeauStockBas = (texte, lien) => (texte ? [h('strong', {}, 'Stock bas'), ` : ${texte.replace(/^Stock bas : /, '')}. `, racheter(lien)].filter(Boolean) : []);

// Racheter en un clic (Tanguy, 28/12) : la page du vendeur, celle où est le bouton d'achat, s'ouvre dans un nouvel onglet.
// L'adresse se colle une fois : sur la fiche de l'article, ou sous la liste pour les tablettes et les cartes SIM.
const racheter = (lien, classe = 'racheter') => (/^https:\/\//.test(lien || '')
  ? h('a', { href: lien, target: '_blank', rel: 'noopener noreferrer', class: `${classe} no-print`, title: 'Ouvrir la page du vendeur', onclick: (e) => e.stopPropagation() }, 'Racheter ↗') : null);
// « Partager » d'une appli (Amazon, Temu…) colle une phrase avec l'adresse dedans : on garde l'adresse seule.
function adresseAchat(v) {
  const t = String(v).trim();
  if (!t) return '';
  const trouvee = (t.match(/https:\/\/[^\s<>"]+/) || [])[0] || (/^(www\.)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? `https://${t}` : '');
  if (!trouvee) throw new Error('Collez l\'adresse de la page du vendeur, celle qui commence par https://');
  if (trouvee.length > 2000) throw new Error('Cette adresse est trop longue. Utilisez « Partager » ou « Copier le lien » sur la page du vendeur.');
  return trouvee;
}
const vendeurDuLien = (lien) => { try { return new URL(lien).hostname.replace(/^www\./, ''); } catch { return lien; } };
// avecBouton : « Racheter » à côté du vendeur (tablettes et cartes SIM, sous la liste ; un article a le sien en haut de sa fiche).
const lignePageAchat = (lien, enregistrer, avecBouton = false) => ligneModifiable('Page d\'achat', !lien ? null
  : avecBouton ? h('span', { class: 'vendeur-racheter' }, vendeurDuLien(lien), racheter(lien)) : vendeurDuLien(lien), {
  valeur: lien || '', long: true, vide: 'lien à ajouter', aide: 'Collez ici le lien de l\'article chez le vendeur', convertir: adresseAchat, enregistrer,
});
// Sous la liste (tablettes ou cartes SIM), en gros (30/12) : l'alerte de stock bas et la page du vendeur en lignes,
// « Modifier » dessous (« Racheter » est dans l'alerte de stock bas, en haut). 0 = pas d'alerte.
function afficherSeuil(zone, cle, un, plusieurs, cleLien) {
  const n = (donnees.reglages || {})[cle];
  zone.hidden = n == null; // serveur pas encore à jour : pas de ligne
  if (n == null) return;
  const lien = (donnees.reglages || {})[cleLien];
  // Redessinée à chaque filtre de la liste : refaite seulement si elle change (balayage --fluide, 01/01 : elle surgissait).
  const vu = JSON.stringify([n, lien]);
  if (zone.dataset.vu === vu && zone.childElementCount) return;
  zone.dataset.vu = vu;
  const champs = [
    ligneModifiable('Alerte quand il en reste', null, {
      valeur: n, mode: 'numeric', suffixe: plusieurs, aide: '0 = pas d\'alerte',
      convertir: (v) => nombreSaisi(v, { entier: true, max: 100 }),
      enregistrer: (v) => sauverReglages({ [cle]: v }, v ? 'Alerte enregistrée' : 'Alerte retirée'),
    }),
    ...(lien == null ? [] : [lignePageAchat(lien, (v) => sauverReglages({ [cleLien]: v }, v ? 'Lien enregistré' : 'Lien retiré'))]),
  ];
  zone.replaceChildren(
    grossesLignes([
      ['Alerte de stock bas', n > 0 ? `à ${n} ${n > 1 ? plusieurs : un}` : h('span', { class: 'muted' }, 'aucune')],
      lien == null ? null : ['Page d\'achat', lien ? vendeurDuLien(lien) : h('span', { class: 'muted' }, 'lien à ajouter')],
    ]),
    h('div', { class: 'fg-boutons no-print' },
      h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-seuil': cle, onclick: () => modifierCarte('Stock bas et page d\'achat', champs.map((c) => c[1])) }, 'Modifier')),
  );
}

// ---------- Stock ----------

// Regroupements du filtre de la liste des tablettes (les chiffres du haut) : [libellé, états, condition].
const GROUPES_STOCK = {
  // Ni dans une famille, ni d'essai, ni hors critères pas gardée (installation par QR) : pas libre pour un client.
  'g:disponibles': ['En stock, libres', DISPONIBLES, (t) => !t.commande && !t.fid && t.essai !== true && !t.horsCriteres],
  'g:reservees': ['Réservées pour un envoi', DISPONIBLES, (t) => !!t.commande],
  'g:famille': ['Dans une famille, pas à vendre', DISPONIBLES, dansUneFamille],
  'g:chez': ['Chez les clients', ['envoyee', 'chez-client', 'en-retour']],
  'g:verifier': ['À vérifier ou réparer', ['revenue', 'a-reparer']],
  'g:sorties': ['Perdues ou hors service', ['perdue', 'hors-service']],
};
const dansGroupe = (g, t) => g[1].includes(t.affiche) && (!g[2] || g[2](t));

function afficherStock() {
  const stock = donnees.stock.map((t) => ({ ...t, affiche: etatTablette(t) }));
  const compte = (etats) => stock.filter((t) => etats.includes(t.affiche)).length;
  const aEnvoyer = donnees.commandes.filter((c) => etatCommande(c) === 'a-envoyer').length;
  const dispo = tablettesPretes().length;
  const nGroupe = (cle) => stock.filter((t) => dansGroupe(GROUPES_STOCK[cle], t)).length;
  const filtre = $('filtre-stock').value;
  // Filtres en pastilles : chacun montre ses tablettes, avec leur nombre.
  filtresPastilles($('filtres-stock'), [
    { valeur: '', libelle: 'Toutes', n: stock.length },
    { valeur: 'g:disponibles', libelle: 'En stock', n: nGroupe('g:disponibles') },
    { valeur: 'g:reservees', libelle: 'Réservées', n: nGroupe('g:reservees') },
    { valeur: 'g:chez', libelle: 'Chez les clients', n: nGroupe('g:chez') },
    { valeur: 'g:verifier', libelle: 'À vérifier', n: nGroupe('g:verifier') },
    { valeur: 'commandee', libelle: 'Commandées', n: compte(['commandee']) },
    { valeur: 'g:famille', libelle: 'Dans une famille', n: nGroupe('g:famille') },
    { valeur: 'g:sorties', libelle: 'Perdues ou HS', n: nGroupe('g:sorties') },
  ], filtre, (v) => { $('filtre-stock').value = v; afficherStock(); });
  const valeurChez = stock.filter((t) => dansGroupe(GROUPES_STOCK['g:chez'], t)).reduce((x, t) => x + (t.prixAchat || 0), 0);
  const valeurLibres = stock.filter((t) => dansGroupe(GROUPES_STOCK['g:disponibles'], t)).reduce((x, t) => x + (t.prixAchat || 0), 0);
  $('kpi-stock-suite').textContent = !stock.length ? '' : [
    valeurLibres ? `Tablettes en stock : ${euros(valeurLibres)}` : null,
    valeurChez ? `tablettes chez les clients : ${euros(valeurChez)}` : null,
    donnees.aVendre == null ? null : donnees.aVendre
      ? `le site peut encore en vendre ${donnees.aVendre}`
      : 'le site n\'a plus rien à vendre (il propose « Être prévenu »)',
  ].filter(Boolean).join(' · ').replace(/^./, (c) => c.toUpperCase());
  const manque = aEnvoyer - dispo;
  const bas = stockBas();
  $('alerte-stock').hidden = manque <= 0;
  $('alerte-stock').textContent = manque > 0
    ? `Il manque ${pluriel(manque, 'tablette')} pour envoyer toutes les commandes.` : '';
  // Stock bas (21/12) : dans l'onglet Tablettes seulement, et pas en plus du « il manque ».
  $('alerte-stock-bas').hidden = manque > 0 || !bas.tablette;
  $('alerte-stock-bas').replaceChildren(...bandeauStockBas(bas.tablette, donnees.reglages.lienTablette));
  afficherSeuil($('seuil-stock'), 'seuilTablettes', 'tablette libre', 'tablettes libres', 'lienTablette');

  const parId = new Map(donnees.commandes.map((c) => [c.id, c]));
  $('x-stock').parentElement.hidden = !stock.length;
  // Une ligne par tablette : son nom, son état, le client, la carte SIM, une seule chose à savoir. Le reste est
  // dans sa page (achat, pièces, prix, date).
  remplirTable($('t-stock'), [
    { titre: 'Tablette' }, { titre: 'État' }, { titre: 'Client', classe: 'pc' }, { titre: 'SIM', classe: 'pc' },
    { titre: 'À savoir', classe: 'pc' },
  ], stock.filter((t) => !filtre || (GROUPES_STOCK[filtre] ? dansGroupe(GROUPES_STOCK[filtre], t) : t.affiche === filtre))
    .sort((a, b) => enHaut(a.id) - enHaut(b.id) || String(a.ref || '~').localeCompare(String(b.ref || '~'), 'fr', { numeric: true }))
    .map((t) => {
      const c = parId.get(t.commande);
      const client = c ? c.nom || c.email || codeCommande(c.code) : DISPONIBLES.includes(t.etat) && dansUneFamille(t) ? nomFamille(t.fid) : '';
      const alertes = [alerteJumelage(t), t.usure, ...badgesInstallation(t).filter((b) => b.classList.contains('ko')).map((b) => b.textContent)].filter(Boolean);
      const aSavoir = alertes.length ? h('span', { class: 'texte-ko' }, alertes.join(' · '))
        : t.essai === true ? h('span', { class: 'muted' }, 'tablette d\'essai')
          : DISPONIBLES.includes(t.etat) && dansUneFamille(t) ? h('span', { class: 'muted' }, 'pas à vendre')
          : tabletteLibre(t) && t.enVente === false ? h('span', { class: 'muted' }, 'pas en vente')
          : t.modele && !/tab 60 pro/i.test(t.modele) ? h('span', { class: 'muted' }, t.modele) : '';
      return {
        onclick: () => ouvrirTablette(t.id),
        classe: montre(t.id) ? 'a-voir' : null,
        cellules: [
          nomEtDetail(t.ref || t.numero || t.serieAndroid || 'Tablette', client || (t.ref ? t.numero : null), alertes.length ? h('span', { class: 'texte-ko' }, alertes[0]) : (t.essai === true || (tabletteLibre(t) && t.enVente === false)) ? aSavoir.textContent : null),
          badge(donnees.etats[t.affiche] || t.affiche, classeEtat(t.affiche)),
          client || h('span', { class: 'muted' }, '—'),
          t.sim || h('span', { class: 'muted' }, '—'),
          aSavoir,
        ],
      };
    }), { vide: 'Aucune tablette ici.', aucun: stock.length ? null : ['Aucune tablette pour l\'instant.', 'Touchez « + Ajouter » pour noter la première.'] });
}
$('filtre-stock').addEventListener('change', afficherStock);

// ---------- Lignes SIM ----------

const ETATS_SANS_CLIENT = ['commandee', 'en-stock', 'revenue', 'a-reparer', 'perdue', 'hors-service'];
const coutSim = (t) => (t.simCout != null ? t.simCout : donnees.reglages.forfaitSim);

// Même règle que simAResilier (functions/gestion.js) : ligne active (payée), tablette sans client depuis 30 jours.
// Une carte pas encore activée ne coûte rien : pas d'alerte.
function lignesSim() {
  if (!donnees) return [];
  const parId = new Map(donnees.commandes.map((c) => [c.id, c]));
  const lignes = new Map(donnees.sims.map((l) => [l.id, l]));
  return donnees.stock.filter((t) => t.sim).map((t) => {
    const c = parId.get(t.commande);
    const ligne = lignes.get(t.simId);
    const finie = c && ((c.restitution && ['rendue', 'facturee'].includes(c.restitution.statut))
      || ['resilie', 'canceled'].includes(c.abonnement));
    const depuis = Math.max(0, ...(t.historique || []).map((x) => x.le || 0));
    // Arrêt noté, tablette encore chez le client (retour attendu) : rien à dire tant qu'elle n'est pas revenue.
    const attendue = c && c.restitution && c.restitution.statut === 'attendue' && !ETATS_SANS_CLIENT.includes(t.etat);
    const aResilier = !attendue && (!ligne || ligne.statut === 'active') && (ETATS_SANS_CLIENT.includes(t.etat) || !!finie)
      && (!depuis || Date.now() - depuis > 30 * 864e5);
    return { t, c, aResilier };
  });
}

// Registre des cartes SIM : mêmes règles qu'alertesSim et coutLigne (functions/gestion.js).
const JOUR_MS = 864e5;
function coutLigne(l) {
  if (l.finPromo && l.finPromo < Date.now() && l.prixApres != null) return l.prixApres;
  return l.prix != null ? l.prix : null;
}
function alertesSim(l) {
  if (l.statut === 'resiliee') return [];
  const liste = [];
  const jours = (t) => Math.ceil((t - Date.now()) / JOUR_MS);
  if (l.finPromo) {
    const j = jours(l.finPromo);
    if (j < 0 && l.prixApres != null && l.prixApres !== l.prix) liste.push('promo terminée');
    else if (j >= 0 && j <= 30) liste.push(`promo finie dans ${j}\u00a0j`);
  }
  if (l.statut === 'stock' && l.activerAvant) {
    const j = jours(l.activerAvant);
    if (j < 0) liste.push('date limite d\'activation dépassée');
    else if (j <= 45) liste.push(`à activer dans les ${j}\u00a0j`);
  }
  const m = /^(\d{4})-(\d{2})$/.exec(l.cbExp || '');
  if (m) {
    const j = jours(Date.UTC(Number(m[1]), Number(m[2]), 0, 23));
    const carte = `carte bancaire${l.cb ? ` ${l.cb}` : ''}`;
    if (j < 0) liste.push(`${carte} expirée`);
    else if (j <= 60) liste.push(`${carte} expire dans ${j}\u00a0j`);
  }
  if (l.statut === 'suspendue') {
    // Tablette perdue pas encore verrouillée : sans sa carte SIM, l'ordre ne lui arriverait jamais (30 jours au plus).
    const attend = l.attendVerrou && Date.now() - l.attendVerrou.le < 30 * 86_400_000;
    liste.push(attend ? 'pas encore à arrêter : sa tablette perdue n\'est pas verrouillée' : 'suspendue : à résilier ou réactiver');
  }
  return liste;
}
// Forfait d'une ligne : toutes nos cartes se renouvellent seules le même jour chaque mois (Tanguy 31/12 : « il n'y aura
// plus de sim sans rechargement automatique »). Plus de « pass » rechargé à la main : aucun en service ni en stock.
function jourDuForfait(l) {
  const n = l && l.jourRenouvellement;
  if (Number.isInteger(n) && n >= 1 && n <= 31) return n;
  const repere = l && (l.activation || l.prochaineRecharge || l.derniereRecharge);
  return repere ? new Date(repere).getDate() : null;
}
// Prochain renouvellement (minuit), le dernier jour du mois quand le jour n'existe pas (le 31 → le 30).
function prochainRenouvellement(l, maintenant = Date.now()) {
  const jour = jourDuForfait(l);
  if (!jour) return null;
  const auj = new Date(maintenant);
  const le = (a, m) => new Date(a, m, Math.min(jour, new Date(a, m + 1, 0).getDate())).getTime();
  const t = le(auj.getFullYear(), auj.getMonth());
  return t <= new Date(auj.getFullYear(), auj.getMonth(), auj.getDate()).getTime() ? le(auj.getFullYear(), auj.getMonth() + 1) : t;
}
const dansJ = (j) => (j > 1 ? `dans ${j} jours` : j === 1 ? 'demain' : j === 0 ? 'aujourd\'hui' : `il y a ${-j} j`);
const STATUT_CLASSE = { commandee: 'neutre etat-commandee', active: 'ok etat-active', stock: 'info etat-en-stock', suspendue: 'ko etat-suspendue', resiliee: 'neutre etat-resiliee' };
const fin4 = (iccid) => (iccid ? `…${String(iccid).slice(-4)}` : '');
// Les 4 derniers chiffres gravés sur la carte : ce qui la fait reconnaître dans la main (Tanguy 31/12).
const grave = (l) => (l && l.iccid ? `gravée ${fin4(l.iccid)}` : null);

function afficherSim() {
  const aResilier = new Set(lignesSim().filter((x) => x.aResilier).map((x) => x.t.id));
  const parTablette = new Map(donnees.stock.map((t) => [t.id, t]));
  const parCommande = new Map(donnees.commandes.map((c) => [c.id, c]));
  const filtre = $('filtre-sim').value;
  const nStatut = (st) => donnees.sims.filter((l) => l.statut === st).length;
  filtresPastilles($('filtres-sim'), [
    { valeur: '', libelle: 'En cours', n: donnees.sims.filter((l) => l.statut !== 'resiliee').length },
    ...Object.entries(donnees.statutsSim).map(([k, v]) => ({ valeur: k, libelle: v, n: nStatut(k) })),
  ], filtre, (v) => { $('filtre-sim').value = v; afficherSim(); });
  const ordre = { active: 0, suspendue: 1, stock: 2, commandee: 3, resiliee: 4 };
  const lignes = donnees.sims.filter((l) => (filtre ? l.statut === filtre : l.statut !== 'resiliee'))
    .map((l) => {
      const t = l.tablette && parTablette.get(l.tablette);
      const alertes = alertesSim(l);
      if (t && aResilier.has(t.id) && l.statut === 'active') alertes.unshift('tablette plus chez un client : à réutiliser, sinon à résilier');
      return { l, t, c: t && parCommande.get(t.commande), alertes };
    })
    .sort((a, b) => enHaut(a.l.id) - enHaut(b.l.id) || b.alertes.length - a.alertes.length || (ordre[a.l.statut] ?? 9) - (ordre[b.l.statut] ?? 9));
  // Anciennes lignes saisies directement sur la fiche d'une tablette, avant le registre.
  const anciennes = donnees.stock.filter((t) => t.sim && !t.simId);
  const actives = donnees.sims.filter((l) => l.statut === 'active');
  const total = actives.reduce((s, l) => s + (coutLigne(l) || 0), 0) + anciennes.reduce((s, t) => s + coutSim(t), 0);
  const n = actives.length + anciennes.length;
  const aucuneSim = !donnees.sims.length && !anciennes.length;
  $('sim-resume').hidden = aucuneSim;
  const bas = stockBas();
  $('alerte-sim').hidden = !bas.sim;
  $('alerte-sim').replaceChildren(...bandeauStockBas(bas.sim, donnees.reglages.lienSim));
  afficherSeuil($('seuil-sim'), 'seuilSim', 'carte SIM en stock', 'cartes SIM en stock', 'lienSim');
  $('sim-resume').textContent = `${n} ligne${n > 1 ? 's actives' : ' active'}, ${euros(total)} par mois · `
    + `${pluriel(donnees.sims.filter((l) => l.statut === 'stock').length, 'carte')} en stock`;
  const nomTab = (t) => (t ? t.ref || t.numero || t.modele || 'tablette' : '');
  remplirTable($('t-sim'), [
    { titre: 'Ligne' }, { titre: 'Statut' }, { titre: 'Opérateur', classe: 'pc' }, { titre: 'Tablette', classe: 'pc' },
    { titre: 'Par mois', n: 1, classe: 'pc' }, { titre: 'À regarder', classe: 'pc' },
  ], [
    ...lignes.map(({ l, t, c, alertes }) => ({
      onclick: () => ouvrirSim(l.id),
      classe: montre(l.id) ? 'a-voir' : null,
      cellules: [
        nomEtDetail(l.numero || `ICCID\u00a0${fin4(l.iccid)}` || 'Carte SIM', [l.operateur, l.numero ? grave(l) : null].filter(Boolean).join(', '), t ? `dans ${nomTab(t)}` : null, c ? c.nom || c.email : null,
          alertes.length ? h('span', { class: 'texte-ko' }, alertes[0]) : null),
        badge(l.statut === 'stock' ? 'À activer' : donnees.statutsSim[l.statut] || l.statut, STATUT_CLASSE[l.statut]),
        l.operateur || '', t ? nomTab(t) : h('span', { class: 'muted' }, '—'), euros(coutLigne(l)),
        alertes.length ? h('span', { class: 'texte-ko' }, alertes.join(' · ')) : ''],
    })),
    ...anciennes.map((t) => ({
      onclick: () => ouvrirTablette(t.id),
      cellules: [nomEtDetail(t.sim, t.simOperateur, `dans ${nomTab(t)}`), badge('Active', 'ok'), t.simOperateur || '', nomTab(t), euros(coutSim(t)),
        aResilier.has(t.id) ? h('span', { class: 'texte-ko' }, 'à réutiliser, sinon à résilier') : h('span', { class: 'muted' }, 'fiche à compléter')],
    })),
  ], { vide: 'Aucune carte SIM ici.', aucun: aucuneSim ? ['Aucune carte SIM pour l\'instant.', 'Touchez « + Ajouter » pour noter la première.'] : null });
}
$('filtre-sim').addEventListener('change', afficherSim);

let simOuverte = null;
const dateChamp = (ms) => (ms ? new Date(ms).toLocaleDateString('sv-SE') : '');
// Carte existante : sa page ; nouvelle carte : la page « nouvelle », directement en saisie.
let simEdition = null; // id de la carte dont le formulaire est ouvert dans la page, ou 'nouvelle'
function ouvrirSim(id) {
  if (id) location.hash = `#sim/${encodeURIComponent(id)}`;
  else modifierSim(null);
}

// Page d'une carte SIM : ce qu'on sait d'elle en lecture, la tablette et le client où elle est.
// Historique des changements (historique.js) : états et statuts dits comme sur les fiches, fiches liées par leur nom.
function traduireHistorique(champ, v) {
  if (champ === 'etat' && donnees.etats[v]) return donnees.etats[v];
  if (champ === 'statut' && donnees.statutsSim[v]) return donnees.statutsSim[v];
  if (champ === 'categorie' && donnees.categories[v]) return donnees.categories[v];
  if (['tablette', 'stock'].includes(champ)) { const t = donnees.stock.find((x) => x.id === v); if (t) return [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'une tablette'; }
  if (champ === 'simId') { const l = donnees.sims.find((x) => x.id === v); if (l) return l.numero || (l.iccid ? `ICCID\u00a0${fin4(l.iccid)}` : 'une carte SIM'); }
  if (champ === 'commande') { const c = donnees.commandes.find((x) => x.id === v); if (c) return `commande ${codeCommande(c.code)}`; }
  if (champ === 'service' && v) return v === 'aucun' ? 'aucun service' : nomService(v);
  if (champ === 'paiement' && (donnees.paiementsService || {})[v]) return donnees.paiementsService[v];
  if (champ === 'depense') { const d = donnees.depenses.find((x) => x.id === v); if (d) return d.libelle || d.fournisseur || 'un achat'; }
  return null;
}

// Champs d'une carte SIM qui changent ce que vit le client (ligne, forfait, tablette où elle est).
const CHAMPS_SIM_CLIENT = new Set(['tablette', 'operateur', 'numero', 'iccid', 'go', 'jourRenouvellement', 'prochaineRecharge', 'dureeForfait', 'renouvellementAuto', 'statut']);
function remplirPageSim(id) {
  const zone = $('dsi-corps');
  // Saisie en cours dans la page : ne pas l'effacer à la relecture des données.
  if ((simEdition === id && zone.contains($('f-sim'))) || (zone.dataset.id === id && saisieEnCours(zone))) return;
  zone.dataset.id = id;
  if (id === 'nouvelle') {
    if (simEdition !== 'nouvelle') { modifierSim(null); return; }
    document.title = 'Papote Admin · Nouvelle carte SIM';
    zone.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Nouvelle carte SIM'), $('f-sim')));
    $('f-sim').operateur.focus();
    return;
  }
  const l = donnees.sims.find((x) => x.id === id);
  if (!l) {
    zone.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Carte SIM introuvable (supprimée ?).')));
    return;
  }
  const titre = `Carte SIM ${l.numero || fin4(l.iccid) || ''}`.trim();
  document.title = `Papote Admin · ${titre}`;
  const t = l.tablette && donnees.stock.find((x) => x.id === l.tablette);
  const c = t && t.commande && donnees.commandes.find((x) => x.id === t.commande);
  const cout = coutLigne(l);
  // Ce que la tablette remonte de sa carte (réseau, data), seulement s'il y a quelque chose.
  const vue = c && c.fid ? simVue(c.fid) : null;
  const alertes = [...alertesSim(l), ...(vue ? vue.alertes : [])];
  // Actions selon l'état de la ligne ; chaque information se modifie seule avec son crayon.
  // Ce que l'action change, remis comme avant par « Annuler » (sauf la résiliation : une ligne résiliée ne revient pas).
  const changer = (champs, question, fait, bouton = {}) => async () => {
    if (question && !await demander(question, { oui: 'Confirmer', ...bouton })) return;
    retirerAnnuler();
    const avant = Object.fromEntries(Object.keys(champs).map((k) => [k, l[k] ?? null]));
    // Une ligne activée ne repasse pas « en stock », une ligne résiliée ne revient pas : pas d'« Annuler » pour elles.
    if (await modifierChampsSim(l.id, champs, fait, 'Enregistrement…') && champs.statut !== 'resiliee' && !['stock', 'commandee'].includes(avant.statut)) {
      proposerAnnuler(() => modifierChampsSim(l.id, avant, 'Changement annulé', 'Retour en arrière…'));
    }
  };
  const actions = [
    l.statut === 'commandee' ? { libelle: 'Je l\'ai reçue…', faire: () => { location.hash = '#colis/recu'; } } : null,
    ['commandee', 'stock'].includes(l.statut) ? { libelle: 'Activer la ligne', faire: changer({ statut: 'active', ...(l.activation ? {} : { activation: Date.now() }) }, 'La ligne est activée chez l\'opérateur ?\n\nElle passe « Active », activée aujourd\'hui.', undefined, { oui: 'Activer la ligne' }) } : null,
    l.statut === 'suspendue' ? { libelle: 'Réactiver la ligne', faire: changer({ statut: 'active' }, 'La ligne est réactivée chez l\'opérateur ?\n\nElle repasse « Active ».', undefined, { oui: 'Réactiver la ligne' }) } : null,
    l.statut === 'active' ? { libelle: 'Suspendre la ligne', faire: changer({ statut: 'suspendue' }, 'La ligne est suspendue chez l\'opérateur ?\n\nElle passe « Suspendue ».', undefined, { oui: 'Suspendre la ligne' }) } : null,
    l.tablette ? { libelle: 'Retirer de la tablette', faire: changer({ tablette: null }, 'Retirer cette carte de sa tablette ?\n\nLa tablette n\'aura plus de carte SIM notée.', undefined, { oui: 'Retirer la carte' }) } : null,
    ['active', 'suspendue', 'stock', 'commandee'].includes(l.statut) ? { libelle: 'Résilier la ligne', danger: true, faire: changer({ statut: 'resiliee' }, 'La ligne est résiliée chez l\'opérateur ?\n\nElle sort de sa tablette. **Une ligne résiliée ne revient pas.**', undefined, { oui: 'Résilier la ligne', danger: true }) } : null,
    ['commandee', 'stock'].includes(l.statut) ? { libelle: 'Supprimer la carte', danger: true, faire: () => supprimerSim(l.id) } : null,
  ];
  // Le numéro ne se coupe jamais en deux lignes (« 07 45 12 34 » puis « 56 »).
  const tete = h('div', { class: 'tete-fiche seul-menu' }, h('h2', { 'aria-label': titre }, h('span', { class: 'insecable' }, l.numero || `Carte SIM …${fin4(l.iccid) || ''}`)),
    h('div', { class: 'tete-actions no-print' }, menuPoints(actions, `Actions pour ${titre}`)));
  // Carte chez un client (dans une tablette d'une commande) : ce qui change la ligne ou sa tablette demande un
  // « Changer » (Tanguy 09/12). Le prix, l'achat et les notes restent en un geste ; tout se défait par « Annuler ».
  const client = c ? c.nom || c.email || 'un client' : null;
  const confirmerSim = (libelle, champ) => (client && CHAMPS_SIM_CLIENT.has(champ)
    ? `Changer « ${libelle} » ?\n\nCette carte est dans la tablette ${t.ref || ''} de ${client}.`.replace('tablette  de', 'tablette de') : null);
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { confirmer: confirmerSim(libelle, champ), ...opts,
    enregistrer: (v) => modifierChampsSim(l.id, { [champ]: v }) });
  const facultatives = [
    [l.finPromo, modif('Fin de la promo', l.finPromo ? jour(l.finPromo) : null, 'finPromo', { valeur: dateChamp(l.finPromo), type: 'date', convertir: (v) => (v ? dateSaisie(v) : null) })],
    [l.client, modif('Identifiant client', l.client, 'client', { valeur: l.client })],
    [l.cb, modif('Carte bancaire', l.cb ? `…${l.cb}` : null, 'cb', { valeur: l.cb, mode: 'numeric', aide: '4 derniers chiffres' })],
    [l.cbExp, modif('Expiration de la carte', l.cbExp, 'cbExp', { valeur: l.cbExp, type: 'month' })],
    [l.note, modif('Note', l.note, 'note', { valeur: l.note, long: true })],
  ];
  // Ce qui compte d'abord : la data utilisée (un seul compteur, celui de la tablette depuis le dernier renouvellement),
  // le prochain renouvellement, le réseau, le hors-forfait.
  const go = l.go != null ? l.go : 1;
  const conso = vue ? consoForfait(vue.sim, go) : null;
  const prochain = prochainRenouvellement(l);
  const jProchain = prochain ? Math.ceil((prochain - Date.now()) / JOUR_MS) : null;
  tete.querySelector('h2').after(badge(donnees.statutsSim[l.statut] || l.statut, STATUT_CLASSE[l.statut]), h('span', { class: 'espace' }));

  // Fiche « en gros » (Tanguy 29/12 : « + gros, moins de choses, + lisible », puis « applique ça de partout ») :
  // trois grands chiffres, les lignes utiles, « Modifier le forfait » juste dessous (seulement ce qui change vraiment),
  // les blocages ; le rare (factures, historique, suspendre, résilier…) dans les trois points.
  const factures = donnees.depenses.filter((d) => d.sim === l.id).sort((a, b) => (b.date || 0) - (a.date || 0));
  const pasActivee = !l.activation && ['commandee', 'stock'].includes(l.statut);
  const champsForfait = [
    modif('Forfait', `${String(go).replace('.', ',')} Go par mois`, 'go', { valeur: String(go).replace('.', ','), mode: 'decimal', suffixe: 'Go',
      convertir: (v) => { if (!v.trim()) return null; const n = Number(v.replace(',', '.')); if (!Number.isFinite(n)) throw new Error('Un nombre de Go.'); return n; } }),
    modif('Prix par mois', l.prix != null ? euros(l.prix) : null, 'prix', { valeur: enEuros(l.prix), mode: 'decimal', suffixe: '€', convertir: convertirEuros }),
    modif('Quand le Go est épuisé', null, 'finForfait', { valeur: l.finForfait === 'bloque' ? 'bloque' : 'reduit', options: FINS_FORFAIT }),
    ...(l.finPromo || l.prixApres != null ? [
      modif('Prix après la promo', null, 'prixApres', { valeur: enEuros(l.prixApres), mode: 'decimal', suffixe: '€', convertir: convertirEuros }),
      modif('Fin de la promo', null, 'finPromo', { valeur: dateChamp(l.finPromo), type: 'date', convertir: (v) => (v ? dateSaisie(v) : null) })] : []),
  ];
  // On ne propose de modifier que ce qui l'est encore (Tanguy 29/12) : une fois la ligne activée, numéro, opérateur,
  // ICCID et dates ne bougent plus ; restent le forfait, le prix, la fin du Go et la carte bancaire qui paie la ligne.
  const nonActivee = ['commandee', 'stock'].includes(l.statut);
  const champ = (cle) => facultatives.find(([, x]) => x[1]._modif && x[1]._modif.libelle === cle)?.[1];
  const champsModifier = nonActivee ? [
    modif('Opérateur', l.operateur, 'operateur', { valeur: l.operateur }),
    modif('Numéro de ligne', l.numero, 'numero', { valeur: l.numero, mode: 'tel' }),
    modif('Gravé sur la carte (ICCID)', l.iccid, 'iccid', { valeur: l.iccid, mode: 'numeric' }),
    ...champsForfait,
    ...(l.statut === 'stock' ? [modif('À activer avant', null, 'activerAvant', { valeur: dateChamp(l.activerAvant), type: 'date', convertir: (v) => (v ? dateSaisie(v) : null) })] : []),
    modif('Achat', null, 'depense', { valeur: l.depense || '', liste: listeAchats(), convertir: (v) => v || null }),
    ...facultatives.filter(([, x]) => x[1]._modif.libelle !== 'Fin de la promo').map(([, x]) => x),
  ] : [...champsForfait,
    ...(!l.iccid ? [modif('Gravé sur la carte (ICCID)', null, 'iccid', { valeur: '', mode: 'numeric' })] : []),
    ...(l.cb || l.cbExp ? [champ('Carte bancaire'), champ('Expiration de la carte')] : [])].filter(Boolean);
  const ddDe = (champs) => champs.map((c) => c[1]);
  const ouvrirModif = (titreFenetre, champs) => () => modifierCarte(titreFenetre, ddDe(champs));
  const fin = FINS_FORFAIT.find(([v]) => v === (l.finForfait === 'bloque' ? 'bloque' : 'reduit'))[1];
  const chiffres = l.statut === 'resiliee' ? [] : [
    { valeur: conso ? moOuGo(conso.mo) : '—', texte: `sur ${String(go).replace('.', ',')} Go ce mois-ci`, rouge: conso && conso.pc >= 80 },
    { valeur: prochain ? jourCourt(prochain) : (pasActivee ? 'à l\'activation' : 'à noter'), texte: 'renouvellement' },
    { valeur: cout != null ? euros(cout) : '—', texte: ['par mois', l.operateur].filter(Boolean).join(', ') },
  ];
  const lienTab = t ? h('a', { href: `#tablette/${encodeURIComponent(t.id)}` }, t.ref || t.numero || t.modele || 'tablette') : null;
  const lienClient = c && c.email ? h('a', { href: `#client/${encodeURIComponent(c.email.toLowerCase())}` }, c.nom || c.email) : null;
  // Pas noté : la tablette qui a la carte le lit déjà (relevé, ou installation par QR).
  const iccidLu = !l.iccid ? String((vue && vue.sim.iccid) || (t && t.iccid) || '').replace(/\D/g, '') || null : null;
  const lignesFiche = [
    ['Tablette', lienTab || h('span', { class: 'muted' }, 'aucune'), t ? `#tablette/${encodeURIComponent(t.id)}` : null],
    lienClient ? ['Client', lienClient, `#client/${encodeURIComponent(c.email.toLowerCase())}`] : null,
    ['Gravé sur la carte', l.iccid ? fin4(l.iccid) : iccidLu ? `${fin4(iccidLu)}, lu par la tablette` : 'à noter'],
    ['Forfait', `${String(go).replace('.', ',')} Go par mois`],
    ['Go épuisé', fin],
    vue && vue.sim.reseau ? ['Réseau', `${vue.sim.reseau}${vue.sim.signal >= 0 ? `, signal ${vue.sim.signal} sur 4` : ''}`] : null,
    l.statut === 'stock' && l.activerAvant ? ['À activer avant', jour(l.activerAvant)] : null,
  ].filter(Boolean);
  const principal = actions.find((a) => a && ['Je l\'ai reçue…', 'Activer la ligne', 'Réactiver la ligne'].includes(a.libelle))
    || (iccidLu ? { libelle: 'Noter le numéro gravé', faire: () => modifierChampsSim(l.id, { iccid: iccidLu }, 'Numéro gravé noté', 'Enregistrement…') } : null);
  const boutons = h('div', { class: 'fg-boutons no-print' },
    principal ? h('button', { type: 'button', class: 'primary fg-bouton', onclick: principal.faire }, principal.libelle.replace('…', '')) : null,
    l.statut !== 'resiliee' ? h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-forfait': '',
      onclick: ouvrirModif(nonActivee ? 'Modifier la carte' : 'Modifier le forfait', champsModifier) }, nonActivee ? 'Modifier la carte' : 'Modifier le forfait') : null);
  // Les trois points : le rare, puis ce qui change l'état de la ligne, puis le dangereux.
  const rares = [
    { libelle: 'Factures de la ligne', faire: () => montrerListe('Factures de la ligne', factures.length ? h('div', { class: 'table cartes' }, tableRecharges(factures)) : h('p', {}, 'Aucune facture pour cette ligne.')) },
    { libelle: 'Historique des changements', faire: () => { const d = carteHistorique('sim', l.id, { traduire: traduireHistorique }); montrerListe('Historique des changements', d); d.open = true; } },
  ];
  tete.querySelector('.tete-actions').replaceChildren(menuPoints([...rares, { section: '' },
    ...actions.filter((a) => a && a !== principal && !a.danger), { section: '' }, ...actions.filter((a) => a && a.danger)], `Actions pour ${titre}`, { menu: true }));
  const vueIccid = vue && vue.sim.iccid && l.iccid && !String(vue.sim.iccid).endsWith(String(l.iccid).replace(/\D/g, '').slice(-6));
  if (vueIccid) alertes.push(`la tablette lit une autre carte (ICCID …${String(vue.sim.iccid).slice(-6)})`);
  const pageSim = [
    tete,
    alertes.length ? h('div', { class: 'bandeau rouge' }, h('ul', { class: 'bandeau-liste' }, ...alertes.map((a) => h('li', {}, a.charAt(0).toUpperCase() + a.slice(1))))) : null,
    chiffres.length ? h('div', { class: 'fg-chiffres' }, ...chiffres.map((x) => h('div', { class: `fg-chiffre${x.rouge ? ' rouge' : ''}` }, h('b', {}, x.valeur), h('span', {}, x.texte)))) : null,
    h('div', { class: 'fg-lignes' }, ...lignesFiche.map(([k, v, lien]) => h(lien ? 'a' : 'div', { class: 'fg-ligne', href: lien || null },
      h('span', { class: 'fg-libelle' }, k), h('b', { class: classeValeur(v) }, v instanceof Node && v.tagName === 'A' ? v.textContent : v), lien ? h('span', { class: 'fg-fleche', 'aria-hidden': 'true' }, '›') : null))),
    boutons,
    carteBlocages(l),
  ].filter(Boolean);
  zone.replaceChildren(...pageSim);
  zone.classList.add('fiche-gros');
}

function convertirEuros(v) {
  const c = enCentimes(v);
  if (Number.isNaN(c)) throw new Error('Montant illisible (ex. 2,99).');
  return c;
}

// Blocages demandés à l'opérateur (Tanguy, 11/11 et 19/11) : le hors-forfait, obligatoire, puis les quatre autres.
// Notés une fois sur la carte : « Préparer l'envoi » ne les redemande plus, et le serveur refuse l'étiquette et
// « Colis déposé » tant qu'il en manque un.
// Tanguy 27/11 : de vraies cases à cocher (les boutons « appuyés » passaient en texte blanc), et rien n'est envoyé
// avant « Enregistrer » : on coche ce qu'on veut, on enregistre une fois. Un seul envoi même en touchant deux fois.
function carteBlocages(l) {
  if (l.statut === 'resiliee') return null;
  const enregistre = { horsForfait: horsForfaitBloque(l), ...Object.fromEntries(BLOCAGES_SIM.map(([k]) => [k, !!(l.blocages && l.blocages[k] === true)])) };
  let envoi = false;
  const dejaPartie = donnees.stock.some((t) => t.simId === l.id && ['envoyee', 'chez-client'].includes(t.etat));
  const caseDe = (cle, texte, attrs = {}) => {
    const entree = h('input', { type: 'checkbox', checked: enregistre[cle], 'data-blocage': cle, ...attrs });
    return { cle, entree, ligne: h('label', { class: `ligne-case no-print${cle === 'horsForfait' ? ' case-hors-forfait' : ''}` }, entree, h('span', {}, texte)) };
  };
  const horsForfait = caseDe('horsForfait', CASE_HORS_FORFAIT, { 'data-hors-forfait': '' });
  const autres = BLOCAGES_SIM.map(([k, texte]) => caseDe(k, texte.charAt(0).toUpperCase() + texte.slice(1)));
  const cases = [horsForfait, ...autres];
  const aide = h('p', { class: 'small', 'data-hors-forfait-aide': '' });
  aide.textContent = enregistre.horsForfait
    ? `Noté${l.horsForfaitBloqueLe ? ` le ${jour(l.horsForfaitBloqueLe)}` : ''}${l.horsForfaitBloquePar ? ` par ${l.horsForfaitBloquePar}` : ''} : aucun hors-forfait possible sur cette ligne.`
    : 'Tant que cette case n\'est pas cochée, la tablette de cette ligne ne part pas. Activez le blocage du hors-forfait dans l\'espace client de l\'opérateur, puis cochez-la.';
  if (enregistre.horsForfait) aide.classList.add('muted');
  const resume = h('p', { class: 'small' });
  const bouton = h('button', { type: 'button', class: 'primary no-print', 'data-enregistrer-blocages': '', disabled: true }, 'Enregistrer');
  const change = () => cases.some((c) => c.entree.checked !== enregistre[c.cle]);
  const afficher = () => {
    bouton.disabled = envoi || !change();
    const reste = cases.filter((c) => !enregistre[c.cle]).length;
    resume.textContent = change() ? 'Pas encore enregistré.'
      // Tablette déjà partie (2e passe téléphone, 10/12 : « ne peut pas partir avant » sur la carte de Mamie, en service).
      : reste && dejaPartie ? `Encore ${reste} à cocher chez l'opérateur, puis ici.`
      : reste ? `Encore ${reste} à cocher : la tablette de cette carte ne peut pas partir avant.`
        : '✓ Tout est bloqué : la carte peut partir.';
    resume.className = `bilan-blocages ${!change() && !reste ? 'ok' : 'a-faire'}`;
  };
  for (const c of cases) c.entree.addEventListener('change', afficher);
  bouton.addEventListener('click', async () => {
    if (envoi || !change()) return;
    envoi = true;
    cases.forEach((c) => { c.entree.disabled = true; });
    afficher();
    const champs = {};
    if (horsForfait.entree.checked !== enregistre.horsForfait) champs.horsForfaitBloque = horsForfait.entree.checked;
    if (autres.some((c) => c.entree.checked !== enregistre[c.cle])) champs.blocages = Object.fromEntries(autres.map((c) => [c.cle, c.entree.checked]));
    // Réussi : la fiche est redessinée avec ce qui est enregistré. Raté : les cases restent comme on les a cochées.
    boutonCharge(bouton, true);
    const ok = await modifierChampsSim(l.id, champs, 'Blocages enregistrés');
    boutonCharge(bouton, false);
    if (!ok) { envoi = false; cases.forEach((c) => { c.entree.disabled = false; }); afficher(); }
  });
  afficher();
  const resteBloquer = cases.filter((c) => !enregistre[c.cle]).length;
  // Sur ordinateur aussi en une ligne quand tout est bloqué (.rare, style « Lecture d'abord » 29/12).
  return replierCarte(h('div', { class: 'card rare' },
    h('h2', {}, 'Blocages chez l\'opérateur'),
    h('div', { class: 'liste-blocages', role: 'group', 'aria-label': 'Blocages chez l\'opérateur' },
      h('div', { class: 'bloc-hors-forfait' }, horsForfait.ligne, aide),
      ...autres.map((c) => c.ligne)),
    resume,
    bouton,
    h('details', { class: 'aide-repliee' }, h('summary', {}, 'Comment faire ?'),
      h('p', {}, 'Activez chaque blocage dans l\'espace client de la ligne (ou au service client), cochez-le ici, puis touchez « Enregistrer ». C\'est la seule protection qui tient si quelqu\'un sort de l\'appli de la tablette.'))),
  // Tout bloqué : replié au téléphone ; il en manque : ouvert, c'est ce qui empêche la tablette de partir.
  resteBloquer ? `${cases.length - resteBloquer} sur ${cases.length} · encore ${resteBloquer} à cocher` : 'Tout est bloqué', !!resteBloquer && !dejaPartie);
}


// Ce que fait l'opérateur au bout du forfait (Tanguy, 5/11) : débit réduit (Lyca, Bouygues) ou internet coupé
// (Sosh 1 Go bloqué). Recopié sur la famille : l'alerte de fin de forfait et l'app famille adaptent leur message.
const FINS_FORFAIT = [['reduit', 'Débit réduit'], ['bloque', 'Internet coupé']];

// Paliers du garde-fou de la tablette (Forfait.java : 65, 70, 80 et 95 % du forfait), montrés sous la data utilisée.
const PALIERS = ['normal', 'visio Éco', 'visio très réduite', 'appels sans image', 'appels sans image, vidéos en attente du Wi-Fi'];
const jourCourt = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

function tableRecharges(recharges) {
  const table = h('table');
  remplirTable(table, [{ titre: 'Date' }, { titre: 'Libellé' }, { titre: 'Montant', n: 1 }], recharges.slice(0, 24).map((d) => ({
    onclick: () => { location.hash = `#depense/${encodeURIComponent(d.id)}`; },
    cellules: [jour(d.date), h('span', {}, d.libelle, d.aVerifier ? h('span', {}, ' ', badge('à vérifier', 'ko')) : null), euros(d.montant)],
  })));
  return table;
}

// attente : texte de la carte « en cours » pour une action du ⋮ (un crayon a déjà sa roue dans son bouton).
async function modifierChampsSim(id, champs, fait, attente) {
  const travail = async () => {
    await appeler('gestionSim', { action: 'modifier', id, champs });
    donnees = await lireDonnees(true);
  };
  try {
    await (attente ? patienter(attente, travail) : travail());
    afficherTout();
    annoncer(fait || 'Enregistré');
    return true;
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
    return false;
  }
}

// Un champ en cours de saisie dans cette zone : ne pas la redessiner à la relecture des données.
const saisieEnCours = (zone) => !!zone.querySelector('.saisie-champ:not([data-envoi])');

// Toute la suppression dans la même fenêtre (29/12) : question, « Suppression… », « Carte supprimée » ou « Réessayer ».
async function supprimerSim(id) {
  const fait = await confirmerEtFaire('Supprimer cette carte SIM ?\n\nSeulement si elle a été ajoutée par erreur. Pour une ligne arrêtée, choisissez plutôt « Résiliée ».', {
    oui: 'Supprimer', danger: true, enCours: 'Suppression de la carte…', fait: 'Carte supprimée', erreur: messageErreur,
    travail: async () => { await appeler('gestionSim', { action: 'supprimer', id }); donnees = await lireDonnees(true); },
  });
  if (!fait) return;
  location.hash = '#stock/sim';
  afficherTout();
}

function modifierSim(id) {
  const l = id ? donnees.sims.find((x) => x.id === id) : { statut: 'stock' };
  if (!l) return;
  simOuverte = id || null;
  const f = $('f-sim');
  f.reset();
  $('ds-titre').textContent = id ? `Carte SIM ${l.numero || fin4(l.iccid)}`.trim() : 'Nouvelle carte SIM';
  f.statut.replaceChildren(...Object.entries(donnees.statutsSim).map(([k, v]) => h('option', { value: k, selected: k === l.statut }, v)));
  // Tablettes sans autre carte, plus celle de cette ligne.
  f.tablette.replaceChildren(h('option', { value: '' }, 'Aucune'),
    ...donnees.stock.filter((t) => t.id === l.tablette || (!t.simId && !t.sim && !['perdue', 'hors-service'].includes(t.etat)))
      .sort((a, b) => String(a.ref || '~').localeCompare(String(b.ref || '~'), 'fr', { numeric: true }))
      .map((t) => h('option', { value: t.id, selected: t.id === l.tablette },
        [t.ref, t.numero || (t.ref ? null : 'sans n° de série'), t.modele, donnees.etats[etatTablette(t)]].filter(Boolean).join(' · '))));
  for (const k of ['operateur', 'numero', 'iccid', 'client', 'cb', 'cbExp', 'note']) f.elements[k].value = l[k] || '';
  f.go.value = l.go != null ? l.go : '';
  f.jourRenouvellement.value = jourDuForfait(l) || '';
  f.prix.value = enEuros(l.prix);
  f.prixApres.value = enEuros(l.prixApres);
  for (const k of ['finPromo', 'activation', 'activerAvant']) f.elements[k].value = dateChamp(l[k]);
  // Nouvelle carte : opérateur, forfait, prix, compte client et carte bancaire repris de la dernière carte rangée
  // (les cartes arrivent par lots du même opérateur). « Plus de détails » ouvert pour une carte existante.
  // 29/12 (Tanguy : « la carte SIM ne connaît pas elle-même ces infos ? ») : un autre opérateur tapé reprend la dernière
  // carte de CET opérateur ; « Quand le Go est épuisé » suit aussi le modèle à l'enregistrement (simModele).
  simModele = null;
  if (!id) {
    const derniere = [...donnees.sims].sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0))[0];
    if (derniere) {
      for (const k of ['operateur', 'client', 'cb', 'cbExp']) f.elements[k].value = derniere[k] || '';
      f.go.value = derniere.go != null ? derniere.go : '';
      f.prix.value = enEuros(derniere.prix);
      simModele = derniere;
    }
  }
  f.querySelector('.plus-sim').open = !!id;
  f.querySelector('.f-msg').hidden = true;
  // Le formulaire s'ouvre dans la page de la carte (plus de fenêtre par-dessus).
  simEdition = id || 'nouvelle';
  const cible = `#sim/${encodeURIComponent(simEdition)}`;
  if (location.hash !== cible) location.hash = cible;
  else remplirPageSim(simEdition);
}
$('ds-annuler').addEventListener('click', () => {
  const id = simEdition;
  simEdition = null;
  $('d-sim').append($('f-sim'));
  if (id === 'nouvelle') location.hash = '#stock/sim';
  else remplirPageSim(id);
});
$('btn-sim').addEventListener('click', () => ouvrirSim(null));
let simModele = null;
const memeOperateur = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
$('f-sim').operateur.addEventListener('change', () => {
  const f = $('f-sim');
  if (simOuverte || simEdition !== 'nouvelle') return;
  const modele = [...donnees.sims].filter((x) => memeOperateur(x.operateur, f.operateur.value)).sort((a, b) => (b.creeLe || 0) - (a.creeLe || 0))[0];
  simModele = modele || null;
  if (!modele) return;
  for (const k of ['client', 'cb', 'cbExp']) f.elements[k].value = modele[k] || '';
  f.go.value = modele.go != null ? modele.go : '';
  f.prix.value = enEuros(modele.prix);
});

$('f-sim').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const prix = enCentimes(f.prix.value);
  const prixApres = enCentimes(f.prixApres.value);
  if (Number.isNaN(prix) || Number.isNaN(prixApres)) return message(f, 'Prix illisible (ex. 2,99).');
  const go = f.go.value.trim() ? Number(f.go.value.replace(',', '.')) : null;
  if (go != null && !Number.isFinite(go)) return message(f, 'Forfait illisible : un nombre de Go.');
  const jourN = f.jourRenouvellement.value.trim() ? Number(f.jourRenouvellement.value) : null;
  if (jourN != null && !(Number.isInteger(jourN) && jourN >= 1 && jourN <= 31)) return message(f, 'Renouvelé le : un jour du mois, de 1 à 31.');
  const date = (v) => (v ? dateSaisie(v) : null);
  const champs = {
    statut: f.statut.value, tablette: f.tablette.value || null, operateur: f.operateur.value, numero: f.numero.value,
    iccid: f.iccid.value, client: f.client.value, go, jourRenouvellement: jourN, prix, prixApres, finPromo: date(f.finPromo.value),
    activation: date(f.activation.value), activerAvant: date(f.activerAvant.value), cb: f.cb.value, cbExp: f.cbExp.value,
    note: f.note.value,
    // Nouvelle carte du même opérateur et du même forfait : ce que fait l'opérateur au bout du Go est le même.
    ...(!simOuverte && simModele && memeOperateur(simModele.operateur, f.operateur.value) && simModele.go === go && simModele.finForfait
      ? { finForfait: simModele.finForfait } : {}),
  };
  await enregistrer(f, async () => {
    const r = await appeler('gestionSim', simOuverte ? { action: 'modifier', id: simOuverte, champs } : { action: 'ajouter', champs });
    // Saisie terminée : le formulaire retourne à sa place, la page montre la carte enregistrée.
    simEdition = null;
    $('d-sim').append(f);
    if (!simOuverte) location.hash = r && r.id ? `#sim/${encodeURIComponent(r.id)}` : '#stock/sim';
  });
});

// ---------- Accessoires ----------

// « Gratuit, sans facture » (feuillet imprimé chez un ami, Tanguy 24/12) : compte 0 €, aucun achat attendu. Un achat relié
// ensuite l'emporte : l'accessoire a bien coûté quelque chose.
const estGratuit = (a) => a.gratuit === true && !(a.depenses || []).length;
const prixAccessoire = (a) => (estGratuit(a) ? 0 : a.prixAchat);

function accessoiresAPrevoir() {
  const aEnvoyer = donnees.commandes.filter((c) => etatCommande(c) === 'a-envoyer');
  return donnees.accessoires.map((a) => {
    const besoin = a.parEnvoi ? aEnvoyer.filter((c) => a.parEnvoi === 'tous' || a.parEnvoi === c.formule).length * (a.parColis || 1) : 0;
    const manque = Math.max(0, besoin - (a.quantite || 0));
    const bas = !manque && a.seuil != null && (a.quantite || 0) - besoin <= a.seuil;
    const commandes = (a.attendus || []).reduce((n, x) => n + x.quantite, 0); // commandés, pas encore reçus
    return { ...a, besoin, manque, bas, commandes };
  });
}

// Ce qui reste chez la personne (chargeur, notice, pâte à fixe), ce qui emballe le colis, et le matériel de travail de
// Papote (souris, écran, chaise ; Tanguy, 29/12), jamais dans un colis.
// Pas encore choisi sur la fiche : deviné d'après le nom.
const RAYONS = { tablette: 'Accessoires', emballage: 'Emballage', bureau: 'Bureau' };
const ONGLET_RAYON = { tablette: 'accessoires', emballage: 'emballage', bureau: 'bureau' };
const rayonDe = (a) => (RAYONS[a.rayon] ? a.rayon
  : /carton|pochette|enveloppe|scotch|ruban|adh[ée]sif|bulle|[ée]tiquette|kraft|emballage|sachet|feutre/i.test(a.nom || '') ? 'emballage' : 'tablette');

// Ce qui est parti avec une tablette (sa fiche) : une carte, un article par ligne avec sa quantité (Tanguy, 24/12).
// Partie avant ce suivi : seulement les noms, sans quantité.
const TITRE_ARTICLES = { envoyee: 'Accessoires partis avec elle', 'chez-client': 'Accessoires chez le client' };
const articlesDe = (t) => ((t.articlesPartis || []).length
  ? t.articlesPartis.filter((x) => x.n > 0).map((x) => [(donnees.accessoires.find((a) => a.id === x.id) || x).nom, String(x.n)])
  : (t.accessoires || []).map((nom) => [nom, '']));

function afficherAccessoires() {
  for (const rayon of Object.keys(RAYONS)) afficherRayon(rayon);
}
function afficherRayon(rayon) {
  // Un carton ou une pochette ne revient pas : seulement le nombre en stock. Un accessoire : où il est (Tanguy, 24/12).
  if (rayon === 'bureau') return afficherBureau();
  const suivi = rayon !== 'emballage';
  const nombre = (n) => (n ? String(n) : h('span', { class: 'muted' }, '0'));
  remplirTable($(rayon === 'emballage' ? 't-emballage' : 't-accessoires'), [
    { titre: 'Article' }, { titre: suivi ? 'Chez nous' : 'En stock', n: 1 },
    // « Lecture d'abord » (29/12) : 4 colonnes ; « Dans un colis · À savoir » sous le nom, jetés ou perdus dans la fiche.
    ...(suivi ? [{ titre: 'En transit', classe: 'pc', n: 1 }, { titre: 'Chez les clients', classe: 'pc', n: 1 }] : []),
  ], accessoiresAPrevoir().filter((a) => rayonDe(a) === rayon).sort((a, b) => enHaut(a.id) - enHaut(b.id) || a.nom.localeCompare(b.nom, 'fr')).map((a) => {
    const alerte = a.manque ? `il en manque ${a.manque} pour les envois` : a.bas ? 'stock bas' : null;
    const l = lieux(a, donnees);
    const ailleurs = [l.transit ? `${l.transit} en transit` : null, l.clients ? `${l.clients} chez les clients` : null].filter(Boolean).join(', ');
    const enRoute = a.commandes ? h('span', { class: 'muted' }, `${a.commandes} commandé${a.commandes > 1 ? 's' : ''}`) : null;
    return {
      onclick: () => ouvrirAccessoire(a.id),
      classe: montre(a.id) ? 'a-voir' : null,
      cellules: [h('div', { class: 'avec-racheter' }, h('div', {}, h('strong', {}, a.nom),
        h('small', { class: 'sous-nom' }, ...[phraseColis(a),
          alerte ? h('span', { class: 'texte-ko' }, alerte) : null, enRoute].filter(Boolean).flatMap((x, i) => (i ? [' · ', x] : [x])))), racheter(a.lien)),
        h('strong', {}, String(a.quantite || 0)), ...(suivi ? [l.transit, l.clients].map(nombre) : [])],
    };
  }), { aucun: ['Rien ici pour l\'instant.', 'Une commande reçue l\'ajoute toute seule. Sinon : « + Ajouter ».'] });
}

// Onglet « Bureau » : acheté quand, combien, la facture.
const achatsDe = (a) => (a.depenses || []).map((id) => donnees.depenses.find((d) => d.id === id)).filter(Boolean).sort((x, y) => (y.date || 0) - (x.date || 0));
function afficherBureau() {
  remplirTable($('t-bureau'), [{ titre: 'Article' }, { titre: 'Acheté le', classe: 'pc' }, { titre: 'Nombre', n: 1 }, { titre: 'Prix', n: 1 }],
    accessoiresAPrevoir().filter((a) => rayonDe(a) === 'bureau').sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((a) => {
      const achat = achatsDe(a)[0];
      return { onclick: () => ouvrirAccessoire(a.id), cellules: [h('div', {}, h('strong', {}, a.nom), achat && achat.fournisseur ? h('small', { class: 'sous-nom' }, achat.fournisseur) : null),
        achat ? jour(achat.date) : h('span', { class: 'muted' }, 'pas noté'), h('strong', {}, String(a.quantite || 0)), a.prixAchat != null ? euros(a.prixAchat) : h('span', { class: 'muted' }, 'pas noté')] };
    }), { aucun: ['Rien ici pour l\'instant.', 'Souris, écran, chaise… Un achat lu sur sa facture s\'ajoute tout seul. Sinon : « + Ajouter ».'] });
}

// Ce que l'article devient dans les colis, en une phrase (Tanguy, 29/12 : « Jamais » à côté de « consommé à chaque envoi »
// et de « Par colis : 1 », « ça n'a aucun sens »).
function phraseColis(a) {
  if (!a.parEnvoi) return 'Pas dans les colis';
  const n = a.parColis || 1;
  if (a.parEnvoi === 'option') return n > 1 ? `En option, par ${n}` : 'En option';
  return `${n} dans chaque colis${a.parEnvoi === 'sim' ? ' avec carte SIM' : a.parEnvoi === 'wifi' ? ' sans carte SIM' : ''}`;
}
// Trois choix ; les anciens réglages « avec / sans carte SIM » restent proposés aux articles qui les ont.
const choixColis = (actuel) => [['tous', 'Dans chaque colis'], ['option', 'En option'], ['', 'Jamais'],
  ...(['sim', 'wifi'].includes(actuel) ? [[actuel, donnees.envoisAccessoire[actuel]]] : [])];

// Page d'un article (Tanguy, 29/12 : « plus gros, moins de choses, moins de texte ») : combien, dans quels colis,
// un « Modifier », le reste dans le ⋮. #accessoire/nouveau : le formulaire de saisie.
function ouvrirAccessoire(id) {
  location.hash = `#accessoire/${encodeURIComponent(id || 'nouveau')}`;
}
let rayonNouveau = 'tablette'; // onglet d'où part « + Ajouter »
$('btn-accessoire').addEventListener('click', () => { rayonNouveau = 'tablette'; ouvrirAccessoire(null); });
$('btn-emballage').addEventListener('click', () => { rayonNouveau = 'emballage'; ouvrirAccessoire(null); });
$('btn-bureau').addEventListener('click', () => { rayonNouveau = 'bureau'; ouvrirAccessoire(null); });

const entier = (v) => (String(v).trim() === '' ? null : /^-?\d+$/.test(String(v).trim()) ? Number(v) : NaN);

function remplirPageAccessoire(id) {
  const zone = $('dx-corps');
  $('retour-accessoire').textContent = 'Matériel';
  if (id === 'nouveau') {
    $('titre-page').textContent = 'Nouvel article';
    const f = $('f-accessoire');
    if (zone.contains(f)) return;
    f.reset();
    f.parEnvoi.replaceChildren(...choixColis().map(([k, v]) => h('option', { value: k }, v)));
    f.parEnvoi.value = rayonNouveau === 'bureau' ? '' : 'tous';
    f.rayon.value = rayonNouveau;
    f.retour.checked = rayonNouveau === 'tablette';
    $('retour-accessoire').href = `#stock/${ONGLET_RAYON[rayonNouveau]}`;
    f.rayon.dispatchEvent(new Event('change'));
    f.quantite.value = 0;
    f.querySelector('.f-msg').hidden = true;
    zone.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Nouvel article'), f));
    f.nom.focus();
    return;
  }
  $('d-accessoire').append($('f-accessoire'));
  const a = accessoiresAPrevoir().find((x) => x.id === id);
  if (!a) {
    zone.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Accessoire introuvable (supprimé ?).')));
    return;
  }
  if (zone.dataset.id === id && saisieEnCours(zone)) return; // même règle que la page d'une dépense (23/12)
  zone.dataset.id = id;
  document.title = `Papote Admin · ${a.nom}`;
  const changer = (champs, fait) => sauverAccessoire({ action: 'modifier', id: a.id, champs }, fait);
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { ...opts, enregistrer: (v) => changer({ [champ]: v }) });
  const nombre = (v, vide) => {
    const n = entier(v);
    if (Number.isNaN(n) || (n == null && !vide) || n < 0) throw new Error('Un nombre entier, s\'il vous plaît.');
    return n;
  };
  const bureau = rayonDe(a) === 'bureau';
  const suivi = rayonDe(a) === 'tablette';
  $('retour-accessoire').href = `#stock/${ONGLET_RAYON[rayonDe(a)]}`;
  const l = lieux(a, donnees);
  const achat = achatsDe(a)[0];
  // Pas de page en plus (Tanguy, 29/12) : l'utile est ici, « Modifier » ne propose que ce qui change vraiment, le rare
  // est dans le ⋮.
  const champs = (...listes) => listes.flat(2).filter((x) => x && x._modif);
  // Les réglages suivent la catégorie choisie (Tanguy, 29/12) : du matériel de bureau n'a ni colis, ni retour, ni alerte.
  const cat = (lire) => lire('Catégorie') ?? rayonDe(a);
  const dehors = l.transit + l.clients;
  const nombreDe = modif('Nombre', String(a.quantite || 0), 'quantite', { valeur: a.quantite || 0, mode: 'numeric', convertir: (v) => nombre(v) });
  const categorie = modif('Catégorie', RAYONS[rayonDe(a)], 'rayon', { valeur: rayonDe(a), options: Object.entries(RAYONS), convertir: (v) => {
    if (v === 'bureau' && dehors) throw new Error(`${dehors > 1 ? `${dehors} sont encore en route ou chez des clients` : 'il y en a encore un en route ou chez un client'}. Possible une fois revenu${dehors > 1 ? 's' : ''}.`);
    return v;
  } });
  const colis = [
    modif('Dans les colis', phraseColis(a), 'parEnvoi', { valeur: a.parEnvoi || '', options: choixColis(a.parEnvoi), si: (lire) => cat(lire) !== 'bureau' }),
    modif('Combien par colis', String(a.parColis || 1), 'parColis', { valeur: a.parColis || 1, mode: 'numeric', si: (lire) => !!lire('Dans les colis'), convertir: (v) => { const n = nombre(v); if (!n) throw new Error('Au moins 1.'); return n; } })];
  const auRetour = ligneModifiable('Au retour', null, { valeur: a.retour ? 'stock' : a.colle ? 'colle' : '', options: SORTS_AU_RETOUR, si: (lire) => cat(lire) === 'tablette' && lire('Dans les colis') !== '', enregistrer: (v) => changer({ retour: v === 'stock', colle: v === 'colle' }) });
  const alerte = modif('M\'alerter s\'il en reste moins de', a.seuil != null ? String(a.seuil) : null, 'seuil', { valeur: a.seuil ?? '', mode: 'numeric', aide: 'pas d\'alerte', si: (lire) => cat(lire) !== 'bureau', convertir: (v) => nombre(v, true) });
  const souvent = bureau ? champs(categorie, nombreDe, colis, auRetour, alerte)
    : champs(colis, alerte, estGratuit(a) ? [] : lignePageAchat(a.lien, (v) => changer({ lien: v })));
  const corriger = () => modifierCarte('Corriger la fiche', champs(
    modif('Nom', a.nom, 'nom', { valeur: a.nom }),
    bureau ? [] : nombreDe,
    estGratuit(a) ? [] : modif('Prix d\'une pièce', a.prixAchat != null ? euros(a.prixAchat) : null, 'prixAchat', { valeur: enEuros(a.prixAchat), mode: 'decimal', suffixe: '€', convertir: convertirEuros }),
    bureau ? [] : [categorie, auRetour],
    (a.depenses || []).length ? [] : modif('Payé', null, 'gratuit', { valeur: a.gratuit ? 'oui' : '', options: [['', 'Acheté, avec facture'], ['oui', 'Gratuit, sans facture']], convertir: (v) => v === 'oui' }),
    modif('Note', a.note || null, 'note', { valeur: a.note || '' })));
  const relier = async () => {
    const choisi = await choisirDansListe('Choisir l\'achat', listeAchats(false));
    if (choisi) await changer({ depenses: [...new Set([...(a.depenses || []), choisi])] }, 'Achat relié');
  };
  const menu = menuPoints([
    ...(a.attendus || []).map((x) => ({ libelle: `Commande de ${x.quantite} annulée`, faire: async () => {
      if (await demander(`Les ${x.quantite} « ${a.nom} » commandés n'arriveront pas ?\n\nIls ne sont plus attendus. Le stock ne change pas.`, { oui: 'Ne plus attendre' })) await sauverAccessoire({ action: 'oublier', id: a.id, cle: x.cle }, 'Plus attendu', 'Enregistrement…');
    } })),
    { libelle: 'Entrées et sorties', faire: () => { location.hash = `#accessoire/${encodeURIComponent(a.id)}/mouvements`; } },
    { libelle: 'Corriger la fiche', detail: bureau ? 'Nom, prix, note' : 'Nom, nombre, prix…', faire: corriger },
    estGratuit(a) ? null : { libelle: 'Relier un achat', faire: relier },
    { libelle: 'Supprimer l\'article', danger: true, faire: async () => {
      if (!await demander(`Supprimer « ${a.nom} » du stock ?`, { oui: 'Supprimer', danger: true })) return;
      if (await sauverAccessoire({ action: 'supprimer', id: a.id }, 'Article supprimé', 'Suppression…')) location.hash = `#stock/${ONGLET_RAYON[rayonDe(a)]}`;
    } },
  ], `Actions pour ${a.nom}`, { menu: true });

  const chiffre = (n, texte, ko) => h('div', { class: ko ? 'ko' : null }, h('b', {}, String(n)), h('span', {}, texte));
  const enStock = a.manque ? `en stock, il en manque ${a.manque}` : a.besoin ? `en stock, dont ${Math.min(a.besoin, a.quantite || 0)} à envoyer` : a.bas ? 'en stock, bientôt fini' : 'en stock';
  const retour = a.parEnvoi && suivi ? SORTS_AU_RETOUR.find(([k]) => k === (a.retour ? 'stock' : a.colle ? 'colle' : ''))[1] : null;
  zone.replaceChildren(h('div', { class: 'gf' },
    h('div', { class: 'gf-tete' }, h('h2', {}, a.nom), h('div', { class: 'no-print' }, menu)),
    bureau ? null : h('div', { class: 'gf-chiffres' },
      chiffre(a.quantite || 0, enStock, a.manque || a.bas),
      a.commandes ? chiffre(a.commandes, `commandé${a.commandes > 1 ? 's' : ''}`) : null,
      suivi && (a.parEnvoi || l.transit) ? chiffre(l.transit, 'en route') : null,
      suivi && (a.parEnvoi || l.clients) ? chiffre(l.clients, 'chez les clients') : null),
    h('dl', { class: 'gf-bloc gf-infos' },
      ...(bureau ? [...ligneLue('Catégorie', RAYONS.bureau), ...ligneLue('Nombre', `${a.quantite || 0}${a.commandes ? `, et ${a.commandes} commandé${a.commandes > 1 ? 's' : ''}` : ''}`)] : ligneLue('Dans les colis', a.parEnvoi ? phraseColis(a) : 'Jamais')),
      ...(retour ? ligneLue('Au retour', retour) : []),
      ...ligneLue('Prix', estGratuit(a) ? 'Gratuit' : a.prixAchat != null ? `${euros(a.prixAchat)}${(a.quantite || 0) > 1 ? ' pièce' : ''}` : 'pas noté'),
      ...(achat ? ligneLue('Achat', h('a', { href: `#depense/${encodeURIComponent(achat.id)}` }, [achat.fournisseur, jour(achat.date)].filter(Boolean).join(', '))) : [])),
    h('div', { class: 'gf-boutons no-print' },
      h('button', { type: 'button', class: 'secondary', onclick: () => modifierCarte(a.nom, souvent) }, 'Modifier'),
      a.commandes ? h('a', { class: 'bouton secondary', href: '#colis/recu' }, 'J\'ai reçu un colis') : null,
      racheter(a.lien),
      a.quantite ? h('button', { type: 'button', class: 'secondary', onclick: () => sortirArticle(a) }, 'Cassé ou perdu') : null)));
}

const SORTS_AU_RETOUR = [['stock', 'Revient au stock'], ['colle', 'Reste collé sur la tablette'], ['', 'Ne revient pas']];
// Une ligne qui se lit seulement, au même dessin que ligneModifiable.
const ligneLue = (libelle, valeur) => [h('dt', {}, libelle), h('dd', {}, valeur)];

// ---------- Entrées et sorties d'un article (#accessoire/{id}/mouvements) ----------
// Sa propre page (Tanguy, 29/12 : « imagine 1500 lignes d'entrées sorties de chargeur, c'est horrible ») : un mois par
// ligne, avec ses totaux ; on touche un mois pour voir son détail, ou on cherche un client, une casse…
const MOIS_MONTRES = 12;
let vueMouvements = {}; // { id, derniere, lignes, q, ouverts, tousLesMois, suites }
async function remplirPageMouvements(id) {
  const zone = $('dx-corps');
  $('d-accessoire').append($('f-accessoire'));
  const a = accessoiresAPrevoir().find((x) => x.id === id);
  if (!a) { remplirPageAccessoire(id); return; }
  const surFiche = a.mouvements || [];
  const derniere = surFiche.length ? surFiche[surFiche.length - 1].le : 0;
  // Données relues sans rien de neuf : la page ne bouge pas (recherche et mois ouverts compris).
  if (zone.dataset.id === `${id}/mouvements` && vueMouvements.id === id && vueMouvements.derniere === derniere) return;
  const meme = zone.dataset.id === `${id}/mouvements` && vueMouvements.id === id;
  zone.dataset.id = `${id}/mouvements`;
  document.title = `Papote Admin · ${a.nom}, entrées et sorties`;
  $('retour-accessoire').textContent = a.nom;
  $('retour-accessoire').href = `#accessoire/${encodeURIComponent(id)}`;
  const vue = vueMouvements = { q: '', ouverts: null, tousLesMois: false, suites: new Map(), lignes: null, ...(vueMouvements.id === id ? vueMouvements : {}), id, derniere };
  const corps = h('div', {});
  const champ = h('input', { type: 'search', class: 'mv-recherche no-print', placeholder: 'Un client, une casse…', 'aria-label': 'Rechercher dans les entrées et sorties', value: vue.q, oninput: () => { vue.q = champ.value; vue.suites.clear(); dessiner(); } });
  const dessiner = () => dessinerMouvements(corps, vue, dessiner);
  const montrer = () => {
    champ.hidden = vue.lignes.length <= LIGNES_TELEPHONE;
    // Tout replié : douze mois se lisent d'un coup d'œil. Une courte liste se lit telle quelle.
    if (!vue.ouverts) vue.ouverts = new Set(vue.lignes.length <= LIGNES_TELEPHONE ? vue.lignes.map((m) => moisCle(m.le)) : []);
    dessiner();
  };
  if (!meme) {
    champ.hidden = true;
    zone.replaceChildren(h('div', { class: 'gf' }, h('div', { class: 'gf-tete' }, h('h2', {}, `Entrées et sorties : ${a.nom}`)), champ, corps,
      carteHistorique('accessoire', a.id, { traduire: traduireHistorique })));
  } else zone.querySelector('.gf').replaceChildren(zone.querySelector('.gf-tete'), champ, corps, zone.querySelector('.historique-fiche'));
  // Moins de 100 lignes sur la fiche : il n'y en a pas d'autres (archiverMouvements en laisse toujours 100).
  if (surFiche.length < 100) { vue.lignes = [...surFiche].reverse(); montrer(); return; }
  if (vue.lignes) montrer(); else corps.replaceChildren(h('p', { class: 'muted' }, 'Lecture…'));
  try {
    const { lignes } = await appeler('gestionAccessoire', { action: 'mouvements', id });
    if (vueMouvements !== vue) return;
    vue.lignes = lignes;
    montrer();
  } catch (e) {
    if (vueMouvements !== vue) return;
    corps.replaceChildren(h('p', { role: 'alert' }, messageErreur(e)), h('div', { class: 'gf-boutons' },
      h('button', { type: 'button', class: 'secondary', onclick: () => { vueMouvements = {}; zone.dataset.id = ''; remplirPageMouvements(id); } }, 'Réessayer')));
  }
}
function dessinerMouvements(corps, vue, redessiner) {
  const parCommande = new Map(donnees.commandes.map((c) => [c.id, c]));
  const client = (m) => { const c = m.commande && parCommande.get(m.commande); return c ? c.nom || c.email || 'client' : null; };
  const entrees = (l) => l.reduce((s, m) => s + Math.max(m.n, 0), 0);
  const sorties = (l) => l.reduce((s, m) => s - Math.min(m.n, 0), 0);
  const plus = (n) => h('b', { class: n ? 'entre' : 'rien' }, n ? `+${n}` : '0');
  const moins = (n) => h('b', { class: n ? 'sorti' : 'rien' }, n ? `−${n}` : '0');
  const parPage = matchMedia('(max-width: 860px)').matches ? LIGNES_TELEPHONE : LIGNES_ORDINATEUR;
  // cle : le mois, ou « q » pour les réponses de la recherche.
  const detail = (cle, lignes) => {
    const n = vue.suites.get(cle) || PAR_PAGE; // 5, puis 5 de plus à chaque toucher (31/12)
    return h('ul', { class: 'mv-lignes' }, ...lignes.slice(0, n).map((m) => {
      const qui = client(m);
      // perdus : ils étaient déjà sortis du stock, seul l'endroit change.
      return h('li', {}, h('time', {}, cle === 'q' ? jour(m.le) : new Date(m.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })),
        h('span', {}, qui ? h('a', { href: `#commande/${encodeURIComponent(m.commande)}` }, qui) : m.motif,
          qui || m.note ? h('small', {}, [qui ? m.motif : null, m.note].filter(Boolean).join(', ')) : null),
        m.perdus ? h('b', { class: 'sorti' }, `${m.perdus} perdu${m.perdus > 1 ? 's' : ''}`) : m.n > 0 ? plus(m.n) : moins(-m.n));
    }), lignes.length > n ? h('li', { class: 'mv-suite' }, h('button', { type: 'button', class: 'link', onclick: () => { vue.suites.set(cle, n + PAR_PAGE); redessiner(); } },
      `Voir ${Math.min(PAR_PAGE, lignes.length - n)} de plus`)) : null);
  };
  if (!vue.lignes.length) { corps.replaceChildren(h('p', { class: 'muted' }, 'Rien pour l\'instant.')); return; }
  const mots = normaliser(vue.q).split(/\s+/).filter(Boolean);
  if (mots.length) {
    const vus = vue.lignes.filter((m) => { const t = normaliser([m.motif, m.note, client(m), m.perdus ? 'perdu' : ''].join(' ')); return mots.every((x) => t.includes(x)); });
    corps.replaceChildren(vus.length ? h('div', { class: 'gf-bloc mv' },
      h('div', { class: 'mv-mois mv-total' }, h('span', {}, pluriel(vus.length, 'ligne')), plus(entrees(vus)), moins(sorties(vus))), detail('q', vus)) : h('p', { class: 'muted' }, 'Rien trouvé.'));
    return;
  }
  const mois = new Map();
  for (const m of vue.lignes) { const cle = moisCle(m.le); if (!mois.has(cle)) mois.set(cle, []); mois.get(cle).push(m); }
  const tous = [...mois];
  const montres = vue.tousLesMois ? tous : tous.slice(0, MOIS_MONTRES);
  corps.replaceChildren(...[h('div', { class: 'gf-bloc mv' },
    h('div', { class: 'mv-mois mv-titres' }, h('span', {}, 'Mois'), h('span', {}, 'Entrés'), h('span', {}, 'Sortis')),
    ...montres.flatMap(([cle, lignes]) => {
      const ouvert = vue.ouverts.has(cle);
      const nom = new Date(lignes[0].le).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      return [h('button', { type: 'button', class: 'mv-mois', 'aria-expanded': String(ouvert), 'data-mois': cle, onclick: () => {
        if (ouvert) vue.ouverts.delete(cle); else vue.ouverts.add(cle);
        redessiner();
        corps.querySelector(`[data-mois="${cle}"]`).focus({ preventScroll: true });
      } }, h('span', {}, nom[0].toUpperCase() + nom.slice(1)), plus(entrees(lignes)), moins(sorties(lignes))), ouvert ? detail(cle, lignes) : null].filter(Boolean);
    })),
  tous.length > montres.length ? h('div', { class: 'gf-boutons no-print' }, h('button', { type: 'button', class: 'secondary', onclick: () => { vue.tousLesMois = true; redessiner(); } }, 'Voir les mois d\'avant')) : null].filter(Boolean));
}

// « Cassé ou perdu » : combien et pourquoi. Le résultat (ou l'erreur) s'affiche dans la fenêtre (Tanguy, 29/12).
function sortirArticle(a) {
  const f = h('form', {},
    h('div', { class: 'feuille-champs' },
      h('label', { class: 'feuille-etiquette' }, h('span', {}, 'Combien'), h('input', { name: 'n', inputmode: 'numeric', value: '1', class: 'feuille-champ', required: true })),
      h('label', { class: 'feuille-etiquette' }, h('span', {}, 'Raison'), h('select', { name: 'motif', class: 'feuille-champ' }, h('option', { value: 'casse' }, 'Cassé ou jeté'), h('option', { value: 'perte' }, 'Perdu'),
        h('option', { value: 'utilise' }, 'Utilisé hors envoi'), h('option', { value: 'compte' }, 'Retrouvé (rentre en stock)')))),
    h('p', { class: 'f-msg', hidden: true, role: 'alert' }),
    h('div', { class: 'feuille-boutons' }, h('button', { type: 'button', class: 'secondary', onclick: () => d.close() }, 'Annuler'), h('button', { type: 'submit', class: 'primary' }, 'Enregistrer')));
  const d = h('dialog', { class: 'feuille-saisie', 'aria-label': `Cassé ou perdu : ${a.nom}` }, h('h2', { class: 'feuille-titre' }, `Cassé ou perdu : ${a.nom}`), f);
  let envoi = false;
  d.addEventListener('close', () => d.remove());
  d.addEventListener('cancel', (e) => { if (envoi) e.preventDefault(); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = entier(f.n.value);
    if (!n || n < 1) return message(f, 'Quantité illisible : un nombre entier.');
    const motif = f.motif.value;
    envoi = true;
    let reste = null;
    const ok = await enregistrer(f, async () => {
      await appeler('gestionAccessoire', { action: 'mouvement', id: a.id, n: motif === 'compte' ? n : -n, motif });
      reste = (a.quantite || 0) + (motif === 'compte' ? n : -n);
    }, null);
    envoi = false;
    if (!ok) return;
    const fin = h('button', { type: 'button', class: 'primary', onclick: () => d.close() }, 'OK');
    d.replaceChildren(h('h2', { class: 'feuille-titre' }, 'C\'est noté'), h('p', { role: 'status' }, `Il en reste ${reste}.`), h('div', { class: 'feuille-boutons' }, fin));
    fin.focus();
  });
  document.body.append(d);
  d.showModal();
}

// ---------- Services (Tanguy, 21/12) ----------
// Ce que Papote paie ou qui a une limite (functions/services.js) : prix, limite, échéance. Une échéance à renouveler
// à la main donne une ligne « À faire » 30 jours avant (mêmes textes que le récap, services.lignesAFaire).

const SERVICE_PREVENIR_JOURS = 30;
const jourLong = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ');
const joursAvant = (t) => Math.ceil((t - Date.now()) / 864e5);

function servicesAFaire() {
  const credits = (donnees.services || []).filter(creditAFaire).map((x) => ({ id: x.id, passe: !!x.credit.bas, texte: creditAFaire(x) }));
  return credits.concat((donnees.services || []).filter((x) => x.echeance && !x.auto && joursAvant(x.echeance) <= SERVICE_PREVENIR_JOURS).map((x) => {
    const j = joursAvant(x.echeance);
    const nom = `${x.nom}${x.fournisseur ? ` (${x.fournisseur})` : ''}`;
    return {
      id: x.id, passe: j < 0,
      texte: j < 0 ? `${nom} : échéance passée le ${jourLong(x.echeance)}, à renouveler`
        : j === 0 ? `${nom} : à renouveler aujourd'hui`
          : `${nom} : à renouveler avant le ${jourLong(x.echeance)} (dans ${j} jour${j > 1 ? 's' : ''})`,
    };
  }));
}

// Dépenses d'un service, la plus récente d'abord. Le lien est fait par le serveur (services.js, serviceDe).
const nomService = (id) => ((donnees.services || []).find((x) => x.id === id) || {}).nom || null;
const depensesService = (x) => donnees.depenses.filter((d) => d.serviceLie === x.id).sort((a, b) => (b.date || 0) - (a.date || 0));

// ---------- Crédits payés d'avance (29/12) : SMS d'OVH (vrai solde) et crédit Claude (estimation), functions/credits.js ----------
const dollarsRonds = (n) => `${Math.floor(n).toLocaleString('fr-FR')} $`;
const jourAnnee = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
const aCredit = (x) => !!x.credit;
const soldeCredit = (x) => (x.credit.solde == null ? '?' : x.id === 'anthropic' ? dollarsRonds(x.credit.solde) : x.credit.solde.toLocaleString('fr-FR'));
const creditARecharger = (x) => x.credit.bas || x.credit.finProche;

// Ligne « À faire » d'un crédit : mêmes textes que le récap (functions/credits.js, ligneAFaire).
function creditAFaire(x) {
  const c = x.credit;
  if (!c) return null;
  if (x.id === 'ovh-sms') return c.bas ? `SMS : ${c.solde} restants, à recharger chez OVH` : null;
  if (c.aNoter) return 'Crédit Claude : solde à noter une fois';
  if (c.fini) return 'Crédit Claude : terminé, à recharger';
  if (c.bas) return `Crédit Claude : environ ${dollarsRonds(c.solde)}, à recharger`;
  return c.finProche ? `Crédit Claude : s'arrête le ${jourAnnee(c.finLe)}, à recharger avant` : null;
}

// Un achat de crédit Claude arrivé après la dernière note : le solde noté n'est plus le bon. Les abonnements Claude du même
// vendeur (Pro, Max) ne sont pas du crédit.
const achatNonNote = (x) => (x.id === 'anthropic' && x.credit && x.credit.noteLe
  ? depensesService(x).find((d) => (d.date || 0) > x.credit.noteLe && /cr[ée]dit|api/i.test(d.libelle || '')) || null : null);

function carteCredit(x) {
  const c = x.credit;
  const sms = x.id === 'ovh-sms';
  const rouge = c.solde != null && creditARecharger(x);
  const sous = c.aNoter ? 'solde à noter' : c.solde == null ? 'solde pas lu chez OVH'
    : c.fini ? 'terminé' : !c.bas && c.finProche ? `jusqu'au ${jourLong(c.finLe)}` : sms ? c.duree || 'restants' : `estimé${c.duree ? `, ${c.duree}` : ''}`;
  return h('a', { class: `cr-carte${rouge ? ' rouge' : ''}`, href: `#service/${x.id}` },
    h('span', { class: 'cr-nom' }, sms ? 'SMS' : 'Crédit Claude'), h('b', {}, soldeCredit(x)), h('span', {}, sous));
}

function noterSolde(x) {
  const c = x.credit;
  modifierDansFenetre('Crédit Claude', [
    { nom: 'solde', libelle: 'Solde affiché par Anthropic', mode: 'decimal', suffixe: '$' },
    { nom: 'fin', libelle: 'Valable jusqu\'au (facultatif)', type: 'date', valeur: c.finLe && !c.fini ? dateChamp(c.finLe) : '' },
  ], async (v) => {
    const solde = Number(v.solde.replace(/[\s$]/g, '').replace(',', '.'));
    if (!v.solde.trim() || !Number.isFinite(solde) || solde < 0) { prevenir('Écrivez le solde, par exemple 42,50.'); return false; }
    const finLe = v.fin ? dateSaisie(v.fin) : null;
    if (finLe && finLe <= Date.now()) { prevenir('Cette date est déjà passée.'); return false; }
    return sauverService({ action: 'noterSolde', id: x.id, solde, finLe }, 'Solde noté');
  });
}

// Le haut de la page d'un crédit : combien, jusqu'à quand, et le bouton pour recharger.
function hautCredit(x) {
  const c = x.credit;
  const sms = x.id === 'ovh-sms';
  const achat = achatNonNote(x);
  const ligne = (nom, valeur, rouge) => (valeur ? h('div', { class: 'cr-ligne' }, h('span', {}, nom), h('b', rouge ? { class: 'rouge' } : {}, valeur)) : null);
  const recharger = h('a', { class: sms ? 'cr-bouton plein' : 'cr-bouton', href: x.lien, target: '_blank', rel: 'noopener' }, sms ? 'Acheter des SMS ↗' : 'Ouvrir Anthropic ↗');
  return h('div', { class: 'services-en-gros' },
    h('div', { class: `cr-carte${c.solde != null && creditARecharger(x) ? ' rouge' : ''}` }, h('b', {}, soldeCredit(x)),
      h('span', {}, c.solde == null ? (sms ? 'solde pas lu chez OVH' : 'solde à noter une fois') : sms ? 'SMS restants' : `estimé, solde noté le ${jourLong(c.noteLe)}`)),
    h('div', { class: 'cr-bloc' },
      achat ? ligne('Achat récent', `Notez le nouveau solde (${jourLong(achat.date)})`, true) : null,
      c.illisible ? ligne('Lecture chez OVH', `Impossible : ${c.cause}`, true) : null,
      c.solde == null || c.fini ? null : ligne('À ce rythme', c.duree ? c.duree.replace(/^./, (l) => l.toUpperCase()) : 'Presque rien n\'est utilisé'),
      sms && c.solde != null ? ligne('Recharge automatique', c.autoRatee ? 'Pas passée' : c.auto ? `Oui, sous ${c.seuil} SMS` : 'Éteinte', c.autoRatee) : null,
      c.finLe ? ligne(c.fini ? 'Terminé le' : 'Valable jusqu\'au', jourAnnee(c.finLe), c.finProche) : null,
      c.seuil != null && !c.auto ? ligne('Vous êtes prévenu à', sms ? `${c.seuil} SMS` : dollarsRonds(c.seuil)) : null),
    h('div', { class: 'cr-boutons no-print' }, sms ? null : h('button', { type: 'button', class: 'primary', onclick: () => noterSolde(x) }, 'Noter le solde'), recharger));
}

// À droite du nom : ce qui demande un geste, en rouge ; sinon la dernière dépense ou « gratuit ».
function etatService(x) {
  const j = !x.auto && x.echeance ? joursAvant(x.echeance) : null;
  if (j != null && j <= SERVICE_PREVENIR_JOURS) return h('span', { class: 'cr-etat rouge' }, j < 0 ? 'échéance passée' : j === 0 ? 'à renouveler aujourd\'hui' : `à renouveler dans ${pluriel(j, 'jour')}`);
  if (x.etatDepense === 'manque') return h('span', { class: 'cr-etat rouge' }, 'pas de dépense');
  const [d] = depensesService(x);
  return h('span', { class: 'cr-etat' }, d ? euros(d.montant) : { gratuit: 'gratuit', inclus: 'compris', retenu: 'retenu' }[x.paiement] || (x.echeance ? jour(x.echeance) : ''));
}

// Service sans rien à faire (25/12) : se renouvelle seul, gratuit ou compris ailleurs, et sa dépense n'est pas attendue.
const serviceCalme = (x) => (x.auto || ['gratuit', 'inclus'].includes(x.paiement)) && x.etatDepense !== 'manque';
let tousLesServices = false;

// « Plus gros, moins de choses » (Tanguy, 29/12) : les deux crédits en grand, puis ce qui demande un geste, puis le reste replié.
function afficherServices() {
  const tous = donnees.services || [];
  const credits = tous.filter(aCredit);
  const autres = tous.filter((x) => !aCredit(x));
  const calmes = autres.filter(serviceCalme);
  const enVue = autres.filter((x) => !serviceCalme(x));
  const deplie = tousLesServices || !enVue.length || calmes.length < 2;
  const ligne = (x) => h('a', { class: 'cr-ligne', href: `#service/${encodeURIComponent(x.id)}` },
    h('b', {}, x.nom), etatService(x), h('span', { class: 'cr-fleche', 'aria-hidden': 'true' }, '›'));
  $('l-services').replaceChildren(...[
    credits.length ? h('div', { class: 'cr-cartes' }, credits.map(carteCredit)) : null,
    autres.length ? h('div', { class: 'cr-bloc' }, enVue.map(ligne), deplie ? calmes.map(ligne)
      : h('button', { type: 'button', class: 'cr-ligne cr-plus', onclick: () => { tousLesServices = true; afficherServices(); const b = $('l-services').querySelector('.cr-bloc'); if (b) b.classList.add('arrive-tout'); } },
        `Voir les ${calmes.length} autres`, h('span', { class: 'cr-fleche', 'aria-hidden': 'true' }, '›'))) : null,
  ].filter(Boolean));
}
$('btn-service').addEventListener('click', () => { location.hash = '#service/nouveau'; });

async function sauverService(donneesAppel, fait = 'Enregistré', attente) {
  const travail = async () => {
    const r = await appeler('gestionService', donneesAppel);
    donnees = await lireDonnees(true);
    return r;
  };
  try {
    const r = await (attente ? patienter(attente, travail) : travail());
    afficherTout();
    annoncer(fait);
    return r || true;
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
    return false;
  }
}

function remplirPageService(id) {
  const zone = $('ds-corps');
  if (id === 'nouveau') {
    $('titre-page').textContent = 'Nouveau service';
    if (zone.querySelector('form')) return;
    const f = h('form', { class: 'grille', novalidate: true },
      h('label', {}, 'Nom ', h('input', { name: 'nom', required: true, maxlength: '80', placeholder: 'Ex. : Canva' })),
      h('label', {}, 'Fournisseur ', h('input', { name: 'fournisseur', maxlength: '60' })),
      h('label', {}, 'Prix ', h('input', { name: 'prix', maxlength: '80', placeholder: 'Ex. : 12 € par mois' })),
      h('label', {}, 'Se paie ', h('select', { name: 'paiement' },
        ...Object.entries(donnees.paiementsService || {}).map(([v, t]) => h('option', { value: v }, t)))),
      h('label', {}, 'Prochaine échéance (facultatif) ', h('input', { name: 'echeance', type: 'date' })),
      h('label', { class: 'case large' }, h('input', { name: 'auto', type: 'checkbox' }), ' Se renouvelle tout seul (rien ne vous sera rappelé)'),
      h('div', { class: 'large boutons' }, h('button', { type: 'submit', class: 'primary' }, 'Enregistrer'),
        h('button', { type: 'button', class: 'secondary', onclick: () => { location.hash = '#services'; } }, 'Annuler')),
      h('p', { class: 'f-msg small', hidden: true }));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!f.nom.value.trim()) return message(f, 'Il manque le nom.');
      const r = await sauverService({ action: 'ajouter', champs: {
        nom: f.nom.value, fournisseur: f.fournisseur.value, prix: f.prix.value, paiement: f.paiement.value,
        echeance: f.echeance.value ? dateSaisie(f.echeance.value) : null, auto: f.auto.checked,
      } }, 'Service ajouté', 'Enregistrement…');
      if (r && r.id) location.hash = `#service/${encodeURIComponent(r.id)}`;
    });
    zone.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Nouveau service'), f));
    f.nom.focus();
    return;
  }
  const x = (donnees.services || []).find((y) => y.id === id);
  if (!x) {
    zone.replaceChildren(h('div', { class: 'card' }, h('p', {}, 'Service introuvable (retiré ?).')));
    return;
  }
  if (zone.dataset.id === id && saisieEnCours(zone)) return; // même règle que la page d'une dépense (23/12)
  zone.dataset.id = id;
  document.title = `Papote Admin · ${x.nom}`;
  $('titre-page').textContent = x.nom;
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, {
    valeur: x[champ] ?? '', ...opts, enregistrer: (v) => sauverService({ action: 'modifier', id: x.id, champs: { [champ]: v } }),
  });
  const texteLibre = (libelle, champ, opts) => modif(libelle, x[champ] || null, champ, opts);
  const paiements = donnees.paiementsService || {};
  const champs = [
    modif('Prochaine échéance', null, 'echeance', { valeur: dateChamp(x.echeance), type: 'date', convertir: (v) => (v ? dateSaisie(v) : null) }),
    modif('Renouvellement', null, 'auto', { valeur: x.auto ? 'oui' : 'non', options: [['oui', 'Automatique'], ['non', 'À la main']], convertir: (v) => v === 'oui' }),
    texteLibre('Prix', 'prix', { aide: 'Ex. : 12 € par mois' }),
    modif('Se paie', null, 'paiement', { valeur: x.paiement || 'mois', options: Object.entries(paiements) }),
    texteLibre('Nom', 'nom', { convertir: (v) => { if (!v.trim()) throw new Error('Il manque le nom.'); return v; } }),
    texteLibre('Fournisseur', 'fournisseur', { propositions: vendeursConnus }),
    texteLibre('Sert à', 'sert'),
    texteLibre('Limite', 'limite'),
    texteLibre('Si ça s\'arrête', 'siBloque'),
    modif('Adresse du compte', null, 'lien', {
      type: 'url', aide: 'https://…', convertir: (v) => { if (v.trim() && !/^https:\/\//.test(v.trim())) throw new Error('Une adresse qui commence par https://'); return v.trim(); },
    }),
    texteLibre('Note', 'note', { long: true }),
  ];
  const j = x.echeance ? joursAvant(x.echeance) : null;
  const proche = !x.auto && j != null && j <= SERVICE_PREVENIR_JOURS;
  const siennes = depensesService(x);
  const [derniere] = siennes;
  const DEPENSES_MONTREES = LIGNES_FICHE;
  const menu = menuPoints([
    { libelle: 'Historique des changements', faire: () => { const d = carteHistorique('service', x.id, { traduire: traduireHistorique }); montrerListe('Historique des changements', d); d.open = true; } },
    { section: '' },
    { libelle: 'Retirer de la liste', danger: true, faire: async () => {
      if (!await demander(`Retirer « ${x.nom} » de la liste des services ?`, { oui: 'Retirer', danger: true })) return;
      if (await sauverService({ action: 'retirer', id: x.id }, 'Service retiré', 'Retrait du service…')) location.hash = '#services';
    } },
  ], `Actions pour ${x.nom}`, { menu: true });
  // Trois grands chiffres : l'échéance (ou « seul » quand elle se renouvelle toute seule), le prix, la dernière dépense.
  // « 15 $ par mois » : le montant en grand, le reste dessous. Un prix sans montant lisible reste dans les lignes.
  const montantPrix = String(x.prix || '').match(/\d[\d\s\u202f\u00a0.,]*\s?(?:€|\$|£)/);
  const mPrix = montantPrix ? [null, montantPrix[0], x.prix.replace(montantPrix[0], '').replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toLowerCase())] : null;
  const chiffres = [
    { valeur: x.auto ? 'Auto' : x.echeance ? jourCourt(x.echeance) : 'à noter', texte: x.auto ? 'se renouvelle tout seul' : 'à renouveler', rouge: proche },
    { valeur: mPrix ? mPrix[1].trim() : (x.prix && x.prix.length <= 9 ? x.prix : '—'), texte: mPrix && mPrix[2] ? mPrix[2] : 'prix' },
    { valeur: derniere ? euros(derniere.montant).replace(/,00\s?€/, ' €') : '—', texte: derniere ? `payés le ${jourCourt(derniere.date)}` : (x.etatDepense === 'manque' ? 'pas de dépense' : 'aucune dépense'), rouge: x.etatDepense === 'manque' },
  ];
  const lignes = [
    x.sert ? ['Sert à', x.sert] : null,
    ['Se paie', paiements[x.paiement || 'mois'] || '—'],
    x.prix && !mPrix && x.prix.length > 9 ? ['Prix', x.prix] : null,
    x.limite ? ['Limite', x.limite] : null,
    x.siBloque ? ['Si ça s\'arrête', x.siBloque] : null,
    x.note ? ['Note', x.note] : null,
    x.lien ? ['Compte', 'Ouvrir le compte', x.lien, true] : null,
  ];
  const lignesDepenses = siennes.slice(0, DEPENSES_MONTREES).map((d) => [jour(d.date), `${euros(d.montant)}${d.confirmation ? ', facture attendue' : (d.pieces || []).length || d.justificatif || d.sansFactureVendeur ? '' : ', sans facture'}`, `#depense/${encodeURIComponent(d.id)}`]);
  if (siennes.length > DEPENSES_MONTREES) lignesDepenses.push([`Et ${siennes.length - DEPENSES_MONTREES} plus anciennes`, 'Dans Dépenses', '#compta/depenses']);
  // #ds-depenses : les dépenses du service, lues par les essais (galerie, admin-saisie).
  const listeDepenses = grossesLignes(lignesDepenses);
  if (listeDepenses) listeDepenses.id = 'ds-depenses';
  zone.replaceChildren(
    h('div', { class: 'tete-fiche seul-menu' }, h('h2', {}, x.nom),
      proche ? badge(j < 0 ? 'échéance passée' : `dans ${pluriel(Math.max(j, 0), 'jour')}`, 'ko') : null,
      h('span', { class: 'espace' }), h('div', { class: 'tete-actions no-print' }, menu)),
    x.fournisseur ? h('p', { class: 'sous-fiche muted' }, x.fournisseur) : null,
    // Crédits (SMS, Claude…) : leur solde en haut (lot PK).
    x.credit ? hautCredit(x) : null,
    grosChiffres(chiffres),
    grossesLignes(lignes),
    h('div', { class: 'fg-boutons no-print' },
      h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-service': '', onclick: () => modifierCarte(`Modifier ${x.nom}`, champs.map((c) => c[1])) }, 'Modifier')),
    lignesDepenses.length ? h('h3', { class: 'fg-titre' }, siennes.length > 1 ? 'Ses dépenses' : 'Sa dépense') : null,
    listeDepenses,
  );
  zone.classList.add('fiche-gros');
}

async function sauverAccessoire(donneesAppel, fait = 'Enregistré', attente) {
  const travail = async () => {
    await appeler('gestionAccessoire', donneesAppel);
    donnees = await lireDonnees(true);
  };
  try {
    await (attente ? patienter(attente, travail) : travail());
    afficherTout();
    annoncer(fait);
    return true;
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
    return false;
  }
}

$('dx-annuler').addEventListener('click', () => { location.hash = '#stock/accessoires'; });

// Matériel de bureau : aucune question sur les colis.
for (const nom of ['rayon', 'parEnvoi']) $('f-accessoire')[nom].addEventListener('change', () => {
  const f = $('f-accessoire');
  const bureau = f.rayon.value === 'bureau';
  f.parEnvoi.closest('label').hidden = bureau;
  f.seuil.closest('label').hidden = bureau;
  f.retour.closest('label').hidden = bureau || !f.parEnvoi.value || f.rayon.value === 'emballage';
});
$('f-accessoire').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const quantite = entier(f.quantite.value);
  const seuil = entier(f.seuil.value);
  const prixAchat = enCentimes(f.prixAchat.value);
  if (quantite == null || Number.isNaN(quantite) || Number.isNaN(seuil)) return message(f, 'Quantité illisible : un nombre entier.');
  if (Number.isNaN(prixAchat)) return message(f, 'Prix illisible (ex. 9,90).');
  let lien;
  try { lien = adresseAchat(f.lien.value); } catch (x) { return message(f, x.message); }
  const champs = { nom: f.nom.value, lien, rayon: f.rayon.value, parEnvoi: f.rayon.value === 'bureau' ? '' : f.parEnvoi.value, quantite, seuil, prixAchat: f.gratuit.checked ? null : prixAchat, retour: f.retour.checked && f.rayon.value === 'tablette', gratuit: f.gratuit.checked, note: f.note.value };
  let nouveau = null;
  const ok = await enregistrer(f, async () => {
    nouveau = await appeler('gestionAccessoire', { action: 'ajouter', champs });
  }, 'Article ajouté');
  if (ok) {
    $('d-accessoire').append(f);
    location.hash = nouveau && nouveau.id ? `#accessoire/${encodeURIComponent(nouveau.id)}` : '#stock/accessoires';
  }
});

$('x-stock').addEventListener('click', () => {
  const parId = new Map(donnees.commandes.map((c) => [c.id, c]));
  csv('stock', ['N° de série', 'Modèle', 'Fournisseur', 'État', 'Commande', 'Client', 'SIM', 'Prix d\'achat', 'Achetée le', 'Notes'],
    donnees.stock.map((t) => {
      const c = parId.get(t.commande);
      return [t.numero, t.modele, t.fournisseur, donnees.etats[etatTablette(t)] || t.etat, c ? codeCommande(c.code) : '',
        c ? c.nom || c.email : '', t.sim, csvMontant(t.prixAchat), jour(t.acheteeLe), t.notes];
    }), false);
});

// Batterie relevée par la tablette (en direct si elle est jumelée, sinon le dernier relevé gardé).
const SANTES = { bonne: 'bonne', surchauffe: 'surchauffe', morte: 'morte', surtension: 'surtension', froide: 'trop froide', panne: 'en panne', inconnue: 'inconnue' };
const ilYA = (le) => {
  const min = Math.round((Date.now() - le) / 60000);
  return min < 2 ? "à l'instant" : min < 60 ? `il y a ${min} min` : min < 48 * 60 ? `il y a ${Math.round(min / 60)} h` : `le ${jour(le)}`;
};
function afficherBatterie(t) {
  const b = t.batterie;
  const zone = $('dt-batterie');
  // Le niveau et l'heure sont déjà dans « Derniers relevés » : cette carte ne sert que s'il y a plus à dire.
  zone.hidden = !b || !(b.sante || b.cycles != null || b.temperature != null || t.usure || (b.fuseau && b.fuseau !== 'Europe/Paris'));
  if (zone.hidden) return;
  const infos = [
    b.niveau != null ? `${b.niveau} %${b.enCharge ? ', en charge' : ''}` : null,
    b.sante ? `santé ${SANTES[b.sante] || b.sante}` : null,
    b.temperature != null ? `${String(Math.round(b.temperature * 10) / 10).replace('.', ',')} °C` : null,
    b.cycles != null ? `${b.cycles} cycles` : null,
  ].filter(Boolean).join(' · ');
  const vues = [b.le ? `relevé ${ilYA(b.le)}` : null, b.enLigneLe ? `en ligne ${ilYA(b.enLigneLe)}` : null,
    b.vueLe ? `Mamie vue ${ilYA(b.vueLe)}` : null].filter(Boolean).join(' · ');
  // Fuseau horaire relevé par la tablette : tout sauf Europe/Paris décale la veille et les rappels.
  const fuseau = b.fuseau ? h('p', { class: 'small' }, h('strong', {}, 'Fuseau horaire '), b.fuseau, ' ',
    b.fuseau === 'Europe/Paris' ? null : badge('pas Europe/Paris : veille et rappels décalés', 'ko')) : null;
  zone.replaceChildren(...[
    h('p', { class: 'small' }, h('strong', {}, 'Batterie '), infos || 'pas encore de relevé', t.usure ? ' ' : null, t.usure ? badge(t.usure, 'ko') : null),
    vues ? h('p', { class: 'small muted' }, vues) : null,
    fuseau,
  ].filter(Boolean));
}

// Carte « État de Papote » (functions/surveillance.js, champ etat de gestionDonnees) : une ligne par sujet surveillé,
// point vert (tout va bien), orange (la famille est prévenue, rien à faire tout de suite) ou rouge (à regarder ; un
// e-mail est aussi parti à contact@). Tout est vert : une seule phrase, le détail à un toucher.
let etatDeplie = false;
function blocEtat(zone, etat) {
  zone.hidden = !(etat && Array.isArray(etat.lignes) && etat.lignes.length);
  if (zone.hidden) return;
  const ordre = { panne: 0, attention: 1, ok: 2 };
  const lignes = [...etat.lignes].sort((x, y) => (ordre[x.etat] ?? 1) - (ordre[y.etat] ?? 1));
  const aVoir = lignes.filter((l) => l.etat !== 'ok');
  const ligne = (l) => h('li', { class: `etat-ligne ${l.etat}` },
    h('span', { class: 'etat-point', 'aria-hidden': 'true' }),
    h('span', { class: 'etat-texte' }, h('span', { class: 'etat-titre' }, l.titre),
      h('span', { class: 'etat-detail' }, `${l.etat === 'panne' ? 'À regarder : ' : l.etat === 'attention' ? 'À suivre : ' : ''}${l.texte}`),
      // Les erreurs une par une, en clair (Tanguy 19/12 : le nombre seul ne dit pas quoi réparer).
      l.sujet === 'incidents' ? h('button', { type: 'button', class: 'link small etat-voir', onclick: () => voirIncidents() }, 'Voir les 50 dernières') : null,
      // Bouton donné par le serveur avec la ligne (« Relancer », « J'ai vu, ne coupe pas » : coupe-circuit des dépenses
      // Google, functions/budget.js, 21/12). Responsables de l'admin seulement, comme sur le serveur.
      l.sujet === 'depenses' && l.action && mesDroits().responsable ? h('button', { type: 'button', class: 'link small etat-voir', onclick: () => actionDepenses(l.action) }, l.action.texte) : null));
  const montrees = etatDeplie ? lignes : aVoir;
  const heure = etat.le ? new Date(etat.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '';
  zone.replaceChildren(...[
    h('div', { class: 'carte-tete' }, h('h2', {}, 'État de Papote'), h('span', { class: 'muted small' }, heure ? `vérifié à ${heure}` : '')),
    aVoir.length ? null : h('p', { class: 'etat-resume' }, h('span', { class: 'etat-point ok', 'aria-hidden': 'true' }), 'Tout va bien.'),
    montrees.length ? h('ul', { class: 'etat-lignes' }, ...montrees.map(ligne)) : null,
    aVoir.some((l) => l.etat === 'panne') && mesDroits().responsable ? h('a', { class: 'etat-prevenir', href: '#clients/prevenir' }, 'Prévenir les familles ›') : null,
    lignes.length > aVoir.length ? h('button', { type: 'button', class: 'link small', onclick: () => { etatDeplie = !etatDeplie; blocEtat(zone, etat); } },
      etatDeplie ? 'Masquer ce qui va bien' : `Voir le détail (${lignes.length - aVoir.length} sans souci)`) : null,
  ].filter(Boolean));
}

// Ligne « Dépenses Google » : son bouton. Le serveur fait l'action (gestionBudget), puis la carte est relue : la ligne
// change tout de suite. Échec : fenêtre calme, rien n'a changé, le bouton est toujours là pour réessayer.
async function actionDepenses(action) {
  try {
    await patienter(action.nom === 'vu' ? 'C\'est noté…' : 'Relance…', () => appeler('gestionBudget', { action: action.nom }));
  } catch (e) {
    prevenir(`Rien n'a changé pour l'instant. Réessayez dans un instant.\n\n${messageErreur(e)}`);
    return;
  }
  signalerChangement();
}

// ---------- Erreurs signalées par les applis (incidentsAppels) ----------
// Les 50 dernières, de la plus récente à la plus ancienne : qui (prénom du proche ou la tablette, et sa famille),
// quand, ce qui s'est passé en mots simples, sur quel téléphone. Filtre « Photos » (envois, stockage) et « Appels ».
const RAISONS_INCIDENT = {
  'appli-selecteur': 'Le choix de photo ne s\'est pas ouvert', 'appli-toucher-couvert': 'Un bouton était caché', 'appli-retrait': 'Retrait de la famille vérifié',
  'appli-camera-restee-ouverte': 'Caméra restée ouverte avant une photo',
  reprise: 'Appel coupé puis repris', 'liaison-video': 'Appel : image jamais arrivée', 'video-coupee': 'Appel : image coupée',
  'liaison-audio': 'Appel : son jamais arrivé', 'audio-coupe': 'Appel : son coupé', lent: 'Appel : liaison lente',
  'depart-lent': 'Appel : départ lent', 'retour-camera': 'Appel : caméra pas revenue', retourner: 'Appel : caméra pas retournée',
  'reponse-audio': 'Appel : décroché sans succès', reponse: 'Appel : décroché sans succès', 'camera-audio': 'Appel : caméra ou micro indisponible',
  camera: 'Appel : caméra indisponible', 'camera-sortant': 'Appel : caméra indisponible', 'depart-video': 'Appel vidéo : départ raté',
  'depart-audio': 'Appel : départ raté', 'appel-fige': 'Appel figé', 'image-arretee': 'Appel : image arrêtée', visage: 'Appel : visage pas trouvé',
  'visio-bilan': 'Appel : bilan de l\'image', ice: 'Appel : liaison jamais établie', 'ice-failed': 'Appel : liaison perdue', timeout: 'Appel : pas de réponse',
};
// Erreur de l'appli : le début du texte dit d'où elle vient (famille.js, retour.js, index.html).
const DEBUTS_ERREUR = [
  [/^stockage : /, 'Photo ou vidéo : envoi raté'], [/^photo : /, 'Photo ou vidéo : envoi bloqué'],
  [/^bouton [^:]+ : /, 'Un bouton n\'a pas abouti'], [/^entrée dans l'appli : /, 'Entrée dans l\'appli ratée'],
];
const estAppli = (r) => r === 'erreur-appli' || /^appli-/.test(r);
function sorteIncident(i) {
  const r = String(i.raison || '').replace(/ sans-relais$/, '');
  if (r === 'appli-selecteur' || r === 'appli-camera-restee-ouverte' || (r === 'erreur-appli' && /^(stockage|photo) : /.test(String(i.detail || '')))) return 'photos';
  return estAppli(r) ? 'autre' : 'appels';
}
function telephoneDe(ua) {
  const u = String(ua || '');
  if (!u) return '';
  const os = /iPhone|iPad/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'Mac' : '';
  const nav = /SamsungBrowser/.test(u) ? 'Samsung Internet' : /FBAN|FBAV|FB_IAB|Messenger/.test(u) ? 'Messenger' : /Firefox|FxiOS/.test(u) ? 'Firefox'
    : /Edg/.test(u) ? 'Edge' : /; wv\)/.test(u) ? 'appli' : /CriOS|Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
  return [nav, os].filter(Boolean).join(' sur ') + (/\(hors ligne\)$/.test(u) ? ', hors ligne' : '');
}
// Boîte noire : « vue-photos+feuille-envoi : texte » → l'écran à part, le reste tel quel (c'est ce qu'il faut pour réparer).
function texteIncident(i) {
  const r = String(i.raison || '');
  const sansRelais = / sans-relais$/.test(r);
  const raison = r.replace(/ sans-relais$/, '');
  const brut = String(i.detail || '');
  const m = /^([\w+?-]+) : ([\s\S]*)$/.exec(brut);
  const page = m && estAppli(raison) && raison !== 'erreur-appli' ? m[1] : '';
  const texte = page ? m[2] : brut;
  let titre = RAISONS_INCIDENT[raison];
  let reste = texte;
  if (!titre && raison === 'erreur-appli') {
    const debut = DEBUTS_ERREUR.find(([re]) => re.test(texte));
    titre = debut ? debut[1] : 'Erreur de l\'appli';
    if (debut) reste = texte.replace(debut[0], '');
  }
  return { titre: `${titre || raison || 'Erreur'}${sansRelais ? ' (sans relais)' : ''}`, texte: reste, page };
}
// « 14 h 05 », « hier 21 h 40 », « 12/12 9 h 03 ».
function quandIncident(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  const jour = (x) => new Date(x).toDateString();
  if (jour(ms) === jour(Date.now())) return heure;
  if (jour(ms) === jour(Date.now() - 86400000)) return `hier ${heure}`;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${heure}`;
}
async function lireIncidents() {
  const d = await bdd();
  const snap = await getDocs(query(collection(d, 'incidentsAppels'), orderBy('le', 'desc'), limit(50)));
  const liste = snap.docs.map((x) => { const v = x.data(); return { ...v, le: v.le && v.le.toMillis ? v.le.toMillis() : null }; });
  // Prénom et famille de chaque compte (fiches de membre, que l'admin peut lire), 30 comptes par lecture.
  const uids = [...new Set(liste.map((i) => i.uid).filter(Boolean))];
  const qui = new Map();
  for (let k = 0; k < uids.length; k += 30) {
    const s = await getDocs(query(collectionGroup(d, 'members'), where('uid', 'in', uids.slice(k, k + 30))));
    for (const m of s.docs) {
      const fid = m.ref.parent.parent ? m.ref.parent.parent.id : null;
      if (!qui.has(m.get('uid')) || m.get('role') !== 'tablette') qui.set(m.get('uid'), { nom: m.get('role') === 'tablette' ? 'La tablette' : m.get('name') || 'Un proche', famille: fid ? nomFamille(fid) : '' });
    }
  }
  return liste.map((i) => ({ ...i, qui: qui.get(i.uid) || { nom: i.cote === 'tablette' ? 'La tablette' : 'Compte inconnu', famille: '' }, sorte: sorteIncident(i) }));
}
async function voirIncidents() {
  let liste;
  try {
    liste = await patienter('Lecture des erreurs…', lireIncidents);
  } catch (e) {
    prevenir(`Les erreurs n'ont pas pu être lues.\n\n${messageErreur(e)}`);
    return;
  }
  let filtre = 'tout';
  const corps = h('div', { class: 'incidents' });
  const dessiner = () => {
    const vues = liste.filter((i) => filtre === 'tout' || i.sorte === filtre);
    const n = (f) => liste.filter((i) => f === 'tout' || i.sorte === f).length;
    corps.replaceChildren(
      h('div', { class: 'filtres incidents-filtres', role: 'group' }, ...[['tout', 'Tout'], ['photos', 'Photos'], ['appels', 'Appels']].map(([f, nom]) => h('button', {
        type: 'button', 'aria-pressed': String(filtre === f), class: filtre === f ? 'actif' : '', onclick: () => { filtre = f; dessiner(); },
      }, nom, h('span', { class: 'n' }, String(n(f)))))),
      vues.length ? h('ul', { class: 'incidents-liste' }, ...vues.map((i) => {
        const t = texteIncident(i);
        const quand = quandIncident(i.le);
        return h('li', { class: 'incident' },
          h('div', { class: 'incident-tete' }, h('b', {}, i.qui.nom), i.qui.famille ? h('span', { class: 'muted' }, ` · ${i.qui.famille}`) : null, h('span', { class: 'incident-quand' }, quand)),
          h('div', { class: 'incident-titre' }, t.titre),
          t.texte ? h('div', { class: 'incident-texte' }, t.texte) : null,
          h('div', { class: 'incident-pied muted' }, [telephoneDe(i.navigateur), t.page ? `écran « ${t.page} »` : ''].filter(Boolean).join(' · ')));
      })) : h('p', { class: 'muted' }, filtre === 'tout' ? 'Aucune erreur signalée.' : 'Aucune erreur de ce genre.'));
  };
  dessiner();
  await montrerListe('Erreurs signalées par les applis', corps);
}

// Alertes envoyées aux proches (journal du serveur, 90 derniers jours) : un chiffre par sorte d'alerte, qui ouvre
// la liste datée (Tanguy, 27/10 : « compter chaque alerte pour analyser »). Sur la page de chaque tablette (les
// siennes) ; plus sur l'accueil depuis le 08/12.
function blocAlertes(zone, liste, { titre, avecTablette }) {
  zone.hidden = !donnees.genresAlerte;
  if (zone.hidden) return;
  const jours = donnees.alertesJours || 90;
  const genres = donnees.genresAlerte;
  const parGenre = new Map();
  for (const a of liste) parGenre.set(a.genre, [...(parGenre.get(a.genre) || []), a]);
  const detail = h('ul', { class: 'alertes-liste small', hidden: true });
  let ouvert = null;
  const montrer = (genre) => {
    ouvert = ouvert === genre ? null : genre;
    detail.hidden = !ouvert;
    zone.querySelectorAll('[data-genre]').forEach((s) => { s.classList.toggle('actif', s.dataset.genre === ouvert); s.setAttribute('aria-pressed', String(s.dataset.genre === ouvert)); });
    if (!ouvert) return;
    detail.replaceChildren(...(ouvert === '*' ? liste : parGenre.get(ouvert)).map((a) => {
      const morceaux = [
        ouvert === '*' ? genres[a.genre] || a.genre : null,
        avecTablette && a.fiche ? h('a', { href: `#tablette/${encodeURIComponent(a.fiche)}` }, a.fiche) : null,
        avecTablette ? a.famille : null,
        a.telephones != null ? h('span', { class: 'muted' }, `${a.telephones} téléphone${a.telephones > 1 ? 's' : ''} prévenu${a.telephones > 1 ? 's' : ''}`) : null,
      ].filter(Boolean);
      return h('li', {},
        h('span', { class: 'quand' }, a.le ? new Date(a.le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '?'),
        ...morceaux.flatMap((m, i) => [i ? ' · ' : ' ', m]));
    }));
  };
  // Une ligne par sorte (« Tablette débranchée · 1 ») : touchée, elle déplie la liste datée en dessous.
  const chiffre = (genre, n, texte) => h('button', { type: 'button', class: 'ligne-kv', 'data-genre': genre, 'aria-pressed': 'false', onclick: () => montrer(genre) },
    h('span', {}, texte === 'en tout' ? 'En tout' : String(texte).replace(/^./, (x) => x.toUpperCase())), h('span', { class: 'n' }, String(n)));
  zone.replaceChildren(
    h('div', { class: 'carte-tete' }, h('h2', {}, titre), h('span', { class: 'muted small' }, `${jours} jours`)),
    liste.length
      ? h('div', { class: 'lignes-kv', role: 'group' },
        ...[...parGenre.entries()].sort((x, y) => y[1].length - x[1].length).map(([g, l]) => chiffre(g, l.length, genres[g] || g)),
        chiffre('*', liste.length, 'en tout'))
      : h('p', { class: 'muted small' }, 'Aucune alerte.'),
    detail,
  );
}

// Garde-fous de la tablette (functions/gestion.js, gardeFous) : chaque fois qu'elle s'est remise d'aplomb toute
// seule (écran bloqué, page rechargée, appli relancée, tablette redémarrée), lu dans son journal. Un chiffre par
// sorte, qui ouvre la liste datée (Tanguy, 29/10).
function blocGardeFous(zone, t) {
  const genres = donnees.genresGardeFou;
  zone.hidden = !genres || !t.tabletUid;
  if (zone.hidden) return;
  const liste = t.gardeFous || [];
  const parGenre = new Map();
  for (const g of liste) parGenre.set(g.genre, [...(parGenre.get(g.genre) || []), g]);
  const detail = h('ul', { class: 'alertes-liste small', hidden: true });
  let ouvert = null;
  const montrer = (genre) => {
    ouvert = ouvert === genre ? null : genre;
    detail.hidden = !ouvert;
    zone.querySelectorAll('[data-genre]').forEach((s) => { s.classList.toggle('actif', s.dataset.genre === ouvert); s.setAttribute('aria-pressed', String(s.dataset.genre === ouvert)); });
    if (!ouvert) return;
    detail.replaceChildren(...(ouvert === '*' ? liste : parGenre.get(ouvert)).map((g) => h('li', {},
      h('span', { class: 'quand' }, new Date(g.le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })), ' ',
      ouvert === '*' ? `${genres[g.genre] || g.genre} · ` : '', h('span', { class: 'muted' }, g.texte))));
  };
  // Une pastille par sorte (« Tablette débranchée 1 ») : touchée, elle déplie la liste datée en dessous.
  const chiffre = (genre, n, texte) => h('button', { type: 'button', 'data-genre': genre, 'aria-pressed': 'false', onclick: () => montrer(genre) },
    texte === 'en tout' ? 'En tout' : String(texte).replace(/^./, (x) => x.toUpperCase()), h('span', { class: 'n' }, String(n)));
  zone.replaceChildren(
    h('h2', {}, 'Garde-fous de la tablette'),
    liste.length
      ? h('div', { class: 'filtres', role: 'group' }, chiffre('*', liste.length, 'en tout'),
        ...Object.keys(genres).filter((g) => parGenre.has(g)).map((g) => chiffre(g, parGenre.get(g).length, genres[g])))
      : h('p', { class: 'muted small' }, 'Aucun dans son journal.'),
    h('p', { class: 'muted small' }, 'Comptés dans le journal de la tablette (ses 200 dernières lignes).'),
    detail,
  );
}

// ---------- Agir sur une tablette à distance (page de la tablette) ----------
// Les ordres passent par families/{fid}/commands, comme ceux de l'app famille : le serveur réveille la
// tablette par notification (reveilOrdre), elle exécute et écrit le résultat dans le même document. Un
// ordre coûte quelques Ko à la tablette ; rien n'est ajouté à ses tours réguliers. Les « derniers relevés »
// viennent de sa fiche de membre, qu'elle met à jour avec son signal « en ligne » (rien de plus).

let bddAdmin = null;
// Base Firestore : celle d'origine, ou celle que config/base désigne (bascule en Europe), comme admin.js.
async function bdd() {
  if (bddAdmin) return bddAdmin;
  const app = getApp('admin');
  let d = getFirestore(app);
  try {
    const c = (await getDoc(doc(d, 'config', 'base'))).data() || {};
    if (typeof c.database === 'string' && c.database && c.database !== '(default)') d = getFirestore(app, c.database);
  } catch (e) { console.warn('config/base illisible, base d\'origine gardée', e); }
  bddAdmin = d;
  return d;
}

const heure = (d = new Date()) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const relieeAUneFamille = (t) => !!(t && t.fid && t.tabletUid);

// Ordres disponibles : { type, titre, sous(t), attente (ms avant « pas de réponse »), confirmer(t) → extra ou null }.
const ORDRES = [
  { type: 'restart', titre: 'Redémarrer', sous: () => 'Elle dit quand Papote est revenue', attente: 240_000,
    confirmer: (t) => demanderApp(`Redémarrer ${nomTablette(t)} ?`, 'Elle est indisponible une minute. Un appel en cours serait coupé.', { oui: 'Redémarrer' }).then((ok) => (ok ? {} : null)) },
  { type: 'status', titre: 'État complet maintenant', sous: () => 'Wifi, internet, carte SIM, batterie, version', attente: 120_000 },
  { type: 'journal', titre: 'Lire le journal', sous: () => 'Ses 200 dernières lignes, à l\'instant', attente: 120_000 },
  // Passe « erreurs de manip » (04/12) : ces deux ordres relancent Papote sur la tablette ; un appui par erreur pendant
  // un appel le couperait. Une question d'abord, comme pour « Redémarrer ».
  { type: 'maj', titre: 'Mettre à jour maintenant', sous: (t, m) => (m && m.appVersion ? `Version ${versionEtCanal(m)} installée` : 'Vérifie la version publiée'), attente: 120_000,
    confirmer: (t) => demanderApp(`Mettre à jour ${nomTablette(t)} ?`, 'Si une version plus récente existe, Papote se relance. Un appel en cours serait coupé.', { oui: 'Mettre à jour' }).then((ok) => (ok ? {} : null)) },
  // Canal des versions (08/12) : la tablette cherche aussitôt la version de son nouveau canal. Une tablette de test
  // reçoit les versions publiées avec « publier-mise-a-jour.ps1 -Test » ; chez un client, toujours « normal ».
  { type: 'canal', titre: 'Canal des versions', sous: (t, m) => sousCanal(m), attente: 120_000,
    confirmer: (t) => choisirDansListe(`Canal des versions de ${nomTablette(t)}`, [
      { valeur: 'stable', titre: 'Normal', detail: 'Comme chez les clients : les versions données à toutes les tablettes.' },
      { valeur: 'test', titre: 'Test', detail: 'Reçoit en premier les versions de test. Jamais chez un client.' },
    ], { actuel: canalDe(membreTablette) }).then((canal) => confirmerCanal(t, canal)) },
  { type: 'recharger', titre: 'Recharger l\'écran', sous: () => 'Si l\'écran semble figé, sans redémarrer', attente: 120_000,
    confirmer: (t) => demanderApp(`Recharger l'écran de ${nomTablette(t)} ?`, 'Papote se réaffiche en quelques secondes. Un appel en cours serait coupé.', { oui: 'Recharger' }).then((ok) => (ok ? {} : null)) },
  // Remise en main propre (10/12) : une tablette entrée dans sa famille avant la 2.99.135 (T-003) n'a jamais dit
  // « Bonjour ». À toucher devant la personne : l'écran « Bonjour Emma » et les visages de la famille, 6 s, puis
  // l'accueil. Jamais par-dessus un appel ; une demande de plus de 10 min n'est pas affichée.
  { type: 'bonjour', titre: 'Redire « Bonjour »', sous: () => 'Écran de bienvenue 6 s, pour la remise en main propre', attente: 120_000,
    confirmer: (t) => demanderApp(`Afficher « Bonjour » sur ${nomTablette(t)} ?`, 'L\'écran de bienvenue reste 6 secondes, puis l\'accueil revient.', { oui: 'Afficher' }).then((ok) => (ok ? {} : null)) },
  { type: 'volumes', titre: 'Volumes', sous: (t, m, f) => (f ? `Général ${f.volume ?? 'auto'} · appel ${f.volumeAppel ?? 100} · sonnerie ${f.volumeSonnerie ?? 100}` : 'Général, appel, sonnerie'), choix: true },
  // « Raccrocher » enlevé (Tanguy, 13/12) : pour une personne qui touche l'écran n'importe comment et coupe ses appels.
  // families/{fid}.sansRaccrocher, écrit par l'admin seulement ; la tablette cache ses boutons « Raccrocher » (appel
  // reçu, appel lancé, SOS). « Décrocher » et « Annuler » du SOS restent toujours.
  { type: 'raccrocher', titre: 'Bouton « Raccrocher »', sous: (t, m, f) => (f && f.sansRaccrocher === true ? 'Enlevé : seule la famille raccroche' : 'Affiché sur la tablette pendant les appels'), choix: true },
  { type: 'verrouiller', titre: 'Verrouiller (perdue ou volée)', sous: () => 'Écran « tablette verrouillée », plus rien ne répond ; photos et données gardées', attente: 120_000, danger: true },
  { type: 'deverrouiller', titre: 'Déverrouiller', sous: () => 'Papote revient tel quel sur la tablette', attente: 120_000 },
  { type: 'usine', titre: 'Remettre à zéro', sous: () => 'Réglages d\'usine, tout est effacé', attente: 120_000, danger: true },
];
// Ordres qui exigent le n° de série de la tablette (elle refuse sinon) : l'admin le retape pour confirmer.
const AVEC_SERIE = {
  usine: (t) => `Remettre ${nomTablette(t)} à zéro ?\n\n**Tout est effacé** sur la tablette. Elle revient comme neuve, à réinstaller.`,
  verrouiller: (t) => `Verrouiller ${nomTablette(t)} ?\n\nElle affiche « Cette tablette est verrouillée » et ne reçoit plus d'appels. **Le SOS reste possible.** Les photos de la famille restent gardées.`,
  deverrouiller: (t) => `Déverrouiller ${nomTablette(t)} ?\n\nPapote revient tel quel.`,
};
// Canal de versions remonté par la tablette (fiche de membre, maj.canal) : 'stable', 'test', ou null (version d'avant,
// qui ne le dit pas encore).
const canalDe = (m) => (m && m.maj && (m.maj.canal === 'test' || m.maj.canal === 'stable') ? m.maj.canal : null);
const sousCanal = (m) => (canalDe(m) === 'test' ? 'Test : reçoit les versions de test en premier'
  : canalDe(m) === 'stable' ? 'Normal, comme chez les clients' : 'Normal ou test');
// « 2.99.133, canal normal » ; sans canal remonté, la version seule.
const versionEtCanal = (m) => `${(m && m.appVersion) || 'inconnue'}${canalDe(m) ? `, canal ${canalDe(m) === 'test' ? 'test' : 'normal'}` : ''}`;
// Trait d'union insécable : « T-001 » ne se coupe jamais en fin de ligne dans une fenêtre.
const nomTablette = (t) => (t.ref ? `la tablette ${String(t.ref).replace(/-/g, '\u2011')}` : 'cette tablette');
// Canal choisi dans la liste : une question de plus avant de l'envoyer (Tanguy 19/12, ad02 : « toute action de l'admin :
// fenêtre de confirmation »). Le même canal que l'actuel n'envoie rien.
async function confirmerCanal(t, canal) {
  if (!canal) return null;
  const nom = canal === 'test' ? 'Test' : 'Normal';
  if (canal === canalDe(membreTablette)) {
    await prevenir(`${nomTablette(t).replace(/^./, (c) => c.toUpperCase())} est déjà sur le canal ${nom}. Rien n'est envoyé.`);
    return null;
  }
  const ok = await demanderApp(`Passer ${nomTablette(t)} en ${nom} ?`, canal === 'test'
    ? 'Elle reçoit les versions de test en premier. Un appel en cours serait coupé.'
    : 'Elle reçoit les mêmes versions que les clients. Un appel en cours serait coupé.', { oui: `Passer en ${nom}` });
  return ok ? { canal } : null;
}

// « Vu » sur l'alerte réseau d'une tablette : gardé sur sa fiche de membre (reseauVu, firestore.rules), l'alerte quitte
// l'accueil et ne revient que si le réseau empire (sim.js, reseauAVoir). Depuis l'accueil (menu ⋮) ou sa page.
// Lignes « e-mail perdu » (functions/courriels-perdus.js, lignesAFaire) : mêmes groupes, même ordre que le serveur,
// avec les fiches de chaque groupe pour « Réglé ».
function courrielsAFaire() {
  // Le serveur donne les lignes avec leurs fiches (courrielsLignes, 08/12 : une panne du service d'envoi = une seule
  // ligne en mots simples). Sans cela (serveur d'avant) : les groupes par adresse, refaits ici.
  if (Array.isArray(donnees.courrielsLignes)) {
    const encore = new Set((donnees.courrielsPerdus || []).map((c) => c.id));
    return donnees.courrielsLignes.filter((l) => l.ids.some((id) => encore.has(id)));
  }
  const textes = donnees.courrielsAFaire || [];
  const groupes = new Map();
  for (const c of (donnees.courrielsPerdus || []).filter((x) => x && x.statut === 'a-faire')) {
    if (!groupes.has(c.a)) groupes.set(c.a, []);
    groupes.get(c.a).push(c);
  }
  return [...groupes.values()].map((liste, i) => ({
    texte: textes[i] || `E-mail non reçu par ${liste[0].a}`, ids: liste.map((c) => c.id),
    commande: (liste.find((c) => c.commande) || {}).commande || null,
  }));
}

// Relevé de la banque (25/12) : un débit qui n'attend pas de facture (virement à soi, remboursement de frais…).
// « Annuler » quelques secondes après (relecture admin-8, point 10).
async function ignorerOperation(id, ignoree = true) {
  try {
    await patienter(ignoree ? 'Noté…' : 'Remis…', () => appeler('gestionBanque', { action: 'ignorer', id, ignoree }));
    const b = donnees.banque || { sansFacture: [] };
    if (ignoree) {
      const o = b.sansFacture.find((x) => x.id === id);
      b.sansFacture = b.sansFacture.filter((x) => x.id !== id);
      afficherAccueil();
      afficherBanque();
      proposerAnnuler(async () => {
        await ignorerOperation(id, false);
        if (o && !b.sansFacture.some((x) => x.id === id)) b.sansFacture.push(o);
        afficherAccueil();
        afficherBanque();
      }, 'Noté : pas une dépense');
    }
    // Relu sans bruit : la liste suit aussi ce qui a changé ailleurs.
    lireDonnees(true).then((d) => { donnees = d; afficherTout(); }).catch(() => null);
  } catch (e) {
    prevenir(`Ce n'est pas noté.\n\n${messageErreur(e)}`);
  }
}
function afficherBanque() {
  const b = donnees && donnees.banque;
  const sans = (b && b.sansFacture) || [];
  const n = sans.length;
  const lignes = [!b || !b.dernierImport
    ? 'Pas encore de relevé. Exportez vos opérations de Shine en CSV et ajoutez le fichier ici.'
    : `Opérations lues jusqu'au ${jour(b.jusquAu)}. ${n ? `${n > 1 ? `${n} prélèvements` : '1 prélèvement'} sans facture dans « À faire ».` : 'Chaque prélèvement a sa facture.'}`];
  // Rien n'est sauté en silence : des lignes illisibles au dernier relevé sont dites (relecture admin-8, point 3).
  if (b && b.illisibles) lignes.push(h('strong', { class: 'neg' }, ` ${b.illisibles > 1 ? `${b.illisibles} lignes du dernier relevé n'ont pas pu être lues` : '1 ligne du dernier relevé n\'a pas pu être lue'} : vérifiez-les dans Shine.`));
  $('banque-etat').replaceChildren(...lignes);
  const liste = $('banque-liste');
  liste.hidden = !n;
  liste.replaceChildren(...sans.map((o) => h('li', {},
    h('span', {}, h('strong', {}, euros(-o.montant)), ` ${o.libelle}, le ${jour(o.date)}`),
    h('button', { type: 'button', class: 'link small', onclick: () => ignorerOperation(o.id) }, 'Pas une dépense'))));
}
// Shine exporte en UTF-8 ; un fichier repassé par Excel peut être en Windows-1252 : lu des deux façons.
async function texteDuFichier(fichier) {
  const octets = await fichier.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(octets);
  } catch (e) {
    return new TextDecoder('windows-1252').decode(octets);
  }
}
async function importerReleve(fichier) {
  if (!fichier) return;
  try {
    const texte = await texteDuFichier(fichier);
    const r = await patienter('Lecture du relevé…', () => appeler('gestionBanque', { action: 'importer', texte }));
    donnees = await lireDonnees(true);
    afficherTout();
    const n = (donnees.banque && donnees.banque.sansFacture || []).length;
    const message = `${r.nouvelles ? `${pluriel(r.nouvelles, 'opération')} ajoutée${r.nouvelles > 1 ? 's' : ''}` : 'Relevé déjà ajouté, rien de nouveau'}. ${n ? `${n > 1 ? `${n} prélèvements` : '1 prélèvement'} sans facture dans « À faire »` : 'Chaque prélèvement a sa facture'}`;
    if (r.illisibles) prevenir(`${message}.\n\n${r.illisibles > 1 ? `${r.illisibles} lignes n'ont pas pu être lues` : '1 ligne n\'a pas pu être lue'} : vérifiez-les dans Shine.`);
    else annoncer(message);
  } catch (e) {
    prevenir(`Le relevé n'est pas lu.\n\n${messageErreur(e)}`);
  }
}
for (const id of ['btn-banque', 'btn-banque-2']) $(id).addEventListener('click', () => $('banque-fichier').click());
$('banque-fichier').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; importerReleve(f); });

async function courrielsRegles(ids) {
  try {
    // Une panne peut tenir vingt e-mails sur une ligne : tous notés d'un coup, pas l'un après l'autre.
    await patienter('Ligne notée comme réglée…', () => Promise.all(ids.map((id) => appeler('gestionCourrielTraite', { id }))));
    donnees.courrielsPerdus = (donnees.courrielsPerdus || []).filter((c) => !ids.includes(c.id));
    const restants = courrielsAFaire().length;
    donnees.courrielsAFaire = (donnees.courrielsAFaire || []).slice(0, restants);
    afficherAccueil();
    annoncer('Réglé');
    chargerDonnees().catch(() => null);
  } catch (e) {
    prevenir(`Ce n'est pas noté comme réglé.\n\n${messageErreur(e)}`);
  }
}

async function marquerReseauVu(fid, uid, r, bouton = null) {
  if (bouton) { if (bouton.disabled) return; bouton.disabled = true; boutonCharge(bouton, true); }
  const vu = reseauVuDe(r);
  try {
    await patienter('Alerte réseau notée comme vue…', async () => updateDoc(doc(await bdd(), 'families', fid, 'members', uid), { reseauVu: vu }));
    noterReseauVu(fid, vu);
    annoncer('Alerte vue');
  } catch (e) {
    prevenir(`L'alerte n'est pas notée comme vue.\n\n${messageErreur(e)}`);
  } finally {
    if (bouton) { bouton.disabled = false; boutonCharge(bouton, false); }
  }
}

// Réseau mobile chez le client : état du service, antennes entendues (la plus forte d'abord), alerte éventuelle.
function blocReseau(r, { vu = null, fid = null, uid = null } = {}) {
  if (!r) return null;
  const aVoir = reseauAVoir(r, vu);
  const quand = vu && vu.le ? new Date(vu.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/(^| )1 /, '$11er ') : null;
  let bouton = null;
  if (aVoir && fid && uid) {
    bouton = h('button', { type: 'button', class: 'secondary small-btn no-print', title: 'L\'alerte quitte l\'accueil et ne revient que si le réseau empire',
      onclick: () => marquerReseauVu(fid, uid, r, bouton) }, 'Vu');
  }
  return h('div', { class: 'reseau-mobile' },
    h('h3', {}, 'Réseau mobile chez le client'),
    r.alerte && aVoir ? alerteEnGras(r.alerte, bouton) : null,
    r.alerte && !aVoir ? h('p', { class: 'small' }, r.alerte,
      h('span', { class: 'muted' }, ` · vu${quand ? ` le ${quand}` : ''}, l'alerte ne revient que si le réseau empire`)) : null,
    r.service ? h('p', { class: 'small' }, `Carte SIM : ${r.service}`) : null,
    r.antennes.length
      ? h('ul', { class: 'small' }, ...r.antennes.map((a) => h('li', {}, a.texte, a.utilisee ? h('span', { class: 'muted' }, ' · utilisée') : null)))
      // Carte bloquée : la tablette ne lit plus ses antennes, rien à dire de plus.
      : r.bloquee ? null : h('p', { class: 'muted small' }, 'Aucune antenne listée (position coupée sur la tablette, ou pas encore relevé).'));
}

// Réveil de la tablette (sim.js, modePush) : une ligne lisible, en rouge quand il faut s'en occuper ; rien pour les
// tablettes qui ne l'envoient pas encore.
function lignePush(p) {
  if (!p) return null;
  return h('p', { class: p.alerte ? 'error push-mode' : 'small push-mode' }, `Notifications : ${p.texte}`,
    p.alerte ? ' · push en panne depuis plus de 24 h' : null);
}

// Fiche de membre de la tablette, en direct : en ligne, batterie, carte SIM, version.
function blocReleves(zone, t) {
  if (stopReleves) { stopReleves(); stopReleves = null; }
  membreTablette = null;
  familleTablette = null;
  zone.hidden = !relieeAUneFamille(t);
  $('dt-pli-reseau').hidden = true;
  if (zone.hidden) return;
  zone.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'Lecture de la fiche de la tablette…')));
  const dessiner = () => {
    const m = membreTablette || {};
    const b = m.battery || {};
    const sim = m.sim || null;
    const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v || null);
    const enLigne = ms(m.lastOnline);
    const signal = sim && sim.signal >= 0 ? `${sim.signal} / 4` : null;
    // Forfait de la ligne notée dans le stock (1 Go sinon) ; un seul compteur, celui depuis le dernier renouvellement.
    const ligne = donnees.sims.find((x) => x.id === t.simId);
    const conso = consoForfait(sim, ligne && ligne.go != null ? ligne.go : 1);
    const mo = conso ? conso.mo : null;
    // Une ligne absente (null) ne doit pas s'écrire « null » : replaceChildren écrit tout ce qu'on lui donne.
    // Le souci de réseau en bandeau tout en haut, puis les quatre chiffres ; le détail des antennes est une ligne repliée plus bas.
    const reseau = blocReseau(reseauMobile(sim), { vu: m.reseauVu || null, fid: t.fid, uid: t.tabletUid });
    // L'alerte (p.error) et l'état de la carte restent visibles dans le relevé ; seules les antennes sont repliées plus bas.
    const alerte = reseau && reseau.querySelector(':scope > p.error');
    const souci = alerte ? h('div', { class: 'reseau-mobile alerte-reseau' }, alerte) : null;
    const etatCarte = reseau ? h('div', { class: 'reseau-mobile etat-reseau' }, ...[...reseau.children].filter((x) => x.tagName === 'P' && !x.classList.contains('muted'))) : null;
    const retard = enLigne && Date.now() - enLigne > silenceTolereMs(familleTablette && familleTablette.veille);
    // Espace libre remonté par la tablette (ap10, mini lot 7) : une ligne, et une alerte en haut quand c'est presque plein.
    const place = stockageTablette(m.stockage);
    const plein = place && place.plein
      ? h('div', { class: 'reseau-mobile alerte-reseau' }, h('p', { class: 'error' }, h('strong', {}, 'Stockage presque plein'),
        ` : plus que ${place.libre} libres. Les nouvelles photos et vidéos risquent de ne plus arriver sur la tablette.`))
      : null;
    zone.replaceChildren(...[
      plein,
      souci,
      h('h2', { class: 'sr-only' }, 'En ce moment'),
      h('div', { class: 'card' }, h('div', { class: 'stats tuiles quatre' },
        stat(enLigne ? ilYA(enLigne) : '—', 'dernier signe de vie', retard ? 'ne répond plus ?' : 'en ligne', retard ? 'warn' : null),
        stat(b.level != null ? `${b.level} %` : '—', 'batterie', b.charging ? 'sur le chargeur' : 'débranchée', b.charging === false ? 'warn' : null),
        sim && sim.bloquee ? stat('Carte SIM', texteBloquee(sim).replace('Carte SIM ', ''), null, 'warn') : stat(sim ? (sim.reseau || sim.operateur || 'Carte SIM') : 'Wi-Fi', sim ? [sim.operateur !== sim.reseau ? sim.operateur : null, signal ? `signal ${signal}` : null].filter(Boolean).join(' · ') || 'carte SIM' : 'pas de carte SIM'),
        sim && mo != null
          ? stat(moOuGo(mo), `utilisés sur ${moOuGo(conso.plafondMo)} ${conso.depuis ? `depuis le ${jourCourt(conso.depuis)}` : 'ce mois'}`, `${conso.pc} % du forfait`, conso.pc >= 80 ? 'warn' : null)
          : stat(m.appVersion || '—', 'version de Papote', canalDe(m) ? `canal ${canalDe(m) === 'test' ? 'test' : 'normal'}` : null, canalDe(m) === 'test' ? 'warn' : null)),
      sim && mo != null ? h('p', { class: 'muted small ligne-version' }, `Version de Papote : ${versionEtCanal(m)}`) : null,
      // Où en est la mise à jour, dit par la tablette (téléchargement raté, installation refusée…).
      place ? h('p', { class: `muted small ligne-version${place.plein ? ' warn' : ''}` }, `Stockage : ${place.libre} libres sur ${place.total}`) : null,
      m.maj && m.maj.etat ? h('p', { class: 'muted small ligne-version' }, `Mise à jour : ${m.maj.etat}${ms(m.maj.etatLe) ? ` (${ilYA(ms(m.maj.etatLe))})` : ''}`) : null,
      etatCarte && etatCarte.children.length ? etatCarte : null,
      lignePush(modePush(sim))),
    ].filter(Boolean));
    const antennes = reseau ? reseau.querySelectorAll('li').length : 0;
    const detailReseau = !!reseau && !!reseau.querySelector('ul, p');
    $('dt-pli-reseau').hidden = !detailReseau;
    if (detailReseau) {
      $('dt-n-reseau').textContent = antennes ? pluriel(antennes, 'antenne') : 'détail';
      $('dt-reseau').replaceChildren(reseau, h('p', { class: 'muted small' }, 'Envoyés par la tablette quand elle est en ligne ; la page se met à jour toute seule.'));
    }
    rafraichirSousTitres();
  };
  bdd().then((d) => {
    if ($('dt-releves') !== zone || tabletteOuverte !== t.id) return;
    stopReleves = onSnapshot(doc(d, 'families', t.fid, 'members', t.tabletUid), (snap) => {
      membreTablette = snap.exists() ? snap.data() : {};
      dessiner();
    }, (err) => {
      console.warn('Fiche de la tablette illisible', err);
      zone.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'muted small' }, `Fiche de la tablette illisible (${messageErreur(err)}).`)));
    });
    getDoc(doc(d, 'families', t.fid)).then((snap) => { familleTablette = snap.exists() ? snap.data() : {}; rafraichirSousTitres(); }).catch(() => null);
  });
}

// Relevé quotidien de la carte SIM (15/12, Tanguy : « comprendre en fin de mois où est passé le forfait ») : la tablette
// écrit un petit document par jour, members/{uid}/consoSim/{AAAA-MM-JJ} (ConsoJour.java) : total du jour en Ko rangé
// par appli, les 5 plus grosses applis hors Papote, et le compteur du forfait. Lu une fois à l'ouverture de la page.
const koLisible = (ko) => (ko == null || ko < 0 ? '—' : ko < 1000 ? `${Math.round(ko)} Ko`
  : `${(ko / 1024).toLocaleString('fr-FR', { maximumFractionDigits: ko < 10240 ? 1 : 0 })} Mo`);
const FAMILLES_CONSO = [['papoteKo', 'Papote'], ['googleKo', 'Google'], ['blackviewKo', 'Blackview'], ['systemeKo', 'Android'], ['autresKo', 'Autres']];
const jourLisible = (j) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
// « com.blackview.artorial 6144 » → « artorial 6 Mo » (dernière partie du nom de l'appli, sauf noms en clair).
const appliLisible = (s) => {
  const i = String(s).lastIndexOf(' ');
  const nom = String(s).slice(0, i), ko = Number(String(s).slice(i + 1));
  const court = nom.includes('.') ? nom.split('.').filter((x) => !['com', 'android', 'google', 'apps'].includes(x)).slice(-1)[0] || nom : nom;
  return h('span', { title: nom }, `${court} ${koLisible(ko)}`);
};
// Lisible d'un coup d'œil (Tanguy 15/12 : « à vraiment améliorer », illisible sur téléphone) : un résumé en trois lignes,
// puis une carte par jour : total, jour/nuit, une barre par appli et, quand la tablette l'envoie (heuresKo, 17/12), la
// conso heure par heure en petits bâtons. Plus de grand tableau.
const COULEURS_CONSO = { papoteKo: 'var(--accent)', googleKo: '#d97706', blackviewKo: '#6b7280', systemeKo: '#0f766e', autresKo: '#c4b5fd' };
// Nuit = de 22 h à 7 h (heure de la tablette) ; jour = de 7 h à 22 h. null si la tablette n'envoie pas encore les heures.
function jourNuit(heures) {
  if (!Array.isArray(heures) || !heures.length) return null;
  let jour = 0, nuit = 0;
  heures.forEach((ko, i) => { const v = Math.max(0, Number(ko) || 0); if (i < 7 || i >= 22) nuit += v; else jour += v; });
  return { jour, nuit };
}
function barreConso(j, max) {
  const total = Math.max(1, j.totalKo || 0);
  const largeur = Math.max(2, Math.round(((j.totalKo || 0) / Math.max(1, max)) * 100));
  return h('div', { class: 'conso-barre', style: `width:${largeur}%`, title: FAMILLES_CONSO.map(([k, n]) => `${n} ${koLisible(j[k])}`).join(', ') },
    ...FAMILLES_CONSO.filter(([k]) => (j[k] || 0) > 0).map(([k]) => h('span', { style: `flex:${(j[k] / total).toFixed(4)};background:${COULEURS_CONSO[k]}` })));
}
function heuresConso(heures) {
  // Hauteur en racine carrée : une heure d'appel (100 Mo) n'écrase pas les heures calmes (300 Ko), qui restent visibles.
  const max = Math.sqrt(Math.max(1, ...heures.map((x) => Number(x) || 0)));
  return h('div', { class: 'conso-heures-bloc' },
    h('div', { class: 'conso-heures', 'aria-label': 'Conso heure par heure' },
      ...heures.map((ko, i) => h('span', { class: i < 7 || i >= 22 ? 'nuit' : null, title: `${i} h : ${koLisible(Number(ko))}` },
        h('i', { style: `height:${Math.max(ko > 0 ? 2 : 0, Math.round((Math.sqrt(Math.max(0, Number(ko) || 0)) / max) * 100))}%` })))),
    h('div', { class: 'conso-heures-axe muted small' }, h('span', {}, '0 h'), h('span', {}, '6 h'), h('span', {}, '12 h'), h('span', {}, '18 h'), h('span', {}, '23 h')));
}
function blocConsoSim(t) {
  const pli = $('dt-pli-conso');
  pli.hidden = true;
  if (!relieeAUneFamille(t)) return;
  const id = t.id;
  bdd().then((d) => getDocs(collection(d, 'families', t.fid, 'members', t.tabletUid, 'consoSim'))).then((snap) => {
    if (tabletteOuverte !== id) return;
    const jours = snap.docs.map((x) => ({ jour: x.id, ...x.data() })).sort((a, b) => b.jour.localeCompare(a.jour)).slice(0, 31);
    if (!jours.length) return;
    pli.hidden = false;
    // Période du forfait en cours (cycleDebut du jour le plus récent) : total et moyenne par jour.
    const debut = jours[0].cycleDebut || null;
    const cycle = debut ? jours.filter((j) => j.jour >= debut) : [];
    const totalCycle = cycle.reduce((s, j) => s + (j.totalKo || 0), 0);
    const complets = (cycle.length ? cycle : jours).filter((j) => j.complet);
    const moyenne = complets.length ? complets.reduce((s, j) => s + (j.totalKo || 0), 0) / complets.length : null;
    $('dt-n-conso').textContent = moyenne != null ? `${koLisible(moyenne)} par jour` : pluriel(jours.length, 'jour');
    const plafond = jours[0].plafondMo || 1000;
    const resume = h('div', { class: 'conso-resume' },
      jours[0].cycleMo >= 0 ? h('p', {}, h('strong', {}, moOuGo(jours[0].cycleMo)), ` utilisés sur ${moOuGo(plafond)}`,
        debut ? ` depuis le ${jourLisible(debut)}` : '', ' (compteur du forfait)') : null,
      moyenne != null ? h('p', {}, h('strong', {}, koLisible(moyenne)), ' par jour en moyenne, soit ', h('strong', {}, `≈ ${moOuGo(Math.round(moyenne * 30 / 1024))}`), ' sur 30 jours') : null,
      debut ? h('p', { class: 'muted small' }, `Relevé jour par jour depuis le début du forfait : ${koLisible(totalCycle)} en ${pluriel(cycle.length, 'jour')}.`) : null);
    const legende = h('p', { class: 'conso-legende small' }, ...FAMILLES_CONSO.map(([k, n]) => h('span', {}, h('i', { style: `background:${COULEURS_CONSO[k]}` }), n)));
    const max = Math.max(...jours.map((j) => j.totalKo || 0));
    const cartes = jours.map((j) => {
      const jn = jourNuit(j.heuresKo);
      return h('li', { class: 'conso-jour' },
        h('div', { class: 'conso-jour-tete' },
          h('span', {}, jourLisible(j.jour), j.complet ? null : h('span', { class: 'muted' }, ' (en cours)')),
          h('strong', {}, koLisible(j.totalKo))),
        barreConso(j, max),
        jn ? h('p', { class: 'small' }, 'Jour (7 h-22 h) ', h('strong', {}, koLisible(jn.jour)), ' · Nuit ', h('strong', {}, koLisible(jn.nuit))) : null,
        jn ? heuresConso(j.heuresKo) : null,
        (j.top || []).length ? h('p', { class: 'muted small' }, 'Hors Papote : ', ...(j.top || []).flatMap((x, i) => (i ? [' · ', appliLisible(x)] : [appliLisible(x)]))) : null);
    });
    // « Copier le relevé » (Tanguy, 15/12 : il veut pouvoir l'envoyer) : tout le relevé en texte, une ligne par jour.
    const texteReleve = () => [
      resume.textContent ? [...resume.querySelectorAll('p')].map((p) => p.textContent).join('\n') : null,
      ...jours.map((j) => { const jn = jourNuit(j.heuresKo); return `${jourLisible(j.jour)}${j.complet ? '' : ' (en cours)'} : ${koLisible(j.totalKo)} (${
        FAMILLES_CONSO.map(([k, n]) => `${n} ${koLisible(j[k])}`).join(', ')})${jn ? ` ; jour ${koLisible(jn.jour)}, nuit ${koLisible(jn.nuit)}` : ''}${(j.top || []).length ? ` ; applis : ${
        j.top.map((x) => { const i = String(x).lastIndexOf(' '); return `${String(x).slice(0, i)} ${koLisible(Number(String(x).slice(i + 1)))}`; }).join(', ')}` : ''}${
        Array.isArray(j.heuresKo) ? `\n  par heure (Ko) : ${j.heuresKo.map((x, i) => `${i} h ${x}`).join(', ')}` : ''}`; }),
    ].filter(Boolean).join('\n');
    const copier = h('button', { type: 'button', class: 'secondary small' }, 'Copier le relevé');
    copier.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(texteReleve()); copier.textContent = 'Relevé copié'; } catch (_) { copier.textContent = 'Copie impossible'; }
      setTimeout(() => { copier.textContent = 'Copier le relevé'; }, 3000);
    });
    $('dt-conso').replaceChildren(
      resume,
      legende,
      h('ul', { class: 'conso-jours' }, ...cartes),
      copier,
      h('p', { class: 'muted small' }, 'Seulement ce qui passe par la carte SIM (le Wi-Fi ne compte pas). « Papote » regroupe appels vidéo, photos, vidéos et messages : Android ne les sépare pas. La tablette envoie son relevé toutes les 6 h environ.'));
  }).catch((err) => console.warn('Relevé SIM illisible', err));
}

// Les sous-titres des boutons (version installée, volumes) suivent les relevés.
function rafraichirSousTitres() {
  const zone = $('dt-agir-menu');
  const t = donnees && donnees.stock.find((x) => x.id === tabletteOuverte);
  if (!t) return;
  zone.querySelectorAll('button[data-ordre]:not(:disabled) small').forEach((el) => {
    const o = ORDRES.find((x) => x.type === el.parentElement.dataset.ordre);
    if (o) el.textContent = o.sous(t, membreTablette, familleTablette);
  });
}

// Boutons d'action, chacun avec son retour visible : « Un instant… » puis le résultat daté (ou « pas de réponse »).
function blocAgir(zone, t) {
  if (stopOrdre) { stopOrdre(); stopOrdre = null; }
  clearTimeout(minuterieOrdre);
  // Les ordres à distance sont rangés dans le menu « Actions » en haut de la page ; cette carte n'apparaît que
  // pour montrer leur réponse (ou la saisie des volumes, ou le journal).
  zone.hidden = true;
  $('dt-agir-menu').replaceChildren();
  if (!relieeAUneFamille(t)) return;
  // Réponse d'une action : toujours dans une fenêtre (Tanguy 19/12, ad02 : « ça devrait charger à l'écran dans la popup »,
  // « enlève les bandeaux »). Fenêtre fermée pendant l'attente : la réponse en rouvre une dès qu'elle arrive.
  const detail = h('div', { hidden: true });
  const choix = h('div', { class: 'choix-ordre', hidden: true });
  const boutons = new Map();
  const occuper = (actif) => boutons.forEach((b) => { b.disabled = actif; });
  let suivi = null; // fenêtre qui suit l'action en cours (suivreAction)
  let titreSuivi = `Tablette ${t.ref || ''}`.trim();
  // texte : « **Titre** (heure) suite » ; en attente, tout devient la phrase sous le titre de l'action.
  const montrer = (texte, classe) => {
    const etat = classe === 'ok' || classe === 'ko' ? classe : 'en-attente';
    const m = /^\*\*(.+?)\*\*\s*(?:\([^)]*\))?\s*([\s\S]*)$/.exec(texte) || [null, '', texte];
    const contenu = etat === 'en-attente'
      ? { texte: `${m[1]} ${m[2]}`.replace(/\*\*/g, '').replace(/\s*\n\s*/g, ' ').trim() }
      : { titre: m[1].replace(/^[✓✗]\s*/, ''), texte: m[2].trim() }; // **mot** gardé : en gras dans la fenêtre
    if (!suivi || !suivi.ouverte()) suivi = suivreAction(titreSuivi, '');
    suivi.maj(contenu, etat);
  };
  const ouvrirSuivi = (titre) => { titreSuivi = titre; suivi = suivreAction(titre, ''); };
  // Menu allégé (11/12, « il y a trop d'actions ») : ce qui sert souvent en vue, dans l'ordre d'usage ; le dépannage
  // et le dangereux derrière une ligne chacun (dialogue.js, data-groupe).
  const COURANTS = ['maj', 'canal', 'bonjour', 'restart'];
  const DEPANNAGE = ['status', 'journal', 'recharger', 'volumes'];
  const PERDUE = ['verrouiller', 'deverrouiller', 'usine'];
  const ordres = (types) => types.map((type) => ORDRES.find((o) => o.type === type)).filter(Boolean).map(bouton);
  const bouton = (o) => {
    const b = h('button', { type: 'button', class: o.danger ? 'danger' : null, 'data-ordre': o.type },
      o.titre, h('small', {}, o.sous(t, membreTablette, familleTablette)));
    if (o.type === 'usine' && !['revenue', 'perdue', 'a-reparer', 'hors-service'].includes(t.etat)) {
      b.disabled = true;
      b.querySelector('small').textContent = 'Seulement une tablette revenue, perdue, à réparer ou hors service';
    }
    b.addEventListener('click', () => lancerOrdre(o, b));
    boutons.set(o.type, b);
    return b;
  };
  // Tablette volée : un seul geste coupe son identité (fonction tabletteVolee, functions/tablette-volee.js).
  const volee = h('button', { type: 'button', class: 'danger', 'data-volee': '' },
    'Tablette volée : tout couper', h('small', {}, 'Verrouille (ou efface), sort de la famille, désactive ses comptes'));
  volee.addEventListener('click', () => couperTablette(volee));
  boutons.set('volee', volee);
  // Un seul menu ⋮ sur la fiche (relecture à neuf 30/12 : « Actions ▾ » et ⋮ côte à côte) : les ordres à distance,
  // puis ce qui touche la fiche elle-même (historique, fichiers, état) dans un groupe ; le ⋮ de la fiche est caché
  // (#dt-actions), chaque ligne de ce groupe touche la sienne.
  const lignesFiche = [...$('dt-actions').querySelectorAll('.menu-points-liste > button.menu-points-item')];
  const groupeFiche = lignesFiche.length ? h('div', { 'data-groupe': 'La fiche', 'data-detail': 'Historique, fichiers, état de la tablette' },
    ...lignesFiche.map((b) => {
      const texte = b.firstChild.textContent;
      const p = h('button', { type: 'button', class: b.classList.contains('danger') ? 'danger' : null }, texte);
      p.addEventListener('click', () => [...$('dt-actions').querySelectorAll('.menu-points-item')].find((x) => x.firstChild.textContent === texte)?.click());
      return p;
    })) : null;
  const menu = h('div', { class: 'menu-actions', 'data-titre': `Actions pour ${nomTablette(t)}` },
    ...ordres(COURANTS),
    h('div', { 'data-groupe': 'Dépannage', 'data-detail': 'État complet, journal, écran figé, volumes' }, ...ordres(DEPANNAGE)),
    groupeFiche,
    h('div', { 'data-groupe': 'Perdue ou volée', 'data-detail': 'Verrouiller, remettre à zéro, tout couper', 'data-danger': '' }, ...ordres(PERDUE), volee));
  $('dt-agir-menu').append(menu);
  menusDansLaPage($('dt-agir-menu'));
  zone.replaceChildren(choix, detail);

  async function lancerOrdre(o, b) {
    detail.hidden = true;
    if (o.type === 'volumes') return choisirVolumes();
    if (o.type === 'raccrocher') return reglerRaccrocher(b);
    let extra = {};
    if (o.confirmer) {
      extra = await o.confirmer(t);
      if (!extra) return;
    }
    if (AVEC_SERIE[o.type]) {
      const serie = t.numero || t.serieAndroid;
      if (!serie) { prevenir(`Il manque le n° de série de ${nomTablette(t)}.\n\nNotez-le sur sa fiche : la tablette l\'exige pour « ${o.titre} ».`); return; }
      const saisi = await saisir(`${AVEC_SERIE[o.type](t)}\nPour confirmer, tapez **${t.ref || serie}**.`, '', { oui: o.titre });
      if (saisi == null) return;
      if ((saisi || '').trim().toUpperCase() !== String(t.ref || serie).toUpperCase()) { prevenir('Ce n\'est pas le bon numéro.\n\nRien n\'a été fait.'); return; }
      extra = { serie };
    }
    await envoyer(o, b, o.type === 'journal' ? 'status' : o.type, extra);
  }

  // Ordre verrouiller (ou usine) envoyé AVANT de sortir la tablette de sa famille, fiches membre supprimées, compte
  // des appels désactivé, jetons révoqués, clé App Check retirée, fiche « perdue » ; le compte de la tablette est
  // désactivé dès qu'elle a exécuté l'ordre. Le serveur cherche la tablette par son n° de série Android.
  async function couperTablette(b) {
    detail.hidden = true;
    if (!t.serieAndroid) { prevenir(`Il manque le n° de série de ${nomTablette(t)}.\n\nNotez-le sur sa fiche : la tablette l'exige pour tout couper.`); return; }
    const effacer = await demander(`Effacer aussi tout le contenu de ${nomTablette(t)} ?\n\nSi vous comptez la retrouver, la verrouiller suffit.`, { oui: 'Tout effacer', non: 'Verrouiller seulement', danger: true });
    if (effacer === null) return; // croix, fond ou Échap : rien
    const saisi = await saisir(`Tout couper sur ${nomTablette(t)} ?\n\nElle ${effacer ? 'est effacée' : 'se verrouille'} et sort de sa famille. **Il faudra la réinstaller.**\nPour confirmer, tapez **${t.ref || t.serieAndroid}**.`, '', { oui: 'Tout couper' });
    if (saisi == null) return;
    if ((saisi || '').trim().toUpperCase() !== String(t.ref || t.serieAndroid).toUpperCase()) { prevenir('Ce n\'est pas le bon numéro.\n\nRien n\'a été fait.'); return; }
    occuper(true);
    boutonCharge(b, true);
    ouvrirSuivi('Tout couper');
    montrer(`**Un instant…** (demandé à ${heure()})`, 'en-attente');
    try {
      const r = await appeler('tabletteVolee', { serie: t.serieAndroid, effacer: effacer === true });
      const morceaux = [
        r.ordre ? `ordre « ${effacer ? 'Remettre à zéro' : 'Verrouiller'} » envoyé` : 'aucun ordre (tablette déjà hors famille)',
        `${r.membres || 0} fiche(s) membre supprimée(s)`,
        `${(r.desactives || []).length} compte(s) désactivé(s)`,
        `${r.cles || 0} clé(s) App Check retirée(s)`,
        'fiche passée en « Perdue »',
      ];
      boutonCharge(b, false);
      montrer(`**✓ C'est fait** (${heure()})\n${morceaux.map((m) => `• ${m.replace(/^./, (x) => x.toUpperCase())}`).join('\n')}${r.attente ? `\n${r.attente}` : ''}${(r.erreurs || []).length ? `\n**À vérifier** : ${r.erreurs.join(' ; ')}` : ''}\n**Carte SIM** : ${r.ordre ? 'gardez-la active tant que la tablette n\'est pas verrouillée (sa page le dira), puis arrêtez-la chez l\'opérateur.' : 'arrêtez-la chez l\'opérateur.'}`, 'ok');
      signalerChangement();
    } catch (err) {
      occuper(false);
      boutonCharge(b, false);
      montrer(`**✗ Pas coupée**\n${messageErreur(err)}`, 'ko');
    }
  }

  async function envoyer(o, b, type, extra) {
    occuper(true);
    boutonCharge(b, true);
    const demandeA = heure();
    const quoi = o.type === 'canal' ? `Passer en ${extra.canal === 'test' ? 'Test' : 'Normal'}` : o.titre;
    ouvrirSuivi(quoi);
    montrer(`**Un instant…** (${demandeA}) la tablette se réveille. Jusqu'à ${Math.round((o.attente || 120_000) / 60_000)} min.`, 'en-attente');
    let ref = null;
    try {
      const d = await bdd();
      const uid = getAuth(getApp('admin')).currentUser.uid;
      ref = doc(collection(d, 'families', t.fid, 'commands'));
      await setDoc(ref, { type, target: t.tabletUid, createdBy: uid, createdAt: serverTimestamp(), state: 'pending', ...extra });
      // Marqueur de changement de la famille : une tablette d'avant la 2.99.99 ne relit ses ordres qu'à ce signal.
      await updateDoc(doc(d, 'families', t.fid), { rev: increment(1) }).catch(() => null);
    } catch (err) {
      occuper(false);
      boutonCharge(b, false);
      montrer(`**✗ Pas envoyé à la tablette**\n${messageErreur(err)}`, 'ko');
      return;
    }
    const fini = (texte, classe) => {
      if (stopOrdre) { stopOrdre(); stopOrdre = null; }
      clearTimeout(minuterieOrdre);
      occuper(false);
      boutonCharge(b, false);
      montrer(texte, classe);
    };
    clearTimeout(minuterieOrdre);
    minuterieOrdre = setTimeout(() => {
      fini(`**Pas de réponse après ${Math.round((o.attente || 120_000) / 60_000)} min**\nLa tablette est peut-être éteinte ou sans réseau. Elle le fera dès qu'elle se reconnecte.`, 'ko');
    }, o.attente || 120_000);
    stopOrdre = onSnapshot(ref, async (snap) => {
      const c = snap.data();
      if (!c || c.state === 'pending') return;
      if (c.state === 'running') { montrer(`**La tablette redémarre…** (${heure()})\nLa réponse s'affiche quand Papote est revenue.`, 'en-attente'); return; }
      const ok = c.state === 'done';
      // Réponse de la tablette redite simplement (ad03, Tanguy 19/12 : plus de message brut).
      const r = reponseTablette(o.type, c.result, ok);
      let texte = r.texte;
      if (o.type === 'journal' && ok) texte = await montrerJournal(texte);
      fini(`**${r.titre}** (${heure()})\n${texte}`, ok ? 'ok' : 'ko');
      deleteDoc(ref).catch(() => null); // résultat affiché : l'ordre n'a plus besoin d'être gardé
    }, (err) => fini(`**✗ Réponse illisible**\n${messageErreur(err)}`, 'ko'));
  }

  // Journal : la tablette vient de l'envoyer avec son état (ordre « status »), on le lit dans families/{fid}/logs.
  async function montrerJournal(etat) {
    try {
      const d = await bdd();
      const snap = await getDoc(doc(d, 'families', t.fid, 'logs', t.tabletUid));
      const lignes = snap.exists() ? snap.get('lines') || '' : '';
      const quand = snap.exists() && snap.get('updatedAt') && snap.get('updatedAt').toDate ? snap.get('updatedAt').toDate() : null;
      detail.hidden = false;
      zone.hidden = false;
      detail.replaceChildren(
        h('p', { class: 'small muted' }, `Journal de la tablette${quand ? ` (envoyé le ${quand.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })})` : ''} · ${lignes ? lignes.split('\n').length : 0} lignes, la plus récente en bas.`),
        h('pre', { class: 'journal-tablette' }, lignes || 'Journal vide.'));
      return `${etat}\nLe journal est affiché sous le titre de la fiche.`;
    } catch (err) {
      return `${etat}\nLe journal n'a pas pu être lu. ${messageErreur(err)}`;
    }
  }

  // Bouton « Raccrocher » de la tablette : enlevé ou remis, sur une question. La tablette relit le réglage à la
  // notification (rev), comme les volumes. Les fins automatiques d'appel ne changent pas.
  async function reglerRaccrocher(b) {
    const f = familleTablette || {};
    const enleve = f.sansRaccrocher === true;
    const ok = await demander(enleve
      ? `Remettre « Raccrocher » sur ${nomTablette(t)} ?\n\nLe bouton revient pendant les appels.`
      : `Enlever « Raccrocher » de ${nomTablette(t)} ?\n\nSeul le proche pourra couper un appel. Un appel sans réponse s'arrête toujours seul.`,
    { oui: enleve ? 'Remettre' : 'Enlever' });
    if (!ok) return;
    boutonCharge(b, true);
    try {
      const d = await bdd();
      await updateDoc(doc(d, 'families', t.fid), { sansRaccrocher: !enleve, rev: increment(1) });
      familleTablette = { ...f, sansRaccrocher: !enleve };
      rafraichirSousTitres();
      montrer(`**✓ C'est fait** (${heure()})\nBouton « Raccrocher » ${enleve ? 'remis' : 'enlevé'}. La tablette l'applique dans un instant.`, 'ok');
    } catch (err) {
      montrer(`**✗ Pas enregistré**\n${messageErreur(err)}`, 'ko');
    } finally {
      boutonCharge(b, false);
    }
  }

  // Volumes (10 à 100) : mêmes réglages que la famille (families/{fid}.volume…), la tablette les relit au réveil.
  // Volumes : la même fenêtre « Modifier » que les autres lignes (Tanguy 25/12), trois champs, « Enregistrer ».
  function choisirVolumes() {
    const f = familleTablette || {};
    return modifierDansFenetre(`Volumes de ${nomTablette(t)}`, [
      { nom: 'volume', libelle: 'Général', valeur: f.volume, mode: 'numeric', aide: 'auto' },
      { nom: 'volumeAppel', libelle: 'Appel', valeur: f.volumeAppel ?? 100, mode: 'numeric' },
      { nom: 'volumeSonnerie', libelle: 'Sonnerie', valeur: f.volumeSonnerie ?? 100, mode: 'numeric' },
    ], async (valeurs) => {
      const champs = { rev: increment(1) };
      for (const [cle, brut] of Object.entries(valeurs)) {
        if (String(brut).trim() === '') continue;
        const v = Number(String(brut).trim());
        if (!Number.isInteger(v) || v < 10 || v > 100) { prevenir('Chaque volume va de 10 à 100.\n\nLaissez « Général » vide pour le réglage automatique.'); return false; }
        champs[cle] = v;
      }
      try {
        const d = await bdd();
        await updateDoc(doc(d, 'families', t.fid), champs);
        familleTablette = { ...f, ...champs, rev: undefined };
        rafraichirSousTitres();
        montrer(`**✓ C'est fait** (${heure()})\nVolumes enregistrés. La tablette les applique dans un instant.`, 'ok');
        return true;
      } catch (err) {
        montrer(`**✗ Volumes pas enregistrés**\n${messageErreur(err)}`, 'ko');
        return false;
      }
    });
  }
}

// Page d'une tablette : informations, achat, documents, historique.
let tabletteOuverte = null;
function ouvrirTablette(id) {
  location.hash = `#tablette/${encodeURIComponent(id)}`;
}
// Lien vers la page d'une famille (son nom), ou rien si la famille n'est pas connue.
function lienFamille(fid) {
  const f = fid && (donnees.familles || []).find((x) => x.id === fid);
  return f ? h('a', { href: `#clients/familles/${encodeURIComponent(fid)}` }, f.nom || f.name || 'Famille') : null;
}

function remplirTablette(id) {
  const t = donnees.stock.find((x) => x.id === id);
  if (!t) {
    $('dt-titre').textContent = 'Tablette introuvable';
    $('dt-infos').replaceChildren(h('p', {}, 'Elle a peut-être été supprimée.'));
    return;
  }
  // Même tablette déjà affichée : ne pas effacer ce qui est en cours de saisie.
  const f = $('f-tablette');
  tabletteOuverte = t.id;
  f.dataset.charge = t.id;
  const nom = [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'sans nom';
  $('dt-titre').textContent = t.ref || `Tablette ${nom}`;
  const etatAffiche = etatTablette(t);
  $('dt-etat').replaceChildren(badge(donnees.etats[etatAffiche] || etatAffiche, classeEtat(etatAffiche)));
  document.title = `Papote Admin · Tablette ${t.ref || ''}`.trim();
  const c = t.commande && donnees.commandes.find((x) => x.id === t.commande);
  // Chaque information se modifie seule (petit crayon) ; l'état change par les boutons d'action.
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  const changerTablette = (champs) => enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs }));
  // Tablette d'une commande (chez le client ou sur le départ) : changer sa carte SIM ou son n° de série demande un
  // « Changer » (Tanguy 09/12) ; l'achat, le modèle et les notes restent en un geste. Tout se défait par « Annuler ».
  const confirmerTablette = (libelle) => (c ? `Changer « ${libelle} » ?\n\nCette tablette est celle de ${c.nom || c.email || 'un client'} (commande ${codeCommande(c.code)}).` : null);
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { ...opts,
    enregistrer: (v) => changerTablette({ [champ]: v }) });
  // Carte SIM : une ligne du registre libre (avec numéro ou ICCID), ou l'ancienne saisie gardée telle quelle.
  const simsPossibles = donnees.sims.filter((l) => l.id === t.simId || (!l.tablette && l.statut !== 'resiliee' && (l.numero || l.iccid)));
  const actions = actionsTablette(t, c);
  const infos = $('dt-infos');
  if (!(infos.dataset.id === t.id && saisieEnCours(infos))) {
    infos.dataset.id = t.id;
    // Fiche « en gros » (Tanguy 29/12) : une seule liste de lignes utiles, puis « Modifier » avec seulement ce qui se
    // modifie encore. Chez le client, la tablette ne change plus d'achat, de modèle ni de n° de série.
    const partie = ['envoyee', 'chez-client', 'en-retour'].includes(t.etat);
    const champAchat = fichesAchetees(t).length
      // Fiche créée à l'installation faute d'achat « En stock » : on choisit la tablette achetée qu'elle est
      // vraiment (la fiche de l'achat prend le T-0… et le n° de série, celle-ci disparaît).
      ? ligneModifiable('Achat', null, {
        valeur: '', options: [['', 'Choisir la tablette achetée…'], ...fichesAchetees(t).map((x) => [x.id, libelleAchetee(x)])],
        enregistrer: (v) => (v ? enregistrerTablette(async () => {
          await appeler('gestionParcours', { type: 'lier', id: v, ref: t.ref });
          $('f-tablette').dataset.charge = '';
          ouvrirTablette(v);
        }, `${t.ref} rattachée à son achat`, 'Rattachement à l\'achat…') : Promise.resolve(false)),
      })
      : modif('Achat', null, 'depense', { valeur: t.depense || '', liste: listeAchats(), convertir: (v) => v || null });
    const champSim = ligneModifiable('Carte SIM', null, {
      valeur: t.simId || (t.sim ? 'ancienne' : ''), confirmer: confirmerTablette('Carte SIM'),
      options: [['', 'Aucune'], ...(t.sim && !t.simId ? [['ancienne', `${t.sim} (ancienne saisie)`]] : []),
        ...simsPossibles.map((l) => [l.id, [l.numero || `ICCID\u00a0${fin4(l.iccid)}`, l.operateur, donnees.statutsSim[l.statut]].filter(Boolean).join(' · ')])],
      // La fiche relue au moment d'enregistrer (après un premier changement, « Annuler » part de la carte actuelle).
      enregistrer: (v) => enregistrerTablette(async () => {
        if (v === 'ancienne') return;
        const tt = donnees.stock.find((x) => x.id === t.id) || t;
        if (v) await appeler('gestionSim', { action: 'modifier', id: v, champs: { tablette: t.id } });
        else if (tt.simId) await appeler('gestionSim', { action: 'modifier', id: tt.simId, champs: { tablette: null } });
        else if (tt.sim) await appeler('gestionStock', { action: 'modifier', id: t.id, champs: { sim: null, simOperateur: null, simCout: null } });
      }),
      // L'ancienne saisie libre (« ancienne ») ne se remet pas : pas d'« Annuler » quand on en part.
      annulable: !(t.sim && !t.simId),
    });
    const champsModifier = [
      ...(partie || ['perdue', 'hors-service'].includes(t.etat) ? [] : [
        champAchat,
        modif('N° de série', null, 'numero', { valeur: t.numero || t.serieAndroid, confirmer: confirmerTablette('N° de série') }),
        modif('Modèle', null, 'modele', { valeur: t.modele })]),
      ...(['perdue', 'hors-service'].includes(t.etat) ? [] : [champSim]),
      modif('Notes', null, 'notes', { valeur: t.notes, long: true }),
    ];
    const famille = DISPONIBLES.includes(t.etat) && dansUneFamille(t) ? pasAVendre(t) : t.fid ? lienFamille(t.fid) : null;
    const lienSim = t.simId ? `#sim/${encodeURIComponent(t.simId)}` : null;
    const simTexte = (() => { const l = t.simId && donnees.sims.find((x) => x.id === t.simId); return l ? [l.numero || `ICCID\u00a0${fin4(l.iccid)}`, l.operateur].filter(Boolean).join(', ') : t.sim || null; })();
    const texteDe = (v) => (v instanceof Node ? v.textContent : v);
    const lignes = [
      famille ? ['Famille', texteDe(famille), famille instanceof Node && famille.tagName === 'A' ? famille.getAttribute('href') : null] : null,
      c && (c.nom || c.email) ? ['Client', c.nom || c.email, c.email ? `#client/${encodeURIComponent(c.email.toLowerCase())}` : null] : null,
      c ? ['Commande', `${codeCommande(c.code)}${c.offerte ? ' (offerte)' : ''}`, `#commande/${encodeURIComponent(c.id)}`] : null,
      ['Carte SIM', simTexte || 'aucune', lienSim],
      ligneVerrou(t),
      ['N° de série', t.numero || t.serieAndroid || 'pas encore noté'],
      (() => { const v = t.fid ? simVue(t.fid) : null; return v && v.sim && v.sim.reseau ? ['Réseau', `${v.sim.reseau}${v.sim.signal >= 0 ? `, signal ${v.sim.signal} sur 4` : ''}`] : null; })(),
      t.modele ? ['Modèle', t.modele] : null,
      t.notes ? ['Notes', t.notes] : null,
    ].filter(Boolean);
    const vente = ligneVente(t);
    const installation = ligneInstallation(t);
    infos.replaceChildren(...[
      h('div', { class: 'fg-lignes' }, ...lignes.map(([k, v, lien]) => h(lien ? 'a' : 'div', { class: 'fg-ligne', href: lien || null },
        h('span', { class: 'fg-libelle' }, k), h('b', { class: classeValeur(v) }, v), lien ? h('span', { class: 'fg-fleche', 'aria-hidden': 'true' }, '›') : null))),
      vente || installation ? h('div', { class: 'card' }, vente, installation) : null,
      h('div', { class: 'fg-boutons no-print' }, h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-tablette': '',
        onclick: () => modifierCarte(partie ? 'Modifier' : 'Modifier la tablette', champsModifier.map((x) => x[1])) }, 'Modifier')),
      articlesDe(t).length ? h('h3', { class: 'fg-titre' }, TITRE_ARTICLES[t.etat] || 'Accessoires') : null,
      articlesDe(t).length ? grossesLignes(articlesDe(t).map(([nom, n]) => [nom, n])) : null,
    ].filter(Boolean));
    infos.classList.remove('deux-colonnes', 'egales');
    document.querySelector('[data-panneau="tablette"]').classList.add('fiche-gros');
  }
  $('dt-frise').replaceChildren(...[friseTablette(t), actions.carte].filter(Boolean));
  // Changements faits dans l'admin : gardés tant que c'est la même tablette (la carte ne se referme pas à chaque relecture).
  const changements = $('dt-changements');
  if (changements.dataset.id !== t.id) { changements.dataset.id = t.id; changements.replaceChildren(carteHistorique('tablette', t.id, { traduire: traduireHistorique })); }
  afficherDocumentsTablette(t);
  // Relevés en direct et actions à distance : redessinés seulement si on change de tablette (un ordre en
  // cours garde son retour affiché quand les données se relisent).
  $('dt-actions').replaceChildren(actions.menu); // avant le menu des ordres, qui reprend ses lignes
  const cleAgir = [t.id, t.fid || '', t.tabletUid || '', t.etat || ''].join('|');
  if ($('dt-agir').dataset.id !== cleAgir) {
    $('dt-agir').dataset.id = cleAgir;
    blocReleves($('dt-releves'), t);
    blocConsoSim(t);
    blocAgir($('dt-agir'), t);
  }
  afficherBatterie(t);
  const alertesTablette = (donnees.alertes || []).filter((a) => a.fiche === t.id);
  blocAlertes($('dt-alertes'), alertesTablette, { titre: 'Alertes' });
  blocGardeFous($('dt-gardefous'), t);
  // Lignes repliées : le nombre se lit sans ouvrir.
  $('dt-pli-alertes').hidden = $('dt-alertes').hidden;
  $('dt-n-alertes').textContent = alertesTablette.length ? `${alertesTablette.length} en ${donnees.alertesJours || 90} jours` : 'aucune';
  $('dt-pli-gardefous').hidden = $('dt-gardefous').hidden;
  $('dt-n-gardefous').textContent = (t.gardeFous || []).length ? String(t.gardeFous.length) : 'aucun';
  $('dt-historique').replaceChildren(...historiqueLisible(t).reverse().map(([le, texte]) => h('li', {},
    h('span', { class: 'quand' }, new Date(le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })), ' ', texte)));
  $('dt-n-historique').textContent = $('dt-historique').children.length ? pluriel($('dt-historique').children.length, 'ligne') : 'vide';
  if (!$('dt-historique').children.length) $('dt-historique').append(h('li', {}, 'Rien de noté pour l\'instant.'));
  f.querySelector('.f-msg').hidden = true;
}

// Vendable par le site ou pas (Tanguy, 25/11) : une tablette ajoutée au stock n'est pas vendue tant qu'il ne l'a
// pas mise en vente (functions/stock.js). Seulement pour une tablette libre du stock.
function ligneVente(t) {
  if (!tabletteLibre(t)) return null;
  const enVente = t.enVente !== false;
  const bouton = h('button', { type: 'button', class: 'secondary small-btn', onclick: async (e) => {
    const b = e.currentTarget;
    if (b.disabled) return;
    const nom = t.ref || t.numero || 'cette tablette';
    if (!await demander(enVente
      ? `Retirer ${nom} de la vente ?\n\nLe site ne la proposera plus aux clients.`
      : `Mettre ${nom} en vente ?\n\nLe site pourra la vendre dès la prochaine commande.`, { oui: enVente ? 'Retirer de la vente' : 'Mettre en vente' })) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs: { enVente: !enVente } }),
        enVente ? 'Retirée de la vente' : 'Mise en vente');
    } finally {
      b.disabled = false;
      boutonCharge(b, false);
    }
  } }, enVente ? 'Retirer de la vente' : 'Mettre en vente');
  return h('div', { class: 'ligne-vente' }, badge(enVente ? 'En vente' : 'Pas en vente', enVente ? 'ok' : 'neutre'), bouton);
}

// Installée par QR : critères manquants (la tablette n'est pas refusée, l'administrateur décide), SIM avec code PIN,
// tablette d'essai. « Garder quand même » la remet en vente ; sinon, la passer « Hors service » (menu ⋮).
function ligneInstallation(t) {
  const badges = badgesInstallation(t);
  if (!badges.length && !(t.installation && t.installation.par === 'qr')) return null;
  const detail = t.horsCriteres && (t.horsCriteres.detail || []).length ? h('div', { class: 'small' }, t.horsCriteres.detail.join(' · ')) : null;
  const quand = t.installation && t.installation.le ? h('div', { class: 'small muted' },
    `Installée par QR le ${new Date(t.installation.le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}${t.android ? `, Android ${t.android}` : ''}${t.iccid ? `, ICCID ${t.iccid}` : ''}`) : null;
  const garder = t.horsCriteres ? h('button', { type: 'button', class: 'secondary small-btn', onclick: async (e) => {
    const b = e.currentTarget;
    if (b.disabled) return;
    if (!await demander(`Garder ${t.ref || 'cette tablette'} quand même ?\n\nElle ne remplit pas tous les critères. Elle repart en vente comme les autres.`, { oui: 'Garder la tablette' })) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs: { horsCriteres: null } }), 'Tablette gardée');
    } finally {
      b.disabled = false;
      boutonCharge(b, false);
    }
  } }, 'Garder quand même') : null;
  return h('div', {}, badges.length ? h('div', { class: 'alertes' }, ...badges) : null, detail, quand, garder);
}

// Où en est la tablette : les étapes de son parcours habituel, l'étape actuelle en couleur.
// Hors de ce parcours (retour, réparation, perdue…), son état seul.
const PARCOURS_TABLETTE = [['commandee', 'Commandée'], ['en-stock', 'En stock'], ['preparee', 'Préparée'], ['envoyee', 'Envoyée'], ['chez-client', 'Chez le client']];
// bouton : l'action qui fait passer à l'étape suivante, placée juste après l'étape actuelle.
function friseTablette(t) {
  const etat = etatTablette(t);
  const i = PARCOURS_TABLETTE.findIndex(([k]) => k === etat);
  // L'état est déjà écrit à côté du nom (en-tête de la page) : pas de frise hors du parcours.
  if (i < 0) return null;
  // Étapes en ronds reliés (✓ pour les étapes passées), l'action suivante en dessous.
  return h('div', { class: 'etapes-tablette' },
    h('ol', { class: 'stepper' }, ...PARCOURS_TABLETTE.map(([, texte], j) => h('li', {
      class: j < i ? 'fait' : j === i ? 'actuelle' : null, 'aria-current': j === i ? 'step' : null,
    }, h('span', { class: 'rond', 'aria-hidden': 'true' }, j < i ? '✓' : String(j + 1)), h('span', { class: 'libelle' }, texte)))));
}

// Changements d'état permis, en miroir de SUITES dans functions/gestion.js.
const SUITES = {
  commandee: ['en-stock'],
  'en-stock': ['preparee', 'envoyee', 'a-reparer', 'hors-service', 'perdue'],
  preparee: ['en-stock', 'envoyee', 'a-reparer', 'hors-service', 'perdue'],
  envoyee: ['chez-client', 'en-retour', 'revenue', 'perdue'],
  'chez-client': ['en-retour', 'revenue', 'perdue', 'hors-service'],
  'en-retour': ['revenue', 'perdue'],
  revenue: ['en-stock', 'a-reparer', 'hors-service', 'perdue'],
  'a-reparer': ['en-stock', 'hors-service', 'perdue'],
  perdue: ['revenue'],
  'hors-service': [],
};
const transitionPermise = (de, vers) => de === vers || !de || (SUITES[de] || []).includes(vers);

// Historique en phrases : [date, texte], du plus ancien au plus récent, sans les doublons sans information.
function historiqueLisible(t) {
  const lignes = [];
  let avant = null;
  for (const x of (t.historique || []).filter((y) => y.le).sort((a, b) => a.le - b.le)) {
    const c = x.commande && donnees.commandes.find((y) => y.id === x.commande);
    const pour = c ? ` (commande ${codeCommande(c.code)})` : '';
    let texte = null;
    if (avant && x.etat === avant) {
      if (x.sim) texte = `Carte SIM ${x.sim} mise dedans`;
      else if (x.accessoires && x.accessoires.length) texte = `${x.remplacement ? 'Remplacement envoyé' : 'Accessoires'} : ${x.accessoires.join(', ')}`;
      else if (x.motif) texte = x.motif.charAt(0).toUpperCase() + x.motif.slice(1);
    } else {
      texte = {
        commandee: 'Commandée chez le vendeur',
        'en-stock': !avant ? 'Ajoutée au stock' : avant === 'commandee' ? 'Reçue du vendeur, mise en stock'
          : avant === 'revenue' ? 'Vérifiée, remise en stock' : avant === 'a-reparer' ? 'Réparée, remise en stock'
            : x.motif === 'commande annulée' || x.motif === 'commande offerte annulée' ? 'Libérée : commande annulée' : 'Remise en stock',
        preparee: `Préparée pour l'envoi${pour}`,
        envoyee: x.remplacement ? `Envoyée en remplacement${pour}` : `Envoyée au client${pour}`,
        'chez-client': `Reçue par le client${pour}`,
        'en-retour': `Sur le chemin du retour${pour}`,
        revenue: avant === 'perdue' ? 'Retrouvée, à vérifier' : `Revenue, à vérifier${pour}`,
        'a-reparer': 'Mise à réparer',
        'hors-service': 'Déclarée hors service',
        perdue: 'Déclarée perdue',
      }[x.etat] || donnees.etats[x.etat] || x.etat;
      if (x.motif && !/annulée|reçue/.test(x.motif) && !texte.includes(x.motif)) texte += ` : ${x.motif}`;
    }
    if (texte) lignes.push([x.le, texte]);
    avant = x.etat;
  }
  return lignes;
}

async function ajouterFichierTablette(t) {
  const genre = await choisirGenre();
  if (!genre) return;
  const fichiers = await prendreFichiers(genre);
  if (!fichiers.length) return;
  // La facture d'achat va avec l'achat (dépense) quand il existe : elle y sert aussi pour la comptabilité.
  const [collection, id] = genre === 'facture' && t.depense ? ['depenses', t.depense] : ['stock', t.id];
  await enregistrerTablette(() => envoyerPieces(collection, id, fichiers, genre), fichiers.length > 1 ? 'Fichiers ajoutés' : 'Fichier ajouté', fichiers.length > 1 ? 'Envoi des fichiers…' : 'Envoi du fichier…');
}

// Documents propres à la tablette (la facture d'achat est montrée avec l'achat).
function afficherDocumentsTablette(t) {
  // Tous les documents au même endroit : ceux de l'achat (facture, confirmation) puis ceux de la tablette.
  const achat = t.depense && donnees.depenses.find((d) => d.id === t.depense);
  const genre = (p, deLAchat) => (p.genre ? GENRES_PIECE[p.genre]
    : deLAchat ? (/confirmation/i.test(p.nom) ? 'Confirmation de commande' : 'Facture d\'achat') : 'Document');
  const docs = [...((achat && achat.pieces) || []).map((p) => [p, 'depenses', achat.id, true]),
    ...(t.pieces || []).map((p) => [p, 'stock', t.id, false])];
  $('dt-pieces').replaceChildren(...docs.map(([p, collection, id, deLAchat]) => h('li', {},
    h('span', { class: 'muted' }, `${genre(p, deLAchat)} : `), lienPiece(p),
    h('button', { type: 'button', class: 'crayon no-print', title: `Retirer « ${p.nom} »`, 'aria-label': `Retirer « ${p.nom} »`, onclick: () => retirerPiece(collection, id, p) }, '✕'))));
  $('dt-n-pieces').textContent = docs.length ? String(docs.length) : 'aucun';
  if (!$('dt-pieces').children.length) $('dt-pieces').append(h('li', { class: 'muted small' }, 'Aucun document pour l\'instant.'));
}

// Colonne « Achat » de la liste du stock : la commande chez le vendeur (Tanguy, 2026-10-22 : chaque tablette
// doit en avoir une), en rouge si elle manque. Le lien ouvre l'achat, pas la tablette.
function celluleAchat(t) {
  if (!t.depense) return badge('aucun achat lié', 'neutre');
  const achat = donnees.depenses.find((d) => d.id === t.depense);
  const texte = [t.fournisseur || (achat && achat.fournisseur), achat && achat.numero ? `n° ${achat.numero}` : null]
    .filter(Boolean).join(' ') || 'voir l\'achat';
  return h('a', { href: `#depense/${encodeURIComponent(t.depense)}`, onclick: (e) => e.stopPropagation() }, texte);
}

// Achats possibles pour un lien (les plus récents d'abord) : [id, libellé] pour une liste déroulante.
// Tablette créée par l'installation sans achat (T-0… sans prix) : les fiches d'achat encore libres
// (« Commandée » ou « En stock », pas installées, sans commande) qu'elle peut être.
function fichesAchetees(t) {
  if (!t.ref || t.depense || t.prixAchat != null || t.acheteeLe || t.commande) return [];
  return donnees.stock.filter((x) => x.id !== t.id && ['commandee', 'en-stock'].includes(x.etat) && !x.ref && !x.serieAndroid
    && !x.commande && (x.depense || x.prixAchat != null || x.acheteeLe));
}
const libelleAchetee = (x) => [x.modele || 'Tablette', x.fournisseur, x.acheteeLe ? `achetée le ${jour(x.acheteeLe)}` : null,
  donnees.etats[x.etat] || x.etat, x.numero ? `n° ${x.numero}` : null].filter(Boolean).join(' · ');

// Les mêmes achats pour la fenêtre de choix (Tanguy 27/11 : le menu déroulant était un mur de texte gris) :
// vendeur et libellé en gras, montant à droite, date et n° de commande en petit. aucun : ajoute « Aucun achat lié ».
function listeAchats(aucun = true) {
  return [...(aucun ? [{ valeur: '', titre: 'Aucun achat lié' }] : []),
    ...[...donnees.depenses].sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 150).map((d) => ({
      valeur: d.id,
      titre: [d.fournisseur, d.libelle].filter(Boolean).join(' · ') || 'Achat',
      droite: euros(d.montant),
      detail: [jour(d.date), d.numero ? `commande n° ${d.numero}` : null].filter(Boolean).join(' · '),
    }))];
}
// Lien vers un achat (vendeur et n° de commande), ou le badge rouge s'il n'y en a pas.
function lienAchat(id) {
  if (!id) return badge('aucun achat lié', 'neutre');
  const d = donnees.depenses.find((x) => x.id === id);
  return h('a', { href: `#depense/${encodeURIComponent(id)}`, onclick: (e) => e.stopPropagation() },
    (d && ([d.fournisseur, d.numero ? `n° ${d.numero}` : null].filter(Boolean).join(' ') || d.libelle)) || 'voir l\'achat');
}

// Achat de la tablette, en une ligne de la fiche : vendeur, prix, date, et si la facture manque encore.
// Le détail est sur la page de l'achat.
function ligneAchatTablette(t) {
  if (!t.depense) {
    return h('span', { class: 'muted' }, 'inconnu : transférez la facture du vendeur à factures@mapapote.fr');
  }
  const achat = donnees.depenses.find((d) => d.id === t.depense);
  return h('span', {},
    h('a', { href: `#depense/${encodeURIComponent(t.depense)}` },
      [t.fournisseur || (achat && achat.fournisseur), t.prixAchat != null ? euros(t.prixAchat) : null, t.acheteeLe ? `le ${jour(t.acheteeLe)}` : null]
        .filter(Boolean).join(', ') || 'voir l\'achat'),
    achat && achat.confirmation ? [' ', badge('facture pas encore reçue', 'info')] : null);
}

// Actions de la page tablette hors formulaire : l'erreur s'affiche même si le formulaire est replié.
// texte : carte « … en cours » pour les actions du ⋮ et de la frise (un crayon a déjà sa roue dans son bouton).
async function enregistrerTablette(action, annonce, texte) {
  const f = $('f-tablette');
  const ok = texte ? await patienter(texte, () => enregistrer(f, action, annonce)) : await enregistrer(f, action, annonce);
  if (!ok && f.hidden) prevenir(f.querySelector('.f-msg').textContent);
  return ok;
}

async function detacherAchat() {
  if (!await demander('Cet achat est sur la mauvaise tablette ?\n\nLe prix, la date et la facture passent sur une nouvelle fiche « En stock ». La dépense reste dans la comptabilité.', { oui: 'Détacher l\'achat' })) return;
  await enregistrerTablette(async () => {
    const r = await appeler('gestionStock', { action: 'detacherAchat', id: tabletteOuverte });
    $('f-tablette').dataset.charge = '';
    if (r && r.id) ouvrirTablette(r.id);
  }, 'Achat détaché', 'Détachement de l\'achat…');
}

$('f-tablette').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const t = donnees.stock.find((x) => x.id === tabletteOuverte);
  const simId = f.simId.value;
  const ok = await enregistrer(f, async () => {
    await appeler('gestionStock', {
      action: 'modifier',
      id: tabletteOuverte,
      champs: {
        numero: f.numero.value, modele: f.modele.value, etat: f.etat.value, commande: f.commande.value || null,
        notes: f.notes.value,
        // Ancienne saisie retirée : la fiche n'a plus de ligne.
        ...(simId === '' && t.sim && !t.simId ? { sim: null, simOperateur: null, simCout: null } : {}),
      },
    });
    f.dataset.charge = '';
    if (simId && simId !== 'ancienne' && simId !== t.simId) {
      await appeler('gestionSim', { action: 'modifier', id: simId, champs: { tablette: tabletteOuverte } });
    } else if (!simId && t.simId) {
      await appeler('gestionSim', { action: 'modifier', id: t.simId, champs: { tablette: null } });
    }
  });
  if (ok) f.hidden = true;
});

// Espace de stockage de la tablette (fiche de membre, stockage { libreMo, totalMo }, ap10) : « 3,2 Go » ; presque plein
// sous SEUIL_STOCKAGE_MO libres.
const SEUIL_STOCKAGE_MO = 5120; // 5 Go (Tanguy 19/12)
function stockageTablette(st) {
  if (!st || !Number.isFinite(st.libreMo) || !Number.isFinite(st.totalMo) || st.totalMo <= 0) return null;
  const go = (mo) => (mo >= 1024 ? `${(mo / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : `${Math.round(mo)} Mo`);
  return { libre: go(st.libreMo), total: go(st.totalMo), plein: st.libreMo < SEUIL_STOCKAGE_MO };
}

// Actions de la tablette selon où elle en est : l'étape suivante en bouton, le reste dans le ⋮.
// Tablette perdue : a-t-elle reçu l'ordre ? Sans cette ligne, personne ne le savait, ni quand arrêter sa carte SIM (31/12).
function ligneVerrou(t) {
  const r = t.etat === 'perdue' && t.revocation;
  if (!r || !r.ordre) return null;
  if (r.suivi === 'done') return ['Verrouillage', `fait le ${jourLong(r.suiviLe)}`];
  if (r.suivi) return ['Verrouillage', 'reçu, mais elle n\'a pas pu tout effacer'];
  return ['Verrouillage', 'pas encore reçu, gardez sa carte SIM active'];
}

// Dès la 2.99.155, une tablette lit l'ordre même sortie de sa famille (02/01). Avant, « Déclarer perdue » seul ne la verrouille pas.
function suitHorsFamille(m) {
  const [a, b, c] = String((m && m.appVersion) || '').split('.').map(Number);
  return a > 2 || (a === 2 && (b > 99 || (b === 99 && c >= 155)));
}

function actionsTablette(t, c) {
  const changer = (etat, question, champs = {}, bouton = {}) => async () => {
    if (question && !await demander(question, { oui: 'Confirmer', ...bouton })) return;
    await enregistrerTablette(() => appeler('gestionStock', { action: 'modifier', id: t.id, champs: { etat, ...champs } }), 'Tablette mise à jour', 'Changement d\'état…');
  };
  const nom = t.ref || t.numero || 'cette tablette';
  // Tablette encore dans une famille : elle se coupe à distance et ne se rallume plus sans être réinstallée sur place. Un seul
  // toucher ne suffit donc pas (Mamie resterait devant un écran verrouillé), son numéro est à taper comme pour « tout couper ».
  const declarerPerdue = async () => {
    const attendu = String(t.ref || t.numero || t.serieAndroid || 'PERDUE');
    const effet = suitHorsFamille(membreTablette)
      ? `Elle se verrouille, efface les photos et sort de sa famille. **Retrouvée, il faudra la réinstaller.** Gardez sa carte SIM active jusqu'à ce qu'elle soit verrouillée.`
      : '**Verrouillez-la d\'abord** : « Verrouiller (perdue ou volée) » dans ses actions à distance, et attendez que ce soit fait. Sa version de Papote ne sait plus le faire une fois sortie de sa famille.\nDéclarée perdue, elle sort de sa famille. **Retrouvée, il faudra la réinstaller.**';
    const saisi = await saisir(`${nom} est perdue ou volée ?\n\n${effet}\nPour confirmer, tapez **${attendu}**.`, '', { oui: 'Déclarer perdue' });
    if (saisi == null) return;
    if (saisi.trim().toUpperCase() !== attendu.toUpperCase()) { prevenir('Ce n\'est pas le bon numéro.\n\nRien n\'a été fait.'); return; }
    await changer('perdue', null)();
  };
  const retour = c && c.restitution && ['attendue', 'echec', 'a-recuperer'].includes(c.restitution.statut);
  let principal = null;
  if (t.etat === 'commandee') {
    // Réception de tout le colis : un numéro par boîte ; l'installation se fait ensuite, avec le PC.
    principal = ['Le colis est arrivé', 'Pas encore reçue. Quand le colis arrive :', () => { location.hash = '#colis/recu'; }];
  } else if (['en-stock', 'preparee'].includes(t.etat) && c && c.expedition === 'a-preparer') {
    principal = ['Préparer l\'envoi', `La commande ${codeCommande(c.code)} de ${c.nom || 'ce client'} attend son colis.`, (e) => document.dispatchEvent(new CustomEvent('papote:preparer-envoi', { detail: { commande: c, bouton: e.currentTarget } }))];
  } else if (['envoyee', 'chez-client', 'en-retour'].includes(t.etat) && retour) {
    // Le colis se coche sur la page de la commande (ce qui manque y est prélevé au client).
    principal = ['Tablette revenue', 'Elle revient du client. Le colis se coche sur la page de la commande :', () => { location.hash = `#commande/${encodeURIComponent(c.id)}`; }];
  } else if (['envoyee', 'chez-client', 'en-retour'].includes(t.etat) && c && c.restitution && ['rendue', 'echec'].includes(c.restitution.statut)) {
    // Retour déjà enregistré sur la commande, mais la fiche n'a pas suivi (coupure pendant « Enregistrer le retour ») :
    // de quoi la remettre d'accord sans passer par la base. Les manquants ne sont pas lus ici (gestionDonnees ne les
    // donne pas) : la question rappelle « Déclarer perdue » si la tablette n'est pas revenue (relecture du 04/12).
    principal = ['Revenue, à vérifier', 'Le retour est noté sur la commande, mais pas encore ici.', changer('revenue', `${nom} est bien revenue chez vous ?\n\nElle passe « Revenue », à vérifier avant de repartir.\nPas dans le colis ? Choisissez plutôt ⋮ « Déclarer perdue ».`, {}, { oui: 'Elle est revenue' })];
  } else if (['en-stock', 'preparee'].includes(t.etat) && c && c.expedition === 'envoyee'
    && !donnees.stock.some((x) => x.id !== t.id && x.commande === c.id && !['en-stock', 'preparee'].includes(x.etat))) {
    // Départ noté (« Colis déposé », « Tablette remise ») mais la sortie du stock a échoué et le parcours a été fermé
    // avant de réessayer : la commande n'est plus dans « À préparer », c'est ici qu'on finit (relecture du 04/12).
    // Seulement si aucune autre tablette de la commande n'est déjà partie (remplacement, tablette changée en route).
    const sim = !t.simId && c.preparation && c.preparation.sim;
    principal = ['Finir le départ', 'Le colis est noté déposé, mais la tablette n\'est pas encore sortie du stock.', async () => {
      if (!await demander(`${nom} est bien partie chez le client ?\n\nElle sort du stock avec ses accessoires.`, { oui: 'Elle est partie' })) return;
      await enregistrerTablette(async () => {
        if (sim) await appeler('gestionSim', { action: 'modifier', id: sim, champs: { tablette: t.id } });
        // Les quantités choisies à l'étape « Le colis » (24/12), sinon celles prévues par colis.
        const articles = c.preparation && c.preparation.articles && typeof c.preparation.articles === 'object' ? c.preparation.articles : null;
        await appeler('gestionStock', { action: 'modifier', id: t.id, champs: { etat: 'envoyee', commande: c.id, ...(articles ? { articles } : {}) } });
      }, 'Tablette sortie du stock', 'Sortie du stock…');
    }];
  } else if (t.etat === 'en-retour' && !t.commande) {
    // Tablette remplacée (casse) : elle revient sans commande. La noter reçue libère sa carte SIM pour la prochaine
    // (Tanguy 31/12 : jamais gaspiller une carte).
    principal = ['Elle est revenue', 'Elle a été remplacée chez le client. Notez-la reçue quand elle arrive.', changer('revenue', `${nom} est bien revenue chez vous ?\n\nElle passe « Revenue », à vérifier avant de repartir.`, {}, { oui: 'Elle est revenue' })];
 } else if (t.etat === 'revenue') {
    // Jamais de retour au stock sans remise à zéro (audit du départ, 11/11) : le serveur la refuse sans cette confirmation.
    principal = ['Remise à zéro faite, remettre en stock', 'Remettez-la à zéro : les photos de l\'ancienne famille sont encore dessus. Puis :', changer('en-stock', `${nom} est remise à zéro ?\n\nSans remise à zéro, **les photos de l'ancienne famille restent dessus**.\nElle redevient libre dans le stock.`, { commande: null, remiseAZero: true }, { oui: 'Remettre en stock' })];
  } else if (t.etat === 'a-reparer') {
    principal = ['Réparée, remettre en stock', 'Réparez-la et remettez-la à zéro, puis :', changer('en-stock', `${nom} est réparée et remise à zéro ?\n\nElle redevient libre dans le stock.`, { commande: null, remiseAZero: true }, { oui: 'Remettre en stock' })];
  }
  const jamaisServi = t.etat === 'en-stock' && !t.commande && (t.historique || []).length <= 1;
  const peut = (etat) => t.etat !== etat && transitionPermise(t.etat, etat);
  // Le rare de la fiche (Tanguy 29/12) : ouvert dans une fenêtre depuis les trois points, plus dans la page.
  const voir = (titre, el) => ({ libelle: titre, faire: async () => {
    const place = el.parentNode;
    const suivant = el.nextSibling;
    el.hidden = false;
    if (el.tagName === 'DETAILS') el.open = true;
    await montrerListe(titre, el);
    if (place) place.insertBefore(el, suivant);
  } });
  const pieces = $('dt-pieces');
  // Carte SIM de la tablette : notée sur la fiche, ou une carte qui la nomme (perdue : la carte suspendue la garde).
  const aCarte = !!t.simId || (donnees.sims || []).some((l) => (l.tablette === t.id || l.perdueDans === t.id) && l.statut !== 'resiliee');
  const menu = menuPoints([
    voir('Documents', pieces),
    voir('Parcours de la tablette', $('dt-historique')),
    voir('Alertes envoyées à la famille', $('dt-alertes')),
    voir('Garde-fous de la tablette', $('dt-gardefous')),
    { libelle: 'Historique des changements', faire: () => { const d = carteHistorique('tablette', t.id, { traduire: traduireHistorique }); montrerListe('Historique des changements', d); d.open = true; } },
    { section: '' },
    { libelle: 'Ajouter un fichier', faire: () => ajouterFichierTablette(t) },
    t.depense ? { libelle: 'Détacher l\'achat (mauvaise tablette)', faire: detacherAchat } : null,
    t.etat === 'perdue' ? { libelle: 'Retrouvée', faire: changer('revenue', `${nom} est retrouvée ?\n\nElle passe « Revenue », à vérifier avant de repartir.${aCarte ? '\nSa carte SIM est à réactiver chez l\'opérateur avant qu\'elle reparte.' : ''}`, {}, { oui: 'Elle est retrouvée' }) } : null,
    peut('a-reparer') ? { libelle: 'Mettre à réparer', faire: changer('a-reparer', `Mettre ${nom} à réparer ?\n\nElle ne repart pas tant qu'elle n'est pas réparée.`, {}, { oui: 'Mettre à réparer' }) } : null,
    peut('hors-service') ? { libelle: 'Déclarer hors service', danger: true, faire: changer('hors-service', `${nom} est hors service ?\n\nElle sort du parc pour de bon.`, {}, { oui: 'Hors service', danger: true }) } : null,
    peut('perdue') ? { libelle: 'Déclarer perdue', danger: true, faire: t.fid ? declarerPerdue : changer('perdue', `${nom} est perdue ?\n\nElle sort du parc pour de bon.${aCarte ? '\nSa carte SIM passe « suspendue » : suspendez la ligne chez l\'opérateur.' : ''}`, {}, { oui: 'Déclarer perdue', danger: true }) } : null,
    jamaisServi ? { libelle: 'Supprimer la fiche (créée par erreur)', danger: true, faire: supprimerFicheTablette } : null,
  ], `Actions pour ${nom}`, { menu: true });
  // L'étape suivante dans la carte « À faire » sous la frise (passe téléphone, 24/12), le reste dans le ⋮ en haut.
  return { carte: principal ? carteAFaire({ texte: principal[1],
    actions: h('button', { type: 'button', class: 'primary no-print', onclick: principal[2] }, principal[0]) }) : null, menu };
}
$('dt-annuler').addEventListener('click', () => {
  const f = $('f-tablette');
  f.hidden = true;
  f.dataset.charge = '';
  remplirTablette(tabletteOuverte);
});

async function supprimerFicheTablette() {
  if (!await demander('Supprimer la fiche de cette tablette ?\n\nSeulement si elle a été créée par erreur.', { oui: 'Supprimer la fiche', danger: true })) return;
  const ok = await enregistrerTablette(async () => {
    await appeler('gestionStock', { action: 'supprimer', id: tabletteOuverte });
  }, 'Fiche supprimée', 'Suppression de la fiche…');
  if (ok) location.hash = '#stock/tablettes';
}

async function retirerPiece(collection, id, piece) {
  if (!await demander(`Retirer le fichier « ${piece.nom} » ?`, { oui: 'Retirer', danger: true })) return;
  try {
    await patienter('Retrait du fichier…', async () => {
      await appeler('gestionPiece', { action: 'retirer', collection, id, chemin: piece.chemin });
      donnees = await lireDonnees(true);
    });
    annoncer('Fichier retiré');
    afficherTout();
    if (collection === 'stock') afficherFiche();
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
  }
}

// ---------- Factures ----------

function afficherFactures() {
  const toutes = stripe.factures.slice().sort((a, b) => b.le - a.le);
  const filtre = $('filtre-factures').value;
  const liste = toutes.filter((f) => !filtre || f.statut === filtre);
  const somme = (l, k) => l.reduce((s, f) => s + (f[k] || 0), 0);
  const ouvertes = toutes.filter((f) => f.statut === 'open');
  const nb = (st) => toutes.filter((f) => f.statut === st).length;
  filtresPastilles($('filtres-factures'), [
    { valeur: '', libelle: 'Toutes', n: toutes.length },
    { valeur: 'open', libelle: 'À payer', n: nb('open') },
    { valeur: 'paid', libelle: 'Payées', n: nb('paid') },
    { valeur: 'uncollectible', libelle: 'Irrécouvrables', n: nb('uncollectible') },
    { valeur: 'void', libelle: 'Annulées', n: nb('void') },
  ], filtre, (v) => { $('filtre-factures').value = v; afficherFactures(); });
  // Les chiffres en une ligne sous la liste (au lieu de trois grosses cases).
  const emises = toutes.filter((f) => f.statut !== 'draft' && f.statut !== 'void').length;
  $('kpi-factures').replaceChildren(
    stat(String(emises), `facture${emises > 1 ? 's' : ''} émise${emises > 1 ? 's' : ''}`),
    stat(euros(somme(toutes.filter((f) => f.statut === 'paid'), 'total')), 'payés'),
    stat(ouvertes.length ? euros(somme(ouvertes, 'du')) : '0,00 €', 'à encaisser', ouvertes.length ? pluriel(ouvertes.length, 'facture') : 'rien en attente'),
  );
  const parAbonnement = new Map(donnees ? donnees.commandes.map((c) => [c.id, c]) : []);
  remplirTable($('t-factures'), [
    { titre: 'Client' }, { titre: 'Statut' }, { titre: 'N°', classe: 'pc' }, { titre: 'Date', classe: 'pc' },
    { titre: 'TTC', n: 1 }, { titre: 'PDF', classe: 'pc' },
  ], liste.map((f) => {
    const [texte, classe] = STATUTS_FACTURE[f.statut] || [f.statut, ''];
    const c = parAbonnement.get(f.abonnement);
    return {
      onclick: c ? () => ouvrirCommande(c) : null,
      cellules: [nomEtDetail(f.client || f.email || '—', f.numero, jour(f.le), euros(f.total)), badge(texte, classe),
        f.numero || '—', jour(f.le), euros(f.total),
        f.lienPdf ? h('a', { href: f.lienPdf, target: '_blank', rel: 'noopener', onclick: (e) => e.stopPropagation() }, 'PDF') : ''],
    };
  }), {
    total: liste.length ? ['Total', '', '', '', euros(somme(liste, 'total')), ''] : null,
    vide: 'Aucune facture.',
  });
}
$('filtre-factures').addEventListener('change', afficherFactures);

function exporterFactures() {
  csv('factures', ['N°', 'Date', 'Client', 'E-mail', 'Détail', 'HT', 'TVA', 'TTC', 'Payé', 'Reste dû', 'Statut', 'Lien PDF'],
    stripe.factures.slice().sort((a, b) => a.le - b.le).map((f) => [f.numero, jour(f.le), f.client, f.email, f.lignes,
      csvMontant(f.ht), csvMontant(f.tva), csvMontant(f.total), csvMontant(f.paye), csvMontant(f.du),
      (STATUTS_FACTURE[f.statut] || [f.statut])[0], f.lienPdf]));
}
$('x-factures').addEventListener('click', exporterFactures);

// ---------- Comptabilité ----------

function afficherBilan() {
  const t = totaux(stripe.mouvements, depensesPeriode());
  const abos = stripe.abonnements;
  const enCours = abos.filter((a) => ['active', 'trialing', 'past_due'].includes(a.statut));
  const mrr = enCours.filter((a) => a.statut !== 'trialing').reduce((s, a) => s + a.mensuel, 0);
  const commandes = donnees.commandes.filter((c) => dansPeriode(c.creeLe));
  // Quatre chiffres en haut (ce qui compte), le reste en lignes sur le côté.
  $('kpi-argent').replaceChildren(
    // « Reçu » = après remboursements et frais Stripe, pour que reçu − dépenses = résultat (28/12, comme au téléphone).
    stat(euros(t.net), 'reçu', `${pluriel(stripe.mouvements.filter((m) => ENCAISSEMENTS.includes(m.nature)).length, 'paiement')}${t.rembourse || t.frais ? `, frais et remboursements ôtés` : ''}`),
    stat(euros(t.depenses), 'dépenses'),
    stat(euros(t.resultat), 'résultat', null, t.resultat < 0 ? 'neg' : null),
    stat(euros(mrr), 'revenu mensuel', 'abonnements payants'),
  );
  const detail = (texte, valeur, precision) => h('div', { class: 'ligne-kv' },
    h('span', {}, texte, precision ? h('small', {}, precision) : null), h('span', { class: 'n' }, valeur));
  $('kpi-activite').replaceChildren(
    detail('Payé par les clients', euros(t.encaisse)),
    detail('Remboursé', euros(t.rembourse)),
    detail('Frais Stripe', euros(t.frais)),
    detail('Abonnements en cours', String(enCours.length),
      `${enCours.filter((a) => a.statut === 'trialing').length} au premier mois · ${((n) => `${n} impayé${n > 1 ? 's' : ''}`)(enCours.filter((a) => a.statut === 'past_due').length)}`),
    detail('Commandes', String(commandes.length), `${commandes.filter((c) => c.formule === 'sim').length} tout compris`),
    detail('Abonnements terminés', String(abos.filter((a) => dansPeriode(a.finLe)).length)),
    // Au téléphone, « Sur la période » (qui répétait les 3 chiffres du haut) est caché : le revenu mensuel vient ici.
    detail('Revenu mensuel', euros(mrr), 'abonnements payants'),
  );
  afficherMoisTelephone();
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
  afficherMoisCompta();
  if (surOrdinateur.matches) bilanOrdinateur(t, abos, enCours, mrr, commandes);
}
let bilanVidesOuverts = false;

// Ordinateur, « Lecture d'abord » (29/12, image 7-bilan) : chaque chiffre une seule fois. reçu − dépensé = résultat
// en haut, un tableau Mois / Reçu / Dépensé / Résultat / Abonnés (le plus récent en haut), les abonnements en une ligne ;
// plus de graphiques ni de « En détail » (mêmes chiffres une 3e fois).
function bilanOrdinateur(t, abos, enCours, mrr, commandes) {
  const montant = (c) => h('span', { class: c < 0 ? 'neg' : null }, euros(c));
  const signe = (x) => h('div', { class: 'bilan-signe', 'aria-hidden': 'true' }, x);
  const recu = stat(euros(t.net), 'reçu', [`${euros(t.encaisse)} payés`, t.rembourse ? `${euros(t.rembourse)} remboursés` : null, t.frais ? `${euros(t.frais)} de frais Stripe` : null].filter(Boolean).join(', '));
  $('kpi-argent').replaceChildren(recu, signe('−'), stat(euros(t.depenses), 'dépensé'), signe('='), stat(euros(t.resultat), 'résultat', null, t.resultat < 0 ? 'neg' : null));
  const valides = abos.filter((a) => !['incomplete', 'incomplete_expired'].includes(a.statut));
  const finDuMois = (cle) => { const [a, m] = cle.split('-').map(Number); return Math.min(new Date(a, m, 1).getTime(), Date.now()); };
  const mois = bilanMensuel();
  const sansMouvement = (l) => !l.encaisse && !l.rembourse && !l.frais && !l.depenses;
  const zero = (c) => (c ? euros(c) : h('span', { class: 'muted' }, euros(0)));
  remplirTable($('t-bilan'), [{ titre: 'Mois' }, { titre: 'Reçu', n: 1 }, { titre: 'Dépensé', n: 1 }, { titre: 'Résultat', n: 1 }, { titre: 'Abonnés', n: 1 }],
    mois.slice().reverse().map((l) => {
      const n = valides.filter((a) => a.debut < finDuMois(l.cle) && (!a.finLe || a.finLe >= finDuMois(l.cle))).length;
      const arrivees = valides.filter((a) => moisCle(a.debut) === l.cle).length;
      const departs = valides.filter((a) => a.finLe && moisCle(a.finLe) === l.cle).length;
      return { classe: sansMouvement(l) ? 'mois-vide' : null, cellules: [moisNom(l.cle).replace(/^./, (c) => c.toUpperCase()), zero(l.net), zero(l.depenses), montant(l.resultat),
        h('span', {}, String(n), arrivees ? h('small', { class: 'muted' }, ` +${arrivees}`) : null, departs ? h('small', { class: 'muted' }, ` −${departs}`) : null)] };
    }),
  { total: ['Total', euros(t.net), euros(t.depenses), montant(t.resultat), ''] });
  const impayes = enCours.filter((a) => a.statut === 'past_due').length;
  const premierMois = enCours.filter((a) => a.statut === 'trialing').length;
  const fin = abos.filter((a) => dansPeriode(a.finLe)).length;
  $('kpi-activite').replaceChildren(h('p', { class: 'bilan-abonnements' },
    h('strong', {}, 'Abonnements'),
    h('span', {}, h('b', {}, String(enCours.length)), ' en cours', premierMois || impayes ? `, dont ${[premierMois ? `${premierMois} au premier mois` : null, impayes ? `${impayes} impayé${impayes > 1 ? 's' : ''}` : null].filter(Boolean).join(' et ')}` : ''),
    h('span', {}, h('b', {}, euros(mrr)), ' par mois'),
    h('span', {}, h('b', {}, String(commandes.length)), ` commande${commandes.length > 1 ? 's' : ''}`),
    h('span', {}, h('b', {}, String(fin)), ` terminé${fin > 1 ? 's' : ''}`)));
}

// Comptabilité au téléphone (25/12) : la période choisie en 3 chiffres, les abonnés et les impayés, le dossier du
// comptable ; graphiques, tableaux et rentabilité sous « Voir le détail » (l'ordinateur montre tout, comme avant).
function afficherMoisCompta() {
  const zone = $('compta-mois');
  if (!zone) return;
  // Les trois chiffres de la période choisie en haut (Ce mois-ci, Mois dernier, Cette année, Autre période…) :
  // Tanguy, 25/12 : « choisir une date, un mois, une année ».
  const abos = stripe.abonnements || [];
  const enCours = abos.filter((a) => ['active', 'trialing', 'past_due'].includes(a.statut)).length;
  const impayes = donnees.commandes.filter(commandeImpayee).length;
  const rond = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  // Trois chiffres qui se suivent (Tanguy 28/12 : 60 − 1 585 ne faisait pas −1 527) : « reçus » est ce qui reste des
  // paiements une fois les frais Stripe et les remboursements ôtés, et le résultat est reçus − dépensés, à l'euro près.
  const t = totaux(stripe.mouvements, depensesPeriode());
  const recus = Math.round(t.net / 100) * 100;
  const depenses = Math.round(t.depenses / 100) * 100;
  const resultat = recus - depenses;
  const ote = t.frais + t.rembourse;
  const chiffre = (v, t, neg) => h('div', { class: 'cm-chiffre' }, h('strong', { class: neg ? 'neg' : null }, v), h('span', {}, t));
  const ouvert = $('bilan-zone').classList.contains('detail-ouvert');
  // Pas de titre : la période est écrite juste au-dessus, sous les onglets (28/12).
  zone.replaceChildren(
    // À l'euro près : trois montants tiennent côte à côte sur 360 px ; le détail garde les centimes.
    h('div', { class: 'cm-chiffres' }, chiffre(rond(recus), 'reçus'), chiffre(rond(depenses), 'dépensés'),
      chiffre(`${resultat > 0 ? '+' : ''}${rond(resultat)}`, 'résultat', resultat < 0)),
    ...(Math.round(ote / 100) ? [h('p', { class: 'cm-note small muted' }, `Payé par les clients : ${euros(t.encaisse)}, moins ${euros(ote)} de ${t.rembourse ? 'frais Stripe et remboursements' : 'frais Stripe'}.`)] : []),
    h('p', { class: 'cm-abonnes' }, `${pluriel(enCours, 'abonné')} en cours`, impayes ? ' · ' : '',
      impayes ? h('a', { href: '#commandes', onclick: () => { vueCommandes = 'toutes'; $('filtre-commandes').value = 'impayes'; } }, `${impayes > 1 ? `${impayes} impayés` : '1 impayé'} ›`) : ''),
    h('div', { class: 'cm-boutons' },
      h('button', { type: 'button', class: 'secondary', onclick: () => $('x-tout').click() }, 'Export comptable'),
      h('button', { type: 'button', class: 'secondary', onclick: () => { $('bilan-zone').classList.toggle('detail-ouvert'); afficherMoisCompta(); } }, ouvert ? 'Cacher le détail' : 'Voir le détail')));
}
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
let apresFichier = null; // suite après l'envoi (« Le vendeur n'en fait pas » : noter l'achat sans facture)
let boutonFichier = null; // bouton qui a ouvert le choix : sa roue tourne pendant l'envoi
const choixFichier = h('input', { type: 'file', accept: 'application/pdf,image/*', multiple: true, hidden: true });
document.body.append(choixFichier);
choixFichier.addEventListener('change', async () => {
  const fichiers = [...choixFichier.files];
  const bouton = boutonFichier;
  const suite = apresFichier;
  choixFichier.value = '';
  boutonFichier = null;
  apresFichier = null;
  if (!fichiers.length || !fichierDepense) return;
  boutonCharge(bouton, true);
  try {
    // Envoi visible même sans bouton (⋮ d'une ligne de tableau) : fenêtre « Envoi… » le temps de l'envoi.
    await patienter(fichiers.length > 1 ? `Envoi des ${fichiers.length} fichiers…` : 'Envoi du fichier…', () => envoyerPieces('depenses', fichierDepense, fichiers));
    if (suite) await suite();
    donnees = await lireDonnees(true);
    afficherTout();
    annoncer(fichiers.length > 1 ? `${fichiers.length} fichiers ajoutés` : 'Fichier ajouté');
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
  } finally {
    boutonCharge(bouton, false);
  }
});

// Dépenses : filtre « Matériel » = les achats chez les vendeurs (ancien Stock > Achats). filtreDepenses : plus haut.
const estAchat = (d) => ['tablettes', 'materiel'].includes(d.categorie) || (d.materiel || []).length > 0;
const FILTRES_DEPENSES = {
  // « Chaque mois » (Tanguy 21/12) : la dépense modèle de chaque abonnement ; la liste est faite à part (afficherMensuelles).
  mois: (d) => d.recurrence === 'mensuelle',
  materiel: estAchat,
  verifier: (d) => d.aVerifier,
  'sans-piece': (d) => !(d.pieces || []).length && !d.justificatif,
};

function afficherCompta() {
  // La plus récente en haut (Tanguy, 19/11). Les exports (registre des achats) restent dans l'ordre des dates.
  const toutes = depensesPeriode().sort((a, b) => (b.date || 0) - (a.date || 0));
  if (filtreDepenses && !FILTRES_DEPENSES[filtreDepenses]) filtreDepenses = '';
  const deps = filtreDepenses ? toutes.filter(FILTRES_DEPENSES[filtreDepenses]) : toutes;
  const nb = (k) => toutes.filter(FILTRES_DEPENSES[k]).length;
  filtresPastilles($('filtres-depenses'), [
    { valeur: '', libelle: 'Toutes', n: toutes.length },
    // Les abonnements ne dépendent pas de la période choisie : un abonnement pris l'an dernier revient encore.
    { valeur: 'mois', libelle: 'Chaque mois', n: donnees.depenses.filter(FILTRES_DEPENSES.mois).length },
    { valeur: 'materiel', libelle: 'Matériel', n: nb('materiel') },
    { valeur: 'verifier', libelle: 'À vérifier', n: nb('verifier') },
    { valeur: 'sans-piece', libelle: 'Sans justificatif', n: nb('sans-piece') },
  ], filtreDepenses, (v) => { filtreDepenses = v; afficherCompta(); });
  const mensuel = filtreDepenses === 'mois';
  // En touchant la pastille « Chaque mois », sa carte et les chiffres du haut arrivent en fondu (« rien de brusque »).
  if (mensuel === $('carte-mensuelles').hidden) {
    for (const zone of [$('kpi-depenses'), ...(mensuel ? [$('carte-mensuelles')] : [])]) {
      zone.classList.remove('arrive-tout');
      void zone.offsetWidth;
      zone.classList.add('arrive-tout');
    }
  }
  $('carte-mensuelles').hidden = !mensuel;
  $('carte-categories').hidden = mensuel;
  // « Chaque mois » : sa propre carte, pas la grande liste (la classe restait d'avant le toucher, 30/12).
  document.querySelector('[data-panneau="compta"]')?.classList.toggle('depenses-en-gros', !mensuel);
  if (mensuel) {
    afficherMensuelles();
  } else {
  // Mêmes tuiles que les recettes, sur toute la période (le filtre ne change que la liste) : total, le mois en cours
  // (ou le dernier mois d'une période passée), nombre de dépenses.
  const total = (l) => l.reduce((s, d) => s + (d.montant || 0), 0);
  const cleMois = moisCle(periode ? Math.min(Date.now(), periode.fin - 1) : Date.now());
  const duMois = toutes.filter((d) => d.date && moisCle(d.date) === cleMois);
  // Une seule case (25/12) : le total et le nombre ; « ce mois-ci » seulement quand il diffère du total.
  const memeMois = duMois.length === toutes.length;
  $('kpi-depenses').replaceChildren(...[
    stat(euros(total(toutes)), 'dépensés', pluriel(toutes.length, 'dépense')),
    memeMois ? null : stat(euros(total(duMois)), cleMois === moisCle(Date.now()) ? 'ce mois-ci' : moisNom(cleMois), duMois.length ? pluriel(duMois.length, 'dépense') : 'aucune dépense'),
  ].filter(Boolean));
  const etat = (d) => {
    if (d.aVerifier) return badge('à vérifier', 'ko');
    if (d.confirmation) return badge('facture attendue', 'info');
    if (d.sansFactureVendeur) return badge('sans facture du vendeur', 'info');
    if (!(d.pieces || []).length && !d.justificatif) return badge('sans justificatif', 'warn');
    return null;
  };
  // Ordinateur : la liste en gros, rangée par mois (depensesParMois) ; le téléphone garde son tableau.
  // Téléphone aussi depuis le 30/12 (relecture à neuf : deux écrans différents pour la même chose).
  document.querySelector('[data-panneau="compta"]')?.classList.toggle('depenses-en-gros', !mensuel);
  if (!mensuel) depensesParMois(deps);
  else remplirTable($('t-achats'), [
    { titre: 'Dépense' }, { titre: 'État' }, { titre: 'Date', classe: 'pc' }, { titre: 'Catégorie', classe: 'pc' },
    { titre: 'TTC', n: 1 }, { titre: '', classe: 'pc' },
  ], deps.map((d) => {
    const tablettes = estAchat(d) ? donnees.stock.filter((t) => t.depense === d.id).length : 0;
    return { onclick: ouvrirDepense(d), cellules: [
      (() => { const c = nomEtDetail(d.libelle || d.fournisseur || 'Dépense', d.fournisseur, jour(d.date)); // montant : déjà dans sa colonne, à droite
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
  }

  const parCat = {};
  for (const d of deps) parCat[d.categorie] = (parCat[d.categorie] || 0) + d.montant;
  const cats = Object.entries(parCat).sort((a, b) => b[1] - a[1]);
  if (cats.length) {
    remplirTable($('t-categories'), [{ titre: 'Par catégorie' }, { titre: 'Montant', n: 1 }],
      cats.map(([k, v]) => [donnees.categories[k] || k, euros(v)]));
  } else {
    $('t-categories').replaceChildren();
  }
  $('carte-categories').hidden = !cats.length || mensuel;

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
  // En gros (30/12) : une ligne par virement, le plus récent d'abord, 10 au plus.
  const recents = virements.slice().reverse();
  const vLignes = grossesLignes(recents.slice(0, 10).map((m) => [jour(m.le), `${euros(-m.montant)}${m.disponibleLe ? `, arrivée le ${jour(m.disponibleLe)}` : ''}`]));
  $('virements-corps').replaceChildren(vLignes || h('p', { class: 'fg-note' }, 'Aucun virement sur cette période.'),
    recents.length > 10 ? h('p', { class: 'fg-note' }, `Et ${recents.length - 10} plus anciens.`) : '');
}

// Ordinateur, « plus gros, moins de choses » (Tanguy 29/12, images 16 et 19 de admin-calme-29-12) : le total en très
// gros, un grand champ de recherche avec « + Ajouter », « À traiter » avec l'état en couleur, puis les mois. Un mois
// fermé est un titre (nom, nombre, total, flèche), jamais une ligne qui ressemble à une dépense. Chaque dépense : le
// vendeur en gros, ce qui a été acheté dessous, la date, le montant. 3 lignes par bloc, puis « Voir les N autres ».
// Rien ne change dans les chiffres ni l'export.
const moisOuverts = new Set();
const blocsEnEntier = new Map();
let chercheDepenses = '';
let champDepenses = null; // le champ de recherche des dépenses, gardé d'un dessin à l'autre
let barreDepenses = null;
const sansAccents = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function depensesParMois(deps) {
  let zone = $('l-depenses');
  if (!zone) {
    zone = h('div', { id: 'l-depenses', class: 'grosse-liste' });
    $('t-achats').closest('.table').after(zone);
  }
  const aTraiter = (d) => d.aVerifier || d.confirmation || (!(d.pieces || []).length && !d.justificatif && !d.sansFactureVendeur);
  const etatEnCouleur = (d) => (d.aVerifier ? h('span', { class: 'gl-etat rouge' }, 'À vérifier')
    : d.confirmation ? h('span', { class: 'gl-etat' }, 'Facture à ajouter')
      : !(d.pieces || []).length && !d.justificatif && !d.sansFactureVendeur ? h('span', { class: 'gl-etat' }, 'Sans justificatif') : null);
  const q = sansAccents(chercheDepenses.trim());
  const trouve = (d) => !q || [d.fournisseur, d.libelle, donnees.categories[d.categorie], euros(d.montant), String((d.montant || 0) / 100).replace('.', ',')]
    .some((x) => sansAccents(x).includes(q));
  const liste = deps.filter(trouve);
  const ligne = (d, avecEtat) => h('a', { class: 'gl-ligne', href: `#depense/${encodeURIComponent(d.id)}`, 'data-titre': d.libelle || '' },
    h('span', { class: 'gl-nom' }, h('b', {}, d.fournisseur || d.libelle || 'Dépense'), d.fournisseur && d.libelle ? h('small', {}, d.libelle) : null),
    avecEtat ? etatEnCouleur(d) : null,
    h('span', { class: 'gl-date' }, d.date ? new Date(d.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : ''),
    h('span', { class: 'gl-montant' }, euros(d.montant)),
    h('span', { class: 'gl-fleche', 'aria-hidden': 'true' }, '›'));
  const bloc = (cle, lignes, avecEtat) => {
    // 5 lignes, puis « Voir 5 de plus » (Tanguy 31/12, même règle que toutes les listes).
    const n = q ? lignes.length : (blocsEnEntier.get(cle) || PAR_PAGE);
    const montrees = lignes.slice(0, n);
    const reste = lignes.length - montrees.length;
    return h('div', { class: 'gl-bloc' }, montrees.map((d) => ligne(d, avecEtat)),
      reste <= 0 ? null : h('button', { type: 'button', class: 'gl-ligne gl-plus', onclick: () => { blocsEnEntier.set(cle, n + PAR_PAGE); afficherCompta(); } },
        `Voir ${Math.min(PAR_PAGE, reste)} de plus`, h('span', { class: 'gl-fleche', 'aria-hidden': 'true' }, '›')));
  };
  // Le gros total suit ce qui est montré : filtre ou recherche compris (regard neuf 31/12).
  const total = liste.reduce((t, d) => t + (d.montant || 0), 0);
  const tri = filtreDepenses || q;
  const nomPeriode = $('p-choix') ? ($('p-choix').selectedOptions[0]?.textContent || '').toLowerCase() : '';
  // Un seul champ, gardé d'un dessin à l'autre : au téléphone, le recréer à chaque lettre faisait perdre le clavier
  // (regard neuf 31/12, « cdiscount » s'arrêtait à « c »).
  if (!champDepenses) {
    champDepenses = h('input', { type: 'search', class: 'gl-cherche', placeholder: 'Chercher un vendeur, un montant…', 'aria-label': 'Chercher une dépense' });
    champDepenses.addEventListener('input', () => { chercheDepenses = champDepenses.value; afficherCompta(); });
  }
  const champ = champDepenses;
  if (champ.value !== chercheDepenses) champ.value = chercheDepenses;
  const corps = [
    h('div', { class: 'gl-total' }, h('b', {}, euros(total)), h('span', {}, tri ? `pour ${pluriel(liste.length, 'dépense')} montrée${liste.length > 1 ? 's' : ''}` : `dépensés ${nomPeriode || 'sur la période'}`)),
    barreDepenses || (barreDepenses = h('div', { class: 'gl-barre' }, h('label', { class: 'gl-champ' }, h('span', { class: 'gl-loupe', 'aria-hidden': 'true' }), champ))),
  ];
  const urgent = filtreDepenses ? [] : liste.filter(aTraiter);
  if (urgent.length) {
    corps.push(h('div', { class: 'gl-tete' }, h('h2', {}, 'À traiter'), h('span', { class: 'gl-compte' }, String(urgent.length))));
    corps.push(bloc('a-traiter', urgent, true));
  }
  // Chaque mois compte TOUTES ses dépenses, « À traiter » comprises (même total que l'accueil et le Bilan, regard neuf 31/12).
  const reste = liste;
  const annee = new Date().getFullYear();
  const groupes = new Map();
  for (const d of reste) {
    const quand = new Date(d.date || 0);
    const cle = quand.getFullYear() < annee ? String(quand.getFullYear()) : moisCle(d.date || 0);
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(d);
  }
  let premier = true;
  for (const [cle, l] of groupes) {
    const ouvert = !!q || moisOuverts.has(cle) || (premier && !moisOuverts.has(`-${cle}`));
    premier = false;
    const nom = /^\d{4}$/.test(cle) ? cle : new Date(`${cle}-15`).toLocaleDateString('fr-FR', { month: 'long', ...(cle.slice(0, 4) !== String(annee) ? { year: 'numeric' } : {}) });
    const tete = h('button', { type: 'button', class: `gl-tete gl-mois${ouvert ? ' ouvert' : ''}`, 'aria-expanded': String(ouvert), onclick: () => {
      if (ouvert) { moisOuverts.delete(cle); moisOuverts.add(`-${cle}`); } else { moisOuverts.add(cle); moisOuverts.delete(`-${cle}`); }
      afficherCompta();
    } }, h('h2', {}, nom.charAt(0).toUpperCase() + nom.slice(1)), h('span', { class: 'gl-nb' }, pluriel(l.length, 'dépense')),
      h('span', { class: 'gl-somme' }, euros(l.reduce((t, d) => t + (d.montant || 0), 0))), h('span', { class: 'gl-chevron', 'aria-hidden': 'true' }, '›'));
    corps.push(tete);
    // Les « À traiter » sont comptées dans le mois mais montrées une seule fois, en haut (pas de ligne en double).
    const enHaut = urgent.length ? l.filter(aTraiter) : [];
    const ici = enHaut.length ? l.filter((d) => !aTraiter(d)) : l;
    if (ouvert) {
      if (ici.length) corps.push(bloc(cle, ici, !!filtreDepenses));
      if (enHaut.length) corps.push(h('p', { class: 'gl-note' }, `Et ${enHaut.length} dans « À traiter », en haut.`));
    }
  }
  if (!liste.length) corps.push(h('p', { class: 'gl-vide' }, q ? 'Aucune dépense ne correspond.' : filtreDepenses ? 'Aucune dépense de ce genre sur cette période.' : 'Aucune dépense sur cette période.'));
  // Rien n'a changé (la page est redessinée après « Ranger les factures », une donnée lue…) : la liste à l'écran
  // reste, au lieu d'être remplacée par un double exact qui « surgit » (balayage fluide, 29/12).
  const signature = corps.map((e) => e.outerHTML).join('');
  if (zone.signature === signature && zone.childElementCount) return;
  zone.signature = signature;
  // La barre de recherche ne quitte jamais la page : la déplacer ferait perdre le clavier au téléphone, où la page ne
  // peut pas rendre la main au champ toute seule (clavier.js).
  const [total0, barre, ...suite] = corps;
  for (const e of [...zone.children]) if (e !== barre) e.remove();
  if (barre.parentNode !== zone) zone.append(barre);
  zone.insertBefore(total0, barre);
  zone.append(...suite);
}

// ---------- Dépenses « chaque mois » (Tanguy 21/12) ----------

// Chaque abonnement = sa dépense modèle (recurrence « mensuelle ») et ses copies du mois (depuis = id du modèle), que le
// serveur ajoute à leur date avec « facture attendue » (confirmation) jusqu'à ce que la facture arrive.
const JOURS_FACTURE_MANQUANTE = 7; // même délai que functions/gestion.js
const instancesMensuelle = (m) => donnees.depenses.filter((d) => d.id === m.id || d.depuis === m.id).sort((a, b) => (b.date || 0) - (a.date || 0));
// Facture d'une dépense du mois : 'attendue' (pas encore là), 'manque' (7 jours après), 'recue', 'sans' (ni facture ni pièce).
function etatFactureMois(d, maintenant = Date.now()) {
  if (d.confirmation) return maintenant - (d.date || 0) > JOURS_FACTURE_MANQUANTE * 864e5 ? 'manque' : 'attendue';
  return (d.pieces || []).length || d.justificatif ? 'recue' : 'sans';
}
// Même début que factureMensuelleManquante (functions/gestion.js, sans « glisser ici » dans le récapitulatif) : « Facture Postmark de décembre pas reçue (attendue le 08/12) ».
function factureMensuelle(d) {
  const quand = new Date(d.date || 0);
  const mois = quand.toLocaleDateString('fr-FR', { month: 'long' });
  const jj = quand.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  return `Facture ${d.fournisseur || d.libelle} de ${mois} pas reçue (attendue le ${jj}) : la télécharger chez le vendeur puis la glisser ici ou l'envoyer à factures@`;
}

function afficherMensuelles() {
  const maintenant = Date.now();
  const cle = moisCle(maintenant);
  const nomMois = new Date(maintenant).toLocaleDateString('fr-FR', { month: 'long' });
  const modeles = donnees.depenses.filter(FILTRES_DEPENSES.mois);
  const lignes = modeles.map((m) => {
    const toutes = instancesMensuelle(m);
    const derniere = toutes[0] || m;
    const duMois = toutes.find((d) => d.date && moisCle(d.date) === cle);
    return { m, derniere, duMois, etat: duMois ? etatFactureMois(duMois, maintenant) : 'avenir' };
  }).sort((a, b) => (a.etat === 'manque' ? 0 : 1) - (b.etat === 'manque' ? 0 : 1) || (b.derniere.montant || 0) - (a.derniere.montant || 0));
  const total = lignes.reduce((s, l) => s + (l.derniere.montant || 0), 0);
  const recues = lignes.filter((l) => l.etat === 'recue').length;
  const dues = lignes.filter((l) => l.etat !== 'avenir').length;
  const manquent = lignes.filter((l) => l.etat === 'manque');
  $('kpi-depenses').replaceChildren(
    stat(euros(total), 'par mois', lignes.length ? pluriel(lignes.length, 'dépense') + ` qui revien${lignes.length > 1 ? 'nent' : 't'}` : null),
    stat(dues ? `${recues} sur ${dues}` : '—', `factures de ${nomMois} reçues`),
    stat(String(manquent.length), manquent.length > 1 ? 'factures qui manquent' : 'facture qui manque',
      manquent.length ? manquent.map((l) => `${l.m.fournisseur || l.m.libelle}, attendue le ${new Date(l.duMois.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`).join(' ; ') : null,
      manquent.length ? 'neg' : null),
  );
  const etats = {
    // La date attendue est dans la case du haut (« facture qui manque ») : la ligne reste courte au téléphone.
    manque: () => badge('pas reçue', 'ko'),
    attendue: () => badge('attendue', 'info'),
    recue: () => badge('reçue', 'ok'),
    sans: () => badge('sans justificatif', 'warn'),
    avenir: () => h('span', { class: 'muted small' }, 'pas encore'),
  };
  remplirTable($('t-achats'), [
    { titre: 'Ce qui revient chaque mois' }, { titre: `Facture de ${nomMois}` }, { titre: 'Revient', classe: 'pc' }, { titre: '', classe: 'pc' },
    { titre: 'Par mois', n: 1 }, { titre: '', classe: 'pc' },
  ], lignes.map(({ m, derniere, duMois, etat }) => {
    const cible = duMois || derniere;
    const c = nomEtDetail(m.libelle || m.fournisseur || 'Dépense', m.fournisseur, `le ${m.jourRecurrence || new Date(m.date).getDate()}`);
    c.append(h('small', { class: 'categorie' }, [m.fournisseur, donnees.categories[m.categorie] || m.categorie].filter(Boolean).join(' · ')));
    return { onclick: ouvrirDepense(cible), cellules: [
      // « Ne plus l'ajouter chaque mois » : dans le ⋮ de la page de la dépense modèle.
      c, etats[etat](cible), `le ${m.jourRecurrence || new Date(m.date).getDate()}`, '', euros(derniere.montant), ''] };
  }), {
    total: lignes.length ? ['Total', '', '', '', euros(total), ''] : null,
    aucun: ['Aucune dépense chaque mois', 'Cochez « Chaque mois » en ajoutant une dépense (hébergement, e-mails, forfait…).'],
  });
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
  document.title = `Papote Admin · ${titre}`;
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  // Une ligne en cours de modification ne garde la page que sur la MÊME fiche : venir d'une autre dépense (lien de
  // « À faire », retour…) redessine toujours la page de celle de l'adresse (23/12 : la facture Sosh montrait encore
  // l'achat Cdiscount laissé avec « Ce qui a été acheté » ouvert).
  if (zone.dataset.id === id && saisieEnCours(zone)) return;
  zone.dataset.id = id;
  const modif = (libelle, affiche, champ, opts = {}) => ligneModifiable(libelle, affiche, { ...opts, enregistrer: (v) => modifierDepense(d, { [champ]: v }) });
  const tablettes = donnees.stock.filter((t) => t.depense === d.id);
  const sims = donnees.sims.filter((l) => l.depense === d.id);
  const pieces = [...(d.pieces || []).map(lienPiece),
    d.justificatif ? h('a', { href: d.justificatif, target: '_blank', rel: 'noopener' }, 'Lien') : null].filter(Boolean);
  // Carte « À faire » en haut (passe téléphone, 24/12) : la facture lue dans un e-mail à vérifier, ou la facture qui
  // manque à ajouter. Elle remplace la carte « La facture » (sauf s'il faut y choisir la carte SIM concernée).
  const carteDepense = h('div', { class: 'card' });
  const aFaire = d.aVerifier ? carteVerifierDepense(d, carteDepense) : d.confirmation || !pieces.length ? carteAjouterFacture(d) : null;
  // Fiche « en gros » (Tanguy 29/12) : montant, date et facture en grands chiffres, les lignes utiles, « Modifier »
  // (une dépense reste modifiable : facture mal lue, faute de frappe), le rare dans les trois points.
  const champsModifier = [
    modif('Date', null, 'date', { valeur: dateChamp(d.date), type: 'date', convertir: (v) => {
      if (!v) throw new Error('Date manquante.');
      return dateSaisie(v);
    } }),
    modif('Vendeur', null, 'fournisseur', { valeur: d.fournisseur || '', propositions: vendeursConnus }),
    modif(achat ? 'Ce qui a été acheté' : 'Libellé', null, 'libelle', { valeur: d.libelle || '' }),
    modif('N° de commande', null, 'numero', { valeur: d.numero || '' }),
    modif('Catégorie', null, 'categorie', { valeur: d.categorie, options: Object.entries(donnees.categories) }),
    modif('Montant TTC', null, 'montant', { valeur: enEuros(d.montant), mode: 'decimal', suffixe: '€', convertir: (v) => {
      const c = convertirEuros(v);
      if (!c) throw new Error('Montant manquant.');
      return c;
    } }),
    modif('dont TVA', null, 'tva', { valeur: enEuros(d.tva), mode: 'decimal', suffixe: '€', convertir: (v) => (String(v).trim() ? convertirEuros(v) : null) }),
    // Service payé : trouvé par le vendeur ; on le corrige, ou on le choisit quand le vendeur en a plusieurs (OVH).
    ...(!['tablettes', 'sim', 'materiel', 'reparations', 'emballage', 'bureau', 'stores'].includes(d.categorie) || d.serviceLie
      ? [modif('Service', null, 'service', { valeur: d.service || d.serviceLie || '',
        options: [['', 'Automatique'], ['aucun', 'Aucun service'], ...(donnees.services || []).map((x) => [x.id, x.nom])], convertir: (v) => v || null })] : []),
    ...(d.categorie === 'sim' ? [modif('Carte SIM concernée', null, 'sim', { valeur: d.sim || '',
      options: [['', 'Aucune'], ...donnees.sims.filter((l) => l.statut !== 'resiliee' || l.id === d.sim)
        .map((l) => [l.id, [l.operateur, l.numero || fin4(l.iccid)].filter(Boolean).join(' · ') || 'Carte SIM'])],
      convertir: (v) => v || null })] : []),
    modif('Commentaire', null, 'commentaire', { valeur: d.commentaire || '', long: true }),
  ];
  const etatFacture = d.aVerifier ? ['à vérifier', true] : d.confirmation ? ['à ajouter', true] : d.sansFactureVendeur ? ['sans facture', false]
    : pieces.length ? ['reçue', false] : ['à ajouter', true];
  const chiffres = [
    { valeur: euros(d.montant), texte: d.tva != null ? `dont ${euros(d.tva)} de TVA` : 'TTC' },
    { valeur: jourCourt(d.date), texte: 'date' },
    { valeur: etatFacture[0], texte: 'facture', rouge: etatFacture[1] },
  ];
  const simConcernee = d.sim && donnees.sims.find((l) => l.id === d.sim);
  const lignesFiche = [
    ['Vendeur', d.fournisseur || '—'],
    [achat ? 'Acheté' : 'Libellé', d.libelle || '—'],
    d.numero ? ['N° de commande', d.numero] : null,
    ['Catégorie', donnees.categories[d.categorie] || d.categorie || '—'],
    d.serviceLie ? ['Service', nomService(d.serviceLie)] : null,
    d.recurrence ? ['Chaque mois', 'oui, ajoutée toute seule'] : null,
    simConcernee ? ['Carte SIM', [simConcernee.numero || fin4(simConcernee.iccid), simConcernee.operateur].filter(Boolean).join(', '), `#sim/${encodeURIComponent(simConcernee.id)}`] : null,
    ...sims.filter((l) => l !== simConcernee).map((l) => ['Carte SIM', l.numero || (l.iccid ? `ICCID\u00a0${fin4(l.iccid)}` : 'numéro à saisir'), `#sim/${encodeURIComponent(l.id)}`]),
    ...tablettes.map((t) => ['Tablette', [t.ref || t.numero || t.modele || 'Tablette', donnees.etats[etatTablette(t)] || t.etat].filter(Boolean).join(', '), `#tablette/${encodeURIComponent(t.id)}`]),
    d.commentaire ? ['Commentaire', d.commentaire] : null,
  ].filter(Boolean);
  const voirDocs = pieces.length ? { libelle: 'Documents', faire: () => montrerListe('Documents', h('div', { class: 'pieces-liste' }, pieces)) } : null;
  zone.replaceChildren(...[
    h('div', { class: 'tete-fiche' }, h('h2', {}, titre), h('span', { class: 'espace' }),
      h('div', { class: 'tete-actions' }, h('div', { class: 'no-print' }, menuPoints([
        voirDocs,
        { libelle: 'Historique des changements', faire: () => { const x = carteHistorique('depense', d.id, { traduire: traduireHistorique }); montrerListe('Historique des changements', x); x.open = true; } },
        { section: '' },
        { libelle: 'Joindre un justificatif', faire: () => { fichierDepense = d.id; choixFichier.click(); } },
        // Pièce lue dans un e-mail prise à tort pour la facture : l'achat repasse en « facture attendue ».
        !d.confirmation && pieces.length && d.source ? { libelle: 'Ce n\'est pas la facture', faire: () => boutonPasLaFacture(d).click() } : null,
        d.recurrence ? { libelle: 'Ne plus l\'ajouter chaque mois', faire: () => arreterDepense(d) } : null,
        { section: '' },
        { libelle: 'Supprimer la dépense', danger: true, faire: async () => { if (await supprimerDepense(d)) location.hash = '#compta/depenses'; } },
      ], `Actions pour « ${d.libelle} »`, { menu: true })))),
    aFaire,
    h('div', { class: 'fg-chiffres' }, ...chiffres.map((x) => h('div', { class: `fg-chiffre${x.rouge ? ' rouge' : ''}` }, h('b', {}, x.valeur), h('span', {}, x.texte)))),
    h('div', { class: 'fg-lignes' }, ...lignesFiche.map(([k, v, lien]) => h(lien ? 'a' : 'div', { class: 'fg-ligne', href: lien || null },
      h('span', { class: 'fg-libelle' }, k), h('b', { class: classeValeur(v) }, v), lien ? h('span', { class: 'fg-fleche', 'aria-hidden': 'true' }, '›') : null))),
    h('div', { class: 'fg-boutons no-print' },
      h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-depense': '', onclick: () => modifierCarte(achat ? 'Modifier l\'achat' : 'Modifier la dépense', champsModifier.map((x) => x[1])) }, 'Modifier'),
      !aFaire && pieces.length ? h('button', { type: 'button', class: 'secondary fg-bouton', onclick: () => { const p = (d.pieces || [])[0]; if (p) lienPiece(p).click(); } }, 'Voir la facture') : null),
  ].filter(Boolean));
  zone.classList.add('fiche-gros');
}


const remplirCarte = (carte, ...enfants) => { carte.append(...enfants.filter(Boolean)); return carte; };


// Bouton qui ouvre le choix du fichier de la facture (plusieurs fichiers possibles).
function boutonAjouterFacture(d, libelle, classe) {
  const b = h('button', { type: 'button', class: classe, id: 'dd-ajouter-facture' }, libelle);
  b.addEventListener('click', () => {
    if (b.classList.contains('charge')) return;
    fichierDepense = d.id;
    boutonFichier = b;
    choixFichier.click();
  });
  return b;
}

// Fiche « en gros » : une valeur longue (notes, libellé) en texte normal, pas un pavé en gras.
// Fiche « en gros » (29/12, « applique ça de partout ») : trois grands chiffres puis une liste de lignes ; une ligne
// [libellé, valeur, lien] devient un lien entier quand elle mène quelque part.
function grosChiffres(chiffres) {
  return h('div', { class: 'fg-chiffres' }, ...chiffres.map((x) => h('div', { class: `fg-chiffre${x.rouge ? ' rouge' : ''}` }, h('b', {}, x.valeur), h('span', {}, x.texte))));
}
function grossesLignes(lignes, classe = '') {
  const vues = lignes.filter(Boolean);
  if (!vues.length) return null;
  // Une valeur longue : toute la liste en poids normal, pour ne pas mélanger gras et maigre (30/12).
  const poids = vues.some(([, v]) => classeValeur(v).includes('long')) ? 'fg-valeur long' : 'fg-valeur';
  return h('div', { class: `fg-lignes ${classe}`.trim() }, ...vues.map(([k, v, lien, externe]) => h(lien ? 'a' : 'div', {
    class: 'fg-ligne', href: lien || null, target: externe ? '_blank' : null, rel: externe ? 'noopener' : null,
  }, h('span', { class: 'fg-libelle' }, k), h('b', { class: poids }, v instanceof Node && v.tagName === 'A' ? v.textContent : v),
  lien ? h('span', { class: 'fg-fleche', 'aria-hidden': 'true' }, externe ? '↗' : '›') : null)));
}

function classeValeur(v) {
  const t = v instanceof Node ? v.textContent : String(v ?? '');
  // Au-delà d'environ deux lignes de téléphone (balayage --mesures « gras sur 3 lignes », 30/12) : poids normal.
  return t.length > 32 ? 'fg-valeur long' : 'fg-valeur';
}

// À faire : vérifier la dépense lue dans un e-mail. Le résumé, le document, puis « Tout est juste » ou « Corriger ».
function carteVerifierDepense(d, carteDepense) {
  const pieces = [...(d.pieces || []).map(lienPiece),
    d.justificatif ? h('a', { href: d.justificatif, target: '_blank', rel: 'noopener' }, 'Lien') : null].filter(Boolean);
  const corriger = h('button', { type: 'button', class: 'secondary', onclick: () => {
    // La fenêtre « Modifier » de la fiche, avec tous les champs de la dépense.
    const modifier = carteDepense.querySelector('[data-modifier-depense]') || document.querySelector('#dd-corps [data-modifier-depense]');
    if (modifier) modifier.click();
  } }, 'Corriger');
  return carteAFaire({
    titre: 'Vérifier cette facture',
    texte: `${sourceDepense(d)} : comparez avec le document.`,
    corps: [
      h('div', { class: 'a-faire-resume' },
        h('span', {}, h('strong', {}, d.fournisseur || d.libelle || 'Vendeur ?'), h('br'),
          h('small', { class: 'muted' }, [jour(d.date), donnees.categories[d.categorie] || d.categorie].filter(Boolean).join(' · '))),
        h('strong', { class: 'montant' }, euros(d.montant))),
      d.remarque ? h('p', { class: 'small' }, d.remarque) : null,
      pieces.length ? h('div', { class: 'pieces-liste a-faire-doc' }, ...pieces) : null,
    ],
    actions: [
      h('div', { class: 'a-faire-deux' },
        h('button', { type: 'button', class: 'primary', id: 'dd-valider', onclick: () => verifierDepense(d) }, 'Tout est juste'), corriger),
      pieces.length && d.source ? boutonPasLaFacture(d) : null,
    ],
  });
}

// À faire : la facture manque. Le fichier (PDF ou photo), ou le mail du vendeur transféré à factures@.
const ADRESSE_FACTURES = 'factures@mapapote.fr';
function carteAjouterFacture(d) {
  // Même taille que « Choisir le PDF » (Tanguy 29/12 : boutons de tailles différentes) : pleine largeur, sous l'adresse.
  const copier = h('button', { type: 'button', class: 'secondary a-faire-copier', onclick: async () => {
    try { await navigator.clipboard.writeText(ADRESSE_FACTURES); annoncer('Adresse copiée'); } catch { prevenir(`Adresse : ${ADRESSE_FACTURES}`); }
  } }, 'Copier l\'adresse');
  // Document déjà joint (confirmation de commande, mail du vendeur) : dit ce qu'il est et se montre ici (29/12, Tanguy :
  // « ça ne m'a pas joint le moindre txt », alors que le PDF Temu était bien là, mais caché).
  const joints = (d.pieces || []).map(lienPiece);
  return carteAFaire({
    titre: 'Ajouter la facture',
    texte: joints.length && d.confirmation
      ? `Reçu : la confirmation de commande, pas la facture. Téléchargez la facture ${d.fournisseur ? `chez ${d.fournisseur}` : 'chez le vendeur'}, puis ajoutez-la ici.`
      : `${d.confirmation ? 'Pas encore reçue. ' : ''}Téléchargez-la ${d.fournisseur ? `chez ${d.fournisseur}` : 'chez le vendeur'}, puis ajoutez-la ici.`,
    corps: joints.length ? [h('div', { class: 'pieces-liste a-faire-doc' }, ...joints)] : undefined,
    actions: boutonAjouterFacture(d, 'Choisir le PDF ou une photo', 'primary'),
    apres: [h('p', { class: 'small muted a-faire-ou' }, 'ou transférez le mail du vendeur à'),
      h('p', { class: 'a-faire-adresse-seule' }, h('strong', {}, ADRESSE_FACTURES)), copier,
      boutonSansFactureVendeur(d)],
  });
}

// Vendeur qui ne fait pas de facture (Temu, Tanguy 29/12) : la confirmation de commande sert de justificatif, l'achat
// sort de « À faire » et reste « sans facture du vendeur » pour le comptable. Sans document joint, on le demande d'abord.
function boutonSansFactureVendeur(d) {
  const aDoc = (d.pieces || []).length > 0 || !!d.justificatif;
  const noter = () => appeler('gestionDepense', { action: 'sansFactureVendeur', id: d.id });
  const qui = d.fournisseur || 'Le vendeur';
  const b = h('button', { type: 'button', class: 'link small a-faire-sans-facture no-print', id: 'dd-sans-facture' }, `${qui} ne fait pas de facture`);
  b.addEventListener('click', async () => {
    if (b.disabled) return;
    if (!aDoc) {
      if (!await demander(`${qui} ne fait pas de facture ?\n\nAjoutez la confirmation de commande (PDF, photo ou capture d'écran) : elle servira de justificatif, et l'achat restera noté « sans facture du vendeur » pour le comptable.`, { oui: 'Choisir le fichier' })) return;
      fichierDepense = d.id;
      boutonFichier = b;
      apresFichier = noter;
      choixFichier.click();
      return;
    }
    if (!await demander(`${qui} ne fait pas de facture ?\n\nLe document joint sert de justificatif. L'achat sort de « À faire » et reste noté « sans facture du vendeur » pour le comptable.`, { oui: 'Oui, sans facture' })) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await patienter('Achat noté…', noter);
      donnees = await lireDonnees(true);
      afficherTout();
      annoncer('Achat noté sans facture du vendeur');
    } catch (e) {
      prevenir(messageErreur(e), { lien: lienErreur(e) });
    } finally {
      b.disabled = false;
      boutonCharge(b, false);
    }
  });
  return b;
}


// Pièce lue automatiquement par erreur comme la facture (« Justificatif d'achat » Sosh, 8/11) : l'achat repasse
// en « facture pas encore reçue » (rappel, et la vraie facture reçue par e-mail le rejoindra).
function boutonPasLaFacture(d) {
  const b = h('button', { type: 'button', class: 'secondary small-btn no-print', id: 'dd-pas-la-facture' }, 'Ce n\'est pas la facture');
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (b.disabled) return;
    if (!await demander('Ce fichier n\'est pas la facture ?\n\nL\'achat repasse en « facture attendue ». La vraie facture le rejoindra à son arrivée.', { oui: 'Ce n\'est pas la facture' })) return;
    b.disabled = true;
    boutonCharge(b, true);
    try {
      await appeler('gestionDepense', { action: 'attendreFacture', id: d.id });
      donnees = await lireDonnees(true);
      afficherTout();
      signalerChangement();
      annoncer('Noté : facture attendue');
    } catch (err) {
      b.disabled = false;
      boutonCharge(b, false);
      prevenir(messageErreur(err), { lien: lienErreur(err) });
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
    // La page suit tout de suite (29/12 : la carte « Vérifier » restait le temps de tout relire) ; la relecture complète
    // se fait derrière.
    d.aVerifier = false;
    afficherTout();
    signalerChangement();
    // Passe « moins de touchers » (24/12) : la facture suivante à vérifier s'ouvre tout de suite.
    const suite = donnees.depenses.find((x) => x.aVerifier && x.id !== d.id);
    if (suite) {
      annoncer('Vérifiée. Facture suivante');
      location.hash = `#depense/${encodeURIComponent(suite.id)}`;
    } else annoncer('Vérifiée. Plus aucune facture à vérifier');
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
  }
}

async function modifierDepense(d, champs) {
  try {
    const r = await appeler('gestionDepense', { action: 'modifier', id: d.id, champs });
    donnees = await lireDonnees(true);
    afficherTout();
    signalerChangement();
    annoncer('Dépense corrigée');
    // Mois déjà clôturé : ses livres envoyés ne contiennent pas la correction.
    for (const m of (r && r.moisClos) || []) {
      const [a, n] = m.split('-').map(Number);
      const nom = new Date(a, n - 1, 15).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      if (await demander(`Refaire la clôture de ${nom} ?\n\nLe mois est déjà clôturé, sans cette correction. Les nouveaux fichiers partent par e-mail.`, { oui: 'Refaire la clôture', non: 'Plus tard' })) {
        await patienter('Clôture en cours…', () => appeler('gestionCloturer', { mois: m }));
        annoncer(`Clôture de ${nom} refaite`);
      }
    }
    return true;
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
    return false;
  }
}

async function arreterDepense(d) {
  if (!await demander(`Ne plus ajouter « ${d.libelle} » chaque mois ?\n\nLes dépenses déjà inscrites restent.`, { oui: 'Arrêter chaque mois' })) return;
  try {
    await patienter('Enregistrement…', () => appeler('gestionDepense', { action: 'arreter', id: d.id }));
    signalerChangement();
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
  }
}

async function supprimerDepense(d) {
  if (!await demander(`Supprimer la dépense « ${d.libelle} » ?\n\n**${euros(d.montant)}**. Ses justificatifs partent avec elle.`, { oui: 'Supprimer', danger: true })) return;
  try {
    await patienter('Suppression de la dépense…', () => appeler('gestionDepense', { action: 'supprimer', id: d.id }));
    signalerChangement();
    return true;
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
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

// ---------- Fenêtres et formulaires ----------

document.querySelectorAll('dialog .fermer:not(.fermer-pc)').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
// Clic sur le fond : ferme la fenêtre, sauf « Installer une tablette » (28/12 : un clic à côté l'a coupée en plein contrôle).
// Fenêtre où l'on saisit quelque chose (champ, liste) : plus de fermeture d'un clic à côté (Tanguy 29/12), Annuler ou Échap.
document.querySelectorAll('dialog:not(.installer-pc)').forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d && !d.querySelector('input:not([type=hidden]), textarea, select')) d.close();
}));

// Vendeurs déjà utilisés (dépenses et services), du plus fréquent au moins fréquent : proposés sous le champ « Vendeur ».
function vendeursConnus() {
  const compte = new Map();
  for (const x of [...(donnees.depenses || []), ...(donnees.services || [])]) {
    const n = String(x.fournisseur || '').trim();
    if (n) compte.set(n, (compte.get(n) || 0) + 1);
  }
  return [...compte].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([n]) => n);
}

let formulairesPrets = false;
function preparerFormulaires() {
  if (formulairesPrets) return;
  formulairesPrets = true;
  $('filtre-stock').append(...Object.entries(GROUPES_STOCK).map(([k, [v]]) => h('option', { value: k }, v)),
    ...Object.entries(donnees.etats).map(([k, v]) => h('option', { value: k }, v)));
  $('filtre-sim').append(...Object.entries(donnees.statutsSim).map(([k, v]) => h('option', { value: k }, v)));
  $('f-depense').elements.categorie.append(...Object.entries(donnees.categories)
    .map(([k, v]) => h('option', { value: k, selected: k === 'autre' }, v)));
  // Ajouter une dépense ou un achat : les vendeurs déjà utilisés proposés sous le champ « Fournisseur ».
  for (const id of ['f-depense', 'f-stock']) {
    const champ = $(id).elements.fournisseur;
    if (champ) champ.after(propositionsSous(champ, vendeursConnus()));
  }
}

// Ajouts (achat de tablettes, dépense, commande offerte) : le formulaire s'affiche dans sa page
// (#nouveau/…), plus dans une fenêtre par-dessus ; « Retour » ou l'enregistrement ramènent d'où l'on venait.
const NOUVEAUX = {
  achat: { form: 'f-stock', titre: 'Ajouter un achat de tablettes', menu: 'compta' },
  depense: { form: 'f-depense', titre: 'Ajouter une dépense', menu: 'compta' },
  offerte: { form: 'f-offerte', titre: 'Commande offerte', menu: 'commandes' },
};
const CLE_NOUVEAU = { 'd-achat': 'achat', 'd-depense': 'depense', 'd-offerte': 'offerte' };
let retourNouveau = null;
const nouveauOuvert = () => (location.hash.match(/^#nouveau\/(\w+)/) || [])[1] || null;
function allerNouveau(cle) {
  if (!nouveauOuvert()) retourNouveau = location.hash || '#accueil';
  $(NOUVEAUX[cle].form).dataset.pret = '1';
  if (location.hash !== `#nouveau/${cle}`) location.hash = `#nouveau/${cle}`;
  else remplirNouveau(cle);
}
function remplirNouveau(cle) {
  const n = NOUVEAUX[cle];
  if (!n) { location.hash = '#accueil'; return; }
  const f = $(n.form);
  // Données relues pendant la saisie : rien ne bouge.
  if ($('nv-corps').contains(f) && !f.dataset.pret) return;
  // Page ouverte directement (lien, rechargement) : formulaire remis à zéro.
  if (!f.dataset.pret) {
    if (cle === 'offerte') preparerOfferte(); else viderFormulaire(f);
  }
  delete f.dataset.pret;
  $('titre-page').textContent = n.titre;
  document.title = `Papote Admin · ${n.titre}`;
  $('nv-titre').textContent = n.titre;
  $('nv-retour').href = retourNouveau || `#${n.menu}`;
  document.querySelectorAll('.nav a[data-page]').forEach((a) => a.classList.toggle('actif', a.dataset.page === n.menu));
  // Le formulaire d'un autre ajout retourne à sa place cachée.
  for (const x of [...$('nv-corps').children]) if (x !== f) document.getElementById(Object.keys(CLE_NOUVEAU).find((d) => NOUVEAUX[CLE_NOUVEAU[d]].form === x.id)).append(x);
  if (!$('nv-corps').contains(f)) $('nv-corps').append(f);
  (f.querySelector('input:not([type="file"]):not([type="date"]), select') || f).focus();
}
// Page quittée : le formulaire retourne à sa place cachée (la prochaine ouverture repart de zéro).
window.addEventListener('hashchange', () => {
  if (nouveauOuvert()) return;
  for (const x of [...$('nv-corps').children]) document.getElementById(Object.keys(CLE_NOUVEAU).find((d) => NOUVEAUX[CLE_NOUVEAU[d]].form === x.id)).append(x);
});
function fermerNouveau() {
  const cle = nouveauOuvert();
  location.hash = retourNouveau || (cle ? `#${NOUVEAUX[cle].menu}` : '#accueil');
  retourNouveau = null;
}
function viderFormulaire(f) {
  f.reset();
  materielLu.delete(f);
  const aujourdhui = new Date().toLocaleDateString('sv-SE');
  f.querySelectorAll('input[type="date"]').forEach((i) => { i.value = aujourdhui; });
  f.querySelector('.f-msg').hidden = true;
}
function ouvrirFormulaire(id) {
  viderFormulaire($(id).querySelector('form') || $(NOUVEAUX[CLE_NOUVEAU[id]].form));
  allerNouveau(CLE_NOUVEAU[id]);
}
$('btn-achat-2').addEventListener('click', () => $('btn-achat').click());
$('btn-achat').addEventListener('click', () => ouvrirFormulaire('d-achat'));
$('btn-depense').addEventListener('click', () => ouvrirFormulaire('d-depense'));

const dateSaisie = (v) => {
  const [a, m, j] = v.split('-').map(Number);
  return new Date(a, m - 1, j, 12).getTime();
};

function message(form, texte, ok) {
  const p = form.querySelector('.f-msg');
  p.textContent = texte;
  p.className = `f-msg small ${ok ? 'muted' : 'error'}`;
  p.hidden = false;
}

// Action d'un formulaire : bouton désactivé pendant l'envoi, message d'erreur lisible, relecture des données.
// Pendant l'envoi : une roue dans le bouton qui valide ; à la fin, « Enregistré ✓ » en bas de l'écran.
async function enregistrer(form, action, annonce = 'Enregistré') {
  const boutons = form.querySelectorAll('button');
  const valider = form.querySelector('button[type="submit"]') || form.querySelector('button.primary');
  boutons.forEach((b) => { b.disabled = true; });
  boutonCharge(valider, true);
  form.querySelector('.f-msg').hidden = true;
  try {
    await action();
    donnees = await lireDonnees(true);
    afficherTout();
    // null : la fenêtre ouverte dit elle-même le résultat.
    if (annonce !== null) annoncer(typeof annonce === 'string' && !annonce.endsWith('…') ? annonce : 'Enregistré');
    document.dispatchEvent(new CustomEvent('papote:listes'));
    return true;
  } catch (e) {
    console.error(e);
    message(form, messageErreur(e));
    return false;
  } finally {
    boutons.forEach((b) => { b.disabled = false; });
    boutonCharge(valider, false);
  }
}

$('f-stock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const prix = enCentimes(f.prix.value);
  const tva = enCentimes(f.tva.value);
  if (!prix || Number.isNaN(tva)) return message(f, 'Montant illisible (ex. 89,90).');
  const numeros = f.numeros.value.split('\n').map((n) => n.trim()).filter(Boolean);
  const quantite = Number(f.quantite.value);
  if (numeros.length > quantite) return message(f, `${numeros.length} numéros pour ${pluriel(quantite, 'tablette')}.`);
  const fichiers = [...f.piece.files];
  const ok = await enregistrer(f, async () => {
    const r = await appeler('gestionStock', {
      action: 'ajouter', quantite, modele: f.modele.value, fournisseur: f.fournisseur.value,
      prixAchat: prix, tva, acheteeLe: dateSaisie(f.date.value), numeros, numeroFacture: f.numero.value,
      materiel: materielLu.get(f) || null,
    });
    if (fichiers.length && r.depense) await envoyerPieces('depenses', r.depense, fichiers);
  });
  if (ok) {
    fermerNouveau();
    signalerChangement();
  }
});

$('f-depense').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const montant = enCentimes(f.montant.value);
  const tva = enCentimes(f.tva.value);
  if (!montant || Number.isNaN(tva)) return message(f, 'Montant illisible (ex. 12,00).');
  const fichiers = [...f.piece.files];
  const date = dateSaisie(f.date.value);
  // Déjà enregistrée ? (Tanguy 21/12) : même vendeur et même n°, ou même montant à 3 jours. On demande, rien n'est bloqué.
  const deja = doublonDepense(donnees.depenses, { fournisseur: f.fournisseur.value.trim(), numero: f.numero.value, montant, date: date || Date.now() });
  if (deja) {
    const r = await questionDoublon(deja);
    if (r === true) { location.hash = `#depense/${encodeURIComponent(deja.id)}`; return; }
    if (r !== false) return;
  }
  const ok = await enregistrer(f, async () => {
    const r = await appeler('gestionDepense', {
      action: 'ajouter', date, categorie: f.categorie.value,
      fournisseur: f.fournisseur.value, libelle: f.libelle.value, montant, tva,
      numero: f.numero.value, recurrente: f.recurrente.checked, materiel: materielLu.get(f) || null,
      memeSiDoublon: !!deja,
    });
    // Enregistrée entre-temps ailleurs (relevé des e-mails) : le serveur n'ajoute rien.
    if (r && r.doublon) throw new Error('Cette facture vient d\'être enregistrée (relevé des e-mails) : elle est déjà dans la liste.');
    if (fichiers.length) await envoyerPieces('depenses', r.id, fichiers);
  });
  if (ok) {
    fermerNouveau();
    signalerChangement();
  }
});

// Même règle que doublonDepense (functions/gestion.js) : même vendeur et même n°, ou même montant à 3 jours près.
const nomVendeur = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function memeVendeur(a, b) {
  const x = nomVendeur(a);
  const y = nomVendeur(b);
  return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x))));
}
function doublonDepense(depenses, d) {
  if (!d || !d.fournisseur) return null;
  const num = (x) => String(x || '').replace(/\s/g, '').toLowerCase();
  const quand = (x) => Math.abs((x.date || 0) - (d.date || 0));
  return depenses.filter((x) => memeVendeur(x.fournisseur, d.fournisseur) && (
    (num(d.numero) && num(x.numero) === num(d.numero))
    || (d.montant != null && x.montant === d.montant && quand(x) <= 3 * 864e5))).sort((a, b) => quand(a) - quand(b))[0] || null;
}
// « Voir l'autre » : true ; « Ajouter quand même » : false ; croix : null.
function questionDoublon(x) {
  const quoi = [x.fournisseur, x.numero ? `n° ${x.numero}` : null].filter(Boolean).join(' ');
  const texte = x.confirmation && x.depuis
    ? `Déjà enregistrée ?\n\n**${quoi}** de ce mois attend sa facture : joignez-la sur sa page.`
    : `Déjà enregistrée ?\n\n**${quoi}**, **${euros(x.montant)}**, du ${jour(x.date)}.`;
  return demander(texte, { oui: 'Voir l\'autre', non: 'Ajouter quand même' });
}

// ---------- Lecture automatique des factures ----------

const TYPES_LECTURE = /^(application\/pdf|image\/(png|jpeg|webp|gif))$/;
const enEuros = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

async function fichierLisible(brut) {
  const fichier = await alleger(brut);
  if (!TYPES_LECTURE.test(fichier.type)) throw new Error('Lecture automatique : PDF, JPEG ou PNG seulement.');
  if (fichier.size > MAX_PIECE) throw new Error(`${fichier.name} dépasse 6 Mo.`);
  return { nom: fichier.name, type: fichier.type, contenu: await lireFichier(fichier) };
}
const lireFacture = async (brut) => appeler('gestionLireFacture', await fichierLisible(brut));

// Seuls les champs lus sur la facture sont remplacés.
function appliquer(f, valeurs) {
  for (const [k, v] of Object.entries(valeurs)) {
    if (v != null && v !== '' && f.elements[k]) f.elements[k].value = v;
  }
}

function remplirAchat(f, r) {
  const t = r.tablettes || {};
  const quantite = t.quantite || 1;
  appliquer(f, {
    quantite: t.quantite,
    date: r.date && new Date(r.date).toLocaleDateString('sv-SE'),
    modele: t.modele,
    fournisseur: r.fournisseur,
    prix: enEuros(t.prixAchat != null ? t.prixAchat : r.montant != null ? Math.round(r.montant / quantite) : null),
    tva: enEuros(r.tva != null ? Math.round(r.tva / quantite) : null),
    numero: r.numero,
    numeros: t.numeros && t.numeros.length ? t.numeros.join('\n') : null,
  });
}

function remplirDepense(f, r) {
  appliquer(f, {
    date: r.date && new Date(r.date).toLocaleDateString('sv-SE'),
    categorie: r.categorie,
    fournisseur: r.fournisseur,
    libelle: r.libelle,
    montant: enEuros(r.montant),
    tva: enEuros(r.tva),
    numero: r.numero,
  });
}

// Cartes SIM et accessoires lus sur la facture : ajoutés au stock en même temps que la fiche.
const materielLu = new Map(); // formulaire → { cartesSim, accessoires }
function materielTexte(m) {
  if (!m) return '';
  const x = [
    m.cartesSim ? `${m.cartesSim.quantite} carte${m.cartesSim.quantite > 1 ? 's' : ''} SIM` : null,
    ...(m.accessoires || []).map((a) => `${a.quantite} × ${a.nom}`),
  ].filter(Boolean);
  return x.length ? `En plus, iront dans le stock : ${x.join(', ')}.` : '';
}
const messageLu = (r) => ['Fiche remplie d\'après le document : vérifiez avant d\'enregistrer.',
  r.devise && r.devise !== 'EUR' ? (r.montant == null ? `Facture en ${r.devise} : écrivez le montant débité en euros.` : `Facture en ${r.devise}, montant débité en euros trouvé dans le document.`) : null, materielTexte(r), r.remarque].filter(Boolean).join(' ');

// Lit la facture choisie dans le formulaire et remplit la fiche ; renvoie la lecture (ou null).
async function preremplir(f, fichier) {
  const bouton = f.querySelector('button[type="submit"]');
  bouton.disabled = true;
  message(f, 'Lecture de la facture…', true);
  try {
    const r = await lireFacture(fichier);
    if (!r.facture) {
      message(f, 'Ce document ne ressemble pas à une facture : remplissez la fiche à la main.');
      return null;
    }
    (f.id === 'f-stock' ? remplirAchat : remplirDepense)(f, r);
    materielLu.set(f, { cartesSim: r.cartesSim, accessoires: r.accessoires });
    message(f, messageLu(r), true);
    return r;
  } catch (e) {
    message(f, messageErreur(e));
    return null;
  } finally {
    bouton.disabled = false;
  }
}

// Choix du fichier sans le bouton standard du navigateur (« Choose Files / No file chosen », « Aucun fichier
// choisi ») : un bouton Papote et le nom du fichier choisi (passe « vrai utilisateur », 09/12). Le vrai champ reste
// dans le formulaire (lu par f.piece.files), caché.
function majNomFichier(f) {
  const nom = f.querySelector('.choix-fichier-nom');
  if (!nom) return;
  const fichiers = [...(f.piece.files || [])];
  nom.textContent = fichiers.length ? fichiers.map((x) => x.name).join(', ') : 'Aucun fichier choisi';
  nom.classList.toggle('muted', !fichiers.length);
}
for (const id of ['f-stock', 'f-depense']) {
  const f = $(id);
  const bouton = h('button', { type: 'button', class: 'secondary small-btn' }, 'Choisir un fichier');
  bouton.addEventListener('click', (e) => { e.preventDefault(); f.piece.click(); });
  f.piece.classList.add('sr-only');
  f.piece.tabIndex = -1;
  f.piece.after(h('span', { class: 'choix-fichier' }, bouton, h('span', { class: 'choix-fichier-nom muted' }, 'Aucun fichier choisi')));
  f.piece.addEventListener('change', () => {
    majNomFichier(f);
    if (f.piece.files[0]) preremplir(f, f.piece.files[0]);
  });
  f.addEventListener('reset', () => setTimeout(() => majNomFichier(f), 0));
}

function mettreFichier(f, fichier) {
  const dt = new DataTransfer();
  dt.items.add(fichier);
  f.piece.files = dt.files;
  majNomFichier(f);
}

// Fiche à remplir pour un fichier : dépense, ou achat de tablettes si c'en est un.
async function deposer(fichier) {
  const fd = $('f-depense');
  ouvrirFormulaire('d-depense');
  mettreFichier(fd, fichier);
  const r = await preremplir(fd, fichier);
  if (r && r.tablettes) {
    ouvrirFormulaire('d-achat');
    const fa = $('f-stock');
    mettreFichier(fa, fichier);
    remplirAchat(fa, r);
    materielLu.set(fa, materielLu.get(fd));
    materielLu.delete(fd);
    message(fa, messageLu(r), true);
  }
}

installerDepot({
  preparer: fichierLisible,
  telecharger: documentRecu,
  // Le commentaire déjà écrit n'est pas perdu : il sert de libellé si la fiche n'en a pas.
  remplir: async (fichier, relire, commentaire) => {
    if (relire) await deposer(fichier);
    else { ouvrirFormulaire('d-depense'); mettreFichier($('f-depense'), fichier); }
    if (commentaire && !$('f-depense').libelle.value) $('f-depense').libelle.value = commentaire;
  },
  relire: async () => { donnees = await lireDonnees(true); afficherTout(); signalerChangement(); },
  annoncer,
});

// Glisser-déposer des fichiers n'importe où sur la page : un seul sur un formulaire ouvert le remplit ; sinon chaque
// facture est lue et rangée (Compta > Dépenses).
const avecFichiers = (e) => [...(e.dataTransfer && e.dataTransfer.types) || []].includes('Files');
document.addEventListener('dragover', (e) => {
  if (!avecFichiers(e) || $('dashboard').hidden) return;
  e.preventDefault();
  document.body.classList.add('depot-actif');
});
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('depot-actif');
});
document.addEventListener('drop', (e) => {
  document.body.classList.remove('depot-actif');
  if (!avecFichiers(e) || $('dashboard').hidden) return;
  e.preventDefault();
  const fichiers = [...e.dataTransfer.files];
  const [fichier] = fichiers;
  if (!fichier) return;
  const ouvert = ['achat', 'depense'].includes(nouveauOuvert()) ? nouveauOuvert() : null;
  if (ouvert && fichiers.length === 1) {
    const f = $(NOUVEAUX[ouvert].form);
    mettreFichier(f, fichier);
    preremplir(f, fichier);
  } else if (pagePermise('compta')) {
    // Formulaire en cours : la page reste, sa saisie n'est pas perdue ; les factures attendent dans Dépenses.
    if (ouvert) annoncer('Factures à ranger dans Dépenses');
    else if (!/^#compta\/depenses/.test(location.hash)) location.hash = '#compta/depenses';
    ajouterFactures(fichiers);
    if (!ouvert) setTimeout(() => $('depot-factures').scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 100);
  } else {
    deposer(fichier); // personne du stock seul : pas de page Dépenses
  }
});

// ---------- Automatismes ----------

// Page Réglages > Automatique : liste, interrupteurs et « Lancer » (taches-admin.js).
const tachesAdmin = creerTachesAdmin({ racine: $('automatique'), relire: async () => { donnees = await lireDonnees(true); afficherTout(); } });
function afficherAutomatique() { tachesAdmin.afficher(donnees); }

// ---------- Recherche ----------

const normaliser = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Commande d'une tablette : celle d'aujourd'hui, sinon la dernière de son historique (tablette revenue, commande
// close) : pour un retour, on voit tout de suite à qui elle était.
function derniereCommande(t) {
  const id = t.commande || (t.historique || []).filter((x) => x.commande && x.le).sort((a, b) => b.le - a.le).map((x) => x.commande)[0];
  return (id && donnees.commandes.find((c) => c.id === id)) || null;
}

// Suivis Mondial Relay d'une commande : aller, retour, et ceux des remplacements.
const suivisCommande = (c) => [c.suivi, c.etiquettes?.aller?.suivi, c.etiquettes?.retour?.suivi, c.restitution?.suivi];

function rechercher(q) {
  const n = normaliser(q).trim();
  if (n.length < 2 || !donnees) return [];
  const compact = n.replace(/[\s-]/g, '');
  // Téléphone tapé « 06 11 … » ou « +33 6 11 … » : les deux écritures se trouvent (25/12).
  const chiffres = compact.replace(/[.()]/g, '');
  const tel = /^0[1-9]\d{8}$/.test(chiffres) ? `+33${chiffres.slice(1)}` : /^\+33[1-9]\d{8}$/.test(chiffres) ? `0${chiffres.slice(3)}` : null;
  // Code scanné (étiquette Mondial Relay, code-barres du fabricant) : souvent plus long que le numéro noté,
  // qu'il contient. On l'accepte dans ce sens aussi, seulement pour un numéro noté assez long (8 caractères).
  const trouve = (...champs) => champs.some((c) => {
    const x = normaliser(c);
    if (!x) return false;
    const xc = x.replace(/[\s-]/g, '');
    return x.includes(n) || (compact.length >= 3 && xc.includes(compact)) || (xc.length >= 8 && compact.includes(xc))
      || (tel && xc.includes(tel));
  });
  const res = [];
  for (const c of donnees.commandes) {
    const tablettes = donnees.stock.filter((t) => t.commande === c.id).map((t) => t.ref);
    // Numéro dicté avec un autre début (« CMD-RS45 », « commande RS45 ») : la fin du code suffit (30/11).
    const fin = compact.replace(/^(cmd|papo|commande|n°|no)/, '');
    const parLaFin = fin !== compact && fin.length >= 3 && normaliser(c.code).replace(/[\s-]/g, '').endsWith(fin);
    if (parLaFin || trouve(c.code, ...(c.anciensCodes || []), c.nom, c.email, c.telephone, c.famille, ...suivisCommande(c), c.preparation?.tabletteLue, ...tablettes)) {
      res.push({ texte: nomCommande(c), detail: `Commande · ${ETATS_COMMANDE[etatCommande(c)][0]}`, ouvrir: () => ouvrirCommande(c) });
    }
  }
  for (const t of donnees.stock) {
    if (trouve(t.ref, t.numero, t.serieAndroid, t.modele, t.sim, t.notes)) {
      const c = derniereCommande(t);
      res.push({
        texte: `Tablette ${[t.ref, t.numero || t.serieAndroid || t.modele].filter(Boolean).join(' · ')}`,
        detail: [donnees.etats[etatTablette(t)] || t.etat, c ? `${t.commande ? '' : 'était à '}${nomCommande(c)}` : null].filter(Boolean).join(' · '),
        ouvrir: () => ouvrirTablette(t.id),
      });
    }
  }
  for (const l of donnees.sims) {
    if (trouve(l.numero, l.iccid, l.operateur, l.client, l.note)) {
      const t = l.tablette && donnees.stock.find((x) => x.id === l.tablette);
      res.push({ texte: `Carte SIM ${l.numero || fin4(l.iccid)}`, detail: [donnees.statutsSim[l.statut], l.numero ? grave(l) : null, t ? `tablette ${t.numero || t.modele || ''}` : null].filter(Boolean).join(' · '), ouvrir: () => ouvrirSim(l.id) });
    }
  }
  for (const a of donnees.accessoires) {
    if (trouve(a.nom)) res.push({ texte: a.nom, detail: `Accessoire · ${a.quantite || 0} en stock`, ouvrir: () => ouvrirAccessoire(a.id) });
  }
  for (const f of donnees.familles) {
    if (trouve(f.nom) && !donnees.commandes.some((c) => c.fid === f.id)) {
      res.push({ texte: f.nom, detail: 'Famille', ouvrir: () => { location.hash = `#clients/familles/${encodeURIComponent(f.id)}`; } });
    }
  }
  for (const d of donnees.depenses) {
    if (trouve(d.fournisseur, d.libelle, d.numero)) {
      res.push({ texte: d.libelle, detail: `Dépense · ${jour(d.date)} · ${euros(d.montant)}`, ouvrir: () => voirDepense(d) });
    }
  }
  return res.slice(0, 12);
}

// Dépense : la comptabilité sur son mois.
function voirDepense(d) {
  const debut = new Date(d.date);
  $('p-choix').value = 'perso';
  $('p-du').value = new Date(debut.getFullYear(), debut.getMonth(), 1).toLocaleDateString('sv-SE');
  $('p-au').value = new Date(debut.getFullYear(), debut.getMonth() + 1, 0).toLocaleDateString('sv-SE');
  location.hash = '#compta/depenses';
  changerPeriode();
}

let resultats = [];
function afficherResultats() {
  resultats = rechercher($('recherche').value);
  const q = $('recherche').value.trim();
  $('resultats').hidden = q.length < 2;
  $('resultats').replaceChildren(...(resultats.length
    ? resultats.map((r) => h('li', {}, h('button', { type: 'button', onclick: () => choisir(r) }, r.texte, h('small', {}, r.detail))))
    : [h('li', { class: 'muted small' }, donnees ? 'Aucun résultat.' : 'Chargement…')]));
}
function choisir(r) {
  $('resultats').hidden = true;
  $('recherche').value = '';
  r.ouvrir();
}
$('recherche').addEventListener('input', afficherResultats);
$('recherche').addEventListener('focus', afficherResultats);
$('recherche').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && resultats[0]) {
    // Sinon la touche « Entrée » appuie aussi sur le bouton de fermeture de la fiche ouverte.
    e.preventDefault();
    choisir(resultats[0]);
  }
  if (e.key === 'Escape') $('resultats').hidden = true;
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.recherche')) $('resultats').hidden = true;
});

// Pas de « Scanner » dans la recherche (retiré le 27/11, Tanguy : on tape plus vite qu'on ne vise) ; il reste dans les
// fiches où l'on saisit un long numéro (tablette, lot de tablettes, carte SIM).

// ---------- Graphiques ----------

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...enfants) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const e of enfants.flat(Infinity)) if (e != null) el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  return el;
}

const moisCourt = (cle) => {
  const [a, m] = cle.split('-').map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
};

// Barres et courbes par mois. series : [{ nom, type: 'barre' | 'ligne', classe, valeurs, format }].
function graphique(conteneur, mois, series) {
  if (!mois.length) {
    conteneur.replaceChildren(h('p', { class: 'muted small' }, 'Rien sur cette période.'));
    return;
  }
  // Dessin à la largeur réelle de l'écran (2e passe téléphone, 10/12 : sur 640 de large ramenés à 330 px, les mois et
  // les montants faisaient 6 px de haut, illisibles). 640 quand la page est encore cachée ; redessiné si la largeur change.
  const L = Math.max(280, Math.round(conteneur.clientWidth) || 640); const H = L < 480 ? 200 : 220;
  const G = L < 480 ? 50 : 56; const B = 28; const T = 10;
  conteneur.dataset.largeur = L;
  const tout = series.flatMap((s) => s.valeurs);
  const max = Math.max(1, ...tout);
  const min = Math.min(0, ...tout);
  const y = (v) => T + ((max - v) / (max - min)) * (H - T - B);
  const pas = (L - G) / mois.length;
  const barres = series.filter((s) => s.type === 'barre');
  const largeur = Math.min(28, (pas * 0.7) / Math.max(1, barres.length));
  const x0 = (i) => G + i * pas + pas / 2;
  const format = series[0].format || String;
  // Graduation du milieu posée sur une valeur ronde (avant : « 2 » écrit à la hauteur de 1,5 abonné).
  const milieu = Math.round((min + max) / 2);
  const graduations = [min, milieu, max].filter((v, i, a) => a.indexOf(v) === i);
  const dessin = svg('svg', { viewBox: `0 0 ${L} ${H}`, class: 'graphique', role: 'img', 'aria-label': `Graphique : ${series.map((x) => x.nom).join(', ')} par mois` },
    graduations.map((v) => [
      svg('line', { x1: G, x2: L, y1: y(v), y2: y(v), class: v === 0 ? 'g-zero' : 'g-grille' }),
      svg('text', { x: G - 6, y: y(v) + 4, class: 'g-axe', 'text-anchor': 'end' }, format(Math.round(v))),
    ]),
    // Mois trop serrés (12 mois au téléphone) : un sur deux ou un sur trois, le dernier toujours écrit.
    mois.map((cle, i) => ((mois.length - 1 - i) % Math.ceil(36 / pas) ? null : svg('text', { x: x0(i), y: H - 8, class: 'g-axe', 'text-anchor': 'middle' },
      moisCourt(cle)))),
    barres.map((s, k) => s.valeurs.map((v, i) => (!v ? null : svg('rect', {
      x: x0(i) - (largeur * barres.length) / 2 + k * largeur, y: Math.min(y(v), y(0)),
      width: largeur - 2, height: Math.max(1, Math.abs(y(0) - y(v))), class: s.classe, rx: 3,
    }, svg('title', {}, `${moisNom(mois[i])} · ${s.nom} : ${(s.format || String)(v)}`))))),
    series.filter((s) => s.type === 'ligne').map((s) => [
      svg('polyline', { points: s.valeurs.map((v, i) => `${x0(i)},${y(v)}`).join(' '), class: `${s.classe} g-ligne` }),
      s.valeurs.map((v, i) => svg('circle', { cx: x0(i), cy: y(v), r: 4, class: s.classe },
        svg('title', {}, `${moisNom(mois[i])} · ${s.nom} : ${(s.format || String)(v)}`))),
    ]));
  conteneur.replaceChildren(dessin, h('p', { class: 'legende small' },
    series.map((s) => h('span', {}, h('i', { class: s.classe }), s.nom))));
}

const eurosRonds = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

// Téléphone tourné, fenêtre élargie : les graphiques suivent la nouvelle largeur.
let largeurGraphiques = 0;
window.addEventListener('resize', () => {
  const g = $('g-argent');
  if (!g || !g.dataset.largeur || !g.clientWidth || Math.abs(g.clientWidth - largeurGraphiques) < 24) return;
  largeurGraphiques = g.clientWidth;
  afficherGraphiques();
});

function afficherGraphiques() {
  if (surOrdinateur.matches) return; // plus de graphiques sur ordinateur (29/12)
  const lignes = bilanMensuel();
  const mois = lignes.map((l) => l.cle);
  graphique($('g-argent'), mois, [
    { nom: 'Encaissé', type: 'barre', classe: 'g-encaisse', valeurs: lignes.map((l) => l.encaisse), format: eurosRonds },
    { nom: 'Dépenses', type: 'barre', classe: 'g-depense', valeurs: lignes.map((l) => l.depenses), format: eurosRonds },
    { nom: 'Résultat', type: 'ligne', classe: 'g-resultat', valeurs: lignes.map((l) => l.resultat), format: eurosRonds },
  ]);
  const abos = stripe.abonnements.filter((a) => !['incomplete', 'incomplete_expired'].includes(a.statut));
  const finDuMois = (cle) => {
    const [a, m] = cle.split('-').map(Number);
    return Math.min(new Date(a, m, 1).getTime(), Date.now());
  };
  graphique($('g-abonnes'), mois, [
    { nom: 'Arrivées', type: 'barre', classe: 'g-arrivee', valeurs: mois.map((cle) => abos.filter((a) => moisCle(a.debut) === cle).length) },
    { nom: 'Départs', type: 'barre', classe: 'g-depart', valeurs: mois.map((cle) => abos.filter((a) => a.finLe && moisCle(a.finLe) === cle).length) },
    { nom: 'En cours', type: 'ligne', classe: 'g-encours', valeurs: mois.map((cle) => abos.filter((a) => a.debut < finDuMois(cle) && (!a.finLe || a.finLe >= finDuMois(cle))).length) },
  ]);
}

// Téléphone (Tanguy 25/12 : graphiques « horribles et illisibles », page trop longue) : un mois par ligne, le plus
// récent en haut, deux barres simples écrites en clair (encaissé, dépensé), le résultat et les abonnés. Les mois sans
// rien sont laissés de côté. L'ordinateur garde le tableau et les graphiques.
function afficherMoisTelephone() {
  const zone = $('mois-tel');
  if (!zone) return;
  const lignes = bilanMensuel().filter((l) => l.encaisse || l.depenses || l.rembourse || l.frais).reverse();
  const abos = stripe.abonnements.filter((a) => !['incomplete', 'incomplete_expired'].includes(a.statut));
  const finDuMois = (cle) => { const [a, m] = cle.split('-').map(Number); return Math.min(new Date(a, m, 1).getTime(), Date.now()); };
  const max = Math.max(1, ...lignes.flatMap((l) => [l.encaisse, l.depenses]));
  const barre = (v, classe, texte) => h('div', { class: 'mt-barre' },
    h('span', { class: 'mt-nom' }, texte),
    h('span', { class: 'mt-piste' }, h('i', { class: classe, style: `width:${Math.max(v > 0 ? 2 : 0, Math.round((v / max) * 100))}%` })),
    h('strong', { class: 'mt-val' }, eurosRonds(v)));
  // Plus de 12 mois (« Autre période » sur des années) : une ligne par année, le plus récent en haut ; toucher une année
  // la choisit comme période, avec ses mois (Tanguy 25/12 : « en mai 2031 ça grossit »).
  if (lignes.length > 12) {
    const annees = new Map();
    for (const l of lignes) {
      const a = l.cle.slice(0, 4);
      const t = annees.get(a) || { cle: a, encaisse: 0, depenses: 0, resultat: 0 };
      t.encaisse += l.encaisse; t.depenses += l.depenses; t.resultat += l.resultat;
      annees.set(a, t);
    }
    const parAn = [...annees.values()];
    const maxAn = Math.max(1, ...parAn.flatMap((l) => [l.encaisse, l.depenses]));
    const barreAn = (v, classe, texte) => h('div', { class: 'mt-barre' }, h('span', { class: 'mt-nom' }, texte),
      h('span', { class: 'mt-piste' }, h('i', { class: classe, style: `width:${Math.max(v > 0 ? 2 : 0, Math.round((v / maxAn) * 100))}%` })),
      h('strong', { class: 'mt-val' }, eurosRonds(v)));
    const choisirAnnee = (a) => {
      $('p-choix').value = 'perso';
      $('p-du').value = `${a}-01-01`;
      $('p-au').value = `${a}-12-31`;
      $('p-au').dispatchEvent(new Event('change'));
      scrollTo({ top: 0, behavior: 'smooth' });
    };
    zone.replaceChildren(h('h2', {}, 'Année par année'), h('ul', { class: 'mois-liste' }, ...parAn.map((l) => h('li', { class: 'mt-annee', tabIndex: 0, role: 'button',
      onclick: () => choisirAnnee(l.cle), onkeydown: (e) => { if (e.key === 'Enter') choisirAnnee(l.cle); } },
    h('p', { class: 'mt-tete' }, h('strong', {}, l.cle), h('span', { class: l.resultat < 0 ? 'neg' : 'pos' }, `${l.resultat > 0 ? '+' : ''}${eurosRonds(l.resultat)} ›`)),
    barreAn(l.encaisse, 'g-encaisse', 'Encaissé'), barreAn(l.depenses, 'g-depense', 'Dépensé')))),
    h('p', { class: 'small muted' }, 'Touchez une année pour voir ses mois.'));
    return;
  }
  // Les 3 derniers mois, puis « Voir les N autres mois » : une année entière fait 3 écrans (Tanguy 25/12, mai 2031).
  const cleTel = `${periode.debut}-${periode.fin}`;
  if (moisTelOuverts !== cleTel) moisTelTout = false;
  moisTelOuverts = cleTel;
  const montres = moisTelTout ? lignes : lignes.slice(0, MOIS_TELEPHONE);
  const voirAutres = lignes.length > montres.length ? h('button', { type: 'button', class: 'link', onclick: () => { moisTelTout = true; afficherMoisTelephone(); } },
    `Voir les ${lignes.length - montres.length} autres mois`) : null;
  zone.replaceChildren(h('h2', {}, 'Mois par mois'), lignes.length ? h('ul', { class: 'mois-liste' }, ...montres.map((l) => {
    const enCours = abos.filter((a) => a.debut < finDuMois(l.cle) && (!a.finLe || a.finLe >= finDuMois(l.cle))).length;
    const arrivees = abos.filter((a) => moisCle(a.debut) === l.cle).length;
    const departs = abos.filter((a) => a.finLe && moisCle(a.finLe) === l.cle).length;
    return h('li', {},
      h('p', { class: 'mt-tete' }, h('strong', {}, moisNom(l.cle)),
        h('span', { class: l.resultat < 0 ? 'neg' : 'pos' }, `${l.resultat > 0 ? '+' : ''}${eurosRonds(l.resultat)}`)),
      barre(l.encaisse, 'g-encaisse', 'Encaissé'),
      barre(l.depenses, 'g-depense', 'Dépensé'),
      h('p', { class: 'mt-abonnes small muted' }, `${pluriel(enCours, 'abonné')}`, arrivees || departs ? ` (${[arrivees ? `+${arrivees}` : null, departs ? `−${departs}` : null].filter(Boolean).join(', ')})` : ''));
  })) : h('p', { class: 'muted small' }, 'Rien sur cette période.'), ...(voirAutres ? [voirAutres] : []));
}
const MOIS_TELEPHONE = 3;
let moisTelTout = false;
let moisTelOuverts = null;

// ---------- Impôt sur les sociétés ----------

// Papote Famille est une SASU à l'impôt sur les sociétés (Tanguy 28/11/2026) : rien n'est dû sur le chiffre
// d'affaires, l'impôt se calcule une fois par an sur le bénéfice. Exercice = année civile.
// Une tablette louée aux clients ne passe pas en charge le jour de l'achat : son prix est réparti sur 3 ans
// (amortissement), jour par jour à partir de la date d'achat.
const IS_PLAFOND_REDUIT = 4250000; // bénéfice (centimes) jusqu'auquel le taux réduit s'applique
const IS_TAUX_NORMAL = 25;
const AMORTISSEMENT_TABLETTE = 3 * 365 * 864e5;

// Part du prix des tablettes qui pèse sur la période [debut, fin[.
function amortissementTablettes(stock, debut, fin) {
  let total = 0;
  for (const t of stock) {
    if (!(t.prixAchat > 0) || !t.acheteeLe) continue;
    const jours = Math.max(0, Math.min(fin, t.acheteeLe + AMORTISSEMENT_TABLETTE) - Math.max(debut, t.acheteeLe));
    total += (t.prixAchat * jours) / AMORTISSEMENT_TABLETTE;
  }
  return Math.round(total);
}

function impotSocietes(benefice, tauxReduit) {
  const b = Math.max(0, benefice);
  return Math.round((Math.min(b, IS_PLAFOND_REDUIT) * tauxReduit + Math.max(0, b - IS_PLAFOND_REDUIT) * IS_TAUX_NORMAL) / 100);
}

function afficherImpots() {
  if (!stripeAnnee) {
    $('is-corps').replaceChildren(h('p', { class: 'muted' }, 'Lecture de Stripe…'));
    return;
  }
  const taux = donnees.reglages.tauxIs;
  const n = new Date();
  const debut = new Date(n.getFullYear(), 0, 1).getTime();
  const fin = Date.now();
  const deps = donnees.depenses.filter((d) => d.date >= debut && d.date < fin);
  // Les achats de tablettes sortent des charges : ils y reviennent petit à petit par l'amortissement.
  const tablettes = deps.filter((d) => d.categorie === 'tablettes').reduce((s, d) => s + d.montant, 0);
  const t = totaux(stripeAnnee.mouvements, deps);
  const autres = t.depenses - tablettes;
  const amorti = amortissementTablettes(donnees.stock, debut, fin);
  const benefice = t.net - autres - amorti;
  const impot = impotSocietes(benefice, taux);
  const signe = (c) => h('span', { class: c < 0 ? 'neg' : null }, euros(c));
  const rond = (c) => euros(c).replace(/,00(?=\s?€)/, '');
  // Grands chiffres à l'euro près : « -306 € » tient sur un téléphone, les centimes restent dans les lignes.
  const entier = (c) => `${Math.round(c / 100).toLocaleString('fr-FR')} €`;
  const tva = franchiseTva();
  $('impots-chiffres').replaceChildren(grosChiffres([
    { valeur: entier(benefice), texte: benefice < 0 ? 'de perte cette année' : 'de bénéfice cette année', rouge: benefice < 0 },
    { valeur: entier(impot), texte: 'd\'impôt estimé' },
    { valeur: tva ? `${Math.round(tva.part * 100)} %` : '—', texte: 'du seuil de TVA', rouge: !!(tva && tva.alerte) },
  ]));
  $('is-corps').replaceChildren(grossesLignes([
    ['Encaissé', euros(t.encaisse - t.rembourse)],
    ['Frais Stripe', euros(-t.frais)],
    ['Dépenses', euros(-autres)],
    ['Usure des tablettes', euros(-amorti)],
    [benefice < 0 ? 'Perte' : 'Bénéfice', signe(benefice)],
    [`Impôt (${String(taux).replace('.', ',')} %)`, euros(impot)],
  ]), h('p', { class: 'muted fg-note' }, benefice < 0
    ? 'Une perte ne coûte aucun impôt et se déduit des bénéfices suivants. Estimation, à confirmer au bilan.'
    : `${String(taux).replace('.', ',')} % jusqu'à ${rond(IS_PLAFOND_REDUIT)}, ${IS_TAUX_NORMAL} % au-delà. Estimation, à confirmer au bilan.`));
  $('is-echeances').replaceChildren(grossesLignes([
    ['Mi-mai', 'Envoyer la liasse fiscale et payer l\'impôt'],
    ['Avant le 30 juin', 'Approuver les comptes et les déposer au greffe'],
    ['15 décembre', 'Cotisation foncière (rien l\'année de création)'],
  ]));
}

// ---------- Scan des numéros de série ----------

let flux = null;
let boucle = null;
document.querySelectorAll('.scanner').forEach((b) => {
  b.hidden = !('BarcodeDetector' in window);
  b.addEventListener('click', () => scanner(b.closest('form'), b.dataset.cible));
});

async function scanner(form, nom, consigne) {
  const champ = form.elements[nom];
  const plusieurs = champ.tagName === 'TEXTAREA';
  const lus = new Set(plusieurs ? champ.value.split('\n').map((x) => x.trim()).filter(Boolean) : []);
  $('scan-lus').replaceChildren();
  $('scan-msg').textContent = consigne ? consigne : nom === 'iccid' ? 'Visez le code-barres de la carte SIM (sur son support en plastique).'
    : 'Visez le code-barres du numéro de série (étiquette de la boîte ou au dos de la tablette).';
  $('scan-fin').hidden = !plusieurs;
  $('d-scan').showModal();
  try {
    flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch (e) {
    // Le bouton n'existe que là où le navigateur sait lire un code-barres (Chrome, Edge, Samsung Internet : pas
    // Safari ni Firefox) : chez tous ceux-là, l'autorisation se rouvre par le symbole devant l'adresse (03/12).
    $('scan-msg').textContent = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      ? 'Caméra non autorisée. Touchez le petit symbole devant l\'adresse du site, autorisez la caméra, puis recommencez.'
      : 'Caméra introuvable, ou déjà utilisée par une autre appli.';
    return;
  }
  if (!$('d-scan').open) return arreterScan();
  const video = $('scan-video');
  video.srcObject = flux;
  await video.play().catch(() => null);
  const detecteur = new window.BarcodeDetector();
  boucle = setInterval(async () => {
    let codes = [];
    try { codes = await detecteur.detect(video); } catch (e) { return; }
    for (const c of codes) {
      const v = (c.rawValue || '').trim();
      if (!v || lus.has(v)) continue;
      lus.add(v);
      if (navigator.vibrate) navigator.vibrate(80);
      if (!plusieurs) {
        champ.value = v;
        $('d-scan').close();
        return;
      }
      champ.value = [...lus].join('\n');
      if (form.elements.quantite && Number(form.elements.quantite.value) < lus.size) form.elements.quantite.value = lus.size;
      $('scan-lus').append(h('li', {}, v));
    }
  }, 300);
}

function arreterScan() {
  clearInterval(boucle);
  boucle = null;
  if (flux) flux.getTracks().forEach((t) => t.stop());
  flux = null;
}
$('d-scan').addEventListener('close', arreterScan);
$('scan-fin').addEventListener('click', () => $('d-scan').close());

// ---------- Franchise de TVA ----------

// Chiffre d'affaires encaissé depuis le 1er janvier, projeté à fin décembre avec les abonnements en cours.
// Deux seuils (service-public.fr, vérifiés le 21/12/2026) : au-delà de seuilTva, TVA à partir du 1er janvier suivant ;
// au-delà de seuilTvaMajore, TVA dès le jour du dépassement. L'année de création (debutActivite), le chiffre d'affaires
// est ramené sur 12 mois pour savoir si la franchise continue l'année suivante.
function franchiseTva(maintenant = Date.now()) {
  if (!donnees || !stripeAnnee) return null;
  const { seuilTva: seuil, seuilTvaMajore: majore, debutActivite } = donnees.reglages;
  let ca = 0;
  for (const m of stripeAnnee.mouvements) {
    if (ENCAISSEMENTS.includes(m.nature) || m.nature === 'remboursement' || m.nature === 'litige') ca += m.montant;
  }
  const mensuelTotal = stripeAnnee.abonnements.filter((a) => ['active', 'trialing', 'past_due'].includes(a.statut))
    .reduce((s, a) => s + a.mensuel, 0);
  const n = new Date(maintenant);
  const finAnnee = new Date(n.getFullYear() + 1, 0, 1).getTime();
  const moisRestants = 11 - n.getMonth() + (1 - n.getDate() / new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate());
  const projection = Math.round(ca + mensuelTotal * moisRestants);
  const part = seuil ? ca / seuil : 0;
  // Jour où le seuil serait passé à ce rythme (abonnements en cours), s'il tombe avant la fin de l'année.
  const depassement = (s) => (s && ca < s && mensuelTotal > 0 ? maintenant + ((s - ca) / mensuelTotal) * 30.44 * 864e5 : null);
  const prevu = depassement(seuil);
  const datePrevue = prevu && prevu < finAnnee ? prevu : null;
  // Première année : projection de fin d'année × 365 / jours d'activité.
  const debut = debutActivite && new Date(debutActivite).getFullYear() === n.getFullYear() ? debutActivite : 0;
  const jours = debut ? Math.max(1, Math.round((finAnnee - debut) / 864e5)) : 0;
  const surDouzeMois = debut ? Math.round((projection * 365) / jours) : null;
  const alerte = !seuil ? null
    : majore && ca > majore ? `Seuil majoré de TVA (${euros(majore)}) dépassé : TVA due depuis le jour du dépassement, voir le comptable`
      : ca > seuil ? `Seuil de franchise de TVA (${euros(seuil)}) dépassé : TVA à partir du 1er janvier prochain, et dès le jour où ${euros(majore)} sont dépassés`
        : datePrevue ? `Seuil de franchise de TVA dépassé vers le ${jour(datePrevue)} à ce rythme`
          : surDouzeMois && surDouzeMois > seuil ? `Première année : ramené sur 12 mois, le chiffre d'affaires dépasse ${euros(seuil)} : TVA à partir du 1er janvier prochain`
            : part >= 0.8 ? `${Math.round(part * 100)} % du seuil de franchise de TVA atteint` : null;
  return { ca, seuil, majore, part, projection, datePrevue, surDouzeMois, annee: n.getFullYear(), alerte };
}

function afficherTva(t) {
  if (!t) {
    $('tva').replaceChildren(h('p', { class: 'muted' }, 'Lecture de Stripe…'));
    return;
  }
  const rond = (c) => euros(c).replace(/,00(?=\s?€)/, '');
  $('tva').replaceChildren(grossesLignes([
    t.alerte ? ['Attention', h('span', { class: 'texte-ko' }, t.alerte)] : null,
    [`Encaissé en ${t.annee}`, euros(t.ca)],
    ['Fin décembre, à ce rythme', `environ ${rond(t.projection)}`],
    t.surDouzeMois ? ['Ramené sur 12 mois', `environ ${rond(t.surDouzeMois)}`] : null,
    ['Sans TVA jusqu\'à', rond(t.seuil)],
    t.majore ? ['TVA tout de suite au-delà de', rond(t.majore)] : null,
  ]));
}

// ---------- Rentabilité par formule ----------

// Rentabilité « en gros » (Tanguy, 30/12 : hypothèses refaites avec lui, seuil ≈ 15 abonnés) : trois grands chiffres
// (ce que rapporte un abonné chaque mois, combien d'abonnés paient les frais fixes, en combien de mois un client est
// remboursé), les lignes du calcul, « Modifier » pour ses hypothèses ; le contenu du colis et l'explication dans le ⋮.
// Par abonné et par mois : prix − Stripe − carte SIM − casse/pertes/impayés − coût de départ réparti sur la durée
// pendant laquelle un client reste. Coût de départ : tablette et ce qui part avec elle, port aller et retour,
// publicité pour trouver le client, moins la mise en service. Avant l'impôt sur les sociétés. Accessoires « en option »
// non comptés.
function calculRentabilite() {
  const r = donnees.reglages;
  // Frais Stripe réels de la période (part du montant encaissé), sinon ~3 % : carte, le cas le moins favorable.
  const paiements = stripe.mouvements.filter((m) => ENCAISSEMENTS.includes(m.nature));
  const encaisse = paiements.reduce((s, m) => s + m.montant, 0);
  const tauxFrais = encaisse ? paiements.reduce((s, m) => s + m.frais, 0) / encaisse : 0.03;
  const charges = (montant) => Math.round(montant * tauxFrais);
  const prixTablettes = donnees.stock.map((t) => t.prixAchat).filter((p) => p > 0);
  const tablette = prixTablettes.length ? Math.round(prixTablettes.reduce((s, p) => s + p, 0) / prixTablettes.length) : 15000;
  const enService = lignesSim().filter((l) => !l.aResilier);
  const uneSim = enService.length ? Math.round(enService.reduce((s, l) => s + coutSim(l.t), 0) / enService.length) : r.forfaitSim;
  // Moyenne des abonnés qui paient vraiment, les deux offres ensemble : « sur la box » (19,90 €) n'a pas de carte SIM. Un
  // abonnement à 0 € (code promo « tout gratuit ») n'entre pas dans la moyenne. Personne encore : l'offre avec carte SIM.
  const payants = stripe.abonnements.filter((a) => ['active', 'past_due'].includes(a.statut) && a.mensuel > 0);
  const partSim = payants.length ? payants.filter((a) => (a.formule || 'sim') === 'sim').length / payants.length : 1;
  const sim = Math.round(uneSim * partSim);
  const prix = payants.length ? Math.round(payants.reduce((s, a) => s + a.mensuel, 0) / payants.length) : 2990;
  const partColis = { tous: 1, sim: partSim, wifi: 1 - partSim };
  // Ce qui part dans le colis : ce qui revient (chargeur, câble, support) repart avec la tablette chez la famille suivante,
  // le reste (carton, feuillet…) est payé à chaque client.
  const prixColis = (garde) => Math.round((donnees.accessoires || []).filter((a) => !!a.retour === garde)
    .reduce((s, a) => s + (prixAccessoire(a) || 0) * (a.parColis || 1) * (partColis[a.parEnvoi] || 0), 0));
  const colis = prixColis(false);
  const accessoiresGardes = prixColis(true);
  const duree = Math.max(1, r.dureeClient || 24);
  // Tanguy 31/12 : une tablette dure environ 6 ans (batterie gardée entre 60 et 70 %, pas de batterie à changer), soit
  // environ 3 familles ; elle n'est pas payée par un seul client de 2 ans. Réglage « Durée de vie d'une tablette ».
  const vie = Math.max(duree, r.vieTablette || 72);
  const materiel = tablette + accessoiresGardes;
  const pertes = r.pertesMois ?? 150;
  const acquisition = r.acquisition ?? 3000;
  const fixes = r.fraisFixes ?? 21500;
  const depart = colis + r.fraisEnvoi + r.fraisRetour + acquisition - (r.miseEnService - charges(r.miseEnService));
  const avantDepart = prix - charges(prix) - sim - pertes;
  const parMois = avantDepart - Math.round(Math.max(0, depart) / duree) - Math.round(materiel / vie);
  return {
    prix, stripe: charges(prix), sim, simMoyenne: enService.length > 0, pertes, acquisition, fixes, duree, depart, tablette, materiel, vie,
    tabletteDuStock: prixTablettes.length > 0, parMois, n: payants.length,
    seuil: parMois > 0 ? Math.ceil(fixes / parMois) : null,
    // Argent avancé pour un nouveau client (tablette achetée comprise), rentré au bout de combien de mois.
    rembourse: avantDepart > 0 ? Math.max(1, Math.ceil(Math.max(0, depart + materiel) / avantDepart)) : null,
  };
}

function afficherRentabilite() {
  const r = donnees.reglages;
  const c = calculRentabilite();
  const chiffres = [
    { valeur: euros(c.parMois).replace(/,00\s?€/, ' €'), texte: 'par abonné et par mois', rouge: c.parMois <= 0 },
    { valeur: c.seuil == null ? '—' : String(c.seuil), texte: 'abonnés pour payer les frais' },
    { valeur: c.rembourse == null ? 'jamais' : `${c.rembourse} mois`, texte: 'pour rembourser un client', rouge: c.rembourse == null },
  ];
  const resultat = c.n * c.parMois - c.fixes;
  const lignes = [
    ['Prix', euros(c.prix)],
    ['Stripe', euros(c.stripe)],
    ['Carte SIM', euros(c.sim)],
    ['Casse, pertes, impayés', euros(c.pertes)],
    ['Tablette et accessoires', `${euros(c.materiel)} sur ${Math.round(c.vie / 12) === c.vie / 12 ? `${c.vie / 12} ans` : `${c.vie} mois`}`],
    ['Départ d\'un client', c.depart > 0 ? `${euros(c.depart)} sur ${c.duree} mois` : 'payé par la mise en service'],
    ['Frais fixes', euros(c.fixes)],
    [`Avec ${pluriel(c.n, 'abonné')}`, h('span', { class: resultat < 0 ? 'neg' : null }, euros(resultat))],
  ];
  $('rentabilite-resume').textContent = `${euros(c.parMois)} par abonné`;
  const champ = (nom, libelle, valeur, suffixe) => ({ nom, libelle, valeur, suffixe, mode: 'decimal' });
  const modifier = () => modifierDansFenetre('Modifier les hypothèses', [
    { nom: 'dureeClient', libelle: 'Un client reste', valeur: c.duree, suffixe: 'mois', mode: 'numeric' },
    { nom: 'vieTablette', libelle: 'Une tablette dure', valeur: c.vie, suffixe: 'mois', mode: 'numeric' },
    champ('acquisition', 'Publicité pour trouver un client', enEuros(c.acquisition), '€'),
    champ('pertesMois', 'Casse, pertes, impayés', enEuros(c.pertes), '€ par mois'),
    champ('fraisFixes', 'Frais fixes', enEuros(c.fixes), '€ par mois'),
    champ('fraisEnvoi', 'Envoi d\'un colis', enEuros(r.fraisEnvoi), '€'),
    champ('fraisRetour', 'Retour d\'un colis', enEuros(r.fraisRetour), '€'),
    champ('miseEnService', 'Mise en service', enEuros(r.miseEnService), '€'),
  ], async (v) => {
    let maj;
    try {
      maj = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'dureeClient' || k === 'vieTablette'
        ? nombreSaisi(x, { entier: true, min: 1, max: 120 }) : nombreSaisi(x, { centimes: true })]));
    } catch (e) { prevenir('Un chiffre est illisible. Écrivez par exemple 29,90.'); return false; }
    return sauverReglages(maj, 'Hypothèses enregistrées');
  });
  const accessoires = (donnees.accessoires || []).filter((a) => a.parEnvoi);
  const ligneColis = (nom, prix, note) => h('li', null, `${nom} : ${euros(prix)}`, note ? h('span', { class: 'muted' }, ` (${note})`) : null);
  const contenuColis = () => montrerListe('Départ d\'un client', h('div', {},
    h('ul', { class: 'liste-colis' },
      ligneColis('Tablette', c.tablette, [c.tabletteDuStock ? 'prix moyen du stock' : 'aucun prix dans le stock', `sur ${c.vie} mois`].join(', ')),
      ...accessoires.map((a) => ligneColis((a.parColis || 1) > 1 ? `${a.parColis} × ${a.nom}` : a.nom, (prixAccessoire(a) || 0) * (a.parColis || 1), [
        estGratuit(a) ? 'gratuit' : null,
        a.retour ? `revient, sur ${c.vie} mois` : null,
        a.parEnvoi === 'option' ? 'en option, non compté' : a.parEnvoi === 'tous' ? null : donnees.envoisAccessoire[a.parEnvoi],
      ].filter(Boolean).join(', '))),
      ligneColis('Envoi', r.fraisEnvoi), ligneColis('Retour', r.fraisRetour), ligneColis('Publicité', c.acquisition),
      ligneColis('Mise en service (en moins)', r.miseEnService)),
    lienOnglet('#stock/accessoires', 'Modifier le contenu du colis')));
  const explication = () => montrerListe('Comment c\'est calculé', h('div', {},
    h('p', {}, 'Un abonné rapporte son prix, moins Stripe, la carte SIM, la casse, les pertes et les impayés. On retire aussi la tablette et ce qui revient avec elle, réparties sur sa durée de vie (plusieurs familles), et son départ (colis, envois, publicité, moins les 60 € de mise en service), réparti sur le temps qu\'il reste.'),
    h('p', {}, 'Les frais fixes divisés par ce qu\'il rapporte donnent le nombre d\'abonnés qu\'il faut pour ne rien perdre. Avant l\'impôt sur les sociétés.')));
  $('rentabilite-corps').replaceChildren(
    h('div', { class: 'fg-chiffres' }, ...chiffres.map((x) => h('div', { class: `fg-chiffre${x.rouge ? ' rouge' : ''}` }, h('b', {}, x.valeur), h('span', {}, x.texte)))),
    h('h3', { class: 'rentabilite-titre' }, 'Chaque mois'),
    h('div', { class: 'fg-lignes' }, ...lignes.map(([k, v]) => h('div', { class: 'fg-ligne' },
      h('span', { class: 'fg-libelle' }, k), h('b', { class: classeValeur(typeof v === 'string' ? v : '') }, v)))),
    h('div', { class: 'fg-boutons rentabilite-boutons no-print' },
      h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-rentabilite': '', onclick: modifier }, 'Modifier'),
      menuPoints([{ libelle: 'Départ d\'un client, en détail', faire: contenuColis }, { libelle: 'Comment c\'est calculé', faire: explication }], 'Plus sur la rentabilité', { menu: true })),
  );
  afficherReglagesCalculs();
}

// Un réglage modifié seul (crayon) : seuls les champs envoyés changent côté serveur.
async function sauverReglages(valeurs, fait = 'Réglage enregistré') {
  try {
    await appeler('gestionReglages', valeurs);
    donnees = await lireDonnees(true);
    afficherTout();
    annoncer(fait);
    return true;
  } catch (e) {
    prevenir(messageErreur(e), { lien: lienErreur(e) });
    return false;
  }
}

function nombreSaisi(v, { centimes = false, entier = false, min = 0, max = 1e9 } = {}) {
  const n = Number(String(v).replace(/\s|€|%|g/g, '').replace(',', '.'));
  if (String(v).trim() === '' || !Number.isFinite(n) || n < min || n > max || (entier && !Number.isInteger(n))) throw new Error('Valeur illisible.');
  return centimes ? Math.round(n * 100) : n;
}

// Réglages en gros (30/12) : les valeurs en lignes, un seul « Modifier » qui les ouvre toutes dans une fenêtre.
// Envoi, retour et mise en service se modifient dans Comptabilité, Rentabilité (avec les autres hypothèses).
function afficherReglagesCalculs() {
  const zone = $('reglages-calculs');
  const r = donnees.reglages;
  const reglage = (libelle, cle, valeur, opts = {}) => ligneModifiable(libelle, null, {
    valeur, mode: 'decimal', ...opts, convertir: (v) => nombreSaisi(v, opts.nombre), enregistrer: (v) => sauverReglages({ [cle]: v }),
  });
  const champs = [
    reglage('Seuil de franchise de TVA', 'seuilTva', enEuros(r.seuilTva), { suffixe: '€', nombre: { centimes: true } }),
    reglage('Seuil majoré de TVA', 'seuilTvaMajore', enEuros(r.seuilTvaMajore), { suffixe: '€', nombre: { centimes: true } }),
    // Premier jour d'activité de la société (date du Kbis) : l'année de création, chiffre d'affaires ramené sur 12 mois.
    ligneModifiable('Début d\'activité', null, {
      valeur: r.debutActivite ? dateChamp(r.debutActivite) : '', type: 'date',
      convertir: (v) => (v ? dateSaisie(v) : 0), enregistrer: (v) => sauverReglages({ debutActivite: v }),
    }),
    reglage('Impôt sur les sociétés', 'tauxIs', String(r.tauxIs).replace('.', ','), { suffixe: '%', nombre: { max: 100 } }),
    // Le prix réel vient de chaque carte SIM : celui-ci ne sert qu'aux cartes sans prix noté.
    reglage('Carte SIM sans prix noté', 'forfaitSim', enEuros(r.forfaitSim), { suffixe: '€ par mois', nombre: { centimes: true } }),
    reglage('Durée de vie d\'une tablette', 'vieTablette', r.vieTablette, { mode: 'numeric', suffixe: 'mois', nombre: { entier: true, min: 1 } }),
  ];
  const prixSim = (donnees.sims || []).filter((l) => l.statut === 'active').map(coutLigne).filter((p) => p != null);
  zone.replaceChildren(
    grossesLignes([
      ['Franchise de TVA', `jusqu'à ${euros(r.seuilTva).replace(/,00(?=\s?€)/, '')}`],
      ['Seuil majoré', euros(r.seuilTvaMajore).replace(/,00(?=\s?€)/, '')],
      ['Début d\'activité', r.debutActivite ? jour(r.debutActivite) : h('span', { class: 'muted' }, 'pas encore')],
      ['Impôt sur les sociétés', `${String(r.tauxIs).replace('.', ',')} %`],
      ['Carte SIM sans prix', `${euros(r.forfaitSim)} par mois`],
      prixSim.length ? ['Vos cartes SIM', `${euros(Math.round(prixSim.reduce((a, b) => a + b, 0) / prixSim.length))} par mois en moyenne`] : null,
      ['Vie d\'une tablette', `${r.vieTablette} mois`],
      ['Envoi, retour, mise en service', 'Dans Rentabilité', '#compta/bilan/rentabilite'],
    ]),
    h('div', { class: 'fg-boutons no-print' },
      h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-calculs': '', onclick: () => modifierCarte('Modifier les calculs', champs.map((c) => c[1])) }, 'Modifier')),
  );
}

// ---------- Adresse des étiquettes Sendcloud ----------

const CHAMPS_EXPEDITEUR = [['nom', 'Nom'], ['adresse', 'Adresse'], ['cp', 'Code postal', 'numeric'], ['ville', 'Ville'],
  ['telephone', 'Téléphone', 'tel'], ['email', 'E-mail', 'email']];
function afficherExpediteur() {
  const zone = $('reglages-expediteur');
  const e = donnees.reglages.expediteur || {};
  // L'adresse part en entier au serveur : la fenêtre l'envoie d'un coup, avec le poids à part.
  const champs = [
    ...CHAMPS_EXPEDITEUR.map(([k, libelle, mode]) => ligneModifiable(libelle, null, {
      valeur: e[k] || '', mode: mode || null, type: mode === 'email' ? 'email' : null,
      enregistrer: async (v) => {
        const actuelle = donnees.reglages.expediteur || {};
        return sauverReglages({ expediteur: { ...Object.fromEntries(CHAMPS_EXPEDITEUR.map(([c]) => [c, actuelle[c] || ''])), [k]: v.trim() } }, 'Adresse enregistrée');
      },
    })),
    ligneModifiable('Poids d\'un colis', null, {
      valeur: donnees.reglages.poidsColis, mode: 'numeric', suffixe: 'g',
      convertir: (v) => nombreSaisi(v, { entier: true, min: 100, max: 30000 }),
      enregistrer: (v) => sauverReglages({ poidsColis: v }),
    }),
  ];
  const vide = h('span', { class: 'muted' }, 'à noter');
  zone.replaceChildren(
    grossesLignes([
      ['Nom', e.nom || vide],
      ['Adresse', [e.adresse, [e.cp, e.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ') || h('span', { class: 'muted' }, 'à noter')],
      ['Téléphone', e.telephone || h('span', { class: 'muted' }, 'à noter')],
      ['E-mail', e.email || h('span', { class: 'muted' }, 'à noter')],
      ['Poids d\'un colis', `${String(donnees.reglages.poidsColis / 1000).replace('.', ',')} kg`],
    ]),
    h('div', { class: 'fg-boutons no-print' },
      h('button', { type: 'button', class: 'secondary fg-bouton', 'data-modifier-expediteur': '', onclick: () => modifierCarte('Modifier l\'adresse des colis', champs.map((c) => c[1])) }, 'Modifier')),
  );
}

// ---------- Factures reçues par e-mail ----------

function afficherCourrier() {
  const c = donnees && donnees.courrier;
  if (!c) {
    $('courrier').replaceChildren('Pas encore relevée.');
    return;
  }
  const quand = new Date(c.le).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  $('courrier').replaceChildren(
    h('strong', {}, `Dernier relevé le ${quand}.`), h('br'),
    `${c.rangees.length ? `${pluriel(c.rangees.length, 'facture')} rangée${c.rangees.length > 1 ? 's' : ''} (${c.rangees.join(' ; ')})` : 'Aucune nouvelle facture'}`,
    c.recus != null ? ` (boîte ${c.boite || ''} : ${pluriel(c.recus, 'e-mail')} reçu${c.recus > 1 ? 's' : ''} ces 4 jours, dont ${c.pourFactures || 0} adressé${c.pourFactures > 1 ? 's' : ''} à factures@).` : '.',
    ...c.ignorees.map((x) => h('span', {}, h('br'), `Ignoré : ${x}`)),
    ...c.erreurs.map((x) => h('span', { class: 'error' }, h('br'), x)),
    ...(c.precedent ? [h('br'), `Dernier e-mail traité le ${new Date(c.precedent.le).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })} : `,
      c.precedent.rangees.length ? `rangé (${c.precedent.rangees.join(' ; ')})` : 'rien de rangé',
      ...c.precedent.ignorees.map((x) => h('span', {}, h('br'), `Ignoré : ${x}`)),
      ...c.precedent.erreurs.map((x) => h('span', { class: 'error' }, h('br'), x))] : []),
  );
}

// « Relever maintenant » (remis le 19/11, Tanguy) : relève factures@ tout de suite (gestionCourrierMaintenant), puis
// relit les données pour mettre à jour le détail ci-dessus et « À faire ». Un seul relevé à la fois (double appui).
let releveEnCours = false;
$('btn-courrier').addEventListener('click', async () => {
  if (releveEnCours) return;
  releveEnCours = true;
  const b = $('btn-courrier');
  const etat = $('courrier-etat');
  b.disabled = true;
  boutonCharge(b, true);
  etat.className = 'small muted';
  etat.textContent = 'Relevé en cours…';
  try {
    const r = await appeler('gestionCourrierMaintenant');
    donnees = await lireDonnees(true);
    afficherTout();
    const n = (r && r.erreurs && r.erreurs.length) || 0;
    etat.className = n ? 'small error' : 'small muted';
    etat.textContent = n ? `Relevé fait, ${pluriel(n, 'problème')} : détail ci-dessus.` : 'Relevé fait.';
  } catch (e) {
    etat.className = 'small error';
    etat.textContent = `Relevé impossible : ${messageErreur(e)}`;
  } finally {
    releveEnCours = false;
    boutonCharge(b, false);
    b.disabled = false;
  }
});

// Déclarations au téléphone (relecture Fable 24/12 : 6 196 px) : les registres et les tableaux longs repliés, leur titre
// et une ligne qui dit ce qu'il y a dedans ; ce qui demande un geste (impôt, échéances, TVA) reste ouvert.
for (const [table, resume] of [['t-recettes', 'chaque paiement reçu, pour le contrôle']]) {
  replierCarte($(table) && $(table).closest('.card'), resume);
}

// ---------- Livres comptables archivés (clôture du mois) ----------

// Points à vérifier dans les factures de vente du dernier mois clos (gestion/archives, fiche.controle).
function controleVentes() {
  const mois = Object.entries((donnees && donnees.archives && donnees.archives.mois) || {}).sort(([x], [y]) => y.localeCompare(x));
  if (!mois.length) return [];
  const [cle, f] = mois[0];
  return (f.controle || []).slice(0, 8).map((t) => `${moisNom(cle)} : ${t}`);
}

// Colonne « Factures » : contrôle du mois (avant le 10/11, pas de contrôle : tiret).
function controleCellule(f) {
  if (!Array.isArray(f.controle)) return '—';
  if (!f.controle.length) return badge('OK', 'ok');
  return h('span', { title: f.controle.join('\n') }, badge(`${f.controle.length} à vérifier`, 'ko'));
}

// Attestations fiscales NOVA (functions/attestations.js) : la carte n'apparaît qu'avec la première.
function afficherAttestations() {
  const liste = ((donnees && donnees.attestations) || []).slice().sort((x, y) => (y.annee - x.annee) || String(x.nom || '').localeCompare(String(y.nom || '')));
  $('attestations-carte').hidden = !liste.length;
  if (!liste.length) return;
  remplirTable($('t-attestations'), [
    { titre: 'Année' }, { titre: 'Client' }, { titre: 'Montant', n: 1 }, { titre: 'État' }, { titre: '' },
  ], liste.map((a) => [String(a.annee), a.nom || a.email || a.client, euros(a.centimes || 0),
    a.statut === 'envoyee' ? badge(`Envoyée le ${jour(a.envoyeeLe)}`, 'ok') : badge('Adresse à compléter', 'ko'),
    a.lien ? h('a', { href: a.lien, target: '_blank', rel: 'noopener' }, 'PDF') : '']));
}

function afficherArchives() {
  afficherAttestations();
  const a = (donnees && donnees.archives) || {};
  const mois = Object.entries(a.mois || {}).sort(([x], [y]) => y.localeCompare(x));
  // Libellés courts ; le fichier garde son nom complet (livre-des-recettes-2026-10.csv…).
  const fichiers = (f) => h('span', {}, ...(f.fichiers || []).map((p) => {
    const b = lienPiece(p);
    b.lastChild.textContent = p.nom.startsWith('livre') ? 'Recettes' : 'Achats';
    return b;
  }));
  const refaire = (cle) => h('button', {
    type: 'button', class: 'link', title: 'Refaire avec les données actuelles',
    onclick: (e) => { e.stopPropagation(); return cloturer(cle); }, // promesse rendue : pas de 2e clôture par double clic
  }, 'Refaire');
  // Un mois par grande ligne ; touchée, elle ouvre ses fichiers, son contrôle et « Refaire » dans une fenêtre (30/12).
  const ouvrirMois = (cle, f) => montrerListe(`Livres : ${moisNom(cle)}`, h('div', {},
    grossesLignes([
      ['Recettes', euros(f.recettes.total)],
      ['Achats', euros(f.achats.total)],
      ['Figé le', jour(f.le)],
      ['Factures', Array.isArray(f.controle) ? (f.controle.length ? h('span', { class: 'texte-ko' }, `${f.controle.length} à vérifier`) : 'OK') : '—'],
    ]),
    Array.isArray(f.controle) && f.controle.length ? h('ul', { class: 'fg-liste' }, ...f.controle.map((x) => h('li', {}, x))) : null,
    h('div', { class: 'fg-boutons' }, fichiers(f), h('button', { type: 'button', class: 'secondary fg-bouton', onclick: () => cloturer(cle) }, 'Refaire avec les données actuelles'))));
  $('archives-corps').replaceChildren(mois.length
    ? h('div', { class: 'fg-lignes' }, ...mois.slice(0, 12).map(([cle, f]) => h('button', { type: 'button', class: 'fg-ligne fg-ligne-bouton', onclick: () => ouvrirMois(cle, f) },
      h('span', { class: 'fg-libelle' }, moisNom(cle)),
      h('b', { class: 'fg-valeur' }, `${euros(f.recettes.total)} reçus`,
        h('small', { class: `fg-detail${Array.isArray(f.controle) && f.controle.length ? ' texte-ko' : ''}` },
          Array.isArray(f.controle) && f.controle.length ? `${f.controle.length} facture${f.controle.length > 1 ? 's' : ''} à vérifier` : `${euros(f.achats.total)} d'achats`)),
      h('span', { class: 'fg-fleche', 'aria-hidden': 'true' }, '›'))))
    : h('p', { class: 'muted' }, 'Premier archivage le 1er du mois prochain.'));
  const annees = Object.entries(a.annees || {}).sort(([x], [y]) => y.localeCompare(x));
  $('t-impots').hidden = !annees.length;
  if (annees.length) {
    remplirTable($('t-impots'), [
      { titre: 'Déclaration de revenus' }, { titre: 'Chiffre d\'affaires encaissé', n: 1 }, { titre: 'Où le reporter' }, { titre: 'Fichiers de l\'année' },
    ], annees.map(([an, f]) => [`Revenus ${an}`, euros(f.recettes.total),
      'Liasse fiscale de la société (2065 et 2033), à vérifier', fichiers(f)]));
  }
}

async function cloturer(cle) {
  const b = $('btn-cloturer');
  b.disabled = true;
  $('cloture').hidden = false;
  $('cloture').className = 'muted small';
  $('cloture').textContent = 'Archivage en cours…';
  try {
    const r = await appeler('gestionCloturer', cle ? { mois: cle } : {});
    $('cloture').textContent = !r.mois.length ? 'Rien de nouveau à archiver.'
      : `${r.mois.map(moisNom).join(', ')} archivé${r.mois.length > 1 ? 's' : ''}${r.envoye ? ' et envoyé par e-mail' : ', mais l\'e-mail n\'est pas parti'}.`;
    signalerChangement();
  } catch (e) {
    $('cloture').className = 'error small';
    $('cloture').textContent = messageErreur(e);
  } finally {
    b.disabled = false;
  }
}
$('btn-cloturer').addEventListener('click', () => cloturer());

// ---------- Clients et e-mails d'information ----------
// gestionClients fusionne commandes et paniers abandonnés par e-mail ; l'envoi ne part qu'aux personnes
// qui ont accepté (vérifié aussi par le serveur), avec un lien de désinscription.

let clients = null;
// attente : « Être prévenu » du site quand il n'y a plus de tablette en stock (à rappeler à la main, aucun SMS automatique).
const TYPES_CLIENT = { client: 'Abonné', ancien: 'Ancien client', panier: 'Panier abandonné', attente: 'Liste d\'attente', contact: 'Contact', chat: 'Contact du chat' };
const STATUTS_CLIENT = {
  actif: 'actif', offert: 'offert', impaye: 'impayé', suspendu: 'suspendu', resilie: 'résilié', aucun: 'sans abonnement', installation: 'installation en cours', annulee: 'annulée',
};

// Rond de chargement au milieu de la zone, tant que les données ne sont pas arrivées.
function attente(texte = 'Chargement…') {
  return h('div', { class: 'attente', role: 'status' }, h('span', { class: 'roue' }), h('p', {}, texte));
}

let clientsLus = 0;
let clientsEnCours = null;
async function chargerClients() {
  if (clientsEnCours) return clientsEnCours;
  if (!clients) $('kpi-clients').replaceChildren(attente('Chargement des clients…'));
  clientsEnCours = (async () => {
    try {
      clients = await appeler('gestionClients');
      clientsLus = Date.now();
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
  // Fiche en gros (30/12) : une ligne par commande, client et tablette, chacune touchable en entier.
  const ligneLien = (quoi, href, texte, detail) => [quoi, h('span', {}, texte, detail ? h('small', { class: 'fg-detail' }, detail) : null), href];
  const nomTablette = (t) => [t.ref, t.numero || t.modele].filter(Boolean).join(' · ') || 'Tablette';
  const blocCommande = (c) => {
    const t = tablettes.find((x) => x.commande === c.id);
    const [etat] = ETATS_COMMANDE[etatCommande(c)];
    return [
      ligneLien('Commande', `#commande/${encodeURIComponent(c.id)}`, codeCommande(c.code),
        [c.offerte ? 'offerte' : null, etat.toLowerCase(), jour(c.creeLe)].filter(Boolean).join(' · ')),
      c.email ? ligneLien('Client', `#client/${encodeURIComponent(c.email.toLowerCase())}`, c.nom || c.email) : null,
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
    ...enCours.map((c) => grossesLignes(blocCommande(c))),
    seules.length ? grossesLignes(seules.map((t) => ligneLien('Tablette', `#tablette/${encodeURIComponent(t.id)}`, nomTablette(t), donnees.etats[etatTablette(t)] || t.etat))) : null,
    finies.length ? grossesLignes(finies.map((c) => ligneLien('Ancienne', `#commande/${encodeURIComponent(c.id)}`, codeCommande(c.code),
      [ETATS_COMMANDE[etatCommande(c)][0].toLowerCase(), jour(c.creeLe)].join(' · ')))) : null,
    commandes.length || tablettes.length ? null : h('p', { class: 'muted' }, 'Aucune commande ni tablette rattachée à cette famille.'),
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
  const cle = JSON.stringify([c, commandes.map((x) => [x.id, etatCommande(x), x.fid, x.abonnement, enReclamation(x)])]);
  // Mêmes informations déjà affichées : garder les paiements déjà lus.
  if (clientAffiche === cle && zone.children.length) return;
  clientAffiche = cle;
  document.title = `Papote Admin · ${c.nom || c.email}`;
  const ligne = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
  const accepte = c.consentement && !c.desinscrit;
  const familles = commandes.filter((x) => x.fid);
  const tablettes = commandes.map((x) => donnees.stock.find((t) => t.commande === x.id)).filter(Boolean);
  const paiements = h('div', {}, h('p', { class: 'muted small' }, commandes.length ? 'Lecture des paiements…' : 'Aucune commande, donc aucun paiement.'));
  // Fiche « en gros » (Tanguy 29/12) : trois grands chiffres, une seule liste de lignes, le rare dans les trois points.
  // Client qui ne paie plus et ne répond plus (reclamation.js) : la somme à réclamer et les étapes passent en premier.
  const aReclamer = commandes.find(enReclamation);
  const relire = async () => { donnees = await lireDonnees(true); clientAffiche = null; afficherTout(); signalerChangement(); };
  const reclamation = aReclamer ? blocsReclamation(aReclamer.id, { surChange: relire }) : null;
  const reclamationFermee = commandes.find((x) => x.reclamation && x.reclamation.ferme);
  const chiffrePaye = h('b', {}, commandes.some((x) => !x.offerte) ? '…' : '0 €');
  const lignes = [
    ['Situation', [TYPES_CLIENT[c.type] || '', c.statut && c.type !== 'panier' ? ` (${STATUTS_CLIENT[c.statut] || c.statut})` : ''].join('') || '—'],
    ['E-mail', c.email],
    c.telephone ? ['Téléphone', telLisible(c.telephone)] : null,
    c.formule ? ['Formule', c.formule === 'sim' ? 'Tout compris (carte SIM)' : 'Sur la box (sans carte SIM)'] : null,
    ...commandes.map((x) => ['Commande', `${codeCommande(x.code)}, ${ETATS_COMMANDE[etatCommande(x)][0].toLowerCase()}`, `#commande/${encodeURIComponent(x.id)}`]),
    ...familles.map((x) => ['Famille', `${x.famille || 'Famille sans nom'}${x.abonnement ? ` (${ABONNEMENTS[x.abonnement] || x.abonnement})` : ''}`, `#clients/familles/${encodeURIComponent(x.fid)}`]),
    ...tablettes.map((t) => ['Tablette', [t.ref || t.numero || t.modele || 'tablette', donnees.etats[etatTablette(t)] || t.etat].filter(Boolean).join(', '), `#tablette/${encodeURIComponent(t.id)}`]),
    ['E-mails d\'information', accepte ? 'oui, avec son accord' : c.desinscrit ? 'non, désinscrit' : 'non'],
  ].filter(Boolean);
  zone.replaceChildren(
    h('div', { class: 'tete-fiche' }, h('h2', {}, c.nom || c.email), reclamation ? badge('À réclamer', 'ko') : null, h('span', { class: 'espace' }),
      h('div', { class: 'tete-actions no-print' }, menuPoints([
        ...(reclamation ? reclamation.menu() : []),
        !reclamation && reclamationFermee ? { libelle: 'Reprendre la réclamation', faire: async () => {
          try { await patienter('Un instant…', () => reprendreReclamation(reclamationFermee.id)); await relire(); } catch (e) { prevenir(messageErreur(e)); }
        } } : null,
        { libelle: accepte ? 'Retirer son accord pour les e-mails' : 'Noter son accord pour les e-mails', faire: () => changerAccord(c) },
      ], `Actions pour ${c.nom || c.email}`, { menu: true }))),
    reclamation ? reclamation.chiffres : h('div', { class: 'fg-chiffres' },
      h('div', { class: 'fg-chiffre' }, chiffrePaye, h('span', {}, 'payés au total')),
      h('div', { class: 'fg-chiffre' }, h('b', {}, c.depuis ? jourCourt(c.depuis) : '—'), h('span', {}, 'client depuis')),
      h('div', { class: 'fg-chiffre' }, h('b', {}, String(commandes.length)), h('span', {}, commandes.length > 1 ? 'commandes' : 'commande'))),
    ...(reclamation ? [reclamation.corps] : []),
    h('div', { class: 'fg-lignes' }, ...lignes.map(([k, v, lien]) => h(lien ? 'a' : 'div', { class: 'fg-ligne', href: lien || null },
      h('span', { class: 'fg-libelle' }, k), h('b', { class: classeValeur(v) }, v), lien ? h('span', { class: 'fg-fleche', 'aria-hidden': 'true' }, '›') : null))),
    commandes.length ? h('h3', { class: 'fg-titre' }, 'Paiements') : null,
    commandes.length ? paiements : null,
  );
  zone.classList.add('fiche-gros');
  const payantes = commandes.filter((x) => !x.offerte);
  if (!payantes.length) {
    if (commandes.length) paiements.replaceChildren(h('p', { class: 'muted small' }, 'Commande offerte : aucun paiement.'));
    return;
  }
  try {
    const lus = await Promise.all(payantes.map((x) => appeler('gestionCommande', { commande: x.id })));
    const lignes = lus.flatMap((r) => r.paiements).sort((a, b) => b.le - a.le);
    // Sur la fiche, en lignes (relecture à neuf 30/12 : liste qui grandit = jamais dans une petite fenêtre) :
    // la date, puis le montant et ce que c'est ; un reçu s'ouvre d'un toucher. 3, puis « Voir 5 de plus ».
    const total = lignes.filter((p) => p.statut === 'succeeded').reduce((s, p) => s + p.montant - (p.rembourse || 0), 0);
    // Gros chiffre : arrondi à l'euro (« 179,2… » coupé, relecture 30/12) ; le détail est dans les lignes.
    chiffrePaye.textContent = `${Math.round(total / 100).toLocaleString('fr-FR')} €`;
    const texte = (p) => [euros(p.montant), (p.description || (p.facture ? 'Abonnement' : 'Paiement')).toLowerCase(),
      p.rembourse ? `${euros(p.rembourse)} remboursés` : null, p.statut === 'succeeded' ? null : (p.statut === 'failed' ? 'refusé' : p.statut)].filter(Boolean).join(', ');
    let n = LIGNES_FICHE;
    const dessiner = () => {
      const vues = lignes.slice(0, n);
      const bloc = grossesLignes(vues.map((p) => [jour(p.le), texte(p), p.recu || null, !!p.recu]));
      if (bloc) [...bloc.children].forEach((el, i) => { if (vues[i].statut !== 'succeeded') el.classList.add('fg-ko'); });
      const reste = lignes.length - vues.length;
      paiements.replaceChildren(bloc || h('p', { class: 'fg-note' }, 'Aucun paiement pour l\'instant.'),
        reste > 0 ? h('div', { class: 'fg-boutons' }, h('span', { class: 'voir-compte' }, `${vues.length} sur ${lignes.length}`),
          h('button', { type: 'button', class: 'secondary voir-plus-bouton', onclick: () => { n += PAR_PAGE; dessiner(); } }, `Voir ${Math.min(PAR_PAGE, reste)} de plus`)) : '');
    };
    dessiner();
  } catch (e) {
    paiements.replaceChildren(h('p', { class: 'error small' }, messageErreur(e)));
  }
}

async function changerAccord(c) {
  const accepte = c.consentement && !c.desinscrit;
  const question = accepte
    ? `Retirer son accord ?\n\n${c.nom || c.email} ne recevra plus les e-mails d'information.`
    : `${c.nom || c.email} accepte les e-mails d'information ?\n\nNotez-le seulement s'il l'a dit, de vive voix ou par écrit.${c.desinscrit ? '\nAttention : cette personne s\'était désinscrite.' : ''}`;
  if (!await demander(question, { oui: accepte ? 'Retirer l\'accord' : 'Noter l\'accord' })) return;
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
  if (!test && !await demander(`Envoyer « ${objet} » à ${pluriel(emails.length, 'personne')} ?\n\nPensez à vous envoyer un essai d'abord.`, { oui: 'Envoyer' })) return;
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
    afficherErreur(msg, e);
  }
  boutons.forEach((b) => { b.disabled = false; });
  if (clients) afficherClients();
}

$('campagne-test').addEventListener('click', () => envoyerCampagne(true));
$('campagne-a-qui').addEventListener('change', (e) => { $('filtre-clients').value = e.target.value; afficherClients(); });

$('f-campagne').addEventListener('submit', (e) => { e.preventDefault(); return envoyerCampagne(false); });


// Réception d'un colis de tablettes : « Stocks et envois » (web/js/colis.js). L'ancien parcours pas à pas, qui mêlait
// réception et installation, est retiré (Tanguy, 23/12) : l'installation se fait avec la fenêtre du PC.
$('btn-recevoir').addEventListener('click', () => { location.hash = '#colis/recu'; });

// ---------- Installer une tablette par QR code (provisionnement Android, functions/installation-qr.js) ----------
// Le serveur donne le contenu du QR (APK de la dernière version, jeton de 24 h) ; le wifi, tapé ici, est ajouté
// dans le QR seulement : jamais envoyé au serveur, jamais enregistré (champs vidés à la fermeture).

let qrCharge = null;
function chargerQr() {
  qrCharge = qrCharge || new Promise((ok, ko) => {
    const script = document.createElement('script');
    script.src = 'vendor/qrcode.js';
    script.onload = ok;
    script.onerror = () => { qrCharge = null; ko(new Error('Dessin du QR code indisponible : rechargez la page.')); };
    document.head.append(script);
  });
  return qrCharge;
}

function installerRemettreAZero() {
  const f = $('f-installer');
  f.reset();
  f.hidden = false;
  f.querySelector('.f-msg').hidden = true;
  $('installer-qr').hidden = true;
  $('installer-qr-image').replaceChildren();
  $('installer-qr-info').textContent = '';
}
$('btn-installer-qr').addEventListener('click', () => {
  installerRemettreAZero();
  $('d-installer').showModal();
  $('f-installer').elements.wifi.focus();
});
// Fermée : plus rien du wifi ni du QR dans la page.
$('d-installer').addEventListener('close', installerRemettreAZero);
$('installer-autre').addEventListener('click', () => {
  installerRemettreAZero();
  $('f-installer').elements.wifi.focus();
});

let qrEnCours = false;
$('f-installer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  // Double clic : un seul jeton.
  if (qrEnCours) return;
  qrEnCours = true;
  const bouton = f.querySelector('button[type="submit"]');
  bouton.disabled = true;
  boutonCharge(bouton, true);
  f.querySelector('.f-msg').hidden = true;
  try {
    const wifi = f.wifi.value.trim();
    const motDePasse = f.motDePasse.value;
    const [r] = await Promise.all([
      appeler('jetonInstallation', { canal: f.canal.value === 'test' ? 'test' : 'stable', essai: f.essai.checked }),
      chargerQr(),
    ]);
    if (!r || !r.provisionnement) throw new Error('Réponse du serveur incomplète : réessayez.');
    const contenu = { ...r.provisionnement };
    if (wifi) {
      contenu['android.app.extra.PROVISIONING_WIFI_SSID'] = wifi;
      if (motDePasse) {
        contenu['android.app.extra.PROVISIONING_WIFI_PASSWORD'] = motDePasse;
        contenu['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE'] = 'WPA';
      } else contenu['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE'] = 'NONE';
    } else {
      // Sans wifi : Android n'utilise la 4G pour télécharger Papote que si le QR le permet (sinon il réclame un wifi).
      contenu['android.app.extra.PROVISIONING_USE_MOBILE_DATA'] = true;
    }
    // Octets UTF-8 (nom de wifi accentué) : la tablette lit le QR en UTF-8.
    const avant = window.qrcode.stringToBytes;
    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'] || avant;
    // Correction « L » : plus gros carrés, plus facile à lire pour la caméra de la tablette (QR affiché sur un écran net).
    const qr = window.qrcode(0, 'L');
    try {
      qr.addData(JSON.stringify(contenu), 'Byte');
      qr.make();
    } finally {
      window.qrcode.stringToBytes = avant;
    }
    $('installer-qr-image').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    const expire = new Date(r.expire).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
    $('installer-qr-info').textContent = [
      `Valable jusqu'au ${expire}, pour une seule tablette.`,
      f.essai.checked ? 'Tablette d\'essai.' : null,
      f.canal.value === 'test' ? 'Canal test.' : null,
      wifi ? `Wi-Fi « ${wifi} ».` : 'Sans Wi-Fi : par la 4G.',
      r.versionName ? `Papote ${r.versionName}.` : null,
    ].filter(Boolean).join(' ');
    f.motDePasse.value = '';
    f.hidden = true;
    $('installer-qr').hidden = false;
    annoncer('QR code prêt');
  } catch (err) {
    console.error(err);
    const code = (err && err.code) || '';
    message(f, code.endsWith('not-found') && /^not[- ]found$/i.test(err.message || '')
      ? 'Le QR code n\'a pas pu être préparé. Réessayez dans un instant.'
      : messageErreur(err));
  } finally {
    qrEnCours = false;
    bouton.disabled = false;
    boutonCharge(bouton, false);
  }
});

// « ← Retour » : revient à la page d'avant, comme le bouton retour du téléphone. Sans page d'avant
// dans l'admin (lien ouvert directement), il mène à la liste parente (son lien ou son bouton).
const pilePages = [location.hash];
window.addEventListener('hashchange', () => {
  if (pilePages.length > 1 && pilePages[pilePages.length - 2] === location.hash) pilePages.pop();
  else pilePages.push(location.hash);
});
document.addEventListener('click', (e) => {
  const r = e.target.closest('.retour');
  if (!r || pilePages.length < 2) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  history.back();
}, true);

// ---------- « Que faire si… » : l'assistant (fonction iaAdmin, functions/ia-admin.js) ----------
// Il lit l'état réel de Papote et le guide et répond court (ou par étapes pour un « que faire ») ; il ne fait rien
// lui-même. Il garde le fil : les 4 derniers échanges partent avec la question (« et sa batterie ? »).
// Les liens de sa réponse ne s'ouvrent que s'ils mènent à un écran de l'admin (le serveur filtre déjà, la page revérifie).
// Sans lui (hors ligne, panne, plus de questions aujourd'hui) : une phrase calme, les 6 cas du guide restent là.
const AIDE_IA_CALME = 'L’assistant ne répond pas pour le moment. Les 6 cas ci-dessous donnent les étapes.';
const AIDE_IA_HORS_LIGNE = 'Pas d’internet pour le moment : l’assistant ne peut pas répondre. Les 6 cas ci-dessous marchent sans lui.';
const AIDE_IA_EXTERIEURS = ['https://dashboard.stripe.com', 'https://status.firebase.google.com'];
const AIDE_IA_ECHANGES = 4;
const lienAidePermis = (href) => AIDE_IA_EXTERIEURS.includes(href)
  || /^#(aide|accueil|commandes|clients\/liste|clients\/familles|stock\/tablettes|stock\/sim|compta\/factures)$/.test(href)
  || /^#(tablette|commande|sim)\/[\w.-]{1,80}$/.test(href);

// Une ligne de la réponse : le texte, et les liens en boutons dessous (comme les étapes du guide). Un lien au milieu
// d'une phrase garde son libellé dans le texte ; un lien en fin de ligne n'apparaît que comme bouton.
function ligneAide(texte) {
  const liens = [];
  const sansLiens = texte.replace(/\[([^\]\n]{1,80})\]\(([^)\s]+)\)([\s.,;:!?]*)$/, (tout, libelle, href) => {
    if (!lienAidePermis(href)) return libelle;
    liens.push({ libelle, href });
    return '';
  }).replace(/\[([^\]\n]{1,80})\]\(([^)\s]+)\)/g, (tout, libelle, href) => {
    if (lienAidePermis(href)) liens.push({ libelle, href });
    return libelle;
  }).trim();
  const p = h('p', {}, sansLiens);
  if (!liens.length) return [p];
  const rangee = h('p', { class: 'aide-liens' });
  for (const l of liens) {
    const exterieur = l.href.startsWith('https://');
    // Nouvel onglet aussi pour un écran de l'admin : la réponse de l'aide reste là pendant qu'on suit ses étapes
    // (Tanguy, 05/12).
    rangee.append(h('a', { class: 'secondary small-btn', href: l.href, target: '_blank', rel: 'noopener' }, exterieur ? `${l.libelle} ↗` : l.libelle));
  }
  return [p, rangee];
}

// question : rappelée au-dessus de la réponse (on sait à quoi elle répond) ; suite : nombre d'échanges avant celui-ci
// dans la conversation (« Nouvelle conversation » n'apparaît qu'à partir du 2e).
function afficherReponseAide(zone, r, { question = '', suite = 0, nouvelle = null } = {}) {
  zone.replaceChildren();
  if (question) zone.append(h('p', { class: 'aide-ia-vous' }, `Vous : ${question}`));
  if (!r || !r.ok) {
    zone.append(h('p', { class: 'aide-ia-calme' }, (r && r.reponse) || AIDE_IA_CALME));
    return;
  }
  const lignes = String(r.reponse).split('\n').map((l) => l.trim()).filter(Boolean);
  const etapes = lignes.filter((l) => /^\d+[.)]\s/.test(l));
  if (etapes.length && etapes.length === lignes.length) {
    const ol = h('ol', { class: 'aide-etapes' });
    for (const l of etapes) ol.append(h('li', {}, ...ligneAide(l.replace(/^\d+[.)]\s+/, ''))));
    zone.append(ol);
  } else {
    for (const l of lignes) zone.append(...ligneAide(l));
  }
  zone.append(h('p', { class: 'aide-ia-pied' }, 'Réponse de l’assistant, à vérifier sur l’écran. Rien n’a été changé.'));
  if (suite && nouvelle) zone.append(h('p', { class: 'aide-liens' }, h('button', { type: 'button', class: 'secondary small-btn', onclick: nouvelle }, 'Nouvelle conversation')));
}

{
  const formulaire = $('aide-ia');
  const champ = $('aide-ia-question');
  const bouton = $('aide-ia-demander');
  const zone = $('aide-ia-reponse');
  let enCours = false; // deux touches rapides : une seule question part
  let historique = []; // [{ q, r }] : les échanges réussis de la conversation en cours
  const nouvelle = () => { historique = []; zone.replaceChildren(); };
  async function demander(question) {
    if (enCours) return;
    if (question.length < 3) {
      zone.replaceChildren(h('p', { class: 'aide-ia-calme' }, 'Écrivez d’abord votre question, par exemple : « carte SIM sans données ».'));
      champ.focus();
      return;
    }
    if (!navigator.onLine) {
      zone.replaceChildren(h('p', { class: 'aide-ia-calme' }, AIDE_IA_HORS_LIGNE));
      return;
    }
    enCours = true;
    bouton.disabled = true;
    bouton.textContent = '…';
    bouton.setAttribute('aria-label', 'Demande en cours');
    zone.replaceChildren(h('p', { class: 'aide-ia-vous' }, `Vous : ${question}`), h('p', { class: 'aide-ia-calme' }, 'L’assistant lit l’état de Papote…'));
    try {
      const r = await appeler('iaAdmin', { question, historique: historique.slice(-AIDE_IA_ECHANGES) });
      afficherReponseAide(zone, r, { question, suite: historique.length, nouvelle });
      if (r && r.ok) {
        historique = [...historique, { q: question, r: r.reponse }].slice(-AIDE_IA_ECHANGES);
        // La question est partie : le champ est prêt pour la suivante (« et sa batterie ? »).
        if (champ.value.trim() === question) champ.value = '';
      }
    } catch (err) {
      const code = (err && err.code) || '';
      afficherReponseAide(zone, { ok: false, reponse: code.endsWith('permission-denied') ? messageErreur(err) : AIDE_IA_CALME }, { question });
    } finally {
      enCours = false;
      bouton.disabled = false;
      bouton.textContent = 'Demander';
      bouton.removeAttribute('aria-label');
    }
  }
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    demander(champ.value.trim());
  });
  // Questions toutes prêtes : nouvelle conversation, posée tout de suite, sans ouvrir le clavier.
  $('aide-ia-idees').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-question]');
    if (!b || enCours) return;
    historique = [];
    demander(b.dataset.question);
  });
}

// Rien de brusque, 2e passe (03/12, balayage outils/galerie/fluide.js) : après un geste (filtre, onglet, bouton
// d'action), un bloc dont le contenu change (tableau filtré, fiche redessinée, étape suivante, liste) arrive en fondu
// au lieu de sauter. Seulement dans la seconde et demie qui suit un toucher ou une touche : une mise à jour qui arrive
// toute seule (données du serveur, heure qui avance) ne fait jamais clignoter la page. L'état ne change pas : seul le
// dessin est adouci, rien n'attend la fin du fondu. Un bloc redessiné pendant son fondu le reprend là où il en était.
{
  const ZONE = 'table, #a-faire, #orders, #shipped, [id$="-corps"], #dt-releves, #dt-infos, #familles-liste, #stats-tunnel, #kpi-mois, #alertes-accueil, .v-grille, #v-parcours, #v-ecrans, .pc-contenu, .pc-cases, #f-installer, #l-depenses, #liste-attente';
  const DUREE = 250;
  let geste = -1e9;
  addEventListener('pointerdown', () => { geste = performance.now(); }, true);
  // Une lettre tapée dans un champ (recherche qui filtre en direct) n'est pas un geste : le tableau ne doit pas
  // repartir en fondu à chaque lettre (relecture du 03/12). Entrée ou Espace sur un bouton en est un.
  addEventListener('keydown', (e) => {
    const t = e.target;
    const champ = t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
    if (champ && !(e.key === 'Enter' && t.tagName !== 'TEXTAREA')) return;
    if (!champ && e.key !== 'Enter' && e.key !== ' ') return;
    geste = performance.now();
  }, true);
  const textes = new WeakMap();
  const debuts = new WeakMap();
  const cible = (z) => (z.tagName === 'TABLE' ? z.tBodies[0] : z);
  const doux = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  new MutationObserver((recs) => {
    const maintenant = performance.now();
    const zones = new Set();
    for (const r of recs) {
      const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      const z = t && (t.matches(ZONE) ? t : t.closest(ZONE));
      if (z) zones.add(z);
      for (const n of r.addedNodes) if (n.nodeType === 1) for (const x of [n, ...n.querySelectorAll(ZONE)]) if (x.matches(ZONE)) zones.add(x);
    }
    for (const z of zones) {
      const texte = z.textContent.replace(/\s+/g, ' ').trim();
      const avant = textes.get(z);
      textes.set(z, texte);
      const el = cible(z);
      if (!el || !doux()) continue;
      // Une zone déjà à l'écran dont seul le contenu change ne repart jamais du vide : fondu partiel (« adoucit »,
      // depuis 40 %). Le fondu depuis zéro reste pour ce qui apparaît vraiment.
      const classe = avant == null ? 'arrive-tout' : 'adoucit';
      const debut = debuts.get(el);
      // Redessiné pendant son fondu (2e lecture des données) : le fondu continue.
      if (debut && maintenant - debut.t < DUREE) { el.classList.add(debut.classe); el.style.animationDelay = `-${Math.round(maintenant - debut.t)}ms`; continue; }
      if (texte === avant || maintenant - geste > 1500 || z.closest('[hidden]') || z.querySelector('.fantome, .fantome-ligne')) continue;
      debuts.set(el, { t: maintenant, classe });
      el.classList.remove('arrive-tout', 'adoucit');
      void el.offsetWidth;
      el.style.animationDelay = '';
      el.classList.add(classe);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}

// ---------- Ordinateur : « Lecture d'abord » (choix de Tanguy 29/12) ----------
// Chaque carte qui a des lignes modifiables reçoit un petit « Modifier » à côté de son titre : une fenêtre avec toutes
// ses lignes. Passe après chaque dessin de la page (observateur), sans rien changer au téléphone.
function cartesEnLecture() {
  if (!surOrdinateur.matches) return;
  for (const carte of document.querySelectorAll('.admin-body .card')) {
    const dds = [...carte.querySelectorAll('dl.fiche dd.modifiable')].filter((dd) => dd.closest('.card') === carte && dd._modif);
    const deja = carte.querySelector(':scope > .card-tete > .btn-modifier, :scope .btn-modifier[data-carte]');
    if (!dds.length) { if (deja) deja.remove(); continue; }
    if (deja) { deja._dds = dds; continue; }
    const titre = carte.querySelector(':scope > h2, :scope > summary h2, :scope > .tete-fiche h2, :scope > details > summary h2, :scope > .repliable-tete h2');
    const nom = titre ? titre.textContent.trim() : 'la carte';
    const b = h('button', { type: 'button', class: 'btn-modifier no-print', 'data-carte': '1', 'aria-label': `Modifier : ${nom}` }, iconeCrayon(), 'Modifier');
    b._dds = dds;
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); modifierCarte(nom, b._dds.filter((dd) => dd.isConnected)); });
    if (carte.querySelector(':scope > .repliable-tete')) carte.append(b);
    else if (titre && titre.parentElement === carte) {
      const tete = h('div', { class: 'card-tete' });
      titre.before(tete);
      tete.append(titre, b);
    } else if (titre) titre.after(b);
    else carte.prepend(h('div', { class: 'card-tete' }, h('span'), b));
  }
}
let lecturePrevue = false;
new MutationObserver(() => {
  if (lecturePrevue) return;
  lecturePrevue = true;
  requestAnimationFrame(() => { lecturePrevue = false; cartesEnLecture(); });
}).observe(document.body, { childList: true, subtree: true });
surOrdinateur.addEventListener('change', cartesEnLecture);

// Gros chiffres qui dépassent de leur case (« 259,98 € » sur un téléphone de 360 px, regard neuf 31/12) : la police
// baisse par pas de 1 px jusqu'à 16 px, seulement pour ce chiffre-là. Les autres gardent leur taille.
function ajusterGrosChiffres() {
  for (const b of document.querySelectorAll('.fg-chiffre b')) {
    if (!b.offsetParent) continue;
    b.style.fontSize = '';
    let taille = parseFloat(getComputedStyle(b).fontSize);
    const place = b.parentElement.clientWidth - parseFloat(getComputedStyle(b.parentElement).paddingLeft) - parseFloat(getComputedStyle(b.parentElement).paddingRight);
    while (b.scrollWidth > place + 0.5 && taille > 16) { taille -= 1; b.style.fontSize = `${taille}px`; }
  }
}
let chiffresPrevus = false;
const prevoirChiffres = () => { if (chiffresPrevus) return; chiffresPrevus = true; requestAnimationFrame(() => { chiffresPrevus = false; ajusterGrosChiffres(); }); };
new MutationObserver(prevoirChiffres).observe(document.body, { childList: true, subtree: true });
window.addEventListener('resize', prevoirChiffres);
