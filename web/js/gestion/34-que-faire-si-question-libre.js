// gestion.js, chapitre 34 : « Que faire si… » : question libre à l'aide (fonction iaAdmin, functions/ia-admin.js)
import { appeler, messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { h } from './01-mise-en-forme.js';

// ---------- « Que faire si… » : question libre à l'aide (fonction iaAdmin, functions/ia-admin.js) ----------
// L'aide lit le guide et l'état des tablettes et répond par des étapes ; elle ne fait rien elle-même. Les liens de sa
// réponse ne s'ouvrent que s'ils mènent à un écran de l'admin (le serveur filtre déjà, la page revérifie).
// Sans elle (hors ligne, panne, plus de questions aujourd'hui) : une phrase calme, les 6 cas du guide restent là.
const AIDE_IA_CALME = 'L’aide ne répond pas pour le moment. Les 6 cas ci-dessous donnent les étapes.';
const AIDE_IA_HORS_LIGNE = 'Pas d’internet pour le moment : l’aide ne peut pas répondre. Les 6 cas ci-dessous marchent sans elle.';
const AIDE_IA_EXTERIEURS = ['https://dashboard.stripe.com', 'https://status.firebase.google.com'];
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
    rangee.append(h('a', { class: 'secondary small-btn', href: l.href, ...(exterieur ? { target: '_blank', rel: 'noopener' } : {}) }, exterieur ? `${l.libelle} ↗` : l.libelle));
  }
  return [p, rangee];
}

function afficherReponseAide(zone, r) {
  zone.replaceChildren();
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
  zone.append(h('p', { class: 'aide-ia-pied' }, 'Réponse de l’aide, à vérifier sur l’écran. Rien n’a été changé.'));
}

{
  const formulaire = $('aide-ia');
  const champ = $('aide-ia-question');
  const bouton = $('aide-ia-demander');
  const zone = $('aide-ia-reponse');
  let enCours = false; // deux touches rapides : une seule question part
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enCours) return;
    const question = champ.value.trim();
    if (question.length < 3) {
      zone.replaceChildren(h('p', { class: 'aide-ia-calme' }, 'Écrivez d’abord votre question, par exemple : « carte SIM sans données ».'));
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
    zone.replaceChildren(h('p', { class: 'aide-ia-calme' }, 'L’aide lit le guide et l’état des tablettes…'));
    try {
      afficherReponseAide(zone, await appeler('iaAdmin', { question }));
    } catch (err) {
      const code = (err && err.code) || '';
      afficherReponseAide(zone, { ok: false, reponse: code.endsWith('permission-denied') ? messageErreur(err) : AIDE_IA_CALME });
    } finally {
      enCours = false;
      bouton.disabled = false;
      bouton.textContent = 'Demander';
      bouton.removeAttribute('aria-label');
    }
  });
}

// Rien de brusque, 2e passe (03/12, balayage outils/galerie/fluide.js) : après un geste (filtre, onglet, bouton
// d'action), un bloc dont le contenu change (tableau filtré, fiche redessinée, étape suivante, liste) arrive en fondu
// au lieu de sauter. Seulement dans la seconde et demie qui suit un toucher ou une touche : une mise à jour qui arrive
// toute seule (données du serveur, heure qui avance) ne fait jamais clignoter la page. L'état ne change pas : seul le
// dessin est adouci, rien n'attend la fin du fondu. Un bloc redessiné pendant son fondu le reprend là où il en était.
{
  const ZONE = 'table, #a-faire, #orders, #shipped, [id$="-corps"], #dt-releves, #dt-infos, #familles-liste, #stats-tunnel, #kpi-mois, #alertes-accueil, .v-grille, #v-parcours, #v-ecrans, .pc-contenu, .pc-cases, #f-installer';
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
