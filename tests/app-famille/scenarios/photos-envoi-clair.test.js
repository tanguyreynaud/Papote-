// Page Photos et « Envoyer une photo », passe du 31/12 : pendant l'envoi, rien qui ne réponde pas ; fenêtre refermée,
// on dit que l'envoi continue ; photo illisible dite une seule fois, sans nom de fichier ; vieille photo avec son année.
const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

const { s } = banc;

banc.brancher();

test('pendant l\'envoi, à la fermeture, photo illisible, vieille photo', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;

  await g.ouvrirTuile(julie, 'photos');
  await p.click('.fab[data-add="photo"]');
  // Deux fichiers illisibles et une vraie photo : une seule fenêtre, la vraie photo reste.
  const faux = (name) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from('pas une image') });
  const vraie = await g.photo({ texte: 'Vraie', nom: 'vraie.jpg' });
  await p.setInputFiles('#in-photo-gallery', [faux('IMG_20261224_183045.jpg'), faux('IMG_20261224_183046.jpg'), vraie]);
  const mot = await g.texteFenetre(julie);
  assert.match(mot, /2 photos ne s'ouvrent pas/);
  assert.match(mot, /Les autres sont gardées/);
  assert.ok(!/IMG_/.test(mot), mot);
  banc.tolerer(julie, /console\.error : Event/); // les deux fichiers illisibles
  await g.repondre(julie, 'OK');
  assert.strictEqual(await p.locator('#previews .preview').count(), 1);
  assert.strictEqual(await p.locator('.dialog-back:not(.closing)').count(), 0, 'une seule fenêtre');

  // Envoi retenu : la croix de la photo et « Annuler » ne sont plus proposés, la fenêtre ne bouge pas.
  let lacher;
  const retenu = new Promise((ok) => { lacher = ok; });
  const storage = /firebasestorage\.googleapis\.com|\/v0\/b\//;
  await p.route(storage, async (r) => { await retenu; await r.fallback(); });
  const haut = () => p.locator('#btn-send').evaluate((e) => Math.round(e.getBoundingClientRect().top));
  await p.waitForTimeout(400);
  const avant = await haut();
  await p.click('#btn-send');
  await p.locator('#form-post.busy').waitFor();
  assert.ok(await p.locator('#previews .preview button').isHidden(), 'croix de la photo');
  assert.ok(await p.locator('#post-retirer').isHidden(), '« Annuler »');
  assert.ok(Math.abs(await haut() - avant) <= 1, `« Envoyer » a bougé : ${avant} puis ${await haut()}`);
  await p.click('#post-close');
  await g.toast(julie, 'L\'envoi continue');
  lacher();
  await g.attendreBase(async () => (await g.liste(`families/${fid}/posts`)).find((x) => x.type === 'photo'), 'photo partie, fenêtre fermée');
  await p.unroute(storage);

  // Une photo de l'an dernier (ou d'avant) dit son année.
  const il = new Date(Date.now() - 500 * 86400000);
  await s.db.doc(`families/${fid}/posts/vieille`).set({ type: 'photo', text: '', authorUid: 'x', authorName: 'Anne', createdAt: s.Timestamp.fromDate(il), seenAt: null, hearts: 0, image: null, hasMedia: true, thumb: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' });
  await p.locator('[data-post="vieille"] .shot-quand', { hasText: String(il.getFullYear()) }).waitFor();
});
