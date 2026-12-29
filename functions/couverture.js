// Couverture 4G chez la personne équipée (Tanguy, 2026-10-29) : la commande n'est possible que si la carte SIM
// fournie capte bien à son adresse. C'est Papote qui vérifie, pas la famille.
//
// Deux réseaux (Tanguy, 09/12) : les cartes sont des Sosh (réseau Orange) par défaut, et Tanguy met une carte
// Bouygues ou RED (réseau SFR) pour la famille où Orange capte moins bien (Accons, par exemple). La commande est donc
// possible si l'un des trois capte bien, et
// la commande garde le niveau de chacun et la carte conseillée (reseauxA, simConseillee).
//
// Source : cartes de couverture théorique 4G Bouygues, Orange et SFR de l'ARCEP (« Mon réseau mobile », licence ouverte),
// réduites en carreaux de 100 m par outils/couverture/construire.py (couverture/<bouygues|orange>-4g.*), mises à jour
// chaque trimestre. Niveaux de l'ARCEP :
//   TBC très bonne couverture : internet marche dehors et, dans la plupart des cas, dans la maison ;
//   BC  bonne couverture      : dehors dans la plupart des cas, parfois dans la maison ;
//   CL  couverture limitée    : dehors dans la plupart des cas, probablement pas dans la maison.
// Éligible : très bonne ou bonne couverture. « Limitée » ne l'est pas : la tablette reste dans la maison.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const NIVEAUX = [null, 'CL', 'BC', 'TBC'];
const ELIGIBLES = ['TBC', 'BC'];
// Réseaux lus, du réseau par défaut (cartes Sosh) au réseau de secours ; carte SIM à mettre pour chacun.
const RESEAUX = ['orange', 'bouygues', 'sfr'];
const CARTE_SIM = { orange: 'Sosh', bouygues: 'Bouygues', sfr: 'RED' };
const DOSSIER = path.join(__dirname, 'couverture');

// Lambert-93 (RGF93, EPSG:2154) depuis la latitude et la longitude en degrés (WGS84, écart négligeable ici).
// Formules de l'IGN (projection conique conforme, ellipsoïde GRS80).
const L93 = { n: 0.7256077650532670, c: 11754255.4261, xs: 700000, ys: 12655612.0499, e: 0.0818191910428158, lon0: 3 };
function lambert93(lat, lon) {
  const phi = (lat * Math.PI) / 180;
  const s = Math.sin(phi);
  const L = 0.5 * Math.log((1 + s) / (1 - s)) - (L93.e / 2) * Math.log((1 + L93.e * s) / (1 - L93.e * s));
  const R = L93.c * Math.exp(-L93.n * L);
  const g = L93.n * (((lon - L93.lon0) * Math.PI) / 180);
  return { x: L93.xs + R * Math.sin(g), y: L93.ys - R * Math.cos(g) };
}

// Grilles chargées une fois par instance (≈ 30 Mo en mémoire chacune, 5 Mo sur le disque). Toutes ont la même
// origine, le même pas et la même taille (construire.py) : un carreau a le même numéro dans chacune.
const grilles = {};
function charger(reseau = 'bouygues') {
  if (!grilles[reseau]) {
    const meta = JSON.parse(fs.readFileSync(path.join(DOSSIER, `${reseau}-4g.json`), 'utf8'));
    grilles[reseau] = { meta, octets: zlib.gunzipSync(fs.readFileSync(path.join(DOSSIER, `${reseau}-4g.bin.gz`))) };
  }
  return grilles[reseau];
}
// Lues dès le réveil de la fonction « couverture » (garde-au-chaud.js) : la première vérification n'attend pas leur lecture.
const prechauffer = () => { RESEAUX.forEach((r) => charger(r)); partCalculee('07186'); };
const niveauDuCarreau = (reseau, i) => { const o = charger(reseau).octets; return NIVEAUX[(o[i >> 2] >> (6 - 2 * (i & 3))) & 3]; };
const rang = (niveau) => NIVEAUX.indexOf(niveau);
// Le meilleur des niveaux donnés (null si aucun).
const meilleur = (niveaux) => niveaux.reduce((m, n) => (rang(n) > rang(m) ? n : m), null);
// Le carreau est-il bien couvert par au moins un des réseaux ?
const carreauBon = (i) => RESEAUX.some((r) => ELIGIBLES.includes(niveauDuCarreau(r, i)));

// Numéro du carreau qui contient ce point, ou -1 hors de la carte.
function carreau(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return -1;
  const { meta } = charger();
  const { x, y } = lambert93(lat, lon);
  const col = Math.floor((x - meta.x0) / meta.pas);
  const lig = Math.floor((meta.y1 - y) / meta.pas);
  if (col < 0 || lig < 0 || col >= meta.largeur || lig >= meta.hauteur) return -1;
  return lig * meta.largeur + col;
}

// Niveau du carreau qui contient ce point sur ce réseau : 'TBC', 'BC', 'CL', ou null (pas de couverture, ou hors de
// la carte).
function niveauA(lat, lon, reseau = 'bouygues') {
  const i = carreau(lat, lon);
  return i < 0 ? null : niveauDuCarreau(reseau, i);
}

// { orange, bouygues, sfr } : le niveau de chaque réseau à ce point.
function reseauxA(lat, lon) {
  return Object.fromEntries(RESEAUX.map((r) => [r, niveauA(lat, lon, r)]));
}

// Carte SIM à mettre dans la tablette (Tanguy, 09/12) : Sosh si Orange est très bon ; sinon Bouygues s'il est très
// bon ; sinon RED (SFR) s'il l'est ; sinon le meilleur des trois (dans ce même ordre à égalité). { reseau, carte, tresBonne } ; tresBonne faux = à regarder.
function simConseillee(reseaux) {
  const r = reseaux || {};
  const choix = RESEAUX.find((x) => r[x] === 'TBC') || RESEAUX.reduce((m, x) => (rang(r[x]) > rang(r[m]) ? x : m), RESEAUX[0]);
  return { reseau: choix, carte: CARTE_SIM[choix], tresBonne: r[choix] === 'TBC' };
}

// Coordonnées reçues du site (texte) : nombres dans la France métropolitaine, sinon null.
function coordonnees(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || la < 41 || la > 51.5 || lo < -5.5 || lo > 10) return null;
  return { lat: la, lon: lo };
}

// { niveau, eligible, trimestre } pour l'adresse choisie sur la page de commande : niveau = le meilleur des
// réseaux (Tanguy met la carte du réseau qui capte).
function verifier(lat, lon) {
  const c = coordonnees(lat, lon);
  const niveau = c ? meilleur(Object.values(reseauxA(c.lat, c.lon))) : null;
  return { niveau, eligible: ELIGIBLES.includes(niveau), trimestre: c ? charger().meta.trimestre : null };
}

// Commune seule, quand l'acheteur ne connaît pas l'adresse exacte (Tanguy, 2026-10-29) : acceptée si au moins
// 95 % de sa surface a une 4G bonne ou très bonne (sur l'un des réseaux, carreau par carreau), sans autre vérification ensuite. En dessous, la page demande la rue.
const SEUIL_COMMUNE = 0.95;
const CONTOURS = 'https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature'
  + '&typeNames=ADMINEXPRESS-COG-CARTO.LATEST:commune&outputFormat=application/json&srsName=EPSG:2154&cql_filter=';

// Abscisses où la ligne horizontale y coupe le contour (trous compris), de gauche à droite : entre la 1re et la 2e on est
// dedans, entre la 2e et la 3e dehors, etc. (règle pair-impair). Une seule lecture du contour par ligne de carreaux.
function coupes(y, anneaux) {
  const xs = [];
  for (const anneau of anneaux) {
    for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
      const [xi, yi] = anneau[i];
      const [xj, yj] = anneau[j];
      if ((yi > y) !== (yj > y)) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
    }
  }
  return xs.sort((u, v) => u - v);
}

// Part des carreaux de 100 m de la commune (géométrie GeoJSON en Lambert-93) dont la 4G est bonne ou très bonne sur
// au moins un des réseaux (Orange, Bouygues, SFR).
function partCouverte(geometrie) {
  const { meta } = charger();
  const polygones = geometrie.type === 'Polygon' ? [geometrie.coordinates] : geometrie.coordinates;
  let total = 0;
  let bons = 0;
  for (const anneaux of polygones) {
    const xs = anneaux[0].map((p) => p[0]);
    const ys = anneaux[0].map((p) => p[1]);
    const c0 = Math.max(0, Math.floor((Math.min(...xs) - meta.x0) / meta.pas));
    const c1 = Math.min(meta.largeur - 1, Math.floor((Math.max(...xs) - meta.x0) / meta.pas));
    const l0 = Math.max(0, Math.floor((meta.y1 - Math.max(...ys)) / meta.pas));
    const l1 = Math.min(meta.hauteur - 1, Math.floor((meta.y1 - Math.min(...ys)) / meta.pas));
    for (let lig = l0; lig <= l1; lig++) {
      const y = meta.y1 - (lig + 0.5) * meta.pas;
      const xs = coupes(y, anneaux);
      let n = 0; // coupes à gauche du centre du carreau (ou dessus)
      for (let col = c0; col <= c1; col++) {
        const x = meta.x0 + (col + 0.5) * meta.pas;
        while (n < xs.length && xs[n] <= x) n++;
        if ((xs.length - n) % 2 === 0) continue;
        total++;
        if (carreauBon(lig * meta.largeur + col)) bons++;
      }
    }
  }
  return total ? bons / total : 0;
}

// Trimestre des trois cartes : la part des communes calculée d'avance (outils/couverture/communes.js) ne vaut que pour elles.
const trimestres = () => Object.fromEntries(RESEAUX.map((r) => [r, charger(r).meta.trimestre]));
let calculees;
function partCalculee(insee) {
  if (calculees === undefined) {
    try {
      const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DOSSIER, 'communes.json.gz'))));
      calculees = JSON.stringify(d.trimestres) === JSON.stringify(trimestres()) ? d.parts : null;
    } catch (e) {
      calculees = null; // fichier absent ou illisible : le contour est demandé, comme avant
    }
  }
  return calculees && Object.hasOwn(calculees, insee) ? calculees[insee] / 100 : null;
}

// Contour d'une commune en Lambert-93 : l'IGN, puis l'annuaire des communes de l'État s'il ne répond pas (Tanguy, 29/12).
// Rend null si la commune n'existe pas ; lève une erreur si aucun des deux ne répond.
const SECOURS = (insee) => `https://geo.api.gouv.fr/communes/${insee}?fields=contour&format=json`;
async function contourDe(insee, chercher) {
  try {
    const r = await chercher(CONTOURS + encodeURIComponent(`code_insee='${insee}'`), { signal: AbortSignal.timeout(DELAI_CONTOUR_MS) });
    if (!r.ok) throw new Error(`Contour de la commune ${insee} : ${r.status}`);
    const f = ((await r.json()).features || [])[0];
    return f ? f.geometry : null;
  } catch (e) {
    const r = await chercher(SECOURS(insee), { signal: AbortSignal.timeout(DELAI_CONTOUR_MS) });
    if (r.status === 404) return null;
    if (!r.ok) throw e;
    const g = (await r.json()).contour;
    if (!g) return null;
    const plan = (anneau) => anneau.map(([lon, lat]) => { const p = lambert93(lat, lon); return [p.x, p.y]; });
    const polygones = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    return { type: 'MultiPolygon', coordinates: polygones.map((anneaux) => anneaux.map(plan)) };
  }
}

// { part, eligible, trimestre } pour une commune (code INSEE), ou null si la commune est introuvable. La part est
// calculée d'avance ; le contour n'est demandé que pour une commune qui n'est pas dans le fichier (nouvelle commune).
const communes = new Map();
const DELAI_CONTOUR_MS = 5000;
async function verifierCommune(insee, { chercher = fetch } = {}) {
  if (typeof insee !== 'string' || !/^(\d{5}|2[AB]\d{3})$/.test(insee)) return null;
  if (!communes.has(insee)) {
    // Délai maximum pour chaque service (audit du 11/11) : sans lui, le client restait devant « Un instant… ».
    const connue = partCalculee(insee);
    const g = connue == null ? await contourDe(insee, chercher) : null;
    communes.set(insee, connue ?? (g ? Math.floor(partCouverte(g) * 100) / 100 : null));
  }
  const part = communes.get(insee);
  if (part == null) return null;
  return { part, eligible: part >= SEUIL_COMMUNE, trimestre: charger().meta.trimestre };
}

// Adresse de la personne équipée choisie sur la page de commande (paramètres padr, plat, plon de commander, et
// pinsee pour une commune seule), vérifiée ici à nouveau : { adresse, lat, lon, niveau, eligible }, ou null.
async function procheDepuisRequete(q, options) {
  const adresse = typeof q.padr === 'string' ? q.padr.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  const c = coordonnees(q.plat, q.plon);
  if (!adresse || !c) return null;
  if (q.pinsee) {
    // Contours indisponibles au moment de payer (panne ou lenteur de data.geopf.fr) : la page a déjà vérifié la
    // commune quelques minutes plus tôt ; ici on vérifie au moins le point de la ville, au lieu de refuser tous les
    // paiements tant que ce service extérieur est en panne (audit du 11/11).
    let panne = false;
    const v = await verifierCommune(String(q.pinsee), options).catch(() => { panne = true; return null; });
    if (!panne) return v && { adresse, lat: c.lat, lon: c.lon, niveau: `commune:${Math.round(v.part * 100)}`, eligible: v.eligible };
  }
  const { niveau, eligible } = verifier(c.lat, c.lon);
  return { adresse, lat: c.lat, lon: c.lon, niveau, eligible };
}

// « Couverture à vérifier » dans l'admin (validé par Tanguy le 12/11, point 22 ; resserré le 09/12 pour lui éviter le
// travail inutile) : Tanguy regarde la carte « Mon réseau mobile » de l'ARCEP avant d'envoyer la tablette, puis coche
// « Vu », seulement quand :
//   commune-seule  : la commande a été acceptée sur la ville seule (≥ 95 % couverte), sans la rue ;
//   pas-tres-bonne : à l'adresse, ni Orange, ni Bouygues, ni SFR n'est en très bonne couverture (la seule qui promet internet
//                    dans la plupart des maisons, murs en pierre compris).
// Avant le 09/12 : aussi toute commune de moins de 2 000 habitants et toute adresse à moins de 200 m d'un carreau mal
// couvert (« petite-commune », « bord-de-zone », encore lus par l'admin pour les commandes d'avant). Dans les villages,
// c'était presque chaque commande ; le niveau de chaque réseau, calculé ici, fait maintenant ce travail.
const CARTE_ARCEP = 'https://monreseaumobile.arcep.fr/';

// Commune qui contient le point : { insee, nom, population }, ou null. Lève une erreur si le service ne répond pas.
const COMMUNE_DU_POINT = 'https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature'
  + '&typeNames=ADMINEXPRESS-COG-CARTO.LATEST:commune&outputFormat=application/json'
  + '&propertyName=code_insee,nom_officiel,population&cql_filter=';
async function communeDuPoint(lat, lon, { chercher = fetch } = {}) {
  if (!coordonnees(lat, lon)) return null;
  const r = await chercher(COMMUNE_DU_POINT + encodeURIComponent(`INTERSECTS(geometrie,POINT(${lat} ${lon}))`), { signal: AbortSignal.timeout(DELAI_CONTOUR_MS) });
  if (!r.ok) throw new Error(`Commune du point ${lat},${lon} : ${r.status}`);
  const p = (((await r.json()).features || [])[0] || {}).properties;
  return p ? { insee: p.code_insee || null, nom: p.nom_officiel || null, population: Number.isFinite(p.population) ? p.population : null } : null;
}

// Ce que la commande garde de la couverture à l'adresse du proche ({ adresse, lat, lon, couverture4g }) :
// { reseaux: { orange, bouygues, sfr }, sim: { reseau, carte, tresBonne }, trimestre }, ou null sans coordonnées.
function couvertureDuProche(proche) {
  if (!proche || !coordonnees(proche.lat, proche.lon)) return null;
  const reseaux = reseauxA(proche.lat, proche.lon);
  return { reseaux, sim: simConseillee(reseaux), trimestre: charger().meta.trimestre };
}

// Le proche d'une commande, avec le niveau de chaque réseau à son adresse et la carte SIM conseillée (affichés dans
// l'admin et l'e-mail « Nouvelle commande »). Grilles illisibles : le proche tel quel, la commande passe quand même.
function avecReseaux(proche) {
  if (!proche) return proche;
  try {
    const c = couvertureDuProche(proche);
    return c ? { ...proche, reseaux: c.reseaux, sim: c.sim } : proche;
  } catch (e) {
    return proche;
  }
}

// Raisons de regarder la couverture à la main, pour le proche d'une commande.
function raisonsAVerifier(proche) {
  const c = couvertureDuProche(proche);
  if (!c) return [];
  const raisons = [];
  if (String(proche.couverture4g || '').startsWith('commune:')) raisons.push('commune-seule');
  if (!c.sim.tresBonne) raisons.push('pas-tres-bonne');
  return raisons;
}

// Fiche « à vérifier » posée sur la commande, ou null si rien n'est à vérifier. Le nom de la commune n'est là que
// pour l'affichage : si l'IGN ne répond pas, la fiche part sans lui.
async function aVerifier(proche, options) {
  const raisons = raisonsAVerifier(proche);
  if (!raisons.length) return null;
  const commune = await communeDuPoint(proche.lat, proche.lon, options).catch(() => null);
  return {
    raisons,
    commune: (commune && commune.nom) || null,
    population: (commune && commune.population) ?? null,
    carte: CARTE_ARCEP,
  };
}

// L'adresse voyage dans les métadonnées Stripe (clés « proche_* »), comme le point relais.
function procheVersMeta(p) {
  return { proche_adresse: p.adresse, proche_lat: String(p.lat), proche_lon: String(p.lon), proche_4g: p.niveau || '', ...(p.nom ? { proche_nom: p.nom } : {}) };
}
function procheDepuisMeta(m) {
  if (!m || !m.proche_adresse) return null;
  return { adresse: m.proche_adresse, lat: Number(m.proche_lat), lon: Number(m.proche_lon), couverture4g: m.proche_4g || null, ...(m.proche_nom ? { nom: m.proche_nom } : {}) };
}

module.exports = { trimestres, partCalculee, contourDe, prechauffer, lambert93, niveauA, coordonnees, verifier, partCouverte, verifierCommune, SEUIL_COMMUNE, procheDepuisRequete, procheVersMeta, procheDepuisMeta, ELIGIBLES,
  RESEAUX, CARTE_SIM, reseauxA, simConseillee, couvertureDuProche, avecReseaux, communeDuPoint, raisonsAVerifier, aVerifier, CARTE_ARCEP };
