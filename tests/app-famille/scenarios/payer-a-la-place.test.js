// « Payer à la place de… » (Tanguy, 09/12 : « Oui, le nouveau payeur le fait ») : sur « Abonnement et paiement », un
// responsable qui ne paie pas voit qui paie et peut payer à sa place. Il met sa carte sur la page Stripe ; alors
// seulement il devient responsable principal, la commande et les factures passent à son nom. Celui qui paie ne voit
// pas cette carte. Fonction : payerALaPlace (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
const CAPTURES = process.env.PAPOTE_CAPTURES || '';

banc.brancher();

const famille = (fid) => g.lire(`families/${fid}`);
async function capture(t, nom) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(700);
  await t.page.screenshot({ path: path.join(CAPTURES, nom) });
}
async function pageAbonnement(t) {
  await t.page.goto(banc.origine);
  await t.page.waitForFunction(() => {
    const vues = [...document.querySelectorAll('main > section, #loading')].filter((e) => !e.hidden).map((e) => e.id);
    return vues.length === 1 && ['view-home', 'view-profile', 'view-abonnement'].includes(vues[0]);
  }, null, { timeout: 20_000 });
  await t.page.waitForTimeout(800);
  await g.fermerAccueil(t);
  await g.ouvrirProfil(t);
  await g.attendreVue(t, 'view-profile');
  await t.page.locator('#btn-abo-page').waitFor({ state: 'visible' });
  await t.page.click('#btn-abo-page');
  await g.attendreVue(t, 'view-abonnement');
  await t.page.locator('#factures-chargement').waitFor({ state: 'hidden' });
}

test('Un responsable qui ne paie pas touche « Payer à la place de Julie », met sa carte chez Stripe et devient le payeur ; Julie ne voit pas ce bouton, puis le retrouve', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const uidPaul = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const uidJulie = (await famille(fid)).createdBy;
  await s.db.doc(`families/${fid}`).update({ admins: [uidPaul] });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();

  // Julie paie : pas de carte « Qui paie » chez elle.
  await pageAbonnement(julie);
  assert.strictEqual(await julie.page.locator('#payeur-carte').isVisible(), false);

  // Paul : qui paie, et le bouton.
  await pageAbonnement(paul);
  await paul.page.locator('#payeur-texte', { hasText: 'Julie paie l\'abonnement. Les factures sont à son nom.' }).waitFor();
  const bouton = paul.page.locator('#btn-payer-a-la-place', { hasText: 'Payer à la place de Julie' });
  await bouton.scrollIntoViewIfNeeded();
  await capture(paul, 'appli-qui-paie.png');
  await bouton.click();
  assert.match(await g.texteFenetre(paul), /Payer l'abonnement à la place de Julie \?.*page sécurisée de Stripe.*responsable principal.*Julie reste responsable et reçoit un e-mail\./s);
  await capture(paul, 'appli-payer-a-la-place.png');
  // Annuler : rien ne part.
  await g.repondre(paul, 'Annuler');
  assert.strictEqual(s.stripe.etat.sessions.size, [...s.stripe.etat.sessions.values()].filter((x) => x.mode !== 'setup').length);

  await bouton.click();
  const [requete] = await Promise.all([
    paul.page.waitForRequest((r) => r.url().startsWith('https://checkout.stripe.test/')),
    g.repondre(paul, 'Continuer'),
  ]);
  // Page Stripe ouverte, rien de validé : Julie paie toujours.
  assert.strictEqual((await famille(fid)).createdBy, uidJulie);
  s.stripe.mettreSaCarte(requete.url().split('/').pop(), { nom: 'Paul Durand' });
  await s.calme();

  // Retour dans l'appli : c'est noté, et la carte « Qui paie » a disparu (c'est lui).
  await paul.page.goto(`${banc.origine}/?payeur=ok`);
  await paul.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'vous payez maintenant l\'abonnement' }).waitFor();
  await capture(paul, 'appli-payeur-note.png');
  assert.doesNotMatch(paul.page.url(), /payeur=ok/);
  const fam = await famille(fid);
  assert.strictEqual(fam.createdBy, uidPaul);
  assert.deepStrictEqual(fam.admins, [uidJulie]);
  const c = await g.lire(`commandes/${tab.commande}`);
  assert.strictEqual(c.email, 'paul@exemple.fr');
  assert.strictEqual(c.nom, 'Paul Durand');
  assert.deepStrictEqual(s.boite.filter((m) => /payez/.test(m.sujet)).map((m) => `${m.a} : ${m.sujet}`).sort(), [
    'julie@exemple.fr : Vous ne payez plus l\'abonnement Papote',
    'paul@exemple.fr : Vous payez maintenant l\'abonnement Papote',
  ]);
  await pageAbonnement(paul);
  assert.strictEqual(await paul.page.locator('#payeur-carte').isVisible(), false);

  // Julie, restée responsable, voit maintenant que Paul paie.
  await pageAbonnement(julie);
  await julie.page.locator('#btn-payer-a-la-place', { hasText: 'Payer à la place de Paul' }).waitFor();
});
