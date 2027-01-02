// 5e semaine jouée (01/01/2027) : le serveur arrêté au milieu d'un geste puis le bouton retouché, Stripe plus rapide que nous,
// un client qui annule pendant que son colis roule, deux étiquettes demandées en même temps.
const test = require('node:test');
const assert = require('node:assert');
const { AsyncLocalStorage } = require('node:async_hooks');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande, mailsA } = require('./commun');
brancher();
s.FieldValue.serverTimestamp = () => s.Timestamp.fromMillis(Date.now());

// coupe(n, geste) : le serveur s'arrête après la n-ième écriture de ce geste ; rien d'autre n'est touché.
const coupure = new AsyncLocalStorage();
const { Firestore } = require('@google-cloud/firestore');
const vraie = Firestore.prototype.request;
Firestore.prototype.request = async function request(methode, requete, ...reste) {
  const c = methode === 'rollback' ? null : coupure.getStore();
  if (c && c.n >= c.max) throw Object.assign(new Error('serveur arrêté'), { code: 3 });
  const r = await vraie.call(this, methode, requete, ...reste);
  if (c && methode === 'commit' && requete.writes && requete.writes.length) c.n += 1;
  return r;
};
// Ce que le serveur a journalisé en s'arrêtant n'est pas une erreur du scénario.
const coupe = (max, geste) => coupure.run({ n: 0, max }, geste).finally(() => { s.erreurs.length = 0; });

const stock = (d) => s.appeler('gestionStock', d, a.TANGUY);
const fiche = (t) => s.lire(`stock/${t.fiche}`);
const sim = (t) => s.lire(`sims/${t.sim}`);
const remplacer = (id, n, x) => stock({ action: 'remplacer', commande: id, element: 'tablette', nouveau: n && n.fiche, ...x });
const materiel = () => [...s.stripe.etat.paiements.values()].filter((p) => /remplac|non rendu/.test(p.description || '')).map((p) => p.amount);
const colisRevenu = (id) => s.appeler('gestionAnnulerCommande', { commande: id, colisRevenu: true }, a.TANGUY);
async function prete() { const t = await a.tablettePreparee(); t.sim = await a.simSurTablette(t); return t; }
async function envoyee() {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await prete();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, carte: true });
  await a.preparerEtEnvoyer(id, t);
  return { id, t, paul, fid: (await commande(id)).fid };
}
async function enService() {
  const x = await envoyee();
  s.avancer(3);
  await a.afficherCode(x.t);
  await a.installer(x.paul, x.t);
  await a.allumer(x.t);
  s.avancer(31);
  s.stripe.finirEssai(x.id);
  await s.calme();
  return x;
}
const rienApres = async (id, paul) => {
  for (const jours of [25, 10, 40]) { s.avancer(jours); await s.tache('restitutions'); await s.calme(); }
  assert.deepStrictEqual(materiel(), []);
  // Jamais attendue, ou notée annulée quand le client avait arrêté pendant le trajet.
  assert.ok([undefined, 'annulee'].includes(((await commande(id)).restitution || {}).statut));
  assert.ok(!mailsA(paul.email).some((x) => /rendre|non rendue/i.test(x)), mailsA(paul.email).join(' | '));
};

test('casse : serveur arrêté juste après le débit, bouton retouché avec une autre tablette, un seul prélèvement et le remplacement noté', async () => {
  for (const arret of [3, 4]) {
    await s.remettreAZero();
    const { id } = await enService();
    const [n, m] = [await prete(), await prete()];
    await assert.rejects(coupe(arret, () => remplacer(id, n, { raison: 'casse' })), /serveur arrêté/);
    await s.calme();
    assert.strictEqual((await commande(id)).remplacement.nouvelle, n.fiche);
    await assert.rejects(remplacer(id, m, { raison: 'casse' }), /est déjà notée et n'est pas encore partie/);
    await remplacer(id, n, { raison: 'casse' });
    await s.calme();
    assert.deepStrictEqual(materiel(), [13000]);
    assert.strictEqual((await fiche(m)).commande, null);
  }
});

test('perte, panne, colis perdu : geste coupé à n\'importe quel moment puis retouché, tout est fini', async () => {
  for (const arret of [3, 5]) {
    await s.remettreAZero();
    const { id, t } = await enService();
    const n = await prete();
    await coupe(arret, () => remplacer(id, n, { raison: 'perte' })).catch(() => null);
    await remplacer(id, n, { raison: 'perte' });
    assert.deepStrictEqual([materiel(), (await sim(t)).statut, (await fiche(t)).simId], [[20000], 'suspendue', null]);
  }
  for (const arret of [1, 4]) {
    await s.remettreAZero();
    const { id, t } = await enService();
    const n = await a.tablettePreparee();
    await remplacer(id, null, { raison: 'panne' });
    await coupe(arret, () => remplacer(id, n, { raison: 'panne', ancienneRecue: true })).catch(() => null);
    await remplacer(id, n, { raison: 'panne', ancienneRecue: true });
    const [vieille, neuve] = [await fiche(t), await fiche(n)];
    assert.deepStrictEqual([vieille.fid, vieille.simId, neuve.simId], [null, null, t.sim]);
  }
  for (const arret of [1, 3]) {
    await s.remettreAZero();
    const { id, t } = await envoyee();
    const perdu = () => s.appeler('gestionReprendreColis', { commande: id, perdu: true }, a.TANGUY);
    await coupe(arret, perdu).catch(() => null);
    await perdu();
    assert.deepStrictEqual([(await fiche(t)).etat, (await fiche(t)).commande, (await sim(t)).statut], ['perdue', null, 'suspendue']);
    // La suivante, choisie dans le quart d'heure, n'est pas prise pour la perdue.
    const n = await prete();
    await stock({ action: 'modifier', id: n.fiche, champs: { commande: id } });
    await perdu();
    assert.strictEqual((await fiche(n)).etat, 'preparee');
  }
});

test('« Colis revenu » : Stripe répond avant la fin, rien n\'est redemandé ni prélevé au client', async () => {
  const { id, t, paul } = await envoyee();
  s.avancer(18);
  const vrai = s.stripe.api.subscriptions.cancel;
  s.stripe.api.subscriptions.cancel = async (...x) => {
    const r = await vrai(...x);
    while (s.stripe.etat.evenements.length) await s.requete('stripeWebhook', { corps: s.stripe.etat.evenements.shift(), entetes: { 'stripe-signature': 'faux' } });
    return r;
  };
  try { assert.strictEqual((await colisRevenu(id)).rembourse, 6000); } finally { s.stripe.api.subscriptions.cancel = vrai; }
  await s.calme();
  assert.strictEqual((await fiche(t)).etat, 'revenue');
  await rienApres(id, paul);
});

test('le client annule pendant le trajet, le colis revient : « Colis revenu » le rembourse, rien n\'est redemandé ni prélevé', async () => {
  const { id, t, paul, fid } = await envoyee();
  await a.entrerParInvitation(paul, fid);
  s.avancer(2);
  await s.appeler('retracter', { fid }, paul);
  await s.calme();
  // Ni nouvelle tablette préparée, ni « rendez-nous la tablette » à quelqu'un qui ne l'a pas.
  // « Colis perdu », lui, annule et rembourse : remboursements-passe-5-01-01.
  await assert.rejects(s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY), /Le client a annulé ou arrêté son abonnement/);
  s.avancer(13);
  assert.strictEqual((await colisRevenu(id)).rembourse, 6000);
  await s.calme();
  assert.strictEqual((await fiche(t)).etat, 'revenue');
  await rienApres(id, paul);
});

test('« Colis revenu » coupé avant le stock, puis retouché : la tablette rentre, un seul remboursement', async () => {
  const { id, t } = await envoyee();
  s.avancer(18);
  await coupe(2, () => colisRevenu(id)).catch(() => null);
  await s.calme();
  assert.strictEqual((await fiche(t)).etat, 'envoyee');
  assert.strictEqual((await colisRevenu(id)).deja, true);
  assert.deepStrictEqual([(await fiche(t)).etat, (await fiche(t)).commande], ['revenue', null]);
  await assert.rejects(colisRevenu(id), /Seule une commande envoyée/);
});

test('étiquette demandée deux fois en même temps : une seule payée, et la suivante reste possible après une panne', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const t = await prete();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'lea@exemple.fr', carte: true });
  await stock({ action: 'modifier', id: t.fiche, champs: { commande: id } });
  const etiquette = () => s.appeler('gestionEtiquette', { commande: id, sens: 'aller' }, a.TANGUY);
  s.sendcloud.panne = true;
  await assert.rejects(etiquette());
  s.sendcloud.panne = false;
  s.erreurs.length = 0;
  const r = await Promise.allSettled([etiquette(), etiquette()]);
  await s.calme();
  assert.deepStrictEqual(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assert.strictEqual(s.sendcloud.colis.size, 1);
  await assert.rejects(etiquette(), /existe déjà/);
});

test('abonnement fini, tablette dite perdue puis « Retrouvée » sur sa page : rien n\'est prélevé, Papote est prévenu une fois ; jamais revenue, 200 €', async () => {
  for (const retrouvee of [true, false]) {
    await s.remettreAZero();
    const { id, t, paul, fid } = await enService();
    const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
    await s.calme();
    s.avancer((le - Date.now()) / s.JOUR + 0.1);
    s.stripe.arreterALaDate(id);
    await s.calme();
    for (const etat of retrouvee ? ['perdue', 'revenue'] : ['perdue']) await stock({ action: 'modifier', id: t.fiche, champs: { etat } });
    for (const jours of [40, 1]) { s.avancer(jours); await s.tache('restitutions'); await s.calme(); }
    assert.deepStrictEqual(materiel(), retrouvee ? [] : [20000]);
    assert.strictEqual(s.boite.filter((m) => /Rien prélevé, la tablette est chez vous/.test(m.sujet)).length, retrouvee ? 1 : 0);
    if (!retrouvee) continue;
    await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
    assert.strictEqual((await commande(id)).restitution.statut, 'rendue');
  }
});
