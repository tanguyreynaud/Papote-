// Remboursements, cinquième passe (01/01) : ce qui a été pris en dehors des factures de l'abonnement, réponse de Stripe perdue
// puis reprise, colis perdu après une annulation. Stripe imité.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const abo = (id) => s.stripe.etat.abonnements.get(id);
const matin = async (jours = 0) => { if (jours) s.avancer(jours); await s.tache('restitutions'); await s.calme(); };
const textes = (email) => s.boite.filter((m) => m.a === email).map((m) => m.texte).join('\n');
const recue = async (f, donnees = {}) => { await s.appeler('tabletteRendue', { commande: f.id, ...donnees }, a.TANGUY); await s.calme(); };

// Commande payée ; installee : tablette chez le client depuis 5 jours.
async function client(prenom, { installee = true } = {}) {
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.passe5@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  const f = { qui, id, t };
  if (installee) {
    await a.preparerEtEnvoyer(id, t);
    s.avancer(2);
    await a.afficherCode(t);
    f.fid = await a.installer(qui, t);
    s.avancer(5);
  }
  s.boite.length = 0;
  return f;
}
// Les n prochains appels de cette commande Stripe n'ont pas de réponse.
function panne(objet, methode, n = 1) {
  const o = s.stripe.api[objet];
  const vrai = o[methode];
  let reste = n;
  o[methode] = async (...x) => {
    if (reste > 0) { reste -= 1; if (!reste) o[methode] = vrai; throw Object.assign(new Error('Stripe injoignable'), { type: 'StripeAPIError', statusCode: 500 }); }
    return vrai(...x);
  };
}

const materiel = () => [...s.stripe.etat.paiements.values()].filter((p) => /non rendu/.test(p.description || ''));
const net = () => [...s.stripe.etat.paiements.values()].filter((p) => p.status === 'succeeded').reduce((t, p) => t + p.amount - p.latest_charge.amount_refunded, 0);

// Abonnement arrêté, tablette jamais rendue, date limite passée.
async function jamaisRendue(prenom) {
  const f = await client(prenom);
  s.avancer(31);
  s.stripe.finirEssai(f.id);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(f.id);
  await s.calme();
  s.avancer(31);
  return f;
}
async function reprendre(f) {
  const { url } = await s.appeler('creerPaiement', { fid: f.fid, formule: 'sim', tablette: 'incluse' }, f.qui);
  s.stripe.payerSession(url.split('/').pop(), { email: f.qui.email });
  await s.calme();
}

for (const lente of [false, true]) {
  test(`Arrêté par Papote, dernier mois ${lente ? 'encore à la banque' : 'prélevé'}, puis le client annule dans les 30 jours : le mois est rendu aussi`, async () => {
    const f = await client(lente ? 'Lente' : 'Mois', { installee: false });
    await a.preparerEtEnvoyer(f.id, f.t);
    const { fid } = await commande(f.id);
    s.avancer(2);
    await s.appeler('resilierAbonnement', { fid, commande: f.id, par: 'papote' }, a.TANGUY);
    await s.calme();
    s.avancer(8);
    await s.db.doc(`commandes/${f.id}`).update({ 'preparation.recuLe': Date.now() });
    await a.afficherCode(f.t);
    f.fid = await a.installer(f.qui, f.t);
    s.avancer((abo(f.id).cancel_at * 1000 - Date.now()) / s.JOUR + 0.1);
    if (lente) s.stripe.banqueLente(f.id);
    s.stripe.arreterALaDate(f.id);
    await s.calme();
    const mois = (await commande(f.id)).dernierMois;
    assert.strictEqual(mois.statut, lente ? 'en-attente' : 'fait');
    s.avancer(2);
    await s.appeler('retracter', { fid: f.fid }, f.qui);
    await s.calme();
    await recue(f);
    if (lente) {
      assert.deepStrictEqual(rendus(), [6000]);
      s.avancer(3);
      s.stripe.banqueRepond(s.stripe.etat.factures.get(mois.facture).payment_intent, true);
      await s.calme();
    }
    assert.deepStrictEqual(rendus().sort(), [2990, 6000]);
    assert.strictEqual(net(), 0);
  });
}

test('200 € partis mais réponse de Stripe perdue, et la famille reprend le jour même : les 200 € sont rendus', async () => {
  const f = await jamaisRendue('Perdue');
  const o = s.stripe.api.paymentIntents;
  const vrai = o.create;
  o.create = async (...x) => { await vrai(...x); throw Object.assign(new Error('Stripe injoignable'), { type: 'StripeAPIError', statusCode: 500 }); };
  panne('paymentIntents', 'list');
  await s.tache('restitutions');
  o.create = vrai;
  await s.calme();
  assert.strictEqual((await commande(f.id)).restitution.statut, 'attendue');
  assert.strictEqual(materiel().length, 1);
  await reprendre(f);
  await matin(1);
  assert.strictEqual((await commande(f.id)).restitution.statut, 'annulee');
  assert.deepStrictEqual(rendus(), [20000]);
});

test('200 € refusés, relancés par Papote dans Stripe, puis la famille reprend : les 200 € sont rendus', async () => {
  const f = await jamaisRendue('Relance');
  s.stripe.carteExpiree(f.id);
  await matin();
  assert.strictEqual((await commande(f.id)).restitution.statut, 'echec');
  s.stripe.carteChangee(f.id);
  // Le même paiement, relancé depuis le tableau de bord Stripe.
  await s.stripe.api.paymentIntents.create({ amount: 20000, customer: abo(f.id).customer, description: 'Papote : matériel non rendu', metadata: { restitution: f.id, commande: f.id } });
  await s.calme();
  panne('paymentIntents', 'list'); // Stripe muet pendant la reprise : retrouvé par la tâche du matin
  await reprendre(f);
  assert.deepStrictEqual(rendus(), []);
  await matin(1);
  assert.deepStrictEqual(rendus(), [20000]);
});

async function annuleEnRoute(prenom) {
  const f = await client(prenom, { installee: false });
  await a.preparerEtEnvoyer(f.id, f.t);
  s.avancer(3);
  await s.appeler('retracter', { commande: f.id }, a.TANGUY);
  await s.calme();
  s.boite.length = 0;
  return f;
}

test('Le client annule pendant que le colis roule, puis « Colis perdu » : 60 € rendus, rien à renvoyer, aucune autre tablette', async () => {
  const f = await annuleEnRoute('Perdu');
  await s.appeler('gestionReprendreColis', { commande: f.id, perdu: true }, a.TANGUY);
  await s.calme();
  await s.appeler('gestionReprendreColis', { commande: f.id, perdu: true }, a.TANGUY); // touché deux fois
  await matin(1);
  const c = await commande(f.id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.strictEqual(c.restitution.statut, 'annulee');
  assert.strictEqual(c.remboursement.statut, 'fait');
  assert.strictEqual((await s.lire(`stock/${f.t.fiche}`)).etat, 'perdue');
  const lu = textes(f.qui.email);
  assert.match(lu, /rien à nous renvoyer/);
  assert.doesNotMatch(lu, /autre tablette|Date limite/);
  await matin(35);
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual(net(), 0);
});

test('Le client annule pendant que le colis roule, puis « Reprendre le colis » : refusé, et « Colis revenu » rend les 60 €', async () => {
  const f = await annuleEnRoute('Repris');
  await assert.rejects(s.appeler('gestionReprendreColis', { commande: f.id }, a.TANGUY), /Colis revenu/);
  assert.strictEqual((await commande(f.id)).expedition, 'envoyee');
  await s.appeler('gestionAnnulerCommande', { commande: f.id, colisRevenu: true }, a.TANGUY);
  await s.calme();
  await matin(35);
  assert.deepStrictEqual(rendus(), [6000]);
  assert.strictEqual(net(), 0);
});

test('« Laisser plus de temps » touché pendant que la tâche du matin travaille : rien n\'est prélevé', async () => {
  const f1 = await jamaisRendue('Premier');
  const f2 = await jamaisRendue('Second');
  const avant = s.stripe.etat.paiements.size;
  const o = s.stripe.api.paymentIntents;
  const vrai = o.create;
  let autre;
  o.create = async (p, ...x) => {
    o.create = vrai;
    autre = [f1, f2].find((f) => f.id !== p.metadata.commande);
    await s.appeler('gestionCommande', { action: 'plusDeTemps', commande: autre.id }, a.TANGUY);
    return vrai(p, ...x);
  };
  await matin();
  assert.strictEqual(s.stripe.etat.paiements.size - avant, 1);
  assert.strictEqual((await commande(autre.id)).restitution.statut, 'attendue');
});
