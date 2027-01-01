// 4e semaine jouée (01/01/2027) : réseau coupé après un prélèvement, annulation pendant le dépôt du colis, colis revenu sans
// être retiré, tablette jamais rendue, même carte SIM prise deux fois.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande, mailsA } = require('./commun');
brancher();
s.FieldValue.serverTimestamp = () => s.Timestamp.fromMillis(Date.now());

const stock = (d) => s.appeler('gestionStock', d, a.TANGUY);
const etat = (t, e, x = {}) => stock({ action: 'modifier', id: t.fiche, champs: { etat: e, ...x } });
const fiche = (t) => s.lire(`stock/${t.fiche}`);
const sim = (id) => s.lire(`sims/${id}`);
const remplacer = (id, n, x) => stock({ action: 'remplacer', commande: id, element: 'tablette', nouveau: n && n.fiche, ...x });
const materiel = () => [...s.stripe.etat.paiements.values()].filter((p) => /remplac|non rendu/.test(p.description || '')).map((p) => p.amount);
const adresse = () => s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
async function prete() { const t = await a.tablettePreparee(); t.sim = await a.simSurTablette(t); return t; }
async function enService() {
  await adresse();
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await prete();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, carte: true });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(3);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  await a.allumer(t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { id, fid, t, paul };
}
const article = async (nom) => (await s.appeler('gestionAccessoire', { action: 'ajouter', champs: { nom, quantite: 10, parEnvoi: 'tous', parColis: 1, retour: true } }, a.TANGUY)).id;


for (const [raison, montant] of [['casse', 13000], ['perte', 20000]]) {
  test(`${raison} : réponse perdue puis bouton retouché, le client ne paie qu'une fois, même avec une autre tablette choisie`, async () => {
    const { id, t } = await enService();
    const [n, m] = [await prete(), await prete()];
    const premier = await remplacer(id, n, { raison });
    await s.calme();
    assert.deepStrictEqual(await remplacer(id, n, { raison }), { ...premier, deja: true });
    await assert.rejects(remplacer(id, m, { raison }), new RegExp(`${n.ref} est déjà notée et n'est pas encore partie`));
    await s.calme();
    assert.deepStrictEqual(materiel(), [montant]);
    assert.strictEqual((await fiche(t)).etat, raison === 'casse' ? 'en-retour' : 'perdue');
    assert.deepStrictEqual([(await fiche(n)).etat, (await fiche(n)).commande, (await fiche(m)).commande], ['envoyee', id, null]);
    // Partie, allumée, puis cassée à son tour un mois après : là, c'est une vraie 2e casse.
    await stock({ action: 'renvoyee', commande: id });
    s.avancer(2);
    await a.afficherCode(n);
    await a.entrerDansLaFamille(n);
    await a.allumer(n);
    s.avancer(20);
    await remplacer(id, m, { raison: 'casse' });
    assert.deepStrictEqual(materiel(), [montant, 13000]);
  });
}

test('perte notée dans deux fenêtres au même moment, deux tablettes choisies : une seule part, un seul prélèvement, accessoires comptés une fois', async () => {
  const art = await article('Enceinte');
  const { id } = await enService();
  const ns = [await prete(), await prete(), await prete(), await prete()];
  // La 2e salve retombe juste après le débit, quand la tablette perdue est encore notée chez le client.
  await Promise.allSettled(ns.slice(0, 2).map((n) => remplacer(id, n, { raison: 'perte' })));
  await Promise.allSettled(ns.slice(2).map((n) => remplacer(id, n, { raison: 'perte' })));
  await s.calme();
  assert.deepStrictEqual(materiel(), [20000]);
  assert.strictEqual((await Promise.all(ns.map(fiche))).filter((f) => f.commande === id).length, 1);
  assert.strictEqual((await s.lire(`accessoires/${art}`)).jetes, 1);
});

test('annulation en cours : « Colis déposé » refusé ; annulée avant le départ, l\'étiquette payée est annulée la nuit', async () => {
  await adresse();
  const lea = await s.compte('Lea', 'lea@exemple.fr');
  const ids = [];
  for (const par of ['admin', 'client']) {
    const t = await prete();
    const { abonnement: id } = await a.commanderEtPayer({ email: lea.email, carte: true });
    ids.push(id);
    await stock({ action: 'modifier', id: t.fiche, champs: { commande: id } });
    await s.appeler('gestionEtiquette', { commande: id, sens: 'aller' }, a.TANGUY);
    const deposer = (x) => s.appeler('tabletteEnvoyee', { commande: id, tablette: t.ref, ...x }, a.TANGUY);
    if (par === 'admin') {
      await s.db.doc(`commandes/${id}`).update({ annulationEnCours: Date.now() });
      await assert.rejects(deposer({ suivi: '12345678' }), /en train d'être annulée/);
      await assert.rejects(deposer({ mainPropre: true }), /en train d'être annulée/);
      await s.db.doc(`commandes/${id}`).update({ annulationEnCours: s.FieldValue.delete() });
      await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
    } else {
      const { fid } = await commande(id);
      await a.entrerParInvitation(lea, fid);
      await s.appeler('retracter', { fid }, lea);
    }
    await s.calme();
    assert.strictEqual((await commande(id)).expedition, 'annulee');
    await assert.rejects(deposer({ suivi: '12345678' }), /annulée/);
  }
  s.sendcloud.panne = true;
  await s.appeler('gestionAutomatiser', {}, a.TANGUY);
  s.sendcloud.panne = false;
  assert.deepStrictEqual([...s.sendcloud.colis.values()].map((x) => !!x.annule), [true, false], 'la 1re à l\'étiquette suivante ; Sendcloud en panne : l\'autre réessayée');
  await s.appeler('gestionAutomatiser', {}, a.TANGUY);
  assert.deepStrictEqual([...s.sendcloud.colis.values()].map((x) => !!x.annule), [true, true]);
  for (const id of ids) {
    const e = (await commande(id)).etiquettes;
    assert.deepStrictEqual([e.aller, e.annulees.length], [undefined, 1]);
  }
});

test('colis revenu sans être retiré : les accessoires rentrent au stock avec la tablette', async () => {
  await adresse();
  const art = await article('Enceinte');
  const t = await prete();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'lea@exemple.fr', carte: true });
  await a.preparerEtEnvoyer(id, t);
  assert.strictEqual((await s.lire(`accessoires/${art}`)).quantite, 9);
  s.avancer(16);
  await remplacer(id, null, { raison: 'panne' }); // notée sans attendre l'arrivée : la tablette est « en retour »
  await s.appeler('gestionAnnulerCommande', { commande: id, colisRevenu: true }, a.TANGUY);
  await s.calme();
  const f = await fiche(t);
  assert.deepStrictEqual([f.etat, f.articlesPartis, f.simId], ['revenue', [], t.sim]);
  assert.strictEqual((await s.lire(`accessoires/${art}`)).quantite, 10);
});

test('jamais rendue, 200 € prélevés : la nuit la note perdue avec sa carte SIM et ses accessoires ; revenue, elle les retrouve', async () => {
  const art = await article('Enceinte');
  const x = await enService();
  const { le } = await s.appeler('resilierAbonnement', { fid: x.fid }, x.paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(x.id);
  await s.calme();
  s.avancer(40);
  await s.tache('restitutions');
  await s.calme();
  assert.deepStrictEqual(materiel(), [20000]);
  await s.appeler('gestionAutomatiser', {}, a.TANGUY);
  const [f, l, e] = [await fiche(x.t), await sim(x.t.sim), await s.lire(`accessoires/${art}`)];
  assert.deepStrictEqual([f.etat, f.simId, f.articlesPartis], ['perdue', null, []]);
  assert.deepStrictEqual([l.statut, l.perdueDans], ['suspendue', x.t.fiche]);
  assert.deepStrictEqual([e.quantite, e.jetes], [9, 1]);
  // Colis arrivé quand même, puis réparation : toujours sa carte, à réactiver, jamais une neuve par-dessus.
  await s.appeler('tabletteRendue', { commande: x.id, manquants: [] }, a.TANGUY);
  await etat(x.t, 'revenue');
  assert.strictEqual((await fiche(x.t)).simId, x.t.sim);
  await etat(x.t, 'a-reparer');
  await etat(x.t, 'en-stock', { remiseAZero: true });
  assert.strictEqual((await fiche(x.t)).simId, x.t.sim);
  assert.strictEqual((await sim(x.t.sim)).statut, 'suspendue');
});

test('remplaçante revenue sans être retirée : « Elle est encore chez moi », nouvelle étiquette, elle repart ; touché trop tôt, la même étiquette', async () => {
  const { id, paul } = await enService();
  const n = await prete();
  await remplacer(id, n, { raison: 'casse' });
  const etiquette = () => s.appeler('gestionEtiquette', { commande: id, sens: 'aller' }, a.TANGUY);
  const e1 = await etiquette();
  await stock({ action: 'renvoyee', commande: id });
  await s.calme();
  const [[, colis]] = [...s.sendcloud.colis];
  // Pas encore déposé au relais : l'étiquette est toujours bonne.
  s.avancer(0.1);
  assert.strictEqual((await stock({ action: 'encoreIci', commande: id })).ok, true);
  assert.strictEqual((await etiquette()).suivi, e1.suivi);
  await stock({ action: 'renvoyee', commande: id });
  colis.statut = 62989;
  s.avancer(18);
  assert.strictEqual((await stock({ action: 'encoreIci', commande: id })).ok, true);
  assert.ok(!(await commande(id)).remplacement.renvoyeeLe);
  const e2 = await etiquette();
  assert.notStrictEqual(e2.suivi, e1.suivi);
  assert.strictEqual((await etiquette()).suivi, e2.suivi, 'double clic : la même');
  await stock({ action: 'renvoyee', commande: id });
  await s.calme();
  assert.strictEqual(mailsA(paul.email).filter((x) => /tablette/i.test(x) && /repart|en route|arrive/i.test(x)).length >= 2, true, mailsA(paul.email).join(' | '));
  s.avancer(2);
  await a.afficherCode(n);
  await a.entrerDansLaFamille(n);
  await a.allumer(n);
  assert.strictEqual((await fiche(n)).etat, 'chez-client');
  assert.deepStrictEqual(materiel(), [13000]);
});

test('carte SIM : celle d\'un client ne se prend pas pour une autre ; prise deux fois en même temps, une seule tablette l\'a', async () => {
  const x = await enService();
  const [n, m] = [await a.tablettePreparee(), await a.tablettePreparee()];
  const mettre = (id, t) => s.appeler('gestionSim', { action: 'modifier', id, champs: { tablette: t.fiche } }, a.TANGUY);
  await assert.rejects(mettre(x.t.sim, n), /est dans T-\d+, chez un client/);
  assert.strictEqual((await fiche(x.t)).simId, x.t.sim);
  const libre = (await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'stock', numero: '0700000000' } }, a.TANGUY)).id;
  await Promise.all([mettre(libre, n), mettre(libre, m)]);
  const qui = (await sim(libre)).tablette;
  assert.deepStrictEqual([n, m].filter((t) => t.fiche === qui).length, 1);
  for (const t of [n, m]) assert.strictEqual((await fiche(t)).simId, t.fiche === qui ? libre : null);
});

test('panne notée sur un colis pas encore arrivé : pas de reprise par-dessus, la tablette ne reste pas « en retour » pour toujours', async () => {
  await adresse();
  const t = await prete();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'lea@exemple.fr', carte: true });
  await a.preparerEtEnvoyer(id, t);
  await remplacer(id, null, { raison: 'panne' });
  for (const perdu of [true, false]) await assert.rejects(s.appeler('gestionReprendreColis', { commande: id, perdu }, a.TANGUY), /Une panne est notée/);
  await stock({ action: 'annulerPanne', commande: id });
  await s.appeler('gestionReprendreColis', { commande: id }, a.TANGUY);
  await s.appeler('gestionAnnulerCommande', { commande: id }, a.TANGUY);
  const f = await fiche(t);
  assert.deepStrictEqual([f.etat, f.commande], ['preparee', null]);
});
