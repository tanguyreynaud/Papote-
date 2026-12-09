'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { etapeColis, recopier } = require('./colis-famille');

const base = { fid: 'f1', famillePreparee: true };

test('étape du colis : chaque moment de la commande', () => {
  assert.strictEqual(etapeColis(null), null);
  assert.strictEqual(etapeColis({ expedition: 'a-preparer' }), null, 'pas de famille préparée');
  assert.deepStrictEqual(etapeColis({ ...base, expedition: 'paiement-en-attente' }), { etape: 'paiement' });
  assert.deepStrictEqual(etapeColis({ ...base, expedition: 'a-preparer' }), { etape: 'preparation' });
  assert.deepStrictEqual(etapeColis({ ...base, expedition: 'envoyee' }), { etape: 'en-route' });
  const suivie = etapeColis({ ...base, expedition: 'envoyee', suivi: '12345678', livraison: { cp: '07160' } });
  assert.strictEqual(suivie.etape, 'en-route');
  assert.match(suivie.suivi, /^https:\/\/www\.mondialrelay\.fr\/suivi-de-colis\/\?numeroExpedition=12345678&codePostal=07160$/);
  assert.deepStrictEqual(etapeColis({ ...base, expedition: 'envoyee', suivi: '1', preparation: { recuLe: 5 } }), { etape: 'arrivee' });
  assert.deepStrictEqual(etapeColis({ ...base, expedition: 'envoyee', remise: 'main-propre' }), { etape: 'arrivee' });
  assert.strictEqual(etapeColis({ ...base, expedition: 'envoyee', tabletteRelieeLe: 9 }), null, 'tablette dans la famille');
  assert.deepStrictEqual(etapeColis({ ...base, expedition: 'annulee' }), { etape: 'annulee' }, 'annulée avant l’arrivée : aucune tablette ne viendra');
  assert.strictEqual(etapeColis({ ...base, expedition: 'annulee', tabletteRelieeLe: 9 }), null, 'annulée après l’arrivée : le retour s’en occupe');
});

function fausseBase(existe = true) {
  const ecrits = [];
  return { ecrits, doc: (chemin) => ({ get: async () => ({ exists: existe }), update: async (v) => { ecrits.push([chemin, v]); } }) };
}

test('recopie : une écriture seulement quand l’étape change', async () => {
  const db = fausseBase();
  assert.strictEqual(await recopier(db, { ...base, expedition: 'a-preparer' }, { ...base, expedition: 'a-preparer', nom: 'x' }, 'ABSENT'), false);
  assert.strictEqual(await recopier(db, { expedition: 'a-preparer' }, { ...base, expedition: 'a-preparer' }, 'ABSENT'), true, 'famille créée au paiement');
  assert.strictEqual(await recopier(db, { ...base, expedition: 'a-preparer' }, { ...base, expedition: 'envoyee' }, 'ABSENT'), true);
  assert.strictEqual(await recopier(db, { ...base, expedition: 'envoyee' }, { ...base, expedition: 'envoyee', tabletteRelieeLe: 1 }, 'ABSENT'), true);
  assert.deepStrictEqual(db.ecrits, [
    ['families/f1', { colis: { etape: 'preparation' } }],
    ['families/f1', { colis: { etape: 'en-route' } }],
    ['families/f1', { colis: 'ABSENT' }],
  ]);
});

test('recopie : famille supprimée, rien n’est écrit', async () => {
  const db = fausseBase(false);
  assert.strictEqual(await recopier(db, { ...base, expedition: 'a-preparer' }, { ...base, expedition: 'envoyee' }, 'ABSENT'), false);
  assert.deepStrictEqual(db.ecrits, []);
});
