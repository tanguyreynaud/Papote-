// Vraie commande de bout en bout avec le VRAI Stripe de test : la page de paiement Stripe est ouverte dans un vrai
// navigateur (Chromium), payée avec la carte de test 4242, puis les vrais événements Stripe vont au webhook des vraies
// fonctions (émulateurs Firebase), jusqu'à la famille préparée, « Préparer l'envoi », la tablette (simulée) reliée et
// le payeur invité, puis une casse (130 €, carte) et une perte (150 €, mandat SEPA, carte SIM comprise depuis le 09/12) prélevées après coup, sans le client.
// Ce que le faux Stripe des autres essais ne voit pas : un réglage refusé par Stripe (accroc 1 du 05/12), le texte
// affiché sur la page (« 36 jours gratuits », accroc 2), une mise à jour d'abonnement refusée, un prélèvement après coup
// refusé (doute B1 de l'audit argent du 11/11 : PaymentIntent sans adresse de retour).
//
// Lancer (GitHub : workflow « Vraie commande », sur le PC : jamais nécessaire) :
//   STRIPE_REEL=sk_test_… npx firebase-tools@14 emulators:exec --only firestore,auth --project demo-papote
//     --config parcours/firebase.json "node --test --test-timeout=600000 parcours/vrai-stripe.reel.js"
//
// STRIPE_REEL : clé secrète d'un BAC À SABLE Stripe (Stripe > menu du compte > Bacs à sable), jamais celle du compte
// de test actuel : celui-ci a un webhook vers le vrai serveur, chaque paiement d'essai créerait une vraie commande
// dans la vraie base. L'essai refuse de tourner si le compte a un webhook. La clé n'est jamais écrite dans un journal.
// Sans STRIPE_REEL, l'essai est sauté (et le dit).

const test = require('node:test');
const assert = require('node:assert');

const CLE = process.env.STRIPE_REEL || '';
if (!CLE) {
  test('vrai Stripe : sauté (secret STRIPE_BAC_A_SABLE absent)', { skip: 'STRIPE_REEL absent : ajoutez le secret GitHub STRIPE_BAC_A_SABLE' }, () => {});
} else {
  const s = require('./simulation');
  const a = require('./acteurs');
  const { mailsA, commande } = require('./commun');
  const api = s.stripeReel.api;
  const { tarifsDuBacASable, payerSurLaVraiePage } = require('./page-stripe');

  const clients = [];
  test.before(async () => {
    await s.demarrer(); // refuse un compte Stripe qui a un webhook (simulation.js, bacASableSansWebhook)
    await tarifsDuBacASable(api);
  });
  test.after(async () => {
    // Ménage dans le bac à sable : abonnements arrêtés, clients effacés.
    for (const c of clients) await api.customers.del(c).catch(() => null);
    await s.arreter();
  });

  test('vrai Stripe : commande sur le site, vraie page de paiement, webhook, préparation, tablette reliée, payeur invité, casse 130 € (carte) et perte 150 € (SEPA) prélevées après coup', async () => {
    await s.remettreAZero();
    const email = `essai.${Date.now()}@exemple.fr`;
    const payeur = await s.compte('Tanguy', email);
    const t = await a.tablettePreparee();
    await a.afficherCode(t);

    // 1. [accroc 1] Le site ouvre une vraie page de paiement : Stripe refuse un réglage qu'il n'accepte pas.
    const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email, accord: '1' } });
    assert.strictEqual(r.statut, 303, `commander : ${r.statut}`);
    assert.match(r.redirection || '', /^https:\/\/checkout\.stripe\.com\//,
      `[accroc 1] la page de paiement ne s'ouvre pas (retour vers ${r.redirection}) : ${s.journal.filter((l) => /^error/.test(l)).join(' | ')}`);
    const sessionId = (await s.db.collection('reservations').get()).docs.map((d) => d.get('session')).find(Boolean);
    assert.ok(sessionId, 'page de paiement notée sur la réservation');
    s.stripeReel.nos.add(sessionId);

    // 2. Paiement sur la vraie page. Le client est noté pour le ménage dès le paiement, avant toute vérification.
    let texte;
    try {
      texte = await payerSurLaVraiePage(r.redirection, { email });
    } finally {
      const fin = await api.checkout.sessions.retrieve(sessionId);
      if (fin.customer) { clients.push(fin.customer); s.stripeReel.nos.add(fin.customer); }
      if (fin.status === 'open') await api.checkout.sessions.expire(sessionId).catch(() => null);
    }
    //    [accroc 2] Ce que la page annonce : la mise en service aujourd'hui, jamais de « jours gratuits ».
    //    Noté, puis l'essai continue jusqu'au bout pour voir tous les accrocs d'un passage.
    const accrocs = [];
    //    Correctif du lot l : 30 jours au plus (voir vraie-commande-05-12.parcours.js).
    const annonce = texte.match(/(\d+)\s+jours?\s+gratuits?|(\d+)\s+days?\s+free/i);
    if (annonce && Number(annonce[1] || annonce[2]) > 30) accrocs.push(`[accroc 2] la page de paiement annonce « ${annonce[0]} » (30 au plus)`);
    // Le montant se vérifie chez Stripe : la page convertit la devise selon le pays du visiteur (dollars sur GitHub).

    // 3. Vrais événements Stripe → webhook : commande, famille préparée, payeur invité. La commande est retrouvée par
    //    son e-mail (quel que soit le mode de la page : abonnement, ou paiement puis abonnement créé par le serveur).
    const session = await api.checkout.sessions.retrieve(sessionId);
    assert.strictEqual(session.status, 'complete');
    assert.strictEqual(session.currency, 'eur');
    assert.strictEqual(session.amount_total, 6000, '60 € payés aujourd\'hui');
    let trouvee = null;
    for (let i = 0; i < 10 && !trouvee; i += 1) {
      await s.calme();
      trouvee = (await s.db.collection('commandes').where('email', '==', email).get()).docs[0] || null;
    }
    assert.ok(trouvee, 'commande créée par le webhook (vrais événements Stripe)');
    const id = trouvee.id;
    let c = trouvee.data();
    assert.strictEqual(c.expedition, 'a-preparer');
    assert.ok(c.fid && c.famillePreparee, 'famille préparée au paiement');
    assert.ok(await s.lire(`families/${c.fid}/invitations/${email}`), 'payeur invité');
    assert.ok(mailsA(email).some((m) => /commande/i.test(m)), 'e-mail de confirmation');
    const encaisse = (await api.charges.list({ customer: session.customer, limit: 10 })).data
      .filter((x) => x.status === 'succeeded').reduce((t, x) => t + x.amount, 0);
    assert.strictEqual(encaisse, 6000, '60 € de mise en service encaissés, rien de plus aujourd\'hui');

    // 4. « Préparer l'envoi » puis « Colis déposé » : le premier prélèvement est recalé chez le vrai Stripe.
    await a.preparerEtEnvoyer(id, t);
    c = await commande(id);
    assert.strictEqual(c.expedition, 'envoyee');
    const abo = (await api.subscriptions.list({ customer: session.customer, limit: 3 })).data[0];
    assert.ok(abo, 'abonnement chez Stripe');
    // Toujours en euros, même pour un visiteur hors zone euro (GitHub tourne aux États-Unis) : sinon pas de SEPA.
    assert.strictEqual(abo.currency, 'eur', 'abonnement en euros');
    const premier = require('../abonnement').premierPrelevementDe(abo, Date.now());
    assert.ok(Math.abs(premier - (Date.now() + 33 * s.JOUR)) < 2 * s.JOUR, 'premier prélèvement 30 jours après la réception estimée');

    // 5. Colis déposé : la tablette n'est reliée qu'à son premier code chez le proche (l'accroc 6, remise en main
    //    propre, est vérifié dans vraie-commande-05-12.parcours.js).
    await a.afficherCode(t);
    await a.entrerDansLaFamille(t);
    await a.entrerParInvitation(payeur, c.fid);
    assert.strictEqual((await s.lire(`families/${c.fid}`)).createdBy, payeur.uid, 'le payeur est responsable');

    // 6. Casse (130 €) prélevée APRÈS COUP sur la carte enregistrée à la commande, sans le client (off_session) : le
    //    doute B1 de l'audit argent du 11/11 (Stripe exigerait une adresse de retour) n'avait jamais été levé en vrai.
    //    Même chemin que les 150 € du matériel non rendu (gestion.js, preleverMateriel).
    const neuve1 = await a.tablettePreparee();
    await a.simSurTablette(neuve1);
    const remplacer = (neuve, raison, motif) => s.appeler('gestionStock', {
      action: 'remplacer', commande: id, element: 'tablette', nouveau: neuve.fiche, raison, motif,
    }, a.TANGUY);
    const casse = await remplacer(neuve1, 'casse', 'écran');
    assert.strictEqual(casse.montant, 13000, 'casse : 130 €');
    await s.calme();
    c = await commande(id);
    assert.strictEqual(c.remplacement.statut, 'preleve', `casse : ${JSON.stringify(c.remplacement)}`);
    const pi130 = await api.paymentIntents.retrieve(c.remplacement.paiement, { expand: ['payment_method'] });
    assert.deepStrictEqual([pi130.status, pi130.amount, pi130.currency, pi130.payment_method.type], ['succeeded', 13000, 'eur', 'card'],
      'casse : 130 € vraiment prélevés sur la carte');
    // Le sujet ne dit pas le montant (« Votre tablette Papote est remplacée ») : on lit le texte de l'e-mail.
    assert.ok(s.boite.some((m) => m.a === email && /130/.test(m.texte || '') && /cassée/i.test(m.texte || '')), 'e-mail du prélèvement de la casse');

    // 7. Perte (200 €, carte SIM comprise) par prélèvement SEPA : le client a remplacé sa carte par un mandat SEPA (IBAN de test de
    //    Stripe qui accepte). Le prélèvement part « en cours » (la banque répond plus tard) et n'est jamais refusé.
    const mandat = await api.setupIntents.create({
      customer: session.customer, payment_method_types: ['sepa_debit'], confirm: true, usage: 'off_session',
      payment_method_data: { type: 'sepa_debit', sepa_debit: { iban: 'FR1420041010050500013M02606' }, billing_details: { name: 'Tanguy Essai', email } },
      mandate_data: { customer_acceptance: { type: 'online', online: { ip_address: '127.0.0.1', user_agent: 'Essai Papote' } } },
    });
    assert.strictEqual(mandat.status, 'succeeded', 'mandat SEPA de test enregistré');
    await api.subscriptions.update(abo.id, { default_payment_method: mandat.payment_method });
    await s.calme();
    // La remplaçante est partie, arrivée et allumée : tant qu'elle est chez Papote, rien de plus n'est prélevé (01/01).
    await s.appeler('gestionStock', { action: 'renvoyee', commande: id }, a.TANGUY);
    await a.afficherCode(neuve1);
    await a.entrerDansLaFamille(neuve1);
    await s.calme();
    const neuve2 = await a.tablettePreparee();
    await a.simSurTablette(neuve2);
    const perte = await remplacer(neuve2, 'perte', 'perdue');
    assert.strictEqual(perte.montant, 20000, 'perte : 200 €');
    await s.calme();
    c = await commande(id);
    assert.strictEqual(c.remplacement.statut, 'preleve', `perte : ${JSON.stringify(c.remplacement)}`);
    let piPerte = await api.paymentIntents.retrieve(c.remplacement.paiement, { expand: ['payment_method'] });
    assert.deepStrictEqual([piPerte.amount, piPerte.currency, piPerte.payment_method.type], [20000, 'eur', 'sepa_debit'], 'perte : 200 € par prélèvement SEPA');
    // La banque de test répond en quelques secondes ou minutes : on attend 30 secondes au plus, seul un refus compte.
    for (let i = 0; i < 6 && piPerte.status === 'processing'; i += 1) {
      await new Promise((ok) => setTimeout(ok, 5000));
      piPerte = await api.paymentIntents.retrieve(piPerte.id);
    }
    assert.ok(['processing', 'succeeded'].includes(piPerte.status), `perte : prélèvement SEPA ${piPerte.status} (${(piPerte.last_payment_error || {}).message || ''})`);
    console.log(`Prélèvements après coup : 130 € carte ${pi130.status}, 140 € SEPA ${piPerte.status}`);

    // [accroc 7] et toute autre erreur des fonctions (webhook refusé, logger.error, secret non déclaré).
    await s.calme();
    s.secretsLus.forEach((m) => { accrocs.push(`[accroc 7] ${m}`); s.erreurs.splice(s.erreurs.indexOf(m), 1); });
    assert.deepStrictEqual(s.erreurs, [], 'erreurs des fonctions pendant la vraie commande');
    assert.deepStrictEqual(accrocs, [], `accrocs du 05/12 encore là :\n- ${accrocs.join('\n- ')}`);
  });
  // Code promo (Tanguy, 23/12/2026) : un code à 100 % pour toujours, utilisable une seule fois, tapé sur la vraie page.
  // Rien n'est payé ni aujourd'hui ni ensuite : 0 € à la commande, factures de l'abonnement à 0 €, pas de dernier mois à
  // l'arrêt (facture faite à part par Papote, que Stripe ne remise pas seul). Le code ne sert pas deux fois.
  test('vrai Stripe : code promo 100 % pour toujours, une seule utilisation : 0 € à la commande, 0 € les mois suivants, rien à l\'arrêt', async () => {
    await s.remettreAZero();
    const email = `promo.${Date.now()}@exemple.fr`;
    await s.compte('Tanguy', email);
    const t = await a.tablettePreparee();
    await a.afficherCode(t);
    const coupon = await api.coupons.create({ percent_off: 100, duration: 'forever', name: 'Essai Papote 100 %' });
    const nomCode = `ESSAI${Date.now().toString(36).toUpperCase()}`;
    const code = await api.promotionCodes.create({ coupon: coupon.id, code: nomCode, max_redemptions: 1 });

    try {
      const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email } });
      assert.strictEqual(r.statut, 303, `commander : ${r.statut}`);
      assert.match(r.redirection || '', /^https:\/\/checkout\.stripe\.com\//, 'page de paiement ouverte');
      const sessionId = (await s.db.collection('reservations').get()).docs.map((d) => d.get('session')).find(Boolean);
      s.stripeReel.nos.add(sessionId);
      try {
        await payerSurLaVraiePage(r.redirection, { email, codePromo: nomCode });
      } finally {
        const fin = await api.checkout.sessions.retrieve(sessionId);
        if (fin.customer) { clients.push(fin.customer); s.stripeReel.nos.add(fin.customer); }
        if (fin.status === 'open') await api.checkout.sessions.expire(sessionId).catch(() => null);
      }
      const session = await api.checkout.sessions.retrieve(sessionId);
      assert.strictEqual(session.status, 'complete');
      assert.strictEqual(session.amount_total, 0, '0 € aujourd\'hui avec le code');
      // Stripe écrit « paid » pour un abonnement à 0 € (« no_payment_required » ailleurs) : jamais « unpaid ».
      assert.ok(['paid', 'no_payment_required'].includes(session.payment_status), `paiement : ${session.payment_status}`);

      // Le webhook crée la commande « à préparer », comme une commande payée, avec le code noté.
      let trouvee = null;
      for (let i = 0; i < 10 && !trouvee; i += 1) {
        await s.calme();
        trouvee = (await s.db.collection('commandes').where('email', '==', email).get()).docs[0] || null;
      }
      assert.ok(trouvee, 'commande créée par le webhook');
      const id = trouvee.id;
      let c = trouvee.data();
      assert.strictEqual(c.expedition, 'a-preparer', 'commande à 0 € à préparer');
      assert.ok(c.fid && c.famillePreparee, 'famille préparée');
      assert.strictEqual(c.payeAujourdhui, 0);
      assert.deepStrictEqual({ code: c.codePromo.code, pourcent: c.codePromo.pourcent, duree: c.codePromo.duree },
        { code: nomCode, pourcent: 100, duree: 'forever' }, `code promo noté : ${JSON.stringify(c.codePromo)}`);
      const confirmation = s.boite.find((m) => m.a === email && /Merci pour votre commande/.test(m.sujet || ''));
      assert.ok(confirmation, 'e-mail de confirmation');
      assert.match(confirmation.texte || '', /Réglé : rien \(code promo\)/);
      assert.doesNotMatch(confirmation.texte || '', /60 €/);
      const encaisse = (await api.charges.list({ customer: session.customer, limit: 10 })).data.filter((x) => x.status === 'succeeded');
      assert.deepStrictEqual(encaisse, [], 'rien encaissé');
      // La carte est quand même enregistrée (payment_method_collection « always »).
      const abo = (await api.subscriptions.list({ customer: session.customer, limit: 3 })).data[0];
      assert.ok(abo && abo.default_payment_method, 'carte enregistrée sur l\'abonnement malgré les 0 €');

      // Le code ne sert qu'une fois.
      assert.strictEqual((await api.promotionCodes.retrieve(code.id)).times_redeemed, 1);
      await assert.rejects(api.checkout.sessions.create({
        mode: 'subscription', line_items: [{ price: abo.items.data[0].price.id, quantity: 1 }],
        discounts: [{ promotion_code: code.id }], success_url: 'https://mapapote.fr/merci.html', cancel_url: 'https://mapapote.fr/',
      }), 'deuxième utilisation du code refusée par Stripe');

      // Envoi, puis prochaine facture de l'abonnement : 0 €.
      await a.preparerEtEnvoyer(id, t);
      const apercu = await api.invoices.createPreview({ subscription: abo.id });
      assert.strictEqual(apercu.amount_due, 0, `mois suivant : ${apercu.amount_due} centimes dus`);

      // Résiliation (arrêt demandé) : le dernier mois facturé à part par Papote tient compte du code, rien n'est prélevé.
      // Colis retiré avant l'arrêt : jamais retiré, il n'y a pas de dernier mois du tout (01/01).
      await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
      await s.calme();
      await api.subscriptions.cancel(abo.id);
      await s.calme();
      c = await commande(id);
      assert.deepStrictEqual([c.dernierMois && c.dernierMois.statut, c.dernierMois && c.dernierMois.motif], ['aucun', 'code promo'],
        `dernier mois : ${JSON.stringify(c.dernierMois)}`);
      const factures = (await api.invoices.list({ customer: session.customer, limit: 20 })).data;
      assert.ok(factures.every((f) => f.amount_due === 0 && f.amount_paid === 0), `factures : ${factures.map((f) => `${f.id} ${f.amount_due}`).join(', ')}`);
      assert.deepStrictEqual((await api.charges.list({ customer: session.customer, limit: 10 })).data, [], 'toujours rien encaissé');

      await s.calme();
      s.secretsLus.forEach((m) => s.erreurs.splice(s.erreurs.indexOf(m), 1));
      assert.deepStrictEqual(s.erreurs, [], 'erreurs des fonctions pendant la commande avec code promo');
    } finally {
      await api.promotionCodes.update(code.id, { active: false }).catch(() => null);
      await api.coupons.del(coupon.id).catch(() => null);
    }
  });

  // Code promo qui n'offre que les 60 € (« une fois »), puis paiement contesté (30/12) : ce que le faux Stripe imitait.
  // Le mois suivant et le dernier mois restent dus en entier ; la carte de test de Stripe conteste ensuite ce dernier mois.
  test('vrai Stripe : code promo « une fois » (60 € offerts, mois dus), puis dernier mois contesté à la banque et repris', async () => {
    await s.remettreAZero();
    const email = `unefois.${Date.now()}@exemple.fr`;
    const t = await a.tablettePreparee();
    await a.afficherCode(t);
    const coupon = await api.coupons.create({ percent_off: 100, duration: 'once', name: 'Essai Papote mise en service offerte' });
    const nomCode = `UNEFOIS${Date.now().toString(36).toUpperCase()}`;
    const code = await api.promotionCodes.create({ coupon: coupon.id, code: nomCode, max_redemptions: 1 });
    try {
      const r = await s.requete('commander', { query: { formule: 'sim', tablette: 'incluse', ...a.RELAIS, email } });
      assert.match(r.redirection || '', /^https:\/\/checkout\.stripe\.com\//, 'page de paiement ouverte');
      const sessionId = (await s.db.collection('reservations').get()).docs.map((d) => d.get('session')).find(Boolean);
      s.stripeReel.nos.add(sessionId);
      try {
        await payerSurLaVraiePage(r.redirection, { email, codePromo: nomCode, prefixe: 'une-fois-' });
      } finally {
        const fin = await api.checkout.sessions.retrieve(sessionId);
        if (fin.customer) { clients.push(fin.customer); s.stripeReel.nos.add(fin.customer); }
        if (fin.status === 'open') await api.checkout.sessions.expire(sessionId).catch(() => null);
      }
      const session = await api.checkout.sessions.retrieve(sessionId);
      assert.strictEqual(session.amount_total, 0, '0 € aujourd\'hui avec le code');
      let trouvee = null;
      for (let i = 0; i < 10 && !trouvee; i += 1) {
        await s.calme();
        trouvee = (await s.db.collection('commandes').where('email', '==', email).get()).docs[0] || null;
      }
      assert.ok(trouvee, 'commande créée par le webhook');
      const id = trouvee.id;
      assert.strictEqual(trouvee.get('codePromo').duree, 'once');
      await a.preparerEtEnvoyer(id, t);
      const abo = await api.subscriptions.retrieve(id, { expand: ['discounts'] });
      console.log(`Après la commande : remises encore sur l'abonnement = ${JSON.stringify((abo.discounts || []).map((d) => ({ duree: d.coupon && d.coupon.duration, fin: d.end })))}`);
      const apercu = await api.invoices.createPreview({ subscription: id });
      assert.strictEqual(apercu.amount_due, 2990, `mois suivant : ${apercu.amount_due} centimes dus`);

      // Dernier mois à l'arrêt : 29,90 € en entier, sur une carte dont le porteur conteste tout de suite le paiement.
      const carte = await api.paymentMethods.attach('pm_card_createDispute', { customer: session.customer });
      await api.subscriptions.update(id, { default_payment_method: carte.id });
      // Colis retiré avant l'arrêt : jamais retiré, rien ne serait dû (01/01).
      await s.db.doc(`commandes/${id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
      await s.calme();
      await api.subscriptions.cancel(id);
      let c;
      for (let i = 0; i < 10; i += 1) {
        await s.calme();
        c = await commande(id);
        if ((c.contestations || []).length) break;
      }
      assert.deepStrictEqual([c.dernierMois && c.dernierMois.statut, c.dernierMois && c.dernierMois.montant], ['fait', 2990], JSON.stringify(c.dernierMois));
      assert.deepStrictEqual((c.contestations || []).map((x) => x.montant), [2990], 'contestation notée sur la commande');
      const [litige] = c.contestations;
      const paiement = (await api.disputes.retrieve(litige.id)).payment_intent;
      await assert.rejects(api.refunds.create({ payment_intent: paiement }), (e) => {
        console.log(`Remboursement d'un paiement contesté : ${e.code} / ${e.message}`);
        return require('../gestion').repriseParLaBanque(e);
      }, 'remboursement impossible, reconnu par Papote');

      // Litige perdu (preuve de test de Stripe) : le message de fin arrive, la somme reste à suivre.
      await api.disputes.update(litige.id, { evidence: { uncategorized_text: 'losing_evidence' }, submit: true });
      for (let i = 0; i < 10; i += 1) {
        await s.calme();
        c = await commande(id);
        if (c.contestations[0].issue) break;
      }
      assert.strictEqual(c.contestations[0].issue, 'perdue');
      assert.match(require('../contestations').ligne(c, (x) => `${x / 100} €`), /repris par la banque .* 29.9 €/);
      s.secretsLus.forEach((m) => s.erreurs.splice(s.erreurs.indexOf(m), 1));
      assert.deepStrictEqual(s.erreurs, [], 'erreurs des fonctions');
    } finally {
      await api.promotionCodes.update(code.id, { active: false }).catch(() => null);
      await api.coupons.del(coupon.id).catch(() => null);
    }
  });
}
