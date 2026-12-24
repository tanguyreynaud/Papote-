// « Matériel reçu » rouvert après un refus de la banque (24/12) : ce qui était noté manquant est déjà coché, valider
// sans rien toucher garde la somme due, et décocher (« retrouvé ») l'efface après une fenêtre qui le dit.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s, acteurs: a } = banc;
const GSTATIC = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CAPTURES = process.env.PAPOTE_CAPTURES || '';

banc.brancher();
test.after(() => g.fermerTablettes());

async function ouvrirAdmin(nom, hash) {
  await banc.admin.auth().createUser({ uid: a.TANGUY.uid, email: a.TANGUY.email, emailVerified: true, displayName: 'Tanguy' }).catch(() => {});
  const jeton = await banc.admin.auth().createCustomToken(a.TANGUY.uid, { admin: true });
  const t = await banc.telephone(nom, { largeur: 390, hauteur: 844 });
  await t.context.route('**/version.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await t.page.clock.install({ time: new Date(Date.now()) });
  await t.page.goto(`${banc.origine}/admin.html${hash}`);
  await t.page.evaluate(async ({ jeton: j, G }) => {
    const { getApp } = await import(`${G}firebase-app.js`);
    const { getAuth, signInWithCustomToken } = await import(`${G}firebase-auth.js`);
    await signInWithCustomToken(getAuth(getApp('admin')), j);
  }, { jeton, G: GSTATIC });
  await t.page.locator('#dashboard').waitFor({ state: 'visible' });
  return t;
}
const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog');
const capture = async (t, nom) => { if (CAPTURES) { await t.page.waitForTimeout(700); await t.page.screenshot({ path: path.join(CAPTURES, nom) }); } };

/** Fin de contrat, colis revenu sans ces éléments, prélèvement refusé par la banque. */
async function resteDu(prenom, manquants) {
  const client = await s.compte(prenom, `${prenom.toLowerCase()}.retouche@exemple.fr`);
  const tablette = await a.tablettePreparee();
  const { abonnement: id } = await a.commanderEtPayer({ email: client.email, nom: `${prenom} Martin` });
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
  s.stripe.carteExpiree(id);
  await s.appeler('tabletteRendue', { commande: id, manquants }, a.TANGUY);
  await s.appeler('gestionStock', { action: 'modifier', id: tablette.fiche, champs: { etat: 'revenue' } }, a.TANGUY);
  await s.calme();
  assert.strictEqual((await s.lire(`commandes/${id}`)).restitution.statut, 'echec');
  return id;
}

const cochees = (t) => t.page.locator('.zone-remplacement:visible input:checked').evaluateAll((l) => l.map((i) => i.value));

/** Rouvre « Matériel reçu » depuis la carte « Matériel manquant pas payé ». */
async function rouvrir(t) {
  await t.page.locator('.carte-a-faire').getByRole('button', { name: 'Matériel reçu' }).click();
  await t.page.locator('.zone-remplacement:visible').waitFor();
}
/** « Enregistrer le retour » : le texte de la fenêtre, puis son bouton principal. */
async function enregistrer(t, nom) {
  await t.page.locator('.zone-remplacement:visible').getByRole('button', { name: 'Enregistrer le retour' }).click();
  await fenetre(t).waitFor();
  const texte = await fenetre(t).innerText();
  await capture(t, nom);
  await t.page.waitForTimeout(600); // la fenêtre ignore un toucher trop proche de celui qui l'a ouverte
  await fenetre(t).locator('button.primary, button.danger').last().click();
  await fenetre(t).waitFor({ state: 'detached' });
  await t.page.waitForTimeout(1500);
  await s.calme();
  return texte;
}

test('admin : « Matériel reçu » rouvert après un refus garde coché ce qui manque, valider sans rien toucher garde la somme due', async () => {
  const id = await resteDu('Paul', ['chargeur']);
  const t = await ouvrirAdmin('tel-1', `#commande/${id}`);
  await rouvrir(t);
  assert.deepStrictEqual(await cochees(t), ['chargeur']);
  await capture(t, 'materiel-recu-rouvert.png');
  banc.tolerer(t, /./); // le prélèvement est encore refusé
  assert.match(await enregistrer(t, 'materiel-recu-prelever.png'), /Prélever 5 €/);
  const { restitution } = await s.lire(`commandes/${id}`);
  assert.deepStrictEqual([restitution.statut, restitution.montant, restitution.manquants], ['echec', 500, ['chargeur']]);
});

test('admin : décocher un élément le note retrouvé, la fenêtre dit ce qui n\'est plus demandé', async () => {
  const id = await resteDu('Luc', ['chargeur', 'cable']);
  s.stripe.carteChangee(id);
  const t = await ouvrirAdmin('tel-2', `#commande/${id}`);
  await rouvrir(t);
  assert.deepStrictEqual(await cochees(t), ['chargeur', 'cable']);
  await t.page.locator('.zone-remplacement:visible input[value=chargeur]').uncheck();
  const texte = await enregistrer(t, 'materiel-recu-un-retrouve.png');
  assert.match(texte, /Prélever 5 €/);
  assert.match(texte, /Retrouvé : chargeur, plus demandé au client/);
  const { restitution } = await s.lire(`commandes/${id}`);
  assert.deepStrictEqual([restitution.statut, restitution.montant, restitution.manquants], ['rendue', 500, ['cable']]);
});

test('admin : tout décoché, tout est retrouvé, plus rien n\'est dû', async () => {
  const id = await resteDu('Jean', ['chargeur']);
  const t = await ouvrirAdmin('tel-3', `#commande/${id}`);
  await rouvrir(t);
  await t.page.locator('.zone-remplacement:visible input[value=chargeur]').uncheck();
  const texte = await enregistrer(t, 'materiel-recu-tout-retrouve.png');
  assert.match(texte, /Tout est retrouvé/);
  assert.match(texte, /Les 5 € qui restaient dus ne seront plus demandés/);
  const { restitution } = await s.lire(`commandes/${id}`);
  assert.deepStrictEqual([restitution.statut, restitution.montant], ['rendue', undefined]);
});
