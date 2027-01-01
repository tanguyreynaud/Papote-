// Règles de la casse au retour (casse.js) et e-mails (mail.js). Le parcours complet : parcours/casse-rendue.parcours.js.
const test = require('node:test');
const assert = require('node:assert');
const k = require('./casse');
const mail = require('./mail');

const JOUR = 864e5;
const rendue = (extra = {}) => ({ email: 'paul@exemple.fr', restitution: { statut: 'rendue', manquants: [] }, ...extra });

test('montants : 130 € la tablette (quel que soit le nombre de cas), 5 € le chargeur, 5 € le câble, 140 € le tout', () => {
  assert.strictEqual(k.montantDe(['ecran']), 13000);
  assert.strictEqual(k.montantDe(['ecran', 'coque', 'liquide']), 13000);
  assert.strictEqual(k.montantDe(['chargeur']), 500);
  assert.strictEqual(k.montantDe(['cable']), 500);
  assert.strictEqual(k.montantDe(['prise', 'chargeur', 'cable']), 14000);
  assert.strictEqual(k.montantDe(['inconnu']), 0);
});

test('« Facturer la casse » refusé sans retour enregistré, pour un élément manquant, une offerte, sans e-mail', () => {
  assert.strictEqual(k.refusAnnonce(rendue(), ['ecran']), '');
  assert.match(k.refusAnnonce({ ...rendue(), restitution: { statut: 'attendue' } }, ['ecran']), /Matériel reçu/);
  // Colis reçu, élément manquant pas payé (carte refusée) : possible ; prélèvement refusé sans rien avoir reçu : non.
  const impaye = { statut: 'echec', recueLe: 1, manquants: ['chargeur'] };
  assert.strictEqual(k.refusAnnonce(rendue({ restitution: impaye }), ['ecran']), '');
  assert.match(k.refusAnnonce(rendue({ restitution: impaye }), ['chargeur']), /noté manquant/);
  assert.match(k.refusAnnonce(rendue({ restitution: { statut: 'echec' } }), ['ecran']), /Matériel reçu/);
  assert.match(k.refusAnnonce(rendue({ offerte: true }), ['ecran']), /offerte/);
  assert.match(k.refusAnnonce(rendue({ codePromo: { code: 'MAMIE2', pourcent: 100, duree: 'forever' } }), ['ecran']), /offerte/, 'code promo à 100 % pour toujours');
  assert.strictEqual(k.refusAnnonce(rendue({ codePromo: { code: 'AMIS', pourcent: 100, duree: 'forever', horsAbonnement: true } }), ['ecran']), '', 'code limité à la mise en service : la casse reste due');
  assert.match(k.refusAnnonce(rendue({ restitution: { statut: 'rendue', manquants: ['tablette', 'sim'] } }), ['ecran']), /La tablette est notée manquante/);
  assert.strictEqual(k.refusAnnonce(rendue({ restitution: { statut: 'rendue', manquants: ['chargeur'] } }), ['ecran']), '');
  assert.match(k.refusAnnonce(rendue({ restitution: { statut: 'rendue', manquants: ['cable'] } }), ['chargeur', 'cable']), /Le câble est noté manquant/);
  assert.strictEqual(k.refusAnnonce(rendue({ restitution: { statut: 'rendue', manquants: ['cable'] } }), ['chargeur']), '', 'chargeur seul : possible');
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
  // E-mail rejeté par la boîte du client après l'envoi, ou décès : jamais tout seul, l'admin décide.
  assert.ok(!k.aPrelever(c, now, { mailErreurLe: now - 10 * JOUR }), 'e-mail de casse non remis');
  assert.ok(k.aPrelever(c, now, { mailErreurLe: now - 20 * JOUR }), 'erreur plus ancienne que l\'e-mail de casse');
  assert.ok(!k.aPrelever(c, now, { restitution: { deuilAVoirLe: now - 30 * JOUR } }), 'décès');
  assert.deepStrictEqual(k.actionsPermises(c, now, { restitution: { deuilAVoirLe: now } }), ['contestee', 'prelever', 'annuler']);
});

test('actions de l\'admin et lignes « À faire »', () => {
  const now = Date.now();
  assert.deepStrictEqual(k.actionsPermises({ statut: 'annoncee' }, now), ['contestee', 'annuler']);
  // « Prélever quand même » jamais avant la date promise dans l'e-mail.
  assert.deepStrictEqual(k.actionsPermises({ statut: 'contestee', prelevementLe: now + JOUR }, now), ['annuler']);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'contestee', prelevementLe: now - 1 }, now), ['prelever', 'annuler']);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'contestee', tenteLe: now }, now), []);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'prelevee', contesteeLe: now }, now), ['rembourser', 'garder']);
  assert.deepStrictEqual(k.actionsPermises({ statut: 'annulee' }, now), []);
  const lignes = k.lignesAFaire([
    { id: 'a', nom: 'Paul', casse: { statut: 'contestee' } },
    { id: 'b', nom: 'Léa', casse: { statut: 'annoncee' } },
    { id: 'c', nom: 'Marc', casse: { statut: 'echec', erreur: 'carte expirée' } },
    { id: 'd', nom: 'Zoé', mailErreurLe: now, casse: { statut: 'annoncee', mailLe: now - JOUR } },
  ], now);
  assert.deepStrictEqual(lignes.map((l) => l.commande), ['a', 'c', 'd']);
  assert.match(lignes[2].texte, /pas arrivé/);
  assert.match(lignes[0].texte, /Casse contestée par Paul/);
  // Le résumé pour l'admin ne donne jamais le jeton du lien de contestation.
  assert.ok(!JSON.stringify(k.resume({ statut: 'annoncee', jeton: 'secret123', cas: ['ecran'] })).includes('secret123'));
});

test('précision de l\'admin dans l\'e-mail : échappée, jamais de HTML', () => {
  const m = mail.casseAnnoncee({ nom: 'Paul', montant: 13000, cas: ['écran fissuré'], date: Date.now(), lien: 'https://x', precision: 'Fissure <b>5 cm</b>' });
  assert.match(m.html, /Fissure &lt;b&gt;5 cm/);
  assert.ok(!/<b>5 cm/.test(m.html));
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
  assert.match(k.DESCRIPTION(['cable']), /câble rendu cassé, non rendu/);
  assert.match(k.DESCRIPTION(['chargeur', 'cable']), /chargeur, câble rendus cassés/);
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
  assert.strictEqual(mail.casseAnnoncee({ nom: 'Paul', montant: 500, elements: ['chargeur'], cas: [], date: Date.now(), lien: 'https://x', photos: 1 }).subject,
    'Le chargeur Papote nous est revenu abîmé');
  const deux = { nom: 'Paul', montant: 1000, elements: ['chargeur', 'cable'], cas: k.casEnTexte(['chargeur', 'cable']), date: Date.now(), lien: 'https://x', photos: 1 };
  assert.strictEqual(mail.casseAnnoncee(deux).subject, 'Le chargeur et le câble Papote nous sont revenus abîmés');
  assert.match(mail.casseAnnoncee(deux).text, /le chargeur et le câble nous sont revenus abîmés/);
  assert.match(mail.cassePrelevee({ nom: 'Paul', montant: 500, elements: ['cable'] }).text, /pour le câble abîmé est lancé/);
});

// Faux serveur pour brancher() : base en mémoire, Stripe qui peut se taire.
function fauxServeur() {
  const docs = new Map();
  const get = (path) => { const d = docs.get(path); return { exists: !!d, ref: { path }, data: () => d && JSON.parse(JSON.stringify(d)), get: (f) => f.split('.').reduce((o, x) => (o == null ? undefined : o[x]), d) }; };
  const SUPPR = Symbol('suppr');
  const update = (path, champs) => {
    const d = docs.get(path);
    for (const [cle, v] of Object.entries(champs)) {
      const bouts = cle.split('.'); let o = d;
      for (const b of bouts.slice(0, -1)) o = o[b] = o[b] || {};
      if (v === SUPPR) delete o[bouts.at(-1)]; else o[bouts.at(-1)] = v;
    }
  };
  const ref = (path) => ({ path, get: async () => get(path), update: async (c) => update(path, c) });
  const db = () => ({ doc: ref, runTransaction: async (f) => f({ get: async (r) => get(r.path), update: (r, c) => update(r.path, c) }) });
  const etat = { prelevements: [], stripeMuet: false, remboursements: 0, alertes: [], mails: [] };
  class HttpsError extends Error { constructor(code, m) { super(m); this.code = code; } }
  const dep = {
    db, mail, HttpsError, logger: { info() {}, warn() {}, error() {} }, FieldValue: { delete: () => SUPPR },
    stockage: () => ({ file: () => ({ save: async () => {} }) }),
    envoyer: async (a, c) => { etat.mails.push(c.subject); },
    prevenirPapote: async (t) => { etat.alertes.push(t); },
    refusNet: () => false,
    repriseParLaBanque: () => false,
    paiementDejaPasse: async (cmd, marque) => {
      if (etat.stripeMuet) throw new Error('Stripe muet');
      return etat.prelevements.find((p) => p.marque === marque) || null;
    },
    preleverMateriel: async (cmd, montant, desc, cle, meta) => {
      const p = { id: `pi_${etat.prelevements.length + 1}`, status: 'succeeded', marque: meta.casse, montant };
      etat.prelevements.push(p);
      if (etat.perdreReponse) { etat.perdreReponse = false; etat.stripeMuet = true; throw new Error('délai dépassé'); }
      return p;
    },
    stripe: () => ({ refunds: { create: async () => { etat.remboursements += 1; if (etat.dejaRembourse) { const e = new Error('Charge already refunded'); e.code = 'charge_already_refunded'; throw e; } } } }),
  };
  docs.set('commandes/cmdA', { email: 'paul@exemple.fr', nom: 'Paul', restitution: { statut: 'rendue', manquants: [] } });
  return { k: k.brancher(dep), docs, etat, casse: () => docs.get('commandes/cmdA').casse };
}
const PHOTO = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(300, 1)]).toString('base64');

test('jamais deux prélèvements : Stripe muet après un débit, puis « Annuler » qui regarde d\'abord chez Stripe', async () => {
  const f = fauxServeur();
  await f.k.annoncer({ commande: 'cmdA', cas: ['ecran'], photos: [PHOTO] }, 'tanguy');
  assert.ok(!('jeton' in f.casse()), 'seule l\'empreinte du jeton est gardée');
  assert.match(f.casse().jetonEmpreinte, /^[0-9a-f]{64}$/);
  f.casse().prelevementLe = Date.now() - 1;
  f.etat.perdreReponse = true; // débit passé, réponse perdue, puis Stripe ne répond plus
  assert.deepStrictEqual(await f.k.prelever('cmdA'), { incertain: true });
  f.casse().tenteLe = Date.now() - 2 * 3600e3;
  assert.deepStrictEqual(await f.k.prelever('cmdA'), { incertain: true }, 'Stripe illisible : on ne reprélève pas');
  assert.strictEqual(f.etat.prelevements.length, 1);
  await assert.rejects(f.k.annuler('cmdA', 'tanguy'), /Stripe ne répond pas/);
  f.etat.stripeMuet = false;
  await assert.rejects(f.k.annuler('cmdA', 'tanguy'), /était en fait passé/);
  assert.strictEqual(f.casse().statut, 'prelevee');
  assert.ok(!f.etat.mails.some((m) => /Rien ne sera prélevé/.test(m)), 'le client n\'est pas prévenu à tort');
  assert.strictEqual(f.etat.prelevements.length, 1);
});

test('contestation : lien avec le bon jeton seulement, nouveau message gardé ; « Garder » vérifié ; déjà remboursé = fait', async () => {
  const f = fauxServeur();
  await f.k.annoncer({ commande: 'cmdA', cas: ['ecran'], photos: [PHOTO] }, 'tanguy');
  assert.deepStrictEqual(await f.k.contester('cmdA', { jeton: 'a'.repeat(32) }), { inconnu: true });
  await assert.rejects(f.k.gerer({ commande: 'cmdA', action: 'garder' }, 'tanguy'), /Rien à garder/);
  // Le vrai jeton n'est que dans l'e-mail : on pose l'empreinte d'un jeton connu.
  const jeton = 'b'.repeat(32);
  f.casse().jetonEmpreinte = require('crypto').createHash('sha256').update(jeton).digest('hex');
  assert.strictEqual((await f.k.contester('cmdA', { jeton, message: 'Déjà comme ça' })).statut, 'contestee');
  assert.strictEqual((await f.k.contester('cmdA', { jeton, message: 'Déjà comme ça' })).deja, true);
  await f.k.contester('cmdA', { jeton, message: 'Et le chargeur marchait' });
  assert.strictEqual(f.casse().contestation, 'Et le chargeur marchait');
  assert.strictEqual(f.etat.alertes.filter((a) => /contestée/.test(a)).length, 2);
  // Prélever quand même : pas avant la date de l'e-mail.
  await assert.rejects(f.k.prelever('cmdA', { manuel: true, qui: 'tanguy' }), /Pas avant le/);
  f.casse().prelevementLe = Date.now() - 1;
  assert.ok((await f.k.prelever('cmdA', { manuel: true, qui: 'tanguy' })).ok);
  f.etat.dejaRembourse = true;
  assert.ok((await f.k.rembourser('cmdA', 'tanguy')).ok);
  assert.strictEqual(f.casse().statut, 'remboursee');
});
