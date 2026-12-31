// Essais des appels de la tablette (appels.js) sur un Firebase imité (faux-firebase.js) :
// sonnerie, décrocher, raccrocher, appelant disparu, deuxième appel, pause, appel de Mamie, test du son.
// Lancement : node --test android/tests/
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot } = require('./banc');

const FAMILLE = {
  firebase: true,
  code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};
const MOI = 'appels-tablette-appels-essai';

async function tablette(heure) {
  const b = await ouvrir(heure || '2026-10-26T10:00:00', FAMILLE);
  await b.android('onPosts', lot([]));
  await b.avancer(3000); // le compte des appels entre dans la famille
  assert.ok(await b.lire(`families/F1/members/${MOI}`), 'compte des appels dans la famille');
  return b;
}

// Offre WebRTC d'un « téléphone » (créée dans la page, pour qu'elle soit lisible par la tablette).
const offre = (b) => b.page.evaluate(async () => {
  const pc = new RTCPeerConnection();
  pc.addTransceiver('audio');
  pc.addTransceiver('video');
  const o = await pc.createOffer();
  await pc.setLocalDescription(o);
  window.__telephone = pc;
  return { type: o.type, sdp: o.sdp };
});

async function appelEntrant(b, id, champs = {}) {
  const o = champs.offer === undefined ? await offre(b) : champs.offer;
  await b.ecrire(`families/F1/calls/${id}`, {
    callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer: o, answer: null,
    createdAt: { __serverTimestamp: true }, endedAt: null, ...champs, ...(champs.offer === undefined ? { offer: o } : {}),
  });
  await b.avancer(500);
}

// Parcours de Mamie (11/11) : à la fin de l'installation, la page des appels attendait son réessai de la minute
// pour rejoindre la famille ; la première photo mettait jusqu'à 2 minutes, un appel immédiat ne sonnait pas.
test('fin de l\'installation : la page des appels rejoint la famille tout de suite, pas une minute plus tard', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, code: '' });
  try {
    await b.android('onStatus', { state: 'welcome', step: 'pair', name: 'Tablette', code: 'K7J7Q45B', expires: Date.now() + 900000 });
    await b.avancer(3000);
    assert.ok(!(await b.lire(`families/F1/members/${MOI}`)), 'pas encore reliée : pas dans la famille');
    assert.deepStrictEqual((await b.appels('realtime')).map((a) => a.args[0]), [], 'aucune écoute avant la famille');
    // L'app Android vient de relier la tablette (code reçu), et le dit à la page.
    await b.page.evaluate(() => { window.__etat.code = 'ABCD2345'; });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(3000);
    assert.ok(await b.lire(`families/F1/members/${MOI}`), 'dans la famille 3 s après, sans attendre la minute');
    assert.deepStrictEqual((await b.appels('realtime')).map((a) => a.args[0]), [true], 'écoute en direct ouverte, une seule fois');
    // Un appel passé aussitôt sonne.
    await appelEntrant(b, 'c0');
    assert.ok(await b.visible('#call-ring'), 'un appel juste après l\'installation sonne');
    // « ok » répété (chaque tour de l'app) : rien n'est relancé.
    await b.android('onStatus', { state: 'ok' });
    await b.android('onStatus', { state: 'offline' });
    await b.android('onStatus', { state: 'ok' });
    await b.avancer(70000);
    assert.deepStrictEqual((await b.appels('realtime')).map((a) => a.args[0]), [true], 'pas de deuxième écoute');
  } finally { await b.fermer(); }
});

test('appel entrant : ça sonne, « Décrocher » répond, la famille raccroche', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c1');
    assert.ok(await b.visible('#call-ring'), 'écran de sonnerie');
    assert.strictEqual(await b.texte('#ring-name'), 'Julie');
    assert.deepStrictEqual((await b.appels('ring')).map((a) => a.args[0]), [true]);
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    const appel = await b.lire('families/F1/calls/c1');
    assert.strictEqual(appel.state, 'accepted');
    assert.ok(appel.answer && appel.answer.sdp, 'réponse WebRTC écrite');
    assert.ok(await b.visible('#call-view'));
    assert.deepStrictEqual((await b.appels('inCall')).map((a) => a.args[0]), [true]);
    await b.ecrire('families/F1/calls/c1', { ...appel, state: 'ended' });
    await b.patienter(3000);
    assert.ok(!(await b.visible('#call-view')), 'fin de l\'appel');
    assert.deepStrictEqual((await b.appels('inCall')).map((a) => a.args[0]), [true, false]);
  } finally { await b.fermer(); }
});

// Le proche reçoit un coup de téléphone ou verrouille son écran : son image s'arrête, la liaison tient (04/12).
const images = (b, n) => b.page.evaluate((v) => {
  window.__images = v;
  RTCPeerConnection.prototype.getStats = async () => new Map([['v', { type: 'inbound-rtp', kind: 'video', framesDecoded: window.__images }]]);
}, n);
// Le banc n'a pas de vrai téléphone en face : la liaison de la tablette est dite « bonne » (sinon elle raccroche
// d'elle-même au bout de 12 s, « La connexion a été perdue. », et ce n'est pas ce qu'on regarde ici).
const liaisonBonne = (b) => b.page.evaluate(() => {
  ['iceConnectionState', 'connectionState'].forEach((p) => Object.defineProperty(RTCPeerConnection.prototype, p, { get: () => 'connected' }));
  const creer = RTCPeerConnection.prototype.createAnswer;
  RTCPeerConnection.prototype.createAnswer = function reponse(...a) { window.__pcTablette = this; return creer.apply(this, a); };
});
async function enAppel(b, id) {
  await appelEntrant(b, id);
  await liaisonBonne(b);
  await b.toucher('#ring-answer');
  await b.patienter(3000);
  assert.strictEqual((await b.lire(`families/F1/calls/${id}`)).state, 'accepted');
  await b.page.evaluate(() => window.__pcTablette.dispatchEvent(new Event('iceconnectionstatechange')));
  await images(b, 10);
  await b.avancer(2000);
  await b.page.evaluate(() => { document.getElementById('call-wait').hidden = true; }); // l'image du proche est à l'écran
}

// Tanguy, 11/12, essai réel : appel vidéo lancé par un proche, la tablette décroche, et Mamie n'avait AUCUN bouton
// (« c'est la famille qui raccroche », ancien choix). Mamie doit pouvoir raccrocher.
test('appel vidéo d\'un proche : pas de « Raccrocher » pendant la sonnerie, puis toujours là une fois l\'appel établi', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c1');
    assert.ok(await b.visible('#ring-answer'), 'écran « Décrocher »');
    assert.ok(!(await b.visible('#call-out-hangup')), 'pas de « Raccrocher » pendant la sonnerie');
    await liaisonBonne(b);
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    await b.page.evaluate(() => window.__pcTablette.dispatchEvent(new Event('iceconnectionstatechange')));
    await images(b, 10);
    await b.avancer(2000);
    await b.page.evaluate(() => { document.getElementById('call-wait').hidden = true; }); // l'image du proche est à l'écran
    assert.ok(await b.visible('#call-out-hangup'), '« Raccrocher » à l\'écran dès l\'appel établi');
    assert.strictEqual((await b.texte('#call-out-hangup')).trim(), 'Raccrocher');
    // Toujours visible, jamais estompé : 5 minutes d'appel, l'image avance, le bouton est encore là, entier et au-dessus de l'image.
    for (let i = 0; i < 300; i += 1) { await images(b, 11 + i); await b.avancer(1000); }
    assert.ok(await b.visible('#call-out-hangup'), 'encore là après 5 minutes');
    const vu = await b.page.evaluate(() => {
      const e = document.getElementById('call-out-hangup');
      const r = e.getBoundingClientRect();
      const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { opacite: getComputedStyle(e).opacity, dessus: !!dessus && (dessus === e || e.contains(dessus)), bas: r.bottom, haut: r.top, gauche: r.left, droite: r.right, h: window.innerHeight, l: window.innerWidth };
    });
    assert.strictEqual(vu.opacite, '1', 'pas estompé');
    assert.ok(vu.dessus, 'rien par-dessus : le premier appui le touche');
    assert.ok(vu.haut > vu.h / 2 && vu.bas <= vu.h && vu.gauche >= 0 && vu.droite <= vu.l, 'en bas de l\'écran, entier');
    assert.ok(Math.abs((vu.gauche + vu.droite) / 2 - vu.l / 2) < 2, 'au centre');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted', 'l\'appel continue');
  } finally { await b.fermer(); }
});

// Photo de la tablette (Tanguy, 11/12) : le combiné était plus haut que le mot dans les boutons d'appel.
// Écart entre le milieu du dessin du combiné (le tracé, pas sa boîte) et le milieu des capitales du mot, en pixels.
const ecartCombine = (b, sel) => b.page.evaluate(async (q) => {
  await document.fonts.ready;
  const btn = document.querySelector(q);
  const svg = btn.querySelector('svg'), trace = svg.querySelector('path'), mot = btn.querySelector('span');
  const r = svg.getBoundingClientRect();
  let haut = Infinity, bas = -Infinity;
  const L = trace.getTotalLength();
  for (let i = 0; i <= 1000; i += 1) {
    const y = r.top + trace.getPointAtLength(L * i / 1000).y / 24 * r.height;
    haut = Math.min(haut, y); bas = Math.max(bas, y);
  }
  const cale = document.createElement('i');
  cale.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
  mot.appendChild(cale);
  const base = cale.getBoundingClientRect().bottom;
  cale.remove();
  const st = getComputedStyle(mot);
  const x = document.createElement('canvas').getContext('2d');
  x.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
  return (haut + bas) / 2 - (base - x.measureText('H').actualBoundingBoxAscent / 2);
}, sel);

test('« Décrocher » et « Raccrocher » d\'un appel vidéo : le combiné est à la hauteur du mot', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c1');
    const decrocher = await ecartCombine(b, '#ring-answer');
    assert.ok(Math.abs(decrocher) <= 1, `« Décrocher » : combiné à ${decrocher.toFixed(1)} px du milieu du mot (avant : 4 px trop haut)`);
    await liaisonBonne(b);
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    await b.page.evaluate(() => window.__pcTablette.dispatchEvent(new Event('iceconnectionstatechange')));
    await b.avancer(1000);
    assert.ok(await b.visible('#call-out-hangup'));
    const raccrocher = await ecartCombine(b, '#call-out-hangup');
    assert.ok(Math.abs(raccrocher) <= 1, `« Raccrocher » : combiné à ${raccrocher.toFixed(1)} px du milieu du mot (avant : 5,4 px trop haut)`);
  } finally { await b.fermer(); }
});

test('appel vidéo d\'un proche : Mamie touche « Raccrocher », l\'appel finit et l\'app du proche l\'apprend', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    for (let i = 11; i < 14; i += 1) { await images(b, i); await b.avancer(1000); }
    assert.ok(!(await b.visible('#call-wait')), 'image du proche à l\'écran, appel normal');
    await b.toucher('#call-out-hangup'); // un seul appui
    await b.patienter(500);
    const appel = await b.lire('families/F1/calls/c1');
    assert.strictEqual(appel.state, 'ended', 'l\'appel est marqué terminé : l\'app du proche raccroche');
    assert.ok(appel.endedAt, 'avec l\'heure de fin');
    assert.strictEqual(await b.texte('#call-status'), 'Appel terminé');
    assert.ok(!(await b.visible('#call-out-hangup')), 'plus de bouton après la fin');
    await b.avancer(3000);
    assert.ok(!(await b.visible('#call-view')), 'retour à l\'accueil');
    assert.ok(!(await b.visible('#call-out-hangup')));
    assert.deepStrictEqual((await b.appels('inCall')).map((a) => a.args[0]), [true, false], 'caméra et micro rendus');
  } finally { await b.fermer(); }
});

test('appel vidéo d\'un proche : le proche raccroche, le bouton « Raccrocher » s\'en va avec l\'appel', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    assert.ok(await b.visible('#call-out-hangup'));
    await b.ecrire('families/F1/calls/c1', { ...(await b.lire('families/F1/calls/c1')), state: 'ended' });
    await b.patienter(500);
    assert.ok(!(await b.visible('#call-out-hangup')), 'plus de bouton pendant « Appel terminé »');
    await b.avancer(3000);
    assert.ok(!(await b.visible('#call-view')));
    // L'appel suivant sonne sans bouton « Raccrocher » resté de l'appel d'avant.
    await appelEntrant(b, 'c2');
    assert.ok(await b.visible('#ring-answer'));
    assert.ok(!(await b.visible('#call-out-hangup')), 'sonnerie suivante : pas de « Raccrocher »');
  } finally { await b.fermer(); }
});

test('image du proche arrêtée, liaison bonne : « Momentanément indisponible » et « Raccrocher » ; l\'image revient, le message s\'efface, le bouton reste', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    assert.ok(await b.visible('#call-out-hangup'), '« Raccrocher » là pendant tout l\'appel (11/12 ; avant : seulement sans image)');
    for (let i = 11; i < 14; i += 1) { await images(b, i); await b.avancer(1000); }
    assert.ok(!(await b.visible('#call-wait')), 'image qui avance : rien à l\'écran');
    await b.avancer(6000);
    assert.ok(!(await b.visible('#call-wait')), '6 s sans image : encore rien (09/12 : à 4 s, le message passait 2 s dans un appel normal au réseau moyen)');
    await b.avancer(4000);
    assert.ok(await b.visible('#call-wait'), 'écran d\'attente par-dessus l\'image figée');
    assert.strictEqual(await b.texte('#call-wait-name'), 'Julie');
    assert.strictEqual(await b.texte('#call-status'), 'Momentanément indisponible');
    assert.ok(await b.visible('#call-out-hangup'), '« Raccrocher » proposé');
    await images(b, 20);
    await b.avancer(2000);
    assert.ok(!(await b.visible('#call-wait')), 'image revenue : l\'attente s\'efface');
    assert.ok(await b.visible('#call-out-hangup'), 'le bouton reste : Mamie peut toujours raccrocher');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted', 'l\'appel continue');
  } finally { await b.fermer(); }
});

test('image du proche arrêtée : Mamie touche « Raccrocher », l\'appel finit pour tout le monde', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    await b.avancer(6000);
    await b.toucher('#call-out-hangup');
    await b.patienter(500);
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'ended');
    assert.strictEqual(await b.texte('#call-status'), 'Appel terminé');
    assert.ok(!(await b.visible('#call-out-hangup')), 'plus de bouton pendant « Appel terminé »');
    await b.avancer(3000);
    assert.ok(!(await b.visible('#call-view')), 'retour à l\'accueil');
    assert.deepStrictEqual((await b.appels('inCall')).map((a) => a.args[0]), [true, false]);
  } finally { await b.fermer(); }
});

test('image du proche arrêtée et proche jamais revenu : au bout de 3 min la tablette raccroche toute seule', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    await b.avancer(170_000);
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted', 'pas avant 3 min');
    assert.ok(await b.visible('#call-view'));
    await b.avancer(15_000);
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'ended');
    assert.ok(!(await b.visible('#call-view')), 'retour à l\'accueil');
  } finally { await b.fermer(); }
});

// Appel figé (09/12) : la liaison se dit bonne mais plus rien n'arrive du proche, ni son ni image.
// flux : son et image arrivent (octets et images suivent l'horloge) ; sinon tout est figé.
const flux = (b, oui) => b.page.evaluate((v) => {
  window.__flux = v;
  window.__fige = window.__fige || { o: 0, i: 10 };
  RTCPeerConnection.prototype.getStats = async () => {
    if (window.__flux) window.__fige = { o: Date.now(), i: Math.floor(Date.now() / 100) };
    return new Map([
      ['a', { type: 'inbound-rtp', kind: 'audio', bytesReceived: window.__fige.o }],
      ['v', { type: 'inbound-rtp', kind: 'video', bytesReceived: window.__fige.o, framesDecoded: window.__fige.i }],
    ]);
  };
}, oui);

test('appel qui marche 20 min sans que personne ne touche l\'écran : jamais coupé', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    await flux(b, true);
    await b.avancer(20 * 60000);
    assert.ok(await b.visible('#call-view'), 'toujours en appel');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted');
  } finally { await b.fermer(); }
});

test('appel figé, liaison dite bonne mais plus rien ne arrive (ni son ni image) : la tablette raccroche au bout de 2 min', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    await flux(b, true);
    await b.avancer(60000);
    await flux(b, false);
    await b.avancer(100000);
    assert.ok(await b.visible('#call-view'), '1 min 40 : pas encore');
    await b.avancer(35000);
    await b.patienter(1500);
    assert.ok(!(await b.visible('#call-view')), 'appel fermé');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'ended');
    assert.ok(await b.visible('#view-home'));
  } finally { await b.fermer(); }
});

test('image arrêtée mais le son arrive encore : pas raccroché à 2 min (c\'est la règle des 3 min sans image qui joue)', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    await b.page.evaluate(() => {
      RTCPeerConnection.prototype.getStats = async () => new Map([
        ['a', { type: 'inbound-rtp', kind: 'audio', bytesReceived: Date.now() }],
        ['v', { type: 'inbound-rtp', kind: 'video', bytesReceived: 5, framesDecoded: 10 }],
      ]);
    });
    await b.avancer(150000);
    assert.ok(await b.visible('#call-view'), '2 min 30 : toujours en appel');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted');
  } finally { await b.fermer(); }
});

// 09/12 au soir (Tanguy, en plein appel sur un réseau qui cafouille) : des données d'image arrivent encore du proche
// mais aucune image entière ne sort. Ce n'est pas lui qui est parti : rien à l'écran avant 20 s.
test('réseau qui perd des morceaux (des données arrivent, pas d\'image) : pas de « Momentanément indisponible » avant 20 s', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    await b.page.evaluate(() => {
      window.__octets = 1000;
      RTCPeerConnection.prototype.getStats = async () => {
        window.__octets += 5000;
        return new Map([['v', { type: 'inbound-rtp', kind: 'video', framesDecoded: window.__images, bytesReceived: window.__octets }]]);
      };
    });
    await b.avancer(14000);
    assert.ok(!(await b.visible('#call-wait')), '14 s sans image mais des données arrivent : rien à l\'écran');
    await b.avancer(9000);
    assert.strictEqual(await b.texte('#call-status'), 'Momentanément indisponible', 'au-delà de 20 s, on le dit quand même');
    await images(b, 30);
    await b.avancer(2000);
    assert.ok(!(await b.visible('#call-wait')), 'image revenue : l\'attente s\'efface');
  } finally { await b.fermer(); }
});

// Réseau qui faiblit : l'image perd de la netteté plutôt que de se figer, et le son passe avant l'image.
test('réglages d\'envoi : fluidité avant netteté, son prioritaire', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => {
      window.__envoi = {};
      const vrai = RTCRtpSender.prototype.setParameters;
      RTCRtpSender.prototype.setParameters = function noter(p) {
        const e = (p.encodings && p.encodings[0]) || {};
        if (this.track) window.__envoi[this.track.kind] = { preference: p.degradationPreference, priorite: e.priority, indice: this.track.contentHint };
        return vrai.apply(this, arguments);
      };
    });
    await enAppel(b, 'c1');
    const envoi = await b.page.evaluate(() => window.__envoi);
    assert.strictEqual(envoi.video && envoi.video.preference, 'maintain-framerate', JSON.stringify(envoi));
    assert.strictEqual(envoi.video.indice, 'motion');
    assert.strictEqual(envoi.audio && envoi.audio.priorite, 'high', JSON.stringify(envoi));
  } finally { await b.fermer(); }
});

test('appel sans image depuis le début : jamais « Momentanément indisponible »', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c1');
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    await images(b, 0);
    await b.avancer(200_000);
    assert.notStrictEqual(await b.texte('#call-status'), 'Momentanément indisponible');
    assert.ok(!(await b.visible('#call-out-hangup')));
  } finally { await b.fermer(); }
});

// Mamie au téléphone par la carte SIM : la fiche de la tablette le dit, l'app famille grise « Appel vidéo » (04/12).
test('au téléphone par la carte SIM : « callable.occupe » écrit sur la fiche de la tablette, effacé à la fin', async () => {
  const b = await tablette();
  try {
    await b.avancer(3000);
    assert.strictEqual((await b.lire(`families/F1/members/${MOI}`)).callable, undefined, 'rien d\'écrit sans appel');
    await b.page.evaluate(() => { window.__gsm = true; const vrai = window.Papote.gsmEnCours; window.Papote.gsmEnCours = () => window.__gsm || vrai(); });
    await b.avancer(2500);
    const fiche = await b.lire(`families/F1/members/${MOI}`);
    assert.ok(fiche.callable && fiche.callable.occupe === true && fiche.callable.depuis, JSON.stringify(fiche.callable));
    await b.page.evaluate(() => { window.__gsm = false; });
    await b.avancer(2500);
    assert.strictEqual((await b.lire(`families/F1/members/${MOI}`)).callable, true);
  } finally { await b.fermer(); }
});

// Essai du 02/12 sur un vrai iPhone : il propose le H264 en premier, que la puce de la tablette décode mal (image
// noire ou en retard). La tablette répond donc en VP8 d'abord (appels.js, vp8EnPremier). Aucun essai ne le
// vérifiait : le correctif était parti sans. Ici, le « téléphone » propose un autre codec que le VP8 en premier
// (le H264 s'il existe dans ce navigateur, sinon le VP9) : la réponse de la tablette doit quand même commencer par le VP8.
const offreAutreCodecDAbord = (b) => b.page.evaluate(async () => {
  const pc = new RTCPeerConnection();
  pc.addTransceiver('audio');
  const video = pc.addTransceiver('video');
  const codecs = RTCRtpReceiver.getCapabilities('video').codecs;
  const autre = ['h264', 'vp9'].map((n) => codecs.filter((c) => c.mimeType.toLowerCase() === `video/${n}`)).find((l) => l.length);
  video.setCodecPreferences([...autre, ...codecs.filter((c) => !autre.includes(c))]);
  const o = await pc.createOffer();
  await pc.setLocalDescription(o);
  window.__telephone = pc;
  return { type: o.type, sdp: o.sdp };
});
// Nom du premier codec de la ligne vidéo d'une description (m=video … <numéro> …, puis a=rtpmap:<numéro> NOM/90000).
const premierCodecVideo = (sdp) => {
  const numero = /^m=video \d+ [A-Z/]+ (\d+)/m.exec(sdp)[1];
  return new RegExp(`^a=rtpmap:${numero} ([^/]+)/`, 'm').exec(sdp)[1].toUpperCase();
};

test('le téléphone propose un autre codec en premier (iPhone : H264) : la tablette répond en VP8 d\'abord', async () => {
  const b = await tablette();
  try {
    const o = await offreAutreCodecDAbord(b);
    assert.notStrictEqual(premierCodecVideo(o.sdp), 'VP8', 'l\'offre du téléphone ne commence pas par le VP8');
    await appelEntrant(b, 'c-codec', { offer: o });
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    const appel = await b.lire('families/F1/calls/c-codec');
    assert.strictEqual(appel.state, 'accepted');
    assert.strictEqual(premierCodecVideo(appel.answer.sdp), 'VP8', 'la tablette répond en VP8 d\'abord');
  } finally { await b.fermer(); }
});

test('appelant disparu pendant la sonnerie : elle s\'arrête au bout d\'une minute', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c2');
    assert.ok(await b.visible('#call-ring'));
    await b.avancer(50000);
    assert.ok(await b.visible('#call-ring'), 'sonne encore à 50 s');
    await b.avancer(12000);
    assert.ok(!(await b.visible('#call-ring')), 'plus de sonnerie après 1 min');
    assert.deepStrictEqual((await b.appels('ring')).map((a) => a.args[0]), [true, false]);
    assert.strictEqual((await b.lire('families/F1/calls/c2')).state, 'missed');
  } finally { await b.fermer(); }
});

// Revue du 03/12 : tablette réglée à la main avec 5 minutes d'avance (heure auto coupée). L'heure d'un appel est
// celle du serveur ; comparée à l'heure de la tablette, l'appel paraissait vieux de 5 min : il ne sonnait jamais.
// L'écart vient d'Android (Horloge.java, ecartHeure). Et sans écart connu (aucun serveur encore entendu) : comme avant.
for (const [avance, sonne] of [[5 * 60_000, true], [-3 * 60_000, true]]) {
  test(`tablette ${avance > 0 ? 'en avance' : 'en retard'} de ${Math.abs(avance) / 60_000} min : l'appel sonne quand même, et toute sa minute`, async () => {
    const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, ecartHeure: -avance });
    try {
      await b.android('onPosts', lot([]));
      await b.avancer(3000);
      const o = await offre(b);
      const heureTablette = await b.page.evaluate(() => Date.now());
      await b.ecrire('families/F1/calls/h1', {
        callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer: o, answer: null,
        createdAt: { __ms: heureTablette - avance }, endedAt: null,
      });
      await b.avancer(500);
      assert.strictEqual(await b.visible('#call-ring'), sonne, 'ça sonne chez Mamie');
      await b.avancer(45000);
      assert.ok(await b.visible('#call-ring'), 'sonne encore à 45 s');
      await b.avancer(20000);
      assert.ok(!(await b.visible('#call-ring')), 'plus de sonnerie après 1 min');
      assert.strictEqual((await b.lire('families/F1/calls/h1')).state, 'missed');
    } finally { await b.fermer(); }
  });
}

test('tablette en avance de 5 min mais aucun serveur encore entendu : l\'appel du moment sonne comme avant', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'h2');
    assert.ok(await b.visible('#call-ring'));
  } finally { await b.fermer(); }
});

test('l\'appelant raccroche avant la réponse : la sonnerie s\'arrête tout de suite', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c3');
    const appel = await b.lire('families/F1/calls/c3');
    await b.ecrire('families/F1/calls/c3', { ...appel, state: 'missed' });
    await b.avancer(500);
    assert.ok(!(await b.visible('#call-ring')));
  } finally { await b.fermer(); }
});

// Parcours de Mamie (A49, 16/11) : Julie raccroche au moment où Mamie décroche. Son « ended » arrivait avant la
// réponse de la tablette, qui l'écrasait par « accepted » : l'appel restait ouvert dans la base, et l'écran d'appel
// de Mamie (caméra et micro allumés) ne se refermait plus.
test('la famille raccroche pendant que Mamie décroche : l\'appel reste terminé, l\'écran d\'appel se referme', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c9');
    // Julie raccroche juste après le toucher de Mamie, pendant que la tablette prépare sa réponse WebRTC.
    await b.page.evaluate(() => {
      const createAnswer = RTCPeerConnection.prototype.createAnswer;
      RTCPeerConnection.prototype.createAnswer = async function (...a) {
        const r = await createAnswer.apply(this, a);
        const c = 'families/F1/calls/c9';
        window.__fs.ecrire(c, { ...window.__fs.lire(c), state: 'ended', endedAt: { __serverTimestamp: true } });
        return r;
      };
    });
    await b.toucher('#ring-answer');
    await b.patienter(4000);
    const appel = await b.lire('families/F1/calls/c9');
    assert.strictEqual(appel.state, 'ended', 'l\'appel raccroché par Julie n\'est pas rouvert par la tablette');
    assert.ok(!appel.answer, 'pas de réponse écrite sur un appel terminé');
    assert.ok(!(await b.visible('#call-view')), 'écran d\'appel refermé');
    assert.deepStrictEqual((await b.appels('inCall')).map((a) => a.args[0]), [true, false], 'mode appel quitté');
    assert.strictEqual(await b.page.evaluate(() => { const v = document.getElementById('call-local'); return !!(v.srcObject && v.srcObject.getTracks().some((t) => t.readyState === 'live')); }), false, 'caméra éteinte');
  } finally { await b.fermer(); }
});

test('réponse impossible (offre illisible) : pas d\'écran bloqué sur « Connexion… »', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c4', { offer: { type: 'offer', sdp: 'pas une offre' } });
    await b.toucher('#ring-answer');
    await b.patienter(5000);
    assert.ok(!(await b.visible('#call-view')), 'écran d\'appel refermé');
    assert.deepStrictEqual((await b.appels('inCall')).map((a) => a.args[0]), [true, false], 'mode appel quitté');
    assert.strictEqual((await b.lire('families/F1/calls/c4')).state, 'ended');
  } finally { await b.fermer(); }
});

test('deuxième appel pendant une sonnerie : refusé (« pas de réponse » pour lui)', async () => {
  const b = await tablette();
  try {
    await appelEntrant(b, 'c5');
    await appelEntrant(b, 'c6', { callerUid: 'paul', callerName: 'Paul' });
    assert.strictEqual(await b.texte('#ring-name'), 'Julie');
    assert.strictEqual((await b.lire('families/F1/calls/c6')).state, 'missed');
  } finally { await b.fermer(); }
});

test('Papote en pause : aucun appel ne sonne', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([], { subscription: 'suspendu' }));
    await appelEntrant(b, 'c7');
    assert.ok(!(await b.visible('#call-ring')));
    assert.strictEqual((await b.lire('families/F1/calls/c7')).state, 'missed');
  } finally { await b.fermer(); }
});

test('Papote en pause : le SOS part quand même par internet (« SOS ») et n\'est pas coupé', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([], { subscription: 'suspendu' }));
    await b.toucher('.pause-screen .pause-sos');
    await b.avancer(5500);
    await b.patienter(2000);
    const id = (await b.page.evaluate(() => [...window.__fs.docs.keys()].filter((k) => /^families\/F1\/calls\/[^/]+$/.test(k))))[0];
    assert.ok(id, 'appel SOS écrit');
    assert.strictEqual((await b.lire(id)).calleeName, 'SOS');
    await b.patienter(4000); // la surveillance de la pause (toutes les 2 s) ne le coupe pas
    assert.strictEqual((await b.lire(id)).state, 'ringing');
  } finally { await b.fermer(); }
});

test('écoute des appels coupée par une erreur : elle repart, les appels sonnent de nouveau', async () => {
  const b = await tablette();
  try {
    await b.page.evaluate(() => window.__fs.casser('families/F1/calls'));
    await b.avancer(31000);
    await appelEntrant(b, 'c8');
    assert.ok(await b.visible('#call-ring'), 'sonne après la reprise de l\'écoute');
  } finally { await b.fermer(); }
});

// Tanguy (13/11) : plus d'appel sortant par internet depuis « Appeler » ; un proche sans numéro n'y est pas.
test('Julie sans numéro : pas de bouton « Appeler », aucun appel internet lancé', async () => {
  const b = await tablette();
  try {
    await b.android('onFamily', { faces: {}, birthdays: [], people: [{ uid: 'julie', name: 'Julie' }] });
    await b.avancer(500);
    assert.ok(!(await b.visible('#view-home .call-btn')), 'pas de bouton');
    const ids = await b.page.evaluate(() => [...window.__fs.docs.keys()].filter((k) => /^families\/F1\/calls\/[^/]+$/.test(k)));
    assert.strictEqual(ids.length, 0, 'aucun appel écrit');
  } finally { await b.fermer(); }
});
// Android dit où en est le son (EssaiSon.java) : ici, le banc le dit à sa place.
const sonEst = (b, id, etat) => b.page.evaluate((e) => window.Papote.onEssaiSon(e), { id, etat });
const reponse = async (b, id) => { const c = await b.lire(`families/F1/commands/${id}`); return [c.state, c.result]; };
// Tanguy, 29/12 : « ça met ça sonne alors que ce n'est même pas en même temps ».
test('test du son demandé par le téléphone du proche : la tablette répond quand on l\'entend, puis quand il finit', async () => {
  const b = await tablette();
  try {
    await b.ecrire('families/F1/commands/s1', { type: 'son', quoi: 'sonnerie', volume: 60, target: MOI, state: 'pending', createdAt: { __serverTimestamp: true } });
    await b.avancer(500);
    assert.deepStrictEqual((await b.appels('testSon')).map((a) => a.args.slice(0, 2)), [['sonnerie', 60]]);
    assert.deepStrictEqual(await reponse(b, 's1'), ['pending', undefined], 'demandé à Android, pas encore entendu');
    await sonEst(b, 's1', 'debut');
    await b.avancer(100);
    assert.deepStrictEqual(await reponse(b, 's1'), ['running', undefined]);
    await sonEst(b, 's1', 'fin');
    await b.avancer(100);
    assert.deepStrictEqual(await reponse(b, 's1'), ['done', 'fini']);
    // Voix qui ne parle pas, appel qui arrive, Android sans nouvelles pendant 25 s.
    const ordre = { type: 'son', quoi: 'voix', volume: 60, target: MOI, state: 'pending', createdAt: { __serverTimestamp: true } };
    for (const [id, etats, attendu] of [['e1', ['echec'], ['failed', 'son']], ['e2', ['debut', 'appel'], ['done', 'appel']]]) {
      await b.ecrire(`families/F1/commands/${id}`, ordre);
      await b.avancer(300);
      for (const e of etats) await sonEst(b, id, e);
      await b.avancer(100);
      assert.deepStrictEqual(await reponse(b, id), attendu);
    }
    await b.ecrire('families/F1/commands/e3', ordre);
    await b.avancer(26_000);
    assert.deepStrictEqual(await reponse(b, 'e3'), ['failed', 'son']);
    assert.deepStrictEqual((await b.appels('arreterSon')).map((a) => a.args), [['e3']]);
  } finally { await b.fermer(); }
});
// Tanguy, 29/12 : « il y a pas de stop c'est normal ? ». Le téléphone efface l'ordre : la tablette se tait.
test('« Arrêter » sur le téléphone : la tablette se tait, le mot s\'efface ; une demande trop vieille ne sonne pas', async () => {
  const b = await tablette();
  try {
    const ordre = { type: 'son', quoi: 'sonnerie', volume: 60, target: MOI, createdBy: 'inconnu', state: 'pending' };
    await b.ecrire('families/F1/commands/x1', { ...ordre, createdAt: { __serverTimestamp: true } });
    await b.avancer(300);
    await sonEst(b, 'x1', 'debut');
    await b.avancer(300);
    assert.ok(await b.visible('#mot-essai-son'));
    await b.page.evaluate(() => window.__fs.effacer('families/F1/commands/x1'));
    await b.avancer(300);
    assert.deepStrictEqual((await b.appels('arreterSon')).map((a) => a.args), [['x1']]);
    await b.avancer(2200);
    assert.ok(!(await b.visible('#mot-essai-son')));
    assert.ok(!(await b.lire('families/F1/commands/x1')), 'rien de réécrit');
  } finally { await b.fermer(); }
});
// Tanguy, 14/12 : pendant l'essai, un mot calme dit qui essaie le son et que ce n'est pas un appel, puis s'efface seul.
test('essai du son : « Julie essaie le son. Ce n\'est pas un appel. » à l\'écran le temps de l\'essai', async () => {
  const b = await tablette();
  try {
    await b.ecrire('families/F1/members/julie', { name: 'Julie', role: 'membre' });
    await b.ecrire('families/F1/commands/s2', { type: 'son', quoi: 'sonnerie', volume: 60, target: MOI, createdBy: 'julie', state: 'pending', createdAt: { __serverTimestamp: true } });
    await b.avancer(500);
    assert.ok(!(await b.visible('#mot-essai-son')), 'pas avant le son');
    await sonEst(b, 's2', 'debut');
    await b.avancer(100);
    assert.ok(await b.visible('#mot-essai-son'), 'le mot est affiché');
    const texte = (await b.page.locator('#mot-essai-son').innerText()).replace(/\s+/g, ' ').trim();
    assert.strictEqual(texte, 'Julie essaie le son. Ce n\'est pas un appel.');
    await b.avancer(6000);
    assert.ok(await b.visible('#mot-essai-son'), 'tant que ça sonne');
    await sonEst(b, 's2', 'fin');
    await b.avancer(2200);
    assert.ok(!(await b.visible('#mot-essai-son')), 'effacé tout seul après la sonnerie');
    // Sans fiche lisible : « Un proche ».
    await b.ecrire('families/F1/commands/s3', { type: 'son', quoi: 'voix', volume: 60, target: MOI, createdBy: 'inconnu', state: 'pending', createdAt: { __serverTimestamp: true } });
    await b.avancer(500);
    await sonEst(b, 's3', 'debut');
    await b.avancer(100);
    assert.match(await b.page.locator('#mot-essai-son').innerText(), /Un proche essaie le son\./);
  } finally { await b.fermer(); }
});
test('écouter une sonnerie qu\'on choisit (appli d\'avant) : la tablette ne joue rien, seuls les essais de volume sonnent (Tanguy, 09/12)', async () => {
  const b = await tablette();
  try {
    const ordre = { type: 'son', volume: 60, target: MOI, state: 'pending', createdAt: { __serverTimestamp: true } };
    await b.ecrire('families/F1/commands/c1', { ...ordre, quoi: 'sonnerie', son: 'horloge' });
    await b.ecrire('families/F1/commands/c2', { ...ordre, quoi: 'arrivee', son: 'cloche' });
    await b.ecrire('families/F1/commands/c3', { ...ordre, quoi: 'arrivee' });
    await b.avancer(500);
    assert.deepStrictEqual(await b.appels('testSon'), [], 'aucun son sur la tablette');
    for (const id of ['c1', 'c2', 'c3']) assert.strictEqual((await b.lire(`families/F1/commands/${id}`)).state, 'done');
    await b.ecrire('families/F1/commands/v1', { ...ordre, quoi: 'sonnerie', volume: 40 });
    await b.avancer(500);
    assert.deepStrictEqual((await b.appels('testSon')).map((x) => x.args.slice(0, 2)), [['sonnerie', 40]], 'l\'essai du volume sonne toujours');
  } finally { await b.fermer(); }
});

// Garde-fou du forfait SIM (Forfait.java, pont simBudget) : la tablette est sur la carte SIM.
const SUR_SIM = { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' };

// Paliers du forfait (Forfait.java, Tanguy 04/12) : 65 % Éco (07/12), 70 % visio réduite, 80 % sans image.
// Franchis PENDANT un appel : relus chaque minute, appliqués sans couper (avant : gardés jusqu'à la fin de l'appel).
test('palier du forfait franchi pendant l\'appel : Éco écrit pour le proche, puis à 80 % « Appel sans image », l\'appel continue', async () => {
  const b = await tablette();
  try {
    await b.etat({ reseau: SUR_SIM, forfait: { plafondMo: 1000, consoMo: 590, niveau: 0, sim: true } });
    await enAppel(b, 'c1');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).answer.regime, undefined, 'pleine qualité au départ');
    await b.etat({ forfait: { plafondMo: 1000, consoMo: 605, niveau: 1, sim: true } });
    for (let i = 0; i < 61; i += 1) { await images(b, 100 + i); await b.avancer(1000); }
    assert.strictEqual((await b.lire('families/F1/calls/c1')).answer.regime, 'eco');
    assert.ok(!(await b.visible('#call-wait')), 'rien de changé à l\'écran de Mamie');
    await b.etat({ forfait: { plafondMo: 1000, consoMo: 805, niveau: 3, sim: true } });
    for (let i = 0; i < 61; i += 1) { await images(b, 200 + i); await b.avancer(1000); }
    const appel = await b.lire('families/F1/calls/c1');
    assert.strictEqual(appel.answer.regime, 'audio');
    assert.ok(appel.answer.sdp, 'la réponse du départ est gardée');
    assert.strictEqual(appel.state, 'accepted');
    assert.ok(await b.visible('#call-wait'));
    assert.strictEqual(await b.texte('#call-wait-name'), 'Julie');
    assert.strictEqual(await b.texte('#call-status'), 'Appel sans image');
    assert.ok(await b.visible('#call-out-hangup'), 'sans image aussi, Mamie peut raccrocher (11/12)');
    // Plus d'image du proche, et c'est voulu : ni « Momentanément indisponible », ni fin au bout de 3 min.
    await b.avancer(200_000);
    assert.strictEqual(await b.texte('#call-status'), 'Appel sans image');
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted');
    // Le forfait ne « remonte » pas pendant l'appel : rien n'est réécrit.
    await b.etat({ forfait: { plafondMo: 1000, consoMo: 100, niveau: 0, sim: true } });
    await b.avancer(61_000);
    assert.strictEqual((await b.lire('families/F1/calls/c1')).answer.regime, 'audio');
  } finally { await b.fermer(); }
});

// Pleine qualité sur SIM (Tanguy, 15/12) : 325 kbit/s demandés au proche de 0 à 65 % du forfait (400, 350 puis 300 avant ; 325 choisi le 18/12).
for (const [conso, kbps] of [[300, 325], [550, 325]]) {
  test(`forfait SIM à ${conso / 10} % : vidéo du proche demandée à ${kbps} kbit/s`, async () => {
    const b = await tablette();
    try {
      await b.etat({ reseau: SUR_SIM, forfait: { plafondMo: 1000, consoMo: conso, niveau: 0, sim: true } });
      await appelEntrant(b, 'c1');
      await b.toucher('#ring-answer');
      await b.patienter(3000);
      const appel = await b.lire('families/F1/calls/c1');
      assert.strictEqual(appel.answer.regime, undefined, 'pleine qualité');
      assert.ok(appel.answer.sdp.includes(`b=AS:${kbps}`), `vidéo du proche demandée à ${kbps} kbit/s`);
    } finally { await b.fermer(); }
  });
}

// Son sur la carte SIM (Tanguy, 14/12) : seule la voix de Mamie (envoyée par la tablette) passe à 24 kbit/s avec ses
// silences allégés ; la voix du proche, que Mamie entend, reste en pleine qualité. Jamais sur le Wi-Fi.
const sonLimite = (sdp) => sdp.split('\r\n').some((l) => /^a=fmtp:\d+ .*maxaveragebitrate=24000/.test(l) && /usedtx=1/.test(l));
test('appel sur la SIM : voix de Mamie à 24 kbit/s, voix du proche en pleine qualité ; en Wi-Fi rien ne change', async () => {
  for (const [reseau, attendu] of [[SUR_SIM, true], [undefined, false]]) {
    const b = await tablette();
    try {
      await b.etat({ ...(reseau ? { reseau } : {}), forfait: { plafondMo: 1000, consoMo: 300, niveau: 0, sim: !!reseau } });
      await liaisonBonne(b);
      await appelEntrant(b, 'c1');
      await b.toucher('#ring-answer');
      await b.patienter(3000);
      const appel = await b.lire('families/F1/calls/c1');
      assert.strictEqual(appel.state, 'accepted');
      assert.strictEqual(sonLimite(appel.answer.sdp), false, 'rien n\'est demandé au téléphone : Mamie entend la voix en pleine qualité');
      const encodeurTablette = await b.page.evaluate(() => window.__pcTablette.remoteDescription.sdp);
      assert.strictEqual(sonLimite(encodeurTablette), attendu, reseau ? 'voix de Mamie plafonnée sur la SIM' : 'voix de Mamie libre en Wi-Fi');
      if (reseau) assert.ok(appel.answer.sdp.includes('b=AS:325'), 'l\'image reste demandée à 325 kbit/s');
    } finally { await b.fermer(); }
  }
});

// Bilan de conso (Tanguy, 14/12) : à la fin d'un appel relié, une ligne dans le journal de la tablette.
test('fin d\'un appel sur la SIM : la conso de l\'appel est notée dans le journal (Mo, Mo par minute, image, son, chemin)', async () => {
  const b = await tablette();
  try {
    await b.etat({ reseau: SUR_SIM, forfait: { plafondMo: 1000, consoMo: 300, niveau: 0, sim: true } });
    await enAppel(b, 'c1');
    // Liaison qui avance de 80 000 octets par seconde (4,8 Mo la minute) : 60 000 reçus, 20 000 envoyés.
    await b.page.evaluate(() => {
      window.__s = 0;
      RTCPeerConnection.prototype.getStats = async () => new Map([
        ['p', { type: 'candidate-pair', state: 'succeeded', nominated: true, localCandidateId: 'l', remoteCandidateId: 'd', bytesSent: 20_000 * window.__s, bytesReceived: 60_000 * window.__s }],
        ['l', { type: 'local-candidate', candidateType: 'relay', protocol: 'udp' }],
        ['d', { type: 'remote-candidate', candidateType: 'srflx' }],
        ['iv', { type: 'inbound-rtp', kind: 'video', framesDecoded: 10 + window.__s, bytesReceived: 55_000 * window.__s }],
        ['ia', { type: 'inbound-rtp', kind: 'audio', bytesReceived: 5_000 * window.__s }],
        ['ov', { type: 'outbound-rtp', kind: 'video', bytesSent: 16_000 * window.__s }],
        ['oa', { type: 'outbound-rtp', kind: 'audio', bytesSent: 4_000 * window.__s }],
      ]);
    });
    for (let i = 0; i < 121; i += 1) { await b.page.evaluate(() => { window.__s += 1; }); await b.avancer(1000); }
    await b.toucher('#call-out-hangup');
    await b.avancer(1000);
    const lignes = (await b.appels('logAppel')).map((a) => String(a.args[0])).filter((l) => l.startsWith('Conso appel'));
    assert.strictEqual(lignes.length, 1, 'une ligne de conso');
    assert.match(lignes[0], /^Conso appel : \d+,\d min sur la SIM, \d+,\d Mo \(4,\d\d Mo\/min\)/);
    assert.match(lignes[0], /reçu image 3,\d\d, son 0,\d\d ; envoyé image 0,\d\d, son 0,\d\d Mo\/min ; chemin relay\/udp-srflx$/);
  } finally { await b.fermer(); }
});

test('forfait SIM à 65 % : la visio continue en qualité Éco, « regime: eco » écrit pour le proche', async () => {
  const b = await tablette();
  try {
    await b.etat({ reseau: SUR_SIM, forfait: { plafondMo: 1000, consoMo: 650, niveau: 1, sim: true } });
    await appelEntrant(b, 'c1');
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    const appel = await b.lire('families/F1/calls/c1');
    assert.strictEqual(appel.state, 'accepted');
    assert.strictEqual(appel.answer.reseau, 'sim');
    assert.strictEqual(appel.answer.regime, 'eco');
    assert.ok(appel.answer.sdp.includes('b=AS:300'), 'vidéo du proche demandée à 300 kbit/s');
    assert.ok(!appel.answer.sdp.includes('b=AS:500'));
    const lignes = appel.answer.sdp.split('\r\n');
    const video = lignes.findIndex((l) => l.startsWith('m=video'));
    assert.ok(lignes.slice(video).includes('a=sendrecv'), 'la vidéo passe toujours dans les deux sens');
  } finally { await b.fermer(); }
});

test('forfait SIM à 75 % : visio réduite, « regime: mini » écrit pour le proche', async () => {
  const b = await tablette();
  try {
    await b.etat({ reseau: SUR_SIM, forfait: { plafondMo: 1000, consoMo: 750, niveau: 2, sim: true } });
    await appelEntrant(b, 'c1');
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    const appel = await b.lire('families/F1/calls/c1');
    assert.strictEqual(appel.state, 'accepted');
    assert.strictEqual(appel.answer.regime, 'mini');
    assert.ok(appel.answer.sdp.includes('b=AS:150'), 'vidéo du proche demandée à 150 kbit/s');
    const lignes = appel.answer.sdp.split('\r\n');
    const video = lignes.findIndex((l) => l.startsWith('m=video'));
    assert.ok(lignes.slice(video).includes('a=sendrecv'), 'la vidéo passe encore dans les deux sens');
  } finally { await b.fermer(); }
});

test('forfait SIM à 85 % : appel sans image (voie vidéo fermée), « regime: audio » écrit pour le proche', async () => {
  const b = await tablette();
  try {
    await b.etat({ reseau: SUR_SIM, forfait: { plafondMo: 1000, consoMo: 850, niveau: 3, sim: true } });
    await appelEntrant(b, 'c1');
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    const appel = await b.lire('families/F1/calls/c1');
    assert.strictEqual(appel.state, 'accepted');
    assert.strictEqual(appel.answer.regime, 'audio');
    const lignes = appel.answer.sdp.split('\r\n');
    const video = lignes.findIndex((l) => l.startsWith('m=video'));
    assert.ok(video > 0, 'section vidéo présente dans la réponse');
    assert.ok(lignes.slice(video).includes('a=inactive'), 'voie vidéo fermée dans les deux sens');
    assert.ok(lignes.slice(0, video).includes('a=sendrecv'), 'le son passe');
    assert.strictEqual(await b.texte('#call-status'), 'Appel sans image');
    assert.ok(await b.visible('#call-view'));
  } finally { await b.fermer(); }
});

test('forfait SIM à 85 % mais tablette en Wi-Fi : rien ne change, visio pleine qualité', async () => {
  const b = await tablette();
  try {
    await b.etat({ forfait: { plafondMo: 1000, consoMo: 850, niveau: 3, sim: false } });
    await appelEntrant(b, 'c1');
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    const appel = await b.lire('families/F1/calls/c1');
    assert.strictEqual(appel.answer.reseau, 'wifi');
    assert.strictEqual(appel.answer.regime, undefined);
    assert.ok(!appel.answer.sdp.includes('b=AS:'), 'réception sans plafond');
  } finally { await b.fermer(); }
});

// Réveil par le serveur (Push.java, functions/reveil.js) : pushReady() vrai = aucune écoute ouverte.
const ecoutes = (b) => b.page.evaluate(() => window.__fs.ecoutes.size);

test('réveil par le serveur : aucune écoute ouverte ; un push « appel » fait sonner, l\'appelant qui raccroche arrête la sonnerie', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, push: true });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(3000);
    assert.strictEqual(await ecoutes(b), 0, 'pas d\'écoute Firestore ouverte');
    await appelEntrant(b, 'c1');
    await b.avancer(2000);
    assert.ok(!(await b.visible('#call-ring')), 'sans réveil, la tablette ne sait rien de l\'appel');
    await b.page.evaluate(() => window.Papote.onPush({ type: 'appel', id: 'c1' }));
    await b.avancer(500);
    assert.ok(await b.visible('#call-ring'), 'le réveil fait sonner');
    assert.strictEqual(await ecoutes(b), 1, 'cet appel-là est suivi le temps de la sonnerie');
    const appel = await b.lire('families/F1/calls/c1');
    await b.ecrire('families/F1/calls/c1', { ...appel, state: 'ended' });
    await b.avancer(500);
    assert.ok(!(await b.visible('#call-ring')), 'l\'appelant a raccroché : plus de sonnerie');
    assert.strictEqual(await ecoutes(b), 0, 'et plus rien d\'ouvert');
  } finally { await b.fermer(); }
});

test('réveil par le serveur : deux appels lus d\'un coup, le dernier sonne et l\'autre est refusé tout de suite', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, push: true });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(3000);
    await appelEntrant(b, 'c7', { callerUid: 'paul', callerName: 'Paul' });
    await appelEntrant(b, 'c8');
    await b.page.evaluate(() => window.Papote.onPush({ type: 'appel', id: 'c8' }));
    await b.avancer(500);
    assert.ok(await b.visible('#call-ring'), 'le réveil fait sonner');
    assert.strictEqual(await b.texte('#ring-name'), 'Julie');
    assert.strictEqual((await b.lire('families/F1/calls/c7')).state, 'missed', 'Paul a « Pas de réponse » sans attendre');
  } finally { await b.fermer(); }
});

test('réveil par le serveur : un push « ordre » joue le test du son demandé', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, push: true });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(3000);
    const moi = await b.page.evaluate(() => window.__fs.lire(`families/F1/members/${'appels-tablette-appels-essai'}`) && 'appels-tablette-appels-essai');
    await b.ecrire('families/F1/commands/o1', { type: 'son', quoi: 'sonnerie', volume: 70, target: moi, state: 'pending', createdAt: { __serverTimestamp: true } });
    await b.avancer(2000);
    assert.strictEqual((await b.appels('testSon')).length, 0, 'rien sans réveil');
    await b.page.evaluate(() => window.Papote.onPush({ type: 'ordre', id: 'o1' }));
    await b.avancer(500);
    assert.deepStrictEqual((await b.appels('testSon')).map((a) => a.args.slice(0, 2)), [['sonnerie', 70]]);
    await sonEst(b, 'o1', 'debut');
    await sonEst(b, 'o1', 'fin');
    await b.avancer(100);
    assert.deepStrictEqual(await reponse(b, 'o1'), ['done', 'fini']);
    await b.page.evaluate(() => window.Papote.onPush({ type: 'ordre', id: 'o1' }));
    await b.avancer(500);
    assert.strictEqual((await b.appels('testSon')).length, 1, 'un ordre déjà fait n\'est pas rejoué');
  } finally { await b.fermer(); }
});

// Tanguy (19/11) : « Écouter » du volume des appels joue une phrase au volume des appels ; jamais deux sons à la fois.
test('« Écouter » des appels : la tablette dit une phrase au volume des appels', async () => {
  const b = await tablette();
  try {
    await b.ecrire('families/F1/commands/a1', { type: 'son', quoi: 'appel', volume: 80, parle: 'Bonjour Mamie', target: MOI, state: 'pending', createdAt: { __serverTimestamp: true } });
    await b.avancer(500);
    assert.deepStrictEqual((await b.appels('testSon')).map((a) => a.args), [['appel', 80, 'Bonjour Mamie', 'a1']]);
  } finally { await b.fermer(); }
});

test('plusieurs « Écouter » lus d\'un coup au réveil : seul le dernier joue, les autres sont fermés', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, push: true });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(3000);
    const essais = [['p1', 'sonnerie', 70], ['p2', 'voix', 50], ['p3', 'appel', 90]];
    for (const [id, quoi, volume] of essais) {
      await b.ecrire(`families/F1/commands/${id}`, { type: 'son', quoi, volume, target: MOI, state: 'pending', createdAt: { __serverTimestamp: true } });
      await b.avancer(1000);
    }
    await b.page.evaluate(() => window.Papote.onPush({ type: 'ordre', id: 'p3' }));
    await b.avancer(500);
    assert.deepStrictEqual((await b.appels('testSon')).map((a) => a.args.slice(0, 2)), [['appel', 90]], 'un seul son');
    assert.deepStrictEqual([await reponse(b, 'p1'), await reponse(b, 'p2'), await reponse(b, 'p3')], [['done', 'remplace'], ['done', 'remplace'], ['pending', undefined]]);
  } finally { await b.fermer(); }
});

test('jeton push écrit après le démarrage : les écoutes se ferment toutes seules', async () => {
  const b = await tablette();
  try {
    assert.ok((await ecoutes(b)) >= 3, 'écoutes en direct au départ (appels, famille, ordres, version)');
    await b.etat({ push: true });
    await b.avancer(16_000);
    assert.strictEqual(await ecoutes(b), 0, 'réveil par le serveur disponible : plus d\'écoute');
    await appelEntrant(b, 'c1');
    await b.page.evaluate(() => window.Papote.onPush({ type: 'appel', id: 'c1' }));
    await b.avancer(500);
    assert.ok(await b.visible('#call-ring'));
  } finally { await b.fermer(); }
});

test('réveil par le serveur qui ne répond plus (contrôle quotidien raté) : les écoutes en direct rouvrent', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, push: true });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(3000);
    assert.strictEqual(await ecoutes(b), 0);
    await b.etat({ push: false });
    await b.avancer(61_000);
    assert.ok((await ecoutes(b)) >= 3, 'écoutes en direct rouvertes');
    await appelEntrant(b, 'c1');
    assert.ok(await b.visible('#call-ring'), 'un appel sonne de nouveau sans réveil');
  } finally { await b.fermer(); }
});

// Secours du push sous verrou (Tanguy, 19/11) : Android décide (SecoursPush.java, essayé sur 3 jours dans
// SecoursPushTest) ; ici, la page obéit : écoutes ouvertes en « direct » seulement, fermées en « bride ».
test('push en panne : écoute directe tant qu\'Android l\'autorise, puis secours bridé sans aucune écoute, relecture toutes les 5 min', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, push: false, modeReseau: 'direct' });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(3000);
    assert.ok(await ecoutes(b) >= 3, 'push en panne, secours autorisé : écoutes en direct ouvertes');
    // Les 24 h sont dépensées : Android passe en bridé, la page ferme tout dans la minute.
    await b.etat({ modeReseau: 'bride' });
    await b.avancer(76_000);
    assert.strictEqual(await ecoutes(b), 0, 'secours bridé : plus aucune écoute ouverte');
    // Un ordre arrive : rien tout de suite (pas d'écoute), lu à la relecture des 5 min.
    await b.ecrire('families/F1/commands/o1', { type: 'son', quoi: 'sonnerie', volume: 70, target: MOI, state: 'pending', createdAt: { __serverTimestamp: true } });
    await b.avancer(30_000);
    assert.strictEqual((await b.lire('families/F1/commands/o1')).state, 'pending', 'pas d\'écoute : rien avant la relecture');
    await b.avancer(5 * 60_000 + 30_000);
    // Lu trop tard pour sonner (plus de 2 minutes) : fermé sans bruit.
    assert.deepStrictEqual(await reponse(b, 'o1'), ['failed', 'ancienne'], 'relu dans les 5 min');
    assert.strictEqual(await ecoutes(b), 0, 'toujours aucune écoute');
    // Trois heures de plus en bridé : jamais une écoute rouverte.
    for (let i = 0; i < 18; i++) {
      await b.avancer(10 * 60_000);
      assert.strictEqual(await ecoutes(b), 0, 'bridé : aucune écoute, même des heures après');
    }
    // Le push revient : toujours rien d'ouvert.
    await b.etat({ push: true, modeReseau: 'push' });
    await b.avancer(61_000);
    assert.strictEqual(await ecoutes(b), 0, 'push revenu : pas d\'écoute');
  } finally { await b.fermer(); }
});

test('push en panne au démarrage et secours déjà dépensé : aucune écoute ouverte, même après un rechargement', async () => {
  const b = await ouvrir('2026-10-26T10:00:00', { ...FAMILLE, push: false, modeReseau: 'bride' });
  try {
    await b.android('onPosts', lot([]));
    await b.avancer(3000);
    assert.strictEqual(await ecoutes(b), 0, 'bridé dès le démarrage : aucune écoute');
    await b.avancer(20 * 60_000);
    assert.strictEqual(await ecoutes(b), 0);
  } finally { await b.fermer(); }
});

// Tanguy, 13/12 : « Raccrocher » enlevé depuis l'admin (options.raccrocher = false). Appel vidéo d'un proche :
// « Décrocher » reste, le bouton rouge n'apparaît pas, et l'appel se termine quand le proche raccroche.
test('« Raccrocher » enlevé depuis l\'admin : appel vidéo sans bouton rouge, « Décrocher » reste, le proche raccroche', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([], { options: { lecture: true, sos: true, raccrocher: false } }));
    await appelEntrant(b, 'c1');
    assert.ok(await b.visible('#ring-answer'), '« Décrocher » toujours là');
    await liaisonBonne(b);
    await b.toucher('#ring-answer');
    await b.patienter(3000);
    await b.page.evaluate(() => window.__pcTablette.dispatchEvent(new Event('iceconnectionstatechange')));
    await images(b, 10);
    await b.avancer(2000);
    assert.strictEqual((await b.lire('families/F1/calls/c1')).state, 'accepted');
    assert.ok(!(await b.visible('#call-out-hangup')), 'pas de « Raccrocher » pendant l\'appel');
    assert.ok(await b.visible('#call-view'), 'l\'appel est bien à l\'écran');
    await b.ecrire('families/F1/calls/c1', { state: 'ended' }, { merge: true });
    await b.avancer(8000);
    assert.ok(!(await b.visible('#call-view')), 'le proche raccroche : retour à l\'accueil');
  } finally { await b.fermer(); }
});

// Bouton « Couper le micro » de l'appli du proche (19/12) : une ligne en haut de l'écran de Mamie, qui s'en va
// quand le micro revient, et avec la fin de l'appel.
test('le proche coupe son micro : « Julie a coupé son micro » en haut, effacé quand il le remet puis à la fin', async () => {
  const b = await tablette();
  try {
    await enAppel(b, 'c1');
    assert.ok(!(await b.visible('#micro-coupe')), 'rien au début');
    const c = 'families/F1/calls/c1';
    await b.ecrire(c, { ...(await b.lire(c)), microCoupe: true });
    await b.patienter(300);
    assert.ok(await b.visible('#micro-coupe'));
    assert.strictEqual(await b.texte('#micro-coupe'), 'Julie a coupé son micro');
    await b.ecrire(c, { ...(await b.lire(c)), microCoupe: false });
    await b.patienter(300);
    assert.ok(!(await b.visible('#micro-coupe')), 'micro remis : la ligne s\'en va');
    await b.ecrire(c, { ...(await b.lire(c)), microCoupe: true });
    await b.patienter(300);
    await b.ecrire(c, { ...(await b.lire(c)), state: 'ended' });
    await b.patienter(500);
    assert.ok(!(await b.visible('#micro-coupe')), 'fin de l\'appel : plus de ligne');
  } finally { await b.fermer(); }
});
