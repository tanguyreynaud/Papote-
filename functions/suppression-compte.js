// « Supprimer mon compte » dans l'appli des proches (exigé par Apple, règle 5.1.1(v), et par Google Play).
// Décision de Tanguy (05/12) : le proche quitte toutes ses familles et son compte est effacé ; ses photos, vidéos et
// messages déjà envoyés RESTENT dans l'album de la tablette (ils appartiennent à la famille). Refusé tant qu'il
// paie un abonnement en cours (il résilie d'abord, sinon la tablette n'aurait plus de payeur).
//
// Ce qui part : sa fiche dans chaque famille (members/{uid}, avec ses jetons de notification private/push), puis son
// compte de connexion. Le déclencheur procheRetire n'écrit pas au proche : la suppression vient du serveur.

// Abonnement qui court encore (même logique que creerPaiement : actif, impayé ou suspendu).
const STATUTS_EN_COURS = ['actif', 'impaye', 'suspendu'];

/**
 * Pourquoi refuser, ou null (pure, testée). familles : [{ fid, nom, proprietaireEmail, abonnement }] des familles
 * du proche ; email : son adresse (minuscules) ou ''.
 */
function refus(familles, email) {
  if (!email) return null;
  const payee = (familles || []).find((f) => f && String(f.proprietaireEmail || '').toLowerCase() === email
    && f.abonnement && STATUTS_EN_COURS.includes(f.abonnement.statut));
  if (!payee) return null;
  const nom = payee.nom ? ` de ${payee.nom}` : '';
  return `Vous payez l'abonnement${nom}. Résiliez-le d'abord dans « Abonnement », puis supprimez votre compte.`;
}

/**
 * Supprime le compte `uid`. db : Firestore (admin) ; auth : { deleteUser(uid) } ; email : adresse du compte.
 * Renvoie { familles: n } ou { refus: texte } sans rien effacer.
 */
async function supprimer({ db, auth, uid, email, logger = console }) {
  const fiches = (await db.collectionGroup('members').where('uid', '==', uid).get()).docs
    .filter((d) => d.id === uid && d.ref.parent.parent);
  const familles = await Promise.all(fiches.map(async (d) => {
    const fam = await d.ref.parent.parent.get();
    const f = fam.exists ? fam.data() : {};
    return { fid: fam.id, nom: f.name || null, proprietaireEmail: f.proprietaireEmail || null, abonnement: f.abonnement || null };
  }));
  const pourquoi = refus(familles, (email || '').toLowerCase());
  if (pourquoi) return { refus: pourquoi };
  for (const d of fiches) {
    // Jetons d'abord : plus aucun téléphone ne sonne pour ce compte, même si la suite échoue.
    await d.ref.collection('private').doc('push').delete().catch(() => {});
    await d.ref.delete();
  }
  try {
    await auth.deleteUser(uid);
  } catch (e) {
    if (e && e.code !== 'auth/user-not-found') throw e;
  }
  logger.info(`Compte ${uid} supprimé à sa demande (${fiches.length} famille(s) quittée(s))`);
  return { familles: fiches.length };
}

module.exports = { refus, supprimer, STATUTS_EN_COURS };
