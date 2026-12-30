// « Installer l'appli » (Tanguy, 30/11 au 2/12) : sans fenêtre d'installation du navigateur, Papote montre le chemin
// du navigateur réellement utilisé. Le navigateur se lit dans son nom (« SamsungBrowser », « CriOS »…), jamais dans
// la marque du téléphone : Chrome, Firefox ou Edge sur un téléphone Samsung ne reçoivent pas les étapes de Samsung
// Internet. Les autres navigateurs : « passez par Chrome » ou « par Safari ».

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const PIXEL = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) ';
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) ';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';

// [navigateur, agent, phrase de la fenêtre, titre de la 1re étape, bouton du bas]
const CAS = [
  ['Chrome, Android', `${PIXEL}Chrome/130.0.0.0 Mobile Safari/537.36`, "Pour l'ouvrir d'un toucher.", 'Touchez le menu ⋮ de Chrome', 'Compris'],
  ['Samsung Internet', `${SAMSUNG}SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36`, "Pour l'ouvrir d'un toucher.", 'Touchez le menu ☰ de Samsung Internet', 'Compris'],
  ['Chrome sur un Samsung', `${SAMSUNG}Chrome/130.0.0.0 Mobile Safari/537.36`, "Pour l'ouvrir d'un toucher.", 'Touchez le menu ⋮ de Chrome', 'Compris'],
  ['Firefox sur un Samsung', 'Mozilla/5.0 (Android 14; Mobile; SAMSUNG SM-S911B; rv:132.0) Gecko/132.0 Firefox/132.0', "Pour l'ouvrir d'un toucher.", 'Touchez le menu ⋮ de Firefox', 'Compris'],
  ['Edge sur un Samsung', `${SAMSUNG}Chrome/130.0.0.0 Mobile Safari/537.36 EdgA/130.0.0.0`, "Pour l'ouvrir d'un toucher.", 'Touchez le menu d\'Edge', 'Compris'],
  ['Opera sur un Samsung', `${SAMSUNG}Chrome/130.0.0.0 Mobile Safari/537.36 OPR/85.0.0.0`, "Pour l'ouvrir d'un toucher.", 'Touchez le menu ⋮ d\'Opera', 'Compris'],
  ['page ouverte dans Facebook, sur un Samsung', 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]', 'Le plus simple : passez par Chrome.', 'Copiez le lien, puis ouvrez Chrome', 'Fermer'],
  ['DuckDuckGo, Android', `${PIXEL}Version/4.0 Chrome/130.0.0.0 Mobile DuckDuckGo/5 Safari/537.36`, 'Le plus simple : passez par Chrome.', 'Copiez le lien, puis ouvrez Chrome', 'Fermer'],
  ['Safari, iPhone', `${IPHONE}Version/18.0 Mobile/15E148 Safari/604.1`, 'Pour que votre téléphone sonne.', 'Touchez le bouton Partager de Safari', 'Compris'],
  ['Chrome, iPhone', `${IPHONE}CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1`, 'Pour que votre téléphone sonne.', 'Touchez le bouton Partager de Chrome', 'Introuvable ? Copier le lien pour Safari'],
  ['Firefox, iPhone', `${IPHONE}FxiOS/132.0 Mobile/15E148 Safari/605.1.15`, 'Pour que votre téléphone sonne.', 'Touchez le bouton Partager de Firefox', 'Introuvable ? Copier le lien pour Safari'],
  ['Edge, iPhone', `${IPHONE}Version/18.0 EdgiOS/130.0.2849.80 Mobile/15E148 Safari/605.1.15`, 'Le plus simple sur iPhone : passez par Safari.', 'Copiez le lien, puis ouvrez Safari', 'Fermer'],
  ['page ouverte dans WhatsApp, iPhone', `${IPHONE}Mobile/15E148`, 'Le plus simple sur iPhone : passez par Safari.', 'Copiez le lien, puis ouvrez Safari', 'Fermer'],
];

test('« Installer l\'appli » : les étapes du navigateur utilisé, jamais celles de la marque du téléphone', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  // Le navigateur du banc se présente comme celui du cas, dès le chargement de la page.
  await julie.context.addInitScript(() => {
    const agent = sessionStorage.getItem('agentEssai');
    if (agent) Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => agent, configurable: true });
  });
  const echecs = [];
  for (const [nom, agent, ligne, etape, bas] of CAS) {
    await p.evaluate((a) => sessionStorage.setItem('agentEssai', a), agent);
    await p.reload();
    await p.locator('#btn-install').waitFor({ state: 'visible' });
    await p.locator('#btn-install').click();
    const fenetre = p.locator('.dialog').last();
    await fenetre.locator('.dialog-etapes').waitFor();
    const vu = await fenetre.evaluate((d) => ({
      titre: d.querySelector('h2, h3, .dialog-title')?.textContent.trim(),
      texte: d.innerText,
      etape: d.querySelector('.dialog-etapes strong').textContent,
      // Image (29/12) : le bouton du navigateur là où il est vraiment, en haut ou en bas de l'écran ; muette pour un lecteur d'écran.
      image: d.querySelector('.sce')?.getAttribute('aria-hidden') === 'true',
      enBas: !!d.querySelector('.sce.par-le-bas'),
      bas: [...d.querySelectorAll('button')].pop().textContent.trim(),
    }));
    if (!vu.texte.includes('Installer Papote')) echecs.push(`${nom} : pas de titre « Installer Papote »`);
    if (!vu.texte.includes(ligne)) echecs.push(`${nom} : « ${ligne} » attendu, lu « ${vu.texte.split('\n').filter(Boolean)[1]} »`);
    if (vu.etape !== etape) echecs.push(`${nom} : 1re étape « ${vu.etape} », attendu « ${etape} »`);
    if (!vu.image) echecs.push(`${nom} : pas d'image`);
    if (vu.enBas !== /^(Samsung Internet|Edge sur un Samsung|Safari, iPhone)$/.test(nom)) echecs.push(`${nom} : bouton du navigateur dessiné ${vu.enBas ? 'en bas' : 'en haut'}`);
    if (vu.bas !== bas) echecs.push(`${nom} : bouton du bas « ${vu.bas} », attendu « ${bas} »`);
    // Les boutons d'une fenêtre ignorent un toucher dans sa première demi-seconde (double appui, ui.js).
    await p.waitForTimeout(600);
    await fenetre.getByRole('button', { name: bas === 'Fermer' ? 'Fermer' : 'Compris' }).click();
    await p.locator('.dialog-back:not(.closing) .dialog').waitFor({ state: 'detached' });
  }
  assert.deepStrictEqual(echecs, []);
  await julie.context.close();
});

// Tanguy (03/12) : l'installation mise en avant. L'encart « Installer Papote » est en haut de l'accueil tant que
// l'appli n'est pas sur l'écran d'accueil ; il dit pourquoi en une ligne (sur iPhone : sans installation, aucune
// notification) ; il n'existe plus dès que l'appli est ouverte depuis l'écran d'accueil.
test('« Installer Papote » : en haut de l\'accueil, sa raison selon le téléphone, absent une fois installée', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await julie.context.addInitScript(() => {
    const agent = sessionStorage.getItem('agentEssai');
    if (agent) Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => agent, configurable: true });
    if (sessionStorage.getItem('installeeEssai')) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
  });
  const lire = () => p.evaluate(() => {
    const b = document.getElementById('btn-install');
    const r = b.getBoundingClientRect();
    return {
      titre: b.querySelector('strong').textContent,
      raison: document.getElementById('install-raison').textContent,
      haut: r.bottom <= document.getElementById('photo-nudge').getBoundingClientRect().top && r.top >= document.querySelector('.home-head').getBoundingClientRect().bottom,
      visibleSansDefiler: r.top >= 0 && r.bottom <= innerHeight,
      fenetreDuTelephone: !!document.querySelector('#view-home select, #view-home dialog'),
    };
  });
  const echecs = [];
  for (const [nom, agent, raison] of [
    ['Chrome, Android', `${PIXEL}Chrome/130.0.0.0 Mobile Safari/537.36`, 'Pour l\'ouvrir d\'un toucher'],
    ['Samsung Internet', `${SAMSUNG}SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36`, 'Pour l\'ouvrir d\'un toucher'],
    ['Safari, iPhone', `${IPHONE}Version/18.0 Mobile/15E148 Safari/604.1`, 'Pour que votre téléphone sonne'],
    ['Chrome, iPhone', `${IPHONE}CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1`, 'Pour que votre téléphone sonne'],
  ]) {
    await p.evaluate((a) => sessionStorage.setItem('agentEssai', a), agent);
    await p.reload();
    await p.locator('#btn-install').waitFor({ state: 'visible' });
    const vu = await lire();
    if (vu.titre !== 'Installer Papote') echecs.push(`${nom} : titre « ${vu.titre} »`);
    if (vu.raison !== raison) echecs.push(`${nom} : raison « ${vu.raison} », attendu « ${raison} »`);
    if (!vu.haut) echecs.push(`${nom} : l'encart n'est pas entre le haut de l'accueil et « Envoyer une photo »`);
    if (!vu.visibleSansDefiler) echecs.push(`${nom} : l'encart ne se voit pas sans faire défiler`);
  }
  // L'ancien bouton du bas a disparu : une seule proposition sur l'accueil.
  assert.strictEqual(await p.locator('#view-home').getByText(/Installer/).count(), 1, 'une seule proposition d\'installation sur l\'accueil');
  // Le navigateur annonce l'installation : l'encart s'efface en douceur (pas d'un coup), puis n'est plus là.
  const depart = await p.evaluate(() => {
    window.dispatchEvent(new Event('appinstalled'));
    const b = document.getElementById('btn-install');
    return { encoreLa: !b.hidden, sEfface: b.classList.contains('part') };
  });
  assert.deepStrictEqual(depart, { encoreLa: true, sEfface: true }, 'l\'encart part en fondu');
  // Rangé pour de bon (attribut hidden), pas seulement refermé à 0 px : avec une 2e carte à faire (numéro de la
  // tablette, arrivé avec elle depuis le 23/12), la carte n'a plus de hauteur avant la fin du fondu.
  await p.locator('#btn-install[hidden]').waitFor({ state: 'attached' });
  assert.strictEqual(await p.locator('#btn-install').getAttribute('style'), null, 'rien ne reste du fondu');
  // Ouverte depuis l'écran d'accueil de l'iPhone : jamais d'encart, même un instant.
  await p.evaluate(() => sessionStorage.setItem('installeeEssai', '1'));
  await p.reload();
  await g.attendreVue(julie, 'view-home');
  await p.waitForTimeout(1500);
  assert.strictEqual(await p.locator('#btn-install').isHidden(), true, 'appli installée : pas d\'encart');
  assert.deepStrictEqual(echecs, []);
  await julie.context.close();
});

// Tanguy (05/12) : l'encart « Installer Papote » avait disparu de Chrome, et rien ne proposait plus l'installation
// après avoir désinstallé l'appli. Le jeton de l'app Android (papote.natif) est gardé par Chrome, dont elle partage le
// stockage : il ne prouve pas que la page tourne dans l'app. Seule l'app elle-même (papote.app, posé pour son onglet)
// ou l'icône de l'écran d'accueil cachent la proposition. Réglages, « Ce téléphone » : « Installer l'appli » à côté des
// notifications, tant que l'appli n'est pas installée.
test('« Installer » : proposé dans Chrome malgré le jeton d\'une app Android ouverte un jour ; aussi dans Réglages', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  // L'app Android a été ouverte une fois (jeton gardé), puis désinstallée : on revient dans Chrome.
  await p.evaluate(() => localStorage.setItem('papote.natif', 'jeton_natif_de_test_0123456789abcdef'));
  await p.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await p.locator('#btn-install').waitFor({ state: 'visible' });
  // Réglages, Mon profil, Ce téléphone : la ligne « Installer l'appli » juste sous Notifications, qui ouvre le chemin.
  await p.click('#nav-reglages');
  await p.click('#view-settings [data-reglages-choix="profil"]');
  await p.locator('#phone-install').waitFor({ state: 'visible' });
  // Entre les deux, seulement « Tester la sonnerie » (11/12), qui va avec les notifications.
  const voisin = await p.evaluate(() => {
    let avant = document.getElementById('phone-install').previousElementSibling;
    if (avant && avant.id === 'phone-essai') avant = avant.previousElementSibling;
    return !!avant && avant.querySelector('#phone-push') !== null;
  });
  assert.ok(voisin, 'à côté des notifications');
  await p.locator('#phone-install').scrollIntoViewIfNeeded();
  await p.click('#phone-install');
  const fenetre = p.locator('.dialog').last();
  await fenetre.locator('.dialog-etapes').waitFor();
  assert.match(await fenetre.innerText(), /Installer Papote/);
  await p.waitForTimeout(600);
  await fenetre.getByRole('button', { name: 'Compris' }).click();
  await p.locator('.dialog-back:not(.closing) .dialog').waitFor({ state: 'detached' });
  // Dans l'app Android elle-même : rien à installer, ni sur l'accueil ni dans Réglages.
  await p.evaluate(() => sessionStorage.setItem('papote.app', '1'));
  await p.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await p.waitForTimeout(1500);
  assert.ok(await p.locator('#btn-install').isHidden(), 'dans l\'app : pas d\'encart');
  assert.ok(await p.locator('#phone-install').isHidden(), 'dans l\'app : pas de ligne dans Réglages');
  await julie.context.close();
});

// « Inviter » s'ouvrait après un petit temps la première fois (Tanguy, 05/12) : le QR code attendait son script.
// Il est chargé en fond une fois l'accueil affiché : la page s'ouvre avec son QR code déjà dessiné.
test('« Inviter » : le QR code est prêt dès l\'ouverture de la page', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await p.waitForFunction(() => typeof window.qrcode === 'function', null, { timeout: 8000 });
  await p.click('#btn-invite');
  // Dans la même image que l'ouverture (ou presque) : pas d'attente du réseau.
  const svg = await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => ok(!!document.querySelector('#invite-qr svg')))));
  assert.ok(svg, 'QR code dessiné dès l\'ouverture');
  await julie.context.close();
});
