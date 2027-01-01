// De la commande à la première connexion de celui qui a payé (Tanguy, 09/12).
// Page « Merci » : le bouton ouvre l'appli déjà connectée (billet à usage unique, functions/connexion.js), dans la
// famille de la commande, sans taper d'adresse ni attendre un e-mail. Le bouton des e-mails connecte directement.
// Tant que la tablette n'est pas arrivée, les boutons « Écouter » des réglages du son sont grisés, avec la raison.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');
const { acteurs } = banc;

banc.brancher();
const { s } = banc;

// Le lien fabriqué par le serveur mène à l'appli en ligne : ici, c'est celle du banc.
const ici = (lien) => { const u = new URL(lien); return `${banc.origine}/${u.search}`; };

test('page « Merci » : le bouton ouvre l\'appli déjà connectée, dans la famille de la commande ; « Écouter » grisé tant que la tablette n\'est pas là', async () => {
  const email = 'nadia@exemple.fr';
  const { session } = await acteurs.commanderEtPayer({ email, nom: 'Nadia Neuve' });
  const merci = await s.requete('codeCommande', { query: { session } });
  assert.match(merci.json.famille, /[?&]billet=/, 'le bouton de la page Merci porte un billet');
  const nadia = await banc.telephone('Nadia');
  await nadia.page.goto(ici(merci.json.famille));
  // Connectée sans rien taper : « Vos informations » (son prénom), puis sa famille, sans « Entrer dans ma famille ».
  await g.attendreVue(nadia, 'view-moi', 30_000);
  assert.strictEqual(await nadia.page.locator('#view-login').isVisible(), false, 'aucune page de connexion');
  assert.strictEqual(s.boite.filter((m) => m.a === email && /lien pour ouvrir/i.test(m.sujet)).length, 0, 'aucun e-mail de connexion demandé');
  assert.strictEqual(await nadia.page.inputValue('#moi-prenom'), 'Nadia', 'prénom du paiement déjà rempli');
  await g.remplirMoi(nadia, { prenom: 'Nadia' });
  await g.attendreVue(nadia, 'view-home', 30_000);
  assert.doesNotMatch(nadia.page.url(), /billet|code=/, 'le billet ne reste pas dans l\'adresse');
  const fid = await nadia.page.evaluate(() => localStorage.getItem('papote.fid'));
  const famille = await g.lire(`families/${fid}`);
  assert.ok(famille.installation.preparee, 'la famille de sa commande');
  const membres = await g.liste(`families/${fid}/members`);
  assert.strictEqual(membres.find((m) => m.email === email).id, famille.createdBy, 'celui qui a payé est responsable');
  if (process.env.PAPOTE_CAPTURE) await nadia.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/accueil-payeur-1.png` });
  // La tablette n'est pas encore arrivée : les « Écouter » des volumes ne peuvent rien faire sonner, ils sont grisés et
  // l'appli dit pourquoi. Ceux des sonneries jouent le son sur le téléphone (09/12) : ils restent actifs.
  await g.fermerAccueil(nadia).catch(() => {});
  if (process.env.PAPOTE_CAPTURE) await nadia.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/accueil-payeur-2.png` });
  await g.ouvrirTuile(nadia, 'settings');
  await nadia.page.click('#volume-card .setting-modify');
  await nadia.page.locator('.dialog-reglage').waitFor();
  const etat = await nadia.page.evaluate(() => ({
    boutons: [...document.querySelectorAll('.volume-essai')].map((b) => b.disabled),
    lignes: [...document.querySelectorAll('.ecouter-plus-tard')].map((p) => [p.hidden, p.textContent]),
  }));
  assert.ok(etat.boutons.length === 3 && etat.boutons.every(Boolean), 'les trois « Écouter » des volumes grisés');
  assert.deepStrictEqual(etat.lignes, [[false, 'Vous pourrez faire sonner la tablette dès qu\'elle sera branchée.']]);
  // Le même bouton touché une deuxième fois (page Merci gardée ouverte), sur un autre téléphone : il ne connecte plus.
  const autre = await banc.telephone('Autre');
  await autre.page.goto(ici(merci.json.famille));
  await g.attendreVue(autre, 'view-login', 30_000);
  assert.strictEqual(await autre.page.inputValue('#login-email'), email, 'adresse de la commande déjà remplie');
});

// Passe sécurité du 01/01 : payer ne prouve pas la boîte e-mail, et le lien reçu par e-mail seul la prouve (functions/
// connexion.js, boiteProuvee). L'appli doit donc donner au serveur le code de ce lien.
test('entrée par la page « Merci », puis lien de l\'e-mail sur un autre téléphone : boîte prouvée, même sans réseau au premier essai', async () => {
  const email = 'lise.lien@exemple.fr';
  const { session } = await acteurs.commanderEtPayer({ email, nom: 'Lise Lien', proche: 'Mamie Emma' });
  await s.calme();
  const lise = await banc.telephone('Lise');
  await lise.page.goto(ici((await s.requete('codeCommande', { query: { session } })).json.famille));
  await g.attendreVue(lise, 'view-moi', 30_000);
  const compte = () => banc.admin.auth().getUserByEmail(email);
  assert.strictEqual((await compte()).customClaims.billet, true);
  await g.remplirMoi(lise, { prenom: 'Lise' });
  await g.attendreVue(lise, 'view-home', 30_000);
  const autre = await banc.telephone('Lise, tablette');
  let coupe = true;
  await autre.page.route(/boiteProuvee/, (r) => (coupe ? r.abort() : r.fallback()));
  await g.toucherLeLien(autre.page, g.adresseDuLienMail((await g.codesEmail(email))[0]));
  await g.attendreVue(autre, 'view-home', 30_000);
  assert.strictEqual((await compte()).customClaims.billet, true, 'le serveur n\'a pas répondu');
  coupe = false;
  await autre.page.reload();
  await g.attendreVue(autre, 'view-home', 30_000);
  assert.ok(!(await compte()).customClaims.billet, 'boîte prouvée à l\'ouverture suivante');
  assert.strictEqual(await autre.page.evaluate(() => localStorage.getItem('papote.codeLien')), null);
});

test('e-mail « Commande confirmée » : son bouton connecte directement, sans page de connexion ni deuxième e-mail', async () => {
  const email = 'paul.payeur@exemple.fr';
  // Nom du proche donné sur le site (« Comment l'appelez-vous ? », 09/12) : l'appli ne le redemande pas.
  await acteurs.commanderEtPayer({ email, nom: 'Paul Payeur', proche: 'Mamie Emma' });
  await s.calme();
  const codes = await g.codesEmail(email);
  assert.ok(codes.length >= 1, 'le bouton de l\'e-mail est un lien de connexion');
  const avant = s.boite.filter((m) => m.a === email).length;
  const paul = await banc.telephone('Paul');
  await g.toucherLeLien(paul.page, g.adresseDuLienMail(codes[0]));
  await g.attendreVue(paul, 'view-moi', 30_000);
  await g.remplirMoi(paul, { prenom: 'Paul' });
  await g.attendreVue(paul, 'view-home', 30_000);
  const fid = await paul.page.evaluate(() => localStorage.getItem('papote.fid'));
  const famille = await g.lire(`families/${fid}`);
  assert.ok(famille.installation.preparee, 'la famille de sa commande');
  assert.strictEqual(famille.name, 'Mamie Emma');
  assert.strictEqual(await paul.page.locator('#nom-prepare').isVisible(), false, 'pas de « Comment appelez-vous la personne ? »');
  assert.match(await paul.page.locator('#family-title').innerText(), /Pour Mamie Emma/);
  assert.strictEqual(s.boite.filter((m) => m.a === email && /lien pour ouvrir/i.test(m.sujet)).length, 0, 'aucun e-mail de connexion');
  assert.ok(s.boite.filter((m) => m.a === email).length >= avant);
});

// 2e passe « états de transition » (09/12) : la carte de l'accueil suit le colis, et une commande annulée avant
// l'envoi ne laisse pas « La tablette est en route. À son arrivée, branchez-la » sous « L'abonnement est arrêté ».
test('commande annulée avant l\'envoi : plus de « tablette en route », le bandeau dit que la commande est annulée', async () => {
  const email = 'anne.annule@exemple.fr';
  await acteurs.commanderEtPayer({ email, nom: 'Anne Annule', proche: 'Papi Jean' });
  await s.calme();
  const anne = await banc.telephone('Anne');
  await g.toucherLeLien(anne.page, g.adresseDuLienMail((await g.codesEmail(email))[0]));
  await g.attendreVue(anne, 'view-moi', 30_000);
  await g.remplirMoi(anne, { prenom: 'Anne' });
  await g.attendreVue(anne, 'view-home', 30_000);
  await g.fermerAccueil(anne).catch(() => {});
  await anne.page.locator('#attente-tablette', { hasText: 'Nous préparons la tablette' }).waitFor();
  if (process.env.PAPOTE_CAPTURE) { await anne.page.waitForTimeout(1200); await anne.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/annulee-1-avant.png` }); }
  await g.ouvrirProfil(anne);
  await g.attendreVue(anne, 'view-profile');
  await anne.page.click('#btn-abo-page');
  await g.attendreVue(anne, 'view-abonnement');
  await anne.page.locator('#btn-retracter').waitFor({ state: 'visible' });
  await anne.page.click('#btn-retracter');
  await g.repondre(anne, 'Annuler ma commande');
  assert.match(await g.texteFenetre(anne), /Commande annulée/);
  await g.repondre(anne, 'OK');
  await s.calme();
  const fid = await anne.page.evaluate(() => localStorage.getItem('papote.fid'));
  assert.deepStrictEqual((await g.lire(`families/${fid}`)).colis, { etape: 'annulee' });
  await anne.page.goBack();
  await g.attendreVue(anne, 'view-profile');
  await g.retourAccueil(anne);
  await anne.page.locator('#abo-banner-text', { hasText: 'Votre commande est annulée : aucune tablette ne partira' }).waitFor();
  assert.strictEqual(await anne.page.locator('#attente-tablette').isVisible(), false, 'plus de « tablette en route »');
  assert.doesNotMatch(await anne.page.locator('#view-home').innerText(), /en route|branchez-la|ne reçoit plus/);
  if (process.env.PAPOTE_CAPTURE) { await anne.page.waitForTimeout(1200); await anne.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/annulee-2-apres.png` }); }
});
