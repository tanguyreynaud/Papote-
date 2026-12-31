// Les droits des personnes ajoutées à l'admin, sur une vraie base : retrait immédiat, argent et comptabilité à part.

const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { brancher } = require('./commun');
const { abonnee } = require('./impaye-commun');

brancher();

const badge = (qui, espaces, responsable = false) => ({ uid: qui.uid, token: { email: qui.email, email_verified: true, admin: true, espaces, responsable } });
const appel = (nom, data, auth) => s.enFonction(nom, () => s.fonctions[nom].run({ data, auth, rawRequest: { headers: {} } }));
const REFUS = /ne comprend pas/;

test('responsable retiré : son ancien badge, encore valable une heure, n\'ajoute ni ne change plus rien', async () => {
  const lea = { uid: 'lea', email: 'lea.admin@exemple.fr' };
  const auth = badge(lea, ['exploitation', 'stock', 'compta'], true);
  await s.appeler('adminPersonnes', { action: 'ajouter', prenom: 'Léa', email: lea.email, responsable: true }, a.TANGUY);
  assert.strictEqual((await appel('adminPersonnes', { action: 'lister' }, auth)).personnes.length, 1);
  const { commande: id } = await s.appeler('gestionCommandeOfferte', { nom: 'Rose', email: 'rose.droits@exemple.fr' }, a.TANGUY).catch(() => ({}));
  await s.appeler('adminPersonnes', { action: 'retirer', email: lea.email }, a.TANGUY);
  await assert.rejects(appel('adminPersonnes', { action: 'ajouter', prenom: 'Léa', email: lea.email, responsable: true }, auth), REFUS);
  await assert.rejects(appel('gestionCommande', { commande: id || 'x', action: 'relance', moyen: 'appel' }, auth), REFUS);
  assert.strictEqual((await s.db.collection('adminPersonnes').get()).size, 0);
});

test('droit « Stocks et envois » seul : ni remboursement, ni paiement contesté, ni banque, ni livres comptables', async () => {
  const f = await abonnee('Rose');
  s.avancer(30);
  s.stripe.prelevementMensuel(f.id);
  await s.calme();
  const colis = { uid: 'colis', email: 'colis@exemple.fr' };
  await s.appeler('adminPersonnes', { action: 'ajouter', prenom: 'Max', email: colis.email, espaces: ['stock'] }, a.TANGUY);
  const auth = badge(colis, ['stock']);
  for (const action of ['rembourserMois', 'rembourserPanne', 'panneNon', 'contestationReglee']) {
    await assert.rejects(appel('gestionCommande', { commande: f.id, action }, auth), REFUS, action);
  }
  assert.ok((await appel('gestionCommande', { commande: f.id, action: 'relance', moyen: 'appel' }, auth)).ok, 'le reste marche');
  await assert.rejects(appel('gestionPiece', { action: 'lire', chemin: 'gestion/archives/2026-11/livre.csv' }, auth), REFUS);
  await assert.rejects(appel('gestionPiece', { action: 'lire', chemin: 'gestion/stock/x/facture.pdf' }, auth), /exists is not a function/, 'passe le contrôle des droits (Storage imité sans « exists »)');
  await s.db.doc('gestion/archives').set({ mois: { '2026-11': { fichiers: [] } } });
  const siennes = await appel('gestionDonnees', {}, auth);
  assert.strictEqual(siennes.banque, null);
  assert.strictEqual(siennes.archives, null);
  const toutes = await s.appeler('gestionDonnees', {}, a.TANGUY);
  assert.ok(toutes.banque && toutes.archives);
  assert.ok((await s.appeler('gestionCommande', { commande: f.id, action: 'rembourserMois' }, a.TANGUY)).montant > 0);
});
