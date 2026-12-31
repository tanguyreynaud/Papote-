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

// Son anniversaire part avec lui (première semaine d'une famille rejouée, 10/12). « Vos informations » l'ajoute tout
// seul à l'agenda de chaque famille (birthdays/membre-<uid>, web/js/famille.js ajouterMonAnniversaire) ; rien ne
// l'enlevait. Un proche retiré (un inconnu entré par le code famille, un compte en double), parti de lui-même ou qui a
// supprimé son compte restait fêté chaque année sur la tablette (« Aujourd'hui, c'est l'anniversaire de Léo ! »), avec
// sa date de naissance gardée dans la famille. Un anniversaire ajouté à la main par un proche (autre identifiant) reste.
// Le compteur de la famille bouge : la tablette relit l'agenda. Fiche de tablette : rien à faire.
async function oublierAnniversaire({ db, fid, uid, fiche, increment }) {
  if (!fiche || fiche.role === 'tablette' || !uid) return false;
  const ref = db.doc(`families/${fid}/birthdays/membre-${uid}`);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  // Famille effacée en entier (ménage du serveur) : plus de compteur à bouger.
  await db.doc(`families/${fid}`).update({ rev: increment(1) }).catch(() => null);
  return true;
}

// L'invitation restée à son adresse part avec lui (retiré, parti, ou demande refusée) : elle le ferait rentrer seul,
// sans que personne l'accepte. Une invitation envoyée après son départ (le : heure de la suppression) reste, ainsi que
// celle de la famille préparée à la commande (celui qui a payé doit toujours pouvoir entrer).
async function oublierInvitation({ db, fid, fiche, le = Date.now() }) {
  if (!fiche || fiche.role !== 'famille' || typeof fiche.email !== 'string') return false;
  const email = fiche.email.trim().toLowerCase();
  if (!email || email.includes('/')) return false;
  const ref = db.doc(`families/${fid}/invitations/${email}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('preparee') === true) return false;
    const creee = snap.get('createdAt');
    if (creee && typeof creee.toMillis === 'function' && creee.toMillis() > le) return false;
    tx.delete(ref);
    return true;
  });
}

// Un responsable retiré par un autre : les invitations qu'il avait faites et que personne n'a encore acceptées partent avec
// lui (passe sécurité 31/12). Sinon, fâché, il s'invitait d'avance à une 2e adresse et rentrait seul pendant 30 jours.
// « par » est posé par le serveur (inviterParEmail) ; une invitation sans « par » n'est pas passée par l'appli normale.
// Parti de lui-même : ses invitations restent.
async function oublierSesInvitations({ db, fid, uid, fiche, auteur, le = Date.now() }) {
  if (!fiche || fiche.role !== 'famille' || (fiche.status || 'active') !== 'active' || !uid || auteur === uid) return 0;
  const invitations = (await db.collection(`families/${fid}/invitations`).get()).docs;
  let n = 0;
  for (const d of invitations) {
    const creee = d.get('createdAt');
    if (d.get('preparee') === true || (d.get('par') && d.get('par') !== uid)) continue;
    if (creee && typeof creee.toMillis === 'function' && creee.toMillis() > le) continue;
    await d.ref.delete({ lastUpdateTime: d.updateTime }).then(() => { n += 1; }, () => null); // refaite entre-temps : elle reste
  }
  return n;
}

// Responsables qui ne sont plus dans la famille, dans la liste d'une famille (pur, testé). `presents` : les
// identifiants des proches actifs.
const responsablesPartis = (admins, presents) => (Array.isArray(admins) ? admins : []).filter((u) => !presents.has(u));

// Ménage quotidien (menage.js) : les listes de responsables d'avant ce contrôle, ou qu'un départ n'aurait pas nettoyées.
// Un ancien responsable resté dans la liste le redeviendrait sans que personne le décide, le jour où il est accepté
// comme simple proche. Seules les familles qui ont des responsables désignés sont lues.
async function nettoyerResponsables(db, arrayRemove) {
  const familles = await db.collection('families').where('admins', '>', []).select('admins').get();
  let n = 0;
  for (const f of familles.docs) {
    n += await db.runTransaction(async (tx) => {
      const fam = await tx.get(f.ref);
      const membres = await tx.get(f.ref.collection('members').where('role', '==', 'famille').select('status'));
      const presents = new Set(membres.docs.filter((m) => m.get('status') !== 'pending').map((m) => m.id));
      const partis = fam.exists ? responsablesPartis(fam.get('admins'), presents) : [];
      if (partis.length) tx.update(f.ref, { admins: arrayRemove(...partis) });
      return partis.length;
    });
  }
  return n;
}

// Les jetons de notification de ses téléphones (members/{uid}/private) partent avec sa fiche (24/12) : effacer la fiche
// n'efface pas ce qui est rangé dessous. Revenu dans la famille entre-temps : sa nouvelle fiche garde les siens.
// Lus puis effacés par lots (pas recursiveDelete : son écrivain partagé refuse une horloge qui recule, parcours du 24/12).
async function oublierTelephones({ db, fid, uid }) {
  if (!fid || !uid) return false;
  const membre = db.doc(`families/${fid}/members/${uid}`);
  if ((await membre.get()).exists) return false;
  for (;;) {
    const lot = await membre.collection('private').limit(400).get();
    if (lot.empty) break;
    const b = db.batch();
    lot.docs.forEach((d) => b.delete(d.ref));
    await b.commit();
    if (lot.size < 400) break;
  }
  return true;
}

module.exports = { fautPrevenir, surSuppression, oublierAnniversaire, oublierInvitation, oublierSesInvitations, oublierTelephones, responsablesPartis, nettoyerResponsables };
