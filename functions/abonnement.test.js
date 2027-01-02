const test = require('node:test');
const assert = require('node:assert');
const a = require('./abonnement');

const JOUR = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 9, 8);

test('famille sans champ abonnement : active', () => {
  assert.strictEqual(a.estActif(undefined), true);
  assert.strictEqual(a.estActif({}), true);
});

test('statuts actifs et bloqués', () => {
  for (const s of ['offert', 'actif', 'impaye']) assert.strictEqual(a.estActif({ statut: s }), true, s);
  for (const s of ['suspendu', 'resilie', 'aucun']) assert.strictEqual(a.estActif({ statut: s }), false, s);
});

test('paiement réussi : actif, sans délai de grâce', () => {
  assert.deepStrictEqual(a.statutDepuisStripe('active', { statut: 'suspendu', graceJusqua: T0 }, T0),
    { statut: 'actif', graceJusqua: null });
});

test('premier retard : impayé avec 7 jours de grâce', () => {
  const r = a.statutDepuisStripe('past_due', { statut: 'actif' }, T0);
  assert.strictEqual(r.statut, 'impaye');
  assert.strictEqual(r.graceJusqua, T0 + 7 * JOUR);
});

test('retard qui se prolonge : le délai ne repart pas de zéro', () => {
  const actuel = { statut: 'impaye', graceJusqua: T0 + 2 * JOUR };
  const r = a.statutDepuisStripe('past_due', actuel, T0);
  assert.deepStrictEqual(r, { statut: 'impaye', graceJusqua: T0 + 2 * JOUR });
});

test('retard après la fin du délai : suspendu', () => {
  const actuel = { statut: 'suspendu', graceJusqua: T0 - JOUR };
  assert.strictEqual(a.statutDepuisStripe('past_due', actuel, T0).statut, 'suspendu');
});

test('relances de Stripe finies (unpaid) : les 7 jours de grâce comptent quand même', () => {
  // SEPA refusé : « unpaid » tout de suite chez Stripe (vrai Stripe de test, 22/12).
  assert.deepStrictEqual(a.statutDepuisStripe('unpaid', { statut: 'actif' }, T0), { statut: 'impaye', graceJusqua: T0 + 7 * JOUR });
  assert.deepStrictEqual(a.statutDepuisStripe('unpaid', { statut: 'impaye', graceJusqua: T0 + JOUR }, T0), { statut: 'impaye', graceJusqua: T0 + JOUR });
  assert.strictEqual(a.statutDepuisStripe('unpaid', { statut: 'impaye', graceJusqua: T0 - JOUR }, T0).statut, 'suspendu');
  assert.strictEqual(a.statutDepuisStripe('unpaid', { statut: 'suspendu', graceJusqua: T0 - JOUR }, T0).statut, 'suspendu');
  assert.strictEqual(a.statutDepuisStripe('unpaid', { statut: 'suspendu' }, T0).statut, 'suspendu');
  assert.strictEqual(a.statutDepuisStripe('past_due', { statut: 'suspendu' }, T0).statut, 'suspendu');
});

test('résiliation, premier paiement en attente', () => {
  assert.strictEqual(a.statutDepuisStripe('canceled', null, T0).statut, 'resilie');
  assert.strictEqual(a.statutDepuisStripe('incomplete', null, T0).statut, 'aucun');
});

test('fin du délai de grâce', () => {
  assert.strictEqual(a.graceDepassee({ statut: 'impaye', graceJusqua: T0 - 1 }, T0), true);
  assert.strictEqual(a.graceDepassee({ statut: 'impaye', graceJusqua: T0 + 1 }, T0), false);
  assert.strictEqual(a.graceDepassee({ statut: 'actif' }, T0), false);
});

test('une famille offerte ne change jamais', () => {
  assert.strictEqual(a.peutModifier({ statut: 'offert' }), false);
  assert.strictEqual(a.peutModifier({ statut: 'actif' }), true);
  assert.strictEqual(a.peutModifier(undefined), true);
});

test('formules', () => {
  assert.strictEqual(a.formuleValide('wifi', 'incluse'), true);
  assert.strictEqual(a.formuleValide('sim', 'incluse'), true);
  assert.strictEqual(a.formuleValide('sim', 'achetee'), false);
  assert.strictEqual(a.formuleValide('4g', 'incluse'), false);
});

test('offre unique : tout compris avec la carte SIM, même depuis un ancien lien Wi-Fi', () => {
  assert.strictEqual(a.formuleVendue('sim', 'incluse'), 'sim');
  assert.strictEqual(a.formuleVendue('wifi', 'incluse'), 'sim');
  assert.strictEqual(a.formuleVendue(undefined), 'sim');
  assert.strictEqual(a.formuleVendue('', 'incluse'), 'sim');
  assert.strictEqual(a.formuleVendue('sim', 'achetee'), null);
  assert.strictEqual(a.formuleVendue('4g', 'incluse'), null);
});

test('offre sur la box : vendue seulement quand le site l\'ouvre, jamais par un simple lien', () => {
  assert.strictEqual(a.formuleVendue('wifi', 'incluse', { box: true }), 'wifi');
  assert.strictEqual(a.formuleVendue('wifi', 'incluse', { box: false }), 'sim');
  assert.strictEqual(a.formuleVendue('sim', 'incluse', { box: true }), 'sim');
  assert.strictEqual(a.formuleVendue(undefined, 'incluse', { box: true }), 'sim');
  assert.strictEqual(a.formuleVendue('wifi', 'achetee', { box: true }), null);
  assert.strictEqual(a.payeurAnnonce('proche'), 'proche');
  assert.strictEqual(a.payeurAnnonce('aidant'), 'aidant');
  assert.strictEqual(a.payeurAnnonce('moi'), 'moi');
  assert.strictEqual(a.payeurAnnonce('<script>'), null);
  assert.strictEqual(a.payeurAnnonce(undefined), null);
});

test('résiliation sans engagement : à la fin du mois payé', () => {
  const periode = T0 + 10 * JOUR;
  assert.strictEqual(a.dateResiliation(periode, T0), periode);
  assert.strictEqual(a.dateResiliation(null, T0), T0);
});

test('rien prélevé avant la réception : date de premier prélèvement d\'après le délai annoncé, jamais d\'« essai gratuit »', () => {
  // Une semaine de plus depuis l'offre unique (ligne SIM ouverte à la commande).
  assert.strictEqual(a.premierPrelevementMs('stock', T0), T0 + 37 * JOUR);
  assert.strictEqual(a.premierPrelevementMs('long', T0), T0 + 37 * JOUR, 'un seul délai annoncé, quel que soit le stock');
  assert.strictEqual(a.premierPrelevementMs('stock', T0, { dejaInstallee: true }), T0 + 30 * JOUR);
  // Abonnement Stripe : trial recalé à l'envoi, ou date de départ pas encore atteinte, sinon rien.
  assert.strictEqual(a.premierPrelevementDe({ status: 'trialing', trial_end: (T0 + JOUR) / 1000 }, T0), T0 + JOUR);
  assert.strictEqual(a.premierPrelevementDe({ status: 'active', billing_cycle_anchor: (T0 + JOUR) / 1000 }, T0), T0 + JOUR);
  assert.strictEqual(a.premierPrelevementDe({ status: 'active', billing_cycle_anchor: (T0 - JOUR) / 1000 }, T0), null);
  assert.strictEqual(a.premierPrelevementDe({ status: 'past_due', billing_cycle_anchor: (T0 + JOUR) / 1000 }, T0), null);
  assert.strictEqual(a.premierPrelevementDe(null, T0), null);
});

test('tablette incluse non rendue : pénalité après 30 jours', () => {
  assert.strictEqual(a.limiteRestitution(T0), T0 + 30 * JOUR);
  assert.strictEqual(a.limiteRestitution(T0, { deces: false }), T0 + 30 * JOUR);
  assert.strictEqual(a.limiteRestitution(T0, { deces: true }), T0 + 60 * JOUR, 'après un décès : 60 jours');
  assert.strictEqual(a.restitutionEchue({ statut: 'attendue', avant: T0 - 1 }, T0), true);
  assert.strictEqual(a.restitutionEchue({ statut: 'attendue', avant: T0 + JOUR }, T0), false);
  assert.strictEqual(a.restitutionEchue({ statut: 'rendue', avant: T0 - 1 }, T0), false);
  assert.strictEqual(a.restitutionEchue({ statut: 'facturee', avant: T0 - 1 }, T0), false);
});

test('code de commande', () => {
  const code = a.nouveauCode();
  assert.strictEqual(code.length, 8);
  assert.strictEqual(a.normaliserCode(code), code);
  assert.strictEqual(a.normaliserCode(' abcd-efgh '), 'ABCDEFGH');
  assert.strictEqual(a.normaliserCode('ABCD-EFG0'), null);
  assert.strictEqual(a.normaliserCode('ABC'), null);
  assert.strictEqual(a.afficherCode('ABCDEFGH'), 'ABCD-EFGH');
});

test('rétractation : toujours possible avant l\'envoi', () => {
  assert.strictEqual(a.retractationPossible({ expedition: 'a-preparer', creeLe: T0 - 60 * JOUR }, T0), true);
});

test('rétractation : paiement SEPA en attente = tablette pas partie, rien à rendre', () => {
  const c = { expedition: 'paiement-en-attente', creeLe: T0 - 60 * JOUR };
  assert.strictEqual(a.materielParti(c), false);
  assert.strictEqual(a.retractationPossible(c, T0), true);
});

test('rétractation : commande déjà annulée, plus rien à annuler', () => {
  assert.strictEqual(a.retractationPossible({ expedition: 'annulee', creeLe: T0 }, T0 + JOUR), false);
});

test('matériel parti : seulement une fois la tablette envoyée', () => {
  assert.strictEqual(a.materielParti({ expedition: 'a-preparer' }), false);
  assert.strictEqual(a.materielParti({ expedition: 'annulee' }), false);
  assert.strictEqual(a.materielParti({ expedition: 'annulee', envoyeeLe: T0 }), true);
  assert.strictEqual(a.materielParti({ expedition: 'envoyee' }), true);
  assert.strictEqual(a.materielParti(null), false);
});

test('rétractation : 30 jours après la réception estimée (envoi + 3 jours)', () => {
  const c = { expedition: 'envoyee', creeLe: T0, envoyeeLe: T0 + 2 * JOUR };
  assert.strictEqual(a.limiteRetractation(T0, T0 + 2 * JOUR), T0 + 35 * JOUR);
  assert.strictEqual(a.retractationPossible(c, T0 + 35 * JOUR), true);
  assert.strictEqual(a.retractationPossible(c, T0 + 35 * JOUR + 1), false);
});

test('rétractation : 30 jours après la vraie réception quand elle est connue', () => {
  const c = { expedition: 'envoyee', creeLe: T0, envoyeeLe: T0 + 2 * JOUR, preparation: { recuLe: T0 + 9 * JOUR } };
  assert.strictEqual(a.limiteRetractation(T0, T0 + 2 * JOUR, T0 + 9 * JOUR), T0 + 39 * JOUR);
  assert.strictEqual(a.receptionDe(c), T0 + 9 * JOUR);
  assert.strictEqual(a.retractationPossible(c, T0 + 39 * JOUR), true);
  assert.strictEqual(a.retractationPossible(c, T0 + 39 * JOUR + 1), false);
  assert.strictEqual(a.receptionDe({ expedition: 'envoyee' }), null);
});

test('mauvais payeur : contestation, impayés, matériel', () => {
  assert.deepStrictEqual(a.raisonsMauvaisPayeur({ expedition: 'envoyee' }, 'actif'), []);
  assert.deepStrictEqual(a.raisonsMauvaisPayeur({ contestations: [{ montant: 2000 }] }, null), ['prélèvement contesté à la banque']);
  assert.deepStrictEqual(a.raisonsMauvaisPayeur({ restitution: { statut: 'facturee' }, dernierMois: { statut: 'echec' } }, 'suspendu'),
    ['dernier mois impayé', 'matériel jamais rendu', 'abonnement impayé']);
  assert.deepStrictEqual(a.raisonsMauvaisPayeur(null, null), []);
});

test('rétractation : une seule fois', () => {
  assert.strictEqual(a.retractationPossible({ expedition: 'a-preparer', retractation: { le: T0 } }, T0), false);
  assert.strictEqual(a.retractationPossible(null, T0), false);
});

test('rappel de restitution : une fois, dans les 7 derniers jours', () => {
  const r = { statut: 'attendue', avant: T0 + 10 * JOUR };
  assert.strictEqual(a.rappelRestitutionDu(r, T0), false);
  assert.strictEqual(a.rappelRestitutionDu(r, T0 + 3 * JOUR), true);
  assert.strictEqual(a.rappelRestitutionDu({ ...r, rappelLe: T0 }, T0 + 3 * JOUR), false);
  assert.strictEqual(a.rappelRestitutionDu(r, T0 + 10 * JOUR), false);
  assert.strictEqual(a.rappelRestitutionDu({ ...r, statut: 'rendue' }, T0 + 3 * JOUR), false);
});

test('matériel non rendu : prix par élément, plafonné au matériel prêté', () => {
  // Ancienne commande « wifi » : pas de carte SIM prêtée, 140 €.
  assert.strictEqual(a.penaliteRestitution({ formule: 'wifi' }), 14000);
  // Carte SIM non rendue : 10 € de plus (Tanguy, 09/12). Plus d'enceinte (Tanguy, 27/11) : une ancienne commande
  // marquée enceinteFournie reste à 150 €.
  assert.strictEqual(a.penaliteRestitution({ formule: 'sim' }), 15000);
  assert.strictEqual(a.penaliteRestitution({ formule: 'sim', enceinteFournie: true }), 15000);
  assert.strictEqual(a.montantManquants({ formule: 'sim' }, ['sim']), 1000);
  assert.strictEqual(a.montantManquants({ formule: 'wifi' }, ['sim']), 0, 'pas de carte SIM prêtée, rien à facturer');
  assert.strictEqual(a.montantManquants({ formule: 'wifi' }, ['chargeur']), 500);
  assert.strictEqual(a.montantManquants({}, ['enceinte', 'chargeur', 'chargeur']), 500);
  assert.strictEqual(a.montantManquants({}, ['chargeur', 'cable']), 1000, 'les deux : 10 €, comme avant');
  assert.strictEqual(a.montantManquants({ enceinteFournie: true }, ['enceinte']), 0);
  assert.strictEqual(a.montantManquants({ enceinteFournie: true }, []), 0);
});

test('reprise d\'un abonnement résilié : rien à annuler (pas de mise en service)', () => {
  assert.strictEqual(a.retractationPossible({ expedition: 'envoyee', creeLe: T0, envoyeeLe: T0, reprise: true }, T0 + JOUR), false);
  assert.strictEqual(a.retractationPossible({ expedition: 'envoyee', creeLe: T0, envoyeeLe: T0 }, T0 + JOUR), true);
});

test('famille suspendue depuis plus de 30 jours : retour de la tablette à demander', () => {
  assert.strictEqual(a.suspendueDepuisTrop({ statut: 'suspendu', suspenduLe: T0 - 31 * JOUR }, T0), true);
  assert.strictEqual(a.suspendueDepuisTrop({ statut: 'suspendu', suspenduLe: T0 - 29 * JOUR }, T0), false);
  // Anciennes familles sans suspenduLe : la date de mise à jour fait foi.
  assert.strictEqual(a.suspendueDepuisTrop({ statut: 'suspendu', majLe: T0 - 40 * JOUR }, T0), true);
  assert.strictEqual(a.suspendueDepuisTrop({ statut: 'impaye', suspenduLe: T0 - 40 * JOUR }, T0), false);
  assert.strictEqual(a.suspendueDepuisTrop(undefined, T0), false);
});

test('installation finie sans commande : 48 h de tolérance avant la pause', () => {
  assert.ok(a.TOLERANCE_INSTALLATION_MS === 48 * 3600e3);
  assert.strictEqual(a.toleranceDepassee({ statut: 'installation', toleranceJusqua: T0 - 1 }, T0), true);
  assert.strictEqual(a.toleranceDepassee({ statut: 'installation', toleranceJusqua: T0 + 1 }, T0), false);
  // Installation en cours (pas de tolérance posée) : rien ne change.
  assert.strictEqual(a.toleranceDepassee({ statut: 'installation' }, T0), false);
  assert.strictEqual(a.toleranceDepassee({ statut: 'aucun', toleranceJusqua: T0 - 1 }, T0), false);
});

test('qui prévenir quand le paiement échoue : une fois par épisode', () => {
  assert.strictEqual(a.avisPaiement({ statut: 'actif' }, 'impaye'), 'impaye');
  assert.strictEqual(a.avisPaiement({ statut: 'impaye' }, 'impaye'), null);
  assert.strictEqual(a.avisPaiement({ statut: 'impaye' }, 'suspendu'), 'suspendu');
  assert.strictEqual(a.avisPaiement({ statut: 'suspendu' }, 'suspendu'), null);
  assert.strictEqual(a.avisPaiement({ statut: 'suspendu' }, 'actif'), null);
  assert.strictEqual(a.avisPaiement(undefined, 'impaye'), 'impaye');
});

test('factures montrées à la famille : payées et à payer, sans brouillon ni annulée', () => {
  const base = { id: 'in_1', number: 'PAP-0001', created: 1761000000, amount_paid: 6000, amount_due: 6000, invoice_pdf: 'https://pdf', hosted_invoice_url: 'https://page' };
  assert.deepStrictEqual(a.factureClient({ ...base, status: 'paid' }), {
    id: 'in_1', numero: 'PAP-0001', le: 1761000000000, montant: 6000, statut: 'payee', pdf: 'https://pdf', page: 'https://page',
  });
  assert.strictEqual(a.factureClient({ ...base, status: 'open', amount_due: 2000 }).statut, 'a-payer');
  assert.strictEqual(a.factureClient({ ...base, status: 'open', amount_due: 2000 }).montant, 2000);
  assert.strictEqual(a.factureClient({ ...base, status: 'paid', paid_out_of_band: true, amount_paid: 0, amount_due: 20000 }).montant, 20000);
  assert.strictEqual(a.factureClient({ ...base, status: 'draft' }), null);
  assert.strictEqual(a.factureClient({ ...base, status: 'void' }), null);
});

test('garderAbonnementActuel : une deuxième commande ne remplace pas un abonnement en cours', () => {
  const actuel = { statut: 'actif', stripeSubscriptionId: 'sub_A' };
  assert.equal(a.garderAbonnementActuel(actuel, 'sub_B', 'active'), true);
  assert.equal(a.garderAbonnementActuel(actuel, 'sub_B', 'past_due'), true);
  // L'ancien est fini chez Stripe : le nouveau prend sa place (réabonnement après résiliation).
  assert.equal(a.garderAbonnementActuel(actuel, 'sub_B', 'canceled'), false);
  assert.equal(a.garderAbonnementActuel(actuel, 'sub_B', null), false);
  // Même abonnement, ou famille sans abonnement : rien à garder.
  assert.equal(a.garderAbonnementActuel(actuel, 'sub_A', 'active'), false);
  assert.equal(a.garderAbonnementActuel(null, 'sub_B', 'active'), false);
});

test('reprise malgré un retour : seulement Papote, retour anticipé encore attendu, sans main propre (02/11)', () => {
  assert.strictEqual(a.reprisePossible(null, false), true);
  assert.strictEqual(a.reprisePossible(undefined, true), true);
  assert.strictEqual(a.reprisePossible({ statut: 'attendue', anticipe: true }, true), true);
  assert.strictEqual(a.reprisePossible({ statut: 'attendue', anticipe: true }, false), false, 'la famille écrit à Papote');
  assert.strictEqual(a.reprisePossible({ statut: 'attendue' }, true), false, 'abonnement fini : retour normal');
  assert.strictEqual(a.reprisePossible({ statut: 'attendue', anticipe: true, mainPropreLe: 1 }, true), false);
  assert.strictEqual(a.reprisePossible({ statut: 'echec', anticipe: true }, true), false);
  assert.strictEqual(a.reprisePossible({ statut: 'rendue', anticipe: true }, true), false);
});

test('SEPA : moyen noté depuis le type Stripe (Link = carte)', () => {
  assert.strictEqual(a.moyenDe('card'), 'carte');
  assert.strictEqual(a.moyenDe('link'), 'carte');
  assert.strictEqual(a.moyenDe('sepa_debit'), 'sepa');
  assert.strictEqual(a.moyenDe('paypal'), 'paypal');
  assert.strictEqual(a.moyenDe(undefined), null);
});

test('SEPA : encart et e-mails 15 jours après le premier prélèvement par carte, relance unique à +30 jours (10/11)', () => {
  const fam = (paiement, abonnement = { statut: 'actif' }) => ({ paiement, abonnement });
  const carte = { moyen: 'carte', premierLe: T0 };
  // Avant J+15 : rien.
  assert.strictEqual(a.sepaPropose(fam(carte), T0 + 14 * JOUR), false);
  assert.strictEqual(a.mailSepaDu(fam(carte), T0 + 14 * JOUR), null);
  // J+15 : encart et premier e-mail.
  assert.strictEqual(a.sepaPropose(fam(carte), T0 + 15 * JOUR), true);
  assert.strictEqual(a.mailSepaDu(fam(carte), T0 + 15 * JOUR), 'mail');
  // Premier e-mail parti : rien avant 30 jours, puis une seule relance.
  const mail = { ...carte, sepaMailLe: T0 + 15 * JOUR };
  assert.strictEqual(a.mailSepaDu(fam(mail), T0 + 44 * JOUR), null);
  assert.strictEqual(a.mailSepaDu(fam(mail), T0 + 45 * JOUR), 'relance');
  assert.strictEqual(a.mailSepaDu(fam({ ...mail, sepaRelanceLe: T0 + 45 * JOUR }), T0 + 400 * JOUR), null);
  // L'encart reste tant que la famille paie par carte (il se masque 7 jours côté appli).
  assert.strictEqual(a.sepaPropose(fam({ ...mail, sepaRelanceLe: T0 + 45 * JOUR }), T0 + 400 * JOUR), true);
  // Firestore Timestamp accepté.
  assert.strictEqual(a.mailSepaDu(fam({ moyen: 'carte', premierLe: { toMillis: () => T0 } }), T0 + 15 * JOUR), 'mail');
});

test('SEPA sans attendre (Tanguy, 29/12) : carte refusée puis réglée, carte qui expire', () => {
  const fam = (paiement, statut = 'actif') => ({ paiement: { moyen: 'carte', ...paiement }, abonnement: { statut } });
  // Refus : rien tant que le retard n'est pas réglé, puis un seul e-mail, sans attendre les 15 jours.
  const refus = { premierLe: T0, refusLe: T0 };
  assert.strictEqual(a.sepaRaison(fam(refus, 'impaye'), T0 + JOUR), null);
  assert.strictEqual(a.mailSepaDu(fam(refus), T0 + JOUR), 'refus');
  const envoye = { ...refus, sepaRefusMailLe: T0 + JOUR, sepaMailLe: T0 + JOUR };
  assert.strictEqual(a.sepaRaison(fam(envoye), T0 + 2 * JOUR), 'refus');
  assert.strictEqual(a.mailSepaDu(fam(envoye), T0 + 20 * JOUR), null);
  assert.strictEqual(a.mailSepaDu(fam(envoye), T0 + 31 * JOUR), 'relance');
  assert.strictEqual(a.mailSepaDu(fam({ ...envoye, refusLe: T0 + 60 * JOUR }), T0 + 61 * JOUR), 'refus', 'un nouveau refus');
  // Relance déjà due : pas le lendemain de l'e-mail « réglé ».
  assert.strictEqual(a.mailSepaDu(fam({ premierLe: T0, sepaMailLe: T0 + 15 * JOUR, refusLe: T0 + 60 * JOUR, sepaRefusMailLe: T0 + 61 * JOUR }), T0 + 62 * JOUR), null);
  // Carte valable jusqu'à fin janvier 2027.
  const le = (m, j) => Date.UTC(2027, m - 1, j);
  const exp = { premierLe: Date.UTC(2026, 11, 28), carteExpire: '2027-01' };
  assert.strictEqual(a.sepaRaison(fam(exp), le(1, 1)), null);
  assert.strictEqual(a.mailSepaDu(fam(exp), le(1, 3)), 'expire');
  assert.strictEqual(a.mailSepaDu(fam({ ...exp, sepaExpireMail: '2027-01', sepaExpireMailLe: le(1, 3), sepaMailLe: le(1, 3) }), le(1, 13)), null);
  assert.strictEqual(a.sepaRaison(fam({ ...exp }), le(2, 10)), 'expire');
  assert.strictEqual(a.sepaRaison(fam({ ...exp }), le(3, 20)), 'mois');
  assert.strictEqual(a.sepaRaison({ paiement: { moyen: 'sepa', refusLe: T0, carteExpire: '2027-01' }, abonnement: { statut: 'actif' } }, le(1, 20)), null);
  assert.deepStrictEqual(a.moisAVerifier(le(1, 31)), ['2026-11', '2026-12', '2027-01', '2027-02']);
  assert.strictEqual(a.expirationDe({ type: 'card', card: { exp_month: 3, exp_year: 2028 } }), '2028-03');
  assert.strictEqual(a.expirationDe({ type: 'sepa_debit', sepa_debit: {} }), null);
});

test('SEPA : rien pour le SEPA, sans premier prélèvement, en retard, en pause, arrêt prévu ou offerte', () => {
  const tard = T0 + 100 * JOUR;
  const carte = { moyen: 'carte', premierLe: T0 };
  assert.strictEqual(a.sepaPropose({ paiement: { moyen: 'sepa', premierLe: T0 }, abonnement: { statut: 'actif' } }, tard), false);
  assert.strictEqual(a.sepaPropose({ paiement: { moyen: 'carte' }, abonnement: { statut: 'actif' } }, tard), false);
  assert.strictEqual(a.sepaPropose({ abonnement: { statut: 'actif' } }, tard), false);
  for (const statut of ['impaye', 'suspendu', 'resilie', 'offert', 'aucun', 'installation']) {
    assert.strictEqual(a.sepaPropose({ paiement: carte, abonnement: { statut } }, tard), false, statut);
    assert.strictEqual(a.mailSepaDu({ paiement: carte, abonnement: { statut } }, tard), null, statut);
  }
  assert.strictEqual(a.sepaPropose({ paiement: carte, abonnement: { statut: 'actif', resiliationLe: tard } }, tard), false);
  assert.strictEqual(a.sepaPropose({ paiement: carte }, tard), false);
  assert.strictEqual(a.sepaPropose(null, tard), false);
});

test('arrêt automatique (Tanguy, 11/11) : suspendue depuis 30 jours, pas encore arrêtée, avec un abonnement Stripe', () => {
  const base = { statut: 'suspendu', suspenduLe: T0 - 31 * JOUR, stripeSubscriptionId: 'sub_1' };
  assert.strictEqual(a.arretAutomatiqueDu(base, T0), true);
  assert.strictEqual(a.arretAutomatiqueDu({ ...base, suspenduLe: T0 - 29 * JOUR }, T0), false);
  assert.strictEqual(a.arretAutomatiqueDu({ ...base, resiliationLe: T0 + 10 * JOUR }, T0), false, 'déjà arrêtée');
  assert.strictEqual(a.arretAutomatiqueDu({ ...base, stripeSubscriptionId: null }, T0), false);
  assert.strictEqual(a.arretAutomatiqueDu({ ...base, statut: 'offert' }, T0), false);
});

test('remplacement de la tablette (Tanguy, 11/11) : panne gratuite, casse 130 €, perte ou vol 150 € avant le barème 2, offerte jamais', () => {
  assert.strictEqual(a.montantRemplacement('panne', {}), 0);
  assert.strictEqual(a.montantRemplacement('casse', {}), 13000);
  assert.strictEqual(a.montantRemplacement('perte', {}), 15000);
  assert.strictEqual(a.montantRemplacement('vol', {}), 15000);
  assert.strictEqual(a.montantRemplacement('perte', { enceinteFournie: true }), 15000);
  assert.strictEqual(a.montantRemplacement('casse', { offerte: true }), 0);
  assert.strictEqual(a.montantRemplacement('autre', {}), null);
  assert.strictEqual(a.montantRemplacement(undefined, {}), null);
  assert.strictEqual(a.descriptionRemplacement('casse'), 'Papote : tablette cassée, remplacée');
});

test('audit argent 11/11, A4 : premier prélèvement repoussé seulement pour une commande pas encore partie, à moins de 7 jours', () => {
  const c = { expedition: 'a-preparer' };
  assert.strictEqual(a.premierARepousser(c, T0 + 8 * JOUR, T0), null, 'encore loin');
  assert.strictEqual(a.premierARepousser(c, T0 + 6 * JOUR, T0), T0 + 14 * JOUR);
  assert.strictEqual(a.premierARepousser(c, T0 - JOUR, T0), T0 + 14 * JOUR, 'date déjà passée, abonnement encore en essai');
  assert.strictEqual(a.premierARepousser({ expedition: 'paiement-en-attente' }, T0 + JOUR, T0), T0 + 14 * JOUR);
  assert.strictEqual(a.premierARepousser(c, null, T0), null, 'un mois déjà prélevé : rien à repousser');
  for (const expedition of ['envoyee', 'annulee']) assert.strictEqual(a.premierARepousser({ expedition }, T0 + JOUR, T0), null, expedition);
  assert.strictEqual(a.premierARepousser({ ...c, offerte: true }, T0 + JOUR, T0), null);
  // Colis parti, jamais noté reçu (31/12) : pareil pendant les 60 jours où son suivi est lu, puis plus de report.
  const parti = { expedition: 'envoyee', envoyeeLe: T0 - 30 * JOUR };
  assert.strictEqual(a.premierARepousser(parti, T0 + JOUR, T0), T0 + 14 * JOUR);
  assert.strictEqual(a.premierARepousser({ ...parti, envoyeeLe: T0 - 60 * JOUR }, T0 + JOUR, T0), null, 'suivi plus lu');
  assert.strictEqual(a.premierARepousser({ ...parti, preparation: { recuLe: T0 - 25 * JOUR } }, T0 + JOUR, T0), null, 'reçu');
  assert.strictEqual(a.premierARepousser({ ...parti, remise: 'main-propre' }, T0 + JOUR, T0), null, 'remis en main propre');
});

test('audit argent 11/11, A1 : annulation restée en plan, rejouable, verrou de 2 minutes', () => {
  assert.strictEqual(a.retractationARefaire({ retractation: { le: T0 } }), false, 'annulation finie');
  assert.strictEqual(a.retractationARefaire({}), false);
  assert.strictEqual(a.retractationARefaire({ retractation: { enCours: 0 } }), true, 'Stripe a refusé : verrou levé');
  assert.strictEqual(a.retractationOccupee({ retractation: { enCours: 0 } }, T0), false);
  assert.strictEqual(a.retractationOccupee({ retractation: { enCours: T0 - 60e3 } }, T0), true);
  assert.strictEqual(a.retractationOccupee({ retractation: { enCours: T0 - 3 * 60e3 } }, T0), false);
});

test('audit argent 11/11, B3-B4 : contrôle de nuit Stripe ↔ base', () => {
  const vivants = new Set(['sub_annulee', 'sub_retractee', 'sub_stale', 'sub_ok']);
  const hier = T0 - 2 * JOUR;
  const lignes = a.ecartsStripe({
    maintenant: T0, vivants,
    commandes: [
      { id: 'sub_ok', nom: 'Sain', expedition: 'envoyee', statutStripe: 'active' },
      { id: 'sub_annulee', nom: 'Anne', expedition: 'annulee' },
      { id: 'sub_retractee', nom: 'René', expedition: 'envoyee', retractation: { le: hier, enCours: hier } },
      { id: 'sub_stale', nom: 'Stan', expedition: 'envoyee', statutStripe: 'canceled' },
      { id: 'sub_offerte', nom: 'Mamie', offerte: true, expedition: 'annulee' },
      { id: 'sub_mois', nom: 'Moïse', dernierMois: { statut: 'en-cours', le: hier } },
      { id: 'sub_mois2', nom: 'Frais', dernierMois: { statut: 'en-cours', le: T0 - 60e3 } },
      { id: 'sub_140', nom: 'Rendu', restitution: { statut: 'attendue', prelevementTenteLe: hier } },
      { id: 'sub_140ok', nom: 'Facturé', restitution: { statut: 'facturee', prelevementTenteLe: hier } },
      { id: 'sub_casse', nom: 'Casse', remplacement: { statut: 'incertain', le: hier } },
      { id: 'sub_remb', nom: 'Remb', expedition: 'annulee', retractation: { le: hier }, remboursement: { statut: 'en-cours' } },
    ],
    familles: [
      { id: 'f1', nom: 'Mamie Emma', abonnement: { statut: 'actif', stripeSubscriptionId: 'sub_ok' } },
      { id: 'f2', nom: 'Mamie Rose', abonnement: { statut: 'actif', stripeSubscriptionId: 'sub_morte' } },
      { id: 'f3', nom: 'Offerte', abonnement: { statut: 'offert' } },
      { id: 'f4', nom: 'Finie', abonnement: { statut: 'resilie', stripeSubscriptionId: 'sub_morte2' } },
    ],
  });
  const trouve = (motif) => lignes.filter((l) => motif.test(l.texte)).length;
  assert.strictEqual(trouve(/Anne annulée, mais son abonnement Stripe tourne encore/), 1);
  assert.strictEqual(trouve(/René annulée par le client, mais son abonnement Stripe tourne encore/), 1);
  assert.strictEqual(trouve(/Annulation de la commande de René restée en plan/), 1);
  assert.strictEqual(trouve(/Stan notée arrêtée/), 1);
  assert.strictEqual(trouve(/Dernier mois de Moïse/), 1);
  assert.strictEqual(trouve(/Matériel non rendu de Rendu/), 1);
  assert.strictEqual(trouve(/Remplacement payant de Casse/), 1);
  assert.strictEqual(trouve(/Remboursement de Remb resté « en cours »/), 1);
  assert.strictEqual(trouve(/Famille Mamie Rose notée « active »/), 1);
  assert.strictEqual(lignes.length, 9, JSON.stringify(lignes, null, 1));
  assert.deepStrictEqual(a.ecartsStripe({ maintenant: T0, vivants: new Set(), commandes: [], familles: [] }), []);
});

// Passage au vrai compte Stripe (25/12) : une commande d'essai restait « active » pour toujours sans que rien ne le dise.
test('contrôle de nuit : abonnement que Stripe ne connaît pas, service offert encore prélevé', () => {
  const hier = T0 - 2 * JOUR;
  const lignes = a.ecartsStripe({
    maintenant: T0, vivants: new Set(['sub_ok', 'sub_offerte']), connus: new Set(['sub_ok', 'sub_offerte', 'sub_finie']),
    commandes: [
      { id: 'sub_ok', nom: 'Sain', expedition: 'envoyee', statutStripe: 'active', creeLe: hier },
      { id: 'sub_finie', nom: 'Finie', expedition: 'envoyee', statutStripe: 'canceled', restitution: { statut: 'attendue' }, creeLe: hier },
      { id: 'sub_essai', nom: 'Essai', expedition: 'envoyee', statutStripe: 'active', creeLe: hier },
      { id: 'sub_retour', nom: 'Retour', expedition: 'envoyee', statutStripe: 'canceled', restitution: { statut: 'attendue' }, creeLe: hier },
      { id: 'sub_rendue', nom: 'Rendue', expedition: 'envoyee', statutStripe: 'canceled', restitution: { statut: 'rendue' }, creeLe: hier },
      { id: 'sub_annulee', nom: 'Annulée', expedition: 'annulee', statutStripe: 'active', creeLe: hier },
      { id: 'sub_neuve', nom: 'Neuve', expedition: 'a-preparer', statutStripe: 'active', creeLe: T0 - 60e3 },
      { id: 'offerte-1', nom: 'Mamie', offerte: true, expedition: 'envoyee' },
      { id: 'sub_offerte', nom: 'Emma', offerte: true, expedition: 'envoyee' },
    ],
    familles: [{ id: 'f1', nom: 'Essai', abonnement: { statut: 'actif', stripeSubscriptionId: 'sub_essai' } }],
  });
  assert.deepStrictEqual(lignes.map((l) => l.commande), ['sub_essai', 'sub_retour', 'sub_offerte'], JSON.stringify(lignes, null, 1));
  assert.match(lignes[0].texte, /L'abonnement de Essai n'existe pas chez Stripe/);
  assert.match(lignes[2].texte, /Service offert à Emma, mais son abonnement Stripe tourne encore/);
});

// A7 (Tanguy, 12/11) : « Laisser plus de temps ».
test('plus de temps : 15 jours depuis la date prévue, ou depuis aujourd\'hui si elle est passée ; jamais après un prélèvement', () => {
  assert.strictEqual(a.limiteRepoussee(T0 + 5 * JOUR, T0), T0 + 20 * JOUR);
  assert.strictEqual(a.limiteRepoussee(T0 - 2 * JOUR, T0), T0 + 15 * JOUR);
  assert.strictEqual(a.refusPlusDeTemps({ statut: 'attendue', avant: T0 }), '');
  assert.match(a.refusPlusDeTemps({ statut: 'attendue', prelevementTenteLe: T0 }), /en cours/);
  assert.match(a.refusPlusDeTemps({ statut: 'echec' }), /refusé/);
  assert.match(a.refusPlusDeTemps({ statut: 'facturee' }), /Aucune tablette attendue/);
  assert.match(a.refusPlusDeTemps(null), /Aucune tablette attendue/);
});

// A8 (Tanguy, 12/11) : mois offert au-delà de 2 semaines d'hospitalisation.
test('hospitalisation : plus de 14 jours dans le mois qui finit au prélèvement = mois offert, périodes cumulées sans double compte', () => {
  assert.strictEqual(a.moisAvant(Date.UTC(2026, 2, 31)), Date.UTC(2026, 1, 28));
  assert.strictEqual(a.moisAvant(Date.UTC(2026, 0, 15)), Date.UTC(2025, 11, 15));
  const fin = Date.UTC(2026, 10, 30);
  const debut = a.moisAvant(fin);
  const c = (pauses) => ({ hospitalisations: pauses.map(([d, f]) => ({ debut: debut + d * JOUR, fin: debut + f * JOUR })) });
  assert.strictEqual(a.moisOffertHospitalisation(c([[0, 14]]), fin), false, '14 jours tout juste : prélevé');
  assert.strictEqual(a.moisOffertHospitalisation(c([[0, 15]]), fin), true);
  assert.strictEqual(a.moisOffertHospitalisation(c([[2, 9], [20, 28]]), fin), true, '7 + 8 jours');
  assert.strictEqual(a.moisOffertHospitalisation(c([[0, 10], [5, 12]]), fin), false, 'chevauchement compté une fois');
  assert.strictEqual(a.moisOffertHospitalisation(c([[-20, 5]]), fin), false, 'surtout le mois d\'avant');
  // Pause en cours (pause.le ou pause.debut, jusqua) comptée jusqu'à sa date prévue.
  assert.strictEqual(a.moisOffertHospitalisation({ pause: { motif: 'hospitalisation', le: { toMillis: () => debut + 10 * JOUR }, jusqua: { toMillis: () => fin + 10 * JOUR } } }, fin), true);
  assert.strictEqual(a.moisOffertHospitalisation({}, fin), false);
});

// Tanguy, 18/11 : tout responsable gère l'abonnement (résilier, garder, portail Stripe, factures), payeur ou non ;
// un simple proche, non.
test('gestion de l\'abonnement : tout responsable membre, payeur ou non ; jamais un simple proche', () => {
  const fam = { createdBy: 'julie', admins: ['paul'] };
  const actif = { status: 'active' };
  assert.strictEqual(a.peutGererAbonnement(fam, 'julie', actif), true, 'le créateur (qui paie) garde la main');
  assert.strictEqual(a.peutGererAbonnement(fam, 'paul', actif), true, 'un responsable qui ne paie pas aussi');
  assert.strictEqual(a.peutGererAbonnement(fam, 'paul', {}), true, 'fiche ancienne sans statut : active');
  assert.strictEqual(a.peutGererAbonnement(fam, 'marie', actif), false, 'un simple proche, non');
  assert.strictEqual(a.peutGererAbonnement(fam, 'paul', null), false, 'responsable parti de la famille, non');
  assert.strictEqual(a.peutGererAbonnement(fam, 'paul', { status: 'pending' }), false, 'en attente, non');
  assert.strictEqual(a.peutGererAbonnement({ createdBy: 'julie' }, 'paul', actif), false, 'sans admins');
  assert.strictEqual(a.peutGererAbonnement(null, 'julie', actif), false);
  assert.strictEqual(a.peutGererAbonnement(fam, '', actif), false);
});

test('e-mail d\'arrêt : le payeur toujours, et le responsable qui l\'a fait s\'il a une autre adresse', () => {
  // Le payeur résilie lui-même (même adresse, casse comprise) : un seul e-mail, comme avant.
  assert.deepStrictEqual(a.destinatairesArret('julie@exemple.fr', { email: 'Julie@Exemple.fr', prenom: 'Julie' }),
    [{ email: 'julie@exemple.fr', copie: false, par: null }]);
  // Un autre responsable : le payeur sait qui l'a demandé, le responsable reçoit sa copie.
  assert.deepStrictEqual(a.destinatairesArret('julie@exemple.fr', { email: 'paul@exemple.fr', prenom: 'Paul' }), [
    { email: 'julie@exemple.fr', copie: false, par: 'Paul' },
    { email: 'paul@exemple.fr', copie: true, par: null },
  ]);
  // Admin, site sans compte, arrêt automatique : le payeur seulement.
  assert.deepStrictEqual(a.destinatairesArret('julie@exemple.fr', null), [{ email: 'julie@exemple.fr', copie: false, par: null }]);
  // Commande sans adresse : le responsable reçoit l'e-mail normal.
  assert.deepStrictEqual(a.destinatairesArret(null, { email: 'paul@exemple.fr', prenom: 'Paul' }),
    [{ email: 'paul@exemple.fr', copie: false, par: null }]);
  assert.deepStrictEqual(a.destinatairesArret(null, null), []);
});

// ---------- Passe du 02/12 : conditions qu'aucun essai ne tenait (retirées une à une, tout restait vert) ----------
test('premier prélèvement : rien pour un abonnement fini qui garde une vieille date d\'essai', () => {
  assert.strictEqual(a.premierPrelevementDe({ status: 'canceled', trial_end: T0 / 1000 + 86400 }, T0), null);
  assert.strictEqual(a.premierPrelevementDe({ status: 'trialing', trial_end: T0 / 1000 + 86400 }, T0), T0 + JOUR);
  assert.strictEqual(a.premierPrelevementDe({ status: 'trialing' }, T0), null, 'essai sans date');
});

test('paiement en retard : sans fiche d\'abonnement (famille neuve), le délai de grâce démarre maintenant', () => {
  const r = a.statutDepuisStripe('past_due', null, T0);
  assert.strictEqual(r.statut, 'impaye');
  assert.strictEqual(r.graceJusqua, T0 + a.DELAI_GRACE_JOURS * JOUR);
  // Un abonnement actif qui garde une vieille date de grâce (retard d'il y a 6 mois) : nouveau délai entier.
  const ancien = a.statutDepuisStripe('past_due', { statut: 'actif', graceJusqua: T0 - 180 * JOUR }, T0);
  assert.deepStrictEqual(ancien, { statut: 'impaye', graceJusqua: T0 + a.DELAI_GRACE_JOURS * JOUR });
});

test('délai de grâce dépassé : seulement pour un abonnement impayé', () => {
  assert.strictEqual(a.graceDepassee(null, T0), false);
  assert.strictEqual(a.graceDepassee({ statut: 'actif', graceJusqua: T0 - JOUR }, T0), false, 'payé depuis : la vieille date ne compte plus');
  assert.strictEqual(a.graceDepassee({ statut: 'impaye', graceJusqua: T0 - JOUR }, T0), true);
  assert.strictEqual(a.graceDepassee({ statut: 'impaye', graceJusqua: T0 + JOUR }, T0), false);
});

test('changer d\'avis : sans date de commande, le délai part de la réception', () => {
  assert.strictEqual(a.limiteRetractation(null, null, T0), T0 + 30 * JOUR);
  assert.strictEqual(a.limiteRetractation(undefined, T0, null), T0 + 33 * JOUR, 'envoyée : 3 jours d\'acheminement');
});

test('hospitalisation : une période sans début ou sans fin est ignorée, une pause pour un autre motif aussi', () => {
  assert.deepStrictEqual(a.periodesHospitalisation({ hospitalisations: [{ debut: T0 }, { fin: T0 }, { debut: T0, fin: T0 + JOUR }] }), [{ debut: T0, fin: T0 + JOUR }]);
  assert.deepStrictEqual(a.periodesHospitalisation({ pause: { le: T0, jusqua: T0 + JOUR } }), [{ debut: T0, fin: T0 + JOUR }], 'pause d\'avant, sans motif : hospitalisation');
  assert.deepStrictEqual(a.periodesHospitalisation({ pause: { motif: 'vacances', le: T0, jusqua: T0 + JOUR } }), []);
});

test('hospitalisation : périodes dans le désordre et qui se chevauchent, comptées une fois', () => {
  const p = [{ debut: T0 + 10 * JOUR, fin: T0 + 12 * JOUR }, { debut: T0, fin: T0 + 3 * JOUR }, { debut: T0 + 2 * JOUR, fin: T0 + 5 * JOUR }];
  assert.strictEqual(a.dureeHospitalisation(p, T0, T0 + 30 * JOUR), 7 * JOUR);
  assert.strictEqual(a.dureeHospitalisation(p, T0 + 4 * JOUR, T0 + 11 * JOUR), 2 * JOUR, 'coupées aux bornes du mois');
});

test('memeClient : le client Stripe d\'un ancien abonnement n\'est repris que pour la même adresse', () => {
  const { memeClient } = require('./abonnement');
  assert.strictEqual(memeClient({ id: 'cus_1', email: 'Paul@Exemple.fr ' }, ' paul@exemple.fr'), true);
  assert.strictEqual(memeClient({ id: 'cus_1', email: 'paul@exemple.fr' }, 'lea@exemple.fr'), false, 'un autre responsable : son propre client');
  assert.strictEqual(memeClient({ id: 'cus_1', deleted: true }, 'paul@exemple.fr'), false, 'client effacé chez Stripe');
  assert.strictEqual(memeClient({ id: 'cus_1', email: null }, ''), false, 'sans adresse : jamais repris');
  assert.strictEqual(memeClient(null, 'paul@exemple.fr'), false);
});

test('SEPA : pas d\'e-mail « Plus jamais de souci de carte » pendant une pause hospitalisation (3e relecture, 10/12)', () => {
  assert.strictEqual(a.prelevementsEnPause({ jusqua: T0 + JOUR }, T0), true);
  assert.strictEqual(a.prelevementsEnPause({ jusqua: { toMillis: () => T0 + JOUR } }, T0), true);
  assert.strictEqual(a.prelevementsEnPause({ jusqua: new Date(T0 - JOUR) }, T0), false, 'pause finie');
  assert.strictEqual(a.prelevementsEnPause(null, T0), false);
  assert.strictEqual(a.prelevementsEnPause({}, T0), false);
});

test('SEPA : « Plus jamais de souci de carte » attend 7 jours après la fin d\'une hospitalisation (4e relecture, 10/12)', () => {
  assert.strictEqual(a.sepaAttendPause({ pause: { jusqua: T0 + JOUR } }, T0), true, 'pause en cours');
  assert.strictEqual(a.sepaAttendPause({ hospitalisationJusqua: T0 - JOUR }, T0), true, 'reprise hier : pas le même jour que « Vos prélèvements reprennent »');
  assert.strictEqual(a.sepaAttendPause({ hospitalisationJusqua: T0 - 8 * JOUR }, T0), false, 'reprise il y a 8 jours');
  assert.strictEqual(a.sepaAttendPause({}, T0), false, 'jamais de pause');
  assert.strictEqual(a.sepaAttendPause(null, T0), false);
});

test('code promo : remise déduite du dernier mois, 100 % pour toujours = rien, remise finie = plein tarif', () => {
  const cent = { coupon: { percent_off: 100, duration: 'forever', valid: false } };
  assert.strictEqual(a.apresRemises(2990, [cent], T0), 0, 'code épuisé (valid false) : la remise donnée dure');
  assert.strictEqual(a.apresRemises(2990, [{ source: { coupon: { percent_off: 50 } } }], T0), 1495, 'nouvelle forme (source.coupon)');
  assert.strictEqual(a.apresRemises(2990, [{ coupon: { amount_off: 1000 } }], T0), 1990);
  assert.strictEqual(a.apresRemises(2990, [{ coupon: { amount_off: 5000 } }], T0), 0, 'jamais négatif');
  assert.strictEqual(a.apresRemises(2990, [{ coupon: { percent_off: 100 }, end: T0 / 1000 - 10 }], T0), 2990, 'remise finie avant l\'arrêt');
  assert.strictEqual(a.apresRemises(2990, [], T0), 2990);
  assert.strictEqual(a.apresRemises(2990, [{ coupon: 'co_123' }], T0), 2990, 'coupon non lu : plein tarif');
  const r = a.codePromoResume({ code: 'MAMIE2' }, { percent_off: 100, duration: 'forever' });
  assert.deepStrictEqual(r, { code: 'MAMIE2', pourcent: 100, montant: null, duree: 'forever', mois: null });
  assert.strictEqual(a.abonnementOffertParCode(r), true);
  assert.strictEqual(a.abonnementOffertParCode({ ...r, duree: 'repeating', mois: 3 }), false);
});

test('code promo 100 % pour toujours : casse, perte, non rendu et carte SIM jamais facturés ; autres codes : comme avant', () => {
  const famille = { codePromo: { code: 'MAMIE2', pourcent: 100, duree: 'forever' } };
  assert.strictEqual(a.materielOffert(famille), true);
  assert.strictEqual(a.penaliteRestitution(famille), 0);
  assert.strictEqual(a.montantManquants(famille, ['tablette', 'sim']), 0);
  assert.strictEqual(a.montantRemplacement('casse', famille), 0);
  assert.strictEqual(a.montantRemplacement('perte', famille), 0);
  assert.strictEqual(a.montantRemplacement('vol', famille), 0);
  for (const autre of [{ pourcent: 100, duree: 'repeating', mois: 3 }, { pourcent: 50, duree: 'forever' }, { pourcent: 100, duree: 'once' }]) {
    const c = { codePromo: { code: 'AMI', ...autre } };
    assert.strictEqual(a.materielOffert(c), false, JSON.stringify(autre));
    assert.strictEqual(a.penaliteRestitution(c), 15000);
    assert.strictEqual(a.montantRemplacement('casse', c), 13000);
  }
  assert.strictEqual(a.montantRemplacement('casse', { offerte: true }), 0);
});

test('code promo limité à un produit (applies_to) : il ne baisse ni les mois ni le matériel des autres', () => {
  const limite = { percent_off: 100, duration: 'forever', applies_to: { products: ['prod_mise_en_service'] } };
  assert.strictEqual(a.apresRemises(2990, [{ coupon: limite }], T0, 'prod_abonnement'), 2990);
  assert.strictEqual(a.apresRemises(2990, [{ coupon: { ...limite, applies_to: { products: ['prod_abonnement'] } } }], T0, 'prod_abonnement'), 0);
  const r = a.codePromoResume({ code: 'AMIS' }, limite, 'prod_abonnement');
  assert.strictEqual(r.horsAbonnement, true);
  assert.strictEqual(a.materielOffert({ codePromo: r }), false);
  assert.strictEqual(a.montantManquants({ codePromo: r }, ['chargeur', 'cable']), 1000);
});

test('hospitalisation : chaque prélèvement annoncé suit la règle des 2 semaines', () => {
  const { prelevementsHospitalisation: p } = require('./abonnement');
  const J = 864e5;
  const u = (a, m, j) => Date.UTC(a, m - 1, j, 9);
  const dates = (l) => l.map((x) => `${new Date(x.le).toISOString().slice(0, 10)}${x.offert ? ' offert' : ''}`);
  const c = (debut, jusqua, passees = []) => ({ pause: { motif: 'hospitalisation', debut, jusqua }, hospitalisations: passees });
  // 20 jours à cheval sur deux mois (12 puis 8) : les deux sont prélevés (relecture argent du 24/12, MARTIN).
  assert.deepStrictEqual(dates(p(c(u(2027, 7, 12), u(2027, 8, 1)), u(2027, 7, 24))), ['2027-07-24', '2027-08-24']);
  // 20 jours dans un seul mois : offert, puis le suivant est prélevé.
  assert.deepStrictEqual(dates(p(c(u(2027, 7, 12), u(2027, 8, 1)), u(2027, 8, 10))), ['2027-08-10 offert', '2027-09-10']);
  // Deux mois et demi.
  assert.deepStrictEqual(dates(p(c(u(2027, 7, 1), u(2027, 9, 15)), u(2027, 7, 10))), ['2027-07-10', '2027-08-10 offert', '2027-09-10 offert', '2027-10-10']);
  // Exactement 2 semaines : prélevé (« plus de » 2 semaines).
  assert.deepStrictEqual(dates(p(c(u(2027, 7, 2), u(2027, 7, 16)), u(2027, 7, 31))), ['2027-07-31']);
  // Un premier séjour déjà noté compte dans le mois.
  assert.deepStrictEqual(dates(p(c(u(2027, 7, 20), u(2027, 7, 28), [{ debut: u(2027, 7, 3), fin: u(2027, 7, 11) }]), u(2027, 7, 31))), ['2027-07-31 offert', '2027-08-31']);
  // Le 31 : 28 février, puis de nouveau le 31.
  assert.deepStrictEqual(dates(p(c(u(2027, 1, 20), u(2027, 3, 25)), u(2027, 1, 31), { ancreMs: u(2026, 8, 31) })), ['2027-01-31', '2027-02-28 offert', '2027-03-31 offert', '2027-04-30']);
  // Abonnement qui s'arrête : rien d'annoncé après le dernier mois.
  assert.deepStrictEqual(dates(p(c(u(2027, 7, 1), u(2027, 9, 15)), u(2027, 7, 10), { arretMs: u(2027, 7, 10) })), ['2027-07-10']);
  assert.deepStrictEqual(p({}, u(2027, 7, 10)), []);
  assert.deepStrictEqual(p(c(1, 2 * J), null), []);
});

test('reprise dans l\'appli : une famille sur la box reprend sur la box (19,90 €), les autres sur l\'offre demandée', () => {
  assert.strictEqual(a.formuleDeReprise('sim', 'wifi'), 'wifi');
  assert.strictEqual(a.formuleDeReprise('sim', 'sim'), 'sim');
  assert.strictEqual(a.formuleDeReprise('sim', undefined), 'sim');
  assert.strictEqual(a.formuleDeReprise('sim', null), 'sim');
});

test('tablette jamais rendue (Tanguy, 29/12) : 200 €, 160 € sur la box ; une commande d\'avant garde 150 € et 140 €', () => {
  const sim = { formule: 'sim', bareme: a.BAREME };
  const box = { formule: 'wifi', bareme: a.BAREME };
  assert.strictEqual(a.penaliteRestitution(sim), 20000);
  assert.strictEqual(a.penaliteRestitution(box), 16000);
  assert.strictEqual(a.penaliteRestitution({ formule: 'sim' }), 15000, 'commande signée avant : son ancien prix');
  assert.strictEqual(a.penaliteRestitution({ formule: 'wifi' }), 14000);
  assert.strictEqual(a.penaliteRestitution({ ...sim, offerte: true }), 0);
  // Colis incomplet : un accessoire oublié ne change pas de prix ; la tablette qui manque, si.
  assert.strictEqual(a.montantManquants(sim, ['chargeur', 'cable', 'sim']), 2000);
  assert.strictEqual(a.montantManquants(sim, ['tablette', 'sim']), 19000);
  assert.strictEqual(a.montantManquants(sim, ['tablette']), 15000, 'sa carte SIM est revenue');
  // Volée, dépôt de plainte reçu : 150 €. Perdue : comme jamais rendue, sinon il suffirait de le dire pour payer moins.
  assert.strictEqual(a.montantManquants(sim, ['tablette', 'chargeur', 'cable', 'sim'], { vol: true }), 15000);
  assert.strictEqual(a.montantRemplacement('vol', sim), 15000);
  assert.strictEqual(a.montantRemplacement('perte', sim), 20000);
  assert.strictEqual(a.montantRemplacement('vol', box), 14000);
  assert.strictEqual(a.montantRemplacement('perte', box), 16000);
  assert.strictEqual(a.montantRemplacement('casse', sim), 13000);
  // Le détail écrit dans l'e-mail fait bien le total prélevé.
  for (const c of [sim, box, { formule: 'sim' }, { formule: 'wifi' }]) {
    const somme = [...a.detailNonRendu(c).matchAll(/(\d+) €/g)].reduce((t, m) => t + Number(m[1]), 0);
    assert.strictEqual(somme * 100, a.penaliteRestitution(c), a.detailNonRendu(c));
  }
});

test('les conditions de vente disent les mêmes montants que le code', () => {
  const cgv = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vitrine', 'cgv.html'), 'utf8').replace(/[\u00a0\u202f]/g, ' ');
  const euros = (n) => `${n / 100} €`;
  const sim = { formule: 'sim', bareme: a.BAREME };
  const box = { formule: 'wifi', bareme: a.BAREME };
  assert.ok(cgv.includes(`${euros(a.penaliteRestitution(sim))} sont prélevés sur le moyen de paiement enregistré : ${a.detailNonRendu(sim)}`));
  assert.ok(cgv.includes(`${euros(a.penaliteRestitution(box))} sont prélevés`));
  assert.ok(cgv.includes(`Perte : facturée ${euros(a.montantRemplacement('perte', sim))} avec la carte SIM, ou ${euros(a.montantRemplacement('perte', box))} sur la box`));
  assert.ok(cgv.includes(`Vol : facturé ${euros(a.montantRemplacement('vol', sim))} avec la carte SIM, ou ${euros(a.montantRemplacement('vol', box))} sur la box, si vous nous envoyez une copie de votre dépôt de plainte`));
});

test('dernier mois sans facture (Stripe coupé) : repris le matin, trois fois au plus, jamais s\'il est refusé par la banque ou déjà réclamé', () => {
  const T = Date.UTC(2027, 0, 1, 9);
  const c = (d, autres = {}) => a.dernierMoisARefaire({ dernierMois: { montant: 2990, ...d }, ...autres }, T);
  assert.ok(c({ statut: 'echec' }));
  assert.ok(c({ statut: 'en-cours', le: T - 2 * 3600e3 }));
  assert.ok(!c({ statut: 'en-cours', le: T - 60e3 }));
  assert.ok(!c({ statut: 'en-cours', le: T - 864e5, essaiLe: T - 60e3 }));
  assert.ok(!c({ statut: 'echec', facture: 'in_1' }));
  assert.ok(!c({ statut: 'echec', essais: 3 }));
  assert.ok(!c({ statut: 'aucun', montant: 0 }));
  for (const x of [{ dette: {} }, { offerte: true }, { retractation: {} }, { expedition: 'annulee' }]) assert.ok(!c({ statut: 'echec' }, x));
});
