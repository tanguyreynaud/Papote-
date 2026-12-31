// Recherche d'une ville par son NOM ou son CODE POSTAL, dans un seul champ (Tanguy, 09/12). Le même comportement
// que sur le site (vitrine/commande.html garde sa copie : les deux sites ne partagent pas leurs fichiers) :
//   - cinq chiffres : TOUTES les communes de ce code postal, par ordre alphabétique ;
//   - trois lettres ou plus : les communes dont le nom commence ainsi, les plus peuplées d'abord (8 au plus) ;
//   - sinon : rien encore (null), on attend la suite.
// Chaque ville : { nom, cp, departement, lat, lon, insee }. Sans clé.
const GEO = 'https://geo.api.gouv.fr/communes';
const CHAMPS = 'fields=nom,code,codesPostaux,centre,departement&format=json';

export function sorteDeRecherche(texte) {
  const q = String(texte || '').trim();
  if (/^\d{5}$/.test(q)) return 'cp';
  if (/^\d+$/.test(q) || q.length < 3) return null;
  return 'nom';
}

// Deux services de l'État se remplacent (Tanguy, 29/12) : l'annuaire des communes, puis les adresses de l'IGN s'il rate, ou
// s'il n'a rien dit au bout de 2,5 s. La première bonne réponse gagne ; une erreur seulement si les deux ont raté.
const ATTENTE_SECOURS = 2500;
export function premierQuiRepond(premier, secours, attente = ATTENTE_SECOURS) {
  return new Promise((ok, ko) => {
    let rates = 0;
    let lance = false;
    let erreur = null;
    let minuterie = 0;
    const rate = (e) => { erreur = erreur || e; rates += 1; if (rates === 2) ko(erreur); };
    const lancer = () => { if (lance) return; lance = true; clearTimeout(minuterie); secours().then(ok, rate); };
    minuterie = setTimeout(lancer, attente);
    premier().then((v) => { clearTimeout(minuterie); lance = true; ok(v); }, (e) => { rate(e); lancer(); });
  });
}

async function lireJson(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`communes ${r.status}`);
  return r.json();
}

async function parAnnuaire(q, sorte, signal) {
  const url = sorte === 'cp' ? `${GEO}?codePostal=${q}&${CHAMPS}`
    : `${GEO}?nom=${encodeURIComponent(q)}&boost=population&limit=8&${CHAMPS}`;
  return (await lireJson(url, signal)).filter((c) => c?.nom && c.centre?.coordinates).map((c) => ({
    nom: c.nom,
    // Recherche par code postal : celui tapé ; par nom : le premier de la commune (les grandes villes en ont plusieurs).
    cp: sorte === 'cp' ? q : (c.codesPostaux || [])[0] || '',
    departement: c.departement?.nom || '',
    lat: c.centre.coordinates[1],
    lon: c.centre.coordinates[0],
    insee: c.code || '',
  }));
}

const IGN = 'https://data.geopf.fr/geocodage/search?index=address&type=municipality';
async function parAdresses(q, sorte, signal) {
  const url = `${IGN}&limit=${sorte === 'cp' ? 50 : 8}&autocomplete=1&q=${encodeURIComponent(q)}`;
  return ((await lireJson(url, signal)).features || [])
    .filter((f) => f?.properties?.name && f.geometry?.coordinates && (sorte !== 'cp' || f.properties.postcode === q))
    .map(({ properties: p, geometry }) => ({
      nom: p.name,
      cp: p.postcode || '',
      departement: (p.context || '').split(', ')[1] || '',
      lat: geometry.coordinates[1],
      lon: geometry.coordinates[0],
      insee: p.citycode || '',
    }));
}

export async function chercherVilles(texte, { signal } = {}) {
  const q = String(texte || '').trim();
  const sorte = sorteDeRecherche(q);
  if (!sorte) return null;
  const villes = await premierQuiRepond(() => parAnnuaire(q, sorte, signal), () => parAdresses(q, sorte, signal));
  if (sorte === 'cp') villes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  return villes;
}

// « 07310 · Ardèche » : la ligne grise sous le nom.
export const detailVille = (v) => [v.cp, v.departement].filter(Boolean).join(' · ');
