// Visite guidée « nouveau proche » (04/12) : le frère de Tanguy, invité par e-mail, de l'e-mail à l'appel vidéo.
// Chaque écran est photographié (VISITE_CAPTURES) pour être relu à l'œil ; chaque étape qui casse est notée, la
// suite est jouée. PERSONA : iphone-safari, iphone-chrome, iphone-installee (WebKit), android-chrome, android-samsung.
const fs = require('node:fs');
const path = require('node:path');
const { test, assert, banc, g, s, brancher, chezMamie, commandeLivree, brancherChezMamie, entrerDansSaFamille, enDirect, enGrand, doubleAppui } = require('../commun');

brancher();

const PERSONA = process.env.PERSONA || (banc.WEBKIT ? 'iphone-safari' : 'android-chrome');
const DOSSIER = process.env.VISITE_CAPTURES || path.join(__dirname, 'captures', PERSONA);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const AGENTS = {
  'iphone-safari': null,
  'iphone-chrome': `${IPHONE}CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1`,
  'iphone-installee': `${IPHONE}Version/18.1 Mobile/15E148 Safari/604.1`,
  'android-chrome': null,
  'android-samsung': 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
};
const INSTALLEE = PERSONA === 'iphone-installee';

async function telephoneDuFrere() {
  const t = await banc.telephone('Paul', banc.WEBKIT ? {} : { largeur: 360, hauteur: 740 });
  const agent = AGENTS[PERSONA];
  await t.context.addInitScript(({ a, st }) => {
    if (a) Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => a, configurable: true });
    if (st) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
  }, { a: agent, st: INSTALLEE });
  // Notifications : possibles sur Android et dans l'appli installée d'un iPhone ; pas dans Safari ni Chrome d'iPhone.
  const notifs = !banc.WEBKIT || INSTALLEE;
  if (notifs) {
    await t.context.route('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js', (route) => route.fulfill({
      status: 200, headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' },
      body: `export async function isSupported() { return true; }
        export function getMessaging() { return {}; }
        export function onMessage() { return () => {}; }
        export async function getToken() { return 'jeton-web-visite-${'w'.repeat(40)}'; }`,
    }));
  }
  await t.context.addInitScript((oui) => {
    if (!oui) { try { delete window.Notification; } catch (e) { /* rien */ } return; }
    class Notif {
      static get permission() { return localStorage.getItem('test.permission') || 'default'; }
      static async requestPermission() { await new Promise((ok) => setTimeout(ok, 600)); localStorage.setItem('test.permission', 'granted'); return 'granted'; }
    }
    window.Notification = Notif;
  }, notifs);
  return t;
}

test(`Visite : nouveau proche (${PERSONA})`, { timeout: 30 * 60_000 }, async () => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
  const constats = [];
  const notes = {};
  let n = 0;
  const shot = async (t, nom, { entier = false } = {}) => {
    n += 1;
    const f = path.join(DOSSIER, `${String(n).padStart(2, '0')}-${nom}.png`);
    await t.page.screenshot({ path: f, fullPage: entier }).catch((e) => console.log(`# capture ratée ${nom} : ${e.message}`));
  };
  const texte = (t) => t.page.evaluate(() => {
    const vus = [...document.querySelectorAll('main > section:not([hidden]), .dialog-back, .guide-back, .intro-back, .sheet:not([hidden]), #call:not([hidden]), #incoming:not([hidden])')];
    return vus.map((e) => e.innerText.replace(/\n+/g, ' | ')).join(' ### ');
  }).catch(() => '?');
  const etape = async (nom, fn) => {
    const debut = Date.now();
    try { await fn(); console.log(`# ✓ ${nom} (${Math.round((Date.now() - debut) / 100) / 10} s)`); }
    catch (e) {
      constats.push({ etape: nom, erreur: String(e.message || e).split('\n').slice(0, 12).join('\n') });
      console.log(`# ✗ ${nom}\n${String(e.message || e).split('\n').slice(0, 12).join('\n').replace(/^/gm, '#    ')}`);
      for (const t of Object.values(gens)) if (t && !t.page.isClosed()) await shot(t, `ECHEC-${t.nom}`);
    }
  };
  const gens = {};
  const accueil = async (t) => {
    for (let i = 0; i < 5; i++) {
      for (const id of ['post-close', 'reminder-close']) if (await t.page.locator(`#${id}`).isVisible().catch(() => false)) { await t.page.click(`#${id}`).catch(() => {}); await t.page.waitForTimeout(500); }
      if (await t.page.locator('#view-home').isVisible() && !(await t.page.locator('.sheet:not([hidden])').count())) return;
      const fenetre = t.page.locator('.dialog-back:not(.closing) .dialog button').last();
      const bas = t.page.locator('.nav-item[data-tab="home"]');
      const fleche = t.page.locator('[id^="view-"]:not([hidden]) .back').first();
      if (await fenetre.isVisible().catch(() => false)) await fenetre.click({ timeout: 3000 }).catch(() => {});
      else if (await bas.isVisible().catch(() => false)) await bas.click({ timeout: 3000 }).catch(() => {});
      else if (await fleche.isVisible().catch(() => false)) await fleche.click({ timeout: 3000 }).catch(() => {});
      await t.page.waitForTimeout(600);
    }
    await g.attendreVue(t, 'view-home');
  };

  // ---------- Tanguy a commandé, la tablette est chez Mamie, il est entré ----------
  const tanguy = await banc.telephone('Tanguy');
  gens.tanguy = tanguy;
  await g.inscrire(tanguy, 'tanguy@exemple.fr', 'Tanguy', { genre: 'homme' });
  const { mamie } = await commandeLivree({ email: 'tanguy@exemple.fr' });
  gens.mamie = mamie;
  const fid = await brancherChezMamie(mamie);
  await entrerDansSaFamille(tanguy, fid);
  await enDirect(mamie, 120_000).catch(() => {});
  // Comme chez Mamie : la tablette a une carte SIM, donc un numéro.
  for (const m of await g.liste(`families/${fid}/members`)) if (m.role === 'tablette') await s.db.doc(`families/${fid}/members/${m.id}`).update({ telephone: '06 98 76 54 32' });
  notes.mailsTanguy = s.boite.filter((m) => m.a === 'tanguy@exemple.fr').map((m) => m.sujet);
  await shot(tanguy, 'tanguy-accueil');

  // ---------- Tanguy invite son frère ----------
  await tanguy.page.click('#btn-invite');
  await g.attendreVue(tanguy, 'view-invite');
  await shot(tanguy, 'tanguy-inviter');
  await tanguy.page.fill('#invite-email', 'paul@exemple.fr');
  await tanguy.page.click('#form-invite button[type=submit]');
  await shot(tanguy, 'tanguy-inviter-confirmer');
  await g.repondre(tanguy, 'Inviter');
  await g.toast(tanguy, 'Invitation envoyée à');
  await shot(tanguy, 'tanguy-invitation-envoyee');
  const mail = g.dernierMail('paul@exemple.fr');
  notes.mailInvitation = { sujet: mail.sujet, texte: mail.texte };
  fs.writeFileSync(path.join(DOSSIER, 'mail-invitation.html'), mail.html || '');

  // ---------- Le frère ----------
  const paul = await telephoneDuFrere();
  gens.paul = paul;
  const p = paul.page;
  // L'e-mail tel qu'il le voit sur son téléphone.
  await p.setContent(mail.html || `<pre>${mail.texte}</pre>`);
  await shot(paul, 'mail-invitation', { entier: true });

  await etape('Connexion', async () => {
    const codes = await g.codesEmail('paul@exemple.fr');
    if (!INSTALLEE) {
      await p.goto(g.adresseDuLienMail(codes[codes.length - 1]));
    } else {
      // Appli déjà sur l'écran d'accueil : le lien du mail s'ouvre dans Safari, pas dans l'appli. Il ouvre l'appli.
      await g.ouvrir(paul);
      await g.attendreVue(paul, 'view-login');
      await p.waitForTimeout(700);
      await shot(paul, 'connexion');
      await p.click('#login-email'); await p.keyboard.type('paul@exemple.fr');
      await p.click('#btn-email');
      await g.attendreVue(paul, 'view-code');
      await p.waitForTimeout(700);
      notes.codeDemande = await texte(paul);
      await shot(paul, 'code-demande');
      const m = g.dernierMail('paul@exemple.fr');
      notes.mailCode = { sujet: m.sujet, texte: m.texte };
      fs.writeFileSync(path.join(DOSSIER, 'mail-code.html'), m.html || '');
      const code = g.codeRecu('paul@exemple.fr');
      assert.ok(code, `code reçu par e-mail (${m.sujet})`);
      await p.click('#login-code'); await p.keyboard.type(code);
      await shot(paul, 'code-tape');
      await p.waitForTimeout(400);
      notes.codeParti = await p.locator('#btn-code').getAttribute('aria-busy') === 'true' || !(await p.locator('#view-code').isVisible()) ? 'le 6e chiffre envoie tout seul' : 'il faut toucher « Entrer »';
      if (/toucher/.test(notes.codeParti)) await p.click('#btn-code');
    }
    await p.waitForFunction(() => [...document.querySelectorAll('main > section')].some((e) => !e.hidden && !['view-login', 'view-code'].includes(e.id)), null, { timeout: 30_000 });
    await p.waitForTimeout(800);
    notes.apresConnexion = await g.vue(paul);
    await shot(paul, 'apres-connexion');
  });

  await etape('Invitation (appli installée : par où entre-t-il ?)', async () => {
    await p.waitForTimeout(1500);
    if ((await g.vue(paul)) === 'view-invited') {
      notes.invitation = await texte(paul);
      await shot(paul, 'invitation');
      await p.locator('#invited-rejoindre:visible, #invitations button[type=submit]:visible').first().click();
      await p.waitForTimeout(1000);
    }
  });

  await etape('Vos informations', async () => {
    await g.attendreVue(paul, 'view-moi');
    notes.moi = await texte(paul);
    await shot(paul, 'vos-informations-vide', { entier: true });
    // Une question par page (Tanguy, 29/12). Il touche « Continuer » sans rien remplir : que lui dit-on ?
    const suite = async () => { await p.click('#moi-suite'); await p.waitForTimeout(600); };
    await p.fill('#moi-prenom', '');
    await suite();
    notes.moiVide = await p.locator('#form-moi .error:visible').allInnerTexts();
    await shot(paul, 'vos-informations-continuer-vide');
    await p.click('#moi-prenom'); await p.keyboard.type('Paul');
    await p.click('#form-moi .genre-btn[data-genre="homme"]');
    await suite();
    await shot(paul, 'votre-photo');
    await p.setInputFiles('#in-moi-gallery', await g.photo({ largeur: 800, hauteur: 800, texte: 'Paul' }));
    await p.locator('#moi-photo').waitFor({ state: 'visible' });
    await suite();
    await shot(paul, 'votre-numero');
    const avant = await g.effacerPlafondsSms();
    await p.click('#moi-tel'); await p.keyboard.type('0611223344');
    await suite();
    await shot(paul, 'votre-code');
    await g.etapeCode(paul, 'taper', avant);
    const listes = p.locator('#form-moi button.liste-papote:visible');
    for (const [k, tx] of [[0, '12'], [1, 'mai'], [2, '1985']]) {
      await listes.nth(k).click();
      const menu = p.locator('.liste-papote-menu');
      await menu.waitFor();
      if (k === 2) await shot(paul, 'anniversaire-liste');
      await menu.locator('.liste-papote-choix').filter({ hasText: new RegExp(`^${tx}$`, 'i') }).click();
      await menu.waitFor({ state: 'detached' });
    }
    await shot(paul, 'anniversaire-rempli');
    await suite();
    await p.waitForFunction(() => ['view-home', 'view-invited'].some((v) => !document.getElementById(v).hidden), null, { timeout: 30_000 });
    await p.waitForTimeout(800);
    if ((await g.vue(paul)) === 'view-invited') {
      notes.invitationApresInfos = await texte(paul);
      await shot(paul, 'invitation-apres-infos');
      await p.locator('#invited-rejoindre:visible, #invitations button[type=submit]:visible').first().click();
    }
    await g.attendreVue(paul, 'view-home', 30_000);
  });

  await etape('Accueil : guide, cartes à faire', async () => {
    await p.waitForTimeout(1200);
    notes.accueil1 = await texte(paul);
    await shot(paul, 'accueil-arrivee');
    // Le petit guide, page par page.
    for (let i = 0; i < 6 && await p.locator('.guide-back, .premier').count(); i++) {
      notes[`guide${i}`] = (await p.locator('.guide-back, .premier').first().innerText()).replace(/\n+/g, ' | ');
      await shot(paul, `guide-${i + 1}`);
      const suivant = p.locator('.guide-back button').filter({ hasText: /Suivant|Compris|Terminer|C'est parti|Commencer/ }).first();
      if (await suivant.count()) await suivant.click(); else await p.click('#premier-tard');
      await p.waitForTimeout(700);
    }
    await p.waitForTimeout(800);
    notes.accueil2 = await texte(paul);
    notes.cartes = await p.evaluate(() => [...document.querySelectorAll('#btn-install, #badges [data-badge]')].filter((e) => !e.hidden && e.offsetParent).map((e) => `${e.id} : ${e.innerText.replace(/\n+/g, ' | ')}`));
    await shot(paul, 'accueil');
    await shot(paul, 'accueil-entier', { entier: true });
  });

  await etape('La cloche : quelle notification à l\'arrivée ?', async () => {
    await p.click('#btn-bell');
    await p.waitForTimeout(900);
    notes.cloche = await texte(paul);
    await shot(paul, 'cloche');
    await accueil(paul);
  });

  await etape('Installer Papote', async () => {
    if (!(await p.locator('#btn-install').isVisible())) { notes.installer = 'pas de carte Installer'; return; }
    await p.click('#btn-install');
    await p.waitForTimeout(900);
    notes.installer = await texte(paul);
    await shot(paul, 'installer');
    const b = p.locator('.dialog-back:not(.closing) .dialog button').last();
    if (await b.count()) { await p.waitForTimeout(600); await b.click(); }
    await p.waitForTimeout(600);
  });

  await etape('Cartes à faire : chacune touchée', async () => {
    const ids = await p.evaluate(() => [...document.querySelectorAll('#badges [data-badge]')].filter((e) => !e.hidden && e.offsetParent).map((e) => e.id));
    notes.cartesTouchees = {};
    for (const id of ids) {
      const el = p.locator(`#${id}`);
      if (!(await el.isVisible().catch(() => false))) continue;
      await el.scrollIntoViewIfNeeded().catch(() => {});
      await shot(paul, `carte-${id}`);
      // Cartes compactes (23/12) : le toucher ouvre sa petite fenêtre ; le prélèvement n'est pas touché (page Stripe).
      const cible = id === 'sepa-encart' ? null : el;
      if (!cible) continue;
      await cible.click({ timeout: 5000 }).catch((e) => { notes.cartesTouchees[id] = `toucher impossible : ${e.message.split('\n')[0]}`; });
      await p.waitForTimeout(1200);
      notes.cartesTouchees[id] = notes.cartesTouchees[id] || await texte(paul);
      await shot(paul, `carte-${id}-touchee`);
      for (let i = 0; i < 3; i++) {
        const b = p.locator('.dialog-back:not(.closing) .dialog button').last();
        if (!(await b.count())) break;
        await p.waitForTimeout(600); await b.click().catch(() => {}); await p.waitForTimeout(600);
      }
      if ((await g.vue(paul)) !== 'view-home') { await shot(paul, `carte-${id}-page`); await p.goBack().catch(() => {}); await p.waitForTimeout(800); }
      if ((await g.vue(paul)) !== 'view-home') await p.click('.nav-item[data-tab="home"]').catch(() => {});
      await p.waitForTimeout(500);
    }
  });

  await etape('Première photo', async () => {
    await g.attendreVue(paul, 'view-home');
    await p.click('#photo-nudge');
    await p.locator('#sheet-post').waitFor({ state: 'visible' });
    await p.waitForTimeout(500);
    notes.feuillePhoto = (await p.locator('#sheet-post').innerText()).replace(/\n+/g, ' | ');
    await shot(paul, 'photo-feuille');
    // « Appareil photo » d'abord : que se passe-t-il ?
    const appareil = p.waitForEvent('filechooser', { timeout: 6000 }).catch(() => null);
    await p.click('#pick-camera');
    const ch = await appareil;
    await p.waitForTimeout(700);
    notes.appareilPhoto = ch ? 'appareil photo du téléphone ouvert' : `pas d'appareil photo : ${await texte(paul)}`;
    await shot(paul, 'photo-appareil');
    for (let i = 0; i < 2; i++) { const b = p.locator('.dialog-back:not(.closing) .dialog button').last(); if (await b.count()) { await p.waitForTimeout(600); await b.click().catch(() => {}); await p.waitForTimeout(500); } }
    if (!(await p.locator('#sheet-post').isVisible())) { await p.click('#photo-nudge'); await p.locator('#sheet-post').waitFor({ state: 'visible' }); }
    const galerie = p.waitForEvent('filechooser');
    await p.locator('#sheet-post button, #sheet-post label').filter({ hasText: /Galerie|Choisir/ }).first().click();
    await (await galerie).setFiles(await g.photo({ texte: 'Coucou Mamie', nom: 'coucou.jpg' }));
    await g.visible(paul, '#btn-send').waitFor();
    await p.waitForTimeout(500);
    await shot(paul, 'photo-apercu');
    await p.click('#post-text').catch(() => {}); await p.keyboard.type('Bonjour Mamie');
    await p.click('#btn-send');
    await g.toast(paul, 'Envoyé');
    const debut = Date.now();
    await shot(paul, 'photo-envoyee');
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    notes.photoSurTabletteS = Math.round((Date.now() - debut) / 100) / 10;
    notes.photoChezMamie = await enGrand(mamie);
    await shot(mamie, 'mamie-photo');
    await mamie.toucher('#overlay-close');
    await p.waitForTimeout(2500);
    notes.apresPhoto = await texte(paul);
    await shot(paul, 'photo-vue');
  });

  await etape('Première vidéo', async () => {
    await accueil(paul);
    await g.ouvrirTuile(paul, 'videos');
    await shot(paul, 'videos-vide');
    await p.click('.fab[data-add="video"]');
    await p.waitForTimeout(700);
    notes.feuilleVideo = (await p.locator('#sheet-post').innerText()).replace(/\n+/g, ' | ');
    await shot(paul, 'video-feuille');
    if (banc.WEBKIT) { notes.video = 'NON REJOUÉ : le Safari simulé ne sait pas préparer une vidéo (MediaRecorder absent), le vrai iPhone si'; await accueil(paul); return; }
    await p.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
    await g.visible(paul, '#btn-send').waitFor({ timeout: 30_000 });
    await shot(paul, 'video-apercu');
    await p.click('#btn-send');
    await g.toast(paul, 'Envoyé');
    await chezMamie(mamie, '#overlay.mode-video:not([hidden])', 120_000);
    await shot(mamie, 'mamie-video');
    await mamie.toucher('#overlay-play');
    await mamie.page.waitForTimeout(2200);
    await mamie.page.evaluate(() => window.Papote.onVoiceEnded({}));
    await mamie.toucher('#overlay-close');
    await p.waitForTimeout(2000);
    await shot(paul, 'video-vue');
    await accueil(paul);
  });

  await etape('Appel vidéo vers Mamie', async () => {
    await accueil(paul);
    await p.locator('#tile-call:not([disabled])').waitFor({ timeout: 30_000 });
    await p.click('#tile-call');
    notes.appelQuestion = await g.texteFenetre(paul);
    await shot(paul, 'appel-question');
    await g.repondre(paul, 'Appeler');
    await p.locator('#call').waitFor({ state: 'visible' });
    await p.waitForTimeout(1500);
    notes.appelSonne = (await p.locator('#call').innerText()).replace(/\n+/g, ' | ');
    await shot(paul, 'appel-sonne');
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    await shot(mamie, 'mamie-sonne');
    await doubleAppui(mamie, '#ring-answer');
    await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
    await p.waitForFunction(() => { const v = document.getElementById('call-remote'); return v && v.srcObject && v.readyState >= 2 && v.videoWidth > 0; }, null, { timeout: 25_000 });
    await p.waitForTimeout(2000);
    notes.enAppel = (await p.locator('#call').innerText()).replace(/\n+/g, ' | ');
    await shot(paul, 'en-appel');
    await shot(mamie, 'mamie-en-appel');
    const mesure = (t, id) => t.page.evaluate((x) => { const v = document.getElementById(x); if (!v) return 'absent'; const c = document.createElement('canvas'); c.width = 80; c.height = 45; let clairs = -1; try { const k = c.getContext('2d'); k.drawImage(v, 0, 0, 80, 45); const d = k.getImageData(0, 0, 80, 45).data; clairs = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) clairs++; } catch (e) { clairs = String(e); } const r = v.getBoundingClientRect(); return { l: v.videoWidth, h: v.videoHeight, pret: v.readyState, t: v.currentTime, clairs, visible: !!v.offsetParent, boite: [Math.round(r.width), Math.round(r.height)], pistes: v.srcObject ? v.srcObject.getVideoTracks().map((k) => `${k.readyState}/${k.enabled}/${k.muted}`) : null }; }, id);
    await p.waitForTimeout(5000);
    notes.imageChezMamie = await mesure(mamie, 'call-remote');
    notes.imageChezPaul = await mesure(paul, 'call-remote');
    notes.retourChezPaul = await mesure(paul, 'call-local');
    notes.ecranMamieEnAppel = await mamie.page.evaluate(() => document.getElementById('call-view').innerText.replace(/\s+/g, ' ').slice(0, 200));
    await shot(paul, 'en-appel-5s');
    await shot(mamie, 'mamie-en-appel-5s');
    await p.click('#call-hangup');
    await p.locator('#call').waitFor({ state: 'hidden', timeout: 15_000 });
    await p.waitForTimeout(800);
    await shot(paul, 'appel-fini');
  });

  await etape('Mamie appelle Paul', async () => {
    await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
    await mamie.toucher('#view-home .call-btn');
    await chezMamie(mamie, '.call-person', 15_000);
    await shot(mamie, 'mamie-qui-appeler');
    const b = await mamie.page.locator('.call-person', { hasText: 'Paul' }).first().boundingBox();
    await mamie.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await p.locator('#incoming').waitFor({ state: 'visible', timeout: 30_000 });
    await p.waitForTimeout(700);
    notes.appelEntrant = (await p.locator('#incoming').innerText()).replace(/\n+/g, ' | ');
    await shot(paul, 'appel-entrant');
    await p.click('#incoming-answer');
    await mamie.page.locator('.call-title', { hasText: 'En ligne avec Paul' }).waitFor({ timeout: 20_000 });
    await p.waitForTimeout(2000);
    notes.enAppel2 = (await p.locator('#call').innerText()).replace(/\n+/g, ' | ');
    await shot(paul, 'en-appel-recu');
    await shot(mamie, 'mamie-en-ligne');
    await p.click('#call-hangup');
    await p.locator('#call').waitFor({ state: 'hidden', timeout: 15_000 });
    await mamie.page.waitForFunction(() => { const c = document.querySelector('.call-out'); return !c || c.hasAttribute('hidden'); }, null, { timeout: 15_000 }).catch(() => {});
  });

  await etape('Rappels', async () => {
    await p.waitForTimeout(800);
    await accueil(paul);
    await g.ouvrirTuile(paul, 'agenda');
    await p.waitForTimeout(800);
    notes.rappelsVide = await texte(paul);
    await shot(paul, 'rappels-vide');
    const plus = p.locator('#view-agenda .fab, #view-agenda button').filter({ visible: true });
    notes.rappelsBoutons = await plus.allInnerTexts();
    await p.locator('#view-agenda .fab').first().click();
    await p.waitForTimeout(900);
    notes.rappelFeuille = await p.evaluate(() => [...document.querySelectorAll('.sheet:not([hidden]), .dialog-back')].map((e) => e.innerText.replace(/\n+/g, ' | ')).join(' ### '));
    await shot(paul, 'rappel-nouveau');
    await p.click('#rem-title'); await p.keyboard.type('Prendre le cachet du matin');
    await shot(paul, 'rappel-rempli', { entier: true });
    await p.locator('#form-reminder button[type=submit]').click();
    await p.waitForTimeout(1500);
    notes.rappelApres = await texte(paul);
    notes.rappelErreurs = await p.locator('#form-reminder .error:visible').allInnerTexts().catch(() => []);
    await shot(paul, 'rappel-enregistre');
  });

  await etape('Réglages : La tablette, Mon profil', async () => {
    if (await p.locator('#reminder-close').isVisible().catch(() => false)) await p.click('#reminder-close');
    await accueil(paul);
    await p.click('#nav-reglages');
    await p.waitForTimeout(900);
    notes.reglages = await texte(paul);
    await shot(paul, 'reglages', { entier: true });
    await p.click('#view-settings [data-reglages-choix="profil"]').catch(() => {});
    await p.waitForTimeout(900);
    notes.profil = await texte(paul);
    await shot(paul, 'profil', { entier: true });
    await accueil(paul);
    await shot(paul, 'accueil-fin');
  });

  await etape('Réglages, Aide, Notifications : un regard', async () => {
    for (const b of await p.locator('.sheet:not([hidden]) .close, .sheet:not([hidden]) [data-close]').all()) await b.click().catch(() => {});
    await p.keyboard.press('Escape').catch(() => {});
    await p.waitForTimeout(500);
  });

  fs.writeFileSync(path.join(DOSSIER, 'mails.json'), JSON.stringify(s.boite.map((m) => ({ a: m.a, sujet: m.sujet, texte: m.texte, html: m.html })), null, 1));
  fs.writeFileSync(path.join(DOSSIER, 'notes.json'), JSON.stringify({ persona: PERSONA, constats, notes }, null, 1));
  console.log(`# ${constats.length} étape(s) en échec`);
});
