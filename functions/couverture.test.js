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

// Points de l'Ardèche relevés sur les deux cartes (Bouygues / Free), 2026_T2.
const ARDECHE = {
  rien: [44.85, 4.224], // ni Bouygues ni Free
  limites: [44.868, 4.26], // Bouygues et Free limités (Orange y est très bon : ne compte plus)
  bons: [44.85, 4.206], // bons tous les deux
  freeMieux: [44.85, 4.233], // Bouygues bon, Free très bon
  freeSeul: [44.665, 4.474], // Bouygues limité, Free bon
  saintMartin: [44.9354, 4.3693], // bourg de Saint-Martin-de-Valamas : très bons
};

test('couverture 4G Bouygues et Free, seuls réseaux lus (Tanguy, 29/12) : niveaux relevés sur la carte de l\'ARCEP (2026_T2)', () => {
  assert.deepStrictEqual(c.RESEAUX, ['bouygues', 'free']);
  assert.strictEqual(c.niveauA(45.764, 4.835, 'free'), 'TBC', 'Lyon, centre');
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.rien), { bouygues: null, free: null });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.limites), { bouygues: 'CL', free: 'CL' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.bons), { bouygues: 'BC', free: 'BC' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.freeMieux), { bouygues: 'BC', free: 'TBC' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.freeSeul), { bouygues: 'CL', free: 'BC' });
  assert.deepStrictEqual(c.reseauxA(...ARDECHE.saintMartin), { bouygues: 'TBC', free: 'TBC' });
});

test('carte SIM à mettre : Bouygues dès qu\'il est bon, sinon Free, sinon aucune', () => {
  const B = { reseau: 'bouygues', carte: 'Bouygues' };
  const F = { reseau: 'free', carte: 'Free' };
  assert.deepStrictEqual(c.simConseillee({ bouygues: 'TBC', free: 'TBC' }), B);
  assert.deepStrictEqual(c.simConseillee({ bouygues: 'BC', free: 'TBC' }), B, 'Bouygues bon suffit');
  assert.deepStrictEqual(c.simConseillee({ bouygues: 'CL', free: 'BC' }), F);
  assert.deepStrictEqual(c.simConseillee({ bouygues: null, free: 'TBC' }), F);
  assert.strictEqual(c.simConseillee({ bouygues: 'CL', free: 'CL' }), null);
  assert.strictEqual(c.simConseillee(null), null);
});

test('le proche de la commande garde la carte SIM à mettre ; ville seule : le réseau qui couvre la commune', () => {
  const B = { reseau: 'bouygues', carte: 'Bouygues' };
  const F = { reseau: 'free', carte: 'Free' };
  const en = ([lat, lon], x = {}) => ({ adresse: 'x', lat, lon, couverture4g: 'TBC', ...x });
  const p = en(ARDECHE.saintMartin);
  assert.deepStrictEqual(c.avecReseaux(p), { ...p, reseaux: { bouygues: 'TBC', free: 'TBC' }, sim: B });
  assert.deepStrictEqual(c.avecReseaux(en(ARDECHE.freeSeul)).sim, F);
  assert.strictEqual(c.avecReseaux(en(ARDECHE.rien)).sim, null, 'rien : « réseau à vérifier » dans l\'admin');
  // Centre du bourg sans 4G, commune bien couverte par Free : la carte Free, même si le point ne dit rien.
  const ville = c.avecReseaux(en(ARDECHE.rien, { couverture4g: 'commune:97', reseau: 'free' }));
  assert.deepStrictEqual(ville.sim, F);
  assert.strictEqual('reseau' in ville, false);
  // L'aller-retour par Stripe garde ce réseau.
  const meta = c.procheVersMeta({ adresse: 'Accons', lat: 44.85, lon: 4.224, niveau: 'commune:97', reseau: 'free' });
  assert.deepStrictEqual(c.avecReseaux(c.procheDepuisMeta(meta)).sim, F);
  assert.strictEqual(c.avecReseaux(null), null);
  const sans = { adresse: 'x', lat: NaN, lon: 2 };
  assert.deepStrictEqual(c.avecReseaux(sans), sans, 'sans coordonnées : tel quel');
});

test('éligible seulement en très bonne ou bonne couverture, en France métropolitaine', () => {
  assert.deepStrictEqual(c.verifier('45.764', '4.835'), { niveau: 'TBC', eligible: true, trimestre: '2026_T2' });
  assert.strictEqual(c.verifier(45.4, 3.414).eligible, false, 'limitée : la tablette reste dans la maison');
  assert.deepStrictEqual(c.verifier(...ARDECHE.rien), { niveau: null, eligible: false, trimestre: '2026_T2' }, 'ni Bouygues ni Free');
  assert.deepStrictEqual(c.verifier(...ARDECHE.freeSeul), { niveau: 'BC', eligible: true, trimestre: '2026_T2' }, 'Free seul suffit');
  assert.strictEqual(c.verifier(...ARDECHE.limites).eligible, false, 'Orange seul ne suffit plus');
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
  assert.strictEqual(c.partCouverte(carre(45.764, 4.835, 1000)).part, 1, 'Lyon, centre');
  assert.strictEqual(c.partCouverte(carre(...ARDECHE.rien, 200)).part, 0, 'Ardèche, ni Bouygues ni Free');
  assert.deepStrictEqual(c.partCouverte(carre(...ARDECHE.bons, 50)), { part: 1, reseau: 'bouygues' }, 'Bouygues d\'abord');
  assert.deepStrictEqual(c.partCouverte(carre(...ARDECHE.freeSeul, 50)), { part: 1, reseau: 'free' }, 'sinon Free');
  const trouee = carre(45.764, 4.835, 1000);
  trouee.coordinates.push(carre(45.764, 4.835, 500).coordinates[0]);
  assert.strictEqual(c.partCouverte({ type: 'MultiPolygon', coordinates: [trouee.coordinates] }).part, 1, 'trou et multipolygone');
});

test('commune seule : acceptée à partir de 95 % bien couverts, sinon la rue est demandée', async () => {
  const contour = (g) => async (url) => {
    assert.match(url, /code_insee%3D'69999'/);
    return { ok: true, json: async () => ({ features: g ? [{ geometry: g }] : [] }) };
  };
  assert.deepStrictEqual(await c.verifierCommune('69999', { chercher: contour(carre(45.764, 4.835, 1000)) }), { part: 1, reseau: 'bouygues', eligible: true, trimestre: '2026_T2' });
  assert.strictEqual(await c.verifierCommune('abc', { chercher: contour(null) }), null, 'code INSEE invalide');
  const p = await c.procheDepuisRequete({ padr: 'Lyon', plat: '45.76', plon: '4.83', pinsee: '69999' });
  assert.deepStrictEqual(p, { adresse: 'Lyon', lat: 45.76, lon: 4.83, niveau: 'commune:100', reseau: 'bouygues', eligible: true }, 'résultat gardé en mémoire');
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

test('offre sur la box : le nom du proche voyage seul, sans ville ni réseau (30/12)', () => {
  const p = c.procheDepuisMeta(c.procheVersMeta({ nom: 'Mamie Emma' }));
  assert.deepStrictEqual(c.avecReseaux(p), { nom: 'Mamie Emma' });
  assert.strictEqual(c.procheDepuisMeta(c.procheVersMeta({})), null);
});

test('commune connue : part calculée d\'avance, aucun service demandé ; fichier du même trimestre que les cartes', async () => {
  const personne = async () => { throw new Error('aucune demande attendue'); };
  const v = await c.verifierCommune('69123', { chercher: personne });
  assert.ok(v.eligible && v.part >= 0.95, 'Lyon');
  assert.strictEqual((await c.verifierCommune('2A004', { chercher: personne })).eligible, false, 'Ajaccio : la rue est demandée');
  // null si communes.json.gz est absent ou d'un autre trimestre : relancer outils/couverture/communes.js.
  assert.ok(c.partCalculee('07186').part > 0.9);
  assert.strictEqual(c.coder({ part: 0.97, reseau: 'free' }), 'f97');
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
  assert.deepStrictEqual(await c.verifierCommune('69998', { chercher }), { part: 1, reseau: 'bouygues', eligible: true, trimestre: '2026_T2' });
  assert.deepStrictEqual(vus, ['data.geopf.fr', 'geo.api.gouv.fr']);
  await assert.rejects(c.verifierCommune('69997', { chercher: async () => ({ ok: false, status: 503 }) }), /503/);
});

test('les fonctions qui lisent les cartes 4G ont 512 Mo : à 256, Google les relançait (alerte du 01/01/2027)', () => {
  process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-papote';
  const f = require('./index');
  for (const nom of ['couverture', 'commander', 'stripeWebhook']) assert.strictEqual(f[nom].__endpoint.availableMemoryMb, 512, nom);
});
