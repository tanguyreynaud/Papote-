// Prélèvements mensuels avec le VRAI Stripe de test et ses horloges de test (test clocks) : plusieurs mois défilent en
// quelques minutes chez Stripe, et les vrais événements qu'il produit vont au webhook des vraies fonctions (émulateurs
// Firebase), comme dans vrai-stripe.reel.js. Ce que le faux Stripe des autres essais ne prouve pas :
//   1. 30 jours après la réception, 29,90 € prélevés sur la carte, puis 29,90 € le mois suivant ;
//   2. carte refusée : famille prévenue, 7 jours de grâce, Papote en pause, puis tout revient après paiement ;
//   3. carte refusée et jamais réglée : ce que fait le réglage de relance du bac à sable, arrêt par Papote après 30 jours ;
//   4. résiliation : arrêt à la fin du mois payé, puis le dernier mois (29,90 €) prélevé ;
//   5. prélèvement SEPA : accepté, puis refusé par la banque ;
//   6. retard réglé en cours de mois : jours de pause retirés du prélèvement suivant (pause-impaye.js) ;
//   7. retard réglé après l'annonce de l'arrêt : mois suivant au prorata, l'abonnement redevient « active » et continue ;
//   9 à 11. aucun impayé oublié : résilié avec un mois dû, décès, dernier mois SEPA refusé après l'arrêt (dette.js).
//
// Une horloge par scénario, son client y est rattaché dès sa création (la page de paiement le crée sinon, sans horloge) :
// le client est créé ici avec l'horloge puis donné à la page à la place de son e-mail. L'heure des fonctions
// (Date.now, simulation.js) suit celle de l'horloge. Les horloges sont effacées à la fin (avec leurs clients).
//
// Lancer : workflow GitHub « Prélèvements mensuels » (secret STRIPE_BAC_A_SABLE, bac à sable SANS webhook).

const test = require('node:test');
const assert = require('node:assert');

const CLE = process.env.STRIPE_REEL || '';
if (!CLE) {
  test('prélèvements mensuels : sauté (secret STRIPE_BAC_A_SABLE absent)', { skip: 'STRIPE_REEL absent' }, () => {});
} else {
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
  async function commandeEnService(nom) {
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
      await payerSurLaVraiePage(r.redirection, { email, prefixe: `${nom}-` });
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

  test.before(async () => {
    await s.demarrer();
    await tarifsDuBacASable(api);
  });
  test.after(async () => {
    for (const id of horloges) await api.testHelpers.testClocks.del(id).catch(() => null);
    await s.arreter();
    console.log(`\n===== COMPTE RENDU (vrai Stripe, horloges de test) =====\n${constats.join('\n')}\n===== fin =====`);
  });

  test('1. carte : 30 jours après la réception, 29,90 €, puis 29,90 € le mois suivant', async () => {
    const cmd = await commandeEnService('carte');
    const f1 = await moisSuivant(cmd, cmd.premier, '1er prélèvement');
    noter(`carte : 1er prélèvement ${resume(f1)}`);
    assert.deepStrictEqual([f1.status, f1.amount_paid, f1.currency], ['paid', 2990, 'eur'], '1er mois : 29,90 € payés');
    let abo = await abonnement(cmd.id);
    assert.strictEqual(abo.status, 'active');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    const f2 = await moisSuivant(cmd, finPeriode(abo), '2e prélèvement');
    noter(`carte : 2e prélèvement ${resume(f2)}, ${((f2.created - f1.created) / 86400).toFixed(0)} jours après le 1er`);
    assert.deepStrictEqual([f2.status, f2.amount_paid], ['paid', 2990], '2e mois : 29,90 € payés');
    abo = await abonnement(cmd.id);
    assert.strictEqual(abo.status, 'active');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    const toutes = (await factures(cmd.client)).map(resume);
    noter(`carte : factures ${toutes.join(' | ')}`);
    const paye = (await factures(cmd.client)).reduce((t, f) => t + f.amount_paid, 0);
    assert.strictEqual(paye, 6000 + 2 * 2990, '60 € + 2 × 29,90 € en tout');
    assert.ok(!mailsA(cmd.email).some((m) => /n'a pas abouti|en pause/i.test(m)), 'aucun e-mail d\'impayé');
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  test('2. carte refusée : famille prévenue, pause après 7 jours, tout revient après paiement', async () => {
    const cmd = await commandeEnService('refus');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    const f = await moisSuivant(cmd, cmd.premier, '1er prélèvement, carte refusée');
    let abo = await abonnement(cmd.id);
    let fam = await famille(cmd.fid);
    noter(`refus : facture ${resume(f)}, abonnement Stripe ${abo.status}, famille ${fam.statut}, prochain essai Stripe ${f.next_payment_attempt ? jour(f.next_payment_attempt * 1000) : 'aucun'}`);
    assert.strictEqual(f.status, 'open', 'facture ouverte (refusée)');
    assert.strictEqual(abo.status, 'past_due', 'abonnement en retard chez Stripe');
    assert.strictEqual(fam.statut, 'impaye', 'famille « impayé », tout marche encore');
    const grace = fam.graceJusqua.toMillis();
    assert.ok(Math.abs(grace - (maintenant() + 7 * s.JOUR)) < s.JOUR, `pause prévue 7 jours après le refus (${jour(grace)})`);
    assert.ok(mailsA(cmd.email).some((m) => /n'a pas abouti/i.test(m)), `e-mail « paiement pas abouti » : ${JSON.stringify(mailsA(cmd.email))}`);

    // 7 jours plus tard (tâche horaire finDeGrace) : Papote en pause, sauf si une relance de Stripe a réussi.
    await avancerA(grace + HEURE, 'fin des 7 jours de grâce');
    await s.tache('finDeGrace');
    await s.calme();
    abo = await abonnement(cmd.id);
    fam = await famille(cmd.fid);
    const f7 = await api.invoices.retrieve(f.id);
    noter(`refus : à J+7 facture ${resume(f7)}, abonnement Stripe ${abo.status}, famille ${fam.statut}`);
    assert.strictEqual(fam.statut, 'suspendu', 'Papote en pause après 7 jours');
    assert.ok(mailsA(cmd.email).some((m) => /en pause/i.test(m)), `e-mail « Papote en pause » : ${JSON.stringify(mailsA(cmd.email))}`);

    // Le client met une carte qui marche et règle la facture ouverte (ce que fait le portail Stripe).
    const bonne = await carte(cmd.client, 'pm_card_visa');
    await changerMoyen(cmd.client, cmd.id, bonne);
    await api.invoices.pay(f.id, { payment_method: bonne });
    await s.calme();
    await s.calme();
    abo = await abonnement(cmd.id);
    fam = await famille(cmd.fid);
    const fp = await api.invoices.retrieve(f.id);
    noter(`refus : après paiement facture ${resume(fp)}, abonnement Stripe ${abo.status}, famille ${fam.statut}`);
    assert.strictEqual(fp.status, 'paid');
    assert.strictEqual(abo.status, 'active');
    assert.strictEqual(fam.statut, 'actif', 'tout revient après paiement');
    // Le mois suivant passe normalement.
    const f2 = await moisSuivant(cmd, finPeriode(abo), 'mois suivant');
    noter(`refus : mois suivant ${resume(f2)}`);
    assert.deepStrictEqual([f2.status, f2.amount_paid], ['paid', 2990]);
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  test('3. carte refusée, jamais réglée : relances de Stripe, pause, arrêt par Papote après 30 jours de pause', async () => {
    const cmd = await commandeEnService('jamais');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    const f = await moisSuivant(cmd, cmd.premier, '1er prélèvement, carte refusée');
    const refusLe = maintenant();
    // Une semaine à la fois pendant 6 semaines, avec les tâches du serveur (finDeGrace toutes les heures, restitutions à 9 h).
    let vuSuspendu = false;
    for (let semaine = 1; semaine <= 6; semaine += 1) {
      await avancerA(refusLe + semaine * 7 * s.JOUR + HEURE, `refus + ${semaine} semaine(s)`);
      await s.tache('finDeGrace');
      await s.tache('restitutions');
      await s.calme();
      const abo = await abonnement(cmd.id);
      const fam = await famille(cmd.fid);
      const fx = await api.invoices.retrieve(f.id);
      noter(`jamais : J+${semaine * 7} facture ${resume(fx)}, prochain essai ${fx.next_payment_attempt ? jour(fx.next_payment_attempt * 1000) : 'aucun'}, Stripe ${abo.status}${abo.cancel_at ? ` (arrêt prévu ${jour(abo.cancel_at * 1000)})` : ''}, famille ${fam.statut}`);
      assert.notStrictEqual(fam.statut, 'actif', 'jamais « actif » tant que rien n\'est payé');
      if (fam.statut === 'suspendu') vuSuspendu = true;
    }
    assert.ok(vuSuspendu, 'Papote mis en pause');
    const abo = await abonnement(cmd.id);
    const c = await commande(cmd.id);
    noter(`jamais : à la fin Stripe ${abo.status}${abo.cancel_at ? `, arrêt prévu ${jour(abo.cancel_at * 1000)} par ${abo.metadata.arretPar}` : ''}, famille ${(await famille(cmd.fid)).statut}, dette ${JSON.stringify(c.dette || null)}`);
    assert.ok(abo.status === 'canceled' || abo.cancel_at, 'abonnement arrêté (par Stripe ou par Papote après 30 jours de pause)');
    noter(`jamais : e-mails ${JSON.stringify(mailsA(cmd.email))}`);
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  test('4. résiliation : arrêt à la fin du mois payé, puis dernier mois 29,90 € prélevé', async () => {
    const cmd = await commandeEnService('resiliation');
    const f1 = await moisSuivant(cmd, cmd.premier, '1er prélèvement');
    assert.strictEqual(f1.status, 'paid');
    await avancerA(maintenant() + 10 * s.JOUR, 'dix jours plus tard, la famille résilie');
    const r = await s.appeler('resilierAbonnement', { fid: cmd.fid }, cmd.payeur);
    await s.calme();
    let abo = await abonnement(cmd.id);
    noter(`résiliation : demandée le ${jour(maintenant())}, arrêt annoncé le ${jour(r.le)}, Stripe cancel_at ${abo.cancel_at ? jour(abo.cancel_at * 1000) : 'aucun'}, fin de période ${jour(finPeriode(abo))}`);
    assert.ok(abo.cancel_at && Math.abs(abo.cancel_at * 1000 - finPeriode(abo)) < HEURE, 'arrêt à la fin du mois payé');
    assert.ok(mailsA(cmd.email).some((m) => /résili|arrêt/i.test(m)), `e-mail de résiliation : ${JSON.stringify(mailsA(cmd.email))}`);
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif', 'tout marche jusqu\'à la date d\'arrêt');
    await avancerA(abo.cancel_at * 1000 + 3 * HEURE, 'date d\'arrêt passée');
    abo = await abonnement(cmd.id);
    const c = await commande(cmd.id);
    const liste = await factures(cmd.client);
    noter(`résiliation : Stripe ${abo.status} (${(abo.cancellation_details || {}).reason}), famille ${(await famille(cmd.fid)).statut}, dernier mois ${JSON.stringify(c.dernierMois)}, retour tablette ${(c.restitution || {}).statut}`);
    noter(`résiliation : factures ${liste.map(resume).join(' | ')}`);
    assert.strictEqual(abo.status, 'canceled');
    assert.strictEqual((await famille(cmd.fid)).statut, 'resilie');
    assert.strictEqual((c.dernierMois || {}).statut, 'fait', 'dernier mois prélevé');
    const dernier = liste.find((x) => (x.metadata || {}).dernierMois === '1');
    assert.ok(dernier, 'facture du dernier mois');
    assert.deepStrictEqual([dernier.status, dernier.amount_paid], ['paid', 2990], 'dernier mois 29,90 € payés');
    assert.strictEqual(liste.reduce((t, x) => t + x.amount_paid, 0), 6000 + 2 * 2990, '60 € + 29,90 € + dernier mois 29,90 €');
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  test('5. prélèvement SEPA : accepté le 1er mois, refusé par la banque le 2e', async () => {
    const cmd = await commandeEnService('sepa');
    await changerMoyen(cmd.client, cmd.id, await mandatSepa(cmd.client, 'FR1420041010050500013M02606', cmd.email));
    let f1 = await moisSuivant(cmd, cmd.premier, '1er prélèvement SEPA');
    f1 = await attendreSepa(f1, cmd.client);
    noter(`sepa : 1er prélèvement ${resume(f1)}, famille ${(await famille(cmd.fid)).statut}`);
    assert.deepStrictEqual([f1.status, f1.amount_paid], ['paid', 2990], '1er mois SEPA : 29,90 €');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    // IBAN de test que la banque refuse (après quelques jours en « en cours »).
    await changerMoyen(cmd.client, cmd.id, await mandatSepa(cmd.client, 'FR8420041010050500013M02607', cmd.email));
    const abo = await abonnement(cmd.id);
    let f2 = await moisSuivant(cmd, finPeriode(abo), '2e prélèvement SEPA, refusé');
    f2 = await attendreSepa(f2, cmd.client);
    // Le refus de la banque arrive à part, un peu après : ses événements sont attendus 2 minutes au plus.
    let fam = await famille(cmd.fid);
    for (let i = 0; i < 12 && fam.statut === 'actif'; i += 1) {
      await new Promise((ok) => setTimeout(ok, 5000));
      await s.calme();
      fam = await famille(cmd.fid);
    }
    noter(`sepa : 2e prélèvement ${resume(f2)}, PI ${(f2.payment_intent || {}).status}, Stripe ${(await abonnement(cmd.id)).status}, famille ${fam.statut}`);
    noter(`sepa : e-mails ${JSON.stringify(mailsA(cmd.email))}, pause prévue ${fam.graceJusqua ? jour(fam.graceJusqua.toMillis()) : '-'}`);
    assert.strictEqual(f2.status, 'open', 'prélèvement refusé : facture ouverte');
    assert.strictEqual(fam.statut, 'impaye', 'famille « impayé » après le refus de la banque (pas en pause tout de suite)');
    assert.ok(Math.abs(fam.graceJusqua.toMillis() - (maintenant() + 7 * s.JOUR)) < 4 * s.JOUR, 'pause prévue 7 jours après le refus');
    assert.ok(mailsA(cmd.email).some((m) => /n'a pas abouti/i.test(m)), `e-mail « paiement pas abouti » : ${JSON.stringify(mailsA(cmd.email))}`);
    // 7 jours après le refus : Papote en pause.
    await avancerA(fam.graceJusqua.toMillis() + HEURE, 'fin des 7 jours de grâce');
    await s.tache('finDeGrace');
    await s.calme();
    noter(`sepa : à la fin de la grâce, Stripe ${(await abonnement(cmd.id)).status}, famille ${(await famille(cmd.fid)).statut}`);
    assert.strictEqual((await famille(cmd.fid)).statut, 'suspendu', 'en pause après les 7 jours');
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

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

  test('6. retard réglé en cours de mois : les jours de pause sont retirés du prélèvement suivant', async () => {
    const { cmd, f, pauseLe } = await refuseeEtEnPause('encours');
    await avancerA(pauseLe + 10 * s.JOUR, 'dix jours de pause');
    noter(`encours : avant règlement, Stripe ${(await abonnement(cmd.id)).status}`);
    const bonne = await carte(cmd.client, 'pm_card_visa');
    await changerMoyen(cmd.client, cmd.id, bonne);
    await api.invoices.pay(f.id, { payment_method: bonne });
    await s.calme();
    await s.calme();
    const abo = await abonnement(cmd.id);
    assert.strictEqual(abo.status, 'active');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    const b = await brouillonDuMois(cmd, finPeriode(abo), 'mois suivant');
    const p = prorata(b);
    noter(`encours : facture du mois ${resume(b)}, prorata ${JSON.stringify(p)}`);
    assert.ok(p, 'jours de pause retirés');
    assert.strictEqual(p.jours, 10);
    await avancerA(maintenant() + 3 * HEURE, 'Stripe prélève');
    const paye = await api.invoices.retrieve(b.id);
    noter(`encours : prélevé ${resume(paye)}`);
    assert.deepStrictEqual([paye.status, paye.amount_paid], ['paid', p.attendu]);
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  test('8. « Régler » : la page de carte dit la somme, puis la facture est payée avec cette carte', async () => {
    const regler = require('../regler');
    const { cmd, f } = await refuseeEtEnPause('regler');
    const url = await regler.page({ stripe: api, ref: s.db.doc(`commandes/${cmd.id}`), retour: 'https://app.mapapote.fr/?regle=ok' });
    assert.match(url, /^https:\/\/checkout\.stripe\.com\//);
    const page = (await api.checkout.sessions.list({ customer: cmd.client, limit: 5 })).data.find((x) => (x.metadata || {}).regler === '1');
    noter(`regler : page ${page.mode}, « ${page.custom_text.submit.message} »`);
    assert.deepStrictEqual([page.mode, page.metadata.abonnement], ['setup', cmd.id]);
    assert.match(page.custom_text.submit.message, /^29,90 € en retard/);
    // Une carte qui demande l'accord du client (3D Secure) : comptée comme un refus, jamais une erreur qui relance le webhook.
    const accord = await carte(cmd.client, 'pm_card_authenticationRequired');
    const refus = await regler.payer({ stripe: api, id: cmd.id, pm: accord, session: { id: `${page.id}-3ds`, metadata: page.metadata }, logger: console });
    noter(`regler : carte à accord ${JSON.stringify(refus)}`);
    assert.deepStrictEqual(refus, { paye: 0, reste: 2990, refuse: true });
    // La page elle-même se remplit à la main : ici, la même carte enregistrée, puis ce que fait le webhook.
    const bonne = await carte(cmd.client, 'pm_card_visa');
    const si = await api.setupIntents.create({ customer: cmd.client, payment_method: bonne, payment_method_types: ['card'], confirm: true, usage: 'off_session' });
    const session = { ...page, setup_intent: si.id };
    const fait = await regler.encaisser({ stripe: api, ref: s.db.doc(`commandes/${cmd.id}`), session, logger: console });
    noter(`regler : ${JSON.stringify(fait)}`);
    assert.deepStrictEqual(fait, { paye: 2990, reste: 0, refuse: false });
    assert.deepStrictEqual(await regler.encaisser({ stripe: api, ref: s.db.doc(`commandes/${cmd.id}`), session, logger: console }), { paye: 0, reste: 0, refuse: false }, 'reçu deux fois : rien de plus');
    await s.calme();
    await s.calme();
    assert.strictEqual((await api.invoices.retrieve(f.id)).status, 'paid');
    assert.strictEqual((await abonnement(cmd.id)).status, 'active');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    assert.strictEqual(await regler.page({ stripe: api, ref: s.db.doc(`commandes/${cmd.id}`), retour: 'https://app.mapapote.fr/' }), null);
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  // Aucun impayé oublié (Tanguy, 30/12) : ce que le faux Stripe ne prouve pas, avec les vraies factures et leurs vrais statuts.
  // Les listes générales de Stripe taisent les clients d'une horloge : elles sont lues ici pour ce client seulement.
  const controle = async (cmd) => {
    const listes = [api.subscriptions, api.invoices].map((x) => [Object.getPrototypeOf(x), Object.getPrototypeOf(x).list]);
    for (const [proto, liste] of listes) {
      proto.list = function list(params = {}, ...reste) {
        return liste.call(this, params.customer || params.subscription ? params : { ...params, customer: cmd.client }, ...reste);
      };
    }
    try {
      await s.tache('gestionAutomatique');
      await s.calme();
    } finally { for (const [proto, liste] of listes) proto.list = liste; }
    return (((await s.lire('gestion/automatique')) || {}).rapprochement || []).filter((l) => l.commande === cmd.id).map((l) => l.texte);
  };
  const ouvertes = async (cmd) => (await factures(cmd.client)).filter((x) => x.status === 'open' && x.amount_due > 0);

  test('9. résilié avec un mois refusé : les deux mois sont réclamés après l\'arrêt, puis réglés', async () => {
    const cmd = await commandeEnService('resiliedu');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    await moisSuivant(cmd, cmd.premier, '1er prélèvement, carte refusée');
    await s.appeler('resilierAbonnement', { fid: cmd.fid }, cmd.payeur);
    await s.calme();
    assert.ok(s.boite.some((m) => m.a === cmd.email && /29,90 € à régler pour les mois passés/.test(m.texte)), 'somme dite dans l\'e-mail');
    let abo = await abonnement(cmd.id);
    await avancerA(abo.cancel_at * 1000 + 3 * HEURE, 'date d\'arrêt passée');
    abo = await abonnement(cmd.id);
    const c = await commande(cmd.id);
    noter(`resiliedu : Stripe ${abo.status}, dernier mois ${JSON.stringify((c.dernierMois || {}).statut)}, dette ${JSON.stringify([c.dette && c.dette.statut, c.dette && c.dette.montant])}, factures ${(await factures(cmd.client)).map(resume).join(' | ')}`);
    assert.strictEqual(abo.status, 'canceled');
    const du = (await ouvertes(cmd)).reduce((t, x) => t + x.amount_due, 0);
    assert.ok(du >= 2990);
    assert.deepStrictEqual([c.dette.statut, c.dette.montant], ['due', du], 'tout ce que Stripe montre ouvert est réclamé');
    // Dette effacée comme si le message de Stripe s'était perdu : la nuit la retrouve.
    await s.db.doc(`commandes/${cmd.id}`).update({ dette: s.FieldValue.delete() });
    await avancerA(maintenant() + 4 * s.JOUR, 'quatre jours plus tard');
    const lignes = await controle(cmd);
    assert.strictEqual(((await commande(cmd.id)).dette || {}).montant, (await ouvertes(cmd)).reduce((t, x) => t + x.amount_due, 0), 'retrouvée par le contrôle de nuit');
    assert.deepStrictEqual(lignes, [], 'réclamée toute seule, pas de ligne');
    // Bonne carte : le nouvel essai du rappel règle tout.
    await changerMoyenFini(cmd, 'pm_card_visa');
    await avancerA(maintenant() + 8 * s.JOUR, 'premier rappel');
    await s.tache('restitutions');
    await s.calme();
    noter(`resiliedu : après le rappel, dette ${(await commande(cmd.id)).dette.statut}, factures ${(await factures(cmd.client)).map(resume).join(' | ')}`);
    assert.deepStrictEqual([(await ouvertes(cmd)).length, (await commande(cmd.id)).dette.statut], [0, 'reglee']);
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  // Abonnement fini : la carte se change sur le client seulement (comme regler.js), et sur ses factures ouvertes.
  async function changerMoyenFini(cmd, jeton) {
    const pm = await carte(cmd.client, jeton);
    await api.customers.update(cmd.client, { invoice_settings: { default_payment_method: pm } });
    for (const f of await ouvertes(cmd)) await api.invoices.update(f.id, { default_payment_method: pm });
  }

  test('10. décès avec un mois refusé : rien n\'est réclamé, la somme reste dans « À faire »', async () => {
    const cmd = await commandeEnService('deces');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    await moisSuivant(cmd, cmd.premier, '1er prélèvement, carte refusée');
    await s.appeler('resilierAbonnement', { fid: cmd.fid, motif: 'deces' }, cmd.payeur);
    await s.calme();
    const abo = await abonnement(cmd.id);
    await avancerA(abo.cancel_at * 1000 + 3 * HEURE, 'date d\'arrêt passée');
    const avant = s.boite.length;
    await avancerA(maintenant() + 9 * s.JOUR, 'neuf jours après');
    await s.tache('restitutions');
    await s.calme();
    const c = await commande(cmd.id);
    const du = (await ouvertes(cmd)).reduce((t, x) => t + x.amount_due, 0);
    noter(`deces : dette ${JSON.stringify([c.dette && c.dette.statut, c.dette && c.dette.montant])}, ouvert chez Stripe ${euros(du)}`);
    assert.deepStrictEqual([c.dette.statut, c.dette.montant], ['a-voir', du]);
    assert.ok(du >= 2990);
    assert.ok(!s.boite.slice(avant).some((m) => m.a === cmd.email && /à régler/.test(m.texte)), 'rien demandé à la famille');
    assert.ok(s.boite.slice(avant).some((m) => /Mois impayés après un décès/.test(m.sujet)), 'Papote prévenu');
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  test('11. SEPA : le dernier mois est refusé par la banque après l\'arrêt, il est réclamé', async () => {
    const cmd = await commandeEnService('sepafin');
    const f1 = await moisSuivant(cmd, cmd.premier, '1er prélèvement');
    assert.strictEqual(f1.status, 'paid');
    await changerMoyen(cmd.client, cmd.id, await mandatSepa(cmd.client, 'FR8420041010050500013M02607', cmd.email));
    await s.appeler('resilierAbonnement', { fid: cmd.fid }, cmd.payeur);
    await s.calme();
    const abo = await abonnement(cmd.id);
    await avancerA(abo.cancel_at * 1000 + 3 * HEURE, 'date d\'arrêt passée');
    const dernier = (await factures(cmd.client)).find((x) => (x.metadata || {}).dernierMois === '1');
    assert.ok(dernier, 'facture du dernier mois');
    await attendreSepa(dernier, cmd.client);
    let c = await commande(cmd.id);
    for (let i = 0; i < 12 && !c.dette; i += 1) {
      await new Promise((ok) => setTimeout(ok, 5000));
      await s.calme();
      c = await commande(cmd.id);
    }
    noter(`sepafin : facture ${resume(await api.invoices.retrieve(dernier.id))}, dernier mois ${(c.dernierMois || {}).statut}, dette ${JSON.stringify([c.dette && c.dette.statut, c.dette && c.dette.montant])}`);
    assert.deepStrictEqual([c.dernierMois.statut, (c.dette || {}).statut, (c.dette || {}).montant], ['echec', 'due', 2990]);
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });

  test('7. retard réglé après l\'annonce de l\'arrêt : mois suivant au prorata, l\'abonnement redevient actif et continue', async () => {
    const { cmd, f, pauseLe } = await refuseeEtEnPause('repart');
    let abo = await abonnement(cmd.id);
    const finMois = finPeriode(abo);
    await avancerA(finMois - s.JOUR, 'veille du mois suivant');
    noter(`repart : veille du mois suivant, Stripe ${(await abonnement(cmd.id)).status}`);
    const b = await brouillonDuMois(cmd, finMois, 'mois suivant, en pause');
    const p = prorata(b);
    noter(`repart : facture du mois en pause ${resume(b)}, prorata ${JSON.stringify(p)}`);
    assert.ok(p, 'jours de pause retirés');
    assert.ok(p.sur - p.jours >= 7 && p.sur - p.jours <= 9, 'seuls les jours avant la pause sont dus');
    assert.strictEqual(b.amount_due, p.attendu);
    // Un matin après l'autre : le brouillon devient payable, puis l'arrêt automatique est annoncé (30 jours de pause).
    await avancerA(finMois + s.JOUR, 'lendemain');
    await s.tache('restitutions');
    await s.calme();
    const payable = await api.invoices.retrieve(b.id);
    noter(`repart : lendemain ${resume(payable)}, Stripe ${(await abonnement(cmd.id)).status}`);
    assert.deepStrictEqual([payable.status, payable.amount_due], ['open', p.attendu]);
    await avancerA(pauseLe + 30 * s.JOUR + 2 * HEURE, '30 jours de pause');
    await s.tache('restitutions');
    await s.calme();
    abo = await abonnement(cmd.id);
    assert.ok(abo.cancel_at, 'arrêt annoncé');
    const du = 2990 + p.attendu;
    assert.strictEqual((await commande(cmd.id)).dette.montant, du);
    const arret = (s.boite.find((m) => m.a === cmd.email && /^Papote s'arrête le /.test(m.sujet)) || {}).texte;
    assert.ok(arret && arret.includes(`${euros(du)} à régler avant le`), `${euros(du)} dans l'e-mail : ${arret}`);
    // Le client règle les deux.
    await avancerA(maintenant() + 3 * s.JOUR, 'le client règle');
    const bonne = await carte(cmd.client, 'pm_card_visa');
    await changerMoyen(cmd.client, cmd.id, bonne);
    await api.invoices.pay(f.id, { payment_method: bonne });
    await s.calme();
    abo = await abonnement(cmd.id);
    noter(`repart : premier mois réglé, Stripe ${abo.status}, arrêt ${abo.cancel_at ? 'toujours prévu' : 'annulé'}`);
    assert.ok(abo.cancel_at, 'il reste un mois à régler');
    await api.invoices.pay(b.id, { payment_method: bonne });
    await s.calme();
    await s.calme();
    abo = await abonnement(cmd.id);
    noter(`repart : tout réglé, Stripe ${abo.status}, arrêt ${abo.cancel_at ? 'TOUJOURS PRÉVU' : 'annulé'}, famille ${(await famille(cmd.fid)).statut}`);
    assert.deepStrictEqual([abo.status, abo.cancel_at], ['active', null]);
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    assert.strictEqual(mailsA(cmd.email).filter((m) => /Papote continue/.test(m)).length, 1);
    // Le mois d'après : ses jours de pause sont retirés aussi, puis Stripe prélève tout seul.
    const s2 = await brouillonDuMois(cmd, finPeriode(abo), 'mois d\'après');
    const p2 = prorata(s2);
    assert.ok(p2, 'jours de pause retirés du mois d\'après');
    await avancerA(maintenant() + 3 * HEURE, 'Stripe prélève');
    const paye = await api.invoices.retrieve(s2.id);
    noter(`repart : mois d'après ${resume(paye)}, prorata ${JSON.stringify(p2)}, Stripe ${(await abonnement(cmd.id)).status}`);
    assert.deepStrictEqual([paye.status, paye.amount_paid], ['paid', p2.attendu]);
    assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  });
}
