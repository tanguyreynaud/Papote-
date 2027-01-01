// Premier jour du responsable, tablette arrivée (31/12). Depuis le 24/12 la tablette entre dans la famille chez Papote,
// des jours avant d'arriver : « La tablette est arrivée » et ses questions ne s'ouvraient plus pour personne.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
banc.brancher();

/** Commande payée, tablette entrée dans la famille chez Papote il y a quatre jours. */
async function chezPapote(email, proche = 'Mamie Emma') {
  const tab = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email, nom: 'Marie Dupont', carte: true, ...(proche ? { proche } : {}) });
  for (const uid of [tab.tabletUid, tab.callsUid]) await banc.admin.auth().createUser({ uid }).catch(() => {});
  await a.simSurTablette(tab);
  await a.afficherCode(tab);
  await s.appeler('gestionStock', { action: 'modifier', id: tab.fiche, champs: { commande: id } }, a.TANGUY);
  await Promise.all([s.appeler('gestionStock', { action: 'relier', stock: tab.fiche, commande: id }, a.TANGUY), a.entrerChezPapote(tab)]);
  for (const uid of [tab.tabletUid, tab.callsUid]) {
    await s.db.doc(`families/${tab.fid}/members/${uid}`).update({ joinedAt: s.Timestamp.fromMillis(Date.now() - 4 * 86_400_000) });
  }
  return { tab, id };
}
async function entrer(t, email) {
  await g.toucherLeLien(t.page, g.adresseDuLienMail((await g.codesEmail(email))[0]));
  await g.attendreVue(t, 'view-moi', 30_000);
  await g.remplirMoi(t, { prenom: 'Marie' });
  await g.attendreVue(t, 'view-home', 30_000);
}
const cache = (t, oui) => t.page.evaluate((v) => {
  Object.defineProperty(document, 'visibilityState', { get: () => (v ? 'hidden' : 'visible'), configurable: true });
  Object.defineProperty(document, 'hidden', { get: () => v, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, oui);
const intro = (t) => t.page.locator('.intro-back');

test('appli ouverte sur l\'attente : un mot à l\'arrivée, les questions au retour ; sans réseau à la fin : c\'est dit, rien n\'est perdu', async () => {
  const { tab, id } = await chezPapote('marie@exemple.fr');
  const marie = await banc.telephone('Marie');
  await entrer(marie, 'marie@exemple.fr');
  await a.preparerEtEnvoyer(id, tab);
  await marie.page.locator('#attente-tablette').waitFor();
  await a.allumer(tab);
  await marie.page.locator('#toast', { hasText: 'La tablette est arrivée' }).waitFor();
  assert.ok(await marie.page.locator('#attente-tablette').isHidden());
  assert.strictEqual(await intro(marie).count(), 0, 'pas en plein milieu de ce qu\'elle fait');
  await g.revenirSurAppli(marie);
  await intro(marie).waitFor();
  await marie.page.locator('#toast').waitFor({ state: 'hidden', timeout: 1000 }); // il cachait « Commencer »
  await g.introSuivant(marie, 5);
  assert.strictEqual(await intro(marie).getAttribute('data-page'), 'sos');
  await marie.context.setOffline(true);
  await intro(marie).locator('.intro-next').click();
  await intro(marie).locator('.intro-error', { hasText: 'Vérifiez la connexion' }).waitFor({ timeout: 5000 });
  assert.ok(await intro(marie).locator('.intro-next').isEnabled());
  await marie.context.setOffline(false);
  await marie.page.waitForTimeout(500);
  await g.introSuivant(marie);
  assert.strictEqual(await intro(marie).getAttribute('data-page'), 'pret');
  await intro(marie).locator('.intro-prev').click();
  await g.attendreBase(async () => (await g.lire(`families/${tab.fid}`)).reglee === true, 'guide noté sur la famille');
  await g.rechargerAccueil(marie, 30_000);
  await marie.page.waitForTimeout(1500);
  assert.strictEqual(await marie.page.locator('.guide-back, .premier').count(), 0, 'une seule fois');
  banc.tolerer(marie, /ERR_INTERNET_DISCONNECTED|PasDeReseau|pas-de-reseau|Could not reach/);
});

test('tablette installée pendant que le téléphone dort : « La tablette est arrivée » s\'ouvre dès ce retour', async () => {
  const { tab, id } = await chezPapote('zoe@exemple.fr');
  const zoe = await banc.telephone('Zoé');
  await entrer(zoe, 'zoe@exemple.fr');
  await a.preparerEtEnvoyer(id, tab);
  await zoe.page.locator('#attente-tablette').waitFor();
  // Deux minutes ailleurs, tablette toujours en route : l'attente reste, l'accueil entier ne passe pas en un éclair.
  await zoe.page.evaluate(() => {
    window.__attente = new Set();
    const voir = () => { window.__attente.add(!document.getElementById('attente-tablette').hidden); requestAnimationFrame(voir); };
    voir();
    const vraie = Date.now;
    window.__plus = 0;
    Date.now = () => vraie() + window.__plus;
  });
  await cache(zoe, true);
  await zoe.page.evaluate(() => { window.__plus = 120_000; });
  await cache(zoe, false);
  await zoe.page.waitForTimeout(2500);
  assert.deepStrictEqual(await zoe.page.evaluate(() => [...window.__attente]), [true]);
  await zoe.page.evaluate(() => { window.__plus = 0; });
  await zoe.context.setOffline(true);
  await cache(zoe, true);
  await a.allumer(tab);
  await cache(zoe, false);
  await zoe.page.waitForTimeout(1000);
  assert.strictEqual(await intro(zoe).count(), 0);
  await zoe.context.setOffline(false);
  await intro(zoe).waitFor({ timeout: 14_000 });
  banc.tolerer(zoe, /ERR_INTERNET_DISCONNECTED|Could not reach|update time that is in the future/); // heure avancée par l'essai
});

test('appli Android, première connexion, tablette déjà là : les questions attendent la fin de « Configurer votre téléphone »', async () => {
  const { tab, id } = await chezPapote('luc@exemple.fr', null);
  await a.preparerEtEnvoyer(id, tab);
  await a.allumer(tab);
  const luc = await banc.telephone('Luc');
  await entrer(luc, 'luc@exemple.fr');
  await luc.page.fill('#nom-prepare-input', 'Mamie Emma');
  await luc.page.click('#nom-prepare-btn');
  await intro(luc).waitFor();
  await luc.context.addInitScript(() => {
    const u = `${navigator.userAgent} PapoteAndroid/1.2`;
    Object.defineProperty(navigator, 'userAgent', { get: () => u, configurable: true });
    window.PapoteAndroid = { autorisation: () => 'bloque', demander() {}, reglages() {}, contact() {}, limitePhotos() {}, envoi() {}, version: () => '1.2' };
  });
  await luc.page.reload();
  const configurer = luc.page.locator('#configurer');
  await configurer.waitFor({ timeout: 30_000 });
  await luc.page.waitForTimeout(1500);
  await cache(luc, true); // parti dans les réglages du téléphone, puis revenu
  await cache(luc, false);
  await luc.page.waitForTimeout(800);
  assert.strictEqual(await intro(luc).count(), 0, 'rien par-dessus « Configurer votre téléphone »');
  for (let i = 0; i < 6 && await configurer.count(); i++) {
    const fin = await luc.page.locator('#configurer[data-etape="fin"]').count();
    await configurer.locator(fin ? '.configurer-action' : '.configurer-tard').click();
    await luc.page.waitForTimeout(1200);
  }
  await intro(luc).waitFor({ timeout: 5000 });
});

// 3e passe (1er/01) : les questions restées ouvertes pendant que la famille change.
async function questionsOuvertes(email) {
  const t = await banc.telephone('Marie');
  await g.inscrire(t, email, 'Marie');
  const tab = await g.tabletteAllumee({ commande: { email } });
  const fid = await g.entrerFamillePreparee(t, tab, { accueil: false });
  await a.entrerDansLaFamille(tab);
  await t.page.locator('#attente-tablette').waitFor({ state: 'hidden' });
  await g.revenirSurAppli(t);
  await intro(t).waitFor();
  const { id: uid } = (await g.liste(`families/${fid}/members`)).find((m) => m.email === email);
  return { t, fid, uid };
}
const repondre = (t, v) => intro(t).locator(`.intro-page:not([hidden]) [data-reponse="${v}"]`).click();

test('questions ouvertes, notification d\'une autre famille touchée : elles partent, rien n\'est écrit dans l\'autre famille ; retirée de la famille : elles partent aussi', async () => {
  const { t, fid, uid } = await questionsOuvertes('marie3@exemple.fr');
  const jean = await g.familleInstallee(await banc.telephone('Luc'), { email: 'luc3@exemple.fr', prenom: 'Luc', nom: 'Papi Jean' });
  await s.db.doc(`families/${jean.fid}/members/${uid}`).set({ ...await g.lire(`families/${fid}/members/${uid}`), role: 'famille', status: 'active' });
  await s.db.doc(`families/${jean.fid}`).update({ admins: s.FieldValue.arrayUnion(uid) });
  const avant = await g.lire(`families/${jean.fid}`);
  await g.introSuivant(t, 2);
  await repondre(t, 'mal');
  await t.page.evaluate((u) => window.papoteOuvrir(u), `/?famille=${jean.fid}&voir=photos`);
  await g.attendreVue(t, 'view-photos', 30_000);
  assert.strictEqual(await intro(t).count(), 0);
  const apres = await g.lire(`families/${jean.fid}`);
  for (const c of ['options', 'volume', 'volumeSonnerie', 'veille']) assert.deepStrictEqual(apres[c], avant[c], c);
  await t.page.evaluate((u) => window.papoteOuvrir(u), `/?famille=${fid}&voir=photos`);
  await t.page.locator('#family-title', { hasText: 'Mamie Emma' }).waitFor({ state: 'attached', timeout: 30_000 });
  await g.rechargerAccueil(t, 30_000);
  await intro(t).waitFor({ timeout: 10_000 }); // pas répondu : elles reviennent
  await s.db.doc(`families/${fid}/members/${uid}`).delete();
  await t.page.locator('.dialog-back:not(.closing)', { hasText: 'Vous ne faites plus partie' }).waitFor({ timeout: 15_000 });
  assert.strictEqual(await intro(t).count(), 0);
  banc.tolerer(t, /permission|insufficient/i);
});

test('deux responsables en même temps : seules les réponses touchées ici sont écrites ; fermée sur « C\'est prêt ! », les questions ne reviennent pas', async () => {
  const { t, fid } = await questionsOuvertes('marie4@exemple.fr');
  await g.introSuivant(t, 2);
  await repondre(t, 'mal');
  await s.db.doc(`families/${fid}`).update({
    options: { sos: false, lecture: false, jeux: { paires: true, mots: true } }, volume: 75, volumeSonnerie: 75, volumeAppel: 75, veille: { active: true, de: 20, a: 9 }, reglee: true,
  });
  await t.page.waitForTimeout(1000);
  await g.introSuivant(t);
  assert.strictEqual(await intro(t).locator('[data-page="voix"] [aria-checked="true"]').getAttribute('data-reponse'), 'non');
  await g.introSuivant(t, 3);
  const f = await g.lire(`families/${fid}`);
  assert.deepStrictEqual([f.options, f.volume, f.volumeSonnerie, f.veille],
    [{ sos: false, lecture: false, jeux: { paires: true, mots: true } }, 100, 100, { active: true, de: 20, a: 9 }]);
  await g.rechargerAccueil(t, 30_000);
  await t.page.waitForTimeout(1500);
  assert.strictEqual(await t.page.locator('.guide-back, .premier').count(), 0);
});

test('famille en deuil, questions jamais ouvertes : elles ne s\'ouvrent pas', async () => {
  const { t, fid } = await questionsOuvertes('marie5@exemple.fr');
  const { abonnement } = await g.lire(`families/${fid}`);
  await s.db.doc(`families/${fid}`).update({ fin: { etat: 'deces' }, abonnement: { ...abonnement, statut: 'resilie' } });
  await g.rechargerAccueil(t, 30_000);
  await t.page.waitForTimeout(2000);
  assert.strictEqual(await intro(t).count(), 0);
});

// 4e passe (1er/01) : deux choses en même temps au retour sur l'appli.
test('notification touchée le premier jour : elle passe d\'abord, les questions viennent au retour suivant ; déjà commencées, elles finissent avant', async () => {
  const { t } = await questionsOuvertes('marie6@exemple.fr');
  const toucher = (u) => t.page.evaluate((x) => window.papoteOuvrir(x), u);
  await toucher('/?voir=photos');
  await g.attendreVue(t, 'view-photos', 10_000);
  assert.strictEqual(await intro(t).count(), 0);
  await g.retourAccueil(t);
  await g.revenirSurAppli(t);
  await intro(t).waitFor();
  await toucher('/?envoyer=photo');
  await t.page.locator('#sheet-post').waitFor();
  assert.strictEqual(await intro(t).count(), 0);
  await t.page.goBack();
  await t.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await g.revenirSurAppli(t);
  await intro(t).waitFor();
  await g.introSuivant(t, 2);
  await toucher('/?voir=photos');
  await t.page.waitForTimeout(6500); // plus long que les 12 essais d'avant
  assert.strictEqual(await intro(t).getAttribute('data-page'), 'son');
  await g.introSuivant(t, 4);
  await intro(t).locator('.intro-prev').click();
  await g.attendreVue(t, 'view-photos', 5000);
});

test('ouverte sans réponse du serveur, laissée plus d\'une minute : les questions s\'ouvrent à ce retour', async () => {
  const { t } = await questionsOuvertes('marie7@exemple.fr');
  const base = /google\.firestore|Listen\/channel/;
  await t.context.route(base, (r) => r.abort());
  await t.page.reload();
  await g.attendreVue(t, 'view-home', 40_000);
  await t.page.waitForTimeout(1000);
  assert.strictEqual(await intro(t).count(), 0);
  await cache(t, true);
  await t.page.evaluate(() => { const vraie = Date.now; Date.now = () => vraie() + 120_000; });
  await t.context.unroute(base);
  await cache(t, false);
  await intro(t).waitFor({ timeout: 20_000 });
  banc.tolerer(t, /ERR_FAILED|Could not reach|update time that is in the future/);
});

test('décès déclaré par un autre responsable pendant les questions : elles partent', async () => {
  const { t, fid } = await questionsOuvertes('marie8@exemple.fr');
  await g.introSuivant(t, 2);
  const { abonnement } = await g.lire(`families/${fid}`);
  await s.db.doc(`families/${fid}`).update({ fin: { etat: 'deces' }, abonnement: { ...abonnement, statut: 'resilie' } });
  await intro(t).waitFor({ state: 'detached', timeout: 10_000 });
});
