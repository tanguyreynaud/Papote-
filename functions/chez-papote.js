// Un seul statut « chez Papote » (Tanguy, 23/12) : la tablette entre dans sa famille pendant la préparation du colis,
// chez Tanguy, et y reste muette jusqu'à son premier allumage chez le client. Même statut en réparation. En dépendent
// les 30 jours, les alertes, le « Bonjour » et « en ligne » dans l'appli des proches.
//
// families/{fid}.chezPapote = { [clé]: { motif, depuis, stock, commande, uids, renvoyeeLe?, encoreIciLe? } }
//   clé      code de jumelage de la tablette (members/{uid}.pairing, le même sur ses deux comptes), sinon son uid
//   motif    'preparation' (premier colis), 'reparation' (la même revient réparée), 'remplacement' (une autre part)
//   uids     ses comptes, pour une fiche sans code
//   renvoyeeLe  réparation ou remplacement : « Colis déposé » (la commande, elle, est « envoyee » depuis longtemps)
//   encoreIciLe Tanguy a dit qu'elle est encore chez lui (« Elle est encore chez moi », « Reprendre le colis ») : une
//              extinction d'avant ne compte plus pour la ligne « partie ? »
// PAR TABLETTE : pendant un remplacement, l'ancienne peut encore être chez le client. Écrit par le serveur seulement
// (firestore.rules : les champs de la famille modifiables par une appli sont une liste fermée). Champ absent = chez la
// famille : les tablettes déjà livrées ne changent pas.
//
// commandes/{id} : tabletteEntreeLe (entrée, chez Papote) ; tabletteRelieeLe garde son sens « arrivée chez le client » ;
// allumeeLe (ms) = premier allumage chez le client, qui lance les 30 jours (abonnement.js receptionDe).
//
// Sortie du statut (arrivee) : la tablette donne sur sa fiche l'heure de son dernier démarrage et de son dernier
// « Éteindre pour le colis » (members/{uid}.colis). Démarrée après « Colis déposé » : elle est arrivée.
'use strict';

const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const HEURE = 3600e3;
// « Colis déposé » touché après coup, tablette déjà allumée chez le client : branchée et en ligne depuis 6 h, elle
// n'est pas dans un carton.
const ALLUMEE_SANS_DEMARRAGE_MS = 6 * HEURE;
// Remise en main propre : un signe de vie récent suffit (elle est allumée devant le client ; un signe toutes les 45 min).
const SIGNE_RECENT_MS = 65 * 60e3;
// Ligne « À faire » : rallumée depuis une heure après « Éteindre pour le colis » sans que le colis soit noté déposé.
const SANS_DEPOT_MS = HEURE;
// « Elle est encore chez moi » après une arrivée dite à tort (allumée sur l'établi après « Colis déposé »).
const RATTRAPAGE_MS = 30 * 24 * HEURE;
const MAX_ENVOIS = 500;
// Horloge de la tablette en avance : au-delà, sa date de démarrage n'est pas retenue.
const AVANCE_MAX_MS = 10 * 60e3;

const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : Number.isFinite(t) ? t : null);

// ---------- Règles pures (chez-papote.test.js) ----------

// [clé, entrée] de cette tablette dans la famille, ou null.
function entreeDe(famille, uid, membre) {
  const tout = (famille && famille.chezPapote) || {};
  const code = membre && membre.pairing;
  if (code && tout[code]) return [code, tout[code]];
  return Object.entries(tout).find(([k, e]) => k === uid || (e && Array.isArray(e.uids) && e.uids.includes(uid))) || null;
}
const estChezPapote = (famille, uid, membre) => !!entreeDe(famille, uid, membre);

// Les fiches de tablettes (documents lus) qui sont vraiment chez la famille : tout ce qui alerte ou dit « en ligne ».
function chezLaFamille(famille, docs) {
  return famille && famille.chezPapote ? docs.filter((d) => !estChezPapote(famille, d.id, d.data())) : docs;
}

// Quand le colis est-il parti ? null : la tablette est encore chez Papote, allumée ou pas.
function departDe(entree, commande) {
  if (!entree) return null;
  if (entree.motif !== 'preparation') {
    // La date est sur la ligne ; sinon sur la commande (tablette remise à zéro pendant la réparation : nouvelle ligne).
    const r = (commande && commande.remplacement) || {};
    return ms(entree.renvoyeeLe) || (r.nouvelle && r.nouvelle === entree.stock ? ms(r.renvoyeeLe) : null);
  }
  return commande && commande.expedition === 'envoyee' ? ms(commande.envoyeeLe) : null;
}

// Heure de démarrage donnée par la tablette, selon son horloge : quelques minutes d'avance comptent pour maintenant,
// davantage ne se retient pas (null).
function demarrageCroyable(membre, maintenant) {
  const d = ms(membre && membre.colis && membre.colis.demarreLe);
  return d == null || d - maintenant > AVANCE_MAX_MS ? null : Math.min(d, maintenant);
}

// Heure du premier allumage chez le client (ms), ou null si elle n'y est pas encore. Jamais après maintenant.
function arrivee({ entree, commande, membre, maintenant = Date.now() }) {
  if (!membre) return null;
  const depart = departDe(entree, commande);
  const demarree = demarrageCroyable(membre, maintenant);
  // « Colis déposé » pas touché : jamais dite arrivée toute seule, réparée ou remplaçante comprises (relecture du 24/12 :
  // rallumée le lundi à l'atelier, elle passait « chez le client »). Une ligne « À faire » le demande (allumeeSansDepot).
  if (depart == null) return null;
  const signe = ms(membre.lastOnline);
  if (demarree != null && demarree > depart) return demarree;
  if (signe == null) return null;
  // « Colis déposé » touché après coup, depuis la ligne « À faire » (rallumée depuis une heure) : elle est chez le client,
  // dès qu'elle donne signe de vie APRÈS le toucher (45 min au plus ; suitUnDemarrage). Un signe d'avant ne prouve rien :
  // allumée à l'atelier, éteinte puis déposée dans l'heure, elle est dans le carton (Fable, 24/12). Les 30 jours partent
  // du toucher, jamais plus tôt. Avant : muette encore 6 h, et seulement branchée.
  const avantDepot = { ...entree, renvoyeeLe: null };
  if (signe > depart && allumeeSansDepot({ entree: avantDepot, commande: null, membre, maintenant: depart })) return depart;
  if (entree.motif === 'preparation' && commande.remise === 'main-propre' && signe >= depart - SIGNE_RECENT_MS) return depart;
  if (signe - depart > ALLUMEE_SANS_DEMARRAGE_MS && membre.battery && membre.battery.charging === true) return Math.min(signe, maintenant);
  return null;
}

// Cette tablette n'a plus rien à faire dans la famille : perdue, changée pour une autre, commande annulée avant l'arrivée.
function aEcarter({ entree, fiche, commande }) {
  if (!fiche || fiche.commande !== entree.commande) return true;
  if (['perdue', 'hors-service', 'revenue'].includes(fiche.etat)) return true;
  return entree.motif === 'preparation' && (!commande || commande.expedition === 'annulee');
}

// Éteinte pour le colis, rallumée depuis, et le colis n'est pas noté déposé : sans doute déjà chez le client.
function allumeeSansDepot({ entree, commande, membre, maintenant }) {
  if (departDe(entree, commande) != null || !membre || !membre.colis) return false;
  const eteinte = ms(membre.colis.eteinteLe);
  const demarree = ms(membre.colis.demarreLe);
  // Remplaçante partie éteinte du stock : elle n'entre dans la famille qu'allumée, souvent déjà chez le client. Sans cette
  // ligne « À faire », un « Colis déposé » oublié la laissait muette pour toujours (relecture du 24/12).
  if (entree.motif === 'remplacement' && eteinte == null) {
    return demarree != null && demarree > (ms(entree.encoreIciLe) || 0) && maintenant - demarree > SANS_DEPOT_MS && (ms(membre.lastOnline) || 0) >= demarree;
  }
  return eteinte != null && eteinte > (ms(entree.encoreIciLe) || 0) && demarree != null && demarree > eteinte && maintenant - demarree > SANS_DEPOT_MS
    && (ms(membre.lastOnline) || 0) >= demarree;
}

// La tablette vient-elle de démarrer (à 5 min près : l'heure est recalculée à chaque lancement de Papote) ?
function vientDeDemarrer(avant, apres) {
  const d = (m) => ms(m && m.colis && m.colis.demarreLe);
  return !!apres && apres.role === 'tablette' && d(apres) != null && Math.abs(d(apres) - (d(avant) || 0)) > 5 * 60e3;
}

// Signe de vie d'une tablette démarrée depuis moins de 3 jours : le colis a pu être noté déposé entre-temps. Au-delà, le
// contrôle de chaque heure suffit (tour) : pas une lecture de plus à chaque signe de vie de toutes les tablettes.
function suitUnDemarrage(avant, apres) {
  if (!apres || apres.role !== 'tablette' || !apres.colis) return false;
  const signe = ms(apres.lastOnline), demarree = ms(apres.colis.demarreLe);
  return signe != null && demarree != null && signe !== ms(avant && avant.lastOnline) && signe - demarree < 3 * 24 * HEURE;
}

// ---------- Base ----------

// deps : { db, logger, retirer(fiche, ref) (gestion.js retirerDeLaFamille), prevenir? }
const lire = async (db, chemin) => { const s = await db.doc(chemin).get(); return s.exists ? s.data() : null; };

// La fiche de compte qui donne des nouvelles (celle des appels n'écrit pas de signe de vie).
async function membreDe(db, fid, cle, entree) {
  const uids = (entree.uids || []).filter(Boolean);
  const fiches = (await Promise.all(uids.map((u) => lire(db, `families/${fid}/members/${u}`)))).filter(Boolean);
  if (!fiches.length) {
    const s = await db.collection(`families/${fid}/members`).where('pairing', '==', cle).get();
    fiches.push(...s.docs.map((d) => d.data()));
  }
  return fiches.sort((a, b) => (ms(b.lastOnline) || 0) - (ms(a.lastOnline) || 0))[0] || null;
}

// Met la tablette « chez Papote » dans la transaction de l'appelant. famille : ses données lues dans cette transaction.
function poser(tx, famRef, famille, cle, entree) {
  tx.update(famRef, { chezPapote: { ...(famille.chezPapote || {}), [cle]: { depuis: Date.now(), ...entree } }, rev: FieldValue.increment(1) });
}
// Les lignes de cette tablette du stock (deux après une remise à zéro pendant la réparation : un code chacune).
const lignesDuStock = (famille, stock) => Object.entries((famille && famille.chezPapote) || {}).filter(([, e]) => stock && e.stock === stock);
// « Colis déposé » : la date va sur toutes ses lignes. → la carte chezPapote à écrire, ou null (pas encore entrée).
function dater(famille, stock, le) {
  const siennes = lignesDuStock(famille, stock);
  if (!siennes.length) return null;
  return { ...famille.chezPapote, ...Object.fromEntries(siennes.map(([k, e]) => [k, { ...e, renvoyeeLe: le }])) };
}
function sansLaCle(famille, cles) {
  const reste = Object.fromEntries(Object.entries(famille.chezPapote || {}).filter(([k]) => !cles.includes(k)));
  return Object.keys(reste).length ? reste : FieldValue.delete();
}

// Première mise sous tension chez le client : la tablette sort du statut, tout démarre. Renvoie true si elle vient d'en sortir.
async function arriver({ db, logger }, fid, cle, le) {
  const famRef = db.doc(`families/${fid}`);
  const entree = await db.runTransaction(async (tx) => {
    const fam = await tx.get(famRef);
    const e = fam.exists && (fam.data().chezPapote || {})[cle];
    if (!e) return null;
    const cRef = e.commande ? db.doc(`commandes/${e.commande}`) : null;
    const sRef = e.stock ? db.doc(`stock/${e.stock}`) : null;
    const pRef = db.doc(`pairings/${cle}`);
    const [c, s, p] = await Promise.all([cRef ? tx.get(cRef) : null, sRef ? tx.get(sRef) : null, tx.get(pRef)]);
    tx.update(famRef, { chezPapote: sansLaCle(fam.data(), [cle]), rev: FieldValue.increment(1) });
    if (c && c.exists) {
      const d = c.data();
      if (e.motif === 'preparation') {
        tx.update(cRef, {
          ...(d.tabletteRelieeLe ? {} : { tabletteRelieeLe: Timestamp.fromMillis(le) }), allumeeLe: d.allumeeLe || le,
          alerteDepot: FieldValue.delete(),
          // Colis retiré jamais noté par le suivi : il l'est forcément (la date des 30 jours, elle, vient d'allumeeLe).
          ...(d.preparation && d.preparation.recuLe ? {} : { 'preparation.recuLe': le, 'preparation.recuPar': 'tablette allumée' }),
        });
      } else {
        tx.update(cRef, { alerteDepot: FieldValue.delete(), ...(d.remplacement ? { 'remplacement.arriveeLe': le } : {}),
          // Première tablette de la famille : l'autre, en panne dès l'arrivée, n'y était jamais entrée.
          ...(d.tabletteRelieeLe ? {} : { tabletteRelieeLe: Timestamp.fromMillis(le), allumeeLe: d.allumeeLe || le }), ...((d.remplacement || {}).statut === 'reparation' ? { 'remplacement.statut': 'fait' } : {}) });
      }
    }
    if (s && s.exists && ['preparee', 'envoyee', 'en-retour'].includes(s.get('etat'))) {
      tx.update(sRef, {
        etat: 'chez-client', majLe: FieldValue.serverTimestamp(),
        historique: FieldValue.arrayUnion({ le, etat: 'chez-client', par: 'premier allumage', commande: e.commande || null }),
      });
    }
    if (p.exists && p.get('chezPapote')) tx.update(pRef, { chezPapote: FieldValue.delete() });
    return e;
  });
  if (!entree) return false;
  if (logger) logger.info(`Famille ${fid} : tablette ${entree.stock || cle} allumée chez le client (${entree.motif}).`);
  await alertesOubliees(db, fid, cle, entree).catch((e) => logger && logger.warn(`Famille ${fid} : alertes d'avant l'arrivée non effacées`, e.message));
  // Réparée : la même tablette revient, les derniers envois s'affichent en grand et sont vus pour de vrai (24/12).
  if (entree.motif !== 'reparation') await envoisDejaVus(db, fid).catch((e) => logger && logger.error(`Famille ${fid} : envois d'avant l'arrivée non notés vus`, e.message));
  return true;
}

// Alertes retenues pendant qu'elle était chez Papote (carte SIM sortie, coupée…) : repartent de zéro chez la famille.
async function alertesOubliees(db, fid, cle, entree) {
  for (const uid of (entree.uids || []).filter(Boolean)) {
    const ref = db.doc(`families/${fid}/members/${uid}`);
    const m = await ref.get();
    if (!m.exists) continue;
    const maj = {};
    for (const k of ['simHorsService', 'simBloquee']) if ((m.get(k) || {}).sansAlerte === 'chez-papote') maj[k] = FieldValue.delete();
    if (m.get('alerteType')) Object.assign(maj, { alerteType: null, alerteLe: null, ...(m.get('alerteRetenue') ? { alerteRetenue: null } : {}) });
    if (Object.keys(maj).length) await ref.update(maj);
  }
}

// Photos et vidéos envoyées avant le « Bonjour » (règle de Tanguy, 17 et 23/12) : jamais en grand, directement dans le
// diaporama, comptées comme vues, et personne ne reçoit « Mamie a vu… » (vuAvantArrivee : vu-mamie.js). Un message écrit
// ou vocal n'a pas de place dans le diaporama : la tablette le montre en grand après « Bonjour », il est vu à ce moment-là.
async function envoisDejaVus(db, fid) {
  const envois = await db.collection(`families/${fid}/posts`).orderBy('createdAt', 'desc').limit(MAX_ENVOIS).get();
  const aNoter = envois.docs.filter((d) => !d.get('seenAt') && ['photo', 'video'].includes(d.get('type')));
  for (let i = 0; i < aNoter.length; i += 400) {
    const lot = db.batch();
    for (const d of aNoter.slice(i, i + 400)) lot.update(d.ref, { seenAt: FieldValue.serverTimestamp(), vuAvantArrivee: true });
    await lot.commit();
  }
  return aNoter.length;
}

// Une tablette vient de démarrer, ou le colis de partir : est-elle arrivée ? cle : facultative (toutes celles de la famille).
async function regarder(deps, fid, { cle = null, maintenant = Date.now() } = {}) {
  const { db } = deps;
  const famille = await lire(db, `families/${fid}`);
  const faits = [];
  for (const [k, entree] of Object.entries((famille && famille.chezPapote) || {})) {
    if (cle && k !== cle) continue;
    const [commande, fiche, membre] = await Promise.all([
      entree.commande ? lire(db, `commandes/${entree.commande}`) : null,
      entree.stock ? lire(db, `stock/${entree.stock}`) : null,
      membreDe(db, fid, k, entree),
    ]);
    if (aEcarter({ entree, fiche, commande })) {
      if (await ecarter(deps, fid, k, entree, fiche, membre)) faits.push([k, 'ecartee']);
      continue;
    }
    const le = arrivee({ entree, commande, membre, maintenant });
    if (le != null) {
      if (await arriver(deps, fid, k, le)) faits.push([k, 'arrivee']);
      continue;
    }
    const perdu = allumeeSansDepot({ entree, commande, membre, maintenant });
    if (commande && perdu !== !!commande.alerteDepot) {
      await db.doc(`commandes/${entree.commande}`).update({ alerteDepot: perdu ? true : FieldValue.delete() });
    }
  }
  return faits;
}

// « Elle est encore chez moi » (admin, relecture du 24/12) : la ligne « partie ? » s'en va ; « Colis déposé » touché trop
// tôt pour une réparée ou une remplaçante est oublié ; dite arrivée à tort (allumée sur l'établi), elle redevient « chez
// Papote ». Le premier colis d'une commande déjà notée partie passe par « Reprendre le colis » (gestion.js).
// → { ok: true } ou { ok: false, message }.
async function encoreIci({ db }, commande, qui, maintenant = Date.now()) {
  const cRef = db.doc(`commandes/${commande || '-'}`);
  const non = (message) => ({ ok: false, message });
  return db.runTransaction(async (tx) => {
    const cSnap = await tx.get(cRef);
    const c = cSnap.exists ? cSnap.data() : null;
    if (!c || !c.fid) return non('Aucune tablette dans la famille de cette commande.');
    const r = c.remplacement || {};
    const repart = !!r.nouvelle && ['fait', 'reparation', 'preleve'].includes(r.statut);
    const famRef = db.doc(`families/${c.fid}`);
    const sRef = repart ? db.doc(`stock/${r.nouvelle}`) : null;
    const [fam, fiche] = await Promise.all([tx.get(famRef), sRef ? tx.get(sRef) : null]);
    if (!fam.exists) return non('La famille de cette commande n\'existe plus.');
    const siennes = Object.entries(fam.data().chezPapote || {}).filter(([, e]) => e.commande === commande);
    const oubliee = { alerteDepot: FieldValue.delete(), ...(r.renvoyeeLe ? { 'remplacement.renvoyeeLe': FieldValue.delete() } : {}) };
    if (siennes.length) {
      if (siennes.some(([, e]) => e.motif === 'preparation') && c.expedition === 'envoyee') return non('Ce colis est noté parti : touchez « Reprendre le colis ».');
      const lignes = siennes.map(([k, { renvoyeeLe, ...e }]) => [k, { ...e, encoreIciLe: maintenant }]);
      tx.update(famRef, { chezPapote: { ...fam.data().chezPapote, ...Object.fromEntries(lignes) }, rev: FieldValue.increment(1) });
      tx.update(cRef, { ...oubliee, ...(r.renvoyeeLe ? { 'remplacement.encoreIciLe': maintenant } : {}) });
      // Réparée notée partie : elle n'est plus « envoyée », elle est sur l'établi.
      if (sRef && r.recueLe && fiche.exists && fiche.get('etat') === 'envoyee' && fiche.get('commande') === commande) {
        tx.update(sRef, {
          etat: 'en-retour', majLe: FieldValue.serverTimestamp(),
          historique: FieldValue.arrayUnion({ le: maintenant, etat: 'en-retour', par: qui || null, commande, motif: 'encore chez Papote' }),
        });
      }
      return { ok: true };
    }
    // Partie éteinte, jamais allumée, revenue sans être retirée (ou « Colis déposé » touché trop tôt) : elle peut repartir.
    if (repart && r.renvoyeeLe && !r.arriveeLe) {
      tx.update(cRef, { ...oubliee, 'remplacement.encoreIciLe': maintenant });
      return { ok: true };
    }
    if (!repart || !(maintenant - ms(r.arriveeLe) < RATTRAPAGE_MS)) return non('Cette tablette est notée chez le client.');
    const t = fiche && fiche.exists ? fiche.data() : {};
    if (t.commande !== commande || t.fid !== c.fid || !t.tabletUid) return non('Cette tablette n\'est plus dans sa famille.');
    const membre = await tx.get(db.doc(`families/${c.fid}/members/${t.tabletUid}`));
    if (!membre.exists) return non('Cette tablette n\'est plus dans sa famille.');
    const reparee = !!r.recueLe; // seulement noté par « Réparée, je renvoie la même »
    poser(tx, famRef, fam.data(), membre.data().pairing || t.tabletUid, {
      motif: reparee ? 'reparation' : 'remplacement', stock: r.nouvelle, commande, uids: [t.tabletUid, t.callsUid || null], encoreIciLe: maintenant,
    });
    tx.update(cRef, { ...oubliee, 'remplacement.arriveeLe': FieldValue.delete(), ...(reparee ? { 'remplacement.statut': 'reparation' } : {}) });
    const etat = reparee ? 'en-retour' : 'envoyee';
    tx.update(sRef, {
      etat, majLe: FieldValue.serverTimestamp(),
      historique: FieldValue.arrayUnion({ le: maintenant, etat, par: qui || null, commande, motif: 'encore chez Papote' }),
    });
    return { ok: true, remise: true };
  });
}

// Colis perdu, autre tablette choisie, commande annulée : ses comptes sortent de la famille, et la tablette s'efface
// toute seule dès qu'elle a internet (Sync.java : chez Papote, un seul refus suffit).
async function ecarter({ db, logger, retirer }, fid, cle, entree, fiche, membre) {
  const uids = entree.uids || [];
  const ref = entree.stock ? db.doc(`stock/${entree.stock}`) : null;
  // La fiche peut déjà avoir oublié ses comptes : ceux de l'entrée servent alors.
  await retirer({ ...(fiche || {}), fid, tabletUid: uids[0] || null, callsUid: uids[1] || null }, membre && ref && fiche ? ref : null);
  await oublier(db, fid, { cles: [cle] });
  if (ref && fiche && fiche.fid === fid) {
    await ref.update({ fid: null, tabletUid: null, callsUid: null, jumeleeLe: FieldValue.delete() });
  }
  if (entree.motif === 'preparation' && entree.commande) {
    await db.doc(`commandes/${entree.commande}`).update({ tabletteEntreeLe: FieldValue.delete(), alerteDepot: FieldValue.delete() }).catch(() => null);
  }
  if (logger) logger.info(`Famille ${fid} : tablette ${entree.stock || cle} sortie avant d'arriver chez le client.`);
  return true;
}

// La tablette sort de la famille par un autre chemin (gestion.js retirerDeLaFamille) : sa ligne part avec elle.
async function oublier(db, fid, { cles = [], uids = [] }) {
  const famRef = db.doc(`families/${fid}`);
  return db.runTransaction(async (tx) => {
    const fam = await tx.get(famRef);
    if (!fam.exists || !fam.data().chezPapote) return false;
    const siennes = Object.entries(fam.data().chezPapote)
      .filter(([k, e]) => cles.includes(k) || (e.uids || []).some((u) => u && uids.includes(u))).map(([k]) => k);
    if (!siennes.length) return false;
    tx.update(famRef, { chezPapote: sansLaCle(fam.data(), siennes), rev: FieldValue.increment(1) });
    return true;
  });
}

// Chaque heure (taches.js) : ce qu'un déclencheur aurait manqué, et la tablette allumée avant « Colis déposé ».
async function tour(deps) {
  const familles = await deps.db.collection('families').where('chezPapote', '!=', null).get();
  for (const f of familles.docs) {
    await regarder(deps, f.id).catch((e) => deps.logger.error(`Famille ${f.id} : statut « chez Papote » non suivi`, e.message));
  }
}

module.exports = {
  regarder, arriver, oublier, tour, poser, sansLaCle, envoisDejaVus, encoreIci, lignesDuStock, dater,
  entreeDe, estChezPapote, chezLaFamille, departDe, arrivee, aEcarter, allumeeSansDepot, vientDeDemarrer, suitUnDemarrage,
};
