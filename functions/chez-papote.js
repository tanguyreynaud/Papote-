// Un seul statut « chez Papote » (Tanguy, 23/12) : la tablette entre dans sa famille pendant la préparation du colis,
// chez Tanguy, et y reste muette jusqu'à son premier allumage chez le client. Même statut en réparation. En dépendent
// les 30 jours, les alertes, le « Bonjour » et « en ligne » dans l'appli des proches.
//
// families/{fid}.chezPapote = { [clé]: { motif, depuis, stock, commande, uids, renvoyeeLe? } }
//   clé      code de jumelage de la tablette (members/{uid}.pairing, le même sur ses deux comptes), sinon son uid
//   motif    'preparation' (premier colis), 'reparation' (la même revient réparée), 'remplacement' (une autre part)
//   uids     ses comptes, pour une fiche sans code
//   renvoyeeLe  réparation ou remplacement : « Colis déposé » (la commande, elle, est « envoyee » depuis longtemps)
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
// Un colis met au moins une nuit.
const VOYAGE_MIN_MS = 20 * HEURE;
const MAX_ENVOIS = 500;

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
  if (entree.motif !== 'preparation') return ms(entree.renvoyeeLe);
  return commande && commande.expedition === 'envoyee' ? ms(commande.envoyeeLe) : null;
}

// Heure du premier allumage chez le client (ms), ou null si elle n'y est pas encore.
function arrivee({ entree, commande, membre }) {
  if (!membre) return null;
  const depart = departDe(entree, commande);
  const demarree = ms(membre.colis && membre.colis.demarreLe);
  if (depart == null) {
    // Réparée ou remplaçante, « Colis déposé » oublié : éteinte pour le colis puis rallumée le lendemain ou plus tard.
    const eteinte = ms(membre.colis && membre.colis.eteinteLe);
    return entree.motif !== 'preparation' && eteinte != null && demarree != null && demarree - eteinte > VOYAGE_MIN_MS ? demarree : null;
  }
  const signe = ms(membre.lastOnline);
  if (demarree != null && demarree > depart) return demarree;
  if (signe == null) return null;
  if (entree.motif === 'preparation' && commande.remise === 'main-propre' && signe >= depart - SIGNE_RECENT_MS) return depart;
  if (signe - depart > ALLUMEE_SANS_DEMARRAGE_MS && membre.battery && membre.battery.charging === true) return signe;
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
  return eteinte != null && demarree != null && demarree > eteinte && maintenant - demarree > SANS_DEPOT_MS
    && (ms(membre.lastOnline) || 0) >= demarree;
}

// La tablette vient-elle de démarrer (à 5 min près : l'heure est recalculée à chaque lancement de Papote) ?
function vientDeDemarrer(avant, apres) {
  const d = (m) => ms(m && m.colis && m.colis.demarreLe);
  return !!apres && apres.role === 'tablette' && d(apres) != null && Math.abs(d(apres) - (d(avant) || 0)) > 5 * 60e3;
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
        tx.update(cRef, { alerteDepot: FieldValue.delete(), ...((d.remplacement || {}).statut === 'reparation' ? { 'remplacement.statut': 'fait' } : {}) });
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
  await envoisDejaVus(db, fid).catch((e) => logger && logger.error(`Famille ${fid} : envois d'avant l'arrivée non notés vus`, e.message));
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
    if (m.get('alerteType')) Object.assign(maj, { alerteType: null, alerteLe: null });
    if (Object.keys(maj).length) await ref.update(maj);
  }
}

// Envois faits avant le « Bonjour » (règle de Tanguy, 17 et 23/12) : jamais en grand, directement dans le diaporama,
// comptés comme vus, et personne ne reçoit « Mamie a vu… » (vuAvantArrivee : vu-mamie.js).
async function envoisDejaVus(db, fid) {
  const envois = await db.collection(`families/${fid}/posts`).orderBy('createdAt', 'desc').limit(MAX_ENVOIS).get();
  const aNoter = envois.docs.filter((d) => !d.get('seenAt') && d.get('type') !== 'reply');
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
    const le = arrivee({ entree, commande, membre });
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
  regarder, arriver, oublier, tour, poser, sansLaCle, envoisDejaVus,
  entreeDe, estChezPapote, chezLaFamille, departDe, arrivee, aEcarter, allumeeSansDepot, vientDeDemarrer,
};
