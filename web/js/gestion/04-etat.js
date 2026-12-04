// gestion.js, chapitre 4 : État
import { faitEnGras } from '../dialogue.js';
import { messageErreur } from '../gestion-api.js';
import { $ } from './00-debut.js';
import { h } from './01-mise-en-forme.js';
import { majAttente } from './liens.js';
import { donnees, stripe, fixerChargementRate } from './etat.js';

// ---------- État ----------

const DEBUT_PAPOTE = new Date(2026, 0, 1).getTime();

// Une alerte : la première phrase en gras, la suite en noir, puis son bouton (épuration du 24/11).
function alerteEnGras(texte, bouton) {
  const p = h('p', { class: 'error' });
  faitEnGras(p, texte);
  if (bouton) p.append(' ', bouton);
  return p;
}

function erreur(e) {
  console.error(e);
  if (!donnees || !stripe) { fixerChargementRate(true); majAttente(); }
  faitEnGras($('erreur'), messageErreur(e));
  $('erreur').hidden = false;
}


export { DEBUT_PAPOTE, alerteEnGras, erreur };
