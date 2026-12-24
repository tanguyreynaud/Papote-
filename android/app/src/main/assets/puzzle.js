/*
 * Puzzle avec les photos de la famille (24/12) : la forme des pièces, leur dessin, et six dessins à nous pour une
 * tablette qui n'a pas encore assez de photos. L'écran et les touchers sont dans jeux.js.
 * Les pièces sont découpées dans la page, sur la photo déjà enregistrée : rien n'est téléchargé. ES5.
 */
(function (racine) {
  'use strict';

  // ---------- Découpe ----------

  // Tailles proposées : des pièces presque carrées, en largeur ou en hauteur selon la photo.
  var TAILLES = { 6: [3, 2], 12: [4, 3], 20: [5, 4] };

  /*
   * photo : largeur / hauteur de la photo. Une photo très allongée est un peu rognée sur ses bords, pour garder de
   * grosses pièces. La même graine redonne la même découpe (partie reprise).
   */
  function decouper(nb, photo, graine) {
    var t = TAILLES[nb] || TAILLES[12], debout = photo < 1;
    var d = { cols: debout ? t[1] : t[0], rangs: debout ? t[0] : t[1], format: Math.max(0.75, Math.min(4 / 3, photo || 4 / 3)), debout: [], couche: [] };
    var s = graine % 2147483646 + 1, i;
    function sens() { s = (s * 16807) % 2147483647; return s % 1000 < 500 ? 1 : -1; }
    for (i = 0; i < 10; i++) sens();
    // Sens des languettes : entre deux pièces côte à côte (debout), entre deux pièces l'une sur l'autre (couche).
    for (i = 0; i < d.cols * d.rangs; i++) { d.debout.push(sens()); d.couche.push(sens()); }
    return d;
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

  // La pièce i dessinée dans son image (canvas) ; l, h : taille de la pièce posée, en px.
  function peindre(canvas, img, d, i, l, h) {
    var m = marge(l, h), k = Math.min(2, window.devicePixelRatio || 1), g = canvas.getContext('2d');
    canvas.width = Math.ceil((l + 2 * m) * k); canvas.height = Math.ceil((h + 2 * m) * k);
    canvas.style.width = (l + 2 * m) + 'px'; canvas.style.height = (h + 2 * m) + 'px';
    g.scale(k, k);
    var bord = new Path2D(contour(d, i, m, m, l, h)), q = cadrage(img, d.format);
    var c = i % d.cols, r = Math.floor(i / d.cols), ex = q.l / (d.cols * l), ey = q.h / (d.rangs * h);
    // Le morceau de photo, languettes comprises, sans sortir de la photo.
    var x0 = Math.max(0, c * l - m), y0 = Math.max(0, r * h - m);
    var x1 = Math.min(d.cols * l, (c + 1) * l + m), y1 = Math.min(d.rangs * h, (r + 1) * h + m);
    g.save();
    g.clip(bord);
    g.drawImage(img, q.x + x0 * ex, q.y + y0 * ey, (x1 - x0) * ex, (y1 - y0) * ey, m + x0 - c * l, m + y0 - r * h, x1 - x0, y1 - y0);
    // Un peu de relief : clair d'un côté, sombre de l'autre.
    g.lineWidth = 3;
    g.translate(1, 1); g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(bord);
    g.translate(-2, -2); g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke(bord);
    g.restore();
    g.lineWidth = 1; g.strokeStyle = 'rgba(40,25,10,.55)'; g.stroke(bord);
  }

  // Petit puzzle de quatre pièces, pour le menu des jeux.
  function dessinDuMenu() {
    var d = { cols: 2, rangs: 2, debout: [1, 0, -1, 0], couche: [-1, 1, 0, 0] }, h = '', t = ['#4f46e5', '#fbbf24', '#db2777', '#15803d'];
    for (var i = 0; i < 4; i++) h += '<path d="' + contour(d, i, 6 + (i % 2) * 46, 6 + (i > 1 ? 46 : 0), 44, 44) + '" fill="' + t[i] + '" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>';
    return '<svg class="jx-mini-puzzle" viewBox="0 0 102 102" aria-hidden="true">' + h + '</svg>';
  }

  // ---------- Dessins à nous ----------

  function scene(ciel, reste) {
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 120 90"><defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + ciel[0] + '"/><stop offset="1" stop-color="' + ciel[1] + '"/></linearGradient></defs><rect width="120" height="90" fill="url(#c)"/>' + reste + '</svg>');
  }
  function plusieurs(l, f) { var h = ''; for (var i = 0; i < l.length; i++) h += f(l[i], i); return h; }
  function fleur(p, i) {
    var t = ['#e11d48', '#f59e0b', '#db2777', '#7c3aed', '#fff'][i % 5], k = p[2] || 1, h = '<path d="M' + p[0] + ' ' + p[1] + 'v' + 16 * k + '" stroke="#166534" stroke-width="' + 1.1 * k + '"/>';
    for (var a = 0; a < 6; a++) h += '<circle cx="' + (p[0] + Math.cos(a * 1.047) * 2.9 * k).toFixed(1) + '" cy="' + (p[1] + Math.sin(a * 1.047) * 2.9 * k).toFixed(1) + '" r="' + 2.2 * k + '" fill="' + t + '"/>';
    return h + '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + 1.8 * k + '" fill="' + (i % 5 === 1 ? '#7c2d12' : '#fde047') + '"/>';
  }
  function sapin(p) { return '<path d="M' + p[0] + ' ' + p[1] + 'l-6 12h3l-5 9h16l-5-9h3z" fill="' + (p[2] || '#14532d') + '"/><path d="M' + (p[0] - 1) + ' ' + (p[1] + 21) + 'h2v4h-2z" fill="#78350f"/>'; }
  function nuage(p) { return '<path d="M' + p[0] + ' ' + p[1] + 'h17a5 5 0 0 0 0-9 7 7 0 0 0-13-1.500a5.300 5.300 0 0 0-4 10.500z" fill="#fff" opacity=".92"/>'; }

  var DESSINS = [
    // La maison et son jardin
    function () { return scene(['#7dd3fc', '#e0f2fe'], '<circle cx="101" cy="16" r="8" fill="#fbbf24"/>' + nuage([14, 21]) + nuage([64, 16]) + '<path d="M0 58Q30 44 62 55T120 50V90H0z" fill="#86c36a"/><path d="M0 70Q40 60 120 68V90H0z" fill="#5da24a"/><path d="M36 38h42v30H36z" fill="#fef3c7"/><path d="M30 40l27-20 27 20z" fill="#b4432f"/><path d="M68 22h6v12h-6z" fill="#8f3324"/><path d="M52 50h10v18H52z" fill="#3730a3"/><path d="M40 45h8v8h-8zM66 45h8v8h-8z" fill="#7dd3fc" stroke="#fff" stroke-width="1.4"/><path d="M52 68h10l8 22H44z" fill="#e7d3ad"/><path d="M98 48h4v20h-4z" fill="#78350f"/><circle cx="100" cy="42" r="12" fill="#2f7a3f"/><circle cx="96" cy="39" r="2" fill="#dc2626"/><circle cx="105" cy="44" r="2" fill="#dc2626"/><circle cx="100" cy="48" r="2" fill="#dc2626"/>' + plusieurs([[8, 66, 1], [19, 70, 1.1], [31, 72, 1], [80, 72, 1.1], [92, 74, 1], [111, 71, 1.1]], fleur)); },
    // Le phare
    function () { return scene(['#38bdf8', '#fde68a'], '<circle cx="24" cy="44" r="9" fill="#fb923c"/>' + nuage([42, 19]) + '<path d="M0 50h120v40H0z" fill="#0e7490"/><path d="M0 60q7.500-4 15 0t15 0 15 0 15 0 15 0 15 0 15 0 15 0V90H0z" fill="#0891b2"/><path d="M0 73q7.500-4 15 0t15 0 15 0 15 0 15 0 15 0 15 0 15 0V90H0z" fill="#22b8cf"/><path d="M70 62q14-12 30-8t20 6v30H66z" fill="#6b5b4d"/><path d="M85 20h12l4 40H81z" fill="#fff"/><path d="M84.200 28h13.600l1 9H83.200zM82.200 47h17.600l1 9H81.300z" fill="#dc2626"/><path d="M85 12h12v8H85z" fill="#fde047"/><path d="M83 12l8-7 8 7z" fill="#7f1d1d"/><path d="M20 66h28l-5 8H26z" fill="#7c2d12"/><path d="M33 40v25H19z" fill="#fff"/><path d="M35 44v21h11z" fill="#fecaca"/><path d="M34 38v28" stroke="#451a03" stroke-width="1"/><path d="M52 30q3-3 5 0q3-3 5 0M66 38q2.500-2.500 4 0q2.500-2.500 4 0" fill="none" stroke="#1e293b" stroke-width="1"/>'); },
    // La montagne et le lac
    function () { return scene(['#93c5fd', '#fce7f3'], nuage([78, 20]) + nuage([10, 17]) + '<path d="M-6 62L30 16l22 28 16-18 40 36z" fill="#64748b"/><path d="M30 16l-11 14 6-1 4 5 5-5 7 2zM68 26l-8 9 5 0 4 4 4-4 6 0z" fill="#fff"/><path d="M0 56q30-10 60 0t60-4v40H0z" fill="#4d7c4a"/><path d="M10 90q-4-24 50-24t54 24z" fill="#38bdf8"/><path d="M30 76h22M58 72h26M48 83h36" stroke="#e0f2fe" stroke-width="1.3" stroke-linecap="round"/>' + plusieurs([[10, 46], [24, 40, '#166534'], [95, 40], [110, 46, '#166534'], [82, 44, '#1b6b3a']], sapin) + '<path d="M50 52h16v11H50z" fill="#92400e"/><path d="M46 53l12-9 12 9z" fill="#451a03"/><path d="M55.500 56h5v7h-5z" fill="#fde68a"/>'); },
    // Le bouquet
    function () { return scene(['#fdf2f8', '#fbcfe8'], '<path d="M0 68h120v22H0z" fill="#b98556"/><path d="M0 68h120v3H0z" fill="#9a6a40"/><path d="M44 48h32l-5 32H49z" fill="#4f46e5"/><path d="M45.300 56h29.400l-1 6H46.300z" fill="#a5b4fc"/><path d="M60 50Q42 40 36 24M60 50Q78 40 84 24M60 50V18M60 50Q50 36 47 20M60 50Q70 36 73 20" fill="none" stroke="#166534" stroke-width="1.6"/><path d="M50 40q-9 0-11-7q9 0 11 7zM70 40q9 0 11-7q-9 0-11 7z" fill="#22c55e"/>' + plusieurs([[34, 22, 2], [86, 22, 2], [60, 15, 2.3], [46, 32, 1.9], [74, 32, 1.9]], function (p, i) { return fleur(p, i).replace(/<path[^>]*>/, ''); }) + '<circle cx="24" cy="76" r="6.500" fill="#dc2626"/><path d="M24 70q1-4 4-4" stroke="#451a03" stroke-width="1.200" fill="none"/><circle cx="97" cy="77" r="6" fill="#f59e0b"/>'); },
    // La montgolfière
    function () { return scene(['#38bdf8', '#dbeafe'], nuage([8, 26]) + nuage([90, 18]) + nuage([88, 50]) + '<path d="M0 72q20-14 45-4t75-6v28H0z" fill="#84b84c"/><path d="M0 80q40-10 120-2v12H0z" fill="#d9b44a"/><path d="M60 6C40 6 33 22 36 33c2 9 13 17 17 23h14c4-6 15-14 17-23C87 22 80 6 60 6z" fill="#e11d48"/><path d="M60 6c-9 0-13 14-12 26 1 10 4 18 7 24h10c3-6 6-14 7-24C73 20 69 6 60 6z" fill="#fbbf24"/><path d="M60 6c-4 0-5 14-5 26s2 18 3 24h4c1-6 3-12 3-24S64 6 60 6z" fill="#4f46e5"/><path d="M53 56l2 9M67 56l-2 9" stroke="#451a03" stroke-width=".9"/><path d="M53 65h14l-1.500 9h-11z" fill="#92400e"/><path d="M53 65h14v2.500H53z" fill="#b45309"/><path d="M16 38q3-3 5 0q3-3 5 0" fill="none" stroke="#1e293b" stroke-width="1"/>' + plusieurs([[14, 58], [104, 54, '#166534']], sapin)); },
    // Le chat à la fenêtre
    function () { return scene(['#fde68a', '#fcd9a0'], '<path d="M22 8h76v60H22z" fill="#7dd3fc"/>' + '<circle cx="84" cy="21" r="6.500" fill="#fbbf24"/>' + nuage([28, 28]) + '<path d="M22 54q38-14 76-2v16H22z" fill="#5da24a"/><path d="M58.500 8h3v60h-3zM22 36h76v2.500H22z" fill="#fff"/><path d="M22 8h76v60H22z" fill="none" stroke="#fff" stroke-width="4"/><path d="M4 4h24q0 34-14 64H4zM116 4H92q0 34 14 64h10z" fill="#db2777"/><path d="M2 2h116v4H2z" fill="#78350f"/><path d="M12 68h96v7H12z" fill="#b45309"/><path d="M0 75h120v15H0z" fill="#e2a65c"/><path d="M46 68q-3-22 10-26h10q12 4 9 26z" fill="#57534e"/><path d="M75 62q12 2 10-12" fill="none" stroke="#57534e" stroke-width="4" stroke-linecap="round"/><path d="M48 24l5 5h14l5-5v14a12 10 0 0 1-24 0z" fill="#57534e"/><circle cx="55" cy="36" r="2.200" fill="#bef264"/><circle cx="65" cy="36" r="2.200" fill="#bef264"/><circle cx="55" cy="36" r="1" fill="#1c1917"/><circle cx="65" cy="36" r="1" fill="#1c1917"/><path d="M58.500 40h3l-1.500 2z" fill="#fda4af"/><path d="M56 56q4 5 8 0v12h-8z" fill="#e7e5e4"/><path d="M90 58h10l-1.500 10h-7z" fill="#c2410c"/>' + fleur([95, 47, 1], 0)); }
  ];
  var faits = [];
  function dessins() {
    if (!faits.length) for (var i = 0; i < DESSINS.length; i++) faits.push(DESSINS[i]());
    return faits.slice();
  }

  var api = { TAILLES: TAILLES, decouper: decouper, contour: contour, marge: marge, cadrage: cadrage, peindre: peindre, dessins: dessins, dessinDuMenu: dessinDuMenu };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PapotePuzzle = api;
})(this);
