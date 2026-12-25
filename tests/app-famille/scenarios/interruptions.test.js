// Interruptions (passe du 04/12) : l'appli fermée, rechargée ou passée derrière, le retour du téléphone, le téléphone
// tourné, au milieu d'un envoi. Rien ne doit être perdu, envoyé deux fois, ni laisser l'écran ailleurs que prévu.
//
// Ce que ces essais prouvent : le comportement de l'appli dans Chromium (Chrome d'Android) et dans le WebKit de
// Playwright (Safari d'iPhone imité). Ce qu'ils ne prouvent pas : qu'un vrai téléphone tue bien la page de cette
// façon (un iPhone qui manque de mémoire, Safari balayé du doigt) ; « page fermée » est ici une vraie fermeture
// d'onglet, sans prévenir la page.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const RESEAU = /ERR_|Could not reach Cloud Firestore|WebChannelConnection|net::|Failed to load resource|access control checks|Load failed|Beacon|due to access control|cancelled|network connection was lost/i;
const st = banc.hote('FIREBASE_STORAGE_EMULATOR_HOST');
const versStorage = (u) => Number(u.port) === st.p;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const envois = async (fid, legende) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.text === legende);

async function ouvrirFeuille(t, quoi = 'photo') {
  await g.ouvrirTuile(t, quoi === 'photo' ? 'photos' : 'videos');
  await t.page.click(`.fab[data-add="${quoi}"]`);
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
}
async function choisirPhotos(t, legende, combien = 1) {
  await ouvrirFeuille(t);
  const photos = [];
  for (let i = 0; i < combien; i++) photos.push(await g.photo({ texte: String.fromCharCode(65 + i), nom: `${i}.jpg` }));
  await t.page.setInputFiles('#in-photo-gallery', photos);
  await g.visible(t, '#btn-send').waitFor();
  await t.page.locator('#previews img').nth(combien - 1).waitFor();
  await t.page.fill('#post-text', legende);
}

// Les transferts vers Storage sont retenus (réseau très lent) : { nombre(), lacher() }.
async function retenirStorage(t) {
  const r = banc.retenue();
  let n = 0;
  await t.page.route(versStorage, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    n++;
    return r.tenir(route);
  });
  return { nombre: () => n, lacher: r.lacher };
}

// L'onglet est fermé sans prévenir, puis Papote est rouverte (même téléphone, même mémoire).
async function fermerPuisRouvrir(t) {
  await g.fermerAppli(t);
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-home');
}

test('Appli fermée pendant « Envoi… » d\'une photo : elle part à la prochaine ouverture, une seule fois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Fermé trop tôt');
  const frein = await retenirStorage(julie);
  await julie.page.click('#btn-send');
  await g.attendreBase(() => frein.nombre() > 0, 'transfert commencé');
  // Pendant l'envoi, rien n'est « en attente de réseau » à l'écran.
  assert.ok(await julie.page.locator('#view-photos .outbox').isHidden(), 'pas de « en attente de réseau » pendant un envoi normal');
  await fermerPuisRouvrir(julie);
  const [post] = await g.attendreBase(async () => { const l = await envois(fid, 'Fermé trop tôt'); return l.length && l; }, 'photo partie après la réouverture', 30_000);
  assert.match(post.imageUrl, /^https:\/\/firebasestorage\.googleapis\.com\//, 'la photo est dans Storage');
  await g.toast(julie, 'bien été envoyée');
  await julie.page.locator('#outbox').waitFor({ state: 'hidden' });
  await pause(2500);
  assert.strictEqual((await envois(fid, 'Fermé trop tôt')).length, 1, 'une seule fois');
  // Encore rouverte : rien ne repart.
  await fermerPuisRouvrir(julie);
  await pause(2500);
  assert.strictEqual((await envois(fid, 'Fermé trop tôt')).length, 1, 'rien ne repart à l\'ouverture suivante');
  banc.tolerer(julie, RESEAU);
});

test('Appli fermée pendant l\'envoi de 3 photos : un seul envoi, les trois photos dedans, à la réouverture', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Trois photos', 3);
  const frein = await retenirStorage(julie);
  await julie.page.click('#btn-send');
  await g.attendreBase(() => frein.nombre() > 0, 'transfert commencé');
  await fermerPuisRouvrir(julie);
  const [album] = await g.attendreBase(async () => { const l = await envois(fid, 'Trois photos'); return l.length && l; }, 'photos parties après la réouverture', 30_000);
  assert.strictEqual(album.photos.length, 3, 'les trois photos dans un seul envoi');
  await julie.page.locator('#outbox').waitFor({ state: 'hidden' });
  await pause(2500);
  assert.strictEqual((await envois(fid, 'Trois photos')).length, 1);
  banc.tolerer(julie, RESEAU);
});

test('Appli fermée pendant l\'envoi d\'une vidéo : elle part à la réouverture, une seule fois', { skip: banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d\'iPhone l\'a depuis iOS 14.3 : la vidéo préparée dans le téléphone ne peut pas y tourner comme sur un iPhone') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await ouvrirFeuille(julie, 'video');
  await julie.page.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  await julie.page.fill('#post-text', 'Une vidéo');
  const frein = await retenirStorage(julie);
  await julie.page.click('#btn-send');
  await g.attendreBase(() => frein.nombre() > 0, 'transfert commencé');
  await fermerPuisRouvrir(julie);
  const [film] = await g.attendreBase(async () => { const l = await envois(fid, 'Une vidéo'); return l.length && l; }, 'vidéo partie après la réouverture', 30_000);
  assert.match(film.videoUrl, /^https:\/\/firebasestorage\.googleapis\.com\//, 'la vidéo est dans Storage');
  await julie.page.locator('#outbox').waitFor({ state: 'hidden' });
  await pause(2500);
  assert.strictEqual((await envois(fid, 'Une vidéo')).length, 1);
  banc.tolerer(julie, RESEAU);
});

test('Appli fermée juste après l\'arrivée de la photo (avant que le téléphone ne l\'ait noté) : pas de doublon', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Arrivée de justesse');
  // La page croit l'envoi encore en route : l'effacement de la liste d'attente du téléphone est empêché.
  await julie.page.evaluate(() => {
    const vrai = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function (cle) { return this.name === 'envois' ? this.get('jamais') : vrai.call(this, cle); };
  });
  await julie.page.click('#btn-send');
  await g.attendreBase(async () => (await envois(fid, 'Arrivée de justesse')).length === 1, 'photo partie');
  await fermerPuisRouvrir(julie);
  await julie.page.locator('#outbox').waitFor({ state: 'hidden', timeout: 15_000 });
  await pause(2500);
  assert.strictEqual((await envois(fid, 'Arrivée de justesse')).length, 1, 'pas renvoyée');
  assert.ok(!(await julie.page.evaluate(() => window.__toastsVus.map((x) => x.texte))).some((x) => /bien été envoyé|envois sont partis/.test(x)), 'aucun « bien été envoyée » : rien n\'est reparti');
  banc.tolerer(julie, RESEAU);
});

test('Deux onglets : la photo en route dans l\'un n\'est pas renvoyée par l\'autre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Deux onglets');
  const frein = await retenirStorage(julie);
  await julie.page.click('#btn-send');
  await g.attendreBase(() => frein.nombre() > 0, 'transfert commencé');
  // Le même Papote ouvert une 2e fois (onglet, ou appli installée à côté du navigateur).
  const premier = julie.page;
  julie.page = await julie.context.newPage();
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(3000);
  assert.strictEqual((await envois(fid, 'Deux onglets')).length, 0, 'le 2e onglet ne l\'envoie pas à la place du premier');
  frein.lacher();
  await g.attendreBase(async () => (await envois(fid, 'Deux onglets')).length === 1, 'photo partie');
  await pause(2500);
  assert.strictEqual((await envois(fid, 'Deux onglets')).length, 1, 'une seule fois');
  await premier.close();
  banc.tolerer(julie, RESEAU);
});

test('Retour du téléphone, puis croix, pendant « Envoi… » : la photo part, l\'écran ne recule pas d\'une page de trop, la feuille se rouvre neuve', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  for (const [legende, sortir] of [['Retour pendant', () => julie.page.goBack()], ['Croix pendant', () => julie.page.locator('#post-close').click({ force: true })]]) {
    await choisirPhotos(julie, legende);
    const frein = await retenirStorage(julie);
    await julie.page.click('#btn-send');
    await g.attendreBase(() => frein.nombre() > 0, 'transfert commencé');
    await sortir();
    await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
    assert.strictEqual(await g.vue(julie), 'view-photos');
    // La feuille rouverte pendant que la première photo part encore : neuve, ses boutons marchent.
    await julie.page.click('.fab[data-add="photo"]');
    await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
    assert.ok(await julie.page.locator('#pick-gallery').isEnabled(), '« Galerie » se touche');
    assert.strictEqual(await julie.page.inputValue('#post-text'), '', 'légende vide');
    frein.lacher();
    await g.attendreBase(async () => (await envois(fid, legende)).length === 1, 'photo partie');
    await g.toast(julie, 'Photo envoyée à Mamie Emma');
    await pause(800);
    assert.ok(await julie.page.locator('#sheet-post').isVisible(), 'la feuille rouverte reste ouverte');
    assert.ok(await julie.page.locator('#pick-gallery').isEnabled(), '« Galerie » se touche toujours');
    await julie.page.goBack();
    await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
    assert.strictEqual(await g.vue(julie), 'view-photos', 'toujours sur Photos');
    await julie.page.unroute(versStorage);
    await g.retourAccueil(julie);
  }
  assert.strictEqual(await g.fenetresOuvertes(julie), 0, 'aucune fenêtre « Voulez-vous quitter Papote ? »');
});

test('Retour du téléphone pendant l\'enregistrement d\'un rappel (serveur lent) : il est enregistré, on reste sur l\'agenda', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.click('#add-reminder');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await julie.page.fill('#rem-title', 'Kiné');
  const base = banc.hote('FIRESTORE_EMULATOR_HOST');
  let lacher;
  const attente = new Promise((r) => { lacher = r; });
  let retenues = 0;
  await julie.page.route((u) => Number(u.port) === base.p && /Write/.test(u.pathname), async (route) => { retenues++; await attente; return route.fallback(); });
  await julie.page.click('#btn-reminder');
  await g.attendreBase(() => retenues > 0, 'écriture commencée');
  await julie.page.goBack();
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  lacher();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/reminders`)).filter((r) => r.title === 'Kiné').length === 1, 'rappel enregistré');
  await pause(1200);
  assert.strictEqual(await g.vue(julie), 'view-agenda', 'pas revenu sur l\'accueil');
  banc.tolerer(julie, RESEAU);
});

test('Message : appli fermée juste après « Envoyer » (serveur muet) : il part à la prochaine ouverture, une seule fois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'messages');
  const base = banc.hote('FIRESTORE_EMULATOR_HOST');
  const muet = banc.retenue();
  await julie.page.route((u) => Number(u.port) === base.p && /Write/.test(u.pathname), (route) => muet.tenir(route));
  await julie.page.fill('#message-text', 'Fermé trop tôt');
  await julie.page.click('#btn-message');
  await pause(400);
  await fermerPuisRouvrir(julie);
  await g.attendreBase(async () => (await envois(fid, 'Fermé trop tôt')).length >= 1, 'message parti', 30_000);
  await julie.page.locator('#outbox').waitFor({ state: 'hidden', timeout: 15_000 });
  await pause(2500);
  assert.strictEqual((await envois(fid, 'Fermé trop tôt')).length, 1, 'une seule fois');
  banc.tolerer(julie, RESEAU);
});

test('Téléphone tourné au milieu d\'un envoi : photo et légende gardées, « Envoyer » à portée du doigt, l\'envoi part', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Tournée');
  await g.tourner(julie, true);
  assert.strictEqual(await julie.page.inputValue('#post-text'), 'Tournée', 'légende gardée');
  assert.strictEqual(await julie.page.locator('#previews img').count(), 1, 'photo gardée');
  await julie.page.locator('#btn-send').scrollIntoViewIfNeeded();
  const b = await julie.page.locator('#btn-send').boundingBox();
  const f = julie.page.viewportSize();
  assert.ok(b.y >= 0 && b.y + b.height <= f.height + 1, `« Envoyer » dans l'écran couché (${Math.round(b.y + b.height)} / ${f.height})`);
  await julie.page.click('#btn-send');
  await g.tourner(julie, false);
  await g.attendreBase(async () => (await envois(fid, 'Tournée')).length === 1, 'photo partie');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  assert.strictEqual(await g.vue(julie), 'view-photos');
});

test('« Envoyer une photo » laissée vide, appli fermée : l\'accueil à la réouverture ; fermée par le téléphone pendant le choix dans la galerie : la fenêtre revient', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('.photo-cta');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await pause(1000);
  await g.fermerAppli(julie);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home', 30_000);
  await pause(2500);
  assert.strictEqual(await julie.page.locator('#sheet-post').isVisible(), false, 'la fenêtre vide ne revient pas');
  // La galerie est ouverte quand le téléphone ferme Papote.
  await julie.page.click('.photo-cta');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await Promise.all([julie.page.waitForEvent('filechooser'), julie.page.click('#pick-gallery')]);
  await pause(1000);
  await g.fermerAppli(julie);
  await g.ouvrir(julie);
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible', timeout: 30_000 });
});

test('Message commencé, page rechargée par le téléphone : le texte revient ; une fois envoyé, il ne revient plus', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Je passe te voir dim');
  await julie.page.reload();
  // Rechargée au milieu d'un message : on revient sur Messages, pas sur l'accueil (fil « Garder la progression », 04/12).
  await g.attendreVue(julie, 'view-messages');
  assert.strictEqual(await julie.page.inputValue('#message-text'), 'Je passe te voir dim', 'le message commencé est revenu');
  await julie.page.fill('#message-text', 'Je passe te voir dimanche');
  await julie.page.click('#btn-message');
  await g.attendreBase(async () => (await envois(fid, 'Je passe te voir dimanche')).length === 1, 'message parti');
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirTuile(julie, 'messages');
  assert.strictEqual(await julie.page.inputValue('#message-text'), '', 'rien ne revient après l\'envoi');
  await pause(1500);
  assert.strictEqual((await envois(fid, 'Je passe te voir dimanche')).length, 1, 'une seule fois');
});

test('Appel vidéo : onglet fermé au milieu : la tablette apprend la fin de l\'appel en moins de 5 s (au lieu de 30 s de « Reconnexion… »)', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await julie.page.click('#tile-call');
  await g.repondre(julie, 'Appeler');
  await julie.page.locator('#call').waitFor({ state: 'visible' });
  const [appel] = await g.attendreBase(async () => { const l = (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  // L'onglet quitte Papote (fermé, ou parti vers une autre adresse) sans que personne ne touche « Raccrocher ».
  await julie.page.goto('about:blank').catch(() => {});
  await julie.page.close({ runBeforeUnload: false });
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé pour la tablette', 5_000);
  julie.page = await julie.context.newPage();
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 15_000 });
  await mamie.arreterRelais?.();
  banc.tolerer(julie, RESEAU);
});

test('Appel oublié : « Toujours là ? » ; « Continuer » garde l\'appel et la question revient ; sans réponse, l\'appel se raccroche tout seul', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  // Les vraies durées (15 min sur carte SIM, 45 min en Wi-Fi, 1 min pour répondre) sont raccourcies pour l'essai.
  await julie.page.evaluate(() => { window.__papoteToujoursLaMs = 4_000; window.__papoteToujoursLaReponseMs = 4_000; });
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await julie.page.click('#tile-call');
  await g.repondre(julie, 'Appeler');
  await julie.page.locator('#call').waitFor({ state: 'visible' });
  const [appel] = await g.attendreBase(async () => { const l = (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  const question = julie.page.locator('.dialog', { hasText: 'Toujours là ?' });
  await question.waitFor({ timeout: 15_000 });
  // Deux boutons de même taille, côte à côte.
  const tailles = await question.locator('button').evaluateAll((l) => l.filter((b) => /Continuer|Raccrocher/.test(b.textContent)).map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top)]; }));
  assert.equal(tailles.length, 2);
  assert.deepEqual(tailles[0], tailles[1], 'Continuer et Raccrocher : même taille, même ligne');
  if (process.env.PAPOTE_CAPTURE) await julie.page.screenshot({ path: process.env.PAPOTE_CAPTURE });
  await g.repondre(julie, 'Continuer');
  await question.waitFor({ state: 'hidden' });
  assert.equal((await tablette.ref(mamie, appel.id).get()).data().state, 'accepted', 'l\'appel continue');
  await julie.page.locator('#call').waitFor({ state: 'visible' });
  // La question revient ; cette fois personne ne répond.
  await question.waitFor({ timeout: 15_000 });
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel raccroché tout seul', 15_000);
  await question.waitFor({ state: 'hidden' });
  await g.attendreVue(julie, 'view-home');
  await mamie.arreterRelais?.();
  banc.tolerer(julie, RESEAU);
});

test('« Vidéo » dans la fenêtre du gros bouton : elle devient « Envoyer une vidéo », un seul Retour ramène à l\'accueil ; photo choisie : plus de « Vidéo »', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const titre = () => p.locator('#post-title').textContent();
  await p.click('.photo-cta');
  await p.locator('#pick-video').waitFor({ state: 'visible' });
  assert.strictEqual(await titre(), 'Envoyer une photo ou une vidéo');
  if (process.env.PAPOTE_IMAGES) { await pause(700); await p.screenshot({ path: `${process.env.PAPOTE_IMAGES}/4.png` }); }
  await p.click('#pick-video');
  await p.locator('#pick-video').waitFor({ state: 'hidden' });
  assert.strictEqual(await titre(), 'Envoyer une vidéo');
  assert.strictEqual(await p.locator('#pick-camera-label').textContent(), 'Filmer');
  const [choix] = await Promise.all([p.waitForEvent('filechooser'), p.click('#pick-gallery')]);
  assert.match(await choix.element().getAttribute('accept'), /video/);
  await p.goBack();
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.attendreVue(julie, 'view-home');
  assert.strictEqual(await p.locator('.dialog-back:not(.closing)').count(), 0, 'un seul Retour, pas de « Quitter Papote ? »');
  await p.click('.photo-cta');
  await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'A' }));
  await p.locator('#previews img').first().waitFor();
  assert.strictEqual(await titre(), 'Envoyer une photo');
  assert.strictEqual(await p.locator('#pick-video').isVisible(), false);
  // Refermée puis rouverte : la photo gardée est là, avec son titre.
  await p.goBack();
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.click('.photo-cta');
  await p.locator('#previews img').first().waitFor();
  assert.strictEqual(await titre(), 'Envoyer une photo');
});
