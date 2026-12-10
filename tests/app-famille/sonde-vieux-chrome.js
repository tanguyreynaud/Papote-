// Sonde « vieux Chrome » (10/12) : l'appli des proches telle qu'un Chrome d'avant la 105 la dessine. Ce Chrome jette
// les règles qu'il ne comprend pas (:has, color-mix, dvh) : la feuille est servie ainsi amputée (css-ancien.js), puis
// parcours ordinaire, captures de chaque écran dans $SONDE_SORTIE. SONDE_CSS=normal : la feuille entière, pour comparer.
// Pas un essai de CI.
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('./banc');
const g = require('./gestes');
const { cssAncien } = require('./css-ancien');

banc.brancher();
const SORTIE = process.env.SONDE_SORTIE || '/tmp/vieux-chrome-captures';
fs.mkdirSync(SORTIE, { recursive: true });
let n = 0;
const cap = async (t, nom) => t.page.screenshot({ path: path.join(SORTIE, `${String(++n).padStart(2, '0')}-${nom}.png`), timeout: 10_000 }).catch((e) => console.log('capture', nom, e.message));

async function pas(nom, fn) {
  try { await fn(); console.log(`OK ${nom}`); } catch (e) { console.log(`ÉCHEC ${nom} : ${String(e.message).split('\n').slice(0, 4).join(' / ')}`); }
}

test('Vieux Chrome', async () => {
  const julie = await banc.telephone('Julie', { largeur: 360, hauteur: 640, android: true });
  if (process.env.SONDE_CSS !== 'normal') {
    const brut = fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'css', 'famille.css'), 'utf8');
    const { css, jetes } = cssAncien(brut);
    console.log('Règles jetées par un vieux Chrome :', JSON.stringify(jetes));
    // La feuille chargée par la page (<link>) est amputée ; celle que relit vieux-navigateur.js (fetch) reste entière,
    // comme le fichier du serveur.
    await julie.context.route(/\/css\/famille\.css/, (r) => (r.request().resourceType() === 'stylesheet'
      ? r.fulfill({ status: 200, headers: { 'content-type': 'text/css' }, body: css }) : r.fallback()));
    // Et le navigateur dit ne connaître ni :has() ni color-mix() ni dvh, comme un vieux Chrome.
    await julie.context.addInitScript(() => {
      const vrai = CSS.supports.bind(CSS);
      CSS.supports = (...a) => (/:has|color-mix|dvh/.test(a.join(' ')) ? false : vrai(...a));
    });
  }
  console.log('Navigateur :', await julie.page.evaluate(() => navigator.userAgent).catch(() => '?'));
  julie.page.on('pageerror', (e) => console.log('ERREUR PAGE', e.message));
  let fid; let tab;
  await pas('connexion', async () => {
    await g.ouvrir(julie);
    await g.attendreVue(julie, 'view-login', 60_000);
    await cap(julie, 'connexion');
    await g.seConnecter(julie, 'julie@exemple.fr');
    await g.attendreVue(julie, 'view-moi', 60_000);
    await cap(julie, 'vos-informations');
    await julie.page.click('#form-moi .genre-btn[data-genre="femme"]');
    await cap(julie, 'vos-informations-femme-choisie');
  });
  await pas('inscription+installation', async () => {
    await g.remplirMoi(julie, { prenom: 'Julie' });
    tab = await g.tabletteAllumee({ commande: { email: 'julie@exemple.fr' } });
    fid = await g.installer(julie, tab, { nom: 'Mamie Emma' });
    await cap(julie, 'apres-installation');
    await g.fermerAccueil(julie);
    await cap(julie, 'accueil');
  });
  await pas('photos', async () => {
    await g.ouvrirTuile(julie, 'photos');
    await julie.page.click('.fab[data-add="photo"]');
    await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
    await cap(julie, 'feuille-photo');
    await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'Vieux Chrome' })]);
    await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
    await cap(julie, 'photo-choisie');
    await julie.page.click('#btn-send');
    await g.toast(julie, 'Photo envoyée');
    await julie.page.waitForTimeout(800);
    await cap(julie, 'photo-envoyee');
  });
  await pas('photo-en-grand', async () => {
    await julie.page.locator('#photos li.shot .shot-frame').first().click();
    await julie.page.locator('#viewer').waitFor({ state: 'visible' });
    await julie.page.waitForTimeout(1200);
    await cap(julie, 'photo-en-grand');
    await julie.page.click('#viewer-close');
    await julie.page.waitForTimeout(600);
  });
  await pas('messages', async () => {
    await julie.page.click('#view-photos .page-head .back').catch(() => julie.page.click('.nav-item[data-tab="home"]'));
    await g.ouvrirTuile(julie, 'messages');
    await cap(julie, 'messages');
  });
  await pas('rappels', async () => {
    await julie.page.click('#view-messages .page-head .back');
    await g.ouvrirTuile(julie, 'agenda');
    await cap(julie, 'rappels');
    const ajout = julie.page.locator('#view-agenda .fab').first();
    if (await ajout.isVisible()) {
      await ajout.click(); await julie.page.waitForTimeout(800); await cap(julie, 'rappel-nouveau');
      await julie.page.locator('.choice-ligne label', { hasText: 'Rendez-vous' }).first().click();
      await julie.page.waitForTimeout(500);
      await cap(julie, 'rappel-rendez-vous-choisi');
    }
  });
  await pas('reglages', async () => {
    await julie.page.goto(`${banc.origine}/`);
    await g.attendreVue(julie, 'view-home', 60_000);
    await julie.page.click('#nav-reglages');
    await julie.page.waitForTimeout(800);
    await cap(julie, 'reglages');
    await g.panneau(julie, 'tablette');
    await cap(julie, 'reglages-tablette');
    await julie.page.screenshot({ path: path.join(SORTIE, `${String(++n).padStart(2, '0')}-reglages-tablette-entier.png`), fullPage: true });
    await g.panneau(julie, 'famille');
    await cap(julie, 'reglages-famille');
  });
  await pas('profil', async () => {
    await g.ouvrirProfil(julie);
    await cap(julie, 'profil');
    await julie.page.screenshot({ path: path.join(SORTIE, `${String(++n).padStart(2, '0')}-profil-entier.png`), fullPage: true });
  });
  await pas('aide', async () => {
    await julie.page.click('#nav-aide');
    await julie.page.waitForTimeout(1000);
    await cap(julie, 'aide');
  });
  await pas('appel', async () => {
    await julie.page.goto(`${banc.origine}/`);
    await g.attendreVue(julie, 'view-home', 60_000);
    await julie.page.click('#tile-call');
    await julie.page.waitForTimeout(800);
    await cap(julie, 'appel-question');
    await g.repondre(julie, 'Appeler');
    await julie.page.waitForTimeout(2500);
    await cap(julie, 'appel-sonne');
    await julie.page.click('#call-hangup');
    await julie.page.waitForTimeout(1500);
    await cap(julie, 'appel-fin');
  });
  console.log('Erreurs :', julie.erreurs.slice(0, 15).join('\n'));
  banc.tolerer(julie, /.*/);
});
