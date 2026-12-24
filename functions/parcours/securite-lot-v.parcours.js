// Passe sécurité du lot v (10/12) : « celui qui paie » (payeurUid) ne doit protéger que celui qui paie VRAIMENT.
// Avant le correctif : l'ancien payeur restait noté après « Payer à la place », après une reprise par un autre
// responsable, et redevenait responsable protégé en revenant dans la famille avec une vieille commande.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, commande } = require('./commun');

brancher();

const famille = (fid) => s.lire(`families/${fid}`);

// Julie installe, Paul paie (commande reliée à la main) : payeurUid = Paul, Julie principale.
async function julieInstallePaulPaie() {
  const paul = await s.compte('Paul', 'paul.sec@exemple.fr');
  const julie = await s.compte('Julie', 'julie.sec@exemple.fr');
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.commandeDAvant(id);
  const t = { serie: 'INCONNUE', tabletUid: 'tablette-sec', callsUid: 'appels-sec' };
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await a.rejoindre(paul, fid);
  await s.calme();
  const { code } = await commande(id);
  await s.appeler('rattacherCommande', { fid, code: `${code.slice(0, 4)}-${code.slice(4)}` }, julie);
  await s.calme();
  const fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  assert.strictEqual(fam.createdBy, julie.uid);
  assert.strictEqual(fam.payeurUid, paul.uid, 'départ : Paul noté comme celui qui paie');
  return { paul, julie, fid, id };
}

test('« Payer à la place » : Léa paie, Paul n\'est plus noté comme celui qui paie', async () => {
  const { paul, julie, fid } = await julieInstallePaulPaie();
  const lea = await s.compte('Lea', 'lea.sec@exemple.fr');
  await a.rejoindre(lea, fid);
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid, lea.uid] });
  const { url } = await s.appeler('payerALaPlace', { fid }, lea);
  s.stripe.mettreSaCarte(url.split('/').pop(), { nom: 'Léa Durand' });
  await s.calme();
  const fam = await famille(fid);
  assert.strictEqual(fam.createdBy, lea.uid, 'Léa paie et devient principale');
  assert.ok(fam.admins.includes(julie.uid));
  assert.notStrictEqual(fam.payeurUid, paul.uid, 'Paul ne paie plus : il ne doit plus être protégé');
});

test('reprise par la principale après l\'arrêt, puis l\'ancien payeur revient : ni protégé, ni responsable d\'office', async () => {
  const { paul, julie, fid, id } = await julieInstallePaulPaie();
  // Tablette reçue depuis plus de 30 jours : avant, « Résilier » annule la commande (conditions de vente, article 6).
  await a.preparerEtEnvoyer(id, await a.tablettePreparee());
  s.avancer(40);
  s.stripe.finirEssai(id);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual((await famille(fid)).abonnement.statut, 'resilie');
  const { url } = await s.appeler('creerPaiement', { fid, formule: 'sim', tablette: 'incluse' }, julie);
  s.stripe.payerSession(url.split('/').pop(), { email: julie.email, nom: 'Julie Martin' });
  await s.calme();
  let fam = await famille(fid);
  assert.strictEqual(fam.abonnement.statut, 'actif');
  assert.notStrictEqual(fam.payeurUid, paul.uid, 'Julie paie maintenant : Paul ne doit plus être protégé');

  // Julie retire Paul (permis par les règles s'il n'est plus noté comme payeur) ; plus tard elle le réinvite.
  await s.db.doc(`families/${fid}`).update({ admins: (fam.admins || []).filter((u) => u !== paul.uid), payeurUid: s.FieldValue.delete() });
  await s.db.doc(`families/${fid}/members/${paul.uid}`).delete();
  await s.calme();
  await a.entrerParInvitation(paul, fid);
  await s.calme();
  fam = await famille(fid);
  assert.ok(!(fam.admins || []).includes(paul.uid), 'l\'ancien payeur revient en simple proche');
  assert.notStrictEqual(fam.payeurUid, paul.uid, 'et pas protégé par une vieille commande');
});

// Page Stripe du client (carte, adresse de facturation, moyen de paiement) et mandat SEPA : à celui qui paie seulement
// (Tanguy, 10/12). Avant : tout responsable l'ouvrait et voyait la carte du payeur.
test('page Stripe et prélèvement SEPA : seulement celui qui paie, et ça suit « Payer à la place »', async () => {
  const { paul, julie, fid } = await julieInstallePaulPaie();
  const pasLui = /Seule la personne qui paie/;
  // Julie a installé et reste principale, mais c'est Paul qui paie.
  await assert.rejects(s.appeler('portailClient', { fid }, julie), pasLui);
  await assert.rejects(s.appeler('passerAuSepa', { fid }, julie), pasLui);
  assert.ok((await s.appeler('portailClient', { fid }, paul)).url);
  assert.ok((await s.appeler('passerAuSepa', { fid }, paul)).url);
  // Léa paie à sa place : la page passe à elle, Paul ne l'ouvre plus.
  const lea = await s.compte('Lea', 'lea.portail@exemple.fr');
  await a.rejoindre(lea, fid);
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid, lea.uid] });
  const { url } = await s.appeler('payerALaPlace', { fid }, lea);
  s.stripe.mettreSaCarte(url.split('/').pop(), { nom: 'Léa Durand' });
  await s.calme();
  assert.ok((await s.appeler('portailClient', { fid }, lea)).url);
  await assert.rejects(s.appeler('portailClient', { fid }, paul), pasLui);
  await assert.rejects(s.appeler('portailClient', { fid }, julie), pasLui);
  // Les factures restent visibles de tous les responsables.
  assert.ok(Array.isArray((await s.appeler('facturesFamille', { fid }, paul)).factures));
});
