// Services extérieurs : Papote apprend qu'un service ne répond plus, puis qu'il est revenu (Tanguy, 29/12 : « au début et
// à la fin »). Deux messages par panne, jamais un par échec : « … ne répond plus », puis « C'est revenu : 14 échecs entre
// 10 h 02 et 10 h 40 ». Chaque message est un e-mail à contact@, qui part aussi en notification (push-admin.js).
//
// Deux façons de savoir :
//   essayés     (ESSAIS) : une question toutes les 5 minutes, posée par alertesTablettes. Une panne se voit donc avant
//               qu'un client ne tombe dessus, et la mauvaise connexion d'un visiteur n'est jamais prise pour une panne.
//               Début après 2 échecs de suite (un raté isolé ne dit rien), fin après 3 réponses de suite.
//   constatés   (Stripe) : l'échec est noté là où il arrive. Il touche un paiement : début au premier échec.
// Les SMS (code-telephone.js) et le chat (cle-ia.js) ont leur propre document, avec les mêmes deux messages.
//
// interne/services : { [service]: { panne, suite, bons, echecs, debut, dernier, cause, enCours: [ids] } } ; un service qui va
// bien n'a pas de fiche. Rien n'est écrit tant que tout répond.
const { logger } = require('firebase-functions/v2');

const DOCUMENT = 'interne/services';
const DELAI_MS = 8000;
// Clé publique de Sendcloud, celle que la page de commande montre déjà (vitrine/commande.html).
const SENDCLOUD_PUBLIQUE = 'f8875927-f7be-4ad7-ac24-22fd11c0efc5';

const SERVICES = {
  villes: { nom: 'La recherche de villes', seuil: 2, retour: 3,
    effet: 'Le site et l\'appli passent seuls par le service des adresses de l\'IGN : les familles ne voient rien.', geste: 'Rien à faire : c\'est un service gratuit de l\'État (geo.api.gouv.fr).' },
  adresses: { nom: 'La recherche d\'adresses', seuil: 2, retour: 3,
    effet: 'Les villes passent par l\'autre service de l\'État. Seule la rue, demandée quand la 4G dépend des rues, ne peut plus être cherchée.', geste: 'Rien à faire : c\'est un service gratuit de l\'État (data.geopf.fr).' },
  relais: { nom: 'La liste des points relais', seuil: 2, retour: 3,
    effet: 'La page de commande essaie d\'ouvrir la carte de Sendcloud à la place. Si elle ne s\'ouvre pas non plus, on ne peut plus commander.', geste: 'Si cela dure, regarder votre compte Sendcloud.' },
  meteo: { nom: 'La météo', seuil: 2, retour: 3,
    effet: 'Les tablettes gardent la dernière prévision reçue.', geste: 'Rien à faire : c\'est un service gratuit (MET Norway).' },
  'stripe-signature': { nom: 'Stripe : la clé de signature', seuil: 1, retour: 1, debut: 'Stripe : ses messages sont refusés',
    effet: 'Si ces messages viennent de notre compte Stripe, les paiements ne sont plus notés chez Papote. Stripe renvoie ses messages pendant quelques jours.', geste: 'Prévenir Claude dans le projet Papote.' },
  'stripe-traitement': { nom: 'Stripe : le traitement des messages', seuil: 1, retour: 1, debut: 'Stripe : un message n\'a pas pu être traité',
    effet: 'Un paiement ou un abonnement n\'est peut-être pas à jour chez Papote. Stripe renvoie le message pendant quelques jours.', geste: 'Prévenir Claude dans le projet Papote : il regarde les journaux.' },
  paiement: { nom: 'La page de paiement', seuil: 1, retour: 1, debut: 'La page de paiement ne s\'ouvre plus',
    effet: 'Un client a touché « Payer » et a lu « Réessayez ».', geste: 'Prévenir Claude dans le projet Papote si le message « C\'est revenu » n\'arrive pas vite.' },
};

const ESSAIS = {
  villes: { url: 'https://geo.api.gouv.fr/communes?codePostal=07000&fields=nom,code', bon: (d) => Array.isArray(d) && d.length > 0 },
  adresses: { url: 'https://data.geopf.fr/geocodage/search?index=address&limit=1&q=privas&type=municipality', bon: (d) => (d.features || []).length > 0 },
  relais: { url: `https://servicepoints.sendcloud.sc/api/v2/service-points/?country=FR&carrier=mondial_relay&address=07000&access_token=${SENDCLOUD_PUBLIQUE}`,
    bon: (d) => (Array.isArray(d) ? d : d.results || []).length > 0 },
  meteo: { url: 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=44.7260&lon=4.5949', bon: (d) => ((d.properties || {}).timeseries || []).length > 0 },
};

const heure = (ms) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })
  .format(new Date(ms)).replace(':', ' h ');
const jour = (ms) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }).format(new Date(ms)).replace(/^1 /, '1er ');
// « entre 10 h 02 et 10 h 40 », ou avec les jours si la panne a passé minuit.
function periode(debut, fin) {
  if (jour(debut) === jour(fin)) return `entre ${heure(debut)} et ${heure(fin)}`;
  return `entre le ${jour(debut)} à ${heure(debut)} et le ${jour(fin)} à ${heure(fin)}`;
}
const nEchecs = (n) => `${n} échec${n > 1 ? 's' : ''}`;
const resumeFin = (echecs, debut, dernier) => (echecs > 1 ? `${nEchecs(echecs)} ${periode(debut, dernier)}.` : `Un seul échec, le ${jour(debut)} à ${heure(debut)}.`);

function messageDebut(nom, f) {
  const s = SERVICES[nom];
  return { titre: s.debut || `${s.nom} ne répond plus`, detail: [s.geste, s.effet, `Depuis ${heure(f.debut)}${f.cause ? ` : ${f.cause}` : ''}. Un seul autre message partira, quand ce sera revenu.`] };
}
function messageFin(nom, f) {
  return { titre: `C'est revenu : ${SERVICES[nom].nom.replace(/^L/, 'l')}`, detail: ['Rien à faire.', resumeFin(f.echecs, f.debut, f.dernier)] };
}

// La fiche d'un service après un résultat. Rend { fiche (null : tout va bien), dire: 'debut' | 'fin' | null }.
// id : le message de Stripe concerné ; la panne finit quand chacun de ceux qui ont raté est enfin passé.
function suivre(nom, avant, { ok, cause = null, id = null }, maintenant) {
  const s = SERVICES[nom];
  const f = avant || { panne: false, suite: 0, bons: 0, echecs: 0, debut: maintenant, dernier: maintenant, cause: null, enCours: [] };
  if (!ok) {
    const suite = f.suite + 1;
    const fiche = { ...f, suite, bons: 0, echecs: f.echecs + 1, dernier: maintenant, cause: cause ? String(cause).slice(0, 120) : null,
      enCours: id ? [...new Set([...(f.enCours || []), id])].slice(-50) : f.enCours || [], panne: f.panne || suite >= s.seuil };
    return { fiche, dire: fiche.panne && !f.panne ? 'debut' : null };
  }
  if (!avant) return { fiche: null, dire: null };
  const enCours = id ? (f.enCours || []).filter((x) => x !== id) : f.enCours || [];
  if (enCours.length) return { fiche: { ...f, enCours }, dire: null };
  if (!f.panne) return { fiche: null, dire: null }; // un raté isolé : oublié
  const bons = f.bons + 1;
  if (bons < s.retour) return { fiche: { ...f, enCours, suite: 0, bons }, dire: null };
  return { fiche: null, dire: 'fin', derniere: f };
}

// resultats : { [service]: { ok, cause, id } }. Ne lève jamais d'erreur : l'alerte ne doit rien casser.
async function noter(db, resultats, { maintenant = Date.now(), prevenir = (t, d) => require('./cle-ia').prevenirParDefaut(t, d) } = {}) {
  try {
    const ref = db.doc(DOCUMENT);
    // Presque toujours : tout répond et rien n'était en panne. Une lecture, aucune écriture.
    const vu = (await ref.get()).data() || {};
    if (Object.entries(resultats).every(([nom, r]) => r.ok && !vu[nom])) return [];
    const messages = await db.runTransaction(async (tx) => {
      const doc = (await tx.get(ref)).data() || {};
      const dire = [];
      for (const [nom, r] of Object.entries(resultats)) {
        const s = suivre(nom, doc[nom] || null, r, maintenant);
        if (s.fiche) doc[nom] = s.fiche; else delete doc[nom];
        if (s.dire === 'debut') dire.push(messageDebut(nom, s.fiche));
        if (s.dire === 'fin') dire.push(messageFin(nom, s.derniere));
      }
      tx.set(ref, doc);
      return dire;
    });
    for (const m of messages) {
      logger.warn(`Service extérieur : ${m.titre}`);
      // E-mail pas parti : gardé et renvoyé une fois par la tâche horaire (courriels-perdus.js).
      await prevenir(m.titre, m.detail).catch((e) => logger.error(`Alerte « ${m.titre} » non envoyée`, e && e.message));
    }
    return messages;
  } catch (e) {
    logger.error('Services extérieurs : suivi impossible', e && e.message);
    return [];
  }
}

function causeEssai(e) {
  if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) return 'pas de réponse';
  return /^réponse /.test((e && e.message) || '') ? e.message : 'connexion impossible';
}

// D'où vient un message de Stripe refusé. Le contenu n'est PAS vérifié (la signature est fausse) : on n'en garde que le type,
// le mode et le morceau d'identifiant que Stripe met dans tous les objets d'un même compte (evt_1UgRDB + 6JxsvZYhgL + …),
// et seulement s'ils ont la bonne forme. La clé secrète contient le même morceau : on la compare, on ne l'écrit jamais.
function origineStripe(corps, cle) {
  let e = {};
  try { e = JSON.parse(String(corps)) || {}; } catch { /* illisible */ }
  const compte = (/^evt_[A-Za-z0-9]{6}([A-Za-z0-9]{10})/.exec(typeof e.id === 'string' ? e.id : '') || [])[1];
  const type = typeof e.type === 'string' && /^[a-z_.0-9]{3,60}$/.test(e.type) ? e.type : 'type inconnu';
  if (!compte) return 'signature refusée, origine illisible';
  const lieu = String(cle || '').includes(compte) ? 'notre compte Stripe' : `un autre espace Stripe (${compte})`;
  return `signature refusée, ${lieu}, mode ${e.livemode === true ? 'réel' : 'test'}, ${type}`;
}

// Une question à chaque service (alertesTablettes, toutes les 5 minutes). Toutes ratées à la fois : c'est notre propre
// connexion, pas quatre pannes ; rien n'est noté.
async function essayer(db, { appel = fetch, enLigne = !!process.env.K_SERVICE && !process.env.FIRESTORE_EMULATOR_HOST, ...options } = {}) {
  if (!enLigne) return [];
  const resultats = Object.fromEntries(await Promise.all(Object.entries(ESSAIS).map(async ([nom, { url, bon }]) => {
    try {
      const r = await appel(url, { headers: { 'User-Agent': 'Papote https://mapapote.fr' }, signal: AbortSignal.timeout(DELAI_MS) });
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      if (!bon(await r.json())) throw new Error('réponse vide');
      return [nom, { ok: true }];
    } catch (e) {
      return [nom, { ok: false, cause: causeEssai(e) }];
    }
  })));
  if (Object.values(resultats).every((r) => !r.ok)) return [];
  return noter(db, resultats, options);
}

// La ligne « Services extérieurs » de la carte « État de Papote » (surveillance.js).
function ligne(doc) {
  const pannes = Object.entries(doc || {}).filter(([nom, f]) => SERVICES[nom] && f && f.panne);
  return { sujet: 'services', titre: 'Services extérieurs', etat: pannes.length ? 'panne' : 'ok',
    texte: pannes.length ? pannes.map(([nom, f]) => `${(SERVICES[nom].debut || `${SERVICES[nom].nom} ne répond plus`)} (depuis le ${jour(f.debut)} à ${heure(f.debut)}).`).join(' ')
      : 'Villes, adresses, points relais, météo et Stripe répondent.' };
}

module.exports = { DOCUMENT, SERVICES, ESSAIS, suivre, noter, essayer, ligne, resumeFin, origineStripe };
