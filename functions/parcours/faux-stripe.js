// Stripe simulé pour les tests du parcours client : tout reste en mémoire, rien ne part chez Stripe
// et rien n'est payé. Seules les méthodes dont les fonctions se servent existent ; une méthode
// absente fait échouer le test (on voit tout de suite qu'il faut la simuler).
//
// En plus de l'API, des commandes « du test » jouent ce que ferait le client ou sa banque :
//   payerSession(id, client)  le client remplit la page de paiement (SEPA) et valide
//   evenements                événements que Stripe enverrait au webhook (vidés par la simulation)

const TARIFS = {
  papote_wifi_incluse: { montant: 1990, recurrent: true },
  papote_sim_incluse: { montant: 2990, recurrent: true },
  papote_wifi_achetee: { montant: 2000, recurrent: true },
  papote_sim_achetee: { montant: 2500, recurrent: true },
  papote_mise_en_service: { montant: 6000, recurrent: false },
};

function creerFauxStripe(horloge) {
  let compteur = 0;
  const id = (prefixe) => `${prefixe}_test${String(++compteur).padStart(6, '0')}`;
  const secondes = () => Math.floor(horloge() / 1000);
  const etat = {
    sessions: new Map(), abonnements: new Map(), clients: new Map(), factures: new Map(),
    paiements: new Map(), mandats: new Map(), coupons: new Map(), refus: new Set(), remboursements: [], lignes: [], evenements: [], avoirs: [], litiges: [],
  };
  const charges = () => [...etat.paiements.values()].map((p) => p.latest_charge).filter(Boolean);
  const prix = new Map(Object.entries(TARIFS).map(([cle, t]) => [`price_${cle}`, {
    id: `price_${cle}`, lookup_key: cle, unit_amount: t.montant, currency: 'eur', active: true,
    recurring: t.recurrent ? { interval: 'month' } : null, product: `prod_${cle}`,
  }]));
  const introuvable = (quoi, x) => Object.assign(new Error(`No such ${quoi}: '${x}'`), { code: 'resource_missing', statusCode: 404 });
  const lire = (table, quoi, x) => {
    const o = etat[table].get(x);
    if (!o) throw introuvable(quoi, x);
    return o;
  };
  const copie = (o) => structuredClone(o);
  // Liste Stripe : promesse de { data } qu'on peut aussi parcourir avec « for await » (pagination automatique).
  const liste = (elements) => {
    const p = Promise.resolve({ data: elements.map(copie), has_more: false });
    p[Symbol.asyncIterator] = async function* parcourir() { yield* elements.map(copie); };
    return p;
  };
  const evenement = (type, objet) => etat.evenements.push({ id: id('evt'), type, data: { object: copie(objet) } });

  // Paiement réussi d'une facture : PaymentIntent + charge, comme un prélèvement SEPA abouti.
  function payer(facture, client) {
    const pi = {
      id: id('pi'), amount: facture.amount_due, currency: 'eur', status: 'succeeded', customer: client.id,
      metadata: { ...(facture.metadata || {}) }, invoice: facture.id, description: facture.description || null,
    };
    pi.created = secondes();
    pi.latest_charge = {
      id: id('ch'), object: 'charge', amount: pi.amount, amount_refunded: 0, payment_intent: pi.id, status: 'succeeded',
      customer: client.id, invoice: facture.id, description: facture.description || null, metadata: {}, created: secondes(), refunded: false,
    };
    etat.paiements.set(pi.id, pi);
    numeroter(facture);
    Object.assign(facture, { status: 'paid', amount_paid: facture.amount_due, payment_intent: pi.id });
    return pi;
  }

  function nouvelleFacture(client, { lignes, abonnement = null, metadata = {}, description = null, raison = null }) {
    const f = {
      id: id('in'), customer: client.id, subscription: abonnement, status: 'draft', metadata, description,
      lines: { data: lignes }, amount_due: lignes.reduce((t, l) => t + l.amount, 0), amount_paid: 0, payment_intent: null,
      created: secondes(), billing_reason: raison || 'manual',
    };
    etat.factures.set(f.id, f);
    return f;
  }

  // Comme Stripe : une facture reçoit son numéro (suivi, sans trou) et son PDF quand elle est finalisée.
  function numeroter(f) {
    if (f.number) return;
    const rang = [...etat.factures.values()].filter((x) => x.number).length + 1;
    f.number = `PAP-${String(rang).padStart(4, '0')}`;
    f.invoice_pdf = `https://pay.stripe.test/invoice/${f.id}/pdf`;
    f.hosted_invoice_url = `https://pay.stripe.test/invoice/${f.id}`;
  }

  const api = {
    prices: {
      list: ({ lookup_keys: cles }) => liste([...prix.values()].filter((p) => cles.includes(p.lookup_key))),
    },
    // Comme Stripe : la limite « s'applique à » (applies_to) n'est donnée que si on la demande.
    coupons: {
      retrieve: async (x, options = {}) => {
        const { applies_to: limite, ...c } = copie(lire('coupons', 'coupon', x));
        return (options.expand || []).includes('applies_to') && limite ? { ...c, applies_to: limite } : c;
      },
    },
    checkout: {
      sessions: {
        create: async (params) => {
          if (params.expires_at && params.expires_at < secondes() + 30 * 60 - 5) {
            throw new Error('expires_at doit être au moins 30 minutes après maintenant');
          }
          // Comme Stripe : la date de départ ne peut pas dépasser la prochaine échéance naturelle (un mois plus tard).
          // Comme Stripe : pas de prorata « none » avec un prix unique dans la page, et un essai d'au moins 48 h.
          const sd = params.subscription_data || {};
          const unique = (params.line_items || []).some((l) => { const pr = prix.get(l.price); return pr && !pr.recurring; });
          if (sd.proration_behavior === 'none' && unique) throw new Error('You cannot set `proration_behavior` to `none` in a Checkout Session with one-time prices.');
          if (sd.trial_end && sd.trial_end < secondes() + 48 * 3600) throw new Error('trial_end must be at least 48 hours in the future');
          const ancre = sd.billing_cycle_anchor;
          if (ancre) {
            const d = new Date(horloge());
            d.setUTCMonth(d.getUTCMonth() + 1);
            if (ancre * 1000 > d.getTime()) throw new Error('billing_cycle_anchor cannot be later than next natural billing date');
          }
          const s = {
            id: id('cs'), object: 'checkout.session', status: 'open', payment_status: 'unpaid', mode: params.mode,
            url: null, metadata: { ...(params.metadata || {}) }, customer: params.customer || null,
            customer_email: params.customer_email || null, customer_details: null, subscription: null,
            amount_total: null, created: secondes(), params: copie(params),
          };
          s.url = `https://checkout.stripe.test/${s.id}`;
          etat.sessions.set(s.id, s);
          return copie(s);
        },
        retrieve: async (x) => copie(lire('sessions', 'checkout.session', x)),
        // Comme Stripe : seule une page encore ouverte peut être fermée ; l'événement « expired » part ensuite.
        expire: async (x) => {
          const s = lire('sessions', 'checkout.session', x);
          if (s.status !== 'open') throw Object.assign(new Error('Only Checkout Sessions with a status in ["open"] can be expired.'), { type: 'StripeInvalidRequestError', statusCode: 400 });
          s.status = 'expired';
          evenement('checkout.session.expired', s);
          return copie(s);
        },
      },
    },
    customers: {
      update: async (x, maj) => {
        const c = lire('clients', 'customer', x);
        // Moyen de paiement par défaut changé (mandat SEPA signé, passerAuSepa) : c'est lui qui sera prélevé.
        const pm = maj.invoice_settings && maj.invoice_settings.default_payment_method;
        if (pm && etat.mandats.has(pm)) { c.moyen = copie(etat.mandats.get(pm).moyen); c.carteExpiree = !!c.moyen.card && c.moyen.card.last4 === '0341'; }
        return Object.assign(c, copie(maj));
      },
      retrieve: async (x) => copie(lire('clients', 'customer', x)),
    },
    subscriptions: {
      list: ({ status } = {}) => liste([...etat.abonnements.values()].filter((a) => !status || status === 'all' || a.status === status)),
      retrieve: async (x, options = {}) => {
        const a = copie(lire('abonnements', 'subscription', x));
        const etendre = options.expand || [];
        const idClient = a.customer;
        if (etendre.includes('customer')) a.customer = copie(lire('clients', 'customer', a.customer));
        if (etendre.includes('default_payment_method')) {
          const c = etat.clients.get(idClient);
          a.default_payment_method = c ? copie(c.moyen) : null;
        }
        return a;
      },
      update: async (x, maj) => {
        const a = lire('abonnements', 'subscription', x);
        for (const [k, v] of Object.entries(maj)) {
          if (k === 'proration_behavior') continue;
          if (k === 'metadata') a.metadata = { ...v };
          else if (k === 'trial_end') {
            // Comme Stripe : un abonnement actif repasse en essai jusqu'à cette date, qui devient le début des mois.
            a.trial_end = v;
            a.status = 'trialing';
            a.billing_cycle_anchor = v;
            a.current_period_end = v;
            a.items.data[0].current_period_end = v;
          }
          else if (k === 'cancel_at') a.cancel_at = v === '' ? null : v;
          else if (k === 'pause_collection') a.pause_collection = v === '' ? null : v;
          else a[k] = v;
        }
        evenement('customer.subscription.updated', a);
        return copie(a);
      },
      cancel: async (x) => {
        const a = lire('abonnements', 'subscription', x);
        if (a.status === 'canceled') throw new Error('Subscription already canceled');
        a.status = 'canceled';
        a.canceled_at = secondes();
        a.ended_at = secondes();
        a.cancellation_details = { reason: 'cancellation_requested' };
        evenement('customer.subscription.deleted', a);
        return copie(a);
      },
    },
    invoices: {
      list: ({ subscription, customer, status, created }) => liste([...etat.factures.values()]
        .filter((f) => (!subscription || f.subscription === subscription) && (!customer || f.customer === customer)
          && (!status || f.status === status) && (!created || !created.gte || f.created >= created.gte)
          && (!created || !created.lt || f.created < created.lt))),
      retrieve: async (x, options = {}) => {
        const f = copie(lire('factures', 'invoice', x));
        if ((options.expand || []).includes('payment_intent.latest_charge') && f.payment_intent) f.payment_intent = copie(lire('paiements', 'payment_intent', f.payment_intent));
        return f;
      },
      // Seule recherche utilisée : metadata['charge']:'ch_…' (facture déjà faite pour un prélèvement hors abonnement).
      search: async ({ query }) => {
        const m = /metadata\['(\w+)'\]:'([^']+)'/.exec(query || '');
        return { data: m ? [...etat.factures.values()].filter((f) => (f.metadata || {})[m[1]] === m[2]).map(copie) : [] };
      },
      create: async ({ customer, metadata }) => {
        const client = lire('clients', 'customer', customer);
        const lignes = etat.lignes.filter((l) => l.customer === customer && !l.facture);
        const f = nouvelleFacture(client, { lignes, metadata });
        lignes.forEach((l) => { l.facture = f.id; });
        return copie(f);
      },
      finalizeInvoice: async (x) => {
        const f = lire('factures', 'invoice', x);
        numeroter(f);
        f.status = 'open';
        return copie(f);
      },
      voidInvoice: async (x) => {
        const f = lire('factures', 'invoice', x);
        if (f.status !== 'open') throw new Error(`You can only void open invoices (${f.status})`);
        // Comme Stripe (vu avec le vrai, 31/12) : pas d'annulation tant que son prélèvement est à la banque.
        const enCours = f.payment_intent && etat.paiements.get(f.payment_intent);
        if (enCours && enCours.status === 'processing') throw new Error('This invoice can\'t be modified while a payment on it is still pending. Wait for the payment to clear, then try again.');
        f.status = 'void';
        // Comme Stripe : la facture annulée ne compte plus, l'abonnement « past_due » sans autre impayé redevient « active ».
        const a = f.subscription && etat.abonnements.get(f.subscription);
        if (a && a.status === 'past_due' && ![...etat.factures.values()].some((x) => x.subscription === a.id && x.status === 'open')) {
          a.status = 'active';
          evenement('customer.subscription.updated', a);
        }
        return copie(f);
      },
      pay: async (x, { payment_method: avec, paid_out_of_band: hors } = {}) => {
        const f = lire('factures', 'invoice', x);
        // Payée hors Stripe (matériel déjà prélevé à part) : aucun paiement rattaché, 0 payé et tout dû (vu chez le vrai Stripe 31/12).
        if (hors) {
          Object.assign(f, { status: 'paid', paid_out_of_band: true, amount_paid: 0, amount_remaining: f.amount_due, status_transitions: { paid_at: secondes() } });
          return copie(f);
        }
        const client = lire('clients', 'customer', f.customer);
        const refusee = avec && etat.mandats.has(avec) && (etat.mandats.get(avec).moyen.card || {}).last4 === '0341';
        // Comme Stripe : carte expirée, la facture reste ouverte (payable depuis sa page) et le refus part au webhook.
        if (avec ? refusee : client.carteExpiree) {
          evenement('invoice.payment_failed', f);
          throw Object.assign(new Error('Your card has expired.'), { code: 'expired_card', type: 'StripeCardError', statusCode: 402 });
        }
        payer(f, client);
        // SEPA lent (banqueLente) : facture encore ouverte, la banque répondra (banqueRepond).
        if (client.banqueLente) { mettreEnRoute(etat.paiements.get(f.payment_intent), f); return copie(f); }
        evenement('invoice.paid', f);
        revenirActif(f);
        return copie(f);
      },
    },
    invoiceItems: {
      // Seule liste utilisée : les lignes en attente d'un client, pas encore sur une facture.
      list: ({ customer }) => liste(etat.lignes.filter((l) => l.customer === customer && !l.facture)),
      create: async ({ customer, amount, description, metadata, invoice }) => {
        const l = { id: id('ii'), customer, amount, description, metadata };
        // Comme Stripe : ajoutée à cette facture, qui doit être en brouillon.
        if (invoice) {
          const f = lire('factures', 'invoice', invoice);
          if (f.status !== 'draft') throw new Error(`Invoice is not editable (${f.status})`);
          f.lines.data.push(l);
          f.amount_due += amount;
          return copie(l);
        }
        etat.lignes.push(l);
        return copie(l);
      },
    },
    // Moyen de paiement enregistré d'un client (gestion.js, preleverMateriel : son type exact).
    paymentMethods: {
      retrieve: async (x) => {
        const c = [...etat.clients.values()].find((k) => k.moyen && k.moyen.id === x);
        if (!c) throw introuvable('payment_method', x);
        return copie(c.moyen);
      },
    },
    paymentIntents: {
      retrieve: async (x, options = {}) => {
        const p = copie(lire('paiements', 'payment_intent', x));
        if ((options.expand || []).includes('invoice') && p.invoice) p.invoice = copie(lire('factures', 'invoice', p.invoice));
        return p;
      },
      list: ({ customer } = {}) => liste([...etat.paiements.values()].filter((p) => !customer || p.customer === customer).reverse()),
      // Comme Stripe : une même clé d'idempotence rend le même paiement, sans prélever deux fois.
      create: async ({ amount, customer, description, metadata }, options = {}) => {
        const cle = options.idempotencyKey;
        const deja = cle && [...etat.paiements.values()].find((p) => p.cle === cle);
        if (deja) return copie(deja);
        const client = lire('clients', 'customer', customer);
        const refus = () => Object.assign(new Error('Your card has expired.'), { code: 'expired_card', type: 'StripeCardError', statusCode: 402 });
        // Comme Stripe : un refus est redonné à la même clé, même si la carte a changé entre-temps.
        if (cle && etat.refus.has(cle)) throw refus();
        if (client.carteExpiree) { if (cle) etat.refus.add(cle); throw refus(); }
        const f = nouvelleFacture(client, { lignes: [{ amount, description }], metadata, description });
        const pi = payer(f, client);
        pi.description = description;
        if (cle) pi.cle = cle;
        if (client.banqueLente) mettreEnRoute(pi, f);
        return copie(pi);
      },
    },
    // Lectures comptables (gestion.js : récap du lundi, clôture, factures des pénalités, avoirs) : dérivées des paiements.
    charges: {
      list: ({ customer, created } = {}) => liste(charges().filter((c) => (!customer || c.customer === customer) && (!created || !created.gte || c.created >= created.gte))),
      retrieve: async (x) => copie(charges().find((c) => c.id === x) || introuvable('charge', x)),
      update: async (x, maj) => { const c = charges().find((c2) => c2.id === x); if (!c) throw introuvable('charge', x); Object.assign(c, copie(maj)); return copie(c); },
    },
    balanceTransactions: {
      list: ({ created } = {}) => liste([
        ...charges().map((c) => ({ id: `txn_${c.id}`, type: 'charge', amount: c.amount, net: c.amount, fee: 0, created: c.created, source: c, description: c.description })),
        ...etat.remboursements.map((r) => ({ id: `txn_${r.id}`, type: 'refund', amount: -r.amount, net: -r.amount, fee: 0, created: r.created, source: r, description: 'Remboursement' })),
        // Comme le vrai Stripe (docs « Balance transaction types ») : contestation, gain et remboursement raté = « adjustment ».
        ...etat.litiges.flatMap((l) => [
          { id: `txn_${l.id}`, type: 'adjustment', reporting_category: 'dispute', amount: -l.amount, net: -l.amount - 2000, fee: 2000, created: l.created, source: l, description: `Chargeback withdrawal for ${l.charge}` },
          ...(l.status === 'won' ? [{ id: `txn_${l.id}_gagne`, type: 'adjustment', reporting_category: 'dispute_reversal', amount: l.amount, net: l.amount, fee: 0, created: l.created, source: l, description: `Chargeback reversal for ${l.charge}` }] : []),
        ]),
        ...etat.remboursements.filter((r) => r.status === 'failed').map((r) => ({ id: `txn_${r.id}_rate`, type: 'refund_failure', reporting_category: 'refund_failure', amount: r.amount, net: r.amount, fee: 0, created: r.created, source: r, description: 'REFUND FAILURE' })),
      ].filter((bt) => !created || ((!created.gte || bt.created >= created.gte) && (!created.lt || bt.created < created.lt)))),
    },
    creditNotes: {
      list: ({ invoice, created } = {}) => liste(etat.avoirs.filter((a) => (!invoice || a.invoice === invoice)
        && (!created || ((!created.gte || a.created >= created.gte) && (!created.lt || a.created < created.lt))))),
      create: async ({ invoice, refund, lines }) => {
        const a = { id: id('cn'), object: 'credit_note', status: 'issued', invoice, refund, lines, amount: (lines || []).reduce((t, l) => t + (l.unit_amount || 0) * (l.quantity || 1), 0), created: secondes() };
        a.number = `AV-${String(etat.avoirs.length + 1).padStart(4, '0')}`;
        a.pdf = `https://pay.stripe.test/credit_note/${a.id}/pdf`;
        etat.avoirs.push(a);
        return copie(a);
      },
    },
    // Paiements contestés (contester, clore plus bas), avec leur paiement si on le demande.
    disputes: {
      list: ({ created } = {}) => liste(etat.litiges.filter((l) => !created || ((!created.gte || l.created >= created.gte) && (!created.lt || l.created < created.lt)))
        .map((l) => ({ ...l, charge: charges().find((c) => c.id === l.charge) || l.charge }))),
    },
    refunds: {
      list: ({ created, payment_intent: pi } = {}) => liste(etat.remboursements.filter((r) => (!pi || r.payment_intent === pi) && (!created || !created.gte || r.created >= created.gte))
        .map((r) => ({ ...r, charge: charges().find((c) => c.id === r.charge) || r.charge }))),
      update: async (x, maj) => { const r = etat.remboursements.find((r2) => r2.id === x); if (!r) throw introuvable('refund', x); Object.assign(r, copie(maj)); return copie(r); },
      create: async ({ payment_intent: x, amount, metadata = {} }, options = {}) => {
        const cle = options.idempotencyKey;
        const deja = cle && etat.remboursements.find((r) => r.cle === cle);
        if (deja) return copie(deja);
        const pi = lire('paiements', 'payment_intent', x);
        // Comme Stripe : un paiement que la banque a repris ne se rembourse plus.
        if (etat.litiges.some((l) => l.payment_intent === x && l.status !== 'won')) {
          throw Object.assign(new Error(`Charge ${pi.latest_charge.id} has been charged back; cannot issue a refund.`), { code: 'charge_disputed', type: 'StripeInvalidRequestError', statusCode: 400 });
        }
        // Comme Stripe : un prélèvement SEPA que la banque n'a pas encore confirmé ne se rembourse pas.
        if (pi.status !== 'succeeded') throw Object.assign(new Error(`This PaymentIntent (${x}) does not have a successful charge to refund.`), { type: 'StripeInvalidRequestError', statusCode: 400 });
        const reste = pi.latest_charge.amount - pi.latest_charge.amount_refunded;
        const montant = amount == null ? reste : amount;
        if (montant > reste || montant <= 0) throw new Error(`Charge ${pi.latest_charge.id} has already been refunded.`);
        pi.latest_charge.amount_refunded += montant;
        pi.latest_charge.refunded = pi.latest_charge.amount_refunded >= pi.latest_charge.amount;
        const r = { id: id('re'), object: 'refund', amount: montant, payment_intent: x, charge: pi.latest_charge.id, status: 'succeeded', metadata: copie(metadata), created: secondes(), cle };
        etat.remboursements.push(r);
        return copie(r);
      },
    },
    setupIntents: {
      retrieve: async (x) => {
        const m = [...etat.mandats.values()].find((v) => v.intention.id === x);
        if (!m) throw introuvable('setup_intent', x);
        return copie(m.intention);
      },
    },
    // Moyens de paiement de la fiche d'un client : le sien (client.moyen) et ceux enregistrés par une page « setup ».
    paymentMethods: {
      retrieve: async (x) => {
        const m = etat.mandats.get(x) || [...etat.clients.values()].map((c) => c.moyen && { moyen: c.moyen }).find((v) => v && v.moyen.id === x);
        if (!m) throw introuvable('payment_method', x);
        return copie(m.moyen);
      },
      list: async ({ customer, type } = {}) => {
        const c = lire('clients', 'customer', customer);
        const tous = [c.moyen, ...[...etat.mandats.values()].filter((v) => v.intention.customer === customer).map((v) => v.moyen)]
          .filter((m, i, l) => m && !(c.detaches || []).includes(m.id) && l.findIndex((x) => x && x.id === m.id) === i);
        return liste(tous.filter((m) => !type || m.type === type).map(copie));
      },
      detach: async (x) => {
        for (const c of etat.clients.values()) {
          c.detaches = [...(c.detaches || []), x];
        }
        return { id: x, customer: null };
      },
    },
    billingPortal: {
      configurations: { list: async () => ({ data: [{ id: 'bpc_test', metadata: { papote: '1' } }] }) },
      sessions: { create: async () => ({ url: 'https://billing.stripe.test/session' }) },
    },
    webhooks: {
      // La simulation signe ses événements avec « faux » : tout le reste est refusé, comme une vraie signature fausse.
      constructEvent: (corps, signature) => {
        if (signature !== 'faux') throw new Error('No signatures found matching the expected signature for payload');
        return JSON.parse(Buffer.isBuffer(corps) ? corps.toString('utf8') : corps);
      },
    },
  };

  // ---------- Ce que font le client et sa banque ----------

  // Le client remplit la page de paiement : IBAN, nom, e-mail. sepaEnAttente : la banque confirme plus tard.
  function payerSession(sessionId, { email, nom = 'Julie Martin', telephone = '+33612345678', iban = 'FR76-1234', sepaEnAttente = false, carte = false, coupon = null, controle = null } = {}) {
    const s = lire('sessions', 'checkout.session', sessionId);
    if (s.status !== 'open') throw new Error(`Session ${sessionId} déjà ${s.status}`);
    const p = s.params;
    const adresse = { line1: '3 rue des Lilas', postal_code: '69006', city: 'Lyon', country: 'FR' };
    let client = p.customer ? lire('clients', 'customer', p.customer) : null;
    if (!client) {
      client = { id: id('cus'), email: email || p.customer_email, name: nom, invoice_settings: {} };
      etat.clients.set(client.id, client);
    }
    // carte : payé par carte bancaire (le passage au SEPA se fait ensuite, signerMandatSepa).
    if (p.billing_address_collection === 'required') client.address = { ...adresse };
    client.moyen = carte
      ? { id: id('pm'), type: 'card', billing_details: { name: nom, address: adresse }, card: { fingerprint: `carte-${email}`, last4: '4242' } }
      : { id: id('pm'), type: 'sepa_debit', billing_details: { name: nom, address: adresse }, sepa_debit: { fingerprint: `empreinte-${iban}`, last4: iban.slice(-4) } };
    client.invoice_settings.default_payment_method = client.moyen.id;
    const lignes = p.line_items.map((l) => prix.get(l.price));
    const mensuel = lignes.find((l) => l.recurring);
    // Essai : en jours (trial_period_days) ou jusqu'à une date (trial_end, la page de paiement du site depuis le 05/12).
    const finEssai = p.subscription_data.trial_end || (p.subscription_data.trial_period_days ? secondes() + p.subscription_data.trial_period_days * 86400 : null);
    const essai = Boolean(finEssai);
    // Date de départ posée au paiement (billing_cycle_anchor) : abonnement « active », premier mois à cette date.
    const depart = p.subscription_data.billing_cycle_anchor || null;
    const finPeriode = essai ? finEssai : (depart || secondes() + 30 * 86400);
    const a = {
      id: id('sub'), object: 'subscription', customer: client.id, status: essai ? 'trialing' : 'active',
      metadata: { ...p.subscription_data.metadata }, trial_end: essai ? finPeriode : null,
      billing_cycle_anchor: finPeriode, start_date: secondes(),
      current_period_end: finPeriode, cancel_at: null, cancel_at_period_end: false,
      default_payment_method: client.moyen.id, pause_collection: null, created: secondes(),
      items: { data: [{ price: mensuel, quantity: 1, current_period_end: finPeriode }] },
    };
    etat.abonnements.set(a.id, a);
    // Première facture : la mise en service (60 €), payée tout de suite (sauf SEPA en attente de la banque).
    const unique = lignes.filter((l) => !l.recurring);
    // Code promo tapé sur la page (coupon : son identifiant dans etat.coupons) : remise en pourcentage, sur les produits visés.
    const c = coupon ? lire('coupons', 'coupon', coupon) : null;
    const vise = (l) => c && (!c.applies_to || c.applies_to.products.includes(l.product));
    const f = nouvelleFacture(client, { lignes: unique.map((l) => ({ amount: vise(l) ? l.unit_amount - Math.round((l.unit_amount * c.percent_off) / 100) : l.unit_amount, price: l.id })), abonnement: a.id, raison: 'subscription_create' });
    if (c) {
      const { applies_to: _, ...sansLimite } = copie(c);
      a.discounts = [{ id: id('di'), coupon: sansLimite, end: null }];
      s.discounts = [{ coupon: c.id, promotion_code: null }];
    }
    // controle : ce que Stripe dit du paiement (outcome, payment_method_details…), rien par défaut.
    if (!sepaEnAttente) Object.assign(payer(f, client).latest_charge, controle || {});
    else { numeroter(f); f.status = 'open'; }
    Object.assign(s, {
      status: 'complete', payment_status: sepaEnAttente ? 'unpaid' : 'paid', subscription: a.id, customer: client.id,
      customer_details: { email: email || p.customer_email, name: nom, phone: telephone, address: adresse },
      amount_total: f.amount_due, invoice: f.id,
      total_details: { amount_discount: unique.reduce((t, l) => t + l.unit_amount, 0) - f.amount_due },
    });
    evenement('customer.subscription.created', a);
    evenement('checkout.session.completed', s);
    return { session: copie(s), abonnement: a.id, client: client.id };
  }

  // Le client remplit la page Stripe du mandat SEPA (session « setup » de passerAuSepa) : le mandat est signé,
  // rien n'est prélevé ; Stripe envoie checkout.session.completed (mode setup).
  function signerMandatSepa(sessionId, { iban = 'FR76-9876', nom = 'Julie Martin' } = {}) {
    const s = lire('sessions', 'checkout.session', sessionId);
    if (s.status !== 'open' || s.mode !== 'setup') throw new Error(`Session ${sessionId} : pas une page de mandat ouverte`);
    const moyen = { id: id('pm'), type: 'sepa_debit', billing_details: { name: nom, address: s.params.billing_address_collection === 'required' ? { line1: '5 cours Gambetta', postal_code: '69003', city: 'Lyon', country: 'FR' } : null }, sepa_debit: { fingerprint: `empreinte-${iban}`, last4: iban.slice(-4) } };
    const intention = { id: id('seti'), object: 'setup_intent', status: 'succeeded', customer: s.customer, payment_method: moyen.id };
    etat.mandats.set(moyen.id, { moyen, intention });
    Object.assign(s, { status: 'complete', setup_intent: intention.id });
    evenement('checkout.session.completed', s);
    return copie(s);
  }

  // Un responsable met sa carte sur la page Stripe de « Payer à la place de… » (session « setup » de payerALaPlace).
  function mettreSaCarte(sessionId, { nom = 'Léa Durand', numero = '4242', adresse = { line1: '8 place Bellecour', line2: null, postal_code: '69002', city: 'Lyon', state: null, country: 'FR' } } = {}) {
    const s = lire('sessions', 'checkout.session', sessionId);
    if (s.status !== 'open' || s.mode !== 'setup') throw new Error(`Session ${sessionId} : pas une page de moyen de paiement ouverte`);
    const moyen = { id: id('pm'), type: 'card', billing_details: { name: nom, address: s.params.billing_address_collection === 'required' ? adresse : null }, card: { fingerprint: `carte-${numero}`, last4: numero } };
    const intention = { id: id('seti'), object: 'setup_intent', status: 'succeeded', customer: s.customer, payment_method: moyen.id };
    etat.mandats.set(moyen.id, { moyen, intention });
    Object.assign(s, { status: 'complete', setup_intent: intention.id });
    evenement('checkout.session.completed', s);
    return copie(s);
  }

  // La banque confirme le prélèvement SEPA de la mise en service.
  function banqueAccepte(sessionId) {
    const s = lire('sessions', 'checkout.session', sessionId);
    const f = [...etat.factures.values()].find((x) => x.subscription === s.subscription && x.status === 'open');
    payer(f, lire('clients', 'customer', s.customer));
    s.payment_status = 'paid';
    evenement('checkout.session.async_payment_succeeded', s);
  }

  function banqueRefuse(sessionId) {
    evenement('checkout.session.async_payment_failed', lire('sessions', 'checkout.session', sessionId));
  }

  // Le client ferme la page de paiement sans payer : elle expire.
  function expirerSession(sessionId) {
    const s = lire('sessions', 'checkout.session', sessionId);
    s.status = 'expired';
    evenement('checkout.session.expired', s);
  }

  // Comme Stripe : prélèvements en pause (pause_collection « void ») : la facture du mois est créée puis annulée
  // (« void »), rien n'est prélevé ; une fois la date de reprise passée, la pause disparaît d'elle-même.
  function enPause(a) {
    const p = a.pause_collection;
    if (!p) return false;
    if (p.resumes_at && p.resumes_at <= secondes()) { a.pause_collection = null; return false; }
    return p.behavior === 'void';
  }
  function factureAnnulee(a, client, mensuel) {
    const f = nouvelleFacture(client, { lignes: [{ amount: mensuel.unit_amount, price: mensuel.id }], abonnement: a.id, raison: 'subscription_cycle' });
    numeroter(f);
    f.status = 'void';
    evenement('invoice.voided', f);
    return f;
  }

  // Fin du mois offert : Stripe prélève le premier mois (abonnement « active »).
  function finirEssai(abonnementId) {
    const a = lire('abonnements', 'subscription', abonnementId);
    const client = lire('clients', 'customer', a.customer);
    const mensuel = a.items.data[0].price;
    a.status = 'active';
    a.trial_end = a.trial_end ? secondes() : null;
    a.billing_cycle_anchor = secondes();
    a.current_period_end = secondes() + 30 * 86400;
    a.items.data[0].current_period_end = a.current_period_end;
    // Prélèvements en pause (hospitalisation notée pendant le premier mois) : la facture est créée puis annulée.
    if (enPause(a)) {
      factureAnnulee(a, client, mensuel);
      evenement('customer.subscription.updated', a);
      return;
    }
    const f = nouvelleFacture(client, { lignes: [{ amount: mensuel.unit_amount, price: mensuel.id }], abonnement: a.id, raison: 'subscription_cycle' });
    payer(f, client);
    evenement('customer.subscription.updated', a);
    evenement('invoice.paid', f);
  }

  // Un mois de plus : Stripe prélève le mois suivant (abonnement « active », nouvelle période de 30 jours).
  function prelevementMensuel(abonnementId) {
    const a = lire('abonnements', 'subscription', abonnementId);
    if (a.status !== 'active') throw new Error(`Abonnement ${abonnementId} : pas « active » (${a.status}), rien à prélever`);
    const client = lire('clients', 'customer', a.customer);
    const mensuel = a.items.data[0].price;
    a.current_period_end = Math.max(a.current_period_end || 0, secondes()) + 30 * 86400;
    a.items.data[0].current_period_end = a.current_period_end;
    if (enPause(a)) {
      factureAnnulee(a, client, mensuel);
      evenement('customer.subscription.updated', a);
      return;
    }
    const f = nouvelleFacture(client, { lignes: [{ amount: mensuel.unit_amount, price: mensuel.id }], abonnement: a.id, raison: 'subscription_cycle' });
    payer(f, client);
    evenement('invoice.paid', f);
    evenement('customer.subscription.updated', a);
  }

  // Prélèvement du mois refusé par la banque : abonnement « past_due », facture ouverte.
  function banqueRefusePrelevement(abonnementId) {
    const a = lire('abonnements', 'subscription', abonnementId);
    const client = lire('clients', 'customer', a.customer);
    const mensuel = a.items.data[0].price;
    a.status = 'past_due';
    // Comme Stripe : la nouvelle période commence quand même, sa facture reste ouverte.
    a.current_period_end = Math.max(a.current_period_end || 0, secondes()) + 30 * 86400;
    a.items.data[0].current_period_end = a.current_period_end;
    const f = nouvelleFacture(client, { lignes: [{ amount: mensuel.unit_amount, price: mensuel.id }], abonnement: a.id, raison: 'subscription_cycle' });
    numeroter(f);
    f.status = 'open';
    evenement('invoice.payment_failed', f);
    evenement('customer.subscription.updated', a);
  }

  // Le client a changé de carte : la facture ouverte est payée, l'abonnement redevient « active ».
  function banqueAccepteEnRetard(abonnementId) {
    const a = lire('abonnements', 'subscription', abonnementId);
    const f = [...etat.factures.values()].find((x) => x.subscription === a.id && x.status === 'open');
    if (f) payer(f, lire('clients', 'customer', a.customer));
    a.status = 'active';
    evenement('invoice.paid', f || {});
    evenement('customer.subscription.updated', a);
  }

  // La carte du client a expiré : tout prélèvement hors abonnement (dernier mois, matériel non rendu) est refusé.
  function carteExpiree(abonnementId) {
    const a = lire('abonnements', 'subscription', abonnementId);
    lire('clients', 'customer', a.customer).carteExpiree = true;
  }

  // Prélèvement SEPA : la banque répond quelques jours après (banqueRepond). Tant qu'elle se tait, « processing » et facture ouverte.
  function mettreEnRoute(pi, f) {
    pi.status = 'processing';
    Object.assign(f, { status: 'open', amount_paid: 0 });
  }
  function banqueLente(abonnementId, lente = true) {
    lire('clients', 'customer', lire('abonnements', 'subscription', abonnementId).customer).banqueLente = lente;
  }
  // Le mois de l'abonnement part en SEPA, la banque n'a pas encore répondu.
  function moisEnRoute(abonnementId) {
    const a = lire('abonnements', 'subscription', abonnementId);
    const client = lire('clients', 'customer', a.customer);
    const mensuel = a.items.data[0].price;
    a.status = 'active';
    a.trial_end = null;
    a.current_period_end = Math.max(a.current_period_end || 0, secondes()) + 30 * 86400;
    a.items.data[0].current_period_end = a.current_period_end;
    const f = nouvelleFacture(client, { lignes: [{ amount: mensuel.unit_amount, price: mensuel.id }], abonnement: a.id, raison: 'subscription_cycle' });
    const pi = payer(f, client);
    mettreEnRoute(pi, f);
    evenement('customer.subscription.updated', a);
    return pi.id;
  }
  function banqueRepond(paiement, oui = true) {
    const pi = lire('paiements', 'payment_intent', paiement);
    const f = lire('factures', 'invoice', pi.invoice);
    if (oui) {
      pi.status = 'succeeded';
      Object.assign(f, { status: 'paid', amount_paid: f.amount_due });
      evenement('payment_intent.succeeded', pi);
      evenement('invoice.paid', f);
    } else {
      pi.status = 'requires_payment_method';
      evenement('payment_intent.payment_failed', pi);
      evenement('invoice.payment_failed', f);
    }
  }

  function carteChangee(abonnementId) {
    lire('clients', 'customer', lire('abonnements', 'subscription', abonnementId).customer).carteExpiree = false;
  }

  // Le client paie une facture ouverte depuis sa page Stripe (lien « Payer » de « Abonnement et paiement »).
  function payerFacture(factureId) {
    const f = lire('factures', 'invoice', factureId);
    if (!['open', 'draft'].includes(f.status)) throw new Error(`Facture ${factureId} : pas à payer (${f.status})`);
    payer(f, lire('clients', 'customer', f.customer));
    evenement('invoice.paid', f);
    revenirActif(f);
  }

  // « unpaid » ou « past_due » redevient « active » quand la plus récente facture non annulée (brouillon compris) est payée.
  function revenirActif(f) {
    const a = f.subscription && etat.abonnements.get(f.subscription);
    const recente = [...etat.factures.values()].filter((x) => x.subscription === f.subscription && x.status !== 'void').at(-1);
    if (a && ['unpaid', 'past_due'].includes(a.status) && recente && recente.id === f.id) {
      a.status = 'active';
      evenement('customer.subscription.updated', a);
    }
  }

  // Relances finies : l'abonnement est « unpaid ». Comme Stripe, le mois suivant reste en brouillon, sans prélèvement.
  // statut 'active' : le mois ordinaire, dans l'heure où Stripe le garde en brouillon.
  function moisEnBrouillon(abonnementId, statut = 'unpaid') {
    const a = lire('abonnements', 'subscription', abonnementId);
    a.status = statut;
    a.current_period_end = Math.max(a.current_period_end || 0, secondes()) + 30 * 86400;
    a.items.data[0].current_period_end = a.current_period_end;
    const mensuel = a.items.data[0].price;
    const f = nouvelleFacture(lire('clients', 'customer', a.customer), { lignes: [{ amount: mensuel.unit_amount, price: mensuel.id }], abonnement: a.id, raison: 'subscription_cycle' });
    evenement('invoice.created', f);
    evenement('customer.subscription.updated', a);
    return f.id;
  }

  // Date d'arrêt demandée (cancel_at) atteinte : Stripe arrête l'abonnement.
  function arreterALaDate(abonnementId) {
    const a = lire('abonnements', 'subscription', abonnementId);
    if (!a.cancel_at) throw new Error(`Abonnement ${abonnementId} : aucune résiliation demandée`);
    a.status = 'canceled';
    a.canceled_at = secondes();
    a.ended_at = a.cancel_at;
    a.cancellation_details = { reason: 'cancellation_requested' };
    evenement('customer.subscription.deleted', a);
  }

  // Remise à zéro entre deux scénarios.
  function vider() {
    for (const v of Object.values(etat)) {
      if (v instanceof Map || v instanceof Set) v.clear();
      else v.length = 0;
    }
  }

  const rembourse = (abonnement) => etat.remboursements
    .filter((r) => (etat.paiements.get(r.payment_intent) || {}).invoice
      && (etat.factures.get(etat.paiements.get(r.payment_intent).invoice) || {}).subscription === abonnement)
    .reduce((t, r) => t + r.amount, 0);

  // Le client conteste un paiement à sa banque : l'argent est repris, la facture reste « paid ». SEPA : perdu d'avance.
  function contester(paiement, statut = 'needs_response') {
    const pi = lire('paiements', 'payment_intent', paiement);
    const l = { id: id('dp'), object: 'dispute', amount: pi.amount, reason: 'fraudulent', status: statut, payment_intent: pi.id, charge: pi.latest_charge.id, created: secondes() };
    etat.litiges.push(l);
    pi.latest_charge.disputed = true; // comme Stripe : le reste même après un litige gagné
    evenement('charge.dispute.created', l);
    return l;
  }
  function clore(litige, statut) { litige.status = statut; evenement('charge.dispute.closed', litige); }

  // La banque du client refuse, plus tard, un remboursement accepté par Stripe.
  function remboursementRefuse(r) {
    r.status = 'failed';
    evenement('refund.failed', r);
  }

  return { banqueLente, moisEnRoute, banqueRepond, contester, clore, carteChangee, remboursementRefuse, api, etat, payerSession, signerMandatSepa, mettreSaCarte, banqueAccepte, banqueRefuse, prelevementMensuel, carteExpiree, banqueRefusePrelevement, moisEnBrouillon, banqueAccepteEnRetard, expirerSession, finirEssai, arreterALaDate, payerFacture, rembourse, vider };
}

module.exports = { creerFauxStripe };
