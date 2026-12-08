// Quota d'e-mails (Brevo, offre gratuite : 300 e-mails par jour, pour TOUS les envois : clients, proches, admin ;
// Postmark depuis le 07/12 : plafond par MOIS, voir plus bas).
// Chaque e-mail parti est compté dans interne/courriels-AAAA-MM-JJ (jour de Paris). Les envois en nombre
// (campagne d'information, ouverture de la liste d'attente) ne prennent jamais les 100 derniers : il en reste
// toujours pour les e-mails qui ne peuvent pas attendre (« aucun téléphone n'a sonné », invitations, colis parti,
// paiement échoué). Au-delà de 300, Brevo refuse et l'e-mail est perdu (rien ne le renvoie) : on prévient avant.
const { FieldValue } = require('firebase-admin/firestore');

const PLAFOND_JOUR = Number(process.env.BREVO_PLAFOND_JOUR || 300);
const RESERVE_URGENTS = 100;
const ALERTE_A = Math.round(PLAFOND_JOUR * 0.8);

// Plafond par MOIS (Postmark, 07/12) : l'offre gratuite de Postmark donne 100 e-mails par mois, sans dépassement
// possible ; au-delà, tout est refusé (invitations, liens de connexion, « aucun téléphone n'a sonné ») jusqu'au mois
// suivant. Le garde-fou du jour (300) ne se déclenche alors jamais : on compte aussi par mois (interne/courriels-mois-…),
// les e-mails de confort ne prennent pas les 30 derniers pour cent, et Papote est prévenu à 70 % puis à 90 %.
//   MAIL_PLAFOND_MOIS (.env) : 100 en offre gratuite, 10000 en offre Basic ; 0 ou absent : pas de plafond par mois.
//   MAIL_JOUR_CYCLE (.env)   : jour du mois où le compteur de l'envoyeur repart (1 sans réglage).
const PLAFOND_MOIS = Math.max(0, Number(process.env.MAIL_PLAFOND_MOIS || 0));
const JOUR_CYCLE = Math.min(28, Math.max(1, Number(process.env.MAIL_JOUR_CYCLE || 1)));
const RESERVE_MOIS = Math.round(PLAFOND_MOIS * 0.3);
const SEUILS_MOIS = [0.7, 0.9];

// Début du mois de quota en cours, « aaaa-mm-jj » (heure de Paris) : le dernier « jour » passé.
function cycleParis(ms = Date.now(), jour = JOUR_CYCLE) {
  const [a, m, j] = jourParis(ms).split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 - (j < jour ? 1 : 0), jour));
  return d.toISOString().slice(0, 10);
}
const refMois = (db, ms) => db.doc(`interne/courriels-mois-${cycleParis(ms)}`);

// E-mails de confort : jamais dans les 30 derniers pour cent du mois (sans plafond par mois : toujours permis).
function confortPermisMois(dejaPartis, plafond = PLAFOND_MOIS) {
  return plafond <= 0 || dejaPartis < plafond - Math.round(plafond * 0.3);
}

// Seuil franchi par ces n e-mails (0.7, 0.9) ou null : Papote n'est prévenu qu'une fois par seuil.
function seuilFranchi(total, n, plafond = PLAFOND_MOIS) {
  if (plafond <= 0) return null;
  const franchis = SEUILS_MOIS.filter((s) => total >= plafond * s && total - n < plafond * s);
  return franchis.length ? franchis[franchis.length - 1] : null;
}

async function partisCeMois(db) {
  const snap = await refMois(db).get();
  return (snap.exists && snap.get('n')) || 0;
}

// Branché par index.js : (titre, detail) => e-mail à Papote. Remplaçable dans les essais.
let prevenir = null;
function surSeuilDuMois(f) { prevenir = f; }

function jourParis(ms = Date.now()) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}
const ref = (db, ms) => db.doc(`interne/courriels-${jourParis(ms)}`);

// Nombre d'envois en nombre encore permis aujourd'hui, sur `voulus`.
function permisEnNombre(dejaPartis, voulus) {
  return Math.max(0, Math.min(voulus, PLAFOND_JOUR - RESERVE_URGENTS - dejaPartis));
}

// Envois en nombre et plafond du MOIS (relecture du 08/12) : avec 100 e-mails par mois (Postmark gratuit), le seul
// plafond du jour laissait partir 200 e-mails d'un coup (campagne d'information, ouverture de la liste d'attente) :
// le mois était vidé, et plus aucun lien de connexion ni aucune alerte ne partait jusqu'au mois suivant. Ils ne
// prennent donc jamais non plus les 30 derniers pour cent du mois. Sans plafond par mois : rien ne change.
function permisEnNombreCeMois(dejaPartisMois, voulus, plafond = PLAFOND_MOIS) {
  if (plafond <= 0) return Math.max(0, voulus);
  return Math.max(0, Math.min(voulus, plafond - Math.round(plafond * 0.3) - dejaPartisMois));
}
// Ce qui peut partir maintenant en nombre : le plus petit des deux restes (jour, mois).
// → { permis, parMois } ; parMois : c'est le mois qui limite (le message à l'admin le dit).
async function permisEnNombreMaintenant(db, voulus) {
  const jour = permisEnNombre(await partisAujourdhui(db), voulus);
  if (PLAFOND_MOIS <= 0) return { permis: jour, parMois: false };
  const mois = permisEnNombreCeMois(await partisCeMois(db), voulus);
  return { permis: Math.min(jour, mois), parMois: mois < jour };
}

// Réserve des e-mails urgents entamée : celle du jour (200 partis sur 300) ou celle du mois (70 partis sur 100 avec
// Postmark gratuit). Le lien de connexion passe alors par l'e-mail de Firebase (connexion.js, « repli ») au lieu de
// prendre un des derniers e-mails. Avant le 08/12, seul le jour était regardé : à 100 e-mails dans le mois, tous les
// liens de connexion étaient refusés par l'envoyeur (« L'e-mail n'a pas pu partir ») alors que ce repli existait.
async function reserveEntamee(db) {
  if (!confortPermis(await partisAujourdhui(db))) return true;
  return PLAFOND_MOIS > 0 && !confortPermisMois(await partisCeMois(db));
}

// E-mails de confort (mail.js, CONFORT : « C'est noté », bienvenue, demande pour rejoindre, rappel confirmé, relances
// de panier) : comme les envois en nombre, jamais dans les 100 derniers du jour (audit sécurité 11/11, L1 et L8).
function confortPermis(dejaPartis) {
  return permisEnNombre(dejaPartis, 1) === 1;
}

// Branché sur mail.surEnvoiDeConfort (index.js) : false retient l'e-mail, avec une ligne dans le journal (pas d'erreur).
// Compteur illisible : l'e-mail part (best effort, comme compter).
async function confortAutorise(db, { a, sujet } = {}, logger = console) {
  let partis;
  try {
    partis = await partisAujourdhui(db);
  } catch (e) {
    logger.warn('Compteur d\'e-mails illisible, e-mail de confort envoyé quand même', e.message);
    return true;
  }
  if (!confortPermis(partis)) {
    logger.warn(`E-mails : ${partis} partis aujourd'hui, les ${RESERVE_URGENTS} derniers sont gardés pour les urgents. `
      + `E-mail de confort non envoyé à ${a || '?'} (« ${sujet || '?'} »).`);
    return false;
  }
  if (PLAFOND_MOIS <= 0) return true;
  let mois;
  try { mois = await partisCeMois(db); } catch (e) { return true; }
  if (confortPermisMois(mois)) return true;
  logger.warn(`E-mails : ${mois} partis ce mois-ci sur ${PLAFOND_MOIS}, les ${RESERVE_MOIS} derniers sont gardés pour les urgents. `
    + `E-mail de confort non envoyé à ${a || '?'} (« ${sujet || '?'} »).`);
  return false;
}

async function partisAujourdhui(db) {
  const snap = await ref(db).get();
  return (snap.exists && snap.get('n')) || 0;
}

// Compte n e-mails partis (best effort : un compteur en panne n'empêche jamais un envoi). Un seul document par
// jour, écrit au plus 300 fois : loin de la limite d'une écriture par seconde et par document.
async function compter(db, n = 1, logger = console) {
  try {
    await ref(db).set({ n: FieldValue.increment(n), majLe: FieldValue.serverTimestamp() }, { merge: true });
    const total = await partisAujourdhui(db);
    if (total >= ALERTE_A && total - n < ALERTE_A) {
      logger.warn(`E-mails : ${total} partis aujourd'hui sur ${PLAFOND_JOUR}. Au-delà, les e-mails sont refusés et perdus.`);
    }
    if (PLAFOND_MOIS > 0) await compterMois(db, n, logger);
    return total;
  } catch (e) {
    logger.warn('Compteur d\'e-mails illisible', e.message);
    return null;
  }
}

// Le compteur du mois, et l'e-mail à Papote quand 70 % puis 90 % du mois sont partis (lui-même compté au suivant).
async function compterMois(db, n, logger = console) {
  try {
    await refMois(db).set({ n: FieldValue.increment(n), majLe: FieldValue.serverTimestamp() }, { merge: true });
    const total = await partisCeMois(db);
    const seuil = seuilFranchi(total, n);
    if (seuil == null) return total;
    logger.warn(`E-mails : ${total} partis ce mois-ci sur ${PLAFOND_MOIS}. Au-delà, tous les e-mails sont refusés jusqu'au mois suivant.`);
    if (prevenir) {
      await Promise.resolve().then(() => prevenir(
        `E-mails : ${total} envoyés sur ${PLAFOND_MOIS} ce mois-ci`,
        [`Passez à l'offre payante de l'envoyeur d'e-mails avant d'arriver à ${PLAFOND_MOIS}.`,
          `Au-delà de ${PLAFOND_MOIS} e-mails dans le mois, tous les e-mails de Papote sont refusés jusqu'au mois suivant : invitations, liens de connexion, alertes aux familles.`,
          `Une fois l'offre changée, mettez le nouveau plafond dans MAIL_PLAFOND_MOIS (functions/.env) et publiez.`],
      )).catch((e) => logger.warn('Alerte du quota d\'e-mails non envoyée', e.message));
    }
    return total;
  } catch (e) {
    logger.warn('Compteur d\'e-mails du mois illisible', e.message);
    return null;
  }
}

module.exports = {
  PLAFOND_JOUR, RESERVE_URGENTS, jourParis, permisEnNombre, confortPermis, confortAutorise, partisAujourdhui, compter,
  PLAFOND_MOIS, RESERVE_MOIS, permisEnNombreCeMois, permisEnNombreMaintenant, reserveEntamee, cycleParis, confortPermisMois, seuilFranchi, partisCeMois, compterMois, surSeuilDuMois,
};
