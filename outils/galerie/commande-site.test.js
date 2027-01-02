// Parcours de commande du site (vitrine/commande.html puis merci.html) sur téléphone, avec ce qui se passe
// APRÈS « Payer » : la galerie coupe la fonction commander (réponse 204), donc ni le retour depuis Stripe,
// ni les renvois du serveur (?trop=1, commande.html nu, erreur 500), ni le retour sur la page après avoir payé
// n'étaient rejoués. Ici, un faux « commander » et une fausse page Stripe les rejouent ; rien ne part sur internet.
//
// S1 à S8 : les défauts de l'audit du 11/11 (audit/commande-site-11-11.md), corrigés le même jour.
//
// Lancer : node --test outils/galerie/commande-site.test.js   (playwright installé, NODE_PATH si global)
//          CAPTURES=dossier pour garder une image de chaque constat.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const http = require('http');
const { chromium, webkit } = require('playwright');
const { servir, RACINE } = require('./commun');
const vitrine = require('./vitrine');

const TELEPHONES = [
  { nom: 'petit téléphone (320 px)', width: 320, height: 568, mobile: true },
  { nom: 'téléphone Android courant (360 px)', width: 360, height: 740, mobile: true },
  { nom: 'iPhone (390 px)', width: 390, height: 844, mobile: true },
];
const TEL = TELEPHONES[1];
const STRIPE = 'https://checkout.stripe.test/c/pay/cs_test_audit';
const CORS = { 'Access-Control-Allow-Origin': '*' };
// Le vrai serveur répond par un renvoi 303 vers Stripe ; ici une page qui s'y rend aussitôt (un renvoi simulé vers
// un autre site partirait sur le vrai internet).
// Renvoi du serveur (303/302). WebKit ne sait pas simuler un renvoi (« Cannot fulfill with redirect status ») :
// une page qui se remplace aussitôt, comme versStripe. Le navigateur arrive au même endroit.
const WEBKIT = process.env.NAVIGATEUR === 'webkit';
const renvoi = (r, url, status = 303) => (WEBKIT
  ? r.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(url)})</script>` })
  : r.fulfill({ status, headers: { Location: url } }));
const versStripe = (r) => r.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(STRIPE)})</script>` });

let browser, srv;
test.before(async () => {
  browser = await (process.env.NAVIGATEUR === 'webkit' ? webkit : chromium).launch(); // NAVIGATEUR=webkit : moteur de Safari
  srv = await servir(path.join(RACINE, 'vitrine'));
});
test.after(async () => { srv.close(); await browser.close(); });

let nCapture = 0;
async function capture(page, nom) {
  if (!process.env.CAPTURES) return;
  await page.screenshot({ path: path.join(process.env.CAPTURES, `${String(++nCapture).padStart(2, '0')}-${nom}.png`) }).catch(() => {});
}

// commander : ce que fait le faux serveur quand « Payer » est touché.
//   'stripe' (défaut) : renvoie vers la fausse page Stripe ; 'attend' : ne répond pas ; sinon une fonction (route).
async function ouvrir(fichier, { taille = TEL, commander = 'stripe', stock = () => true, session = null } = {}) {
  const appels = [];
  const { ctx, page, erreurs } = await vitrine.ouvrir(browser, srv.url, {
    fichier, session,
    routes: async (p) => {
      await p.route(/\/(stockDisponible|api\/stock)/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify([stock()].map((d) => (typeof d === 'object' ? d : { disponible: d }))[0]) }));
      await p.route('**/commander**', (r) => {
        appels.push(r.request().url());
        // 204 : le navigateur reste sur la page, comme pendant les 2 à 4 secondes d'attente du vrai serveur.
        if (commander === 'attend') return r.fulfill({ status: 204 });
        if (commander === 'stripe') return versStripe(r);
        return commander(r);
      });
      // Fausse page de paiement : « Retour » (cancel_url du serveur) et « Payer » (success_url).
      await p.route(/checkout\.stripe\.test/, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><meta name="viewport" content="width=device-width"><title>Stripe (faux)</title>
          <a id="retour" href="${srv.url}/commande.html?formule=sim">← Papote</a>
          <a id="payer" href="${srv.url}/merci.html?session=cs_test_audit">Payer</a>` }));
      // « / » est servi par la fonction accueil : ici, la page elle-même.
      await p.route(/127\.0\.0\.1:\d+\/\?complet=1/, (r) => renvoi(r, '/accueil.html?complet=1#prevenir', 302).catch(() => {}));
    },
  }, taille);
  return { ctx, page, erreurs, appels };
}

async function remplir(page, { nom = 'Marie Dupont', email = 'marie@exemple.fr', proche = 'Mamie Emma' } = {}) {
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await page.fill('#proche-nom', proche);
  await page.locator('#points .point:not(.fantome)').first().click();
  await page.fill('#destinataire', nom);
  await page.fill('#email', email);
  await page.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false');
}

// « Payer », puis « Oui, payer » dans la fenêtre « C'est bien votre e-mail ? », qui attend 2,5 s (Tanguy, 31/12).
async function payer(page) {
  // Page à peine rouverte sur une machine lente : « Payer » n'est pas encore prêt, le toucher montrait ce qui manque.
  await page.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false');
  await page.locator('#payer').tap();
  await page.locator('#mel-oui:not([aria-disabled])').waitFor();
  await page.locator('#mel-oui').tap();
}

const visible = (page, sel) => page.locator(sel).isVisible();
const texte = (page) => page.evaluate(() => document.body.innerText);

// ---------- Ce qui marche aujourd'hui ----------

for (const taille of TELEPHONES) {
  test(`Sur ${taille.nom} : la page ne dépasse jamais l'écran et « Payer » reste entier dans la barre`, async () => {
    const { ctx, page, erreurs } = await ouvrir('commande.html', { taille, commander: 'attend' });
    const largeur = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(await largeur() <= 0, 'page vide trop large');
    // « Payer » touché trop tôt : le message « Il reste à… » apparaît dans la barre.
    await page.locator('#payer').tap();
    assert.ok(await visible(page, '#manque'), 'aucun message quand il manque tout');
    await capture(page, `vide-payer-touche-${taille.width}`);
    await remplir(page, { nom: 'Marie-Christine Dupont-Lefebvre', email: 'mariechristine.dupontlefebvre@gmail.com' });
    assert.ok(await largeur() <= 0, 'page remplie trop large');
    const b = await page.locator('#payer').boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= taille.width, 'bouton Payer coupé');
    assert.ok(b.height >= 44, `bouton Payer trop bas (${b.height} px)`);
    // La barre ne mange pas plus d'un tiers de l'écran.
    const barre = await page.locator('.barre').boundingBox();
    assert.ok(barre.height <= taille.height / 3, `barre de paiement trop haute (${Math.round(barre.height)} px sur ${taille.height})`);
    await capture(page, `remplie-${taille.width}`);
    assert.deepStrictEqual(erreurs, []);
    await ctx.close();
  });
}

test('Double appui sur « Payer » : un seul paiement ouvert, « Un instant… » affiché', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  const b = await page.locator('#payer').boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  // Le deuxième appui tombe sur la fenêtre qui vient de s'ouvrir : il ne touche pas « Modifier ».
  await page.locator('#mel-adresse').waitFor();
  assert.strictEqual(appels.length, 0);
  await page.locator('#mel-oui:not([aria-disabled])').waitFor();
  const o = await page.locator('#mel-oui').boundingBox();
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2);
  await page.waitForTimeout(400);
  assert.strictEqual(await page.locator('#payer').innerText(), 'Un instant…');
  assert.strictEqual(appels.length, 1, `${appels.length} ouvertures de paiement pour un double appui`);
  await ctx.close();
});

// « C'est bien votre e-mail ? » avant de payer (Tanguy, 31/12).
const toucher = async (page, sel) => { const b = await page.locator(sel).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
test('E-mail relu avant de payer : « Oui, payer » attend, « Modifier » corrige, puis la page de paiement s\'ouvre avec la bonne adresse', async () => {
  const { ctx, page, appels, erreurs } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page, { email: 'marie.dupnot@gmail.com' });
  await page.locator('#payer').tap();
  assert.strictEqual(await page.locator('#mel-adresse').innerText(), 'marie.dupnot@gmail.com');
  await page.waitForTimeout(600);
  await toucher(page, '#mel-oui'); // trop tôt : rien ne part, la fenêtre reste
  await page.waitForTimeout(200);
  assert.strictEqual(appels.length, 0);
  assert.ok(await visible(page, '#mel-boite'));
  await toucher(page, '#mel-non');
  await page.fill('#mel-champ', 'marie.dupont');
  await toucher(page, '#mel-oui');
  assert.ok(await visible(page, '#mel-erreur'), 'adresse incomplète acceptée');
  await page.fill('#mel-champ', 'Marie.Dupont@gmail.com');
  await toucher(page, '#mel-oui');
  await page.waitForFunction(() => document.getElementById('payer').textContent === 'Un instant…');
  await page.waitForTimeout(200);
  assert.strictEqual(appels.length, 1);
  assert.strictEqual(new URL(appels[0]).searchParams.get('email'), 'marie.dupont@gmail.com');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});
// Faute sûre : pas moyen de garder « gmial.com » (Tanguy, 31/12). Doute (« grange.fr » existe) : le client choisit.
test('E-mail « gmial.com » : refusé, la bonne adresse est proposée, même retapé', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page, { email: 'marie@gmial.com' });
  await page.locator('#payer').tap();
  assert.match(await page.locator('#mel-titre').innerText(), /Vouliez-vous dire gmail\.com/);
  assert.strictEqual(await page.locator('#mel-adresse').innerText(), 'marie@gmail.com');
  assert.ok(!(await visible(page, '#mel-garder')));
  await page.waitForTimeout(600);
  await toucher(page, '#mel-non');
  await page.fill('#mel-champ', 'marie@hotmial.fr');
  await toucher(page, '#mel-oui');
  assert.strictEqual(await page.locator('#mel-adresse').innerText(), 'marie@hotmail.fr');
  assert.strictEqual(appels.length, 0);
  await page.locator('#mel-oui:not([aria-disabled])').tap();
  await page.waitForTimeout(400);
  assert.deepStrictEqual(appels.map((u) => new URL(u).searchParams.get('email')), ['marie@hotmail.fr']);
  await ctx.close();
});
test('E-mail qui ressemble à une faute sans certitude : le client peut garder le sien', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page, { email: 'marie@grange.fr' });
  await page.locator('#payer').tap();
  await page.waitForTimeout(600);
  await page.locator('#mel-garder').tap();
  await page.waitForTimeout(400);
  assert.deepStrictEqual(appels.map((u) => new URL(u).searchParams.get('email')), ['marie@grange.fr']);
  await ctx.close();
});
test('Adresse qui ne peut rien recevoir (?refus=email) : la page le dit, « Payer » attend une autre adresse', async () => {
  let n = 0;
  const { ctx, page } = await ouvrir('commande.html', { commander: (r) => (++n === 1 ? renvoi(r, `${srv.url}/commande.html?refus=email`) : versStripe(r)) });
  await remplir(page, { email: 'marie@monentreprsie.fr' });
  await payer(page);
  await page.locator('#avis').waitFor({ state: 'visible' });
  await capture(page, 'refus-email');
  assert.match(await page.locator('#avis').innerText(), /ne peut pas recevoir/);
  assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true');
  await page.fill('#email', 'marie@monentreprise.fr');
  await payer(page);
  await page.waitForURL(/checkout\.stripe\.test/);
  await ctx.close();
});

test('Le lien de paiement porte tout ce que le serveur exige (adresse, relais, nom, e-mail)', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  await page.check('#accord');
  await payer(page);
  await page.waitForTimeout(300);
  const q = new URL(appels[0]).searchParams;
  for (const k of ['padr', 'plat', 'plon', 'pinsee', 'relais', 'rnom', 'rcp', 'rville', 'rdest', 'email']) assert.ok(q.get(k), `paramètre ${k} absent`);
  assert.strictEqual(q.get('accord'), '1');
  assert.strictEqual(q.get('rpays'), 'FR');
  await ctx.close();
});

test('Retour arrière depuis la page de paiement : tout est encore rempli et « Payer » est de nouveau actif', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page);
  await payer(page);
  await page.waitForURL(/checkout\.stripe\.test/);
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('payer') && document.getElementById('payer').getAttribute('aria-disabled') === 'false');
  assert.strictEqual((await page.locator('#payer').innerText()).trim(), 'Payer', '« Payer » au téléphone (choix A de Tanguy, 23/12)');
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr');
  assert.strictEqual(await page.inputValue('#destinataire'), 'Marie Dupont');
  await ctx.close();
});

// Garder où l'on en était (Tanguy, 04/12) : la commande remplie survit à l'onglet fermé (ici : mémoire de l'onglet
// vidée puis page rouverte, ce que voit un onglet neuf du même navigateur).
const ongletNeuf = async (page) => { await page.evaluate(() => sessionStorage.clear()); await page.reload(); };
const vieillir = (page, champ, heures) => page.evaluate(([c, h]) => {
  const d = JSON.parse(localStorage.getItem('papote-commande'));
  d[c] = Date.now() - h * 3600000;
  localStorage.setItem('papote-commande', JSON.stringify(d));
}, [champ, heures]);

test('Commande remplie, onglet fermé puis page rouverte : adresse, point relais, nom, e-mail et accord sont revenus, « Payer » est prêt', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  await page.check('#accord');
  const adresse = await page.inputValue('#adresse');
  const relais = await page.locator('#choisi-nom').innerText();
  await ongletNeuf(page);
  await page.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false');
  assert.strictEqual(await page.inputValue('#adresse'), adresse, 'adresse du proche');
  assert.strictEqual(await page.locator('#choisi-nom').innerText(), relais, 'point relais');
  assert.strictEqual(await page.inputValue('#destinataire'), 'Marie Dupont');
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr');
  assert.strictEqual(await page.inputValue('#proche-nom'), 'Mamie Emma', 'nom du proche gardé');
  assert.ok(await page.isChecked('#accord'), 'case d\'accord');
  assert.ok(await visible(page, '#reprise'), '« il ne reste que le paiement »');
  // Arrêtée à mi-chemin (adresse seule) : gardée aussi.
  await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  await page.reload();
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  const seule = await page.inputValue('#adresse');
  // L'adresse est gardée une fois la 4G vérifiée (réponse du serveur) : l'onglet se ferme après, pas pendant
  // (rouge du 05/12 sur main : rechargée avant la réponse, rien n'était encore gardé).
  await page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem('papote-commande')).proche.adresse; } catch (_) { return false; } });
  await ongletNeuf(page);
  await page.waitForFunction((v) => document.getElementById('adresse').value === v, seule);
  assert.strictEqual(await page.inputValue('#destinataire'), '');
  assert.ok(!(await visible(page, '#reprise')), 'pas de « il ne reste que le paiement » pour une commande à moitié remplie');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Commande gardée : oubliée après 24 heures ; une heure après « Payer », la page repart vide (jamais deux paiements proposés)', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  await vieillir(page, 't', 23);
  await ongletNeuf(page);
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr', '23 heures après : encore là');
  await vieillir(page, 't', 25);
  await ongletNeuf(page);
  assert.strictEqual(await page.inputValue('#email'), '', '25 heures après : oubliée');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('papote-commande')), null, 'et retirée du navigateur');
  // « Payer » touché : gardée une heure, pas plus.
  await remplir(page);
  await payer(page);
  await page.waitForFunction(() => document.getElementById('payer').textContent === 'Un instant…');
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('papote-commande')).p > 0), 'l\'heure du paiement est notée');
  await vieillir(page, 'p', 0.5);
  await ongletNeuf(page);
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr', 'une demi-heure après « Payer » : encore là');
  await vieillir(page, 'p', 2);
  await ongletNeuf(page);
  assert.strictEqual(await page.inputValue('#email'), '', 'deux heures après « Payer » : page vide');
  assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true');
  await ctx.close();
});

test('Rien de bancaire ni de secret dans ce que le navigateur garde de la commande', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  const cles = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('papote-commande'))).sort());
  assert.deepStrictEqual(cles, ['accord', 'box', 'cp', 'email', 'nom', 'nomProche', 'pays', 'proche', 'relais', 't', 'ville', 'villeRelais'].sort());
  await ctx.close();
});

test('Résilier : page rechargée au milieu, l\'adresse et le numéro tapés reviennent ; résiliation enregistrée, plus rien n\'est gardé', async () => {
  const { ctx, page, erreurs } = await ouvrir('resilier.html');
  await page.route('**/resilierSansCompte**', (r) => r.fulfill({ contentType: 'application/json', headers: CORS,
    body: JSON.stringify(JSON.parse(r.request().postData() || '{}').confirmer ? { etat: 'resilie', le: Date.now() + 20 * 864e5 } : { etat: 'a-confirmer', le: Date.now() + 20 * 864e5, famille: 'Mamie Emma' }) }));
  await page.fill('#email', 'marie@exemple.fr');
  await page.fill('#code', 'ABCD-EFGH');
  await page.reload();
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr');
  assert.strictEqual(await page.inputValue('#code'), 'ABCD-EFGH');
  await page.click('#verifier');
  await page.locator('#valider').waitFor({ state: 'visible' });
  // Rechargée sur « Confirmer » : retour à la première étape, déjà remplie ; rien n'a été résilié.
  await page.reload();
  assert.ok(await visible(page, '#identifier'));
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr');
  await page.click('#verifier');
  await page.locator('#valider').waitFor({ state: 'visible' });
  await page.click('#valider');
  await page.locator('#fait').waitFor({ state: 'visible' });
  assert.strictEqual(await page.evaluate(() => sessionStorage.getItem('papote-resilier')), null, 'effacé une fois la résiliation enregistrée');
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('papote-resilier')), null, 'jamais gardé onglet fermé');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('« Payer » sans réseau : la page le dit, rien ne part, la commande reste remplie', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  await ctx.setOffline(true);
  await page.locator('#payer').tap();
  assert.match(await page.locator('#manque').innerText(), /Pas de connexion/);
  assert.strictEqual(appels.length, 0);
  await ctx.close();
});

test('Connexion qui ne répond plus pendant la vérification de la 4G (passe réseau du 04/12) : au bout de 20 s la page le dit et propose « Réessayer », qui marche', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  // La vérification part et n'a jamais de réponse (4G très faible) ; le deuxième essai, lui, répond.
  let essais = 0;
  await page.route('**/couverture?**', (r) => (essais++ === 0 ? undefined : r.fallback()));
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await page.locator('#verification').waitFor({ state: 'visible' });
  await page.clock.fastForward(15_000);
  assert.ok(await visible(page, '#verification'), 'à 15 s, la vérification est encore en cours');
  await page.clock.fastForward(6_000);
  await page.locator('#verdict', { hasText: 'La vérification ne répond pas.' }).waitFor();
  assert.ok(!await visible(page, '#verification'), 'plus de « vérification en cours » sans fin');
  await capture(page, 'verification-muette');
  await page.locator('#verdict button', { hasText: 'Réessayer' }).tap();
  await page.waitForFunction(() => { const v = document.getElementById('verdict'); return !v.hidden && !/ne répond pas/.test(v.textContent); });
  assert.strictEqual(essais, 2, 'un seul nouvel essai');
  await ctx.close();
});

test('E-mail ou nom incomplet : « Payer » reste éteint et dit ce qui manque', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  for (const [champ, valeur, attendu] of [['#email', 'marie@exemple', /e-mail/], ['#email', 'marie exemple.fr', /e-mail/], ['#destinataire', 'Marie', /prénom et votre nom/], ['#proche-nom', '', /comment vous appelez votre proche/], ['#proche-nom', '123', /comment vous appelez votre proche/]]) {
    const avant = await page.inputValue(champ);
    await page.fill(champ, valeur);
    assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true', `${valeur} accepté`);
    assert.strictEqual(await page.locator('#payer').getAttribute('href'), null);
    assert.match(await page.locator('#manque').innerText(), attendu);
    await page.fill(champ, avant);
  }
  await ctx.close();
});

// ---------- Défauts de l'audit du 11/11, corrigés ----------

const MEME_PAGE = 'https://checkout.stripe.test/c/pay/cs_test_audit';

test('S1. Après avoir payé, la page de commande ne propose plus de payer la même commande', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page);
  await payer(page);
  await page.waitForURL(/checkout\.stripe\.test/);
  await page.locator('#payer').click();
  await page.waitForURL(/merci\.html/);
  await page.waitForTimeout(500);
  // Le client revient sur la page de commande (bouton Retour deux fois, ou « Commander » depuis l'accueil).
  await page.goto(`${srv.url}/commande.html`);
  await page.waitForTimeout(800);
  await capture(page, 'S1-apres-paiement');
  assert.ok(!(await visible(page, '#reprise')), '« Votre commande vous attend : il ne reste que le paiement » affiché alors que la commande est payée');
  assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true', '« Payer 60 € » actif pour une commande déjà payée');
  assert.strictEqual(await page.inputValue('#email'), '', 'page de commande repartie de zéro');
  await ctx.close();
});

test('S1 bis. « Merci » ouverte sans paiement (pas de ?session) : la commande en cours reste gardée', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  await page.goto(`${srv.url}/merci.html`);
  await page.goto(`${srv.url}/commande.html`);
  await page.waitForTimeout(600);
  assert.ok(await visible(page, '#reprise'));
  await ctx.close();
});

test('Page Merci : « votre commande est enregistrée » seulement si le paiement est confirmé (26/12)', async () => {
  const { ctx, page } = await ouvrir('merci.html', { commander: 'attend' });
  assert.strictEqual(await page.locator('#titre').innerText(), 'Vous avez commandé Papote ?', 'ouverte à la main, sans paiement');
  assert.match(await page.locator('#maintenant').innerText(), /e-mail de confirmation contient tout/);
  // Le serveur ne confirme pas ce paiement (ou Stripe tarde) : ni affirmé, ni inquiétant.
  await page.route('**/codeCommande**', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: CORS, body: '{"erreur":"Paiement inconnu"}' }));
  await page.goto(`${srv.url}/merci.html?session=cs_test_inconnu`);
  await page.waitForFunction(() => document.getElementById('titre').textContent === 'Merci !');
  assert.doesNotMatch(await page.locator('main').innerText(), /est enregistrée/);
  // Confirmé : la phrase d'avant.
  await page.unroute('**/codeCommande**');
  await page.route('**/codeCommande**', (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ code: 'ABCD-EFGH', date: 1761474600, nom: 'Marie Dupont', famille: 'https://app.mapapote.fr?code=WXYZ-2345' }) }));
  await page.goto(`${srv.url}/merci.html?session=cs_test_audit`);
  await page.locator('#recap').waitFor();
  assert.strictEqual(await page.locator('#titre').innerText(), 'Merci, votre commande est enregistrée.');
  await ctx.close();
});

// Prélèvement bancaire, refus, code promo (passe paiement, 31/12) : la page ne dit que ce qui est vrai.
const RECUE = { code: 'ABCD-EFGH', date: 1761474600, nom: 'Marie Dupont', email: 'marie@exemple.fr', formule: 'sim', payeCentimes: 6000 };
async function merciAvec(reponse, attendre = 0) {
  const o = await ouvrir('merci.html', { commander: 'attend' });
  await o.page.route('**/codeCommande**', async (r) => { if (attendre) await new Promise((ok) => setTimeout(ok, attendre)); await r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ ...RECUE, ...reponse }) }); });
  await o.page.goto(`${srv.url}/merci.html?session=cs_test_audit`);
  return o;
}

test('Page Merci, prélèvement pas encore confirmé par la banque : ni appli à ouvrir, ni « payé »', async () => {
  const { ctx, page, erreurs } = await merciAvec({ etat: 'attente', famille: null }, 1500);
  // Bouton touché avant la réponse : l'onglet ouvert se referme, le client revient sur la page qui explique.
  const [onglet] = await Promise.all([ctx.waitForEvent('page'), page.locator('#ouvrir-appli').tap()]);
  await page.locator('#recap').waitFor();
  await page.waitForTimeout(300);
  assert.ok(onglet.isClosed(), 'onglet « Un instant » refermé');
  const vu = await page.locator('main').innerText();
  assert.match(vu, /Votre banque doit encore confirmer le prélèvement/);
  assert.match(vu, /Attendez l'e-mail de confirmation/);
  assert.match(vu, /Prélèvement en cours\s+60 €/);
  assert.doesNotMatch(vu, /Payé aujourd'hui|Votre code famille|est enregistrée/);
  assert.strictEqual(await page.locator('#ouvrir-appli').count(), 0);
  await capture(page, 'merci-attente');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Page Merci rouverte après un prélèvement refusé : la commande est dite annulée, avec « Commander à nouveau »', async () => {
  const { ctx, page, erreurs } = await merciAvec({ etat: 'refusee', famille: null });
  await page.locator('#recommander').waitFor();
  const vu = await page.locator('main').innerText();
  assert.match(vu, /rien ne vous a été prélevé/);
  assert.doesNotMatch(vu, /Merci|Ouvrir l'appli|Retirez le colis|Récapitulatif/);
  await capture(page, 'merci-refusee');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Page Merci avec un code promo qui rend tout gratuit : aucun prix annoncé', async () => {
  const { ctx, page } = await merciAvec({ etat: 'payee', payeCentimes: 0, famille: 'https://app.mapapote.fr?code=WXYZ-2345', promo: { regle: 'rien (code promo)', ensuite: 'rien non plus : votre code promo couvre aussi l\'abonnement, sans limite de durée. Sans engagement.', offert: true } });
  await page.locator('#recap').waitFor();
  assert.match(await page.locator('#recap').innerText(), /rien \(code promo\)/);
  assert.doesNotMatch(await page.locator('#recap').innerText(), /29,90|Première mensualité|mise en service/);
  await capture(page, 'merci-gratuit');
  await ctx.close();
});

// Réseau ou Stripe coupé au mauvais moment (2e passe du paiement, 01/01).
test('Payée mais « Merci » jamais arrivée : « Payer » retouché dit que la commande est enregistrée, rien à repayer', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: (r) => renvoi(r, `${srv.url}/commande.html?deja=1`) });
  await remplir(page);
  await payer(page);
  await page.locator('#paye').waitFor();
  assert.match(await page.locator('#paye').innerText(), /^Votre commande est bien enregistrée\./);
  assert.match(await page.locator('#paye').innerText(), /donnez un autre nom à votre proche/, 'une autre tablette, même surnom : la page dit comment faire');
  assert.ok(!(await visible(page, '#reprise')));
  assert.strictEqual(await page.inputValue('#email'), '');
  assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true');
  assert.doesNotMatch(page.url(), /deja/, 'page rechargée : une nouvelle commande ne sera pas effacée');
  await page.waitForTimeout(500);
  await capture(page, 'commande-deja');
  await ctx.close();
});

test('Prélèvement refusé, « Commander à nouveau » : page de commande normale, sans « bien enregistrée »', async () => {
  const { ctx, page } = await merciAvec({ etat: 'refusee', famille: null });
  await page.locator('#recommander').click();
  await page.waitForURL(/commande\.html/);
  await page.waitForTimeout(500);
  assert.ok(!(await visible(page, '#paye')));
  await ctx.close();
});

test('Page Merci, serveur coupé un instant puis demande restée sans réponse : le code arrive quand même', async () => {
  const { ctx, page, erreurs } = await ouvrir('merci.html', { commander: 'attend' });
  let n = 0;
  await page.route('**/codeCommande**', async (r) => {
    n += 1;
    if (n === 1) return r.fulfill({ status: 503, contentType: 'application/json', headers: CORS, body: '{}' });
    if (n === 2) return undefined; // jamais de réponse
    return r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ ...RECUE, etat: 'payee', famille: 'https://app.mapapote.fr?code=WXYZ-2345' }) });
  });
  await page.goto(`${srv.url}/merci.html?session=cs_test_audit`);
  await page.locator('#recap').waitFor({ timeout: 28000 });
  assert.strictEqual(await page.locator('#code-valeur').innerText(), 'WXYZ-2345');
  assert.strictEqual(n, 3);
  assert.deepStrictEqual(erreurs.filter((e) => !/503/.test(String(e))), []);
  await ctx.close();
});

test('S2. Renvoyé par le serveur avec ?trop=1 : le client lit pourquoi le paiement ne s\'ouvre pas', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html', {
    commander: (r) => renvoi(r, `${srv.url}/commande.html?trop=1`),
  });
  await remplir(page);
  await payer(page);
  await page.locator('#avis').waitFor({ state: 'visible' });
  await capture(page, 'S2-trop');
  assert.match(await page.locator('#avis').innerText(), /Plusieurs paiements ont été ouverts[\s\S]*attendez une heure/);
  assert.ok(!(await visible(page, '#reprise')), '« il ne reste que le paiement » affiché en même temps que le refus');
  // La commande reste remplie, et le motif ne reste pas dans l'adresse (une page rechargée ne le répète pas).
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr');
  assert.ok(!/trop/.test(page.url()));
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('S3. Le client revient de la page de paiement alors qu\'il tient la dernière tablette : il peut toujours payer', async () => {
  let reservee = false;
  const { ctx, page, appels } = await ouvrir('commande.html', {
    stock: () => !reservee, // une seule tablette en stock : elle est mise de côté dès que le paiement s'ouvre
    commander: (r) => { reservee = true; return versStripe(r); },
  });
  await remplir(page);
  await payer(page);
  await page.waitForURL(/checkout\.stripe\.test/);
  // Lien « ← Papote » de la page Stripe (cancel_url) : la page de commande est rechargée.
  await page.locator('#retour').click();
  await page.waitForTimeout(1500);
  await capture(page, 'S3-derniere-tablette');
  assert.match(page.url(), /commande\.html/, `renvoyé vers ${page.url().replace(srv.url, '')}`);
  assert.ok(await visible(page, '#reprise'));
  // « Payer » repart vers le serveur, qui rouvre la même page (securite.parcours.js) ; même demande, mot pour mot.
  await page.locator('#payer').tap();
  await page.waitForURL(/checkout\.stripe\.test/);
  assert.strictEqual(page.url(), MEME_PAGE);
  assert.strictEqual(appels.length, 2);
  assert.strictEqual(appels[1], appels[0], 'la demande rejouée doit être identique pour retrouver la même page de paiement');
  // L'accueil non plus ne lui dit pas « Être prévenu » pendant son paiement.
  await page.goto(`${srv.url}/accueil.html`);
  await page.waitForTimeout(800);
  assert.strictEqual((await page.locator('.hero .js-commander').innerText()).trim(), 'Commander');
  await ctx.close();
});

test('S3 bis. Plus de tablette et aucun paiement en cours : « Être prévenu » sur la page de commande, sans renvoi', async () => {
  const { ctx, page } = await ouvrir('commande.html', { stock: () => false });
  await page.locator('#attente').waitFor({ state: 'visible' });
  assert.match(page.url(), /commande\.html$/, 'plus de renvoi vers l\'accueil (Tanguy, 10/12)');
  assert.strictEqual(await page.locator('#titre-page').innerText(), 'Plus de tablette pour l\'instant.');
  for (const sel of ['#payer', '#etape-proche', '#etape-relais', '#etape-qui']) assert.ok(!(await visible(page, sel)), `${sel} caché`);
  await ctx.close();
});

// Tanguy, 10/12 : la page s'ouvrait, puis renvoyait quelques secondes plus tard. Pendant que le stock répond, aucun
// bouton ni étape n'est visible ; puis directement le bon écran.
test('Stock lent : rien sous l\'en-tête pendant l\'attente, puis « Être prévenu » directement ; l\'inscription marche', async () => {
  let repondre;
  const attente = new Promise((r) => { repondre = r; });
  const inscrits = [];
  const { ctx, page, erreurs } = await vitrine.ouvrir(browser, srv.url, {
    fichier: 'commande.html',
    routes: async (p) => {
      await p.route(/\/(stockDisponible|api\/stock)/, async (r) => { await attente; return r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ disponible: false }) }).catch(() => {}); });
      await p.route('**/listeAttente', (r) => { inscrits.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 204, headers: CORS }); });
    },
  }, TEL);
  await page.waitForTimeout(800);
  for (const sel of ['#payer', '#etape-proche', '#attente', '#titre-page']) assert.ok(!(await visible(page, sel)), `${sel} visible pendant l'attente`);
  assert.ok(await visible(page, '#stock-patience'), 'trois points calmes pendant l\'attente');
  repondre();
  await page.locator('#attente').waitFor({ state: 'visible' });
  assert.ok(!(await visible(page, '#stock-patience')));
  assert.ok(!(await visible(page, '#payer')));
  await page.locator('#attente button[type="submit"]').tap();
  assert.ok(await visible(page, '#attente .erreur-champ'), 'e-mail manquant dit sous le champ');
  await page.fill('#attente-email', 'futur@exemple.fr');
  await page.locator('#attente button[type="submit"]').tap();
  await page.locator('#attente-msg.calme').waitFor({ state: 'visible' });
  assert.deepStrictEqual(inscrits.map((d) => d.email), ['futur@exemple.fr']);
  assert.ok(!(await visible(page, '#attente-email')));
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Stock qui ne répond pas : la commande s\'affiche au bout de 3 s (le serveur revérifie au paiement)', async () => {
  const { ctx, page } = await vitrine.ouvrir(browser, srv.url, {
    fichier: 'commande.html',
    routes: async (p) => { await p.route(/\/(stockDisponible|api\/stock)/, () => {}); },
  }, TEL);
  await page.waitForTimeout(1500);
  assert.ok(!(await visible(page, '#payer')) || !(await page.locator('#payer').evaluate((b) => getComputedStyle(b).visibility === 'visible')));
  await page.waitForFunction(() => !document.documentElement.classList.contains('stock-attente'), null, { timeout: 5000 });
  assert.ok(await visible(page, '#etape-proche'));
  assert.ok(!(await visible(page, '#attente')));
  await ctx.close();
});

test('Renvoi du serveur au paiement (plus de tablette) : « Être prévenu » sur place, l\'e-mail tapé repris', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page, { email: 'presque@exemple.fr' });
  await page.goto(`${srv.url}/commande.html?complet=1`);
  await page.locator('#attente').waitFor({ state: 'visible' });
  assert.strictEqual(await page.inputValue('#attente-email'), 'presque@exemple.fr');
  assert.match(page.url(), /commande\.html$/, 'adresse nettoyée : une page rechargée revérifie le stock');
  await ctx.close();
});

for (const [motif, attendu, etape] of [['4g', /pas pu vérifier la 4G/, '#ok1'], ['relais', /point relais n'a pas été retenu/, '#ok2']]) {
  test(`S4. Le serveur refuse d'ouvrir le paiement (?refus=${motif}) : la page dit pourquoi et fait refaire l'étape`, async () => {
    const { ctx, page, erreurs } = await ouvrir('commande.html', {
      commander: (r) => renvoi(r, `${srv.url}/commande.html?refus=${motif}`),
    });
    await remplir(page);
    await payer(page);
    await page.locator('#avis').waitFor({ state: 'visible' });
    await capture(page, `S4-refus-${motif}`);
    assert.match(await page.locator('#avis').innerText(), attendu);
    assert.ok(!(await visible(page, '#reprise')));
    assert.ok(!(await visible(page, etape)), 'l\'étape refusée est encore cochée');
    assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true', '« Payer » actif : le client repartirait en boucle');
    // Le reste est gardé.
    assert.strictEqual(await page.inputValue('#destinataire'), 'Marie Dupont');
    assert.deepStrictEqual(erreurs, []);
    await ctx.close();
  });
}

test('S5. Le paiement ne s\'ouvre pas (erreur du serveur) : le client revient sur sa commande remplie, « Payer » prêt', async () => {
  let n = 0;
  const { ctx, page } = await ouvrir('commande.html', {
    commander: (r) => (++n === 1 ? renvoi(r, `${srv.url}/commande.html?erreur=1`) : versStripe(r)),
  });
  await remplir(page);
  await payer(page);
  await page.locator('#avis').waitFor({ state: 'visible' });
  await capture(page, 'S5-erreur');
  assert.match(page.url(), /127\.0\.0\.1/);
  assert.match(await page.locator('#avis').innerText(), /Le paiement n'a pas pu s'ouvrir[\s\S]*bouton du paiement/);
  assert.strictEqual((await page.locator('#payer').innerText()).trim(), 'Payer', '« Payer » au téléphone (choix A de Tanguy, 23/12)');
  // Deuxième essai : le paiement s'ouvre.
  await page.locator('#payer').tap();
  await page.waitForURL(/checkout\.stripe\.test/);
  await ctx.close();
});

test('S6. Tous les liens et boutons de la page se touchent du doigt (44 px de haut au moins)', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  // Brousse : la 4G ne passe pas partout, la rue est demandée et « Changer de ville » apparaît.
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').nth(1).click();
  await page.locator('#autre-ville').waitFor({ state: 'visible' });
  await page.locator('#points .point:not(.fantome)').first().waitFor();
  const petits = await page.evaluate(() => [...document.querySelectorAll('main a, main button')]
    .filter((el) => el.offsetParent && el.getBoundingClientRect().height < 44)
    .map((el) => `${el.textContent.trim().slice(0, 40)} (${Math.round(el.getBoundingClientRect().height)} px)`));
  assert.deepStrictEqual(petits, []);
  await ctx.close();
});

test('S7. L\'adresse est demandée : la barre du bas dit « l\'adresse », pas « la ville »', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').nth(1).click();
  await page.locator('#autre-ville').waitFor({ state: 'visible' });
  await page.locator('#payer').tap();
  assert.match(await page.locator('#manque').innerText(), /l'adresse/);
  await ctx.close();
});

// Champ « Sa ville » (Tanguy, 16/12) : le téléphone y mettait l'adresse entière. Le champ dit maintenant ce qu'il
// attend, et une adresse entière tapée ou collée donne la ville ET la rue au lieu de « Aucune ville trouvée ».
const LYON_RUE = { type: 'FeatureCollection', features: [
  { geometry: { type: 'Point', coordinates: [4.8340, 45.7600] }, properties: { label: '12 Rue de la République 69002 Lyon', name: '12 Rue de la République', postcode: '69002', city: 'Lyon', citycode: '69382', type: 'housenumber' } },
] };
const VIDE = { type: 'FeatureCollection', features: [] };
test('Ville : le remplissage automatique du téléphone est invité à mettre la ville, puis la rue', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  assert.match(await page.getAttribute('#adresse', 'autocomplete'), /address-level2$/);
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').nth(1).click();
  await page.locator('#autre-ville').waitFor({ state: 'visible' });
  assert.match(await page.evaluate(() => document.getElementById('adresse').autocomplete), /address-line1$/);
  await ctx.close();
});
test('Ville : adresse entière collée dans « Sa ville » : l\'adresse est proposée, la 4G vérifiée à la maison', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  const urls = [];
  await page.route(/data\.geopf\.fr\/geocodage\/search/, (r) => { urls.push(r.request().url());
    r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify(/type=municipality/.test(r.request().url()) ? VIDE : LYON_RUE) }); });
  await page.fill('#adresse', '12 rue de la République, 69002 Lyon');
  await page.locator('#suggestions .point', { hasText: 'Rue de la République' }).click();
  await page.waitForFunction(() => !document.getElementById('verdict').hidden);
  assert.ok(!urls.some((u) => /type=municipality/.test(u)), 'cherchée comme une adresse, pas comme une ville');
  assert.match(await page.locator('#verdict').innerText(), /4G/);
  assert.strictEqual(await page.inputValue('#adresse'), '12 Rue de la République 69002 Lyon');
  await capture(page, 'adresse-entiere');
  await ctx.close();
});
test('Ville : adresse entière inconnue : le code postal qu\'elle contient donne les villes', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await page.route(/data\.geopf\.fr\/geocodage\/search/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify(VIDE) }));
  const communes = [];
  await page.route(/geo\.api\.gouv\.fr/, (r) => { communes.push(r.request().url()); r.fulfill({ contentType: 'application/json', headers: CORS,
    body: JSON.stringify([{ nom: 'Brousse', code: '63056', centre: { coordinates: [3.41, 45.40] } }, { nom: 'Sugères', code: '63423', centre: { coordinates: [3.42, 45.60] } }]) }); });
  await page.fill('#adresse', '3 chemin introuvable, 63490 Brousse');
  await page.locator('#suggestions .point', { hasText: 'Sugères' }).waitFor();
  assert.strictEqual(await page.inputValue('#adresse'), '63490');
  assert.ok(communes.some((u) => /codePostal=63490/.test(u)));
  await ctx.close();
});

// Deux services de l'État se remplacent (Tanguy, 29/12) : un seul en panne ne bloque plus la commande.
const enPanne = (r) => r.fulfill({ status: 503, headers: CORS, body: '' });
test('Ville : le service des adresses en panne, l\'annuaire des communes prend le relais', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await page.route(/data\.geopf\.fr/, enPanne);
  await page.route(/geo\.api\.gouv\.fr/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS,
    body: JSON.stringify([{ nom: 'Privas', code: '07186', codesPostaux: ['07000'], centre: { coordinates: [4.59, 44.72] }, departement: { code: '07', nom: 'Ardèche' } }]) }));
  await page.fill('#adresse', 'privas');
  const ligne = page.locator('#suggestions .point', { hasText: 'Privas' });
  await ligne.waitFor();
  assert.match(await ligne.innerText(), /07000 · Ardèche/);
  const [demande] = await Promise.all([page.waitForRequest(/couverture\?insee=07186/), ligne.click()]);
  assert.ok(demande);
  await page.waitForFunction(() => !document.getElementById('verdict').hidden || document.getElementById('autre-ville').offsetParent);
  await ctx.close();
});
test('Code postal : l\'annuaire des communes en panne, le service des adresses prend le relais', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await page.route(/geo\.api\.gouv\.fr/, enPanne);
  const f = (name, postcode, citycode) => ({ geometry: { coordinates: [4.59, 44.72] }, properties: { type: 'municipality', name, label: name, city: name, postcode, citycode, context: '07, Ardèche' } });
  await page.route(/data\.geopf\.fr\/geocodage\/search/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS,
    body: JSON.stringify({ features: [f('Privas', '07000', '07186'), f('Coux', '07000', '07072'), f('Aubenas', '07200', '07019')] }) }));
  await page.fill('#adresse', '07000');
  await page.locator('#suggestions .point').first().waitFor();
  assert.deepStrictEqual(await page.locator('#suggestions .point b').allInnerTexts(), ['Coux', 'Privas'], 'par ordre alphabétique, sans les autres codes postaux');
  await ctx.close();
});
test('Ville : les deux services en panne : la page le dit', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await page.route(/data\.geopf\.fr|geo\.api\.gouv\.fr/, enPanne);
  await page.fill('#adresse', 'privas');
  await page.waitForFunction(() => /ne s.affichent pas/.test(document.getElementById('verdict').textContent));
  await ctx.close();
});

test('S8. Petit téléphone (320 px) : le prix de la barre du bas n\'est pas coupé au milieu d\'un mot', async () => {
  const { ctx, page } = await ouvrir('commande.html', { taille: TELEPHONES[0], commander: 'attend' });
  const b = await page.locator('.barre-in b').boundingBox();
  const ligne = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.barre-in b')).lineHeight));
  assert.ok(b.height <= ligne + 2, `« 60 € aujourd'hui » tient sur ${Math.round(b.height / ligne)} lignes`);
  await page.locator('#payer').tap();
  await capture(page, 'S8-barre-320');
  await ctx.close();
});

// Statistiques (Tanguy, 17/11 : « où est-ce qu'ils s'arrêtent ») : chaque étape part une seule fois par visite,
// la visite avec seulement le nom du site d'origine, et rien ne gêne la commande si le compteur ne répond pas.
test('Statistiques : une commande complète compte chaque étape du tunnel une seule fois', async () => {
  const comptes = [];
  const { ctx, page, erreurs } = await ouvrir('commande.html', { commander: 'attend' });
  await page.route('**/compter**', (r) => { comptes.push(new URL(r.request().url()).searchParams); return r.fulfill({ status: 204, headers: CORS }); });
  await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  await page.reload();
  await remplir(page);
  await page.fill('#email', 'marie@exemple.f');
  await page.fill('#email', 'marie@exemple.fr');
  await payer(page);
  await page.waitForFunction(() => document.getElementById('payer').textContent === 'Un instant…');
  for (let i = 0; i < 40 && !comptes.some((q) => q.get('e') === 'paiement'); i++) await page.waitForTimeout(100);
  const etapes = comptes.map((q) => q.get('e'));
  for (const e of ['visite', 'commande', 'adresse', 'couverture-ok', 'relais', 'coordonnees', 'paiement']) {
    assert.strictEqual(etapes.filter((x) => x === e).length, 1, `${e} compté une fois (${etapes.join(', ')})`);
  }
  assert.ok(!etapes.includes('couverture-non'));
  const visite = comptes.find((q) => q.get('e') === 'visite');
  assert.deepStrictEqual([...visite.keys()].sort(), ['e', 'r', 'u'], 'rien d\'autre que l\'étape, le site d\'origine et utm_source');
  assert.match(visite.get('r'), /^[a-z0-9.-]*$/, 'un nom de site, jamais une adresse complète');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Statistiques : compteur en panne (réseau coupé) : la commande se fait quand même, sans erreur', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html', { commander: 'attend' });
  await page.route('**/compter**', (r) => r.abort());
  await page.reload();
  await remplir(page);
  await payer(page);
  await page.waitForFunction(() => document.getElementById('payer').textContent === 'Un instant…');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Statistiques : plus de tablette, la rupture vue est comptée sur la page de commande', async () => {
  const comptes = [];
  const { ctx, page } = await ouvrir('commande.html', { stock: () => false });
  await page.route('**/compter**', (r) => { comptes.push(new URL(r.request().url()).searchParams.get('e')); return r.fulfill({ status: 204, headers: CORS }); });
  await page.locator('#attente').waitFor({ state: 'visible' });
  await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
  await page.reload();
  await page.locator('#attente').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  assert.ok(comptes.includes('complet'), comptes.join(', '));
  await ctx.close();
});

// Accueil servi par la fonction accueil (Tanguy, 17/11 : « tout doit apparaître en même temps ») : l'état du stock est
// dans la page (<html data-stock>), le bon bouton est visible dès le premier dessin, sans attendre /api/stock.
async function accueilAvecStock(etat, { lenteur = 0 } = {}) {
  const demandes = [];
  const { ctx, page, erreurs } = await vitrine.ouvrir(browser, srv.url, {
    fichier: 'commande.html',
    routes: async (p) => {
      await p.route(/\/(stockDisponible|api\/stock)/, async (r) => {
        demandes.push(r.request().url());
        if (lenteur) await new Promise((ok) => setTimeout(ok, lenteur));
        return r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ disponible: etat !== 'complet' }) }).catch(() => {});
      });
      await p.route(/\/accueil\.html/, async (r) => {
        const rep = await r.fetch();
        let html = await rep.text();
        if (etat !== 'absent') html = html.replace('<html lang="fr">', `<html lang="fr" data-stock="${etat}">`);
        return r.fulfill({ response: rep, body: html });
      });
    },
  }, TEL);
  // Le premier dessin : on regarde dès que la page est lue, sans attendre la fin du chargement.
  demandes.length = 0; // la page de commande ouverte d'abord a déjà demandé le stock
  await page.goto(`${srv.url}/accueil.html`, { waitUntil: 'commit' });
  await page.waitForFunction(() => document.querySelector('.hero .js-commander'), null, { timeout: 5000 });
  const premier = await page.evaluate(() => {
    const b = document.querySelector('.hero .js-commander');
    return { texte: b.textContent.trim(), visible: getComputedStyle(b).visibility !== 'hidden', attente: document.documentElement.classList.contains('stock-attente') };
  });
  return { ctx, page, erreurs, demandes, premier };
}

test('Accueil, une tablette au stock : « Commander » visible dès le premier dessin, sans attendre le serveur', async () => {
  const { ctx, erreurs, demandes, premier } = await accueilAvecStock('ok', { lenteur: 5000 });
  assert.deepStrictEqual(premier, { texte: 'Commander', visible: true, attente: false });
  assert.deepStrictEqual(demandes, [], 'le stock n\'est pas redemandé : il est dans la page');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Accueil, plus de tablette : « Voir les prix » directement, jamais « Commander » d\'abord ; « Être prévenu » sous les prix', async () => {
  const { ctx, page, erreurs, demandes, premier } = await accueilAvecStock('complet', { lenteur: 5000 });
  await page.waitForLoadState('domcontentloaded');
  const b = page.locator('.hero .js-commander');
  assert.strictEqual((await b.innerText()).trim(), 'Voir les prix');
  assert.strictEqual(await b.getAttribute('href'), '#tarifs');
  const sousPrix = await page.$$eval('#tarifs .js-commander', (l) => l.map((x) => `${x.textContent.trim()} ${x.getAttribute('href')}`));
  assert.deepStrictEqual(sousPrix, ['Être prévenu #prevenir', 'Être prévenu #prevenir']);
  assert.ok(await b.isVisible());
  assert.ok(premier.texte === 'Voir les prix' || !premier.visible, `« ${premier.texte} » affiché avant « Voir les prix »`);
  assert.deepStrictEqual(demandes, [], 'le stock n\'est pas redemandé : il est dans la page');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Accueil sans état du stock et serveur lent (réseau faible) : les boutons apparaissent quand même en 1,5 s au plus', async () => {
  const { ctx, page, erreurs } = await accueilAvecStock('absent', { lenteur: 5000 });
  const debut = Date.now();
  await page.locator('.hero .js-commander').waitFor({ state: 'visible', timeout: 4000 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.hero .js-commander')).visibility !== 'hidden', null, { timeout: 4000 });
  assert.ok(Date.now() - debut < 2500, `${Date.now() - debut} ms`);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

// Menu ☰ du téléphone (Tanguy, 17/11 : « un clic en dehors du menu doit l'enlever »).
async function accueilMenu() {
  const r = await accueilAvecStock('ok');
  await r.page.waitForLoadState('load');
  await r.page.locator('#menu-bouton').tap();
  assert.strictEqual(await r.page.locator('#menu-bouton').getAttribute('aria-expanded'), 'true');
  assert.ok(await r.page.locator('#menu a[href="#tarifs"]').isVisible());
  return r;
}
const menuOuvert = (page) => page.evaluate(() => document.querySelector('.top').classList.contains('ouvert'));

test('Menu ☰ : un toucher ailleurs sur la page le ferme', async () => {
  const { ctx, page, erreurs } = await accueilMenu();
  // Bas de l'écran, sous le menu ouvert, sur un endroit sans lien ni bouton (le lien « La 4G passe-t-elle… » du haut de
  // page, 30/11, tombait sous l'ancien point fixe 180, 700 et ouvrait la commande).
  const point = await page.evaluate(() => {
    for (let y = 800; y > 300; y -= 20) for (const x of [180, 20, 370]) {
      // Et rien de touchable à 30 px autour : le téléphone « aimante » un toucher vers le lien le plus proche (21/12 :
      // l'accroche raccourcie a remonté « La 4G passe-t-elle… » juste sous le point choisi).
      const e = document.elementFromPoint(x, y);
      const proche = [...document.querySelectorAll('a, button')].some((l) => [...l.getClientRects()].some((r) =>
        x > r.left - 30 && x < r.right + 30 && y > r.top - 30 && y < r.bottom + 30));
      if (e && !e.closest('a, button, input, label, summary, select, textarea, .top') && !proche) return { x, y };
    }
    return null;
  });
  assert.ok(point, 'un endroit neutre sous le menu');
  await page.touchscreen.tap(point.x, point.y);
  assert.strictEqual(await menuOuvert(page), false);
  assert.strictEqual((await page.locator('#menu-bouton').innerText()).trim(), '☰');
  // Le menu se replie en 0,2 s (animations douces, 24/11) : ses liens ne sont plus là juste après.
  await page.locator('#menu a[href="#tarifs"]').waitFor({ state: 'hidden', timeout: 1000 });
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Menu ☰ : le bouton Retour du téléphone ferme le menu sans quitter la page, puis ☰ ✕ le rouvre et le ferme', async () => {
  const { ctx, page, erreurs } = await accueilMenu();
  const adresse = page.url();
  await page.goBack();
  await page.waitForTimeout(200);
  assert.strictEqual(await menuOuvert(page), false);
  assert.strictEqual(page.url(), adresse, 'toujours sur l\'accueil');
  await page.locator('#menu-bouton').tap();
  assert.strictEqual(await menuOuvert(page), true);
  await page.locator('#menu-bouton').tap();
  await page.waitForTimeout(200);
  assert.strictEqual(await menuOuvert(page), false);
  assert.strictEqual(page.url(), adresse);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Menu ☰ : Échap le ferme ; un lien du menu le ferme et mène à sa section', async () => {
  const { ctx, page, erreurs } = await accueilMenu();
  await page.keyboard.press('Escape');
  assert.strictEqual(await menuOuvert(page), false);
  await page.locator('#menu-bouton').tap();
  await page.locator('#menu a[href="#tarifs"]').tap();
  await page.waitForTimeout(300);
  assert.strictEqual(await menuOuvert(page), false);
  assert.match(page.url(), /#tarifs$/);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

// ---------- Passe « vrai proche au téléphone » du 09/12 : un essai par type de défaut vu à l'œil ----------

test('360 px : la barre « Payer » tient sur deux lignes de prix (elle en faisait 4 à 5)', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html', { commander: 'attend' });
  const m = await page.evaluate(() => {
    const d = document.querySelector('.barre-in > div');
    const lh = parseFloat(getComputedStyle(d.querySelector('small')).lineHeight) || 17;
    return { h: d.getBoundingClientRect().height, lh, barre: document.querySelector('.barre').getBoundingClientRect().height };
  });
  assert.ok(m.h <= 2 * m.lh + 26, `texte de la barre trop haut : ${Math.round(m.h)} px`);
  assert.ok(m.barre <= 80, `barre trop haute : ${Math.round(m.barre)} px sur 740`);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Téléphone, clavier ouvert sur un champ : la barre « Payer » s\'efface, puis revient', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html', { commander: 'attend' });
  const cachee = () => page.evaluate(() => getComputedStyle(document.querySelector('.barre')).visibility === 'hidden');
  await page.locator('#adresse').tap();
  await page.waitForTimeout(300);
  assert.strictEqual(await cachee(), false, 'champ touché sans clavier (rien de rétréci) : la barre reste');
  // Clavier du téléphone simulé comme dans clavier.js : l'écran perd 330 px.
  await page.setViewportSize({ width: TEL.width, height: TEL.height - 330 });
  await page.waitForTimeout(400);
  assert.strictEqual(await cachee(), true, 'barre encore là pendant la saisie');
  await page.evaluate(() => document.activeElement.blur());
  await page.setViewportSize({ width: TEL.width, height: TEL.height });
  await page.waitForTimeout(400);
  assert.strictEqual(await cachee(), false, 'barre pas revenue');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Accueil sans stock : la bulle « Une question ? » ne se pose jamais sur « Me prévenir »', async () => {
  const { ctx, page, erreurs } = await ouvrir('accueil.html', { stock: () => false });
  await page.locator('.hero .js-commander').click();
  await page.locator('#attente-email').waitFor({ state: 'visible' });
  // Défile jusqu'à ce que « Me prévenir » passe à la hauteur de la bulle.
  const recouvert = await page.evaluate(async () => {
    const btn = document.querySelector('#attente button[type="submit"]');
    const bulle = document.querySelector('.ps-bouton');
    const pire = [];
    for (let y = 0; y < document.documentElement.scrollHeight; y += 40) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
      const a = btn.getBoundingClientRect(); const b = bulle.getBoundingClientRect();
      const st = getComputedStyle(bulle);
      const vue = st.visibility !== 'hidden' && Number(st.opacity) > 0.05 && b.width > 0;
      if (vue && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) pire.push(y);
    }
    return pire;
  });
  assert.deepStrictEqual(recouvert, [], `bulle sur « Me prévenir » en défilant à ${recouvert.join(', ')} px`);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

for (const [fichier, route, bouton, apres] of [
  ['resilier.html?code=ABCD-EFGH', '**/resilierSansCompte**', '#verifier', '#fait:not([hidden])'],
  ['desinscription.html?c=0123456789abcdef0123456789abcdef&j=0123456789abcdef0123456789abcdef', '**/desinscription', '#valider', '#fait:not([hidden])'],
]) {
  test(`${fichier.split('?')[0]} : le titre ne bouge pas quand la page passe à l'étape suivante (elle « sautait »)`, async () => {
    const { ctx, page, erreurs } = await ouvrir(fichier);
    await page.route(route, (r) => r.fulfill({ contentType: 'application/json', headers: CORS,
      body: JSON.stringify(route.includes('resilier') ? { etat: 'resilie', le: Date.UTC(2026, 11, 26), famille: 'Mamie Jeanne' } : { ok: true }) }));
    const haut = () => page.evaluate(() => Math.round(document.querySelector('h1').getBoundingClientRect().top + scrollY));
    const avant = await haut();
    assert.ok(avant < 140, `titre trop bas à l'ouverture : ${avant} px`);
    if (fichier.startsWith('resilier')) await page.fill('#email', 'marie@exemple.fr');
    await page.click(bouton);
    await page.waitForSelector(apres);
    assert.strictEqual(await haut(), avant, 'le titre a sauté');
    assert.ok(await page.locator('.haut .retour').isVisible(), 'bouton Retour en haut de page');
    assert.deepStrictEqual(erreurs, []);
    await ctx.close();
  });
}

test('Espaces insécables : pas de « ? », « : », « € » ou « jours » renvoyé seul à la ligne sur les pages de commande', () => {
  const fs = require('fs');
  const fautes = [];
  for (const f of ['accueil.html', 'commande.html', 'merci.html', 'resilier.html', 'desinscription.html']) {
    const s = fs.readFileSync(path.join(RACINE, 'vitrine', f), 'utf8')
      .replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' ');
    for (const bout of s.split(/<[^>]*>/)) {
      const m = bout.match(/[\w)…’'»] [?!:;»](?=\s|$|[.,])|« \w|\d [€%]|\d (?:jours?|mois)\b/);
      // Bouton « Passer au paiement » (anciennement « Payer 60 € », texte réécrit par la page) : rien à couper.
      if (m && !['Passer au paiement', 'Payer'].includes(bout.trim())) fautes.push(`${f} : « ${bout.trim().slice(0, 60)} »`);
    }
  }
  assert.deepStrictEqual(fautes, [], 'espace normale à remplacer par une insécable (\\u00a0)');
});

// ---------- 3e passe « vrai client » au téléphone (10/12) : rouges avant, verts après ----------

test('Vérifier la 4G (lien de l\'accueil) : après un oui, « Commander la tablette » s\'affiche et amène au nom du proche', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html?verifier=4g', { commander: 'attend' });
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await page.locator('#verdict.oui').waitFor({ state: 'visible' });
  // Le champ du nom du proche s'était glissé entre le verdict et le bouton : le bouton ne s'affichait plus.
  await page.locator('#continuer').waitFor({ state: 'visible', timeout: 3000 });
  assert.ok(!(await visible(page, '#proche-nom')), 'le nom du proche n\'est pas demandé pendant la simple vérification');
  await page.locator('#continuer').tap();
  await page.waitForTimeout(900);
  await capture(page, 'verif-4g-commander');
  assert.ok(await visible(page, '#proche-nom'), 'nom du proche montré');
  const b = await page.locator('#proche-nom').boundingBox();
  assert.ok(b.y >= 0 && b.y + b.height <= TEL.height, 'la page n\'amène pas au nom du proche, la prochaine chose à remplir');
  assert.ok(!/verifier/.test(page.url()));
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Commande gardée d\'avant le nom du proche : pas de « il ne reste que le paiement » au-dessus d\'un « Payer » gris', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('papote-commande')); delete d.nomProche; localStorage.setItem('papote-commande', JSON.stringify(d)); });
  await ongletNeuf(page);
  await page.waitForTimeout(500);
  assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true');
  assert.ok(!(await visible(page, '#reprise')), '« Tout est déjà rempli » affiché alors qu\'il manque le nom du proche');
  await page.locator('#payer').tap();
  assert.match(await page.locator('#manque').innerText(), /comment vous appelez votre proche/);
  await ctx.close();
});

test('Nom du proche : même règle que le serveur (« Mamie <3 » refusé et expliqué, « Ζωή » accepté)', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  await page.fill('#proche-nom', 'Mamie <3');
  assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true', 'le serveur écarterait ce nom sans rien dire : la famille partirait sans nom');
  await page.locator('#payer').tap();
  assert.match(await page.locator('#manque').innerText(), /ne peut pas contenir/);
  await page.fill('#proche-nom', 'Ζωή');
  await page.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false');
  await payer(page);
  await page.waitForTimeout(300);
  assert.strictEqual(new URL(appels[0]).searchParams.get('pnom'), 'Ζωή');
  const { nomALaCommande } = require('../../functions/nom-famille');
  for (const n of ['Mamie <3', 'Ζωή', 'Đorđe', 'Mamie [Jo]', '123', 'Mémé Lou']) {
    const client = await page.evaluate((v) => { document.getElementById('proche-nom').value = v; document.getElementById('proche-nom').dispatchEvent(new Event('input')); return !document.getElementById('ok1').hidden; }, n);
    assert.strictEqual(client, Boolean(nomALaCommande(n)), `« ${n} » : la page et le serveur ne disent pas la même chose`);
  }
  await ctx.close();
});

test('Onglet fermé pendant le paiement, site rouvert : il tient la dernière tablette, il n\'est pas renvoyé vers « Être prévenu »', async () => {
  let reservee = false;
  const { ctx, page } = await ouvrir('commande.html', {
    stock: () => !reservee,
    commander: (r) => { reservee = true; return versStripe(r); },
  });
  await remplir(page);
  await payer(page);
  await page.waitForURL(/checkout\.stripe\.test/);
  // Nouvel onglet du même navigateur : sessionStorage vide, localStorage gardé.
  const neuf = await ctx.newPage();
  await neuf.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await neuf.route(/\/(stockDisponible|api\/stock)/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ disponible: !reservee }) }));
  await neuf.route(/127\.0\.0\.1:\d+\/\?complet=1/, (r) => renvoi(r, '/accueil.html?complet=1#prevenir', 302).catch(() => {}));
  await neuf.goto(`${srv.url}/commande.html`);
  await neuf.waitForTimeout(1500);
  assert.match(neuf.url(), /commande\.html/, `renvoyé vers ${neuf.url().replace(srv.url, '')}`);
  assert.strictEqual(await neuf.inputValue('#email'), 'marie@exemple.fr');
  await ctx.close();
});

test('Page Merci : réseau qui flanche au retour de Stripe, le code, le récapitulatif et l\'entrée directe arrivent quand même', async () => {
  let n = 0;
  const { ctx, page, erreurs } = await ouvrir('merci.html?session=cs_test_audit', { commander: 'attend' });
  await page.route('**/codeCommande**', (r) => (++n === 1 ? r.abort() : r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ code: 'ABCD-EFGH', date: 1761474600, nom: 'Marie Dupont', email: 'marie@exemple.fr', payeCentimes: 6000, famille: 'https://app.mapapote.fr?code=WXYZ-2345&billet=x' }) })));
  await page.reload();
  // L'horloge de la page est arrêtée (vitrine.ouvrir) : on la fait avancer seconde par seconde jusqu'au nouvel essai.
  for (let i = 0; i < 12 && !(await visible(page, '#recap')); i++) { await page.clock.runFor(1000); await page.waitForTimeout(100); }
  assert.ok(await visible(page, '#recap'), 'récapitulatif jamais arrivé après un premier essai raté');
  assert.match(await page.getAttribute('#ouvrir-appli', 'href'), /code=/);
  assert.ok(await visible(page, '#code'));
  assert.ok(n >= 2);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Résilier : commande encore annulable, la page propose « Annuler ma commande » et dit ce qui est remboursé', async () => {
  for (const [annulation, reponse, avant, apres] of [
    [{ partie: true, montant: 6000, enAttente: false }, { remboursement: 'au-retour', montant: 6000 }, /60\s€ déjà payés vous sont remboursés dès que la tablette nous revient/, /60\s€ vous sont remboursés dès que la tablette nous revient/],
    [{ partie: false, montant: 6000, enAttente: false }, { remboursement: 'fait', montant: 6000 }, /La tablette ne partira pas.*60\s€ déjà payés vous sont remboursés tout de suite/, /sous 5 à 10 jours/],
    [{ partie: false, montant: 0, enAttente: true }, { remboursement: 'fait', montant: 0 }, /Si votre banque passe quand même le premier prélèvement, il vous est remboursé/, /Plus rien ne sera prélevé/],
  ]) {
    const { ctx, page, erreurs } = await ouvrir('resilier.html?code=ABCD-EFGH');
    await page.route('**/resilierSansCompte**', (r) => r.fulfill({ contentType: 'application/json', headers: CORS,
      body: JSON.stringify(JSON.parse(r.request().postData() || '{}').confirmer ? { etat: 'annulee', le: Date.now(), ...reponse } : { etat: 'a-confirmer', le: Date.now(), famille: 'Mamie Emma', annulation }) }));
    await page.fill('#email', 'marie@exemple.fr');
    await page.click('#verifier');
    await page.locator('#valider').waitFor({ state: 'visible' });
    assert.strictEqual(await page.textContent('#valider'), 'Annuler ma commande');
    assert.ok(!await visible(page, '#arret-resilier'));
    assert.strictEqual(await visible(page, '#retour-tablette'), annulation.partie);
    assert.match(await page.textContent('#arret-annuler'), avant);
    await page.click('#valider');
    await page.locator('#fait').waitFor({ state: 'visible' });
    assert.strictEqual(await page.textContent('#fait-titre'), 'Votre commande est annulée.');
    assert.match(await page.textContent('#fait-texte'), apres);
    assert.ok(!await visible(page, '#fait-garder'));
    assert.deepStrictEqual(erreurs, []);
    await ctx.close();
  }
});

test('Résilier : les exemples dans les champs ne sont pas en gras (ils ressemblaient à une adresse déjà remplie)', async () => {
  const { ctx, page } = await ouvrir('resilier.html');
  const poids = await page.$$eval('#email, #code', (l) => l.map((e) => getComputedStyle(e).fontWeight));
  assert.deepStrictEqual(poids, ['400', '400']);
  await ctx.close();
});

// ---------- 4e passe « vrai client » (10/12) : toutes les pages, deux onglets, Retour à chaque étape ----------

// Un onglet de plus dans le même navigateur, avec les faux services utiles (les routes de vitrine.ouvrir ne le suivent pas).
async function autreOnglet(ctx, recap) {
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-10-26T10:30:00+01:00') });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await p.route(/\/(stockDisponible|api\/stock)/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: '{"disponible":4}' }));
  await p.route('**/codeCommande**', (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify(recap) }));
  return p;
}
const RECAP4 = { code: 'ABCD-EFGH', date: 1761474600, nom: 'Marie Dupont', email: 'marie@exemple.fr', payeCentimes: 6000, famille: 'https://app.mapapote.fr?code=WXYZ-2345&billet=x' };

test('Deux onglets sur la commande, payée dans l\'un : l\'autre repart à zéro et dit que c\'est payé (plus de deuxième « Payer » à un toucher)', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  const b = await autreOnglet(ctx, RECAP4);
  await b.goto(`${srv.url}/merci.html?session=cs_test_audit`);
  await b.waitForTimeout(500);
  await page.bringToFront();
  await page.waitForFunction(() => document.getElementById('paye') && !document.getElementById('paye').hidden);
  assert.strictEqual(await page.inputValue('#email'), '', 'e-mail encore rempli');
  assert.strictEqual(await page.getAttribute('#payer', 'aria-disabled'), 'true', '« Payer » encore allumé');
  assert.ok(await page.locator('#paye').evaluate((el) => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= innerHeight), 'message hors de l\'écran');
  await capture(page, 'paye-autre-onglet');
  await page.locator('#payer').tap();
  assert.strictEqual(appels.length, 0, 'un deuxième paiement est parti');
  await ctx.close();
});

test('« Merci » rechargée par le téléphone pendant qu\'une deuxième commande se remplit : rien n\'est effacé', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  const b = await autreOnglet(ctx, RECAP4);
  await b.goto(`${srv.url}/merci.html?session=cs_test_audit`);
  await b.waitForTimeout(300);
  await page.bringToFront();
  await page.reload();
  await remplir(page);
  await b.reload();
  await b.waitForTimeout(500);
  assert.notStrictEqual(await page.inputValue('#email'), '', 'deuxième commande effacée');
  assert.strictEqual(await page.getAttribute('#payer', 'aria-disabled'), 'false');
  await ctx.close();
});

test('Payée, puis Retour jusqu\'à la commande : pas de page à moitié remplie par le navigateur, « Votre commande est bien enregistrée »', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page);
  await payer(page);
  await page.waitForURL(/checkout\.stripe\.test/);
  await page.click('#payer');
  await page.waitForURL(/merci\.html/);
  await page.waitForTimeout(500);
  await page.goBack();
  await page.goBack();
  await page.waitForURL(/commande\.html/);
  await page.waitForTimeout(800);
  for (const c of ['#email', '#destinataire', '#cp', '#adresse', '#proche-nom']) assert.strictEqual(await page.inputValue(c), '', `${c} remis par le navigateur`);
  assert.ok(await visible(page, '#paye'));
  // Une nouvelle commande reste possible : la page se remplit et « Payer » s'allume.
  await remplir(page, { email: 'marie@exemple.fr' });
  await ctx.close();
});

test('Page Merci : « Ouvrir l\'appli » touché avant que la famille soit prête ouvre quand même l\'appli connectée', async () => {
  let pret = false;
  const { ctx, page, erreurs } = await ouvrir('merci.html?session=cs_test_audit', { commander: 'attend' });
  await page.route('**/codeCommande**', (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ ...RECAP4, famille: pret ? RECAP4.famille : null }) }));
  await ctx.route(/app\.mapapote\.fr/, (r) => r.fulfill({ contentType: 'text/html', body: '<title>Appli</title>' }));
  await page.reload();
  await page.waitForTimeout(300);
  const [onglet] = await Promise.all([ctx.waitForEvent('page'), page.locator('#ouvrir-appli').tap()]);
  assert.strictEqual(await page.locator('#ouvrir-appli').innerText(), 'Un instant…');
  pret = true;
  for (let i = 0; i < 6 && !/billet=/.test(onglet.url()); i++) { await page.clock.runFor(1000); await page.waitForTimeout(150); }
  assert.match(onglet.url(), /code=WXYZ-2345&billet=x/, `onglet ouvert sur ${onglet.url()}`);
  assert.strictEqual(await page.locator('#ouvrir-appli').innerText(), 'Ouvrir l\'appli Papote');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Très petit écran (280 px) : « Papote » ne se coupe plus en deux à côté de « Retour »', async () => {
  for (const f of ['merci.html', 'resilier.html', 'desinscription.html?c=abc', 'commande.html']) {
    const { ctx, page } = await ouvrir(f, { taille: { width: 280, height: 600, mobile: true } });
    const h = await page.$eval('.haut > a:first-child', (a) => a.getBoundingClientRect().height);
    const r = await page.$eval('.haut .retour', (a) => a.getBoundingClientRect().right);
    assert.ok(h < 50, `${f} : logo sur deux lignes (${Math.round(h)} px de haut)`);
    assert.ok(r <= 280 - 8, `${f} : « Retour » collé au bord (${Math.round(r)} px)`);
    await ctx.close();
  }
});

test('Adresse « ?complet=1 » rouverte quand les tablettes sont revenues : « Commander » revient, plus de « Plus de tablette »', async () => {
  const { ctx, page, erreurs } = await ouvrir('accueil.html?complet=1#prevenir');
  await page.waitForTimeout(600);
  assert.ok(!(await visible(page, '#prevenir')), '« Être prévenu » encore affiché');
  assert.ok(!(await visible(page, '#hero-complet')));
  assert.strictEqual(await page.locator('.hero .js-commander').innerText(), 'Commander');
  assert.match(await page.getAttribute('.hero .js-commander', 'href'), /commande\.html/);
  assert.doesNotMatch(page.url(), /complet/);
  await page.locator('.hero .js-commander').tap();
  await page.waitForURL(/commande\.html/);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

// Sur la box, ni ville ni adresse (Tanguy, 30/12) : elles ne servaient à rien.
async function remplirBox(page) {
  await page.fill('#proche-nom', 'Mamie Emma');
  await page.fill('#cp', '69001');
  await page.locator('#points .point:not(.fantome)').first().click();
  await page.fill('#destinataire', 'Marie Dupont');
  await page.fill('#email', 'marie@exemple.fr');
  await page.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false');
}

test('Offre sur la box : 19,90 €, la ville n\'est jamais demandée ni envoyée, gardée au rechargement', async () => {
  const { ctx, page, erreurs, appels } = await ouvrir('commande.html?formule=wifi', { commander: 'attend' });
  assert.ok(await page.locator('#formules input[value=wifi]').isChecked());
  assert.match(await page.locator('#barre-mensuel').innerText(), /19,90/);
  assert.ok(!(await visible(page, '#adresse')), 'la ville est encore demandée');
  assert.ok(!(await visible(page, '#verdict')), 'encadré sous le choix de la box');
  await page.fill('#email', 'marie@exemple.fr');
  assert.match(await page.locator('#manque').innerText(), /comment vous appelez votre proche/);
  await remplirBox(page);
  // Retour du serveur sans « ?formule » : toujours la box, toujours prête à payer.
  await page.goto(page.url().replace(/commande\.html.*/, 'commande.html?erreur=1'));
  assert.ok(await page.locator('#formules input[value=wifi]').isChecked(), 'repassée à la carte SIM');
  assert.ok(!(await visible(page, '#adresse')));
  await payer(page);
  await page.waitForTimeout(300);
  assert.match(appels[0], /formule=wifi/);
  assert.doesNotMatch(appels[0], /padr|plat=|plon=|pinsee/);
  assert.match(appels[0], /pnom=Mamie/);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('Offre changée en route : la ville disparaît avec la box, revient avec la carte SIM et sa 4G est vérifiée', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: 'attend' });
  assert.ok(await page.locator('#formules input[value=sim]').isChecked());
  assert.ok(await visible(page, '#adresse'));
  await remplir(page);
  assert.match(await page.locator('#payer').getAttribute('href'), /formule=sim.*padr=/);
  await page.locator('#formules input[value=wifi]').check();
  assert.ok(!(await visible(page, '#adresse')));
  assert.ok(!(await visible(page, '#verdict')), 'encadré sous le choix de la box');
  assert.match(await page.locator('#payer').getAttribute('href'), /formule=wifi/);
  assert.doesNotMatch(await page.locator('#payer').getAttribute('href'), /padr/);
  await page.locator('#formules input[value=sim]').check();
  await page.getByText('La 4G passe bien chez votre proche.').waitFor();
  assert.match(await page.locator('#payer').getAttribute('href'), /formule=sim.*padr=/);
  await ctx.close();
});

test('Box puis carte SIM sans ville donnée : la ville est demandée, « Payer » attend', async () => {
  const { ctx, page } = await ouvrir('commande.html?formule=wifi');
  await remplirBox(page);
  await page.locator('#formules input[value=sim]').check();
  assert.ok(await visible(page, '#adresse'));
  assert.ok(!(await visible(page, '#verdict')));
  assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true');
  assert.match(await page.locator('#manque').innerText(), /la ville de votre proche/);
  await ctx.close();
});

test('Menu du haut sur la commande et « Comprendre Papote » : pas de « Commander », Retour du téléphone le ferme, rien de tapé n\'est perdu', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html?formule=sim');
  const nom = page.getByPlaceholder('Ex. : Mamie Emma');
  await nom.fill('Mamie Lou');
  const ouvert = () => page.evaluate(() => document.getElementById('haut').classList.contains('ouvert'));
  await page.locator('#menu-bouton').click();
  assert.strictEqual(await ouvert(), true);
  assert.doesNotMatch(await page.locator('#menu').innerText(), /Commander/);
  await page.goBack();
  assert.strictEqual(await ouvert(), false);
  assert.strictEqual(await nom.inputValue(), 'Mamie Lou');
  await page.goto(page.url().replace(/commande\.html.*/, 'decouvrir.html'));
  await page.locator('#suivant').click();
  await page.waitForTimeout(700);
  const etape = () => page.locator('#barres i.on').count();
  assert.strictEqual(await etape(), 2);
  await page.locator('#menu-bouton').click();
  assert.doesNotMatch(await page.locator('#menu').innerText(), /Commander/);
  await page.goBack();
  assert.strictEqual(await ouvert(), false);
  assert.strictEqual(await etape(), 2, 'le menu refermé laisse sur la même étape');
  await page.locator('#tour-retour').click();
  await page.waitForTimeout(700);
  assert.strictEqual(await etape(), 1);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});

test('« Plus que 2 tablettes disponibles » : seulement quand le serveur donne le nombre, jamais à qui revient de son paiement (Tanguy, 29/12)', async () => {
  for (const taille of TELEPHONES) {
    const { ctx, page, erreurs } = await ouvrir('commande.html', { taille, stock: () => ({ disponible: true, ouvert: true, reste: 2, bientot: true }) });
    await page.locator('.ligne-stock').waitFor();
    assert.strictEqual(await page.locator('.ligne-stock').innerText(), 'Plus que 2 tablettes disponibles. Les suivantes arrivent bientôt.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page trop large');
    await page.locator('.ligne-stock').scrollIntoViewIfNeeded();
    await capture(page, `plus-que-2-${taille.width}`);
    assert.deepStrictEqual(erreurs, []);
    await ctx.close();
  }
  for (const [stock, session] of [[{ disponible: true }, null], [{ disponible: false }, null], [{ disponible: true, reste: 1 }, { 'papote-paiement': String(new Date('2026-10-26T10:20:00+01:00').getTime()) }]]) {
    const { ctx, page } = await ouvrir('commande.html', { stock: () => stock, session });
    await page.waitForTimeout(500);
    assert.strictEqual(await page.locator('.ligne-stock').count(), 0, JSON.stringify(stock));
    await ctx.close();
  }
});

// ---------- Passe d'un agent neuf sur la seule page de commande (31/12) ----------

const barreDit = (page, re) => page.waitForFunction((r) => { const m = document.getElementById('manque'); return !m.hidden && new RegExp(r).test(m.textContent); }, re.source);
const pointsLa = (page) => page.locator('#points .point:not(.fantome)').first().waitFor();

test('Page rechargée sans point relais choisi : la liste revient toute seule', async () => {
  const { ctx, page, erreurs } = await ouvrir('commande.html');
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await pointsLa(page);
  await page.fill('#proche-nom', 'Mamie');
  await page.reload();
  await pointsLa(page);
  assert.strictEqual(await page.inputValue('#cp'), '69001');
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});
test('Point relais refusé par le serveur (?refus=relais) : la liste est là pour en choisir un autre', async () => {
  const { ctx, page } = await ouvrir('commande.html', { commander: (r) => renvoi(r, `${srv.url}/commande.html?refus=relais`) });
  await remplir(page);
  await payer(page);
  await page.locator('#avis').waitFor({ state: 'visible' });
  await pointsLa(page);
  await ctx.close();
});
test('E-mail que la page de paiement refuserait : arrêté avant, avec la raison ; un copier-coller est nettoyé', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page);
  for (const [mel, re] of [['sophié@gmail.com', /enlever l'accent/], ['sophie.@gmail.com', /corriger votre e-mail/], ['sophie.gmail.com', /corriger votre e-mail/]]) {
    await page.fill('#email', mel);
    await page.locator('#email').blur();
    await barreDit(page, re);
    assert.strictEqual(await page.locator('#payer').getAttribute('aria-disabled'), 'true', mel);
  }
  for (const mel of ['<sophie@gmail.com>', 'mailto:sophie@gmail.com', 'sophie@gmail.com. ']) {
    await page.fill('#email', mel);
    await page.locator('#email').blur();
    assert.strictEqual(await page.inputValue('#email'), 'sophie@gmail.com');
    assert.strictEqual(new URL(await page.locator('#payer').getAttribute('href')).searchParams.get('email'), 'sophie@gmail.com');
  }
  await ctx.close();
});
test('Ville tapée mais pas choisie : la barre dit de la toucher ; Entrée la choisit', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().waitFor();
  await page.fill('#proche-nom', 'Mamie');
  await barreDit(page, /Touchez la ville de votre proche dans la liste/);
  await page.fill('#adresse', 'Lyon');
  await page.locator('#adresse').press('Enter'); // avant l'arrivée de la liste
  await page.locator('#verdict.oui').waitFor();
  await ctx.close();
});
test('Arrondissement : la 4G est lue pour la ville entière, l\'adresse n\'est pas demandée', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  const vus = [];
  await page.route(/data\.geopf\.fr/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ features: [{ geometry: { coordinates: [4.85, 45.75] },
    properties: { label: 'Lyon 3e Arrondissement', name: 'Lyon 3e Arrondissement', postcode: '69003', citycode: '69383', context: '69, Rhône', type: 'municipality' } }] }) }));
  await page.route('**/couverture?**', (r) => { const i = new URL(r.request().url()).searchParams.get('insee'); vus.push(i); return r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ part: 1, eligible: i === '69123' }) }); });
  await page.fill('#adresse', 'lyon 3');
  await page.locator('#suggestions .point').first().click();
  await page.locator('#verdict.oui').waitFor();
  assert.deepStrictEqual(vus, ['69123']);
  await ctx.close();
});
test('Code postal avec une espace, ou 75000 : compris', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  const codes = [];
  await page.route(/geo\.api\.gouv\.fr/, (r) => { const c = new URL(r.request().url()).searchParams.get('codePostal'); codes.push(c); return r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify([{ nom: 'Paris', code: '75056', codesPostaux: [c], centre: { coordinates: [2.35, 48.86] }, departement: { code: '75', nom: 'Paris' } }]) }); });
  await page.fill('#adresse', '75000');
  await page.locator('#suggestions .point').first().waitFor();
  await page.fill('#cp', '69 001');
  await pointsLa(page);
  assert.strictEqual(await page.inputValue('#cp'), '69001');
  assert.deepStrictEqual(codes, ['75001', '69001']);
  await ctx.close();
});
test('Aucun point relais à ce code postal : la page le dit, sans ouvrir la carte', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.route(/servicepoints\.sendcloud\.sc/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: '[]' }));
  await page.fill('#cp', '69001');
  await page.locator('#erreur-carte').waitFor({ state: 'visible' });
  assert.match(await page.locator('#erreur-carte').innerText(), /Aucun point relais trouvé\.\s+Vérifiez le code postal\./);
  assert.ok(!(await visible(page, '#points')));
  await ctx.close();
});
test('Retour du téléphone sur « C\'est bien votre e-mail ? » : la fenêtre se ferme, la commande reste', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page);
  const avant = await page.evaluate(() => history.length);
  await page.locator('#payer').tap();
  await page.locator('#mel-boite').waitFor();
  await page.goBack();
  await page.locator('#mel-boite').waitFor({ state: 'hidden' });
  assert.match(page.url(), /commande\.html/);
  assert.strictEqual(await page.inputValue('#email'), 'marie@exemple.fr');
  // Rouverte puis payée : une seule page de plus dans l'historique.
  await payer(page);
  await page.waitForURL(/checkout\.stripe\.test/);
  assert.ok(await page.evaluate(() => history.length) <= avant + 2);
  await page.goBack();
  await page.waitForURL(/commande\.html/);
  assert.ok(!(await visible(page, '#mel-boite')));
  await ctx.close();
});
test('Petit téléphone : le prix des deux offres reste dans son cadre ; le numéro du point relais est avant la rue', async () => {
  const { ctx, page } = await ouvrir('commande.html', { taille: TELEPHONES[0] });
  const reste = await page.evaluate(() => [...document.querySelectorAll('.formules .opt')].map((o) => o.getBoundingClientRect().right - o.querySelector('.prix').getBoundingClientRect().right));
  for (const r of reste) assert.ok(r >= 10, `prix à ${r} px du bord`);
  await page.fill('#cp', '69001');
  await pointsLa(page);
  assert.match(await page.locator('#points .point').first().innerText(), /12 Rue Carnot, 69001 Lyon/);
  await ctx.close();
});

// 2e passe du 31/12 : ce qui change pendant que le réseau répond lentement.
const json = (corps) => ({ contentType: 'application/json', headers: CORS, body: JSON.stringify(corps) });
const attends = (ms) => new Promise((ok) => setTimeout(ok, ms));
const COMMANDER_TOUT = { padr: 'Brousse', pinsee: '63056' };
test('Réseau lent : ville changée pendant la vérification, la réponse de la première ne compte plus (écran, commande, page rechargée)', async () => {
  const { ctx, page, appels, erreurs } = await ouvrir('commande.html', { commander: 'attend' });
  let lyonRendue;
  const lyon = new Promise((ok) => { lyonRendue = ok; });
  await page.route('**/couverture?**', async (r) => {
    const deLyon = new URL(r.request().url()).searchParams.get('insee') === '69123';
    if (deLyon) await attends(900);
    await r.fulfill(json({ part: 1, eligible: true })).catch(() => {});
    if (deLyon) lyonRendue();
  });
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await page.fill('#adresse', 'brousse');
  assert.ok(!(await visible(page, '#verification')), '« Vérification… » de la ville effacée');
  await lyon; await attends(150);
  assert.ok(!(await visible(page, '#verdict')), 'verdict de Lyon affiché sous « brousse »');
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await page.fill('#adresse', 'brousse');
  await page.locator('#suggestions .point').nth(1).click();
  await page.locator('#verdict.oui').waitFor();
  await attends(1100);
  await page.fill('#proche-nom', 'Mamie');
  await page.locator('#points .point:not(.fantome)').first().click();
  await page.fill('#destinataire', 'Marie Dupont');
  await page.fill('#email', 'marie@exemple.fr');
  await page.reload();
  assert.strictEqual(await page.inputValue('#adresse'), 'Brousse');
  await payer(page);
  await page.waitForFunction(() => document.getElementById('payer').classList.contains('attend'));
  await attends(200);
  const q = new URL(appels[0]).searchParams;
  for (const [k, v] of Object.entries(COMMANDER_TOUT)) assert.strictEqual(q.get(k), v);
  assert.deepStrictEqual(erreurs, []);
  await ctx.close();
});
test('Réseau lent : la réponse de la 4G ne vole pas le curseur à celui qui écrit déjà ailleurs', async () => {
  const { ctx, page } = await ouvrir('commande.html', { taille: { width: 1280, height: 800, mobile: false } });
  await page.route('**/couverture?**', async (r) => { await attends(700); await r.fulfill(json({ part: 1, eligible: true })); });
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await page.click('#email');
  await page.keyboard.type('marie.dupont@exemple.fr', { delay: 60 });
  await page.locator('#verdict.oui').waitFor();
  assert.strictEqual(await page.inputValue('#email'), 'marie.dupont@exemple.fr');
  assert.strictEqual(await page.inputValue('#proche-nom'), '');
  await ctx.close();
});
test('4G qui ne répond pas : la barre dit de toucher « Réessayer » ; page rechargée, la ville est toujours là et revérifiée', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  let panne = true;
  await page.route('**/couverture?**', (r) => (panne ? r.abort() : r.fulfill(json({ part: 1, eligible: true }))));
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().click();
  await page.locator('#verdict .reessayer').waitFor();
  await page.fill('#proche-nom', 'Mamie');
  await barreDit(page, /Touchez « Réessayer »/);
  panne = false;
  await page.reload();
  await page.locator('#verdict.oui').waitFor();
  assert.strictEqual(await page.inputValue('#adresse'), 'Lyon');
  await ctx.close();
});
test('Recherche de la ville : « Recherche… » quand elle tarde, « Réessayer » en panne, et la liste ne se rouvre pas après le choix', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  let mode = 'lent';
  await page.route(/data\.geopf\.fr|geo\.api\.gouv\.fr/, async (r) => {
    if (mode === 'panne') return r.abort();
    if (mode === 'lent') await attends(1800);
    return /geopf/.test(r.request().url()) ? r.fallback() : r.abort();
  });
  await page.fill('#adresse', 'lyon');
  await page.locator('#verification').waitFor();
  assert.strictEqual(await page.locator('#verification').innerText(), 'Recherche…');
  await page.locator('#suggestions .point').first().waitFor();
  assert.ok(!(await visible(page, '#verification')));
  await page.fill('#adresse', 'lyon ');
  await attends(400); // la nouvelle recherche est partie, l'ancienne liste est encore là
  await page.locator('#suggestions .point').first().click();
  await page.locator('#verdict.oui').waitFor();
  await attends(1900);
  assert.ok(!(await visible(page, '#suggestions')), 'liste rouverte après le choix');
  mode = 'panne';
  await page.fill('#adresse', 'privas');
  await page.locator('#verdict .reessayer').waitFor();
  mode = 'ok';
  await page.locator('#verdict .reessayer').click();
  await page.locator('#suggestions .point').first().waitFor();
  assert.ok(!(await visible(page, '#verdict')));
  await ctx.close();
});
test('Points relais : celui déjà choisi reste affiché si la recherche suivante ne trouve rien ; l\'ancien code n\'est plus montré sous le nouveau', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page);
  await page.route(/geo\.api\.gouv\.fr/, async (r) => { await attends(800); return r.fallback(); });
  await page.fill('#cp', '63490');
  assert.strictEqual(await page.locator('#points .point:not(.fantome)').count(), 0);
  await page.fill('#cp', '6349'); // effacé pendant l'attente
  assert.ok(!(await visible(page, '#points')));
  assert.ok(await visible(page, '#choisi'));
  await page.route(/servicepoints\.sendcloud\.sc/, (r) => r.fulfill(json([])));
  await page.fill('#cp', '69001');
  await page.locator('#erreur-carte').waitFor();
  assert.match(await page.locator('#choisi').innerText(), /Tabac Le Carnot/);
  await ctx.close();
});
test('« Autour de moi » : le refus s\'efface dès le code postal tapé ; la position trouvée retire le choix de ville et reste au rechargement', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.route(/geocodage\/reverse/, (r) => r.fulfill(json({ features: [{ properties: { postcode: '69002' } }] })));
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (oui, non) => non({ code: 1 }); });
  await page.click('#autour');
  await page.locator('#erreur-position').waitFor();
  await page.fill('#cp', '63490');
  await page.locator('#ville-champ').waitFor();
  assert.ok(!(await visible(page, '#erreur-position')));
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (oui) => oui({ coords: { latitude: 45.75, longitude: 4.83 } }); });
  await page.click('#autour');
  await pointsLa(page);
  await page.waitForFunction(() => document.getElementById('cp').value === '69002');
  assert.ok(!(await visible(page, '#ville-champ')));
  await page.reload();
  assert.strictEqual(await page.inputValue('#cp'), '69002');
  await ctx.close();
});

// ---------- 3e passe, 01/01 ----------
// Fausse carte Sendcloud : garde ses deux réponses (point choisi, carte fermée).
const carteFausse = (page) => page.route(/embed\.sendcloud\.sc/, (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.cartes = 0; window.sendcloud = { servicePoints: { open: (o, choisi, ferme) => { window.cartes += 1; window.fermerCarte = () => ferme(["Closed"]); window.choisirCarte = choisi; } } };' }));
test('La page de paiement s\'ouvre : un toucher de plus ne change rien à la commande ; si elle ne vient pas, « Payer » revient', async () => {
  const { ctx, page, appels } = await ouvrir('commande.html', { commander: 'attend' });
  await remplir(page);
  const avant = await page.evaluate(() => JSON.parse(localStorage.getItem('papote-commande')).relais.id);
  await payer(page);
  await page.waitForFunction(() => document.getElementById('payer').classList.contains('attend'));
  await page.evaluate(() => document.querySelectorAll('#points .point')[1].scrollIntoView({ block: 'center', behavior: 'instant' }));
  const b = await page.locator('#points .point').nth(1).boundingBox();
  await page.touchscreen.tap(b.x + 40, b.y + b.height / 2);
  assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('papote-commande')).relais.id), avant);
  await page.clock.runFor(31000);
  assert.ok(!(await visible(page, '#vers-paiement')), 'écran d\'attente sans fin');
  assert.match(await page.locator('#manque').innerText(), /La page de paiement ne s'ouvre pas\./);
  await page.locator('#payer').tap();
  await attends(200);
  assert.strictEqual(appels.length, 2);
  await ctx.close();
});
test('Réseau lent, téléphone : la réponse de la 4G ne fait plus sauter la page de celui qui est déjà plus bas', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.route('**/couverture?**', async (r) => { await attends(1800); await r.fulfill(json({ part: 1, eligible: true })); });
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().tap();
  await pointsLa(page);
  await page.locator('#points .point').nth(1).tap();
  await attends(900);
  const avant = await page.evaluate(() => scrollY);
  assert.ok(avant > 100);
  await page.waitForFunction(() => document.querySelector('#verdict.oui'));
  await attends(900);
  const apres = await page.evaluate(() => scrollY);
  assert.ok(Math.abs(apres - avant) < 80, `page remontée de ${avant} à ${apres}`);
  await ctx.close();
});
test('« Autour de moi » lent : le code postal tapé entre-temps n\'est pas remplacé par la position', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.route(/geocodage\/reverse/, (r) => r.fulfill(json({ features: [{ properties: { postcode: '75015' } }] })));
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (oui) => { window.position = () => oui({ coords: { latitude: 48.84, longitude: 2.3 } }); }; });
  await page.click('#autour');
  await page.fill('#cp', '69001');
  await pointsLa(page);
  const positions = [];
  page.on('request', (r) => { if (/latitude=48/.test(r.url())) positions.push(r.url()); });
  await page.evaluate(() => window.position());
  await attends(400);
  assert.strictEqual(await page.inputValue('#cp'), '69001');
  assert.strictEqual(positions.length, 0);
  assert.match(await page.locator('#autour').innerText(), /Autour de moi/);
  await ctx.close();
});
test('Points relais en panne : la carte ne s\'ouvre pas sur celui qui écrit ailleurs ; fermée, il reste toujours un bouton', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await carteFausse(page);
  await page.route(/servicepoints\.sendcloud\.sc/, (r) => r.abort());
  await page.fill('#cp', '69001');
  await page.click('#email');
  for (let i = 0; i < 4; i++) { await page.clock.runFor(1000); await attends(150); }
  assert.ok(!(await page.evaluate(() => window.cartes)), 'carte ouverte pendant la frappe');
  assert.ok(await visible(page, '#voir-carte'));
  assert.ok(await visible(page, '#reessayer-relais'));
  // Sans rien faire d'autre : la carte s'ouvre ; fermée sans choisir, l'étape 2 n'est pas vide.
  await page.fill('#cp', '');
  await page.fill('#cp', '69002');
  for (let i = 0; i < 4; i++) { await page.clock.runFor(1000); await attends(150); }
  assert.strictEqual(await page.evaluate(() => window.cartes), 1);
  await page.evaluate(() => window.fermerCarte());
  assert.ok(await visible(page, '#voir-carte'), 'plus rien à toucher');
  await ctx.close();
});
test('Étape 2 : 75000 cherche dans Paris ; Entrée sur un code incomplet n\'ouvre pas de champ « Ville »', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  const adresses = [];
  await page.route(/servicepoints\.sendcloud\.sc/, (r) => { adresses.push(new URL(r.request().url()).searchParams.get('address')); return r.fallback(); });
  await page.fill('#cp', '690');
  await page.press('#cp', 'Enter');
  await attends(300);
  assert.ok(!(await visible(page, '#ville-libre')));
  assert.deepStrictEqual(adresses, []);
  await page.fill('#cp', '75000');
  await pointsLa(page);
  assert.match(adresses[0], /^75001/);
  await ctx.close();
});
test('Ville de deux lettres (Eu) : trouvée par son nom ; box choisie pendant une recherche en panne : aucun message', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.route(/geo\.api\.gouv\.fr/, (r) => r.fulfill(json([['Saint-Eugène', '02694'], ['Eu', '76255']].map(([nom, code]) => ({ nom, code, codesPostaux: ['76260'], centre: { coordinates: [1.4, 50] }, departement: { code: '76', nom: 'Seine-Maritime' } })))));
  await page.fill('#adresse', 'eu');
  await page.locator('#suggestions .point').first().waitFor();
  assert.strictEqual(await page.locator('#suggestions .point').count(), 1);
  await page.route(/geo\.api\.gouv\.fr|data\.geopf\.fr/, async (r) => { await attends(500); return r.abort(); });
  await page.fill('#adresse', 'privas');
  await attends(350);
  await page.locator('#formules .opt').nth(1).tap();
  await attends(1500);
  assert.ok(!(await visible(page, '#verdict')));
  await page.unroute(/geo\.api\.gouv\.fr|data\.geopf\.fr/);
  await page.locator('#formules .opt').first().tap(); // de nouveau la carte SIM : la liste de la ville tapée revient
  await page.locator('#suggestions .point').first().waitFor();
  await ctx.close();
});

// Vu sur le vrai Sendcloud le 01/01 : code inconnu = erreur 400 ; apostrophes doublées ; des points à 8 000 km sans « radius ».
test('Points relais comme le vrai service les donne : code inconnu dit tout de suite, apostrophes simples, 50 km au plus', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await carteFausse(page);
  const rayons = [];
  await page.route(/servicepoints\.sendcloud\.sc/, (r) => {
    const q = new URL(r.request().url()).searchParams; rayons.push(q.get('radius'));
    return /00000/.test(q.get('address')) ? r.fulfill({ ...json({ error: { code: 400 } }), status: 400 })
      : r.fulfill(json([{ id: 7, name: 'BAR DE L\'\'EUROPE', street: 'RUE DE L\'\'HOTEL DE VILLE', house_number: '48', postal_code: '75004', city: 'PARIS', country: 'FR', distance: 400 }]));
  });
  await page.fill('#cp', '00000');
  for (let i = 0; i < 4; i++) { await page.clock.runFor(1000); await attends(100); }
  assert.match(await page.locator('#erreur-carte').innerText(), /Aucun point relais trouvé/);
  assert.ok(!(await page.evaluate(() => window.cartes)));
  await page.fill('#cp', '75004');
  await pointsLa(page);
  assert.match(await page.locator('#points').innerText(), /BAR DE L'EUROPE\s+48 RUE DE L'HOTEL DE VILLE, 75004/);
  assert.ok(rayons.every((x) => x === '50000'));
  await ctx.close();
});

// ---------- 4e passe, 01/01 ----------
test('Offre changée sur la page : le Retour depuis le paiement ne remet pas celle du lien de l\'accueil', async () => {
  for (const [lien, prise] of [['wifi', 'sim'], ['sim', 'wifi']]) {
    const { ctx, page, appels } = await ouvrir(`commande.html?formule=${lien}`);
    await page.locator(`#formules input[value=${prise}]`).check();
    await (prise === 'sim' ? remplir(page) : remplirBox(page));
    await payer(page);
    await page.waitForURL(/stripe/);
    assert.match(appels[0], new RegExp(`formule=${prise}`));
    await page.goBack();
    await page.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false');
    await page.reload(); // Safari et les téléphones pleins rechargent la page au Retour
    assert.ok(await page.locator(`#formules input[value=${prise}]`).isChecked(), `repassée à « ${lien} »`);
    assert.match(await page.locator('#payer').getAttribute('href'), new RegExp(`formule=${prise}`));
    await ctx.close();
  }
});
test('Paiement abandonné au bout de 30 s : sa réponse en retard n\'ouvre plus la page de l\'ancienne commande', async () => {
  // Un vrai serveur lent, sur un autre site comme en vrai, et le navigateur de l'essai qui ne se met plus entre les deux :
  // dès qu'il surveille les demandes, WebKit rend une réponse que la page a pourtant arrêtée (GitHub, 02/01 ; la même
  // page, dans un vrai WebKit sans surveillance, coupe bien sa demande). Rien ne part sur internet : fetch est bouché.
  let repondre = null, coupee = false;
  const lent = http.createServer((q, r) => {
    if (q.url === '/stripe') { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end('<title>Stripe (faux)</title>'); return; }
    if (!q.url.startsWith('/paiement')) { r.writeHead(404); r.end(); return; }
    r.on('close', () => { coupee = !r.writableEnded; });
    repondre = () => { r.writeHead(303, { Location: '/stripe' }); r.end(); };
  });
  await new Promise((ok) => lent.listen(0, ok));
  lent.unref();
  const { ctx, page } = await ouvrir('commande.html');
  await remplir(page);
  await page.locator('#payer').tap();
  await page.locator('#mel-oui:not([aria-disabled])').waitFor();
  await page.evaluate((url) => {
    window.fetch = () => new Promise(() => {});
    navigator.sendBeacon = () => true;
    document.getElementById('payer').addEventListener('click', (e) => { if (!e.defaultPrevented) e.currentTarget.href = url; });
  }, `http://localhost:${lent.address().port}/paiement`);
  await page.unrouteAll();
  await ctx.unrouteAll();
  // Tout est programmé d'avance : le navigateur de l'essai n'obéit plus pendant qu'une page s'ouvre. Les 30 s en durent 0,3.
  // L'autre point choisi se dit par la console, qui arrive quand même : sur une machine lente, 2,2 s ne suffisaient pas.
  const change = page.waitForEvent('console', { predicate: (m) => m.text() === 'autre point choisi', timeout: 30000 });
  await page.evaluate(() => {
    const vrai = window.setTimeout;
    window.setTimeout = (f, ms) => vrai(f, ms === 30000 ? 300 : ms);
    vrai(() => { document.querySelectorAll('#points .point')[1].click(); console.log('autre point choisi'); }, 1500);
    vrai(() => document.getElementById('mel-oui').click(), 50);
  });
  await change;
  await attends(400);
  assert.ok(repondre, 'paiement pas demandé');
  repondre();
  await attends(800);
  assert.match(page.url(), /commande\.html/, `paiement ouvert avec l'ancien point relais (demande coupée : ${coupee})`);
  assert.ok(coupee, 'demande de paiement pas arrêtée');
  await ctx.close();
  lent.closeAllConnections();
  lent.close();
});

test('Code postal tapé par le client à l\'étape 2 : ni la 4G relancée, ni l\'offre changée, ni la page rechargée ne le remplacent', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  let panne = true;
  await page.route('**/couverture?**', (r) => (panne ? r.fulfill({ status: 500, body: '' }) : r.fulfill(json({ part: 1, eligible: true }))));
  const positions = [];
  page.on('request', (r) => { if (/servicepoints.*latitude=/.test(r.url())) positions.push(r.url()); });
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().tap();
  await page.locator('#verdict .reessayer').waitFor();
  assert.strictEqual(await page.inputValue('#cp'), '69001', 'rempli par la ville du proche');
  await page.fill('#cp', '75015');
  await pointsLa(page);
  positions.length = 0;
  const reste = async (quand) => { await attends(300); assert.strictEqual(await page.inputValue('#cp'), '75015', quand); assert.deepStrictEqual(positions, [], quand); };
  await page.reload();
  await page.locator('#verdict .reessayer').waitFor();
  await pointsLa(page);
  await reste('rechargée');
  panne = false;
  await page.locator('#verdict .reessayer').tap();
  await page.waitForFunction(() => document.querySelector('#verdict.oui'));
  await reste('Réessayer');
  await page.locator('#formules .opt').nth(1).tap();
  await reste('box');
  await page.locator('#formules .opt').first().tap();
  await page.waitForFunction(() => document.querySelector('#verdict.oui'));
  await reste('carte SIM');
  await ctx.close();
});
test('Page rechargée, box puis carte SIM : l\'adresse gardée est de nouveau écrite dans son champ', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.fill('#adresse', 'brousse');
  await page.locator('#suggestions .point').nth(1).tap();
  await page.getByText('la 4G dépend des rues').waitFor();
  await page.fill('#adresse', 'fougère');
  await page.locator('#suggestions .point').nth(1).tap();
  await page.waitForFunction(() => document.querySelector('#verdict.oui'));
  await page.reload();
  await page.locator('#formules .opt').nth(1).tap();
  await page.locator('#formules .opt').first().tap();
  await page.waitForFunction(() => document.querySelector('#verdict.oui'));
  assert.match(await page.inputValue('#adresse'), /Fougère/);
  await ctx.close();
});
test('Vérifier la 4G avec une ville déjà gardée, puis « Commander la tablette » : les points relais sont là', async () => {
  const { ctx, page } = await ouvrir('commande.html');
  await page.fill('#adresse', 'lyon');
  await page.locator('#suggestions .point').first().tap();
  await page.waitForFunction(() => document.querySelector('#verdict.oui'));
  await page.goto(page.url().replace(/commande\.html.*/, 'commande.html?verifier=4g'));
  await page.locator('#continuer').tap();
  await pointsLa(page);
  await ctx.close();
});

// Tanguy, 31/12 : aucun petit texte d'explication dans le formulaire. Deux avaient été retirés le matin, d'autres oubliés.
test('Petits textes : aucun dans le formulaire, sauf celui de la pièce d\'identité', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../vitrine/commande.html'), 'utf8');
  const form = html.slice(html.indexOf('id="etape-proche"'), html.indexOf('class="promesse"'));
  const petits = [...form.matchAll(/<small(?![^>]*hidden)[^>]*>([^<]+)<\/small>/g)].map((m) => m[1]).filter((t) => t !== 'par mois');
  assert.deepEqual(petits, ['Tapez votre code postal.', 'Comme sur la pièce d\'identité.'], 'le premier est dans une erreur cachée');
  assert.match(html, /dire\(true, 'La 4G passe bien chez votre proche\.'\);/);
  assert.match(html, /id="reprise" hidden>Votre commande vous attend\.<\/p>/);
});

// DIAGNOSTIC (à ne pas publier) : quelles façons arrêtent vraiment un paiement déjà demandé, dans ce moteur.
test('DIAGNOSTIC arrêt', { timeout: 170000 }, async () => {
  let fin = null, etat = '', fois = 0;
  const lent = http.createServer((q, r) => {
    if (q.url.startsWith('/page')) { const rep = () => { r.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }); r.end('<title>page</title><body>page'); }; if (fois++) setTimeout(rep, 600); else rep(); return; }
    if (q.url.startsWith('/stripe')) { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end('<title>stripe</title>stripe'); return; }
    if (!q.url.startsWith('/paiement')) { r.writeHead(404); r.end(); return; }
    etat = 'demandée'; r.on('close', () => { if (!r.writableEnded) etat = 'coupée'; });
    fin = () => { if (!r.destroyed) { r.writeHead(303, { Location: '/stripe' }); r.end(); } };
  });
  await new Promise((ok) => lent.listen(0, ok)); lent.unref();
  const port = lent.address().port;
  const cas = {
    'stop': 'setTimeout(()=>{window.stop()},1200)',
    'recharger, stop aussitôt': 'setTimeout(()=>{location.reload();window.stop()},1200)',
    'recharger, stop 0': 'setTimeout(()=>{location.reload();setTimeout(()=>window.stop(),0)},1200)',
    'recharger, stop 50': 'setTimeout(()=>{location.reload();setTimeout(()=>window.stop(),50)},1200)',
    'recharger, stop 150': 'setTimeout(()=>{location.reload();setTimeout(()=>window.stop(),150)},1200)',
    'adresse, stop 50': 'setTimeout(()=>{location.href="/page?x=1";setTimeout(()=>window.stop(),50)},1200)',
    'adresse, stop 150': 'setTimeout(()=>{location.href="/page?x=1";setTimeout(()=>window.stop(),150)},1200)',
    'stop, adresse, stop 150': 'setTimeout(()=>{window.stop();location.href="/page?x=1";setTimeout(()=>window.stop(),150)},1200)',
  };
  for (const hote of ['localhost', '127.0.0.1']) {
    for (const [nom, code] of Object.entries(cas)) {
      const ctx = await browser.newContext(); const page = await ctx.newPage(); fin = null; etat = 'pas demandée'; fois = 0;
      await page.goto(`http://127.0.0.1:${port}/page`);
      await page.evaluate(([u, c]) => { window.vivant = 1; setTimeout(() => { const a = document.createElement('a'); a.href = u; document.body.append(a); a.click(); eval(c); }, 50); }, [`http://${hote}:${port}/paiement`, code]);
      await attends(2300); const avant = etat; if (fin) fin(); await attends(900);
      console.log(`DIAG ${hote === 'localhost' ? 'autre site' : 'même site'} | ${nom} | ${avant} | ${page.url().replace(/^http:..[^/]*/, '')} | page gardée : ${await Promise.race([page.evaluate(() => window.vivant === 1).catch(() => '?'), attends(3000)])}`);
      await Promise.race([ctx.close(), attends(3000)]);
    }
  }
  console.log('DIAG version', browser.version());
  lent.closeAllConnections(); lent.close();
});
