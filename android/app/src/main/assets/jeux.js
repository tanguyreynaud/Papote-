/*
 * Jeux de la tablette (07/12) : Rami contre l'ordinateur (23/12), Les paires, Mots mêlés et Puzzle (24/12). Solitaire retiré le 09/12, puis de nouveau le 24/12 (Tanguy).
 * Allumés par la famille (families/{fid}.options.jeux = { paires, mots }, un seul interrupteur dans l'appli), éteints
 * sans réglage. Rami, belote et rami à jetons suivent le même interrupteur ; leurs règles : rami.js, belote.js, jetons.js.
 * Puzzle (puzzle.js) dames et dominos (dames.js, dominos.js, 25/12) aussi.
 * Tout se passe dans la page, sans internet : rien n'est téléchargé (forfait SIM), les paires reprennent les
 * photos déjà enregistrées dans la tablette.
 * Niveaux (Tanguy, 24/12) : mots mêlés, paires, rami, jetons, dames et dominos demandent d'abord le niveau, comme le quiz ; aucun ne
 * s'appelle « facile » et rien n'infantilise. Une partie commencée est gardée pour chaque niveau.
 * Règles de Tanguy : ni chrono, jamais « perdu » ; un toucher a toujours un effet visible ; « Accueil »
 * toujours là ; la partie en cours est gardée quand un appel, un envoi ou l'accueil passe devant.
 * Écrit comme tablette.js (ES5, pas de grid) ; tablette.js ouvre la vue et lui donne les photos (PapoteJeux).
 */
(function () {
  'use strict';

  var vue = null;        // <section id="view-jeux">
  var hote = {};         // { photos: function () -> adresses, accueil: function () }
  var permis = {};       // jeux allumés par la famille
  var enAttente = null;  // réglage arrivé pendant qu'on joue : appliqué à la prochaine ouverture
  var ecran = 'loisirs'; // 'loisirs', 'meteo', 'quiz', 'journal', 'histoire' (loisirs.js), 'defi' (defi.js), 'menu' (choix du jeu) ou l'identifiant d'un jeu
  var parties = {};      // partie en cours de chaque jeu, gardée aussi quand Papote se relance (garder/reprendre)
  var titreEl, aideEl, accueilBtn, corps, bas;
  var aideTimer = null;

  var JEUX = [
    { id: 'rami', nom: 'Rami', mot: 'Contre l’ordinateur' },
    { id: 'belote', nom: 'Belote', mot: 'Avec l’ordinateur' },
    { id: 'jetons', nom: 'Rami à jetons', mot: 'Contre l’ordinateur' },
    { id: 'puzzle', nom: 'Puzzle', mot: 'Avec les photos de la famille' },
    { id: 'paires', nom: 'Les paires', mot: 'Avec les photos de la famille' },
    { id: 'mots', nom: 'Mots mêlés', mot: 'Des mots à retrouver' },
    { id: 'dames', nom: 'Dames', mot: 'Contre l’ordinateur' },
    { id: 'dominos', nom: 'Dominos', mot: 'Contre l’ordinateur' }
  ];

  var MAISON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"/></svg>';
  var RETOUR = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'; // comme loisirs.js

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
  // Partie gardée dans la tablette (localStorage) : une mise à jour ou un redémarrage de Papote en pleine partie ne
  // l'efface plus (journée de Mamie rejouée, 10/12 : la grille à moitié faite repartait de zéro). Seules les données
  // du jeu sont gardées : les cartes retournées sans paire se referment, la première lettre touchée est oubliée.
  var CLE = 'papote.jeux';
  function figer(id, p) {
    var o = { niveau: p.niveau, commence: p.commence, fini: p.fini };
    if (id === 'paires') {
      o.cartes = []; o.coups = p.coups; o.aidee = p.aidee;
      for (var i = 0; i < p.cartes.length; i++) {
        var c = p.cartes[i];
        o.cartes.push({ cle: c.cle, image: c.image, etat: c.etat === 'trouvee' ? 'trouvee' : 'dos' });
      }
    } else if (id === 'mots') {
      o.theme = p.theme; o.lettres = p.lettres; o.couleur = p.couleur; o.cache = p.cache; o.places = [];
      for (var k = 0; k < p.places.length; k++) {
        var pl = p.places[k];
        o.places.push({ mot: pl.mot, cases: pl.cases, trouve: pl.trouve, teinte: pl.teinte });
      }
    } else if (id === 'puzzle') {
      o.etape = p.etape; o.nb = p.nb; o.loupe = !!p.loupe; o.liste = p.liste; o.jeu = p.jeu; o.gardes = p.gardes;
    } else if (id === 'belote') { o.s = p.s; o.ardoise = p.ardoise; o.compte = p.compte;
    } else if (id === 'dominos') { o.s = p.s; o.ardoise = p.ardoise; o.compte = p.compte; o.but = p.but;
    } else if (p.vrai) { o.s = p.vrai; o.fini = p.vrai.gagnant >= 0; } else o.s = p.s;
    return o;
  }
  // Une partie relue, ou null si elle n'est plus lisible (grille ou nombre de cartes d'une ancienne version).
  function relire(id, g) {
    if (!g) return null;
    var niv = NIVEAUX[id] ? niveauDe(id, g.niveau) : null;
    if (NIVEAUX[id] && !niv) {
      // Rami, belote et jetons d'avant les niveaux : la partie continue, au premier.
      if (id === 'mots' || id === 'paires') return null;
      niv = NIVEAUX[id][0];
    }
    var p = { niveau: niv ? niv.id : undefined, commence: !!g.commence, fini: !!g.fini, fete: !!g.fini, timer: null };
    if (id === 'paires') {
      if (!g.cartes || g.cartes.length !== niv.paires * 2 || !g.cartes.every(function (c) { return c.image; })) return null;
      p.cartes = g.cartes; p.ouvertes = []; p.coups = g.coups || 0; p.aidee = !!g.aidee;
    } else if (id === 'mots') {
      if (!g.places || !g.lettres || g.lettres.length !== niv.cols * niv.rangs) return null;
      p.theme = g.theme; p.lettres = g.lettres; p.places = g.places; p.couleur = g.couleur || 0; p.cache = g.cache || null; p.debut = -1;
    } else if (id === 'puzzle') {
      if (!g.liste || !g.gardes || !window.PapotePuzzle || !window.PapotePuzzle.TAILLES[g.nb] || (g.etape !== 'choix' && !g.jeu)) return null;
      p.etape = g.etape; p.nb = g.nb; p.liste = g.liste; p.jeu = g.jeu; p.gardes = g.gardes; p.sel = -1;
    } else if (id === 'dames') {
      if (!g.s || !g.s.t || g.s.t.length !== 50 || !g.s.ids || !g.s.vues || !window.PapoteDames) return null;
      p.s = g.s; p.sel = -1;
    } else {
      if (!g.s || !g.s.mains || !window[{ rami: 'PapoteRami', jetons: 'PapoteJetons', belote: 'PapoteBelote', dominos: 'PapoteDominos' }[id]]) return null;
      if (id === 'dominos' && (!g.s.chaine || !g.s.manque)) return null;
      p.s = g.s; p.sel = []; p.vuPli = 0;
      if (id === 'belote') { p.ardoise = g.ardoise || [0, 0]; p.compte = !!g.compte; if (g.s.etape === 'fini') Belote.finirDonne(p); }
      if (id === 'dominos') { p.ardoise = g.ardoise || [0, 0]; p.but = g.but || BUTS_DOMINOS[0]; p.compte = !!g.compte; p.fini = false; Dominos.finir(p); }
    }
    return p;
  }
  function garder() {
    try {
      var out = { ecran: ecran, parties: {}, attente: {}, scores: scores, themes: themes, butDominos: butDominos };
      for (var id in parties) if (parties[id]) out.parties[id] = figer(id, parties[id]);
      for (id in attente) {
        out.attente[id] = {};
        for (var n in attente[id]) out.attente[id][n] = figer(id, attente[id][n]);
      }
      localStorage.setItem(CLE, JSON.stringify(out));
    } catch (e) { /* sans stockage : gardée tant que la page vit, comme avant */ }
  }
  function reprendre() {
    try {
      var g = JSON.parse(localStorage.getItem(CLE) || 'null');
      if (!g || !g.parties) return;
      if (BUTS_DOMINOS.indexOf(g.butDominos) >= 0) butDominos = g.butDominos;
      scores = g.scores || {};
      themes = (g.themes || []).filter(function (t) { return t < THEMES.length; });
      for (var i = 0; i < JEUX.length; i++) {
        var id = JEUX[i].id, p = relire(id, g.parties[id]), mises = g.attente && g.attente[id];
        if (p) parties[id] = p;
        for (var n in mises || {}) if (p = relire(id, mises[n])) (attente[id] = attente[id] || {})[n] = p;
      }
      if (g.ecran === 'quiz' || g.ecran === 'defi' || parties[g.ecran]) ecran = g.ecran;
    } catch (e) { /* rien de lisible : partie neuve */ }
  }

  // ---------- Niveaux ----------

  // Rami, belote et jetons : « ordi » est la force donnée à rami.js, belote.js et jetons.js.
  var NIVEAUX = {
    mots: [
      { id: 'classique', nom: 'Classique', cols: 11, rangs: 8, mots: 8, sens: [[0, 1], [1, 0]] },
      { id: 'releve', nom: 'Relevé', cols: 13, rangs: 9, mots: 11, sens: [[0, 1], [1, 0], [1, 1], [-1, 1]] },
      { id: 'expert', nom: 'Expert', cols: 15, rangs: 10, mots: 14, sens: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]] }
    ],
    paires: [
      { id: 'classique', nom: 'Classique', paires: 9, parRang: 6 },
      { id: 'releve', nom: 'Relevé', paires: 12, parRang: 8 },
      { id: 'expert', nom: 'Expert', paires: 18, parRang: 9 }
    ],
    rami: [{ id: 'classique', nom: 'Classique', ordi: 'facile' }, { id: 'releve', nom: 'Relevé', ordi: 'normal' }],
    belote: [{ id: 'classique', nom: 'Classique', ordi: 'facile' }, { id: 'releve', nom: 'Relevé', ordi: 'normal' }],
    jetons: [{ id: 'classique', nom: 'Classique', ordi: 'facile' }, { id: 'releve', nom: 'Relevé', ordi: 'normal' }],
    dames: [{ id: 'classique', nom: 'Classique', force: 1 }, { id: 'releve', nom: 'Relevé', force: 2 }, { id: 'expert', nom: 'Expert', force: 3 }],
    dominos: [{ id: 'classique', nom: 'Classique', domino: [1, 2] }, { id: 'releve', nom: 'Relevé', domino: [3, 4] }, { id: 'expert', nom: 'Expert', domino: [6, 6] }]
  };
  var attente = {}; // parties commencées, laissées de côté : attente[jeu][niveau]
  var scores = {};  // scores[jeu][niveau] : parties gagnées ; aux paires, le plus petit nombre de coups
  function niveauDe(id, niv) {
    var l = NIVEAUX[id] || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === niv) return l[i];
    return null;
  }
  // À la belote, une donne finie n'est pas la partie finie : l'ardoise continue jusqu'à 501.
  // Aux dominos non plus : une manche finie, et l'ardoise continue jusqu'à 50 ou 100 (Tanguy, 29/12).
  var BUTS_DOMINOS = [50, 100], butDominos = 50;
  function terminee(id, p) { return p.fini && !(p.ardoise && MOTEURS[id].vainqueur(p) < 0); }
  function aReprendre(id, p) { return !!p && !terminee(id, p) && (p.commence || !!p.ardoise && p.ardoise[0] + p.ardoise[1] > 0); }
  // La partie en cours est mise de côté : on la retrouve en retouchant son niveau.
  function mettreDeCote(id) {
    var p = parties[id];
    delete parties[id];
    if (!p) return;
    if (id === 'paires' && p.els) Paires.refermer(p);
    clearTimeout(p.timer); p.timer = null;
    finirDeMontrer(p);
    if (aReprendre(id, p)) (attente[id] = attente[id] || {})[p.niveau] = p;
  }
  function choisirNiveau(id, niv) {
    var p = attente[id] && attente[id][niv];
    if (p) delete attente[id][niv];
    else { p = MOTEURS[id].creer(niv); p.neuve = true; }
    p.niveau = niv;
    parties[id] = p;
    montrer(id);
  }
  function compter(id, p) {
    if (!p.niveau) return;
    var s = scores[id] = scores[id] || {}, avant = s[p.niveau];
    // Aux paires, « Aide-moi » montre une paire : cette partie-là ne compte pas pour le record.
    if (id === 'paires') {
      if (p.aidee) return;
      p.record = !!avant && p.coups < avant;
      s[p.niveau] = avant ? Math.min(avant, p.coups) : p.coups;
    }
    else s[p.niveau] = (avant || 0) + 1;
  }
  function ligneDeScore(id, niv) {
    if (attente[id] && attente[id][niv]) return 'Reprendre';
    var n = scores[id] && scores[id][niv];
    if (!n) return '';
    if (id === 'paires') return n + ' coups';
    return n + (id === 'mots' ? ' grille' : ' victoire') + (n > 1 ? 's' : '');
  }
  function dessinDuNiveau(id, n) {
    function suite(html) {
      var v = n.ordi === 'normal' ? 11 : 5, c = id === 'rami' ? (v === 11 ? 'P' : 'C') : (v === 11 ? 'R' : 'B');
      return html({ v: v, c: c }) + html({ v: v + 1, c: c }) + html({ v: v + 2, c: c });
    }
    if (id === 'belote') {
      return '<span class="jx-mini-rami">' + (n.ordi === 'normal' ? [11, 9, 1] : [7, 8, 9]).map(function (v) { return Rami.carteHtml({ v: v, c: n.ordi === 'normal' ? 'P' : 'C' }); }).join('') + '</span>';
    }
    if (id === 'rami') return '<span class="jx-mini-rami">' + suite(Rami.carteHtml) + '</span>';
    if (id === 'jetons') return '<span class="jx-mini-jetons">' + suite(Jetons.jetonHtml) + '</span>';
    if (id === 'dominos') return '<span class="jx-mini-domino">' + Dominos.dominoHtml(n.domino[0], n.domino[1]) + '</span>';
    if (id === 'dames') return '<span class="jx-mini-dames f' + n.force + '">' + Dames.pieceHtml(1) + (n.force > 1 ? Dames.pieceHtml(-1) : '') + (n.force > 2 ? Dames.pieceHtml(2) : '') + '</span>';
    // Une petite grille à la taille du niveau : on voit tout de suite laquelle est la plus grande.
    var cols = n.cols || n.parRang, rangs = n.rangs || n.paires * 2 / n.parRang, l = n.cols ? 8 : 10, h = n.cols ? 8 : 14, x = '';
    for (var r = 0; r < rangs; r++) for (var c = 0; c < cols; c++) {
      var plein = n.cols ? (n.sens.length > 2 ? r === c - 2 : r === 2) && c > 1 && c < 8 : (r * 7 + c * 3) % 8 === 1;
      x += '<rect x="' + (c * (l + 2) + 1) + '" y="' + (r * (h + 2) + 1) + '" width="' + l + '" height="' + h + '" rx="2" class="' + (plein ? 'p' : '') + '"/>';
    }
    return '<svg class="jx-apercu" viewBox="0 0 ' + (n.cols ? '152 102' : '110 66') + '"><g transform="translate(' + ((n.cols ? 152 : 110) - cols * (l + 2)) / 2 + ' ' + ((n.cols ? 102 : 66) - rangs * (h + 2)) / 2 + ')">' + x + '</g></svg>';
  }
  function niveaux(infos) {
    var id = infos.id, l = NIVEAUX[id], rang = el('div', 'lz-niveaux jx-niveaux' + (l.length === 2 ? ' deux' : ''));
    aide('');
    boutonsDuBas(null);
    var plusieurs = listePermis().length > 1;
    if (plusieurs || window.PapoteLoisirs) bas.appendChild(bouton(RETOUR + '<span>Retour</span>', 'jx-entre', function () { montrer(plusieurs ? 'menu' : 'loisirs'); }));
    for (var i = 0; i < l.length; i++) {
      (function (n) {
        var b = el('button', 'lz-carte');
        b.setAttribute('data-niveau', n.id);
        b.appendChild(el('span', 'lz-nom', n.nom));
        b.appendChild(el('span', 'jx-dessin', dessinDuNiveau(id, n)));
        b.appendChild(el('span', 'lz-compte', ligneDeScore(id, n.id) || (n.mots ? n.mots + ' mots' : n.paires ? n.paires * 2 + ' cartes' : '')));
        on(b, 'click', function () { choisirNiveau(id, n.id); });
        rang.appendChild(b);
      })(l[i]);
    }
    corps.appendChild(rang);
    if (id === 'dominos') BUTS_DOMINOS.forEach(function (n) {
      var b = bouton('En ' + n + ' points', 'jx-but' + (n === butDominos ? ' plein' : ''), function () {
        butDominos = n;
        [].forEach.call(bas.querySelectorAll('.jx-but'), function (x) { x.classList[x === b ? 'add' : 'remove']('plein'); });
        garder();
      });
      b.setAttribute('data-but', String(n));
      bas.appendChild(b);
    });
    if (Anime) Anime.arriver(rang.querySelectorAll('.lz-carte'), 90);
  }

  // Les animations (anime.js) sont du décor : sans elles, tout marche pareil.
  var Anime = window.PapoteAnime || null;
  // Redessine un jeu de cartes : ce qui a changé de place glisse jusqu'à la nouvelle.
  function redessinerAnime(dessiner, origine, apres, lent) {
    var avant = Anime && corps.firstChild ? Anime.photo(corps) : null;
    corps.innerHTML = '';
    dessiner();
    if (!avant) return;
    Anime.voyager(corps, avant, origine, lent ? 160 : 0, lent);
    if (apres) apres(avant);
  }
  // Une main neuve se distribue carte par carte.
  function distribuer(origine) {
    if (Anime) Anime.voyager(corps, { places: {}, copies: {} }, function (e) { return dansMaMain(e) ? origine : null; }, 55);
  }
  /*
   * Rami et jetons : l'ordinateur montre son tour geste par geste (25/12). Le tour est joué d'un coup par les règles et
   * gardé tout de suite (p.vrai) ; l'écran, lui, avance sur une copie, une combinaison après l'autre. Papote relancée ou
   * écran quitté au milieu : on retrouve la fin du tour, rien n'est rejoué.
   * refaire(copie, coup) rejoue un geste sur la copie ; les combinaisons touchées restent entourées (p.neuves).
   */
  // Un geste à la fois, dit et montré (Tanguy, 29/12 : « on voit pas assez bien qu'Anatole tire une carte »).
  var ATTENTE_GESTE = 1900, VOL_GESTE = 900, VOL_PRISE = 1500;
  function finirDeMontrer(p) {
    if (!p.vrai) return;
    p.s = p.vrai; p.vrai = null;
    if (p.s.gagnant >= 0) p.fini = true;
  }
  function montrerTour(id, p, jouer, refaire, redessiner, apres, dire, prendre) {
    var copie = JSON.parse(JSON.stringify(p.s)), coups = jouer(p.s), gestes = [];
    coups.forEach(function (c) {
      if (c.coup !== 'poser') gestes.push(c);
      else c.groupes.forEach(function (g) { gestes.push({ coup: 'poser', groupes: [g] }); });
    });
    p.vrai = p.s; p.s = copie; p.neuves = [];
    garder();
    (function suivant() {
      p.timer = null;
      var c = gestes.shift(), ici = ecran === id && parties[id] === p;
      p.geste = c ? dire(c) : '';
      // La carte part de la pile telle qu'on la voit encore : mesurée avant de redessiner.
      var vol = ici && Anime && c && c.coup === 'piocher' ? function () { prendre(c); } : null;
      if (gestes.length && ici) {
        refaire(copie, c);
        var n = c.coup === 'poser' ? copie.table.length - 1 : c.coup === 'completer' ? c.combinaison : -1;
        if (n >= 0 && p.neuves.indexOf(n) < 0) p.neuves.push(n);
        quandVisible(p, suivant, ATTENTE_GESTE); // avant de redessiner : un tour est déjà en route
        redessiner(p);
        if (vol) vol();
        return;
      }
      // Le dernier geste : l'état gardé, le vrai.
      if (c && c.coup === 'poser') p.neuves.push(p.vrai.table.length - 1);
      if (c && c.coup === 'completer' && p.neuves.indexOf(c.combinaison) < 0) p.neuves.push(c.combinaison);
      finirDeMontrer(p);
      garder();
      if (ecran !== id || parties[id] !== p) return; // il a joué ; l'écran se refera à la prochaine ouverture
      redessiner(p);
      if (vol) vol();
      p.geste = '';
      apres(coups);
    })();
  }
  // Trois cartes ou plus levées : vont-elles ensemble, et la première pose a-t-elle assez de points ?
  function aideDePose(R, decouper, l, dejaPose, mot) {
    if (l.length > 10) return 'Touchez « Poser »'; // au-delà, trop long à chercher à chaque toucher
    var g = decouper(l), total = 0;
    if (!g) return 'Choisissez des ' + mot + ' qui vont ensemble';
    for (var i = 0; i < g.length; i++) total += R.combinaison(g[i]).points;
    return dejaPose || total >= R.PREMIERE_POSE ? 'Touchez « Poser »' : total + ' points : il en faut ' + R.PREMIERE_POSE;
  }
  /*
   * Les joueurs que tient la tablette (25/12) : trois personnages inventés, avec un visage dessiné. Jamais un proche ni
   * sa photo : on croirait qu'il joue vraiment. Prénoms rares, pour ne pas tomber sur quelqu'un de la famille.
   * Rangés comme à la belote : 1 à gauche, 2 en face (avec Mamie), 3 à droite ; au rami et aux jetons, Anatole ; aux dames, Basile ; aux dominos, Philomène.
   */
  var JOUEURS = [null,
    { nom: 'Basile', fond: '#fde2c4', dessin: '<path d="M10 100q4-24 40-24t40 24z" fill="#2f7a5a"/><circle cx="50" cy="48" r="27" fill="#f3c9a6"/><path d="M22 50q0 34 28 34t28-34q-3 10-10 10-9-4-18-4t-18 4q-7 0-10-10z" fill="#b4532a"/><path d="M21 48q-6-34 24-34 8-6 18 0 20 6 16 34-3-12-9-18-16 4-34-2-9 6-15 20z" fill="#b4532a"/><ellipse cx="50" cy="66" rx="13" ry="7" fill="#f3c9a6"/>' },
    { nom: 'Philomène', fond: '#e3dcfb', dessin: '<g fill="#2f211b"><circle cx="50" cy="26" r="19"/><circle cx="30" cy="34" r="15"/><circle cx="70" cy="34" r="15"/><circle cx="23" cy="52" r="13"/><circle cx="77" cy="52" r="13"/><circle cx="27" cy="68" r="10"/><circle cx="73" cy="68" r="10"/></g><path d="M10 100q4-22 40-22t40 22z" fill="#e0a920"/><path d="M42 66h16v14q-8 7-16 0z" fill="#a9683f"/><circle cx="50" cy="51" r="24" fill="#bd7a4e"/><path d="M27 48q3-20 23-20t23 20q-10-3-18-12-8 9-28 12z" fill="#2f211b"/><circle cx="26" cy="63" r="3.4" fill="#e0a920"/><circle cx="74" cy="63" r="3.4" fill="#e0a920"/>' },
    { nom: 'Anatole', fond: '#d5e6fa', dessin: '<path d="M10 100q4-24 40-24t40 24z" fill="#a8432f"/><circle cx="50" cy="50" r="27" fill="#d9a47c"/><path d="M23 52q-2-10 3-18h48q5 8 3 18-6-9-8-12H31q-3 4-8 12z" fill="#4a3a30"/><path d="M20 36q4-24 30-24t30 24q-30-9-60 0z" fill="#33507c"/><path d="M18 38q32-14 64 0-32-4-64 0z" fill="#22365c"/>' }
  ];
  function visage(j, content) {
    var v = JOUEURS[j];
    return '<svg class="jx-visage' + (content ? ' content' : '') + '" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="' + v.fond + '"/>' + v.dessin +
      (content ? '<path d="M36 50q4-5 8 0M56 50q4-5 8 0" fill="none" stroke="#2a211b" stroke-width="3" stroke-linecap="round"/><path d="M39 63q11 14 22 0z" fill="#8f2f2a"/>'
        : '<circle cx="40" cy="49" r="3" fill="#2a211b"/><circle cx="60" cy="49" r="3" fill="#2a211b"/><path d="M42 66q8 5 16 0" fill="none" stroke="#2a211b" stroke-width="3" stroke-linecap="round"/>') + '</svg>';
  }

  /*
   * La fin d'une partie de rami ou de jetons (25/12), à la place de la main : une phrase en grand et ce qui restait à
   * chacun. mot : « cartes » ou « jetons » ; points : seulement quand la pioche vide a arrêté la partie.
   */
  function finDePartie(s, mot, html, points) {
    var box = el('div', 'jx-main jx-fin'), gagne = s.gagnant === 0, reste = s.mains[gagne ? 1 : 0], n = reste.length;
    var combien = n + ' ' + (n > 1 ? mot : mot.slice(0, -1));
    var titre = points ? (s.gagnant === 2 ? 'Égalité !' : gagne ? 'Vous gagnez, bravo !' : 'Anatole gagne cette fois') : gagne ? 'Vous avez tout posé, bravo !' : 'Anatole a tout posé';
    var suite = s.gagnant === 2 ? 'La pioche est vide : ' + points[0] + ' points chacun' : points ? 'La pioche est vide : il vous reste ' + points[0] + ' points, à Anatole ' + points[1]
      : gagne ? 'Il lui restait ' + combien : n > 3 ? 'Il vous restait ' + combien : 'Il vous restait ' + combien + ', c’était serré !';
    box.appendChild(el('span', 'jx-fin-qui', visage(3, true))); // beau joueur : il sourit aussi quand Mamie gagne
    box.appendChild(el('p', 'jx-fin-mot', '<b>' + titre + '</b><span>' + suite + '</span>'));
    var l = el('div', 'jx-fin-reste'), h = '', max = 6;
    for (var i = 0; s.gagnant !== 2 && i < Math.min(n, max); i++) h += html(reste[i], 'p'); // égalité : rien à montrer
    l.innerHTML = h;
    box.appendChild(l);
    return box;
  }
  function dansMaMain(e) { return e.parentNode.className.indexOf('jx-carte-main') >= 0; }
  function dataId(c) { return c.id == null ? '' : ' data-id="' + c.id + '"'; }

  /*
   * La table du rami et des jetons, vers la fin d'une partie : les cartes posées rapetissent (deux crans), puis la
   * table passe en pages, avec « Précédent » et « Suivant ». Jamais de défilement au doigt (Tanguy, 24/12).
   */
  function rangerTable(p, table, combis, jetons, redessiner) {
    var crans = ['serre', 'tres-serre'], l = combis.children, i, page = 0;
    var trop = function () { return table.scrollHeight > table.clientHeight + 2; };
    for (i = 0; i < crans.length && trop(); i++) table.className = 'jx-zone jx-table ' + crans[i];
    // La combinaison qui vient de changer (posée ou complétée, par l'un ou l'autre) : c'est sa page qu'on montre.
    var tailles = p.tailles, neuve = -1;
    p.tailles = [];
    for (i = 0; i < l.length; i++) {
      p.tailles.push(jetons[i].length);
      if (tailles && tailles[i] !== jetons[i].length) neuve = i;
    }
    if (p.montrer != null) { neuve = p.montrer; p.montrer = null; }
    if (!trop()) { p.page = 0; return; }
    // En pages, la place ne manque plus : les cartes reprennent une taille lisible.
    table.className = 'jx-zone jx-table serre en-pages';
    var tete = el('div', 'jx-pages'), nb = el('span', 'jx-pages-nb');
    var aller = function (texte, pas) {
      var b = bouton(texte, pas < 0 ? 'jx-avant' : 'jx-suite', function () { p.page += pas; corps.innerHTML = ''; redessiner(p); });
      tete.appendChild(b);
      return b;
    };
    tete.appendChild(table.firstChild);
    var avant = aller('Précédent', -1);
    tete.appendChild(nb);
    var suite = aller('Suivant', 1);
    table.insertBefore(tete, combis);
    var place = combis.clientHeight, debut = l.length ? l[0].offsetTop : 0, pages = [];
    for (i = 0; i < l.length; i++) {
      if (i && l[i].offsetTop > debut && l[i].offsetTop + l[i].offsetHeight - debut > place) { page++; debut = l[i].offsetTop; }
      pages.push(page);
    }
    p.page = Math.max(0, Math.min(neuve >= 0 ? pages[neuve] : p.page || 0, page));
    for (i = 0; i < l.length; i++) {
      if (pages[i] !== p.page) l[i].style.display = 'none';
      else if (i !== neuve) l[i].className += ' deja'; // déjà posée : elle ne revient pas de chez l'ordinateur
    }
    nb.innerHTML = (p.page + 1) + ' sur ' + (page + 1);
    if (!p.page) avant.disabled = true;
    if (p.page === page) suite.disabled = true;
  }
  // Une carte levée : les combinaisons de la table où elle va s'allument (Tanguy, 29/12). Sur une autre page : on y va.
  function allumer(p, R) {
    var l = corps.querySelectorAll('.jx-combi'), i, va = [], visible = false;
    if (R && p.sel.length) va = R.places(p.s, 0, p.sel);
    for (i = 0; i < l.length; i++) {
      var oui = va.indexOf(+l[i].getAttribute('data-combi')) >= 0;
      l[i].classList[oui ? 'add' : 'remove']('va');
      if (oui && l[i].style.display !== 'none') visible = true;
    }
    return va.length && !visible ? va[0] : -1;
  }
  function dejaPosee(e) { return e.parentNode.className.indexOf(' deja') >= 0; }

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
    texte = texte.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»'); // jamais un guillemet seul en bout de ligne
    if (aideEl.textContent !== texte) aideEl.textContent = texte;
    if (passager) aideTimer = setTimeout(function () { var j = jeuCourant(); if (j) aide(j.aide()); }, 3500);
  }
  // Le coup de l'ordinateur, le pli ramassé, les deux cartes refermées : un peu plus tard, et jamais pendant qu'un appel,
  // un rappel ou une photo couvre le jeu (25/12 : une donne de belote se jouait seule sous l'appel). Le jeu découvert,
  // le délai repart du début : Mamie voit ce qui se joue.
  function quandVisible(p, f, delai) {
    clearTimeout(p.timer);
    p.timer = setTimeout(function () {
      if (!couvert()) { p.timer = null; f(); return; }
      p.timer = setTimeout(function verifier() {
        if (couvert()) p.timer = setTimeout(verifier, 500);
        else quandVisible(p, f, delai);
      }, 500);
    }, delai);
  }
  /*
   * Où l'on en est dans son tour (rami et rami à jetons ; Tanguy, 29/12 : « il bloque si on jette pas, c'est normal ? ») :
   * les gestes du tour, écrits au-dessus de la main. 'ici' = ce qu'on attend, 'libre' = possible, 'fait' = déjà fait.
   * Rien ne bouge depuis un moment : l'étape attendue se redit doucement, trois fois au plus, jamais sous un appel.
   */
  var RAPPEL_TOUR = 20000, rappelTimer = null;
  function montrerEtapes(id, p) {
    clearTimeout(rappelTimer);
    var zone = corps.querySelector('.jx-etapes'), l = MOTEURS[id].etapes(p);
    if (!zone) return;
    if (!l) { zone.parentNode.removeChild(zone); return; }
    var h = '';
    for (var i = 0; i < l.length; i++) {
      h += '<span class="jx-etape ' + l[i][1] + '">' + (l.length > 1 ? '<b>' + (l[i][1] === 'fait' ? '✓' : i + 1) + '</b>' : '') + l[i][0].replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»') + '</span>';
    }
    zone.innerHTML = h;
    if (p.s.tour !== 0 || p.vrai) return;
    var fois = 0;
    rappelTimer = setTimeout(function redire() {
      if (ecran !== id || parties[id] !== p || p.s.tour !== 0) return;
      if (!couvert()) {
        var ici = zone.querySelector('.ici');
        if (ici) signe(ici, 'jx-rappel');
        aide(MOTEURS[id].rappel(p));
        fois++;
      }
      if (fois < 3) rappelTimer = setTimeout(redire, RAPPEL_TOUR);
    }, RAPPEL_TOUR);
  }
  function couvert() { return !!question || !!hote.couvert && hote.couvert(); }
  function listePermis() {
    var out = [];
    for (var i = 0; i < JEUX.length; i++) {
      // Pas encore de photo dans la tablette : pas de puzzle.
      if (JEUX[i].id === 'puzzle' && !(hote.photos && hote.photos().length)) continue;
      if (permis[JEUX[i].id]) out.push(JEUX[i]);
    }
    return out;
  }

  // ---------- Cadre commun : titre, aide, jeu, boutons du bas ----------

  function construire() {
    vue.innerHTML = '';
    var haut = el('div', 'jx-haut');
    titreEl = el('h1', 'jx-titre');
    aideEl = el('p', 'jx-aide');
    aideEl.setAttribute('aria-live', 'polite');
    haut.appendChild(titreEl);
    haut.appendChild(bouton('Règles', 'jx-regles', montrerRegles)); // caché hors des jeux qui en ont
    haut.appendChild(aideEl);
    // « Accueil » en haut à droite, au même endroit sur tous les écrans (Tanguy, 24/12) : le bas est à « Retour » et au jeu.
    accueilBtn = bouton(MAISON + '<span>Accueil</span>', 'jx-accueil', function () { hote.accueil(); });
    haut.appendChild(accueilBtn);
    corps = el('div', 'jx-corps');
    bas = el('div', 'jx-bas');
    vue.appendChild(haut); vue.appendChild(corps); vue.appendChild(bas);
  }

  function boutonsDuBas(jeu) {
    bas.innerHTML = '';
    if (!jeu) return;
    var ajoute = function (b) { b.className += ' jx-entre'; bas.appendChild(b); };
    // « Retour » (Tanguy, 24/12) : même bouton, même place partout ; il remonte d'un cran, aux niveaux ou à la liste des jeux.
    if (NIVEAUX[jeu.id]) ajoute(bouton(RETOUR + '<span>Retour</span>', '', function () { mettreDeCote(jeu.id); montrer(jeu.id); }));
    else if (jeu.id === 'puzzle' && parties.puzzle && parties.puzzle.etape === 'jeu') ajoute(bouton(RETOUR + '<span>Retour</span>', '', function () { Puzzle.remonter(parties.puzzle); }));
    else if (listePermis().length > 1) ajoute(bouton(RETOUR + '<span>Retour</span>', '', function () { montrer('menu'); }));
    // « Recommencer » (Tanguy, 29/12) : repartir de zéro au même niveau, après une question quand la partie est commencée.
    if (jeu.id !== 'puzzle' || parties.puzzle && parties.puzzle.etape === 'jeu') ajoute(bouton('Recommencer', 'jx-recommencer', function () { demanderRecommencer(jeu.id); }));
    // « Autre partie » n'apparaît qu'à la fin d'une partie (Tanguy, 09/12 : barre du bas trop chargée) :
    // pendant le jeu, rien ne peut effacer la partie par erreur.
    var autre = bouton('Autre partie', 'jx-autre plein', function () { nouvelle(jeu.id); });
    autre.setAttribute('hidden', '');
    bas.appendChild(autre);
  }

  /*
   * La question devant le jeu : la partie n'est effacée que sur un « oui ». Elle s'en va avec l'écran (montrer), et la
   * partie attend dessous comme sous un appel (couvert).
   */
  var question = null;
  function fermerQuestion() {
    if (question && question.parentNode) question.parentNode.removeChild(question);
    if (question && question.regles) { vue.classList.remove('jx-lit'); titreEl.textContent = question.regles; }
    question = null;
  }
  /*
   * « Règles » (Tanguy, 29/12 : quatre questions sur le rami en jouant) : une seule page, en images, à relire quand on veut.
   * La partie attend (couvert()). « Retour » à sa place de toujours, « Accueil » reste en haut à droite.
   */
  function cartes(l) { return l.map(function (c) { return Rami.carteHtml({ v: c[0], c: c[1] }, 'p'); }).join(''); }
  function jetonsHtml(l) { return l.map(function (j) { return Jetons.jetonHtml({ v: j[0], c: j[1] }, 'p'); }).join(''); }
  function rond(v) { return Dames.pieceHtml(v); }
  var FLECHE = '<svg class="jx-fleche" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 20H32M22 9l11 11-11 11"/></svg>';
  var REGLES = {
    rami: ['Les règles du rami', function () { return [
      ['<span class="jx-dos-c"></span>' + cartes([[9, 'C']]), '<b>Prenez une carte</b> dans la pioche, ou la carte jetée.'],
      [cartes([[8, 'P'], [8, 'C'], [8, 'T']]) + '<u></u>' + cartes([[5, 'K'], [6, 'K'], [7, 'K']]), '<b>Posez, si vous voulez</b> : trois cartes pareilles, ou trois qui se suivent.'],
      [cartes([[10, 'C'], [11, 'C'], [12, 'C'], [13, 'C'], [1, 'C']]) + '<u></u><em>51</em>', 'La première fois, il faut <b>51 points</b>. Valet, dame, roi :\u00a010. As :\u00a011.'],
      [cartes([[5, 'K'], [6, 'K'], [7, 'K']]) + '<i>+</i>' + cartes([[8, 'K']]), 'Ensuite, <b>ajoutez vos cartes</b> à ce qui est sur la table.'],
      [cartes([[13, 'P'], [0, 'J'], [13, 'C']]), '<b>Le joker</b> remplace la carte qui manque.'],
      [cartes([[2, 'T']]) + FLECHE, '<b>Jetez une carte</b> pour finir votre tour. Le premier qui n’en a plus gagne.']
    ]; }],
    jetons: ['Les règles', function () { return [
      [jetonsHtml([[8, 'B'], [8, 'R'], [8, 'N']]) + '<u></u>' + jetonsHtml([[5, 'V'], [6, 'V'], [7, 'V']]), '<b>Posez, si vous pouvez</b> : trois nombres pareils, ou trois qui se suivent.'],
      [jetonsHtml([[9, 'R'], [10, 'R'], [11, 'R']]) + '<u></u><em>30</em>', 'La première fois, il faut <b>30 points</b> : les nombres s’additionnent.'],
      [jetonsHtml([[5, 'V'], [6, 'V'], [7, 'V']]) + '<i>+</i>' + jetonsHtml([[8, 'V']]), 'Ensuite, <b>servez-vous de la table</b> : ajoutez, prenez, déplacez ses jetons.'],
      [jetonsHtml([[4, 'B'], [0, 'J'], [6, 'B']]), '<b>Le joker</b> remplace le jeton qui manque.'],
      ['<span class="jx-j p an-dos"></span>' + FLECHE, '<b>Rien à poser ?</b> Piochez, et c’est à Anatole.'],
      [jetonsHtml([[3, 'N']]) + FLECHE, '<b>Le premier sans jeton gagne.</b> Pioche vide : le moins de points gagne.']
    ]; }],
    belote: ['Les règles', function () { return [
      ['<span class="jx-regle-v">' + visage(2) + '</span>', '<b>Philomène joue avec vous</b>, contre Basile et Anatole.'],
      [cartes([[7, 'K'], [1, 'K']]), '<b>Jouez la couleur demandée</b> : carreau sur carreau, par exemple.'],
      [cartes([[7, 'C']]) + '<i>&gt;</i>' + cartes([[1, 'P']]), 'Vous n’en avez pas ? <b>Coupez avec un atout</b> : il bat toutes les autres.'],
      [cartes([[11, 'C'], [9, 'C'], [1, 'C']]), '<b>À l’atout</b>, le plus fort est le valet, puis le 9, puis l’as.'],
      [cartes([[1, 'P'], [10, 'P'], [13, 'P']]), '<b>Ailleurs</b>, le plus fort est l’as, puis le 10, puis le roi.'],
      ['<em>501</em>', 'L’équipe qui prend doit faire <b>plus de points que l’autre</b>. On gagne à 501.']
    ]; }],
    dames: ['Les règles', function () { return [
      [rond(1) + FLECHE, '<b>Un pion avance</b> d’une case, en diagonale.'],
      [rond(1) + rond(-1) + FLECHE, '<b>Pour prendre</b>, il saute par-dessus une pièce, en avant ou en arrière.'],
      [rond(1) + rond(-1) + rond(-1) + FLECHE, '<b>Il faut prendre</b> quand on peut, et le plus de pièces possible.'],
      [rond(1) + FLECHE + rond(2), '<b>Au bout du damier</b>, le pion devient une dame.'],
      [rond(2) + FLECHE, '<b>Une dame</b> va aussi loin qu’elle veut, en diagonale.'],
      ['<span class="jx-da-pris2">' + rond(-1) + '</span>', '<b>On gagne</b> quand l’autre n’a plus de pièce, ou ne peut plus bouger.']
    ]; }],
    dominos: ['Les règles', function () { return [
      [Dominos.dominoHtml(6, 4) + Dominos.dominoHtml(4, 1), '<b>Posez un domino</b> qui a le même nombre qu’un des deux bouts.'],
      ['<span class="jx-regle-pioche"></span>' + FLECHE, '<b>Rien à poser ?</b> Piochez jusqu’à pouvoir jouer.'],
      [Dominos.dominoHtml(0, 1), '<b>Le premier sans domino gagne la manche.</b> Jeu bloqué : le moins de points.'],
      ['<em>' + (parties.dominos ? parties.dominos.but : butDominos) + '</em>', 'Il marque <b>les points qui restent</b> chez l’autre. On gagne à ' + (parties.dominos ? parties.dominos.but : butDominos) + '.']
    ]; }]
  };
  function montrerRegles() {
    var r = REGLES[ecran];
    if (!r || question) return;
    question = el('div', 'jx-regles-page');
    question.regles = titreEl.textContent;
    var l = r[1](), liste = el('div', 'jx-regles-liste n' + l.length);
    for (var i = 0; i < l.length; i++) {
      liste.appendChild(el('div', 'jx-regle', '<span class="jx-regle-i">' + l[i][0] + '</span><p>' + l[i][1].replace(/ ([:?])/g, '\u00a0$1') + '</p>'));
    }
    question.appendChild(liste);
    var pied = el('div', 'jx-bas');
    pied.appendChild(bouton(RETOUR + '<span>Retour</span>', 'jx-regles-retour', fermerQuestion));
    question.appendChild(pied);
    titreEl.textContent = r[0];
    vue.classList.add('jx-lit');
    vue.appendChild(question);
    signe(question, 'jx-entre');
  }

  function demanderRecommencer(id) {
    var p = parties[id];
    if (!p || question) return;
    if (id === 'puzzle' ? !p.jeu.poses.length : !aReprendre(id, p)) { recommencer(id); return; }
    poserQuestion('Recommencer à zéro ?', p.ardoise ? 'Les points de la partie seront effacés.' : 'La partie en cours sera effacée.', 'Garder ma partie', 'Recommencer', function () { recommencer(id); });
  }
  function poserQuestion(titre, texte, garde, efface, oui) {
    question = el('div', 'jx-question');
    question.setAttribute('role', 'dialog');
    var boite = el('div', 'jx-question-boite', '<h2>' + titre + '</h2><p>' + texte + '</p>');
    var choix = el('div', 'jx-question-choix');
    choix.appendChild(bouton(garde, 'jx-garder plein', fermerQuestion));
    choix.appendChild(bouton(efface, 'jx-oui', oui));
    boite.appendChild(choix);
    question.appendChild(boite);
    vue.appendChild(question);
    signe(question, 'jx-entre');
  }
  function recommencer(id) {
    var p = parties[id];
    clearTimeout(p.timer);
    if (id === 'puzzle') { Puzzle.recommencer(p); return; }
    if (p.but) butDominos = p.but;
    var neuve = MOTEURS[id].creer(p.niveau);
    neuve.niveau = p.niveau;
    neuve.neuve = true;
    parties[id] = neuve;
    montrer(id);
  }

  function jeuCourant() { return MOTEURS[ecran] || null; }

  // sansFondu : l'écran se redessine sur place (réponse du quiz), rien ne doit clignoter.
  function montrer(quoi, sansFondu) {
    clearTimeout(aideTimer);
    clearTimeout(rappelTimer);
    fermerQuestion();
    aideEl.className = 'jx-aide';
    var L = window.PapoteLoisirs, rubrique = !!L && L.connait(quoi);
    if (!rubrique && quoi !== 'menu' && !permis[quoi]) quoi = 'menu';
    var liste = listePermis();
    // Un seul jeu allumé : pas d'écran de choix, on y va tout droit.
    if (quoi === 'menu' && liste.length === 1) quoi = liste[0].id;
    ecran = quoi;
    // Jeu à niveaux sans partie en cours (jamais ouverte, ou finie la dernière fois) : d'abord le choix du niveau.
    var auChoix = !!NIVEAUX[quoi] && !parties[quoi];
    vue.className = 'view jeux jx-' + quoi + (REGLES[quoi] ? ' a-regles' : '');
    corps.innerHTML = '';
    if (enHaut) { enHaut.parentNode.removeChild(enHaut); enHaut = null; }
    if (rubrique) {
      aide('');
      boutonsDuBas(null);
      fonduBas = !sansFondu;
      L.dessiner(quoi);
      if (!sansFondu) signe(corps, 'jx-entre');
      garder();
      return;
    }
    if (quoi === 'menu') {
      menu(liste); signe(corps, 'jx-entre');
      if (Anime) Anime.arriver(corps.querySelectorAll('.jx-tuile'), 60);
      garder(); return;
    }
    var infos = null;
    for (var i = 0; i < JEUX.length; i++) if (JEUX[i].id === quoi) infos = JEUX[i];
    titreEl.textContent = infos.nom;
    if (auChoix) { niveaux(infos); signe(corps, 'jx-entre'); garder(); return; }
    if (parties[quoi] && MOTEURS[quoi].trier) MOTEURS[quoi].trier(parties[quoi]);
    boutonsDuBas(infos);
    var neuve = !parties[quoi] || MOTEURS[quoi].perime(parties[quoi]);
    if (neuve) { var niv = parties[quoi] && parties[quoi].niveau; parties[quoi] = MOTEURS[quoi].creer(niv); parties[quoi].niveau = niv; }
    MOTEURS[quoi].dessiner(parties[quoi]);
    aide(MOTEURS[quoi].aide());
    marquerFin(parties[quoi]);
    signe(corps, 'jx-entre');
    if ((neuve || parties[quoi].neuve) && MOTEURS[quoi].entrer) MOTEURS[quoi].entrer();
    parties[quoi].neuve = false;
    garder();
  }

  // Ce que loisirs.js utilise du cadre commun.
  var enHaut = null; // étoiles du quiz, entre le titre et « Accueil »
  var fonduBas = true;
  var CADRE = {
    el: el, on: on, bouton: bouton, signe: signe, montrer: montrer,
    corps: function (e) { corps.appendChild(e); },
    vue: function () { return vue; },
    surPlace: function () { return !fonduBas; }, // l'écran se redessine sans qu'on y arrive
    bas: function (b) { if (fonduBas) b.className += ' jx-entre'; bas.appendChild(b); },
    titre: function (t) { titreEl.textContent = t; },
    // Une liste en pages : « Précédent » et « Suivant », toujours à la même place (Tanguy, 24/12 et 29/12).
    tourner: function (place, dernier, vers) {
      if (!dernier) return;
      var b = bouton('Précédent', 'df-avantpage', function () { vers(place - 1); }), c = bouton('Suivant', 'plein lz-fort df-aprespage', function () { vers(place + 1); });
      // Au bout, le bouton laisse sa place vide : l'autre ne vient pas sous le doigt.
      if (!place) b.style.visibility = 'hidden';
      if (place === dernier) c.style.visibility = 'hidden';
      CADRE.bas(b); CADRE.bas(c);
    },
    enHaut: function (e) { enHaut = e; accueilBtn.parentNode.insertBefore(e, accueilBtn); },
    meteo: function () { return hote.meteo ? hote.meteo() : { data: null, dessin: function () { return ''; } }; },
    autorise: function (quoi) { return quoi === 'jeux' ? listePermis().length > 0 : !!hote.meteo && hote.meteo().permise; }
  };

  function nouvelle(id) {
    var niv = parties[id] && parties[id].niveau;
    parties[id] = MOTEURS[id].creer(niv, parties[id]);
    parties[id].niveau = niv;
    parties[id].neuve = true;
    if (ecran === id) montrer(id);
  }

  // Partie finie : « Autre partie » arrive en douceur, en bleu plein : c'est la suite naturelle.
  function marquerFin(p) {
    aideEl.className = 'jx-aide' + (p && p.fini && jeuCourant() && jeuCourant().gagne(p) ? ' bravo' : '');
    var b = bas.querySelector('.jx-autre'), r = bas.querySelector('.jx-recommencer');
    if (!b) return;
    // Partie finie : « Autre partie » suffit.
    if (r) { if (p && (terminee(ecran, p) || p.s && p.s.remaniee && p.s.gagnant < 0)) r.setAttribute('hidden', ''); else r.removeAttribute('hidden'); }
    if (p && p.fini) {
      if (ecran === 'belote') b.innerHTML = Belote.vainqueur(p) < 0 ? 'Donne suivante' : 'Autre partie';
      if (ecran === 'dominos') b.innerHTML = Dominos.vainqueur(p) < 0 ? 'Manche suivante' : 'Autre partie';
      if (b.hasAttribute('hidden')) { b.removeAttribute('hidden'); signe(b, 'jx-entre'); }
      // Gagné à l'instant (pas une vieille partie rouverte) : la fête, une seule fois.
      var gagnee = p.fete !== true && jeuCourant() && jeuCourant().gagne(p);
      if (gagnee) compter(ecran, p);
      if (Anime && gagnee) {
        // Le temps que la dernière carte arrive, ou que la vague traverse la grille.
        var vague = jeuCourant().vague;
        if (vague) vague(p);
        // Il reste un mot caché : la fête attend qu'il soit trouvé. « Gagné ! » s'écrit seulement là où rien d'autre ne le
        // dit : sur un plateau, une photo ou les points de la fin, les confettis suffisent.
        var reste = ecran === 'mots' && Mots.resteCache(p), mot = p.record ? 'Record battu !' : ecran === 'paires' || ecran === 'mots' ? undefined : '';
        if (!reste) setTimeout(function () { if (parties[ecran] === p && p.fini) Anime.feter(vue, mot); }, vague ? 1500 : 500);
      }
      p.fete = true;
    }
    else b.setAttribute('hidden', '');
  }

  function menu(liste) {
    titreEl.textContent = 'Jeux';
    aide('');
    boutonsDuBas(null);
    if (window.PapoteLoisirs) bas.appendChild(bouton(RETOUR + '<span>Retour</span>', 'jx-entre', function () { montrer('loisirs'); }));
    var rang = el('div', 'jx-tuiles' + (liste.length > 6 ? ' six huit' : liste.length > 4 ? ' six' : liste.length > 3 ? ' quatre' : ''));
    var photos = hote.photos ? hote.photos() : [];
    for (var i = 0; i < liste.length; i++) {
      (function (j) {
        var t = el('button', 'jx-tuile jx-t-' + j.id + (commencee(j.id) ? ' commencee' : ''));
        t.setAttribute('data-jeu', j.id);
        t.appendChild(el('span', 'jx-dessin', dessinDuMenu(j.id, photos)));
        var texte = el('span', 'jx-texte');
        texte.appendChild(el('span', 'jx-nom', j.nom));
        t.appendChild(texte);
        if (commencee(j.id)) t.appendChild(el('span', 'jx-reprendre', 'Reprendre'));
        on(t, 'click', function () { if (NIVEAUX[j.id] && parties[j.id] && terminee(j.id, parties[j.id])) delete parties[j.id]; montrer(j.id); });
        rang.appendChild(t);
      })(liste[i]);
    }
    corps.appendChild(rang);
  }

  // Une partie attend dans ce jeu (à n'importe quel niveau) : sa tuile le dit.
  function commencee(id) {
    var p = parties[id];
    if (id === 'puzzle') return !!p && p.gardes.length > 0;
    if (aReprendre(id, p)) return true;
    for (var n in attente[id] || {}) return true;
    return false;
  }

  function dessinDuMenu(id, photos) {
    if (id === 'paires') {
      var face = '<i style="background-image:url(\'' + (photos[0] || IMAGES[0]) + '\')"></i>';
      return '<span class="jx-mini-cartes">' + face + '<i class="jx-mini-dos"></i>' + face + '</span>';
    }
    if (id === 'rami') {
      return '<span class="jx-mini-rami">' + Rami.carteHtml({ v: 9, c: 'C' }) + Rami.carteHtml({ v: 9, c: 'P' }) + Rami.carteHtml({ v: 9, c: 'K' }) + '</span>';
    }
    if (id === 'belote') {
      return '<span class="jx-mini-rami">' + Rami.carteHtml({ v: 11, c: 'C' }) + Rami.carteHtml({ v: 9, c: 'C' }) + Rami.carteHtml({ v: 1, c: 'C' }) + '</span>';
    }
    if (id === 'jetons') {
      return '<span class="jx-mini-jetons">' + Jetons.jetonHtml({ v: 7, c: 'B' }) + Jetons.jetonHtml({ v: 7, c: 'R' }) + Jetons.jetonHtml({ v: 7, c: 'V' }) + '</span>';
    }
    if (id === 'puzzle') return window.PapotePuzzle.dessinDuMenu();
    if (id === 'dominos') return '<span class="jx-mini-dominos">' + Dominos.dominoHtml(5, 3, true) + Dominos.dominoHtml(6, 6, true) + Dominos.dominoHtml(4, 2, true) + '</span>';
    if (id === 'dames') {
      var cases = '';
      for (var q = 0; q < 16; q++) cases += '<i' + ((q + (q >> 2)) % 2 ? ' class="f"' : '') + '>' + (q === 1 || q === 6 ? Dames.pieceHtml(-1) : q === 9 ? Dames.pieceHtml(2) : q === 12 ? Dames.pieceHtml(1) : '') + '</i>';
      return '<span class="jx-mini-damier">' + cases + '</span>';
    }
    if (id === 'mots') {
      var l = 'SOLEIAMOURLTJARDINEPCHATO', h = '<span class="jx-mini-grille">';
      for (var i = 0; i < 25; i++) h += '<i' + (i >= 5 && i <= 9 ? ' class="t' + (i === 5 ? ' t1' : i === 9 ? ' t2' : '') + '"' : '') + '>' + l.charAt(i) + '</i>';
      return h + '</span>';
    }
    return '';
  }

  // ---------- Les paires ----------

  // Pas assez de photos de la famille : de belles images très différentes complètent (Tanguy, 24/12 : pas de cartes à
  // jouer, trop pareilles, ni de dessins d'enfant). Elles sont dans l'APK ; sources et droits : LICENCES-IMAGES.md.
  var IMAGES = 'amandier baiser chardonneret danse dejeuner fuji glaneuses iris joconde laitiere lievre neige nuit-etoilee nympheas ombrelle parapluies perle terre vague venise voilier voyageur'.split(' ').map(function (n) { return 'images-paires/' + n + '.jpg'; });

  var SUITE = ['', '', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six'];
  // « Aide-moi », en bas à droite des paires et des mots mêlés ; il s'en va quand il n'y a plus rien à trouver.
  function boutonAide(id, p) {
    var b = bas.querySelector('.jx-aide-moi'), utile = !p.fini || (id === 'mots' && Mots.resteCache(p));
    if (!b) {
      b = bouton('Aide-moi', 'jx-aide-moi jx-entre', function () { MOTEURS[id].aideMoi(parties[id]); });
      bas.insertBefore(b, bas.querySelector('.jx-autre'));
    }
    if (utile) b.removeAttribute('hidden'); else b.setAttribute('hidden', '');
  }

  var Paires = {
    aide: function () {
      var p = parties.paires;
      if (p && p.fini) return p.record ? p.coups + ' coups, record battu !' : 'Tout est trouvé en ' + p.coups + ' coups';
      var n = p ? p.cartes.filter(function (c) { return c.etat === 'trouvee'; }).length / 2 : 0;
      return n ? n + (n > 1 ? ' paires' : ' paire') + ' sur ' + p.cartes.length / 2 : 'Trouvez deux photos pareilles';
    },
    vague: function (p) { Anime.vague(p.els, niveauDe('paires', p.niveau).parRang, 500); },
    // « Aide-moi » : une carte retournée, on montre sa jumelle ; sinon, deux cartes qui vont ensemble.
    aideMoi: function (p) {
      if (p.fini) return;
      if (p.ouvertes.length === 2) Paires.refermer(p);
      Paires.oublierAide(p);
      var a = p.ouvertes.length ? p.ouvertes[0] : -1, dos = [];
      for (var i = 0; i < p.cartes.length; i++) if (p.cartes[i].etat === 'dos') dos.push(i);
      if (a < 0) a = dos[alea(dos.length)];
      for (i = 0; i < p.cartes.length; i++) if (p.cartes[i].cle === p.cartes[a].cle && p.cartes[i].etat === 'dos') { p.els[i].className += ' indice'; signe(p.els[i]); }
      p.aidee = true;
      aide(p.ouvertes.length ? 'La même photo est ici' : 'Ces deux-là vont ensemble');
      garder();
    },
    oublierAide: function (p) { for (var i = 0; i < p.els.length; i++) p.els[i].classList.remove('indice'); },
    // Photo supprimée par la famille ou sortie du diaporama : la partie commencée avec elle ne se reprend pas (relecture
    // du 24/12). Les images de l'APK n'ont rien à voir avec la famille ; une photo toujours là dont le fichier manque
    // est remplacée (verifier).
    perime: function (p) {
      return p.cartes.some(function (c) { return IMAGES.indexOf(c.image) < 0 && !hote.photoLa(c.image); });
    },
    gagne: function () { return true; },
    entrer: function () { if (Anime) Anime.arriver(corps.querySelectorAll('.jx-carte'), 45); },
    creer: function (niv) {
      var n = niveauDe('paires', niv).paires;
      var photos = (hote.photosVariees ? hote.photosVariees() : []).slice(0, n), cartes = [];
      photos = photos.concat(melanger(IMAGES.slice()).slice(0, n - photos.length));
      for (var i = 0; i < n; i++) for (var k = 0; k < 2; k++) cartes.push({ cle: i, image: photos[i], etat: 'dos' });
      return { cartes: melanger(cartes), ouvertes: [], coups: 0, suite: 0, aidee: false, timer: null, commence: false, fini: false };
    },
    dessiner: function (p) {
      var plateau = el('div', 'jx-plateau n-' + p.niveau);
      p.els = [];
      for (var i = 0; i < p.cartes.length; i++) {
        (function (i) {
          var c = p.cartes[i];
          var b = el('button', 'jx-carte ' + c.etat);
          b.setAttribute('aria-label', 'Carte ' + (i + 1));
          b.appendChild(el('span', 'jx-dos'));
          var face = el('span', 'jx-face');
          face.style.backgroundImage = 'url(\'' + c.image + '\')';
          b.appendChild(face);
          on(b, 'click', function () { Paires.toucher(p, i); garder(); });
          p.els.push(b);
          plateau.appendChild(b);
        })(i);
      }
      corps.appendChild(plateau);
      boutonAide('paires', p);
      Paires.verifier(p);
    },
    // Photo effacée de la tablette depuis (partie laissée longtemps) : une image de l'APK prend sa place, des deux côtés.
    verifier: function (p) {
      var vues = {};
      p.cartes.forEach(function (c) {
        var adresse = c.image;
        if (vues[adresse] || IMAGES.indexOf(adresse) >= 0) return;
        vues[adresse] = true;
        var essai = new Image();
        essai.onerror = function () {
          var libre = melanger(IMAGES.filter(function (x) { return !p.cartes.some(function (y) { return y.image === x; }); }))[0];
          if (!libre) return;
          for (var i = 0; i < p.cartes.length; i++) {
            if (p.cartes[i].cle !== c.cle) continue;
            p.cartes[i].image = libre;
            p.els[i].querySelector('.jx-face').style.backgroundImage = 'url(\'' + libre + '\')';
          }
          garder();
        };
        essai.src = adresse;
      });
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
      Paires.oublierAide(p);
      aide(Paires.aide());
      Paires.etat(p, i, 'vue');
      p.ouvertes.push(i);
      if (p.ouvertes.length < 2) return;
      p.coups++;
      var a = p.ouvertes[0], b = p.ouvertes[1];
      if (p.cartes[a].cle === p.cartes[b].cle) {
        Paires.etat(p, a, 'trouvee'); Paires.etat(p, b, 'trouvee');
        if (Anime) { Anime.sauter(p.els[a], 380); Anime.sauter(p.els[b], 380); }
        p.ouvertes = [];
        var reste = 0;
        for (var k = 0; k < p.cartes.length; k++) if (p.cartes[k].etat !== 'trouvee') reste++;
        p.suite = (p.suite || 0) + 1;
        if (!reste) { p.fini = true; marquerFin(p); boutonAide('paires', p); }
        aide(!reste || p.suite < 2 ? Paires.aide() : (p.suite < SUITE.length ? SUITE[p.suite] : p.suite) + ' de suite !', !!reste);
      } else {
        p.suite = 0;
        // Une seconde pour regarder les deux photos, puis elles se retournent (Tanguy 09/12 : 2,5 s, trop long).
        quandVisible(p, function () { Paires.refermer(p); }, 1000);
      }
    }
  };

  // ---------- Mots mêlés ----------

  // Mots sans accent, de 3 à 10 lettres.
  var THEMES = [
    ['le jardin', 'ROSE TULIPE ARBUSTE PELOUSE GLYCINE RATEAU POTAGER TOMATE SALADE TONNELLE HAIE LILAS PERSIL RADIS SECATEUR SERRE COMPOST PIVOINE DAHLIA BECHE'],
    ['la cuisine', 'FOUR TARTE BOUILLON BEURRE FARINE SUCRE POIVRE COCOTTE CASSEROLE COUTEAU PAIN MIEL LOUCHE SAFRAN GRATIN MOUTARDE RAGOUT THYM LAURIER VINAIGRE'],
    ['les animaux', 'LYNX BLAIREAU LAPIN PINTADE VACHE CHEVAL MOUTON CANARD RENARD FAUCON SOURIS SANGLIER CERF HIBOU CHAMOIS LOUTRE BELETTE HERISSON CHEVREUIL CIGOGNE'],
    ['la mer', 'PLAGE SABLE VAGUE BATEAU PHARE CRABE MOUETTE PORT VOILE DUNE ALGUE GALET MAREE ECUME FALAISE HORIZON CHALUTIER ANCRE BOUEE TEMPETE'],
    ['les fruits', 'POMME POIRE CERISE FRAISE RAISIN ORANGE CITRON PRUNE FIGUE MELON ABRICOT BANANE NOIX CASSIS MYRTILLE FRAMBOISE GRENADE COING PECHE MANDARINE'],
    ['la maison', 'PORTE TABLE CHAISE LAMPE TAPIS RIDEAU SALON CHAMBRE BALCON MIROIR HORLOGE ARMOIRE TOITURE VOLET GRENIER ESCALIER PARQUET BUFFET FAUTEUIL CHEMINEE'],
    ['la musique', 'VALSE TANGO PIANO VIOLON HARPE FLUTE OPERA REFRAIN COUPLET CHORALE ORCHESTRE ACCORDEON GUITARE PARTITION RYTHME MELODIE TROMPETTE CONCERT CLARINETTE JAZZ'],
    ['la montagne', 'NEIGE SAPIN CHALET SOMMET LAC SENTIER ROCHER CORDEE LUGE MARMOTTE TORRENT ALPAGE REFUGE CHAMOIS GLACIER VALLEE CASCADE BOUQUETIN EDELWEISS CREVASSE'],
    ['les saisons', 'HIVER AUTOMNE PRINTEMPS PLUIE SOLEIL VENT ORAGE NUAGE FEUILLAGE GIVRE CHALEUR BRUME MOISSON VENDANGES AVERSE EQUINOXE CANICULE ROSEE BOURGEON SEMAILLES'],
    ['Paris', 'SEINE LOUVRE METRO BASTILLE MONTMARTRE OPERA BISTROT QUAIS PIGALLE BELLEVILLE TUILERIES PANTHEON MARAIS NATION KIOSQUE TERRASSE BOULEVARD ODEON INVALIDES CATACOMBES'],
    ['le cinéma', 'ACTRICE ACTEUR ECRAN FILM GABIN FERNANDEL BOURVIL BARDOT STUDIO SCENARIO CAMERA WESTERN COMEDIE AFFICHE FESTIVAL CANNES RAIMU SEANCE TOURNAGE VEDETTE'],
    ['le vin', 'CAVE TONNEAU BOUCHON VIGNE GRAPPE BORDEAUX BOURGOGNE CHABLIS CARAFE BOUQUET CEPAGE VENDANGE TERROIR SOMMELIER CHAMPAGNE MILLESIME BOUTEILLE COTEAU ROSE PRESSOIR'],
    ['les voyages', 'VALISE TRAIN AVION HOTEL PASSEPORT GARE BAGAGES CROISIERE ROUTE CARTE SOUVENIR GUIDE BILLET MUSEE DEPART ESCALE VENISE LISBONNE ATHENES AUBERGE'],
    ['les métiers', 'BOULANGER NOTAIRE MACON PLOMBIER COIFFEUR FACTEUR MENUISIER TAILLEUR LIBRAIRE BERGER HORLOGER JUGE AVOCAT MEUNIER FORGERON EPICIER PECHEUR TONNELIER VIGNERON POTIER'],
    ['la forêt', 'CHENE HETRE BOULEAU CHAMPIGNON CEPE GIROLLE FOUGERE MOUSSE SENTIER CLAIRIERE ECUREUIL RENARD GLAND BRUYERE BUCHERON CHATAIGNE HOUX RUISSEAU ECORCE TERRIER'],
    ['la couture', 'AIGUILLE BOBINE BOUTON CISEAUX DENTELLE ETOFFE FERMOIR GALON JUPE LAINE OURLET PATRON POCHE RUBAN SATIN SOIE TRICOT VELOURS DOUBLURE MERCERIE'],
    ['la boulangerie', 'BAGUETTE BRIOCHE CROISSANT ECLAIR FARINE FICELLE FLAN FOUR LEVURE MACARON MERINGUE CHAUSSON PATE PETRIN TARTE CROUTE FOURNIL GALETTE CHOUQUETTE SEIGLE'],
    ['la Provence', 'LAVANDE OLIVIER CIGALE MISTRAL AVIGNON ARLES MARSEILLE CASSIS PETANQUE PASTIS SANTON THYM GARRIGUE CALANQUE AIOLI CYPRES PAGNOL MANOSQUE TOULON LUBERON'],
    ['le train', 'GARE QUAI RAIL WAGON LOCOMOTIVE BILLET VOYAGEUR TUNNEL VIADUC SIGNAL HORAIRE COUCHETTE BAGAGE CONTROLEUR SIFFLET AIGUILLAGE BANQUETTE VAPEUR PORTIERE RETARD'],
    ['la fête', 'BAL MUSETTE LAMPION GUIRLANDE CONFETTI MANEGE GUINGUETTE DANSE FANFARE TOMBOLA CADEAU CHAMPAGNE GATEAU INVITATION ORCHESTRE BOUGIE COTILLON BALLON BUVETTE DEFILE'],
    ['la ferme', 'TRACTEUR ETABLE GRANGE FOIN PAILLE COQ POULE OIE DINDON CHEVRE BREBIS LAITERIE FROMAGE TROUPEAU CHARRUE MOISSON PRAIRIE ABREUVOIR CLOTURE BERGERIE'],
    ['les fleurs', 'ROSE TULIPE JONQUILLE MUGUET MARGUERITE OEILLET PENSEE IRIS JACINTHE GLAIEUL COQUELICOT BLEUET ORCHIDEE HORTENSIA LAVANDE MIMOSA JASMIN GERANIUM CROCUS AZALEE']
  ];
  var REMPLISSAGE = 'AAAEEEEIIOOUULNRSTTCDMPBGV';
  // Les thèmes pas encore joués, gardés : tous passent avant qu'un seul revienne.
  var themes = [], dernierTheme = -1;

  function grilleDeMots(mots, n) {
    var COLS = n.cols, RANGS = n.rangs, SENS = n.sens;
    for (var essai = 0; essai < 40; essai++) {
      var g = [], places = [], ok = true;
      for (var i = 0; i < COLS * RANGS; i++) g.push('');
      for (var m = 0; m < mots.length && ok; m++) {
        var mot = mots[m], pose = false;
        for (var t = 0; t < 300 && !pose; t++) {
          var s = SENS[alea(SENS.length)];
          var long = mot.length - 1;
          if ((s[0] && long >= RANGS) || (s[1] && long >= COLS)) continue;
          var r0 = (s[0] < 0 ? long : 0) + alea(RANGS - (s[0] ? long : 0));
          var c0 = (s[1] < 0 ? long : 0) + alea(COLS - (s[1] ? long : 0));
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
      if (p && p.fini) {
        if (!p.cache) return 'Tous les mots sont trouvés';
        return p.cache.trouve ? 'Le mot caché était ' + p.cache.mot : 'Il reste un mot caché de ' + p.cache.mot.length + ' lettres';
      }
      // La consigne suit le doigt : d'abord la première lettre, puis la dernière.
      return p && p.debut >= 0 ? 'Puis touchez sa dernière lettre' : 'Touchez la première lettre d’un mot';
    },
    gagne: function () { return true; },
    vague: function (p) { Anime.vague(p.cases, niveauDe('mots', p.niveau).cols, 600); },
    resteCache: function (p) { return !!p.cache && !p.cache.trouve; },
    // « Aide-moi » : la première lettre d'un mot est choisie à sa place ; un deuxième toucher montre aussi la dernière.
    aideMoi: function (p) {
      var pl = p.indice;
      if (pl && !pl.trouve && p.debut === pl.cases[0]) { p.cases[pl.cases[pl.cases.length - 1]].classList.add('indice'); signe(p.cases[pl.cases[pl.cases.length - 1]]); aide(pl.item ? 'Et il finit ici' : 'Et le mot caché finit ici'); return; }
      var reste = p.places.filter(function (x) { return !x.trouve; });
      pl = reste.length ? reste[alea(reste.length)] : Mots.resteCache(p) ? p.cache : null;
      if (!pl) return;
      Mots.choisirDebut(p, pl.cases[0]);
      p.indice = pl;
      if (pl.item) { pl.item.classList.add('cherche'); if (Anime) Anime.sauter(pl.item); }
      aide(pl.item ? '« ' + pl.mot + ' » commence ici' : 'Le mot caché commence ici');
    },
    entrer: function () { if (Anime) Anime.arriver(corps.querySelectorAll('.jx-rang'), 50); },
    perime: function () { return false; },
    creer: function (niv) {
      if (!themes.length) {
        themes = melanger(THEMES.map(function (x, i) { return i; }));
        if (themes[themes.length - 1] === dernierTheme) themes.unshift(themes.pop());
      }
      var t = dernierTheme = themes.pop();
      var n = niveauDe('mots', niv), tous = melanger(THEMES[t][1].split(' ')), mots = [];
      for (var i = 0; i < tous.length && mots.length < n.mots; i++) mots.push(tous[i]);
      mots.sort(function (a, b) { return b.length - a.length; });
      // Un mot du même thème est caché en plus, hors de la liste : une surprise pour la fin, ou pour qui le voit avant.
      var secret = tous.slice(mots.length).filter(function (s) {
        return s.length > 3 && s.length < 9 && mots.every(function (m) { var r = m.split('').reverse().join(''); return m.indexOf(s) < 0 && s.indexOf(m) < 0 && r.indexOf(s) < 0 && s.indexOf(r) < 0; });
      })[0];
      var g = secret ? grilleDeMots(mots.concat(secret), n) : null, cache = g ? g.places.pop() : null;
      while (!g) { g = grilleDeMots(mots, n); if (!g) mots.pop(); } // presque jamais : un mot de moins
      return { theme: THEMES[t][0], lettres: g.lettres, places: g.places, cache: cache, debut: -1, couleur: 0, commence: false, fini: false };
    },
    dessiner: function (p) {
      var n = niveauDe('mots', p.niveau), COLS = n.cols, RANGS = n.rangs;
      var zone = el('div', 'jx-mots n-' + p.niveau);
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
      cote.appendChild(el('p', 'jx-theme', majuscule(p.theme)));
      var mots = el('div', 'jx-mots-liste');
      cote.appendChild(mots);
      p.items = [];
      var liste = p.places.slice().sort(function (a, b) { return a.mot < b.mot ? -1 : 1; });
      for (var k = 0; k < liste.length; k++) {
        var li = el('p', 'jx-mot-a-trouver', liste[k].mot);
        liste[k].item = li;
        mots.appendChild(li);
      }
      zone.appendChild(grille); zone.appendChild(cote);
      corps.appendChild(zone);
      // Mots déjà trouvés (partie reprise).
      for (k = 0; k < p.places.length; k++) if (p.places[k].trouve) Mots.peindre(p, p.places[k], p.places[k].teinte);
      if (p.cache && p.cache.trouve) Mots.peindre(p, p.cache, -1);
      boutonAide('mots', p);
      if (p.debut >= 0) p.cases[p.debut].classList.add('debut');
      Mots.ecouter(p, grille);
    },
    peindre: function (p, place, n) {
      for (var k = 0; k < place.cases.length; k++) p.cases[place.cases[k]].className = 'jx-case trouve ' + (n < 0 ? 'or' : 'c' + n % 5);
      if (place.item) place.item.className = 'jx-mot-a-trouver trouve';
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
        if (i >= 0) { Mots.toucher(p, i); garder(); }
      });
      // Doigt glissé d'une lettre à une autre : compte comme « première puis dernière lettre ».
      on(grille, 'touchstart', function (e) { depart = caseDe(e.target); });
      on(grille, 'touchend', function (e) {
        var t = e.changedTouches && e.changedTouches[0];
        var fin = t ? caseDe(document.elementFromPoint(t.clientX, t.clientY)) : -1;
        if (depart >= 0 && fin >= 0 && fin !== depart) {
          sansClic = Date.now() + 500;
          if (p.debut >= 0) Mots.choisirDebut(p, -1);
          Mots.toucher(p, depart); Mots.toucher(p, fin); garder();
        }
        depart = -1;
      });
    },
    choisirDebut: function (p, i) {
      if (p.debut >= 0) p.cases[p.debut].classList.remove('debut');
      if (p.indice) {
        p.cases[p.indice.cases[p.indice.cases.length - 1]].classList.remove('indice');
        if (p.indice.item) p.indice.item.classList.remove('cherche');
        p.indice = null;
      }
      p.debut = i;
      if (i >= 0) { p.cases[i].classList.add('debut'); signe(p.cases[i]); }
      if (ecran === 'mots' && parties.mots === p) aide(Mots.aide());
    },
    // Les cases de a à b quand elles sont sur une même ligne (droite, debout ou en biais), sinon null.
    ligne: function (a, b, COLS) {
      var ra = Math.floor(a / COLS), ca = a % COLS, rb = Math.floor(b / COLS), cb = b % COLS;
      var dr = rb - ra, dc = cb - ca, n = Math.max(Math.abs(dr), Math.abs(dc));
      if (!n || (dr && dc && Math.abs(dr) !== Math.abs(dc))) return null;
      var out = [];
      for (var k = 0; k <= n; k++) out.push((ra + (dr / n) * k) * COLS + ca + (dc / n) * k);
      return out;
    },
    toucher: function (p, i) {
      if (p.fini && !Mots.resteCache(p)) { signe(p.cases[i]); return; }
      if (p.debut < 0) { Mots.choisirDebut(p, i); return; }
      if (p.debut === i) { Mots.choisirDebut(p, -1); signe(p.cases[i]); return; }
      // Les lettres de la première touchée à celle-ci, si elles sont alignées, forment-elles un mot de la liste ?
      // Dans un sens ou dans l'autre, et où que soit le mot : s'il apparaît deux fois par hasard, les deux comptent.
      var cases = Mots.ligne(p.debut, i, niveauDe('mots', p.niveau).cols);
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
          // Les lettres sautent l'une après l'autre, puis le mot de la liste.
          if (Anime) {
            for (var q = 0; q < cases.length; q++) Anime.sauter(p.cases[cases[q]], q * 70);
            Anime.sauter(pl.item, cases.length * 70);
          }
          var reste = 0;
          for (var m = 0; m < p.places.length; m++) if (!p.places[m].trouve) reste++;
          if (!reste) { p.fini = true; aide(Mots.aide()); marquerFin(p); boutonAide('mots', p); }
          return;
        }
        if (Mots.resteCache(p) && (p.cache.mot === lu || p.cache.mot === envers)) {
          p.cache.trouve = true; p.cache.cases = cases; p.commence = true;
          Mots.choisirDebut(p, -1);
          Mots.peindre(p, p.cache, -1);
          if (Anime) { for (q = 0; q < cases.length; q++) Anime.sauter(p.cases[cases[q]], q * 70); if (p.fini) Anime.feter(vue, 'Bien vu !'); }
          boutonAide('mots', p);
          aide(p.fini ? Mots.aide() : 'Vous avez trouvé le mot caché !', !p.fini);
          return;
        }
      }
      // Pas un mot : la lettre touchée devient la nouvelle première lettre (rien à annuler).
      Mots.choisirDebut(p, i);
    }
  };

  // ---------- Rami contre l'ordinateur ----------
  // Les règles sont dans rami.js (PapoteRami) ; ici seulement l'écran. Mamie touche ses cartes pour les choisir
  // (elles montent), puis « Poser » (3 cartes ou plus) ou « Jeter » (une carte). Une carte choisie puis une combinaison
  // de la table : elle s'y ajoute. Jamais « perdu » : quand l'ordinateur finit, on le dit simplement.

  var RANGS_CARTE = { 1: 'A', 11: 'V', 12: 'D', 13: 'R' };
  var SIGNES = { P: '♠', C: '♥', K: '♦', T: '♣' };
  var NOMS_COULEUR = { P: 'pique', C: 'cœur', K: 'carreau', T: 'trèfle' };
  var NOMS_VALEUR = { 1: 'l’as', 11: 'le valet', 12: 'la dame', 13: 'le roi' };
  function nomCarte(c) {
    if (c.c === 'J') return 'un joker';
    return (NOMS_VALEUR[c.v] || 'le ' + c.v) + ' de ' + NOMS_COULEUR[c.c];
  }
  // Valet, dame et roi : la lettre seule, sans petit dessin (Tanguy, 29/12 : « mets rien, c'est plus simple »).
  var ATTENTE_ORDI = 1100; // le temps de voir que c'est à l'ordinateur

  var Rami = {
    carteHtml: function (c, cls) {
      if (c.c === 'J') return '<span' + dataId(c) + ' class="jx-c joker' + (cls ? ' ' + cls : '') + '"><b>★</b><i>Joker</i></span>';
      var rouge = c.c === 'C' || c.c === 'K';
      return '<span' + dataId(c) + ' class="jx-c ' + (rouge ? 'r' : 'n') + (cls ? ' ' + cls : '') + '"><b>' + (RANGS_CARTE[c.v] || c.v) + '</b><em>' + SIGNES[c.c] + '</em><i>' + SIGNES[c.c] + '</i></span>';
    },
    aide: function () {
      var p = parties.rami;
      if (!p) return '';
      var s = p.s;
      if (s.gagnant >= 0) return ''; // la fin s'écrit en grand (finDePartie)
      if (s.tour === 1) return 'Anatole joue…';
      if (s.etape === 'piocher') return 'Prenez une carte';
      var n = p.sel.length;
      if (!n) return 'Touchez la carte à jeter';
      if (n === 1) {
        var va = window.PapoteRami.places(s, 0, p.sel).length;
        if (!va) return 'Touchez « Jeter » pour la jeter';
        return s.aPose[0] ? 'Posez-la sur ce qui s’allume, ou jetez-la' : 'Elle va sur la table, après vos 51 points';
      }
      if (s.aPose[0] && window.PapoteRami.places(s, 0, p.sel).length) return 'Posez-les sur ce qui s’allume';
      if (n === 2) return 'Il faut au moins 3 cartes pour poser';
      return aideDePose(window.PapoteRami, Rami.decouper, s.mains[0].filter(function (c) { return p.sel.indexOf(c.id) >= 0; }), s.aPose[0], 'cartes');
    },
    perime: function () { return false; },
    gagne: function (p) { return p.s.gagnant === 0; },
    entrer: function () { distribuer(corps.querySelector('[data-rami=pioche] .jx-dos-c')); },
    // Une carte neuve vient de la pioche si elle arrive dans la main de Mamie, sinon de chez l'ordinateur.
    origine: function (e) { return dejaPosee(e) ? null : corps.querySelector(dansMaMain(e) ? '[data-rami=pioche] .jx-dos-c' : '.jx-ordi-nb .jx-visage'); },
    creer: function () {
      return { s: window.PapoteRami.nouvellePartie(), sel: [], commence: false, fini: false, timer: null };
    },
    dessiner: function (p) {
      var s = p.s;
      var zone = el('div', 'jx-rami-jeu');
      var haut = el('div', 'jx-rami-haut');
      // À gauche : combien de cartes il reste à l'ordinateur, puis la pioche et la carte jetée. Tout le reste de la
      // largeur va à la table, qui se remplit vers la fin de la partie (Tanguy, 23/12).
      var gauche = el('div', 'jx-gauche');
      var nb = s.mains[1].length;
      gauche.appendChild(el('p', 'jx-ordi-nb', visage(3) + '<span>Anatole<br>' + nb + (nb > 1 ? ' cartes' : ' carte') + '</span>'));
      var tas = el('div', 'jx-tas');
      var pioche = el('button', 'jx-pile');
      pioche.setAttribute('data-rami', 'pioche');
      pioche.appendChild(el('span', 'jx-dos-c grand'));
      pioche.appendChild(el('span', 'jx-lab', 'Pioche'));
      on(pioche, 'click', function () { Rami.piocher(p, 'pioche'); });
      var jetee = el('button', 'jx-pile');
      jetee.setAttribute('data-rami', 'jetee');
      var dessus = s.jetees[s.jetees.length - 1];
      jetee.appendChild(dessus ? el('span', 'jx-pile-c', Rami.carteHtml(dessus)) : el('span', 'jx-vide'));
      jetee.appendChild(el('span', 'jx-lab', 'Carte jetée'));
      on(jetee, 'click', function () { Rami.piocher(p, 'jetee'); });
      if (s.tour === 0 && s.etape === 'piocher' && s.gagnant < 0) { pioche.className += ' a-toucher'; if (dessus) jetee.className += ' a-toucher'; }
      tas.appendChild(pioche); tas.appendChild(jetee);
      gauche.appendChild(tas);
      haut.appendChild(gauche);
      // La table.
      var table = el('div', 'jx-zone jx-table');
      table.appendChild(el('p', 'jx-lab', 'Sur la table'));
      var combis = el('div', 'jx-combis');
      for (var n = 0; n < s.table.length; n++) {
        (function (n) {
          var t = s.table[n], b = el('button', 'jx-combi' + (t.joueur === 1 ? ' ordi' : '') + (p.neuves && p.neuves.indexOf(n) >= 0 ? ' neuve' : ''));
          b.setAttribute('data-combi', String(n));
          var h = '';
          for (var k = 0; k < t.cartes.length; k++) h += Rami.carteHtml(t.cartes[k], 'p');
          b.innerHTML = h;
          on(b, 'click', function () { Rami.completer(p, n); });
          combis.appendChild(b);
        })(n);
      }
      table.appendChild(combis);
      haut.appendChild(table);
      zone.appendChild(haut);
      zone.appendChild(el('div', 'jx-etapes'));
      // La main de Mamie, rangée comme on la tient.
      var main = el('div', 'jx-main');
      var cartes = window.PapoteRami.trierMain(s.mains[0]);
      // Les cartes se chevauchent juste ce qu'il faut pour tenir sur la largeur de l'écran.
      var pas = cartes.length > 1 ? Math.min(11, (150 - 13) / (cartes.length - 1)) : 0;
      for (var j = 0; j < cartes.length; j++) {
        (function (c, j) {
          var b = el('button', Rami.classe(p, c.id), Rami.carteHtml(c));
          b.setAttribute('data-carte', String(c.id));
          if (j) b.style.marginLeft = (pas - 13) + 'vmin';
          on(b, 'click', function () { Rami.choisir(p, c.id, b); });
          main.appendChild(b);
        })(cartes[j], j);
      }
      if (s.gagnant >= 0) main = finDePartie(s, 'cartes', Rami.carteHtml);
      zone.appendChild(main);
      corps.appendChild(zone);
      p.mainEl = main;
      rangerTable(p, table, combis, s.table.map(function (t) { return t.cartes; }), Rami.dessiner);
      Rami.boutons(p);
      // Partie reprise au tour de l'ordinateur (Papote relancée pendant qu'il « réfléchissait ») : il rejoue.
      if (s.tour === 1 && s.gagnant < 0 && !p.timer) Rami.tourOrdi(p);
    },
    redessiner: function (p) {
      if (ecran !== 'rami' || parties.rami !== p) return;
      redessinerAnime(function () { Rami.dessiner(p); }, Rami.origine, null, p.geste ? VOL_GESTE : 0);
      if (Anime && p.s.gagnant >= 0) Anime.arriver(corps.querySelectorAll('.jx-fin-mot, .jx-fin-reste > span'), 70, 500);
      aide(Rami.aide());
      marquerFin(p);
      garder();
    },
    // « Poser » et « Jeter » à droite de la barre du bas, seulement quand ils servent.
    boutons: function (p) {
      var s = p.s, n = p.sel.length, jouer = s.tour === 0 && s.etape === 'jouer' && s.gagnant < 0;
      var poser = bas.querySelector('.jx-poser'), jeter = bas.querySelector('.jx-jeter'), aideMoi = bas.querySelector('.jx-aide-moi');
      if (!poser) {
        aideMoi = bouton('Aide-moi', 'jx-aide-moi', function () { Rami.aideMoi(parties.rami); });
        bas.appendChild(aideMoi);
        poser = bouton('Poser', 'jx-poser plein', function () { Rami.poser(parties.rami); });
        jeter = bouton('Jeter', 'jx-jeter plein', function () { Rami.jeter(parties.rami); });
        bas.appendChild(poser); bas.appendChild(jeter);
      }
      if (jouer && n >= 3) poser.removeAttribute('hidden'); else poser.setAttribute('hidden', '');
      // « Jeter » reste là tant qu'il faut jeter : c'est ce qui finit le tour (Tanguy, 29/12). Bleu quand une carte est levée.
      if (jouer) jeter.removeAttribute('hidden'); else jeter.setAttribute('hidden', '');
      jeter.classList[n === 1 ? 'add' : 'remove']('plein');
      if (s.tour === 0 && s.gagnant < 0) aideMoi.removeAttribute('hidden'); else aideMoi.setAttribute('hidden', '');
      allumer(p, jouer && s.aPose[0] ? window.PapoteRami : null);
      montrerEtapes('rami', p);
    },
    etapes: function (p) {
      var s = p.s;
      if (s.gagnant >= 0) return null;
      if (s.tour === 1) return [[p.geste || 'Anatole joue…', 'lui']];
      var pris = s.etape === 'jouer', n = p.sel.length;
      return [['Prenez une carte', pris ? 'fait' : 'ici'], ['Posez, si vous voulez', pris ? n >= 3 ? 'ici' : 'libre' : ''], ['Jetez une carte', pris ? n < 3 ? 'ici' : 'libre' : '']];
    },
    rappel: function (p) { return p.s.etape === 'piocher' ? 'À vous : prenez une carte' : p.sel.length >= 3 ? 'Touchez « Poser »' : 'Pour finir votre tour, jetez une carte'; },
    classe: function (p, id) {
      return 'jx-carte-main' + (p.sel.indexOf(id) >= 0 ? ' choisie' : '') + (p.nouvelle === id ? ' nouvelle' : '');
    },
    // « Aide-moi » (Tanguy, 23/12) : montre un coup possible (cartes levées, pile ou combinaison entourée), ne le joue pas.
    aideMoi: function (p) {
      var s = p.s, c = window.PapoteRami.conseil(s, 0);
      if (!c) return;
      var entourer = function (sel) {
        var e = corps.querySelector(sel);
        if (!e) return;
        e.classList.add('jx-conseil');
        signe(e);
      };
      if (c.quoi === 'jetee' || c.quoi === 'pioche') {
        entourer('[data-rami=' + c.quoi + ']');
        aide(c.quoi === 'jetee' ? 'La carte jetée vous sert : prenez-la' : 'Prenez une carte dans la pioche', true);
        return;
      }
      p.sel = c.quoi === 'poser' ? c.ids.slice() : [c.id];
      if (c.quoi === 'completer') p.montrer = c.combinaison; // la bonne page de la table
      Rami.redessiner(p);
      if (c.quoi === 'poser') aide('Ces cartes se posent : touchez « Poser »', true);
      else if (c.quoi === 'completer') { entourer('[data-combi="' + c.combinaison + '"]'); aide('Elle va sur la table : touchez l’entourée', true); }
      // Pourquoi celle-ci (Tanguy, 29/12) : la raison reste écrite jusqu'au prochain toucher.
      else aide(c.seule ? 'Jetez-la : elle ne va avec aucune autre' : 'Jetez-la : c’est la moins utile');
    },
    erreur: function (p, raison) {
      aide(raison, true);
      if (p.mainEl) signe(p.mainEl, 'jx-non');
    },
    piocher: function (p, source) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(corps.querySelector('[data-rami=' + source + ']')); return; }
      if (s.etape !== 'piocher') { aide('Vous avez déjà pioché. Posez si vous voulez, sinon jetez une carte', true); return; } // sa main ne tremble pas : on croirait qu'il faut jouer (Tanguy, 29/12)
      var r = window.PapoteRami.piocher(s, 0, source);
      if (!r.ok) { Rami.erreur(p, r.raison); return; }
      p.commence = true; p.neuves = null;
      p.nouvelle = r.carte.id; // la carte prise est entourée : on voit tout de suite laquelle c'est
      Rami.redessiner(p);
    },
    choisir: function (p, id, b) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(b); return; }
      if (s.etape === 'piocher') { aide('Prenez d’abord une carte', true); var un = corps.querySelector('.jx-etape.ici'); if (un) signe(un, 'jx-rappel'); return; }
      var i = p.sel.indexOf(id);
      if (i >= 0) p.sel.splice(i, 1); else p.sel.push(id);
      b.className = Rami.classe(p, id);
      Rami.boutons(p);
      var loin = s.aPose[0] ? allumer(p, window.PapoteRami) : -1;
      if (loin >= 0) { p.montrer = loin; Rami.redessiner(p); return; }
      aide(Rami.aide());
      garder();
    },
    poser: function (p) {
      var s = p.s, cartes = [];
      for (var i = 0; i < s.mains[0].length; i++) if (p.sel.indexOf(s.mains[0][i].id) >= 0) cartes.push(s.mains[0][i]);
      var groupes = Rami.decouper(cartes);
      if (!groupes) {
        var c = window.PapoteRami.combinaison(cartes);
        Rami.erreur(p, c.raison || 'Ces cartes ne forment pas une combinaison');
        return;
      }
      var r = window.PapoteRami.poser(s, 0, groupes.map(function (g) { return g.map(function (c) { return c.id; }); }));
      if (!r.ok) { Rami.erreur(p, r.raison); return; }
      p.sel = [];
      if (s.gagnant === 0) p.fini = true;
      Rami.redessiner(p);
    },
    completer: function (p, n) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0 || s.etape !== 'jouer') { signe(corps.querySelector('[data-combi="' + n + '"]')); return; }
      if (!p.sel.length || !s.aPose[0]) { aide(!s.aPose[0] ? 'D’abord, posez 51 points de votre main' : 'Touchez d’abord votre carte', true); return; }
      var r = window.PapoteRami.completerAvec(s, 0, p.sel, n);
      if (!r.ok) { Rami.erreur(p, r.raison); return; }
      p.sel = [];
      if (s.gagnant === 0) p.fini = true;
      Rami.redessiner(p);
      if (r.joker) aide('Le joker revient dans votre main', true);
    },
    jeter: function (p) {
      var s = p.s;
      // Plusieurs cartes levées et on préfère jeter : elles redescendent, rien n'oblige à poser (Tanguy, 29/12).
      if (p.sel.length > 1) { p.sel = []; Rami.redessiner(p); aide('Touchez la carte à jeter'); return; }
      if (!p.sel.length) { aide('Touchez d’abord la carte à jeter', true); return; }
      var r = window.PapoteRami.jeter(s, 0, p.sel[0]);
      if (!r.ok) { Rami.erreur(p, r.raison); return; }
      p.sel = []; p.nouvelle = null;
      if (r.fini) p.fini = true;
      Rami.redessiner(p);
      if (!r.fini) Rami.tourOrdi(p);
    },
    tourOrdi: function (p) {
      quandVisible(p, function () {
        montrerTour('rami', p, function (s) { return window.PapoteRami.ordiJoue(s, null, niveauDe('rami', p.niveau).ordi); }, Rami.refaire, Rami.redessiner, function (coups) {
          var dernier = coups[coups.length - 1];
          if (p.fini || !dernier || dernier.coup !== 'jeter') return;
          var posees = coups.some(function (c) { return c.coup === 'poser' || c.coup === 'completer'; });
          aide((posees ? 'Anatole a posé, puis jeté ' : 'Anatole a jeté ') + nomCarte(dernier.carte), true);
        }, Rami.dire, function (c) {
          var jetee = c.source === 'jetee';
          Anime.prendre(jetee ? Rami.carteHtml(c.carte) : '<span class="jx-dos-c grand"></span>', corps.querySelector('[data-rami=' + (jetee ? 'jetee' : 'pioche') + '] > span'), corps.querySelector('.jx-ordi-nb .jx-visage'), corps, VOL_PRISE);
        });
      }, ATTENTE_ORDI);
    },
    // Ce qu'Anatole fait, en quelques mots, au moment où il le fait.
    dire: function (c) {
      if (c.coup === 'piocher') return c.source === 'jetee' ? 'Anatole prend la carte jetée' : 'Anatole pioche une carte';
      if (c.coup === 'poser') return 'Anatole pose ' + c.groupes[0].length + ' cartes';
      return 'Anatole ' + (c.coup === 'completer' ? 'ajoute ' : 'jette ') + nomCarte(c.carte) + (c.coup === 'completer' ? ' à la table' : '');
    },
    refaire: function (s, c) {
      var R = window.PapoteRami;
      if (c.coup === 'piocher') { R.piocher(s, 1, c.source); s.mains[1][s.mains[1].length - 1] = c.carte; }
      if (c.coup === 'poser') { s.aPose[1] = true; R.poser(s, 1, [c.groupes[0].map(function (k) { return k.id; })]); }
      if (c.coup === 'completer') R.completer(s, 1, c.carte.id, c.combinaison);
    },
    // Les cartes choisies, découpées en combinaisons justes (toutes les cartes servent), sinon null.
    decouper: function (cartes) {
      var R = window.PapoteRami;
      if (cartes.length < 3) return null;
      if (R.combinaison(cartes).ok) return [cartes];
      if (cartes.length > 14) return null; // au-delà, trop long à chercher sur la tablette
      // Essais de toutes les façons de faire un premier groupe contenant la première carte (14 cartes au plus).
      var premiere = cartes[0], reste = cartes.slice(1), n = reste.length;
      for (var masque = 0; masque < (1 << n); masque++) {
        var g = [premiere], autres = [];
        for (var k = 0; k < n; k++) ((masque >> k) & 1 ? g : autres).push(reste[k]);
        if (g.length < 3 || autres.length < 3 && autres.length) continue;
        if (!R.combinaison(g).ok) continue;
        var suite = Rami.decouper(autres);
        if (suite) return [g].concat(suite);
      }
      return null;
    }
  };

  // ---------- Belote contre l'ordinateur (23/12) ----------
  // Les règles sont dans belote.js (PapoteBelote). Mamie (en bas) joue avec Philomène en face, contre Basile
  // à gauche et Anatole à droite (JOUEURS). Une partie va à 501 points, en plusieurs donnes. Les cartes qu'elle n'a pas le droit de jouer sont pâlies.

  // Ordre de jeu 0 → 1 → 2 → 3 : dans le sens des aiguilles d'une montre (Tanguy, 29/12, pour tous les jeux).
  var NOMS_JOUEUR = ['vous', JOUEURS[1].nom, JOUEURS[2].nom, JOUEURS[3].nom];
  var BUT_BELOTE = 501;
  var ATTENTE_BELOTE = 1300;  // entre deux cartes des ordinateurs
  var ATTENTE_PAROLE = 1600;  // chacun parle à son tour pour l'atout, le temps de lire sa bulle (Tanguy, 29/12)
  var ATTENTE_PREND = 2600;   // quelqu'un prend : on le lit avant que les cartes partent
  var ATTENTE_PLI = 2200;     // le temps de voir le pli fini avant qu'il soit ramassé

  function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function couleurHtml(c) { return '<span class="' + (c === 'C' || c === 'K' ? 'jx-rouge' : 'jx-noir') + '">' + SIGNES[c] + '</span>'; }

  var Belote = {
    aide: function () {
      var p = parties.belote;
      if (!p) return '';
      var s = p.s;
      if (s.etape === 'rien') return 'Personne n’a pris : on redistribue';
      if (s.etape === 'fini') return Belote.fin(p);
      if (s.etape === 'enchere') {
        if (p.prend) return majuscule(NOMS_JOUEUR[s.tour]) + ' prend à ' + NOMS_COULEUR[p.prend];
        if (s.tour !== 0) return majuscule(NOMS_JOUEUR[s.tour]) + ' réfléchit…';
        return s.tourEnchere === 1 ? 'Prenez-vous à ' + NOMS_COULEUR[s.retournee.c] + ' ?' : 'Choisissez l’atout, ou passez';
      }
      if (p.vuPli) {
        var g = s.plis[s.plis.length - 1].gagnant;
        return g === 0 ? 'Vous gagnez le pli' : majuscule(NOMS_JOUEUR[g]) + ' gagne le pli';
      }
      if (s.tour !== 0) return majuscule(NOMS_JOUEUR[s.tour]) + ' joue…';
      return s.pli.length ? 'À vous : touchez une carte' : 'À vous de commencer';
    },
    /*
     * L'ardoise (Tanguy, 25/12) : les donnes s'additionnent jusqu'à 501 points, et la partie se garde d'un jour à
     * l'autre. p.ardoise = [vous, eux] ; p.compte : la donne finie y est déjà écrite.
     */
    vainqueur: function (p) {
      var a = p.ardoise;
      return Math.max(a[0], a[1]) < BUT_BELOTE || a[0] === a[1] ? -1 : a[0] > a[1] ? 0 : 1;
    },
    finirDonne: function (p) {
      p.fini = true;
      if (p.compte) return;
      p.compte = true;
      for (var i = 0; i < 2; i++) p.ardoise[i] += p.s.resultat.marque[i];
    },
    fin: function (p) {
      var r = p.s.resultat, nous = r.marque[0], eux = r.marque[1], v = Belote.vainqueur(p);
      if (v === 0) return 'Vous gagnez la partie, bravo !';
      if (v === 1) return 'Anatole et Basile gagnent la partie';
      if (r.capot === 0) return 'Tous les plis sont pour vous !';
      // Le preneur n'a pas fait assez de points : toute la donne va à l'autre équipe, on dit pourquoi (24/12).
      if (!r.reussi && r.capot < 0) return nous > eux ? 'Pour vous ! L’autre équipe est « dedans »' : 'Votre équipe est « dedans »';
      return nous > eux ? 'La donne est pour vous !' : 'La donne est pour Anatole et Basile';
    },
    perime: function () { return false; },
    gagne: function (p) { return !!p.compte && Belote.vainqueur(p) === 0; }, // la fête à 501, pas à chaque donne
    entrer: function () { distribuer(corps.querySelector('.jx-bel-joueur.j2')); },
    origine: function (e) {
      if (dansMaMain(e)) return corps.querySelector('.jx-bel-joueur.j2');
      var j = /\bj([123])\b/.exec(e.parentNode.className);
      return j ? corps.querySelector('.jx-bel-joueur.j' + j[1]) : null;
    },
    // avant : la donne finie. La suivante continue son ardoise et change de donneur ; à 501, on repart de zéro.
    creer: function (niv, avant) {
      var suite = avant && Belote.vainqueur(avant) < 0;
      return { s: window.PapoteBelote.nouvelleDonne(suite ? (avant.s.donneur + 1) % 4 : 3), ardoise: suite ? avant.ardoise : [0, 0], compte: false, commence: false, fini: false, timer: null, vuPli: 0 };
    },
    dessiner: function (p) {
      var s = p.s, B = window.PapoteBelote;
      var zone = el('div', 'jx-belote');
      // En haut : l'atout et qui a pris, le partenaire, les plis de chaque équipe.
      var haut = el('div', 'jx-bel-haut');
      var info = s.atout ? 'Atout ' + NOMS_COULEUR[s.atout] + ' ' + couleurHtml(s.atout) + '<small>Pris par ' + NOMS_JOUEUR[s.preneur] + '</small>' : 'On choisit l’atout';
      haut.appendChild(el('p', 'jx-bel-info', info));
      haut.appendChild(Belote.joueur(p, 2));
      var plis = [0, 0];
      for (var i = 0; i < s.plis.length; i++) plis[B.equipe(s.plis[i].gagnant)]++;
      haut.appendChild(el('p', 'jx-bel-plis', 'Plis<span class="nous">Vous ' + plis[0] + '</span><span>Eux ' + plis[1] + '</span>' +
        '<b class="jx-ardoise">Partie<i>' + p.ardoise[0] + '</i><i>' + p.ardoise[1] + '</i></b>'));
      zone.appendChild(haut);
      // Au milieu : à gauche, le tapis (pli en cours ou choix de l'atout), à droite.
      var milieu = el('div', 'jx-bel-milieu');
      milieu.appendChild(Belote.joueur(p, 1));
      var tapis = el('div', 'jx-tapis');
      if (s.etape === 'enchere' || s.etape === 'rien') tapis.appendChild(Belote.enchere(p));
      else if (s.etape === 'fini' && !p.vuPli) tapis.appendChild(Belote.bilan(p));
      else {
        var gagnant = !s.pli.length && p.vuPli ? s.plis[s.plis.length - 1].gagnant : -1;
        var cartes = s.pli.length ? s.pli : (p.vuPli ? s.plis[s.plis.length - 1].cartes : []);
        for (var k = 0; k < cartes.length; k++) {
          var place = el('span', 'jx-pli j' + cartes[k].joueur + (cartes[k].joueur === gagnant ? ' gagne' : ''), Rami.carteHtml(cartes[k].carte));
          tapis.appendChild(place);
        }
      }
      // L'atout en gros sur le tapis, sous les yeux pendant toute la donne.
      if (s.atout && !tapis.querySelector('.jx-bilan')) tapis.insertBefore(el('div', 'jx-atout', couleurHtml(s.atout) + '<small>Atout</small>'), tapis.firstChild);
      milieu.appendChild(tapis);
      milieu.appendChild(Belote.joueur(p, 3));
      zone.appendChild(milieu);
      // En bas : la main de Mamie, atout d'abord ; ce qu'elle ne peut pas jouer est pâli.
      var main = el('div', 'jx-main jx-bel-main');
      var tri = B.trierMain(s.mains[0], s.atout);
      var aMoi = s.etape === 'jeu' && s.tour === 0 && !p.vuPli;
      var permis = aMoi ? B.coupsPermis(s, 0).map(function (c) { return c.id; }) : [];
      for (var j = 0; j < tri.length; j++) {
        (function (c, j) {
          var b = el('button', 'jx-carte-main' + (aMoi && permis.indexOf(c.id) < 0 ? ' interdite' : ''), Rami.carteHtml(c));
          b.setAttribute('data-carte', String(c.id));
          if (j) b.style.marginLeft = '-1vmin';
          on(b, 'click', function () { Belote.jouer(p, c.id, b); });
          main.appendChild(b);
        })(tri[j], j);
      }
      zone.appendChild(main);
      corps.appendChild(zone);
      p.mainEl = main;
      Belote.suite(p);
    },
    // La donne finie, en grand sur le tapis : ce qu'elle rapporte, le total, et le chemin jusqu'à 501.
    bilan: function (p) {
      var m = p.s.resultat.marque, t = p.ardoise, box = el('div', 'jx-bilan');
      ['Vous', 'Eux'].forEach(function (nom, i) {
        var l = el('div', 'jx-bilan-l' + (t[i] > t[1 - i] ? ' mieux' : ''), '<span>' + nom + '</span><i><u></u></i><em>+ ' + m[i] + '</em><b>' + t[i] + '</b>');
        l.querySelector('u').style.width = Math.min(100, t[i] * 100 / BUT_BELOTE) + '%';
        box.appendChild(l);
      });
      if (Belote.vainqueur(p) < 0) box.appendChild(el('p', 'jx-bilan-but', 'La partie se gagne à ' + BUT_BELOTE + ' points'));
      return box;
    },
    // Un ordinateur : son nom, le dos de ses cartes (combien il lui en reste) et la bulle de ce qu'il vient de dire.
    joueur: function (p, j) {
      var s = p.s, vuPli = p.vuPli, n = s.mains[j].length, dos = '';
      for (var i = 0; i < Math.min(n, 8); i++) dos += '<span class="jx-dos-c"></span>';
      var e = el('div', 'jx-bel-joueur j' + j + ((s.etape === 'jeu' || s.etape === 'enchere') && s.tour === j && !vuPli ? ' joue' : ''));
      // Il sourit quand son équipe gagne le pli, ou la donne.
      var B = window.PapoteBelote, pli = vuPli && s.plis[s.plis.length - 1], r = !vuPli && s.resultat;
      var content = pli ? B.equipe(pli.gagnant) === B.equipe(j) : !!r && r.marque[B.equipe(j)] > r.marque[1 - B.equipe(j)];
      e.innerHTML = visage(j, content);
      var d = el('div', 'jx-bel-qui');
      d.appendChild(el('p', 'jx-lab', JOUEURS[j].nom + (j === 2 ? ', avec vous' : '')));
      d.appendChild(el('div', 'jx-bel-dos', dos));
      e.appendChild(d);
      if (p.dits && p.dits[j]) e.appendChild(el('span', 'jx-bulle' + (p.neuf === j ? ' neuve' : ''), p.dits[j]));
      return e;
    },
    // Ce que dit un joueur reste affiché jusqu'au tour de parole suivant : on voit qui a passé.
    dire: function (p, j, mot) {
      if (!p.dits || p.s.etape === 'enchere' && !p.s.passes) p.dits = {};
      p.dits[j] = mot; p.neuf = j;
    },
    // Le choix de l'atout : la carte retournée au milieu, et les boutons quand c'est à Mamie.
    enchere: function (p) {
      var s = p.s, box = el('div', 'jx-bel-enchere');
      box.appendChild(el('span', 'jx-pile-c', Rami.carteHtml(s.retournee)));
      if (s.etape !== 'enchere' || s.tour !== 0) return box;
      // Au 2e tour, trois couleurs : une rangée, et « Passer » dessous ; tout tient sur le tapis (vu sur la T-004, 30/12).
      var choix = el('div', 'jx-bel-choix' + (s.tourEnchere === 1 ? '' : ' trois'));
      var couleurs = s.tourEnchere === 1 ? [s.retournee.c] : ['P', 'C', 'K', 'T'].filter(function (c) { return c !== s.retournee.c; });
      for (var i = 0; i < couleurs.length; i++) {
        (function (c) {
          var b = bouton('Prendre ' + couleurHtml(c), 'jx-prendre', function () { Belote.encherir(p, c); });
          b.setAttribute('data-prendre', c);
          choix.appendChild(b);
        })(couleurs[i]);
      }
      var passe = bouton('Passer', 'jx-passer', function () { Belote.encherir(p, 'passe'); });
      choix.appendChild(passe);
      box.appendChild(choix);
      return box;
    },
    redessiner: function (p) {
      if (ecran !== 'belote' || parties.belote !== p) { garder(); return; }
      redessinerAnime(function () { Belote.dessiner(p); }, Belote.origine, function (avant) {
        // Pli ramassé : les quatre cartes partent chez celui qui l'a gagné.
        var plis = p.s.plis, dernier = plis[plis.length - 1];
        if (!dernier || p.vuPli || p.s.etape !== 'jeu' && p.s.etape !== 'fini') return;
        Anime.ramasser(corps, avant, dernier.gagnant === 0 ? p.mainEl : corps.querySelector('.jx-bel-joueur.j' + dernier.gagnant));
      });
      aide(Belote.aide());
      marquerFin(p);
      garder();
      if (Anime && p.vuPli) Anime.sauter(corps.querySelector('.jx-pli.gagne .jx-c'), 420);
      if (Anime && p.vuPli) [].forEach.call(corps.querySelectorAll('.jx-visage.content'), function (v) { Anime.sauter(v, 420); });
      if (Anime && p.s.etape === 'fini' && !p.vuPli) {
        Anime.arriver(corps.querySelectorAll('.jx-bilan-l'), 160);
        [].forEach.call(corps.querySelectorAll('.jx-bilan u'), function (u, i) { Anime.jouer(u, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 900, delay: 250 + i * 160, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'backwards' }); });
      }
    },
    encherir: function (p, choix) {
      if (!p.s.passes || choix !== 'passe') p.dits = null;
      p.neuf = -1;
      var r = window.PapoteBelote.encherir(p.s, 0, choix);
      if (!r.ok) { aide(r.raison, true); return; }
      p.commence = true;
      Belote.redessiner(p);
    },
    jouer: function (p, id, b) {
      var s = p.s;
      if (s.etape !== 'jeu' || s.tour !== 0 || p.vuPli) { signe(b); return; }
      var r = window.PapoteBelote.jouer(s, 0, id);
      if (!r.ok) { aide(r.raison, true); signe(p.mainEl, 'jx-non'); return; }
      p.commence = true;
      p.dits = null; p.neuf = -1;
      Belote.apres(p, r);
    },
    // Après une carte jouée : pli fini à montrer, annonce de belote, fin de donne.
    apres: function (p, r) {
      if (r.pli) p.vuPli = 1;
      if (p.s.etape === 'fini') Belote.finirDonne(p);
      Belote.redessiner(p);
      if (r.annonce) aide(r.annonce + ' !', true);
    },
    // Ce qui doit se passer tout seul ensuite (ordinateurs, pli ramassé, nouvelle donne), un pas à la fois.
    suite: function (p) {
      var s = p.s;
      if (p.timer || s.etape === 'fini' && !p.vuPli) return;
      var pas = null, delai = ATTENTE_BELOTE;
      if (p.vuPli) { pas = function () { p.vuPli = 0; }; delai = ATTENTE_PLI; }
      else if (s.etape === 'rien') {
        pas = function () { var d = (s.donneur + 1) % 4; p.s = window.PapoteBelote.nouvelleDonne(d); p.dits = null; };
        delai = ATTENTE_PLI;
      } else if (s.etape === 'enchere' && s.tour !== 0) {
        // Chacun parle à son tour, dans une bulle ; celui qui prend le dit d'abord, les cartes partent ensuite.
        delai = p.prend ? ATTENTE_PREND : ATTENTE_PAROLE;
        pas = function () {
          var B = window.PapoteBelote, j = s.tour, c = p.prend || B.choisirEnchere(s);
          if (c === 'passe') { Belote.dire(p, j, 'Je passe'); B.encherir(s, j, c); }
          else if (p.prend) { p.prend = p.dits = null; B.encherir(s, j, c); }
          else { Belote.dire(p, j, 'Je prends<br>à ' + NOMS_COULEUR[c] + ' ' + couleurHtml(c)); p.prend = c; }
        };
      } else if (s.tour !== 0) {
        // La première carte de la donne attend un peu plus : le temps de voir l'atout et ses cartes.
        if (!s.plis.length && !s.pli.length) delai = ATTENTE_PLI;
        pas = function () {
          var qui = s.tour;
          p.dits = null;
          var r = window.PapoteBelote.ordiJoue(p.s, (niveauDe('belote', p.niveau) || {}).ordi === 'facile');
          if (r && r.annonce) Belote.dire(p, qui, r.annonce + ' !');
          if (r && r.pli) p.vuPli = 1;
          if (p.s.etape === 'fini') Belote.finirDonne(p);
          p.annonce = r && r.annonce;
        };
      }
      if (!pas) return;
      quandVisible(p, function () {
        pas();
        Belote.redessiner(p);
        p.neuf = -1;
        if (p.annonce) { aide(p.annonce + ' !', true); p.annonce = null; }
        if (ecran !== 'belote' || parties.belote !== p) Belote.suite(p); // hors écran : la donne continue quand même
      }, delai);
    }
  };

  // ---------- Rami à jetons contre l'ordinateur (23/12, version simple) ----------
  // Règles dans jetons.js (PapoteJetons). Mamie choisit ses jetons (ils montent) puis « Poser » ; un jeton choisi puis
  // une combinaison de la table : il s'y ajoute. « Piocher » quand elle n'a rien posé, « J'ai fini » sinon.
  // On ne défait pas la table (choix de Tanguy, 23/12).

  var COULEURS_JETON = { B: 'bleu', R: 'rouge', V: 'vert', N: 'noir' };

  var Jetons = {
    jetonHtml: function (j, cls) {
      if (j.c === 'J') return '<span' + dataId(j) + ' class="jx-j joker' + (cls ? ' ' + cls : '') + '"><b>★</b></span>';
      return '<span' + dataId(j) + ' class="jx-j ' + j.c + (cls ? ' ' + cls : '') + '"><b>' + j.v + '</b></span>';
    },
    // Pioche vide et rien à poser : le tour de Mamie passe tout seul, comme après avoir pioché (25/12).
    bloque: function (s) {
      return s.tour === 0 && s.gagnant < 0 && !s.pioche.length && !s.posesDuTour && !s.aPioche && !(s.aPose[0] && s.table.length) && !window.PapoteJetons.peutPoser(s, 0);
    },
    aide: function () {
      var p = parties.jetons;
      if (!p) return '';
      var s = p.s;
      if (s.gagnant >= 0) return ''; // la fin s'écrit en grand (finDePartie)
      if (s.tour === 1) return 'Anatole joue…';
      var n = p.sel.length;
      if (Jetons.bloque(s)) return 'Rien à poser : vous passez';
      if (!n && window.PapoteJetons.bancales(s).length) return 'Complétez ce qui est en orange';
      if (!n && s.remaniee && !s.posesDuTour) return 'Posez un de vos jetons, ou remettez tout';
      if (!n) return s.posesDuTour || s.aPioche ? 'Posez, ou « J’ai fini »' : s.pioche.length ? 'Posez, ou piochez' : 'Pioche vide : posez, ou passez';
      if (s.aPose[0]) {
        if (n > 2 && Jetons.decouper(Jetons.choisis(p))) return 'Touchez « Poser »';
        if (window.PapoteJetons.places(s, 0, p.sel).length) return n > 1 ? 'Posez-les sur ce qui s’allume' : 'Posez-le sur ce qui s’allume';
        return n > 2 ? 'Choisissez des jetons qui vont ensemble' : 'Prenez-en d’autres';
      }
      if (n === 1 && window.PapoteJetons.places(s, 0, p.sel).length) {
        return 'Il va sur la table, après vos 30 points';
      }
      if (n === 1) return 'Il faut au moins 3 jetons pour poser';
      if (n === 2) return 'Il faut au moins 3 jetons pour poser';
      return aideDePose(window.PapoteJetons, Jetons.decouper, s.mains[0].filter(function (j) { return p.sel.indexOf(j.id) >= 0; }), s.aPose[0], 'jetons');
    },
    perime: function () { return false; },
    gagne: function (p) { return p.s.gagnant === 0; },
    entrer: function () { distribuer(corps.querySelector('.jx-pioche-nb')); },
    origine: function (e) { return dejaPosee(e) ? null : corps.querySelector(dansMaMain(e) ? '.jx-pioche-nb' : '.jx-ordi-nb .jx-visage'); },
    creer: function () { return { s: window.PapoteJetons.nouvellePartie(), sel: [], commence: false, fini: false, timer: null }; },
    dessiner: function (p) {
      var s = p.s;
      var zone = el('div', 'jx-rami-jeu jx-jetons');
      var haut = el('div', 'jx-rami-haut');
      var gauche = el('div', 'jx-gauche');
      var nb = s.mains[1].length;
      gauche.appendChild(el('p', 'jx-ordi-nb', visage(3) + '<span>Anatole<br>' + nb + (nb > 1 ? ' jetons' : ' jeton') + '</span>'));
      gauche.appendChild(el('p', 'jx-pioche-nb', 'Pioche : ' + s.pioche.length + (s.pioche.length > 1 ? ' jetons' : ' jeton')));
      // La fin approche : ce qui décidera de la partie se voit avant qu'elle ne s'arrête (25/12).
      if (s.pioche.length <= 5) {
        gauche.appendChild(el('p', 'jx-mes-points' + (p.pointsVus ? '' : ' jx-entre'), 'Vos points : <b>' + window.PapoteJetons.pointsEnMain(s.mains[0]) + '</b><span>Le moins de points gagne</span>'));
        p.pointsVus = true;
      }
      haut.appendChild(gauche);
      var table = el('div', 'jx-zone jx-table');
      table.appendChild(el('p', 'jx-lab', 'Sur la table'));
      var combis = el('div', 'jx-combis');
      for (var n = 0; n < s.table.length; n++) {
        (function (n) {
          var t = s.table[n], b = el('button', 'jx-combi' + (t.joueur === 1 ? ' ordi' : '') + (p.neuves && p.neuves.indexOf(n) >= 0 ? ' neuve' : ''));
          b.setAttribute('data-combi', String(n));
          var h = '';
          for (var k = 0; k < t.jetons.length; k++) h += Jetons.jetonHtml(t.jetons[k], 'p' + (p.sel.indexOf(t.jetons[k].id) >= 0 ? ' leve' : ''));
          b.innerHTML = h;
          if (!p.vrai && s.tour === 0 && !window.PapoteJetons.combinaison(t.jetons).ok) b.className += ' bancale';
          // Un jeton de la table se touche comme ceux de la main.
          on(b, 'click', function (e) {
            var j = e.target;
            while (j && j !== b && !j.hasAttribute('data-id')) j = j.parentNode;
            Jetons.toucherTable(p, n, j && j !== b ? +j.getAttribute('data-id') : null);
          });
          combis.appendChild(b);
        })(n);
      }
      table.appendChild(combis);
      haut.appendChild(table);
      zone.appendChild(haut);
      zone.appendChild(el('div', 'jx-etapes'));
      var tri = window.PapoteJetons.trierMain(s.mains[0]);
      // Les jetons se serrent juste ce qu'il faut pour tenir sur la largeur ; plus de 17, sur deux lignes (24/12 : à 27,
      // « 10 », « 12 » et « 13 » se lisaient « 1 »).
      var parLigne = tri.length > 17 ? Math.ceil(tri.length / 2) : tri.length;
      var main = el('div', 'jx-main' + (parLigne < tri.length ? ' deux-lignes' : ''));
      var ligne = main;
      var pas = parLigne > 1 ? Math.min(11, (150 - 10) / (parLigne - 1)) : 0;
      for (var j = 0; j < tri.length; j++) {
        (function (t, j) {
          var b = el('button', 'jx-carte-main' + (p.sel.indexOf(t.id) >= 0 ? ' choisie' : '') + (p.nouveau === t.id ? ' nouvelle' : ''), Jetons.jetonHtml(t));
          b.setAttribute('data-jeton', String(t.id));
          if (parLigne < tri.length && j % parLigne === 0) { ligne = el('div', 'jx-ligne'); main.appendChild(ligne); }
          if (j % parLigne) b.style.marginLeft = (pas - 10) + 'vmin';
          on(b, 'click', function () { Jetons.choisir(p, t.id, b); });
          ligne.appendChild(b);
        })(tri[j], j);
      }
      if (s.gagnant >= 0) main = finDePartie(s, 'jetons', Jetons.jetonHtml, s.bloquee && s.mains.map(window.PapoteJetons.pointsEnMain));
      zone.appendChild(main);
      corps.appendChild(zone);
      p.mainEl = main;
      rangerTable(p, table, combis, s.table.map(function (t) { return t.jetons; }), Jetons.dessiner);
      Jetons.boutons(p);
      if (s.tour === 1 && s.gagnant < 0 && !p.timer) Jetons.tourOrdi(p);
      if (!p.vrai && !p.timer && Jetons.bloque(s)) quandVisible(p, function () { Jetons.finir(p); }, 2600);
    },
    redessiner: function (p) {
      if (ecran !== 'jetons' || parties.jetons !== p) { garder(); return; }
      redessinerAnime(function () { Jetons.dessiner(p); }, Jetons.origine, null, p.geste ? VOL_GESTE : 0);
      if (Anime && p.s.gagnant >= 0) Anime.arriver(corps.querySelectorAll('.jx-fin-mot, .jx-fin-reste > span'), 70, 500);
      aide(Jetons.aide());
      marquerFin(p);
      garder();
    },
    boutons: function (p) {
      var s = p.s, n = p.sel.length, aMoi = s.tour === 0 && s.gagnant < 0 && !Jetons.bloque(s);
      var poser = bas.querySelector('.jx-poser'), fin = bas.querySelector('.jx-finir'), aideMoi = bas.querySelector('.jx-aide-moi');
      if (!poser) {
        aideMoi = bouton('Aide-moi', 'jx-aide-moi', function () { Jetons.aideMoi(parties.jetons); });
        poser = bouton('Poser', 'jx-poser plein', function () { Jetons.poser(parties.jetons); });
        fin = bouton('Piocher', 'jx-finir plein', function () { Jetons.finir(parties.jetons); });
        bas.appendChild(bouton('Tout remettre', 'jx-remettre', function () { Jetons.remettre(parties.jetons); }));
        bas.appendChild(aideMoi); bas.appendChild(poser); bas.appendChild(fin);
      }
      // Un seul bouton bleu à la fois : « Poser » quand 3 jetons sont levés, sinon « Piocher » / « J'ai fini ».
      if (aMoi && n >= 3) poser.removeAttribute('hidden'); else poser.setAttribute('hidden', '');
      if (aMoi) fin.removeAttribute('hidden'); else fin.setAttribute('hidden', '');
      fin.classList[n < 3 ? 'add' : 'remove']('plein'); // rien n'oblige à poser (Tanguy, 29/12)
      fin.innerHTML = s.posesDuTour || s.aPioche ? 'J’ai fini' : s.pioche.length ? 'Piocher' : 'Passer';
      fin.classList.remove('jx-conseil');
      // Table remuée : « Tout remettre » prend la place de « Recommencer » (la barre du bas ne se charge pas) ; bancale, pas d'« Aide-moi ».
      var remettre = bas.querySelector('.jx-remettre'), remuee = aMoi && !!s.remaniee;
      if (aMoi && !window.PapoteJetons.bancales(s).length) aideMoi.removeAttribute('hidden'); else aideMoi.setAttribute('hidden', '');
      if (remuee) remettre.removeAttribute('hidden'); else remettre.setAttribute('hidden', '');
      var rec = bas.querySelector('.jx-recommencer');
      if (rec && s.gagnant < 0) { if (remuee) rec.setAttribute('hidden', ''); else rec.removeAttribute('hidden'); }
      allumer(p, aMoi && s.aPose[0] ? window.PapoteJetons : null);
      montrerEtapes('jetons', p);
    },
    // Ici on pose, si on peut et si on veut ; piocher finit le tour.
    etapes: function (p) {
      var s = p.s, encore = s.posesDuTour || s.aPioche;
      if (s.gagnant >= 0) return null;
      if (s.tour === 1) return [[p.geste || 'Anatole joue…', 'lui']];
      if (Jetons.bloque(s)) return [['Vous passez', 'fait']];
      var poser = p.sel.length >= 3;
      if (window.PapoteJetons.bancales(s).length) return [['Complétez ce qui est en orange', 'ici'], ['ou « Tout remettre »', 'libre']];
      return [[encore ? 'Posez encore, si vous voulez' : 'Posez, si vous pouvez', poser ? 'ici' : 'libre'],
        [encore ? 'Touchez « J’ai fini »' : s.pioche.length ? 'Sinon, piochez' : 'Sinon, passez', poser ? 'libre' : 'ici']];
    },
    rappel: function (p) {
      var s = p.s;
      if (p.sel.length >= 3) return 'Touchez « Poser »';
      if (window.PapoteJetons.bancales(s).length) return 'Complétez l’orange, ou « Tout remettre »';
      return s.posesDuTour || s.aPioche ? 'Pour finir, touchez « J’ai fini »' : s.pioche.length ? 'À vous : posez, ou piochez' : 'À vous : posez, ou passez';
    },
    erreur: function (p, raison) { aide(raison, true); if (p.mainEl) signe(p.mainEl, 'jx-non'); },
    choisir: function (p, id, b) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(b); return; }
      var i = p.sel.indexOf(id);
      if (i >= 0) p.sel.splice(i, 1); else p.sel.push(id);
      b.className = 'jx-carte-main' + (i >= 0 ? '' : ' choisie') + (p.nouveau === id ? ' nouvelle' : '');
      Jetons.boutons(p);
      var loin = s.aPose[0] ? allumer(p, window.PapoteJetons) : -1;
      if (loin >= 0) { p.montrer = loin; Jetons.redessiner(p); return; }
      aide(Jetons.aide());
      garder();
    },
    poser: function (p) {
      var s = p.s, jetons = Jetons.choisis(p), deLaTable = jetons.some(function (j) { return s.mains[0].indexOf(j) < 0; });
      var groupes = Jetons.decouper(jetons);
      if (!groupes) { Jetons.erreur(p, window.PapoteJetons.combinaison(jetons).raison || 'Ces jetons ne vont pas ensemble'); return; }
      var r = null;
      if (deLaTable) groupes.forEach(function (g) { if (!r || r.ok) r = window.PapoteJetons.deplacer(s, g.map(function (j) { return j.id; }), -1); });
      else r = window.PapoteJetons.poser(s, 0, groupes.map(function (g) { return g.map(function (j) { return j.id; }); }));
      if (!r.ok) { Jetons.erreur(p, r.raison); return; }
      p.sel = []; p.commence = true; p.neuves = null;
      if (s.gagnant === 0) p.fini = true;
      Jetons.redessiner(p);
    },
    // Les jetons levés, de la main et de la table.
    choisis: function (p) {
      var l = p.s.mains[0].slice();
      p.s.table.forEach(function (t) { l = l.concat(t.jetons); });
      return l.filter(function (j) { return p.sel.indexOf(j.id) >= 0; });
    },
    /*
     * La table se touche comme la main (Tanguy, 29/12). Une combinaison allumée prend les jetons levés ; sinon, le jeton
     * touché se lève à son tour, pour aller ailleurs ou former une nouvelle combinaison avec « Poser ».
     */
    toucherTable: function (p, n, id) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0 || !s.aPose[0] || id === null || (p.sel.indexOf(id) < 0 && window.PapoteJetons.places(s, 0, p.sel).indexOf(n) >= 0)) { Jetons.completer(p, n); return; }
      var i = p.sel.indexOf(id);
      if (i >= 0) p.sel.splice(i, 1); else p.sel.push(id);
      var e = corps.querySelector('.jx-combi [data-id="' + id + '"]');
      if (e) e.classList[i >= 0 ? 'remove' : 'add']('leve');
      Jetons.boutons(p);
      aide(Jetons.aide());
      garder();
    },
    remettre: function (p) {
      var r = window.PapoteJetons.toutRemettre(p.s);
      if (!r.ok) return;
      p.sel = []; p.neuves = null;
      Jetons.redessiner(p);
      aide('La table est comme avant', true);
    },
    completer: function (p, n) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(corps.querySelector('[data-combi="' + n + '"]')); return; }
      if (!p.sel.length || !s.aPose[0]) { aide(!s.aPose[0] ? 'D’abord, posez 30 points à vous' : 'Touchez d’abord votre jeton', true); return; }
      var r = window.PapoteJetons.deplacer(s, p.sel, n);
      if (!r.ok) { Jetons.erreur(p, r.raison); return; }
      p.sel = []; p.commence = true; p.neuves = null;
      if (s.gagnant === 0) p.fini = true;
      Jetons.redessiner(p);
    },
    finir: function (p) {
      // « Piocher » pioche et finit toujours le tour ; « J'ai fini » seulement quand on a posé (Tanguy, 29/12 : « quand je
      // peux poser ça me dit j'ai fini au lieu de juste piocher, ça n'a pas de sens »).
      var s = p.s, r = window.PapoteJetons.finirTour(s, 0), pris = r.pioche;
      if (!r.ok) { Jetons.erreur(p, r.raison); return; }
      p.sel = []; p.commence = true; p.neuves = null;
      p.nouveau = pris ? pris.id : null;
      if (p.s.gagnant >= 0) p.fini = true;
      Jetons.redessiner(p);
      if (p.s.gagnant < 0) Jetons.tourOrdi(p);
    },
    tourOrdi: function (p) {
      quandVisible(p, function () {
        var vide = !p.s.pioche.length;
        montrerTour('jetons', p, function (s) { return window.PapoteJetons.ordiJoue(s, null, niveauDe('jetons', p.niveau).ordi); }, Jetons.refaire, Jetons.redessiner, function (coups) {
          if (!p.fini && !Jetons.bloque(p.s)) aide(coups.some(function (c) { return c.coup !== 'piocher'; }) ? 'Anatole a posé des jetons' : vide ? 'Anatole passe' : 'Anatole a pioché', true);
        }, Jetons.dire, function () {
          Anime.prendre('<span class="jx-j an-dos"></span>', corps.querySelector('.jx-pioche-nb'), corps.querySelector('.jx-ordi-nb .jx-visage'), corps, VOL_PRISE);
        });
      }, ATTENTE_ORDI);
    },
    dire: function (c) {
      if (c.coup === 'piocher') return 'Anatole pioche un jeton';
      return c.coup === 'poser' ? 'Anatole pose ' + c.groupes[0].length + ' jetons' : 'Anatole ajoute un jeton à la table';
    },
    refaire: function (s, c) {
      var J = window.PapoteJetons;
      if (c.coup === 'piocher') { J.piocher(s, 1); s.mains[1][s.mains[1].length - 1] = c.jeton; }
      if (c.coup === 'poser') { s.aPose[1] = true; J.poser(s, 1, [c.groupes[0].map(function (k) { return k.id; })]); }
      if (c.coup === 'completer') J.completer(s, 1, c.jeton.id, c.combinaison);
    },
    aideMoi: function (p) {
      var c = window.PapoteJetons.conseil(p.s, 0);
      if (!c) return;
      if (c.quoi === 'piocher') {
        var f = bas.querySelector('.jx-finir');
        if (f) { f.classList.add('jx-conseil'); signe(f); }
        aide(p.s.posesDuTour || p.s.aPioche ? 'Plus rien à poser : « J’ai fini »' : p.s.pioche.length ? 'Rien à poser : piochez' : 'Rien à poser : passez', true);
        return;
      }
      p.sel = c.ids ? c.ids.slice() : [c.id];
      if (c.quoi === 'completer') p.montrer = c.combinaison; // la bonne page de la table
      if (c.quoi === 'emprunter') p.s.table.forEach(function (t, n) { if (t.jetons.some(function (j) { return j.id === c.ids[0]; })) p.montrer = n; });
      Jetons.redessiner(p);
      if (c.quoi === 'emprunter') aide('Avec celui de la table : « Poser »');
      else if (c.quoi === 'poser') aide('Ces jetons se posent : touchez « Poser »', true);
      else {
        var e = corps.querySelector('[data-combi="' + c.combinaison + '"]');
        if (e) { e.classList.add('jx-conseil'); signe(e); }
        aide('Il va sur la table : touchez l’entourée', true);
      }
    },
    decouper: function (jetons) {
      var J = window.PapoteJetons;
      if (jetons.length < 3) return null;
      if (J.combinaison(jetons).ok) return [jetons];
      if (jetons.length > 14) return null; // au-delà, trop long à chercher sur la tablette
      var premier = jetons[0], reste = jetons.slice(1), n = reste.length;
      for (var m = 0; m < (1 << n); m++) {
        var g = [premier], autres = [];
        for (var k = 0; k < n; k++) ((m >> k) & 1 ? g : autres).push(reste[k]);
        if (g.length < 3 || (autres.length && autres.length < 3)) continue;
        if (!J.combinaison(g).ok) continue;
        var suite = Jetons.decouper(autres);
        if (suite) return [g].concat(suite);
      }
      return null;
    }
  };

  // ---------- Glisser du doigt (puzzle) ----------
  // Un doigt qui bouge de plus de 30 px emporte ce qu'il touche (en dessous, appui.js en fait un simple toucher).
  //   prendre(cible) -> ce qu'on emporte, ou null ; bouger(o, dx, dy) ; lacher(o, x, y, dx, dy), x null = geste interrompu
  // Reprise en plein vol : le doigt l'emporte sur l'animation.
  function arreter(e) { if (e.vol) { e.vol.cancel(); e.vol = null; } }
  function glisser(zone, h) {
    var g = null;
    function fin(x, y) {
      var f = g; g = null;
      if (f && f.parti) h.lacher(f.o, x, y, f.dx, f.dy);
    }
    on(zone, 'touchstart', function (e) {
      if (g || !e.touches || e.touches.length > 1) return; // un seul doigt compte
      var o = h.prendre(e.target), t = e.touches[0];
      if (o) g = { o: o, id: t.identifier, x: t.clientX, y: t.clientY, dx: 0, dy: 0, parti: false };
    });
    function doigt(e) {
      for (var i = 0; g && i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === g.id) return e.changedTouches[i];
      return null;
    }
    on(zone, 'touchmove', function (e) {
      var t = doigt(e);
      if (!t) return;
      g.dx = t.clientX - g.x; g.dy = t.clientY - g.y;
      if (!g.parti && Math.abs(g.dx) <= 30 && Math.abs(g.dy) <= 30) return;
      g.parti = true;
      h.bouger(g.o, g.dx, g.dy);
    });
    on(zone, 'touchend', function (e) { var t = doigt(e); if (t) fin(t.clientX, t.clientY); });
    on(zone, 'touchcancel', function (e) { if (doigt(e)) fin(null, null); });
  }

  // ---------- Puzzle avec les photos (24/12) ----------
  // Découpe, dessin et ordre des pièces dans puzzle.js (PapotePuzzle). On choisit une photo, puis on touche une pièce et sa
  // place, ou on la glisse. Les bords d'abord, puis l'intérieur zone par zone, 8 pièces au plus à la fois, grossies à
  // droite pour le doigt. Lâchée à peu près au bon endroit, une pièce s'aimante. Les puzzles commencés sont gardés.

  var AIMANT = 6;       // vmin, environ 1 cm : à quelle distance une pièce s'aimante

  var Puzzle = {
    aide: function () {
      var p = parties.puzzle;
      if (!p) return '';
      if (p.fini) return 'Bravo, quelle belle photo !';
      if (p.etape === 'choix') return 'Choisissez une photo';
      if (p.sel >= 0) return 'Touchez sa place';
      if (!p.jeu.poses.length) return 'On commence par les bords';
      return p.jeu.poses.length < 3 ? 'Touchez une pièce, puis sa place' : '';
    },
    perime: function () { return false; },
    // Photo supprimée par la famille ou sortie du diaporama : ses puzzles, commencés ou proposés, partent avec elle.
    trier: function (p) {
      function la(g) { return hote.photoLa(g.photo || g); }
      if (p.jeu && !la(p.jeu)) { p.jeu = null; p.etape = 'choix'; p.sel = -1; p.fini = p.fete = false; }
      p.gardes = p.gardes.filter(la);
      if (!p.liste.every(la)) p.liste = Puzzle.photos(p.gardes, '');
    },
    gagne: function () { return true; },
    creer: function () {
      var avant = parties.puzzle, gardes = avant ? avant.gardes : [];
      return { etape: 'choix', nb: avant ? avant.nb : 24, liste: Puzzle.photos(gardes, avant && avant.jeu ? avant.jeu.photo : ''), jeu: null, gardes: gardes, sel: -1, commence: false, fini: false };
    },
    // Des photos de la tablette au hasard, pour faire six avec les puzzles commencés (pas celle qu'on vient de finir).
    photos: function (gardes, sauf) {
      var toutes = (hote.photos ? hote.photos() : []).slice(0, 40), out = [], derniere = false;
      melanger(toutes);
      for (var i = 0; i < toutes.length && out.length + gardes.length < 6; i++) {
        if (toutes[i] === sauf) { derniere = true; continue; }
        var prise = false;
        for (var k = 0; k < gardes.length; k++) if (gardes[k].photo === toutes[i]) prise = true;
        if (!prise) out.push(toutes[i]);
      }
      if (derniere && !out.length && !gardes.length) out.push(sauf); // une seule photo dans la tablette
      return out;
    },
    dessiner: function (p) {
      if (p.etape === 'choix') Puzzle.choix(p); else Puzzle.plateau(p);
    },
    choix: function (p) {
      var page = el('div', 'jx-pz-choix'), i;
      function tuile(photo, jeu, n) {
        // Un puzzle commencé montre jusqu'où on en est.
        var fait = jeu ? Math.max(4, Math.round(jeu.poses.length * 100 / jeu.nb)) : 0;
        var b = el('button', 'jx-pz-photo', jeu ? '<span>Continuer</span><b class="jx-pz-annuler" role="button">Annuler</b><i class="jx-pz-avance"><i style="width:' + fait + '%"></i></i>' : '');
        b.setAttribute('aria-label', jeu ? 'Continuer ce puzzle' : 'Photo ' + n);
        b.style.backgroundImage = 'url("' + photo + '")';
        on(b, 'click', function (e) {
          if (jeu && e.target.className === 'jx-pz-annuler') { Puzzle.enlever(p, jeu); return; }
          p.neuf = !jeu;
          if (p.neuf) p.loupe = false;
          p.jeu = jeu || { photo: photo, nb: p.nb, format: 0, graine: 1 + alea(1e6), poses: [] };
          p.etape = 'jeu'; p.sel = -1;
          montrer('puzzle');
        });
        page.appendChild(b);
      }
      for (i = 0; i < p.gardes.length; i++) tuile(p.gardes[i].photo, p.gardes[i]);
      for (i = 0; i < p.liste.length; i++) tuile(p.liste[i], null, i + 1);
      corps.appendChild(page);
      if (Anime) Anime.arriver(page.childNodes, 50);
      // Le nombre de pièces, en bas : celui d'avant est déjà choisi.
      bas.appendChild(el('span', 'jx-espace'));
      var nbs = [24, 48, 100], groupe = el('div', 'jx-pz-nb');
      for (i = 0; i < 3; i++) {
        (function (n) {
          var b = bouton(n + ' pièces', n === p.nb ? 'plein' : '', function () {
            p.nb = n;
            var l = groupe.querySelectorAll('.jx-btn');
            for (var k = 0; k < l.length; k++) l[k].className = 'jx-btn' + (l[k] === b ? ' plein' : '');
            signe(b); garder();
          });
          b.setAttribute('data-nb', String(n));
          b.setAttribute('aria-label', n + ' pièces');
          groupe.appendChild(b);
        })(nbs[i]);
      }
      bas.appendChild(groupe);
    },
    // « Annuler » un puzzle commencé (Tanguy, 29/12) : après une question, une autre photo prend sa place.
    enlever: function (p, jeu) {
      if (question) return;
      poserQuestion('Effacer ce puzzle ?', 'Les pièces déjà posées seront effacées. La photo reste dans la tablette.', 'Garder ce puzzle', 'Effacer', function () {
        Puzzle.oublier(p, jeu);
        if (p.jeu && p.jeu.photo === jeu.photo) p.jeu = null;
        p.liste = Puzzle.photos(p.gardes, jeu.photo);
        montrer('puzzle');
      });
    },
    plateau: function (p) {
      var zone = el('div', 'jx-puzzle');
      corps.appendChild(zone);
      p.zone = zone; p.els = {}; p.pret = false; p.recul = false;
      clearTimeout(p.timer); p.timer = null;
      bas.appendChild(el('span', 'jx-espace'));
      if (!p.fini) {
        // Les pièces des 100 sont petites : « Agrandir » montre de près le morceau en cours (Tanguy, 29/12).
        if (p.jeu.nb === 100) bas.appendChild(bouton(p.loupe ? 'Voir tout' : 'Agrandir', 'jx-pz-loupe', function () { Puzzle.agrandir(p, !p.loupe); }));
        bas.appendChild(bouton('Aide-moi', 'jx-aide-moi', function () { Puzzle.aideMoi(p); }));
      }
      var img = new Image();
      img.onload = function () {
        if (p.zone !== zone || !zone.parentNode) return;
        try { Puzzle.installer(p, img); } catch (e) { Puzzle.sansPhoto(p); }
      };
      // Photo effacée de la tablette depuis : on en choisit une autre.
      img.onerror = function () { if (p.zone === zone && zone.parentNode) Puzzle.sansPhoto(p); };
      img.src = p.jeu.photo;
    },
    // La même table, vue de plus près ou en entier : elle se redessine d'un coup, la pièce choisie le reste.
    agrandir: function (p, oui) {
      if (!p.pret) return;
      clearTimeout(p.timer); p.timer = null;
      p.recul = false;
      p.loupe = oui;
      var b = bas.querySelector('.jx-pz-loupe'), sel = p.sel;
      if (b) b.innerHTML = oui ? 'Voir tout' : 'Agrandir';
      Puzzle.refaire(p);
      if (sel >= 0 && p.els[sel]) { p.sel = sel; Puzzle.mettre(p, sel); }
      aide(Puzzle.aide());
      garder();
    },
    approcher: function (p) {
      clearTimeout(p.timer); p.timer = null;
      if (!p.recul || !p.zone || !p.zone.parentNode) return;
      p.recul = false;
      Puzzle.refaire(p);
      Puzzle.arriver(p);
      aide(Puzzle.aide());
    },
    refaire: function (p) {
      var zone = el('div', 'jx-puzzle'), vieille = p.zone;
      vieille.parentNode.replaceChild(zone, vieille);
      p.zone = zone; p.els = {}; p.sel = -1; p.neuf = false; p.calme = true;
      Puzzle.installer(p, p.img);
      p.calme = false;
      signe(p.cadre, 'jx-entre');
    },
    sansPhoto: function (p) {
      var photo = p.jeu.photo;
      Puzzle.oublier(p, p.jeu);
      p.liste = Puzzle.photos(p.gardes, '').filter(function (u) { return u !== photo; });
      p.jeu = null; p.etape = 'choix'; p.fini = false; p.sel = -1;
      if (ecran === 'puzzle' && parties.puzzle === p) montrer(p.liste.length + p.gardes.length ? 'puzzle' : 'menu'); else garder();
    },
    // « Retour » sur un puzzle : le choix des photos, d'où l'on continue celui-ci ou un autre.
    remonter: function (p) {
      p.etape = 'choix'; p.sel = -1; p.fini = false;
      p.liste = Puzzle.photos(p.gardes, p.jeu.photo);
      montrer('puzzle');
    },
    // « Recommencer » : la même photo, toutes ses pièces à reposer.
    recommencer: function (p) {
      Puzzle.oublier(p, p.jeu);
      p.jeu = { photo: p.jeu.photo, nb: p.jeu.nb, format: 0, graine: 1 + alea(1e6), poses: [] };
      p.neuf = true; p.sel = -1; p.fini = p.fete = p.commence = false;
      montrer('puzzle');
    },
    // Puzzles commencés, le dernier touché en premier.
    oublier: function (p, jeu) { p.gardes = p.gardes.filter(function (j) { return j.photo !== jeu.photo; }); },
    retenir: function (p) {
      Puzzle.oublier(p, p.jeu);
      p.gardes = [p.jeu].concat(p.gardes); // six au plus : le choix ne montre que six photos, aucun puzzle commencé n'est jamais effacé
    },
    // Où est chaque chose, en px : la photo à gauche, les pièces à poser à droite.
    mesurer: function (p, zone) {
      var P = window.PapotePuzzle, d = p.d, L = zone.clientWidth, H = zone.clientHeight, vmin = Math.min(window.innerWidth, window.innerHeight) / 100;
      var bord = 1.2 * vmin, h = (H - 2 * bord) / d.rangs, l = (H - 2 * bord) * d.format / d.cols, n = P.PAR_VAGUE;
      var m = { l: l, h: h, x: bord, y: bord, marge: 0, large: l * d.cols, haut: h * d.rangs, vmin: vmin, ox: 0, oy: 0 };
      // De près : le groupe en cours remplit le cadre, qui garde sa taille ; rien à faire glisser.
      var v = p.loupe && !p.recul ? P.vague(d, p.jeu.poses) : -1;
      if (v >= 0) {
        var c0 = d.cols, c1 = 0, r0 = d.rangs, r1 = 0;
        for (var q = 0; q < d.vagues[v].length; q++) {
          var cc = d.vagues[v][q] % d.cols, rr = Math.floor(d.vagues[v][q] / d.cols);
          c0 = Math.min(c0, cc); c1 = Math.max(c1, cc); r0 = Math.min(r0, rr); r1 = Math.max(r1, rr);
        }
        var z = Math.min(2, d.cols / (c1 - c0 + 1.7), d.rangs / (r1 - r0 + 1.7));
        l *= z; h *= z;
        m.l = l; m.h = h;
        m.ox = Math.max(0, Math.min((c0 + c1 + 1) / 2 * l - m.large / 2, l * d.cols - m.large));
        m.oy = Math.max(0, Math.min((r0 + r1 + 1) / 2 * h - m.haut / 2, h * d.rangs - m.haut));
      }
      m.marge = P.marge(l, h); m.tl = l * d.cols; m.th = h * d.rangs;
      var x0 = m.large + 2 * bord + 2 * vmin, W = L - x0, pl = l + m.marge * 1.8, ph = h + m.marge * 1.8, k = 0;
      for (var c = 1; c <= n; c++) {
        // Une petite pièce est grossie dans la réserve, jusqu'à 20 vmin (3 cm) : le doigt la prend sans viser.
        var r = Math.ceil(n / c), e = Math.min(Math.max(1, 20 * vmin / Math.max(l, h)), W / c / pl, H / r / ph);
        if (e > k + 0.001) { k = e; m.cols = c; m.rangs = r; }
      }
      m.k = k; m.x0 = x0; m.W = W; m.H = H;
      return m;
    },
    // La place de la pièce i : sur la photo, ou dans sa case à droite.
    place: function (p, i, posee) {
      var m = p.m, d = p.d;
      if (posee) return { x: m.x - m.ox + (i % d.cols) * m.l, y: m.y - m.oy + Math.floor(i / d.cols) * m.h, k: 1 };
      var o = d.vagues[p.vague].indexOf(i), c = o % m.cols, r = Math.floor(o / m.cols);
      return { x: m.x0 + (c + 0.5) * m.W / m.cols - m.l / 2, y: (r + 0.5) * m.H / m.rangs - m.h / 2, k: m.k };
    },
    mettre: function (p, i, dx, dy) {
      var e = p.els[i], posee = p.jeu.poses.indexOf(i) >= 0, q = Puzzle.place(p, i, posee), porte = dx != null, sel = p.sel === i;
      arreter(e);
      e.className = 'jx-pz-piece' + (posee ? ' posee' : porte ? ' porte' : sel ? ' choisie' : '');
      e.style.transform = 'translate(' + (q.x + (dx || 0)).toFixed(1) + 'px,' + (q.y + (dy || 0)).toFixed(1) + 'px) scale(' + (porte ? 1 : sel ? q.k * 1.08 : q.k).toFixed(3) + ')';
    },
    installer: function (p, img) {
      var P = window.PapotePuzzle, j = p.jeu, zone = p.zone, i;
      if (!j.format) j.format = img.naturalWidth / img.naturalHeight;
      p.img = img;
      p.d = P.decouper(j.nb, j.format, j.graine);
      var m = p.m = Puzzle.mesurer(p, zone), q = P.cadrage(img, p.d.format), dpr = Math.min(2, window.devicePixelRatio || 1);
      // Agrandie, l'image reste sous 2 000 points de côté : la mémoire de la tablette est petite.
      dpr = Math.min(dpr, Math.max(1, 2000 / Math.max(m.tl, m.th)));
      function toile() {
        var c = document.createElement('canvas');
        c.width = Math.round(m.tl * dpr); c.height = Math.round(m.th * dpr);
        return c;
      }
      // Le cadre : la photo toute pâle au fond, la forme des pièces à poser, et par-dessus les pièces déjà posées.
      var cadre = el('div', 'jx-pz-cadre');
      cadre.style.width = m.large + 'px'; cadre.style.height = m.haut + 'px';
      var vue = el('div', 'jx-pz-vue');
      vue.style.width = m.tl + 'px'; vue.style.height = m.th + 'px';
      vue.style.left = -m.ox + 'px'; vue.style.top = -m.oy + 'px';
      cadre.appendChild(vue);
      p.vue = vue;
      p.entiere = toile();
      p.entiere.getContext('2d').drawImage(img, q.x, q.y, q.l, q.h, 0, 0, p.entiere.width, p.entiere.height);
      var fond = toile();
      fond.className = 'jx-pz-fond';
      fond.getContext('2d').drawImage(p.entiere, 0, 0);
      vue.appendChild(fond);
      p.traits = el('div', 'jx-pz-traits');
      vue.appendChild(p.traits);
      p.faites = toile();
      p.faites.className = 'jx-pz-faites';
      p.faites.getContext('2d').scale(dpr, dpr);
      vue.appendChild(p.faites);
      zone.appendChild(cadre);
      p.cadre = cadre;
      for (i = 0; i < j.poses.length; i++) Puzzle.fixer(p, j.poses[i]);
      on(zone, 'click', function (e) { Puzzle.toucher(p, e.clientX, e.clientY); });
      Puzzle.gestes(p, zone);
      p.pret = true;
      if (p.fini) Puzzle.finir(p, !p.calme);
      else {
        Puzzle.sortir(p);
        if (p.neuf && Anime) Puzzle.presenter(p);
      }
      p.neuf = false;
      garder();
    },
    // Une pièce posée rejoint l'image des pièces posées : jamais cent morceaux à bouger dans la page.
    fixer: function (p, i) {
      var m = p.m;
      window.PapotePuzzle.piece(p.faites.getContext('2d'), p.img, p.d, i, (i % p.d.cols) * m.l, Math.floor(i / p.d.cols) * m.h, m.l, m.h);
    },
    // Les pièces de la vague en cours arrivent à droite ; leur zone se dessine sur la photo.
    sortir: function (p) {
      var P = window.PapotePuzzle, m = p.m, d = p.d, traits = '', n = d.cols * d.rangs, i;
      p.vague = P.vague(d, p.jeu.poses);
      var vague = d.vagues[p.vague];
      for (i = 0; i < n; i++) traits += '<path' + (vague.indexOf(i) >= 0 ? ' class="zone"' : '') + ' d="' + P.contour(d, i, (i % d.cols) * m.l, Math.floor(i / d.cols) * m.h, m.l, m.h) + '"/>';
      p.traits.innerHTML = '<svg width="' + m.tl + '" height="' + m.th + '">' + traits + '</svg>';
      if (p.recul) return; // la photo entière, un instant : les pièces viennent ensuite
      for (i = 0; i < vague.length; i++) if (p.jeu.poses.indexOf(vague[i]) < 0) Puzzle.piece(p, vague[i], i);
    },
    piece: function (p, i, rang) {
      var m = p.m, b = el('button', 'jx-pz-piece'), c = document.createElement('canvas');
      b.setAttribute('data-piece', String(i));
      b.setAttribute('aria-label', 'Pièce ' + (rang + 1));
      b.style.width = m.l + 'px'; b.style.height = m.h + 'px';
      window.PapotePuzzle.peindre(c, p.img, p.d, i, m.l, m.h, m.k);
      c.style.margin = -m.marge + 'px';
      b.appendChild(c);
      on(b, 'click', function (e) { e.stopPropagation(); Puzzle.choisir(p, i); });
      p.els[i] = b;
      Puzzle.mettre(p, i);
      p.zone.appendChild(b);
      if (Anime && !p.neuf && !p.calme) Anime.jouer(c, [{ transform: 'translateX(30vmin)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: rang * 55, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'backwards' });
    },
    // Une photo neuve : on la voit entière un instant, puis les premières pièces partent se ranger à droite.
    presenter: function (p) {
      var e = p.entiere.cloneNode();
      e.getContext('2d').drawImage(p.entiere, 0, 0);
      e.className = 'jx-pz-faites';
      p.vue.appendChild(e);
      Anime.jouer(e, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 2000, fill: 'forwards' });
      setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 2000);
      for (var i in p.els) {
        var a = Puzzle.place(p, +i, true), b = Puzzle.place(p, +i, false);
        p.els[i].vol = Anime.jouer(p.els[i], [
          { transform: 'translate(' + a.x + 'px,' + a.y + 'px)' },
          { transform: 'translate(' + b.x + 'px,' + b.y + 'px) scale(' + b.k + ')' }
        ], { duration: 700, delay: 1300 + p.d.vagues[p.vague].indexOf(+i) * 60, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' });
      }
    },
    choisir: function (p, i) {
      if (p.fini || p.jeu.poses.indexOf(i) >= 0) return;
      var avant = p.sel;
      p.sel = avant === i ? -1 : i;
      if (avant >= 0) Puzzle.mettre(p, avant);
      if (p.sel >= 0) Puzzle.mettre(p, i);
      Puzzle.cible(p, -1);
      aide(Puzzle.aide());
    },
    // Ce point de l'écran est-il à peu près à la place de la pièce i ?
    pres: function (p, i, x, y) {
      var r = p.cadre.querySelector('canvas').getBoundingClientRect(), m = p.m, a = AIMANT * m.vmin;
      var dx = Math.abs(x - r.left - (i % p.d.cols + 0.5) * m.l), dy = Math.abs(y - r.top - (Math.floor(i / p.d.cols) + 0.5) * m.h);
      return dx < Math.max(a, m.l * 0.55) && dy < Math.max(a, m.h * 0.55);
    },
    surPhoto: function (p, x, y) {
      var r = p.cadre.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    },
    toucher: function (p, x, y) {
      if (p.fini || !Puzzle.surPhoto(p, x, y)) return;
      if (p.recul) { Puzzle.approcher(p); return; }
      if (p.sel < 0) { aide('Touchez d’abord une pièce', true); signe(p.cadre); return; }
      if (Puzzle.pres(p, p.sel, x, y)) Puzzle.poser(p, p.sel); else Puzzle.pasLa(p, p.sel, x, y);
    },
    poser: function (p, i) {
      var j = p.jeu, v = p.vague, zone = p.zone, e = p.els[i];
      p.sel = -1; p.commence = true;
      j.poses.push(i);
      Puzzle.mettre(p, i);
      Puzzle.cible(p, -1);
      delete p.els[i];
      if (Anime) {
        Anime.jouer(e.firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 260, delay: 330 });
        Puzzle.eclat(p, i);
      }
      if (window.PapotePuzzle.vague(p.d, j.poses) < 0) { p.fini = true; Puzzle.oublier(p, j); } else Puzzle.retenir(p);
      aide(Puzzle.aide());
      // Arrivée à sa place : elle rejoint les autres, puis la suite sort quand la vague est finie.
      setTimeout(function () {
        if (p.zone !== zone || !zone.parentNode) return;
        Puzzle.fixer(p, i);
        zone.removeChild(e);
        if (p.fini) { if (!zone.querySelector('.jx-pz-piece')) { if (p.loupe) { p.loupe = false; Puzzle.refaire(p); } else Puzzle.finir(p, false); } return; }
        var suite = window.PapotePuzzle.vague(p.d, j.poses);
        if (suite === v || p.vague !== v || zone.querySelector('.jx-pz-piece')) return;
        // Vu de près, un morceau fini : la photo entière revient d'elle-même (Tanguy, 29/12), puis on s'approche du suivant.
        if (p.loupe) {
          p.recul = true;
          Puzzle.refaire(p);
          quandVisible(p, function () { Puzzle.approcher(p); }, 3000);
        } else { Puzzle.sortir(p); Puzzle.arriver(p); }
        if (suite === p.d.bords) { aide('Les bords sont faits !', true); Puzzle.tour(p); } else Puzzle.reflet(p, 0);
      }, 620);
      marquerFin(p);
      garder();
    },
    pasLa: function (p, i, x, y) {
      aide('Essayez une autre place', true);
      Puzzle.mettre(p, i);
      signe(p.els[i].firstChild, 'jx-non');
      Puzzle.rouge(p, i, x, y);
    },
    // Pas la bonne place (Tanguy, 29/12) : la case touchée et la pièce rougissent un court instant.
    rouge: function (p, i, x, y) {
      var m = p.m, d = p.d, r = p.vue.getBoundingClientRect(), zone = p.zone, piece = p.els[i], P = window.PapotePuzzle;
      var c = Math.max(0, Math.min(d.cols - 1, Math.floor((x - r.left) / m.l))), l = Math.max(0, Math.min(d.rangs - 1, Math.floor((y - r.top) / m.h)));
      var vieux = p.vue.querySelector('.jx-pz-rouge');
      if (vieux) p.vue.removeChild(vieux);
      var e = el('div', 'jx-pz-rouge', '<svg width="' + (m.l + 2 * m.marge) + '" height="' + (m.h + 2 * m.marge) + '"><path d="' + P.contour(d, l * d.cols + c, m.marge, m.marge, m.l, m.h) + '"/></svg>');
      e.style.left = (c * m.l - m.marge) + 'px'; e.style.top = (l * m.h - m.marge) + 'px';
      p.vue.appendChild(e);
      piece.classList.add('ratee');
      setTimeout(function () {
        if (e.parentNode) e.parentNode.removeChild(e);
        if (p.zone === zone) piece.classList.remove('ratee');
      }, 900);
    },
    // Une pièce à sa place : son contour s'illumine et quelques éclats dorés en partent.
    eclat: function (p, i) {
      var m = p.m, q = Puzzle.place(p, i, true), P = window.PapotePuzzle;
      var c = el('div', 'jx-pz-eclat', '<svg width="' + (m.l + 2 * m.marge) + '" height="' + (m.h + 2 * m.marge) + '"><path d="' + P.contour(p.d, i, m.marge, m.marge, m.l, m.h) + '"/></svg>');
      c.style.left = (q.x - m.marge) + 'px'; c.style.top = (q.y - m.marge) + 'px';
      for (var k = 0; k < 8; k++) {
        var g = el('i'), a = Math.PI * (k + 0.5) / 4;
        g.style.left = (m.marge + m.l / 2) + 'px'; g.style.top = (m.marge + m.h / 2) + 'px';
        c.appendChild(g);
        Anime.jouer(g, [
          { transform: 'translate(' + Math.cos(a) * m.l * 0.45 + 'px,' + Math.sin(a) * m.h * 0.45 + 'px) scale(1)', opacity: 1 },
          { transform: 'translate(' + Math.cos(a) * (m.l * 0.55 + 4 * m.vmin) + 'px,' + Math.sin(a) * (m.h * 0.55 + 4 * m.vmin) + 'px) scale(.2)', opacity: 0 }
        ], { duration: 520, delay: 340, easing: 'ease-out', fill: 'both' });
      }
      p.zone.appendChild(c);
      Anime.jouer(c.firstChild, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 760, delay: 320, fill: 'both' });
      setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 1100);
    },
    // Un groupe fini : un reflet de lumière traverse la photo.
    reflet: function (p, attente) {
      if (!Anime) return;
      var boite = el('div', 'jx-pz-reflet', '<i></i>');
      p.cadre.appendChild(boite);
      Anime.jouer(boite.firstChild, [{ transform: 'translateX(-60%) skewX(-18deg)' }, { transform: 'translateX(330%) skewX(-18deg)' }], { duration: 1100, delay: attente, easing: 'ease-in-out', fill: 'both' });
      setTimeout(function () { if (boite.parentNode) boite.parentNode.removeChild(boite); }, attente + 1120);
    },
    // Les bords finis : une lumière fait le tour du cadre.
    tour: function (p) {
      if (!Anime) return;
      var l = p.cadre.clientWidth, h = p.cadre.clientHeight, b = el('div', 'jx-pz-tour', '<svg width="' + l + '" height="' + h + '"><rect x="4" y="4" width="' + (l - 8) + '" height="' + (h - 8) + '" rx="4"/></svg>');
      var total = 2 * (l + h) - 32, rect = b.querySelector('rect');
      rect.style.strokeDasharray = total + ' ' + total;
      p.cadre.appendChild(b);
      Anime.jouer(rect, [{ strokeDashoffset: total, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.7 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 1900, easing: 'ease-in-out', fill: 'both' });
      setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 1920);
    },
    // Les pièces du groupe suivant viennent se ranger l'une après l'autre.
    arriver: function (p) {
      if (!Anime) return;
      var n = 0;
      for (var i in p.els) {
        var b = Puzzle.place(p, +i, false);
        p.els[i].vol = Anime.jouer(p.els[i], [
          { transform: 'translate(' + (b.x + 30 * p.m.vmin) + 'px,' + b.y + 'px) scale(' + b.k + ') rotate(25deg)', opacity: 0 },
          { transform: 'translate(' + b.x + 'px,' + b.y + 'px) scale(' + b.k + ')', opacity: 1 }
        ], { duration: 480, delay: 60 * n++, easing: 'cubic-bezier(.22,1.2,.4,1)', fill: 'backwards' });
      }
    },
    // Photo finie : les traits s'effacent, elle vient au milieu de l'écran.
    finir: function (p, tout) {
      var autres = bas.querySelectorAll('.jx-aide-moi, .jx-pz-loupe');
      for (var i = 0; i < autres.length; i++) bas.removeChild(autres[i]);
      p.entiere.className = 'jx-pz-entiere';
      p.vue.appendChild(p.entiere);
      var qui = hote.legende ? hote.legende(p.jeu.photo) : '';
      // La légende se tient à côté de la photo, sur deux lignes ; une photo très large la porte sur elle.
      var libre = p.zone.clientWidth - p.m.large - 2 * p.m.x, cote = qui && libre > 46 * p.m.vmin;
      if (qui) {
        var l = el('p', 'jx-pz-legende' + (cote ? ' cote' : ''));
        l.appendChild(el('span', ''));
        l.firstChild.textContent = cote ? qui.replace(/, (.*)$/, function (t, date) { return '\n' + date.replace(/ /g, '\u00a0'); }) : qui;
        if (cote) l.style.left = (p.m.large + 2 * p.m.x + 4 * p.m.vmin) + 'px';
        (cote ? p.zone : p.cadre).appendChild(l);
      }
      p.zone.className = 'jx-puzzle finie' + (tout ? ' tout-de-suite' : '');
      if (!tout) Puzzle.reflet(p, 1200);
      p.zone.style.transform = 'translateX(' + (libre - (cote ? 46 * p.m.vmin : 0)) / 2 + 'px)';
    },
    cible: function (p, i) {
      var c = p.zone.querySelector('.jx-pz-cible');
      if (c) c.parentNode.removeChild(c);
      if (i < 0) return;
      var m = p.m, q = Puzzle.place(p, i, true);
      c = el('div', 'jx-pz-cible', '<svg width="' + (m.l + 2 * m.marge) + '" height="' + (m.h + 2 * m.marge) + '"><path d="' + window.PapotePuzzle.contour(p.d, i, m.marge, m.marge, m.l, m.h) + '"/></svg>');
      c.style.left = (q.x - m.marge) + 'px'; c.style.top = (q.y - m.marge) + 'px';
      p.zone.insertBefore(c, p.cadre.nextSibling);
      if (Anime) Anime.jouer(c, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 900 });
    },
    aideMoi: function (p) {
      if (p.fini || !p.pret) return;
      if (p.recul) Puzzle.approcher(p);
      // Sans pièce choisie : la première qui reste à droite.
      var l = p.d.vagues[p.vague];
      for (var k = 0; p.sel < 0 && k < l.length; k++) if (p.els[l[k]]) { p.sel = l[k]; Puzzle.mettre(p, p.sel); }
      if (p.sel < 0) return; // les suivantes arrivent
      Puzzle.cible(p, p.sel);
      aide('Touchez la place entourée');
    },
    gestes: function (p, zone) {
      // Une petite pièce se tient au-dessus du doigt, sinon il la cache.
      var haut = Math.min(p.m.l, p.m.h) < 12 * p.m.vmin ? 7 * p.m.vmin : 0;
      glisser(zone, {
        prendre: function (cible) {
          while (cible && cible !== zone && cible.nodeName !== 'BUTTON') cible = cible.parentNode;
          var i = cible && cible !== zone ? +cible.getAttribute('data-piece') : -1;
          return i < 0 || p.fini || !p.els[i] ? null : { i: i };
        },
        bouger: function (o, dx, dy) {
          if (p.sel >= 0 && p.sel !== o.i) { var s = p.sel; p.sel = -1; Puzzle.mettre(p, s); Puzzle.cible(p, -1); }
          Puzzle.mettre(p, o.i, dx, dy - haut);
        },
        lacher: function (o, x, y) {
          var r = p.els[o.i].getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          // Le milieu de la pièce ou le bout du doigt : l'un des deux suffit.
          if (x !== null && (Puzzle.pres(p, o.i, cx, cy) || Puzzle.pres(p, o.i, x, y))) { Puzzle.poser(p, o.i); return; }
          Puzzle.mettre(p, o.i); // elle retourne à sa place à droite
          if (x !== null && Puzzle.surPhoto(p, cx, cy)) { aide('Essayez une autre place', true); Puzzle.rouge(p, o.i, cx, cy); } else aide(Puzzle.aide());
        }
      });
    }
  };

  // ---------- Dames contre l'ordinateur (25/12) ----------
  // Règles et ordinateur dans dames.js (PapoteDames). On touche un pion, ses cases d'arrivée s'allument, on en touche une ;
  // ou on glisse le pion. Quand il faut prendre, les pions qui peuvent le faire sont entourés : la règle se voit.

  var ATTENTE_DAMES = 700; // l'ordinateur ne répond jamais du tac au tac
  var SAUT = 330;          // d'une case à la suivante
  // Plusieurs prises d'un coup (Tanguy, 29/12) : un saut, un arrêt sur la case, la pièce prise s'en va, puis le saut suivant.
  var SAUT_RAFLE = 480, ARRET_RAFLE = 520;
  var COURONNE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-1.8 10.5H4.8z"/></svg>';

  var Dames = {
    pieceHtml: function (v) { return '<span class="jx-dp ' + (v > 0 ? 'b' : 'n') + (Math.abs(v) === 2 ? ' dame' : '') + '">' + (Math.abs(v) === 2 ? COURONNE : '') + '</span>'; },
    aide: function () {
      var p = parties.dames;
      if (!p) return '';
      var s = p.s;
      if (s.gagnant === 0) return 'Vous avez gagné !';
      if (s.gagnant === 1) return 'Basile gagne cette partie';
      if (s.gagnant === 2) return 'Partie nulle : personne ne l’emporte';
      if (s.tour === 1) return 'Basile réfléchit…';
      if (p.sel >= 0) return 'Touchez une case allumée';
      return Dames.prise(p) ? 'Il faut prendre : touchez un pion entouré' : 'À vous : touchez un pion';
    },
    perime: function () { return false; },
    gagne: function (p) { return p.s.gagnant === 0; },
    entrer: function () { if (Anime) Anime.arriver(corps.querySelectorAll('.jx-da-pion'), 14); },
    creer: function () { return { s: window.PapoteDames.nouvellePartie(), sel: -1, commence: false, fini: false, timer: null }; },
    coups: function (p) { return p.s.tour === 0 ? window.PapoteDames.coups(p.s) : []; },
    prise: function (p) { var l = Dames.coups(p); return l.length > 0 && l[0].pris.length > 0; },
    // Arrivées possibles du pion choisi : { case: coup }. Deux chemins vers la même case prennent autant l'un que l'autre.
    arrivees: function (p) {
      var o = {}, n = 0, l = Dames.coups(p);
      for (var i = 0; i < l.length; i++) if (l[i].de === p.sel) { o[window.PapoteDames.arrivee(l[i])] = l[i]; n++; }
      return n ? o : {};
    },
    pose: function (e, i) {
      var D = window.PapoteDames;
      e.style.left = D.col(i) * 10 + '%'; e.style.top = D.rang(i) * 10 + '%';
      e.setAttribute('data-case', String(i));
      return e;
    },
    dessiner: function (p) {
      var s = p.s, D = window.PapoteDames, zone = el('div', 'jx-dames-jeu'), i;
      var l = Dames.coups(p), prise = Dames.prise(p), mobiles = {}, arrivees = Dames.arrivees(p);
      for (i = 0; i < l.length; i++) mobiles[l[i].de] = true;
      var damier = el('div', 'jx-damier');
      if (s.dernier) {
        damier.appendChild(Dames.pose(el('i', 'jx-da-trace'), s.dernier.de));
        damier.appendChild(Dames.pose(el('i', 'jx-da-trace'), D.arrivee(s.dernier)));
      }
      p.els = {};
      for (i = 0; i < 50; i++) {
        if (!s.t[i]) continue;
        var b = Dames.pose(el('button', 'jx-da-pion' + (p.sel === i ? ' choisie' : '') + (prise && mobiles[i] ? ' doit' : ''), Dames.pieceHtml(s.t[i])), i);
        b.setAttribute('data-id', String(s.ids[i]));
        b.setAttribute('aria-label', (s.t[i] > 0 ? 'Votre ' : 'Noir, ') + (Math.abs(s.t[i]) === 2 ? 'dame' : 'pion'));
        p.els[i] = b;
        damier.appendChild(b);
      }
      for (var a in arrivees) damier.appendChild(Dames.pose(el('button', 'jx-da-but' + (p.conseil === +a ? ' conseil' : '')), +a));
      on(damier, 'click', function (e) { Dames.toucher(p, e); });
      zone.appendChild(Dames.pile(s, -1, 'Vous avez pris'));
      zone.appendChild(damier);
      zone.appendChild(Dames.pile(s, 1, 'Vous a pris'));
      corps.appendChild(zone);
      p.damier = damier; p.zone = zone;
      Dames.gestes(p);
      Dames.boutons(p);
      if (s.tour === 1 && s.gagnant < 0 && !p.timer) Dames.tourOrdi(p, 0);
    },
    // Les pièces déjà prises, à côté du damier.
    pile: function (s, camp, texte) {
      var n = 20, h = '';
      for (var i = 0; i < 50; i++) if (s.t[i] * camp > 0) n--;
      for (var k = 0; k < n; k++) h += Dames.pieceHtml(camp);
      var e = el('div', 'jx-da-pile ' + (camp < 0 ? 'moi' : 'lui'));
      if (camp > 0) e.appendChild(el('p', 'jx-face-a', visage(1, s.gagnant >= 0) + '<span>Basile</span>')); // beau joueur : il sourit à la fin
      if (n) { e.appendChild(el('p', 'jx-lab', texte)); e.appendChild(el('div', 'jx-da-pris', h)); }
      return e;
    },
    boutons: function (p) {
      var s = p.s, aMoi = s.tour === 0 && s.gagnant < 0;
      if (!bas.querySelector('.jx-aide-moi')) {
        bas.appendChild(bouton('Annuler', 'jx-annuler', function () { Dames.annuler(parties.dames); }));
        bas.appendChild(bouton('Aide-moi', 'jx-aide-moi', function () { Dames.aideMoi(parties.dames); }));
      }
      var m = function (b, oui) { if (oui) b.removeAttribute('hidden'); else b.setAttribute('hidden', ''); };
      m(bas.querySelector('.jx-aide-moi'), s.gagnant < 0);
      m(bas.querySelector('.jx-annuler'), aMoi && !!s.avant);
    },
    redessiner: function (p) {
      if (ecran !== 'dames' || parties.dames !== p) { garder(); return; }
      corps.innerHTML = '';
      Dames.dessiner(p);
      aide(Dames.aide());
      marquerFin(p);
      garder();
    },
    // Où va le doigt : la case touchée, sinon la case utile la plus proche (moins d'une case d'écart).
    viser: function (p, x, y, utiles) {
      var D = window.PapoteDames, r = p.damier.getBoundingClientRect(), u = r.width / 10, mieux = -1, ecart = u * 1.05;
      for (var k in utiles) {
        var dx = r.left + (D.col(+k) + 0.5) * u - x, dy = r.top + (D.rang(+k) + 0.5) * u - y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < ecart) { ecart = d; mieux = +k; }
      }
      return mieux;
    },
    toucher: function (p, e) {
      var s = p.s, cible = e.target;
      if (Date.now() < p.vol) return;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(p.damier); return; }
      while (cible !== p.damier && !cible.hasAttribute('data-case')) cible = cible.parentNode;
      var arrivees = Dames.arrivees(p), l = Dames.coups(p), utiles = {}, i;
      for (i = 0; i < l.length; i++) utiles[l[i].de] = true;
      for (var a in arrivees) utiles[a] = true;
      // Un pion ou une case allumée touchés en plein ; à côté, on prend la case utile la plus proche.
      i = cible !== p.damier && cible.nodeName === 'BUTTON' ? +cible.getAttribute('data-case') : Dames.viser(p, e.clientX, e.clientY, utiles);
      if (i >= 0 && arrivees[i]) { Dames.jouer(p, arrivees[i]); return; }
      if (i >= 0 && utiles[i]) { p.sel = p.sel === i ? -1 : i; p.conseil = -1; Dames.redessiner(p); return; }
      if (i >= 0 && s.t[i] > 0) {
        aide(Dames.prise(p) ? (l[0].pris.length > 1 ? 'Il faut prendre le plus possible : un pion entouré' : 'Il faut prendre : touchez un pion entouré') : 'Ce pion ne peut pas avancer', true);
        signe(p.els[i], 'jx-non');
        return;
      }
      if (p.sel >= 0) { aide('Ce pion va sur une case allumée', true); signe(p.els[p.sel]); } else signe(p.damier);
    },
    jouer: function (p, c, sansVol) {
      p.sel = -1; p.conseil = -1;
      if (!window.PapoteDames.jouer(p.s, c)) return;
      p.commence = true;
      if (p.s.gagnant >= 0) p.fini = true;
      var avant = p.els, duree = Dames.duree(c);
      // Pendant une rafle, rien d'autre à regarder ni à toucher.
      p.vol = Anime && c.pris.length > 1 ? Date.now() + duree : 0;
      Dames.redessiner(p);
      Dames.animer(p, c, avant, sansVol);
      if (p.vol && ecran === 'dames' && parties.dames === p) {
        var damier = p.damier;
        damier.className += ' rafle';
        setTimeout(function () { damier.className = 'jx-damier'; }, duree);
      }
      if (p.s.gagnant < 0 && p.s.tour === 1) Dames.tourOrdi(p, duree);
    },
    pas: function (c) { return c.pris.length > 1 ? { saut: SAUT_RAFLE, arret: ARRET_RAFLE } : { saut: SAUT, arret: 0 }; },
    duree: function (c) { var t = Dames.pas(c); return c.pris.length ? c.chemin.length * (t.saut + t.arret) - t.arret : SAUT; },
    // La pièce fait son chemin, saut par saut ; les pièces prises s'envolent vers la pile de celui qui les prend.
    animer: function (p, c, avant, sansVol) {
      if (!Anime || !p.damier || !p.damier.parentNode) return;
      var D = window.PapoteDames, fin = D.arrivee(c), e = p.els[fin], u = p.damier.clientWidth / 10, l = [c.de].concat(c.chemin), images = [];
      var vol = function (i, k) { return 'translate(' + (D.col(i) - D.col(fin)) * u + 'px,' + (D.rang(i) - D.rang(fin)) * u + 'px) scale(' + k + ')'; };
      var pas = Dames.pas(c), duree = Dames.duree(c);
      images.push({ transform: vol(l[0], 1), offset: 0 });
      for (var i = 0; i + 1 < l.length; i++) {
        var t = i * (pas.saut + pas.arret);
        if (c.pris.length) {
          var m = 'translate(' + ((D.col(l[i]) + D.col(l[i + 1])) / 2 - D.col(fin)) * u + 'px,' + ((D.rang(l[i]) + D.rang(l[i + 1])) / 2 - D.rang(fin)) * u + 'px) scale(1.22)';
          images.push({ transform: m, offset: (t + pas.saut / 2) / duree });
        }
        images.push({ transform: vol(l[i + 1], 1), offset: Math.min(1, (t + pas.saut) / duree) });
        if (pas.arret && i + 2 < l.length) images.push({ transform: vol(l[i + 1], 1), offset: (t + pas.saut + pas.arret) / duree });
      }
      if (!sansVol && e) {
        e.style.zIndex = 5;
        Anime.jouer(e, images, { duration: Dames.duree(c), easing: c.pris.length ? 'linear' : 'ease-in-out' });
        setTimeout(function () { e.style.zIndex = ''; }, Dames.duree(c));
        // Un pion qui devient dame : la couronne arrive avec lui, pas dès le départ.
        var couronne = p.s.dernier && p.s.dernier.dame && e.querySelector('svg');
        if (couronne) Anime.jouer(couronne, [{ opacity: 0 }, { opacity: 0 }], { duration: Dames.duree(c) });
      }
      if (p.s.dernier && p.s.dernier.dame && e) Anime.sauter(e, sansVol ? 0 : Dames.duree(c));
      var pile = p.zone.querySelector(p.s.dernier.joueur === 0 ? '.moi .jx-da-pris' : '.lui .jx-da-pris');
      for (var k = 0; k < c.pris.length; k++) {
        (function (vieux, k) {
          if (!vieux || !pile) return;
          var copie = vieux.cloneNode(true);
          copie.removeAttribute('data-id'); copie.removeAttribute('data-case');
          copie.className = 'jx-da-pion jx-da-envol';
          p.damier.appendChild(copie);
          var r = copie.getBoundingClientRect(), nb = pile.children.length, but = pile.children[nb - c.pris.length + k], q = but.getBoundingClientRect();
          // Une rafle : chaque pièce part quand on vient de la sauter ; posée au doigt, elles partent aussi une par une.
          var retard = c.pris.length > 1 ? k * (pas.saut + pas.arret) + (sansVol ? 0 : pas.saut) : sansVol ? 0 : 0.6 * SAUT;
          Anime.jouer(copie, [{ transform: 'none' }, { transform: 'translate(' + (q.left + q.width / 2 - r.left - r.width / 2) + 'px,' + (q.top + q.height / 2 - r.top - r.height / 2) + 'px) scale(.62)' }],
            { duration: 520, delay: retard, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' });
          Anime.jouer(but, [{ opacity: 0 }, { opacity: 0 }], { duration: retard + 510 });
          setTimeout(function () { if (copie.parentNode) copie.parentNode.removeChild(copie); }, retard + 520);
        })(avant[c.pris[k]], k);
      }
    },
    // L'ordinateur réfléchit par petites tranches : la tablette ne se fige jamais.
    tourOrdi: function (p, attente) {
      clearTimeout(p.timer);
      var r = window.PapoteDames.reflexion(p.s, p.niveau), debut = Date.now(), delai = attente + ATTENTE_DAMES;
      var tranche = function () {
        p.timer = null;
        if (p.s.tour !== 1 || p.s.gagnant >= 0) return;
        var t = Date.now(), pret = false;
        while (!pret && Date.now() - t < 25) pret = r.pas();
        if (!pret) { p.timer = setTimeout(tranche, 10); return; }
        quandVisible(p, function () {
          Dames.jouer(p, r.coup);
          var n = r.coup.pris.length;
          var la = function () { return !p.fini && ecran === 'dames' && parties.dames === p; };
          if (n > 1 && p.vol && la()) {
            aide('Basile prend ' + n + ' pièces…');
            setTimeout(function () { if (!la() || p.s.tour !== 0) return; aide(Dames.aide()); if (!Dames.prise(p)) aide('Basile a pris ' + n + ' pièces. À vous', true); }, Dames.duree(r.coup));
          } else if (n && la() && !Dames.prise(p)) aide(n > 1 ? 'Basile a pris ' + n + ' pièces. À vous' : 'Basile a pris un pion. À vous', true);
        }, Math.max(0, delai - (Date.now() - debut)));
      };
      p.timer = setTimeout(tranche, attente + 60);
    },
    annuler: function (p) {
      if (p.s.tour !== 0 || !window.PapoteDames.reprendreCoup(p.s)) return;
      p.sel = -1; p.conseil = -1;
      if (ecran === 'dames') redessinerAnime(function () { Dames.dessiner(p); });
      aide(Dames.aide());
      garder();
    },
    aideMoi: function (p) {
      if (p.s.gagnant >= 0) return;
      if (p.s.tour !== 0 || Date.now() < p.vol) { signe(p.damier); return; }
      var c = window.PapoteDames.choisir(p.s, 'conseil');
      p.sel = c.de; p.conseil = window.PapoteDames.arrivee(c);
      Dames.redessiner(p);
      aide('Un bon coup : touchez la case entourée', true);
    },
    gestes: function (p) {
      glisser(p.damier, {
        prendre: function (cible) {
          while (cible !== p.damier && !cible.hasAttribute('data-case')) cible = cible.parentNode;
          var i = cible === p.damier ? -1 : +cible.getAttribute('data-case');
          return p.s.tour === 0 && !(Date.now() < p.vol) && Dames.coups(p).some(function (c) { return c.de === i; }) ? { i: i } : null;
        },
        bouger: function (o, dx, dy) {
          var e = p.els[o.i];
          if (!o.parti) {
            o.parti = true;
            p.sel = o.i;
            // Les cases d'arrivée s'allument sans redessiner le damier : le doigt garde sa pièce.
            var vieux = p.damier.querySelectorAll('.jx-da-but'), k;
            for (k = 0; k < vieux.length; k++) p.damier.removeChild(vieux[k]);
            for (k in Dames.arrivees(p)) p.damier.appendChild(Dames.pose(el('button', 'jx-da-but'), +k));
            e.className += ' porte';
          }
          e.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.15)';
        },
        lacher: function (o, x, y) {
          var r = p.els[o.i].getBoundingClientRect(), but = Dames.arrivees(p), i = -1;
          if (x !== null) i = Dames.viser(p, r.left + r.width / 2, r.top + r.height / 2, but);
          if (i >= 0) { Dames.jouer(p, but[i], true); return; }
          p.sel = -1;
          Dames.redessiner(p);
          var e = p.els[o.i], n = e.getBoundingClientRect();
          if (Anime) Anime.jouer(e, [{ transform: 'translate(' + (r.left + r.width / 2 - n.left - n.width / 2) + 'px,' + (r.top + r.height / 2 - n.top - n.height / 2) + 'px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
        }
      });
    }
  };

  // ---------- Dominos contre l'ordinateur (25/12) ----------
  // Règles et ordinateur dans dominos.js (PapoteDominos). On touche un domino : il se pose. S'il va aux deux bouts, les
  // deux places s'allument et on choisit. La chaîne tourne au bord de la table et rapetisse un peu : rien ne défile.

  var Dominos = {
    // Un domino : g à gauche et d à droite, ou g en haut et d en bas (debout).
    dominoHtml: function (g, d, debout) {
      var P = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]], h = '';
      function moitie(n, dx, dy) {
        for (var i = 0; i < P[n].length; i++) {
          var c = P[n][i] % 3, r = Math.floor(P[n][i] / 3);
          if (!debout) { var t = c; c = r; r = 2 - t; } // les six points restent dans la longueur
          h += '<circle cx="' + (dx + 24 + c * 26) + '" cy="' + (dy + 24 + r * 26) + '" r="9.5"/>';
        }
      }
      moitie(g, 0, 0); moitie(d, debout ? 0 : 100, debout ? 100 : 0);
      return '<svg class="jx-do" viewBox="0 0 ' + (debout ? '100 200' : '200 100') + '"><rect x="2" y="2" width="' + (debout ? 96 : 196) + '" height="' + (debout ? 196 : 96) + '" rx="15"/>' +
        '<path d="' + (debout ? 'M14 100H86' : 'M100 14V86') + '"/>' + h + '</svg>';
    },
    aide: function () {
      var p = parties.dominos, D = window.PapoteDominos;
      if (!p) return '';
      var s = p.s;
      if (s.gagnant >= 0) {
        var v = Dominos.vainqueur(p), m = Dominos.marque(s);
        if (v >= 0) return v ? 'Philomène gagne la partie' : 'Vous gagnez la partie, bravo !';
        if (s.gagnant === 2) return 'Jeu bloqué : égalité, personne ne marque';
        return (s.bloque ? 'Jeu bloqué : ' : s.gagnant ? '' : 'Domino ! ') + (s.gagnant ? 'Philomène marque ' : s.bloque ? 'vous marquez ' : 'Vous marquez ') + m + (m > 1 ? ' points' : ' point');
      }
      if (s.tour === 1) return 'Philomène joue…';
      if (p.sel >= 0) return 'De quel côté ? Touchez la place';
      if (!s.chaine.length) return 'Vous commencez : touchez le domino levé';
      if (!D.coups(s, 0).length) return s.pioche.length ? 'Rien à poser : piochez' : 'Rien à poser : passez';
      return 'À vous : touchez un domino';
    },
    perime: function () { return false; },
    // L'ardoise, comme à la belote : p.ardoise = [vous, Philomène], p.compte : la manche finie y est déjà écrite.
    vainqueur: function (p) { return Math.max(p.ardoise[0], p.ardoise[1]) < p.but ? -1 : p.ardoise[0] > p.ardoise[1] ? 0 : 1; },
    marque: function (s) { return s.gagnant === 0 || s.gagnant === 1 ? window.PapoteDominos.points(s.mains[1 - s.gagnant]) : 0; },
    finir: function (p) {
      if (p.s.gagnant < 0) return;
      p.fini = true;
      if (p.compte) return;
      p.compte = true;
      if (p.s.gagnant < 2) p.ardoise[p.s.gagnant] += Dominos.marque(p.s);
    },
    gagne: function (p) { return Dominos.vainqueur(p) === 0; }, // la fête à la fin de la partie, pas à chaque manche
    entrer: function () { distribuer(corps.querySelector('.jx-do-pioche')); },
    origine: function (e) { return corps.querySelector(dansMaMain(e) ? '.jx-do-pioche' : '.jx-do-ordi'); },
    creer: function (niv, avant) {
      var suite = avant && Dominos.vainqueur(avant) < 0;
      return { s: window.PapoteDominos.nouvellePartie(), ardoise: suite ? avant.ardoise : [0, 0], but: suite ? avant.but : butDominos, compte: false, sel: -1, commence: false, fini: false, timer: null };
    },
    dessiner: function (p) {
      var s = p.s, D = window.PapoteDominos, zone = el('div', 'jx-rami-jeu jx-dominos-jeu'), haut = el('div', 'jx-rami-haut'), gauche = el('div', 'jx-gauche'), i;
      var nb = s.mains[1].length, dos = '';
      for (i = 0; i < nb; i++) dos += '<i></i>';
      gauche.appendChild(el('p', 'jx-face-a', visage(2, s.gagnant >= 0) + '<span>Philomène</span>'));
      // Partie finie : on voit ce qu'il lui restait.
      if (s.gagnant >= 0 && nb) {
        dos = '';
        for (i = 0; i < nb; i++) dos += Dominos.dominoHtml(s.mains[1][i].a, s.mains[1][i].b, true);
      }
      gauche.appendChild(el('div', 'jx-do-ordi' + (nb > 7 ? ' serre' : ''), dos));
      gauche.appendChild(el('p', 'jx-lab jx-do-pioche', 'Pioche : ' + s.pioche.length));
      gauche.appendChild(el('p', 'jx-lab jx-do-ardoise', 'Partie en ' + p.but + '<b>Vous <i>' + p.ardoise[0] + '</i></b><b>Elle <i>' + p.ardoise[1] + '</i></b>'));
      haut.appendChild(gauche);
      var table = el('div', 'jx-zone jx-table jx-do-table');
      haut.appendChild(table);
      zone.appendChild(haut);
      // La main : ce qui ne va pas est pâli, comme à la belote.
      var coups = s.tour === 0 ? D.coups(s, 0) : [], n = s.mains[0].length, pas = Math.min(10.4, 150 / Math.max(1, n)), large = Math.min(9, pas - 0.7);
      var main = el('div', 'jx-main jx-do-main');
      for (i = 0; i < n; i++) {
        (function (d) {
          var ok = coups.some(function (c) { return c.id === d.id; });
          var b = el('button', 'jx-carte-main' + (s.tour === 0 && s.gagnant < 0 && coups.length && !ok ? ' interdite' : '') + (p.sel === d.id || (!s.chaine.length && ok) ? ' choisie' : ''), '<span data-id="' + d.id + '">' + Dominos.dominoHtml(d.a, d.b, true) + '</span>');
          b.setAttribute('data-domino', String(d.id));
          b.setAttribute('aria-label', 'Domino ' + d.a + ' et ' + d.b);
          b.style.width = pas + 'vmin';
          b.firstChild.style.width = large + 'vmin'; b.firstChild.style.height = large * 2 + 'vmin';
          on(b, 'click', function () { Dominos.toucher(p, d.id, b); });
          main.appendChild(b);
        })(s.mains[0][i]);
      }
      if (s.gagnant >= 0) { main = el('div', 'jx-main jx-do-main jx-do-fin'); main.appendChild(Dominos.bilan(p)); }
      zone.appendChild(main);
      corps.appendChild(zone);
      p.mainEl = main; p.table = table;
      Dominos.chaine(p, table);
      Dominos.boutons(p);
      if (s.tour === 1 && s.gagnant < 0 && !p.timer) Dominos.tourOrdi(p);
    },
    bilan: function (p) {
      var t = p.ardoise, m = Dominos.marque(p.s), box = el('div', 'jx-bilan');
      ['Vous', 'Philomène'].forEach(function (nom, i) {
        var l = el('div', 'jx-bilan-l' + (t[i] > t[1 - i] ? ' mieux' : ''), '<span>' + nom + '</span><i><u></u></i><em>' + (p.s.gagnant === i ? '+ ' + m : '') + '</em><b>' + t[i] + '</b>');
        l.querySelector('u').style.width = Math.min(100, t[i] * 100 / p.but) + '%';
        box.appendChild(l);
      });
      return box;
    },
    chaine: function (p, table) {
      var s = p.s, vmin = Math.min(window.innerWidth, window.innerHeight) / 100;
      if (!s.chaine.length) return;
      var L = table.clientWidth / vmin - 2, H = table.clientHeight / vmin - 2, u = 7.2, q;
      do { u -= 0.2; q = window.PapoteDominos.disposer(s.chaine, s.premier, L / u); } while (u > 3.4 && (q.maxY - q.minY) * u > H);
      var cx = table.clientWidth / vmin / 2, cy = table.clientHeight / vmin / 2 - (q.minY + q.maxY) / 2 * u;
      var poser = function (e, x) {
        var l = x.debout ? 1 : 2, h = x.debout ? 2 : 1;
        e.style.width = l * u + 'vmin'; e.style.height = h * u + 'vmin';
        e.style.left = cx + (x.x - l / 2) * u + 'vmin'; e.style.top = cy + (x.y - h / 2) * u + 'vmin';
        table.appendChild(e);
      };
      for (var i = 0; i < s.chaine.length; i++) {
        var d = s.chaine[i], x = q.l[i], e = el('span', 'jx-do-pose' + (p.dernier === d.id ? ' dernier' : ''), x.inverse ? Dominos.dominoHtml(d.d, d.g, x.debout) : Dominos.dominoHtml(d.g, d.d, x.debout));
        e.setAttribute('data-id', String(d.id));
        poser(e, x);
      }
      if (p.sel < 0) return;
      ['g', 'd'].forEach(function (bout) {
        var b = el('button', 'jx-do-but' + (p.conseil === bout ? ' conseil' : ''));
        b.setAttribute('data-bout', bout);
        on(b, 'click', function () { Dominos.poser(p, p.sel, bout); });
        poser(b, q[bout]);
      });
    },
    boutons: function (p) {
      var s = p.s, aMoi = s.tour === 0 && s.gagnant < 0, rien = aMoi && !window.PapoteDominos.coups(s, 0).length;
      if (!bas.querySelector('.jx-aide-moi')) {
        bas.appendChild(bouton('Aide-moi', 'jx-aide-moi', function () { Dominos.aideMoi(parties.dominos); }));
        bas.appendChild(bouton('Piocher', 'jx-piocher plein', function () { Dominos.piocher(parties.dominos); }));
      }
      var m = function (b, oui) { if (oui) b.removeAttribute('hidden'); else b.setAttribute('hidden', ''); };
      var pioche = bas.querySelector('.jx-piocher');
      pioche.innerHTML = s.pioche.length ? 'Piocher' : 'Passer';
      m(pioche, rien);
      m(bas.querySelector('.jx-aide-moi'), s.gagnant < 0 && !rien);
    },
    redessiner: function (p) {
      if (ecran !== 'dominos' || parties.dominos !== p) { garder(); return; }
      redessinerAnime(function () { Dominos.dessiner(p); }, Dominos.origine);
      aide(Dominos.aide());
      marquerFin(p);
      garder();
    },
    toucher: function (p, id, b) {
      var s = p.s, D = window.PapoteDominos;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(b); return; }
      var l = D.coups(s, 0).filter(function (c) { return c.id === id; }), x = D.bouts(s);
      if (!l.length) {
        aide(!x ? 'C’est le domino levé qui commence' : x.g === x.d ? 'Il faut un ' + x.g : 'Il faut un ' + x.g + ' ou un ' + x.d, true);
        signe(b, 'jx-non');
        return;
      }
      if (p.sel === id) { p.sel = -1; p.conseil = null; Dominos.redessiner(p); return; }
      // Un seul bout possible, ou le même nombre aux deux : il se pose tout seul.
      if (l.length < 2 || x.g === x.d) { Dominos.poser(p, id, l[l.length - 1].bout); return; }
      p.sel = id; p.conseil = null;
      Dominos.redessiner(p);
    },
    poser: function (p, id, bout) {
      if (!window.PapoteDominos.poser(p.s, 0, id, bout)) return;
      p.sel = -1; p.conseil = null; p.dernier = id; p.commence = true;
      Dominos.finir(p);
      Dominos.redessiner(p);
    },
    piocher: function (p) {
      var pris = window.PapoteDominos.piocher(p.s, 0);
      if (!pris) return;
      p.commence = true;
      Dominos.finir(p);
      Dominos.redessiner(p);
      if (pris.length > 1 && p.s.tour === 0) aide('Vous avez pioché ' + pris.length + ' dominos. À vous', true);
    },
    tourOrdi: function (p) {
      quandVisible(p, function () {
        var s = p.s, r = window.PapoteDominos.ordiJoue(s, p.niveau);
        if (!r) return;
        if (r.coup) p.dernier = r.coup.id;
        Dominos.finir(p);
        Dominos.redessiner(p);
        if (p.fini || ecran !== 'dominos' || parties.dominos !== p) return;
        var n = r.pris.length, suite = window.PapoteDominos.coups(s, 0).length ? '. À vous' : '. Rien à poser';
        if (n || !r.coup) aide((n ? 'Philomène a pioché ' + n + (n > 1 ? ' dominos' : ' domino') : 'Philomène passe') + suite, true);
      }, ATTENTE_ORDI);
    },
    aideMoi: function (p) {
      var s = p.s;
      if (s.gagnant >= 0) return;
      if (s.tour !== 0) { signe(p.mainEl); return; }
      var c = window.PapoteDominos.choisir(s, 0, 'expert');
      if (!c) return;
      if (!s.chaine.length) { signe(p.mainEl.querySelector('.choisie')); return; }
      p.sel = c.id; p.conseil = c.bout;
      Dominos.redessiner(p);
      aide('Un bon coup : touchez la place entourée', true);
    }
  };

  var MOTEURS = { rami: Rami, belote: Belote, jetons: Jetons, puzzle: Puzzle, paires: Paires, mots: Mots, dames: Dames, dominos: Dominos };

  // ---------- Ce que tablette.js appelle ----------

  function appliquer(o) {
    permis = {};
    for (var i = 0; i < JEUX.length; i++) if (o && o[JEUX[i].id]) permis[JEUX[i].id] = true;
    // Le rami suit l'interrupteur « Jeux » de l'appli (qui allume les paires et les mots ensemble).
    if (o && (o.paires || o.mots) && window.PapoteRami) permis.rami = true;
    if (o && (o.paires || o.mots) && window.PapoteBelote) permis.belote = true;
    if (o && (o.paires || o.mots) && window.PapoteJetons) permis.jetons = true;
    if (o && (o.paires || o.mots) && window.PapotePuzzle) permis.puzzle = true;
    if (o && (o.paires || o.mots) && window.PapoteDames) permis.dames = true;
    if (o && (o.paires || o.mots) && window.PapoteDominos) permis.dominos = true;
  }

  window.PapoteJeux = {
    init: function (element, h) {
      vue = element; hote = h || {}; construire(); reprendre();
      if (window.PapoteLoisirs) window.PapoteLoisirs.init(CADRE); else ecran = 'menu';
    },
    // Réglage de la famille. Pendant qu'on joue, rien ne change à l'écran : il s'applique à la prochaine ouverture.
    regler: function (o, visible) {
      if (visible) { enAttente = o || {}; return; }
      enAttente = null;
      appliquer(o);
    },
    disponible: function () { return !!vue && listePermis().length > 0; },
    // Ouvre la vue (déjà affichée par tablette.js) : la partie en cours s'il y en a une, sinon le menu Loisirs.
    ouvrir: function () {
      if (enAttente) { appliquer(enAttente); enAttente = null; }
      if (!listePermis().length) { hote.accueil(); return; }
      var p = parties[ecran], L = window.PapoteLoisirs;
      if (p && !p.fini) montrer(ecran);
      else montrer(!L ? 'menu' : L.enCours(ecran) ? ecran : 'loisirs');
    },
    // Nouvelle météo reçue pendant que l'écran Météo est ouvert.
    meteoChangee: function () { if (ecran === 'meteo' && corps && corps.firstChild) montrer('meteo', true); },
    // Pour les essais (android/tests/jeux.test.js) : où en est-on, sans rien changer.
    etat: function () {
      var p = parties[ecran];
      return { ecran: ecran, commence: !!(p && p.commence), fini: !!(p && p.fini) };
    }
  };
})();
