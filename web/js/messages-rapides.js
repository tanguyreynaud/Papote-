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
const jourParis = (ms) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short' }).format(new Date(ms));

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
  if (phrases === PHRASES.soir) return phrases;
  // Avant minuit, un message de la nuit est lu le lendemain : c'est ce jour-là qui compte (12 h plus tard, même quand
  // l'heure change dans la nuit).
  const jour = JOURS[jourParis(nuit && minutes >= 12 * 60 ? maintenant + 12 * 3600_000 : maintenant)];
  return jour ? [jour, phrases[0], phrases[2], phrases[3]] : phrases;
}
