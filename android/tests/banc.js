// Banc d'essai des écrans de la tablette (tablette.html) dans un vrai navigateur, sans tablette :
// la page est servie depuis android/app/src/main/assets, l'app Android est remplacée par une
// imitation (window.PapoteAndroid) qui note chaque appel, et l'heure est pilotée (page.clock).
// Utilisé par ecrans.test.js. Lancement : node --test android/tests/
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ASSETS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
const PHOTO = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png'));
const ORIGIN = 'https://appassets.androidplatform.net';
const FAUX_FIREBASE = fs.readFileSync(path.join(__dirname, 'faux-firebase.js'));

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.wasm': 'application/wasm',
};

// Imitation de l'app Android, posée avant le chargement de la page.
function imitation(etat) {
  window.__etat = etat;
  window.__appels = [];
  const note = (nom) => (...args) => { window.__appels.push({ nom, args }); };
  window.PapoteAndroid = {
    ready: note('ready'), markSeen: note('markSeen'), sendHeart: note('sendHeart'), reply: note('reply'),
    playVoice: note('playVoice'), playVideo: note('playVideo'), playVideoAt: note('playVideoAt'), stopVideo: note('stopVideo'),
    stopVoice: note('stopVoice'), setSleep: note('setSleep'), setDim: note('setDim'), realtime: note('realtime'),
    changed: note('changed'), morePhotos: note('morePhotos'), touched: note('touched'), seen: note('seen'),
    ackReminder: note('ackReminder'), seenReminder: note('seenReminder'), alert: note('alert'),
    carillonStop: note('carillonStop'), carillonRetour: note('carillonRetour'), carillonEnCours: () => false, fenetre: (o) => { window.__fenetre = o; },
    getCode: () => window.__etat.code || null,
    identite: () => JSON.stringify(window.__etat.identite || {}),
    // « Éteindre pour le colis » : etat.batterie (64 par défaut), refusé sous 50 % ou si etat.identite.famille.
    eteindrePourColis: () => {
      const b = window.__etat.batterie == null ? 64 : window.__etat.batterie;
      window.__appels.push({ nom: 'eteindrePourColis', args: [] });
      if ((window.__etat.identite || {}).famille) return JSON.stringify({ ok: false, raison: 'famille', batterie: b });
      return JSON.stringify(b < 50 ? { ok: false, raison: 'batterie', minimum: 50, batterie: b } : { ok: true, minutes: 10, batterie: b, branchee: !!window.__etat.branchee });
    },
    annulerExtinction: note('annulerExtinction'),
    callsAccount: () => JSON.stringify(window.__etat.code ? { email: 'tablette-appels-essai@tablettes.papote-famille.web.app', password: 'secret' } : {}),
    meteoSearch: () => '[]', meteoChoose: (...args) => { window.__appels.push({ nom: 'meteoChoose', args }); window.__etat.ville = args[0]; },
    meteoVille: () => window.__etat.ville || '', meteoChercher: note('meteoChercher'), meteoSkip: note('meteoSkip'),
    wifiScan: () => JSON.stringify(window.__etat.reseaux || []), wifiConnect: (...args) => { window.__appels.push({ nom: 'wifiConnect', args }); return true; },
    speak: note('speak'), speakGuide: note('speakGuide'), stopSpeaking: note('stopSpeaking'),
    checkUpdate: note('checkUpdate'),
    // App Check (etat.appCheck = { ageMin, renouvelle, muet }) : jeton gardé par « Android », vieux de ageMin minutes
    // sur 60 ; appCheckRenouveler en donne un neuf 800 ms plus tard (renouvelle), prévient sans jeton neuf (serveur
    // injoignable), ou ne répond jamais (muet). Sans etat.appCheck : tablette sans clé, comme avant.
    hasAppCheckKey: () => !!window.__etat.appCheck,
    appCheckToken: () => {
      const a = window.__etat.appCheck;
      if (!a) return '';
      window.__appels.push({ nom: 'appCheckToken', args: [] });
      if (a.jeton === undefined) a.jeton = a.ageMin === null ? null : window.__jetonAppCheck(a.ageMin);
      return a.jeton && a.jeton.expireTimeMillis > Date.now() ? JSON.stringify(a.jeton) : '';
    },
    appCheckRenouveler: () => {
      const a = window.__etat.appCheck;
      window.__appels.push({ nom: 'appCheckRenouveler', args: [] });
      if (a.muet) return;
      setTimeout(() => {
        if (a.renouvelle) a.jeton = window.__jetonAppCheck(0);
        window.Papote.onAppCheck();
      }, 800);
    },
    firestoreDatabase: () => 'eu', isCharging: () => window.__etat.secteur !== false,
    niveauBatterie: () => (window.__etat.niveau == null ? -1 : window.__etat.niveau), // % ; -1 = illisible
    wifiStatus: () => JSON.stringify(window.__etat.reseau || { wifi: 'Box', internet: true, mobile: false, sim: false }),
    pushReady: () => !!window.__etat.push,
    // Secours du push (SecoursPush.java) : etat.modeReseau = 'push' | 'direct' | 'bride' ; sans lui, comme l'ancien pont.
    modeReseau: () => window.__etat.modeReseau || (window.__etat.push ? 'push' : 'direct'),
    // Heure d'un serveur (Horloge.java) : etat.ecartHeure en ms (serveur − tablette) ; absent = aucun serveur n'a répondu.
    ecartHeure: () => (window.__etat.ecartHeure === undefined ? '' : String(window.__etat.ecartHeure)),
    simBudget: () => JSON.stringify(window.__etat.forfait || { plafondMo: 1000, consoMo: 0, niveau: 0, sim: false, cycleDebut: '2026-10-01' }),
    logError: note('logError'), logAppel: note('logAppel'), sosSignaler: note('sosSignaler'), sosRetard: (...args) => { window.__appels.push({ nom: 'sosRetard', args }); return !window.__etat.sosRetardKo; }, wifiDone: note('wifiDone'),
    chercherFamille: note('chercherFamille'), eteindreEcran: note('eteindreEcran'),
    welcomeBack: note('welcomeBack'), welcomeSeen: note('welcomeSeen'),
    // « Bonjour » à l'entrée dans la famille (etat.bonjour) ; bonjourDit l'oublie, comme Android.
    bonjourADire: () => !!window.__etat.bonjour,
    bonjourDit: () => { window.__appels.push({ nom: 'bonjourDit', args: [] }); window.__etat.bonjour = false; },
    testSon: note('testSon'), arreterSon: note('arreterSon'), getPairing: () => null, ring: note('ring'), inCall: note('inCall'),
    // Appels par la carte SIM (etat.telephone : la tablette sait téléphoner) ; phoneCall renvoie false avec etat.telephoneKo,
    // phoneHangup avec etat.raccrocherKo (plus d'appel côté Android) ; phoneState lit etat.appelGsm.
    phoneReady: () => !!window.__etat.telephone,
    phoneSlowNetwork: () => !!window.__etat.reseauLent, // appel passé en 2G ou 3G
    phoneCall: (...args) => { window.__appels.push({ nom: 'phoneCall', args }); return !window.__etat.telephoneKo; },
    // Le 15 (ap16) : même réglage que phoneCall.
    phoneEmergency: (...args) => { window.__appels.push({ nom: 'phoneEmergency', args }); return !window.__etat.telephoneKo; },
    sosDemarre: note('sosDemarre'),
    phoneAnswer: note('phoneAnswer'), phoneHangup: (...args) => { window.__appels.push({ nom: 'phoneHangup', args }); return !window.__etat.raccrocherKo; }, sendSms: (...args) => { window.__appels.push({ nom: 'sendSms', args }); return !window.__etat.smsKo; },
    // SMS d'alerte du SOS (18/12) : compté comme « sendSms » ; son accusé vient de __etat.smsEtat (« attente »,
    // « parti », « echec »), sinon « parti », ou « echec » si smsKo.
    sendSmsSos: (...args) => { window.__appels.push({ nom: 'sendSms', args, sos: true }); return !window.__etat.smsKo; },
    smsSosEtat: () => window.__etat.smsEtat || (window.__etat.smsKo ? 'echec' : 'parti'),
    phoneState: () => JSON.stringify(window.__etat.appelGsm || {}), phoneNumbers: () => '[]',
    qrCode: () => 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    // Chien de garde (Gardien.java) et garde-fous de la page.
    pouls: note('pouls'), gardeFou: note('gardeFou'),
    // Redémarrage à la main (volume bas tenu 10 s) : redemarrer renvoie false avec etat.redemarrageKo.
    redemarrageAffiche: note('redemarrageAffiche'), redemarrageNon: note('redemarrageNon'),
    redemarrer: (...args) => { window.__appels.push({ nom: 'redemarrer', args }); return !window.__etat.redemarrageKo; },
    sosEnCours: (o) => { window.__sosEnCours = o; },
  };
  // Jeton App Check comme celui du serveur : un JWT d'une heure, émis il y a ageMin minutes (iat dans le jeton).
  window.__jetonAppCheck = (ageMin) => {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const iat = Math.floor(Date.now() / 1000) - ageMin * 60;
    return { token: `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iat, exp: iat + 3600 })}.signature`, expireTimeMillis: (iat + 3600) * 1000 };
  };
  // Caméra : window.__visage() fait « voir » un visage à toutes les surveillances en cours.
  window.__surveillances = new Set();
  // etat.cameraEnvoisSeule : le coup d'œil de l'accueil (lookForPresence, 30 s toutes les 15 minutes) et le guet d'une
  // photo jamais vue sur l'accueil ou dans le diaporama (guetterVu, 20/12, essayé dans visage-diaporama.test.js) ne sont
  // pas comptés, pour mesurer la caméra des envois et des rappels seule (affichage.test.js, endurance.test.js).
  // Sauf avec etat.visage = 'faux' : la vraie surveillance d'appels.js, et rien avant qu'il soit chargé (comme sur la tablette).
  if (etat.visage !== 'faux') window.papoteWatchPresence = (onSeen) => {
    if (etat.cameraEnvoisSeule && /lookForPresence|guetterVu/.test(new Error().stack)) return () => {};
    const w = { onSeen };
    window.__surveillances.add(w);
    return () => window.__surveillances.delete(w);
  };
  window.__visage = () => { [...window.__surveillances].forEach((w) => w.onSeen()); };
  // Les sons de la page (voix MP3) : lecture simulée, finie aussitôt.
  window.Audio = function (src) {
    const a = { src, paused: true, onended: null, onerror: null };
    a.play = () => { a.paused = false; window.__appels.push({ nom: 'audio', args: [src] }); setTimeout(() => a.onended && a.onended(), 10); return Promise.resolve(); };
    a.pause = () => { a.paused = true; };
    return a;
  };
  window.addEventListener('error', (e) => { window.__appels.push({ nom: 'erreurJS', args: [String(e.message)] }); });
}

// Détecteur de visage imité (etat.visage = 'faux'), à la place de assets/visage/vision_bundle.js.
const FAUX_VISAGE = `
export const FaceDetector = {
  createFromOptions: async () => {
    window.__detecteurs = (window.__detecteurs || 0) + 1;
    if (window.__etat.visageRetenu) await new Promise((r) => { window.__lacherVisage = r; });
    if (window.__etat.visageKo) throw new Error('détecteur imité : en panne');
    // etat.visageCasse : la prochaine image fait tomber CE détecteur, qui refuse ensuite toutes les images (comme le
    // vrai après une seule erreur : « Graph has errors ») ; un détecteur refait marche. etat.visageLargeur : largeur du
    // visage vu, en fraction de l'image (la moitié par défaut).
    let mort = false;
    return {
      close: () => { window.__detecteursFermes = (window.__detecteursFermes || 0) + 1; },
      detectForVideo: (image) => {
        if (window.__etat.visageCasse) { window.__etat.visageCasse = false; mort = true; }
        if (mort) throw new Error('INVALID_ARGUMENT: Graph has errors (détecteur imité)');
        const l = window.__etat.visageLargeur || 0.5;
        // etat.visageRythme = [vus, ratés] : visage vu « vus » images de suite, puis raté « ratés » images, et ainsi de suite.
        const r = window.__etat.visageRythme;
        window.__images = (window.__images || 0) + 1;
        if (r && window.__images % (r[0] + r[1]) >= r[0]) return { detections: [] };
        // etat.visageNote : la note que le détecteur donne à ce visage (0,9 par défaut : un vrai visage bien en face).
        // etat.visageCentre = [x, y] : où est le milieu du visage, en fractions de l'image (sans lui : collé en haut à gauche).
        const c = window.__etat.visageCentre;
        const ox = c ? (c[0] - l / 2) * image.width : 0;
        const oy = c ? (c[1] - l / 2) * image.height : 0;
        return { detections: window.__etat.visageVu ? [{ boundingBox: { originX: ox, originY: oy, width: image.width * l, height: image.height * l }, categories: [{ score: window.__etat.visageNote || 0.9 }] }] : [] };
      },
    };
  },
};
`;

// Ouvre la page à l'heure donnée (heure de Paris). etat : { reseau, secteur, firebase, code, appelsKo }.
async function ouvrir(heure = '2026-10-26T10:00:00', etat = {}) {
  // Caméra et micro imités par Chromium (mire et bip) pour les appels.
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const context = await browser.newContext({ viewport: etat.ecran || { width: 1280, height: 800 }, timezoneId: 'Europe/Paris', locale: 'fr-FR', permissions: ['camera', 'microphone'] });
  const page = await context.newPage();
  // Horloge arrêtée : elle n'avance que par avancer / patienter / fastForward. Laissée « au fil du vrai temps »
  // (install seul), Playwright la fait aussi avancer en tâche de fond, et cette boucle peut la RAMENER EN ARRIÈRE
  // (jusqu'à 2 s mesurées) quand elle finit après un avancer : un décompte du SOS démarré juste avant reculait
  // alors hors de avancer(5100) (CI du lot 19-11d, delais-appel « double appui », 19/11).
  const debut = new Date(heure + '+01:00');
  await page.clock.install({ time: new Date(debut.getTime() - 1000) });
  await page.clock.pauseAt(debut);
  await page.addInitScript(imitation, etat);
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    // Firebase imité (etat.firebase) : appels.js tourne sur une base en mémoire (faux-firebase.js).
    // etat.appCheck : le VRAI firebase-app et firebase-app-check, ceux rangés dans la tablette (assets/vendor/firebase),
    // pour rejouer son renouvellement de jeton tel qu'il tourne sur la tablette ; le reste reste imité.
    const sdk = url.origin === ORIGIN && url.pathname.startsWith('/vendor/firebase/');
    const vrai = etat.appCheck && /\/firebase-app(-check)?\.js$/.test(url.pathname);
    if (etat.firebase && sdk && !vrai && !etat.vraiSdk) { // etat.vraiSdk : tout le vrai SDK rangé dans la tablette (externe.test.js)
      return route.fulfill({ body: FAUX_FIREBASE, contentType: 'text/javascript' });
    }
    // etat.appelsKo : appels.js ne peut pas démarrer (avant le 09/12 : Firebase chargé d'internet, injoignable). Firebase
    // est maintenant rangé dans la tablette : on imite un SDK illisible pour garder l'essai du rechargement unique.
    if (etat.appelsKo && sdk) return route.fulfill({ status: 404, body: '' });
    if (url.origin !== ORIGIN) { (etat.sorties || (etat.sorties = [])).push(url.href); return route.abort(); } // internet : jamais pendant les essais, et noté
    // etat.appelsRetard : appels.js (qui tient la caméra) arrive ce temps-là (ms, vrai temps) après le reste de la page.
    if (url.pathname === '/appels.js' && etat.appelsRetard) await new Promise((r) => setTimeout(r, etat.appelsRetard));
    // Essais des écrans seuls : appels.js remplacé par un module vide (la caméra est imitée plus haut),
    // sauf pour imiter des appels qui ne se chargent pas (etat.appelsKo).
    if (url.pathname === '/appels.js' && !etat.firebase && !etat.appelsKo) return route.fulfill({ body: '', contentType: 'text/javascript' });
    // Détection de visage rangée dans la tablette (assets/visage/, 09/12) : pas chargée pendant les essais, comme
    // quand elle venait d'internet (jamais joint ici). La vraie détection « voit » un visage dans la caméra imitée de
    // Chromium (mire verte) et décrocherait toute seule en pleine sonnerie. etat.visage = true pour l'essayer.
    if (url.pathname.startsWith('/visage/') && !etat.visage) return route.fulfill({ status: 404, body: '' });
    // etat.visage = 'faux' : la vraie surveillance d'appels.js (caméra imitée, minuteries, partage entre un envoi et un
    // rappel), mais un détecteur imité qui voit un visage quand l'essai le dit (b.etat({ visageVu: true })). Avec
    // etat.visageRetenu, il ne finit de se préparer qu'à window.__lacherVisage() ; avec etat.visageKo, il ne démarre pas.
    // etat.visageCasse, etat.visageLargeur, etat.visageRythme et etat.visageNote : voir FAUX_VISAGE.
    if (url.pathname === '/visage/vision_bundle.js' && etat.visage === 'faux') return route.fulfill({ body: FAUX_VISAGE, contentType: 'text/javascript' });
    if (url.pathname.startsWith('/photos/')) return route.fulfill({ body: PHOTO, contentType: 'image/png' });
    const file = path.join(ASSETS, decodeURIComponent(url.pathname));
    if (!file.startsWith(ASSETS) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  await page.goto(`${ORIGIN}/tablette.html`, etat.appelsRetard ? { waitUntil: 'domcontentloaded' } : {}); // sans attendre appels.js retardé
  const banc = {
    page,
    fermer: () => browser.close(),
    appels: (nom) => page.evaluate((n) => window.__appels.filter((a) => !n || a.nom === n), nom),
    vider: () => page.evaluate(() => { window.__appels = []; }),
    // Message d'Android vers la page (comme MainActivity.callPage).
    android: (fonction, donnees) => page.evaluate(([f, d]) => window.Papote[f](d), [fonction, donnees]),
    visible: (sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none'; }, sel),
    texte: (sel) => page.evaluate((s) => ((document.querySelector(s) || {}).textContent || '').replace(/\u00a0/g, ' '), sel),
    toucher: (sel) => page.evaluate((s) => document.querySelector(s).click(), sel),
    avancer: (ms) => page.clock.runFor(ms),
    // Heure de la page ET vrai temps qui passe : pour la caméra, le micro et WebRTC, qui ne suivent pas l'horloge imitée.
    patienter: async (ms) => {
      for (let t = 0; t < ms; t += 250) { await page.clock.runFor(250); await new Promise((r) => setTimeout(r, 60)); }
    },
    etat: (e) => page.evaluate((x) => Object.assign(window.__etat, x), e),
    // Base Firebase imitée (avec etat.firebase).
    ecrire: (chemin, donnees) => page.evaluate(([c, d]) => window.__fs.ecrire(c, d), [chemin, donnees]),
    lire: (chemin) => page.evaluate((c) => window.__fs.lire(c), chemin),
    effacer: (chemin) => page.evaluate((c) => window.__fs.effacer(c), chemin),
  };
  await banc.avancer(100);
  return banc;
}

// Un envoi tel que Sync.publishPosts le donne à la page.
let n = 0;
function envoi(champs = {}) {
  n++;
  return {
    id: `envoi${n}`, type: 'photo', text: '', authorName: 'Julie', authorUid: 'julie', createdAt: Date.parse('2026-10-26T09:00:00+01:00') + n * 60000,
    seen: false, hearts: 0, image: `${ORIGIN}/photos/envoi${n}.jpg`, images: [], audio: null, video: null,
    voice: null, announce: null, duration: 0, ...champs,
  };
}

function lot(posts, champs = {}) {
  return {
    familyName: 'Mamie', familyCode: 'ABCD-2345', textSize: '', subscription: 'actif',
    options: { lecture: true, sos: true, meteo: true, rappelsAccueil: true },
    veille: { active: true, de: 23 * 60, a: 7 * 60 }, posts, ...champs, // en minutes, comme Sync.java
  };
}

module.exports = { ouvrir, envoi, lot, ORIGIN };
