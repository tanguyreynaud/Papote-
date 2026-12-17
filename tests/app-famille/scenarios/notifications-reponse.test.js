// « Recevoir les appels » touché, rien ne se passait (téléphone de la maman de Tanguy, 13/12). Chaque issue de la
// demande d'autorisation se voit maintenant : question jamais affichée (Chrome la cache après plusieurs « Non »),
// fenêtre fermée sans choisir, inscription du téléphone ratée. Et « Réessayer » relance la demande.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

// Navigateur où les notifications sont possibles. mode : 'muet' (la question n'arrive jamais), 'ferme' (fenêtre
// fermée sans choisir), 'oui' ; jetonRate : le service de Google ne donne pas de jeton.
async function navigateur(t, mode, jetonRate = false) {
  await t.context.route('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging.js', (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' },
    body: `export async function isSupported() { return true; }
      export function getMessaging() { return {}; }
      export async function getToken() { if (globalThis.__jetonRate) throw new Error('push service error'); return 'jeton-web-reponse-${'r'.repeat(40)}'; }`,
  }));
  await t.context.addInitScript(({ mode, jetonRate }) => {
    window.__demandes = 0;
    window.__mode = mode;
    globalThis.__jetonRate = jetonRate;
    class Notif {
      static get permission() { return localStorage.getItem('test.permission') || 'default'; }
      static requestPermission() {
        window.__demandes++;
        if (window.__mode === 'muet') return new Promise(() => {});
        return new Promise((ok) => setTimeout(() => {
          if (window.__mode === 'oui') localStorage.setItem('test.permission', 'granted');
          ok(window.__mode === 'oui' ? 'granted' : 'default');
        }, 300));
      }
    }
    window.Notification = Notif;
  }, { mode, jetonRate });
}

const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

async function carteVisible(t) {
  await t.page.waitForFunction(() => {
    const c = document.getElementById('push-nudge');
    return c && !c.hidden;
  }, null, { timeout: 15000 });
}

test('Question jamais affichée par le téléphone : au bout de quelques secondes, où les autoriser + Réessayer', async () => {
  const julie = await banc.telephone('Julie');
  await navigateur(julie, 'muet');
  await g.familleInstallee(julie, { email: 'julie-rep1@exemple.fr', prenom: 'Julie' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await carteVisible(julie);
  await julie.page.evaluate(() => document.getElementById('push-nudge').click());
  assert.strictEqual(await julie.page.locator('#push-nudge').getAttribute('aria-busy'), 'true', 'la carte pâlit tout de suite');
  await fenetre(julie).waitFor({ state: 'visible', timeout: 10000 });
  const texte = await fenetre(julie).innerText();
  assert.match(texte, /Autoriser les notifications/);
  assert.match(texte, /n'a pas affiché la demande/);
  assert.doesNotMatch(texte, /Gérer/, 'jamais un bouton qui n\'existe peut-être pas');
  assert.strictEqual(await julie.page.locator('#push-nudge').getAttribute('aria-busy'), null, 'la carte redevient touchable');
  // Réessayer : la demande repart (pendant le toucher), et la carte se retouche aussi.
  await julie.page.waitForTimeout(600);
  await fenetre(julie).getByRole('button', { name: 'Réessayer' }).click();
  await julie.page.waitForFunction(() => window.__demandes === 2);
  // Le téléphone répond enfin « Autoriser » : la fenêtre se ferme, message de réussite.
  await julie.page.evaluate(() => { window.__mode = 'oui'; });
  await julie.page.waitForTimeout(7000); // la 2e attente se termine sur la fenêtre
  await fenetre(julie).getByRole('button', { name: 'Réessayer' }).click();
  await g.toast(julie, 'Notifications activées');
  // Autorisées : la carte ne redemande plus rien, elle suit l'essai de sonnerie parti tout seul (Tanguy 17/12).
  await julie.page.waitForFunction(() => ['essai', 'muet', 'pas-parti'].includes(document.getElementById('push-nudge').dataset.etat));
});

test('Fenêtre du téléphone fermée sans choisir : la marche à suivre s\'affiche aussitôt', async () => {
  const julie = await banc.telephone('Julie');
  await navigateur(julie, 'ferme');
  await g.familleInstallee(julie, { email: 'julie-rep2@exemple.fr', prenom: 'Julie' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await carteVisible(julie);
  await julie.page.evaluate(() => document.getElementById('push-nudge').click());
  await fenetre(julie).waitFor({ state: 'visible', timeout: 3000 });
  assert.match(await fenetre(julie).innerText(), /pas encore autorisées/);
  assert.strictEqual(await julie.page.evaluate(() => window.__demandes), 1);
});

test('Autorisées mais inscription ratée : « Presque fini » + Réessayer, pas de faux « activées »', async () => {
  const julie = await banc.telephone('Julie');
  await navigateur(julie, 'oui', true);
  await g.familleInstallee(julie, { email: 'julie-rep3@exemple.fr', prenom: 'Julie' });
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await carteVisible(julie);
  await julie.page.evaluate(() => document.getElementById('push-nudge').click());
  await fenetre(julie).waitFor({ state: 'visible', timeout: 10000 });
  assert.match(await fenetre(julie).innerText(), /Presque fini/);
  assert.ok(!(await julie.page.evaluate(() => (window.__toastsVus || []).some((v) => /Notifications activées/.test(v.texte)))), 'pas de faux succès');
  // Le réseau revient : Réessayer range le jeton.
  await julie.page.evaluate(() => { globalThis.__jetonRate = false; });
  await julie.page.waitForTimeout(600);
  await fenetre(julie).getByRole('button', { name: 'Réessayer' }).click();
  await g.toast(julie, 'Notifications activées');
});
