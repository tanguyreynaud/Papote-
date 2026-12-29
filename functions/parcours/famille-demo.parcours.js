// Famille de démonstration des examinateurs (outils/magasins/famille-demo.js), sur une vraie base : le code fixe connecte
// le bon compte, deux fois de suite (les examens se répètent), une vraie famille n'est pas touchée, tout s'efface.

const test = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const s = require('./simulation');
const { brancher } = require('./commun');
const demo = require('../../outils/magasins/famille-demo');
const connexion = require('../connexion');

brancher();
const EMAIL = 'examen@exemple.fr';
const existe = async (chemin) => (await s.db.doc(chemin).get()).exists;

test('famille de démonstration : code fixe réutilisable, contenu en place, puis tout s\'efface', async () => {
  const julie = await s.compte('Julie', 'julie@exemple.fr');
  await s.db.doc('families/VRAIE').set({ name: 'Mamie Jo', code: 'ABCD2345', createdBy: julie.uid });
  const outils = { db: s.db, auth: admin.auth() };
  assert.strictEqual(demo.empreinte(EMAIL, '482915'), connexion.empreinte(EMAIL, '482915'), 'même empreinte que le serveur');
  await assert.rejects(demo.poser({ ...outils, email: 'julie@exemple.fr', code: '482915' }), /déjà un compte/);
  await assert.rejects(demo.poser({ ...outils, email: EMAIL, code: '123456' }), /6 chiffres/);
  assert.strictEqual(await existe('reglages/compte-demo'), false);

  await demo.poser({ ...outils, email: EMAIL, code: '482915' });
  await demo.poser({ ...outils, email: EMAIL, code: '482915' }); // reposée à neuf : pas de doublon
  await s.calme();
  assert.strictEqual((await s.db.collection(`families/${demo.FID}/posts`).get()).size, 5);
  const poids = JSON.stringify((await s.db.doc(`families/${demo.FID}/posts/demo-photo-1`).get()).data()).length;
  assert.ok(poids < 900_000, `une photo tient dans un document (${poids})`);

  for (let i = 0; i < 2; i++) {
    const r = await s.fonctions.connexionParCode.run({ data: { email: EMAIL, code: '482915' }, rawRequest: { headers: {}, ip: '1.2.3.4' } });
    const jeton = r.jeton || r.token;
    assert.ok(jeton, 'connecté');
    assert.strictEqual(JSON.parse(Buffer.from(jeton.split('.')[1], 'base64url')).uid, demo.UID);
  }
  await assert.rejects(s.fonctions.connexionParCode.run({ data: { email: EMAIL, code: '482916' }, rawRequest: { headers: {}, ip: '1.2.3.4' } }));

  await demo.effacer(outils);
  await s.calme();
  assert.strictEqual(await existe('reglages/compte-demo'), false);
  assert.strictEqual(await existe(`families/${demo.FID}`), false);
  assert.strictEqual(await existe(`families/${demo.FID}/posts/demo-photo-1`), false);
  assert.ok(await existe('families/VRAIE'), 'une vraie famille n\'est pas touchée');
});
