// Mode économie (coupe-circuit des dépenses Google, budget.js ; Tanguy, 21/12) : quand la facture Google du mois
// atteint le plafond, ce qui coûte chez Google sans être nécessaire à la personne âgée se met en pause, tout seul.
//
//   En pause : la voix naturelle des messages (voix.js : la tablette lit avec sa propre voix) et le compteur de
//              visites du site (compter).
//   JAMAIS en pause : appels, SOS, photos et vidéos, rappels, notifications, mises à jour des tablettes, paiements,
//              commandes, chat d'aide, admin, journaux de diagnostic (ils servent à trouver ce qui coûte).
//
// Le drapeau est dans interne/budget (champ economie : { depuis, cout }), écrit par budget.js dans la même
// transaction que le palier : il ne peut pas être « à moitié posé ». Il est gardé en mémoire 60 s par instance
// (une lecture par minute et par instance au plus). Base illisible : PAS d'économie (on ne coupe jamais par erreur).

const { db: base } = require('./base');

const DOCUMENT = 'interne/budget';
const CACHE_MS = 60 * 1000;
let memoire = null; // { lu (ms), actif }

async function enEconomie({ db = base(), maintenant = Date.now() } = {}) {
  if (memoire && maintenant - memoire.lu < CACHE_MS && maintenant >= memoire.lu) return memoire.actif;
  try {
    const s = await db.doc(DOCUMENT).get();
    memoire = { lu: maintenant, actif: !!(s.exists && s.get('economie')) };
  } catch (e) {
    return false;
  }
  return memoire.actif;
}

// Pour les essais, et pour budget.js juste après un changement (l'instance qui change le drapeau le sait tout de suite).
function oublier() { memoire = null; }

// Erreur reconnaissable : ce n'est pas une panne, les appelants ne la journalisent pas en erreur.
class EnPause extends Error {
  constructor(quoi) { super(`${quoi} : en pause (mode économie)`); this.pause = true; }
}

module.exports = { enEconomie, oublier, EnPause, DOCUMENT };
