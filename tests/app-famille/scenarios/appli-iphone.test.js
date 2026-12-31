// Appli iPhone Papote (dossier ios/ de main, 05/12) : la page tourne dans l'appli, qui pose window.PapoteiOS et
// reçoit ses demandes par window.webkit.messageHandlers.papote. Ici, une fausse appli joue ce rôle. On vérifie :
// pas de bouton Google (Google refuse les applis, Apple exigerait « Se connecter avec Apple »), pas d'encart
// « Installer Papote », le jeton de l'appli rangé dans le champ « ios » (vraies règles Firestore), et
// « Supprimer mon compte » (vraie fonction supprimerMonCompte : envois gardés, refus pour qui paie).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const JETON = 'fJetonIphone:APA91b' + 'I'.repeat(140);

// La fausse appli : état de départ, puis réponse aux demandes de la page comme Notifications.swift.
async function dansLAppli(t, { notifs = 'a-demander' } = {}) {
  await t.context.addInitScript(({ jeton, notifs }) => {
    window.__demandesAppli = [];
    window.PapoteiOS = { jeton: notifs === 'autorisees' ? jeton : '', notifs, version: '1.0' };
    Object.defineProperty(navigator, 'standalone', { get: () => true, configurable: true });
    const repondre = (etat) => setTimeout(() => {
      Object.assign(window.PapoteiOS, etat);
      window.dispatchEvent(new CustomEvent('papote-ios', { detail: { ...window.PapoteiOS } }));
    }, 50);
    window.webkit = { messageHandlers: { papote: { postMessage: (m) => {
      window.__demandesAppli.push(m.action);
      if (m.action === 'notifications') { repondre({ notifs: 'autorisees' }); setTimeout(() => repondre({ jeton }), 300); }
      if (m.action === 'pret') repondre({});
    } } } };
  }, { jeton: JETON, notifs });
}

const uidDe = async (fid, email) => (await g.liste(`families/${fid}/members`)).find((m) => m.email === email).id;

test('Appli iPhone : ni Google ni « Installer Papote » ; notifications par l\'appli, jeton rangé dans « ios »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.ios@exemple.fr', prenom: 'Julie' });
  const uid = await uidDe(fid, 'julie.ios@exemple.fr');

  await dansLAppli(julie);
  await g.rechargerAccueil(julie, 30_000);
  assert.ok(await julie.page.evaluate(() => window.__demandesAppli.includes('pret')), 'la page demande son état à l\'appli');
  assert.strictEqual(await julie.page.locator('#btn-google').isVisible(), false);

  // « Recevoir les appels » (ici : la page demande l'autorisation, l'appli répond oui puis donne son jeton).
  await julie.page.evaluate(() => window.webkit.messageHandlers.papote.postMessage({ action: 'notifications' }));
  await g.attendreBase(async () => {
    const d = await banc.s.db.doc(`families/${fid}/members/${uid}/private/push`).get();
    return d.exists && JSON.stringify(d.get('ios')) === JSON.stringify([JETON]);
  }, 'jeton de l\'appli iPhone rangé dans « ios »');

  // Écran de connexion dans l'appli : pas de bouton Google ni de « ou ».
  const lea = await banc.telephone('Léa');
  await dansLAppli(lea);
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-login', 30_000);
  assert.strictEqual(await lea.page.locator('#btn-google').isVisible(), false);
  assert.strictEqual(await lea.page.locator('#view-login .or').first().isVisible(), false);
  assert.strictEqual(await lea.page.locator('#login-install').isVisible(), false);
});

test('Supprimer mon compte : refusé à qui paie un abonnement en cours ; sinon compte effacé, envois gardés', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.supp@exemple.fr', prenom: 'Julie' });
  const uid = await uidDe(fid, 'julie.supp@exemple.fr');
  await banc.s.db.doc(`families/${fid}/posts/garde`).set({ type: 'text', text: 'Bisous', authorUid: uid, authorName: 'Julie', createdAt: new Date() });

  // 1. Elle paie l'abonnement : rien n'est effacé, la page dit quoi faire.
  await banc.s.db.doc(`families/${fid}`).set({ proprietaireEmail: 'julie.supp@exemple.fr', abonnement: { statut: 'actif' } }, { merge: true });
  await g.ouvrirProfil(julie);
  await julie.page.click('#btn-donnees'); // « Supprimer mon compte » est dans « Vos données » (Tanguy, 23/12)
  // Le téléphone le sait déjà : bouton grisé, et le toucher le dit tout de suite, sans question ni chargement (09/12,
  // scenarios/sans-rechargement.test.js).
  await julie.page.waitForFunction(() => document.getElementById('btn-supprimer-compte').classList.contains('grise-explique'), null, { timeout: 10_000 });
  await julie.page.click('#btn-supprimer-compte');
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Résiliez-le d\'abord' }).waitFor({ timeout: 5_000 });
  await g.repondre(julie, 'OK').catch(() => {});
  assert.ok((await banc.s.db.doc(`families/${fid}/members/${uid}`).get()).exists, 'fiche gardée');

  // 2. Abonnement résilié, mais la connexion coupe pendant la demande : message calme, « Réessayer », rien n'est
  //    effacé à moitié. Puis la connexion revient : compte effacé, fiche partie, l'envoi reste dans l'album.
  await banc.s.db.doc(`families/${fid}`).set({ abonnement: { statut: 'resilie' } }, { merge: true });
  // Chez Stripe aussi l'abonnement est fini (le serveur regarde la commande payée avec cette adresse).
  for (const c of (await banc.s.db.collection('commandes').where('email', '==', 'julie.supp@exemple.fr').get()).docs) {
    await c.ref.update({ statutStripe: 'canceled', expedition: 'livree' });
  }
  // Toujours sur « Vos données » : le bouton suit l'abonnement sans rouvrir la page.
  if (await g.vue(julie) !== 'view-donnees') {
    await g.ouvrirProfil(julie);
    await julie.page.click('#btn-donnees');
  }
  await julie.page.waitForFunction(() => !document.getElementById('btn-supprimer-compte').classList.contains('grise-explique'), null, { timeout: 10_000 });
  let coupe = true;
  await julie.page.route('**/supprimerMonCompte', (route) => (coupe ? route.abort('connectionfailed') : route.continue()));
  await julie.page.click('#btn-supprimer-compte');
  await g.repondre(julie, 'Supprimer');
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'n\'a pas pu être supprimé' }).waitFor({ timeout: 30_000 });
  assert.ok((await banc.s.db.doc(`families/${fid}/members/${uid}`).get()).exists, 'connexion coupée : fiche gardée');
  banc.tolerer(julie, /supprimerMonCompte/); // la demande coupée exprès
  coupe = false;
  await g.repondre(julie, 'Réessayer');
  await g.attendreVue(julie, 'view-login', 30_000);
  await g.fait(julie, 'Votre compte est supprimé');
  assert.strictEqual((await banc.s.db.doc(`families/${fid}/members/${uid}`).get()).exists, false);
  assert.ok((await banc.s.db.doc(`families/${fid}/posts/garde`).get()).exists, 'envoi gardé dans l\'album');
  await assert.rejects(banc.admin.auth().getUser(uid), (e) => e.code === 'auth/user-not-found');
});

test('Supprimer mon compte : possible aussi sans famille (page « Rejoindre une famille »)', async () => {
  const leo = await banc.telephone('Léo');
  await g.inscrire(leo, 'leo.seul@exemple.fr', 'Léo', { genre: 'homme' });
  await g.attendreVue(leo, 'view-join');
  const avant = (await banc.admin.auth().getUserByEmail('leo.seul@exemple.fr')).uid;
  await leo.page.click('#join-supprimer');
  await g.repondre(leo, 'Supprimer');
  await g.attendreVue(leo, 'view-login', 30_000);
  await g.fait(leo, 'Votre compte est supprimé');
  await assert.rejects(banc.admin.auth().getUser(avant), (e) => e.code === 'auth/user-not-found');
});

// Accord donné à l'IA dans le chat d'aide : il se retire dans « Vos données » (Apple, 5.1.1(ii)). Sans accord, rien ne s'affiche.
test('Vos données : retirer son accord pour l\'IA du chat d\'aide', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie.ia@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(julie);
  await julie.page.click('#btn-donnees');
  await julie.page.locator('#btn-supprimer-compte').waitFor();
  assert.ok(await julie.page.locator('#btn-ia-accord').isHidden(), 'pas d\'accord : pas de ligne');
  await julie.page.goBack();
  await julie.page.evaluate(() => localStorage.setItem('papote-ia-accord', '1'));
  await julie.page.click('#btn-donnees');
  await julie.page.click('#btn-ia-accord');
  await g.repondre(julie, 'Retirer');
  await julie.page.locator('#btn-ia-accord').waitFor({ state: 'hidden' });
  assert.strictEqual(await julie.page.evaluate(() => localStorage.getItem('papote-ia-accord')), null);
});

// Apple 5.1.1(v) : une appli ne peut pas exiger une donnée personnelle dont elle n'a pas besoin (5e passe, 31/12).
test('Appli iPhone : date de naissance facultative dans « Vos informations » ; demandée ailleurs', async () => {
  const jusquaAnniv = async (t, email) => {
    await g.seConnecter(t, email);
    await g.moiPage(t, 'prenom');
    await t.page.fill('#moi-prenom', 'Kim');
    await t.page.click('#moi-suite');
    await g.moiPage(t, 'photo');
    await t.page.click('#moi-sans');
    await g.moiPage(t, 'tel');
    await t.page.click('#moi-sans');
    await g.repondre(t, 'Continuer');
    await g.moiPage(t, 'anniv');
  };
  const kim = await banc.telephone('Kim');
  await dansLAppli(kim);
  await jusquaAnniv(kim, 'kim.ios@exemple.fr');
  await kim.page.locator('#moi-sans', { hasText: 'Plus tard' }).click();
  await g.attendreVue(kim, 'view-join', 30_000);
  await kim.page.reload();
  await g.attendreVue(kim, 'view-join', 30_000); // pas redemandée à chaque ouverture

  const lou = await banc.telephone('Lou');
  await jusquaAnniv(lou, 'lou.web@exemple.fr');
  assert.strictEqual(await lou.page.locator('#moi-sans').isVisible(), false);
});
