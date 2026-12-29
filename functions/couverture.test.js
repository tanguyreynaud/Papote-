const test = require('node:test');
const assert = require('node:assert');
const c = require('./couverture');

test('Lambert-93 : mêmes coordonnées que la bibliothèque de référence (pyproj), au millimètre', () => {
  const { x, y } = c.lambert93(45.764, 4.835); // Lyon
  assert.ok(Math.abs(x - 842612.2665) < 0.01 && Math.abs(y - 6519923.1023) < 0.01);
  const p = c.lambert93(47.21, -1.55); // Nantes
  assert.ok(Math.abs(p.x - 355796.0596) < 0.01 && Math.abs(p.y - 6688775.9024) < 0.01);
});

test('couverture 4G Bouygues : niveaux relevés sur la carte de l\'ARCEP (2026_T2, Bouygues par défaut)', () => {
  assert.strictEqual(c.niveauA(45.764, 4.835), 'TBC', 'Lyon, centre');
  assert.strictEqual(c.niveauA(48.85, 2.35), 'TBC', 'Paris');
  assert.strictEqual(c.niveauA(45.4, 3.414), 'CL', 'Livradois (Puy-de-Dôme) : limitée');
  assert.strictEqual(c.niveauA(48.0501, 5.694), null, 'Haute-Marne : pas de couverture');
  assert.strictEqual(c.niveauA(46.5, -3), null, 'en mer');
});

// Points de l'Ardèche relevés sur les deux cartes (Orange / Bouygues), 2026_T2.
const ARDECHE = {
  rien: [44.85, 4.224], // ni Orange ni Bouygues, SFR limité
  bouyguesSeul: [44.85, 4.206], // Orange rien, Bouygues bon
  orangeMieux: [44.868, 4.26], // Orange très bon, Bouygues limité
  bonsTousDeux: [44.85, 4.233], // bon partout, aucun très bon
  sfrMieux: [44.85, 4.338], // Orange et Bouygues bons, SFR très bon
  sfrSeul: [44.7, 4.108], // Orange et Bouygues limités, SFR bon
  saintMartin: [44.9354, 4.3693], // bourg de Saint-Martin-de-Valamas : Orange bon, Bouygues très bon
};

test('couverture 4G Orange (cartes Sosh) et SFR (cartes RED) : niveaux relevés sur la carte de l\'ARCEP (2026_T2)', () => {
  assert.strictEqual(c.niveauA(45.764, 4.835, 'orange'), 'TBC', 'Lyon, centre');
  assert.strictEqual(c.niveauA(45.764, 4.835, 'sfr'), 'TBC', 'Lyon, centre');
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.rien), { orange: null, bouygues: null, sfr: 'CL' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.bouyguesSeul), { orange: null, bouygues: 'BC', sfr: 'CL' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.orangeMieux), { orange: 'TBC', bouygues: 'CL', sfr: 'BC' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.saintMartin), { orange: 'BC', bouygues: 'TBC', sfr: 'BC' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.sfrMieux), { orange: 'BC', bouygues: 'BC', sfr: 'TBC' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.sfrSeul), { orange: 'CL', bouygues: 'CL', sfr: 'BC' });
});

test('carte SIM conseillée : Sosh si Orange est très bon, sinon Bouygues, sinon RED s\'il l\'est, sinon le meilleur (dans cet ordre à égalité)', () => {
  assert.deepStrictEqual(c.simConseillee({ orange: 'TBC', bouygues: 'TBC' }), { reseau: 'orange', carte: 'Sosh', tresBonne: true });
  assert.deepStrictEqual(c.simConseillee({ orange: 'BC', bouygues: 'TBC' }), { reseau: 'bouygues', carte: 'Bouygues', tresBonne: true });
  assert.deepStrictEqual(c.simConseillee({ orange: 'BC', bouygues: 'BC' }), { reseau: 'orange', carte: 'Sosh', tresBonne: false });
  assert.deepStrictEqual(c.simConseillee({ orange: null, bouygues: 'BC' }), { reseau: 'bouygues', carte: 'Bouygues', tresBonne: false });
  assert.deepStrictEqual(c.simConseillee({ orange: 'CL', bouygues: null }), { reseau: 'orange', carte: 'Sosh', tresBonne: false });
  assert.deepStrictEqual(c.simConseillee({ orange: 'BC', bouygues: 'BC', sfr: 'TBC' }), { reseau: 'sfr', carte: 'RED', tresBonne: true });
  assert.deepStrictEqual(c.simConseillee({ orange: 'CL', bouygues: 'CL', sfr: 'BC' }), { reseau: 'sfr', carte: 'RED', tresBonne: false });
  assert.deepStrictEqual(c.simConseillee({ orange: 'BC', bouygues: 'TBC', sfr: 'TBC' }), { reseau: 'bouygues', carte: 'Bouygues', tresBonne: true }, 'Accons');
  assert.deepStrictEqual(c.simConseillee(null), { reseau: 'orange', carte: 'Sosh', tresBonne: false });
});

test('le proche de la commande garde le niveau des trois réseaux et la carte à mettre', () => {
  const p = { adresse: 'Saint-Martin-de-Valamas', lat: ARDECHE.saintMartin[0], lon: ARDECHE.saintMartin[1], couverture4g: 'TBC' };
  assert.deepStrictEqual(c.avecReseaux(p), { ...p, reseaux: { orange: 'BC', bouygues: 'TBC', sfr: 'BC' }, sim: { reseau: 'bouygues', carte: 'Bouygues', tresBonne: true } });
  assert.strictEqual(c.avecReseaux(null), null);
  const sans = { adresse: 'x', lat: NaN, lon: 2 };
  assert.deepStrictEqual(c.avecReseaux(sans), sans, 'sans coordonnées : tel quel');
});

test('éligible seulement en très bonne ou bonne couverture, en France métropolitaine', () => {
  assert.deepStrictEqual(c.verifier('45.764', '4.835'), { niveau: 'TBC', eligible: true, trimestre: '2026_T2' });
  assert.strictEqual(c.verifier(45.4, 3.414).eligible, false, 'limitée : la tablette reste dans la maison');
  assert.deepStrictEqual(c.verifier(...ARDECHE.rien), { niveau: 'CL', eligible: false, trimestre: '2026_T2' }, 'ni Orange ni Bouygues, SFR limité');
  assert.deepStrictEqual(c.verifier(...ARDECHE.sfrSeul), { niveau: 'BC', eligible: true, trimestre: '2026_T2' }, 'SFR seul suffit (carte RED)');
  assert.deepStrictEqual(c.verifier(...ARDECHE.bouyguesSeul), { niveau: 'BC', eligible: true, trimestre: '2026_T2' }, 'Bouygues seul suffit (carte Bouygues)');
  assert.strictEqual(c.verifier(...ARDECHE.orangeMieux).niveau, 'TBC', 'Orange seul très bon : le meilleur des deux');
  assert.deepStrictEqual(c.verifier('50.85', '4.35'), { niveau: null, eligible: false, trimestre: '2026_T2' }, 'Bruxelles : hors carte');
  assert.deepStrictEqual(c.verifier('abc', ''), { niveau: null, eligible: false, trimestre: null });
  assert.strictEqual(c.coordonnees(-21.1, 55.5), null, 'La Réunion : hors France métropolitaine');
});

// Carré de côté d (m) autour d'un point, en Lambert-93 (comme les contours de la Géoplateforme).
function carre(lat, lon, d) {
  const { x, y } = c.lambert93(lat, lon);
  return { type: 'Polygon', coordinates: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] };
}

test('commune seule : part de sa surface bien couverte', () => {
  assert.strictEqual(c.partCouverte(carre(45.764, 4.835, 1000)), 1, 'Lyon, centre');
  assert.strictEqual(c.partCouverte(carre(...ARDECHE.rien, 200)), 0, 'Ardèche, ni Orange ni Bouygues');
  assert.strictEqual(c.partCouverte(carre(...ARDECHE.bouyguesSeul, 50)), 1, 'un carreau couvert par Bouygues seul compte');
  const trouee = carre(45.764, 4.835, 1000);
  trouee.coordinates.push(carre(45.764, 4.835, 500).coordinates[0]);
  assert.strictEqual(c.partCouverte({ type: 'MultiPolygon', coordinates: [trouee.coordinates] }), 1, 'trou et multipolygone');
});

test('commune seule : acceptée à partir de 95 % bien couverts, sinon la rue est demandée', async () => {
  const contour = (g) => async (url) => {
    assert.match(url, /code_insee%3D'69999'/);
    return { ok: true, json: async () => ({ features: g ? [{ geometry: g }] : [] }) };
  };
  assert.deepStrictEqual(await c.verifierCommune('69999', { chercher: contour(carre(45.764, 4.835, 1000)) }), { part: 1, eligible: true, trimestre: '2026_T2' });
  assert.strictEqual(await c.verifierCommune('abc', { chercher: contour(null) }), null, 'code INSEE invalide');
  const p = await c.procheDepuisRequete({ padr: 'Lyon', plat: '45.76', plon: '4.83', pinsee: '69999' });
  assert.deepStrictEqual(p, { adresse: 'Lyon', lat: 45.76, lon: 4.83, niveau: 'commune:100', eligible: true }, 'résultat gardé en mémoire');
  const bof = { padr: 'Quelque part', plat: String(ARDECHE.rien[0]), plon: String(ARDECHE.rien[1]), pinsee: '07999' };
  const panne = async () => ({ ok: false, status: 500 });
  // Contours en panne au moment de payer : le point de la ville est vérifié à la place (audit du 11/11).
  const { niveau, eligible } = c.verifier(...ARDECHE.rien);
  assert.deepStrictEqual(await c.procheDepuisRequete(bof, { chercher: panne }), { adresse: 'Quelque part', lat: ARDECHE.rien[0], lon: ARDECHE.rien[1], niveau, eligible }, 'contours en panne : point de la ville');
  const lent = async (url, o) => { assert.ok(o && o.signal, 'délai maximum posé sur la demande de contour'); throw new Error('délai dépassé'); };
  assert.strictEqual((await c.procheDepuisRequete(bof, { chercher: lent })).niveau, niveau);
  const blanc = async () => ({ ok: true, json: async () => ({ features: [{ geometry: carre(...ARDECHE.rien, 200) }] }) });
  assert.strictEqual((await c.procheDepuisRequete(bof, { chercher: blanc })).eligible, false);
});

test('commune connue : part calculée d\'avance, aucun service demandé ; fichier du même trimestre que les cartes', async () => {
  const personne = async () => { throw new Error('aucune demande attendue'); };
  const v = await c.verifierCommune('69123', { chercher: personne });
  assert.ok(v.eligible && v.part >= 0.95, 'Lyon');
  assert.strictEqual((await c.verifierCommune('2A004', { chercher: personne })).eligible, false, 'Ajaccio : la rue est demandée');
  // null si communes.json.gz est absent ou d'un autre trimestre : relancer outils/couverture/communes.js.
  assert.ok(c.partCalculee('07186') > 0.9);
});

test('commune nouvelle, IGN en panne : l\'annuaire des communes donne le contour', async () => {
  const [lat, lon] = [45.764, 4.835];
  const d = 0.005;
  const contour = { type: 'Polygon', coordinates: [[[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]] };
  const vus = [];
  const chercher = async (url) => {
    vus.push(new URL(url).host);
    return url.includes('geopf') ? { ok: false, status: 503 } : { ok: true, status: 200, json: async () => ({ contour }) };
  };
  assert.deepStrictEqual(await c.verifierCommune('69998', { chercher }), { part: 1, eligible: true, trimestre: '2026_T2' });
  assert.deepStrictEqual(vus, ['data.geopf.fr', 'geo.api.gouv.fr']);
  await assert.rejects(c.verifierCommune('69997', { chercher: async () => ({ ok: false, status: 503 }) }), /503/);
});

// Badge « Couverture à vérifier » de l'admin (Tanguy, 12/11, resserré le 09/12).
const repondre = (properties) => async () => ({ ok: true, json: async () => ({ features: properties ? [{ properties }] : [] }) });
const en = (point, couverture4g) => ({ adresse: 'x', lat: point[0], lon: point[1], couverture4g });

test('raisonsAVerifier : commune seule, ou aucun réseau en très bonne couverture ; plus pour un petit village seul', () => {
  const lyon = { lat: 45.7578, lon: 4.832 };
  assert.deepStrictEqual(c.raisonsAVerifier({ ...lyon, couverture4g: 'TBC' }), []);
  assert.deepStrictEqual(c.raisonsAVerifier({ ...lyon, couverture4g: 'commune:97' }), ['commune-seule']);
  assert.deepStrictEqual(c.raisonsAVerifier(en(ARDECHE.saintMartin, 'TBC')), [], 'Bouygues très bon : carte Bouygues, rien à regarder');
  assert.deepStrictEqual(c.raisonsAVerifier(en(ARDECHE.orangeMieux, 'TBC')), [], 'Orange très bon : carte Sosh, rien à regarder');
  assert.deepStrictEqual(c.raisonsAVerifier(en(ARDECHE.sfrMieux, 'TBC')), [], 'SFR très bon : carte RED, rien à regarder');
  assert.deepStrictEqual(c.raisonsAVerifier(en(ARDECHE.bonsTousDeux, 'BC')), ['pas-tres-bonne']);
  assert.deepStrictEqual(c.raisonsAVerifier(en(ARDECHE.bouyguesSeul, 'commune:96')), ['commune-seule', 'pas-tres-bonne']);
  assert.deepStrictEqual(c.raisonsAVerifier(null), []);
  assert.deepStrictEqual(c.raisonsAVerifier({ lat: NaN, lon: 2 }), []);
});

test('communeDuPoint : lit la population de l\'IGN ; la requête demande le point en latitude puis longitude', async () => {
  let url = '';
  const commune = await c.communeDuPoint(44.93, 4.39, { chercher: async (u) => { url = u; return repondre({ code_insee: '07108', nom_officiel: 'Jaunac', population: 125 })(); } });
  assert.deepStrictEqual(commune, { insee: '07108', nom: 'Jaunac', population: 125 });
  assert.match(decodeURIComponent(url), /INTERSECTS\(geometrie,POINT\(44\.93 4\.39\)\)/);
  assert.strictEqual(await c.communeDuPoint(44.93, 4.39, { chercher: repondre(null) }), null);
  await assert.rejects(c.communeDuPoint(44.93, 4.39, { chercher: async () => ({ ok: false, status: 503 }) }));
});

test('aVerifier : fiche pour l\'admin, rien si tout va bien, sans le nom de la commune si l\'IGN ne répond pas', async () => {
  const lyon = { adresse: 'Lyon', lat: 45.7578, lon: 4.832, couverture4g: 'TBC' };
  let demande = false;
  assert.strictEqual(await c.aVerifier(lyon, { chercher: async () => { demande = true; return repondre({ nom_officiel: 'Lyon' })(); } }), null);
  assert.strictEqual(demande, false, 'rien à vérifier : l\'IGN n\'est même pas appelé');
  assert.deepStrictEqual(await c.aVerifier({ ...lyon, couverture4g: 'commune:96' }, { chercher: repondre({ nom_officiel: 'Lyon', population: 519127 }) }),
    { raisons: ['commune-seule'], commune: 'Lyon', population: 519127, carte: 'https://monreseaumobile.arcep.fr/' });
  const panne = await c.aVerifier(en(ARDECHE.bonsTousDeux, 'BC'), { chercher: async () => { throw new Error('délai'); } });
  assert.deepStrictEqual(panne, { raisons: ['pas-tres-bonne'], commune: null, population: null, carte: 'https://monreseaumobile.arcep.fr/' });
  assert.strictEqual(await c.aVerifier(null), null);
  assert.strictEqual(await c.aVerifier({ adresse: 'x', lat: NaN, lon: 2 }), null);
});
