// Règles de la casse au retour (casse.js) et e-mails (mail.js). Le parcours complet : parcours/casse-rendue.parcours.js.
const test = require('node:test');
const assert = require('node:assert');
const k = require('./casse');
const mail = require('./mail');

const JOUR = 864e5;
const rendue = (extra = {}) => ({ email: 'paul@exemple.fr', restitution: { statut: 'rendue', manquants: [] }, ...extra });

test('montants : 130 € la tablette (quel que soit le nombre de cas), 10 € le chargeur, 140 € les deux', () => {
  assert.strictEqual(k.montantDe(['ecran']), 13000);
  assert.strictEqual(k.montantDe(['ecran', 'coque', 'liquide']), 13000);
  assert.strictEqual(k.montantDe(['chargeur']), 1000);
  assert.strictEqual(k.montantDe(['prise', 'chargeur']), 14000);
  assert.strictEqual(k.montantDe(['inconnu']), 0);
});

test('« Facturer la casse » refusé sans retour enregistré, pour un élément manquant, une offerte, sans e-mail', () => {
  assert.strictEqual(k.refusAnnonce(rendue(), ['ecran']), '');
  assert.match(k.refusAnnonce({ ...rendue(), restitution: { statut: 'attendue' } }, ['ecran']), /Matériel reçu/);
  assert.match(k.refusAnnonce(rendue({ offerte: true }), ['ecran']), /offerte/);
  assert.match(k.refusAnnonce(rendue({ restitution: { statut: 'rendue', manquants: ['tablette', 'sim'] } }), ['ecran']), /La tablette est notée manquante/);
  assert.strictEqual(k.refusAnnonce(rendue({ restitution: { statut: 'rendue', manquants: ['chargeur'] } }), ['ecran']), '');
  assert.match(k.refusAnnonce(rendue({ email: null }), ['ecran']), /e-mail/);
  assert.match(k.refusAnnonce(rendue(), []), /Cochez/);
  assert.match(k.refusAnnonce(rendue({ casse: { statut: 'annoncee' } }), ['ecran']), /déjà en cours/);
  assert.strictEqual(k.refusAnnonce(rendue({ casse: { statut: 'annulee' } }), ['ecran']), '');
  // E-mail en train de partir : bloqué 5 minutes, puis permis (serveur arrêté au milieu).
  const now = Date.now();
  assert.match(k.refusAnnonce(rendue({ casse: { statut: 'envoi', le: now - 1000 } }), ['ecran'], now), /un instant/);
  assert.strictEqual(k.refusAnnonce(rendue({ casse: { statut: 'envoi', le: now - 6 * 60e3 } }), ['ecran'], now), '');
});

test('prélèvement automatique : seulement annoncée, e-mail parti, 14 jours passés, pas contestée', () => {
  const now = Date.now();
  const c = { statut: 'annoncee', mailLe: now - 15 * JOUR, prelevementLe: now - JOUR };
  assert.strictEqual(k.DELAI_CONTESTATION_JOURS, 14);
  assert.ok(k.aPrelever(c, now));
  assert.ok(!k.aPrelever({ ...c, prelevementLe: now + JOUR }, now));
  assert.ok(!k.aPrelever({ ...c, contesteeLe: now - 2 * JOUR }, now));
  assert.ok(!k.aPrelever({ ...c, mailLe: null }, now), 'jamais sans e-mail confirmé');
  assert.ok(!k.aPrelever({ ...c, statut: 'contestee' }, now));
  assert.ok(!k.aPrelever({ ...c, tenteLe: now - 60e3 }, now), 'tentative en cours');
  assert.ok(k.aPrelever({ ...c, tenteLe: now - 2 * 3600e3 }, now), 'reprise après une heure');
});

test('actions de l\'admin et lignes « À faire »', () => {
  const now = Date.now();
  assert.deepStrictEqual(k.actionsPermises({ statut: 'annoncee' }, now), ['contestee', 'annuler']);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'contestee' }, now), ['prelever', 'annuler']);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'contestee', tenteLe: now }, now), []);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'prelevee', contesteeLe: now }, now), ['rembourser', 'garder']);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'annulee' }, now), []);
  const lignes = k.lignesAFaire([
    { id: 'a', nom: 'Paul', casse: { statut: 'contestee' } },
    { id: 'b', nom: 'Léa', casse: { statut: 'annoncee' } },
    { id: 'c', nom: 'Marc', casse: { statut: 'echec', erreur: 'carte expirée' } },
  ], now);
  assert.deepStrictEqual(lignes.map((l) => l.commande), ['a', 'c']);
  assert.match(lignes[0].texte, /Casse contestée par Paul/);
  // Le résumé pour l'admin ne donne jamais le jeton du lien de contestation.
  assert.ok(!JSON.stringify(k.resume({ statut: 'annoncee', jeton: 'secret123', cas: ['ecran'] })).includes('secret123'));
});

test('photos : 1 à 3 JPEG, 4 Mo au plus', () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(200)]).toString('base64');
  assert.ok(k.lirePhotos([jpeg]).octets);
  assert.match(k.lirePhotos([]).erreur, /au moins une photo/);
  assert.match(k.lirePhotos([jpeg, jpeg, jpeg, jpeg]).erreur, /3 photos/);
  assert.match(k.lirePhotos([Buffer.alloc(200).toString('base64')]).erreur, /pas pu être lue/);
});

test('libellé Stripe : compté et facturé comme le matériel non rendu', () => {
  assert.match(k.DESCRIPTION(['tablette']), /tablette rendue cassée, non rendu/);
  assert.match(k.DESCRIPTION(['chargeur']), /chargeur et câble rendus cassés/);
  assert.match(k.DESCRIPTION(['tablette', 'chargeur']), /non rendu/);
});

test('e-mail avant le prélèvement : photos affichées, date, montant, lien et réponse possible', () => {
  const m = mail.casseAnnoncee({
    nom: 'Paul', montant: 13000, elements: ['tablette'], cas: k.casEnTexte(['ecran']), date: Date.UTC(2027, 0, 4, 12),
    lien: mail.lienContesterCasse('sub_1', 'a'.repeat(32)), photos: 2,
  });
  assert.strictEqual(m.subject, 'Votre tablette Papote nous est revenue abîmée');
  assert.match(m.html, /cid:casse-1@papote/);
  assert.match(m.html, /cid:casse-2@papote/);
  assert.match(m.text, /130 € seront prélevés le 4 janvier 2027/);
  assert.match(m.text, /Je ne suis pas d'accord : https:\/\/mapapote\.fr\/casse\?c=sub_1&j=a{32}/);
  assert.match(m.text, /répondant à cet e-mail/);
  assert.match(m.text, /Écran fissuré/);
  assert.doesNotMatch(`${m.html}${m.text}`, /désinscri/i);
  assert.strictEqual(mail.casseAnnoncee({ nom: 'Paul', montant: 1000, elements: ['chargeur'], cas: [], date: Date.now(), lien: 'https://x', photos: 1 }).subject,
    'Le chargeur Papote nous est revenu abîmé');
});
