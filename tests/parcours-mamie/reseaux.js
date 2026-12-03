// Les réseaux d'un appel, joués sans rien en ligne : chaque appareil (téléphone du proche, tablette) reçoit des
// « réseaux » à lui (son Wi-Fi, sa 4G), chacun étant un faux relais (../app-famille/relais-faux.js) par lequel toute
// sa liaison est forcée de passer. Un réseau qui tombe = son relais coupé net ; passer du Wi-Fi à la 4G = le relais
// « wifi » coupé et le relais « 4g » ouvert ; UDP bloqué = un relais qui ne répond qu'en TCP.
//
//   await reseaux.equiper(julie, { wifi: {}, '4g': {} }, ['wifi'])   // deux réseaux, le Wi-Fi allumé
//   await reseaux.brancher(julie, ['4g'])                            // elle sort de chez elle
//   await reseaux.brancher(julie, [])                                // tunnel : plus rien, internet compris
//   const f = await reseaux.flux(julie)                              // images et son vraiment reçus, chemin pris
//
// Ce que ça ne joue pas : une vraie antenne, un vrai iPhone, le relais de Cloudflare (ses adresses, son port 443).

const relaisFaux = require('../app-famille/relais-faux');

const ouverts = [];

// Posé dans la page : toute liaison passe par les relais du moment, et chaque liaison est gardée pour les mesures.
function FORCER(ice) {
  window.__reseauxIce = ice;
  if (window.__reseauxPoses) return;
  window.__reseauxPoses = true;
  window.__liaisons = [];
  const Vraie = window.RTCPeerConnection;
  const regler = (c) => (window.__reseauxIce
    ? Object.assign({}, c, { iceServers: window.__reseauxIce, iceTransportPolicy: 'relay' })
    : c);
  function Forcee(c) {
    const pc = new Vraie(regler(c || {}));
    window.__liaisons.push(pc);
    return pc;
  }
  Forcee.prototype = Vraie.prototype;
  Object.setPrototypeOf(Forcee, Vraie);
  window.RTCPeerConnection = Forcee;
  const reglerVrai = Vraie.prototype.setConfiguration;
  Vraie.prototype.setConfiguration = function (c) { return reglerVrai.call(this, regler(c || {})); };
}

async function appliquer(t) {
  const r = t.reseaux;
  for (const [nom, relais] of Object.entries(r.tous)) relais.couper(!r.actifs.includes(nom));
  const ice = r.forcer ? r.actifs.map((nom) => r.tous[nom].iceServer()) : null;
  // Pour les pages à venir (rechargement) comme pour celle qui est ouverte.
  await t.context.addInitScript(FORCER, ice);
  for (const page of t.context.pages()) await page.evaluate(FORCER, ice).catch(() => {});
}

/**
 * Donne ses réseaux à un appareil du banc. `definitions` : { nom: { udp: false } … } ; `actifs` : ceux qui marchent
 * au départ. Sans définitions : la liaison n'est pas forcée (même Wi-Fi que l'autre, chemin direct), mais reste mesurée.
 */
async function equiper(t, definitions = null, actifs = null) {
  const tous = {};
  for (const [nom, options] of Object.entries(definitions || {})) {
    tous[nom] = await relaisFaux.demarrer({ nom: `${t.nom}-${nom}`, ...options });
    ouverts.push(tous[nom]);
  }
  t.reseaux = { tous, actifs: actifs || Object.keys(tous).slice(0, 1), forcer: !!definitions };
  await appliquer(t);
  return t;
}

/**
 * Les réseaux qui marchent maintenant pour cet appareil ([] : aucun). `internet` (par défaut : dès qu'un réseau
 * marche) coupe ou rend aussi le reste d'internet à la page (base de données, fonctions) : une tablette du banc a sa
 * propre façon de le faire (mamie.reseau), un téléphone passe par son navigateur.
 */
async function brancher(t, actifs, { internet = actifs.length > 0 } = {}) {
  t.reseaux.actifs = actifs;
  await appliquer(t);
  if (typeof t.reseau === 'function') {
    if (internet !== !t.horsLigne) await t.reseau(internet);
  } else await t.context.setOffline(!internet);
}

/** La liaison en cours de l'appareil : ce qui arrive et part vraiment, et par quel chemin. */
async function flux(t) {
  return t.page.evaluate(async () => {
    const pc = (window.__liaisons || []).filter((x) => x.connectionState !== 'closed').pop();
    if (!pc) return null;
    const r = {
      etat: pc.connectionState, ice: pc.iceConnectionState, imagesRecues: 0, imagesEnvoyees: 0, sonRecu: 0, sonEnvoye: 0,
      paquetsSonRecus: 0, codec: '', chemin: '', rtt: null,
    };
    const stats = await pc.getStats();
    let paire = null;
    stats.forEach((s) => {
      if (s.type === 'inbound-rtp' && s.kind === 'video') {
        r.imagesRecues = s.framesDecoded || 0;
        const c = s.codecId && stats.get(s.codecId);
        if (c) r.codec = c.mimeType;
      }
      if (s.type === 'outbound-rtp' && s.kind === 'video') r.imagesEnvoyees = Math.max(r.imagesEnvoyees, s.framesEncoded || 0);
      if (s.type === 'inbound-rtp' && s.kind === 'audio') { r.sonRecu = s.totalAudioEnergy || 0; r.paquetsSonRecus = s.packetsReceived || 0; }
      if (s.type === 'media-source' && s.kind === 'audio') r.sonEnvoye = s.totalAudioEnergy || 0;
      if (s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) paire = s;
    });
    if (paire) {
      const local = stats.get(paire.localCandidateId) || {};
      r.chemin = `${local.candidateType || '?'}/${local.relayProtocol || local.protocol || '?'}`;
      r.rtt = paire.currentRoundTripTime != null ? Math.round(paire.currentRoundTripTime * 1000) : null;
    }
    return r;
  });
}

/**
 * Attend que de NOUVELLES images (et du son, si `son`) arrivent à l'appareil : au moins `images` de plus qu'au
 * premier regard. Renvoie la dernière mesure ; lève une erreur lisible sinon.
 */
// `energie: false` : le son compté aux paquets reçus seulement (appel sans image de la tablette du banc : son haut-parleur
// est imité, rien ne décode le son, son énergie reste donc à zéro).
async function passe(t, { images = 8, son = true, energie = true, delai = 20_000, quoi = '' } = {}) {
  const debut = Date.now();
  let depart = null;
  let dernier = null;
  while (Date.now() - debut < delai) {
    dernier = await flux(t).catch(() => null);
    if (dernier && ['connected', 'completed'].includes(dernier.ice)) {
      if (!depart) depart = dernier;
      const assezImages = images === 0 || dernier.imagesRecues - depart.imagesRecues >= images;
      const assezSon = !son || ((!energie || dernier.sonRecu > depart.sonRecu) && dernier.paquetsSonRecus > depart.paquetsSonRecus + 20);
      if (assezImages && assezSon && dernier !== depart) return { ...dernier, attente: Date.now() - debut };
    } else depart = null;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${t.nom}${quoi ? ` (${quoi})` : ''} : rien de neuf en ${delai / 1000} s (${images} images${son ? ' et du son' : ''} attendus). `
    + `Départ ${JSON.stringify(depart)}, fin ${JSON.stringify(dernier)}`);
}

/** À la fin de chaque scénario : les relais s'arrêtent. */
async function arreterTout() {
  for (const r of ouverts.splice(0)) await r.arreter().catch(() => {});
}

module.exports = { equiper, brancher, flux, passe, arreterTout };
