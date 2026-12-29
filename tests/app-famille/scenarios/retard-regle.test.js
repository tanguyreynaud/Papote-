// Arrêt automatique pour impayé annoncé (Tanguy, 29/12) : l'appli dit que régler avant la date fait continuer l'abonnement ;
// une fois réglé, « Arrêter l'abonnement » de l'e-mail mène à « Résilier », sans mois de plus avant cette date.
// Fonctions : index.js continuerSiRegle (PAPOTE_FONCTIONS=<dossier functions> tant que main ne l'a pas).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
const CAPTURES = process.env.PAPOTE_CAPTURES || '';
banc.brancher();

async function capture(t, nom) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(900);
  await t.page.screenshot({ path: path.join(CAPTURES, nom) });
}

test('en pause avec un arrêt annoncé : « Réglez avant » ; réglé, l\'e-mail mène à « Résilier », sans dernier mois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  s.avancer(30);
  s.stripe.banqueRefusePrelevement(tab.commande);
  await s.calme();
  for (let j = 0; j < 38; j += 1) {
    s.avancer(1);
    if (j === 30) { s.stripe.banqueRefusePrelevement(tab.commande); await s.calme(); }
    if (j < 6 || (j > 8 && j < 35)) continue;
    for (const x of ['finDeGrace', 'restitutions']) { await s.tache(x); await s.calme(); }
  }
  // Le téléphone garde l'heure réelle : la date d'arrêt simulée est bien après.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home');
  await julie.page.locator('#abo-banner', { hasText: /Papote est en pause et s'arrête le .*Réglez avant : tout revient et l'abonnement continue\./ }).waitFor();
  await capture(julie, 'retard-accueil.png');
  await g.ouvrirProfil(julie);
  await julie.page.locator('#abo-details', { hasText: 'Réglez avant : l\'abonnement continue' }).waitFor();
  assert.doesNotMatch(await julie.page.locator('#abo-details').innerText(), /renvoyer/);
  await julie.page.locator('#abo-card').scrollIntoViewIfNeeded();
  await capture(julie, 'retard-abonnement.png');

  for (const f of [...s.stripe.etat.factures.values()].filter((x) => x.subscription === tab.commande && x.status === 'open').slice(1)) s.stripe.payerFacture(f.id);
  s.stripe.banqueAccepteEnRetard(tab.commande);
  await s.calme();
  assert.strictEqual((await g.lire(`families/${fid}`)).abonnement.resiliationLe, null);

  await julie.page.goto(`${banc.origine}/?abonnement=arreter`);
  await g.attendreVue(julie, 'view-abonnement');
  await julie.page.locator('#btn-resilier').click();
  await g.repondre(julie, 'Une autre raison');
  const partir = julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Avant de partir' });
  await partir.waitFor();
  assert.match(await partir.innerText(), /à la fin du mois en cours\. Plus rien ne sera prélevé\./);
  await capture(julie, 'retard-resilier.png');
});
