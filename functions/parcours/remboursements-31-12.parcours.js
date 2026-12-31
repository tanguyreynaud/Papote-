// Remboursements automatiques relus (31/12), avec le Stripe et le Sendcloud imités.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');
const { montantManquants } = require('../abonnement');
const { abo, abonnee, finir } = require('./impaye-commun');

brancher();

const rendus = () => s.stripe.etat.remboursements.map((r) => r.amount);
const paiementDe = (id) => [...s.stripe.etat.paiements.values()].find((p) => p.invoice && s.stripe.etat.factures.get(p.invoice).subscription === id);
const materiel = () => [...s.stripe.etat.paiements.values()].filter((p) => /non rendu/.test(p.description || ''));

// Commande payée, tablette choisie, étiquette d'envoi faite ; colis pas encore noté déposé.
async function prete(prenom) {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const qui = await s.compte(prenom, `${prenom.toLowerCase()}.remb@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: qui.email, nom: `${prenom} Test` });
  await a.simSurTablette(t);
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: id } }, a.TANGUY);
  await s.appeler('gestionEtiquette', { commande: id, sens: 'aller' }, a.TANGUY);
  await s.calme();
  const colis = (await commande(id)).etiquettes.aller.colis;
  s.boite.length = 0;
  return { qui, id, t, colis, code: (await commande(id)).code };
}
const annuler = (f) => s.requete('resilierSansCompte', { methode: 'POST', corps: { email: f.qui.email, code: f.code, confirmer: true } });

test('Annulée avant le dépôt : tout est rendu et l\'étiquette d\'envoi est annulée', async () => {
  const f = await prete('Avant');
  await annuler(f);
  await s.calme();
  const c = await commande(f.id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.deepStrictEqual(rendus(), [6000]);
  assert.ok(s.sendcloud.colis.get(f.colis).annule);
  assert.strictEqual(c.etiquettes.aller, undefined);
  assert.strictEqual(c.etiquettes.annulees.length, 1);
});

test('Sendcloud en panne : l\'annulation aboutit quand même, l\'étiquette est réessayée la nuit', async () => {
  const f = await prete('Panne');
  s.sendcloud.panne = true;
  await annuler(f);
  await s.calme();
  s.sendcloud.panne = false;
  assert.deepStrictEqual(rendus(), [6000]);
  assert.ok((await s.lire('interne/etiquettesAAnnuler')).colis[f.colis]);
});

test('Colis au point relais, pas encore noté : remboursement au retour de la tablette, comme pour un colis parti', async () => {
  const f = await prete('Depose');
  s.sendcloud.colis.get(f.colis).statut = 3;
  await assert.rejects(s.appeler('gestionAnnulerCommande', { commande: f.id }, a.TANGUY), /déjà au point relais/);
  await annuler(f);
  await s.calme();
  let c = await commande(f.id);
  assert.deepStrictEqual([c.expedition, c.remboursement.statut, c.restitution.statut, c.suivi], ['envoyee', 'au-retour', 'attendue', `MR${f.colis}`]);
  assert.deepStrictEqual(rendus(), []);
  assert.strictEqual(abo(f.id).status, 'canceled');
  assert.strictEqual((await s.lire(`stock/${f.t.fiche}`)).etat, 'envoyee');
  assert.ok(!s.sendcloud.colis.get(f.colis).annule);
  assert.deepStrictEqual(mailsA(f.qui.email).filter((x) => /route/.test(x)), []);
  // Revenue : tout est rendu.
  await s.appeler('tabletteRendue', { commande: f.id }, a.TANGUY);
  await s.calme();
  c = await commande(f.id);
  assert.strictEqual(c.remboursement.statut, 'fait');
  assert.deepStrictEqual(rendus(), [6000]);
});

for (const [nom, manquants, rendu] of [['Complet', [], 20000], ['Chargeur', ['chargeur'], 19500], ['Sanstablette', ['tablette'], 5000], ['Vide', ['tablette', 'chargeur', 'cable', 'sim'], null]]) {
  test(`Colis revenu après les 200 € (${nom}) : le reste est rendu, rien de prélevé en plus`, async () => {
    const f = await abonnee(nom);
    await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
    await s.calme();
    await finir(f.id);
    s.avancer(31);
    await s.tache('restitutions');
    await s.calme();
    assert.deepStrictEqual(materiel().map((p) => p.amount), [20000]);
    s.boite.length = 0;
    const attendu = rendu ?? 20000 - Math.min(20000, montantManquants(await commande(f.id), manquants));
    await s.appeler('tabletteRendue', { commande: f.id, manquants }, a.TANGUY);
    await s.calme();
    assert.deepStrictEqual(rendus(), attendu ? [attendu] : []);
    assert.strictEqual(materiel().length, 1);
    const c = await commande(f.id);
    assert.deepStrictEqual([c.restitution.statut, c.restitution.rembourse.montant], ['rendue', attendu]);
    const mail = s.boite.find((m) => m.a === f.qui.email);
    assert.ok(mail && !/prélèvement/i.test(mail.texte || mail.html), 'aucun prélèvement annoncé');
  });
}

test('Prélèvement contesté après l\'annulation déjà remboursée : la somme reste « À faire »', async () => {
  const f = await prete('Double');
  await annuler(f);
  await s.calme();
  s.stripe.contester(paiementDe(f.id).id, 'lost');
  await s.calme();
  const contestations = require('../contestations');
  const c = await commande(f.id);
  assert.strictEqual(contestations.ouvertes(c).length, 1);
  assert.strictEqual(c.contestations[0].rendu, 6000);
  assert.ok(s.boite.some((m) => /avait déjà remboursé/.test(m.texte || m.html)));
});

test('Matériel à rendre, mais déjà repris par la banque : plus rien à rendre, plus de nouvel essai', async () => {
  const f = await abonnee('Repris');
  await s.appeler('resilierAbonnement', { fid: f.fid }, f.qui);
  await s.calme();
  await finir(f.id);
  s.avancer(31);
  await s.tache('restitutions');
  await s.calme();
  const pi = materiel()[0].id;
  s.stripe.contester(pi, 'lost');
  await s.calme();
  await s.db.doc(`commandes/${f.id}`).update({ 'restitution.rembourse': { statut: 'a-faire', paiement: pi, motif: 'rendue' } });
  await s.tache('restitutions');
  await s.calme();
  const r = (await commande(f.id)).restitution.rembourse;
  assert.deepStrictEqual([r.statut, r.montant, r.conteste], ['fait', 0, true]);
});
