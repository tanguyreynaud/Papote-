// 7e passe « états de transition » (10/12) : rôles et textes de « Mon profil » dans chaque état.
//  - Abonnement arrêté par Papote : Julie (responsable) voyait les formules, et chaque toucher répondait
//    « L'opération n'a pas pu aboutir. Réessayez dans un instant. » ; le serveur dit maintenant pourquoi.
//  - « La tablette est à nous renvoyer, sans frais » restait sous « Résilié » une fois la tablette rendue, et après une
//    commande annulée avant l'envoi ; dit seulement tant que Papote l'attend (à tous, simple proche compris).
//  - Après un décès déclaré, plus de « La tablette est prêtée… 60 € de mise en service » ni de formules.
// Captures dans captures/roles-etats-7e/ (CAPTURES=<dossier> pour les ranger ailleurs).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

const DOSSIER = process.env.CAPTURES || path.join(__dirname, '..', 'captures', 'roles-etats-7e');
async function capture(t, nom) {
  await t.page.waitForTimeout(500);
  await fs.promises.mkdir(DOSSIER, { recursive: true });
  await t.page.screenshot({ path: path.join(DOSSIER, `${nom}.png`) });
}
const RENVOYER = /La tablette est à nous renvoyer/;

test('Mon profil après un arrêt : formules refusées dites, tablette à renvoyer seulement quand elle est attendue, rien à vendre après un décès', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const famille = s.db.doc(`families/${fid}`);
  const arret = s.Timestamp.fromMillis(Date.now() - 5 * 24 * 3600e3);

  // Arrêté par Papote, tablette attendue : la phrase est dite, à Julie comme à Paul.
  await famille.update({
    abonnement: { statut: 'resilie', formule: 'sim', tablette: 'incluse', resiliationLe: arret, arretPar: 'papote' },
    fin: { etat: 'retour' },
  });
  await g.ouvrirProfil(julie);
  await julie.page.locator('#abo-details', { hasText: 'Arrêté par Papote' }).waitFor();
  assert.match(await julie.page.locator('#abo-details').innerText(), RENVOYER);
  await g.ouvrirProfil(paul);
  await paul.page.locator('#abo-details', { hasText: 'Arrêté par Papote' }).waitFor();
  assert.match(await paul.page.locator('#abo-details').innerText(), RENVOYER);

  // Julie rouvre la proposition (repliée sous un bouton, Tanguy, 31/12), puis touche une formule : le serveur refuse et le dit.
  await julie.page.click('#btn-reprendre-abo');
  const formule = julie.page.locator('#abo-formules .abo-formule').first();
  await formule.waitFor();
  await formule.click();
  const erreur = julie.page.locator('#abo-error');
  await erreur.waitFor();
  const texte = await erreur.innerText();
  assert.doesNotMatch(texte, /Réessayez dans un instant/);
  assert.match(texte, /Papote a arrêté cet abonnement|commandes ouvrent/);
  await capture(julie, '1-formule-refusee-dite');

  // Tablette bien reçue (plus rien d'attendu) : la phrase s'en va.
  await famille.update({ fin: s.FieldValue.delete() });
  await paul.page.waitForFunction(() => !/renvoyer/.test(document.querySelector('#abo-details').textContent));
  await capture(paul, '2-tablette-rendue-simple-proche');

  // Commande annulée avant l'envoi : aucune tablette n'est venue.
  await famille.update({ colis: { etape: 'annulee' }, fin: { etat: 'retour' } });
  await famille.update({ fin: s.FieldValue.delete() });
  await julie.page.locator('#abo-status', { hasText: 'Commande annulée' }).waitFor();
  assert.doesNotMatch(await julie.page.locator('#abo-details').innerText(), RENVOYER);

  // Décès déclaré : ni « 60 € de mise en service » ni formules sous « Résilié ».
  await famille.update({ colis: s.FieldValue.delete(), fin: { etat: 'deces' }, 'abonnement.arretPar': 'client' });
  await julie.page.waitForFunction(() => document.querySelector('#abo-choices').hidden);
  assert.match(await julie.page.locator('#abo-details').innerText(), RENVOYER);
  await capture(julie, '3-deces-sans-formules');
});
