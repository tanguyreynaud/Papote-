// Tout responsable gère l'abonnement au nom de la famille, qu'il paie ou non (Tanguy, 18/11) : moyen de paiement,
// factures, « Résilier l'abonnement », « Garder mon abonnement ». Un simple proche voit l'état, sans aucun bouton.
// Julie a commandé et paie ; elle rend Paul responsable ; Marie est un simple proche.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const famille = (fid) => g.lire(`families/${fid}`);
const avantDePartir = (t) => t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Avant de partir' });

async function profil(t) {
  await g.ouvrirProfil(t);
  await g.attendreVue(t, 'view-profile');
  await t.page.locator('#abo-card').waitFor({ state: 'visible' });
}

async function rechargerPuisProfil(t) {
  await t.page.reload();
  await t.page.waitForFunction(() => {
    const vues = [...document.querySelectorAll('main > section, #loading')].filter((e) => !e.hidden).map((e) => e.id);
    return vues.length === 1 && ['view-home', 'view-profile', 'view-abonnement'].includes(vues[0]);
  }, null, { timeout: 20_000 });
  // Devenu responsable : le petit guide des responsables peut s'ouvrir une fois à l'accueil.
  await t.page.waitForTimeout(800);
  await g.fermerAccueil(t);
  await profil(t);
}

const mailsResiliation = (email) => s.boite.filter((m) => m.a === email && /résiliation/i.test(m.sujet));

test('Un responsable qui ne paie pas voit et utilise « Résilier l\'abonnement » (double appui = une demande), le rechargement montre l\'arrêt, il peut garder ; un simple proche ne voit rien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const uidPaul = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const marie = await banc.telephone('Marie');
  await g.rejoindre(julie, fid, marie, { email: 'marie@exemple.fr', prenom: 'Marie', genre: 'femme' });

  // Julie rend Paul responsable : la question dit qu'il pourra gérer l'abonnement.
  await g.ouvrirFamille(julie);
  await julie.page.click('button[aria-label="Actions pour Paul"]');
  await g.repondre(julie, 'Rendre responsable');
  assert.match(await g.texteFenetre(julie), /Rendre Paul responsable \?.*gérer l'abonnement\./);
  await g.repondre(julie, 'Rendre responsable', { fait: 'est responsable' });
  await g.attendreBase(async () => ((await famille(fid)).admins || []).includes(uidPaul), 'Paul responsable');

  // Plus de 30 jours : le premier mois est prélevé, « Résilier » est proposé.
  s.avancer(31);
  s.stripe.finirEssai(tab.commande);
  await s.calme();
  s.boite.length = 0;

  // Marie, simple proche : l'état de l'abonnement, sans aucun bouton pour le changer.
  await rechargerPuisProfil(marie);
  await marie.page.locator('#abo-status', { hasText: 'Actif' }).waitFor();
  await marie.page.locator('#abo-readonly', { hasText: 'Géré par les responsables de la famille.' }).waitFor();
  for (const id of ['#btn-abo-page', '#btn-portail', '#btn-garder', '#btn-resilier']) {
    assert.strictEqual(await marie.page.locator(id).isVisible(), false, `${id} caché pour un simple proche`);
  }

  // Paul, responsable sans payer : la page « Abonnement et paiement », les factures du payeur, le portail Stripe.
  await rechargerPuisProfil(paul);
  assert.strictEqual(await paul.page.locator('#abo-readonly').isVisible(), false);
  await paul.page.click('#btn-abo-page');
  await g.attendreVue(paul, 'view-abonnement');
  await paul.page.locator('#factures-chargement').waitFor({ state: 'hidden' });
  await paul.page.locator('#factures-liste li', { hasText: '60 €' }).waitFor();
  // La page Stripe (carte et adresse de Julie) est à celle qui paie seulement (Tanguy, 10/12) : grisée avec une
  // explication pour Paul, et aucune page Stripe ouverte ; « Payer à la place de Julie » lui est proposé.
  assert.ok(await paul.page.locator('#btn-portail-page').evaluate((b) => b.classList.contains('grise-explique')), 'grisé pour Paul');
  await paul.page.locator('#btn-payer-a-la-place', { hasText: 'Payer à la place de Julie' }).waitFor({ state: 'visible' });
  const versStripe = [];
  paul.page.on('request', (r) => { if (r.url().startsWith('https://billing.stripe.test/')) versStripe.push(r.url()); });
  await paul.page.click('#btn-portail-page');
  assert.match(await g.texteFenetre(paul), /Julie paie l'abonnement : seule cette personne peut ouvrir la page de paiement.*« Payer à la place »/);
  await g.repondre(paul, 'OK');
  assert.strictEqual(g.nbAppels('portailClient'), 0, 'aucune demande au serveur');
  assert.deepStrictEqual(versStripe, [], 'aucune page Stripe');

  // « Résilier l'abonnement » : une fenêtre de l'app (jamais celle du navigateur), « Résilier quand même » touché deux fois.
  await paul.page.locator('#btn-resilier', { hasText: 'Résilier l\'abonnement' }).waitFor({ state: 'visible' });
  await paul.page.click('#btn-resilier');
  await g.repondre(paul, 'Une autre raison'); // « Pourquoi arrêtez-vous Papote ? » (18/12)
  await avantDePartir(paul).waitFor();
  await g.doubleAppui(paul, '.dialog-back:not(.closing) .dialog button:has-text("Résilier quand même")');
  await paul.page.locator('.dialog-fait').waitFor(); // la réponse vient dans la même fenêtre (24/12)
  assert.match(await g.texteFenetre(paul), /Résiliation enregistrée\s+Papote s'arrêtera le .*\s+Un e-mail de confirmation part à l'adresse de la commande\./);
  await paul.page.waitForTimeout(300);
  assert.strictEqual(await g.fenetresOuvertes(paul), 1, 'une seule confirmation');
  await g.repondre(paul, 'OK');
  await s.calme();
  assert.strictEqual(g.nbAppels('resilierAbonnement'), 1, 'résiliation demandée une seule fois');
  const fam = await famille(fid);
  assert.ok(fam.abonnement.resiliationLe, 'arrêt noté');
  // L'abonnement reste celui de Julie (client Stripe de la commande) : elle reçoit la confirmation, une seule fois.
  assert.strictEqual(s.stripe.etat.abonnements.get(tab.commande).cancel_at * 1000, fam.abonnement.resiliationLe.toMillis());
  assert.strictEqual(mailsResiliation('julie@exemple.fr').length, 1, 'un e-mail au payeur');
  assert.ok(mailsResiliation('paul@exemple.fr').length <= 1, 'au plus une copie à Paul');
  assert.strictEqual(mailsResiliation('marie@exemple.fr').length, 0);
  await paul.page.locator('#btn-resilier').waitFor({ state: 'hidden' });

  // Page rechargée : l'arrêt prévu est dit à Paul comme à Julie, « Garder mon abonnement » est là pour les deux.
  await rechargerPuisProfil(paul);
  await paul.page.locator('#abo-status', { hasText: 'Arrêt prévu le' }).waitFor();
  await paul.page.locator('#btn-garder').waitFor({ state: 'visible' });
  await rechargerPuisProfil(julie);
  await julie.page.locator('#abo-status', { hasText: 'Arrêt prévu le' }).waitFor();
  await julie.page.locator('#btn-garder').waitFor({ state: 'visible' });
  // Julie, qui paie : rien de grisé pour elle, pas de « Payer à la place ».
  assert.ok(!await julie.page.locator('#btn-portail-page').evaluate((b) => b.classList.contains('grise-explique')), 'normal pour Julie');
  assert.strictEqual(await julie.page.locator('#payeur-carte').isVisible(), false);
  await marie.page.locator('#abo-status', { hasText: 'Arrêt prévu le' }).waitFor();
  assert.strictEqual(await marie.page.locator('#btn-garder').isVisible(), false, 'pas de « Garder » pour un simple proche');

  // Paul garde l'abonnement (double appui : une seule demande).
  await g.doubleAppui(paul, '#btn-garder');
  await paul.page.locator('.dialog-fait').waitFor();
  assert.match(await g.texteFenetre(paul), /Résiliation annulée\s+Votre abonnement continue/);
  await g.repondre(paul, 'OK');
  await s.calme();
  assert.strictEqual(g.nbAppels('annulerResiliation'), 1, 'reprise demandée une seule fois');
  assert.ok(!(await famille(fid)).abonnement.resiliationLe, 'résiliation annulée');
  await paul.page.locator('#btn-garder').waitFor({ state: 'hidden' });
  await g.jamaisMainPropre(paul);
});
