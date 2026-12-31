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
  const {
    brancher, s, a, api, HEURE, euros, jour, noter, mailsA, commande, avancerA, maintenant, abonnement, finPeriode, factures, resume, famille, changerMoyen, carte, mandatSepa, attendreSepa, commandeEnService, moisSuivant, accrocs, erreursFonctions, brouillonDuMois, prorata, refuseeEtEnPause,
  } = require('./horloges');
  brancher();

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
