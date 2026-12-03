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

// Vrai iPhone, Chrome, 03/12 : « Envoyer une photo » puis « Appareil photo » ouvrait l'appareil photo du téléphone sur
// un écran noir, parce que l'iPhone ne l'autorisait pas à Chrome ; la page n'en sait rien et Papote ne disait rien.
// Chrome, Firefox et Edge d'iPhone : au retour sans photo, une ligne propose l'explication, avec le chemin dans les
// Réglages pour CE navigateur ; et si le navigateur dit lui-même « non autorisé », l'explication remplace l'écran noir.
test('Appareil photo resté noir sur Chrome d\'iPhone : Papote explique où l\'autoriser, « Réessayer » le rouvre ; rien de tout cela sur Safari', async () => {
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
  await revenuSansPhoto();
  await p.waitForTimeout(400);
  assert.strictEqual(await ligne.isHidden(), true, 'aucune ligne hors Chrome, Firefox et Edge d\'iPhone');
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
  // « Réessayer » rouvre l'appareil photo pendant le toucher ; la photo prise, la ligne s'en va.
  const choix = p.waitForEvent('filechooser');
  await fenetre(julie).locator('button', { hasText: 'Réessayer' }).click();
  await (await choix).setFiles(await g.photo({ texte: 'Enfin', nom: 'enfin.jpg' }));
  await p.locator('#previews img').first().waitFor();
  assert.strictEqual(await ligne.isHidden(), true);
  assert.strictEqual(await fenetre(julie).count(), 0, 'la fenêtre est refermée');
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
  await fenetre(julie).locator('.dialog-title', { hasText: 'Appareil photo resté noir' }).waitFor();
  assert.strictEqual(await p.evaluate(() => window.__ouvertures), 0, 'l\'appareil photo du téléphone n\'a pas été ouvert');
  await g.repondre(julie, 'Annuler');
  // La galerie reste utilisable derrière.
  const galerie = p.waitForEvent('filechooser');
  await p.click('#pick-gallery');
  await galerie;
});
