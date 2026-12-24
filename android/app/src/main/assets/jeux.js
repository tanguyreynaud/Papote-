/*
 * Jeux de la tablette (07/12) : Rami contre l'ordinateur (23/12), Les paires, Mots mêlés, Solitaire et Puzzle (24/12).
 * Allumés par la famille (families/{fid}.options.jeux = { paires, mots }, un seul interrupteur dans l'appli), éteints
 * sans réglage. Rami, belote et rami à jetons suivent le même interrupteur ; leurs règles : rami.js, belote.js, jetons.js.
 * Solitaire (solitaire.js ; refait en grand, l'ancien avait été retiré le 09/12 : colonnes qui débordaient, cartes
 * illisibles) et Puzzle (puzzle.js) aussi.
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
  var ecran = 'loisirs'; // 'loisirs', 'meteo', 'quiz' (loisirs.js), 'menu' (choix du jeu) ou l'identifiant d'un jeu
  var parties = {};      // partie en cours de chaque jeu, gardée aussi quand Papote se relance (garder/reprendre)
  var titreEl, aideEl, corps, bas;
  var aideTimer = null;

  var JEUX = [
    { id: 'rami', nom: 'Rami', mot: 'Contre l’ordinateur' },
    { id: 'belote', nom: 'Belote', mot: 'Avec l’ordinateur' },
    { id: 'jetons', nom: 'Rami à jetons', mot: 'Contre l’ordinateur' },
    { id: 'solitaire', nom: 'Solitaire', mot: 'Des cartes à ranger' },
    { id: 'puzzle', nom: 'Puzzle', mot: 'Avec les photos de la famille' },
    { id: 'paires', nom: 'Les paires', mot: 'Avec les photos de la famille' },
    { id: 'mots', nom: 'Mots mêlés', mot: 'Des mots à retrouver' }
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
  // Partie gardée dans la tablette (localStorage) : une mise à jour ou un redémarrage de Papote en pleine partie ne
  // l'efface plus (journée de Mamie rejouée, 10/12 : la grille à moitié faite repartait de zéro). Seules les données
  // du jeu sont gardées : les cartes retournées sans paire se referment, la première lettre touchée est oubliée.
  var CLE = 'papote.jeux';
  function garder() {
    try {
      var out = { ecran: ecran, parties: {} };
      if (parties.paires) {
        var p = parties.paires, cartes = [];
        for (var i = 0; i < p.cartes.length; i++) {
          var c = p.cartes[i];
          cartes.push({ cle: c.cle, image: c.image, motif: c.motif, etat: c.etat === 'trouvee' ? 'trouvee' : 'dos' });
        }
        out.parties.paires = { cartes: cartes, dessins: p.dessins, commence: p.commence, fini: p.fini };
      }
      if (parties.mots) {
        var m = parties.mots, places = [];
        for (var k = 0; k < m.places.length; k++) {
          var pl = m.places[k];
          places.push({ mot: pl.mot, cases: pl.cases, trouve: pl.trouve, teinte: pl.teinte });
        }
        out.parties.mots = { theme: m.theme, lettres: m.lettres, places: places, couleur: m.couleur, commence: m.commence, fini: m.fini };
      }
      if (parties.rami) {
        var r = parties.rami;
        out.parties.rami = { s: r.s, commence: r.commence, fini: r.fini };
      }
      if (parties.jetons) {
        var jt = parties.jetons;
        out.parties.jetons = { s: jt.s, commence: jt.commence, fini: jt.fini };
      }
      if (parties.belote) {
        var bl = parties.belote;
        out.parties.belote = { s: bl.s, commence: bl.commence, fini: bl.fini };
      }
      if (parties.solitaire) {
        var so = parties.solitaire;
        out.parties.solitaire = { donne: so.s.donne, coups: so.s.coups, commence: so.commence, fini: so.fini };
      }
      if (parties.puzzle) {
        var pz = parties.puzzle;
        out.parties.puzzle = { etape: pz.etape, nb: pz.nb, liste: pz.liste, jeu: pz.jeu, commence: pz.commence, fini: pz.fini };
      }
      localStorage.setItem(CLE, JSON.stringify(out));
    } catch (e) { /* sans stockage : gardée tant que la page vit, comme avant */ }
  }
  function reprendre() {
    try {
      var g = JSON.parse(localStorage.getItem(CLE) || 'null');
      if (!g || !g.parties) return;
      var p = g.parties.paires, m = g.parties.mots;
      if (p && p.cartes && p.cartes.length === 12) {
        parties.paires = { cartes: p.cartes, ouvertes: [], dessins: !!p.dessins, timer: null, commence: !!p.commence, fini: !!p.fini, fete: !!p.fini };
      }
      if (m && m.lettres && m.places) {
        parties.mots = { theme: m.theme, lettres: m.lettres, places: m.places, debut: -1, couleur: m.couleur || 0, commence: !!m.commence, fini: !!m.fini, fete: !!m.fini };
      }
      var r = g.parties.rami;
      if (r && r.s && r.s.mains && window.PapoteRami) {
        parties.rami = { s: r.s, sel: [], commence: !!r.commence, fini: !!r.fini, fete: !!r.fini, timer: null };
      }
      var jt = g.parties.jetons;
      if (jt && jt.s && jt.s.mains && window.PapoteJetons) {
        parties.jetons = { s: jt.s, sel: [], commence: !!jt.commence, fini: !!jt.fini, fete: !!jt.fini, timer: null };
      }
      var bl = g.parties.belote;
      if (bl && bl.s && bl.s.mains && window.PapoteBelote) {
        parties.belote = { s: bl.s, commence: !!bl.commence, fini: !!bl.fini, fete: !!bl.fini, timer: null, vuPli: 0 };
      }
      var so = g.parties.solitaire, S = window.PapoteSolitaire;
      if (so && so.donne && so.coups && S) {
        // Rejouée depuis la donne : un coup illisible arrête la reprise là, sans rien casser.
        var s = S.nouvelle(so.donne);
        for (var n = 0; n < so.coups.length; n++) if (!S.jouer(s, so.coups[n])) break;
        parties.solitaire = { s: s, commence: !!so.commence, fini: S.gagnee(s), fete: S.gagnee(s), timer: null };
      }
      var pz = g.parties.puzzle;
      if (pz && pz.liste && pz.nb && window.PapotePuzzle && (pz.etape === 'choix' || pz.jeu)) {
        parties.puzzle = { etape: pz.etape, nb: pz.nb, liste: pz.liste, jeu: pz.jeu, sel: -1, commence: !!pz.commence, fini: !!pz.fini, fete: !!pz.fini };
      }
      if (g.ecran === 'quiz' || parties[g.ecran]) ecran = g.ecran;
    } catch (e) { /* rien de lisible : partie neuve */ }
  }

  // Les animations (anime.js) sont du décor : sans elles, tout marche pareil.
  var Anime = window.PapoteAnime || null;
  // Redessine un jeu de cartes : ce qui a changé de place glisse jusqu'à la nouvelle.
  function redessinerAnime(dessiner, origine, apres) {
    var avant = Anime && corps.firstChild ? Anime.photo(corps) : null;
    corps.innerHTML = '';
    dessiner();
    if (!avant) return;
    Anime.voyager(corps, avant, origine);
    if (apres) apres(avant);
  }
  // Une main neuve se distribue carte par carte.
  function distribuer(origine) {
    if (Anime) Anime.voyager(corps, { places: {}, copies: {} }, function (e) { return dansMaMain(e) ? origine : null; }, 55);
  }
  function dansMaMain(e) { return e.parentNode.className.indexOf('jx-carte-main') >= 0; }
  function dataId(c) { return c.id == null ? '' : ' data-id="' + c.id + '"'; }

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
    vue.appendChild(haut); vue.appendChild(corps); vue.appendChild(bas);
  }

  // « Accueil » reste le même bouton d'un écran à l'autre (il ne clignote pas), à droite quand un retour est à gauche
  // (Tanguy, 24/12 : loisirs.css) ; les autres arrivent en fondu.
  var accueilBtn = null;
  function boutonsDuBas(jeu) {
    if (!accueilBtn || accueilBtn.parentNode !== bas) {
      bas.innerHTML = '';
      accueilBtn = bouton(MAISON + '<span>Accueil</span>', 'jx-accueil', function () { hote.accueil(); });
      bas.appendChild(accueilBtn);
    }
    while (bas.lastChild && bas.lastChild !== accueilBtn) bas.removeChild(bas.lastChild);
    if (!jeu) return;
    var ajoute = function (b) { b.className += ' jx-entre'; bas.appendChild(b); };
    if (listePermis().length > 1) ajoute(bouton('Changer de jeu', '', function () { montrer('menu'); }));
    // « Autre partie » n'apparaît qu'à la fin d'une partie (Tanguy, 09/12 : barre du bas trop chargée) :
    // pendant le jeu, rien ne peut effacer la partie par erreur, donc plus de question à poser.
    var autre = bouton('Autre partie', 'jx-autre plein', function () { nouvelle(jeu.id); });
    autre.setAttribute('hidden', '');
    bas.appendChild(autre);
  }

  function jeuCourant() { return MOTEURS[ecran] || null; }

  // sansFondu : l'écran se redessine sur place (réponse du quiz), rien ne doit clignoter.
  function montrer(quoi, sansFondu) {
    clearTimeout(aideTimer);
    var L = window.PapoteLoisirs, rubrique = !!L && L.connait(quoi);
    if (!rubrique && quoi !== 'menu' && !permis[quoi]) quoi = 'menu';
    var liste = listePermis();
    // Un seul jeu allumé : pas d'écran de choix, on y va tout droit.
    if (quoi === 'menu' && liste.length === 1) quoi = liste[0].id;
    ecran = quoi;
    vue.className = 'view jeux jx-' + quoi + (L && quoi !== 'loisirs' && (rubrique || quoi === 'menu') ? ' retour-a-gauche' : '');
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
    boutonsDuBas(infos);
    var neuve = !parties[quoi] || MOTEURS[quoi].perime(parties[quoi]);
    if (neuve) parties[quoi] = MOTEURS[quoi].creer();
    MOTEURS[quoi].dessiner(parties[quoi]);
    aide(MOTEURS[quoi].aide());
    marquerFin(parties[quoi]);
    signe(corps, 'jx-entre');
    if ((neuve || parties[quoi].neuve) && MOTEURS[quoi].entrer) MOTEURS[quoi].entrer();
    parties[quoi].neuve = false;
    garder();
  }

  // Ce que loisirs.js utilise du cadre commun.
  var enHaut = null; // étoiles du quiz, à droite du titre
  var fonduBas = true;
  var CADRE = {
    el: el, on: on, bouton: bouton, signe: signe, montrer: montrer,
    corps: function (e) { corps.appendChild(e); },
    vue: function () { return vue; },
    surPlace: function () { return !fonduBas; }, // l'écran se redessine sans qu'on y arrive
    bas: function (b) { if (fonduBas) b.className += ' jx-entre'; bas.appendChild(b); },
    titre: function (t) { titreEl.textContent = t; },
    enHaut: function (e) { enHaut = e; titreEl.parentNode.appendChild(e); },
    meteo: function () { return hote.meteo ? hote.meteo() : { data: null, dessin: function () { return ''; } }; },
    autorise: function (quoi) { return quoi === 'jeux' ? listePermis().length > 0 : !!hote.meteo && hote.meteo().permise; }
  };

  function nouvelle(id) {
    parties[id] = MOTEURS[id].creer();
    parties[id].neuve = true;
    if (ecran === id) montrer(id);
  }

  // Partie finie : « Autre partie » arrive en douceur, en bleu plein : c'est la suite naturelle.
  function marquerFin(p) {
    var b = bas.querySelector('.jx-autre');
    if (!b) return;
    if (p && p.fini) {
      if (b.hasAttribute('hidden')) { b.removeAttribute('hidden'); signe(b, 'jx-entre'); }
      // Gagné à l'instant (pas une vieille partie rouverte) : la fête, une seule fois.
      if (Anime && p.fete !== true && jeuCourant() && jeuCourant().gagne(p)) {
        // Le temps que la dernière carte arrive.
        setTimeout(function () { if (parties[ecran] === p && p.fini) Anime.feter(vue); }, 500);
      }
      p.fete = true;
    }
    else b.setAttribute('hidden', '');
  }

  function menu(liste) {
    titreEl.textContent = 'Jeux';
    aide('');
    boutonsDuBas(null);
    if (window.PapoteLoisirs) bas.appendChild(bouton('Loisirs', 'jx-entre', function () { montrer('loisirs'); }));
    var rang = el('div', 'jx-tuiles' + (liste.length > 6 ? ' huit' : liste.length > 4 ? ' six' : liste.length > 3 ? ' quatre' : ''));
    var photos = hote.photos ? hote.photos() : [];
    for (var i = 0; i < liste.length; i++) {
      (function (j) {
        var t = el('button', 'jx-tuile jx-t-' + j.id);
        t.setAttribute('data-jeu', j.id);
        t.appendChild(el('span', 'jx-dessin', dessinDuMenu(j.id, photos)));
        var texte = el('span', 'jx-texte');
        texte.appendChild(el('span', 'jx-nom', j.nom));
        t.appendChild(texte);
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
    if (id === 'rami') {
      return '<span class="jx-mini-rami">' + Rami.carteHtml({ v: 9, c: 'C' }) + Rami.carteHtml({ v: 9, c: 'P' }) + Rami.carteHtml({ v: 9, c: 'K' }) + '</span>';
    }
    if (id === 'belote') {
      return '<span class="jx-mini-rami">' + Rami.carteHtml({ v: 11, c: 'C' }) + Rami.carteHtml({ v: 9, c: 'C' }) + Rami.carteHtml({ v: 1, c: 'C' }) + '</span>';
    }
    if (id === 'jetons') {
      return '<span class="jx-mini-jetons">' + Jetons.jetonHtml({ v: 7, c: 'B' }) + Jetons.jetonHtml({ v: 7, c: 'R' }) + Jetons.jetonHtml({ v: 7, c: 'V' }) + '</span>';
    }
    if (id === 'solitaire') {
      return '<span class="jx-mini-rami jx-mini-soli"><span class="jx-dos-c"></span>' + Rami.carteHtml({ v: 13, c: 'P' }) + Rami.carteHtml({ v: 12, c: 'C' }) + '</span>';
    }
    if (id === 'puzzle') return window.PapotePuzzle.dessinDuMenu();
    if (id === 'mots') {
      var l = 'SOLEIAMOURLTJARDINEPCHATO', h = '<span class="jx-mini-grille">';
      for (var i = 0; i < 25; i++) h += '<i' + (i >= 5 && i <= 9 ? ' class="t' + (i === 5 ? ' t1' : i === 9 ? ' t2' : '') + '"' : '') + '>' + l.charAt(i) + '</i>';
      return h + '</span>';
    }
    return '';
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
      if (p && p.fini) return 'Bravo, tout est trouvé !';
      return p && p.dessins ? 'Trouvez deux dessins pareils' : 'Trouvez deux photos pareilles';
    },
    perime: function () { return false; },
    gagne: function () { return true; },
    entrer: function () { if (Anime) Anime.arriver(corps.querySelectorAll('.jx-carte'), 45); },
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
          on(b, 'click', function () { Paires.toucher(p, i); garder(); });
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
        if (Anime) { Anime.sauter(p.els[a], 380); Anime.sauter(p.els[b], 380); }
        p.ouvertes = [];
        var reste = 0;
        for (var k = 0; k < p.cartes.length; k++) if (p.cartes[k].etat !== 'trouvee') reste++;
        if (!reste) { p.fini = true; aide(Paires.aide()); marquerFin(p); }
      } else {
        // Une seconde pour regarder les deux photos, puis elles se retournent (Tanguy 09/12 : 2,5 s, trop long).
        p.timer = setTimeout(function () { Paires.refermer(p); }, 1000);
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
      if (p && p.fini) return 'Bravo, tout est trouvé !';
      // La consigne suit le doigt : d'abord la première lettre, puis la dernière.
      return p && p.debut >= 0 ? 'Puis touchez sa dernière lettre' : 'Touchez la première lettre d’un mot';
    },
    gagne: function () { return true; },
    entrer: function () { if (Anime) Anime.arriver(corps.querySelectorAll('.jx-rang'), 50); },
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
      p.debut = i;
      if (i >= 0) { p.cases[i].classList.add('debut'); signe(p.cases[i]); }
      if (ecran === 'mots' && parties.mots === p) aide(Mots.aide());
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
          // Les lettres sautent l'une après l'autre, puis le mot de la liste.
          if (Anime) {
            for (var q = 0; q < cases.length; q++) Anime.sauter(p.cases[cases[q]], q * 70);
            Anime.sauter(pl.item, cases.length * 70);
          }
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
  var ATTENTE_ORDI = 1400; // le temps de voir que c'est à l'ordinateur, puis ce qu'il a fait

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
      if (s.gagnant === 0) return 'Bravo, vous avez fini !';
      if (s.gagnant === 1) return 'L’ordinateur a fini cette partie';
      if (s.tour === 1) return 'L’ordinateur joue…';
      if (s.etape === 'piocher') return 'Prenez une carte';
      var n = p.sel.length;
      if (!n) return 'Choisissez des cartes';
      if (n === 1) return s.aPose[0] && s.table.length ? 'Jetez-la, ou ajoutez-la à la table' : 'Touchez « Jeter » pour la jeter';
      if (n === 2) return 'Il faut au moins 3 cartes pour poser';
      return 'Touchez « Poser »';
    },
    perime: function () { return false; },
    gagne: function (p) { return p.s.gagnant === 0; },
    entrer: function () { distribuer(corps.querySelector('[data-rami=pioche] .jx-dos-c')); },
    // Une carte neuve vient de la pioche si elle arrive dans la main de Mamie, sinon de chez l'ordinateur.
    origine: function (e) { return corps.querySelector(dansMaMain(e) ? '[data-rami=pioche] .jx-dos-c' : '.jx-ordi-nb .jx-dos-c'); },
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
      gauche.appendChild(el('p', 'jx-ordi-nb', '<span class="jx-dos-c"></span>L’ordinateur : ' + nb + (nb > 1 ? ' cartes' : ' carte')));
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
          var t = s.table[n], b = el('button', 'jx-combi' + (t.joueur === 1 ? ' ordi' : ''));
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
      zone.appendChild(main);
      corps.appendChild(zone);
      p.mainEl = main;
      // Table trop pleine pour sa place : les cartes posées rapetissent (deux crans), rien ne passe sous le bord.
      var crans = ['serre', 'tres-serre'];
      for (var c = 0; c < crans.length && table.scrollHeight > table.clientHeight + 2; c++) {
        table.className = 'jx-zone jx-table ' + crans[c];
      }
      if (table.scrollHeight > table.clientHeight + 2) table.className += ' defile';
      Rami.boutons(p);
      // Partie reprise au tour de l'ordinateur (Papote relancée pendant qu'il « réfléchissait ») : il rejoue.
      if (s.tour === 1 && s.gagnant < 0 && !p.timer) Rami.tourOrdi(p);
    },
    redessiner: function (p) {
      if (ecran !== 'rami' || parties.rami !== p) return;
      redessinerAnime(function () { Rami.dessiner(p); }, Rami.origine);
      aide(Rami.aide());
      marquerFin(p);
      garder();
    },
    // « Poser » et « Jeter » à droite de la barre du bas, seulement quand ils servent.
    boutons: function (p) {
      var s = p.s, n = p.sel.length, jouer = s.tour === 0 && s.etape === 'jouer' && s.gagnant < 0;
      var poser = bas.querySelector('.jx-poser'), jeter = bas.querySelector('.jx-jeter'), aideMoi = bas.querySelector('.jx-aide-moi');
      if (!poser) {
        bas.appendChild(el('span', 'jx-espace'));
        aideMoi = bouton('Aide-moi', 'jx-aide-moi', function () { Rami.aideMoi(parties.rami); });
        bas.appendChild(aideMoi);
        poser = bouton('Poser', 'jx-poser plein', function () { Rami.poser(parties.rami); });
        jeter = bouton('Jeter', 'jx-jeter plein', function () { Rami.jeter(parties.rami); });
        bas.appendChild(poser); bas.appendChild(jeter);
      }
      if (jouer && n >= 3) poser.removeAttribute('hidden'); else poser.setAttribute('hidden', '');
      if (jouer && n === 1) jeter.removeAttribute('hidden'); else jeter.setAttribute('hidden', '');
      if (s.tour === 0 && s.gagnant < 0) aideMoi.removeAttribute('hidden'); else aideMoi.setAttribute('hidden', '');
    },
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
      Rami.redessiner(p);
      if (c.quoi === 'poser') aide('Ces cartes se posent : touchez « Poser »', true);
      else if (c.quoi === 'completer') { entourer('[data-combi="' + c.combinaison + '"]'); aide('Elle va sur la table : touchez l’entourée', true); }
      else aide('Rien à poser : jetez celle-ci', true);
    },
    erreur: function (p, raison) {
      aide(raison, true);
      if (p.mainEl) signe(p.mainEl, 'jx-non');
    },
    piocher: function (p, source) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(corps.querySelector('[data-rami=' + source + ']')); return; }
      if (s.etape !== 'piocher') { Rami.erreur(p, 'Vous avez déjà pris une carte'); return; }
      var r = window.PapoteRami.piocher(s, 0, source);
      if (!r.ok) { Rami.erreur(p, r.raison); return; }
      p.commence = true;
      p.nouvelle = r.carte.id; // la carte prise est entourée : on voit tout de suite laquelle c'est
      Rami.redessiner(p);
    },
    choisir: function (p, id, b) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(b); return; }
      if (s.etape === 'piocher') { Rami.erreur(p, 'Prenez d’abord une carte'); return; }
      var i = p.sel.indexOf(id);
      if (i >= 0) p.sel.splice(i, 1); else p.sel.push(id);
      b.className = Rami.classe(p, id);
      Rami.boutons(p);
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
      if (p.sel.length !== 1) { Rami.erreur(p, 'Choisissez une seule carte'); return; }
      var r = window.PapoteRami.completer(s, 0, p.sel[0], n);
      if (!r.ok) { Rami.erreur(p, r.raison); return; }
      p.sel = [];
      if (s.gagnant === 0) p.fini = true;
      Rami.redessiner(p);
      if (r.joker) aide('Le joker revient dans votre main', true);
    },
    jeter: function (p) {
      var s = p.s;
      if (p.sel.length !== 1) { Rami.erreur(p, 'Choisissez une seule carte à jeter'); return; }
      var r = window.PapoteRami.jeter(s, 0, p.sel[0]);
      if (!r.ok) { Rami.erreur(p, r.raison); return; }
      p.sel = []; p.nouvelle = null;
      if (r.fini) p.fini = true;
      Rami.redessiner(p);
      if (!r.fini) Rami.tourOrdi(p);
    },
    tourOrdi: function (p) {
      clearTimeout(p.timer);
      p.timer = setTimeout(function () {
        p.timer = null;
        var coups = window.PapoteRami.ordiJoue(p.s, null, 'facile'); // niveau facile pour tous (Tanguy, 23/12)
        if (p.s.gagnant === 1) p.fini = true;
        garder();
        if (ecran !== 'rami' || parties.rami !== p) return; // il a joué ; l'écran se refera à la prochaine ouverture
        Rami.redessiner(p);
        var dernier = coups[coups.length - 1];
        if (!p.fini && dernier && dernier.coup === 'jeter') {
          var posees = coups.some(function (c) { return c.coup === 'poser' || c.coup === 'completer'; });
          aide((posees ? 'L’ordinateur a posé, puis jeté ' : 'L’ordinateur a jeté ') + nomCarte(dernier.carte), true);
        }
      }, ATTENTE_ORDI);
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
  // Les règles sont dans belote.js (PapoteBelote). Mamie (en bas) joue avec l'ordinateur en face, contre deux
  // ordinateurs à gauche et à droite. Une donne à la fois, sans tableau des scores : à la fin, on dit simplement qui a
  // fait le plus de points. Les cartes qu'elle n'a pas le droit de jouer sont pâlies.

  var PLACES = ['Vous', 'À droite', 'Votre partenaire', 'À gauche']; // ordre de jeu 0 → 1 → 2 → 3 (vers la droite)
  var NOMS_JOUEUR = ['vous', 'l’adversaire de droite', 'votre partenaire', 'l’adversaire de gauche'];
  var ATTENTE_BELOTE = 900;   // entre deux cartes des ordinateurs
  var ATTENTE_PLI = 1500;     // le temps de voir le pli fini avant qu'il soit ramassé

  function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function couleurHtml(c) { return '<span class="' + (c === 'C' || c === 'K' ? 'jx-rouge' : 'jx-noir') + '">' + SIGNES[c] + '</span>'; }

  var Belote = {
    aide: function () {
      var p = parties.belote;
      if (!p) return '';
      var s = p.s;
      if (s.etape === 'rien') return 'Personne n’a pris : on redistribue';
      if (s.etape === 'fini') return Belote.fin(s);
      if (s.etape === 'enchere') {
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
    fin: function (s) {
      var r = s.resultat, nous = r.marque[0], eux = r.marque[1];
      if (r.capot === 0) return 'Bravo, tous les plis pour vous !';
      if (nous > eux) return 'Bravo ! ' + nous + ' points contre ' + eux;
      return 'L’autre équipe a fait ' + eux + ' points contre ' + nous;
    },
    perime: function () { return false; },
    gagne: function (p) { return p.s.resultat && p.s.resultat.marque[0] > p.s.resultat.marque[1]; },
    entrer: function () { distribuer(corps.querySelector('.jx-bel-joueur.j2')); },
    origine: function (e) {
      if (dansMaMain(e)) return corps.querySelector('.jx-bel-joueur.j2');
      var j = /\bj([123])\b/.exec(e.parentNode.className);
      return j ? corps.querySelector('.jx-bel-joueur.j' + j[1]) : null;
    },
    creer: function (donneur) {
      return { s: window.PapoteBelote.nouvelleDonne(donneur == null ? 3 : donneur), commence: false, fini: false, timer: null, vuPli: 0 };
    },
    dessiner: function (p) {
      var s = p.s, B = window.PapoteBelote;
      var zone = el('div', 'jx-belote');
      // En haut : l'atout et qui a pris, le partenaire, les plis de chaque équipe.
      var haut = el('div', 'jx-bel-haut');
      var info = s.atout ? 'Atout : ' + couleurHtml(s.atout) + ' ' + NOMS_COULEUR[s.atout] + '<small>Pris par ' + NOMS_JOUEUR[s.preneur] + '</small>' : 'On choisit l’atout';
      haut.appendChild(el('p', 'jx-bel-info', info));
      haut.appendChild(Belote.joueur(s, 2));
      var plis = [0, 0];
      for (var i = 0; i < s.plis.length; i++) plis[B.equipe(s.plis[i].gagnant)]++;
      haut.appendChild(el('p', 'jx-bel-plis', 'Plis : vous ' + plis[0] + ' · eux ' + plis[1]));
      zone.appendChild(haut);
      // Au milieu : à gauche, le tapis (pli en cours ou choix de l'atout), à droite.
      var milieu = el('div', 'jx-bel-milieu');
      milieu.appendChild(Belote.joueur(s, 3));
      var tapis = el('div', 'jx-tapis');
      if (s.etape === 'enchere' || s.etape === 'rien') tapis.appendChild(Belote.enchere(p));
      else {
        var cartes = s.pli.length ? s.pli : (p.vuPli ? s.plis[s.plis.length - 1].cartes : []);
        for (var k = 0; k < cartes.length; k++) {
          var place = el('span', 'jx-pli j' + cartes[k].joueur, Rami.carteHtml(cartes[k].carte));
          tapis.appendChild(place);
        }
      }
      milieu.appendChild(tapis);
      milieu.appendChild(Belote.joueur(s, 1));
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
    // Un ordinateur : son nom et le dos de ses cartes (combien il lui en reste).
    joueur: function (s, j) {
      var n = s.mains[j].length, dos = '';
      for (var i = 0; i < Math.min(n, 8); i++) dos += '<span class="jx-dos-c"></span>';
      var e = el('div', 'jx-bel-joueur j' + j + (s.etape === 'jeu' && s.tour === j ? ' joue' : ''));
      e.appendChild(el('p', 'jx-lab', PLACES[j]));
      e.appendChild(el('div', 'jx-bel-dos', dos));
      return e;
    },
    // Le choix de l'atout : la carte retournée au milieu, et les boutons quand c'est à Mamie.
    enchere: function (p) {
      var s = p.s, box = el('div', 'jx-bel-enchere');
      box.appendChild(el('span', 'jx-pile-c', Rami.carteHtml(s.retournee)));
      if (s.etape !== 'enchere' || s.tour !== 0) return box;
      var choix = el('div', 'jx-bel-choix');
      var couleurs = s.tourEnchere === 1 ? [s.retournee.c] : ['P', 'C', 'K', 'T'].filter(function (c) { return c !== s.retournee.c; });
      for (var i = 0; i < couleurs.length; i++) {
        (function (c) {
          var b = bouton('Prendre ' + couleurHtml(c), 'jx-prendre plein', function () { Belote.encherir(p, c); });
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
        if (!dernier || p.vuPli || p.s.etape !== 'jeu') return;
        Anime.ramasser(corps, avant, dernier.gagnant === 0 ? p.mainEl : corps.querySelector('.jx-bel-joueur.j' + dernier.gagnant));
      });
      aide(Belote.aide());
      marquerFin(p);
      garder();
    },
    encherir: function (p, choix) {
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
      Belote.apres(p, r);
    },
    // Après une carte jouée : pli fini à montrer, annonce de belote, fin de donne.
    apres: function (p, r) {
      if (r.pli) p.vuPli = 1;
      if (p.s.etape === 'fini') p.fini = true;
      Belote.redessiner(p);
      if (r.annonce) aide(r.annonce + ' !', true);
    },
    // Ce qui doit se passer tout seul ensuite (ordinateurs, pli ramassé, nouvelle donne), un pas à la fois.
    suite: function (p) {
      var s = p.s;
      if (p.timer || s.etape === 'fini') return;
      var pas = null, delai = ATTENTE_BELOTE;
      if (p.vuPli) { pas = function () { p.vuPli = 0; }; delai = ATTENTE_PLI; }
      else if (s.etape === 'rien') {
        pas = function () { var d = (s.donneur + 1) % 4; p.s = window.PapoteBelote.nouvelleDonne(d); };
        delai = ATTENTE_PLI;
      } else if (s.tour !== 0) {
        pas = function () {
          var r = window.PapoteBelote.ordiJoue(p.s);
          if (r && r.pli) p.vuPli = 1;
          if (p.s.etape === 'fini') p.fini = true;
          p.annonce = r && r.annonce;
        };
      }
      if (!pas) return;
      p.timer = setTimeout(function () {
        p.timer = null;
        pas();
        Belote.redessiner(p);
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
    aide: function () {
      var p = parties.jetons;
      if (!p) return '';
      var s = p.s;
      if (s.bloquee && s.gagnant === 0) return 'Plus de pioche : vous gagnez !';
      if (s.bloquee && s.gagnant === 1) return 'Plus de pioche : l’ordinateur gagne';
      if (s.gagnant === 0) return 'Bravo, vous avez fini !';
      if (s.gagnant === 1) return 'L’ordinateur a fini cette partie';
      if (s.tour === 1) return 'L’ordinateur joue…';
      var n = p.sel.length;
      if (!n) return s.posesDuTour ? 'Posez encore, ou « J’ai fini »' : 'Choisissez des jetons, ou piochez';
      if (n === 1) return s.aPose[0] && s.table.length ? 'Touchez une combinaison de la table' : 'Il faut au moins 3 jetons pour poser';
      if (n === 2) return 'Il faut au moins 3 jetons pour poser';
      return 'Touchez « Poser »';
    },
    perime: function () { return false; },
    gagne: function (p) { return p.s.gagnant === 0; },
    entrer: function () { distribuer(corps.querySelector('.jx-pioche-nb')); },
    origine: function (e) { return corps.querySelector(dansMaMain(e) ? '.jx-pioche-nb' : '.jx-ordi-nb .dos'); },
    creer: function () { return { s: window.PapoteJetons.nouvellePartie(), sel: [], commence: false, fini: false, timer: null }; },
    dessiner: function (p) {
      var s = p.s;
      var zone = el('div', 'jx-rami-jeu jx-jetons');
      var haut = el('div', 'jx-rami-haut');
      var gauche = el('div', 'jx-gauche');
      var nb = s.mains[1].length;
      gauche.appendChild(el('p', 'jx-ordi-nb', '<span class="jx-j dos"></span><span>L’ordinateur<br>' + nb + (nb > 1 ? ' jetons' : ' jeton') + '</span>'));
      gauche.appendChild(el('p', 'jx-pioche-nb', 'Pioche : ' + s.pioche.length + (s.pioche.length > 1 ? ' jetons' : ' jeton')));
      haut.appendChild(gauche);
      var table = el('div', 'jx-zone jx-table');
      table.appendChild(el('p', 'jx-lab', 'Sur la table'));
      var combis = el('div', 'jx-combis');
      for (var n = 0; n < s.table.length; n++) {
        (function (n) {
          var t = s.table[n], b = el('button', 'jx-combi' + (t.joueur === 1 ? ' ordi' : ''));
          b.setAttribute('data-combi', String(n));
          var h = '';
          for (var k = 0; k < t.jetons.length; k++) h += Jetons.jetonHtml(t.jetons[k], 'p');
          b.innerHTML = h;
          on(b, 'click', function () { Jetons.completer(p, n); });
          combis.appendChild(b);
        })(n);
      }
      table.appendChild(combis);
      haut.appendChild(table);
      zone.appendChild(haut);
      var main = el('div', 'jx-main');
      var tri = window.PapoteJetons.trierMain(s.mains[0]);
      // Les jetons se serrent juste ce qu'il faut pour tenir sur la largeur.
      var pas = tri.length > 1 ? Math.min(11, (150 - 10) / (tri.length - 1)) : 0;
      for (var j = 0; j < tri.length; j++) {
        (function (t, j) {
          var b = el('button', 'jx-carte-main' + (p.sel.indexOf(t.id) >= 0 ? ' choisie' : '') + (p.nouveau === t.id ? ' nouvelle' : ''), Jetons.jetonHtml(t));
          b.setAttribute('data-jeton', String(t.id));
          if (j) b.style.marginLeft = (pas - 10) + 'vmin';
          on(b, 'click', function () { Jetons.choisir(p, t.id, b); });
          main.appendChild(b);
        })(tri[j], j);
      }
      zone.appendChild(main);
      corps.appendChild(zone);
      p.mainEl = main;
      var crans = ['serre', 'tres-serre'];
      for (var c = 0; c < crans.length && table.scrollHeight > table.clientHeight + 2; c++) table.className = 'jx-zone jx-table ' + crans[c];
      if (table.scrollHeight > table.clientHeight + 2) table.className += ' defile';
      Jetons.boutons(p);
      if (s.tour === 1 && s.gagnant < 0 && !p.timer) Jetons.tourOrdi(p);
    },
    redessiner: function (p) {
      if (ecran !== 'jetons' || parties.jetons !== p) { garder(); return; }
      redessinerAnime(function () { Jetons.dessiner(p); }, Jetons.origine);
      aide(Jetons.aide());
      marquerFin(p);
      garder();
    },
    boutons: function (p) {
      var s = p.s, n = p.sel.length, aMoi = s.tour === 0 && s.gagnant < 0;
      var poser = bas.querySelector('.jx-poser'), fin = bas.querySelector('.jx-finir'), aideMoi = bas.querySelector('.jx-aide-moi');
      if (!poser) {
        bas.appendChild(el('span', 'jx-espace'));
        aideMoi = bouton('Aide-moi', 'jx-aide-moi', function () { Jetons.aideMoi(parties.jetons); });
        poser = bouton('Poser', 'jx-poser plein', function () { Jetons.poser(parties.jetons); });
        fin = bouton('Piocher', 'jx-finir plein', function () { Jetons.finir(parties.jetons); });
        bas.appendChild(aideMoi); bas.appendChild(poser); bas.appendChild(fin);
      }
      // Un seul bouton bleu à la fois : « Poser » quand 3 jetons sont levés, sinon « Piocher » / « J'ai fini ».
      if (aMoi && n >= 3) poser.removeAttribute('hidden'); else poser.setAttribute('hidden', '');
      if (aMoi && n < 3) fin.removeAttribute('hidden'); else fin.setAttribute('hidden', '');
      fin.innerHTML = s.posesDuTour ? 'J’ai fini' : 'Piocher';
      fin.classList.remove('jx-conseil');
      if (aMoi) aideMoi.removeAttribute('hidden'); else aideMoi.setAttribute('hidden', '');
    },
    erreur: function (p, raison) { aide(raison, true); if (p.mainEl) signe(p.mainEl, 'jx-non'); },
    choisir: function (p, id, b) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(b); return; }
      var i = p.sel.indexOf(id);
      if (i >= 0) p.sel.splice(i, 1); else p.sel.push(id);
      b.className = 'jx-carte-main' + (i >= 0 ? '' : ' choisie') + (p.nouveau === id ? ' nouvelle' : '');
      Jetons.boutons(p);
      aide(Jetons.aide());
      garder();
    },
    poser: function (p) {
      var s = p.s, jetons = s.mains[0].filter(function (j) { return p.sel.indexOf(j.id) >= 0; });
      var groupes = Jetons.decouper(jetons);
      if (!groupes) { Jetons.erreur(p, window.PapoteJetons.combinaison(jetons).raison || 'Ces jetons ne vont pas ensemble'); return; }
      var r = window.PapoteJetons.poser(s, 0, groupes.map(function (g) { return g.map(function (j) { return j.id; }); }));
      if (!r.ok) { Jetons.erreur(p, r.raison); return; }
      p.sel = []; p.commence = true;
      if (s.gagnant === 0) p.fini = true;
      Jetons.redessiner(p);
    },
    completer: function (p, n) {
      var s = p.s;
      if (s.gagnant >= 0 || s.tour !== 0) { signe(corps.querySelector('[data-combi="' + n + '"]')); return; }
      if (p.sel.length !== 1) { Jetons.erreur(p, 'Choisissez un seul jeton'); return; }
      var r = window.PapoteJetons.completer(s, 0, p.sel[0], n);
      if (!r.ok) { Jetons.erreur(p, r.raison); return; }
      p.sel = []; p.commence = true;
      if (s.gagnant === 0) p.fini = true;
      Jetons.redessiner(p);
    },
    finir: function (p) {
      var r = window.PapoteJetons.finirTour(p.s, 0);
      if (!r.ok) { Jetons.erreur(p, r.raison); return; }
      p.sel = []; p.commence = true;
      p.nouveau = r.pioche ? r.pioche.id : null;
      if (p.s.gagnant >= 0) p.fini = true;
      Jetons.redessiner(p);
      if (p.s.gagnant < 0) Jetons.tourOrdi(p);
    },
    tourOrdi: function (p) {
      clearTimeout(p.timer);
      p.timer = setTimeout(function () {
        p.timer = null;
        var coups = window.PapoteJetons.ordiJoue(p.s, null, 'facile');
        if (p.s.gagnant >= 0) p.fini = true;
        garder();
        if (ecran !== 'jetons' || parties.jetons !== p) return;
        Jetons.redessiner(p);
        if (!p.fini) aide(coups.some(function (c) { return c.coup !== 'piocher'; }) ? 'L’ordinateur a posé des jetons' : 'L’ordinateur a pioché', true);
      }, ATTENTE_ORDI);
    },
    aideMoi: function (p) {
      var c = window.PapoteJetons.conseil(p.s, 0);
      if (!c) return;
      if (c.quoi === 'piocher') {
        var f = bas.querySelector('.jx-finir');
        if (f) { f.classList.add('jx-conseil'); signe(f); }
        aide(p.s.posesDuTour ? 'Plus rien à poser : « J’ai fini »' : 'Rien à poser : piochez', true);
        return;
      }
      p.sel = c.quoi === 'poser' ? c.ids.slice() : [c.id];
      Jetons.redessiner(p);
      if (c.quoi === 'poser') aide('Ces jetons se posent : touchez « Poser »', true);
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

  // ---------- Glisser du doigt (solitaire, puzzle) ----------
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

  // ---------- Solitaire (24/12) ----------
  // Règles dans solitaire.js (PapoteSolitaire). Mamie touche une carte : elle se place toute seule. On peut aussi la glisser.
  // Toutes les donnes se gagnent, « Annuler » remonte jusqu'au début et « Aide-moi » trouve toujours une suite.

  var HAUT_CARTE = 19.5; // vmin, comme .jx-soli .jx-c dans jeux.css

  var Soli = {
    aide: function () {
      var p = parties.solitaire;
      if (!p) return '';
      if (p.fini) return 'Bravo, tout est rangé !';
      if (window.PapoteSolitaire.finToute(p.s)) return 'Tout se range tout seul !';
      return p.s.coups.length < 6 ? 'Touchez une carte, elle se place' : '';
    },
    perime: function () { return false; },
    gagne: function () { return true; },
    entrer: function () {
      if (Anime) Anime.voyager(corps, { places: {}, copies: {} }, function (e) { return e.parentNode.className.indexOf('jx-soli-c') >= 0 || e.className.indexOf('jx-soli-c') >= 0 ? corps.querySelector('.jx-soli-pioche') : null; }, 35);
    },
    creer: function () {
      var avant = parties.solitaire;
      return { s: window.PapoteSolitaire.auHasard(null, avant && avant.s.donne), commence: false, fini: false, timer: null };
    },
    dessiner: function (p) {
      var s = p.s, zone = el('div', 'jx-soli' + (p.fini ? ' finie' : '')), cote = el('div', 'jx-soli-cote');
      // À gauche : la pioche, la carte sortie, et les quatre rangements.
      var reste = s.talon.length - s.vu;
      var pioche = el('button', 'jx-soli-pioche', reste ? '<span class="jx-dos-c"></span>' : '<span class="jx-soli-place">' + (s.talon.length ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.200-5.100M17.500 2.500v5h-5" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '') + '</span>');
      pioche.setAttribute('aria-label', reste ? 'Pioche' : 'Reprendre la pioche');
      on(pioche, 'click', function () { Soli.piocher(p); });
      cote.appendChild(pioche);
      var vue = el('button', 'jx-soli-vue');
      // La carte d'en dessous est déjà là quand celle du dessus s'en va.
      if (s.vu > 1) vue.appendChild(el('span', 'jx-soli-sous', Rami.carteHtml(s.talon[s.vu - 2])));
      if (s.vu) vue.appendChild(el('span', 'jx-soli-dessus', Rami.carteHtml(s.talon[s.vu - 1])));
      else vue.appendChild(el('span', 'jx-soli-place'));
      vue.setAttribute('aria-label', s.vu ? nomCarte(s.talon[s.vu - 1]) : 'Pas de carte sortie');
      on(vue, 'click', function () { Soli.toucher(p, ['t'], vue); });
      cote.appendChild(vue);
      var couleurs = ['P', 'C', 'T', 'K'];
      for (var k = 0; k < 4; k++) {
        (function (c) {
          var b = el('button', 'jx-soli-base'), v = s.base[c];
          b.setAttribute('data-base', c);
          b.setAttribute('aria-label', 'Rangement ' + NOMS_COULEUR[c]);
          var ids = 'PCKT'.indexOf(c) * 13;
          if (v > 1) b.appendChild(el('span', 'jx-soli-sous', Rami.carteHtml({ id: ids + v - 1, v: v - 1, c: c })));
          b.appendChild(v ? el('span', 'jx-soli-dessus', Rami.carteHtml({ id: ids + v, v: v, c: c })) : el('span', 'jx-soli-place', '<i>' + SIGNES[c] + '</i>'));
          on(b, 'click', function () { signe(b); });
          cote.appendChild(b);
        })(couleurs[k]);
      }
      zone.appendChild(cote);
      // Les sept colonnes : elles se resserrent juste ce qu'il faut pour ne jamais dépasser du tapis.
      var cols = el('div', 'jx-soli-cols');
      zone.appendChild(cols);
      corps.appendChild(zone);
      var vmin = Math.min(window.innerWidth, window.innerHeight) / 100, place = (cols.clientHeight || 64 * vmin) / vmin - HAUT_CARTE - 0.6;
      for (var i = 0; i < 7; i++) {
        (function (i) {
          var c = s.col[i], col = el('div', 'jx-soli-col' + (p.arrivee === i ? ' dessus' : ''));
          col.setAttribute('data-col', String(i));
          var n = c.face.length, serre = c.dos.length * 1.9 + (n - 1) * 6.4 > place;
          var dos = serre ? 1.1 : 1.9, pas = n > 1 ? Math.min(6.4, (place - c.dos.length * dos) / (n - 1)) : 6.4;
          if (!n) {
            var vide = el('button', 'jx-soli-vide', '<span class="jx-soli-place"></span>');
            vide.setAttribute('aria-label', 'Colonne vide, pour un roi');
            on(vide, 'click', function () { signe(vide); aide('Ici, on pose un roi', true); });
            col.appendChild(vide);
          }
          for (var j = 0; j < c.dos.length; j++) {
            var d = el('span', 'jx-dos-c jx-soli-c');
            d.setAttribute('data-id', String(c.dos[j].id));
            d.style.top = (j * dos) + 'vmin';
            col.appendChild(d);
          }
          for (var f = 0; f < n; f++) {
            (function (f) {
              var b = el('button', 'jx-soli-c', Rami.carteHtml(c.face[f]));
              b.setAttribute('data-carte', String(c.face[f].id));
              b.setAttribute('data-rang', String(f));
              b.setAttribute('aria-label', nomCarte(c.face[f]));
              b.style.top = (c.dos.length * dos + f * pas) + 'vmin';
              // Colonne serrée : le chiffre rapetisse avec la bande qui reste visible.
              if (pas < 6 && f < n - 1) { var t = b.querySelectorAll('b, em'); t[0].style.fontSize = pas * 0.93 + 'vmin'; t[1].style.fontSize = pas * 0.84 + 'vmin'; }
              on(b, 'click', function () { Soli.toucher(p, ['c', i, f], b); });
              col.appendChild(b);
            })(f);
          }
          cols.appendChild(col);
        })(i);
      }
      p.zone = zone;
      Soli.gestes(p, zone);
      Soli.boutons(p);
      Soli.suite(p);
    },
    boutons: function (p) {
      var annuler = bas.querySelector('.jx-annuler'), aideMoi = bas.querySelector('.jx-aide-moi');
      if (!annuler) {
        bas.appendChild(el('span', 'jx-espace'));
        annuler = bouton('Annuler', 'jx-annuler', function () { Soli.annuler(parties.solitaire); });
        aideMoi = bouton('Aide-moi', 'jx-aide-moi', function () { Soli.aideMoi(parties.solitaire); });
        bas.appendChild(annuler); bas.appendChild(aideMoi);
      }
      var joue = !p.fini && !window.PapoteSolitaire.finToute(p.s);
      if (joue && p.s.coups.length) annuler.removeAttribute('hidden'); else annuler.setAttribute('hidden', '');
      if (joue) aideMoi.removeAttribute('hidden'); else aideMoi.setAttribute('hidden', '');
    },
    redessiner: function (p) {
      if (ecran !== 'solitaire' || parties.solitaire !== p) { garder(); return; }
      redessinerAnime(function () { Soli.dessiner(p); }, function (e) {
        // Seule la carte qu'on vient de piocher sort de la pioche.
        return p.pioche && e.parentNode.className === 'jx-soli-dessus' ? corps.querySelector('.jx-soli-pioche') : null;
      }, function (avant) {
        // Une carte découverte se retourne sur place.
        for (var id in avant.copies) {
          if (avant.copies[id].className.indexOf('jx-dos-c') < 0) continue;
          var e = corps.querySelector('.jx-soli-cols button [data-id="' + id + '"]');
          if (e) Anime.jouer(e, [{ transform: 'perspective(120vmin) rotateY(90deg)' }, { transform: 'none' }], { duration: 260, delay: 200, easing: 'ease-out', fill: 'backwards' });
        }
      });
      p.pioche = false;
      aide(Soli.aide());
      marquerFin(p);
      garder();
    },
    libre: function (p) { return !p.fini && !window.PapoteSolitaire.finToute(p.s); },
    piocher: function (p) {
      if (!Soli.libre(p) || !window.PapoteSolitaire.jouer(p.s, ['p'])) { signe(corps.querySelector('.jx-soli-pioche')); return; }
      p.commence = true; p.montre = null; p.arrivee = -1; p.pioche = p.s.vu > 0;
      Soli.redessiner(p);
    },
    // qui : la carte touchée, sans dire où (['t'] ou ['c', colonne, rang]).
    toucher: function (p, qui, e) {
      var S = window.PapoteSolitaire, m = p.montre;
      if (!Soli.libre(p)) { signe(e); return; }
      if (qui[0] === 't' && !p.s.vu) { Soli.piocher(p); return; }
      // « Aide-moi » a montré cette carte : elle va là où il le disait.
      var but = m && m.slice(0, -1).join() === qui.join() ? m[m.length - 1] : S.meilleurBut(p.s, qui);
      if (but === null) { signe(e, 'jx-non'); aide('Elle ne se place pas pour l’instant', true); return; }
      Soli.jouer(p, qui.concat([but]));
    },
    jouer: function (p, coup) {
      var but = coup[coup.length - 1], carte = window.PapoteSolitaire.cartesDe(p.s, coup)[0];
      if (!window.PapoteSolitaire.jouer(p.s, coup)) return false;
      p.commence = true; p.montre = null; p.arrivee = but;
      if (window.PapoteSolitaire.gagnee(p.s)) p.fini = true;
      Soli.redessiner(p);
      if (but === 'b' && Anime && ecran === 'solitaire') Anime.sauter(corps.querySelector('[data-base="' + carte.c + '"]'), 440);
      return true;
    },
    gestes: function (p, zone) {
      function porter(l, dx, dy) { for (var i = 0; i < l.length; i++) { arreter(l[i]); l[i].style.transform = dx === null ? '' : 'translate(' + dx + 'px,' + dy + 'px)'; } }
      function poserDevant(o, oui) { var c = o.els[0].parentNode; c.classList[oui ? 'add' : 'remove']('porte'); c.parentNode.classList[oui ? 'add' : 'remove']('porte'); }
      glisser(zone, {
        prendre: function (cible) {
          if (!Soli.libre(p)) return null;
          while (cible && cible !== zone && cible.nodeName !== 'BUTTON') cible = cible.parentNode;
          if (!cible || cible === zone) return null;
          if (cible.className.indexOf('jx-soli-vue') >= 0 && p.s.vu) return { qui: ['t'], els: [cible.querySelector('.jx-soli-dessus')] };
          if (!cible.getAttribute('data-rang')) return null;
          var col = cible.parentNode, rang = +cible.getAttribute('data-rang');
          return { qui: ['c', +col.getAttribute('data-col'), rang], els: [].slice.call(col.querySelectorAll('button')).slice(rang) };
        },
        bouger: function (o, dx, dy) { poserDevant(o, true); porter(o.els, dx, dy); },
        lacher: function (o, x, y) {
          var S = window.PapoteSolitaire, r = o.els[0].getBoundingClientRect(), but = null, mieux = 0;
          // La pile la plus recouverte par la carte lâchée, parmi celles qui l'acceptent.
          var piles = zone.querySelectorAll('[data-col], [data-base]');
          for (var i = 0; x !== null && i < piles.length; i++) {
            var q = piles[i].getBoundingClientRect(), n = piles[i].getAttribute('data-col');
            var large = Math.min(r.right, q.right) - Math.max(r.left, q.left), haut = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
            if (large <= 0 || haut <= 0 || large * haut <= mieux || !S.permis(p.s, o.qui.concat([n === null ? 'b' : +n]))) continue;
            mieux = large * haut; but = n === null ? 'b' : +n;
          }
          if (but !== null && Soli.jouer(p, o.qui.concat([but]))) return;
          // Pas là : la carte revient à sa place en glissant.
          porter(o.els, null);
          var a = o.els[0].getBoundingClientRect();
          if (Anime) for (i = 0; i < o.els.length; i++) o.els[i].vol = Anime.jouer(o.els[i], [{ transform: 'translate(' + (r.left - a.left) + 'px,' + (r.top - a.top) + 'px)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
          setTimeout(function () { poserDevant(o, false); }, 300);
        }
      });
    },
    annuler: function (p) {
      if (!Soli.libre(p) || !p.s.coups.length) return;
      var c = p.s.coups[p.s.coups.length - 1];
      p.s = window.PapoteSolitaire.revenir(p.s, 1);
      p.montre = null; p.arrivee = c[0] === 'c' ? c[1] : -1;
      Soli.redessiner(p);
    },
    aideMoi: function (p) {
      if (!Soli.libre(p)) return;
      var c = window.PapoteSolitaire.conseil(p.s);
      if (!c) return;
      if (c.quoi === 'reculer') {
        p.s = window.PapoteSolitaire.revenir(p.s, c.n);
        p.montre = null; p.arrivee = -1;
        Soli.redessiner(p);
        aide('On reprend un peu plus tôt', true);
        return;
      }
      var vieux = corps.querySelectorAll('.jx-conseil');
      for (var i = 0; i < vieux.length; i++) vieux[i].classList.remove('jx-conseil');
      if (c.quoi === 'piocher') { Soli.entourer(corps.querySelector('.jx-soli-pioche').firstChild); aide('Touchez la pioche', true); return; }
      p.montre = c.coup;
      var col = c.coup[0] === 'c' ? corps.querySelector('[data-col="' + c.coup[1] + '"] [data-rang="' + c.coup[2] + '"]') : corps.querySelector('.jx-soli-dessus');
      Soli.entourer(col.querySelector('.jx-c'));
      aide('Touchez la carte entourée', true);
    },
    entourer: function (e) { e.classList.add('jx-conseil'); if (Anime) Anime.sauter(e); },
    // Plus rien de caché : les cartes montent toutes seules, l'une après l'autre.
    suite: function (p) {
      var S = window.PapoteSolitaire;
      if (p.timer || p.fini || !S.finToute(p.s)) return;
      p.timer = setTimeout(function () {
        p.timer = null;
        if (ecran !== 'solitaire' || parties.solitaire !== p) return; // reprend quand on revient sur l'écran
        S.rangerUne(p.s);
        p.arrivee = 'b';
        if (S.gagnee(p.s)) p.fini = true;
        Soli.redessiner(p);
      }, p.s.coups.length ? 190 : 600);
    }
  };

  // ---------- Puzzle avec les photos (24/12) ----------
  // Découpe et dessin des pièces dans puzzle.js (PapotePuzzle). On choisit une photo, puis on touche une pièce et sa place,
  // ou on la glisse. Une pièce mal posée revient d'elle-même ; la photo se devine en dessous.

  var Puzzle = {
    aide: function () {
      var p = parties.puzzle;
      if (!p) return '';
      if (p.fini) return 'Bravo, la photo est finie !';
      if (p.etape === 'choix') return 'Choisissez une photo';
      if (p.sel >= 0) return 'Touchez sa place';
      return p.jeu.poses.length < 2 ? 'Touchez une pièce, puis sa place' : '';
    },
    perime: function () { return false; },
    gagne: function () { return true; },
    creer: function () {
      var avant = parties.puzzle;
      return { etape: 'choix', nb: avant ? avant.nb : 12, liste: Puzzle.photos(avant && avant.jeu ? avant.jeu.photo : ''), jeu: null, sel: -1, commence: false, fini: false };
    },
    // Six photos de la tablette au hasard (pas celle qu'on vient de finir), complétées par nos dessins.
    photos: function (sauf) {
      var toutes = (hote.photos ? hote.photos() : []).slice(0, 40), out = [];
      melanger(toutes);
      for (var i = 0; i < toutes.length && out.length < 6; i++) if (toutes[i] !== sauf) out.push(toutes[i]);
      var d = window.PapotePuzzle.dessins();
      for (i = 0; i < d.length && out.length < 6; i++) if (d[i] !== sauf) out.push('dessin:' + i);
      return out;
    },
    adresse: function (photo) { return photo.indexOf('dessin:') === 0 ? window.PapotePuzzle.dessins()[+photo.slice(7)] : photo; },
    dessiner: function (p) {
      if (p.etape === 'choix') Puzzle.choix(p); else Puzzle.plateau(p);
    },
    choix: function (p) {
      var page = el('div', 'jx-pz-choix'), premieres = p.jeu ? [p.jeu.photo] : [];
      for (var i = 0; i < p.liste.length && premieres.length < 6; i++) if (!p.jeu || p.liste[i] !== p.jeu.photo) premieres.push(p.liste[i]);
      for (i = 0; i < premieres.length; i++) {
        (function (photo, reprise, i) {
          var b = el('button', 'jx-pz-photo', reprise ? '<span>Continuer</span>' : '');
          b.setAttribute('aria-label', reprise ? 'Continuer ce puzzle' : 'Photo ' + (i + 1));
          b.style.backgroundImage = 'url("' + Puzzle.adresse(photo) + '")';
          on(b, 'click', function () {
            if (!reprise) { p.jeu = { photo: photo, nb: p.nb, format: 0, graine: 1 + alea(1e6), ordre: [], poses: [] }; p.neuf = true; }
            p.etape = 'jeu'; p.sel = -1;
            montrer('puzzle');
          });
          page.appendChild(b);
        })(premieres[i], !!p.jeu && i === 0, i);
      }
      corps.appendChild(page);
      if (Anime) Anime.arriver(page.childNodes, 50);
      // Le nombre de pièces, en bas : celui d'avant est déjà choisi.
      bas.appendChild(el('span', 'jx-espace'));
      var nbs = [6, 12, 20], groupe = el('div', 'jx-pz-nb');
      for (i = 0; i < 3; i++) {
        (function (n) {
          var b = bouton(n + (n === 20 ? ' pièces' : ''), n === p.nb ? 'plein' : '', function () {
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
    plateau: function (p) {
      var j = p.jeu, zone = el('div', 'jx-puzzle');
      corps.appendChild(zone);
      p.zone = zone; p.els = [];
      bas.appendChild(el('span', 'jx-espace'));
      if (!p.fini) {
        bas.appendChild(bouton('Autre photo', 'jx-pz-autre', function () {
          p.etape = 'choix'; p.sel = -1;
          p.liste = Puzzle.photos(j.photo);
          montrer('puzzle');
        }));
        bas.appendChild(bouton('Aide-moi', 'jx-aide-moi', function () { Puzzle.aideMoi(p); }));
      }
      var img = new Image();
      img.onload = function () {
        if (p.zone !== zone || !zone.parentNode) return;
        try { Puzzle.poserTout(p, img); } catch (e) { Puzzle.sansPhoto(p); }
      };
      // Photo effacée de la tablette depuis : on en choisit une autre.
      img.onerror = function () { if (p.zone === zone && zone.parentNode) Puzzle.sansPhoto(p); };
      img.src = Puzzle.adresse(j.photo);
    },
    sansPhoto: function (p) {
      p.liste = Puzzle.photos(p.jeu.photo);
      p.jeu = null; p.etape = 'choix'; p.fini = false; p.sel = -1;
      if (ecran === 'puzzle' && parties.puzzle === p) montrer('puzzle'); else garder();
    },
    // Où est chaque chose, en px : la photo à gauche, les pièces rangées à droite.
    mesurer: function (p, zone) {
      var P = window.PapotePuzzle, d = p.d, L = zone.clientWidth, H = zone.clientHeight, vmin = Math.min(window.innerWidth, window.innerHeight) / 100;
      var bord = 1.2 * vmin, h = (H - 2 * bord) / d.rangs, l = (H - 2 * bord) * d.format / d.cols, n = d.cols * d.rangs;
      var m = { l: l, h: h, x: bord, y: bord, marge: P.marge(l, h), large: l * d.cols, haut: h * d.rangs };
      var x0 = m.large + 2 * bord + 2 * vmin, W = L - x0, pl = l + m.marge * 1.8, ph = h + m.marge * 1.8, k = 0;
      for (var c = 1; c <= n; c++) {
        var r = Math.ceil(n / c), e = Math.min(1, W / c / pl, H / r / ph);
        if (e > k) { k = e; m.cols = c; m.rangs = r; }
      }
      m.k = k; m.x0 = x0; m.W = W; m.H = H;
      return m;
    },
    // La place de la pièce i : sur la photo, ou dans sa case à droite.
    place: function (p, i, posee) {
      var m = p.m, d = p.d;
      if (posee) return { x: m.x + (i % d.cols) * m.l, y: m.y + Math.floor(i / d.cols) * m.h, k: 1 };
      var o = p.jeu.ordre.indexOf(i), c = o % m.cols, r = Math.floor(o / m.cols);
      return { x: m.x0 + (c + 0.5) * m.W / m.cols - m.l / 2, y: (r + 0.5) * m.H / m.rangs - m.h / 2, k: m.k };
    },
    mettre: function (p, i, dx, dy) {
      var e = p.els[i], posee = p.jeu.poses.indexOf(i) >= 0, q = Puzzle.place(p, i, posee), porte = dx != null, sel = p.sel === i;
      arreter(e);
      e.className = 'jx-pz-piece' + (posee ? ' posee' : porte ? ' porte' : sel ? ' choisie' : '');
      e.style.transform = 'translate(' + (q.x + (dx || 0)).toFixed(1) + 'px,' + (q.y + (dy || 0)).toFixed(1) + 'px) scale(' + (porte ? 1 : sel ? Math.min(1, q.k * 1.12) : q.k).toFixed(3) + ')';
      return q;
    },
    poserTout: function (p, img) {
      var P = window.PapotePuzzle, j = p.jeu, zone = p.zone, i;
      if (!j.format) j.format = img.naturalWidth / img.naturalHeight;
      p.d = P.decouper(j.nb, j.format, j.graine);
      var n = p.d.cols * p.d.rangs;
      if (j.ordre.length !== n) { j.ordre = []; for (i = 0; i < n; i++) j.ordre.push(i); melanger(j.ordre); }
      var m = p.m = Puzzle.mesurer(p, zone), q = P.cadrage(img, p.d.format);
      // Le cadre, avec la photo toute pâle au fond et la forme de chaque pièce.
      var cadre = el('div', 'jx-pz-cadre'), fond = document.createElement('canvas');
      cadre.style.width = m.large + 'px'; cadre.style.height = m.haut + 'px';
      fond.width = Math.round(m.large); fond.height = Math.round(m.haut);
      fond.getContext('2d').drawImage(img, q.x, q.y, q.l, q.h, 0, 0, fond.width, fond.height);
      cadre.appendChild(fond);
      var traits = '';
      for (i = 0; i < n; i++) traits += '<path d="' + P.contour(p.d, i, (i % p.d.cols) * m.l, Math.floor(i / p.d.cols) * m.h, m.l, m.h) + '"/>';
      cadre.appendChild(el('div', 'jx-pz-traits', '<svg width="' + m.large + '" height="' + m.haut + '">' + traits + '</svg>'));
      zone.appendChild(cadre);
      p.cadre = cadre; p.fond = fond;
      for (i = 0; i < n; i++) {
        (function (i) {
          var b = el('button', 'jx-pz-piece'), c = document.createElement('canvas');
          b.setAttribute('data-piece', String(i));
          b.setAttribute('aria-label', 'Pièce ' + (j.ordre.indexOf(i) + 1));
          b.style.width = m.l + 'px'; b.style.height = m.h + 'px';
          P.peindre(c, img, p.d, i, m.l, m.h);
          c.style.margin = -m.marge + 'px';
          b.appendChild(c);
          on(b, 'click', function (e) { e.stopPropagation(); Puzzle.choisir(p, i); });
          zone.appendChild(b);
          p.els.push(b);
          Puzzle.mettre(p, i);
        })(i);
      }
      on(zone, 'click', function (e) { Puzzle.toucher(p, e.clientX, e.clientY); });
      Puzzle.gestes(p, zone);
      if (p.fini) Puzzle.finir(p, true);
      else if (p.neuf && Anime) Puzzle.melange(p);
      p.neuf = false;
      garder();
    },
    // Une photo neuve : on la voit entière un instant, puis ses pièces partent se ranger à droite.
    melange: function (p) {
      for (var i = 0; i < p.els.length; i++) {
        var a = Puzzle.place(p, i, true), b = Puzzle.place(p, i, false);
        p.els[i].vol = Anime.jouer(p.els[i], [
          { transform: 'translate(' + a.x + 'px,' + a.y + 'px)' },
          { transform: 'translate(' + b.x + 'px,' + b.y + 'px) scale(' + b.k + ')' }
        ], { duration: 650, delay: 1100 + p.jeu.ordre.indexOf(i) * 45, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' });
      }
    },
    choisir: function (p, i) {
      if (p.fini) return;
      var avant = p.sel;
      p.sel = avant === i ? -1 : i;
      if (avant >= 0) Puzzle.mettre(p, avant);
      if (p.sel >= 0) Puzzle.mettre(p, i);
      Puzzle.cible(p, -1);
      aide(Puzzle.aide());
    },
    // La case sous ce point de l'écran, -1 en dehors de la photo.
    caseA: function (p, x, y) {
      var r = p.cadre.getBoundingClientRect(), c = Math.floor((x - r.left) / p.m.l), l = Math.floor((y - r.top) / p.m.h);
      return c < 0 || l < 0 || c >= p.d.cols || l >= p.d.rangs ? -1 : l * p.d.cols + c;
    },
    toucher: function (p, x, y) {
      var c = Puzzle.caseA(p, x, y);
      if (p.fini || c < 0) return;
      if (p.jeu.poses.indexOf(c) >= 0) { if (Anime) Anime.jouer(p.els[c].firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 260 }); return; }
      if (p.sel < 0) { aide('Touchez d’abord une pièce', true); signe(p.cadre); return; }
      if (p.sel === c) Puzzle.poser(p, c); else Puzzle.pasLa(p, p.sel);
    },
    poser: function (p, i) {
      p.sel = -1; p.commence = true;
      p.jeu.poses.push(i);
      Puzzle.mettre(p, i);
      Puzzle.cible(p, -1);
      if (Anime) Anime.jouer(p.els[i].firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 300, delay: 330 });
      if (p.jeu.poses.length === p.els.length) { p.fini = true; Puzzle.finir(p, false); }
      aide(Puzzle.aide());
      marquerFin(p);
      garder();
    },
    pasLa: function (p, i) {
      aide('Essayez une autre place', true);
      Puzzle.mettre(p, i);
      signe(p.els[i].firstChild, 'jx-non');
    },
    // Photo finie : les traits s'effacent, elle vient au milieu de l'écran.
    finir: function (p, tout) {
      var autres = bas.querySelectorAll('.jx-pz-autre, .jx-aide-moi');
      for (var i = 0; i < autres.length; i++) bas.removeChild(autres[i]);
      var z = p.zone, entiere = document.createElement('canvas');
      entiere.width = p.fond.width; entiere.height = p.fond.height;
      entiere.getContext('2d').drawImage(p.fond, 0, 0);
      entiere.className = 'jx-pz-entiere';
      entiere.style.left = p.m.x + 'px'; entiere.style.top = p.m.y + 'px';
      z.appendChild(entiere);
      z.className = 'jx-puzzle finie' + (tout ? ' tout-de-suite' : '');
      z.style.transform = 'translateX(' + (z.clientWidth - p.m.large - 2 * p.m.x) / 2 + 'px)';
    },
    cible: function (p, i) {
      var c = p.zone.querySelector('.jx-pz-cible');
      if (c) c.parentNode.removeChild(c);
      if (i < 0) return;
      var m = p.m, q = Puzzle.place(p, i, true);
      c = el('div', 'jx-pz-cible', '<svg width="' + (m.l + 2 * m.marge) + '" height="' + (m.h + 2 * m.marge) + '"><path d="' + window.PapotePuzzle.contour(p.d, i, m.marge, m.marge, m.l, m.h) + '"/></svg>');
      c.style.left = (q.x - m.marge) + 'px'; c.style.top = (q.y - m.marge) + 'px';
      p.zone.insertBefore(c, p.els[0]);
      if (Anime) Anime.jouer(c, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], { duration: 900 });
    },
    aideMoi: function (p) {
      if (p.fini || !p.els.length) return;
      // Sans pièce choisie : la première qui reste.
      for (var k = 0; p.sel < 0 && k < p.jeu.ordre.length; k++) {
        if (p.jeu.poses.indexOf(p.jeu.ordre[k]) < 0) { p.sel = p.jeu.ordre[k]; Puzzle.mettre(p, p.sel); }
      }
      Puzzle.cible(p, p.sel);
      aide('Touchez la place entourée');
    },
    gestes: function (p, zone) {
      glisser(zone, {
        prendre: function (cible) {
          while (cible && cible !== zone && cible.nodeName !== 'BUTTON') cible = cible.parentNode;
          var i = cible && cible !== zone ? +cible.getAttribute('data-piece') : -1;
          return i < 0 || p.fini || p.jeu.poses.indexOf(i) >= 0 ? null : { i: i };
        },
        bouger: function (o, dx, dy) {
          if (p.sel >= 0 && p.sel !== o.i) { var s = p.sel; p.sel = -1; Puzzle.mettre(p, s); Puzzle.cible(p, -1); }
          Puzzle.mettre(p, o.i, dx, dy);
        },
        lacher: function (o, x, y, dx, dy) {
          var q = Puzzle.place(p, o.i, false), bon = Puzzle.place(p, o.i, true), m = p.m;
          var ex = Math.abs(q.x + dx - bon.x), ey = Math.abs(q.y + dy - bon.y);
          if (x !== null && ex < m.l * 0.55 && ey < m.h * 0.55) { Puzzle.poser(p, o.i); return; }
          p.sel = p.sel === o.i ? o.i : -1;
          Puzzle.mettre(p, o.i); // elle retourne à sa place à droite
          if (x !== null && Puzzle.caseA(p, x, y) >= 0) aide('Essayez une autre place', true); else aide(Puzzle.aide());
        }
      });
    }
  };

  var MOTEURS = { rami: Rami, belote: Belote, jetons: Jetons, solitaire: Soli, puzzle: Puzzle, paires: Paires, mots: Mots };

  // ---------- Ce que tablette.js appelle ----------

  function appliquer(o) {
    permis = {};
    for (var i = 0; i < JEUX.length; i++) if (o && o[JEUX[i].id]) permis[JEUX[i].id] = true;
    // Le rami suit l'interrupteur « Jeux » de l'appli (qui allume les paires et les mots ensemble).
    if (o && (o.paires || o.mots) && window.PapoteRami) permis.rami = true;
    if (o && (o.paires || o.mots) && window.PapoteBelote) permis.belote = true;
    if (o && (o.paires || o.mots) && window.PapoteJetons) permis.jetons = true;
    if (o && (o.paires || o.mots) && window.PapotePuzzle) permis.puzzle = true;
    // « solitaire » seul (vieux réglage resté en base) n'allume rien : même interrupteur que les autres.
    permis.solitaire = !!(o && (o.paires || o.mots) && window.PapoteSolitaire);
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
      else montrer(!L ? 'menu' : ecran === 'quiz' && L.quizEnCours() ? 'quiz' : 'loisirs');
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
