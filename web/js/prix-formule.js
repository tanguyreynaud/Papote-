// Prix du mois selon la formule de l'abonnement, écrit à un seul endroit (24/12/2026). « sim » : tout compris avec la
// carte SIM, 29,90 €. « wifi » : l'offre sur la box internet du proche, sans carte SIM, 19,90 € (mêmes montants que
// les tarifs Stripe papote_sim_incluse et papote_wifi_incluse, functions/abonnement.js et outils/stripe).
// Formule absente ou inconnue (commandes d'avant) : l'offre avec carte SIM.
export const PRIX_MOIS = { sim: '29,90 €', wifi: '19,90 €' };
export const prixDuMois = (formule) => PRIX_MOIS[formule] || PRIX_MOIS.sim;

/** Ligne de la carte « Abonnement » : « Tout compris, 29,90 € par mois » ou « Sur la box de la maison, 19,90 € par mois ». */
export function libelleFormule(formule) {
  return `${formule === 'wifi' ? 'Sur la box de la maison' : 'Tout compris'}, ${prixDuMois(formule)} par mois`;
}

/** Question de « Reprendre » : l'abonnement repart au prix de la formule qu'avait la famille. */
export function questionReprise(formule, rembourse = '') {
  return `Garder la tablette ? L'abonnement reprend à ${prixDuMois(formule)} par mois.\nRien d'autre à payer, rien à renvoyer.${rembourse}`;
}
