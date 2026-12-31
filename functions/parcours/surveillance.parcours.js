// Surveillance (surveillance.js, 04/12) sur l'émulateur, avec les vraies fonctions : Tanguy apprend ce qui casse
// avant la famille. Tablette muette 24 h, alerte reçue par aucun téléphone (et l'e-mail de secours à la famille),
// impayé, e-mails bloqués, battements, page santé et carte « État de Papote » de l'admin.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA } = require('./commun');

brancher();
// Le coupe-circuit des dépenses Google est réglé et Google envoie ses relevés (budget.js) : ces scénarios parlent
// d'autre chose. Sans relevé, sa ligne est rouge et un e-mail part : voir coupe-circuit.parcours.js.
test.beforeEach(() => s.db.doc('interne/budget').set({ periode: new Date(Date.now()).toISOString().slice(0, 7), cout: 3, plafond: 150, dernierAvis: Date.now() + 36 * 3600e3 }));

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
  assert.deepStrictEqual(Object.keys(e), ['taches', 'tablettes', 'notifications', 'courriels', 'paiements', 'ia', 'sms', 'services', 'credits', 'incidents', 'sauvegarde', 'maj', 'depenses']);
  assert.strictEqual(e.depenses.etat, 'ok', e.depenses.texte);
  assert.strictEqual(e.maj.etat, 'ok', e.maj.texte);
  for (const sujet of ['taches', 'tablettes', 'notifications', 'paiements', 'ia']) assert.strictEqual(e[sujet].etat, 'ok', `${sujet} : ${e[sujet].texte}`);
  s.erreurs.length = 0;
});

// La nuit, une tablette silencieuse 2 heures est normale (elle ne se réveille que toutes les 2 heures, alertes.js) :
// ces deux scénarios se jouent donc à midi, heure de Paris, quelle que soit l'heure où la CI tourne (rouges après
// minuit le 08/12).
function aMidi() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now())));
  s.avancer(((12 - h + 24) % 24) / 24);
}

test('tablette muette : la famille est prévenue (1 h 40) ; Tanguy ne reçoit rien, ni e-mail ni orange, même à 24 h', async () => {
  aMidi();
  const { fid, t } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  await tablette.update({ lastOnline: new Date(Date.now() - 2 * 3600e3) });
  await s.tache('alertesTablettes');
  await s.tache('bilanSurveillance');
  assert.strictEqual(s.notifications.filter((n) => n.type === 'alerte').length, 1, 'la famille est prévenue');
  assert.deepStrictEqual(mailsA(PAPOTE), [], 'Tanguy : rien encore, la famille s\'en occupe');
  assert.strictEqual((await etat()).tablettes.etat, 'ok', 'une famille : vert, rien à faire pour Tanguy');

  await tablette.update({ lastOnline: new Date(Date.now() - 25 * 3600e3) });
  await s.tache('alertesTablettes');
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), [], 'l\'affaire de la famille (Tanguy, 08/12)');
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), []);
  const e = await etat();
  assert.strictEqual(e.tablettes.etat, 'ok');
  assert.match(e.tablettes.texte, /1 ne répond plus \(les familles sont prévenues, rien à faire de votre côté\)/);
});

test('alerte « ne répond plus » reçue par aucun téléphone : e-mail de secours aux responsables, rien à Tanguy', async () => {
  aMidi();
  const { fid, t, julie } = await famille();
  s.reglages.telephones = false;
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).update({ lastOnline: new Date(Date.now() - 2 * 3600e3) });
  await s.tache('alertesTablettes');
  await s.calme();
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(julie.email).filter((x) => /ne répond plus/.test(x)), [], 'pas tout de suite : vers 3 h sans nouvelles (Tanguy, 14/12)');
  s.avancer(90 / 1440);
  await s.tache('alertesTablettes');
  await s.calme();
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), [], 'l\'affaire de la famille (Tanguy, 08/12)');
  assert.ok(mailsA(julie.email).some((x) => /ne répond plus/.test(x)), `e-mail de secours à la responsable : ${JSON.stringify(s.boite.map((m) => [m.a, m.sujet]))}`);
  const avant = s.boite.length;
  await s.tache('bilanSurveillance');
  assert.strictEqual(s.boite.length, avant, 'une seule fois');
  assert.strictEqual((await etat()).notifications.etat, 'ok', 'une famille : pas une panne des notifications');
});

test('impayé : rien pour Tanguy (relances, pause et arrêt se font seuls, 08/12), la ligne reste verte', async () => {
  const { fid } = await famille();
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'impaye' });
  await s.tache('bilanSurveillance');
  await s.db.doc(`families/${fid}`).update({ 'abonnement.statut': 'suspendu' });
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), []);
  const e = await etat();
  assert.strictEqual(e.paiements.etat, 'ok');
  assert.match(e.paiements.texte, /1 en pause : relances, pause et arrêt se font tout seuls/);
});

test('Brevo en panne : la page santé passe au rouge (Google prévient), le bilan réessaie à l\'heure suivante', async () => {
  await famille();
  // Un vrai sujet pour Tanguy : la sauvegarde du PC a échoué.
  await s.db.doc(require('../sauvegarde-alerte').DOCUMENT).set({ derniereReussie: new Date(Date.now() - 2 * 864e5), dernierEchec: new Date(Date.now() - 3600e3), erreur: 'G: absent' });
  s.reglages.mailsEnPanne = 5;
  await s.tache('bilanSurveillance');
  s.erreurs.length = 0;
  assert.deepStrictEqual(mailsA(PAPOTE), []);
  assert.deepStrictEqual(await pageSante().then((r) => [r.code, r.corps]), [503, 'en panne : courriels']);
  s.reglages.mailsEnPanne = 0;
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(mailsA(PAPOTE), ['La sauvegarde de la base a échoué']);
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

// ---------- Mises à jour des tablettes (maj-tablettes.js, 08/12) ----------
// Le soir du 08/12 : une version publiée pour les tablettes de test que personne ne reçoit, et rien ne le dit.

const recus = () => s.boite.filter((m) => m.a === PAPOTE);

// Une heure qui passe : la tablette donne son signe « en ligne » (avec ce qu'elle remonte), puis le bilan.
// plusTard : une vraie heure passe avant (le temps en ligne sans prendre la version se compte en heures d'horloge).
async function heure(tablette, champs, plusTard = false) {
  if (plusTard) s.avancer(1 / 24);
  await tablette.update({ lastOnline: new Date(Date.now()), ...champs });
  await s.tache('bilanSurveillance');
}

test('mise à jour : version de test que personne ne prend → rien pendant 6 h, puis UN e-mail qui dit quoi faire', async () => {
  const { fid, t } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  // T-003 : sur le canal normal sans le dire (version d'avant), à jour pour ce canal. La 121 est publiée en test.
  s.reglages.majStable = 120;
  s.reglages.majTest = 121;
  await heure(tablette, { appVersion: '2.99.120' });
  let e = await etat();
  assert.strictEqual(e.maj.etat, 'ok', e.maj.texte);
  assert.match(e.maj.texte, /en test : 2\.99\.121 sur 0/);
  assert.deepStrictEqual(mailsA(PAPOTE), []);
  // Six heures plus tard (la première vue de la version de test est vieillie), toujours personne.
  const releve = s.db.doc('interne/majTablettes');
  const p = (await releve.get()).get('publications');
  await releve.update({ publications: { ...p, test: { ...p.test, vueLe: Date.now() - 6 * 3600e3 - 1000 } } });
  await heure(tablette, { appVersion: '2.99.120' });
  let mails = recus();
  assert.strictEqual(mails.length, 1, JSON.stringify(mails.map((m) => m.sujet)));
  assert.match(mails[0].sujet, /La version de test 2\.99\.121 n'a été prise par aucune tablette/);
  assert.match(mails[0].texte, /Aucune tablette n'est sur le canal test/);
  assert.match(mails[0].texte, /demander à Claude de la donner à toutes les tablettes/);
  e = await etat();
  assert.strictEqual(e.maj.etat, 'panne');
  // L'heure d'après : pas un deuxième e-mail.
  await heure(tablette, { appVersion: '2.99.120' });
  assert.strictEqual(mailsA(PAPOTE).length, 1);
  // La version est donnée à toutes les tablettes et la tablette la prend : tout redevient vert.
  s.reglages.majStable = 121;
  await heure(tablette, { appVersion: '2.99.121' });
  e = await etat();
  assert.strictEqual(e.maj.etat, 'ok', e.maj.texte);
  assert.strictEqual(mailsA(PAPOTE).length, 1);
  s.erreurs.length = 0;
});

test('mise à jour : la tablette d\'un client en ligne ne prend pas la version → e-mail à la 6e heure, avec la raison qu\'elle donne', async () => {
  const { fid, t } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  s.reglages.majStable = 121;
  const maj = { canal: 'stable', code: 120, etat: 'Installation refusée par Android (5) : signature différente', etatLe: new Date() };
  for (let i = 0; i < 5; i++) await heure(tablette, { appVersion: '2.99.120', maj }, i > 0);
  assert.deepStrictEqual(mailsA(PAPOTE), [], '5 heures : elle a peut-être un appel en cours, le forfait presque vide…');
  assert.strictEqual((await etat()).maj.etat, 'attention');
  await heure(tablette, { appVersion: '2.99.120', maj }, true);
  const mails = recus();
  assert.strictEqual(mails.length, 1, JSON.stringify(mails.map((m) => m.sujet)));
  assert.match(mails[0].sujet, /Tablette de la famille Mamie Rose pas à jour : version 2\.99\.120 au lieu de 2\.99\.121/);
  assert.match(mails[0].texte, /Installation refusée par Android \(5\) : signature différente/);
  assert.match(mails[0].texte, /Mettre à jour maintenant/);
  assert.strictEqual((await etat()).maj.etat, 'panne');
  await heure(tablette, { appVersion: '2.99.120', maj });
  assert.strictEqual(mailsA(PAPOTE).length, 1, 'une seule fois par tablette et par version');
  // Elle finit par la prendre.
  await heure(tablette, { appVersion: '2.99.121', maj: { canal: 'stable', code: 121, etat: 'À jour', etatLe: new Date() } });
  assert.strictEqual((await etat()).maj.etat, 'ok');
  s.erreurs.length = 0;
});

test('mise à jour : tablette d\'avant, sans raison remontée → la dernière ligne « Mise à jour » de son journal est citée', async () => {
  const { fid, t } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  await s.db.doc(`families/${fid}/logs/${t.tabletUid}`).set({ lines: '08/12 19:00:00  Démarrage\n08/12 19:02:11  Mise à jour impossible après 3 essais : java.io.IOException: HTTP 404' });
  s.reglages.majStable = 121;
  for (let i = 0; i < 6; i++) await heure(tablette, { appVersion: '2.99.120' }, i > 0);
  const mails = recus();
  assert.strictEqual(mails.length, 1, JSON.stringify(mails.map((m) => m.sujet)));
  assert.match(mails[0].texte, /Dernière ligne de son journal : « 08\/12 19:02:11 +Mise à jour impossible après 3 essais/);
  s.erreurs.length = 0;
});

test('mise à jour : tablette éteinte → pas d\'e-mail ; fichiers de version en panne 3 heures → un e-mail', async () => {
  const { fid, t } = await famille();
  const tablette = s.db.doc(`families/${fid}/members/${t.tabletUid}`);
  s.reglages.majStable = 121;
  await tablette.update({ appVersion: '2.99.120', lastOnline: new Date(Date.now() - 40 * 60e3) });
  for (let i = 0; i < 8; i++) await s.tache('bilanSurveillance');
  assert.deepStrictEqual(recus().filter((m) => /pas à jour/.test(m.sujet)), []);
  assert.match((await etat()).maj.texte, /éteinte ou sans réseau la prendra à son retour/);
  s.reglages.majEnPanne = true;
  await s.tache('bilanSurveillance');
  await s.tache('bilanSurveillance');
  assert.deepStrictEqual(recus().filter((m) => /fichiers de version/.test(m.sujet)), []);
  await s.tache('bilanSurveillance');
  assert.strictEqual(recus().filter((m) => /Les fichiers de version des tablettes ne répondent plus/.test(m.sujet)).length, 1);
  s.erreurs.length = 0;
});

test('tâche du jour en erreur : relancée l\'heure d\'après ; deux fois de suite, un seul e-mail à Papote et la ligne rouge, puis oubliée', async () => {
  const { PLANNING, planifier } = require('../taches');
  const vraies = s.fonctions.tachesHoraires.taches;
  let panne = true;
  const passages = [];
  const f = planifier({ ...Object.fromEntries(Object.keys(PLANNING).map((nom) => [nom, async () => {}])),
    bilanSurveillance: vraies.bilanSurveillance,
    restitutions: async () => { passages.push(1); if (panne) throw new Error('base en panne'); } });
  const base0 = Date.parse(`${new Date(Date.now() + 2 * s.JOUR).toISOString().slice(0, 10)}T00:00:00Z`);
  // Heure pile de Paris, `jour` jours plus tard.
  const heure = (jour, h) => { const t = base0 + jour * s.JOUR + h * 3600e3; const d = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(t))) - h; return new Date(t - d * 3600e3).toISOString(); };
  const passer = (jour, h) => s.enFonction('tachesHoraires', () => f.run({ scheduleTime: heure(jour, h) }));
  s.boite.length = 0;
  await s.tache('alertesTablettes');
  await passer(0, 9);
  assert.strictEqual((await surv()).taches.rates.restitutions.n, 1);
  await passer(0, 10);
  await passer(0, 11);
  await passer(0, 12);
  assert.strictEqual(passages.length, 4, 'relancée à chaque heure');
  const alertes = s.boite.filter((m) => /Une tâche automatique échoue/.test(m.sujet));
  assert.strictEqual(alertes.length, 1, s.boite.map((m) => m.sujet).join(' | '));
  assert.strictEqual((await etat()).taches.etat, 'panne');
  panne = false;
  await passer(0, 13);
  await passer(0, 14);
  assert.strictEqual(passages.length, 5, 'réussie : plus relancée');
  assert.deepStrictEqual((await surv()).taches.rates, {});
  assert.strictEqual((await etat()).taches.etat, 'ok');
  await passer(1, 9);
  assert.strictEqual(passages.length, 6, 'le lendemain, à son heure');
  s.erreurs.length = 0;
});

// Tanguy, 25/12 : panne de Papote, toutes les familles auraient reçu « La tablette de Mamie ne répond plus ».
// Seuils du 29/12 : jamais sous 10 familles, puis la moitié du parc (panne-tablettes.js).
async function parc(n) {
  const familles = [];
  for (let i = 0; i < n; i += 1) {
    const julie = await s.compte(`Julie ${i}`, `julie${i}@exemple.fr`);
    const t = await a.tablettePreparee();
    await a.afficherCode(t);
    const fid = await a.installer(julie, t, { nom: `Mamie ${i}` });
    await s.appeler('gestionFamilleOfferte', { fid, offerte: true }, a.TANGUY);
    familles.push({ fid, ref: s.db.doc(`families/${fid}/members/${t.tabletUid}`) });
  }
  await s.calme();
  s.notifications.length = 0;
  return familles;
}
// Joue `minutes` minutes, un passage toutes les 5 min, les tablettes `vivantes` donnant des nouvelles.
// → { « titre » : [minutes depuis le début de chaque notification] }
async function jouer(minutes, vivantes = []) {
  const recues = {};
  for (let m = 0; m <= minutes; m += 5) {
    await Promise.all(vivantes.map(({ ref }) => ref.update({ lastOnline: new Date(Date.now()) })));
    s.notifications.length = 0;
    await s.tache('alertesTablettes');
    for (const x of s.notifications.filter((n) => n.type === 'alerte')) (recues[x.titre] ??= []).push(m);
    s.avancer(5 / 1440);
  }
  return recues;
}
const coupees = (familles, ecart = 0) => Promise.all(familles.map(({ ref }, i) => ref.update({ lastOnline: new Date(Date.now() - i * ecart * 60_000) })));
const nePlus = (i) => `La tablette de Mamie ${i} ne répond plus`;
const PANNE = 'Plusieurs tablettes ne donnent plus de nouvelles';

test('9 familles, toutes muettes ensemble : chacune reçoit l\'alerte habituelle à 1 h 40, sans retard', async () => {
  aMidi();
  const familles = await parc(9);
  await coupees(familles);
  assert.deepStrictEqual(await jouer(180), Object.fromEntries(familles.map((_, i) => [nePlus(i), [100]])));
});

test('10 familles : 4 muettes = alerte habituelle à l\'heure ; 5 (la moitié) = retenue, panne dite, puis alerte habituelle 3 h après', async () => {
  aMidi();
  const familles = await parc(10);
  await coupees(familles.slice(0, 4));
  assert.deepStrictEqual(await jouer(120, familles.slice(4)), Object.fromEntries([0, 1, 2, 3].map((i) => [nePlus(i), [100]])));
  // Tout revient ; le lendemain, 5 se taisent.
  await coupees(familles);
  await s.tache('alertesTablettes');
  aMidi();
  await coupees(familles);
  const r = await jouer(420, familles.slice(5));
  assert.deepStrictEqual(r, { [PANNE]: Array(5).fill(160), ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [nePlus(i), [340]])) });
});

test('panne de Papote (10 familles muettes ensemble) : la première n\'est pas annoncée ; la panne dite une fois ; tout revient, sauf une', async () => {
  aMidi();
  const familles = await parc(10);
  await coupees(familles, 4); // coupure à la même minute, derniers signes étalés sur un tour de 45 min
  await jouer(60);
  assert.strictEqual((await familles[9].ref.get()).get('alerteRetenue') == null, true, 'pas encore 1 h 40');
  assert.deepStrictEqual(await jouer(40), {}, 'aucune n\'est annoncée');
  assert.strictEqual((await familles[9].ref.get()).get('alerteType'), 'silence', 'Tanguy, lui, la voit');
  await s.tache('bilanSurveillance');
  assert.strictEqual(mailsA(PAPOTE).filter((m) => /en même temps/.test(JSON.stringify(m))).length, 1, 'Tanguy est prévenu : panne');
  assert.match(s.boite.map((m) => m.texte).join(' '), /tablettes sur 10, dans/, 'une tablette compte une fois, pas deux (compte des appels)');
  assert.deepStrictEqual(Object.entries(await jouer(75)).map(([t, l]) => [t, l.length]), [[PANNE, 10]]);
  // Fin de panne : neuf reviennent ; la dernière reste muette, sa famille reçoit l'alerte habituelle une heure après.
  const r = await jouer(90, familles.slice(1));
  assert.deepStrictEqual(Object.keys(r), [nePlus(0)]);
  assert.ok(r[nePlus(0)][0] >= 50 && r[nePlus(0)][0] <= 60, JSON.stringify(r));
  assert.strictEqual((await familles[1].ref.get()).get('alerteRetenue'), null);
});

test('lundi sans panne, avec le vrai suivi en base : chaque tâche du jour et le récap passent une seule fois (28/12 : récap reçu 3 fois)', async () => {
  const { PLANNING, planifier } = require('../taches');
  const passages = {};
  const f = planifier(Object.fromEntries(Object.keys(PLANNING).map((nom) => [nom, async () => { passages[nom] = (passages[nom] || 0) + 1; }])));
  // Dimanche 3 janvier 2027 à minuit (Paris) jusqu'au lundi 4 à 23 h.
  for (let i = 0; i < 48; i += 1) {
    if (i === 24) for (const nom of Object.keys(passages)) delete passages[nom];
    await s.enFonction('tachesHoraires', () => f.run({ scheduleTime: new Date(Date.parse('2027-01-02T23:00:00Z') + i * 3600e3).toISOString() }));
  }
  for (const [nom, quand] of Object.entries(PLANNING)) {
    if (typeof quand === 'string' || Array.isArray(quand) || quand.premier) continue;
    assert.strictEqual(passages[nom], 1, nom);
  }
  s.erreurs.length = 0;
});
