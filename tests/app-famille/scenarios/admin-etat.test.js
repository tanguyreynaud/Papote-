// Carte « État de Papote » de l'accueil de l'admin (04/12, fil « Être prévenu si quelque chose casse ») : lit le champ
// etat de gestionDonnees (functions/surveillance.js). Tout va bien : une phrase. Un souci : sa ligne en premier, point
// rouge, et le reste à un toucher. Il faut des fonctions qui donnent etat (PAPOTE_FONCTIONS=<dossier functions> tant
// que main ne l'a pas) ; sans lui, la carte reste cachée. PAPOTE_CAPTURES=<dossier> : captures téléphone et ordinateur.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CAPTURES = process.env.PAPOTE_CAPTURES || null;

banc.brancher();

async function ouvrirAdmin(nom, { largeur = 1280, hauteur = 900 } = {}) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur, hauteur });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html#accueil`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  await t.page.waitForFunction(() => document.querySelector('#a-faire') && !document.querySelector('#a-faire .fantome-ligne'), null, { timeout: 20_000 });
  return t;
}

// Tuile « Services » du téléphone, touchée dès que sa pastille apparaît. Sous WebKit (iPhone 15, CI), ce premier
// toucher s'est perdu de temps en temps : la page restait sur l'accueil et l'essai attendait 30 s la carte, cachée
// (App famille 52757518497, 30/12). Comme une vraie main, on touche la tuile entière et on retouche une fois si la
// page n'a pas changé.
async function ouvrirServices(t) {
  const tuile = t.page.locator('.tuiles-espaces a[href="#services"]');
  const page = t.page.locator('[data-panneau="services"]');
  await t.page.locator('#te-services').waitFor({ state: 'visible' });
  for (let essai = 0; essai < 2; essai += 1) {
    await tuile.click();
    if (await page.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) return;
  }
  await page.waitFor({ state: 'visible' });
}

async function capture(t, nom) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(400);
  await t.page.screenshot({ path: path.join(CAPTURES, `${nom}.png`), fullPage: false });
}

const battre = () => s.db.doc('interne/surveillance').set({ battements: {
  alertesTablettes: s.Timestamp.fromMillis(Date.now() - 2 * 60e3), tachesHoraires: s.Timestamp.fromMillis(Date.now() - 10 * 60e3),
} }, { merge: true });

// Relevé de Google reçu il y a une heure (coupe-circuit des dépenses, functions/budget.js) : sans lui, la ligne
// « Dépenses Google » est rouge, le réglage de la console n'est pas fait.
const HEURE = 3600e3;
const releve = (plus = {}) => s.db.doc('interne/budget').set({
  periode: new Date().toISOString().slice(0, 7), cout: 12, devise: 'EUR', plafond: 150, familles: 3,
  dernierAvis: Date.now() - HEURE, palier: null, economie: null, relance: null, urgence: null, droit: { ok: true, le: Date.now() }, ...plus,
});

// Crédits SMS et Claude (functions/credits.js) notés et loin d'être finis : sans eux, la carte demande de noter le solde.
const crediter = () => s.db.doc('interne/credits').set({
  sms: { solde: 400, luLe: Date.now(), jours: {} }, claude: { note: 60, noteLe: Date.now(), totalAuNote: 0, finLe: null },
}, { merge: true });

test('admin : « État de Papote » dit « Tout va bien », puis met une sauvegarde ratée en premier, en rouge (un impayé, non)', async () => {
  await battre();
  await releve();
  await crediter();
  const t = await ouvrirAdmin('ordinateur');
  const carte = t.page.locator('#etat-papote');
  await carte.waitFor({ state: 'visible' });
  assert.match(await carte.innerText(), /État de Papote[\s\S]*Tout va bien\./);
  assert.strictEqual(await carte.locator('.etat-ligne').count(), 0, 'rien à lire quand tout va bien');
  await capture(t, 'etat-ok-pc');
  await carte.getByRole('button', { name: /Voir le détail/ }).click();
  assert.ok(await carte.locator('.etat-ligne.ok').count() >= 6);
  await capture(t, 'etat-detail-pc');

  // Une famille en retard de paiement : plus rien de rouge (Tanguy, 08/12 : ça se règle seul). Une sauvegarde ratée :
  // la ligne rouge en premier.
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const tablette = await a.tablettePreparee();
  await a.afficherCode(tablette);
  const fid = await a.installer(julie, tablette, { nom: 'Mamie Rose' });
  await s.db.doc(`families/${fid}`).set({ abonnement: { statut: 'impaye' } }, { merge: true });
  await t.page.reload();
  await carte.waitFor({ state: 'visible' });
  assert.strictEqual(await carte.locator('.etat-ligne.panne').count(), 0, 'un impayé n\'est pas à regarder');
  await s.db.doc('interne/sauvegarde').set({ derniereReussie: s.Timestamp.fromMillis(Date.now() - 2 * 864e5), dernierEchec: s.Timestamp.fromMillis(Date.now() - 3600e3), erreur: 'G: absent' }, { merge: true });
  await t.page.reload();
  await carte.waitFor({ state: 'visible' });
  const premiere = carte.locator('.etat-ligne').first();
  assert.match(await premiere.getAttribute('class'), /panne/);
  assert.match(await premiere.innerText(), /Sauvegarde de la base[\s\S]*Échec le/);
  assert.doesNotMatch(await carte.innerText(), /null|undefined/);
  await capture(t, 'etat-impaye-pc');

  const tel = await ouvrirAdmin('telephone', { largeur: 390, hauteur: 844 });
  // Au téléphone, l'accueil n'a que ses tuiles (Tanguy, 23/12) : le souci se compte sur « Services » et s'y lit.
  assert.strictEqual(await tel.page.locator('#etat-papote').isVisible(), false);
  const tuile = tel.page.locator('#te-services');
  await tuile.waitFor({ state: 'visible' });
  assert.strictEqual(await tuile.innerText(), '1');
  await ouvrirServices(tel);
  const carteTel = tel.page.locator('#etat-papote-tel');
  await carteTel.waitFor({ state: 'visible' });
  assert.match(await carteTel.innerText(), /Sauvegarde de la base[\s\S]*Échec le/);
  await carteTel.scrollIntoViewIfNeeded();
  const boite = await carteTel.boundingBox();
  assert.ok(boite.width <= 390, 'la carte tient dans la largeur du téléphone');
  await capture(tel, 'etat-impaye-tel');
  // WebKit : un rechargement de la page coupe la liaison Firestore en cours, qui l'écrit dans la console (vu 4 fois
  // au lot 14-12c, sans rien de faux à l'écran). Les assertions de la carte, elles, restent.
  for (const x of [t, tel]) banc.tolerer(x, /Could not reach Cloud Firestore backend/);
});

test('admin : « Voir les 50 dernières » lit chaque erreur en clair (prénom, heure, texte) avec un filtre Photos', async () => {
  await battre();
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  const tablette = await a.tablettePreparee();
  await a.afficherCode(tablette);
  await a.installer(julie, tablette, { nom: 'Mamie Rose' });
  const ua = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
  const lot = s.db.batch();
  for (let k = 0; k < 55; k++) {
    lot.set(s.db.collection('incidentsAppels').doc(), {
      uid: julie.uid, cote: 'famille', raison: k === 0 ? 'erreur-appli' : 'reprise', detail: k === 0 ? 'stockage : storage/retry-limit-exceeded essai' : `pertes=${k}`,
      cid: k === 0 ? null : `c${k}`, relais: true, navigateur: ua, le: s.Timestamp.fromMillis(Date.now() - k * 60e3),
    });
  }
  await lot.commit();
  const t = await ouvrirAdmin('ordinateur-erreurs');
  const carte = t.page.locator('#etat-papote');
  await carte.waitFor({ state: 'visible' });
  if (!(await carte.locator('.etat-voir').count())) await carte.getByRole('button', { name: /Voir le détail/ }).click();
  await carte.locator('.etat-voir').click();
  const fenetre = t.page.locator('.dialog-back:not(.closing) .dialog-liste');
  await t.page.locator('.dialog-back:not(.closing) .dialog:not(.attente-papote)').last().waitFor({ state: 'visible' });
  assert.ok(await fenetre.count(), await t.page.locator('.dialog-back:not(.closing) .dialog').last().innerText());
  assert.strictEqual(await fenetre.locator('.incident').count(), 50, 'les 50 dernières seulement');
  const premiere = await fenetre.locator('.incident').first().innerText();
  assert.match(premiere, /Julie[\s\S]*Mamie Rose[\s\S]*Photo ou vidéo : envoi raté[\s\S]*storage\/retry-limit-exceeded[\s\S]*Chrome sur Android/);
  assert.doesNotMatch(await fenetre.innerText(), /undefined|null|NaN/);
  await fenetre.getByRole('button', { name: /Photos/ }).click();
  assert.strictEqual(await fenetre.locator('.incident').count(), 1);
  await capture(t, 'erreurs-pc');
  await fenetre.locator('.dialog-buttons button', { hasText: 'Fermer' }).click();
  await fenetre.waitFor({ state: 'detached' });
});

test('admin : « Dépenses Google » au plafond, « Relancer » sort du mode économie ; au double, « J\'ai vu, ne coupe pas » arrête le compte à rebours', async (ctx) => {
  if (!fs.existsSync(path.join(process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions'), 'economie.js'))) {
    ctx.skip('fonctions sans le coupe-circuit à paliers');
    return;
  }
  await battre();
  await releve({ cout: 152, palier: 'economie', economie: { depuis: Date.now() - 2 * HEURE, cout: 152 } });
  const t = await ouvrirAdmin('telephone', { largeur: 390, hauteur: 844 });
  // Au téléphone, l'état se lit dans « Services ».
  await ouvrirServices(t);
  const ligne = t.page.locator('#etat-papote-tel .etat-ligne', { hasText: 'Dépenses Google' });
  await ligne.waitFor({ state: 'visible' });
  assert.match(await ligne.innerText(), /Mode économie depuis le[\s\S]*152 € ce mois-ci sur 150 €[\s\S]*Les appels, le SOS, les photos/);
  await capture(t, 'depenses-economie');
  await ligne.getByRole('button', { name: 'Relancer (prochain arrêt à 225 €)' }).click();
  await t.page.waitForFunction(() => !/Mode économie depuis/.test(document.querySelector('#etat-papote-tel').innerText), null, { timeout: 20_000 });
  assert.strictEqual((await s.db.doc('interne/budget').get()).get('economie'), null);

  await releve({ cout: 301, palier: 'urgence', economie: { depuis: Date.now() - 9 * HEURE, cout: 152 }, urgence: { depuis: Date.now() - HEURE, vu: null, rappelJour: null, coupeeLe: null } });
  await t.page.reload();
  // Au rechargement, les dernières données connues s'affichent d'abord, puis les nouvelles en silence (29/12).
  await t.page.locator('#etat-papote-tel .etat-ligne', { hasText: 'le double du plafond' }).waitFor({ state: 'visible', timeout: 20_000 });
  assert.match(await ligne.innerText(), /le double du plafond\. Sans réponse de votre part, tout sera coupé le/);
  await capture(t, 'depenses-urgence');
  await ligne.getByRole('button', { name: 'J\'ai vu, ne coupe pas' }).click();
  await ligne.getByText('Rien ne sera coupé tout seul ce mois-ci').waitFor({ state: 'visible' });
  assert.ok((await s.db.doc('interne/budget').get()).get('urgence').vu);
  assert.deepStrictEqual(t.erreurs || [], []);
});
