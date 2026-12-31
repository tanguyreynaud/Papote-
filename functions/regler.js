// « Régler » : toute la somme en retard en une fois (Tanguy, 29/12 : un lien par mois était lourd). Stripe fait une facture
// par mois et sa page n'en paie qu'une : le client met donc sa carte une seule fois (page Stripe « setup », qui dit la
// somme), puis le webhook règle chaque facture avec cette carte, la plus ancienne d'abord. Factures et compta ne changent pas.
//   Dans l'appli : payerRetard (index.js). Dans les e-mails : https://mapapote.fr/regler?c=<commande>&j=<jeton>, sans
//   connexion ; le jeton (commandes/{id}.jetonRegler) n'ouvre que cette page, jamais les coordonnées du client.
const dette = require('./dette');

const LIEN = 'https://mapapote.fr/regler';
const lien = (id, jeton) => `${LIEN}?c=${encodeURIComponent(id)}&j=${encodeURIComponent(jeton)}`;
// Le lien des e-mails pour cette commande ; son jeton est créé au premier besoin et ne change qu'avec le payeur (payeur.js).
const lienPour = async (ref) => lien(ref.id, await jetonDe(ref));
async function jetonDe(ref) {
  let jeton = (await ref.get()).get('jetonRegler');
  if (!jeton) {
    jeton = require('node:crypto').randomBytes(16).toString('hex');
    await ref.set({ jetonRegler: jeton }, { merge: true });
  }
  return jeton;
}
const euros = (centimes) => `${(centimes / 100).toFixed(2).replace('.', ',')} €`;

// Factures ouvertes à payer maintenant, et celles dont un prélèvement SEPA est déjà parti (quelques jours chez la banque) :
// Stripe les garde « open », mais les redemander ferait payer deux fois.
async function trier(stripe, id) {
  const aPayer = [];
  const enRoute = [];
  for (const f of await dette.facturesOuvertes(stripe, id)) {
    const pi = f.payment_intent && (typeof f.payment_intent === 'string' ? await stripe.paymentIntents.retrieve(f.payment_intent) : f.payment_intent);
    (pi && pi.status === 'processing' ? enRoute : aPayer).push(f);
  }
  return { aPayer, enRoute };
}
const somme = (factures) => factures.reduce((t, f) => t + f.amount_due, 0);

// Ce qui est dû maintenant : { montant (centimes), depuis (ms) }, ou { montant: 0, enRoute: true } quand tout ce qui reste est
// déjà en cours de prélèvement ; null : rien.
async function du(stripe, id) {
  const { aPayer, enRoute } = await trier(stripe, id);
  if (!aPayer.length) return enRoute.length ? { montant: 0, enRoute: true } : null;
  return { montant: somme(aPayer), depuis: (aPayer[0].created || 0) * 1000 };
}
// Pour une page Stripe : la somme dite au client et ses factures, gardées avec la page (metadata.factures). Au retour, seules
// celles-là sont payées : une facture arrivée entre-temps n'a pas été annoncée (relecture du 29/12). null : rien à payer.
async function annonce(stripe, id) {
  const aPayer = (await trier(stripe, id)).aPayer.slice(0, 15); // 500 caractères par valeur chez Stripe
  return aPayer.length ? { texte: `${euros(somme(aPayer))} en retard seront prélevés dès que vous validez.`, factures: aPayer.map((f) => f.id).join(',') } : null;
}

// La page Stripe où mettre sa carte, ou null s'il n'y a plus rien à régler. ref : la commande.
async function page({ stripe, ref, retour, annule }) {
  const { id } = ref;
  const dit = await annonce(stripe, id);
  if (!dit) return null;
  const abo = await stripe.subscriptions.retrieve(id);
  // Arrêt demandé par le client ou décidé par Papote : régler ne fait pas continuer, il n'y a pas de prochains mois.
  const m = abo.metadata || {};
  const continu = abo.status !== 'canceled' && (!abo.cancel_at || !!(m.arretAuto && m.arretPar === 'papote' && m.motif !== 'deces'));
  const session = await stripe.checkout.sessions.create({
    mode: 'setup',
    currency: 'eur',
    payment_method_types: ['card'],
    customer: abo.customer,
    locale: 'fr',
custom_text: { submit: { message: `${dit.texte}${continu ? ' Cette carte servira aussi pour les prochains mois.' : ''}` } },
    metadata: { regler: '1', abonnement: id, factures: dit.factures, jeton: await jetonDe(ref) },
    success_url: retour,
    cancel_url: annule || retour,
  });
  return session.url;
}

// Page validée : la carte devient celle de l'abonnement, puis chaque mois dû est réglé. Rejouable (une clé par facture).
// → { paye, reste, refuse } (centimes) ; refuse : la banque a dit non, on s'arrête au premier refus.
async function encaisser({ stripe, ref, session, logger }) {
  const id = (session.metadata || {}).abonnement;
  if (!id || !session.setup_intent) return null;
  const intention = await stripe.setupIntents.retrieve(typeof session.setup_intent === 'string' ? session.setup_intent : session.setup_intent.id);
  const pm = typeof intention.payment_method === 'string' ? intention.payment_method : intention.payment_method && intention.payment_method.id;
  const abo = await stripe.subscriptions.retrieve(id);
  if (intention.status !== 'succeeded' || !pm || abo.customer !== session.customer) {
    logger.warn(`Commande ${id} : carte pour régler le retard (${intention.id}, ${intention.status}), rien fait.`);
    return null;
  }
  // Payeur changé pendant que la page était ouverte : la carte de l'ancien n'est ni prélevée, ni gardée pour la suite.
  if (session.metadata.jeton && session.metadata.jeton !== (await ref.get()).get('jetonRegler')) {
    logger.warn(`Commande ${id} : page « Régler » d'avant le changement de payeur, rien prélevé.`);
    await stripe.paymentMethods.detach(pm).catch((e) => logger.warn(`Commande ${id} : carte de l'ancien payeur pas retirée`, e.message));
    return null;
  }
  await stripe.customers.update(session.customer, { invoice_settings: { default_payment_method: pm } });
  if (abo.status !== 'canceled') await stripe.subscriptions.update(id, { default_payment_method: pm });
  return payer({ stripe, id, pm, session, logger });
}

// Règle les factures annoncées sur la page avec ce moyen de paiement, la plus ancienne d'abord, et s'arrête au premier refus.
// → reste : ce qui est encore dû (jamais un prélèvement SEPA accepté mais pas encore arrivé) ; refuse : la banque a dit non.
async function payer({ stripe, id, pm, session, logger }) {
  const annoncees = String((session.metadata || {}).factures || '').split(',');
  const { aPayer } = await trier(stripe, id);
  let paye = 0;
  let refuse = false;
  for (const f of aPayer.filter((x) => annoncees.includes(x.id))) {
    try {
      const r = await stripe.invoices.pay(f.id, { payment_method: pm }, { idempotencyKey: `regler-${session.id}-${f.id}` });
      if (r.status === 'paid') paye += f.amount_due;
    } catch (e) {
      // Refus de la banque, ou accord demandé au client (3D Secure) : 402 chez Stripe.
      if (e.type === 'StripeCardError' || e.statusCode === 402) {
        logger.info(`Commande ${id} : ${f.id} refusée avec la nouvelle carte`, e.message);
        refuse = true;
        break;
      }
      // Réglée ou annulée entre-temps, prélèvement déjà en cours : rien à refaire. Stripe injoignable : l'événement sera rejoué.
      if (e.type !== 'StripeInvalidRequestError') throw e;
      logger.warn(`Commande ${id} : ${f.id} pas payable maintenant`, e.message);
    }
  }
  return { paye, reste: somme((await trier(stripe, id)).aPayer), refuse };
}

// Petite page de Papote : après la page Stripe, ou quand il n'y a rien à payer. Textes écrits dans le code, jamais une saisie.
const petitePage = (titre, texte) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titre} · Papote</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font:18px/1.5 system-ui,sans-serif;color:#24212f;text-align:center;background:radial-gradient(420px 380px at 100% 0,rgba(206,193,255,.6),transparent),radial-gradient(420px 380px at 0 100%,rgba(255,206,188,.6),transparent),#fff}
main{padding:24px;max-width:380px}h1{font-size:34px;line-height:1.1;margin:0 0 12px;letter-spacing:-.02em}p{margin:0 0 28px;color:#4b4658}a{display:block;padding:16px;border-radius:14px;background:#4f46e5;color:#fff;font-weight:700;text-decoration:none}</style></head><body><main><h1>${titre}</h1><p>${texte}</p><a href="https://app.mapapote.fr/">Ouvrir Papote</a></main></body></html>`;

module.exports = { trier, petitePage, lien, lienPour, du, annonce, page, encaisser, payer };
