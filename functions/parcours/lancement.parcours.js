// Répétition du lancement (25/12) : beaucoup de commandes en quelques jours, Tanguy seul pour les préparer. Ce que vit
// celui dont la tablette ne part pas dans le délai annoncé (« sous 3 à 5 jours ouvrés »).

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

// Les dates écrites par le serveur suivent l'horloge de la simulation (l'émulateur garde la vraie heure).
const horodatage = s.FieldValue.serverTimestamp;
test.before(() => { s.FieldValue.serverTimestamp = () => s.Timestamp.fromMillis(Date.now()); });
test.after(() => { s.FieldValue.serverTimestamp = horodatage; });
brancher();

const RETARD = 'Votre tablette Papote part un peu plus tard';
const retards = (email) => mailsA(email).filter((m) => m === RETARD).length;
const jours = async (n) => { for (let j = 0; j < n; j += 1) { s.avancer(1); await s.tache('rappelsJumelage'); await s.calme(); } };

test('tablette pas partie après une semaine : le client est prévenu une seule fois, celui dont le colis est parti jamais', async () => {
  for (let i = 0; i < 3; i += 1) await a.tablettePreparee();
  const partie = await a.tablettePreparee();
  const { abonnement: enRetard } = await a.commanderEtPayer({ email: 'claire@exemple.fr', nom: 'Claire Dubois' });
  const { abonnement: aLHeure } = await a.commanderEtPayer({ email: 'hugo@exemple.fr', nom: 'Hugo Bernard' });
  await jours(3);
  await a.preparerEtEnvoyer(aLHeure, partie);
  await jours(3);
  assert.strictEqual(retards('claire@exemple.fr'), 0, 'encore dans le délai annoncé');
  await jours(2);
  assert.strictEqual(retards('claire@exemple.fr'), 1);
  const m = s.boite.find((x) => x.a === 'claire@exemple.fr' && x.sujet === RETARD);
  assert.match(m.texte, /Rien n'est prélevé d'ici là/);
  assert.doesNotMatch(m.texte, /ne pas attendre|annule|rembourse/);
  await jours(10);
  assert.strictEqual(retards('claire@exemple.fr'), 1, 'jamais deux fois');
  assert.strictEqual(retards('hugo@exemple.fr'), 0);
  assert.strictEqual((await commande(enRetard)).expedition, 'a-preparer');
});

test('prélèvement : le délai court du jour où la banque a confirmé, pas de la commande', async () => {
  await a.tablettePreparee();
  const { session, abonnement } = await a.commanderEtPayer({ email: 'paul@exemple.fr', sepaEnAttente: true });
  await jours(6);
  s.stripe.banqueAccepte(session);
  await s.calme();
  assert.strictEqual((await commande(abonnement)).expedition, 'a-preparer');
  await jours(5);
  assert.strictEqual(retards('paul@exemple.fr'), 0);
  await jours(4);
  assert.strictEqual(retards('paul@exemple.fr'), 1);
});

test('commande annulée ou offerte : pas d\'e-mail de retard', async () => {
  await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: 'nadia@exemple.fr' });
  await s.appeler('gestionAnnulerCommande', { commande: abonnement }, a.TANGUY);
  await s.appeler('gestionCommandeOfferte', { nom: 'Mamie B', email: 'offert@exemple.fr', formule: 'sim' }, a.TANGUY);
  await s.calme();
  await jours(12);
  assert.deepStrictEqual([retards('nadia@exemple.fr'), retards('offert@exemple.fr')], [0, 0]);
});

// En clé réelle, comme en ligne : en clé d'essai, une commande passe même sans stock.
async function enVrai(faire) {
  const avant = [process.env.STRIPE_SECRET, process.env.COMMANDES_OUVERTES];
  process.env.STRIPE_SECRET = 'CLE_LIVE_FACTICE';
  process.env.COMMANDES_OUVERTES = 'oui';
  try { await faire(); } finally { [process.env.STRIPE_SECRET, process.env.COMMANDES_OUVERTES] = avant; }
}
const commander = async (email, depuis) => (await s.requete('commander', {
  query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email, accord: '1', essai: '' }, depuis,
})).redirection;
const PAGE = /checkout\.stripe\.test/;
const COMPLET = /commande\.html\?complet=1$/;

test('beaucoup de monde dans la même demi-heure : pas plus de paiements que de tablettes', () => enVrai(async () => {
  for (let i = 0; i < 5; i += 1) await a.tablettePreparee();
  const pages = [];
  for (let i = 0; i < 8; i += 1) pages.push(await commander(`client${i}@exemple.fr`, `198.51.100.${i + 1}`));
  assert.strictEqual(pages.filter((u) => PAGE.test(u)).length, 5);
  assert.ok(pages.slice(5).every((u) => COMPLET.test(u)), 'les suivants voient « Être prévenu »');
  // Une page jamais payée rend sa tablette une demi-heure après.
  pages.slice(0, 4).forEach((u, i) => s.stripe.payerSession(u.split('/').pop(), { email: `client${i}@exemple.fr` }));
  await s.calme();
  s.avancer(33 / 1440);
  assert.match(await commander('client20@exemple.fr', '198.51.100.21'), PAGE);
  assert.match(await commander('client21@exemple.fr', '198.51.100.22'), COMPLET);
}));

test('une même box, en IPv6 : 3 tablettes mises de côté et 5 pages par heure au plus, les autres clients commandent', () => enVrai(async () => {
  for (let i = 0; i < 10; i += 1) await a.tablettePreparee();
  const pages = [];
  for (let i = 1; i <= 12; i += 1) pages.push(await commander(`voisin${i}@exemple.fr`, `2001:db8:1:2::${i.toString(16)}`));
  assert.strictEqual(pages.filter((u) => PAGE.test(u)).length, 5);
  assert.match(await commander('cliente@exemple.fr', '203.0.113.77'), PAGE);
  assert.strictEqual((await s.db.collection('reservations').get()).docs.filter((d) => d.get('bloque') !== false).length, 4);
}));

test('le site dit « complet » sans que personne ne paie : Papote est prévenu une fois ; jamais pendant une vraie affluence', () => enVrai(async () => {
  const PAPOTE = 'contact@mapapote.fr';
  const alertes = () => mailsA(PAPOTE).filter((m) => /personne ne paie/.test(m)).length;
  for (let i = 0; i < 5; i += 1) await a.tablettePreparee();
  const pages = [];
  for (let i = 0; i < 5; i += 1) pages.push(await commander(`lent${i}@exemple.fr`, `198.51.100.${i + 1}`));
  assert.match(await commander('a@exemple.fr', '203.0.113.1'), COMPLET);
  assert.strictEqual(alertes(), 0, 'les pages viennent de s\'ouvrir');
  s.avancer(20 / 1440);
  assert.match(await commander('b@exemple.fr', '203.0.113.2'), COMPLET);
  assert.match(await commander('c@exemple.fr', '203.0.113.3'), COMPLET);
  assert.strictEqual(alertes(), 1);
  // Quelqu'un paie : c'est une vraie affluence, même des heures plus tard.
  s.avancer(0.5);
  pages.length = 0;
  for (let i = 0; i < 5; i += 1) pages.push(await commander(`vif${i}@exemple.fr`, `198.51.100.${i + 11}`));
  s.avancer(15 / 1440);
  s.stripe.payerSession(pages[0].split('/').pop(), { email: 'vif0@exemple.fr' });
  await s.calme();
  assert.match(await commander('d@exemple.fr', '203.0.113.4'), COMPLET);
  assert.strictEqual(alertes(), 1);
}));

test('depuis l\'appli : 3 tablettes mises de côté au plus pour un même compte', async () => {
  for (let i = 0; i < 6; i += 1) await a.tablettePreparee();
  const stock = require('../stock');
  for (let i = 0; i < 5; i += 1) await stock.reserver(s.db, { ip: 'compte:paul', email: 'paul@exemple.fr' });
  for (let i = 0; i < 2; i += 1) await stock.reserver(s.db);
  assert.strictEqual((await s.db.collection('reservations').get()).docs.filter((d) => d.get('bloque') !== false).length, 5);
});
