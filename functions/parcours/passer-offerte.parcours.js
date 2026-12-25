// « Offrir le service » à une famille qui paie (répétition du passage au vrai Stripe, 25/12) : l'abonnement s'arrête sans
// dernier mois, la tablette reste, rien n'est redemandé. Et un abonnement que Stripe ne connaît plus se voit dans l'admin.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);
const encaisse = () => [...s.stripe.etat.paiements.values()].filter((p) => p.status === 'succeeded').map((p) => p.amount);
const abo = (id) => s.stripe.etat.abonnements.get(id);
const offrir = (fid, plus = {}) => s.appeler('gestionFamilleOfferte', { fid, offerte: true, arreter: true, ...plus }, a.TANGUY);
const stockDe = async (id) => (await s.db.collection('stock').where('commande', '==', id).get()).docs.map((d) => d.data());

async function abonnee(prenom) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.offrir@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(qui, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  s.boite.length = 0;
  return { qui, id, fid };
}
async function jours(n) {
  for (let j = 0; j < n; j += 1) {
    s.avancer(1);
    for (const t of ['finDeGrace', 'restitutions', 'gestionAutomatique']) await s.tache(t);
  }
  await s.calme();
}
const verifierOfferte = async (fid, id) => {
  const [f, c] = [await famille(fid), await commande(id)];
  assert.strictEqual(f.abonnement.statut, 'offert');
  assert.deepStrictEqual([f.abonnement.finPeriode, f.abonnement.resiliationLe, f.abonnement.graceJusqua], [undefined, undefined, undefined]);
  assert.strictEqual(f.fin == null, true, 'aucune fin de contrat affichée à la famille');
  assert.deepStrictEqual([c.offerte, c.dernierMois, c.expedition], [true, undefined, 'envoyee']);
  assert.strictEqual((await stockDe(id))[0].etat, 'chez-client');
  return c;
};

test('famille qui paie : offerte, abonnement arrêté, ni dernier mois, ni retour, ni e-mail, même 45 jours après', async () => {
  const { id, fid } = await abonnee('Emma');
  const avant = encaisse();
  await assert.rejects(s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY), /abonnement payant en cours/);
  assert.strictEqual(abo(id).status, 'active');
  await offrir(fid);
  await offrir(fid); // double appui
  await s.calme();
  assert.strictEqual(abo(id).status, 'canceled');
  assert.strictEqual((await verifierOfferte(fid, id)).restitution, undefined);
  await jours(45);
  assert.strictEqual((await verifierOfferte(fid, id)).restitution, undefined);
  assert.deepStrictEqual(encaisse(), avant, 'rien prélevé de plus');
  assert.deepStrictEqual(s.boite.filter((m) => m.a === 'emma.offrir@exemple.fr'), []);
  assert.deepStrictEqual(s.boite.filter((m) => /résilié/.test(m.sujet)), []);
  assert.deepStrictEqual((await s.lire('gestion/automatique')).rapprochement.filter((l) => l.commande === id), []);

  // Plus offerte ensuite : la commande se clôt comme une commande offerte, rien n'est prélevé.
  await s.appeler('gestionFamilleOfferte', { fid, offerte: false, recupere: true }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(id)).restitution.statut, 'rendue');
  assert.strictEqual((await famille(fid)).abonnement.statut, 'aucun');
  assert.deepStrictEqual(encaisse(), avant);
});

test('Stripe refuse l\'arrêt : rien ne change, et une vraie résiliation prélève toujours le dernier mois', async () => {
  const { id, fid } = await abonnee('Rose');
  const { cancel } = s.stripe.api.subscriptions;
  s.stripe.api.subscriptions.cancel = async () => { throw new Error('Stripe en panne'); };
  try {
    await assert.rejects(offrir(fid), /Stripe a refusé/);
  } finally {
    s.stripe.api.subscriptions.cancel = cancel;
  }
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  assert.ok(!(await commande(id)).offerte);
  assert.ok(!abo(id).metadata.annulation, 'marque retirée');
  await s.stripe.api.subscriptions.cancel(id);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.dernierMois.statut, 'fait');
  assert.strictEqual(c.restitution.statut, 'attendue');

  // Arrêtée d'abord dans Stripe, offerte ensuite : la tablette n'est plus réclamée.
  s.boite.length = 0;
  await offrir(fid);
  assert.deepStrictEqual([(await commande(id)).offerte, (await commande(id)).restitution.statut], [true, 'annulee']);
  const avant = encaisse();
  await jours(45);
  assert.deepStrictEqual(encaisse(), avant);
  assert.deepStrictEqual(s.boite.filter((m) => m.a === 'rose.offrir@exemple.fr'), []);
});

test('message de Stripe arrivé avant notre écriture : la famille finit offerte quand même', async () => {
  const { id, fid } = await abonnee('Line');
  await s.stripe.api.subscriptions.update(id, { metadata: { ...abo(id).metadata, annulation: 'offerte' } });
  await s.stripe.api.subscriptions.cancel(id);
  await s.calme();
  assert.strictEqual((await verifierOfferte(fid, id)).restitution, undefined);
});

test('famille en retard de paiement : la facture pas payée est annulée, plus aucun rappel', async () => {
  const { id, fid } = await abonnee('Zoe');
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'impaye');
  s.boite.length = 0;
  await offrir(fid);
  await s.calme();
  await verifierOfferte(fid, id);
  assert.deepStrictEqual([...s.stripe.etat.factures.values()].filter((f) => f.subscription === id && f.status === 'open'), []);
  await jours(30);
  assert.strictEqual((await commande(id)).dette, undefined);
  assert.deepStrictEqual(s.boite.filter((m) => m.a === 'zoe.offrir@exemple.fr'), []);
});

test('commande offerte créée après l\'arrêt, tablette déjà installée : l\'ancien retour est annulé, la tablette suit', async () => {
  const { id, fid } = await abonnee('Ines');
  await s.stripe.api.subscriptions.cancel(id);
  await s.calme();
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
  s.boite.length = 0;
  const r = await s.appeler('gestionCommandeOfferte', { nom: 'Mamie Inès', fid, dejaInstallee: true }, a.TANGUY);
  await s.calme();
  const c = await commande(id);
  assert.deepStrictEqual([c.restitution.statut, c.restitution.reprisePar], ['annulee', r.id]);
  assert.strictEqual((await stockDe(r.id)).length, 1);
  await jours(45);
  assert.deepStrictEqual(s.boite.filter((m) => m.a === 'ines.offrir@exemple.fr'), []);
  assert.strictEqual((await famille(fid)).abonnement.statut, 'offert');
});

test('autre compte Stripe : l\'abonnement inconnu se voit dans l\'admin, et la famille peut encore passer offerte', async () => {
  const { id, fid } = await abonnee('Test');
  s.stripe.etat.abonnements.delete(id);
  await s.tache('gestionAutomatique');
  const donnees = await s.appeler('gestionDonnees', {}, a.TANGUY);
  const lignes = donnees.automatique.rapprochement.filter((l) => l.commande === id);
  assert.strictEqual(lignes.length, 1, JSON.stringify(donnees.automatique.rapprochement));
  assert.match(lignes[0].texte, /L'abonnement de Test Test n'existe pas chez Stripe/);
  await offrir(fid);
  await verifierOfferte(fid, id);
  await s.tache('gestionAutomatique');
  assert.deepStrictEqual((await s.lire('gestion/automatique')).rapprochement.filter((l) => l.commande === id), []);
});
