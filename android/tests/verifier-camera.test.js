// « Vérifier la caméra » (Tanguy, 14/12) : la tablette a été déplacée, un proche est à côté de Mamie et touche
// « Vérifier la caméra » dans l'appli. La tablette montre l'image de sa caméra sur tout l'écran, avec un cadre qui
// passe au vert quand le visage est bien vu, répond en direct au téléphone, puis revient seule à l'accueil.
// Ici tourne le vrai code d'appels.js (caméra imitée par Chromium, minuteries) ; seul le détecteur est imité
// (etat.visage = 'faux' : il voit un visage où et quand l'essai le dit).
// Lancement : node --test android/tests/verifier-camera.test.js   (CAPTURES=dossier pour garder les images)
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { ouvrir, lot, envoi } = require('./banc');

const MOI = 'appels-tablette-appels-essai';
const ORDRE = 'families/F1/commands/v1';
const famille = (plus = {}) => ({
  firebase: true,
  visage: 'faux',
  code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
  ...plus,
});

async function tablette(heure = '2026-10-26T10:00:00', etat = famille()) {
  const b = await ouvrir(heure, etat);
  await b.android('onPosts', lot([]));
  await b.avancer(3000); // le compte des appels entre dans la famille
  await b.page.evaluate(() => {
    const vraie = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__cameras = [];
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await vraie(c); window.__cameras.push(...s.getVideoTracks()); return s; };
  });
  return b;
}
const demander = async (b, chemin = ORDRE, plus = {}) => {
  await b.ecrire(chemin, { type: 'camera', target: MOI, createdBy: 'julie', state: 'pending', createdAt: { __serverTimestamp: true }, ...plus });
  await b.patienter(1500);
};
const camerasAllumees = (b) => b.page.evaluate(() => window.__cameras.filter((t) => t.readyState === 'live').length);
const journal = async (b) => (await b.appels('logAppel')).map((a) => a.args[0]);
const capture = async (b, nom) => {
  if (!process.env.CAPTURES) return;
  await b.patienter(500);
  await b.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
};
// Attend (vrai temps et heure de la page) que l'ordre dise `quoi`, au plus `max` ms.
async function attendre(b, quoi, max = 8000, chemin = ORDRE) {
  let o = null;
  for (let t = 0; t <= max; t += 250) {
    o = await b.lire(chemin);
    if (o && quoi(o)) return o;
    await b.patienter(250);
  }
  assert.fail(`ordre jamais dans l'état attendu : ${JSON.stringify(o)}`);
  return o;
}

test('le proche demande : la caméra s\'affiche avec son cadre, le cadre passe au vert quand le visage est bien vu, puis l\'accueil revient tout seul', async () => {
  const b = await tablette();
  try {
    await demander(b);
    assert.ok(await b.visible('#verif-camera'), 'l\'écran de vérification est ouvert');
    // Personne devant : la tablette le dit, le téléphone aussi.
    await attendre(b, (o) => o.state === 'running' && o.vue === 'personne');
    assert.strictEqual(await b.texte('#verif-titre'), 'Installez-vous devant la tablette');
    assert.ok(await b.visible('#verif-fermer'), '« Fermer » est là dès que l\'image est là');
    assert.ok(!(await b.page.evaluate(() => document.getElementById('verif-camera').classList.contains('bien'))), 'cadre pas encore vert');
    // Le cadre tient dans l'écran, entre le texte du haut et « Fermer ».
    const z = await b.page.evaluate(() => { const r = document.getElementById('verif-zone').getBoundingClientRect(); return { g: r.left, d: r.right, h: r.top, b: r.bottom, W: innerWidth, H: innerHeight }; });
    assert.ok(z.g > 0 && z.d < z.W && z.h >= z.H * 0.19 && z.b <= z.H * 0.81 && z.d - z.g > z.W * 0.25, `cadre dans l'écran (${JSON.stringify(z)})`);
    await capture(b, 'tablette-1-personne');

    // Un visage tout petit, au fond de la pièce : trop loin.
    await b.etat({ visageVu: true, visageLargeur: 0.08, visageCentre: [0.5, 0.5] });
    await attendre(b, (o) => o.vue === 'loin');
    assert.strictEqual(await b.texte('#verif-aide'), 'Rapprochez la tablette.');
    await capture(b, 'tablette-2-loin');
    // Assez grand, mais en haut de l'image : la tablette regarde trop bas.
    await b.etat({ visageLargeur: 0.25, visageCentre: [0.5, 0.06] });
    await attendre(b, (o) => o.vue === 'haut');
    assert.strictEqual(await b.texte('#verif-aide'), 'Relevez un peu la tablette.');
    // Sur le bord.
    await b.etat({ visageCentre: [0.12, 0.5] });
    await attendre(b, (o) => o.vue === 'cote');
    assert.strictEqual(await b.texte('#verif-aide'), 'Tournez la tablette vers vous.');
    await capture(b, 'tablette-3-cote');

    // Bien en face, dans le cadre : vert tout de suite, puis « C'est parfait » et l'accueil.
    await b.etat({ visageCentre: [0.5, 0.45] });
    await attendre(b, (o) => o.vue === 'bien');
    assert.ok(await b.page.evaluate(() => document.getElementById('verif-camera').classList.contains('bien')), 'cadre vert');
    await capture(b, 'tablette-4-bien');
    const fin = await attendre(b, (o) => o.state === 'done');
    assert.strictEqual(fin.result, 'ok');
    assert.strictEqual(fin.vue, 'bien');
    assert.strictEqual(await b.texte('#verif-titre'), 'C\'est parfait');
    assert.ok(!(await b.visible('#verif-fermer')), 'plus de bouton : elle se ferme seule');
    assert.strictEqual(await camerasAllumees(b), 0, 'caméra déjà éteinte sous « C\'est parfait »');
    await capture(b, 'tablette-5-parfait');
    await b.patienter(5000);
    assert.ok(!(await b.visible('#verif-camera')), 'écran refermé tout seul');
    assert.ok(await b.visible('#view-home'), 'retour à l\'accueil');
    assert.match((await journal(b)).join('\n'), /Vérifier la caméra : ok, \d+ s, coups d'œil \d+, plus grand visage 25 %/);
  } finally { await b.fermer(); }
});

test('« Fermer » sur la tablette : l\'accueil revient, la caméra s\'éteint, le téléphone le sait', async () => {
  const b = await tablette();
  try {
    await demander(b);
    await attendre(b, (o) => o.vue === 'personne');
    await b.toucher('#verif-fermer');
    await b.patienter(1000);
    assert.ok(!(await b.visible('#verif-camera')), 'écran refermé');
    assert.ok(await b.visible('#view-home'), 'accueil');
    assert.strictEqual(await camerasAllumees(b), 0, 'caméra éteinte');
    const o = await b.lire(ORDRE);
    assert.deepStrictEqual([o.state, o.result, o.vue], ['done', 'fermee', 'personne']);
  } finally { await b.fermer(); }
});

test('personne ne ferme : 2 minutes au plus, puis l\'accueil (aucun écran ne reste)', async () => {
  const b = await tablette();
  try {
    await demander(b);
    await attendre(b, (o) => o.vue === 'personne');
    await b.avancer(121_000);
    await b.patienter(1000);
    assert.ok(!(await b.visible('#verif-camera')), 'écran refermé après 2 minutes');
    assert.ok(await b.visible('#view-home'), 'accueil');
    assert.strictEqual(await camerasAllumees(b), 0, 'caméra éteinte');
    assert.strictEqual((await b.lire(ORDRE)).result, 'duree');
  } finally { await b.fermer(); }
});

test('le proche touche « Terminer » sur son téléphone (ordre retiré) : l\'écran de la tablette se ferme aussi', async () => {
  const b = await tablette();
  try {
    await demander(b);
    await attendre(b, (o) => o.vue === 'personne');
    await b.effacer(ORDRE);
    await b.patienter(1000);
    assert.ok(!(await b.visible('#verif-camera')), 'écran refermé');
    assert.strictEqual(await camerasAllumees(b), 0, 'caméra éteinte');
    assert.strictEqual(await b.lire(ORDRE), null, 'rien de réécrit sur un ordre retiré');
  } finally { await b.fermer(); }
});

test('un appel arrive pendant la vérification : il passe devant, la sonnerie décroche au visage comme d\'habitude', async () => {
  const b = await tablette();
  try {
    await demander(b);
    await attendre(b, (o) => o.vue === 'personne');
    const offer = await b.page.evaluate(async () => {
      const pc = new RTCPeerConnection();
      pc.addTransceiver('audio');
      pc.addTransceiver('video');
      const o = await pc.createOffer();
      await pc.setLocalDescription(o);
      return { type: o.type, sdp: o.sdp };
    });
    await b.ecrire('families/F1/calls/c1', { callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
    await b.patienter(1500);
    assert.ok(await b.visible('#call-ring'), 'ça sonne');
    assert.ok(!(await b.visible('#verif-camera')), 'la vérification a laissé la place');
    const o = await b.lire(ORDRE);
    assert.deepStrictEqual([o.state, o.result], ['done', 'appel']);
    assert.strictEqual(await camerasAllumees(b), 1, 'une seule caméra : celle de la sonnerie');
  } finally { await b.fermer(); }
});

test('tablette déjà en appel : pas d\'écran par-dessus, le téléphone lit « occupée »', async () => {
  const b = await tablette();
  try {
    const offer = await b.page.evaluate(async () => {
      const pc = new RTCPeerConnection();
      pc.addTransceiver('audio');
      pc.addTransceiver('video');
      const o = await pc.createOffer();
      await pc.setLocalDescription(o);
      return { type: o.type, sdp: o.sdp };
    });
    await b.ecrire('families/F1/calls/c1', { callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer, answer: null, createdAt: { __serverTimestamp: true }, endedAt: null });
    await b.patienter(1000);
    assert.ok(await b.visible('#call-ring'), 'ça sonne');
    await demander(b);
    assert.ok(!(await b.visible('#verif-camera')), 'rien par-dessus la sonnerie');
    const o = await b.lire(ORDRE);
    assert.deepStrictEqual([o.state, o.result], ['failed', 'occupee']);
  } finally { await b.fermer(); }
});

test('demande restée plus d\'une minute en route (tablette hors ligne, puis revenue) : rien ne s\'ouvre à l\'improviste', async () => {
  const b = await tablette();
  try {
    await b.ecrire(ORDRE, { type: 'camera', target: MOI, createdBy: 'julie', state: 'pending', createdAt: { __ms: Date.parse('2026-10-26T09:50:00+01:00') } });
    await b.patienter(1500);
    assert.ok(!(await b.visible('#verif-camera')), 'pas d\'écran');
    const o = await b.lire(ORDRE);
    assert.deepStrictEqual([o.state, o.result], ['failed', 'ancienne']);
    assert.strictEqual((await b.page.evaluate(() => window.__cameras.length)), 0, 'caméra jamais ouverte');
  } finally { await b.fermer(); }
});

test('détecteur de visage pas démarré : l\'écran se referme, le téléphone lit l\'échec', async () => {
  const b = await tablette('2026-10-26T10:00:00', famille({ visageKo: true }));
  try {
    await demander(b);
    await b.patienter(2000);
    assert.ok(!(await b.visible('#verif-camera')), 'écran refermé');
    assert.ok(await b.visible('#view-home'), 'accueil');
    assert.strictEqual(await camerasAllumees(b), 0, 'caméra éteinte');
    const o = await b.lire(ORDRE);
    assert.deepStrictEqual([o.state, o.result], ['failed', 'camera']);
  } finally { await b.fermer(); }
});

test('un envoi affiché passe de côté pendant la vérification et revient après ; un ordre d\'Android (état) n\'est plus marqué « fait » par la page', async () => {
  const b = await tablette();
  try {
    await b.android('onPosts', lot([envoi({ type: 'message', text: 'Coucou', image: null })]));
    await b.patienter(3000);
    assert.ok(await b.visible('#overlay'), 'envoi affiché');
    await demander(b);
    assert.ok(await b.visible('#verif-camera'), 'vérification ouverte');
    assert.ok(!(await b.visible('#overlay')), 'l\'envoi a laissé la place');
    await attendre(b, (o) => o.vue === 'personne');
    await b.toucher('#verif-fermer');
    await b.patienter(4000);
    assert.ok(!(await b.visible('#verif-camera')), 'vérification refermée');
    assert.ok(await b.visible('#overlay'), 'l\'envoi revient');
    // Un ordre « état » est celui d'Android (Sync.java) : la page n'y touche pas.
    await b.ecrire('families/F1/commands/e1', { type: 'status', target: MOI, createdBy: 'julie', state: 'pending', createdAt: { __serverTimestamp: true } });
    await b.patienter(1000);
    assert.strictEqual((await b.lire('families/F1/commands/e1')).state, 'pending');
  } finally { await b.fermer(); }
});

test('verdict d\'un coup d\'œil : loin, près, haut, bas, côté, bien ; image livrée couchée : jamais « haut » ni « bas »', async () => {
  const b = await tablette();
  try {
    const v = (vu) => b.page.evaluate((x) => window.papoteVerdictVisage(x), vu);
    assert.strictEqual(await v({ largeur: 0, angle: null, cx: null, cy: null }), 'personne');
    assert.strictEqual(await v({ largeur: 0.1, angle: 0, cx: 0.5, cy: 0.5 }), 'loin');
    // Le seuil du décroché au visage (12 % de l'image) suffit : pas de « trop loin » pour qui sera décroché.
    assert.strictEqual(await v({ largeur: 0.115, angle: 0, cx: 0.5, cy: 0.5 }), 'loin');
    assert.strictEqual(await v({ largeur: 0.12, angle: 0, cx: 0.5, cy: 0.5 }), 'bien');
    assert.strictEqual(await v({ largeur: 0.7, angle: 0, cx: 0.5, cy: 0.5 }), 'pres');
    assert.strictEqual(await v({ largeur: 0.3, angle: 0, cx: 0.5, cy: 0.05 }), 'haut');
    assert.strictEqual(await v({ largeur: 0.3, angle: 0, cx: 0.5, cy: 0.95 }), 'bas');
    assert.strictEqual(await v({ largeur: 0.3, angle: 0, cx: 0.9, cy: 0.5 }), 'cote');
    assert.strictEqual(await v({ largeur: 0.3, angle: 90, cx: 0.5, cy: 0.05 }), 'cote');
    assert.strictEqual(await v({ largeur: 0.3, angle: 0, cx: 0.5, cy: 0.5 }), 'bien');
  } finally { await b.fermer(); }
});
