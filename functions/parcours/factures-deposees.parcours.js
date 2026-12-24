// Factures glissées dans l'admin (Tanguy, 24/12) : lues puis rangées comme celles des e-mails, avec le résultat pour la page.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

// Fausse IA : rend la lecture posée juste avant l'appel.
let lecture = {};
const demandes = []; // texte envoyé avec chaque document
const sdk = require.resolve('@anthropic-ai/sdk', { paths: [path.join(__dirname, '..')] });
require.cache[sdk] = {
  id: sdk, filename: sdk, loaded: true,
  exports: class FausseIA {
    constructor() {
      this.beta = { messages: { create: async (c) => { demandes.push(c.messages[0].content[1].text); return ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(lecture) }] }); } } };
    }
  },
};
const s = require('./simulation');
const { brancher } = require('./commun');
const { regles: g } = require('../gestion');
brancher();

const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };
const aujourdhui = () => new Date(Date.now()).toISOString().slice(0, 10);
const facture = (x) => ({ estUneFacture: true, confirmationCommande: false, fournisseur: 'Cdiscount', categorie: 'tablettes', libelle: 'Blackview Tab 60 Pro',
  numero: null, numeroCommande: null, date: aujourdhui(), totalTTC: 7.59, tva: null, devise: 'EUR', tablettes: { quantite: 1, modele: 'Blackview Tab 60 Pro', prixUnitaireTTC: 7.59, numerosSerie: [] },
  cartesSim: null, accessoires: null, ligneMobile: null, remarque: null, ...x });
const deposer = (l, plus = {}, qui = TANGUY) => {
  lecture = l;
  return s.appeler('gestionLireFacture', { ranger: true, type: 'application/pdf', nom: 'Facture.pdf', contenu: Buffer.from('%PDF-1.4').toString('base64'), ...plus }, qui);
};
const commande = (id, x = {}) => s.db.doc(`depenses/${id}`).set({ date: s.Timestamp.fromMillis(Date.now() - 2 * s.JOUR), categorie: 'tablettes', fournisseur: 'Cdiscount',
  libelle: '1 Blackview Tab 60 Pro', montant: 11759, numero: null, confirmation: true, source: 'e-mail de Cdiscount', ...x });
const combien = async (c) => (await s.db.collection(c).get()).size;

test('cinq commandes identiques : chaque facture rejoint la sienne par son numéro, rien n\'entre deux fois au stock', async () => {
  for (const n of [1, 2, 3, 4, 5]) await commande(`cd${n}`, { numero: `26112312${n}0A` });
  const [stock, depenses] = [await combien('stock'), await combien('depenses')];
  for (const n of [1, 2, 3, 4, 5]) {
    const r = await deposer(facture({ numero: `F-${n}`, numeroCommande: `26112312${n}0A` }));
    assert.deepStrictEqual([r.etat, r.id, r.montant, r.numero], ['rattachee', `cd${n}`, 759, `26112312${n}0A`]);
  }
  assert.deepStrictEqual([await combien('stock'), await combien('depenses')], [stock, depenses]);
  const d = await s.lire('depenses/cd3');
  assert.deepStrictEqual([d.confirmation, d.montant, d.numero, d.numeroCommande, d.pieces.length], [false, 759, 'F-3', '26112312' + '30A', 1]);
  const { lignes } = await s.appeler('gestionHistorique', { action: 'lire', type: 'depense', id: 'cd3' }, TANGUY);
  assert.deepStrictEqual([lignes[0].fonction, lignes[0].action, lignes[0].qui, !!lignes[0].creee], ['gestionLireFacture', 'rattacher', TANGUY.email, false]);

  // Même facture déposée une 2e fois : rien de plus, pas même une 2e pièce.
  const encore = await deposer(facture({ numero: 'F-3', numeroCommande: '26112312' + '30A' }));
  assert.deepStrictEqual([encore.etat, encore.id, encore.jointe], ['deja', 'cd3', false]);
  assert.strictEqual((await s.lire('depenses/cd3')).pieces.length, 1);
});

test('plusieurs commandes possibles : rien n\'est créé, la commande choisie reçoit la facture, une seule fois', async () => {
  await commande('ch1', { fournisseur: 'Boulanger' });
  await commande('ch2', { fournisseur: 'Boulanger' });
  const avant = await combien('depenses');
  const lu = facture({ fournisseur: 'Boulanger', numero: 'B-1', totalTTC: 117.59 });
  const r = await deposer(lu);
  assert.strictEqual(r.etat, 'choisir');
  assert.deepStrictEqual(r.choix.map((c) => c.id).sort(), ['ch1', 'ch2']);
  assert.strictEqual(await combien('depenses'), avant);
  const choisi = await deposer(lu, { depense: 'ch2' });
  assert.deepStrictEqual([choisi.etat, choisi.id, choisi.aVerifier], ['rattachee', 'ch2', false]);
  assert.strictEqual((await s.lire('depenses/ch1')).confirmation, true, 'l\'autre commande attend toujours');
  await assert.rejects(deposer({ ...lu, numero: 'B-2' }, { depense: 'ch2' }), /déjà sa facture/);
  await assert.rejects(deposer(lu, { depense: 'x/y' }), /Commande inconnue/);
});

test('nouvelle dépense, dépense saisie sans document, document sans rapport, montant illisible', async () => {
  const simple = facture({ fournisseur: 'OVH', categorie: 'hebergement', libelle: 'Nom de domaine', numero: 'OVH-9', totalTTC: 11.99, tablettes: null });
  const r = await deposer(simple);
  assert.deepStrictEqual([r.etat, r.montant, r.aVerifier], ['ajoutee', 1199, true]);
  const d = await s.lire(`depenses/${r.id}`);
  assert.deepStrictEqual([d.source, d.creePar, d.pieces.length], ['Déposée dans l\'admin', TANGUY.email, 1]);

  await commande('main', { fournisseur: 'Ikea', categorie: 'materiel', numero: 'IK-1', montant: 2000, confirmation: false });
  const j = await deposer(facture({ fournisseur: 'Ikea', categorie: 'materiel', numero: 'IK-1', totalTTC: 20, tablettes: null }));
  assert.deepStrictEqual([j.etat, j.id, j.jointe], ['deja', 'main', true], 'saisie à la main sans document : il la rejoint');

  const avant = await combien('depenses');
  assert.deepStrictEqual(await deposer(facture({ estUneFacture: false })), { etat: 'pasFacture' });
  await assert.rejects(deposer(facture({ fournisseur: 'Lidl', totalTTC: null, tablettes: null })), /Rien n'est enregistré : montant illisible/);
  await assert.rejects(deposer(simple, {}, { uid: 'julie', email: 'julie@exemple.fr' }), /administrateur/);
  assert.strictEqual(await combien('depenses'), avant);
});

test('commentaire : lu avec la facture, gardé sur la dépense, corrigeable', async () => {
  const simple = facture({ fournisseur: 'Castorama', categorie: 'materiel', libelle: 'Colle', numero: 'CA-1', totalTTC: 8, tablettes: null });
  const r = await deposer(simple, { commentaire: 'colle pour les supports' });
  assert.match(demandes.at(-1), /Commentaire de la personne qui l'envoie : « colle pour les supports »/);
  assert.strictEqual((await s.lire(`depenses/${r.id}`)).commentaire, 'colle pour les supports');
  await s.appeler('gestionDepense', { action: 'modifier', id: r.id, champs: { commentaire: 'colle et vis' } }, TANGUY);
  assert.strictEqual((await s.lire(`depenses/${r.id}`)).commentaire, 'colle et vis');
  await deposer({ ...simple, numero: 'CA-2', totalTTC: 9 });
  assert.ok(!/Commentaire/.test(demandes.at(-1)), 'sans commentaire : rien de plus');
});

test('texte d\'un e-mail : lu seulement s\'il vient d\'une personne de l\'admin', async () => {
  const auth = require('firebase-admin').auth();
  await auth.createUser({ uid: 'mail-admin', email: 'patron@exemple.fr' });
  await auth.setCustomUserClaims('mail-admin', { admin: true });
  await auth.createUser({ uid: 'mail-proche', email: 'proche@exemple.fr' });
  const de = (address) => g.mailDeLAdmin({ from: { value: [{ address }] } }, 'boite@exemple.fr');
  assert.deepStrictEqual([await de('Patron@exemple.fr'), await de('boite@exemple.fr'), await de('proche@exemple.fr'), await de('inconnu@exemple.fr'), await g.mailDeLAdmin({}, 'x')],
    [true, true, false, false, false]);
});
