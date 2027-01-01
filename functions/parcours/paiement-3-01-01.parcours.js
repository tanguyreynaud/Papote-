// Paiement d'une commande, 3e passe (agent neuf, 01/01) : abonnement repris depuis l'appli, et Stripe qui flanche.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const payerAppli = (fid, qui) => s.appeler('creerPaiement', { fid, formule: 'sim', tablette: 'incluse' }, qui);
const idDe = (url) => url.split('/').pop();
const coupure = () => Object.assign(new Error('Connexion à Stripe coupée'), { type: 'StripeConnectionError' });

// Ancien client : tablette rendue, abonnement fini, une tablette de nouveau en vente.
async function ancienClient({ nom = 'Paul', tablettes = 3 } = {}) {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const qui = await s.compte(nom, `${nom.toLowerCase()}@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(qui, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid }, qui);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  s.avancer(5);
  await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { etat: 'revenue' } }, a.TANGUY);
  await s.calme();
  s.avancer(20);
  for (let i = 0; i < tablettes; i += 1) await a.tablettePreparee();
  return { qui, fid, id };
}

test('page de paiement de l\'appli quittée puis rouverte, une seule tablette en vente : la page se rouvre', async () => {
  const { qui, fid } = await ancienClient({ tablettes: 1 });
  await payerAppli(fid, qui);
  const libre = async () => (await s.requete('stockDisponible', {})).json.disponible;
  assert.strictEqual(await libre(), false);
  assert.match((await payerAppli(fid, qui)).url, /checkout\.stripe\.test/);
  assert.strictEqual(await libre(), false, 'toujours une seule mise de côté');
});

test('repris dans l\'appli, le message de Stripe n\'est pas encore arrivé : pas de deuxième paiement ; refusé par la banque, on recommence', async () => {
  const { qui, fid } = await ancienClient();
  const lea = await s.compte('Lea', 'lea@exemple.fr');
  await a.rejoindre(lea, fid);
  await s.db.doc(`families/${fid}`).update({ admins: [lea.uid] });
  const session = idDe((await payerAppli(fid, lea)).url);
  s.stripe.payerSession(session, { email: lea.email, sepaEnAttente: true });
  await assert.rejects(payerAppli(fid, qui), /déjà enregistré/);
  await s.calme();
  await assert.rejects(payerAppli(fid, qui), /déjà un abonnement/);
  s.stripe.banqueRefuse(session);
  await s.calme();
  assert.match((await payerAppli(fid, qui)).url, /checkout\.stripe\.test/);
});

test('deux pages de paiement ouvertes dans l\'appli pour la même famille : une seule peut être payée, un seul abonnement', async () => {
  const { qui, fid } = await ancienClient();
  const pages = [idDe((await payerAppli(fid, qui)).url), idDe((await payerAppli(fid, qui)).url)];
  // Et deux responsables au même instant.
  pages.push(...(await Promise.all([payerAppli(fid, qui), payerAppli(fid, qui)])).map((r) => idDe(r.url)));
  const payees = pages.filter((x) => { try { s.stripe.payerSession(x, { email: qui.email }); return true; } catch { return false; } });
  await s.calme();
  assert.strictEqual(payees.length, 1, `${payees.length} pages payées`);
  assert.strictEqual([...s.stripe.etat.abonnements.values()].filter((x) => x.status === 'trialing').length, 1);
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'actif');
});

const RELAIS = { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email: 'paul@exemple.fr', essai: '' };
const payerLeSite = (plus = {}) => s.requete('commander', { query: { ...RELAIS, pnom: 'Mamie', ...plus } });

test('Stripe ne dit pas si la première page est payée : on n\'en ouvre pas une deuxième, la page demande de réessayer', async () => {
  for (let i = 0; i < 2; i += 1) await a.tablettePreparee();
  const r = await payerLeSite();
  const api = s.stripe.api.checkout.sessions;
  s.stripe.payerSession(idDe(r.redirection), { email: RELAIS.email, carte: true });
  const vraie = api.retrieve;
  api.retrieve = async () => { throw coupure(); };
  const encore = await payerLeSite({ accord: '1' });
  api.retrieve = vraie;
  s.erreurs.length = 0; // la panne voulue
  assert.match(encore.redirection, /erreur=1$/);
  assert.strictEqual(s.stripe.etat.sessions.size, 1);
});

test('Stripe muet au moment de fermer l\'ancienne page (autre relais choisi) : pas de deuxième page à payer', async () => {
  for (let i = 0; i < 2; i += 1) await a.tablettePreparee();
  await payerLeSite();
  const api = s.stripe.api.checkout.sessions;
  const vraie = api.expire;
  api.expire = async () => { throw coupure(); };
  const r = await payerLeSite({ relais: 'FR-999999' });
  api.expire = vraie;
  s.erreurs.length = 0; // la panne voulue
  assert.match(r.redirection, /erreur=1$/);
  assert.strictEqual(s.stripe.etat.sessions.size, 1);
  assert.match((await payerLeSite({ relais: 'FR-999999' })).redirection, /checkout\.stripe\.test/);
});

test('Stripe coupé avant d\'ouvrir la page : la dernière tablette n\'est pas retenue pour rien', async () => {
  await a.tablettePreparee();
  const vraie = s.stripe.api.prices.list;
  s.stripe.api.prices.list = async () => { throw coupure(); };
  const r = await payerLeSite();
  s.stripe.api.prices.list = vraie;
  s.erreurs.length = 0; // la panne voulue
  assert.match(r.redirection, /erreur=1$/);
  assert.strictEqual((await s.requete('stockDisponible', {})).json.disponible, true);
  assert.match((await payerLeSite({ email: 'lea@exemple.fr', pnom: 'Papi' })).redirection, /checkout\.stripe\.test/);
});
