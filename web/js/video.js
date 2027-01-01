// Préparation d'une vidéo avant envoi : réduite (960 px, 30 s au plus par défaut) et réencodée dans le
// navigateur, pour qu'elle soit légère et lisible par la tablette.

const MAX_SECONDS = 30;
const MAX_SIDE = 960;

export function pickMime() {
  // MP4 (H.264) d'abord : lu partout, tablettes récentes et iPhone ; WebM si le navigateur ne sait pas.
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return candidates.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

function waitFor(el, event) {
  return new Promise((resolve, reject) => {
    el.addEventListener(event, resolve, { once: true });
    el.addEventListener('error', reject, { once: true });
  });
}

// iPhone (Safari) : une vidéo avec du son et le Web Audio ne démarrent que pendant un toucher.
// unlockVideo() est appelé au toucher de « Filmer » ou « Galerie » : la vidéo et le son
// débloqués pendant ce geste servent ensuite à prepareVideo, une fois le fichier choisi.
let pret = null;
export function unlockVideo() {
  try {
    pret?.ctx.close().catch(() => {});
    const video = document.createElement('video');
    video.playsInline = true;
    video.load();
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume().catch(() => {});
    pret = { video, ctx };
  } catch (e) {
    pret = null;
  }
}

// Lance la lecture avec le son. Si le téléphone la bloque (pas de toucher récent), on demande un
// toucher à l'utilisateur : demanderToucher(lancer) doit appeler lancer() pendant ce toucher.
async function lire(video, ctx, demanderToucher) {
  try {
    await video.play();
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 500))]);
    if (ctx.state === 'running') return;
    video.pause();
    video.currentTime = 0;
  } catch (err) {
    if (err?.name !== 'NotAllowedError') throw err;
  }
  if (!demanderToucher) throw new Error('Lecture de la vidéo bloquée');
  await demanderToucher(() => {
    ctx.resume().catch(() => {});
    return video.play();
  });
}

/**
 * Aperçu et durée d'une vidéo, sans la rejouer (vidéo préparée par l'appli Android, 23/12) : { thumb, duration }.
 */
export async function apercuVideo(file, maxSeconds = MAX_SECONDS) {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await waitFor(video, 'loadedmetadata');
    if (!video.videoWidth) throw new Error('image de la vidéo illisible'); // seul le son est lu : la vidéo prête donnera l'image
    const duration = Number.isFinite(video.duration) ? Math.min(video.duration, maxSeconds) : maxSeconds;
    const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth || 1, video.videoHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(((video.videoWidth || 2) * scale) / 2) * 2;
    canvas.height = Math.round(((video.videoHeight || 2) * scale) / 2) * 2;
    video.currentTime = Number.isFinite(video.duration) ? Math.min(0.5, duration / 2) : 0.1;
    await waitFor(video, 'seeked');
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return { thumb: canvas.toDataURL('image/jpeg', 0.7), duration };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Renvoie { blob, mime, thumb, duration }. onProgress(secondes traitées, durée totale).
 * onThumb(image, largeur, hauteur) : appelé dès que l'aperçu est prêt, avant le traitement.
 * Le traitement se fait en temps réel : une vidéo de 20 s prend environ 20 s.
 */
export async function prepareVideo(file, onProgress, maxSeconds = MAX_SECONDS, demanderToucher = null, onThumb = null) {
  const url = URL.createObjectURL(file);
  const debloque = pret && pret.ctx.state !== 'closed' ? pret : null;
  pret = null;
  const video = debloque?.video || document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  await waitFor(video, 'loadedmetadata');
  // Le navigateur ne sait lire que le son (vidéo d'iPhone sur un vieil ordinateur) : Mamie aurait reçu une image vide.
  if (!video.videoWidth) {
    URL.revokeObjectURL(url);
    debloque?.ctx.close().catch(() => {});
    throw new Error('image de la vidéo illisible');
  }

  // Certaines vidéos (WebM) n'indiquent pas leur durée : on mesure pendant la lecture.
  const duration = Number.isFinite(video.duration) ? Math.min(video.duration, maxSeconds) : maxSeconds;
  let played = 0;
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((video.videoWidth * scale) / 2) * 2;
  canvas.height = Math.round((video.videoHeight * scale) / 2) * 2;
  const ctx = canvas.getContext('2d');

  // Aperçu pour le fil et la tablette.
  video.currentTime = Number.isFinite(video.duration) ? Math.min(0.5, duration / 2) : 0.1;
  await waitFor(video, 'seeked');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const thumb = canvas.toDataURL('image/jpeg', 0.7);
  onThumb?.(thumb, canvas.width, canvas.height); // l'image de la vidéo, montrée pendant la préparation
  video.currentTime = 0;
  await waitFor(video, 'seeked');

  // Image (canvas) + son (Web Audio, sans passer par le haut-parleur) -> enregistreur.
  const stream = canvas.captureStream(25);
  const audioCtx = debloque?.ctx || new (window.AudioContext || window.webkitAudioContext)();
  const source = audioCtx.createMediaElementSource(video);
  const dest = audioCtx.createMediaStreamDestination();
  source.connect(dest);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

  const mimeType = pickMime();
  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 1_100_000,
    audioBitsPerSecond: 64_000,
  });
  const parts = [];
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const stopped = new Promise((resolve) => { recorder.onstop = resolve; });

  let done = false;
  let annulee = false;
  const draw = () => {
    if (done) return;
    if (enPause && !annulee) { setTimeout(draw, 250); return; } // sur l'accueil du téléphone : on attend le retour
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    played = Math.max(played, video.currentTime);
    // onProgress qui renvoie false : la personne a annulé (feuille fermée), on arrête tout de suite.
    if (onProgress?.(Math.min(video.currentTime, duration), Number.isFinite(video.duration) ? duration : maxSeconds) === false) annulee = true;
    if (annulee || video.currentTime >= duration || video.ended) {
      done = true;
      video.pause();
      recorder.stop();
      return;
    }
    // requestAnimationFrame s'arrête si la page passe en arrière-plan : on garde un minuteur (lent : tout est en pause).
    if (document.hidden) setTimeout(draw, 250); else requestAnimationFrame(draw);
  };

  // Partie sur l'accueil du téléphone pendant la préparation (Tanguy, 13/12) : le téléphone ralentit ou arrête une
  // page qu'on ne regarde plus, la vidéo aurait gardé des images figées, ou la préparation serait restée bloquée.
  // Elle se met donc en pause, et reprend là où elle en était au retour dans Papote. Si le téléphone ne laisse pas
  // repartir la lecture tout seul (iPhone), on redemande un toucher, comme au début.
  let enPause = false;
  const reprendre = async () => {
    try {
      audioCtx.resume?.().catch(() => {});
      await video.play();
    } catch (err) {
      if (err?.name !== 'NotAllowedError' || !demanderToucher) throw err;
      await demanderToucher(() => { audioCtx.resume?.().catch(() => {}); return video.play(); });
    }
  };
  const surVisibilite = () => {
    if (done) return;
    if (document.hidden && !enPause) {
      enPause = true;
      video.pause();
      if (recorder.state === 'recording') recorder.pause();
    } else if (!document.hidden && enPause) {
      enPause = false;
      reprendre().then(() => {
        if (done) return;
        if (recorder.state === 'paused') recorder.resume();
      }).catch(() => { annulee = true; draw(); }); // impossible de repartir : arrêtée, la feuille le dit
    }
  };
  document.addEventListener('visibilitychange', surVisibilite);

  // Papote quittée avant le début : la préparation attend le retour (sinon, 4 images par seconde).
  while (document.hidden) await new Promise((r) => { document.addEventListener('visibilitychange', r, { once: true }); });
  await lire(video, audioCtx, demanderToucher);
  // Le téléphone l'a mise en pause tout seul (appel du téléphone en bandeau, Siri, casque débranché) : la préparation
  // restait bloquée au même point sans fin (31/12). Elle repart d'elle-même, ou au retour dans Papote.
  video.addEventListener('pause', () => {
    if (done || annulee || enPause || video.ended) return;
    enPause = true;
    if (recorder.state === 'recording') recorder.pause();
    setTimeout(surVisibilite, 800);
  });
  recorder.start(500);
  // Vidéo abîmée en son milieu : la lecture s'arrête net, l'anneau restait bloqué sans fin. Arrêtée, la feuille le dit (1/01).
  const abimee = () => { if (!done) { annulee = true; draw(); } };
  video.addEventListener('error', abimee);
  if (video.error) abimee(); else draw();
  await stopped;
  document.removeEventListener('visibilitychange', surVisibilite);

  audioCtx.close();
  URL.revokeObjectURL(url);
  if (annulee) {
    video.removeAttribute('src');
    video.load();
    const err = new Error('préparation annulée');
    err.name = 'AbortError';
    throw err;
  }
  const mime = (recorder.mimeType || mimeType || 'video/webm').split(';')[0];
  return { blob: new Blob(parts, { type: mime }), mime, thumb, duration: Math.max(1, Math.round(Math.min(played, duration))) };
}
