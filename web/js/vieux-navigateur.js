// Vieux Chrome d'Android (passe « vieux téléphones », 10/12) : un téléphone jamais mis à jour garde un Chrome qui ne
// connaît ni :has() (avant la 105) ni color-mix() (avant la 111). Il jette alors les règles de famille.css qui s'en
// servent : la case choisie (Médicament, Une femme, les jours d'un rappel) ne se voyait plus, la barre « 0:00 » d'une
// vidéo restait sur chaque photo en grand, et les fonds teintés (badges, icônes, cercle de la photo) disparaissaient.
// Sur un navigateur récent, ce fichier ne fait rien.

const sait = (f) => { try { return !!f(); } catch (e) { return false; } };
const SANS_HAS = !sait(() => CSS.supports('selector(:has(a))'));
const SANS_MIX = !sait(() => CSS.supports('color', 'color-mix(in srgb, red 50%, blue)'));

// ---------- :has(input:checked) → classe .coche sur la case choisie (règles .coche dans famille.css) ----------

const CASES = '.choice label, .days label, .choice-deux label, .choice-ligne label';
function cocher() {
  for (const l of document.querySelectorAll(CASES)) l.classList.toggle('coche', !!l.querySelector('input:checked'));
}
if (SANS_HAS) {
  // Un choix fait au doigt, au clavier, ou par l'appli (fiche rouverte, valeur gardée) : relu juste après.
  for (const ev of ['change', 'click', 'input', 'reset']) document.addEventListener(ev, () => setTimeout(cocher, 0), true);
  // Les fenêtres et feuilles se remplissent par l'appli sans événement : un regard léger, quelques cases seulement.
  setInterval(cocher, 300);
}

// ---------- color-mix() → la couleur déjà calculée, posée à sa place dans la règle d'origine ----------

function couleur(texte, style) {
  let t = texte.trim();
  for (let i = 0; i < 5 && /^var\(/.test(t); i++) {
    const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)$/.exec(t);
    if (!m) return null;
    t = (style.getPropertyValue(m[1]) || m[2] || '').trim();
  }
  if (t === 'transparent') return [0, 0, 0, 0];
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
  if (m) {
    const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)).concat(1);
  }
  m = /^rgba?\(([^)]+)\)$/.exec(t);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return null;
}

// color-mix(in srgb, A p%, B) : moyenne des couleurs pondérée par leur opacité (comme le navigateur).
function melanger(expr, style) {
  const m = /^color-mix\(\s*in srgb\s*,\s*(.+?)\s+(\d+(?:\.\d+)?)%\s*,\s*(.+?)\s*\)$/.exec(expr);
  if (!m) return null;
  const a = couleur(m[1], style);
  const b = couleur(m[3], style);
  // var(--c) : couleur propre à chaque tuile ou notification, inconnue ici ; un gris léger tient sa place.
  if (!a || !b) return /var\(--c\)/.test(expr) ? 'rgba(128, 128, 128, .14)' : null;
  const p = Number(m[2]) / 100;
  const alpha = a[3] * p + b[3] * (1 - p);
  if (!alpha) return 'transparent';
  const c = [0, 1, 2].map((k) => Math.round((a[k] * a[3] * p + b[k] * b[3] * (1 - p)) / alpha));
  return `rgba(${c.join(', ')}, ${Math.round(alpha * 1000) / 1000})`;
}

function remplacerMelanges(valeur, style) {
  let sortie = valeur;
  for (let i = 0; i < 6; i++) {
    const debut = sortie.indexOf('color-mix(');
    if (debut < 0) return sortie;
    let prof = 0; let fin = debut;
    for (; fin < sortie.length; fin++) {
      if (sortie[fin] === '(') prof++;
      else if (sortie[fin] === ')' && --prof === 0) break;
    }
    const calcule = melanger(sortie.slice(debut, fin + 1), style);
    if (!calcule) return null;
    sortie = sortie.slice(0, debut) + calcule + sortie.slice(fin + 1);
  }
  return null;
}

// Les règles de la feuille qui ont un color-mix, dans l'ordre : { cle (contexte + sélecteur), decls: [[prop, valeur, important]] }.
// Le navigateur relit les sélecteurs à sa façon ([type=submit] devient [type="submit"]) : espaces et guillemets ôtés.
const sansEspaces = (s) => s.replace(/[\s"']+/g, '');
function lireFeuille(texte) {
  const regles = [];
  const parcourir = (s, contexte) => {
    let k = 0;
    while (k < s.length) {
      const ouvre = s.indexOf('{', k);
      if (ouvre < 0) break;
      let prof = 1; let j = ouvre + 1;
      while (j < s.length && prof) { if (s[j] === '{') prof++; else if (s[j] === '}') prof--; j++; }
      const tete = s.slice(k, ouvre).trim();
      const corps = s.slice(ouvre + 1, j - 1);
      if (tete.startsWith('@media') || tete.startsWith('@supports')) parcourir(corps, `${contexte}${sansEspaces(tete)}|`);
      else if (!tete.startsWith('@') && corps.includes('color-mix(')) {
        const decls = corps.split(/;(?![^(]*\))/).map((d) => {
          const i = d.indexOf(':');
          if (i < 0 || !d.includes('color-mix(')) return null;
          const v = d.slice(i + 1).trim();
          return [d.slice(0, i).trim(), v.replace(/\s*!important\s*$/, ''), /!important\s*$/.test(v)];
        }).filter(Boolean);
        regles.push({ cle: `${contexte}${sansEspaces(tete)}`, decls });
      }
      k = j;
    }
  };
  parcourir(texte.replace(/\/\*[\s\S]*?\*\//g, ''), '');
  return regles;
}

let regles = null;
function appliquerMelanges(feuille) {
  const style = getComputedStyle(document.documentElement);
  const parCle = new Map();
  for (const r of regles) {
    if (!parCle.has(r.cle)) parCle.set(r.cle, []);
    parCle.get(r.cle).push(r);
  }
  const vus = new Map();
  const parcourir = (liste, contexte) => {
    for (const r of liste) {
      if (r.cssRules && r.media) { parcourir(r.cssRules, `${contexte}${sansEspaces(`@media ${r.media.mediaText}`)}|`); continue; }
      if (r.cssRules && r.conditionText !== undefined) { parcourir(r.cssRules, `${contexte}${sansEspaces(`@supports ${r.conditionText}`)}|`); continue; }
      if (!r.selectorText || !r.style) continue;
      const cle = `${contexte}${sansEspaces(r.selectorText)}`;
      const candidates = parCle.get(cle);
      if (!candidates) continue;
      const n = vus.get(cle) || 0;
      vus.set(cle, n + 1);
      const source = candidates[n];
      if (!source) continue;
      for (const [prop, valeur, important] of source.decls) {
        const calcule = remplacerMelanges(valeur, style);
        if (calcule) r.style.setProperty(prop, calcule, important ? 'important' : '');
      }
    }
  };
  try { parcourir(feuille.cssRules, ''); } catch (e) { /* feuille illisible : on laisse */ }
}

async function melanges() {
  const lien = document.querySelector('link[rel="stylesheet"][href*="famille.css"]');
  if (!lien) return;
  let feuille = [...document.styleSheets].find((f) => f.ownerNode === lien);
  if (!feuille) {
    await new Promise((ok) => { lien.addEventListener('load', ok, { once: true }); setTimeout(ok, 15_000); });
    feuille = [...document.styleSheets].find((f) => f.ownerNode === lien);
  }
  if (!feuille) return;
  try {
    const rep = await fetch(lien.href, { cache: 'force-cache' });
    regles = lireFeuille(await rep.text());
  } catch (e) { return; }
  appliquerMelanges(feuille);
  // Thème changé (Réglages, ou téléphone qui passe en sombre) : les couleurs sont recalculées.
  new MutationObserver(() => appliquerMelanges(feuille)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => appliquerMelanges(feuille)); } catch (e) { /* très vieux */ }
}
if (SANS_MIX) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', melanges, { once: true });
  else melanges();
}

export { SANS_HAS, SANS_MIX, lireFeuille, remplacerMelanges };
