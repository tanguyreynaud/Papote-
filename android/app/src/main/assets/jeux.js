/*
 * Jeux de la tablette (07/12) : Les paires, Mots mêlés, Solitaire.
 * Allumés par la famille (families/{fid}.options.jeux = { paires, mots, solitaire }), éteints sans réglage.
 * Tout se passe dans la page, sans internet : rien n'est téléchargé (forfait SIM), les paires reprennent les
 * photos déjà enregistrées dans la tablette.
 * Règles de Tanguy : ni chrono, ni score, jamais « perdu » ; un toucher a toujours un effet visible ; « Accueil »
 * toujours là ; la partie en cours est gardée quand un appel, un envoi ou l'accueil passe devant.
 * Écrit comme tablette.js (ES5, pas de grid) ; tablette.js ouvre la vue et lui donne les photos (PapoteJeux).
 */
(function () {
  'use strict';

  var vue = null;        // <section id="view-jeux">
  var hote = {};         // { photos: function () -> adresses, accueil: function () }
  var permis = {};       // jeux allumés par la famille
  var enAttente = null;  // réglage arrivé pendant qu'on joue : appliqué à la prochaine ouverture
  var ecran = 'menu';    // 'menu' ou l'identifiant d'un jeu
  var parties = {};      // partie en cours de chaque jeu, gardée tant que la page vit
  var titreEl, aideEl, corps, bas, question;
  var aideTimer = null;

  var JEUX = [
    { id: 'paires', nom: 'Les paires', mot: 'Avec les photos de la famille' },
    { id: 'mots', nom: 'Mots mêlés', mot: 'Des mots à retrouver' },
    { id: 'solitaire', nom: 'Solitaire', mot: 'Le jeu de cartes' }
  ];

  var MAISON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"/></svg>';

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function on(e, ev, fn) { e.addEventListener(ev, fn, false); }
  function alea(n) { return Math.floor(Math.random() * n); }
  function melanger(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = alea(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function bouton(texte, cls, fn) {
    var b = el('button', 'jx-btn' + (cls ? ' ' + cls : ''), texte);
    on(b, 'click', fn);
    return b;
  }
  // Un toucher qui ne change rien se voit quand même : l'élément bouge un court instant.
  function signe(e, cls) {
    cls = cls || 'jx-signe';
    e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls);
  }
  function aide(texte, passager) {
    clearTimeout(aideTimer);
    if (aideEl.textContent !== texte) aideEl.textContent = texte;
    if (passager) aideTimer = setTimeout(function () { var j = jeuCourant(); if (j) aide(j.aide()); }, 3500);
  }
  function listePermis() {
    var out = [];
    for (var i = 0; i < JEUX.length; i++) if (permis[JEUX[i].id]) out.push(JEUX[i]);
    return out;
  }

  // ---------- Cadre commun : titre, aide, jeu, boutons du bas ----------

  function construire() {
    vue.innerHTML = '';
    var haut = el('div', 'jx-haut');
    titreEl = el('h1', 'jx-titre');
    aideEl = el('p', 'jx-aide');
    aideEl.setAttribute('aria-live', 'polite');
    haut.appendChild(titreEl); haut.appendChild(aideEl);
    corps = el('div', 'jx-corps');
    bas = el('div', 'jx-bas');
    question = el('div', 'jx-question');
    question.setAttribute('hidden', '');
    vue.appendChild(haut); vue.appendChild(corps); vue.appendChild(bas); vue.appendChild(question);
  }

  // « Accueil » reste le même bouton d'un écran à l'autre (il ne clignote pas) ; les autres arrivent en fondu.
  var accueilBtn = null;
  function boutonsDuBas(jeu) {
    if (!accueilBtn || accueilBtn.parentNode !== bas) {
      bas.innerHTML = '';
      accueilBtn = bouton(MAISON + '<span>Accueil</span>', '', function () { hote.accueil(); });
      bas.appendChild(accueilBtn);
    }
    while (bas.lastChild && bas.lastChild !== accueilBtn) bas.removeChild(bas.lastChild);
    if (!jeu) return;
    var ajoute = function (b) { b.className += ' jx-entre'; bas.appendChild(b); };
    if (listePermis().length > 1) ajoute(bouton('Changer de jeu', '', function () { montrer('menu'); }));
    ajoute(bouton('Autre partie', 'jx-autre', function () {
      var p = parties[jeu.id];
      // Partie commencée et pas finie : on demande avant de l'effacer (un toucher de trop ne perd rien).
      if (p && p.commence && !p.fini) demander('Commencer une autre partie ?', 'Non, continuer', 'Oui', function () { nouvelle(jeu.id); });
      else nouvelle(jeu.id);
    }));
  }

  function demander(texte, non, oui, fn) {
    question.innerHTML = '';
    var carton = el('div', 'jx-carton');
    carton.appendChild(el('p', 'jx-carton-texte', texte));
    var choix = el('div', 'jx-choix');
    choix.appendChild(bouton(non, '', fermerQuestion));
    choix.appendChild(bouton(oui, 'plein', function () { fermerQuestion(); fn(); }));
    carton.appendChild(choix);
    question.appendChild(carton);
    question.removeAttribute('hidden');
    signe(question, 'jx-entre');
  }
  function fermerQuestion() { question.setAttribute('hidden', ''); }

  function jeuCourant() { return ecran === 'menu' ? null : MOTEURS[ecran]; }

  function montrer(quoi) {
    fermerQuestion();
    clearTimeout(aideTimer);
    if (quoi !== 'menu' && !permis[quoi]) quoi = 'menu';
    var liste = listePermis();
    // Un seul jeu allumé : pas d'écran de choix, on y va tout droit.
    if (quoi === 'menu' && liste.length === 1) quoi = liste[0].id;
    ecran = quoi;
    vue.className = 'view jeux jx-' + quoi;
    corps.innerHTML = '';
    if (quoi === 'menu') { menu(liste); signe(corps, 'jx-entre'); return; }
    var infos = null;
    for (var i = 0; i < JEUX.length; i++) if (JEUX[i].id === quoi) infos = JEUX[i];
    titreEl.textContent = infos.nom;
    boutonsDuBas(infos);
    if (!parties[quoi] || MOTEURS[quoi].perime(parties[quoi])) parties[quoi] = MOTEURS[quoi].creer();
    MOTEURS[quoi].dessiner(parties[quoi]);
    aide(MOTEURS[quoi].aide());
    marquerFin(parties[quoi]);
    signe(corps, 'jx-entre');
  }

  function nouvelle(id) {
    parties[id] = MOTEURS[id].creer();
    if (ecran === id) montrer(id);
  }

  // Partie finie : « Autre partie » passe en bleu plein, c'est la suite naturelle.
  function marquerFin(p) {
    var b = bas.querySelector('.jx-autre');
    if (b) b.classList[p && p.fini ? 'add' : 'remove']('plein');
  }

  function menu(liste) {
    titreEl.textContent = 'Jeux';
    aide('Touchez un jeu pour commencer');
    boutonsDuBas(null);
    var rang = el('div', 'jx-tuiles');
    var photos = hote.photos ? hote.photos() : [];
    for (var i = 0; i < liste.length; i++) {
      (function (j) {
        var t = el('button', 'jx-tuile');
        t.setAttribute('data-jeu', j.id);
        t.appendChild(el('span', 'jx-dessin', dessinDuMenu(j.id, photos)));
        t.appendChild(el('span', 'jx-nom', j.nom));
        t.appendChild(el('span', 'jx-mot', j.id === 'paires' && !photos.length ? 'Des dessins à retrouver' : j.mot));
        on(t, 'click', function () { montrer(j.id); });
        rang.appendChild(t);
      })(liste[i]);
    }
    corps.appendChild(rang);
  }

  function dessinDuMenu(id, photos) {
    if (id === 'paires') {
      var face = photos.length ? '<i style="background-image:url(\'' + photos[0] + '\')"></i>' : '<i class="jx-motif">' + MOTIFS[0] + '</i>';
      return '<span class="jx-mini-cartes">' + face + '<i class="jx-mini-dos"></i>' + face + '</span>';
    }
    if (id === 'mots') {
      var l = 'SOLEILAMOURTJARDINEPCHATO', h = '<span class="jx-mini-grille">';
      for (var i = 0; i < 25; i++) h += '<i' + (i >= 5 && i <= 9 ? ' class="t' + (i === 5 ? ' t1' : i === 9 ? ' t2' : '') + '"' : '') + '>' + l.charAt(i) + '</i>';
      return h + '</span>';
    }
    return '<span class="jx-mini-sol"><i>7' + enseigne(0) + '</i><i class="rouge">6' + enseigne(1) + '</i><i>5' + enseigne(3) + '</i></span>';
  }

  // ---------- Les paires ----------

  // Sans assez de photos dans la tablette : six dessins simples à la place.
  var MOTIFS = [
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#f59e0b"/><path stroke="#f59e0b" stroke-width="2" stroke-linecap="round" d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
    '<svg viewBox="0 0 24 24"><path fill="#e11d48" d="M12 21s-7.5-4.6-9.6-9C.9 8.8 2.6 5 6.3 4.6 8.6 4.4 10.4 5.6 12 7.6c1.6-2 3.4-3.2 5.7-3 3.7.4 5.4 4.2 3.9 7.4C19.5 16.4 12 21 12 21z"/></svg>',
    '<svg viewBox="0 0 24 24"><path fill="#4f46e5" d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>',
    '<svg viewBox="0 0 24 24"><path fill="#15803d" d="M12 2c4 3 6 6.5 6 10a6 6 0 0 1-5 5.9V22h-2v-4.1A6 6 0 0 1 6 12c0-3.5 2-7 6-10z"/></svg>',
    '<svg viewBox="0 0 24 24"><path fill="#b45309" d="M12 3 2 11.5h3V21h14v-9.5h3z"/><path fill="#fff" d="M10 14h4v7h-4z"/></svg>',
    '<svg viewBox="0 0 24 24"><path fill="#0891b2" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>'
  ];

  var Paires = {
    aide: function () {
      var p = parties.paires;
      if (p && p.fini) return 'Bravo ! Toutes les paires sont trouvées.';
      return p && p.dessins ? 'Touchez deux cartes pour retrouver le même dessin' : 'Touchez deux cartes pour retrouver la même photo';
    },
    perime: function () { return false; },
    creer: function () {
      var photos = melanger((hote.photos ? hote.photos() : []).slice(0, 40)).slice(0, 6);
      var dessins = photos.length < 6;
      var cartes = [];
      for (var i = 0; i < 6; i++) {
        for (var k = 0; k < 2; k++) cartes.push({ cle: i, image: dessins ? '' : photos[i], motif: dessins ? MOTIFS[i] : '', etat: 'dos' });
      }
      return { cartes: melanger(cartes), ouvertes: [], dessins: dessins, timer: null, commence: false, fini: false };
    },
    dessiner: function (p) {
      var plateau = el('div', 'jx-plateau');
      p.els = [];
      for (var i = 0; i < p.cartes.length; i++) {
        (function (i) {
          var c = p.cartes[i];
          var b = el('button', 'jx-carte ' + c.etat);
          b.setAttribute('aria-label', 'Carte ' + (i + 1));
          b.appendChild(el('span', 'jx-dos'));
          var face = el('span', 'jx-face', c.motif);
          if (c.image) face.style.backgroundImage = 'url(\'' + c.image + '\')';
          b.appendChild(face);
          on(b, 'click', function () { Paires.toucher(p, i); });
          p.els.push(b);
          plateau.appendChild(b);
        })(i);
      }
      corps.appendChild(plateau);
    },
    etat: function (p, i, etat) { p.cartes[i].etat = etat; p.els[i].className = 'jx-carte ' + etat; },
    refermer: function (p) {
      clearTimeout(p.timer); p.timer = null;
      for (var k = 0; k < p.ouvertes.length; k++) Paires.etat(p, p.ouvertes[k], 'dos');
      p.ouvertes = [];
    },
    toucher: function (p, i) {
      var c = p.cartes[i];
      // Carte déjà retournée ou déjà trouvée : elle bouge un peu, rien d'autre.
      if (c.etat !== 'dos') { signe(p.els[i]); return; }
      // Deux cartes différentes encore visibles : elles se referment tout de suite, sans faire attendre.
      if (p.ouvertes.length === 2) Paires.refermer(p);
      p.commence = true;
      Paires.etat(p, i, 'vue');
      p.ouvertes.push(i);
      if (p.ouvertes.length < 2) return;
      var a = p.ouvertes[0], b = p.ouvertes[1];
      if (p.cartes[a].cle === p.cartes[b].cle) {
        Paires.etat(p, a, 'trouvee'); Paires.etat(p, b, 'trouvee');
        p.ouvertes = [];
        var reste = 0;
        for (var k = 0; k < p.cartes.length; k++) if (p.cartes[k].etat !== 'trouvee') reste++;
        if (!reste) { p.fini = true; aide(Paires.aide()); marquerFin(p); }
      } else {
        // Le temps de bien regarder les deux photos, puis elles se retournent.
        p.timer = setTimeout(function () { Paires.refermer(p); }, 2500);
      }
    }
  };

  // ---------- Mots mêlés ----------

  // Mots sans accent, de 3 à 8 lettres (la grille fait 9 lettres sur 7).
  var THEMES = [
    ['le jardin', 'ROSE TULIPE ARBRE HERBE FLEUR RATEAU POTAGER TOMATE SALADE BANC HAIE LILAS PERSIL RADIS'],
    ['la cuisine', 'FOUR TARTE SOUPE BEURRE FARINE SUCRE POIVRE TASSE BOL COUTEAU PAIN SEL LAIT MIEL'],
    ['les animaux', 'CHAT CHIEN LAPIN POULE VACHE CHEVAL MOUTON CANARD RENARD OISEAU SOURIS COCHON CERF HIBOU'],
    ['la mer', 'PLAGE SABLE VAGUE BATEAU PHARE CRABE MOUETTE PORT VOILE DUNE ALGUE GALET SOLEIL'],
    ['les fruits', 'POMME POIRE CERISE FRAISE RAISIN ORANGE CITRON PRUNE FIGUE MELON ABRICOT BANANE NOIX KIWI'],
    ['la maison', 'PORTE TABLE CHAISE LAMPE TAPIS RIDEAU SALON CHAMBRE BALCON MIROIR HORLOGE ARMOIRE TOIT VOLET'],
    ['la famille', 'MAMIE PAPI ENFANT COUSIN ONCLE TANTE FILLE FILS MAMAN PAPA NEVEU PARRAIN MARI BISOU AMOUR'],
    ['la montagne', 'NEIGE SAPIN CHALET SOMMET LAC SENTIER ROCHER SKI LUGE MARMOTTE TORRENT ALPAGE COL CHAMOIS GLACIER'],
    ['les saisons', 'HIVER AUTOMNE NEIGE PLUIE SOLEIL VENT ORAGE NUAGE FEUILLE FLEUR GIVRE CHALEUR BRUME MOISSON']
  ];
  var COLS = 9, RANGS = 7, NB_MOTS = 7;
  var SENS = [[0, 1], [1, 0], [1, 1]]; // de gauche à droite, de haut en bas, en biais vers le bas : jamais à l'envers
  var REMPLISSAGE = 'AAAEEEEIIOOUULNRSTTCDMPBGV';
  var dernierTheme = -1;

  function grilleDeMots(mots) {
    for (var essai = 0; essai < 40; essai++) {
      var g = [], places = [], ok = true;
      for (var i = 0; i < COLS * RANGS; i++) g.push('');
      for (var m = 0; m < mots.length && ok; m++) {
        var mot = mots[m], pose = false;
        for (var t = 0; t < 300 && !pose; t++) {
          var s = SENS[alea(SENS.length)];
          var r0 = alea(RANGS - s[0] * (mot.length - 1)), c0 = alea(COLS - s[1] * (mot.length - 1));
          if (RANGS - s[0] * (mot.length - 1) <= 0 || COLS - s[1] * (mot.length - 1) <= 0) continue;
          var cases = [], libre = true;
          for (var k = 0; k < mot.length; k++) {
            var idx = (r0 + s[0] * k) * COLS + c0 + s[1] * k;
            if (g[idx] && g[idx] !== mot.charAt(k)) { libre = false; break; }
            cases.push(idx);
          }
          if (!libre) continue;
          for (k = 0; k < mot.length; k++) g[cases[k]] = mot.charAt(k);
          places.push({ mot: mot, cases: cases, trouve: false });
          pose = true;
        }
        if (!pose) ok = false;
      }
      if (!ok) continue;
      for (i = 0; i < g.length; i++) if (!g[i]) g[i] = REMPLISSAGE.charAt(alea(REMPLISSAGE.length));
      return { lettres: g, places: places };
    }
    return null;
  }

  var Mots = {
    aide: function () {
      var p = parties.mots;
      if (p && p.fini) return 'Bravo ! Tous les mots sont trouvés.';
      return 'Touchez la première lettre d’un mot, puis sa dernière lettre';
    },
    perime: function () { return false; },
    creer: function () {
      var t;
      do { t = alea(THEMES.length); } while (t === dernierTheme && THEMES.length > 1);
      dernierTheme = t;
      var tous = melanger(THEMES[t][1].split(' ')), mots = [];
      for (var i = 0; i < tous.length && mots.length < NB_MOTS; i++) if (tous[i].length <= RANGS && mots.indexOf(tous[i]) < 0) mots.push(tous[i]);
      // Un mot de 8 lettres au plus par grille (il ne tient qu'en largeur).
      for (i = 0; i < tous.length; i++) if (tous[i].length === 8) { mots[0] = tous[i]; break; }
      mots.sort(function (a, b) { return b.length - a.length; });
      var g = grilleDeMots(mots) || grilleDeMots(mots.slice(0, 5));
      return { theme: THEMES[t][0], lettres: g.lettres, places: g.places, debut: -1, couleur: 0, commence: false, fini: false };
    },
    dessiner: function (p) {
      var zone = el('div', 'jx-mots');
      var grille = el('div', 'jx-grille');
      p.cases = [];
      for (var r = 0; r < RANGS; r++) {
        var rang = el('div', 'jx-rang');
        for (var c = 0; c < COLS; c++) {
          var i = r * COLS + c;
          var b = el('button', 'jx-case', p.lettres[i]);
          b.setAttribute('data-i', String(i));
          p.cases.push(b);
          rang.appendChild(b);
        }
        grille.appendChild(rang);
      }
      var cote = el('div', 'jx-liste');
      cote.appendChild(el('p', 'jx-theme', 'Thème : ' + p.theme));
      p.items = [];
      var liste = p.places.slice().sort(function (a, b) { return a.mot < b.mot ? -1 : 1; });
      for (var k = 0; k < liste.length; k++) {
        var li = el('p', 'jx-mot-a-trouver', liste[k].mot);
        liste[k].item = li;
        cote.appendChild(li);
      }
      zone.appendChild(grille); zone.appendChild(cote);
      corps.appendChild(zone);
      // Mots déjà trouvés (partie reprise).
      for (k = 0; k < p.places.length; k++) if (p.places[k].trouve) Mots.peindre(p, p.places[k], p.places[k].teinte);
      if (p.debut >= 0) p.cases[p.debut].classList.add('debut');
      Mots.ecouter(p, grille);
    },
    peindre: function (p, place, n) {
      for (var k = 0; k < place.cases.length; k++) p.cases[place.cases[k]].className = 'jx-case trouve c' + (n % 5);
      place.item.className = 'jx-mot-a-trouver trouve';
    },
    ecouter: function (p, grille) {
      var depart = -1, sansClic = 0;
      function caseDe(cible) {
        while (cible && cible !== grille) {
          if (cible.getAttribute && cible.getAttribute('data-i') != null) return +cible.getAttribute('data-i');
          cible = cible.parentNode;
        }
        return -1;
      }
      on(grille, 'click', function (e) {
        if (Date.now() < sansClic) return;
        var i = caseDe(e.target);
        if (i >= 0) Mots.toucher(p, i);
      });
      // Doigt glissé d'une lettre à une autre : compte comme « première puis dernière lettre ».
      on(grille, 'touchstart', function (e) { depart = caseDe(e.target); });
      on(grille, 'touchend', function (e) {
        var t = e.changedTouches && e.changedTouches[0];
        var fin = t ? caseDe(document.elementFromPoint(t.clientX, t.clientY)) : -1;
        if (depart >= 0 && fin >= 0 && fin !== depart) {
          sansClic = Date.now() + 500;
          if (p.debut >= 0) Mots.choisirDebut(p, -1);
          Mots.toucher(p, depart); Mots.toucher(p, fin);
        }
        depart = -1;
      });
    },
    choisirDebut: function (p, i) {
      if (p.debut >= 0) p.cases[p.debut].classList.remove('debut');
      p.debut = i;
      if (i >= 0) { p.cases[i].classList.add('debut'); signe(p.cases[i]); }
    },
    // Les cases de a à b quand elles sont sur une même ligne (droite, debout ou en biais), sinon null.
    ligne: function (a, b) {
      var ra = Math.floor(a / COLS), ca = a % COLS, rb = Math.floor(b / COLS), cb = b % COLS;
      var dr = rb - ra, dc = cb - ca, n = Math.max(Math.abs(dr), Math.abs(dc));
      if (!n || (dr && dc && Math.abs(dr) !== Math.abs(dc))) return null;
      var out = [];
      for (var k = 0; k <= n; k++) out.push((ra + (dr / n) * k) * COLS + ca + (dc / n) * k);
      return out;
    },
    toucher: function (p, i) {
      if (p.fini) { signe(p.cases[i]); return; }
      if (p.debut < 0) { Mots.choisirDebut(p, i); return; }
      if (p.debut === i) { Mots.choisirDebut(p, -1); signe(p.cases[i]); return; }
      // Les lettres de la première touchée à celle-ci, si elles sont alignées, forment-elles un mot de la liste ?
      // Dans un sens ou dans l'autre, et où que soit le mot : s'il apparaît deux fois par hasard, les deux comptent.
      var cases = Mots.ligne(p.debut, i);
      if (cases) {
        var lu = '', envers = '';
        for (var c = 0; c < cases.length; c++) { lu += p.lettres[cases[c]]; envers = p.lettres[cases[c]] + envers; }
        for (var k = 0; k < p.places.length; k++) {
          var pl = p.places[k];
          if (pl.trouve || (pl.mot !== lu && pl.mot !== envers)) continue;
          pl.trouve = true; pl.cases = cases; p.commence = true;
          Mots.choisirDebut(p, -1);
          pl.teinte = p.couleur++;
          Mots.peindre(p, pl, pl.teinte);
          var reste = 0;
          for (var m = 0; m < p.places.length; m++) if (!p.places[m].trouve) reste++;
          if (!reste) { p.fini = true; aide(Mots.aide()); marquerFin(p); }
          return;
        }
      }
      // Pas un mot : la lettre touchée devient la nouvelle première lettre (rien à annuler).
      Mots.choisirDebut(p, i);
    }
  };

  // ---------- Solitaire ----------

  var ENSEIGNES = [
    'M12 2C9 6.5 3.5 9.5 3.5 14a4.2 4.2 0 0 0 7.3 2.8C10.6 18.8 10 20.5 8.5 22h7c-1.5-1.5-2.1-3.2-2.3-5.2A4.2 4.2 0 0 0 20.5 14C20.5 9.5 15 6.5 12 2z',
    'M12 21s-7.5-4.6-9.6-9C.9 8.8 2.6 5 6.3 4.6 8.6 4.4 10.4 5.6 12 7.6c1.6-2 3.4-3.2 5.7-3 3.7.4 5.4 4.2 3.9 7.4C19.5 16.4 12 21 12 21z',
    'M12 2l8 10-8 10-8-10z',
    'M12 2.5a4 4 0 0 1 3.6 5.8A4 4 0 1 1 13 15.3c.2 2.6.9 4.7 2.5 6.7h-7c1.6-2 2.3-4.1 2.5-6.7A4 4 0 1 1 8.4 8.3 4 4 0 0 1 12 2.5z'
  ];
  var VALEURS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R'];
  // Noms lus par un lecteur d'écran (chaque bouton du jeu a un nom).
  var NOMS_ENS = ['pique', 'cœur', 'carreau', 'trèfle'];
  var NOMS_VAL = ['', 'As', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valet', 'Dame', 'Roi'];
  function nomPlace(n) {
    if (n === 'talon') return 'Tirer une carte';
    if (n === 'vues') return 'Cartes tirées';
    return n.charAt(0) === 'f' ? 'Famille de ' + NOMS_ENS[+n.charAt(1)] : 'Colonne ' + (+n.charAt(1) + 1);
  }
  function enseigne(c) { return '<svg class="jx-ens" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="' + ENSEIGNES[c] + '"/></svg>'; }
  function rouge(c) { return c === 1 || c === 2; }

  var Sol = {
    aide: function () {
      var p = parties.solitaire;
      if (p && p.fini) return 'Bravo ! C’est gagné.';
      return 'Touchez une carte : elle se range toute seule';
    },
    perime: function () { return false; },
    creer: function () {
      var jeu = [];
      for (var c = 0; c < 4; c++) for (var v = 1; v <= 13; v++) jeu.push({ c: c, v: v, ouv: false });
      melanger(jeu);
      var tab = [];
      for (var i = 0; i < 7; i++) {
        var col = [];
        for (var k = 0; k <= i; k++) { var carte = jeu.pop(); carte.ouv = k === i; col.push(carte); }
        tab.push(col);
      }
      return { talon: jeu, vues: [], fond: [[], [], [], []], tab: tab, commence: false, fini: false, els: {}, auto: null };
    },
    dessiner: function (p) {
      var tapis = el('div', 'jx-tapis');
      p.tapis = tapis; p.els = {}; p.cases = {};
      corps.appendChild(tapis);
      // Emplacements : talon, cartes retournées, quatre familles, sept colonnes.
      var noms = ['talon', 'vues', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];
      for (var i = 0; i < noms.length; i++) {
        var e = el('button', 'jx-place jx-place-' + noms[i].charAt(0), noms[i].charAt(0) === 'f' ? enseigne(+noms[i].charAt(1)) : '');
        if (noms[i].charAt(0) === 'f' && rouge(+noms[i].charAt(1))) e.className += ' rouge';
        e.setAttribute('data-place', noms[i]);
        e.setAttribute('aria-label', nomPlace(noms[i]));
        p.cases[noms[i]] = e;
        tapis.appendChild(e);
      }
      on(p.cases.talon, 'click', function () { Sol.piocher(p); });
      var vides = ['vues', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];
      for (i = 0; i < vides.length; i++) (function (e) { on(e, 'click', function () { signe(e); }); })(p.cases[vides[i]]);
      var toutes = p.talon.concat(p.vues);
      for (i = 0; i < 4; i++) toutes = toutes.concat(p.fond[i]);
      for (i = 0; i < 7; i++) toutes = toutes.concat(p.tab[i]);
      for (i = 0; i < toutes.length; i++) (function (carte) {
        var b = el('button', 'jx-jeu-carte' + (rouge(carte.c) ? ' rouge' : ''),
          '<span class="jx-coin">' + VALEURS[carte.v] + enseigne(carte.c) + '</span><span class="jx-centre">' + enseigne(carte.c) + '</span>');
        b.setAttribute('data-carte', VALEURS[carte.v] + '-' + carte.c);
        on(b, 'click', function () { Sol.toucher(p, carte); });
        p.els[carte.c + '-' + carte.v] = b;
        tapis.appendChild(b);
      })(toutes[i]);
      Sol.placer(p, true);
      if (p.autoEnCours) Sol.finirSeul(p);
    },
    // Chaque carte est posée à sa place ; les cartes qui bougent glissent (rien de brusque).
    placer: function (p, sansGlisser) {
      var W = p.tapis.clientWidth, H = p.tapis.clientHeight;
      if (!W || !H) return;
      var pas = W / 7, w = Math.floor(pas * 0.86), h = Math.min(Math.floor(w * 1.36), Math.floor(H * 0.3));
      var marge = (pas - w) / 2, hautTab = h + Math.floor(H * 0.04), z = 1;
      p.tapis.classList[sansGlisser ? 'add' : 'remove']('jx-sans-glisser');
      function poser(e, x, y) {
        e.style.width = w + 'px'; e.style.height = h + 'px';
        e.style.left = Math.round(x) + 'px'; e.style.top = Math.round(y) + 'px';
      }
      function carte(c, x, y, cliquable) {
        var e = p.els[c.c + '-' + c.v];
        poser(e, x, y);
        e.style.zIndex = String(z++);
        e.style.fontSize = Math.round(h * 0.27) + 'px';
        var cls = 'jx-jeu-carte' + (rouge(c.c) ? ' rouge' : '') + (c.ouv ? '' : ' dos');
        if (e.className.replace(/ jx-signe| jx-non/g, '') !== cls) e.className = cls;
        var nom = c.ouv ? NOMS_VAL[c.v] + ' de ' + NOMS_ENS[c.c] : 'Carte cachée';
        if (e.getAttribute('aria-label') !== nom) e.setAttribute('aria-label', nom);
        e.style.pointerEvents = cliquable ? 'auto' : 'none';
      }
      var x = function (col) { return col * pas + marge; };
      poser(p.cases.talon, x(0), 0); poser(p.cases.vues, x(1), 0);
      p.cases.talon.className = 'jx-place jx-place-t' + (p.talon.length ? ' plein' : p.vues.length ? ' retour' : ' vide');
      var i, k;
      for (i = 0; i < p.talon.length; i++) { p.talon[i].ouv = false; carte(p.talon[i], x(0), 0, false); }
      for (i = 0; i < p.vues.length; i++) { p.vues[i].ouv = true; carte(p.vues[i], x(1), 0, i === p.vues.length - 1); }
      for (i = 0; i < 4; i++) {
        poser(p.cases['f' + i], x(3 + i), 0);
        for (k = 0; k < p.fond[i].length; k++) carte(p.fond[i][k], x(3 + i), 0, k === p.fond[i].length - 1);
      }
      for (i = 0; i < 7; i++) {
        poser(p.cases['t' + i], x(i), hautTab);
        var col = p.tab[i], fermees = 0;
        for (k = 0; k < col.length; k++) if (!col[k].ouv) fermees++;
        var ouvertes = col.length - fermees;
        var dFerme = h * 0.13, dOuvert = h * 0.3;
        // Longue colonne : les cartes se serrent pour tenir dans l'écran.
        var place = H - hautTab - h;
        var besoin = fermees * dFerme + Math.max(0, ouvertes - 1) * dOuvert;
        if (besoin > place && ouvertes > 1) dOuvert = Math.max(h * 0.16, (place - fermees * dFerme) / (ouvertes - 1));
        var y = hautTab;
        for (k = 0; k < col.length; k++) { carte(col[k], x(i), y, true); y += col[k].ouv ? dOuvert : dFerme; }
      }
    },
    piocher: function (p) {
      if (p.fini) { signe(p.cases.talon); return; }
      if (p.talon.length) { var c = p.talon.pop(); c.ouv = true; p.vues.push(c); p.commence = true; }
      else if (p.vues.length) { while (p.vues.length) { var d = p.vues.pop(); d.ouv = false; p.talon.push(d); } }
      else { signe(p.cases.talon); return; }
      Sol.placer(p);
    },
    vaSurFamille: function (p, c) { return p.fond[c.c].length === c.v - 1; },
    vaSurColonne: function (col, c) {
      if (!col.length) return c.v === 13;
      var d = col[col.length - 1];
      return d.ouv && rouge(d.c) !== rouge(c.c) && d.v === c.v + 1;
    },
    refus: function (p, c) {
      signe(p.els[c.c + '-' + c.v], 'jx-non');
      aide('Cette carte ne peut pas bouger pour le moment', true);
    },
    toucher: function (p, c) {
      if (p.fini || p.autoEnCours) { signe(p.els[c.c + '-' + c.v]); return; }
      var i, k, source = null, rang = -1;
      if (p.vues.length && p.vues[p.vues.length - 1] === c) source = p.vues;
      for (i = 0; i < 7 && !source; i++) { k = p.tab[i].indexOf(c); if (k >= 0) { source = p.tab[i]; rang = k; } }
      if (!source) { signe(p.els[c.c + '-' + c.v]); return; } // carte déjà rangée dans sa famille
      if (!c.ouv) { Sol.refus(p, c); return; }
      var paquet = source === p.vues ? [c] : source.slice(rang);
      var cible = null;
      if (paquet.length === 1 && Sol.vaSurFamille(p, c)) cible = p.fond[c.c];
      // D'abord une colonne qui a déjà des cartes, ensuite une colonne vide (pour un roi qui n'est pas déjà en bas).
      for (i = 0; i < 7 && !cible; i++) if (p.tab[i] !== source && p.tab[i].length && Sol.vaSurColonne(p.tab[i], c)) cible = p.tab[i];
      for (i = 0; i < 7 && !cible; i++) if (p.tab[i] !== source && !p.tab[i].length && c.v === 13 && (source === p.vues || rang > 0)) cible = p.tab[i];
      if (!cible) { Sol.refus(p, c); return; }
      source.splice(source.length - paquet.length, paquet.length);
      for (k = 0; k < paquet.length; k++) cible.push(paquet[k]);
      if (source !== p.vues && source.length) source[source.length - 1].ouv = true;
      p.commence = true;
      Sol.placer(p);
      Sol.suite(p);
    },
    suite: function (p) {
      var rangees = 0, i, k, cachees = 0;
      for (i = 0; i < 4; i++) rangees += p.fond[i].length;
      if (rangees === 52) { p.fini = true; p.autoEnCours = false; aide(Sol.aide()); marquerFin(p); return; }
      // Plus rien de caché et plus de talon : la partie est gagnée, les cartes finissent de se ranger seules.
      for (i = 0; i < 7; i++) for (k = 0; k < p.tab[i].length; k++) if (!p.tab[i][k].ouv) cachees++;
      if (!cachees && !p.talon.length && !p.vues.length && !p.autoEnCours) Sol.finirSeul(p);
    },
    finirSeul: function (p) {
      p.autoEnCours = true;
      clearInterval(p.auto);
      p.auto = setInterval(function () {
        if (parties.solitaire !== p || p.fini) { clearInterval(p.auto); return; }
        for (var i = 0; i < 7; i++) {
          var col = p.tab[i], c = col[col.length - 1];
          if (c && Sol.vaSurFamille(p, c)) { col.pop(); p.fond[c.c].push(c); if (ecran === 'solitaire') Sol.placer(p); Sol.suite(p); return; }
        }
        clearInterval(p.auto); p.autoEnCours = false;
      }, 260);
    }
  };

  var MOTEURS = { paires: Paires, mots: Mots, solitaire: Sol };

  // ---------- Ce que tablette.js appelle ----------

  function appliquer(o) {
    permis = {};
    for (var i = 0; i < JEUX.length; i++) if (o && o[JEUX[i].id]) permis[JEUX[i].id] = true;
  }

  window.PapoteJeux = {
    init: function (element, h) { vue = element; hote = h || {}; construire(); },
    // Réglage de la famille. Pendant qu'on joue, rien ne change à l'écran : il s'applique à la prochaine ouverture.
    regler: function (o, visible) {
      if (visible) { enAttente = o || {}; return; }
      enAttente = null;
      appliquer(o);
    },
    disponible: function () { return !!vue && listePermis().length > 0; },
    // Ouvre la vue (déjà affichée par tablette.js) : le jeu en cours s'il y en a un, sinon le choix.
    ouvrir: function () {
      if (enAttente) { appliquer(enAttente); enAttente = null; }
      if (!listePermis().length) { hote.accueil(); return; }
      montrer(ecran);
    },
    // Pour les essais (android/tests/jeux.test.js) : où en est-on, sans rien changer.
    etat: function () {
      var p = parties[ecran];
      return { ecran: ecran, commence: !!(p && p.commence), fini: !!(p && p.fini) };
    }
  };
})();
