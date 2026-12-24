// Appels : vidéo du téléphone vers la tablette (vraie liaison WebRTC avec une tablette simulée),
// appel de Mamie vers un proche ou toute la famille (audio, puis vidéo), refus, tablette occupée.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

const { s } = banc;

banc.brancher();

const appelsDe = async (fid, uid) => (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid);

// Codecs vidéo d'une offre ou d'une réponse, dans l'ordre de préférence de la ligne « m=video ». C'est ce que l'appli
// décide (appel.js, vp8EnPremier) : vérifié dans tous les moteurs, quoi que fasse ensuite leur encodeur.
const codecsVideo = (sdp) => {
  const video = sdp.split(/^m=/m).find((m) => m.startsWith('video')) || '';
  const noms = Object.fromEntries([...video.matchAll(/^a=rtpmap:(\d+) ([^/]+)\//gm)].map((m) => [m[1], m[2]]));
  return video.split(/\r?\n/)[0].split(' ').slice(3).map((n) => noms[n]);
};

// Tonalité d'attente (Tanguy, 13/12) : chaque note de 440 Hz jouée par la page est notée (window.__notes440).
async function ecouterTonalite(t) {
  await t.page.evaluate(() => {
    window.__notes440 = 0;
    if (window.__tonaliteEcoutee) return;
    window.__tonaliteEcoutee = true;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) {
      if (Math.round(this.frequency.value) === 440) window.__notes440 += 1;
      return start.apply(this, a);
    };
  });
}
const notes440 = (t) => t.page.evaluate(() => window.__notes440);

async function lancerAppel(t) {
  await t.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await t.page.click('#tile-call');
  assert.match(await g.texteFenetre(t), /Appeler Mamie Emma en vidéo/);
  await g.repondre(t, 'Appeler');
  await t.page.locator('#call').waitFor({ state: 'visible' });
}

// Note chaque réglage de débit vidéo demandé par l'app (RTCRtpSender.setParameters).
const espionnerDebit = (tel) => tel.page.evaluate(() => {
  window.__debits = window.__debits || [];
  if (RTCRtpSender.prototype.setParameters.__espion) return;
  const vrai = RTCRtpSender.prototype.setParameters;
  RTCRtpSender.prototype.setParameters = function (params) {
    if (this.track && this.track.kind === 'video' && params.encodings && params.encodings[0]) {
      const { maxBitrate, maxFramerate, scaleResolutionDownBy } = params.encodings[0];
      window.__debits.push({ maxBitrate, maxFramerate, scaleResolutionDownBy });
    }
    return vrai.call(this, params);
  };
  RTCRtpSender.prototype.setParameters.__espion = true;
});
// Le dernier réglage noté, une fois qu'il vaut `debit`.
async function dernierDebit(tel, debit) {
  await tel.page.waitForFunction((d) => { const l = window.__debits || []; return l.length && l[l.length - 1].maxBitrate === d; }, debit, { timeout: 10_000 })
    .catch(async () => assert.fail(`débit attendu ${debit}, réglages notés : ${JSON.stringify(await tel.page.evaluate(() => window.__debits))}`));
  return tel.page.evaluate(() => window.__debits[window.__debits.length - 1]);
}

// Le téléphone coupe caméra et micro quand l'appli passe derrière (iPhone) : pistes finies, puis retour au premier plan.
const arrierePlanPuisRetour = (tel) => tel.page.evaluate(() => {
  const vus = new Set();
  for (const el of document.querySelectorAll('video, audio')) {
    const f = el.srcObject;
    if (f) f.getTracks().forEach((t) => vus.add(t));
  }
  window.__coupees = 0;
  // Seulement ce qui vient du téléphone lui-même (caméra, micro) : pas le dessin envoyé, pas ce qui vient de Mamie.
  for (const t of window.__capturees || []) { if (t.readyState === 'live') { t.stop(); window.__coupees++; } }
  document.dispatchEvent(new Event('visibilitychange'));
  return window.__coupees;
});
// Note chaque piste de caméra ou de micro ouverte par l'appli (à poser avant l'appel).
const noterCaptures = (tel) => tel.page.evaluate(() => {
  if (navigator.mediaDevices.__note) return;
  window.__capturees = [];
  const vrai = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const f = await vrai(c); window.__capturees.push(...f.getTracks()); return f; };
  navigator.mediaDevices.__note = true;
});

test('Appel vidéo vers la tablette : ça sonne, la tablette décroche, image reçue, on raccroche', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  // On note les derniers réglages d'envoi demandés au navigateur, pour le son et pour l'image (réseau faible, 09/12).
  await julie.page.evaluate(() => {
    window.__envoi = {};
    const vrai = RTCRtpSender.prototype.setParameters;
    RTCRtpSender.prototype.setParameters = function noter(p) {
      const e = (p.encodings && p.encodings[0]) || {};
      if (this.track) window.__envoi[this.track.kind] = { preference: p.degradationPreference, priorite: e.priority, indice: this.track.contentHint };
      return vrai.apply(this, arguments);
    };
  });

  await ecouterTonalite(julie);
  await lancerAppel(julie);
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  // Le téléphone de Julie fait entendre « ça sonne » (440 Hz toutes les 5 s) tant que Mamie n'a pas décroché.
  await julie.page.waitForFunction(() => window.__notes440 >= 1, null, { timeout: 5_000 });
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  assert.strictEqual(appel.state, 'ringing');
  assert.strictEqual(appel.callerName, 'Julie');
  assert.strictEqual(appel.offer.type, 'offer');
  assert.strictEqual(codecsVideo(appel.offer.sdp)[0], 'VP8', 'l\'appel propose le VP8 en premier');

  await tablette.decrocher(mamie, appel.id);
  // Liaison établie : plus de message, l'image de Mamie s'affiche.
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  await julie.page.waitForFunction(() => {
    const v = document.getElementById('call-remote');
    return v.srcObject && v.readyState >= 2 && v.videoWidth > 0;
  }, null, { timeout: 15_000 });
  assert.deepStrictEqual((await tablette.pistes(mamie)).sort(), ['audio', 'video'], 'la tablette reçoit le son et l\'image');
  // Mamie a décroché : la tonalité s'est tue (aucune nouvelle note en 6 s, plus qu'une période de 5 s).
  const avant = await notes440(julie);
  await julie.page.waitForTimeout(6_000);
  assert.strictEqual(await notes440(julie), avant, 'plus de tonalité une fois Mamie décrochée');
  // De vraies images arrivent, en VP8 (le H264 d'un iPhone est mal décodé par la tablette, essai du 02/12).
  const recu = await tablette.imagesRecues(mamie);
  assert.ok(recu.images >= 10, `la tablette décode des images (${JSON.stringify(recu)})`);
  if (!banc.nonCouvert('webkit', 'codec vidéo reçu pendant un appel : l\'encodeur VP8 du WebKit de Linux (GStreamer, absent des iPhone) lâche quand l\'image change de taille, et le moteur passe seul au VP9 ou au H264 ; l\'ordre des codecs proposé par l\'appli (VP8 en premier) reste vérifié ici, le codec reçu l\'est dans Chromium')) assert.match(recu.codec, /vp8/i, 'vidéo en VP8');
  // Et pas seulement « des images » : une image qui bouge, pas noire, et le son de Julie (essai du 02/12 : la piste
  // existait, Mamie ne voyait rien). Dans l'autre sens, Julie voit et entend Mamie.
  await tablette.mediaVivant(mamie);
  await g.voitEtEntend(julie, { idVideo: 'call-remote', idSon: 'call-remote' });
  // Julie se voit dans le petit cadre : un lecteur qui tourne, pas un cadre en pause (parcours d'un nouveau proche,
  // 04/12 : sous Safari il restait en pause, seul « srcObject » était vérifié). Le WebKit de Playwright ne donne
  // aucune image à ce lecteur-là (largeur 0) : on n'y vérifie que la lecture, l'image se regarde sur un vrai iPhone.
  const moi = await julie.page.evaluate(async () => {
    const v = document.getElementById('call-local');
    const t0 = v.currentTime;
    await new Promise((ok) => setTimeout(ok, 1500));
    return { largeur: v.videoWidth, pret: v.readyState, avance: v.currentTime - t0, pause: v.paused, visible: !!v.offsetParent };
  });
  assert.ok(moi.visible && !moi.pause && moi.avance > 0.5, `le petit cadre de Julie tourne (${JSON.stringify(moi)})`);
  if (!banc.WEBKIT) assert.ok(moi.largeur > 0 && moi.pret >= 2, `Julie se voit dans le petit cadre (${JSON.stringify(moi)})`);

  // Cadrage de l'image de Mamie : entière sur un fond crème uni (09/12, plus de vidéo floutée derrière) quand l'écran a une autre forme,
  // agrandie jusqu'à 40 % coupés (25 avant le 09/12), plein écran si ça suffit à remplir l'écran ; Raccrocher toujours visible.
  const cadrage = () => julie.page.evaluate(() => {
    const video = document.getElementById('call-remote');
    const fond = document.getElementById('call-remote-fond');
    const appel = document.getElementById('call');
    return {
      remplit: video.classList.contains('remplit'),
      ajustement: getComputedStyle(video).objectFit,
      fondCreme: getComputedStyle(appel).backgroundColor === 'rgb(246, 239, 228)' && getComputedStyle(video).backgroundColor === 'rgba(0, 0, 0, 0)',
      flou: getComputedStyle(fond).display !== 'none' || !!fond.srcObject,
    };
  });
  await julie.page.waitForFunction(() => document.getElementById('call-remote').videoWidth > 0);
  const tailles = () => julie.page.evaluate(() => {
    const v = document.getElementById('call-remote');
    const c = document.getElementById('call');
    return `image ${v.videoWidth}x${v.videoHeight}, appel ${c.clientWidth}x${c.clientHeight}, fenêtre ${innerWidth}x${innerHeight}, plein écran ${!!document.fullscreenElement}`;
  });
  // iPhone tenu debout : l'écran d'appel reste debout (il n'est plus tourné d'un quart de tour, vrai essai du 03/12 :
  // le proche arrivait couché sur la tablette). Image de Mamie entière sur fond crème, comme sur les autres téléphones.
  assert.strictEqual(await julie.page.evaluate(() => getComputedStyle(document.getElementById('call')).transform), 'none', 'écran d\'appel jamais tourné');
  assert.deepStrictEqual(await cadrage(), { remplit: false, ajustement: 'contain', fondCreme: true, flou: false }, `téléphone : image entière sur fond crème (${await tailles()})`);
  // Juste milieu choisi par Tanguy le 09/12 : Mamie en grand sans remplir l'écran ; au moins 60 % de la largeur de
  // son image reste visible, jamais moins (plein écran refusé : « je vais rien voir »).
  const part = await julie.page.evaluate(() => {
    const v = document.getElementById('call-remote').getBoundingClientRect();
    const c = document.getElementById('call').getBoundingClientRect();
    return { large: Math.min(1, c.width / v.width), haute: Math.min(1, c.height / v.height), hauteur: v.height / c.height };
  });
  assert.ok(part.large >= 0.599 && part.haute >= 0.999, `Mamie garde au moins 60 % de sa largeur et toute sa hauteur (${JSON.stringify(part)})`);
  assert.ok(part.large <= 0.601 || part.hauteur >= 0.999, `image agrandie jusqu'au juste milieu (${JSON.stringify(part)})`);
  // Thème sombre : le fond de l'appel vidéo suit le thème, jamais de noir pur ni de flou.
  const sombre = await julie.page.evaluate(() => {
    const racine = document.documentElement;
    const avant = racine.getAttribute('data-theme');
    racine.setAttribute('data-theme', 'dark');
    const fond = getComputedStyle(document.getElementById('call')).backgroundColor;
    if (avant === null) racine.removeAttribute('data-theme'); else racine.setAttribute('data-theme', avant);
    return fond;
  });
  assert.strictEqual(sombre, 'rgb(18, 17, 16)', 'thème sombre : fond de l\'appel à la couleur du thème');
  // Réseau qui faiblit : l'image perd de la netteté plutôt que de se figer, et le son passe avant l'image.
  const envoi = await julie.page.evaluate(() => window.__envoi);
  assert.strictEqual(envoi.video && envoi.video.preference, 'maintain-framerate', `image : fluidité d'abord (${JSON.stringify(envoi)})`);
  assert.strictEqual(envoi.video.indice, 'motion', 'image réglée pour un visage qui bouge');
  assert.strictEqual(envoi.audio && envoi.audio.priorite, 'high', `son prioritaire (${JSON.stringify(envoi)})`);
  // La tablette reçoit toujours une image à l'horizontale, à l'endroit.
  assert.ok(recu.largeur === undefined || recu.largeur > recu.hauteur, 'image reçue à l\'horizontale');
  assert.ok(await julie.page.locator('#call-hangup').isVisible(), 'Raccrocher visible');
  // L'appel vidéo passe en plein écran : le navigateur refuse alors de changer la taille de la page.
  await julie.page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  // Écran couché de la même forme que l'image reçue (la fausse caméra n'est pas forcément en 4:3).
  const { largeurImage, hauteurImage } = await julie.page.evaluate(() => {
    const v = document.getElementById('call-remote');
    return { largeurImage: v.videoWidth, hauteurImage: v.videoHeight };
  });
  await julie.page.setViewportSize({ width: 1000, height: Math.round((1000 * hauteurImage) / largeurImage) });
  await julie.page.waitForFunction(() => document.getElementById('call-remote').classList.contains('remplit'), null, { timeout: 5_000 })
    .catch(async () => assert.fail(`pas de plein écran : ${await julie.page.evaluate(() => {
      const v = document.getElementById('call-remote');
      const c = document.getElementById('call');
      return `image ${v.videoWidth}x${v.videoHeight}, appel ${c.clientWidth}x${c.clientHeight}, classes « ${c.className} »`;
    })}`));
  assert.deepStrictEqual(await cadrage(), { remplit: true, ajustement: 'cover', fondCreme: true, flou: false }, 'écran de même forme : plein écran');
  assert.ok(await julie.page.locator('#call-hangup').isVisible(), 'Raccrocher visible en plein écran');

  // Qualité de la vidéo envoyée selon le réseau de la tablette (answer.reseau, écrit par la tablette avec sa réponse).
  await espionnerDebit(julie);
  await tablette.ref(mamie, appel.id).update({ 'answer.reseau': 'wifi' });
  assert.deepStrictEqual(await dernierDebit(julie, 1_200_000), { maxBitrate: 1_200_000, maxFramerate: 20, scaleResolutionDownBy: 1 }, 'tablette en Wi-Fi : pleine qualité');
  await tablette.ref(mamie, appel.id).update({ 'answer.reseau': 'sim' });
  assert.deepStrictEqual(await dernierDebit(julie, 325_000), { maxBitrate: 325_000, maxFramerate: 15, scaleResolutionDownBy: 1.5 }, 'tablette sur SIM : économe');
  // Le forfait est écrit avant les réglages de qualité qui suivent : les changements arrivent dans l'ordre, le téléphone
  // l'a donc reçu quand il applique « Économe ». Écrit juste avant le message du forfait, il arrivait parfois après lui.
  const ficheTab = s.db.doc(`families/${fid}/members/${(await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette').id}`);
  const forfait = (conso) => ficheTab.update({ lastOnline: s.Timestamp.now(), sim: { vuLe: s.Timestamp.now(), dataCycleMo: conso, dataMoisMo: conso, plafondMo: 1000, niveau: 0, cycleDebut: new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }) } });
  await forfait(300); // dès le début du forfait (Tanguy 19/12)
  // Qualité « Économe » choisie par un responsable (Réglages, Tanguy 19/12) : 275 kbit/s envoyés à la tablette sur SIM.
  await s.db.doc(`families/${fid}`).update({ forfaitSim: { visio: { reception: 275, envoi: 120 } } });
  await julie.page.waitForTimeout(1500);
  await tablette.ref(mamie, appel.id).update({ 'answer.reseau': 'wifi' });
  await dernierDebit(julie, 1_200_000);
  await tablette.ref(mamie, appel.id).update({ 'answer.reseau': 'sim' });
  assert.strictEqual((await dernierDebit(julie, 275_000)).maxBitrate, 275_000, 'Économe : 275 kbit/s');

  // ap05 (Tanguy 19/12) : toutes les 10 min d'appel sur SIM, dès le début, un message au milieu qui reste jusqu'à OK. Une « minute » d'appel dure ici 300 ms.
  await julie.page.evaluate(() => { window.__papoteMinuteAppelMs = 300; });
  const bandeauForfait = julie.page.locator('#call-forfait');

  await bandeauForfait.waitFor({ state: 'visible', timeout: 10_000 });
  assert.match(await julie.page.locator('#call-forfait-texte').innerText(), /^Déjà \d+ min d'appel\.\nIl reste environ \d+[\s\S]* ce mois-ci\.$/);
  await julie.page.waitForTimeout(1500);
  assert.ok(await bandeauForfait.isVisible(), 'reste affiché tant qu\'on n\'y touche pas');
  await julie.page.click('#call-forfait button');
  await bandeauForfait.waitFor({ state: 'hidden' });
  await julie.page.evaluate(() => { window.__papoteMinuteAppelMs = 0; });

  // ap12 (Tanguy 19/12) : « Couper le micro » coupe le son envoyé et le note sur l'appel (la tablette l'affiche).
  const micro = julie.page.locator('#call-micro');
  await micro.waitFor({ state: 'visible' });
  await micro.click();
  await julie.page.locator('#call-micro-etat', { hasText: 'Votre micro est coupé' }).waitFor();
  assert.strictEqual(await micro.getAttribute('aria-pressed'), 'true');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().microCoupe === true, 'micro coupé noté');
  await micro.click();
  await julie.page.locator('#call-micro-etat').waitFor({ state: 'hidden' });
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().microCoupe === false, 'micro remis noté');

  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
});

// « Ça sonne… » seulement quand la tablette sonne vraiment (ap23, Tanguy 18/12) : une tablette récente (2.99.142 et
// après) écrit sonneA en se mettant à sonner. Avant ça : « Appel vers Mamie Emma… », sans tonalité. Rien au bout de
// 25 s : l'appel s'arrête, « La tablette … ne répond pas », Réessayer / Fermer.
test('Appel vidéo vers une tablette récente : « Ça sonne » et la tonalité attendent qu\'elle sonne ; sinon « ne répond pas »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  await s.db.doc(`families/${fid}/members/${tab.tabletUid}`).update({ appVersion: '2.99.142' });
  await julie.page.reload(); // la fiche de la tablette relue avec sa version
  await g.attendreVue(julie, 'view-home', 30_000);

  // La tablette sonne au bout de 3 s.
  await ecouterTonalite(julie);
  await lancerAppel(julie);
  await julie.page.locator('#call-status', { hasText: 'Appel vers Mamie Emma…' }).waitFor();
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await julie.page.waitForTimeout(3000);
  assert.strictEqual(await julie.page.evaluate(() => window.__notes440), 0, 'pas de tonalité avant que la tablette sonne');
  assert.doesNotMatch(await julie.page.locator('#call-status').innerText(), /Ça sonne/);
  await s.db.doc(`families/${fid}/calls/${appel.id}`).update({ sonneA: s.FieldValue.serverTimestamp() });
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await julie.page.waitForFunction(() => window.__notes440 >= 1, null, { timeout: 6_000 });
  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await s.db.doc(`families/${fid}/calls/${appel.id}`).get()).data().state === 'ended', 'appel raccroché');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });

  // La tablette ne dit rien (plus de réseau) : au bout de 25 s, l'appel s'arrête et c'est dit calmement.
  await julie.page.evaluate(() => { window.__notes440 = 0; });
  await lancerAppel(julie);
  await julie.page.locator('#call-status', { hasText: 'Appel vers Mamie Emma…' }).waitFor();
  const deuxieme = await g.attendreBase(async () => (await appelsDe(fid, uid)).find((c) => c.id !== appel.id), 'deuxième appel écrit');
  await julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'ne répond pas' }).waitFor({ timeout: 40_000 });
  assert.match(await g.texteFenetre(julie), /La tablette de Mamie Emma ne répond pas\. Elle n'a peut-être plus de réseau\./);
  assert.strictEqual(await julie.page.evaluate(() => window.__notes440), 0, 'aucune tonalité');
  // La fenêtre s'ouvre tout de suite ; l'écriture « ended » part en même temps (sans l'attendre, comme Raccrocher) :
  // on attend qu'elle arrive dans la base au lieu de la lire à l'instant (CI 18/12 : lue encore « ringing »).
  await g.attendreBase(async () => (await s.db.doc(`families/${fid}/calls/${deuxieme.id}`).get()).data().state === 'ended', 'appel arrêté dans la base');
  await g.repondre(julie, 'Fermer');
  await julie.page.locator('#call').waitFor({ state: 'hidden' });
});

test('Appel refusé par la tablette : proposition de laisser un message vidéo ; raccrocher pendant la sonnerie', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;

  await lancerAppel(julie);
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await s.db.doc(`families/${fid}/calls/${appel.id}`).update({ state: 'declined', endedAt: s.FieldValue.serverTimestamp() });
  await julie.page.locator('#call-status', { hasText: 'Ne peut pas répondre pour le moment' }).waitFor();
  assert.match(await g.texteFenetre(julie), /Mamie Emma ne peut pas répondre pour le moment\. Lui laisser un message vidéo/);
  await g.repondre(julie, 'Annuler');
  await g.attendreVue(julie, 'view-home');

  // Raccrocher pendant que ça sonne : l'appel s'arrête aussi chez Mamie.
  await lancerAppel(julie);
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  await ecouterTonalite(julie);
  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await appelsDe(fid, uid)).filter((c) => c.state === 'ended').length === 1, 'appel annulé');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  // Raccroché pendant que ça sonnait : la tonalité s'arrête net (aucune note en 6 s).
  await julie.page.waitForTimeout(6_000);
  assert.strictEqual(await notes440(julie), 0, 'plus de tonalité après Raccrocher');
});

test('Mamie appelle Julie : sonnerie, réponse audio, passage en vidéo, Mamie raccroche', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);

  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#incoming-name').innerText(), 'Mamie Emma');
  // Tablette sur SIM : la vidéo envoyée en passant en vidéo reste économe.
  await tablette.ref(mamie, cid).update({ 'offer.reseau': 'sim' });
  await espionnerDebit(julie);
  await julie.page.click('#incoming-answer');
  const reponse = await tablette.prendreReponse(mamie, cid);
  assert.deepStrictEqual([reponse.uid, reponse.name], [uid, 'Julie']);
  assert.strictEqual(codecsVideo(reponse.sdp)[0], 'VP8', 'la réponse à Mamie met le VP8 en premier');
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  assert.strictEqual(await julie.page.locator('#call-name').innerText(), 'Mamie Emma');
  // Ils se parlent vraiment : Mamie entend Julie, Julie entend Mamie (avant, seul le minuteur était regardé).
  await tablette.mediaVivant(mamie, { image: false });
  await g.voitEtEntend(julie, { idSon: 'call-audio' });

  // « Passer en vidéo » : la caméra s'allume, la tablette est prévenue.
  await julie.page.click('#call-video');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  await julie.page.waitForFunction(() => document.getElementById('call-local').srcObject);
  // L'image de Julie arrive vraiment chez Mamie, en VP8 (avant, seul le signal « vidéo » était regardé).
  const vu = await tablette.mediaVivant(mamie);
  if (!banc.nonCouvert('webkit', 'codec vidéo reçu pendant un appel : l\'encodeur VP8 du WebKit de Linux (GStreamer, absent des iPhone) lâche quand l\'image change de taille, et le moteur passe seul au VP9 ou au H264 ; l\'ordre des codecs proposé par l\'appli (VP8 en premier) reste vérifié ici, le codec reçu l\'est dans Chromium')) assert.match(vu.codec, /vp8/i, 'passage en vidéo : VP8');
  assert.deepStrictEqual(await dernierDebit(julie, 325_000), { maxBitrate: 325_000, maxFramerate: 15, scaleResolutionDownBy: 1.5 }, 'tablette sur SIM : vidéo économe');

  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call-status', { hasText: 'Appel terminé' }).waitFor();
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Mamie appelle toute la famille : Paul répond, la sonnerie s\'arrête chez Julie, tablette occupée', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const mamie = await tablette.ouvrir(fid, tab);

  const cid = await tablette.appeler(mamie);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await paul.page.locator('#incoming').waitFor({ state: 'visible' });
  await paul.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  // Pendant l'appel, Julie voit que la tablette est occupée.
  // Estompée, toujours touchable (un mot calme dit pourquoi, tablette-occupee.test.js ; vrai essai du 05/12).
  await julie.page.locator('#tile-call.tile-occupee', { hasText: 'Déjà en appel' }).waitFor();
  assert.strictEqual(await julie.page.locator('#tile-call').isDisabled(), false, 'toujours touchable');

  await paul.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().state === 'ended', 'appel terminé');
  await julie.page.locator('#tile-call:not(.tile-occupee)').waitFor();
  assert.ok(await julie.page.locator('#tile-call .tile-note').isHidden());
  await mamie.arreterRelais();
});

// « Je réponds » (ap22, 18/12) : décrocher prend quelques secondes ; pendant ce temps, les autres écrans se taisent
// déjà. Si la réponse n'aboutit pas, la marque vieillit (20 s) et ça sonne de nouveau tant que la tablette sonne.
test('Mamie appelle toute la famille : un proche touche « Répondre », les autres écrans se taisent aussitôt, puis resonnent si rien ne suit', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const uidPaul = await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  const mamie = await tablette.ouvrir(fid, tab);

  // Réponse de Paul : Julie se tait.
  const cid = await tablette.appeler(mamie);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await paul.page.locator('#incoming').waitFor({ state: 'visible' });
  await paul.page.click('#incoming-answer');
  // La marque part au toucher ; si la réponse est déjà prise (tablette rapide), la règle la refuse : sans gravité.
  await g.attendreBase(async () => { const d = (await tablette.ref(mamie, cid).get()).data(); return d.priseEnCours?.uid === uidPaul || d.state === 'accepted'; }, 'je réponds, ou déjà pris');
  await julie.page.locator('#incoming').waitFor({ state: 'hidden', timeout: 5_000 });
  await tablette.prendreReponse(mamie, cid);
  await paul.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().state === 'ended', 'appel terminé');
  await mamie.arreterRelais();

  // Marque posée, réponse jamais venue (micro non autorisé, réseau) : Julie se tait, puis ça resonne chez elle.
  const cid2 = await tablette.appeler(mamie);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await s.db.doc(`families/${fid}/calls/${cid2}`).update({ priseEnCours: { uid: uidPaul, a: s.FieldValue.serverTimestamp() } });
  await julie.page.locator('#incoming').waitFor({ state: 'hidden', timeout: 8_000 });
  await julie.page.locator('#incoming').waitFor({ state: 'visible', timeout: 30_000 });
  await mamie.arreterRelais();
});

test('Mamie au téléphone par la carte SIM : « Appel vidéo » grisé « Déjà en appel », puis de nouveau libre', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)', { hasText: 'Appel vidéo' }).waitFor();
  const fiche = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  const ref = s.db.doc(`families/${fid}/members/${fiche.id}`);
  // Ce que la tablette écrit quand un appel par la carte SIM commence (appels.js de la tablette).
  await ref.update({ callable: { occupe: true, depuis: s.Timestamp.now() } });
  await julie.page.locator('#tile-call.tile-occupee', { hasText: 'Déjà en appel' }).waitFor();
  assert.strictEqual(await julie.page.locator('#tile-call').isDisabled(), false, 'toujours touchable');
  await ref.update({ callable: true });
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)', { hasText: 'Appel vidéo' }).waitFor();
  // Tablette éteinte en plein appel, jamais revenue le dire : au bout de 2 h le bouton n'est plus retenu.
  await ref.update({ callable: { occupe: true, depuis: s.Timestamp.fromMillis(Date.now() - 3 * 3600_000) } });
  await ref.update({ lastActive: s.Timestamp.now() });
  await julie.page.waitForTimeout(1500);
  assert.strictEqual(await julie.page.locator('#tile-call.tile-occupee').count(), 0);
});

test('Refuser l\'appel de Mamie : il s\'arrête pour la tablette', async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie);
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-decline');
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().state === 'declined', 'appel refusé');
  await mamie.arreterRelais();
});

test('Appel vidéo : si le téléphone ne sait pas redresser l\'image, la caméra brute part au bout de 4 s (jamais d\'écran sans image)', async () => {
  const leo = await banc.telephone('Léo');
  const { fid, tab } = await g.familleInstallee(leo, { email: 'leo@exemple.fr', prenom: 'Léo' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'leo@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  // Comme l'iPhone de l'essai du 02/12 : le dessin redressé ne produit aucune image.
  await leo.page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = function () {}; });
  await lancerAppel(leo);
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await leo.page.locator('#call-status').waitFor({ state: 'hidden' });
  const recu = await tablette.imagesRecues(mamie, 10, 20_000);
  assert.ok(recu.images >= 10, `la caméra brute arrive à la tablette (${JSON.stringify(recu)})`);
  await leo.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await leo.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
});

test('Passer en vidéo pendant un appel de Mamie : si le téléphone ne sait pas redresser l\'image, la caméra brute part au bout de 4 s', async () => {
  const leo = await banc.telephone('Léo');
  const { fid, tab } = await g.familleInstallee(leo, { email: 'leo@exemple.fr', prenom: 'Léo' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'leo@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await leo.page.locator('#incoming').waitFor({ state: 'visible' });
  await leo.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await leo.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  // Comme l'iPhone de l'essai du 02/12 : le dessin redressé ne produit aucune image.
  await leo.page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = function () {}; });
  await leo.page.click('#call-video');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  const recu = await tablette.imagesRecues(mamie, 10, 20_000);
  assert.ok(recu.images >= 10, `la caméra brute arrive à la tablette (${JSON.stringify(recu)})`);
  await tablette.raccrocher(mamie, cid);
  await leo.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
});

test('Appel vidéo, appli passée derrière puis revenue (iPhone) : caméra et micro rallumés, Mamie revoit et réentend', { skip: banc.nonCouvert('webkit', 'caméra et micro coupés puis rouverts : le WebKit de Playwright (Linux, fausse caméra) plante ou coupe lui-même la capture à ce moment, une fois sur deux ; joué dans Chromium seulement, et à refaire sur un vrai iPhone (essais du vendredi, partie A)') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await noterCaptures(julie);
  await lancerAppel(julie);
  const [appel] = await g.attendreBase(async () => { const l = await appelsDe(fid, uid); return l.length && l; }, 'appel écrit');
  await tablette.decrocher(mamie, appel.id);
  await julie.page.locator('#call-status').waitFor({ state: 'hidden' });
  await tablette.mediaVivant(mamie);

  assert.strictEqual(await arrierePlanPuisRetour(julie), 2, 'caméra et micro coupés par le téléphone');
  await julie.page.waitForFunction(() => window.__capturees.filter((t) => t.readyState === 'live').length === 2, null, { timeout: 10_000 })
    .catch(() => assert.fail('caméra et micro pas rallumés au retour'));
  await tablette.mediaVivant(mamie);
  assert.ok(await julie.page.locator('#call').isVisible(), 'l\'appel continue');

  await julie.page.click('#call-hangup');
  await g.attendreBase(async () => (await tablette.ref(mamie, appel.id).get()).data().state === 'ended', 'appel terminé');
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  assert.strictEqual(await julie.page.evaluate(() => window.__capturees.filter((t) => t.readyState === 'live').length), 0, 'caméra et micro éteints après l\'appel');
  await mamie.arreterRelais();
});

test('Appel de Mamie passé en vidéo, appli passée derrière puis revenue (iPhone) : micro et caméra rallumés', { skip: banc.nonCouvert('webkit', 'caméra et micro coupés puis rouverts : le WebKit de Playwright (Linux, fausse caméra) plante ou coupe lui-même la capture à ce moment, une fois sur deux ; joué dans Chromium seulement, et à refaire sur un vrai iPhone (essais du vendredi, partie A)') }, async () => {
  const julie = await banc.telephone('Julie');
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await noterCaptures(julie);
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.click('#incoming-answer');
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await tablette.mediaVivant(mamie, { image: false });

  // Appel audio : le micro coupé par le téléphone est rallumé au retour.
  assert.strictEqual(await arrierePlanPuisRetour(julie), 1, 'micro coupé par le téléphone');
  await tablette.mediaVivant(mamie, { image: false });

  // Passé en vidéo : caméra et micro coupés, puis rallumés.
  await julie.page.click('#call-video');
  await g.attendreBase(async () => (await tablette.ref(mamie, cid).get()).data().answer.video === true, 'vidéo signalée');
  await tablette.mediaVivant(mamie);
  assert.strictEqual(await arrierePlanPuisRetour(julie), 2, 'caméra et micro coupés par le téléphone');
  await tablette.mediaVivant(mamie);

  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await julie.page.waitForFunction(() => window.__capturees.filter((t) => t.readyState === 'live').length === 0, null, { timeout: 5_000 })
    .catch(() => assert.fail('caméra ou micro encore allumés après l\'appel'));
});
