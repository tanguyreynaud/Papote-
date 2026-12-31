// Prépare le compte Stripe de Papote et range les clés dans Firebase (Secret Manager).
//
//  1. Tarifs : 29,90 € par mois tout compris (carte SIM incluse), tablette prêtée avec 60 € de mise en service,
//     retrouvés par les fonctions grâce à leur « lookup key » (functions/abonnement.js). Rien d'autre n'est créé.
//  2. Portail client : carte bancaire et factures (la résiliation passe par l'appli famille).
//  3. Webhook vers la fonction stripeWebhook (recréé à chaque lancement pour obtenir son secret).
//  4. firebase functions:secrets:set STRIPE_SECRET et STRIPE_WEBHOOK_SECRET.
//
// ATTENTION : l'étape 4 se fait avec --force, qui met aussi à jour les fonctions en ligne qui utilisent ces secrets.
// Lancé avec la clé réelle, ce script EST la bascule en paiement réel (étapes : document « passer Stripe en vraie
// clé, pas à pas »). Les commandes restent fermées tant que COMMANDES_OUVERTES n'est pas à « oui » (functions/.env).
//
// La clé secrète est demandée au clavier (ou variable STRIPE_SECRET) et n'est jamais écrite
// dans le dépôt. Commencez avec la clé de test (sk_test_...), puis relancez avec sk_live_...
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { execSync } = require('child_process');
const Stripe = require('stripe');

const PROJET = 'papote-famille';
const URL_WEBHOOK = `https://europe-west1-${PROJET}.cloudfunctions.net/stripeWebhook`;
const EVENEMENTS = [
  'checkout.session.completed',
  'checkout.session.expired',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  // Prélèvements hors abonnement (dernier mois, matériel non rendu) refusés, et contestations SEPA.
  'invoice.paid',
  // Facture d'un mois en brouillon : jours de pause pour impayé retirés (functions/pause-impaye.js).
  'invoice.created',
  'invoice.payment_failed',
  'payment_intent.payment_failed',
  'charge.dispute.created',
  'charge.dispute.closed',
  // La banque annonce une carte volée avant la contestation (functions/fausses-commandes.js).
  'radar.early_fraud_warning.created',
  // Remboursement refusé plus tard par la banque du client.
  'refund.failed',
];
// Forme des messages : celle de la bibliothèque Stripe des fonctions (functions/node_modules/stripe), pas celle du
// compte, qui peut être plus récente. Vérifiée par functions/version-stripe.test.js.
const VERSION_API = '2025-02-24.acacia';

// Seuls les deux tarifs vendus (functions/abonnement.js : formule « sim », tablette incluse, plus la mise en service).
// Les anciens (Wi-Fi à 20 €, tablette achetée à 120 €) ne se vendent plus depuis le 29/10/2026 : le script ne les
// crée plus, pour ne pas les remettre dans un catalogue nettoyé (compte Stripe réel, Tanguy 07/12).
const PRODUITS = [
  {
    nom: 'Abonnement Papote tout compris',
    description: 'Tablette Papote prêtée avec sa carte SIM 4G, appli famille illimitée.',
    tarifs: [{ cle: 'papote_sim_incluse', montant: 2990, nom: 'Tablette incluse' }],
  },
  // Deuxième offre (Tanguy, 24/12/2026) : la tablette passe par la box du proche, sans carte SIM. Vendue seulement
  // quand le site l'ouvre (functions/abonnement.js formuleVendue, nova.js) ; le tarif peut exister avant.
  {
    nom: 'Abonnement Papote sur la box',
    description: 'Tablette Papote prêtée, reliée à la box internet du proche, appli famille illimitée.',
    tarifs: [{ cle: 'papote_wifi_incluse', montant: 1990, nom: 'Tablette incluse, sur la box' }],
  },
  {
    nom: 'Mise en service Papote',
    description: 'Tablette prêtée, configurée et livrée en point relais.',
    tarifs: [{ cle: 'papote_mise_en_service', montant: 6000, nom: 'Mise en service', unique: true }],
  },
];

// Sous Windows, coller dans la fenêtre ne marche pas toujours : la clé est lue dans le
// presse-papiers (copiée depuis Stripe), puis le presse-papiers est vidé.
function lirePressePapiers() {
  try {
    return execSync('powershell -NoProfile -Command Get-Clipboard', { encoding: 'utf8' });
  } catch (e) {
    return '';
  }
}

function viderPressePapiers() {
  try {
    execSync('cmd /c "echo.| clip"', { stdio: 'ignore' });
  } catch (e) { /* sans importance */ }
}

async function cleDepuisPressePapiers() {
  for (;;) {
    const reponse = await demander('Copiez la clé secrète dans Stripe (Développeurs > Clés API, sk_test_...),\n'
      + 'puis appuyez sur Entrée ici (ou collez-la puis Entrée) : ');
    const lue = /(sk|rk)_(test|live)_[A-Za-z0-9]+/.test(reponse) ? reponse : lirePressePapiers();
    if (/(sk|rk)_(test|live)_[A-Za-z0-9]+/.test(lue)) {
      viderPressePapiers();
      console.log('Clé lue.');
      return lue;
    }
    console.log('Aucune clé secrète (sk_...) dans le presse-papiers. Copiez-la dans Stripe et réessayez.');
  }
}

function demander(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((ok) => rl.question(question, (r) => { rl.close(); ok(r.trim()); }));
}

async function tarifs(stripe) {
  const cles = PRODUITS.flatMap((p) => p.tarifs.map((t) => t.cle));
  const { data: tous } = await stripe.prices.list({ lookup_keys: cles, active: true, limit: 20, expand: ['data.product'] });
  // Un tarif actif dont le produit est archivé (catalogue nettoyé) ne se vend pas : traité comme manquant.
  const data = tous.filter((p) => !(p.product && p.product.active === false))
    .map((p) => ({ ...p, product: p.product && p.product.id ? p.product.id : p.product }));
  const existants = new Set(data.map((p) => p.lookup_key));
  // Prix changé (ex. tablette 100 € -> 120 €) : nouveau tarif sur le même produit, qui reprend la
  // « lookup key » ; l'ancien est archivé. Les abonnements déjà en cours ne changent pas.
  for (const t of PRODUITS.flatMap((p) => p.tarifs)) {
    const ancien = data.find((p) => p.lookup_key === t.cle);
    if (!ancien || ancien.unit_amount === t.montant) continue;
    await stripe.prices.create({
      product: ancien.product,
      currency: 'eur',
      unit_amount: t.montant,
      nickname: t.nom,
      lookup_key: t.cle,
      transfer_lookup_key: true,
      ...(t.unique ? {} : { recurring: { interval: 'month' } }),
    });
    await stripe.prices.update(ancien.id, { active: false });
    console.log(`  ${t.cle} : prix passé à ${t.montant / 100} €`);
  }
  // Noms des produits existants mis à jour (ils s'affichent sur la page de paiement et les factures).
  for (const produit of PRODUITS) {
    const prix = data.find((p) => produit.tarifs.some((t) => t.cle === p.lookup_key));
    if (prix) await stripe.products.update(prix.product, { name: produit.nom, description: produit.description });
  }
  for (const produit of PRODUITS) {
    const manquants = produit.tarifs.filter((t) => !existants.has(t.cle));
    if (!manquants.length) {
      console.log(`  ${produit.nom} : déjà prêt`);
      continue;
    }
    const prod = await stripe.products.create({ name: produit.nom, description: produit.description });
    for (const t of manquants) {
      await stripe.prices.create({
        product: prod.id,
        currency: 'eur',
        unit_amount: t.montant,
        nickname: t.nom,
        lookup_key: t.cle,
        // Un ancien tarif archivé (catalogue nettoyé) peut encore porter cette clé : elle passe au nouveau.
        transfer_lookup_key: true,
        ...(t.unique ? {} : { recurring: { interval: 'month' } }),
      });
    }
    console.log(`  ${produit.nom} : créé`);
  }
}

// Portail client : changer de carte (un autre membre de la famille peut reprendre le paiement),
// le nom, l'adresse et le numéro de TVA (factures au nom d'une société), voir les factures et
// la date du prochain prélèvement. Mis à jour à chaque lancement.
const REGLAGES_PORTAIL = {
  business_profile: { headline: 'Papote : votre abonnement' },
  features: {
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    customer_update: { enabled: true, allowed_updates: ['email', 'name', 'address', 'phone', 'tax_id'] },
    // Résiliation depuis l'appli famille (fonction resilierAbonnement), qui respecte l'engagement.
    subscription_cancel: { enabled: false },
  },
};

async function portail(stripe) {
  const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 20 });
  const existant = data.find((c) => c.metadata && c.metadata.papote === '1');
  if (existant) {
    await stripe.billingPortal.configurations.update(existant.id, REGLAGES_PORTAIL);
    console.log('  Portail client : à jour');
    return;
  }
  await stripe.billingPortal.configurations.create({ metadata: { papote: '1' }, ...REGLAGES_PORTAIL });
  console.log('  Portail client : créé');
}

async function webhook(stripe) {
  const { data } = await stripe.webhookEndpoints.list({ limit: 100 });
  for (const ancien of data.filter((w) => w.url === URL_WEBHOOK)) {
    await stripe.webhookEndpoints.del(ancien.id);
  }
  const w = await stripe.webhookEndpoints.create({
    url: URL_WEBHOOK,
    enabled_events: EVENEMENTS,
    api_version: VERSION_API,
    description: 'Papote : abonnements des familles',
  });
  console.log('  Webhook : prêt');
  return w.secret;
}

function secretFirebase(nom, valeur) {
  const fichier = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'papote-')), 'secret.txt');
  fs.writeFileSync(fichier, valeur, { mode: 0o600 });
  try {
    execSync(`firebase functions:secrets:set ${nom} --project ${PROJET} --data-file "${fichier}" --force`,
      { stdio: 'inherit' });
  } finally {
    fs.rmSync(path.dirname(fichier), { recursive: true, force: true });
  }
}

(async () => {
  const saisie = process.env.STRIPE_SECRET || await cleDepuisPressePapiers();
  // Un collage dans la fenêtre Windows peut ajouter des caractères invisibles ou des guillemets.
  const trouvee = String(saisie).match(/(sk|rk)_(test|live)_[A-Za-z0-9]+/);
  if (!trouvee) {
    const debut = String(saisie).replace(/[^\x20-\x7e]/g, '?').trim().slice(0, 3);
    console.error(`Ce n'est pas une clé secrète Stripe (reçu « ${debut}… », ${String(saisie).length} caractères).`);
    console.error('La clé secrète commence par sk_test_ (mode test) ; la clé publique pk_ ne convient pas.');
    process.exit(1);
  }
  const cle = trouvee[0];
  const stripe = new Stripe(cle);
  console.log(cle.includes('_live_') ? 'Mode réel (paiements encaissés)' : 'Mode test (aucun paiement réel)');
  await tarifs(stripe);
  await portail(stripe);
  const secretWebhook = await webhook(stripe);
  console.log('Enregistrement des clés dans Firebase...');
  secretFirebase('STRIPE_SECRET', cle);
  secretFirebase('STRIPE_WEBHOOK_SECRET', secretWebhook);
  console.log(cle.includes('_live_')
    ? 'Terminé. Les fonctions en ligne passent sur la clé réelle. Commandes toujours fermées tant que COMMANDES_OUVERTES=non.'
    : 'Terminé. Les fonctions en ligne passent sur la clé de test.');
})().catch((e) => {
  console.error('Erreur :', e.message);
  process.exit(1);
});
