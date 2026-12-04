// gestion.js, chapitre 22 : Impôt sur les sociétés
import { $ } from './00-debut.js';
import { euros, h, remplirTable } from './01-mise-en-forme.js';
import { totaux } from './08-calculs.js';
import { lierAfficherImpots } from './liens.js';
import { donnees, stripeAnnee } from './etat.js';

lierAfficherImpots(afficherImpots);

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
    remplirTable($('t-is'), [{ titre: 'Année en cours' }, { titre: 'Montant', n: 1 }], [], { vide: 'Lecture de Stripe…' });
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
  remplirTable($('t-is'), [{ titre: `Du 1er janvier ${n.getFullYear()} à aujourd'hui` }, { titre: 'Montant', n: 1 }], [
    ['Encaissé, remboursements déduits', euros(t.encaisse - t.rembourse)],
    ['Frais Stripe', euros(-t.frais)],
    ['Dépenses, hors achat de tablettes', euros(-autres)],
    ['Usure des tablettes (prix réparti sur 3 ans)', euros(-amorti)],
    [benefice < 0 ? 'Perte' : 'Bénéfice', signe(benefice)],
    [`Impôt sur les sociétés estimé (${String(taux).replace('.', ',')} %)`, euros(impot)],
  ], { total: ['Reste dans la société', signe(benefice - impot)] });
  $('is-note').textContent = benefice < 0
    ? 'Une perte ne coûte aucun impôt, et elle se déduit des bénéfices des années suivantes. Estimation, à confirmer au bilan.'
    : `${String(taux).replace('.', ',')} % jusqu'à ${euros(IS_PLAFOND_REDUIT)} de bénéfice par an, ${IS_TAUX_NORMAL} % au-delà. Aucune cotisation sur le chiffre d'affaires. `
      + 'Estimation, à confirmer au bilan. Taux réglable dans Réglages, Calculs.';
  $('is-echeances').replaceChildren(...[
    'Mi-mai : envoyer la liasse fiscale de l\'année passée et payer l\'impôt sur les sociétés.',
    'Avant le 30 juin : approuver les comptes (décision de l\'associé unique), puis les déposer au greffe dans le mois.',
    '15 décembre : cotisation foncière des entreprises (rien à payer l\'année de création).',
  ].map((x) => h('li', null, x)));
}

