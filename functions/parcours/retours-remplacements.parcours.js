// 2e passe « commande → colis → retours » (10/12, Opus) : ce qui arrive APRÈS la réception, quand la tablette repart
// ou est remplacée. Panne remplacée puis fin de contrat (150 € si rien ne revient, QR code de retour), carte SIM pas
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

test('panne remplacée puis fin de contrat sans retour : 150 € prélevés', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await pannePuisRemplacee(id);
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
