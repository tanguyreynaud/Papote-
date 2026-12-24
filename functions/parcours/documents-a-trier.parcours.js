// PDF longs, à plusieurs factures, douteux ou pas lus (Tanguy, 24/12 : « plus rien ne disparaît en silence ») : e-mails
// à factures@, « À faire » avec « Ranger quand même » et « Pas pour Papote », et factures glissées dans l'admin.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { PDFDocument } = require('pdf-lib');

// Fausse IA : lit la largeur des pages (page n = 100 + n points) et répond d'après « contenu », page → facture ou null.
let contenu = {};
const lues = [];
const sdk = require.resolve('@anthropic-ai/sdk', { paths: [path.join(__dirname, '..')] });
require.cache[sdk] = {
  id: sdk, filename: sdk, loaded: true,
  exports: class FausseIA {
    constructor() {
      this.beta = { messages: { create: async (c) => {
        const doc = await PDFDocument.load(Buffer.from(c.messages[0].content[0].source.data, 'base64'));
        const pages = doc.getPages().map((p) => p.getWidth() - 100);
        lues.push(pages.length);
        const trouvees = pages.map((n, i) => ({ f: contenu[n], page: i + 1 })).filter((x) => x.f);
        const un = trouvees.length ? trouvees[0].f : {};
        const lecture = { estUneFacture: !!trouvees.length, confirmationCommande: false, fournisseur: null, numero: null, numeroCommande: null, date: new Date(Date.now()).toISOString().slice(0, 10),
          totalTTC: null, tva: null, devise: 'EUR', categorie: 'materiel', libelle: 'Achat', tablettes: null, cartesSim: null, accessoires: [], ligneMobile: '', pourPapote: 'oui', remarque: '',
          ...un, factures: trouvees.map((x) => ({ premierePage: x.page, dernierePage: x.page })) };
        return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(lecture) }], usage: { input_tokens: 3000 * pages.length, output_tokens: 100 } };
      } } };
    }
  },
};
const s = require('./simulation');
const { brancher } = require('./commun');
brancher();
const TANGUY = { uid: 'tanguy-admin', email: 'tanguy@mapapote.fr', prenom: 'Tanguy', admin: true };

const pdfDe = async (...pages) => {
  const d = await PDFDocument.create();
  for (const n of pages) d.addPage([100 + n, 200]);
  return Buffer.from(await d.save());
};
const piece = (filename, content) => ({ filename, contentType: 'application/pdf', content, size: content.length });
const f = (fournisseur, numero, totalTTC, x = {}) => ({ fournisseur, numero, totalTTC, ...x });
const depenses = async () => (await s.db.collection('depenses').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const aTrier = async () => (await s.appeler('gestionDonnees', {}, TANGUY)).documentsATrier;

let mails = [];
Object.assign(process.env, { FACTURES_IMAP: 'imap.simulation:993:factures@mapapote.fr', FACTURES_ADRESSE: 'factures@mapapote.fr' });
class FausseBoite {
  async connect() {}
  async list() { return []; }
  async getMailboxLock() { return { release() {} }; }
  async search() { return mails.map((_, i) => i + 1); }
  async fetchOne(uid) { return { envelope: { messageId: mails[uid - 1].id } }; }
  async download(uid) { return { content: uid }; }
  async messageFlagsAdd() {}
  async logout() {}
  close() {}
}
const resoudre = (m) => require.resolve(m, { paths: [path.join(__dirname, '..')] });
require.cache[resoudre('imapflow')] = { exports: { ImapFlow: FausseBoite } };
require.cache[resoudre('mailparser')] = { exports: { simpleParser: async (uid) => ({ from: { text: 'Vendeur <v@exemple.com>', value: [{ address: 'v@exemple.com' }] }, subject: mails[uid - 1].id, text: '', ...mails[uid - 1] }) } };
// Vendeur déjà connu : une de ses factures reçues par e-mail a été validée.
test.beforeEach(() => s.db.doc('depenses/ancienne').set({ fournisseur: 'Vendeur', categorie: 'materiel', montant: 100, date: new Date(Date.now() - 200 * s.JOUR), aVerifier: false, source: 'e-mail de Vendeur <v@exemple.com>' }));
let n = 0;
const relever = async (...attachments) => {
  n += 1;
  mails = [{ id: `mail-${n}`, attachments }];
  lues.length = 0;
  await s.tache('gestionCourrier');
  return (await s.lire('gestion/courrier'));
};

test('un PDF de 5 factures : 5 dépenses, chacune avec ses seules pages', async () => {
  contenu = Object.fromEntries([1, 2, 3, 4, 5].map((i) => [i, f(`Vendeur ${i}`, `V-${i}`, i * 10)]));
  const bilan = await relever(piece('scan.pdf', await pdfDe(1, 2, 3, 4, 5)));
  assert.strictEqual(bilan.rangees.length, 5);
  const siennes = (await depenses()).filter((d) => /^V-/.test(d.numero || '')).sort((a, b) => a.montant - b.montant);
  assert.deepStrictEqual(siennes.map((d) => d.montant), [1000, 2000, 3000, 4000, 5000]);
  assert.deepStrictEqual(siennes.map((d) => d.pieces[0].nom), [1, 2, 3, 4, 5].map((i) => `scan (page ${i}).pdf`));
  assert.deepStrictEqual(lues, [4, 5, 1, 1, 1, 1, 1]);
  assert.deepStrictEqual(await aTrier(), []);
});

test('fenêtres d\'un logement : rien d\'enregistré, une ligne « À faire », puis « Pas pour Papote », annulé, et rangé quand même', async () => {
  contenu = { 1: f('Menuiserie', 'M-1', 3200, { pourPapote: 'non' }) };
  const avant = (await depenses()).length;
  const bilan = await relever(piece('facture-fenetres.pdf', await pdfDe(1, 2, 3, 4)));
  assert.match(bilan.ignorees[0], /à trier dans « À faire »/);
  assert.strictEqual((await depenses()).length, avant);
  let [d] = await aTrier();
  assert.deepStrictEqual([d.nom, d.raison, d.fournisseur, d.montant], ['facture-fenetres.pdf', 'ne semble pas être pour Papote', 'Menuiserie', 320000]);
  await s.appeler('gestionLireFacture', { trier: d.id, action: 'ecarter' }, TANGUY);
  assert.deepStrictEqual(await aTrier(), []);
  await s.appeler('gestionLireFacture', { trier: d.id, action: 'remettre' }, TANGUY);
  [d] = await aTrier();
  const r = await s.appeler('gestionLireFacture', { trier: d.id }, TANGUY);
  assert.deepStrictEqual([r.etat, r.montant], ['ajoutee', 320000]);
  assert.match((await s.lire(`depenses/${r.id}`)).source, /e-mail de Vendeur/);
  assert.deepStrictEqual(await aTrier(), []);
  assert.ok(s.fichiersEffaces === undefined || s.fichiersEffaces.some((x) => x.startsWith('gestion/a-trier/')));
  await assert.rejects(s.appeler('gestionLireFacture', { trier: d.id }, TANGUY), /déjà été trié/);
  await assert.rejects(s.appeler('gestionLireFacture', { trier: d.id }, { uid: 'l', email: 'l@x.fr', admin: true, espaces: ['stock'], responsable: false }), /./);
});

test('long document sans facture : 4 pages lues, à trier ; avec une vraie facture à côté, seulement noté', async () => {
  contenu = {};
  await relever(piece('dossier.pdf', await pdfDe(...Array.from({ length: 30 }, (_, i) => i + 1))));
  assert.deepStrictEqual(lues, [4]);
  const [d] = await aTrier();
  assert.match(d.raison, /ne ressemble pas à une facture/);
  await s.appeler('gestionLireFacture', { trier: d.id, action: 'ecarter' }, TANGUY);
  contenu = { 9: f('Sosh', 'SO-1', 2.99) };
  const bilan = await relever(piece('Conditions_generales.pdf', await pdfDe(1)), piece('annexe.pdf', await pdfDe(1, 2, 3, 4, 5, 6)), piece('Facture.pdf', await pdfDe(9)));
  assert.strictEqual(bilan.rangees.length, 1);
  assert.strictEqual(bilan.ignorees.length, 2);
  assert.deepStrictEqual(await aTrier(), []);
});

test('glissé dans l\'admin : plusieurs factures annoncées puis rangées une à une, document douteux confirmé', async () => {
  contenu = { 1: f('Ikea', 'IK-1', 10), 2: f('Leroy', 'LE-1', 20) };
  const base = { ranger: true, type: 'application/pdf', nom: 'deux.pdf', contenu: (await pdfDe(1, 2)).toString('base64') };
  const r = await s.appeler('gestionLireFacture', base, TANGUY);
  assert.deepStrictEqual(r, { etat: 'plusieurs', parties: [{ debut: 1, fin: 1 }, { debut: 2, fin: 2 }] });
  const deux = await s.appeler('gestionLireFacture', { ...base, pages: [2, 2] }, TANGUY);
  assert.deepStrictEqual([deux.etat, deux.fournisseur], ['ajoutee', 'Leroy']);
  await assert.rejects(s.appeler('gestionLireFacture', { ...base, pages: [2, 9] }, TANGUY), /Pages introuvables/);
  contenu = { 1: f('Menuiserie', 'M-2', 100, { pourPapote: 'non' }) };
  const seul = { ...base, nom: 'x.pdf', contenu: (await pdfDe(1)).toString('base64') };
  assert.deepStrictEqual(await s.appeler('gestionLireFacture', seul, TANGUY), { etat: 'douteux', raison: 'ne semble pas être pour Papote', fournisseur: 'Menuiserie', montant: 10000 });
  assert.strictEqual((await s.appeler('gestionLireFacture', { ...seul, force: true }, TANGUY)).etat, 'ajoutee');
});

test('document à trier avec plusieurs factures : il reste dans « À faire » tant qu\'une seule manque', async () => {
  contenu = {};
  const pages = Array.from({ length: 25 }, (_, i) => i + 1);
  contenu[1] = f('Un', 'U-1', 5);
  contenu[8] = f('Huit', 'H-1', 6);
  await relever(piece('gros.pdf', await pdfDe(...pages)));
  let [d] = await aTrier();
  assert.match(d.raison, /25 pages, trop long/);
  const r = await s.appeler('gestionLireFacture', { trier: d.id }, TANGUY);
  assert.deepStrictEqual(r.parties, [{ debut: 1, fin: 1 }, { debut: 8, fin: 8 }]);
  await s.appeler('gestionLireFacture', { trier: d.id, pages: [1, 1] }, TANGUY);
  [d] = await aTrier();
  assert.strictEqual(d.reste, 1);
  assert.deepStrictEqual((await s.appeler('gestionLireFacture', { trier: d.id }, TANGUY)).parties, [{ debut: 8, fin: 8 }]);
  await s.appeler('gestionLireFacture', { trier: d.id, pages: [8, 8] }, TANGUY);
  assert.deepStrictEqual(await aTrier(), []);
});

test('factures en dollars : les euros écrits dans le mail, sinon demandés dans « À faire » (24/12)', async () => {
  contenu = { 1: f('Anthropic', 'AN-1', 12, { tva: 2, devise: 'USD', montantDebiteEuros: 10.47, categorie: 'logiciels' }) };
  await relever(piece('dollars.pdf', await pdfDe(1)));
  let d = (await depenses()).find((x) => x.numero === 'AN-1');
  assert.deepStrictEqual([d.montant, d.tva], [1047, 175]);
  assert.match(d.remarque, /^Facture de 12,00 USD, 10,47\s€ débités/);

  // Sans les euros : rien d'enregistré à 6,00 €, la ligne attend le montant.
  contenu = { 1: f('Anthropic', 'AN-2', 6, { tva: 1, devise: 'USD', montantDebiteEuros: 0, categorie: 'logiciels' }) };
  const avant = (await depenses()).length;
  await relever(piece('dollars-2.pdf', await pdfDe(1)));
  assert.strictEqual((await depenses()).length, avant);
  const [t] = await aTrier();
  assert.deepStrictEqual([t.raison, t.montant, t.devise, t.montantDevise], ['est en 6,00 USD : écrivez le montant débité en euros', null, 'USD', 600]);
  // « Ranger » sans montant ne l'invente pas.
  assert.deepStrictEqual(await s.appeler('gestionLireFacture', { trier: t.id }, TANGUY), { etat: 'montant', fournisseur: 'Anthropic', devise: 'USD', montantDevise: 600 });
  const r = await s.appeler('gestionLireFacture', { trier: t.id, montant: 536 }, TANGUY);
  assert.deepStrictEqual([r.etat, r.montant], ['ajoutee', 536]);
  assert.strictEqual((await s.lire(`depenses/${r.id}`)).tva, 89);
  assert.deepStrictEqual(await aTrier(), []);
});

test('même forfait, un mois plus tard : une dépense à part, la bonne garde sa facture (24/12)', async () => {
  const jourDe = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const attendue = s.db.collection('depenses').doc();
  await attendue.set({ date: s.Timestamp.fromMillis(Date.now()), categorie: 'sim', fournisseur: 'Sosh', libelle: 'Forfait', montant: 299, numero: null, confirmation: true });
  const sosh = (numero, jours) => f('Sosh (Orange)', numero, 2.99, { categorie: 'sim', date: jourDe(jours) });
  contenu = { 1: sosh('3440069001', 29) };
  await relever(piece('novembre.pdf', await pdfDe(1)));
  assert.strictEqual((await attendue.get()).get('confirmation'), true);
  contenu = { 1: sosh('3440070497', 0) };
  await relever(piece('decembre.pdf', await pdfDe(1)));
  assert.deepStrictEqual([(await attendue.get()).get('confirmation'), (await attendue.get()).get('numero')], [false, '3440070497']);
  assert.strictEqual((await depenses()).filter((x) => /^34400/.test(x.numero || '')).length, 2);
});

test('600 000 jetons lus dans la journée : la suite attend demain', async () => {
  contenu = { 1: f('Demain', 'DE-1', 5) };
  await s.db.doc(`iaFactures/${new Date(Date.now()).toISOString().slice(0, 10)}`).set({ entree: 600000 }, { merge: true });
  const bilan = await relever(piece('f.pdf', await pdfDe(1)));
  assert.match(bilan.ignorees[0], /Beaucoup de pages lues/);
  assert.deepStrictEqual(lues, []);
  s.avancer(1);
  await s.tache('gestionCourrier');
  assert.deepStrictEqual(lues, [1]);
});

test('expéditeur jamais vu : rien de lu, « À faire » ; une fois sa facture rangée puis validée, il est connu', async () => {
  const de = { from: { text: '"Vendeur <v@exemple.com>" <nouveau@boutique.example>', value: [{ address: 'nouveau@boutique.example' }] } };
  const recevoir = async (id, reste) => { mails = [{ id, ...de, ...reste }]; lues.length = 0; await s.tache('gestionCourrier'); return s.lire('gestion/courrier'); };
  contenu = { 1: f('Boutique', 'BO-1', 12) };
  const avant = (await depenses()).length;
  const bilan = await recevoir('nouveau-1', { attachments: [piece('facture.pdf', await pdfDe(1))] });
  assert.deepStrictEqual(lues, [], 'pas envoyé à la lecture automatique');
  assert.strictEqual((await depenses()).length, avant);
  assert.match(bilan.ignorees[0], /expéditeur inconnu, à trier/);
  const [d] = await aTrier();
  assert.strictEqual(d.raison, 'expéditeur inconnu (nouveau@boutique.example)');
  const r = await s.appeler('gestionLireFacture', { trier: d.id }, TANGUY);
  assert.strictEqual(r.etat, 'ajoutee');
  // Rangée, pas encore validée : toujours inconnu.
  contenu = { 1: f('Boutique', 'BO-2', 13) };
  await recevoir('nouveau-2', { attachments: [piece('facture-2.pdf', await pdfDe(1))] });
  const [d2] = await aTrier();
  await s.appeler('gestionLireFacture', { trier: d2.id, action: 'ecarter' }, TANGUY);
  await s.appeler('gestionDepense', { action: 'verifier', id: r.id }, TANGUY);
  contenu = { 1: f('Boutique', 'BO-3', 14) };
  const suite = await recevoir('nouveau-3', { attachments: [piece('facture-3.pdf', await pdfDe(1))] });
  assert.strictEqual(suite.rangees.length, 1);
  assert.deepStrictEqual(await aTrier(), []);
});

test('expéditeurs jamais vus en nombre : 10 gardés par jour, le vendeur connu est lu quand même', async () => {
  contenu = { 1: f('Vendeur', 'VC-1', 21) };
  const inconnu = (i) => ({ id: `masse-${i}`, from: { text: `x${i}@ailleurs.example`, value: [{ address: `x${i}@ailleurs.example` }] }, attachments: [piece(`f${i}.pdf`, Buffer.from(`%PDF ${i}`))] });
  s.avancer(1);
  mails = [...Array.from({ length: 30 }, (_, i) => inconnu(i)), { id: 'connu', attachments: [piece('vraie.pdf', await pdfDe(1))] }];
  await s.tache('gestionCourrier');
  const bilan = await s.lire('gestion/courrier');
  assert.strictEqual(bilan.rangees.length, 1);
  assert.ok(bilan.ignorees.some((x) => /^20 e-mails d'expéditeurs inconnus en plus/.test(x)), bilan.ignorees.at(-1));
  assert.strictEqual((await aTrier()).length, 10);
  await s.tache('gestionCourrier');
  assert.strictEqual((await aTrier()).length, 10);
  s.avancer(1);
  await s.tache('gestionCourrier');
  assert.strictEqual((await aTrier()).length, 20);
});

test('recharge reçue par e-mail : le rappel du forfait reste jusqu\'à « Valider »', async () => {
  const { regles: g } = require('../gestion');
  const { id } = await s.appeler('gestionSim', { action: 'ajouter', champs: {
    statut: 'active', operateur: 'Lyca', periode: 'jours', numero: '07 51 23 45 67', prix: 499, prochaineRecharge: Date.now() + 2 * s.JOUR } }, TANGUY);
  const alertes = async () => g.alertesSim(await s.lire(`sims/${id}`), Date.now());
  const lu = { facture: true, confirmation: false, fournisseur: 'Lyca Mobile', categorie: 'sim', libelle: 'Recharge', montant: 499, tva: null,
    numero: null, ligne: null, date: Date.now(), accessoires: [], tablettes: null, cartesSim: null };
  const texte = { filename: 'e-mail.txt', contentType: 'text/plain', content: Buffer.from('Recharge') };
  const suivi = {};
  await g.rangerFacture(lu, texte, 'e-mail de Lyca <recharge@lyca.example>', { suivi });
  assert.deepStrictEqual(await alertes(), ['à recharger dans 2 j']);
  assert.match((await s.lire(`depenses/${suivi.id}`)).remarque, /quand vous touchez « Valider »/);
  await s.appeler('gestionDepense', { action: 'verifier', id: suivi.id }, TANGUY);
  assert.deepStrictEqual(await alertes(), []);
  const d = await s.lire(`depenses/${suivi.id}`);
  assert.deepStrictEqual([d.aVerifier, 'rechargeAValider' in d], [false, false]);
});
