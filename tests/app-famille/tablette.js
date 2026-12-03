// La tablette pendant un appel : une vraie liaison WebRTC (caméra et micro simulés par Chromium),
// dans une page à part, toujours dans Chromium comme la WebView de la vraie tablette Android (même quand les
// téléphones sont des iPhone, sous WebKit : voir banc.js, navigateurAndroid). La signalisation suit le protocole de web/js/appel.js et de la tablette :
// families/{fid}/calls/{cid} (offer, answer, state) et ses sous-collections callerCandidates /
// calleeCandidates, écrite ici avec les droits du serveur, comme le fait l'appli Android.

const banc = require('./banc');

const { s } = banc;

// Une promesse qui ne répond pas dans le délai devient une erreur claire. Le WebRTC de WebKit peut rester bloqué
// dans un page.evaluate (qui n'a pas de délai) : un appel sans fin a gardé appels.test.js 10 min (délai du fichier)
// puis fait échouer le fichier suivant (badges, « Rien de dû », 18/11 : audit/tests-instables-18-11.md).
function avecDelai(promesse, message, delai = 20_000) {
  let minuteur;
  const trop = new Promise((_, non) => { minuteur = setTimeout(() => non(new Error(`Tablette : ${message} (pas de réponse en ${delai / 1000} s)`)), delai); });
  return Promise.race([promesse, trop]).finally(() => clearTimeout(minuteur));
}

async function attendre(fn, message, delai = 20_000) {
  const debut = Date.now();
  for (;;) {
    const r = await avecDelai(fn(), message, Math.max(1_000, delai - (Date.now() - debut)));
    if (r) return r;
    if (Date.now() - debut > delai) throw new Error(`Tablette : ${message}`);
    await new Promise((ok) => setTimeout(ok, 150));
  }
}

/** Une tablette prête à téléphoner : { page, fid, tab }. */
async function ouvrir(fid, tab) {
  const t = await banc.telephone('Tablette (appels)', { android: true });
  await t.page.goto(`${banc.origine}/__vide.html`);
  return { ...t, fid, tab };
}

const ref = (tablette, cid) => s.db.doc(`families/${tablette.fid}/calls/${cid}`);

// Relaie les candidats ICE dans les deux sens jusqu'à la connexion (ou l'arrêt).
function relayer(tablette, cid, mesCandidats, siensCandidats) {
  let fini = false;
  const envoyes = new Set();
  const recus = new Set();
  const boucle = (async () => {
    while (!fini) {
      try {
        const miens = await avecDelai(tablette.page.evaluate(() => window.candidats.splice(0)), 'candidats ICE');
        for (const c of miens) {
          const cle = JSON.stringify(c);
          if (envoyes.has(cle)) continue;
          envoyes.add(cle);
          await ref(tablette, cid).collection(mesCandidats).add(c);
        }
        // Un candidat de l'autre côté n'est ajouté qu'une fois sa description reçue (setRemoteDescription) : avant,
        // addIceCandidate le refuse. Il était pourtant noté « reçu » et jamais redonné : quand la tablette appelle,
        // le relais démarre avant la réponse du proche (prendreReponse), et les candidats du proche arrivés entre
        // les deux étaient perdus ; WebKit ne trouvait alors aucune paire (« liaison non établie », 18/11).
        // Comme l'app (appel.js, early) : gardé pour le tour suivant tant que la description n'est pas là.
        const siens = await ref(tablette, cid).collection(siensCandidats).get();
        for (const d of siens.docs) {
          if (recus.has(d.id)) continue;
          const pris = await avecDelai(tablette.page.evaluate(async (c) => {
            if (!window.pc.remoteDescription) return false;
            await window.pc.addIceCandidate(c).catch(() => {});
            return true;
          }, d.data()), 'candidat ICE');
          if (pris) recus.add(d.id);
        }
      } catch (e) {
        if (!fini) throw e;
      }
      await new Promise((ok) => setTimeout(ok, 150));
    }
  })();
  return () => { fini = true; return boucle.catch(() => {}); };
}

const PREPARER = async () => {
  window.candidats = [];
  window.pistes = [];
  const pc = new RTCPeerConnection({ iceServers: [] });
  window.pc = pc;
  pc.onicecandidate = (e) => { if (e.candidate) window.candidats.push(e.candidate.toJSON()); };
  // Ce qui arrive est joué, comme sur la vraie tablette : le son dans <audio id="son">, l'image dans une vidéo de la
  // page (c'est elle que mediaVivant regarde, point par point).
  window.recu = new MediaStream();
  pc.ontrack = (e) => {
    window.pistes.push(e.track.kind);
    window.recu.addTrack(e.track);
    if (e.track.kind === 'audio') {
      const son = document.getElementById('son');
      son.srcObject = new MediaStream([e.track]);
      son.play().catch(() => {});
    } else {
      let v = document.getElementById('image');
      if (!v) {
        v = document.createElement('video');
        v.id = 'image'; v.muted = true; v.autoplay = true; v.playsInline = true;
        v.style.cssText = 'width:320px;height:180px';
        document.body.appendChild(v);
      }
      v.srcObject = new MediaStream([e.track]);
      v.play().catch(() => {});
    }
  };
};

/** La tablette décroche un appel vidéo d'un proche (appel.js startCall). */
async function decrocher(tablette, cid) {
  const appel = await attendre(async () => { const d = (await ref(tablette, cid).get()).data(); return d && d.offer && d; }, 'offre absente');
  const answer = await avecDelai(tablette.page.evaluate(async ({ offer, preparer }) => {
    // eslint-disable-next-line no-eval
    await (0, eval)(`(${preparer})`)();
    // Image 4:3 comme la caméra de la tablette.
    const flux = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 640, height: 480 } });
    flux.getTracks().forEach((t) => window.pc.addTrack(t, flux));
    await window.pc.setRemoteDescription(offer);
    const a = await window.pc.createAnswer();
    await window.pc.setLocalDescription(a);
    return { type: a.type, sdp: a.sdp };
  }, { offer: appel.offer, preparer: PREPARER.toString() }), 'réponse à l\'offre');
  // Comme la vraie tablette (android/…/assets/appels.js, answer()) : la réponse est écrite AVANT de prendre les
  // candidats du proche. Avant, le relais démarrait d'abord : la tablette ajoutait les candidats du proche et lui
  // envoyait ses vérifications ICE avant même que la réponse soit dans la base, donc avant le setRemoteDescription
  // du proche. Le WebKit de Playwright laisse alors parfois son `connectionState` à « connecting » pour toujours
  // (même défaut que dans banc.js, navigateurAndroid) : pas de « connected », pas d'« en_cours » pour l'app Android
  // (appel-android.test.js, 4 fois sous WebKit en CI, la dernière le 28/11).
  await ref(tablette, cid).update({ answer, state: 'accepted' });
  tablette.arreterRelais = relayer(tablette, cid, 'calleeCandidates', 'callerCandidates');
  await attendre(() => tablette.page.evaluate(() => window.pc.connectionState === 'connected'), 'liaison non établie');
}

/**
 * La tablette appelle (audio, voie vidéo prête) : vers un proche ou toute la famille (vers = null).
 * sos : bouton SOS de la tablette, toute la famille (1 = premier essai, 2 = deuxième essai sans réponse au premier).
 * Renvoie l'id de l'appel.
 */
async function appeler(tablette, { vers = null, nom = 'Mamie Emma', sos = 0 } = {}) {
  const callRef = s.db.collection(`families/${tablette.fid}/calls`).doc();
  // Comme la tablette : l'appel est écrit tout de suite (sonnerie), l'offre juste après.
  await callRef.set({
    callerUid: tablette.tab.callsUid, callerName: nom, calleeUid: sos ? null : vers, calleeName: sos ? (sos === 2 ? 'SOS 2' : 'SOS') : null,
    state: 'ringing', offer: null, answer: null, createdAt: s.FieldValue.serverTimestamp(), endedAt: null,
  });
  const offer = await avecDelai(tablette.page.evaluate(async (preparer) => {
    // eslint-disable-next-line no-eval
    await (0, eval)(`(${preparer})`)();
    const flux = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    flux.getTracks().forEach((t) => window.pc.addTrack(t, flux));
    window.voieVideo = window.pc.addTransceiver('video', { direction: 'sendrecv' });
    const o = await window.pc.createOffer();
    await window.pc.setLocalDescription(o);
    return { type: o.type, sdp: o.sdp };
  }, PREPARER.toString()), 'offre');
  await callRef.update({ offer });
  tablette.arreterRelais = relayer(tablette, callRef.id, 'callerCandidates', 'calleeCandidates');
  return callRef.id;
}

/** Le proche a décroché (answer écrite) : la tablette prend sa réponse et attend la liaison. */
async function prendreReponse(tablette, cid) {
  const appel = await attendre(async () => { const d = (await ref(tablette, cid).get()).data(); return d && d.answer && d; }, 'pas de réponse');
  await avecDelai(tablette.page.evaluate((a) => window.pc.setRemoteDescription({ type: a.type, sdp: a.sdp }), appel.answer), 'réponse du proche');
  await attendre(() => tablette.page.evaluate(() => window.pc.connectionState === 'connected'), 'liaison non établie');
  return appel.answer;
}

/** La tablette raccroche. */
async function raccrocher(tablette, cid) {
  await ref(tablette, cid).update({ state: 'ended', endedAt: s.FieldValue.serverTimestamp() });
  await tablette.page.evaluate(() => window.pc && window.pc.close());
  await tablette.arreterRelais?.();
}

/** Pistes reçues par la tablette (« audio », « video »). */
const pistes = (tablette) => tablette.page.evaluate(() => window.pistes);
// Images vidéo vraiment décodées par la tablette, et le codec reçu (pistes présentes ne suffit pas : essai iPhone du
// 02/12, la piste vidéo existait mais aucune image n'arrivait). Attend au plus `delai` qu'il y en ait au moins `min`.
async function imagesRecues(tablette, min = 10, delai = 15_000) {
  let r = { images: 0, codec: '?' };
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    r = await tablette.page.evaluate(async () => {
      const stats = await window.pc.getStats();
      const out = { images: 0, codec: '?' };
      stats.forEach((s) => {
        if (s.type === 'inbound-rtp' && s.kind === 'video') {
          out.images = s.framesDecoded || 0;
          const c = s.codecId && stats.get(s.codecId);
          if (c) out.codec = c.mimeType;
        }
      });
      return out;
    });
    if (r.images >= min) return r;
    await new Promise((ok) => setTimeout(ok, 300));
  }
  return r;
}

// Ce que la tablette reçoit à cet instant : images décodées, points clairs de l'image affichée, paquets et énergie du son.
const releve = (tablette) => tablette.page.evaluate(async () => {
  const out = { images: 0, codec: '?', clairs: 0, largeur: 0, paquetsSon: 0, energieSon: 0 };
  (await window.pc.getStats()).forEach((s, _, stats) => {
    if (s.type !== 'inbound-rtp') return;
    if (s.kind === 'video') {
      out.images = s.framesDecoded || 0;
      const c = s.codecId && stats && stats.get && stats.get(s.codecId);
      if (c) out.codec = c.mimeType;
    } else {
      out.paquetsSon = s.packetsReceived || 0;
      out.energieSon = s.totalAudioEnergy || 0;
    }
  });
  const v = document.getElementById('image');
  if (v && v.videoWidth) {
    out.largeur = v.videoWidth;
    const c = document.createElement('canvas');
    c.width = 160; c.height = 90;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(v, 0, 0, 160, 90);
    const d = g.getImageData(0, 0, 160, 90).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 > 40) out.clairs++;
  }
  return out;
});

/**
 * Ce que Mamie voit et entend vraiment, pas seulement « une piste existe » (essai iPhone du 02/12 : la piste vidéo
 * était là, aucune image n'arrivait). Vérifie, sur `duree` ms :
 *  - image : de nouvelles images décodées pendant la mesure (pas une image figée) et une image pas noire
 *    (au moins 0,5 % de points clairs dans ce que la tablette affiche ; une image noire en a 0) ;
 *  - son : des paquets de son en plus pendant la mesure, et un son qui n'est pas du silence (énergie en plus).
 * Renvoie le dernier relevé (codec compris) ; lève une erreur qui dit ce qui manque.
 */
async function mediaVivant(tablette, { image = true, son = true, duree = 2_000, delai = 20_000 } = {}) {
  const fin = Date.now() + delai;
  let avant = await releve(tablette);
  let apres = avant;
  let manque = [];
  while (Date.now() < fin) {
    await new Promise((ok) => setTimeout(ok, duree));
    apres = await releve(tablette);
    manque = [];
    if (image && apres.images - avant.images < 5) manque.push(`image figée ou absente (${avant.images} puis ${apres.images} images décodées)`);
    if (image && apres.clairs < 160 * 90 * 0.005) manque.push(`image noire (${apres.clairs} points clairs sur ${160 * 90})`);
    if (son && apres.paquetsSon - avant.paquetsSon < 20) manque.push(`son absent (${avant.paquetsSon} puis ${apres.paquetsSon} paquets)`);
    // Un micro coupé envoie quand même des paquets (silence : ~2e-9 d'énergie en plus en 2 s, mesuré) ; un vrai son,
    // même faible, en ajoute des milliers de fois plus.
    if (son && !(apres.energieSon - avant.energieSon > 1e-5)) manque.push(`son muet (énergie ${avant.energieSon} puis ${apres.energieSon})`);
    if (!manque.length) return apres;
    avant = apres;
  }
  throw new Error(`Tablette : ${manque.join(' ; ')} — ${JSON.stringify(apres)}`);
}

module.exports = { ouvrir, decrocher, appeler, prendreReponse, raccrocher, pistes, imagesRecues, mediaVivant, releve, ref };
