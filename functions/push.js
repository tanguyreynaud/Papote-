// Notifications push vers les téléphones de la famille (appels de la tablette, alertes).
// Jetons : families/{fid}/members/{uid}/private/push = { tokens: [...], natifs: [...] }
//   tokens  navigateurs (app famille web), écrits par web/js/push.js ; web/sw.js affiche les messages
//   natifs  app Android Papote (telephone/), qui sonne comme un vrai appel ; jeton transmis à
//           l'app famille au lancement (?natif=…) puis rangé par web/js/push.js
// Messages « data » seulement, en priorité haute : un téléphone Android en veille les reçoit tout de suite.
//
// Solidité (passe du 02/12) :
//   - un jeton mal formé dans la base (vide, pas un texte : les règles ne contrôlent que la taille des listes) est
//     ignoré au lieu de partir chez Google ; un même jeton rangé deux fois ne fait sonner qu'une fois ;
//   - les données sont toujours envoyées en texte (Google refuse tout le message pour un seul nombre) ;
//   - plus de 500 jetons : envoyés par paquets (au-delà, Google refuse tout l'envoi) ;
//   - service de notifications injoignable, ou erreur passagère sur un jeton : UN nouvel essai une demi-seconde plus
//     tard (un appel ou un SOS ne se perd pas pour un hoquet du réseau), puis l'erreur remonte comme avant.

const admin = require('firebase-admin');

const LOT = 500; // maximum de sendEachForMulticast
const JETON_MAX = 4096;
let pauseMs = 500;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

const jetonValide = (t) => typeof t === 'string' && t.length > 0 && t.length <= JETON_MAX;

// Jetons utilisables d'un champ (liste, ou un seul texte : ancien format des tablettes), sans doublon.
function jetonsDuChamp(valeur) {
  const liste = Array.isArray(valeur) ? valeur : (typeof valeur === 'string' ? [valeur] : []);
  return [...new Set(liste.filter(jetonValide))];
}

// Données FCM : seulement du texte. Une valeur absente est retirée, le reste est écrit en texte.
function enTexte(data) {
  const sortie = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (v === undefined || v === null) continue;
    sortie[k] = typeof v === 'string' ? v : String(v);
  }
  return sortie;
}

// Erreur qui a des chances de passer au deuxième essai (Google ou le réseau, pas le jeton).
function passagere(erreur) {
  const code = String((erreur && erreur.code) || '');
  return /unavailable|internal-error|unknown-error|timeout|deadline/i.test(code);
}
function perime(erreur) {
  const code = erreur && erreur.code;
  return code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token';
}

// Un envoi à plusieurs jetons (500 au plus), avec un seul nouvel essai : de tout l'envoi si le service ne répond pas,
// puis des seuls jetons en erreur passagère. Renvoie les réponses, dans l'ordre des jetons.
async function multidiffusion(messagerie, message) {
  let reponses;
  try {
    reponses = (await messagerie().sendEachForMulticast(message)).responses;
  } catch (e) {
    await attendre(pauseMs);
    return (await messagerie().sendEachForMulticast(message)).responses;
  }
  const aRefaire = [];
  reponses.forEach((r, i) => { if (r && !r.success && passagere(r.error)) aRefaire.push(i); });
  if (!aRefaire.length) return reponses;
  await attendre(pauseMs);
  try {
    const bis = (await messagerie().sendEachForMulticast({ ...message, tokens: aRefaire.map((i) => message.tokens[i]) })).responses;
    aRefaire.forEach((i, k) => { if (bis[k]) reponses[i] = bis[k]; });
  } catch (e) {
    // Le premier résultat reste : ces jetons n'ont pas été atteints.
  }
  return reponses;
}

// Envoie `data` à tous les téléphones des membres `uids`. Renvoie le nombre de téléphones atteints.
// `natifsSeulement` : messages que seule l'app Android comprend (« fin » d'un appel).
// `websSeulement` : renvois de la sonnerie, inutiles à l'app Android qui sonne déjà en boucle.
// Chaque proche est prévenu soit par l'app Android (s'il l'a), soit par ses navigateurs.
// `messagerie` : admin.messaging() (remplaçable dans les essais).
// `debranche` : prévient par e-mail le proche dont le dernier téléphone ne répond plus (sonnerie-perdue.js).
async function envoyer(db, fid, uids, data, ttlSecondes, { natifsSeulement = false, websSeulement = false, messagerie = () => admin.messaging(), debranche = (...a) => require('./sonnerie-perdue').prevenir(...a) } = {}) {
  // Un identifiant mal formé (vide, pas un texte, avec « / ») ne doit pas faire échouer l'envoi aux autres.
  uids = [...new Set((uids || []).filter((u) => typeof u === 'string' && u && !u.includes('/')))];
  const refs = uids.map((uid) => db.doc(`families/${fid}/members/${uid}/private/push`));
  const docs = refs.length ? await db.getAll(...refs) : [];
  // Un même jeton chez deux proches (téléphone partagé, ménage pas encore passé) : une seule sonnerie.
  const vus = new Set();
  const jetonsDe = (i, champ) => jetonsDuChamp(docs[i].get(champ)).filter((t) => !vus.has(t)).map((t) => {
    vus.add(t);
    return { t, ref: refs[i], champ, i };
  });
  const jetons = [];
  docs.forEach((d, i) => {
    // Un proche qui a l'app Android est prévenu par elle seule : ses jetons de navigateur (souvent
    // le même téléphone) feraient sonner une deuxième fois.
    const natif = jetonsDuChamp(d.get('natifs')).length > 0;
    const champs = natif ? (websSeulement ? [] : ['natifs']) : (natifsSeulement ? [] : ['tokens']);
    champs.forEach((champ) => jetons.push(...jetonsDe(i, champ)));
  });
  const texte = enTexte(data);
  const perimes = new Set();
  const reussis = await pousser(jetons, texte, ttlSecondes, messagerie, perimes);
  let n = reussis.filter(Boolean).length;
  // App Android désinstallée ou réinstallée (jeton périmé) : on se rabat sur les navigateurs.
  if (!natifsSeulement) {
    // Seulement les proches prévenus par l'app : un proche sans app a déjà eu ses jetons de navigateur.
    const echoues = new Set(jetons.filter((j) => j.champ === 'natifs').map((j) => j.i));
    jetons.forEach((j, k) => { if (reussis[k]) echoues.delete(j.i); });
    const secours = [...echoues].flatMap((i) => jetonsDe(i, 'tokens'));
    n += (await pousser(secours, texte, ttlSecondes, messagerie, perimes)).filter(Boolean).length;
  }
  // Proches que plus aucun téléphone ne prévient : tous leurs jetons viennent d'être trouvés périmés (`perdu`), ou
  // ils n'en ont déjà plus. Seuls ceux qui ont eu un téléphone branché recevront un e-mail (sonnerie-perdue.js).
  try {
    const sans = [];
    docs.forEach((d, i) => {
      const tous = [...jetonsDuChamp(d.get('tokens')), ...jetonsDuChamp(d.get('natifs'))];
      if (!tous.length) sans.push({ uid: uids[i], perdu: false });
      else if (tous.every((t) => perimes.has(t))) sans.push({ uid: uids[i], perdu: true });
    });
    // Appel qui n'a fait sonner personne : toute la famille reçoit déjà « aucun téléphone n'a sonné » (appels.js).
    if (sans.length) await debranche(db, fid, sans, { sansMail: n === 0 && texte.type === 'appel' });
  } catch (e) { /* jamais d'échec de sonnerie pour un e-mail */ }
  return n;
}

// Envoie à ces jetons ; oublie les jetons périmés. Renvoie, pour chaque jeton, s'il a été accepté.
async function pousser(jetons, data, ttlSecondes, messagerie, trouvesPerimes) {
  if (!jetons.length) return [];
  const reussis = [];
  const perimes = [];
  for (let debut = 0; debut < jetons.length; debut += LOT) {
    const lot = jetons.slice(debut, debut + LOT);
    const reponses = await multidiffusion(messagerie, {
      tokens: lot.map((j) => j.t),
      data,
      android: { priority: 'high', ttl: ttlSecondes * 1000 },
      webpush: { headers: { Urgency: 'high', TTL: String(ttlSecondes) } },
    });
    lot.forEach((j, i) => {
      const r = reponses[i] || {};
      // Jetons périmés (app désinstallée, autorisation retirée) : on les oublie.
      if (perime(r.error)) { perimes.push(j); if (trouvesPerimes) trouvesPerimes.add(j.t); }
      reussis.push(Boolean(r.success));
    });
  }
  await Promise.all(perimes.map((j) => j.ref.update({ [j.champ]: admin.firestore.FieldValue.arrayRemove(j.t) }).catch(() => {})));
  return reussis;
}

module.exports = {
  envoyer, multidiffusion, jetonsDuChamp, enTexte, passagere, perime,
  _test: { reglerPause: (ms) => { pauseMs = ms; }, LOT },
};
