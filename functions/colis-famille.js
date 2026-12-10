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

// 3e passe « états de transition » (10/12) : ce que la famille doit savoir pendant la fin ou le remplacement, pour que
// l'accueil de l'appli ne dise plus en rouge « La tablette ne répond plus… demandez à Mamie de la brancher » quand la
// tablette est rangée dans son carton de retour, après un décès, ou déclarée en panne. Recopié sur families/{fid}.fin :
//   deces    décès déclaré (commande motif « deces »), abonnement pas repris
//   retour   tablette à nous renvoyer (restitution « attendue »)
//   panne    tablette déclarée en panne, Papote attend son retour pour envoyer la nouvelle (remplacement
//            « attente-retour »)
//   hospitalisation  pause hospitalisation notée par Papote (commande pause.jusqua) ; jusqua en ms : l'appli ne la
//            prend en compte que tant que la date n'est pas passée (4e passe, 10/12 : l'accueil disait « Aucun signe de
//            Mamie depuis 5 jours. Un petit appel ? » ou « demandez à Mamie de la brancher » pendant qu'elle était à
//            l'hôpital ; les alertes du serveur, elles, étaient déjà coupées par alertes.famillesEnPause).
//   null     rien de tout cela (abonnement repris, retour annulé, remplacement fait)
// Mêmes règles que alertes.finEnCours (les alertes de tablette sont coupées dans ces cas-là).
function etatFin(c) {
  if (!c || !c.fid || c.reprise) return null;
  const retour = c.restitution && c.restitution.statut;
  if (retour === 'annulee') return null;
  if (c.motif === 'deces') return { etat: 'deces' };
  if (retour === 'attendue') return { etat: 'retour' };
  if (c.remplacement && c.remplacement.statut === 'attente-retour') return { etat: 'panne' };
  const p = c.pause;
  const jusqua = p && (p.motif || 'hospitalisation') === 'hospitalisation' && enMillis(p.jusqua);
  if (jusqua) return { etat: 'hospitalisation', jusqua };
  return null;
}

const enMillis = (v) => (v == null ? null : typeof v.toMillis === 'function' ? v.toMillis()
  : v instanceof Date ? v.getTime() : Number.isFinite(Number(v)) ? Number(v) : null);

const pareil = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

// Commande modifiée : la famille reçoit la nouvelle étape, seulement si elle a changé (une écriture au plus).
// champAbsent : FieldValue.delete().
async function recopier(db, avant, apres, champAbsent) {
  if (!apres || !apres.fid) return false;
  const memeFamille = (avant && avant.fid) === apres.fid;
  const champs = {};
  const etape = etapeColis(apres);
  if (!pareil(etapeColis(avant), etape) || !memeFamille) champs.colis = etape || champAbsent;
  const fin = etatFin(apres);
  // Famille d'avant (pas de champ) : on n'écrit « rien » que si quelque chose était dit avant.
  if (!pareil(etatFin(avant), fin) || (!memeFamille && fin)) champs.fin = fin || champAbsent;
  if (!Object.keys(champs).length) return false;
  const famille = db.doc(`families/${apres.fid}`);
  if (!(await famille.get()).exists) return false;
  await famille.update(champs);
  return true;
}

module.exports = { etapeColis, etatFin, recopier };
