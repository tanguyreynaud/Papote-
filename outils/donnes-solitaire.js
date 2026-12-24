// Trie les donnes du solitaire de la tablette : garde les 400 plus faciles sur 3 000, toutes gagnables.
// Facile = un joueur qui prend des coups utiles au hasard, sans réfléchir ni revenir en arrière, la finit souvent.
// Lancement : node outils/donnes-solitaire.js   (la liste va dans DONNES, android/app/src/main/assets/solitaire.js)
const S = require('../android/app/src/main/assets/solitaire.js');

let graine = 7;
const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };

function auHasard(donne) {
  const s = S.copie(S.nouvelle(donne));
  for (let n = 0; n < 200; n++) {
    if (S.gagnee(s) || S.finToute(s)) return true;
    const l = S.utiles(s);
    if (!l.length) return false;
    S.avancer(s, l[Math.floor(hasard() * l.length)]);
  }
  return false;
}

const notes = [];
for (let d = 1; d <= 3000; d++) {
  if (!S.chemin(S.nouvelle(d), 1500)) continue;
  let gagnees = 0;
  for (let k = 0; k < 40; k++) if (auHasard(d)) gagnees++;
  notes.push([d, gagnees]);
}
notes.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
const gardees = notes.slice(0, 400);
console.error(`${notes.length} gagnables sur 3000 ; au hasard, ${gardees[0][1]} à ${gardees[399][1]} parties gagnées sur 40`);
console.log(gardees.map((x) => x[0]).sort((a, b) => a - b).join(', '));
