// Les gestes d'un proche dans l'app famille, faits dans la vraie page (clics, saisie, fichiers choisis),
// et les fichiers de test (photos, vidéo) fabriqués par le navigateur.

const assert = require('node:assert');
const banc = require('./banc');

const { s, acteurs } = banc;

// ---------- Écrans ----------

/** L'écran affiché (id de la section visible : view-home, view-login…). */
async function vue(t) {
  return t.page.evaluate(() => [...document.querySelectorAll('main > section, #loading')]
    .filter((e) => !e.hidden).map((e) => e.id).join(','));
}

/** Attend que l'écran voulu soit affiché (et lui seul). */
async function attendreVue(t, id, delai = 20_000) {
  try {
    // Première ouverture sur ce téléphone : « Bienvenue sur Papote » (29/12), un toucher, puis la connexion.
    if (id === 'view-login') {
      const venue = await t.page.waitForFunction(() => ['view-login', 'view-bienvenue'].find((v) => { const e = document.getElementById(v); return e && !e.hidden; }), null, { timeout: delai });
      if (await venue.jsonValue() === 'view-bienvenue') await t.page.click('#bienvenue-ok');
    }
    await t.page.waitForFunction((v) => {
      const vues = [...document.querySelectorAll('main > section, #loading')].filter((e) => !e.hidden).map((e) => e.id);
      return vues.length === 1 && vues[0] === v;
    }, id, { timeout: delai });
  } catch (e) {
    throw new Error(`${t.memoireVide ? `${t.memoireVide}\n` : ''}[${t.nom}] écran ${id} attendu, affiché : ${await vue(t)}\n${t.console.slice(-15).join('\n')}`);
  }
  await verifierLargeur(t, id);
}

/**
 * Aucun écran plus large que le téléphone (bug du 27/10 : la page défilait de côté et le téléphone la dézoomait).
 * Contrôlé à chaque écran atteint ; un débordement est une erreur du scénario.
 */
async function verifierLargeur(t, ecran) {
  const d = await t.page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= W) return null;
    const fautif = [...document.querySelectorAll('body *')].find((el) => el.getBoundingClientRect().right > W + 1 && el.offsetParent !== null);
    return { large: document.documentElement.scrollWidth, W, fautif: fautif ? `${fautif.tagName.toLowerCase()}${fautif.id ? '#' + fautif.id : ''}${typeof fautif.className === 'string' && fautif.className ? '.' + fautif.className.trim().split(/\s+/).join('.') : ''}` : '?' };
  }).catch(() => null);
  if (d) t.erreurs.push(`[${t.nom}] écran ${ecran} plus large que le téléphone : ${d.large} px pour ${d.W} px (${d.fautif})`);
}

const visible = (t, selecteur) => t.page.locator(selecteur).filter({ visible: true });

/** Touche le bouton « OK », « Supprimer »… d'une fenêtre de l'app (ui.js). */
// `suite` : ce bouton ouvre une autre fenêtre (une deuxième question), que l'essai attend lui-même.
async function repondre(t, libelle, { fait: titre = null, suite = false } = {}) {
  const bouton = t.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: libelle }).first();
  await bouton.waitFor();
  // La fenêtre ignore un toucher à moins de 0,5 s et 40 px de celui qui l'a ouverte (double appui, ui.js DOUBLE_MS) :
  // Playwright, plus rapide qu'une main, pouvait tomber dedans (CI WebKit iPhone SE, 03/12 : « Mettre en pause » puis
  // « Pendant une semaine » 0,3 s après, 29 px plus bas). Comme une main : un seul toucher, au moins 0,52 s après le
  // précédent (noté par le banc, NOTER_TOUCHERS). S'il ne fait rien, l'essai reste rouge.
  await t.page.waitForFunction(() => performance.now() - (window.__dernierToucher ?? -Infinity) >= 520, null, { timeout: 2000 });
  await bouton.click();
  if (suite) return;
  if (titre) { await fait(t, titre); return; }
  // Fermée, ou l'action est en route dans la fenêtre, ou sa réponse y est (29/12).
  await t.page.waitForFunction(() => {
    const d = document.querySelector('.dialog-back');
    return !d || document.querySelector('.dialog-back:not(.closing) :is(.dialog[aria-busy=true], .dialog-fait, .dialog-sobre, .dialog-rate)');
  }).catch(() => {});
}
/** La réponse courte qui se referme seule (« Photo supprimée », réglage coupé) ; tablette hors ligne : « OK » à toucher. */
async function faitBref(t, titre) {
  const f = t.page.locator('.dialog-back:not(.closing) .dialog-fait', { hasText: titre });
  await f.waitFor({ timeout: 15_000 });
  if (!await f.evaluate((e) => e.classList.contains('bref'))) await repondre(t, 'OK');
  await t.page.locator('.dialog-back').first().waitFor({ state: 'detached' });
}
/** L'échec dans la fenêtre de l'action : « Réessayer » et « Fermer ». */
async function rate(t, motif) {
  await t.page.locator('.dialog-back:not(.closing) .dialog-rate', { hasText: motif }).waitFor({ timeout: 25_000 });
}
/** La réponse d'une action dans la fenêtre elle-même (24/12) : coche verte et titre, puis « OK ». */
async function fait(t, titre) {
  await t.page.locator('.dialog-back:not(.closing) .dialog-fait .dialog-title', { hasText: titre }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await t.page.locator('.dialog-back:not(.closing) .dialog-fait button:visible:not(.dialog-croix)').count(), 1, 'un seul bouton');
  // La fenêtre ignore un toucher dans la demi-seconde où elle change (ui.js, nouveauxDepuis) : le code part maintenant tout
  // seul, sans toucher juste avant (31/12). Comme une main : on lit, puis on touche.
  await t.page.waitForTimeout(550);
  await repondre(t, 'OK');
}

/**
 * Carte « à faire » compacte de l'accueil (Tanguy, 23/12) : un toucher l'ouvre en petite fenêtre (les deux boutons
 * d'avant). Comme une main : au moins 0,52 s après le toucher précédent, puis le temps que la fenêtre accepte un toucher
 * (ui.js ignore ceux qui suivent de trop près celui qui l'a ouverte). Rend la fenêtre.
 */
async function ouvrirCarte(t, selecteur) {
  await t.page.waitForFunction(() => performance.now() - (window.__dernierToucher ?? -Infinity) >= 520, null, { timeout: 2000 });
  await t.page.locator(selecteur).click();
  const fenetre = t.page.locator('.dialog-back:not(.closing) .dialog').first();
  await fenetre.waitFor();
  await t.page.waitForTimeout(550);
  return fenetre;
}
/** Sélecteur d'un bouton de la fenêtre ouverte, par son texte (pour doubleAppui). */
const boutonFenetre = (libelle) => `.dialog-back:not(.closing) .dialog button:has-text("${libelle}")`;

/** Texte de la fenêtre ouverte (notice, confirmation). */
async function texteFenetre(t) {
  // Action en route dans la fenêtre (29/12) : sa réponse d'abord.
  const d = t.page.locator('.dialog-back:not(.closing) .dialog:not([aria-busy=true])').first();
  await d.waitFor();
  // Safari (WebKit) perd, dans innerText, l'espace entre la question et sa suite (deux blocs en ligne, chacun sur sa
  // ligne) : « moment.Lui ». L'espace est bien dans la page ; on le remet pour lire la phrase telle qu'elle est écrite.
  return d.evaluate((el) => {
    // Explication en plusieurs petits paragraphes (14/12) : rendue en une seule phrase suivie, comme elle est écrite.
    // L'adresse e-mail montrée seule sur sa ligne (askConfirm(…, adresse)) fait partie du message : gardée (WebKit, 14/12).
    const t = el.innerText, p = el.querySelector('.dialog-msg'), q = el.querySelector('.dialog-q'), s = [...el.querySelectorAll('.dialog-adresse, .dialog-d')];
    // Étapes numérotées (14/12) : rendues « 1. … 2. … » à la suite, comme le message est écrit.
    const liste = el.querySelector('.dialog-etapes.numeros');
    const pas = [...el.querySelectorAll('.dialog-etapes.numeros li')].map((li, i) => `${i + 1}. ${li.querySelector('strong').textContent}`);
    let rendu = p && q ? t.replace(p.innerText, [q, ...s].map((e) => e.textContent).join(' ')) : t;
    if (liste) rendu = rendu.replace(liste.innerText, pas.join(' '));
    return rendu;
  });
}

// ---------- Fichiers ----------

let atelier = null; // une page qui fabrique les photos et vidéos de test

async function pageAtelier() {
  if (!atelier || atelier.page.isClosed()) atelier = await banc.telephone('atelier');
  // Pas d'erreur attendue ici : l'atelier n'est pas l'app.
  return atelier.page;
}

/** Une photo JPEG (largeur x hauteur), avec un dégradé et un texte pour la reconnaître. */
async function photo({ largeur = 1200, hauteur = 900, texte = 'Photo', nom = 'photo.jpg' } = {}) {
  const page = await pageAtelier();
  const base64 = await page.evaluate(async ({ largeur: l, hauteur: h, texte: tx }) => {
    const c = document.createElement('canvas');
    c.width = l; c.height = h;
    const g = c.getContext('2d');
    const d = g.createLinearGradient(0, 0, l, h);
    d.addColorStop(0, '#4f46e5'); d.addColorStop(1, '#fdfaf5');
    g.fillStyle = d; g.fillRect(0, 0, l, h);
    g.fillStyle = '#111'; g.font = `${Math.round(h / 8)}px sans-serif`; g.fillText(tx, l / 10, h / 2);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (const b of buf) bin += String.fromCharCode(b);
    return btoa(bin);
  }, { largeur, hauteur, texte });
  return { name: nom, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

/** Une petite vidéo WebM (secondes), filmée par le navigateur. */
// page : une page Chromium où fabriquer la vidéo (un téléphone Android ouvert même sous WebKit, android: true) ; le
// WebKit de Playwright (Linux) n'a pas MediaRecorder, l'atelier ne peut pas la fabriquer sous WebKit.
async function video({ secondes = 2, nom = 'video.webm', largeur = 320, hauteur = 240, page: dans = null } = {}) {
  const page = dans || await pageAtelier();
  const base64 = await page.evaluate(async ({ sec, l, h }) => {
    const c = document.createElement('canvas');
    c.width = l; c.height = h;
    const g = c.getContext('2d');
    const flux = c.captureStream(25);
    const rec = new MediaRecorder(flux, { mimeType: 'video/webm' });
    const parts = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    const fini = new Promise((r) => { rec.onstop = r; });
    rec.start(100);
    const debut = performance.now();
    await new Promise((r) => {
      const dessiner = () => {
        const t = (performance.now() - debut) / 1000;
        g.fillStyle = `hsl(${(t * 120) % 360} 70% 50%)`; g.fillRect(0, 0, l, h);
        g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.fillText(t.toFixed(1), l / 3, h / 2);
        if (t >= sec) r(); else setTimeout(dessiner, 40);
      };
      dessiner();
    });
    rec.stop();
    await fini;
    const buf = new Uint8Array(await new Blob(parts, { type: 'video/webm' }).arrayBuffer());
    let bin = '';
    for (const b of buf) bin += String.fromCharCode(b);
    return btoa(bin);
  }, { sec: secondes, l: largeur, h: hauteur });
  return { name: nom, mimeType: 'video/webm', buffer: Buffer.from(base64, 'base64') };
}

// ---------- Connexion ----------

async function codesEmail(email) {
  const au = banc.hote('FIREBASE_AUTH_EMULATOR_HOST');
  const r = await fetch(`http://${au.h}:${au.p}/emulator/v1/projects/${banc.PROJET}/oobCodes`);
  const { oobCodes = [] } = await r.json();
  return oobCodes.filter((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN' && !banc.liensDAvant.has(c.oobCode));
}

/** L'adresse où mène le lien de connexion d'un e-mail (le dernier fabriqué pour cette adresse, ou celui donné) : la
 *  page de Firebase renvoie vers l'adresse de retour choisie à la demande (« continueUrl », avec « adresse= » depuis le
 *  03/12, ou le lien d'invitation), en y ajoutant le code de connexion. */
function adresseDuLienMail(code) {
  let retour = new URL(new URL(code.oobLink).searchParams.get('continueUrl'));
  // L'e-mail d'invitation mène à l'appli en ligne (app.mapapote.fr) : ici, c'est celle du banc.
  if (retour.origin !== banc.origine) retour = new URL(retour.pathname + retour.search, banc.origine);
  for (const [k, v] of [['mode', 'signIn'], ['oobCode', code.oobCode], ['apiKey', 'cle-de-test'], ['lang', 'fr']]) retour.searchParams.set(k, v);
  return retour.href;
}

/** Le bouton d'un e-mail touché dans un navigateur qui n'a pas demandé le lien (autre navigateur, e-mail
 *  d'invitation, de commande) : la page montre « Entrer dans Papote » avec l'adresse, et ne se connecte qu'au toucher
 *  de « Se connecter » (14/12 : les messageries qui ouvrent chaque lien pour le vérifier l'useraient sinon). */
async function toucherLeLien(page, lien) {
  await page.goto(lien);
  await page.locator('#link-direct').waitFor({ state: 'visible', timeout: 20_000 });
  await page.click('#link-entrer');
}

/** Le lien d'invitation d'un e-mail, tel que l'appli le reçoit : « ?code=…&pour=… ». Depuis le 03/12 le bouton de
 *  l'e-mail est un lien de connexion de Firebase qui porte ce lien dans « continueUrl » ; avant (ou en secours), le
 *  lien est écrit en clair. Renvoie { code, pour, suite } (suite : tout ce qui suit le « ? »), ou null. */
function lienInvitation(texte) {
  const lire = (adresse) => {
    const u = new URL(adresse);
    const code = u.searchParams.get('code');
    if (!code || !/^[A-Z0-9-]+$/.test(code)) return null;
    u.searchParams.delete('lien'); // marque « lien de connexion » : sans objet quand on ouvre le lien sans se connecter
    return { code, pour: encodeURIComponent(u.searchParams.get('pour') || ''), suite: u.search.slice(1) };
  };
  for (const [adresse] of String(texte).matchAll(/https?:\/\/[^\s"<>]+/g)) {
    try {
      const u = new URL(adresse.replace(/&amp;/g, '&'));
      const retour = u.searchParams.get('continueUrl');
      const r = lire(retour || u.href);
      if (r) return r;
    } catch (e) { /* pas une adresse */ }
  }
  return null;
}

/** Secours de l'appli installée sur iPhone : le serveur n'envoie pas de code à 6 chiffres (serveur d'avant, ou e-mail
 *  de secours de Firebase) mais un lien, qui se colle dans l'appli. La demande part sans « code: true ». */
async function sansCode(t) {
  await t.page.route('**/lienConnexion', (r) => {
    const d = JSON.parse(r.request().postData() || '{}');
    if (d.data) delete d.data.code;
    return r.continue({ postData: JSON.stringify(d) });
  });
}

/** Le code à 6 chiffres du dernier e-mail « votre code Papote » reçu par cette adresse (null s'il n'y en a pas). */
function codeRecu(email) {
  const m = s.boite.filter((x) => x.a === email && /votre code Papote$/.test(x.sujet || ''));
  return m.length ? m[m.length - 1].sujet.replace(/\D/g, '').slice(0, 6) : null;
}

/** Ouvre l'app (adresse + paramètres éventuels, ex. « ?code=ABCD1234 »). */
async function ouvrir(t, suite = '') {
  await t.page.goto(`${banc.origine}/${suite}`);
}

/** La place d'un élément une fois qu'il ne bouge plus (glissement ou fondu fini) : rendue comme boundingBox(). Un
 *  toucher à des coordonnées mesurées pendant un mouvement tombe ailleurs que prévu. */
async function immobile(t, selecteur) {
  const place = await t.page.waitForFunction((s) => {
    const el = document.querySelector(s);
    if (!el || !el.offsetHeight) return false;
    const enRoute = (x) => x.getAnimations().some((a) => a.playState === 'running' || a.pending);
    for (let x = el; x; x = x.parentElement) if (enRoute(x)) { window.__place = null; return false; }
    const r = el.getBoundingClientRect();
    const ici = JSON.stringify([r.x, r.y, r.width, r.height]);
    // La même place pendant au moins 100 ms : le ResizeObserver a eu le temps de lancer son glissement.
    if (!window.__place || window.__place.s !== s || window.__place.ici !== ici) { window.__place = { s, ici, a: performance.now() }; return false; }
    return performance.now() - window.__place.a >= 100 && { x: r.x, y: r.y, width: r.width, height: r.height };
  }, selecteur);
  return place.jsonValue();
}

/** L'appli fermée sans prévenir (onglet fermé) ; le téléphone garde sa mémoire. t.page devient un onglet vide, où
 *  rouvrir Papote. L'onglet vide est ouvert AVANT de fermer l'autre. Le 07/12, sous WebKit (essai « Appli fermée
 *  pendant Envoi… d'une photo »), 4 ratés sur 23 : la mémoire entière du téléphone simulé a été trouvée vide après
 *  la réouverture (aucune clé localStorage, ni papote-envois ni copie de la base), ce que l'appli ne sait pas
 *  effacer. Cause dans le WebKit de Playwright probable, NON établie ; raté non revu ensuite (0 sur 88, avec ou
 *  sans ce geste). Pour que le prochain raté apporte la preuve : la mémoire est relevée juste avant la fermeture et
 *  tout au début de la page rouverte (avant le code de l'appli) ; vide alors qu'elle était pleine = essai en échec
 *  avec un message clair (t.memoireVide, repris par attendreVue). */
async function fermerAppli(t) {
  if (!t.releveOuverture) {
    t.releveOuverture = true;
    await t.context.addInitScript(() => {
      if (!/^https?:$/.test(location.protocol)) return;
      let cles = -1;
      try { cles = Object.keys(localStorage).length; } catch (e) { /* pas de stockage */ }
      window.__memoireOuverture = { cles, bases: indexedDB.databases().then((l) => l.map((d) => d.name), () => null) };
    });
  }
  const avant = await t.page.evaluate(() => (/^https?:$/.test(location.protocol) ? Object.keys(localStorage).length : 0)).catch(() => 0);
  const suivante = await t.context.newPage();
  await t.page.close();
  t.page = suivante;
  t.memoireVide = null;
  if (avant > 0) {
    suivante.once('domcontentloaded', async () => {
      const m = await suivante.evaluate(async () => {
        const o = window.__memoireOuverture;
        return o ? { cles: o.cles, bases: await o.bases } : null;
      }).catch(() => null);
      if (m && m.cles === 0 && !(m.bases || []).includes('papote-envois')) {
        t.memoireVide = `[${t.nom}] mémoire du téléphone simulé vide dès l'ouverture (${avant} clés avant la fermeture, 0 après, bases : ${(m.bases || []).join(', ') || 'aucune'}) : moteur d'essai, pas l'appli`;
        t.erreurs.push(t.memoireVide);
      }
    });
  }
  return suivante;
}

/** Ouverture par l'app Android (TWA) : Chrome met document.referrer = android-app://fr.mapapote.famille/,
 *  seule preuve que la page croit pour ?natif=, ?quitter=1… (web/js/push.js, launchFromAndroidApp). */
async function ouvrirParApp(t, suite = '') {
  await t.context.addInitScript(() => {
    Object.defineProperty(Document.prototype, 'referrer', { get: () => 'android-app://fr.mapapote.famille/', configurable: true });
  });
  await ouvrir(t, suite);
}

/** Connexion par lien e-mail, comme un proche : adresse tapée, lien reçu, lien touché. */
async function seConnecter(t, email, suite = '') {
  if (!t.page.url().startsWith(banc.origine)) await ouvrir(t, suite);
  await attendreVue(t, 'view-login');
  const avant = (await codesEmail(email)).length;
  await t.page.fill('#login-email', email);
  await t.page.click('#btn-email');
  await t.page.locator('#email-sent').waitFor({ state: 'visible' });
  assert.match(await t.page.locator('#email-sent-texte').innerText(), new RegExp(email.replace('.', '\\.')));
  let codes = [];
  for (let i = 0; i < 50 && codes.length <= avant; i++) {
    codes = await codesEmail(email);
    if (codes.length <= avant) await new Promise((r) => setTimeout(r, 100));
  }
  // Le lien de l'e-mail ramène sur l'app avec le code de connexion. Gardé (t.lienConnexion) : l'émulateur oublie un
  // code dès qu'il a servi, un lien rouvert plus tard (lien-connexion) ne se relit donc plus dans codesEmail.
  t.lienConnexion = adresseDuLienMail(codes[codes.length - 1]);
  await t.page.goto(t.lienConnexion);
  t.email = email;
}

/** Numéro de portable propre à chaque prénom (06 + 8 chiffres) : deux proches d'une famille n'ont jamais le même
 *  (Tanguy, 13/11 : un numéro déjà pris dans la famille est refusé). */
function telDe(prenom) {
  let h = 7;
  for (const c of String(prenom)) h = (h * 31 + c.codePointAt(0)) % 100_000_000;
  return `06${String(h).padStart(8, '0')}`;
}

/** La page de « Vos informations » affichée : 'prenom', 'photo', 'tel' ou 'anniv' (une question par page, 29/12). */
async function moiPage(t, page) {
  await attendreVue(t, 'view-moi');
  await t.page.locator(`#form-moi [data-moi="${page}"]`).waitFor({ state: 'visible' });
}
// Le « Continuer » de la page suivante est à la même place : l'appli ignore un double toucher (moins d'une demi-seconde).
const moiSuite = async (t) => {
  await t.page.waitForFunction(() => performance.now() - (window.__dernierToucher ?? -Infinity) >= 550, null, { timeout: 2000 });
  await t.page.click('#moi-suite');
};
async function choisirAnniv(t, jour = '12', mois = '5', annee = '1985') {
  await t.page.selectOption('#moi-jour', jour);
  await t.page.selectOption('#moi-mois', mois);
  await t.page.selectOption('#moi-annee', annee);
}

/** « Vos informations » : prénom et femme/homme, photo, numéro (et son code SMS), anniversaire ; une page chacun.
 *  tel '' : « Je n'en ai pas » ; sansPhoto : « Plus tard ». */
async function remplirMoi(t, { prenom, genre = 'femme', tel = telDe(prenom), jour, mois, annee, code = 'taper', sansPhoto = false }) {
  await moiPage(t, 'prenom');
  if (prenom != null) await t.page.fill('#moi-prenom', prenom);
  if (genre) await t.page.click(`#form-moi .genre-btn[data-genre="${genre}"]`); // null : « Une femme » coché d'office
  await moiSuite(t);
  await moiPage(t, 'photo');
  if (sansPhoto) await t.page.click('#moi-sans');
  else {
    await t.page.setInputFiles('#in-moi-gallery', await photo({ largeur: 800, hauteur: 800, texte: prenom || 'Moi' }));
    await t.page.locator('#moi-photo').waitFor({ state: 'visible' });
    await moiSuite(t);
  }
  await moiPage(t, 'tel');
  // Un même prénom = un même numéro (telDe) d'un essai à l'autre : le plafond de 5 SMS par numéro et par jour
  // (functions/code-telephone.js) serait vite atteint sur une seule journée d'essais. Chaque inscription repart à zéro.
  const avant = tel && code ? await effacerPlafondsSms() : null;
  if (tel) { await t.page.fill('#moi-tel', tel); await moiSuite(t); } else {
    if (sansPhoto) await t.page.waitForTimeout(550); // même place que « Plus tard » : un double toucher ne compte pas (31/12)
    await t.page.click('#moi-sans');
    await t.page.locator('.dialog-back:not(.closing) .dialog button', { hasText: /^Continuer/ }).first().click();
  }
  t.prenom = prenom;
  if (tel && code) await etapeCode(t, code, avant);
  else if (tel) return; // le reste (code, anniversaire) à l'essai lui-même
  await moiPage(t, 'anniv');
  await choisirAnniv(t, jour, mois, annee);
  await moiSuite(t);
  await t.page.waitForTimeout(550); // le bouton de l'écran suivant est à la même place : un double toucher ne compte pas
}

/**
 * Étape « Confirmez votre numéro » après « Vos informations » (17/12) : 'taper' tape le code du SMS simulé,
 * 'plus-tard' touche « Je le ferai plus tard ». Rien si l'étape ne vient pas (numéro refusé, déjà confirmé…).
 */
async function etapeCode(t, mode = 'taper', avant = null) {
  // Seulement le SMS de cette étape, pas un plus ancien vers le même numéro (un autre compte du même prénom a le même
  // numéro) : ceux déjà rangés avant « Continuer » (`avant`, voir remplirMoi) sont écartés ; sans eux, ceux d'avant
  // les 3 dernières secondes. Heure vraie : Date.now() est avancé par s.avancer (31 jours…), l'heure du SMS rangé par
  // l'émulateur ne l'est pas.
  const depuis = performance.timeOrigin + performance.now() - 3_000;
  const vue = t.page.locator('#view-moi-tel:not([hidden])');
  // L'étape vient, ou l'appli est déjà passée ailleurs (pas de lien famille, numéro déjà confirmé…) : pas 6 s d'attente
  // pour rien à chaque inscription (la suite complète en prenait des minutes).
  const venue = await t.page.waitForFunction(() => {
    const ici = (id) => { const v = document.getElementById(id); return v && !v.hidden; };
    return ici('view-moi-tel') ? 'etape' : !ici('view-moi') || !document.querySelector('[data-moi="anniv"]').hidden ? 'ailleurs' : '';
  }, null, { timeout: 6_000, polling: 100 }).then((h) => h.jsonValue()).catch(() => '');
  if (venue !== 'etape') return false;
  if (mode === 'plus-tard') {
    // « Je le ferai plus tard » ne vient qu'après un code faux ou un renvoi (29/12).
    await t.page.fill('#moi-code', '000000'); // part tout seul au 6e chiffre (31/12)
    await t.page.click('#moi-code-plus-tard');
  } else {
    const tel = await t.page.locator('#moi-tel-numero').innerText();
    // Le serveur peut refuser le SMS (aucun lien avec une vraie famille, code de lien inconnu) : l'appli passe alors
    // l'étape toute seule, sans SMS à attendre.
    let code = null;
    for (const debut = Date.now(); !code; await new Promise((r) => setTimeout(r, 150))) {
      code = await codeEnvoye(tel, avant ? 0 : depuis, avant, 0).catch(() => null);
      if (!code && await t.page.locator('#view-moi-tel').isHidden()) return false;
      if (!code && Date.now() - debut > 15_000) throw new Error(`Base : SMS vers ${tel}`);
    }
    await t.page.fill('#moi-code', code); // part tout seul au 6e chiffre (31/12)
  }
  await vue.waitFor({ state: 'hidden', timeout: 20_000 }).catch(async (e) => {
    throw new Error(`Étape du code restée ouverte : « ${await t.page.locator('#moi-code-error').innerText().catch(() => '')} »`);
  });
  return true;
}

/** Nouveau proche : connexion puis « Vos informations ». */
async function inscrire(t, email, prenom, options = {}) {
  await seConnecter(t, email, options.suite || '');
  await remplirMoi(t, { prenom, ...options });
}

// ---------- Installation de la tablette ----------

/**
 * Une tablette préparée par Tanguy, allumée chez la mamie : elle affiche son code.
 * commande : { email } = commandée et payée sur le site avec cette adresse, puis envoyée (sinon, sans commande).
 * Famille préparée dès la commande (functions/famille-preparee.js) : la famille est créée au paiement, celui qui a
 * payé y est invité, et la tablette envoyée y entre seule dès qu'elle affiche son code. Seul Papote relie une
 * tablette (Tanguy 12/11, A29) : l'appli n'a plus d'écran d'installation.
 */
let commandesPassees = 0;
async function tabletteAllumee({ commande = null } = {}) {
  const tab = await acteurs.tablettePreparee();
  if (commande) {
    // Deuxième tablette du même client : un autre point relais. La même commande dans l'heure est prise pour un double
    // paiement et renvoyée vers « déjà payée » (commander, 01/01).
    commandesPassees += 1;
    const proche = commandesPassees > 1 ? { relais: `FR-${String(100000 + commandesPassees)}` } : null;
    const { abonnement } = await acteurs.commanderEtPayer({ email: commande.email, formule: commande.formule || 'sim', proche });
    await acteurs.preparerEtEnvoyer(abonnement, tab);
    tab.commande = abonnement;
  }
  await acteurs.afficherCode(tab);
  return tab;
}

/**
 * La tablette d'une commande du site est entrée seule dans sa famille préparée ; celui qui a payé ouvre l'appli
 * (entrerFamillePreparee). Renvoie l'id de la famille.
 */
async function installer(t, tab, options = {}) {
  const p = tab.code ? await lire(`pairings/${tab.code}`) : null;
  if (!(p && p.status === 'confirmed' && p.auto)) {
    throw new Error('Tablette sans famille préparée : l\'appli ne relie plus de tablette (A29), voir familleRelieeParPapote');
  }
  return entrerFamillePreparee(t, tab, options);
}

/**
 * Famille d'une tablette reliée sans commande (installée avant le 12/11, ou reliée par Papote) : tout est fait côté
 * serveur avec le compte du proche (functions/parcours/acteurs.js installer), l'appli n'a qu'à s'ouvrir.
 * Abonnement « installation » : 48 h pour relier une commande. Renvoie l'id de la famille.
 */
async function familleRelieeParPapote(t, tab, { nom = 'Mamie Emma' } = {}) {
  const compte = await banc.admin.auth().getUserByEmail(t.email);
  const fid = await acteurs.installer({ uid: compte.uid, email: t.email, prenom: t.prenom || 'Julie' }, tab, { nom });
  await rechargerAccueil(t, 30_000);
  await fermerAccueil(t);
  return fid;
}

/**
 * Famille préparée dès la commande, comme un client qui a payé sur le site : il ouvre l'appli par le lien de
 * l'e-mail de confirmation, entre dans « Votre espace famille Papote » (son invitation), donne le nom de la
 * personne ; puis le petit guide (fermé ici, sauf accueil: false) ; la tablette, branchée à son arrivée, entre dans
 * la famille ; il revient sur l'appli : « Réglons la tablette » (fermé ici) ; il envoie la première photo.
 */
async function entrerFamillePreparee(t, tab, { nom = 'Mamie Emma', accueil = true } = {}) {
  const { fid: attendu } = await lire(`pairings/${tab.code}`);
  const famille = await lire(`families/${attendu}`);
  assert.ok(famille.installation && famille.installation.preparee, 'famille préparée à la commande');
  // Lien de l'e-mail « Commande confirmée » : l'appli avec le code famille.
  await ouvrir(t, `?code=${famille.code}`);
  await attendreVue(t, 'view-invited', 30_000);
  await t.page.locator('#invited-titre', { hasText: 'Votre espace famille Papote' }).waitFor();
  await t.page.locator('#invited-rejoindre', { hasText: 'Entrer dans ma famille' }).click();
  await attendreVue(t, 'view-home', 30_000);
  const fid = await t.page.evaluate(() => localStorage.getItem('papote.fid'));
  assert.strictEqual(fid, attendu, 'entrée dans la famille de sa commande');
  await fermerAccueil(t);
  // « Comment appelez-vous la personne ? » : le responsable (celui qui a payé) donne le nom.
  await visible(t, '#nom-prepare-input').waitFor({ timeout: 20_000 });
  await t.page.fill('#nom-prepare-input', nom);
  await t.page.click('#nom-prepare-btn');
  await toast(t, 'Nom enregistré');
  await t.page.locator('#nom-prepare').waitFor({ state: 'hidden' });
  // L'accueil d'avant l'arrivée de la tablette (29/12) : la scène, envoyer des photos, inviter.
  await t.page.locator('#attente-tablette').waitFor({ state: 'visible' });
  await s.calme();
  // Pas de petit guide avant l'arrivée de la tablette (Tanguy, 30/12) ; « Réglons la tablette » l'attend aussi (06/12).
  if (!accueil) return attendu;
  // La tablette arrive et est branchée : elle entre seule dans la famille (jumelage confirmé par le serveur).
  await acteurs.entrerDansLaFamille(tab);
  await t.page.locator('#attente-tablette').waitFor({ state: 'hidden' });
  await revenirSurAppli(t);
  await t.page.locator('.intro-back').waitFor({ timeout: 10_000 });
  await fermerAccueil(t);
  // La première photo, comme à l'installation par le code.
  await ouvrirTuile(t, 'photos');
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await t.page.setInputFiles('#in-photo-gallery', await photo({ texte: 'Coucou' }));
  await visible(t, '#btn-send').waitFor();
  await t.page.fill('#post-text', 'Bonjour Mamie');
  await t.page.click('#btn-send');
  await toast(t, 'Envoyé');
  await t.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  // Photos : la barre du bas, plus de flèche (cohérence, 23/11).
  await t.page.click('.nav-item[data-tab="home"]');
  await attendreVue(t, 'view-home');
  await s.calme();
  return fid;
}

/** L'appli passée derrière puis revenue (autre appli, écran éteint) : la page reçoit « visibilitychange ». */
async function revenirSurAppli(t) {
  await t.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

/** « Réglons la tablette » : `n` pages plus loin, en laissant passer la garde du double appui (INTRO_PAUSE_MS). */
async function introSuivant(t, n = 1) {
  for (let i = 0; i < n; i++) {
    const avant = await t.page.locator('.intro-back').getAttribute('data-page');
    await t.page.waitForTimeout(450);
    await t.page.locator('.intro-back .intro-next').click();
    await t.page.waitForFunction((p) => document.querySelector('.intro-back').dataset.page !== p, avant);
  }
  await t.page.waitForTimeout(450);
}

/** Ferme le réglage pas à pas (« Plus tard ») et le petit guide (« Passer ») s'ils s'affichent. */
async function fermerAccueil(t) {
  await t.page.waitForTimeout(300);
  for (let i = 0; i < 8; i++) {
    const fenetre = t.page.locator('.dialog-back:not(.closing) .dialog');
    if (await fenetre.count()) throw new Error(`[${t.nom}] fenêtre inattendue sur l'accueil : « ${await fenetre.first().innerText()} »`);
    if (await t.page.locator('.intro-back').count()) { await t.page.click('.intro-back .intro-prev'); continue; }
    if (await t.page.locator('.fete').count()) { await t.page.click('.fete .fete-tard'); continue; }
    if (await t.page.locator('#premier-tard').isVisible()) { await t.page.click('#premier-tard'); await t.page.locator('#sheet-post').waitFor({ state: 'hidden' }); continue; }
    // Applis Papote : « Configurer votre téléphone » (23/12), laissé pour plus tard.
    // « Plus tard » d'étape en étape (« Déjà fait » sur le numéro du proche mène à « Tout est prêt ! »).
    if (await t.page.locator('#configurer').count()) {
      const fin = await t.page.locator('#configurer[data-etape="fin"]').count();
      await t.page.click(fin ? '#configurer .configurer-action' : '#configurer .configurer-tard');
      await t.page.waitForTimeout(fin ? 300 : 1200);
      continue;
    }
    return;
  }
}

/**
 * Famille prête : le proche s'inscrit, commande (même adresse), installe la tablette, ferme le guide.
 * Renvoie { fid, tab }.
 */
async function familleInstallee(t, { email, prenom, nom = 'Mamie Emma', genre = 'femme', verifier = true, code = 'taper', numeroTablette = true }) {
  await inscrire(t, email, prenom, { genre, code });
  const tab = await tabletteAllumee({ commande: { email } });
  if (!numeroTablette) await tabletteSansNumero(tab);
  const fid = await installer(t, tab, { nom });
  await fermerAccueil(t);
  if (verifier) await verifierNumero(t, fid, email);
  return { fid, tab };
}

/**
 * Tablette dont la carte SIM n'a pas encore de numéro noté (fiche SIM sans numéro) : depuis le 23/12, le serveur
 * recopie le numéro de la SIM dans la famille dès l'arrivée de la tablette (functions/gestion.js, numeroALArrivee).
 * Les essais qui regardent l'appli AVANT que la tablette ait un numéro l'appellent avant l'installation.
 */
async function tabletteSansNumero(tab) {
  const { simId } = (await s.db.doc(`stock/${tab.fiche}`).get()).data() || {};
  if (simId) await s.db.doc(`sims/${simId}`).update({ numero: null });
}

/** Compteurs « SMS par numéro et par jour » remis à zéro (essais seulement, voir remplirMoi). */
async function effacerPlafondsSms() {
  const l = await s.db.collection('limites').get();
  await Promise.all(l.docs.filter((d) => d.id.startsWith('sms-numero-')).map((d) => d.ref.delete()));
  return new Set((await s.db.collection('smsSimules').get()).docs.map((d) => d.id)); // les SMS déjà là (etapeCode)
}

/**
 * Le code reçu par SMS (17/12) : sur les émulateurs, le serveur ne l'envoie pas, il range le SMS dans smsSimules/
 * (functions/index.js). Le dernier SMS parti vers ce numéro, envoyé après `depuis` (ms) si donné.
 */
async function codeEnvoye(tel, depuis = 0, avant = null, delai = 15_000) {
  const t = String(tel).replace(/\D/g, '');
  const sms = await attendreBase(async () => {
    const l = (await s.db.collection('smsSimules').get()).docs.filter((d) => !avant?.has(d.id)).map((d) => d.data())
      .filter((m) => m.tel === t && (m.le?.toMillis?.() || 0) >= depuis)
      .sort((a, b) => (b.le?.toMillis?.() || 0) - (a.le?.toMillis?.() || 0));
    return l[0];
  }, `SMS vers ${tel}`, delai);
  return sms.texte.match(/(\d{3}) (\d{3})/).slice(1).join('');
}

/**
 * Numéro du proche confirmé par le code SMS (17/12, functions/code-telephone.js) : le code est lu dans le SMS simulé,
 * puis tapé dans la carte « Tapez le code reçu par SMS » de l'accueil, comme le ferait le proche.
 */
async function verifierNumero(t, fid, email) {
  const membre = await attendreBase(async () => (await liste(`families/${fid}/members`)).find((m) => m.email === email && (m.telephoneAVerifier || m.telephone)), 'numéro à vérifier');
  if (membre.telephone && !membre.telephoneAVerifier) return membre.id;
  const code = await codeEnvoye(membre.telephoneAVerifier);
  // La fenêtre du code s'ouvre seule à l'arrivée (17/12) ; sinon (déjà fermée), la carte de l'accueil.
  const fenetre = t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Tapez le code reçu par SMS' });
  await fenetre.waitFor({ timeout: 5_000 }).catch(() => {});
  if (await fenetre.count()) {
    await t.page.fill('#fen-code', code);
    await fait(t, 'Numéro vérifié');
  } else {
    // Carte « Tapez le code reçu par SMS » de l'accueil : son toucher rouvre la fenêtre du code (23/12).
    await ouvrirCarte(t, '#tel-encart');
    await t.page.fill('#fen-code', code);
    await fait(t, 'Numéro vérifié');
  }
  await attendreBase(async () => !!(await lire(`families/${fid}/members/${membre.id}`)).telephoneVerifieLe, 'numéro vérifié');
  await t.page.locator('#tel-encart').waitFor({ state: 'hidden' });
  return membre.id;
}

/**
 * Fenêtre « Tapez le code reçu par SMS » ouverte (après Profil ou la tuile « Appeler ») : le code du SMS simulé est
 * tapé et part tout seul ; attend le numéro confirmé sur la fiche.
 */
async function taperCodeFenetre(t, fid, uid) {
  const depuis = performance.timeOrigin + performance.now() - 5_000; // heure vraie (voir etapeCode)
  const fenetre = t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Tapez le code reçu par SMS' });
  await fenetre.waitFor();
  const m = await attendreBase(async () => { const x = await lire(`families/${fid}/members/${uid}`); return x.telephoneAVerifier && x; }, 'numéro à vérifier');
  const code = await codeEnvoye(m.telephoneAVerifier, depuis);
  await t.page.fill('#fen-code', code); // part tout seul au 6e chiffre (31/12)
  await fait(t, 'Numéro vérifié');
  await attendreBase(async () => { const x = await lire(`families/${fid}/members/${uid}`); return !!x.telephone && !x.telephoneAVerifier; }, 'numéro confirmé');
}

/** Un proche rejoint la famille avec le code famille ; la responsable (t déjà sur l'accueil) accepte. */
async function rejoindre(responsable, fid, t, { email, prenom, genre = 'homme', verifier = true }) {
  const { code } = await lire(`families/${fid}`);
  await inscrire(t, email, prenom, { genre, suite: `?code=${code}` });
  await attendreVue(t, 'view-join');
  await t.page.click('#form-join button[type=submit]');
  await attendreVue(t, 'view-pending');
  // La carte compacte de la demande ouvre sa fenêtre « Accepter / Refuser » (23/12).
  await ouvrirCarte(responsable, `#badges-liste > .join-card:has-text("${prenom}")`);
  await repondre(responsable, 'Accepter', { fait: 'a rejoint la famille' });
  await attendreVue(t, 'view-home');
  await fermerAccueil(t);
  const membre = await attendreBase(async () => (await liste(`families/${fid}/members`)).find((m) => m.email === email), 'membre');
  t.uid = membre.id;
  if (verifier) await verifierNumero(t, fid, email);
  return membre.id;
}

/** Dernier e-mail reçu (simulé) par cette adresse : { sujet, texte }. */
function dernierMail(email) {
  const m = s.boite.filter((x) => x.a === email);
  return m[m.length - 1] || null;
}

/**
 * Le texte d'un toast (petit message en bas) : affiché dans les 10 s d'avant l'appel ou dans les 15 s qui suivent.
 * Le toast ne reste que 2,5 s : attendre qu'il soit visible ratait celui d'un 2e téléphone pendant qu'on attendait
 * le 1er (deux-proches), ou celui d'une page occupée sur une CI chargée (agenda) ; chaque toast affiché est donc
 * noté par la page elle-même (banc.js NOTER_TOASTS) et relu ici. Un toast relu est retiré de la liste : le même
 * texte attendu deux fois demande deux affichages. Même comparaison que hasText (casse et espaces ignorés).
 */
async function toast(t, motif) {
  const depuis = await t.page.evaluate(() => Date.now() - 10_000);
  try {
    await t.page.waitForFunction(({ m, d }) => {
      const norme = (x) => String(x).replace(/\s+/g, ' ').trim().toLowerCase();
      const vus = window.__toastsVus || [];
      const i = vus.findIndex((v) => v.a >= d && norme(v.texte).includes(norme(m)));
      if (i < 0) return false;
      vus.splice(i, 1);
      document.querySelector('.envol')?.click(); // l'animation d'envoi (29/12) : un toucher la passe
      return true;
    }, { m: motif, d: depuis }, { timeout: 15_000 });
  } catch (e) {
    const vus = await t.page.evaluate(() => (window.__toastsVus || []).map((v) => v.texte)).catch(() => []);
    throw new Error(`[${t.nom}] toast « ${motif} » jamais affiché (toasts vus : ${JSON.stringify(vus)})\n${t.console.slice(-15).join('\n')}`);
  }
}

// ---------- Accueil et pages ----------

async function ouvrirTuile(t, pageNom) {
  // Anniversaires : l'onglet de la page Rappels (Tanguy, 21/12).
  if (pageNom === 'anniversaires') {
    await ouvrirTuile(t, 'agenda');
    await t.page.click('#agenda-onglets [data-onglet="anniversaires"]');
    await t.page.locator('#add-birthday').waitFor({ state: 'visible' });
    return;
  }
  // Photos n'a plus de tuile quand la tablette a un numéro : la page est dans la barre du bas.
  const tuile = t.page.locator(`.tile[data-page="${pageNom}"]`);
  // Juste après un retour à l'accueil, WebKit lent peut ne pas avoir encore affiché les tuiles : on leur laisse 3 s
  // avant de passer par la barre du bas (sinon l'essai cherchait Messages dans la barre, où il n'est plus).
  await tuile.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  // La tuile Photos peut encore disparaître à l'instant où le numéro de la tablette arrive : la barre du bas prend le relais.
  const touchee = await tuile.isVisible() && await tuile.click({ timeout: 5000 }).then(() => true, async (e) => { if (await tuile.isVisible()) throw e; return false; });
  // Réglages n'a plus de tuile (remplacée par « Inviter », Tanguy 09/12) : son bouton de la barre du bas.
  if (!touchee) await t.page.click(pageNom === 'settings' ? '#nav-reglages' : `.nav-item[data-page="${pageNom}"]`);
  await attendreVue(t, `view-${pageNom}`);
}

// Réglages ouverts : « La tablette » ou « La famille » (deux panneaux de la même page ; Tanguy, 20/11).
async function panneau(t, choix) {
  const b = t.page.locator(`#view-settings [data-reglages-choix="${choix}"]`);
  if (!/\bactive\b/.test(await b.getAttribute('class'))) await b.click();
  await t.page.locator(`#rg-${choix}`).waitFor({ state: 'visible' });
}
// Réglages, « La famille » : membres, demandes pour rejoindre, « Inviter un proche ».
async function ouvrirFamille(t) {
  await ouvrirTuile(t, 'settings');
  await panneau(t, 'famille');
}

// Profil : dans Réglages, « Mon profil » (barre du bas Accueil, Photos, Aide, Réglages ; Tanguy, 20/11).
async function ouvrirProfil(t) {
  await t.page.click('#nav-reglages');
  await t.page.locator('#view-settings:not([hidden]), #view-profile:not([hidden])').first().waitFor();
  if (await t.page.locator('#view-profile').isHidden()) await t.page.click('#view-settings [data-reglages-choix="profil"]');
  await attendreVue(t, 'view-profile');
}

async function retourAccueil(t) {
  // Notifications : page à part, sans barre du bas, avec sa flèche retour (Tanguy, 23/11).
  if (await t.page.locator('#view-notifs').isVisible()) await t.page.click('#view-notifs .back');
  // Page ouverte par une tuile (Rappels, Anniversaires…) : pas de barre du bas, sa flèche retour.
  else if (!(await t.page.locator('.nav-item[data-tab="home"]').isVisible())) await t.page.locator('.page:not([hidden]) .page-head .back').first().click();
  else await t.page.click('.nav-item[data-tab="home"]');
  await attendreVue(t, 'view-home');
}

/** Lit un document de la base (europe) tel que le serveur le voit. */
const lire = (chemin) => s.lire(chemin);

async function liste(chemin) {
  const snap = await s.db.collection(chemin).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Attend qu'une condition sur la base devienne vraie (écritures de l'app en cours). */
async function attendreBase(fn, message, delai = 15_000) {
  const debut = Date.now();
  let dernier;
  for (;;) {
    dernier = await fn();
    if (dernier) return dernier;
    if (Date.now() - debut > delai) throw new Error(`Base : ${message}`);
    await new Promise((r) => setTimeout(r, 150));
  }
}

// ---------- Gestes humains (doigt pressé, maladroit, pressé de partir) ----------

/**
 * Le centre d'un élément visible, ramené à l'écran s'il le faut. Comme un doigt : si ce centre est caché par autre
 * chose (la barre du bas sur un petit écran), l'élément est d'abord amené au milieu de l'écran ; s'il reste caché,
 * c'est une erreur (le proche ne pourrait pas le toucher).
 */
async function centre(t, selecteur) {
  const el = t.page.locator(selecteur).filter({ visible: true }).first();
  await el.scrollIntoViewIfNeeded();
  const dessus = () => el.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const d = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    // Un ancêtre sous le doigt : l'élément ne prend pas le toucher (pointer-events: none, bouton qui travaille).
    return !d || e === d || e.contains(d) || d.contains(e) ? null : `${d.tagName.toLowerCase()}${d.id ? `#${d.id}` : ''}${d.className && typeof d.className === 'string' ? `.${d.className.trim().split(/\s+/).join('.')}` : ''}`;
  });
  // Un toast (petit message, 2,5 s) posé sur le bouton : le proche attend qu'il parte, le test aussi (vu dans WebKit
  // le 18/11 : « Merci de rester avec Papote » au-dessus de « Résilier l'abonnement » juste après la fenêtre fermée).
  const sousToast = async () => /^p#toast\b/.test(await dessus() || '')
    && t.page.locator('#toast').waitFor({ state: 'hidden', timeout: 5_000 }).then(() => true, () => false);
  await sousToast();
  if (await dessus()) {
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await sousToast();
    const cache = await dessus();
    if (cache) throw new Error(`[${t.nom}] ${selecteur} caché par ${cache} : impossible à toucher`);
  }
  const b = await el.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Double appui du doigt : deux touchers coup sur coup, au même endroit. */
async function doubleAppui(t, selecteur) {
  const { x, y } = await centre(t, selecteur);
  await t.page.touchscreen.tap(x, y);
  await t.page.touchscreen.tap(x, y);
  // Sous WebKit, l'écran ne doit pas avoir zoomé (Safari d'iPhone zoome au double appui si la page le permet) :
  // vérifié à la fin de chaque essai (banc.js), sans retarder la suite.
}

/**
 * Un doigt posé sur l'écran, levé ou qui glisse hors de l'élément (annulé), comme le vrai : poser(x, y), lever(),
 * annuler(). Chromium : le vrai toucher de l'écran (CDP Input.dispatchTouchEvent). WebKit n'a pas de CDP : les
 * événements que Safari d'iPhone envoie dans cet ordre (pointerdown puis touchstart ; pointerup puis touchend ;
 * pointercancel puis touchcancel) sur l'élément sous le doigt. Aucun clic n'en sort, comme d'un appui long.
 */
async function doigt(t) {
  if (!banc.WEBKIT) {
    const cdp = await t.context.newCDPSession(t.page);
    return {
      poser: (x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }),
      lever: async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach().catch(() => {}); },
      annuler: async () => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); await cdp.detach().catch(() => {}); },
    };
  }
  const envoyer = (etape, x, y) => t.page.evaluate(({ etape: e, x: px, y: py }) => {
    const w = window;
    if (e === 'poser') w.__doigt = { x: px, y: py, cible: document.elementFromPoint(px, py) };
    const d = w.__doigt;
    if (!d || !d.cible) throw new Error(`doigt : rien sous (${px}, ${py})`);
    const commun = { bubbles: true, cancelable: true, composed: true, clientX: d.x, clientY: d.y, view: w };
    const pointeur = { poser: 'pointerdown', lever: 'pointerup', annuler: 'pointercancel' }[e];
    d.cible.dispatchEvent(new PointerEvent(pointeur, {
      ...commun, pointerId: 2, pointerType: 'touch', isPrimary: true, width: 20, height: 20, pressure: e === 'poser' ? 0.5 : 0, buttons: e === 'poser' ? 1 : 0,
    }));
    // Les événements touch* aussi quand le moteur sait les fabriquer (le WebKit de Playwright refuse new Touch()) :
    // l'app n'écoute que les pointer*.
    let touche = null;
    try { touche = new Touch({ identifier: 2, target: d.cible, clientX: d.x, clientY: d.y, pageX: d.x + w.scrollX, pageY: d.y + w.scrollY, screenX: d.x, screenY: d.y }); } catch (err) { touche = null; }
    if (touche) {
      const type = { poser: 'touchstart', lever: 'touchend', annuler: 'touchcancel' }[e];
      const encore = e === 'poser' ? [touche] : [];
      d.cible.dispatchEvent(new TouchEvent(type, { ...commun, touches: encore, targetTouches: encore, changedTouches: [touche] }));
    }
    if (e !== 'poser') w.__doigt = null;
  }, { etape, x, y });
  return { poser: (x, y) => envoyer('poser', x, y), lever: () => envoyer('lever'), annuler: () => envoyer('annuler') };
}

/** Appui long du doigt (presque une seconde) : le bouton agit au plus une fois, jamais deux. */
async function appuiLong(t, selecteur, ms = 900) {
  const { x, y } = await centre(t, selecteur);
  const d = await doigt(t);
  await d.poser(x, y);
  await t.page.waitForTimeout(ms);
  await d.lever();
}

/**
 * Adresses que la page demande d'ouvrir hors du web (intent://… vers l'app Android), sans les suivre.
 * Chromium : CDP (Page.frameRequestedNavigation). WebKit : l'événement navigate de la page (Navigation API), qui
 * donne l'adresse entière, fragment #Intent;…;end compris (la requête vue par Playwright s'arrête au #).
 */
async function espionnerNavigation(t) {
  const demandes = [];
  if (!banc.WEBKIT) {
    const cdp = await t.context.newCDPSession(t.page);
    await cdp.send('Page.enable');
    cdp.on('Page.frameRequestedNavigation', (e) => demandes.push(e.url));
    return demandes;
  }
  await t.page.exposeFunction('__papoteNavigation', (url) => { if (!/^(https?|data|blob|about):/.test(url)) demandes.push(url); });
  // tel: le téléphone prend le lien, la page reste. Le WebKit d'essai, lui, quitte la page (aucun téléphone derrière) et
  // perd le numéro composé : le lien est pris ici, une fois que l'appli a dit oui (02/01).
  const ecouter = () => {
    window.navigation?.addEventListener('navigate', (e) => window.__papoteNavigation(e.destination.url));
    window.addEventListener('click', (e) => {
      const lien = e.target.closest?.('a[href^="tel:"]');
      if (!lien || e.defaultPrevented) return;
      e.preventDefault();
      window.__papoteNavigation(lien.href);
    });
  };
  await t.page.addInitScript(ecouter);
  await t.page.evaluate(ecouter);
  return demandes;
}

/**
 * Réseau du téléphone coupé (coupe = true) ou revenu. Chromium : context.setOffline. WebKit : le setOffline du WebKit
 * de Playwright coupe aussi les adresses blob: (une photo choisie ne s'ouvre plus, vu par la sonde du 17/11), ce que
 * Safari ne fait pas ; le réseau y est donc coupé requête par requête (toute requête http(s) échoue « internet
 * déconnecté »), avec navigator.onLine à false et les événements offline / online, comme Safari.
 */
async function reseau(t, coupe) {
  if (!banc.WEBKIT) return t.context.setOffline(!!coupe);
  if (!t.coupure) {
    t.coupure = { coupe: false };
    await t.context.route(/^https?:/, (route) => (t.coupure.coupe ? route.abort('internetdisconnected') : route.fallback()));
    await t.context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'onLine', { get: () => !window.__papoteHorsLigne, configurable: true });
    });
  }
  t.coupure.coupe = !!coupe;
  for (const p of t.context.pages()) {
    await p.evaluate((c) => {
      Object.defineProperty(Navigator.prototype, 'onLine', { get: () => !window.__papoteHorsLigne, configurable: true });
      window.__papoteHorsLigne = c;
      window.dispatchEvent(new Event(c ? 'offline' : 'online'));
    }, !!coupe).catch(() => {});
  }
}

/** Clavier du téléphone ouvert (environ 330 px de moins en hauteur sur Android ; iPhone : ce qui reste de Safari
 *  au-dessus du clavier et de sa barre), ou refermé. */
async function clavier(t, ouvert) {
  const ferme = t.hauteur || 844;
  await t.page.setViewportSize({ width: t.largeur || 390, height: ouvert ? (banc.WEBKIT ? Math.max(320, ferme - 260) : ferme - 334) : ferme });
}

// ---------- Clavier HAUT (09/12) : la page qui reste au-dessus du clavier est plus large que haute ----------
// Voir scenarios/clavier-haut.test.js. t.largeur, t.hauteur : le téléphone ; t.reste : la hauteur qui reste au-dessus
// du clavier (défaut : 82 % de la largeur). PAPOTE_CAPTURES_CLAVIER=<dossier> : une capture de chaque écran.
const CAPTURES_CLAVIER = process.env.PAPOTE_CAPTURES_CLAVIER || '';

/** Place de gauche à droite de tout ce qui se voit dans la zone. */
const releveLargeur = (t, zone) => t.page.evaluate((sel) => {
  const racine = document.querySelector(sel);
  const r = {};
  let n = 0;
  for (const el of racine.querySelectorAll('*')) {
    n++;
    // L'aperçu (photo, vidéo) rétrécit quand la hauteur manque : voulu, il laisse la place au champ.
    if (!el.getClientRects().length || (el.closest('svg') && el.tagName !== 'svg') || el.closest('.video-cadre, .previews, .prep-cadre')) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'inline') continue;
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    r[n] = { g: Math.round(b.left), l: Math.round(b.width), nom: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/)[0]}` : ''}` };
  }
  return r;
}, zone);

/**
 * Le champ est touché, le clavier haut s'ouvre : rien ne doit avoir bougé de gauche à droite dans la zone, le champ
 * reste à l'écran sans rien dessus, l'appli sait que le clavier est ouvert (barre du bas cachée), rien ne dépasse.
 * Rend la liste des défauts (vide = tout va bien). marge : écart permis en pixels (le chat d'aide resserre exprès
 * ses marges de quelques pixels quand le clavier est ouvert). champ : un sélecteur.
 */
async function clavierHaut(t, nom, champ, zone, { toucher = true, marge = 1 } = {}) {
  const defauts = [];
  const loc = t.page.locator(champ).first();
  await loc.scrollIntoViewIfNeeded();
  if (toucher) await loc.tap(); else await loc.focus();
  await t.page.waitForTimeout(350);
  const avant = await releveLargeur(t, zone);
  await t.page.setViewportSize({ width: t.largeur, height: t.reste || Math.round(t.largeur * 0.82) });
  await t.page.waitForTimeout(350);
  // Comme le vrai navigateur quand le clavier s'ouvre : le champ où l'on écrit est amené à l'écran.
  await t.page.evaluate(() => document.activeElement && document.activeElement.scrollIntoView({ block: 'nearest' }));
  await t.page.waitForTimeout(150);
  const apres = await releveLargeur(t, zone);
  const bouges = Object.keys(avant).filter((k) => apres[k] && (Math.abs(apres[k].g - avant[k].g) > marge || Math.abs(apres[k].l - avant[k].l) > marge));
  if (bouges.length) defauts.push(`${nom} : ${bouges.length} élément(s) déplacés par le clavier, dont ${bouges.slice(0, 4).map((k) => `${avant[k].nom} (gauche ${avant[k].g} → ${apres[k].g}, largeur ${avant[k].l} → ${apres[k].l})`).join(' ; ')}`);
  const etat = await t.page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const b = el.getBoundingClientRect();
    const dessus = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return {
      main: document.activeElement === el,
      haut: Math.round(b.top), bas: Math.round(b.bottom), ecran: innerHeight,
      couvert: dessus && dessus !== el && !el.contains(dessus) && !dessus.contains(el) ? `${dessus.tagName.toLowerCase()}#${dessus.id}.${dessus.className}` : '',
      classe: document.documentElement.classList.contains('clavier-ouvert'),
      barre: !!document.getElementById('nav') && document.getElementById('nav').getClientRects().length > 0,
      large: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  }, champ);
  if (!etat.main) defauts.push(`${nom} : le champ a perdu la main`);
  if (etat.haut < 0 || etat.bas > etat.ecran) defauts.push(`${nom} : le champ sort de l'écran (de ${etat.haut} à ${etat.bas} pour ${etat.ecran} px)`);
  if (etat.couvert) defauts.push(`${nom} : le champ est caché par ${etat.couvert}`);
  if (!etat.classe) defauts.push(`${nom} : l'appli ne voit plus que le clavier est ouvert`);
  if (etat.barre) defauts.push(`${nom} : la barre du bas est revenue par-dessus, clavier ouvert`);
  if (etat.large) defauts.push(`${nom} : la page dépasse en largeur`);
  if (CAPTURES_CLAVIER) {
    const fs = require('node:fs');
    fs.mkdirSync(CAPTURES_CLAVIER, { recursive: true });
    await t.page.screenshot({ path: require('node:path').join(CAPTURES_CLAVIER, `${t.largeur}-${nom.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`) });
  }
  return defauts;
}

/** Clavier rangé (retour d'Android), champ lâché. */
async function clavierRange(t) {
  await t.page.setViewportSize({ width: t.largeur, height: t.hauteur });
  await t.page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await t.page.waitForTimeout(250);
}

/** Téléphone tourné (couché) ou remis debout. */
async function tourner(t, couche) {
  const l = t.largeur || 390;
  const h = t.hauteur || 844;
  await t.page.setViewportSize(couche ? { width: h, height: l } : { width: l, height: h });
}

/** Nombre de fenêtres de l'app ouvertes (confirmation, notice). */
const fenetresOuvertes = (t) => t.page.locator('.dialog-back:not(.closing)').count();

/** Le bouton montre qu'il travaille : roue (retour.js), désactivé ou « Un instant… ». */
async function attendreRetourVisible(t, selecteur, delai = 3_000) {
  await t.page.waitForFunction((sel) => {
    const b = document.querySelector(sel);
    return b && (b.dataset.retour !== undefined || b.disabled || b.getAttribute('aria-busy') === 'true' || b.hidden);
  }, selecteur, { timeout: delai }).catch(() => assert.fail(`[${t.nom}] ${selecteur} ne montre pas qu'il travaille`));
}

/** Combien de fois l'app a appelé cette fonction serveur depuis le début du test. */
const nbAppels = (nom) => banc.appels.filter((a) => a.nom === nom).length;

/**
 * Une fonction serveur qui ne répond pas (réseau qui tient, serveur muet) : la requête attend.
 * Renvoie { lacher() } : la requête part enfin au serveur ; { couper() } : elle échoue.
 */
async function serveurMuet(t, nom) {
  const enAttente = [];
  const motif = new RegExp(`/${banc.PROJET}/[a-z0-9-]+/${nom}$`);
  await t.context.route(motif, (route) => { enAttente.push(route); });
  const fin = async (geste) => {
    for (const r of enAttente.splice(0)) await geste(r).catch(() => {});
    await t.context.unroute(motif);
  };
  return {
    get attente() { return enAttente.length; },
    lacher: () => fin((r) => r.fallback()),
    couper: () => fin((r) => r.abort('connectionreset')),
  };
}

// La remise « en main propre » n'est jamais proposée à la famille (Tanguy, 31/10) : seulement Mondial Relay.
async function jamaisMainPropre(t) {
  const texte = await t.page.evaluate(() => document.body.textContent);
  assert.doesNotMatch(texte, /main[\s ]+propre/i, `[${t.nom}] « main propre » apparaît dans l'app famille`);
}

// ---------- La tablette répond à un ordre « carte SIM » (Installer la carte SIM, admin) ----------

// Le compte principal de la tablette, connecté avec le SDK Firebase sur les émulateurs : ses écritures passent par
// les vraies règles (firestore.rules), comme l'appli Android (simTest, ce seul champ de son code).
const comptesTablette = new Map();
async function baseDeLaTablette(uid) {
  if (comptesTablette.has(uid)) return comptesTablette.get(uid);
  const { initializeApp } = require('firebase/app');
  const { getAuth, connectAuthEmulator, signInWithCustomToken } = require('firebase/auth');
  const { getFirestore, connectFirestoreEmulator } = require('firebase/firestore');
  const app = initializeApp({ projectId: banc.PROJET, apiKey: 'cle-de-test' }, `tablette-${uid}`);
  const au = banc.hote('FIREBASE_AUTH_EMULATOR_HOST');
  const fs_ = banc.hote('FIRESTORE_EMULATOR_HOST');
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${au.h}:${au.p}`, { disableWarnings: true });
  // La base des fonctions (functions/base.js : « europe », sauf BASE_FIRESTORE), celle que lit l'admin.
  const db = getFirestore(app, process.env.BASE_FIRESTORE || 'europe');
  connectFirestoreEmulator(db, fs_.h, fs_.p);
  await signInWithCustomToken(auth, await banc.admin.auth().createCustomToken(uid));
  comptesTablette.set(uid, db);
  return db;
}

/** Ferme les connexions des comptes de tablette (sinon le processus de test ne se termine pas). */
async function fermerTablettes() {
  const { getApp, deleteApp } = require('firebase/app');
  for (const uid of comptesTablette.keys()) await deleteApp(getApp(`tablette-${uid}`)).catch(() => {});
  comptesTablette.clear();
}

/** L'ordre écrit dans le code de la tablette (attendu jusqu'à 10 s). */
async function ordreSim(code, { autreQue = null } = {}) {
  for (let i = 0; i < 100; i++) {
    const p = await s.lire(`pairings/${code}`);
    if (p && p.ordre && p.ordre.id !== autreQue) return p.ordre;
    await new Promise((ok) => setTimeout(ok, 100));
  }
  throw new Error(`Aucun ordre sur le code ${code}`);
}

/** La tablette (tablette d'acteurs.js) écrit le résultat de l'ordre dans son code. */
async function repondreSim(tablette, resultat = {}, { code = tablette.code, id = null } = {}) {
  const ordre = await ordreSim(code);
  const { doc, updateDoc, serverTimestamp } = require('firebase/firestore');
  const db = await baseDeLaTablette(tablette.tabletUid);
  await updateDoc(doc(db, `pairings/${code}`), { simTest: {
    id: id || ordre.id, le: serverTimestamp(), iccid: ordre.simAttendue, mcc: '208', mnc: '01', operateur: 'Orange',
    etat: 'ok', inscrite: true, itinerance: false, donnees: { ok: true, ms: 230 }, ...resultat,
  } });
  await s.calme();
  return ordre;
}

/** Liste déroulante Papote (listes.js) : ouvre la liste sous son bouton et touche le choix. */
async function choisirDansListe(t, bouton, texte) {
  await t.page.locator(bouton).first().click();
  const menu = t.page.locator('.liste-papote-menu');
  await menu.waitFor();
  await menu.getByRole('option', { name: texte, exact: true }).click();
  await menu.waitFor({ state: 'detached' });
}

// Ce que le proche voit et entend vraiment sur son téléphone (pas seulement « la vidéo a une taille ») : l'image de
// `idVideo` avance et n'est pas noire, le son du flux de `idSon` n'est pas du silence.
async function voitEtEntend(tel, { idVideo = null, idSon }) {
  const r = await tel.page.evaluate(async ({ idVideo: iv, idSon: is }) => {
    const out = { avance: null, clairs: null, son: 0, mesure: true };
    const v = iv && document.getElementById(iv);
    const t0 = v ? v.currentTime : 0;
    const flux = document.getElementById(is).srcObject;
    const ctx = new AudioContext();
    await ctx.resume().catch(() => {});
    // Certains navigateurs sans écran ne démarrent pas la mesure du son sans un toucher : on le dit, on ne devine pas.
    out.mesure = ctx.state === 'running';
    const analyse = ctx.createAnalyser();
    ctx.createMediaStreamSource(flux).connect(analyse);
    const tampon = new Float32Array(analyse.fftSize);
    const fin = performance.now() + 2500;
    while (performance.now() < fin) {
      await new Promise((ok) => setTimeout(ok, 100));
      analyse.getFloatTimeDomainData(tampon);
      for (const x of tampon) out.son = Math.max(out.son, Math.abs(x));
    }
    await ctx.close().catch(() => {});
    if (v) {
      out.avance = v.currentTime - t0;
      const c = document.createElement('canvas');
      c.width = 160; c.height = 90;
      const g = c.getContext('2d');
      g.drawImage(v, 0, 0, 160, 90);
      const d = g.getImageData(0, 0, 160, 90).data;
      out.clairs = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 > 40) out.clairs++;
    }
    return out;
  }, { idVideo, idSon });
  if (idVideo) {
    assert.ok(r.avance > 1, `${tel.nom} : l'image reçue avance (${JSON.stringify(r)})`);
    assert.ok(r.clairs > 160 * 90 * 0.005, `${tel.nom} : l'image reçue n'est pas noire (${JSON.stringify(r)})`);
  }
  if (!r.mesure) console.log(`# NON MESURÉ sous ${(process.env.PAPOTE_MOTEUR || 'chromium')} : le son reçu par ${tel.nom} (mesure du son pas démarrée par le navigateur)`);
  else assert.ok(r.son > 0.001, `${tel.nom} : le son reçu s'entend (${JSON.stringify(r)})`);
}


/**
 * « Tout télécharger » de la page Photos (mois par mois, 20/12) : ouvre la fenêtre, touche le mois voulu (le plus
 * récent par défaut) et rend les fichiers .zip téléchargés. iPhone : chaque fichier prêt s'enregistre d'un toucher sur
 * « Enregistrer », comme le ferait la personne.
 */
async function toutTelecharger(t, { ligne = 0, bouton = null, parties = 1 } = {}) {
  const p = t.page;
  if (await p.locator('#sheet-zip').isHidden()) {
    await p.click('#btn-photos-zip');
    await p.locator('#sheet-zip').waitFor({ state: 'visible' });
  }
  await p.locator('#zip-mois .zip-ligne').first().waitFor();
  const fichiers = [];
  const noter = (d) => fichiers.push(d);
  p.on('download', noter);
  await p.locator(bouton || `#zip-mois .zip-ligne >> nth=${ligne} >> .zip-btn`).click();
  const fin = Date.now() + 90_000;
  while (fichiers.length < parties) {
    if (Date.now() > fin) throw new Error(`[${t.nom}] ${fichiers.length} fichier(s) .zip sur ${parties}`);
    const pret = p.locator('#zip-mois .zip-btn.zip-pret').first();
    if (await pret.count()) await pret.click().catch(() => {});
    await p.waitForTimeout(150);
  }
  p.off('download', noter);
  return Promise.all(fichiers.map(async (d) => ({ nom: d.suggestedFilename(), chemin: await d.path() })));
}

/** Recharge la page puis revient à l'accueil. Rechargée, l'appli reste sur la même page (Tanguy, 29/12 ; rafraichir.test.js) :
 *  c'est la page d'avant qui revient, ou l'accueil ; toute autre page est une erreur. */
async function rechargerAccueil(t, delai = 20_000) {
  const visible = () => [...document.querySelectorAll('main > section, main > #loading')].filter((e) => !e.hidden).map((e) => e.id).join('+');
  const avant = await t.page.evaluate(visible);
  await t.page.reload();
  await t.page.waitForFunction((ok) => {
    const v = [...document.querySelectorAll('main > section, main > #loading')].filter((e) => !e.hidden).map((e) => e.id).join('+');
    return !document.getElementById('rafraichir') && ok.includes(v);
  }, [avant, 'view-home'].filter((v) => v && v !== 'loading'), { timeout: delai }).catch(() => {});
  // Jusqu'à l'accueil comme la personne : la barre du bas, ou la flèche retour des pages sans barre (Abonnement, puis Profil).
  for (let i = 0; i < 3 && await t.page.evaluate(visible) !== 'view-home'; i++) {
    const v = await t.page.evaluate(visible);
    const barre = t.page.locator('#nav [data-tab="home"]');
    if (await barre.isVisible()) await barre.click();
    else await t.page.locator(`#${v} .back`).first().click();
    await t.page.waitForFunction((x) => document.getElementById(x)?.hidden, v, { timeout: 10_000 });
  }
  await attendreVue(t, 'view-home', delai);
}

module.exports = {
  rechargerAccueil,
  fait,
  ouvrirCarte,
  boutonFenetre,
  toutTelecharger,
  verifierNumero, taperCodeFenetre, codeEnvoye, etapeCode, effacerPlafondsSms,
  fermerAppli, immobile,
  lienInvitation,
  voitEtEntend,
  choisirDansListe,
  ordreSim, repondreSim, fermerTablettes,
  clavierHaut, clavierRange, CAPTURES_CLAVIER,
  centre, doubleAppui, appuiLong, doigt, espionnerNavigation, reseau, tourner, clavier, fenetresOuvertes, attendreRetourVisible, nbAppels, serveurMuet, jamaisMainPropre,
  verifierLargeur,
  vue, attendreVue, visible, repondre, texteFenetre, photo, video, faitBref, rate,
  ouvrir, ouvrirParApp, seConnecter, remplirMoi, moiPage, moiSuite, choisirAnniv, inscrire, tabletteAllumee, tabletteSansNumero, installer, entrerFamillePreparee, familleRelieeParPapote, fermerAccueil, introSuivant, revenirSurAppli, familleInstallee, rejoindre, dernierMail, toast,
  ouvrirTuile, ouvrirProfil, ouvrirFamille, panneau, retourAccueil, lire, liste, attendreBase, codesEmail, adresseDuLienMail, toucherLeLien, sansCode, codeRecu, telDe, pageAtelier,
};
