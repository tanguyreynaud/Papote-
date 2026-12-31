// « Corriger l'adresse e-mail » d'une commande ouvre la famille à la nouvelle adresse (elle en devient la principale) : le
// droit « Stocks et envois » seul ne doit pas suffire (passe sécurité 31/12).
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');

brancher();
const appel = (nom, data, auth) => s.enFonction(nom, () => s.fonctions[nom].run({ data, auth, rawRequest: { headers: {} } }));

test('la personne des colis ne change pas l\'adresse d\'un client pour entrer dans sa famille', async () => {
  const { abonnement: id } = await a.commanderEtPayer({ email: 'rose@exemple.fr' });
  await s.calme();
  const colis = { uid: 'colis', email: 'colis@exemple.fr' };
  await s.appeler('adminPersonnes', { action: 'ajouter', prenom: 'Max', email: colis.email, espaces: ['stock'] }, a.TANGUY);
  const auth = (espaces) => ({ uid: colis.uid, token: { email: colis.email, email_verified: true, admin: true, espaces, responsable: false } });
  const essai = appel('gestionCommande', { commande: id, action: 'corrigerEmail', email: colis.email }, auth(['stock']));
  const r = await essai.then(() => 'passé', (e) => e.message);
  await s.calme();
  const c = await s.lire(`commandes/${id}`);
  const fam = c.fid ? await s.lire(`families/${c.fid}`) : null;
  assert.deepStrictEqual([c.email, fam && fam.proprietaireEmail], ['rose@exemple.fr', fam && 'rose@exemple.fr'], `appel : ${r}`);
  assert.match(r, /ne comprend pas/);
  await s.appeler('adminPersonnes', { action: 'modifier', prenom: 'Max', email: colis.email, espaces: ['exploitation'] }, a.TANGUY);
  assert.ok((await appel('gestionCommande', { commande: id, action: 'corrigerEmail', email: 'rose.vraie@exemple.fr' }, auth(['exploitation']))).ok, 'avec le droit Clients : permis');
});
