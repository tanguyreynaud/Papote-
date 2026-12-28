const test = require('node:test');
const assert = require('node:assert');
const a = require('./attestations');
const mail = require('./mail');

const paris = (iso) => Date.parse(iso);

test('Attestations : envoyées du 10 janvier au 31 mars, pour l\'année d\'avant', () => {
  assert.strictEqual(a.anneeAEnvoyer(paris('2028-01-09T12:00:00+01:00')), null);
  assert.strictEqual(a.anneeAEnvoyer(paris('2028-01-10T06:00:00+01:00')), 2027);
  assert.strictEqual(a.anneeAEnvoyer(paris('2028-03-31T06:00:00+02:00')), 2027);
  assert.strictEqual(a.anneeAEnvoyer(paris('2028-04-01T06:00:00+02:00')), null);
});

test('Attestations : abonnement et mise en service comptés à la date du paiement, matériel non rendu exclu, remises et remboursements déduits', () => {
  const factures = [
    { id: 'f1', client: 'c1', fid: 'F1', payeeLe: paris('2027-01-05T10:00:00+01:00'), lignes: [{ description: 'Mise en service Papote', montant: 6000 }] },
    { id: 'f2', client: 'c1', payeeLe: paris('2027-02-05T10:00:00+01:00'), lignes: [{ description: 'Papote, carte SIM incluse', montant: 2990 }] },
    // Payée le 1er janvier 2028 à 0 h 30, heure de Paris : année suivante.
    { id: 'f3', client: 'c1', payeeLe: paris('2028-01-01T00:30:00+01:00'), lignes: [{ description: 'Papote', montant: 2990 }] },
    // Payée le 31 décembre 2026 à 23 h 30 : année d'avant.
    { id: 'f4', client: 'c1', payeeLe: paris('2026-12-31T23:30:00+01:00'), lignes: [{ description: 'Papote', montant: 2990 }] },
    { id: 'f5', client: 'c1', payeeLe: paris('2027-06-01T10:00:00+02:00'), lignes: [{ description: 'Tablette non rendue (130 €)', montant: 13000 }] },
    // Code promo : 30 € de mise en service payés.
    { id: 'g1', client: 'c2', payeeLe: paris('2027-03-01T10:00:00+01:00'), lignes: [{ description: 'Mise en service Papote', montant: 3000 }] },
    // Tout remboursé (changé d'avis) : pas d'attestation.
    { id: 'h1', client: 'c3', payeeLe: paris('2027-03-01T10:00:00+01:00'), lignes: [{ description: 'Mise en service Papote', montant: 6000 }] },
  ];
  const remboursements = [
    { facture: 'f2', montant: 2990, le: paris('2027-02-20T10:00:00+01:00') }, // « Rembourser un mois »
    { facture: 'f5', montant: 13000, le: paris('2027-07-01T10:00:00+02:00') }, // matériel : ne touche pas l'attestation
    { facture: 'h1', montant: 6000, le: paris('2027-03-10T10:00:00+01:00') },
  ];
  const m = a.montantsParClient({ factures, remboursements, annee: 2027 });
  assert.deepStrictEqual(m, {
    c1: { centimes: 6000, factures: ['f1', 'f2'], fid: 'F1' },
    c2: { centimes: 3000, factures: ['g1'], fid: null },
  });
});

test('Attestations : un remboursement ne dépasse jamais la part service de sa facture', () => {
  const factures = [{ id: 'f', client: 'c', payeeLe: paris('2027-05-01T10:00:00+02:00'), lignes: [{ description: 'Papote', montant: 2990 }, { description: 'Tablette remplacée', montant: 13000 }] }];
  const m = a.montantsParClient({ factures, remboursements: [{ facture: 'f', montant: 15990, le: paris('2027-05-10T10:00:00+02:00') }], annee: 2027 });
  assert.deepStrictEqual(m, {});
});

test('Attestations : remises Stripe déduites de la ligne', () => {
  const f = a.versFacture({ id: 'in_1', customer: 'cus_1', created: 1, status_transitions: { paid_at: 2 }, subscription_details: { metadata: { fid: 'F' } },
    lines: { data: [{ description: 'Mise en service', amount: 6000, discount_amounts: [{ amount: 6000 }] }, { description: 'Papote', amount: 2990 }] } });
  assert.deepStrictEqual(f, { id: 'in_1', client: 'cus_1', payeeLe: 2000, fid: 'F', payeur: { nom: null, adresse: null, email: null }, lignes: [{ description: 'Mise en service', montant: 0 }, { description: 'Papote', montant: 2990 }] });
});

test('Attestations : le PDF est un vrai PDF, avec le numéro, le montant, le nom et l\'adresse', () => {
  const lignes = a.contenu({ numero: 'SAP123456789', annee: 2027, centimes: 35880, client: { nom: 'Jeanne Martin', adresse: ['3 rue des Lilas', '07160 Le Cheylard'] }, le: paris('2028-01-10T06:00:00+01:00') });
  const texte = lignes.map((l) => l.texte).join('\n');
  for (const attendu of ['SAP123456789', '358,80 €', 'Jeanne Martin', '07160 Le Cheylard', 'Attestation fiscale 2027', '7DB', 'tablette est prêtée', 'SIREN 134 405 984']) assert.ok(texte.includes(attendu), attendu);
  const pdf = a.pdf(lignes);
  const brut = pdf.toString('latin1');
  assert.ok(brut.startsWith('%PDF-1.4'));
  assert.ok(brut.trimEnd().endsWith('%%EOF'));
  assert.ok(brut.includes('358,80 \x80'), '« € » en WinAnsi');
  // Table xref juste : chaque objet commence là où elle le dit.
  const debut = Number(/startxref\n(\d+)/.exec(brut)[1]);
  const xref = brut.slice(debut).split('\n').slice(3, 9).map((l) => Number(l.slice(0, 10)));
  xref.forEach((pos, i) => assert.ok(brut.startsWith(`${i + 1} 0 obj`, pos), `objet ${i + 1}`));
});

test('Attestations : sans numéro NOVA, rien ne part ; hors période non plus', async () => {
  const interdit = () => { throw new Error('ne doit pas être appelé'); };
  assert.deepStrictEqual(await a.attestationsDuJour({ db: interdit, stripe: interdit, numero: '' }), { etat: 'éteint' });
  assert.deepStrictEqual(await a.attestationsDuJour({ db: interdit, stripe: interdit, numero: 'SAP123456789', maintenant: paris('2027-06-01T06:00:00+02:00') }), { etat: 'hors période' });
});

test('Attestations : un envoi complet (faux Stripe, fausse base), puis rien le lendemain ; client sans adresse signalé une fois', async () => {
  const docs = {};
  const db = { doc: (chemin) => ({
    get: async () => ({ exists: chemin in docs, get: (k) => (docs[chemin] || {})[k] }),
    set: async (v) => { docs[chemin] = { ...(docs[chemin] || {}), ...v }; },
  }) };
  const liste = (items) => ({ async *[Symbol.asyncIterator]() { yield* items; } });
  const factures = [
    { id: 'in_1', customer: 'cus_ok', created: 1800000000, status: 'paid', status_transitions: { paid_at: 1800000000 }, subscription_details: { metadata: { fid: 'F1' } }, lines: { data: [{ description: 'Papote', amount: 2990 }] } },
    { id: 'in_2', customer: 'cus_sans', created: 1800000000, status: 'paid', status_transitions: { paid_at: 1800000000 }, lines: { data: [{ description: 'Papote', amount: 2990 }] } },
  ];
  const stripe = {
    invoices: { list: () => liste(factures) },
    refunds: { list: () => liste([]) },
    customers: { retrieve: async (id) => (id === 'cus_ok'
      ? { name: 'Jeanne Martin', email: 'j@exemple.fr', address: { line1: '3 rue des Lilas', postal_code: '07160', city: 'Le Cheylard' } }
      : { name: 'Paul', email: 'p@exemple.fr' }) },
  };
  const ranges = [];
  const bucket = { name: 'b', file: (c) => ({ save: async (buf) => ranges.push([c, buf.length]) }) };
  const envois = [];
  const envoyerMail = async (adr, contenu) => envois.push([adr, contenu]);
  const maintenant = Date.parse('2028-01-10T05:00:00Z'); // 1800000000 s = 15/01/2027
  const r1 = await a.attestationsDuJour({ db, stripe, bucket, envoyerMail, mail, numero: 'SAP123456789', maintenant, logger: { error() {} } });
  assert.deepStrictEqual({ ...r1, erreurs: r1.erreurs }, { annee: 2027, envoyees: 1, deja: 0, sansAdresse: ['cus_sans (Paul)'], erreurs: [] });
  assert.strictEqual(envois.length, 1);
  assert.strictEqual(envois[0][0], 'j@exemple.fr');
  assert.match(envois[0][1].subject, /attestation fiscale 2027/i);
  assert.match(envois[0][1].text, /29,90 €/);
  assert.strictEqual(envois[0][1].attachments[0].contentType, 'application/pdf');
  assert.strictEqual(docs['attestations/2027_cus_ok'].statut, 'envoyee');
  assert.match(docs['attestations/2027_cus_ok'].lien, /token=/);
  assert.strictEqual(docs['attestations/2027_cus_sans'].statut, 'adresse-manquante');
  const r2 = await a.attestationsDuJour({ db, stripe, bucket, envoyerMail, mail, numero: 'SAP123456789', maintenant: maintenant + 86400e3, logger: { error() {} } });
  assert.strictEqual(r2.envoyees, 0);
  assert.strictEqual(r2.deja, 1);
  assert.deepStrictEqual(r2.sansAdresse, [], 'déjà signalé');
  assert.strictEqual(envois.length, 1);
});

// 28/12 : l'enfant commande avec sa carte, puis met le RIB de son parent. Le client Stripe reste le même.
const adr = (rue, cp, ville) => ({ line1: rue, postal_code: cp, city: ville });
const facture = (id, le, titulaire, montant, plus = {}) => ({ id, customer: 'cus_1', customer_name: 'Paul Martin', customer_email: 'paul@exemple.fr',
  created: paris(le) / 1000, status: 'paid', status_transitions: { paid_at: paris(le) / 1000 }, subscription_details: { metadata: { fid: 'F1' } },
  charge: { billing_details: titulaire }, lines: { data: [{ description: 'Papote', amount: montant }] }, ...plus });
const PAUL = { name: 'Paul Martin', address: adr('1 rue de Lyon', '69006', 'Lyon') };
const JEANNE = { name: 'Mme Jeanne MARTIN', address: adr('3 rue des Lilas', '07160', 'Le Cheylard') };

async function jouer({ factures, client, remboursements = [], docs = {}, le = '2028-01-10T06:00:00+01:00' }) {
  const db = { doc: (c) => ({ get: async () => ({ exists: c in docs, get: (k) => (docs[c] || {})[k] }), set: async (v) => { docs[c] = { ...(docs[c] || {}), ...v }; } }) };
  const liste = (items) => ({ async *[Symbol.asyncIterator]() { yield* items; } });
  const demandes = []; const envois = []; const pdfs = [];
  const bilan = await a.attestationsDuJour({ db, mail, numero: 'SAP123456789', maintenant: paris(le), logger: { error() {} },
    stripe: { invoices: { list: (p) => { demandes.push(p); return liste(factures); } }, refunds: { list: () => liste(remboursements) }, customers: { retrieve: async () => client } },
    bucket: { name: 'b', file: () => ({ save: async (buf) => pdfs.push(buf.toString('latin1')) }) },
    envoyerMail: async (adresse, m) => envois.push({ adresse, texte: m.text }) });
  return { bilan, docs, envois, pdfs, demandes };
}

test('Attestations : carte de l\'enfant puis RIB du parent, chacun la sienne, à son nom et à son adresse', async () => {
  const factures = [
    facture('in_1', '2027-04-20T10:00:00+02:00', PAUL, 6000),
    facture('in_2', '2027-06-01T10:00:00+02:00', JEANNE, 2990),
    facture('in_3', '2027-07-01T10:00:00+02:00', JEANNE, 2990),
  ];
  // Que la fiche du client Stripe soit restée au nom de l'enfant ou soit passée à celui du parent, le résultat est le même.
  for (const client of [{ ...PAUL, email: 'paul@exemple.fr' }, { ...JEANNE, email: 'paul@exemple.fr' }]) {
    const { bilan, docs, envois, pdfs, demandes } = await jouer({ factures, client });
    assert.deepStrictEqual(demandes[0].expand, ['data.charge'], 'le titulaire du paiement est demandé à Stripe');
    assert.strictEqual(bilan.envoyees, 2);
    const par = Object.fromEntries(Object.values(docs).filter((d) => d.statut === 'envoyee').map((d) => [d.nom, d.centimes]));
    assert.deepStrictEqual(par, { 'Paul Martin': 6000, 'Mme Jeanne MARTIN': 5980 });
    const deJeanne = pdfs.find((p) => p.includes('Mme Jeanne MARTIN'));
    assert.ok(deJeanne.includes('59,80') && deJeanne.includes('07160 Le Cheylard'));
    assert.ok(!deJeanne.includes('Paul') && !deJeanne.includes('1 rue de Lyon'), 'rien de l\'enfant');
    assert.ok(envois.every((e) => e.adresse === 'paul@exemple.fr'), 'les deux à celui qui gère');
    assert.ok(envois.some((e) => /au nom de Mme Jeanne MARTIN/.test(e.texte)));
    const suite = await jouer({ factures, client: { ...JEANNE, email: 'paul@exemple.fr' }, docs, le: '2028-02-10T06:00:00+01:00' });
    assert.deepStrictEqual([suite.bilan.envoyees, suite.bilan.deja], [0, 2], 'le lendemain, ou après un changement de fiche : rien ne repart');
  }
});

test('Attestations : parent sans adresse, jamais celle de l\'enfant ; elle part une fois la fiche complétée', async () => {
  const factures = [facture('in_2', '2027-06-01T10:00:00+02:00', { name: 'Jeanne Martin' }, 2990)];
  const { bilan, docs, envois } = await jouer({ factures, client: { ...PAUL, email: 'paul@exemple.fr' } });
  assert.deepStrictEqual(bilan.sansAdresse, ['cus_1 (Jeanne Martin)']);
  assert.strictEqual(envois.length, 0);
  const r = await jouer({ factures, client: { ...JEANNE, email: 'paul@exemple.fr' }, docs });
  assert.strictEqual(r.bilan.envoyees, 1);
  assert.strictEqual(docs['attestations/2027_cus_1'].statut, 'envoyee');
});

test('Attestations : « Payer à la place », l\'ancien payeur garde les siennes, à son adresse e-mail', async () => {
  const LEA = { name: 'Léa Martin', address: adr('9 quai Perrache', '69002', 'Lyon') };
  const { docs, envois } = await jouer({
    factures: [facture('in_1', '2027-04-20T10:00:00+02:00', PAUL, 2990), facture('in_2', '2027-06-01T10:00:00+02:00', LEA, 2990, { customer_name: 'Léa Martin', customer_email: 'lea@exemple.fr' })],
    client: { ...LEA, email: 'lea@exemple.fr' } });
  assert.deepStrictEqual(Object.values(docs).filter((d) => d.nom).map((d) => [d.nom, d.email]).sort(), [['Léa Martin', 'lea@exemple.fr'], ['Paul Martin', 'paul@exemple.fr']]);
  assert.deepStrictEqual(envois.map((e) => e.adresse).sort(), ['lea@exemple.fr', 'paul@exemple.fr']);
});

test('Attestations : le même nom écrit autrement ne coupe pas en deux ; un remboursement touche celui qui avait payé', async () => {
  const autre = { name: 'MARTIN Paul', address: PAUL.address };
  const un = await jouer({ factures: [facture('in_1', '2027-04-20T10:00:00+02:00', PAUL, 6000), facture('in_2', '2027-06-01T10:00:00+02:00', autre, 2990)], client: { ...PAUL, email: 'p@exemple.fr' } });
  assert.strictEqual(un.bilan.envoyees, 1);
  assert.strictEqual(un.docs['attestations/2027_cus_1'].centimes, 8990);
  const deux = await jouer({
    factures: [facture('in_1', '2027-04-20T10:00:00+02:00', PAUL, 6000), facture('in_2', '2027-06-01T10:00:00+02:00', JEANNE, 2990)], client: { ...PAUL, email: 'p@exemple.fr' },
    remboursements: [{ status: 'succeeded', amount: 6000, created: paris('2027-06-10T10:00:00+02:00') / 1000, charge: { invoice: 'in_1' } }] });
  assert.deepStrictEqual(Object.values(deux.docs).filter((d) => d.nom).map((d) => [d.nom, d.centimes]), [['Mme Jeanne MARTIN', 2990]]);
});

test('Attestations : fiche du client Stripe au nom du titulaire, sans effacer ce qu\'on ne connaît pas', () => {
  assert.deepStrictEqual(a.ficheDuTitulaire({ billing_details: JEANNE }), { name: JEANNE.name, address: JEANNE.address });
  assert.deepStrictEqual(a.ficheDuTitulaire({ billing_details: { name: 'Jeanne', address: { country: 'FR' } } }), { name: 'Jeanne' });
  assert.deepStrictEqual(a.ficheDuTitulaire(null), {});
});
