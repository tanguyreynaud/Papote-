// Téléphone resté sur un réglage de base sans bucket (19/12, iPhone du frère de Tanguy : « storage/unauthorized » à
// chaque envoi, ses photos partaient vers l'ancien bucket américain, fermé). L'appli relit config/base et envoie
// vers le bon bucket.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Réglage gardé sans bucket : relu, les photos partent vers le bucket européen', async () => {
  const julie = await banc.telephone('Julie');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const p = julie.page;
  await p.evaluate(() => localStorage.setItem('papote.base', JSON.stringify({ database: 'europe', bucket: null })));
  await p.reload();
  await g.attendreVue(julie, 'view-home');
  assert.deepStrictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('papote.base'))), { database: 'europe', bucket: 'papote-famille-eu' }, 'bucket retrouvé et gardé');
  await g.ouvrirTuile(julie, 'photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'A' }), await g.photo({ texte: 'B', nom: 'b.jpg' })]);
  await p.locator('#previews img').nth(1).waitFor({ timeout: 20_000 });
  await p.waitForFunction(() => !document.querySelector('#previews .preview-attente'));
  await p.fill('#post-text', 'Bon bucket');
  await p.click('#btn-send');
  const post = await g.attendreBase(async () => {
    const l = (await g.liste(`families/${fid}/posts`)).filter((x) => x.text === 'Bon bucket');
    return l.length && l[0];
  }, 'envoi parti', 30_000);
  assert.match(post.imageUrl || '', /papote-famille-eu/, `photo dans le bucket européen (${post.imageUrl})`);
  assert.strictEqual((post.photos || []).length, 2, 'un seul envoi, les deux photos');
});
