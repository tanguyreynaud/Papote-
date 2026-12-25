// Beaucoup de tablettes muettes EN MÊME TEMPS : la panne vient sans doute de Papote (base, internet, réseau mobile), pas
// de chez chaque Mamie. Avant, toutes les familles recevaient « La tablette de Mamie ne répond plus, est-elle bien
// branchée ? » d'un coup (Tanguy, 25/12 : pas de message grave sans en être sûr). alertes.js s'en sert ainsi :
//   - l'alerte des tablettes du groupe est retenue (members/{uid}.alerteRetenue) ; une tablette muette seule dans son
//     coin, ou déjà signalée avant la panne, n'est jamais retenue ;
//   - si la panne dure encore après ATTENTE_MS : un seul message, qui ne met pas la tablette en cause ;
//   - panne finie (le groupe a fondu) : une tablette encore muette ATTENTE_MS plus tard reçoit l'alerte habituelle.
// Tanguy est prévenu par surveillance.js (« N tablettes ne répondent plus en même temps »), qui lit alerteType.
// Une seule famille cliente : impossible de faire la différence, l'alerte part comme avant.
// Sans base de données (panne-tablettes.test.js).

// Le jour une tablette donne signe de vie toutes les 45 min, la nuit toutes les 2 h : coupées par la même panne, leurs
// derniers signes tiennent dans 2 h.
const ENSEMBLE_MS = 2 * 3600_000;
const ATTENTE_MS = 3600_000;
// Tour de jour manqué (45 min) : la tablette compte dans le groupe, sans attendre 1 h 40. Sinon les premières muettes
// d'une panne seraient annoncées à leurs familles avant que les autres ne se voient.
const TOUR_MANQUE_MS = 55 * 60_000;

// Au moins 3 familles et 10 % des tablettes, ou au moins 2 familles et la moitié (petit parc).
const enNombre = (familles, tablettes, total) => (familles >= 3 && tablettes >= 0.1 * (total || 0))
  || (familles >= 2 && !!total && tablettes >= 0.5 * total);

// muettes : [{ cle, fid, vue }] (vue : dernier signe, ms) → ensemble des cles tombées ensemble en panne.
function tombeesEnsemble(muettes, total) {
  const triees = muettes.filter((m) => m.vue).sort((a, b) => a.vue - b.vue);
  const groupe = new Set();
  for (let i = 0; i < triees.length; i++) {
    const lot = [];
    for (let j = i; j < triees.length && triees[j].vue - triees[i].vue <= ENSEMBLE_MS; j++) lot.push(triees[j]);
    if (enNombre(new Set(lot.map((m) => m.fid)).size, lot.length, total)) for (const m of lot) groupe.add(m.cle);
  }
  return groupe;
}

// Que faire d'une tablette muette ? retenue : { le, vueLe, dite } déjà sur sa fiche (ms), ou null.
//   { action: 'retenir', retenue }  ne rien dire ; 'panne' : dire la panne, une fois ; 'alerter' : l'alerte habituelle.
function decider({ enPanne, retenue, maintenant }) {
  if (enPanne) {
    const r = { le: retenue ? retenue.le : maintenant, vueLe: maintenant, dite: !!(retenue && retenue.dite) };
    return !r.dite && maintenant - r.le >= ATTENTE_MS ? { action: 'panne', retenue: { ...r, dite: true } } : { action: 'retenir', retenue: r };
  }
  if (retenue && maintenant - retenue.vueLe < ATTENTE_MS) return { action: 'retenir', retenue };
  return { action: 'alerter', retenue: null };
}

function messagePanne(nom) {
  return {
    titre: 'Plusieurs tablettes ne donnent plus de nouvelles',
    texte: `Le problème vient sans doute de Papote, pas de chez ${nom}. En attendant, vous pouvez essayer par téléphone.`,
  };
}

module.exports = { tombeesEnsemble, decider, messagePanne, ENSEMBLE_MS, ATTENTE_MS, TOUR_MANQUE_MS };
