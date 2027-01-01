// La chaîne entière d'une commande, comme un vrai proche puis comme Tanguy, sans rien de vrai (passe du 09-10/12) :
// le site au téléphone (360 px) avec la VRAIE fonction « commander », une fausse page Stripe, la VRAIE page « Merci »
// et son bouton, les e-mails réellement fabriqués (chaque lien ouvert), l'admin au téléphone (Préparer l'envoi,
// étiquette, colis déposé), la tablette qui entre seule dans la famille, « Réglons la tablette », l'invitation d'un
// proche par e-mail. Puis les cas tordus de la chaîne. Les autres essais regardent chaque écran ; celui-ci regarde
// les liens ENTRE les étapes : ce qu'une étape laisse, la suivante doit savoir le lire.
//
// Rien en ligne : site servi depuis vitrine/ des fonctions testées (PAPOTE_FONCTIONS/../vitrine), Stripe simulé
// (functions/parcours/faux-stripe.js), e-mails gardés (s.boite), adresses, points relais et Sendcloud simulés.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const FONCTIONS = process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions');
const VITRINE = path.join(FONCTIONS, '..', 'vitrine');
const CAPTURES = process.env.PAPOTE_CAPTURE || '';

banc.brancher();
test.after(() => g.fermerTablettes());

// ---------- Faux Sendcloud : étiquette d'ENVOI (comme admin-journee) ----------

const envois = [];
const fetchSimulation = global.fetch;
global.fetch = async (url, options = {}) => {
  const u = String(url);
  if (u.startsWith('https://panel.sendcloud.sc/') && !s.sendcloud.panne) {
    const chemin = new URL(u).pathname.replace(/^\/api\/v[23]/, '');
    const corps = options.body ? JSON.parse(options.body) : null;
    const json = (c) => new Response(JSON.stringify(c), { status: 200, headers: { 'content-type': 'application/json' } });
    if (chemin === '/shipping-options' && !(corps.functionalities && corps.functionalities.returns)) {
      return json({ data: [{
        code: 'mondial_relay:point-relais', carrier: { code: 'mondial_relay' },
        functionalities: { last_mile: corps.to_service_point ? 'service_point' : 'home_delivery' },
        weight: { min: { value: '0', unit: 'kg' }, max: { value: '30', unit: 'kg' } },
      }] });
    }
    if (chemin === '/shipments/announce') {
      const id = s.sendcloud.prochain++;
      s.sendcloud.colis.set(id, { id, aller: true, statut: 1000, annule: false });
      envois.push({ id, corps });
      return json({ data: { parcels: [{ id, tracking_number: `MR00000${id}`, tracking_url: `https://suivi/MR00000${id}`, label_file: Buffer.from('%PDF faux').toString('base64') }] } });
    }
  }
  return fetchSimulation(url, options);
};
test.beforeEach(() => { envois.length = 0; });

// ---------- Le site, branché sur les vraies fonctions ----------

const CORS = { 'access-control-allow-origin': '*' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };
const RELAIS = [
  { id: 101, name: 'Tabac Le Carnot', street: 'Rue Carnot', house_number: '12', postal_code: '69001', city: 'Lyon', country: 'FR', distance: 350 },
  { id: 102, name: 'Pressing des Terreaux', street: 'Place des Terreaux', house_number: '3', postal_code: '69001', city: 'Lyon', country: 'FR', distance: 620 },
];
const VILLES = { type: 'FeatureCollection', features: [
  { geometry: { type: 'Point', coordinates: [4.835, 45.758] }, properties: { label: 'Lyon', name: 'Lyon', postcode: '69001', citycode: '69123', context: '69, Rhône, Auvergne-Rhône-Alpes', type: 'municipality' } },
] };

// Ce que fait la page Stripe simulée quand on touche « Payer » : options de payerSession (carte, SEPA en attente…).
let reglagePaiement = { carte: true };
// Pages ouvertes par le site, notées pour les vérifications : [{ url }].
const visites = [];

// Renvoi (303) vers un autre site : une page qui se remplace aussitôt (un renvoi simulé par Playwright vers un autre
// domaine part parfois sur le vrai réseau au lieu de repasser par les routes). Le navigateur arrive au même endroit.
const renvoi = (route, url) => route.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: `<!doctype html><script>location.replace(${JSON.stringify(url)})</script>` });

/** Réponse d'une fonction onRequest (s.requete) rendue au navigateur, renvois compris. */
async function versFonction(route, nom) {
  const req = route.request();
  const u = new URL(req.url());
  const query = Object.fromEntries(u.searchParams);
  let corps;
  if (req.method() === 'POST' && req.postData()) corps = req.postData();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST' } });
  const r = await s.requete(nom, { query, corps, entetes: corps ? { 'content-type': req.headers()['content-type'] || 'application/json' } : {} });
  if (r.redirection) return renvoi(route, r.redirection);
  const type = r.entetes['content-type'] || 'text/plain';
  return route.fulfill({ status: r.statut, headers: { ...CORS, 'content-type': type }, body: r.texte });
}

/** Le site (mapapote.fr), les fonctions (cloudfunctions.net), Stripe, l'appli (app.mapapote.fr) pour ce téléphone. */
async function brancherSite(t) {
  const c = t.context;
  await c.route(/^https:\/\/mapapote\.fr\//, async (route) => {
    const u = new URL(route.request().url());
    visites.push(u.href);
    if (u.pathname === '/api/stock') return versFonction(route, 'stockDisponible');
    if (u.pathname === '/__payer') {
      // Fausse page Stripe, « Payer » : le paiement simulé, puis l'adresse de retour choisie par le serveur.
      const id = u.searchParams.get('cs');
      const sess = s.stripe.etat.sessions.get(id);
      s.stripe.payerSession(id, { email: sess.params.customer_email, nom: 'Marie Dupont', ...reglagePaiement });
      await s.calme();
      return renvoi(route, sess.params.success_url.replace('{CHECKOUT_SESSION_ID}', id));
    }
    let fichier = decodeURIComponent(u.pathname);
    if (fichier === '/') fichier = '/accueil.html';
    const complet = path.join(VITRINE, path.normalize(fichier));
    if (!complet.startsWith(VITRINE) || !fs.existsSync(complet) || fs.statSync(complet).isDirectory()) {
      return route.fulfill({ status: 404, headers: { 'content-type': 'text/html; charset=utf-8' }, body: fs.readFileSync(path.join(VITRINE, '404.html')) });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': TYPES[path.extname(complet)] || 'application/octet-stream' }, body: fs.readFileSync(complet) });
  });
  await c.route(/^https:\/\/europe-west1-papote-famille\.cloudfunctions\.net\/([A-Za-z]+)/, (route) => {
    const nom = /cloudfunctions\.net\/([A-Za-z]+)/.exec(route.request().url())[1];
    if (nom === 'supportChat' || nom === 'compter') return route.fulfill({ status: 204, headers: CORS });
    // Couverture d'une commune entière : le serveur lit ses contours sur data.geopf.fr (coupé ici) ; part mesurée sur
    // les vrais contours de Lyon (100 %), comme la galerie. Le point d'une adresse, lui, passe par la vraie fonction.
    const insee = new URL(route.request().url()).searchParams.get('insee');
    if (nom === 'couverture' && insee) return route.fulfill({ headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ part: 1, eligible: true, trimestre: '2026_T2' }) });
    return versFonction(route, nom);
  });
  await c.route(/^https:\/\/checkout\.stripe\.test\//, (route) => {
    const id = route.request().url().split('/').pop().split('?')[0];
    const sess = s.stripe.etat.sessions.get(id);
    return route.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: `<!doctype html><meta charset="utf-8">
      <meta name="viewport" content="width=device-width"><title>Stripe (simulé)</title>
      <p id="montant">${sess ? sess.params.line_items.map((l) => l.price).join(', ') : 'session inconnue'}</p>
      <a id="retour" href="${sess ? sess.params.cancel_url : '#'}">← Retour</a>
      <a id="payer" href="https://mapapote.fr/__payer?cs=${id}">Payer</a>` });
  });
  // Adresses (Géoplateforme), communes, points relais : réponses fixes. La couverture, elle, passe par la vraie fonction.
  await c.route(/data\.geopf\.fr\/geocodage\/search/, (r) => r.fulfill({ headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(VILLES) }));
  await c.route(/geo\.api\.gouv\.fr/, (r) => r.fulfill({ headers: { ...CORS, 'content-type': 'application/json' }, body: '[{"nom":"Lyon","code":"69123"}]' }));
  await c.route(/servicepoints\.sendcloud\.sc/, (r) => r.fulfill({ headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(RELAIS) }));
  // L'appli en ligne : ici, celle du banc.
  await c.route(/^https:\/\/app\.mapapote\.fr\//, (r) => {
    const u = new URL(r.request().url());
    return renvoi(r, `${banc.origine}${u.pathname}${u.search}${u.hash}`);
  });
}

let nCapture = 0;
async function capture(t, nom) {
  if (!CAPTURES) return;
  await t.page.waitForTimeout(500);
  await t.page.screenshot({ path: path.join(CAPTURES, `${String(++nCapture).padStart(2, '0')}-${nom}.png`) }).catch(() => {});
}

/** Le formulaire de commande rempli comme un proche, au doigt. */
async function remplirCommande(p, { nom = 'Marie Dupont', email = 'marie@exemple.fr', proche = 'Mamie Emma' } = {}) {
  await p.locator('#adresse').fill('lyon');
  await p.locator('#suggestions .point').first().click();
  await p.locator('#points .point:not(.fantome)').first().waitFor({ timeout: 15_000 });
  await p.fill('#proche-nom', proche);
  await p.locator('#points .point:not(.fantome)').first().click();
  await p.fill('#destinataire', nom);
  await p.fill('#email', email);
  await p.dispatchEvent('#email', 'input');
  if (await p.locator('#accord').count()) await p.check('#accord').catch(() => {});
  try {
    await p.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false', null, { timeout: 20_000 });
  } catch (e) {
    if (CAPTURES) await p.screenshot({ path: path.join(CAPTURES, 'ERREUR-commande.png'), fullPage: true });
    throw new Error(`« Payer » reste éteint : ${await p.locator('#manque').innerText().catch(() => '?')}`);
  }
}

/** Tous les liens https d'un e-mail (texte). */
const liensDe = (m) => [...new Set((m.texte || '').match(/https?:\/\/[^\s<>)"\]]+/g) || [])].map((l) => l.replace(/[.,;:]+$/, ''));

// ---------- L'admin au téléphone (repris d'admin-journee) ----------

async function ouvrirAdmin(nom, { hash = '#accueil', largeur = 360, hauteur = 780 } = {}) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur, hauteur });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  t.context.on('page', (autre) => { if (autre !== t.page) autre.close().catch(() => {}); });
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  await aFaire(t);
  return t;
}

async function aFaire(t) {
  await t.page.waitForFunction(() => document.querySelector('#a-faire') && !document.querySelector('#a-faire .fantome-ligne'), null, { timeout: 20_000 });
  await t.page.waitForFunction(() => {
    const premiere = document.querySelector('#a-faire').firstElementChild;
    const avant = window.__lignesAFaire;
    if (!avant || avant.premiere !== premiere) { window.__lignesAFaire = { premiere, depuis: performance.now() }; return false; }
    return performance.now() - avant.depuis > 1000;
  }, null, { timeout: 20_000, polling: 100 });
  return (await t.page.locator('#a-faire').innerText()).replace(/\n+/g, ' | ');
}

async function accueilAdmin(t) {
  await t.page.goto(`${banc.origine}/admin.html#accueil`);
  await t.page.reload({ waitUntil: 'domcontentloaded' });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return aFaire(t);
}

const parcours = (t) => t.page.locator('dialog.parcours[open]');
const titreEtape = (t) => t.page.locator('.pc-corps h3').innerText();
const nbAppels = (nom) => banc.appels.filter((x) => x.nom === nom && !(x.data && x.data.action === 'reveil')).length;

async function cocher(t) {
  for (const c of await t.page.locator('.pc-case input[type=checkbox], input.pc-requis').all()) if (!(await c.isChecked())) await c.click();
}

async function suivant(t, { double = false } = {}) {
  const avant = await t.page.locator('.pc-numero').innerText();
  const bouton = t.page.locator('.pc-suivant');
  if (double) await bouton.dblclick(); else await bouton.click();
  await t.page.waitForFunction((n) => {
    const d = document.querySelector('dialog.parcours');
    if (!d || !d.open) return true;
    if (!d.querySelector('.pc-erreur').hidden) return true;
    const e = d.querySelector('.pc-numero');
    return e && e.textContent !== n;
  }, avant, { timeout: 20_000 });
  const erreur = t.page.locator('.pc-erreur');
  return (await parcours(t).count()) && await erreur.isVisible() ? erreur.innerText() : '';
}

/** Remplit l'étape affichée (5 étapes depuis le 24/12 : chaque partie à l'écran, dans l'ordre). */
async function remplirEtape(t, { tablette, lue = tablette.ref }) {
  const p = t.page;
  const titre = await titreEtape(t);
  const corps = p.locator('.pc-corps');
  if (await corps.locator('select[aria-label="Tablette"]').count()) {
    const choix = corps.locator('select[aria-label="Tablette"]');
    await choix.selectOption({ label: await choix.locator('option', { hasText: tablette.ref }).innerText() });
    const sim = corps.locator('select[aria-label="Carte SIM"]');
    if (await sim.isVisible()) await sim.selectOption({ index: 1 });
    assert.match(await corps.innerText(), /Carte SIM à mettre : Bouygues\./);
  }
  const numero = corps.locator('.pc-champ', { hasText: 'Numéro de la ligne' }).locator('input');
  if (await numero.count()) {
    await numero.fill(`07 45 00 00 ${tablette.ref.slice(-2)}`);
    await corps.locator('.pc-champ', { hasText: 'Prix par mois' }).locator('input').fill('2,99');
  }
  if (await corps.getByRole('button', { name: 'Tester la carte' }).isVisible().catch(() => false)) {
    if (!tablette.code) await a.afficherCode(tablette);
    await corps.getByRole('button', { name: 'Tester la carte' }).click();
    await p.waitForFunction(() => /Ordre envoyé à T-\d+/.test(document.querySelector('.pc-sim-info')?.textContent || ''), null, { timeout: 10_000 });
    await g.repondreSim(tablette);
    await corps.locator('.pc-reliee', { hasText: 'Carte testée' }).waitFor({ timeout: 15_000 })
      .catch(async () => { throw new Error(`« Tester la carte » : ${await p.locator('.pc-corps').innerText()}\nsimEtat ${JSON.stringify(await s.appeler('gestionStock', { action: 'simEtat', stock: tablette.fiche }, a.TANGUY).catch((e) => e.message))}\nfiche ${JSON.stringify(await s.lire(`stock/${tablette.fiche}`))}\npairing ${JSON.stringify(await s.lire(`pairings/${tablette.code}`))}`); });
  }
  const relier = corps.locator('.pc-contenu').getByRole('button', { name: 'Relier à la famille' });
  if (await relier.isVisible().catch(() => false)) {
    if (!tablette.code) await a.afficherCode(tablette);
    const entree = a.entrerChezPapote(tablette);
    await relier.click();
    await entree;
    await p.locator('.pc-reliee:not([hidden])', { hasText: 'Reliée à ' }).waitFor({ timeout: 15_000 })
      .catch(async () => { throw new Error(`« Relier à la famille » : ${await p.locator('.pc-corps').innerText()}`); });
  }
  const carton = corps.locator('.pc-numero-carton input');
  if (await carton.count()) await carton.fill(lue);
  const creer = corps.getByRole('button', { name: 'Créer l\'étiquette' });
  if (await creer.isVisible().catch(() => false)) {
    await creer.click();
    await p.locator('.pc-lien').waitFor({ state: 'visible' });
  }
  await cocher(t);
  return titre;
}

async function stockPret() {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const tablette = await a.tablettePreparee();
  await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'stock', operateur: 'Bouygues', iccid: '8933010000000000011' } }, a.TANGUY);
  return tablette;
}

/** « Payer » de la page de commande, puis « C'est bien votre e-mail ? » (vitrine/commande.html, 31/12) quand il s'ouvre :
 *  « Oui, payer » une fois prêt. Une adresse déjà confirmée (retour depuis Stripe) n'est pas redemandée. */
async function payerSurLeSite(p) {
  await p.locator('#payer').click();
  const oui = p.locator('#mel-oui');
  if (await oui.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) {
    await p.locator('#mel-oui:not([aria-disabled="true"])').waitFor({ timeout: 10_000 });
    await oui.click();
  }
}

/** Commande payée sur le site au téléphone : rend { t, id, session, merci } (t sur la page Merci). */
async function commanderAuTelephone({ email = 'marie@exemple.fr', nom = 'Marie Dupont', proche = 'Mamie Emma' } = {}) {
  const t = await banc.telephone('Marie (site)', { largeur: 360, hauteur: 780 });
  await brancherSite(t);
  const p = t.page;
  await p.goto('https://mapapote.fr/');
  await capture(t, 'site-accueil');
  // Le bouton « Commander » de l'accueil mène à la page de commande.
  await p.locator('.js-commander').first().click();
  await p.waitForURL(/commande\.html/, { timeout: 15_000 });
  await remplirCommande(p, { nom, email, proche });
  await capture(t, 'site-commande-remplie');
  await payerSurLeSite(p);
  await p.waitForURL(/checkout\.stripe\.test/, { timeout: 20_000 });
  const session = p.url().split('/').pop();
  await capture(t, 'stripe-simule');
  await p.click('#payer');
  await p.waitForURL(/merci\.html\?session=/, { timeout: 30_000 });
  await s.calme();
  const id = (await s.db.collection('commandes').where('email', '==', email).get()).docs.map((d) => d.id)[0];
  return { t, id, session };
}

// ======================================================================================================

test('chaîne normale : site au téléphone → paiement → Merci → appli → admin → colis → tablette → proches', async () => {
  const tablette = await stockPret();
  const { t: marie, id, session } = await commanderAuTelephone();
  const p = marie.page;
  assert.ok(id, 'la commande existe dans la base après le paiement');
  let c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.expedition, 'a-preparer');
  assert.strictEqual(c.livraison.nom, 'Tabac Le Carnot', 'le point relais choisi sur le site est celui de la commande');
  assert.strictEqual(c.livraison.destinataire, 'Marie Dupont');
  const fam = await s.lire(`families/${c.fid}`);
  assert.strictEqual(fam.name, 'Mamie Emma', 'le nom donné sur le site est celui de la famille');

  // Page Merci : le récapitulatif et le bouton « Ouvrir l'appli ».
  await p.locator('#code-valeur').waitFor({ state: 'visible', timeout: 20_000 });
  await p.waitForFunction(() => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(document.getElementById('code-valeur').textContent.trim()), null, { timeout: 30_000 }).catch(() => {});
  await capture(marie, 'merci');
  const texteMerci = await p.locator('body').innerText();
  assert.match(texteMerci, /Tabac Le Carnot/, 'Merci : le relais choisi');
  assert.match(texteMerci, /marie@exemple\.fr/, 'Merci : l\'adresse e-mail');
  const lienAppli = await p.locator('#ouvrir-appli').getAttribute('href');
  assert.match(lienAppli, /billet=/, 'le bouton « Ouvrir l\'appli » connecte directement (billet)');

  // Les e-mails de la commande : chaque lien mène à une page qui existe.
  const mails = s.boite.filter((m) => m.a === 'marie@exemple.fr');
  assert.ok(mails.length >= 1, 'au moins l\'e-mail de confirmation');
  for (const m of mails) {
    for (const l of liensDe(m)) {
      if (/mapapote\.fr\/[a-z-]+\.html/.test(l) && !/app\.mapapote/.test(l)) {
        const fichier = new URL(l).pathname;
        assert.ok(fs.existsSync(path.join(VITRINE, fichier)), `e-mail « ${m.sujet} » : lien vers ${fichier} qui n'existe pas`);
      }
    }
  }
  // « Ouvrir l'appli » touché. Il s'ouvre dans un nouvel onglet (règle de Tanguy du 05/12) : ici dans le même, pour
  // garder la surveillance des erreurs du banc sur la page de l'appli. Même adresse, même billet.
  assert.strictEqual(await p.locator('#ouvrir-appli').getAttribute('target'), '_blank');
  await p.evaluate(() => document.getElementById('ouvrir-appli').removeAttribute('target'));
  await p.click('#ouvrir-appli');
  await g.attendreVue(marie, 'view-moi', 30_000).catch(async (e) => { await capture(marie, 'appli-apres-merci-ERREUR'); throw e; });
  await capture(marie, 'appli-vos-informations');
  await g.remplirMoi(marie, { prenom: 'Marie' });
  await g.attendreVue(marie, 'view-home', 30_000);
  await g.fermerAccueil(marie).catch(() => {});
  await capture(marie, 'appli-accueil-avant-colis');
  const accueilAvant = await p.locator('#view-home').innerText();

  // Tanguy, au téléphone : « Stocks et envois », son « À faire » → la commande → Préparer l'envoi → étiquette → colis déposé.
  const tg = await ouvrirAdmin('Tanguy (admin)');
  assert.match(await aFaire(tg), /Commande à envoyer/);
  await capture(tg, 'admin-a-faire');
  await tg.page.goto(`${tg.page.url().split('#')[0]}#colis`, { waitUntil: 'commit' });
  await tg.page.locator('[data-taches="Envois,Matériel"] a', { hasText: 'Commande à envoyer' }).click();
  await tg.page.waitForURL(new RegExp(`#commande/${id}$`), { waitUntil: 'commit' });
  // Une seule information sur la 4G (Tanguy, 29/12) : la carte SIM à mettre.
  await tg.page.getByText('carte SIM Bouygues').first().waitFor({ timeout: 10_000 });
  const fiche = await tg.page.locator('body').innerText();
  assert.doesNotMatch(fiche, /ARCEP|Couverture 4G|Sosh|prévoir la box/);
  await tg.page.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(tg).waitFor();
  const etapes = [];
  for (let i = 0; i < 20; i++) {
    const titre = await titreEtape(tg);
    if (/dépôt/.test(titre)) break;
    etapes.push(await remplirEtape(tg, { tablette }));
    const err = await suivant(tg);
    assert.strictEqual(err, '', `étape « ${titre} »`);
  }
  await remplirEtape(tg, { tablette });
  await capture(tg, 'admin-deposer');
  await suivant(tg);
  await parcours(tg).waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  await s.calme();
  c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.expedition, 'envoyee');
  assert.strictEqual(envois.length, 1, 'une étiquette');
  const etiquette = JSON.stringify(envois[0].corps);
  assert.match(etiquette, /101/, 'l\'étiquette part vers le relais choisi sur le site (id 101)');
  assert.match(etiquette, /Marie Dupont/, 'l\'étiquette porte le nom de celle qui retire le colis');
  const enRoute = s.boite.filter((m) => m.a === 'marie@exemple.fr' && /en route/i.test(m.sujet));
  assert.strictEqual(enRoute.length, 1, 'un e-mail « en route »');
  assert.match(enRoute[0].texte, /MR00000/, 'le numéro de suivi est dans l\'e-mail');

  // L'appli de Marie suit : la carte « en route ».
  await g.rechargerAccueil(marie, 30_000);
  await g.fermerAccueil(marie).catch(() => {});
  await capture(marie, 'appli-colis-en-route');
  const accueilEnRoute = await p.locator('#view-home').innerText();
  assert.notStrictEqual(accueilEnRoute, accueilAvant, 'l\'accueil de l\'appli change quand le colis part');

  // Réception : la tablette est branchée chez Mamie ; son premier allumage la dit arrivée (23/12).
  s.avancer(3);
  assert.strictEqual(tablette.fid, c.fid, 'dans la famille de la commande depuis la préparation du colis');
  assert.ok(!c.tabletteRelieeLe, 'pas encore arrivée');
  assert.ok(await p.locator('#attente-tablette').isVisible(), 'l\'appli ne la montre pas arrivée');
  await a.allumer(tablette);
  c = await s.lire(`commandes/${id}`);
  assert.ok(c.tabletteRelieeLe, 'commande : tablette reliée notée');
  assert.strictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'chez-client', 'stock : chez le client');
  // L'appli de Marie : « Réglons la tablette » au retour sur l'appli.
  await p.locator('#attente-tablette').waitFor({ state: 'hidden', timeout: 20_000 });
  await g.revenirSurAppli(marie);
  await p.locator('.intro-back').waitFor({ timeout: 15_000 });
  await capture(marie, 'appli-reglons-la-tablette');
  await g.fermerAccueil(marie);
  // L'admin le voit : plus « en route ».
  const apres = await accueilAdmin(tg);
  assert.doesNotMatch(apres, /à envoyer|pas encore jumel/i, `admin, « À faire » après réception : ${apres}`);
  await tg.page.goto(`${banc.origine}/admin.html#commande/${id}`);
  await tg.page.waitForTimeout(1500);
  await capture(tg, 'admin-commande-apres-reception');

  // Marie invite son frère par e-mail ; il touche le bouton de l'e-mail et entre.
  await p.click('#btn-invite');
  await g.attendreVue(marie, 'view-invite');
  await p.locator('#invite-email-card').waitFor({ state: 'visible' });
  await p.fill('#invite-email', 'paul@exemple.fr');
  await p.click('#form-invite button[type=submit]');
  await g.repondre(marie, 'Inviter', { fait: 'Invitation envoyée' });
  const invit = g.dernierMail('paul@exemple.fr');
  assert.ok(invit, 'e-mail d\'invitation parti');
  const codes = await g.codesEmail('paul@exemple.fr');
  assert.ok(codes.length, 'le bouton de l\'invitation est un lien de connexion');
  const paul = await banc.telephone('Paul', { largeur: 360, hauteur: 780 });
  await g.toucherLeLien(paul.page, g.adresseDuLienMail(codes[codes.length - 1]));
  await paul.page.waitForTimeout(2500);
  await capture(paul, 'proche-invite-ouvre-le-mail');
  const ecran = await g.vue(paul);
  if (ecran === 'view-moi') { await g.remplirMoi(paul, { prenom: 'Paul', genre: 'homme' }); }
  await paul.page.waitForTimeout(1500);
  if (await g.vue(paul) === 'view-invited') await paul.page.click('#invited-rejoindre');
  await g.attendreVue(paul, 'view-home', 30_000);
  await g.fermerAccueil(paul).catch(() => {});
  await capture(paul, 'proche-invite-accueil');
  const membres = await g.liste(`families/${c.fid}/members`);
  assert.ok(membres.some((m) => m.email === 'paul@exemple.fr' && m.status === 'active'), 'Paul est dans la famille');

  // Tous les e-mails de la chaîne, dans l'ordre : chaque lien vers le site mène à une page qui existe.
  const tous = s.boite.filter((m) => /exemple\.fr$/.test(m.a));
  const casses = [];
  for (const m of tous) for (const l of liensDe(m)) {
    const u = new URL(l);
    if (u.hostname === 'mapapote.fr' && u.pathname !== '/' && !fs.existsSync(path.join(VITRINE, u.pathname))) casses.push(`${m.sujet} → ${l}`);
  }
  assert.deepStrictEqual(casses, [], 'liens cassés dans les e-mails');
  fs.writeFileSync(path.join(CAPTURES || '/tmp', 'mails-chaine.json'), JSON.stringify(tous.map((m) => ({ a: m.a, sujet: m.sujet, liens: liensDe(m), texte: m.texte })), null, 1));
});

// ======================================================================================================
// Cas tordus de la chaîne

/** « Préparer l'envoi » complet dans l'admin, au téléphone, jusqu'à « Colis déposé ». Rend les titres des étapes. */
async function envoyerDepuisAdmin(tg, id, tablette, { ouvrir = true } = {}) {
  if (ouvrir) {
    await tg.page.goto(`${banc.origine}/admin.html#commande/${id}`);
    await tg.page.getByRole('button', { name: /Préparer l'envoi|Reprendre la préparation/ }).first().click();
  }
  await parcours(tg).waitFor();
  const etapes = [];
  for (let i = 0; i < 20; i++) {
    const titre = await titreEtape(tg);
    if (/dépôt/.test(titre)) break;
    etapes.push(await remplirEtape(tg, { tablette }));
    assert.strictEqual(await suivant(tg), '', `étape « ${titre} »`);
  }
  await remplirEtape(tg, { tablette });
  const err = await suivant(tg);
  await parcours(tg).waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  await s.calme();
  return { etapes, err };
}

const commandesDe = async (email) => (await s.db.collection('commandes').where('email', '==', email).get()).docs;

test('paiement abandonné (« Retour » sur Stripe) puis repris : page encore remplie, une seule page de paiement, une seule commande', async () => {
  await stockPret();
  const t = await banc.telephone('Marie (site)', { largeur: 360, hauteur: 780 });
  await brancherSite(t);
  const p = t.page;
  await p.goto('https://mapapote.fr/commande.html?formule=sim');
  await remplirCommande(p);
  await payerSurLeSite(p);
  await p.waitForURL(/checkout\.stripe\.test/, { timeout: 20_000 });
  const premiere = p.url().split('/').pop();
  // Elle change d'avis sur la page Stripe : « ← Retour ».
  await p.click('#retour');
  await p.waitForURL(/commande\.html/, { timeout: 20_000 });
  await p.waitForTimeout(1500);
  await capture(t, 'retour-de-stripe');
  assert.strictEqual(await p.inputValue('#email'), 'marie@exemple.fr', 'la commande est encore remplie au retour de Stripe');
  assert.strictEqual(await p.inputValue('#proche-nom'), 'Mamie Emma');
  await p.waitForFunction(() => document.getElementById('payer').getAttribute('aria-disabled') === 'false', null, { timeout: 15_000 });
  await payerSurLeSite(p);
  await p.waitForURL(/checkout\.stripe\.test/, { timeout: 20_000 });
  assert.strictEqual(p.url().split('/').pop(), premiere, 'la même page de paiement rouvre (une seule tablette mise de côté)');
  assert.strictEqual((await s.db.collection('reservations').get()).size, 1, 'une seule réservation de tablette');
  await p.click('#payer');
  await p.waitForURL(/merci\.html/, { timeout: 30_000 });
  await s.calme();
  assert.strictEqual((await commandesDe('marie@exemple.fr')).length, 1);
});

test('Retour du navigateur depuis « Merci » jusqu\'à la commande : jamais un deuxième paiement sans le savoir', async () => {
  await stockPret();
  await stockPret();
  const { t } = await commanderAuTelephone();
  const p = t.page;
  await p.locator('#code-valeur').waitFor({ state: 'visible', timeout: 20_000 });
  // Retour (bouton du téléphone) : la page Stripe, puis la commande.
  await p.goBack().catch(() => {});
  await p.waitForTimeout(1500);
  await capture(t, 'retour-apres-merci-1');
  const ou1 = p.url();
  await p.goBack().catch(() => {});
  await p.waitForTimeout(1500);
  await capture(t, 'retour-apres-merci-2');
  const ou2 = p.url();
  const texte = await p.locator('body').innerText().catch(() => '');
  console.log(`# Retour après Merci : ${ou1} puis ${ou2}`);
  // Sur Stripe, une page déjà payée ne se repaie pas (vrai Stripe : « Ce paiement est terminé »).
  if (/commande\.html/.test(ou2)) {
    assert.doesNotMatch(texte, /il ne reste que le paiement/i, 'la page de commande ne propose pas de repayer la même commande');
    const etat = await p.locator('#payer').getAttribute('aria-disabled');
    console.log(`# Payer après retour : aria-disabled=${etat}`);
  }
  assert.strictEqual((await commandesDe('marie@exemple.fr')).length, 1);
});

test('SEPA : paiement en attente puis refusé par la banque : admin, appli et e-mails disent la même chose', async () => {
  const tablette = await stockPret();
  reglagePaiement = { sepaEnAttente: true };
  try {
    const { t: marie, id, session } = await commanderAuTelephone();
    await marie.page.waitForTimeout(2500);
    await capture(marie, 'sepa-merci');
    const c = await s.lire(`commandes/${id}`);
    console.log(`# SEPA en attente : expedition=${c && c.expedition} paiement=${c && JSON.stringify(c.paiement || c.statut)}`);
    const tg = await ouvrirAdmin('Tanguy (admin)');
    const af = await aFaire(tg);
    console.log(`# SEPA en attente, À faire : ${af}`);
    await capture(tg, 'sepa-admin-a-faire');
    s.stripe.banqueRefuse(session);
    await s.calme();
    const c2 = await s.lire(`commandes/${id}`);
    console.log(`# SEPA refusé : expedition=${c2 && c2.expedition}`);
    const af2 = await accueilAdmin(tg);
    console.log(`# SEPA refusé, À faire : ${af2}`);
    await capture(tg, 'sepa-refuse-admin');
    assert.doesNotMatch(af2, /Commande à envoyer/, 'on n\'envoie pas une tablette dont le paiement est refusé');
    const mails = s.boite.filter((m) => m.a === 'marie@exemple.fr').map((m) => m.sujet);
    console.log(`# SEPA mails : ${JSON.stringify(mails)}`);
    await marie.page.goto(`${banc.origine}/`);
    await marie.page.waitForTimeout(3000);
    await capture(marie, 'sepa-refuse-appli');
    // accueilAdmin recharge la page de l'admin pendant ses premiers appels (stock, SIM, accessoires, compte) : Safari
    // note chaque appel ainsi coupé « Fetch API cannot load … due to access control checks » (ou, rattrapé par l'admin,
    // « FirebaseError: internal [0] » : réponse 0 = appel coupé) ; Chromium n'en dit rien.
    banc.tolerer(tg, /erreur non rattrapée : Fetch API cannot load http:\/\/(localhost|127\.0\.0\.1):\d+\/\S+ due to access control checks\./);
    if (banc.WEBKIT) banc.tolerer(tg, /console\.error : FirebaseError: internal \[0\] \(http:\/\/localhost:\d+\/js\/gestion\.js\)$/);
    void tablette;
  } finally {
    reglagePaiement = { carte: true };
  }
});

test('colis revenu au dépôt (jamais retiré) : commande annulée et remboursée, client prévenu, tablette « Revenue », plus rien en route', async () => {
  const tablette = await stockPret();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'marie@exemple.fr', nom: 'Marie Dupont', carte: true, proche: 'Mamie Emma' });
  const tg = await ouvrirAdmin('Tanguy (admin)');
  await envoyerDepuisAdmin(tg, id, tablette);
  assert.strictEqual((await s.lire(`commandes/${id}`)).expedition, 'envoyee');
  await tg.page.goto(`${banc.origine}/admin.html#commande/${id}`);
  await tg.page.locator('#dc-corps', { hasText: 'Marie Dupont' }).waitFor();
  await tg.page.locator('[title^="Actions pour la commande"]').first().click();
  await tg.page.locator('.menu-points-liste:not([hidden])').getByText(/Colis revenu/).click();
  const fen = tg.page.locator('.dialog-back:not(.closing) .dialog');
  await fen.waitFor();
  assert.match(await fen.innerText(), /annulée et tout est remboursé/);
  await fen.locator('button.primary').click();
  await tg.page.locator('#dc-corps .annonce').waitFor({ timeout: 15_000 });
  await capture(tg, 'revenu-apres');
  await s.calme();
  const c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.expedition, 'annulee');
  assert.strictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'revenue');
  assert.ok(s.stripe.etat.remboursements.length >= 1, 'les 60 € remboursés');
  const sujets = s.boite.filter((m) => m.a === 'marie@exemple.fr').map((m) => m.sujet);
  assert.ok(sujets.length >= 3, `le client est prévenu de l'annulation : ${sujets}`);
  // Rallumée chez Tanguy : elle est sortie de la famille, et n'y rentre pas.
  assert.ok(!(await s.lire(`families/${tablette.fid}/members/${tablette.tabletUid}`)));
  await a.afficherCode(tablette);
  assert.notStrictEqual((await s.lire(`pairings/${tablette.code}`)).status, 'confirmed');
});

test('colis perdu par Mondial Relay : « Colis perdu » dans le ⋮, une autre tablette part avec un nouveau suivi et entre dans la famille ; la perdue jamais', async () => {
  const perdue = await stockPret();
  const autre = await a.tablettePreparee();
  await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'stock', operateur: 'Bouygues', iccid: '8933010000000000022' } }, a.TANGUY);
  const { abonnement: id } = await a.commanderEtPayer({ email: 'marie@exemple.fr', nom: 'Marie Dupont', carte: true, proche: 'Mamie Emma' });
  const tg = await ouvrirAdmin('Tanguy (admin)');
  await envoyerDepuisAdmin(tg, id, perdue);
  const suivi1 = (await s.lire(`commandes/${id}`)).suivi;
  const simPerdue = (await s.lire(`stock/${perdue.fiche}`)).simId;
  // (Pas d'horloge avancée ici : le test de la carte SIM de l'autre tablette compare l'heure de la base, réelle.)
  // Mondial Relay dit le colis perdu : ⋮ de la commande, « Colis perdu : envoyer une autre tablette ».
  await tg.page.goto(`${banc.origine}/admin.html#commande/${id}`);
  await tg.page.locator('#dc-corps', { hasText: 'Marie Dupont' }).waitFor();
  await tg.page.locator('[title^="Actions pour la commande"]').first().click();
  const menu = tg.page.locator('.menu-points-liste:not([hidden])');
  await capture(tg, 'perdu-menu');
  await menu.getByText('Colis perdu : envoyer une autre tablette').click();
  const fen = tg.page.locator('.dialog-back:not(.closing) .dialog');
  await fen.waitFor();
  assert.match(await fen.innerText(), /Rien ne lui est facturé/);
  await capture(tg, 'perdu-question');
  await fen.getByRole('button', { name: 'Envoyer une autre tablette' }).click();
  await tg.page.locator('#dc-corps .annonce').waitFor({ timeout: 15_000 });
  await capture(tg, 'perdu-apres');
  assert.match(await tg.page.locator('#dc-corps .annonce').innerText(), /notée perdue/);
  await s.calme();
  assert.strictEqual(nbAppels('gestionReprendreColis'), 1);
  assert.strictEqual((await s.lire(`stock/${perdue.fiche}`)).etat, 'perdue');
  assert.strictEqual((await s.lire(`sims/${simPerdue}`)).statut, 'suspendue');
  // « Préparer l'envoi » repart du choix de la tablette ; l'autre tablette, une autre carte, une NOUVELLE étiquette.
  const avant = envois.length;
  const { etapes, err } = await envoyerDepuisAdmin(tg, id, autre);
  assert.strictEqual(err, '');
  assert.ok(etapes.includes('La tablette'), `le parcours repart du choix de la tablette : ${etapes}`);
  assert.strictEqual(envois.length - avant, 1, 'une nouvelle étiquette');
  const c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.expedition, 'envoyee');
  assert.notStrictEqual(c.suivi, suivi1);
  const enRoute = s.boite.filter((m) => m.a === 'marie@exemple.fr' && /en route/i.test(m.sujet));
  assert.strictEqual(enRoute.length, 2, 'le client reçoit le nouveau suivi');
  assert.match(enRoute[1].texte, new RegExp(c.suivi));
  assert.strictEqual(s.stripe.etat.remboursements.length, 0);
  // L'autre arrive et entre ; la perdue, si on la retrouve et la branche, jamais.
  s.avancer(3);
  await a.allumer(autre);
  assert.ok((await s.lire(`commandes/${id}`)).tabletteRelieeLe, 'l\'autre est arrivée');
  assert.ok(!(await s.lire(`families/${c.fid}/members/${perdue.tabletUid}`)), 'la perdue est sortie de la famille');
  await a.afficherCode(perdue);
  assert.notStrictEqual((await s.lire(`pairings/${perdue.code}`)).status, 'confirmed');
});

test('commande annulée dans l\'appli pendant que le colis est en route : admin prévenu, retour demandé', async () => {
  const tablette = await stockPret();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'marie@exemple.fr', nom: 'Marie Dupont', carte: true, proche: 'Mamie Emma' });
  const tg = await ouvrirAdmin('Tanguy (admin)');
  await envoyerDepuisAdmin(tg, id, tablette);
  const c0 = await s.lire(`commandes/${id}`);
  const marie = await banc.telephone('Marie', { largeur: 360, hauteur: 780 });
  await g.toucherLeLien(marie.page, g.adresseDuLienMail((await g.codesEmail('marie@exemple.fr'))[0]));
  await g.attendreVue(marie, 'view-moi', 30_000);
  await g.remplirMoi(marie, { prenom: 'Marie' });
  await g.attendreVue(marie, 'view-home', 30_000);
  await g.fermerAccueil(marie).catch(() => {});
  s.avancer(1);
  await g.ouvrirProfil(marie);
  await g.attendreVue(marie, 'view-profile');
  await marie.page.click('#btn-abo-page');
  await g.attendreVue(marie, 'view-abonnement');
  await capture(marie, 'annule-en-route-abonnement');
  const boutons = await marie.page.locator('#view-abonnement button:visible').allInnerTexts();
  console.log(`# Annuler en route, boutons : ${boutons.join(' / ')}`);
  if (await marie.page.locator('#btn-retracter').isVisible()) {
    await marie.page.click('#btn-retracter');
    await capture(marie, 'annule-en-route-question');
    console.log(`# Annuler en route, question : ${(await g.texteFenetre(marie)).replace(/\n+/g, ' | ')}`);
    await g.repondre(marie, 'Annuler ma commande');
    await marie.page.waitForTimeout(1500);
    await capture(marie, 'annule-en-route-fait');
    console.log(`# Annuler en route, réponse : ${(await g.texteFenetre(marie).catch(() => '?')).replace(/\n+/g, ' | ')}`);
    await g.repondre(marie, 'OK').catch(() => {});
  }
  await s.calme();
  const c = await s.lire(`commandes/${id}`);
  console.log(`# Annuler en route : expedition=${c.expedition} statut=${c.statut} restitution=${JSON.stringify(c.restitution)}`);
  console.log(`# Annuler en route, mails : ${JSON.stringify(s.boite.filter((m) => m.a === 'marie@exemple.fr').map((m) => m.sujet))}`);
  const af = await accueilAdmin(tg);
  console.log(`# Annuler en route, À faire : ${af}`);
  await capture(tg, 'annule-en-route-admin');
  // La tablette arrive quand même au relais, Marie la branche.
  s.avancer(2);
  await a.afficherCode(tablette);
  const pp = await s.lire(`pairings/${tablette.code}`);
  console.log(`# Annuler en route, tablette branchée : pairing=${pp.status}`);
  // Réponse de Tanguy (10/12, Q1) : commande annulée côté client, retour attendu, « à récupérer » chez Tanguy ; le mode
  // d'emploi du retour attend le retrait du colis (aucun avant), et la tablette branchée n'entre pas dans la famille.
  assert.strictEqual(c.restitution.statut, 'attendue');
  assert.strictEqual(c.restitution.motif, 'retractation');
  assert.strictEqual(c.restitution.mailAuRetrait, true);
  assert.match(af, /à récupérer chez Marie Dupont/);
  assert.strictEqual(s.boite.filter((m) => m.a === 'marie@exemple.fr' && /rendre la tablette/i.test(m.sujet)).length, 0, 'pas de mode d\'emploi avant le retrait');
  assert.notStrictEqual(pp.status, 'confirmed', 'la tablette n\'entre pas dans la famille');
  void c0;
});

test('« Préparer l\'envoi » fermé au milieu (croix, puis page rechargée) : rouvert à la même étape, rien de refait', async () => {
  const tablette = await stockPret();
  const { abonnement: id } = await a.commanderEtPayer({ email: 'marie@exemple.fr', nom: 'Marie Dupont', carte: true, proche: 'Mamie Emma' });
  const tg = await ouvrirAdmin('Tanguy (admin)', { hash: `#commande/${id}` });
  await tg.page.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(tg).waitFor();
  const faites = [];
  for (let i = 0; i < 2; i++) { faites.push(await remplirEtape(tg, { tablette })); assert.strictEqual(await suivant(tg), ''); }
  const ou = await titreEtape(tg);
  // La croix.
  await tg.page.locator('dialog.parcours[open] button.fermer').first().click();
  await tg.page.waitForTimeout(800);
  if (await tg.page.locator('.dialog-back:not(.closing) .dialog').count()) {
    console.log(`# Fermer au milieu : question « ${(await tg.page.locator('.dialog-back:not(.closing) .dialog').innerText()).replace(/\n+/g, ' | ')} »`);
    await tg.page.locator('.dialog-back:not(.closing) .dialog button.primary').click();
  }
  await tg.page.reload();
  await tg.page.locator('#dc-corps').waitFor();
  await tg.page.waitForTimeout(1500);
  await capture(tg, 'ferme-au-milieu-commande');
  const libelle = (await tg.page.locator('#dc-corps button:visible').allInnerTexts()).join(' / ');
  console.log(`# Fermer au milieu : boutons ${libelle}`);
  await tg.page.getByRole('button', { name: /Préparer l'envoi|Reprendre/ }).first().click();
  await parcours(tg).waitFor();
  const rouvert = await titreEtape(tg);
  console.log(`# Fermer au milieu : quitté à « ${ou} », rouvert à « ${rouvert} »`);
  assert.strictEqual(rouvert, ou, 'rouvert à l\'étape où il s\'était arrêté');
});
