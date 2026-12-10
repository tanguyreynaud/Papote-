// Sonde « vieux téléphone Android » (passe de nuit du 09-10/12) : l'appli des proches sur un petit écran (320-360 px),
// un processeur lent (CDP, ralenti ×6), une 3G lente (400 kbit/s, 400 ms) et des coupures. Pas un essai de CI : un
// relevé. Dans la page, un guetteur note toutes les 120 ms ce que voit le proche : écran vide sans signe d'attente,
// bouton touchable pendant un chargement, texte coupé ou qui sort de l'écran, gel (tâche longue). Captures en rafale
// après chaque geste dans $SONDE_SORTIE (par défaut /tmp/sonde).
// Lancer : npx firebase-tools@14 emulators:exec --only firestore,auth,storage --project demo-papote --config firebase.json "node --test sonde-vieux-telephone.js"

const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('./banc');
const g = require('./gestes');
const tablette = require('./tablette');

banc.brancher();

const SORTIE = process.env.SONDE_SORTIE || '/tmp/sonde';
const CPU = Number(process.env.SONDE_CPU || 6);
const LARGEUR = Number(process.env.SONDE_LARGEUR || 360);
const HAUTEUR = Number(process.env.SONDE_HAUTEUR || 640);
fs.mkdirSync(SORTIE, { recursive: true });

// 3G lente : 400 kbit/s (50 ko/s) et 400 ms. En ligne, l'appli et le SDK arrivent compressés (gzip, ~3,3 fois moins
// lourds) ; le banc les sert bruts : le débit de CDP est donc multiplié par 3 pour garder le même temps de chargement.
const RESEAU_3G = { offline: false, latency: 400, downloadThroughput: 150_000, uploadThroughput: 50_000 };

const GUETTEUR = () => {
  if (!/^https?:$/.test(location.protocol) || window.__sonde) return;
  const S = window.__sonde = { evts: [], etape: 'départ', dernier: {} };
  const note = (type, detail) => S.evts.push({ t: Math.round(performance.now()), etape: S.etape, type, detail });
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration >= 250) note('gel', Math.round(e.duration)); })
      .observe({ type: 'longtask', buffered: true });
  } catch (e) { /* pas de longtask */ }
  const visible = (el) => {
    if (!el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : !!el.offsetParent;
  };
  const ATTENTE = '#loading:not([hidden]), .spinner, .spinner-inline, .splash-dots, [aria-busy="true"], [data-retour], .roue, .chargement, .pqc, .page-charge';
  const MOTS_ATTENTE = /Chargement|Un instant|Envoi|Connexion|On y est presque|patiente|en cours|se prépare|Ça sonne|Reconnexion|…/i;
  const coupe = (el) => {
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(cs.overflowX) && el.clientWidth > 0) return 'coupé';
    const r = el.getBoundingClientRect();
    if (r.right > innerWidth + 1 && r.width > 0) return 'sort de l\'écran';
    return '';
  };
  const tour = () => {
    try {
      const corps = document.body;
      if (!corps) return;
      // Ce qui se voit : textes, images, vidéos, boutons.
      const tout = [...corps.querySelectorAll('h1,h2,h3,p,span,button,a,label,li,img,video,canvas,svg,input,textarea,select,.tile,div')];
      let contenu = 0; let attente = false;
      const coupes = [];
      for (const el of tout) {
        if (el.closest('.nav, #bottom-nav, nav, header, .topbar, #toast')) continue;
        const aTexte = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        const media = /^(IMG|VIDEO|CANVAS|INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
        if (!aTexte && !media) continue;
        if (!visible(el)) continue;
        contenu++;
        if (aTexte && MOTS_ATTENTE.test(el.textContent) && el.textContent.length < 80) attente = true;
        if (aTexte) { const c = coupe(el); if (c) coupes.push(`${c} : « ${el.textContent.trim().slice(0, 50)} » (${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''}, ${el.clientWidth}/${el.scrollWidth})`); }
      }
      if ([...document.querySelectorAll(ATTENTE)].some(visible)) attente = true;
      const vues = [...document.querySelectorAll('main > section, #loading')].filter((e) => !e.hidden).map((e) => e.id).join(',');
      const vide = contenu === 0 && !attente;
      const etat = { vues, vide, attente };
      const d = S.dernier;
      if (vide && !d.videDepuis) d.videDepuis = performance.now();
      if (!vide && d.videDepuis) {
        const duree = performance.now() - d.videDepuis;
        if (duree >= 400) note('écran vide', `${Math.round(duree)} ms (vues : ${d.vues || '?'})`);
        d.videDepuis = 0;
      }
      if (vues !== d.vues) note('vue', vues);
      // Bouton touchable pendant qu'un chargement est affiché dans la même section.
      if (attente) {
        for (const sec of document.querySelectorAll('main > section:not([hidden]), .dialog-back:not(.closing), .sheet:not([hidden])')) {
          const charge = [...sec.querySelectorAll('*')].some((el) => [...el.childNodes].some((n) => n.nodeType === 3 && /Chargement/.test(n.textContent)) && visible(el));
          if (!charge) continue;
          const btns = [...sec.querySelectorAll('button, a.btn, .fab')].filter((b) => visible(b) && !b.disabled && !b.closest('.back, .close, .nav') && !/back|retour|close|fermer/i.test(`${b.className} ${b.id}`));
          const cle = btns.map((b) => b.textContent.trim().slice(0, 30)).join(' | ');
          if (cle && d.boutonsCharge !== cle) note('bouton pendant chargement', `${sec.id || sec.className} : ${cle}`);
          d.boutonsCharge = cle;
        }
      } else d.boutonsCharge = '';
      for (const c of coupes) {
        d.coupes = d.coupes || new Set();
        if (!d.coupes.has(c)) { d.coupes.add(c); note('texte', c); }
      }
      d.vues = vues;
      Object.assign(d, etat);
    } catch (e) { note('sonde', String(e)); }
  };
  setInterval(tour, 120);
  document.addEventListener('DOMContentLoaded', tour);
};

let n = 0;
async function rafale(t, nom, ms = 6000, pas = 600) {
  const fin = Date.now() + ms;
  let i = 0;
  while (Date.now() < fin) {
    const fichier = path.join(SORTIE, `${String(++n).padStart(3, '0')}-${t.nom}-${nom}-${i++}.png`);
    // Capture par CDP : celle de Playwright attend les polices, et ne montre donc jamais l'écran d'un chargement lent.
    try {
      const cdp = t.cdp && !t.page.isClosed() ? t.cdp : null;
      if (cdp) fs.writeFileSync(fichier, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      else await t.page.screenshot({ path: fichier, timeout: 3000 });
    } catch (e) { /* page qui change */ }
    await t.page.waitForTimeout(pas);
  }
}

async function ralentir(t, { cpu = CPU, reseau = RESEAU_3G } = {}) {
  const cdp = await t.context.newCDPSession(t.page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await cdp.send('Network.enable');
  if (reseau) await cdp.send('Network.emulateNetworkConditions', reseau);
  t.cdp = cdp;
  t.debitKo = reseau ? reseau.uploadThroughput / 1000 : 0;
  t.latence = reseau ? reseau.latency : 0;
  if (!t.routesLentes) {
    t.routesLentes = true;
    // Le banc sert lui-même le SDK Firebase (gstatic) et Storage : ces réponses échappent au débit limité de CDP.
    // On les retarde à la main : latence + taille / débit (envoi d'un morceau de fichier : sa taille aussi).
    const tailleSdk = (u) => { try { return fs.statSync(path.join(__dirname, 'node_modules', 'firebase', u.split('?')[0].split('/').pop())).size; } catch (e) { return 300_000; } };
    await t.context.route(/^https:\/\/www\.gstatic\.com\/firebasejs\//, async (route) => {
      if (t.debitKo) await new Promise((ok) => setTimeout(ok, t.latence + (0.3 * tailleSdk(route.request().url())) / t.debitKo));
      return route.fallback();
    });
    await t.context.route(/\/v0\/b\/[^/]+\/o/, async (route) => {
      const corps = route.request().postDataBuffer();
      if (t.debitKo) await new Promise((ok) => setTimeout(ok, t.latence + (corps ? corps.length : 2000) / t.debitKo));
      return route.fallback();
    });
  }
}

async function accueil(t) {
  const retour = t.page.locator('main > section:not([hidden]) .page-head .back');
  if (await retour.count() && await retour.first().isVisible()) await retour.first().click();
  else if (await t.page.locator('.nav-item[data-tab="home"]').isVisible()) await t.page.click('.nav-item[data-tab="home"]');
  await g.attendreVue(t, 'view-home', 60_000);
}

async function etape(t, nom) {
  await t.page.evaluate((e) => { if (window.__sonde) window.__sonde.etape = e; }, nom).catch(() => {});
  t.etapeEnCours = nom;
  t.debutEtape = Date.now();
}

const releves = [];
async function relever(t) {
  const r = await t.page.evaluate(() => {
    const s = window.__sonde || { evts: [] };
    const out = s.evts.splice(0);
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null;
    return { evts: out, memoireMo: mem, noeuds: document.getElementsByTagName('*').length };
  }).catch((e) => ({ evts: [], erreur: String(e) }));
  releves.push({ tel: t.nom, ...r });
  return r;
}

async function chrono(t, nom, fn) {
  await etape(t, nom);
  const d = Date.now();
  let erreur = null;
  try { await fn(); } catch (e) { erreur = String(e.message || e).split('\n').slice(0, 3).join(' / '); }
  const duree = Date.now() - d;
  const r = await relever(t);
  releves.push({ tel: t.nom, etape: nom, dureeMs: duree, erreur });
  console.log(`[${t.nom}] ${nom} : ${(duree / 1000).toFixed(1)} s${erreur ? ` ÉCHEC ${erreur}` : ''} ; ${r.evts.filter((e) => e.type !== 'vue').map((e) => `${e.type} ${e.detail}`).join(' ; ')}`);
}

test.after(() => {
  fs.writeFileSync(path.join(SORTIE, `releves-${LARGEUR}.json`), JSON.stringify(releves, null, 1));
});

test(`Vieux téléphone ${LARGEUR}×${HAUTEUR}, CPU ×${CPU}, 3G lente`, async () => {
  const julie = await banc.telephone('Julie', { largeur: LARGEUR, hauteur: HAUTEUR, android: true });
  await julie.context.addInitScript(GUETTEUR);
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // Quelques envois déjà là, comme une vraie famille.
  for (let i = 0; i < 6; i++) {
    await banc.s.db.collection(`families/${fid}/posts`).add({ type: 'message', text: `Message ${i} de la famille`, authorName: 'Julie', createdAt: banc.s.Timestamp.fromMillis(Date.now() - i * 3600e3) });
  }

  await ralentir(julie);
  await chrono(julie, 'ouverture', async () => {
    await g.fermerAppli(julie);
    await ralentir(julie);
    const p = g.ouvrir(julie);
    await rafale(julie, 'ouverture', 9000, 300);
    await p;
    await g.attendreVue(julie, 'view-home', 90_000);
    await g.fermerAccueil(julie).catch(() => {});
  });
  await julie.page.screenshot({ path: path.join(SORTIE, `accueil-${LARGEUR}.png`) });

  await chrono(julie, 'photos-page', async () => {
    const p = g.ouvrirTuile(julie, 'photos');
    await rafale(julie, 'photos-page', 3000, 500);
    await p;
  });
  await chrono(julie, 'photo-envoi', async () => {
    await julie.page.click('.fab[data-add="photo"]');
    await julie.page.locator('#sheet-post').waitFor({ state: 'visible', timeout: 30_000 });
    await rafale(julie, 'photo-feuille', 1500, 500);
    await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ largeur: 2400, hauteur: 1800, texte: 'Grande photo' })]);
    await rafale(julie, 'photo-choisie', 4000, 500);
    await g.visible(julie, '#btn-send').waitFor({ timeout: 60_000 });
    await julie.page.fill('#post-text', 'Depuis un vieux téléphone');
    await julie.page.click('#btn-send');
    await rafale(julie, 'photo-envoi', 10_000, 700);
    await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 120_000 });
  });
  await chrono(julie, 'photo-coupure', async () => {
    await julie.page.click('.fab[data-add="photo"]');
    await julie.page.locator('#sheet-post').waitFor({ state: 'visible', timeout: 30_000 });
    await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ largeur: 1600, hauteur: 1200, texte: 'Coupure' })]);
    await g.visible(julie, '#btn-send').waitFor({ timeout: 60_000 });
    await julie.page.fill('#post-text', 'Envoyée pendant une coupure');
    await julie.page.click('#btn-send');
    await julie.page.waitForTimeout(1500);
    await julie.context.setOffline(true);
    await rafale(julie, 'photo-coupure', 10_000, 1000);
    await julie.context.setOffline(false);
    await julie.cdp.send('Network.emulateNetworkConditions', RESEAU_3G).catch(() => {}); julie.debitKo = 50; julie.latence = 400;
    await rafale(julie, 'photo-retour', 8000, 1000);
    await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((p) => p.text === 'Envoyée pendant une coupure'), 'photo de la coupure arrivée', 120_000);
  });
  await chrono(julie, 'video-envoi', async () => {
    await accueil(julie);
    const p = g.ouvrirTuile(julie, 'videos');
    await rafale(julie, 'videos-page', 2500, 500);
    await p;
    await julie.page.click('.fab[data-add="video"]');
    await julie.page.locator('#video-hint').waitFor({ state: 'visible', timeout: 30_000 });
    await julie.page.setInputFiles('#in-video-gallery', await g.video({ secondes: 4 }));
    await rafale(julie, 'video-choisie', 6000, 700);
    await g.visible(julie, '#btn-send').waitFor({ timeout: 90_000 });
    await julie.page.click('#btn-send');
    await rafale(julie, 'video-envoi', 8000, 800);
    await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((p) => p.type === 'video'), 'vidéo arrivée', 120_000);
  });
  await chrono(julie, 'messages', async () => {
    await accueil(julie);
    const p = g.ouvrirTuile(julie, 'messages');
    await rafale(julie, 'messages-page', 3000, 500);
    await p;
  });
  await chrono(julie, 'appel', async () => {
    await accueil(julie);
    const mamie = await tablette.ouvrir(fid, tab);
    await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 30_000 });
    await julie.page.click('#tile-call');
    await rafale(julie, 'appel-question', 1500, 500);
    await g.repondre(julie, 'Appeler');
    await rafale(julie, 'appel-sonne', 4000, 700);
    const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
    const [appel] = await g.attendreBase(async () => { const l = (await g.liste(`families/${fid}/calls`)).filter((c) => c.callerUid === uid); return l.length && l; }, 'appel écrit', 60_000);
    await tablette.decrocher(mamie, appel.id);
    await rafale(julie, 'appel-en-cours', 8000, 1000);
    await julie.page.click('#call-hangup');
    await rafale(julie, 'appel-fin', 3000, 600);
  });
  await chrono(julie, 'reglages', async () => {
    await g.attendreVue(julie, 'view-home', 30_000).catch(() => {});
    await julie.page.click('#nav-reglages');
    await rafale(julie, 'reglages', 3000, 500);
    for (const choix of ['tablette', 'famille']) {
      const b = julie.page.locator(`#view-settings [data-reglages-choix="${choix}"]`);
      if (await b.count()) { await b.click(); await rafale(julie, `reglages-${choix}`, 2500, 600); }
    }
    const pr = julie.page.locator('#view-settings [data-reglages-choix="profil"]');
    if (await pr.count()) { await pr.click(); await rafale(julie, 'profil', 2500, 600); }
  });
  await chrono(julie, 'aide-chat', async () => {
    await julie.page.click('#nav-aide');
    await rafale(julie, 'aide', 3000, 500);
    const b = julie.page.locator('#support-assistant');
    if (await b.isVisible()) {
      await b.click();
      await rafale(julie, 'chat-ouvert', 4000, 600);
      const zone = julie.page.locator('.ps-panneau textarea');
      if (await zone.isVisible()) {
        await zone.fill('La tablette ne sonne plus');
        await zone.press('Enter');
        await rafale(julie, 'chat-question', 8000, 800);
      }
    }
  });
  await chrono(julie, 'coupure-accueil', async () => {
    await g.fermerAppli(julie);
    await ralentir(julie, { reseau: { offline: false, latency: 2000, downloadThroughput: 18_000, uploadThroughput: 6000 } });
    const p = g.ouvrir(julie).catch(() => {});
    await rafale(julie, 'reseau-tres-lent', 14_000, 1000);
    await p;
    await g.attendreVue(julie, 'view-home', 120_000);
  });
  await chrono(julie, 'sans-reseau-ouverture', async () => {
    await g.fermerAppli(julie);
    await ralentir(julie, { reseau: null });
    await julie.context.setOffline(true);
    await g.ouvrir(julie).catch(() => {});
    await rafale(julie, 'hors-ligne', 8000, 1000);
    await julie.context.setOffline(false);
    await julie.cdp.send('Network.emulateNetworkConditions', RESEAU_3G).catch(() => {}); julie.debitKo = 50; julie.latence = 400;
    await rafale(julie, 'hors-ligne-retour', 6000, 1000);
  });

  // Un 2e proche sur un tout petit écran (320 × 568) qui se connecte sur ce vieux téléphone.
  const paul = await banc.telephone('Paul', { largeur: 320, hauteur: 568, android: true });
  await paul.context.addInitScript(GUETTEUR);
  await ralentir(paul);
  await chrono(paul, 'connexion', async () => {
    const { code } = await banc.s.lire(`families/${fid}`);
    const p = g.ouvrir(paul, `?code=${code}`);
    await rafale(paul, 'connexion-ouverture', 8000, 800);
    await p;
    await g.attendreVue(paul, 'view-login', 90_000);
    await paul.page.fill('#login-email', 'paul@exemple.fr');
    await paul.page.click('#btn-email');
    await rafale(paul, 'connexion-lien', 3000, 600);
    await paul.page.locator('#email-sent').waitFor({ state: 'visible', timeout: 60_000 });
    let codes = [];
    for (let i = 0; i < 100 && !codes.length; i++) { codes = await g.codesEmail('paul@exemple.fr'); if (!codes.length) await paul.page.waitForTimeout(200); }
    await paul.page.goto(g.adresseDuLienMail(codes[codes.length - 1])).catch(() => {});
    await rafale(paul, 'connexion-retour-lien', 8000, 800);
    await g.attendreVue(paul, 'view-moi', 90_000);
    await paul.page.screenshot({ path: path.join(SORTIE, 'paul-moi-320.png'), fullPage: true });
    await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme' });
    await rafale(paul, 'connexion-moi-envoye', 6000, 800);
    await g.attendreVue(paul, 'view-join', 90_000);
    await paul.page.screenshot({ path: path.join(SORTIE, 'paul-join-320.png'), fullPage: true });
  });
  banc.tolerer(julie, /.*/);
  banc.tolerer(paul, /.*/);
});
