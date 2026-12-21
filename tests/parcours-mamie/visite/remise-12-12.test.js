// Visite « la remise du 12/12 » : ce que vivront Mamie et la famille CE jour-là, avec ce qu'il a de particulier et
// que journee.test.js ne joue pas :
//   - la tablette est dans sa famille depuis une semaine, chez Tanguy, sans que Mamie y touche (alertes de la semaine) ;
//   - le matin, elle est débranchée, emballée, et passe par sa carte SIM (pas de Wi-Fi) ;
//   - Mamie la déballe : ce qu'il y a à l'écran ; une photo envoyée pendant qu'elle était dans le paquet ;
//   - le frère appelle en vidéo ; une photo surprise arrive PENDANT l'appel ;
//   - le même appel si le forfait du mois de la carte SIM est à 80 % (dernier jour du forfait Sosh : du 13 au 12) ;
//   - une proche s'installe pour la première fois pendant le repas (invitation par e-mail), envoie sa première photo, appelle ;
//   - LOT Q (07/12) : les jeux allumés par la famille (plus de radio) ; un appel puis une photo en pleine partie ; un
//     toucher de jeu qui tombe sur « OK » à l'instant où la photo s'affiche ; une vidéo retenue par le forfait (enveloppe
//     des vidéos atteinte, carte SIM) ; l'envoi des e-mails qui échoue une fois (Postmark) pendant une invitation ;
//   - un rappel posé pour tout à l'heure ;
//   - la tablette est éteinte pour être ramenée chez Mamie : rien à 1 h 31 (un tour de 45 min manqué), « ne répond
//     plus » à 1 h 45 (seuil de 1 h 40 du lot q) ; rallumée et rebranchée, tout s'efface ;
//   - à la fin : chaque e-mail de la journée passé par le réglage d'envoi Postmark (flux de service, sans suivi).
// Hors CI (comme nouveau-proche.test.js) : une étape qui échoue est notée et la suite est jouée. Captures et notes
// dans visite/captures/remise/ (ou VISITE_CAPTURES).
//
//   cd tests/parcours-mamie && node preparer.js && npx --yes firebase-tools@14 emulators:exec \
//     --only firestore,auth,storage --project demo-papote --config ../app-famille/firebase.json \
//     "node --test --test-timeout=3000000 --test-reporter=spec visite/remise-12-12.test.js"

const fs = require('node:fs');
const path = require('node:path');
const { test, assert, banc, g, s, brancher, chezMamie, commandeLivree, brancherChezMamie, entrerDansSaFamille, envoyerPhoto,
  enDirect, enGrand, doubleAppui } = require('../commun');

brancher();

const DOSSIER = process.env.VISITE_CAPTURES || path.join(__dirname, 'captures', 'remise');
const sec = (depuis) => Math.round((Date.now() - depuis) / 100) / 10;
const SIM = { wifi: '', internet: true, mobile: true, sim: true, via: 'mobile' };
const forfait = (pourCent) => ({ plafondMo: 1000, consoMo: pourCent * 10, niveau: pourCent >= 95 ? 4 : pourCent >= 80 ? 3 : pourCent >= 70 ? 2 : pourCent >= 60 ? 1 : 0, sim: true, cycleDebut: '2026-11-13' });
const imageRecue = (t, id, delai = 25_000) => t.page.waitForFunction((x) => {
  const v = document.getElementById(x);
  return v && v.srcObject && v.readyState >= 2 && v.videoWidth > 0;
}, id, { timeout: delai });
const ecran = (t) => t.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 600)).catch(() => '?');
const activite = async (t) => ((await t.page.locator('#activity').isVisible().catch(() => false)) ? (await t.page.locator('#activity').innerText()).replace(/\s+/g, ' ').trim() : '');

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

test('Visite : la remise du 12/12 (tablette emballée, carte SIM, appel du frère, nouvelle proche)', { timeout: 50 * 60_000 }, async (ctx) => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
  const constats = [];
  const notes = {};
  const gens = {};
  let n = 0;
  const SEULES = process.env.PAPOTE_ETAPES ? new RegExp(process.env.PAPOTE_ETAPES, 'i') : null;
  const photoEcran = async (nom) => {
    n += 1;
    for (const [qui, t] of Object.entries(gens)) {
      if (!t || t.page.isClosed()) continue;
      await t.page.screenshot({ path: path.join(DOSSIER, `${String(n).padStart(2, '0')}-${nom}-${qui}.png`) }).catch(() => {});
    }
  };
  const remettreAuCalme = async () => {
    for (const [qui, t] of Object.entries(gens)) {
      if (!t || t.page.isClosed()) continue;
      if (qui === 'mamie') {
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
  ctx.after(() => fs.writeFileSync(path.join(DOSSIER, 'notes.json'), JSON.stringify({ constats, notes }, null, 2)));

  // ---------- Le 05/12 : la famille est créée, le frère est invité ----------
  const tanguy = await banc.telephone('Tanguy');
  gens.tanguy = tanguy;
  await g.inscrire(tanguy, 'tanguy@exemple.fr', 'Tanguy', { genre: 'homme' });
  const { mamie, tab } = await commandeLivree({ email: 'tanguy@exemple.fr' });
  gens.mamie = mamie;
  const fid = await brancherChezMamie(mamie);
  await entrerDansSaFamille(tanguy, fid);
  const membres = () => g.liste(`families/${fid}/members`);
  const uidDe = async (email) => (await membres()).find((m) => m.email === email).id;
  const fiche = async () => { const l = await membres(); return l.find((m) => m.id === tab.tabletUid) || l.find((m) => m.role === 'tablette' && m.lastOnline); };
  const posts = async () => (await g.liste(`families/${fid}/posts`)).sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
  const notifsDepuis = (i) => s.notifications.slice(i).map((x) => ({ type: x.type, titre: x.titre, texte: x.texte, a: x.uids.length }));
  let hugo; let maman;

  const inviter = async (email) => {
    await accueil(tanguy);
    await tanguy.page.click('#btn-invite');
    await g.attendreVue(tanguy, 'view-invite');
    await tanguy.page.locator('#invite-email-card').waitFor({ state: 'visible' });
    await tanguy.page.fill('#invite-email', email);
    await tanguy.page.click('#form-invite button[type=submit]');
    await g.repondre(tanguy, 'Inviter');
    await g.toast(tanguy, 'Invitation envoyée à');
    const mail = g.dernierMail(email);
    assert.ok(mail, 'e-mail d\'invitation parti');
    return { mail, lien: g.lienInvitation(mail.texte) };
  };
  const appeler = async (t) => {
    await accueil(t);
    await t.page.locator('#tile-call:not([disabled])').waitFor({ timeout: 30_000 });
    await t.page.click('#tile-call');
    notes.fenetreAppel = await g.texteFenetre(t);
    await g.repondre(t, 'Appeler');
    await t.page.locator('#call').waitFor({ state: 'visible' });
  };

  await etape('05/12 : Tanguy invite son frère Hugo par e-mail, il entre', async () => {
    const { lien } = await inviter('hugo@exemple.fr');
    hugo = await banc.telephone('Hugo');
    gens.hugo = hugo;
    await g.inscrire(hugo, 'hugo@exemple.fr', 'Hugo', { genre: 'homme', suite: `?${lien.suite}` });
    await g.attendreVue(hugo, 'view-home', 30_000);
    await g.fermerAccueil(hugo);
    await g.attendreBase(async () => (await membres()).find((m) => m.email === 'hugo@exemple.fr' && m.status === 'active')?.id, 'Hugo dans la famille');
    await accueil(tanguy);
    await enDirect(mamie, 90_000);
  }, { socle: true });

  await etape('05/12 : deux photos d\'essai, vues sur la tablette (elle est chez Tanguy)', async () => {
    for (const [qui, texte] of [[hugo, 'Essai de Hugo'], [tanguy, 'Essai de Tanguy']]) {
      await envoyerPhoto(qui, { texte, legende: texte });
      await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
      await mamie.page.waitForTimeout(1200);
      await mamie.toucher('#overlay-close');
      await mamie.page.locator('#overlay').waitFor({ state: 'hidden', timeout: 15_000 });
    }
    await g.attendreBase(async () => (await posts()).every((p) => p.seenAt), 'photos d\'essai vues', 30_000);
  });

  // ---------- Du 06 au 11/12 : la tablette attend chez Tanguy, personne ne la touche ----------
  await etape('Semaine d\'attente : au bout de 5 jours sans toucher, qui reçoit « n\'a pas été vue » ?', async () => {
    const avant = s.notifications.length;
    const mailsAvant = s.boite.length;
    const t = await fiche();
    const ilYA = (jours) => s.Timestamp.fromMillis(Date.now() - jours * 86400_000);
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ lastActive: ilYA(5.9), lastSeen: ilYA(5.9), joinedAt: ilYA(6.5), lastOnline: s.Timestamp.fromMillis(Date.now() - 5 * 60_000) });
    await s.tache('alerteMatin');
    await s.calme();
    notes.semaine_pasVue = { notifications: notifsDepuis(avant), mails: s.boite.slice(mailsAvant).map((m) => ({ a: m.a, sujet: m.sujet })) };
    await accueil(tanguy);
    await tanguy.page.waitForTimeout(3000);
    notes.semaine_pasVue.appliTanguy = await activite(tanguy);
    notes.semaine_pasVue.appliHugo = await activite(hugo);
    await photoEcran('semaine-pas-vue');
    // Tanguy touche la tablette (le matin du 12, en la préparant) : l'alerte s'en va-t-elle de l'appli ?
    // (Une semaine a passé : la tablette n'a envoyé aucun « touchée » depuis plus d'une heure, le premier part tout de
    // suite. Dans l'essai, elle vient d'être touchée : on la rallume pour qu'elle reparte de zéro.)
    assert.match(notes.semaine_pasVue.appliTanguy, /Aucun signe/, 'le responsable lit « Aucun signe … depuis 5 jours »');
    await mamie.rallumer();
    await enDirect(mamie, 90_000);
    const debut = Date.now();
    let parti = false;
    while (Date.now() - debut < 100_000 && !parti) {
      await mamie.pont('touched').catch(() => {});
      await mamie.page.waitForTimeout(8000);
      parti = !(await activite(tanguy)).match(/Aucun signe|pas été vue/);
    }
    notes.semaine_pasVue.partiApresToucherS = parti ? sec(debut) : 'toujours là après 100 s';
  });

  // ---------- Le matin du 12 : débranchée, emballée, sur la carte SIM ----------
  await etape('Matin du 12 : la tablette est débranchée et emballée (carte SIM) ; ce que reçoit la famille après 1 h', async () => {
    const avant = s.notifications.length;
    await mamie.etat({ secteur: false, reseau: SIM, forfait: forfait(35) });
    await mamie.pont('batterie', 66, false, false);
    const debut = Date.now();
    await g.attendreBase(async () => { const b = (await fiche()).battery; return b && b.charging === false && b.unpluggedAt; }, 'la fiche dit « débranchée »', 90_000);
    await chezMamie(mamie, '.power-banner:not(.net-banner)', 150_000);
    notes.emballee = { bandeauS: sec(debut), bandeau: (await mamie.texte('.power-banner:not(.net-banner)')).trim() };
    const t = await fiche();
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ 'battery.unpluggedAt': s.Timestamp.fromMillis(Date.now() - 61 * 60_000) });
    await s.tache('alertesTablettes');
    await s.calme();
    notes.emballee.notifications = notifsDepuis(avant);
    await hugo.page.waitForTimeout(2500);
    notes.emballee.appliTanguy = await activite(tanguy);
    notes.emballee.appliHugo = await activite(hugo);
    await photoEcran('emballee-debranchee');
  });

  await etape('Dans le paquet : une photo envoyée la veille au soir n\'a pas été vue ; elle se referme seule ; que reste-t-il à l\'écran au déballage ?', async () => {
    await envoyerPhoto(hugo, { texte: 'Pour demain', legende: 'À demain Mamie !' });
    const debut = Date.now();
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    notes.paquet = { afficheeS: sec(debut) };
    await photoEcran('paquet-photo-en-grand');
    // Personne ne touche : elle se referme seule (3 min par défaut).
    await mamie.page.locator('#overlay').waitFor({ state: 'hidden', timeout: 6 * 60_000 });
    notes.paquet.refermeeSeuleS = sec(debut);
    await mamie.page.waitForTimeout(1500);
    notes.paquet.ecranAuDeballage = await ecran(mamie);
    notes.paquet.vueDansLaBase = !!(await posts()).pop().seenAt;
    await photoEcran('deballage-ecran');
    // Mamie touche l'écran (la photo, à droite) : que se passe-t-il ?
    const zone = await mamie.page.evaluate(() => { const e = document.elementFromPoint(900, 400); return e ? `${e.tagName}#${e.id}.${String(e.className).slice(0, 40)}` : ''; });
    await mamie.page.touchscreen.tap(900, 400);
    await mamie.page.waitForTimeout(2500);
    notes.paquet.toucherPhoto = { zone, ecran: await ecran(mamie), enGrand: await mamie.visible('#overlay') };
    await photoEcran('deballage-apres-toucher');
    if (await mamie.visible('#overlay')) { await mamie.page.waitForTimeout(1200); await mamie.toucher('#overlay-close').catch(() => {}); }
    await mamie.page.waitForTimeout(1500);
    notes.paquet.vueApresToucher = !!(await posts()).pop().seenAt;
    // Elle feuillette les photos : celle de la veille (pas vue) y est-elle ? Puis « Accueil ».
    const vues = [];
    for (let i = 0; i < 4 && await mamie.visible('#view-photos'); i++) {
      vues.push((await ecran(mamie)).replace(/^Accueil /, ''));
      await mamie.page.touchscreen.tap(1210, 376);
      await mamie.page.waitForTimeout(1500);
    }
    notes.paquet.photosFeuilletees = vues;
    notes.paquet.vueApresFeuilletage = !!(await posts()).pop().seenAt;
    if (await mamie.visible('#view-photos')) {
      if (!(await mamie.page.locator('.photo-home').first().isVisible().catch(() => false))) { await mamie.page.touchscreen.tap(640, 200); await mamie.page.waitForTimeout(800); }
      await mamie.toucher('.photo-home');
    }
    await chezMamie(mamie, '#view-home .call-btn', 15_000);
  });

  // ---------- Le frère appelle ----------
  await etape('Le frère appelle en vidéo, tablette sur la carte SIM (forfait à 35 %) : sonnerie, image dans les deux sens ; photo surprise PENDANT l\'appel', async () => {
    const debut = Date.now();
    await appeler(hugo);
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    notes.appel = { sonnerieS: sec(debut), ecranSonnerie: await ecran(mamie) };
    await mamie.page.waitForTimeout(1500);
    await photoEcran('appel-sonne');
    await doubleAppui(mamie, '#ring-answer');
    await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
    await imageRecue(hugo, 'call-remote');
    await imageRecue(mamie, 'call-remote');
    notes.appel.imageS = sec(debut);
    notes.appel.statutHugo = (await hugo.page.locator('#call-status').innerText().catch(() => '')).trim();
    // Pendant ce temps, un autre proche veut appeler aussi (tout le monde essaie à table).
    await accueil(tanguy);
    await tanguy.page.waitForTimeout(1500);
    notes.appel.tuileAppelDunAutreProche = await tanguy.page.evaluate(() => { const b = document.getElementById('tile-call'); return b ? { grisee: b.disabled, texte: b.innerText.replace(/\s+/g, ' ').trim() } : null; });
    await photoEcran('appel-en-cours');
    // Photo surprise de Tanguy pendant l'appel.
    await envoyerPhoto(tanguy, { texte: 'Surprise', legende: 'Surprise !' });
    await mamie.page.waitForTimeout(8000);
    notes.appel.photoPendantAppel = { enGrand: await mamie.visible('#overlay'), appelToujoursLa: await mamie.visible('#call-view') };
    await photoEcran('appel-photo-surprise');
    await imageRecue(mamie, 'call-remote');
    const fin = Date.now();
    await hugo.page.click('#call-hangup');
    await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 });
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    notes.appel.photoApresAppelS = sec(fin);
    notes.appel.photoApresAppel = (await enGrand(mamie)).replace(/\s+/g, ' ').trim().slice(0, 120);
    await photoEcran('apres-appel-photo-surprise');
    await mamie.page.waitForTimeout(1200);
    await mamie.toucher('#overlay-close');
    await tanguy.page.waitForTimeout(3000);
  });

  await etape('Le même appel si le forfait du mois est à 82 % (dernier jour du forfait) : ce que voient Mamie et le frère', async () => {
    await mamie.etat({ forfait: forfait(82) });
    await appeler(hugo);
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    await doubleAppui(mamie, '#ring-answer');
    await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
    await hugo.page.waitForTimeout(8000);
    notes.appel82 = {
      statutHugo: (await hugo.page.locator('#call-status').innerText().catch(() => '')).trim(),
      hugoVoitMamie: await hugo.page.evaluate(() => { const v = document.getElementById('call-remote'); return !!(v && v.srcObject && v.videoWidth > 0 && v.srcObject.getVideoTracks().some((t) => !t.muted)); }),
      mamieVoitHugo: await mamie.page.evaluate(() => { const v = document.getElementById('call-remote'); return !!(v && v.srcObject && v.videoWidth > 0 && v.srcObject.getVideoTracks().some((t) => !t.muted)); }),
      ecranMamie: await ecran(mamie),
      ecranHugo: await ecran(hugo),
    };
    await photoEcran('appel-forfait-82');
    await hugo.page.click('#call-hangup');
    await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 });
    await mamie.etat({ forfait: forfait(35) });
  });

  // ---------- Pendant le repas : Maman s'installe ----------
  await etape('Maman s\'installe pendant le repas : invitation par e-mail, elle entre, ce qu\'elle voit en premier', async () => {
    const { mail, lien } = await inviter('maman@exemple.fr');
    notes.maman = { mail: { sujet: mail.sujet, texte: mail.texte.slice(0, 500) } };
    maman = await banc.telephone('Maman');
    gens.maman = maman;
    const debut = Date.now();
    await g.inscrire(maman, 'maman@exemple.fr', 'Maman', { genre: 'femme', suite: `?${lien.suite}` });
    await g.attendreVue(maman, 'view-invited');
    notes.maman.invitation = (await maman.page.locator('#invitations').innerText()).replace(/\s+/g, ' ').trim();
    await photoEcran('maman-invitation');
    await maman.page.click('#invitations button[type=submit]');
    await g.attendreVue(maman, 'view-home', 30_000);
    await maman.page.waitForTimeout(2500);
    notes.maman.premierEcran = await ecran(maman);
    await photoEcran('maman-premier-ecran');
    await g.fermerAccueil(maman);
    notes.maman.entreeS = sec(debut);
    notes.maman.accueil = await ecran(maman);
    await photoEcran('maman-accueil');
    // La cloche affiche déjà un chiffre : qu'y a-t-il dedans pour quelqu'un qui vient d'arriver ?
    notes.maman.pastilleCloche = (await maman.page.locator('#nav-badge').innerText().catch(() => '')).trim();
    assert.match(notes.maman.pastilleCloche, /^0?$/, 'la cloche d\'un nouveau proche ne compte pas ce qui s\'est passé avant son arrivée');
    await maman.page.click('#btn-bell');
    await g.attendreVue(maman, 'view-notifs');
    await maman.page.waitForTimeout(1200);
    notes.maman.notifications = (await maman.page.locator('#notifs li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await photoEcran('maman-cloche');
    await accueil(maman);
    await accueil(tanguy);
  }, { socle: true });

  await etape('Maman envoie sa première photo : affichée chez Mamie, « OK », Maman voit « Vu »', async () => {
    await envoyerPhoto(maman, { texte: 'Maman', legende: 'Bon appétit Mamie' });
    const debut = Date.now();
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    notes.maman.photoS = sec(debut);
    assert.match(await enGrand(mamie), /Bon appétit Mamie/);
    await photoEcran('maman-photo-chez-mamie');
    await mamie.page.waitForTimeout(1200);
    await mamie.toucher('#overlay-close');
    await g.attendreBase(async () => (await posts()).every((p) => p.seenAt), 'photo de Maman vue', 30_000);
    await maman.page.waitForTimeout(3000);
    notes.maman.apresVu = await ecran(maman);
    await photoEcran('maman-vu');
  });

  await etape('Maman appelle Mamie en vidéo juste après s\'être installée', async () => {
    const debut = Date.now();
    await appeler(maman);
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    assert.match(await mamie.texte('#ring-name'), /Maman/);
    await doubleAppui(mamie, '#ring-answer');
    await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
    await imageRecue(maman, 'call-remote');
    await imageRecue(mamie, 'call-remote');
    notes.maman.appelImageS = sec(debut);
    await photoEcran('maman-appel');
    await maman.page.click('#call-hangup');
    await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 });
  });

  await etape('Mamie touche « Appeler » : elle voit Tanguy, Hugo et Maman', async () => {
    await g.attendreBase(async () => {
      await mamie.toucher('#view-home .call-btn');
      await chezMamie(mamie, '.call-person', 15_000);
      const noms = await mamie.page.locator('.call-person-name').allInnerTexts();
      notes.prochesSurLaTablette = noms;
      await photoEcran('mamie-appeler');
      const retour = mamie.page.locator('.call-out .call-back, .call-out .back, .call-out button:not(.call-person)').first();
      if (await retour.isVisible().catch(() => false)) await retour.click();
      else await mamie.page.keyboard.press('Escape');
      await mamie.page.waitForTimeout(800);
      return noms.length === 3 ? noms : null;
    }, 'les trois proches proposés', 150_000);
  });

  // ---------- Lot q : les jeux ----------
  const centre = async (t, sel) => { const b = await t.page.locator(sel).first().boundingBox(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; };
  const jeu = () => mamie.page.evaluate(() => ({
    vue: !document.getElementById('view-jeux').hasAttribute('hidden'),
    etat: window.PapoteJeux ? window.PapoteJeux.etat() : null,
    cartes: Array.from(document.querySelectorAll('#view-jeux .jx-carte')).map((c) => c.className.replace('jx-carte', '').trim()).join(','),
  }));
  const toastsDepuis = (t, depuis) => t.page.evaluate((d) => (window.__toastsVus || []).filter((v) => v.a >= d - 500).map((v) => String(v.texte).replace(/\s+/g, ' ').trim()).join(' | '), depuis);
  const dessous = (t, x, y) => t.page.evaluate(([px, py]) => { const e = document.elementFromPoint(px, py); return e ? `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}.${String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().replace(/\s+/g, '.').slice(0, 50)}` : 'rien'; }, [x, y]);

  await etape('Lot q : Tanguy allume les jeux depuis l\'appli (plus de réglage Radio) ; « Jeux » arrive chez Mamie à côté d\'« Appeler »', async () => {
    notes.jeux = { avant: { jeux: await mamie.visible('.jeux-btn'), radio: await mamie.page.locator('.radio-btn:not(.jeux-btn)').count() } };
    await accueil(tanguy);
    await g.ouvrirTuile(tanguy, 'settings');
    await tanguy.page.locator('#rg-tablette').waitFor({ state: 'visible' });
    notes.jeux.reglageRadioDansLAppli = await tanguy.page.locator('#radio-card').count();
    // Un seul interrupteur « Jeux » depuis le 14/12 (Tanguy) : un toucher, c'est envoyé.
    await tanguy.page.locator('#opt-jeux-ligne').waitFor({ state: 'visible' });
    notes.jeux.valeurAvant = await tanguy.page.isChecked('#opt-jeux') ? 'Allumés' : 'Éteints';
    notes.jeux.formulaire = (await tanguy.page.locator('#opt-jeux-ligne').innerText()).replace(/\s+/g, ' ').trim();
    await photoEcran('jeux-reglage');
    await tanguy.page.click('#opt-jeux-ligne .toggle-text');
    const debut = Date.now();
    // Depuis le 09/12 (ul23eh) : « La tablette applique le réglage… » puis « C'est fait : la tablette a pris le réglage. »
    await g.toast(tanguy, 'la tablette a pris le réglage');
    await chezMamie(mamie, '.jeux-btn', 150_000);
    notes.jeux.arriveChezMamieS = sec(debut);
    await mamie.page.waitForTimeout(1200);
    notes.jeux.accueilMamie = await ecran(mamie);
    notes.jeux.boutons = await mamie.page.evaluate(() => ['.call-btn', '.jeux-btn', '#sos-btn'].map((q) => { const e = document.querySelector(`#view-home ${q}`) || document.querySelector(q); const r = e && e.getBoundingClientRect(); return r ? { q, x: Math.round(r.left), y: Math.round(r.top), l: Math.round(r.width), h: Math.round(r.height) } : { q, absent: true }; }));
    assert.ok(await mamie.visible('#view-home .call-btn'), '« Appeler » reste sur l\'accueil');
    assert.strictEqual(await mamie.page.locator('.radio-btn:not(.jeux-btn)').count(), 0, 'plus de bouton Radio');
    assert.strictEqual(notes.jeux.reglageRadioDansLAppli, 0, 'plus de réglage Radio dans l\'appli');
    await photoEcran('jeux-accueil-mamie');
    await accueil(tanguy);
  });

  await etape('Lot q : Mamie joue aux paires ; Hugo appelle en pleine partie : ça sonne par-dessus, elle décroche ; après l\'appel la partie est où elle l\'a laissée', async () => {
    await mamie.toucher('.jeux-btn');
    await chezMamie(mamie, '#view-jeux', 10_000);
    await mamie.page.waitForTimeout(600);
    notes.partie = { choix: await mamie.page.locator('#view-jeux .jx-tuile').allInnerTexts() };
    await photoEcran('jeux-choix');
    await mamie.page.locator('#view-jeux .jx-tuile').first().click();
    await mamie.page.locator('#view-jeux .jx-carte').first().waitFor({ state: 'visible', timeout: 10_000 });
    await mamie.page.waitForTimeout(600);
    // Elle trouve une paire (deux cartes au même dessin), puis retourne une troisième carte et s'arrête là.
    const cartes = mamie.page.locator('#view-jeux .jx-carte');
    const faces = await mamie.page.evaluate(() => Array.from(document.querySelectorAll('#view-jeux .jx-carte .jx-face')).map((f) => f.style.backgroundImage || f.innerHTML));
    const a = 0;
    const b = faces.findIndex((f, i) => i > a && f === faces[a]);
    await cartes.nth(a).click();
    await mamie.page.waitForTimeout(500);
    await cartes.nth(b).click();
    await mamie.page.waitForTimeout(900);
    const c = faces.findIndex((f, i) => i !== a && i !== b);
    await cartes.nth(c).click();
    await mamie.page.waitForTimeout(1600);
    notes.partie.avantAppel = await jeu();
    notes.partie.ecran = await ecran(mamie);
    await photoEcran('jeux-paires-en-cours');
    assert.ok(notes.partie.avantAppel.etat.commence, 'la partie est commencée');
    const debut = Date.now();
    await appeler(hugo);
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    notes.partie.sonnerieS = sec(debut);
    const [dx, dy] = await centre(mamie, '#ring-answer');
    notes.partie.auDessusPendantLaSonnerie = await dessous(mamie, dx, dy);
    await mamie.page.waitForTimeout(1200);
    await photoEcran('jeux-appel-sonne');
    await doubleAppui(mamie, '#ring-answer');
    await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
    await imageRecue(hugo, 'call-remote');
    await imageRecue(mamie, 'call-remote');
    notes.partie.imageS = sec(debut);
    await photoEcran('jeux-appel-en-cours');
    await hugo.page.click('#call-hangup');
    await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 });
    await mamie.page.waitForTimeout(2500);
    notes.partie.apresAppel = await jeu();
    notes.partie.ecranApresAppel = await ecran(mamie);
    await photoEcran('jeux-apres-appel');
    assert.ok(notes.partie.apresAppel.vue, 'après l\'appel, Mamie retrouve son jeu (pas l\'accueil)');
    assert.strictEqual(notes.partie.apresAppel.cartes, notes.partie.avantAppel.cartes, 'les cartes sont comme elle les a laissées (la paire trouvée, la carte retournée)');
  });

  await etape('Lot q : une photo arrive pendant qu\'elle touche l\'écran du jeu, pile là où « OK » apparaît : la photo ne doit pas se fermer sans avoir été vue', async () => {
    if (!(await mamie.visible('#view-jeux'))) { await mamie.toucher('.jeux-btn'); await chezMamie(mamie, '#view-jeux', 10_000); }
    // Où « OK » s'affiche pour un envoi (colonne de gauche, en bas) et ce qu'il y a à cet endroit dans chaque jeu.
    const OK_HABITUEL = [302, 680];
    notes.photoEnJouant = { sousLeDoigt: {} };
    for (const id of ['paires', 'mots']) {
      await mamie.page.evaluate((x) => { const b = Array.from(document.querySelectorAll('#view-jeux .jx-bas .jx-btn')).find((e) => /Changer de jeu/.test(e.textContent)); if (b) b.click(); const t = document.querySelectorAll('#view-jeux .jx-tuile')[['paires', 'mots'].indexOf(x)]; if (t) t.click(); }, id);
      await mamie.page.waitForTimeout(500);
      notes.photoEnJouant.sousLeDoigt[id] = await dessous(mamie, ...OK_HABITUEL);
    }
    await mamie.page.evaluate(() => { const b = Array.from(document.querySelectorAll('#view-jeux .jx-bas .jx-btn')).find((e) => /Changer de jeu/.test(e.textContent)); if (b) b.click(); const t = document.querySelectorAll('#view-jeux .jx-tuile')[1]; if (t) t.click(); });
    await mamie.page.waitForTimeout(500);
    // Son doigt allait toucher l'écran à cet endroit (dans un jeu : le bouton du bas noté ci-dessus) au moment où la
    // photo s'affiche : le toucher tombe sur « OK » dans le dixième de seconde.
    let stop = false;
    let touchers = 0;
    let apresMs = null;
    let ok = null;
    const doigt = (async () => {
      const debutDoigt = Date.now();
      while (!stop && Date.now() - debutDoigt < 150_000) {
        const vu = await mamie.page.evaluate(() => { const o = document.getElementById('overlay'); if (!o || o.hasAttribute('hidden')) { window.__vuLe = 0; return null; } if (!window.__vuLe) window.__vuLe = performance.now(); const r = document.getElementById('overlay-close').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, depuis: performance.now() - window.__vuLe }; });
        if (vu) { await mamie.page.touchscreen.tap(vu.x, vu.y); touchers += 1; ok = [vu.x, vu.y]; apresMs = Math.round(vu.depuis); return; }
        await mamie.page.waitForTimeout(40);
      }
    })();
    const debut = Date.now();
    await envoyerPhoto(maman, { texte: 'Dessert', legende: 'Le dessert arrive' });
    await Promise.race([doigt, new Promise((r) => setTimeout(r, 150_000))]);
    stop = true;
    assert.ok(ok, 'la photo s\'affiche par-dessus le jeu');
    await mamie.page.waitForTimeout(1500);
    const dernier = (await posts()).pop();
    Object.assign(notes.photoEnJouant, {
      afficheeS: sec(debut), touchers, toucherApresAffichageMs: apresMs, positionOk: ok.map(Math.round),
      encoreAffichee: await mamie.visible('#overlay'), marqueeVue: !!dernier.seenAt,
    });
    await photoEcran('jeux-photo-toucher-perdu');
    assert.ok(notes.photoEnJouant.encoreAffichee, `un toucher de jeu tombé sur « OK » ${apresMs} ms après l'affichage de la photo l'a fermée : Mamie ne l'a pas vue, la famille lit « Vu »`);
    await mamie.page.waitForTimeout(800);
    await mamie.toucher('#overlay-close');
    await mamie.page.locator('#overlay').waitFor({ state: 'hidden', timeout: 15_000 });
    await mamie.page.waitForTimeout(2000);
    notes.photoEnJouant.apres = await jeu();
    notes.photoEnJouant.ecranApres = await ecran(mamie);
    await photoEcran('jeux-apres-photo');
    assert.ok(notes.photoEnJouant.apres.vue, 'après « OK », Mamie retrouve son jeu');
  });

  await etape('Lot q : « Accueil » depuis le jeu, puis « Jeux » : la partie est toujours là ; « Appeler » marche comme avant', async () => {
    if (await mamie.visible('#overlay')) { await mamie.page.waitForTimeout(1200); await mamie.toucher('#overlay-close'); await mamie.page.waitForTimeout(1500); }
    if (!(await mamie.visible('#view-jeux'))) { await mamie.toucher('.jeux-btn'); await chezMamie(mamie, '#view-jeux', 10_000); }
    const avant = await jeu();
    await mamie.toucher('#view-jeux .jx-bas .jx-btn');
    await chezMamie(mamie, '#view-home .call-btn', 10_000);
    await mamie.page.waitForTimeout(800);
    await mamie.toucher('.jeux-btn');
    await chezMamie(mamie, '#view-jeux', 10_000);
    await mamie.page.waitForTimeout(800);
    notes.retourAuJeu = { avant, apres: await jeu() };
    assert.strictEqual(notes.retourAuJeu.apres.cartes, avant.cartes, 'la partie est gardée');
    await mamie.toucher('#view-jeux .jx-bas .jx-btn');
    await chezMamie(mamie, '#view-home .call-btn', 10_000);
  });

  // ---------- Lot q : une vidéo retenue par le forfait ----------
  const envoyerVideo = async (t, legende) => {
    await accueil(t);
    await g.ouvrirTuile(t, 'videos');
    await t.page.click('.fab[data-add="video"]');
    await t.page.locator('#video-hint').waitFor({ state: 'visible' });
    await t.page.setInputFiles('#in-video-gallery', await g.video({ secondes: 2 }));
    await g.visible(t, '#btn-send').waitFor({ timeout: 30_000 });
    await t.page.fill('#post-text', legende);
    const debut = Date.now();
    await t.page.click('#btn-send');
    await t.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
    await t.page.waitForTimeout(800);
    const message = await toastsDepuis(t, debut);
    await s.calme();
    return message;
  };
  const badgeVideo = async (t) => (await t.page.locator('#view-videos .read-badge').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();

  await etape('Lot q : l\'enveloppe des vidéos du mois est atteinte (carte SIM coupée au bout du forfait) : la vidéo de Hugo attend ; la tablette le dit tout de suite à la famille ; ce que Hugo lit', async () => {
    notes.videoRetenue = { surSim: await mamie.pont('sim', true) };
    await mamie.pont('videosSim', 200_000_000);
    // Carte au ralenti au bout du forfait (défaut, ap06 du 21/12) : plus rien n'est retenu, les vidéos arrivent quand même.
    notes.videoRetenue.retenuesAuRalenti = await mamie.pont('videosRetenues');
    assert.strictEqual(notes.videoRetenue.retenuesAuRalenti, false, 'carte au ralenti : les vidéos ne sont plus retenues');
    // Carte coupée au bout du forfait (« bloque ») : la retenue d'avant reste.
    await s.db.doc(`families/${fid}`).update({ 'forfaitSim.finForfait': 'bloque' });
    await mamie.pont('regler', 'forfaitBloque', true);
    notes.videoRetenue.retenues = await mamie.pont('videosRetenues');
    assert.ok(notes.videoRetenue.retenues, 'la tablette retient les nouvelles vidéos');
    const signalAvant = (await fiche()).lastOnline.toMillis();
    const debut = Date.now();
    notes.videoRetenue.messageALEnvoi = await envoyerVideo(hugo, 'La vidéo du repas');
    await photoEcran('video-retenue-envoi');
    // La tablette apprend l'envoi, ne télécharge pas la vidéo, et le dit à la famille sans attendre son prochain
    // signal « en ligne » (45 min au pire) : sinon Hugo lit « Envoyé, pas vu » sans raison.
    await mamie.pont('changed').catch(() => {});
    let signal = null;
    while (Date.now() - debut < 60_000 && !signal) { await mamie.page.waitForTimeout(2000); const l = (await fiche()).lastOnline.toMillis(); if (l > signalAvant) signal = l; }
    notes.videoRetenue.signalALaFamilleS = signal ? sec(debut) : 'pas dans la minute (au prochain signal « en ligne », 45 min au pire)';
    notes.videoRetenue.afficheeChezMamie = await mamie.visible('#overlay');
    notes.videoRetenue.badgeAvantSignal = await badgeVideo(hugo);
    assert.strictEqual(notes.videoRetenue.afficheeChezMamie, false, 'la vidéo retenue ne s\'affiche pas');
    // Le banc n'a pas de vraie carte SIM : la tablette n'y écrit pas son champ « sim ». On écrit ce qu'elle écrit en
    // vrai avec ce signal (Sync.simValue) : forfait à 35 %, cycle du 13 au 12, vidéos retenues depuis cet envoi.
    const video = (await posts()).pop();
    const t = await fiche();
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ sim: { ...(t.sim || {}), plafondMo: 1000, dataCycleMo: 350, niveau: 0, cycleDebut: new Date(Date.now() - 25 * 86400_000).toISOString().slice(0, 10), videosRetenuesDepuis: video.createdAt } });
    let lu = '';
    const d2 = Date.now();
    while (Date.now() - d2 < 30_000 && !/Visible/.test(lu)) { await hugo.page.waitForTimeout(1500); lu = await badgeVideo(hugo); }
    notes.videoRetenue.badgeApresSignal = lu;
    await photoEcran('video-retenue-badge');
    notes.videoRetenue.messageDeuxiemeVideo = await envoyerVideo(hugo, 'Encore une vidéo');
    await photoEcran('video-retenue-deuxieme');
    await mamie.pont('changed').catch(() => {});
    await mamie.page.waitForTimeout(15_000);
    notes.videoRetenue.deuxiemeAfficheeChezMamie = await mamie.visible('#overlay');
    notes.videoRetenue.badgeDeuxieme = await badgeVideo(hugo);
    await accueil(hugo);
    notes.videoRetenue.accueilHugo = await activite(hugo);
    assert.match(lu, /Visible le /, 'une fois prévenu par la tablette, Hugo lit « Visible le … » sur sa vidéo');
    assert.match(notes.videoRetenue.messageDeuxiemeVideo, /s'affichera/, 'la vidéo suivante le dit dès l\'envoi');
    assert.strictEqual(notes.videoRetenue.deuxiemeAfficheeChezMamie, false);
    assert.ok(signal, `la tablette ne prévient pas la famille tout de suite : Hugo lit « ${notes.videoRetenue.badgeAvantSignal} » sans raison jusqu'au prochain signal « en ligne » (45 min au pire)`);
  });

  await etape('Lot q : le forfait repart (le 13) : les vidéos retenues arrivent toutes seules', async () => {
    await mamie.pont('regler', 'videoSimOctets', 0);
    notes.videoRetenue = { ...(notes.videoRetenue || {}), retenuesApresRenouvellement: await mamie.pont('videosRetenues') };
    const debut = Date.now();
    await mamie.pont('changed').catch(() => {});
    const vues = [];
    for (let i = 0; i < 2; i++) {
      await chezMamie(mamie, '#overlay.mode-video:not([hidden])', 6 * 60_000);
      if (!i) notes.videoRetenue.arriveeApresS = sec(debut);
      vues.push((await enGrand(mamie)).replace(/\s+/g, ' ').trim().slice(0, 60));
      if (!i) await photoEcran('video-retenue-arrivee');
      await mamie.page.waitForTimeout(1200);
      await mamie.toucher('#overlay-play');
      // Sur la tablette, c'est le lecteur d'Android qui joue la vidéo et prévient la page à la fin (2 s ici).
      await mamie.page.waitForTimeout(2500);
      await mamie.page.evaluate(() => window.Papote.onVoiceEnded());
      await chezMamie(mamie, '#overlay-close', 60_000);
      await mamie.page.waitForTimeout(1200);
      await mamie.toucher('#overlay-close');
      await mamie.page.waitForTimeout(2500);
    }
    notes.videoRetenue.arrivees = vues;
    assert.match(vues.join(' | '), /La vidéo du repas/);
    assert.match(vues.join(' | '), /Encore une vidéo/);
    await mamie.pont('sim', false);
    await accueil(hugo);
  });

  // ---------- Lot q : l'envoi des e-mails échoue une fois ----------
  await etape('Lot q : l\'envoi d\'e-mails refuse une invitation (Postmark en panne ou compte pas encore approuvé) : ce que lit Tanguy, puis il réessaie', async () => {
    await accueil(tanguy);
    await tanguy.page.click('#btn-invite');
    await g.attendreVue(tanguy, 'view-invite');
    await tanguy.page.locator('#invite-email-card').waitFor({ state: 'visible' });
    await tanguy.page.fill('#invite-email', 'tata@exemple.fr');
    s.reglages.mailsEnPanne = 1;
    const avant = s.boite.length;
    const debutInvitation = Date.now();
    await tanguy.page.click('#form-invite button[type=submit]');
    await g.repondre(tanguy, 'Inviter');
    await tanguy.page.waitForTimeout(6000);
    await s.calme().catch(() => {});
    notes.mailRefuse = {
      ecran: (await tanguy.page.locator('#view-invite').innerText().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 500),
      fenetre: await g.texteFenetre(tanguy).catch(() => ''),
      toast: await toastsDepuis(tanguy, debutInvitation),
      partis: s.boite.slice(avant).map((m) => ({ a: m.a, sujet: m.sujet })),
      invitationEnBase: (await g.liste(`families/${fid}/invitations`).catch(() => [])).filter((i) => /tata/.test(JSON.stringify(i))).length,
      erreursServeur: s.erreurs.splice(0).map((e) => String(e).slice(0, 200)),
    };
    s.reglages.mailsEnPanne = 0;
    banc.tolerer(tanguy, /inviterParEmail/); // le refus du serveur est voulu ici
    await photoEcran('mail-refuse');
    // Il réessaie (ou touche « Réessayer ») : l'invitation part.
    const fen = tanguy.page.locator('.dialog-back:not(.closing) .dialog button').first();
    if (await fen.isVisible().catch(() => false)) await fen.click().catch(() => {});
    await tanguy.page.waitForTimeout(800);
    if (await tanguy.page.locator('#invite-email').isVisible().catch(() => false)) {
      await tanguy.page.fill('#invite-email', 'tata@exemple.fr');
      await tanguy.page.click('#form-invite button[type=submit]');
      await g.repondre(tanguy, /Inviter|Renvoyer/).catch(() => {});
      await tanguy.page.waitForTimeout(5000);
      await s.calme().catch(() => {});
    }
    notes.mailRefuse.apresReessai = { partis: s.boite.slice(avant).map((m) => ({ a: m.a, sujet: m.sujet })), ecran: (await tanguy.page.locator('#view-invite').innerText().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 300) };
    await photoEcran('mail-reessai');
    await accueil(tanguy);
    assert.ok(notes.mailRefuse.apresReessai.partis.some((m) => m.a === 'tata@exemple.fr'), 'au deuxième essai, l\'invitation est partie');
    assert.ok(notes.mailRefuse.toast || notes.mailRefuse.fenetre || /pas pu|n'a pas|réessay/i.test(notes.mailRefuse.ecran), 'Tanguy est prévenu que l\'e-mail n\'est pas parti');
  });

  // ---------- Un rappel ----------
  await etape('Hugo pose un rappel pour dans quelques minutes : ce que voit Mamie', async () => {
    await accueil(hugo);
    await g.ouvrirTuile(hugo, 'agenda');
    await hugo.page.click('#add-reminder');
    await hugo.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
    notes.rappel = { formulaire: (await hugo.page.locator('#sheet-reminder').innerText()).replace(/\s+/g, ' ').trim().slice(0, 400) };
    await photoEcran('rappel-formulaire');
    const dans = new Date(Date.now() + 3 * 60_000);
    const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(dans);
    await hugo.page.fill('#rem-title', 'Goûter avec la famille');
    await hugo.page.check('input[name="rem-kind"][value="autre"]').catch(async () => { notes.rappel.genres = await hugo.page.locator('input[name="rem-kind"]').evaluateAll((l) => l.map((o) => o.value)); });
    await hugo.page.selectOption('#rem-repeat', 'once').catch(async () => { notes.rappel.repetitions = await hugo.page.locator('#rem-repeat option').allInnerTexts(); });
    const date = hugo.page.locator('#rem-date');
    if (await date.isVisible().catch(() => false)) await date.fill(dans.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }));
    await hugo.page.fill('#rem-time', hhmm);
    await hugo.page.selectOption('#rem-avance', '0').catch(async () => { notes.rappel.avances = await hugo.page.locator('#rem-avance option').evaluateAll((l) => l.map((o) => `${o.value}=${o.textContent}`)); });
    await hugo.page.click('#btn-reminder');
    await hugo.page.waitForTimeout(1500);
    notes.rappel.erreur = (await hugo.page.locator('#rem-error').innerText().catch(() => '')).trim();
    await hugo.page.locator('#sheet-reminder').waitFor({ state: 'hidden', timeout: 10_000 });
    notes.rappel.liste = (await hugo.page.locator('#reminders').innerText()).replace(/\s+/g, ' ').trim();
    await photoEcran('rappel-pose');
    const debut = Date.now();
    await chezMamie(mamie, '#reminder-alert:not([hidden])', 6 * 60_000);
    notes.rappel.afficheS = sec(debut);
    notes.rappel.prevuPour = hhmm;
    notes.rappel.ecranMamie = (await mamie.texte('#reminder-alert')).replace(/\s+/g, ' ').trim();
    await photoEcran('rappel-chez-mamie');
    await mamie.page.waitForTimeout(1200);
    await mamie.toucher('#reminder-done');
    await mamie.page.locator('#reminder-alert').waitFor({ state: 'hidden', timeout: 15_000 });
    await hugo.page.waitForTimeout(4000);
    notes.rappel.chezHugoApres = (await hugo.page.locator('#reminders').innerText()).replace(/\s+/g, ' ').trim();
    await photoEcran('rappel-fait');
    await accueil(hugo);
  });

  // ---------- Le retour chez Mamie ----------
  await etape('La tablette est éteinte pour être ramenée chez Mamie : rien à 1 h 31 (un tour de 45 min manqué), « ne répond plus » à 1 h 45 ; rallumée et rebranchée, tout s\'efface', async () => {
    let avant = s.notifications.length;
    await mamie.reseau(false);
    const t = await fiche();
    // 1 h 31 sans signe de vie : un tour de 45 min manqué, pas d'alerte (seuil 1 h 40 depuis le lot q).
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ lastOnline: s.Timestamp.fromMillis(Date.now() - 91 * 60_000) });
    await s.tache('alertesTablettes');
    await s.calme();
    await accueil(tanguy);
    await tanguy.page.waitForTimeout(3000);
    notes.retour = { a1h31: { notifications: notifsDepuis(avant), appliTanguy: await activite(tanguy) } };
    await photoEcran('retour-1h31');
    assert.ok(!notes.retour.a1h31.notifications.some((x) => /ne répond plus/.test(x.titre)), 'pas d\'alerte à 1 h 31');
    assert.doesNotMatch(notes.retour.a1h31.appliTanguy, /ne répond plus/, 'l\'appli ne dit rien à 1 h 31');
    // 1 h 45 : l'alerte part.
    avant = s.notifications.length;
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ lastOnline: s.Timestamp.fromMillis(Date.now() - 105 * 60_000) });
    await s.tache('alertesTablettes');
    await s.calme();
    notes.retour.notifications = notifsDepuis(avant);
    assert.ok(notes.retour.notifications.some((x) => /ne répond plus/.test(x.titre)), '« ne répond plus » à 1 h 45');
    await tanguy.page.waitForTimeout(3000);
    notes.retour.appliTanguy = await activite(tanguy);
    notes.retour.appliMaman = await activite(maman);
    await photoEcran('retour-eteinte');
    // Un proche tente d'appeler pendant le trajet.
    await accueil(maman);
    notes.retour.tuileAppelPendantTrajet = await maman.page.evaluate(() => { const b = document.getElementById('tile-call'); return b ? { grisee: b.disabled, texte: b.innerText.replace(/\s+/g, ' ').trim() } : null; });
    await maman.page.click('#tile-call');
    await maman.page.waitForTimeout(1500);
    notes.retour.appelPendantTrajet = await g.texteFenetre(maman).catch(() => '');
    await photoEcran('retour-appel-tente');
    await accueil(maman);
    // Chez Mamie : rallumée, sur la carte SIM, rebranchée.
    await mamie.reseau(true);
    await mamie.etat({ reseau: SIM, secteur: true });
    await mamie.rallumer();
    await mamie.pont('batterie', 58, true, true);
    const debut = Date.now();
    await enDirect(mamie, 90_000);
    notes.retour.enDirectS = sec(debut);
    await g.attendreBase(async () => (await fiche()).battery.charging === true, 'la fiche dit « sur son chargeur »', 90_000);
    await s.tache('alertesTablettes');
    await s.calme();
    assert.ok(!(await fiche()).alerteType, 'alerte levée côté serveur');
    await tanguy.page.locator('#activity').waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => {});
    notes.retour.appliTanguyApres = await activite(tanguy);
    notes.retour.ecranMamie = await ecran(mamie);
    await photoEcran('retour-chez-mamie');
  });

  await etape('Lot q : chaque e-mail de la journée, passé par le réglage d\'envoi Postmark : flux de service, sans suivi des clics ni des ouvertures, sans désinscription', async () => {
    const mail = require(path.join(process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '..', 'app-famille', '.fonctions', 'functions'), 'mail.js'));
    const env = fs.readFileSync(path.join(path.dirname(require.resolve(path.join(process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '..', 'app-famille', '.fonctions', 'functions'), 'mail.js'))), '.env'), 'utf8');
    const smtp = (/^MAIL_SMTP=(.+)$/m.exec(env) || [])[1] || '';
    const lignes = s.boite.map((m) => {
      const r = mail.reglagesEnvoi(smtp, 'jeton-d-essai', 'contact@mapapote.fr', { subject: m.sujet, text: m.texte, headers: { ...(m.entetes || {}) } });
      return { a: m.a, sujet: m.sujet, hote: r.hote, flux: r.contenu.headers['X-PM-Message-Stream'], clics: r.contenu.headers['X-PM-TrackLinks'], ouvertures: r.contenu.headers['X-PM-TrackOpens'], desinscription: !!r.contenu.headers['List-Unsubscribe'], liensHorsPapote: (m.texte.match(/https?:\/\/[^\s)>\]]+/g) || []).filter((u) => !/^https:\/\/(app\.)?mapapote\.fr(\/|$)/.test(u) && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u) && !/^https:\/\/www\.mondialrelay\.fr\/suivi-de-colis\//.test(u)) };
    });
    notes.mails = { reglage: smtp, nombre: lignes.length, parDestinataire: lignes.reduce((o, l) => ({ ...o, [l.a]: (o[l.a] || 0) + 1 }), {}), lignes };
    assert.match(smtp, /^smtp\.postmarkapp\.com:587$/, 'les fonctions publiées envoient par Postmark');
    for (const l of lignes) {
      assert.strictEqual(l.hote, 'smtp.postmarkapp.com', `« ${l.sujet} » part par le serveur de service`);
      assert.strictEqual(l.flux, 'outbound', `« ${l.sujet} » est dans le flux de service`);
      assert.strictEqual(l.clics, 'None'); assert.strictEqual(l.ouvertures, 'false'); assert.strictEqual(l.desinscription, false);
      assert.deepStrictEqual(l.liensHorsPapote, [], `« ${l.sujet} » : tous les liens sont sur mapapote.fr`);
    }
  });

  console.log(`# Notes de la visite :\n${JSON.stringify(notes, null, 2).replace(/^/gm, '#   ')}`);
  assert.deepStrictEqual(constats, [], `${constats.length} étape(s) en échec`);
});
