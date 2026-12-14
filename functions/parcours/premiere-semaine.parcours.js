// La première semaine d'une vraie famille, côté serveur (passe du 10/12, avant la remise chez Mamie Emma le 13/12).
// Plusieurs proches en même temps : Julie (celle qui a payé, responsable), Paul invité par e-mail, Marc entré par le
// code famille (accepté par Julie), Léa responsable d'une AUTRE famille (Papi Jean) et invitée dans celle-ci.
// Jour par jour : inscriptions, premiers envois au même instant, envois vus ou pas, premier appel de Mamie à toute la
// famille (un seul décroche), appel manqué, SOS sans réponse puis « Je m'en occupe », tablette débranchée pendant que
// celle de l'autre famille ne répond plus, un proche qui s'en va (son anniversaire), « Une photo pour… ? », « n'a pas
// vu vos 3 derniers envois », la nuit, le récap du lundi. Ce qui est vérifié : chaque message part vers les bonnes
// personnes, avec la famille qui l'envoie (un proche de deux familles), et rien ne part en double ni la nuit.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher, mailsA } = require('./commun');

brancher();

const MIN = 60_000;
const HEURE = 60 * MIN;
const tri = (l) => [...l].sort();

// Minutes depuis minuit à Paris.
function minutesParis(ms = Date.now()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(ms)).split(':').map(Number);
  return h * 60 + m;
}
// Avance l'horloge jusqu'à la prochaine fois où il est `heure` h `minute` à Paris (le jour suivant si c'est passé).
function aLHeure(heure, minute = 0) {
  const ecart = ((heure * 60 + minute - minutesParis()) + 1440) % 1440 || 1440;
  s.avancer(ecart / 1440);
}

// Une famille payée sur le site et installée par `payeur` : { fid, t }.
async function familleAbonnee(payeur, nom) {
  const t = await a.tablettePreparee();
  const { abonnement } = await a.commanderEtPayer({ email: payeur.email });
  await a.preparerEtEnvoyer(abonnement, t);
  await a.afficherCode(t);
  const fid = await a.installer(payeur, t, { nom });
  return { fid, t };
}

// La tablette donne signe de vie (Sync.java) : en ligne, branchée, et Mamie l'a touchée ou non.
async function signe(fid, t, { touchee = false, branchee = true, debrancheeDepuis = null } = {}) {
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).set({
    lastOnline: new Date(Date.now()),
    ...(touchee ? { lastActive: new Date(Date.now()) } : {}),
    battery: branchee ? { charging: true, level: 65 } : { charging: false, level: 60, unpluggedAt: new Date(debrancheeDepuis) },
  }, { merge: true });
}

const notifs = (filtre) => s.notifications.filter(filtre);

// Un envoi daté à l'heure de la simulation (serverTimestamp donne l'heure réelle de l'émulateur, pas celle
// qu'a avancée s.avancer : « 3 envois sur 2 jours » ne se joue qu'avec la vraie date de chaque envoi).
async function envoiALHeure(proche, fid, type, texte = null) {
  const id = await a.envoyer(proche, fid, type, texte);
  await s.db.doc(`families/${fid}/posts/${id}`).update({ createdAt: new Date(Date.now()) });
  await s.calme();
  return id;
}

// Attend qu'une condition soit vraie (10 s au plus), sinon l'essai échoue avec ce message.
async function attendre(fn, message, delai = 10_000) {
  const fin = Date.now() + delai;
  while (!(await fn())) {
    if (Date.now() > fin) assert.fail(message);
    await new Promise((ok) => setTimeout(ok, 100));
  }
}

test('Première semaine : quatre proches, deux familles, chaque message va aux bonnes personnes et dit sa famille', async () => {
  // ---------- Jour 0, dimanche après-midi : la remise ----------
  aLHeure(15);
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const marc = await s.compte('Marc', 'marc@exemple.fr');
  const lea = await s.compte('Léa', 'lea@exemple.fr');
  const { fid, t } = await familleAbonnee(julie, 'Mamie Emma');
  // Léa a déjà sa famille (Papi Jean), dont elle est responsable.
  const { fid: fidB, t: tB } = await familleAbonnee(lea, 'Papi Jean');
  await signe(fid, t, { touchee: true });
  await signe(fidB, tB, { touchee: true });
  await s.calme();
  s.notifications.length = 0;
  s.boite.length = 0;

  // Paul et Léa invités par e-mail par Julie (web/js/compte.js inviteByEmail puis inviterParEmail).
  for (const p of [paul, lea]) {
    await s.db.doc(`families/${fid}/invitations/${p.email}`).set({
      email: p.email, fid, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: s.FieldValue.serverTimestamp(),
    });
    await s.appeler('inviterParEmail', { fid, email: p.email }, julie);
  }
  await s.calme();
  assert.strictEqual(mailsA(paul.email).length, 1, 'Paul reçoit son invitation');
  assert.strictEqual(mailsA(lea.email).length, 1, 'Léa reçoit son invitation');
  await a.entrerParInvitation(paul, fid);
  await a.entrerParInvitation(lea, fid);
  // Marc entre par le code famille : il attend l'accord d'un responsable, Julie seule est prévenue.
  await a.rejoindre(marc, fid, { attente: true });
  await s.calme();
  const demandes = notifs((n) => n.type === 'demande');
  assert.strictEqual(demandes.length, 1, 'une seule demande');
  assert.deepStrictEqual(demandes[0].uids, [julie.uid], 'aux responsables de la famille seulement');
  assert.strictEqual(demandes[0].fid, fid);
  await s.db.doc(`families/${fid}/members/${marc.uid}`).update({ status: 'active' });
  // « Vos informations » : l'anniversaire de Marc ajouté tout seul à l'agenda (web/js/famille.js ajouterMonAnniversaire).
  await s.db.doc(`families/${fid}/birthdays/membre-${marc.uid}`).set({ name: 'Marc', day: 16, month: 12, year: 1990, createdBy: marc.uid });
  await s.calme();

  // Le soir même, les quatre envoient en même temps. Mamie en voit deux.
  const envois = await Promise.all([
    a.envoyer(julie, fid, 'photo'), a.envoyer(paul, fid, 'message', 'Bienvenue Mamie !'),
    a.envoyer(marc, fid, 'photo'), a.envoyer(lea, fid, 'video'),
  ]);
  assert.strictEqual(new Set(envois).size, 4);
  s.avancer(10 * MIN / s.JOUR);
  for (const id of envois.slice(0, 2)) await s.db.doc(`families/${fid}/posts/${id}`).update({ seenAt: new Date(Date.now()) });
  await signe(fid, t, { touchee: true });
  await s.calme();

  // ---------- Jour 1 : Mamie appelle toute la famille, Paul décroche ----------
  aLHeure(10);
  await signe(fid, t, { touchee: true });
  s.notifications.length = 0;
  const c1 = await a.appelerDepuisLaTablette(t);
  const sonne = notifs((n) => n.type === 'appel' && n.cid === c1);
  assert.ok(sonne.length >= 1);
  assert.deepStrictEqual(tri(sonne[0].uids), tri([julie.uid, paul.uid, marc.uid, lea.uid]), 'les quatre proches sonnent');
  assert.ok(sonne.every((n) => n.fid === fid), 'chaque sonnerie dit sa famille (Léa en a deux)');
  await s.db.doc(`families/${fid}/calls/${c1}`).update({ answer: { type: 'answer', sdp: 'v=0', uid: paul.uid }, state: 'accepted' });
  await s.calme();
  const finWeb = notifs((n) => n.type === 'fin' && n.cid === c1 && n.titre);
  assert.strictEqual(finWeb.length, 1, '« Un autre proche a répondu » une fois');
  assert.deepStrictEqual(tri(finWeb[0].uids), tri([julie.uid, marc.uid, lea.uid]), 'pas chez Paul, qui a répondu');
  s.avancer(4 * MIN / s.JOUR);
  await s.db.doc(`families/${fid}/calls/${c1}`).update({ state: 'ended', endedAt: s.FieldValue.serverTimestamp() });
  await s.calme();
  assert.strictEqual(notifs((n) => n.type === 'manque').length, 0, 'appel décroché : pas d\'« appel manqué »');

  // Une heure plus tard, Mamie appelle Léa seule, qui ne répond pas.
  s.avancer(HEURE / s.JOUR);
  const c2 = await a.appelerDepuisLaTablette(t, { vers: lea });
  assert.deepStrictEqual(notifs((n) => n.type === 'appel' && n.cid === c2)[0].uids, [lea.uid]);
  await s.db.doc(`families/${fid}/calls/${c2}`).update({ state: 'missed', endedAt: s.FieldValue.serverTimestamp() });
  await s.calme();
  const manque = notifs((n) => n.type === 'manque' && n.cid === c2);
  assert.strictEqual(manque.length, 1);
  assert.deepStrictEqual(manque[0].uids, [lea.uid]);
  assert.strictEqual(manque[0].fid, fid, '« Rappeler » ouvrira la famille de Mamie Emma, pas celle de Papi Jean');

  // ---------- Jour 2 : SOS, personne ne répond aux deux essais, puis Marc « s'en occupe » ----------
  aLHeure(16);
  await signe(fid, t, { touchee: true });
  s.notifications.length = 0;
  const debutSos = Date.now();
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).set({ sos: { debut: debutSos, fin: null } }, { merge: true });
  const s1 = await a.appelerDepuisLaTablette(t, { sos: 1 });
  await s.db.doc(`families/${fid}/calls/${s1}`).update({ state: 'missed', endedAt: s.FieldValue.serverTimestamp() });
  await s.calme();
  const s2 = await a.appelerDepuisLaTablette(t, { sos: 2 });
  await s.db.doc(`families/${fid}/calls/${s2}`).update({ state: 'missed', endedAt: s.FieldValue.serverTimestamp() });
  await s.calme();
  const alerteSos = notifs((n) => n.type === 'alerte' && n.urgence === 'sos');
  assert.strictEqual(alerteSos.length, 1, 'une seule alerte « a appuyé sur SOS »');
  assert.deepStrictEqual(tri(alerteSos[0].uids), tri([julie.uid, paul.uid, marc.uid, lea.uid]));
  assert.strictEqual(alerteSos[0].fid, fid);
  assert.strictEqual(notifs((n) => n.type === 'manque').length, 0, 'un SOS n\'est jamais un « appel manqué »');
  const [pris, deja] = await Promise.all([
    s.appeler('sosJeMenOccupe', { fid, debut: debutSos }, marc),
    s.appeler('sosJeMenOccupe', { fid, debut: debutSos }, paul).catch((e) => ({ erreur: e.message })),
  ].map((p) => p.catch((e) => ({ erreur: e.message }))));
  assert.strictEqual([pris, deja].filter((r) => r.ok).length, 1, 'un seul « Je m\'en occupe » gagne');
  await s.db.doc(`families/${fid}/members/${t.tabletUid}`).set({ sos: { debut: debutSos, fin: 'pris' } }, { merge: true });
  await s.calme();

  // ---------- Jour 3 : tablette de Mamie débranchée, celle de Papi Jean ne répond plus ----------
  aLHeure(14);
  await signe(fid, t, { touchee: true, branchee: false, debrancheeDepuis: Date.now() - 70 * MIN });
  await s.db.doc(`families/${fidB}/members/${tB.tabletUid}`).set({ lastOnline: new Date(Date.now() - 3 * HEURE) }, { merge: true });
  s.notifications.length = 0;
  await s.tache('alertesTablettes');
  const alertes = notifs((n) => n.type === 'alerte' && !n.urgence);
  const pourA = alertes.filter((n) => n.fid === fid);
  const pourB = alertes.filter((n) => n.fid === fidB);
  assert.strictEqual(pourA.length, 1);
  assert.match(pourA[0].titre, /Mamie Emma est débranchée/);
  assert.deepStrictEqual(pourA[0].uids, [julie.uid], 'aux responsables de Mamie Emma seulement');
  assert.strictEqual(pourB.length, 1);
  assert.match(pourB[0].titre, /Papi Jean ne répond plus/);
  assert.deepStrictEqual(pourB[0].uids, [lea.uid]);
  // Rebranchée, et la tablette de Papi Jean revient.
  await signe(fid, t, { touchee: true });
  await signe(fidB, tB);
  await s.tache('alertesTablettes');
  await s.calme();

  // Marc quitte la famille (Mon profil) : son anniversaire ne reste pas sur la tablette de Mamie.
  const revAvant = (await s.lire(`families/${fid}`)).rev || 0;
  await s.db.doc(`families/${fid}/birthdays/main-anniv`).set({ name: 'Marc', day: 16, month: 12, createdBy: 'Julie' });
  await s.db.doc(`families/${fid}/members/${marc.uid}`).delete();
  // La suppression arrive au déclencheur par l'écoute de la base : on attend qu'elle soit passée.
  await attendre(async () => !(await s.lire(`families/${fid}/birthdays/membre-${marc.uid}`)), 'anniversaire de Marc retiré');
  await s.calme();
  assert.ok(!(await s.lire(`families/${fid}/birthdays/membre-${marc.uid}`)), 'anniversaire ajouté tout seul : parti avec lui');
  assert.ok(await s.lire(`families/${fid}/birthdays/main-anniv`), 'celui ajouté à la main par Julie reste');
  assert.ok(((await s.lire(`families/${fid}`)).rev || 0) > revAvant, 'la tablette relit l\'agenda');
  assert.deepStrictEqual(mailsA(marc.email).filter((m) => /ne faites plus partie/.test(m)), [], 'parti de lui-même : pas d\'e-mail');

  // ---------- Jours 3 à 5 : plus rien de Mamie, mais la tablette répond ----------
  // Paul envoie chaque jour ; rien n'est vu, la tablette n'est plus touchée.
  aLHeure(18);
  await signe(fid, t);
  s.notifications.length = 0;
  await envoiALHeure(paul, fid, 'photo');
  aLHeure(10);
  await signe(fid, t);
  await envoiALHeure(paul, fid, 'message', 'Tu as bien dormi ?');
  aLHeure(17);
  await signe(fid, t);
  await envoiALHeure(julie, fid, 'photo');
  aLHeure(18);
  await signe(fid, t);
  await signe(fidB, tB, { touchee: true });
  await s.tache('alerteNonVus');
  const nonVus = notifs((n) => n.type === 'alerte' && /n'a pas vu vos 3 derniers envois/.test(n.titre || ''));
  assert.strictEqual(nonVus.length, 1, '« n\'a pas vu vos 3 derniers envois », une fois');
  assert.strictEqual(nonVus[0].fid, fid);
  assert.deepStrictEqual(nonVus[0].uids, [julie.uid]);
  await s.tache('alerteNonVus');
  assert.strictEqual(notifs((n) => /n'a pas vu vos 3/.test(n.titre || '')).length, 1, 'pas deux fois pour le même épisode');

  // ---------- La nuit : la tablette ne se signale que toutes les 2 h, rien ne sonne ----------
  aLHeure(23, 30);
  await signe(fid, t);
  await signe(fidB, tB);
  s.notifications.length = 0;
  aLHeure(2);
  await s.tache('alertesTablettes');
  assert.deepStrictEqual(notifs((n) => n.type === 'alerte'), [], 'la nuit, 2 h 30 sans nouvelle de la tablette : rien');

  // ---------- Lundi 8 h : le récap de Papote, sans erreur ----------
  aLHeure(8);
  await signe(fid, t);
  await signe(fidB, tB);
  await s.tache('gestionRecap');
  await s.calme();
});

test('« Une photo pour… ? » : un seul proche relancé par famille et par jour, et Léa relancée par chacune de ses familles avec la bonne', async () => {
  aLHeure(15);
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const lea = await s.compte('Léa', 'lea@exemple.fr');
  const { fid, t } = await familleAbonnee(julie, 'Mamie Emma');
  const { fid: fidB, t: tB } = await familleAbonnee(lea, 'Papi Jean');
  await a.rejoindre(lea, fid);
  await s.calme();
  // Huit jours sans rien recevoir (rappel à partir de 7 jours, Tanguy 14/12), tablettes en ligne et touchées.
  s.avancer(8);
  // Chaque famille a son heure du jour, tirée parmi trois (Tanguy, 14/12) : la tâche passe aux trois heures, comme en
  // ligne, et chaque famille n'a toujours qu'un seul rappel.
  aLHeure(9);
  const weekend = ['Sat', 'Sun'].includes(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short' }).format(new Date(Date.now())));
  s.notifications.length = 0;
  for (const h of weekend ? [10, 11, 12] : [17, 18, 19]) {
    aLHeure(h);
    await signe(fid, t, { touchee: true });
    await signe(fidB, tB, { touchee: true });
    await s.tache('relancesPhotos');
  }
  const relances = notifs((n) => n.relance === 'photo');
  const parFamille = (f) => relances.filter((n) => n.fid === f);
  assert.strictEqual(parFamille(fid).length, 1, 'un seul proche relancé chez Mamie Emma');
  assert.strictEqual(parFamille(fidB).length, 1, 'et un chez Papi Jean');
  assert.deepStrictEqual(parFamille(fidB)[0].uids, [lea.uid]);
  assert.match(parFamille(fidB)[0].titre, /^Papi Jean/);
  for (const n of relances) assert.match(n.titre, n.fid === fid ? /^Mamie Emma/ : /^Papi Jean/, 'chaque relance nomme sa famille');
});
