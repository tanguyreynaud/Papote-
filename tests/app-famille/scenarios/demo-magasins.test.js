// Compte de démonstration d'Apple et de Google Play (30/12) : ouvert d'un clic dans l'admin, puis l'examinateur entre avec
// l'adresse et le code reçus, sans e-mail ni SMS ni tablette. La tablette simulée (web/js/tablette-demo.js) voit ses photos,
// décroche ses appels et répond à Dépanner. Une vraie famille ne charge rien de tout cela.
// Il faut les fonctions du même lot (compte-demo.js) : PAPOTE_FONCTIONS=<dossier functions>. PAPOTE_CAPTURES=<dossier>.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: attendre } = require('node:timers/promises'); // le banc accélère setTimeout
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CAPTURES = process.env.PAPOTE_CAPTURES || null;
const ABSENTES = fs.existsSync(path.join(process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions'), 'compte-demo.js'))
  ? false : 'fonctions sans compte-demo.js (à publier avant l\'appli)';

banc.brancher();

async function capture(t, nom) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(700);
  await t.page.screenshot({ path: path.join(CAPTURES, `${nom}.png`) });
}

async function admin(largeur = 1280) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone('ordinateur', { largeur, hauteur: 900 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html#outils/personnes`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}

async function entrer(t, email, code) {
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-login');
  await t.page.fill('#login-email', email);
  await t.page.click('#btn-email');
  await g.attendreVue(t, 'view-code');
  await t.page.fill('#login-code', code);
  if (await t.page.locator('#view-code').isVisible()) await t.page.click('#btn-code').catch(() => {});
}

test('Examinateur : ouvert dans l\'admin, connexion sans e-mail, photo vue, appel vidéo, Dépanner, Wi-Fi', { skip: ABSENTES }, async () => {
  const tanguy = await admin();
  const carte = tanguy.page.locator('#carte-demo');
  await carte.locator('#demo-etat', { hasText: 'Fermée.' }).waitFor();
  await carte.locator('button', { hasText: 'Ouvrir' }).click();
  const fen = tanguy.page.locator('.dialog', { hasText: 'La démonstration est ouverte' });
  await fen.waitFor({ timeout: 30_000 });
  const [email, code] = await fen.locator('.demo-ligne strong').allInnerTexts();
  assert.match(email, /^examen\.[a-z2-9]{10}@mapapote\.fr$/);
  assert.match(code, /^\d{6}$/);
  await capture(tanguy, 'admin-ouverte');
  await fen.locator('button', { hasText: 'C\'est noté' }).click();
  await fen.waitFor({ state: 'detached' });
  await carte.locator('#demo-etat', { hasText: 'Aucune visite' }).waitFor();
  assert.ok(!(await tanguy.page.locator('body').innerText()).includes(code), 'le code ne reste pas à l\'écran');
  await carte.scrollIntoViewIfNeeded();
  await capture(tanguy, 'admin-carte');
  await s.calme();

  // Lui : pas d'e-mail, pas de SMS, pas de « Vos informations ».
  const t = await banc.telephone('Examinateur');
  await t.page.addInitScript(() => {
    const V = window.RTCPeerConnection;
    window.__liaisons = [];
    window.RTCPeerConnection = class extends V { constructor(...x) { super(...x); window.__liaisons.push(this); } };
  });
  await entrer(t, email, code);
  await g.attendreVue(t, 'view-home', 30_000);
  await t.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 20_000 });
  await capture(t, 'app-arrivee');
  await g.fermerAccueil(t);
  await capture(t, 'app-accueil');
  assert.ok(banc.appels.some((x) => x.nom === 'tabletteDemo'), 'tablette simulée demandée');

  // Une photo : vue quelques secondes après, avec un cœur.
  await g.ouvrirTuile(t, 'photos');
  await t.page.locator('#photos li.shot').nth(2).waitFor();
  await capture(t, 'app-photos');
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await t.page.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Essai' }));
  await g.visible(t, '#btn-send').waitFor();
  await t.page.fill('#post-text', 'Essai');
  await t.page.click('#btn-send');
  const neuve = t.page.locator('#photos li.shot', { hasText: 'Essai' });
  await neuve.locator('.read-badge', { hasText: 'Vu ✓' }).waitFor({ timeout: 25_000 });
  await neuve.locator('.shot-reac').waitFor();
  await g.retourAccueil(t);

  // Un appel vidéo : ça sonne, la tablette décroche, l'image arrive. Raccroché, tout s'arrête.
  await t.page.evaluate(() => {
    window.__mots = [];
    const e = document.getElementById('call-status');
    new MutationObserver(() => window.__mots.push(e.hidden ? '' : e.textContent)).observe(e, { childList: true, attributes: true });
  });
  await t.page.click('#tile-call');
  await g.repondre(t, 'Appeler');
  await t.page.waitForFunction(() => { const v = document.getElementById('call-remote'); return v && v.videoWidth > 0 && v.currentTime > 1; }, null, { timeout: 30_000 });
  // Décroché, image pas encore là : l'écran le dit ; la phrase part avec l'image.
  assert.ok((await t.page.evaluate(() => window.__mots)).includes('L\'image arrive…'), 'attente de l\'image dite');
  await t.page.waitForFunction(() => !/L'image arrive/.test(document.getElementById('call-status').innerText), null, { timeout: 2_000 }); // phrase partie avec l'image
  await g.voitEtEntend(t, { idVideo: 'call-remote', idSon: 'call-remote' }).catch((e) => { if (!/le son reçu/.test(e.message)) throw e; }); // la tablette simulée est muette
  await t.page.waitForTimeout(3_000);
  await capture(t, 'app-appel');
  // Une seule image encodée, celle de la tablette simulée : deux dans la même page faisaient planter le WebKit des essais (31/12).
  const encodees = await t.page.evaluate(async () => {
    const n = [];
    for (const pc of window.__liaisons) (await pc.getStats()).forEach((x) => { if (x.type === 'outbound-rtp' && x.kind === 'video' && x.framesEncoded) n.push(x.framesEncoded); });
    return n;
  });
  assert.strictEqual(encodees.length, 1, `une seule image encodée (${encodees})`);
  const [appel] = await g.liste('families/demo-magasins/calls');
  assert.strictEqual(appel.state, 'accepted');
  assert.ok(appel.sonneA, 'la tablette a dit « je sonne »');
  await t.page.locator('#call').click({ position: { x: 195, y: 200 } }).catch(() => {});
  await t.page.click('#call-hangup');
  await t.page.locator('#call').waitFor({ state: 'hidden', timeout: 20_000 });
  await g.attendreBase(async () => (await g.liste('families/demo-magasins/calls'))[0].state === 'ended', 'appel fini');

  // Les dernières écritures de l'appel parties : une page rechargée au même instant casse parfois le processus réseau du WebKit
  // des essais (« internal error », 2 fois sur 18, WEBKIT.md).
  await s.calme();
  await t.page.waitForTimeout(2_000);

  // Appel parti avant que la tablette simulée soit prête (appli Android : la page d'appel s'ouvre en appelant) : elle décroche
  // quand même. Un vieil appel jamais raccroché ne bloque pas.
  await s.db.doc('families/demo-magasins/calls/oublie').set({ callerUid: 'demo-magasins-examinateur', callerName: 'Julie', state: 'accepted', offer: null, answer: null, endedAt: null, createdAt: s.Timestamp.fromMillis(Date.now() - 20e3) });
  await t.page.evaluate(() => localStorage.setItem('papote.demo.appel', 'oublie')); // l'appli avait été tuée en plein appel
  await t.context.route('**/tabletteDemo', async (r) => { await new Promise((ok) => setTimeout(ok, 4_000)); await r.continue(); });
  await t.page.reload();
  await g.attendreVue(t, 'view-home', 30_000);
  await g.attendreBase(async () => (await g.lire('families/demo-magasins/calls/oublie')).state === 'ended', 'vieil appel raccroché');
  await t.page.reload();
  await t.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 20_000 });
  await t.page.click('#tile-call');
  await g.repondre(t, 'Appeler');
  await t.page.waitForFunction(() => { const v = document.getElementById('call-remote'); return v && v.videoWidth > 0 && v.currentTime > 1; }, null, { timeout: 30_000 });
  await capture(t, 'app-appel-2');
  await t.page.locator('#call').click({ position: { x: 195, y: 200 } }).catch(() => {});
  await t.page.click('#call-hangup');
  await t.page.locator('#call').waitFor({ state: 'hidden', timeout: 20_000 });

  // Dépanner : état, écran, redémarrage ; Wi-Fi.
  await g.ouvrirTuile(t, 'settings');
  await t.page.click('#remote-card summary');
  await t.page.click('[data-cmd="status"]');
  await t.page.locator('.dialog', { hasText: 'La tablette va bien' }).waitFor();
  await capture(t, 'app-etat');
  await g.repondre(t, 'OK');
  await t.page.click('#btn-ecran');
  await t.page.locator('.dialog-ecran-tablette img').waitFor();
  await capture(t, 'app-ecran');
  await g.repondre(t, 'OK');
  await t.page.click('#wifi-modify');
  await t.page.locator('#sheet-wifi .wifi-choice', { hasText: 'Salon' }).click({ timeout: 20_000 });
  await t.page.locator('#sheet-wifi input.mdp-wifi:visible').fill('un mot de passe');
  await t.page.locator('#sheet-wifi button[type=submit]:visible').click();
  await g.attendreBase(async () => (await g.lire('families/demo-magasins/members/demo-magasins-tablette')).wifi.ssid === 'Salon', 'Wi-Fi changé');
  // La liste montre le nouveau réseau, et lui seul, « Connectée ».
  await t.page.locator('#sheet-wifi #wifi-list li').first().filter({ hasText: 'Salon' }).filter({ hasText: 'Connectée' }).waitFor();
  const reseaux = await t.page.locator('#sheet-wifi #wifi-list .wifi-state').allInnerTexts();
  assert.strictEqual(reseaux.filter((x) => /Connectée/.test(x)).length, 1, 'un seul réseau « Connectée »');
  await capture(t, 'app-wifi');

  await t.page.keyboard.press('Escape');
  await g.fermerAppli(t); // rouverte, pas rechargée : un rechargement rend la page où l'on était
  await g.ouvrir(t);
  await g.attendreVue(t, 'view-home', 30_000);

  // Son numéro : aucun SMS, dit sans le « [400] » technique du SDK.
  await g.ouvrirProfil(t);
  await t.page.locator('#view-profile .rg-ligne', { hasText: 'Mon numéro' }).locator('button').first().click().catch(() => t.page.locator('#view-profile .setting-modify').nth(1).click());
  await t.page.locator('.dialog input[type=tel]').fill('0612345678');
  await t.page.locator('.dialog button', { hasText: 'Enregistrer' }).click();
  const refusSms = t.page.locator('.dialog', { hasText: 'aucun SMS ne part' });
  await refusSms.waitFor();
  assert.ok(!/\[\d+\]/.test(await refusSms.innerText()), 'pas de statut technique');
  await capture(t, 'app-numero');
  await t.page.locator('.dialog button', { hasText: 'Annuler' }).click();
  await refusSms.waitFor({ state: 'detached' });

  // « Supprimer mon compte » (Apple l'essaie jusqu'au bout) : vraiment supprimé, sans « nommez d'abord un responsable » ;
  // le même code le refait à la connexion suivante.
  // Un autre examinateur, avec le même compte, est connecté pendant ce temps (4e passe, 31/12).
  const collegue = await banc.telephone('Autre examinateur');
  await entrer(collegue, email, code);
  await g.attendreVue(collegue, 'view-home', 30_000);
  await t.page.click('#btn-donnees');
  assert.strictEqual(await t.page.locator('#view-donnees a', { hasText: 'Confidentialité' }).getAttribute('href'), 'https://mapapote.fr/confidentialite.html');
  assert.ok(!(await t.page.locator('#btn-supprimer-compte').evaluate((b) => b.classList.contains('grise-explique'))), 'pas grisé');
  await t.page.click('#btn-supprimer-compte');
  await t.page.locator('.dialog button', { hasText: 'Supprimer' }).last().waitFor();
  await capture(t, 'app-supprimer');
  // Réponse lente : la fiche part avant la réponse. Pas de « Vous ne faites plus partie de la famille » par-dessus.
  await t.context.route('**/supprimerMonCompte', async (r) => { const rep = await r.fetch(); await attendre(4_000); await r.fulfill({ response: rep }); });
  await t.page.evaluate(() => {
    window.__retire = false;
    setInterval(() => { if (/ne faites plus partie|sur un autre téléphone/.test(document.body.innerText)) window.__retire = true; }, 50);
  });
  await t.page.locator('.dialog button', { hasText: 'Supprimer' }).last().click();
  await t.page.locator('.dialog', { hasText: 'Votre compte est supprimé' }).waitFor({ timeout: 40_000 });
  assert.strictEqual(await t.page.evaluate(() => window.__retire), false, 'pas de « Vous ne faites plus partie de la famille »');
  await t.context.unroute('**/supprimerMonCompte');
  await capture(t, 'app-supprimer-fait');
  await assert.rejects(banc.admin.auth().getUser('demo-magasins-examinateur'), /no user record/i);
  assert.strictEqual((await s.db.doc('families/demo-magasins/members/demo-magasins-examinateur').get()).exists, false);
  // L'autre est prévenu, en anglais aussi, et repasse par la connexion au lieu de rester devant « Votre prénom ».
  const prevenu = collegue.page.locator('.dialog', { hasText: 'Demo account deleted on another device' });
  await prevenu.waitFor({ timeout: 30_000 });
  await capture(collegue, 'app-supprime-ailleurs');
  await prevenu.locator('button', { hasText: 'OK' }).click();
  await g.attendreVue(collegue, 'view-login', 30_000);
  await collegue.page.goto('about:blank');
  const retour = await banc.telephone('Examinateur revenu');
  await s.db.doc('families/demo-magasins/members/demo-magasins-tablette').update({ lastOnline: s.Timestamp.fromMillis(Date.now() - 30 * 3600e3) }); // personne depuis la veille
  // Un autre examinateur en plein appel : chaque page joue sa tablette, celle-ci reste libre.
  await s.db.doc('families/demo-magasins/calls/un-autre').set({ callerUid: 'demo-magasins-examinateur', callerName: 'Julie', state: 'accepted', offer: null, answer: null, endedAt: null, createdAt: s.Timestamp.now() });
  await retour.context.route('**/tabletteDemo', async (r) => { await new Promise((ok) => setTimeout(ok, 5_000)); await r.continue(); });
  await entrer(retour, email, code);
  await g.attendreVue(retour, 'view-home', 30_000);
  for (let i = 0; i < 12; i++) {
    assert.ok(!/ne répond plus|hors ligne/i.test(await retour.page.locator('body').innerText()), 'jamais « ne répond plus » à l\'ouverture');
    await retour.page.waitForTimeout(400);
  }
  await g.fermerAccueil(retour);
  await retour.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor({ timeout: 20_000 });
  await capture(retour, 'app-revenu');
  await retour.page.click('#tile-call');
  await g.repondre(retour, 'Appeler');
  await retour.page.waitForFunction(() => { const v = document.getElementById('call-remote'); return v && v.videoWidth > 0 && v.currentTime > 1; }, null, { timeout: 30_000 });
  await retour.page.locator('#call').click({ position: { x: 195, y: 200 } }).catch(() => {});
  await retour.page.click('#call-hangup');
  await retour.page.locator('#call').waitFor({ state: 'hidden', timeout: 20_000 });
  await retour.page.goto('about:blank');

  // Les étapes numérotées vont à la ligne au lieu de sortir de la fenêtre (toutes les familles).
  await g.fermerAppli(t); // rouverte, pas rechargée : un rechargement rend la page où l'on était
  await entrer(t, email, code);
  await g.attendreVue(t, 'view-home', 30_000);
  await t.page.click('#nav-aide');
  await t.page.click('[data-gros-pb="allume"]');
  const etapes = t.page.locator('.dialog .dialog-etapes');
  await etapes.waitFor();
  assert.ok(await etapes.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'étapes dans la fenêtre');
  await capture(t, 'app-etapes');

  // La famille inventée n'est pas dans la liste des clients de l'admin.
  const autre = await admin();
  await autre.page.goto(`${banc.origine}/admin.html#clients/familles`);
  await autre.page.locator('main').waitFor();
  await autre.page.waitForTimeout(2_500);
  assert.ok(!(await autre.page.locator('main').innerText()).includes('Mamie Jeanne'));

  // Fermer dans l'admin : tout s'efface (son appli quittée avant).
  await t.page.goto('about:blank');
  await carte.locator('button', { hasText: 'Fermer' }).click();
  await tanguy.page.locator('.dialog button', { hasText: 'Fermer la démonstration' }).click();
  await carte.locator('#demo-etat', { hasText: 'Fermée.' }).waitFor({ timeout: 30_000 });
  assert.strictEqual((await s.db.doc('families/demo-magasins').get()).exists, false);

  // Fermée : la connexion le dit, au lieu de « Regardez vos e-mails ».
  const tard = await banc.telephone('Examinateur en retard');
  await g.ouvrir(tard);
  await g.attendreVue(tard, 'view-login');
  await tard.page.fill('#login-email', email);
  await tard.page.click('#btn-email');
  await tard.page.getByText('Cette démonstration est fermée').first().waitFor();
  await capture(tard, 'app-fermee');
  banc.tolerer(tard, /./);
});

test('Une vraie famille ne charge pas la tablette simulée', async () => {
  const julie = await banc.telephone('Julie');
  const demandes = [];
  julie.page.on('request', (r) => demandes.push(r.url()));
  await g.familleInstallee(julie, { email: 'julie.vraie@exemple.fr', prenom: 'Julie' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(2_000);
  assert.ok(!demandes.some((u) => /tablette-demo|\/demo\//.test(u)), 'rien de la démonstration n\'est chargé');
  assert.ok(!banc.appels.some((x) => x.nom === 'tabletteDemo' && x.uid !== 'demo-magasins-examinateur'));
});
