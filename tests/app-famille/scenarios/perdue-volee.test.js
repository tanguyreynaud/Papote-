// Tablette perdue ou volée (Tanguy, 29/12) : une tablette perdue coûte le prix d'une tablette jamais rendue (200 €) ;
// volée, avec la photo du dépôt de plainte, 150 €. Appli : « Perdue ou volée » demande lequel des deux, et la photo de
// la plainte si elle est déjà déposée. Admin : la demande et sa photo se voient dans Clients > Demandes, et là où l'on
// choisit la raison du remplacement ; le prix prélevé suit la raison.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const FONCTIONS = process.env.PAPOTE_FONCTIONS || path.join(__dirname, '..', '.fonctions', 'functions');
const VITRINE = process.env.PAPOTE_VITRINE || path.join(FONCTIONS, '..', 'vitrine');
const API = 'https://europe-west1-papote-famille.cloudfunctions.net/';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'POST, OPTIONS' };
const CAPTURES = process.env.PAPOTE_CAPTURES || '';
const code = (f) => fs.readFileSync(path.join(VITRINE, f), 'utf8');
const PRET = fs.existsSync(path.join(VITRINE, 'chat-declaration.js')) && /photoSi/.test(code('chat-declaration.js'));
const SANS = PRET ? false : 'main ne sépare pas encore « perdue » et « volée » (PAPOTE_FONCTIONS pour l\'essayer avant)';
if (SANS) console.log(`# NON COUVERT : ${SANS}`);

banc.brancher();
test.after(() => g.fermerTablettes());

// Stockage simulé des fonctions : garde le contenu, pour que l'admin rouvre la photo (comme declaration.test.js).
const contenus = new Map();
{
  const seauSimule = banc.admin.storage().bucket();
  const seau = {
    ...seauSimule,
    file: (nom) => ({
      ...seauSimule.file(nom),
      save: async (octets, options) => { contenus.set(nom, Buffer.from(octets)); return seauSimule.file(nom).save(octets, options); },
      download: async () => { if (!contenus.has(nom)) throw new Error(`absent : ${nom}`); return [contenus.get(nom)]; },
    }),
  };
  Object.defineProperty(banc.admin, 'storage', { value: () => ({ bucket: () => seau }), configurable: true });
}

async function bulle(t) {
  await t.context.route('https://mapapote.fr/chat-support.js', (r) => r.fulfill({
    status: 200, headers: { 'content-type': 'text/javascript' }, body: code('chat-support.js').replace("'app.mapapote.fr']", "'app.mapapote.fr', 'localhost']"),
  }));
  await t.context.route('https://mapapote.fr/chat-declaration.js', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript' }, body: code('chat-declaration.js') }));
  await t.context.route(`${API}declarationChat`, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
    const rep = await s.requete('declarationChat', { corps: JSON.parse(r.request().postData()), entetes: { authorization: r.request().headers().authorization || '' } });
    return r.fulfill({ status: rep.statut, headers: { ...CORS, 'content-type': 'application/json' }, body: rep.texte });
  });
}

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Admin' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur: 390, hauteur: 844 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}

const carte = (t) => t.page.locator('.ps-decl');
const toucher = (t, nom) => carte(t).getByRole('button', { name: nom, exact: true }).click();
const capture = async (t, nom) => { if (CAPTURES) { await t.page.waitForTimeout(800); await t.page.screenshot({ path: path.join(CAPTURES, nom) }); } };
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');

test('tablette volée : l\'appli demande la photo de la plainte, l\'admin la montre et prélève 150 € ; perdue, 200 €', { skip: SANS }, async () => {
  const julie = await banc.telephone('Julie', { largeur: 390, hauteur: 844 });
  await bulle(julie);
  const { fid } = await g.familleInstallee(julie, { email: 'julie.volee@exemple.fr', prenom: 'Julie' });
  await g.ouvrirProfil(julie);
  await julie.page.click('#view-profile .aide-pastille');
  await g.attendreVue(julie, 'view-support');
  await julie.page.click('[data-gros-pb="vol"]');
  await carte(julie).waitFor({ state: 'visible' });

  // Pas encore de plainte : on dit quoi faire, la demande peut partir sans photo.
  await toucher(julie, 'Elle a été volée, pas encore de plainte');
  assert.match(await carte(julie).innerText(), /porté plainte, revenez ici[\s\S]*moins cher/);
  assert.match(await carte(julie).innerText(), /Photos \(facultatif/);
  await capture(julie, 'appli-1-pas-de-plainte.png');
  // Plainte déposée : sa photo est demandée, rien ne part sans elle.
  await toucher(julie, 'Elle a été volée, j’ai porté plainte');
  assert.match(await carte(julie).innerText(), /Photo de votre dépôt de plainte/);
  assert.doesNotMatch(await carte(julie).innerText(), /moins cher/, 'le conseil disparaît');
  await toucher(julie, 'Aujourd’hui');
  await capture(julie, 'appli-2-plainte.png');
  await toucher(julie, 'Envoyer la demande');
  assert.match(await carte(julie).locator('.ps-erreur').innerText(), /Ajoutez la photo de votre dépôt de plainte/);
  assert.strictEqual((await s.db.collection('declarations').get()).size, 0);
  const [choix] = await Promise.all([julie.page.waitForEvent('filechooser'), carte(julie).locator('.ps-d-ajout').click()]);
  await choix.setFiles([await g.photo({ largeur: 900, hauteur: 1200, texte: 'Plainte' })]);
  await carte(julie).locator('.ps-d-vignette img').waitFor({ state: 'visible' });
  await capture(julie, 'appli-3-photo.png');
  await toucher(julie, 'Envoyer la demande');
  await julie.page.locator('.ps-msg', { hasText: 'C’est envoyé' }).waitFor();
  await s.calme();

  // Admin : Clients > Demandes, puis la commande.
  const adm = await ouvrirAdmin('admin', '#clients/declarations');
  const fiche = adm.page.locator('#declarations .decl').first();
  await fiche.locator('.decl-photo img').waitFor({ state: 'visible', timeout: 20_000 });
  assert.match(await fiche.innerText(), /Elle a été volée, j’ai porté plainte/);
  await fiche.scrollIntoViewIfNeeded();
  await capture(adm, 'admin-1-demande.png');

  const cmd = (await s.db.collection('commandes').where('fid', '==', fid).get()).docs[0];
  assert.strictEqual(cmd.get('bareme'), 2);
  const neuve = await a.tablettePreparee();
  await a.simSurTablette(neuve);
  const c = await ouvrirAdmin('admin-2', `#commande/${cmd.id}`);
  await c.page.locator('.menu-points, [aria-label="Autres actions"], [aria-haspopup="menu"]').locator('visible=true').last().click();
  await c.page.getByRole('menuitem', { name: 'Remplacer un élément du kit' }).click();
  const form = c.page.locator('form.remplacement:visible');
  await form.waitFor();
  await form.getByLabel('Élément à remplacer', { exact: true }).selectOption('tablette');
  const raison = form.getByLabel('Raison du remplacement', { exact: true });
  assert.deepStrictEqual((await raison.locator('option').allInnerTexts()).slice(1), ['Panne (gratuit)', 'Casse (130 €)', 'Perdue, ou volée sans plainte (200 €)', 'Volée, plainte reçue (150 €)']);
  await raison.selectOption('perte');
  await raison.selectOption('vol');
  await form.locator('.decl-photo img').waitFor({ state: 'visible' });
  assert.match(await form.innerText(), /Demande du .*Elle a été volée, j’ai porté plainte/);
  await form.scrollIntoViewIfNeeded();
  await capture(c, 'admin-2-remplacer.png');
  await form.getByLabel('Remplacé par', { exact: true }).selectOption(neuve.fiche);
  await form.getByRole('button', { name: 'Remplacer', exact: true }).click();
  await fenetre(c).waitFor();
  assert.match(await fenetre(c).innerText(), /Prélever 150 € pour la tablette volée \?/);
  await capture(c, 'admin-3-prelever.png');
  await c.page.waitForTimeout(600);
  await fenetre(c).getByRole('button', { name: 'Prélever 150 €' }).click();
  await g.attendreBase(async () => (await cmd.ref.get()).get('remplacement.nouvelle') === neuve.fiche, 'tablette remplacée', 30_000);
  await s.calme();
  const r = (await cmd.ref.get()).get('remplacement');
  assert.deepStrictEqual([r.raison, r.montant], ['vol', 15000]);
  assert.ok(s.boite.some((m) => m.a === 'julie.volee@exemple.fr' && /remplacée/.test(m.sujet) && /volée/.test(m.texte) && /150 €/.test(m.texte)));
});

test('admin, fin de contrat : « Matériel reçu » sans la tablette, 200 € ; volée avec plainte, 150 €', async () => {
  const client = await s.compte('Paul', 'paul.volee@exemple.fr');
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: client.email, nom: 'Paul Martin' });
  await a.preparerEtEnvoyer(id, tablette);
  s.avancer(2);
  await a.afficherCode(tablette);
  const fid = await a.installer(client, tablette);
  s.avancer(31);
  s.stripe.finirEssai(id);
  await s.calme();
  const { le } = await s.appeler('resilierAbonnement', { fid }, client);
  await s.calme();
  s.avancer((le - Date.now()) / s.JOUR + 0.1);
  s.stripe.arreterALaDate(id);
  await s.calme();

  const t = await ouvrirAdmin('admin-3', `#commande/${id}`);
  await t.page.locator('button:visible', { hasText: 'Matériel reçu' }).first().click();
  const zone = t.page.locator('.zone-remplacement:visible');
  await zone.waitFor();
  assert.ok(!await zone.locator('input[value=vol]').isVisible(), 'la question n\'est posée que si la tablette manque');
  for (const k of ['tablette', 'chargeur', 'cable']) await zone.locator(`input[value=${k}]`).check();
  assert.match(await zone.innerText(), /la tablette \(150 €\)[\s\S]*la carte SIM \(40 €\)/);
  await zone.scrollIntoViewIfNeeded();
  await capture(t, 'admin-4-retour-200.png');
  await zone.locator('input[value=vol]').check();
  await zone.getByText('Aucun dépôt de plainte').waitFor();
  assert.match(await zone.innerText(), /la tablette \(130 €\)[\s\S]*la carte SIM \(10 €\)/);
  await capture(t, 'admin-5-retour-150.png');
  await zone.getByRole('button', { name: 'Enregistrer le retour' }).click();
  await fenetre(t).waitFor();
  assert.match(await fenetre(t).innerText(), /Prélever 150 €/);
  await t.page.waitForTimeout(600);
  await fenetre(t).getByRole('button', { name: 'Prélever 150 €' }).click();
  await g.attendreBase(async () => ((await s.lire(`commandes/${id}`)).restitution || {}).montant === 15000, 'retour enregistré', 30_000);
  assert.strictEqual((await s.lire(`commandes/${id}`)).restitution.vol, true);
});
