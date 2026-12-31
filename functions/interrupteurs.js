// Tâches automatiques que Tanguy peut couper depuis l'admin (Réglages > Automatique ; 29/12/2026 : « on comprend rien,
// ça devrait lister et pouvoir les activer ou non »).
//
// gestion/taches : {
//   coupees   { tâche: { le, par } }           présente = coupée
//   resultats { tâche: { le, dernier: { le, n }, erreur } }  dernier passage, et le dernier qui a fait quelque chose
//   reprises  { tâche: ms }                    rallumée : date de la coupure, d'où repartir (REPRISES)
// }
//
// On coupe un geste précis (« prélever le matériel pas rendu »), jamais toute une tâche de taches.js : « restitutions »
// lance aussi les rappels de retour, les pauses hospitalisation et les remboursements. Alertes, colis et contrôles n'ont
// pas d'interrupteur (SECURITE).
//
// Rallumer ne lance rien : la tâche repart à son heure normale. taches.js ne rattrape pas une tâche coupée, elle est
// passée sans rien faire. Rien en double : chaque tâche note elle-même, chez Stripe ou dans la base, ce qui est fait.
// État illisible : la tâche échoue (nouvel essai à l'heure suivante) plutôt que de prélever malgré une coupure.
const DOCUMENT = 'gestion/taches';

// argent : une ligne dans « À faire » tant que c'est coupé. lancer : « Lancer » possible à la main (sans prélèvement ni
// message en double aux familles).
const TACHES = {
  courrier: { argent: true, lancer: true, nom: 'Ranger les factures reçues', noteAilleurs: true },
  depenses: { argent: true, lancer: true, nom: 'Ajouter les dépenses du mois' },
  factures: { argent: true, lancer: true, nom: 'Faire les factures et avoirs' },
  materiel: { argent: true, nom: 'Prélever le matériel pas rendu' },
  impayes: { argent: true, nom: 'Arrêter les impayés' },
  livres: { argent: true, lancer: true, nom: 'Envoyer les comptes du mois' },
  attestations: { argent: true, nom: 'Envoyer les attestations fiscales' },
  recap: { lancer: true, nom: 'Envoyer mon récap du lundi' },
  photos: { nom: 'Demander une photo pour Mamie' },
  anniversaires: { nom: 'Annoncer les anniversaires' },
  demarrage: { nom: 'Aider à installer la tablette' },
  paniers: { nom: 'Relancer les commandes pas finies' },
  sepa: { nom: 'Proposer le prélèvement' },
  forfait: { nom: 'Prévenir si internet s\'épuise' },
};
// Celles qui ne regardent que les derniers jours : rallumées, elles repartent de la coupure.
const REPRISES = ['courrier', 'factures'];

const existe = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(TACHES, id);
const exiger = (id) => { if (!existe(id)) throw new Error(`Tâche inconnue : ${id}`); };
const jour = (ms) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

async function lire(db) {
  const s = await db.doc(DOCUMENT).get();
  const d = (s.exists && s.data()) || {};
  return { coupees: d.coupees || {}, resultats: d.resultats || {}, reprises: d.reprises || {} };
}

// Ce qu'il faut écrire après un passage, ou null (une tâche de chaque heure qui ne fait rien n'écrit qu'une fois par
// jour). r : { n, erreur } ; jamais de champ vide (Firestore effacerait toute la liste).
function resultatANoter(avant, { n = 0, erreur = null }, maintenant) {
  const a = avant || {};
  const souci = erreur ? String(erreur).slice(0, 200) : null;
  // Rien de nouveau (rien fait, ou la même erreur déjà notée ce jour) : pas d'écriture toutes les heures.
  if (!n && souci === (a.erreur || null) && a.le && jour(a.le) === jour(maintenant)) return null;
  return { le: maintenant, erreur: souci, ...(n ? { dernier: { le: maintenant, n } } : {}) };
}

// Lance fn si la tâche n'est pas coupée. fn({ depuis }) rend { n, erreur, incomplet } ; depuis : date de la coupure après
// un rallumage ; incomplet ou erreur : on repartira encore de là la prochaine fois. Rend null si c'est coupé.
async function avec(db, id, fn, { maintenant = Date.now(), logger = console } = {}) {
  exiger(id);
  const etat = await lire(db);
  if (etat.coupees[id]) return null;
  const depuis = etat.reprises[id] || null;
  const noter = async (r, reprise, leve = false) => {
    const { FieldValue } = require('firebase-admin/firestore');
    // Le relevé du courrier garde déjà chaque passage et ses erreurs (gestion/courrier) : ici, seulement ce qu'il a rangé.
    const ailleurs = TACHES[id].noteAilleurs && !r.n && !leve;
    const maj = ailleurs && !(etat.resultats[id] || {}).erreur ? null : resultatANoter(etat.resultats[id], ailleurs ? {} : r, maintenant);
    if (!maj && !reprise) return;
    await db.doc(DOCUMENT).set({ ...(maj ? { resultats: { [id]: maj } } : {}), ...(reprise ? { reprises: { [id]: FieldValue.delete() } } : {}) }, { merge: true })
      .catch((e) => logger.warn(`Tâche ${id} : résultat non noté`, e.message));
  };
  let r;
  try {
    r = (await fn({ depuis })) || {};
  } catch (e) {
    await noter({ erreur: e.message }, false, true);
    throw e;
  }
  await noter(r, depuis != null && !r.erreur && !r.incomplet);
  return r;
}

async function couper(db, id, par, maintenant = Date.now()) {
  exiger(id);
  await db.runTransaction(async (tx) => {
    const ref = db.doc(DOCUMENT);
    const s = await tx.get(ref);
    if (s.exists && ((s.data() || {}).coupees || {})[id]) return; // déjà coupée : la première date compte
    tx.set(ref, { coupees: { [id]: { le: maintenant, par: par || null } } }, { merge: true });
  });
}

async function rallumer(db, id) {
  exiger(id);
  const { FieldValue } = require('firebase-admin/firestore');
  await db.runTransaction(async (tx) => {
    const ref = db.doc(DOCUMENT);
    const s = await tx.get(ref);
    const d = (s.exists && s.data()) || {};
    const c = (d.coupees || {})[id];
    if (!c) return;
    // Recoupée avant d'avoir fini son rattrapage : la plus ancienne date reste.
    const reprise = REPRISES.includes(id) ? Math.min(c.le, (d.reprises || {})[id] || Infinity) : null;
    tx.set(ref, { coupees: { [id]: FieldValue.delete() }, ...(reprise ? { reprises: { [id]: reprise } } : {}) }, { merge: true });
  });
}

// ---------- Pour l'admin ----------

const MINUTE = 60e3;
const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : null);

// Les lignes sans interrupteur : { id, nom, le (ms) ou jour ('AAAA-MM-JJ'), ok }. ok faux : pas passée quand elle aurait dû.
function securite({ surveillance, automatique, sauvegarde, maintenant }) {
  const s = surveillance || {};
  const b = s.battements || {};
  const t = s.taches || {};
  const rates = t.rates || {};
  const recent = (le, max) => le != null && maintenant - le <= max;
  const alertes = ms(b.alertesTablettes);
  const heures = ms(b.tachesHoraires);
  const matin = (t.faites || {}).alerteMatin || null;
  const nuit = automatique ? ms(automatique.le) : null;
  const erreurs = (automatique && automatique.erreurs) || [];
  const stripe = (x) => /^(Contrôle Stripe|Avoir|Facture|Dépense|Ajouter les dépenses|Faire les factures)/.test(x);
  const sv = require('./sauvegarde-alerte').etat(sauvegarde || null, maintenant);
  return [
    { id: 'tablettes', nom: 'Alerter si la tablette s\'éteint', le: alertes, ok: recent(alertes, 20 * MINUTE) },
    { id: 'nouvelles', nom: 'Alerter si Mamie ne répond plus', jour: matin, ok: !rates.alerteMatin && !!matin && matin >= jour(maintenant - 864e5) },
    { id: 'colis', nom: 'Suivre les colis', le: nuit, ok: recent(nuit, 30 * 60 * MINUTE) && !rates.gestionAutomatique && !erreurs.some((x) => !stripe(x)), lancer: true },
    { id: 'paiements', nom: 'Vérifier les paiements', le: nuit, ok: recent(nuit, 30 * 60 * MINUTE) && !erreurs.some((x) => /^Contrôle Stripe/.test(x)) },
    { id: 'pannes', nom: 'Surveiller les pannes', le: heures, ok: recent(heures, 150 * MINUTE) && !rates.bilanSurveillance },
    { id: 'sauvegarde', nom: 'Vérifier la sauvegarde', le: sv.reussie ? sv.depuis : null, ok: sv.reussie && !sv.enRetard },
  ];
}

async function pourAdmin(db, { automatique = null, courrier = null, sauvegarde = null, maintenant = Date.now() } = {}) {
  const [etat, surv] = await Promise.all([lire(db), db.doc('interne/surveillance').get()]);
  // Le courrier : heure et erreur lues dans son propre relevé.
  if (courrier && courrier.le) etat.resultats.courrier = { ...(etat.resultats.courrier || {}), le: courrier.le, erreur: (courrier.erreurs || [])[0] || (etat.resultats.courrier || {}).erreur || null };
  return {
    taches: Object.entries(TACHES).map(([id, t]) => ({
      id, nom: t.nom, argent: !!t.argent, lancer: !!t.lancer, coupee: etat.coupees[id] || null, resultat: etat.resultats[id] || null,
    })),
    securite: securite({ surveillance: surv.exists ? surv.data() : null, automatique, sauvegarde, maintenant }),
  };
}

// « À faire » : seulement l'argent (une gentillesse coupée ne demande rien).
const lignesAFaire = (coupees) => Object.keys(coupees || {}).filter((id) => existe(id) && TACHES[id].argent)
  .map((id) => `Tâche coupée : ${TACHES[id].nom}`);

module.exports = { DOCUMENT, TACHES, REPRISES, existe, lire, avec, couper, rallumer, pourAdmin, lignesAFaire, _test: { resultatANoter, securite } };
