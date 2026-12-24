// Caméra et micro (Tanguy, 2/12) : Papote les demande lui-même, pendant le toucher. Pas encore autorisé : la fenêtre
// Papote le dit (jamais « refusé ») et son bouton « Autoriser » redemande. Bloqué : elle dit lequel des deux, et où le
// rouvrir. Dans chaque parcours : appel vidéo, répondre à Mamie, passer en vidéo. (Filmer : envois.test.js.)

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const capture = async (p, nom) => { if (!process.env.PAPOTE_CAPTURES) return; await p.waitForTimeout(500); await p.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, `${nom}.png`) }); };

// Le téléphone tel qu'on le veut : pour la caméra et pour le micro, 'ok' (autorisé), 'non' (la personne ferme la
// fenêtre du téléphone sur « Ne pas autoriser » : réponse lente) ou 'bloque' (réglages : rejet immédiat, rien
// d'affiché). sait : ce que le navigateur répond quand on lui demande l'état (rien : il ne sait pas le dire, comme
// souvent sur iPhone). Chaque demande est notée dans window.__demandes.
const telephone = (t, etat, sait = null) => t.page.evaluate(([e, s]) => {
  window.__media = e;
  window.__sait = s;
  window.__demandes = window.__demandes || [];
  if (navigator.mediaDevices.__vrai) return;
  const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.__vrai = vrai;
  navigator.mediaDevices.getUserMedia = async (c) => {
    const m = window.__media;
    window.__demandes.push({ camera: !!c.video, micro: !!c.audio, toucher: navigator.userActivation ? navigator.userActivation.isActive : null });
    const manque = [c.video && m.camera, c.audio && m.micro].filter((x) => x && x !== 'ok');
    if (!manque.length) return vrai(c);
    // 'pris' : micro ou caméra tenus par un appel téléphonique en cours (le téléphone répond tout de suite, sans question).
    if (manque.includes('pris')) throw new DOMException('Could not start audio source', 'NotReadableError');
    if (!manque.includes('bloque')) await new Promise((r) => { setTimeout(r, 900); });
    throw new DOMException('Permission denied', 'NotAllowedError');
  };
  navigator.permissions.query = async ({ name }) => {
    const etatSu = window.__sait && window.__sait[name === 'microphone' ? 'micro' : name];
    if (!etatSu) throw new TypeError('inconnu');
    return { state: etatSu };
  };
}, [etat, sait]);

const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog-autoriser');
const titre = (t) => fenetre(t).locator('.dialog-title').innerText();

async function lancerAppel(t) {
  await t.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await t.page.click('#tile-call');
  // Pas g.repondre : il attend qu'aucune fenêtre ne reste, or celle des autorisations peut suivre aussitôt.
  const appeler = t.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Appeler' });
  await appeler.waitFor();
  // Comme g.repondre, comme une main : 0,52 s au moins après le toucher sur la tuile. Sur l'iPhone SE, avec la carte
  // « À faire » (23/12), « Appeler » tombe à moins de 40 px de la tuile : un toucher plus rapide est pris pour un
  // double appui et ignoré par la fenêtre (ui.js, DOUBLE_MS).
  await t.page.waitForFunction(() => performance.now() - (window.__dernierToucher ?? -Infinity) >= 520, null, { timeout: 2000 });
  await appeler.click();
}

test('Appel vidéo, pas encore autorisé : demandé pendant le toucher, « Autoriser » redemande une fois, puis la marche à suivre, jamais de boucle', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  await telephone(julie, { camera: 'non', micro: 'non' });

  await lancerAppel(julie);
  await fenetre(julie).waitFor();
  const demandes = await julie.page.evaluate(() => window.__demandes);
  assert.deepStrictEqual([demandes[0].camera, demandes[0].micro], [true, true], 'caméra et micro demandés ensemble');
  if (demandes[0].toucher !== null) assert.strictEqual(demandes[0].toucher, true, 'demandé pendant le toucher sur « Appeler »');
  assert.strictEqual(await titre(julie), 'Autoriser la caméra et le micro');
  const texte = await g.texteFenetre(julie);
  assert.doesNotMatch(texte, /refus|bloqu/i, 'rien n\'a été refusé : pas encore autorisé');
  assert.match(texte, /Touchez «\sAutoriser\s», puis «\sAutoriser\s» dans la fenêtre du téléphone/);
  assert.strictEqual(await julie.page.locator('#call').isHidden(), true, 'l\'écran d\'appel a laissé la place');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'rien ne sonne chez Mamie');
  await capture(julie.page, 'appel-pas-encore-autorise');

  // Encore sans effet après « Autoriser » (17/12, maman de Tanguy : le téléphone bloque la caméra au navigateur dans
  // ses Paramètres) : la même question ne revient plus en boucle, la fenêtre dit où autoriser. Toujours sans « refusé ».
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  await julie.page.waitForFunction(() => window.__demandes.length === 2);
  await fenetre(julie).locator('button:not([disabled])', { hasText: 'C\'est fait' }).waitFor();
  assert.strictEqual(await titre(julie), 'Caméra et micro non autorisés');
  const bloque = await g.texteFenetre(julie);
  assert.doesNotMatch(bloque, /refus/i);
  assert.strictEqual(await fenetre(julie).locator('.dialog-etapes li').count(), 3);
  if (!banc.WEBKIT) {
    // Téléphone Android du banc (Chrome) : le chemin des Paramètres du téléphone, avec le vrai navigateur.
    assert.match(bloque, /Le téléphone bloque la caméra et le micro pour Papote\. Pour les autoriser :/);
    const etapes = await fenetre(julie).locator('.dialog-etapes').innerText();
    assert.match(etapes, /Ouvrez les Paramètres du téléphone/);
    assert.match(etapes, /Touchez «\sApplications\s», puis «\sChrome\s»\./);
    assert.match(etapes, /Autorisez «\sAppareil photo\s» et «\sMicro\s»\./);
    assert.match(etapes, /Touchez «\sC\'est fait\s»\./);
  }
  assert.strictEqual(await julie.page.locator('#call').isHidden(), true);
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'toujours rien chez Mamie');
  await capture(julie.page, 'appel-bloque-par-le-telephone');

  // Toujours bloqué : « C'est fait » garde la marche à suivre (jamais de retour à la question « Autoriser »).
  // Sur iPhone, Papote se recharge à ce moment-là (Safari garde son « non » jusqu'au rechargement) : essai à part,
  // « iPhone, caméra et micro toujours fermés après C'est fait ».
  if (!banc.WEBKIT) {
    await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
    await julie.page.waitForFunction(() => window.__demandes.length >= 3);
    await fenetre(julie).locator('button:not([disabled])', { hasText: 'C\'est fait' }).waitFor();
    assert.strictEqual(await titre(julie), 'Caméra et micro non autorisés');
  }

  // Autorisé dans les Paramètres du téléphone : « C'est fait » lance l'appel.
  await telephone(julie, { camera: 'ok', micro: 'ok' });
  await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).some((c) => c.state === 'ringing'), 'appel écrit');
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Appel vidéo : l\'écran d\'appel ne s\'ouvre pas avant l\'autorisation ; navigateur « autorisé » mais téléphone qui bloque : dit tout de suite', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  // La question du téléphone reste ouverte 900 ms (réponse lente) : pendant ce temps, l'accueil, pas l'écran d'appel.
  await telephone(julie, { camera: 'non', micro: 'non' }, { camera: 'prompt', micro: 'prompt' });
  await julie.page.evaluate(() => {
    window.__ecranAppelVu = false;
    new MutationObserver(() => { if (!document.getElementById('call').hidden) window.__ecranAppelVu = true; })
      .observe(document.getElementById('call'), { attributes: true, attributeFilter: ['hidden'] });
  });
  await lancerAppel(julie);
  await julie.page.locator('#tile-call.tile-demande').waitFor();
  assert.strictEqual(await julie.page.locator('#call').isHidden(), true, 'pas d\'écran d\'appel pendant la question du téléphone');
  assert.strictEqual(await julie.page.locator('#tile-call').evaluate((t) => getComputedStyle(t).opacity), '1', 'la tuile n\'est pas estompée');
  if (process.env.PAPOTE_CAPTURES) { await julie.page.waitForTimeout(450); await julie.page.screenshot({ path: path.join(process.env.PAPOTE_CAPTURES, 'appel-pendant-la-question.png') }); }
  await fenetre(julie).waitFor();
  assert.strictEqual(await julie.page.evaluate(() => window.__ecranAppelVu), false, 'l\'écran d\'appel ne s\'est jamais ouvert');
  assert.strictEqual(await julie.page.locator('#tile-call.tile-demande').count(), 0, 'la tuile est revenue');
  await g.repondre(julie, 'Annuler');

  // Le navigateur dit « autorisé » pour les deux, la demande est pourtant rejetée : le téléphone bloque. Dit dès la
  // première fenêtre, sans passer par « Autoriser ».
  await telephone(julie, { camera: 'bloque', micro: 'bloque' }, { camera: 'granted', micro: 'granted' });
  await lancerAppel(julie);
  await fenetre(julie).locator('.dialog-title', { hasText: 'Caméra et micro non autorisés' }).waitFor();
  if (!banc.WEBKIT) assert.match(await g.texteFenetre(julie), /Le téléphone bloque la caméra et le micro pour Papote/);
  assert.strictEqual(await julie.page.locator('#call').isHidden(), true, 'l\'écran d\'appel a laissé la place');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'rien ne sonne chez Mamie');
  await capture(julie.page, 'appel-telephone-bloque-direct');

  // Autorisé dans les Paramètres : « C'est fait » lance l'appel, l'écran d'appel arrive alors.
  await telephone(julie, { camera: 'ok', micro: 'ok' }, { camera: 'granted', micro: 'granted' });
  await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Appel vidéo lancé pendant un appel téléphonique (micro déjà pris) : un mot clair, pas d\'écran d\'appel, rien ne sonne ; raccroché, l\'appel part', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  for (const sait of [null, { camera: 'granted', micro: 'granted' }]) {
    await telephone(julie, { camera: 'ok', micro: 'pris' }, sait);
    await lancerAppel(julie);
    await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'La caméra est déjà prise, peut-être par un appel en cours. Raccrochez, puis réessayez.' }).waitFor();
    assert.strictEqual(await julie.page.locator('#call').isHidden(), true, 'pas d\'écran d\'appel');
    assert.strictEqual(await julie.page.locator('#tile-call.tile-demande').count(), 0, 'la tuile est revenue');
    assert.strictEqual(await fenetre(julie).count(), 0, 'pas de fenêtre d\'autorisation : rien n\'est à autoriser');
    assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'rien ne sonne chez Mamie');
    await capture(julie.page, 'appel-pendant-un-appel-telephone');
    await julie.page.locator('.dialog-back:not(.closing) .dialog button').first().click();
    await julie.page.locator('.dialog-back:not(.closing)').waitFor({ state: 'detached' }).catch(() => {});
  }
  // L'appel téléphonique raccroché : l'appel vidéo part normalement.
  await telephone(julie, { camera: 'ok', micro: 'ok' }, { camera: 'granted', micro: 'granted' });
  await lancerAppel(julie);
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  // L'appli note l'échec dans sa console (et le relève) : attendu ici.
  banc.tolerer(julie, /NotReadableError/);
});

test('Appel vidéo, caméra bloquée et micro autorisé : la fenêtre dit lequel, et où le rouvrir ; « Annuler » ne lance rien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  await telephone(julie, { camera: 'bloque', micro: 'ok' });

  await lancerAppel(julie);
  await fenetre(julie).waitFor();
  // Demandé dans le toucher sur « Appeler » et rejeté aussitôt, sans question du téléphone (17/12) : il ne la posera
  // plus. Pas de fenêtre « Autoriser » qui ne ferait rien : directement les étapes. Chacun demandé à part : seule
  // la caméra est bloquée.
  await fenetre(julie).locator('.dialog-title', { hasText: 'Caméra non autorisée' }).waitFor();
  assert.strictEqual(await fenetre(julie).locator('button', { hasText: 'Autoriser' }).count(), 0, 'pas de bouton « Autoriser » sans effet');
  assert.deepStrictEqual(await fenetre(julie).locator('.dialog-etapes .etape-rang').allInnerTexts().then((l) => l.map((x) => x.toLowerCase())), ['étape 1', 'étape 2', 'étape 3']);
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /Le micro est déjà autorisé\./);
  assert.match(texte, /Pour autoriser la caméra :/);
  assert.strictEqual(await fenetre(julie).locator('.dialog-etapes li').count(), 3);
  assert.match(await fenetre(julie).locator('.dialog-etapes').innerText(), /Revenez dans Papote/);
  await capture(julie.page, 'appel-camera-bloquee');

  // Rouverte dans les réglages : « C'est fait » lance l'appel.
  await telephone(julie, { camera: 'ok', micro: 'ok' });
  await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });

  // Navigateur qui sait dire l'état : micro bloqué, dit tout de suite, sans passer par « Autoriser ».
  await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).every((c) => c.state === 'ended'), 'appel raccroché');
  await telephone(julie, { camera: 'ok', micro: 'bloque' }, { camera: 'granted', micro: 'denied' });
  const avant = (await g.liste(`families/${fid}/calls`)).length;
  await lancerAppel(julie);
  await fenetre(julie).locator('.dialog-title', { hasText: 'Micro non autorisé' }).waitFor();
  assert.match(await g.texteFenetre(julie), /La caméra est déjà autorisée\./);
  await capture(julie.page, 'appel-micro-bloque');
  await g.repondre(julie, 'Annuler');
  assert.strictEqual(await julie.page.locator('#call').isHidden(), true);
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, avant, 'aucun appel lancé');
  // La tuile répond de nouveau.
  await julie.page.click('#tile-call');
  assert.match(await g.texteFenetre(julie), /Appeler Mamie Emma en vidéo/);
  await g.repondre(julie, 'Annuler');
});

test('Mamie appelle, micro pas encore autorisé : la fenêtre le demande, puis l\'appel est pris ; caméra pareil pour passer en vidéo', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await telephone(julie, { camera: 'non', micro: 'non' });

  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await fenetre(julie).waitFor();
  assert.strictEqual(await titre(julie), 'Autoriser le micro');
  assert.doesNotMatch(await g.texteFenetre(julie), /refus|bloqu|caméra/i);
  const demandes = await julie.page.evaluate(() => window.__demandes);
  assert.deepStrictEqual([demandes[0].camera, demandes[0].micro], [false, true], 'seul le micro est demandé pour répondre');
  if (demandes[0].toucher !== null) assert.strictEqual(demandes[0].toucher, true, 'demandé pendant le toucher sur « Répondre »');
  assert.strictEqual((await tablette.ref(mamie, cid).get()).data().state, 'ringing', 'ça sonne encore chez Mamie');
  await capture(julie.page, 'repondre-micro-pas-encore');

  // « Annuler » : l'écran « vous appelle » revient, tant que ça sonne.
  await g.repondre(julie, 'Annuler');
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await fenetre(julie).waitFor();

  // Micro autorisé (pas la caméra) : l'appel est pris.
  await telephone(julie, { camera: 'non', micro: 'ok' });
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  const reponse = await tablette.prendreReponse(mamie, cid);
  assert.strictEqual(reponse.uid, uid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();

  // « Passer en vidéo » : la caméra est demandée à son tour ; l'appel audio continue derrière la fenêtre.
  await julie.page.click('#call-video');
  await fenetre(julie).waitFor();
  assert.strictEqual(await titre(julie), 'Autoriser la caméra');
  assert.strictEqual(await julie.page.locator('#call').isVisible(), true, 'l\'appel audio continue');
  assert.strictEqual((await tablette.ref(mamie, cid).get()).data().state, 'accepted');
  await capture(julie.page, 'passer-en-video-pas-encore');
  await telephone(julie, { camera: 'ok', micro: 'ok' });
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  await julie.page.waitForFunction(() => document.getElementById('call-local').srcObject);

  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

// Vrai iPhone, Chrome, 03/12 : « Envoyer une photo » puis « Appareil photo » ouvrait l'appareil photo du téléphone sur
// un écran noir, parce que l'iPhone ne l'autorisait pas à Chrome ; la page n'en sait rien et Papote ne disait rien.
// Chrome, Firefox et Edge d'iPhone : au retour sans photo, une ligne propose l'explication, avec le chemin dans les
// Réglages pour CE navigateur ; et si le navigateur dit lui-même « non autorisé », l'explication remplace l'écran noir.
test('Appareil photo resté noir sur Chrome d\'iPhone : Papote explique où l\'autoriser, « C\'est fait » le rouvre ; rien de tout cela sur Safari', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  banc.tolerer(julie, /./);
  const ligne = p.locator('#camera-noire');
  const ouvrirFeuille = async () => { await p.click('#photo-nudge'); await p.locator('#sheet-post').waitFor({ state: 'visible' }); };
  const appareilPhoto = async () => { const c = p.waitForEvent('filechooser'); await p.click('#pick-camera'); return c; };
  const revenuSansPhoto = () => p.dispatchEvent('#in-photo-camera', 'cancel');

  // Le navigateur du banc (Safari d'iPhone ou Chrome d'Android) : l'appareil photo marche sans autorisation, rien n'est proposé.
  await ouvrirFeuille();
  await appareilPhoto();
  // Comme sur un vrai téléphone : l'appareil photo ouvert, Papote passe derrière, puis revient. (Sur Android, une
  // annulation dans la seconde sans être passé derrière veut dire « appareil photo pas ouvert » : essai dans envois.)
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await revenuSansPhoto();
  await p.waitForTimeout(400);
  assert.strictEqual(await ligne.isHidden(), true, 'aucune ligne hors Chrome, Firefox et Edge d\'iPhone');
  assert.strictEqual(await p.locator('.dialog-back:not(.closing) .dialog').count(), 0, 'un mot alors que l\'appareil photo s\'était ouvert');
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });

  // Chrome sur iPhone.
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1' });
  });
  await ouvrirFeuille();
  assert.strictEqual(await ligne.isHidden(), true, 'rien tant que l\'appareil photo n\'a pas été essayé');
  await appareilPhoto();
  await revenuSansPhoto();
  await ligne.waitFor({ state: 'visible' });
  assert.strictEqual((await ligne.innerText()).trim(), 'L\'appareil photo est resté noir ?');
  await capture(p, 'photo-appareil-noir-ligne');
  await ligne.click();
  await fenetre(julie).locator('.dialog-title', { hasText: 'Appareil photo resté noir' }).waitFor();
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /Vous êtes en appel \? Raccrochez d'abord\. Sinon, pour autoriser l'appareil photo :/);
  assert.match(texte, /Ouvrez les Réglages de l'iPhone/);
  assert.match(texte, /Touchez «\s*Apps\s*», puis «\s*Chrome\s*»\./);
  assert.match(texte, /Appareil photo/);
  assert.match(texte, /Activez l'interrupteur\./);
  assert.doesNotMatch(texte, /refus|bloqu/i);
  await capture(p, 'photo-appareil-noir-fenetre');
  // « C'est fait » rouvre l'appareil photo pendant le toucher ; la photo prise, la ligne s'en va.
  const choix = p.waitForEvent('filechooser');
  await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  await (await choix).setFiles(await g.photo({ texte: 'Enfin', nom: 'enfin.jpg' }));
  await p.locator('#previews img').first().waitFor();
  assert.strictEqual(await ligne.isHidden(), true);
  assert.strictEqual(await fenetre(julie).count(), 0, 'la fenêtre est refermée');
  await p.click('#post-retirer'); // sinon la photo est gardée et revient à la réouverture (Tanguy, 22/12)
  await p.click('#post-close');
  if (await p.locator('.dialog').count()) await g.repondre(julie, /Fermer|Quitter|Oui/);
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });

  // Le navigateur dit lui-même que la caméra n'est pas autorisée : l'explication tout de suite, aucun écran noir.
  await p.evaluate(() => {
    navigator.permissions.query = async () => ({ state: 'denied' });
    window.__ouvertures = 0;
    document.getElementById('in-photo-camera').addEventListener('click', () => { window.__ouvertures++; });
  });
  await ouvrirFeuille();
  await p.waitForTimeout(300);
  await p.click('#pick-camera');
  await fenetre(julie).locator('.dialog-title', { hasText: 'Appareil photo non autorisé' }).waitFor();
  assert.strictEqual(await p.evaluate(() => window.__ouvertures), 0, 'l\'appareil photo du téléphone n\'a pas été ouvert');
  await g.repondre(julie, 'Annuler');

  // Vérification avant d'ouvrir (Tanguy, 04/12) : le navigateur ne dit rien d'avance, Papote essaie la caméra un instant.
  // Elle ne répond pas (pas autorisée à Chrome dans les Réglages de l'iPhone) : la fenêtre, l'appareil photo reste fermé.
  await p.evaluate(() => {
    navigator.permissions.query = async () => ({ state: 'prompt' });
    window.__essais = 0;
    window.__camera = 'non';
    const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      window.__essais++;
      if (window.__camera === 'oui') return vrai(c);
      const e = new Error('essai'); e.name = window.__camera === 'prise' ? 'NotReadableError' : 'NotAllowedError'; throw e;
    };
  });
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await ouvrirFeuille();
  await p.waitForTimeout(300);
  await p.click('#pick-camera');
  await fenetre(julie).locator('.dialog-title', { hasText: 'Appareil photo non autorisé' }).waitFor();
  const avant = await g.texteFenetre(julie);
  assert.match(avant, /Pour autoriser l'appareil photo :/);
  assert.match(avant, /Touchez «\s*Apps\s*», puis «\s*Chrome\s*»\./);
  assert.doesNotMatch(avant, /refus|bloqu|noir/i);
  assert.strictEqual(await p.evaluate(() => window.__ouvertures), 0, 'pas d\'écran noir : l\'appareil photo n\'est pas ouvert');
  await capture(p, 'photo-verification-fenetre');
  // « C'est fait » sans avoir rien changé : la même fenêtre revient, toujours sans ouvrir l'appareil photo.
  await p.waitForTimeout(600);
  await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  await p.waitForTimeout(800);
  await fenetre(julie).locator('.dialog-title', { hasText: 'Appareil photo non autorisé' }).waitFor();
  assert.strictEqual(await p.evaluate(() => window.__ouvertures), 0);
  // Autorisé entre-temps : « C'est fait » vérifie puis ouvre l'appareil photo.
  await p.evaluate(() => { window.__camera = 'oui'; });
  await p.waitForTimeout(600);
  const apresReglage = p.waitForEvent('filechooser');
  await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  await apresReglage;
  assert.strictEqual(await p.evaluate(() => window.__ouvertures), 1);
  // Une fois vérifiée, plus d'essai de caméra pour cette feuille : le toucher suivant ouvre tout de suite.
  const essais = await p.evaluate(() => window.__essais);
  await p.waitForTimeout(600);
  await appareilPhoto();
  assert.strictEqual(await p.evaluate(() => window.__essais), essais);
  // Caméra déjà prise (appel en cours sur le téléphone) : un mot, l'appareil photo reste fermé.
  await p.click('#post-close');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.evaluate(() => { window.__camera = 'prise'; window.__ouvertures = 0; });
  await ouvrirFeuille();
  await p.waitForTimeout(300);
  await p.click('#pick-camera');
  await p.locator('.dialog-back:not(.closing) .dialog').waitFor();
  assert.match(await g.texteFenetre(julie), /La caméra est déjà prise, peut-être par un appel en cours\. Raccrochez, puis réessayez\./);
  assert.strictEqual(await p.evaluate(() => window.__ouvertures), 0);
  await g.repondre(julie, 'OK');
  // La galerie reste utilisable derrière.
  const galerie = p.waitForEvent('filechooser');
  await p.click('#pick-gallery');
  await galerie;
});

// Revue « tests trop gentils » (03/12) : les essais du dessus remplacent getUserMedia dans la page. Celui-ci ne simule
// rien : Safari (WebKit) n'a jamais eu le droit à la caméra ni au micro, c'est lui qui rejette, et la vraie API des
// autorisations répond « prompt ». Puis l'autorisation est donnée comme dans les Réglages de l'iPhone, et l'appel
// doit vraiment porter l'image et le son de Julie jusqu'à la tablette.
test('Safari, caméra et micro jamais autorisés (rien de simulé dans la page) : fenêtre Papote sans « refusé », réglages de l\'iPhone, puis « C\'est fait » : Mamie voit et entend Julie', {
  skip: banc.WEBKIT ? false : 'Chromium autorise caméra et micro d\'office (--use-fake-ui-for-media-stream) : joué sous WebKit seulement',
}, async () => {
  const julie = await banc.telephone('Julie', { media: false });
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const mamie = await tablette.ouvrir(fid, tab);

  await lancerAppel(julie);
  await fenetre(julie).waitFor();
  const premier = await g.texteFenetre(julie);
  assert.doesNotMatch(premier, /refus/i, 'jamais « refusé »');
  assert.strictEqual(await julie.page.locator('#call').isHidden(), true, 'l\'écran d\'appel a laissé la place');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'rien ne sonne chez Mamie');

  // Safari rejette aussitôt, sans fenêtre, pendant le toucher (c'est ce que fait un iPhone après « Ne pas
  // autoriser », ou quand c'est fermé dans les Réglages) : depuis le 17/12, Papote va droit aux étapes, pour Safari,
  // sans fenêtre « Autoriser » qui ne ferait rien.
  assert.strictEqual(await fenetre(julie).locator('button', { hasText: 'Autoriser' }).count(), 0, 'pas de bouton « Autoriser » sans effet');
  await fenetre(julie).locator('.dialog-title', { hasText: 'Caméra et micro non autorisés' }).waitFor();
  const texte = await g.texteFenetre(julie);
  assert.doesNotMatch(texte, /refus/i, 'jamais « refusé »');
  const etapes = await fenetre(julie).locator('.dialog-etapes').innerText();
  // Safari ouvert comme navigateur : le réglage de ce site, depuis le bouton devant l'adresse (mots relevés sur de
  // vrais iPhone le 03/12 : « aA » et « Appareil photo » avant iOS 18, « … » et « Caméra » ensuite).
  assert.match(etapes, /devant l'adresse du site/);
  assert.match(etapes, /«\s?Réglages (du|de) site web\s?»/);
  assert.match(etapes, /(Appareil photo|Caméra) et Micro/, 'les mots de Safari');
  assert.match(etapes, /Papote se recharge/, 'Safari ne tient compte du réglage qu\'après rechargement : c\'est dit');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'toujours rien chez Mamie');
  await capture(julie.page, 'safari-jamais-autorise');

  // Autorisé dans les Réglages, retour dans Papote : « C'est fait » appelle, et Mamie voit et entend vraiment Julie.
  await julie.autoriserMedia();
  await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  const appel = await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).find((c) => c.state === 'ringing'), 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  await tablette.mediaVivant(mamie);
  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
});

// Revue « tests trop gentils » (03/12) : jamais joué. Le proche touche « Répondre », la fenêtre « Autoriser le micro »
// s'ouvre ; il part dans les Réglages de l'iPhone et, pendant ce temps, Mamie raccroche. Avant : « Annuler » ramenait
// « Mamie vous appelle » avec la sonnerie pour un appel fini, « Autoriser » ouvrait l'écran d'appel sur « Un autre
// proche a déjà répondu ». Maintenant la fenêtre se ferme d'elle-même et un petit mot dit que l'appel ne sonne plus.
test('Mamie raccroche pendant la fenêtre « Autoriser le micro » : la fenêtre se ferme, un mot le dit, rien ne sonne ni ne s\'ouvre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await telephone(julie, { camera: 'non', micro: 'non' });

  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await fenetre(julie).waitFor();
  await tablette.raccrocher(mamie, cid);
  await fenetre(julie).waitFor({ state: 'detached', timeout: 10_000 });
  await g.toast(julie, 'L\'appel de Mamie Emma ne sonne plus.');
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('#incoming').isVisible(), false, '« Mamie vous appelle » revenu pour un appel fini');
  assert.strictEqual(await julie.page.locator('#call').isVisible(), false, 'écran d\'appel ouvert pour un appel fini');
  assert.strictEqual((await tablette.ref(mamie, cid).get()).data().state, 'ended');
});

test('« Autoriser » touché juste avant que Mamie raccroche (fenêtre du téléphone encore ouverte) : micro aussitôt éteint, pas d\'écran d\'appel', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await telephone(julie, { camera: 'non', micro: 'non' });

  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await fenetre(julie).waitFor();
  // La fenêtre du téléphone met 3 s à recevoir « Autoriser » ; chaque micro donné est noté.
  await julie.page.evaluate(() => {
    window.__donnes = [];
    const avant = navigator.mediaDevices.getUserMedia;
    window.__media = { camera: 'non', micro: 'ok' };
    navigator.mediaDevices.getUserMedia = async (c) => {
      await new Promise((r) => { setTimeout(r, 3000); });
      const f = await avant(c);
      window.__donnes.push(...f.getTracks());
      return f;
    };
  });
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  await tablette.raccrocher(mamie, cid);
  await fenetre(julie).waitFor({ state: 'detached', timeout: 10_000 });
  await julie.page.waitForFunction(() => window.__donnes.length > 0, null, { timeout: 10_000 });
  await julie.page.waitForTimeout(1000);
  assert.deepStrictEqual(await julie.page.evaluate(() => window.__donnes.map((t) => t.readyState)), ['ended'], 'micro éteint aussitôt');
  assert.strictEqual(await julie.page.locator('#call').isVisible(), false, 'écran d\'appel ouvert pour un appel fini');
  assert.strictEqual(await julie.page.locator('#incoming').isVisible(), false);
});

test('« Passer en vidéo », caméra pas encore autorisée, et Mamie raccroche pendant la fenêtre : elle se ferme avec l\'appel, la caméra n\'est jamais demandée pour rien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await telephone(julie, { camera: 'non', micro: 'ok' });

  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await julie.page.click('#call-video');
  await fenetre(julie).waitFor();
  assert.strictEqual(await titre(julie), 'Autoriser la caméra');
  const demandes = await julie.page.evaluate(() => window.__demandes.length);

  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await fenetre(julie).waitFor({ state: 'detached', timeout: 5_000 });
  assert.strictEqual(await julie.page.locator('.dialog-back:not(.closing)').count(), 0, 'aucune fenêtre ne reste sur l\'accueil');
  assert.strictEqual(await julie.page.evaluate(() => window.__demandes.length), demandes, 'caméra pas redemandée');
});

test('Mamie raccroche pendant que le micro s\'ouvre (après « Répondre ») : « Mamie Emma a raccroché. », jamais « Un autre proche a déjà répondu »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  // Le micro met 3 s à s'ouvrir (fenêtre du téléphone, iPhone lent).
  await julie.page.evaluate(() => {
    const avant = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => { setTimeout(r, 3000); }); return avant(c); };
  });
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call-status', { hasText: 'Mamie Emma a raccroché.' }).waitFor({ timeout: 10_000 });
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.deepStrictEqual(banc.appels.filter((a) => a.nom === 'incidentAppel').map((a) => a.data?.raison), [], 'pas un incident : rien n\'est en panne');
});

// Relecture du 03/12 : la tablette cesse de sonner d'elle-même (personne n'a répondu à temps : state « missed ») juste
// quand le proche touche « Répondre ». Personne d'autre n'a répondu : on ne dit pas « Un autre proche a déjà répondu ».
test('La tablette cesse de sonner pendant que le micro s\'ouvre : « L\'appel de Mamie Emma ne sonne plus. », jamais « Un autre proche a déjà répondu »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await julie.page.evaluate(() => {
    const avant = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => { setTimeout(r, 3000); }); return avant(c); };
  });
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await tablette.ref(mamie, cid).update({ state: 'missed' });
  await julie.page.locator('#call-status', { hasText: 'L\'appel de Mamie Emma ne sonne plus.' }).waitFor({ timeout: 10_000 });
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.deepStrictEqual(banc.appels.filter((a) => a.nom === 'incidentAppel').map((a) => a.data?.raison), [], 'pas un incident : rien n\'est en panne');
  await mamie.arreterRelais?.();
});

// Tanguy, 03/12 : toute marche à suivre qui dépend du navigateur suit le navigateur réellement utilisé, pas la marque
// du téléphone. Les 8 navigateurs de « Installer l'appli », plus Opera sur iPhone et les navigateurs inconnus.
const UA = {
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  safariIphone17: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  firefoxIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
  facebookIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsungAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  edgeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0',
  operaAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 OPR/86.0.0.0',
  duckAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile DuckDuckGo/5 Safari/537.36',
};
test('Caméra, micro et notifications non autorisés : les étapes nomment le navigateur réellement utilisé (8 navigateurs, plus les inconnus)', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const lire = (ua) => julie.page.evaluate(async (u) => {
    const m = await import('/js/autorisations.js');
    // ios se lit dans l'adresse du navigateur donnée (pas dans celle du banc).
    const a = m.appareil(u);
    a.ios = /iPhone/.test(u); a.android = /Android/.test(u); a.installee = false;
    if (!a.ios) a.iosAncien = false;
    const plat = (v) => `${v.titre} | ${v.texte} | ${v.etapes.map((e) => `${e.titre} : ${e.texte}`).join(' | ')}`;
    return { nav: a.nav, media: plat(m.messageMedia({ camera: 'bloque', micro: 'bloque' }, 'appel', a)), notifs: plat(m.messageNotifications('Mamie Emma', a)) };
  }, ua);
  const attendu = {
    safariIphone: ['Safari', /petit symbole devant l'adresse du site : Puis « … », puis « Réglages de site web »\. \| Caméra et Micro : Choisissez « Autoriser »\. \| Revenez dans Papote : Touchez « C\'est fait »\. Papote se recharge\./],
    safariIphone17: ['Safari', /Touchez « aA » devant l'adresse du site : Puis « Réglages du site web »\. \| Appareil photo et Micro : Choisissez « Autoriser »/],
    chromeIphone: ['Chrome', /« Apps », puis « Chrome »\. \| Appareil photo et Micro : Activez les deux interrupteurs/],
    firefoxIphone: ['Firefox', /« Apps », puis « Firefox »\./],
    facebookIphone: ['autre', /« Apps », puis l'application où Papote est ouvert\./],
    chromeAndroid: ['Chrome', /petit symbole devant l'adresse du site : Dans Chrome : deux petits curseurs\. Puis « Autorisations »\. \| Caméra et Micro : Activez les deux interrupteurs/],
    samsungAndroid: ['Samsung Internet', /Dans Samsung Internet : un cadenas\. \| Caméra et Micro : Activez les deux interrupteurs, puis touchez « OK »\./],
    firefoxAndroid: ['Firefox', /Dans Firefox : un cadenas ou un bouclier\. \| Caméra et Micro : Touchez « Bloqué » pour autoriser/],
    edgeAndroid: ['Edge', /Dans Edge : un cadenas ou un bouclier\. Puis « Autorisations »\./],
    operaAndroid: ['Opera', /Dans Opera : un cadenas ou un bouclier\. Puis « Paramètres du site »\. \| Caméra et Micro : Choisissez « Autoriser »/],
    duckAndroid: ['autre', /Paramètres du téléphone : Touchez « Applications », puis l'application où Papote est ouvert\./],
  };
  // Appli de l'écran d'accueil sur iPhone : pas de barre d'adresse, le chemin passe par les Réglages de l'iPhone.
  const installee = await julie.page.evaluate(async (u) => {
    const m = await import('/js/autorisations.js');
    const a = m.appareil(u);
    a.ios = true; a.android = false; a.installee = true;
    return [a, { ...a, iosAncien: true }].map((x) => m.messageMedia({ camera: 'bloque', micro: 'bloque' }, 'appel', x).etapes.map((e) => `${e.titre} : ${e.texte}`).join(' | '));
  }, UA.safariIphone);
  assert.match(installee[0], /Réglages de l'iPhone : Touchez « Apps », puis « Safari »\. \| Appareil photo et Micro : Choisissez « Autoriser »\. \| Revenez dans Papote : Touchez « C\'est fait »\. Papote se recharge\./);
  assert.match(installee[1], /Réglages de l'iPhone : Descendez jusqu'à « Safari » et touchez-le\./);
  for (const [cle, [nav, motif]] of Object.entries(attendu)) {
    const r = await lire(UA[cle]);
    assert.strictEqual(r.nav, nav, `${cle} : navigateur reconnu`);
    assert.match(r.media, motif, `${cle} : étapes caméra et micro`);
    assert.doesNotMatch(`${r.media} ${r.notifs}`, /refus|En haut de/i, `${cle} : jamais « refusé », ni « en haut » (barre d'adresse parfois en bas)`);
    assert.match(r.notifs, /^Notifications non autorisées \| Pour que votre téléphone sonne quand Mamie Emma appelle :/, `${cle} : notifications`);
    if (/Iphone/.test(cle)) assert.match(r.notifs, /Réglages de l'iPhone : Touchez « Notifications », puis « Papote »\./, `${cle} : notifications, iPhone`);
    else if (nav !== 'autre') assert.match(r.notifs, new RegExp(`Dans ${nav}`), `${cle} : notifications, nom du navigateur`);
  }
});

// Vu sur un vrai iPhone le 03/12 : une fois le réglage du site rouvert, Safari refuse encore tant que la page n'est
// pas rechargée. « C'est fait » encore sans succès sur iPhone : Papote se recharge (la demande suivante passe).
// Ailleurs (Android : accordé sans recharger, vérifié sur un Galaxy), la fenêtre reste, rien ne se recharge.
test('iPhone, caméra et micro toujours fermés après « C\'est fait » : Papote se recharge ; sur Android la fenêtre reste', { skip: banc.WEBKIT ? 'agent du navigateur changé dans la page : joué sous Chromium' : false }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  const jusquAReessayer = async () => {
    await telephone(julie, { camera: 'bloque', micro: 'bloque' });
    await julie.page.evaluate(() => { window.__memePage = true; });
    await lancerAppel(julie);
    // Rejeté aussitôt pendant le toucher : directement les étapes, sans fenêtre « Autoriser » (17/12).
    await fenetre(julie).locator('.dialog-title', { hasText: 'Caméra et micro non autorisés' }).waitFor();
    await fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click();
  };
  // Android : la fenêtre revient, la page est la même.
  await jusquAReessayer();
  await julie.page.waitForTimeout(1500);
  await fenetre(julie).locator('.dialog-title', { hasText: 'Caméra et micro non autorisés' }).waitFor();
  assert.strictEqual(await julie.page.evaluate(() => window.__memePage), true, 'Android : rien ne se recharge');
  await fenetre(julie).locator('button', { hasText: 'Annuler' }).click();
  await fenetre(julie).waitFor({ state: 'detached' });
  // iPhone : la page se recharge, et Papote revient sur l'accueil sans fenêtre.
  await julie.page.evaluate((ua) => Object.defineProperty(navigator, 'userAgent', { get: () => ua }), UA.safariIphone);
  await jusquAReessayer();
  await julie.page.waitForFunction(() => window.__memePage !== true, null, { timeout: 15_000 });
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 20_000 });
  assert.strictEqual(await fenetre(julie).count(), 0, 'aucune fenêtre après le rechargement');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'rien n\'a sonné chez Mamie');
});

// Revue « chaque bouton vérifie avant d'ouvrir » (Tanguy, 04/12) : la vérification faite pour « Envoyer une photo »
// manquait partout ailleurs où l'appareil photo du téléphone s'ouvre : « Ma photo », le message vidéo proposé après
// un appel sans réponse, et le secours « Filmer avec l'appareil photo du téléphone ».
test('Chrome d\'iPhone, caméra non autorisée : « Ma photo », le message vidéo après un appel et « Filmer » n\'ouvrent jamais l\'appareil photo sans vérifier', { skip: banc.WEBKIT ? 'agent du navigateur changé dans la page : joué sous Chromium' : false }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const p = julie.page;
  banc.tolerer(julie, /./);
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1' });
    navigator.permissions.query = async () => ({ state: 'prompt' });
    window.__camera = 'non';
    window.__ouvertures = {};
    for (const id of ['in-face-camera', 'in-video-camera', 'in-photo-camera', 'in-tface-camera']) document.getElementById(id).addEventListener('click', () => { window.__ouvertures[id] = (window.__ouvertures[id] || 0) + 1; });
    const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      if (window.__camera === 'oui') return vrai(c);
      const e = new Error('essai'); e.name = window.__camera === 'prise' ? 'NotReadableError' : 'NotAllowedError'; throw e;
    };
  });
  const ouvertures = () => p.evaluate(() => window.__ouvertures);

  // Ma photo > Appareil photo : la fenêtre Papote, l'appareil photo reste fermé.
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  await p.click('#my-name-card .setting-modify');
  await p.click('#face-changer');
  await p.waitForTimeout(600);
  await p.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Appareil photo' }).click();
  await fenetre(julie).locator('.dialog-title', { hasText: 'Appareil photo non autorisé' }).waitFor();
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /Touchez «\s*Apps\s*», puis «\s*Chrome\s*»\./);
  assert.doesNotMatch(texte, /refus|bloqu|noir/i);
  assert.deepStrictEqual(await ouvertures(), {}, 'l\'appareil photo du téléphone n\'a pas été ouvert');
  // Autorisé entre-temps : « C'est fait » vérifie puis ouvre l'appareil photo, pour la bonne photo.
  await p.evaluate(() => { window.__camera = 'oui'; });
  await p.waitForTimeout(600);
  const [choix] = await Promise.all([p.waitForEvent('filechooser'), fenetre(julie).locator('button', { hasText: 'C\'est fait' }).click()]);
  assert.strictEqual(await choix.element().getAttribute('id'), 'in-face-camera');
  await choix.setFiles([]).catch(() => {});
  await p.click('#my-name-card .setting-cancel');
  await g.retourAccueil(julie);
  await g.attendreVue(julie, 'view-home');

  // Appel sans réponse, « Lui laisser un message vidéo ? » > Filmer : la même vérification avant l'appareil photo du
  // téléphone, jamais ouvert à l'aveugle.
  await p.evaluate(() => { window.__ouvertures = {}; });
  await lancerAppel(julie);
  const [appel] = await g.attendreBase(async () => { const l = (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid); return l.length && l; }, 'appel écrit');
  await banc.s.db.doc(`families/${fid}/calls/${appel.id}`).update({ state: 'declined', endedAt: banc.s.FieldValue.serverTimestamp() });
  await p.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Filmer' }).waitFor({ timeout: 15_000 });
  await p.evaluate(() => { window.__camera = 'non'; });
  await p.waitForTimeout(600);
  await p.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Filmer' }).click();
  await fenetre(julie).waitFor();
  assert.doesNotMatch(await g.texteFenetre(julie), /refus|bloqu/i);
  assert.strictEqual(await fenetre(julie).locator('button', { hasText: 'appareil photo du téléphone' }).count(), 0, 'pas de secours vers un appareil photo qui s\'ouvrirait noir');
  assert.deepStrictEqual(await ouvertures(), {}, 'l\'appareil photo du téléphone n\'a pas été ouvert');
  await p.waitForTimeout(600);
  await fenetre(julie).locator('button', { hasText: 'Annuler' }).click();

  // Caméra prise : « Filmer » va à l'appareil photo du téléphone (Tanguy, 05/12), après la même vérification : un mot,
  // rien ne s'ouvre.
  await p.evaluate(() => { window.__camera = 'prise'; });
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.click('#pick-camera');
  await p.locator('.dialog-back:not(.closing) .dialog').waitFor();
  assert.match(await g.texteFenetre(julie), /La caméra est déjà prise, peut-être par un appel en cours\. Raccrochez, puis réessayez\./);
  assert.deepStrictEqual(await ouvertures(), {});
  await g.repondre(julie, 'OK');
});

// Revue du 04/12, actions en même temps : une fenêtre Papote déjà ouverte (ici « Appareil photo / Galerie » de
// « Ma photo ») restait par-dessus « Mamie vous appelle » : « Répondre » était couvert, on ne pouvait pas le toucher.
test('Mamie appelle pendant qu\'une fenêtre est ouverte : « Répondre » se touche tout de suite, la fenêtre revient après l\'appel', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  const p = julie.page;
  await g.ouvrirProfil(julie);
  await g.attendreVue(julie, 'view-profile');
  await p.click('#my-name-card .setting-modify');
  await p.click('#face-changer');
  await p.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Galerie' }).waitFor();

  const cid = await tablette.appeler(mamie, { vers: uid });
  await p.locator('#incoming').waitFor({ state: 'visible' });
  // Ce qui est réellement sous le doigt au milieu de « Répondre » : le bouton, pas la fenêtre.
  const dessus = await p.evaluate(() => {
    const r = document.getElementById('incoming-answer').getBoundingClientRect();
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return e && e.closest('#incoming-answer') ? 'repondre' : (e && (e.closest('.dialog-back') ? 'fenetre' : e.id || e.className));
  });
  assert.strictEqual(dessus, 'repondre', '« Répondre » est couvert par la fenêtre ouverte avant l\'appel');
  await tablette.raccrocher(mamie, cid);
  await p.locator('#incoming').waitFor({ state: 'hidden', timeout: 10_000 });
  // L'appel fini, la fenêtre est toujours là et marche.
  await p.waitForTimeout(600);
  const [choix] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Galerie' }).click()]);
  assert.strictEqual(await choix.element().getAttribute('id'), 'in-face-gallery');
  await mamie.arreterRelais();
});
