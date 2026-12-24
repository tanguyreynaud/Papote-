// Mois de panne (Tanguy, 25/12 : « L'admin me le rappelle ») : le chat promet que le mois où la tablette est en panne n'est
// pas prélevé. Panne confirmée (tablette reçue chez Papote, réparée ou remplacée) : une ligne « À faire » propose de
// rembourser un mois ; Tanguy dit oui ou non, rien n'est remboursé tout seul.
//   commandes/{id}.moisPanne = { panneLe (ms, panne déclarée), statut : 'a-voir' | 'rembourse' | 'non', le, par? }

const regles = require('./abonnement');

// À noter quand la tablette en panne est reçue. c : commande avant l'écriture. → l'objet à écrire, ou null (offerte, sans
// abonnement, panne déjà vue, mois déjà remboursé à la main depuis le début de la panne).
function aNoter(c, id, maintenant) {
  if (!id.startsWith('sub_') || regles.materielOffert(c) || c.retractation) return null;
  const r = c.remplacement || {};
  const panneLe = regles.enMillis(r.demandeLe) || regles.enMillis(r.le) || maintenant;
  if (c.moisPanne && c.moisPanne.panneLe === panneLe) return null;
  if ((c.moisRembourses || []).some((m) => m.le >= panneLe && m.motif !== 'hospitalisation')) return null;
  return { panneLe, statut: 'a-voir', le: maintenant };
}

// Texte de la ligne « À faire », ou null. abonnement : { statut, essaiJusqua } de la famille. Pendant le premier mois rien
// n'est encore prélevé : la ligne attend le premier prélèvement.
function ligne(c, abonnement, maintenant) {
  if (!c.moisPanne || c.moisPanne.statut !== 'a-voir' || c.retractation || c.expedition === 'annulee') return null;
  const essai = abonnement && regles.enMillis(abonnement.essaiJusqua);
  if (essai && essai > maintenant) return null;
  return `Panne de tablette chez ${c.nom || c.email || 'un client'} : rembourser un mois ?`;
}

module.exports = { aNoter, ligne };
