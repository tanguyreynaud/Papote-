// Accueil de l'app : la carte « Envoyer une photo » en haut, et la tuile Photos qui laisse la
// place à « Appeler » (par téléphone, à gauche) dès que la tablette a un numéro (carte SIM).

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const capture = (t, nom) => t.page.screenshot({ path: path.join(__dirname, '..', 'captures', 'accueil', `${nom}.png`) });

test('Accueil : « Envoyer une photo » en haut ; tuile Photos remplacée par « Appeler » quand la tablette a un numéro', async () => {
  const julie = await banc.telephone('Julie');
  // Tablette dont la carte SIM n'a pas encore de numéro noté (depuis le 23/12, sinon il arrive avec la tablette).
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });

  // Sans numéro : six tuiles dont Photos, pas de tuile téléphone.
  await julie.page.locator('#tile-photo').waitFor({ state: 'visible' });
  assert.ok(await julie.page.locator('#tile-phone').isHidden());
  assert.strictEqual(await julie.page.locator('.tiles .tile:visible').count(), 6);
  await capture(julie, 'sans-numero');

  // La carte du haut ouvre l'envoi de photo, sans passer par la page Photos.
  await julie.page.click('#photo-nudge');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#post-title').textContent(), 'Envoyer une photo ou une vidéo');
  await julie.page.click('#post-close');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.attendreVue(julie, 'view-home');

  // La tablette reçoit un numéro (carte SIM reliée par Tanguy) : la tuile change toute seule.
  await banc.s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  await julie.page.locator('#tile-phone').waitFor({ state: 'visible' });
  assert.ok(await julie.page.locator('#tile-photo').isHidden());
  assert.strictEqual(await julie.page.locator('#tile-phone').getAttribute('href'), 'tel:0698765432');
  assert.strictEqual(await julie.page.locator('.tiles .tile:visible').count(), 6);
  await capture(julie, 'avec-numero');

  // Photos reste à portée dans la barre du bas.
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.locator('#photos li.shot').first().waitFor();
  await g.retourAccueil(julie);

  // Numéro retiré (SIM enlevée) : la tuile Photos revient.
  await banc.s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '' });
  await julie.page.locator('#tile-photo').waitFor({ state: 'visible' });
  assert.ok(await julie.page.locator('#tile-phone').isHidden());
});

// Proche sans numéro (« Je n'ai pas de numéro, ou un numéro étranger ») : la tablette refuserait son appel.
// « Appeler » reste à sa place, NON grisée (Tanguy, 17/12) : la toucher n'appelle pas, elle ouvre « Votre numéro de
// portable », puis « Tapez le code reçu par SMS » (code envoyé par la tablette) ; le numéro n'est gardé qu'après le code.
test('Accueil : proche sans numéro : « Appeler » ouvre la fenêtre du numéro puis du code, puis appelle', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie2@exemple.fr', prenom: 'Julie' });
  await banc.s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ telephone: '06 98 76 54 32' });
  const membres = await banc.s.db.collection(`families/${fid}/members`).get();
  const fiche = membres.docs.find((d) => d.get('email') === 'julie2@exemple.fr');
  // Comme si Julie avait coché « Je n'ai pas de numéro, ou un numéro étranger » (rien n'est réécrit sur sa fiche).
  await julie.page.evaluate(() => localStorage.setItem('papote.telephone', 'aucun'));
  await fiche.ref.update({ telephone: '' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home');
  const tuile = julie.page.locator('#tile-phone');
  await tuile.waitFor({ state: 'visible' });
  await julie.page.waitForFunction(() => document.querySelector('#tile-phone').dataset.sansNumero === '1');
  assert.ok(!(await tuile.evaluate((e) => e.classList.contains('tile-off'))), 'jamais grisée');
  assert.strictEqual(await tuile.getAttribute('href'), 'tel:', 'aucun numéro composé');
  assert.ok(await julie.page.locator('#tile-phone .tile-note').isHidden());
  assert.strictEqual(await julie.page.locator('.tiles .tile:visible').count(), 6, 'six tuiles, rien ne bouge');
  assert.ok(await julie.page.locator('#contact-encart').isHidden(), 'la tablette ne l\'appellera pas : pas de « Enregistrez le numéro »');
  await julie.page.waitForTimeout(1000); // fin du fondu d'arrivée
  await capture(julie, 'appeler-sans-numero');
  // Double toucher : une seule fenêtre, aucun appel.
  await tuile.dblclick();
  const fenetre = julie.page.locator('.dialog-back:not(.closing) .dialog');
  await fenetre.filter({ hasText: 'Votre numéro de portable' }).waitFor();
  assert.strictEqual(await fenetre.count(), 1, 'une seule fenêtre');
  await julie.page.evaluate(() => getSelection().removeAllRanges()); // le double toucher du banc sélectionne un mot
  await julie.page.waitForTimeout(700);
  await capture(julie, 'fenetre-numero');
  // Numéro faux : erreur sous le champ, rien n'est envoyé.
  await julie.page.fill('#fen-tel', '0612');
  await fenetre.locator('button', { hasText: 'Recevoir le code par SMS' }).click();
  await julie.page.locator('#fen-tel + .error:not([hidden])').waitFor();
  await julie.page.fill('#fen-tel', '0611223344');
  await fenetre.locator('button', { hasText: 'Recevoir le code par SMS' }).click();
  await fenetre.filter({ hasText: 'Tapez le code reçu par SMS' }).waitFor();
  assert.ok(await fenetre.filter({ hasText: '06 11 22 33 44' }).isVisible(), 'le numéro tapé est rappelé');
  assert.strictEqual((await fiche.ref.get()).get('telephone'), '', 'pas gardé avant le code');
  await julie.page.waitForTimeout(700); // fin du fondu entre les deux fenêtres
  await capture(julie, 'fenetre-code');
  // « Renvoyer un code » attend une minute après l'envoi (Tanguy, 17/12).
  assert.ok(await fenetre.locator('button', { hasText: 'Renvoyer' }).isDisabled(), 'Renvoyer grisé une minute');
  assert.match(await fenetre.locator('button', { hasText: 'Renvoyer' }).innerText(), /^Renvoyer \(\d+ s\)$/);
  assert.strictEqual(await fenetre.locator('button', { hasText: 'Plus tard' }).count(), 0);
  const code = await g.codeEnvoye('0611223344');
  await julie.page.fill('#fen-code', '000000' === code ? '111111' : '000000');
  await fenetre.locator('button', { hasText: 'Valider' }).click();
  await julie.page.locator('#fen-code + .error:not([hidden])').waitFor();
  await julie.page.fill('#fen-code', code);
  await fenetre.locator('button', { hasText: 'Valider' }).click();
  await g.fait(julie, 'Numéro vérifié');
  await julie.page.waitForFunction(() => document.querySelector('#tile-phone').getAttribute('href') === 'tel:0698765432');
  assert.strictEqual((await fiche.ref.get()).get('telephone'), '06 11 22 33 44');
  assert.ok(await julie.page.locator('#tile-phone .tile-note').isHidden());
});

test('Accueil : « Mamie Emma a vu votre photo il y a … » à la place de « Pour Mamie Emma », le toucher ouvre la photo ; rien de récent : comme avant', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const ligne = p.locator('#derniere-vue');
  assert.strictEqual(await ligne.isVisible(), false, 'rien de vu : « Pour Mamie Emma »');
  assert.ok(await p.locator('#family-title').isVisible());
  const moi = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const ilYA = (h) => new Date(Date.now() - h * 3600_000);
  const post = (id, champs) => banc.s.db.doc(`families/${fid}/posts/${id}`).set({ type: 'photo', text: '', authorUid: moi, authorName: 'Julie',
    createdAt: ilYA(60), seenAt: null, hearts: 0, image: null, thumb: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==', ...champs });
  // Vue il y a trois jours, ou comptée vue avant l'arrivée de la tablette : rien à dire.
  await post('ancienne', { seenAt: ilYA(72) });
  await post('avant', { seenAt: ilYA(1), vuAvantArrivee: true });
  await p.waitForTimeout(1500);
  assert.strictEqual(await ligne.isVisible(), false, 'trop ancien, ou pas vraiment vu');
  // Celle d'un autre proche, puis la mienne : la mienne passe devant, même vue un peu avant.
  await post('paul', { authorUid: 'paul', authorName: 'Paul', seenAt: ilYA(1.2) });
  await ligne.filter({ hasText: /Mamie Emma a vu la photo de Paul il\sy\sa\s1\sh/ }).waitFor();
  await post('mienne', { seenAt: ilYA(2.2), text: 'Au jardin' });
  await ligne.filter({ hasText: /Mamie Emma a vu votre photo il\sy\sa\s2\sh/ }).waitFor();
  assert.strictEqual(await p.locator('#family-title').isVisible(), false, 'une seule ligne');
  if (process.env.PAPOTE_IMAGES) await p.screenshot({ path: `${process.env.PAPOTE_IMAGES}/1.png` });
  await ligne.click();
  await g.attendreVue(julie, 'view-photos');
  await p.locator('#photos li[data-post="mienne"]').waitFor();
  await p.goBack();
  await g.attendreVue(julie, 'view-home');
});
