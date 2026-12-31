// Dans l'appli Android (WebView), la page ne peut ranger aucun fichier elle-même (relecture du 30/12) : « Enregistrer »
// une photo et « Tout télécharger » ne faisaient rien en disant « Enregistré dans le téléphone », le numéro de la tablette
// n'arrivait pas dans les contacts, et le service worker détournait les fichiers que l'appli donne à la page (partage
// depuis la Galerie, vidéo préparée). Ici, une fausse appli.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const uidDe = async (fid) => (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie@exemple.fr').id;
async function appliAndroid(t, uid, { range = true } = {}) {
  await t.context.addInitScript(([uid, sait]) => {
    const ua = `${navigator.userAgent} PapoteAndroid/1.2`;
    localStorage.setItem('papote.configure', JSON.stringify({ [uid]: { n: 3, t: Date.now() } })); // « Configurer votre téléphone » déjà vu
    Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
    window.__contacts = [];
    window.__fichiers = {};
    window.PapoteAndroid = {
      autorisation: () => 'autorise', demander() {}, reglages() {}, limitePhotos() {}, envoi() {}, version: () => '1.2',
      contact: (nom, tel) => { window.__contacts.push([nom, tel]); },
    };
    if (sait) {
      window.PapoteAndroid.enregistrer = (id, nom, type, morceau, dernier) => {
        const f = window.__fichiers[id] || (window.__fichiers[id] = { nom, type, octets: 0, fini: false });
        f.octets += atob(morceau).length;
        f.fini = dernier;
        return true;
      };
    }
  }, [uid, range]);
}
async function envoyerPhoto(julie) {
  await g.ouvrir(julie);
  await g.attendreVue(julie, 'view-home');
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'À garder' })]);
  await julie.page.locator('#previews img').waitFor();
  await julie.page.click('#btn-send');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden', timeout: 30_000 });
  await julie.page.locator('#photos li.shot .shot-frame').first().waitFor();
  await julie.page.locator('.envol').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
}

test('appli Android à jour : la photo et le numéro de la tablette sont vraiment rangés dans le téléphone', { skip: banc.nonCouvert('webkit', 'Fichiers de l\'appli Android (WebView) : cette appli n\'existe pas sur iPhone, qui a la sienne (Telechargements.swift)') }, async () => {
  const julie = await banc.telephone('Julie', { android: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await appliAndroid(julie, await uidDe(fid));
  await envoyerPhoto(julie);
  await julie.page.locator('#photos li.shot .shot-frame').first().click();
  await julie.page.click('#viewer-save');
  await g.toast(julie, 'Enregistré dans le téléphone');
  const [f] = Object.values(await julie.page.evaluate(() => window.__fichiers));
  assert.ok(f.fini && f.octets > 5000 && /^papote-.+\.jpg$/.test(f.nom) && f.type === 'image/jpeg', JSON.stringify(f));
  await julie.page.goBack();
  await g.ouvrirFamille(julie);
  const bouton = julie.page.locator('.numero-mamie-btn');
  if (await bouton.count()) {
    await bouton.click();
    const [c] = await julie.page.evaluate(() => window.__contacts);
    assert.match(c[0], /\(Papote\)$/);
    assert.match(c[1], /^\+33[67]\d{8}$/);
  } else assert.fail('ligne du numéro de la tablette absente');
});

test('appli Android d\'avant : la photo s\'ouvre dans le navigateur, jamais « Enregistré » pour rien', { skip: banc.nonCouvert('webkit', 'Fichiers de l\'appli Android (WebView) : cette appli n\'existe pas sur iPhone, qui a la sienne (Telechargements.swift)') }, async () => {
  const julie = await banc.telephone('Julie', { android: true });
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await appliAndroid(julie, await uidDe(fid), { range: false });
  await envoyerPhoto(julie);
  await julie.page.click('#btn-photos-zip');
  assert.match(await g.texteFenetre(julie), /Pour tout télécharger, ouvrez .+ dans votre navigateur/);
  await g.repondre(julie, 'OK');
  await julie.page.locator('#photos li.shot .shot-frame').first().click();
  // Un lien hors de Papote est remis au navigateur du téléphone (Ouverture.ouvrirAilleurs) : la page reste.
  await julie.page.evaluate(() => { HTMLAnchorElement.prototype.click = function clic() { window.__ouvert = this.href; }; });
  await julie.page.click('#viewer-save');
  await julie.page.waitForTimeout(800);
  const dit = (await julie.page.evaluate(() => (window.__toastsVus || []).map((x) => x.texte))).join(' | ')
    + (await julie.page.locator('.dialog').allInnerTexts()).join(' ');
  assert.match(dit, /navigateur/);
  assert.doesNotMatch(dit, /Enregistré dans/);
});

test('fichiers donnés par l\'appli Android : le service worker les laisse passer', { skip: banc.nonCouvert('webkit', 'Fichiers de l\'appli Android (WebView) : cette appli n\'existe pas sur iPhone, qui a la sienne (Telechargements.swift)') }, async () => {
  const julie = await banc.telephone('Julie', { android: true, serviceWorker: true });
  await g.ouvrir(julie);
  await julie.page.evaluate(() => navigator.serviceWorker.ready);
  await julie.page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // Comme WebViewClient.shouldInterceptRequest : seules les demandes de la page y passent, pas celles du service worker.
  await julie.page.route('**/__natif/**', (r) => r.fulfill({ contentType: 'video/mp4', body: 'video' }));
  const recu = await julie.page.evaluate(async () => { const r = await fetch('/__natif/video/v1'); return [r.status, await r.text()]; });
  assert.deepStrictEqual(recu, [200, 'video']);
});
