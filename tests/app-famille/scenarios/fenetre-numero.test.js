// « Confirmez votre numéro » en petite fenêtre à l'ouverture (Tanguy, 23/12 : son frère n'avait pas vu la carte de
// l'accueil, il faisait ce qu'il voulait sans la regarder). Une phrase et un bouton, « Plus tard » la ferme et la carte
// reste sur l'accueil ; une fois par jour au plus ; « Recevoir le code » envoie le SMS puis ouvre la fenêtre du code.
// Le proche d'avant (numéro sans vérification) : la phrase reste vraie, Mamie peut déjà l'appeler.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const fenetre = (t) => t.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Confirmez votre numéro' });
const capture = (t, nom) => t.page.screenshot({ path: path.join(__dirname, '..', 'captures', 'fenetre-numero', `${nom}.png`) });

test('Numéro pas confirmé : la fenêtre à l\'ouverture, « Plus tard » une fois par jour, puis « Recevoir le code » et le code tapé', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie-fen@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie-fen@exemple.fr').id;
  // Un proche d'avant le 17/12 : son numéro est sur sa fiche, jamais confirmé par SMS.
  await s.db.doc(`families/${fid}/members/${uid}`).update({ telephoneVerifieLe: s.FieldValue.delete() });
  await s.db.doc(`telVerifies/${uid}`).delete();
  await julie.page.evaluate(() => localStorage.removeItem('papote.fenetreTel'));
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  const smsAvant = g.nbAppels('demanderCodeTelephone'); // celui de l'inscription

  // La fenêtre arrive seule, par-dessus l'accueil : un titre, une phrase, « Recevoir le code » et « Plus tard ».
  await fenetre(julie).waitFor({ timeout: 10_000 });
  const texte = await g.texteFenetre(julie);
  assert.match(texte, /Confirmez votre numéro/);
  assert.match(texte, /Pour que Mamie Emma puisse vous appeler\./);
  const boutons = await fenetre(julie).locator('button').allInnerTexts();
  assert.ok(boutons.some((b) => /Recevoir le code/.test(b)) && boutons.some((b) => /Plus tard/.test(b)), `boutons : ${boutons}`);
  await capture(julie, '1-fenetre');

  // « Plus tard » : la fenêtre se ferme, la carte reste sur l'accueil, aucun SMS.
  await g.repondre(julie, 'Plus tard');
  await fenetre(julie).waitFor({ state: 'detached' });
  await julie.page.locator('#tel-encart').waitFor({ state: 'visible' });
  assert.strictEqual(g.nbAppels('demanderCodeTelephone'), smsAvant, 'aucun SMS demandé');

  // Rouverte le même jour : pas de fenêtre, la carte est toujours là.
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(2500);
  assert.strictEqual(await g.fenetresOuvertes(julie), 0, 'une fois par jour au plus');
  await julie.page.locator('#tel-encart').waitFor({ state: 'visible' });

  // Le lendemain : la fenêtre revient ; « Recevoir le code » envoie le SMS et ouvre la fenêtre du code.
  await julie.page.evaluate(() => localStorage.setItem('papote.fenetreTel', 'hier'));
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await fenetre(julie).waitFor({ timeout: 10_000 });
  const smsDeja = new Set((await s.db.collection('smsSimules').get()).docs.map((d) => d.id));
  await g.repondre(julie, 'Recevoir le code');
  const code = julie.page.locator('.dialog-back:not(.closing) .dialog', { hasText: 'Tapez le code reçu par SMS' });
  await code.waitFor();
  const tel = (await g.lire(`families/${fid}/members/${uid}`)).telephone;
  await julie.page.fill('#fen-code', await g.codeEnvoye(tel, 0, smsDeja));
  await code.locator('button', { hasText: 'Valider' }).click();
  await code.waitFor({ state: 'detached' });
  await g.toast(julie, 'Numéro vérifié');
  await julie.page.locator('#tel-encart').waitFor({ state: 'hidden' });
  const fiche = await g.lire(`families/${fid}/members/${uid}`);
  assert.ok(fiche.telephoneVerifieLe, 'numéro confirmé');

  // Numéro confirmé : plus jamais de fenêtre.
  await julie.page.evaluate(() => localStorage.removeItem('papote.fenetreTel'));
  await julie.page.reload();
  await g.attendreVue(julie, 'view-home', 30_000);
  await julie.page.waitForTimeout(2500);
  assert.strictEqual(await g.fenetresOuvertes(julie), 0);
});

test('Ouvert par un lien (ici « Envoyer une photo ») : pas de fenêtre du numéro par-dessus', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie-fen2@exemple.fr', prenom: 'Julie' });
  const uid = (await g.liste(`families/${fid}/members`)).find((m) => m.email === 'julie-fen2@exemple.fr').id;
  await s.db.doc(`families/${fid}/members/${uid}`).update({ telephoneVerifieLe: s.FieldValue.delete() });
  await julie.page.evaluate(() => localStorage.removeItem('papote.fenetreTel'));
  await julie.page.goto(`${new URL(julie.page.url()).origin}/?envoyer=photo`);
  await julie.page.locator('#sheet-post').waitFor({ state: 'visible', timeout: 30_000 });
  await julie.page.waitForTimeout(2500);
  assert.strictEqual(await fenetre(julie).count(), 0, 'pas de fenêtre par-dessus la feuille d\'envoi');
});
