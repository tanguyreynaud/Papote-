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

// Offre sur la box (« wifi ») : pas de carte SIM dans la tablette, donc ni SMS ni appel téléphonique, et le code du Wi-Fi
// à entrer au premier allumage. Les phrases qui le disent autrement étaient fausses pour ces familles (24/12).
export const surBox = (abo) => abo?.formule === 'wifi';

/** Fin des phrases « La tablette est en route / arrivée » de l'accueil. */
export const gesteArrivee = (box) => (box ? 'branchez-la et entrez le code Wi-Fi de la box : elle retrouve la famille toute seule.'
  : 'branchez-la : elle retrouve la famille toute seule.');

/** Ce que fait le bouton SOS : dans « Les options », dans « Ordre d'appel et SOS » et dans l'Aide. */
export function textesSos(box) {
  return box ? {
    option: 'Fait sonner l\'appli Papote de toute la famille. Ce n\'est pas un service d\'urgence : 15 ou 112.',
    ordre: '« Appeler » suit cet ordre. Le SOS fait sonner l\'appli Papote de toute la famille en même temps, sans SMS : gardez les notifications autorisées.',
    aide: 'Toute la famille en même temps : l\'appli Papote sonne sur chaque téléphone, et le premier qui décroche a l\'appel. Il n\'y a ni SMS ni appel téléphonique : chacun garde l\'appli Papote avec les notifications autorisées. Si la box est en panne ou débranchée, le SOS ne peut pas partir. Ce n\'est pas un service d\'urgence : en cas d\'urgence, appelez le 15 ou le 112.',
  } : {
    option: 'Prévient par SMS les 5 premiers proches, puis les appelle. Ce n\'est pas un service d\'urgence : 15 ou 112.',
    ordre: '« Appeler » et le SOS suivent cet ordre. Le SOS envoie un SMS aux 5 premiers, puis les appelle un par un. Si aucun ne répond, l\'appli prévient toute la famille.',
    aide: 'La tablette envoie un SMS aux 5 premiers de l\'ordre d\'appel, puis les appelle un par un, jusqu\'à ce que l\'un d\'eux réponde. Les autres proches ne reçoivent ni SMS ni appel. Si aucun des 5 ne répond, l\'appli prévient toute la famille. Un responsable règle cet ordre dans Réglages, « La tablette », « Ordre d\'appel et SOS ». Ce n\'est pas un service d\'urgence : en cas d\'urgence, appelez le 15 ou le 112.',
  };
}
