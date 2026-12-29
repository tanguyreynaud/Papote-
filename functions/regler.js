// « Régler » : toute la somme en retard en une fois (Tanguy, 29/12 : un lien par mois était lourd). Stripe fait une facture
// par mois et sa page n'en paie qu'une : le client met donc sa carte une seule fois (page Stripe « setup », qui dit la
// somme), puis le webhook règle chaque facture avec cette carte, la plus ancienne d'abord. Factures et compta ne changent pas.
//   Dans l'appli : payerRetard (index.js). Dans les e-mails : https://mapapote.fr/regler?c=<commande>&j=<jeton>, sans
//   connexion ; le jeton (commandes/{id}.jetonRegler) n'ouvre que cette page, jamais les coordonnées du client.
const dette = require('./dette');

const LIEN = 'https://mapapote.fr/regler';
const lien = (id, jeton) => `${LIEN}?c=${encodeURIComponent(id)}&j=${encodeURIComponent(jeton)}`;
// Le lien des e-mails pour cette commande ; son jeton est créé au premier besoin et ne change plus.
async function lienPour(ref) {
  let jeton = (await ref.get()).get('jetonRegler');
  if (!jeton) {
    jeton = require('node:crypto').randomBytes(16).toString('hex');
    await ref.set({ jetonRegler: jeton }, { merge: true });
  }
  return lien(ref.id, jeton);
}
const euros = (centimes) => `${(centimes / 100).toFixed(2).replace('.', ',')} €`;

// Ce qui est dû maintenant : { montant (centimes), depuis (ms) } ou null.
async function du(stripe, id) {
  const factures = await dette.facturesOuvertes(stripe, id);
  if (!factures.length) return null;
  return { montant: factures.reduce((s, f) => s + f.amount_due, 0), depuis: (factures[0].created || 0) * 1000 };
}

// La page Stripe où mettre sa carte, ou null s'il n'y a plus rien à régler.
async function page({ stripe, id, retour, annule }) {
  const reste = await du(stripe, id);
  if (!reste) return null;
  const abo = await stripe.subscriptions.retrieve(id);
  const continu = abo.status !== 'canceled';
  const session = await stripe.checkout.sessions.create({
    mode: 'setup',
    currency: 'eur',
    payment_method_types: ['card'],
    customer: abo.customer,
    locale: 'fr',
    custom_text: { submit: { message: `${euros(reste.montant)} seront prélevés sur cette carte dès que vous validez.${continu ? ' Elle servira aussi pour les prochains mois.' : ''}` } },
    metadata: { regler: '1', abonnement: id },
    success_url: retour,
    cancel_url: annule || retour,
  });
  return session.url;
}

// Page validée : la carte devient celle de l'abonnement, puis chaque mois dû est réglé. Rejouable (une clé par facture).
// → { paye, reste } (centimes) ; reste > 0 : la banque a refusé, on s'arrête au premier refus.
async function encaisser({ stripe, session, logger }) {
  const id = (session.metadata || {}).abonnement;
  if (!id || !session.setup_intent) return null;
  const intention = await stripe.setupIntents.retrieve(typeof session.setup_intent === 'string' ? session.setup_intent : session.setup_intent.id);
  const pm = typeof intention.payment_method === 'string' ? intention.payment_method : intention.payment_method && intention.payment_method.id;
  const abo = await stripe.subscriptions.retrieve(id);
  if (intention.status !== 'succeeded' || !pm || abo.customer !== session.customer) {
    logger.warn(`Commande ${id} : carte pour régler le retard (${intention.id}, ${intention.status}), rien fait.`);
    return null;
  }
  await stripe.customers.update(session.customer, { invoice_settings: { default_payment_method: pm } });
  if (abo.status !== 'canceled') await stripe.subscriptions.update(id, { default_payment_method: pm });
  const factures = await dette.facturesOuvertes(stripe, id);
  let paye = 0;
  for (const f of factures) {
    try {
      const r = await stripe.invoices.pay(f.id, { payment_method: pm }, { idempotencyKey: `regler-${session.id}-${f.id}` });
      if (r.status !== 'paid') break;
      paye += f.amount_due;
    } catch (e) {
      if (e.type && e.type !== 'StripeCardError') throw e; // Stripe injoignable : l'événement sera rejoué
      logger.info(`Commande ${id} : ${f.id} refusée avec la nouvelle carte`, e.message);
      break;
    }
  }
  return { paye, reste: factures.reduce((s, f) => s + f.amount_due, 0) - paye };
}

// Petite page de Papote : après la page Stripe, ou quand il n'y a rien à payer. Textes écrits dans le code, jamais une saisie.
const petitePage = (titre, texte) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titre} · Papote</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font:18px/1.5 system-ui,sans-serif;color:#24212f;text-align:center;background:radial-gradient(420px 380px at 100% 0,rgba(206,193,255,.6),transparent),radial-gradient(420px 380px at 0 100%,rgba(255,206,188,.6),transparent),#fff}
main{padding:24px;max-width:380px}h1{font-size:34px;line-height:1.1;margin:0 0 12px;letter-spacing:-.02em}p{margin:0 0 28px;color:#4b4658}a{display:block;padding:16px;border-radius:14px;background:#4f46e5;color:#fff;font-weight:700;text-decoration:none}</style></head><body><main><h1>${titre}</h1><p>${texte}</p><a href="https://app.mapapote.fr/">Ouvrir Papote</a></main></body></html>`;

module.exports = { petitePage, lien, lienPour, du, page, encaisser };
