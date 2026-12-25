// Relevé du compte Shine de Papote Famille rapproché des dépenses (Tanguy, 15/12 et 25/12 : « prélèvement sans facture
// → À faire »). Shine n'ouvre son API qu'aux prestataires agréés : Tanguy exporte le relevé (CSV) depuis son
// application Shine et le glisse dans Compta > Dépenses. Chaque débit doit avoir sa dépense (même montant, à quelques
// jours près) ; sinon il devient une ligne « Prélèvement sans facture » de l'À faire, jusqu'à ce que la facture
// arrive ou que Tanguy le marque « Pas une dépense » (virement vers son compte, remboursement de frais…).
'use strict';

const crypto = require('crypto');

// Une facture peut être datée quelques jours avant ou après le prélèvement (commande, puis débit à l'expédition).
const JOURS_ECART = 10;
const JOURS_PROCHES = 3;
// Un débit récent peut encore attendre sa facture (même délai que les factures à télécharger).
const JOURS_ATTENTE = 7;

const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Une ligne CSV, guillemets compris (« "Amazon, Inc." » reste un seul champ).
function champs(ligne, sep) {
  const out = [];
  let cur = '';
  let entre = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (entre) {
      if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') entre = false; else cur += c;
    } else if (c === '"') entre = true;
    else if (c === sep) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

// « 1 234,56 », « -45.20 », « 45,20 € » → centimes ; null si ce n'est pas un montant.
// « -14,39 EUR », « 1.234 » (mille) et « 1,234.56 » (anglais) compris (relecture admin-8, point 3).
function centimes(v) {
  let s = String(v == null ? '' : v).replace(/−/g, '-').replace(/[\s\u00a0\u202f€$£]/g, '').replace(/(EUR|USD|GBP)$/i, '').replace(/^\+/, '');
  if (!s) return null;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  else s = s.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// « 25/12/2026 », « 2026-12-25 », « 25/12/2026 14:03 » → minuit, heure de Paris approchée (midi UTC, sans décalage de jour).
function dateDe(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  // Jour/mois ; mois/jour seulement quand le 2e nombre ne peut pas être un mois (« 12/25/2026 »).
  if (m && +m[2] > 12 && +m[1] <= 12) return Date.UTC(+m[3], +m[1] - 1, +m[2], 12);
  if (m && +m[2] >= 1 && +m[2] <= 12) return Date.UTC(+m[3], +m[2] - 1, +m[1], 12);
  if (m) return null;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], 12);
  return null;
}

// Les noms de colonnes changent d'un export à l'autre : on les reconnaît par leurs mots.
const COLONNES = {
  date: /^(date( (de l'operation|d'operation|operation|de valeur|valeur|comptable))?|operation date|value date)$/,
  libelle: /(libelle|description|label|intitule|contrepartie|beneficiaire|counterparty|nom|marchand|merchant)/,
  montant: /^(montant|amount|montant \(eur\)|montant eur|valeur)$/,
  debit: /^(debit|debit \(eur\)|debit eur|sortie)$/,
  credit: /^(credit|credit \(eur\)|credit eur|entree)$/,
  sens: /^(type|sens|nature|debit\/credit|type d'operation)$/,
};

// Texte d'un export CSV → { operations: [{ date, libelle, montant }], illisibles } (montant en centimes, négatif =
// débit ; illisibles : lignes avec quelque chose dedans mais sans date ou montant lisibles, jamais sautées en silence).
// Lève une erreur claire si le fichier n'a pas l'air d'un relevé.
function lireReleveDetail(texte) {
  const lignes = String(texte || '').replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lignes.length) throw new Error('Le fichier est vide.');
  const sep = [';', ',', '\t'].map((s) => [s, champs(lignes[0], s).length]).sort((a, b) => b[1] - a[1])[0][0];
  // L'en-tête : la première ligne (parmi les 10 premières) qui nomme une date et un montant.
  let tete = -1;
  let idx = null;
  for (let i = 0; i < Math.min(10, lignes.length) && tete < 0; i++) {
    const noms = champs(lignes[i], sep).map(sansAccents);
    const trouve = (re) => noms.findIndex((n) => re.test(n));
    const c = { date: trouve(COLONNES.date), libelle: trouve(COLONNES.libelle), montant: trouve(COLONNES.montant), debit: trouve(COLONNES.debit), credit: trouve(COLONNES.credit), sens: trouve(COLONNES.sens) };
    if (c.date >= 0 && (c.montant >= 0 || c.debit >= 0)) { tete = i; idx = c; }
  }
  if (tete < 0) throw new Error('Ce fichier ne ressemble pas à un relevé : il faut les colonnes Date et Montant (export CSV de Shine).');
  // Aucun montant signé dans tout le fichier : les sorties ne se distinguent que par la colonne Type.
  const sansSigne = idx.montant >= 0 && !lignes.slice(tete + 1).some((l) => /^\s*[-−]/.test(String(champs(l, sep)[idx.montant] || '')));
  const out = [];
  let illisibles = 0;
  for (const l of lignes.slice(tete + 1)) {
    const v = champs(l, sep);
    if (!v.some((x) => x)) continue;
    const date = dateDe(v[idx.date]);
    let montant = idx.montant >= 0 ? centimes(v[idx.montant]) : null;
    if (montant == null && idx.debit >= 0) {
      const d = centimes(v[idx.debit]);
      const c = idx.credit >= 0 ? centimes(v[idx.credit]) : null;
      if (d) montant = -Math.abs(d); else if (c) montant = Math.abs(c);
      else if (d === 0 || c === 0) montant = 0;
    }
    // Montant écrit SANS signe : la colonne « Type » donne le sens (« Débit » / « Crédit »), sinon la ligne est illisible
    // (jamais un crédit par défaut, qui cacherait un prélèvement). Un montant signé garde son signe, quel que soit le
    // type (« -300 ; Remboursement de crédit » reste une sortie) (revérification admin-8, R1).
    const brut = idx.montant >= 0 ? String(v[idx.montant] || '').trim() : '';
    if (montant && idx.montant >= 0 && !/^[-+−]/.test(brut)) {
      const sens = idx.sens >= 0 ? sansAccents(v[idx.sens]) : '';
      if (/^(debit|d|sortie|prelevement)$/.test(sens)) montant = -Math.abs(montant);
      else if (/^(credit|c|entree)$/.test(sens)) montant = Math.abs(montant);
      else if (sansSigne) montant = null;
    }
    if (montant === 0 && date != null) continue;
    if (date == null || montant == null) { illisibles += 1; continue; }
    const libelle = (idx.libelle >= 0 ? v[idx.libelle] : '') || 'Opération';
    out.push({ date, libelle: libelle.slice(0, 200), montant });
  }
  if (!out.length && sansSigne && illisibles) throw new Error('Ce relevé ne dit pas quels montants sont des sorties : exportez-le avec les montants signés (« - » pour une sortie) ou avec les colonnes Débit et Crédit.');
  if (!out.length) throw new Error('Aucune opération lue dans ce fichier.');
  return { operations: out, illisibles };
}
const lireReleve = (texte) => lireReleveDetail(texte).operations;

// Identifiant stable : la même opération importée deux fois (relevés qui se chevauchent) n'est gardée qu'une fois ;
// deux opérations identiques le même jour restent deux (n° d'ordre).
function identifiants(lignes) {
  const vus = new Map();
  return lignes.map((l) => {
    const base = `${new Date(l.date).toISOString().slice(0, 10)}|${l.montant}|${sansAccents(l.libelle)}`;
    const n = (vus.get(base) || 0) + 1;
    vus.set(base, n);
    return { ...l, id: crypto.createHash('sha1').update(`${base}|${n}`).digest('hex').slice(0, 24) };
  });
}

// Mots des libellés bancaires qui ne disent rien du vendeur.
const MOTS_VIDES = new Set(['prlv', 'sepa', 'carte', 'paiement', 'achat', 'facture', 'vir', 'virement', 'sas', 'sasu', 'sarl', 'eurl',
  'ltd', 'inc', 'gmbh', 'europe', 'france', 'payments', 'abonnement', 'commande', 'les', 'des', 'and', 'the', 'com', 'www']);
// Le nom du vendeur se retrouve-t-il, en mot entier, dans le libellé bancaire (« PRLV SEPA OVH SAS ») ?
// « Free » ne prend pas « FREENOW » (relecture admin-8, point 4).
function memeVendeur(libelle, d) {
  const lib = ` ${sansAccents(libelle).replace(/[^a-z0-9]+/g, ' ')} `;
  const n = sansAccents(d.fournisseur || '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((x) => x.length >= 3 && !MOTS_VIDES.has(x));
  return n.some((mot) => lib.includes(` ${mot} `));
}

// Débits sans dépense. Une dépense ne justifie qu'un débit : même montant (au centime) à JOURS_ECART jours près, ou
// même vendeur et montant à 3 % près (facture en dollars convertie par la banque). Les plus proches d'abord.
function sansFacture(operations, depenses, maintenant = Date.now()) {
  const libres = new Set((depenses || []).filter((d) => Number.isFinite(d.montant) && d.montant > 0 && d.date).map((d) => d.id));
  const parId = new Map((depenses || []).map((d) => [d.id, d]));
  const debits = (operations || []).filter((o) => o.montant < 0 && !o.ignoree).sort((a, b) => a.date - b.date);
  const reste = [];
  for (const o of debits) {
    const m = -o.montant;
    let meilleur = null;
    for (const id of libres) {
      const d = parId.get(id);
      const ecart = Math.abs(d.date - o.date);
      if (ecart > JOURS_ECART * 864e5) continue;
      // Même montant : même vendeur à 10 jours près, ou n'importe quel vendeur à 3 jours près (libellé de carte
      // illisible, « CB AMZN MKTP ») ; montant à 3 % (dollars) : même vendeur seulement. Un débit Netflix de 19,99 € n'est
      // plus caché par une dépense Sosh de 19,99 € deux semaines avant (relecture admin-8, point 4).
      const vendeur = memeVendeur(o.libelle, d);
      const exact = Math.abs(d.montant - m) <= 1 && (vendeur || ecart <= JOURS_PROCHES * 864e5);
      const proche = Math.abs(d.montant - m) <= Math.max(1, Math.round(m * 0.03)) && vendeur;
      if (!exact && !proche) continue;
      const score = (exact && vendeur ? 0 : exact ? 1e12 : 2e12) + ecart;
      if (!meilleur || score < meilleur.score) meilleur = { id, score };
    }
    if (meilleur) libres.delete(meilleur.id);
    else if (maintenant - o.date > JOURS_ATTENTE * 864e5) reste.push(o);
  }
  return reste;
}

module.exports = { lireReleve, lireReleveDetail, identifiants, sansFacture, memeVendeur, JOURS_ECART, JOURS_ATTENTE };
