// Les proches arrivent dans la famille : invitation par e-mail, code famille avec acceptation ou refus,
// rôle de responsable, retrait, départ.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Invitation par e-mail : le proche invité voit l\'invitation et entre directement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });

  // Julie invite Paul depuis « Inviter ».
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
  await julie.page.fill('#invite-email', 'Paul@Exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter'); // « Inviter cette personne ? »
  await g.toast(julie, 'Invitation envoyée à');
  await julie.page.locator('#invitations-sent li', { hasText: 'paul@exemple.fr' }).waitFor();
  const mail = g.dernierMail('paul@exemple.fr');
  assert.ok(mail, 'e-mail d\'invitation parti');
  const lien = g.lienInvitation(mail.texte);
  assert.ok(lien, `lien dans l'e-mail : ${mail.texte}`);

  // Paul ouvre le lien de sa famille et se connecte avec l'adresse invitée : il entre directement. Le lien de connexion
  // garde la famille du lien (14/12) : il a déjà dit oui en le touchant, pas de 2e « Rejoindre la famille ».
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme', suite: `?code=${lien.code}&pour=${lien.pour}` });
  await g.attendreVue(paul, 'view-home');
  // Le genre et la photo donnés à l'inscription rejoignent sa fiche.
  const fiche = await g.attendreBase(async () => (await g.liste(`families/${fid}/members`))
    .find((m) => m.email === 'paul@exemple.fr' && m.genre && m.face), 'fiche de Paul complète');
  assert.strictEqual(fiche.status, 'active');
  assert.strictEqual(fiche.name, 'Paul');
  assert.strictEqual(fiche.genre, 'homme');
  // L'invitation remplie a disparu, chez Julie aussi.
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/invitations`)).length, 'invitation effacée');
  await julie.page.locator('#invitations-sent li').waitFor({ state: 'detached' });
  // L'anniversaire de Paul est dans l'agenda de la famille.
  await g.attendreBase(async () => (await g.liste(`families/${fid}/birthdays`)).some((b) => b.name === 'Paul'), 'anniversaire de Paul');
});

test('Code famille : demande en attente, acceptée par la responsable, l\'app s\'ouvre toute seule', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);

  const marc = await banc.telephone('Marc');
  await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme', suite: `?code=${code}&pour=Mamie%20Emma` });
  await g.attendreVue(marc, 'view-join');
  assert.match(await marc.page.locator('#join-title').innerText(), /Rejoindre la famille de Mamie Emma/);
  await marc.page.click('#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');

  // Julie voit la demande sur l'accueil et l'accepte.
  const carte = julie.page.locator('#pending-banner .join-card', { hasText: 'Marc' });
  await carte.waitFor();
  assert.match(await carte.innerText(), /marc@exemple\.fr/);
  await carte.locator('.join-ok').click();
  assert.match(await g.texteFenetre(julie), /Accepter Marc dans la famille \?/);
  await g.repondre(julie, 'Accepter');
  await g.toast(julie, 'Marc a rejoint la famille');
  await g.attendreVue(marc, 'view-home');
  await g.fermerAccueil(marc);
  assert.strictEqual(await marc.page.locator('#nav-reglages').isVisible(), true);
  assert.strictEqual(await marc.page.locator('#tile-invite').isVisible(), true);
});

test('Code famille : demande refusée, le proche revient à l\'écran pour rejoindre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);

  const inconnu = await banc.telephone('Inconnu');
  await g.inscrire(inconnu, 'inconnu@exemple.fr', 'Kevin', { genre: 'homme', suite: `?code=${code}` });
  await g.attendreVue(inconnu, 'view-join');
  await inconnu.page.click('#form-join button[type=submit]');
  await g.attendreVue(inconnu, 'view-pending');

  const carte = julie.page.locator('#pending-banner .join-card', { hasText: 'Kevin' });
  await carte.locator('.join-no').click();
  await g.repondre(julie, 'Refuser');
  await g.toast(julie, 'Demande non acceptée');
  await g.attendreVue(inconnu, 'view-join');
  assert.strictEqual((await g.liste(`families/${fid}/members`)).some((m) => m.name === 'Kevin'), false);
});

test('Code faux, puis responsable désigné, membre retiré, départ d\'un proche', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);

  // Un code mal recopié.
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme' });
  await g.attendreVue(paul, 'view-join');
  await paul.page.fill('#join-code', 'ZZZZ-ZZZZ');
  await paul.page.click('#form-join button[type=submit]');
  await paul.page.locator('#join-error', { hasText: 'Code inconnu.' }).waitFor();
  banc.tolerer(paul, /CodeInconnuError/);
  // Le bon code.
  await paul.page.fill('#join-code', code);
  await paul.page.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
  await julie.page.locator('#pending-banner .join-ok').click();
  await g.repondre(julie, 'Accepter'); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  const uidPaul = (await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Paul').id;

  // Julie rend Paul responsable (Réglages > membres, menu ⋮).
  await g.ouvrirFamille(julie);
  await julie.page.click('button[aria-label="Actions pour Paul"]');
  await g.repondre(julie, 'Rendre responsable');
  await g.repondre(julie, 'Rendre responsable');
  await g.attendreBase(async () => ((await g.lire(`families/${fid}`)).admins || []).includes(uidPaul), 'Paul responsable');
  await julie.page.locator('#members li', { hasText: 'Paul' }).locator('.badge').waitFor();

  // Paul, responsable, ne peut pas retirer Julie (propriétaire) : pas de menu ⋮ pour elle.
  await g.ouvrirFamille(paul);
  await paul.page.locator('#members li', { hasText: 'Julie' }).waitFor();
  assert.strictEqual(await paul.page.locator('button[aria-label="Actions pour Julie"]').count(), 0);

  // Julie retire Paul de la famille : son téléphone revient à l'écran pour rejoindre.
  // Sur un vrai iPhone, effacer ce que le téléphone gardait de la famille prend plusieurs secondes (ici : 4 s). Le
  // message arrive tout de suite, pas après : sinon le proche a le temps de retaper le code de la famille, et le
  // message tombe par-dessus sa nouvelle demande (vrai essai du 03/12).
  await paul.page.evaluate(() => {
    const vrai = caches.delete.bind(caches);
    caches.delete = (nom) => new Promise((r) => setTimeout(r, 4000)).then(() => vrai(nom));
  });
  // Paul avait parlé à l'assistant (conversation gardée 7 jours sur le téléphone, avec l'état de la tablette).
  await paul.page.evaluate(() => {
    localStorage.setItem('papote-support', JSON.stringify({ le: Date.now(), f: 'x', m: [{ role: 'user', content: 'Ma tablette est-elle en ligne ?' }, { role: 'assistant', content: 'Oui, vue il y a 2 min.' }] }));
    localStorage.setItem('papote-support-contact', JSON.stringify({ nom: 'Paul', tel: '06 12 34 56 78' }));
    sessionStorage.setItem('papote-support-brouillon', 'et l’abonnement');
  });
  await julie.page.click('button[aria-label="Actions pour Paul"]');
  await g.repondre(julie, 'Retirer de la famille');
  const retire = Date.now();
  await g.repondre(julie, 'Retirer');
  assert.match(await g.texteFenetre(paul), /Vous ne faites plus partie de la famille de Mamie Emma/);
  assert.ok(Date.now() - retire < 3500, `le message arrive tout de suite (${Date.now() - retire} ms), sans attendre le ménage du téléphone`);
  await g.repondre(paul, 'OK');
  await g.attendreVue(paul, 'view-join');
  assert.strictEqual(await paul.page.evaluate(() => localStorage.getItem('papote.fid')), null);
  await g.attendreBase(async () => !((await g.lire(`families/${fid}`)).admins || []).includes(uidPaul), 'rôle de Paul retiré');
  // Plus rien de la famille sur son téléphone : ni dans la page (même caché), ni dans les photos gardées (03/12).
  assert.strictEqual(await paul.page.evaluate(() => document.querySelectorAll('#members li, #photos > *, #messages > *').length), 0, 'écrans de la famille vidés');
  assert.strictEqual(await paul.page.evaluate(() => caches.has('papote-media-v1')), false, 'photos gardées effacées');
  // Ni la conversation avec l'assistant, ni ses coordonnées de rappel (passe sécurité du 04/12).
  assert.deepStrictEqual(await paul.page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter((k) => k.startsWith('papote-support'))), [], 'conversation avec l\'assistant effacée');
  // Il peut redemander à rejoindre avec le code : la demande attend de nouveau un responsable.
  await paul.page.fill('#join-code', (await g.lire(`families/${fid}`)).code);
  await paul.page.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
});

// Tanguy, 20/11 : une invitation par e-mail vaut 30 jours. Passé ce délai, le responsable la voit « expirée »
// et peut la renvoyer ; le proche ne la voit plus, et ne peut plus entrer avec.
test('Invitation par e-mail : « Inviter cette personne ? » avant l\'envoi, « Annuler » demande confirmation, l\'adresse tient sur une ligne', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
  const adresse = 'christophe.delacroix@exemple.fr';

  // Le clavier traite le champ comme une adresse (Tanguy, 14/12) : ni majuscule, ni correction, ni soulignement ; les
  // espaces tapés après les points disparaissent et l'adresse repasse en minuscules en quittant le champ.
  const reglages = await julie.page.locator('#invite-email').evaluate((el) => ['type', 'inputmode', 'autocapitalize', 'autocorrect', 'spellcheck'].map((a) => el.getAttribute(a)).join(' '));
  assert.strictEqual(reglages, 'email email none off false');
  await julie.page.locator('#invite-email').pressSequentially('Christophe. Delacroix@exemple. fr');
  await julie.page.locator('#invite-email').blur();
  assert.strictEqual(await julie.page.inputValue('#invite-email'), adresse);

  // « Annuler » dans la fenêtre : rien ne part, l'adresse reste dans le champ.
  await julie.page.fill('#invite-email', adresse);
  await julie.page.click('#form-invite button[type=submit]');
  const question = await g.texteFenetre(julie);
  assert.match(question, /Inviter cette personne \?/);
  assert.ok(question.includes(adresse), `l'adresse est dans la fenêtre : ${question}`);
  await g.repondre(julie, 'Annuler');
  assert.strictEqual((await g.liste(`families/${fid}/invitations`)).length, 0);
  assert.strictEqual(g.dernierMail(adresse), null, 'aucun e-mail parti');
  assert.strictEqual(await julie.page.inputValue('#invite-email'), adresse);

  // « Inviter » : l'e-mail part, la ligne arrive avec « Envoyée à l'instant », l'adresse sur une seule ligne.
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter');
  await g.toast(julie, 'Invitation envoyée à');
  const ligne = julie.page.locator('#invitations-sent li', { hasText: adresse });
  await ligne.waitFor();
  assert.match(await ligne.innerText(), /Envoyée à l’instant/);
  const h = await ligne.locator('.invitation-email').evaluate((el) => ({ h: el.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(el).lineHeight) }));
  assert.ok(h.h < h.lh * 1.5, `adresse sur une ligne (${h.h} px pour une ligne de ${h.lh} px)`);
  await g.verifierLargeur(julie, 'invitation en attente');

  // « Annuler » sur la ligne : « Garder » ne change rien, « Oui, annuler » efface l'invitation.
  await ligne.locator('button', { hasText: 'Annuler' }).click();
  assert.match(await g.texteFenetre(julie), /Annuler l'invitation \?/);
  await g.repondre(julie, 'Garder');
  assert.strictEqual((await g.liste(`families/${fid}/invitations`)).length, 1);
  await ligne.locator('button', { hasText: 'Annuler' }).click();
  await g.repondre(julie, 'Oui, annuler');
  await g.toast(julie, 'Invitation annulée');
  await ligne.waitFor({ state: 'detached' });
  assert.strictEqual((await g.liste(`families/${fid}/invitations`)).length, 0);
});

test('Invitation par e-mail de plus de 30 jours : « Invitation expirée » chez le responsable, « Renvoyer » la remet en route', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
  await julie.page.fill('#invite-email', 'paul@exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter'); // « Inviter cette personne ? »
  await g.toast(julie, 'Invitation envoyée à');
  const ligne = julie.page.locator('#invitations-sent li', { hasText: 'paul@exemple.fr' });
  await ligne.waitFor();
  assert.doesNotMatch(await ligne.innerText(), /expirée/);
  assert.strictEqual(await ligne.locator('button', { hasText: 'Renvoyer' }).count(), 0);

  // 31 jours plus tard.
  const invitation = banc.s.db.doc(`families/${fid}/invitations/paul@exemple.fr`);
  await invitation.update({ createdAt: new Date(Date.now() - 31 * 24 * 3600 * 1000) });
  await julie.page.locator('#invitations-sent li.invitation-expiree', { hasText: 'Invitation expirée' }).waitFor();
  await g.verifierLargeur(julie, 'invitation expirée');

  // Paul se connecte : l'invitation périmée ne lui est pas proposée.
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme' });
  await paul.page.waitForTimeout(1500);
  assert.strictEqual(await paul.page.locator('#invitations form').count(), 0, 'pas de carte d\'invitation périmée');
  assert.ok(!(await g.liste(`families/${fid}/members`)).some((m) => m.email === 'paul@exemple.fr'), 'Paul n\'est pas entré');

  // Julie touche « Renvoyer » : un nouvel e-mail part, l'invitation repart pour 30 jours.
  const avant = g.dernierMail('paul@exemple.fr');
  await julie.page.locator('#invitations-sent li', { hasText: 'paul@exemple.fr' }).locator('button', { hasText: 'Renvoyer' }).click();
  await g.toast(julie, 'Invitation envoyée à');
  await julie.page.locator('#invitations-sent li.invitation-expiree').waitFor({ state: 'detached' });
  await g.attendreBase(async () => Date.now() - (await invitation.get()).get('createdAt').toMillis() < 60_000, 'date de l\'invitation remise à aujourd\'hui');
  assert.notStrictEqual(g.dernierMail('paul@exemple.fr'), avant, 'un nouvel e-mail d\'invitation est parti');

  // Paul rouvre l'appli : l'invitation l'attend, il entre directement.
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-invited');
  await paul.page.click('#invitations button[type=submit]');
  await g.attendreVue(paul, 'view-home');
});
