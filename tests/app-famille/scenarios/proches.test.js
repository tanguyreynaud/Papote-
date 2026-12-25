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
  await julie.page.click('#tile-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
  await julie.page.fill('#invite-email', 'Paul@Exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' }); // « Inviter cette personne ? »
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
  const carte = julie.page.locator('#badges-liste > .join-card', { hasText: 'Marc' });
  await carte.waitFor();
  assert.match(await carte.innerText(), /Marc veut nous rejoindre/);
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Marc")');
  assert.match(await g.texteFenetre(julie), /Marc veut rejoindre la famille[\s\S]*marc@exemple\.fr/);
  await g.repondre(julie, 'Accepter', { fait: 'Marc a rejoint la famille' });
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

  const carte = julie.page.locator('#badges-liste > .join-card', { hasText: 'Kevin' });
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Kevin")');
  await g.repondre(julie, 'Refuser', { fait: 'Demande non acceptée' });
  await g.attendreVue(inconnu, 'view-join');
  assert.match(await g.texteFenetre(inconnu), /Votre demande n'a pas été acceptée pour le moment/); // dit calmement (24/12)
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
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:not([hidden])');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' }); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  const uidPaul = (await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Paul').id;

  // Julie rend Paul responsable (Réglages > membres, menu ⋮).
  await g.ouvrirFamille(julie);
  await julie.page.click('button[aria-label="Actions pour Paul"]');
  await g.repondre(julie, 'Rendre responsable');
  await g.repondre(julie, 'Rendre responsable', { fait: 'est responsable' });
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
  const reponse = g.repondre(julie, 'Retirer', { fait: 'Paul ne fait plus partie de la famille' });
  assert.match(await g.texteFenetre(paul), /Vous ne faites plus partie de la famille de Mamie Emma/);
  assert.ok(Date.now() - retire < 3500, `le message arrive tout de suite (${Date.now() - retire} ms), sans attendre le ménage du téléphone`);
  await g.repondre(paul, 'OK');
  await g.attendreVue(paul, 'view-join');
  await reponse;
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
test('Invitation par e-mail : « Inviter cette personne ? » avant l\'envoi, « Renvoyer l’e-mail » et « Annuler » sur la ligne (renvoi limité, annulation confirmée), l\'adresse tient sur une ligne', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#tile-invite');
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
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' });
  const ligne = julie.page.locator('#invitations-sent li', { hasText: adresse });
  await ligne.waitFor();
  assert.match(await ligne.innerText(), /Envoyée à l’instant/);
  const h = await ligne.locator('.invitation-email').evaluate((el) => ({ h: el.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(el).lineHeight) }));
  assert.ok(h.h < h.lh * 1.5, `adresse sur une ligne (${h.h} px pour une ligne de ${h.lh} px)`);
  await g.verifierLargeur(julie, 'invitation en attente');

  // Deux boutons distincts sur la ligne (Tanguy, 16/12) : « Renvoyer l'e-mail » et « Annuler ».
  const renvoyer = () => ligne.locator('button.invitation-renvoyer').click();
  const annuler = () => ligne.locator('button.invitation-annuler').click();
  assert.match(await ligne.innerText(), /Renvoyer l’e-mail[\s\S]*Annuler/);

  // Renvoyer juste après l'envoi : rien ne part, on dit calmement quand ce sera possible.
  const premier = g.dernierMail(adresse);
  await renvoyer();
  assert.match(await g.texteFenetre(julie), /L’e-mail vient de partir\. Vous pourrez le renvoyer dans \d+ minutes?/);
  await g.repondre(julie, 'OK');
  assert.strictEqual(g.dernierMail(adresse), premier, 'pas de 2e e-mail en rafale');

  // 15 minutes plus tard : l'e-mail repart, la ligne dit « Renvoyée à l'instant », la date de l'invitation suit.
  const invitation = banc.s.db.doc(`families/${fid}/invitations/${adresse}`);
  await invitation.update({ createdAt: new Date(Date.now() - 15 * 60 * 1000) });
  // Fenêtre de confirmation (Tanguy, 16/12) : « Annuler » ne renvoie rien, « Renvoyer » renvoie.
  await renvoyer();
  assert.match(await g.texteFenetre(julie), /Renvoyer l’e-mail d’invitation \?/);
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(g.dernierMail(adresse), premier, 'rien n\'est parti');
  await renvoyer();
  await g.repondre(julie, 'Renvoyer', { fait: 'E-mail renvoyé' });
  await ligne.filter({ hasText: 'Renvoyée à l’instant' }).waitFor();
  assert.notStrictEqual(g.dernierMail(adresse), premier, 'un nouvel e-mail d\'invitation est parti');
  await g.attendreBase(async () => Date.now() - (await invitation.get()).get('createdAt').toMillis() < 60_000, 'date du dernier envoi');
  await g.verifierLargeur(julie, 'invitation renvoyée');

  // Annuler : « Garder » ne change rien, « Oui, annuler » efface l'invitation.
  await annuler();
  assert.match(await g.texteFenetre(julie), /Annuler l'invitation \?/);
  await g.repondre(julie, 'Garder');
  assert.strictEqual((await g.liste(`families/${fid}/invitations`)).length, 1);
  await annuler();
  await g.repondre(julie, 'Oui, annuler', { fait: 'Invitation annulée' });
  await ligne.waitFor({ state: 'detached' });
  assert.strictEqual((await g.liste(`families/${fid}/invitations`)).length, 0);
});

test('Invitation par e-mail : l\'e-mail renvoyé ne part pas (panne), « Réessayer » le renvoie', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#tile-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
  await julie.page.fill('#invite-email', 'paul@exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' });
  await banc.s.db.doc(`families/${fid}/invitations/paul@exemple.fr`).update({ createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000) });
  const ligne = julie.page.locator('#invitations-sent li', { hasText: 'paul@exemple.fr' });
  await ligne.filter({ hasText: 'Envoyée il y a 2 jours' }).waitFor();
  const avant = g.dernierMail('paul@exemple.fr');
  banc.pannes.set('inviterParEmail', { status: 'UNAVAILABLE' });
  await ligne.locator('button.invitation-renvoyer').click();
  await g.repondre(julie, 'Renvoyer');
  assert.match(await g.texteFenetre(julie), /L’e-mail n’est pas parti/);
  banc.tolerer(julie, /503.*inviterParEmail/); // la panne voulue, écrite par le navigateur dans la console
  assert.strictEqual(g.dernierMail('paul@exemple.fr'), avant);
  banc.pannes.delete('inviterParEmail');
  await g.repondre(julie, 'Réessayer');
  await g.fait(julie, 'E-mail renvoyé');
  assert.notStrictEqual(g.dernierMail('paul@exemple.fr'), avant, 'l\'e-mail est reparti');
});

test('Invitation par e-mail de plus de 30 jours : « Invitation expirée » chez le responsable, « Renvoyer l’e-mail d’invitation » la remet en route', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#tile-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
  await julie.page.fill('#invite-email', 'paul@exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' }); // « Inviter cette personne ? »
  const ligne = julie.page.locator('#invitations-sent li', { hasText: 'paul@exemple.fr' });
  await ligne.waitFor();
  assert.doesNotMatch(await ligne.innerText(), /expirée/);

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

  // Julie touche « Renvoyer l'e-mail » sur la ligne : un nouvel e-mail part, l'invitation
  // repart pour 30 jours.
  const avant = g.dernierMail('paul@exemple.fr');
  await julie.page.locator('#invitations-sent li', { hasText: 'paul@exemple.fr' }).locator('button.invitation-renvoyer').click();
  await g.repondre(julie, 'Renvoyer', { fait: 'E-mail renvoyé' });
  await julie.page.locator('#invitations-sent li.invitation-expiree').waitFor({ state: 'detached' });
  await g.attendreBase(async () => Date.now() - (await invitation.get()).get('createdAt').toMillis() < 60_000, 'date de l\'invitation remise à aujourd\'hui');
  assert.notStrictEqual(g.dernierMail('paul@exemple.fr'), avant, 'un nouvel e-mail d\'invitation est parti');

  // Paul rouvre l'appli : l'invitation l'attend, il entre directement.
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-invited');
  await paul.page.click('#invitations button[type=submit]');
  await g.attendreVue(paul, 'view-home');
});

// Tanguy, 14/12 : les demandes s'empilaient en haut de l'accueil (trois demandes = plus de la moitié de l'écran, les
// cases poussées dessous). Elles sont maintenant dans les cartes « à faire » : une seule à l'écran, on glisse, et
// « Accepter » fait arriver la suivante.
test('Trois demandes pour rejoindre : une seule carte à l\'écran, des points, « Accepter » passe à la suivante', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const casesAvant = await julie.page.locator('#view-home .tiles').boundingBox();
  for (const [prenom, genre] of [['Marc', 'homme'], ['Claire', 'femme'], ['Hugo', 'homme']]) {
    const t = await banc.telephone(prenom);
    await g.inscrire(t, `${prenom.toLowerCase()}@exemple.fr`, prenom, { genre, suite: `?code=${code}` });
    await g.attendreVue(t, 'view-join');
    await t.page.click('#form-join button[type=submit]');
    await g.attendreVue(t, 'view-pending');
    await julie.page.locator('#badges-liste > .join-card', { hasText: prenom }).waitFor({ state: 'attached' });
  }
  const etat = () => julie.page.evaluate(() => {
    const l = document.getElementById('badges-liste');
    // Dans un navigateur, « Installer Papote » passe avant les demandes (Tanguy, 23/12) : on glisse jusqu'à la 1re.
    const j = l.querySelector(':scope > .join-card:not([hidden])');
    if (j) l.scrollLeft += j.getBoundingClientRect().left - l.getBoundingClientRect().left;
    const L = innerWidth;
    const cartes = [...l.querySelectorAll(':scope > .join-card:not([hidden])')];
    const aLEcran = cartes.filter((c) => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= L + 1; });
    return {
      demandes: cartes.length,
      aLEcran: aLEcran.map((c) => c.querySelector('strong').textContent.split(' ')[0]), // « Marc veut nous rejoindre » → Marc
      points: document.getElementById('badges-points').children.length,
      pointsVus: !document.getElementById('badges-points').hidden,
      cases: Math.round(document.querySelector('#view-home .tiles').getBoundingClientRect().top),
      haut: innerHeight,
    };
  });
  await julie.page.waitForFunction(() => document.querySelectorAll('#badges-liste > .join-card:not([hidden])').length === 3);
  await julie.page.waitForTimeout(600); // la place des cartes finit de glisser
  let e = await etat();
  assert.strictEqual(e.aLEcran.length, 1, `une seule demande à l'écran : ${JSON.stringify(e)}`);
  assert.ok(e.pointsVus && e.points >= 3, `un point par carte : ${JSON.stringify(e)}`);
  // Les cases restent à l'écran : la place prise est celle d'UNE carte, pas de trois.
  assert.ok(e.cases < e.haut - 150 && e.cases - casesAvant.y < 200, `les cases restent à l'écran : ${JSON.stringify(e)} (avant ${Math.round(casesAvant.y)})`);

  // « Accepter » la première : elle part, la suivante est à l'écran, seule.
  const premiere = e.aLEcran[0];
  await g.ouvrirCarte(julie, `#badges-liste > .join-card:has-text("${premiere}")`);
  await g.repondre(julie, 'Accepter', { fait: `${premiere} a rejoint la famille` });
  await julie.page.waitForFunction(() => document.querySelectorAll('#badges-liste > .join-card:not([hidden])').length === 2, null, { timeout: 10_000 });
  await julie.page.waitForTimeout(600);
  e = await etat();
  assert.strictEqual(e.aLEcran.length, 1, JSON.stringify(e));
  assert.notStrictEqual(e.aLEcran[0], premiere);
  // « Refuser » la suivante, puis la dernière acceptée : plus aucune demande.
  const deuxieme = e.aLEcran[0];
  await g.ouvrirCarte(julie, `#badges-liste > .join-card:has-text("${deuxieme}")`);
  await g.repondre(julie, 'Refuser', { fait: 'Demande non acceptée' });
  await julie.page.waitForFunction(() => document.querySelectorAll('#badges-liste > .join-card:not([hidden])').length === 1, null, { timeout: 10_000 });
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:not([hidden])');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' });
  await julie.page.waitForFunction(() => document.querySelectorAll('#badges-liste > .join-card').length === 0, null, { timeout: 10_000 });
});

// Essai réel de Tanguy (14/12) : « Vos informations » remplies, code famille, « Demande envoyée » ; il se déconnecte
// pour accepter avec son compte responsable, puis se reconnecte : tout lui était redemandé. Les informations ne
// vivaient que sur le téléphone, et la déconnexion les efface. Elles sont maintenant sur la fiche dès la demande.
test('Déconnecté pendant l\'attente : à la reconnexion, « Demande envoyée » puis la famille, sans rien remplir de nouveau', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const marc = await banc.telephone('Marc');
  await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme', suite: `?code=${code}` });
  await g.attendreVue(marc, 'view-join');
  await marc.page.click('#form-join button[type=submit]');
  await g.attendreVue(marc, 'view-pending');
  // La fiche en attente porte déjà le genre, la photo, le numéro et la date de naissance ; la responsable voit la photo.
  const fiche = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'marc@exemple.fr');
  assert.strictEqual(fiche.status, 'pending');
  assert.strictEqual(fiche.genre, 'homme');
  assert.ok(fiche.face && fiche.face.startsWith('data:image/'), 'photo sur la fiche');
  assert.deepStrictEqual({ day: fiche.moi.day, month: fiche.moi.month, year: fiche.moi.year }, { day: 12, month: 5, year: 1985 });
  assert.ok(fiche.moi.tel, 'numéro gardé');
  assert.strictEqual(fiche.telephone, undefined, 'le numéro n\'entre dans « telephone » qu\'à l\'arrivée dans la famille');
  await julie.page.locator('#badges-liste > .join-card', { hasText: 'Marc' }).locator('.af-icone img').waitFor();

  const deconnecter = async () => {
    await marc.page.click('#view-pending [data-action="other-family"]');
    await g.attendreVue(marc, 'view-join');
    await marc.page.click('#join-logout');
    await g.repondre(marc, 'Se déconnecter');
    await g.attendreVue(marc, 'view-login');
  };
  // Reconnecté pendant l'attente : « Demande envoyée », pas « Vos informations ».
  await deconnecter();
  await g.seConnecter(marc, 'marc@exemple.fr');
  await g.attendreVue(marc, 'view-pending');

  // Déconnecté de nouveau ; Julie accepte entre-temps ; il revient : la famille, directement.
  await deconnecter();
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Marc")');
  await g.repondre(julie, 'Accepter', { fait: 'Marc a rejoint la famille' });
  await g.seConnecter(marc, 'marc@exemple.fr');
  await g.attendreVue(marc, 'view-home', 30_000);
  // Le numéro et l'anniversaire donnés au départ rejoignent la famille.
  await g.attendreBase(async () => (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'marc@exemple.fr')?.telephone, 'numéro de Marc');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/birthdays`)).some((b) => b.name === 'Marc'), 'anniversaire de Marc');
});

test('Inviter : « Envoyer une invitation » d\'abord (le lien), l\'e-mail pour un responsable seulement, le QR code en dernier', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const lire = async (t) => {
    await g.retourAccueil(t).catch(() => {});
    await t.page.click('#tile-invite');
    await g.attendreVue(t, 'view-invite');
    await t.page.locator('#invite-qr svg').waitFor();
    return t.page.locator('#view-invite h2, #view-invite .invite-ou').evaluateAll((l) => l.filter((e) => e.checkVisibility()).map((e) => e.textContent.trim()));
  };
  assert.deepStrictEqual(await lire(julie), ['Par WhatsApp, SMS…', 'ou', 'Par e-mail', 'ou', 'La personne est à côté de vous ?']);
  assert.match(await julie.page.locator('#invite-lien-card').innerText(), /Vous accepterez son arrivée/);
  if (process.env.PAPOTE_IMAGES) { await julie.page.waitForTimeout(700); await julie.page.screenshot({ path: `${process.env.PAPOTE_IMAGES}/2.png` }); }
  await julie.page.evaluate(() => { navigator.share = async (d) => { window.__partage = d; }; });
  await julie.page.click('#btn-share');
  assert.match(await julie.page.evaluate(() => window.__partage.url), /^https?:/, 'le lien part par le partage du téléphone');
  assert.deepStrictEqual(await lire(paul), ['Par WhatsApp, SMS…', 'ou', 'La personne est à côté de vous ?'], 'proche simple : pas d\'e-mail, pas de « ou » en trop');
  assert.match(await paul.page.locator('#invite-lien-card').innerText(), /Un responsable acceptera son arrivée/);
});
