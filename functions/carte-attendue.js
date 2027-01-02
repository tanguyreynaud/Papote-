// Carte du nouveau payeur attendue (24/12) : après « Changer le payeur » dans l'admin, la fiche Stripe passe au nom du
// nouveau payeur, mais le moyen de paiement reste celui de l'ancien. Le retirer tout de suite ferait un impayé et
// mettrait la tablette en pause. Alors, tant que le nouveau payeur n'a pas ajouté le sien :
//   le nouveau payeur   reçoit un e-mail tout de suite, puis à J+3 et J+10, et l'appli lui montre « Ajoutez votre carte » ;
//                       la page Stripe (carte et adresse de l'ancien) lui reste fermée.
//   l'ancien            lit dans l'appli que son moyen de paiement sert encore.
//   Papote              garde une ligne « À faire », et reçoit un e-mail à chaque mois prélevé chez l'ancien.
// Terminé quand le moyen de paiement est ajouté (payeurEnregistre, index.js), ou « C'est déjà sa carte » dans l'admin
// (adresse fausse à la commande : c'est la même personne).
//
// commandes/{id}.carteAttendue = { uid, nom, email, ancien: { uid, nom, prenom, email }, le (ms), relances, mailErreur,
//   preleves: [{ le, montant, quoi }] }, lisible par l'admin seulement ;
// families/{fid}.carteAttendue = { commande, uid, ancien (prénom), ancienUid } : ce que l'appli montre, sans adresse.

const { FieldValue } = require('firebase-admin/firestore');
const { etatFin } = require('./colis-famille');

const JOUR = 86400e3;
const RELANCES_JOURS = [3, 10];
const EN_COURS = ['actif', 'impaye', 'suspendu'];
const minuscules = (t) => String(t || '').trim().toLowerCase();

// La note de la famille, si elle concerne bien son abonnement en cours (sinon null). Pure.
function deLaFamille(fam) {
  const n = fam && fam.carteAttendue;
  const abo = (fam && fam.abonnement) || {};
  return n && n.uid && n.commande && n.commande === abo.stripeSubscriptionId && EN_COURS.includes(abo.statut) ? n : null;
}

// La note à écrire quand le payeur change dans l'admin, ou null : rien à demander. Pure, testée.
// avant : note déjà en place (payeur changé deux fois de suite : la carte est toujours celle du premier).
function apresChangement({ avant, ancien, nouveau, maintenant }) {
  const proprietaire = avant ? avant.ancien : ancien;
  // Retour à celui dont c'est la carte.
  if (proprietaire.uid === nouveau.uid || (proprietaire.email && minuscules(proprietaire.email) === minuscules(nouveau.email))) return null;
  if (avant && avant.uid === nouveau.uid) return avant; // double appui
  return { ...nouveau, ancien: proprietaire, le: maintenant, relances: 0, preleves: (avant && avant.preleves) || [] };
}

// Faut-il encore s'en occuper ? L'abonnement court, ou du matériel peut encore être prélevé. Pure.
// statut : celui de la famille (actif, impaye, suspendu).
function ouverte(c, statut) {
  if (!c || !c.carteAttendue) return false;
  return (EN_COURS.includes(statut) && c.statutStripe !== 'canceled') || ['attendue', 'echec'].includes((c.restitution || {}).statut);
}

const euros = (centimes) => `${(centimes / 100).toLocaleString('fr-FR', { minimumFractionDigits: centimes % 100 ? 2 : 0 })} €`;
// Ligne « À faire » (accueil de l'admin et récap du lundi), ou null. Pure, testée.
function ligne(c, statut) {
  if (!ouverte(c, statut)) return null;
  const n = c.carteAttendue;
  const dernier = (n.preleves || []).slice(-1)[0];
  return `Carte de ${n.nom || n.email} pas encore ajoutée : ${dernier ? `${euros(dernier.montant)} prélevés chez ${n.ancien.nom || 'l\'ancien payeur'}`
    : `celle de ${n.ancien.nom || 'l\'ancien payeur'} est encore prélevée`}`;
}

const relanceDue = (n, maintenant) => (n.relances || 0) < RELANCES_JOURS.length && maintenant >= n.le + RELANCES_JOURS[n.relances || 0] * JOUR;

// Efface les deux notes (dans une transaction ou non).
async function effacer(db, commandeId, fid) {
  const lot = db.batch();
  lot.update(db.doc(`commandes/${commandeId}`), { carteAttendue: FieldValue.delete() });
  if (fid) lot.update(db.doc(`families/${fid}`), { carteAttendue: FieldValue.delete() });
  await lot.commit();
}

// L'e-mail « Ajoutez votre carte ». Un échec se voit dans l'admin (mailErreur). → vrai s'il est parti.
async function demander({ db, mail, envoyerMail, logger, commandeId, relance = false }) {
  const ref = db.doc(`commandes/${commandeId}`);
  const c = (await ref.get()).data();
  const n = c && c.carteAttendue;
  if (!n) return false;
  const fam = c.fid ? await db.doc(`families/${c.fid}`).get() : null;
  let erreur = null;
  try {
    await envoyerMail(n.email, mail.pourFamille(mail.carteDemandee({
      nom: n.prenom || n.nom, famille: fam && fam.exists ? require('./nom-famille').nomDonne(fam.data()) : null, ancien: n.ancien.prenom || n.ancien.nom,
      code: c.code ? require('./abonnement').afficherCode(c.code) : null, relance,
      retard: Boolean(fam && fam.exists && ['impaye', 'suspendu'].includes(fam.get('abonnement.statut'))),
    }), c.fid));
  } catch (e) {
    erreur = e.message;
    logger.error(`Commande ${commandeId} : e-mail « ajoutez votre carte » non parti`, erreur);
  }
  await ref.update({ 'carteAttendue.mailErreur': erreur, 'carteAttendue.demandeLe': Date.now() });
  return !erreur;
}

// Chaque matin (restitutions, index.js) : J+3 et J+10. Ensuite, la ligne de l'admin suffit.
async function relancer({ db, mail, envoyerMail, logger, maintenant = Date.now() }) {
  const notees = await db.collection('commandes').where('carteAttendue.le', '>', 0).get();
  for (const d of notees.docs) {
    const c = d.data();
    if (!c.fid || !relanceDue(c.carteAttendue, maintenant)) continue;
    const fam = await db.doc(`families/${c.fid}`).get();
    if (!fam.exists || !deLaFamille(fam.data())) continue;
    // Décès déclaré (25/12) : l'e-mail de condoléances promet qu'on n'écrit plus que pour le retour de la tablette.
    if ((etatFin(c) || {}).etat === 'deces') continue;
    await d.ref.update({ 'carteAttendue.relances': FieldValue.increment(1) }); // avant l'envoi : jamais deux fois
    await demander({ db, mail, envoyerMail, logger, commandeId: d.id, relance: true });
  }
}

// Pour les e-mails du retour de la tablette (mail.js, « Où va l'argent ») : { change, chez }. change : le payeur a changé
// d'adresse au moins une fois ; chez : prénom de l'ancien tant que sa carte sert encore. Pure, testée.
function compteDe(c) {
  const change = ((c && c.payeurs) || []).some((p) => minuscules((p.avant || {}).email) !== minuscules((p.apres || {}).email));
  const n = c && c.carteAttendue;
  return { change, chez: n ? n.ancien.prenom || n.ancien.nom || 'l\'ancien payeur' : null };
}

// Un prélèvement vient de passer chez l'ancien payeur : noté pour l'admin, et Papote prévenu. Ne lève jamais (le
// paiement est fait). quoi : « mois d'abonnement », « matériel ».
async function preleve({ db, commandeId, montant, quoi, prevenirPapote, logger }) {
  try {
    const ref = db.doc(`commandes/${commandeId}`);
    const snap = await ref.get();
    const n = snap.exists && snap.get('carteAttendue');
    if (!n || !(montant > 0)) return;
    await ref.update({ 'carteAttendue.preleves': FieldValue.arrayUnion({ le: Date.now(), montant, quoi }) });
    await prevenirPapote(`${euros(montant)} prélevés chez l'ancien payeur : ${n.ancien.nom || n.ancien.email || commandeId}`, snap,
      [`${n.nom || n.email} paie l'abonnement depuis le changement de payeur, mais n'a pas encore ajouté sa carte.`,
        `${euros(montant)} (${quoi}) viennent donc d'être prélevés chez ${n.ancien.nom || n.ancien.email || 'l\'ancien payeur'}.`,
        'Sur la commande : « Renvoyer la demande », ou l\'appeler.']);
  } catch (e) {
    logger.error(`Commande ${commandeId} : prélèvement chez l'ancien payeur pas noté`, e && e.message);
  }
}

module.exports = { deLaFamille, apresChangement, ouverte, ligne, relanceDue, effacer, demander, relancer, preleve, compteDe };
