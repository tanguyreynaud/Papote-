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
  await t.page.locator('#tile-call:not([disabled])').waitFor();
  await t.page.click('#tile-call');
  // Pas g.repondre : il attend qu'aucune fenêtre ne reste, or celle des autorisations peut suivre aussitôt.
  await t.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Appeler' }).click();
}

test('Appel vidéo, pas encore autorisé : demandé pendant le toucher, « Autoriser » redemande, puis ça sonne', async () => {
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

  // Encore « non » dans la fenêtre du téléphone : la même fenêtre revient, toujours sans « refusé ».
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  await julie.page.waitForFunction(() => window.__demandes.length === 2);
  await fenetre(julie).locator('button:not([disabled])', { hasText: 'Autoriser' }).waitFor();
  assert.strictEqual(await titre(julie), 'Autoriser la caméra et le micro');

  // « Autoriser » dans la fenêtre du téléphone : l'appel part.
  await telephone(julie, { camera: 'ok', micro: 'ok' });
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/calls`)).some((c) => c.state === 'ringing'), 'appel écrit');
  await julie.page.click('#call-hangup');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Appel vidéo, caméra bloquée et micro autorisé : la fenêtre dit lequel, et où le rouvrir ; « Annuler » ne lance rien', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  await telephone(julie, { camera: 'bloque', micro: 'ok' });

  await lancerAppel(julie);
  await fenetre(julie).waitFor();
  // Premier rejet, le navigateur ne dit rien : le doute profite à « pas encore autorisé ».
  assert.strictEqual(await titre(julie), 'Autoriser la caméra et le micro');
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  // Demande faite pendant un toucher, rejetée aussitôt : c'est bloqué. Chacun demandé à part : seule la caméra l'est.
  await fenetre(julie).locator('.dialog-title', { hasText: 'Caméra non autorisée' }).waitFor();
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /Le micro est déjà autorisé\./);
  assert.match(texte, /Pour autoriser la caméra :/);
  assert.strictEqual(await fenetre(julie).locator('.dialog-etapes li').count(), 3);
  assert.match(await fenetre(julie).locator('.dialog-etapes').innerText(), /Revenez dans Papote/);
  await capture(julie.page, 'appel-camera-bloquee');

  // Rouverte dans les réglages : « Réessayer » lance l'appel.
  await telephone(julie, { camera: 'ok', micro: 'ok' });
  await fenetre(julie).locator('button', { hasText: 'Réessayer' }).click();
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

// Revue « tests trop gentils » (03/12) : les essais du dessus remplacent getUserMedia dans la page. Celui-ci ne simule
// rien : Safari (WebKit) n'a jamais eu le droit à la caméra ni au micro, c'est lui qui rejette, et la vraie API des
// autorisations répond « prompt ». Puis l'autorisation est donnée comme dans les Réglages de l'iPhone, et l'appel
// doit vraiment porter l'image et le son de Julie jusqu'à la tablette.
test('Safari, caméra et micro jamais autorisés (rien de simulé dans la page) : fenêtre Papote sans « refusé », réglages de l\'iPhone, puis « Réessayer » : Mamie voit et entend Julie', {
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

  // « Autoriser » : Safari rejette encore aussitôt, sans fenêtre (c'est ce que fait un iPhone après « Ne pas
  // autoriser », ou quand c'est fermé dans les Réglages). La fenêtre Papote dit alors où le rouvrir, pour Safari.
  assert.strictEqual(await titre(julie), 'Autoriser la caméra et le micro', 'premier rejet, Safari ne dit rien : le doute profite à « pas encore autorisé »');
  await fenetre(julie).locator('button', { hasText: 'Autoriser' }).click();
  await fenetre(julie).locator('.dialog-title', { hasText: 'Caméra et micro non autorisés' }).waitFor();
  const texte = await g.texteFenetre(julie);
  assert.doesNotMatch(texte, /refus/i, 'jamais « refusé »');
  const etapes = await fenetre(julie).locator('.dialog-etapes').innerText();
  assert.match(etapes, /Réglages de l'iPhone/);
  assert.match(etapes, /«\s?Safari\s?»/, 'Safari nommé (l\'appli de l\'écran d\'accueil suit Safari)');
  assert.match(etapes, /Appareil photo et Micro/, 'les mots des Réglages de l\'iPhone');
  assert.strictEqual((await g.liste(`families/${fid}/calls`)).length, 0, 'toujours rien chez Mamie');
  await capture(julie.page, 'safari-jamais-autorise');

  // Autorisé dans les Réglages, retour dans Papote : « Réessayer » appelle, et Mamie voit et entend vraiment Julie.
  await julie.autoriserMedia();
  await fenetre(julie).locator('button', { hasText: 'Réessayer' }).click();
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
