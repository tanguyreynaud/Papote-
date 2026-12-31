// 5e passe clavier ouvert (10/12) : ce que fait VRAIMENT le clavier d'un téléphone dans un champ, au-delà de la
// place qu'il prend (essais clavier-haut et clavier-bas) :
// - le mot en cours (souligné par le clavier d'Android, ou la dictée) : l'appli ne récrit pas le champ pendant ce
//   temps (code famille, code de commande, prénom), sinon le clavier perd le fil (lettres en double sur Samsung) ;
// - le collage : un texte collé avec des mots autour (code à 6 chiffres, code famille, lien de connexion, code
//   postal, numéro « +33 (0)6 … », mot de passe du Wi-Fi avec une espace au bout) donne ce qu'il faut ;
// - un appel qui arrive pendant qu'on écrit à l'assistant : l'écran d'appel n'est plus caché dessous.
// Les vrais claviers (Gboard, Samsung) n'existent pas dans un moteur d'essai : le mot souligné est fait par
// Input.imeSetComposition (Chromium), le collage par Input.insertText, qui suivent les mêmes règles (longueur max).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
const tablette = require('../tablette');
banc.brancher();

const TEL = { largeur: 412, hauteur: 915, reste: 340 };
const telephone = async (nom) => {
  const t = await banc.telephone(nom, { largeur: TEL.largeur, hauteur: TEL.hauteur, android: true });
  t.largeur = TEL.largeur; t.hauteur = TEL.hauteur; t.reste = TEL.reste;
  return t;
};
const iphoneInstalle = (t) => t.context.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', configurable: true });
  Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
});
/** Colle un texte dans le champ qui a la main (comme le presse-papiers : la longueur max du champ s'applique). */
const coller = async (t, texte) => (await t.context.newCDPSession(t.page)).send('Input.insertText', { text: texte });
/** Compte les fois où l'appli récrit le champ pendant que le clavier tient un mot. */
const espionRecriture = (p, sel) => p.evaluate((s) => {
  const el = document.querySelector(s);
  window.__recrit = 0;
  let compose = false;
  el.addEventListener('compositionstart', () => { compose = true; });
  el.addEventListener('compositionend', () => { compose = false; });
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(el, 'value', { configurable: true, get() { return proto.get.call(el); }, set(v) { if (compose) window.__recrit++; proto.set.call(el, v); } });
}, sel);

test('Code famille : rien n\'est récrit pendant le mot souligné, mise en forme à la fin, curseur gardé, code collé avec des mots', async () => {
  const paul = await telephone('Paul (saisies)');
  const p = paul.page;
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  await g.seConnecter(paul, 'paul.saisies@exemple.fr');
  await g.attendreVue(paul, 'view-moi');
  await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme' });
  await p.locator('#join-code').waitFor({ state: 'visible' });
  await p.locator('#join-code').tap();
  await espionRecriture(p, '#join-code');
  const cdp = await paul.context.newCDPSession(p);
  // Le clavier Samsung compose tout le code comme un mot, en minuscules.
  for (const mot of ['a', 'ab', 'abc', 'abcd', 'abcd1', 'abcd12', 'abcd123', 'abcd1234']) {
    await cdp.send('Input.imeSetComposition', { text: mot, selectionStart: mot.length, selectionEnd: mot.length });
  }
  assert.strictEqual(await p.evaluate(() => window.__recrit), 0, 'le champ est récrit pendant que le clavier tient le mot (lettres en double sur Samsung)');
  await cdp.send('Input.insertText', { text: 'abcd1234' }); // le mot est validé
  await p.waitForTimeout(100);
  assert.strictEqual(await p.inputValue('#join-code'), 'ABCD-1234', 'mis en forme une fois le mot validé');

  // Une lettre corrigée au milieu : le curseur reste à sa place.
  await p.evaluate(() => { const e = document.getElementById('join-code'); e.setSelectionRange(2, 3); });
  await cdp.send('Input.insertText', { text: 'x' });
  await p.waitForTimeout(50);
  const apres = await p.evaluate(() => { const e = document.getElementById('join-code'); return [e.value, e.selectionStart]; });
  assert.deepStrictEqual(apres, ['ABXD-1234', 3], 'lettre corrigée au milieu : le curseur reste juste après elle');

  // Collé depuis un SMS ou un e-mail, avec des mots autour.
  await p.fill('#join-code', '');
  await coller(paul, 'Code famille : abcd-1234, à bientôt');
  await p.waitForTimeout(50);
  assert.strictEqual(await p.inputValue('#join-code'), 'ABCD-1234', 'code famille collé avec des mots autour');
});

test('Collage : code à 6 chiffres, lien de connexion, numéro « +33 (0)6 », « 0033 », code postal avec espace', async () => {
  // Code à 6 chiffres (appli installée sur iPhone) collé depuis l'e-mail, avec la phrase autour.
  const lea = await telephone('Léa (collage)');
  await iphoneInstalle(lea);
  await g.ouvrir(lea);
  await g.attendreVue(lea, 'view-login');
  await lea.page.fill('#login-email', 'lea.collage@exemple.fr');
  await lea.page.click('#btn-email');
  await g.attendreVue(lea, 'view-code');
  const code = await g.attendreBase(async () => g.codeRecu('lea.collage@exemple.fr'), 'code reçu');
  await lea.page.locator('#login-code').tap();
  await coller(lea, `Votre code du 10/12 : ${code.slice(0, 3)} ${code.slice(3)} (valable 15 minutes)`);
  await g.attendreVue(lea, 'view-moi', 20_000);

  // Numéro collé d'une signature d'e-mail, puis d'un annuaire.
  const p = lea.page;
  await p.fill('#moi-prenom', 'Léa');
  await g.moiSuite(lea);
  await p.click('#moi-sans');
  await g.moiPage(lea, 'tel');
  for (const [colle, attendu] of [['+33 (0)6 12 34 56 78', '+33612345678'], ['0033 6 12 34 56 78', '+33612345678'], ['06 12 34 56 78', '0612345678']]) {
    await p.fill('#moi-tel', '');
    await p.locator('#moi-tel').tap();
    await coller(lea, colle);
    await p.waitForTimeout(50);
    assert.strictEqual(await p.inputValue('#moi-tel'), attendu, `numéro collé « ${colle} »`);
  }

  // Lien de connexion collé avec du texte autour (appli installée, sans code).
  const zoe = await telephone('Zoé (collage)');
  await iphoneInstalle(zoe);
  await g.sansCode(zoe);
  await g.ouvrir(zoe);
  await g.attendreVue(zoe, 'view-login');
  await zoe.page.fill('#login-email', 'zoe.collage@exemple.fr');
  await zoe.page.click('#btn-email');
  await zoe.page.locator('#form-paste-link').waitFor({ state: 'visible' });
  const codes = await g.attendreBase(async () => { const c = await g.codesEmail('zoe.collage@exemple.fr'); return c.length ? c : null; }, 'lien reçu');
  const lien = g.adresseDuLienMail(codes[codes.length - 1]);
  await zoe.page.locator('#paste-link').tap();
  await coller(zoe, `Lien : ${lien}.`);
  await zoe.page.locator('#form-paste-link button[type=submit]').tap();
  await g.attendreVue(zoe, 'view-moi', 20_000);
});

test('Collage : code postal de la météo « 07 200 », mot de passe du Wi-Fi avec une espace au bout', async () => {
  const julie = await telephone('Julie (collage)');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.collage@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'settings');
  await p.locator('#meteo-card').scrollIntoViewIfNeeded();
  await p.click('#meteo-card .setting-modify');
  await p.locator('#meteo-ville').waitFor({ state: 'visible' });
  await p.locator('#meteo-ville').tap();
  await coller(julie, '07 200');
  await p.waitForTimeout(50);
  assert.strictEqual(await p.inputValue('#meteo-ville'), '07200', 'code postal collé avec une espace');
  await p.waitForTimeout(600);
  await p.click('[data-reglage="meteo-card"] .setting-cancel');
  await p.locator('.dialog-back').waitFor({ state: 'detached' });

  const tab = (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
  await banc.s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: banc.s.Timestamp.now(), wifi: { ssid: 'Livebox-Emma' } });
  await p.locator('#wifi-current', { hasText: 'Livebox-Emma' }).waitFor();
  await p.click('#wifi-modify');
  const scan = await g.attendreBase(async () => (await g.liste(`families/${fid}/commands`)).find((c) => c.type === 'wifiScan' && c.state === 'pending'), 'ordre wifiScan');
  await banc.s.db.doc(`families/${fid}/commands/${scan.id}`).update({ state: 'done', doneAt: banc.s.Timestamp.now(), reseaux: [{ ssid: 'Freebox-Jardin', security: 'wpa2', signal: 3 }] });
  const ligne = p.locator('#wifi-list .wifi-item', { hasText: 'Freebox-Jardin' });
  await ligne.locator('.wifi-choice').click();
  const champ = ligne.locator('input.mdp-wifi');
  await champ.waitFor();
  await champ.tap();
  await champ.evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', ' mon mot de passe\n');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  assert.strictEqual(await champ.inputValue(), 'mon mot de passe', 'espace et retour à la ligne collés autour du mot de passe retirés, espaces du milieu gardées');

  // 6e passe : pas un champ « mot de passe » (le gestionnaire du téléphone proposait de l'enregistrer pour le site),
  // mais caché par des points ; « Afficher » le montre sans faire partir le clavier.
  assert.strictEqual(await champ.getAttribute('type'), 'text', 'jamais type=password : le gestionnaire de mots de passe du téléphone ne se réveille pas');
  const masque = () => champ.evaluate((el) => getComputedStyle(el).webkitTextSecurity);
  assert.strictEqual(await masque(), 'disc', 'mot de passe caché par des points');
  await ligne.locator('.mdp-voir').tap();
  assert.strictEqual(await masque(), 'none', '« Afficher » montre le mot de passe');
  assert.strictEqual(await ligne.locator('.mdp-voir').innerText(), 'Cacher');
  assert.ok(await champ.evaluate((el) => document.activeElement === el), 'le champ garde la main (le clavier reste ouvert)');
});

// ---------- 6e passe : saisie automatique, correcteur, majuscule automatique ----------
// Aucun moteur d'essai n'a de vrai clavier ni de saisie automatique : ce sont les consignes données au clavier et au
// navigateur par chaque champ qui sont vérifiées.
test('Chaque champ dit au clavier ce qu\'il faut : majuscule, correcteur, saisie automatique', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'web', 'index.html'), 'utf8');
  const champ = (id) => {
    const m = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`));
    assert.ok(m, `champ ${id} trouvé`);
    const attr = (a) => (m[0].match(new RegExp(` ${a}="([^"]*)"`)) || [])[1];
    return attr;
  };
  // Prénoms et noms : une majuscule à chaque mot (« Mamie Emma »), le correcteur ne change pas un prénom rare.
  for (const id of ['moi-prenom', 'my-name', 'nom-prepare-input', 'family-name', 'bday-name']) {
    const a = champ(id);
    assert.deepStrictEqual([a('autocapitalize'), a('autocorrect'), a('spellcheck')], ['words', 'off', 'false'], `${id} : majuscule à chaque mot, sans correcteur`);
  }
  // Le nom de Mamie, le prénom d'un anniversaire, la ville de la météo : pas ceux de la personne qui tient le téléphone.
  for (const id of ['nom-prepare-input', 'family-name', 'bday-name', 'meteo-ville', 'bday-year', 'post-text', 'rem-title']) {
    assert.strictEqual(champ(id)('autocomplete'), 'off', `${id} : pas de saisie automatique avec les données de la personne`);
  }
  // Ce que la personne remplit pour elle-même : la saisie automatique aide.
  assert.strictEqual(champ('moi-prenom')('autocomplete'), 'given-name');
  assert.strictEqual(champ('moi-tel')('autocomplete'), 'tel');
  assert.strictEqual(champ('login-email')('autocomplete'), 'email');
  assert.strictEqual(champ('login-code')('autocomplete'), 'one-time-code');
  // Codes et liens : jamais une lettre changée par le correcteur.
  for (const id of ['join-code', 'paste-link', 'login-code']) assert.strictEqual(champ(id)('autocorrect'), 'off', `${id} : sans correcteur`);
  for (const m of html.match(/<input class="order-code"[^>]*>/g)) assert.match(m, /autocorrect="off"/, 'code de commande sans correcteur');
  // L'année : plus un champ « nombre » (une virgule du pavé Samsung le rendait vide sans rien dire).
  assert.strictEqual(champ('bday-year')('type'), undefined);
  assert.strictEqual(champ('bday-year')('inputmode'), 'numeric');
});

test('Anniversaire : une année mal tapée est signalée sous Jour / Mois / Année, l\'erreur part quand on corrige', async () => {
  const julie = await telephone('Julie (année)');
  const { fid } = await g.familleInstallee(julie, { email: 'julie.annee@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await g.ouvrirTuile(julie, 'anniversaires');
  await p.click('#add-birthday');
  await p.locator('#sheet-reminder').waitFor({ state: 'visible' });
  await p.fill('#bday-name', 'Léa');
  await p.selectOption('#bday-day', '12');
  await p.selectOption('#bday-month', '3');
  // Virgule du pavé numérique de Samsung : avant, le champ « nombre » la rendait vide et l'anniversaire partait sans année.
  await p.locator('#bday-year').tap();
  await coller(julie, '1950,5');
  await p.locator('#btn-reminder').tap();
  const erreur = p.locator('#rem-error', { hasText: 'L\'année ne semble pas juste' });
  await erreur.waitFor();
  assert.ok(await p.evaluate(() => document.querySelector('.bday-date').nextElementSibling?.id === 'rem-error'), 'message juste sous Jour / Mois / Année, pas sous le bouton');
  assert.ok(!(await g.liste(`families/${fid}/birthdays`)).some((x) => x.name === 'Léa'), 'rien enregistré sans l\'année');
  await p.fill('#bday-year', '1950');
  assert.ok(await erreur.isHidden(), 'le message part dès qu\'on corrige');
  await p.locator('#btn-reminder').tap();
  const b = await g.attendreBase(async () => (await g.liste(`families/${fid}/birthdays`)).find((x) => x.name === 'Léa'), 'anniversaire enregistré');
  assert.strictEqual(b.year, 1950);
});

// ---------- L'assistant ouvert quand Mamie appelle ----------
const VITRINE = process.env.PAPOTE_VITRINE || path.join(__dirname, '..', '.fonctions', 'vitrine');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };

test('On écrit à l\'assistant, Mamie appelle : l\'écran d\'appel n\'est plus caché, l\'assistant revient avec le texte après l\'appel', async () => {
  const julie = await telephone('Julie (assistant)');
  const code = fs.readFileSync(path.join(VITRINE, 'chat-support.js'), 'utf8');
  await julie.context.route('https://mapapote.fr/chat-support.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' },
    body: code.replace("'app.mapapote.fr']", "'app.mapapote.fr', 'localhost']") }));
  await julie.context.route('https://mapapote.fr/chat-declaration.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: '' }));
  await julie.context.route(/supportChat/, (r) => (r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: CORS })
    : r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ reponse: 'Bonjour.' }) })));
  const { fid, tab } = await g.familleInstallee(julie, { email: 'julie.assistant.appel@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie.assistant.appel@exemple.fr').id;
  const p = julie.page;
  await p.click('#nav-aide');
  await g.attendreVue(julie, 'view-support');
  await p.click('#support-assistant');
  await p.locator('.ps-panneau.ps-ouvert').waitFor();
  const zone = p.locator('.ps-saisie textarea');
  await zone.tap();
  await p.setViewportSize({ width: TEL.largeur, height: TEL.reste });
  await zone.pressSequentially('La tablette ne sonne');
  await p.setViewportSize({ width: TEL.largeur, height: TEL.hauteur });

  const mamie = await tablette.ouvrir(fid, tab);
  await tablette.appeler(mamie, { vers: uid });
  await p.locator('#incoming').waitFor({ state: 'visible' });
  await p.waitForTimeout(400);
  // « Répondre » et « Refuser » sont vraiment sous le doigt (rien par-dessus).
  for (const sel of ['#incoming-answer', '#incoming-decline']) {
    const dessus = await p.evaluate((s) => {
      const b = document.querySelector(s); const r = b.getBoundingClientRect();
      const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return x && (x === b || b.contains(x)) ? '' : `${x?.tagName}.${x?.className}`;
    }, sel);
    assert.strictEqual(dessus, '', `${sel} caché par ${dessus} (l'assistant restait par-dessus l'écran d'appel)`);
  }
  await p.click('#incoming-decline');
  await p.locator('#incoming').waitFor({ state: 'hidden' });
  await p.locator('.ps-panneau.ps-ouvert').waitFor({ timeout: 3000 });
  assert.strictEqual(await zone.inputValue(), 'La tablette ne sonne', 'le texte commencé est toujours là');
  await mamie.arreterRelais();
});

test('Adresse sans « @ », champ vide : un message Papote sous le champ, jamais la bulle du navigateur', async () => {
  const paul = await telephone('Paul (bulle)');
  const p = paul.page;
  await g.ouvrir(paul);
  await g.attendreVue(paul, 'view-login');
  await p.evaluate(() => {
    window.__bulles = 0;
    document.getElementById('login-email').addEventListener('invalid', (e) => { if (!e.defaultPrevented) window.__bulles++; });
  });
  await p.locator('#login-email').tap();
  await p.locator('#btn-email').tap();
  await p.locator('#login-error', { hasText: 'Indiquez une adresse e-mail' }).waitFor({ timeout: 3000 });
  await p.locator('#login-email').pressSequentially('paul.gmail.com');
  assert.ok(await p.locator('#login-error').isHidden(), 'le message part dès qu\'on écrit');
  await p.locator('#btn-email').tap();
  await p.locator('#login-error', { hasText: "n'est pas complète" }).waitFor({ timeout: 3000 });
  assert.strictEqual(await p.evaluate(() => window.__bulles), 0, 'la bulle du navigateur s\'est montrée');
  assert.strictEqual(await p.evaluate(() => document.querySelectorAll('#view-login .error:not([hidden])').length), 1, 'un seul message');
});
