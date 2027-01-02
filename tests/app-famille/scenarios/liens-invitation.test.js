// Toutes les façons d'arriver par un lien d'invitation (lien ou QR code « ?code=…&pour=… », e-mail d'invitation)
// (Tanguy, 18/11) : compte neuf, proche déjà inscrit dans une autre famille (avant, le lien était oublié sans un mot),
// déjà membre de la famille du lien, demande déjà envoyée, invitation par e-mail, code qui ne correspond à rien.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const lienDe = (code, pour = 'Mamie Emma') => `?code=${code}&pour=${encodeURIComponent(pour)}`;
const codeGarde = (t) => t.page.evaluate(() => localStorage.getItem('papote.codeInvite'));

/** Paul a déjà sa famille (Papi Jean) ; Julie a celle de Mamie Emma. */
async function deuxFamilles() {
  const julie = await banc.telephone('Julie');
  const { fid: emma } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const { fid: jean } = await g.familleInstallee(paul, { email: 'paul@exemple.fr', prenom: 'Paul', nom: 'Papi Jean', genre: 'homme' });
  const { code } = await g.lire(`families/${emma}`);
  return { julie, paul, emma, jean, code };
}

test('Compte neuf : le lien propose « Rejoignez la famille de Mamie Emma », sans code à taper', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);

  const marc = await banc.telephone('Marc');
  await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme', suite: lienDe(code) });
  await g.attendreVue(marc, 'view-join');
  assert.strictEqual(await marc.page.locator('#join-title').textContent(), 'Rejoignez la famille de Mamie Emma');
  assert.strictEqual(await marc.page.locator('#join-code-wrap').isVisible(), false, 'code déjà rempli, caché');
  // Pas encore de famille : ni « Plus tard » ni « Retour », mais « Se déconnecter ».
  assert.strictEqual(await marc.page.locator('#join-later').isVisible(), false);
  assert.strictEqual(await marc.page.locator('#btn-join-back').isVisible(), false);
  assert.strictEqual(await marc.page.locator('#join-logout').isVisible(), true);
  await g.doubleAppui(marc, '#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');
  const demandes = (await g.liste(`families/${fid}/members`)).filter((m) => m.email === 'marc@exemple.fr');
  assert.strictEqual(demandes.length, 1, 'une seule demande au double appui');
  assert.strictEqual(demandes[0].status, 'pending');
});

test('Déjà inscrit ailleurs : « Plus tard » garde sa famille, puis « Rejoindre » ; une fois accepté, le lien ouvre cette famille', async () => {
  const { julie, paul, emma, jean, code } = await deuxFamilles();

  // Paul, sur l'accueil de Papi Jean, ouvre le lien de Julie (même chose par le QR code).
  await g.ouvrir(paul, lienDe(code));
  await g.attendreVue(paul, 'view-join');
  assert.strictEqual(await paul.page.locator('#join-title').textContent(), 'Rejoignez la famille de Mamie Emma');
  assert.match(await paul.page.locator('#join-help').innerText(), /Vous gardez aussi vos autres familles/);
  assert.strictEqual(await paul.page.locator('#join-later').isVisible(), true);
  assert.strictEqual(await paul.page.locator('#join-code-wrap').isVisible(), false);
  // Déjà dans une famille : pas de « Se déconnecter » ici, un seul moyen de sortir (« Plus tard »).
  assert.strictEqual(await paul.page.locator('#join-logout').isVisible(), false);
  assert.strictEqual(await paul.page.locator('#btn-join-back').isVisible(), false);
  // « Plus tard » et « Rejoindre » ont la même taille.
  const [oui, non] = await Promise.all(['#form-join button[type=submit]', '#join-later']
    .map((sel) => paul.page.locator(sel).boundingBox()));
  assert.strictEqual(Math.round(oui.height), Math.round(non.height));
  assert.strictEqual(Math.round(oui.width), Math.round(non.width));

  // « Plus tard » : retour sur Papi Jean, rien demandé, le lien est oublié (pas reproposé en rouvrant l'appli).
  await paul.page.click('#join-later');
  await g.attendreVue(paul, 'view-home');
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.fid')), jean);
  assert.strictEqual(await codeGarde(paul), null);
  assert.strictEqual((await g.liste(`families/${emma}/members`)).some((m) => m.email === 'paul@exemple.fr'), false);
  await g.rechargerAccueil(paul);

  // Le lien rouvert : « Rejoindre » (double appui = une demande). L'accueil reste sur Papi Jean et dit que c'est parti.
  await g.ouvrir(paul, lienDe(code));
  await g.attendreVue(paul, 'view-join');
  await g.doubleAppui(paul, '#form-join button[type=submit]');
  assert.match(await g.texteFenetre(paul), /Demande envoyée\s+Un responsable de la famille de Mamie Emma/);
  await g.repondre(paul, 'OK');
  await g.attendreVue(paul, 'view-home');
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.fid')), jean);
  const demandes = (await g.liste(`families/${emma}/members`)).filter((m) => m.email === 'paul@exemple.fr');
  assert.strictEqual(demandes.length, 1);
  assert.strictEqual(demandes[0].status, 'pending');
  // Sa famille d'avant est intacte.
  assert.strictEqual((await g.liste(`families/${jean}/members`)).find((m) => m.email === 'paul@exemple.fr').status, 'active');

  // Le lien rouvert pendant l'attente : pas de 2e demande, juste un mot.
  await g.ouvrir(paul, lienDe(code));
  assert.match(await g.texteFenetre(paul), /déjà demandé à rejoindre la famille de Mamie Emma/);
  await g.repondre(paul, 'OK');
  await g.attendreVue(paul, 'view-home');
  assert.strictEqual(await codeGarde(paul), null);

  // Julie accepte. Paul a deux familles : le bouton « Pour … » permet de changer.
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter', { fait: 'Paul a rejoint la famille' }); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreBase(async () => (await g.liste(`families/${emma}/members`))
    .find((m) => m.email === 'paul@exemple.fr')?.status === 'active', 'Paul accepté');

  // Déjà membre : le lien ouvre simplement la famille de Mamie Emma, sans rien demander.
  await g.ouvrir(paul, lienDe(code));
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  await paul.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.fid')), emma);
  assert.strictEqual(await codeGarde(paul), null);
  await paul.page.click('#family-switch');
  await g.repondre(paul, 'Papi Jean');
  await paul.page.locator('#family-switch', { hasText: 'Pour Papi Jean' }).waitFor();
});

test('Déjà membre de la famille du lien (seule famille) : l\'appli s\'ouvre, rien n\'est demandé', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  // Julie ouvre son propre lien (par exemple pour le tester avant de l'envoyer).
  await g.ouvrir(julie, lienDe(code));
  await g.attendreVue(julie, 'view-home');
  await g.fermerAccueil(julie);
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing) .dialog').count(), 0);
  assert.strictEqual(await codeGarde(julie), null);
});

test('Invitation par e-mail d\'un proche déjà inscrit : l\'invitation, puis la famille ; « Plus tard » ne repropose rien', async () => {
  const { julie, paul, emma, jean } = await deuxFamilles();

  // Julie invite Paul par e-mail.
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
  await julie.page.fill('#invite-email', 'paul@exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' }); // « Inviter cette personne ? »
  // Le bouton de l'e-mail : un lien de connexion directe qui revient sur le lien d'invitation (03/12). Paul est déjà
  // connecté sur ce téléphone : le lien ne change rien à son compte, et « Plus tard » reste possible.
  const mail = g.dernierMail('paul@exemple.fr');
  const codes = await g.codesEmail('paul@exemple.fr');
  assert.ok(mail.texte.includes(codes[codes.length - 1].oobCode), `lien dans l'e-mail : ${mail.texte}`);
  const lien = [null, new URL(g.adresseDuLienMail(codes[codes.length - 1])).search];
  assert.match(lien[1], /^\?code=[A-Z0-9-]+&pour=/);

  // « Plus tard » sur l'invitation : retour sur Papi Jean, sans 2e question pour le même lien.
  await g.ouvrir(paul, lien[1]);
  await g.attendreVue(paul, 'view-invited');
  assert.match(await paul.page.locator('#invited-titre').textContent(), /famille\s+de\s+Mamie\s+Emma/i);
  await paul.page.click('#btn-skip-invites');
  await g.attendreVue(paul, 'view-home');
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.fid')), jean);
  assert.strictEqual(await codeGarde(paul), null);

  // Le lien de l'e-mail rouvert : « Rejoindre la famille », il entre directement (invité par son adresse).
  await g.ouvrir(paul, lien[1]);
  await g.attendreVue(paul, 'view-invited');
  await paul.page.click('#invited-rejoindre');
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  await paul.page.locator('#family-switch', { hasText: 'Pour Mamie Emma' }).waitFor();
  const fiche = (await g.liste(`families/${emma}/members`)).find((m) => m.email === 'paul@exemple.fr');
  assert.strictEqual(fiche.status, 'active');
  assert.strictEqual((await g.liste(`families/${jean}/members`)).find((m) => m.email === 'paul@exemple.fr').status, 'active');
  await g.attendreBase(async () => !(await g.liste(`families/${emma}/invitations`)).length, 'invitation effacée');
});

test('Code du lien qui ne correspond à aucune famille : un mot clair et le code à corriger', async () => {
  // Déjà inscrit : le mot tout de suite, le code visible, « Retour » vers sa famille.
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrir(julie, lienDe('ZZZZ-ZZZZ', 'Personne'));
  await g.attendreVue(julie, 'view-join');
  await julie.page.locator('#join-error', { hasText: 'pas le bon code' }).waitFor();
  assert.strictEqual(await julie.page.locator('#join-code-wrap').isVisible(), true);
  assert.strictEqual(await julie.page.inputValue('#join-code'), 'ZZZZ-ZZZZ');
  assert.strictEqual(await julie.page.locator('#join-title').textContent(), 'Rejoindre une famille');
  assert.strictEqual(await julie.page.locator('#join-later').isVisible(), false);
  await julie.page.click('#btn-join-back');
  await g.attendreVue(julie, 'view-home');
  assert.strictEqual(await codeGarde(julie), null);

  // Compte neuf : « Rejoindre », le mot, et le code montré pour être corrigé.
  const marc = await banc.telephone('Marc');
  await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme', suite: lienDe('ZZZZ-ZZZZ') });
  await g.attendreVue(marc, 'view-join');
  assert.strictEqual(await marc.page.locator('#join-code-wrap').isVisible(), false);
  await marc.page.click('#form-join button[type=submit]');
  await marc.page.locator('#join-error', { hasText: 'pas le bon code' }).waitFor();
  banc.tolerer(marc, /CodeInconnuError|Code refusé/);
  assert.strictEqual(await marc.page.locator('#join-code-wrap').isVisible(), true);
  assert.strictEqual(await marc.page.inputValue('#join-code'), 'ZZZZ-ZZZZ');
  assert.strictEqual(await codeGarde(marc), null);
});

// Vrai iPhone, 03/12 : le lien de l'e-mail d'invitation remplissait l'adresse, mais rien ne disait qui invitait ni dans
// quelle famille avant de se connecter.
test('Lien d\'invitation, pas encore connecté : la connexion dit qui invite et dans quelle famille', async () => {
  const phrase = (t) => t.page.locator('#login-phrase').innerText();
  const lea = await banc.telephone('Léa');
  await g.ouvrir(lea, '?code=ABCD-2345&pour=Mamie%20Emma&de=Tanguy&email=lea%40exemple.fr');
  await g.attendreVue(lea, 'view-login');
  assert.strictEqual(await phrase(lea), 'Tanguy vous invite dans la famille de Mamie Emma.');
  assert.strictEqual(await lea.page.inputValue('#login-email'), 'lea@exemple.fr');
  await g.verifierLargeur(lea);
  // Lien ou QR code partagé (pas de prénom) ; un prénom trafiqué dans le lien n'est jamais affiché.
  const marc = await banc.telephone('Marc');
  await g.ouvrir(marc, '?code=ABCD-2345&pour=Papi%20Jean&de=%3Cb%3EPapote%20:%20http://x.fr');
  await g.attendreVue(marc, 'view-login');
  assert.strictEqual(await phrase(marc), 'Connectez-vous pour rejoindre la famille de Papi Jean.');
  // Sans invitation : la phrase habituelle.
  const anne = await banc.telephone('Anne');
  await g.ouvrir(anne);
  await g.attendreVue(anne, 'view-login');
  assert.strictEqual(await phrase(anne), 'Les photos et les messages de la famille, en sécurité.');
});

// Tanguy, 03/12 : « que se passe-t-il si le mail est transféré à une autre personne ? ». Le bouton de l'e-mail
// d'invitation connecte directement ; il ne sert qu'une fois. Le 2e qui le touche (e-mail transféré, ou le même proche
// qui rouvre l'e-mail le lendemain) arrive sur la connexion habituelle, où le lien part à l'adresse invitée seulement.
test('E-mail d\'invitation : le bouton connecte et fait entrer une seule fois ; touché une 2e fois ailleurs, il ne connecte personne', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.fill('#invite-email', 'lea@exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' });
  const mail = g.dernierMail('lea@exemple.fr');
  assert.match(mail.texte, /1\. Touchez le bouton « Rejoindre la famille » ci-dessous\.\n/);
  assert.doesNotMatch(mail.texte, /Connectez-vous avec cette adresse|connecté|mot de passe/);
  // Le lien de connexion du bouton : le dernier fabriqué pour Léa (l'émulateur garde ceux des essais d'avant).
  const codes = await g.codesEmail('lea@exemple.fr');
  const code = codes[codes.length - 1];
  assert.ok(code && mail.texte.includes(code.oobCode), 'le bouton porte le lien de connexion');
  assert.strictEqual(codes.filter((c) => mail.texte.includes(c.oobCode)).length, 1, 'un seul lien de connexion dans l\'e-mail');
  const lien = g.adresseDuLienMail(code);

  // Léa touche le bouton : connectée, ses informations, puis la famille, sans « Recevoir le lien » ni 2e « Rejoindre ».
  const lea = await banc.telephone('Léa');
  await g.toucherLeLien(lea.page, lien);
  await g.attendreVue(lea, 'view-moi');
  await g.remplirMoi(lea, { prenom: 'Léa' });
  await g.attendreVue(lea, 'view-home');
  const fiche = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'lea@exemple.fr');
  assert.strictEqual(fiche.status, 'active');
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/invitations`)).length, 'invitation effacée');
  assert.strictEqual(await codeGarde(lea), null);

  // L'e-mail transféré, bouton touché sur un autre téléphone : le lien a déjà servi, personne n'est connecté.
  const autre = await banc.telephone('Quelqu\'un à qui l\'e-mail a été transféré');
  await g.toucherLeLien(autre.page, lien);
  await g.attendreVue(autre, 'view-login');
  banc.tolerer(autre, /FirebaseError|auth\/|status of 400|INVALID_OOB_CODE|EXPIRED/i);
  assert.strictEqual(await autre.page.locator('#login-error').innerText(), "Ce lien ne marche plus. Touchez « Recevoir le lien » pour en recevoir un nouveau.");
  assert.strictEqual(await autre.page.locator('#login-phrase').innerText(), 'Julie vous invite dans la famille de Mamie Emma.');
  assert.strictEqual(await autre.page.inputValue('#login-email'), 'lea@exemple.fr', 'le nouveau lien ne peut partir qu\'à l\'adresse invitée');
  assert.strictEqual(new URL(autre.page.url()).search, '');
  assert.strictEqual((await g.liste(`families/${fid}/members`)).filter((m) => m.role === 'famille').length, 2, 'personne de plus dans la famille');
  await g.verifierLargeur(autre);
});

// Essai réel de Tanguy (Chrome Android, 4G, 14/12) : lien d'invitation touché, compte créé, bouton de l'e-mail touché
// dans Gmail, « Vos informations »… puis « Entrez le code famille », le champ vide. Le code ne vivait que dans la
// mémoire du navigateur où l'invitation avait été ouverte : le bouton de l'e-mail ouvert ailleurs (autre navigateur,
// invitation ouverte dans WhatsApp ou Messenger, e-mail lu sur un autre appareil) le perdait. Il voyage maintenant
// dans le lien de connexion.
async function demanderLeLien(t, email, suite) {
  await g.ouvrir(t, suite);
  await g.attendreVue(t, 'view-login');
  const avant = (await g.codesEmail(email)).length;
  await t.page.fill('#login-email', email);
  await t.page.click('#btn-email');
  await t.page.locator('#email-sent').waitFor({ state: 'visible' });
  let codes = [];
  for (let i = 0; i < 50 && codes.length <= avant; i++) {
    codes = await g.codesEmail(email);
    if (codes.length <= avant) await new Promise((r) => setTimeout(r, 100));
  }
  return g.adresseDuLienMail(codes[codes.length - 1]);
}

test('Lien d\'invitation ouvert dans un navigateur, bouton de l\'e-mail ouvert dans un autre : la famille est gardée, aucun code à taper, « Demande envoyée » sans repasser par le chargement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);

  // Marc touche le lien d'invitation (ouvert dans WhatsApp, par exemple) et demande son lien de connexion.
  const whatsapp = await banc.telephone('Marc');
  const lien = await demanderLeLien(whatsapp, 'marc@exemple.fr', lienDe(code));
  assert.match(await whatsapp.page.locator('#login-phrase').innerText(), /rejoindre la famille de Mamie Emma/);
  const retour = new URL(lien).searchParams;
  assert.strictEqual((retour.get('code') || '').replace('-', ''), code.replace('-', ''), `le code voyage dans le lien : ${lien}`);
  assert.strictEqual(retour.get('pour'), 'Mamie Emma');

  // Le bouton de l'e-mail s'ouvre dans un AUTRE navigateur (Gmail → Chrome) : mémoire vide.
  const chrome = await banc.telephone('Marc dans Chrome');
  await g.toucherLeLien(chrome.page, lien);
  chrome.email = 'marc@exemple.fr';
  await g.remplirMoi(chrome, { prenom: 'Marc', genre: 'homme' });
  await g.attendreVue(chrome, 'view-join');
  assert.strictEqual(await chrome.page.locator('#join-title').textContent(), 'Rejoignez la famille de Mamie Emma');
  assert.strictEqual(await chrome.page.locator('#join-code-wrap').isVisible(), false, 'aucun code à taper');

  // « Rejoindre » : « Demande envoyée » arrive sans repasser par l'écran de chargement de l'appli.
  await chrome.page.evaluate(() => {
    window.__chargements = 0;
    const el = document.getElementById('loading');
    new MutationObserver(() => { if (!el.hidden) window.__chargements++; }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
  });
  await g.doubleAppui(chrome, '#form-join button[type=submit]');
  await g.attendreVue(chrome, 'view-pending');
  assert.strictEqual(await chrome.page.evaluate(() => window.__chargements), 0, 'pas d\'écran de chargement entre « Rejoindre » et « Demande envoyée »');
  assert.strictEqual(await chrome.page.locator('#view-pending .spinner').count(), 0, 'pas de roue qui tourne sans fin');
  assert.match(await chrome.page.locator('#view-pending').innerText(), /Il\s*n'y\s*a\s*plus\s*qu'à\s*patienter[\s\S]*Un responsable de la famille de Mamie Emma doit vous accepter/);
  // Une seule sortie, discrète : ni « Supprimer mon compte » ni « Se déconnecter » ici (Tanguy, 14/12).
  assert.strictEqual(await chrome.page.locator('#view-pending button').count(), 1);
  assert.strictEqual(await codeGarde(chrome), null);
  const demandes = (await g.liste(`families/${fid}/members`)).filter((m) => m.email === 'marc@exemple.fr');
  assert.strictEqual(demandes.length, 1, 'une seule demande au double appui');
  assert.strictEqual(demandes[0].status, 'pending');

  // Julie accepte : Papote s'ouvre tout seul chez Marc.
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Marc")');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' });
  await g.attendreVue(chrome, 'view-home', 30_000);
});

test('Mauvaise adresse : « Se déconnecter » depuis « Rejoindre la famille » garde l\'invitation pour le compte suivant', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);

  const marc = await banc.telephone('Marc');
  await g.inscrire(marc, 'marc.travail@exemple.fr', 'Marc', { genre: 'homme', suite: lienDe(code) });
  await g.attendreVue(marc, 'view-join');
  await marc.page.click('#join-logout');
  await g.repondre(marc, 'Se déconnecter');
  await g.attendreVue(marc, 'view-login');
  assert.match(await marc.page.locator('#login-phrase').innerText(), /rejoindre la famille de Mamie Emma/);
  assert.ok(await codeGarde(marc), 'l\'invitation est gardée');

  await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme' });
  await g.attendreVue(marc, 'view-join');
  assert.strictEqual(await marc.page.locator('#join-title').textContent(), 'Rejoignez la famille de Mamie Emma');
  assert.strictEqual(await marc.page.locator('#join-code-wrap').isVisible(), false);
});

// Tanguy, 29/12 : dans l'enveloppe, les vraies photos de la famille, pour la personne invitée et connectée seulement.
test('Invitation : les photos de la famille dans l\'enveloppe pour l\'adresse invitée ; photos d\'exemple sur un simple lien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const apercu = (await g.liste(`families/${fid}/posts`)).find((p) => p.type === 'photo').thumb;
  await banc.s.db.doc(`families/${fid}/invitations/zoe@exemple.fr`).set({
    email: 'zoe@exemple.fr', fid, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: new Date(),
  });
  const zoe = await banc.telephone('Zoé');
  await g.inscrire(zoe, 'zoe@exemple.fr', 'Zoé');
  await g.attendreVue(zoe, 'view-invited');
  const images = (t, vue) => t.page.locator(`#${vue} .pp-tirage img`).evaluateAll((l) => l.map((i) => i.getAttribute('src')));
  await zoe.page.locator('#view-invited .pp-tirage').first().waitFor();
  const vues = await images(zoe, 'view-invited');
  assert.strictEqual(vues.length, 3);
  // Fonction serveur pas encore sur main : les exemples, sans attendre plus.
  if (banc.s.fonctions.photosInvitation) assert.strictEqual(vues[0], apercu, 'la vraie photo de la famille');
  assert.ok(vues.slice(1).every((x) => x.startsWith('/scenes/')), 'une seule photo : les autres places gardent les exemples');

  const { code } = await g.lire(`families/${fid}`);
  const max = await banc.telephone('Max');
  await g.inscrire(max, 'max@exemple.fr', 'Max', { suite: `?code=${code}` });
  await g.attendreVue(max, 'view-join');
  await max.page.locator('#view-join .pp-tirage').first().waitFor();
  assert.ok((await images(max, 'view-join')).every((x) => x.startsWith('/scenes/')), 'rien de la famille sur un simple lien');
});

test('Invité par e-mail, sans autre famille : « Plus tard » puis la flèche ramènent à l\'invitation', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', nom: 'Mamie Emma' });
  const fid = await julie.page.evaluate(() => localStorage.getItem('papote.fid'));
  await banc.s.db.doc(`families/${fid}/invitations/lea@exemple.fr`).set({ email: 'lea@exemple.fr', fid, familyName: 'Mamie Emma', invitedBy: 'Julie', createdAt: banc.s.Timestamp.now() });
  const lea = await banc.telephone('Lea');
  await g.inscrire(lea, 'lea@exemple.fr', 'Léa');
  await g.attendreVue(lea, 'view-invited');
  await lea.page.click('#btn-skip-invites');
  await g.attendreVue(lea, 'view-join');
  await lea.page.click('#btn-join-back');
  await g.attendreVue(lea, 'view-invited');
  await lea.page.click('#invited-rejoindre');
  await g.attendreVue(lea, 'view-home');
});
