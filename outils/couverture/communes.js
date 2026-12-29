// Part de chaque commune bien couverte en 4G, calculée d'avance (functions/couverture/communes.json.gz). Sans ce fichier,
// chaque vérification « ville seule » demandait le contour de la commune à l'IGN : une attente de plus, et plus aucune
// commande possible quand ce service était en panne (Tanguy, 29/12).
// À relancer après construire.py (chaque trimestre), les deux cartes refaites :
//   node outils/couverture/communes.js
// Un fichier d'un autre trimestre que les cartes n'est pas lu : couverture.js redemande alors le contour à l'IGN.
// Environ 260 Mo téléchargés, une minute.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const couverture = require('../../functions/couverture');

const PAR_PAGE = 1000;
const adresse = (debut) => 'https://data.geopf.fr/wfs/ows?service=WFS&version=2.0.0&request=GetFeature'
  + '&typeNames=ADMINEXPRESS-COG-CARTO.LATEST:commune&outputFormat=application/json&srsName=EPSG:2154'
  + `&sortBy=code_insee&count=${PAR_PAGE}&startIndex=${debut}`;

async function page(debut, essais = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(adresse(debut), { signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= essais) throw new Error(`Communes à partir de ${debut} : ${e.message}`);
    }
  }
}

(async () => {
  const parts = {};
  const { totalFeatures: total } = await page(0).then((p) => { ranger(p); return p; });
  function ranger(p) {
    for (const f of p.features) {
      const insee = f.properties.code_insee;
      if (/^97/.test(insee) || !f.geometry) continue; // outre-mer : hors des cartes
      parts[insee] = couverture.coder(couverture.partCouverte(f.geometry));
    }
  }
  const debuts = [];
  for (let d = PAR_PAGE; d < total; d += PAR_PAGE) debuts.push(d);
  await Promise.all([1, 2, 3, 4].map(async () => { while (debuts.length) ranger(await page(debuts.shift())); }));
  const n = Object.keys(parts).length;
  if (n < 34_000) throw new Error(`Seulement ${n} communes : fichier non écrit`);
  const sortie = path.join(__dirname, '..', '..', 'functions', 'couverture', 'communes.json.gz');
  const trie = Object.fromEntries(Object.keys(parts).sort().map((k) => [k, parts[k]]));
  fs.writeFileSync(sortie, zlib.gzipSync(JSON.stringify({ trimestres: couverture.trimestres(), parts: trie }), { level: 9 }));
  console.log(`${n} communes, ${Object.values(parts).filter((p) => Number(String(p).replace('f', '')) >= 95).length} acceptées sur la ville seule, ${fs.statSync(sortie).size} octets`);
})().catch((e) => { console.error(e.message); process.exit(1); });
