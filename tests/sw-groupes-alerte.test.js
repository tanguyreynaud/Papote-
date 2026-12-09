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
  assert.strictEqual((await notifier({ type: 'alerte', groupe: 'alerte-paiement', relance: 'photo', fid: 'F1', titre: 'T' })).options.tag, 'relance-photo');
  assert.strictEqual((await notifier({ type: 'demande', groupe: 'alerte-paiement', titre: 'T' })).options.tag, undefined);
});
