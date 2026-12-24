const test = require('node:test');
const assert = require('node:assert');
const { connexionPermise, compteOuvert } = require('./sessions');

const FERME = '2026-12-24T09:00:00Z';
const s = (iso) => Date.parse(iso) / 1000;
const compte = (plus = {}) => ({ uid: 'u', email: 'rose@exemple.fr', emailVerified: true, disabled: false, tokensValidAfterTime: FERME, ...plus });
const jeton = (plus = {}) => ({ email: 'rose@exemple.fr', email_verified: true, auth_time: s('2026-12-24T09:00:01Z'), firebase: { sign_in_provider: 'google.com' }, ...plus });

test('connexion neuve : seulement pour une connexion commencée après la dernière fermeture', () => {
  assert.strictEqual(connexionPermise(compte(), jeton()), true);
  assert.strictEqual(connexionPermise(compte(), jeton({ firebase: { sign_in_provider: 'custom' } })), true, 'écran d\'appel, code à 6 chiffres');
  assert.strictEqual(connexionPermise(compte(), jeton({ auth_time: s('2026-12-24T08:59:59Z') })), false);
  assert.strictEqual(connexionPermise(compte(), jeton({ auth_time: undefined })), false);
  assert.strictEqual(connexionPermise(compte({ tokensValidAfterTime: undefined }), jeton()), true, 'jamais fermée');
});

test('connexion neuve : jamais pour une boîte e-mail pas prouvée, un compte anonyme ou désactivé', () => {
  assert.strictEqual(connexionPermise(compte({ customClaims: { billet: true } }), jeton()), false);
  assert.strictEqual(connexionPermise(compte(), jeton({ billet: true })), false);
  assert.strictEqual(connexionPermise(compte({ emailVerified: false }), jeton()), false);
  assert.strictEqual(connexionPermise(compte(), jeton({ email_verified: false })), false);
  assert.strictEqual(connexionPermise(compte(), jeton({ firebase: { sign_in_provider: 'anonymous' } })), false);
  assert.strictEqual(connexionPermise(compte({ disabled: true }), jeton()), false);
  assert.strictEqual(connexionPermise(null, jeton()), false);
});

test('envoi par le serveur (sonnerie) : le compte seul compte ; compte effacé : non, panne : l\'erreur remonte', async () => {
  assert.strictEqual(await compteOuvert({ getUser: async () => compte() }, 'u'), true);
  assert.strictEqual(await compteOuvert({ getUser: async () => compte({ customClaims: { billet: true } }) }, 'u'), false);
  assert.strictEqual(await compteOuvert({ getUser: async () => { throw Object.assign(new Error(), { code: 'auth/user-not-found' }); } }, 'u'), false);
  await assert.rejects(compteOuvert({ getUser: async () => { throw new Error('panne'); } }, 'u'), /panne/);
});
