// Tablettes en cours d'installation, dites par le PC (28/12, Tanguy : les voir dans Papote Admin, et reprendre une installation
// arrêtée). suiviInstallations/{n° de série} = { serie, modele, etat, etape, essai, raisons, pc, qui, debutLe, vuLe } : serveur
// seulement (aucune règle Firestore ne l'ouvre), effacée quand l'installation est finie. Rien d'une famille n'y entre.
//   etat : 'en-cours' (redit au moins toutes les 5 minutes) ou 'arretee'. Muette depuis 12 minutes : arrêtée aussi (PC éteint).
// Un PC avec la clé d'administration écrit la même fiche lui-même (outils/gestion/suivre-installation.js, branche de la
// tablette) : CHANGER L'UN SANS L'AUTRE les ferait diverger.
const MUETTE_MS = 12 * 60e3;
const texte = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function fiche(d, avant, maintenant = Date.now()) {
  const etat = d.etat === 'arretee' ? 'arretee' : 'en-cours';
  return {
    serie: d.serie, modele: texte(d.modele, 80), etat, etape: Math.min(5, Math.max(2, Number(d.etape) || 3)), essai: d.essai === true,
    raisons: etat === 'arretee' ? (Array.isArray(d.raisons) ? d.raisons : []).slice(0, 5).map((r) => texte(r, 200)).filter(Boolean) : [],
    pc: texte(d.pc, 40), qui: texte(d.qui, 60), debutLe: (avant && avant.debutLe) || maintenant, vuLe: maintenant,
  };
}

async function suivre(db, d, maintenant = Date.now()) {
  const ref = db.collection('suiviInstallations').doc(d.serie);
  if (d.etat === 'finie') await ref.delete();
  else await ref.set(fiche(d, (await ref.get()).data(), maintenant));
}
const oublier = (db, serie) => db.collection('suiviInstallations').doc(serie).delete();

// Pour l'admin (gestionDonnees) : les plus récentes d'abord.
const lister = async (db, maintenant = Date.now()) => (await db.collection('suiviInstallations').get()).docs.map((x) => x.data())
  .map((x) => ({ ...x, etat: x.etat === 'en-cours' && maintenant - x.vuLe > MUETTE_MS ? 'arretee' : x.etat }))
  .sort((a, b) => b.vuLe - a.vuLe);

module.exports = { fiche, suivre, oublier, lister, MUETTE_MS };
