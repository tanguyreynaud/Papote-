// 2e passe « commande → colis → retours » (10/12, Opus) : ce qui arrive APRÈS la réception, quand la tablette repart
// ou est remplacée. Panne remplacée puis fin de contrat (200 € si rien ne revient, QR code de retour), carte SIM pas
// rendue (ligne suspendue, tablette sans carte), panne en attente puis départ du client (plus de remplaçante), panne
// en attente avec son étiquette (la même sert à la fin de contrat), casse remplacée puis fin de contrat, changement
// d'avis sans la carte SIM (60 € rendus, 10 € prélevés), un payeur et deux familles, deux préparations qui prennent la
// même tablette.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA, commande } = require('./commun');
brancher();
const famille = (fid) => s.lire(`families/${fid}`);
const fiche = (t) => s.lire(`stock/${t.fiche}`);
const preleveMateriel = () => [...s.stripe.etat.paiements.values()].filter((p) => /non rendu/.test(p.description || ''));

async function familleAbonnee(acheteur) {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: acheteur.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(acheteur, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  return { id, fid, t };
}
async function remplacante() { const t = await a.tablettePreparee(); await a.simSurTablette(t); return t; }
async function pannePuisRemplacee(id) {
  const n = await remplacante();
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'panne', motif: 'écran noir' }, a.TANGUY);
  await s.appeler('gestionEtiquette', { commande: id, sens: 'retour' }, a.TANGUY);
  await s.calme();
  const colis = [...s.sendcloud.colis.values()].pop();
  colis.statut = 11;
  s.avancer(3);
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'panne', ancienneRecue: true }, a.TANGUY);
  await s.calme();
  return n;
}

test('panne remplacée puis fin de contrat sans retour : 200 € prélevés', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await pannePuisRemplacee(id);
  // Partie (« Colis déposé ») : restée chez Papote, elle ne serait pas prélevée (semaine-3e-agent.parcours.js).
  await s.appeler('gestionStock', { action: 'renvoyee', commande: id }, a.TANGUY);
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  s.avancer(31);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual(preleveMateriel().length, 1);
});

test('panne remplacée, résiliation 10 jours après : « Je renvoie la tablette » donne un QR', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await pannePuisRemplacee(id);
  await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  const r = await s.appeler('renvoyerTablette', { fid }, paul);
  assert.ok(r.qr, 'QR code du retour de fin de contrat');
  const c = await commande(id);
  assert.strictEqual(c.restitution.etiquette, c.etiquettes.retour.url);
  assert.strictEqual(c.etiquettes.retoursPasses.length, 1, 'l\'étiquette de la panne est rangée à part');
});

test('retour sans la carte SIM : 10 € et la ligne suspendue, la tablette sans carte', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid, t } = await familleAbonnee(paul);
  const sim = (await fiche(t)).simId;
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  const r = await s.appeler('tabletteRendue', { commande: id, manquants: ['sim'] }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await s.lire(`sims/${sim}`)).statut, 'suspendue');
  assert.strictEqual((await fiche(t)).simId, null);
});

test('panne en attente, client résilie et rend la tablette : plus de remplaçante envoyée', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  const n = await remplacante();
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'panne', motif: 'x' }, a.TANGUY);
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await commande(id)).remplacement.statut, 'sans-suite');
  await assert.rejects(s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'panne', ancienneRecue: true }, a.TANGUY),
    /déjà rendu : pas de tablette de remplacement/);
  assert.ok(!(await fiche(n)).commande, 'la remplaçante reste au stock');
});

test('panne remplacée : la nouvelle tablette entre dans la famille', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid, t } = await familleAbonnee(paul);
  const n = await pannePuisRemplacee(id);
  await a.afficherCode(n);
  await s.calme();
  const p = await s.lire(`pairings/${n.code}`);
  assert.deepStrictEqual([p.status, p.fid], ['confirmed', fid]);
  // Elle entre et s'allume : encore chez Papote tant que « Colis déposé » n'est pas touché (statut du 23/12).
  await a.entrerDansLaFamille(n);
  await a.allumer(n);
  await s.calme();
  assert.strictEqual((await fiche(n)).etat, 'envoyee');
  await s.appeler('gestionStock', { action: 'renvoyee', commande: id }, a.TANGUY);
  s.avancer(1);
  await a.allumer(n);
  await s.calme();
  assert.strictEqual((await fiche(n)).etat, 'chez-client');
  assert.strictEqual((await fiche(t)).etat, 'revenue');
});

test('changement d\'avis, tablette revenue sans carte SIM : 60 € rendus, 10 € prélevés, ligne suspendue', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  s.avancer(5);
  await s.appeler('retracter', { fid }, paul);
  await s.calme();
  const r = await s.appeler('tabletteRendue', { commande: id, manquants: ['sim'] }, a.TANGUY);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.remboursement.statut, 'fait');
  assert.strictEqual((await fiche(t)).simId, null);
});

test('panne en attente avec étiquette pas encore déposée, puis fin de contrat : la même étiquette sert', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  const n = await remplacante();
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'panne', motif: 'x' }, a.TANGUY);
  await s.appeler('gestionEtiquette', { commande: id, sens: 'retour' }, a.TANGUY);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.boite.length = 0;
  s.stripe.arreterALaDate(id);
  await s.calme();
  const c = await commande(id);
  const q = await s.appeler('renvoyerTablette', { fid }, paul);
  assert.strictEqual(q.etiquette, c.etiquettes.retour.url);
  assert.strictEqual(s.sendcloud.colis.size, 1);
});

test('casse remplacée puis fin de contrat : QR pour la nouvelle tablette', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  const n = await remplacante();
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'casse', motif: 'x' }, a.TANGUY);
  await s.appeler('gestionEtiquette', { commande: id, sens: 'retour' }, a.TANGUY);
  await s.calme();
  await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  const q = await s.appeler('renvoyerTablette', { fid }, paul);
  assert.ok(q.qr);
});

test('un payeur, deux mamies : il résilie l\'une, seule celle-là est attendue', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const A = await familleAbonnee(paul);
  const B = await familleAbonnee(paul);
  const { le } = await s.appeler('resilierAbonnement', { fid: B.fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(B.id);
  await s.calme();
  assert.ok(!(await commande(A.id)).restitution);
  assert.strictEqual((await commande(B.id)).restitution.statut, 'attendue');
  const q = await s.appeler('renvoyerTablette', { fid: B.fid }, paul);
  assert.ok(q.qr);
  await assert.rejects(s.appeler('renvoyerTablette', { fid: A.fid }, paul));
});

test('deux commandes préparées en même temps, même tablette choisie deux fois (deux onglets) : la 2e est refusée', async () => {
  const t = await a.tablettePreparee();
  await a.simSurTablette(t);
  const { abonnement: A } = await a.commanderEtPayer({ email: 'a@exemple.fr', nom: 'Anne Durand' });
  const { abonnement: B } = await a.commanderEtPayer({ email: 'b@exemple.fr' });
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: A } }, a.TANGUY);
  await assert.rejects(s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: B } }, a.TANGUY), /déjà prévue pour la commande .*Anne Durand/);
  assert.strictEqual((await fiche(t)).commande, A);
  // Retirée de A d'abord : elle peut aller à B.
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: '' } }, a.TANGUY);
  await s.appeler('gestionStock', { action: 'modifier', id: t.fiche, champs: { commande: B } }, a.TANGUY);
  assert.strictEqual((await fiche(t)).commande, B);
});

// Réponse de Tanguy (10/12) : commande annulée pendant que le colis roule, la tablette n'entre pas dans la famille et
// le mode d'emploi du retour attend le retrait du colis. Avant : elle entrait (abonnement arrêté) et l'e-mail partait
// alors que le client n'avait pas encore le colis.
test('annulée pendant que le colis roule : la tablette n\'entre pas, l\'e-mail de retour part au retrait, pas de 200 € avant', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  const fid = (await commande(id)).fid;
  await a.entrerParInvitation(paul, fid);
  s.boite.length = 0;
  await s.appeler('retracter', { fid }, paul);
  await s.calme();
  let c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'attendue');
  assert.strictEqual(c.restitution.mailAuRetrait, true);
  assert.ok(!mailsA(paul.email).some((m) => /rendre la tablette/.test(m)), 'pas de mode d\'emploi avant le retrait');
  assert.ok(s.boite.some((m) => /annulé sa commande/.test(m.sujet)), 'Papote est prévenu tout de suite');
  // Le colis arrive au relais, la tablette est branchée chez le proche : elle n'entre pas.
  s.avancer(2);
  await a.afficherCode(t);
  assert.notStrictEqual((await s.lire(`pairings/${t.code}`)).status, 'confirmed');
  // Retiré 3 jours plus tard : le mode d'emploi part, la date limite part de ce jour.
  s.avancer(1);
  await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
  await s.calme();
  c = await commande(id);
  assert.ok(c.restitution.mailLe);
  assert.ok(c.restitution.avant.toMillis() >= Date.now() + 29 * s.JOUR);
  assert.strictEqual(mailsA(paul.email).filter((m) => /rendre la tablette/.test(m)).length, 1);
});

test('annulée pendant que le colis roule, colis jamais retiré : ni rappel ni 200 €, « Matériel reçu » au retour', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  const fid = (await commande(id)).fid;
  await a.entrerParInvitation(paul, fid);
  await s.appeler('retracter', { fid }, paul);
  await s.calme();
  s.boite.length = 0;
  s.avancer(40);
  await s.tache('restitutions');
  await s.calme();
  assert.strictEqual(preleveMateriel().length, 0);
  assert.deepStrictEqual(mailsA(paul.email), []);
  await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'rendue');
  assert.strictEqual(c.remboursement.statut, 'fait');
});

// Tanguy, 29/12 : une tablette allumée AVANT d'être reliée attendait d'écrire son code suivant (un quart d'heure).
test('remplaçante déjà allumée quand on la choisit : elle entre tout de suite, avec le statut « chez Papote »', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  const n = await remplacante();
  await a.afficherCode(n);
  assert.strictEqual((await s.lire(`pairings/${n.code}`)).status, 'waiting');
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', nouveau: n.fiche, raison: 'casse', motif: 'x' }, a.TANGUY);
  await s.calme();
  const p = await s.lire(`pairings/${n.code}`);
  assert.strictEqual(p.status, 'confirmed');
  assert.strictEqual(p.fid, fid);
  assert.strictEqual(p.chezPapote, true);
  assert.strictEqual((await s.lire(`families/${fid}`)).chezPapote[n.code].stock, n.fiche);
});
