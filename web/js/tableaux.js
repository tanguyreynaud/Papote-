// Listes de l'admin : la même règle partout (Tanguy 30/12 : « des listes longues et pas de voir 15 de +, pas le moindre
// tri possible sur les colonnes ni possible de filtrer »).
// - 5 lignes, puis « Voir 5 de plus » (et le compte « 5 sur 48 ») ; Tanguy 31/12 : 4 ou 5 lignes au plus ; jamais de liste sans fin.
// - Trier : toucher le titre d'une colonne sur ordinateur (une 2e fois : dans l'autre sens) ; au téléphone, où les
//   colonnes deviennent des cartes, un choix « Trier » au-dessus de la liste.
// - Filtrer : un champ au-dessus de la liste dès qu'elle dépasse 15 lignes.
// Tri et filtre portent sur TOUTE la liste, pas seulement sur les lignes montrées. Le choix (tri, filtre, combien de
// lignes) tient quand la liste est redessinée, jusqu'au changement de page.
// Sert à toute <table> déjà remplie : rangerTableau(table) après chaque remplissage.

// 5 lignes au plus, puis « Voir 5 de plus » (Tanguy 31/12 : « max 4/5 lignes, sinon […] la montagne de travail »).
export const PAR_PAGE = 5;
// Le champ « Filtrer la liste » apparaît au-delà de 15 lignes (règle du 30/12, inchangée).
const FILTRE_DES = 15;
const etats = new Map(); // id de la table → { col, sens, q, n }
addEventListener('hashchange', () => { for (const e of etats.values()) { e.n = PAR_PAGE; } });

const normaliser = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const VIDES = new Set(['', '-', '–', '—', 'aucun', 'aucune', 'jamais']);

// Valeur de tri d'une cellule : data-tri si posé, sinon une date (12/10/2026), un montant ou un nombre, sinon le texte.
function valeur(td) {
  if (!td) return { vide: true };
  if (td.dataset.tri !== undefined) {
    const n = Number(td.dataset.tri);
    return Number.isFinite(n) && td.dataset.tri !== '' ? { n } : { t: normaliser(td.dataset.tri) };
  }
  const brut = (td.innerText || td.textContent || '').replace(/[\u00a0\u202f]/g, ' ').trim();
  const texte = brut.split('\n')[0].trim();
  if (VIDES.has(normaliser(texte))) return { vide: true };
  const d = texte.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (d) return { n: Number(d[3]) * 10000 + Number(d[2]) * 100 + Number(d[1]) };
  const m = texte.match(/^([-−+]?)\s*(\d[\d ]*)(?:,(\d+))?\s*(€|\$|%|Mo|Go|j|h|min)?$/);
  if (m) return { n: (m[1] === '-' || m[1] === '−' ? -1 : 1) * Number(`${m[2].replace(/ /g, '')}.${m[3] || 0}`) };
  return { t: normaliser(texte) };
}

function comparer(a, b) {
  if (a.vide || b.vide) return a.vide && b.vide ? 0 : a.vide ? 1 : -1; // les vides toujours à la fin
  if (a.n !== undefined && b.n !== undefined) return a.n - b.n;
  if (a.n !== undefined) return -1;
  if (b.n !== undefined) return 1;
  return a.t.localeCompare(b.t, 'fr', { numeric: true });
}

/**
 * Range une table remplie : tri, filtre, 5 lignes puis « Voir 5 de plus ».
 * opts.trier = false : ordre imposé (mois, résumé) ; opts.couper = false : jamais coupée.
 */
export function rangerTableau(table, { trier = true, couper = true } = {}) {
  const corps = table && table.tBodies[0];
  if (!corps) return;
  const cle = table.id || table.dataset.cleListe || (table.dataset.cleListe = `t${Math.random().toString(36).slice(2)}`);
  if (!etats.has(cle)) etats.set(cle, { col: null, sens: 1, q: '', n: PAR_PAGE });
  const etat = etats.get(cle);
  corps.querySelectorAll('tr.voir-suite').forEach((tr) => tr.remove());
  const toutes = [...corps.rows].filter((tr) => !tr.classList.contains('total') && !tr.querySelector('td.vide'));
  toutes.forEach((tr, i) => { if (tr.dataset.ordre === undefined) tr.dataset.ordre = String(i); });
  const titres = table.tHead ? [...table.tHead.rows[0].cells] : [];
  const triable = trier && toutes.length > 1 && titres.length > 0;

  // Titres de colonnes : un bouton sur ordinateur.
  titres.forEach((th, i) => {
    th.classList.toggle('triable', triable && !!th.textContent.trim());
    th.removeAttribute('aria-sort');
    if (!triable || !th.textContent.trim()) { th.onclick = null; th.tabIndex = -1; return; }
    th.tabIndex = 0;
    if (etat.col === i) th.setAttribute('aria-sort', etat.sens > 0 ? 'ascending' : 'descending');
    const choisir = () => { if (etat.col === i) etat.sens = -etat.sens; else { etat.col = i; etat.sens = premierSens(toutes, i); } rangerTableau(table, { trier, couper }); };
    th.onclick = choisir;
    th.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choisir(); } };
  });

  // Ordre : celui choisi, sinon celui d'origine.
  const ordre = toutes.slice();
  if (triable && etat.col !== null && etat.col < titres.length) {
    const v = new Map(ordre.map((tr) => [tr, valeur(tr.cells[etat.col])]));
    ordre.sort((a, b) => {
      const va = v.get(a); const vb = v.get(b);
      if (va.vide || vb.vide) return comparer(va, vb);
      return etat.sens * comparer(va, vb) || Number(a.dataset.ordre) - Number(b.dataset.ordre);
    });
  } else ordre.sort((a, b) => Number(a.dataset.ordre) - Number(b.dataset.ordre));

  // Filtre sur le texte de toute la ligne.
  const mots = normaliser(etat.q).split(/\s+/).filter(Boolean);
  const gardees = mots.length ? ordre.filter((tr) => { const t = normaliser(tr.textContent); return mots.every((m) => t.includes(m)); }) : ordre;

  const total = corps.querySelector('tr.total');
  for (const tr of ordre) corps.insertBefore(tr, total || null);
  const n = couper ? etat.n : Infinity;
  const montrees = new Set(gardees.slice(0, n));
  for (const tr of ordre) tr.hidden = !montrees.has(tr);

  // Ligne « rien ne correspond » pendant un filtre.
  corps.querySelectorAll('tr.filtre-vide').forEach((tr) => tr.remove());
  const colonnes = Math.max(1, titres.length);
  if (mots.length && !gardees.length) corps.insertBefore(h('tr', { class: 'filtre-vide' }, h('td', { class: 'vide', colSpan: colonnes }, 'Aucune ligne ne correspond.')), total || null);

  const reste = gardees.length - montrees.size;
  if (reste > 0) {
    const plus = Math.min(PAR_PAGE, reste);
    const bouton = h('button', { type: 'button', class: 'secondary voir-plus-bouton', onclick: () => { etat.n += PAR_PAGE; rangerTableau(table, { trier, couper }); } },
      `Voir ${plus} de plus`);
    corps.insertBefore(h('tr', { class: 'voir-suite' }, h('td', { colSpan: colonnes },
      h('span', { class: 'voir-compte' }, `${montrees.size} sur ${gardees.length}`), bouton)), total || null);
  }

  outils(table, etat, toutes.length, triable, titres, () => rangerTableau(table, { trier, couper }));
}

// Premier sens d'une colonne : du plus récent au plus ancien pour une date, du plus grand au plus petit pour un
// nombre, A → Z pour un texte.
function premierSens(lignes, i) {
  const v = lignes.map((tr) => valeur(tr.cells[i])).find((x) => !x.vide);
  return v && v.n !== undefined ? -1 : 1;
}

// La barre au-dessus de la liste : « Filtrer » (plus de 15 lignes) et « Trier » (téléphone).
function outils(table, etat, nombre, triable, titres, redessiner) {
  const place = table.closest('.table') || table;
  let barre = place.previousElementSibling;
  if (!barre || !barre.classList.contains('liste-outils')) {
    barre = h('div', { class: 'liste-outils' });
    place.before(barre);
  }
  const avecFiltre = nombre > FILTRE_DES || !!etat.q;
  const avecTri = triable && nombre > 5;
  barre.hidden = !avecFiltre && !avecTri;
  if (barre.hidden) { barre.replaceChildren(); return; }
  // Le champ garde le focus pendant la frappe : on ne le recrée pas.
  let champ = barre.querySelector('input.liste-filtre');
  if (avecFiltre && !champ) {
    champ = h('input', { type: 'search', class: 'liste-filtre', placeholder: 'Filtrer la liste', 'aria-label': 'Filtrer la liste', autocomplete: 'off', enterkeyhint: 'search' });
    champ.addEventListener('input', () => { etat.q = champ.value; etat.n = PAR_PAGE; redessiner(); });
  }
  if (champ) { champ.hidden = !avecFiltre; if (champ.value !== etat.q && document.activeElement !== champ) champ.value = etat.q; }
  // Le choix « Trier » est habillé au style Papote (listes.js pose son bouton à côté) : il vit dans sa propre boîte.
  let boite = barre.querySelector('.liste-tri-place');
  if (avecTri) {
    if (!boite) boite = h('div', { class: 'liste-tri-place' });
    const options = [['', 'Trier : ordre normal']];
    titres.forEach((th, i) => {
      const nom = th.textContent.trim();
      if (!nom) return;
      options.push([`${i}:1`, `${nom} ↑`], [`${i}:-1`, `${nom} ↓`]);
    });
    const voulu = etat.col === null ? '' : `${etat.col}:${etat.sens}`;
    const signature = options.map((o) => o.join('=')).join('|');
    let choix = boite.querySelector('select.liste-tri');
    if (!choix || choix.dataset.signature !== signature) {
      choix = h('select', { class: 'liste-tri', 'aria-label': 'Trier la liste' }, ...options.map(([v, t]) => h('option', { value: v }, t)));
      choix.dataset.signature = signature;
      choix.addEventListener('change', () => {
        if (!choix.value) etat.col = null; else { const [c, sens] = choix.value.split(':'); etat.col = Number(c); etat.sens = Number(sens); }
        etat.n = PAR_PAGE;
        redessiner();
      });
      boite.replaceChildren(choix);
    }
    if (choix.value !== voulu) { choix.value = voulu; choix.dispatchEvent(new Event('input')); }
  } else boite = null;
  const enfants = [avecFiltre ? champ : null, boite].filter(Boolean);
  if (barre.children.length !== enfants.length || enfants.some((e, i) => barre.children[i] !== e)) barre.replaceChildren(...enfants);
  barre.classList.toggle('tri-seul', !avecFiltre);
}

function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el[k] = v;
    else if (k === 'class') el.className = v;
    else if (k === 'colSpan') el.colSpan = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
