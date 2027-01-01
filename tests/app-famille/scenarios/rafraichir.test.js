// Page rechargée (Tanguy, 29/12 : « quand ça refresh ça lance carrément l'icône en gros, c'est pas logique ») : on reste sur la
// même page, sans jamais revoir l'écran à l'icône ni l'accueil ; « retour » mène au même endroit. Une vraie ouverture garde l'icône.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;
banc.brancher();

// Ce que la personne voit, image par image : l'écran à l'icône (nu, sans la copie de la page dessus) ou une autre page.
const TEMOIN = () => {
  window.__vues = [];
  // La copie est dans un « shadow root » fermé : ouvert ici, pour y regarder les dessins.
  const attacher = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function ouvert() { return attacher.call(this, { mode: 'open' }); };
  const voir = () => {
    const copie = document.getElementById('rafraichir');
    const v = copie ? 'copie' : [...document.querySelectorAll('main > [id]')].filter((x) => !x.hidden && getComputedStyle(x).visibility !== 'hidden').map((x) => x.id).join('+');
    if (copie) {
      window.__barre = copie.dataset.barre;
      const dans = copie.shadowRoot;
      window.__sansDessin ??= [...dans.querySelectorAll('use')].map((u) => u.getAttribute('href')).filter((h) => !dans.querySelector(h));
      window.__jour ??= dans.querySelector('#il-jour')?.textContent;
      // Dès la première image : les bonnes polices ; dessous, les lignes déjà connues ne refont pas leur arrivée.
      window.__polices ??= [...document.fonts].filter((f) => f.status === 'loaded').length;
      if (document.querySelector('main .arrive')) window.__rejoue = true;
    }
    if (v && window.__vues.at(-1) !== v) window.__vues.push(v);
    requestAnimationFrame(voir);
  };
  requestAnimationFrame(voir);
};
async function recharger(t, vue) {
  await t.page.evaluate(() => { window.__avant = true; });
  await t.page.reload();
  await t.page.waitForFunction((v) => !window.__avant && !document.getElementById('rafraichir') && !document.getElementById(v).hidden, vue, { timeout: 20_000 });
  const vues = await t.page.evaluate(() => window.__vues);
  assert.deepStrictEqual(vues, ['copie', vue], `vu pendant le rechargement : ${vues.join(', ')}`);
  assert.strictEqual(await t.page.evaluate(() => sessionStorage.getItem('papote.ecran')), null, 'rien ne reste noté');
}

test('Rechargée : la même page, sans l\'écran à l\'icône ; ouverture : l\'icône', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  for (let i = 0; i < 30; i++) {
    await s.db.collection(`families/${fid}/posts`).add({ type: 'message', text: `Message ${i}`, image: null, authorUid: 'autre', authorName: 'Paul',
      createdAt: new Date(Date.now() - i * 60_000), seenAt: null, hearts: 0 });
  }
  await julie.page.addInitScript(TEMOIN);
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  const ouverture = await julie.page.evaluate(() => window.__vues);
  assert.strictEqual(ouverture[0], 'loading', 'vraie ouverture : l\'écran à l\'icône');

  await recharger(julie, 'view-home');
  assert.deepStrictEqual(await julie.page.evaluate(() => window.__sansDessin), [], 'les dessins des tuiles restent pendant le rechargement');
  assert.match(await julie.page.evaluate(() => window.__jour), /^\d+$/, 'le jour reste sur le dessin de « Rappels »');
  await g.ouvrirTuile(julie, 'messages');
  await julie.page.locator('#view-messages').getByText('Message 0', { exact: true }).waitFor();
  await julie.page.waitForTimeout(1500); // les polices sont mises de côté, au calme
  await recharger(julie, 'view-messages');
  await julie.page.locator('#view-messages').getByText('Message 0', { exact: true }).waitFor();
  assert.ok(await julie.page.evaluate(() => window.__polices >= 5), 'polices prêtes dès la première image : le texte ne change pas de forme');
  assert.ok(!(await julie.page.evaluate(() => window.__rejoue)), 'les anciens messages ne refont pas leur fondu (Tanguy, 29/12)');
  assert.strictEqual(await julie.page.evaluate(() => window.__barre), 'oui', 'rafraîchie par la personne : la barre se voit');
  // Rechargée par Papote (nouvelle version) : la page reste, sans barre.
  await julie.page.evaluate(() => sessionStorage.setItem('papote.discret', '1'));
  await recharger(julie, 'view-messages');
  assert.strictEqual(await julie.page.evaluate(() => window.__barre), 'non', 'rien ne montre une mise à jour automatique');
  await julie.page.goBack();
  await g.attendreVue(julie, 'view-home');

  await g.ouvrirProfil(julie);
  await recharger(julie, 'view-profile');
  await julie.page.locator('#nav [data-tab="home"]').click();
  await g.attendreVue(julie, 'view-home');
});

test('Rechargée après une déconnexion ailleurs : la page de connexion, rien de la famille ne reste', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.evaluate(async () => { const { auth } = await import('./js/firebase.js'); const { signOut } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js'); await signOut(auth); });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-login');
  await julie.page.waitForFunction(() => !document.getElementById('rafraichir'));
});

test('Rechargée sans réseau : la page reste, « Pas de connexion » ; elle reprend au retour', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'messages');
  // Le banc bloque la copie hors ligne (service worker) : la page se charge, puis le téléphone se dit hors réseau.
  await julie.page.addInitScript(() => {
    if (sessionStorage.getItem('essai.coupe') !== '1') return;
    Object.defineProperty(navigator, 'onLine', { get: () => sessionStorage.getItem('essai.coupe') !== '1', configurable: true });
  });
  for (const copie of [true, false]) { // l'appli gardée sur le téléphone démarre quand même, ou rien n'arrive
    if (!copie) banc.absents.add('js/famille.js');
    await julie.page.evaluate(() => sessionStorage.setItem('essai.coupe', '1'));
    await julie.page.reload();
    await julie.page.locator('#rafraichir-coupe').getByText('Pas de connexion. La page se mettra à jour dès son retour.').waitFor();
    await julie.page.waitForTimeout(2500);
    assert.deepStrictEqual(await julie.page.evaluate(() => {
      const z = (id) => +getComputedStyle(document.getElementById(id)).zIndex;
      return [document.elementFromPoint(innerWidth / 2, innerHeight / 2).id, z('rafraichir') > z('hors-ligne')];
    }), ['rafraichir-coupe', true], 'la page d\'avant reste visible, pas le grand écran « Pas de connexion internet »');
  }
  banc.absents.clear();
  await julie.page.evaluate(() => { sessionStorage.removeItem('essai.coupe'); dispatchEvent(new Event('online')); });
  await julie.page.waitForFunction(() => !document.getElementById('rafraichir') && !document.getElementById('view-messages').hidden, null, { timeout: 20_000 });
  assert.strictEqual(await julie.page.locator('#rafraichir-coupe').count(), 0);
  banc.tolerer(julie, /ERR_FAILED|Failed to load resource|access control checks|script non chargé/i);

  // Un toucher : la même page, ouverte sur ce que le téléphone a gardé, avec le bandeau (31/12).
  await julie.page.evaluate(() => sessionStorage.setItem('essai.coupe', '1'));
  await julie.page.reload();
  await julie.page.locator('#view-messages').waitFor();
  await julie.page.locator('#rafraichir-coupe').click();
  await julie.page.locator('#hors-ligne-bandeau').waitFor();
  assert.strictEqual(await julie.page.locator('#hors-ligne').isVisible(), false);
  await julie.page.locator('#message-text').click({ trial: true });
  // Le réseau revient : le bandeau part, sans recharger.
  await julie.page.evaluate(() => { window.__memePage = true; sessionStorage.removeItem('essai.coupe'); dispatchEvent(new Event('online')); });
  await julie.page.locator('#hors-ligne-bandeau').waitFor({ state: 'hidden' });
  assert.strictEqual(await julie.page.evaluate(() => window.__memePage), true);

  // Touchée avant que l'appli soit prête : elle s'ouvre quand même sur Messages, pas sur l'accueil.
  await julie.page.route('**/js/famille.js*', async (r) => { await new Promise((ok) => { setTimeout(ok, 2000); }); await r.continue(); });
  await julie.page.evaluate(() => sessionStorage.setItem('essai.coupe', '1'));
  await julie.page.reload({ waitUntil: 'commit' });
  await julie.page.locator('#rafraichir-coupe').click();
  await julie.page.locator('#hors-ligne-bandeau').waitFor();
  await julie.page.locator('#view-messages').waitFor();
  assert.strictEqual(await julie.page.locator('#view-home').isVisible(), false);
  await julie.page.unroute('**/js/famille.js*');

  // L'appli elle-même n'arrive pas : un toucher mène à l'écran « Pas de connexion internet », avec « Réessayer ».
  banc.absents.add('js/famille.js');
  await julie.page.evaluate(() => sessionStorage.setItem('essai.coupe', '1'));
  await julie.page.reload();
  await julie.page.locator('#rafraichir-coupe').click();
  await julie.page.locator('#hors-ligne-reessayer').click({ trial: true });
  assert.strictEqual(await julie.page.locator('#view-messages').isVisible(), false, 'l\'appli n\'a pas démarré');
  // « Could not reach… » : Firestore note la connexion qu'il rouvrait quand la page est rechargée juste après (WebKit).
  banc.tolerer(julie, /ERR_FAILED|Failed to load resource|access control checks|script non chargé|Could not reach Cloud Firestore backend/i);
});

test('Photo arrivée pendant le rechargement : en premier, sur la même page', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.locator('#photos li.shot').first().waitFor();
  const parti = julie.page.reload();
  const image = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  await s.db.collection(`families/${fid}/posts`).add({ type: 'photo', text: 'Le lac', image: null, thumb: image, authorUid: 'autre', authorName: 'Paul', createdAt: new Date(), seenAt: null, hearts: 0 });
  await parti;
  await julie.page.locator('#photos li.shot').first().getByText('Le lac').waitFor();
  await julie.page.waitForFunction(() => !document.getElementById('rafraichir'));
  await g.attendreVue(julie, 'view-photos');
});
