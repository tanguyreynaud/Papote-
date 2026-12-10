// Ce qu'un vieux Chrome (≤ 104) garde de la feuille : il jette chaque déclaration qu'il ne comprend pas
// (color-mix, dvh/svh/lvh) et chaque règle dont un sélecteur utilise :has(). Renvoie { css, jetes }.
function cssAncien(texte, { hasOk = false, dvhOk = false, colorMixOk = false } = {}) {
  const jetes = { colorMix: 0, has: 0, dvh: 0 };
  let sortie = '';
  let i = 0;
  // Parcours caractère par caractère : sélecteur jusqu'à '{', bloc jusqu'à '}' correspondant (blocs imbriqués : @media).
  function bloc(s) {
    let out = ''; let k = 0;
    while (k < s.length) {
      // commentaire
      if (s.startsWith('/*', k)) { const e = s.indexOf('*/', k + 2); out += s.slice(k, e + 2); k = e + 2; continue; }
      const ouvre = s.indexOf('{', k);
      const ferme = s.indexOf('}', k);
      if (ouvre < 0 || (ferme >= 0 && ferme < ouvre)) { out += decls(s.slice(k)); break; }
      const tete = s.slice(k, ouvre);
      // trouver la fin du bloc
      let prof = 1; let j = ouvre + 1;
      while (j < s.length && prof) { if (s[j] === '{') prof++; else if (s[j] === '}') prof--; j++; }
      const corps = s.slice(ouvre + 1, j - 1);
      const sel = tete.trim();
      if (sel.startsWith('@')) {
        if (/^@starting-style/.test(sel)) { k = j; continue; }
        // @supports not (… dvh …) : vrai pour un navigateur sans dvh, le bloc s'applique tel quel.
        if (!dvhOk && /^@supports\s+not\s*\([^)]*\d+dvh/.test(sel)) { out += bloc(corps); k = j; continue; }
        out += `${tete}{${bloc(corps)}}`;
      } else if (!hasOk && /:has\(/.test(sel.replace(/:(is|where)\([^)]*:has\([^)]*\)[^)]*\)/g, ''))) {
        jetes.has++;
      } else out += `${tete}{${decls(corps)}}`;
      k = j;
    }
    return out;
  }
  function decls(c) {
    return c.split(/;(?![^(]*\))/).filter((d) => {
      if (!colorMixOk && /color-mix\(/.test(d)) { jetes.colorMix++; return false; }
      // Une propriété personnelle (--H: 100dvh) est gardée telle quelle : c'est à l'usage qu'elle ne vaut rien.
      if (!dvhOk && /\d(dvh|svh|lvh)\b/.test(d) && !/^\s*--/.test(d)) { jetes.dvh++; return false; }
      return true;
    }).join(';');
  }
  // Les commentaires d'abord, comme le navigateur (un « ; » dans un commentaire coupait une déclaration en deux).
  sortie = bloc(texte.replace(/\/\*[\s\S]*?\*\//g, ''));
  return { css: sortie, jetes };
}
module.exports = { cssAncien };
if (require.main === module) {
  const r = cssAncien(require('fs').readFileSync(process.argv[2], 'utf8'));
  console.log(r.jetes);
}
