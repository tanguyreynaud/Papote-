// Celui qui paie change (Tanguy, 09/12 : « oui, choix 1 et 2 »).
//
// Règle : celui qui paie l'abonnement est le responsable principal de la famille (families/{fid}.createdBy), celui
// que personne ne peut retirer ni rétrograder dans l'appli. Deux chemins le font changer :
//   devenirPrincipal   un autre responsable reprend l'abonnement à son nom depuis l'appli (creerPaiement) : au
//                      paiement, il devient le principal, l'ancien reste simple responsable. Avant, l'ancien payeur
//                      gardait la main et pouvait retirer de la famille celui qui payait.
//   changer            « Changer le payeur » dans l'admin (gestionChangerPayeur), à la demande de la famille : payeur
//                      décédé, adresse fausse à la commande, enfant qui reprend le paiement. Le proche choisi devient
//                      le principal ; la commande, la famille et le client Stripe passent à son adresse (et à son nom
//                      s'il est donné). L'abonnement et le moyen de paiement ne bougent pas : l'appli et un e-mail demandent
//                      sa carte au nouveau payeur, et l'admin garde une ligne « À faire » (carte-attendue.js).
//                      La commande qui change d'adresse prend aussi un nouveau numéro (XXXX-XXXX) : il va avec celui
//                      qui paie, son e-mail le lui donne. L'ancien reste dans `payeurs`, l'historique de la commande.
//   « Payer à la place de… » dans l'appli (Tanguy, 09/12 : « Oui, le nouveau payeur le fait ») : payerALaPlace ouvre la
//                      page Stripe où le responsable met sa carte ; quand elle est enregistrée (payeurEnregistre,
//                      index.js), `changer` fait de lui le payeur, sa carte remplace l'ancienne, l'ancien payeur
//                      reçoit un e-mail.
const { HttpsError } = require('firebase-functions/v2/https');
const { FieldValue } = require('firebase-admin/firestore');
const { nouveauCode, afficherCode } = require('./abonnement');
const carteAttendue = require('./carte-attendue');

const ADMINS_MAX = 10;
const minuscules = (t) => String(t || '').trim().toLowerCase();

// Nouvelle liste des responsables nommés quand `uid` devient le principal (pure, testée) : il en sort, l'ancien
// principal y entre s'il est encore membre. Jamais plus de 10 (firestore.rules) : l'ancien principal passe devant.
function adminsApres(admins, uid, ancien, ancienEncoreLa) {
  const liste = (Array.isArray(admins) ? admins : []).filter((u) => typeof u === 'string' && u && u !== uid && u !== ancien);
  return (ancien && ancien !== uid && ancienEncoreLa ? [ancien, ...liste] : liste).slice(0, ADMINS_MAX);
}

// Ce proche peut-il devenir le payeur ? '' ou la raison (pure, testée).
function refusPayeur(membre) {
  if (!membre) return 'Ce proche ne fait plus partie de la famille.';
  if (membre.role !== 'famille') return 'Une tablette ne peut pas payer.';
  if ((membre.status || 'active') !== 'active') return 'Acceptez d\'abord ce proche dans la famille.';
  if (!minuscules(membre.email).includes('@')) return 'Ce proche n\'a pas d\'adresse e-mail.';
  return '';
}

// `uid` devient le responsable principal, dans la transaction `tx`. fam, membre, ancienne : fiches déjà lues.
function ecrirePrincipal(tx, db, fam, uid, ancienne, { email = null } = {}) {
  const ancien = fam.get('createdBy') || null;
  const encoreLa = !!(ancienne && ancienne.exists && ancienne.get('role') === 'famille' && (ancienne.get('status') || 'active') === 'active');
  tx.update(fam.ref, {
    createdBy: uid, admins: adminsApres(fam.get('admins'), uid, ancien, encoreLa),
    ...(email ? { proprietaireEmail: email } : {}), rev: FieldValue.increment(1),
    // Celui qui paie est maintenant le principal (protégé comme tel) : l'ancien « payeurUid » ne paie plus. Gardé, il
    // empêchait le nouveau payeur de retirer l'ancien de la famille ou de lui retirer son rôle (passe sécurité lot v).
    ...(fam.get('payeurUid') ? { payeurUid: FieldValue.delete() } : {}),
  });
  if (fam.get('code')) tx.set(db.doc(`invites/${fam.get('code')}`), { createdBy: uid }, { merge: true });
}

// Celui qui vient de payer (adresse de la commande) devient le principal, s'il est un proche actif de la famille et
// ne l'est pas déjà. Renvoie son uid, ou null si rien n'a changé.
async function devenirPrincipal(db, fid, email, { logger = console } = {}) {
  const adresse = minuscules(email);
  if (!adresse) return null;
  const famRef = db.doc(`families/${fid}`);
  const membres = await famRef.collection('members').where('email', '==', adresse).get();
  const candidats = membres.docs.filter((m) => !refusPayeur(m.data())).map((m) => m.id);
  const fait = await db.runTransaction(async (tx) => {
    const fam = await tx.get(famRef);
    if (!fam.exists) return null;
    const ancien = fam.get('createdBy') || null;
    // Quelqu'un d'autre que « payeurUid » vient de payer : l'ancien payeur n'est plus protégé (passe sécurité lot v,
    // 10/12 : repris par le principal lui-même, ou par une adresse pas encore dans l'appli, il le restait).
    // L'adresse de celui qui paie suit aussi (proprietaireEmail : page Stripe, suppression du compte).
    const oublier = () => {
      const champs = {};
      if (fam.get('payeurUid') && !candidats.includes(fam.get('payeurUid'))) champs.payeurUid = FieldValue.delete();
      if (minuscules(fam.get('proprietaireEmail')) !== adresse) champs.proprietaireEmail = adresse;
      if (Object.keys(champs).length) tx.update(famRef, champs);
    };
    if (!candidats.length || (ancien && candidats.includes(ancien))) { oublier(); return null; }
    const uid = candidats[0];
    const ancienne = ancien ? await tx.get(famRef.collection('members').doc(ancien)) : null;
    ecrirePrincipal(tx, db, fam, uid, ancienne, { email: adresse });
    return uid;
  });
  if (fait) logger.info(`Famille ${fid} : ${fait} paie l'abonnement et devient responsable principal.`);
  return fait;
}

// Nouveau numéro (XXXX-XXXX, unique) d'une commande qui passe à l'adresse `email` ; null si elle y est déjà.
async function numeroDuNouveauPayeur(tx, db, commande, email) {
  if (minuscules(commande.get('email')) === email) return null;
  let code;
  do {
    code = nouveauCode();
  } while (!(await tx.get(db.collection('commandes').where('code', '==', code).limit(1))).empty);
  return code;
}

/**
 * « Changer le payeur » (admin). stripe : client Stripe ou null (famille sans abonnement Stripe) ; nom : nom complet
 * pour les factures (facultatif) ; qui : l'administrateur. demanderCarte : le moyen de paiement reste celui de l'ancien,
 * noter que celui du nouveau est attendu (carte-attendue.js). → { ok, email, code, stripe: 'fait' | 'aucun' | 'echec', carte }.
 * code : le nouveau numéro de la commande, null s'il n'a pas changé (même adresse, commande offerte ou absente).
 */
async function changer({ db, stripe, fid, uid, nom = null, qui = 'admin', demanderCarte = false, logger = console }) {
  const famRef = db.doc(`families/${fid}`);
  const membreRef = famRef.collection('members').doc(uid);
  const resultat = await db.runTransaction(async (tx) => {
    const [fam, membre] = await Promise.all([tx.get(famRef), tx.get(membreRef)]);
    if (!fam.exists) throw new HttpsError('not-found', 'Famille introuvable.');
    const non = refusPayeur(membre.exists ? membre.data() : null);
    if (non) throw new HttpsError('failed-precondition', non);
    const email = minuscules(membre.get('email'));
    const abo = fam.get('abonnement') || {};
    const ancien = fam.get('createdBy') || null;
    const ancienne = ancien && ancien !== uid ? await tx.get(famRef.collection('members').doc(ancien)) : null;
    // La commande suivie par la famille : celle de son abonnement, sinon celle de la famille préparée.
    const commandeId = abo.stripeSubscriptionId || (fam.get('installation') || {}).commande || null;
    const commande = commandeId ? await tx.get(db.doc(`commandes/${commandeId}`)) : null;
    const suivie = commande && commande.exists && !commande.get('offerte');
    const code = suivie ? await numeroDuNouveauPayeur(tx, db, commande, email) : null; // lecture : avant toute écriture
    ecrirePrincipal(tx, db, fam, uid, ancienne, { email });
    let avant = null;
    let carte = null;
    if (suivie) {
      avant = { email: commande.get('email') || null, nom: commande.get('nom') || null, ...(code ? { code: commande.get('code') || null } : {}) };
      tx.update(commande.ref, {
        email, ...(nom ? { nom } : {}),
        // Nouvelle adresse : nouveau numéro, et le lien « Régler » des e-mails (regler.js) repart à neuf :
        // sinon la carte de l'ancien payeur redeviendrait celle de l'abonnement.
        ...(code ? { code, jetonRegler: FieldValue.delete() } : {}),
        payeurs: FieldValue.arrayUnion({ le: Date.now(), par: qui, avant, apres: { email, nom: nom || avant.nom } }),
      });
      if (demanderCarte && stripe && abo.stripeSubscriptionId && abo.stripeCustomerId && ['actif', 'impaye', 'suspendu'].includes(abo.statut) && ancien) {
        carte = carteAttendue.apresChangement({
          avant: commande.get('carteAttendue') || null,
          ancien: { uid: ancien, nom: avant.nom, prenom: (ancienne && ancienne.exists && ancienne.get('name')) || null, email: avant.email },
          nouveau: { uid, nom: nom || membre.get('name') || null, prenom: membre.get('name') || null, email },
          maintenant: Date.now(),
        });
        tx.update(commande.ref, { carteAttendue: carte || FieldValue.delete() });
        tx.update(famRef, { carteAttendue: carte ? { commande: commandeId, uid, ancien: carte.ancien.prenom || null, ancienUid: carte.ancien.uid } : FieldValue.delete() });
      }
    }
    return { email, code, client: abo.stripeCustomerId || null, commande: avant ? commandeId : null, avant, ancien: ancien !== uid ? ancien : null, carte: !!carte };
  });
  // Stripe après la base : factures et reçus à la nouvelle adresse. S'il refuse, la base est déjà juste et
  // l'admin le dit : l'adresse se corrige alors sur la fiche du client dans Stripe.
  let etat = 'aucun';
  if (resultat.client && stripe) {
    try {
      await stripe.customers.update(resultat.client, {
        email: resultat.email, ...(nom ? { name: nom } : {}),
        // L'adresse postale est celle de l'ancien payeur : effacée, le nouveau donne la sienne avec sa carte.
        ...(resultat.code ? { address: '' } : {}),
        // Le numéro écrit sur les prochaines factures (posé au premier paiement, index.js).
        ...(resultat.code ? { invoice_settings: { custom_fields: [{ name: 'Code de commande Papote', value: afficherCode(resultat.code) }] } } : {}),
      });
      etat = 'fait';
    } catch (e) {
      etat = 'echec';
      logger.error(`Famille ${fid} : payeur changé, client Stripe ${resultat.client} pas mis à jour`, e && e.message);
    }
  }
  logger.info(`Famille ${fid} : payeur changé par ${qui}, ${uid} est responsable principal (Stripe : ${etat}).`);
  return { ok: true, email: resultat.email, code: resultat.code, commande: resultat.commande, stripe: etat, avant: resultat.avant, ancien: resultat.ancien, carte: resultat.carte };
}

module.exports = { adminsApres, refusPayeur, devenirPrincipal, changer };
