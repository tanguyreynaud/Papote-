// Vieux Chrome d'Android (passe « vieux téléphones », 10/12) : un téléphone jamais mis à jour garde un Chrome qui ne
// connaît ni :has() (avant la 105), ni color-mix() (avant la 111), ni dvh (avant la 108). Ce Chrome jette les règles
// qui s'en servent. On le joue ici : famille.css est servie amputée comme il la lit (css-ancien.js) et CSS.supports
// dit non. Avant le correctif : la case choisie d'un rappel ne se voyait pas, la photo de Mamie devenait minuscule sur
// l'écran d'appel, la barre « 0:00 » d'une vidéo restait sur chaque photo en grand, et les fonds teintés (badges,
// icônes) disparaissaient. Correctifs : js/vieux-navigateur.js, règles .coche et repli en vh de famille.css.
// Chromium seulement : le vieux Chrome est un navigateur d'Android.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');
const { cssAncien } = require('../css-ancien');

banc.brancher();

const SAUT = banc.WEBKIT ? 'vieux Chrome d\'Android : joué sous Chromium' : false;

async function vieuxChrome(t) {
  const { css } = cssAncien(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'web', 'css', 'famille.css'), 'utf8'));
  // La feuille de la page (<link>) amputée ; celle que relit vieux-navigateur.js (fetch) entière, comme sur le serveur.
  await t.context.route(/\/css\/famille\.css/, (r) => (r.request().resourceType() === 'stylesheet'
    ? r.fulfill({ status: 200, headers: { 'content-type': 'text/css' }, body: css }) : r.fallback()));
  await t.context.addInitScript(() => {
    const vrai = CSS.supports.bind(CSS);
    CSS.supports = (...a) => (/:has|color-mix|dvh/.test(a.join(' ')) ? false : vrai(...a));
  });
}

const fond = (t, sel) => t.page.evaluate((s) => getComputedStyle(document.querySelector(s)).backgroundColor, sel);
const TRANSPARENT = /^(transparent|rgba\(0, 0, 0, 0\))$/;

test('Vieux Chrome : la case choisie se voit, les fonds teintés restent, rien de la vidéo sur une photo en grand', { skip: SAUT }, async () => {
  const julie = await banc.telephone('Julie', { largeur: 360, hauteur: 640, android: true });
  await vieuxChrome(julie);
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });

  // Fonds teintés (color-mix) : l'icône d'une tuile garde son fond.
  assert.doesNotMatch(await fond(julie, '.tile .tile-icon'), TRANSPARENT, 'fond de l\'icône d\'une tuile');

  // Rappel : la case touchée devient pleine (bleu), l'autre non.
  await g.ouvrirTuile(julie, 'agenda');
  await julie.page.click('#add-reminder');
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'visible' });
  const rdv = julie.page.locator('#sheet-reminder .choice-ligne label', { hasText: 'Rendez-vous' });
  const med = julie.page.locator('#sheet-reminder .choice-ligne label', { hasText: 'Médicament' });
  await rdv.click();
  await julie.page.waitForFunction(() => [...document.querySelectorAll('#sheet-reminder .choice-ligne label')]
    .some((l) => /Rendez-vous/.test(l.textContent) && getComputedStyle(l).backgroundColor === getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().replace(/^#(..)(..)(..)$/, (x, r, v, b) => `rgb(${parseInt(r, 16)}, ${parseInt(v, 16)}, ${parseInt(b, 16)})`)), null, { timeout: 3000 })
    .catch(async () => assert.fail(`« Rendez-vous » choisi mais pas plein (fond ${await rdv.evaluate((l) => getComputedStyle(l).backgroundColor)})`));
  assert.notStrictEqual(await med.evaluate((l) => getComputedStyle(l).backgroundColor), await rdv.evaluate((l) => getComputedStyle(l).backgroundColor), '« Médicament » ne doit plus paraître choisi');
  // Fenêtre refermée par le retour du téléphone, puis une photo envoyée.
  await julie.page.goBack();
  await julie.page.locator('#sheet-reminder').waitFor({ state: 'hidden' });
  await g.retourAccueil(julie).catch(() => julie.page.click('#view-agenda .page-head .back'));
  await g.ouvrirTuile(julie, 'photos');
  await julie.page.click('.fab[data-add="photo"]');
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible' });
  await julie.page.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'Vieux Chrome' })]);
  await g.visible(julie, '#btn-send').waitFor({ timeout: 30_000 });
  await julie.page.click('#btn-send');
  await g.toast(julie, 'Photo envoyée');
  await julie.page.locator('#sheet-post').waitFor({ state: 'hidden' });
  await julie.page.locator('#photos li.shot .shot-frame').first().click();
  await julie.page.locator('#viewer').waitFor({ state: 'visible' });
  assert.ok(await julie.page.locator('#viewer-duree').isHidden(), 'la durée « 0:00 » d\'une vidéo ne doit pas paraître sur une photo');
  assert.ok(await julie.page.locator('#viewer-plein').isHidden(), 'le bouton plein écran de la vidéo ne doit pas paraître sur une photo');
  // Badge « Envoyé, pas vu » : son fond gris clair (color-mix) est là.
  await julie.page.click('#viewer-close');
  assert.doesNotMatch(await fond(julie, '#photos .read-badge'), TRANSPARENT, 'fond du badge « Envoyé, pas vu »');
});

test('Vieux Chrome : sur l\'écran « Ça sonne », la photo de Mamie garde sa taille et Raccrocher ses marges', { skip: SAUT }, async () => {
  const julie = await banc.telephone('Julie', { largeur: 360, hauteur: 640, android: true });
  await vieuxChrome(julie);
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await tablette.ouvrir(fid, tab);
  await julie.page.locator('#tile-call:not([disabled]):not(.tile-off):not(.tile-occupee)').waitFor();
  await julie.page.click('#tile-call');
  await g.repondre(julie, 'Appeler');
  await julie.page.locator('#call-status', { hasText: 'Ça sonne' }).waitFor();
  const m = await julie.page.evaluate(() => {
    const r = document.getElementById('call-face').getBoundingClientRect();
    const b = document.getElementById('call-hangup').getBoundingClientRect();
    return { photo: Math.round(r.width), gauche: Math.round(b.left), bas: Math.round(innerHeight - b.bottom) };
  });
  assert.ok(m.photo >= 150, `photo de Mamie de ${m.photo} px de large sur l'écran d'appel (attendu 150 px au moins)`);
  assert.ok(m.gauche >= 12 && m.bas >= 12, `Raccrocher collé au bord de l'écran (${JSON.stringify(m)})`);
  await julie.page.click('#call-hangup');
});
