// Notifications de l'appli web : chaque sujet d'alerte a sa place sur le téléphone (web/sw.js, data.groupe envoyé par
// functions/push.js). Avant le 09/12, toutes les alertes partageaient la place « alerte-tablette » : « Le paiement a
// échoué » disparaissait dès qu'arrivait « La tablette est débranchée ». Sans navigateur : sw.js joué avec un faux « self ».
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'web', 'sw.js'), 'utf8');

async function notifier(data) {
  const ecoutes = {};
  const vu = {};
  const faux = {
    addEventListener: (nom, f) => { ecoutes[nom] = f; },
    location: { origin: 'https://app.mapapote.fr', href: 'https://app.mapapote.fr/' },
    skipWaiting() {},
    clients: { claim() {}, matchAll: async () => [], openWindow: async () => {} },
    registration: { showNotification: async (titre, options) => { vu.titre = titre; vu.options = options; } },
  };
  new Function('self', 'caches', 'fetch', SRC)(faux, { open: async () => ({ addAll: async () => {}, put: async () => {} }), keys: async () => [] }, async () => { throw new Error('pas de réseau'); });
  let attente = Promise.resolve();
  ecoutes.push({ data: { json: () => ({ data }) }, waitUntil: (p) => { attente = p; } });
  await attente;
  return vu;
}

test('une alerte sans groupe garde la place des alertes de la tablette', async () => {
  const n = await notifier({ type: 'alerte', titre: 'La tablette de Mamie est débranchée', texte: 'Pensez à rebrancher son chargeur.' });
  assert.strictEqual(n.options.tag, 'alerte-tablette');
});

test('paiement, nouvelles et forfait ont chacun leur place', async () => {
  for (const groupe of ['alerte-paiement', 'alerte-nouvelles', 'alerte-forfait']) {
    const n = await notifier({ type: 'alerte', groupe, titre: 'T', texte: 't' });
    assert.strictEqual(n.options.tag, groupe);
  }
});

test('un groupe inconnu retombe sur la place des alertes de la tablette ; la relance photo garde la sienne', async () => {
  assert.strictEqual((await notifier({ type: 'alerte', groupe: 'autre', titre: 'T' })).options.tag, 'alerte-tablette');
  assert.strictEqual((await notifier({ type: 'alerte', groupe: 'alerte-paiement', relance: 'photo', titre: 'T' })).options.tag, 'relance-photo');
  assert.strictEqual((await notifier({ type: 'alerte', groupe: 'alerte-paiement', relance: 'photo', fid: 'F1', titre: 'T' })).options.tag, 'relance-photo-F1');
  assert.strictEqual((await notifier({ type: 'demande', groupe: 'alerte-paiement', titre: 'T' })).options.tag, undefined);
});

// Passe notifications (10/12) : chaque notification ouvre la famille qui l'envoie, et le bon écran.
test('appel, appel manqué et demande ouvrent la bonne famille et le bon écran', async () => {
  assert.strictEqual((await notifier({ type: 'appel', cid: 'C1', fid: 'F2', nom: 'Papi Jean' })).options.data.url, '/?famille=F2&appel=C1');
  assert.strictEqual((await notifier({ type: 'appel', cid: 'C1', nom: 'Papi Jean' })).options.data.url, '/?appel=C1');
  const manque = await notifier({ type: 'manque', cid: 'C1', fid: 'F2', nom: 'Papi Jean' });
  assert.strictEqual(manque.options.data.url, '/?famille=F2&rappeler=1');
  assert.strictEqual(manque.options.body, 'Touchez pour rappeler');
  assert.strictEqual((await notifier({ type: 'manque', cid: 'C1', nom: 'Papi Jean' })).options.data.url, '/?rappeler=1');
  assert.strictEqual((await notifier({ type: 'demande', fid: 'F2', titre: 'Léa veut rejoindre la famille' })).options.data.url, '/?famille=F2&voir=membres');
  assert.strictEqual((await notifier({ type: 'alerte', fid: 'F2', titre: 'La tablette ne répond plus' })).options.data.url, '/?famille=F2');
  assert.strictEqual((await notifier({ type: 'alerte', fid: '../x', titre: 'T' })).options.data.url, '/', 'famille mal formée ignorée');
});

test('un autre proche a décroché : la sonnerie est remplacée sans bruit, même place', async () => {
  const n = await notifier({ type: 'fin', cid: 'C1', fid: 'F2', nom: 'Papi Jean' });
  assert.strictEqual(n.titre, 'Appel de Papi Jean');
  assert.strictEqual(n.options.body, 'Un autre proche a répondu.');
  assert.strictEqual(n.options.tag, 'appel-C1');
  assert.strictEqual(n.options.silent, true);
  assert.ok(!n.options.requireInteraction);
});

// 2e passe notifications (10/12) : l'appli à l'écran sonne déjà elle-même ; l'admin (même adresse) n'est pas l'appli.
function swAvec(fenetres) {
  const ecoutes = {};
  const vu = { messages: [], ouverte: null, focus: 0 };
  const faux = {
    addEventListener: (nom, f) => { ecoutes[nom] = f; },
    location: { origin: 'https://app.mapapote.fr', href: 'https://app.mapapote.fr/' },
    skipWaiting() {},
    clients: { claim() {}, matchAll: async () => fenetres, openWindow: async (u) => { vu.ouverte = u; } },
    registration: { showNotification: async (titre, options) => { vu.titre = titre; vu.options = options; } },
  };
  new Function('self', 'caches', 'fetch', SRC)(faux, { open: async () => ({}), keys: async () => [] }, async () => { throw new Error('pas de réseau'); });
  return { ecoutes, vu };
}
// sonne : ce que la page répond à « sonnez-vous » (true : ouverte sur la famille qui appelle ; false : une autre
// famille ou la page de connexion ; undefined : page d'avant, qui ne répond pas).
const fenetre = (url, visibilityState = 'visible', focused = false, vu, sonne) => ({
  url, visibilityState, focused,
  focus: async () => { if (vu) vu.focus++; },
  postMessage: (m, ports) => {
    if (m && m.type === 'sonnez-vous') { if (sonne !== undefined && ports && ports[0]) { ports[0].postMessage(sonne); ports[0].close(); } return; }
    if (vu) vu.messages.push([url, m]);
  },
});

test('appel, appli à l\'écran : la notification ne sonne pas par-dessus la sonnerie de l\'appli', async () => {
  for (const [fenetres, muet] of [
    [[fenetre('https://app.mapapote.fr/?famille=F1', 'visible', false, null, true)], true],
    // Relecture du lot v : à l'écran mais sur une autre famille (ou la page de connexion), ou page pas encore
    // rechargée qui ne répond pas : l'appli ne sonne pas, la notification doit sonner.
    [[fenetre('https://app.mapapote.fr/?famille=F1', 'visible', false, null, false)], false],
    [[fenetre('https://app.mapapote.fr/?famille=F1')], false],
    [[fenetre('https://app.mapapote.fr/', 'visible', false, null, false), fenetre('https://app.mapapote.fr/', 'visible', false, null, true)], true],
    [[fenetre('https://app.mapapote.fr/', 'hidden')], false],
    [[fenetre('https://app.mapapote.fr/admin.html')], false],
    [[], false],
  ]) {
    const { ecoutes, vu } = swAvec(fenetres);
    let attente;
    ecoutes.push({ data: { json: () => ({ data: { type: 'appel', cid: 'C1', nom: 'Mamie' } }) }, waitUntil: (p) => { attente = p; } });
    await attente;
    assert.strictEqual(vu.options.silent, muet, JSON.stringify(fenetres.map((f) => f.url)));
    assert.strictEqual(vu.options.renotify, !muet);
    assert.strictEqual(vu.options.vibrate === undefined, muet);
  }
});

test('notification touchée : l\'appli ouverte, jamais l\'onglet de l\'admin', async () => {
  const vuA = { messages: [], focus: 0 };
  const admin = fenetre('https://app.mapapote.fr/admin.html', 'visible', true, vuA);
  const appli = fenetre('https://app.mapapote.fr/?famille=F1', 'hidden', false, vuA);
  const { ecoutes, vu } = swAvec([admin, appli]);
  let attente;
  ecoutes.notificationclick({ notification: { close() {}, data: { url: '/?famille=F2&appel=C1' } }, waitUntil: (p) => { attente = p; } });
  await attente;
  assert.deepStrictEqual(vuA.messages.map(([u]) => u), ['https://app.mapapote.fr/?famille=F1']);
  assert.strictEqual(vu.ouverte, null);

  // Seulement l'admin ouverte : l'appli s'ouvre à part.
  const s2 = swAvec([fenetre('https://app.mapapote.fr/gestion.html')]);
  s2.ecoutes.notificationclick({ notification: { close() {}, data: { url: '/?appel=C1' } }, waitUntil: (p) => { attente = p; } });
  await attente;
  assert.strictEqual(s2.vu.ouverte, 'https://app.mapapote.fr/?appel=C1');

  // focus refusé : le message part quand même.
  const vuB = { messages: [], focus: 0 };
  const capricieuse = { ...fenetre('https://app.mapapote.fr/', 'hidden', false, vuB), focus: async () => { throw new Error('non'); } };
  const s3 = swAvec([capricieuse]);
  s3.ecoutes.notificationclick({ notification: { close() {}, data: { url: '/?rappeler=1' } }, waitUntil: (p) => { attente = p; } });
  await attente;
  assert.strictEqual(vuB.messages.length, 1);
});

// Première semaine rejouée (10/12) : un proche de deux familles garde l'alerte de chacune.
test('deux familles : chaque alerte et chaque SOS garde sa place ; dans une même famille, la nouvelle remplace l\'ancienne', async () => {
  const a = await notifier({ type: 'alerte', fid: 'F1', titre: 'La tablette de Mamie Emma est débranchée' });
  const b = await notifier({ type: 'alerte', fid: 'F2', titre: 'La tablette de Papi Jean ne répond plus' });
  assert.strictEqual(a.options.tag, 'alerte-tablette-F1');
  assert.strictEqual(b.options.tag, 'alerte-tablette-F2');
  assert.strictEqual((await notifier({ type: 'alerte', groupe: 'alerte-nouvelles', fid: 'F1', titre: 'T' })).options.tag, 'alerte-nouvelles-F1');
  assert.strictEqual((await notifier({ type: 'alerte', urgence: 'sos', fid: 'F1', titre: 'T' })).options.tag, 'alerte-sos-F1');
  assert.strictEqual((await notifier({ type: 'alerte', urgence: 'sos', fid: 'F2', titre: 'T' })).options.tag, 'alerte-sos-F2');
  assert.strictEqual((await notifier({ type: 'alerte', urgence: 'sos', titre: 'T' })).options.tag, 'alerte-sos');
  // Famille mal formée : ignorée, place commune.
  assert.strictEqual((await notifier({ type: 'alerte', fid: '../x', titre: 'T' })).options.tag, 'alerte-tablette');
});

test('« C\'est l\'anniversaire de … » (16/12) : sa propre place, ouvre l\'agenda de la famille', async () => {
  const vu = await notifier({ type: 'alerte', groupe: 'anniversaire', voir: 'agenda', fid: 'F1', titre: 'C\'est l\'anniversaire de Léo aujourd\'hui', texte: 'x' });
  assert.strictEqual(vu.options.tag, 'anniversaire-F1');
  assert.strictEqual(vu.options.data.url, '/?famille=F1&voir=agenda');
  assert.strictEqual(vu.options.badge, 'icons/badge-96.png');
});

test('« Mamie a vu vos photos » (19/12) : sa propre place, ouvre la bonne page', async () => {
  const vu = await notifier({ type: 'alerte', groupe: 'vu', voir: 'videos', fid: 'F1', titre: 'Mamie Emma a vu votre vidéo', texte: 'x' });
  assert.strictEqual(vu.options.tag, 'vu-F1');
  assert.strictEqual(vu.options.data.url, '/?famille=F1&voir=videos');
});

// 23/12 (functions/vu-mamie.js) : « Mamie a vu » regroupée et réactions des proches.
test('« vu » et réactions : une place par envoi, la réaction sans son, l\'envoi à faire briller', async () => {
  const vu = await notifier({ type: 'alerte', groupe: 'vu', fid: 'F1', titre: 'Mamie a vu votre photo', texte: 't', voir: 'photos', place: 'p1', post: 'p1' });
  assert.strictEqual(vu.options.tag, 'vu-F1-p1');
  assert.strictEqual(vu.options.silent, false);
  assert.strictEqual(vu.options.data.url, '/?famille=F1&voir=photos&post=p1');
  const re = await notifier({ type: 'alerte', groupe: 'reaction', fid: 'F1', titre: 'Paul a réagi ❤️ à votre photo', texte: 't', voir: 'photos', place: 'p1', post: 'p1', discret: '1' });
  assert.strictEqual(re.options.tag, 'reaction-F1-p1');
  assert.strictEqual(re.options.silent, true);
  assert.strictEqual(re.options.renotify, undefined, 'mise à jour sans rien refaire sonner');
  // Identifiants mal formés : ni dans la place ni dans l'adresse ; un serveur d'avant (sans place) garde l'ancienne place.
  const mal = await notifier({ type: 'alerte', groupe: 'vu', fid: 'F1', titre: 'T', voir: 'photos', place: 'a/b', post: '"><x' });
  assert.strictEqual(mal.options.tag, 'vu-F1');
  assert.strictEqual(mal.options.data.url, '/?famille=F1&voir=photos');
});
