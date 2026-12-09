// Où en est le colis, recopié sur la famille préparée à la commande (families/{fid}.colis) pour l'appli des proches.
//
// Passe « états de transition » (09/12) : tant que la tablette n'était pas entrée dans la famille, l'accueil de
// l'appli disait « La tablette est en route », même quand elle n'était pas encore partie (commande à préparer,
// premier prélèvement SEPA pas encore confirmé) ou déjà retirée au point relais. L'appli ne lit pas les commandes :
// le serveur recopie ici la seule chose utile, l'étape, et le lien de suivi du colis.
//
//   paiement      commande enregistrée, la banque n'a pas encore confirmé le premier prélèvement SEPA
//   preparation   payée, tablette pas encore partie
//   en-route      colis déposé (suivi : lien de suivi Mondial Relay, s'il y a un numéro)
//   arrivee       colis retiré au point relais, ou tablette remise en main propre
//   annulee       commande annulée avant que la tablette entre dans la famille (annulation avant l'envoi, prélèvement
//                 SEPA refusé par la banque) : aucune tablette ne viendra. 2e passe du 09/12 : l'appli gardait
//                 « La tablette est en route. À son arrivée, branchez-la » sous « L'abonnement est arrêté ».
//   null          rien à dire : tablette déjà dans la famille, famille pas préparée à la commande
'use strict';

const livraison = require('./livraison');

// Sans dépendance (colis-famille.test.js). c : la commande.
function etapeColis(c) {
  if (!c || !c.fid || !c.famillePreparee || c.tabletteRelieeLe) return null;
  if (c.expedition === 'annulee') return { etape: 'annulee' };
  if (c.expedition === 'paiement-en-attente') return { etape: 'paiement' };
  if (c.expedition === 'a-preparer') return { etape: 'preparation' };
  if (c.expedition !== 'envoyee') return null;
  if (c.remise === 'main-propre' || (c.preparation && c.preparation.recuLe)) return { etape: 'arrivee' };
  const suivi = typeof c.suivi === 'string' && c.suivi.trim() ? livraison.lienSuivi(c.suivi, c.livraison && c.livraison.cp) : null;
  return suivi ? { etape: 'en-route', suivi } : { etape: 'en-route' };
}

const pareil = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

// Commande modifiée : la famille reçoit la nouvelle étape, seulement si elle a changé (une écriture au plus).
// champAbsent : FieldValue.delete().
async function recopier(db, avant, apres, champAbsent) {
  const etape = etapeColis(apres);
  if (pareil(etapeColis(avant), etape) && (avant && avant.fid) === (apres && apres.fid)) return false;
  if (!apres || !apres.fid) return false;
  const famille = db.doc(`families/${apres.fid}`);
  if (!(await famille.get()).exists) return false;
  await famille.update({ colis: etape || champAbsent });
  return true;
}

module.exports = { etapeColis, recopier };
