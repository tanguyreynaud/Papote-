// Heures où une alerte peut sonner sur le téléphone de la famille (Tanguy, 09/12 : « entre 8 h et 20 h, pas tard
// la nuit »). Hors de ces heures, « débranchée », « ne répond plus » et l'avis de paiement attendent 8 h ; ce qui
// s'est arrangé entre-temps ne part jamais. Les appels et le SOS ne passent pas par ici : toujours tout de suite.
const JOUR = { de: 8, a: 20 };

// Réglé par les essais (parcours/simulation.js) : true ou false impose le jour ou la nuit, null suit l'horloge.
let force = null;

function minutesParis(ms) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(ms)).split(':').map(Number);
  return h * 60 + m;
}

// Vrai de 8 h 00 à 20 h 00 compris, à Paris.
function deJour(ms = Date.now()) {
  if (force !== null) return force;
  const t = minutesParis(ms);
  return t >= JOUR.de * 60 && t <= JOUR.a * 60;
}

module.exports = { deJour, JOUR, _forcer: (v) => { force = v; } };
