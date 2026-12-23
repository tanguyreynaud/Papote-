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
const fs = require('node:fs');
const path = require('node:path');

const CLE = process.env.STRIPE_REEL || '';
if (!CLE) {
  test('vrai Stripe : sauté (secret STRIPE_BAC_A_SABLE absent)', { skip: 'STRIPE_REEL absent : ajoutez le secret GitHub STRIPE_BAC_A_SABLE' }, () => {});
} else {
  const s = require('./simulation');
  const a = require('./acteurs');
  const { mailsA, commande } = require('./commun');
  const api = s.stripeReel.api;
  const TRACES = process.env.TRACES_VRAI_STRIPE || path.join(require('node:os').tmpdir(), 'vrai-stripe');
  fs.mkdirSync(TRACES, { recursive: true });

  // Tarifs de Papote (outils/stripe/installer-stripe.js), créés dans le bac à sable s'ils manquent.
  const TARIFS = [
    { cle: 'papote_sim_incluse', montant: 2990, recurrent: true, produit: 'Abonnement Papote tout compris (essais)' },
    { cle: 'papote_mise_en_service', montant: 6000, recurrent: false, produit: 'Mise en service Papote (essais)' },
  ];
  // Un tarif copié du compte réel avec un autre montant est remplacé (sa « lookup key » passe au nouveau), et le dit.
  async function tarifsDuBacASable() {
    const { data } = await api.prices.list({ lookup_keys: TARIFS.map((t) => t.cle), active: true, limit: 10, expand: ['data.product'] });
    for (const t of TARIFS) {
      const p = data.find((x) => x.lookup_key === t.cle);
      if (p && p.unit_amount === t.montant && p.currency === 'eur') continue;
      if (p) console.log(`Tarif ${t.cle} du bac à sable : ${p.unit_amount / 100} ${p.currency}, remplacé par ${t.montant / 100} eur (copié du compte réel ?)`);
      const produit = p ? (p.product.id || p.product) : (await api.products.create({ name: t.produit })).id;
      await api.prices.create({
        product: produit, currency: 'eur', unit_amount: t.montant, lookup_key: t.cle, transfer_lookup_key: true,
        ...(t.recurrent ? { recurring: { interval: 'month' } } : {}),
      });
    }
  }


  const clients = [];
  test.before(async () => {
    await s.demarrer(); // refuse un compte Stripe qui a un webhook (simulation.js, bacASableSansWebhook)
    await tarifsDuBacASable();
  });
  test.after(async () => {
    // Ménage dans le bac à sable : abonnements arrêtés, clients effacés.
    for (const c of clients) await api.customers.del(c).catch(() => null);
    await s.arreter();
  });

  // Le client remplit la vraie page Stripe : e-mail déjà donné, carte 4242, nom, téléphone, pays, code postal.
  // Rend le texte de la page avant le paiement (pour vérifier ce qui est annoncé).
  async function payerSurLaVraiePage(url, { email, nom = 'Tanguy Essai', codePromo = null } = {}) {
    const { chromium } = require('playwright');
    const navigateur = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
    const page = await navigateur.newPage({ locale: 'fr-FR', viewport: { width: 1200, height: 1100 } });
    // Retour après paiement (merci.html) : jamais le vrai site.
    await page.route(/^https:\/\/(www\.)?mapapote\.fr\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>merci (essai)</p>' }));
    // La page Stripe range ses champs dans des cadres (iframes) : chaque recherche passe par la page et tous ses cadres.
    const cadres = () => page.frames();
    const LISTE = 'input, button, select, [role="button"], [role="radio"], [role="tab"]';
    const decrire = (racine) => racine.evaluate((sel) => [...document.querySelectorAll(sel)]
      .map((e) => [e.tagName.toLowerCase(), `id=${e.id || ''}`, `name=${e.getAttribute('name') || ''}`, `testid=${e.getAttribute('data-testid') || ''}`,
        `type=${e.getAttribute('type') || ''}`, `auto=${e.getAttribute('autocomplete') || ''}`, `value=${e.tagName === 'BUTTON' ? (e.getAttribute('value') || '') : ''}`,
        `aria=${e.getAttribute('aria-label') || ''}`, `texte=${(e.innerText || '').trim().slice(0, 40).replace(/\s+/g, ' ')}`,
        `visible=${!!(e.offsetWidth || e.offsetHeight)}`].join(' ')).join('\n'), LISTE).catch(() => '');
    // Trace de ce que montre la page (texte, capture, champs de chaque cadre), aussi dans le journal du test.
    const tracer = async (etape) => {
      await page.screenshot({ path: path.join(TRACES, `${etape}.png`), fullPage: true }).catch(() => null);
      const texte = await page.locator('body').innerText().catch(() => '');
      const parCadre = [];
      for (const f of cadres()) {
        const champs = await decrire(f);
        if (champs) parCadre.push(`--- cadre ${f === page.mainFrame() ? 'principal' : (f.name() || '?').replace(/\d+$/, '')} ---\n${champs}`);
      }
      const trace = `${page.url().replace(/[#?].*$/, '')}\n\n${texte}\n\n${parCadre.join('\n')}`;
      fs.writeFileSync(path.join(TRACES, `${etape}.txt`), trace);
      console.log(`\n===== trace ${etape} =====\n${trace.replace(/\b(sk|pk|rk)_(test|live)_\w+/g, '[clé masquée]')}\n===== fin ${etape} =====`);
      return texte;
    };
    // Premier élément visible, dans la page ou un cadre, parmi des sélecteurs (le premier qui marche).
    const trouver = async (selecteurs, { attendreMs = 0 } = {}) => {
      const fin = Date.now() + attendreMs;
      do {
        for (const sel of selecteurs) {
          for (const f of cadres()) {
            const l = f.locator(sel);
            const n = await l.count().catch(() => 0);
            for (let k = 0; k < n; k += 1) if (await l.nth(k).isVisible().catch(() => false)) return l.nth(k);
          }
        }
        if (Date.now() < fin) await page.waitForTimeout(500);
      } while (Date.now() < fin);
      return null;
    };
    const remplir = async (selecteurs, valeur, { obligatoire = false } = {}) => {
      const champ = await trouver(selecteurs, { attendreMs: obligatoire ? 10_000 : 0 });
      if (champ && await champ.isEditable().catch(() => false)) {
        await champ.fill(valeur);
        return true;
      }
      if (obligatoire) {
        await tracer('champ-introuvable');
        throw new Error(`Champ introuvable sur la vraie page Stripe : ${selecteurs[0]} (trace dans le journal)`);
      }
      return false;
    };
    const NUMERO = ['input[autocomplete="cc-number"]', 'input[name="number"]', 'input[name="cardnumber"]', '#cardNumber'];
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
      // Le formulaire arrive après le résumé : on attend le volet « Carte » ou le champ du numéro (45 s au plus).
      const VOLET = ['button[value="card"]', '[data-testid="card-accordion-item-button"]', '#payment-method-accordion-item-title-card',
        '[data-value="card"]', 'button:has-text("Carte")', '[role="radio"]:has-text("Carte")', '[role="tab"]:has-text("Carte")'];
      await trouver([...NUMERO, ...VOLET], { attendreMs: 45_000 });
      await page.waitForTimeout(1500);
      const texte = await tracer('page-paiement');
      if (!(await trouver(NUMERO))) {
        const volet = await trouver(VOLET);
        if (volet) await volet.click();
      }
      await remplir(['input[autocomplete="email"]', 'input[name="email"]', '#email'], email);
      // Code promo (23/12) : la case « Ajouter un code promotionnel » du résumé, puis « Appliquer ».
      if (codePromo) {
        const CHAMP_PROMO = ['#promotionCode', 'input[name="promotionCode"]', 'input[placeholder*="code" i]'];
        if (!(await trouver(CHAMP_PROMO))) {
          const ouvrir = await trouver(['[data-testid="add-promotion-code-button"]', 'button:has-text("code promotionnel")',
            'button:has-text("code promo")', 'button:has-text("promotion code")'], { attendreMs: 10_000 });
          if (!ouvrir) {
            await tracer('code-promo-introuvable');
            throw new Error('Case « code promotionnel » absente de la vraie page Stripe (allow_promotion_codes ?)');
          }
          await ouvrir.click();
        }
        await remplir(CHAMP_PROMO, codePromo, { obligatoire: true });
        const appliquer = await trouver(['[data-testid="applyButton"]', 'button:has-text("Appliquer")', 'button:has-text("Apply")']);
        if (appliquer) await appliquer.click();
        else await page.keyboard.press('Enter');
        // Le total passe à 0 € : la page l'écrit « 0,00 € » (ou en dollars sur GitHub, même chiffre).
        const fin = Date.now() + 20_000;
        while (Date.now() < fin && !/(^|\s)0[,.]00\s?(€|\$)|(€|\$)\s?0[,.]00/.test(await page.locator('body').innerText().catch(() => ''))) {
          await page.waitForTimeout(500);
        }
        await tracer('code-promo-applique');
      }
      await remplir(NUMERO, '4242424242424242', { obligatoire: true });
      await remplir(['input[autocomplete="cc-exp"]', 'input[name="expiry"]', '#cardExpiry'], '1234', { obligatoire: true });
      await remplir(['input[autocomplete="cc-csc"]', 'input[name="cvc"]', '#cardCvc'], '123', { obligatoire: true });
      await remplir(['input[autocomplete="cc-name"]', '#billingName', 'input[name="name"]', 'input[autocomplete="name"]'], nom);
      const pays = await trouver(['select[autocomplete="country"]', 'select[name="country"]', '#billingCountry']);
      if (pays) await pays.selectOption('FR').catch(() => null);
      await remplir(['input[autocomplete="postal-code"]', 'input[name="postalCode"]', '#billingPostalCode'], '07310');
      await remplir(['input[autocomplete="address-line1"]', 'input[name="addressLine1"]', '#billingAddressLine1'], '2 place de l\'Église');
      await remplir(['input[autocomplete="address-level2"]', 'input[name="locality"]', '#billingLocality'], 'Saint-Martin-de-Valamas');
      await remplir(['input[autocomplete="tel"]', 'input[type="tel"]', '#phoneNumber', 'input[name="phone"]'], '+33612345678');
      // Link propose d'enregistrer la carte : décoché si la case existe.
      const link = await trouver(['#enableStripePass', 'input[name="enableStripePass"]']);
      if (link && await link.isChecked().catch(() => false)) await link.uncheck().catch(() => null);
      await tracer('page-remplie');
      const payer = await trouver(['[data-testid="hosted-payment-submit-button"]', 'button.SubmitButton', 'button[type="submit"]',
        'button:has-text("S\'abonner")', 'button:has-text("Payer")'], { attendreMs: 10_000 });
      if (!payer) throw new Error('Bouton de paiement introuvable sur la vraie page Stripe (trace dans le journal)');
      await payer.click();
      await page.waitForURL(/mapapote\.fr\/merci\.html/, { timeout: 90_000 }).catch(async (e) => {
        await tracer('apres-payer');
        throw new Error(`Le paiement n'a pas abouti sur la vraie page Stripe (trace dans le journal) : ${e.message}`);
      });
      return texte;
    } finally {
      await navigateur.close();
    }
  }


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

    // 7. Perte ou vol (150 €, carte SIM comprise) par prélèvement SEPA : le client a remplacé sa carte par un mandat SEPA (IBAN de test de
    //    Stripe qui accepte). Le prélèvement part « en cours » (la banque répond plus tard) et n'est jamais refusé.
    const mandat = await api.setupIntents.create({
      customer: session.customer, payment_method_types: ['sepa_debit'], confirm: true, usage: 'off_session',
      payment_method_data: { type: 'sepa_debit', sepa_debit: { iban: 'FR1420041010050500013M02606' }, billing_details: { name: 'Tanguy Essai', email } },
      mandate_data: { customer_acceptance: { type: 'online', online: { ip_address: '127.0.0.1', user_agent: 'Essai Papote' } } },
    });
    assert.strictEqual(mandat.status, 'succeeded', 'mandat SEPA de test enregistré');
    await api.subscriptions.update(abo.id, { default_payment_method: mandat.payment_method });
    await s.calme();
    const neuve2 = await a.tablettePreparee();
    await a.simSurTablette(neuve2);
    const perte = await remplacer(neuve2, 'perte', 'perdue');
    assert.strictEqual(perte.montant, 15000, 'perte : 150 €');
    await s.calme();
    c = await commande(id);
    assert.strictEqual(c.remplacement.statut, 'preleve', `perte : ${JSON.stringify(c.remplacement)}`);
    let pi150 = await api.paymentIntents.retrieve(c.remplacement.paiement, { expand: ['payment_method'] });
    assert.deepStrictEqual([pi150.amount, pi150.currency, pi150.payment_method.type], [15000, 'eur', 'sepa_debit'], 'perte : 150 € par prélèvement SEPA');
    // La banque de test répond en quelques secondes ou minutes : on attend 30 secondes au plus, seul un refus compte.
    for (let i = 0; i < 6 && pi150.status === 'processing'; i += 1) {
      await new Promise((ok) => setTimeout(ok, 5000));
      pi150 = await api.paymentIntents.retrieve(pi150.id);
    }
    assert.ok(['processing', 'succeeded'].includes(pi150.status), `perte : prélèvement SEPA ${pi150.status} (${(pi150.last_payment_error || {}).message || ''})`);
    console.log(`Prélèvements après coup : 130 € carte ${pi130.status}, 140 € SEPA ${pi150.status}`);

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
}
