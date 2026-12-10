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

test('fin ou remplacement recopiés sur la famille (3e passe, 10/12)', async () => {
  const { etatFin } = require('./colis-famille');
  assert.strictEqual(etatFin({ fid: 'f1' }), null);
  assert.deepStrictEqual(etatFin({ fid: 'f1', motif: 'deces' }), { etat: 'deces' });
  assert.deepStrictEqual(etatFin({ fid: 'f1', motif: 'deces', restitution: { statut: 'attendue' } }), { etat: 'deces' });
  assert.deepStrictEqual(etatFin({ fid: 'f1', restitution: { statut: 'attendue' } }), { etat: 'retour' });
  assert.strictEqual(etatFin({ fid: 'f1', restitution: { statut: 'annulee' }, motif: 'deces' }), null, 'retour annulé');
  assert.strictEqual(etatFin({ fid: 'f1', motif: 'deces', reprise: { le: 1 } }), null, 'abonnement repris');
  assert.deepStrictEqual(etatFin({ fid: 'f1', remplacement: { statut: 'attente-retour' } }), { etat: 'panne' });
  assert.strictEqual(etatFin({ fid: 'f1', remplacement: { statut: 'fait' } }), null);
  const db = fausseBase();
  const c = { fid: 'f1', expedition: 'envoyee', tabletteRelieeLe: 1 };
  assert.strictEqual(await recopier(db, c, { ...c, nom: 'x' }), false, 'rien de changé');
  assert.strictEqual(await recopier(db, c, { ...c, motif: 'deces' }, 'ABSENT'), true);
  assert.strictEqual(await recopier(db, { ...c, motif: 'deces' }, { ...c, motif: 'deces', restitution: { statut: 'attendue' } }, 'ABSENT'), false, 'toujours deuil');
  assert.strictEqual(await recopier(db, { ...c, motif: 'deces' }, { ...c, motif: 'deces', reprise: { le: 2 } }, 'ABSENT'), true);
  assert.strictEqual(await recopier(db, c, { ...c, remplacement: { statut: 'attente-retour' } }, 'ABSENT'), true);
  assert.deepStrictEqual(db.ecrits, [
    ['families/f1', { fin: { etat: 'deces' } }],
    ['families/f1', { fin: 'ABSENT' }],
    ['families/f1', { fin: { etat: 'panne' } }],
  ]);
});

test('combinaisons : hospitalisation recopiée, deuil et panne passent devant, retour du deuil annulé (4e passe, 10/12)', async () => {
  const { etatFin } = require('./colis-famille');
  const jusqua = { toMillis: () => 1_900_000_000_000 };
  assert.deepStrictEqual(etatFin({ fid: 'f1', pause: { motif: 'hospitalisation', jusqua } }), { etat: 'hospitalisation', jusqua: 1_900_000_000_000 });
  assert.deepStrictEqual(etatFin({ fid: 'f1', pause: { jusqua: new Date(5) } }), { etat: 'hospitalisation', jusqua: 5 }, 'ancienne pause sans motif');
  assert.deepStrictEqual(etatFin({ fid: 'f1', motif: 'deces', pause: { jusqua } }), { etat: 'deces' }, 'deuil pendant une hospitalisation');
  assert.deepStrictEqual(etatFin({ fid: 'f1', motif: 'deces', remplacement: { statut: 'attente-retour' } }), { etat: 'deces' }, 'deuil + panne');
  assert.deepStrictEqual(etatFin({ fid: 'f1', remplacement: { statut: 'attente-retour' }, pause: { jusqua } }), { etat: 'panne' }, 'panne pendant une hospitalisation');
  // « Garder l'abonnement » après un décès déclaré : le motif est effacé (annulerResiliation), plus rien de deuil.
  assert.strictEqual(etatFin({ fid: 'f1', retourAnnule: { le: 1 } }), null);
  const db = fausseBase();
  const c = { fid: 'f1', expedition: 'envoyee', tabletteRelieeLe: 1 };
  assert.strictEqual(await recopier(db, c, { ...c, pause: { jusqua } }, 'ABSENT'), true);
  assert.strictEqual(await recopier(db, { ...c, pause: { jusqua } }, c, 'ABSENT'), true, 'hospitalisation finie par « Reprendre »');
  assert.deepStrictEqual(db.ecrits, [
    ['families/f1', { fin: { etat: 'hospitalisation', jusqua: 1_900_000_000_000 } }],
    ['families/f1', { fin: 'ABSENT' }],
  ]);
});
