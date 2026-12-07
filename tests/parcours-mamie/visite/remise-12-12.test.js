// Visite « la remise du 12/12 » : ce que vivront Mamie et la famille CE jour-là, avec ce qu'il a de particulier et
// que journee.test.js ne joue pas :
//   - la tablette est dans sa famille depuis une semaine, chez Tanguy, sans que Mamie y touche (alertes de la semaine) ;
//   - le matin, elle est débranchée, emballée, et passe par sa carte SIM (pas de Wi-Fi) ;
//   - Mamie la déballe : ce qu'il y a à l'écran ; une photo envoyée pendant qu'elle était dans le paquet ;
//   - le frère appelle en vidéo ; une photo surprise arrive PENDANT l'appel ;
//   - le même appel si le forfait du mois de la carte SIM est à 80 % (dernier jour du forfait Sosh : du 13 au 12) ;
//   - une proche s'installe pour la première fois pendant le repas (invitation par e-mail), envoie sa première photo, appelle ;
//   - un rappel posé pour tout à l'heure ;
//   - la tablette est éteinte pour être ramenée chez Mamie, puis rallumée et rebranchée.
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
    await g.attendreVue(hugo, 'view-invited');
    await hugo.page.click('#invitations button[type=submit]');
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
    const debut = Date.now();
    let parti = false;
    while (Date.now() - debut < 100_000 && !parti) {
      await mamie.pont('touched').catch(() => {});
      await mamie.page.waitForTimeout(8000);
      parti = !(await activite(tanguy)).match(/pas été vue/);
    }
    notes.semaine_pasVue.partiApresToucherS = parti ? sec(debut) : 'toujours là après 100 s';
  });

  // ---------- Le matin du 12 : débranchée, emballée, sur la carte SIM ----------
  await etape('Matin du 12 : la tablette est débranchée et emballée (carte SIM) ; ce que reçoit la famille après 10 min', async () => {
    const avant = s.notifications.length;
    await mamie.etat({ secteur: false, reseau: SIM, forfait: forfait(35) });
    await mamie.pont('batterie', 66, false, false);
    const debut = Date.now();
    await g.attendreBase(async () => { const b = (await fiche()).battery; return b && b.charging === false && b.unpluggedAt; }, 'la fiche dit « débranchée »', 90_000);
    await chezMamie(mamie, '.power-banner:not(.net-banner)', 150_000);
    notes.emballee = { bandeauS: sec(debut), bandeau: (await mamie.texte('.power-banner:not(.net-banner)')).trim() };
    const t = await fiche();
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ 'battery.unpluggedAt': s.Timestamp.fromMillis(Date.now() - 11 * 60_000) });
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
  await etape('La tablette est éteinte 1 h 20 pour être ramenée chez Mamie : ce que reçoit la famille ; rallumée et rebranchée, tout s\'efface', async () => {
    const avant = s.notifications.length;
    await mamie.reseau(false);
    const t = await fiche();
    await s.db.doc(`families/${fid}/members/${t.id}`).update({ lastOnline: s.Timestamp.fromMillis(Date.now() - 80 * 60_000) });
    await s.tache('alertesTablettes');
    await s.calme();
    notes.retour = { notifications: notifsDepuis(avant) };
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

  console.log(`# Notes de la visite :\n${JSON.stringify(notes, null, 2).replace(/^/gm, '#   ')}`);
  assert.deepStrictEqual(constats, [], `${constats.length} étape(s) en échec`);
});
