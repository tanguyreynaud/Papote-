// Famille abonnée, refus de la banque, pause, arrêt automatique : partagé par taches-seules et regler.
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');

const famille = (fid) => s.lire(`families/${fid}`);
const abo = (id) => s.stripe.etat.abonnements.get(id);
const encaisse = () => [...s.stripe.etat.paiements.values()].filter((p) => p.status === 'succeeded').map((p) => p.amount);
const sujets = (email) => s.boite.filter((m) => m.a === email).map((m) => m.sujet);
const deuxFois = async (t) => { await Promise.all([s.tache(t), s.tache(t)]); await s.calme(); };

async function abonnee(prenom) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.seule@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(qui, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { qui, id, fid };
}
// Refus de la banque, pause à 7 jours, arrêt automatique 30 jours après.
async function arreteePourImpaye(prenom) {
  const f = await abonnee(prenom);
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(f.id);
  await s.calme();
  s.boite.length = 0;
  for (let j = 0; j < 38; j += 1) {
    s.avancer(1);
    // Un mois plus tard, Stripe présente aussi le mois suivant : deux mois dus, le second sans les jours de pause.
    if (j === 30) { s.stripe.moisEnBrouillon(f.id, 'past_due'); await s.calme(); }
    for (const t of ['finDeGrace', 'restitutions']) await deuxFois(t);
  }
  assert.ok(abo(f.id).cancel_at, 'arrêt automatique demandé');
  return f;
}
const ouvertes = (id) => [...s.stripe.etat.factures.values()].filter((f) => f.subscription === id && f.status === 'open');
function toutRegler(id) {
  for (const f of ouvertes(id).slice(1)) s.stripe.payerFacture(f.id);
  s.stripe.banqueAccepteEnRetard(id);
}
const finir = async (id) => {
  s.avancer((abo(id).cancel_at * 1000 - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
};

const abonnement = async (fid) => (await famille(fid)).abonnement;
const CONTINUE = 'Merci, votre retard est réglé : Papote continue';

module.exports = { famille, abo, encaisse, sujets, deuxFois, abonnee, arreteePourImpaye, ouvertes, toutRegler, finir, abonnement, CONTINUE };
