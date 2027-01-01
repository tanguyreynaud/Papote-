// Un numéro de portable par proche dans une même famille (Tanguy, 13/11) : un numéro déjà celui d'un autre proche
// (pas la tablette) est refusé à l'entrée dans la famille et dans Profil, avec « Ce numéro est déjà celui de <Prénom>
// dans la famille. » ; garder son propre numéro n'est pas refusé ; un double appui sur Enregistrer n'écrit qu'une fois.
// Un doublon resté (fiche d'avant, deux écritures en même temps) est montré à l'admin : « À faire » et page de la famille.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

const espaces = (t) => t.replace(/(\d{2})(?=\d)/g, '$1 ');

async function modifier(t, carte) {
  await t.page.click(`#${carte} .setting-modify`);
  await t.page.locator(`[data-reglage="${carte}"]`).waitFor({ state: 'visible' });
}

test('Entrée dans la famille avec le numéro de Julie : refusé avec son prénom, rien d\'écrit ; un autre numéro passe', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const telJulie = g.telDe('Julie');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/members`)).some((m) => m.name === 'Julie' && m.telephone === espaces(telJulie)),
    'numéro de Julie sur sa fiche');

  // Paul donne le numéro de Julie, écrit à l'international, puis entre avec le code famille.
  const { code } = await g.lire(`families/${fid}`);
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme', suite: `?code=${code}`, tel: `+33${telJulie.slice(1)}` });
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' }); // la question « Accepter … dans la famille ? » (23/11)

  // Accepté : « Vos informations » revient, le numéro refusé et le message affichés.
  await g.attendreVue(paul, 'view-moi', 30_000);
  await paul.page.locator('#moi-error', { hasText: "C'est déjà le numéro de Julie" }).waitFor();
  assert.strictEqual((await paul.page.inputValue('#moi-tel')).replace(/\D/g, '').slice(-9), telJulie.slice(1));
  const fichePaul = async () => (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'paul@exemple.fr');
  assert.ok(!(await fichePaul()).telephone, 'aucun numéro écrit sur la fiche de Paul');

  // Son propre numéro : la famille s'ouvre et le numéro est écrit.
  await paul.page.fill('#moi-tel', g.telDe('Paul'));
  await paul.page.click('#form-moi button[type=submit]');
  await g.etapeCode(paul); // « Confirmez votre numéro » pour le nouveau numéro (17/12)
  await g.attendreVue(paul, 'view-home', 30_000);
  await g.fermerAccueil(paul);
  // Confirmé par le code SMS à l'étape d'après « Vos informations » (17/12) : posé sur sa fiche à l'entrée.
  await g.attendreBase(async () => (await fichePaul()).telephone === espaces(g.telDe('Paul')), 'numéro de Paul écrit');
  assert.strictEqual((await g.liste(`families/${fid}/members`)).find((m) => m.name === 'Julie').telephone, espaces(telJulie), 'Julie garde le sien');
});

test('Profil : le numéro de Julie refusé, le sien gardé sans refus, double appui sur Enregistrer = une seule écriture', async () => {
  const julie = await banc.telephone('Julie');
  const paul = await banc.telephone('Paul');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const telJulie = g.telDe('Julie');
  const telPaul = g.telDe('Paul');
  await g.attendreBase(async () => (await g.lire(`families/${fid}/members/${uid}`)).telephone === espaces(telPaul), 'numéro de Paul écrit');
  // La tablette porte un autre numéro que personne n'a : elle ne compte pas parmi les proches.
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '07 11 22 33 44' });

  await g.ouvrirProfil(paul);
  await g.attendreVue(paul, 'view-profile');

  // Numéro de Julie (avec des espaces) : refusé, la carte reste ouverte, rien n'est écrit.
  await modifier(paul, 'my-tel-card');
  await paul.page.fill('#my-tel', `+33${telJulie.slice(1)}`);
  await paul.page.click('[data-reglage="my-tel-card"] button[type=submit]');
  await paul.page.locator('#my-tel-error', { hasText: 'Ce numéro est déjà celui de Julie dans la famille.' }).waitFor();
  assert.ok(await paul.page.locator('[data-reglage="my-tel-card"]').isVisible(), 'la carte reste ouverte');
  await paul.page.waitForTimeout(500);
  assert.strictEqual((await g.lire(`families/${fid}/members/${uid}`)).telephone, espaces(telPaul));

  // Son propre numéro : accepté, la carte se ferme.
  await paul.page.fill('#my-tel', telPaul);
  await paul.page.click('[data-reglage="my-tel-card"] button[type=submit]');
  await paul.page.locator('[data-reglage="my-tel-card"]').waitFor({ state: 'hidden' });
  assert.strictEqual(await paul.page.locator('#my-tel-error').isVisible(), false);

  // Le numéro de la tablette ne compte pas (seuls les proches), double appui sur Enregistrer : une seule écriture
  // (rev de la famille +1).
  await s.calme();
  const revAvant = (await g.lire(`families/${fid}`)).rev || 0;
  await modifier(paul, 'my-tel-card');
  await paul.page.fill('#my-tel', '0711223344');
  await g.doubleAppui(paul, '[data-reglage="my-tel-card"] button[type=submit]');
  // Confirmé par le code SMS envoyé par la tablette (17/12) : une seule fenêtre du code.
  assert.ok(await paul.page.locator('.dialog-back:not(.closing) .dialog').count() <= 1, 'une seule fenêtre');
  await g.taperCodeFenetre(paul, fid, uid);
  await g.attendreBase(async () => (await g.lire(`families/${fid}/members/${uid}`)).telephone === '07 11 22 33 44', 'nouveau numéro écrit');
  await paul.page.waitForTimeout(1500);
  await s.calme();
  assert.strictEqual(((await g.lire(`families/${fid}`)).rev || 0) - revAvant, 1, 'une seule écriture');
  await paul.page.locator('#my-tel-value', { hasText: '07 11 22 33 44' }).waitFor();
});

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur: 1280, hauteur: 900 });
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

test('Admin : « Numéro en double : 06 •• •• •• 78 (Julie, Paul) » sur la page de la famille, plus dans « À faire » (Tanguy, 08/12)', async () => {
  const FID = 'famille-tel-double';
  await s.db.doc(`families/${FID}`).set({ name: 'Mamie Rose', code: 'FAMT2345', createdBy: 'julie', abonnement: { statut: 'offert' } });
  const m = (uid, d) => s.db.doc(`families/${FID}/members/${uid}`).set({ joinedAt: s.Timestamp.now(), status: 'active', ...d });
  await m('julie', { name: 'Julie', role: 'famille', telephone: '06 12 34 56 78' });
  await m('paul', { name: 'Paul', role: 'famille', telephone: '+33612345678' });
  await m('lea', { name: 'Léa', role: 'famille', telephone: '07 00 00 00 01' });
  await m('tablette', { name: 'Tablette', role: 'tablette', telephone: '07 00 00 00 01' });
  // Une autre famille où chacun a le sien : rien.
  await s.db.doc('families/autre').set({ name: 'Papi Jean', code: 'FAMU2345', createdBy: 'marc', abonnement: { statut: 'offert' } });
  await s.db.doc('families/autre/members/marc').set({ name: 'Marc', role: 'famille', telephone: '06 12 34 56 78' });

  // Plus dans « À faire » (Tanguy, 08/12 : l'affaire de la famille, pas la sienne).
  const t = await ouvrirAdmin('ordinateur', '#accueil');
  await t.page.locator('#a-faire').waitFor({ state: 'attached' });
  await t.page.waitForTimeout(1000);
  assert.doesNotMatch(await t.page.locator('#a-faire').innerText(), /Numéro en double/);

  // La page de la famille le dit en haut, numéro jamais en entier, rien pour l'autre famille.
  await t.page.goto(t.page.url().replace(/#.*$/, '#clients/familles/famille-tel-double'));
  const mot = t.page.locator('#famille-liens .tel-double', { hasText: 'Numéro en double : 06 •• •• •• 78 (Julie, Paul)' });
  await mot.waitFor();
  assert.doesNotMatch(await mot.innerText(), /12 34 56|Léa/, 'numéro jamais en entier');

  // Corrigé par Paul : plus rien à la prochaine lecture.
  await s.db.doc(`families/${FID}/members/paul`).update({ telephone: '06 98 76 54 31' });
  await t.page.reload();
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    if (!getAuth(getApp('admin')).currentUser) await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton: await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true }), G: GSTATIC });
  // Cadre rempli (fiche en gros du 30/12 : plus de titre, ses lignes, ici « Aucune commande… ») : la relecture est faite.
  await t.page.locator('#famille-liens', { hasText: 'Aucune commande ni tablette rattachée à cette famille.' }).waitFor({ state: 'attached' });
  await t.page.waitForTimeout(500);
  assert.strictEqual(await t.page.locator('#famille-liens .tel-double').count(), 0);
});
