// Renfort de la voix envoyée à la tablette (Tanguy, 20-21/12 : Mamie entend mal, même au volume des appels à 100 %).
// Fait ICI, sur le téléphone du proche, et pas sur la tablette : là-bas, rendre muet le lecteur de l'appel coupe aussi
// le son reçu (Chromium met la voie distante à zéro), Mamie n'aurait plus rien entendu (parcours-mamie, 21/12).
//
// Le micro passe, APRÈS l'anti-écho et l'anti-bruit du navigateur, par :
//   1. les graves coupés sous 120 Hz (ronflements, vent, moteur) ;
//   2. les aigus de la parole relevés (+5 dB vers 3 kHz : les consonnes, qu'une oreille âgée perd en premier) ;
//   3. le renfort (+6 dB) SEULEMENT quand quelqu'un parle : pendant les silences, le bruit de fond n'est pas remonté
//      (Tanguy, 21/12 : « ça risque pas de rajouter le bruit de fond ? ») ;
//   4. un limiteur : jamais de grésillement.
// Sécurité : la voix renforcée ne part que si le circuit tourne vraiment. S'il ne démarre pas ou s'arrête (Safari qui
// suspend le son, appel téléphonique qui interrompt), c'est le micro d'origine qui repart, tel quel : jamais de silence.

const GRAVES_HZ = 120;
const AIGUS_HZ = 3000;
const AIGUS_DB = 5;
const RENFORT = 2; // +6 dB pendant la parole
const SEUIL_PAROLE = 0.006; // RMS (≈ -44 dBFS) : au-dessus, quelqu'un parle ; le bruit résiduel après l'anti-bruit est bien en dessous
const TENUE_MS = 350; // le renfort reste un instant après la dernière syllabe (pas de « pompage » entre les mots)
const PAS_MS = 20;

export function renforcerVoix(sender, micro) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!sender || !micro || !AC) return null;
  let ctx;
  let source = null;
  let brut = micro;
  let fini = false;
  let envoyee = null; // la piste réellement donnée au sender
  try {
    ctx = new AC();
  } catch (e) {
    return null;
  }
  let graph;
  try {
    const graves = ctx.createBiquadFilter();
    graves.type = 'highpass';
    graves.frequency.value = GRAVES_HZ;
    const aigus = ctx.createBiquadFilter();
    aigus.type = 'peaking';
    aigus.frequency.value = AIGUS_HZ;
    aigus.Q.value = 0.8;
    aigus.gain.value = AIGUS_DB;
    const mesure = ctx.createAnalyser();
    mesure.fftSize = 512;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    const limiteur = ctx.createDynamicsCompressor();
    limiteur.threshold.value = -6;
    limiteur.knee.value = 3;
    limiteur.ratio.value = 20;
    limiteur.attack.value = 0.002;
    limiteur.release.value = 0.2;
    const sortie = ctx.createMediaStreamDestination();
    graves.connect(aigus);
    aigus.connect(mesure);
    aigus.connect(gain);
    gain.connect(limiteur);
    limiteur.connect(sortie);
    graph = { entree: graves, mesure, gain, piste: sortie.stream.getAudioTracks()[0] };
  } catch (e) {
    ctx.close().catch(() => {});
    return null;
  }

  const brancher = (piste) => {
    if (source) { try { source.disconnect(); } catch (e) { /* déjà débranchée */ } }
    source = null;
    try {
      source = ctx.createMediaStreamSource(new MediaStream([piste]));
      source.connect(graph.entree);
    } catch (e) { source = null; }
  };

  // Quelle piste part : la renforcée si le circuit tourne, sinon le micro d'origine. Micro coupé par le proche
  // (bouton Micro : « enabled » de la piste envoyée) : la piste qui prend le relais reste coupée.
  const envoyer = () => {
    if (fini) return;
    const ok = ctx.state === 'running' && source;
    const voulue = ok ? graph.piste : brut;
    if (sender.track === voulue) { envoyee = voulue; return; }
    if (sender.track) voulue.enabled = sender.track.enabled;
    envoyee = voulue;
    sender.replaceTrack(voulue).catch(() => {});
  };

  // Porte de parole : renfort quand le niveau dépasse le seuil, retour doux à 1 (pas de renfort) dans les silences.
  const buf = new Float32Array(graph.mesure.fftSize);
  let derniereParole = 0;
  const minuterie = setInterval(() => {
    if (fini || ctx.state !== 'running') return;
    graph.mesure.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    const rms = Math.sqrt(s / buf.length);
    const maintenant = performance.now();
    if (rms > SEUIL_PAROLE) derniereParole = maintenant;
    const cible = maintenant - derniereParole < TENUE_MS ? RENFORT : 1;
    // Montée rapide (début des mots), descente lente (pas de souffle qui « respire »).
    graph.gain.gain.setTargetAtTime(cible, ctx.currentTime, cible > 1 ? 0.01 : 0.15);
  }, PAS_MS);

  brancher(brut);
  ctx.onstatechange = envoyer;
  if (ctx.resume) ctx.resume().then(envoyer, () => {});
  envoyer();

  return {
    // Nouveau micro (retour d'arrière-plan sur iPhone) : il passe par le même circuit.
    remplacer(neuf) {
      if (fini || !neuf) return;
      brut = neuf;
      graph.piste.enabled = neuf.enabled; // l'appelant a déjà réglé neuf.enabled (micro coupé ou non)
      brancher(neuf);
      if (ctx.state === 'running' && source) { envoyer(); return; }
      // Pas de circuit en marche : le nouveau micro part tel quel, comme avant.
      envoyee = neuf;
      sender.replaceTrack(neuf).catch(() => {});
    },
    // Pour les essais : la voix part-elle renforcée ?
    actif: () => envoyee === graph.piste,
    arreter() {
      if (fini) return;
      fini = true;
      clearInterval(minuterie);
      ctx.onstatechange = null;
      try { graph.piste.stop(); } catch (e) { /* déjà arrêtée */ }
      ctx.close().catch(() => {});
    },
  };
}
