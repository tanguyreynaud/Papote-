// Petits rappels aux proches (Tanguy, 20/11/2026, à tour de rôle depuis le 08/12) : « Une photo pour Mamie Emma ? » sur
// le téléphone d'un proche. Sans reproche, 18 h en semaine et 11 h le week-end (taches.js), jamais la nuit.
//
// À tour de rôle (Tanguy, 08/12) : on part de ce que la personne âgée a reçu, pas de chaque proche.
//   - elle a reçu quelque chose dans les 7 derniers jours (jours de Paris), de n'importe qui : personne n'est relancé ;
//     photo, vidéo ou message écrit, et aussi un appel décroché d'au moins une minute (09/12) ; pas un rappel
//     (médicament, rendez-vous), pas un appel manqué ;
//   - rien depuis 7 jours : UN SEUL proche de la famille reçoit le rappel ce jour-là, celui dont le dernier envoi (ou
//     l'arrivée, s'il n'a jamais rien envoyé) est le plus ancien. Le lendemain, si toujours rien, c'est le suivant ;
//   - un même proche : un rappel par semaine au plus ; après 2 rappels restés sans envoi, un par mois. Son compte
//     repart de zéro dès qu'il envoie quelque chose.
// Avant le 08/12, chaque proche était relancé après 7 jours sans envoi de SA part : une famille arrivée le même jour
// recevait le rappel le même soir (six photos d'un coup, puis plus rien), même si la tablette venait d'en recevoir.
//
// Rien quand ce n'est pas le moment :
//   - abonnement pas actif, ou famille en pause hospitalisation ;
//   - la tablette ne répond plus, ou « pas vue depuis N jours » (alertes.js) : la famille est déjà prévenue, et une
//     photo que personne ne regarde ne sert à rien ;
//   - proche arrivé il y a moins de 7 jours, en attente d'un responsable, ou la tablette elle-même ;
//   - proche qui a coupé « Petits rappels » (members/{uid}/private/push.rappelsPhotos == false, appli, Réglages) :
//     il est sauté, le rappel du jour va au suivant.
// Le texte dit le fait et quoi faire (09/12) : « Mamie Emma n'a rien reçu depuis 7 jours », « Envoyez-lui une photo de
// votre journée ».
// Ce sont des messages du service, pas des nouvelles de Papote : aucun rapport avec la case « nouvelles » ni avec le
// flux d'annonces de l'envoyeur (mail.js : pas de lien de désinscription, donc flux de service).
// Le compte des rappels est sur la fiche du proche : relancePhotos = { le, n } (écrit par le serveur seulement).
// Coût : une lecture des familles, de leurs membres et de leurs envois du dernier mois, une fois par jour.

const { logger } = require('firebase-functions/v2');
const { estActif } = require('./abonnement');
const { db: base } = require('./base');
const { envoyer } = require('./push');
const alertes = require('./alertes');
const sonnerie = require('./sonnerie-perdue');

const JOUR = 24 * 3600_000;
// 7 jours et non plus 2 (Tanguy, 14/12) : tous les 2 jours, c'était trop souvent pour une famille qui envoie déjà.
const SANS_ENVOI = 7 * JOUR; // le proche lui-même : rien envoyé (ni arrivé) depuis 7 jours
const JOURS_SANS_RIEN = 7; // la personne âgée : rien reçu depuis 7 jours (jours de Paris)
const ENTRE_RELANCES = 7 * JOUR;
const ENTRE_RELANCES_LONG = 30 * JOUR;
const RELANCES_AVANT_LONG = 2;
// Les appels relus : ceux des 7 derniers jours suspendent le rappel du tour, ceux du mois comptent pour le coucou.
const FENETRE_APPELS = 31 * JOUR;
const APPEL_MINIMUM = 60_000; // du lancement à la fin, sonnerie comprise
const FENETRE_ENVOIS = 31 * JOUR; // les envois relus pour trouver le dernier de chaque proche

// Le petit coucou personnel (Tanguy, 15/12 : « les gens oublient ») : le tour ne part que si la personne âgée n'a rien
// reçu de personne. Dans une famille où un seul proche envoie, les autres n'étaient jamais rappelés. Désormais, chaque
// proche qui n'a rien envoyé (ni appelé) depuis 14 jours reçoit, à lui seul, un petit coucou : notification, sinon
// e-mail, avec le lien direct « Envoyer une photo ». Au plus un tous les 14 jours ; s'il n'en fait rien, de plus en plus
// espacé : 14 jours, 14 jours, puis 30, 30, puis 60. Son compte repart de zéro dès qu'il envoie quelque chose.
// Jamais le même jour que le rappel du tour dans la famille, jamais deux coucous le même jour dans une famille (le
// plus ancien d'abord, le suivant au prochain passage), et jamais à un proche relancé par le tour depuis moins de
// 14 jours. Même interrupteur « Petits rappels » que le tour.
const COUCOU_SANS_ENVOI = 14 * JOUR;
const COUCOU_ATTENTES = [14, 14, 30, 30, 60].map((j) => j * JOUR); // après le 1er, 2e, 3e, 4e, 5e coucou (et suivants) resté sans effet

// Décision pour le coucou d'un proche, sans dépendance (relances-photos.test.js).
//   dernierEnvoi : son dernier envoi ou appel (ms) ou null ; arrivee : joinedAt (ms) ; etat : rappelPerso { le, n } ;
//   tour : le dernier rappel du tour reçu par ce proche (ms) ou null.
// Renvoie { coucou, etat } : etat = ce qu'il faut écrire sur la fiche (null : rien à changer).
function decisionCoucou({ dernierEnvoi, arrivee, etat, tour, maintenant }) {
  const le = etat ? enMillis(etat.le) : null;
  let n = etat && Number.isInteger(etat.n) ? etat.n : 0;
  const remise = le != null && dernierEnvoi != null && dernierEnvoi > le;
  if (remise) n = 0;
  const rien = { coucou: false, etat: remise ? { le: null, n: 0 } : null };
  const depuis = Math.max(dernierEnvoi || 0, arrivee || 0);
  if (!depuis || maintenant - depuis < COUCOU_SANS_ENVOI) return rien;
  // Une heure de marge : la tâche part à l'heure pile à quelques secondes près.
  if (tour != null && maintenant - tour < COUCOU_SANS_ENVOI - 3600_000) return rien;
  const derniere = remise ? null : le;
  const attente = COUCOU_ATTENTES[Math.min(Math.max(n - 1, 0), COUCOU_ATTENTES.length - 1)];
  if (derniere != null && maintenant - derniere < attente - 3600_000) return rien;
  return { coucou: true, etat: { le: maintenant, n: n + 1 } };
}

function enMillis(date) {
  if (date == null) return null;
  if (typeof date === 'number') return date;
  if (date instanceof Date) return date.getTime();
  if (typeof date.toMillis === 'function') return date.toMillis();
  return null;
}

// Décision pour un proche, sans dépendance (relances-photos.test.js).
//   dernierEnvoi : son dernier envoi connu (ms) ou null ; arrivee : joinedAt (ms) ; etat : relancePhotos { le, n }.
// Renvoie { relancer, etat } : etat = ce qu'il faut écrire sur la fiche (null : rien à changer).
// relancer : ce proche PEUT recevoir le rappel aujourd'hui ; c'est le tour (relancesPhotos) qui en choisit un seul.
function decision({ dernierEnvoi, arrivee, etat, maintenant }) {
  const le = etat ? enMillis(etat.le) : null;
  let n = etat && Number.isInteger(etat.n) ? etat.n : 0;
  // Envoi après la dernière relance : on repart de zéro.
  const remise = le != null && dernierEnvoi != null && dernierEnvoi > le;
  if (remise) n = 0;
  const depuis = Math.max(dernierEnvoi || 0, arrivee || 0);
  if (!depuis || maintenant - depuis < SANS_ENVOI) {
    return { relancer: false, etat: remise ? { le: null, n: 0 } : null };
  }
  const derniere = remise ? null : le;
  const attente = n >= RELANCES_AVANT_LONG ? ENTRE_RELANCES_LONG : ENTRE_RELANCES;
  // Une heure de marge : la tâche part à l'heure pile à quelques secondes près, et à 11 h le week-end.
  if (derniere != null && maintenant - derniere < attente - 3600_000) {
    return { relancer: false, etat: remise ? { le: null, n: 0 } : null };
  }
  return { relancer: true, etat: { le: maintenant, n: n + 1 } };
}

// Numéro du jour à Paris (jours entiers depuis 1970) : « aujourd'hui ou hier » se compte en jours du calendrier.
function jourParis(ms) {
  const [a, m, j] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(ms)).split('-').map(Number);
  return Math.round(Date.UTC(a, m - 1, j) / JOUR);
}
// Un appel qui a vraiment eu lieu : décroché (la réponse est sur la fiche de l'appel) et au moins une minute entre
// son lancement et sa fin (sonnerie comprise). Renvoie le moment de sa fin (ms), ou null. Pure, testée.
function vraiAppel(appel) {
  const debut = enMillis(appel && appel.createdAt);
  const fin = enMillis(appel && appel.endedAt);
  if (!appel || !appel.answer || !debut || !fin || fin - debut < APPEL_MINIMUM) return null;
  return fin;
}

// La personne âgée n'a rien reçu depuis 7 jours (dernierRecu : ms du dernier envoi de la famille, ou null).
function rienRecu(dernierRecu, maintenant) {
  return dernierRecu == null || jourParis(maintenant) - jourParis(dernierRecu) >= JOURS_SANS_RIEN;
}

// L'ordre du tour : le proche dont le dernier envoi (ou l'arrivée) est le plus ancien d'abord ; à égalité, celui qui
// a été relancé il y a le plus longtemps. Pure, testée. candidats : [{ id, depuis, le }].
function ordreDuTour(candidats) {
  return [...candidats].sort((x, y) => (x.depuis - y.depuis) || ((x.le || 0) - (y.le || 0)) || (x.id < y.id ? -1 : 1));
}

// Texte (Tanguy, 09/12 : « ça veut rien dire » → clair et concret) : on dit ce qui se passe, puis quoi faire.
// « Mamie Emma n'a rien reçu depuis 7 jours » : le fait, sans « vous n'avez pas… » (personne n'est visé, c'est toute
// la famille) ni accord au féminin (Papi Jean : « Envoyez-lui », « elle » = la photo).
//   jours : jours entiers (de Paris) depuis le dernier envoi reçu ; null : rien reçu depuis plus d'un mois, ou jamais.
//   variante : laquelle des phrases TEXTES (0 par défaut). Le titre reste le fait, la 2e ligne change d'une fois sur
//   l'autre (Tanguy, 14/12 : « bien aléatoire », jamais le même rappel mécanique).
// Toutes neutres (un Papi comme une Mamie) : « lui », « sa tablette » ; « elle » ne désigne que la photo ou la vidéo.
const TEXTES = [
  'Envoyez-lui une photo de votre journée : elle s\'affiche tout de suite sur sa tablette.',
  'Votre repas, une balade, le jardin : une photo toute simple s\'affiche tout de suite sur sa tablette.',
  'Un petit message écrit fait aussi plaisir : il s\'affiche tout de suite sur sa tablette.',
  'Une courte vidéo pour dire bonjour ? Elle s\'affiche tout de suite sur sa tablette.',
  'Pas besoin d\'une belle photo : un instant de votre journée suffit à lui faire plaisir.',
  'Les enfants, un animal, la vue de votre fenêtre : une photo, et c\'est sur sa tablette.',
];
function message(nom, jours = null, variante = 0) {
  const depuis = !Number.isInteger(jours) || jours > 30 ? 'depuis longtemps' : `depuis ${Math.max(JOURS_SANS_RIEN, jours)} jours`;
  return {
    titre: `${nom || 'Votre proche'} n'a rien reçu ${depuis}`,
    texte: TEXTES[Number.isInteger(variante) && variante >= 0 ? variante % TEXTES.length : 0],
  };
}

// Le texte du coucou (Tanguy, 15-16/12 : « il faut que ce soit mignon », « Donne le sourire à Mamie Emma ») : une invitation, jamais un reproche. Pas de
// compte de jours dans la notification, pas de « vous n'avez pas… » (l'e-mail, lui, dit depuis quand : ligneNouvelle) ; neutre pour un Papi comme pour une Mamie (« lui », « sa tablette »).
// Cinq variantes (Tanguy, 16/12 : « Et si vous faisiez sourire Mamie Emma ? », « quelques variantes dans le cas où on
// relance plusieurs fois ») : la 1re au premier coucou, puis une autre au hasard, jamais la même deux fois de suite.
// Tournures toutes différentes (Tanguy, 16/12 : « tourne la formulation, là c'est 5 fois pareil ») : question,
// invitation, constat, exemple. Toujours une PHOTO (Tanguy, 16/12 : « il faut des photos, pas des messages »). Neutres pour un Papi (pas de « ravie », « contente »), jamais de reproche.
const COUCOUS = [
  ['Et si vous faisiez sourire {nom} ?', 'Une photo de votre journée, même toute simple : elle s\'affiche tout de suite sur sa tablette.'],
  ['Vous manquez à {nom}', 'Envoyez-lui une photo de votre journée : elle s\'affiche tout de suite sur sa tablette.'],
  ['Une photo de vous ferait plaisir à {nom}', 'Pas besoin d\'une belle photo : un instant de votre journée suffit, et il s\'affiche tout de suite sur sa tablette.'],
  ['Des nouvelles de vous, ça fait toujours plaisir', 'Une photo pour {nom} : elle s\'affiche tout de suite sur sa tablette.'],
  ['Prendre un instant pour {nom}', 'Votre repas, une balade, le ciel de chez vous : une photo, et c\'est tout de suite sur sa tablette.'],
];
function messageCoucou(nom, variante = 0) {
  const [titre, texte] = COUCOUS[Number.isInteger(variante) && variante >= 0 ? variante % COUCOUS.length : 0];
  const qui = nom || 'votre proche';
  return { titre: titre.replace('{nom}', qui), texte: texte.replace('{nom}', qui) };
}
// L'e-mail du coucou dit depuis quand le proche n'a pas donné de nouvelles (Tanguy, 16/12 : « Votre dernière nouvelle à
// Mamie Emma date de 15 jours ») : photo, vidéo, message ou vrai appel. Les envois ne sont relus que sur 31 jours : au-delà,
// « plus d'un mois ». Jamais rien envoyé depuis une arrivée récente : pas de ligne (ce serait un reproche).
function ligneNouvelle(nom, dernierEnvoi, arrivee, maintenant) {
  const qui = nom || 'votre proche';
  if (dernierEnvoi) {
    const j = jourParis(maintenant) - jourParis(dernierEnvoi);
    if (j < 2) return null;
    return `Votre dernière nouvelle à ${qui} date de ${j} jours.`;
  }
  if (!arrivee || maintenant - arrivee > FENETRE_ENVOIS) return `Votre dernière nouvelle à ${qui} date de plus d'un mois.`;
  return null;
}
// Le coucou suivant : la 1re variante si c'est le premier (precedente undefined), sinon une autre au hasard.
function varianteCoucou(precedente, hasard = Math.random) {
  if (!Number.isInteger(precedente)) return 0;
  const choix = COUCOUS.map((_, i) => i).filter((i) => i !== precedente);
  return choix[Math.min(choix.length - 1, Math.floor(hasard() * choix.length))];
}

// Une phrase au hasard, jamais la même que la dernière reçue par ce proche (precedente : son numéro, ou undefined).
function variante(precedente, hasard = Math.random) {
  const choix = TEXTES.map((_, i) => i).filter((i) => i !== precedente);
  return choix[Math.min(choix.length - 1, Math.floor(hasard() * choix.length))];
}

// L'heure du rappel change chaque jour et d'une famille à l'autre (Tanguy, 14/12) : en semaine 17 h, 18 h ou 19 h, le
// week-end 10 h, 11 h ou midi (taches.js lance la tâche à ces six heures). Le créneau d'une famille pour un jour est
// tiré de son identifiant et de la date : le même aux trois passages de la journée, donc jamais deux rappels le même
// jour dans une famille.
const CRENEAUX = { semaine: [17, 18, 19], weekend: [10, 11, 12] };
function heureEtJourParis(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { heure: Number(p.hour), weekend: p.weekday === 'Sat' || p.weekday === 'Sun' };
}
function creneauDe(fid, jour) {
  let h = 2166136261; // FNV-1a : rapide, sans dépendance, bien réparti
  for (const c of `${fid}:${jour}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 3;
}
// La famille a-t-elle son rappel à cette heure-ci ? `creneau` faux (essais, lancement à la main) : toujours oui.
function aSonHeure(fid, maintenant, creneau) {
  if (!creneau) return true;
  const { heure, weekend } = heureEtJourParis(maintenant);
  const k = CRENEAUX[weekend ? 'weekend' : 'semaine'].indexOf(heure);
  return k >= 0 && creneauDe(fid, jourParis(maintenant)) === k;
}

// La tablette répond et la personne a été vue récemment : sinon, pas de relance.
function tabletteRegardee(tablettes, famille, maintenant) {
  const reelles = tablettes.filter((t) => enMillis(t.lastOnline));
  if (!reelles.length) return false;
  if (reelles.every((t) => alertes.etatAlerte(t, maintenant) === 'silence')) return false;
  return !alertes.alertePasVueDue(tablettes, maintenant, famille.alertePasVueJours);
}

async function relancesPhotos({ db = base(), maintenant = Date.now(), pousser = envoyer, ecrire = sonnerie.ecrire, creneau = false, hasard = Math.random } = {}) {
  const enPause = await alertes.famillesEnPause(db, maintenant); // illisible : rien ne part, jamais envoyé à une famille en deuil
  const familles = await db.collection('families').get();
  let envoyees = 0;
  for (const fam of familles.docs) {
    const famille = fam.data();
    if (!aSonHeure(fam.id, maintenant, creneau)) continue;
    // Tablette déclarée en panne (families/{fid}.fin, 6e passe du 10/12) : plus de « Une photo pour Mamie ? … elle le
    // voit tout de suite sur sa tablette » pendant qu'on attend son retour (écran cassé, son coupé…).
    if (!estActif(famille.abonnement) || enPause.has(fam.id) || (famille.fin && famille.fin.etat === 'panne')) continue;
    try {
      const membres = await fam.ref.collection('members').get();
      const tablettes = require('./chez-papote').chezLaFamille(famille, membres.docs.filter((m) => m.get('role') === 'tablette')).map((m) => m.data());
      if (!tabletteRegardee(tablettes, famille, maintenant)) continue;
      const proches = membres.docs.filter((m) => m.get('role') === 'famille' && m.get('status') !== 'pending');
      if (!proches.length) continue;
      const envois = await fam.ref.collection('posts').where('createdAt', '>=', new Date(maintenant - FENETRE_ENVOIS)).get();
      const dernier = new Map();
      for (const p of envois.docs) {
        const auteur = p.get('authorUid');
        const quand = enMillis(p.get('createdAt'));
        if (auteur && quand && quand > (dernier.get(auteur) || 0)) dernier.set(auteur, quand);
      }
      // Ce que la personne âgée a reçu : tout envoi de la famille, sauf ceux de la tablette elle-même.
      const idsTablettes = new Set(membres.docs.filter((m) => m.get('role') === 'tablette').map((m) => m.id));
      let dernierRecu = null;
      for (const p of envois.docs) {
        const quand = enMillis(p.get('createdAt'));
        if (quand && !idsTablettes.has(p.get('authorUid')) && quand > (dernierRecu || 0)) dernierRecu = quand;
      }
      // Un appel décroché, avec une vraie conversation, compte aussi (09/12) : il suspend le rappel comme un envoi.
      // Un appel manqué, refusé ou raccroché tout de suite ne compte pas. Le texte, lui, ne parle que des envois.
      let dernierContact = dernierRecu;
      const parle = new Map(); // dernier vrai appel de chaque proche, dans un sens ou dans l'autre (pour le coucou)
      const appels = await fam.ref.collection('calls').where('createdAt', '>=', new Date(maintenant - FENETRE_APPELS)).get();
      for (const a of appels.docs) {
        const fin = vraiAppel(a.data());
        if (!fin) continue;
        if (fin > (dernierContact || 0)) dernierContact = fin;
        for (const uid of [a.get('callerUid'), a.get('calleeUid')]) if (uid && fin > (parle.get(uid) || 0)) parle.set(uid, fin);
      }
      const aRelancer = rienRecu(dernierContact, maintenant);
      const nom = require('./nom-famille').nomDonne(famille);
      const ici = `https://app.mapapote.fr/?famille=${encodeURIComponent(fam.id)}`;
      // Joindre un proche : notification, sinon e-mail (aucun téléphone atteint : notifications pas autorisées,
      // téléphone vidé ; Tanguy, 03/12). Pas d'e-mail le jour où « votre téléphone ne sonne plus » vient de lui être
      // écrit. Le bouton « Envoyer une photo » du mail ouvre l'envoi d'une photo, comme la notification (lien direct,
      // 07/12) ; « Ne plus recevoir ces rappels » ouvre « Mon profil », où est le réglage (lien direct, 08/12).
      // Renvoie vrai si le proche a été joint.
      const joindre = async (m, texte, relance, nouvelle = null) => {
        const prefs = await m.ref.collection('private').doc('push').get();
        if (prefs.exists && prefs.get('rappelsPhotos') === false) return false;
        const n = await pousser(db, fam.id, [m.id], { type: 'alerte', relance, fid: fam.id, ...texte }, 12 * 3600);
        if (n) return true;
        if (await sonnerie.vientDEtrePrevenu(db, fam.id, m.id, maintenant)) return false;
        return !!(await ecrire(db, fam.id, [m.id], (f) => require('./mail').relancePhoto({ prenom: f.get('name'), nom, ...texte, nouvelle, lien: `${ici}&envoyer=photo`, reglage: `${ici}&reglages=1` })));
      };
      const candidats = [];
      for (const m of proches) {
        const arrivee = enMillis(m.get('joinedAt'));
        const dernierEnvoi = dernier.get(m.id) || null;
        const d = decision({ dernierEnvoi, arrivee, etat: m.get('relancePhotos'), maintenant });
        // Un envoi depuis son dernier rappel : son compte repart de zéro, qu'il soit relancé aujourd'hui ou non.
        if (d.etat && !d.relancer) await m.ref.update({ relancePhotos: null });
        if (d.relancer && aRelancer) candidats.push({ id: m.id, m, d, depuis: Math.max(dernierEnvoi || 0, arrivee || 0), le: enMillis((m.get('relancePhotos') || {}).le) });
      }
      // Un seul rappel par famille et par jour : le premier du tour qu'on arrive vraiment à joindre.
      let tourParti = false;
      for (const { m, d } of ordreDuTour(candidats)) {
        const v = variante((m.get('relancePhotos') || {}).v, hasard);
        const texte = message(nom, dernierRecu == null ? null : jourParis(maintenant) - jourParis(dernierRecu), v);
        if (!(await joindre(m, texte, 'photo'))) continue;
        await m.ref.update({ relancePhotos: { le: new Date(d.etat.le), n: d.etat.n, v } });
        envoyees += 1;
        tourParti = true;
        break;
      }
      // Le petit coucou personnel (COUCOU_SANS_ENVOI) : pas le jour du rappel du tour, un seul par famille et par jour.
      const coucous = [];
      for (const m of proches) {
        const dernierEnvoi = Math.max(dernier.get(m.id) || 0, parle.get(m.id) || 0) || null;
        const arrivee = enMillis(m.get('joinedAt'));
        const etat = m.get('rappelPerso');
        const tour = tourParti ? null : enMillis((m.get('relancePhotos') || {}).le);
        const c = decisionCoucou({ dernierEnvoi, arrivee, etat, tour, maintenant });
        if (c.etat && !c.coucou) await m.ref.update({ rappelPerso: null });
        if (c.coucou && !tourParti) coucous.push({ id: m.id, m, d: c, nouvelle: ligneNouvelle(nom, dernierEnvoi, arrivee, maintenant), depuis: Math.max(dernierEnvoi || 0, arrivee || 0), le: enMillis((etat || {}).le) });
      }
      for (const { m, d, nouvelle } of ordreDuTour(coucous)) {
        // Le dernier coucou resté sans effet donne la variante d'avant ; après un envoi (n repart à 1), on recommence par la 1re.
        const v = varianteCoucou(d.etat.n > 1 ? (m.get('rappelPerso') || {}).v : undefined, hasard);
        if (!(await joindre(m, messageCoucou(nom, v), 'photo', nouvelle))) continue; // même ouverture : l'envoi d'une photo
        await m.ref.update({ rappelPerso: { le: new Date(d.etat.le), n: d.etat.n, v } });
        envoyees += 1;
        break;
      }
    } catch (e) {
      logger.error(`Famille ${fam.id} : relances photo non faites`, e.message);
    }
  }
  if (envoyees) logger.info(`Relances photo : ${envoyees} proche(s)`);
  return envoyees;
}

// E-mail « première photo » deux jours après la commande (index.js, premieresPhotos ; Tanguy 07/12 : J+2) : commande
// payée depuis 44 h à 5 jours, famille préparée, pas encore écrit. Pure, testée.
// Pas si la tablette est déjà entrée dans sa famille (remise en main propre, colis rapide : tabletteRelieeLe) : le
// texte dit « dès que la tablette sera branchée », et tabletteSansProche puis les relances prennent le relais.
function premierePhotoDue(c, maintenant) {
  const cree = c && c.creeLe && c.creeLe.toMillis ? c.creeLe.toMillis() : null;
  if (!c || !cree || c.premierePhotoMail || !c.email || c.offerte || !c.famillePreparee || !c.fid || c.tabletteRelieeLe) return false;
  if (!['a-preparer', 'envoyee'].includes(c.expedition)) return false;
  const depuis = maintenant - cree;
  return depuis >= 44 * 3600_000 && depuis <= 5 * JOUR;
}

module.exports = { premierePhotoDue, relancesPhotos, decision, decisionCoucou, messageCoucou, ligneNouvelle, varianteCoucou, COUCOUS, COUCOU_ATTENTES, message, variante, TEXTES, CRENEAUX, creneauDe, aSonHeure, tabletteRegardee, rienRecu, vraiAppel, ordreDuTour, jourParis, JOURS_SANS_RIEN, SANS_ENVOI, ENTRE_RELANCES, ENTRE_RELANCES_LONG };
