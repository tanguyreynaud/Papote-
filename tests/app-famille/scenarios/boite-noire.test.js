// Boîte noire (02/12) : sur un vrai téléphone, une erreur de l'appli (un bouton qui ne fait rien) ne laissait aucune
// trace : « Envoyer une photo » sans effet sur l'iPhone du frère de Tanguy, cause jamais trouvée. Chaque erreur non
// rattrapée part maintenant au relevé des incidents (fonction incidentAppel, raison « erreur-appli »), au plus 5 par
// ouverture de l'appli, et seulement une fois connecté.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const incidents = () => banc.appels.filter((a) => a.nom === 'incidentAppel' && a.data.raison === 'erreur-appli');
async function attendre(f, quoi, delai = 10_000) {
  const fin = Date.now() + delai;
  while (!(await f())) {
    if (Date.now() > fin) assert.fail(quoi);
    await new Promise((r) => setTimeout(r, 100));
  }
}

test('une erreur de l\'appli sur le téléphone part au relevé des incidents : erreur dans un bouton, promesse rejetée, 5 au plus', async () => {
  banc.prevoirIncidents(/essai de la boîte noire|refus en essai|erreur en série|toujours la même|^photo : (toucher sans effet \(dessus : div#voile-essai|galerie ou appareil photo refermés|photo illisible)/);
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  assert.strictEqual(incidents().length, 0, 'rien à signaler tant que tout va bien');

  // Un bouton dont le code plante (ce qui, sur un vrai téléphone, donne « je touche, rien ne se passe »).
  await julie.page.evaluate(() => {
    document.getElementById('photo-nudge').addEventListener('click', () => { throw new TypeError('essai de la boîte noire'); }, { once: true });
  });
  await julie.page.click('#photo-nudge');
  await attendre(() => incidents().length === 1, 'l\'erreur du bouton n\'est pas partie au relevé');
  const [un] = incidents();
  assert.match(un.data.detail, /essai de la boîte noire/);
  assert.strictEqual(un.data.cote, 'famille');
  assert.match(un.data.navigateur, /Mozilla/, 'le navigateur est noté (iPhone, Chrome…)');
  assert.match(un.data.navigateur, /^appli dev · /, 'la version du code qui tourne est notée en tête (19/12)');
  assert.ok(un.uid, 'rattachée au compte');

  // Une promesse rejetée que personne ne rattrape.
  await julie.page.evaluate(() => { Promise.reject(Object.assign(new Error('refus en essai'), { code: 'essai/refus' })); });
  await attendre(() => incidents().length === 2, 'la promesse rejetée n\'est pas partie au relevé');
  assert.match(incidents()[1].data.detail, /promesse : essai\/refus refus en essai/);

  // La même erreur en boucle, puis dix autres : jamais plus de 5 par ouverture de l'appli.
  await julie.page.evaluate(() => {
    for (let i = 0; i < 10; i++) setTimeout(() => { throw new Error(`erreur en série ${i}`); });
    for (let i = 0; i < 10; i++) setTimeout(() => { throw new Error('toujours la même'); });
  });
  await julie.page.waitForTimeout(4000);
  await banc.s.calme();
  assert.strictEqual(incidents().length, 5, 'plafond de 5 par ouverture');
  await g.attendreBase(async () => (await g.liste('incidentsAppels')).filter((i) => i.raison === 'erreur-appli').length === 5, 'les 5 incidents gardés dans la base pour être relus');
  banc.tolerer(julie, /essai de la boîte noire|refus en essai|erreur en série|toujours la même/);
});

test('erreur avant la connexion : gardée sur le téléphone, rien ne part sans compte', async () => {
  const paul = await banc.telephone('Paul');
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  await paul.page.evaluate(() => { setTimeout(() => { throw new Error('avant la connexion'); }); });
  await paul.page.waitForTimeout(2500);
  assert.strictEqual(incidents().length, 0, 'pas de compte : rien ne part (le serveur refuserait)');
  assert.deepStrictEqual(await paul.page.evaluate(() => window.__papoteErreurs.length), 1, 'gardée sur le téléphone');
  banc.tolerer(paul, /avant la connexion/);
});

test('témoin de « Envoyer une photo » : rien quand tout va bien ; toucher sans effet, galerie sans réponse et photo illisible partent au relevé', async () => {
  banc.prevoirIncidents(/essai de la boîte noire|refus en essai|erreur en série|toujours la même|^photo : (toucher sans effet \(dessus : div#voile-essai|galerie ou appareil photo refermés|photo illisible)/);
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const toucher = async (selecteur) => { const c = await g.centre(julie, selecteur); await p.mouse.click(c.x, c.y); };
  const temoin = () => incidents().filter((i) => /^photo : /.test(i.data.detail));

  // Tout va bien : le bouton, la galerie, une photo prête, la feuille refermée. Aucun relevé.
  await toucher('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  let galerie = p.waitForEvent('filechooser');
  await p.click('#pick-gallery');
  await (await galerie).setFiles(await g.photo({ texte: 'Tout va bien', nom: 'bien.jpg' }));
  await g.visible(julie, '#btn-send').waitFor();
  await p.click('#post-retirer'); // « Annuler » : sinon la photo est gardée et revient à la réouverture (Tanguy, 22/12)
  await g.repondre(julie, 'Ne pas envoyer');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.waitForTimeout(2500);
  assert.deepStrictEqual(await p.evaluate(() => window.__papoteErreurs), [], 'aucun relevé quand tout marche');
  assert.strictEqual(temoin().length, 0, JSON.stringify(temoin().map((i) => i.data.detail)));

  // Quelque chose d'invisible couvre le bouton (ce qu'on soupçonne sur l'iPhone) : le toucher ne fait rien, c'est relevé.
  await p.evaluate(() => {
    const r = document.getElementById('photo-nudge').getBoundingClientRect();
    const voile = document.createElement('div');
    voile.id = 'voile-essai';
    voile.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;opacity:0;z-index:99`;
    document.body.append(voile);
  });
  const milieu = await p.evaluate(() => { const r = document.getElementById('photo-nudge').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.click(milieu.x, milieu.y);
  await attendre(() => temoin().length === 1, 'le toucher sans effet n\'est pas parti au relevé');
  assert.match(temoin()[0].data.detail, /^photo : toucher sans effet \(dessus : div#voile-essai, hors du bouton\) \| .*toucher/);
  await p.evaluate(() => document.getElementById('voile-essai').remove());

  // La galerie s'ouvre, puis plus rien (ni photo ni annulation) : relevé dès qu'on retouche l'appli.
  await toucher('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  galerie = p.waitForEvent('filechooser');
  await p.click('#pick-gallery');
  const choix = await galerie;
  await p.waitForTimeout(1700);
  await toucher('#post-title');
  await attendre(() => temoin().length === 2, 'la galerie sans réponse n\'est pas partie au relevé');
  assert.match(temoin()[1].data.detail, /^photo : galerie ou appareil photo refermés sans photo ni annulation \| .*ouverte photo > .*galerie/);

  // Un fichier que le téléphone ne sait pas lire : le mot à l'écran, et le relevé avec son type et son poids.
  await choix.setFiles({ name: 'abimee.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('pas une image') });
  await attendre(() => temoin().length === 3, 'la photo illisible n\'est pas partie au relevé');
  assert.match(temoin()[2].data.detail, /^photo : photo illisible \(image\/jpeg, 0 ko\) \| .*1 fichier\(s\) image\/jpeg 0 ko/);
  banc.tolerer(julie, /abimee|Event|error/i);
});

test('iPhone qui recharge l\'appli au retour de l\'appareil photo (feuille d\'envoi ouverte) : c\'est relevé, l\'accueil revient et « Envoyer une photo » remarche du premier coup', async () => {
  banc.prevoirIncidents(/^photo : appli rechargée, feuille d'envoi ouverte/);
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const avant = (await g.liste(`families/${fid}/posts`)).length;
  await p.click('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  let galerie = p.waitForEvent('filechooser');
  await p.click('#pick-camera');
  await galerie;
  // Le téléphone manque de mémoire pendant la photo : il recharge la page au retour.
  await p.reload();
  await g.attendreVue(julie, 'view-home');
  // Depuis « Garder où l'on en était » (Tanguy, 04/12, progression.test.js) : la feuille commencée revient, vide (la
  // photo prise est perdue), les deux boutons de choix prêts. Avant, l'accueil revenait sans elle.
  await p.locator('#sheet-post').waitFor({ state: 'visible', timeout: 5_000 });
  assert.ok(await p.locator('#pickers').isVisible(), 'la feuille revient avec « Appareil photo » et « Galerie »');
  assert.strictEqual(await p.locator('#previews img').count(), 0, 'aucune photo (celle prise est perdue)');
  await attendre(() => incidents().length === 1, 'le rechargement pendant l\'envoi n\'est pas parti au relevé');
  assert.match(incidents()[0].data.detail, /^photo : appli rechargée, feuille d'envoi ouverte \| .*ouverte photo > .*appareil photo$/);
  // Refermée par la croix : l'accueil.
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  assert.strictEqual(await g.vue(julie), 'view-home');

  // Le proche recommence : un seul toucher ouvre la feuille, la photo part, la croix et « retour » marchent.
  const c = await g.centre(julie, '#photo-nudge');
  await p.mouse.click(c.x, c.y);
  await p.locator('#sheet-post').waitFor({ state: 'visible', timeout: 3_000 });
  galerie = p.waitForEvent('filechooser');
  await p.click('#pick-gallery');
  await (await galerie).setFiles(await g.photo({ texte: 'Après rechargement', nom: 'apres.jpg' }));
  await g.visible(julie, '#btn-send').waitFor();
  await p.click('#btn-send');
  await g.toast(julie, 'Envoyé');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).length === avant + 1, 'la photo est partie');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  assert.strictEqual(await g.vue(julie), 'view-home');
  // Rouverte puis refermée par la croix : l'accueil, pas une page blanche ni l'écran de connexion.
  await p.click('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  assert.strictEqual(await g.vue(julie), 'view-home');
  assert.strictEqual(incidents().length, 1, 'aucun autre relevé');
});

// Vrai iPhone (Chrome), 03/12 : « Envoyer une photo » puis « Appareil photo » ouvrait l'appareil photo sur un écran noir.
// L'iPhone ne prête pas la caméra à deux endroits à la fois : hors appel, ce que la page tient encore ouvert est fermé
// avant d'ouvrir l'appareil photo du téléphone, et c'est relevé.
test('caméra restée ouverte dans la page : fermée avant d\'ouvrir l\'appareil photo du téléphone, et relevée ; la galerie n\'y touche pas', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await julie.context.grantPermissions(['camera', 'microphone']).catch(() => {});
  const ouvrir = () => p.evaluate(async () => { window.__flux = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); return window.__flux.getTracks().length; });
  const etats = () => p.evaluate(() => window.__flux.getTracks().map((t) => t.readyState));
  const releve = () => banc.appels.filter((a) => a.nom === 'incidentAppel' && a.data.raison === 'appli-camera-restee-ouverte');
  assert.strictEqual(await ouvrir(), 2);
  await p.click('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  // La galerie ne se sert pas de la caméra : rien n'est fermé.
  let choix = p.waitForEvent('filechooser');
  await p.click('#pick-gallery');
  await choix;
  assert.deepStrictEqual(await etats(), ['live', 'live']);
  // L'appareil photo : tout est fermé d'abord.
  choix = p.waitForEvent('filechooser');
  await p.click('#pick-camera');
  await choix;
  assert.deepStrictEqual(await etats(), ['ended', 'ended']);
  await attendre(() => releve().length === 1, 'la caméra restée ouverte n\'est pas partie au relevé');
  assert.match(releve()[0].data.detail, /2 piste\(s\) caméra ou micro encore ouverte\(s\)/);
  banc.tolerer(julie, /./);
});
