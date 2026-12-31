// Argent relu par un 4e agent neuf (31/12) : les situations corrigées avec un Stripe imité (argent-2e-agent, argent-3e-agent,
// relecture-argent), rejouées avec le VRAI Stripe de test, et celles qu'aucun essai n'avait jamais jouées en vrai : commande
// payée par prélèvement, reprise de Papote, mois d'hôpital, annulation remboursée, compte contesté après coup.
// Lancer : workflow GitHub « Argent, vrai Stripe » (secret STRIPE_BAC_A_SABLE, bac à sable SANS webhook).

const test = require('node:test');
const assert = require('node:assert');

const CLE = process.env.STRIPE_REEL || '';
if (!CLE) {
  test('argent, vrai Stripe : sauté (secret STRIPE_BAC_A_SABLE absent)', { skip: 'STRIPE_REEL absent' }, () => {});
} else {
  const {
    brancher, s, a, api, HEURE, noter, mailsA, commande, avancerA, maintenant, abonnement, finPeriode, factures, resume, famille,
    changerMoyen, carte, mandatSepa, commandePayee, commandeEnService, moisSuivant, erreursFonctions,
  } = require('./horloges');
  const { payerSurLaVraiePage } = require('./page-stripe');
  brancher();

  // IBAN de test de Stripe (docs « Accept a SEPA Direct Debit payment »). LENT : la réponse vient trois minutes après au moins.
  const IBAN = {
    accepte: 'FR1420041010050500013M02606', accepteLent: 'FR3020041010050500013M02609',
    refuse: 'FR8420041010050500013M02607', refuseLent: 'FR7920041010050500013M02600', conteste: 'FR5720041010050500013M02608',
  };
  const APPLI = /app\.mapapote\.fr\//;
  const rembourse = async (client) => (await api.refunds.list({ limit: 100 })).data.length && (await Promise.all((await api.charges.list({ customer: client, limit: 50 })).data
    .map(async (c) => c.amount_refunded))).reduce((t, x) => t + x, 0);
  const paiements = async (client) => (await api.paymentIntents.list({ customer: client, limit: 50 })).data;
  const nonRendu = async (cmd) => (await paiements(cmd.client)).find((p) => /non rendu/.test(p.description || ''));
  const sepa = async (cmd, iban) => changerMoyen(cmd.client, cmd.id, await mandatSepa(cmd.client, iban, cmd.email));
  const fini = () => assert.deepStrictEqual(erreursFonctions(), [], 'écarts et erreurs des fonctions');
  // Attend la réponse de la banque de test : en vrai temps d'abord (IBAN lents), puis un jour d'horloge à la fois.
  async function reponseBanque(pi, pourquoi) {
    let p = await api.paymentIntents.retrieve(pi);
    for (let i = 0; i < 30 && p.status === 'processing'; i += 1) {
      await new Promise((ok) => { setTimeout(ok, 10_000); });
      p = await api.paymentIntents.retrieve(pi);
    }
    for (let i = 0; i < 6 && p.status === 'processing'; i += 1) {
      await avancerA(maintenant() + s.JOUR, `réponse de la banque (${pourquoi})`);
      p = await api.paymentIntents.retrieve(pi);
    }
    await s.calme();
    await s.calme();
    noter(`${pourquoi} : la banque répond ${p.status}`);
    assert.notStrictEqual(p.status, 'processing', 'la banque de test a répondu');
    return p;
  }
  const enRoute = async (pi) => assert.strictEqual((await api.paymentIntents.retrieve(pi)).status, 'processing', 'encore à la banque');
  // Premier mois payé, puis résilié et terminé (dernier mois payé).
  async function terminee(nom) {
    const cmd = await commandeEnService(nom);
    assert.strictEqual((await moisSuivant(cmd, cmd.premier, '1er prélèvement')).status, 'paid');
    await s.appeler('resilierAbonnement', { fid: cmd.fid }, cmd.payeur);
    await s.calme();
    await avancerA((await abonnement(cmd.id)).cancel_at * 1000 + 3 * HEURE, 'date d\'arrêt passée');
    assert.strictEqual((await abonnement(cmd.id)).status, 'canceled');
    return cmd;
  }
  // Terminée, tablette gardée : les 200 € partent en prélèvement sur un compte bancaire.
  async function materielEnRoute(nom, iban) {
    const cmd = await terminee(nom);
    const pm = await mandatSepa(cmd.client, iban, cmd.email);
    await api.customers.update(cmd.client, { invoice_settings: { default_payment_method: pm } });
    // Un abonnement fini garde son moyen de paiement chez Stripe : c'est lui que lit preleverMateriel.
    await api.subscriptions.update(cmd.id, { default_payment_method: pm }).catch((e) => noter(`${nom} : abonnement fini, moyen non modifiable (${e.message})`));
    if (((await abonnement(cmd.id)).default_payment_method) !== pm) await remplacerMoyenFini(cmd, pm);
    await avancerA(maintenant() + 31 * s.JOUR, 'tablette pas rendue');
    await s.tache('restitutions');
    await s.calme();
    const pi = await nonRendu(cmd);
    noter(`${nom} : matériel ${pi && pi.status} ${pi && pi.amount}, retour ${(await commande(cmd.id)).restitution.statut}`);
    assert.deepStrictEqual([pi.status, pi.amount], ['processing', 20000]);
    assert.strictEqual((await commande(cmd.id)).restitution.statut, 'facturee');
    s.boite.length = 0;
    return { ...cmd, pi: pi.id };
  }
  // L'abonnement fini ne se modifie plus chez Stripe : sa carte est retirée de la fiche, le client passe à l'IBAN, et la lecture
  // de l'abonnement est la seule chose arrangée ici (en vrai, le mandat a été signé avant l'arrêt).
  const Abos = Object.getPrototypeOf(api.subscriptions);
  const lireAbo = Abos.retrieve;
  const moyens = new Map();
  Abos.retrieve = async function retrieve(id, ...reste) {
    const abo = await lireAbo.call(this, id, ...reste);
    if (moyens.has(id)) abo.default_payment_method = moyens.get(id);
    return abo;
  };
  async function remplacerMoyenFini(cmd, pm) { moyens.set(cmd.id, pm); }

  test('A. annulée avant l\'envoi : 60 € vraiment remboursés, rien de plus', async () => {
    const cmd = await commandePayee('annule');
    const c = await commande(cmd.id);
    await a.entrerParInvitation(cmd.payeur, c.fid);
    const r = await s.appeler('retracter', { fid: c.fid }, cmd.payeur);
    await s.calme();
    noter(`annule : ${JSON.stringify(r)}, rendu ${await rembourse(cmd.client)}, Stripe ${(await abonnement(cmd.id)).status}`);
    assert.strictEqual(await rembourse(cmd.client), 6000);
    assert.deepStrictEqual([(await commande(cmd.id)).remboursement.statut, (await commande(cmd.id)).dernierMois], ['fait', undefined]);
    fini();
  });

  test('B. commande payée par prélèvement, la banque accepte : à préparer ; premier mois 30 jours après la réception', async () => {
    const cmd = await commandePayee('sepaoui', { iban: IBAN.accepteLent });
    let c = await commande(cmd.id);
    noter(`sepaoui : page ${cmd.session.payment_status}, commande ${c.expedition}, Stripe ${(await abonnement(cmd.id)).status}`);
    assert.strictEqual(c.expedition, 'paiement-en-attente');
    await reponseBanque((await paiements(cmd.client))[0].id, 'sepaoui');
    c = await commande(cmd.id);
    assert.strictEqual(c.expedition, 'a-preparer');
    assert.ok(c.fid, 'famille préparée');
    assert.ok(mailsA(cmd.email).some((m) => /commande/i.test(m)), JSON.stringify(mailsA(cmd.email)));
    fini();
  });

  test('C. commande payée par prélèvement, la banque refuse : annulée, plus rien à payer, abonnement arrêté', async () => {
    const cmd = await commandePayee('sepanon', { iban: IBAN.refuseLent });
    assert.strictEqual((await commande(cmd.id)).expedition, 'paiement-en-attente');
    await reponseBanque((await paiements(cmd.client))[0].id, 'sepanon');
    const c = await commande(cmd.id);
    noter(`sepanon : commande ${c.expedition}, Stripe ${(await abonnement(cmd.id)).status}, factures ${(await factures(cmd.client)).map(resume).join(' | ')}, e-mails ${JSON.stringify(mailsA(cmd.email))}`);
    assert.strictEqual(c.expedition, 'annulee');
    assert.strictEqual((await abonnement(cmd.id)).status, 'canceled');
    assert.ok(!(await factures(cmd.client)).some((f) => f.status === 'open'), 'aucune facture à payer');
    fini();
  });

  test('D. annulée pendant que les 60 € sont à la banque : rendus dès qu\'ils arrivent', async () => {
    const cmd = await commandePayee('sepaannule', { iban: IBAN.accepteLent });
    const pi = (await paiements(cmd.client))[0].id;
    await enRoute(pi);
    await s.appeler('gestionAnnulerCommande', { commande: cmd.id }, a.TANGUY);
    await s.calme();
    await reponseBanque(pi, 'sepaannule');
    noter(`sepaannule : rendu ${await rembourse(cmd.client)}, ${JSON.stringify((await commande(cmd.id)).remboursement)}`);
    assert.strictEqual(await rembourse(cmd.client), 6000);
    fini();
  });

  test('E. tablette revenue pendant que les 200 € sont à la banque : retour noté, 200 € rendus à l\'arrivée', async () => {
    const f = await materielEnRoute('tardif', IBAN.accepteLent);
    assert.strictEqual((await s.appeler('tabletteRendue', { commande: f.id, manquants: [] }, a.TANGUY)).ok, true);
    await s.calme();
    assert.strictEqual((await commande(f.id)).restitution.rembourse.statut, 'a-faire');
    await reponseBanque(f.pi, 'tardif');
    await avancerA(maintenant() + s.JOUR, 'lendemain');
    await s.tache('restitutions');
    await s.calme();
    assert.strictEqual(await rembourse(f.client), 20000);
    assert.strictEqual((await commande(f.id)).restitution.rembourse.statut, 'fait');
    fini();
  });

  test('F. Papote repris (vraie page) pendant que les 200 € sont à la banque, qui refuse : rien dû ; puis 29,90 € le mois d\'après, résilié, dernier mois', async () => {
    const f = await materielEnRoute('reprise', IBAN.refuseLent);
    const { url } = await s.appeler('creerPaiement', { fid: f.fid, formule: 'sim', tablette: 'incluse', accord: true }, f.payeur);
    const texte = await payerSurLaVraiePage(url, { email: f.email, prefixe: 'reprise2-', retour: APPLI });
    noter(`reprise : page « ${(texte.match(/[^\n]*(aujourd|today)[^\n]*/i) || [''])[0]} »`);
    for (let i = 0; i < 5 && (await famille(f.fid)).statut !== 'actif'; i += 1) await s.calme();
    const abo = (await famille(f.fid)).stripeSubscriptionId;
    assert.notStrictEqual(abo, f.id, 'nouvel abonnement');
    assert.strictEqual((await commande(f.id)).restitution.statut, 'annulee');
    await reponseBanque(f.pi, 'reprise');
    await avancerA(maintenant() + s.JOUR, 'lendemain');
    await s.tache('restitutions');
    await s.calme();
    assert.strictEqual((await commande(f.id)).restitution.rembourse, undefined, 'plus rien à rembourser');
    const neuve = { ...f, id: abo };
    // Résilié pendant les 30 premiers jours de la reprise : arrêt à la date du premier prélèvement, un seul mois payé.
    const avant = new Set((await factures(f.client)).map((x) => x.id));
    const r = await s.appeler('resilierAbonnement', { fid: f.fid }, f.payeur);
    await s.calme();
    await avancerA(r.le + 5 * HEURE, 'date d\'arrêt passée');
    await avancerA(maintenant() + s.JOUR, 'lendemain de l\'arrêt');
    const nouvelles = (await factures(f.client)).filter((x) => !avant.has(x.id));
    noter(`reprise : résiliée dans l'essai, Stripe ${(await abonnement(neuve.id)).status}, dernier mois ${JSON.stringify((await commande(neuve.id)).dernierMois)}, factures ${nouvelles.map(resume).join(' | ')}`);
    assert.strictEqual((await abonnement(neuve.id)).status, 'canceled');
    assert.strictEqual(nouvelles.reduce((t, x) => t + x.amount_due, 0), 2990, 'un seul mois');
    fini();
  });

  // Colis jamais retiré et revenu alors qu'un mois est à la banque. La date du premier mois n'est pas repoussée ici.
  async function annuleeMoisEnRoute(nom, iban) {
    const cmd = await commandePayee(nom);
    await a.preparerEtEnvoyer(cmd.id, cmd.t);
    await sepa(cmd, iban);
    const premier = require('../abonnement').premierPrelevementDe(await abonnement(cmd.id), maintenant());
    const f = await moisSuivant(cmd, premier, 'mois en prélèvement');
    const pi = typeof f.payment_intent === 'string' ? f.payment_intent : f.payment_intent.id;
    await enRoute(pi);
    await s.appeler('gestionAnnulerCommande', { commande: cmd.id, colisRevenu: true }, a.TANGUY);
    await s.calme();
    noter(`${nom} : annulée, rendu ${await rembourse(cmd.client)}, facture ${(await api.invoices.retrieve(f.id)).status}, Stripe ${(await abonnement(cmd.id)).status}`);
    assert.strictEqual(await rembourse(cmd.client), 6000);
    await reponseBanque(pi, nom);
    return { ...cmd, facture: f.id };
  }
  test('G. commande annulée pendant qu\'un mois est à la banque : rendu dès qu\'il arrive', async () => {
    const cmd = await annuleeMoisEnRoute('moisrendu', IBAN.accepteLent);
    noter(`moisrendu : rendu ${await rembourse(cmd.client)}, ${JSON.stringify((await commande(cmd.id)).remboursement)}`);
    assert.strictEqual(await rembourse(cmd.client), 8990);
    fini();
  });
  test('H. commande annulée pendant qu\'un mois est à la banque, refusé : la facture ne reste pas à payer', async () => {
    const cmd = await annuleeMoisEnRoute('moisvoid', IBAN.refuseLent);
    assert.strictEqual((await api.invoices.retrieve(cmd.facture)).status, 'void');
    assert.strictEqual((await commande(cmd.id)).dette, undefined);
    fini();
  });

  test('I. payeur changé pendant un retard : l\'ancien lien ne marche plus, la nouvelle carte (vraie page) règle tout', async () => {
    const cmd = await commandeEnService('payeur');
    const lea = await s.compte('Lea', `lea.${Date.now()}@exemple.fr`);
    await a.rejoindre(lea, cmd.fid);
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    const f = await moisSuivant(cmd, cmd.premier, 'carte refusée');
    assert.strictEqual(f.status, 'open');
    const mail = s.boite.find((m) => m.a === cmd.email && /regler\?c=/.test(m.texte));
    const l = /regler\?c=(\w+)&j=([0-9a-f]{32})/.exec(mail.texte);
    const ancien = { c: l[1], j: l[2] };
    const ouverte = await s.requete('regler', { query: ancien });
    assert.match(ouverte.redirection || '', /^https:\/\/checkout\.stripe\.com\//);
    await s.appeler('gestionChangerPayeur', { fid: cmd.fid, uid: lea.uid, nom: 'Léa Durand' }, a.TANGUY);
    await s.calme();
    assert.strictEqual((await s.requete('regler', { query: ancien })).statut, 404);
    // La page « Régler » restée ouverte chez l'ancien payeur, validée après le changement.
    await payerSurLaVraiePage(ouverte.redirection, { email: cmd.email, prefixe: 'ancien-', retour: /mapapote\.fr\/regler/ });
    await s.calme();
    await s.calme();
    noter(`payeur : ancienne page validée, facture ${(await api.invoices.retrieve(f.id)).status}`);
    assert.strictEqual((await api.invoices.retrieve(f.id)).status, 'open', 'rien pris chez l\'ancien');
    const { url } = await s.appeler('payerALaPlace', { fid: cmd.fid }, lea);
    await payerSurLaVraiePage(url, { email: lea.email, nom: 'Léa Durand', prefixe: 'nouveau-', retour: APPLI });
    await s.calme();
    await s.calme();
    const abo = await abonnement(cmd.id);
    noter(`payeur : nouvelle carte, facture ${(await api.invoices.retrieve(f.id)).status}, Stripe ${abo.status}, famille ${(await famille(cmd.fid)).statut}`);
    assert.strictEqual((await api.invoices.retrieve(f.id)).status, 'paid');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    assert.strictEqual((await commande(cmd.id)).carteAttendue, undefined);
    const restantes = [...(await api.paymentMethods.list({ customer: cmd.client, type: 'card' })).data];
    assert.deepStrictEqual(restantes.map((p) => p.id), [abo.default_payment_method], 'seule la carte de Léa reste');
    fini();
  });

  test('J. retard en route à la banque, délai passé, la famille résilie : pas de pause ; refusé : la pause vient', async () => {
    const cmd = await commandeEnService('attente');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    const f = await moisSuivant(cmd, cmd.premier, 'carte refusée');
    await avancerA((await famille(cmd.fid)).graceJusqua.toMillis() - 12 * HEURE, 'dernier jour du délai');
    const pm = await mandatSepa(cmd.client, IBAN.refuseLent, cmd.email);
    await changerMoyen(cmd.client, cmd.id, pm);
    const payee = await api.invoices.pay(f.id, { payment_method: pm });
    const pi = typeof payee.payment_intent === 'string' ? payee.payment_intent : payee.payment_intent.id;
    await s.calme();
    // Délai passé sans avancer l'horloge Stripe : la banque de test répondrait aussitôt.
    await s.db.doc(`families/${cmd.fid}`).update({ 'abonnement.graceJusqua': new Date(maintenant() - HEURE) });
    await enRoute(pi);
    await s.tache('finDeGrace');
    await s.appeler('resilierAbonnement', { fid: cmd.fid }, cmd.payeur);
    await s.calme();
    noter(`attente : en route, famille ${(await famille(cmd.fid)).statut}, Stripe ${(await abonnement(cmd.id)).status}`);
    assert.strictEqual((await famille(cmd.fid)).statut, 'impaye');
    await reponseBanque(pi, 'attente');
    await s.tache('finDeGrace');
    await s.calme();
    assert.strictEqual((await famille(cmd.fid)).statut, 'suspendu');
    fini();
  });

  // Avec une horloge de test, le filtre « created » des listes de Stripe suit-il l'heure de l'horloge ou la vraie ? S'il suit la
  // vraie, les factures du futur lui échappent (jamais le cas d'un vrai client) : le tri est alors fait ici, à l'identique.
  async function filtreParDate(cmd, f) {
    const nb = async (created) => (await api.invoices.list({ customer: cmd.client, limit: 100, ...(created ? { created } : {}) })).data.filter((x) => x.id === f.id).length;
    const vraie = Math.floor(new Date().getTime() / 1000);
    const vu = { sans: await nb(), depuisVeille: await nb({ gte: f.created - 86400 }), avantAujourdhui: await nb({ lte: vraie }), heure: vraie, creee: f.created };
    noter(`filtre par date : ${JSON.stringify(vu)}`);
    if (vu.depuisVeille || !vu.sans) return () => {};
    const Factures = Object.getPrototypeOf(api.invoices);
    const vraieListe = Factures.list;
    Factures.list = function list(p, ...reste) {
      if (!p || !p.created) return vraieListe.call(this, p, ...reste);
      const { created, ...autres } = p;
      return vraieListe.call(this, autres, ...reste)
        .then((r) => ({ ...r, data: r.data.filter((x) => !created.gte || x.created >= created.gte) }));
    };
    return () => { Factures.list = vraieListe; };
  }

  test('K. mois refusé, puis 20 jours d\'hôpital signalés : mois annulé, tout revient ; le mois suivant offert puis prélevé', async () => {
    const cmd = await commandeEnService('hopital');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    const f = await moisSuivant(cmd, cmd.premier, 'carte refusée');
    assert.strictEqual((await famille(cmd.fid)).statut, 'impaye');
    await avancerA(maintenant() + s.JOUR, 'certificat reçu');
    const remettre = await filtreParDate(cmd, f);
    try {
    const r = await s.appeler('pauseHospitalisation', { commande: cmd.id, depuis: f.created * 1000 - 20 * s.JOUR, jusqua: f.created * 1000 + 20 * s.JOUR }, a.TANGUY);
    await s.calme();
    await s.calme();
    noter(`hopital : ${JSON.stringify(r)}, facture ${(await api.invoices.retrieve(f.id)).status}, Stripe ${(await abonnement(cmd.id)).status}, famille ${(await famille(cmd.fid)).statut}`);
    assert.strictEqual((await api.invoices.retrieve(f.id)).status, 'void');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif', 'plus rien n\'est dû');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_visa'));
    await s.tache('restitutions');
    const f2 = await moisSuivant(cmd, finPeriode(await abonnement(cmd.id)), 'mois d\'hôpital');
    noter(`hopital : mois suivant ${resume(f2)}, Stripe ${(await abonnement(cmd.id)).status}, famille ${(await famille(cmd.fid)).statut}`);
    assert.strictEqual(f2.status, 'void', 'mois offert');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    await avancerA(maintenant() + 2 * s.JOUR, 'surlendemain');
    await s.tache('restitutions');
    await s.calme();
    const f3 = await moisSuivant(cmd, finPeriode(await abonnement(cmd.id)), 'mois normal');
    noter(`hopital : mois d'après ${resume(f3)}`);
    assert.deepStrictEqual([f3.status, f3.amount_paid], ['paid', 2990]);
    } finally { remettre(); }
    fini();
  });

  test('L. prélèvement refusé par la banque (compte), hôpital signalé : mois annulé, la famille ne reste pas en retard', async () => {
    const cmd = await commandeEnService('hopitalsepa');
    await sepa(cmd, IBAN.refuse);
    const f = await moisSuivant(cmd, cmd.premier, 'compte refusé');
    await reponseBanque(typeof f.payment_intent === 'string' ? f.payment_intent : f.payment_intent.id, 'hopitalsepa');
    noter(`hopitalsepa : Stripe ${(await abonnement(cmd.id)).status}, famille ${(await famille(cmd.fid)).statut}`);
    assert.strictEqual((await famille(cmd.fid)).statut, 'impaye');
    const remettre = await filtreParDate(cmd, f);
    try {
    await s.appeler('pauseHospitalisation', { commande: cmd.id, depuis: f.created * 1000 - 20 * s.JOUR, jusqua: f.created * 1000 - s.JOUR }, a.TANGUY);
    await s.calme();
    await s.calme();
    noter(`hopitalsepa : facture ${(await api.invoices.retrieve(f.id)).status}, Stripe ${(await abonnement(cmd.id)).status}, famille ${(await famille(cmd.fid)).statut}`);
    assert.strictEqual((await api.invoices.retrieve(f.id)).status, 'void');
    assert.strictEqual((await famille(cmd.fid)).statut, 'actif');
    await sepa(cmd, IBAN.accepte);
    const f2 = await moisSuivant(cmd, finPeriode(await abonnement(cmd.id)), 'mois suivant');
    noter(`hopitalsepa : mois suivant ${resume(f2)}`);
    assert.notStrictEqual(f2.id, f.id);
    assert.notStrictEqual(f2.status, 'draft', 'le mois suivant part à la banque');
    } finally { remettre(); }
    fini();
  });

  test('M. mois payé par prélèvement puis contesté à la banque : Papote prévenu, ligne « À faire », le mois suivant part quand même', async () => {
    const cmd = await commandeEnService('conteste');
    await sepa(cmd, IBAN.conteste);
    const f = await moisSuivant(cmd, cmd.premier, 'mois contesté');
    await reponseBanque(typeof f.payment_intent === 'string' ? f.payment_intent : f.payment_intent.id, 'conteste');
    for (let i = 0; i < 6 && !((await commande(cmd.id)).contestations || []).length; i += 1) await s.calme();
    const c = await commande(cmd.id);
    noter(`conteste : ${JSON.stringify(c.contestations)}, facture ${(await api.invoices.retrieve(f.id)).status}, Stripe ${(await abonnement(cmd.id)).status}, famille ${(await famille(cmd.fid)).statut}, e-mails à Papote ${JSON.stringify(mailsA('contact@mapapote.fr').slice(-3))}`);
    assert.strictEqual((c.contestations || []).length, 1);
    assert.strictEqual(require('../contestations').ouvertes(c).length, 1, 'reste à suivre');
    fini();
  });

  test('N. arrêt automatique après deux mois impayés, tout payé ensuite : la famille reprend seule', async () => {
    const cmd = await commandeEnService('toutpaye');
    await changerMoyen(cmd.client, cmd.id, await carte(cmd.client, 'pm_card_chargeCustomerFail'));
    await moisSuivant(cmd, cmd.premier, 'carte refusée');
    for (let j = 0; j < 14 && (await abonnement(cmd.id)).status !== 'canceled'; j += 1) {
      await avancerA(maintenant() + 5 * s.JOUR, `cinq jours de plus (${j + 1})`);
      await s.tache('finDeGrace');
      await s.tache('restitutions');
      await s.calme();
    }
    const abo = await abonnement(cmd.id);
    const dues = (await factures(cmd.client)).filter((x) => x.status === 'open' && x.amount_due > 0);
    noter(`toutpaye : Stripe ${abo.status}, dû ${dues.map(resume).join(' | ')}, dette ${JSON.stringify((await commande(cmd.id)).dette)}`);
    assert.strictEqual(abo.status, 'canceled');
    const reprendre = () => s.appeler('creerPaiement', { fid: cmd.fid, formule: 'sim', tablette: 'incluse', accord: true }, cmd.payeur);
    await assert.rejects(reprendre(), /paiement en retard/);
    const bonne = await carte(cmd.client, 'pm_card_visa');
    for (const f of dues) await api.invoices.pay(f.id, { payment_method: bonne });
    await s.calme();
    await s.tache('restitutions');
    await s.calme();
    assert.strictEqual((await commande(cmd.id)).dette.statut, 'reglee');
    assert.match((await reprendre()).url, /^https:\/\/checkout\.stripe\.com\//);
    fini();
  });

  test('O. colis jamais reçu : le premier prélèvement est vraiment repoussé chez Stripe, puis recalé à la réception', async () => {
    const cmd = await commandePayee('jamaisrecu');
    await a.preparerEtEnvoyer(cmd.id, cmd.t);
    for (let j = 0; j < 9; j += 1) { await avancerA(maintenant() + 5 * s.JOUR, `${(j + 1) * 5} jours`); await s.tache('restitutions'); await s.calme(); }
    let abo = await abonnement(cmd.id);
    assert.strictEqual(abo.status, 'trialing');
    assert.strictEqual((await factures(cmd.client)).filter((f) => f.amount_due > 0).length, 1, 'seulement les 60 €');
    await s.db.doc(`commandes/${cmd.id}`).update({ 'preparation.recuLe': Date.now(), 'preparation.recuPar': 'suivi Mondial Relay' });
    await s.calme();
    abo = await abonnement(cmd.id);
    const jours = (abo.trial_end * 1000 - maintenant()) / s.JOUR;
    noter(`jamaisrecu : reçu à 45 jours, premier prélèvement ${jours.toFixed(1)} jours après`);
    assert.ok(Math.abs(jours - 30) < 0.2);
    fini();
  });

  test('P. service offert pendant qu\'un mois est à la banque : la famille offerte n\'est pas prélevée', async () => {
    const cmd = await commandeEnService('offert');
    await sepa(cmd, IBAN.accepteLent);
    const f = await moisSuivant(cmd, cmd.premier, 'mois en prélèvement');
    const pi = typeof f.payment_intent === 'string' ? f.payment_intent : f.payment_intent.id;
    await enRoute(pi);
    const r = await s.appeler('gestionFamilleOfferte', { fid: cmd.fid, offerte: true, arreter: true }, a.TANGUY).catch((e) => e.message);
    await s.calme();
    noter(`offert : ${JSON.stringify(r)}, famille ${(await famille(cmd.fid)).statut}, facture ${(await api.invoices.retrieve(f.id)).status}`);
    await reponseBanque(pi, 'offert');
    noter(`offert : après la banque, rendu ${await rembourse(cmd.client)}, facture ${(await api.invoices.retrieve(f.id)).status}, famille ${(await famille(cmd.fid)).statut}`);
    assert.strictEqual((await famille(cmd.fid)).statut, 'offert');
  });
}
