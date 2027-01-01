// Historique des changements faits depuis l'admin (Tanguy 09/12 : « je peux tout modifier en un clic, c'est normal ? »).
// Chaque fonction de l'admin qui enregistre quelque chose passe par avecHistorique : la fiche touchée (carte SIM,
// tablette, commande, famille, achat, accessoire) est lue juste avant et juste après, et ce qui a changé est noté :
//   historiqueAdmin/{type}_{id}/lignes/{auto} -> { le, qui, fonction, action, champs: [{ champ, avant, apres }] }
// Écrit par le serveur seulement : les règles (firestore.rules de l'admin) n'en permettent que la lecture, à
// l'administrateur. L'admin l'affiche sur la fiche (« Historique des changements », web/js/historique.js).
// Une panne de l'historique ne bloque jamais le changement lui-même : elle est seulement écrite dans les journaux.
const base = require('./base');
// Relu à chaque appel (les essais remplacent base.db par une base en mémoire).
const db = () => base.db();

// Champs qui bougent tout seuls ou qui sont déjà leur propre historique : jamais comparés.
// (mouvements : la fiche d'un article les montre déjà un par un.)
const IGNORES = new Set(['paiementLe', 'historique', 'mouvements', 'jetes', 'colisRecus', 'articlesPartis', 'rev', 'majLe', 'majPar', 'modifieLe', 'misAJourLe', 'creeLe', 'creePar', 'derniereLecture', 'lastActive', 'lastOnline', 'updatedAt']);
// Actions qui ne font que lire (ou réveiller la fonction) : rien à noter.
const LECTURES = new Set(['reveil', 'lire', 'simEtat', 'lister', 'photo', 'avantColis', 'mouvements']);
// Appels sans changement voulu : la fiche d'une commande lue (gestionCommande sans action), l'avancement d'un parcours
// gardé à chaque étape (envoi, réception : les vrais gestes du parcours passent par d'autres fonctions, notées).
const LECTURE_PROPRE = {
  gestionReclamation: (d) => d.action !== 'noter',
  gestionCommande: (d) => !d.action,
  pauseHospitalisation: (d) => d.apercu === true,
  gestionParcours: (d) => d.type === 'envoi' || d.type === 'reception',
};
const MAX_TEXTE = 160;
const MAX_CHAMPS = 30;

const ID = /^[\w.@:+-]{1,150}$/;
const idPropre = (v) => (typeof v === 'string' && ID.test(v) ? v : null);

// Une valeur lisible et courte : nombres, textes, oui/non ; dates en millisecondes ; listes et objets en abrégé.
function court(v) {
  if (v === undefined || v === null) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.length > MAX_TEXTE ? `${v.slice(0, MAX_TEXTE - 1)}…` : v;
  let t;
  try { t = JSON.stringify(v, (k, x) => (x && typeof x.toMillis === 'function' ? x.toMillis() : x)); } catch { t = String(v); }
  return t.length > MAX_TEXTE ? `${t.slice(0, MAX_TEXTE - 1)}…` : t;
}

// Ce qui a changé entre deux états d'une fiche (premier niveau seulement, le reste est abrégé).
function differences(avant, apres) {
  const a = avant || {};
  const b = apres || {};
  const champs = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (IGNORES.has(k)) continue;
    const x = court(a[k]);
    const y = court(b[k]);
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    champs.push({ champ: k, avant: x, apres: y });
    if (champs.length >= MAX_CHAMPS) break;
  }
  return champs;
}

// Fiches touchées par un appel : [type, collection, id]. d = données envoyées, r = réponse (id d'une fiche créée).
const fiche = (type, coll, id) => (idPropre(id) ? [[type, coll, id]] : []);
const commandeEt = (d) => [...fiche('commande', 'commandes', d.commande), ...fiche('tablette', 'stock', d.tablette)];
const CIBLES = {
  gestionStock: (d, r) => fiche('tablette', 'stock', d.id || d.stock || (r && r.id)),
  gestionSim: (d, r, lu) => [
    ...fiche('sim', 'sims', d.id || (r && r.id)),
    // La tablette qui reçoit la carte, et celle qu'elle quitte.
    ...fiche('tablette', 'stock', d.champs && d.champs.tablette),
    ...fiche('tablette', 'stock', lu && lu.simTablette),
  ],
  gestionAccessoire: (d, r) => fiche('accessoire', 'accessoires', d.id || (r && r.id)),
  gestionService: (d, r) => fiche('service', 'services', d.id || (r && r.id)),
  gestionDepense: (d, r) => fiche('depense', 'depenses', d.id || (r && r.id)),
  gestionCommande: commandeEt,
  gestionAnnulerCommande: commandeEt,
  gestionEtiquette: commandeEt,
  gestionAnnulerEtiquette: commandeEt,
  gestionRenvoyerCode: commandeEt,
  gestionCommandeOfferte: (d, r) => fiche('commande', 'commandes', r && (r.commande || r.id)),
  gestionParcours: (d) => [...fiche('commande', 'commandes', d.commande), ...fiche('tablette', 'stock', d.id),
    ...(['probleme', 'attendre'].includes(d.type) ? fiche('depense', 'depenses', d.depense) : []),
    ...(d.type === 'colis' && Array.isArray(d.ids) ? d.ids.flatMap((id) => fiche('tablette', 'stock', id)) : []),
    ...(d.type === 'colis' && Array.isArray(d.accessoires) ? d.accessoires.flatMap((a) => fiche('accessoire', 'accessoires', a && a.id)) : [])],
  gestionFamilleOfferte: (d) => fiche('famille', 'families', d.fid),
  gestionSupprimerFamille: (d) => fiche('famille', 'families', d.fid),
  gestionCodeRemplacement: (d) => fiche('famille', 'families', d.fid),
  gestionReglages: () => [['reglages', 'gestion', 'reglages']],
  // Lot u (09/12), notées depuis la passe sécurité du 10/12 : « Reprendre le colis » (colis perdu compris) et
  // « Changer le payeur » (qui paie et qui est responsable principal : à garder en trace).
  gestionReprendreColis: commandeEt,
  gestionMailErreurRegle: (d) => fiche('commande', 'commandes', d.commande),
  // Matériel rendu cassé (casse.js, 21/12) : annonce, contestation notée, prélèvement, annulation, remboursement.
  gestionCasse: commandeEt,
  gestionReclamation: commandeEt,
  gestionChangerPayeur: (d, r) => [...fiche('famille', 'families', d.fid), ...fiche('commande', 'commandes', r && r.commande)],
  gestionCartePayeur: commandeEt,
  // Fonctions communes avec l'appli des proches : notées seulement quand l'administrateur les appelle.
  tabletteEnvoyee: commandeEt,
  tabletteRendue: commandeEt,
  resilierAbonnement: commandeEt,
  annulerResiliation: commandeEt,
  pauseHospitalisation: commandeEt,
  retracter: commandeEt,
};

const cleFiche = (type, id) => `${type}_${id}`.slice(0, 180);

async function lireFiches(cibles) {
  return Promise.all(cibles.map(async ([type, coll, id]) => {
    const snap = await db().doc(`${coll}/${id}`).get();
    return { type, id, data: snap.exists ? snap.data() : null };
  }));
}

// Écrit une ligne par fiche qui a changé ; si rien n'a changé sur les fiches (remboursement chez Stripe, e-mail
// renvoyé…), une seule ligne sur la première fiche, pour garder la trace du geste.
async function noter({ fonction, action, qui, avant, apres, extra }) {
  const le = Date.now();
  const lignes = [];
  const vues = new Set();
  apres.forEach((x, i) => {
    const cle = cleFiche(x.type, x.id);
    if (vues.has(cle)) return;
    vues.add(cle);
    const b = avant.find((y) => y.type === x.type && y.id === x.id);
    // Fiche créée pendant l'appel : « ajoutée », sans la liste de tout ce qu'elle contient (illisible, rien d'utile).
    const creee = !(b && b.data) && !!x.data;
    const supprimee = !!(b && b.data) && !x.data;
    // Famille supprimée : la ligne dit qui et quand, jamais ce que sa fiche contenait (effacer doit vraiment effacer).
    const champs = creee || (supprimee && x.type === 'famille') ? [] : differences(b && b.data, x.data);
    if (champs.length || supprimee || creee) {
      lignes.push({ cle, ligne: { le, qui, fonction, action, champs, ...(supprimee ? { supprimee: true } : {}), ...(creee ? { creee: true } : {}), ...extra } });
    }
    else if (i === 0) lignes.push({ cle, ligne: { le, qui, fonction, action, champs: [], ...extra } });
  });
  if (!lignes.length) return 0;
  const lot = db().batch();
  for (const { cle, ligne } of lignes) {
    const ref = db().collection('historiqueAdmin').doc(cle);
    lot.set(ref, { dernierLe: le }, { merge: true });
    lot.set(ref.collection('lignes').doc(), ligne);
  }
  await lot.commit();
  return lignes.length;
}

// Fonctions partagées avec l'appli des proches : dans l'admin, leur droit est « familleAdmin » quand elles n'ont pas le leur.
const droitDe = (fonction) => (Object.hasOwn(require('./droits-admin').FONCTIONS, fonction) ? fonction : 'familleAdmin');

// Enveloppe d'une fonction appelable : handler(request) inchangé, l'historique est noté autour.
// logger : facultatif (tests).
function avecHistorique(fonction, handler, logger = console) {
  const cibles = CIBLES[fonction];
  if (!cibles) throw new Error(`historique-admin : fonction inconnue ${fonction}`);
  return async (request) => {
    const d = (request && request.data) || {};
    const admin = !!(request && request.auth && request.auth.token && request.auth.token.admin === true);
    if (!admin) return handler(request);
    // Même pour lire : le badge d'une personne retirée vit encore une heure.
    await require('./droits-admin').exigerFiche(request, droitDe(fonction), db(), require('firebase-functions/v2/https').HttpsError);
    if (LECTURES.has(d.action) || (LECTURE_PROPRE[fonction] && LECTURE_PROPRE[fonction](d))) return handler(request);
    let avant = [];
    const lu = {};
    try {
      // Carte SIM : la tablette qu'elle avait avant le changement (pour noter aussi celle qu'elle quitte).
      if (fonction === 'gestionSim' && idPropre(d.id)) {
        const s = await db().doc(`sims/${d.id}`).get();
        lu.simTablette = s.exists ? s.get('tablette') || null : null;
      }
      avant = await lireFiches(cibles(d, null, lu));
    } catch (e) {
      logger.warn && logger.warn(`historique-admin : lecture avant ${fonction} impossible (${e.message}).`);
    }
    const r = await handler(request);
    try {
      const qui = request.auth.token.email || request.auth.uid;
      const liste = cibles(d, r, lu);
      // Fiche créée pendant l'appel (ajouter) : elle n'était pas lue avant.
      const apres = await lireFiches(liste);
      await noter({ fonction, action: typeof d.action === 'string' ? d.action.slice(0, 40) : (typeof d.type === 'string' ? d.type.slice(0, 40) : null), qui, avant, apres, extra: {} });
    } catch (e) {
      logger.warn && logger.warn(`historique-admin : ${fonction} fait, historique non noté (${e.message}).`);
    }
    return r;
  };
}

// Geste fait par l'admin directement dans la base (nom de la famille, responsables, proche accepté ou retiré :
// web/js/admin.js) : l'admin envoie ce qu'il a changé, le serveur relit la fiche et note la ligne.
const GESTES_FAMILLE = {
  nom: 'Nom de la famille changé',
  responsable: 'Responsable ajouté',
  plusResponsable: 'Responsable retiré',
  proprietaire: 'Propriétaire changé',
  accepte: 'Proche accepté',
  retire: 'Proche retiré',
  luminosite: 'Luminosité de la tablette changée',
};
async function noterGesteFamille(request) {
  const d = request.data || {};
  const fid = idPropre(d.fid);
  if (!fid || !Object.prototype.hasOwnProperty.call(GESTES_FAMILLE, d.geste)) return { ok: false };
  const qui = request.auth.token.email || request.auth.uid;
  const snap = await db().doc(`families/${fid}`).get();
  if (!snap.exists) return { ok: false };
  const texte = (v) => (typeof v === 'string' ? v.slice(0, 80) : null);
  const champs = [];
  if (d.geste === 'nom') champs.push({ champ: 'name', avant: texte(d.avant), apres: court(snap.get('name')) });
  else if (d.geste === 'luminosite') champs.push({ champ: 'luminosite', avant: Number.isInteger(d.avant) ? `${d.avant} %` : 'par défaut', apres: Number.isInteger(snap.get('luminosite')) ? `${snap.get('luminosite')} %` : 'par défaut' });
  else champs.push({ champ: 'proche', avant: d.geste === 'retire' ? texte(d.nom) : null, apres: d.geste === 'retire' ? null : texte(d.nom) });
  const ref = db().collection('historiqueAdmin').doc(cleFiche('famille', fid));
  await ref.set({ dernierLe: Date.now() }, { merge: true });
  await ref.collection('lignes').add({ le: Date.now(), qui, fonction: 'admin', action: d.geste, champs });
  return { ok: true };
}

// Famille effacée : l'historique de sa fiche (noms, adresses des proches) part avec elle.
const oublierFamille = (fid) => db().recursiveDelete(db().collection('historiqueAdmin').doc(cleFiche('famille', fid)));

// Les 60 derniers changements d'une fiche, les plus récents d'abord (fiche de l'admin, « Historique des changements »).
const TYPES = new Set(['sim', 'tablette', 'commande', 'famille', 'depense', 'accessoire', 'service', 'reglages']);
async function lireHistorique(request) {
  const d = request.data || {};
  const id = idPropre(d.id);
  if (!TYPES.has(d.type) || !id) return { lignes: [] };
  const snap = await db().collection('historiqueAdmin').doc(cleFiche(d.type, id)).collection('lignes').orderBy('le', 'desc').limit(60).get();
  return { lignes: snap.docs.map((x) => x.data()) };
}

module.exports = { avecHistorique, lireHistorique, differences, court, noter, noterGesteFamille, oublierFamille, CIBLES, LECTURES, GESTES_FAMILLE };
