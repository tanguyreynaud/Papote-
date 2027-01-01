// Tablette volée ou perdue : couper son identité Firebase en un seul geste (admin seulement).
// Audit reprise après sinistre (5/11) : aujourd'hui il faut 3 gestes séparés (ordre « Verrouiller » dans l'admin,
// Stock > « Perdue », puis cle-tablette.bat --retirer sur le PC de Tanguy) et les deux comptes Firebase de la tablette
// restent actifs : avec l'e-mail et le mot de passe gardés dans la tablette, ils se reconnectent quand on veut.
//
// Ordre des étapes (il compte) :
//   1. ordre « verrouiller » (ou « usine » si effacer) visant le compte de la tablette, AVANT de la sortir de la famille :
//      la tablette lit ses ordres par target == son uid, même hors famille (firestore.rules, match /commands) ;
//      l'ordre porte `revoquer: true` : quand la tablette répond, apresOrdre() désactive son compte.
//   2. fiches membre (tablette + appels) supprimées : plus de lecture des photos, messages, e-mails et téléphones ;
//      ses codes de jumelage confirmés sont annulés (sinon elle rentre seule dans la famille pendant 24 h).
//   3. compte des appels désactivé tout de suite (il ne sert qu'à la visio) ; jetons des deux comptes révoqués.
//      Révoquer seul ne suffit pas : la tablette garde son mot de passe (Firebase.java token()) et se reconnecte.
//   4. clés App Check de ce n° de série supprimées (plus de jeton App Check) : tout de suite sans ordre à lire, sinon dès
//      que l'ordre est exécuté (cles, plus bas). Sans clé, une tablette rallumée des jours plus tard ne lirait pas l'ordre.
//   5. compte de la tablette : désactivé tout de suite si couperTout (l'ordre ne pourra alors plus être lu),
//      sinon dès que l'ordre est exécuté (apresOrdre), ou à la main.
//   6. fiche stock : état « perdue », famille et comptes oubliés (comme gestionStock).
// Réversible : réactiver les comptes (console Firebase > Authentication) ne remet pas la tablette dans la famille ;
// une tablette retrouvée se remet à zéro et se rejumelle (installer-tablette.ps1).
//
// Ce module ne dépend pas de firebase-functions : tout est injecté (testé dans tablette-volee.test.js).

const SERIE_MIN = 4;

function verifierParams(p) {
  const serie = typeof (p && p.serie) === 'string' ? p.serie.trim() : '';
  if (serie.length < SERIE_MIN) return { erreur: 'N° de série manquant (4 caractères au moins).' };
  return { serie, effacer: p.effacer === true, couperTout: p.couperTout === true };
}

// Ce qu'il faut faire pour cette fiche stock (pure).
function planRevocation(fiche, { effacer, couperTout }) {
  const plan = { ordre: null, membres: [], desactiver: [], revoquer: [], fid: fiche.fid || null };
  const uids = [fiche.tabletUid, fiche.callsUid].filter(Boolean);
  plan.revoquer = uids;
  if (fiche.fid && fiche.tabletUid) {
    plan.ordre = { type: effacer ? 'usine' : 'verrouiller', target: fiche.tabletUid };
  }
  if (fiche.fid) plan.membres = uids.map((uid) => `families/${fiche.fid}/members/${uid}`);
  if (fiche.callsUid) plan.desactiver.push(fiche.callsUid);
  // Sans ordre possible (tablette déjà sortie de sa famille), rien n'attend : on coupe tout de suite.
  if (fiche.tabletUid && (couperTout || !plan.ordre)) plan.desactiver.push(fiche.tabletUid);
  return plan;
}

// Ordre de coupure déjà envoyé à cette tablette et pas encore suivi (éteinte, sans réseau), ou null. Le refaire ne doit rien
// couper de plus : sans son compte ni sa clé, elle ne lirait jamais l'ordre et garderait les photos 72 h (1er janvier).
// uid : son compte d'aujourd'hui s'il est connu ; un autre = réinstallée depuis, le vieil ordre n'est plus pour elle.
async function ordreEnAttente(db, fiche, uid = fiche.tabletUid, lire = (r) => r.get()) {
  const r = fiche.revocation;
  if (!r || !r.ordre || !r.tabletUid || r.suivi || (uid && uid !== r.tabletUid) || (fiche.fid && fiche.fid !== r.fid)) return null;
  const o = await lire(db.doc(r.ordre));
  return o.exists && o.get('state') === 'pending' ? { ...r, type: o.get('type') } : null;
}

// deps : { db, auth, maintenant: () => ms, qui, supprimerChamp: () => FieldValue.delete(),
//          ajouterHistorique: (x) => FieldValue.arrayUnion(x), horodatage: () => FieldValue.serverTimestamp() }
async function revoquer(deps, params) {
  const p = verifierParams(params);
  if (p.erreur) return { ok: false, erreur: p.erreur };
  const { db, auth } = deps;
  const trouve = await db.collection('stock').where('serieAndroid', '==', p.serie).limit(1).get();
  const doc = trouve.docs[0];
  if (!doc) return { ok: false, erreur: `Aucune tablette du stock avec le n° de série ${p.serie}.` };
  const fiche = { ...doc.data() };
  // Fiche qui a déjà oublié le compte de la tablette (sortie de sa famille par un autre geste) : sa clé App Check le connaît.
  // Sans lui, seule la clé partait : la tablette, privée de toute lecture, gardait sa famille à l'écran pour toujours.
  if (!fiche.tabletUid) {
    const cle = (await db.collection('clesTablettes').where('serie', '==', p.serie).get()).docs.find((c) => c.get('tabletUid'));
    if (cle) fiche.tabletUid = cle.get('tabletUid');
  }
  const attente = await ordreEnAttente(db, fiche);
  // Même geste refait (réponse perdue, page ouverte ailleurs) : la fiche a déjà oublié famille et comptes, on les reprend.
  if (attente) for (const k of ['fid', 'tabletUid', 'callsUid']) fiche[k] = attente[k] || fiche[k];
  const plan = planRevocation(fiche, p);
  // Lu avant d'effacer sa fiche, envoyé après : elle suit l'ordre tout de suite, au lieu d'attendre son prochain tour.
  const reveil = plan.ordre && deps.preparerReveil ? await deps.preparerReveil(plan.fid).catch(() => null) : null;
  const fait = { ordre: null, membres: 0, codes: 0, desactives: [], revoques: [], cles: 0, erreurs: [] };

  // L'ordre et sa trace sur la fiche, ensemble : la réponse de la tablette (noterSuite) peut arriver avant la fin d'ici.
  const neuf = plan.ordre ? db.collection(`families/${plan.fid}/commands`).doc() : null;
  await db.runTransaction(async (tx) => {
    const deja = plan.ordre ? await ordreEnAttente(db, (await tx.get(doc.ref)).data() || {}, fiche.tabletUid, (r) => tx.get(r)) : null;
    if (deja) {
      fait.ordre = deja.ordre;
      if (p.effacer && deja.type !== 'usine') tx.update(db.doc(deja.ordre), { type: 'usine' });
      return;
    }
    fait.ordre = null;
    if (neuf) {
      tx.set(neuf, {
        ...plan.ordre, serie: p.serie, state: 'pending', createdBy: deps.qui || 'admin',
        createdAt: deps.horodatage(), revoquer: true,
      });
      fait.ordre = neuf.path;
    }
    // Rien de neuf à lui dire : la date de son verrouillage reste sur sa fiche.
    const avant = fiche.revocation;
    if (!neuf && avant && avant.ordre && (!fiche.tabletUid || fiche.tabletUid === avant.tabletUid)) return;
    tx.update(doc.ref, { revocation: { le: deps.maintenant(), par: deps.qui || 'admin', fid: plan.fid,
      tabletUid: fiche.tabletUid || null, callsUid: fiche.callsUid || null, ordre: fait.ordre } });
  });
  // Codes de cette tablette fermés avant de supprimer ses fiches (fermerCodes, plus bas).
  for (const uid of [fiche.tabletUid, fiche.callsUid].filter(Boolean)) {
    fait.codes += await fermerCodes(db, uid, deps.maintenant());
  }
  for (const chemin of plan.membres) {
    await db.doc(chemin).delete();
    fait.membres += 1;
  }
  // Une erreur d'Auth (compte déjà supprimé) ne doit pas empêcher le reste.
  for (const uid of plan.desactiver) {
    try { await auth.updateUser(uid, { disabled: true }); fait.desactives.push(uid); } catch (e) { fait.erreurs.push(`${uid} : ${e.message}`); }
  }
  for (const uid of plan.revoquer) {
    try { await auth.revokeRefreshTokens(uid); fait.revoques.push(uid); } catch (e) { fait.erreurs.push(`${uid} : ${e.message}`); }
  }
  if (!plan.ordre || p.couperTout) fait.cles = await retirerCles(db, p.serie);

  const maj = { fid: null, tabletUid: null, callsUid: null, jumeleeLe: deps.supprimerChamp() };
  // ajouterHistorique absent : celui qui appelle note lui-même l'état (« Colis perdu », gestion.js).
  if (fiche.etat !== 'perdue' && deps.ajouterHistorique) {
    maj.etat = 'perdue';
    maj.historique = deps.ajouterHistorique({ le: deps.maintenant(), etat: 'perdue', par: deps.qui || 'admin', motif: 'volée ou perdue (révocation)' });
  }
  await doc.ref.update(maj);
  if (reveil) await reveil().catch(() => null);
  return { ok: true, ...fait, attente: plan.ordre && !p.couperTout
    ? 'Le compte de la tablette et sa clé App Check seront coupés dès qu\'elle aura exécuté l\'ordre (ou à la main dans la console).'
    : null };
}

// Codes par lesquels le compte `uid` d'une tablette (affichage ou appels) pourrait rentrer seul dans sa famille :
//   - ses codes de jumelage encore « confirmés » : pendant les 24 h qui suivent le jumelage, les règles laissent le
//     compte recréer sa fiche membre avec (firestore.rules, members create ; prouvé sur l'émulateur le 19/11) ;
//   - le code de remplacement qu'il a pris : il repasse avec jusqu'à son échéance (7 jours, codeTabletteOk).
// Les premiers sont clos (status 'closed', closedAt, comme gestion.js fermerJumelages), le second effacé. Renvoie le nombre de codes fermés.
// Appelé à la révocation (tablette volée) et dès qu'une fiche membre de tablette est supprimée, par n'importe quel
// chemin (remplacement, retour, famille supprimée, tablette qui quitte sa famille) : index.js, compterProches.
// sortie : true quand seule la fiche membre de `uid` vient de disparaître (index.js, compterProches). Si c'est le compte
// des appels et que le compte principal de la même tablette est toujours membre avec ce jumelage, le code reste
// ouvert : les règles laissent alors le compte des appels revenir seul (members create, « compte des appels de la
// tablette qui revient »), sinon la tablette resterait sans appels jusqu'à un nouveau jumelage. Le code sera fermé
// quand le compte principal sortira à son tour. À la révocation (tablette volée), tout est fermé sans condition.
async function fermerCodes(db, uid, maintenant, { sortie = false } = {}) {
  if (typeof uid !== 'string' || !uid) return 0;
  let n = 0;
  const vus = new Set();
  for (const champ of ['tabletUid', 'callsUid']) {
    const codes = await db.collection('pairings').where(champ, '==', uid).get();
    for (const c of codes.docs) {
      if (c.get('status') !== 'confirmed' || vus.has(c.ref.path)) continue;
      vus.add(c.ref.path);
      const principal = c.get('tabletUid');
      if (sortie && champ === 'callsUid' && principal && principal !== uid && c.get('fid')) {
        const fiche = await db.doc(`families/${c.get('fid')}/members/${principal}`).get();
        if (fiche.exists && fiche.get('pairing') === c.ref.id) continue;
      }
      // Famille en cours d'effacement : le code vient d'être supprimé avec elle, il n'y a plus rien à fermer.
      const ferme = await c.ref.update({ status: 'closed', closedAt: new Date(maintenant) })
        .then(() => true, (e) => { if (e && e.code === 5) return false; throw e; });
      if (ferme) n += 1;
    }
  }
  const remplacements = await db.collection('invites').where('usedBy', '==', uid).get();
  for (const c of remplacements.docs) {
    if (c.get('kind') !== 'tablette') continue;
    await c.ref.delete();
    n += 1;
  }
  return n;
}

// La fiche membre d'une tablette vient-elle d'être supprimée ? (pure) avant, apres : données de la fiche, ou null.
function tabletteSortie(avant, apres) {
  return !!(avant && avant.role === 'tablette' && !apres);
}

// Clés App Check d'un n° de série, supprimées. Renvoie leur nombre.
async function retirerCles(db, serie) {
  if (typeof serie !== 'string' || serie.length < SERIE_MIN) return 0;
  const cles = await db.collection('clesTablettes').where('serie', '==', serie).get();
  for (const c of cles.docs) await c.ref.delete();
  return cles.docs.length;
}

// Déclencheur sur families/{fid}/commands/{id} : l'ordre de révocation est exécuté (ou refusé) → compte désactivé.
// Renvoie l'uid à désactiver, ou null (pure).
function apresOrdre(avant, apres) {
  if (!apres || apres.revoquer !== true || !apres.target) return null;
  if (avant && ['done', 'failed'].includes(avant.state)) return null;
  return ['done', 'failed'].includes(apres.state) ? apres.target : null;
}

// L'ordre est suivi (ou refusé) : noté sur la fiche du stock, pour que l'admin montre si la tablette s'est vraiment
// verrouillée, et sa carte SIM n'a plus à rester active pour elle (sims/{id}.attendVerrou, gestion.js).
async function noterSuite(db, chemin, ordre, maintenant) {
  const fiches = await db.collection('stock').where('revocation.ordre', '==', chemin).get();
  for (const f of fiches.docs) {
    await f.ref.update({ 'revocation.suivi': ordre.state, 'revocation.suiviLe': maintenant });
    if (ordre.state !== 'done') continue;
    const cartes = await db.collection('sims').where('attendVerrou.tablette', '==', f.ref.id).get();
    for (const c of cartes.docs) await c.ref.update({ attendVerrou: null });
  }
  return fiches.docs.length;
}

// Petits documents rangés sous la fiche d'une tablette sortie de sa famille (jeton de réveil, un relevé de carte SIM par
// jour) : Firestore ne les efface pas avec la fiche. Par lots : le plus gros, trois ans de relevés, en fait trois.
const PAR_LOT = 400;
async function effacerSousFiche(db, fid, uid) {
  const fiche = db.doc(`families/${fid}/members/${uid}`);
  let n = 0;
  for (const nom of ['private', 'consoSim']) {
    const { docs } = await fiche.collection(nom).select().get();
    for (let i = 0; i < docs.length; i += PAR_LOT) {
      const lot = db.batch();
      docs.slice(i, i + PAR_LOT).forEach((d) => lot.delete(d.ref));
      await lot.commit();
    }
    n += docs.length;
  }
  return n;
}

module.exports = { verifierParams, planRevocation, revoquer, apresOrdre, retirerCles, fermerCodes, tabletteSortie, effacerSousFiche, noterSuite };
