// Relance des paniers abandonnés : UN SEUL e-mail, le lendemain soir à 19 h (heure de Paris), envoyé seulement si la
// personne a coché l'accord sur la page de commande et n'a pas payé depuis (Tanguy, 14/12 : « il faut relancer que le
// lendemain ». Du 15/10 au 14/12 : trois e-mails, une heure après, le lendemain soir et une semaine après).
// Stripe ne recueille l'accord e-mails qu'aux États-Unis : l'accord et l'e-mail sont donc pris sur
// commande.html, et les paniers sont notés dans paniers/{session} à l'ouverture du paiement.

const HEURE = 60 * 60 * 1000;
const JOUR = 24 * HEURE;
const HEURE_DU_SOIR = 19;
const RELANCES_MAX = 1;

// Instant (ms) de hh:00 à Paris, « jours » jours après la date (à Paris) de ms.
function soirParis(ms, jours, heure = HEURE_DU_SOIR) {
  const [a, m, j] = new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).split('-').map(Number);
  const essai = Date.UTC(a, m - 1, j + jours, heure);
  // Décalage de Paris à cet instant (1 h en hiver, 2 h en été).
  const vu = new Date(essai).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T') + 'Z';
  return essai - (Date.parse(vu) - essai);
}

function echeances(creeMs) {
  return [soirParis(creeMs, 1)];
}

// Numéro de la relance à envoyer maintenant (1, la seule), ou null. Une relance en retard au point
// que la suivante est déjà due est sautée : on n'envoie jamais deux e-mails d'affilée.
function relanceDue(creeMs, dejaEnvoyees, maintenant) {
  if (creeMs == null) return null;
  const t = echeances(creeMs);
  for (let k = (dejaEnvoyees || 0) + 1; k <= RELANCES_MAX; k++) {
    if (maintenant < t[k - 1]) return null;
    if (k === RELANCES_MAX || maintenant < t[k]) return k;
  }
  return null;
}

// Téléphone laissé sur « Être prévenu » du site (listeAttente), pour que Tanguy rappelle lui-même : pas de SMS.
// '06 12 34 56 78', '+33 6 12 34 56 78' → '0612345678' ; vide → null ; autre chose → false.
function portableFrancais(v) {
  if (v == null || (typeof v === 'string' && !v.trim())) return null;
  if (typeof v !== 'string') return false;
  const n = v.replace(/[\s.()-]/g, '').replace(/^(\+|00)33/, '0');
  return /^0[67]\d{8}$/.test(n) ? n : false;
}

module.exports = { portableFrancais, soirParis, echeances, relanceDue, RELANCES_MAX, JOUR };
