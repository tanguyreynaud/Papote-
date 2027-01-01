// « Offrir le service » à une famille qui paie (admin, ⋮ de la famille) : l'abonnement Stripe s'arrête, la tablette
// reste chez le proche. Ni dernier mois prélevé, ni retour demandé, ni e-mail de fin de contrat. La commande devient
// « offerte » : elle garde sa tablette et ses factures, et se clôt comme une autre si le service n'est plus offert.
//
// La marque « offerte » est posée chez Stripe AVANT l'arrêt (comme gestionAnnulerCommande) : le message « abonnement
// supprimé » la porte, et finit le travail (index.js, appliquer) même s'il arrive avant l'écriture faite ici.

const { FieldValue } = require('firebase-admin/firestore');
const regles = require('./abonnement');

const MARQUE = 'offerte';
const PAYANTS = ['actif', 'impaye', 'suspendu'];

const inconnu = (e) => Boolean(e) && (e.code === 'resource_missing' || /No such subscription/i.test(e.message || ''));
const marque = (abo) => Boolean(abo && abo.status === 'canceled' && abo.metadata && abo.metadata.annulation === MARQUE);

// Retour encore attendu de la famille : tablette pas revenue (« echec » + recueLe : revenue, il manquait un élément).
const retourOuvert = (c) => Boolean(c && c.restitution
  && (c.restitution.statut === 'attendue' || (c.restitution.statut === 'echec' && !c.restitution.recueLe)));

const retourAnnule = (motif, reprisePar) => ({
  'restitution.statut': 'annulee', 'restitution.motif': motif,
  ...(reprisePar ? { 'restitution.reprisePar': reprisePar } : {}),
  'restitution.majLe': FieldValue.serverTimestamp(),
});

// Commandes de la famille à passer en offertes : abonnement Stripe en cours, ou tablette attendue en retour.
function aOffrir(commandes, abonnementId) {
  return commandes.filter((c) => String(c.id).startsWith('sub_') && !c.offerte && c.expedition !== 'annulee'
    && (c.id === abonnementId ? !c.restitution || retourOuvert(c)
      : regles.STRIPE_VIVANTS.includes(c.statutStripe) || retourOuvert(c)));
}

// Arrête l'abonnement chez Stripe et annule ses factures pas payées. Rejouable ; abonnement inconnu de Stripe (essai,
// ancien compte) : rien à arrêter.
async function arreter(stripe, id, logger) {
  let abo;
  try {
    abo = await stripe.subscriptions.retrieve(id);
  } catch (e) {
    if (inconnu(e)) return;
    throw e;
  }
  if (!['canceled', 'incomplete_expired'].includes(abo.status)) {
    const avant = abo.metadata || {};
    await stripe.subscriptions.update(id, { metadata: { ...avant, annulation: MARQUE } });
    try {
      await stripe.subscriptions.cancel(id, { prorate: false, invoice_now: false });
    } catch (e) {
      // Pas arrêté : la marque est retirée, sinon une vraie résiliation plus tard passerait pour un service offert.
      await stripe.subscriptions.update(id, { metadata: { ...avant, annulation: '' } })
        .catch((x) => logger.error(`Abonnement ${id} : marque « offerte » pas retirée`, x.message));
      throw e;
    }
  }
  // Un mois déjà parti à la banque (SEPA) ne s'annule pas chez Stripe : accepté, il paie le mois passé ; refusé, il est
  // annulé à ce moment-là (index.js, moisRefuseApresLaFin).
  for (const f of (await require('./regler').trier(stripe, id)).aPayer) if ((f.metadata || {}).dernierMois !== '1') await stripe.invoices.voidInvoice(f.id);
}

// La famille et sa commande passent « offertes », d'un coup. Rejouable.
async function ecrire({ db, fid, commandeId, qui }) {
  const famille = db.doc(`families/${fid}`);
  const commande = db.doc(`commandes/${commandeId}`);
  await db.runTransaction(async (tx) => {
    const [fam, snap] = [await tx.get(famille), await tx.get(commande)];
    if (!fam.exists || !snap.exists || snap.get('offerte')) return;
    const rien = FieldValue.delete();
    tx.update(famille, {
      'abonnement.statut': 'offert', 'abonnement.graceJusqua': rien, 'abonnement.suspenduLe': rien,
      'abonnement.finPeriode': rien, 'abonnement.essaiJusqua': rien, 'abonnement.resiliationLe': rien, 'abonnement.arretPar': rien,
      'abonnement.majLe': FieldValue.serverTimestamp(), 'abonnement.par': qui,
      carteAttendue: rien, rev: FieldValue.increment(1),
    });
    tx.update(commande, {
      offerte: true, offerteLe: FieldValue.serverTimestamp(), offertePar: qui, statutStripe: 'canceled',
      resiliationLe: null, dette: rien, carteAttendue: rien,
      ...(retourOuvert(snap.data()) ? retourAnnule('service offert') : {}),
    });
  });
}

// L'abonnement chez Stripe, ou null s'il n'y existe pas. Stripe coupé lève une erreur : pris pour « pas d'abonnement », il
// continuerait d'être prélevé (annulation d'une commande), ou une autre commande de la famille serait oubliée.
const lire = (stripe, id) => stripe.subscriptions.retrieve(id).catch((e) => { if (inconnu(e)) return null; throw e; });

module.exports = {
  lire, PAYANTS, marque, retourOuvert, retourAnnule, aOffrir, arreter, ecrire };
