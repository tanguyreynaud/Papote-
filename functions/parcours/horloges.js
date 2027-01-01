// Partagé par les essais avec le VRAI Stripe de test et ses horloges (prelevements-mensuels.reel.js,
// argent-4e-agent.reel.js) : horloge, commande complète payée sur la vraie page, mois qui passent, cartes et IBAN de test.
const test = require('node:test');
const assert = require('node:assert');
const s = require('./simulation');
const a = require('./acteurs');
const { mailsA, commande } = require('./commun');
const { tarifsDuBacASable, payerSurLaVraiePage } = require('./page-stripe');
const api = s.stripeReel.api;
const HEURE = 3600 * 1000;
const euros = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
const jour = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

// Ce qui a été vu chez Stripe, scénario par scénario, écrit à la fin dans le journal (compte rendu).
const constats = [];
const noter = (ligne) => { constats.push(ligne); console.log(`  · ${ligne}`); };

// ---------- Horloge ----------
let horloge = null;
const horloges = [];
// Le client de la page de paiement est créé avec l'horloge du scénario (customer à la place de customer_email).
const Sessions = Object.getPrototypeOf(api.checkout.sessions);
const creerSession = Sessions.create;
Sessions.create = async function create(params, ...reste) {
  if (horloge && params && params.mode === 'subscription' && params.customer_email && !params.customer) {
    const client = await api.customers.create({ email: params.customer_email, test_clock: horloge.id, name: 'Essai horloge' });
    s.stripeReel.nos.add(client.id);
    const p = { ...params, customer: client.id, customer_update: { name: 'auto', address: 'auto' } };
    delete p.customer_email;
    return creerSession.call(this, p, ...reste);
  }
  return creerSession.call(this, params, ...reste);
};

async function nouvelleHorloge(nom) {
  horloge = await api.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000), name: `Papote ${nom}` });
  horloges.push(horloge.id);
  return horloge;
}
// Avance l'horloge Stripe jusqu'à ms (et l'heure des fonctions avec), puis envoie ses événements au webhook.
async function avancerA(ms, pourquoi = '') {
  const cible = Math.floor(ms / 1000);
  await api.testHelpers.testClocks.advance(horloge.id, { frozen_time: cible });
  const fin = Date.now() + 5 * 60 * 1000;
  let h;
  do {
    await new Promise((ok) => setTimeout(ok, 2000));
    h = await api.testHelpers.testClocks.retrieve(horloge.id);
  } while (h.status !== 'ready' && Date.now() < fin);
  assert.strictEqual(h.status, 'ready', `horloge Stripe pas prête après 5 min (${h.status})`);
  horloge = h;
  s.avancer((cible * 1000 - Date.now()) / s.JOUR);
  await s.calme();
  await s.calme();
  if (pourquoi) console.log(`Horloge au ${jour(cible * 1000)} UTC (${pourquoi})`);
}
const maintenant = () => horloge.frozen_time * 1000;

// ---------- Lectures chez Stripe ----------
const abonnement = (id) => api.subscriptions.retrieve(id);
const finPeriode = (abo) => 1000 * (abo.current_period_end || ((abo.items && abo.items.data[0]) || {}).current_period_end);
async function factures(client) {
  const { data } = await api.invoices.list({ customer: client, limit: 20 });
  return data.sort((x, y) => x.created - y.created);
}
const resume = (f) => `${euros(f.amount_due)} ${f.status}${f.attempt_count ? ` (${f.attempt_count} essai(s))` : ''} le ${jour(f.created * 1000)}`;
const famille = async (fid) => (await s.lire(`families/${fid}`)).abonnement || {};

// Moyens de paiement de test de Stripe, mis sur le client et son abonnement (comme le portail Stripe du client).
async function changerMoyen(client, aboId, pm) {
  await api.customers.update(client, { invoice_settings: { default_payment_method: pm } });
  await api.subscriptions.update(aboId, { default_payment_method: pm });
  await s.calme();
}
const carte = async (client, jeton) => (await api.paymentMethods.attach(jeton, { customer: client })).id;
async function mandatSepa(client, iban, email) {
  const m = await api.setupIntents.create({
    customer: client, payment_method_types: ['sepa_debit'], confirm: true, usage: 'off_session',
    payment_method_data: { type: 'sepa_debit', sepa_debit: { iban }, billing_details: { name: 'Essai Horloge', email } },
    mandate_data: { customer_acceptance: { type: 'online', online: { ip_address: '127.0.0.1', user_agent: 'Essai Papote' } } },
  });
  assert.strictEqual(m.status, 'succeeded', `mandat SEPA ${iban.slice(-4)} : ${m.status}`);
  return m.payment_method;
}
// Un prélèvement SEPA reste « en cours » un moment : l'horloge avance d'un jour à la fois (3 au plus) jusqu'à la
// réponse de la banque de test.
async function attendreSepa(facture, client) {
  let f = await api.invoices.retrieve(facture.id, { expand: ['payment_intent'] });
  for (let i = 0; i < 3 && f.status === 'open' && f.payment_intent && f.payment_intent.status === 'processing'; i += 1) {
    await avancerA(maintenant() + s.JOUR, 'réponse de la banque SEPA');
    f = await api.invoices.retrieve(facture.id, { expand: ['payment_intent'] });
  }
  return f;
}

// ---------- Commande complète, comme vrai-stripe.reel.js : site, vraie page, webhook, envoi, tablette reliée ----------
// Payée sur la vraie page (carte 4242, ou l'IBAN de test donné) : la commande existe, rien n'est encore préparé.
async function commandePayee(nom, { iban = null } = {}) {
  await s.remettreAZero();
  accrocs.length = 0;
  await nouvelleHorloge(nom);
  const email = `horloge.${nom}.${Date.now()}@exemple.fr`;
  const payeur = await s.compte('Tanguy', email);
  const t = await a.tablettePreparee();
  await a.afficherCode(t);
  const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email, accord: '1' } });
  assert.strictEqual(r.statut, 303, `commander : ${r.statut} ${r.texte}`);
  assert.match(r.redirection || '', /^https:\/\/checkout\.stripe\.com\//, `pas de page de paiement : ${s.journal.filter((l) => /^error/.test(l)).join(' | ')}`);
  const sessionId = (await s.db.collection('reservations').get()).docs.map((d) => d.get('session')).find(Boolean);
  s.stripeReel.nos.add(sessionId);
  try {
    await payerSurLaVraiePage(r.redirection, { email, prefixe: `${nom}-`, iban });
  } finally {
    const fin = await api.checkout.sessions.retrieve(sessionId);
    if (fin.status === 'open') await api.checkout.sessions.expire(sessionId).catch(() => null);
  }
  const session = await api.checkout.sessions.retrieve(sessionId);
  assert.strictEqual(session.status, 'complete');
  assert.strictEqual(session.amount_total, 6000, '60 € payés le jour de la commande');
  let trouvee = null;
  for (let i = 0; i < 10 && !trouvee; i += 1) {
    await s.calme();
    trouvee = (await s.db.collection('commandes').where('email', '==', email).get()).docs[0] || null;
  }
  assert.ok(trouvee, 'commande créée par le webhook');
  const id = trouvee.id;
  return { id, email, payeur, t, session, client: session.customer };
}
async function commandeEnService(nom) {
  const { id, email, payeur, t } = await commandePayee(nom);
  await a.preparerEtEnvoyer(id, t);
  const payeLe = maintenant();
  // Le colis arrive 2 jours plus tard : la tablette allumée chez le proche donne la vraie date de réception, et le
  // premier prélèvement est recalé 30 jours après elle (debutApresReception).
  await avancerA(payeLe + 2 * s.JOUR, 'colis reçu, tablette allumée chez le proche');
  await a.afficherCode(t);
  await a.entrerDansLaFamille(t);
  const c = await commande(id);
  await a.entrerParInvitation(payeur, c.fid);
  await s.calme();
  const abo = await abonnement(id);
  const client = abo.customer;
  assert.strictEqual((await api.customers.retrieve(client)).test_clock, horloge.id, 'client rattaché à l\'horloge');
  const premier = require('../abonnement').premierPrelevementDe(abo, maintenant());
  assert.ok(premier, `abonnement sans date de premier prélèvement (${abo.status})`);
  const recu = ((await commande(id)).preparation || {}).recuLe;
  const recuLe = recu == null ? null : (typeof recu === 'number' ? recu : recu.toMillis());
  const jours = (premier - payeLe) / s.JOUR;
  noter(`${nom} : commande payée 60 €, tablette reçue ${recuLe ? `${((recuLe - payeLe) / s.JOUR).toFixed(1)} j après` : '(réception non notée)'}, abonnement ${abo.status}, premier prélèvement ${jours.toFixed(1)} jours après le paiement`);
  // Noté sans arrêter le scénario : la suite (les mois) se vérifie quand même.
  if (!recuLe || Math.abs(premier - (recuLe + 30 * s.JOUR)) > 2 * HEURE) {
    accrocs.push(`premier prélèvement à ${jours.toFixed(1)} j du paiement, pas 30 jours après la réception`);
    // Diagnostic : ce que Stripe a reçu (mises à jour de trial_end) et ce que les fonctions ont noté.
    const maj = [];
    for await (const ev of api.events.list({ type: 'customer.subscription.updated', created: { gte: horloge.created - 60 }, limit: 100 })) {
      if (ev.data.object.id !== id) continue;
      const avant = (ev.data.previous_attributes || {}).trial_end;
      maj.push(`${ev.id.slice(-6)} créé ${jour(ev.created * 1000)} trial_end ${avant ? jour(avant * 1000) : '='} → ${ev.data.object.trial_end ? jour(ev.data.object.trial_end * 1000) : '-'} (${Object.keys(ev.data.previous_attributes || {}).join(',')})`);
    }
    noter(`${nom} : mises à jour de l'abonnement chez Stripe ${JSON.stringify(maj)}`);
    noter(`${nom} : metadata.premier ${abo.metadata.premier ? jour(abo.metadata.premier * 1000) : '-'}, trial_end ${jour(abo.trial_end * 1000)}, envoyeeLe ${jour(((await commande(id)).envoyeeLe || { toMillis: () => 0 }).toMillis())}, client ${(await commande(id)).stripeCustomerId}`);
    noter(`${nom} : journal ${JSON.stringify(s.journal.slice(-25).map((l) => l.replace(/\b(sk|pk|rk|whsec)_\w+/g, '[masqué]').slice(0, 200)))}`);
    noter(`${nom} : erreurs ${JSON.stringify(s.erreurs)}`);
  }
  assert.strictEqual((await famille(c.fid)).statut, 'actif');
  return { id, fid: c.fid, client, email, payeur, premier };
}

// Prélèvement du mois suivant : l'horloge passe la date, la facture de l'abonnement est rendue (la plus récente).
async function moisSuivant(cmd, quand, pourquoi) {
  await avancerA(quand + 3 * HEURE, pourquoi);
  let liste = await factures(cmd.client);
  let f = liste[liste.length - 1];
  // Stripe finalise la facture environ une heure après la date : un jour de plus si elle est encore en brouillon.
  if (f.status === 'draft') {
    await avancerA(maintenant() + s.JOUR, 'facture encore en brouillon');
    liste = await factures(cmd.client);
    f = liste[liste.length - 1];
  }
  return f;
}
// Écarts notés pendant un scénario sans l'arrêter, vérifiés à sa fin (avec les erreurs des fonctions).
const accrocs = [];
const erreursFonctions = () => {
  const e = [...accrocs, ...s.erreurs];
  s.erreurs.length = 0;
  accrocs.length = 0;
  return e;
};

// Fait naître la facture du mois et envoie « invoice.created » avant que Stripe la prélève (il la garde une heure en
// brouillon ; l'horloge, elle, n'attend pas la réponse du webhook si on saute l'heure d'un coup).
async function brouillonDuMois(cmd, quand, pourquoi) {
  const avant = new Set((await factures(cmd.client)).map((f) => f.id));
  await avancerA(quand + 10 * 60 * 1000, pourquoi);
  const f = (await factures(cmd.client)).filter((x) => !avant.has(x.id)).pop();
  assert.ok(f, 'facture du mois créée');
  return f;
}
const prorata = (f) => {
  const l = f.lines.data.find((x) => (x.metadata || {}).pauseImpaye);
  if (!l) return null;
  const [jours, sur] = l.metadata.pauseImpaye.split('/').map(Number);
  return { jours, sur, attendu: Math.round((2990 * (sur - jours)) / sur) };
};
async function refuseeEtEnPause(nom) {
  const cmd = await commandeEnService(nom);
  await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
  const f = await moisSuivant(cmd, cmd.premier, '1er prélèvement, carte refusée');
  assert.strictEqual(f.status, 'open');
  await avancerA((await famille(cmd.fid)).graceJusqua.toMillis() + HEURE, 'fin des 7 jours de grâce');
  await s.tache('finDeGrace');
  await s.calme();
  assert.strictEqual((await famille(cmd.fid)).statut, 'suspendu');
  return { cmd, f, pauseLe: maintenant() };
}

function brancher() {
  test.before(async () => {
    await s.demarrer();
    await tarifsDuBacASable(api);
  });
  test.after(async () => {
    for (const id of horloges) await api.testHelpers.testClocks.del(id).catch(() => null);
    await s.arreter();
    console.log(`\n===== COMPTE RENDU (vrai Stripe, horloges de test) =====\n${constats.join('\n')}\n===== fin =====`);
  });
}

module.exports = {
  brancher, s, a, api, HEURE, euros, jour, noter, mailsA, commande, avancerA, maintenant, abonnement, finPeriode, factures, resume, famille, changerMoyen, carte, mandatSepa, attendreSepa, commandePayee, commandeEnService, moisSuivant, accrocs, erreursFonctions, brouillonDuMois, prorata, refuseeEtEnPause,
};
