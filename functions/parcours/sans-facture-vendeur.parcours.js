// Vendeur qui ne fait pas de facture (Temu, Tanguy 29/12) : la confirmation de commande sert de justificatif.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const { brancher } = require('./commun');
brancher();

const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };
const achat = (id, x = {}) => s.db.doc(`depenses/${id}`).set({ date: s.Timestamp.fromMillis(Date.now() - 10 * s.JOUR), categorie: 'materiel', fournisseur: 'Temu',
  libelle: '5 câbles USB Type-C', montant: 430, numero: 'PO-069', confirmation: true, source: 'e-mail de Temu', ...x });

test('sans document : refusé, l\'achat attend toujours sa facture', async () => {
  await achat('t1', { pieces: [] });
  await assert.rejects(s.appeler('gestionDepense', { action: 'sansFactureVendeur', id: 't1' }, TANGUY), /confirmation de commande/);
  assert.strictEqual((await s.db.doc('depenses/t1').get()).get('confirmation'), true);
});

test('confirmation jointe : sort de « À faire », reste « sans facture du vendeur », la vraie facture peut encore revenir', async () => {
  await achat('t2', { pieces: [{ nom: 'confirmation-commande.txt', chemin: 'gestion/depenses/t2/confirmation-commande.txt' }] });
  await s.appeler('gestionDepense', { action: 'sansFactureVendeur', id: 't2' }, TANGUY);
  let d = (await s.db.doc('depenses/t2').get()).data();
  assert.strictEqual(d.confirmation, false);
  assert.strictEqual(d.sansFactureVendeur, true);
  await s.appeler('gestionDepense', { action: 'attendreFacture', id: 't2' }, TANGUY);
  d = (await s.db.doc('depenses/t2').get()).data();
  assert.strictEqual(d.confirmation, true);
  assert.strictEqual(d.sansFactureVendeur, undefined);
});

test('« Ce n\'est pas la facture » : plus « à vérifier », et la dépense née de ce seul document peut être supprimée', async () => {
  await s.db.doc('depenses/k1').set({ date: s.Timestamp.fromMillis(Date.now()), categorie: 'sim', fournisseur: 'Bouygues Telecom Pro (Keyyo)', libelle: 'Forfait mobile 5 Go',
    montant: 1200, aVerifier: true, confirmation: false, source: 'e-mail de keyyo', pieces: [{ nom: 'devis.pdf', chemin: 'gestion/depenses/k1/devis.pdf' }] });
  const r = await s.appeler('gestionDepense', { action: 'attendreFacture', id: 'k1' }, TANGUY);
  assert.strictEqual(r.seulDocument, true);
  const d = (await s.db.doc('depenses/k1').get()).data();
  assert.strictEqual(d.aVerifier, false);
  assert.strictEqual(d.confirmation, true);
  await achat('t3', { pieces: [] });
  assert.strictEqual((await s.appeler('gestionDepense', { action: 'attendreFacture', id: 't3' }, TANGUY)).seulDocument, true);
});
