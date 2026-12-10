// Recherche d'une ville par son NOM ou son CODE POSTAL, dans un seul champ (Tanguy, 09/12). Le même comportement
// que sur le site (vitrine/commande.html garde sa copie : les deux sites ne partagent pas leurs fichiers) :
//   - cinq chiffres : TOUTES les communes de ce code postal, par ordre alphabétique ;
//   - trois lettres ou plus : les communes dont le nom commence ainsi, les plus peuplées d'abord (8 au plus) ;
//   - sinon : rien encore (null), on attend la suite.
// Chaque ville : { nom, cp, departement, lat, lon, insee }. Découpage administratif (geo.api.gouv.fr), sans clé.
const GEO = 'https://geo.api.gouv.fr/communes';
const CHAMPS = 'fields=nom,code,codesPostaux,centre,departement&format=json';

export function sorteDeRecherche(texte) {
  const q = String(texte || '').trim();
  if (/^\d{5}$/.test(q)) return 'cp';
  if (/^\d+$/.test(q) || q.length < 3) return null;
  return 'nom';
}

export async function chercherVilles(texte, { signal } = {}) {
  const q = String(texte || '').trim();
  const sorte = sorteDeRecherche(q);
  if (!sorte) return null;
  const url = sorte === 'cp' ? `${GEO}?codePostal=${q}&${CHAMPS}`
    : `${GEO}?nom=${encodeURIComponent(q)}&boost=population&limit=8&${CHAMPS}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`communes ${r.status}`);
  const villes = (await r.json()).filter((c) => c?.nom && c.centre?.coordinates).map((c) => ({
    nom: c.nom,
    // Recherche par code postal : celui tapé ; par nom : le premier de la commune (les grandes villes en ont plusieurs).
    cp: sorte === 'cp' ? q : (c.codesPostaux || [])[0] || '',
    departement: c.departement?.nom || '',
    lat: c.centre.coordinates[1],
    lon: c.centre.coordinates[0],
    insee: c.code || '',
  }));
  if (sorte === 'cp') villes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return villes;
}

// « 07310 · Ardèche » : la ligne grise sous le nom.
export const detailVille = (v) => [v.cp, v.departement].filter(Boolean).join(' · ');
