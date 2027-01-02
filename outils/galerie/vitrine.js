// Écrans du site vitrine (vitrine/, publié depuis origin/main) sur un téléphone et un ordinateur.
// Les services extérieurs (fonctions Papote, points relais Sendcloud, codes postaux, Stripe) sont
// remplacés par de fausses réponses : rien ne part sur internet, aucune commande n'est créée.
'use strict';

const clavier = require('./clavier');

const TAILLES = [
  { nom: 'telephone', width: 390, height: 844, mobile: true },
  { nom: 'ordinateur', width: 1280, height: 800, mobile: false },
];

// Quatre points relais autour du code postal tapé.
const RELAIS = [
  { id: 101, name: 'Tabac Le Carnot', street: 'Rue Carnot', house_number: '12', postal_code: '69001', city: 'Lyon', country: 'FR', distance: 350 },
  { id: 102, name: 'Pressing des Terreaux', street: 'Place des Terreaux', house_number: '3', postal_code: '69001', city: 'Lyon', country: 'FR', distance: 620 },
  { id: 103, name: 'Épicerie du Griffon', street: 'Rue du Griffon', house_number: '8', postal_code: '69001', city: 'Lyon', country: 'FR', distance: 900 },
  { id: 104, name: 'Librairie Saint-Vincent', street: 'Quai Saint-Vincent', house_number: '21', postal_code: '69001', city: 'Lyon', country: 'FR', distance: 1400 },
];

// Villes, puis rues d'une ville, proposées par la Géoplateforme (Base Adresse Nationale) pour le proche.
const VILLES = { type: 'FeatureCollection', features: [
  { geometry: { type: 'Point', coordinates: [4.835, 45.758] }, properties: { label: 'Lyon', name: 'Lyon', postcode: '69001', citycode: '69123', context: '69, Rhône, Auvergne-Rhône-Alpes', type: 'municipality' } },
  { geometry: { type: 'Point', coordinates: [3.0955, 45.6997] }, properties: { label: 'Brousse', name: 'Brousse', postcode: '63490', citycode: '63056', context: '63, Puy-de-Dôme, Auvergne-Rhône-Alpes', type: 'municipality' } },
] };
const RUES = { type: 'FeatureCollection', features: [
  { geometry: { type: 'Point', coordinates: [3.414, 45.4] }, properties: { label: 'Le Bourg 63490 Brousse', name: 'Le Bourg', postcode: '63490', city: 'Brousse', type: 'street' } },
  { geometry: { type: 'Point', coordinates: [4.8320, 45.7578] }, properties: { label: 'Fougère 63490 Brousse', name: 'Fougère', postcode: '63490', city: 'Brousse', type: 'street' } },
] };

// Réponse de codeCommande pour la page « Merci » : un vrai récapitulatif, avec une adresse e-mail longue (insécable).
const RECAP = { code: 'ABCD-EFGH', date: 1761474600, nom: 'Marie-Christine Dupont-Lefebvre', email: 'mariechristine.dupontlefebvre@gmail.com', formule: 'sim', payeCentimes: 6000, famille: 'https://app.mapapote.fr?code=WXYZ-2345',
  relais: { nom: 'Pressing des Terreaux', adresse: '3 Place des Terreaux', cp: '69001', ville: 'Lyon', destinataire: 'Marie-Christine Dupont-Lefebvre' } };

const codeCommandeRend = (p, plus) => p.route('**/codeCommande**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ...RECAP, ...plus }) }));

// Largeur de la page : si elle dépasse l'écran, le téléphone dézoome tout (bug signalé deux fois, 27/10).
// Donne le texte de l'erreur, ou rien.
async function tropLarge(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    if (de.scrollWidth <= de.clientWidth) return '';
    const coupables = [...document.querySelectorAll('body *')]
      .filter((el) => el.getBoundingClientRect().right > de.clientWidth + 1 && el.getBoundingClientRect().width > 0)
      .slice(0, 3).map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + [...el.classList].join('.') : ''));
    return `page trop large (${de.scrollWidth} px pour un écran de ${de.clientWidth} px : ${coupables.join(', ')})`;
  }).catch(() => '');
}

// Commande déjà remplie, gardée par le navigateur (retour depuis la page de paiement).
const SESSION_REMPLIE = { 'papote-commande': { t: new Date('2026-10-26T10:10:00+01:00').getTime(), proche: { adresse: 'Lyon', lat: 45.758, lon: 4.835, cp: '69001', niveau: 'commune', eligible: true, insee: '69123' }, cp: '69001', pays: 'fr',
      relais: { id: 102, name: 'Pressing des Terreaux', adresse: '3 Place des Terreaux', postal_code: '69001', city: 'Lyon' }, nom: 'Tanguy Reynaud', email: 'tanguy@exemple.fr', accord: true } };

const pause = (p, ms = 700) => p.waitForTimeout(ms);
// Ville du proche tapée, puis la n-ième proposition choisie (0 : Lyon, bien couverte ; 1 : Brousse, rue demandée),
// puis, pour Brousse, la rue r (0 : 4G limitée ; 1 : bonne).
async function villeChoisie(p, n = 0, r = null) {
  await p.fill('#adresse', 'lyon');
  await p.locator('#suggestions .point').nth(n).waitFor({ timeout: 5000 });
  await p.locator('#suggestions .point').nth(n).click();
  await pause(p, 500);
  if (r == null) return;
  await p.fill('#adresse', 'le bourg');
  await p.locator('#suggestions .point').nth(r).waitFor({ timeout: 5000 });
  await p.locator('#suggestions .point').nth(r).click();
  await pause(p, 500);
}
// Les trois étapes de la commande remplies : adresse du proche (points relais proposés autour), premier point
// relais, nom, e-mail.
// Plus de tablette en stock : le site propose « Être prévenu » (stockDisponible → disponible: false).
const CORS = { 'Access-Control-Allow-Origin': '*' };
async function stockVide(p, listeAttente = 204) {
  // Défilement immédiat vers « Être prévenu » : la capture ne tombe pas au milieu du défilement doux.
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.route(/\/(stockDisponible|api\/stock)/, (r) => r.fulfill({ contentType: 'application/json', headers: CORS, body: '{"disponible":false,"precommande":true,"attenteLongue":false}' }));
  await p.route('**/listeAttente', (r) => r.fulfill({ status: listeAttente, headers: { ...CORS, 'Access-Control-Allow-Headers': 'Content-Type' }, body: '' }));
  // commande.html renvoie vers « / » : ici, pas de fonction accueil, la page elle-même.
  // WebKit (--iphone) refuse une redirection simulée : la page renvoie alors elle-même vers la bonne adresse.
  const webkit = p.context().browser().browserType().name() === 'webkit';
  await p.route(/127\.0\.0\.1:\d+\/\?complet=1/, (r) => (webkit
    ? r.fulfill({ contentType: 'text/html', body: '<script>location.replace("/accueil.html?complet=1#prevenir")</script>' })
    : r.fulfill({ status: 302, headers: { Location: '/accueil.html?complet=1#prevenir' } })).catch(() => {}));
}
async function prevenir(p, { email = '', tel = '', accord = true } = {}) {
  await p.locator('.hero .js-commander').click();
  await p.locator('#attente-email').waitFor({ state: 'visible' });
  if (email) await p.fill('#attente-email', email);
  if (tel) await p.fill('#attente-tel', tel);
  if (accord) await p.check('#attente input[name="accord"]');
  await p.locator('#attente button[type="submit"]').click();
  await pause(p, 400);
}

async function commandeRemplie(p) {
  await villeChoisie(p, 0);
  await p.locator('#points .point').first().waitFor({ timeout: 5000 });
  await pause(p, 300);
  await p.locator('#points .point').first().click();
  await p.fill('#proche-nom', 'Mamie Emma');
  await p.fill('#destinataire', 'Tanguy Reynaud');
  await p.fill('#email', 'tanguy@exemple.fr');
  await p.dispatchEvent('#email', 'input');
  await pause(p);
}

// plein : toute la page (qui défile) ; sinon le premier écran seulement.
// Jeton de désinscription factice (32 caractères hexadécimaux, comme les vrais).
const DESINSCRIT = '0123456789abcdef0123456789abcdef';

// Sur l'accueil, la bulle du chat n'arrive qu'après un petit défilement (Tanguy, 01/12).
async function bulle(p) {
  await p.evaluate(() => scrollTo(0, 300));
  await p.locator('.ps-bouton').click();
}

// Chat (1/12) : chaque réponse s'écrit mot après mot ; la capture attend la fin de l'écriture.
const BONJOUR = 800; // la fenêtre monte, le bonjour et les questions sont là
const REPONSE = 3200; // une réponse : 1,6 s d'écriture au plus, puis ses boutons en fondu
// « Être rappelé » n'est plus sous chaque réponse (Tanguy, 04/12) ; quand l'assistant passe la main, un bouton
// « Contacter l’équipe » ouvre le formulaire (Tanguy, 17/12 : jamais ouvert tout seul).
const passeLaMain = (p) => p.route('**/supportChat', (r) => {
  const corps = JSON.parse(r.request().postData() || '{}');
  r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(corps.contact || corps.inscription
    ? { ok: true }
    : { reponse: 'Pour cela, l’équipe doit regarder votre commande.\n\nSi vous voulez que l’équipe s’en occupe, touchez « Contacter l’équipe » juste en dessous.', contact: true }) });
});
// Une commune comme la rend geo.api.gouv.fr : la page demande toujours son centre (29/12).
const commune = ([nom, code]) => ({ nom, code, codesPostaux: [], centre: { type: 'Point', coordinates: [4.4, 44.9] }, departement: { code: code.slice(0, 2), nom: '' } });
const SCENES = [
  { groupe: 'Accueil', titre: 'Page d’accueil', fichier: 'accueil.html', plein: true },
  { groupe: 'Accueil', titre: 'Accueil : chat de support ouvert', fichier: 'accueil.html', faire: async (p) => {
    await bulle(p); await pause(p, BONJOUR);
  } },
  { groupe: 'Accueil', titre: 'Chat : réponse de Papote', fichier: 'accueil.html', faire: async (p) => {
    await bulle(p); await pause(p, BONJOUR); await p.locator('.ps-idees button').first().click(); await pause(p, REPONSE);
  } },
  { groupe: 'Accueil', titre: 'Chat : Papote écrit (bulle « … »)', fichier: 'accueil.html', routes: (p) => p.route('**/supportChat', () => {}), faire: async (p) => {
    await bulle(p); await pause(p, BONJOUR); await p.locator('.ps-idees button').first().click(); await pause(p, 900);
  } },
  { groupe: 'Accueil', titre: 'Chat : indisponible', fichier: 'accueil.html', routes: (p) => p.route('**/supportChat', (r) => r.fulfill({ status: 500, body: '' })), faire: async (p) => {
    await bulle(p); await pause(p, BONJOUR); await p.locator('.ps-idees button').first().click(); await pause(p, REPONSE);
  } },
  { groupe: 'Accueil', titre: 'Chat : demande de rappel, champ manquant', fichier: 'accueil.html', routes: passeLaMain, faire: async (p) => {
    await bulle(p); await pause(p, BONJOUR); await p.locator('.ps-idees button').first().click(); await pause(p, REPONSE);
    await p.locator('.ps-contacter').click(); await pause(p, 500);
    await p.locator('.ps-rappel button[type=submit]').click(); await pause(p, 500);
  } },
  { groupe: 'Accueil', titre: 'Chat : demande de rappel envoyée', fichier: 'accueil.html', routes: passeLaMain, faire: async (p) => {
    await bulle(p); await pause(p, BONJOUR); await p.locator('.ps-idees button').first().click(); await pause(p, REPONSE);
    await p.locator('.ps-contacter').click(); await pause(p, 500);
    for (const [label, v] of [['Prénom', 'Marie'], ['Nom', 'Dupont'], ['Téléphone', '06 12 34 56 78'], ['E-mail', 'marie@exemple.fr']]) await p.locator('.ps-rappel').getByLabel(label, { exact: true }).fill(v);
    await p.locator('.ps-rappel button[type=submit]').click(); await pause(p, 1000);
  } },
  { groupe: 'Accueil', titre: 'Accueil : menu ☰ ouvert (téléphone)', fichier: 'accueil.html', faire: async (p) => {
    if (await p.locator('#menu-bouton').isVisible()) { await p.click('#menu-bouton'); await pause(p, 400); }
  } },
  { groupe: 'Être prévenu', titre: 'Accueil : plus de tablette en stock, « Être prévenu » à la place de « Commander »', fichier: 'accueil.html', plein: true, routes: (p) => stockVide(p) },
  { groupe: 'Être prévenu', titre: 'Être prévenu : touché depuis le haut de page, formulaire', fichier: 'accueil.html', routes: (p) => stockVide(p), faire: async (p) => {
    await p.locator('.hero .js-commander').click(); await pause(p, 600);
  } },
  { groupe: 'Être prévenu', titre: 'Être prévenu : e-mail manquant', fichier: 'accueil.html', routes: (p) => stockVide(p), faire: (p) => prevenir(p) },
  { groupe: 'Être prévenu', titre: 'Être prévenu : numéro qui n’est pas un portable français', fichier: 'accueil.html', routes: (p) => stockVide(p), faire: (p) => prevenir(p, { email: 'jeanne@exemple.fr', tel: '04 78 12 34 56' }) },
  { groupe: 'Être prévenu', titre: 'Être prévenu : case pas cochée', fichier: 'accueil.html', routes: (p) => stockVide(p), faire: (p) => prevenir(p, { email: 'jeanne@exemple.fr', accord: false }) },
  { groupe: 'Être prévenu', titre: 'Être prévenu : faute de frappe dans l’e-mail, « Vouliez-vous dire … ? »', fichier: 'accueil.html', routes: (p) => stockVide(p), faire: async (p) => {
    await p.locator('.hero .js-commander').click(); await p.locator('#attente-email').waitFor({ state: 'visible' });
    await p.fill('#attente-email', 'jeanne@hotmial.fr'); await p.locator('#attente-tel').focus();
    await p.locator('.mel-suggestion').waitFor({ state: 'visible' }); await pause(p);
  } },
  { groupe: 'Être prévenu', titre: 'Être prévenu : inscription envoyée', fichier: 'accueil.html', routes: (p) => stockVide(p), faire: (p) => prevenir(p, { email: 'jeanne@exemple.fr', tel: '06 12 34 56 78' }) },
  { groupe: 'Être prévenu', titre: 'Être prévenu : l’inscription n’a pas abouti', fichier: 'accueil.html', routes: (p) => stockVide(p, 500), faire: (p) => prevenir(p, { email: 'jeanne@exemple.fr' }) },
  { groupe: 'Être prévenu', titre: 'Être prévenu : menu ☰ (téléphone)', fichier: 'accueil.html', routes: (p) => stockVide(p), faire: async (p) => {
    if (await p.locator('#menu-bouton').isVisible()) await p.locator('#menu-bouton').click(); await pause(p, 300);
  } },
  { groupe: 'Être prévenu', titre: 'Page de commande ouverte sans stock : « Être prévenu » sur place', fichier: 'commande.html', routes: (p) => stockVide(p), faire: async (p) => {
    await p.locator('#attente').waitFor({ state: 'visible' }); await pause(p, 600);
  } },
  { groupe: 'Commande', titre: 'Commande : page vide', fichier: 'commande.html', plein: true },
  { groupe: 'Commande', titre: 'Commande : ville du proche tapée, propositions', fichier: 'commande.html', faire: async (p) => {
    await p.fill('#adresse', 'lyon'); await p.locator('#suggestions .point').first().waitFor({ timeout: 5000 }); await pause(p, 300);
  } },
  { groupe: 'Commande', titre: 'Commande : la 4G ne passe pas partout dans la ville, sa rue est demandée', fichier: 'commande.html', faire: (p) => villeChoisie(p, 1) },
  { groupe: 'Commande', titre: 'Commande : la 4G ne passe pas assez bien dans sa rue', fichier: 'commande.html', faire: (p) => villeChoisie(p, 1, 0) },
  { groupe: 'Commande', titre: 'Commande : rue bien couverte', fichier: 'commande.html', faire: (p) => villeChoisie(p, 1, 1) },
  { groupe: 'Commande', titre: 'Commande : la 4G passe bien dans toute la ville', fichier: 'commande.html', faire: (p) => villeChoisie(p, 0) },
  // Arrivée par « Vérifiez la 4G avant de payer » (30/11) : la page ne montre que la vérification.
  { groupe: 'Commande', titre: 'Vérifier la 4G : page ouverte par le lien de l’accueil', fichier: 'commande.html?verifier=4g', plein: true },
  { groupe: 'Commande', titre: 'Vérifier la 4G : elle passe bien, « Commander la tablette »', fichier: 'commande.html?verifier=4g', plein: true, faire: (p) => villeChoisie(p, 0) },
  { groupe: 'Commande', titre: 'Vérifier la 4G : sa rue est demandée', fichier: 'commande.html?verifier=4g', plein: true, faire: (p) => villeChoisie(p, 1) },
  { groupe: 'Commande', titre: 'Vérifier la 4G : elle ne passe pas assez bien', fichier: 'commande.html?verifier=4g', plein: true, faire: (p) => villeChoisie(p, 1, 0) },
  { groupe: 'Commande', titre: 'Vérifier la 4G : « Commander la tablette » touché, la commande entière', fichier: 'commande.html?verifier=4g', faire: async (p) => { await villeChoisie(p, 0); await p.click('#continuer'); await pause(p, 600); } },
  { groupe: 'Commande', titre: 'Commande : vérification de la 4G en cours', fichier: 'commande.html', routes: (p) => p.route('**/couverture?**', () => {}), faire: (p) => villeChoisie(p, 0) },
  { groupe: 'Commande', titre: 'Commande : la vérification de la 4G ne répond pas', fichier: 'commande.html', routes: (p) => p.route('**/couverture?**', (r) => r.fulfill({ status: 500, body: '' })), faire: (p) => villeChoisie(p, 0) },
  { groupe: 'Commande', titre: 'Commande : les adresses ne s’affichent pas', fichier: 'commande.html', routes: (p) => p.route(/data\.geopf\.fr|geo\.api\.gouv\.fr/, (r) => r.fulfill({ status: 500, body: '' })), faire: async (p) => {
    await p.fill('#adresse', 'lyon'); await pause(p, 1200);
  } },
  { groupe: 'Commande', titre: 'Commande : point relais par code postal (une ville)', fichier: 'commande.html', faire: async (p) => {
    await p.locator('#cp').pressSequentially('69001'); await pause(p, 1200); await p.locator('#points').scrollIntoViewIfNeeded().catch(() => {});
  } },
  { groupe: 'Commande', titre: 'Commande : code postal de plusieurs villes, choisir la ville', fichier: 'commande.html',
    routes: (p) => p.route(/geo\.api\.gouv\.fr/, (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify([['Le Cheylard', '07064'], ['Saint-Martin-de-Valamas', '07269'], ['Mariac', '07150']].map(commune)) })),
    faire: async (p) => { await p.locator('#cp').pressSequentially('07160'); await pause(p, 1000); await p.locator('#pays-ville').scrollIntoViewIfNeeded().catch(() => {}); } },
  { groupe: 'Commande', titre: 'Commande : « Autour de moi », position refusée', fichier: 'commande.html', faire: async (p) => {
    await p.locator('#autour').scrollIntoViewIfNeeded(); await p.click('#autour'); await pause(p, 1200);
  } },
  { groupe: 'Commande', titre: 'Commande : « Autour de moi », points relais trouvés', fichier: 'commande.html', routes: async (p, ctx) => {
    await ctx.grantPermissions(['geolocation']); await ctx.setGeolocation({ latitude: 45.767, longitude: 4.834 });
  }, faire: async (p) => { await p.locator('#autour').scrollIntoViewIfNeeded(); await p.click('#autour'); await pause(p, 1500); } },
  { groupe: 'Commande', titre: 'Commande : la liste et la carte des points relais ne s’affichent pas', fichier: 'commande.html', routes: (p) => p.route(/servicepoints\.sendcloud\.sc/, (r) => r.fulfill({ status: 500, body: '' })), faire: async (p) => {
    await p.locator('#cp').pressSequentially('69001'); await pause(p, 1500); await p.locator('#erreur-carte').scrollIntoViewIfNeeded().catch(() => {});
  } },
  { groupe: 'Commande', titre: 'Commande : revenue plus tard, « Votre commande vous attend »', fichier: 'commande.html', plein: true,
    note: 'Ce qui était rempli est gardé une heure dans le navigateur.',
    session: { 'papote-commande': { t: new Date('2026-10-26T10:10:00+01:00').getTime(), proche: { adresse: 'Lyon', lat: 45.758, lon: 4.835, cp: '69001', niveau: 'commune', eligible: true, insee: '69123' }, cp: '69001', pays: 'fr',
      relais: { id: 102, name: 'Pressing des Terreaux', adresse: '3 Place des Terreaux', postal_code: '69001', city: 'Lyon' }, nom: 'Tanguy Reynaud', email: 'tanguy@exemple.fr', accord: true } } },
  // Renvois du serveur avec leur motif (audit du 11/11) : dits en haut de la page, la commande reste remplie.
  ...[['?erreur=1', 'le paiement n’a pas pu s’ouvrir'], ['?trop=1', 'trop de paiements ouverts sans aboutir'], ['?refus=4g', 'la 4G n’a pas pu être revérifiée'], ['?refus=relais', 'le point relais n’a pas été retenu']]
    .map(([q, quoi]) => ({ groupe: 'Commande', titre: `Commande : renvoyée par le serveur, ${quoi}`, fichier: 'commande.html' + q, plein: true, session: SESSION_REMPLIE })),
  { groupe: 'Commande', titre: 'Commande : point relais et coordonnées remplis, « Payer » actif', fichier: 'commande.html', plein: true, faire: commandeRemplie },
  { groupe: 'Commande', titre: 'Commande : « C’est bien votre e-mail ? » avant de payer', fichier: 'commande.html', faire: async (p) => {
    await commandeRemplie(p); await p.locator('#payer').click(); await pause(p, 3000);
  } },
  { groupe: 'Commande', titre: 'Commande : « Vouliez-vous dire gmail.com ? » avant de payer', fichier: 'commande.html', faire: async (p) => {
    await commandeRemplie(p); await p.fill('#email', 'mariechristine.dupontlefebvre@gmial.com'); await p.locator('#payer').click(); await pause(p, 3000);
  } },
  { groupe: 'Commande', titre: 'Commande : « Payer » touché, « Un instant… »', fichier: 'commande.html', note: 'Le paiement s’ouvre chez Stripe (coupé ici) : la barre montre l’attente.', faire: async (p) => {
    await commandeRemplie(p);
    await p.locator('#payer').click({ noWaitAfter: true }).catch(() => {});
    await p.locator('#mel-oui:not([aria-disabled])').click({ noWaitAfter: true }).catch(() => {});
    await pause(p, 400);
  } },
  { groupe: 'Commande', titre: 'Commande : « Payer » touché sans connexion internet', fichier: 'commande.html', note: 'Le navigateur se croit hors ligne : la page le dit au lieu d’ouvrir la page d’erreur du navigateur.', faire: async (p) => {
    await commandeRemplie(p);
    await p.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }));
    await p.locator('#payer').click({ noWaitAfter: true }).catch(() => {});
    await pause(p, 300);
  } },
  { groupe: 'Commande', titre: 'Commande : retour depuis Stripe avec le bouton Retour', fichier: 'commande.html', note: 'La page revient telle quelle : le bouton doit être redevenu « Passer au paiement », le relais et le nom gardés.', faire: async (p) => {
    await commandeRemplie(p);
    await p.locator('#payer').click({ noWaitAfter: true }).catch(() => {});
    await p.locator('#mel-oui:not([aria-disabled])').click({ noWaitAfter: true }).catch(() => {});
    await pause(p, 300);
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await pause(p, 300);
  } },
  { groupe: 'Commande', titre: 'Commande : code postal à plusieurs villes, choix de la ville', fichier: 'commande.html', faire: async (p) => {
    await p.fill('#cp', '63490'); await p.dispatchEvent('#cp', 'input'); await p.locator('#ville').waitFor({ timeout: 5000 }); await pause(p, 500);
  } },
  { groupe: 'Commande', titre: 'Commande : faute de frappe dans l’e-mail, « Vouliez-vous dire … ? »', fichier: 'commande.html', faire: async (p) => {
    await commandeRemplie(p);
    await p.fill('#email', 'tanguy.reynaud@gmial.con'); await p.dispatchEvent('#email', 'input'); await p.locator('#email').blur();
    await p.locator('.mel-suggestion').waitFor({ state: 'visible' }); await p.locator('.mel-suggestion').scrollIntoViewIfNeeded(); await pause(p);
  } },
  { groupe: 'Commande', titre: 'Commande : il manque le point relais', fichier: 'commande.html', faire: async (p) => {
    await p.fill('#destinataire', 'Tanguy Reynaud'); await p.fill('#email', 'tanguy@exemple.fr'); await p.dispatchEvent('#email', 'input');
    await p.locator('#payer').click(); await pause(p);
  } },
  { groupe: 'Commande', titre: 'Merci, commande enregistrée (code et récapitulatif)', fichier: 'merci.html?session=cs_test_galerie', plein: true, note: 'Le récapitulatif vient d’une fausse réponse de codeCommande, avec une adresse e-mail longue (bug de largeur du 27/10).' },
  { groupe: 'Commande', titre: 'Merci : prélèvement bancaire, réponse de la banque attendue', fichier: 'merci.html?session=cs_test_galerie', plein: true, routes: (p) => codeCommandeRend(p, { etat: 'attente', famille: null }) },
  { groupe: 'Commande', titre: 'Merci : prélèvement non accepté par la banque', fichier: 'merci.html?session=cs_test_galerie', plein: true, routes: (p) => codeCommandeRend(p, { etat: 'refusee', famille: null }) },
  { groupe: 'Commande', titre: 'Merci : code promo, tout gratuit', fichier: 'merci.html?session=cs_test_galerie', plein: true, routes: (p) => codeCommandeRend(p, { payeCentimes: 0, promo: { regle: 'rien (code promo)', ensuite: 'rien non plus : votre code promo couvre aussi l\'abonnement, sans limite de durée. Sans engagement.', offert: true } }) },
  { groupe: 'Commande', titre: 'Merci : le code de commande n’a pas pu être chargé', fichier: 'merci.html?session=cs_test_galerie', plein: true, routes: (p) => p.route('**/codeCommande**', (r) => r.fulfill({ status: 404, body: '' })) },
  { groupe: 'Textes', titre: 'Conditions générales de vente', fichier: 'cgv.html', plein: true },
  { groupe: 'Textes', titre: 'Mentions légales', fichier: 'mentions.html', plein: true },
  { groupe: 'Textes', titre: 'Politique de confidentialité', fichier: 'confidentialite.html', plein: true },
  { groupe: 'Résilier', titre: 'Résilier sans compte : adresse et numéro de commande', fichier: 'resilier.html?code=ABCD-EFGH', plein: true },
  { groupe: 'Résilier', titre: 'Résilier : numéro qui ne correspond pas', fichier: 'resilier.html?code=ABCD-EFGH', plein: true, routes: (p) => p.route('**/resilierSansCompte**', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ erreur: "Aucune commande ne correspond à cette adresse e-mail et à ce numéro. Vérifiez-les sur l'e-mail de confirmation de commande, ou écrivez à contact@mapapote.fr." }) })), faire: (p) => p.fill('#email', 'marie@exemple.fr').then(() => p.click('#verifier')).then(() => p.waitForSelector('#erreur:not([hidden])')) },
  { groupe: 'Résilier', titre: 'Résilier : date d\'arrêt à confirmer', fichier: 'resilier.html?code=ABCD-EFGH', plein: true, routes: (p) => p.route('**/resilierSansCompte**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ etat: 'a-confirmer', le: Date.UTC(2026, 11, 26), famille: 'Mamie Jeanne' }) })), faire: (p) => p.fill('#email', 'marie@exemple.fr').then(() => p.click('#verifier')).then(() => p.waitForSelector('#confirmer:not([hidden])')) },
  { groupe: 'Résilier', titre: 'Résilier : c\'est fait', fichier: 'resilier.html?code=ABCD-EFGH', plein: true, routes: (p) => p.route('**/resilierSansCompte**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ etat: 'resilie', le: Date.UTC(2026, 11, 26), famille: 'Mamie Jeanne' }) })), faire: (p) => p.fill('#email', 'marie@exemple.fr').then(() => p.click('#verifier')).then(() => p.waitForSelector('#fait:not([hidden])')) },
  { groupe: 'Résilier', titre: 'Résilier : commande encore annulable, tablette reçue', fichier: 'resilier.html?code=ABCD-EFGH', plein: true, routes: (p) => p.route('**/resilierSansCompte**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ etat: 'a-confirmer', le: Date.UTC(2026, 9, 26), famille: 'Mamie Jeanne', annulation: { partie: true, montant: 6000, enAttente: false } }) })), faire: (p) => p.fill('#email', 'marie@exemple.fr').then(() => p.click('#verifier')).then(() => p.waitForSelector('#confirmer:not([hidden])')) },
  { groupe: 'Résilier', titre: 'Résilier : commande encore annulable, avant l\'envoi', fichier: 'resilier.html?code=ABCD-EFGH', plein: true, routes: (p) => p.route('**/resilierSansCompte**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ etat: 'a-confirmer', le: Date.UTC(2026, 9, 26), famille: 'Mamie Jeanne', annulation: { partie: false, montant: 6000, enAttente: false } }) })), faire: (p) => p.fill('#email', 'marie@exemple.fr').then(() => p.click('#verifier')).then(() => p.waitForSelector('#confirmer:not([hidden])')) },
  { groupe: 'Résilier', titre: 'Résilier : commande annulée, tablette à renvoyer', fichier: 'resilier.html?code=ABCD-EFGH', plein: true, routes: (p) => p.route('**/resilierSansCompte**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ etat: 'annulee', le: Date.UTC(2026, 9, 26), famille: 'Mamie Jeanne', remboursement: 'au-retour', montant: 6000 }) })), faire: (p) => p.fill('#email', 'marie@exemple.fr').then(() => p.click('#verifier')).then(() => p.waitForSelector('#fait:not([hidden])')) },
  // Désinscription des e-mails d'information (A4, 12/11) : lien en bas des rappels de commande, « Être prévenu »,
  // ouverture des commandes et nouvelles. Fausse réponse de la fonction desinscription (POST /desinscription).
  { groupe: 'Se désinscrire', titre: 'Se désinscrire : ce qu\'on quitte, ce qui continue', fichier: `desinscription.html?c=${DESINSCRIT}&j=${DESINSCRIT}`, plein: true },
  { groupe: 'Se désinscrire', titre: 'Se désinscrire : c\'est fait', fichier: `desinscription.html?c=${DESINSCRIT}&j=${DESINSCRIT}`, plein: true, faire: (p) => p.click('#valider').then(() => p.waitForSelector('#fait:not([hidden])')) },
  { groupe: 'Se désinscrire', titre: 'Se désinscrire : pas de connexion', fichier: `desinscription.html?c=${DESINSCRIT}&j=${DESINSCRIT}`, plein: true, routes: (p) => p.route('**/desinscription', (r) => r.abort()), faire: (p) => p.click('#valider').then(() => p.waitForSelector('#erreur:not([hidden])')) },
  { groupe: 'Se désinscrire', titre: 'Se désinscrire : lien pas valable', fichier: 'desinscription.html?c=abc', plein: true },
  // Matériel rendu cassé (casse.js, 21/12) : lien « Je ne suis pas d'accord » de l'e-mail avec photos (POST /casse).
  { groupe: 'Casse contestée', titre: 'Casse : je ne suis pas d\'accord', fichier: `casse.html?c=sub_TEST1&j=${DESINSCRIT}`, plein: true },
  { groupe: 'Casse contestée', titre: 'Casse : c\'est noté', fichier: `casse.html?c=sub_TEST1&j=${DESINSCRIT}`, plein: true, routes: (p) => p.route('**/casse', (r) => r.fulfill({ contentType: 'application/json', body: '{"ok":true,"statut":"contestee"}' })), faire: (p) => p.fill('#message', 'Elle était en bon état dans le carton.').then(() => p.click('#valider')).then(() => p.waitForSelector('#fait:not([hidden])')) },
  { groupe: 'Casse contestée', titre: 'Casse : pas de connexion', fichier: `casse.html?c=sub_TEST1&j=${DESINSCRIT}`, plein: true, routes: (p) => p.route('**/casse', (r) => r.abort()), faire: (p) => p.click('#valider').then(() => p.waitForSelector('#erreur:not([hidden])')) },
  { groupe: 'Casse contestée', titre: 'Casse : lien pas valable', fichier: 'casse.html?c=abc', plein: true },
  { groupe: 'Textes', titre: 'Page introuvable (404)', fichier: '404.html', plein: true },
];

// Ouvre l'écran d'une scène dans un nouveau navigateur : internet coupé, faux services, aucune commande créée.
async function ouvrir(browser, base, scene, taille) {
  const ctx = await browser.newContext({
    viewport: { width: taille.width, height: taille.height }, deviceScaleFactor: taille.mobile ? 2 : 1,
    isMobile: taille.mobile, hasTouch: taille.mobile, locale: 'fr-FR', timezoneId: 'Europe/Paris',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000); // un bouton absent : erreur signalée vite, pas après 30 s
  page.setDefaultNavigationTimeout(30000); // ouverture de la page : un PC plus lent que la CI (Tanguy, 2/11)
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(String(e.message || e)));
  await page.clock.install({ time: new Date('2026-10-26T10:30:00+01:00') });
  // Internet coupé (sauf les polices), puis les faux services : Playwright regarde les routes de la dernière à la première.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|fonts\.googleapis\.com|fonts\.gstatic\.com)/, (r) => r.abort());
  await page.route(/\/(stockDisponible|api\/stock)/, (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"disponible":4}' }));
  await page.route('**/compter**', (r) => r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } }));
  // « Payer » part vers la fonction commander (puis Stripe) : ici une réponse 204, que le navigateur ignore,
  // la page reste donc affichée avec « Un instant… ».
  await page.route('**/commander**', (r) => r.fulfill({ status: 204 }));
  await page.route('**/desinscription', (r) => r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }));
  await page.route('**/codeCommande**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(RECAP) }));
  // 63490 : un code postal à plusieurs villes, pour voir le choix de la ville.
  await page.route(/geo\.api\.gouv\.fr/, (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: /63490/.test(r.request().url()) ? JSON.stringify([['Brousse', '63056'], ['Sugères', '63423'], ['Sauviat', '63412']].map(commune)) : JSON.stringify([['Lyon 1er Arrondissement', '69381']].map(commune)) }));
  await page.route(/data\.geopf\.fr\/geocodage\/search/, (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(/citycode=/.test(r.request().url()) ? RUES : VILLES) }));
  // Couverture : la vraie règle (functions/couverture.js, carte de l'ARCEP) sur les coordonnées demandées.
  await page.route('**/couverture?**', (r) => {
    const u = new URL(r.request().url());
    // Commune seule : parts mesurées sur les vrais contours (Lyon 100 %, Brousse 85 %).
    const insee = u.searchParams.get('insee');
    const corps = insee ? { part: insee === '69123' ? 1 : 0.85, eligible: insee === '69123', trimestre: '2026_T2' }
      : require('../../functions/couverture').verifier(u.searchParams.get('lat'), u.searchParams.get('lon'));
    r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(corps) });
  });
  await page.route(/servicepoints\.sendcloud\.sc/, (r) => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(RELAIS) }));
  // Réponse du chat de support (fonction supportChat) : une vraie réponse type, sans appel à Claude.
  await page.route('**/supportChat', (r) => {
    const corps = JSON.parse(r.request().postData() || '{}');
    r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(corps.messages || corps.inscription
      ? { ok: true, reponse: 'Papote coûte 29,90 € par mois, tout compris : la tablette prêtée, la carte SIM 4G et l’appli pour toute la famille. Il y a 60 € de mise en service à la commande, et c’est sans engagement.' }
      : { ok: true }) });
  });
  // Routes propres à la scène (pannes, attentes) : posées en dernier, elles passent avant les autres.
  if (scene.routes) await scene.routes(page, ctx);
  if (scene.session) await page.addInitScript((d) => { for (const [k, v] of Object.entries(d)) sessionStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, scene.session);
  try {
    await page.goto(`${base}/${scene.fichier}`);
    await page.waitForTimeout(900);
    if (scene.faire) await scene.faire(page);
  } catch (e) {
    erreurs.push('Scène : ' + e.message.split('\n')[0]);
  }
  return { ctx, page, erreurs };
}

async function capturer({ browser, base, dossierImages, progression }) {
  const travaux = [];
  let n = 0;
  for (const scene of SCENES) for (const taille of TAILLES) travaux.push({ scene, taille, n: ++n });
  const n0 = travaux.length;
  const resultats = [];
  let faits = 0;
  async function ouvrier() {
    for (let job = travaux.shift(); job; job = travaux.shift()) {
      const { scene, taille, n } = job;
      const { ctx, page, erreurs } = await ouvrir(browser, base, scene, taille);
      const largeur = await tropLarge(page);
      if (largeur) erreurs.push('Largeur : ' + largeur);
      const fichier = `vitrine-${String(n).padStart(3, '0')}.jpg`;
      if (scene.plein) {
        const h = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => taille.height);
        if (h > taille.height) { await page.setViewportSize({ width: taille.width, height: Math.min(h, taille.height * 6) }); await pause(page, 400); }
      }
      await page.screenshot({ path: `${dossierImages}/${fichier}`, type: 'jpeg', quality: 62, timeout: 15000 }).catch((e) => erreurs.push('Capture : ' + e.message.split('\n')[0]));
      resultats.push({ n, groupe: scene.groupe, titre: scene.titre, note: scene.note, taille: taille.nom, fichier, erreurs, scene: SCENES.indexOf(scene) });
      // Téléphone : clavier ouvert sur les champs de l'écran (clavier.js).
      if (taille.mobile) {
        await page.setViewportSize({ width: taille.width, height: taille.height });
        const fc = `vitrine-${String(n).padStart(3, '0')}-clavier.jpg`;
        const { problemes, capture } = await clavier.verifier(page, taille, `${dossierImages}/${fc}`);
        if (capture) resultats.push({ n: n + 0.5, groupe: scene.groupe, titre: scene.titre, note: scene.note, taille: 'clavier ouvert', fichier: fc, erreurs: problemes, scene: SCENES.indexOf(scene) });
      }
      await ctx.close();
      progression(`site vitrine ${++faits}/${n0}`);
    }
  }
  await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
  return resultats.sort((a, b) => a.n - b.n);
}

module.exports = { capturer, ouvrir, SCENES, TAILLES };
