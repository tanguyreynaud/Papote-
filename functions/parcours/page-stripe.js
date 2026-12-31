// Partagé par les essais avec le VRAI Stripe de test (vrai-stripe.reel.js, prelevements-mensuels.reel.js) :
// tarifs de Papote dans le bac à sable, et paiement sur la vraie page Stripe dans Chromium (carte 4242).

const fs = require('node:fs');
const path = require('node:path');

const TRACES = process.env.TRACES_VRAI_STRIPE || path.join(require('node:os').tmpdir(), 'vrai-stripe');
fs.mkdirSync(TRACES, { recursive: true });

// Tarifs de Papote (outils/stripe/installer-stripe.js), créés dans le bac à sable s'ils manquent.
const TARIFS = [
  { cle: 'papote_sim_incluse', montant: 2990, recurrent: true, produit: 'Abonnement Papote tout compris (essais)' },
  { cle: 'papote_wifi_incluse', montant: 1990, recurrent: true, produit: 'Abonnement Papote sur la box (essais)' },
  { cle: 'papote_mise_en_service', montant: 6000, recurrent: false, produit: 'Mise en service Papote (essais)' },
];
// Un tarif copié du compte réel avec un autre montant est remplacé (sa « lookup key » passe au nouveau), et le dit.
async function tarifsDuBacASable(api) {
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

// Le client remplit la vraie page Stripe : e-mail déjà donné, carte 4242, nom, téléphone, pays, code postal.
// iban : prélèvement SEPA à la place de la carte ; retour : l'adresse où Stripe renvoie (pages ouvertes depuis l'appli).
// retourDAbord : la flèche « Retour » de Stripe d'abord (page de commande), puis la même page rouverte.
// refusDAbord : une carte que la banque refuse d'abord ; Stripe le dit et garde la page, puis la bonne carte.
// Rend le texte de la page avant le paiement (pour vérifier ce qui est annoncé).
async function payerSurLaVraiePage(url, { email, nom = 'Tanguy Essai', prefixe = '', codePromo = null, iban = null, retourDAbord = false, refusDAbord = false, retour = /mapapote\.fr\/merci\.html/ } = {}) {
  const { chromium } = require('playwright');
  const navigateur = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await navigateur.newPage({ locale: 'fr-FR', viewport: { width: 1200, height: 1100 } });
  // Retour après paiement (merci.html) : jamais le vrai site.
  await page.route(/^https:\/\/(www\.|app\.)?mapapote\.fr\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>merci (essai)</p>' }));
  // La page Stripe range ses champs dans des cadres (iframes) : chaque recherche passe par la page et tous ses cadres.
  const cadres = () => page.frames();
  const LISTE = 'input, button, select, [role="button"], [role="radio"], [role="tab"]';
  const decrire = (racine) => racine.evaluate((sel) => [...document.querySelectorAll(sel)]
    .map((e) => [e.tagName.toLowerCase(), `id=${e.id || ''}`, `name=${e.getAttribute('name') || ''}`, `testid=${e.getAttribute('data-testid') || ''}`,
      `type=${e.getAttribute('type') || ''}`, `auto=${e.getAttribute('autocomplete') || ''}`, `value=${e.tagName === 'BUTTON' ? (e.getAttribute('value') || '') : ''}`,
      `aria=${e.getAttribute('aria-label') || ''}`, `texte=${(e.innerText || '').trim().slice(0, 40).replace(/\s+/g, ' ')}`,
      `visible=${!!(e.offsetWidth || e.offsetHeight)}`].join(' ')).join('\n'), LISTE).catch(() => '');
  // Trace de ce que montre la page (texte, capture, champs de chaque cadre), aussi dans le journal du test.
  const tracer = async (nomEtape) => {
    const etape = `${prefixe}${nomEtape}`;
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
    if (retourDAbord) {
      const fleche = await trouver(['[data-testid="business-link"]', 'a[href*="commande.html"]', 'a[aria-label*="etour" i]', 'a[aria-label*="revious" i]', 'a[aria-label*="Back" i]'], { attendreMs: 10_000 });
      if (!fleche) throw new Error('Flèche de retour introuvable sur la vraie page Stripe (trace dans le journal)');
      await fleche.click();
      await page.waitForURL(/mapapote\.fr\/commande\.html\?formule=/, { timeout: 30_000 });
      await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
      await trouver([...NUMERO, ...VOLET], { attendreMs: 45_000 });
      await page.waitForTimeout(1500);
    }
    const IBAN = ['input[autocomplete="iban"]', 'input[name="iban"]', '#iban', 'input[id*="iban" i]', 'input[placeholder*="FR" i]'];
    if (iban) {
      const volet = await trouver(['button[value="sepa_debit"]', '[data-testid="sepa_debit-accordion-item-button"]', '#payment-method-accordion-item-title-sepa_debit',
        '[data-value="sepa_debit"]', '[role="radio"]:has-text("SEPA")', '[role="tab"]:has-text("SEPA")', 'button:has-text("SEPA")'], { attendreMs: 10_000 });
      if (volet) await volet.click({ force: true });
    } else if (!(await trouver(NUMERO))) {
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
    if (iban) await remplir(IBAN, iban, { obligatoire: true });
    else {
      await remplir(NUMERO, refusDAbord ? '4000000000000002' : '4242424242424242', { obligatoire: true });
      await remplir(['input[autocomplete="cc-exp"]', 'input[name="expiry"]', '#cardExpiry'], '1234', { obligatoire: true });
      await remplir(['input[autocomplete="cc-csc"]', 'input[name="cvc"]', '#cardCvc'], '123', { obligatoire: true });
    }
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
    if (refusDAbord) {
      const dit = /refus|declin/i;
      const fin = Date.now() + 40_000;
      let vu = '';
      while (Date.now() < fin && !dit.test(vu)) {
        await page.waitForTimeout(1000);
        vu = (await Promise.all(cadres().map((f) => f.locator('body').innerText().catch(() => '')))).join('\n');
      }
      await tracer('carte-refusee');
      if (!dit.test(vu)) throw new Error('Carte refusée : la vraie page Stripe ne le dit pas (trace dans le journal)');
      await remplir(NUMERO, '4242424242424242', { obligatoire: true });
      await page.waitForTimeout(1000);
      await payer.click();
    }
    await page.waitForURL(retour, { timeout: 90_000 }).catch(async (e) => {
      await tracer('apres-payer');
      throw new Error(`Le paiement n'a pas abouti sur la vraie page Stripe (trace dans le journal) : ${e.message}`);
    });
    return texte;
  } finally {
    await navigateur.close();
  }
}

module.exports = { TARIFS, tarifsDuBacASable, payerSurLaVraiePage, TRACES };
