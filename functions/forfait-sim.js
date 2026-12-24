// Forfait d'une carte SIM (Tanguy, 08/12) : nos cartes sont des forfaits mensuels qui repartent tout
// seuls le même jour chaque mois, sans recharge. Partagé par l'admin (gestion.js), le chat d'aide (fiche-chat.js) et
// l'assistant de l'admin (ia-admin.js). Même règle côté page : web/js/gestion.js (dlattc), forfaitDeLigne.
'use strict';

function decalageParis(t) {
  const nom = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'shortOffset' })
    .formatToParts(new Date(t)).find((x) => x.type === 'timeZoneName').value; // « GMT+1 »
  const m = /GMT([+-]\d+)/.exec(nom);
  return m ? Number(m[1]) * 3600000 : 0;
}

// Forfait mensuel (le cas normal) ou ancien pass en jours ? Pass seulement pour une ligne notée « En jours », sans
// jour de renouvellement et rechargée à la main. Toute autre ligne (sans « periode », renouvelée par l'opérateur,
// jour noté) est un forfait mensuel : c'est ainsi que les fiches d'avant le 08/12 passent au mensuel sans rien réécrire.
const estPass = (l) => !!l && l.periode === 'jours' && !l.jourRenouvellement && l.renouvellementAuto !== true;
const jourDeParis = (t) => new Date(t + decalageParis(t)).getUTCDate();
// Jour du mois où le forfait repart : celui noté sur la ligne, sinon le jour d'activation (un forfait mensuel repart
// à la date anniversaire de l'activation), sinon la date notée avant le 08/12. null si on ne sait pas.
function jourDuForfait(l) {
  const n = l && l.jourRenouvellement;
  if (Number.isInteger(n) && n >= 1 && n <= 31) return n;
  const repere = l && (l.activation || l.prochaineRecharge || l.derniereRecharge);
  return repere ? jourDeParis(repere) : null;
}
// Prochain renouvellement (minuit à Paris, en ms) : le prochain « jour » du mois après aujourd'hui (le dernier du mois
// s'il n'existe pas : le 31 → le 30 ou le 28). Pass : la fin notée. null si on ne sait pas.
function prochainRenouvellement(l, maintenant = Date.now()) {
  if (estPass(l)) return l.prochaineRecharge || null;
  const jour = jourDuForfait(l);
  if (!jour) return null;
  const p = new Date(maintenant + decalageParis(maintenant));
  const le = (a, m) => Date.UTC(a, m, Math.min(jour, new Date(Date.UTC(a, m + 1, 0)).getUTCDate()));
  let t = le(p.getUTCFullYear(), p.getUTCMonth());
  if (t <= Date.UTC(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate())) t = le(p.getUTCFullYear(), p.getUTCMonth() + 1);
  return t - decalageParis(t);
}

// ---------- Taille du forfait (Tanguy, 23/12) ----------
// Lue sur CHAQUE carte (sims/{id}.go), jamais écrite en dur : clients en 5 Go, ses deux mamies en 1 Go, offre box sans
// carte. Forfait inconnu = 1 Go, le réglage le plus prudent, comme la tablette (Forfait.java, DEFAUT_MO). Même règle et
// mêmes durées côté page : web/js/forfait.js (dlattc) ; les deux essais portent le même tableau.
const MO_DEFAUT = 1000;
// Mo du mois. 0 = pas de limite.
const moForfait = (l) => (l && Number.isFinite(l.go) && l.go >= 0 ? Math.round(l.go * 1000) : MO_DEFAUT);
// Durée d'appel vidéo par mois sur 1 Go pour les trois qualités de l'appli, en minutes (place gardée pour les photos).
const MINUTES_PAR_GO = { tresNette: 150, nette: 180, econome: 210 };
// Pour ce forfait, à la demi-heure du dessous (jamais plus que ce qui est vrai) ; null sans limite.
function minutesVisio(mo, qualite = 'nette') {
  if (!(mo > 0)) return null;
  return Math.max(30, Math.floor((MINUTES_PAR_GO[qualite] * mo) / 1000 / 30) * 30);
}
const dureeTexte = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`);
const goTexte = (mo) => (mo >= 1000 ? `${(mo / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : `${mo} Mo`);

module.exports = {
  MO_DEFAUT, moForfait, minutesVisio, dureeTexte, goTexte,
  estPass, jourDuForfait, prochainRenouvellement, jourDeParis, decalageParis,
};
