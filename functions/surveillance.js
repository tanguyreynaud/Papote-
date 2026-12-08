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
//      - une tablette ne répond plus depuis 24 h (la famille a eu sa notification au bout d'1 h 40) : dans l'admin
//        seulement, PAS d'e-mail à Papote depuis le 08/12 (l'affaire de la famille) ;
//      - une alerte (tablette, pas vue, envois non vus, SOS, appel…) n'a atteint AUCUN téléphone : dans l'admin
//        seulement, PAS d'e-mail à Papote depuis le 08/12. Pour « ne répond
//        plus » et « débranchée », la famille reçoit aussi l'e-mail de secours ici (alertesTablettes n'a pas les clés
//        d'envoi d'e-mails), au plus 1 h après, une fois par épisode, comme pour « pas vue » (Tanguy, 03/12) ;
//      - un abonnement impayé (premier refus du mois, puis pause) ;
//      - une tablette en ligne qui n'a pas pris la version publiée pour son canal en 6 heures, une version de test
//        prise par aucune tablette, les fichiers de version illisibles (maj-tablettes.js, 08/12) ;
//      - des e-mails importants qui ne partent plus (Brevo en panne : 3 ou plus en attente d'un nouvel essai), ou le
//        quota du jour presque atteint (240 sur 300).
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
const MUETTE_LONGTEMPS = 24 * HEURE;
const COURRIELS_EN_PANNE = 3; // e-mails importants en attente d'un nouvel essai : Brevo ne répond sans doute plus
// Plafond du jour de Brevo (quota-courriels.js, 300 par défaut) : alerte à 80 %, soit 240.
const { PLAFOND_JOUR } = require('./quota-courriels');
const QUOTA_ALERTE = Math.round(PLAFOND_JOUR * 0.8);
const FENETRE_ALERTES = 26 * HEURE; // alertes relues à chaque bilan (un bilan sauté ne perd rien)
// Sujet de chaque sorte de problème (début de sa clé) : quand ce sujet n'a pas pu être lu, ce qui était déjà signalé
// est gardé (sinon une lecture ratée d'une heure faisait repartir tous les e-mails à l'heure suivante).
const SUJET_DE_CLE = { tache: 'taches', muette: 'tablettes', 'sans-telephone': 'notifications', courriels: 'courriels', quota: 'courriels', impaye: 'paiements', 'sauvegarde-echec': 'sauvegarde', maj: 'maj', 'maj-test-personne': 'maj', 'maj-flux': 'maj' };
const ERREURS_APPLI = 'erreur-appli';

const ms = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v instanceof Date ? v.getTime() : typeof v === 'number' ? v : null);
const heureParis = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
function duree(t) {
  const h = Math.floor(t / HEURE);
  if (h >= 48) return `${Math.floor(h / 24)} jours`;
  if (h >= 1) return pluriel(h, 'heure');
  return pluriel(Math.max(1, Math.round(t / MINUTE)), 'minute');
}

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
      .map((d) => ({ fid: d.ref.parent.parent.id, uid: d.id, nom: d.get('name') || d.get('prenom') || null, type: d.get('alerteType'), le: ms(d.get('alerteLe')), lastOnline: ms(d.get('lastOnline')) })),
    familles: async (fids) => {
      if (!fids.length) return new Map();
      const snaps = await db.getAll(...fids.map((fid) => db.doc(`families/${fid}`)), { fieldMask: ['name', 'abonnement', 'createdBy', 'admins'] });
      return new Map(snaps.filter((s) => s.exists).map((s) => [s.id, s.data()]));
    },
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
      const [cle, credit] = await db.getAll(db.doc(require('./cle-ia').DOCUMENT), db.doc(require('./cle-ia').DOCUMENT_CREDIT));
      return { cle: cle.exists ? ms(cle.get('dernierRefusLe')) : null, credit: credit.exists ? ms(credit.get('dernierRefusLe')) : null };
    },
    sauvegarde: async () => { const s = await db.doc(require('./sauvegarde-alerte').DOCUMENT).get(); return s.exists ? s.data() : null; },
    // Relevé des mises à jour des tablettes (maj-tablettes.js, refait chaque heure juste avant le bilan).
    majTablettes: async () => { const s = await db.doc(require('./maj-tablettes').DOCUMENT).get(); return s.exists ? s.data() : null; },
    incidents: async (depuis) => (await db.collection('incidentsAppels').where('le', '>', Timestamp.fromMillis(depuis)).limit(500).get()).docs
      .map((d) => String(d.get('raison') || '')),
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
  const [surv, enAlerte, impayes, alertes, courriels, quota, cleIa, sauvegarde, incidents, maj] = await Promise.all([
    lire(lectures.surveillance), lire(lectures.tablettesEnAlerte), lire(lectures.impayes), lire(lectures.alertes, depuisAlertes),
    lire(lectures.courriels), lire(lectures.quota), lire(lectures.cleIa), lire(lectures.sauvegarde), lire(lectures.incidents, maintenant - JOUR),
    // Lecture absente (essais qui ne donnent que les leurs) : la ligne n'est pas ajoutée.
    lectures.majTablettes ? lire(lectures.majTablettes) : null,
  ]);
  const doc = surv.ok ? surv.v : {};
  const fids = [...new Set([...(enAlerte.ok ? enAlerte.v : []).map((t) => t.fid), ...(alertes.ok ? alertes.v : []).map((a) => a.fid).filter(Boolean)])];
  const familles = (await lire(lectures.familles, fids));
  const fam = familles.ok ? familles.v : new Map();
  const nomFamille = (fid) => (fam.get(fid) && fam.get(fid).name) || 'sans nom';
  const lignes = [];
  const problemes = [];
  const secours = [];
  const illisibles = new Set();
  const illisible = (sujet, titre) => { illisibles.add(sujet); lignes.push({ sujet, titre, etat: 'attention', texte: 'Impossible à vérifier pour l\'instant.' }); };

  // 1. Tâches automatiques.
  {
    const arretees = tachesArretees(doc.battements, maintenant);
    const jamais = Object.keys(RETARDS).filter((n) => !ms((doc.battements || {})[n]));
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
    } else if (jamais.length === Object.keys(RETARDS).length) {
      lignes.push({ sujet: 'taches', titre: 'Tâches automatiques', etat: 'attention', texte: 'Pas encore de nouvelles : la surveillance démarre à la prochaine publication.' });
    } else {
      lignes.push({ sujet: 'taches', titre: 'Tâches automatiques', etat: 'ok', texte: 'Tout tourne.' });
    }
  }

  // 2. Tablettes : « ne répond plus » depuis 24 h = à toi de jouer ; avant, la famille est prévenue.
  if (!enAlerte.ok) illisible('tablettes', 'Tablettes');
  else {
    const actives = enAlerte.v.filter((t) => { const f = fam.get(t.fid); return f && estActif(f.abonnement); });
    const muettes = actives.filter((t) => t.type === 'silence');
    const longues = muettes.filter((t) => maintenant - (t.lastOnline || t.le || maintenant) > MUETTE_LONGTEMPS);
    const debranchees = actives.filter((t) => t.type === 'debranchee');
    for (const t of longues) {
      const depuis = t.lastOnline || t.le;
      // famille : l'affaire de la famille, déjà prévenue (prise, box, Wi-Fi). Visible dans l'admin, JAMAIS un e-mail à
      // Papote (Tanguy, 08/12 : « c'est le problème de la famille, à 1 000 familles je ne veux pas ce genre d'alerte »).
      problemes.push({ famille: true, cle: `muette:${t.fid}/${t.uid}:${t.le || ''}`, titre: `Tablette de la famille ${nomFamille(t.fid)} muette depuis ${duree(maintenant - depuis)}`,
        detail: `Elle n'a plus donné de nouvelles depuis le ${heureParis(depuis)}. La famille a eu une notification, rien n'a changé : un appel à la famille peut aider (box, prise, Wi-Fi).` });
    }
    const morceaux = [
      longues.length ? `${pluriel(longues.length, 'tablette')} muette${longues.length > 1 ? 's' : ''} depuis plus de 24 h (famille prévenue)` : null,
      muettes.length - longues.length ? `${muettes.length - longues.length} ne répond${muettes.length - longues.length > 1 ? 'ent' : ''} plus (famille prévenue)` : null,
      debranchees.length ? `${pluriel(debranchees.length, 'débranchée')} (famille prévenue)` : null,
    ].filter(Boolean);
    // Jamais rouge : rien ici n'est à faire par Papote (une carte SIM ou une mise à jour en panne ont leur ligne).
    lignes.push({ sujet: 'tablettes', titre: 'Tablettes', etat: morceaux.length ? 'attention' : 'ok',
      texte: morceaux.length ? `${morceaux.join(', ')}.` : 'Toutes donnent des nouvelles.' });
  }

  // 3. Notifications : une alerte qui n'a atteint aucun téléphone.
  if (!alertes.ok) illisible('notifications', 'Notifications des familles');
  else {
    const genres = require('./journal-alertes').GENRES;
    // Les alertes de paiement partent aussi par e-mail au client : 0 téléphone n'y est pas une panne.
    const vides = alertes.v.filter((a) => a.telephones === 0 && !['impaye', 'pause', 'forfait'].includes(a.genre));
    const recentes = vides.filter((a) => maintenant - (a.le || 0) < JOUR);
    for (const a of vides) {
      problemes.push({ famille: true, cle: `sans-telephone:${a.id}`, titre: `Alerte sans aucun téléphone : famille ${nomFamille(a.fid)}`,
        detail: `« ${genres[a.genre] || a.genre} » le ${heureParis(a.le)} : aucun téléphone de la famille n'a reçu la notification. Les responsables reçoivent un e-mail de secours ; vérifier que quelqu'un a bien l'appli avec les notifications autorisées.` });
      if (['silence', 'debranchee'].includes(a.genre) && a.fid && a.tablette) secours.push({ cle: `${a.genre}:${a.fid}/${a.tablette}:${a.id}`, fid: a.fid, uid: a.tablette, type: a.genre });
    }
    const total = alertes.v.filter((a) => maintenant - (a.le || 0) < JOUR).length;
    // L'affaire de la famille (appli pas installée, notifications coupées) : ses responsables reçoivent l'e-mail de
    // secours. Orange pour information, jamais rouge, jamais un e-mail à Papote.
    lignes.push({ sujet: 'notifications', titre: 'Notifications des familles', etat: recentes.length ? 'attention' : 'ok',
      texte: recentes.length ? `${pluriel(recentes.length, 'alerte')} sur ${total} n'${recentes.length > 1 ? 'ont' : 'a'} atteint aucun téléphone en 24 h (e-mail de secours envoyé à la famille).`
        : total ? `${pluriel(total, 'alerte')} en 24 h, toutes reçues sur au moins un téléphone.` : 'Aucune alerte en 24 h.' });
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
      detail: `${enEssai} e-mails importants attendent un nouvel essai : Brevo ne répond sans doute plus. Regarder brevo.com (état du compte, quota) ; ils repartiront seuls à l'heure suivante.` });
    if (n != null && n >= QUOTA_ALERTE) problemes.push({ cle: `quota:${new Date(maintenant).toISOString().slice(0, 10)}`, titre: `Quota d'e-mails presque atteint : ${n} sur ${PLAFOND_JOUR} aujourd'hui`,
      detail: `Au-delà de ${PLAFOND_JOUR}, Brevo refuse les e-mails du jour (offre gratuite). Les plus importants passent en premier ; passer à une offre payante si cela se répète.` });
    const morceaux = [
      courrielsEnPanne ? `${enEssai} e-mails ne partent plus` : enEssai ? `${enEssai} en attente d'un nouvel essai` : null,
      aFaire ? `${aFaire} perdu${aFaire > 1 ? 's' : ''} (voir À faire)` : null,
      n != null ? `${n} sur ${PLAFOND_JOUR} aujourd'hui` : null,
    ].filter(Boolean);
    lignes.push({ sujet: 'courriels', titre: 'E-mails', etat: courrielsEnPanne || (n != null && n >= QUOTA_ALERTE) ? 'panne' : enEssai || aFaire ? 'attention' : 'ok',
      texte: `${morceaux.join(', ') || 'Tout part'}.` });
  }

  // 5. Paiements.
  if (!impayes.ok) illisible('paiements', 'Paiements');
  else {
    for (const f of impayes.v) {
      problemes.push({ cle: `impaye:${f.fid}:${f.statut}`, titre: f.statut === 'suspendu' ? `Famille ${f.nom || 'sans nom'} : Papote en pause pour impayé` : `Famille ${f.nom || 'sans nom'} : paiement refusé`,
        detail: f.statut === 'suspendu' ? 'La tablette est en pause. La famille a été prévenue ; voir la famille dans l\'admin, bloc « Impayé ».'
          : 'Le prélèvement du mois a été refusé. La famille a eu une notification et un e-mail ; la tablette se met en pause au bout de 7 jours sans règlement.' });
    }
    lignes.push({ sujet: 'paiements', titre: 'Paiements', etat: impayes.v.length ? 'panne' : 'ok',
      texte: impayes.v.length ? `${pluriel(impayes.v.length, 'famille')} en retard de paiement (voir À faire).` : 'Aucun impayé.' });
  }

  // 6. Chat et IA (l'e-mail part déjà au moment du refus : cle-ia.js).
  if (!cleIa.ok) illisible('ia', 'Chat et IA');
  else {
    const cle = cleIa.v.cle && maintenant - cleIa.v.cle < JOUR;
    const credit = cleIa.v.credit && maintenant - cleIa.v.credit < JOUR;
    lignes.push({ sujet: 'ia', titre: 'Chat et IA', etat: cle || credit ? 'panne' : 'ok',
      texte: credit ? 'Crédit Anthropic épuisé : le chat répond « indisponible ».' : cle ? 'Clé Anthropic refusée : le chat répond « indisponible ».' : 'Rien à signaler.' });
  }

  // 7. Erreurs de l'appli des proches (boîte noire) : à regarder, jamais un e-mail (trop bavard).
  if (incidents.ok) {
    const appli = incidents.v.filter((r) => r === ERREURS_APPLI || r.startsWith('appli-')).length;
    const appels = incidents.v.length - appli;
    lignes.push({ sujet: 'incidents', titre: 'Erreurs signalées par les applis', etat: appli + appels >= 10 ? 'attention' : 'ok',
      texte: appli + appels ? `${appli ? `${pluriel(appli, 'erreur')} de l'appli` : ''}${appli && appels ? ', ' : ''}${appels ? `${pluriel(appels, 'appel')} raté${appels > 1 ? 's' : ''}` : ''} en 24 h.` : 'Aucune en 24 h.' });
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
        detail: `Le ${heureParis(echec)} : ${v.erreur || 'raison inconnue'}. ${reussie ? `La dernière réussie date du ${heureParis(reussie)}.` : 'Aucune sauvegarde réussie pour l\'instant.'} Elle réessaiera seule au prochain allumage du PC ou à midi ; si l'échec revient, donnez à Claude le fichier journal.txt du dossier .papote\\sauvegarde-hebdo.` });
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

// Le bilan de chaque heure. prevenir(titre, detail) : e-mail à Papote (lève une erreur si l'envoi échoue) ;
// secourir(fid, uids, { titre, texte }) : e-mail de secours aux responsables (sonnerie-perdue.ecrire), rend le nombre
// d'e-mails partis. Rend { nouveaux, secours, sante }.
async function bilanSurveillance({ db, prevenir, secourir, responsables, messageTablette, maintenant = Date.now(), lectures, estActif, logger = console }) {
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
    const enCours = new Set();
    try {
      const actuelles = await (lectures || lecturesPar(db)).tablettesEnAlerte();
      for (const t of actuelles) enCours.add(`${t.type}:${t.fid}/${t.uid}`);
    } catch (e) { logger.warn('Surveillance : tablettes illisibles', e.message); }
    for (const s of c.secours) {
      if (courrielsFamille[s.cle] || !enCours.has(`${s.type}:${s.fid}/${s.uid}`)) continue;
      const famille = c.familles.get(s.fid);
      if (!famille) continue;
      try {
        const uids = await responsables(s.fid, famille);
        const n = await secourir(s.fid, uids, messageTablette(s.type, famille.name || 'Mamie'));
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
  DOCUMENT, RETARDS, MUETTE_LONGTEMPS, COURRIELS_EN_PANNE, QUOTA_ALERTE,
  battre, tachesArretees, sante, constat, etatPourAdmin, courrielPapote, bilanSurveillance, pageSante, lecturesPar,
};
