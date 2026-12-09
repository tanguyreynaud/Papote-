// Proche retiré de la famille par un responsable : un e-mail neutre le lui dit (Tanguy, 03/12 : rien ne partait, il
// découvrait seulement que l'appli ne marchait plus). Jamais quand il part de lui-même, jamais pour une demande
// refusée (fiche encore « pending »), jamais pour une tablette, jamais quand le serveur fait le ménage (famille
// effacée, compte supprimé).
//
// Comment on sait qui a supprimé la fiche : le déclencheur « avec contexte » donne l'identifiant de celui qui a
// écrit (event.authId). On n'envoie que si cet identifiant est celui d'un responsable de la famille, et pas celui du
// proche lui-même. Dans le doute (identifiant absent ou inconnu), rien ne part.
const { responsablesInscrits } = require('./responsables');

// Faut-il écrire au proche ? (pure, testée) `fiche` : la fiche supprimée ; `famille` : les données de la famille.
function fautPrevenir({ uid, fiche, famille, auteur }) {
  if (!fiche || !famille) return false;
  if (fiche.role !== 'famille' || (fiche.status || 'active') !== 'active') return false;
  if (typeof fiche.email !== 'string' || !fiche.email.includes('@')) return false;
  if (!auteur || auteur === uid) return false;
  return responsablesInscrits(famille).includes(auteur);
}

async function surSuppression({ db, fid, uid, fiche, auteur, typeAuteur, envoyer, mail, logger = console }) {
  if (!fiche || fiche.role !== 'famille' || !auteur || auteur === uid) return false;
  const fam = await db.doc(`families/${fid}`).get();
  const famille = fam.exists ? fam.data() : null;
  if (!fautPrevenir({ uid, fiche, famille, auteur })) {
    // Utile pour voir, après la mise en ligne, si un retrait par un responsable n'a pas été reconnu.
    logger.info(`Famille ${fid} : fiche ${uid} supprimée par un autre compte, pas d'e-mail`, { typeAuteur: typeAuteur || null });
    return false;
  }
  await envoyer(fiche.email, mail.retireDeLaFamille({ prenom: fiche.name, famille: require('./nom-famille').nomDonne(famille) }));
  return true;
}

module.exports = { fautPrevenir, surSuppression };
