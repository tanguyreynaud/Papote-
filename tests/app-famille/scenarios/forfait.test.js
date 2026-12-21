// Garde-fou du forfait SIM de la tablette (Forfait.java) : l'accueil prévient à 80 %, et l'appel suit le
// régime écrit par la tablette dans sa réponse (eco : image réduite ; audio : appel sans image).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;

banc.brancher();

const ficheTablette = async (fid) => (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');

// Début du forfait en cours : aujourd'hui (à Paris), et le jour où il repart, comme l'app l'écrit.
const aujourdhui = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
function finDuForfait(debut, pass) {
  const [a, m, j] = debut.split('-').map(Number);
  return new Date(pass ? Date.UTC(a, m - 1, j + 30, 12) : Date.UTC(a, m, j, 12)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
    .replace(/^1 /, '1er '); // « 1er janvier », comme l'appli : sans ça, l'essai cassait chaque 1er du mois
}

test('Forfait de la tablette : rien avant 80 %, puis l\'accueil explique calmement l\'image réduite et l\'appel sans image', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  const ref = s.db.doc(`families/${fid}/members/${tab.id}`);
  const debut = aujourdhui();
  const fin = finDuForfait(debut, false);
  const sim = (dataCycleMo, niveau) => ref.update({
    lastOnline: s.Timestamp.now(), lastActive: s.Timestamp.now(),
    sim: { operateur: 'Lyca', dataMoisMo: dataCycleMo, dataCycleMo, plafondMo: 1000, niveau, cycleDebut: debut, vuLe: s.Timestamp.now() },
  });
  await sim(750, 2);
  await julie.page.locator('#activity').waitFor({ state: 'hidden' });
  // Tablette pas encore mise à jour (anciens paliers) : elle dit encore « image réduite » à 82 %.
  // Bandeau (Tanguy, 14/12) : une seule ligne, qu'on touche ; le détail est dans une fenêtre en lignes.
  const bandeau = async (pourCent) => {
    await julie.page.locator('#activity.calme.forfait', { hasText: `utilisé à ${pourCent} %` }).waitFor();
    assert.strictEqual((await julie.page.locator('#activity').textContent()).trim(), `Forfait internet utilisé à ${pourCent} %`);
    assert.ok(!(await julie.page.locator('#activity').evaluate((e) => e.classList.contains('warn'))), 'pas d\'alerte rouge pour le forfait');
    await julie.page.click('#activity');
    assert.match(await g.texteFenetre(julie), new RegExp(`Forfait utilisé à ${pourCent} %`));
    const lignes = await julie.page.locator('.dialog-etat li').evaluateAll((l) => l.map((li) => `${li.querySelector('.etat-nom').textContent} : ${li.querySelector('.etat-valeur').textContent}`));
    await g.repondre(julie, 'OK');
    await julie.page.locator('.dialog-back').waitFor({ state: 'detached' });
    return lignes;
  };
  // Tablette pas encore mise à jour (anciens paliers) : elle dit encore « image réduite » à 82 %.
  await sim(820, 1);
  let lignes = await bandeau(82);
  assert.deepStrictEqual(lignes, ['Appels vidéo : Image réduite', 'Photos et messages : Normal', 'Forfait internet : 820 Mo sur 1 Go', `Il repart : le ${fin}`]);
  await sim(900, 2);
  lignes = await bandeau(90);
  assert.ok(lignes.includes('Appels vidéo : Image très réduite'), lignes.join(' | '));
  // Paliers du 04/12 : au-dessus de 80 %, appels sans image ; photos et messages passent ; à 95 % les vidéos attendent.
  await sim(830, 3);
  lignes = await bandeau(83);
  assert.ok(lignes.includes('Appels vidéo : Sans image') && !lignes.some((l) => l.startsWith('Vidéos')), lignes.join(' | '));
  await sim(960, 4);
  lignes = await bandeau(96);
  assert.ok(lignes.includes('Appels vidéo : Sans image') && lignes.includes(`Vidéos : Vues le ${fin}`) && lignes.includes('Photos et messages : Normal'), lignes.join(' | '));
  await sim(900, 2);
  await julie.page.locator('#activity.calme', { hasText: 'utilisé à 90 %' }).waitFor();
  await julie.page.click('#tablet-chip');
  const fenetre = await g.texteFenetre(julie);
  // Fenêtre de la pastille (Tanguy, 14/12) : un titre, puis une ligne par sujet (nom, valeur), plus de paragraphe entassé.
  assert.match(fenetre, /La tablette est en ligne/);
  lignes = await julie.page.locator('.dialog-etat li').evaluateAll((l) => l.map((li) => `${li.querySelector('.etat-nom').textContent} : ${li.querySelector('.etat-valeur').textContent}`));
  assert.ok(lignes.includes('Forfait internet : 900 Mo sur 1 Go'), lignes.join(' | '));
  assert.ok(lignes.includes(`Il repart : le ${fin}`), lignes.join(' | '));
  assert.strictEqual(await julie.page.locator('.dialog .dialog-msg').count(), 0, 'pas de paragraphe entassé');
});

test('Forfait « internet coupé » au bout : la date de coupure, puis une tablette muette expliquée sans panique', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const debut = aujourdhui();
  const fin = finDuForfait(debut, true);
  // Réglage écrit par Papote (gestionSim) : pass de 30 jours, internet coupé au bout.
  await s.db.doc(`families/${fid}`).update({ forfaitSim: { mo: 1000, debut, finForfait: 'bloque' } });
  const tab = await ficheTablette(fid);
  const ref = s.db.doc(`families/${fid}/members/${tab.id}`);
  const sim = (dataCycleMo, niveau, vue = s.Timestamp.now()) => ref.update({
    lastOnline: vue, lastActive: vue,
    sim: { operateur: 'Sosh', dataMoisMo: dataCycleMo, dataCycleMo, plafondMo: 1000, niveau, cycleDebut: debut, vuLe: vue },
  });
  await sim(820, 1);
  await julie.page.locator('#activity.calme', { hasText: 'utilisé à 82 %' }).waitFor();
  // Même ligne courte que pour un forfait sans coupure (Tanguy, 27/11 puis 14/12) : pas de phrase en plus.
  assert.strictEqual((await julie.page.locator('#activity').textContent()).trim(), 'Forfait internet utilisé à 82 %');
  await sim(970, 4);
  await julie.page.locator('#activity.calme', { hasText: 'utilisé à 97 %' }).waitFor();
  await julie.page.click('#activity');
  await g.texteFenetre(julie);
  const detail = await julie.page.locator('.dialog-etat li').evaluateAll((l) => l.map((li) => `${li.querySelector('.etat-nom').textContent} : ${li.querySelector('.etat-valeur').textContent}`));
  assert.ok(detail.includes('Appels vidéo : Sans image') && detail.includes(`Vidéos : Vues le ${fin}`) && detail.includes(`Il repart : le ${fin}`), detail.join(' | '));
  await g.repondre(julie, 'OK');
  // L'opérateur coupe : la tablette ne donne plus de nouvelles depuis 4 h (au-delà des 3 h tolérées la nuit).
  await sim(990, 4, s.Timestamp.fromMillis(Date.now() - 4 * 3600_000));
  await julie.page.locator('#activity.calme.une-ligne', { hasText: 'Forfait internet de la tablette épuisé' }).waitFor();
  await julie.page.click('#activity');
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /La tablette n'a sans doute plus internet[\s\S]*Son forfait est épuisé : elle reviendra toute seule le jour où il repart\./);
  const epuise = await julie.page.locator('.dialog-etat li').evaluateAll((l) => l.map((li) => `${li.querySelector('.etat-nom').textContent} : ${li.querySelector('.etat-valeur').textContent}`));
  assert.ok(epuise.includes(`Il repart : le ${fin}`), epuise.join(' | '));
  assert.doesNotMatch(texte, /ne répond plus/);
});

test('Appel vers la tablette au forfait presque épuisé : image réduite, puis appel sans image expliqué', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const mamie = await tablette.ouvrir(fid, tab);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await julie.page.click('#tile-call');
  await g.repondre(julie, 'Appeler');
  const appel = await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`))[0], 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });

  await julie.page.evaluate(() => {
    window.__debits = [];
    const vrai = RTCRtpSender.prototype.setParameters;
    RTCRtpSender.prototype.setParameters = function (params) {
      if (this.track && this.track.kind === 'video' && params.encodings && params.encodings[0]) window.__debits.push({ ...params.encodings[0] });
      return vrai.call(this, params);
    };
  });
  const dernier = () => julie.page.evaluate(() => window.__debits[window.__debits.length - 1] || null);
  await tablette.ref(mamie, appel.id).update({ 'answer.reseau': 'sim', 'answer.regime': 'eco' });
  await julie.page.waitForFunction(() => (window.__debits || []).some((d) => d.maxBitrate === 300_000));
  const eco = await dernier();
  assert.deepStrictEqual([eco.maxBitrate, eco.maxFramerate, eco.scaleResolutionDownBy, eco.active], [300_000, 12, 1.5, true], 'image réduite');
  await julie.page.locator('#call-status', { hasText: 'Image réduite pour ménager le forfait internet de la tablette.' }).waitFor();

  await tablette.ref(mamie, appel.id).update({ 'answer.regime': 'mini' });
  await julie.page.waitForFunction(() => (window.__debits || []).some((d) => d.maxBitrate === 150_000));
  const mini = await dernier();
  assert.deepStrictEqual([mini.maxBitrate, mini.maxFramerate, mini.scaleResolutionDownBy, mini.active], [150_000, 10, 2, true], 'image très réduite');
  await julie.page.locator('#call-status', { hasText: 'Image très réduite pour ménager le forfait internet de la tablette.' }).waitFor();
  assert.ok(!(await julie.page.locator('#call').evaluate((c) => c.classList.contains('audio'))), 'toujours en vidéo');

  await tablette.ref(mamie, appel.id).update({ 'answer.regime': 'audio' });
  await julie.page.locator('#call-status', { hasText: 'Appel sans image pour ménager le forfait internet de la tablette.' }).waitFor();
  assert.ok(await julie.page.locator('#call').evaluate((c) => c.classList.contains('audio')), 'écran d\'appel audio (photo et nom)');
  await julie.page.waitForFunction(() => (window.__debits || []).some((d) => d.active === false));
  assert.ok(await julie.page.locator('#call-hangup').isVisible(), 'Raccrocher visible');

  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
});

test('Forfait à 95 % sur la carte SIM : la vidéo envoyée est annoncée avec le jour où Mamie la verra, pas « pas vu »', { skip: banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d\'iPhone l\'a depuis iOS 14.3 : la vidéo préparée dans le téléphone et « Filmer dans Papote » ne peuvent pas y tourner comme sur un iPhone') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  const ref = s.db.doc(`families/${fid}/members/${tab.id}`);
  const debut = aujourdhui();
  const fin = finDuForfait(debut, false);
  await ref.update({
    lastOnline: s.Timestamp.now(), lastActive: s.Timestamp.now(),
    sim: { operateur: 'Sosh', dataMoisMo: 960, dataCycleMo: 960, plafondMo: 1000, niveau: 4, cycleDebut: debut, vuLe: s.Timestamp.now() },
  });
  await julie.page.locator('#activity.calme', { hasText: 'utilisé à 96 %' }).waitFor();
  await g.ouvrirTuile(julie, 'videos');
  await julie.page.click('.fab[data-add="video"]');
  await julie.page.locator('#video-hint').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  await julie.page.click('#btn-send');
  await g.toast(julie, `Vidéo envoyée. Elle s'affichera chez Mamie Emma le ${fin}, quand le forfait de la tablette se renouvelle.`);
  const badge = julie.page.locator('#videos li.shot .read-badge').first();
  await badge.waitFor();
  assert.strictEqual((await badge.textContent()).trim(), `Visible le ${fin}`);
  // Tablette à jour : elle dit depuis quand les vidéos attendent. Une vidéo envoyée avant n'est pas annoncée « visible le … ».
  await ref.update({ 'sim.videosRetenuesDepuis': s.Timestamp.fromMillis(Date.now() + 3600e3) });
  await julie.page.locator('#videos li.shot .read-badge', { hasText: 'Envoyé, pas vu' }).first().waitFor();
  await ref.update({ 'sim.videosRetenuesDepuis': s.Timestamp.fromMillis(Date.now() - 3600e3) });
  await julie.page.locator('#videos li.shot .read-badge', { hasText: `Visible le ${fin}` }).first().waitFor();
  await ref.update({ 'sim.videosRetenuesDepuis': null });
  await julie.page.locator('#videos li.shot .read-badge', { hasText: 'Envoyé, pas vu' }).first().waitFor();
  await ref.update({ 'sim.videosRetenuesDepuis': s.FieldValue.delete() });
  await julie.page.locator('#videos li.shot .read-badge', { hasText: `Visible le ${fin}` }).first().waitFor();
  // Tablette repassée sur le Wi-Fi : retour au texte habituel.
  await ref.update({ wifi: { ssid: 'Box de Mamie' }, lastOnline: s.Timestamp.now() });
  await julie.page.locator('#videos li.shot .read-badge', { hasText: 'Envoyé, pas vu' }).first().waitFor();
});

test('Forfait épuisé sur une carte au ralenti : la vidéo part quand même, « Connexion réduite » dit avant l\'envoi, « plus lentement » après', { skip: banc.nonCouvert('webkit', 'MediaRecorder absent du WebKit de Playwright (Linux), alors que Safari d\'iPhone l\'a depuis iOS 14.3 : la vidéo préparée dans le téléphone et « Filmer dans Papote » ne peuvent pas y tourner comme sur un iPhone') }, async () => {
  // ap06 (Tanguy 15/12 et 17/12) : carte à débit réduit (finForfait « reduit », le défaut), forfait épuisé, tablette sur la SIM.
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  const ref = s.db.doc(`families/${fid}/members/${tab.id}`);
  const debut = aujourdhui();
  await ref.update({
    lastOnline: s.Timestamp.now(), lastActive: s.Timestamp.now(),
    sim: { operateur: 'Sosh', dataMoisMo: 1004, dataCycleMo: 1004, plafondMo: 1000, niveau: 4, cycleDebut: debut, vuLe: s.Timestamp.now(), videosRetenuesDepuis: null },
  });
  await julie.page.locator('#activity.calme', { hasText: 'utilisé à 100 %' }).waitFor();
  await julie.page.click('#activity');
  await g.texteFenetre(julie);
  const lignes = await julie.page.locator('.dialog-etat li').evaluateAll((l) => l.map((li) => `${li.querySelector('.etat-nom').textContent} : ${li.querySelector('.etat-valeur').textContent}`));
  assert.ok(lignes.includes('Vidéos : Plus lentes') && !lignes.some((l) => /Vues le/.test(l)), lignes.join(' | '));
  await g.repondre(julie, 'OK');
  await julie.page.locator('.dialog-back').waitFor({ state: 'detached' });
  await g.ouvrirTuile(julie, 'videos');
  await julie.page.click('.fab[data-add="video"]');
  await julie.page.locator('#video-lent').waitFor({ state: 'visible' });
  assert.strictEqual((await julie.page.locator('#video-lent').innerText()).replace(/\s+/g, ' ').trim(), 'Connexion réduite chez Mamie Emma ce mois-ci La vidéo arrivera plus lentement.');
  await julie.page.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  assert.ok(await julie.page.locator('#video-lent').isHidden(), 'la ligne s\'efface une fois la vidéo choisie');
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Vidéo envoyée à Mamie Emma. Elle arrivera un peu plus lentement.');
  const badge = julie.page.locator('#videos li.shot .read-badge').first();
  await badge.waitFor();
  assert.strictEqual((await badge.textContent()).trim(), 'Envoyé, pas vu');
});
