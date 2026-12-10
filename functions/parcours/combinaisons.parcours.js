// États qui se croisent (4e passe « états de transition », 10/12) : décès déclaré puis abonnement gardé, pause
// hospitalisation vue par l'appli, tablette déclarée en panne puis abonnement arrêté (avec ou sans décès).

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);
const mailsComplets = (email) => s.boite.filter((m) => m.a === email);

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

const panne = (id, extra = {}) => s.appeler('gestionStock', {
  action: 'remplacer', commande: id, element: 'tablette', raison: 'panne', motif: 'écran noir', ...extra,
}, a.TANGUY);

test('décès déclaré puis « Garder l\'abonnement » : plus rien de deuil (alertes, appli, chat), un arrêt plus tard est ordinaire', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const { id, fid } = await familleAbonnee(paul, julie);
  await s.appeler('resilierAbonnement', { fid, motif: 'deces' }, julie);
  await s.calme();
  assert.deepStrictEqual((await famille(fid)).fin, { etat: 'deces' });

  // Erreur (ce n'était pas le bon proche) : Julie garde l'abonnement.
  assert.deepStrictEqual(await s.appeler('annulerResiliation', { fid }, julie), { ok: true });
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.motif, undefined, 'motif « deces » effacé');
  assert.ok(c.decesAnnule && c.decesAnnule.le, 'trace gardée');
  assert.notStrictEqual(s.stripe.etat.abonnements.get(id).metadata.motif, 'deces');
  assert.strictEqual((await famille(fid)).fin, undefined, 'l\'appli ne voit plus de deuil');
  const { famillesEnPause } = require('../alertes');
  assert.ok(!(await famillesEnPause(s.db, Date.now())).has(fid), 'les alertes de tablette repartent');

  // Arrêt ordinaire plus tard : 30 jours pour rendre la tablette, pas 60, et pas d'e-mail de condoléances.
  s.boite.length = 0;
  const { le } = await s.appeler('resilierAbonnement', { fid }, julie);
  await s.calme();
  assert.ok(mailsComplets(paul.email).every((m) => !/condoléances/.test(m.texte)));
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  const jours = ((await commande(id)).restitution.avant.toMillis() - Date.now()) / s.JOUR;
  assert.ok(jours > 25 && jours <= 31, `30 jours (reste ${jours.toFixed(1)})`);
});

test('pause hospitalisation : l\'appli la connaît (families/{fid}.fin) jusqu\'à « Reprendre »', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  const jusqua = Date.now() + 20 * s.JOUR;
  await s.appeler('pauseHospitalisation', { commande: id, jusqua }, a.TANGUY);
  await s.calme();
  const fin = (await famille(fid)).fin;
  assert.strictEqual(fin.etat, 'hospitalisation');
  assert.ok(Math.abs(fin.jusqua - jusqua) < 1000, JSON.stringify(fin));
  await s.appeler('pauseHospitalisation', { commande: id, jusqua: null }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await famille(fid)).fin, undefined);
});

test('panne puis arrêt : pas de nouvelle tablette, « Matériel reçu » clôt la panne', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await panne(id);
  await s.calme();
  assert.deepStrictEqual((await famille(fid)).fin, { etat: 'panne' });
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  const neuve = await a.tablettePreparee();
  await assert.rejects(panne(id, { nouveau: neuve.fiche, ancienneRecue: true }), /Abonnement arrêté : pas de nouvelle tablette.*Matériel reçu/);
  assert.ok(!(await s.lire(`stock/${neuve.fiche}`)).commande, 'la neuve reste au stock');
  await s.appeler('tabletteRendue', { commande: id, manquants: [] }, a.TANGUY);
  await s.calme();
  const c = await commande(id);
  assert.strictEqual(c.restitution.statut, 'rendue');
  assert.strictEqual(c.remplacement.statut, 'sans-suite');
  assert.strictEqual((await famille(fid)).fin, undefined, 'plus « en panne, retour attendu »');
});

test('décès déclaré pendant une panne : pas de nouvelle tablette, même avant la date d\'arrêt', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const { id, fid } = await familleAbonnee(paul);
  await panne(id);
  await s.appeler('resilierAbonnement', { fid, motif: 'deces' }, paul);
  await s.calme();
  assert.deepStrictEqual((await famille(fid)).fin, { etat: 'deces' }, 'le deuil passe devant la panne');
  const neuve = await a.tablettePreparee();
  await assert.rejects(panne(id, { nouveau: neuve.fiche, ancienneRecue: true }), /Décès déclaré : pas de nouvelle tablette.*date d'arrêt/);
});
