// Plusieurs proches en même temps (audit du 19/11) : trois envois au même instant, deux appels vers la tablette au
// même instant, deux responsables qui nomment chacun un responsable, photo supprimée pendant qu'un autre la regarde ;
// adresse e-mail incomplète (« paul@exemple ») refusée à la connexion et à l'invitation.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;

banc.brancher();

async function trois() {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const marc = await banc.telephone('Marc');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  await g.rejoindre(julie, fid, marc, { email: 'marc@exemple.fr', prenom: 'Marc' });
  return { julie, paul, marc, fid, tab };
}

test('Trois proches envoient une photo puis un message au même instant : tout arrive, chez tout le monde', async () => {
  const { julie, paul, marc, fid } = await trois();
  const tels = [julie, paul, marc];
  for (const t of tels) {
    await g.ouvrirTuile(t, 'photos');
    await t.page.click('.fab[data-add="photo"]');
    await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
    await t.page.setInputFiles('#in-photo-gallery', await g.photo({ texte: t.nom, largeur: 800, hauteur: 600 }));
    await t.page.locator('#btn-send').filter({ visible: true }).waitFor();
  }
  if (banc.WEBKIT) {
    // Sur WebKit, trois envois Storage au même instant bloquent l'émulateur Storage pour tout le reste du morceau
    // (CI 44701139869 et 44706465956, iPhone SE puis iPhone 15 : les photos n'arrivent jamais, les essais suivants
    // tombent en cascade). Pas reproduit sur Chromium, ni l'appli en cause d'après ce banc : on envoie en quinconce,
    // chacun attend que sa photo soit arrivée avant que le suivant appuie.
    let n = 1; // la première photo de Julie (installation)
    for (const t of tels) {
      await t.page.click('#btn-send');
      n += 1;
      const voulu = n;
      await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'photo').length >= voulu, `photo de ${t.nom}`, 60_000);
      await t.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 30_000 });
    }
  } else {
    // Les requêtes vers l'émulateur Storage passent une par une (banc.js versStorage, branché dans telephone) :
    // trois évaluations de règles au même instant pouvaient le bloquer pour le reste du morceau.
    await Promise.all(tels.map((t) => t.page.click('#btn-send')));
  }
  // Ce qui compte : les trois photos arrivent, chez tout le monde. Pas le petit mot « Envoyé » : trois iPhone
  // simulés sur une machine de CI chargée dépassent parfois les 15 s après lesquelles l'appli dit « Le serveur ne
  // répond pas : l'envoi partira tout seul » (CI du 20/11, iPhone SE) ; l'envoi finit quand même, et on l'attend
  // jusqu'au bout pour ne jamais fermer un téléphone au milieu d'un envoi.
  // La première photo de Julie (installation) plus les trois.
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === 'photo').length === 4, '4 photos', 90_000);
  for (const t of tels) await t.page.waitForFunction(() => document.querySelectorAll('#photos li.shot').length === 4, null, { timeout: 30_000 });
  // Le mot vient après l'accusé du serveur (famille.js, form-post : await serveurMuet(envoi), puis toast), alors que
  // la photo est déjà dans la base (lue par le banc) et dans la liste de chaque téléphone : chez l'envoyeur, la liste
  // montre sa photo dès l'écriture locale (onSnapshot, watchType). Sur une CI chargée, l'accusé arrivait parfois
  // quelques centaines de ms après (CI 46203349147 : « Marc : un mot après l'envoi ([]) » 0,3 s après sa photo en
  // base). On attend donc le mot, au plus 15 s de « serveur muet » plus de la marge, au lieu de le lire tout de suite.
  for (const t of tels) {
    const vu = await t.page.waitForFunction(
      () => (window.__toastsVus || []).some((v) => /^Envoyé|^Photo envoyée|termine automatiquement/.test(v.texte)),
      null, { timeout: 25_000 },
    ).then(() => true, () => false);
    const vus = await t.page.evaluate(() => (window.__toastsVus || []).map((v) => v.texte));
    assert.ok(vu, `${t.nom} : un mot après l'envoi (${JSON.stringify(vus)})`);
  }
  for (const t of tels) await t.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  for (const t of tels) { await g.retourAccueil(t); await g.ouvrirTuile(t, 'messages'); }
  for (const t of tels) await t.page.fill('#message-text', `Bisous de ${t.nom}`);
  await Promise.all(tels.map((t) => t.page.click('#btn-message')));
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).filter((p) => /^Bisous de/.test(p.text || '')).length === 3, '3 messages', 60_000);
  // Écran Messages refait (23/12) : une ligne « Aujourd'hui » au-dessus des cartes ; on compte les cartes arrivées.
  for (const t of tels) await t.page.waitForFunction(() => document.querySelectorAll('#messages li.msg:not(.en-route)').length === 3, null, { timeout: 30_000 });
});

test('Deux proches appellent la tablette au même instant : un seul appel sonne, l\'autre entend « déjà en communication »', async () => {
  const { julie, paul, fid, tab } = await trois();
  await tablette.ouvrir(fid, tab);
  for (const t of [julie, paul]) {
    await t.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
    await t.page.click('#tile-call');
    await t.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Appeler' }).waitFor();
  }
  await Promise.all([g.repondre(julie, 'Appeler'), g.repondre(paul, 'Appeler')]);
  // L'un des deux entend « déjà en communication » (le mot reste 4 s), l'autre sonne ; un seul appel vivant.
  const dejaEnCours = (t) => t.page.locator('#call-status', { hasText: 'déjà en communication' })
    .waitFor({ timeout: 12_000 }).then(() => t);
  const perdant = await Promise.any([dejaEnCours(julie), dejaEnCours(paul)]);
  const gagnant = perdant === julie ? paul : julie;
  await gagnant.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  // L'appel du perdant est clos juste après son mot (écriture qui part en arrière-plan) : on attend la base.
  const qui = await g.attendreBase(async () => {
    const l = (await g.liste(`families/${fid}/calls`)).filter((c) => c.state === 'ringing');
    return l.length === 1 && l[0].callerName;
  }, 'un seul appel qui sonne', 15_000);
  assert.strictEqual(qui, gagnant.nom);
  await perdant.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await perdant.page.waitForTimeout(2500);
  assert.strictEqual(await perdant.page.locator('.dialog-back', { hasText: 'message vidéo' }).count(), 0, 'pas de « laisser un message vidéo »');
  await gagnant.page.click('#call-hangup');
  await gagnant.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Deux responsables nomment chacun un responsable au même instant : les deux sont gardés', async () => {
  const { julie, paul, marc, fid } = await trois();
  await s.db.doc(`families/${fid}`).update({ admins: s.FieldValue.arrayUnion(paul.uid) });
  const lea = await banc.telephone('Lea');
  await g.rejoindre(julie, fid, lea, { email: 'lea@exemple.fr', prenom: 'Lea', genre: 'femme' });
  for (const t of [julie, paul]) await g.ouvrirFamille(t);
  await julie.page.click('button[aria-label="Actions pour Marc"]');
  await g.repondre(julie, 'Rendre responsable');
  await paul.page.locator('button[aria-label="Actions pour Lea"]').click();
  await g.repondre(paul, 'Rendre responsable');
  await Promise.all([g.repondre(julie, 'Rendre responsable', { fait: 'est responsable' }), g.repondre(paul, 'Rendre responsable', { fait: 'est responsable' })]);
  const f = await g.attendreBase(async () => {
    const fam = await g.lire(`families/${fid}`);
    return fam.admins.includes(marc.uid) && fam.admins.includes(lea.uid) && fam;
  }, 'Marc et Léa responsables');
  assert.ok(f.admins.includes(paul.uid), 'Paul reste responsable');
});

test('Photo supprimée par Julie pendant que Paul la regarde en grand : la visionneuse se ferme avec un mot', async () => {
  const { julie, paul } = await trois();
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Plage' }));
  await julie.page.fill('#post-text', 'A la plage');
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  await g.ouvrirTuile(paul, 'photos');
  await paul.page.locator('#photos li.shot', { hasText: 'A la plage' }).locator('.shot-frame').click();
  await paul.page.locator('#viewer').waitFor({ state: 'visible' });
  await julie.page.locator('#photos li.shot', { hasText: 'A la plage' }).locator('button[aria-label*="Supprimer"]').click();
  await g.repondre(julie, 'Supprimer');
  await paul.page.locator('#viewer').waitFor({ state: 'hidden', timeout: 10_000 });
  await g.toast(paul, 'Cette photo a été retirée');
  await g.attendreVue(paul, 'view-photos');
  assert.strictEqual(await paul.page.locator('#photos li.shot', { hasText: 'A la plage' }).count(), 0);
});

test('Adresse e-mail sans « .fr » : refusée à la connexion et à l\'invitation, rien d\'envoyé', async () => {
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  await paul.page.fill('#login-email', 'paul@exemple');
  await paul.page.click('#btn-email');
  await paul.page.locator('#login-error', { hasText: 'semble incomplète' }).waitFor();
  assert.ok(await paul.page.locator('#email-sent').isHidden(), 'pas de « Regardez vos e-mails »');
  assert.strictEqual((await g.codesEmail('paul@exemple')).length, 0, 'aucun lien parti');

  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.fill('#invite-email', 'lea@exemple');
  await julie.page.click('#form-invite button[type=submit]');
  assert.match(await g.texteFenetre(julie), /semble incomplète/);
  await g.repondre(julie, 'OK');
  assert.strictEqual((await g.liste(`families/${fid}/invitations`)).length, 0);
  assert.strictEqual(s.boite.filter((m) => m.a === 'lea@exemple').length, 0);
});

test('Même adresse invitée deux fois (renvoi, ou deux responsables au même instant) : l\'e-mail repart, aucun « n\'a pas pu être enregistrée »', async () => {
  const { julie, paul, fid } = await trois();
  await s.db.doc(`families/${fid}`).update({ admins: s.FieldValue.arrayUnion(paul.uid) });
  for (const t of [julie, paul]) {
    await t.page.click('#btn-invite');
    await g.attendreVue(t, 'view-invite');
    await t.page.locator('#invite-email-card').waitFor({ state: 'visible' });
    await t.page.fill('#invite-email', 'lea@exemple.fr');
  }
  await Promise.all([julie.page.click('#form-invite button[type=submit]'), paul.page.click('#form-invite button[type=submit]')]);
  await Promise.all([g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' }), g.repondre(paul, 'Inviter', { fait: 'Invitation envoyée' })]);
  // Plus tard, Julie la renvoie parce que Léa ne l'a pas reçue.
  await julie.page.fill('#invite-email', 'Lea@exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' }); // « Inviter cette personne ? »
  assert.strictEqual(s.boite.filter((m) => m.a === 'lea@exemple.fr').length, 3, 'un e-mail par envoi');
  assert.deepStrictEqual((await g.liste(`families/${fid}/invitations`)).map((i) => i.id), ['lea@exemple.fr']);
  for (const t of [julie, paul]) assert.strictEqual(await t.page.locator('.dialog-back').count(), 0, `${t.nom} : aucune fenêtre d'erreur`);
});

test('Demande acceptée par Julie pendant que Paul la refuse : Ana reste dans la famille ; refusée puis acceptée : rien ne casse', async () => {
  const { julie, paul, fid } = await trois();
  await s.db.doc(`families/${fid}`).update({ admins: s.FieldValue.arrayUnion(paul.uid) });
  await paul.page.reload();
  await g.attendreVue(paul, 'view-home', 30_000);
  await g.fermerAccueil(paul);
  const { code } = await g.lire(`families/${fid}`);
  const demande = async (tel, email, prenom) => {
    await g.inscrire(tel, email, prenom, { genre: 'femme', suite: `?code=${code}` });
    await g.attendreVue(tel, 'view-join');
    await tel.page.click('#form-join button[type=submit]');
    await g.attendreVue(tel, 'view-pending');
    for (const t of [julie, paul]) await t.page.locator('#badges-liste > .join-card', { hasText: prenom }).waitFor();
  };
  const ana = await banc.telephone('Ana');
  await demande(ana, 'ana@exemple.fr', 'Ana');
  // Paul ouvre la demande, la fenêtre est ouverte ; Julie accepte ; Paul touche « Refuser ».
  await g.ouvrirCarte(paul, '#badges-liste > .join-card:has-text("Ana")');
  await paul.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Ana veut rejoindre la famille' }).waitFor();
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Ana")');
  await g.repondre(julie, 'Accepter', { fait: 'Ana a rejoint la famille' }); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreVue(ana, 'view-home');
  await g.repondre(paul, 'Refuser');
  await g.rate(paul, 'Demande déjà acceptée');
  await g.repondre(paul, 'Fermer');
  await new Promise((r) => setTimeout(r, 1500));
  const fiche = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'ana@exemple.fr');
  assert.strictEqual(fiche && fiche.status, 'active', 'Ana toujours dans la famille');
  assert.strictEqual(await g.vue(ana), 'view-home');

  // L'inverse : Paul refuse, puis Julie (écran pas encore à jour) accepte.
  const zoe = await banc.telephone('Zoe');
  await demande(zoe, 'zoe@exemple.fr', 'Zoe');
  await julie.page.evaluate(() => { window.__carteZoe = [...document.querySelectorAll('#badges-liste > .join-card')].find((c) => c.textContent.includes('Zoe')); });
  await g.ouvrirCarte(paul, '#badges-liste > .join-card:has-text("Zoe")');
  await g.repondre(paul, 'Refuser', { fait: 'Demande non acceptée' });
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/members`)).some((m) => m.email === 'zoe@exemple.fr'), 'demande de Zoé retirée');
  // La carte a disparu chez Julie, ou elle a eu le temps de toucher « Accepter » : jamais « L'acceptation a échoué ».
  await julie.page.evaluate(() => { const c = window.__carteZoe; if (c) c.click(); });
  await julie.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Accepter' }).click({ timeout: 2000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  assert.strictEqual(await julie.page.locator('.dialog-back', { hasText: 'pas encore dans la famille' }).count(), 0);
  assert.ok(!(await g.liste(`families/${fid}/members`)).some((m) => m.email === 'zoe@exemple.fr'), 'Zoé pas entrée');
});

test('Premier usage (Tanguy, 20/11) : faute de frappe dans l\'adresse corrigée d\'un toucher, prénom sans exemple, guide qui montre « Envoyer une photo »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // Invitation : « Vouliez-vous dire … ? » sous la ligne du champ, « Corriger » remplace l'adresse.
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.fill('#invite-email', 'paul@gmial.com');
  await julie.page.locator('#invite-email').blur();
  const propInvite = julie.page.locator('#form-invite + .mel-suggestion');
  await propInvite.filter({ hasText: 'paul@gmail.com' }).waitFor();
  await propInvite.locator('button', { hasText: 'Corriger' }).click();
  assert.strictEqual(await julie.page.inputValue('#invite-email'), 'paul@gmail.com');
  assert.ok(await propInvite.isHidden());

  // Connexion de Paul : même proposition ; une adresse juste n'en a pas.
  const { code } = await g.lire(`families/${fid}`);
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul, `?code=${code}`);
  await g.attendreVue(paul, 'view-login');
  await paul.page.fill('#login-email', 'paul@orange.f');
  await paul.page.locator('#login-email').blur();
  await paul.page.locator('#form-email .mel-suggestion', { hasText: 'paul@orange.fr' }).waitFor();
  await paul.page.fill('#login-email', 'paul@exemple.fr');
  await paul.page.locator('#login-email').blur();
  await paul.page.waitForTimeout(300);
  assert.ok(await paul.page.locator('#form-email .mel-suggestion').isHidden(), 'rien sous une adresse juste');
  await paul.page.goto(banc.origine + `/?code=${code}`);
  await g.seConnecter(paul, 'paul@exemple.fr', `?code=${code}`);
  await g.attendreVue(paul, 'view-moi');
  assert.strictEqual(await paul.page.getAttribute('#moi-prenom', 'placeholder'), 'Votre prénom');
  await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme' });
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
  await julie.page.click('#view-invite .page-head .back').catch(() => {});
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:not([hidden])');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' }); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreVue(paul, 'view-home');
  await paul.page.locator('.guide-back').waitFor();
  assert.match(await paul.page.locator('.guide').innerText(), /Touchez « Envoyer une photo », en haut de l'accueil/);
});

// Barre du bas Accueil, Photos, Réglages, Aide (Tanguy, 07/12) ; « Besoin d'aide ? » gardé en haut de Réglages et de
// Mon profil (Tanguy, 08/12 : doublon permis, tant que Retour ramène où l'on était) et sous les erreurs de connexion
// (20/11). Sur le banc, l'assistant (mapapote.fr) n'est pas chargé : connecté, la page Aide s'ouvre ; pas encore
// connecté, l'adresse e-mail.
test('Aide : dans la barre du bas (4 boutons), « Besoin d\'aide ? » en haut de Réglages et sous une erreur de connexion', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  assert.deepStrictEqual(await julie.page.locator('#nav .nav-item').allInnerTexts(), ['Accueil', 'Photos', 'Aide', 'Réglages']);
  assert.strictEqual(await julie.page.locator('#btn-gear').count(), 0, 'plus de roue à côté de la cloche');
  await julie.page.click('#nav-reglages');
  await g.attendreVue(julie, 'view-settings');
  await julie.page.click('#view-settings [data-aide]');
  await g.attendreVue(julie, 'view-support');
  // Tout en bas de l'Aide : la version de l'appli, à donner si la famille nous contacte (Tanguy, 08/12).
  await julie.page.locator('#aide-version', { hasText: /^Version du 8 décembre à \d+ h \d+ · abc1234/ }).waitFor();
  // Depuis « Besoin d'aide ? », l'Aide s'empile : flèche retour, barre du bas gardée ; la flèche ramène aux Réglages.
  assert.ok(await julie.page.locator('#nav').isVisible(), 'la barre du bas reste sur l\'Aide');
  await julie.page.click('#view-support .page-head .back');
  await g.attendreVue(julie, 'view-settings');
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-aide]');
  await g.attendreVue(julie, 'view-support');

  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  assert.ok(await paul.page.locator('#view-login .lien-aide').isHidden(), 'pas de lien d\'aide sans erreur');
  await paul.page.fill('#login-email', 'paul@exemple');
  await paul.page.click('#btn-email');
  await paul.page.locator('#login-error', { hasText: 'semble incomplète' }).waitFor();
  await paul.page.click('#view-login .lien-aide');
  assert.match(await g.texteFenetre(paul), /contact@mapapote\.fr/);
});

// « Petits rappels » (Tanguy, 20/11) : le serveur propose une photo à un proche quand la personne âgée n'a rien reçu depuis 7 jours
// (functions/relances-photos.js). Ici : l'interrupteur (allumé au départ, coupé = noté dans sa fiche privée) et la
// notification, qui ouvre l'envoi d'une photo.
test('Petits rappels : interrupteur dans Réglages (Mon profil), allumé au départ ; la notification ouvre l\'envoi d\'une photo', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(julie);
  await julie.page.locator('#rappels-photos-row').waitFor({ state: 'visible' });
  await julie.page.locator('#rappels-photos-text', { hasText: 'Pour penser à envoyer à' }).waitFor();
  assert.ok(await julie.page.locator('#rappels-photos').isChecked(), 'allumé au départ');
  // Couper demande une confirmation (Tanguy, 14/12) : « Annuler » le laisse allumé.
  await julie.page.click('#rappels-photos-row');
  assert.match(await g.texteFenetre(julie), /Couper ces rappels \? Papote ne vous préviendra plus quand .+ n'a rien reçu depuis 7 jours, ni quand vous n'avez rien envoyé depuis 14 jours\./);
  await g.repondre(julie, 'Annuler');
  assert.ok(await julie.page.locator('#rappels-photos').isChecked(), 'Annuler : reste allumé');
  await julie.page.click('#rappels-photos-row');
  await g.repondre(julie, 'Couper');
  await g.faitBref(julie, 'Rappels d\'envoi coupés');
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'famille').id;
  await g.attendreBase(async () => (await g.lire(`families/${fid}/members/${uid}/private/push`))?.rappelsPhotos === false, 'rappelsPhotos: false');
  await julie.page.reload();
  await g.ouvrirProfil(julie);
  await julie.page.locator('#rappels-photos-row').waitFor({ state: 'visible' });
  await julie.page.waitForFunction(() => !document.getElementById('rappels-photos').checked);
  // Toucher la notification : l'appli s'ouvre sur l'envoi d'une photo.
  await g.ouvrir(julie, `?famille=${fid}&envoyer=photo`);
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
});
