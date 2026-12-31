// Le réseau tout au long d'un parcours (nuit du 02/12, Tanguy : « avec 4G, sans 4G, avec 4G + wifi, tout ! ») :
// une 4G lente du premier lien jusqu'à la première photo, le téléphone qui passe du wifi à la 4G en plein envoi
// (tout tombe quelques secondes alors qu'il se croit en ligne), le réseau perdu à chaque étape de la première
// connexion, et la page rechargée en plein milieu. Jamais d'écran figé, rien d'envoyé deux fois, rien de perdu.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const RESEAU = /ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|ERR_FAILED|net::|Could not reach Cloud Firestore|WebChannelConnection|Storage indisponible|liaison|Failed to fetch|Load failed|network|storage\/retry-limit|storage\/unknown|auth\/network-request-failed|client is offline|connexion réseau|access control checks/i;
const SERVEURS = /identitytoolkit|securetoken|google\.firestore\.v1|\/v0\/b\/|\/demo-papote\//;

/** 4G lente : chaque requête vers les serveurs (connexion, base, photos, fonctions) attend `ms` de plus. */
async function lent(t, ms) {
  const c = { n: 0 };
  await t.context.route(SERVEURS, async (route) => {
    c.n++;
    await new Promise((ok) => setTimeout(ok, ms));
    return route.fallback();
  });
  return c;
}

/** Bascule wifi ↔ 4G : pendant `ms`, toute requête vers les serveurs tombe (connexion coupée), sans que le
 *  téléphone se dise hors ligne (pas d'événement « offline » : c'est ce qui la distingue du mode avion). */
async function bascule(t) {
  const c = { jusqu: 0, tombees: 0 };
  await t.context.route(SERVEURS, (route) => {
    if (Date.now() < c.jusqu) { c.tombees++; return route.abort('connectionreset'); }
    return route.fallback();
  });
  c.maintenant = (ms) => { c.jusqu = Date.now() + ms; };
  return c;
}

const postsDe = async (fid, texte) => (await g.liste(`families/${fid}/posts`)).filter((p) => p.text === texte);

async function choisirPhotos(t, n, texte) {
  await g.ouvrirTuile(t, 'photos');
  await t.page.click('.fab[data-add="photo"]');
  await t.page.locator('#sheet-post').waitFor({ state: 'visible' });
  const fichiers = [];
  for (let i = 0; i < n; i++) fichiers.push(await g.photo({ texte: `${texte[0]}${i + 1}`, nom: `p${i + 1}.jpg` }));
  await t.page.setInputFiles('#in-photo-gallery', fichiers);
  await g.visible(t, '#btn-send').waitFor();
  await t.page.fill('#post-text', texte);
}

test('4G lente (1 s par requête) de bout en bout : un proche invité se connecte, donne ses informations et envoie sa première photo', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const paul = await banc.telephone('Paul');
  const c = await lent(paul, 1000);
  const debut = Date.now();
  await g.rejoindre(julie, fid, paul, { email: 'paul@exemple.fr', prenom: 'Paul' });
  console.log(`4G lente : de l'e-mail à l'accueil en ${Math.round((Date.now() - debut) / 1000)} s (${c.n} requêtes ralenties)`);
  await choisirPhotos(paul, 2, 'Lente');
  await paul.page.click('#btn-send');
  await g.attendreRetourVisible(paul, '#btn-send');
  await paul.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  const posts = await g.attendreBase(async () => { const l = await postsDe(fid, 'Lente'); return l.length && l; }, 'photos parties', 60_000);
  assert.strictEqual(posts.length, 1, 'un seul envoi');
  assert.strictEqual(posts[0].photos.length, 2, 'les deux photos');
  // Rien ne reste « en attente » à l'écran une fois parti.
  await paul.page.waitForFunction(() => ![...document.querySelectorAll('.outbox')].some((e) => !e.hidden && e.offsetParent && /en attente/.test(e.textContent)), null, { timeout: 30_000 });
  banc.tolerer(paul, RESEAU);
});

test('Bascule wifi → 4G en plein envoi (tout tombe 4 s, le téléphone se croit en ligne) : 3 photos puis un message partent, une seule fois', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const b = await bascule(julie);
  await choisirPhotos(julie, 3, 'Bascule');
  b.maintenant(4000);
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 60_000 });
  const posts = await g.attendreBase(async () => { const l = await postsDe(fid, 'Bascule'); return l.length && l; }, 'photos parties après la bascule', 90_000);
  assert.ok(b.tombees > 0, 'des requêtes sont bien tombées pendant la bascule');
  assert.strictEqual(posts.length, 1, 'un seul envoi');
  assert.strictEqual(posts[0].photos.length, 3, 'les trois photos');
  await g.retourAccueil(julie);
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.fill('#message-text', 'Pendant la bascule');
  const avant = b.tombees;
  b.maintenant(4000);
  await julie.page.click('#btn-message');
  const messages = await g.attendreBase(async () => { const l = await postsDe(fid, 'Pendant la bascule'); return l.length && l; }, 'message parti après la bascule', 60_000);
  assert.strictEqual(messages.length, 1, 'un seul message');
  console.log(`bascule : ${avant} puis ${b.tombees - avant} requêtes tombées`);
  await julie.page.waitForTimeout(3000);
  assert.strictEqual((await postsDe(fid, 'Pendant la bascule')).length, 1, 'toujours un seul message après coup');
  assert.strictEqual((await postsDe(fid, 'Bascule')).length, 1, 'toujours un seul envoi de photos après coup');
  banc.tolerer(julie, RESEAU);
});

test('Sans réseau à chaque étape de la première connexion : un mot clair à chaque fois, et tout reprend au retour du réseau', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const paul = await banc.telephone('Paul');
  const p = paul.page;
  await g.ouvrir(paul, `?code=${code}`);
  await g.attendreVue(paul, 'view-login');
  // 1. « Recevoir le lien » sans réseau.
  await g.reseau(paul, true);
  await p.fill('#login-email', 'paul@exemple.fr');
  await p.click('#btn-email');
  await p.locator('#view-login', { hasText: 'L\'e-mail n\'est pas parti. Vérifiez la connexion internet' }).waitFor({ timeout: 15_000 });
  assert.ok(await p.locator('#btn-email').isVisible() && await p.locator('#btn-email').isEnabled(), 'le bouton est de nouveau prêt');
  await g.reseau(paul, false);
  // 2. Au retour, la suite normale.
  await g.seConnecter(paul, 'paul@exemple.fr');
  await g.attendreVue(paul, 'view-moi');
  // 3. « Vos informations » validées sans réseau : rien ne bloque (tout est gardé sur le téléphone).
  await p.waitForTimeout(1500);
  await g.reseau(paul, true);
  // Le SMS du code ne peut pas partir sans réseau (« Confirmez votre numéro », 17/12) : « Je le ferai plus tard ».
  await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme', code: 'plus-tard' });
  await g.attendreVue(paul, 'view-join');
  // 4. « Rejoindre » sans réseau.
  await p.click('#form-join button[type=submit]');
  // Le code est bon : jamais « Code inconnu », et le champ du code reste caché.
  await p.locator('#join-error', { hasText: 'Vérifiez la connexion internet' }).waitFor({ timeout: 15_000 });
  assert.doesNotMatch(await p.locator('#view-join').innerText(), /Code inconnu|pas reconnu/, 'sans réseau, le code n\'est pas dit inconnu');
  assert.ok(await p.locator('#join-code-wrap').isHidden(), 'le champ du code reste caché');
  assert.ok(await p.locator('#form-join button[type=submit]').isEnabled(), '« Rejoindre » est de nouveau prêt');
  await g.reseau(paul, false);
  await p.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
  banc.tolerer(paul, RESEAU);
  banc.tolerer(paul, /FirebaseError: internal/);
  banc.tolerer(julie, RESEAU);
});

test('Page rechargée en plein parcours (iPhone qui recharge l\'onglet au retour) : on retrouve sa place, rien de figé', async () => {
  // Le témoin de « Envoyer une photo » relève, à raison, l'appli rechargée avec la feuille d'envoi ouverte.
  banc.prevoirIncidents(/appli rechargée, feuille d'envoi ouverte/);
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const { code } = await g.lire(`families/${fid}`);
  const paul = await banc.telephone('Paul');
  const p = paul.page;
  await g.seConnecter(paul, 'paul@exemple.fr', `?code=${code}`);
  await g.attendreVue(paul, 'view-moi');
  await p.fill('#moi-prenom', 'Paul');
  await p.click('#form-moi .genre-btn[data-genre="homme"]');
  await g.moiSuite(paul);
  await p.click('#moi-sans');
  await p.fill('#moi-tel', '0611223344');
  await p.reload();
  await g.moiPage(paul, 'tel'); // la page où il en était
  // Ce qui était tapé est toujours là (un iPhone recharge la page au retour de l'appareil photo).
  assert.strictEqual(await p.inputValue('#moi-prenom'), 'Paul', 'le prénom tapé est gardé');
  assert.strictEqual(await p.inputValue('#moi-tel'), '0611223344', 'le numéro tapé est gardé');
  assert.strictEqual(await p.locator('#form-moi .genre-btn[data-genre="homme"]').getAttribute('aria-checked'), 'true', '« Je suis » est gardé');
  await p.click('#moi-retour');
  await p.click('#moi-retour');
  await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme' });
  await g.attendreVue(paul, 'view-join');
  await p.reload();
  await g.attendreVue(paul, 'view-join');
  await p.click('#form-join button[type=submit]');
  await g.attendreVue(paul, 'view-pending');
  await p.reload();
  await g.attendreVue(paul, 'view-pending');
  await g.ouvrirCarte(julie, '#badges-liste > .join-card:has-text("Paul")');
  await g.repondre(julie, 'Accepter', { fait: 'a rejoint la famille' });
  await g.attendreVue(paul, 'view-home');
  await g.fermerAccueil(paul);
  await choisirPhotos(paul, 1, 'Rechargée');
  await p.waitForTimeout(700); // la légende est gardée un tiers de seconde après la frappe
  await p.reload();
  // La feuille commencée revient telle quelle (« Garder où l'on en était », Tanguy 04/12 : progression.test.js), et
  // rien n'est parti tout seul. Avant, l'accueil revenait sans elle.
  await g.attendreVue(paul, 'view-home');
  await p.locator('#sheet-post').waitFor({ state: 'visible', timeout: 5_000 });
  assert.strictEqual(await p.locator('#previews img').count(), 1, 'la photo choisie est revenue');
  assert.strictEqual(await p.inputValue('#post-text'), 'Rechargée', 'la légende aussi');
  await p.waitForTimeout(1500);
  assert.strictEqual((await postsDe(fid, 'Rechargée')).length, 0, 'rien n\'est parti tout seul');
  // Rien de figé : la croix referme la feuille, sans voile resté ouvert, l'accueil se touche.
  await p.click('#post-close');
  await g.repondre(paul, 'Ne pas envoyer');
  await p.locator('#sheet-post').waitFor({ state: 'hidden' });
  await p.locator('.tile[data-page="messages"], .nav-item[data-page="photos"]').first().click({ trial: true, timeout: 5000 });
  assert.strictEqual((await postsDe(fid, 'Rechargée')).length, 0, 'rien n\'est parti tout seul');
  banc.tolerer(paul, RESEAU);
});

test('iPhone, 4G lente : « Enregistrer » une photo longue à arriver demande un toucher de plus, jamais « a échoué »', async (t) => {
  if (!banc.WEBKIT) { t.skip('feuille de partage de l\'iPhone : seulement sous WebKit'); return; }
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  // La feuille de partage de l'iPhone, comme Safari : refusée si le toucher date de plus de quelques secondes.
  await julie.page.evaluate(() => {
    window.__partages = [];
    let dernierToucher = 0;
    addEventListener('click', (e) => { if (e.isTrusted) dernierToucher = Date.now(); }, true);
    navigator.canShare = () => true;
    navigator.share = async (d) => {
      if (Date.now() - dernierToucher > 1000) throw new DOMException('pas de toucher récent', 'NotAllowedError');
      window.__partages.push(d.files[0].name);
    };
  });
  await choisirPhotos(julie, 1, 'À garder');
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 30_000 });
  await julie.page.locator('#photos li.shot', { hasText: 'À garder' }).locator('.shot-frame').click();
  await julie.page.locator('#viewer-save').waitFor({ state: 'visible' });
  // La photo met 2,5 s à arriver.
  await julie.context.route(/\/v0\/b\//, async (route) => { await new Promise((ok) => setTimeout(ok, 2500)); return route.fallback(); });
  await julie.page.click('#viewer-save');
  assert.match(await g.texteFenetre(julie), /La photo est prête/);
  await g.repondre(julie, 'Enregistrer');
  await julie.page.waitForFunction(() => window.__partages.length === 1, null, { timeout: 5000 });
  assert.strictEqual(await g.fenetresOuvertes(julie), 0, 'aucun message d\'échec');
});
