// Argent relu par un 4e agent neuf (31/12), avec le Stripe imité. Les essais avec le vrai Stripe : argent-4e-agent.reel.js.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { abo, encaisse } = require('./impaye-commun');

brancher();

test('Arrêtée par Papote pendant que le colis roule, puis reçue plus tôt que prévu : un seul mois prélevé, pas deux', async () => {
  const qui = await s.compte('Tot', 'tot.quatre@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: 'Tot Test' });
  await a.preparerEtEnvoyer(id, t);
  await s.calme();
  const { fid } = await commande(id);
  await s.appeler('resilierAbonnement', { ...(fid ? { fid } : {}), commande: id, par: 'papote' }, a.TANGUY);
  await s.calme();
  const arret = abo(id).cancel_at;
  assert.ok(arret, 'arrêt prévu');
  s.avancer(1);
  await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': new Date(Date.now()) });
  await s.calme();
  assert.ok(abo(id).trial_end >= arret, 'aucun mois prélevé avant la date d\'arrêt');
  s.avancer((arret * 1000 - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual(encaisse().filter((m) => m === 2990).length, 1);
});
