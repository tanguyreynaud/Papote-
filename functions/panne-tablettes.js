// Beaucoup de tablettes muettes EN MÊME TEMPS : la panne vient sans doute de Papote (base, internet, réseau mobile), pas
// de chez chaque Mamie. Avant, toutes les familles recevaient « La tablette de Mamie ne répond plus, est-elle bien
// branchée ? » d'un coup (Tanguy, 25/12 : pas de message grave sans en être sûr). alertes.js s'en sert ainsi :
//   - l'alerte des tablettes du groupe est retenue (members/{uid}.alerteRetenue) ; une tablette muette seule dans son
//     coin, ou déjà signalée avant la panne, n'est jamais retenue ;
//   - si la panne dure encore après ATTENTE_MS : un seul message, qui ne met pas la tablette en cause ;
//   - panne finie (le groupe a fondu) : une tablette encore muette ATTENTE_MS plus tard reçoit l'alerte habituelle ;
//   - encore muette APRES_MESSAGE_MS après ce message : l'alerte habituelle part quand même (relecture du 29/12 : elle
//     pouvait ne jamais partir tant que le groupe restait muet).
// Tanguy est prévenu par surveillance.js (« N tablettes ne répondent plus en même temps »), qui lit alerteType, avec un
// seuil plus bas exprès (3 familles et 10 %) : il le sait avant les familles.
// Sans base de données (panne-tablettes.test.js).

// Le jour une tablette donne signe de vie toutes les 45 min, la nuit toutes les 2 h : coupées par la même panne, leurs
// derniers signes tiennent dans 2 h.
const ENSEMBLE_MS = 2 * 3600_000;
const ATTENTE_MS = 3600_000;
const APRES_MESSAGE_MS = 3 * 3600_000;
// Tour de jour manqué (45 min) : la tablette compte dans le groupe, sans attendre 1 h 40. Sinon les premières muettes
// d'une panne seraient annoncées à leurs familles avant que les autres ne se voient.
const TOUR_MANQUE_MS = 55 * 60_000;

// Combien de familles muettes ensemble pour croire à une panne de Papote (Tanguy, 29/12) ? total : les familles qui
// donnaient des nouvelles juste avant. Moins de 10 : jamais, l'alerte habituelle part toujours (deux tablettes
// débranchées le même soir passaient pour une panne). De 10 à 100 : la moitié. Jusqu'à 500 : un quart. Au-delà : 10 %.
const PARC_MIN = 10;
const part = (total) => (total <= 100 ? 0.5 : total <= 500 ? 0.25 : 0.1);
const famillesQuilFaut = (total) => (total >= PARC_MIN ? Math.ceil(total * part(total)) : Infinity);
const FAMILLES_MIN = famillesQuilFaut(PARC_MIN);

// muettes : [{ cle, fid, vue }] (vue : dernier signe, ms) ; vivantes : familles dont la tablette donne des nouvelles
// → ensemble des cles tombées ensemble en panne.
function tombeesEnsemble(muettes, vivantes) {
  const triees = muettes.filter((m) => m.vue).sort((a, b) => a.vue - b.vue);
  const faut = famillesQuilFaut(new Set([...vivantes, ...triees.map((m) => m.fid)]).size);
  const groupe = new Set();
  for (let i = 0; i < triees.length; i++) {
    const lot = [];
    for (let j = i; j < triees.length && triees[j].vue - triees[i].vue <= ENSEMBLE_MS; j++) lot.push(triees[j]);
    if (new Set(lot.map((m) => m.fid)).size >= faut) for (const m of lot) groupe.add(m.cle);
  }
  return groupe;
}

// Que faire d'une tablette muette ? retenue : { le, vueLe, dite, diteLe } déjà sur sa fiche (ms), ou null.
//   { action: 'retenir', retenue }  ne rien dire ; 'panne' : dire la panne, une fois ; 'alerter' : l'alerte habituelle.
function decider({ enPanne, retenue, maintenant }) {
  // diteLe absent : message envoyé par la version d'avant le 29/12, ATTENTE_MS après le début.
  const diteLe = retenue && retenue.dite ? retenue.diteLe || retenue.le + ATTENTE_MS : null;
  if (diteLe && maintenant - diteLe >= APRES_MESSAGE_MS) return { action: 'alerter', retenue: null };
  if (enPanne) {
    const r = { le: retenue ? retenue.le : maintenant, vueLe: maintenant, dite: !!diteLe, diteLe };
    return !r.dite && maintenant - r.le >= ATTENTE_MS ? { action: 'panne', retenue: { ...r, dite: true, diteLe: maintenant } } : { action: 'retenir', retenue: r };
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

module.exports = { tombeesEnsemble, decider, messagePanne, famillesQuilFaut, FAMILLES_MIN, ENSEMBLE_MS, ATTENTE_MS, APRES_MESSAGE_MS, TOUR_MANQUE_MS };
