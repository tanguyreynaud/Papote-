// gestion.js, chapitre 1 : Mise en forme

// ---------- Mise en forme ----------

// Un montant qui n'est pas encore calculé (base vide, donnée absente) : un tiret, jamais « NaN € » (relecture du 28/10).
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
  table.replaceChildren(
    h('thead', {}, h('tr', {}, colonnes.map((c) => h('th', { class: [c.n ? 'n' : '', c.classe || ''].join(' ').trim() || null }, c.titre)))),
    h('tbody', {},
      lignes.length ? lignes.map(ligne) : h('tr', {}, premier
        ? h('td', { class: 'vide premier', colSpan: colonnes.length }, h('strong', {}, premier[0]), premier[1] ? h('span', {}, premier[1]) : null)
        : h('td', { class: 'vide', colSpan: colonnes.length }, vide)),
      total ? h('tr', { class: 'total' }, total.map((v, i) => h('td', { class: colonnes[i].n ? 'n' : null }, v ?? ''))) : null),
  );
  fonduNouveaux(table, [...table.querySelectorAll('tbody > tr:not(.total)')].filter((tr) => !tr.querySelector('td.vide')));
}

function stat(valeur, texte, detail, classe) {
  return h('div', { class: 'stat' }, h('span', { class: classe }, valeur), h('p', {}, texte), detail ? h('small', {}, detail) : null);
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
  if (choix[0] && choix[0].n === 0) { zone.replaceChildren(); return; }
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


export {
  euros, jour, moisCle, moisNom, pluriel, codeCommande, enCentimes, h, fonduNouveaux, remplaceFantomes,
  fonduApresFantomes, remplirTable, stat, cliquable, filtresPastilles, nomEtDetail, miseEnFiche, blocFiche, badge,
};
