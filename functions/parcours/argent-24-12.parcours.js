// Annuler, résilier, rendre le matériel (relecture de l'argent, 24/12) : la page « Résilier » du site annule tant que
// les conditions de vente le permettent (article 6), un élément manquant est retiré du remboursement, un premier
// prélèvement refusé arrête aussi l'abonnement pris dans l'appli, un code promo limité ne touche que son produit.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');

brancher();

const PAPOTE = 'contact@mapapote.fr';
const famille = (fid) => s.lire(`families/${fid}`);
const abo = (id) => s.stripe.etat.abonnements.get(id);
const rembourses = () => s.stripe.etat.remboursements.map((r) => r.amount);
const preleves = () => [...s.stripe.etat.paiements.values()].map((p) => p.amount);
const corpsMail = (email, sujet) => s.boite.filter((m) => m.a === email && sujet.test(m.sujet)).map((m) => m.texte || m.html).join('\n');

// Tablette commandée sur le site, reçue et installée : { id, fid, t, code }.
async function recue(acheteur, options = {}) {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: acheteur.email, ...options });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(acheteur, t);
  await s.calme();
  return { id, fid, t, code: (await commande(id)).code };
}

const surLeSite = async (email, code, confirmer) => {
  const r = await s.requete('resilierSansCompte', { corps: { email, code, ...(confirmer ? { confirmer: true } : {}) }, depuis: '198.51.100.21' });
  await s.calme();
  return r;
};
const rendue = (id, manquants = [], retrouves) => s.appeler('tabletteRendue', { commande: id, manquants, ...(retrouves ? { retrouves } : {}) }, a.TANGUY);

test('Page du site, 10e jour après la réception : annulée comme dans l\'appli, tout est rendu au retour, aucun mois prélevé', async () => {
  const paul = await s.compte('Paul', 'paul.site@exemple.fr');
  const { id, code } = await recue(paul);
  s.avancer(10);
  const avant = await surLeSite(paul.email, code);
  assert.strictEqual(avant.json.etat, 'a-confirmer');
  assert.deepStrictEqual(avant.json.annulation, { partie: true, montant: 6000, enAttente: false });
  assert.strictEqual((await commande(id)).retractation, undefined, 'rien n\'est annulé avant la confirmation');

  const r = await surLeSite(paul.email, code, true);
  assert.deepStrictEqual([r.json.etat, r.json.remboursement, r.json.montant], ['annulee', 'au-retour', 6000]);
  assert.strictEqual(abo(id).status, 'canceled');
  // Deuxième toucher, ou page rouverte : même réponse, rien de plus.
  const encore = await surLeSite(paul.email, code, true);
  assert.deepStrictEqual([encore.json.etat, encore.json.deja, encore.json.montant], ['annulee', true, 6000]);

  s.avancer(40);
  await rendue(id);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.dernierMois, undefined);
  assert.deepStrictEqual(rembourses(), [6000]);
  assert.deepStrictEqual(preleves(), [6000], 'seule la mise en service a été prélevée');
});

test('Page du site, avant l\'envoi : la commande ne part plus, 60 € rendus tout de suite, Papote prévenu', async () => {
  const paul = await s.compte('Paul', 'paul.avant@exemple.fr');
  await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  const { code } = await commande(id);
  const avant = await surLeSite(paul.email, code);
  assert.deepStrictEqual(avant.json.annulation, { partie: false, montant: 6000, enAttente: false });
  const dejaRecus = mailsA(PAPOTE).length;
  const r = await surLeSite(paul.email, code, true);
  assert.deepStrictEqual([r.json.etat, r.json.remboursement, r.json.montant], ['annulee', 'fait', 6000]);
  const c = await commande(id);
  assert.strictEqual(c.expedition, 'annulee');
  assert.deepStrictEqual(rembourses(), [6000]);
  assert.ok(mailsA(PAPOTE).length > dejaRecus, 'Papote est prévenu');
  assert.ok(mailsA(paul.email).some((m) => /annul/i.test(m)), 'le client reçoit la confirmation');
});

test('Page du site, premier prélèvement pas encore confirmé par la banque : annulée, et rendu si l\'argent arrive quand même', async () => {
  const paul = await s.compte('Paul', 'paul.attente@exemple.fr');
  await a.tablettePreparee();
  const { session, abonnement: id } = await a.commanderEtPayer({ email: paul.email, sepaEnAttente: true });
  const { code, expedition } = await commande(id);
  assert.strictEqual(expedition, 'paiement-en-attente');
  assert.strictEqual((await surLeSite(paul.email, code)).json.annulation.enAttente, true);
  assert.strictEqual((await surLeSite(paul.email, code, true)).json.etat, 'annulee');
  assert.strictEqual((await commande(id)).expedition, 'annulee');
  s.avancer(4);
  s.stripe.banqueAccepte(session);
  await s.calme();
  assert.deepStrictEqual(rembourses(), [6000]);
  assert.strictEqual((await commande(id)).expedition, 'annulee');
});

test('Page du site, après les 30 jours : résiliation habituelle, à la fin du mois', async () => {
  const paul = await s.compte('Paul', 'paul.apres@exemple.fr');
  const { id, code } = await recue(paul);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  s.avancer(5);
  const avant = await surLeSite(paul.email, code);
  assert.strictEqual(avant.json.annulation, undefined);
  const r = await surLeSite(paul.email, code, true);
  assert.strictEqual(r.json.etat, 'resilie');
  assert.ok(r.json.le > Date.now());
  assert.deepStrictEqual(rembourses(), []);
});

test('« Résilier » dans l\'appli sur un écran resté ouvert pendant les 30 jours : annulé aussi ; après un décès, 60 jours pour rendre', async () => {
  const paul = await s.compte('Paul', 'paul.appli@exemple.fr');
  const { id, fid } = await recue(paul);
  s.avancer(5);
  const r = await s.appeler('resilierAbonnement', { fid, motif: 'deces' }, paul);
  await s.calme();
  assert.deepStrictEqual([r.annulee, r.remboursement, r.montant], [true, 'au-retour', 6000]);
  const c = await commande(id);
  assert.strictEqual(abo(id).status, 'canceled');
  assert.strictEqual(c.motif, 'deces');
  assert.ok(Math.abs((c.restitution.avant.toMillis() - Date.now()) / s.JOUR - 60) < 1.5, 'délai de retour du décès');
  await rendue(id);
  await s.calme();
  assert.deepStrictEqual(rembourses(), [6000]);
});

test('« Arrêter » depuis l\'admin avant l\'envoi : refusé, il faut annuler la commande', async () => {
  const paul = await s.compte('Paul', 'paul.admin@exemple.fr');
  await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  const { fid } = await commande(id);
  assert.ok(fid);
  await assert.rejects(s.appeler('resilierAbonnement', { fid, commande: id, par: 'papote' }, a.TANGUY), /annulez plutôt la commande/);
  assert.strictEqual(abo(id).cancel_at || null, null);
});

test('Changement d\'avis sans le chargeur ni son câble, carte expirée : 10 € retirés des 60 €, le reste est rendu', async () => {
  const paul = await s.compte('Paul', 'paul.chargeur@exemple.fr');
  const { id, fid } = await recue(paul);
  s.avancer(5);
  await s.appeler('retracter', { fid }, paul);
  s.stripe.carteExpiree(id);
  const r = await rendue(id, ['chargeur', 'cable']);
  await s.calme();
  assert.deepStrictEqual(r, { ok: true, montant: 1000, retenue: 1000, erreur: null });
  const c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'rendue');
  assert.deepStrictEqual([c.remboursement.statut, c.remboursement.montant], ['fait', 5000]);
  assert.deepStrictEqual(rembourses(), [5000]);
  assert.deepStrictEqual(preleves(), [6000], 'rien n\'est prélevé en plus');
  assert.match(corpsMail(paul.email, /tablette/i), /10\s€ sont retirés de votre remboursement/);
});

test('Changement d\'avis sans la tablette : la somme à rendre couvre une partie, seul le reste est prélevé', async () => {
  const paul = await s.compte('Paul', 'paul.manque@exemple.fr');
  const { id, fid } = await recue(paul);
  s.avancer(5);
  await s.appeler('retracter', { fid }, paul);
  const r = await rendue(id, ['tablette']);
  await s.calme();
  assert.strictEqual(r.retenue, 6000);
  assert.deepStrictEqual(rembourses(), []);
  assert.deepStrictEqual(preleves(), [6000, r.montant - 6000]);
  assert.strictEqual((await commande(id)).remboursement.montant, 0);
});

// Tablette pas revenue après un changement d'avis, carte refusée : les 60 € sont gardés, le reste est à prélever.
async function resteRefuse(prenom) {
  const paul = await s.compte(prenom, `${prenom.toLowerCase()}.reste@exemple.fr`);
  const { id, fid } = await recue(paul);
  s.avancer(5);
  await s.appeler('retracter', { fid }, paul);
  s.stripe.carteExpiree(id);
  const r = await rendue(id, ['tablette']);
  await s.calme();
  assert.deepStrictEqual([r.ok, r.montant, r.retenue], [false, 15000, 6000]);
  const c = await commande(id);
  assert.deepStrictEqual([c.restitution.statut, c.remboursement.montant], ['echec', 0]);
  return { paul, id };
}

test('« Matériel reçu » retouché après une carte refusée : seul le reste est prélevé, jamais plus de 150 € en tout', async () => {
  const { paul, id } = await resteRefuse('Rene');
  // Même carte : encore refusé, la somme gardée ne change pas.
  assert.deepStrictEqual((({ ok, retenue }) => [ok, retenue])(await rendue(id, ['tablette'])), [false, 6000]);
  await s.calme();
  assert.strictEqual((await commande(id)).remboursement.montant, 0);
  s.stripe.carteChangee(id);
  const r = await rendue(id, ['tablette']);
  await s.calme();
  assert.deepStrictEqual(r, { ok: true, montant: 15000, retenue: 6000, erreur: null });
  assert.deepStrictEqual(preleves(), [6000, 9000]);
  assert.deepStrictEqual(rembourses(), []);
  const c = await commande(id);
  assert.deepStrictEqual([c.restitution.statut, c.restitution.erreur, c.remboursement.statut, c.remboursement.montant], ['rendue', undefined, 'fait', 0]);
  assert.match(corpsMail(paul.email, /bien reçu votre colis/), /60\s€ sont retirés de votre remboursement\. Le prélèvement du reste \(90\s€\) est lancé/);
});

test('Tablette retrouvée après la carte refusée : les 60 € gardés sont rendus, moins ce qui manque vraiment', async () => {
  const { id } = await resteRefuse('Luc');
  const r = await rendue(id, ['chargeur', 'cable'], ['tablette']);
  await s.calme();
  assert.deepStrictEqual(r, { ok: true, montant: 1000, retenue: 1000, erreur: null });
  assert.deepStrictEqual([rembourses(), preleves()], [[5000], [6000]]);
  const c = await commande(id);
  assert.deepStrictEqual([c.remboursement.statut, c.remboursement.montant, c.restitution.manquants], ['fait', 5000, ['chargeur', 'cable']]);
});

test('Tout retrouvé après la carte refusée : les 60 € sont rendus en entier', async () => {
  const { id } = await resteRefuse('Marc');
  await rendue(id, [], ['tablette']);
  await s.calme();
  const c = await commande(id);
  assert.deepStrictEqual([rembourses(), preleves()], [[6000], [6000]]);
  assert.deepStrictEqual([c.restitution.statut, c.restitution.manquants, c.restitution.retenue, c.restitution.montant], ['rendue', undefined, undefined, undefined]);
});

test('« Matériel reçu » retouché en oubliant un élément déjà noté manquant : refusé, la somme due reste notée', async () => {
  const { id } = await resteRefuse('Jean');
  const du = await commande(id);
  await assert.rejects(rendue(id), /Déjà noté manquant et pas encore payé : tablette/);
  await assert.rejects(rendue(id, ['chargeur']), /pas encore payé : tablette/);
  await assert.rejects(rendue(id, ['chargeur'], ['cable']), /pas encore payé : tablette/);
  await assert.rejects(rendue(id, [], ['autre']), /Éléments retrouvés invalides/);
  await s.calme();
  const c = await commande(id);
  assert.deepStrictEqual([c.restitution, c.remboursement], [du.restitution, du.remboursement]);
  assert.deepStrictEqual([rembourses(), preleves()], [[], [6000]]);
});

test('Réponse de Stripe perdue après le prélèvement du reste : « Matériel reçu » retouché ne prélève pas deux fois', async () => {
  const paul = await s.compte('Paul', 'paul.perdue@exemple.fr');
  const { id, fid } = await recue(paul);
  s.avancer(5);
  await s.appeler('retracter', { fid }, paul);
  const vrai = s.stripe.api.paymentIntents.create;
  s.stripe.api.paymentIntents.create = async (...x) => { await vrai(...x); throw new Error('socket hang up'); };
  try { assert.strictEqual((await rendue(id, ['tablette'])).ok, false); } finally { s.stripe.api.paymentIntents.create = vrai; }
  await s.calme();
  assert.strictEqual((await rendue(id, ['tablette'])).ok, true);
  await s.calme();
  assert.deepStrictEqual([preleves(), rembourses()], [[6000, 9000], []]);
});

test('Remboursement déjà fait à la main dans Stripe : le retour se termine sans erreur ni deuxième remboursement', async () => {
  const paul = await s.compte('Paul', 'paul.main@exemple.fr');
  const { id, fid } = await recue(paul);
  await s.appeler('retracter', { fid }, paul);
  const pi = [...s.stripe.etat.paiements.values()][0];
  await s.stripe.api.refunds.create({ payment_intent: pi.id });
  await rendue(id);
  await s.calme();
  const c = await commande(id);
  assert.deepStrictEqual([c.remboursement.statut, c.remboursement.montant], ['fait', 6000]);
  assert.deepStrictEqual(rembourses(), [6000]);
});

test('Remboursement refusé plus tard par la banque du client : de nouveau à faire, Papote prévenu', async () => {
  const paul = await s.compte('Paul', 'paul.refus@exemple.fr');
  const { id, fid } = await recue(paul);
  await s.appeler('retracter', { fid }, paul);
  await rendue(id);
  await s.calme();
  assert.strictEqual((await commande(id)).remboursement.statut, 'fait');
  s.stripe.remboursementRefuse(s.stripe.etat.remboursements[0]);
  await s.calme();
  assert.strictEqual((await commande(id)).remboursement.statut, 'echec');
  assert.ok(mailsA(PAPOTE).some((m) => /Remboursement refusé par la banque/.test(m)));
});

test('Abonnement pris dans l\'appli (tablette déjà là), premier prélèvement refusé par la banque : tout s\'arrête et chacun est prévenu', async () => {
  const julie = await s.compte('Julie', 'julie.refus@exemple.fr');
  const t = await a.tablettePreparee();
  const { id: offerte } = await s.appeler('gestionCommandeOfferte', { nom: 'Mamie B', formule: 'sim', tablette: t.fiche }, a.TANGUY);
  await a.preparerEtEnvoyer(offerte, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await s.appeler('gestionFamilleOfferte', { fid, offerte: false, recupere: false }, a.TANGUY);
  const { url } = await s.appeler('creerPaiement', { fid, formule: 'sim', tablette: 'incluse' }, julie);
  const session = url.split('/').pop();
  const { abonnement: id } = s.stripe.payerSession(session, { email: julie.email, sepaEnAttente: true });
  await s.calme();
  const [avantJulie, avantPapote] = [mailsA(julie.email).length, mailsA(PAPOTE).length];
  s.avancer(4);
  s.stripe.banqueRefuse(session);
  await s.calme();
  const c = await commande(id);
  assert.deepStrictEqual([abo(id).status, c.expedition, c.annulation], ['canceled', 'annulee', 'sepa-refuse']);
  assert.ok(![...s.stripe.etat.factures.values()].some((f) => f.status === 'open'), 'plus de facture à payer');
  assert.notStrictEqual((await famille(fid)).abonnement.statut, 'actif');
  assert.ok(mailsA(julie.email).length > avantJulie && mailsA(PAPOTE).length > avantPapote);
});

test('Code promo limité à la mise en service : les mois et le dernier mois gardent leur prix', async () => {
  s.stripe.etat.coupons.set('AMIS', { id: 'AMIS', object: 'coupon', percent_off: 100, duration: 'forever', applies_to: { products: ['prod_mise_en_service'] } });
  const paul = await s.compte('Paul', 'paul.promo@exemple.fr');
  const { id, fid } = await recue(paul, { coupon: 'AMIS' });
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  s.avancer(3);
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.dernierMois.montant, 2990);
  assert.ok(!require('../abonnement').materielOffert(c), 'le matériel non rendu reste dû');
});
