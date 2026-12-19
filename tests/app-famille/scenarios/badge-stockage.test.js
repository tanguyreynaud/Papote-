// Badge « stockage » (19/12) : les règles de Storage ne savent pas lire la base « europe ». Elles lisent maintenant
// dans le jeton les familles posées par le serveur (functions/badge-stockage.js). Avant, tout proche (pas admin)
// était refusé (storage/unauthorized) et ses photos partaient par la base, une par envoi (frère de Tanguy, Rodolphe,
// Isabelle, Marie Jo : aucun imageUrl).
// Ici : un proche qui n'est pas responsable envoie 2 photos (un seul envoi, dans Storage) ; l'envoi supprimé, le
// serveur efface ses fichiers ; le proche retiré de la famille perd son badge et ne dépose plus rien.

const test = require('node:test');
const assert = require('node:assert');
const banc = require('../banc');
const g = require('../gestes');

banc.brancher();

test('Proche simple : ses photos partent ensemble dans Storage (badge), fichiers effacés avec l\'envoi, badge retiré à son départ', async (t) => {
  const julie = await banc.telephone('Julie');
  const marc = await banc.telephone('Marc');
  const { fid } = await g.familleInstallee(julie, { email: 'julie@exemple.fr', prenom: 'Julie' });
  const uid = await g.rejoindre(julie, fid, marc, { email: 'marc@exemple.fr', prenom: 'Marc' });
  const p = marc.page;

  await g.ouvrirTuile(marc, 'photos');
  await p.click('.fab[data-add="photo"]');
  await p.locator('#sheet-post').waitFor({ state: 'visible' });
  await p.setInputFiles('#in-photo-gallery', [await g.photo({ texte: 'A' }), await g.photo({ texte: 'B', nom: 'b.jpg' })]);
  await p.locator('#previews img').nth(1).waitFor({ timeout: 20_000 });
  await p.waitForFunction(() => !document.querySelector('#previews .preview-attente'));
  await p.fill('#post-text', 'Avec le badge');
  await p.click('#btn-send');
  const post = await g.attendreBase(async () => {
    const l = (await g.liste(`families/${fid}/posts`)).filter((x) => x.authorUid === uid);
    return l.length && l;
  }, 'envoi de Marc parti', 40_000);
  assert.strictEqual(post.length, 1, `un seul envoi (${post.length})`);
  assert.match(post[0].imageUrl || '', /papote-famille-eu/, `photo dans Storage, pas par la base (${post[0].imageUrl})`);
  assert.strictEqual((post[0].photos || []).length, 2, 'les deux photos dans le même envoi');
  assert.ok(!post[0].hasMedia, 'pas de chemin de secours');

  const claims = (await banc.admin.auth().getUser(uid)).customClaims || {};
  assert.deepStrictEqual(claims.stk && claims.stk.m, [fid], 'badge « membre » posé par le serveur');
  assert.deepStrictEqual(claims.stk.r, [], 'Marc n\'est pas responsable');

  // Envoi supprimé : le serveur efface lui-même ses fichiers (quelle que soit la règle).
  banc.s.fichiersEffaces.length = 0;
  await banc.s.db.doc(`families/${fid}/posts/${post[0].id}`).delete();
  await banc.s.calme();
  const attendus = [...new Set(post[0].photos.map((x) => x.storagePath))].sort();
  assert.deepStrictEqual(banc.s.fichiersEffaces.filter((c) => c.startsWith(`families/${fid}/media/`)).sort(), attendus, 'fichiers de l\'envoi effacés par le serveur');

  // Retiré de la famille : le badge part ; avec un jeton renouvelé, plus aucun dépôt.
  await banc.s.db.doc(`families/${fid}/members/${uid}`).delete();
  await banc.s.calme();
  assert.ok(!((await banc.admin.auth().getUser(uid)).customClaims || {}).stk, 'badge retiré');
  const refus = await p.evaluate(async (f) => {
    const { getStorage, ref, uploadBytes } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-storage.js');
    const { getApp } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js');
    const { getAuth } = await import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js');
    await getAuth(getApp()).currentUser.getIdToken(true);
    try {
      await uploadBytes(ref(getStorage(getApp(), 'gs://papote-famille-eu'), `families/${f}/media/essai.jpg`), new Blob(['x'], { type: 'image/jpeg' }));
      return 'accepté';
    } catch (e) {
      return e.code;
    }
  }, fid);
  assert.strictEqual(refus, 'storage/unauthorized', 'plus de dépôt pour un proche retiré');
  banc.tolerer(marc, /storage\/unauthorized|permission|Missing or insufficient|status of 403.*essai\.jpg/i);
});
