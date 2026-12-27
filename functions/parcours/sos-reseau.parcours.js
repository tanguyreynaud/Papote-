// SOS et perte de réseau, côté serveur (Tanguy, 03/11). Le SMS du SOS part de la tablette elle-même (carte SIM,
// android/SmsAlert.java) : ici, ce que fait le serveur. SOS décroché au 1er ou au 2e essai, « Refuser » sur l'app
// Android (deux fois, ou avec un faux jeton) ; tablette débranchée puis rebranchée, service de notifications en
// panne puis revenu, tâche des alertes lancée deux fois en même temps, abonnement fini.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');

brancher();

const alertes = () => s.notifications.filter((n) => n.type === 'alerte');
const alertesSos = () => alertes().filter((n) => /a appuyé sur SOS/.test(n.titre));
const journal = async () => (await s.appeler('gestionDonnees', {}, a.TANGUY)).alertes.map((x) => x.genre).sort();

// Famille offerte (jamais en pause) installée par Julie, Paul a rejoint, Marc attend l'accord : { fid, t, julie, paul, marc }.
async function famille() {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const marc = await s.compte('Marc', 'marc@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t);
  await s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY);
  await a.rejoindre(paul, fid);
  await a.rejoindre(marc, fid, { attente: true });
  await s.calme();
  s.notifications.length = 0;
  s.boite.length = 0;
  return { fid, t, julie, paul, marc };
}

// ---------- SOS ----------

test('SOS décroché au 1er essai : tous les proches acceptés sonnent, les autres téléphones s\'arrêtent, aucune alerte', async () => {
  const { fid, t, julie, paul } = await famille();
  const cid = await a.appelerDepuisLaTablette(t, { sos: 1 });
  const sonne = s.notifications.find((n) => n.type === 'appel' && n.cid === cid);
  assert.deepStrictEqual(sonne.uids.sort(), [julie.uid, paul.uid].sort(), 'Marc, pas encore accepté, ne sonne pas');
  // Paul décroche (app famille), puis raccroche.
  await s.db.doc(`families/${fid}/calls/${cid}`).update({ answer: { type: 'answer', sdp: 'v=0' }, state: 'accepted' });
  await s.calme();
  assert.ok(s.notifications.some((n) => n.type === 'fin' && n.cid === cid), 'les autres téléphones arrêtent de sonner');
  await s.db.doc(`families/${fid}/calls/${cid}`).update({ state: 'ended', endedAt: s.FieldValue.serverTimestamp() });
  await s.calme();
  assert.deepStrictEqual(alertes(), [], 'aucune alerte');
  assert.ok(!s.notifications.some((n) => n.type === 'manque'), 'pas d\'« appel manqué » pour un SOS décroché');
  assert.deepStrictEqual(await journal(), ['sos']);
  assert.deepStrictEqual(s.boite, [], 'aucun e-mail : des téléphones ont sonné');
});

test('SOS sans réponse au 1er essai, décroché au 2e : pas d\'alerte « personne n\'a répondu »', async () => {
  const { fid, t } = await famille();
  const c1 = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.db.doc(`families/${fid}/calls/${c1}`).update({ state: 'missed' });
  await s.calme();
  assert.deepStrictEqual(alertes(), [], '1er essai sans réponse : la tablette rappelle, rien à dire');
  const c2 = await a.appelerDepuisLaTablette(t, { sos: 2 });
  assert.ok(s.notifications.some((n) => n.type === 'appel' && n.cid === c2 && /^SOS/.test(n.nom)));
  await s.db.doc(`families/${fid}/calls/${c2}`).update({ answer: { type: 'answer', sdp: 'v=0' }, state: 'accepted' });
  await s.calme();
  await s.db.doc(`families/${fid}/calls/${c2}`).update({ state: 'ended' });
  await s.calme();
  assert.deepStrictEqual(alertesSos(), []);
  assert.deepStrictEqual(await journal(), ['sos'], 'un seul SOS compté, pas de « sans réponse »');
});

test('SOS refusé sur l\'app Android : un faux jeton est refusé, « Refuser » touché deux fois ne donne qu\'une alerte', async () => {
  const { fid, t, julie, paul } = await famille();
  const c1 = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.db.doc(`families/${fid}/calls/${c1}`).update({ state: 'missed' });
  await s.calme();
  const c2 = await a.appelerDepuisLaTablette(t, { sos: 2 });
  const { jeton } = await s.lire(`families/${fid}/calls/${c2}/prive/refus`);
  assert.ok(jeton, 'jeton d\'appel envoyé avec la sonnerie');

  const faux = await s.requete('refuserAppel', { corps: { fid, cid: c2, jeton: 'pas-le-bon' } });
  assert.strictEqual(faux.statut, 403);
  assert.strictEqual((await s.lire(`families/${fid}/calls/${c2}`)).state, 'ringing', 'l\'appel sonne toujours');

  const deux = await Promise.all([
    s.requete('refuserAppel', { corps: { fid, cid: c2, jeton } }),
    s.requete('refuserAppel', { corps: { fid, cid: c2, jeton } }),
  ]);
  assert.deepStrictEqual(deux.map((r) => r.statut), [204, 204]);
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}/calls/${c2}`)).state, 'declined');
  // Encore une fois, plus tard (notification restée à l'écran) : rien de neuf.
  assert.strictEqual((await s.requete('refuserAppel', { corps: { fid, cid: c2, jeton } })).statut, 204);
  await s.calme();
  assert.strictEqual(alertesSos().length, 1, 'une seule alerte « personne n\'a pu répondre »');
  assert.deepStrictEqual(alertesSos()[0].uids.sort(), [julie.uid, paul.uid].sort());
  assert.deepStrictEqual(await journal(), ['sos', 'sos-sans-reponse']);
});

// ---------- Perte de réseau et de courant ----------

test('tablette débranchée, rebranchée, débranchée de nouveau : une alerte par épisode, pas une toutes les 5 minutes', async () => {
  const { fid, t, julie } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  const MIN = 60e3;
  const debrancher = () => tablette.update({ lastOnline: new Date(Date.now()), battery: { charging: false, level: 80, unpluggedAt: new Date(Date.now() - 65 * MIN) } });
  // Débranchée depuis 20 minutes : rien (09/12, elle a pu juste déplacer la tablette).
  await tablette.update({ lastOnline: new Date(Date.now()), battery: { charging: false, level: 80, unpluggedAt: new Date(Date.now() - 20 * MIN) } });
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 0, 'moins d\'une heure : rien');
  // Plus d'une heure, mais le soir ou la nuit : rien ne sonne, l'épisode attend 8 h.
  await debrancher();
  require('../heures')._forcer(false);
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 0, 'le soir et la nuit : rien');
  assert.ok(!(await tablette.get()).get('alerteType'), 'épisode pas pris : il partira le matin');
  require('../heures')._forcer(true);
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 1, 'à 8 h, toujours débranchée : l\'alerte part');
  assert.match(alertes()[0].titre, /est débranchée/);
  assert.deepStrictEqual(alertes()[0].uids, [julie.uid], 'aux responsables');
  s.avancer(5 * MIN / s.JOUR);
  await tablette.update({ lastOnline: new Date(Date.now()) });
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 1, 'même épisode : pas de rappel');

  // Rebranchée : l'épisode se termine.
  await tablette.update({ lastOnline: new Date(Date.now()), battery: { charging: true, level: 81, unpluggedAt: null } });
  await s.tache('alertesTablettes');
  assert.strictEqual((await tablette.get()).get('alerteType'), null);
  assert.strictEqual(alertes().length, 1);
  // De nouveau débranchée le lendemain : nouvel épisode.
  s.avancer(1);
  await debrancher();
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 2);
  assert.deepStrictEqual(await journal(), ['debranchee', 'debranchee']);
});

test('service de notifications en panne au moment d\'alerter : l\'alerte repart au tour suivant, une seule fois', async () => {
  const { fid, t } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  await tablette.update({ lastOnline: new Date(Date.now() - 3 * 3600e3) });
  s.reglages.pushEnPanne = 1;
  await s.tache('alertesTablettes');
  // Papote le voit dans les journaux (logger.error) : attendu ici.
  assert.ok(s.erreurs.length === 1 && /alerte non envoyée/.test(s.erreurs[0]), JSON.stringify(s.erreurs));
  s.erreurs.length = 0;
  assert.strictEqual((await tablette.get()).get('alerteType') || null, null, 'épisode pas noté comme prévenu');
  assert.deepStrictEqual(alertes(), []);

  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 1, 'le tour suivant prévient');
  assert.match(alertes()[0].titre, /ne répond plus/);
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 1, 'puis plus rien pour cet épisode');
  assert.deepStrictEqual(await journal(), ['silence']);
});

test('tâche des alertes lancée deux fois en même temps (tour en retard) : une seule alerte « ne répond plus »', async () => {
  const { fid, t } = await famille();
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).update({ lastOnline: new Date(Date.now() - 3 * 3600e3) });
  await Promise.all([s.tache('alertesTablettes'), s.tache('alertesTablettes')]);
  await s.calme();
  assert.strictEqual(alertes().length, 1);
  assert.deepStrictEqual(await journal(), ['silence']);
});

test('abonnement fini : la tablette qui se tait (box coupée, rendue) ne déclenche plus d\'alerte', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email });
  await a.preparerEtEnvoyer(id, t);
  s.avancer(2);
  await a.afficherCode(t);
  const fid = await a.installer(paul, t);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual((await s.lire(`families/${fid}`)).abonnement.statut, 'resilie');
  s.notifications.length = 0;
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).update({ lastOnline: new Date(Date.now() - 3 * 3600e3), lastSeen: new Date(Date.now() - 5 * s.JOUR) });
  await s.tache('alertesTablettes');
  await s.tache('alerteMatin');
  assert.deepStrictEqual(alertes(), [], 'ni « ne répond plus », ni « pas vue »');
});

// ---------- Passe du 02/12 : notifications en panne pendant un appel ou un SOS, responsables partis ----------

const mailsA = (email) => s.boite.filter((m) => m.a === email).map((m) => m.sujet);

test('SOS alors que le service de notifications est en panne : e-mail de secours, puis la sonnerie repart sur tous les téléphones', async () => {
  const { t, julie, paul, marc } = await famille();
  s.reglages.pushEnPanne = 1;
  const cid = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.calme();
  // Papote le voit dans les journaux (logger.error) : attendu ici, une seule fois.
  assert.ok(s.erreurs.length === 1 && /notifications en panne/.test(s.erreurs[0]), JSON.stringify(s.erreurs));
  s.erreurs.length = 0;
  assert.deepStrictEqual(mailsA(julie.email), ['SOS de Mamie Emma : l\'appli n\'a fait sonner aucun téléphone']);
  assert.deepStrictEqual(mailsA(paul.email), ['SOS de Mamie Emma : l\'appli n\'a fait sonner aucun téléphone']);
  assert.deepStrictEqual(mailsA(marc.email), [], 'Marc, pas encore accepté, ne reçoit rien');
  // Le service est revenu : la reprise fait sonner les proches (app Android comprise, pas seulement les navigateurs).
  const sonneries = s.notifications.filter((n) => n.type === 'appel' && n.cid === cid);
  assert.ok(sonneries.length >= 1, 'la sonnerie est repartie');
  assert.deepStrictEqual([...sonneries[0].uids].sort(), [julie.uid, paul.uid].sort());
  assert.ok(s.notifications.some((n) => n.type === 'connexion' && n.cid === cid), 'l\'app Android reçoit de quoi décrocher');
  assert.ok((await journal()).includes('sans-telephone'));
});

test('SOS sans réponse et notifications en panne au moment de l\'alerte : « personne n\'a répondu » part par e-mail', async () => {
  const { fid, t, julie, paul } = await famille();
  const c1 = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.db.doc(`families/${fid}/calls/${c1}`).update({ state: 'missed' });
  await s.calme();
  const c2 = await a.appelerDepuisLaTablette(t, { sos: 2 });
  await s.calme();
  assert.deepStrictEqual(s.boite, [], 'les téléphones ont sonné : aucun e-mail jusque-là');
  s.reglages.pushEnPanne = 1;
  await s.db.doc(`families/${fid}/calls/${c2}`).update({ state: 'missed' });
  await s.calme();
  assert.ok(s.erreurs.length === 1 && /notifications en panne, alerte par e-mail/.test(s.erreurs[0]), JSON.stringify(s.erreurs));
  s.erreurs.length = 0;
  assert.deepStrictEqual(alertesSos(), [], 'la notification n\'est pas partie');
  assert.deepStrictEqual(mailsA(julie.email), ['SOS de Mamie Emma : l\'appli n\'a fait sonner aucun téléphone']);
  assert.deepStrictEqual(mailsA(paul.email), ['SOS de Mamie Emma : l\'appli n\'a fait sonner aucun téléphone']);
  assert.ok((await journal()).includes('sos-sans-reponse'), 'noté dans le journal des alertes');
});

test('un responsable qui a quitté la famille ne reçoit plus les alertes, et sort de la liste des responsables', async () => {
  const { fid, t, julie, paul } = await famille();
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid] });
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  await tablette.update({ lastOnline: new Date(Date.now()), battery: { charging: false, level: 80, unpluggedAt: new Date(Date.now() - 65 * 60e3) } });
  await s.tache('alertesTablettes');
  assert.deepStrictEqual([...alertes()[0].uids].sort(), [julie.uid, paul.uid].sort(), 'tant qu\'il est là, Paul est prévenu');

  // Paul quitte la famille lui-même (il n'a pas le droit de se retirer de la liste des responsables).
  await s.db.doc(`families/${fid}/members/${paul.uid}`).delete();
  await s.calme();
  assert.deepStrictEqual((await s.lire(`families/${fid}`)).admins, [], 'le serveur le retire de la liste');
  // Même si la liste n'avait pas été nettoyée (famille d'avant ce correctif) : il n'est plus prévenu.
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid, 'compte-inconnu'] });
  await tablette.update({ lastOnline: new Date(Date.now()), battery: { charging: true, level: 81, unpluggedAt: null } });
  await s.tache('alertesTablettes');
  s.avancer(1);
  s.notifications.length = 0;
  await tablette.update({ lastOnline: new Date(Date.now()), battery: { charging: false, level: 80, unpluggedAt: new Date(Date.now() - 65 * 60e3) } });
  await s.tache('alertesTablettes');
  assert.strictEqual(alertes().length, 1);
  assert.deepStrictEqual(alertes()[0].uids, [julie.uid], 'seule Julie, encore dans la famille');
});

test('quelqu\'un demande à rejoindre la famille : un ancien responsable parti n\'en est pas informé', async () => {
  const { fid, julie, paul } = await famille();
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid] });
  await s.db.doc(`families/${fid}/members/${paul.uid}`).delete();
  await s.calme();
  await s.db.doc(`families/${fid}`).update({ admins: [paul.uid] }); // liste restée telle quelle (famille d'avant)
  s.notifications.length = 0;
  s.boite.length = 0;
  const lea = await s.compte('Léa', 'lea@exemple.fr');
  await a.rejoindre(lea, fid, { attente: true });
  await s.calme();
  const demandes = s.notifications.filter((n) => /veut rejoindre/.test(n.titre || ''));
  assert.ok(demandes.length >= 1, 'les responsables sont prévenus');
  demandes.forEach((n) => assert.deepStrictEqual(n.uids, [julie.uid]));
  assert.deepStrictEqual(mailsA(paul.email), [], 'aucun e-mail à Paul, qui est parti');
  assert.deepStrictEqual(mailsA(julie.email), [], 'la notification est arrivée sur le téléphone de Julie : pas d\'e-mail en plus (09/12)');
  // Aucun téléphone ne reçoit les notifications : la demande part par e-mail, à Julie seulement.
  s.reglages.telephones = false;
  try {
    const marc = await s.compte('Marc', 'marc.demande@exemple.fr');
    await a.rejoindre(marc, fid, { attente: true });
    await s.calme();
  } finally { s.reglages.telephones = true; }
  assert.deepStrictEqual(mailsA(paul.email), [], 'toujours aucun e-mail à Paul');
  assert.strictEqual(mailsA(julie.email).filter((sujet) => /Marc veut rejoindre/.test(sujet)).length, 1, 'sans téléphone joint, Julie reçoit la demande par e-mail');
});

// ---------- Passe du 02/12 (2e tour) : conditions des appels qu'aucun scénario ne tenait ----------

const appelDe = (t, plus) => s.db.collection(`families/${t.fid}/calls`).add({
  callerUid: t.callsUid, callerName: 'Mamie Emma', calleeUid: null, calleeName: null,
  state: 'ringing', offer: null, answer: null, createdAt: s.FieldValue.serverTimestamp(), endedAt: null, ...plus,
});

test('appel ordinaire : sonnerie puis de quoi décrocher sur l\'app Android, une seule fois par proche', async () => {
  const { t, julie, paul } = await famille();
  const cid = await a.appelerDepuisLaTablette(t);
  const connexions = s.notifications.filter((n) => n.type === 'connexion' && n.cid === cid);
  assert.deepStrictEqual(connexions.map((n) => n.uids[0]).sort(), [julie.uid, paul.uid].sort(), 'une par proche, pas une par reprise de sonnerie');
  assert.ok(connexions.every((n) => typeof n.connexion === 'string' && n.connexion), 'avec le jeton de connexion');
  assert.deepStrictEqual(s.boite, []);
});

test('un proche appelé par son nom, même nommé « SOS » : appel ordinaire, pas un SOS', async () => {
  const { t, julie } = await famille();
  const ref = await appelDe(t, { calleeUid: julie.uid, calleeName: 'SOS' });
  await s.calme();
  const sonne = s.notifications.find((n) => n.type === 'appel' && n.cid === ref.id);
  assert.deepStrictEqual(sonne.uids, [julie.uid]);
  assert.strictEqual(sonne.nom, 'Mamie Emma', 'pas « SOS : … »');
  assert.strictEqual(sonne.urgence, undefined);
  assert.ok(!(await journal()).includes('sos'));
});

test('appel écrit déjà terminé (tablette qui rattrape son retard) : aucun téléphone ne sonne', async () => {
  const { t } = await famille();
  await appelDe(t, { state: 'ended' });
  await s.calme();
  assert.deepStrictEqual(s.notifications.filter((n) => n.type === 'appel'), []);
  assert.deepStrictEqual(s.boite, []);
});

test('appel manqué : un seul « appel manqué », même si la fiche de l\'appel est encore modifiée ensuite', async () => {
  const { fid, t } = await famille();
  const cid = await a.appelerDepuisLaTablette(t);
  const appel = s.db.doc(`families/${fid}/calls/${cid}`);
  await appel.update({ state: 'missed' });
  await s.calme();
  await appel.update({ endedAt: s.FieldValue.serverTimestamp() });
  await s.calme();
  await appel.update({ state: 'ended' });
  await s.calme();
  assert.strictEqual(s.notifications.filter((n) => n.type === 'manque' && n.cid === cid).length, 1);
});

test('appel ordinaire décroché puis raccroché : pas d\'« appel manqué »', async () => {
  const { fid, t } = await famille();
  const cid = await a.appelerDepuisLaTablette(t);
  const appel = s.db.doc(`families/${fid}/calls/${cid}`);
  await appel.update({ answer: { type: 'answer', sdp: 'v=0' }, state: 'accepted' });
  await s.calme();
  await appel.update({ state: 'ended', endedAt: s.FieldValue.serverTimestamp() });
  await s.calme();
  assert.deepStrictEqual(s.notifications.filter((n) => n.type === 'manque'), []);
  assert.strictEqual(s.notifications.filter((n) => n.type === 'fin' && n.cid === cid).length, 1, 'les autres téléphones s\'arrêtent, une fois');
});

// Passe notifications (10/12) : chez les autres, « X vous appelle » du navigateur est remplacée (web/sw.js) ; pas chez
// celui qui a répondu.
test('appel décroché par Julie : « fin » aussi pour les navigateurs des autres, pas pour elle', async () => {
  const { fid, t, julie, paul } = await famille();
  const cid = await a.appelerDepuisLaTablette(t);
  await s.db.doc(`families/${fid}/calls/${cid}`).update({ answer: { type: 'answer', sdp: 'v=0', uid: julie.uid, name: 'Julie' }, state: 'accepted' });
  await s.calme();
  const fins = s.notifications.filter((n) => n.type === 'fin' && n.cid === cid);
  assert.strictEqual(fins.length, 2, 'app Android de tous, puis navigateurs des autres');
  const navigateurs = fins.find((n) => n.nom);
  assert.ok(navigateurs && !navigateurs.uids.includes(julie.uid) && navigateurs.uids.includes(paul.uid));
  assert.strictEqual(navigateurs.fid, fid);
});

test('SOS décroché au 2e essai puis coupé (réseau) : pas d\'alerte « personne n\'a répondu »', async () => {
  const { fid, t } = await famille();
  const c1 = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.db.doc(`families/${fid}/calls/${c1}`).update({ state: 'missed' });
  await s.calme();
  const c2 = await a.appelerDepuisLaTablette(t, { sos: 2 });
  const appel = s.db.doc(`families/${fid}/calls/${c2}`);
  await appel.update({ answer: { type: 'answer', sdp: 'v=0' }, state: 'accepted' });
  await s.calme();
  // La tablette, qui a perdu le réseau, finit par noter l'appel « manqué » alors que quelqu'un avait décroché.
  await appel.update({ state: 'missed' });
  await s.calme();
  assert.deepStrictEqual(alertesSos(), [], 'quelqu\'un a décroché : pas d\'alerte');
  assert.deepStrictEqual(s.boite, []);
});

test('décroché et terminé dans la même écriture (appel très court) : ni « appel manqué », ni alerte SOS', async () => {
  const { fid, t } = await famille();
  const cid = await a.appelerDepuisLaTablette(t);
  await s.db.doc(`families/${fid}/calls/${cid}`).update({ answer: { type: 'answer', sdp: 'v=0' }, state: 'ended' });
  await s.calme();
  assert.deepStrictEqual(s.notifications.filter((n) => n.type === 'manque'), [], 'quelqu\'un avait décroché');

  const c1 = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.db.doc(`families/${fid}/calls/${c1}`).update({ state: 'missed' });
  await s.calme();
  const c2 = await a.appelerDepuisLaTablette(t, { sos: 2 });
  await s.db.doc(`families/${fid}/calls/${c2}`).update({ answer: { type: 'answer', sdp: 'v=0' }, state: 'missed' });
  await s.calme();
  assert.deepStrictEqual(alertesSos(), [], 'SOS décroché : pas d\'alerte « personne n\'a répondu »');
});
