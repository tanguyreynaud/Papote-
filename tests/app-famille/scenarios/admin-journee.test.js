// Une journée de Tanguy dans l'admin (web/admin.html), par les vrais clics, avec les vraies fonctions serveur :
// le matin une commande à envoyer (« À faire », « Préparer l'envoi » étape par étape, colis déposé), l'après-midi
// une tablette qui revient (« Matériel reçu », remise en stock), et l'envoi refait sur un téléphone.
// Audit du 11/11/2026 : l'admin n'avait aucun test de bout en bout (seulement la galerie, sur un faux serveur).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();
test.after(() => g.fermerTablettes());

// ---------- Faux Sendcloud : l'étiquette d'ENVOI (la simulation de functions/parcours ne connaît que les retours) ----------

const envois = []; // colis d'envoi payés chez Sendcloud pendant le scénario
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

// ---------- Gestes ----------

/** L'admin ouverte et connectée (badge administrateur), à l'heure de la simulation. */
async function ouvrirAdmin(nom, { hash = '#accueil', largeur = 1280, hauteur = 900 } = {}) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur, hauteur });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  // Les fenêtres ouvertes par l'admin (PDF de l'étiquette) ne servent pas ici.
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

/** Le texte de « À faire », une fois les données arrivées. */
async function aFaire(t) {
  await t.page.waitForFunction(() => document.querySelector('#a-faire') && !document.querySelector('#a-faire .fantome-ligne'), null, { timeout: 20_000 });
  // La liste est redessinée à chaque nouvelle donnée reçue (lignes remplacées, même texte). Un toucher qui tombe pile
  // pendant ce remplacement vise une ligne retirée et n'ouvre rien : WebKit, lots j et k (22/11), 30 s d'attente puis
  // échec. On attend donc que les lignes ne soient plus remplacées depuis 1 s avant de les lire ou de les toucher.
  await t.page.waitForFunction(() => {
    const premiere = document.querySelector('#a-faire').firstElementChild;
    const avant = window.__lignesAFaire;
    if (!avant || avant.premiere !== premiere) { window.__lignesAFaire = { premiere, depuis: performance.now() }; return false; }
    return performance.now() - avant.depuis > 1000;
  }, null, { timeout: 20_000, polling: 100 });
  return (await t.page.locator('#a-faire').innerText()).replace(/\n+/g, ' | ');
}

/** Retour à l'accueil, données relues. */
async function accueil(t) {
  await t.page.goto(`${banc.origine}/admin.html#accueil`);
  // On n'attend pas « load » : sur WebKit, une écoute Firestore encore ouverte l'a retardé au-delà de 30 s (lot h,
  // 21/11). Le tableau de bord visible, attendu juste après, dit que la page est prête.
  await t.page.reload({ waitUntil: 'domcontentloaded' });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return aFaire(t);
}

const parcours = (t) => t.page.locator('dialog.parcours[open]');
const titreEtape = (t) => t.page.locator('.pc-corps h3').innerText();
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const nbAppels = (nom) => banc.appels.filter((x) => x.nom === nom && !(x.data && x.data.action === 'reveil')).length;

/** Coche toutes les cases de l'étape (et chaque chose mise dans le carton). */
async function cocher(t) {
  for (const c of await t.page.locator('.pc-case input[type=checkbox], input.pc-requis').all()) if (!(await c.isChecked())) await c.click();
}

/** « C'est fait » : attend l'étape suivante, la fin du parcours ou le message d'erreur. Rend le message d'erreur. */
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

/**
 * Remplit l'étape affichée de « Préparer l'envoi » comme Tanguy. Depuis le 24/12, une étape réunit plusieurs parties
 * (5 étapes) : chaque partie présente à l'écran est remplie, dans l'ordre.
 */
async function remplirEtape(t, { tablette, lue = tablette.ref }) {
  const p = t.page;
  const titre = await titreEtape(t);
  const corps = p.locator('.pc-corps');
  if (await corps.locator('select[aria-label="Tablette"]').count()) {
    const choix = corps.locator('select[aria-label="Tablette"]');
    await choix.selectOption({ label: await choix.locator('option', { hasText: tablette.ref }).innerText() });
    const sim = corps.locator('select[aria-label="Carte SIM"]');
    if (await sim.isVisible()) await sim.selectOption({ index: 1 });
  }
  // La ligne notée (avant le test : « Tester la carte » l'enregistre d'abord).
  const numero = corps.locator('.pc-champ', { hasText: 'Numéro de la ligne' }).locator('input');
  if (await numero.count()) {
    await numero.fill('07 45 00 00 11');
    await corps.locator('.pc-champ', { hasText: 'Prix par mois' }).locator('input').fill('2,99');
  }
  // La carte mise dans la tablette (qui affiche son code, écran Bienvenue), testée par la tablette elle-même.
  if (await corps.getByRole('button', { name: 'Tester la carte' }).isVisible().catch(() => false)) {
    if (!tablette.code) await a.afficherCode(tablette);
    await corps.getByRole('button', { name: 'Tester la carte' }).click();
    await p.waitForFunction(() => /Ordre envoyé à T-\d+/.test(document.querySelector('.pc-sim-info')?.textContent || ''), null, { timeout: 10_000 });
    await g.repondreSim(tablette);
    await corps.locator('.pc-reliee', { hasText: 'Carte testée' }).waitFor({ timeout: 15_000 });
  }
  // « Relier à la famille » (07/12) : le serveur rejoue l'entrée dans la famille avec le code affiché.
  const relier = corps.locator('.pc-contenu').getByRole('button', { name: 'Relier à la famille' });
  if (await relier.isVisible().catch(() => false)) {
    if (!tablette.code) await a.afficherCode(tablette);
    const entree = a.entrerChezPapote(tablette);
    await relier.click();
    await entree;
    await p.locator('.pc-reliee:not([hidden])', { hasText: 'Reliée à ' }).waitFor({ timeout: 15_000 }).catch(async () => { throw new Error(`« Relier à la famille » : ${await p.locator('.pc-corps').innerText()}`); });
    if (process.env.PAPOTE_CAPTURE) await p.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/relier.png` });
  }
  const carton = corps.locator('.pc-numero-carton input');
  if (await carton.count()) await carton.fill(lue);
  const creer = corps.getByRole('button', { name: 'Créer l\'étiquette' });
  if (await creer.isVisible().catch(() => false)) {
    // Double appui : une seule étiquette payée.
    await creer.dblclick();
    await p.locator('.pc-lien').waitFor({ state: 'visible' });
  }
  await cocher(t);
  return titre;
}

async function commandePrete() {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const tablette = await a.tablettePreparee();
  await s.appeler('gestionSim', { action: 'ajouter', champs: { statut: 'stock', operateur: 'Bouygues', iccid: '8933010000000000011' } }, a.TANGUY);
  const { abonnement: id } = await a.commanderEtPayer({ email: 'claire@exemple.fr', nom: 'Claire Dupont', carte: true });
  return { tablette, id };
}

// ---------- Le matin ----------

test('admin, le matin : « À faire » ouvre la commande, « Préparer l\'envoi » en 5 étapes, mauvais numéro T-… refusé, colis déposé une seule fois', async () => {
  const { tablette, id } = await commandePrete();
  const t = await ouvrirAdmin('ordinateur');
  const p = t.page;

  // « À faire » : une seule commande, la ligne ouvre directement sa page, avec le bouton « Préparer l'envoi ».
  assert.match(await aFaire(t), /Commande à envoyer/);
  await p.locator('#a-faire a', { hasText: 'Commande à envoyer' }).click();
  await p.waitForURL(new RegExp(`#commande/${id}$`), { waitUntil: 'commit' }); // pas « load » : WebKit le retarde parfois de 30 s
  await p.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(t).waitFor();

  // Chaque étape : « C'est fait » reste éteint tant que tout n'est pas rempli et coché.
  const vues = [];
  for (let i = 0; i < 4; i++) {
    const titre = await titreEtape(t);
    // « La tablette » : la tablette et la carte SIM sont déjà choisies (passe « moins de touchers », 24/12).
    if (titre !== 'La tablette') assert.ok(await p.locator('.pc-suivant').isDisabled(), `étape « ${titre} » : bouton éteint avant les gestes`);
    // Tanguy se trompe de tablette en lisant le numéro collé dessus.
    vues.push(await remplirEtape(t, { tablette, lue: 'T-999' }));
    assert.ok(await p.locator('.pc-suivant').isEnabled(), `étape « ${titre} » : bouton allumé après les gestes`);
    assert.strictEqual(await suivant(t), '', `étape « ${titre} »`);
  }
  assert.deepStrictEqual(vues, ['La tablette', 'La carte SIM', 'Relier et éteindre', 'Le colis']);

  // « Colis déposé » avec le mauvais numéro : refusé, rien n'est parti, le message le dit.
  assert.strictEqual(await titreEtape(t), 'Étiquette et dépôt');
  await remplirEtape(t, { tablette });
  assert.strictEqual(envois.length, 1, 'double appui sur « Créer l\'étiquette » : une seule étiquette payée');
  assert.strictEqual(nbAppels('gestionEtiquette'), 1);
  assert.match(await suivant(t), /pas celle de cette commande/);
  banc.tolerer(t, /pas celle de cette commande/); // le refus attendu est aussi écrit dans la console
  assert.strictEqual((await s.lire(`commandes/${id}`)).expedition, 'a-preparer');
  assert.strictEqual(s.boite.filter((m) => /en route/i.test(m.sujet)).length, 0, 'pas d\'e-mail « en route » avant le vrai dépôt');
  // Il revient corriger le numéro (une étape en arrière), puis redescend : l'étiquette déjà faite reste faite.
  await p.locator('.pc-retour').click();
  assert.strictEqual(await titreEtape(t), 'Le colis');
  await p.locator('.pc-numero-carton input').fill(tablette.ref);
  await cocher(t);
  assert.strictEqual(await suivant(t), '');
  assert.strictEqual(envois.length, 1, 'l\'étiquette déjà faite est gardée');

  // Double appui sur « Colis déposé » : un seul envoi noté, un seul e-mail au client.
  await cocher(t);
  await suivant(t, { double: true });
  await parcours(t).waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  assert.strictEqual(await parcours(t).count(), 0, 'le parcours se ferme');
  await s.calme();
  assert.strictEqual(nbAppels('tabletteEnvoyee'), 2, 'un refus (mauvais numéro) puis un seul envoi malgré le double appui');
  const c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.expedition, 'envoyee');
  assert.strictEqual(c.suivi, 'MR000001');
  const fiche = await s.lire(`stock/${tablette.fiche}`);
  assert.strictEqual(fiche.etat, 'envoyee');
  assert.strictEqual(fiche.commande, id);
  const sim = await s.lire(`sims/${fiche.simId}`);
  assert.strictEqual(sim.statut, 'active');
  assert.strictEqual(sim.horsForfaitBloque, true, 'case « Hors-forfait bloqué » cochée pendant la préparation');
  assert.strictEqual(sim.prix, 299);
  assert.strictEqual(fiche.simTest.ok, true, 'carte testée par la tablette avant le départ');
  assert.strictEqual(fiche.simTest.simAttendue, sim.iccid);
  assert.strictEqual(s.boite.filter((m) => m.a === 'claire@exemple.fr' && /en route/i.test(m.sujet)).length, 1, 'un seul e-mail « en route »');

  // L'accueil n'a plus rien à envoyer.
  assert.doesNotMatch(await accueil(t), /à envoyer/);
});

// ---------- L'après-midi ----------

test('admin, l\'après-midi : abonnement fini, la tablette revient complète (« Matériel reçu »), puis « Remise à zéro faite, remettre en stock »', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(2);
  await a.afficherCode(tablette);
  const fid = await a.installer(paul, tablette);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid }, paul);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();
  assert.strictEqual((await s.lire(`commandes/${id}`)).restitution.statut, 'attendue');
  const prelevementsAvant = s.stripe.etat.paiements.size;

  const t = await ouvrirAdmin('ordinateur');
  const p = t.page;
  // « À faire » : la ligne ouvre la tablette, son bouton mène à la commande où se coche le retour. 5 lignes au plus
  // (Tanguy 31/12) : « Tout », puis « Voir les autres ».
  await aFaire(t);
  if (await p.locator('#filtres-taches:visible').count()) await p.locator('#filtres-taches button', { hasText: 'Tout' }).click();
  const suite = p.locator('#a-faire .voir-plus button');
  if (await suite.count()) await suite.click();
  assert.match(await aFaire(t), /Tablette T-\d+ à récupérer chez Paul Martin/);
  await p.locator('#a-faire a', { hasText: 'à récupérer' }).click();
  await p.getByRole('button', { name: /Tablette revenue/ }).click();
  await p.waitForURL(new RegExp(`#commande/${id}$`), { waitUntil: 'commit' }); // pas « load » : WebKit le retarde parfois de 30 s
  await p.getByRole('button', { name: 'Matériel reçu' }).click();
  const zone = p.locator('.zone-remplacement:not([hidden])');
  assert.match(await zone.innerText(), /la tablette \(150 €\)/);
  assert.match(await zone.innerText(), /le chargeur \(5 €\)[\s\S]*le câble \(5 €\)/);
  assert.match(await zone.innerText(), /la carte SIM \(10 €\)/, 'carte SIM non rendue : 10 € (Tanguy, 09/12)');
  assert.doesNotMatch(await zone.innerText(), /enceinte/i, 'plus d\'enceinte (Tanguy, 27/11)');
  // Double appui sur « Enregistrer le retour » : une seule question, un seul retour.
  await p.getByRole('button', { name: 'Enregistrer le retour' }).dblclick();
  // Tout est revenu, rien à prélever : plus de fenêtre de confirmation, le bouton suffit (24/12).
  assert.strictEqual(await fenetre(t).count(), 0);
  await p.locator('#dc-corps .annonce').waitFor();
  assert.match(await p.locator('#dc-corps .annonce').innerText(), /Retour enregistré/);
  await s.calme();
  assert.strictEqual(nbAppels('tabletteRendue'), 1);
  assert.strictEqual((await s.lire(`commandes/${id}`)).restitution.statut, 'rendue');
  assert.strictEqual(s.stripe.etat.paiements.size, prelevementsAvant, 'rien n\'est prélevé : tout est revenu');
  assert.strictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'revenue');

  // La tablette est à vérifier, puis repart dans le stock libre.
  assert.match(await accueil(t), /revenue, à vérifier avant de remettre en stock/);
  await p.locator('#a-faire a', { hasText: 'revenue' }).click();
  // Jamais de retour au stock sans remise à zéro confirmée (dlattc a1acc45).
  await p.getByRole('button', { name: /Remise à zéro faite, remettre en stock/ }).click();
  await fenetre(t).locator('button.primary').click();
  await p.waitForFunction(() => !document.querySelector('dialog.attente-papote[open]'));
  await s.calme();
  const fiche = await s.lire(`stock/${tablette.fiche}`);
  assert.strictEqual(fiche.etat, 'en-stock');
  assert.strictEqual(fiche.commande, null);
  assert.strictEqual(fiche.fid, null);
  const reste = await accueil(t);
  assert.doesNotMatch(reste, /à récupérer|à vérifier/);
});

// Passe « erreurs de manip » (04/12) : la sortie du stock échoue juste après « Colis déposé ». Avant, une fenêtre le
// disait puis l'étape passait pour faite : commande « envoyée », tablette restée « Préparée », rien pour réessayer.
test('admin : « Colis déposé » dont la sortie du stock échoue reste ouvert, et le 2e appui finit sans renvoyer le départ', async () => {
  const { tablette, id } = await commandePrete();
  const t = await ouvrirAdmin('ordinateur', { hash: `#commande/${id}` });
  const p = t.page;
  await p.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(t).waitFor();
  for (let i = 0; i < 4; i++) {
    await remplirEtape(t, { tablette });
    assert.strictEqual(await suivant(t), '', `étape ${i + 1}`);
  }
  assert.strictEqual(await titreEtape(t), 'Étiquette et dépôt');
  await remplirEtape(t, { tablette });
  banc.pannes.set('gestionStock', { status: 'UNAVAILABLE' });
  assert.match(await suivant(t), /pas encore sortie du stock/, 'le message reste dans l\'étape');
  assert.strictEqual(await titreEtape(t), 'Étiquette et dépôt', 'l\'étape n\'est pas passée pour faite');
  assert.strictEqual((await s.lire(`commandes/${id}`)).expedition, 'envoyee', 'le départ, lui, est noté');
  assert.notStrictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'envoyee');
  banc.pannes.delete('gestionStock');
  banc.tolerer(t, /status of 503 .*gestionStock|pas encore sortie du stock/); // la panne jouée ci-dessus, voulue

  assert.strictEqual(await suivant(t), '');
  await parcours(t).waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  assert.strictEqual(await parcours(t).count(), 0, 'le parcours se ferme');
  await s.calme();
  assert.strictEqual(nbAppels('tabletteEnvoyee'), 1, 'le départ n\'est pas renvoyé au 2e appui');
  const fiche = await s.lire(`stock/${tablette.fiche}`);
  assert.strictEqual(fiche.etat, 'envoyee');
  assert.strictEqual(fiche.commande, id);
  assert.strictEqual(s.boite.filter((m) => m.a === 'claire@exemple.fr' && /en route/i.test(m.sujet)).length, 1, 'un seul e-mail « en route »');
});

// Relecture du 04/12 : même panne, mais le parcours est fermé avant de réessayer. La commande n'est plus dans
// « À préparer » ; la page de la tablette propose « Finir le départ », qui la sort du stock sans renvoyer le départ.
test('admin : « Colis déposé » en panne puis parcours fermé, « Finir le départ » sur la page de la tablette', async () => {
  const { tablette, id } = await commandePrete();
  const t = await ouvrirAdmin('ordinateur', { hash: `#commande/${id}` });
  const p = t.page;
  await p.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(t).waitFor();
  for (let i = 0; i < 4; i++) {
    await remplirEtape(t, { tablette });
    assert.strictEqual(await suivant(t), '', `étape ${i + 1}`);
  }
  await remplirEtape(t, { tablette });
  banc.pannes.set('gestionStock', { status: 'UNAVAILABLE' });
  assert.match(await suivant(t), /pas encore sortie du stock/);
  banc.pannes.delete('gestionStock');
  banc.tolerer(t, /status of 503 .*gestionStock|pas encore sortie du stock/); // la panne jouée ci-dessus, voulue
  await parcours(t).locator('button.fermer').click();
  await parcours(t).waitFor({ state: 'detached', timeout: 10_000 });

  await p.goto(`${banc.origine}/admin.html#tablette/${tablette.fiche}`);
  const finir = p.getByRole('button', { name: /Finir le départ/ });
  await finir.waitFor({ timeout: 15_000 });
  await finir.click();
  await fenetre(t).getByRole('button', { name: 'Elle est partie' }).click();
  await finir.waitFor({ state: 'detached', timeout: 15_000 });
  await s.calme();
  assert.strictEqual(nbAppels('tabletteEnvoyee'), 1, 'le départ n\'est pas renvoyé');
  const fiche = await s.lire(`stock/${tablette.fiche}`);
  assert.strictEqual(fiche.etat, 'envoyee');
  assert.strictEqual(fiche.commande, id);
});

// ---------- Sur le téléphone ----------

test('admin sur téléphone (390 px) : chaque étape de « Préparer l\'envoi » tient dans l\'écran, bouton atteignable, jusqu\'au colis déposé', async () => {
  const { tablette, id } = await commandePrete();
  const t = await ouvrirAdmin('telephone', { largeur: 390, hauteur: 844, hash: `#commande/${id}` });
  const p = t.page;
  await p.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(t).waitFor();
  for (let i = 0; i < 5; i++) {
    const titre = await remplirEtape(t, { tablette });
    const m = await p.evaluate(() => {
      const b = document.querySelector('dialog.parcours .pc-suivant').getBoundingClientRect();
      return { large: document.documentElement.scrollWidth > document.documentElement.clientWidth, bas: b.bottom, haut: b.top, ecran: window.innerHeight };
    });
    assert.strictEqual(m.large, false, `étape « ${titre} » : pas plus large que le téléphone`);
    assert.ok(m.haut >= 0 && m.bas <= m.ecran, `étape « ${titre} » : le bouton du bas est à l'écran`);
    assert.strictEqual(await suivant(t), '', `étape « ${titre} »`);
    if (/dépôt/.test(titre)) break;
  }
  await s.calme();
  assert.strictEqual((await s.lire(`commandes/${id}`)).expedition, 'envoyee');
  assert.strictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'envoyee');
});

// Clavier haut sur le téléphone de Tanguy (09/12, voir clavier-haut.test.js) : la page qui reste au-dessus du clavier
// est plus large que haute. Dans l'admin non plus, rien ne doit changer de place, et le champ reste à l'écran.
test('admin sur téléphone (412 px), clavier haut ouvert : accueil et commande, chaque champ reste à sa place', async () => {
  const { id, tablette } = await commandePrete();
  const t = await ouvrirAdmin('telephone', { largeur: 412, hauteur: 915, hash: '#accueil' });
  t.largeur = 412; t.hauteur = 915; t.reste = 340;
  const p = t.page;
  const CHAMPS = 'input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=button], [type=submit], [type=hidden]), textarea';
  const defauts = [];
  let vus = 0;
  // 3e passe (10/12) : toutes les pages du menu, pas seulement les quatre premières (l'assistant de l'Aide compris).
  for (const page of ['#accueil', `#commande/${id}`, `#tablette/${encodeURIComponent(tablette.fiche)}`, '#commandes', '#envois', '#clients', '#stock', '#compta', '#statistiques', '#outils', '#validation', '#aide']) {
    // Une fenêtre « Modifier » laissée ouverte par la page d'avant (une liste n'a pas de champ à essayer) : fermée.
    await p.evaluate((h) => { document.querySelectorAll('dialog.feuille-saisie[open]').forEach((d) => d.close()); location.hash = h; }, page);
    await p.waitForTimeout(900);
    const champs = await p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !e.disabled && !e.readOnly)
      .slice(0, 10).map((e, i) => { e.dataset.essaiClavier = `${location.hash}-${i}`; return e.dataset.essaiClavier; }), CHAMPS);
    for (const c of champs) {
      const liste = await g.clavierHaut(t, `Admin ${page.split('/')[0]} champ ${c.split('-').pop()}`, `[data-essai-clavier="${c}"]`, 'body');
      // L'admin n'a pas de barre du bas à cacher partout : seuls la place, la largeur et le champ comptent ici.
      defauts.push(...liste.filter((d) => !/barre du bas/.test(d)));
      await g.clavierRange(t);
      vus++;
    }
    // Les champs qui n'apparaissent qu'au toucher d'un crayon ou de « Modifier » / « Changer » (3e passe, 10/12) :
    // jusqu'à quatre par page, chacun sur la page remise à neuf.
    const crayons = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length && !b.disabled
      && /^(modifier|changer)/i.test((b.getAttribute('aria-label') || b.textContent || '').trim())).length);
    for (let k = 0; k < Math.min(crayons, 4); k++) {
      await p.evaluate((h) => { document.querySelectorAll('dialog[open]').forEach((d) => { d.close(); d.remove(); }); document.querySelectorAll('.dialog-back').forEach((d) => d.remove()); location.hash = '#'; location.hash = h; }, page);
      await p.waitForTimeout(900);
      const nom = await p.evaluate((n) => {
        const b = [...document.querySelectorAll('button')].filter((x) => x.getClientRects().length && !x.disabled
          && /^(modifier|changer)/i.test((x.getAttribute('aria-label') || x.textContent || '').trim()))[n];
        if (!b) return null;
        document.querySelectorAll('[data-essai-crayon]').forEach((x) => { delete x.dataset.essaiCrayon; });
        b.dataset.essaiCrayon = '1';
        return (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 40);
      }, k);
      if (!nom) continue;
      const avant = await p.evaluate((sel) => new Set([...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length)).size, CHAMPS);
      await p.locator('[data-essai-crayon="1"]').tap();
      await p.waitForTimeout(600);
      const nouveau = await p.evaluate((sel) => {
        const e = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length && !x.disabled && !x.readOnly && !x.dataset.essaiClavier);
        if (!e) return null;
        e.dataset.essaiClavier = `crayon-${Math.random().toString(36).slice(2, 8)}`;
        return e.dataset.essaiClavier;
      }, CHAMPS);
      if (!nouveau || avant < 0) continue;
      const liste = await g.clavierHaut(t, `Admin ${page.split('/')[0]} « ${nom} »`, `[data-essai-clavier="${nouveau}"]`, 'body');
      defauts.push(...liste.filter((d) => !/barre du bas/.test(d)));
      await g.clavierRange(t);
      vus++;
    }
  }
  console.log(`admin clavier haut : ${vus} champs vérifiés`);
  assert.ok(vus >= 1, 'au moins un champ de l\'admin vérifié');
  assert.deepStrictEqual(defauts, [], defauts.join('\n'));
});

// Relecture Fable 07/12 : la vérification « Relier à la famille » ne vaut que pour une famille préparée à la
// commande. Une commande offerte n'en a pas (sa tablette se relie par le code de la famille) : l'étape n'apparaît pas,
// sinon le colis ne pourrait jamais partir.
test('admin : commande offerte (pas de famille préparée), « Préparer l\'envoi » sans l\'étape « Relier à la famille »', async () => {
  const { id } = await s.appeler('gestionCommandeOfferte', { nom: 'Mamie Offerte' }, a.TANGUY);
  const t = await ouvrirAdmin('ordinateur', { hash: `#commande/${id}` });
  const p = t.page;
  await p.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(t).waitFor();
  const liste = await p.locator('dialog.parcours .pc-etapes').innerText();
  assert.match(liste, /La tablette/);
  assert.match(liste, /Éteindre la tablette/);
  assert.doesNotMatch(liste, /Relier/);
});

// ---------- Compta : relevé de factures@ et liste des dépenses (Tanguy, 19/11) ----------

test('admin : « problème au dernier relevé de factures@ » ouvre Dépenses sur le détail ; dépenses, la plus récente en haut', async () => {
  const maintenant = Date.now();
  // Trois dépenses du mois en cours, écrites dans le désordre (la plus vieille au milieu).
  const depenses = [['Dépense du milieu', 2], ['Dépense la plus vieille', 3], ['Dépense la plus récente', 1]];
  for (const [libelle, minutes] of depenses) {
    await s.db.collection('depenses').add({ libelle, fournisseur: 'Vendeur test', categorie: 'materiel', montant: 10, tva: 0,
      date: s.Timestamp.fromMillis(maintenant - minutes * 60e3) });
  }
  await s.db.doc('gestion/courrier').set({ le: maintenant, rangees: [], ignorees: [], erreurs: ['Boîte factures@ : mot de passe refusé'] });
  const t = await ouvrirAdmin('releve', { hauteur: 700 });
  const p = t.page;
  const ligne = p.locator('#a-faire a', { hasText: 'au dernier relevé de factures@mapapote.fr' });
  await ligne.click();
  // Effet immédiat : page Compta, onglet Dépenses, le détail du relevé (avec l'erreur) à l'écran.
  await p.waitForFunction(() => location.hash === '#compta/depenses/releve');
  const courrier = p.locator('#courrier');
  await courrier.waitFor({ state: 'visible' });
  assert.match(await courrier.innerText(), /mot de passe refusé/);
  await p.waitForFunction(() => {
    const r = document.getElementById('courrier').getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  }, null, { timeout: 5_000 });
  // Liste des dépenses : la plus récente d'abord.
  // Sur ordinateur, la liste en gros rangée par mois (29/12) ; ouverte en entier pour lire l'ordre.
  for (const plus of await p.locator('#l-depenses .gl-plus').all()) await plus.click().catch(() => {});
  const lignes = await p.locator('#l-depenses .gl-ligne:not(.gl-plus)').allInnerTexts();
  const ordre = ['Dépense la plus récente', 'Dépense du milieu', 'Dépense la plus vieille'].map((x) => lignes.findIndex((l) => l.includes(x)));
  assert.ok(ordre.every((i) => i >= 0), `les trois dépenses sont listées : ${lignes.join(' | ')}`);
  assert.deepStrictEqual([...ordre].sort((a, b) => a - b), ordre, `plus récente en haut : ${lignes.join(' | ')}`);
});

test('admin : « Relever maintenant » sous le détail de factures@ : « Relevé en cours… », double appui = un seul relevé, détail mis à jour ; panne dite dans la page', async () => {
  // Boîte factures@ du relevé : un port fermé de cette machine (rien ne part en ligne), la connexion est refusée
  // tout de suite et le vrai relevé (gestionCourrierMaintenant) écrit son erreur dans gestion/courrier.
  const avant = process.env.FACTURES_IMAP;
  process.env.FACTURES_IMAP = '127.0.0.1:1:factures-test@exemple.fr';
  try {
    await s.db.doc('gestion/courrier').set({ le: Date.now() - 3600e3, rangees: [], ignorees: [], erreurs: [] });
    const t = await ouvrirAdmin('relever', { hash: '#compta/depenses' });
    const p = t.page;
    const bouton = p.locator('#btn-courrier');
    const etat = p.locator('#courrier-etat');
    await bouton.waitFor({ state: 'visible' });
    assert.strictEqual(await bouton.innerText(), 'Relever maintenant');
    const hauteur = (await bouton.boundingBox()).height;
    // Réponse retenue un instant : l'attente doit se voir.
    await p.route('**/gestionCourrierMaintenant', async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); });
    await bouton.dblclick();
    await etat.filter({ hasText: 'Relevé en cours…' }).waitFor();
    assert.ok(await bouton.isDisabled(), 'bouton éteint pendant le relevé');
    assert.ok(Math.abs((await bouton.boundingBox()).height - hauteur) < 1, 'même hauteur pendant le relevé');
    await etat.filter({ hasText: /Relevé fait, 1 problème/ }).waitFor({ timeout: 20_000 });
    assert.strictEqual(g.nbAppels('gestionCourrierMaintenant'), 1, 'double appui : un seul relevé');
    assert.ok(!(await bouton.isDisabled()), 'bouton rallumé');
    assert.match(await p.locator('#courrier').innerText(), /factures-test@exemple\.fr/, 'le détail montre le nouveau relevé');
    await p.unroute('**/gestionCourrierMaintenant');

    // Serveur en panne : un mot clair dans la page, le bouton revient.
    banc.pannes.set('gestionCourrierMaintenant', { status: 'UNAVAILABLE' });
    await bouton.click();
    await etat.filter({ hasText: 'Relevé impossible' }).waitFor();
    assert.match(await etat.getAttribute('class'), /error/);
    assert.ok(!(await bouton.isDisabled()));
    assert.strictEqual(g.nbAppels('gestionCourrierMaintenant'), 2);
    banc.tolerer(t, /status of 503 .*gestionCourrierMaintenant/); // la panne jouée ci-dessus, voulue
  } finally {
    if (avant === undefined) delete process.env.FACTURES_IMAP;
    else process.env.FACTURES_IMAP = avant;
  }
});

// « Colis déposé » en un toucher (24/12) : « Annuler » quelques secondes ; l'e-mail « en route » attend ce délai côté
// serveur et ne part pas si le dépôt est annulé.
test('admin : « Colis déposé » puis « Annuler » : la commande revient à préparer, aucun e-mail « en route »', async () => {
  const avantDelai = process.env.PAPOTE_DELAI_MAIL_ENVOI;
  process.env.PAPOTE_DELAI_MAIL_ENVOI = '5000';
  try {
    const { tablette, id } = await commandePrete();
    const t = await ouvrirAdmin('annuler-depot', { largeur: 390, hauteur: 844 });
    const p = t.page;
    await p.goto(`${banc.origine}/admin.html#commande/${id}`);
    await p.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
    await parcours(t).waitFor();
    for (let i = 0; i < 4; i++) { await remplirEtape(t, { tablette }); assert.strictEqual(await suivant(t), ''); }
    await remplirEtape(t, { tablette });
    const mailsAvant = s.boite.filter((m) => /en route/i.test(m.sujet)).length;
    await suivant(t);
    const annuler = p.locator('.bulle-annonce.visible button.annuler-bulle');
    await annuler.waitFor({ timeout: 5_000 });
    assert.match(await p.locator('.bulle-annonce').innerText(), /déposé/);
    if (process.env.PAPOTE_CAPTURES) await p.screenshot({ path: `${process.env.PAPOTE_CAPTURES}/annuler-depot.png` });
    await annuler.click();
    await p.waitForFunction(() => /annulé/i.test(document.querySelector('.bulle-annonce')?.textContent || ''), null, { timeout: 10_000 });
    await s.calme();
    const c = await s.lire(`commandes/${id}`);
    assert.strictEqual(c.expedition, 'a-preparer', 'le colis est repris');
    assert.strictEqual(s.boite.filter((m) => /en route/i.test(m.sujet)).length, mailsAvant, 'aucun e-mail « en route »');
    assert.strictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'preparee');
  } finally {
    if (avantDelai == null) delete process.env.PAPOTE_DELAI_MAIL_ENVOI; else process.env.PAPOTE_DELAI_MAIL_ENVOI = avantDelai;
  }
});

// Tablette sur la box du client (25/12) : pas de carte SIM, ni étape « La carte SIM » ni test de carte ; l'étiquette
// et le dépôt passent sans SIM (formule « wifi », règle serveur de l'étiquette).
test('admin : commande offerte « sur la box », « Préparer l\'envoi » sans carte SIM jusqu\'au colis déposé', async () => {
  await s.db.doc('gestion/reglages').set({ expediteur: { nom: 'Papote', adresse: '1 rue de test', cp: '07000', ville: 'Privas' } }, { merge: true });
  const tablette = await a.tablettePreparee();
  const { id } = await s.appeler('gestionCommandeOfferte', { nom: 'Mamie Box', formule: 'wifi', email: 'box@exemple.fr', telephone: '0612345678' }, a.TANGUY);
  // Point relais noté sur la commande (une commande offerte n'en a pas à sa création).
  await s.db.doc(`commandes/${id}`).update({ livraison: { transporteur: 'mondial-relay', id: '012345', nom: 'Relais test', adresse: '2 rue des Lilas', cp: '07000', ville: 'Privas' } });
  assert.strictEqual((await s.lire(`commandes/${id}`)).formule, 'wifi');
  const t = await ouvrirAdmin('ordinateur', { hash: `#commande/${id}` });
  const p = t.page;
  await p.getByRole('button', { name: 'Préparer l\'envoi' }).first().click();
  await parcours(t).waitFor();
  const liste = await p.locator('dialog.parcours .pc-etapes').innerText();
  assert.doesNotMatch(liste, /carte SIM/i, liste);
  assert.match(await p.locator('.pc-corps').innerText(), /Sur la box du client : pas de carte SIM/);
  for (let i = 0; i < 6 && await titreEtape(t) !== 'Étiquette et dépôt'; i++) {
    await remplirEtape(t, { tablette });
    assert.strictEqual(await suivant(t), '', `étape « ${await titreEtape(t).catch(() => '?')} »`);
  }
  assert.strictEqual(await titreEtape(t), 'Étiquette et dépôt');
  await remplirEtape(t, { tablette });
  assert.strictEqual(await suivant(t), '');
  await parcours(t).waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
  await s.calme();
  const c = await s.lire(`commandes/${id}`);
  assert.strictEqual(c.expedition, 'envoyee');
  const fiche = await s.lire(`stock/${tablette.fiche}`);
  assert.strictEqual(fiche.etat, 'envoyee');
  assert.ok(!fiche.simId, 'aucune carte SIM reliée');
  assert.strictEqual(nbAppels('gestionSim'), 0, 'aucune carte touchée pendant la préparation');
});
