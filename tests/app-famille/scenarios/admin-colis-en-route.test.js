// Audit du 11/11/2026, point 1 (corrigé le 12/11) : depuis la « famille préparée » (05/11), la commande porte un
// « fid » dès le paiement. L'admin lit « tablette installée » avec la règle du serveur (tabletteDansLaFamille,
// functions/famille-preparee.js : tabletteRelieeLe) : liste « en route », ligne « pas jumelée après 20 jours ».
// Les commandes viennent de gestionDonnees : il faut des fonctions qui transmettent famillePreparee et
// tabletteRelieeLe (PAPOTE_FONCTIONS=<dossier functions> tant que main ne les a pas).

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';

banc.brancher();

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
  // Liste courte (20/11) : au-delà de 8 lignes, « À faire » ouvre sur « Urgent » et replie la suite. L'essai lit tout.
  const tout = t.page.locator('#filtres-taches button', { hasText: 'Tout' });
  if (await tout.isVisible() && await tout.getAttribute('aria-pressed') !== 'true') await tout.click();
  const suite = t.page.locator('#a-faire .voir-plus button');
  if (await suite.count()) await suite.click();
  return (await t.page.locator('#a-faire').innerText()).replace(/\n+/g, ' | ');
}

/** Retour à l'accueil, données relues. */
async function accueil(t) {
  await t.page.goto(`${banc.origine}/admin.html#accueil`);
  await t.page.reload();
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return aFaire(t);
}

test('admin : un colis parti mais pas encore installé reste « en route » (pas « En service »), et après 20 jours « À faire » le dit', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(1);
  const c = await s.lire(`commandes/${id}`);
  assert.ok(!c.tabletteRelieeLe, 'la tablette n\'est pas installée');

  const t = await ouvrirAdmin('ordinateur', { hash: `#commande/${id}` });
  const p = t.page;
  await p.locator('#dc-corps', { hasText: 'Paul Martin' }).waitFor();
  assert.doesNotMatch(await p.locator('#dc-corps').innerText(), /En service/,
    'la commande ne doit pas être « En service » tant que la tablette n\'est pas installée');
  assert.match(await p.locator('#dc-corps').innerText(), /En route/);
  // Le ⋮ de la commande propose « Colis revenu (jamais retiré) », pas l'arrêt ni l'annulation sous 30 jours.
  // Une seule action : elle est écrite en clair, sans ⋮ à ouvrir (passe « fenêtres claires », 29/11).
  const direct = p.locator('#dc-corps .menu-points-direct');
  if (!await direct.count()) await p.locator('[title^="Actions pour la commande"]').first().click();
  const menu = await (await direct.count() ? direct.first() : p.locator('.menu-points-liste:not([hidden])')).innerText();
  assert.match(menu, /Colis revenu \(jamais retiré\)/);
  assert.doesNotMatch(menu, /Arrêter l'abonnement|Annuler la commande \(30 jours\)/);
  await p.keyboard.press('Escape');

  // La liste des colis en route (suivi, « Le client a reçu le colis ») contient cette commande.
  await p.goto(`${banc.origine}/admin.html#envois`);
  await aFaire(t);
  // La liste est lue à part dans la base (admin.js, loadShipped) : on lui laisse le temps d'arriver.
  await p.waitForFunction(() => /Paul Martin/.test(document.querySelector('#shipped').textContent), null, { timeout: 10_000 }).catch(() => {});
  const envoyees = await p.locator('#shipped').textContent();
  assert.match(envoyees, /Paul Martin/, 'la commande partie est dans « Envoyées, pas encore jumelées »');
  assert.match(envoyees, /Suivre le colis/, 'avec le suivi du colis');
  assert.match(envoyees, /Le client a reçu le colis/, 'et le bouton « Le client a reçu le colis »');

  // 21 jours plus tard, toujours pas installée : « À faire » doit le dire (aujourd'hui : seulement un e-mail).
  s.avancer(21);
  await p.clock.setSystemTime(new Date(Date.now()));
  // La ligne dépend des commandes relues après l'avance de l'horloge : « À faire » peut se dessiner une première fois
  // sans elle (vu sur le lot du 20/11, une seule ligne à l'écran). On relit jusqu'à 20 s avant de conclure.
  const attendu = /pas (encore )?(jumelée|installée)/;
  let texte = await accueil(t);
  for (let i = 0; i < 40 && !attendu.test(texte); i += 1) {
    await t.page.waitForTimeout(500);
    texte = await aFaire(t);
  }
  assert.match(texte, attendu);
});

// Passe « erreurs de manip » (04/12) : « Le client a reçu le colis » fait partir les 30 jours et le premier
// prélèvement, sans retour possible. Une question d'abord ; « Annuler » ne note rien.
test('admin : « Le client a reçu le colis » demande d\'abord, et « Annuler » ne note rien', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(1);
  const t = await ouvrirAdmin('ordinateur', { hash: '#envois' });
  const p = t.page;
  await p.waitForFunction(() => /Paul Martin/.test(document.querySelector('#shipped').textContent), null, { timeout: 10_000 });
  const bouton = p.locator('#shipped button', { hasText: 'Le client a reçu le colis' });
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  const recus = () => banc.appels.filter((x) => x.nom === 'gestionParcours' && x.data && x.data.type === 'recu').length;

  await bouton.click();
  await fenetre.waitFor();
  assert.match(await fenetre.innerText(), /a bien reçu le colis/);
  assert.match(await fenetre.innerText(), /30 jours/);
  await fenetre.getByRole('button', { name: 'Annuler' }).click();
  assert.strictEqual(recus(), 0, 'rien n\'est noté après « Annuler »');
  assert.ok(await bouton.isVisible(), 'le bouton est toujours là');
  assert.ok(!(await s.lire(`commandes/${id}`)).preparation?.recuLe);

  await bouton.click();
  await fenetre.getByRole('button', { name: 'Colis reçu' }).click();
  await bouton.waitFor({ state: 'detached' });
  await s.calme();
  assert.strictEqual(recus(), 1);
  assert.ok((await s.lire(`commandes/${id}`)).preparation.recuLe, 'réception notée');
});

// « Reprendre le colis » (Tanguy, 09/12) : « Colis déposé » touché trop tôt, le colis est encore chez lui. La commande
// revient dans « À préparer », la tablette rallumée chez lui n'entre pas dans la famille.
test('admin : « Reprendre le colis » demande d\'abord, puis la commande revient dans « À préparer »', async () => {
  const paul = await s.compte('Paul', 'paul@exemple.fr');
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: paul.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, tablette);
  const t = await ouvrirAdmin('ordinateur', { hash: `#commande/${id}` });
  const p = t.page;
  const capture = async (nom) => { if (process.env.PAPOTE_CAPTURE) await p.waitForTimeout(600); if (process.env.PAPOTE_CAPTURE) await p.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/${nom}.png` }); };
  await p.locator('#dc-corps', { hasText: 'Paul Martin' }).waitFor();
  const fenetre = p.locator('.dialog-back:not(.closing) .dialog');
  const reprises = () => banc.appels.filter((x) => x.nom === 'gestionReprendreColis').length;
  const ouvrirMenu = async () => {
    await p.locator('.dialog-back').waitFor({ state: 'detached' }); // la fenêtre d'avant a fini de s'effacer
    await p.locator('[title^="Actions pour la commande"]').first().click();
    return p.locator('.menu-points-liste:not([hidden])');
  };

  let menu = await ouvrirMenu();
  assert.match(await menu.innerText(), /Reprendre le colis/);
  assert.match(await menu.innerText(), /Colis revenu \(jamais retiré\)/);
  await capture('reprendre-1-menu');
  await menu.getByText('Reprendre le colis').click();
  await fenetre.waitFor();
  assert.match(await fenetre.innerText(), /est encore chez vous/);
  assert.match(await fenetre.innerText(), /elle ne sonnera pas/);
  await capture('reprendre-2-question');
  await fenetre.getByRole('button', { name: 'Ne rien changer' }).click();
  assert.strictEqual(reprises(), 0, 'rien n\'est changé après « Ne rien changer »');
  assert.strictEqual((await s.lire(`commandes/${id}`)).expedition, 'envoyee');

  menu = await ouvrirMenu();
  await menu.getByText('Reprendre le colis').click();
  await fenetre.getByRole('button', { name: 'Reprendre le colis' }).click();
  // La réponse dans la fenêtre (24/12), puis « OK ».
  const fait = p.locator('.dialog-back:not(.closing) .dialog-fait');
  await fait.waitFor({ timeout: 15_000 });
  assert.match(await fait.innerText(), /Colis repris[\s\S]*« À préparer »/);
  await p.waitForTimeout(600);
  await fait.getByRole('button', { name: 'OK' }).click();
  await s.calme();
  assert.strictEqual(reprises(), 1);
  assert.strictEqual((await s.lire(`commandes/${id}`)).expedition, 'a-preparer');
  assert.strictEqual((await s.lire(`stock/${tablette.fiche}`)).etat, 'preparee');
  assert.doesNotMatch(await p.locator('#dc-corps').innerText(), /En route/);
  await capture('reprendre-3-apres');

  // Tanguy rallume la tablette chez lui : elle n'entre pas dans la famille.
  await a.afficherCode(tablette);
  assert.ok(!(await s.lire(`commandes/${id}`)).tabletteRelieeLe);
});
