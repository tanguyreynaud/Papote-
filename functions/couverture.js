// Couverture 4G chez la personne équipée (Tanguy, 2026-10-29) : la commande n'est possible que si la carte SIM
// fournie capte bien à son adresse. C'est Papote qui vérifie, pas la famille.
//
// Deux réseaux (Tanguy, 29/12) : Bouygues d'abord, Free sinon. Orange et SFR ne sont plus proposés (plus de carte Orange
// pour les clients). La commande est possible si l'un des deux capte bien, et elle garde la carte SIM à mettre.
// La vérification se fait une seule fois, à la commande ; l'admin montre seulement le réseau.
//
// Source : cartes de couverture théorique 4G Bouygues et Free de l'ARCEP (« Mon réseau mobile », licence ouverte),
// réduites en carreaux de 100 m par outils/couverture/construire.py (couverture/<bouygues|free>-4g.*), mises à jour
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
// Réseaux lus, dans l'ordre où ils sont conseillés, et la carte SIM de chacun.
const RESEAUX = ['bouygues', 'free'];
const CARTE_SIM = { bouygues: 'Bouygues', free: 'Free' };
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

// { bouygues, free } : le niveau de chaque réseau à ce point.
function reseauxA(lat, lon) {
  return Object.fromEntries(RESEAUX.map((r) => [r, niveauA(lat, lon, r)]));
}

// Carte SIM à mettre dans la tablette : Bouygues dès qu'il est bon ou très bon, sinon Free. { reseau, carte }, ou null si
// aucun des deux ne capte bien.
const carteDe = (reseau) => (reseau ? { reseau, carte: CARTE_SIM[reseau] } : null);
function simConseillee(reseaux) {
  return carteDe(RESEAUX.find((r) => ELIGIBLES.includes((reseaux || {})[r])));
}

// Coordonnées reçues du site (texte) : nombres dans la France métropolitaine, sinon null.
function coordonnees(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || la < 41 || la > 51.5 || lo < -5.5 || lo > 10) return null;
  return { lat: la, lon: lo };
}

// { niveau, eligible, trimestre } pour l'adresse choisie sur la page de commande : niveau = le meilleur des deux
// réseaux (Papote met la carte du réseau qui capte).
function verifier(lat, lon) {
  const c = coordonnees(lat, lon);
  const niveau = c ? meilleur(Object.values(reseauxA(c.lat, c.lon))) : null;
  return { niveau, eligible: ELIGIBLES.includes(niveau), trimestre: c ? charger().meta.trimestre : null };
}

// Commune seule, quand l'acheteur ne connaît pas l'adresse exacte (Tanguy, 2026-10-29) : acceptée si un même réseau
// a une 4G bonne ou très bonne sur au moins 95 % de sa surface (29/12 : un seul réseau, puisqu'une seule carte part dans
// la tablette). En dessous, la page demande la rue.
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

// Part des carreaux de 100 m de la commune (géométrie GeoJSON en Lambert-93) dont la 4G est bonne ou très bonne :
// { part, reseau } de Bouygues s'il atteint le seuil, sinon du réseau qui en couvre le plus.
function partCouverte(geometrie) {
  const { meta } = charger();
  const polygones = geometrie.type === 'Polygon' ? [geometrie.coordinates] : geometrie.coordinates;
  let total = 0;
  const bons = RESEAUX.map(() => 0);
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
        RESEAUX.forEach((r, k) => { if (ELIGIBLES.includes(niveauDuCarreau(r, lig * meta.largeur + col))) bons[k]++; });
      }
    }
  }
  const parts = bons.map((b) => (total ? Math.floor((b / total) * 100) / 100 : 0));
  const k = parts[0] >= SEUIL_COMMUNE ? 0 : parts.indexOf(Math.max(...parts));
  return { part: parts[k], reseau: RESEAUX[k] };
}

// Trimestre des cartes : la part des communes calculée d'avance (outils/couverture/communes.js) ne vaut que pour elles.
const trimestres = () => Object.fromEntries(RESEAUX.map((r) => [r, charger(r).meta.trimestre]));
// Dans communes.json.gz : 97 = Bouygues, 'f97' = Free (outils/couverture/communes.js).
const coder = ({ part, reseau }) => (reseau === 'free' ? `f${Math.round(part * 100)}` : Math.round(part * 100));
const decoder = (v) => ({ part: Number(String(v).replace('f', '')) / 100, reseau: String(v)[0] === 'f' ? 'free' : 'bouygues' });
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
  return calculees && Object.hasOwn(calculees, insee) ? decoder(calculees[insee]) : null;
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

// { part, reseau, eligible, trimestre } pour une commune (code INSEE), ou null si la commune est introuvable. La part est
// calculée d'avance ; le contour n'est demandé que pour une commune qui n'est pas dans le fichier (nouvelle commune).
const communes = new Map();
const DELAI_CONTOUR_MS = 5000;
async function verifierCommune(insee, { chercher = fetch } = {}) {
  if (typeof insee !== 'string' || !/^(\d{5}|2[AB]\d{3})$/.test(insee)) return null;
  if (!communes.has(insee)) {
    // Délai maximum pour chaque service (audit du 11/11) : sans lui, le client restait devant « Un instant… ».
    const connue = partCalculee(insee);
    const g = connue == null ? await contourDe(insee, chercher) : null;
    communes.set(insee, connue ?? (g ? partCouverte(g) : null));
  }
  const c = communes.get(insee);
  if (c == null) return null;
  return { ...c, eligible: c.part >= SEUIL_COMMUNE, trimestre: charger().meta.trimestre };
}

// Adresse de la personne équipée choisie sur la page de commande (paramètres padr, plat, plon de commander, et
// pinsee pour une commune seule), vérifiée ici à nouveau : { adresse, lat, lon, niveau, eligible }, ou null. Pour une
// commune seule, reseau : celui qui la couvre.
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
    if (!panne) return v && { adresse, lat: c.lat, lon: c.lon, niveau: `commune:${Math.round(v.part * 100)}`, reseau: v.reseau, eligible: v.eligible };
  }
  const { niveau, eligible } = verifier(c.lat, c.lon);
  return { adresse, lat: c.lat, lon: c.lon, niveau, eligible };
}

// Le proche d'une commande, avec le niveau de chaque réseau à son adresse et la carte SIM à mettre (admin et e-mail
// « Nouvelle commande »). sim null : aucun des deux ne capte bien à ce point, l'admin écrit « réseau à vérifier ».
// Grilles illisibles : le proche tel quel, la commande passe quand même.
function avecReseaux(proche) {
  if (!proche || !coordonnees(proche.lat, proche.lon)) return proche;
  const { reseau, ...p } = proche;
  try {
    const reseaux = reseauxA(p.lat, p.lon);
    return { ...p, reseaux, sim: CARTE_SIM[reseau] ? carteDe(reseau) : simConseillee(reseaux) };
  } catch (e) {
    return CARTE_SIM[reseau] ? { ...p, sim: carteDe(reseau) } : p;
  }
}

// L'adresse voyage dans les métadonnées Stripe (clés « proche_* »), comme le point relais.
// Sur la box, il n'y a que le nom.
function procheVersMeta(p) {
  if (!p.adresse) return p.nom ? { proche_nom: p.nom } : {};
  return { proche_adresse: p.adresse, proche_lat: String(p.lat), proche_lon: String(p.lon), proche_4g: p.niveau || '', ...(p.reseau ? { proche_reseau: p.reseau } : {}), ...(p.nom ? { proche_nom: p.nom } : {}) };
}
function procheDepuisMeta(m) {
  if (!m || !m.proche_adresse) return m && m.proche_nom ? { nom: m.proche_nom } : null;
  return { adresse: m.proche_adresse, lat: Number(m.proche_lat), lon: Number(m.proche_lon), couverture4g: m.proche_4g || null, ...(m.proche_reseau ? { reseau: m.proche_reseau } : {}), ...(m.proche_nom ? { nom: m.proche_nom } : {}) };
}

module.exports = { trimestres, partCalculee, coder, contourDe, prechauffer, lambert93, niveauA, coordonnees, verifier, partCouverte, verifierCommune, SEUIL_COMMUNE, procheDepuisRequete, procheVersMeta, procheDepuisMeta, ELIGIBLES,
  RESEAUX, CARTE_SIM, reseauxA, simConseillee, avecReseaux };
