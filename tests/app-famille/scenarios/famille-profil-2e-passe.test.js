// La famille, Mon profil, Abonnement, 2e passe du 31/12 : ce qui se passe quand quelqu'un d'autre change la même chose,
// sans réseau, et quand un paiement est refusé alors que l'arrêt est déjà demandé.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();
const { s } = banc;
const RESEAU = /pas-de-reseau|Pas de réseau|ERR_|net::|Failed to fetch|FirebaseError|internal|unavailable|WebChannel|Could not reach|NetworkError|access control|connection|Factures illisibles|Fin de contrat/i;

async function pageAbonnement(t) {
  await g.ouvrirProfil(t);
  await t.page.locator('#btn-abo-page').click();
  await g.attendreVue(t, 'view-abonnement');
}

test('Nommer responsable un proche retiré entre-temps : rien n\'est noté ; retirer un responsable emporte son rôle', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const uidPaul = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul', verifier: false });
  const famille = s.db.doc(`families/${fid}`);
  const menu = async (choix) => {
    await julie.page.click(`#members li[data-uid="${uidPaul}"] .member-more`);
    await g.repondre(julie, choix, { suite: true });
  };
  await g.ouvrirFamille(julie);

  await famille.update({ admins: [uidPaul] });
  await julie.page.locator(`#members li[data-uid="${uidPaul}"] .badge`, { hasText: 'Responsable' }).waitFor();
  await menu('Retirer de la famille');
  await g.repondre(julie, 'Retirer', { fait: 'ne fait plus partie de la famille' });
  assert.deepStrictEqual((await famille.get()).data().admins, [], 'le rôle part avec la fiche');

  const lea = await banc.telephone('Léa');
  await g.retourAccueil(julie);
  const uidLea = await g.rejoindre(julie, fid, lea, { email: 'lea@exemple.fr', prenom: 'Léa', genre: 'femme', verifier: false });
  await g.ouvrirFamille(julie);
  await julie.page.click(`#members li[data-uid="${uidLea}"] .member-more`);
  await g.repondre(julie, 'Rendre responsable', { suite: true });
  await s.db.doc(`families/${fid}/members/${uidLea}`).delete();
  await julie.page.waitForTimeout(700);
  await julie.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Rendre responsable' }).click();
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'n\'est plus dans la famille' }).waitFor();
  assert.deepStrictEqual((await famille.get()).data().admins, []);
});

test('Abonnement : l\'échec se voit et le dit, les factures reviennent avec le réseau, la date d\'arrêt et « Résilié » restent lisibles', async () => {
  const julie = await banc.telephone('Julie', { largeur: 320, hauteur: 568 });
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.reseau(julie, true);
  await pageAbonnement(julie);
  await p.locator('#factures-reessayer').waitFor({ state: 'visible' });
  await p.click('#btn-portail-page');
  await p.locator('#abo-page-error', { hasText: 'Pas de réseau' }).waitFor();
  await p.waitForTimeout(300);
  const bas = await p.evaluate(() => document.getElementById('abo-page-error').getBoundingClientRect().bottom - window.innerHeight);
  assert.ok(bas <= 1, `le message est à l'écran (${bas} px trop bas)`);
  await g.reseau(julie, false);
  await p.locator('#factures-reessayer').waitFor({ state: 'hidden', timeout: 20_000 });
  assert.strictEqual(await p.locator('#abo-page-error').isVisible(), false);

  const famille = s.db.doc(`families/${fid}`);
  const { abonnement } = (await famille.get()).data();
  const dans = (jours) => s.Timestamp.fromMillis(Date.now() + jours * 86_400_000);
  await famille.update({ abonnement: { ...abonnement, statut: 'impaye', graceJusqua: dans(5), resiliationLe: dans(20), arretPar: 'client' } });
  await p.locator('#abo-page-etat', { hasText: 'Arrêt prévu le' }).waitFor({ state: 'visible' });
  await famille.update({ abonnement: { ...abonnement, statut: 'resilie', resiliationLe: dans(-1) } });
  await p.locator('#abo-page-etat', { hasText: 'Résilié' }).waitFor({ state: 'visible' });
  banc.tolerer(julie, RESEAU);
});
