// Tablette rendue cassée après un changement d'avis dans les 30 jours (Tanguy, 31/12 : « il faut tout leur faire payer ») :
// le prix de la casse est retiré de la somme à rendre, seul ce qui dépasse est prélevé 14 jours après (casse.js).

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

brancher();

const PHOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');
const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const casses = () => [...s.stripe.etat.paiements.values()].filter((p) => p.metadata && p.metadata.casse).map((p) => p.amount);
const matin = async (jours = 0) => { if (jours) s.avancer(jours); await s.tache('restitutions'); await s.calme(); };
const geste = (id, action, extra = {}) => s.appeler('gestionCasse', { action, commande: id, ...extra }, a.TANGUY);
const annoncer = (id, cas = ['ecran']) => geste(id, 'annoncer', { cas, photos: [PHOTO] });
const sujets = (qui) => mailsA(qui.email).map((m) => m.sujet || m);
const textes = (qui) => s.boite.filter((m) => m.a === qui.email).map((m) => m.texte).join('\n');

// Mise en service payée 60 €, tablette chez le client, commande annulée puis tablette rendue.
async function rendue(prenom, donnees = { abimee: true }) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.casse@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(qui, t);
  s.avancer(5);
  assert.strictEqual((await s.appeler('retracter', { fid }, qui)).remboursement, 'au-retour');
  await s.calme();
  s.boite.length = 0;
  s.avancer(4);
  await s.appeler('tabletteRendue', { commande: id, ...donnees }, a.TANGUY);
  await s.calme();
  return { qui, id };
}
const aFaire = async (id) => (await s.appeler('gestionDonnees', {}, a.TANGUY)).casseAFaire.filter((l) => l.commande === id).map((l) => l.texte).join(' ');

test('Écran cassé, 60 € payés : 60 € retirés, 70 € prélevés 14 jours après, 130 € payés en tout', async () => {
  const f = await rendue('Paul');
  assert.deepStrictEqual(rendus(), [], 'rien n\'est rendu avant la casse');
  assert.strictEqual(mailsA(f.qui.email).length, 0, 'pas de « plus rien ne sera prélevé »');
  assert.match(await aFaire(f.id), /revenue abîmée : « Facturer la casse »/);
  const r = await annoncer(f.id);
  await s.calme();
  assert.deepStrictEqual([r.montant, r.retenue, r.rendu], [13000, 6000, 0]);
  assert.match(textes(f.qui), /facturé 130 €\. 60 € sont retirés de votre remboursement et le reste, 70 €, sera prélevé le/);
  assert.strictEqual(await aFaire(f.id), '');
  const vue = (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === f.id);
  assert.deepStrictEqual([vue.casse.retenue, vue.casse.aPrelever, vue.restitution.attendCasse], [6000, 7000, false]);
  await matin(13);
  assert.deepStrictEqual(casses(), []);
  await matin(1.1);
  await matin();
  assert.deepStrictEqual([casses(), rendus()], [[7000], []]);
  assert.match(textes(f.qui), /prélèvement de 70 €.*reste des 130 €, après les 60 € retirés/);
  // Remboursée après coup : tout revient, les 60 € aussi.
  await geste(f.id, 'rembourser');
  await s.calme();
  assert.deepStrictEqual(rendus().sort(), [6000, 7000]);
  assert.match(textes(f.qui), /130 € payés pour le matériel abîmé/);
});

test('Chargeur cassé : 5 € retirés, 55 € rendus tout de suite, rien à la banque', async () => {
  const f = await rendue('Lea');
  await annoncer(f.id, ['chargeur']);
  await s.calme();
  assert.deepStrictEqual(rendus(), [5500]);
  assert.match(textes(f.qui), /facturé 5 €.*retirée de votre remboursement.*rien ne sera prélevé/);
  assert.match(textes(f.qui), /autres sommes versées, 55 €/);
  assert.strictEqual(mailsA(f.qui.email).length, 1, `un seul e-mail : ${sujets(f.qui)}`);
  await matin(15);
  assert.strictEqual((await commande(f.id)).casse.statut, 'prelevee');
  assert.deepStrictEqual(casses(), []);
  assert.strictEqual(mailsA(f.qui.email).length, 1);
  await geste(f.id, 'rembourser');
  await s.calme();
  assert.deepStrictEqual(rendus(), [5500, 500]);
});

test('Contestée puis annulée : les 60 € sont rendus, rien n\'est prélevé', async () => {
  const f = await rendue('Marc');
  await annoncer(f.id);
  await geste(f.id, 'contestee', { message: 'Elle marchait' });
  await matin(16);
  assert.deepStrictEqual([casses(), rendus()], [[], []]);
  await geste(f.id, 'annuler');
  await s.calme();
  assert.deepStrictEqual(rendus(), [6000]);
  assert.match(textes(f.qui), /remboursons aussi les 60 €/);
  await matin(1);
  await s.tache('finDeGrace');
  await s.calme();
  assert.deepStrictEqual(rendus(), [6000], 'jamais deux fois');
  // Refaite après coup : plus rien à retirer, 130 € prélevés.
  assert.strictEqual((await annoncer(f.id)).retenue, 0);
  await matin(14.1);
  assert.deepStrictEqual(casses(), [13000]);
});

test('Écran cassé et câble absent : 5 € puis 55 € retirés, 75 € prélevés, 135 € en tout', async () => {
  const f = await rendue('Zoe', { abimee: true, manquants: ['cable'] });
  assert.deepStrictEqual(rendus(), []);
  assert.deepStrictEqual((await annoncer(f.id)).retenue, 5500);
  await s.calme();
  assert.match(textes(f.qui), /Il manquait aussi dans le colis : câble\. 5 € sont retirés/);
  await matin(14.1);
  assert.deepStrictEqual([casses(), rendus()], [[7500], []]);
  await geste(f.id, 'rembourser');
  await s.calme();
  assert.deepStrictEqual(rendus().sort(), [5500, 7500], 'le câble absent reste payé');
});

test('Banque qui refuse les 70 € : échec dit pour 70 €, les 60 € restent retirés ; annulée, ils sont rendus', async () => {
  const f = await rendue('Hugo');
  await annoncer(f.id);
  s.stripe.carteExpiree(f.id);
  await matin(14.1);
  assert.strictEqual((await commande(f.id)).casse.statut, 'echec');
  assert.ok(s.boite.some((m) => m.a === 'contact@mapapote.fr' && /pas accepté 70 €/.test(m.texte)));
  assert.deepStrictEqual(rendus(), []);
  await geste(f.id, 'annuler');
  await s.calme();
  assert.deepStrictEqual(rendus(), [6000]);
});

test('Casse jamais annoncée : tout est rendu tout seul après 7 jours, une seule fois', async () => {
  const f = await rendue('Nina');
  await matin(6);
  assert.deepStrictEqual(rendus(), []);
  await matin(1.1);
  await matin(1);
  assert.deepStrictEqual(rendus(), [6000]);
  assert.match(textes(f.qui), /rembourser 60 €/);
  assert.strictEqual(await aFaire(f.id), '');
});

test('E-mail ou Stripe en panne : rien n\'est retiré ni annoncé, on recommence', async () => {
  const f = await rendue('Omar');
  s.reglages.mailsEnPanne = 1;
  await assert.rejects(annoncer(f.id), /pas parti/);
  const c = await commande(f.id);
  assert.deepStrictEqual([c.casse, c.remboursement.statut, Boolean(c.restitution.abimeeLe)], [undefined, 'au-retour', true]);
  await assert.doesNotReject(annoncer(f.id));
  await assert.rejects(annoncer(f.id), /déjà en cours/);
  await s.calme();
  assert.deepStrictEqual(rendus(), []);
});

test('Revenue en bon état : 60 € rendus tout de suite, comme avant', async () => {
  const f = await rendue('Rose', {});
  assert.deepStrictEqual(rendus(), [6000]);
  assert.match(textes(f.qui), /rembourser 60 €/);
});

test('Coupure pendant l\'annulation : les 60 € notés à rendre partent à la reprise suivante', async () => {
  const f = await rendue('Yann');
  await annoncer(f.id);
  await s.calme();
  // Arrêt du serveur juste après le changement de statut, avant Stripe.
  await s.db.doc(`commandes/${f.id}`).update({ 'casse.statut': 'annulee', remboursement: { statut: 'au-retour', montant: 6000 } });
  s.avancer(0.1);
  await s.tache('finDeGrace');
  await s.calme();
  await s.tache('finDeGrace');
  await s.calme();
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual((await commande(f.id)).remboursement.statut, 'fait');
});

test('Un mois payé en plus des 60 € : la tablette cassée est payée en entier sur la somme à rendre, sinon le reste est prélevé', async () => {
  const f = await rendue('Eva');
  const pi = [...s.stripe.etat.paiements.values()].find((p) => p.invoice && s.stripe.etat.factures.get(p.invoice).subscription === f.id);
  const facture = s.stripe.etat.factures.get(pi.invoice);
  s.stripe.etat.paiements.set('pi_mois', { ...pi, id: 'pi_mois', amount: 2990, invoice: 'in_mois', ...(pi.latest_charge && typeof pi.latest_charge === 'object' ? { latest_charge: { ...pi.latest_charge, id: 'ch_mois', amount: 2990 } } : {}) });
  s.stripe.etat.factures.set('in_mois', { ...facture, id: 'in_mois', amount_paid: 2990, payment_intent: 'pi_mois', billing_reason: 'subscription_cycle' });
  const r = await annoncer(f.id);
  await s.calme();
  assert.deepStrictEqual([r.retenue, r.rendu], [8990, 0]);
  await matin(14.1);
  assert.deepStrictEqual([casses(), rendus()], [[4010], []]);
});
