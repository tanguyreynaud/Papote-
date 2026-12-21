// « Un gros problème avec la tablette ? » (ap59, Tanguy 21/12) : sur la page Aide, trois lignes (écran cassé, ne
// s'allume plus, perdue ou volée) mènent tout droit à la demande à l'équipe, sur le bon sujet. « Elle ne s'allume
// plus » montre d'abord les deux gestes à faire sur place. Vraie bulle de main (vitrine/chat-support.js et
// chat-declaration.js) ; sans papoteChat.contacter (main d'avant), l'assistant reçoit la question toute prête.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const FONCTIONS = process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions');
const VITRINE = process.env.PAPOTE_VITRINE || path.join(FONCTIONS, '..', 'vitrine');
const API = 'https://europe-west1-papote-famille.cloudfunctions.net/';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };
const code = (f) => fs.readFileSync(path.join(VITRINE, f), 'utf8');
const AVEC_CONTACTER = fs.existsSync(path.join(VITRINE, 'chat-support.js')) && /contacter: function/.test(code('chat-support.js'));
const SANS = AVEC_CONTACTER ? false : 'main n\'a pas encore papoteChat.contacter (PAPOTE_VITRINE pour l\'essayer avant)';
if (SANS) console.log(`# NON COUVERT : ${SANS}`);

banc.brancher();

async function bulle(t) {
  const questions = [];
  await t.context.route('https://mapapote.fr/chat-support.js', (r) => r.fulfill({
    status: 200, headers: { 'content-type': 'text/javascript' },
    body: code('chat-support.js').replace("'app.mapapote.fr']", "'app.mapapote.fr', 'localhost']"),
  }));
  await t.context.route('https://mapapote.fr/chat-declaration.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: code('chat-declaration.js') }));
  await t.context.route(`${API}supportChat`, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    try { questions.push(JSON.parse(r.request().postData())); } catch (e) { /* rien */ }
    return r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ reponse: 'Bonjour, je vous aide.' }) });
  });
  return questions;
}

async function pageAide(julie) {
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  await julie.page.locator('[data-gros-pb="ecran"]').waitFor({ state: 'visible' });
}
const capture = async (t, nom) => {
  if (!process.env.CAP_DIR) return;
  await t.page.waitForTimeout(700);
  await t.page.screenshot({ path: path.join(process.env.CAP_DIR, `${nom}.png`) });
};

test('Aide : « Écran cassé » ouvre la demande à l\'équipe sur ce sujet ; « Elle ne s\'allume plus » : deux gestes, puis la demande', { skip: SANS }, async () => {
  const julie = await banc.telephone('Julie');
  await bulle(julie);
  await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  await pageAide(julie);
  await capture(julie, 'aide-apres');
  await julie.page.click('[data-gros-pb="ecran"]');
  await julie.page.locator('.ps-decl').waitFor({ state: 'visible' });
  assert.match(await julie.page.locator('.ps-decl').innerText(), /Écran fissuré ou cassé/);
  await julie.page.waitForTimeout(2500);
  assert.strictEqual(await julie.page.locator('.ps-decl').count(), 1, 'la demande reste à l\'écran');
  await capture(julie, 'aide-ecran-demande');
  await julie.page.evaluate(() => window.papoteChat.fermer());
  await julie.page.locator('.ps-panneau.ps-ouvert').waitFor({ state: 'detached' }).catch(() => {});
  await julie.page.waitForTimeout(800);

  await julie.page.click('[data-gros-pb="allume"]');
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /La tablette ne s’allume plus \?/);
  assert.match(texte, /chargeur et attendez 30 minutes/);
  assert.match(texte, /3 secondes sur le bouton d’allumage/);
  assert.strictEqual(await julie.page.locator('.dialog .dialog-etapes li').count(), 2, 'deux gestes numérotés');
  await capture(julie, 'aide-allume-fenetre');
  await g.repondre(julie, 'Prévenir l’équipe');
  await julie.page.locator('.ps-decl').waitFor({ state: 'visible' });
  assert.match(await julie.page.locator('.ps-decl').innerText(), /Panne/);
});

test('Aide, « Elle ne s\'allume plus » puis « Fermer » : rien d\'autre ne s\'ouvre', async () => {
  const julie = await banc.telephone('Julie');
  await g.familleInstallee(julie, { email: 'julie2@exemple.fr', prenom: 'Julie' });
  await pageAide(julie);
  await julie.page.click('[data-gros-pb="allume"]');
  await g.texteFenetre(julie);
  await g.repondre(julie, 'Fermer');
  assert.strictEqual(await g.fenetresOuvertes(julie), 0);
  assert.ok(!(await julie.page.locator('.ps-panneau.ps-ouvert').count()), 'pas de chat ouvert');
});

// Relecture (21/12) : le sujet choisi tout droit ne joue qu'une fois. Passé à un autre sujet par « Changer », la
// demande est retrouvée telle quelle à la réouverture de la bulle.
test('Aide : « Écran cassé », puis « Changer » pour « Tablette abîmée » ; bulle fermée et rouverte : la demande reste sur « Tablette abîmée »', { skip: SANS }, async () => {
  const julie = await banc.telephone('Julie');
  await bulle(julie);
  await g.familleInstallee(julie, { email: 'julie3@exemple.fr', prenom: 'Julie' });
  await pageAide(julie);
  await julie.page.click('[data-gros-pb="ecran"]');
  const carte = julie.page.locator('.ps-decl');
  await carte.waitFor({ state: 'visible' });
  await carte.getByRole('button', { name: 'Changer' }).click();
  await carte.getByRole('button', { name: /Tablette abîmée/ }).click();
  await julie.page.waitForFunction(() => /Tablette abîmée/.test(document.querySelector('.ps-decl')?.innerText || ''));
  await julie.page.evaluate(() => window.papoteChat.fermer());
  await julie.page.waitForTimeout(800);
  await julie.page.click('#support-assistant');
  await carte.waitFor({ state: 'visible' });
  const texte = await carte.innerText();
  assert.match(texte, /Tablette abîmée/);
  assert.doesNotMatch(texte, /Écran fissuré ou cassé/);
});
