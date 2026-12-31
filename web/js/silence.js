// Silence toléré avant de dire « la tablette ne répond plus » : même règle que le serveur (functions/alertes.js,
// etatAlerte). Le jour, la tablette se signale toutes les 45 min (07/12, forfait SIM ; 30 avant) : 1 h 40, un tour manqué ne compte pas. Pendant la veille de la famille
// (families/{fid}.veille, 23 h-5 h par défaut), toutes les 2 h pour ménager la carte SIM (Tanguy, 21/11) : 3 h, et
// encore 30 min après le réveil, le temps du premier tour du matin. Heure de Paris, comme le serveur.
export const SILENCE_JOUR_MS = 100 * 60_000;
export const SILENCE_NUIT_MS = 3 * 3600_000;
const GRACE_MATIN_MS = 30 * 60_000;

export function minutesParis(ms) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(ms)).split(':').map(Number);
  return h * 60 + m;
}

// Réglage borné comme le serveur (veille.js, veilleSure) : coucher 19 h-minuit (le petit matin compte après minuit),
// réveil 5 h-10 h, défaut 23 h-5 h. Toujours active (Tanguy, 15/12) : un ancien « active: false » ne compte plus.
function bornesVeille(v) {
  const lire = (h, m, defaut) => (Number.isInteger(h) && h >= 0 && h <= 23 ? h * 60 + (m === 30 ? 30 : 0) : defaut);
  const borner = (t, min, max) => Math.min(max, Math.max(min, t));
  const apresMinuit = (t) => (t < 12 * 60 ? t + 24 * 60 : t);
  const o = v && typeof v === 'object' ? v : {};
  return {
    active: true,
    de: borner(apresMinuit(lire(o.de, o.deMin, 23 * 60)), 19 * 60, 24 * 60) % (24 * 60),
    a: borner(lire(o.a, o.aMin, 5 * 60), 5 * 60, 10 * 60),
  };
}

export function enVeilleParis(veille, ms) {
  const v = bornesVeille(veille);
  if (!v.active) return false;
  const t = minutesParis(ms);
  if (v.de < v.a) return t >= v.de && t < v.a;
  if (v.de > v.a) return t >= v.de || t < v.a;
  return false;
}

export function silenceTolereMs(veille, maintenant = Date.now()) {
  return enVeilleParis(veille, maintenant) || enVeilleParis(veille, maintenant - GRACE_MATIN_MS)
    ? SILENCE_NUIT_MS : SILENCE_JOUR_MS;
}
