// Mois de panne (Tanguy, 25/12 : « L'admin me le rappelle ») : le chat promet que le mois où la tablette est en panne n'est
// pas prélevé. Panne confirmée (tablette reçue chez Papote, réparée ou remplacée) : une ligne « À faire » propose de
// rembourser un mois ; Tanguy dit oui ou non, rien n'est remboursé tout seul.
//   commandes/{id}.moisPanne = { panneLe (ms, panne déclarée), statut : 'a-voir' | 'rembourse' | 'non', le, par?,
//     avant? : dates des pannes d'avant restées sans réponse (la ligne les compte, aucune ne se perd) }

const regles = require('./abonnement');

// Tablette remplacée sans étape « en attente » : la panne a commencé avant ; un mois rendu juste avant était pour elle.
const REMBOURSE_AVANT_MS = 7 * 24 * 3600e3;

// À noter quand la tablette en panne est reçue. c : commande avant l'écriture. → l'objet à écrire, ou null (offerte, sans
// abonnement, panne déjà vue, mois déjà remboursé à la main depuis le début de la panne).
function aNoter(c, id, maintenant) {
  if (!id.startsWith('sub_') || regles.materielOffert(c) || c.retractation) return null;
  const r = c.remplacement || {};
  const declaree = regles.enMillis(r.demandeLe) || regles.enMillis(r.le);
  const panneLe = declaree || maintenant;
  const m0 = c.moisPanne || null;
  if (m0 && m0.panneLe === panneLe) return null;
  // Depuis quand un mois rendu compte pour cette panne ; jamais celui qui a réglé la panne d'avant.
  const depuis = Math.max(declaree || maintenant - REMBOURSE_AVANT_MS, m0 && m0.statut !== 'a-voir' ? m0.le + 1 : 0);
  if ((c.moisRembourses || []).some((m) => m.le >= depuis && m.motif !== 'hospitalisation')) return null;
  const avant = m0 && m0.statut === 'a-voir' ? [...(m0.avant || []), m0.panneLe] : [];
  return { panneLe, statut: 'a-voir', le: maintenant, ...(avant.length ? { avant } : {}) };
}

// Texte de la ligne « À faire », ou null. abonnement : { statut, essaiJusqua } de la famille. Pendant le premier mois rien
// n'est encore prélevé : la ligne attend le premier prélèvement.
function ligne(c, abonnement, maintenant) {
  if (!c.moisPanne || c.moisPanne.statut !== 'a-voir' || c.retractation || c.expedition === 'annulee') return null;
  const essai = abonnement && regles.enMillis(abonnement.essaiJusqua);
  if (essai && essai > maintenant) return null;
  const n = 1 + (c.moisPanne.avant || []).length;
  return `${n > 1 ? `${n} pannes` : 'Panne'} de tablette chez ${c.nom || c.email || 'un client'} : rembourser un mois ?`;
}

module.exports = { aNoter, ligne };
