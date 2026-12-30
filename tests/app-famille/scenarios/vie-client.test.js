// La vie d'un client jouée de bout en bout (24/12) : ce qui sautait aux yeux d'un vrai client et qu'aucun essai ne
// regardait. Avant l'arrivée de la tablette, SOS sans personne à appeler, annulation dans les 30 jours, carte refusée
// pour ce qui manque au retour, tablette réparée qui repart. Fonctions : PAPOTE_FONCTIONS=<dossier functions> tant que
// main n'a pas les nouvelles.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

const capture = async (t, nom) => { if (process.env.PAPOTE_CAPTURE) { await t.page.waitForTimeout(500); await t.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/${nom}.png` }); } };

async function ouvrirAdmin(hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone('Tanguy', { largeur: 390, hauteur: 780 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}
const corps = (t) => t.page.locator('#dc-corps');
const bouton = (t, nom) => corps(t).getByRole('button', { name: nom, exact: true });

/** Marie a commandé et entre dans l'appli ; la tablette est encore chez Papote, ou arrivée (`arrivee`). */
async function marieCommande({ arrivee = false, code = 'taper', largeur = 360, hauteur = 660 } = {}) {
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'marie@exemple.fr', nom: 'Marie Dupont', carte: true, proche: 'Mamie Emma' });
  // Reliée à sa famille pendant la préparation du colis, puis allumée chez Mamie Emma.
  const arriver = async () => {
    await a.simSurTablette(tablette);
    await s.appeler('gestionStock', { action: 'modifier', id: tablette.fiche, champs: { commande: id } }, a.TANGUY);
    await a.afficherCode(tablette);
    await s.appeler('gestionStock', { action: 'relier', stock: tablette.fiche, commande: id }, a.TANGUY);
    await a.entrerChezPapote(tablette);
    await a.preparerEtEnvoyer(id, tablette);
    s.avancer(2);
    await a.allumer(tablette);
  };
  if (arrivee) await arriver();
  const marie = await banc.telephone('Marie', { largeur, hauteur });
  await g.toucherLeLien(marie.page, g.adresseDuLienMail((await g.codesEmail('marie@exemple.fr'))[0]));
  await g.attendreVue(marie, 'view-moi', 30_000);
  if (code === 'sans-numero') {
    await marie.page.fill('#moi-prenom', 'Marie');
    await marie.page.fill('#moi-tel', ''); // le numéro de la commande est proposé : elle n'en veut pas
    await marie.page.selectOption('#moi-jour', '12');
    await marie.page.selectOption('#moi-mois', '5');
    await marie.page.selectOption('#moi-annee', '1985');
    await marie.page.click('#form-moi button[type=submit]');
    await g.repondre(marie, 'Continuer');
  } else await g.remplirMoi(marie, { prenom: 'Marie' });
  await g.attendreVue(marie, 'view-home', 30_000);
  await g.fermerAccueil(marie).catch(() => {});
  return { tablette, id, marie, arriver, fid: (await s.lire(`commandes/${id}`)).fid };
}

test('avant l\'arrivée : « Appel vidéo » tient dans sa case, pas de question sur le diaporama, jamais « Mamie Emma a vu » ensuite', async () => {
  const { marie, fid, arriver } = await marieCommande();
  const p = marie.page;
  for (const [width, height] of [[360, 660], [360, 740], [375, 667], [320, 568], [393, 659]]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(400);
    const deborde = await p.evaluate(() => {
      const c = document.getElementById('tile-call').getBoundingClientRect();
      return [...document.querySelectorAll('#tile-call .tile-icon, #tile-call > span, #tile-call .tile-note')]
        .map((e) => e.getBoundingClientRect()).filter((r) => r.bottom > c.bottom - 2 || r.top < c.top + 2 || r.right > c.right).length;
    });
    assert.strictEqual(deborde, 0, `${width} × ${height} : « Appel vidéo » et « À son arrivée » dans leur case`);
  }
  await p.setViewportSize({ width: 360, height: 660 });
  await capture(marie, 'tuile-avant-arrivee');
  const envoyer = async (nom) => {
    await g.ouvrirTuile(marie, 'photos');
    await p.click('.fab[data-add="photo"]');
    await p.locator('#sheet-post').waitFor({ state: 'visible' });
    await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: nom }));
    await p.locator('#btn-send').waitFor();
  };
  await envoyer('Avant');
  assert.strictEqual(await p.locator('#garder-choix').isVisible(), false, 'tout va au diaporama avant l\'arrivée : pas de question');
  await capture(marie, 'photo-avant-arrivee');
  await p.click('#btn-send');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).length === 1, 'photo envoyée');
  assert.strictEqual((await g.liste(`families/${fid}/posts`))[0].garder, undefined);
  await arriver();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`))[0].seenAt, 'photo comptée comme vue');
  await p.reload();
  await g.attendreVue(marie, 'view-home', 30_000);
  await g.fermerAccueil(marie).catch(() => {});
  await p.click('#btn-bell');
  await g.attendreVue(marie, 'view-notifs');
  await p.waitForTimeout(800);
  assert.doesNotMatch(await p.locator('#view-notifs').innerText(), /a vu/, 'elle ne l\'a pas encore regardée');
});

test('aucun proche n\'a de numéro : « Ajoutez votre numéro » dans « À faire », jusqu\'à ce qu\'un proche en ait un', async () => {
  const { marie, fid } = await marieCommande({ arrivee: true, code: 'sans-numero' });
  const carte = marie.page.locator('#tel-encart');
  await g.attendreBase(async () => /Ajoutez votre numéro/.test(await carte.textContent()), 'carte « Ajoutez votre numéro »');
  assert.match(await carte.textContent(), /Pour ses appels et le SOS/);
  await carte.scrollIntoViewIfNeeded();
  await capture(marie, 'ajoutez-votre-numero');
  await carte.click();
  assert.match(await g.texteFenetre(marie), /Votre numéro de portable/);
  await marie.page.locator('.dialog-back:not(.closing) .dialog-x, .dialog-back:not(.closing) [aria-label="Fermer"]').first().click();
  await marie.page.locator('.dialog-back').waitFor({ state: 'detached' });
  // Un frère entre avec son numéro : la tablette a quelqu'un à appeler, la carte s'en va.
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  await a.rejoindre(paul, fid);
  await s.db.doc(`families/${fid}/members/${paul.uid}`).update({ telephone: '06 98 76 54 32' });
  await marie.page.waitForFunction(() => document.getElementById('tel-encart').hidden, null, { timeout: 15_000 });
});

test('annuler dans les 30 jours : « Garder Papote » à côté, puis « Je renvoie la tablette » sous les yeux ; sans la tablette et carte refusée, chacun lit la vérité et « Matériel reçu » se retouche', async () => {
  const { marie, id } = await marieCommande({ arrivee: true });
  const p = marie.page;
  await g.ouvrirProfil(marie);
  await g.attendreVue(marie, 'view-profile');
  await p.click('#btn-abo-page');
  await g.attendreVue(marie, 'view-abonnement');
  await p.locator('#btn-retracter').click();
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog').last();
  assert.deepStrictEqual((await fenetre.getByRole('button').allInnerTexts()).filter((x) => x.trim()).sort(), ['Annuler ma commande', 'Garder Papote', 'Mamie Emma nous a quittés']);
  await capture(marie, 'annuler-la-commande');
  await g.repondre(marie, 'Annuler ma commande');
  await p.locator('.dialog-back:not(.closing)', { hasText: 'Je renvoie la tablette' }).waitFor({ timeout: 15_000 });
  await capture(marie, 'commande-annulee');
  await g.repondre(marie, 'OK');
  await g.attendreVue(marie, 'view-profile');
  await p.locator('#btn-renvoyer').waitFor({ timeout: 10_000 });
  await p.waitForTimeout(900);
  const boite = await p.locator('#btn-renvoyer').boundingBox();
  assert.ok(boite.y > 0 && boite.y + boite.height < 660, 'le bouton du retour est à l\'écran');
  await capture(marie, 'je-renvoie-la-tablette');

  // Colis revenu sans la tablette, carte expirée.
  await s.calme();
  s.stripe.carteExpiree(id);
  const n = s.boite.length;
  const tg = await ouvrirAdmin(`#commande/${id}`);
  const enregistrer = async (oui) => {
    await corps(tg).getByRole('button', { name: 'Enregistrer le retour' }).click();
    await tg.page.locator('.dialog-back:not(.closing) .dialog').getByRole('button', { name: oui }).click();
    // Prélèvement refusé : la phrase rouge reste sur la page ; sinon la réponse est dans la fenêtre (24/12).
    const fait = tg.page.locator('.dialog-back:not(.closing) .dialog-fait');
    await corps(tg).locator('.annonce-ko').or(fait).first().waitFor({ timeout: 15_000 });
    await s.calme();
  };
  await bouton(tg, 'Matériel reçu').click();
  await corps(tg).locator('label', { hasText: 'la tablette (150' }).click();
  await enregistrer('Enregistrer le retour');
  assert.match(await corps(tg).innerText(), /Le prélèvement de 130,00\s€ n'est pas passé/, 'la somme refusée, pas les 190 €');
  await capture(tg, 'admin-carte-refusee');
  const recu = s.boite.slice(n).find((m) => m.a === 'marie@exemple.fr');
  assert.match(recu.sujet, /reçu votre colis/);
  assert.doesNotMatch(recu.texte, /tablette est bien revenue/);
  await p.reload();
  await g.attendreVue(marie, 'view-profile', 30_000).catch(() => {});
  if (await g.vue(marie) !== 'view-profile') await g.ouvrirProfil(marie);
  await p.locator('#retour-info', { hasText: /Il reste 130\s€ à régler/ }).waitFor({ timeout: 15_000 });
  assert.doesNotMatch(await p.locator('#abo-card').innerText(), /à nous rendre|remboursés/);
  await p.locator('#retour-box').scrollIntoViewIfNeeded();
  await capture(marie, 'reste-a-regler');
  // Carte changée : la deuxième touche ne prélève que le reste.
  s.stripe.carteChangee(id);
  await bouton(tg, 'Matériel reçu').click();
  // « Matériel reçu » rouvert garde la case déjà cochée (la toucher la décocherait : tablette retrouvée).
  const caseTablette = corps(tg).locator('label', { hasText: 'la tablette (150' }).locator('input');
  assert.ok(await caseTablette.isChecked(), 'la case de la tablette est restée cochée');
  await enregistrer(/Prélever 130\s€/);
  assert.strictEqual((await s.lire(`commandes/${id}`)).restitution.statut, 'rendue');
});

test('tablette réparée qui repart : le client reçoit un e-mail avec le suivi, l\'admin ne la dit pas « chez le client »', async () => {
  const { id, tablette } = await marieCommande({ arrivee: true });
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  await s.appeler('gestionStock', { action: 'remplacer', commande: id, element: 'tablette', raison: 'panne', motif: 'écran noir' }, a.TANGUY);
  await s.appeler('gestionEtiquette', { commande: id, sens: 'retour' }, a.TANGUY);
  await s.calme();
  assert.match(s.boite.filter((m) => m.a === 'marie@exemple.fr').at(-1).texte, /nous vous la renvoyons réparée, ou nous vous en envoyons une autre/);
  await s.appeler('gestionStock', { action: 'reparee', commande: id }, a.TANGUY);
  await s.calme();
  const n = s.boite.length;
  const { nouvelle } = (await s.lire(`commandes/${id}`)).remplacement;
  await s.db.doc(`commandes/${id}`).update({ 'etiquettes.remplacement': { colis: 9, suivi: 'MR999', url: 'https://x', pour: nouvelle } });
  await s.appeler('gestionStock', { action: 'renvoyee', commande: id }, a.TANGUY);
  await s.calme();
  const mails = s.boite.slice(n).filter((m) => m.a === 'marie@exemple.fr');
  assert.strictEqual(mails.length, 1);
  assert.match(mails[0].sujet, /en route/);
  assert.match(mails[0].texte, /réparée et vient de repartir[\s\S]*MR999/);
  const tg = await ouvrirAdmin(`#commande/${id}`);
  await corps(tg).getByText('Attendre l\'arrivée du colis').waitFor({ timeout: 15_000 });
  await capture(tg, 'admin-tablette-repartie');
  s.avancer(2);
  await a.allumer(tablette);
  await s.calme();
  assert.strictEqual((await s.lire(`commandes/${id}`)).remplacement.statut, 'fait');
});

test('numéro tapé à la commande : proposé à celui qui a payé, confirmé par SMS avant d\'aller sur sa fiche ; jamais au proche invité', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: 'marie.tel@exemple.fr', nom: 'Marie Dupont', carte: true, proche: 'Mamie Emma' });
  const { fid } = await s.lire(`commandes/${id}`);
  const marie = await banc.telephone('Marie', { largeur: 390, hauteur: 780 });
  const p = marie.page;
  await g.toucherLeLien(p, g.adresseDuLienMail((await g.codesEmail('marie.tel@exemple.fr'))[0]));
  await g.attendreVue(marie, 'view-moi', 30_000);
  const champ = () => p.inputValue('#moi-tel');
  const aide = () => p.locator('#moi-tel-aide').innerText();
  assert.strictEqual(await champ(), '06 12 34 56 78');
  assert.match(await aide(), /^C'est le numéro de votre commande, à confirmer par un code SMS\./);
  await p.locator('#moi-tel').scrollIntoViewIfNeeded();
  await capture(marie, 'tel-commande');

  // Un chiffre corrigé au milieu : le curseur ne saute pas à la fin.
  await p.click('#moi-tel');
  await p.evaluate(() => document.getElementById('moi-tel').setSelectionRange(8, 8)); // après « 06 12 34 »
  await p.keyboard.press('Backspace');
  await p.keyboard.type('9');
  assert.strictEqual(await champ(), '0612395678');

  // Changé : la phrase s'en va. Effacé, puis page rechargée par le téléphone : il ne revient pas.
  await p.fill('#moi-tel', '0698765432');
  assert.doesNotMatch(await aide(), /commande/);
  await p.fill('#moi-tel', '');
  await p.waitForTimeout(600);
  await p.reload();
  await g.attendreVue(marie, 'view-moi', 30_000);
  assert.strictEqual(await champ(), '');

  // Gardé : rien sur sa fiche tant que le code du SMS n'est pas tapé.
  await g.remplirMoi(marie, { prenom: 'Marie', tel: '06 12 34 56 78', code: 'plus-tard' });
  await p.getByRole('button', { name: 'Entrer dans ma famille' }).click(); // page rechargée : le lien de l'e-mail est déjà servi
  await g.attendreVue(marie, 'view-home', 30_000);
  await s.calme();
  const membres = await g.liste(`families/${fid}/members`);
  assert.deepStrictEqual(membres.filter((m) => m.role !== 'tablette').map((m) => m.telephone || ''), ['']);

  // L'invitation qui portait le numéro est effacée à l'entrée ; Paul, invité par le lien de la famille, ne le voit pas.
  assert.deepStrictEqual(await g.liste(`families/${fid}/invitations`), []);
  const paul = await banc.telephone('Paul', { largeur: 390, hauteur: 780 });
  await g.seConnecter(paul, 'paul.tel@exemple.fr', `?code=${(await s.lire(`families/${fid}`)).code}`);
  await g.attendreVue(paul, 'view-moi', 30_000);
  assert.strictEqual(await paul.page.inputValue('#moi-tel'), '');
  assert.doesNotMatch(await paul.page.locator('#moi-tel-aide').innerText(), /commande/);
});

test('numéro de la commande gardé tel quel, avec ses espaces : le SMS part, le code le pose sur la fiche', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: 'lea.tel@exemple.fr', nom: 'Léa Dupont', carte: true, proche: 'Mamie Emma' });
  const { fid } = await s.lire(`commandes/${id}`);
  const lea = await banc.telephone('Léa', { largeur: 390, hauteur: 780 });
  const p = lea.page;
  await g.toucherLeLien(p, g.adresseDuLienMail((await g.codesEmail('lea.tel@exemple.fr'))[0]));
  await g.attendreVue(lea, 'view-moi', 30_000);
  assert.strictEqual(await p.inputValue('#moi-tel'), '06 12 34 56 78');
  await p.selectOption('#moi-jour', '12');
  await p.selectOption('#moi-mois', '5');
  await p.selectOption('#moi-annee', '1985');
  await p.click('#form-moi button[type=submit]');
  await g.repondre(lea, 'Continuer'); // sans photo
  await g.etapeCode(lea);
  await g.attendreVue(lea, 'view-home', 30_000);
  await g.attendreBase(async () => (await g.liste(`families/${fid}/members`)).some((m) => m.telephone === '06 12 34 56 78'), 'numéro confirmé sur la fiche');
});
