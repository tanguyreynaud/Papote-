// Factures arrivées à contact@ au lieu de factures@ (Tanguy, 28/12) : celles des vendeurs sont rangées, les messages
// des familles ne sont ni ouverts, ni lus par l'IA, ni marqués « lu ».
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { PDFDocument } = require('pdf-lib');

let lecture = {};
let lues = 0;
const resoudre = (m) => require.resolve(m, { paths: [path.join(__dirname, '..')] });
require.cache[resoudre('@anthropic-ai/sdk')] = { loaded: true, exports: class FausseIA {
  constructor() {
    this.beta = { messages: { create: async () => {
      lues += 1;
      const l = { estUneFacture: true, confirmationCommande: false, fournisseur: null, numero: null, numeroCommande: null,
        date: new Date(Date.now()).toISOString().slice(0, 10), totalTTC: null, tva: null, devise: 'EUR', categorie: 'logiciels', libelle: 'Achat',
        tablettes: null, cartesSim: null, accessoires: [], ligneMobile: '', pourPapote: 'oui', remarque: '', factures: [{ premierePage: 1, dernierePage: 1 }], ...lecture };
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(l) }], usage: { input_tokens: 3000, output_tokens: 100 } };
    } } };
  }
} };
const s = require('./simulation');
require('./commun').brancher();
const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };
Object.assign(process.env, { FACTURES_IMAP: 'imap.simulation:993:contact@mapapote.fr', FACTURES_ADRESSE: 'factures@mapapote.fr' });

// Boîte qui cherche comme un vrai serveur : par destinataire, ou par morceau de l'adresse de l'expéditeur.
let mails = [];
let ouverts = [];
let regardes = [];
let marques = [];
class Boite {
  async connect() {}
  async list() { return []; }
  async getMailboxLock() { return { release() {} }; }
  async search({ or }) {
    return mails.map((m, i) => [m, i + 1]).filter(([m]) => !or || or.some((c) => (c.to && m.a === c.to) || (c.from && m.de.includes(c.from)))).map(([, uid]) => uid);
  }
  async fetchOne(uid, q) {
    const m = mails[uid - 1];
    regardes.push(m.id);
    return { envelope: { messageId: m.id, from: [{ address: m.de }] }, ...(q.bodyStructure ? { bodyStructure: { type: 'multipart/mixed',
      childNodes: [{ type: 'text/plain' }, ...m.pieces.map((p) => ({ type: 'application/octet-stream', dispositionParameters: { filename: p.filename } }))] } } : {}) };
  }
  async download(uid) { ouverts.push(mails[uid - 1].id); return { content: uid }; }
  async messageFlagsAdd(uid) { marques.push(mails[uid - 1].id); }
  async logout() {}
  close() {}
}
require.cache[resoudre('imapflow')] = { exports: { ImapFlow: Boite } };
require.cache[resoudre('mailparser')] = { exports: { simpleParser: async (uid) => {
  const m = mails[uid - 1];
  return { from: { text: `X <${m.de}>`, value: [{ address: m.de }] }, to: { value: [{ address: m.a }] }, subject: m.id, text: m.texte || '', attachments: m.pieces.map((p) => ({ ...p })) };
} } };

const CONTACT = 'contact@mapapote.fr';
const FACTURES = 'factures@mapapote.fr';
let n = 0;
const pdf = async (filename = 'document.pdf') => {
  const d = await PDFDocument.create();
  d.addPage([100 + (n += 1), 200]);
  const content = Buffer.from(await d.save());
  return { filename, contentType: 'application/pdf', content, size: content.length };
};
const relever = async (...recus) => {
  mails = recus.map((m) => ({ pieces: [], a: CONTACT, ...m }));
  [ouverts, regardes, marques, lues] = [[], [], [], 0];
  await s.tache('gestionCourrier');
  return s.lire('gestion/courrier');
};
const depense = async (numero) => (await s.db.collection('depenses').where('numero', '==', numero).get()).docs.map((d) => ({ id: d.id, ...d.data() }));

test('facture d\'un vendeur à contact@ : rangée « à vérifier », et l\'e-mail reste non lu', async () => {
  lecture = { fournisseur: 'Bouygues Telecom Pro', numero: 'BT-1', totalTTC: 7.19 };
  const bilan = await relever({ id: 'keyyo-1', de: 'facturation@keyyo.com', pieces: [await pdf()] });
  assert.strictEqual(bilan.rangees.length, 1);
  const [d] = await depense('BT-1');
  assert.deepStrictEqual([d.montant, d.aVerifier], [719, true]);
  assert.deepStrictEqual(marques, []);
  await relever({ id: 'keyyo-1', de: 'facturation@keyyo.com', pieces: [await pdf()] });
  assert.deepStrictEqual([ouverts, lues], [[], 0], 'pas relue à l\'heure suivante');
});

test('messages des familles, codes et inconnus : pas regardés, même avec un PDF « facture »', async () => {
  const bilan = await relever(
    { id: 'famille', de: 'anais@famille.example', texte: 'Ma facture', pieces: [await pdf('facture.pdf')] },
    { id: 'code', de: 'appleid@id.apple.com' },
    { id: 'faux', de: 'x@keyyo.com.pirate.example', pieces: [await pdf('facture.pdf')] },
    { id: 'sans-pdf', de: 'noreply@keyyo.com', texte: 'Votre code' });
  assert.deepStrictEqual([ouverts, marques, lues], [[], [], 0]);
  assert.ok(!regardes.includes('famille') && !regardes.includes('code'));
  assert.deepStrictEqual([bilan.rangees, bilan.ignorees], [[], []]);
});

test('une adresse de famille devenue « vendeur » par erreur reste fermée à contact@', async () => {
  await s.db.doc('depenses/erreur').set({ montant: 100, date: new Date(), aVerifier: false, source: 'e-mail de Paul <paul@famille.example>' });
  await s.db.doc('commandes/paul').set({ email: 'paul@famille.example' });
  await relever({ id: 'paul', de: 'paul@famille.example', pieces: [await pdf()] });
  assert.deepStrictEqual([ouverts, marques], [[], []]);
});

test('nouveau vendeur : transféré une fois à factures@ puis validé, ses factures suivantes à contact@ sont lues', async () => {
  const de = 'compta@imprimeur.example';
  lecture = { fournisseur: 'Imprimeur', numero: 'IM-0', totalTTC: 10 };
  await relever({ id: 'im-0', de, pieces: [await pdf()] });
  assert.deepStrictEqual(ouverts, []);
  const texte = `---------- Forwarded message ---------\nDe : Imprimeur <${de}>\nDate: lun. 28 déc.\nTo: <contact@mapapote.fr>\n`;
  lecture.numero = 'IM-1';
  await relever({ id: 'im-1', de: CONTACT, a: FACTURES, texte, pieces: [await pdf()] });
  const [d] = await depense('IM-1');
  assert.strictEqual(d.vendeurMail, de);
  await relever({ id: 'im-2', de, pieces: [await pdf()] });
  assert.deepStrictEqual(ouverts, [], 'pas encore validée');
  await s.appeler('gestionDepense', { action: 'verifier', id: d.id }, TANGUY);
  lecture.numero = 'IM-3';
  await relever({ id: 'im-3', de, pieces: [await pdf()] });
  assert.strictEqual((await depense('IM-3')).length, 1);
});

test('la même facture transférée et reçue à contact@ : une seule dépense, une seule lecture', async () => {
  lecture = { fournisseur: 'Sendcloud', numero: 'SC-1', totalTTC: 6.32 };
  const p = await pdf();
  await relever({ id: 'sc-direct', de: 'no-reply@sendcloud.com', pieces: [p] }, { id: 'sc-fwd', de: CONTACT, a: FACTURES, pieces: [p] });
  assert.strictEqual(lues, 1);
  assert.strictEqual((await depense('SC-1')).length, 1);
  // Transférée après coup : reconnue à son numéro.
  lecture.numero = 'SC-2';
  const q = await pdf();
  await relever({ id: 'sc-2', de: 'no-reply@sendcloud.com', pieces: [q] });
  await relever({ id: 'sc-2-fwd', de: CONTACT, a: FACTURES, pieces: [q] });
  assert.strictEqual((await depense('SC-2')).length, 1);
});

test('contrat d\'un vendeur à contact@ : noté, sans dépense ni ligne « À faire »', async () => {
  lecture = { estUneFacture: false, factures: [] };
  const bilan = await relever({ id: 'contrat', de: 'noreply@keyyo.com', pieces: [await pdf('817631-6.pdf'), await pdf('Conditions_generales.pdf')] });
  assert.strictEqual(bilan.ignorees.length, 2);
  assert.deepStrictEqual((await s.appeler('gestionDonnees', {}, TANGUY)).documentsATrier, []);
});
