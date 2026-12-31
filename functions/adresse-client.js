// « Corriger l'adresse e-mail » d'une commande (admin, 31/12) : faute de frappe à la commande. Avant, rien ne le
// permettait : la confirmation, le suivi du colis et l'invitation dans la famille partaient à une adresse fausse (ou à
// un inconnu), et celui qui avait payé ne pouvait pas entrer dans sa famille : son code est dans ces e-mails, et avec
// le code il n'aurait fait qu'une demande que personne ne pouvait accepter.
//
// La bonne adresse remplace la fausse partout d'un coup : la commande, la famille (proprietaireEmail), l'invitation
// préparée et le client Stripe. La confirmation repart à la bonne adresse (index.js, adresseCorrigee : emailCorrige).
//   - Entré par la page « Merci » (compte « billet », boîte jamais prouvée) : son compte passe à la bonne adresse.
//   - Quelqu'un lit vraiment l'ancienne adresse et est dans la famille : ce n'est plus une faute de frappe, mais un autre
//     payeur (payeur.js, « Changer le payeur »). Refusé, rien ne bouge.
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');
const { adresseValide } = require('./connexion');

const minuscules = (t) => String(t || '').trim().toLowerCase();
const refus = (message) => new HttpsError('failed-precondition', message);

async function compteDe(auth, email) {
  try { return await auth.getUserByEmail(email); } catch (e) {
    if (e.code === 'auth/user-not-found') return null;
    throw e;
  }
}

async function corriger({ db, auth, stripe, commandeId, saisie, qui, logger = console }) {
  const email = adresseValide(saisie);
  if (!email) throw new HttpsError('invalid-argument', 'Adresse e-mail invalide.');
  const ref = db.doc(`commandes/${commandeId}`);
  const c = (await ref.get()).data();
  const ancienne = minuscules(c && c.email);
  if (!c) throw new HttpsError('not-found', 'Commande introuvable.');
  if (ancienne === email) throw refus('C\'est déjà l\'adresse de cette commande.');
  if (c.expedition === 'annulee') throw refus('Cette commande est annulée.');

  // Celui qui est déjà dans la famille avec l'ancienne adresse.
  const famRef = c.fid ? db.doc(`families/${c.fid}`) : null;
  const entres = famRef && ancienne ? (await famRef.collection('members').where('email', '==', ancienne).get()).docs : [];
  const membre = entres[0] || null;
  if (membre) {
    const compte = await compteDe(auth, ancienne);
    if (!compte || compte.uid !== membre.id || (compte.customClaims || {}).billet !== true) {
      throw refus('Un proche utilise l\'ancienne adresse dans l\'appli. Invitez la bonne adresse dans la famille, puis touchez « Changer le payeur ».');
    }
    if (await compteDe(auth, email)) {
      throw refus('Cette adresse a déjà un compte Papote. Invitez-la dans la famille, puis touchez « Changer le payeur ».');
    }
    // D'abord le compte : s'il refuse, rien d'autre n'a bougé.
    await auth.updateUser(membre.id, { email, emailVerified: true });
  }

  try {
    await db.runTransaction(async (tx) => {
      const commande = await tx.get(ref);
      if (minuscules(commande.get('email')) !== ancienne) throw refus('L\'adresse vient de changer : rechargez la page.');
      const fam = famRef ? await tx.get(famRef) : null;
      const avant = fam && fam.exists && ancienne ? famRef.collection('invitations').doc(ancienne) : null;
      const invitation = avant ? await tx.get(avant) : null;
      const fiche = membre ? await tx.get(membre.ref) : null;
      tx.update(ref, { email, emailCorrige: { le: Date.now(), par: qui, avant: ancienne || null } });
      if (!fam || !fam.exists) return;
      if (minuscules(fam.get('proprietaireEmail')) === ancienne) tx.update(famRef, { proprietaireEmail: email });
      if (invitation && invitation.exists && invitation.get('preparee') === true) {
        tx.set(famRef.collection('invitations').doc(email), { ...invitation.data(), email });
        tx.delete(avant);
      }
      if (fiche && fiche.exists) tx.update(membre.ref, { email });
    });
  } catch (e) {
    if (membre) {
      await auth.updateUser(membre.id, { email: ancienne, emailVerified: true })
        .catch((x) => logger.error(`Commande ${commandeId} : compte ${membre.id} resté à la nouvelle adresse`, x.message));
    }
    throw e;
  }

  // Stripe après la base : s'il refuse, l'admin le dit et l'adresse se corrige sur la fiche du client dans Stripe.
  if (!c.stripeCustomerId || !stripe) return { ok: true, email, stripe: 'aucun' };
  try {
    await stripe.customers.update(c.stripeCustomerId, { email });
    return { ok: true, email, stripe: 'fait' };
  } catch (e) {
    logger.error(`Commande ${commandeId} : adresse corrigée, client Stripe pas mis à jour`, e && e.message);
    return { ok: true, email, stripe: 'echec' };
  }
}

module.exports = { corriger };
