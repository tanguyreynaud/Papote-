// Répétition du jour J : une journée entière chez Mamie, d'une traite, avec la MÊME famille du matin au lendemain
// (Julie qui a payé, Marc invité par e-mail, Léa entrée avec le code). Les autres fichiers jouent chaque moment à
// part, sur une famille neuve ; ici tout s'enchaîne, comme le 12/12 : ce qui reste d'un moment (carte « a essayé de
// vous appeler », photo encore à l'écran, SOS annulé) est là au moment suivant.
//
//   matin      colis, « Commencer », Julie entre, première photo (délai mesuré), Marc et Léa rejoignent
//   journée    3 photos de Marc (toucher la photo = suivante), vidéo de Léa, message ; appel de Marc, Mamie appelle
//              Léa, Mamie appelle Julie qui ne répond pas ; SOS annulé (personne prévenu), vrai SOS (qui sonne ?)
//   après-midi box coupée puis revenue ; chargeur débranché (bandeau, alerte aux responsables), rebranché ;
//              la limite de charge 60/70 jouée sur deux jours
//   soir       veille : une photo attend le matin, un appel sonne quand même ; le matin elle s'affiche
//   lendemain  3 envois pas vus : alerte aux responsables, « Un petit appel ? » sur l'accueil ; Mamie touche, c'est fini
//
// Une étape qui échoue n'arrête pas la journée : elle est notée, l'écran de chacun est gardé (captures-journee/),
// la suite est jouée, et l'essai échoue à la fin avec la liste entière.

const fs = require('node:fs');
const path = require('node:path');
const { test, assert, banc, g, s, brancher, chezMamie, commandeLivree, brancherChezMamie, entrerDansSaFamille, envoyerPhoto,
  enDirect, enGrand, diagnostic, doubleAppui } = require('../commun');

brancher();

const CAPTURES = process.env.PAPOTE_CAPTURES_JOURNEE || path.join(__dirname, '..', 'captures-journee');
const sec = (depuis) => Math.round((Date.now() - depuis) / 100) / 10;
const posts = async (fid) => (await g.liste(`families/${fid}/posts`)).sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
const appelsBase = async (fid) => (await g.liste(`families/${fid}/calls`)).sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
const imageRecue = (t, id, delai = 25_000) => t.page.waitForFunction((x) => {
  const v = document.getElementById(x);
  return v && v.srcObject && v.readyState >= 2 && v.videoWidth > 0;
}, id, { timeout: delai });
const endormie = (mamie) => mamie.page.evaluate(() => {
  const h = document.querySelector('.night-clock');
  if (!h) return false;
  const e = h.parentNode;
  return getComputedStyle(e).display !== 'none' && Number(getComputedStyle(e).opacity) > 0.9;
});
const texteEcran = (t) => t.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 500)).catch(() => '?');
const activite = async (t) => ((await t.page.locator('#activity').isVisible().catch(() => false)) ? (await t.page.locator('#activity').innerText()).replace(/\s+/g, ' ').trim() : '');

/** Retour à l'accueil d'où qu'on soit : barre du bas si elle est là, sinon la flèche de la page (Inviter, Notifications…). */
async function accueil(t) {
  for (let i = 0; i < 5; i++) {
    if (await t.page.locator('#view-home').isVisible()) return;
    const fenetre = t.page.locator('.dialog-back:not(.closing) .dialog button').first();
    const bas = t.page.locator('.nav-item[data-tab="home"]');
    const fleche = t.page.locator('[id^="view-"]:not([hidden]) .back').first();
    if (await fenetre.isVisible().catch(() => false)) await fenetre.click({ timeout: 3000 }).catch(() => {});
    else if (await bas.isVisible().catch(() => false)) await bas.click({ timeout: 3000 }).catch(() => {});
    else if (await fleche.isVisible().catch(() => false)) await fleche.click({ timeout: 3000 }).catch(() => {});
    await t.page.waitForTimeout(500);
  }
  await g.attendreVue(t, 'view-home');
}

/**
 * La limite de charge de la Blackview (70 %) jouée sur deux jours, avec la vraie règle de l'appli (Charge.decider) :
 * la tablette reste branchée, la charge se coupe à 70 %, l'appli la relance sous 60 %. Renvoie le niveau le plus bas
 * et le plus haut, et ce que l'appli a fait. relance : 'marche' (la mini-appli rouvre la charge), 'sans-effet' (elle
 * répond mais rien ne repart), 'absente' (pas de mini-appli sur la tablette).
 */
async function chargeSurDeuxJours(mamie, { relance = 'marche', baissePourCentHeure = 3, montePourCentHeure = 25 } = {}) {
  const PAS = 30_000; // le chien de garde regarde toutes les 30 s environ
  let niveau = 70; let charge = false; let dernierEssai = -30 * 60_000; let essaiRate = false; let dernierRedem = null;
  let bas = 100; let haut = 0; let reglages = 0; let redemarrages = 0;
  for (let t = 5 * 60_000; t <= 48 * 3600_000; t += PAS) {
    niveau += (charge ? montePourCentHeure : -baissePourCentHeure) * PAS / 3600_000;
    if (charge && niveau >= 70) { niveau = 70; charge = false; essaiRate = false; } // la Blackview coupe à sa limite
    if (niveau < 0) niveau = 0;
    const entier = Math.floor(niveau);
    bas = Math.min(bas, entier); haut = Math.max(haut, entier);
    // Seuls les instants où la règle peut changer d'avis sont demandés à l'appli (branchée, sans charge, sous 60 %).
    if (charge || entier >= 60) continue;
    const geste = await mamie.pont('charge', true, charge, entier, t - dernierEssai, essaiRate, dernierRedem === null ? Number.MAX_SAFE_INTEGER : t - dernierRedem, false);
    if (geste === 'REGLAGE') {
      reglages += 1; dernierEssai = t;
      if (relance === 'marche') charge = true;
      else if (relance === 'absente') essaiRate = true;
    } else if (geste === 'REDEMARRER') {
      redemarrages += 1; dernierRedem = t; charge = true; // au redémarrage, la Blackview rouvre la charge (T-003, 22/11)
      dernierEssai = t - 30 * 60_000;
    }
  }
  return { bas, haut, reglages, redemarrages };
}

test('Une journée entière chez Mamie, la même famille du matin au lendemain (répétition du 12/12)', { timeout: 40 * 60_000 }, async (ctx) => {
  fs.rmSync(CAPTURES, { recursive: true, force: true });
  fs.mkdirSync(CAPTURES, { recursive: true });
  const constats = []; // { etape, erreur }
  const mesures = {};
  const gens = {};
  let n = 0;
  let debranchee = false;
  // PAPOTE_ETAPES=<motif> : ne jouer que les étapes dont le nom convient (mise au point) ; l'arrivée des proches reste jouée.
  const SEULES = process.env.PAPOTE_ETAPES ? new RegExp(process.env.PAPOTE_ETAPES, 'i') : null;
  const photoEcran = async (nom) => {
    n += 1;
    for (const [qui, t] of Object.entries(gens)) {
      if (!t || t.page.isClosed()) continue;
      await t.page.screenshot({ path: path.join(CAPTURES, `${String(n).padStart(2, '0')}-${nom}-${qui}.png`) }).catch(() => {});
    }
  };
  /** Après un échec : chacun raccroche, ferme sa fenêtre, revient à l'accueil ; la tablette ferme ce qui est en grand. */
  const remettreAuCalme = async () => {
    for (const [qui, t] of Object.entries(gens)) {
      if (!t || t.page.isClosed()) continue;
      if (qui === 'mamie') {
        if (t.horsLigne) await t.reseau(true).catch(() => {});
        if (debranchee) { debranchee = false; await t.etat({ secteur: true }).catch(() => {}); await t.pont('batterie', 66, true, true).catch(() => {}); }
        for (const sel of ['#call-out-hangup', '.sos-cancel', '.call-out .call-back', '#overlay-close']) {
          if (await t.visible(sel).catch(() => false)) await t.page.locator(sel).first().click({ timeout: 2000 }).catch(() => {});
        }
        continue;
      }
      for (const sel of ['#call-hangup', '#incoming-decline', '.dialog-back:not(.closing) .dialog button']) {
        const l = t.page.locator(sel).first();
        if (await l.isVisible().catch(() => false)) await l.click({ timeout: 2000 }).catch(() => {});
      }
      await accueil(t).catch(() => {});
    }
    await s.calme().catch(() => {});
  };
  const etape = async (nom, fn, { socle = false } = {}) => {
    if (SEULES && !socle && !SEULES.test(nom)) return;
    const debut = Date.now();
    try {
      await fn();
      console.log(`# ✓ ${nom} (${sec(debut)} s)`);
    } catch (e) {
      const message = String((e && e.message) || e).split('\n').slice(0, 30).join('\n');
      constats.push({ etape: nom, erreur: message });
      console.log(`# ✗ ${nom} (${sec(debut)} s)\n${message.replace(/^/gm, '#     ')}`);
      await photoEcran(`ECHEC-${nom.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}`);
      await remettreAuCalme();
    }
  };
  ctx.after(() => {
    fs.writeFileSync(path.join(CAPTURES, 'journee.json'), JSON.stringify({ constats, mesures }, null, 2));
  });

  // La tablette vit à 21 h (même minute qu'ici) : la veille pourra tomber le soir sans truquer l'horloge (voir
  // nuit.test.js). La journée dure une vingtaine de minutes : lancée avant « 21 h 35 », elle finit avant 23 h.
  const maintenant = new Date();
  if (maintenant.getUTCMinutes() >= 35) console.log(`# (minute ${maintenant.getUTCMinutes()} : la partie « nuit » règle la veille sur l'heure de la tablette à ce moment-là)`);
  const utc = maintenant.getUTCHours();
  const decalage = ((21 - utc) % 24 + 24) % 24;
  const ecart = decalage > 14 ? decalage - 24 : decalage;
  const fuseau = ecart === 0 ? 'Etc/UTC' : `Etc/GMT${ecart > 0 ? '-' : '+'}${Math.abs(ecart)}`;

  // ---------- Le matin : le colis, « Commencer », la famille ----------
  const julie = await banc.telephone('Julie');
  gens.julie = julie;
  await g.inscrire(julie, 'julie@exemple.fr', 'Julie', { genre: 'femme' });
  const { mamie, commande, tab } = await commandeLivree({ email: 'julie@exemple.fr', fuseau });
  gens.mamie = mamie;
  await photoEcran('bienvenue');
  const fid = await brancherChezMamie(mamie);
  assert.strictEqual((await g.lire(`commandes/${commande}`)).fid, fid, 'la famille de la commande');
  await entrerDansSaFamille(julie, fid);
  const uidDe = async (email) => (await g.liste(`families/${fid}/members`)).find((m) => m.email === email).id;
  // La tablette a deux comptes dans la famille (elle-même et ses appels) : sa fiche est celle de son compte à elle.
  const fiche = async () => { const l = await g.liste(`families/${fid}/members`); return l.find((m) => m.id === tab.tabletUid) || l.find((m) => m.role === 'tablette' && m.lastOnline); };
  let marc; let lea;

  await etape('Première photo de Julie, sans rallumer la tablette : affichée en grand, « OK », Julie voit « Vu »', async () => {
    await envoyerPhoto(julie, { texte: 'Coucou', legende: 'Bonjour Mamie 👋' });
    const debut = Date.now();
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    mesures.premierePhotoS = sec(debut);
    assert.match(await enGrand(mamie), /Bonjour Mamie 👋/);
    assert.match(await enGrand(mamie), /Julie/);
    await photoEcran('premiere-photo');
    await mamie.toucher('#overlay-close');
    await g.attendreBase(async () => (await posts(fid)).every((p) => p.seenAt), 'première photo marquée vue', 30_000);
    assert.ok(mesures.premierePhotoS <= 30, `la première photo du jour J arrive en moins de 30 s (mesuré : ${mesures.premierePhotoS} s)`);
  });

  await etape('La tablette écoute sa famille en direct après « Commencer », sans être rallumée', async () => {
    const debut = Date.now();
    await enDirect(mamie, 90_000);
    mesures.enDirectS = sec(debut);
  });

  await etape('Julie invite Marc par e-mail : il ouvre le lien, entre directement', async () => {
    await accueil(julie);
    await julie.page.click('#btn-invite');
    await g.attendreVue(julie, 'view-invite');
    await julie.page.locator('#invite-email-card').waitFor({ state: 'visible' });
    await julie.page.fill('#invite-email', 'marc@exemple.fr');
    await julie.page.click('#form-invite button[type=submit]');
    await g.repondre(julie, 'Inviter', { fait: 'Invitation envoyée' }); // « C'est fait » (24/12) au lieu du toast
    const mail = g.dernierMail('marc@exemple.fr');
    assert.ok(mail, 'e-mail d\'invitation parti');
    const lien = g.lienInvitation(mail.texte);
    assert.ok(lien, `lien dans l'e-mail : ${mail.texte}`);
    mesures.mailInvitation = { sujet: mail.sujet, texte: mail.texte.slice(0, 600) };
    marc = await banc.telephone('Marc');
    gens.marc = marc;
    await g.inscrire(marc, 'marc@exemple.fr', 'Marc', { genre: 'homme', suite: `?${lien.suite}` });
    // Le lien de connexion garde la famille du lien d'invitation (14/12) : Marc, invité à cette adresse, entre sans
    // 2e « Rejoindre la famille ».
    await g.attendreVue(marc, 'view-home', 30_000);
    await g.fermerAccueil(marc);
    marc.uid = await g.attendreBase(async () => (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'marc@exemple.fr' && m.status === 'active')?.id, 'Marc dans la famille');
    await photoEcran('marc-entre');
    await accueil(julie);
  }, { socle: true });

  await etape('Léa entre avec le code famille, Julie accepte', async () => {
    lea = await banc.telephone('Léa');
    gens.lea = lea;
    await accueil(julie);
    await g.rejoindre(julie, fid, lea, { email: 'lea@exemple.fr', prenom: 'Léa', genre: 'femme' });
  }, { socle: true });

  await etape('La tablette connaît les trois proches (« Appeler » en montre trois)', async () => {
    await chezMamie(mamie, '#view-home .call-btn', 30_000);
    await g.attendreBase(async () => {
      await mamie.toucher('#view-home .call-btn');
      await chezMamie(mamie, '.call-person', 15_000);
      const noms = await mamie.page.locator('.call-person-name').allInnerTexts();
      mesures.prochesSurLaTablette = noms;
      // Refermer la liste (un toucher hors des visages, ou le bouton retour s'il y en a un).
      const retour = mamie.page.locator('.call-out .call-back, .call-out .back, .call-out button:not(.call-person)').first();
      if (await retour.isVisible().catch(() => false)) await retour.click();
      else await mamie.page.keyboard.press('Escape');
      await mamie.page.waitForTimeout(800);
      return noms.length === 3 ? noms : null;
    }, 'Julie, Marc et Léa proposés par « Appeler »', 150_000).catch((e) => { throw new Error(`${e.message} ; vus : ${JSON.stringify(mesures.prochesSurLaTablette)}`); });
    await photoEcran('appeler-trois-proches');
  });

  // ---------- La journée : envois ----------
  await etape('Marc envoie 3 photos : toucher la photo montre la suivante, en boucle, sans fermer ; « OK » ferme ; « Vu » chez Marc', async () => {
    if (await mamie.visible('.call-out')) await remettreAuCalme();
    const fichiers = [];
    for (const [i, l] of [1000, 800, 600].entries()) fichiers.push(await g.photo({ largeur: l, hauteur: 500, texte: `Photo ${i + 1}`, nom: `photo-${i + 1}.jpg` }));
    await envoyerPhoto(marc, { fichiers, legende: 'Les vacances 🏖️' });
    const debut = Date.now();
    await chezMamie(mamie, '#overlay:not([hidden])', 60_000);
    mesures.troisPhotosS = sec(debut);
    assert.match(await enGrand(mamie), /Marc/);
    const image = () => mamie.page.evaluate(() => document.getElementById('overlay-img').getAttribute('data-url'));
    const vues = [await image()];
    await photoEcran('trois-photos');
    // Toucher la photo (pas un bouton) : la suivante, trois fois : retour à la première, jamais fermé.
    for (let i = 0; i < 3; i++) {
      const b = await mamie.page.locator('#overlay-img').boundingBox();
      await mamie.page.waitForTimeout(1100);
      await mamie.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await mamie.page.waitForTimeout(400);
      vues.push(await image());
      assert.strictEqual(await mamie.visible('#overlay'), true, 'toucher la photo ne ferme jamais l\'envoi');
    }
    assert.strictEqual(new Set(vues.slice(0, 3)).size, 3, `trois photos différentes (${vues.map((v) => String(v).slice(-18)).join(' | ')})`);
    assert.strictEqual(vues[3], vues[0], 'après la 3e, on revient à la 1re');
    await g.attendreBase(async () => (await posts(fid)).every((p) => p.seenAt), 'toucher la photo compte comme « vu »', 30_000);
    assert.strictEqual((await mamie.texte('#overlay-close')).trim(), 'OK', 'toutes vues : il ne reste que « OK »');
    await mamie.page.waitForTimeout(1100);
    await mamie.toucher('#overlay-close');
    assert.strictEqual(await mamie.visible('#overlay'), false);
  });

  await etape('Léa envoie une vidéo : annoncée en grand chez Mamie, puis fermée', async () => {
    await g.ouvrirTuile(lea, 'videos');
    await lea.page.click('.fab[data-add="video"]');
    await lea.page.locator('#video-hint').waitFor({ state: 'visible' });
    await lea.page.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
    await g.visible(lea, '#btn-send').waitFor({ timeout: 30_000 });
    await lea.page.fill('#post-text', 'Coucou en vidéo 🎬');
    await lea.page.click('#btn-send');
    await g.toast(lea, 'Envoyé');
    await s.calme();
    const debut = Date.now();
    await chezMamie(mamie, '#overlay.mode-video:not([hidden])', 90_000);
    mesures.videoS = sec(debut);
    assert.match(await enGrand(mamie), /Coucou en vidéo 🎬/);
    await photoEcran('video');
    // Mamie touche « Regarder » : la page demande à Android de jouer la vidéo (lecteur d'Android, absent du banc) ;
    // deux secondes plus tard Android dit qu'elle est finie, « OK » revient.
    mesures.videoBoutonsAvantLecture = await mamie.page.evaluate(() => Array.from(document.querySelectorAll('#overlay button')).filter((x) => x.offsetParent && !x.hidden).map((x) => (x.textContent || x.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()));
    await mamie.toucher('#overlay-play');
    await mamie.page.waitForFunction(() => window.__appels.some((a) => /^playVideo/.test(a.nom)), null, { timeout: 10_000 });
    mesures.videoJouee = (await mamie.appels()).filter((a) => /^playVideo/.test(a.nom)).map((a) => `${a.nom}(${String(a.args[0]).split('/').pop()})`);
    await photoEcran('video-en-lecture');
    await mamie.page.waitForTimeout(2200);
    await mamie.page.evaluate(() => window.Papote.onVoiceEnded({}));
    await mamie.toucher('#overlay-close');
    await g.attendreBase(async () => (await posts(fid)).every((p) => p.seenAt), 'vidéo marquée vue', 30_000);
    await accueil(lea);
  });

  await etape('Marc écrit un message avec des emojis : entier chez Mamie, « Vu » chez Marc', async () => {
    const texte = 'Bisous de Lyon 😘❤️ à dimanche !';
    await accueil(marc);
    await g.ouvrirTuile(marc, 'messages');
    await marc.page.fill('#message-text', texte);
    await marc.page.click('#btn-message');
    await marc.page.locator('#messages li.msg.mine', { hasText: 'Bisous de Lyon' }).waitFor();
    await chezMamie(mamie, '#overlay:not([hidden])', 60_000);
    assert.strictEqual((await mamie.texte('#overlay-text')).replace(/\s+/g, ' ').trim(), texte.replace(/\s+/g, ' '));
    await photoEcran('message');
    await mamie.toucher('#overlay-close');
    await marc.page.locator('#messages li.msg.mine', { hasText: 'Bisous de Lyon' }).locator('.msg-vu', { hasText: 'Vu' }).waitFor({ timeout: 30_000 });
    await marc.page.click('#view-messages .back').catch(() => {});
    await g.attendreVue(marc, 'view-home');
  });

  // ---------- La journée : appels ----------
  const appeler = async (t) => {
    await t.page.locator('#tile-call:not([disabled])').waitFor({ timeout: 30_000 });
    await t.page.click('#tile-call');
    assert.match(await g.texteFenetre(t), /Appeler Mamie Emma en vidéo/);
    await g.repondre(t, 'Appeler');
    await t.page.locator('#call').waitFor({ state: 'visible' });
  };

  await etape('Marc (pas responsable) appelle Mamie en vidéo : elle décroche, image dans les deux sens, il raccroche', async () => {
    await appeler(marc);
    const debut = Date.now();
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    mesures.sonnerieS = sec(debut);
    assert.match(await mamie.texte('#ring-name'), /Marc/);
    await photoEcran('appel-entrant');
    await doubleAppui(mamie, '#ring-answer');
    await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
    await imageRecue(marc, 'call-remote');
    await imageRecue(mamie, 'call-remote');
    await photoEcran('en-appel');
    await marc.page.click('#call-hangup');
    await marc.page.locator('#call').waitFor({ state: 'hidden', timeout: 15_000 });
    await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 });
    assert.strictEqual(await mamie.visible('#view-home'), true, 'Mamie retrouve son accueil');
  });

  await etape('Mamie touche « Appeler » puis Léa : seule Léa sonne, elle répond, elles se parlent', async () => {
    await mamie.toucher('#view-home .call-btn');
    await chezMamie(mamie, '.call-person', 15_000);
    await mamie.page.locator('.call-person', { hasText: 'Léa' }).first().waitFor({ timeout: 5000 });
    const b = await mamie.page.locator('.call-person', { hasText: 'Léa' }).first().boundingBox();
    await mamie.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await lea.page.locator('#incoming').waitFor({ state: 'visible', timeout: 30_000 });
    assert.strictEqual(await lea.page.locator('#incoming-name').innerText(), 'Mamie Emma');
    await mamie.page.waitForTimeout(1500);
    assert.strictEqual(await julie.page.locator('#incoming').isVisible(), false, 'Julie ne sonne pas : Mamie a choisi Léa');
    assert.strictEqual(await marc.page.locator('#incoming').isVisible(), false, 'Marc ne sonne pas');
    await lea.page.click('#incoming-answer');
    await mamie.page.locator('.call-title', { hasText: 'En ligne avec Léa' }).waitFor({ timeout: 20_000 });
    await photoEcran('mamie-appelle-lea');
    await lea.page.click('#call-hangup');
    await mamie.page.locator('.call-title', { hasText: 'Appel terminé' }).waitFor({ timeout: 15_000 });
    await mamie.page.waitForFunction(() => { const c = document.querySelector('.call-out'); return !c || c.hasAttribute('hidden'); }, null, { timeout: 10_000 });
  });

  await etape('Julie appelle, Mamie est dans le jardin : au bout de 45 s Julie le sait, la tablette garde « Julie a essayé de vous appeler »', async () => {
    await accueil(julie);
    await appeler(julie);
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    const debut = Date.now();
    await g.attendreBase(async () => (await appelsBase(fid)).slice(-1)[0].state === 'missed', 'appel noté manqué', 70_000);
    mesures.appelManqueS = sec(debut);
    mesures.julieLitApresManque = `${(await julie.page.locator('#call-status').innerText().catch(() => '')).trim()} ${await g.texteFenetre(julie).catch(() => '')}`.trim();
    await mamie.page.locator('#call-ring').waitFor({ state: 'hidden', timeout: 10_000 });
    await chezMamie(mamie, '#essai-appel', 10_000);
    assert.match((await mamie.texte('#essai-appel')).replace(/\s+/g, ' ').trim(), /^Julie a essayé de vous appeler à \d{1,2}h\d{2}$/);
    await photoEcran('appel-manque');
    await remettreAuCalme();
  });

  // ---------- SOS ----------
  await etape('SOS touché par erreur puis « Annuler » : « C\'est annulé. Personne n\'a été prévenu. », aucun téléphone ne sonne', async () => {
    const avant = (await appelsBase(fid)).length;
    const notifsAvant = s.notifications.length;
    await chezMamie(mamie, '#sos-btn', 30_000);
    await doubleAppui(mamie, '#sos-btn');
    await chezMamie(mamie, '.call-out.sos-countdown', 5_000);
    await photoEcran('sos-decompte');
    await mamie.toucher('.sos-cancel');
    await chezMamie(mamie, '.call-out.sos-annule', 3_000);
    assert.match((await mamie.texte('.call-out.sos-annule')).replace(/\s+/g, ' '), /C’est annulé\s*Personne n’a été prévenu\./);
    await photoEcran('sos-annule');
    await mamie.page.waitForTimeout(7000);
    assert.strictEqual((await appelsBase(fid)).length, avant, 'aucun appel n\'est parti');
    assert.deepStrictEqual(s.notifications.slice(notifsAvant).map((x) => x.titre || x.type), [], 'aucune notification');
    for (const t of [julie, marc, lea]) assert.strictEqual(await t.page.locator('#incoming').isVisible(), false, `${t.nom} ne sonne pas`);
    assert.strictEqual(await mamie.visible('#view-home'), true, 'accueil revenu');
    assert.ok(await mamie.visible('#essai-appel'), 'la carte « Julie a essayé de vous appeler » est toujours là après le SOS annulé');
  });

  await etape('Vrai SOS (par internet) avec trois proches : qui sonne, dans quel ordre ; Marc répond, les autres le savent', async () => {
    const avant = (await appelsBase(fid)).length;
    await mamie.toucher('#sos-btn');
    const debut = Date.now();
    const sonne = async () => {
      const l = [];
      for (const t of [julie, marc, lea]) if (await t.page.locator('#incoming').isVisible().catch(() => false)) l.push(t.nom);
      return l;
    };
    await g.attendreBase(async () => (await sonne()).length > 0, 'un téléphone sonne pour le SOS', 40_000);
    mesures.sosPremiereSonnerieS = sec(debut);
    await julie.page.waitForTimeout(3000);
    mesures.sosQuiSonne = await sonne();
    await photoEcran('sos-sonne');
    const premier = [julie, marc, lea].find((t) => mesures.sosQuiSonne.includes(t.nom));
    mesures.sosTexteChezLeProche = (await premier.page.locator('#incoming').innerText()).replace(/\s+/g, ' ');
    assert.match(await premier.page.locator('#incoming .incoming-kind').innerText(), /^SOS$/i);
    // Marc répond s'il sonne ; sinon celui qui sonne.
    const repond = mesures.sosQuiSonne.includes('Marc') ? marc : premier;
    await repond.page.click('#incoming-answer');
    await mamie.page.locator('.call-out .call-title', { hasText: `En ligne avec ${repond.nom}` }).waitFor({ timeout: 20_000 });
    await julie.page.waitForTimeout(2500);
    mesures.sosApresReponse = {};
    for (const t of [julie, marc, lea]) {
      if (t === repond) continue;
      mesures.sosApresReponse[t.nom] = { sonneEncore: await t.page.locator('#incoming').isVisible().catch(() => false), fenetre: await g.texteFenetre(t).catch(() => ''), ecran: (await texteEcran(t)).slice(0, 200) };
      assert.strictEqual(mesures.sosApresReponse[t.nom].sonneEncore, false, `${t.nom} ne sonne plus : ${repond.nom} a répondu`);
    }
    await photoEcran('sos-repondu');
    const l = (await appelsBase(fid)).slice(avant);
    mesures.sosAppels = l.map((a) => ({ vers: a.calleeName, etat: a.state, sos: !!a.sos }));
    await repond.page.click('#call-hangup');
    await mamie.page.locator('.call-out .call-title', { hasText: 'Appel terminé' }).waitFor({ timeout: 15_000 });
    await mamie.page.waitForFunction(() => { const c = document.querySelector('.call-out'); return !c || c.hasAttribute('hidden'); }, null, { timeout: 15_000 });
    await mamie.page.waitForTimeout(1500);
    await photoEcran('sos-fini');
    await remettreAuCalme();
  });

  // ---------- Box coupée ----------
  await etape('La box tombe : la famille continue d\'envoyer ; au retour, la photo s\'affiche et « Pas d\'internet » s\'en va', async () => {
    await mamie.reseau(false);
    await envoyerPhoto(lea, { texte: 'Hors ligne', legende: 'Photo pendant la coupure' });
    await mamie.page.waitForTimeout(12_000);
    mesures.bandeauSansInternet = (await mamie.visible('.net-banner')) ? (await mamie.texte('.net-banner')).replace(/\s+/g, ' ').trim() : '';
    await photoEcran('sans-internet');
    assert.strictEqual(await mamie.visible('#overlay'), false, 'rien de neuf pendant la coupure');
    assert.ok(await mamie.visible('#sos-btn'), 'le SOS reste là sans internet');
    const retour = Date.now();
    await mamie.reseau(true);
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    mesures.retourReseauS = sec(retour);
    assert.match(await enGrand(mamie), /Photo pendant la coupure/);
    await mamie.toucher('#overlay-close');
    await g.attendreBase(async () => (await posts(fid)).every((p) => p.seenAt), 'photo de la coupure vue', 60_000);
    await mamie.page.locator('.net-banner').waitFor({ state: 'hidden', timeout: 90_000 });
    banc.tolerer(mamie, /ERR_INTERNET_DISCONNECTED|Could not reach Cloud Firestore backend|net::ERR_/);
    await accueil(lea);
  });

  // ---------- Batterie ----------
  await etape('La tablette dit son niveau de batterie à la famille (fiche à jour, sur son chargeur)', async () => {
    await mamie.pont('changed').catch(() => {});
    const b = await g.attendreBase(async () => (await fiche()).battery, 'la tablette écrit sa batterie', 20_000)
      .catch(async (e) => { throw new Error(`${e.message}\nFiche : ${JSON.stringify(await fiche()).slice(0, 600)}\n${(await mamie.pont('journal')).filter((l) => /Batterie|Veille|battery/i.test(l)).slice(-12).join('\n')}`); });
    mesures.batterieAuDepart = { niveau: b.level, branchee: b.charging };
    assert.strictEqual(b.charging, true);
    assert.strictEqual(b.level, 68);
  });

  await etape('Chargeur débranché : bandeau sur la tablette après 1 min ; l\'appli le dit ; après 1 h, alerte aux responsables seulement ; rebranché, tout s\'efface', async () => {
    const notifsAvant = s.notifications.length;
    debranchee = true;
    await mamie.etat({ secteur: false });
    await mamie.pont('batterie', 64, false, false);
    const debut = Date.now();
    await g.attendreBase(async () => { const b = (await fiche()).battery; return b && b.charging === false && b.unpluggedAt; }, 'la fiche dit « débranchée »', 60_000);
    mesures.debrancheeDansLaBaseS = sec(debut);
    await accueil(julie);
    await julie.page.locator('#activity', { hasText: /débranchée/ }).waitFor({ timeout: 20_000 });
    mesures.appliDebranchee = await activite(julie);
    // Bandeau sur une ligne (Tanguy, 14/12) ; le pourcentage et le conseil sont dans la fenêtre qu'il ouvre.
    assert.match(mesures.appliDebranchee, /^Tablette débranchée (à l'instant|depuis .+)$/);
    mesures.appliDebrancheeChezMarc = await activite(marc);
    // La page regarde le chargeur toutes les 15 s et attend 1 min de plus : le bandeau vient entre 60 et 90 s après le
    // débranchement. Attendre 90 s tout juste ratait une fois de temps en temps (CI du 30/11) : 150 s.
    await chezMamie(mamie, '.power-banner:not(.net-banner)', 150_000);
    mesures.bandeauTabletteS = sec(debut);
    mesures.bandeauTablette = (await mamie.texte('.power-banner:not(.net-banner)')).replace(/\s+/g, ' ').trim();
    await photoEcran('debranchee');
    // 1 h plus tard (Tanguy, 09/12 : « débranchée » après 1 h ; avant 10 min) (la date du débranchement est reculée dans la base, rien d'autre) : le tour du serveur.
    const t = await fiche();
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ 'battery.unpluggedAt': s.Timestamp.fromMillis(Date.now() - 61 * 60_000) });
    await s.tache('alertesTablettes');
    await s.calme();
    const alertes = s.notifications.slice(notifsAvant);
    mesures.alerteDebranchee = alertes.map((x) => ({ titre: x.titre, texte: x.texte, a: x.uids.length }));
    assert.strictEqual(alertes.length, 1, `une seule notification (${JSON.stringify(mesures.alerteDebranchee)})`);
    assert.strictEqual(alertes[0].titre, 'La tablette de Mamie Emma est débranchée');
    assert.deepStrictEqual(alertes[0].uids, [await uidDe('julie@exemple.fr')], 'aux responsables seulement (Julie)');
    await s.tache('alertesTablettes');
    assert.strictEqual(s.notifications.length, notifsAvant + 1, 'pas de 2e notification pour le même débranchement');
    mesures.appliDebranchee10min = await activite(julie);
    // Rebranchée.
    debranchee = false;
    await mamie.etat({ secteur: true });
    await mamie.pont('batterie', 63, true, true);
    await g.attendreBase(async () => (await fiche()).battery.charging === true, 'la fiche dit « sur son chargeur »', 60_000);
    await julie.page.locator('#activity').waitFor({ state: 'hidden', timeout: 20_000 });
    await mamie.page.locator('.power-banner:not(.net-banner)').waitFor({ state: 'hidden', timeout: 60_000 });
    await s.tache('alertesTablettes');
    assert.ok(!(await fiche()).alerteType, 'alerte levée côté serveur');
  });

  await etape('Limite de charge 60/70 sur deux jours, branchée en permanence : la batterie reste entre 55 et 70 %', async () => {
    mesures.charge = {
      relanceMarche: await chargeSurDeuxJours(mamie, { relance: 'marche' }),
      relanceSansEffet: await chargeSurDeuxJours(mamie, { relance: 'sans-effet' }),
      miniAppliAbsente: await chargeSurDeuxJours(mamie, { relance: 'absente' }),
      relanceSansEffetEcranAllume: await chargeSurDeuxJours(mamie, { relance: 'sans-effet', baissePourCentHeure: 8 }),
    };
    const m = mesures.charge.relanceMarche;
    assert.ok(m.bas >= 55 && m.haut <= 70, `relance qui marche : entre 55 et 70 % (${JSON.stringify(m)})`);
    assert.strictEqual(m.redemarrages, 0, 'aucun redémarrage quand la relance marche');
    for (const [cas, r] of Object.entries(mesures.charge)) assert.ok(r.bas >= 30, `${cas} : la tablette ne descend jamais sous 30 % (${JSON.stringify(r)})`);
  });

  // ---------- Le soir et la nuit ----------
  await etape('Le soir : l\'écran se met en veille ; une photo attend le matin sans rien allumer ; un appel sonne quand même ; le matin la photo s\'affiche', async () => {
    const heure = await mamie.page.evaluate(() => new Date().getHours());
    assert.ok(heure === 21 || heure === 22, `21 h ou 22 h sur la tablette (${heure} h)`);
    const attendreSommeil = (oui, delai) => g.attendreBase(async () => (await endormie(mamie)) === oui, oui ? 'la tablette s\'endort' : 'la tablette se réveille', delai);
    await s.db.doc(`families/${fid}`).update({ veille: { active: true, de: 19, a: 5 } });
    await mamie.pont('changed').catch(() => {});
    const debut = Date.now();
    await attendreSommeil(true, 150_000);
    mesures.endormissementS = sec(debut);
    await photoEcran('nuit');
    await envoyerPhoto(julie, { texte: 'Soir', legende: 'Bonne nuit Mamie 🌙' });
    await g.attendreBase(async () => { const e = mamie.envois(); return e && e.posts && e.posts.some((p) => p.text === 'Bonne nuit Mamie 🌙'); }, 'la photo du soir est arrivée sur la tablette', 60_000);
    await mamie.page.waitForTimeout(4000);
    assert.strictEqual(await endormie(mamie), true, 'la photo ne réveille pas l\'écran');
    assert.ok(!(await posts(fid)).slice(-1)[0].seenAt, 'pas « Vu » pendant que Mamie dort');
    await accueil(julie);
    await appeler(julie);
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    await attendreSommeil(false, 20_000);
    await photoEcran('appel-la-nuit');
    await julie.page.click('#call-hangup');
    await mamie.page.locator('#call-ring').waitFor({ state: 'hidden', timeout: 15_000 });
    await attendreSommeil(true, 150_000);
    // Le matin.
    await s.db.doc(`families/${fid}`).update({ veille: { active: true, de: 23, a: 5 } });
    await mamie.pont('changed').catch(() => {});
    await attendreSommeil(false, 150_000);
    await chezMamie(mamie, '#overlay:not([hidden])', 60_000);
    assert.match(await enGrand(mamie), /Bonne nuit Mamie 🌙/);
    await photoEcran('matin');
    await mamie.toucher('#overlay-close');
    await g.attendreBase(async () => (await posts(fid)).every((p) => p.seenAt), 'photo du soir vue le matin', 30_000);
  });

  // ---------- Les jours suivants : 3 envois pas vus ----------
  await etape('3 envois de suite pas vus sur 2 jours : une notification aux responsables, « Un petit appel ? » sur l\'accueil ; Mamie touche « OK », l\'alerte s\'en va', async () => {
    await s.db.doc(`families/${fid}`).update({ veille: { active: false, de: 0, a: 5 } }); // plus de veille à 21-22 h
    await mamie.pont('changed').catch(() => {});
    await remettreAuCalme();
    const notifsAvant = s.notifications.length;
    // Dans deux jours à 14 h (Paris) : trois photos de Marc sont restées sans réponse (hier 12 h, hier 13 h, ce matin
    // 11 h). Les dates sont écrites dans la base ; le tour du serveur est lancé avec l'horloge avancée d'autant.
    const midi = new Date(Date.now() + 2 * 86400_000);
    const heureParis = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(midi));
    const plusTard = midi.getTime() + (14 - heureParis) * 3600_000;
    const t = await fiche();
    const marcUid = await uidDe('marc@exemple.fr');
    // Trois messages écrits (une photo à plusieurs images demanderait « Suivante » avant « OK » : déjà vu plus haut).
    for (const [i, heures] of [26, 25, 3].entries()) {
      await s.db.collection(`families/${fid}/posts`).add({
        authorUid: marcUid, authorName: 'Marc', type: 'message', text: `Pas vue ${i + 1}`,
        createdAt: s.Timestamp.fromMillis(plusTard - heures * 3600_000),
      });
    }
    await s.calme();
    const saut = (plusTard - Date.now()) / s.JOUR;
    s.avancer(saut);
    try {
      await s.db.doc(`families/${fid}/members/${t.id}`).update({ lastOnline: s.Timestamp.fromMillis(Date.now() - 5 * 60_000) });
      await s.tache('alerteNonVus');
    } finally {
      s.avancer(-saut);
    }
    await s.calme();
    const alertes = s.notifications.slice(notifsAvant).filter((x) => x.type === 'alerte');
    mesures.alerteNonVus = alertes.map((x) => ({ titre: x.titre, texte: x.texte, a: x.uids.length }));
    assert.strictEqual(alertes.length, 1, `une notification « non vus » (${JSON.stringify(s.notifications.slice(notifsAvant).map((x) => x.titre || x.type))})`);
    assert.strictEqual(alertes[0].titre, 'Mamie Emma n\'a pas vu vos 3 derniers envois');
    assert.deepStrictEqual(alertes[0].uids, [await uidDe('julie@exemple.fr')], 'aux responsables seulement');
    await julie.page.locator('#activity', { hasText: /3 envois pas encore vus/ }).waitFor({ timeout: 20_000 });
    mesures.appliNonVus = await activite(julie);
    await photoEcran('non-vus');
    // Mamie revient : les photos l'attendent à l'écran, elle touche. (Les trois photos ont été écrites droit dans la
    // base : le serveur n'a pas compté de changement dans la famille comme pour un vrai envoi, on le fait à sa place.)
    const famille = (await s.db.doc(`families/${fid}`).get()).data();
    await s.db.doc(`families/${fid}`).update({ rev: (famille.rev || 0) + 1 });
    await mamie.pont('changed').catch(() => {});
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    for (let i = 0; i < 6 && await mamie.visible('#overlay'); i++) {
      await mamie.page.waitForTimeout(1100);
      await mamie.toucher('#overlay-close').catch(() => {});
      await mamie.page.waitForTimeout(1500);
    }
    // La tablette ne redit « touchée » qu'une fois par minute (Sync.heartbeat) et le matin vient d'être joué : Mamie
    // reste devant sa tablette, un toucher toutes les 10 s, jusqu'à ce que l'appli l'apprenne (1 min 30 au plus).
    const cache = julie.page.locator('#activity').waitFor({ state: 'hidden', timeout: 100_000 });
    let fini = false;
    cache.then(() => { fini = true; }, () => { fini = true; });
    while (!fini) {
      await mamie.pont('touched').catch(() => {});
      await mamie.page.waitForTimeout(10_000);
    }
    await cache;
  });

  await photoEcran('fin');
  console.log(`# Mesures de la journée :\n${JSON.stringify(mesures, null, 2).replace(/^/gm, '#   ')}`);
  assert.deepStrictEqual(constats, [], `${constats.length} étape(s) de la journée en échec`);
});
