// Visite « la remise du 13/12 sur le dernier lot » (10/12) : ce qui change depuis remise-12-12.test.js.
//   - T-003 est entrée dans sa famille le 05/12 avec l'APK 239 ; l'APK unique 2.99.135 est posé par-dessus le 11 ou 12 :
//     rien de perdu, et « Bonjour » (09/12) ne se dit qu'à l'entrée dans la famille ;
//   - le 13 (premier jour du forfait Sosh) : débranchée à 66 %, emballée, carte SIM, zone blanche sur la route pendant
//     qu'un proche envoie une photo, réseau faible chez Mamie, branchée sur place ;
//   - un soir le chargeur oublié : « Branchez vite la tablette » à 20 % ou moins ;
//   - les vrais proches invités d'un coup, la première qui entre envoie une photo et appelle.
// Hors CI : une étape qui échoue est notée et la suite est jouée. Captures dans visite/captures/remise-13/ (ou VISITE_CAPTURES).
//
//   cd tests/parcours-mamie && node preparer.js && npx --yes firebase-tools@14 emulators:exec \
//     --only firestore,auth,storage --project demo-papote --config ../app-famille/firebase.json \
//     "node --test --test-timeout=3000000 --test-reporter=spec visite/remise-13-12.test.js"

const fs = require('node:fs');
const path = require('node:path');
const { test, assert, banc, g, s, brancher, chezMamie, commandeLivree, brancherChezMamie, entrerDansSaFamille, envoyerPhoto,
  enDirect, enGrand, doubleAppui } = require('../commun');

brancher();

const DOSSIER = process.env.VISITE_CAPTURES || path.join(__dirname, 'captures', 'remise-13');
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

test('Visite : la remise du 13/12 sur le dernier lot (APK par-dessus, route sans réseau, batterie, vrais proches)', { timeout: 50 * 60_000 }, async (ctx) => {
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

  // ---------- Le 05/12 : à l'entrée dans la famille, « Bonjour » (vrai code Java depuis le 10/12) ----------
  await etape('Entrée dans la famille : « Bonjour » à l\'écran (ce que verrait une tablette neuve)', async () => {
    const debut = Date.now();
    let vu = '';
    while (Date.now() - debut < 20_000 && !vu) {
      const e = await ecran(mamie);
      if (/Bonjour|Bienvenue sur Papote/.test(e) && await mamie.page.locator('.bonjour').isVisible().catch(() => false)) vu = e;
      else await mamie.page.waitForTimeout(400);
    }
    notes.bonjourEntree = { texte: vu || 'pas de « Bonjour » vu en 20 s', apresS: sec(debut) };
    if (vu) await photoEcran('bonjour-entree');
    // Puis l'accueil (sans proche encore : le code à scanner ; « Appeler » viendra avec le premier proche).
    await mamie.page.locator('.bonjour').waitFor({ state: 'hidden', timeout: 30_000 });
    await chezMamie(mamie, '#view-home', 30_000);
    notes.bonjourEntree.oublie = (await mamie.pont('reglages')).bonjourADire !== true;
    assert.ok(vu, 'une tablette qui entre dans sa famille dit « Bonjour »');
  }, { socle: true });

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
      await mamie.toucher('#overlay-close');
      await mamie.page.locator('#overlay').waitFor({ state: 'hidden', timeout: 15_000 });
    }
    await g.attendreBase(async () => (await posts()).every((p) => p.seenAt), 'photos d\'essai vues', 30_000);
  }, { socle: true });

  // ---------- Le 11 ou le 12 : l'APK unique 2.99.135 posé par-dessus, chez Tanguy (Wi-Fi) ----------
  // T-003 est entrée dans la famille le 05/12 avec l'APK 239, qui ne connaissait pas « Bonjour » : rien n'est noté.
  await etape('APK 2.99.135 posé par-dessus T-003 (déjà dans la famille depuis le 05/12) : rien de perdu ; « Bonjour » revient-il ?', async () => {
    const avant = (await posts()).length;
    await mamie.pont('regler', 'bonjourADire', null); // comme T-003 : entrée avec un APK qui ne le notait pas
    const debut = Date.now();
    await mamie.rallumer();
    const vus = new Set();
    while (Date.now() - debut < 25_000) {
      if (await mamie.page.locator('.bonjour').isVisible().catch(() => false)) vus.add('Bonjour');
      if (await mamie.page.locator('.welcome-card, .welcome').first().isVisible().catch(() => false)) vus.add(`bienvenue : ${(await ecran(mamie)).slice(0, 80)}`);
      if (await mamie.visible('#view-home .call-btn').catch(() => false)) break;
      await mamie.page.waitForTimeout(300);
    }
    await chezMamie(mamie, '#view-home .call-btn', 60_000);
    notes.apk = { accueilS: sec(debut), vuAvant: [...vus], ecran: await ecran(mamie) };
    const r = await mamie.pont('reglages');
    notes.apk.gardes = { fid: r.fid === fid, envois: avant, envoisApres: (await posts()).length };
    await photoEcran('apk-par-dessus-accueil');
    assert.ok(r.fid === fid, 'toujours dans la famille');
    assert.ok(!vus.has('Bonjour'), 'pas de « Bonjour » sur une tablette déjà installée');
  });

  // ---------- Matin du 13 : débranchée, emballée, carte SIM, route sans réseau ----------
  await etape('Matin du 13 : débranchée à 66 %, emballée, carte SIM ; ce que lit la famille', async () => {
    const avant = s.notifications.length;
    await mamie.etat({ secteur: false, niveau: 66, reseau: SIM, forfait: forfait(0) });
    await mamie.pont('batterie', 66, false, false);
    const debut = Date.now();
    await chezMamie(mamie, '.power-banner:not(.net-banner)', 60_000);
    notes.matin = { bandeauS: sec(debut), bandeau: (await mamie.texte('.power-banner:not(.net-banner)')).trim() };
    await g.attendreBase(async () => { const b = (await fiche()).battery; return b && b.charging === false; }, 'la fiche dit « débranchée »', 90_000);
    await tanguy.page.waitForTimeout(2500);
    notes.matin.appliTanguy = await activite(tanguy);
    notes.matin.appliHugo = await activite(hugo);
    notes.matin.notifications = notifsDepuis(avant);
    await photoEcran('matin-13-debranchee');
  });

  await etape('Sur la route : plus de réseau 3 min (zone blanche) ; Hugo envoie une photo ; à l\'arrivée, le réseau mobile revient faible', async () => {
    await mamie.reseau(false);
    await mamie.etat({ reseau: { wifi: '', internet: false, mobile: true, sim: true, via: '', signal: 0 } });
    await mamie.page.waitForTimeout(3000);
    notes.route = { ecranSansReseau: await ecran(mamie) };
    await photoEcran('route-sans-reseau');
    await envoyerPhoto(hugo, { texte: 'Bienvenue chez toi', legende: 'Bonne arrivée Mamie !' });
    await mamie.page.waitForTimeout(90_000);
    notes.route.ecranApres90s = await ecran(mamie);
    notes.route.appliHugo = await activite(hugo);
    await photoEcran('route-90s');
    // Chez Mamie : le réseau mobile revient, faible (1 barre).
    const debut = Date.now();
    await mamie.reseau(true);
    await mamie.etat({ reseau: { ...SIM, signal: 1 } });
    await mamie.pont('sim', true).catch(() => {});
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    notes.route.photoArriveeS = sec(debut);
    await photoEcran('arrivee-photo-de-hugo');
    await mamie.toucher('#overlay-close');
    await mamie.page.locator('#overlay').waitFor({ state: 'hidden', timeout: 15_000 });
    await g.attendreBase(async () => (await posts()).pop().seenAt, '« Vu » chez Hugo', 60_000);
    notes.route.vuChezHugoS = sec(debut);
    notes.route.ecranArrivee = await ecran(mamie);
  });

  await etape('Chez Mamie, Tanguy touche « Redire Bonjour » dans l\'admin : « Bonjour » 6 s avec les visages, puis l\'accueil ; l\'admin lit le résultat', async () => {
    const t = await fiche();
    const ref = s.db.collection(`families/${fid}/commands`).doc();
    const debut = Date.now();
    await ref.set({ type: 'bonjour', target: t.id, createdBy: 'admin', createdAt: s.Timestamp.now(), state: 'pending' });
    // Comme l'admin (gestion.js, envoyer) : le marqueur rev de la famille avance, la notification réveille la tablette.
    const revPlus = async () => { const r = (await g.lire(`families/${fid}`)).rev || 0; await s.db.doc(`families/${fid}`).update({ rev: r + 1 }); };
    await revPlus();
    await mamie.pont('changed').catch(() => {});
    await chezMamie(mamie, '.bonjour', 60_000);
    notes.redireBonjour = { afficheS: sec(debut) };
    await mamie.page.waitForTimeout(1500);
    notes.redireBonjour.ecran = (await mamie.page.locator('.bonjour').innerText()).replace(/\s+/g, ' ').trim();
    await photoEcran('redire-bonjour');
    await mamie.page.waitForFunction(() => { const b = document.querySelector('.bonjour'); return !b || !!b.closest('[hidden]'); }, null, { timeout: 20_000 });
    notes.redireBonjour.finiS = sec(debut);
    await chezMamie(mamie, '#view-home .call-btn', 15_000);
    const o = await g.attendreBase(async () => { const d = (await ref.get()).data(); return d.state !== 'pending' ? d : null; }, 'réponse de la tablette', 30_000);
    notes.redireBonjour.reponse = { state: o.state, result: o.result };
    notes.redireBonjour.encoreADire = (await mamie.pont('reglages')).bonjourADire === true;
    // Une demande restée en attente (tablette éteinte) ne s'affiche pas des heures plus tard.
    const vieille = s.db.collection(`families/${fid}/commands`).doc();
    await vieille.set({ type: 'bonjour', target: t.id, createdBy: 'admin', createdAt: s.Timestamp.fromMillis(Date.now() - 3 * 3600_000), state: 'pending' });
    await revPlus();
    await mamie.pont('changed').catch(() => {});
    const v = await g.attendreBase(async () => { const d = (await vieille.get()).data(); return d.state !== 'pending' ? d : null; }, 'réponse à la vieille demande', 30_000);
    notes.redireBonjour.vieille = { state: v.state, result: v.result, bonjourAffiche: await mamie.page.locator('.bonjour').isVisible().catch(() => false) };
    assert.strictEqual(o.state, 'done');
    assert.match(notes.redireBonjour.ecran, /Bonjour|Bienvenue/);
    assert.strictEqual(v.state, 'failed');
  });

  await etape('Branchée chez Mamie : le bandeau part tout de suite, la famille ne lit plus « débranchée »', async () => {
    await mamie.etat({ secteur: true, niveau: 61 });
    const debut = Date.now();
    await mamie.pont('batterie', 61, true, true);
    await mamie.page.evaluate(() => window.Papote && window.Papote.onPower && window.Papote.onPower({ plugged: true })).catch(() => {});
    await mamie.page.locator('.power-banner:not(.net-banner)').waitFor({ state: 'hidden', timeout: 30_000 });
    notes.branchee = { bandeauPartiS: sec(debut) };
    await g.attendreBase(async () => { const b = (await fiche()).battery; return b && b.charging !== false; }, 'la fiche dit « branchée »', 90_000);
    notes.branchee.ficheS = sec(debut);
    await tanguy.page.waitForTimeout(2500);
    notes.branchee.appliTanguy = await activite(tanguy);
    await photoEcran('branchee-chez-mamie');
  });

  await etape('Le chargeur oublié un soir : débranchée à 19 % → « Branchez vite la tablette » tout de suite ; ce que sait la famille', async () => {
    const avant = s.notifications.length;
    await mamie.etat({ secteur: false, niveau: 19 });
    await mamie.pont('batterie', 19, false, false);
    await mamie.page.evaluate(() => window.Papote && window.Papote.onPower && window.Papote.onPower({ plugged: false })).catch(() => {});
    const debut = Date.now();
    await chezMamie(mamie, '.power-banner:not(.net-banner)', 30_000);
    notes.batterieFaible = { s: sec(debut), bandeau: (await mamie.texte('.power-banner:not(.net-banner)')).trim() };
    await photoEcran('batterie-19');
    await g.attendreBase(async () => { const b = (await fiche()).battery; return b && b.charging === false; }, 'fiche « débranchée »', 90_000);
    notes.batterieFaible.fiche = (await fiche()).battery;
    await tanguy.page.waitForTimeout(2500);
    notes.batterieFaible.appliTanguy = await activite(tanguy);
    notes.batterieFaible.notifications = notifsDepuis(avant);
    assert.strictEqual(notes.batterieFaible.bandeau, 'Branchez vite la tablette');
    await mamie.etat({ secteur: true, niveau: 20 });
    await mamie.pont('batterie', 20, true, true);
    await mamie.page.evaluate(() => window.Papote && window.Papote.onPower && window.Papote.onPower({ plugged: true })).catch(() => {});
  });

  // ---------- L'après-midi du 13 : Tanguy invite les vrais proches ----------
  await etape('Tanguy invite trois proches d\'un coup (Gmail, Outlook, Orange) : 3 e-mails ; Maman entre ; peut-elle inviter à son tour ?', async () => {
    const mailsAvant = s.boite.length;
    const invites = {};
    for (const e of ['maman@gmail.com', 'tata@outlook.fr', 'papy@orange.fr']) invites[e] = await inviter(e);
    notes.invitations = { mails: s.boite.slice(mailsAvant).map((m) => ({ a: m.a, sujet: m.sujet })) };
    maman = await banc.telephone('Maman');
    gens.maman = maman;
    await g.inscrire(maman, 'maman@gmail.com', 'Claire', { genre: 'femme', suite: `?${invites['maman@gmail.com'].lien.suite}` });
    await g.attendreVue(maman, 'view-invited');
    await maman.page.click('#invitations button[type=submit]');
    await g.attendreVue(maman, 'view-home', 30_000);
    await g.fermerAccueil(maman);
    await g.attendreBase(async () => (await membres()).find((m) => m.email === 'maman@gmail.com' && m.status === 'active')?.id, 'Maman dans la famille');
    await maman.page.waitForTimeout(1500);
    notes.invitations.accueilMaman = await ecran(maman);
    notes.invitations.mamanPeutInviter = await maman.page.locator('#btn-invite').isVisible().catch(() => false);
    await photoEcran('maman-entree');
    // La liste des invitations chez Tanguy : les deux autres « en attente ».
    await accueil(tanguy);
    await tanguy.page.click('#btn-invite');
    await g.attendreVue(tanguy, 'view-invite');
    await tanguy.page.waitForTimeout(1500);
    notes.invitations.listeTanguy = (await tanguy.page.locator('#view-invite').innerText()).replace(/\s+/g, ' ').trim().slice(0, 500);
    await photoEcran('invitations-tanguy');
    await accueil(tanguy);
    // Sur la tablette : Maman apparaît dans « Appeler ».
    await mamie.pont('changed').catch(() => {});
    await mamie.page.waitForTimeout(8000);
    await mamie.toucher('#view-home .call-btn');
    await mamie.page.waitForTimeout(1500);
    notes.invitations.listeAppelMamie = await ecran(mamie);
    await photoEcran('appeler-avec-maman');
    await remettreAuCalme();
    assert.strictEqual(notes.invitations.mails.filter((m) => /invit/i.test(m.sujet) || /Papote/.test(m.sujet)).length >= 3, true, '3 e-mails d\'invitation');
  });

  await etape('Maman envoie sa première photo, puis appelle en vidéo (carte SIM, 1 barre) ; Mamie décroche', async () => {
    await envoyerPhoto(maman, { texte: 'Coucou Maman', legende: 'Premier essai !' });
    const debut = Date.now();
    await chezMamie(mamie, '#overlay:not([hidden])', 150_000);
    notes.maman = { photoS: sec(debut) };
    await mamie.toucher('#overlay-close');
    await mamie.page.locator('#overlay').waitFor({ state: 'hidden', timeout: 15_000 });
    const d2 = Date.now();
    await appeler(maman);
    await chezMamie(mamie, '#call-ring:not([hidden])', 30_000);
    notes.maman.sonneS = sec(d2);
    notes.maman.nomSonnerie = (await mamie.texte('#ring-name')).trim();
    await doubleAppui(mamie, '#ring-answer');
    await chezMamie(mamie, '#call-view:not([hidden])', 15_000);
    await imageRecue(maman, 'call-remote');
    await imageRecue(mamie, 'call-remote');
    notes.maman.imageS = sec(d2);
    await photoEcran('maman-appel');
    await maman.page.click('#call-hangup');
    await mamie.page.locator('#call-view').waitFor({ state: 'hidden', timeout: 15_000 });
  });

  console.log(`# Notes de la visite :\n${JSON.stringify(notes, null, 2).replace(/^/gm, '#   ')}`);
  assert.deepStrictEqual(constats, [], `${constats.length} étape(s) en échec`);
});
