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
  for (let j = 0; j < 38; j += 1) {
    s.avancer(1);
    // Un mois plus tard, Stripe présente aussi le mois suivant, refusé lui aussi : deux mois dus.
    if (j === 30) { s.stripe.banqueRefusePrelevement(f.id); await s.calme(); }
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

test('retard réglé avant la date d\'arrêt : l\'arrêt est annulé, un seul e-mail, les mois suivants sont prélevés', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Paul');
  assert.deepStrictEqual(sujets(qui.email).filter((x) => /en pause/.test(x)), ['Papote est en pause'], 'un seul e-mail, tâche lancée deux fois');
  const arret = s.boite.find((m) => m.a === qui.email && m.sujet === 'Papote arrête votre abonnement');
  assert.match(arret.texte, /Réglez avant le .* et l'abonnement continue/);
  assert.strictEqual((await abonnement(fid)).arretImpaye, true, 'l\'appli peut le dire');
  toutRegler(id);
  await s.calme();
  const f = await abonnement(fid);
  assert.deepStrictEqual([f.statut, f.resiliationLe, f.arretPar, f.arretImpaye], ['actif', null, null, null]);
  assert.ok(!abo(id).cancel_at);
  assert.strictEqual(sujets(qui.email).filter((x) => x === CONTINUE).length, 1);
  assert.match(s.boite.find((m) => m.sujet === CONTINUE).texte, /abonnement=arreter/);
  await deuxFois('restitutions');
  assert.strictEqual((await commande(id)).dette.statut, 'reglee');
  assert.ok(!abo(id).cancel_at, 'pas arrêtée de nouveau');
  s.avancer(25);
  const avant = encaisse().length;
  s.stripe.prelevementMensuel(id);
  await s.calme();
  assert.strictEqual(encaisse().length, avant + 1);
  // Bien plus tard, un arrêt ordinaire : le dernier mois est dû, comme pour tout le monde.
  assert.strictEqual((await abonnement(fid)).regleAvant, null);
  await s.appeler('resilierAbonnement', { fid }, qui);
  assert.match(s.boite.at(-1).texte, /ce dernier mois est prélevé/);
  await finir(id);
  assert.strictEqual((await commande(id)).dernierMois.statut, 'fait');
});

test('retard réglé, le client arrête quand même avant la date annoncée : aucun mois de plus, et l\'arrêt ne s\'annule pas tout seul', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Anne');
  toutRegler(id);
  await s.calme();
  assert.ok((await abonnement(fid)).regleAvant);
  const avant = encaisse();
  await s.appeler('resilierAbonnement', { fid }, qui);
  await s.calme();
  assert.match(s.boite.filter((m) => m.a === qui.email).at(-1).texte, /plus rien ne sera prélevé/);
  await deuxFois('restitutions');
  assert.ok(abo(id).cancel_at, 'son choix tient');
  await finir(id);
  assert.deepStrictEqual(encaisse(), avant, '« plus rien ne sera prélevé »');
  assert.strictEqual((await commande(id)).dernierMois.statut, 'aucun');
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
});

test('deux mois dus : l\'abonnement continue seulement quand les deux sont réglés', async () => {
  const f = await arreteePourImpaye('Deux');
  const [premier] = ouvertes(f.id);
  s.stripe.payerFacture(premier.id);
  await s.calme();
  assert.ok(abo(f.id).cancel_at, 'il reste un mois à payer');
  assert.ok(!sujets(f.qui.email).includes(CONTINUE));
  s.stripe.banqueAccepteEnRetard(f.id);
  await s.calme();
  assert.ok(!abo(f.id).cancel_at);
  assert.strictEqual(sujets(f.qui.email).filter((x) => x === CONTINUE).length, 1);
  // Dans l'autre ordre : l'abonnement redevient « active » avec un mois encore dû, puis ce mois est payé.
  const g = await arreteePourImpaye('Ordre');
  s.stripe.banqueAccepteEnRetard(g.id);
  await s.calme();
  assert.ok(abo(g.id).cancel_at);
  s.stripe.payerFacture(ouvertes(g.id)[0].id);
  await s.calme();
  assert.ok(!abo(g.id).cancel_at);
  assert.strictEqual((await abonnement(g.fid)).resiliationLe, null);
});

test('arrêt décidé par Tanguy, ou décès déclaré : régler ne relance rien', async () => {
  const x = await arreteePourImpaye('Marc');
  await s.appeler('resilierAbonnement', { fid: x.fid, motif: 'deces' }, x.qui);
  toutRegler(x.id);
  await s.calme();
  assert.ok(abo(x.id).cancel_at);
  const y = await abonnee('Zoe');
  await s.appeler('resilierAbonnement', { fid: y.fid, par: 'papote' }, a.TANGUY);
  s.stripe.banqueRefusePrelevement(y.id);
  await s.calme();
  s.stripe.banqueAccepteEnRetard(y.id);
  await s.calme();
  assert.ok(abo(y.id).cancel_at);
  assert.ok(![...sujets(x.qui.email), ...sujets(y.qui.email)].includes(CONTINUE));
});

test('jamais réglé : arrêté à la date, aucun nouveau mois, un seul rappel de retour ; réglé après, il ne repart pas', async () => {
  const { qui, id, fid } = await arreteePourImpaye('Rose');
  const avant = encaisse();
  await finir(id);
  assert.deepStrictEqual(encaisse(), avant);
  assert.strictEqual((await commande(id)).dernierMois.statut, 'aucun');
  assert.strictEqual((await commande(id)).restitution.statut, 'attendue');
  // Rappel de retour, 7 jours avant la date limite : un seul, même si la tâche tourne deux fois au même instant.
  s.boite.length = 0;
  for (let j = 0; j < 26; j += 1) { s.avancer(1); await deuxFois('restitutions'); }
  assert.deepStrictEqual(sujets(qui.email).filter((x) => /Pensez à nous rendre/.test(x)).length, 1);
  for (const f of ouvertes(id)) s.stripe.payerFacture(f.id);
  await s.calme();
  assert.strictEqual((await abonnement(fid)).statut, 'resilie');
  assert.ok(!sujets(qui.email).includes(CONTINUE));
});

