// Les messages tout prêts de l'écran Messages suivent le moment de la journée (Tanguy, 29/12) : plus de « Bonne nuit »
// le matin. Toujours quatre, « Je pense à toi » toujours là. L'heure est celle de Paris, comme la tablette, même pour un
// proche à l'étranger. La nuit (réglage Nuit de la famille), l'écran de la tablette est éteint : un message envoyé
// n'est vu qu'au réveil, les phrases sont donc celles d'un message lu le matin (« bientôt » : « demain » serait faux).
import { enVeilleParis, minutesParis } from './silence.js';

const PHRASES = {
  matin: ['Bonne journée', 'Gros bisous', 'Je pense à toi', "Je t'appelle ce soir"],
  midi: ['Bon appétit', 'Bon après-midi', 'Je pense à toi', "Je t'appelle ce soir"],
  apresMidi: ['Bon après-midi', 'Gros bisous', 'Je pense à toi', "Je t'appelle ce soir"],
  soir: ['Bonne soirée', 'Bonne nuit', 'Je pense à toi', "Je t'appelle demain"],
  nuit: ['Bonne journée', 'Gros bisous', 'Je pense à toi', "Je t'appelle bientôt"],
};

// Le jour passe en premier (Tanguy, 29/12), sauf le soir : « Bon dimanche » à 20 h n'a plus de sens.
const JOURS = { Mon: 'Bonne semaine', Sat: 'Bon week-end', Sun: 'Bon dimanche' };
// Les fêtes passent avant le jour, et le soir aussi (Tanguy, 29/12) : le réveillon se souhaite le soir. Les fêtes de
// famille ne sont proposées que si le nom de la personne le dit en toutes lettres (« Mamie Emma », « Papi »), jamais
// devinées d'après un prénom. Pas de Toussaint.
function roles(nom) {
  const mots = ` ${String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  const grandMere = / (mamie|mamy|mami|meme|memere|grand mere) /.test(mots);
  const grandPere = / (papi|papy|pepe|pepere|grand pere) /.test(mots);
  return { grandMere, grandPere, mere: grandMere || mots.includes(' maman '), pere: grandPere || mots.includes(' papa ') };
}
const JOUR_MS = 86_400_000;
// Dimanche de Pâques (calcul de Meeus), en ms UTC à minuit.
function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return Date.UTC(annee, Math.floor(n / 31) - 1, (n % 31) + 1);
}
// Le n-ième dimanche du mois.
const dimanche = (annee, mois, n) => Date.UTC(annee, mois - 1, 1 + ((7 - new Date(Date.UTC(annee, mois - 1, 1)).getUTCDay()) % 7) + 7 * (n - 1));
// Dernier dimanche de mai, sauf si c'est la Pentecôte : premier dimanche de juin (la loi).
function feteDesMeres(annee) {
  const juin = dimanche(annee, 6, 1);
  return juin - 7 * JOUR_MS === paques(annee) + 49 * JOUR_MS ? juin : juin - 7 * JOUR_MS;
}
function fete({ annee, jour, mois }, nom) {
  if (mois === 12 && (jour === 24 || jour === 25)) return 'Joyeux Noël';
  if (mois === 1 && jour <= 7) return 'Bonne année';
  const t = Date.UTC(annee, mois - 1, jour);
  const p = paques(annee);
  if (t === p || t === p + JOUR_MS) return 'Joyeuses Pâques';
  const r = roles(nom);
  if (r.grandMere && t === dimanche(annee, 3, 1)) return 'Bonne fête des grands-mères';
  if (r.mere && t === feteDesMeres(annee)) return 'Bonne fête des mères';
  if (r.pere && t === dimanche(annee, 6, 3)) return 'Bonne fête des pères';
  if (r.grandPere && t === dimanche(annee, 10, 1)) return 'Bonne fête des grands-pères';
  return null;
}
// Un 29 février se fête le 28 les années sans 29 : même règle que l'agenda, la tablette et le serveur.
function estSonAnniversaire(n, { annee, jour, mois }) {
  if (!n || n.month !== mois) return false;
  const dernier = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  return Math.min(n.day, dernier) === jour;
}
function dateParis(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { semaine: p.weekday, annee: Number(p.year), jour: Number(p.day), mois: Number(p.month) };
}

function moment(minutes) {
  if (minutes < 11 * 60) return PHRASES.matin;
  if (minutes < 14 * 60) return PHRASES.midi;
  if (minutes < 18 * 60) return PHRASES.apresMidi;
  return PHRASES.soir;
}

// famille : la fiche de la famille (veille = réglage Nuit, name, naissance = { day, month } quand elle est donnée).
export function messagesRapides(famille, maintenant = Date.now()) {
  const { veille, name, naissance } = famille || {};
  const nuit = enVeilleParis(veille, maintenant);
  const minutes = minutesParis(maintenant);
  const phrases = nuit ? PHRASES.nuit : moment(minutes);
  // Avant minuit, un message de la nuit est lu le lendemain : c'est ce jour-là qui compte (12 h plus tard, même quand
  // l'heure change dans la nuit).
  const d = dateParis(nuit && minutes >= 12 * 60 ? maintenant + 12 * 3600_000 : maintenant);
  const soir = phrases === PHRASES.soir;
  const anniversaire = estSonAnniversaire(naissance, d) ? 'Joyeux anniversaire' : null;
  const feteDuJour = fete(d, name);
  const premiere = anniversaire || feteDuJour || (soir ? null : JOURS[d.semaine]);
  if (!premiere) return phrases;
  // En deuxième : la fête si c'est aussi son anniversaire ; sinon la phrase du moment (« Bonne nuit » le soir).
  const deuxieme = (anniversaire && feteDuJour) || phrases[soir ? 1 : 0];
  return [premiere, deuxieme, phrases[2], phrases[3]];
}
