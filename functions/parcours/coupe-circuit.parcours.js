// Coupe-circuit des dépenses Google (budget.js) sur l'émulateur : la vraie fonction coupeCircuit reçoit de faux
// relevés du budget Google (le message Pub/Sub tel que Google l'envoie), avec la vraie transaction Firestore, le vrai
// comptage des familles et les vraies fonctions autour (voix, compteur de visites, appels, SOS, admin).
// Ce qui est prouvé ici (Tanguy, 21/12 : « ça doit vraiment être fiable ») :
//   - le plafond suit les familles qui paient ;
//   - au plafond : mode économie, la voix et le compteur de visites s'arrêtent, les appels et le SOS continuent ;
//   - « Relancer » de l'admin remet tout en route ; « J'ai vu » empêche la coupure totale ;
//   - la coupure totale n'arrive qu'au double du plafond ET sans réponse en 24 h ;
//   - la ligne « Dépenses Google » de l'admin dit où on en est, et rougit quand Google n'envoie plus rien.
// Rien n'est coupé en vrai : la simulation n'a pas internet, l'appel à Cloud Billing échoue toujours ici.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA } = require('./commun');

brancher();

const PAPOTE = 'contact@mapapote.fr';
// Le message de Google, champs réels (budgetDisplayName, costAmount, costIntervalStart, budgetAmount, currencyCode).
const mois = () => new Date(Date.now()).toISOString().slice(0, 7);
const avis = (cout, periode = mois()) => s.fonctions.coupeCircuit.run({ data: { message: { json: {
  budgetDisplayName: 'Papote', costAmount: cout, costIntervalStart: `${periode}-01T08:00:00Z`, budgetAmount: 150, budgetAmountType: 'SPECIFIED_AMOUNT', currencyCode: 'EUR',
} } } });
const budget = () => s.lire('interne/budget');
const ligne = async () => (await s.appeler('gestionDonnees', {}, a.TANGUY)).etat.lignes.find((l) => l.sujet === 'depenses');
const economie = require('../economie');
test.beforeEach(() => economie.oublier());

async function famille() {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await s.calme();
  s.voixFaites.length = 0;
  s.boite.length = 0;
  s.notifications.length = 0;
  return { julie, t, fid };
}
async function message(proche, fid, texte) {
  const ref = await s.db.collection(`families/${fid}/posts`).add({
    type: 'message', text: texte, authorUid: proche.uid, authorName: proche.prenom,
    createdAt: s.Timestamp.fromMillis(Date.now()), seenAt: null, hearts: 0, image: null,
  });
  await s.calme();
  return ref;
}
const visites = async () => ((await s.lire(`statistiques/${require('../statistiques').jourDeParis()}`)) || {}).visite || 0;

test('e-mail des 30 € refusé (envoi en panne) : l\'alerte repart au relevé suivant, une seule fois', async () => {
  const mail = require('../mail');
  const vrai = mail.envoyer;
  mail.envoyer = async () => { throw new Error('Simulation : Brevo refuse'); };
  try {
    await assert.rejects(avis(31), /Brevo refuse/);
  } finally {
    mail.envoyer = vrai;
  }
  assert.strictEqual((await budget()).palier, null, 'marche rendue');
  await avis(35);
  await avis(40);
  assert.strictEqual(mailsA(PAPOTE).length, 1);
  assert.match(mailsA(PAPOTE)[0], /atteint 35,00 €/);
  assert.strictEqual((await budget()).palier, 'alerte');
});

test('deux relevés en même temps : un seul e-mail', async () => {
  await Promise.all([avis(31), avis(31), avis(32)]);
  assert.strictEqual(mailsA(PAPOTE).length, 1);
});

test('le plafond suit les familles qui paient : 400 familles, 160 € reste un simple repère, sans coupure ; les offertes et les arrêtées ne comptent pas', async () => {
  const lot = s.db.batch();
  for (let i = 0; i < 400; i++) lot.set(s.db.doc(`families/payante-${i}`), { name: `F${i}`, abonnement: { statut: i % 10 ? 'actif' : 'impaye' } });
  await lot.commit();
  const autres = s.db.batch();
  for (let i = 0; i < 300; i++) autres.set(s.db.doc(`families/autre-${i}`), { name: `A${i}`, abonnement: { statut: ['offert', 'suspendu', 'resilie'][i % 3] } });
  await autres.commit();
  await s.calme();
  s.boite.length = 0;
  await avis(160);
  const b = await budget();
  assert.strictEqual(b.familles, 400);
  assert.strictEqual(b.plafond, 400);
  assert.strictEqual(b.economie, null);
  assert.deepStrictEqual(mailsA(PAPOTE), ['Papote : la facture Google Cloud du mois atteint 160,00 €'], 'un simple repère (20 % de 400 €), rien de coupé');
});

test('plafond atteint : mode économie. La voix et le compteur de visites s\'arrêtent, l\'appel et le SOS sonnent toujours', async () => {
  const { julie, t, fid } = await famille();
  // Avant : tout marche.
  const m1 = await message(julie, fid, 'Bonjour Mamie');
  assert.ok(s.voixFaites.includes(m1.path), 'voix créée en temps normal');
  await s.requete('compter', { query: { e: 'visite' }, corps: '{}' });
  assert.strictEqual(await visites(), 1);

  await avis(152);
  assert.ok((await budget()).economie, 'mode économie posé');
  assert.deepStrictEqual(mailsA(PAPOTE), ['MODE ÉCONOMIE : facture Google Cloud à 152,00 €']);
  assert.strictEqual(s.erreurs.length, 0, 'aucune tentative de coupure');

  // En pause : la voix (la tablette lira avec la sienne) et le compteur de visites.
  const m2 = await message(julie, fid, 'Tu vas bien ?');
  assert.ok(!s.voixFaites.includes(m2.path), 'pas de voix Google en mode économie');
  assert.ok((await m2.get()).exists, 'le message, lui, est bien arrivé');
  assert.strictEqual((await s.requete('compter', { query: { e: 'visite' }, corps: '{}' })).statut, 204);
  assert.strictEqual(await visites(), 1, 'visite non comptée');

  // Jamais en pause : l'appel de la tablette fait sonner le téléphone, le SOS aussi.
  s.notifications.length = 0;
  const cid = await a.appelerDepuisLaTablette(t, {});
  await s.calme();
  assert.ok(s.notifications.some((n) => n.fid === fid && n.uids.includes(julie.uid)), 'le téléphone de Julie sonne');
  await s.db.doc(`families/${fid}/calls/${cid}`).update({ state: 'missed' });
  await s.calme();
  s.notifications.length = 0;
  await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.calme();
  assert.ok(s.notifications.some((n) => n.fid === fid && /SOS/.test(JSON.stringify(n))), 'le SOS part');

  // L'admin le dit, avec le bouton.
  const l = await ligne();
  assert.strictEqual(l.etat, 'panne');
  assert.match(l.texte, /^Mode économie depuis le .* \(152 € ce mois-ci sur 150 €\)\. Les appels, le SOS, les photos et les mises à jour continuent\./);
  assert.deepStrictEqual(l.action, { nom: 'relancer', texte: 'Relancer (prochain arrêt à 225 €)' });

  // « Relancer » : tout repart, jusqu'au prochain arrêt.
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await assert.rejects(s.appeler('gestionBudget', { action: 'relancer' }, paul), /administrateur/);
  await assert.rejects(s.appeler('gestionBudget', { action: 'tout-effacer' }, a.TANGUY), /Action inconnue/);
  assert.deepStrictEqual(await s.appeler('gestionBudget', { action: 'relancer' }, a.TANGUY), { ok: true, fait: true, jusqua: 225 });
  const m3 = await message(julie, fid, 'À dimanche');
  assert.ok(s.voixFaites.includes(m3.path), 'la voix est revenue');
  await s.requete('compter', { query: { e: 'visite' }, corps: '{}' });
  assert.strictEqual(await visites(), 2);
  assert.strictEqual((await ligne()).etat, 'attention');
  await avis(226);
  assert.ok((await budget()).economie, 'repris au nouveau montant');
});

test('double du plafond : e-mail URGENT, « J\'ai vu » dans l\'admin empêche la coupure, même après 24 h', async () => {
  await avis(152);
  await avis(306);
  assert.match(mailsA(PAPOTE)[1], /URGENT : facture Google Cloud à 306,00 €, le double du plafond/);
  const l = await ligne();
  assert.match(l.texte, /Sans réponse de votre part, tout sera coupé le /);
  assert.deepStrictEqual(l.action, { nom: 'vu', texte: 'J\'ai vu, ne coupe pas' });
  assert.deepStrictEqual(await s.appeler('gestionBudget', { action: 'vu' }, a.TANGUY), { ok: true, fait: true });
  s.avancer(1.1);
  const periode = (await budget()).periode;
  await avis(400, periode);
  assert.strictEqual(s.erreurs.length, 0, 'aucune tentative de coupure');
  assert.match(mailsA(PAPOTE).at(-1), /^Rappel : facture Google Cloud à 400,00 €/);
  assert.match((await ligne()).texte, /Rien ne sera coupé tout seul ce mois-ci/);
});

test('double du plafond sans réponse : rien avant 24 h, puis la coupure est tentée (refusée ici : e-mail urgent, nouvel essai ensuite)', async () => {
  await avis(306);
  const periode = (await budget()).periode;
  assert.match(mailsA(PAPOTE)[0], /URGENT/);
  assert.ok((await budget()).economie, 'le mode économie est posé aussi');
  s.avancer(0.9);
  await avis(320, periode);
  assert.strictEqual(s.erreurs.length, 0, '21 h 36 après : pas de coupure');
  s.avancer(0.2);
  s.boite.length = 0;
  await avis(330, periode);
  assert.match(mailsA(PAPOTE)[0], /COUPE-CIRCUIT en cours/);
  assert.match(mailsA(PAPOTE)[1], /URGENT.*n'a pas pu couper/);
  assert.ok(s.erreurs.length === 2 && /coupure totale de la facturation/.test(s.erreurs[0]) && /n'a pas pu être désactivée/.test(s.erreurs[1]), JSON.stringify(s.erreurs));
  s.erreurs.length = 0; // attendu : pas d'internet dans la simulation
  assert.strictEqual((await budget()).urgence.coupeeLe, null, 'pas notée coupée : la coupure sera retentée');
  await avis(331, periode);
  assert.strictEqual(mailsA(PAPOTE).length, 4, 'nouvel essai, nouvel e-mail urgent');
  s.erreurs.length = 0;
});

test('nouveau mois : le mode économie s\'arrête seul, la voix revient', async () => {
  const { julie, fid } = await famille();
  await avis(152, '2026-11');
  assert.ok((await budget()).economie);
  await avis(0.3, '2026-12');
  assert.strictEqual((await budget()).economie, null);
  assert.match(mailsA(PAPOTE).at(-1), /nouveau mois, le mode économie est arrêté/);
  const m = await message(julie, fid, 'Bonne année');
  assert.ok(s.voixFaites.includes(m.path));
});

test('l\'admin rougit quand Google n\'a jamais envoyé de relevé, ou plus depuis 2 jours ; le bilan de l\'heure l\'écrit une fois', async () => {
  let l = await ligne();
  assert.strictEqual(l.etat, 'panne');
  assert.match(l.texte, /Google n'a encore envoyé aucun relevé/);
  await avis(12);
  l = await ligne();
  assert.strictEqual(l.etat, 'ok');
  assert.match(l.texte, /^12 € ce mois-ci sur 150 €\. Dernier relevé de Google le /);
  s.avancer(2.1);
  l = await ligne();
  assert.strictEqual(l.etat, 'panne');
  assert.match(l.texte, /Google n'a envoyé aucun relevé depuis 2 jours\. Le coupe-circuit ne surveille plus rien\./);
});

test('réglage Google jamais fait : le bilan de l\'heure l\'écrit à Tanguy une seule fois, puis plus rien une fois les relevés arrivés', async () => {
  await s.tache('bilanSurveillance');
  await s.tache('bilanSurveillance');
  const recus = s.boite.filter((m) => m.a === PAPOTE);
  assert.strictEqual(recus.length, 1, JSON.stringify(mailsA(PAPOTE)));
  assert.match(recus[0].texte, /Le coupe-circuit des dépenses Google ne reçoit aucun relevé/);
  assert.match(recus[0].texte, /docs\/surveillance\/COUPE-CIRCUIT\.md/);
  s.boite.length = 0;
  await avis(4);
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), []);
  s.erreurs.length = 0;
});
