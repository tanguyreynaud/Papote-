// Compta > Dépenses : factures glissées (ou choisies) dans l'admin, une ou plusieurs à la fois (Tanguy, 24/12 : « plutôt que
// d'envoyer la facture à mes mails, un glisser-déposer serait mieux »). Chacune est lue puis rangée par le serveur comme
// celle d'un e-mail à factures@ (gestionLireFacture, ranger : true), et sa ligne dit où elle est allée.
// L'une après l'autre : deux factures du même vendeur lues ensemble pourraient viser la même commande.
import { appeler, messageErreur } from './gestion-api.js';

const $ = (id) => document.getElementById(id);
function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...enfants.flat().filter((x) => x != null && x !== false));
  return el;
}
const euros = (c) => (Number.isFinite(c) ? (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) : null);
// « 10,47 » ou « 10,47 € » → 1047 ; null si ce n'est pas un montant.
const centimesDe = (t) => { const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(String(t).replace(/[\s€]/g, '')); return m && (Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'))) || null; };
const enDevise = (r) => (r.montantDevise != null ? `${(r.montantDevise / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${r.devise}` : r.devise);
const jour = (ms) => (ms ? new Date(ms).toLocaleDateString('fr-FR') : null);
const joindre = (...x) => x.filter(Boolean).join(' · ');

let outils = null; // { preparer(fichier) → { type, contenu, nom }, telecharger(document) → fichier, remplir(fichier, relire, commentaire), relire(), annoncer(texte) }
// { fichier, etat, commentaire, r, message, depense, pages, force, trier } ; etat « pret » : attend « Ranger ».
// pages : une des factures d'un PDF qui en contient plusieurs. trier : document reçu par e-mail, resté dans « À faire ».
let lignes = [];
let tourne = false;
let ouverte = false; // cadre caché tant qu'on n'ajoute rien (Tanguy, 24/12) : « + Ajouter » > « Des factures », ou un dépôt
const FINIES = ['rattachee', 'ajoutee', 'deja'];

export function installerDepot(o) {
  outils = o;
  const choix = $('df-fichiers');
  $('df-choisir').addEventListener('click', () => choix.click());
  choix.addEventListener('change', () => {
    const fichiers = [...choix.files];
    choix.value = '';
    ajouterFactures(fichiers);
  });
  $('df-ranger').addEventListener('click', ranger);
  $('df-fermer').addEventListener('click', fermer);
  $('btn-factures').addEventListener('click', () => {
    // Au doigt, rien à glisser : le choix des fichiers s'ouvre tout de suite, le cadre suit s'il y en a.
    if (matchMedia('(hover: none) and (pointer: coarse)').matches) { choix.click(); return; }
    ouverte = true;
    dessiner();
  });
  // Page quittée : le cadre se referme, sauf s'il reste une facture à ranger. « Voir » ramène à la même liste.
  window.addEventListener('hashchange', () => {
    if (!/^#(compta\/depenses|depense\/)/.test(location.hash) && lignes.every((l) => FINIES.includes(l.etat))) fermer();
  });
}

function fermer() {
  if (tourne) return;
  lignes = [];
  ouverte = false;
  dessiner();
}

export function ajouterFactures(fichiers) {
  if (!fichiers.length) return;
  ouverte = true;
  // Nouveau dépôt une fois tout fini : la liste repart de zéro. Une facture qui attend un choix reste.
  if (!tourne) lignes = lignes.filter((l) => !FINIES.includes(l.etat));
  lignes.push(...fichiers.map((fichier) => ({ fichier, etat: 'pret', commentaire: '' })));
  dessiner();
}

// « Ranger quand même » sur un document de « À faire » (reçu par e-mail, functions/factures-a-trier.js).
export function rangerATrier(d) {
  if (!lignes.some((l) => l.trier && l.trier.id === d.id && !FINIES.includes(l.etat))) {
    if (!tourne) lignes = lignes.filter((l) => !FINIES.includes(l.etat));
    lignes.push({ fichier: { name: d.nom }, trier: d, commentaire: '',
      ...(d.devise ? { etat: 'montant', r: { fournisseur: d.fournisseur, devise: d.devise, montantDevise: d.montantDevise } } : { etat: 'attente' }) });
  }
  ouverte = true;
  tourner();
}

// Rien ne part au dépôt : le temps d'écrire un commentaire, ou de retirer un fichier lâché par erreur.
function ranger() {
  for (const l of lignes) if (l.etat === 'pret') l.etat = 'attente';
  tourner();
}

async function tourner() {
  dessiner();
  if (tourne) return;
  tourne = true;
  let rangees = 0;
  try {
    for (let l = suivante(); l; l = suivante()) {
      l.etat = 'lecture';
      dessiner();
      try {
        const r = await appeler('gestionLireFacture', { ranger: true, ...(l.trier ? { trier: l.trier.id } : {}), ...(l.pages ? { pages: l.pages } : {}), ...(l.force ? { force: true } : {}), ...(l.commentaire.trim() ? { commentaire: l.commentaire.trim() } : {}), ...(l.depense ? { depense: l.depense } : {}), ...(l.montant ? { montant: l.montant } : {}), ...(l.trier ? {} : await outils.preparer(l.fichier)) });
        if (!r || !r.etat || (r.etat === 'plusieurs' && l.pages)) throw new Error('internal'); // serveur pas encore à jour : rien n'est rangé
        if (r.etat === 'plusieurs' && !l.pages) {
          // Plusieurs factures dans ce PDF : une ligne chacune, à la place de la sienne.
          lignes.splice(lignes.indexOf(l), 1, ...r.parties.map(({ debut, fin }) => ({ ...l, el: null, cle: null, etat: 'attente', pages: [debut, fin] })));
          continue;
        }
        l.r = r;
        l.etat = r.etat;
        if (r.etat === 'rattachee' || r.etat === 'ajoutee') rangees += 1;
      } catch (e) {
        l.etat = 'erreur';
        l.message = messageErreur(e);
      }
      l.depense = null;
      dessiner();
    }
  } finally {
    tourne = false;
    dessiner();
  }
  // La liste des dépenses et « À faire » suivent, une seule fois à la fin.
  await outils.relire().catch(() => null);
  if (rangees) outils.annoncer(rangees > 1 ? `${rangees} factures rangées` : 'Facture rangée');
}
const suivante = () => lignes.find((l) => l.etat === 'attente');

const retirer = (l) => { lignes = lignes.filter((x) => x !== l); ouverte = lignes.length > 0; dessiner(); };
const bouton = (texte, faire) => h('button', { type: 'button', class: 'secondary small-btn', onclick: faire }, ...[texte].flat());
const badge = (texte, type) => h('span', { class: `badge ${type}` }, texte);
// relire : la lecture remplit la fiche. Sinon le fichier y est seulement joint (il n'a pas pu être lu).
const aLaMain = (l, relire, texte = 'Remplir à la main') => bouton(texte, async () => {
  try {
    const fichier = l.trier ? await outils.telecharger(l.trier) : l.fichier;
    retirer(l);
    outils.remplir(fichier, relire, l.commentaire.trim());
  } catch (e) {
    Object.assign(l, { etat: 'erreur', message: messageErreur(e), cle: null });
    dessiner();
  }
});

function contenu(l) {
  const r = l.r || {};
  if (l.etat === 'pret') {
    const champ = h('input', { type: 'text', maxlength: 500, placeholder: 'Commentaire (facultatif)', 'aria-label': `Commentaire pour ${l.fichier.name}`,
      oninput: () => { l.commentaire = champ.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); ranger(); } } });
    champ.value = l.commentaire;
    return [champ];
  }
  if (l.etat === 'attente') return [h('span', { class: 'df-detail muted' }, 'En attente')];
  if (l.etat === 'lecture') return [h('span', { class: 'df-detail muted' }, 'Lecture en cours…')];
  if (l.etat === 'choisir') {
    // Une commande servie entre-temps par une autre facture de la liste n'est plus proposée.
    const prises = new Set(lignes.filter((x) => x.etat === 'rattachee').map((x) => x.r.id));
    return [
      h('span', { class: 'df-detail' }, `${joindre(r.fournisseur, euros(r.montant))}. Pour quelle commande ?`),
      h('div', { class: 'df-choix' },
        ...r.choix.filter((c) => !prises.has(c.id)).map((c) => bouton([joindre(c.numero ? `N° ${c.numero}` : c.libelle, euros(c.montant)), jour(c.date) ? h('span', { class: 'df-date' }, ` · ${jour(c.date)}`) : null], () => {
          Object.assign(l, { etat: 'attente', depense: c.id });
          tourner();
        })),
        aLaMain(l, true, 'Aucune de celles-ci')),
    ];
  }
  if (FINIES.includes(l.etat)) {
    const phrase = {
      rattachee: 'Rangée sur son achat',
      ajoutee: r.confirmation ? 'Commande ajoutée, facture attendue' : 'Nouvelle dépense ajoutée',
      deja: r.jointe ? 'Déjà enregistrée, document ajouté' : 'Déjà enregistrée, rien ajouté',
    }[l.etat];
    return [
      h('span', { class: 'df-detail' }, h('strong', {}, phrase), ` : ${joindre(r.fournisseur || r.libelle, euros(r.montant), r.numero ? `n° ${r.numero}` : null)}`),
      (r.materiel || []).length ? h('span', { class: 'df-detail muted' }, `Commandé, à recevoir avec le colis : ${r.materiel.join(', ')}`) : null,
      r.aVerifier && l.etat !== 'deja' && r.remarque ? h('span', { class: 'df-detail muted' }, r.remarque) : null,
    ];
  }
  if (l.etat === 'montant') {
    // Autre monnaie sans montant en euros lu : demandé, jamais inventé (24/12).
    const champ = h('input', { type: 'text', inputmode: 'decimal', class: 'df-montant', placeholder: 'Montant débité en euros', 'aria-label': `Montant débité en euros pour ${l.fichier.name}` });
    const envoyer = () => {
      const montant = centimesDe(champ.value);
      if (!montant) { champ.setAttribute('aria-invalid', 'true'); champ.focus(); return; }
      Object.assign(l, { etat: 'attente', montant });
      tourner();
    };
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); envoyer(); } });
    return [
      h('span', { class: 'df-detail' }, `${joindre(r.fournisseur, enDevise(r))}. Quel montant a été débité en euros ?`),
      h('div', { class: 'df-choix' }, champ, bouton('Ranger', envoyer), l.trier ? null : bouton('Retirer', () => retirer(l))),
    ];
  }
  if (l.etat === 'douteux') {
    const quoi = joindre(r.fournisseur, euros(r.montant));
    return [
      h('span', { class: 'df-detail' }, `${quoi ? `${quoi}. ` : ''}${r.raison.charAt(0).toUpperCase()}${r.raison.slice(1)}.`),
      h('div', { class: 'df-choix' },
        bouton('Ranger quand même', () => { Object.assign(l, { etat: 'attente', force: true }); tourner(); }),
        bouton('Pas pour Papote', () => retirer(l))),
    ];
  }
  const pasFacture = l.etat === 'pasFacture';
  return [
    h('span', { class: `df-detail${pasFacture ? '' : ' error'}` }, pasFacture ? 'Ce document ne ressemble pas à une facture. Rien n\'est enregistré.' : l.message),
    h('div', { class: 'df-choix' },
      pasFacture ? null : bouton('Réessayer', () => { l.etat = 'attente'; tourner(); }),
      aLaMain(l, false), bouton('Retirer', () => retirer(l))),
  ];
}

function etatDe(l) {
  if (l.etat === 'pret') return bouton('Retirer', () => retirer(l));
  if (l.etat === 'lecture') return h('span', { class: 'roue-attente df-roue', 'aria-hidden': 'true' });
  if (l.etat === 'choisir' || l.etat === 'douteux') return badge(l.etat === 'choisir' ? 'à choisir' : 'à vérifier', 'warn');
  if (l.etat === 'montant') return badge('montant à écrire', 'warn');
  if (l.etat === 'erreur' || l.etat === 'pasFacture') return badge('pas rangée', 'ko');
  if (!FINIES.includes(l.etat)) return null;
  return [l.r.aVerifier && l.etat !== 'deja' ? badge('à vérifier', 'warn') : badge(l.etat === 'deja' ? 'déjà là' : 'rangée', l.etat === 'deja' ? 'info' : 'ok'),
    h('a', { class: 'df-voir', href: `#depense/${encodeURIComponent(l.r.id)}` }, 'Voir')];
}

// Une ligne n'est refaite que si elle a changé : la roue ne repart pas et les autres ne clignotent pas.
function dessiner() {
  $('depot-factures').hidden = !ouverte;
  $('df-fermer').hidden = tourne;
  const zone = $('df-liste');
  const prises = lignes.filter((l) => l.etat === 'rattachee').length;
  for (const l of lignes) {
    const cle = `${l.etat}/${l.etat === 'choisir' ? prises : ''}`;
    if (!l.el) l.el = h('li', { class: 'df-ligne' });
    if (l.cle === cle) continue;
    l.cle = cle;
    l.el.replaceChildren(
      h('div', { class: 'df-texte' }, h('span', { class: 'df-nom' }, l.pages ? `${l.fichier.name}, ${l.pages[0] === l.pages[1] ? `page ${l.pages[0]}` : `pages ${l.pages[0]} à ${l.pages[1]}`}` : l.fichier.name), ...contenu(l).filter(Boolean)),
      h('div', { class: 'df-etat' }, ...[etatDe(l)].flat().filter(Boolean)));
  }
  const voulues = lignes.map((l) => l.el);
  if (voulues.length !== zone.children.length || voulues.some((el, i) => zone.children[i] !== el)) zone.replaceChildren(...voulues);
  zone.hidden = !lignes.length;
  const prets = lignes.filter((l) => l.etat === 'pret').length;
  $('df-pied').hidden = !prets;
  $('df-ranger').textContent = prets > 1 ? `Ranger les ${prets} factures` : 'Ranger la facture';
  const reste = lignes.filter((l) => l.etat === 'attente' || l.etat === 'lecture').length;
  $('df-suivi').textContent = tourne && reste
    ? `${lignes.length - reste - prets} sur ${lignes.length - prets} : gardez cette page ouverte.` : '';
}
