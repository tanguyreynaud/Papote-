/*
 * Dessins du « Défi du jour » (24/12) : les trois scènes des différences, les carreaux de ciment, les maisons, les cartes.
 * Tout est dessiné par la page (SVG), rien n'est téléchargé. Scènes : 620 × 545 ; chaque valeur vient de
 * defi-exercices.js (SCENES), chaque chose qui peut changer a sa zone { x, y, rayon } pour le doigt et le rond vert.
 * Des dessins d'adulte : façades, port, salon ; ni visages ronds ni couleurs d'enfant.
 */
(function () {
  'use strict';

  function r(x, y, l, h, c, plus) { return '<rect x="' + x + '" y="' + y + '" width="' + l + '" height="' + h + '" fill="' + c + '"' + (plus ? ' ' + plus : '') + '/>'; }
  function o(x, y, rx, ry, c, plus) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + c + '"' + (plus ? ' ' + plus : '') + '/>'; }
  function p(d, c, plus) { return '<path d="' + d + '" fill="' + c + '"' + (plus ? ' ' + plus : '') + '/>'; }
  function t(d, c, l) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + l + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function fois(n, f) { var h = ''; for (var i = 0; i < n; i++) h += f(i); return h; }
  function chat(x, y, k, c) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' + p('M-18 0c-3-26 3-34 9-38l-2-14 9 7h5l9-7-2 14c8 6 13 14 9 38z', c) + o(-4, -40, 2.2, 2.2, '#fde047') + o(5, -40, 2.2, 2.2, '#fde047') + t('M18-4c12 0 14-12 8-20', c, 5) + '</g>'; }

  var ZONES = {
    facade: { cheminee1: [116, 44, 46], cheminee2: [496, 44, 46], girouette: [306, 34, 42], f1: [135, 198, 72], f2: [310, 198, 72], f3: [485, 198, 72], f4: [135, 330, 72], f5: [310, 330, 72], f6: [485, 330, 72], fleurs1: [310, 262, 40], fleurs2: [485, 394, 40], store: [220, 436, 70], porte: [483, 496, 58], pains: [174, 508, 60], lanterne: [408, 462, 36], oiseau: [400, 50, 36] },
    port: { phare: [90, 210, 62], lampe: [90, 118, 42], voile1: [250, 330, 66], voile2: [390, 300, 52], voile3: [500, 385, 74], fanion: [262, 246, 34], mouettes: [400, 90, 64], nuage1: [210, 70, 56], nuage2: [560, 140, 52], bouee: [330, 440, 38], soleil: [500, 60, 50], maison: [576, 250, 52], volets: [40, 296, 38], barque: [130, 440, 62], casiers: [560, 500, 56] },
    salon: { tableau: [310, 110, 70], lampe: [92, 220, 58], livres: [520, 200, 60], coussin: [250, 340, 48], chat: [380, 322, 48], plante: [562, 400, 62], tapis: [300, 500, 66], rideau: [40, 90, 52], tasse: [128, 388, 34], pendule: [452, 82, 42], vase: [520, 118, 46], cadre: [430, 200, 36], fenetre: [100, 110, 46], pelote: [440, 486, 36] }
  };

  function facade(v) {
    var s = r(0, 0, 620, 545, '#cfe3f5');
    function cheminee(x) { return r(x, 22, 52, 56, '#b4533c') + r(x + 8, 6, 13, 18, '#9a3412') + r(x + 31, 6, 13, 18, '#9a3412'); }
    if (v.cheminee1) s += cheminee(90);
    if (v.cheminee2) s += cheminee(470);
    if (v.girouette) s += t('M306 60V14M288 26h36', '#292524', 4) + p('M290 14l22-2 10-8-2 14-10 4-20-2z', '#292524');
    if (v.oiseau) s += p('M384 58c2-14 14-20 24-16l10 3-8 4c-2 8-10 12-26 9z', '#374151') + t('M394 58v4M402 58v4', '#374151', 2);
    s += p('M20 124L60 58h500l40 66z', '#55657a') + r(34, 124, 552, 421, '#f1dfbd') + r(24, 118, 572, 14, '#fffaf0');
    // 0 rideaux, 1 volets fermés, 2 un chat, 3 la lumière allumée
    function fenetre(x, y, e) {
      var lames = function (a) { return fois(7, function (i) { return 'M' + a + ' ' + (y + 14 + i * 13) + 'h20'; }); };
      var h = r(x, y, 70, 104, '#fff', 'stroke="#c9b79a" stroke-width="5"') + r(x + 6, y + 6, 58, 92, e === 3 ? '#fcd34d' : '#475f7d');
      if (e === 2) h += chat(x + 35, y + 98, 1.15, '#1c1917');
      else h += p('M' + (x + 6) + ' ' + (y + 6) + 'h22c-2 34-8 60-22 74zM' + (x + 64) + ' ' + (y + 6) + 'h-22c2 34 8 60 22 74z', '#f5f0e6') + r(x + 32.5, y + 4, 5, 96, '#fff');
      if (e === 1) h += r(x, y, 35, 104, '#3f7d78', 'stroke="#2c5c58" stroke-width="2"') + r(x + 35, y, 35, 104, '#3f7d78', 'stroke="#2c5c58" stroke-width="2"') + t(lames(x + 8) + lames(x + 43), '#2c5c58', 2);
      else h += r(x - 34, y, 30, 104, '#3f7d78', 'stroke="#2c5c58" stroke-width="2"') + r(x + 74, y, 30, 104, '#3f7d78', 'stroke="#2c5c58" stroke-width="2"') + t(lames(x - 29) + lames(x + 79), '#2c5c58', 2);
      return h + t('M' + (x - 6) + ' ' + (y + 108) + 'h82M' + (x - 6) + ' ' + (y + 84) + 'h82' + fois(7, function (i) { return 'M' + (x - 2 + i * 12) + ' ' + (y + 84) + 'v24'; }), '#292524', 3);
    }
    function fleurs(x, y, c) { return c ? fois(6, function (i) { return o(x + i * 13, y + (i % 2) * 6 - 4, 9, 9, i % 2 ? (c === 1 ? '#dc2626' : '#fbbf24') : '#4d7c0f'); }) : ''; }
    s += fenetre(100, 146, v.f1) + fenetre(275, 146, v.f2) + fenetre(450, 146, v.f3) + fenetre(100, 278, v.f4) + fenetre(275, 278, v.f5) + fenetre(450, 278, v.f6);
    s += fleurs(277, 260, v.fleurs1) + fleurs(452, 392, v.fleurs2);
    s += r(34, 402, 552, 10, '#fffaf0') + r(70, 440, 300, 105, '#7c2d12') + r(84, 470, 180, 60, '#fde9c0') + r(284, 462, 70, 83, '#fde9c0');
    s += fois(10, function (i) { return p('M' + (60 + i * 32) + ' 418h32v40a16 14 0 0 1-32 0z', i % 2 ? '#fff' : ['#b91c1c', '#1d4ed8', '#15803d'][v.store]); });
    s += fois(v.pains + 1, function (i) { return o(116 + i * 50, 514, 21, 11, '#c2803a') + t('M' + (107 + i * 50) + ' 508l6 11M' + (118 + i * 50) + ' 507l6 11', '#8a5320', 3); });
    s += r(440, 436, 86, 109, '#fffaf0', 'rx="43"') + r(440, 480, 86, 65, '#fffaf0') + p('M448 545v-64a35 35 0 0 1 70 0v64z', ['#1e3a5f', '#8b1e2d', '#e2b94b'][v.porte]) + o(506, 508, 4, 4, '#292524');
    if (v.lanterne) s += t('M408 440v8M396 440h24', '#292524', 4) + p('M396 448h24l-4 34h-16z', '#fde68a', 'stroke="#292524" stroke-width="3"');
    return s;
  }

  function port(v) {
    var s = r(0, 0, 620, 300, '#cfe5f6') + r(0, 220, 620, 60, '#e4eff6');
    if (v.soleil) s += o(500, 60, 34, 34, '#fbbf24');
    function nuage(x, y) { return o(x, y, 46, 16, '#fff') + o(x - 14, y - 12, 22, 18, '#fff') + o(x + 14, y - 9, 18, 15, '#fff'); }
    if (v.nuage1) s += nuage(210, 74);
    if (v.nuage2) s += nuage(560, 146);
    s += fois(v.mouettes + 1, function (i) { var x = [362, 402, 440][i], y = [88, 66, 104][i]; return t('M' + (x - 18) + ' ' + y + 'q10-12 18 2q8-14 18-2', '#374151', 4); });
    s += p('M430 280c50-34 120-44 190-40v44H430z', '#7d9a78') + r(0, 276, 620, 269, '#4d84a8') + fois(14, function (i) { return t('M' + (i * 173 % 560 + 20) + ' ' + (296 + i * 17) + 'h' + (24 + i * 7 % 30), '#79a8c6', 4); });
    // maison de l'autre rive
    s += r(548, 226, 56, 44, ['#f4ead5', '#c97b63', '#8fb0c9'][v.maison]) + p('M540 228l36-24 36 24z', '#55657a') + r(558, 242, 12, 14, '#374151') + r(582, 242, 12, 28, '#374151');
    // quai, phare et maison du gardien
    s += p('M0 330h190l-26 70H0z', '#a59c8d') + r(0, 322, 192, 12, '#c3baa9');
    s += r(14, 264, 54, 60, '#f6efe2') + p('M6 266l35-24 35 24z', '#9a4a35') + r(30, 280, 22, 24, '#475f7d') + (v.volets ? r(30, 280, 22, 24, '#b4533c') + t('M41 280v24', '#7c2d12', 2) : '');
    s += p('M66 324l10-178h36l10 178z', '#fbf7ef') + (v.phare ? p('M74.500 176h39l1.900 34H72.600zM70.700 244h46.600l1.900 34H68.800z', '#b91c1c') : '') + r(68, 138, 52, 9, '#374151') + r(78, 108, 32, 30, v.lampe ? '#fde047' : '#6b7f93', 'stroke="#374151" stroke-width="4"') + p('M72 108l22-20 22 20z', '#374151');
    if (v.lampe) s += p('M112 112l70-22v52l-70-10z', '#fde047', 'opacity=".5"');
    function voilier(x, y, k, c, fanion) {
      var g = '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' + t('M0 0V-122', '#5b4636', 5) + p('M6-116L62-10H6z', ['#fbf5e6', '#c2503c', '#e2b94b'][c]) + p('M-6-98L-42-10H-6z', '#fbf5e6') + p('M-56 0H72L52 24H-40z', '#3b3036') + r(-56, 0, 128, 5, '#fff');
      return g + (fanion ? p('M0-124l26 8-26 9z', '#b91c1c') : '') + '</g>';
    }
    s += voilier(390, 344, 0.7, v.voile2, 0) + voilier(250, 380, 1, v.voile1, v.fanion) + voilier(496, 446, 1.15, v.voile3, 0);
    s += p('M312 446h36l-6 14h-24z', '#374151') + p('M316 446l8-34h12l8 34z', ['#dc2626', '#fbbf24', '#15803d'][v.bouee]) + o(330, 408, 5, 5, '#fff');
    s += p('M64 430h132l-18 34H86z', ['#1e4e79', '#9a4a35', '#3f7d58'][v.barque]) + r(60, 426, 140, 8, '#f4ead5') + t('M96 424l60-26', '#8a6a4a', 6);
    s += p('M430 545l20-34h170v34z', '#a59c8d') + r(446, 504, 174, 9, '#c3baa9');
    s += fois(v.casiers + 1, function (i) { var x = [520, 566, 543][i], y = [476, 476, 448][i]; return r(x, y, 42, 27, '#8a6a4a') + t('M' + (x + 10) + ' ' + y + 'v27M' + (x + 21) + ' ' + y + 'v27M' + (x + 32) + ' ' + y + 'v27M' + x + ' ' + (y + 13) + 'h42', '#5b4636', 3); });
    return s;
  }

  function salon(v) {
    var s = r(0, 0, 620, 440, '#dfe6da') + r(0, 440, 620, 105, '#a9805a') + fois(5, function (i) { return t('M0 ' + (460 + i * 20) + 'h620', '#94704e', 2); }) + r(0, 428, 620, 14, '#f7f3e9');
    // fenêtre et rideaux : 0 un arbre, 1 la mer, 2 la lune
    s += r(40, 40, 124, 144, '#fff') + r(48, 48, 108, 128, ['#cfe5f6', '#cfe5f6', '#26324d'][v.fenetre]);
    if (v.fenetre === 0) s += r(98, 120, 9, 56, '#7c5a3c') + o(102, 106, 30, 32, '#5f8a4e');
    else if (v.fenetre === 1) s += r(48, 124, 108, 52, '#4d84a8') + p('M96 124V84l26 36zM84 126h42l-8 10H92z', '#fff');
    else s += o(116, 82, 16, 16, '#fdf3c4') + o(76, 74, 2.5, 2.5, '#fff') + o(80, 130, 2.5, 2.5, '#fff');
    s += r(98, 44, 7, 136, '#fff') + r(26, 30, 152, 8, '#6b4a34') + p(v.rideau ? 'M30 38h42c0 70-10 120-42 160z' : 'M30 38h18v170H30z', '#b4533c') + p(v.rideau ? 'M174 38h-42c0 70 10 120 42 160z' : 'M174 38h-18v170h18z', '#b4533c');
    // tableau au mur
    s += r(236, 56, 148, 108, '#8a6a3a') + r(246, 66, 128, 88, ['#f3d9a4', '#bcd6e6', '#e9e2d2'][v.tableau]);
    s += v.tableau === 0 ? p('M246 154v-24c30-22 46-6 66-18s40-12 62 4v38z', '#6d8f52') + o(346, 90, 11, 11, '#e2783c') : v.tableau === 1 ? p('M246 154l44-62 28 36 18-22 38 48z', '#5b6b86') + p('M290 92l13 18h-24z', '#fff') : p('M296 146l5-34h20l5 34z', '#4d84a8') + o(298, 98, 11, 11, '#c2503c') + o(322, 96, 12, 12, '#e2b94b') + o(310, 84, 11, 11, '#c2503c') + t('M311 112V94', '#5f8a4e', 4);
    if (v.pendule) s += o(452, 82, 30, 30, '#6b4a34') + o(452, 82, 23, 23, '#fffaf0') + t('M452 82V67M452 82l10 7', '#292524', 4);
    // étagère, vase et livres
    s += r(474, 150, 130, 9, '#6b4a34') + r(474, 232, 130, 9, '#6b4a34');
    s += p('M506 150c-12-22-4-30 0-44h28c4 14 12 22 0 44z', ['#4d84a8', '#c2503c', '#3f7d78'][v.vase]) + t('M520 106V78M514 106l-12-22M526 106l14-20', '#5f8a4e', 4) + o(520, 74, 8, 8, '#db7093') + o(500, 82, 7, 7, '#db7093') + o(542, 84, 7, 7, '#db7093');
    s += fois(4 + v.livres * 2, function (i) { var h = [52, 60, 46, 56, 62, 50, 58, 48][i]; return r(482 + i * 14, 232 - h, 12, h, ['#b4533c', '#1e3a5f', '#e2b94b', '#3f7d78', '#7c2d12', '#64748b', '#8b1e2d', '#5f8a4e'][i]); });
    if (v.cadre) s += r(406, 172, 48, 56, '#e2b94b') + r(413, 179, 34, 42, '#fbf5e6') + p('M418 221c0-14 6-18 12-18s12 4 12 18z', '#64748b') + o(430, 196, 7, 8, '#64748b');
    // lampadaire et guéridon
    s += t('M92 250v172', '#374151', 6) + r(66, 420, 52, 8, '#374151') + p('M70 196h44l16 54H54z', v.lampe ? '#fcd34d' : '#d8cbb2', 'stroke="#8a6a3a" stroke-width="3"') + (v.lampe ? p('M54 250h76l30 90H24z', '#fcd34d', 'opacity=".28"') : '');
    s += r(98, 404, 60, 8, '#6b4a34') + t('M128 410v40', '#6b4a34', 7);
    if (v.tasse) s += p('M114 384h26c0 14-4 20-13 20s-13-6-13-20z', '#fff', 'stroke="#64748b" stroke-width="3"') + t('M140 388c10-2 10 10 0 9', '#64748b', 3) + t('M122 376c-4-6 4-8 0-14M132 376c-4-6 4-8 0-14', '#94a3b8', 3);
    // canapé
    s += r(188, 276, 252, 110, '#4f6b88', 'rx="22"') + r(172, 318, 44, 104, '#43607c', 'rx="16"') + r(412, 318, 44, 104, '#43607c', 'rx="16"') + r(206, 360, 216, 58, '#5d7a98', 'rx="12"') + t('M314 364v50', '#43607c', 3) + r(196, 418, 12, 18, '#3b2f2a') + r(420, 418, 12, 18, '#3b2f2a');
    s += '<g transform="rotate(-9 250 338)">' + r(222, 310, 56, 54, ['#e2b94b', '#c2503c', '#f4ead5'][v.coussin], 'rx="9"') + '</g>';
    if (v.chat) s += chat(376, 362, 1.35, '#292524');
    // tapis, pelote et plante
    s += o(300, 496, 190, 34, ['#8b1e2d', '#1e4e79', '#5f7a4a'][v.tapis]) + o(300, 496, 158, 24, 'none', 'stroke="#f4ead5" stroke-width="5"') + o(300, 496, 90, 12, '#f4ead5', 'opacity=".75"');
    if (v.pelote) s += o(440, 488, 19, 18, '#db7093') + t('M426 482c10-8 20-6 28 2M424 492c10-8 24-6 32 0M456 498c16 8 22 2 34 8', '#b0476c', 3);
    s += v.plante ? fois(5, function (i) { var a = [-46, -24, 0, 24, 46][i]; return p('M562 420q' + (a * 0.3 - 10) + '-40 ' + a + '-' + (92 - Math.abs(a) * 0.7) + 'q12 52 ' + (12 - a) + ' ' + (92 - Math.abs(a) * 0.7) + 'z', i % 2 ? '#4d7c4a' : '#5f8a4e'); }) : '';
    return s + p('M534 416h56l-8 44h-40z', '#c97b63') + r(530, 408, 64, 12, '#b4664c');
  }

  var SCENES = { facade: facade, port: port, salon: salon };
  function scene(nom, v) { return '<svg viewBox="0 0 620 545" preserveAspectRatio="none" aria-hidden="true">' + SCENES[nom](v) + '</svg>'; }

  // ---------- Carreaux de ciment ----------

  var TEINTES = [['#f2e8d5', '#1e4e79', '#b4533c'], ['#e8ecdf', '#2f5d50', '#d09a3a'], ['#f4e6dc', '#7a2e3a', '#4b6d8a'], ['#ece7f0', '#43406e', '#c2703c'], ['#f3ead2', '#3b3a36', '#4f8a83']];
  function carreau(c, teinte) {
    var T = TEINTES[teinte], h = r(0, 0, 100, 100, T[0]), f = T[1], g = T[2];
    // Les coins, tournés quatre fois : rien, quart de rond, triangle, quart d'anneau.
    var coin = ['', p('M0 0h30a30 30 0 0 1-30 30z', f), p('M0 0h36L0 36z', f), t('M36 0a36 36 0 0 1-36 36M20 0a20 20 0 0 1-20 20', f, 6)][c[0]];
    // Le trait : rien, petits losanges, croix fine, demi-ronds des bords.
    var trait = ['', p('M50 2l8 11-8 11-8-11z', g), t('M50 0v50', g, 6), p('M34 0h32a16 16 0 0 1-32 0z', g)][c[2]];
    h += fois(4, function (i) { return '<g transform="rotate(' + i * 90 + ' 50 50)">' + trait + coin + '</g>'; });
    // Le centre : rond, étoile, fleur, carré, anneau.
    h += [o(50, 50, 17, 17, f), p('M50 24l7 19 19 7-19 7-7 19-7-19-19-7 19-7z', f), fois(4, function (i) { return '<g transform="rotate(' + (i * 90 + 45) + ' 50 50)">' + o(50, 35, 8, 14, f) + '</g>'; }) + o(50, 50, 6, 6, T[0]), p('M50 28l22 22-22 22-22-22z', f) + p('M50 41l9 9-9 9-9-9z', T[0]), o(50, 50, 16, 16, 'none', 'stroke="' + f + '" stroke-width="7"') + o(50, 50, 5, 5, g)][c[1]];
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' + h + '</svg>';
  }

  // ---------- Maisons et cartes ----------

  var MURS = { bleue: '#7c9fc4', rouge: '#b4503c', verte: '#7a9c74', jaune: '#e0bd68', blanche: '#fbf8f1' };
  function maison(couleur, k) {
    var h = [30, 20, 34, 24, 28][k % 5], v = couleur === 'blanche' ? '#b9b2a3' : '#f8f4ea', f = '#4b5563';
    var g = p('M-1 ' + h + 'L10 ' + (h - 17) + 'h80L101 ' + h + 'z', '#55657a') + r(k % 2 ? 18 : 70, h - 20, 11, 14, '#9a4a35') + r(0, h, 100, 130 - h, MURS[couleur]) + r(-1, h - 1, 102, 4, v);
    [h + 11, h + 42].forEach(function (y) { [14, 41, 68].forEach(function (x) { g += r(x, y, 18, 24, v) + r(x + 2, y + 2, 14, 20, f) + t('M' + (x + 9) + ' ' + (y + 1) + 'v22M' + (x + 1) + ' ' + (y + 11) + 'h16', v, 1.6); }); });
    return '<svg viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true">' + g + r(36, h + 73, 28, 60, v) + r(39, h + 76, 22, 60, '#3b2f2a') + r(49.4, h + 76, 1.2, 60, v) + '</svg>';
  }

  var ENSEIGNES = {
    P: 'M50 8C62 30 90 42 90 64a20 20 0 0 1-34 13c1 9 5 15 11 19H33c6-4 10-10 11-19a20 20 0 0 1-34-13C10 42 38 30 50 8z',
    C: 'M50 92C38 74 8 58 8 34a21 21 0 0 1 42-6 21 21 0 0 1 42 6c0 24-30 40-42 58z',
    K: 'M50 5l34 45-34 45-34-45z',
    T: 'M50 6a21 21 0 0 1 17 33 21 21 0 1 1-11 35c1 10 5 17 11 22H33c6-5 10-12 11-22a21 21 0 1 1-11-35A21 21 0 0 1 50 6z'
  };
  var NOMS = { 1: 'A', 11: 'V', 12: 'D', 13: 'R' };
  function carte(c) {
    var rouge = c.c === 'C' || c.c === 'K';
    return '<span class="df-carte' + (rouge ? ' rouge' : '') + '"><b>' + (NOMS[c.v] || c.v) + '</b><svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="' + ENSEIGNES[c.c] + '"/></svg></span>';
  }

  window.PapoteDefiDessins = { scene: scene, zones: ZONES, carreau: carreau, maison: maison, carte: carte };
})();
