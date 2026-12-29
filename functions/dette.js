// Mois d'abonnement restés impayés après l'arrêt automatique pour impayé (Tanguy, 10/12 : « il faut les réclamer, c'est
// hyper important »). Avant, l'e-mail d'arrêt disait « Les mois déjà dus restent à régler » mais rien ne les
// réclamait, et à la réception de la tablette on écrivait « plus rien ne sera prélevé ».
//
// Le chemin, tout seul, sans travail pour Tanguy tant que ça marche :
//   arrêt (J0)  : la dette est notée sur la commande (commandes/{id}.dette), avec les factures Stripe encore ouvertes ;
//                 l'e-mail d'arrêt dit la somme et donne le lien pour régler.
//   J+7, J+21   : nouvel essai de prélèvement (Stripe ne réessaie plus seul une fois l'abonnement arrêté), puis, si rien
//                 n'est passé, un e-mail calme avec le lien pour régler par carte.
//   J+30        : toujours rien : un e-mail « À faire » à Papote et une ligne dans le récap du lundi : appeler la famille.
//   Réglé à n'importe quel moment (lien, appli, essai) : la dette passe « reglee », plus rien ne part.
// État : dette = { statut: 'due' | 'a-voir' | 'reglee', montant (centimes), factures: [ids], liens (pages Stripe pour
// payer chaque facture), le (ms), relances, regleeLe }. commandes/ n'est lisible que par l'admin (règles Firestore).

const JOUR = 86400e3;
const RELANCES_JOURS = [7, 21];
const A_VOIR_JOURS = 30;

const ms = (v) => (v == null ? null : typeof v === 'number' ? v : v instanceof Date ? v.getTime() : typeof v.toMillis === 'function' ? v.toMillis() : null);

// Que faire aujourd'hui pour cette dette ? 'relance' (essai + e-mail), 'a-voir' (prévenir Papote) ou null. Pure, testée.
function etape(dette, maintenant) {
  if (!dette || dette.statut !== 'due') return null;
  const le = ms(dette.le);
  if (le == null) return null;
  const n = Number(dette.relances) || 0;
  if (n < RELANCES_JOURS.length && maintenant >= le + RELANCES_JOURS[n] * JOUR) return 'relance';
  if (n >= RELANCES_JOURS.length && maintenant >= le + A_VOIR_JOURS * JOUR) return 'a-voir';
  return null;
}

// Factures de l'abonnement encore à payer (Stripe), les plus anciennes d'abord.
async function facturesOuvertes(stripe, abonnementId) {
  const { data } = await stripe.invoices.list({ subscription: abonnementId, status: 'open', limit: 20 });
  return data.filter((f) => f.amount_due > 0).sort((a, b) => (a.created || 0) - (b.created || 0));
}

// Relances finies, l'abonnement est « unpaid » : Stripe laisse la facture du mois suivant en brouillon, impossible à payer,
// et l'abonnement ne redevient « active » qu'une fois la plus récente payée. Sans cela, un client qui règle tout ce qu'on
// lui montre resterait en pause. Un brouillon de plus de 3 h (Stripe finalise les autres en une heure environ) devient
// une facture ouverte, sans prélèvement tout seul : elle entre dans la somme à régler, comme les autres mois dus.
// ajuster(facture) : retire d'abord les jours de pause (pause-impaye.js) ; 'annulee' : tout le mois était en pause.
async function rendrePayables(stripe, abonnementId, { ajuster, maintenant = Date.now() }) {
  const { data } = await stripe.invoices.list({ subscription: abonnementId, status: 'draft', limit: 20 });
  const anciens = data.filter((f) => f.amount_due > 0 && (f.created || 0) * 1000 < maintenant - 3 * 3600e3);
  for (const f of anciens) {
    if (await ajuster(f.id) !== 'annulee') await stripe.invoices.finalizeInvoice(f.id, { auto_advance: false });
  }
  return anciens.length;
}

const resume = (factures) => ({
  montant: factures.reduce((s, f) => s + f.amount_due, 0),
  factures: factures.map((f) => f.id),
  liens: factures.map((f) => f.hosted_invoice_url).filter(Boolean),
});

// À l'arrêt : note la dette s'il en reste une, et la renvoie ({ montant, lien }) pour l'e-mail d'arrêt ; sinon null.
async function noter({ stripe, ref, abonnementId, maintenant = Date.now() }) {
  const factures = await facturesOuvertes(stripe, abonnementId);
  if (!factures.length) return null;
  const r = resume(factures);
  await ref.set({ dette: { statut: 'due', montant: r.montant, factures: r.factures, liens: r.liens, le: maintenant, relances: 0 } }, { merge: true });
  return { montant: r.montant, lien: await require('./regler').lienPour(ref) };
}

// Chaque matin (restitutions, 9 h) : chaque dette « due » est relue chez Stripe, réessayée et rappelée à son heure.
// envoyerMail(a, contenu), prevenirPapote(titre, snap, detail), mail : mail.js. Ne lève pas pour une commande.
async function reclamer({ db, stripe, mail, envoyerMail, prevenirPapote, logger, maintenant = Date.now() }) {
  const dues = await db.collection('commandes').where('dette.statut', '==', 'due').get();
  for (const snap of dues.docs) {
    const c = snap.data();
    try {
      let factures = await facturesOuvertes(stripe, snap.id);
      if (!factures.length) {
        await snap.ref.update({ 'dette.statut': 'reglee', 'dette.regleeLe': maintenant });
        logger.info(`Commande ${snap.id} : mois impayés réglés.`);
        continue;
      }
      const quoi = etape(c.dette, maintenant);
      if (!quoi) continue;
      if (quoi === 'relance') {
        // Nouvel essai sur le moyen de paiement enregistré ; un refus est normal ici, l'e-mail suit.
        for (const f of factures) {
          await stripe.invoices.pay(f.id).catch((e) => logger.info(`Commande ${snap.id} : nouvel essai de ${f.id} refusé`, e.message));
        }
        factures = await facturesOuvertes(stripe, snap.id);
        if (!factures.length) {
          await snap.ref.update({ 'dette.statut': 'reglee', 'dette.regleeLe': maintenant });
          logger.info(`Commande ${snap.id} : mois impayés réglés au nouvel essai.`);
          continue;
        }
        const r = resume(factures);
        const n = (Number(c.dette.relances) || 0) + 1;
        // L'état d'abord : un rappel en double serait pire qu'un rappel manqué.
        await snap.ref.update({ 'dette.relances': n, 'dette.montant': r.montant, 'dette.factures': r.factures, 'dette.liens': r.liens, 'dette.relanceLe': maintenant });
        if (c.email) {
          const fam = c.fid ? await db.doc(`families/${c.fid}`).get() : null;
          await envoyerMail(c.email, mail.detteRappel({
            nom: c.nom, famille: fam && fam.exists ? require('./nom-famille').nomDonne(fam) : null,
            montant: r.montant, lien: await require('./regler').lienPour(snap.ref), dernier: n >= RELANCES_JOURS.length,
            finLe: c.arretAnnulable && ms(c.resiliationLe) > maintenant ? ms(c.resiliationLe) : null,
          }));
        }
      } else {
        await snap.ref.update({ 'dette.statut': 'a-voir', 'dette.aVoirLe': maintenant });
        await prevenirPapote(`Mois impayés pas réglés : ${c.nom || c.email || snap.id} (${mail.euros(c.dette.montant)})`, snap, [
          'Appelez la famille pour trouver une solution (régler en plusieurs fois, autre carte…).',
          `L'abonnement est arrêté pour impayé depuis 30 jours. Deux nouveaux essais de prélèvement et deux e-mails avec le lien pour régler n'ont rien donné.`,
          'Réglé ensuite (lien, Stripe) : la ligne disparaît d\'elle-même du récap du lundi.',
        ]);
      }
    } catch (e) {
      logger.error(`Commande ${snap.id} : mois impayés, relance impossible`, e.message);
    }
  }
  // Lignes « à voir » réglées depuis (paiement dans Stripe, lien gardé) : rangées.
  const aVoir = await db.collection('commandes').where('dette.statut', '==', 'a-voir').get();
  for (const snap of aVoir.docs) {
    try {
      if (!(await facturesOuvertes(stripe, snap.id)).length) await snap.ref.update({ 'dette.statut': 'reglee', 'dette.regleeLe': maintenant });
    } catch (e) {
      logger.warn(`Commande ${snap.id} : mois impayés illisibles`, e.message);
    }
  }
}

// Une dette encore ouverte (pour les e-mails : jamais « plus rien ne sera prélevé » tant qu'elle reste).
const enCours = (c) => !!(c && c.dette && ['due', 'a-voir'].includes(c.dette.statut) && c.dette.montant > 0);

// Pour un e-mail : { montant, lien } de la dette encore ouverte, ou null.
const pourMail = async (ref, c) => (enCours(c) ? { montant: c.dette.montant, lien: await require('./regler').lienPour(ref) } : null);

module.exports = { pourMail, etape, noter, reclamer, enCours, facturesOuvertes, rendrePayables, resume, RELANCES_JOURS, A_VOIR_JOURS };
