// Alerte sur le téléphone des responsables quand la tablette est débranchée ou ne répond plus.
//
//   alertesTablettes  toutes les 5 minutes : une notification par épisode (débranchée depuis
//                     plus de 1 h, ou silencieuse depuis plus de 1 h 40), seulement de 8 h à 20 h (heures.js) :
//                     le soir et la nuit l'épisode n'est pas pris, il part à 8 h s'il dure encore
//   alerteMatin       chaque jour à 10 h (Paris, lancée par taches.js) : « Pas de nouvelles de {nom} depuis N jours » si la
//                     tablette ne l'a ni vue (lastSeen, caméra) ni touchée (lastActive) depuis N × 24 h ; N réglé par
//                     la famille de 1 à 5 jours (families/{fid}.alertePasVueJours, 2 par défaut, appli famille, Réglages).
//                     Le contrôle n'a lieu qu'une fois par jour : l'alerte arrive entre N et N + 1 jours après le
//                     dernier signe de vie.
//                     Délai par défaut 5 jours (Tanguy, 21/11/2026 : sans rien recevoir, Mamie n'a aucune raison de
//                     toucher la tablette ; ce filet ne sert que quand la famille n'envoie rien).
//   alerteNonVus      toutes les heures de 9 h à 20 h (Paris, taches.js) : « {nom} n'a pas vu vos 3 derniers envois »
//                     quand 3 envois ou rappels de suite, sur 2 jours différents, sont restés sans « vu » et que la tablette ne l'a ni vue ni
//                     sentie depuis le premier (Tanguy, 21/11/2026 : l'alerte se fonde sur l'absence de réaction à ce
//                     qu'on lui envoie, pas sur l'absence de toucher).
//
// L'épisode est noté sur la fiche de la tablette (alerteType, alerteLe) et remis à zéro quand
// tout revient, pour ne pas prévenir toutes les 5 minutes. La décision est dans etatAlerte,
// sans dépendance (alertes.test.js).

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { deOuD } = require('./mail');
const { logger } = require('firebase-functions/v2');
const { estActif } = require('./abonnement');
const { db: base } = require('./base');
const { envoyer } = require('./push');
const { responsablesActifs } = require('./responsables');
const { FieldValue } = require('firebase-admin').firestore;
const journal = require('./journal-alertes');
const { veilleSure } = require('./veille');

// « Pas vue » et « envois non vus » partent par e-mail aux responsables quand la notification n'a atteint aucun
// téléphone (remplaçable dans les essais).
let ecrireAuxProches = (...a) => require('./sonnerie-perdue').ecrire(...a);
const courriel = (db, fid, uids, { titre, texte }) => ecrireAuxProches(db, fid, uids, (f) => require('./mail').alerteProche({ titre, texte, prenom: f && f.get('name') }));
exports._courriels = (f) => { ecrireAuxProches = f; };

// 1 h (Tanguy, 09/12 ; avant 10 min) : elle peut juste déplacer la tablette. Jamais plus tôt, même batterie basse.
const DEBRANCHEE_MS = 60 * 60_000;
// La tablette se signale toutes les 45 min le jour (android/Sync.java ; 30 min du 28/10 au 07/12).
// 1 h 40 (07/12, Tanguy : tour de jour 30 → 45 min pour le forfait SIM ; avant 1 h 10) : un tour manqué ne déclenche rien.
const SILENCE_MS = 100 * 60_000;
// Pendant les heures de veille de la famille (families/{fid}.veille, 23 h-5 h par défaut, veille.js), la tablette ne
// donne signe de vie que toutes les 2 h pour ménager la carte SIM (android/Sync.java ; 1 h avant le 21/11, Tanguy) :
// un tour manqué plus une marge, on tolère 3 h de silence avant d'alerter.
const SILENCE_NUIT_MS = 3 * 3600_000;
// Au réveil, le premier tour du matin arrive juste après la fin de la veille : la tolérance de nuit court
// encore 30 min, sinon un signe de vie de 5 h (avant un réveil à 6 h 30) déclencherait l'alerte à 6 h 30.
const GRACE_MATIN_MS = 30 * 60_000;

function enMillis(v) {
  if (!v) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (v instanceof Date) return v.getTime();
  return typeof v === 'number' ? v : null;
}

// Heure à Paris (0-23) d'un instant.
// Minutes écoulées depuis minuit, à Paris.
function minutesParis(ms) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(ms)).split(':').map(Number);
  return h * 60 + m;
}

// Réglage de la famille : { active, de, deMin, a, aMin } (veille.js). Absent : de 23 h à 5 h. Une valeur
// hors bornes en base (coucher 19 h-minuit, réveil 5 h-10 h) est ramenée dans les bornes (veilleSure).

// Vrai pendant les heures de veille de la famille (toujours active depuis le 15/12 : veilleSure rend active: true).
// Même règle que Veille.inRange sur la tablette : [de, a[, en passant minuit ; de == a : jamais.
function enVeille(veille, maintenant) {
  const v = veilleSure(veille);
  if (!v.active) return false;
  const de = v.de * 60 + v.deMin;
  const a = v.a * 60 + v.aMin;
  const t = minutesParis(maintenant);
  if (de < a) return t >= de && t < a;
  if (de > a) return t >= de || t < a;
  return false;
}

// Silence toléré avant « ne répond plus » : 3 h pendant la veille et 30 min après, 1 h 40 sinon (aussi pour fiche-chat.js
// et l'appli : web/js/silence.js).
function silenceTolere(veille, maintenant) {
  return enVeille(veille, maintenant) || enVeille(veille, maintenant - GRACE_MATIN_MS) ? SILENCE_NUIT_MS : SILENCE_MS;
}

// Fiche de la tablette -> 'silence' | 'debranchee' | null. Une tablette qui ne répond plus
// n'envoie plus l'état de sa batterie : le silence passe avant. veille : réglage de la famille.
function etatAlerte(tablette, maintenant, veille) {
  const vue = enMillis(tablette.lastOnline);
  if (vue && maintenant - vue > silenceTolere(veille, maintenant)) return 'silence';
  const batterie = tablette.battery || {};
  const debranchee = enMillis(batterie.unpluggedAt);
  if (batterie.charging === false && debranchee && maintenant - debranchee > DEBRANCHEE_MS) return 'debranchee';
  return null;
}

// coupee : jour où internet revient, quand le forfait « internet coupé » est sans doute épuisé (forfait-alerte.js) :
// pas de « ne répond plus » inquiétant, la vraie raison et le geste utile.
// parSim : la tablette passe par sa carte SIM (pas de Wi-Fi réglé) : on ne parle pas de Wi-Fi.
function message(type, nom, coupee, parSim) {
  if (type === 'silence' && coupee) {
    const fin = require('./forfait-alerte').jourTexte(coupee);
    return { titre: `La tablette ${deOuD(nom)}${nom} n'a sans doute plus internet`, texte: `Son forfait du mois est épuisé, internet revient le ${fin}. Elle reviendra toute seule ce jour-là.` };
  }
  return type === 'silence'
    ? { titre: `La tablette ${deOuD(nom)}${nom} ne répond plus`, texte: parSim ? 'Est-elle bien branchée sur son chargeur ?' : 'Est-elle branchée et connectée au Wi-Fi ?' }
    : { titre: `La tablette ${deOuD(nom)}${nom} est débranchée`, texte: 'Pensez à rebrancher son chargeur.' };
}

// Familles en pause hospitalisation (commandes/{id}.pause, pauseHospitalisation) : aucune alerte de tablette
// pendant la pause (C4, Tanguy 2026-10-27) : la tablette est souvent éteinte à la maison.
// Deux autres moments où plus rien ne doit partir alors que l'abonnement est encore « actif » jusqu'à la fin du mois
// (passe « états de transition », 09/12) :
//   - arrêt après un décès (commandes/{id}.motif « deces ») : jamais « n'a pas été vue depuis 5 jours, un petit
//     appel ? », « Une photo pour… ? » ni « pensez à rebrancher son chargeur » à une famille en deuil ;
//   - « Je renvoie la tablette » avant la date d'arrêt (restitution « attendue ») : la tablette est dans un carton,
//     pas en panne.
// Abonnement repris (reprise, restitution « annulee ») : tout repart.
async function famillesEnPause(db, maintenant) {
  const commandes = db.collection('commandes');
  const [pauses, deuils, retours] = await Promise.all([
    commandes.where('pause.jusqua', '>', new Date(maintenant)).get(),
    commandes.where('motif', '==', 'deces').get(),
    commandes.where('restitution.statut', '==', 'attendue').get(),
  ]);
  // Famille de démonstration des magasins (compte-demo.js) : sa tablette n'existe que quand l'appli est ouverte.
  const fids = new Set([require('./compte-demo').FID, ...pauses.docs.map((d) => d.get('fid')).filter(Boolean)]);
  for (const d of [...deuils.docs, ...retours.docs]) if (finEnCours(d.data())) fids.add(d.get('fid'));
  return fids;
}

// Commande dont la famille ne doit plus recevoir d'alerte de tablette ni de relance. Sans dépendance (alertes.test.js).
function finEnCours(c) {
  if (!c || !c.fid || c.reprise) return false;
  const retour = c.restitution && c.restitution.statut;
  if (retour === 'annulee') return false;
  return c.motif === 'deces' || retour === 'attendue';
}

// Tablettes en panne que la famille nous renvoie (stock « en-retour », encore dans la famille tant que Papote ne l'a
// pas reçue) : elles voyagent, pas de « ne répond plus ». → comptes (affichage et appels) de ces tablettes.
async function tablettesEnRetour(db) {
  const fiches = await db.collection('stock').where('etat', '==', 'en-retour').get();
  const uids = new Set();
  for (const d of fiches.docs) for (const uid of [d.get('tabletUid'), d.get('callsUid')]) if (uid) uids.add(uid);
  return uids;
}

// Tablettes à regarder à ce tour : seulement celles qui peuvent avoir une alerte à donner ou à retirer, par trois
// requêtes sur toutes les familles à la fois (index COLLECTION_GROUP de firestore.indexes.json) :
//   muettes depuis plus de SILENCE_MS (le seuil le plus court : la veille ne fait que l'allonger),
//   débranchées (battery.charging == false), ou en alerte (alerteType posé, à remettre à zéro si tout est revenu).
// Avant : la liste des familles puis une requête par famille, soit ~3 lectures par famille toutes les 5 minutes
// (~90 000 lectures par jour à 100 familles, ~900 000 à 1 000). Maintenant : ~1 lecture par tablette à problème.
async function tablettesARegarder(db, maintenant) {
  const membres = db.collectionGroup('members').where('role', '==', 'tablette');
  const [muettes, debranchees, enAlerte] = await Promise.all([
    membres.where('lastOnline', '<', new Date(maintenant - SILENCE_MS)).get(),
    membres.where('battery.charging', '==', false).get(),
    membres.where('alerteType', 'in', ['silence', 'debranchee']).get(),
  ]);
  const parChemin = new Map();
  for (const d of [...muettes.docs, ...debranchees.docs, ...enAlerte.docs]) parChemin.set(d.ref.path, d);
  const parFamille = new Map();
  for (const d of parChemin.values()) {
    const fid = d.ref.parent.parent.id;
    if (!parFamille.has(fid)) parFamille.set(fid, []);
    parFamille.get(fid).push(d);
  }
  return parFamille;
}

// Tablettes sans doute muettes à cause d'une panne de Papote (panne-tablettes.js) : ensemble de leurs chemins. Lu
// seulement quand une alerte « ne répond plus » va partir ou est retenue : rien de plus à lire quand tout va bien.
async function tablettesEnPanne(db, maintenant, enPause, enRetour) {
  const { tombeesEnsemble, FAMILLES_MIN, TOUR_MANQUE_MS } = require('./panne-tablettes');
  const membres = db.collectionGroup('members').where('role', '==', 'tablette');
  const limite = new Date(maintenant - TOUR_MANQUE_MS);
  const presentes = membres.where('lastOnline', '>=', limite);
  const manquantes = await membres.where('lastOnline', '<', limite).get();
  // Déjà signalées avant (muettes depuis longtemps) : elles ne disent rien de ce qui arrive maintenant.
  const docs = manquantes.docs.filter((d) => !(d.get('alerteType') === 'silence' && !d.get('alerteRetenue')) && !enRetour.has(d.id));
  const fidDe = (d) => d.ref.parent.parent.id;
  if (new Set(docs.map(fidDe)).size < FAMILLES_MIN) return new Set();
  const familles = new Map();
  // Tablettes chez une famille cliente active : ni en pause, ni en retour, ni chez Papote.
  const chezUnClient = async (liste) => {
    const fids = [...new Set(liste.map(fidDe))].filter((fid) => !familles.has(fid));
    if (fids.length) {
      for (const f of await db.getAll(...fids.map((fid) => db.doc(`families/${fid}`)), { fieldMask: ['abonnement', 'veille', 'chezPapote'] })) if (f.exists) familles.set(f.id, f.data());
    }
    return liste.filter((d) => {
      const f = familles.get(fidDe(d));
      return f && estActif(f.abonnement) && !enPause.has(fidDe(d)) && !enRetour.has(d.id) && require('./chez-papote').chezLaFamille(f, [d]).length > 0;
    });
  };
  const muettes = (await chezUnClient(docs)).filter((d) => {
    // Encore au rythme de la nuit (un signe toutes les 2 h) : pas en retard.
    const { veille } = familles.get(fidDe(d));
    return silenceTolere(veille, maintenant) === SILENCE_MS || etatAlerte(d.data(), maintenant, veille) === 'silence';
  }).map((d) => ({ cle: d.ref.path, fid: fidDe(d), vue: enMillis(d.get('lastOnline')) }));
  const touchees = new Set(muettes.map((m) => m.fid)).size;
  if (touchees < FAMILLES_MIN) return new Set();
  // Très loin du plus petit seuil (10 %) : inutile de lire tout le parc.
  if (touchees < 0.05 * (await presentes.count().get()).data().count) return new Set();
  return tombeesEnsemble(muettes, (await chezUnClient((await presentes.get()).docs)).map(fidDe));
}
const retenueDe = (t) => (t.alerteRetenue
  ? { le: enMillis(t.alerteRetenue.le) || 0, vueLe: enMillis(t.alerteRetenue.vueLe) || 0, dite: !!t.alerteRetenue.dite, diteLe: enMillis(t.alerteRetenue.diteLe) } : null);

// secrets : le mot de passe des e-mails, pour la relance des demandes restées en attente (demande-relance.js).
exports.alertesTablettes = onSchedule({ schedule: 'every 5 minutes', timeZone: 'Europe/Paris', secrets: [require('./sonnerie-perdue').MAIL_MOT_DE_PASSE] }, async () => {
  const db = base();
  const maintenant = Date.now();
  // Demande pour rejoindre une famille sans réponse 10 minutes après la notification : e-mail aux responsables.
  await require('./demande-relance').relancer(db, { maintenant })
    .catch((e) => logger.error('Relance des demandes en attente en erreur', e && e.message));
  // « Mamie a vu » regroupés : les fenêtres de 2 heures terminées partent en une notification (vu-mamie.js, 23/12).
  await require('./vu-mamie').vusGroupes({ db, maintenant })
    .catch((e) => logger.error('Envois vus regroupés en erreur', e && e.message));
  // Battement : le bilan de chaque heure et la page santé voient si cette surveillance s'arrête (surveillance.js).
  await require('./surveillance').battre(db, 'alertesTablettes', { maintenant, logger });
  // Les fonctions que quelqu'un attend (appels, SOS, connexion, site) ne s'endorment pas (garde-au-chaud.js, 27/12).
  // En même temps, une question à chaque service extérieur : Papote est prévenu au début et à la fin d'une panne (29/12).
  await Promise.all([require('./garde-au-chaud').garder({ maintenant }), require('./services-externes').essayer(db, { maintenant })]);
  const [enPause, parFamille, enRetour] = await Promise.all([
    famillesEnPause(db, maintenant).catch((e) => { logger.warn('Pauses illisibles', e.message); return new Set(); }),
    tablettesARegarder(db, maintenant),
    tablettesEnRetour(db).catch((e) => { logger.warn('Tablettes en retour illisibles', e.message); return new Set(); }),
  ]);
  if (!parFamille.size) return;
  // Seulement les familles concernées, et seulement les champs utiles.
  const fids = [...parFamille.keys()];
  const familles = await db.getAll(...fids.map((fid) => db.doc(`families/${fid}`)),
    { fieldMask: ['abonnement', 'name', 'createdBy', 'admins', 'veille', 'forfaitSim', 'chezPapote'] });
  // Une seule lecture par tour, et seulement si une alerte « ne répond plus » est en jeu. Illisible : comme avant.
  let enPanne = null;
  const pannes = () => (enPanne = enPanne || tablettesEnPanne(db, maintenant, enPause, enRetour)
    .catch((e) => { logger.warn('Panne de plusieurs tablettes non vérifiée', e.message); return new Set(); }));
  await Promise.all(familles.map(async (fam) => {
    if (!fam.exists) return;
    const famille = fam.data();
    // Abonnement suspendu : la tablette est en pause, pas d'alerte. Hospitalisation : pas d'alerte non plus.
    if (!estActif(famille.abonnement) || enPause.has(fam.id)) return;
    // Tablette chez Papote (préparation, réparation) : éteinte ou débranchée, c'est normal.
    for (const t of require('./chez-papote').chezLaFamille(famille, parFamille.get(fam.id))) {
      if (enRetour.has(t.id)) continue; // en panne, dans le carton du retour
      const tablette = t.data();
      const type = etatAlerte(tablette, maintenant, famille.veille);
      try {
        if (!type) {
          if (tablette.alerteType) await t.ref.update({ alerteType: null, alerteLe: null, ...(tablette.alerteRetenue ? { alerteRetenue: null } : {}), ...finCoupure(tablette, maintenant) });
          continue;
        }
        if (tablette.alerteType === type && !(type === 'silence' && tablette.alerteRetenue)) continue; // déjà prévenu pour cet épisode
        // Le soir et la nuit, l'épisode n'est pas pris : il partira à 8 h s'il dure encore (heures.js).
        if (!require('./heures').deJour(maintenant)) continue;
        const nom = require('./nom-famille').nomOuProche(famille);
        // Muette en même temps que beaucoup d'autres : sans doute une panne de Papote, l'alerte est retenue.
        const suite = type === 'silence' ? require('./panne-tablettes').decider({ enPanne: (await pannes()).has(t.ref.path), retenue: retenueDe(tablette), maintenant })
          : { action: 'alerter', retenue: null };
        const retenue = suite.retenue && { le: new Date(suite.retenue.le), vueLe: new Date(suite.retenue.vueLe), dite: suite.retenue.dite, diteLe: suite.retenue.diteLe ? new Date(suite.retenue.diteLe) : null };
        if (suite.action !== 'alerter') {
          const premiere = tablette.alerteType !== 'silence';
          await t.ref.update({ alerteRetenue: retenue, ...(premiere ? { alerteType: 'silence', alerteLe: new Date(maintenant), muetteDepuis: tablette.lastOnline || null } : {}) });
          if (premiere) logger.warn(`Famille ${fam.id}, tablette ${t.id} : muette avec beaucoup d'autres, alerte retenue`);
          if (suite.action === 'panne') {
            try {
              await envoyer(db, fam.id, await responsablesActifs(db, fam.id, famille, { logger }), { type: 'alerte', fid: fam.id, ...require('./panne-tablettes').messagePanne(nom) }, 6 * 3600);
            } catch (e) {
              await t.ref.update({ 'alerteRetenue.dite': false, 'alerteRetenue.diteLe': null }); // rien n'est parti : le tour suivant réessaie
              throw e;
            }
          }
          continue;
        }
        // Deux tours en même temps (tour en retard, nouvel essai) : un seul prend l'épisode et prévient.
        const pris = await db.runTransaction(async (tx) => {
          const actuelle = await tx.get(t.ref);
          if (actuelle.get('alerteType') === type && !actuelle.get('alerteRetenue')) return false;
          tx.update(t.ref, { alerteType: type, alerteLe: new Date(maintenant), ...(tablette.alerteRetenue ? { alerteRetenue: null } : {}),
            // Débranchée puis muette, ou l'inverse : la coupure déjà terminée est gardée (coupureDe).
            ...(type === 'silence' ? { muetteDepuis: (tablette.alerteRetenue && tablette.muetteDepuis) || tablette.lastOnline || null } : finCoupure(tablette, maintenant)) });
          return true;
        });
        if (!pris) continue;
        const responsables = await responsablesActifs(db, fam.id, famille, { logger });
        const { titre, texte } = message(type, nom, type === 'silence' && require('./forfait-alerte').coupeeParForfait(tablette, famille.forfaitSim, maintenant),
          !!tablette.sim && !(tablette.wifi && tablette.wifi.ssid));
        let n;
        try {
          n = await envoyer(db, fam.id, responsables, { type: 'alerte', fid: fam.id, titre, texte }, 6 * 3600);
        } catch (e) {
          // Rien n'est parti : l'épisode est rendu, le tour suivant réessaie.
          await t.ref.update({ alerteType: tablette.alerteType || null, alerteLe: tablette.alerteLe || null, ...(tablette.alerteRetenue ? { alerteRetenue: tablette.alerteRetenue } : {}) });
          throw e;
        }
        await journal.noter(db, { genre: type === 'silence' ? 'silence' : 'debranchee', fid: fam.id, tablette: t.id, telephones: n });
        logger.info(`Famille ${fam.id}, tablette ${t.id} : alerte ${type}, ${n} téléphone(s)`);
      } catch (e) {
        logger.error(`Famille ${fam.id}, tablette ${t.id} : alerte non envoyée`, e.message);
      }
    }
  }));
});

// Numéro de la tablette jamais écrit sur sa fiche (ni numéro, ni « aucun » = null).
function numeroInconnu(tablette) {
  return tablette.telephone === undefined;
}

// Jour « AAAA-MM-JJ » à Paris pour un instant donné.
function jourParis(ms) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(ms));
}

// Dernier signe de vie de la personne sur cette tablette (caméra ou toucher), en ms ; sinon null.
function derniereVue(tablette) {
  const vues = [tablette.lastSeen, tablette.lastActive].map(enMillis).filter(Boolean);
  return vues.length ? Math.max(...vues) : null;
}

// « Pas vue depuis deux jours » (Tanguy, 2026-10-28 : une journée sans toucher la tablette, c'est normal ;
// un week-end chez les enfants aussi ; au-delà de 48 h, un coup de fil vaut le coup). Jamais vue : on compte
// depuis l'arrivée de la tablette dans la famille (joinedAt), sinon rien.
// Délai réglable par la famille de 1 à 5 jours (Tanguy, 18/11/2026) : families/{fid}.alertePasVueJours, écrit par
// l'appli famille (Réglages) et vérifié par firestore.rules. PAS_VUE_MS reste le délai par défaut (5 jours depuis le
// 21/11/2026 : quand la famille envoie, c'est alerteNonVus qui prévient, bien plus tôt).
const PAS_VUE_MS = 120 * 60 * 60 * 1000;
const JOURS_PAS_VUE_DEFAUT = 5;
const JOURS_PAS_VUE_MIN = 1;
const JOURS_PAS_VUE_MAX = 5;
const JOUR_MS = 24 * 60 * 60 * 1000;

// Réglage de la famille -> nombre de jours sûr (entier de 1 à 5). Absent ou illisible : 5 (2 avant le 21/11/2026) ; hors bornes : ramené
// dans les bornes ; décimal : arrondi.
function joursPasVue(valeur) {
  if (typeof valeur !== 'number' || !Number.isFinite(valeur)) return JOURS_PAS_VUE_DEFAUT;
  return Math.min(JOURS_PAS_VUE_MAX, Math.max(JOURS_PAS_VUE_MIN, Math.round(valeur)));
}

// « 1 jour », « 3 jours ».
function joursTexte(jours) {
  return jours === 1 ? '1 jour' : `${jours} jours`;
}

// Texte de l'alerte pour un délai donné (en jours, déjà sûr). Sans accord : le proche peut être un Papi (09/12).
function messagePasVue(nom, jours) {
  return {
    titre: `Pas de nouvelles ${require('./mail').deOuD(nom)}${nom} depuis ${joursTexte(jours)}`,
    texte: `La tablette n'a vu ni senti personne depuis plus de ${jours * 24} heures. Un petit appel pour prendre des nouvelles ?`,
  };
}

function pasVueDepuisLongtemps(tablette, maintenant, jours) {
  const vue = derniereVue(tablette) || enMillis(tablette.joinedAt);
  const delai = jours === undefined ? PAS_VUE_MS : joursPasVue(jours) * JOUR_MS;
  return Boolean(vue) && maintenant - vue > delai;
}

// Coupure terminée : du dernier signe avant l'alerte « ne répond plus » (muetteDepuis) au retour de la tablette.
// Pendant ce temps, éteinte ou sans internet, elle n'a rien montré ni rien vu : cela ne prouve rien sur Mamie
// (Tanguy, 25/12 : pas de message grave sans en être sûr).
const finCoupure = (tablette, maintenant) => (tablette.alerteType === 'silence'
  ? { coupure: { de: tablette.muetteDepuis || tablette.alerteLe || null, a: new Date(maintenant) }, muetteDepuis: null } : {});
const retourDeCoupure = (t) => enMillis(t.coupure && t.coupure.a) || 0;
const pendantCoupure = (t, quand) => quand >= (enMillis(t.coupure && t.coupure.de) || Infinity) && quand <= retourDeCoupure(t);
// Tout juste revenue : on lui laisse le temps de revoir Mamie avant de s'inquiéter (l'alerte passe à 10 h chaque jour).
const REVOIR_APRES_COUPURE_MS = 20 * 3600 * 1000;

// Due si aucune tablette ne l'a vue ni sentie depuis le délai de la famille (jours), et qu'au moins une tablette répond :
// une tablette hors ligne (box ou prise coupée) a déjà valu l'alerte « ne répond plus » aux responsables,
// inutile d'inquiéter en plus (D2, Tanguy 2026-10-27).
function alertePasVueDue(tablettes, maintenant, jours) {
  if (!tablettes.length) return false;
  if (tablettes.some((t) => !pasVueDepuisLongtemps(t, maintenant, jours))) return false;
  if (tablettes.some((t) => maintenant - retourDeCoupure(t) < REVOIR_APRES_COUPURE_MS)) return false;
  // Le compte d'appels de la tablette ne donne jamais de nouvelles : seules celles qui en ont donné comptent.
  return tablettes.some((t) => enMillis(t.lastOnline) && etatAlerte(t, maintenant) !== 'silence');
}

// Chaque jour à 10 h (Tanguy, 29/10 : une heure où l'on peut appeler, jamais la nuit) : une seule alerte par
// épisode (tant qu'elle n'est pas revue, pas de rappel le lendemain), aux responsables de la famille.
const HORAIRE_PAS_VUE = 'every day 10:00';
// Lancée par taches.js (tachesHoraires) à l'heure de HORAIRE_PAS_VUE.
exports.alerteMatin = async () => {
  const db = base();
  const maintenant = Date.now();
  const enPause = await famillesEnPause(db, maintenant).catch((e) => { logger.warn('Pauses illisibles', e.message); return new Set(); });
  const familles = await db.collection('families').get();
  for (const fam of familles.docs) {
    // Une famille illisible (panne passagère de la base) ne prive pas les suivantes de leur alerte du matin.
    await matinPour(db, fam, maintenant, enPause)
      .catch((e) => logger.error(`Famille ${fam.id} : tour du matin non fait`, e && e.message));
  }
  // Forfait de chaque carte SIM recopié sur sa famille (fiches d'avant le 08/12 passées au forfait mensuel).
  await require('./gestion').remettreForfaitsFamilles()
    .catch((e) => logger.warn('Forfaits des familles non recopiés', e && e.message));
};

async function matinPour(db, fam, maintenant, enPause) {
  { // bloc gardé tel quel : le texte d'avant n'est pas décalé
    const famille = fam.data();
    const membres = await fam.ref.collection('members').get();
    // Numéro de la tablette jamais écrit dans la famille (carte SIM reliée avant le 29/10/2026) : retrouvé ici, une
    // fois par jour (avant : toutes les 5 minutes dans alertesTablettes), abonnement actif ou non.
    for (const t of membres.docs) {
      if (t.get('role') !== 'tablette' || !numeroInconnu(t.data())) continue;
      await require('./gestion').completerNumeroTablette(fam.id, t.id)
        .catch((e) => logger.warn(`Famille ${fam.id}, tablette ${t.id} : numéro non retrouvé`, e.message));
    }
    if (!estActif(famille.abonnement) || enPause.has(fam.id)) return;
    const docsTablettes = require('./chez-papote').chezLaFamille(famille, membres.docs.filter((m) => m.get('role') === 'tablette'));
    const idsTablettes = docsTablettes.map((t) => t.id);
    const tablettes = docsTablettes.map((t) => t.data());
    const jours = joursPasVue(famille.alertePasVueJours);
    if (!alertePasVueDue(tablettes, maintenant, jours)) return;
    // Épisode = dernier signe de vie connu : déjà prévenu pour celui-ci, on attend qu'elle soit revue.
    const depuis = Math.max(0, ...tablettes.map((t) => derniereVue(t) || 0));
    if (famille.alertePasVue && enMillis(famille.alertePasVue.depuis) === depuis) return;
    const responsables = await responsablesActifs(db, fam.id, famille, { logger });
    const nom = require('./nom-famille').nomOuProche(famille);
    try {
      const n = await envoyer(db, fam.id, responsables, { type: 'alerte', groupe: 'alerte-nouvelles', fid: fam.id, ...messagePasVue(nom, jours) }, 6 * 3600, { secoursParMail: true });
      // Aucun téléphone atteint : l'alerte part par e-mail (Tanguy, 03/12), une fois par épisode comme la notification.
      if (n === 0) await courriel(db, fam.id, responsables, messagePasVue(nom, jours));
      await fam.ref.update({ alertePasVue: { le: new Date(maintenant), depuis: new Date(depuis) }, alerteMatinLe: FieldValue.delete() });
      await journal.noter(db, { genre: 'pas-vue', fid: fam.id, tablette: idsTablettes.length === 1 ? idsTablettes[0] : null, telephones: n });
      logger.info(`Famille ${fam.id} : pas vue depuis ${joursTexte(jours)}, ${n} téléphone(s)`);
    } catch (e) {
      logger.error(`Famille ${fam.id} : alerte « pas vue » non envoyée`, e.message);
    }
  }
}

// ---------- « N'a pas vu vos 3 derniers envois » (Tanguy, 21/11/2026) ----------
// Un envoi (photo, vidéo, message, vocal) ou un rappel « sans réponse » : pas de « vu » (visage ou OK) alors qu'il
// aurait dû être vu. Trois de suite, sur 2 jours différents au moins, sans aucun signe de vie de la personne depuis le premier : on prévient les
// responsables, une fois par épisode. Tout signe de vie (toucher, visage, envoi lu, rappel vu ou fait) remet à zéro.
// Le serveur le déduit seul : rien à changer sur la tablette.
const NON_VUS_SEUIL = 3;
const NON_VUS_JOURS = 2; // les envois sans réponse doivent tomber sur au moins 2 jours différents
// Envoi : laissé à la tablette le temps de l'afficher (durée réglable 1 à 5 min) et de le noter « vu ».
const NON_VU_ENVOI_MS = 15 * 60_000;
// Rappel : affiché 1 h au plus à partir de son heure (tablette.js REMINDER_WINDOW_MIN), plus une marge.
const NON_VU_RAPPEL_MS = 75 * 60_000;
// On ne remonte pas plus loin (le filet « pas vue depuis N jours » prend le relais au-delà).
const NON_VUS_FENETRE_MS = 6 * JOUR_MS;
const HEURES_NON_VUS = { de: 9, a: 20 }; // jamais de notification inquiétante la nuit ni trop tôt

// « AAAA-MM-JJ HH:MM » (heure de la tablette, Paris) -> ms ; sinon null.
function heureTabletteEnMillis(texte) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?/.exec(texte || '');
  if (!m) return null;
  const [an, mois, jour, h, min] = [m[1], m[2], m[3], m[4] || '00', m[5] || '00'].map(Number);
  // Décalage de Paris à cette date : on part de l'heure lue comme UTC et on corrige.
  const commeUtc = Date.UTC(an, mois - 1, jour, h, min);
  const decalage = minutesParis(commeUtc) - (h * 60 + min);
  const corr = ((decalage % 1440) + 2160) % 1440 - 720; // ramené entre -12 h et +12 h
  return commeUtc - corr * 60_000;
}

// Jour « AAAA-MM-JJ » et jour de la semaine (0 = dimanche) à Paris.
function jourEtSemaineParis(ms) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
    .formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const semaine = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { jour: `${parts.year}-${parts.month}-${parts.day}`, semaine };
}

// Même règle que happensOn sur la tablette (tablette.js).
function rappelCeJour(r, jour, semaine) {
  if (r.finLe && jour > r.finLe) return false;
  // « Seulement la prochaine fois » (pauseUneFois, 19/12) : seul ce jour-là est sauté ; une sonnerie passée plus tôt
  // dans la journée compte encore pour « pas vu » (relecture Fable).
  if (r.enPauseJusquau && (r.pauseUneFois === true ? jour === r.enPauseJusquau : jour <= r.enPauseJusquau)) return false;
  if (r.repeat === 'daily') return true;
  if (r.repeat === 'weekly') return Array.isArray(r.days) && r.days.includes(semaine);
  return r.date === jour;
}

// Heures (ms) des rappels à afficher entre debut et fin, avec leur « vu » éventuel. vuLe : heure du dernier
// « vu » ou « fait » (lastSeen, lastAck) : une heure de rappel à laquelle il correspond (même jour, à partir de
// l'heure) est vue.
function occurrencesRappel(r, debut, fin) {
  if (!/^\d{2}:\d{2}$/.test(r.time || '')) return [];
  const sortie = [];
  const vus = [r.lastSeen, r.lastAck].filter((v) => typeof v === 'string');
  const cree = enMillis(r.createdAt) || 0;
  for (let t = debut - JOUR_MS; t <= fin + JOUR_MS; t += JOUR_MS) {
    const { jour, semaine } = jourEtSemaineParis(t);
    if (!rappelCeJour(r, jour, semaine)) continue;
    const quand = heureTabletteEnMillis(`${jour} ${r.time}`);
    if (quand === null || quand < debut || quand > fin || quand < cree) continue;
    if (sortie.some((o) => o.quand === quand)) continue;
    const vu = vus.some((v) => v.startsWith(jour) && heureTabletteEnMillis(v) >= quand);
    sortie.push({ quand, vu });
  }
  return sortie;
}

// Décision, sans base de données (alertes.test.js).
//   tablettes : fiches des tablettes de la famille ; envois : { createdAt, seenAt, type, authorUid } ;
//   rappels : documents de l'agenda ; veille : réglage de la famille.
// Renvoie { due, depuis, nombre } : depuis = dernier signe de vie (ms), nombre = envois et rappels sans réponse
// depuis.
function nonVus({ tablettes, envois = [], rappels = [], veille, maintenant }) {
  const rien = { due: false, depuis: null, nombre: 0 };
  if (!tablettes.length) return rien;
  // La tablette doit répondre : hors ligne, elle n'a rien reçu (l'alerte « ne répond plus » s'en charge).
  if (!tablettes.some((t) => enMillis(t.lastOnline) && etatAlerte(t, maintenant, veille) !== 'silence')) return rien;
  const uidsTablettes = new Set(tablettes.map((t) => t.uid).filter(Boolean));
  let signe = Math.max(0, ...tablettes.map((t) => derniereVue(t) || enMillis(t.joinedAt) || 0));
  if (!signe) return rien;
  const debut = Math.max(maintenant - NON_VUS_FENETRE_MS, 0);
  // Un envoi lu ou un rappel vu est aussi un signe de vie.
  const aMontrer = envois.filter((e) => e.type !== 'reply' && !uidsTablettes.has(e.authorUid));
  for (const e of aMontrer) signe = Math.max(signe, enMillis(e.seenAt) || 0);
  // Forfait SIM à 95 % sur la carte SIM : la tablette ne télécharge plus les vidéos (Forfait.java). Une vidéo pas vue
  // n'est alors pas un signe d'absence de Mamie : elle ne compte pas (Tanguy, 07/12). La tablette dit depuis quand
  // (sim.videosRetenuesDepuis) ; une tablette pas encore à jour : forfait à 95 % sans Wi-Fi.
  const retenuePar = (t, quand) => {
    const sim = t.sim || {};
    if ('videosRetenuesDepuis' in sim) return !!sim.videosRetenuesDepuis && quand >= enMillis(sim.videosRetenuesDepuis);
    return sim.niveau >= 4 && !(t.wifi && t.wifi.ssid);
  };
  const videoRetenue = (e) => e.type === 'video' && tablettes.every((t) => retenuePar(t, enMillis(e.createdAt)));
  const occ = rappels.flatMap((r) => occurrencesRappel(r, debut, maintenant));
  for (const r of rappels) {
    for (const v of [r.lastSeen, r.lastAck]) {
      const ms = typeof v === 'string' ? heureTabletteEnMillis(v) : null;
      if (ms && ms <= maintenant) signe = Math.max(signe, ms);
    }
  }
  const depuis = Math.max(signe, debut);
  // Envoyé pendant une coupure de toutes les tablettes : arrivé seulement au retour de la première, Mamie a
  // le temps de le voir (REVOIR_APRES_COUPURE_MS).
  // Un rappel de ce moment-là n'a peut-être jamais été affiché : il ne compte pas.
  const coupee = (quand) => tablettes.every((t) => pendantCoupure(t, quand));
  const attente = (quand) => (coupee(quand)
    ? maintenant - Math.min(...tablettes.map(retourDeCoupure)) > REVOIR_APRES_COUPURE_MS
    : maintenant - quand > NON_VU_ENVOI_MS);
  // Pendant la veille, rien n'est montré : ce qui arrive la nuit ne compte pas.
  const envoisSansReponse = aMontrer.filter((e) => !videoRetenue(e))
    .map((e) => ({ quand: enMillis(e.createdAt), vu: enMillis(e.seenAt) }))
    .filter((e) => e.quand && e.quand > depuis && attente(e.quand) && !e.vu && !enVeille(veille, e.quand))
    .map((e) => e.quand);
  const rappelsSansReponse = occ.filter((o) => !o.vu && o.quand > depuis && maintenant - o.quand > NON_VU_RAPPEL_MS && !coupee(o.quand) && !enVeille(veille, o.quand))
    .map((o) => o.quand);
  const quands = envoisSansReponse.concat(rappelsSansReponse);
  const nombre = quands.length;
  // Sur 2 jours différents au moins (Tanguy, 27/11) : 3 photos envoyées pendant une sieste ou un après-midi
  // dehors n'alertent plus toute la famille ; au pire, l'alerte arrive un jour plus tard.
  const jours = new Set(quands.map((q) => jourEtSemaineParis(q).jour)).size;
  return { due: nombre >= NON_VUS_SEUIL && jours >= NON_VUS_JOURS, depuis: signe, nombre };
}

function messageNonVus(nom, nombre) {
  return {
    titre: `${require('./nom-famille').enTete(nom)} n'a pas vu vos ${nombre} derniers envois`,
    texte: 'Ni photo, ni message, ni rappel vu, et la tablette n\'a vu personne depuis. Un petit coup de fil pour prendre des nouvelles ?',
  };
}

// Lancée toutes les heures par taches.js ; ne fait rien hors de 9 h-20 h (Paris).
exports.alerteNonVus = async () => {
  const maintenant = Date.now();
  const heure = Math.floor(minutesParis(maintenant) / 60);
  if (heure < HEURES_NON_VUS.de || heure > HEURES_NON_VUS.a) return;
  const db = base();
  const enPause = await famillesEnPause(db, maintenant).catch((e) => { logger.warn('Pauses illisibles', e.message); return new Set(); });
  const familles = await db.collection('families').get();
  for (const fam of familles.docs) {
    const famille = fam.data();
    if (!estActif(famille.abonnement) || enPause.has(fam.id)) continue;
    try {
      const membres = await fam.ref.collection('members').where('role', '==', 'tablette').get();
      const ici = require('./chez-papote').chezLaFamille(famille, membres.docs);
      if (!ici.length) continue;
      const tablettes = ici.map((t) => ({ ...t.data(), uid: t.id }));
      const depuisLe = new Date(maintenant - NON_VUS_FENETRE_MS);
      const [envois, rappels] = await Promise.all([
        fam.ref.collection('posts').where('createdAt', '>=', depuisLe).get(),
        fam.ref.collection('reminders').get(),
      ]);
      const r = nonVus({
        tablettes, veille: famille.veille, maintenant,
        envois: envois.docs.map((d) => d.data()), rappels: rappels.docs.map((d) => d.data()),
      });
      if (!r.due) continue;
      // Une seule alerte par épisode (même dernier signe de vie).
      if (famille.alerteNonVus && enMillis(famille.alerteNonVus.depuis) === r.depuis) continue;
      const responsables = await responsablesActifs(db, fam.id, famille, { logger });
      const n = await envoyer(db, fam.id, responsables, { type: 'alerte', groupe: 'alerte-nouvelles', fid: fam.id, ...messageNonVus(require('./nom-famille').nomOuProche(famille), r.nombre) }, 6 * 3600, { secoursParMail: true });
      if (n === 0) await courriel(db, fam.id, responsables, messageNonVus(require('./nom-famille').nomOuProche(famille), r.nombre));
      await fam.ref.update({ alerteNonVus: { le: new Date(maintenant), depuis: new Date(r.depuis), nombre: r.nombre } });
      await journal.noter(db, { genre: 'non-vus', fid: fam.id, tablette: tablettes.length === 1 ? tablettes[0].uid : null, telephones: n });
      logger.info(`Famille ${fam.id} : ${r.nombre} envois sans réponse, ${n} téléphone(s)`);
    } catch (e) {
      logger.error(`Famille ${fam.id} : alerte « non vus » non envoyée`, e.message);
    }
  }
};

exports.etatAlerte = etatAlerte;
exports.finCoupure = finCoupure;
exports.silenceTolere = silenceTolere;
exports.famillesEnPause = famillesEnPause;
exports.finEnCours = finEnCours;
exports.message = message;
exports.enVeille = enVeille;
exports.pasVueDepuisLongtemps = pasVueDepuisLongtemps;
exports.alertePasVueDue = alertePasVueDue;
exports.HORAIRE_PAS_VUE = HORAIRE_PAS_VUE;
exports.numeroInconnu = numeroInconnu;
exports.PAS_VUE_MS = PAS_VUE_MS;
exports.joursPasVue = joursPasVue;
exports.messagePasVue = messagePasVue;
exports.JOURS_PAS_VUE_DEFAUT = JOURS_PAS_VUE_DEFAUT;
exports.nonVus = nonVus;
exports.messageNonVus = messageNonVus;
exports.heureTabletteEnMillis = heureTabletteEnMillis;
exports.NON_VUS_SEUIL = NON_VUS_SEUIL;
