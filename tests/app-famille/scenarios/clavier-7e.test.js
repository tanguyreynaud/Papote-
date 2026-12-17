// 7e passe clavier ouvert (10/12) :
// - demande guidée du chat d'aide (chat-declaration.js de main) : « Envoyer la demande » part au PREMIER toucher, le
//   champ « Dites-nous en quelques mots » garde la main pendant le toucher, puis le clavier se range (comme « Envoyer ») ;
// - connexion : « Vouliez-vous dire … ? » s'ouvre sous l'adresse pendant la frappe ; « Recevoir le lien » reste
//   au-dessus du clavier (avant : poussé dessous) ;
// - texte collé plus long que le champ (message 160, légende 60) : le navigateur coupait la fin sans rien dire.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
banc.brancher();

const TELEPHONES = [{ largeur: 412, hauteur: 915, reste: 340 }, { largeur: 360, hauteur: 740, reste: 290 }];
const telephone = async (nom, tel = TELEPHONES[0]) => {
  const t = await banc.telephone(nom, { largeur: tel.largeur, hauteur: tel.hauteur, android: true });
  t.largeur = tel.largeur; t.hauteur = tel.hauteur; t.reste = tel.reste;
  return t;
};
const coller = async (t, texte) => (await t.context.newCDPSession(t.page)).send('Input.insertText', { text: texte });
const FONCTIONS = process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions');
const VITRINE = process.env.PAPOTE_VITRINE || path.join(FONCTIONS, '..', 'vitrine');
const API = 'https://europe-west1-papote-famille.cloudfunctions.net/';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };
const SANS = fs.existsSync(path.join(VITRINE, 'chat-declaration.js')) ? false : 'main n\'a pas vitrine/chat-declaration.js';

test('Demande guidée du chat, clavier ouvert : « Envoyer la demande » part au premier toucher, le champ garde la main pendant le toucher', { skip: SANS }, async () => {
  const julie = await telephone('Julie (demande)');
  const code = (f) => fs.readFileSync(path.join(VITRINE, f), 'utf8');
  await julie.context.route('https://mapapote.fr/chat-support.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: code('chat-support.js').replace("'app.mapapote.fr']", "'app.mapapote.fr', 'localhost']") }));
  await julie.context.route('https://mapapote.fr/chat-declaration.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: code('chat-declaration.js') }));
  await julie.context.route(`${API}supportChat`, (r) => (r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: CORS })
    : r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ reponse: 'Remplissez la petite demande juste en dessous.', contact: true }) })));
  const envois = [];
  await julie.context.route(`${API}declarationChat`, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    envois.push(JSON.parse(r.request().postData()));
    return r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: '{"ok":true}' });
  });
  await g.familleInstallee(julie, { email: 'julie.demande7@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.click('#nav-aide');
  await g.attendreVue(julie, 'view-support');
  await p.click('#support-assistant');
  await p.locator('.ps-saisie textarea').fill('Autre chose à signaler');
  await p.locator('.ps-saisie textarea').press('Enter');
  await p.locator('.ps-contacter').click();
  await p.locator('.ps-decl').waitFor({ state: 'visible' });
  await p.locator('.ps-decl .ps-d-autre').click();
  const groupes = await p.locator('.ps-decl .ps-d-choix').count();
  for (let i = 0; i < groupes; i++) await p.locator('.ps-decl .ps-d-choix').nth(i).locator('button').first().click();
  const champ = '.ps-decl textarea';
  const defauts = await g.clavierHaut(julie, 'Demande guidée', champ, '.ps-panneau', { marge: 20 });
  assert.deepStrictEqual(defauts.filter((d) => !/barre du bas/.test(d)), [], defauts.join('\n'));
  await p.locator(champ).pressSequentially('Elle reste noire');
  await p.evaluate((c) => { document.querySelector('.ps-d-envoyer').addEventListener('click', () => { window.__main = document.activeElement === document.querySelector(c); }); }, champ);
  await p.locator('.ps-d-envoyer').scrollIntoViewIfNeeded();
  await p.locator('.ps-d-envoyer').tap(); // UN seul toucher
  await g.attendreBase(async () => envois.length === 1, 'demande partie au premier toucher');
  assert.strictEqual(envois[0].message, 'Elle reste noire');
  assert.strictEqual(await p.evaluate(() => window.__main), true, 'le champ garde la main pendant le toucher (rien ne bouge sous le doigt)');
  await p.waitForTimeout(200);
  assert.strictEqual(await p.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'), false, 'demande partie : le clavier se range');
});

for (const tel of TELEPHONES) {
  test(`Connexion (${tel.largeur} × ${tel.hauteur}), clavier ouvert : « Vouliez-vous dire … ? » ne pousse pas « Recevoir le lien » sous le clavier`, async () => {
    const paul = await telephone('Paul (faute)', tel);
    const p = paul.page;
    await g.ouvrir(paul);
    await g.attendreVue(paul, 'view-login');
    await p.locator('#login-email').scrollIntoViewIfNeeded();
    await p.locator('#login-email').tap();
    await p.setViewportSize({ width: tel.largeur, height: tel.reste });
    await p.waitForTimeout(500);
    await p.locator('#login-email').pressSequentially('paul@gmial.com');
    await p.locator('.mel-suggestion:not([hidden])').waitFor();
    await p.waitForTimeout(500);
    const etat = await p.evaluate(() => {
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      const b = document.querySelector('.mel-suggestion button').getBoundingClientRect();
      return { bouton: Math.round(r('btn-email').bottom), champ: Math.round(r('login-email').top), corriger: Math.round(b.bottom), ecran: innerHeight, main: document.activeElement.id };
    });
    assert.strictEqual(etat.main, 'login-email', 'on écrit toujours dans le champ');
    assert.ok(etat.bouton <= etat.ecran, `« Recevoir le lien » sous le clavier (bas à ${etat.bouton} px, ${etat.ecran} px visibles)`);
    assert.ok(etat.champ >= 0 && etat.corriger <= etat.ecran, `l'adresse et « Corriger » restent à l'écran (${JSON.stringify(etat)})`);
  });
}

test('Texte collé trop long (message 160, légende 60) : le proche est prévenu, le début reste dans le champ', async () => {
  const julie = await telephone('Julie (collage long)');
  await g.familleInstallee(julie, { email: 'julie.colle7@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  const long = 'Coucou Mamie, on a passé une très belle journée au bord de la mer avec les enfants, ils ont fait des châteaux de sable toute l\'après-midi et ont mangé une glace. Gros bisous !';
  await g.ouvrirTuile(julie, 'messages');
  await p.locator('#message-text').tap();
  await coller(julie, long);
  await g.toast(julie, 'seuls les 160 premiers caractères sont gardés');
  assert.strictEqual(await p.inputValue('#message-text'), long.slice(0, 160));
  // Un texte court collé, ou une lettre tapée au bout : rien n'est dit.
  await p.fill('#message-text', '');
  await p.waitForFunction(() => document.getElementById('toast').hidden, null, { timeout: 5000 }); // le message précédent est reparti
  await coller(julie, 'Bisous');
  await p.waitForTimeout(400);
  assert.ok(await p.evaluate(() => document.getElementById('toast').hidden), 'texte court collé : aucun message');
  await p.fill('#message-text', '');
  await p.evaluate(() => document.activeElement.blur());
  await p.click('#view-messages .back');
  await g.attendreVue(julie, 'view-home');

  await g.ouvrirTuile(julie, 'photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-photo-gallery', await g.photo({ texte: 'Plage' }));
  await g.visible(julie, '#btn-send').waitFor();
  await p.locator('#post-text').tap();
  await coller(julie, long);
  await g.toast(julie, 'seuls les 60 premiers caractères sont gardés');
  assert.strictEqual(await p.inputValue('#post-text'), long.slice(0, 60));
});
