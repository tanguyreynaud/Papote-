const test = require('node:test');
const assert = require('node:assert');
const r = require('./reclamation');
const { ecrivable, de, faire } = require('./reclamation-pdf');
const { PDFDocument, StandardFonts } = require('pdf-lib');

const t = (s) => Date.parse(`${s}T10:00:00Z`);
const JOUR = 864e5;
const base = { nom: 'Julie Martin', bareme: 2, formule: 'sim', restitution: { statut: 'echec', avant: t('2027-07-18') } };

test('concernée : prélèvement du matériel refusé ou mois impayés à voir ; jamais une commande offerte ni après un décès', () => {
  assert.ok(r.concernee(base));
  assert.ok(r.concernee({ dette: { statut: 'a-voir' } }));
  assert.ok(!r.concernee({ dette: { statut: 'due' } }));
  assert.ok(!r.concernee({ ...base, offerte: true }));
  assert.ok(!r.concernee({ ...base, motif: 'deces' }));
  assert.ok(!r.concernee({ restitution: { statut: 'attendue' } }));
});

test('matériel : le prix accepté à la commande (200 € ou l\'ancien 150 €), moins ce qui est déjà gardé ; ce qui manque au retour', () => {
  assert.strictEqual(r.materiel(base).montant, 20000);
  assert.strictEqual(r.materiel({ ...base, bareme: undefined }).montant, 15000);
  assert.strictEqual(r.materiel({ ...base, restitution: { ...base.restitution, retenue: 6000 } }).montant, 14000);
  const manque = r.materiel({ ...base, restitution: { statut: 'echec', recueLe: t('2027-07-20'), manquants: ['chargeur', 'cable'], montant: 1000, retenue: 0 } });
  assert.deepStrictEqual(manque, { montant: 1000, detail: 'chargeur, câble', rendable: false });
  assert.strictEqual(r.materiel({ dette: { statut: 'a-voir' } }), null);
});

test('plainte seulement si le client garde la tablette : ni rendue, ni volée', () => {
  assert.ok(r.tabletteGardee(base));
  assert.ok(!r.tabletteGardee({ ...base, restitution: { ...base.restitution, recueLe: 1 } }));
  assert.ok(!r.tabletteGardee({ ...base, restitution: { ...base.restitution, vol: true } }));
});

test('à faire : appeler, lettre, silence pendant 15 jours après la réception, puis les suites ; rien une fois envoyé ou fermé', () => {
  const le = t('2027-07-26');
  const avec = (reclamation) => ({ ...base, reclamation });
  assert.strictEqual(r.prochaine(base, le), 'appeler');
  assert.strictEqual(r.prochaine(avec({ appels: [{ le }] }), le), 'lettre');
  assert.strictEqual(r.prochaine(avec({ lettre: { le } }), le + 17 * JOUR), null);
  assert.strictEqual(r.prochaine(avec({ lettre: { le } }), le + 18 * JOUR), 'suites');
  const signee = { le, resultat: 'signee', resultatLe: le + 10 * JOUR };
  assert.strictEqual(r.prochaine(avec({ lettre: signee }), le + 20 * JOUR), null);
  assert.strictEqual(r.prochaine(avec({ lettre: signee }), le + 25 * JOUR), 'suites');
  assert.strictEqual(r.prochaine(avec({ lettre: { le, resultat: 'inconnu' } }), le + JOUR), 'lettre');
  assert.strictEqual(r.prochaine(avec({ lettre: { le }, tribunal: { le } }), le + 90 * JOUR), null);
  assert.strictEqual(r.prochaine(avec({ ferme: { le } }), le), null);
});

test('avis sur le tribunal : bonne adresse et carte expirée, plutôt oui ; adresse fausse, ou petite somme, plutôt non', () => {
  assert.ok(r.avis({ rec: { lettre: { resultat: 'signee' } }, refus: 'expired_card', moisPayes: 3, total: 23690 }).oui);
  assert.ok(!r.avis({ rec: { lettre: { resultat: 'inconnu' } }, refus: 'expired_card', moisPayes: 3, total: 23690 }).oui);
  assert.ok(!r.avis({ rec: {}, refus: 'insufficient_funds', moisPayes: 0, total: 23690 }).oui);
  assert.ok(!r.avis({ rec: { lettre: { resultat: 'signee' } }, refus: 'expired_card', moisPayes: 3, total: 1000 }).oui);
});

test('adresse : celle de la commande, celle de Stripe si le payeur a changé, celle corrigée dans l\'admin avant tout', () => {
  const facturation = { adresse: { line1: '12 rue des Lilas', postal_code: '07000', city: 'Privas' } };
  const client = { address: { line1: '3 place du Pont', postal_code: '69007', city: 'Lyon' } };
  assert.strictEqual(r.destinataire({ ...base, facturation }, client).ville, 'Privas');
  assert.strictEqual(r.destinataire({ ...base, facturation, payeurs: [{}] }, client).ville, 'Lyon');
  assert.strictEqual(r.destinataire({ ...base, facturation, reclamation: { adresse: { nom: 'Martin', ville: 'Nice' } } }, client).ville, 'Nice');
  assert.deepStrictEqual([r.destinataire(base, null).prenom, r.destinataire(base, null).nom], ['Julie', 'Martin']);
  assert.ok(!r.adresseComplete(r.destinataire(base, null)));
});

test('textes : lettres hors alphabet remplacées, « d\'Annecy », « du Mans »', async () => {
  const police = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
  assert.strictEqual(ecrivable(police, 'Łukasz Ionuț Œuvré 1 000 €'), 'Lukasz Ionut Œuvré 1 000 €');
  assert.deepStrictEqual(['Annecy', 'Le Mans', 'Privas', 'Les Sables-d\'Olonne'].map(de), ['d\'Annecy', 'du Mans', 'de Privas', 'des Sables-d\'Olonne']);
});

test('papiers : une page pour les lettres, le formulaire officiel (5 pages) et sa feuille jointe pour le tribunal', async () => {
  const le = t('2027-08-25');
  const d = { id: 'sub_1', c: { ...base, code: 'K7MD4RXP', email: 'julie@exemple.fr', creeLe: t('2027-01-05') }, rec: { villeTribunal: 'Privas', lettre: { le: t('2027-07-26') } },
    mois: [{ montant: 2990, numero: 'P-1', le: t('2027-05-12'), du: null, au: null }], totalMois: 2990, materiel: r.materiel(base), total: 22990, gardee: true, tablette: null, finLe: null,
    adresse: { prenom: 'Julie', nom: 'Martin', ligne1: '12 rue des Lilas', ligne2: '', cp: '07000', ville: 'Privas' } };
  const pages = async (q, x = d) => (await PDFDocument.load(await faire(q, x, le))).getPageCount();
  assert.strictEqual(await pages('lettre'), 1);
  assert.strictEqual(await pages('plainte'), 1);
  assert.strictEqual(await pages('tribunal'), 6);
  // Aucun mois dû, ou seulement des mois dus : les papiers se font aussi.
  assert.strictEqual(await pages('lettre', { ...d, mois: [], totalMois: 0, total: 20000 }), 1);
  assert.strictEqual(await pages('tribunal', { ...d, materiel: null, gardee: false, total: 2990 }), 6);
});
