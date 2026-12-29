// « Changer le payeur » dans l'admin (24/12) : la carte de l'ancien reste prélevée tant que le nouveau n'a pas ajouté la
// sienne. Il reçoit la demande, l'admin garde une ligne « À faire », et Papote sait quand l'ancienne carte est prélevée.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const PAPOTE = 'contact@mapapote.fr';
const famille = (fid) => s.lire(`families/${fid}`);
const sujets = (adresse) => s.boite.filter((m) => m.a === adresse).map((m) => m.sujet);
const cartes = async (client) => (await s.stripe.api.paymentMethods.list({ customer: client })).data.map((m) => m.id);
const adresse = async (id) => {
  const { aCommande, comptePreleve } = await s.appeler('gestionCommande', { commande: id }, a.TANGUY);
  return [aCommande, comptePreleve].map((x) => x && `${x.nom}, ${x.adresse}`);
};
const PAUL = 'Paul Martin, 3 rue des Lilas, 69006 Lyon';
const ligneAdmin = async (id) => (await s.appeler('gestionDonnees', {}, a.TANGUY)).commandes.find((c) => c.id === id).carteAttendue;

// Paul paie depuis un mois, Léa est dans la famille ; l'admin fait de Léa le payeur.
async function payeurChange(prenom = 'carte') {
  const paul = await s.compte('Paul', `paul.${prenom}@exemple.fr`);
  const lea = await s.compte('Lea', `lea.${prenom}@exemple.fr`);
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  await a.rejoindre(lea, fid);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  const client = (await famille(fid)).abonnement.stripeCustomerId;
  const carteDePaul = s.stripe.etat.clients.get(client).moyen.id;
  s.boite.length = 0;
  assert.deepStrictEqual(await adresse(id), [PAUL, PAUL], 'demandée à la commande, sans attendre NOVA');
  const r = await s.appeler('gestionChangerPayeur', { fid, uid: lea.uid, nom: 'Léa Durand' }, a.TANGUY);
  await s.calme();
  assert.deepStrictEqual(await adresse(id), [PAUL, PAUL], 'le compte de Paul est encore prélevé');
  assert.strictEqual(s.stripe.etat.clients.get(client).address, '', 'jamais l\'adresse de Paul sur une facture de Léa');
  assert.strictEqual(r.carte, true);
  return { paul, lea, id, fid, client, carteDePaul };
}

test('payeur changé : demande envoyée, ligne « À faire », Papote prévenu du mois prélevé chez l\'ancien, puis la carte ajoutée règle tout', async () => {
  const { paul, lea, id, fid, client, carteDePaul } = await payeurChange();
  assert.deepStrictEqual(sujets(lea.email), ['Ajoutez votre carte pour l\'abonnement Papote']);
  assert.deepStrictEqual(sujets(paul.email), []);
  assert.deepStrictEqual((await famille(fid)).carteAttendue, { commande: id, uid: lea.uid, ancien: 'Paul', ancienUid: paul.uid }, 'aucune adresse dans la famille');
  assert.match((await ligneAdmin(id)).texte, /Carte de Léa Durand pas encore ajoutée : celle de Paul Martin est encore prélevée/);
  // La page Stripe montrerait la carte de Paul : fermée jusque-là, comme le passage au prélèvement.
  await assert.rejects(s.appeler('portailClient', { fid }, lea), /Ajoutez d'abord votre carte/);
  await assert.rejects(s.appeler('passerAuSepa', { fid }, lea), /Ajoutez d'abord votre carte/);
  assert.deepStrictEqual(await cartes(client), [carteDePaul], 'pas retirée tout de suite : ce serait un impayé');

  // Double appui dans l'admin : pas de nouvelle note.
  const avant = (await commande(id)).carteAttendue.le;
  await s.appeler('gestionChangerPayeur', { fid, uid: lea.uid }, a.TANGUY);
  assert.strictEqual((await commande(id)).carteAttendue.le, avant);

  // Rappels à J+3 et J+10, jamais plus.
  s.boite.length = 0;
  for (let j = 0; j < 14; j += 1) { s.avancer(1); await s.tache('restitutions'); }
  await s.calme();
  assert.deepStrictEqual(sujets(lea.email), ['Rappel : ajoutez votre carte pour Papote', 'Rappel : ajoutez votre carte pour Papote']);

  // Le mois tombe : prélevé chez Paul, et Papote le sait.
  s.avancer(17);
  s.boite.length = 0;
  s.stripe.prelevementMensuel(id);
  await s.calme();
  const alertes = s.boite.filter((m) => m.a === PAPOTE && /prélevés chez l'ancien payeur/.test(m.sujet));
  assert.strictEqual(alertes.length, 1);
  assert.match(alertes[0].sujet, /29,90 € prélevés chez l'ancien payeur : Paul Martin/);
  assert.match((await ligneAdmin(id)).texte, /29,90 € prélevés chez Paul Martin/);

  // Léa ajoute sa carte.
  s.boite.length = 0;
  const { url } = await s.appeler('payerALaPlace', { fid }, lea);
  s.stripe.mettreSaCarte(url.split('/').pop(), { nom: 'Léa Durand' });
  await s.calme();
  assert.deepStrictEqual(await adresse(id), [PAUL, 'Léa Durand, 8 place Bellecour, 69002 Lyon'], 'les deux gardées');
  assert.strictEqual(s.stripe.etat.clients.get(client).address.line1, '8 place Bellecour', 'ses factures et son attestation');
  const restantes = await cartes(client);
  assert.strictEqual(restantes.length, 1);
  assert.notStrictEqual(restantes[0], carteDePaul);
  assert.strictEqual((await famille(fid)).carteAttendue, undefined);
  assert.strictEqual((await commande(id)).carteAttendue, undefined);
  assert.strictEqual(await ligneAdmin(id), null);
  assert.deepStrictEqual(sujets(lea.email), ['Vous payez maintenant l\'abonnement Papote']);
  assert.deepStrictEqual(sujets(paul.email), ['Vous ne payez plus l\'abonnement Papote']);
  assert.ok((await s.appeler('portailClient', { fid }, lea)).url);
  await assert.rejects(s.appeler('payerALaPlace', { fid }, lea), /déjà vous/);
  // Le mois suivant, plus d'alerte.
  s.avancer(31);
  s.boite.length = 0;
  s.stripe.prelevementMensuel(id);
  await s.calme();
  assert.deepStrictEqual(s.boite.filter((m) => /ancien payeur/.test(m.sujet)), []);
});

test('ancien payeur retiré de la famille (décès) : aucun e-mail ne lui part quand la carte est ajoutée', async () => {
  const { paul, lea, fid } = await payeurChange('deces');
  await s.db.doc(`families/${fid}/members/${paul.uid}`).delete();
  await s.calme();
  s.boite.length = 0;
  const { url } = await s.appeler('payerALaPlace', { fid }, lea);
  s.stripe.mettreSaCarte(url.split('/').pop(), { nom: 'Léa Durand' });
  await s.calme();
  assert.deepStrictEqual([sujets(paul.email), sujets(lea.email)], [[], ['Vous payez maintenant l\'abonnement Papote']]);
});

test('admin : renvoyer la demande, ou « C\'est déjà sa carte » ; un autre qu\'un admin ne peut pas', async () => {
  const { lea, id, fid } = await payeurChange('meme');
  await assert.rejects(s.appeler('gestionCartePayeur', { commande: id, action: 'deja' }, lea), /administrateur/);
  s.boite.length = 0;
  await s.appeler('gestionCartePayeur', { commande: id, action: 'renvoyer' }, a.TANGUY);
  assert.strictEqual(sujets(lea.email).length, 1);
  await s.appeler('gestionCartePayeur', { commande: id, action: 'deja' }, a.TANGUY);
  assert.strictEqual((await famille(fid)).carteAttendue, undefined);
  assert.strictEqual(await ligneAdmin(id), null);
  assert.ok((await s.appeler('portailClient', { fid }, lea)).url);
  await assert.rejects(s.appeler('gestionCartePayeur', { commande: id, action: 'renvoyer' }, a.TANGUY), /Plus aucune carte/);
});

test('matériel prélevé après l\'arrêt alors que la carte manque : chez l\'ancien, noté et Papote prévenu', async () => {
  const { lea, id, fid } = await payeurChange('materiel');
  const { le } = await s.appeler('resilierAbonnement', { fid }, lea);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.ok(await ligneAdmin(id), 'du matériel peut encore être prélevé : la ligne reste');
  s.boite.length = 0;
  await s.appeler('tabletteRendue', { commande: id, manquants: ['chargeur'] }, a.TANGUY);
  await s.calme();
  assert.ok(s.boite.some((m) => m.a === PAPOTE && /5 € prélevés chez l'ancien payeur : Paul Martin/.test(m.sujet)), JSON.stringify(s.boite.map((m) => m.sujet)));
  assert.strictEqual(await ligneAdmin(id), null, 'plus rien à prélever');
  const recue = s.boite.find((m) => m.a === lea.email && /bien reçu la tablette/.test(m.sujet));
  assert.match(recue.texte, /le prélèvement de 5 € est lancé chez Paul/);
});

test('décès déclaré alors que la carte manque : plus aucun rappel « Ajoutez votre carte » ; abonnement gardé, il repart', async () => {
  const { lea, fid } = await payeurChange('deuil');
  const rappels = async (jours) => {
    s.boite.length = 0;
    for (let j = 0; j < jours; j += 1) { s.avancer(1); await s.tache('restitutions'); }
    await s.calme();
    return sujets(lea.email).filter((x) => /ajoutez votre carte/i.test(x));
  };
  await s.appeler('resilierAbonnement', { fid, motif: 'deces' }, lea);
  await s.calme();
  assert.deepStrictEqual(await rappels(12), []);
  await s.appeler('annulerResiliation', { fid }, lea);
  await s.calme();
  assert.deepStrictEqual(await rappels(1), ['Rappel : ajoutez votre carte pour Papote']);
});
