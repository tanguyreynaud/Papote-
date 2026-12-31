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

test('Attestations : jours de pause retirés de la facture (ligne négative) déduits', () => {
  const factures = [{ id: 'f', client: 'c', payeeLe: paris('2027-05-01T10:00:00+02:00'), lignes: [{ description: 'Papote', montant: 2990 }, { description: 'Jours de pause non comptés : 20 sur 30', montant: -1993 }] }];
  assert.strictEqual(a.montantsParClient({ factures, remboursements: [], annee: 2027 }).c.centimes, 997);
  assert.deepStrictEqual(a.montantsParClient({ factures, remboursements: [{ facture: 'f', montant: 997, le: paris('2027-05-10T10:00:00+02:00') }], annee: 2027 }), {});
});

test('Attestations : remises Stripe déduites de la ligne', () => {
  const f = a.versFacture({ id: 'in_1', customer: 'cus_1', created: 1, status_transitions: { paid_at: 2 }, subscription_details: { metadata: { fid: 'F' } },
    lines: { data: [{ description: 'Mise en service', amount: 6000, discount_amounts: [{ amount: 6000 }] }, { description: 'Papote', amount: 2990 }] } });
  assert.deepStrictEqual(f, { id: 'in_1', client: 'cus_1', payeeLe: 2000, fid: 'F', lignes: [{ description: 'Mise en service', montant: 0 }, { description: 'Papote', montant: 2990 }] });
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

test('Attestations : un nom ou une adresse longs restent dans la page', () => {
  const { StandardFontEmbedder } = require('pdf-lib');
  const nom = 'Marie-Élisabeth de La Rochefoucauld-Montbel Łuczak';
  const lignes = a.contenu({ numero: 'SAP123456789', annee: 2027, centimes: 35880, client: { nom, adresse: [`Résidence ${'Les Jardins du Parc '.repeat(5)}`.trim(), '07160 Le Cheylard'] }, le: paris('2028-01-10T06:00:00+01:00') });
  const brut = a.pdf(lignes).toString('latin1');
  const ecrites = [...brut.matchAll(/\/(F\d) (\d+) Tf 1 0 0 1 60 (-?\d+) Tm \((.*)\) Tj/g)];
  assert.ok(ecrites.length > lignes.length, 'les lignes trop longues sont coupées');
  for (const [, police, taille, y, t] of ecrites) {
    const texte = t.replace(/\\(.)/g, '$1').replace(/\x80/g, '€').replace(/[\x81-\xa0]/g, ' ');
    assert.ok(StandardFontEmbedder.for(police === 'F2' ? 'Helvetica-Bold' : 'Helvetica').widthOfTextAtSize(texte, Number(taille)) <= 475, texte);
    assert.ok(Number(y) > 40, 'tout tient sur la page');
  }
  assert.ok(ecrites.map((l) => l[4]).join(' ').includes('au 31 décembre 2027, pour le service de'), 'aucun mot perdu');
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
    disputes: { list: () => liste([{ id: 'dp_1', status: 'lost', amount: 1000, created: 1800000000, charge: { invoice: 'in_1' } }, { id: 'dp_2', status: 'won', amount: 2990, created: 1800000000, charge: { invoice: 'in_1' } }]) },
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
  assert.deepStrictEqual({ ...r1, erreurs: r1.erreurs }, { annee: 2027, envoyees: 1, deja: 0, sansAdresse: ['cus_sans'], erreurs: [] });
  assert.strictEqual(envois.length, 1);
  assert.strictEqual(envois[0][0], 'j@exemple.fr');
  assert.match(envois[0][1].subject, /attestation fiscale 2027/i);
  assert.match(envois[0][1].text, /19,90 €/, 'paiement repris par la banque : pas attesté');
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

test('Attestations : payé en décembre, rendu début janvier : déduit de l\'année du paiement, et une seule fois', () => {
  const factures = [
    { id: 'in_1', client: 'cus_1', payeeLe: paris('2027-12-20T10:00:00+01:00'), lignes: [{ description: 'Mise en service Papote', montant: 6000 }] },
    { id: 'in_2', client: 'cus_1', payeeLe: paris('2028-02-20T10:00:00+01:00'), lignes: [{ description: 'Papote', montant: 2990 }] },
  ];
  const rendu = (le) => [{ facture: 'in_1', montant: 6000, le: paris(le) }];
  const totaux = (r) => [2027, 2028].map((annee) => (a.montantsParClient({ factures, remboursements: r, annee }).cus_1 || { centimes: 0 }).centimes);
  assert.deepStrictEqual(totaux(rendu('2028-01-05T10:00:00+01:00')), [0, 2990]);
  assert.deepStrictEqual(totaux(rendu('2028-01-20T10:00:00+01:00')), [6000, 0], 'attestation déjà partie : déduit l\'année d\'après');
});

test('Attestations : facture payée des mois après sa date, et contestation d\'un paiement de l\'année d\'avant : comptées', async () => {
  const sec = (iso) => paris(iso) / 1000;
  const f = (id, client, creee, payee) => ({ id, customer: client, created: sec(creee), status: 'paid', status_transitions: { paid_at: sec(payee) }, lines: { data: [{ description: 'Papote', amount: 2990 }] } });
  const factures = [
    f('in_1', 'cus_retard', '2027-09-10T10:00:00+02:00', '2028-02-10T10:00:00+01:00'), // impayé réclamé, réglé en février
    f('in_2', 'cus_conteste', '2027-09-10T10:00:00+02:00', '2027-09-10T10:00:00+02:00'),
    f('in_3', 'cus_conteste', '2028-02-10T10:00:00+01:00', '2028-02-10T10:00:00+01:00'),
    f('in_4', 'cus_conteste', '2028-03-10T10:00:00+01:00', '2028-03-10T10:00:00+01:00'),
  ];
  const liste = (l) => ({ async *[Symbol.asyncIterator]() { yield* l; } });
  const selon = (l) => ({ list: ({ created }) => liste(l.filter((x) => x.created >= created.gte && x.created < created.lt)) });
  const stripe = {
    invoices: selon(factures), refunds: selon([]),
    disputes: selon([{ id: 'dp_1', status: 'lost', amount: 2990, created: sec('2028-01-20T10:00:00+01:00'), charge: { invoice: 'in_2' } }]),
    customers: { retrieve: async (id) => ({ name: id, email: `${id}@exemple.fr`, address: { line1: '3 rue des Lilas', postal_code: '07160', city: 'Le Cheylard' } }) },
  };
  const docs = {};
  const db = { doc: (c) => ({ get: async () => ({ exists: false }), set: async (v) => { docs[c] = v; } }) };
  await a.attestationsDuJour({ db, stripe, bucket: { name: 'b', file: () => ({ save: async () => null }) }, envoyerMail: async () => null, mail, numero: 'SAP123456789', maintenant: paris('2029-01-10T06:00:00+01:00'), logger: { error() {} } });
  assert.strictEqual((docs['attestations/2028_cus_retard'] || {}).centimes, 2990);
  assert.strictEqual(docs['attestations/2028_cus_conteste'].centimes, 2990, 'deux mois payés moins un repris');
});
