'use strict';

const test = require('node:test');
const assert = require('node:assert');
const b = require('./banque');

const J = 864e5;
const le = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12);

test('relevé Shine (point-virgule, virgule décimale, guillemets, BOM)', () => {
  const csv = '\ufeffDate de l\'opération;Libellé;Montant;Devise\r\n'
    + '05/02/2027;"PRLV SEPA OVH SAS; hébergement";-14,39;EUR\r\n'
    + '06/02/2027;VIR STRIPE PAYMENTS;1 020,00;EUR\r\n'
    + '07/02/2027;CB AMAZON;-0,00;EUR\r\n';
  const l = b.lireReleve(csv);
  assert.deepStrictEqual(l, [
    { date: le('2027-02-05'), libelle: 'PRLV SEPA OVH SAS; hébergement', montant: -1439 },
    { date: le('2027-02-06'), libelle: 'VIR STRIPE PAYMENTS', montant: 102000 },
  ]);
});

test('colonnes Débit / Crédit, dates ISO, virgule', () => {
  const l = b.lireReleve('Date,Description,Debit,Credit\n2027-02-05,Sendcloud,45.20,\n2027-02-06,Stripe,,10.00\n');
  assert.deepStrictEqual(l.map((x) => x.montant), [-4520, 1000]);
});

test('fichier qui n\'est pas un relevé : erreur claire', () => {
  assert.throws(() => b.lireReleve('nom;prenom\nA;B\n'), /colonnes Date et Montant/);
});

test('identifiants stables, deux opérations identiques restent deux', () => {
  const l = [{ date: le('2027-02-05'), libelle: 'CB', montant: -100 }, { date: le('2027-02-05'), libelle: 'CB', montant: -100 }];
  const a = b.identifiants(l);
  assert.notStrictEqual(a[0].id, a[1].id);
  assert.deepStrictEqual(b.identifiants(l).map((x) => x.id), a.map((x) => x.id));
});

test('rapprochement : montant exact à 10 jours près, une dépense pour un seul débit, vendeur en dollars', () => {
  const maintenant = le('2027-03-01');
  const ops = [
    { id: '1', date: le('2027-02-05'), libelle: 'PRLV OVH SAS', montant: -1439 },
    { id: '2', date: le('2027-02-06'), libelle: 'PRLV OVH SAS', montant: -1439 },
    { id: '3', date: le('2027-02-10'), libelle: 'CB ANTHROPIC', montant: -552 },
    { id: '4', date: le('2027-02-10'), libelle: 'VIR STRIPE', montant: 5000 },
    { id: '5', date: le('2027-02-10'), libelle: 'VIR TANGUY', montant: -9000, ignoree: true },
    { id: '6', date: le('2027-02-27'), libelle: 'CB CDISCOUNT', montant: -23998 },
    { id: '7', date: le('2027-01-01'), libelle: 'CB SOSH', montant: -1999 },
  ];
  const deps = [
    { id: 'a', date: le('2027-02-01'), montant: 1439, fournisseur: 'OVH' },
    { id: 'b', date: le('2027-02-09'), montant: 536, fournisseur: 'Anthropic' },
    { id: 'c', date: le('2027-01-20'), montant: 1999, fournisseur: 'Sosh' },
  ];
  assert.deepStrictEqual(b.sansFacture(ops, deps, maintenant).map((o) => o.id), ['7', '2']);
});

test('montants et dates des relevés réels : « EUR » collé, mille, type Débit, mois/jour, lignes illisibles comptées', () => {
  const r = b.lireReleveDetail('Date;Libellé;Montant;Type\n05/02/2027;OVH;-14,39 EUR;\n06/02/2027;Matériel;1.234;Débit\n12/25/2026;Netflix;19,99;Débit\n07/02/2027;Stripe;50,00;Crédit\npas une date;X;-3,00;\n08/02/2027;Zéro;0,00;\n');
  assert.deepStrictEqual(r.operations.map((o) => [new Date(o.date).toISOString().slice(0, 10), o.montant]),
    [['2027-02-05', -1439], ['2027-02-06', -123400], ['2026-12-25', -1999], ['2027-02-07', 5000]]);
  assert.strictEqual(r.illisibles, 1);
});

test('rapprochement : même montant chez un autre vendeur 2 semaines avant ne cache pas le débit ; « Free » ne prend pas « FREENOW »', () => {
  const maintenant = le('2027-03-01');
  const ops = [
    { id: 'n', date: le('2027-02-10'), libelle: 'PRLV NETFLIX', montant: -1999 },
    { id: 'f', date: le('2027-02-10'), libelle: 'CB FREENOW', montant: -2050 },
    { id: 'a', date: le('2027-02-10'), libelle: 'CB AMZN MKTP', montant: -4520 },
  ];
  const deps = [
    { id: 's', date: le('2027-02-01'), montant: 1999, fournisseur: 'Sosh' },
    { id: 'fr', date: le('2027-02-09'), montant: 2100, fournisseur: 'Free' },
    { id: 'am', date: le('2027-02-09'), montant: 4520, fournisseur: 'Amazon' },
  ];
  assert.deepStrictEqual(b.sansFacture(ops, deps, maintenant).map((o) => o.id), ['n', 'f']);
});

test('sens des montants : signé = garde son signe ; sans signe dans tout le fichier = colonne Type, sinon illisible', () => {
  const signe = b.lireReleveDetail('Date;Libellé;Montant;Type\n05/02/2027;Banque;-300,00;Remboursement de crédit\n06/02/2027;Remboursement CB;12,00;Paiement carte\n');
  assert.deepStrictEqual(signe.operations.map((o) => o.montant), [-30000, 1200]);
  const sansSigne = b.lireReleveDetail('Date;Libellé;Montant;Type\n05/02/2027;OVH;14,39;Débit\n06/02/2027;Stripe;50,00;Crédit\n07/02/2027;Mystère;9,99;Autre\n');
  assert.deepStrictEqual(sansSigne.operations.map((o) => o.montant), [-1439, 5000]);
  assert.strictEqual(sansSigne.illisibles, 1);
  assert.throws(() => b.lireReleveDetail('Date;Libellé;Montant\n05/02/2027;OVH;14,39\n'), /quels montants sont des sorties/);
});
