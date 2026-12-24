// Coupe-circuit des dépenses Google Cloud : protège contre une facture qui s'emballe SANS couper ce dont la personne
// âgée a besoin (Tanguy, 21/12 : « ça doit vraiment être fiable »). Avant : trois paliers fixes (30, 100, 150 €) et,
// à 150 €, la facturation du projet retirée d'un coup : tout s'arrêtait, appels et photos compris, et le plafond
// fixe aurait tout coupé en marche normale vers 800 à 1 000 familles.
//
//   coupeCircuit  à chaque relevé du budget Google Cloud (sujet Pub/Sub « budget-papote », plusieurs fois par jour,
//                 avec le coût du mois en cours : costAmount).
//
// Le plafond du mois suit le nombre de familles : 1 € par famille qui paie (abonnement « actif » ou « impayé »),
// 150 € au minimum (décision du 12/11). Seules les familles qui paient comptent : de fausses familles ne le montent pas.
//
// Quatre marches (parts du plafond, MARCHES) :
//   20 %   alerte          e-mail, rien n'est coupé ;
//   2/3    avertissement   e-mail, rien n'est coupé ;
//   100 %  economie        MODE ÉCONOMIE (economie.js) : la voix Google et le compteur de visites en pause. Appels,
//                          SOS, photos, rappels, notifications, mises à jour, paiements : rien ne change. E-mail.
//   200 %  urgence         e-mail URGENT. Sans « J'ai vu » de Tanguy dans l'admin sous 24 h (DELAI_REPONSE_MS), la
//                          facturation du projet est retirée : tout Google s'arrête (choix de Tanguy, 21/12 : « Tout
//                          couper si je ne réponds pas »). Avec « J'ai vu » : plus de coupure ce mois-ci, un e-mail de
//                          rappel par jour tant que ça dure.
// Et un e-mail « ça monte vite » quand la facture prend, dans la journée, plus de 10 % du plafond (15 € au moins).
//
// Dans l'admin (ligne « Dépenses Google » de la carte État de Papote, ligneEtat ; boutons, gestionBudget) :
//   « Relancer »               sort du mode économie ; le prochain arrêt est la moitié du plafond plus haut ;
//   « J'ai vu, ne coupe pas »  arrête le compte à rebours des 24 h.
// Nouveau mois : tout repart de zéro, le mode économie s'arrête seul (e-mail).
//
// Fiabilité :
//   - chaque marche n'est comptée que si son e-mail est vraiment parti (sinon elle est rendue, le relevé suivant
//     réessaie) ; le mode économie, lui, reste posé même si l'e-mail ne part pas ;
//   - le compte à rebours des 24 h ne démarre que quand l'e-mail URGENT est parti ;
//   - chaque relevé note son heure (dernierAvis) : sans relevé depuis 2 jours, la ligne de l'admin passe au rouge et
//     un e-mail part (surveillance.js). Avant, un réglage Google absent ou cassé ne se voyait nulle part ;
//   - le droit de couper est vérifié une fois par jour sans rien couper (droitDeCouper) : rouge s'il manque ;
//   - Google a quelques heures de retard sur le coût : aucune marche n'arrive pile à son montant.
//
// Ce que la coupure totale laisse : la tablette garde sa famille, ses photos et ses numéros (SortieFamille.java : un
// serveur qui refuse tout ne compte pas), l'appel par téléphone et le SMS du SOS passent par la carte SIM.
//
// interne/budget (illisible côté client) : { periode « 2026-12 », cout, devise, plafond, familles, famillesLe,
//   dernierAvis, palier, economie: { depuis, cout } | null, relance: { jusqua | sansLimite, le } | null,
//   urgence: { depuis, vu, rappelJour, coupeeLe } | null, jour: { date, cout }, bondJour, droit: { ok, le, detail } }.
// Réglages dans la console Google : docs/surveillance/COUPE-CIRCUIT.md.

const { onMessagePublished } = require('firebase-functions/v2/pubsub');
const { defineSecret, defineString } = require('firebase-functions/params');
const { logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');
const { db: base } = require('./base');
const mail = require('./mail');
const economie = require('./economie');

const SUJET = 'budget-papote';
const DOCUMENT = economie.DOCUMENT;
const EMAIL_PAPOTE = 'contact@mapapote.fr';
const HEURE = 3600e3;

const PLAFOND_MINI = 150; // euros par mois
const EUROS_PAR_FAMILLE = 1;
const MARCHES = { alerte: 0.2, avertissement: 2 / 3, economie: 1, urgence: 2 };
const ORDRE = ['alerte', 'avertissement', 'economie', 'urgence'];
const PAS_RELANCE = 0.5; // « Relancer » : prochain arrêt un demi-plafond plus haut
const DELAI_REPONSE_MS = 24 * HEURE;
const BOND = { part: 0.1, mini: 15 }; // hausse dans la journée qui vaut un e-mail
const FAMILLES_MS = 24 * HEURE; // le nombre de familles est recompté une fois par jour
const DROIT_MS = 24 * HEURE;
const SILENCE_MS = 48 * HEURE; // sans relevé de Google depuis : le coupe-circuit ne surveille plus rien
// Dernière marche : 'sans-reponse' (choix de Tanguy, 21/12), 'jamais' (alertes seulement) ou 'office' (coupe tout de suite).
const DERNIERE_MARCHE = 'sans-reponse';

const MAIL_SMTP = defineString('MAIL_SMTP', { default: 'smtp.gmail.com:465:' });
const MAIL_EXPEDITEUR = defineString('MAIL_EXPEDITEUR', { default: '' });
const MAIL_MOT_DE_PASSE = defineSecret('MAIL_MOT_DE_PASSE');

const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : Number(v) || 0);
const jourParis = (t) => new Date(t).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }); // « 2026-12-21 »
const arrondi = (n) => Math.round(n * 100) / 100;

function plafondPour(familles) {
  const n = Number.isFinite(familles) && familles > 0 ? familles : 0;
  return Math.max(PLAFOND_MINI, n * EUROS_PAR_FAMILLE);
}

// Montants des marches pour ce mois. Après « Relancer », le mode économie attend son nouveau montant, sans jamais
// dépasser la dernière marche.
function seuils(plafond, relance) {
  const s = {};
  for (const nom of ORDRE) s[nom] = arrondi(plafond * MARCHES[nom]);
  if (relance && relance.sansLimite) s.economie = Infinity;
  else if (relance && Number.isFinite(relance.jusqua)) s.economie = Math.min(Math.max(s.economie, relance.jusqua), s.urgence);
  return s;
}

// « Relancer » : le prochain arrêt du mode économie, un demi-plafond au-dessus de l'arrêt actuel (150 → 225 → 300 €),
// toujours au-dessus de la facture du moment, jamais au-dessus de la dernière marche.
function prochainArret(cout, plafond, s) {
  const pas = plafond * PAS_RELANCE;
  let n = (Number.isFinite(s.economie) ? s.economie : 0) + pas;
  while (n <= cout && n < s.urgence) n += pas;
  return Math.min(arrondi(n), s.urgence);
}

function marcheAtteinte(cout, s) {
  let atteinte = null;
  for (const nom of ORDRE) if (cout >= s[nom]) atteinte = nom;
  return atteinte;
}

const plusHaute = (a, b) => ORDRE.indexOf(a) > ORDRE.indexOf(b);

// Ce qu'un relevé change. Fonction pure (essais sans base) : etat = interne/budget tel qu'il est (ou {}),
// releve = { cout, periode, devise }, familles = nombre recompté (null : garder celui d'avant).
// Renvoie { ignore } pour un relevé d'un mois passé, sinon { etat (à écrire), actions: [{ type, ... }], s (seuils) }.
//   actions : { type: 'mail', quoi } (alerte, avertissement, economie, fin-economie, bond, urgence, rappel),
//             { type: 'couper' }.
function decider(etat, releve, { maintenant = Date.now(), familles = null, mode = DERNIERE_MARCHE } = {}) {
  const avant = etat || {};
  const cout = Number(releve.cout) || 0;
  const periode = String(releve.periode || '');
  if (!periode || (avant.periode && periode < avant.periode)) return { ignore: true };
  const actions = [];
  const nouveauMois = avant.periode !== periode;
  const e = nouveauMois
    ? { familles: avant.familles ?? null, famillesLe: avant.famillesLe ?? null, droit: avant.droit ?? null }
    : { ...avant };
  // Nouveau mois : le mode économie du mois passé s'arrête seul.
  if (nouveauMois && avant.economie) actions.push({ type: 'mail', quoi: 'fin-economie' });
  if (familles != null) { e.familles = familles; e.famillesLe = maintenant; }
  e.periode = periode;
  e.cout = cout;
  e.devise = releve.devise || 'EUR';
  e.dernierAvis = maintenant;
  e.plafond = plafondPour(e.familles);
  e.palier = e.palier || null;
  e.economie = e.economie || null;
  e.relance = e.relance || null;
  e.urgence = e.urgence || null;
  const s = seuils(e.plafond, e.relance);

  const jourCourant = jourParis(maintenant);
  const atteinte = marcheAtteinte(cout, s);
  if (atteinte && plusHaute(atteinte, e.palier)) {
    e.palier = atteinte;
    if (atteinte === 'economie' || atteinte === 'urgence') {
      if (!e.economie) e.economie = { depuis: maintenant, cout };
      // « Relancer » ne vaut que jusqu'à son montant : une fois dépassé, il est oublié.
      e.relance = null;
    }
    if (atteinte === 'urgence') {
      e.urgence = { depuis: maintenant, vu: null, rappelJour: jourCourant, coupeeLe: null };
      if (mode === 'office') actions.push({ type: 'couper' });
      else actions.push({ type: 'mail', quoi: 'urgence' });
    } else {
      actions.push({ type: 'mail', quoi: atteinte });
    }
  } else if (e.urgence && !e.urgence.coupeeLe) {
    const u = { ...e.urgence };
    e.urgence = u;
    if (mode === 'sans-reponse' && !u.vu && maintenant - u.depuis >= DELAI_REPONSE_MS) {
      actions.push({ type: 'couper' });
    } else if (u.rappelJour !== jourCourant && (u.vu || mode === 'jamais')) {
      // Tanguy a dit « ne coupe pas » (ou rien ne coupe jamais) : un rappel par jour tant que ça dure.
      u.rappelJour = jourCourant;
      actions.push({ type: 'mail', quoi: 'rappel' });
    }
  }
  // Ça monte vite : hausse depuis le premier relevé du jour. Une marche franchie par ce même relevé le dit déjà :
  // pas de deuxième e-mail (et plus de « ça monte vite » ce jour-là).
  const jour = jourParis(maintenant);
  if (!e.jour || e.jour.date !== jour) e.jour = { date: jour, cout };
  else if (cout - e.jour.cout >= Math.max(BOND.mini, e.plafond * BOND.part) && e.bondJour !== jour) {
    e.bondJour = jour;
    if (!actions.some((a) => a.type === 'couper' || (a.type === 'mail' && a.quoi !== 'fin-economie'))) {
      actions.push({ type: 'mail', quoi: 'bond', hausse: arrondi(cout - e.jour.cout) });
    }
  }
  return { etat: e, actions, s };
}

const euros = (n, devise = 'EUR') => `${Number(n).toFixed(2).replace('.', ',')} ${devise === 'EUR' ? '€' : devise}`;
const eurosRonds = (n) => `${Math.round(n)} €`;

function message(quoi, e, s, plus = {}) {
  return mail.budget({
    quoi,
    montant: euros(e.cout, e.devise),
    plafond: eurosRonds(e.plafond),
    familles: e.familles,
    economie: Number.isFinite(s.economie) ? eurosRonds(s.economie) : null,
    urgence: eurosRonds(s.urgence),
    limite: e.urgence ? mail.heureParis(e.urgence.depuis + DELAI_REPONSE_MS) : null,
    mode: plus.mode || DERNIERE_MARCHE,
    hausse: plus.hausse != null ? euros(plus.hausse, e.devise) : null,
  });
}

// Retire le compte de facturation du projet (API Cloud Billing). Le compte de service des
// fonctions doit avoir le rôle « Gestionnaire de facturation de projet ».
async function couperFacturation(projet) {
  const { access_token: jeton } = await admin.credential.applicationDefault().getAccessToken();
  const url = `https://cloudbilling.googleapis.com/v1/projects/${projet}/billingInfo`;
  const r = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ billingAccountName: '' }),
  });
  if (!r.ok) throw new Error(`Cloud Billing ${r.status} : ${await r.text()}`);
}

// Le compte des fonctions a-t-il le droit de retirer la facturation ? Demandé à Google SANS rien couper
// (testIamPermissions). { ok: true | false } ; { ok: null, detail } quand on n'a pas pu le savoir.
const DROIT = 'resourcemanager.projects.deleteBillingAssignment';
async function droitDeCouper(projet, { aller = fetch, jeton } = {}) {
  try {
    const j = jeton || (await admin.credential.applicationDefault().getAccessToken()).access_token;
    const r = await aller(`https://cloudresourcemanager.googleapis.com/v1/projects/${projet}:testIamPermissions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${j}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ permissions: [DROIT] }),
    });
    if (!r.ok) return { ok: null, detail: `Google a répondu ${r.status}` };
    const d = await r.json();
    return { ok: Array.isArray(d.permissions) && d.permissions.includes(DROIT) };
  } catch (e) {
    return { ok: null, detail: String(e && e.message ? e.message : e).slice(0, 200) };
  }
}

// Familles qui paient : une agrégation (1 lecture par 1 000 familles).
async function compterFamilles(db) {
  return (await db.collection('families').where('abonnement.statut', 'in', ['actif', 'impaye']).count().get()).data().count;
}

// Un relevé du budget. L'état est pris dans une transaction (deux relevés en même temps : un seul agit), puis les
// marches dont l'e-mail n'a pas pu partir sont RENDUES (audit des alertes, 11/11) : le relevé suivant réessaie.
// outils : { fiche (document interne/budget), transaction(f), envoyer(contenu), couper(), journal,
//            compter() (familles qui paient), droit() (droit de couper), maintenant, mode } pour les essais.
async function traiterAvis(avis, outils) {
  const { fiche, transaction, envoyer, couper, journal } = outils;
  const maintenant = outils.maintenant ? outils.maintenant() : Date.now();
  const mode = outils.mode || DERNIERE_MARCHE;
  const releve = { cout: Number(avis.costAmount) || 0, periode: String(avis.costIntervalStart || '').slice(0, 7), devise: avis.currencyCode };

  // Hors transaction (elles peuvent être lentes ou échouer) : le nombre de familles et le droit de couper, une fois
  // par jour. Un échec garde les valeurs d'avant : le relevé est traité quand même.
  let familles = null;
  let droit = null;
  try {
    const vu = (await fiche.get()).data() || {};
    if (outils.compter && maintenant - ms(vu.famillesLe) >= FAMILLES_MS) {
      familles = await outils.compter().catch((e) => { journal.warn('Coupe-circuit : familles non comptées, plafond d\'avant gardé', e.message); return null; });
    }
    if (outils.droit && mode !== 'jamais' && maintenant - ms(vu.droit && vu.droit.le) >= DROIT_MS) {
      const d = await outils.droit();
      droit = { ok: d.ok, detail: d.detail || null, le: maintenant };
    }
  } catch (e) {
    journal.warn('Coupe-circuit : état illisible avant le relevé', e.message);
  }

  const pris = await transaction(async (t) => {
    const avant = (await t.get(fiche)).data() || {};
    const d = decider(avant, releve, { maintenant, familles, mode });
    if (d.ignore) return null;
    if (droit) d.etat.droit = droit;
    t.set(fiche, d.etat);
    return { avant, ...d };
  });
  if (!pris) return { fait: false };
  const { avant, etat, actions, s } = pris;
  // Cette instance connaît le mode économie tout de suite ; les autres dans la minute (economie.js).
  if (!!avant.economie !== !!etat.economie) economie.oublier();
  if (!actions.length) return { fait: false, palier: etat.palier };

  // Rendre ce qui n'a pas pu être dit : la marche (et le compte à rebours) repartira au relevé suivant. Le mode
  // économie, lui, reste : il ne dépend pas d'un e-mail.
  const rendre = (champs) => fiche.set(champs, { merge: true });
  let coupee;
  let prevenu = true;
  for (const a of actions) {
    if (a.type === 'mail') {
      journal.warn('Budget Google Cloud', { cout: etat.cout, plafond: etat.plafond, quoi: a.quoi, periode: etat.periode });
      try {
        await envoyer(message(a.quoi, etat, s, { hausse: a.hausse, mode }));
      } catch (e) {
        if (a.quoi === 'bond') await rendre({ bondJour: avant.periode === etat.periode ? avant.bondJour || null : null });
        else if (a.quoi === 'rappel') await rendre({ urgence: { rappelJour: null } });
        else if (a.quoi === 'fin-economie') journal.warn('Coupe-circuit : e-mail de fin du mode économie non parti', e.message);
        else await rendre({ palier: avant.periode === etat.periode ? avant.palier || null : null, ...(a.quoi === 'urgence' ? { urgence: null } : {}) });
        if (a.quoi !== 'fin-economie') throw e;
      }
      continue;
    }
    // Coupure totale : e-mail « coupure en cours » AVANT (après, les fonctions peuvent être arrêtées).
    journal.error('Coupe-circuit : coupure totale de la facturation', { cout: etat.cout, plafond: etat.plafond });
    try {
      await envoyer(message('coupure-en-cours', etat, s, { mode }));
    } catch (e) {
      prevenu = false;
      journal.error('Coupe-circuit : e-mail « coupure en cours » non parti', e.message);
    }
    try {
      await couper();
    } catch (e) {
      // Coupure refusée : e-mail urgent ; rien n'est noté « coupé », chaque relevé suivant réessaie.
      journal.error('Coupe-circuit : la facturation n\'a pas pu être désactivée', e);
      if (mode === 'office') await rendre({ palier: avant.periode === etat.periode ? avant.palier || null : null, urgence: null });
      await envoyer(message('coupure-ratee', etat, s, { mode }));
      return { fait: true, palier: etat.palier, coupee: false };
    }
    coupee = true;
    // Si les fonctions tournent encore : noté (pas de nouvel essai), puis confirmation.
    await rendre({ urgence: { coupeeLe: maintenant } }).catch(() => null);
    await envoyer(message('coupee', etat, s, { mode }))
      .catch((e) => journal.warn('Coupe-circuit : confirmation non partie', e.message));
  }
  return { fait: true, palier: etat.palier, ...(coupee ? { coupee, prevenu } : {}) };
}

// ---------- L'admin : la ligne « Dépenses Google » et ses deux boutons ----------

// Ligne de la carte « État de Papote » (surveillance.js) : { sujet, titre, etat, texte, action?: { nom, texte } },
// et le problème à signaler par e-mail quand le coupe-circuit lui-même ne marche plus (probleme, ou null).
function ligneEtat(doc, maintenant = Date.now(), mode = DERNIERE_MARCHE) {
  const e = doc || {};
  const ligne = (etat, texte, action) => ({ sujet: 'depenses', titre: 'Dépenses Google', etat, texte, ...(action ? { action } : {}) });
  const dernier = ms(e.dernierAvis);
  if (!dernier) {
    return { ligne: ligne('panne', 'Google n\'a encore envoyé aucun relevé : le coupe-circuit ne surveille rien. Le réglage est à faire une fois dans la console Google (docs/surveillance/COUPE-CIRCUIT.md).'),
      probleme: { cle: 'depenses-jamais', titre: 'Le coupe-circuit des dépenses Google ne reçoit aucun relevé',
        detail: 'Google n\'a encore envoyé aucun relevé du budget : le réglage est à faire une fois dans la console Google (docs/surveillance/COUPE-CIRCUIT.md). Tant qu\'il manque, rien ne surveille la facture.' } };
  }
  if (maintenant - dernier > SILENCE_MS) {
    const jours = Math.floor((maintenant - dernier) / (24 * HEURE));
    return { ligne: ligne('panne', `Google n'a envoyé aucun relevé depuis ${jours} jours. Le coupe-circuit ne surveille plus rien.`),
      probleme: { cle: 'depenses-silence', titre: 'Le coupe-circuit des dépenses Google ne reçoit plus de relevé',
        detail: `Dernier relevé de Google le ${mail.heureParis(dernier)}. Vérifier dans la console Google que le budget « Papote » existe toujours et qu'il est relié au sujet « ${SUJET} » (docs/surveillance/COUPE-CIRCUIT.md).` } };
  }
  const s = seuils(e.plafond || PLAFOND_MINI, e.relance);
  const ou = `${eurosRonds(e.cout || 0)} ce mois-ci sur ${eurosRonds(e.plafond || PLAFOND_MINI)}`;
  const u = e.urgence;
  if (u && u.coupeeLe) return { ligne: ligne('panne', `Tout a été coupé le ${mail.heureParis(ms(u.coupeeLe))} (${ou}).`), probleme: null };
  if (u) {
    if (mode === 'sans-reponse' && !u.vu) {
      return { ligne: ligne('panne', `${ou}, le double du plafond. Sans réponse de votre part, tout sera coupé le ${mail.heureParis(ms(u.depuis) + DELAI_REPONSE_MS)}.`,
        { nom: 'vu', texte: 'J\'ai vu, ne coupe pas' }), probleme: null };
    }
    return { ligne: ligne('panne', `${ou}, le double du plafond. Rien ne sera coupé tout seul ce mois-ci. ${e.economie ? 'Le mode économie reste en route.' : 'Le mode économie est arrêté.'}`,
      e.economie ? { nom: 'relancer', texte: 'Relancer (plus d\'arrêt automatique ce mois-ci)' } : null), probleme: null };
  }
  if (e.economie) {
    const prochain = prochainArret(e.cout || 0, e.plafond || PLAFOND_MINI, s);
    return { ligne: ligne('panne', `Mode économie depuis le ${mail.heureParis(ms(e.economie.depuis))} (${ou}). Les appels, le SOS, les photos et les mises à jour continuent. La voix naturelle et le compteur de visites sont en pause.`,
      { nom: 'relancer', texte: `Relancer (prochain arrêt à ${eurosRonds(prochain)})` }), probleme: null };
  }
  // Le droit de couper manque : la dernière marche ne pourrait pas couper.
  if (mode !== 'jamais' && e.droit && e.droit.ok === false) {
    return { ligne: ligne('panne', `${ou}. Le droit de tout couper manque : la dernière marche ne marcherait pas.`),
      probleme: { cle: 'depenses-droit', titre: 'Le coupe-circuit des dépenses Google n\'a pas le droit de couper',
        detail: 'Le compte des fonctions n\'a pas le rôle « Gestionnaire de facturation du projet » : en cas d\'emballement, la coupure totale échouerait. Étape 3 de docs/surveillance/COUPE-CIRCUIT.md.' } };
  }
  if ((e.cout || 0) >= s.avertissement) {
    return { ligne: ligne('attention', `${ou}. À ${eurosRonds(s.economie)}, le mode économie se met en route tout seul.`), probleme: null };
  }
  return { ligne: ligne('ok', `${ou}. Dernier relevé de Google le ${mail.heureParis(dernier)}.`), probleme: null };
}

// Boutons de l'admin (gestionBudget). « relancer » : sort du mode économie, prochain arrêt un demi-plafond plus haut
// (sous la dernière marche : plus d'arrêt automatique ce mois-ci). « vu » : arrête le compte à rebours des 24 h.
// Renvoie { fait, ... } ; rien à faire (déjà relancé, pas d'urgence) : { fait: false }.
async function actionAdmin(action, { fiche, transaction, maintenant = Date.now() }) {
  const r = await transaction(async (t) => {
    const e = (await t.get(fiche)).data() || {};
    if (action === 'vu') {
      if (!e.urgence || e.urgence.vu || e.urgence.coupeeLe) return { fait: false };
      t.set(fiche, { urgence: { vu: maintenant, rappelJour: jourParis(maintenant) } }, { merge: true });
      return { fait: true };
    }
    if (action === 'relancer') {
      if (!e.economie) return { fait: false };
      const plafond = e.plafond || PLAFOND_MINI;
      const s = seuils(plafond, e.relance);
      // Sous la dernière marche (urgence vue) : il n'y a plus de marche au-dessus, plus d'arrêt ce mois-ci.
      const relance = e.urgence
        ? { sansLimite: true, le: maintenant }
        : { jusqua: prochainArret(e.cout || 0, plafond, s), le: maintenant };
      // La marche « économie » pourra être reprise à son nouveau montant.
      t.set(fiche, { economie: null, relance, ...(e.urgence ? {} : { palier: 'avertissement' }) }, { merge: true });
      return { fait: true, jusqua: relance.jusqua || null };
    }
    return { fait: false, inconnue: true };
  });
  economie.oublier();
  return r;
}

const coupeCircuit = onMessagePublished(
  { topic: SUJET, secrets: [MAIL_MOT_DE_PASSE], maxInstances: 1, retry: false },
  async (event) => {
    const projet = process.env.GCLOUD_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId;
    await traiterAvis(event.data.message.json || {}, {
      fiche: base().doc(DOCUMENT),
      transaction: (f) => base().runTransaction(f),
      envoyer: (contenu) => mail.envoyer({
        smtp: MAIL_SMTP.value(), expediteur: MAIL_EXPEDITEUR.value(), motDePasse: MAIL_MOT_DE_PASSE.value(),
        a: EMAIL_PAPOTE, contenu,
      }),
      couper: () => couperFacturation(projet),
      compter: () => compterFamilles(base()),
      // L'émulateur des essais n'a pas internet : le droit n'y est pas demandé.
      droit: process.env.FUNCTIONS_EMULATOR || process.env.FIRESTORE_EMULATOR_HOST ? null : () => droitDeCouper(projet),
      journal: logger,
    });
  });

module.exports = {
  coupeCircuit, traiterAvis, decider, seuils, plafondPour, marcheAtteinte, message, ligneEtat, actionAdmin, droitDeCouper,
  compterFamilles, DOCUMENT, SUJET, MARCHES, PLAFOND_MINI, DELAI_REPONSE_MS, SILENCE_MS, DERNIERE_MARCHE,
};
