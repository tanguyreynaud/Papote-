// « Noter une hospitalisation… » dans l'admin (24/12) : le certificat arrive après le premier prélèvement. L'admin choisit
// l'entrée et la sortie, voit ce qui sera remboursé, puis note. Fonctions : pauseHospitalisation { depuis, apercu },
// hospitalisation.js (PAPOTE_FONCTIONS=<dossier functions> tant que main ne les a pas).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CAPTURES = process.env.PAPOTE_CAPTURES || '';

banc.brancher();

async function capture(t, nom, entiere = false) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(700);
  await t.page.screenshot({ path: path.join(CAPTURES, nom), fullPage: entiere });
}
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const cle = (ms) => new Date(ms).toLocaleDateString('sv-SE');

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom);
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  // L'admin à la même date que le serveur du banc, avancé d'un mois.
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}
async function choisir(t, libelle, ms) {
  await fenetre(t).locator('.dialog-dates label', { hasText: libelle }).locator('button').click();
  const cal = t.page.locator('.calendrier-papote');
  await cal.waitFor();
  for (let i = 0; i < 12 && !await cal.locator(`[data-jour="${cle(ms)}"].cal-jour`).count(); i++) {
    await cal.locator(`.cal-nav[data-pas="${ms < Date.now() ? -1 : 1}"]`).click();
  }
  await cal.locator(`[data-jour="${cle(ms)}"].cal-jour`).click();
}
const menu = async (t, texte) => {
  await t.page.locator('[title^="Actions"]:visible').first().click();
  await t.page.locator('.menu-points-liste:not([hidden]) button', { hasText: texte }).click();
  await fenetre(t).locator('.dialog-dates').waitFor();
};

test('certificat reçu après le premier prélèvement : les dates, ce qui sera remboursé, puis c\'est noté', async () => {
  const julie = await banc.telephone('Julie');
  const { tab } = await g.familleInstallee(julie, { email: 'julie.hopital@exemple.fr', prenom: 'Julie' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  s.avancer(4);

  const t = await ouvrirAdmin('admin', `#commande/${tab.commande}`);
  const maintenant = await t.page.evaluate(() => Date.now());
  await menu(t, 'Noter une hospitalisation');
  await capture(t, 'admin-hospitalisation-dates-vides.png');
  await choisir(t, 'Entrée', maintenant - 28 * s.JOUR);
  await choisir(t, 'Sortie', maintenant - 6 * s.JOUR);
  await capture(t, 'admin-hospitalisation-dates.png');
  await fenetre(t).locator('button', { hasText: 'Continuer' }).click();
  const resume = fenetre(t).filter({ hasText: '29,90 € remboursés' });
  await resume.waitFor();
  assert.match(await resume.innerText(), /Le prélèvement du .* est gardé/);
  await capture(t, 'admin-hospitalisation-resume.png');
  assert.strictEqual(s.stripe.etat.remboursements.length, 0, 'rien n\'est rendu avant le oui');
  await resume.locator('button', { hasText: 'Noter et rembourser' }).click();
  await t.page.getByText('Mois remboursés').first().waitFor({ state: 'attached' });
  await s.calme();
  assert.deepStrictEqual(s.stripe.etat.remboursements.map((r) => r.amount), [2990]);
  await t.page.getByText('(hospitalisation)').first().scrollIntoViewIfNeeded().catch(() => {});
  await capture(t, 'admin-hospitalisation-notee.png');
});

test('pendant le premier mois, encore à l\'hôpital : rien à rembourser, le premier prélèvement est annulé ; les dates se changent', async () => {
  const julie = await banc.telephone('Julie');
  const { tab } = await g.familleInstallee(julie, { email: 'julie.premier@exemple.fr', prenom: 'Julie' });
  s.avancer(5);
  const t = await ouvrirAdmin('admin2', `#commande/${tab.commande}`);
  const maintenant = await t.page.evaluate(() => Date.now());
  await menu(t, 'Noter une hospitalisation');
  await choisir(t, 'Sortie', maintenant + 20 * s.JOUR);
  await fenetre(t).locator('button', { hasText: 'Continuer' }).click();
  await fenetre(t).filter({ hasText: /Le prélèvement du .* est annulé/ }).waitFor();
  await capture(t, 'admin-hospitalisation-premier-mois.png');
  await fenetre(t).locator('button', { hasText: 'Noter l\'hospitalisation' }).click();
  await s.calme();
  await t.page.getByText('hospitalisation jusqu\'au').first().waitFor({ state: 'attached' });
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  assert.ok(![...s.stripe.etat.factures.values()].some((f) => f.billing_reason === 'subscription_cycle' && f.status === 'paid'));
  await menu(t, 'Changer les dates');
});
