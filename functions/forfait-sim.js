// Forfait d'une carte SIM (Tanguy, 08/12) : nos cartes sont des forfaits mensuels (Sosh 1 Go) qui repartent tout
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

module.exports = { estPass, jourDuForfait, prochainRenouvellement, jourDeParis, decalageParis };
