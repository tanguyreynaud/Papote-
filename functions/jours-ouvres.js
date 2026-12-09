// Jours ouvrés en France (passe « dates et heures », Tanguy 09/12) : du lundi au vendredi, hors jours fériés légaux
// (1er janvier, lundi de Pâques, 1er mai, 8 mai, Ascension, lundi de Pentecôte, 14 juillet, 15 août, 1er novembre,
// 11 novembre, 25 décembre). Jours comptés à l'heure de Paris. Sans dépendance : testé par jours-ouvres.test.js.
'use strict';

// Dimanche de Pâques (calendrier grégorien, méthode de Meeus) : [mois 0-11, jour].
function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  return [mois - 1, ((h + l - 7 * m + 114) % 31) + 1];
}

// Jours fériés d'une année, « AAAA-MM-JJ ».
function feries(annee) {
  const [pm, pj] = paques(annee);
  const apresPaques = (n) => new Date(Date.UTC(annee, pm, pj + n)).toISOString().slice(0, 10);
  const fixe = (m, j) => `${annee}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
  return new Set([fixe(1, 1), apresPaques(1), fixe(5, 1), fixe(5, 8), apresPaques(39), apresPaques(50),
    fixe(7, 14), fixe(8, 15), fixe(11, 1), fixe(11, 11), fixe(12, 25)]);
}

// « AAAA-MM-JJ » à Paris.
const jourParis = (ms) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

function estOuvre(jour) {
  const d = new Date(`${jour}T12:00:00Z`);
  const semaine = d.getUTCDay();
  return semaine !== 0 && semaine !== 6 && !feries(d.getUTCFullYear()).has(jour);
}

// Instant ms + n jours ouvrés (même heure de la journée, à 1 h près les jours de changement d'heure) : on avance jour
// par jour de 24 h et on ne compte que les jours ouvrés.
function apresJoursOuvres(ms, n) {
  let t = ms;
  let reste = n;
  while (reste > 0) {
    t += 24 * 3600 * 1000;
    if (estOuvre(jourParis(t))) reste -= 1;
  }
  return t;
}

module.exports = { apresJoursOuvres, estOuvre, feries, paques };
