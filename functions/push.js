// Notifications push vers les téléphones de la famille (appels de la tablette, alertes).
// Jetons : families/{fid}/members/{uid}/private/push = { tokens: [...], natifs: [...] }
//   tokens  navigateurs (app famille web), écrits par web/js/push.js ; web/sw.js affiche les messages
//   natifs  app Android Papote (telephone/), qui sonne comme un vrai appel ; jeton transmis à
//           l'app famille au lancement (?natif=…) puis rangé par web/js/push.js
//   ios     app iPhone Papote (ios/) : jeton Firebase de l'app, donné à la page par l'app elle-même
//           (window.PapoteiOS) puis rangé par web/js/push.js
// Messages « data » seulement, en priorité haute : un téléphone Android en veille les reçoit tout de suite.
// L'iPhone n'affiche rien pour un message « data » seul : les jetons « ios » reçoivent en plus le texte de la
// notification (bloc apns, voir pourIphone), le même que celui qu'affiche le navigateur (web/sw.js).
//
// Solidité (passe du 02/12) :
//   - un jeton mal formé dans la base (vide, pas un texte : les règles ne contrôlent que la taille des listes) est
//     ignoré au lieu de partir chez Google ; un même jeton rangé deux fois ne fait sonner qu'une fois ;
//   - les données sont toujours envoyées en texte (Google refuse tout le message pour un seul nombre) ;
//   - plus de 500 jetons : envoyés par paquets (au-delà, Google refuse tout l'envoi) ;
//   - service de notifications injoignable, ou erreur passagère sur un jeton : UN nouvel essai une demi-seconde plus
//     tard (un appel ou un SOS ne se perd pas pour un hoquet du réseau), puis l'erreur remonte comme avant.

const admin = require('firebase-admin');
const { deOuD } = require('./mail');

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
// `secoursParMail` : l'appelant écrit lui-même aux proches si aucun téléphone n'est atteint (alertes, forfait, demande) :
// ce jour-là, pas de 2e e-mail « votre téléphone ne sonne plus » en même temps (passe notifications, 10/12) ; la perte
// reste notée et cet e-mail part au prochain envoi.
// `navigateursSeulement` : seulement les navigateurs (ni l'app Android ni l'app iPhone), pour « fin » d'un appel.
async function envoyer(db, fid, uids, data, ttlSecondes, { natifsSeulement = false, websSeulement = false, navigateursSeulement = false, secoursParMail = false, messagerie = () => admin.messaging(), debranche = (...a) => require('./sonnerie-perdue').prevenir(...a) } = {}) {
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
    if (navigateursSeulement) {
      if (!natif) jetons.push(...jetonsDe(i, 'tokens'));
      return;
    }
    const champs = natif ? (websSeulement ? [] : ['natifs']) : (natifsSeulement ? [] : ['tokens']);
    // App iPhone : prévenue comme un navigateur (pas les messages que seule l'app Android comprend). Un renvoi de
    // sonnerie remplace la notification de l'appel (même apns-collapse-id) et la refait sonner. Exception : « fin »
    // (un autre proche a décroché), qui retire la notification « X vous appelle » restée sur l'iPhone.
    if (!natifsSeulement || data?.type === 'fin') champs.push('ios');
    champs.forEach((champ) => jetons.push(...jetonsDe(i, champ)));
  });
  const texte = enTexte(data);
  const perimes = new Set();
  const reussis = await pousser(jetons, texte, ttlSecondes, messagerie, perimes);
  let n = reussis.filter(Boolean).length;
  // App Android désinstallée ou réinstallée (jeton périmé) : on se rabat sur les navigateurs.
  if (!natifsSeulement && !navigateursSeulement) {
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
      const tous = [...jetonsDuChamp(d.get('tokens')), ...jetonsDuChamp(d.get('natifs')), ...jetonsDuChamp(d.get('ios'))];
      if (!tous.length) sans.push({ uid: uids[i], perdu: false });
      else if (tous.every((t) => perimes.has(t))) sans.push({ uid: uids[i], perdu: true });
    });
    // Appel qui n'a fait sonner personne : toute la famille reçoit déjà « aucun téléphone n'a sonné » (appels.js).
    if (sans.length && !navigateursSeulement) await debranche(db, fid, sans, { sansMail: n === 0 && (texte.type === 'appel' || secoursParMail) });
  } catch (e) { /* jamais d'échec de sonnerie pour un e-mail */ }
  return n;
}

// Notification iPhone pour ces données (mêmes textes et mêmes liens que web/sw.js), ou null pour un message que
// l'iPhone n'a pas à montrer. lien : chemin de app.mapapote.fr que l'app iPhone ouvre quand on touche la
// notification. urgent : SOS et appels, qui passent devant le mode Concentration (interruption « time-sensitive »).
// Place d'une alerte sur le téléphone : deux alertes du même groupe se remplacent (« débranchée » puis « ne répond
// plus » : une seule ligne), deux groupes différents restent côte à côte. Avant le 09/12, toutes les alertes
// partageaient la place « alerte-tablette » : « Le paiement a échoué » ou « n'a pas vu vos 3 derniers envois »
// disparaissait du téléphone dès qu'arrivait « La tablette est débranchée » (passe « qui reçoit quoi »).
// L'appli web lit le même champ (web/sw.js) ; une appli pas encore à jour garde l'ancienne place unique.
// « anniversaire » (16/12) : sa propre place, elle ne remplace aucune alerte de la tablette.
// « vu » (19/12) : « Mamie a vu vos 5 photos », sa propre place aussi.
// « reaction » (23/12) : « Paul a réagi ❤️ à votre photo », une place par envoi, sans son (vu-mamie.js).
// place (23/12) : précise la place dans le groupe (l'envoi concerné) : « Mamie a vu vos 4 photos » ne remplace plus
// « Mamie a vu votre photo » d'une heure plus tôt ; la notification des réactions d'une photo se met à jour.
// discret : « 1 » = sans son ni vibration (iPhone : interruption « passive »).
const GROUPES = ['alerte-tablette', 'alerte-nouvelles', 'alerte-paiement', 'alerte-forfait', 'anniversaire', 'vu', 'reaction'];
function groupeAlerte(d) {
  if (!d || d.type !== 'alerte') return '';
  return GROUPES.includes(d.groupe) ? d.groupe : 'alerte-tablette';
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
// Une place par famille (première semaine rejouée, 10/12, comme web/sw.js) : un proche de deux familles perdait l'alerte
// de l'une dès qu'arrivait celle de l'autre. apns-collapse-id : 64 octets au plus (coupé dans apnsPour).
const parFamille = (place, fid) => (place && ID.test(fid || '') ? `${place}-${fid}` : place);
function pourIphone(data) {
  const d = data || {};
  const nom = d.nom || 'Mamie';
  const cid = ID.test(d.cid || '') ? d.cid : '';
  const famille = ID.test(d.fid || '') ? `famille=${encodeURIComponent(d.fid)}` : '';
  if (d.type === 'appel') {
    return { titre: `${nom} vous appelle`, texte: 'Touchez pour répondre', lien: `/?appel=${cid}${famille ? `&${famille}` : ''}`, groupe: `appel-${cid}`, urgent: true };
  }
  if (d.type === 'manque') {
    // La famille de l'appel (passe notifications, 10/12) : un proche de deux familles rappelait la mauvaise tablette.
    return { titre: `Appel manqué ${deOuD(nom)}${nom}`, texte: 'Touchez pour rappeler', lien: `/?${famille ? `${famille}&` : ''}rappeler=1`, groupe: `appel-${cid}`, urgent: false };
  }
  if (d.type === 'alerte' && d.urgence === 'sos') {
    const quand = /^\d{1,15}$/.test(String(d.quand || '')) ? String(d.quand) : String(Date.now());
    return {
      titre: d.titre || `${nom} a appuyé sur SOS`,
      texte: d.texte || 'Personne n\'a pu répondre. Rappelez dès que possible.',
      lien: `/?${famille ? `${famille}&` : ''}rappeler=1&sos=1&quand=${quand}`,
      groupe: parFamille('alerte-sos', d.fid),
      urgent: true,
    };
  }
  if (!d.titre && !d.texte) return null; // fin, connexion… : rien à montrer
  const photo = d.relance === 'photo';
  let lien = '/';
  if (photo && famille) lien = `/?${famille}&envoyer=photo`;
  // « X veut rejoindre la famille » : l'écran des proches, là où l'on accepte (comme le bouton de l'e-mail).
  else if (famille && d.type === 'demande') lien = `/?${famille}&voir=membres`;
  // Un écran précis (« C'est l'anniversaire de … » : l'agenda, 16/12), comme web/sw.js et l'appli Android.
  // + l'envoi à faire briller (« Mamie a vu votre photo », réactions : &post=…, 23/12).
  else if (famille && /^[a-z]{1,20}$/.test(d.voir || '')) lien = `/?${famille}&voir=${d.voir}${ID.test(d.post || '') ? `&post=${d.post}` : ''}`;
  else if (famille) lien = `/?${famille}${d.abonnement ? '&abonnement=1' : ''}`;
  else if (d.abonnement) lien = '/?abonnement=1';
  const groupe = parFamille(photo ? 'relance-photo' : groupeAlerte(d), d.fid);
  return {
    titre: d.titre || 'Papote', texte: d.texte || '', lien,
    groupe: !photo && ID.test(d.place || '') ? `${groupe}-${d.place}` : groupe,
    urgent: false,
    discret: d.discret === '1' || d.discret === true,
  };
}

// Bloc apns d'un message vers l'app iPhone.
function apnsPour(data, ttlSecondes) {
  const n = pourIphone(data);
  const expiration = String(Math.floor(Date.now() / 1000) + ttlSecondes);
  if (!n) {
    // Message discret (rien à afficher) : l'app le reçoit si iOS le permet, sans bruit.
    return { headers: { 'apns-push-type': 'background', 'apns-priority': '5', 'apns-expiration': expiration }, payload: { aps: { 'content-available': 1 } } };
  }
  const headers = { 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-expiration': expiration };
  if (n.groupe) headers['apns-collapse-id'] = n.groupe.slice(0, 64);
  const aps = {
    alert: { title: n.titre, body: n.texte },
    // Discret (réactions, 23/12) : ni son ni vibration, rien d'allumé ; elle attend dans le centre de notifications.
    ...(n.discret ? {} : { sound: 'default' }),
    'interruption-level': n.urgent ? 'time-sensitive' : n.discret ? 'passive' : 'active',
  };
  if (n.groupe) aps['thread-id'] = n.groupe;
  return { headers, payload: { aps, lien: n.lien } };
}

// Envoie à ces jetons ; oublie les jetons périmés. Renvoie, pour chaque jeton, s'il a été accepté.
// Les jetons de l'app iPhone partent dans leurs propres envois (avec le bloc apns), les autres comme avant.
async function pousser(jetons, data, ttlSecondes, messagerie, trouvesPerimes) {
  if (!jetons.length) return [];
  const reussis = new Array(jetons.length).fill(false);
  const perimes = [];
  const groupes = [
    jetons.map((j, k) => ({ j, k })).filter(({ j }) => j.champ !== 'ios'),
    jetons.map((j, k) => ({ j, k })).filter(({ j }) => j.champ === 'ios'),
  ];
  for (const [g, groupe] of groupes.entries()) {
    for (let debut = 0; debut < groupe.length; debut += LOT) {
      const lot = groupe.slice(debut, debut + LOT);
      const message = {
        tokens: lot.map(({ j }) => j.t),
        data,
        android: { priority: 'high', ttl: ttlSecondes * 1000 },
        webpush: { headers: { Urgency: 'high', TTL: String(ttlSecondes) } },
      };
      if (g === 1) message.apns = apnsPour(data, ttlSecondes);
      const reponses = await multidiffusion(messagerie, message);
      lot.forEach(({ j, k }, i) => {
        const r = reponses[i] || {};
        // Jetons périmés (app désinstallée, autorisation retirée) : on les oublie.
        if (perime(r.error)) { perimes.push(j); if (trouvesPerimes) trouvesPerimes.add(j.t); }
        reussis[k] = Boolean(r.success);
      });
    }
  }
  await Promise.all(perimes.map((j) => j.ref.update({ [j.champ]: admin.firestore.FieldValue.arrayRemove(j.t) }).catch(() => {})));
  return reussis;
}

module.exports = {
  envoyer, pousser, multidiffusion, jetonsDuChamp, enTexte, passagere, perime, pourIphone, apnsPour,
  _test: { reglerPause: (ms) => { pauseMs = ms; }, LOT },
};
