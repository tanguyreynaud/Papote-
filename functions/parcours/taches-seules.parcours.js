// Les tâches qui tournent toutes seules (relecture du 25/12) : retard réglé après l'arrêt automatique pour impayé, et
// tâches lancées deux fois au même instant.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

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
  for (let j = 0; j < 38; j += 1) { s.avancer(1); for (const t of ['finDeGrace', 'restitutions']) await deuxFois(t); }
  assert.ok(abo(f.id).cancel_at, 'arrêt automatique demandé');
  return f;
}
const finir = async (id) => {
  s.avancer((abo(id).cancel_at * 1000 - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
};

test('retard réglé après l\'arrêt pour impayé : la famille reprend, l\'arrêt annoncé tient, aucun nouveau mois prélevé', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Paul');
  assert.deepStrictEqual(sujets(qui.email).filter((x) => /en pause/.test(x)), ['Papote est en pause'], 'un seul e-mail, tâche lancée deux fois');
  s.stripe.banqueAccepteEnRetard(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  const avant = encaisse();
  await finir(id);
  assert.deepStrictEqual(encaisse(), avant, '« Aucun nouveau mois ne sera prélevé »');
  assert.strictEqual((await commande(id)).dernierMois.statut, 'aucun');
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');

  // Rappel de retour, 7 jours avant la date limite : un seul, même si la tâche tourne deux fois au même instant.
  s.boite.length = 0;
  for (let j = 0; j < 26; j += 1) { s.avancer(1); await deuxFois('restitutions'); }
  assert.deepStrictEqual(sujets(qui.email).filter((x) => /Pensez à nous rendre/.test(x)).length, 1);
});

test('retard réglé puis abonnement repris par Papote : un arrêt demandé plus tard prélève le dernier mois comme d\'habitude', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Lucie');
  s.stripe.banqueAccepteEnRetard(id);
  await s.calme();
  await s.appeler('annulerResiliation', { fid, commande: id }, a.TANGUY);
  await s.calme();
  assert.ok(!abo(id).metadata.arretImpaye);
  await s.appeler('resilierAbonnement', { fid }, qui);
  await finir(id);
  assert.strictEqual((await commande(id)).dernierMois.statut, 'fait');
});
