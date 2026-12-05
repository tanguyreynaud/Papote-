// Vraie commande de bout en bout avec le VRAI Stripe de test : la page de paiement Stripe est ouverte dans un vrai
// navigateur (Chromium), payée avec la carte de test 4242, puis les vrais événements Stripe vont au webhook des vraies
// fonctions (émulateurs Firebase), jusqu'à la famille préparée, « Préparer l'envoi », la tablette (simulée) reliée et
// le payeur invité. Ce que le faux Stripe des autres essais ne voit pas : un réglage refusé par Stripe (accroc 1 du
// 05/12), le texte affiché sur la page (« 36 jours gratuits », accroc 2), une mise à jour d'abonnement refusée.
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
    { cle: 'papote_sim_incluse', montant: 2500, recurrent: true, produit: 'Abonnement Papote tout compris (essais)' },
    { cle: 'papote_mise_en_service', montant: 6000, recurrent: false, produit: 'Mise en service Papote (essais)' },
  ];
  async function tarifsDuBacASable() {
    const { data } = await api.prices.list({ lookup_keys: TARIFS.map((t) => t.cle), active: true, limit: 10 });
    for (const t of TARIFS) {
      if (data.some((p) => p.lookup_key === t.cle)) continue;
      const produit = await api.products.create({ name: t.produit });
      await api.prices.create({
        product: produit.id, currency: 'eur', unit_amount: t.montant, lookup_key: t.cle,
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
  async function payerSurLaVraiePage(url, { nom = 'Tanguy Essai' } = {}) {
    const { chromium } = require('playwright');
    const navigateur = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
    const page = await navigateur.newPage({ locale: 'fr-FR', viewport: { width: 1200, height: 1000 } });
    // Retour après paiement (merci.html) : jamais le vrai site.
    await page.route(/^https:\/\/(www\.)?mapapote\.fr\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>merci (essai)</p>' }));
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.locator('#cardNumber, [data-testid="card-accordion-item-button"], [data-testid="card-accordion-item"]').first().waitFor({ timeout: 30_000 });
      await page.waitForTimeout(1500);
      const texte = await page.locator('body').innerText();
      fs.writeFileSync(path.join(TRACES, 'page-paiement.txt'), texte);
      await page.screenshot({ path: path.join(TRACES, 'page-paiement.png'), fullPage: true });
      // Plusieurs moyens de paiement : la carte est un volet à ouvrir.
      const volet = page.locator('[data-testid="card-accordion-item-button"]');
      if (await volet.count()) await volet.first().click();
      await page.locator('#cardNumber').waitFor({ timeout: 15_000 });
      const remplir = async (sel, valeur) => {
        const champ = page.locator(sel);
        if (await champ.count() && await champ.first().isVisible() && await champ.first().isEditable()) {
          await champ.first().fill(valeur);
          return true;
        }
        return false;
      };
      if (!(await remplir('#cardNumber', '4242424242424242'))) throw new Error('Champ du numéro de carte introuvable sur la page Stripe');
      await remplir('#cardExpiry', '12 / 34');
      await remplir('#cardCvc', '123');
      await remplir('#billingName', nom);
      const pays = page.locator('#billingCountry');
      if (await pays.count() && await pays.isVisible()) await pays.selectOption('FR');
      await remplir('#billingPostalCode', '07310');
      await remplir('#billingAddressLine1', '2 place de l\'Église');
      await remplir('#billingLocality', 'Saint-Martin-de-Valamas');
      await remplir('#phoneNumber', '+33612345678');
      // Link propose d'enregistrer la carte : refusé si la case existe.
      const link = page.locator('#enableStripePass');
      if (await link.count() && await link.isChecked().catch(() => false)) await link.uncheck().catch(() => null);
      await page.screenshot({ path: path.join(TRACES, 'page-remplie.png'), fullPage: true });
      await page.locator('[data-testid="hosted-payment-submit-button"], button.SubmitButton, button[type="submit"]').first().click();
      await page.waitForURL(/mapapote\.fr\/merci\.html/, { timeout: 60_000 }).catch(async (e) => {
        await page.screenshot({ path: path.join(TRACES, 'apres-payer.png'), fullPage: true });
        fs.writeFileSync(path.join(TRACES, 'apres-payer.txt'), await page.locator('body').innerText().catch(() => ''));
        throw new Error(`Le paiement n'a pas abouti sur la vraie page Stripe (voir ${TRACES}) : ${e.message}`);
      });
      return texte;
    } finally {
      await navigateur.close();
    }
  }

  test('vrai Stripe : commande sur le site, vraie page de paiement, webhook, préparation, tablette reliée, payeur invité', async () => {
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
      texte = await payerSurLaVraiePage(r.redirection);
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
    assert.match(texte, /60,00\s*€/, 'les 60 € de mise en service sont affichés');

    // 3. Vrais événements Stripe → webhook : commande, famille préparée, payeur invité. La commande est retrouvée par
    //    son e-mail (quel que soit le mode de la page : abonnement, ou paiement puis abonnement créé par le serveur).
    const session = await api.checkout.sessions.retrieve(sessionId);
    assert.strictEqual(session.status, 'complete');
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
    const premier = require('../abonnement').premierPrelevementDe(abo, Date.now());
    assert.ok(Math.abs(premier - (Date.now() + 33 * s.JOUR)) < 2 * s.JOUR, 'premier prélèvement 30 jours après la réception estimée');

    // 5. [accroc 6] La tablette qui attend entre tout de suite (son code n'a pas changé) ; sinon, code suivant.
    const p = await s.lire(`pairings/${t.code}`);
    if (p.status !== 'confirmed') {
      accrocs.push(`[accroc 6] la tablette attend son prochain code (statut ${p.status})`);
      await a.afficherCode(t);
    }
    await a.entrerDansLaFamille(t);
    await a.entrerParInvitation(payeur, c.fid);
    assert.strictEqual((await s.lire(`families/${c.fid}`)).createdBy, payeur.uid, 'le payeur est responsable');

    // [accroc 7] et toute autre erreur des fonctions (webhook refusé, logger.error, secret non déclaré).
    await s.calme();
    s.secretsLus.forEach((m) => { accrocs.push(`[accroc 7] ${m}`); s.erreurs.splice(s.erreurs.indexOf(m), 1); });
    assert.deepStrictEqual(s.erreurs, [], 'erreurs des fonctions pendant la vraie commande');
    assert.deepStrictEqual(accrocs, [], `accrocs du 05/12 encore là :\n- ${accrocs.join('\n- ')}`);
  });
}
