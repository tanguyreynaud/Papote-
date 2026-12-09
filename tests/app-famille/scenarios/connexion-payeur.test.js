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
  // La tablette n'est pas encore arrivée : « Écouter » ne peut rien faire sonner, il est grisé et l'appli dit pourquoi.
  await g.fermerAccueil(nadia).catch(() => {});
  if (process.env.PAPOTE_CAPTURE) await nadia.page.screenshot({ path: `${process.env.PAPOTE_CAPTURE}/accueil-payeur-2.png` });
  const etat = await nadia.page.evaluate(() => ({
    boutons: [...document.querySelectorAll('.setup-essai')].map((b) => b.disabled),
    lignes: [...document.querySelectorAll('.ecouter-plus-tard')].map((p) => [p.hidden, p.textContent]),
  }));
  assert.ok(etat.boutons.length >= 5 && etat.boutons.every(Boolean), 'tous les « Écouter » grisés');
  assert.deepStrictEqual(etat.lignes, [[false, 'Vous pourrez écouter dès que la tablette sera branchée.'], [false, 'Vous pourrez écouter dès que la tablette sera branchée.']]);
  // Le même bouton touché une deuxième fois (page Merci gardée ouverte), sur un autre téléphone : il ne connecte plus.
  const autre = await banc.telephone('Autre');
  await autre.page.goto(ici(merci.json.famille));
  await g.attendreVue(autre, 'view-login', 30_000);
  assert.strictEqual(await autre.page.inputValue('#login-email'), email, 'adresse de la commande déjà remplie');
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
  await paul.page.goto(g.adresseDuLienMail(codes[0]));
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
