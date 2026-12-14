// « Votre téléphone ne sonne plus » (Tanguy, 03/12). Un téléphone vidé (Safari d'iPhone efface tout après 7 jours
// sans visite, données du site effacées, appli désinstallée) ne reçoit plus les notifications, et rien ne prévenait
// le proche : il ne s'en rendait compte qu'en ratant un appel. Dès que le serveur constate que le DERNIER téléphone
// d'un proche ne répond plus (push.js, jeton périmé), ce proche reçoit un e-mail qui lui dit de rouvrir l'appli.
//
// Sans insister : un e-mail, puis un seul rappel au plus tôt 7 jours après, puis plus rien tant que le proche n'a
// pas rebranché puis reperdu un téléphone. Le rappel part au premier envoi (appel, alerte) qui suit ces 7 jours :
// pas de tâche planifiée de plus. Un proche qui n'a jamais activé les notifications n'est jamais concerné.
//
// Pas tout de suite (Tanguy, 14/12 : « devrait avoir un délai plus important », les e-mails trop rapides dérangent plus
// qu'ils n'aident) : un téléphone que Google dit « débranché » se rebranche le plus souvent tout seul dès que le proche
// rouvre l'appli (jeton renouvelé, appli mise à jour). Le premier e-mail attend donc 3 jours après la perte, et ne part
// que si le proche n'a toujours aucun téléphone relié à ce moment-là (au premier envoi qui suit, en journée, de 8 h à
// 20 h à Paris comme les alertes : heures.js). S'il a rouvert l'appli entre-temps, il ne reçoit rien.
// État : families/{fid}/members/{uid}/private/sonnerie = { perduLe, mails, dernierLe } (écrit par le serveur seul).

const { logger } = require('firebase-functions/v2');
const { defineSecret, defineString } = require('firebase-functions/params');
const mail = require('./mail');
const heures = require('./heures');

const MAIL_SMTP = defineString('MAIL_SMTP', { default: 'smtp.gmail.com:465:' });
const MAIL_EXPEDITEUR = defineString('MAIL_EXPEDITEUR', { default: '' });
const MAIL_MOT_DE_PASSE = defineSecret('MAIL_MOT_DE_PASSE');
const APPLI = 'https://app.mapapote.fr/';
const JOUR = 86400e3;
const ESPACE_MS = 7 * JOUR;
// Attente entre la perte du dernier téléphone et le premier e-mail (Tanguy, 14/12 ; avant : tout de suite).
const DELAI_MS = 3 * JOUR;
const MAILS_MAX = 2;

const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : (Number(v) || 0));

// Que faire pour ce proche ? `perdu` : son dernier téléphone vient d'être constaté débranché ; sinon il n'a aucun
// téléphone au moment de l'envoi. `deJour` : 8 h-20 h à Paris (la nuit, rien ne part : l'envoi suivant de la journée
// le fera). Renvoie { etat, mail } : l'état à ranger (ou null), et s'il faut écrire au proche.
function decider(etat, { perdu, sansMail = false, maintenant = Date.now(), deJour = heures.deJour(maintenant) }) {
  let e = etat && ms(etat.perduLe) ? { perduLe: ms(etat.perduLe), mails: Number(etat.mails) || 0, dernierLe: ms(etat.dernierLe) } : null;
  if (!perdu && !e) return { etat: null, mail: false }; // jamais eu de téléphone branché : son choix
  const recent = e && e.dernierLe && maintenant - e.dernierLe < ESPACE_MS;
  if (perdu) {
    // Nouvelle perte : le compte des e-mails repart, sauf si on lui a écrit il y a moins de 7 jours.
    e = { perduLe: maintenant, mails: recent ? e.mails : 0, dernierLe: e ? e.dernierLe : 0 };
  }
  // Trop tôt (moins de 3 jours depuis la perte) ou la nuit : la perte est notée, rien n'est écrit au proche.
  const tropTot = maintenant - e.perduLe < DELAI_MS;
  if (sansMail || recent || e.mails >= MAILS_MAX || tropTot || !deJour) return { etat: perdu ? e : null, mail: false };
  return { etat: { ...e, mails: e.mails + 1, dernierLe: maintenant }, mail: true, rappel: e.mails > 0 };
}

// `proches` : [{ uid, perdu }] (push.js). `sansMail` : l'e-mail « aucun téléphone n'a sonné » part déjà à toute la
// famille pour cet envoi (appels.js) ; la perte est notée, l'e-mail viendra au prochain envoi s'il le faut encore.
// Ne lève jamais : une sonnerie ne doit pas échouer pour un e-mail.
async function prevenir(db, fid, proches, { sansMail = false, maintenant = Date.now(), envoyer = mail.envoyer } = {}) {
  for (const p of proches || []) {
    try {
      const ref = db.doc(`families/${fid}/members/${p.uid}/private/sonnerie`);
      const snap = await ref.get();
      // Fonction sans le mot de passe des e-mails (alertesTablettes) : la perte est notée, l'e-mail part au prochain envoi.
      let motDePasse = '';
      try { motDePasse = MAIL_MOT_DE_PASSE.value(); } catch (e) { /* secret pas lié à cette fonction */ }
      const d = decider(snap.exists ? snap.data() : null, { perdu: p.perdu, sansMail: sansMail || (!motDePasse && envoyer === mail.envoyer), maintenant });
      if (!d.etat) continue;
      if (d.mail) {
        const [fiche, fam] = await Promise.all([db.doc(`families/${fid}/members/${p.uid}`).get(), db.doc(`families/${fid}`).get()]);
        const email = fiche.exists && fiche.get('role') !== 'tablette' && fiche.get('status') !== 'pending' && fiche.get('email');
        if (!email || !fam.exists) continue;
        // L'état d'abord : un e-mail en double serait pire qu'un e-mail manqué (le rappel suit de toute façon).
        await ref.set(d.etat);
        const nom = fam.get('nomAChoisir') ? null : (fam.get('name') || null);
        // Le bouton du mail ouvre « Mon profil », là où se trouve « Notifications » (lien direct, 07/12).
        await envoyer({
          smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse, a: String(email).toLowerCase(),
          contenu: mail.telephoneNeSonnePlus({ prenom: fiche.get('name'), nom, email: String(email).toLowerCase(), rappel: d.rappel, lien: `${APPLI}?famille=${encodeURIComponent(fid)}&reglages=1` }),
        });
        logger.info(`Famille ${fid} : e-mail « votre téléphone ne sonne plus »${d.rappel ? ' (rappel)' : ''} à ${p.uid}`);
      } else {
        await ref.set(d.etat);
      }
    } catch (e) {
      logger.error(`Famille ${fid} : e-mail « votre téléphone ne sonne plus » non parti pour ${p.uid}`, e && e.message);
    }
  }
}

// E-mail à des proches de la famille (alertes.js, relances-photos.js) : une adresse par proche, jamais la tablette ni
// un proche en attente. Renvoie le nombre d'e-mails partis ; ne lève jamais.
async function ecrire(db, fid, uids, contenuPour, { envoyer = mail.envoyer } = {}) {
  let partis = 0;
  try {
    const fiches = uids.length ? await db.getAll(...uids.map((uid) => db.doc(`families/${fid}/members/${uid}`))) : [];
    const vus = new Set();
    for (const f of fiches) {
      const email = f.exists && f.get('role') !== 'tablette' && f.get('status') !== 'pending' && String(f.get('email') || '').toLowerCase();
      if (!email || vus.has(email)) continue;
      vus.add(email);
      try {
        await envoyer({ smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(), a: email, contenu: contenuPour(f) });
        partis += 1;
      } catch (e) {
        logger.error(`Famille ${fid} : e-mail aux proches non parti`, e && e.message);
      }
    }
  } catch (e) {
    logger.error(`Famille ${fid} : e-mail aux proches impossible`, e && e.message);
  }
  return partis;
}

// Vient-on d'écrire « votre téléphone ne sonne plus » à ce proche (moins d'un jour) ? Alors pas d'autre e-mail de
// confort le même jour (relances-photos.js).
async function vientDEtrePrevenu(db, fid, uid, maintenant = Date.now()) {
  try {
    const snap = await db.doc(`families/${fid}/members/${uid}/private/sonnerie`).get();
    return snap.exists && maintenant - ms(snap.get('dernierLe')) < JOUR;
  } catch (e) { return false; }
}

module.exports = { ecrire, vientDEtrePrevenu, prevenir, decider, ESPACE_MS, DELAI_MS, MAILS_MAX, MAIL_MOT_DE_PASSE };
