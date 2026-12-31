// Purge mensuelle des données qui ont dépassé la durée promise dans les mentions légales (Tanguy, 2026-11-03) :
//
//   purgeMensuelle  le 1er de chaque mois à 4 h (Paris, lancée par taches.js) :
//     - aide par écrit (chat) : supportDemandes/ et supportSansReponse/ de plus de 12 mois, et les fiches de
//       contacts/ créées seulement par le chat (sans accord pour les nouvelles, ni liste d'attente, ni commande)
//       sans question depuis 12 mois ;
//     - declarations/ (bulle d'aide de l'appli) de plus de 12 mois, avec leurs photos ;
//     - paniers/ (commandes non terminées) de plus de 12 mois ;
//     - familles résiliées depuis plus de 3 mois (Tanguy, 3/11, fil Inspecter) : photos, vidéos, messages, membres…
//       (gestion.effacerFamille), jamais une famille dont une commande vit encore chez Stripe. Une famille jamais
//       abonnée n'est pas touchée.
//     - historique de l'admin des familles qui n'existent plus ;
//     - compteurs du chat par personne (supportQuota/{jour}/…) de plus de 7 jours.
//   avisAvantEffacement  chaque jour à 10 h : l'e-mail « vos photos seront effacées le … », un mois avant (24/12 : il
//     partait à 4 h du matin avec la purge).
//
// Les décisions sont des fonctions pures (testées dans purge.test.js) ; la tâche ne fait que lire, décider, effacer
// par lots de 400. Une erreur sur un lot est journalisée et n'empêche pas le reste : le mois suivant finit le travail.

const { logger } = require('firebase-functions/v2');
const { db: base } = require('./base');
const { STRIPE_VIVANTS } = require('./abonnement');

const JOUR = 86400e3;
const DUREE_MS = 365 * JOUR;
const DUREE_FAMILLE_MS = 90 * JOUR;
const LOT = 400;

function enMillis(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v.toMillis === 'function') return v.toMillis();
  return null;
}

// Plus vieux que 12 mois ; une date absente ou illisible ne purge jamais.
function perime(date, maintenant) {
  const ms = enMillis(date);
  return ms != null && ms <= maintenant - DUREE_MS;
}

// Fiche contacts/ créée seulement par le chat : prénom, nom, téléphone, e-mail et dates du chat, rien d'autre
// (ni accord pour les nouvelles, ni liste d'attente, ni jeton de désinscription, ni commande, ni désinscription).
function contactChatAPurger(c, maintenant) {
  if (!c || c.chatLe == null) return false;
  if (c.consentement != null || c.listeAttente || c.source || c.jeton || c.desinscritLe || c.commande) return false;
  return perime(c.chatLe, maintenant);
}

// Date d'effacement d'une famille résiliée (ms) : 3 mois après le dernier changement d'abonnement et la date de fin ;
// null si elle n'est pas à effacer (abonnement en cours, commande encore vivante chez Stripe, sans date).
function dateEffacement(fam, commandes) {
  const abo = fam && fam.abonnement;
  if (!abo || abo.statut !== 'resilie') return null;
  const dates = [enMillis(abo.majLe), enMillis(abo.resiliationLe), enMillis(abo.finPeriode)].filter((d) => d != null);
  if (!dates.length) return null;
  if ((commandes || []).some((c) => STRIPE_VIVANTS.includes(c.statutStripe))) return null;
  return Math.max(...dates) + DUREE_FAMILLE_MS;
}

// La famille est prévenue un mois avant (audit « mauvais jours », 5/11 : après un décès, les photos de Mamie
// disparaissaient sans un mot) : avis à envoyer quand l'effacement tombe dans les 30 jours (ou est déjà passé).
const AVIS_AVANT_MS = 30 * JOUR;
// Et jamais d'effacement moins de 3 semaines après l'avis (la tâche ne tourne qu'une fois par mois).
const AVIS_DELAI_MS = 21 * JOUR;
// L'avis d'un arrêt précédent (abonnement repris depuis, puis arrêté de nouveau) ne compte pas : la famille est
// prévenue de nouveau. le : date d'effacement de l'arrêt en cours.
function avisDeCetArret(fam, le) {
  const avis = enMillis(fam.avisEffacementLe);
  return avis != null && avis >= le - DUREE_FAMILLE_MS ? avis : null;
}
function avisEffacementDu(fam, commandes, maintenant) {
  const le = dateEffacement(fam, commandes);
  return le != null && avisDeCetArret(fam, le) == null && le - AVIS_AVANT_MS <= maintenant;
}

// Famille résiliée depuis plus de 3 mois, prévenue depuis au moins 3 semaines, dont aucune commande ne vit encore
// chez Stripe.
function familleAPurger(fam, commandes, maintenant) {
  const le = dateEffacement(fam, commandes);
  if (le == null || le > maintenant) return false;
  const avis = avisDeCetArret(fam, le);
  return avis != null && avis <= maintenant - AVIS_DELAI_MS;
}

// E-mail « vos photos seront effacées le … » à l'adresse de la dernière commande, puis avisEffacementLe sur la famille.
async function prevenirAvantEffacement(db, snap, commandes, maintenant) {
  const le = Math.max(dateEffacement(snap.data(), commandes.map((c) => c.data())), maintenant + AVIS_DELAI_MS);
  const derniere = commandes.filter((c) => c.get('email'))
    .sort((a, b) => (enMillis(b.get('creeLe')) || 0) - (enMillis(a.get('creeLe')) || 0))[0];
  if (derniere) {
    const mail = require('./mail');
    await require('./gestion').envoyerAuClient(derniere.get('email'), mail.avantEffacement({
      nom: derniere.get('nom') || null, famille: require('./nom-famille').nomDonne(snap), le, deces: derniere.get('motif') === 'deces',
      lien: `https://app.mapapote.fr/?famille=${encodeURIComponent(snap.id)}&voir=photos`,
    }));
  }
  await snap.ref.update({ avisEffacementLe: new Date(maintenant) });
}

async function effacerParLots(db, refs) {
  for (let i = 0; i < refs.length; i += LOT) {
    const lot = db.batch();
    refs.slice(i, i + LOT).forEach((r) => lot.delete(r));
    await lot.commit();
  }
  return refs.length;
}

// Documents d'une collection dont creeLe a plus de 12 mois.
async function purgerCollection(db, nom, maintenant) {
  const limite = new Date(maintenant - DUREE_MS);
  const snap = await db.collection(nom).where('creeLe', '<=', limite).select().get();
  return effacerParLots(db, snap.docs.map((d) => d.ref));
}

async function purgerContactsChat(db, maintenant) {
  // chatLe est un nombre (Date.now() dans support.js) : la requête tombe sur les fiches passées par le chat.
  const snap = await db.collection('contacts').where('chatLe', '<=', maintenant - DUREE_MS).get();
  return effacerParLots(db, snap.docs.filter((d) => contactChatAPurger(d.data(), maintenant)).map((d) => d.ref));
}

// Chaque jour à 10 h (index.js, avec les rappels) : l'avis part en journée, une seule fois par famille.
async function prevenirFamilles(db, maintenant, prevenir = prevenirAvantEffacement) {
  const resiliees = await db.collection('families').where('abonnement.statut', '==', 'resilie').get();
  let n = 0;
  for (const snap of resiliees.docs) {
    try {
      const commandes = await db.collection('commandes').where('fid', '==', snap.id).get();
      if (!avisEffacementDu(snap.data(), commandes.docs.map((c) => c.data()), maintenant)) continue;
      await prevenir(db, snap, commandes.docs, maintenant);
      n++;
    } catch (e) {
      logger.error(`Purge : famille ${snap.id} non prévenue`, e);
    }
  }
  return n;
}

// Seules les familles prévenues depuis au moins 3 semaines (familleAPurger) s'effacent.
async function purgerFamilles(db, maintenant) {
  const { effacerFamille } = require('./gestion');
  const resiliees = await db.collection('families').where('abonnement.statut', '==', 'resilie').get();
  let n = 0;
  for (const snap of resiliees.docs) {
    const commandes = await db.collection('commandes').where('fid', '==', snap.id).get();
    if (!familleAPurger(snap.data(), commandes.docs.map((c) => c.data()), maintenant)) continue;
    try {
      await effacerFamille({ fid: snap.id, snap, commandes: commandes.docs, par: 'purge automatique (3 mois après la résiliation)' });
      n++;
    } catch (e) {
      logger.error(`Purge : famille ${snap.id} non effacée`, e);
    }
  }
  return n;
}

// Compteurs du chat et des déclarations par personne (adresse internet ou compte, en empreinte) : ils ne servent que le
// jour même. Le total du jour reste (coût du chat).
async function purgerCompteursChat(db, maintenant) {
  const limite = new Date(maintenant - 7 * JOUR).toISOString().slice(0, 10);
  const jours = (await db.collection('supportQuota').select().get()).docs.filter((d) => d.id < limite);
  let n = 0;
  for (const j of jours) {
    for (const nom of ['visiteurs', 'declarations']) {
      const { docs } = await j.ref.collection(nom).select().get();
      n += await effacerParLots(db, docs.map((d) => d.ref));
    }
  }
  return n;
}

// Historique de l'admin d'une famille qui n'existe plus (effacée avant le 31/12, ou installation annulée) : effacé aussi.
// Qui l'a supprimée et quand reste dans suppressions/.
async function purgerHistoriquesFamilles(db) {
  const id = require('firebase-admin/firestore').FieldPath.documentId();
  const { docs } = await db.collection('historiqueAdmin').where(id, '>=', 'famille_').where(id, '<', 'famille`').select().get();
  let n = 0;
  for (const d of docs) {
    const fid = d.id.slice('famille_'.length);
    if ((await db.doc(`families/${fid}`).get()).exists) continue;
    await require('./historique-admin').oublierFamille(fid);
    n++;
  }
  return n;
}

async function purger(db, maintenant = Date.now()) {
  const bilan = {};
  const etapes = {
    supportDemandes: () => purgerCollection(db, 'supportDemandes', maintenant),
    supportSansReponse: () => purgerCollection(db, 'supportSansReponse', maintenant),
    paniers: () => purgerCollection(db, 'paniers', maintenant),
    declarations: () => require('./declaration').purgerDeclarations(db, maintenant),
    contacts: () => purgerContactsChat(db, maintenant),
    familles: () => purgerFamilles(db, maintenant),
    historiquesFamilles: () => purgerHistoriquesFamilles(db),
    compteursChat: () => purgerCompteursChat(db, maintenant),
  };
  for (const [nom, etape] of Object.entries(etapes)) {
    try {
      bilan[nom] = await etape();
    } catch (e) {
      bilan[nom] = 'erreur';
      logger.error(`Purge : ${nom}`, e);
    }
  }
  logger.info('Purge mensuelle', bilan);
  return bilan;
}

// Lancée par taches.js (tachesHoraires) le 1er du mois à 4 h.
// Une étape en erreur n'empêche pas les autres, mais la tâche est dite ratée : taches.js la relance (tout est rejouable).
exports.purgeMensuelle = async () => {
  const bilan = await purger(base());
  const ratees = Object.keys(bilan).filter((k) => bilan[k] === 'erreur');
  if (ratees.length) throw new Error(`étapes en erreur : ${ratees.join(', ')}`);
  return bilan;
};
exports.avisAvantEffacement = () => prevenirFamilles(base(), Date.now());

exports._test = { perime, contactChatAPurger, familleAPurger, avisEffacementDu, purger, prevenirFamilles, DUREE_MS, DUREE_FAMILLE_MS, AVIS_DELAI_MS };
