// « Voir l'écran de la tablette » (Tanguy, 14/12, idée reprise de LiNote) : dans Dépanner, un responsable demande à la
// tablette une photo de ce qu'elle affiche, pour comprendre quand Mamie dit « ça marche pas ».
// - le bouton tourne pendant l'attente (15 s au plus), puis la photo s'ouvre dans une fenêtre avec l'heure ;
// - l'ordre (et donc la photo) est effacé dès qu'elle est montrée : rien n'est gardé ;
// - tablette en veille de nuit, ou qui n'a pas pu prendre la photo, ou muette : un mot calme et « Réessayer » ;
// - tablette pas joignable : le bouton n'est pas proposé.
// La tablette est simulée avec les droits du serveur. CAPTURES=dossier pour les images ; ECRAN_JPG=une vraie photo
// d'écran de tablette pour la maquette (sinon, une petite image faite ici).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

const capture = async (t, nom) => {
  if (!process.env.CAPTURES) return;
  await t.page.waitForTimeout(400);
  await t.page.screenshot({ path: path.join(process.env.CAPTURES, `${nom}.png`) });
};
const ficheTablette = async (fid) => (await g.liste(`families/${fid}/members`)).find((m) => m.role === 'tablette');
const ordres = async (fid) => (await g.liste(`families/${fid}/commands`)).filter((c) => c.type === 'ecran');
const ordre = (fid) => g.attendreBase(async () => (await ordres(fid)).find((c) => c.state === 'pending'), 'ordre ecran');
const voir = (t) => t.page.locator('#btn-ecran');

// Photo d'écran : une vraie (maquette) ou une petite image JPEG faite par le navigateur.
async function photoEcran(t) {
  if (process.env.ECRAN_JPG) return `data:image/jpeg;base64,${fs.readFileSync(process.env.ECRAN_JPG).toString('base64')}`;
  return t.page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 200;
    const x = c.getContext('2d');
    x.fillStyle = '#f6efe6'; x.fillRect(0, 0, 320, 200);
    x.fillStyle = '#4f46e5'; x.fillRect(20, 140, 120, 40);
    return c.toDataURL('image/jpeg', 0.6);
  });
}

async function ouvrirDepanner(t) {
  await g.ouvrirTuile(t, 'settings');
  await t.page.locator('#remote-card').waitFor({ state: 'visible' });
  await t.page.click('#remote-card summary');
  await t.page.locator('#remote-card [data-cmd="status"]').waitFor({ state: 'visible' });
}

test('Voir l\'écran : le bouton tourne, la photo s\'ouvre avec l\'heure, puis l\'ordre et la photo sont effacés', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now() });
  await ouvrirDepanner(julie);
  await voir(julie).waitFor({ state: 'visible' });
  assert.strictEqual(await voir(julie).innerText(), 'Voir l\'écran de la tablette');
  assert.match(await julie.page.locator('#remote-resume').innerText(), /voir l'écran/);
  await julie.page.locator('#remote-card .remote-buttons').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await capture(julie, 'apres-1-depanner');

  await voir(julie).click();
  await julie.page.locator('#btn-ecran[data-retour]').waitFor();
  await julie.page.locator('#remote-result', { hasText: 'On attend la photo de l\'écran' }).waitFor();
  await capture(julie, 'apres-2-attente');
  const o = await ordre(fid);
  assert.strictEqual(o.target, tab.id);
  const image = await photoEcran(julie);
  await s.db.doc(`families/${fid}/commands/${o.id}`).update({ state: 'done', result: 'ok', image, doneAt: s.FieldValue.serverTimestamp() });
  const fen = julie.page.locator('.dialog-ecran-tablette');
  await fen.locator('.dialog-title', { hasText: 'L\'écran de la tablette' }).waitFor();
  await fen.locator('img.dialog-ecran').waitFor();
  assert.ok(await fen.locator('img.dialog-ecran').evaluate((i) => i.complete && i.naturalWidth > 0), 'photo affichée');
  assert.match(await fen.innerText(), /Photo prise à \d+ h( \d\d)?\. Elle n'est gardée nulle part\./);
  await capture(julie, 'apres-3-photo');
  await g.attendreBase(async () => (await ordres(fid)).length === 0, 'ordre et photo effacés');
  await fen.locator('button', { hasText: 'OK' }).click();
  await fen.waitFor({ state: 'detached' });
  assert.ok(await julie.page.locator('#remote-result-box').isHidden(), 'aucun mot qui traîne');
  assert.strictEqual(await voir(julie).innerText(), 'Voir l\'écran de la tablette');
});

test('Voir l\'écran : veille de nuit, photo impossible, tablette muette : un mot calme et « Réessayer »', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const tab = await ficheTablette(fid);
  await s.db.doc(`families/${fid}/members/${tab.id}`).update({ lastOnline: s.Timestamp.now() });
  await ouvrirDepanner(julie);

  // 1. Veille de nuit : écran éteint.
  await voir(julie).click();
  let o = await ordre(fid);
  await s.db.doc(`families/${fid}/commands/${o.id}`).update({ state: 'failed', result: 'veille', doneAt: s.FieldValue.serverTimestamp() });
  await julie.page.locator('#remote-result.warn', { hasText: 'en veille pour la nuit' }).waitFor();
  assert.strictEqual(await voir(julie).innerText(), 'Réessayer');
  await capture(julie, 'apres-4-veille');

  // 2. « Réessayer » : la tablette n'a pas pu prendre la photo (autre écran devant).
  await voir(julie).click();
  o = await ordre(fid);
  await s.db.doc(`families/${fid}/commands/${o.id}`).update({ state: 'failed', result: 'pas-devant', doneAt: s.FieldValue.serverTimestamp() });
  await julie.page.locator('#remote-result.warn', { hasText: 'n\'a pas pu montrer son écran' }).waitFor();
  assert.strictEqual(await voir(julie).innerText(), 'Réessayer');

  // 3. Muette 15 s : la ligne du haut le dit, le bouton disparaît comme « Redémarrer » (rien à voir sans elle).
  await voir(julie).click();
  await julie.page.locator('#btn-ecran[data-retour]').waitFor();
  await julie.page.locator('#remote-tablet', { hasText: 'La tablette ne répond pas pour le moment.' }).waitFor({ timeout: 20_000 });
  assert.ok(await voir(julie).isHidden(), '« Voir l\'écran » retiré tant qu\'elle ne répond pas');
  await capture(julie, 'apres-5-muette');
});
