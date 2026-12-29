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
// Les fêtes passent avant le jour, et le soir aussi (oui de Tanguy, 29/12) : le réveillon se souhaite le soir.
function fete(jour, mois) {
  if (mois === 12 && (jour === 24 || jour === 25)) return 'Joyeux Noël';
  if (mois === 1 && jour <= 7) return 'Bonne année';
  return null;
}
function dateParis(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'numeric' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { semaine: p.weekday, jour: Number(p.day), mois: Number(p.month) };
}

function moment(minutes) {
  if (minutes < 11 * 60) return PHRASES.matin;
  if (minutes < 14 * 60) return PHRASES.midi;
  if (minutes < 18 * 60) return PHRASES.apresMidi;
  return PHRASES.soir;
}

export function messagesRapides(veille, maintenant = Date.now()) {
  const nuit = enVeilleParis(veille, maintenant);
  const minutes = minutesParis(maintenant);
  const phrases = nuit ? PHRASES.nuit : moment(minutes);
  // Avant minuit, un message de la nuit est lu le lendemain : c'est ce jour-là qui compte (12 h plus tard, même quand
  // l'heure change dans la nuit).
  const d = dateParis(nuit && minutes >= 12 * 60 ? maintenant + 12 * 3600_000 : maintenant);
  const soir = phrases === PHRASES.soir;
  const premiere = fete(d.jour, d.mois) || (soir ? null : JOURS[d.semaine]);
  // Le soir, « Bonne nuit » reste à côté de la fête.
  return premiere ? [premiere, phrases[soir ? 1 : 0], phrases[2], phrases[3]] : phrases;
}
