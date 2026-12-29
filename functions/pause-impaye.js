// Pause pour impayé : les jours de pause ne sont pas comptés, le mois est payé au prorata des jours où la tablette marchait
// (Tanguy, 29/12 : « il faut qu'il paie au prorata »).
//   Jours : du jour de la mise en pause (compris) au jour où tout revient (non compris), comme pour une panne.
//   Quand : la facture d'un mois est faite à la fin de ce mois. Stripe la garde environ une heure en brouillon et prévient
//   (invoice.created) : les jours de pause de ce mois en sont retirés avant qu'elle parte. La même somme se retrouve donc
//   partout (e-mails, appli, admin, compta), qui lisent la facture. Le dernier mois, prélevé à part, suit la même règle.
// commandes/{id}.pausesImpaye : [{ debut, fin }] (ms), pauses finies ; celle en cours : families/{fid}.abonnement.suspenduLe.

const regles = require('./abonnement');

const JOUR = 24 * 3600e3;
const MINIMUM = 50; // Stripe ne prélève pas moins de 0,50 €
const ms = regles.enMillis;

// Numéro du jour à Paris (jours entiers, sans souci d'heure d'été).
const FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const numeroJour = (t) => Math.round(Date.parse(`${FORMAT.format(new Date(t))}T00:00:00Z`) / JOUR);

// Jours en pause. c : la commande ; abonnement : families/{fid}.abonnement (pause en cours). → Set de numéros de jour.
function joursEnPause(c, abonnement = null, maintenant = Date.now()) {
  const periodes = [...((c && c.pausesImpaye) || [])];
  if (abonnement && abonnement.statut === 'suspendu' && ms(abonnement.suspenduLe)) periodes.push({ debut: ms(abonnement.suspenduLe), fin: maintenant + JOUR });
  const jours = new Set();
  for (const p of periodes) for (let j = numeroJour(p.debut); j < numeroJour(p.fin); j++) jours.add(j);
  return jours;
}

// Le mois qui finit à finMs (debutS : son début chez Stripe, en secondes). → { montant (à payer, centimes), jours (de pause), sur (jours du mois) }.
function auProrata(plein, finMs, pauses, debutS = null) {
  const [a, b] = [numeroJour(regles.debutDuMois(finMs, debutS)), numeroJour(finMs)];
  let jours = 0;
  for (let j = a; j < b; j++) if (pauses.has(j)) jours++;
  const montant = Math.round((plein * (b - a - jours)) / (b - a));
  return { montant: jours && montant < MINIMUM ? 0 : montant, jours, sur: b - a };
}

// Retire les jours de pause d'une facture de mois encore en brouillon. Rejouable. → 'ajustee' | 'annulee' (tout le mois en
// pause) | null (rien à faire).
async function ajuster({ stripe, facture, commande, c, abonnement = null, maintenant = Date.now() }) {
  const f = await stripe.invoices.retrieve(facture);
  const total = f.total != null ? f.total : f.amount_due;
  if (f.status !== 'draft' || f.billing_reason !== 'subscription_cycle' || !(total > 0)) return null;
  if (((f.lines && f.lines.data) || []).some((l) => l.metadata && l.metadata.pauseImpaye)) return null;
  const r = auProrata(total, f.created * 1000, joursEnPause(c, abonnement, maintenant), f.period_start);
  if (!r.jours) return null;
  if (!r.montant) {
    // Jamais une facture à 0 € : Stripe la dirait payée, et l'abonnement reviendrait avec un mois encore dû.
    await stripe.invoices.finalizeInvoice(f.id, { auto_advance: false });
    await stripe.invoices.voidInvoice(f.id);
    return 'annulee';
  }
  await stripe.invoiceItems.create({
    customer: typeof f.customer === 'object' ? f.customer.id : f.customer, invoice: f.id, amount: r.montant - total, currency: f.currency || 'eur', discountable: false,
    description: `Jours de pause non comptés : ${r.jours} sur ${r.sur}`, metadata: { commande, pauseImpaye: `${r.jours}/${r.sur}` },
  }, { idempotencyKey: `pause-impaye-${f.id}` });
  return 'ajustee';
}

// Filet : mois prélevé en entier alors qu'il comptait des jours de pause (message invoice.created de Stripe absent ou en
// retard). f : la facture payée. → { trop (centimes), jours, sur } ou null.
function prelevesEnTrop(f, c) {
  if (f.billing_reason !== 'subscription_cycle' || !(f.amount_paid > 0)) return null;
  if (((f.lines && f.lines.data) || []).some((l) => l.metadata && l.metadata.pauseImpaye)) return null;
  const r = auProrata(f.amount_paid, f.created * 1000, joursEnPause(c), f.period_start);
  return r.jours ? { trop: f.amount_paid - r.montant, jours: r.jours, sur: r.sur } : null;
}

module.exports = { numeroJour, joursEnPause, auProrata, ajuster, prelevesEnTrop };
