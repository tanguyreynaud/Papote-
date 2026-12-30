// Premier contact d'un proche invité (revue du 28/11) : de l'e-mail d'invitation à sa première photo envoyée, en
// comptant chaque toucher et chaque champ. Un garde-fou : le chemin ne doit pas s'allonger sans qu'on le décide.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

const CAPTURES = process.env.PREMIER_CONTACT_CAPTURES || '';

/** Compte les touchers (vrais clics) et les caractères tapés dans la page du proche, étape par étape. */
async function compteur(t) {
  const c = { etapes: [], touchers: 0, caracteres: 0 };
  await t.context.exposeBinding('__compter', (_s, quoi) => { if (quoi === 'toucher') c.touchers++; else c.caracteres++; });
  await t.context.addInitScript(() => {
    addEventListener('click', (e) => { if (e.isTrusted) window.__compter('toucher'); }, true);
    addEventListener('keydown', (e) => { if (e.isTrusted && e.key.length === 1) window.__compter('caractere'); }, true);
  });
  let n = 0;
  c.etape = async (nom, hors = 0) => {
    await t.page.waitForTimeout(400);
    const avant = c.etapes.reduce((s, e) => ({ t: s.t + e.touchers, k: s.k + e.caracteres }), { t: 0, k: 0 });
    c.touchers += hors; // gestes hors de l'appli (boîte mail, galerie du téléphone)
    c.etapes.push({ nom, touchers: c.touchers - avant.t, caracteres: c.caracteres - avant.k });
    if (CAPTURES) { fs.mkdirSync(CAPTURES, { recursive: true }); await t.page.screenshot({ path: path.join(CAPTURES, `${String(++n).padStart(2, '0')}.png`) }); }
  };
  return c;
}

test('Proche invité par e-mail : de l\'e-mail à la première photo envoyée, touchers comptés', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await julie.page.click('#btn-invite');
  await g.attendreVue(julie, 'view-invite');
  await julie.page.fill('#invite-email', 'paul@exemple.fr');
  await julie.page.click('#form-invite button[type=submit]');
  await g.repondre(julie, 'Inviter');
  await g.toast(julie, 'Invitation envoyée à');
  // Le bouton de l'e-mail d'invitation est un lien de connexion directe (Tanguy, 03/12) : plus de « Recevoir le lien »
  // ni de 2e e-mail à aller chercher.
  const codes = await g.codesEmail('paul@exemple.fr');
  assert.strictEqual(codes.length, 1, 'un lien de connexion fabriqué pour l\'invitation');
  assert.ok(g.dernierMail('paul@exemple.fr').texte.includes(codes[0].oobCode), 'le bouton de l\'e-mail porte ce lien');

  const paul = await banc.telephone('Paul', { largeur: 360, hauteur: 740 });
  const c = await compteur(paul);
  const p = paul.page;
  // 1. La boîte mail : ouvrir l'e-mail, toucher le bouton (2 touchers hors de l'appli) : il est connecté.
  await g.toucherLeLien(p, g.adresseDuLienMail(codes[0]));
  await g.attendreVue(paul, 'view-moi');
  assert.strictEqual(new URL(p.url()).search, '', 'le lien est retiré de l\'adresse');
  await c.etape('E-mail d\'invitation ouvert, bouton touché : connecté', 2);
  // 4. Vos informations.
  await p.click('#moi-prenom'); await p.keyboard.type('Paul');
  await p.click('#form-moi .genre-btn[data-genre="homme"]');
  await g.moiSuite(paul);
  await c.etape('Vos informations : prénom, « Je suis »');
  // La photo : « Ajouter ma photo », « Galerie », puis la galerie du téléphone (choisir, valider : 2 touchers hors de l'appli).
  await g.moiSuite(paul);
  const choix = p.waitForEvent('filechooser');
  await p.locator('.dialog-back:not(.closing) .dialog button', { hasText: 'Galerie' }).click();
  await (await choix).setFiles(await g.photo({ largeur: 800, hauteur: 800, texte: 'Paul' }));
  await p.locator('#moi-photo').waitFor({ state: 'visible' });
  await g.moiSuite(paul);
  await c.etape('Vos informations : ma photo', 2);
  await p.click('#moi-tel'); await p.keyboard.type('0611223344');
  await g.moiSuite(paul);
  // Étape « Votre code » (17/12) : le code reçu par SMS, puis « Valider ».
  await g.etapeCode(paul);
  await c.etape('Vos informations : numéro, code tapé, Valider');
  await g.moiPage(paul, 'anniv');
  const listes = p.locator('#form-moi button.liste-papote:visible');
  for (const [k, texte] of [[0, '12'], [1, 'mai'], [2, '1985']]) {
    // Le clavier encore ouvert (on vient de taper le numéro) se referme quand on touche « Jour » : la liste reste.
    if (k === 0) await g.clavier(paul, true);
    await listes.nth(k).click();
    const menu = p.locator('.liste-papote-menu');
    await menu.waitFor();
    if (k === 0) { await g.clavier(paul, false); await p.waitForTimeout(300); assert.ok(await menu.isVisible(), 'la liste reste ouverte quand le clavier se referme'); }
    await menu.locator('.liste-papote-choix').filter({ hasText: new RegExp(`^${texte}$`, 'i') }).click();
    await menu.waitFor({ state: 'detached' });
  }
  await c.etape('Vos informations : anniversaire (jour, mois, année)');
  // « Continuer » : il a déjà touché « Rejoindre la famille » dans l'e-mail, pas de 2e « Rejoindre ».
  await p.click('#form-moi button[type=submit]');
  await g.attendreVue(paul, 'view-home');
  await c.etape('Continuer : dans la famille');
  await g.attendreBase(async () => !(await g.liste(`families/${fid}/invitations`)).length, 'invitation utilisée, effacée');
  // Le petit guide, une seule page (30/12) : « Plus tard ».
  await p.locator('.guide-back button', { hasText: 'Plus tard' }).click();
  await p.locator('.guide-back').waitFor({ state: 'detached' });
  await c.etape('Petit guide : « Plus tard »');
  // La première photo : « Envoyer une photo », la galerie (choisir, valider : 2 touchers hors de l'appli), « Envoyer ».
  await p.click('#photo-nudge');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await c.etape('« Envoyer une photo »');
  const galerie = p.waitForEvent('filechooser');
  await p.locator('#sheet-post button, #sheet-post label').filter({ hasText: /Galerie|Choisir/ }).first().click();
  await (await galerie).setFiles(await g.photo({ texte: 'Coucou', nom: 'coucou.jpg' }));
  await g.visible(paul, '#btn-send').waitFor();
  await c.etape('Galerie du téléphone : une photo choisie', 2);
  await p.click('#btn-send');
  await g.toast(paul, 'Envoyé');
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).some((x) => x.authorName === 'Paul' && x.type === 'photo'), 'photo de Paul partie');
  await c.etape('« Envoyer »');
  const total = c.etapes.reduce((n, e) => n + e.touchers, 0);
  const tapes = c.etapes.reduce((n, e) => n + e.caracteres, 0);
  console.log(`TOTAL ${total} touchers, ${tapes} caractères tapés`);
  if (CAPTURES) fs.writeFileSync(path.join(CAPTURES, 'etapes.json'), JSON.stringify({ total, tapes, etapes: c.etapes }, null, 1));
  // Garde-fou : 27 touchers et 29 caractères le 28/11 ; 21 touchers le 03/12 (le bouton de l'e-mail connecte et fait
  // entrer dans la famille) ; 22 le 14/12 (« Se connecter » touché sur la page du lien : les messageries qui ouvrent
  // chaque lien pour le vérifier l'useraient sinon, essai réel de Tanguy). Un chemin plus long doit être une décision,
  // pas un accident. 23 le 17/12 : « Valider » du code SMS (étape « Confirmez votre numéro », Tanguy).
  // 28 le 30/12 : une question par page dans « Vos informations » (Tanguy, 29/12), donc un « Continuer » par page.
  assert.ok(total <= 28, `le premier contact s'est allongé : ${total} touchers (28 au plus)`);
  // La cloche du nouveau : sa propre arrivée seulement, pas « Julie a rejoint la famille » (elle était là avant lui ;
  // Tanguy, 04/12).
  await p.waitForTimeout(3000); // le petit message « Envoyé » parti
  await p.click('#btn-bell');
  await g.attendreVue(paul, 'view-notifs');
  const cloche = await p.locator('#notifs').innerText();
  assert.match(cloche, /Vous avez rejoint la famille/);
  assert.doesNotMatch(cloche, /Julie a rejoint la famille/);
});
