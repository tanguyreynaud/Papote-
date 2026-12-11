// Vidéo du diaporama couverte par autre chose (Tanguy, 11/12, sur la vraie tablette, 2.99.135) : « La vidéo ne chargeait
// plus quand j'étais sur les diapos puis j'étais coupé par un appel vidéo ou autre et que l'on raccroche et que ça nous
// ramenait sur diapo, et avec l'envoi d'une photo c'était un peu bugué ». Sa photo : le cadre crème vide, la légende seule.
//  1. un appel arrête la vidéo du diaporama (son lecteur est vidé) ; à la fin de l'appel le diaporama était toujours là,
//     sur cette vidéo, mais plus rien ne la relançait ni ne passait à la suivante : cadre vide jusqu'au retour à l'accueil ;
//  2. un envoi arrivé pendant la vidéo décalait la liste d'un cran : le diaporama changeait de diapo sous l'envoi, et la
//     vidéo regardée ne revenait pas à sa fermeture ;
//  3. la pause sous une fenêtre regardait le premier lecteur de la page, pas celui qui joue (deux calques qui alternent) :
//     une fois sur deux la vidéo continuait (le son) sous l'envoi.
// Lancement : node --test android/tests/diaporama-video.test.js
const test = require('node:test');
const assert = require('node:assert');
const { ouvrir, lot, envoi, ORIGIN } = require('./banc');

const FAMILLE = {
  firebase: true,
  code: 'ABCD2345',
  base: {
    'invites/ABCD2345': { fid: 'F1', kind: 'tablette' },
    'families/F1': { name: 'Mamie' },
    'families/F1/members/julie': { name: 'Julie', role: 'famille', status: 'active' },
  },
};

// Lecteur imité : pas de vrai fichier (il échouerait et passerait à la photo suivante).
const lecteurImite = (b) => b.page.evaluate(() => {
  const P = HTMLMediaElement.prototype;
  const sa = Element.prototype.setAttribute, ga = Element.prototype.getAttribute, ra = Element.prototype.removeAttribute;
  P.setAttribute = function (n, v) { if (n === 'src') { this.__src = v; return undefined; } return sa.call(this, n, v); };
  P.getAttribute = function (n) { return n === 'src' ? (this.__src || null) : ga.call(this, n); };
  P.removeAttribute = function (n) { if (n === 'src') { this.__src = null; return undefined; } return ra.call(this, n); };
  P.play = function () { this.__joue = true; return Promise.resolve(); };
  P.pause = function () { this.__joue = false; };
  Object.defineProperty(P, 'paused', { get() { return !this.__joue; }, configurable: true });
});

// Ce que montre le calque du dessus du diaporama, et tout lecteur de la page qui joue (même caché dessous).
const diapo = (b) => b.page.evaluate(() => {
  const calques = [...document.querySelectorAll('#view-photos .slide')];
  const dessus = calques.sort((x, y) => Number(y.style.zIndex || 0) - Number(x.style.zIndex || 0))[0];
  const v = dessus.querySelector('video.slide-vid');
  const affichee = !!v && v.style.display !== 'none' && !!v.__src;
  return {
    video: dessus.classList.contains('slide-video'),
    src: affichee ? v.__src.split('/').pop() : null,
    joue: affichee && !!v.__joue,
    sons: [...document.querySelectorAll('#view-photos video.slide-vid')].filter((x) => x.__joue && x.__src).length,
  };
});

const V1 = `${ORIGIN}/photos/v1.mp4`;
const V2 = `${ORIGIN}/photos/v2.mp4`;
// Du plus récent au plus ancien : la photo du cadre de l'accueil, puis une ou deux vidéos, puis une photo.
function envois(deux) {
  const p = [envoi({ seen: true, text: 'Ancienne photo' })];
  if (deux) p.unshift(envoi({ seen: true, type: 'video', image: null, video: V2, text: 'Le Mont Thabor' }));
  p.unshift(envoi({ seen: true, type: 'video', image: null, video: V1, text: 'La plage' }));
  p.unshift(envoi({ seen: true, text: 'Photo du cadre' }));
  return p;
}

// Diaporama ouvert sur une vidéo en cours : la première (calque A) ou la deuxième (calque B, le lecteur du A vidé).
async function surLaVideo(etat, deuxieme) {
  const b = await ouvrir('2026-12-11T15:00:00', etat);
  b.posts = envois(deuxieme);
  await b.android('onPosts', lot(b.posts));
  await b.avancer(3000);
  await lecteurImite(b);
  await b.toucher('#home-frame');
  await b.avancer(1500);
  for (let i = 0; i < (deuxieme ? 2 : 1); i++) { await b.toucher('#photo-next'); await b.avancer(1500); }
  const d = await diapo(b);
  assert.deepStrictEqual([d.src, d.joue], [deuxieme ? 'v2.mp4' : 'v1.mp4', true], 'la vidéo du diaporama joue');
  return b;
}

const offre = (b) => b.page.evaluate(async () => {
  const pc = new RTCPeerConnection();
  pc.addTransceiver('audio');
  pc.addTransceiver('video');
  const o = await pc.createOffer();
  await pc.setLocalDescription(o);
  return { type: o.type, sdp: o.sdp };
});

for (const decroche of [true, false]) {
  test(`vidéo du diaporama, appel vidéo ${decroche ? 'décroché puis raccroché' : 'manqué'} : la vidéo revient, pas un cadre vide`, async () => {
    const b = await surLaVideo(FAMILLE, true);
    try {
      const appel = {
        callerUid: 'julie', callerName: 'Julie', state: 'ringing', offer: await offre(b), answer: null,
        createdAt: { __serverTimestamp: true }, endedAt: null,
      };
      await b.ecrire('families/F1/calls/c1', appel);
      await b.avancer(1500);
      assert.ok(await b.visible('#call-ring'), 'ça sonne');
      assert.strictEqual((await diapo(b)).sons, 0, 'la vidéo se tait pendant l\'appel');
      if (decroche) {
        await b.page.evaluate(() => {
          ['iceConnectionState', 'connectionState'].forEach((p) => Object.defineProperty(RTCPeerConnection.prototype, p, { get: () => 'connected' }));
        });
        await b.toucher('#ring-answer');
        await b.patienter(3000);
        assert.ok(await b.visible('#call-view'), 'en appel');
        await b.avancer(20000);
        assert.strictEqual((await diapo(b)).sons, 0, 'pas de vidéo sous l\'appel');
      }
      await b.ecrire('families/F1/calls/c1', { ...(await b.lire('families/F1/calls/c1')), state: 'ended' });
      await b.patienter(3000);
      await b.avancer(5000);
      assert.ok(!(await b.visible('#call-view')) && !(await b.visible('#call-ring')), 'fin de l\'appel');
      assert.ok(await b.visible('#view-photos'), 'retour sur le diaporama');
      const d = await diapo(b);
      assert.deepStrictEqual([d.video, d.src, d.joue], [true, 'v2.mp4', true], 'la vidéo est revenue et joue');
      assert.strictEqual(await b.texte('#photo-text'), 'Le Mont Thabor', 'avec sa légende');
    } finally { await b.fermer(); }
  });
}

for (const deuxieme of [false, true]) {
  test(`vidéo du diaporama (${deuxieme ? 'deuxième' : 'première'}), une photo arrive : en pause dessous, la même vidéo reprend à la fermeture`, async () => {
    const b = await surLaVideo({}, deuxieme);
    const fichier = deuxieme ? 'v2.mp4' : 'v1.mp4';
    try {
      b.posts.unshift(envoi({ authorName: 'Marc', authorUid: 'marc', text: 'Bisous de nous trois' }));
      await b.android('onPosts', lot(b.posts));
      for (let i = 0; i < 10 && !(await b.visible('#overlay')); i++) await b.avancer(1000);
      assert.ok(await b.visible('#overlay'), 'la photo reçue s\'affiche');
      await b.avancer(2500);
      let d = await diapo(b);
      assert.strictEqual(d.sons, 0, 'aucune vidéo ne joue sous la photo reçue');
      assert.deepStrictEqual([d.video, d.src], [true, fichier], 'le diaporama n\'a pas changé de diapo dessous');
      await b.page.evaluate(() => window.__visage());
      await b.avancer(15000);
      d = await diapo(b);
      assert.deepStrictEqual([d.sons, d.src], [0, fichier], 'toujours en pause, sur la même vidéo, tant que la photo est là');
      await b.toucher('#overlay-close');
      await b.avancer(4000);
      assert.ok(!(await b.visible('#overlay')), 'photo fermée');
      assert.ok(await b.visible('#view-photos'), 'retour sur le diaporama');
      d = await diapo(b);
      assert.deepStrictEqual([d.video, d.src, d.joue, d.sons], [true, fichier, true, 1], 'la même vidéo reprend');
    } finally { await b.fermer(); }
  });
}
