// Surveillance : Tanguy apprend AVANT la famille que quelque chose casse (fil « Être prévenu si quelque chose casse »,
// 04/12, suite de l'audit des alertes du 11/11, trous T1, T2, T3, T6 et T7).
//
// Trois morceaux, une seule règle : rien de nouveau ne se planifie (pas de nouvelle tâche Cloud Scheduler) et tout se
// lit dans un seul document, interne/surveillance (illisible côté client : aucune règle ne l'ouvre).
//
// 1. Battements. alertesTablettes (toutes les 5 min) et tachesHoraires (chaque heure) notent leur passage
//    (battre). Coût : 288 + 24 écritures par jour, quel que soit le nombre de familles.
//
// 2. Le bilan de chaque heure (bilanSurveillance, dans tachesHoraires). Il fait le constat (constat) et envoie UN
//    e-mail à Papote seulement pour ce qui est NOUVEAU depuis le bilan d'avant (champ « signales ») : pas un e-mail par
//    heure tant que ça dure. Ce qui disparaît est oublié ; si ça revient, un nouvel e-mail part (sauf lecture ratée
//    de son sujet, ou problème « du jour » qui va et vient : gardé, voir bilanSurveillance). Ce qui a déjà son
//    propre e-mail (clé IA, sauvegarde, carte SIM…) n'en reçoit pas un deuxième. Ce qu'il regarde :
//      - alertesTablettes ne tourne plus (dernier battement de plus de 20 min) ;
//      - une tâche de tachesHoraires en erreur (ou coupée) deux fois de suite ou plus (champ taches.rates, taches.js) ;
//      - beaucoup de tablettes muettes EN MÊME TEMPS (seuil proportionnel au parc, SEUILS_SYSTEME) : panne de
//        Papote (serveur, réseau), pas une famille ;
//      - beaucoup d'alertes qui n'atteignent AUCUN téléphone, dans plusieurs familles (même seuil) : notifications
//        de Papote en panne. Une famille seule (tablette muette même 24 h, alerte que personne n'a reçue) reste
//        l'affaire de la famille : ni e-mail, ni orange, ni rouge chez Tanguy (Tanguy, 08/12 : « avec 1 000 familles
//        je ne veux pas ce genre d'alerte »). Pour « ne répond plus » et « débranchée », la famille reçoit l'e-mail de
//        secours ici (alertesTablettes n'a pas les clés d'envoi d'e-mails), au plus 1 h après, une fois par épisode ;
//      - une tablette en ligne qui n'a pas pris la version publiée pour son canal en 6 heures, une version de test
//        prise par aucune tablette, les fichiers de version illisibles (maj-tablettes.js, 08/12) ;
//      - le coupe-circuit des dépenses Google qui ne reçoit plus de relevé, ou qui n'a pas le droit de couper (budget.js) ;
//      - des e-mails importants qui ne partent plus (Brevo en panne : 3 ou plus en attente d'un nouvel essai), ou le
//        quota du jour presque atteint (Brevo : 240 sur 300 ; Postmark : plus de 2 000 e-mails dans la journée).
//
// 3. La page santé (fonction « sante », lecture seule, sans aucune donnée de famille). Elle répond 200 « ok » quand
//    tout tourne, 503 sinon (tâches arrêtées, e-mails qui ne partent plus). Une vérification Google Cloud (« uptime
//    check », réglée une fois par Tanguy : docs/surveillance/A-FAIRE-UNE-FOIS.md) l'appelle toutes les 5 min et
//    écrit sur le Gmail de Tanguy PAR GOOGLE : c'est le seul chemin qui marche quand Brevo ou tout le serveur est en
//    panne, et le seul qui voit tachesHoraires s'arrêter (le bilan tourne dedans).
//
// Le tableau « État de Papote » de l'admin lit le même constat (gestionDonnees, champ etat) : une ligne par sujet,
// verte, orange (la famille est prévenue, rien à faire tout de suite) ou rouge (à regarder).
//
// interne/surveillance : { battements: { alertesTablettes, tachesHoraires } (Timestamp), signales: { cle: ms },
//   courrielsFamille: { cle: ms } (e-mails de secours déjà partis), bilanLe (Timestamp),
//   sante: { ok, raisons: [mots], le } }.

const { Timestamp } = require('firebase-admin/firestore');

const DOCUMENT = 'interne/surveillance';
const MINUTE = 60e3;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;

// Au-delà, la tâche est considérée arrêtée. alertesTablettes : 5 min, donc 4 tours manqués. tachesHoraires : 1 h,
// plus 30 min de marge (un 1er du mois à 4 h, ses tâches peuvent durer 25 min avant le battement de fin).
const RETARDS = { alertesTablettes: 20 * MINUTE, tachesHoraires: 2 * HEURE + 30 * MINUTE };
const NOMS_TACHES = { alertesTablettes: 'la surveillance des tablettes (toutes les 5 min)', tachesHoraires: 'les tâches de chaque heure' };
const ECHECS_DE_SUITE = 2; // une seule erreur : taches.js relance l'heure d'après, rien à dire
const NOMS_TACHES_HORAIRES = {
  relancesPaniers: 'les relances de panier', prevenirListeAttente: 'les e-mails à la liste d\'attente', finDeGrace: 'la fin du délai de paiement', suivreChezPapote: 'le suivi des tablettes chez Papote',
  gestionCourrier: 'la lecture des factures reçues par e-mail', gestionAutomatique: 'les automatismes de gestion de la nuit',
  gestionCopieVentes: 'la copie des factures de vente', restitutions: 'les rappels de retour et les prélèvements du matin',
  alerteSauvegarde: 'le contrôle de la sauvegarde', relancesSepa: 'l\'e-mail « passer au prélèvement »', rappelsJumelage: 'les rappels d\'installation et le ménage',
  alerteMatin: 'l\'alerte « pas de nouvelles » aux familles', vusDuMatin: 'les « a vu vos photos » du matin', anniversaires: 'les anniversaires',
  alerteNonVus: 'l\'alerte « n\'a pas vu vos envois »', relancesPhotos: 'les rappels « une photo »', bilanSurveillance: 'le bilan de surveillance',
  courrielsAReessayer: 'le nouvel essai des e-mails', alerteForfait: 'l\'alerte de forfait', gestionRecap: 'le récap du lundi',
  purgeMensuelle: 'l\'effacement mensuel des vieilles données', gestionCloture: 'la clôture du mois',
};
const COURRIELS_EN_PANNE = 3; // e-mails importants en attente d'un nouvel essai : Brevo ne répond sans doute plus
// Plafond du jour de Brevo (quota-courriels.js, seulement avec BREVO_PLAFOND_JOUR) : alerte à 80 %. Sans plafond
// (Postmark, 21/12) : alerte quand le nombre d'e-mails du jour est anormal (ALERTE_EMBALLEMENT, 2 000 : un bug qui boucle).
const { PLAFOND_JOUR, ALERTE_EMBALLEMENT } = require('./quota-courriels');
const QUOTA_ALERTE = PLAFOND_JOUR > 0 ? Math.round(PLAFOND_JOUR * 0.8) : ALERTE_EMBALLEMENT;
const FENETRE_ALERTES = 26 * HEURE; // alertes relues à chaque bilan (un bilan sauté ne perd rien)
// Sujet de chaque sorte de problème (début de sa clé) : quand ce sujet n'a pas pu être lu, ce qui était déjà signalé
// est gardé (sinon une lecture ratée d'une heure faisait repartir tous les e-mails à l'heure suivante).
const SUJET_DE_CLE = { tache: 'taches', 'tache-ratee': 'taches', muettes: 'tablettes', 'sans-telephone': 'notifications', courriels: 'courriels', quota: 'courriels', relais: 'incidents', impaye: 'paiements', 'sauvegarde-echec': 'sauvegarde', maj: 'maj', 'maj-test-personne': 'maj', 'maj-flux': 'maj', 'maj-releve': 'maj', 'depenses-jamais': 'depenses', 'depenses-silence': 'depenses', 'depenses-droit': 'depenses' };
const ERREURS_APPLI = 'erreur-appli';
// Appel dont la liaison ne s'est jamais faite (appli des proches et tablette : reportCallIncident).
const LIAISON = ['liaison-video', 'liaison-audio'];
const SANS_RELAIS = ' sans-relais';

// Règle de Tanguy (08/12) : l'admin ne le prévient que de ce sur quoi LUI doit agir, ou de ce qui révèle une panne de
// Papote, pensé pour 1 000 familles. La vie d'une famille (tablette débranchée, muette, alerte que personne n'a
// reçue…) reste chez la famille. Un problème de SYSTÈME se voit au nombre : il faut au moins `min` cas (dans `min`
// familles différentes) ET au moins `part` du total. Avec 1 tablette, une tablette muette n'est jamais une panne.
const SEUILS_SYSTEME = {
  muettes: { min: 3, part: 0.1 }, // 10 % des tablettes muettes en même temps
  sansTelephone: { min: 3, part: 0.3 }, // 30 % des alertes des dernières 24 h reçues par personne
  incidents: { min: 10, part: 0.05 }, // erreurs signalées par les applis en 24 h : 5 pour 100 tablettes
};
const auSeuil = (n, total, { min, part }) => n >= Math.max(min, Math.ceil(part * (total || 0)));

const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v instanceof Date ? v.getTime() : typeof v === 'number' ? v : null);
const heureParis = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ').replace(/(^| )1 /, '$11er ');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Note le passage d'une tâche. Ne lève jamais d'erreur : la surveillance ne doit rien casser.
async function battre(db, nom, { maintenant = Date.now(), logger = console } = {}) {
  try {
    await db.doc(DOCUMENT).set({ battements: { [nom]: Timestamp.fromMillis(maintenant) } }, { merge: true });
  } catch (e) {
    logger.warn(`Battement ${nom} non noté`, e.message);
  }
}

// Tâches arrêtées : [{ nom, depuis }]. Un battement jamais noté (avant la première publication) ne compte pas.
function tachesArretees(battements, maintenant, noms = Object.keys(RETARDS)) {
  return noms.map((nom) => ({ nom, depuis: ms((battements || {})[nom]) }))
    .filter(({ nom, depuis }) => depuis && maintenant - depuis > RETARDS[nom]);
}

// Tâches de tachesHoraires en erreur plusieurs fois de suite (taches.js) : [{ nom, titre, n, le }].
function tachesEnEchec(doc) {
  return Object.entries(((doc || {}).taches || {}).rates || {}).filter(([, r]) => r && r.n >= ECHECS_DE_SUITE)
    .map(([nom, r]) => ({ nom, titre: NOMS_TACHES_HORAIRES[nom] || nom, n: r.n, le: r.le }));
}

// Ce que dit la page santé, d'après le document de surveillance seul (une lecture). Les raisons sont des mots
// neutres, sans aucune donnée de famille : la page est publique.
function sante(doc, maintenant) {
  const s = doc || {};
  const raisons = tachesArretees(s.battements, maintenant).map(({ nom }) => (nom === 'tachesHoraires' ? 'taches-horaires' : 'surveillance-tablettes'));
  // Le bilan dit que les e-mails ne partent plus : seul Google peut encore prévenir. Un vieux bilan ne compte plus
  // (si tachesHoraires est arrêtée, c'est déjà dit au-dessus).
  if (s.sante && s.sante.ok === false && maintenant - (ms(s.sante.le) || 0) < 3 * HEURE) {
    for (const r of s.sante.raisons || []) if (!raisons.includes(r)) raisons.push(r);
  }
  return { ok: !raisons.length, raisons };
}

// ---------- Le constat ----------
// lectures : fonctions injectables (essais) ; par défaut, les vraies requêtes. Chaque lecture ratée donne une ligne
// « illisible » au lieu de faire échouer tout le constat.
function lecturesPar(db) {
  return {
    surveillance: async () => { const s = await db.doc(DOCUMENT).get(); return s.exists ? s.data() : {}; },
    // Même requête que alertesTablettes (index role + alerteType déjà en ligne).
    tablettesEnAlerte: async () => (await db.collectionGroup('members').where('role', '==', 'tablette')
      .where('alerteType', 'in', ['silence', 'debranchee']).get()).docs
      .map((d) => ({ fid: d.ref.parent.parent.id, uid: d.id, nom: d.get('name') || d.get('prenom') || null, type: d.get('alerteType'), le: ms(d.get('alerteLe')), lastOnline: ms(d.get('lastOnline')),
        // Sur sa carte SIM, sans Wi-Fi réglé : l'e-mail de secours ne parle pas de Wi-Fi, comme la notification (alertes.js).
        retenue: !!d.get('alerteRetenue'),
        parSim: !!d.get('sim') && !d.get('wifi.ssid') })),
    familles: async (fids) => {
      if (!fids.length) return new Map();
      const snaps = await db.getAll(...fids.map((fid) => db.doc(`families/${fid}`)), { fieldMask: ['name', 'abonnement', 'createdBy', 'admins'] });
      return new Map(snaps.filter((s) => s.exists).map((s) => [s.id, s.data()]));
    },
    // Nombre de tablettes du parc (une agrégation, 1 lecture par 1 000) : pour les seuils proportionnels. Chaque tablette
    // a deux comptes (affichage et appels) et seul l'affichage donne signe de vie : sans ce filtre, le parc comptait
    // double et « 10 % » voulait dire 20 % (29/12).
    tablettesTotal: async () => (await db.collectionGroup('members').where('role', '==', 'tablette')
      .where('lastOnline', '>', new Date(0)).count().get()).data().count,
    impayes: async () => (await db.collection('families').where('abonnement.statut', 'in', ['impaye', 'suspendu']).get()).docs
      .map((d) => ({ fid: d.id, nom: d.get('name') || null, statut: d.get('abonnement.statut'), depuis: ms(d.get('abonnement.majLe')) || ms(d.get('abonnement.impayeLe')) })),
    alertes: async (depuis) => (await db.collection('alertes').where('le', '>', Timestamp.fromMillis(depuis)).get()).docs
      .map((d) => ({ id: d.id, ...d.data(), le: ms(d.get('le')) })),
    courriels: async () => {
      const s = await db.collection('courrielsPerdus').where('statut', 'in', ['a-faire', 'a-reessayer', 'reessai-en-cours']).get();
      return s.docs.map((d) => ({ statut: d.get('statut'), le: ms(d.get('le')) }));
    },
    quota: async () => require('./quota-courriels').partisAujourdhui(db),
    cleIa: async () => {
      const ia = require('./cle-ia');
      const [cle, credit, panne] = await db.getAll(db.doc(ia.DOCUMENT), db.doc(ia.DOCUMENT_CREDIT), db.doc(ia.DOCUMENT_PANNE));
      return { cle: cle.exists ? ms(cle.get('dernierRefusLe')) : null, credit: credit.exists ? ms(credit.get('dernierRefusLe')) : null,
        echecs: panne.exists && Array.isArray(panne.get('echecs')) ? panne.get('echecs') : [] };
    },
    // Codes SMS (code-telephone.js, interne/smsOvh) : dernier refus d'OVH et dernier SMS parti.
    smsOvh: async () => {
      const s = await db.doc(require('./code-telephone').DOCUMENT_PANNE).get();
      return s.exists ? { echec: ms(s.get('dernierEchecLe')), succes: ms(s.get('dernierSuccesLe')), cause: s.get('cause') || null } : {};
    },
    // Services extérieurs en panne (services-externes.js), avec leur propre alerte de début et de fin.
    services: async () => (await db.doc(require('./services-externes').DOCUMENT).get()).data() || {},
    // Crédits payés d'avance (credits.js), avec leur propre alerte de début et de fin.
    credits: () => require('./credits').lire(db),
    sauvegarde: async () => { const s = await db.doc(require('./sauvegarde-alerte').DOCUMENT).get(); return s.exists ? s.data() : null; },
    // Coupe-circuit des dépenses Google (budget.js) : son document, écrit à chaque relevé de Google.
    budget: async () => { const s = await db.doc(require('./budget').DOCUMENT).get(); return s.exists ? s.data() : null; },
    // Relevé des mises à jour des tablettes (maj-tablettes.js, refait chaque heure juste avant le bilan).
    majTablettes: async () => { const s = await db.doc(require('./maj-tablettes').DOCUMENT).get(); return s.exists ? s.data() : null; },
    incidents: async (depuis) => (await db.collection('incidentsAppels').where('le', '>', Timestamp.fromMillis(depuis)).limit(500).get()).docs
      // Une liaison jamais établie SANS relais (incidentAppel, champ relais) est marquée : c'est le relais des appels
      // qui manque (config/turn ou le service des identifiants), pas le réseau d'un proche.
      .map((d) => { const r = String(d.get('raison') || ''); return LIAISON.includes(r) && d.get('relais') === false ? `${r}${SANS_RELAIS}` : r; }),
  };
}

async function lire(f, ...a) {
  try { return { ok: true, v: await f(...a) }; } catch (e) { return { ok: false, erreur: e.message }; }
}

// Le constat complet : { lignes: [{ sujet, titre, etat: 'ok'|'attention'|'panne', texte }],
//   problemes: [{ cle, titre, detail, deja (bool : a déjà son propre e-mail) }], secours: [{ cle, fid, uid, type }],
//   courrielsEnPanne, battements }.
async function constat(db, { maintenant = Date.now(), lectures = lecturesPar(db), estActif = require('./abonnement').estActif } = {}) {
  const depuisAlertes = maintenant - FENETRE_ALERTES;
  const [surv, enAlerte, impayes, alertes, courriels, quota, cleIa, sauvegarde, incidents, maj, parc, smsOvh] = await Promise.all([
    lire(lectures.surveillance), lire(lectures.tablettesEnAlerte), lire(lectures.impayes), lire(lectures.alertes, depuisAlertes),
    lire(lectures.courriels), lire(lectures.quota), lire(lectures.cleIa), lire(lectures.sauvegarde), lire(lectures.incidents, maintenant - JOUR),
    // Lecture absente (essais qui ne donnent que les leurs) : la ligne n'est pas ajoutée.
    lectures.majTablettes ? lire(lectures.majTablettes) : null,
    lire(lectures.tablettesTotal || (async () => null)),
    lectures.smsOvh ? lire(lectures.smsOvh) : null,
  ]);
  const services = lectures.services ? await lire(lectures.services) : null;
  const credits = lectures.credits ? await lire(lectures.credits) : null;
  const budget = lectures.budget ? await lire(lectures.budget) : null;
  // Parc inconnu (lecture ratée) : seuls les minimums jouent.
  const nbTablettes = parc.ok && Number.isFinite(parc.v) ? parc.v : 0;
  const doc = surv.ok ? surv.v : {};
  const fids = [...new Set([...(enAlerte.ok ? enAlerte.v : []).map((t) => t.fid), ...(alertes.ok ? alertes.v : []).map((a) => a.fid).filter(Boolean)])];
  const familles = (await lire(lectures.familles, fids));
  const fam = familles.ok ? familles.v : new Map();
  const lignes = [];
  const problemes = [];
  const secours = [];
  const illisibles = new Set();
  const illisible = (sujet, titre) => { illisibles.add(sujet); lignes.push({ sujet, titre, etat: 'attention', texte: 'Impossible à vérifier pour l\'instant.' }); };

  // 1. Tâches automatiques.
  {
    const arretees = tachesArretees(doc.battements, maintenant);
    const jamais = Object.keys(RETARDS).filter((n) => !ms((doc.battements || {})[n]));
    const enEchec = tachesEnEchec(doc);
    for (const t of enEchec) {
      problemes.push({ cle: `tache-ratee:${t.nom}`, titre: `Une tâche automatique échoue : ${t.titre}`,
        detail: `${t.n} échecs de suite, le dernier le ${heureParis(t.le)}. Regarder le journal de la fonction tachesHoraires dans la console Firebase (« Tâche planifiée ${t.nom} en erreur »).` });
    }
    if (!surv.ok) illisible('taches', 'Tâches automatiques');
    else if (arretees.length) {
      lignes.push({ sujet: 'taches', titre: 'Tâches automatiques', etat: 'panne', texte: arretees.map((a) => `Arrêtée : ${NOMS_TACHES[a.nom]}, dernier passage le ${heureParis(a.depuis)}.`).join(' ') });
      for (const a of arretees) {
        // tachesHoraires arrêtée : ce bilan ne tourne pas non plus, c'est la page santé (Google) qui prévient.
        if (a.nom === 'alertesTablettes') {
          problemes.push({ cle: `tache:${a.nom}`, titre: 'La surveillance des tablettes ne tourne plus',
            detail: `Plus aucune alerte « débranchée » ou « ne répond plus » ne part. Dernier passage le ${heureParis(a.depuis)}. Regarder les journaux de la fonction alertesTablettes dans la console Firebase.` });
        }
      }
    } else if (enEchec.length) {
      lignes.push({ sujet: 'taches', titre: 'Tâches automatiques', etat: 'panne', texte: enEchec.map((t) => `En échec : ${t.titre} (${t.n} fois de suite, la dernière le ${heureParis(t.le)}).`).join(' ') });
    } else if (jamais.length === Object.keys(RETARDS).length) {
      lignes.push({ sujet: 'taches', titre: 'Tâches automatiques', etat: 'attention', texte: 'Pas encore de nouvelles : la surveillance démarre à la prochaine publication.' });
    } else {
      lignes.push({ sujet: 'taches', titre: 'Tâches automatiques', etat: 'ok', texte: 'Tout tourne.' });
    }
  }

  // 2. Tablettes. Une tablette débranchée ou muette, même longtemps, c'est la famille (elle a sa notification, puis
  // l'e-mail de secours si personne ne l'a reçue) : compté sur la ligne, sans e-mail ni rouge. Rouge et e-mail
  // seulement si beaucoup se taisent EN MÊME TEMPS (SEUILS_SYSTEME.muettes) : là, c'est Papote qui est en panne.
  if (!enAlerte.ok) illisible('tablettes', 'Tablettes');
  else {
    const actives = enAlerte.v.filter((t) => { const f = fam.get(t.fid); return f && estActif(f.abonnement); });
    const muettes = actives.filter((t) => t.type === 'silence');
    const debranchees = actives.filter((t) => t.type === 'debranchee');
    const familles = new Set(muettes.map((t) => t.fid)).size;
    const panne = auSeuil(muettes.length, nbTablettes, SEUILS_SYSTEME.muettes) && familles >= SEUILS_SYSTEME.muettes.min;
    if (panne) {
      problemes.push({ cle: `muettes:${new Date(maintenant).toISOString().slice(0, 10)}`, titre: `${muettes.length} tablettes ne répondent plus en même temps`,
        detail: `${muettes.length} tablettes${nbTablettes ? ` sur ${nbTablettes}` : ''}, dans ${familles} familles, ne donnent plus de nouvelles. Autant à la fois, ce n'est pas une famille : regarder la console Firebase (fonctions, base) et l'état des réseaux mobiles.` });
    }
    const morceaux = [
      muettes.length ? `${muettes.length} ne répond${muettes.length > 1 ? 'ent' : ''} plus` : null,
      debranchees.length ? pluriel(debranchees.length, 'débranchée') : null,
    ].filter(Boolean);
    lignes.push({ sujet: 'tablettes', titre: 'Tablettes', etat: panne ? 'panne' : 'ok',
      texte: panne ? `${morceaux.join(', ')} : trop à la fois, sans doute une panne de Papote.`
        : morceaux.length ? `${morceaux.join(', ')} (${muettes.some((t) => t.retenue) ? 'plusieurs à la fois : les familles seront prévenues si ça dure plus d\'une heure' : 'les familles sont prévenues, rien à faire de votre côté'}).` : 'Toutes donnent des nouvelles.' });
  }

  // 3. Notifications. Une alerte qui n'a atteint aucun téléphone : la famille reçoit l'e-mail de secours, Tanguy
  // rien. Rouge et UN e-mail par jour seulement si c'est massif (SEUILS_SYSTEME.sansTelephone, dans plusieurs
  // familles) : les notifications de Papote sont en panne.
  if (!alertes.ok) illisible('notifications', 'Notifications des familles');
  else {
    // Les alertes de paiement partent aussi par e-mail au client : 0 téléphone n'y est pas une panne.
    const vides = alertes.v.filter((a) => a.telephones === 0 && !['impaye', 'pause', 'forfait'].includes(a.genre));
    for (const a of vides) {
      if (['silence', 'debranchee'].includes(a.genre) && a.fid && a.tablette) secours.push({ cle: `${a.genre}:${a.fid}/${a.tablette}:${a.id}`, fid: a.fid, uid: a.tablette, type: a.genre });
    }
    const du24h = alertes.v.filter((a) => maintenant - (a.le || 0) < JOUR && !['impaye', 'pause', 'forfait'].includes(a.genre));
    const recentes = vides.filter((a) => maintenant - (a.le || 0) < JOUR);
    const familles = new Set(recentes.map((a) => a.fid).filter(Boolean)).size;
    const panne = auSeuil(recentes.length, du24h.length, SEUILS_SYSTEME.sansTelephone) && familles >= SEUILS_SYSTEME.sansTelephone.min;
    if (panne) {
      problemes.push({ cle: `sans-telephone:${new Date(maintenant).toISOString().slice(0, 10)}`, titre: 'Les notifications des familles n\'arrivent plus',
        detail: `${recentes.length} alertes sur ${du24h.length} en 24 h, dans ${familles} familles, n'ont atteint aucun téléphone. Autant à la fois, ce n'est pas une famille : regarder Firebase Cloud Messaging et les journaux des fonctions. Les familles reçoivent l'e-mail de secours en attendant.` });
    }
    lignes.push({ sujet: 'notifications', titre: 'Notifications des familles', etat: panne ? 'panne' : 'ok',
      texte: panne ? `${pluriel(recentes.length, 'alerte')} sur ${du24h.length} sans aucun téléphone en 24 h : sans doute une panne des notifications.`
        : du24h.length ? `${pluriel(du24h.length, 'alerte')} en 24 h. Elles arrivent.` : 'Aucune alerte en 24 h.' });
  }

  // 4. E-mails.
  let courrielsEnPanne = false;
  if (!courriels.ok) illisible('courriels', 'E-mails');
  else {
    const enEssai = courriels.v.filter((c) => c.statut !== 'a-faire').length;
    const aFaire = courriels.v.length - enEssai;
    const n = quota.ok ? quota.v : null;
    if (!quota.ok) illisibles.add('courriels');
    courrielsEnPanne = enEssai >= COURRIELS_EN_PANNE;
    if (courrielsEnPanne) problemes.push({ cle: `courriels:${new Date(maintenant).toISOString().slice(0, 10)}`, titre: 'Les e-mails ne partent plus',
      detail: `${enEssai} e-mails importants attendent un nouvel essai : l'envoyeur d'e-mails (Postmark) les refuse ou ne répond plus. Regarder postmarkapp.com : bandeau du compte (approbation, offre) et onglet « Activity » du serveur, qui donne la raison de chaque refus. Ils repartiront seuls à l'heure suivante.` });
    if (n != null && n >= QUOTA_ALERTE) {
      problemes.push(PLAFOND_JOUR > 0
        ? { cle: `quota:${new Date(maintenant).toISOString().slice(0, 10)}`, titre: `Quota d'e-mails presque atteint : ${n} sur ${PLAFOND_JOUR} aujourd'hui`,
          detail: `Au-delà de ${PLAFOND_JOUR}, Brevo refuse les e-mails du jour (offre gratuite). Les plus importants passent en premier ; passer à une offre payante si cela se répète.` }
        : { cle: `quota:${new Date(maintenant).toISOString().slice(0, 10)}`, titre: `Beaucoup d'e-mails aujourd'hui : ${n}`,
          detail: `Papote a envoyé ${n} e-mails aujourd'hui, bien plus que d'habitude. Si aucun envoi groupé n'est en cours, un envoi tourne peut-être en boucle : regarder l'onglet « Activity » de Postmark. Rien n'est retenu, chaque e-mail en plus est payé.` });
    }
    const morceaux = [
      courrielsEnPanne ? `${enEssai} e-mails ne partent plus` : enEssai ? `${enEssai} en attente d'un nouvel essai` : null,
      aFaire ? `${aFaire} perdu${aFaire > 1 ? 's' : ''} (voir À faire)` : null,
      n != null ? (PLAFOND_JOUR > 0 ? `${n} sur ${PLAFOND_JOUR} aujourd'hui` : `${n} aujourd'hui`) : null,
    ].filter(Boolean);
    lignes.push({ sujet: 'courriels', titre: 'E-mails', etat: courrielsEnPanne || (n != null && n >= QUOTA_ALERTE) ? 'panne' : enEssai || aFaire ? 'attention' : 'ok',
      texte: `${morceaux.join(', ') || 'Tout part'}.` });
  }

  // 5. Paiements. Un impayé suit son cours tout seul (relances Stripe, notification et e-mail à la famille, pause à
  // 7 jours, arrêt à 30 jours) : plus d'e-mail ni de rouge chez Tanguy (Tanguy, 08/12 : « minimiser mon travail »).
  // Compté sur la ligne pour information.
  if (!impayes.ok) illisible('paiements', 'Paiements');
  else {
    const pause = impayes.v.filter((f) => f.statut === 'suspendu').length;
    const retard = impayes.v.length - pause;
    const morceaux = [retard ? `${pluriel(retard, 'famille')} en retard` : null, pause ? `${pause} en pause` : null].filter(Boolean);
    lignes.push({ sujet: 'paiements', titre: 'Paiements', etat: 'ok',
      texte: morceaux.length ? `${morceaux.join(', ')} : relances, pause et arrêt se font tout seuls.` : 'Aucun impayé.' });
  }

  // 6. Chat et IA (l'e-mail part déjà au moment du refus : cle-ia.js).
  if (!cleIa.ok) illisible('ia', 'Chat et IA');
  else {
    const cle = cleIa.v.cle && maintenant - cleIa.v.cle < JOUR;
    const credit = cleIa.v.credit && maintenant - cleIa.v.credit < JOUR;
    // Panne d'Anthropic (23/12) : 3 échecs ou plus dans la dernière heure (l'e-mail part au 3e, cle-ia.js).
    const echecs = (cleIa.v.echecs || []).filter((t) => maintenant - t < require('./cle-ia').PANNE_FENETRE).length;
    const panneIa = echecs >= require('./cle-ia').PANNE_SEUIL;
    lignes.push({ sujet: 'ia', titre: 'Chat et IA', etat: cle || credit || panneIa ? 'panne' : 'ok',
      texte: credit ? 'Crédit Anthropic épuisé : le chat répond « indisponible ».' : cle ? 'Clé Anthropic refusée : le chat répond « indisponible ».'
        : panneIa ? `Anthropic ne répond pas (${echecs} échecs dans l'heure) : le chat répond « indisponible ».` : 'Rien à signaler.' });
  }

  // 6 bis. Codes SMS (23/12) : OVH a refusé le dernier envoi, et aucun SMS n'est parti depuis (e-mail déjà parti,
  // code-telephone.js). Rouge 24 h au plus : sans nouvelle demande de code, on ne sait plus.
  if (smsOvh) {
    if (!smsOvh.ok) illisible('sms', 'Codes SMS');
    else {
      const { echec, succes, cause } = smsOvh.v;
      const enPanne = !!echec && maintenant - echec < JOUR && (!succes || succes < echec);
      lignes.push({ sujet: 'sms', titre: 'Codes SMS', etat: enPanne ? 'panne' : 'ok',
        texte: enPanne ? `OVH refuse l'envoi${cause ? ` (${cause})` : ''} : les codes de confirmation du numéro ne partent plus.` : 'Rien à signaler.' });
    }
  }

  // 6 ter. Services extérieurs (29/12).
  if (services) {
    if (!services.ok) illisible('services', 'Services extérieurs');
    else lignes.push(require('./services-externes').ligne(services.v));
  }

  // 6 quater. Crédits payés d'avance : SMS et Claude (29/12).
  if (credits) {
    if (!credits.ok) illisible('credits', 'Crédits');
    else lignes.push(require('./credits').ligne(credits.v));
  }

  // 7. Erreurs de l'appli des proches (boîte noire) : à regarder, jamais un e-mail (trop bavard).
  if (!incidents.ok) illisibles.add('incidents');
  else {
    const appli = incidents.v.filter((r) => r === ERREURS_APPLI || r.startsWith('appli-')).length;
    const appels = incidents.v.length - appli;
    // Relais des appels absent (08/12 : rien ne le signalait ; sur la carte SIM, aucun appel vidéo ne passe sans lui).
    // Un e-mail, une fois par jour au plus.
    const sansRelais = incidents.v.filter((r) => r.endsWith(SANS_RELAIS)).length;
    if (sansRelais) problemes.push({ cle: `relais:${new Date(maintenant).toISOString().slice(0, 10)}`, titre: 'Appels vidéo : le relais ne répond pas',
      detail: `${pluriel(sansRelais, 'appel')} n'${sansRelais > 1 ? 'ont' : 'a'} pas pu se relier en 24 h, sans relais disponible. Sans relais, les appels vidéo ne passent pas entre deux réseaux (carte SIM de la tablette, 4G). Vérifier dans la console Firebase que config/turn existe, et l'état du service des identifiants chez Cloudflare (Workers, Realtime TURN).` });
    lignes.push({ sujet: 'incidents', titre: 'Erreurs signalées par les applis', etat: sansRelais ? 'panne' : auSeuil(appli + appels, nbTablettes, SEUILS_SYSTEME.incidents) ? 'attention' : 'ok',
      texte: appli + appels ? `${appli ? `${pluriel(appli, 'erreur')} de l'appli` : ''}${appli && appels ? ', ' : ''}${appels ? `${pluriel(appels, 'appel')} raté${appels > 1 ? 's' : ''}` : ''} en 24 h.${sansRelais ? ' Le relais des appels vidéo ne répond pas.' : ''}` : 'Aucune en 24 h.' });
  }

  // 8. Sauvegarde. Plus de 8 jours sans réussite : l'e-mail part déjà (sauvegarde-alerte.js). Un ÉCHEC noté par le PC
  // (outils/admin/sauvegarder.js : dernierEchec, erreur) : un e-mail ici dans l'heure, une fois par échec (04/12 : la
  // sauvegarde n'avait réussi qu'une fois en 8 jours sans que personne le sache).
  if (!sauvegarde.ok) illisibles.add('sauvegarde');
  else {
    const v = sauvegarde.v || {};
    const ligne = require('./sauvegarde-alerte').ligneAFaire(v, maintenant);
    const reussie = ms(v.derniereReussie);
    const echec = ms(v.dernierEchec);
    const echoue = echec && (!reussie || echec > reussie);
    if (echoue) {
      // Clé = la dernière réussite : UN e-mail par série d'échecs (la tâche réessaie à chaque allumage et chaque midi ;
      // avant, chaque nouvel essai raté refaisait un e-mail). Une réussite puis un nouvel échec : nouvel e-mail.
      problemes.push({ cle: `sauvegarde-echec:${reussie || 0}`, titre: 'La sauvegarde de la base a échoué',
        detail: `Le ${heureParis(echec)} : ${v.erreur || 'raison inconnue'}. ${reussie ? `La dernière réussie date du ${heureParis(reussie)}.` : 'Aucune sauvegarde réussie pour l\'instant.'} Elle réessaiera seule au prochain allumage du PC ou à midi ; si l'échec revient, donnez ce message à Claude.` });
    }
    lignes.push({ sujet: 'sauvegarde', titre: 'Sauvegarde de la base', etat: ligne || echoue ? 'panne' : 'ok',
      texte: echoue ? `Échec le ${heureParis(echec)}${ligne ? ', et en retard (voir À faire)' : ''}.` : ligne ? 'En retard (voir À faire).'
        : reussie ? `À jour : dernière le ${heureParis(reussie)}.` : 'Pas encore de sauvegarde notée.' });
  }

  // 9. Mises à jour des tablettes (maj-tablettes.js) : une tablette en ligne qui ne prend pas la version publiée.
  if (maj && !maj.ok) illisible('maj', 'Mises à jour des tablettes');
  else if (maj) {
    const c = require('./maj-tablettes').constatMaj(maj.v, maintenant);
    problemes.push(...c.problemes);
    lignes.push(c.ligne);
  }

  // 10. Dépenses Google (budget.js) : où en est la facture du mois, le mode économie, et surtout le coupe-circuit
  // lui-même : sans relevé de Google depuis 2 jours, ou sans le droit de couper, il ne protège plus rien.
  if (budget && !budget.ok) illisible('depenses', 'Dépenses Google');
  else if (budget) {
    const c = require('./budget').ligneEtat(budget.v, maintenant);
    if (c.probleme) problemes.push(c.probleme);
    lignes.push(c.ligne);
  }

  return { lignes, problemes, secours, courrielsEnPanne, illisibles, battements: doc.battements || {}, doc, familles: fam };
}

// Pour l'admin : seulement les lignes, avec l'heure du constat.
async function etatPourAdmin(db, options = {}) {
  const maintenant = options.maintenant || Date.now();
  const c = await constat(db, { ...options, maintenant });
  return { le: maintenant, lignes: c.lignes };
}

// Le texte de l'e-mail à Papote : une ligne en gras (quoi faire), puis une ligne par nouveauté.
function courrielPapote(nouveaux) {
  const titre = nouveaux.length === 1 ? nouveaux[0].titre : `Papote : ${nouveaux.length} choses à regarder`;
  const detail = nouveaux.length === 1
    ? ['Ouvrez l\'admin : la carte « État de Papote » de l\'accueil dit où en est chaque chose.', nouveaux[0].detail]
    : ['Ouvrez l\'admin : la carte « État de Papote » de l\'accueil dit où en est chaque chose.', ...nouveaux.map((p) => `${p.titre}. ${p.detail}`)];
  return { titre, detail };
}

// Attente entre la notification d'une alerte de tablette (alertes.js, alerteLe) et l'e-mail de secours à la famille quand
// aucun téléphone ne l'a reçue (Tanguy, 14/12 : « certains arrivent trop vite ») : débranchée depuis 1 h + 3 h = vers 4 h ;
// muette depuis 1 h 40 + 1 h 20 = vers 3 h. Avant : au bilan de l'heure qui suivait la notification.
const ATTENTE_COURRIEL_FAMILLE = { debranchee: 3 * 3600e3, silence: 80 * 60e3 };

// Le bilan de chaque heure. prevenir(titre, detail) : e-mail à Papote (lève une erreur si l'envoi échoue) ;
// secourir(fid, uids, { titre, texte }) : e-mail de secours aux responsables (sonnerie-perdue.ecrire), rend le nombre
// d'e-mails partis. Rend { nouveaux, secours, sante }.
// credits : ce que credits.verifier vient de rendre, pas relu non plus.
// releveMaj : ce que releverMaj vient de rendre (index.js). Le relevé et le nombre de tablettes ne sont pas relus.
async function bilanSurveillance({ db, prevenir, secourir, responsables, messageTablette, maintenant = Date.now(), lectures, releveMaj = null, credits = null, estActif, logger = console }) {
  if (releveMaj) lectures = { ...(lectures || lecturesPar(db)), majTablettes: async () => releveMaj, tablettesTotal: async () => releveMaj.compte.enService ?? releveMaj.compte.total };
  if (credits) lectures = { ...(lectures || lecturesPar(db)), credits: async () => credits };
  const c = await constat(db, { maintenant, lectures, estActif });
  const doc = c.doc || {};
  const avant = doc.signales || {};
  const signales = {};
  const nouveaux = [];
  for (const p of c.problemes) {
    signales[p.cle] = avant[p.cle] || maintenant;
    if (!avant[p.cle] && !p.deja && !p.famille) nouveaux.push(p);
  }
  // Anti-rafale : ce qui n'est plus vu est oublié, SAUF si son sujet n'a pas pu être lu cette fois-ci, ou si c'est un
  // problème « du jour » (e-mails bloqués, quota) qui va et vient autour du seuil : un seul e-mail par jour.
  const aujourdhui = new Date(maintenant).toISOString().slice(0, 10);
  for (const [cle, le] of Object.entries(avant)) {
    if (signales[cle]) continue;
    const sujet = SUJET_DE_CLE[cle.split(':')[0]];
    if ((sujet && c.illisibles.has(sujet)) || cle.endsWith(`:${aujourdhui}`)) signales[cle] = le;
  }
  let envoye = !nouveaux.length;
  if (nouveaux.length) {
    const { titre, detail } = courrielPapote(nouveaux);
    try {
      await prevenir(titre, detail);
      envoye = true;
    } catch (e) {
      // Pas parti : on ne les note pas, le bilan suivant réessaie (et la page santé passe au rouge si ça dure).
      logger.error(`Surveillance : e-mail à Papote non envoyé (${titre})`, e.message);
      for (const p of nouveaux) delete signales[p.cle];
    }
  }

  // E-mails de secours aux familles dont l'alerte de tablette n'a atteint aucun téléphone, si l'alerte dure encore.
  const dejaSecourus = doc.courrielsFamille || {};
  const courrielsFamille = {};
  for (const [cle, le] of Object.entries(dejaSecourus)) if (maintenant - le < 3 * JOUR) courrielsFamille[cle] = le;
  let secoursPartis = 0;
  if (secourir && c.secours.length) {
    const enCours = new Map();
    try {
      const actuelles = await (lectures || lecturesPar(db)).tablettesEnAlerte();
      for (const t of actuelles) enCours.set(`${t.type}:${t.fid}/${t.uid}`, t);
    } catch (e) { logger.warn('Surveillance : tablettes illisibles', e.message); }
    for (const s of c.secours) {
      if (courrielsFamille[s.cle] || !enCours.has(`${s.type}:${s.fid}/${s.uid}`)) continue;
      // Pas trop tôt (Tanguy, 14/12) : la notification part à 1 h (débranchée) ou 1 h 40 (ne répond plus), l'e-mail
      // seulement vers 4 h et 3 h, si c'est toujours le cas, et en journée (8 h-20 h, heures.js) ; sinon l'heure
      // suivante regarde de nouveau.
      const debut = enCours.get(`${s.type}:${s.fid}/${s.uid}`).le || 0;
      if (maintenant - debut < (ATTENTE_COURRIEL_FAMILLE[s.type] || 0) || !require('./heures').deJour(maintenant)) continue;
      const famille = c.familles.get(s.fid);
      if (!famille) continue;
      try {
        const uids = await responsables(s.fid, famille);
        const n = await secourir(s.fid, uids, messageTablette(s.type, require('./nom-famille').nomOuProche(famille), enCours.get(`${s.type}:${s.fid}/${s.uid}`)));
        // ecrire() n'échoue jamais : il rend le nombre d'e-mails partis. 0 (Brevo en panne, ou personne avec un
        // e-mail) : pas noté, l'heure suivante réessaie tant que l'alerte dure (avant : noté comme parti, jamais refait).
        if (n > 0) courrielsFamille[s.cle] = maintenant;
        secoursPartis += n || 0;
      } catch (e) {
        logger.error(`Surveillance : e-mail de secours famille ${s.fid} non envoyé`, e.message);
      }
    }
  }

  // Page santé : rouge si les e-mails ne partent plus (même vers Papote), pour que Google prévienne à la place.
  const raisons = [];
  if (c.courrielsEnPanne || !envoye) raisons.push('courriels');
  const etatSante = { ok: !raisons.length, raisons, le: Timestamp.fromMillis(maintenant) };
  await db.doc(DOCUMENT).set({ signales, courrielsFamille, bilanLe: Timestamp.fromMillis(maintenant), sante: etatSante }, { mergeFields: ['signales', 'courrielsFamille', 'bilanLe', 'sante'] });
  return { nouveaux: nouveaux.map((p) => p.cle), envoye, secours: secoursPartis, sante: etatSante };
}

// La page santé (fonction HTTP publique) : une lecture, gardée 60 s en mémoire contre les appels en rafale.
function pageSante(db, { horloge = () => Date.now() } = {}) {
  let cache = null;
  return async (req, res) => {
    const maintenant = horloge();
    try {
      if (!cache || maintenant - cache.le > MINUTE) {
        const s = await db.doc(DOCUMENT).get();
        cache = { le: maintenant, doc: s.exists ? s.data() : {} };
      }
      const r = sante(cache.doc, maintenant);
      res.set('Cache-Control', 'no-store');
      res.status(r.ok ? 200 : 503).send(r.ok ? 'ok' : `en panne : ${r.raisons.join(', ')}`);
    } catch (e) {
      res.status(503).send('en panne : base illisible');
    }
  };
}

module.exports = {
  DOCUMENT, RETARDS, SEUILS_SYSTEME, auSeuil, COURRIELS_EN_PANNE, QUOTA_ALERTE,
  battre, tachesArretees, sante, constat, etatPourAdmin, courrielPapote, bilanSurveillance, pageSante, lecturesPar,
};
