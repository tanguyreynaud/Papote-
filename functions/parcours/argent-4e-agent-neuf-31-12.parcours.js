// Argent relu par un 4e agent neuf (31/12), avec le Stripe imité. Les essais avec le vrai Stripe : argent-4e-agent.reel.js.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');
const { abo, encaisse, abonnee, famille } = require('./impaye-commun');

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

for (const oui of [true, false]) {
  test(`Service offert pendant qu'un mois est à la banque, qui ${oui ? 'accepte' : 'refuse'} : l'admin ne lit pas d'erreur, plus rien n'est dû`, async () => {
    const f = await abonnee(oui ? 'Offerte' : 'Offertenon');
    s.avancer(30);
    const pi = s.stripe.moisEnRoute(f.id);
    await s.calme();
    await s.appeler('gestionFamilleOfferte', { fid: f.fid, offerte: true, arreter: true }, a.TANGUY);
    await s.calme();
    assert.strictEqual((await famille(f.fid)).abonnement.statut, 'offert');
    assert.strictEqual(abo(f.id).status, 'canceled');
    s.boite.length = 0;
    s.stripe.banqueRepond(pi, oui);
    await s.calme();
    assert.strictEqual(s.stripe.etat.factures.get(s.stripe.etat.paiements.get(pi).invoice).status, oui ? 'paid' : 'void');
    assert.strictEqual((await famille(f.fid)).abonnement.statut, 'offert');
    assert.deepStrictEqual(s.boite.filter((m) => m.a === f.qui.email).map((m) => m.sujet), []);
  });
}
