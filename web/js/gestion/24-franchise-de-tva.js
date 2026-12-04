// gestion.js, chapitre 24 : Franchise de TVA
import { $ } from './00-debut.js';
import { euros, h } from './01-mise-en-forme.js';
import { ENCAISSEMENTS } from './08-calculs.js';
import { lierFranchiseTva, lierAfficherTva } from './liens.js';
import { donnees, stripeAnnee } from './etat.js';

lierFranchiseTva(franchiseTva);
lierAfficherTva(afficherTva);

// ---------- Franchise de TVA ----------

// Chiffre d'affaires encaissé depuis le 1er janvier, projeté à fin décembre avec les abonnements en cours.
function franchiseTva() {
  if (!donnees || !stripeAnnee) return null;
  const seuil = donnees.reglages.seuilTva;
  let ca = 0;
  for (const m of stripeAnnee.mouvements) {
    if (ENCAISSEMENTS.includes(m.nature) || m.nature === 'remboursement' || m.nature === 'litige') ca += m.montant;
  }
  const mensuelTotal = stripeAnnee.abonnements.filter((a) => ['active', 'trialing', 'past_due'].includes(a.statut))
    .reduce((s, a) => s + a.mensuel, 0);
  const n = new Date();
  const moisRestants = 11 - n.getMonth() + (1 - n.getDate() / new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate());
  const projection = Math.round(ca + mensuelTotal * moisRestants);
  const part = seuil ? ca / seuil : 0;
  const alerte = !seuil ? null
    : ca >= seuil ? 'Seuil de franchise de TVA dépassé : à facturer avec TVA, voir le comptable'
      : projection >= seuil ? 'Le seuil de franchise de TVA sera dépassé avant la fin de l\'année à ce rythme'
        : part >= 0.8 ? `${Math.round(part * 100)} % du seuil de franchise de TVA atteint` : null;
  return { ca, seuil, part, projection, alerte };
}

function afficherTva(t) {
  if (!t) {
    $('tva').replaceChildren(h('p', { class: 'muted small' }, 'Lecture de Stripe…'));
    return;
  }
  const pct = Math.min(100, Math.round(t.part * 100));
  $('tva').replaceChildren(
    h('div', { class: `jauge${t.alerte ? ' ko' : ''}`, role: 'progressbar', 'aria-label': 'Part du seuil de TVA atteinte', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('span', { style: `width:${pct}%` })),
    h('p', { class: 'small' }, `${euros(t.ca)} encaissés depuis le 1er janvier, soit ${pct} % du seuil de ${euros(t.seuil)}. `,
      `À ce rythme : environ ${euros(t.projection)} fin décembre.`),
    ...(t.alerte ? [h('p', { class: 'small error' }, t.alerte)] : []),
    h('p', { class: 'small' }, 'Tant que vous restez sous le seuil, vos factures sont sans TVA (art. 293 B du CGI). Seuil réglable dans Réglages, Calculs.'),
  );
}

