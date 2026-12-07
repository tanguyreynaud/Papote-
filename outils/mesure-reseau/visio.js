// Appel vidéo « téléphone du proche ↔ tablette sur la carte SIM » rejoué dans deux vrais Chromium (vrai WebRTC, vrai
// encodeur VP8), avec les réglages exacts de Papote (appels.js de la tablette, appel.js de l'appli) et une vraie vidéo
// de visioconférence comme caméra. Pour chaque réglage : Mo par minute réellement échangés (les deux sens, son compris,
// en-têtes IP/UDP compris) et des images reçues par la tablette, en taille réelle et telles qu'affichées à l'écran.
// Usage : node visio.js <video.y4m> <dossier-resultats>   (variables : DUREE_S, REGLAGES="500,350,250")
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , Y4M, SORTIE] = process.argv;
const DUREE_S = Number(process.env.DUREE_S || 60);
const REGLAGES = (process.env.REGLAGES || '500,350,250').split(',').map(Number);
fs.mkdirSync(SORTIE, { recursive: true });

// Page commune aux deux côtés : pas de serveur, l'échange SDP/ICE passe par Node.
const PAGE = `<!doctype html><html><body style="margin:0;background:#000">
<video id="remote" autoplay playsinline muted style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>
<canvas id="c" style="display:none"></canvas></body></html>`;

async function cote(nom, camera) {
  const navigateur = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`,
      '--autoplay-policy=no-user-gesture-required', '--ignore-certificate-errors'],
  });
  // Tablette Blackview Tab 60 : écran 1340x800 (paysage, sur son socle).
  const page = await (await navigateur.newContext({ viewport: nom === 'tablette' ? { width: 1340, height: 800 } : { width: 390, height: 844 } })).newPage();
  await page.route('https://visio.papote.test/', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.goto('https://visio.papote.test/');
  return { navigateur, page };
}

const INIT = () => {
  window.vp8EnPremier = (pc) => {
    const caps = RTCRtpReceiver.getCapabilities('video');
    const vp8 = caps.codecs.filter((c) => /\/vp8$/i.test(c.mimeType));
    const autres = caps.codecs.filter((c) => !/\/vp8$/i.test(c.mimeType));
    pc.getTransceivers().forEach((t) => { if (t.receiver.track.kind === 'video') t.setCodecPreferences([...vp8, ...autres]); });
  };
  window.limitReceive = (sdp, kbps) => {
    const lines = sdp.split('\r\n'); let inVideo = false;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith('m=')) inVideo = lines[i].startsWith('m=video');
      else if (inVideo && lines[i].startsWith('c=')) { lines.splice(i + 1, 0, `b=AS:${kbps}`); return lines.join('\r\n'); }
    }
    return sdp;
  };
  window.cands = [];
  window.grab = () => {
    const v = document.getElementById('remote'); const c = document.getElementById('c');
    if (!v.videoWidth) return null;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    return { url: c.toDataURL('image/png'), w: v.videoWidth, h: v.videoHeight };
  };
  window.octets = async () => {
    const st = await window.pc.getStats(); let envoye = 0, paquets = 0, video = 0, son = 0, fps = 0, largeur = 0;
    st.forEach((r) => {
      if (r.type === 'transport') { envoye += r.bytesSent || 0; paquets += r.packetsSent || 0; }
      if (r.type === 'outbound-rtp' && r.kind === 'video') video += (r.bytesSent || 0) + (r.headerBytesSent || 0);
      if (r.type === 'outbound-rtp' && r.kind === 'audio') son += (r.bytesSent || 0) + (r.headerBytesSent || 0);
      if (r.type === 'inbound-rtp' && r.kind === 'video') { fps = r.framesPerSecond || fps; largeur = r.frameWidth || largeur; }
    });
    return { envoye, paquets, video, son, fps, largeur };
  };
};

async function appel(kbps, camProche, camMamie) {
  const proche = await cote('proche', camProche);
  const tablette = await cote('tablette', camMamie);
  for (const c of [proche, tablette]) await c.page.evaluate(INIT);
  // Téléphone du proche (appel.js, dlattc) : caméra 960x540 ideal, 20 i/s ; réglage « sim » : maxBitrate, 15 i/s, ÷1,5.
  const offre = await proche.page.evaluate(async (kbps) => {
    const pc = window.pc = new RTCPeerConnection();
    pc.onicecandidate = (e) => e.candidate && window.cands.push(e.candidate.toJSON());
    const flux = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 20, max: 24 } }, audio: true });
    flux.getTracks().forEach((t) => pc.addTrack(t, flux));
    pc.ontrack = (e) => { document.getElementById('remote').srcObject = e.streams[0]; };
    const o = await pc.createOffer(); await pc.setLocalDescription(o);
    window.reglerEnvoi = async () => {
      for (const s of pc.getSenders()) {
        if (!s.track || s.track.kind !== 'video') continue;
        const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
        Object.assign(p.encodings[0], { maxBitrate: kbps * 1000, maxFramerate: 15, scaleResolutionDownBy: 1.5 });
        await s.setParameters(p);
      }
    };
    return { type: o.type, sdp: o.sdp };
  }, kbps);
  // Tablette sur la carte SIM (appels.js, cmnwxy) : caméra 640x480 4:3, envoi 120 kbit/s, 12 i/s, ÷1,6, netteté gardée ;
  // réception plafonnée par b=AS dans la réponse.
  const reponse = await tablette.page.evaluate(async ({ offre, kbps }) => {
    const pc = window.pc = new RTCPeerConnection();
    pc.onicecandidate = (e) => e.candidate && window.cands.push(e.candidate.toJSON());
    pc.ontrack = (e) => { document.getElementById('remote').srcObject = e.streams[0]; };
    const flux = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, aspectRatio: { ideal: 4 / 3 }, frameRate: { ideal: 20, max: 24 } }, audio: true });
    await pc.setRemoteDescription(offre);
    flux.getTracks().forEach((t) => pc.addTrack(t, flux));
    window.vp8EnPremier(pc);
    const r = await pc.createAnswer(); await pc.setLocalDescription(r);
    for (const s of pc.getSenders()) {
      if (!s.track || s.track.kind !== 'video') continue;
      const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      Object.assign(p.encodings[0], { maxBitrate: 120_000, maxFramerate: 12, scaleResolutionDownBy: 1.6 });
      p.degradationPreference = 'maintain-resolution';
      s.track.contentHint = 'detail';
      await s.setParameters(p);
    }
    return { type: r.type, sdp: window.limitReceive(r.sdp, kbps) };
  }, { offre, kbps });
  await proche.page.evaluate(async (r) => { await window.pc.setRemoteDescription(r); await window.reglerEnvoi(); }, reponse);
  await new Promise((r) => setTimeout(r, 1500));
  const ca = await proche.page.evaluate(() => window.cands);
  const cb = await tablette.page.evaluate(() => window.cands);
  for (const c of ca) await tablette.page.evaluate((c) => window.pc.addIceCandidate(c), c);
  for (const c of cb) await proche.page.evaluate((c) => window.pc.addIceCandidate(c), c);
  // 15 s de mise en route (l'encodeur monte en débit), puis la mesure.
  await new Promise((r) => setTimeout(r, 15_000));
  const debut = { p: await proche.page.evaluate(() => window.octets()), t: await tablette.page.evaluate(() => window.octets()) };
  const images = [];
  const t0 = Date.now();
  while (Date.now() - t0 < DUREE_S * 1000) {
    await new Promise((r) => setTimeout(r, 500));
    if (images.length < 60 && Date.now() - t0 > 10_000) images.push(await tablette.page.evaluate(() => window.grab()));
  }
  const fin = { p: await proche.page.evaluate(() => window.octets()), t: await tablette.page.evaluate(() => window.octets()) };
  await tablette.page.screenshot({ path: path.join(SORTIE, `ecran-tablette-${kbps}.png`) });
  const dir = path.join(SORTIE, `images-${kbps}`); fs.mkdirSync(dir, { recursive: true });
  images.filter(Boolean).forEach((im, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(2, '0')}.png`), Buffer.from(im.url.split(',')[1], 'base64')));
  const s = (d) => (fin[d].envoye - debut[d].envoye) + 28 * (fin[d].paquets - debut[d].paquets); // + IP/UDP
  const minutes = DUREE_S / 60;
  const res = {
    reception_kbps: kbps,
    mo_par_minute_total: +((s('p') + s('t')) / minutes / 1e6).toFixed(2),
    proche_vers_tablette_mo_min: +(s('p') / minutes / 1e6).toFixed(2),
    tablette_vers_proche_mo_min: +(s('t') / minutes / 1e6).toFixed(2),
    video_proche_kbps: Math.round((fin.p.video - debut.p.video) * 8 / DUREE_S / 1000),
    son_proche_kbps: Math.round((fin.p.son - debut.p.son) * 8 / DUREE_S / 1000),
    video_tablette_kbps: Math.round((fin.t.video - debut.t.video) * 8 / DUREE_S / 1000),
    image_recue_par_tablette: `${fin.t.largeur} px de large, ${fin.t.fps} i/s`,
  };
  console.log(JSON.stringify(res));
  await proche.navigateur.close(); await tablette.navigateur.close();
  return res;
}

(async () => {
  const camProche = Y4M;
  const camMamie = process.env.Y4M_MAMIE || Y4M;
  const tous = [];
  for (const k of REGLAGES) tous.push(await appel(k, camProche, camMamie));
  fs.writeFileSync(path.join(SORTIE, 'visio.json'), JSON.stringify(tous, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
