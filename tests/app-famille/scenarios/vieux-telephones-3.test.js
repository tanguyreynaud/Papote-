// Vieux téléphones, 3e passe (10/12) : appels, sonnerie, vidéo, notifications, installation, petit écran.
//   - iPhone d'avant iOS 16.4 (6s, 7, SE restés en iOS 15 ; 8 ou X pas mis à jour) : aucune notification possible pour
//     une appli web, même installée. Réglages disait « installez Papote sur l'écran d'accueil »… l'appli déjà installée,
//     et l'encart « Installer Papote » promettait « Pour que votre téléphone sonne ».
//   - Navigateur sans enregistreur vidéo (iPhone resté sur les premières versions d'iOS 14) : on filmait pour rien,
//     puis « Cette vidéo n'a pas pu être préparée. », sans issue. Le dire avant d'ouvrir l'appareil photo.
//   - Web Audio où connect() ne rend pas le nœud suivant (vieux Safari, webkitAudioContext) : la sonnerie de
//     « Mamie vous appelle » levait une erreur et restait muette.
//   - Plus petit iPhone (SE, 320 × 568), zoom 130 % et grands caractères : « Répondre », « Refuser », « Raccrocher »
//     entiers dans l'écran, sans se chevaucher.
// Chaque vieux navigateur est joué en retirant ce qu'il n'a pas (vrai vieux navigateur impossible à lancer ici).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');

banc.brancher();

const UA_IOS15 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1';
const UA_IOS17 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// Un iPhone sans notifications web : ni Notification ni PushManager (iOS d'avant 16.4).
async function iphone(t, ua, { installee }) {
  await t.context.addInitScript(({ agent, inst }) => {
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => agent, configurable: true });
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'iPhone', configurable: true });
    if (inst) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
    if (/OS 15_/.test(agent)) { delete window.Notification; delete window.PushManager; }
  }, { agent: ua, inst: installee });
}

async function texteNotifs(t) {
  await g.ouvrirProfil(t);
  await g.attendreVue(t, 'view-profile');
  await t.page.waitForFunction(() => document.getElementById('phone-push-text').textContent.trim());
  return t.page.locator('#phone-push-text').textContent();
}

test('iPhone en iOS 15, appli installée : Réglages ne demande plus de l\'installer, il dit que l\'iPhone ne peut pas sonner', async () => {
  const lea = await banc.telephone('Léa (iPhone 7, iOS 15, appli installée)');
  await iphone(lea, UA_IOS15, { installee: false });
  await g.familleInstallee(lea, { email: 'lea.ios15@exemple.fr', prenom: 'Léa' });
  // Puis Papote ouverte depuis son icône (la connexion de l'appli installée passe par le code : vue ailleurs).
  await lea.context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-home');
  const texte = await texteNotifs(lea);
  assert.doesNotMatch(texte, /installez/i, texte);
  assert.match(texte, /trop ancien pour sonner quand Mamie Emma appelle/, texte);
});

test('iPhone en iOS 15 dans Safari : « Installer Papote » ne promet pas de faire sonner le téléphone', async () => {
  const lea = await banc.telephone('Léa (iPhone 7, iOS 15, Safari)');
  await iphone(lea, UA_IOS15, { installee: false });
  await g.familleInstallee(lea, { email: 'lea.safari15@exemple.fr', prenom: 'Léa' });
  await g.attendreVue(lea, 'view-home');
  await lea.page.waitForFunction(() => document.getElementById('install-raison').textContent.trim());
  assert.strictEqual(await lea.page.locator('#install-raison').textContent(), 'Pour l\'ouvrir d\'un toucher');
  const texte = await texteNotifs(lea);
  assert.doesNotMatch(texte, /installez/i, texte);
});

test('iPhone récent dans Safari : l\'encart garde « Pour que votre téléphone sonne »', async () => {
  const ana = await banc.telephone('Ana (iPhone, iOS 17, Safari)');
  await iphone(ana, UA_IOS17, { installee: false });
  await g.familleInstallee(ana, { email: 'ana.ios17@exemple.fr', prenom: 'Ana' });
  await g.attendreVue(ana, 'view-home');
  await ana.page.waitForFunction(() => document.getElementById('install-raison').textContent === 'Pour que votre téléphone sonne');
});

test('Téléphone sans enregistreur vidéo : « Filmer » et « Galerie » le disent tout de suite, sans ouvrir l\'appareil photo', async () => {
  const marc = await banc.telephone('Marc (iPhone, iOS 14.2)', { android: true });
  await marc.context.addInitScript(() => { delete window.MediaRecorder; });
  await g.familleInstallee(marc, { email: 'marc.ios14@exemple.fr', prenom: 'Marc' });
  const p = marc.page;
  let ouvert = 0;
  p.on('filechooser', () => { ouvert += 1; });
  await g.ouvrirTuile(marc, 'videos');
  await p.click('.fab[data-add="video"]');
  await g.visible(marc, '#pick-camera').waitFor();
  for (const bouton of ['#pick-camera', '#pick-gallery']) {
    await p.click(bouton);
    assert.match(await g.texteFenetre(marc), /trop ancien pour envoyer des vidéos/);
    await p.locator('.dialog-back:not(.closing) .dialog button').last().click();
    await p.locator('.dialog-back:not(.closing)').waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {});
  }
  assert.strictEqual(ouvert, 0, 'appareil photo ou galerie ouverts pour rien');
});

test('Sonnerie de « Mamie vous appelle » quand connect() ne rend rien (vieux Safari) : le son part quand même', async () => {
  const julie = await banc.telephone('Julie (vieux Web Audio)', { android: true });
  await julie.context.addInitScript(() => {
    const vrai = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function connect(...a) { vrai.apply(this, a); return undefined; };
    window.__bips = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function s(...a) { window.__bips += 1; return start.apply(this, a); };
  });
  const erreurs = [];
  julie.page.on('pageerror', (e) => erreurs.push(e.message));
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie.webaudio@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie.webaudio@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await julie.page.waitForFunction(() => window.__bips >= 2, null, { timeout: 5_000 });
  await julie.page.click('#incoming-decline');
  await julie.page.locator('#incoming').waitFor({ state: 'hidden' });
  await mamie.arreterRelais();
  assert.deepStrictEqual(erreurs.filter((m) => /connect/.test(m)), []);
});

// Ce qui sort de l'écran ou se chevauche parmi les boutons visibles d'un écran d'appel.
function boutonsAppel(t, ecran) {
  return t.page.evaluate((id) => {
    const out = [];
    const boutons = [...document.querySelectorAll(`#${id} button`)].filter((b) => b.offsetWidth && !b.closest('[hidden]'));
    const r = boutons.map((b) => [b.id || b.className, b.getBoundingClientRect()]);
    for (const [nom, x] of r) {
      if (x.left < -0.5 || x.top < -0.5 || x.right > innerWidth + 0.5 || x.bottom > innerHeight + 0.5) out.push(`${nom} hors de l'écran`);
    }
    for (let i = 0; i < r.length; i += 1) {
      for (let j = i + 1; j < r.length; j += 1) {
        const [a, ra] = r[i]; const [b, rb] = r[j];
        if (ra.left < rb.right - 1 && ra.right > rb.left + 1 && ra.top < rb.bottom - 1 && ra.bottom > rb.top + 1) out.push(`${a} sur ${b}`);
      }
    }
    for (const b of boutons) if (b.scrollWidth > b.clientWidth + 1) out.push(`${b.id || b.className} : mot coupé`);
    return out;
  }, ecran);
}
async function grandsCaracteres(t, oui) {
  await t.page.evaluate((grand) => {
    for (const el of document.querySelectorAll('body *')) el.style.fontSize = '';
    if (!grand) return;
    const tailles = [...document.querySelectorAll('body *')].map((el) => [el, parseFloat(getComputedStyle(el).fontSize)]);
    for (const [el, px] of tailles) el.style.fontSize = `${px * 1.3}px`;
  }, oui);
}

test('iPhone SE (320 × 568), zoom 130 % et grands caractères : appel de Mamie, boutons entiers et séparés', async () => {
  const julie = await banc.telephone('Julie (iPhone SE)', { largeur: 320, hauteur: 568 });
  // Pas de plein écran sur iPhone (et le banc ne peut pas changer la taille d'une fenêtre en plein écran).
  await julie.context.addInitScript(() => { delete Element.prototype.requestFullscreen; });
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie.se@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie.se@exemple.fr').id;
  const mamie = await tablette.ouvrir(fid, tab);
  const echecs = [];
  const balayer = async (ecran) => {
    for (const reglage of ['normal', 'zoom 130 %', 'caractères 130 %']) {
      const z = reglage === 'zoom 130 %' ? 1.3 : 1;
      await julie.page.setViewportSize({ width: Math.round(320 / z), height: Math.round(568 / z) });
      await grandsCaracteres(julie, reglage === 'caractères 130 %');
      await julie.page.waitForTimeout(150);
      const res = await boutonsAppel(julie, ecran);
      if (res.length) {
        echecs.push(`${ecran}${await julie.page.evaluate(() => (document.getElementById('call').classList.contains('audio') ? ' (son seul)' : ''))}, ${reglage} : ${res.join(' ; ')}`);
      }
    }
    await grandsCaracteres(julie, false);
    await julie.page.setViewportSize({ width: 320, height: 568 });
  };
  const cid = await tablette.appeler(mamie, { vers: uid });
  await julie.page.locator('#incoming').waitFor({ state: 'visible' });
  await balayer('incoming');
  await julie.page.click('#incoming-answer');
  // Comme la vraie tablette (et appels.test.js) : elle prend la réponse de Julie, la liaison s'établit, le compteur part.
  await tablette.prendreReponse(mamie, cid);
  await julie.page.locator('#call-timer', { hasText: /0:0\d/ }).waitFor();
  await balayer('call');
  await julie.page.click('#call-video');
  await julie.page.waitForFunction(() => document.getElementById('call-local').srcObject);
  await balayer('call');
  await tablette.raccrocher(mamie, cid);
  await julie.page.locator('#call').waitFor({ state: 'hidden', timeout: 10_000 });
  await mamie.arreterRelais();
  assert.deepStrictEqual(echecs, []);
});
