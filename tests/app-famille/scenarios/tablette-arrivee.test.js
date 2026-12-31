// Vrai essai du 05/12 (iPhone d'une cousine) : la tablette était entrée dans la famille à 15 h 54 ; Papote ajouté à
// l'écran d'accueil, la première ouverture disait pourtant que la tablette n'était pas encore arrivée (petit guide
// « … la verra sur sa tablette dès son arrivée », carte « La tablette est en route »). L'appli de l'écran d'accueil
// d'un iPhone ne garde rien de Safari : à son ouverture les fiches des membres n'étaient pas encore là (l'accueil
// s'affiche au bout de 1,5 s au plus) et « pas de tablette » était pris pour « tablette en route ». Même chose avec
// une copie des fiches gardée sur le téléphone d'avant l'arrivée de la tablette. « En route » se dit désormais
// seulement d'après les fiches données par le serveur.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { acteurs } = banc;

banc.brancher();

const capture = async (t, nom) => {
  if (!process.env.PAPOTE_CAPTURES) return;
  await t.page.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, `10-tablette-arrivee-${process.env.PAPOTE_CAPTURES_QUAND || 'apres'}-${nom}.png`) });
};

// Réseau lent vers la base : chaque requête du canal d'écoute de Firestore part avec `ms` de retard (une nouvelle
// écoute, comme celle des membres, met donc plus que les 1,5 s d'attente de l'accueil).
async function baseLente(t, ms) {
  t.lenteurBase = ms;
  if (t.routeLente) return;
  t.routeLente = true;
  await t.context.route(/google\.firestore\.v1\.Firestore\/Listen\/channel/, async (route) => {
    if (t.lenteurBase) await new Promise((ok) => { setTimeout(ok, t.lenteurBase); });
    await route.fallback().catch(() => {});
  });
}

// Note dans la page tout ce que la personne voit dire « en route » : la carte de l'accueil, et le texte du guide.
const NOTER_EN_ROUTE = () => {
  window.__enRouteVu = [];
  setInterval(() => {
    const carte = document.getElementById('tablette-en-route');
    const accueil = document.getElementById('view-home');
    if (carte && accueil && !accueil.hidden && carte.offsetParent !== null) window.__enRouteVu.push('carte « en route »');
    const guide = document.querySelector('.guide-back p, .premier .pas-phrase');
    if (guide && /dès son arrivée/.test(guide.textContent)) window.__enRouteVu.push(`guide : ${guide.textContent}`);
    // Même essai : « Appel vidéo » grisé tant que la copie d'avant était seule là.
    const appel = document.getElementById('tile-call');
    if (appel && accueil && !accueil.hidden && appel.offsetParent !== null && (appel.disabled || appel.classList.contains('tile-off'))) window.__enRouteVu.push('« Appel vidéo » grisé');
  }, 50);
};

// Famille préparée à la commande ; Julie y entre, donne le nom (la tablette n'est pas encore là : « en route »,
// c'est vrai), puis la tablette arrive et entre seule dans la famille.
async function familleAvantPuisApresTablette(email, { fermee = false } = {}) {
  const julie = await banc.telephone('Julie');
  await g.inscrire(julie, email, 'Julie');
  const tab = await g.tabletteAllumee({ commande: { email } });
  const fid = await g.entrerFamillePreparee(julie, tab, { accueil: false });
  // Avant l'arrivée de la tablette, la carte dit vrai.
  await julie.page.locator('#attente-tablette').waitFor({ state: 'visible' });
  // Appli fermée pendant que la tablette arrive : la copie des fiches gardée sur le téléphone est celle d'avant.
  if (fermee) await julie.page.goto(`${banc.origine}/__vide.html`);
  await acteurs.entrerDansLaFamille(tab);
  if (!fermee) await julie.page.locator('#attente-tablette').waitFor({ state: 'hidden' });
  return { julie, fid, tab };
}

async function rienVuEnRoute(t) {
  const vu = await t.page.evaluate(() => [...new Set(window.__enRouteVu || [])]);
  assert.deepStrictEqual(vu, [], 'tablette dans la famille : jamais « en route », « dès son arrivée » ni « Appel vidéo » grisé');
}

test('Appli ajoutée à l\'écran d\'accueil (rien gardé de Safari), réseau lent : jamais « tablette en route » ni « dès son arrivée »', async () => {
  const { julie } = await familleAvantPuisApresTablette('julie@exemple.fr');
  // L'appli de l'écran d'accueil : un autre téléphone pour le navigateur (stockage vide), même compte.
  const ecran = await banc.telephone('Julie (écran d\'accueil)');
  await ecran.context.addInitScript(NOTER_EN_ROUTE);
  await baseLente(ecran, 2500);
  await g.seConnecter(ecran, 'julie@exemple.fr');
  await g.attendreVue(ecran, 'view-home', 90_000);
  // Julie est responsable : « Réglons la tablette » vient sur ce nouveau téléphone, et finit par « C'est prêt ».
  const intro = ecran.page.locator('.intro-back');
  await intro.waitFor({ state: 'visible', timeout: 30_000 });
  await ecran.page.waitForTimeout(300);
  await capture(ecran, 'ouverture');
  await g.introSuivant(ecran, 6);
  assert.match(await intro.innerText(), /C'est prêt[\s\S]*Invitez la famille pour que Mamie Emma reçoive des photos de tout le monde\./);
  await intro.locator('.intro-prev').click(); // Terminer
  await intro.waitFor({ state: 'detached' });
  await ecran.page.waitForTimeout(1000);
  await capture(ecran, 'accueil');
  await rienVuEnRoute(ecran);
  await ecran.context.unroute(/google\.firestore\.v1\.Firestore\/Listen\/channel/).catch(() => {});
  assert.ok(await julie.page.locator('#attente-tablette').isHidden());
});

test('Copie des fiches gardée d\'avant l\'arrivée de la tablette, réseau lent : jamais « tablette en route » à la réouverture', async () => {
  const { julie, fid } = await familleAvantPuisApresTablette('julie2@exemple.fr', { fermee: true });
  // Volumes déjà choisis un par un : le guide ne coche rien et n'y touche pas.
  const choisis = { volumeSonnerie: 90, volume: 50, volumeAppel: 70 };
  await banc.s.db.doc(`families/${fid}`).update(choisis);
  // Le téléphone garde sa copie de la base (fiches d'avant : pas de tablette) ; guide pas encore vu sur ce téléphone.
  await julie.context.addInitScript(NOTER_EN_ROUTE);
  await julie.page.evaluate(() => localStorage.removeItem('papote.guideVu'));
  await baseLente(julie, 2500);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home', 90_000);
  // Julie est responsable et la tablette est maintenant là : « Réglons la tablette », d'après les fiches du serveur.
  const intro = julie.page.locator('.intro-back');
  await intro.waitFor({ state: 'visible', timeout: 30_000 });
  await julie.page.waitForTimeout(300);
  await capture(julie, 'reouverture');
  await g.introSuivant(julie, 2);
  assert.strictEqual(await intro.locator('[data-page="son"] [aria-checked="true"]').count(), 0, 'volumes à part : aucune réponse cochée');
  await g.introSuivant(julie, 4);
  assert.match(await intro.innerText(), /C'est prêt/);
  const { volumeSonnerie, volume, volumeAppel } = await g.lire(`families/${fid}`);
  assert.deepStrictEqual({ volumeSonnerie, volume, volumeAppel }, choisis);
  await intro.locator('.intro-prev').click(); // Terminer
  await julie.page.waitForTimeout(1000);
  await rienVuEnRoute(julie);
  await julie.context.unroute(/google\.firestore\.v1\.Firestore\/Listen\/channel/).catch(() => {});
  assert.ok(await julie.page.locator('#attente-tablette').isHidden());
});

// Relecture du 07/12 : pendant que le serveur tarde (tuile « Appel vidéo » estompée, 8 s au plus), un 2e toucher ne
// demande pas l'appel une 2e fois ; et « Réglons la tablette », dû au même moment, ne s'ouvre pas par-dessus la
// question « Appeler … en vidéo ? » : il attend le prochain retour sur l'appli.
test('Copie d\'avant, réseau lent : deux touchers sur « Appel vidéo » pendant l\'attente, une seule question, rien par-dessus', async () => {
  const { julie } = await familleAvantPuisApresTablette('julie3@exemple.fr', { fermee: true });
  await baseLente(julie, 2500);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home', 90_000);
  const tuile = julie.page.locator('#tile-call');
  await tuile.click();
  assert.match(await tuile.getAttribute('class'), /tile-attente/, 'le toucher se voit : tuile estompée pendant l\'attente du serveur');
  await tuile.click();
  const question = julie.page.locator('.dialog-back:not(.closing)');
  await question.first().waitFor({ state: 'visible', timeout: 30_000 });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await question.count(), 1, 'une seule question « Appeler … en vidéo ? »');
  assert.match(await question.innerText(), /Appeler .* en vidéo \?/);
  assert.strictEqual(await julie.page.locator('.intro-back, .guide-back, .premier').count(), 0, 'ni « Réglons la tablette » ni le guide par-dessus la question');
  await question.getByRole('button', { name: 'Annuler' }).click();
  await question.waitFor({ state: 'detached' });
  await julie.context.unroute(/google\.firestore\.v1\.Firestore\/Listen\/channel/).catch(() => {});
  // De retour sur l'appli : « Réglons la tablette » vient à ce moment-là.
  await julie.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await julie.page.locator('.intro-back').waitFor({ state: 'visible', timeout: 10_000 });
});

// Tanguy, 07/12 : le serveur ne répond pas en 8 s au toucher d'« Appel vidéo » : c'est la connexion qui est lente, on
// ne dit pas que la tablette ne peut pas recevoir d'appel. Et sur iPhone (« Filmer » = l'appareil photo du téléphone,
// qui ne s'arrête pas seul), la feuille d'envoi d'une vidéo prévient : « 1 minute au maximum, le reste est coupé. »
test('Copie d\'avant, serveur muet plus de 8 s : « La connexion est lente » ; iPhone : « 1 minute au maximum, le reste est coupé. »', async () => {
  const { julie } = await familleAvantPuisApresTablette('julie4@exemple.fr', { fermee: true });
  await baseLente(julie, 6000);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home', 90_000);
  await julie.page.locator('#tile-call').click();
  assert.match(await g.texteFenetre(julie), /La connexion est lente\. Réessayez dans un instant\./);
  assert.doesNotMatch(await g.texteFenetre(julie), /ne peut pas recevoir/);
  await julie.page.locator('.dialog-back:not(.closing) button').last().click();
  await julie.context.unroute(/google\.firestore\.v1\.Firestore\/Listen\/channel/).catch(() => {});
  // La feuille d'envoi d'une vidéo, sur un Android puis sur un iPhone.
  await julie.page.locator('.intro-back .intro-prev').click({ timeout: 3000 }).catch(() => {}); // « Plus tard », si elle est là
  await julie.page.locator('.tile[data-page="videos"]').click();
  const indication = async () => {
    await julie.page.locator('.fab[data-add="video"]').click();
    await julie.page.locator('#video-hint').waitFor({ state: 'visible' });
    const texte = (await julie.page.locator('#video-hint').innerText()).trim();
    await julie.page.goBack();
    await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
    return texte;
  };
  // Filmer sur Android ouvre aussi l'appareil photo du téléphone (07/12) : la phrase longue partout.
  if (banc.MOTEUR !== 'webkit') assert.strictEqual(await indication(), '1 minute au maximum, le reste est coupé.');
  await julie.page.evaluate(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
  });
  assert.strictEqual(await indication(), '1 minute au maximum, le reste est coupé.');
});
