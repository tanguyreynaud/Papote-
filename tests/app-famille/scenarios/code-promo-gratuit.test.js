// Code promo « tout gratuit » (30/12) : ni prix ni prélèvement dans l'appli. Demande la partie serveur (abonnement.gratuit).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
banc.brancher();
const D = process.env.CAPTURES_DIR || null;
const capture = async (p, nom) => { if (D) { await p.waitForTimeout(800); require('fs').mkdirSync(D, { recursive: true }); await p.screenshot({ path: `${D}/${nom}.png` }); } };

test('Code promo « tout gratuit » : « rien à régler » dans l\'appli, aucun prélèvement annoncé', async () => {
  s.stripe.etat.coupons.set('c1', { id: 'c1', object: 'coupon', valid: true, percent_off: 100, duration: 'forever' });
  const { commanderEtPayer } = a;
  a.commanderEtPayer = (o) => commanderEtPayer({ ...o, coupon: 'c1' });
  const julie = await banc.telephone('Julie');
  try { await g.familleInstallee(julie, { email: 'julie.promo@exemple.fr', prenom: 'Julie' }); } finally { a.commanderEtPayer = commanderEtPayer; }
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  const details = julie.page.locator('#abo-details', { hasText: 'rien à régler' });
  await details.waitFor();
  assert.doesNotMatch(await details.innerText(), /€|prélèvement/);
  await details.scrollIntoViewIfNeeded();
  await capture(julie.page, 'appli-code-promo');
});
