// Ce que les proches envoient à la tablette : photos (une ou plusieurs), vidéo, messages ; ce que la
// tablette renvoie (vu, bisous, réponse) ; suppression ; téléchargement de toutes les photos.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const postsDe = async (fid, type) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.type === type);

test('Photos : une photo avec légende, puis 6 choisies (5 gardées) en un envoi, vue, suppression, téléchargement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });

  await g.ouvrirTuile(julie, 'photos');
  // La photo de l'installation est déjà là.
  await julie.page.locator('#photos li.shot').first().waitFor();
  assert.strictEqual(await julie.page.locator('#photos li.shot').count(), 1);

  // Une photo, avec une légende.
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-photo-gallery', await g.photo({ largeur: 3000, hauteur: 2000, texte: 'Plage' }));
  await g.visible(julie, '#btn-send').waitFor();
  await julie.page.fill('#post-text', 'À la plage');
  assert.strictEqual(await julie.page.locator('#post-text-compte').innerText(), '10 / 60');
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await julie.page.locator('#photos li.shot', { hasText: 'À la plage' }).waitFor();
  const [plage] = (await postsDe(fid, 'photo')).filter((p) => p.text === 'À la plage');
  assert.match(plage.imageUrl, /^https:\/\/firebasestorage\.googleapis\.com\//, 'photo dans Storage');
  assert.match(plage.storagePath, new RegExp(`^families/${fid}/media/.+\\.jpg$`));
  assert.ok(plage.thumb.startsWith('data:image/jpeg'), 'aperçu léger dans le document');
  // Copie légère 1 280 px pour la tablette sur carte SIM (ap42, 19/12) : photo de 3 000 px (plus de 1 600), donc une copie.
  assert.match(plage.legerUrl, /^https:\/\/firebasestorage\.googleapis\.com\//, 'copie légère dans Storage');
  assert.match(plage.legerPath, new RegExp(`^families/${fid}/media/.+\\.jpg$`));
  assert.notStrictEqual(plage.legerPath, plage.storagePath);
  assert.strictEqual(plage.authorName, 'Julie');
  assert.strictEqual(plage.seenAt, null);

  // La photo s'ouvre en grand (lue dans Storage, comme sur la tablette) ; réduite à 2048 px.
  await julie.page.locator('#photos li.shot', { hasText: 'À la plage' }).locator('.shot-frame').click();
  await julie.page.locator('#viewer').waitFor({ state: 'visible' });
  await julie.page.waitForFunction(() => {
    const img = document.getElementById('viewer-img');
    return img.src.startsWith('https://firebasestorage') && img.complete && img.naturalWidth > 0;
  });
  assert.strictEqual(await julie.page.evaluate(() => document.getElementById('viewer-img').naturalWidth), 2048);
  assert.strictEqual(await julie.page.locator('#viewer-caption').innerText(), 'À la plage');
  // Autour de la photo (Tanguy, 08/12) : qui l'a envoyée, si elle a été vue, sa place dans la liste.
  assert.strictEqual(await julie.page.locator('#viewer-qui').innerText(), 'Julie');
  assert.match(await julie.page.locator('#viewer-vu').innerText(), /^Pas encore vu par /);
  assert.strictEqual(await julie.page.locator('#viewer-rang').innerText(), '1 / 2');
  // On passe à la photo d'à côté sans refermer (flèche du clavier, comme en glissant du doigt), puis on revient.
  await julie.page.keyboard.press('ArrowRight');
  await julie.page.locator('#viewer-rang', { hasText: '2 / 2' }).waitFor();
  assert.ok(await julie.page.locator('#viewer-caption').isHidden() || await julie.page.locator('#viewer-caption').innerText() !== 'À la plage', 'la légende suit la photo');
  await julie.page.keyboard.press('ArrowRight'); // au bout de la liste : rien ne bouge
  await julie.page.keyboard.press('ArrowLeft');
  await julie.page.locator('#viewer-rang', { hasText: '1 / 2' }).waitFor();
  assert.strictEqual(await julie.page.locator('#viewer-caption').innerText(), 'À la plage');
  // En glissant du doigt vers la gauche : la suivante ; « retour » referme d'un seul coup (une seule entrée d'historique).
  await julie.page.mouse.move(300, 400); await julie.page.mouse.down(); await julie.page.mouse.move(120, 404, { steps: 8 }); await julie.page.mouse.up();
  await julie.page.locator('#viewer-rang', { hasText: '2 / 2' }).waitFor();
  await julie.page.click('#viewer-close');
  await julie.page.locator('#viewer').waitFor({ state: 'hidden' });
  await g.attendreVue(julie, 'view-photos');

  // Six photos choisies d'un coup : cinq au plus par envoi.
  await julie.page.click('.fab[data-add="photo"]');
  const six = [];
  // La 3e est plus grande que l'écran de la tablette (copie légère), les autres non (pas de copie).
  for (let i = 1; i <= 6; i++) six.push(await g.photo({ texte: `Photo ${i}`, nom: `p${i}.jpg`, largeur: i === 3 ? 2000 : 900, hauteur: i === 3 ? 1500 : 1200 }));
  await julie.page.setInputFiles('#in-photo-gallery', six);
  assert.match(await g.texteFenetre(julie), /5 photos au plus par envoi/);
  await g.repondre(julie, 'OK');
  await julie.page.locator('#previews .preview').nth(4).waitFor();
  assert.strictEqual(await julie.page.locator('#previews .preview').count(), 5);
  // On en retire une avant d'envoyer.
  await julie.page.locator('#previews .preview button').first().click();
  assert.strictEqual(await julie.page.locator('#previews .preview').count(), 4);
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  const multi = await g.attendreBase(async () => (await postsDe(fid, 'photo')).find((p) => p.photos), 'envoi de plusieurs photos');
  assert.strictEqual(multi.photos.length, 4);
  assert.ok(multi.photos.every((p) => /^https:\/\/firebasestorage/.test(p.imageUrl) && p.storagePath && p.thumb));
  assert.strictEqual(multi.photos.filter((p) => p.legerUrl && p.legerPath).length, 1, 'une seule copie légère (la photo de 2 000 px)');
  assert.ok(!multi.legerUrl, 'la 1re photo (900 px) n\'a pas de copie légère');
  await julie.page.locator('#photos .shot-count', { hasText: '1 / 4' }).waitFor();

  // La tablette affiche l'envoi et le marque vu : « Lu » chez Julie.
  await s.db.doc(`families/${fid}/posts/${plage.id}`).update({ seenAt: s.FieldValue.serverTimestamp(), hearts: 1 });
  await julie.page.locator('#photos li.shot', { hasText: 'À la plage' }).locator('.read-badge.read').waitFor();

  // Tout télécharger (mois par mois, 20/12) : un fichier .zip pour ce mois, avec chaque photo (1 + 1 + 4).
  const [telechargement] = await g.toutTelecharger(julie);
  assert.match(telechargement.nom, /^Papote - .+ - \S+ \d{4}\.zip$/, `nom : ${telechargement.nom}`);
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(require('node:fs').readFileSync(telechargement.chemin));
  const fichiers = Object.keys(zip.files).filter((n) => n.endsWith('.jpg'));
  assert.strictEqual(fichiers.length, 6, `photos dans le zip : ${fichiers.join(', ')}`);
  await julie.page.locator('#zip-mois .zip-btn.zip-fait').waitFor();
  await julie.page.click('#zip-close');
  await julie.page.locator('#sheet-zip').waitFor({ state: 'hidden' });

  // Suppression de l'envoi de 4 photos : le document et ses fichiers disparaissent.
  const avant = (await postsDe(fid, 'photo')).length;
  await julie.page.locator('#photos li.shot').filter({ has: julie.page.locator('.shot-count') }).locator('button.del').click();
  await g.repondre(julie, 'Supprimer');
  await g.attendreBase(async () => (await postsDe(fid, 'photo')).length === avant - 1, 'envoi supprimé');
  await julie.page.locator('#photos .shot-count').waitFor({ state: 'detached' });
});

test('Vidéo : préparée dans le téléphone, envoyée dans Storage, lue dans la visionneuse', { skip: banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d\'iPhone l\'a depuis iOS 14.3 : la vidéo préparée dans le téléphone ne peut pas y tourner comme sur un iPhone') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });

  await g.ouvrirTuile(julie, 'videos');
  await julie.page.locator('#videos-empty').waitFor({ state: 'visible' });
  await julie.page.click('.fab[data-add="video"]');
  await julie.page.locator('#video-hint').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  await julie.page.fill('#post-text', 'Coucou en vidéo');
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  const [v] = await g.attendreBase(async () => { const l = await postsDe(fid, 'video'); return l.length ? l : null; }, 'vidéo envoyée');
  assert.match(v.videoUrl, /^https:\/\/firebasestorage\.googleapis\.com\//);
  assert.match(v.storagePath, /\.(webm|mp4)$/);
  assert.ok(v.duration >= 1 && v.duration <= 3, `durée ${v.duration}`);
  assert.ok(v.thumb.startsWith('data:image/jpeg'));
  assert.strictEqual(v.text, 'Coucou en vidéo');

  const tuile = julie.page.locator('#videos li.shot', { hasText: 'Coucou en vidéo' });
  await tuile.waitFor();
  assert.match(await tuile.locator('.shot-duration').innerText(), /\d s/);
  await tuile.locator('.shot-frame').click();
  await julie.page.waitForFunction(() => {
    const el = document.getElementById('viewer-video');
    return !el.hidden && el.src.startsWith('https://firebasestorage') && el.readyState >= 1;
  }, null, { timeout: 15_000 });
  // Un toucher la relance, un double toucher est un « J'adore » (Tanguy, 27/12) et ne la met ni en marche ni en pause.
  await julie.page.waitForFunction(() => document.getElementById('viewer-video').ended, null, { timeout: 15_000 });
  const milieu = await g.centre(julie, '#viewer-caption').then(({ x }) => ({ x, y: 200 }));
  await julie.page.touchscreen.tap(milieu.x, milieu.y);
  await julie.page.touchscreen.tap(milieu.x, milieu.y);
  await julie.page.locator('.coeur-double').waitFor({ state: 'attached' });
  await g.attendreBase(async () => (await postsDe(fid, 'video')).some((p) => Object.values(p.reactions || {}).some((r) => r.e === '❤️')), '❤️ sur la vidéo');
  assert.strictEqual(await julie.page.evaluate(() => document.getElementById('viewer-video').ended), true, 'le double toucher ne relance pas la vidéo');
  await julie.page.touchscreen.tap(milieu.x, milieu.y);
  await julie.page.waitForFunction(() => !document.getElementById('viewer-video').ended, null, { timeout: 5_000 });
  await julie.page.click('#viewer-close');
  await julie.page.locator('#viewer').waitFor({ state: 'hidden' });

  // Tout télécharger (Tanguy, 5/11) : les vidéos et les messages aussi, dans le même fichier .zip.
  await s.db.collection(`families/${fid}/posts`).add({ type: 'message', text: 'Bisous Mamie', authorName: 'Julie', authorUid: 'autre', createdAt: s.FieldValue.serverTimestamp() });
  await s.db.collection(`families/${fid}/posts`).add({ type: 'reply', text: 'Merci ma chérie', createdAt: s.FieldValue.serverTimestamp() });
  await julie.page.click('#view-videos .back');
  await g.ouvrirTuile(julie, 'photos');
  // Double appui : la fenêtre ne s'ouvre qu'une fois (un seul pas dans l'historique).
  await g.doubleAppui(julie, '#btn-photos-zip');
  await julie.page.locator('#sheet-zip').waitFor({ state: 'visible' });
  await julie.page.locator('#zip-mois .zip-ligne').first().waitFor();
  assert.strictEqual(await julie.page.locator('#zip-mois .zip-ligne').count(), 1);
  assert.strictEqual(await julie.page.locator('#zip-mois .zip-contenu').innerText(), '1 photo · 1 vidéo · messages');
  const [telechargement] = await g.toutTelecharger(julie);
  await g.toast(julie, ': téléchargé.');
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(require('node:fs').readFileSync(telechargement.chemin), { checkCRC32: true });
  const noms = Object.keys(zip.files);
  const video = noms.find((n) => /^Vidéos\/.*\.(webm|mp4)$/.test(n));
  assert.ok(video, `vidéo dans le zip : ${noms.join(', ')}`);
  const taille = await julie.page.evaluate(async (url) => (await (await fetch(url)).arrayBuffer()).byteLength, v.videoUrl);
  assert.strictEqual((await zip.file(video).async('nodebuffer')).length, taille, 'vidéo entière');
  const texte = await zip.file('Messages.txt').async('string');
  assert.match(texte, /Julie : Bisous Mamie/);
  assert.match(texte, /: Merci ma chérie/);
  assert.deepStrictEqual(noms.map((n) => n.split('/')[0]).sort(), ['Messages.txt', 'Photos', 'Vidéos'], `la photo de l'installation, la vidéo, les messages : ${noms.join(', ')}`);
  assert.strictEqual(await julie.page.locator('#btn-photos-zip').innerText(), 'Tout télécharger');
  // Le Retour du téléphone ferme la fenêtre, la page Photos reste.
  await julie.page.goBack();
  await julie.page.locator('#sheet-zip').waitFor({ state: 'hidden' });
  await julie.page.locator('#view-photos').waitFor({ state: 'visible' });
});

// Captures des écrans de cette partie, si PAPOTE_CAPTURES donne un dossier (pour les montrer à Tanguy).
const capture = async (p, nom) => { if (process.env.PAPOTE_CAPTURES) await p.screenshot({ path: require('node:path').join(process.env.PAPOTE_CAPTURES, `${nom}.png`) }); };

// Bug du 29/10 : le plein écran de l'aperçu se refermait aussitôt (l'app fermait tout plein écran hors
// appel). L'aperçu avant envoi : la vidéo à sa forme, lecture et plein écran sur la vidéo, Refilmer / Galerie, Envoyer.
for (const [forme, largeur, hauteur] of [['debout', 240, 426], ['couchée', 426, 240]]) {
  test(`Vidéo ${forme} : aperçu à sa forme, lecture, plein écran qui reste ouvert, Galerie, téléphone tourné`, { skip: banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d\'iPhone l\'a depuis iOS 14.3 : la vidéo préparée dans le téléphone ne peut pas y tourner comme sur un iPhone') }, async () => {
    const julie = await banc.telephone('Julie');
    const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
    const p = julie.page;

    await g.ouvrirTuile(julie, 'videos');
    await p.click('.fab[data-add="video"]');
    await p.locator('#video-hint').waitFor({ state: 'visible' });
    await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 2, largeur, hauteur }));
    await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
    await p.waitForFunction(() => document.getElementById('video-preview').readyState >= 1);
    await capture(p, `apercu-${forme}`);

    // La vidéo garde sa forme (ni déformée, ni arrondie), sans les boutons du navigateur.
    const v = await p.evaluate(() => {
      const el = document.getElementById('video-preview');
      const r = el.getBoundingClientRect();
      return { ratio: r.width / r.height, attendu: el.videoWidth / el.videoHeight, rayon: getComputedStyle(el).borderRadius, controls: el.controls };
    });
    assert.ok(Math.abs(v.ratio - v.attendu) < 0.05, `vidéo déformée : ${v.ratio} pour ${v.attendu}`);
    assert.strictEqual(v.rayon, '0px');
    assert.strictEqual(v.controls, false);
    // Refilmer et Galerie de même taille ; l'icône plein écran dans le coin de la vidéo.
    const [ra, rb] = await Promise.all([p.locator('#video-refilmer').boundingBox(), p.locator('#video-autre').boundingBox()]);
    assert.ok(Math.abs(ra.width - rb.width) < 1 && Math.abs(ra.height - rb.height) < 1, 'Refilmer et Galerie de tailles différentes');
    const [rv, rp] = await Promise.all([p.locator('#video-preview').boundingBox(), p.locator('#video-plein').boundingBox()]);
    assert.ok(rp.x + rp.width <= rv.x + rv.width + 1 && rp.y + rp.height <= rv.y + rv.height + 1 && rp.x > rv.x + rv.width / 2, 'plein écran hors du coin de la vidéo');

    // Le gros bouton lecture lance la vidéo et disparaît.
    await p.click('#video-play');
    await p.waitForFunction(() => !document.getElementById('video-preview').paused);
    await p.locator('#video-play').waitFor({ state: 'hidden', timeout: 2000 });

    // Plein écran : il s'ouvre et reste ouvert.
    await p.click('#video-plein');
    // Depuis le 10/12, le plein écran porte sur la boîte de la vidéo (la vidéo et « Fermer »), plus sur la vidéo seule.
    await p.waitForFunction(() => document.fullscreenElement === document.getElementById('video-preview').parentElement);
    await p.waitForTimeout(800);
    assert.strictEqual(await p.evaluate(() => document.fullscreenElement === document.getElementById('video-preview').parentElement), true, 'plein écran refermé tout seul');
    await p.evaluate(() => document.exitFullscreen());
    await p.waitForFunction(() => !document.fullscreenElement);
    await g.visible(julie, '#btn-send').waitFor();

    // Téléphone tourné : tout reste dans l'écran.
    await g.tourner(julie, true);
    await g.verifierLargeur(julie, 'aperçu vidéo couché');
    await g.tourner(julie, false);

    // Galerie : la galerie se rouvre, la nouvelle vidéo remplace l'ancienne.
    const [choix] = await Promise.all([p.waitForEvent('filechooser'), p.click('#video-autre')]);
    assert.strictEqual(await choix.element().getAttribute('id'), 'in-video-gallery');
    await choix.setFiles(await g.video({ secondes: 1, largeur, hauteur }));
    await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
    await p.click('#btn-send');
    await g.toast(julie, 'Envoyé');
    const [envoi] = await g.attendreBase(async () => { const l = await postsDe(fid, 'video'); return l.length ? l : null; }, 'vidéo envoyée');
    assert.ok(envoi.duration < 1.8, `la première vidéo est partie (${envoi.duration} s)`);
    assert.strictEqual((await postsDe(fid, 'video')).length, 1);
  });
}

// « Filmer » ouvre l'appareil photo du téléphone, partout : iPhone depuis le 05/12 (écran noir dans l'appli installée),
// Android depuis le 07/12 (Tanguy : la caméra dans Papote se figeait en filmant et en retournant la caméra). Papote ne
// demande jamais la caméra elle-même ; la vidéo filmée est préparée à 1 minute comme une vidéo de la galerie.
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
for (const [nom, ua] of [['Android', null], ['iPhone', UA_IPHONE]]) {
  test(`Filmer sur ${nom} : l'appareil photo du téléphone, rien dans Papote, la vidéo filmée part`, { skip: banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d\'iPhone l\'a depuis iOS 14.3 : la vidéo préparée dans le téléphone ne peut pas y tourner comme sur un iPhone') }, async () => {
    const julie = await banc.telephone('Julie');
    const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
    const p = julie.page;
    await p.evaluate((agent) => {
      if (agent) Object.defineProperty(navigator, 'userAgent', { get: () => agent });
      window.__cameraDemandee = false;
      const vrai = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
      if (vrai) navigator.mediaDevices.getUserMedia = (c) => { window.__cameraDemandee = true; return vrai(c); };
    }, ua);
    await g.ouvrirTuile(julie, 'videos');
    await p.click('.fab[data-add="video"]');
    assert.strictEqual(await p.locator('#pick-camera').innerText(), 'Filmer');
    assert.strictEqual(await p.locator('#video-hint').innerText(), '1 minute au maximum, le reste est coupé.');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#pick-camera')]);
    assert.strictEqual(await fc.element().getAttribute('id'), 'in-video-camera');
    assert.strictEqual(await p.locator('#filmer').count(), 0, 'caméra dans Papote encore présente');
    assert.strictEqual(await p.evaluate(() => window.__cameraDemandee), false, 'caméra demandée par Papote');
    // Annulé dans l'appareil photo : la feuille d'envoi est toujours là, avec ses deux choix.
    await fc.setFiles([]).catch(() => {});
    await g.visible(julie, '#pick-camera').waitFor();

    // La vidéo filmée revient : préparée, aperçu, Envoyer.
    const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.click('#pick-camera')]);
    await fc2.setFiles(await g.video({ secondes: 1 }));
    await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
    // « Refilmer » rouvre l'appareil photo du téléphone.
    const [fc3] = await Promise.all([p.waitForEvent('filechooser'), p.click('#video-refilmer')]);
    assert.strictEqual(await fc3.element().getAttribute('id'), 'in-video-camera');
    await fc3.setFiles([]).catch(() => {});
    assert.ok(await p.locator('#video-review').isVisible(), 'la vidéo d\'avant a disparu');
    await p.fill('#post-text', 'Filmé');
    await p.click('#btn-send');
    await g.toast(julie, 'Envoyé');
    const [v] = await g.attendreBase(async () => { const l = await postsDe(fid, 'video'); return l.length ? l : null; }, 'vidéo envoyée');
    assert.strictEqual(v.text, 'Filmé');
    assert.strictEqual(await p.evaluate(() => window.__cameraDemandee), false, 'caméra demandée par Papote');
  });
}

// Relecture du 07/12 (« Filmer » = appareil photo du téléphone sur Android). Le téléphone n'autorise pas l'appareil photo
// au navigateur (Paramètres du téléphone) : le navigateur annule tout de suite, sans que Papote passe derrière. Avant,
// le toucher ne faisait rien. Et quelqu'un qui ouvre l'appareil photo puis revient sans filmer ne voit pas ce mot.
test('Filmer sur Android, appareil photo pas ouvert par le téléphone : un mot dit où l\'autoriser ; revenu sans vidéo : rien', { skip: banc.nonCouvert('webkit', 'Android seulement : l\'appareil photo du téléphone que le téléphone n\'ouvre pas au navigateur, et Papote rechargé pendant qu\'on filme, sont des cas d\'Android ; sur iPhone, l\'appareil photo resté noir a ses propres essais (autorisations)') }, async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  // Le navigateur annule dans la seconde, Papote toujours devant.
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#pick-camera')]);
  assert.strictEqual(await fc.element().getAttribute('id'), 'in-video-camera');
  await p.evaluate(() => document.getElementById('in-video-camera').dispatchEvent(new Event('cancel', { bubbles: true })));
  await p.locator('.dialog-back:not(.closing) .dialog').waitFor();
  assert.match(await g.texteFenetre(julie), /L'appareil photo ne s'est pas ouvert\.\s+1\. Ouvrez les Paramètres du téléphone\. 2\. Touchez «\sApplications\s», puis «\sChrome\s»\. 3\. Touchez «\sAutorisations\s» et autorisez l'appareil photo\. 4\. Revenez dans Papote et réessayez\./);
  await g.repondre(julie, 'OK');
  await g.visible(julie, '#pick-camera').waitFor();

  // L'appareil photo s'est ouvert (Papote est passé derrière), puis on revient sans filmer : aucun mot.
  await Promise.all([p.waitForEvent('filechooser'), p.click('#pick-camera')]);
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    document.getElementById('in-video-camera').dispatchEvent(new Event('cancel', { bubbles: true }));
  });
  await p.waitForTimeout(600);
  assert.strictEqual(await p.locator('.dialog-back:not(.closing) .dialog').count(), 0, 'un mot alors que l\'appareil photo s\'était ouvert');
  await g.visible(julie, '#pick-camera').waitFor();
});

// Vieux téléphone Android : pendant qu'on filme, le téléphone ferme Papote pour faire de la place. Au retour, Papote
// se recharge : la feuille d'envoi revient (brouillon) et dit où retrouver la vidéo, qui n'est pas revenue.
test('Filmer sur Android, Papote rechargé par le téléphone pendant qu\'on filme : la feuille revient et renvoie vers la Galerie', { skip: banc.nonCouvert('webkit', 'Android seulement : l\'appareil photo du téléphone que le téléphone n\'ouvre pas au navigateur, et Papote rechargé pendant qu\'on filme, sont des cas d\'Android ; sur iPhone, l\'appareil photo resté noir a ses propres essais (autorisations)') }, async () => {
  // Le témoin de la feuille d'envoi relève, à raison, l'appli rechargée avec la feuille ouverte.
  banc.prevoirIncidents(/appli rechargée, feuille d'envoi ouverte/);
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  await Promise.all([p.waitForEvent('filechooser'), p.click('#pick-camera')]);
  await p.waitForTimeout(500); // le brouillon de la feuille est écrit
  await p.reload();
  await g.visible(julie, '#pick-camera').waitFor({ timeout: 30_000 });
  assert.strictEqual(await p.locator('#post-status').innerText(), 'La vidéo filmée n\'est pas arrivée ? Touchez « Galerie » pour la retrouver, ou filmez de nouveau.');
  // Feuille refermée puis rouverte : le mot ne revient pas.
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.ouvrirTuile(julie, 'videos'); // la feuille s'était rouverte sur l'accueil
  await p.click('.fab[data-add="video"]');
  await g.visible(julie, '#pick-camera').waitFor();
  assert.ok(await p.locator('#post-status').isHidden(), 'le mot est revenu sur une feuille neuve');
});

test('Messages : écrit, message rapide, vu par la tablette, réponse de Mamie, suppression', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });

  await g.ouvrirTuile(julie, 'messages');
  await julie.page.locator('#messages-empty').waitFor({ state: 'visible' });
  assert.match(await julie.page.getAttribute('#message-text', 'placeholder'), /Écrire à Mamie Emma/);
  await julie.page.fill('#message-text', 'Bisous de Lyon, à dimanche !');
  await julie.page.click('#btn-message');
  await julie.page.locator('#messages li.msg.mine', { hasText: 'Bisous de Lyon' }).waitFor();
  assert.strictEqual(await julie.page.inputValue('#message-text'), '');
  // Les phrases suivent l'heure (messages-rapides.js) : « Je pense à toi » est là à tout moment.
  await julie.page.click('.quick-msg:has-text("Je pense à toi")');
  await julie.page.locator('#messages li.msg.mine', { hasText: 'Je pense à toi' }).waitFor();
  // La bulle s'affiche avant l'accord du serveur : on attend qu'il ait bien les deux.
  const messages = await g.attendreBase(async () => { const l = await postsDe(fid, 'message'); return l.length === 2 && l; }, '2 messages');
  assert.deepStrictEqual(messages.map((m) => m.text).sort(), ['Bisous de Lyon, à dimanche !', 'Je pense à toi']);

  // Le compteur n'apparaît qu'à 40 caractères de la limite (160).
  await julie.page.fill('#message-text', 'x'.repeat(130));
  await julie.page.locator('#message-text').dispatchEvent('input');
  assert.strictEqual(await julie.page.locator('#message-count').innerText(), '30');
  await julie.page.fill('#message-text', '');
  await julie.page.locator('#message-text').dispatchEvent('input');

  // Écran refait (Tanguy 23/12) : tant que la tablette ne l'a pas lu, « Envoyé, pas vu », comme une photo.
  await julie.page.locator('#messages li.msg.mine', { hasText: 'Bisous de Lyon' }).locator('.msg-vu', { hasText: 'Envoyé, pas vu' }).waitFor();
  // La tablette lit le message : « Vu ✓ ». Mamie répond d'un bouton : la réponse a le nom de Mamie.
  const bisous = messages.find((m) => m.text.startsWith('Bisous'));
  await s.db.doc(`families/${fid}/posts/${bisous.id}`).update({ seenAt: s.FieldValue.serverTimestamp() });
  await julie.page.locator('#messages li.msg.mine', { hasText: 'Bisous de Lyon' }).locator('.msg-vu', { hasText: 'Vu ✓' }).waitFor();
  await s.db.collection(`families/${fid}/posts`).add({
    type: 'reply', text: 'Merci ma chérie !', replyTo: bisous.id, authorUid: tab.tabletUid, authorName: 'Mamie Emma',
    createdAt: s.FieldValue.serverTimestamp(), seenAt: null, hearts: 0,
  });
  const reponse = julie.page.locator('#messages li.msg.theirs.reply', { hasText: 'Merci ma chérie' });
  await reponse.waitFor();
  assert.match(await reponse.locator('.msg-qui').innerText(), /Mamie Emma/);

  // Julie supprime son message « Je pense à toi » : plus de corbeille sur la carte (23/12), appui long puis « Supprimer ».
  assert.strictEqual(await julie.page.locator('#messages .bubble-del').count(), 0, 'plus de corbeille sur les messages');
  await g.appuiLong(julie, '#messages li.msg.mine:has-text("Je pense à toi") .msg-texte', 800);
  await julie.page.locator('.reac-menu').getByRole('button', { name: 'Supprimer' }).click();
  await g.repondre(julie, 'Supprimer');
  await julie.page.locator('#messages li.msg', { hasText: 'Je pense à toi' }).waitFor({ state: 'detached' });
  // La bulle part avant l'accord du serveur (vu une fois dans WebKit, 27/11) : on attend qu'il ait bien supprimé.
  const restants = await g.attendreBase(async () => { const l = await postsDe(fid, 'message'); return l.length === 1 && l; }, '1 message');
  assert.deepStrictEqual(restants.map((m) => m.text), ['Bisous de Lyon, à dimanche !']);
});

test('Emojis : un message avec emojis (famille, teinte, drapeau, cœur) gardé entier, affiché tel quel, même après rechargement', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // Emojis faits de plusieurs caractères : rien ne doit être coupé ni remplacé par un carré.
  const texte = 'Bisous ❤️ de 👨‍👩‍👧 🇫🇷 bravo 👍🏽🎉 1️⃣';
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', texte);
  await julie.page.click('#btn-message');
  const bulle = julie.page.locator('#messages li.msg.mine', { hasText: 'Bisous' });
  await bulle.waitFor();
  assert.ok((await bulle.innerText()).includes(texte), 'bulle affichée avec tous ses emojis');
  const [m] = await g.attendreBase(async () => { const l = await postsDe(fid, 'message'); return l.length === 1 && l; }, '1 message');
  assert.strictEqual(m.text, texte, 'texte enregistré à l\'identique');
  assert.ok(!/\uFFFD/.test(m.text), 'aucun caractère cassé');
  // Après rechargement, toujours entier.
  await g.rechargerAccueil(julie);
  await g.ouvrirTuile(julie, 'messages');
  const apres = julie.page.locator('#messages li.msg.mine', { hasText: 'Bisous' });
  await apres.waitFor();
  assert.ok((await apres.innerText()).includes(texte));
});

test('Un proche voit les envois des autres, ne peut supprimer que les siens', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const paul = await banc.telephone('Paul');
  await g.inscrire(paul, 'paul@exemple.fr', 'Paul', { genre: 'homme', suite: `?code=${code}` });
  await g.attendreVue(paul, 'view-join');
  await paul.page.click('#form-join button[type=submit]');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:not([hidden])');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' }); // la question « Accepter … dans la famille ? » (23/11)
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);

  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Message de Julie');
  await julie.page.click('#btn-message');
  await g.ouvrirTuile(paul, 'messages');
  const deJulie = paul.page.locator('#messages li.msg.theirs', { hasText: 'Message de Julie' });
  await deJulie.waitFor();
  assert.match(await deJulie.locator('.msg-qui').innerText(), /Julie/);
  // Appui long : les réactions et « Copier », jamais « Supprimer » sur le message d'un autre.
  await g.appuiLong(paul, '#messages li.msg.theirs:has-text("Message de Julie") .msg-texte', 800);
  await paul.page.locator('.reac-barre').waitFor();
  assert.strictEqual(await paul.page.locator('.reac-menu').getByRole('button', { name: 'Supprimer' }).count(), 0, 'Paul ne supprime pas le message de Julie');
  await paul.page.keyboard.press('Escape');
  await paul.page.locator('.reac-voile').waitFor({ state: 'detached' });
  // Julie (responsable) peut supprimer celui de Paul.
  await paul.page.fill('#message-text', 'Message de Paul');
  await paul.page.click('#btn-message');
  const dePaul = julie.page.locator('#messages li.msg.theirs', { hasText: 'Message de Paul' });
  await dePaul.waitFor();
  await g.appuiLong(julie, '#messages li.msg.theirs:has-text("Message de Paul") .msg-texte', 800);
  await julie.page.locator('.reac-menu').getByRole('button', { name: 'Supprimer' }).waitFor();
});

// Vrais essais de Tanguy sur Chrome Android (10/12).
// 1. La croix pendant « Votre vidéo se prépare » fermait la feuille, mais la préparation continuait : son anneau
//    revenait dans « Envoyer une photo ». La croix annule tout, et rien ne passe d'une feuille à l'autre.
// 2. Vidéo en plein écran : aucun bouton pour en sortir. Le plein écran porte sur la boîte, avec « Fermer ».
test('Vidéo : le Retour pendant la préparation la garde, prête à la réouverture ; « Annuler » ; plein écran avec « Fermer »', { skip: banc.nonCouvert('webkit', 'MediaRecorder de la vidéo d\'essai absent du WebKit de Playwright') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  await p.locator('#video-hint').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 6 }));
  await p.locator('#video-prep').waitFor({ state: 'visible' });
  await p.waitForTimeout(700); // en pleine préparation
  await p.goBack();
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  // « Envoyer une photo », tout de suite puis bien après la fin de la préparation : rien de la vidéo n'y arrive.
  await p.click('#view-videos .back');
  await g.attendreVue(julie, 'view-home');
  await p.click('#photo-nudge');
  await p.locator('#pickers').waitFor({ state: 'visible' });
  const propre = async (quand) => {
    assert.strictEqual(await p.locator('#video-prep').isVisible(), false, `anneau de la vidéo dans la feuille photo (${quand})`);
    assert.strictEqual(await p.locator('#video-review').isVisible(), false, `aperçu de la vidéo dans la feuille photo (${quand})`);
    assert.strictEqual(await p.locator('#pickers').isVisible(), true, `les deux choix de la photo (${quand})`);
    assert.strictEqual(await p.locator('#btn-send').isVisible(), false, `« Envoyer » sans rien de choisi (${quand})`);
  };
  await propre('à la réouverture');
  await p.waitForTimeout(7_500);
  await propre('après la durée de la vidéo');
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  // « Envoyer une vidéo » rouverte : la vidéo s'est préparée fenêtre fermée, elle est prête.
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  assert.strictEqual(await p.locator('#video-review').isVisible(), true, 'l\'aperçu de la vidéo gardée');
  // « Annuler », puis une autre vidéo, qui part normalement.
  await p.click('#post-retirer');
  await p.getByText('Ne pas envoyer cette vidéo ?').waitFor();
  await g.repondre(julie, 'Ne pas envoyer');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.click('.fab[data-add="video"]');
  await p.locator('#video-hint').waitFor({ state: 'visible' });
  assert.strictEqual(await p.locator('#video-review').isVisible(), false);
  await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  // Plein écran : la boîte (vidéo + « Fermer »), pas la vidéo seule.
  await p.click('#video-plein');
  await p.waitForFunction(() => document.fullscreenElement?.classList.contains('video-boite'));
  const fermer = p.locator('.video-boite .plein-fermer');
  await fermer.waitFor({ state: 'visible' });
  assert.match(await fermer.innerText(), /Fermer/);
  await capture(p, 'plein-ecran');
  await fermer.click();
  await p.waitForFunction(() => !document.fullscreenElement);
  assert.strictEqual(await fermer.isVisible(), false, '« Fermer » seulement en plein écran');
  await p.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  await g.attendreBase(async () => (await postsDe(fid, 'video')).length === 1, 'une seule vidéo partie');
  assert.ok((await postsDe(fid, 'video'))[0].duration < 4, 'c\'est la deuxième vidéo, pas celle retirée');
  // Dans la visionneuse aussi.
  await p.locator('#view-videos .shot').first().click();
  await p.locator('#viewer-video').waitFor({ state: 'visible' });
  await p.click('#viewer-plein');
  await p.waitForFunction(() => document.fullscreenElement?.classList.contains('viewer-image'));
  await p.locator('.viewer-image .plein-fermer').click();
  await p.waitForFunction(() => !document.fullscreenElement);
});

test('Photo : le Retour pendant la préparation la garde ; elle est là dans la feuille rouverte', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.click('#photo-nudge');
  await p.locator('#pickers').waitFor({ state: 'visible' });
  // Grande photo : sa préparation laisse le temps de fermer.
  const grande = await g.photo({ largeur: 6000, hauteur: 4500, texte: 'Grande' });
  // Pendant la préparation, une case qui respire tient la place de la photo (19/12) : le Retour est touché à ce moment.
  await p.evaluate(() => { window.__fermeTot = new MutationObserver(() => { if (document.querySelector('#previews .preview-attente')) { window.__fermeTot.disconnect(); history.back(); } }); window.__fermeTot.observe(document.getElementById('previews'), { childList: true, subtree: true }); });
  await p.setInputFiles('#in-photo-gallery', grande);
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.click('#photo-nudge');
  await p.locator('#previews img').first().waitFor({ timeout: 20_000 });
  assert.strictEqual(await p.locator('#previews .preview img').count(), 1, 'la photo est dans la feuille rouverte');
  assert.strictEqual(await p.locator('#previews .preview-attente').count(), 0, 'plus de case en préparation');
  assert.strictEqual(await p.locator('#pickers').isVisible(), false);
  assert.ok(await p.locator('#btn-send').isEnabled(), '« Envoyer » se touche');
});

// Tanguy, 31/12 : l'échec se voyait à peine (petit texte gris). Encadré : le fait, puis quoi faire ; une autre vidéo l'efface.
test('Vidéo illisible : un encadré dit le fait et quoi faire, puis s\'efface', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'videos');
  await p.click('.fab[data-add="video"]');
  await g.visible(julie, '#pick-camera').waitFor();
  // WebKit de Playwright (Linux) n'a pas MediaRecorder, que Safari d'iPhone a depuis iOS 14.3 : sans lui, Papote dirait
  // « vidéo impossible » avant même de lire le fichier. Un fichier abîmé échoue à la lecture, avant tout réencodage :
  // un MediaRecorder de façade suffit pour jouer ce cas comme sur un iPhone (il n'est jamais appelé).
  if (banc.MOTEUR === 'webkit') await p.evaluate(() => { if (typeof window.MediaRecorder !== 'function') window.MediaRecorder = class { static isTypeSupported() { return false; } }; });
  await p.setInputFiles('#in-video-gallery', { name: 'abimee.mp4', mimeType: 'video/mp4', buffer: Buffer.from('pas une vidéo') });
  const mot = p.locator('#post-status.encadre-rate');
  await mot.waitFor({ state: 'visible', timeout: 30_000 });
  assert.strictEqual(await mot.locator('strong').innerText(), 'Cette vidéo ne s\'ouvre pas.');
  assert.match((await mot.innerText()).replace(/\s+/g, ' '), /^Cette vidéo ne s'ouvre pas\. Choisissez-en une autre, ou filmez-la de nouveau\.$/);
  await g.visible(julie, '#pick-camera').waitFor();
  banc.tolerer(julie, /./); // l'échec de lecture est écrit dans la console
  // Une bonne vidéo ensuite efface l'encadré : elle se fabrique et se prépare avec MediaRecorder.
  if (banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d\'iPhone l\'a depuis iOS 14.3 : la vidéo préparée dans le téléphone ne peut pas y tourner comme sur un iPhone')) return;
  await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 2, page: p }));
  await p.waitForFunction(() => { const e = document.getElementById('post-status'); return e.hidden && !e.classList.contains('encadre-rate'); }, null, { timeout: 30_000 });
});
