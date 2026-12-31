// Garder où l'on en était (Tanguy, 04/12 : « c'est important d'enregistrer ») : ce qui est commencé dans l'appli est
// gardé sur le téléphone et revient à l'écran après une fermeture ou un rechargement, sans rien envoyer deux fois, et
// sans rien laisser au compte suivant.
//
// Ce que ces essais prouvent : le comportement de l'appli dans Chromium (Chrome d'Android) et, par la CI, dans le
// WebKit de Playwright. « Appli fermée » est ici un onglet fermé sans prévenir puis rouvert (même téléphone, même
// mémoire). Ce qu'ils ne prouvent pas : qu'un vrai iPhone garde bien cette mémoire quand il tue l'appli.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const envois = async (fid, texte) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.text === texte);

// L'onglet est fermé sans prévenir, puis Papote est rouverte.
async function fermerPuisRouvrir(t) {
  await g.fermerAppli(t);
  await g.ouvrir(t);
}
// Le brouillon a le temps d'être écrit (la légende l'est un tiers de seconde après la frappe).
const laisserEcrire = () => pause(700);

test('Message commencé, appli fermée : à la réouverture on est sur Messages, le texte est là ; envoyé, il ne revient plus', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Je passe te voir dim');
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-messages');
  assert.strictEqual(await julie.page.inputValue('#message-text'), 'Je passe te voir dim', 'le message commencé est revenu');
  await julie.page.fill('#message-text', 'Je passe te voir dimanche');
  await julie.page.click('#btn-message');
  await g.attendreBase(async () => (await envois(fid, 'Je passe te voir dimanche')).length === 1, 'message parti');
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(1500);
  assert.strictEqual(await g.vue(julie), 'view-home', 'plus rien à reprendre : l\'accueil');
  assert.strictEqual(await julie.page.inputValue('#message-text'), '', 'rien ne revient après l\'envoi');
  assert.strictEqual((await envois(fid, 'Je passe te voir dimanche')).length, 1, 'une seule fois');
});

test('Message commencé il y a plus d\'une heure : l\'accueil s\'ouvre, le texte attend dans Messages ; après 24 h il est oublié', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'À tout à l\'heure');
  const vieillir = (heures) => julie.page.evaluate((h) => {
    const b = JSON.parse(localStorage.getItem('papote-message-brouillon'));
    b.le = Date.now() - h * 3600 * 1000;
    localStorage.setItem('papote-message-brouillon', JSON.stringify(b));
  }, heures);
  await vieillir(2);
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(1500);
  assert.strictEqual(await g.vue(julie), 'view-home', 'deux heures après : l\'accueil, pas Messages');
  assert.strictEqual(await julie.page.inputValue('#message-text'), 'À tout à l\'heure', 'le texte attend dans son champ');
  assert.ok(await julie.page.evaluate(() => Date.now() - JSON.parse(localStorage.getItem('papote-message-brouillon')).le > 7000000), 'remis en place, il garde son âge');
  await vieillir(25);
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(1000);
  assert.strictEqual(await julie.page.inputValue('#message-text'), '', 'oublié après 24 h');
  assert.strictEqual(await julie.page.evaluate(() => localStorage.getItem('papote-message-brouillon')), null, 'et retiré du téléphone');
});

async function choisirPhotos(t, legende, combien = 1) {
  await g.ouvrirTuile(t, 'photos');
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
  const photos = [];
  for (let i = 0; i < combien; i++) photos.push(await g.photo({ texte: String.fromCharCode(65 + i), nom: `${i}.jpg` }));
  await t.page.setInputFiles('#in-photo-gallery', photos);
  await g.visible(t, '#btn-send').waitFor();
  await t.page.locator('#previews img').nth(combien - 1).waitFor();
  await t.page.fill('#post-text', legende);
}

test('Deux photos choisies et légende écrite, appli fermée : la feuille revient telle quelle ; « Envoyer » : un seul envoi ; plus rien ensuite', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Le jardin ce matin', 2);
  await laisserEcrire();
  await fermerPuisRouvrir(julie);
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#previews img').count(), 2, 'les deux photos sont revenues');
  assert.strictEqual(await julie.page.inputValue('#post-text'), 'Le jardin ce matin', 'la légende aussi');
  assert.match(await julie.page.locator('#post-text-compte').innerText(), /^18 \/ 60$/, 'le compteur suit la légende reprise');
  assert.ok(await julie.page.locator('#pickers').isHidden(), 'les boutons de choix ne sont pas réaffichés');
  await julie.page.click('#btn-send');
  const [post] = await g.attendreBase(async () => { const l = await envois(fid, 'Le jardin ce matin'); return l.length && l; }, 'envoi parti');
  assert.strictEqual((post.images || post.photos || [post.imageUrl]).length >= 1, true);
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await pause(800);
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(2000);
  assert.ok(await julie.page.locator('#sheet-post').isHidden(), 'envoyé : la feuille ne revient pas');
  assert.strictEqual((await envois(fid, 'Le jardin ce matin')).length, 1, 'un seul envoi');
  assert.strictEqual(await julie.page.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('papote-brouillons');
    r.onsuccess = () => { const q = r.result.transaction('brouillons').objectStore('brouillons').count(); q.onsuccess = () => ok(q.result); };
    r.onerror = () => ok(-1);
  })), 0, 'plus aucune photo gardée sur le téléphone');
});

test('Feuille d\'envoi refermée par le Retour du téléphone : elle ne se rouvre pas seule, mais tout est là en rouvrant « Envoyer une photo » ; « Annuler » et la croix demandent « Ne pas envoyer ces photos ? »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Finalement plus tard', 2);
  await laisserEcrire();
  await julie.page.goBack();
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await pause(500);
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(2000);
  assert.ok(await julie.page.locator('#sheet-post').isHidden(), 'la feuille refermée ne se rouvre pas toute seule');
  await julie.page.click('#photo-nudge');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.locator('#previews img').nth(1).waitFor();
  assert.strictEqual(await julie.page.locator('#previews img').count(), 2, 'les deux photos attendent');
  assert.strictEqual(await julie.page.inputValue('#post-text'), 'Finalement plus tard', 'la légende aussi');
  await julie.page.click('#post-retirer');
  await julie.page.getByText('Ne pas envoyer ces photos ?').waitFor();
  await g.repondre(julie, 'Ne pas envoyer');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await pause(500);
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await julie.page.click('#photo-nudge');
  await julie.page.locator('#pickers').waitFor({ state: 'visible' });
  assert.strictEqual(await julie.page.locator('#previews img').count(), 0, 'retiré : plus rien');
  assert.strictEqual(await julie.page.inputValue('#post-text'), '', 'légende vide');
  assert.strictEqual((await envois(fid, 'Finalement plus tard')).length, 0, 'rien n\'est parti');
});

test('« Envoyer » touché puis appli fermée aussitôt : l\'envoi part seul à la réouverture, la feuille ne revient pas (pas de doublon)', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await choisirPhotos(julie, 'Parti de justesse');
  await laisserEcrire();
  const st = banc.hote('FIREBASE_STORAGE_EMULATOR_HOST');
  const frein = banc.retenue();
  let n = 0;
  await julie.page.route((u) => Number(u.port) === st.p, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    n++;
    return frein.tenir(route);
  });
  await julie.page.click('#btn-send');
  await g.attendreBase(() => n > 0, 'transfert commencé');
  await fermerPuisRouvrir(julie);
  frein.lacher();
  await g.attendreVue(julie, 'view-home');
  await g.attendreBase(async () => (await envois(fid, 'Parti de justesse')).length === 1, 'photo partie après la réouverture', 30_000);
  await pause(2500);
  assert.ok(await julie.page.locator('#sheet-post').isHidden(), 'la feuille ne revient pas : l\'envoi est déjà en route');
  assert.strictEqual((await envois(fid, 'Parti de justesse')).length, 1, 'une seule fois');
  banc.tolerer(julie, /ERR_|Could not reach Cloud Firestore|WebChannelConnection|net::|Failed to load resource|access control checks|Load failed|cancelled|network connection was lost/i);
});

test('Rappel en cours d\'écriture, appli fermée : l\'agenda se rouvre sur la fenêtre remplie ; ajouté une fois ; plus rien ensuite', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.click('#add-reminder');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await julie.page.fill('#rem-title', 'Kiné à 15 h');
  await julie.page.check('input[name="rem-kind"][value="rdv"]');
  await julie.page.selectOption('#rem-repeat', 'weekly');
  await julie.page.check('#rem-days input[value="2"]');
  await julie.page.fill('#rem-time', '15:00');
  await fermerPuisRouvrir(julie);
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.strictEqual(await g.vue(julie), 'view-agenda', 'on est revenu sur l\'agenda');
  assert.strictEqual(await julie.page.inputValue('#rem-title'), 'Kiné à 15 h');
  assert.ok(await julie.page.isChecked('input[name="rem-kind"][value="rdv"]'), 'le type est gardé');
  assert.strictEqual(await julie.page.inputValue('#rem-repeat'), 'weekly');
  assert.ok(await julie.page.isChecked('#rem-days input[value="2"]'), 'le jour coché est gardé');
  assert.ok(await julie.page.locator('#rem-days').isVisible(), 'les jours sont affichés');
  assert.strictEqual(await julie.page.inputValue('#rem-time'), '15:00');
  await julie.page.click('#btn-reminder');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/reminders`)).length === 1, 'rappel ajouté');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(1500);
  assert.strictEqual(await g.vue(julie), 'view-home', 'plus rien à reprendre');
  assert.strictEqual((await g.liste(`families/${fid}/reminders`)).length, 1, 'un seul rappel');
  // Fenêtre refermée par la croix : le « + » suivant repart de zéro.
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.click('#add-reminder');
  assert.strictEqual(await julie.page.inputValue('#rem-title'), '');
  await julie.page.fill('#rem-title', 'Abandonné');
  await julie.page.click('#reminder-close');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await fermerPuisRouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await pause(1500);
  assert.strictEqual(await g.vue(julie), 'view-home', 'fenêtre refermée par la personne : rien ne se rouvre');
});

test('« Vos informations » à moitié remplies, appli fermée : prénom, numéro, genre et date reviennent', async () => {
  const paul = await banc.telephone('Paul');
  await g.seConnecter(paul, 'paul@exemple.fr');
  await g.attendreVue(paul, 'view-moi');
  await paul.page.fill('#moi-prenom', 'Paul');
  await paul.page.click('#form-moi .genre-btn[data-genre="homme"]');
  await g.moiSuite(paul);
  await paul.page.click('#moi-sans');
  await paul.page.fill('#moi-tel', '0611223344');
  await g.moiSuite(paul); // sans famille : pas de code SMS
  await g.moiPage(paul, 'anniv');
  await paul.page.selectOption('#moi-jour', '7');
  await paul.page.selectOption('#moi-mois', '3');
  await pause(300);
  await fermerPuisRouvrir(paul);
  await g.moiPage(paul, 'anniv'); // la page où il en était
  assert.strictEqual(await paul.page.inputValue('#moi-prenom'), 'Paul');
  assert.strictEqual(await paul.page.inputValue('#moi-tel'), '0611223344');
  assert.strictEqual(await paul.page.inputValue('#moi-jour'), '7');
  assert.strictEqual(await paul.page.inputValue('#moi-mois'), '3');
  assert.ok(await paul.page.locator('#form-moi .genre-btn[data-genre="homme"]').evaluate((b) => b.classList.contains('active') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true'), 'le genre est gardé');
});

test('Déconnexion : rien de ce qui était commencé ne reste sur le téléphone pour le compte suivant', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Secret de Julie');
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.click('#add-reminder');
  await julie.page.fill('#rem-title', 'Rendez-vous de Julie');
  // L'appli est fermée, feuille ouverte : les brouillons sont sur le téléphone.
  await fermerPuisRouvrir(julie);
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  assert.ok(await julie.page.evaluate(() => !!localStorage.getItem('papote-agenda-brouillon') && !!localStorage.getItem('papote-message-brouillon')));
  await julie.page.click('#reminder-close');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile [data-action="logout"]');
  await g.repondre(julie, 'Se déconnecter');
  await g.attendreVue(julie, 'view-login');
  const reste = await julie.page.evaluate(() => ({
    message: localStorage.getItem('papote-message-brouillon'), agenda: localStorage.getItem('papote-agenda-brouillon'),
    moi: localStorage.getItem('papote-moi-brouillon'), champ: document.getElementById('message-text').value,
  }));
  assert.deepStrictEqual(reste, { message: null, agenda: null, moi: null, champ: '' }, 'tout est effacé à la déconnexion');
});
