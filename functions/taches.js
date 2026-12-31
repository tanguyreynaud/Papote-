// Tâches planifiées regroupées (Tanguy, 4/11) : Cloud Scheduler facture 0,10 $ par tâche et par mois au-delà de 3.
// Il n'y a donc plus que deux tâches planifiées en ligne :
//
//   alertesTablettes  toutes les 5 minutes (alertes.js, inchangée)
//   tachesHoraires    toutes les heures pile (Paris) : lance les tâches ci-dessous qui tombent à cette heure-là
//
// Chaque tâche garde son heure d'avant (PLANNING) et reste une simple fonction async dans son fichier
// (alertes.alerteMatin, purge.purgeMensuelle, gestion.gestionAutomatique…, index.js relancesPaniers…). Elles tournent
// en même temps, comme quand chacune avait sa propre fonction : une tâche en erreur est journalisée (logger.error) et
// n'empêche jamais les autres.
//
// Rattrapage (24/12) : une tâche du jour, du lundi ou du 1er qui n'a pas réussi à son heure (erreur, arrêt en plein
// milieu, heure sautée) est relancée aux heures suivantes, jusqu'à `jusqua`. Le suivi est dans interne/surveillance,
// champ `taches` (surveillance.js le lit et prévient Papote d'une tâche en erreur deux fois de suite) :
//   faites { tâche: période réussie }, essais { tâche: { jour, n, enCours } }, rates { tâche: { n, le } }.
// Période : le jour (« 2027-03-10 »), ou le mois pour une tâche du 1er (« 2027-03 »). Suivi illisible : chaque tâche
// tourne à son heure, comme avant, sans rattrapage.

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { logger } = require('firebase-functions/v2');
const { defineSecret } = require('firebase-functions/params');

const HEURE = 3600e3;
const TOUTES_LES_HEURES = 'toutes les heures';

// Heure de chaque tâche, à Paris (les anciennes « schedule » entre parenthèses).
//   heure : 0-23 ; lundi : seulement le lundi ; premier : seulement le 1er du mois ; semaine : du lundi au vendredi ;
//   weekend : samedi et dimanche. Une liste : la tâche tourne à chacun de ces moments, sans rattrapage (l'heure compte).
//   jusqua : dernière heure du rattrapage (sans lui, toute la journée) : rien n'est écrit aux gens tard le soir.
//   uneFois : pas de rattrapage après un arrêt en plein milieu, seulement après une erreur (elle ne note pas ce
//   qu'elle a déjà envoyé, elle l'enverrait une 2e fois).
const PLANNING = {
  relancesPaniers: TOUTES_LES_HEURES, //       (every 60 minutes)
  prevenirListeAttente: TOUTES_LES_HEURES, //  (nouvelle, 29/12 : liste-attente.js ; ne fait rien hors 9 h-20 h)
  finDeGrace: TOUTES_LES_HEURES, //            (every 1 hours)
  suivreChezPapote: TOUTES_LES_HEURES, //      (nouvelle, 23/12 : tablettes chez Papote, chez-papote.js)
  gestionCourrier: TOUTES_LES_HEURES, //       (every 60 minutes)
  gestionAutomatique: { heure: 4 }, //         (every day 04:00)
  gestionCopieVentes: { heure: 6, jusqua: 19 }, // (nouvelle, 10/11 : copie des PDF des factures de vente)
  restitutions: { heure: 9, jusqua: 19 }, //   (every day 09:00)
  alerteSauvegarde: { heure: 9 }, //           (nouvelle, 12/11 : sauvegarde du dimanche de plus de 8 jours)
  relancesSepa: { heure: 11, jusqua: 19 }, //  (nouvelle, 10/11 : « passer au prélèvement », index.js)
  rappelsJumelage: { heure: 10, jusqua: 19 }, // (every day 10:00)
  alerteMatin: { heure: 10, jusqua: 19 }, //   (alertes.HORAIRE_PAS_VUE : every day 10:00)
  vusDuMatin: { heure: 8, jusqua: 11 }, //    (nouvelle, 19/12 : « Mamie a vu vos photos » vus la nuit)
  anniversaires: { heure: 9, jusqua: 12, uneFois: true }, // (nouvelle, 16/12 : « C'est l'anniversaire de … aujourd'hui »)
  alerteNonVus: TOUTES_LES_HEURES, //          (nouvelle, 21/11 : 3 envois de suite pas vus ; ne fait rien hors 9 h-20 h)
  // « Une photo pour Mamie ? » (relances-photos.js, 20/11). Chaque famille a SON heure du jour, tirée au hasard parmi
  // 17 h, 18 h, 19 h en semaine et 10 h, 11 h, midi le week-end (Tanguy, 14/12 ; avant : 18 h et 11 h pile).
  relancesPhotos: [17, 18, 19].map((heure) => ({ heure, semaine: true })).concat([10, 11, 12].map((heure) => ({ heure, weekend: true }))),
  bilanSurveillance: TOUTES_LES_HEURES, //     (nouvelle, 04/12 : ce qui casse, un e-mail à Papote par nouveauté, surveillance.js)
  courrielsAReessayer: TOUTES_LES_HEURES, //   (nouvelle, 12/11 : e-mail important non parti, un seul nouvel essai)
  alerteForfait: TOUTES_LES_HEURES, //         (nouvelle, 5/11 : forfait SIM à 80 et 95 %, forfait-alerte.js)
  // Un seul e-mail le lundi (Tanguy, 09/12) : le bilan du chat d'aide (avant à 9 h) est une rubrique du récap.
  gestionRecap: { heure: 8, lundi: true, uneFois: true }, // (every monday 08:00)
  purgeMensuelle: { heure: 4, premier: true }, // (1 of month 04:00)
  gestionCloture: { heure: 5, premier: true }, // (0 5 1 * *)
};

// Heure, jour de la semaine et jour du mois à Paris de l'heure pile la plus proche (Cloud Scheduler part à l'heure
// pile, parfois quelques secondes après : on arrondit pour ne jamais tomber sur l'heure d'avant).
function heureParis(ms) {
  const pile = Math.round(ms / HEURE) * HEURE;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23', weekday: 'short', day: 'numeric', month: '2-digit', year: 'numeric',
  }).formatToParts(new Date(pile)).map((p) => [p.type, p.value]));
  const weekend = parts.weekday === 'Sat' || parts.weekday === 'Sun';
  const mois = `${parts.year}-${parts.month}`;
  return { heure: Number(parts.hour), lundi: parts.weekday === 'Mon', weekend, jour: Number(parts.day), mois, date: `${mois}-${parts.day.padStart(2, '0')}` };
}

// Les tâches à lancer à cet instant.
function aLancer(ms) {
  const h = heureParis(ms);
  const due = (quand) => quand.heure === h.heure && (!quand.lundi || h.lundi) && (!quand.premier || h.jour === 1)
    && (!quand.semaine || !h.weekend) && (!quand.weekend || h.weekend);
  return Object.entries(PLANNING).filter(([, quand]) => quand === TOUTES_LES_HEURES || [].concat(quand).some(due))
    .map(([nom]) => nom);
}

const ESSAIS_PAR_JOUR = 6; // une tâche qui échoue toujours (ou coupe toute la fonction) n'est pas relancée sans fin
const RATTRAPAGES_PAR_HEURE = 3; // après une longue panne : mémoire et durée de la fonction restent comme d'habitude

// Tâche suivie (une seule heure par jour, par lundi ou par mois) : sa période en cours si son heure est passée, ou null.
function periode(quand, h) {
  if (quand === TOUTES_LES_HEURES || Array.isArray(quand) || (quand.lundi && !h.lundi)) return null;
  if (quand.premier) return h.jour > 1 || h.heure >= quand.heure ? h.mois : null;
  return h.heure >= quand.heure ? h.date : null;
}

// Les tâches à rattraper à cet instant (pure). suivi : { faites, essais, rates }.
function aRattraper(suivi, ms) {
  const h = heureParis(ms);
  const dues = aLancer(ms);
  return Object.entries(PLANNING).filter(([nom, quand]) => {
    const p = periode(quand, h);
    const essai = (suivi.essais || {})[nom] || {};
    // Jamais suivie encore (première publication du rattrapage) : rien à rattraper avant son prochain passage.
    if (!p || dues.includes(nom) || (!(suivi.faites || {})[nom] && !essai.jour)) return false;
    if ((suivi.faites || {})[nom] === p || h.heure > (quand.jusqua ?? 23)) return false;
    if (essai.enCours && quand.uneFois && essai.jour === h.date) return false;
    // Essai fini sans échec noté : réussi, même si `faites` a été perdu (28/12 : récap du lundi reçu 3 fois).
    if (essai.jour && essai.jour.startsWith(p) && !essai.enCours && !(suivi.rates || {})[nom]) return false;
    return essai.jour !== h.date || essai.n < ESSAIS_PAR_JOUR;
  }).sort(([, a], [, b]) => (a.jusqua ?? 23) - (b.jusqua ?? 23)).slice(0, RATTRAPAGES_PAR_HEURE).map(([nom]) => nom);
}

// Suivi gardé en mémoire (essais) : même forme que celui de la base (suiviEnBase). noter reçoit des champs à fusionner,
// null pour effacer. Comme Firestore (set avec merge), un champ reçu vide ({}) efface tout ce qu'il contenait.
function suiviEnMemoire() {
  const s = { faites: {}, essais: {}, rates: {} };
  return {
    lire: async () => structuredClone(s),
    noter: async (maj) => {
      for (const [champ, valeurs] of Object.entries(maj)) {
        if (!Object.keys(valeurs).length) s[champ] = {};
        for (const [nom, v] of Object.entries(valeurs)) if (v === null) delete s[champ][nom]; else s[champ][nom] = v;
      }
    },
  };
}
function suiviEnBase(db) {
  const { FieldValue } = require('firebase-admin/firestore');
  const ref = db.doc(require('./surveillance').DOCUMENT);
  return {
    lire: async () => { const s = await ref.get(); return (s.exists && s.get('taches')) || {}; },
    noter: (maj) => ref.set({ taches: Object.fromEntries(Object.entries(maj).map(([champ, valeurs]) => [champ,
      Object.fromEntries(Object.entries(valeurs).map(([nom, v]) => [nom, v === null ? FieldValue.delete() : v]))])) }, { merge: true }),
  };
}

// Lance les tâches dues et à rattraper en même temps ; chacune est isolée : son erreur est journalisée, les autres
// continuent. Le suivi ne fait jamais échouer une tâche.
const suiviDuProcessus = suiviEnMemoire();
async function lancer(taches, ms, memoire = suiviDuProcessus) {
  const h = heureParis(ms);
  const suivi = memoire && await memoire.lire().catch((e) => { logger.warn('Suivi des tâches illisible, pas de rattrapage cette heure-ci', e.message); return null; });
  // Jamais de champ vide : Firestore remplacerait tout le champ par {} (suivi effacé à chaque heure du 26 au 28/12,
  // donc des tâches réussies relancées).
  const pleins = (maj) => Object.fromEntries(Object.entries(maj).filter(([, valeurs]) => Object.keys(valeurs).length));
  const noter = (maj) => (suivi ? memoire.noter(pleins(maj)).catch((e) => logger.warn('Suivi des tâches non noté', e.message)) : null);
  const rattrapees = suivi ? aRattraper(suivi, ms) : [];
  if (rattrapees.length) logger.info(`Tâches relancées, pas réussies à leur heure : ${rattrapees.join(', ')}`);
  const noms = [...aLancer(ms), ...rattrapees];
  const { essais = {} } = suivi || {};
  const rates = { ...((suivi || {}).rates || {}) };
  const coupees = {};
  const debut = {};
  const premieres = {};
  for (const [nom, quand] of Object.entries(PLANNING)) {
    const p = periode(quand, h);
    if (!p) continue;
    // L'essai est noté « en cours » avant de partir. Encore « en cours » au passage suivant : la fonction a été coupée
    // en plein milieu, ça compte comme un échec.
    if (noms.includes(nom) && essais[nom] && essais[nom].enCours) coupees[nom] = rates[nom] = { n: ((rates[nom] || {}).n || 0) + 1, le: ms };
    if (noms.includes(nom)) debut[nom] = { jour: h.date, n: (essais[nom] && essais[nom].jour === h.date ? essais[nom].n : 0) + 1, enCours: true };
    else if (suivi && !(suivi.faites || {})[nom] && !essais[nom]) premieres[nom] = p;
  }
  if (Object.keys(debut).length || Object.keys(premieres).length) await noter({ essais: debut, faites: premieres, rates: coupees });
  const resultats = await Promise.allSettled(noms.map(async (nom) => {
    try {
      if (typeof taches[nom] !== 'function') throw new Error('tâche introuvable');
      const r = await taches[nom]();
      const fini = { ...(debut[nom] ? { faites: { [nom]: periode(PLANNING[nom], h) }, essais: { [nom]: { ...debut[nom], enCours: false } } } : {}), ...(rates[nom] ? { rates: { [nom]: null } } : {}) };
      if (Object.keys(fini).length) await noter(fini);
      return r;
    } catch (e) {
      await noter({ rates: { [nom]: { n: ((rates[nom] || {}).n || 0) + 1, le: ms } }, ...(debut[nom] ? { faites: { [nom]: null }, essais: { [nom]: { ...debut[nom], enCours: false } } } : {}) });
      throw e;
    }
  }));
  const bilan = {};
  resultats.forEach((r, i) => {
    bilan[noms[i]] = r.status === 'fulfilled' ? 'ok' : 'erreur';
    if (r.status === 'rejected') logger.error(`Tâche planifiée ${noms[i]} en erreur`, r.reason);
  });
  return bilan;
}

// Plusieurs travaux dans une même tâche : { nom: résultat de Promise.allSettled }. Chaque erreur est journalisée, puis la tâche est
// dite ratée (une erreur cachée dans le journal n'était vue de personne).
function toutesReussies(resultats) {
  const ratees = Object.entries(resultats).filter(([, r]) => r.status === 'rejected');
  for (const [nom, r] of ratees) logger.error(`Partie « ${nom} » en erreur`, r.reason);
  if (ratees.length) throw new Error(`en erreur : ${ratees.map(([nom, r]) => `${nom} (${r.reason && r.reason.message})`).join(', ')}`);
}

// Toutes les clés dont une des tâches a besoin.
const SECRETS = ['STRIPE_SECRET', 'SENDCLOUD_API', 'MAIL_MOT_DE_PASSE', 'ANTHROPIC_API_KEY', 'FACTURES_MOT_DE_PASSE', 'OVH_SMS'].map((n) => defineSecret(n));

// La fonction planifiée, avec les tâches (nom → fonction async) branchées par index.js.
// Durée : le pire est le 1er du mois à 4 h (gestionAutomatique ≤ 300 s, purgeMensuelle et gestionCourrier ≤ 540 s,
// en parallèle) ; 1800 s (le maximum d'une tâche planifiée v2) laisse de la marge même si elles se suivaient
// (≈ 1400 s). Mémoire : 1 Gio, trois tâches à 512 Mio pouvant tourner ensemble.
function planifier(taches) {
  const f = onSchedule(
    { schedule: '0 * * * *', timeZone: 'Europe/Paris', secrets: SECRETS, timeoutSeconds: 1800, memory: '1GiB' },
    async (event) => {
      const t = event && Date.parse(event.scheduleTime);
      // Battement au départ (surveillance.js) : une tâche longue du 1er du mois ne fait pas croire à un arrêt.
      let suivi = null;
      try {
        const db = require('./base').db();
        suivi = suiviEnBase(db);
        await require('./surveillance').battre(db, 'tachesHoraires', { logger });
      } catch (e) { logger.warn('Battement tachesHoraires non noté', e.message); }
      return lancer(taches, Number.isFinite(t) ? t : Date.now(), suivi);
    });
  f.taches = taches;
  return f;
}

module.exports = { planifier, toutesReussies, PLANNING, _test: { heureParis, aLancer, aRattraper, lancer, suiviEnMemoire, suiviEnBase, ESSAIS_PAR_JOUR, TOUTES_LES_HEURES } };
