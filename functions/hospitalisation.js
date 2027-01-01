// Mois déjà prélevé (ou refusé par la banque) qui n'était pas dû : la personne équipée y a passé plus de 2 semaines à
// l'hôpital (CGV, art. 6 ; règle : abonnement.js, moisOffertHospitalisation). Le certificat arrive souvent après la
// sortie, donc après le prélèvement, et le premier mois n'échappe pas à la règle.
//   facture payée    : ce qu'il en reste est remboursé ; l'avoir est créé la nuit (gestion.js, avoirsRemboursements) et
//                      l'attestation fiscale le déduit seule (attestations.js, montantsParClient) ;
//   facture ouverte  : annulée chez Stripe, plus aucune relance ;
//   paiement en cours à la banque (SEPA) : on attend, le matin suivant le fait.
// Appelé quand l'admin note l'hospitalisation et chaque matin (index.js, pausesHospitalisation) : filet si l'annulation
// du prélèvement n'a pas marché. Rejouable : le reste à rendre est relu chez Stripe à chaque fois.

const regles = require('./abonnement');

const idDe = (x) => (typeof x === 'string' ? x : x && x.id) || null;

// Mois offerts qui ont quand même une facture. → [{ facture, mois (ms, fin du mois), montant, action }].
//   action : 'rembourser' | 'annuler' | 'attendre'.
async function moisARendre({ stripe, id, c, finLe = null }) {
  const periodes = regles.periodesHospitalisation(c);
  // Commande annulée : tout ce qui a été payé est déjà rendu par l'annulation.
  if (!periodes.length || !id.startsWith('sub_') || regles.materielOffert(c) || c.retractation || c.expedition === 'annulee') return [];
  const { data } = await stripe.invoices.list({
    ...(c.stripeCustomerId ? { customer: c.stripeCustomerId } : { subscription: id }), limit: 100,
    created: { gte: Math.floor(Math.min(...periodes.map((p) => p.debut)) / 1000) },
  });
  const liste = [];
  for (const f of data) {
    const dernier = (f.metadata || {}).dernierMois === '1' && f.metadata.commande === id;
    if (!dernier && !(idDe(f.subscription) === id && f.billing_reason === 'subscription_cycle')) continue;
    // Dernier mois : sa facture est faite juste après l'arrêt, le mois finit à l'arrêt.
    const mois = dernier && finLe ? finLe : f.created * 1000;
    if (!regles.moisOffertHospitalisation(c, mois)) continue;
    if (f.status === 'paid' && f.amount_paid > 0 && f.payment_intent) {
      const pi = await stripe.paymentIntents.retrieve(idDe(f.payment_intent), { expand: ['latest_charge'] });
      const charge = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
      const reste = (charge ? charge.amount : f.amount_paid) - ((charge && charge.amount_refunded) || 0);
      if (reste > 0) liste.push({ facture: f.id, mois, montant: reste, action: 'rembourser', paiement: pi.id });
    } else if (f.status === 'open' && f.amount_due > 0) {
      const pi = f.payment_intent ? await stripe.paymentIntents.retrieve(idDe(f.payment_intent)) : null;
      liste.push({ facture: f.id, mois, montant: f.amount_due, action: pi && pi.status === 'processing' ? 'attendre' : 'annuler', dernier });
    }
  }
  return liste.sort((x, y) => x.mois - y.mois);
}

// Rend ces mois. Un remboursement refusé par Stripe prévient Papote une fois par facture, et se retente chaque matin.
// → { rembourses, annules, echecs } : listes de { mois, montant }.
async function rendre({ db, stripe, ref, finLe = null, mail, envoyerMail, prevenirPapote, logger, par = 'Papote', maintenant = Date.now() }) {
  const { FieldValue } = require('firebase-admin/firestore');
  const c = (await ref.get()).data() || {};
  const bilan = { rembourses: [], annules: [], echecs: [] };
  const nouveaux = { rembourses: [], annules: [] };
  for (const m of await moisARendre({ stripe, id: ref.id, c, finLe })) {
    if (m.action === 'attendre') continue;
    try {
      const note = { facture: m.facture, montant: m.montant, le: maintenant, par, motif: 'hospitalisation', mois: m.mois };
      if (m.action === 'rembourser') {
        // La clé change chaque jour : Stripe garde la réponse d'une clé, un refus d'hier ne bloque pas l'essai
        // d'aujourd'hui. Jamais deux fois l'argent : c'est toujours tout le reste, que Stripe ne laisse pas dépasser.
        const r = await stripe.refunds.create({
          payment_intent: m.paiement, amount: m.montant, reason: 'requested_by_customer', metadata: { commande: ref.id, motif: 'hospitalisation' },
        }, { idempotencyKey: `mois-hopital-${m.facture}-${m.montant}-${new Date(maintenant).toISOString().slice(0, 10)}` });
        note.remboursement = r.id;
      } else {
        await stripe.invoices.voidInvoice(m.facture);
      }
      const champ = m.action === 'rembourser' ? 'moisRembourses' : 'moisAnnules';
      const premier = await db.runTransaction(async (tx) => {
        const liste = (await tx.get(ref)).get(champ) || [];
        if (liste.some((x) => (note.remboursement ? x.remboursement === note.remboursement : x.facture === note.facture))) return false;
        tx.update(ref, {
          [champ]: [...liste, note],
          ...(m.dernier ? { 'dernierMois.statut': 'aucun', 'dernierMois.motif': 'hospitalisation de plus de 2 semaines dans le mois', 'dernierMois.erreur': FieldValue.delete() } : {}),
        });
        return true;
      });
      const vers = m.action === 'rembourser' ? 'rembourses' : 'annules';
      bilan[vers].push({ mois: m.mois, montant: m.montant });
      if (premier) nouveaux[vers].push({ mois: m.mois, montant: m.montant });
      logger.info(`Commande ${ref.id} : mois d'hospitalisation ${vers === 'rembourses' ? 'remboursé' : 'annulé'} (${m.montant} centimes, facture ${m.facture}).`);
    } catch (e) {
      logger.warn(`Commande ${ref.id} : mois d'hospitalisation non rendu (facture ${m.facture})`, e.message);
      bilan.echecs.push({ mois: m.mois, montant: m.montant });
      if (!(c.moisHopitalEchecs || []).includes(m.facture)) {
        await ref.update({ moisHopitalEchecs: FieldValue.arrayUnion(m.facture) });
        await prevenirPapote(`Mois d'hospitalisation pas encore rendu : ${c.nom || c.email || ref.id} (${mail.euros(m.montant)})`, await ref.get(), [
          require('./gestion').repriseParLaBanque(e) ? 'Ne rien rendre à la main : le client a contesté ce prélèvement, sa banque lui a déjà rendu l\'argent.'
            : 'Papote réessaie chaque matin. Si rien n\'est passé dans quelques jours, rendez ce mois depuis Stripe.',
          `Réponse de Stripe : ${e.message}`,
        ]);
      }
    }
  }
  if (nouveaux.annules.length && c.dette && c.dette.statut === 'due') await dettePlusJuste({ stripe, ref, maintenant });
  if ((nouveaux.rembourses.length || nouveaux.annules.length) && c.email) {
    const fam = c.fid ? await db.doc(`families/${c.fid}`).get() : null;
    const famille = fam && fam.exists ? require('./nom-famille').nomDonne(fam.data()) : null;
    // L'argent est rendu : un e-mail raté n'y change rien.
    await envoyerMail(c.email, mail.moisHospitalisation({ nom: c.nom, famille, ...nouveaux }))
      .catch((e) => logger.error(`Commande ${ref.id} : e-mail du mois d'hospitalisation non parti`, e.message));
  }
  return bilan;
}

// Mois impayés réclamés après l'arrêt (dette.js) : la somme réclamée ne compte plus le mois annulé.
async function dettePlusJuste({ stripe, ref, maintenant }) {
  const dette = require('./dette');
  const ouvertes = await dette.facturesOuvertes(stripe, ref.id);
  if (!ouvertes.length) return ref.update({ 'dette.statut': 'reglee', 'dette.regleeLe': maintenant });
  const r = dette.resume(ouvertes);
  return ref.update({ 'dette.montant': r.montant, 'dette.factures': r.factures, 'dette.liens': r.liens });
}

module.exports = { moisARendre, rendre };
