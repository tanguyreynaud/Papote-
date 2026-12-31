// « Supprimer mon compte » dans l'appli des proches (exigé par Apple, règle 5.1.1(v), et par Google Play).
// Décision de Tanguy (05/12) : le proche quitte toutes ses familles et son compte est effacé ; ses photos, vidéos et
// messages déjà envoyés RESTENT dans l'album de la tablette (ils appartiennent à la famille). Non autorisé tant qu'il
// paie un abonnement en cours (il résilie d'abord, sinon la tablette n'aurait plus de payeur).
// 25/12, règle d'Apple (« offering account deletion ») : la personne doit pouvoir faire effacer aussi ce qu'elle a
// partagé. L'appli demande donc : laisser ses envois à la famille (comme avant) ou les effacer (effacerEnvois).
//
// Ce qui part : sa fiche dans chaque famille (members/{uid} et tout ce qu'elle contient : jetons de notification,
// sonnerie choisie), son journal d'appli, puis son compte de connexion. Le déclencheur procheRetire n'écrit pas au
// proche : la suppression vient du serveur.
//
// Relecture du 05/12 (Fable) :
//   - celui qui paie est reconnu par l'adresse de la COMMANDE (commandes/{abonnement}.email), pas seulement par
//     proprietaireEmail, que seules les familles préparées à la commande portent ; une commande payée dont la famille
//     n'est pas encore reliée compte aussi ;
//   - les fiches d'avant le champ « uid » sont retrouvées par la famille (créateur, responsables) : sinon le compte
//     partait et la fiche restait, avec ses jetons de notification ;
//   - une famille ne reste jamais sans responsable alors que d'autres proches y sont : seul responsable, il en nomme
//     un autre d'abord (dans l'appli, un responsable ne peut déjà pas « Quitter cette famille ») ; s'il a créé la
//     famille et qu'un autre responsable est là, celui-ci en devient le propriétaire ;
//   - un responsable ne part pas tant que l'abonnement de la famille n'est pas résilié, même s'il ne paie pas (Tanguy, 05/12) ;
//   - jamais pour une tablette (son compte ne s'efface que par l'admin).

const { UID: UID_DEMO } = require('./compte-demo');
const { FieldValue } = require('firebase-admin/firestore');
const { STRIPE_VIVANTS } = require('./abonnement');
const { responsablesInscrits } = require('./responsables');

// Abonnement qui court encore (même logique que creerPaiement : actif, impayé ou suspendu).
const STATUTS_EN_COURS = ['actif', 'impaye', 'suspendu'];

const minuscules = (t) => String(t || '').trim().toLowerCase();
const deOuD = (nom) => (/^[aeiouyàâäéèêëîïôöùûüh]/i.test(nom) ? 'd\'' : 'de ');
const deLaFamille = (nom) => (nom ? ` ${deOuD(nom)}${nom}` : '');

function enMillis(t) {
  if (!t) return null;
  if (typeof t.toMillis === 'function') return t.toMillis();
  if (t instanceof Date) return t.getTime();
  return typeof t === 'number' ? t : null;
}
const jour = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 /, '$11er ');

// Commande que ce compte paie encore : abonnement vivant chez Stripe, ou payée et pas encore partie.
function commandePayee(c) {
  if (!c || c.offerte || c.expedition === 'annulee') return false;
  return STRIPE_VIVANTS.includes(c.statutStripe) || ['paiement-en-attente', 'a-preparer'].includes(c.expedition);
}

/**
 * Pourquoi ne pas supprimer, ou null (pure, testée).
 * familles : [{ fid, nom, proprietaireEmail, emailCommande, abonnement, responsable, autresResponsables, autresProches }]
 * des familles du proche ; email : son adresse (minuscules) ou '' ; commandes : ses commandes (par adresse).
 */
function refus(familles, email, commandes = []) {
  const liste = (familles || []).filter(Boolean);
  if (email) {
    const payee = liste.find((f) => (minuscules(f.proprietaireEmail) === email || minuscules(f.emailCommande) === email)
      && f.abonnement && STATUTS_EN_COURS.includes(f.abonnement.statut));
    if (payee) {
      const fin = enMillis(payee.abonnement.resiliationLe);
      if (fin && payee.abonnement.statut !== 'suspendu') {
        return `Votre abonnement${deLaFamille(payee.nom)} est résilié et s'arrête le ${jour(fin)}. Vous pourrez supprimer votre compte à partir de ce jour-là.`;
      }
      return `Vous payez l'abonnement${deLaFamille(payee.nom)}. Résiliez-le d'abord dans « Abonnement », puis supprimez votre compte.`;
    }
    if ((commandes || []).some(commandePayee)) {
      return 'Vous avez une commande Papote en cours. Posez la question depuis la page Aide : nous supprimons votre compte avec vous.';
    }
  }
  // Tanguy, 05/12 : un responsable ne quitte pas une famille dont l'abonnement n'est pas résilié, qu'il paie ou non.
  // Résiliation déjà demandée (resiliationLe) : il peut partir, s'il ne paie pas.
  const geree = liste.find((f) => f.responsable && f.abonnement && STATUTS_EN_COURS.includes(f.abonnement.statut)
    && !(enMillis(f.abonnement.resiliationLe) && f.abonnement.statut !== 'suspendu'));
  if (geree) {
    // Le créateur de la famille et celui qui paie (payeurUid) gardent leur rôle tant que l'abonnement court : personne
    // ne peut le leur retirer (7e passe « états de transition », 10/12 : le message les envoyait demander l'impossible).
    const autre = geree.createur || geree.payeur ? '' : ', ou demandez à un autre responsable de vous retirer ce rôle';
    return `Vous êtes responsable de la famille${deLaFamille(geree.nom)}, et son abonnement est en cours. Résiliez-le d'abord dans « Abonnement »${autre}. Ensuite, supprimez votre compte.`;
  }
  const seul = liste.find((f) => f.responsable && !(f.autresResponsables || []).length && (f.autresProches || 0) > 0);
  if (seul) {
    return `Vous êtes le seul responsable de la famille${deLaFamille(seul.nom)}. Dans Réglages, « La famille », touchez un proche puis « Rendre responsable ». Ensuite, supprimez votre compte.`;
  }
  return null;
}

// Fiches du compte : par le champ « uid », et par les familles qu'il a créées ou dont il est responsable (fiches
// d'avant le champ « uid »). Une par famille.
async function fichesDe(db, uid) {
  const [parUid, crees, gerees] = await Promise.all([
    db.collectionGroup('members').where('uid', '==', uid).get(),
    db.collection('families').where('createdBy', '==', uid).get(),
    db.collection('families').where('admins', 'array-contains', uid).get(),
  ]);
  const parChemin = new Map();
  parUid.docs.filter((d) => d.id === uid && d.ref.parent.parent).forEach((d) => parChemin.set(d.ref.path, d));
  const autres = [...crees.docs, ...gerees.docs].map((f) => f.ref.collection('members').doc(uid))
    .filter((ref) => !parChemin.has(ref.path));
  for (const d of await Promise.all(autres.map((ref) => ref.get()))) {
    if (d.exists) parChemin.set(d.ref.path, d);
  }
  return [...parChemin.values()];
}

// telVerifies/{uid} (numéro confirmé) et codesTel/{uid} (dernier code SMS, avec le numéro) : écrits par le serveur
// seul, pour un compte, pas pour une famille. Effacés quand le compte part (« Supprimer mon compte », ménage des comptes
// sans famille). Une erreur ici n'empêche pas le reste : elle est journalisée.
async function effacerNumeroDuCompte(db, uid, logger = console) {
  await Promise.all([`telVerifies/${uid}`, `codesTel/${uid}`].map((chemin) => db.doc(chemin).delete()
    .catch((e) => logger.warn(`Compte ${uid} : ${chemin} non effacé`, e && e.message))));
}

// Tous les envois de ce proche dans une famille : le document et ses médias. Les fichiers (photos, vidéos) suivent :
// menage-fichiers.js les efface quand le document part. « rev » : la tablette relit son album (comme deletePost).
async function effacerEnvoisDe(db, famille, uid) {
  const miens = (await famille.collection('posts').where('authorUid', '==', uid).select().get()).docs;
  for (let i = 0; i < miens.length; i += 20) {
    await Promise.all(miens.slice(i, i + 20).map((d) => db.recursiveDelete(d.ref)));
  }
  if (miens.length) await famille.update({ rev: FieldValue.increment(1) });
  return miens.length;
}

/**
 * Supprime le compte `uid`. db : Firestore (admin) ; auth : { deleteUser(uid) } ; email : adresse du compte ;
 * effacerEnvois : ses photos, vidéos et messages partent aussi (sinon ils restent à la famille).
 * Renvoie { familles: n } (et envois: n s'ils sont effacés) ou { refus: texte } sans rien effacer.
 */
async function supprimer({ db, auth, uid, email, effacerEnvois = false, logger = console }) {
  const adresse = minuscules(email);
  const fiches = await fichesDe(db, uid);
  if (fiches.some((d) => d.get('role') === 'tablette')) {
    return { refus: 'Ce compte est celui d\'une tablette : il ne se supprime pas ici.' };
  }
  // Compte de démonstration des examinateurs Apple et Google (reglages/compte-demo) : vraiment effacé, comme les autres
  // (Apple l'essaie, et refuse une suppression qui n'aboutit pas). Le code fixe le refait à la connexion suivante, avec sa
  // famille à neuf (compte-demo.js, assurerEntree). Sans les refus d'un vrai responsable : sa famille est inventée.
  if (uid === UID_DEMO) {
    for (const d of fiches) await db.recursiveDelete(d.ref);
    let envois = 0;
    if (effacerEnvois) for (const d of fiches) envois += await effacerEnvoisDe(db, d.ref.parent.parent, uid);
    await auth.deleteUser(uid).catch((e) => { if (!e || e.code !== 'auth/user-not-found') throw e; });
    logger.info('Compte de démonstration supprimé, refait à la prochaine connexion');
    return { familles: fiches.length, ...(effacerEnvois ? { envois } : {}) };
  }
  const familles = await Promise.all(fiches.map(async (d) => {
    const ref = d.ref.parent.parent;
    const fam = await ref.get();
    const f = fam.exists ? fam.data() : {};
    const abonnement = f.abonnement || null;
    const inscrits = responsablesInscrits(f);
    const responsable = inscrits.includes(uid) && (d.get('status') || 'active') !== 'pending';
    let emailCommande = null;
    let proches = [];
    if (abonnement && abonnement.stripeSubscriptionId && STATUTS_EN_COURS.includes(abonnement.statut)) {
      const commande = await db.doc(`commandes/${abonnement.stripeSubscriptionId}`).get();
      emailCommande = commande.exists ? commande.get('email') || null : null;
    }
    if (responsable) {
      proches = (await ref.collection('members').where('role', '==', 'famille').get()).docs
        .filter((m) => m.id !== uid && (m.get('status') || 'active') === 'active').map((m) => m.id);
    }
    return {
      ref, existe: fam.exists, fid: ref.id, nom: f.nomAChoisir ? null : f.name || null,
      proprietaireEmail: f.proprietaireEmail || null, emailCommande, abonnement,
      responsable, createur: f.createdBy === uid, payeur: !!f.payeurUid && f.payeurUid === uid,
      autresResponsables: proches.filter((p) => inscrits.includes(p)), autresProches: proches.length,
    };
  }));
  const commandes = adresse
    ? (await db.collection('commandes').where('email', '==', adresse).get()).docs.map((c) => c.data())
    : [];
  const pourquoi = refus(familles, adresse, commandes);
  if (pourquoi) return { refus: pourquoi };
  // Les envois d'abord : une coupure en route laisse le compte et ses fiches, et « Réessayer » reprend où c'en était.
  let envois = 0;
  if (effacerEnvois) for (const f of familles) if (f.existe) envois += await effacerEnvoisDe(db, f.ref, uid);
  for (const [i, d] of fiches.entries()) {
    const f = familles[i];
    // Jetons d'abord : plus aucun téléphone ne sonne pour ce compte, même si la suite échoue.
    await d.ref.collection('private').doc('push').delete().catch(() => {});
    // La famille garde un propriétaire : s'il l'a créée, un autre responsable encore là la reprend.
    if (f.existe && f.responsable) {
      const suite = f.createur && f.autresResponsables.length ? f.autresResponsables[0] : null;
      // Il l'a créée et personne d'autre n'y est responsable (il y était seul, sinon « refus ») : la famille n'a plus
      // de propriétaire, plutôt que l'identifiant d'un compte effacé. Si celui qui a payé revient plus tard avec la
      // même adresse, il la retrouve (famille-preparee.js, proprietaire) ; avec un compte fantôme, sa demande
      // attendait un responsable qui n'existe plus, sans que personne ne soit prévenu.
      await f.ref.update(suite
        ? { createdBy: suite, admins: FieldValue.arrayRemove(uid, suite) }
        : { ...(f.createur ? { createdBy: null } : {}), admins: FieldValue.arrayRemove(uid) })
        .catch((e) => logger.warn(`Famille ${f.fid} : responsables non mis à jour au départ de ${uid}`, e && e.message));
    }
    await db.recursiveDelete(d.ref);
    await f.ref.collection('logs').doc(uid).delete().catch(() => {});
  }
  // Numéro de portable confirmé par SMS et dernier code demandé (code-telephone.js) : rangés par compte, hors de toute
  // famille, ils partent avec le compte.
  await effacerNumeroDuCompte(db, uid, logger);
  try {
    await auth.deleteUser(uid);
  } catch (e) {
    if (e && e.code !== 'auth/user-not-found') throw e;
  }
  logger.info(`Compte ${uid} supprimé à sa demande (${fiches.length} famille(s) quittée(s), ${effacerEnvois ? `${envois} envoi(s) effacé(s)` : 'envois gardés'})`);
  return { familles: fiches.length, ...(effacerEnvois ? { envois } : {}) };
}

module.exports = { refus, supprimer, commandePayee, effacerNumeroDuCompte, STATUTS_EN_COURS };
