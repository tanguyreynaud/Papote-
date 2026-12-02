// Qui prévenir dans une famille : les responsables (celui qui a installé + ceux désignés dans admins) qui en font
// ENCORE partie.
//
// Pourquoi ce filtre (passe du 02/12) : la liste admins n'est pas nettoyée quand un responsable quitte lui-même la
// famille (il n'a plus le droit d'écrire la fiche de la famille), et createdBy ne change jamais. Sans filtre, un
// ancien responsable continuait de recevoir les e-mails « forfait presque épuisé », « Untel veut rejoindre la
// famille »… d'une famille qu'il a quittée. Et une entrée abîmée dans admins (pas un texte, avec « / » : les règles ne
// contrôlent que la taille de la liste) faisait échouer la lecture des jetons, donc TOUTES les alertes de la famille.
//
// Si la lecture des fiches échoue (panne passagère), on garde la liste brute nettoyée : mieux vaut prévenir un
// ancien responsable que ne prévenir personne.

const idValide = (u) => typeof u === 'string' && u.length > 0 && u.length <= 128 && !u.includes('/');

// Liste brute, sans doublon ni entrée abîmée. `famille` : les données de la fiche (objet simple).
function responsablesInscrits(famille) {
  const f = famille || {};
  const admins = Array.isArray(f.admins) ? f.admins : [];
  return [...new Set([f.createdBy, ...admins].filter(idValide))];
}

// Une fiche de membre compte-t-elle comme « responsable encore là » ? (pure, testée)
function encoreLa(fiche) {
  if (!fiche || !fiche.exists) return false;
  const role = fiche.get('role');
  const statut = fiche.get('status') || 'active';
  return role !== 'tablette' && statut === 'active';
}

// Responsables encore membres actifs de la famille. `sauf` : un identifiant à ne pas prévenir (celui qui agit).
async function responsablesActifs(db, fid, famille, { sauf = null, logger = console } = {}) {
  const inscrits = responsablesInscrits(famille).filter((u) => u !== sauf);
  if (!inscrits.length) return [];
  try {
    const fiches = await db.getAll(...inscrits.map((u) => db.doc(`families/${fid}/members/${u}`)));
    return inscrits.filter((u, i) => encoreLa(fiches[i]));
  } catch (e) {
    logger.warn(`Responsables ${fid} : fiches illisibles, liste brute gardée`, e && e.message);
    return inscrits;
  }
}

module.exports = { responsablesActifs, responsablesInscrits, encoreLa, idValide };
