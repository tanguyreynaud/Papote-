// Atelier interactif (hors CI) : le banc reste ouvert et joue les morceaux de code déposés dans $ATELIER/N.js.
// Chaque morceau reçoit ctx (gardé d'un morceau à l'autre), g (gestes), banc, s, acteurs ; son résultat va dans N.out.
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const banc = require('../banc');
const g = require('../gestes');
const DOSSIER = process.env.ATELIER || '/tmp/cmd';
banc.brancher();
test('atelier', { timeout: 2000000000 }, async () => {
  const ctx = {};
  const { s, acteurs } = banc;
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  fs.writeFileSync(path.join(DOSSIER, 'pret'), banc.origine);
  for (let n = 1; ; n++) {
    const f = path.join(DOSSIER, `${n}.js`);
    while (!fs.existsSync(f)) {
      if (fs.existsSync(path.join(DOSSIER, 'fin'))) return;
      await new Promise((r) => setTimeout(r, 150));
    }
    await new Promise((r) => setTimeout(r, 60));
    let sortie;
    try {
      const r = await new AsyncFunction('ctx', 'g', 'banc', 's', 'acteurs', 'require', fs.readFileSync(f, 'utf8'))(ctx, g, banc, s, acteurs, require);
      sortie = 'OK ' + (typeof r === 'string' ? r : JSON.stringify(r, null, 1));
    } catch (e) { sortie = 'ERREUR ' + (e && e.stack || e); }
    fs.writeFileSync(path.join(DOSSIER, `${n}.out`), String(sortie));
  }
});
