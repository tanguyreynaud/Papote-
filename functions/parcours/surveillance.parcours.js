// Surveillance (surveillance.js, 04/12) sur l'émulateur, avec les vraies fonctions : Tanguy apprend ce qui casse
// avant la famille. Tablette muette 24 h, alerte reçue par aucun téléphone (et l'e-mail de secours à la famille),
// impayé, e-mails bloqués, battements, page santé et carte « État de Papote » de l'admin.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA } = require('./commun');

brancher();

const PAPOTE = 'contact@mapapote.fr';
const surv = () => s.lire('interne/surveillance');
const etat = async () => Object.fromEntries((await s.appeler('gestionDonnees', {}, a.TANGUY)).etat.lignes.map((l) => [l.sujet, l]));

async function famille() {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const fid = await a.installer(julie, t, { nom: 'Mamie Rose' });
  await s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY);
  await a.rejoindre(paul, fid);
  await s.calme();
  s.notifications.length = 0;
  s.boite.length = 0;
  return { fid, t, julie, paul };
}

// La page santé, appelée comme le ferait Google.
async function pageSante() {
  const r = { code: null, corps: null, set() {}, status(c) { this.code = c; return this; }, send(x) { this.corps = x; } };
  await require('../surveillance').pageSante(s.db)({}, r);
  return r;
}

test('battements : les deux tâches notent leur passage, la page santé dit « ok », la carte de l\'admin est verte', async () => {
  await famille();
  await s.tache('alertesTablettes');
  await s.fonctions.tachesHoraires.run({ scheduleTime: new Date(Date.now()).toISOString() }).catch(() => null);
  const b = (await surv()).battements;
  assert.ok(b.alertesTablettes && b.tachesHoraires, JSON.stringify(b));
  assert.deepStrictEqual(await pageSante().then((r) => [r.code, r.corps]), [200, 'ok']);
  const e = await etat();
  assert.deepStrictEqual(Object.keys(e), ['taches', 'tablettes', 'notifications', 'courriels', 'paiements', 'ia', 'incidents', 'sauvegarde']);
  for (const sujet of ['taches', 'tablettes', 'notifications', 'paiements', 'ia']) assert.strictEqual(e[sujet].etat, 'ok', `${sujet} : ${e[sujet].texte}`);
  s.erreurs.length = 0;
});

test('tablette muette : la famille d\'abord (1 h 10), Tanguy à 24 h, une seule fois', async () => {
  const { fid, t } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  await tablette.update({ lastOnline: new Date(Date.now() - 2 * 3600e3) });
  await s.tache('alertesTablettes');
  await s.tache('bilanSurveillance');
  assert.strictEqual(s.notifications.filter((n) => n.type === 'alerte').length, 1, 'la famille est prévenue');
  assert.deepStrictEqual(mailsA(PAPOTE), [], 'Tanguy : rien encore, la famille s\'en occupe');
  assert.strictEqual((await etat()).tablettes.etat, 'attention');

  await tablette.update({ lastOnline: new Date(Date.now() - 25 * 3600e3) });
  await s.tache('alertesTablettes');
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), ['Tablette de la famille Mamie Rose muette depuis 25 heures']);
  await s.tache('bilanSurveillance');
  assert.strictEqual(mailsA(PAPOTE).length, 1, 'pas un e-mail par heure');
  const e = await etat();
  assert.strictEqual(e.tablettes.etat, 'panne');
  assert.match(e.tablettes.texte, /1 tablette muette depuis plus de 24 h/);
});

test('alerte « ne répond plus » reçue par aucun téléphone : e-mail de secours aux responsables et e-mail à Tanguy', async () => {
  const { fid, t, julie } = await famille();
  s.reglages.telephones = false;
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).update({ lastOnline: new Date(Date.now() - 2 * 3600e3) });
  await s.tache('alertesTablettes');
  await s.calme();
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), ['Alerte sans aucun téléphone : famille Mamie Rose']);
  assert.ok(mailsA(julie.email).some((x) => /ne répond plus/.test(x)), `e-mail de secours à la responsable : ${JSON.stringify(s.boite.map((m) => [m.a, m.sujet]))}`);
  const avant = s.boite.length;
  await s.tache('bilanSurveillance');
  assert.strictEqual(s.boite.length, avant, 'une seule fois');
  assert.strictEqual((await etat()).notifications.etat, 'panne');
});

test('impayé : un e-mail à Tanguy au premier refus, puis à la pause, rien entre les deux', async () => {
  const { fid } = await famille();
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'impaye' });
  await s.tache('bilanSurveillance');
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), ['Famille Mamie Rose : paiement refusé']);
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'suspendu' });
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), ['Famille Mamie Rose : paiement refusé', 'Famille Mamie Rose : Papote en pause pour impayé']);
  assert.strictEqual((await etat()).paiements.etat, 'panne');
});

test('Brevo en panne : la page santé passe au rouge (Google prévient), le bilan réessaie à l\'heure suivante', async () => {
  const { fid } = await famille();
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'impaye' });
  s.reglages.mailsEnPanne = 5;
  await s.tache('bilanSurveillance');
  s.erreurs.length = 0;
  assert.deepStrictEqual(mailsA(PAPOTE), []);
  assert.deepStrictEqual(await pageSante().then((r) => [r.code, r.corps]), [503, 'en panne : courriels']);
  s.reglages.mailsEnPanne = 0;
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), ['Famille Mamie Rose : paiement refusé']);
});

test('surveillance des tablettes arrêtée depuis 1 h : e-mail ; tâches horaires arrêtées : page santé rouge', async () => {
  await famille();
  await s.db.doc('interne/surveillance').set({ battements: {
    alertesTablettes: s.Timestamp.fromMillis(Date.now() - 3600e3), tachesHoraires: s.Timestamp.fromMillis(Date.now() - 3 * 3600e3),
  } }, { merge: true });
  assert.deepStrictEqual(await pageSante().then((r) => r.code), 503);
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), ['La surveillance des tablettes ne tourne plus']);
  assert.strictEqual((await etat()).taches.etat, 'panne');
});
