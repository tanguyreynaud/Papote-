// 6e passe « états de transition » (10/12) : chaque état vu par chaque rôle.
//  - Paul, simple proche, pendant une panne : l'accueil lui disait « Renvoyez-la avec l'étiquette reçue par e-mail »,
//    alors que l'étiquette part à la seule adresse de la commande.
//  - Paul paie l'abonnement (payeurUid, écrit par le serveur) : Julie, l'autre responsable, n'a plus de « ⋮ » pour lui
//    retirer son rôle ou le retirer de la famille tant que l'abonnement court (firestore.rules) ; avant, il payait sans
//    plus pouvoir ni régler ni résilier depuis l'appli.
//  - Famille offerte (celle de Mamie) : la page Abonnement disait « Offert » puis « Tout compris, 29,90 € par mois ».
// Captures dans captures/roles-etats/ (CAPTURES=<dossier> pour les ranger ailleurs).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const DOSSIER = process.env.CAPTURES || path.join(__dirname, '..', 'captures', 'roles-etats');
async function capture(t, nom) {
  await t.page.waitForTimeout(500);
  await fs.promises.mkdir(DOSSIER, { recursive: true });
  await t.page.screenshot({ path: path.join(DOSSIER, `${nom}.png`) });
}
const ilYa = (h) => s.Timestamp.fromMillis(Date.now() - h * 3600e3);

test('Un état, plusieurs rôles : panne vue par un simple proche, celui qui paie protégé, famille offerte', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const paulUid = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  const famille = s.db.doc(`families/${fid}`);

  // Panne déclarée, tablette éteinte : Paul n'a rien reçu par e-mail, l'accueil ne lui dit plus qu'il l'a reçu.
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: ilYa(6), battery: { level: 64, charging: false, unpluggedAt: ilYa(6) } });
  await famille.update({ fin: { etat: 'panne' } });
  await paul.page.locator('#activity.calme', { hasText: 'déclarée en panne' }).waitFor();
  const panne = await paul.page.locator('#activity').innerText();
  assert.match(panne, /bon de retour offert est dans l'e-mail de la personne qui a commandé/);
  assert.doesNotMatch(panne, /reçue par e-mail/);
  await capture(paul, '1-panne-simple-proche');
  await famille.update({ fin: s.FieldValue.delete() });

  // Paul paie : responsable, et protégé tant que l'abonnement court.
  await famille.update({ admins: [paulUid], payeurUid: paulUid });
  await g.ouvrirFamille(julie);
  const ligne = julie.page.locator(`#members li.member-row[data-uid="${paulUid}"]`);
  await ligne.locator('.badge', { hasText: 'Responsable' }).waitFor();
  assert.strictEqual(await ligne.locator('.member-more').count(), 0, 'pas de ⋮ pour celui qui paie');
  await ligne.click();
  await g.toast(julie, 'Paul paie l\'abonnement : son rôle de responsable ne change pas');
  await capture(julie, '2-payeur-protege');
  // Abonnement arrêté : il redevient un responsable comme un autre.
  await famille.update({ 'abonnement.statut': 'resilie' });
  await ligne.locator('.member-more').waitFor();

  // Famille offerte : rien à régler, plus de « 29,90 € par mois ».
  await famille.update({ abonnement: { statut: 'offert', formule: 'sim', tablette: 'incluse' }, payeurUid: s.FieldValue.delete() });
  await g.retourAccueil(julie);
  await g.ouvrirProfil(julie);
  await julie.page.locator('#abo-status', { hasText: 'Offert' }).waitFor();
  const details = await julie.page.locator('#abo-details').innerText();
  assert.match(details, /rien à régler/);
  assert.doesNotMatch(details, /€/);
  await capture(julie, '3-famille-offerte');
});
