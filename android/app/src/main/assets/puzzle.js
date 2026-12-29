/*
 * Puzzle avec les photos de la famille (24/12) : la forme des pièces, leur dessin, et l'ordre où elles arrivent.
 * L'écran et les touchers sont dans jeux.js. Tanguy, 24/12 : un vrai puzzle d'adulte (24, 48 ou 100 pièces, jamais un jeu
 * d'enfant), rendu facile par l'ordre : les bords d'abord, puis l'intérieur zone par zone, quelques pièces à la fois.
 * Les pièces sont découpées dans la page, sur la photo déjà enregistrée : rien n'est téléchargé. ES5.
 */
(function (racine) {
  'use strict';

  // ---------- Découpe ----------

  // [colonnes, rangs, format le plus étroit] : plus il y a de pièces, moins une photo debout reste étroite, sinon ses
  // pièces seraient trop petites pour le doigt.
  var TAILLES = { 24: [6, 4, 0.75], 48: [8, 6, 0.85], 100: [10, 10, 1] };
  var PAR_VAGUE = 8; // pièces proposées à la fois

  function des(graine) {
    var s = graine % 2147483646 + 1;
    for (var i = 0; i < 10; i++) s = (s * 16807) % 2147483647;
    return function (n) { s = (s * 16807) % 2147483647; return s % n; };
  }

  /*
   * photo : largeur / hauteur de la photo. Une photo très allongée est un peu rognée sur ses bords, pour garder de
   * grosses pièces. La même graine redonne la même découpe et les mêmes vagues (partie reprise le lendemain).
   */
  function decouper(nb, photo, graine) {
    var t = TAILLES[nb] || TAILLES[24], f = Math.max(t[2], Math.min(1.5, photo || 4 / 3)), debout = f < 1, de = des(graine);
    var d = { cols: debout ? t[1] : t[0], rangs: debout ? t[0] : t[1], format: f, debout: [], couche: [] };
    // Sens des languettes : entre deux pièces côte à côte (debout), entre deux pièces l'une sur l'autre (couche).
    for (var i = 0; i < d.cols * d.rangs; i++) { d.debout.push(de(1000) < 500 ? 1 : -1); d.couche.push(de(1000) < 500 ? 1 : -1); }
    d.vagues = vagues(d, de);
    return d;
  }

  /*
   * L'ordre du jeu : le tour de la photo en partant du coin en haut à gauche, puis l'intérieur par blocs voisins.
   * Au plus PAR_VAGUE pièces à la fois, mélangées dans leur vague. d.bords = combien de vagues font le tour.
   */
  function vagues(d, de) {
    var C = d.cols, R = d.rangs, tour = [], out = [], c, r, i, k;
    for (c = 0; c < C; c++) tour.push(c);
    for (r = 1; r < R; r++) tour.push(r * C + C - 1);
    for (c = C - 2; c >= 0; c--) tour.push((R - 1) * C + c);
    for (r = R - 2; r > 0; r--) tour.push(r * C);
    // À 100 pièces, un peu moins à la fois au bord : le morceau en cours tient dans la vue agrandie (Tanguy, 29/12).
    var n = Math.ceil(tour.length / (C * R > 48 ? 6 : PAR_VAGUE));
    for (i = 0; i < n; i++) out.push(tour.slice(Math.round(i * tour.length / n), Math.round((i + 1) * tour.length / n)));
    d.bords = n;
    // Blocs de 4 sur 2 quand ils tombent juste, sinon de 2 sur 4 ; un sens sur deux, pour rester à côté du bloc d'avant.
    var l = (C - 2) % 4 ? 2 : 4, h = PAR_VAGUE / l;
    for (r = 1, k = 0; r < R - 1; r += h, k++) {
      var rang = [];
      for (c = 1; c < C - 1; c += l) {
        var bloc = [];
        for (var y = r; y < Math.min(r + h, R - 1); y++) for (var x = c; x < Math.min(c + l, C - 1); x++) bloc.push(y * C + x);
        rang.push(bloc);
      }
      out = out.concat(k % 2 ? rang.reverse() : rang);
    }
    for (i = 0; i < out.length; i++) for (k = out[i].length - 1; k > 0; k--) { var j = de(k + 1), t = out[i][k]; out[i][k] = out[i][j]; out[i][j] = t; }
    return out;
  }
  // La première vague où il reste une pièce à poser ; -1 = photo finie.
  function vague(d, poses) {
    for (var v = 0; v < d.vagues.length; v++) for (var i = 0; i < d.vagues[v].length; i++) if (poses.indexOf(d.vagues[v][i]) < 0) return v;
    return -1;
  }

  // Un côté de pièce, de (x, y) dans la direction (dx, dy) ; n = de combien sort la languette (négatif : elle rentre).
  function cote(x, y, dx, dy, n) {
    if (!n) return 'L' + (x + dx) + ' ' + (y + dy);
    var l = Math.sqrt(dx * dx + dy * dy), nx = dy / l * n, ny = -dx / l * n;
    function p(a, b) { return (x + dx * a + nx * b).toFixed(2) + ' ' + (y + dy * a + ny * b).toFixed(2); }
    return 'L' + p(0.36, 0) +
      'C' + p(0.43, 0) + ' ' + p(0.42, 0.2) + ' ' + p(0.39, 0.4) +
      'C' + p(0.33, 0.75) + ' ' + p(0.4, 1) + ' ' + p(0.5, 1) +
      'C' + p(0.6, 1) + ' ' + p(0.67, 0.75) + ' ' + p(0.61, 0.4) +
      'C' + p(0.58, 0.2) + ' ' + p(0.57, 0) + ' ' + p(0.64, 0) +
      'L' + p(1, 0);
  }
  // Contour de la pièce i (tracé SVG), son coin en haut à gauche en (x, y), chaque pièce mesurant l sur h.
  function contour(d, i, x, y, l, h) {
    var c = i % d.cols, r = Math.floor(i / d.cols), s = Math.min(l, h) * 0.23;
    var haut = r ? -d.couche[i - d.cols] * s : 0, bas = r < d.rangs - 1 ? d.couche[i] * s : 0;
    var gauche = c ? -d.debout[i - 1] * s : 0, droite = c < d.cols - 1 ? d.debout[i] * s : 0;
    return 'M' + x + ' ' + y + cote(x, y, l, 0, haut) + cote(x + l, y, 0, h, droite) + cote(x + l, y + h, -l, 0, bas) + cote(x, y + h, 0, -h, gauche) + 'Z';
  }

  // De la place autour de la pièce pour ses languettes.
  function marge(l, h) { return Math.ceil(Math.min(l, h) * 0.26); }

  // La partie de la photo montrée par le puzzle : le milieu, un peu plus haut pour une photo debout (les visages).
  function cadrage(img, format) {
    var w = img.naturalWidth, h = img.naturalHeight, l = Math.min(w, h * format), t = Math.min(h, w / format);
    return { x: (w - l) / 2, y: (h - t) * 0.35, l: l, h: t };
  }

  // La pièce i dessinée dans g, son coin en haut à gauche en (x, y), chaque pièce mesurant l sur h.
  function piece(g, img, d, i, x, y, l, h) {
    var m = marge(l, h), bord = new Path2D(contour(d, i, 0, 0, l, h)), q = cadrage(img, d.format);
    var c = i % d.cols, r = Math.floor(i / d.cols), ex = q.l / (d.cols * l), ey = q.h / (d.rangs * h);
    // Le morceau de photo, languettes comprises, sans sortir de la photo.
    var x0 = Math.max(0, c * l - m), y0 = Math.max(0, r * h - m);
    var x1 = Math.min(d.cols * l, (c + 1) * l + m), y1 = Math.min(d.rangs * h, (r + 1) * h + m), trait = Math.min(3, Math.min(l, h) / 22);
    g.save();
    g.translate(x, y);
    g.save();
    g.clip(bord);
    g.drawImage(img, q.x + x0 * ex, q.y + y0 * ey, (x1 - x0) * ex, (y1 - y0) * ey, x0 - c * l, y0 - r * h, x1 - x0, y1 - y0);
    // Un peu de relief : clair d'un côté, sombre de l'autre.
    g.lineWidth = trait;
    g.translate(trait / 3, trait / 3); g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(bord);
    g.translate(-trait * 2 / 3, -trait * 2 / 3); g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke(bord);
    g.restore();
    g.lineWidth = Math.min(1, trait / 2); g.strokeStyle = 'rgba(40,25,10,.55)'; g.stroke(bord);
    g.restore();
  }
  // Une pièce dans sa propre image ; k : combien de fois elle sera agrandie dans la réserve, pour rester nette.
  function peindre(canvas, img, d, i, l, h, k) {
    var m = marge(l, h), g = canvas.getContext('2d');
    k = Math.min(2, window.devicePixelRatio || 1) * Math.max(1, k);
    canvas.width = Math.ceil((l + 2 * m) * k); canvas.height = Math.ceil((h + 2 * m) * k);
    canvas.style.width = (l + 2 * m) + 'px'; canvas.style.height = (h + 2 * m) + 'px';
    g.scale(k, k);
    piece(g, img, d, i, m, m, l, h);
  }

  // Petit puzzle de quatre pièces, pour le menu des jeux.
  function dessinDuMenu() {
    var d = { cols: 2, rangs: 2, debout: [1, 0, -1, 0], couche: [-1, 1, 0, 0] }, h = '', t = ['#4f46e5', '#a5b4fc', '#c7d2fe', '#3730a3'];
    for (var i = 0; i < 4; i++) h += '<path d="' + contour(d, i, 6 + (i % 2) * 46, 6 + (i > 1 ? 46 : 0), 44, 44) + '" fill="' + t[i] + '" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>';
    return '<svg class="jx-mini-puzzle" viewBox="0 0 102 102" aria-hidden="true">' + h + '</svg>';
  }

  var api = {
    TAILLES: TAILLES, PAR_VAGUE: PAR_VAGUE, decouper: decouper, vague: vague, contour: contour, marge: marge, cadrage: cadrage,
    piece: piece, peindre: peindre, dessinDuMenu: dessinDuMenu
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapotePuzzle = api;
})(this);
