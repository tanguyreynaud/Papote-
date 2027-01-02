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
  assert.strictEqual(await julie.page.locator('#post-title').textContent(), 'Envoyer une photo');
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
  await g.rechargerAccueil(julie);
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
  await julie.page.fill('#fen-code', '000000' === code ? '111111' : '000000'); // part tout seul au 6e chiffre
  await julie.page.locator('#fen-code + .error:not([hidden])').waitFor();
  await julie.page.fill('#fen-code', code);
  await g.fait(julie, 'Numéro vérifié');
  await julie.page.waitForFunction(() => document.querySelector('#tile-phone').getAttribute('href') === 'tel:0698765432');
  assert.strictEqual((await fiche.ref.get()).get('telephone'), '06 11 22 33 44');
  assert.ok(await julie.page.locator('#tile-phone .tile-note').isHidden());
});

test('Accueil sans réseau : pas de « Mise à jour… » sous « Pas de connexion », la pastille passe au gris', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const fiche = banc.s.db.doc(`families/${fid}/members/${tab.tabletUid}`);
  // Dernier signe d'il y a quatre heures : au-delà de ce que tolère l'accueil, jour et nuit.
  await fiche.update({ battery: { level: 60, charging: true }, lastOnline: banc.s.Timestamp.fromMillis(Date.now() - 4 * 3600_000) });
  await julie.page.locator('#activity', { hasText: 'La tablette ne répond plus' }).waitFor();
  assert.ok(await julie.page.locator('#tablet-chip.off').isVisible());
  await g.reseau(julie, true);
  await julie.page.locator('#hors-ligne-bandeau').waitFor({ state: 'visible' });
  // La copie du téléphone n'est plus confirmée par le serveur : on ne sait pas, on ne le dit pas deux fois.
  await julie.page.locator('#tablet-chip.pas-sure').waitFor({ timeout: 60_000 });
  assert.ok(await julie.page.locator('#activity').isHidden());
  await g.reseau(julie, false);
  await julie.page.locator('#activity', { hasText: 'La tablette ne répond plus' }).waitFor({ timeout: 30_000 });
});

// 31/12 : le 2e toucher tombait sur la page à peine ouverte et ouvrait une photo en grand, avec « Supprimer » dessous.
test('Accueil : une case touchée deux fois ouvre sa page, et rien de plus', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie', numeroTablette: false });
  const page = julie.page;
  await page.locator('#tile-photo').waitFor({ state: 'visible' });
  await g.ouvrirTuile(julie, 'photos'); // la page est prête : la photo est sous le doigt dès l'ouverture
  await page.locator('#photos li.shot').first().waitFor();
  await g.retourAccueil(julie);
  const case_ = await page.locator('#tile-photo').boundingBox();
  await page.mouse.dblclick(case_.x + case_.width / 2, case_.y + case_.height / 2);
  await g.attendreVue(julie, 'view-photos');
  await page.waitForTimeout(700);
  assert.ok(await page.locator('#viewer').isHidden(), 'aucune photo ouverte par le 2e toucher');
  // Le toucher suivant compte.
  await page.locator('#photos li.shot').first().click();
  await page.locator('#viewer').waitFor({ state: 'visible' });
});

// 31/12 : sans réseau, « Accepter » et « Refuser » pouvaient tourner 8 à 12 s avant de dire que ce n'était pas fait.
test('Accueil sans réseau : « Accepter » et « Refuser » un proche disent tout de suite que ce n\'est pas fait', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const page = julie.page;
  const lucas = banc.s.db.doc(`families/${fid}/members/u-lucas`);
  await lucas.set({ uid: 'u-lucas', name: 'Lucas', role: 'membre', status: 'pending', email: 'lucas@exemple.fr', joinedAt: banc.s.Timestamp.now() });
  const carte = page.locator('#badges-liste .join-card', { hasText: 'Lucas veut nous rejoindre' });
  await carte.waitFor();
  await g.reseau(julie, true);
  for (const [bouton, dit] of [['Accepter', 'Lucas n\'est pas encore dans la famille'], ['Refuser', 'Votre réponse n\'est pas partie']]) {
    await carte.click();
    await page.waitForTimeout(600); // la fenêtre neuve ignore un double toucher
    await page.locator('.dialog button', { hasText: bouton }).click();
    await page.locator('.dialog', { hasText: dit }).waitFor({ timeout: 4000 });
    await page.keyboard.press('Escape');
    await page.locator('.dialog-back:not(.closing)').waitFor({ state: 'detached' });
  }
  await g.reseau(julie, false);
  assert.strictEqual((await lucas.get()).get('status'), 'pending');
  banc.tolerer(julie, /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_FAILED|Could not reach Cloud Firestore|WebChannelConnection|net::|internet|hors ligne|Failed to fetch|Load failed|offline|unavailable|Pas de réseau/i);
});
