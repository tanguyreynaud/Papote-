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

// [navigateur, agent, première ligne de la fenêtre, titre de la 1re étape, bouton du bas]
const CAS = [
  ['Chrome, Android', `${PIXEL}Chrome/130.0.0.0 Mobile Safari/537.36`, 'Dans Chrome :', 'Touchez le menu ⋮ de Chrome', 'Compris'],
  ['Samsung Internet', `${SAMSUNG}SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36`, 'Dans Samsung Internet :', 'Touchez le menu ☰ de Samsung Internet', 'Compris'],
  ['Chrome sur un Samsung', `${SAMSUNG}Chrome/130.0.0.0 Mobile Safari/537.36`, 'Dans Chrome :', 'Touchez le menu ⋮ de Chrome', 'Compris'],
  ['Firefox sur un Samsung', 'Mozilla/5.0 (Android 14; Mobile; SAMSUNG SM-S911B; rv:132.0) Gecko/132.0 Firefox/132.0', 'Dans Firefox :', 'Touchez le menu ⋮ de Firefox', 'Compris'],
  ['Edge sur un Samsung', `${SAMSUNG}Chrome/130.0.0.0 Mobile Safari/537.36 EdgA/130.0.0.0`, 'Dans Edge :', 'Touchez le menu d\'Edge', 'Compris'],
  ['Opera sur un Samsung', `${SAMSUNG}Chrome/130.0.0.0 Mobile Safari/537.36 OPR/85.0.0.0`, 'Dans Opera :', 'Touchez le menu ⋮ d\'Opera', 'Compris'],
  ['page ouverte dans Facebook, sur un Samsung', 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]', 'Le plus simple : passez par Chrome.', 'Copiez le lien, puis ouvrez Chrome', 'Fermer'],
  ['DuckDuckGo, Android', `${PIXEL}Version/4.0 Chrome/130.0.0.0 Mobile DuckDuckGo/5 Safari/537.36`, 'Le plus simple : passez par Chrome.', 'Copiez le lien, puis ouvrez Chrome', 'Fermer'],
  ['Safari, iPhone', `${IPHONE}Version/18.0 Mobile/15E148 Safari/604.1`, 'Sur iPhone, dans Safari :', 'Touchez le bouton Partager de Safari', 'Compris'],
  ['Chrome, iPhone', `${IPHONE}CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1`, 'Sur iPhone, dans Chrome :', 'Touchez le bouton Partager de Chrome', 'Introuvable ? Copier le lien pour Safari'],
  ['Firefox, iPhone', `${IPHONE}FxiOS/132.0 Mobile/15E148 Safari/605.1.15`, 'Sur iPhone, dans Firefox :', 'Touchez le bouton Partager de Firefox', 'Introuvable ? Copier le lien pour Safari'],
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
      bas: [...d.querySelectorAll('button')].pop().textContent.trim(),
    }));
    if (!vu.texte.includes('Installer Papote')) echecs.push(`${nom} : pas de titre « Installer Papote »`);
    if (!vu.texte.includes(ligne)) echecs.push(`${nom} : « ${ligne} » attendu, lu « ${vu.texte.split('\n').filter(Boolean)[1]} »`);
    if (vu.etape !== etape) echecs.push(`${nom} : 1re étape « ${vu.etape} », attendu « ${etape} »`);
    if (vu.bas !== bas) echecs.push(`${nom} : bouton du bas « ${vu.bas} », attendu « ${bas} »`);
    // Les boutons d'une fenêtre ignorent un toucher dans sa première demi-seconde (double appui, ui.js).
    await p.waitForTimeout(600);
    await fenetre.getByRole('button', { name: bas === 'Fermer' ? 'Fermer' : 'Compris' }).click();
    await p.locator('.dialog-back:not(.closing) .dialog').waitFor({ state: 'detached' });
  }
  assert.deepStrictEqual(echecs, []);
  await julie.context.close();
});
