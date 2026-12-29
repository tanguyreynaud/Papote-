/*
 * « Loisirs » (24/12, Tanguy) : le menu (Jeux, Météo, Quiz, Journal : loisirs-journal.js), la météo de la semaine avec le saint du jour, et le quiz.
 * Vit dans la même vue que les jeux : jeux.js garde le cadre (titre, corps, boutons du bas) et appelle dessiner().
 * Rien n'est téléchargé : la météo est celle déjà lue pour l'accueil, les questions et les saints sont dans la tablette.
 * Règles de Tanguy : grands noms et dessins, pas de phrase inutile ni de texte gris, « Accueil » à droite s'il y a un retour à gauche,
 * jamais « faux » ni « perdu », un toucher a toujours un effet visible, la partie en cours est gardée.
 * Écrit comme jeux.js (ES5, pas de grid).
 */
(function () {
  'use strict';

  var Anime = window.PapoteAnime || null; // décor seulement (anime.js)
  function arriver(e, sel, pas, depart) { if (Anime) Anime.arriver(e.querySelectorAll(sel), pas, depart); }

  var Journal = window.PapoteJournal || null; // loisirs-journal.js
  var C = null; // cadre donné par jeux.js : { el, on, bouton, signe, corps, bas, titre, enHaut, montrer, meteo, autorise }

  // ---------- Dessins ----------

  // Les dessins des grandes tuiles (24/12, « vraiment beaux » pour Tanguy) : vraies cartes, vraie date, vraie météo.
  function svg(dedans) { return '<svg viewBox="0 0 100 100" aria-hidden="true">' + dedans + '</svg>'; }
  function texte(x, y, taille, couleur, quoi) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + taille + '" fill="' + couleur + '" text-anchor="middle">' + quoi + '</text>';
  }
  var COEUR = 'M0 8.5C-9 2-9.5-2-9.5-3.7A4.9 4.9 0 0 1 0-5.9 4.9 4.9 0 0 1 9.5-3.7C9.5-2 9 2 0 8.5z';
  var PIQUE = 'M0-9.5C7-3 9.5 0 9.5 3A4.7 4.7 0 0 1 1.5 6.2L3.5 10h-7l2-3.8A4.7 4.7 0 0 1-9.5 3C-9.5 0-7-3 0-9.5z';
  var TREFLE = 'M0-9.5a4.7 4.7 0 0 1 3.9 7.3A4.7 4.7 0 1 1 1.5 5L3.5 10h-7l2-5a4.7 4.7 0 1 1-2.4-7.2A4.7 4.7 0 0 1 0-9.5z';
  function carte(tourne, lettre, couleur, signe) {
    return '<g transform="' + tourne + '"><rect x="1" y="3" width="40" height="57" rx="5" fill="#000" opacity=".22"/><rect width="40" height="57" rx="5" fill="#fff"/>' +
      texte(10.5, 18, 17, couleur, lettre) + '<path transform="translate(27 42) scale(1.05)" fill="' + couleur + '" d="' + signe + '"/></g>';
  }
  var NUAGE = 'M29 82a17 17 0 0 1 0-34 1 1 0 0 0 1 0 23 23 0 0 1 43-6 20 20 0 0 1 3 40z';
  function goutte(x) { return '<path d="M' + x + ' 79l-4 10" stroke="#bfe3ff" stroke-width="5" stroke-linecap="round"/>'; }
  function flocon(x) { return '<circle cx="' + x + '" cy="85" r="4.5" fill="#fff"/>'; }
  var CIELS = {
    soleil: '<circle cx="50" cy="50" r="24" fill="#fcd34d"/><path d="M50 8v9M50 83v9M8 50h9M83 50h9M20.3 20.3l6.4 6.4M73.3 73.3l6.4 6.4M20.3 79.7l6.4-6.4M73.3 26.7l6.4-6.4" stroke="#fcd34d" stroke-width="7" stroke-linecap="round"/>',
    eclaircie: '<circle cx="36" cy="33" r="22" fill="#fcd34d"/><path fill="#fff" d="' + NUAGE + '"/>',
    gris: '<path fill="#a9cdec" transform="translate(18 -16) scale(.85)" d="' + NUAGE + '"/><path fill="#fff" d="' + NUAGE + '"/>',
    pluie: '<path fill="#fff" transform="translate(0 -13)" d="' + NUAGE + '"/>' + goutte(32) + goutte(52) + goutte(72),
    neige: '<path fill="#fff" transform="translate(0 -13)" d="' + NUAGE + '"/>' + flocon(30) + flocon(51) + flocon(72),
    orage: '<path fill="#fff" transform="translate(0 -13)" d="' + NUAGE + '"/><path fill="#fcd34d" d="M53 54L38 76h11l-4 16 18-24H52l6-14z"/>',
    nuit: '<path fill="#fde68a" d="M62 12a40 40 0 1 0 27 55A34 34 0 0 1 62 12z"/>'
  };
  var DESSINS = {
    defi: function (d) {
      return svg('<g transform="rotate(4 50 50)"><rect x="8" y="9" width="86" height="88" rx="10" fill="#000" opacity=".22"/><rect x="7" y="5" width="86" height="88" rx="10" fill="#fff"/>' +
        '<path fill="#22201d" d="M17 5h66a10 10 0 0 1 10 10v16H7V15A10 10 0 0 1 17 5z"/>' +
        texte(50, 23.5, 15, '#fff', MOIS[d.getMonth()]) + texte(50, 81, 55, '#9f1239', d.getDate()) + '</g>');
    },
    jeux: function () {
      return svg(carte('translate(-9 27) rotate(-14)', 'A', '#1c1917', PIQUE) + carte('translate(70 17) rotate(16)', 'R', '#1c1917', TREFLE) + carte('translate(29 14) rotate(2)', 'D', '#c81e1e', COEUR));
    },
    journal: function () {
      var du = Journal && Journal.dessinDuJour(); // l'image du journal change chaque jour
      return svg('<g transform="rotate(5 50 50)"><rect x="9" y="8" width="84" height="90" rx="7" fill="#000" opacity=".22"/><rect x="8" y="4" width="84" height="90" rx="7" fill="#fff"/>' +
        '<path fill="#22201d" d="M16 13h68v13H16z"/>' + (du ? '<svg x="15" y="29" width="38" height="36" viewBox="0 0 100 100">' + du + '</svg>' : '<rect x="16" y="33" width="35" height="29" rx="2" fill="#7dd3fc"/><circle cx="43" cy="41" r="4.5" fill="#fcd34d"/><path fill="#1b7f4d" d="M16 62V54l10-10 11 11 5-5 9 9v3z"/>') +
        '<path d="M59 37h23M59 47h23M59 57h23M18 71h64M18 81h43" stroke="#b9b2a7" stroke-width="5" stroke-linecap="round"/></g>');
    },
    meteo: function (d, temps) { return svg(CIELS[temps] || CIELS.eclaircie); },
    quiz: function () { return svg('<g transform="rotate(10 90 50)" opacity=".2">' + texte(88, 128, 190, '#fff', '?') + '</g><g transform="translate(-14 0) rotate(-8 50 50)">' + texte(50, 88, 108, '#fde047', '?') + '</g>'); }
  };
  var RETOUR = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var COCHE = '<svg class="lz-coche" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // La réponse touchée quand ce n'était pas la bonne : une croix, pas seulement une couleur.
  var CROIX = '<svg class="lz-coche" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';
  var ETOILE = 'M12 2.2l3 6.3 6.9.9-5 4.8 1.2 6.8L12 17.7 5.9 21l1.2-6.8-5-4.8 6.9-.9z';
  function etoile(pleine) {
    return '<svg class="lz-etoile' + (pleine ? ' pleine' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ETOILE + '"/></svg>';
  }
  var METAUX = { or: ['#fbbf24', '#d97706'], argent: ['#cbd5e1', '#64748b'], bronze: ['#e0a070', '#9a5b2c'] };
  function medaille(quoi) {
    var m = METAUX[quoi];
    return '<svg class="lz-medaille' + (m ? '' : ' vide') + '" viewBox="0 0 60 66" aria-hidden="true">' +
      '<path class="lz-ruban" d="M14 4h12l8 22H22zM46 4H34l-8 22h12z"/>' +
      (m ? '<circle cx="30" cy="47" r="16.5" fill="' + m[0] + '" stroke="' + m[1] + '" stroke-width="2.5"/><path d="M30 36l3.2 6.8 7.4.9-5.4 5.1 1.4 7.3-6.6-3.6-6.6 3.6 1.4-7.3-5.4-5.1 7.4-.900z" fill="#fff"/>'
        : '<circle class="lz-creux" cx="30" cy="47" r="16.5"/>') + '</svg>';
  }

  // ---------- Morceaux communs ----------

  function retour(texte, vers) { return C.bouton(RETOUR + '<span>' + texte + '</span>', 'lz-retour', vers); }
  // Boutons du bas : le retour à gauche, le reste au milieu, « Accueil » (posé par jeux.js) à droite.
  function bas(boutons) {
    for (var i = 0; i < boutons.length; i++) C.bas(boutons[i]);
  }
  function versLoisirs() { C.montrer('loisirs'); }

  // ---------- Le menu ----------

  function menu() {
    C.titre('Loisirs');
    var liste = [];
    if (window.PapoteDefi) liste.push(['defi', 'Le défi <br>du jour', 'defi']);
    if (C.autorise('jeux')) liste.push(['jeux', 'Jeux', 'menu']);
    if (Journal && Journal.disponible()) liste.push(['journal', 'Journal <br>du jour', 'journal']);
    if (C.autorise('meteo')) liste.push(['meteo', 'Météo', 'meteo']);
    if (window.PapoteQuestions) liste.push(['quiz', 'Quiz', 'quiz']);
    var rang = C.el('div', 'lz-menu' + (liste.length > 4 ? ' trois' : liste.length > 3 ? ' deux' : ''));
    var now = new Date(), m = C.meteo(), actuel = parDate(m.data, now)[cle(now)] && m.data.current;
    var temps = actuel ? ciel(actuel.weather_code, actuel.is_day) : '';
    for (var i = 0; i < liste.length; i++) {
      (function (r) {
        var t = C.el('button', 'jx-tuile lz-tuile');
        t.setAttribute('data-loisir', r[0]);
        t.appendChild(C.el('span', 'lz-art', DESSINS[r[0]](now, temps)));
        if (r[0] === 'defi' && etoilesDuDefi(now)) t.appendChild(C.el('span', 'lz-du-jour', etoilesDuDefi(now)));
        if (r[0] === 'meteo' && actuel) t.appendChild(C.el('span', 'lz-temp', Math.round(actuel.temperature_2m) + '°'));
        t.appendChild(C.el('span', 'jx-nom', r[1]));
        C.on(t, 'click', function () { if (r[0] === 'quiz') ouvrirQuiz(); if (r[0] === 'defi') window.PapoteDefi.ouvrir(); C.montrer(r[2]); });
        rang.appendChild(t);
      })(liste[i]);
    }
    C.corps(rang);
    arriver(rang, '.lz-tuile', 90);
    arriver(rang, '.lz-art svg', 90, 200);
    animerDessins(rang);
  }

  // Les exercices du jour déjà faits : leurs étoiles sur la tuile. Rien tant qu'on n'a pas commencé.
  function etoilesDuDefi(d) {
    var e = window.PapoteDefi.etat(), j = window.PapoteDefiExercices.jour(d), h = '', n = 0;
    if (!e.res) return '';
    for (var i = 0; i < e.res.length; i++) { if (e.res[i] !== null) n++; h += etoile(e.res[i] === 1); }
    return !n || n === e.res.length && e.jour !== j ? '' : h;
  }
  // Une fois les tuiles posées, chaque dessin fait son petit geste, puis tout se repose.
  function animerDessins(rang) {
    if (!Anime) return;
    function geste(sel, images, duree, attente) {
      var l = rang.querySelectorAll(sel);
      for (var i = 0; i < l.length; i++) {
        l[i].style.transformOrigin = '50% 50%';
        Anime.jouer(l[i], typeof images === 'function' ? images(i) : images, { duration: duree, delay: attente + (typeof images === 'function' ? i * 80 : 0), easing: 'ease-in-out' });
      }
    }
    // Les cartes s'ouvrent en éventail, le journal et le calendrier se balancent, le soleil et le point d'interrogation tournent un peu.
    geste('[data-loisir=jeux] .lz-art', [{ transform: 'none' }, { transform: 'rotate(-7deg) scale(1.08)' }, { transform: 'rotate(4deg) scale(1.04)' }, { transform: 'none' }], 1100, 1000);
    geste('[data-loisir=defi] .lz-art', [{ transform: 'none' }, { transform: 'rotate(6deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'none' }], 900, 800);
    geste('[data-loisir=journal] .lz-art', [{ transform: 'none' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], 900, 1300);
    geste('[data-loisir=meteo] .lz-art', [{ transform: 'none' }, { transform: 'translateX(-3vmin)' }, { transform: 'translateX(1.5vmin)' }, { transform: 'none' }], 1500, 1500);
    geste('[data-loisir=quiz] .lz-art', [{ transform: 'none' }, { transform: 'rotate(-10deg) scale(1.1)' }, { transform: 'rotate(7deg)' }, { transform: 'none' }], 1000, 1700);
  }

  // ---------- Météo ----------

  var JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function cle(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  // Les prévisions rangées par date : une météo gardée d'hier ne décale jamais les jours. Sans dates (météo gardée
  // par la version d'avant) : aujourd'hui et demain seulement.
  function parDate(data, maintenant) {
    var out = {}, d = data && data.daily;
    if (!d || !d.weather_code) return out;
    for (var i = 0; i < d.weather_code.length; i++) {
      var k = d.time ? d.time[i] : cle(new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + i));
      out[k] = { code: d.weather_code[i], max: d.temperature_2m_max[i] };
    }
    return out;
  }

  function meteo() {
    C.titre('Météo');
    var m = C.meteo(), now = new Date(), prevu = parDate(m.data, now);
    var page = C.el('div', 'lz-meteo');
    var jour = C.el('div', 'lz-carte lz-aujourdhui');
    jour.appendChild(C.el('span', 'lz-jour', JOURS[now.getDay()] + '<br>' + (now.getDate() === 1 ? '1er' : now.getDate()) + ' ' + MOIS[now.getMonth()]));
    var auj = prevu[cle(now)];
    if (auj && m.data.current) {
      var temps = ciel(m.data.current.weather_code, m.data.current.is_day);
      jour.className += ' lz-ciel-' + temps;
      jour.insertBefore(C.el('span', 'lz-air', air(temps)), jour.firstChild);
      var ligne = C.el('span', 'lz-temps');
      ligne.appendChild(C.el('span', 'lz-ciel', m.dessin(m.data.current.weather_code, m.data.current.is_day)));
      ligne.appendChild(C.el('span', 'lz-degres', Math.round(m.data.current.temperature_2m) + '°'));
      jour.appendChild(ligne);
    }
    var saint = window.PapoteSaints ? window.PapoteSaints.du(now.getMonth(), now.getDate()) : '';
    if (saint) jour.appendChild(C.el('span', 'lz-saint' + (saint.length > 18 ? ' long' : ''), saint));
    page.appendChild(jour);

    var semaine = C.el('div', 'lz-semaine'), n = 0;
    for (var i = 1; i <= 6; i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), p = prevu[cle(d)];
      if (!auj || !p) break;
      var c = C.el('div', 'lz-carte');
      c.appendChild(C.el('span', 'lz-jour', JOURS[d.getDay()]));
      c.className += ' lz-ciel-' + ciel(p.code, 1);
      c.appendChild(C.el('span', 'lz-ciel', m.dessin(p.code, 1)));
      c.appendChild(C.el('span', 'lz-degres', Math.round(p.max) + '°'));
      semaine.appendChild(c);
      n++;
    }
    var choix = !!m.chercher, versVille = function () { ville = { code: '', etat: '', villes: [], page: 0 }; C.montrer('ville'); };
    if (!n && choix && !m.ville) {
      // Aucune ville réglée par la famille : elle la choisit elle-même (Tanguy, 29/12).
      var vide = C.el('div', 'lz-sans-ville');
      vide.appendChild(C.el('p', '', 'Quel temps fait-il chez vous ?'));
      vide.appendChild(C.bouton('Choisir ma ville', 'plein lz-choisir-ville', versVille));
      semaine.appendChild(vide);
    } else if (!n) semaine.appendChild(C.el('p', 'lz-attente', 'La météo arrive bientôt.'));
    page.appendChild(semaine);
    C.corps(page);
    // Une météo neuve arrivée pendant qu'on regarde ne refait pas l'entrée.
    if (!C.surPlace()) { arriver(page, '.lz-carte', 60); arriver(page, '.lz-ciel svg', 60, 250); }
    if (m.ville) C.enHaut(C.el('span', 'lz-ma-ville' + (m.ville.length > 18 ? ' long' : ''), m.ville));
    bas([retour('Retour', versLoisirs)].concat(choix && m.ville ? [C.bouton('Changer de ville', 'lz-changer-ville', versVille)] : []));
  }

  // Sa ville, par le code postal : dix gros chiffres, puis la liste de ses communes. Ni clavier ni orthographe.
  var ville = null, VILLES = 6; // { code, etat: '' | 'cherche' | 'choix' | 'rien' | 'coupe', villes, page }
  function maVille() {
    if (!ville) ville = { code: '', etat: '', villes: [], page: 0 };
    var v = ville, m = C.meteo();
    if (v.etat === 'choix') { communes(v, m); return; }
    C.titre('Ma ville');
    var page = C.el('div', 'lz-ville'), g = C.el('div', 'lz-ville-code'), cases = '';
    g.appendChild(C.el('p', '', 'Tapez votre code postal'));
    for (var i = 0; i < 5; i++) cases += '<i' + (i === v.code.length ? ' class="ici"' : '') + '>' + (v.code.charAt(i) || '') + '</i>';
    g.appendChild(C.el('div', 'lz-cases', cases));
    g.appendChild(C.el('p', 'lz-ville-mot', v.etat === 'cherche' ? 'On cherche…' : v.etat === 'rien' ? 'On ne trouve pas de ville avec ce code postal.'
      : v.etat === 'coupe' ? 'La recherche n’a pas abouti. Vous pouvez réessayer dans un moment.' : ''));
    page.appendChild(g);
    var t = C.el('div', 'lz-chiffres');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'Effacer'].forEach(function (c) {
      var b = C.el(c ? 'button' : 'span', c ? 'lz-chiffre' + (c === 'Effacer' ? ' effacer' : '') : 'lz-chiffre vide', c);
      if (c) { b.setAttribute('data-chiffre', c); C.on(b, 'click', function () { taper(c, this); }); }
      t.appendChild(b);
    });
    page.appendChild(t);
    C.corps(page);
    bas([retour('Retour', function () { C.montrer('meteo'); })]);
  }
  function taper(c, bouton) {
    var v = ville;
    if (c === 'Effacer') { if (!v.code) { C.signe(bouton); return; } v.code = v.code.slice(0, -1); v.etat = ''; }
    // Complet : un chiffre de plus ne change rien, il faut d'abord effacer.
    else if (v.code.length === 5) { C.signe(bouton); return; }
    else v.code += c;
    if (v.code.length === 5) { v.etat = 'cherche'; chercher(v); }
    C.montrer('ville', true);
  }
  function chercher(v) {
    var code = v.code, fini = false;
    var recu = function (villes) {
      if (fini) return;
      fini = true;
      if (ville !== v || v.code !== code || v.etat !== 'cherche') return; // effacé ou quitté entre-temps
      v.etat = !villes ? 'coupe' : villes.length ? 'choix' : 'rien';
      v.villes = villes || [];
      v.page = 0;
      if (C.vue().className.indexOf('jx-ville') >= 0) C.montrer('ville', v.etat !== 'choix');
    };
    setTimeout(function () { recu(null); }, 20000);
    C.meteo().chercher(code, recu);
  }
  function communes(v, m) {
    C.titre(v.villes.length > 1 ? 'Touchez votre ville' : 'C’est bien ici ?');
    var l = C.el('div', 'lz-communes' + (v.villes.length === 1 ? ' une' : '')), derniere = Math.ceil(v.villes.length / VILLES) - 1;
    v.villes.slice(v.page * VILLES, (v.page + 1) * VILLES).forEach(function (c) {
      var b = C.el('button', 'lz-carte lz-commune' + (c.nom.length > 20 ? ' long' : ''));
      var nom = C.el('b', ''), detail = C.el('small', '');
      nom.textContent = c.nom; detail.textContent = c.detail;
      b.appendChild(nom); b.appendChild(detail);
      C.on(b, 'click', function () { ville = null; m.choisir(c); C.montrer('meteo'); });
      l.appendChild(b);
    });
    C.corps(l);
    if (derniere) C.enHaut(C.el('span', 'df-combien', (v.page + 1) + ' sur ' + (derniere + 1)));
    arriver(l, '.lz-carte', 50);
    bas([retour('Retour', function () { v.etat = ''; v.code = ''; C.montrer('ville'); })]);
    C.tourner(v.page, derniere, function (p) { v.page = p; C.montrer('ville'); });
  }

  // Couleur du ciel d'une carte, d'après le code météo.
  function ciel(code, jour) {
    if (!jour) return 'nuit';
    if (code <= 1) return 'soleil';
    if (code === 2) return 'eclaircie';
    if (code >= 95 || code === 82) return 'orage';
    if ((code >= 71 && code <= 77) || code === 68 || code >= 85) return 'neige';
    if (code >= 51) return 'pluie';
    return 'gris';
  }
  // Le ciel derrière le temps d'aujourd'hui (soleil, nuages, étoiles, gouttes, flocons) : il s'anime une fois, puis plus rien ne bouge.
  function air(temps) {
    var h = '';
    // Un grand soleil au coin, des nuages qui arrivent de loin et se posent, des étoiles qui s'allument.
    if (temps === 'soleil') return '<i class="lz-astre"></i>';
    if (temps === 'eclaircie') h = '<i class="lz-astre"></i>';
    if (temps === 'eclaircie' || temps === 'gris') {
      var nuage = '<svg viewBox="10 20 82 64" aria-hidden="true"><path d="' + NUAGE + '"/></svg>';
      return h + '<i class="lz-nuee un">' + nuage + '</i><i class="lz-nuee deux">' + nuage + '</i>';
    }
    if (temps === 'nuit') {
      for (var n = 0; n < 16; n++) h += '<i class="lz-astrion" style="left:' + ((n * 37) % 94 + 2) + '%;top:' + ((n * 53) % 90 + 3) + '%;-webkit-animation-delay:' + (n * 23) % 17 / 8 + 's;animation-delay:' + (n * 23) % 17 / 8 + 's"></i>';
      return h;
    }
    for (var i = 0; i < 14; i++) {
      h += '<i class="' + (temps === 'neige' ? 'flocon' : 'goutte') + '" style="left:' + (i * 37) % 97 + '%;-webkit-animation-delay:' + (i * 23) % 17 / 10 + 's;animation-delay:' + (i * 23) % 17 / 10 + 's"></i>';
    }
    return h;
  }

  // ---------- Quiz ----------

  // Gardé dans la tablette : le meilleur score de chaque partie, et la partie en cours.
  var CLE = 'papote.quiz';
  var scores = {};    // { facile: [9, null, …], … }
  var etape = 'niveaux'; // niveaux, parties, question, fin
  var niveau = 'facile';
  var jeu = null;     // { k, questions: [{theme, q, choix, bonne}], i, etoiles: [bool], repondu, retire, fini, record }
  // Les parties commencées, une par numéro (Tanguy, 24/12 : « Retour » ne fait jamais rien perdre).
  var commencees = {}; // { 'facile:3': jeu }
  var dessineA = 0;
  function numero(k) { return niveau + ':' + k; }
  function commencee(k) { var j = commencees[numero(k)]; return j && (j.i > 0 || j.repondu >= 0 || j.retire >= 0) ? j : null; }

  function garder() {
    try { localStorage.setItem(CLE, JSON.stringify({ scores: scores, etape: etape, niveau: niveau, jeu: jeu, commencees: commencees })); } catch (e) { /* sans stockage : gardé tant que la page vit */ }
  }
  function reprendre() {
    try {
      var g = JSON.parse(localStorage.getItem(CLE) || 'null');
      if (!g) return;
      scores = g.scores || {};
      if (nomNiveau(g.niveau)) niveau = g.niveau;
      commencees = g.commencees || {};
      if (g.jeu && g.jeu.questions && g.jeu.questions.length && g.jeu.i < g.jeu.questions.length) { jeu = g.jeu; etape = g.etape; if (!jeu.fini) commencees[numero(jeu.k)] = jeu; }
    } catch (e) { /* rien de lisible : quiz neuf */ }
  }
  function nomNiveau(id) {
    var n = window.PapoteQuestions ? window.PapoteQuestions.niveaux : [];
    for (var i = 0; i < n.length; i++) if (n[i].id === id) return n[i].nom;
    return '';
  }
  function score(niv, k) { var s = scores[niv] && scores[niv][k]; return typeof s === 'number' ? s : -1; }
  function metal(s) { return s >= 9 ? 'or' : s >= 7 ? 'argent' : s >= 5 ? 'bronze' : ''; }
  function total(j) { var n = 0; for (var i = 0; i < j.etoiles.length; i++) if (j.etoiles[i]) n++; return n; }
  function enCours() { return !!(jeu && !jeu.fini && etape === 'question'); }

  function melanger(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Depuis le menu : la partie commencée se rouvre où elle en était, sinon le choix du niveau.
  function ouvrirQuiz() { if (!enCours()) etape = 'niveaux'; }
  function aller(e) { etape = e; C.montrer('quiz'); }

  function commencer(k, neuve) {
    var avant = !neuve && commencee(k);
    if (avant) { jeu = avant; aller('question'); return; }
    var brutes = window.PapoteQuestions.partie(niveau, k), qs = [];
    for (var i = 0; i < brutes.length; i++) {
      var choix = melanger([brutes[i].bonne].concat(brutes[i].autres));
      qs.push({ theme: brutes[i].theme, q: brutes[i].q, choix: choix, bonne: choix.indexOf(brutes[i].bonne), plus: brutes[i].plus });
    }
    jeu = { k: k, questions: qs, i: 0, etoiles: [], repondu: -1, retire: -1, fini: false, record: false };
    commencees[numero(k)] = jeu;
    aller('question');
  }

  function quiz() {
    dessineA = Date.now();
    if ((etape === 'question' || etape === 'fin') && !jeu) etape = 'niveaux';
    if (etape === 'parties') parties();
    else if (etape === 'question') question();
    else if (etape === 'fin') fin();
    else niveaux();
    garder();
  }

  function niveaux() {
    C.titre('Quiz');
    var rang = C.el('div', 'lz-niveaux'), n = window.PapoteQuestions.niveaux;
    for (var i = 0; i < n.length; i++) {
      (function (niv) {
        var meilleur = -1, gagnees = 0;
        for (var k = 0; k < window.PapoteQuestions.parties; k++) {
          var s = score(niv.id, k);
          if (s > meilleur) meilleur = s;
          if (metal(s)) gagnees++;
        }
        var b = C.el('button', 'lz-carte');
        b.setAttribute('data-niveau', niv.id);
        b.appendChild(C.el('span', 'lz-nom', niv.nom));
        b.appendChild(C.el('span', '', medaille(metal(meilleur))));
        b.appendChild(C.el('span', 'lz-compte', gagnees ? gagnees + (gagnees > 1 ? ' médailles' : ' médaille') : ''));
        C.on(b, 'click', function () { niveau = niv.id; page = Math.floor(Math.max(0, prochaine()) / 10); aller('parties'); });
        rang.appendChild(b);
      })(n[i]);
    }
    C.corps(rang);
    arriver(rang, '.lz-carte', 90);
    arriver(rang, '.lz-medaille', 90, 220);
    bas([retour('Retour', versLoisirs)]);
  }

  var page = 0; // dizaine de parties montrée : 1 à 10, 11 à 20, 21 à 30
  function allerParties() { page = Math.floor(jeu.k / 10); aller('parties'); }

  // Une partie commencée, sinon la première pas encore jouée : mise en avant, c'est la suite naturelle.
  function prochaine() {
    for (var c = 0; c < window.PapoteQuestions.parties; c++) if (commencee(c)) return c;
    for (var k = 0; k < window.PapoteQuestions.parties; k++) if (score(niveau, k) < 0) return k;
    return -1;
  }

  function parties() {
    C.titre(nomNiveau(niveau));
    var rang = C.el('div', 'lz-parties'), suite = prochaine();
    for (var k = page * 10; k < page * 10 + 10; k++) {
      (function (k) {
        var s = score(niveau, k);
        var b = C.el('button', 'lz-carte' + (k === suite ? ' lz-suite' : s >= 0 && metal(s) ? ' lz-' + metal(s) : ''));
        b.setAttribute('data-partie', k + 1);
        b.setAttribute('aria-label', 'Partie ' + (k + 1));
        b.appendChild(C.el('span', 'lz-num', String(k + 1)));
        b.appendChild(commencee(k) ? C.el('span', 'lz-reprendre', 'Reprendre') : C.el('span', '', s < 0 ? medaille('') : metal(s) ? medaille(metal(s)) : etoile(true)));
        C.on(b, 'click', function () { commencer(k); });
        rang.appendChild(b);
      })(k);
    }
    C.corps(rang);
    arriver(rang, '.lz-carte', 35);
    var derniere = window.PapoteQuestions.parties / 10 - 1;
    C.enHaut(C.el('span', 'df-combien', (page + 1) + ' sur ' + (derniere + 1)));
    bas([retour('Retour', function () { aller('niveaux'); })]);
    C.tourner(page, derniere, function (p) { page = p; aller('parties'); });
  }

  var GENTILS = ['Exact !', 'Bien vu !', 'Juste !', 'C’est ça !', 'Bravo !'];
  // Bonnes réponses d'affilée : on le dit à la troisième, à la cinquième, à la septième et à la dixième.
  var SUITES = { 3: 'Trois de suite !', 5: 'Cinq de suite !', 7: 'Sept de suite !', 10: 'Dix sur dix !' };
  function motGentil() {
    var n = 0;
    for (var i = jeu.i; i >= 0 && jeu.etoiles[i]; i--) n++;
    return SUITES[n] || GENTILS[(jeu.k + jeu.i) % GENTILS.length];
  }
  function question() {
    var q = jeu.questions[jeu.i], fait = jeu.repondu >= 0, juste = fait && jeu.repondu === q.bonne;
    C.titre('Question ' + (jeu.i + 1));
    var e = '';
    var n = total(jeu);
    for (var i = 0; i < jeu.questions.length; i++) e += etoile(i < n);
    var rang = C.el('div', 'lz-etoiles', e);
    rang.setAttribute('aria-label', n + (n > 1 ? ' étoiles' : ' étoile'));
    C.enHaut(rang);

    var page = C.el('div', 'lz-question');
    // Répondu : le thème laisse la place à un mot gentil, ou dit doucement que ce n'était pas ça (Tanguy, 29/12 : on
    // touchait la mauvaise, la bonne passait en vert et on croyait avoir trouvé).
    page.appendChild(juste ? C.el('span', 'lz-theme lz-juste', motGentil()) : fait ? C.el('span', 'lz-theme lz-acote', 'Ce n’était pas ça') : C.el('span', 'lz-theme', q.theme));
    page.appendChild(C.el('h2', q.q.length > 46 ? 'long' : '', q.q));
    var rep = C.el('div', 'lz-reponses' + (fait && !juste ? ' acote' : '')), premiere = false;
    // Les trois réponses à la même taille, celle de la plus longue : aucune ne se remarque. Un mot ne se coupe pas.
    var taille = q.choix.reduce(function (m, t) {
      var mot = t.split(/[\s-]+/).reduce(function (n, x) { return Math.max(n, x.length); }, 0);
      return Math.max(m, t.length > 17 || mot > 11 ? 2 : t.length > 10 || mot > 8 ? 1 : 0);
    }, 0);
    for (var c = 0; c < q.choix.length; c++) {
      (function (c) {
        var t = q.choix[c];
        var cls = 'lz-reponse' + ['', ' long', ' tres-long'][taille];
        if (jeu.retire === c) cls += ' retiree';
        else if (!premiere) { premiere = true; cls += ' premiere'; }
        if (fait && c === q.bonne) cls += ' bonne';
        else if (fait && c === jeu.repondu) cls += ' touchee';
        var dit = fait && !juste ? (c === q.bonne ? 'La bonne réponse' : c === jeu.repondu ? 'Votre réponse' : '') : '';
        if (fait && !juste && !dit) cls += ' passee';
        var b = C.el('button', cls, (dit ? '<small class="lz-dit">' + (c === q.bonne ? COCHE : CROIX) + dit + '</small>' : fait && c === q.bonne ? COCHE : '') + '<span>' + t + '</span>');
        if (jeu.retire === c) b.setAttribute('disabled', '');
        C.on(b, 'click', function () { repondre(c, b); });
        rep.appendChild(b);
      })(c);
    }
    page.appendChild(rep);
    // Une phrase à raconter, que la réponse soit bonne ou non.
    if (fait && q.plus) page.appendChild(C.el('p', 'lz-plus' + (q.plus.length > 54 ? ' deux' : ''), q.plus));
    C.corps(page);
    if (!C.surPlace()) { arriver(page, 'h2', 0); arriver(page, '.lz-reponse', 90, 140); }

    var boutons = [retour('Retour', allerParties)];
    if (fait) boutons.push(C.bouton(jeu.i + 1 < jeu.questions.length ? 'Question suivante' : 'Voir le résultat', 'plein lz-fort', suivante));
    else if (jeu.retire < 0) boutons.push(C.bouton('Aide-moi', 'lz-aide', aideMoi));
    bas(boutons);
  }

  function repondre(c, b) {
    // Déjà répondu, ou doigt encore posé de la question d'avant : ça bouge un peu, rien d'autre.
    if (jeu.repondu >= 0 || tropTot()) { C.signe(b); return; }
    jeu.repondu = c;
    jeu.etoiles[jeu.i] = c === jeu.questions[jeu.i].bonne;
    C.montrer('quiz', true);
    if (!Anime) return;
    var bonne = document.querySelector('.lz-reponse.bonne');
    Anime.arriver(document.querySelectorAll('.lz-plus'), 0, 250);
    // Pas la bonne : rien ne saute, ça ressemblerait à une réussite.
    if (!jeu.etoiles[jeu.i]) return;
    Anime.sauter(bonne);
    // L'étoile gagnée vole de la réponse jusqu'à sa place en haut.
    Anime.sauter(document.querySelector('.lz-juste'));
    Anime.voler(etoile(true), bonne, document.querySelector('.lz-etoiles .lz-etoile:nth-child(' + total(jeu) + ')'), C.vue());
  }
  function tropTot() { var d = Date.now() - dessineA; return d >= 0 && d < 400; }

  // « Aide-moi » : une mauvaise réponse s'en va, l'étoile compte quand même.
  function aideMoi() {
    if (jeu.repondu >= 0 || jeu.retire >= 0) return;
    if (tropTot()) { C.signe(this); return; }
    var q = jeu.questions[jeu.i], mauvaises = [];
    for (var c = 0; c < q.choix.length; c++) if (c !== q.bonne) mauvaises.push(c);
    jeu.retire = melanger(mauvaises)[0];
    C.montrer('quiz', true);
    var restent = document.querySelectorAll('.lz-reponse:not(.retiree)');
    if (Anime) for (c = 0; c < restent.length; c++) Anime.sauter(restent[c]);
  }

  function suivante() {
    if (jeu.repondu < 0) return;
    if (tropTot()) { C.signe(this); return; }
    if (jeu.i + 1 < jeu.questions.length) {
      jeu.i++; jeu.repondu = -1; jeu.retire = -1;
      aller('question');
      return;
    }
    var s = total(jeu), avant = score(niveau, jeu.k);
    jeu.fini = true;
    delete commencees[numero(jeu.k)];
    jeu.record = avant >= 0 && s > avant;
    if (s > avant) {
      if (!scores[niveau]) scores[niveau] = [];
      for (var i = 0; i < jeu.k; i++) if (scores[niveau][i] === undefined) scores[niveau][i] = null;
      scores[niveau][jeu.k] = s;
    }
    aller('fin');
  }

  var MOTS = { or: 'Médaille d’or !', argent: 'Médaille d’argent !', bronze: 'Médaille de bronze !' };
  // Ce qui manque pour la médaille d'au-dessus : l'envie de rejouer.
  function prochaineMedaille(s) {
    var but = s < 5 ? 5 : s < 7 ? 7 : 9, n = but - s;
    return 'Encore ' + n + (n > 1 ? ' étoiles' : ' étoile') + ' pour ' + { 5: 'le bronze', 7: 'l’argent', 9: 'l’or' }[but];
  }
  function fin() {
    var s = total(jeu), m = metal(s), k = jeu.k;
    C.titre('Quiz');
    var carte = C.el('div', 'lz-carte lz-fin');
    var pluie = C.el('span', 'lz-confettis');
    carte.appendChild(pluie);
    carte.appendChild(C.el('span', 'lz-prix', m ? medaille(m) : etoile(true)));
    carte.appendChild(C.el('span', 'lz-bravo', m ? MOTS[m] : 'Partie terminée'));
    var gagnees = '';
    for (var g = 0; g < jeu.questions.length; g++) gagnees += etoile(g < s);
    carte.appendChild(C.el('span', 'lz-gagnees', gagnees));
    carte.appendChild(C.el('span', 'lz-score', s + '<small> sur ' + jeu.questions.length + '</small>'));
    if (jeu.record) carte.appendChild(C.el('span', 'lz-record', 'Nouveau record !'));
    else if (score(niveau, k) > s) carte.appendChild(C.el('span', 'lz-record', 'Meilleur score : ' + score(niveau, k)));
    else if (s < 9) carte.appendChild(C.el('span', 'lz-record', prochaineMedaille(s)));
    C.corps(carte);
    if (Anime) {
      // Une médaille se fête : beaucoup de confettis pour l'or, quelques-uns pour l'argent et le bronze.
      if (m) Anime.confettis(pluie, m === 'or' ? 34 : 14, true);
      // Les étoiles gagnées se comptent une par une, puis la médaille tombe.
      var compte = 200 + s * 70;
      arriver(carte, '.lz-gagnees .pleine', 70, 150);
      Anime.jouer(carte.querySelector('.lz-prix'), [{ transform: 'translateY(-60vmin) rotate(-25deg)' }, { transform: 'none' }], { duration: 600, delay: compte, easing: 'cubic-bezier(.3,1.35,.5,1)', fill: 'backwards' });
      arriver(carte, '.lz-bravo, .lz-score, .lz-record', 100, compte + 200);
    }
    var boutons = [retour('Retour', allerParties), C.bouton('Rejouer', 'lz-rejouer', function () { if (tropTot()) { C.signe(this); return; } commencer(k, true); })];
    if (k + 1 < window.PapoteQuestions.parties) boutons.push(C.bouton('Partie suivante', 'plein lz-fort', function () { if (tropTot()) { C.signe(this); return; } commencer(k + 1); }));
    bas(boutons);
  }

  var ECRANS = { loisirs: menu, meteo: meteo, ville: maVille, quiz: quiz };
  if (window.PapoteDefi) ECRANS.defi = window.PapoteDefi.dessiner; // defi.js
  if (Journal) { ECRANS.journal = Journal.ecrans.journal; ECRANS.histoire = Journal.ecrans.histoire; }
  window.PapoteLoisirs = {
    init: function (cadre) {
      C = cadre;
      reprendre();
      if (window.PapoteDefi) window.PapoteDefi.init(cadre);
      if (Journal) Journal.init(cadre, { retour: retour, bas: bas, arriver: arriver });
    },
    connait: function (ecran) { return !!ECRANS[ecran]; },
    dessiner: function (ecran) { ECRANS[ecran](); },
    // Une partie de quiz ou un exercice du défi est ouvert : un appel passé, on y revient.
    enCours: function (ecran) { return ecran === 'quiz' ? enCours() : ecran === 'defi' && !!window.PapoteDefi && window.PapoteDefi.enCours(); },
    // Pour les essais (android/tests/loisirs.test.js)
    etatQuiz: function () { return { etape: etape, niveau: niveau, question: jeu ? jeu.i + 1 : 0, etoiles: jeu ? total(jeu) : 0, bonne: jeu ? jeu.questions[jeu.i].bonne : -1 }; }
  };
})();
