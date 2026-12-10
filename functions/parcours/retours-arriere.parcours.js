// 5e passe « états de transition » (10/12) : revenir en arrière d'un état, et ce qui part pendant un état de fin.
//   - panne déclarée puis la tablette remarche : rien ne permettait de revenir en arrière ;
//   - prélèvement refusé après un décès déclaré : plus de « la tablette se mettra en pause » sur les téléphones ;
//   - carte SIM sans réseau d'une famille en deuil : plus d'e-mail ni de ligne « À faire » « appeler le client ».

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande, mailsA } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);

// Famille abonnée depuis plus d'un mois (premier mois prélevé), adresse de Papote renseignée : { id, fid, t }.
async function familleAbonnee(acheteur, proche = acheteur) {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: acheteur.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(proche, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'actif');
  return { id, fid, t };
}

const panne = (id) => s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', raison: 'panne', motif: 'écran noir' }, a.TANGUY);

test('panne déclarée puis « La tablette remarche » : étiquette annulée, plus « en panne », alertes de retour, client prévenu', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid, t } = await familleAbonnee(paul);
  await panne(id);
  await s.appeler('gestionEtiquette', { commande: id, sens: 'retour' }, a.TANGUY);
  await s.calme();
  assert.deepStrictEqual((await famille(fid)).fin, { etat: 'panne' });
  const colis = (await commande(id)).etiquettes.retour.colis;
  s.boite.length = 0;

  const r = await s.appeler('gestionStock', { action: 'annulerPanne', commande: id }, a.TANGUY);
  assert.strictEqual(r.etiquette, 'annulee');
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.remplacement.statut, 'annule');
  assert.strictEqual(c.remplacement.annulePar, 'la tablette remarche');
  assert.strictEqual(c.etiquettes.retour, undefined, 'étiquette de retour retirée');
  assert.ok(s.sendcloud.colis.get(Number(colis)).annule, 'annulée chez Sendcloud');
  const fiche = await s.lire(`stock/${t.fiche}`);
  assert.strictEqual(fiche.etat, 'chez-client', 'plus « en retour » : les alertes « ne répond plus » repartent');
  assert.strictEqual(fiche.remplaceePour, undefined);
  assert.strictEqual((await famille(fid)).fin, undefined, 'l\'appli ne dit plus « en panne »');
  assert.deepStrictEqual(mailsA(paul.email), ['Gardez votre tablette Papote']);
  // Rejoué (double appui) : rien de plus.
  assert.strictEqual((await s.appeler('gestionStock', { action: 'annulerPanne', commande: id }, a.TANGUY)).deja, true);
  assert.deepStrictEqual(mailsA(paul.email), ['Gardez votre tablette Papote']);
  // Nouvelle panne plus tard : le parcours normal repart.
  await panne(id);
  await s.calme();
  assert.deepStrictEqual((await famille(fid)).fin, { etat: 'panne' });
});

test('panne : colis de retour déjà déposé, « La tablette remarche » refusé (elle revient)', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id } = await familleAbonnee(paul);
  await panne(id);
  await s.appeler('gestionEtiquette', { commande: id, sens: 'retour' }, a.TANGUY);
  const colis = (await commande(id)).etiquettes.retour.colis;
  s.sendcloud.colis.get(Number(colis)).statut = 3; // en route (déposé)
  await assert.rejects(s.appeler('gestionStock', { action: 'annulerPanne', commande: id }, a.TANGUY), /déjà déposé/);
  assert.strictEqual((await commande(id)).remplacement.statut, 'attente-retour');
});

test('prélèvement refusé après un décès déclaré : pas de notification « mise en pause », un e-mail sobre', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { id, fid } = await familleAbonnee(paul, julie);
  await s.appeler('resilierAbonnement', { fid, motif: 'deces' }, julie);
  await s.calme();
  s.boite.length = 0;
  s.notifications.length = 0;
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'impaye');
  assert.deepStrictEqual(s.notifications.filter((n) => n.abonnement === '1'), [], 'aucune notification');
  const mails = s.boite.filter((m) => m.a === paul.email);
  assert.deepStrictEqual(mails.map((m) => m.sujet), ['Un prélèvement Papote n\'a pas abouti']);
  assert.doesNotMatch(mails[0].texte, /pause/);
  assert.match(mails[0].texte, /Rien ne presse/);
});

test('prélèvement refusé sans décès : la notification et l\'e-mail d\'avant', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  s.boite.length = 0;
  s.notifications.length = 0;
  s.stripe.banqueRefusePrelevement(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'impaye');
  assert.strictEqual(s.notifications.filter((n) => n.abonnement === '1').length, 1);
  assert.ok(mailsA(paul.email).includes('Le paiement de Papote n\'a pas abouti'));
});

test('carte SIM sans réseau pendant un deuil : rien pour Papote (ni e-mail, ni « À faire »)', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { fid, t } = await familleAbonnee(paul);
  await s.appeler('resilierAbonnement', { fid, motif: 'deces' }, paul);
  await s.calme();
  const ref = `families/${fid}/members/${t.tabletUid}`;
  const T0 = Date.now();
  const rapport = async (minutes, service) => {
    await s.db.doc(ref).update({ sim: { iccid: '8933', operateur: 'Sosh', reseau: '4G', signal: 2, simReseau: '20801', service, vuLe: s.Timestamp.fromMillis(T0 + minutes * 60_000) }, lastOnline: s.FieldValue.serverTimestamp() });
    await s.calme();
  };
  s.boite.length = 0;
  await rapport(0, 'ok');
  for (const m of [30, 60, 90, 120, 150, 180]) await rapport(m, 'hors service');
  assert.deepStrictEqual(mailsA('contact@mapapote.fr').filter((x) => /Carte SIM/.test(x)), []);
  assert.deepStrictEqual((await s.appeler('gestionDonnees', {}, a.TANGUY)).simAFaire, []);
  await rapport(210, 'ok');
  assert.deepStrictEqual(mailsA('contact@mapapote.fr').filter((x) => /Carte SIM/.test(x)), [], 'pas de « revenue » non plus');
});
