/*
 * « Le défi du jour » (24/12, Tanguy) : quatre exercices courts par jour, et un tableau qui se dévoile, un morceau par
 * défi terminé. Les écrans et la partie gardée ; les exercices viennent de defi-exercices.js, les dessins de
 * defi-dessins.js. Vit dans la vue des jeux, comme loisirs.js, qui l'appelle.
 * Règles : on parle à un adulte, jamais « faux » ni « perdu », pas de chrono, pas de texte gris ; un jour sans défi ne se
 * voit nulle part et un défi commencé attend, même le lendemain ; un toucher a toujours un effet visible.
 * Aucune promesse de santé, nulle part.
 * Écrit comme jeux.js (ES5, pas de grid).
 */
(function () {
  'use strict';

  var X = window.PapoteDefiExercices, D = window.PapoteDefiDessins, Anime = window.PapoteAnime || null;
  var TABLEAUX = window.PapoteDefiTableaux || [];
  var C = null;
  var PAR_JOUR = X.parJour;
  var MORCEAUX = 7, ORDRE = [5, 0, 3, 6, 2, 4, 1]; // 4 morceaux en haut, 3 en bas ; l'ordre où ils se dévoilent
  var JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var ETOILE = '<path d="M12 2.2l3 6.3 6.9.9-5 4.8 1.2 6.8L12 17.7 5.9 21l1.2-6.8-5-4.8 6.9-.9z"/>';
  var COCHE = '<svg class="lz-coche" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var RETOUR = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function etoile(pleine) { return '<svg class="lz-etoile' + (pleine ? ' pleine' : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ETOILE + '</svg>'; }

  // ---------- Ce qui est gardé dans la tablette ----------

  var CLE = 'papote.defi';
  var finis = 0;        // défis terminés depuis le début : 7 par tableau
  var niveau = 0;
  var defi = null;      // { jour, date, exos: [{id, nom, n}], res: [null | 0 | 1], ex: [exercice commencé ou null : { d, e, m: manche, juste: manches réussies }], fini }
  var etape = 'jour';   // jour, exercice, fin, niveaux, tableaux
  var rang = 0;         // exercice ouvert
  var feuille = 0;      // page de « Mes tableaux »
  var montre = 0;       // tableau ouvert en grand dans « Mes tableaux » (-1 : la liste)
  var dessineA = 0;

  function garder() {
    try { localStorage.setItem(CLE, JSON.stringify({ finis: finis, niveau: niveau, defi: defi, etape: etape, rang: rang })); } catch (e) { /* sans stockage : gardé tant que la page vit */ }
  }
  function reprendre() {
    try {
      var g = JSON.parse(localStorage.getItem(CLE) || 'null');
      if (!g) return;
      finis = g.finis > 0 ? Math.floor(g.finis) : 0;
      niveau = X.niveaux[g.niveau] ? g.niveau : 0;
      var d = g.defi;
      // Un défi d'une version où l'un des exercices n'existe plus : on repart sur celui du jour.
      if (d && d.exos && d.exos.length === PAR_JOUR && d.res && d.ex && d.exos.every(function (e) { return X.familles.indexOf(e.id) >= 0; })) {
        defi = d;
        if (g.etape === 'exercice' && !d.fini && d.ex[g.rang]) { etape = 'exercice'; rang = g.rang; }
      }
    } catch (e) { defi = null; /* rien de lisible : défi neuf */ }
  }

  // Le défi qui suit le dernier terminé, pas celui du calendrier : qui ne joue qu'un jour sur trois voit tout de même toutes les familles.
  var PREMIER = 357;
  function serie() { return defi.serie === undefined ? defi.jour : defi.serie; }
  function faits() { var n = 0; for (var i = 0; i < PAR_JOUR; i++) if (defi.res[i] !== null) n++; return n; }
  function etoiles() { var n = 0; for (var i = 0; i < PAR_JOUR; i++) if (defi.res[i] === 1) n++; return n; }
  function commence() { return !defi.fini && (faits() > 0 || defi.ex.some(function (e) { return !!e; })); }
  // Le défi d'aujourd'hui, sauf si un autre est commencé : il attend qu'on le finisse.
  function duJour() {
    var d = new Date(), j = X.jour(d);
    if (defi && (defi.jour === j || commence())) return;
    // Une date qui recule (horloge remise à l'heure) ne redonne pas un défi déjà terminé.
    if (defi && defi.fini && defi.jour > j && defi.jour - j < 3) return;
    defi = { jour: j, serie: PREMIER + finis, date: JOURS[d.getDay()] + ' ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS[d.getMonth()], exos: X.journee(PREMIER + finis), res: [null, null, null, null], ex: [null, null, null, null], fini: false };
  }
  function suivant() { for (var i = 0; i < PAR_JOUR; i++) if (defi.res[i] === null && defi.ex[i]) return i; for (i = 0; i < PAR_JOUR; i++) if (defi.res[i] === null) return i; return -1; }

  // ---------- Morceaux communs ----------

  function el(t, c, h) { return C.el(t, c, h); }
  function aller(e) { etape = e; C.montrer('defi'); }
  function surPlace() { C.montrer('defi', true); }
  function retour(vers) { return C.bouton(RETOUR + '<span>Retour</span>', 'lz-retour', vers); }
  function versJour() { aller('jour'); }
  function tropTot() { var d = Date.now() - dessineA; return d >= 0 && d < 400; }
  function arriver(e, sel, pas, depart) { if (Anime && !C.surPlace()) Anime.arriver(e.querySelectorAll(sel), pas, depart); }

  // Le tableau : n morceaux dévoilés ; neuf = celui qui vient d'être gagné (son cache s'en va).
  function tableau(k, n, neuf) {
    var t = TABLEAUX[k % TABLEAUX.length], e = el('div', 'df-tableau'), h = '';
    e.setAttribute('role', 'img');
    e.setAttribute('aria-label', n >= MORCEAUX ? t.titre : 'Tableau à découvrir, ' + n + ' sur ' + MORCEAUX);
    for (var i = 0; i < MORCEAUX; i++) {
      var place = ORDRE.indexOf(i);
      if (place < n && !(neuf && place === n - 1)) continue;
      var bas = i > 3, l = bas ? 100 / 3 : 25;
      h += '<i class="' + (place < n ? 'neuf' : '') + '" style="left:' + (bas ? i - 4 : i) * l + '%;top:' + (bas ? 50 : 0) + '%;width:' + (l + 0.2) + '%"></i>';
    }
    e.innerHTML = '<span style="background-image:url(\'' + t.f + '\')">' + h + '</span>';
    return e;
  }
  function enCours() { return Math.floor(finis / MORCEAUX); }

  // ---------- La page du jour ----------

  function jour() {
    C.titre(defi.date);
    var page = el('div', 'df-jour'), n = defi.fini ? (finis % MORCEAUX || MORCEAUX) : finis % MORCEAUX, k = defi.fini ? Math.floor((finis - 1) / MORCEAUX) : enCours();
    var cadre = tableau(k, n);
    // Rien de découvert encore : le cadre vide dit ce qu'il est (Tanguy, 31/12).
    if (!n) cadre.firstChild.appendChild(el('p', 'df-cache', '<b>Un tableau caché</b>Chaque défi fini en montre un morceau'));
    C.on(cadre, 'click', mesTableaux);
    page.appendChild(cadre);
    var liste = el('div', 'df-liste'), suite = suivant();
    for (var i = 0; i < PAR_JOUR; i++) (function (i) {
      var r = defi.res[i], c = el('button', 'lz-carte' + (i === suite ? ' lz-suite' : ''), '<span>' + defi.exos[i].nom + '</span>' + (r === 0 ? COCHE : etoile(r === 1)));
      c.setAttribute('data-exo', defi.exos[i].id);
      C.on(c, 'click', function () { if (r !== null || tropTot()) C.signe(c); else ouvrirExercice(i); });
      liste.appendChild(c);
    })(i);
    page.appendChild(liste);
    C.corps(page);
    arriver(page, '.lz-carte', 60);
    C.bas(retour(function () { C.montrer('loisirs'); }));
    if (defi.fini) C.bas(C.bouton('Mes tableaux', 'plein lz-fort', mesTableaux));
    else {
      C.bas(C.bouton('Niveau : ' + X.niveaux[niveau], 'df-niveau', function () { aller('niveaux'); }));
      C.bas(C.bouton(commence() ? 'Continuer' : 'Commencer', 'plein lz-fort', function () { ouvrirExercice(suivant()); }));
    }
  }

  function niveaux() {
    C.titre('Niveau');
    var r = el('div', 'lz-niveaux df-niveaux');
    X.niveaux.forEach(function (nom, i) {
      var b = el('button', 'lz-carte' + (i === niveau ? ' lz-suite' : ''));
      b.appendChild(el('span', 'lz-nom', nom));
      var h = ''; for (var k = 0; k <= i; k++) h += etoile(true);
      b.appendChild(el('span', 'df-force', h));
      C.on(b, 'click', function () {
        // Les exercices pas encore finis changent de niveau ; ce qui est gagné reste.
        if (i !== niveau) for (var x = 0; x < PAR_JOUR; x++) if (defi.res[x] === null) defi.ex[x] = null;
        niveau = i; aller('jour');
      });
      r.appendChild(b);
    });
    C.corps(r);
    arriver(r, '.lz-carte', 90);
    C.bas(retour(versJour));
  }

  function ouvrirExercice(i) {
    rang = i;
    if (!defi.ex[i]) defi.ex[i] = { d: X.creer(serie(), defi.exos[i].id, defi.exos[i].n, niveau, 0, enCours() % TABLEAUX.length), e: {}, m: 0, juste: 0, niv: niveau };
    aller('exercice');
  }

  // ---------- Un exercice ----------
  // d : l'exercice (ne change pas) ; e : où on en est (gardé) ; e.fait quand il est fini, e.bon = l'étoile.

  var d, e, page;
  function manches() { return X.manches(d.id); }
  function derniere() { return (defi.ex[rang].m || 0) >= manches() - 1; }
  // La manche d'après ; ce qui était retenu l'est encore (même table, mêmes commandes).
  function manche() {
    var x = defi.ex[rang], q = defi.exos[rang];
    x.m = (x.m || 0) + 1;
    x.e = q.id === 'table' || q.id === 'commande' ? { vu: true } : {};
    x.d = X.creer(serie(), q.id, q.n, x.niv === undefined ? niveau : x.niv, x.m, enCours() % TABLEAUX.length);
    aller('exercice');
  }
  function exercice() {
    var x = defi.ex[rang];
    d = x.d; e = x.e;
    C.titre(d.nom);
    // Les étoiles du jour, toujours ; pendant les manches, où on en est.
    var tete = el('div', 'df-tete');
    if (manches() > 1 && !(e.fait && derniere())) tete.appendChild(el('span', 'df-combien', ((x.m || 0) + 1) + ' sur ' + manches()));
    var h = '', n = etoiles();
    for (var i = 0; i < PAR_JOUR; i++) h += etoile(i < n);
    var r = el('div', 'lz-etoiles', h);
    r.setAttribute('aria-label', n + (n > 1 ? ' étoiles' : ' étoile'));
    tete.appendChild(r); C.enHaut(tete);
    page = el('div', 'df-ex dp-' + d.id);
    C.bas(retour(versJour));
    if (!e.fait) C.bas(C.bouton('Passer', 'df-passer', function () { if (tropTot()) C.signe(this); else passer(); }));
    ECRANS[d.id]();
    C.corps(page);
    if (e.fait) C.bas(C.bouton(!derniere() ? 'Suivant' : faits() < PAR_JOUR ? 'Exercice suivant' : 'Voir le résultat', 'plein lz-fort df-suivant', function () { if (tropTot()) { C.signe(this); return; } if (derniere()) apres(); else manche(); }));
    if (!C.surPlace()) { arriver(page, 'h2', 0); arriver(page, '.df-arrive, .lz-reponse', 60, 120); }
  }
  // Un exercice qui ne plaît pas : un autre prend sa place, rien n'est compté (Tanguy, 29/12). Tout a été passé : on refait le tour.
  function passer() {
    var p = defi.passes = (defi.passes || []).concat(defi.exos[rang].id), autre = X.remplacer(serie(), defi.exos, p);
    if (!autre) { defi.passes = [defi.exos[rang].id]; autre = X.remplacer(serie(), defi.exos, defi.passes); }
    defi.exos[rang] = autre; defi.ex[rang] = null;
    ouvrirExercice(rang);
  }
  function aide(texte, fn) { if (!e.fait) C.bas(C.bouton(texte, 'lz-aide', function () { if (tropTot()) C.signe(this); else fn(this); })); }

  // « Enlever » : ce qui a été posé en dernier s'en va (Tanguy, 31/12). Toucher ce qui est posé le reprend aussi, mais rien
  // ne le disait. Toujours là, pour que les autres boutons ne bougent pas ; pâle tant que rien n'est posé.
  function oter(redessine) {
    if (e.fait) return;
    C.bas(C.bouton('Enlever', 'df-oter' + (e.pose.length ? '' : ' vide'), function () {
      if (tropTot() || !e.pose.length || e.fait) { C.signe(this); return; }
      e.pose.pop(); redessine();
    }));
  }

  function apres() {
    if (faits() < PAR_JOUR) { ouvrirExercice(suivant()); return; }
    if (!defi.fini) { defi.fini = true; finis++; defi.neuf = true; }
    aller('fin');
  }

  var GENTILS = ['Exact !', 'Bien vu !', 'Juste !', 'C’est ça !', 'Bravo !', 'Tout à fait !', 'Bien joué !', 'Parfait !', 'Trouvé !', 'Excellent !'];
  function finir(bon, depuis) {
    if (e.fait) return;
    var x = defi.ex[rang];
    e.fait = true; e.bon = bon;
    x.juste = (x.juste || 0) + (bon ? 1 : 0);
    // L'étoile se gagne même avec une réponse à côté sur trois.
    var gagne = derniere() && x.juste * 2 > manches();
    if (derniere()) defi.res[rang] = gagne ? 1 : 0;
    surPlace();
    if (!Anime) return;
    var de = depuis && document.querySelector(depuis) || page;
    if (depuis && bon) Anime.sauter(de);
    if (!gagne) return;
    Anime.voler(etoile(true), de, document.querySelector('.lz-etoiles .lz-etoile:nth-child(' + etoiles() + ')'), C.vue());
  }
  // La question ; une fois trouvé, un mot gentil prend sa place.
  function question(texte) { return el('h2', '', e.fait && e.bon ? GENTILS[(serie() * 7 + rang * 3 + (defi.ex[rang].m || 0)) % GENTILS.length] : texte.replace(/ ([?!:»])/g, '\u00a0$1')); }

  // Les réponses à toucher.
  function reponses(cls) {
    var b = el('div', (cls || 'df-rep') + ' n' + d.choix.length);
    d.choix.forEach(function (t, i) {
      var parti = (e.retire || []).indexOf(i) >= 0;
      var r = el('button', 'lz-reponse' + (t.length > 17 ? ' tres-long' : t.length > 10 ? ' long' : '') + (parti ? ' retiree' : '') + (e.fait && i === d.bonne ? ' bonne' : e.fait && i === e.choisi ? ' touchee' : ''), (e.fait && i === d.bonne ? COCHE : '') + '<span>' + t + '</span>');
      C.on(r, 'click', function () { choisir(i, r); });
      b.appendChild(r);
    });
    return b;
  }
  function choisir(i, r) {
    if (e.fait || tropTot()) { C.signe(r); return; }
    e.choisi = i;
    finir(i === d.bonne, '.bonne');
  }
  // « Aide-moi » : une mauvaise réponse s'en va, il en reste toujours deux. L'étoile compte quand même.
  function enlever(b) {
    var l = [];
    e.retire = e.retire || [];
    for (var i = 0; i < d.choix.length; i++) if (i !== d.bonne && e.retire.indexOf(i) < 0) l.push(i);
    if (l.length < 2) { C.signe(b); return; }
    e.retire.push(l[Math.floor(Math.random() * l.length)]);
    surPlace();
  }
  function aChoix(scene, texte) {
    page.appendChild(scene);
    var dr = el('div', 'df-droite');
    var q = question(texte || d.question);
    if (d.choix.length > 3 || d.question && d.question.length > 34) q.className += ' dense';
    dr.appendChild(q);
    dr.appendChild(reponses());
    page.appendChild(dr);
  }

  // Mémoire : on regarde autant qu'on veut, puis la question ; « Revoir » y ramène quand on veut.
  function regarder(texte) {
    page.className += ' colonne';
    page.insertBefore(el('h2', '', texte), page.firstChild);
    C.bas(C.bouton('C’est retenu', 'plein lz-fort', function () { if (tropTot()) { C.signe(this); return; } e.vu = true; C.montrer('defi'); }));
  }
  function revoir() { aide('Revoir', function () { e.vu = false; C.montrer('defi'); }); }

  // ---------- Remettre dans l'ordre (lettres, mots, personnes) ----------
  // l : ce qu'on touche ; cible : l'ordre attendu ; e.pose : les rangs de l posés, dans l'ordre.
  function suite(l, cible, cls, vide, fini) {
    e.pose = e.pose || [];
    var haut = el('div', 'df-pose ' + cls), bas = el('div', 'df-tas ' + cls), n = cible.length, i;
    for (i = 0; i < n; i++) (function (i) {
      var k = e.pose[i], plein = k !== undefined, c = el(plein ? 'button' : 'span', 'df-case' + (plein ? ' plein' : '') + (e.fait ? ' bon' : ''), plein ? (e.fait && fini ? fini(i) : '') + l[k] : vide ? vide(i) : '');
      if (plein) C.on(c, 'click', function () { if (e.fait) { C.signe(c); return; } e.pose.splice(i, 1); surPlace(); });
      haut.appendChild(c);
    })(i);
    if (!e.fait) l.forEach(function (t, k) {
      var pris = e.pose.indexOf(k) >= 0, b = el('button', 'df-tuile df-arrive' + (pris ? ' pris' : ''), t);
      if (pris) b.setAttribute('disabled', '');
      C.on(b, 'click', function () { poser(l, cible, k); });
      bas.appendChild(b);
    });
    oter(surPlace);
    aide('Aide-moi', function () {
      // Garde le début juste, ajoute la suite.
      var b = bonDebut(l, cible);
      e.pose = e.pose.slice(0, b);
      for (var k = 0; k < l.length; k++) if (l[k] === cible[b] && e.pose.indexOf(k) < 0) { poser(l, cible, k); return; }
    });
    return [haut, bas];
  }
  function bonDebut(l, cible) { var b = 0; while (b < e.pose.length && l[e.pose[b]] === cible[b]) b++; return b; }
  function poser(l, cible, k) {
    if (e.fait || e.pose.length >= cible.length) return;
    e.pose.push(k);
    if (e.pose.length < cible.length) { surPlace(); saute('.df-case.plein', e.pose.length - 1); return; }
    var b = bonDebut(l, cible);
    if (b === cible.length) { finir(true, '.df-pose'); return; }
    // Tout est posé mais pas dans le bon ordre : ça bouge, puis ce qui suit le bon début redescend.
    surPlace();
    var h = document.querySelector('.df-pose'), moi = e;
    C.signe(h, 'jx-non');
    setTimeout(function () { if (moi.pose.length === cible.length && !moi.fait) { moi.pose = moi.pose.slice(0, b); if (e === moi && etape === 'exercice' && document.querySelector('.df-pose')) surPlace(); } }, 900);
  }
  function saute(sel, i) { if (Anime) Anime.sauter(document.querySelectorAll('.df-ex ' + sel)[i]); }

  // ---------- Chaque famille ----------

  function carte(c) { return D.carte(c); }
  function indices() { return '<ul class="df-indices n' + d.indices.length + '">' + d.indices.map(function (t) { return '<li class="df-arrive">' + t + '</li>'; }).join('') + '</ul>'; }

  var ECRANS = {
    // Entre deux questions, seule la réponse se découvre ; toute la table à la fin.
    table: function () {
      var s = el('div', 'df-salle c' + d.cote), h = '<div class="df-nappe"></div>';
      d.places.forEach(function (g, i) {
        var x = i % d.cote, bas = i >= d.cote, vu = !e.vu || e.fait && (derniere() || i === d.place) || d.voit.indexOf(i) >= 0, l = 100 / d.cote;
        h += '<span class="df-convive' + (vu ? '' : ' vide') + (e.fait && i === d.place ? ' bon' : '') + (bas ? ' bas' : '') + '" style="left:' + (x * l + l * 0.05) + '%;width:' + l * 0.9 + '%">' + (vu ? g : '') + '</span>' +
          '<i class="df-assiette' + (bas ? ' bas' : '') + '" style="left:' + (x * l + l / 2) + '%"></i>';
      });
      s.innerHTML = h;
      if (!e.vu) { page.appendChild(s); regarder('Retenez qui est assis où'); return; }
      aChoix(s); revoir();
    },
    commande: function () {
      if (!e.vu) {
        var r = el('div', 'df-commandes n' + d.gens.length);
        d.gens.forEach(function (g, i) { r.appendChild(el('div', 'lz-carte df-arrive', '<b>' + g + '</b><span>' + d.plats[i] + '</span>')); });
        page.appendChild(r); regarder('Retenez qui a commandé quoi'); return;
      }
      page.className += ' colonne';
      page.appendChild(question(d.question));
      page.appendChild(reponses('lz-reponses'));
      revoir();
    },
    main: function () {
      page.className += ' colonne';
      if (e.vu) page.appendChild(question(d.question));
      var r = el('div', 'df-main n' + d.avant.length);
      (e.vu ? d.apres : d.avant).forEach(function (c, i) {
        var b = el('button', 'df-prise df-arrive' + (e.fait && i === d.bonne ? ' bonne' : e.fait && i === e.choisi ? ' touchee' : ''), carte(c) + (e.fait && i === d.bonne ? '<span class="df-avant">' + carte(d.avant[i]) + '</span>' : ''));
        C.on(b, 'click', function () { if (!e.vu) C.signe(b); else choisir(i, b); });
        r.appendChild(b);
      });
      page.appendChild(r);
      if (e.vu) revoir(); else regarder('Retenez ces cartes');
    },

    addition: function () {
      var t = el('div', 'df-ticket'), h = '<b>Café de la Place</b>';
      d.lignes.forEach(function (l) { h += '<p class="df-arrive"><span>' + l.nom + '</span><span>' + l.prix + '</span></p>'; });
      if (e.fait) h += '<p class="total"><span>Total</span><span>' + X.euros(d.total) + '</span></p>';
      else if (d.billet) h += '<p class="df-donne"><span>Vous donnez</span><span class="df-billet v' + d.billet / 100 + '">' + d.billet / 100 + ' €</span></p>';
      t.innerHTML = h;
      aChoix(t); aide('Aide-moi', enlever);
    },
    appoint: function () {
      e.pose = e.pose || [];
      page.className += ' colonne';
      var somme = 0; e.pose.forEach(function (k) { somme += d.pieces[k]; });
      function piece(k) { var v = d.pieces[k]; return '<span class="' + (v >= 500 ? 'df-billet' : 'df-piece') + ' v' + v / (v >= 500 ? 100 : 1) + '">' + (v >= 100 ? v / 100 + ' €' : v + ' c') + '</span>'; }
      function rangee(cls, liste) {
        var r = el('div', cls + (d.pieces.length > 11 || d.pieces.filter(function (v) { return v >= 500; }).length > 3 || cls === 'df-plateau' && liste.length > 7 ? ' serre' : ''));
        liste.forEach(function (k, rg) {
          // Deux rangées égales : jamais une pièce seule sur la deuxième.
          if (cls === 'df-bourse' && rg === Math.ceil(liste.length / 2)) r.appendChild(el('span', 'df-rupture'));
          var b = el('button', 'df-sou df-arrive' + (cls === 'df-bourse' && e.pose.indexOf(k) >= 0 ? ' pris' : ''), piece(k));
          C.on(b, 'click', function () {
            if (e.fait) { C.signe(b); return; }
            var i = e.pose.indexOf(k);
            if (i >= 0) e.pose.splice(i, 1); else e.pose.push(k);
            compter();
          });
          r.appendChild(b);
        });
        return r;
      }
      function compter() {
        var s = 0; e.pose.forEach(function (k) { s += d.pieces[k]; });
        if (s === d.prix) finir(true, '.df-comptoir'); else surPlace();
      }
      var c = el('div', 'df-comptoir' + (e.fait ? ' bon' : ''));
      c.appendChild(el('div', 'df-prix', '<span>' + d.quoi + '</span><b>' + X.euros(d.prix) + '</b>'));
      c.appendChild(rangee('df-plateau', e.pose));
      if (d.compte || e.fait) c.appendChild(el('div', 'df-somme', '<i>Posé</i>' + (e.fait ? COCHE : '') + X.euros(somme)));
      page.appendChild(c);
      page.appendChild(rangee('df-bourse', d.pieces.map(function (v, i) { return i; })));
      oter(compter);
      aide('Aide-moi', function () {
        // Retire une pièce de trop, sinon en pose une bonne.
        for (var i = e.pose.length - 1; i >= 0; i--) if (d.solution.indexOf(e.pose[i]) < 0) { e.pose.splice(i, 1); compter(); return; }
        for (i = 0; i < d.solution.length; i++) if (e.pose.indexOf(d.solution[i]) < 0) { e.pose.push(d.solution[i]); compter(); return; }
      });
    },
    affaire: function () {
      page.className += ' colonne';
      page.appendChild(question(d.question));
      var r = el('div', 'df-lots n' + d.lots.length);
      d.lots.forEach(function (l, i) {
        var b = el('button', 'df-lot df-arrive' + (e.fait && i === d.bonne ? ' bonne' : e.fait && i === e.choisi ? ' touchee' : '') + ((e.retire || []).indexOf(i) >= 0 ? ' retiree' : ''), '<span>' + l.poids + '</span><b>' + l.prix + '</b>' + (e.fait ? '<em>' + l.kilo + '</em>' : ''));
        C.on(b, 'click', function () { choisir(i, b); });
        r.appendChild(b);
      });
      page.appendChild(r);
      d.choix = d.lots; aide('Aide-moi', enlever);
    },
    horaire: function () {
      var s = el('div', 'df-horaire');
      d.lignes.forEach(function (l) { s.appendChild(el('div', 'lz-carte df-arrive', '<span>' + l[0] + '</span><b>' + l[1] + '</b>')); });
      aChoix(s); aide('Aide-moi', enlever);
    },

    lettres: function () {
      page.className += ' colonne';
      page.appendChild(el('span', 'lz-theme', e.fait ? d.reponse : d.theme));
      suite(d.tirage, d.mot.split(''), 'lettres n' + d.mot.length).forEach(function (x) { page.appendChild(x); });
    },
    commun: function () {
      page.className += ' colonne';
      page.appendChild(question(d.question));
      var r = el('div', 'df-expressions');
      d.expressions.forEach(function (t) { r.appendChild(el('div', 'lz-carte df-arrive', '<span>' + t.replace('…', e.fait ? '<b>' + d.reponse + '</b>' : '<i></i>') + '</span>')); });
      page.appendChild(r);
      if (d.choix) { page.appendChild(reponses('lz-reponses')); aide('Aide-moi', enlever); return; }
      suite(d.tirage, d.mot.split(''), 'lettres petites n' + Math.max(d.tirage.length, 8)).forEach(function (x) { page.appendChild(x); });
    },
    phrase: function () {
      page.className += ' colonne';
      if (e.fait) { page.appendChild(question('')); page.appendChild(el('p', 'df-proverbe', '« ' + d.phrase.join(' ') + ' »')); return; }
      page.appendChild(el('h2', d.tirage.length > 12 ? 'petit' : '', 'Remettez les mots dans l’ordre'));
      suite(d.tirage, d.phrase, 'mots n' + d.tirage.length).forEach(function (x) { page.appendChild(x); });
    },

    // La grille se touche pour choisir un mot ; ses lettres se posent dans les cases encore vides.
    croises: function () {
      e.trouve = e.trouve || []; e.pose = e.pose || [];
      if (e.ici === undefined) e.ici = 0;
      var cases = {}, su = {}, m = d.mots[e.ici], cote = Math.min(66 / d.haut, 70 / d.large, 11.5);
      function cle(p, c) { return (p.x + (p.bas ? 0 : c)) + ',' + (p.y + (p.bas ? c : 0)); }
      d.mots.forEach(function (p, i) { for (var c = 0; c < p.mot.length; c++) { var k = cle(p, c); (cases[k] = cases[k] || []).push(i); if (e.trouve.indexOf(i) >= 0) su[k] = p.mot.charAt(c); } });
      var vides = []; for (var c = 0; c < m.mot.length; c++) if (!su[cle(m, c)]) vides.push(c);
      var pose = {}; e.pose.forEach(function (k, i) { pose[cle(m, vides[i])] = m.lettres[k]; });
      var actif = {}; for (c = 0; c < m.mot.length; c++) actif[cle(m, c)] = 1;
      var g = el('div', 'df-croises');
      g.style.width = cote * d.large + 'vmin'; g.style.height = cote * d.haut + 'vmin'; g.style.fontSize = cote * 0.68 + 'vmin';
      Object.keys(cases).forEach(function (k) {
        var q = k.split(','), b = el('button', 'df-croix' + (su[k] ? ' su' : '') + (!e.fait && actif[k] ? ' ici' : ''), su[k] || (!e.fait && pose[k]) || '');
        b.style.left = q[0] * cote + 'vmin'; b.style.top = q[1] * cote + 'vmin'; b.style.width = b.style.height = cote + 'vmin';
        C.on(b, 'click', function () {
          var l = cases[k].filter(function (i) { return e.trouve.indexOf(i) < 0; });
          if (e.fait || !l.length) { C.signe(b); return; }
          // Sur une lettre posée : elle redescend. Sinon : le mot de cette case, ou celui qui la croise.
          if (pose[k] && actif[k]) { e.pose = e.pose.slice(0, vides.map(function (c) { return cle(m, c); }).indexOf(k)); surPlace(); return; }
          if (l.length === 1 && l[0] === e.ici) { C.signe(b); return; }
          e.ici = l[(l.indexOf(e.ici) + 1) % l.length]; e.pose = []; surPlace();
        });
        g.appendChild(b);
      });
      var s = el('div', 'df-cadre-croises'); s.appendChild(g); page.appendChild(s);
      var dr = el('div', 'df-droite');
      if (e.fait) {
        dr.appendChild(question(''));
        dr.appendChild(el('p', 'df-definition', d.mots.length + ' mots trouvés'));
        page.appendChild(dr); return;
      }
      dr.appendChild(el('p', 'df-definition', m.def.replace(/ (\([^)]*\))$/, '<small>$1</small>')));
      var t = el('div', 'df-tas lettres croix' + (m.lettres.length > 10 ? ' serre' : ''));
      m.tirage.forEach(function (k) {
        if (k < m.mot.length && vides.indexOf(k) < 0) return;
        var pris = e.pose.indexOf(k) >= 0, b = el('button', 'df-tuile' + (pris ? ' pris' : ''), m.lettres[k]);
        if (pris) b.setAttribute('disabled', '');
        C.on(b, 'click', function () { mettre(k); });
        t.appendChild(b);
      });
      dr.appendChild(t); page.appendChild(dr);
      function juste() { var n = 0; while (n < e.pose.length && m.lettres[e.pose[n]] === m.mot.charAt(vides[n])) n++; return n; }
      function mettre(k) {
        if (e.fait || e.pose.length >= vides.length) return;
        e.pose.push(k);
        if (e.pose.length < vides.length) { surPlace(); return; }
        if (juste() < vides.length) {
          surPlace(); C.signe(document.querySelector('.df-croises'), 'jx-non');
          var moi = e, bon = juste(), mot = e.ici;
          setTimeout(function () { if (moi.fait || moi.ici !== mot || moi.pose.length !== vides.length) return; moi.pose = moi.pose.slice(0, bon); if (e === moi && etape === 'exercice' && document.querySelector('.df-croises')) surPlace(); }, 900);
          return;
        }
        trouver();
      }
      function trouver() {
        e.trouve.push(e.ici); e.pose = [];
        // Un mot dont toutes les lettres sont venues par les croisements est trouvé aussi.
        var sus = {}; e.trouve.forEach(function (i) { for (var c = 0; c < d.mots[i].mot.length; c++) sus[cle(d.mots[i], c)] = 1; });
        d.mots.forEach(function (p, i) { if (e.trouve.indexOf(i) >= 0) return; for (var c = 0; c < p.mot.length; c++) if (!sus[cle(p, c)]) return; e.trouve.push(i); });
        if (e.trouve.length === d.mots.length) { finir(true, '.df-croises'); return; }
        for (var i = 1; i < d.mots.length; i++) { var n = (e.ici + i) % d.mots.length; if (e.trouve.indexOf(n) < 0) { e.ici = n; break; } }
        surPlace();
      }
      oter(surPlace);
      aide('Aide-moi', function () {
        e.pose = e.pose.slice(0, juste());
        for (var k = 0; k < m.lettres.length; k++) if (m.lettres[k] === m.mot.charAt(vides[e.pose.length]) && e.pose.indexOf(k) < 0 && (k >= m.mot.length || vides.indexOf(k) >= 0)) { mettre(k); return; }
      });
    },

    dates: function () {
      var r = el('div', 'df-ordre large' + (e.fait ? ' fini' : '') + ' n' + d.ordre.length);
      suite(d.tirage, d.ordre, 'gens', function (i) { return i === 0 ? 'Le plus ancien' : i === d.ordre.length - 1 ? 'Le plus récent' : ''; }, function (i) { return '<b>' + d.ans[i] + '</b>'; }).forEach(function (x) { r.appendChild(x); });
      page.appendChild(r);
    },
    duos: function () {
      var r = el('div', 'df-ordre large trois' + (e.fait ? ' fini' : '') + ' n' + d.ordre.length), g = el('div', 'df-gauche'), ici = (e.pose || []).length;
      d.gauche.forEach(function (t, i) { g.appendChild(el('span', !e.fait && i === ici ? 'ici' : '', t)); });
      r.appendChild(g);
      suite(d.tirage, d.ordre, 'gens').forEach(function (x) { r.appendChild(x); });
      page.appendChild(r);
    },
    intrus: function () {
      page.className += ' colonne';
      page.appendChild(question(d.question));
      page.appendChild(reponses('lz-reponses'));
      if (e.fait) page.appendChild(el('p', 'df-raison', 'Les autres : <b>' + d.raison.charAt(0).toLowerCase() + d.raison.slice(1) + '</b>'));
      else aide('Aide-moi', enlever);
    },

    voisins: function () {
      var s = el('div', 'df-enquete'), h = '<div class="df-rue">';
      d.maisons.forEach(function (m, i) { h += '<span>' + D.maison(m, i) + (e.fait ? '<b>' + d.gens[d.place.indexOf(i)] + '</b>' : '') + '</span>'; });
      s.innerHTML = h + '</div>' + indices();
      aChoix(s); aide('Aide-moi', enlever);
    },
    file: function () {
      page.appendChild(el('div', 'df-enquete', indices()));
      var r = el('div', 'df-ordre n' + d.gens.length);
      suite(d.gens, d.ordre, 'gens', function (i) { return String(i + 1); }).forEach(function (x) { r.appendChild(x); });
      page.appendChild(r);
    },
    sudoku: function () {
      if (!e.g) { e.g = d.depart.slice(); e.k = e.g.indexOf(0); }
      var g = el('div', 'df-grille'), v = e.g[e.k];
      e.g.forEach(function (n, k) {
        var fixe = d.depart[k] > 0, voit = !e.fait && (Math.floor(k / 6) === Math.floor(e.k / 6) || k % 6 === e.k % 6);
        var c = el('button', 'df-chiffre' + (fixe ? ' fixe' : '') + (k === e.k && !e.fait ? ' ici' : voit ? ' voit' : '') + (v && n === v && k !== e.k && !e.fait ? ' pareil' : '') + (k % 6 === 3 ? ' g' : '') + (Math.floor(k / 6) % 2 === 0 && k > 5 ? ' h' : ''), n ? String(n) : '');
        C.on(c, 'click', function () { if (fixe || e.fait) { C.signe(c); return; } e.k = k; surPlace(); });
        g.appendChild(c);
      });
      page.appendChild(g);
      var dr = el('div', 'df-droite');
      dr.appendChild(e.fait ? question('') : el('p', 'df-regle', 'Les chiffres de 1 à 6, <b>une seule fois</b> par ligne, par colonne et par bloc.'));
      if (!e.fait) {
        var t = el('div', 'df-touches');
        [1, 2, 3, 4, 5, 6].forEach(function (n) {
          var b = el('button', 'lz-reponse' + (v === n ? ' mise' : ''), String(n));
          C.on(b, 'click', function () { ecrire(e.k, v === n ? 0 : n); });
          t.appendChild(b);
        });
        dr.appendChild(t);
      }
      page.appendChild(dr);
      function ecrire(k, n) {
        e.g[k] = n;
        if (e.g.indexOf(0) >= 0) { surPlace(); saute('.df-chiffre', k); return; }
        if (e.g.every(function (x, i) { return x === d.solution[i]; })) { finir(true, '.df-grille'); return; }
        // Grille pleine mais pas juste : les cases à reprendre se vident.
        surPlace(); C.signe(document.querySelector('.df-grille'), 'jx-non');
        var moi = e;
        setTimeout(function () { if (moi.fait) return; moi.g = moi.g.map(function (x, i) { return x === d.solution[i] ? x : 0; }); if (moi.g[moi.k]) moi.k = Math.max(0, moi.g.indexOf(0)); if (e === moi && etape === 'exercice' && document.querySelector('.df-grille')) surPlace(); }, 900);
      }
      aide('Aide-moi', function () {
        // La case choisie si elle est à remplir, sinon la prochaine.
        var k = e.k;
        if (e.g[k] === d.solution[k]) for (k = 0; k < 36 && e.g[k] === d.solution[k]; k++);
        e.k = k; ecrire(k, d.solution[k]);
      });
    },

    differences: function () {
      e.vues = e.vues || [];
      var z = D.zones[d.scene];
      // Tout le rond se voit, même au bord du dessin.
      function dedans(c, r, max) { return Math.max(r + 8, Math.min(max - r - 8, c)); }
      [d.a, d.b].forEach(function (v) {
        var ronds = e.vues.map(function (k) { return '<circle cx="' + dedans(z[k][0], z[k][2], 620) + '" cy="' + dedans(z[k][1], z[k][2], 545) + '" r="' + z[k][2] + '" fill="none" stroke="#15803d" stroke-width="8"/>'; }).join('');
        var b = el('button', 'df-scene', D.scene(d.scene, v) + '<svg class="df-ronds" viewBox="0 0 620 545" preserveAspectRatio="none" aria-hidden="true">' + ronds + '</svg>');
        C.on(b, 'click', function (ev) {
          if (e.fait) { C.signe(b); return; }
          var r = b.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 620, y = (ev.clientY - r.top) / r.height * 545, mieux = null, pres = 1.25;
          d.differences.forEach(function (k) { var q = Math.sqrt(Math.pow(x - z[k][0], 2) + Math.pow(y - z[k][1], 2)) / z[k][2]; if (e.vues.indexOf(k) < 0 && q < pres) { pres = q; mieux = k; } });
          if (mieux) voir(mieux); else C.signe(b, 'jx-non');
        });
        page.appendChild(b);
      });
      function voir(k) { e.vues.push(k); if (e.vues.length === d.differences.length) finir(true, '.df-scene:last-child'); else surPlace(); }
      aide('Aide-moi', function () { voir(d.differences.filter(function (k) { return e.vues.indexOf(k) < 0; })[0]); });
    },
    detail: function () {
      page.className += ' colonne';
      page.appendChild(question(d.question));
      var s = el('div', 'df-loupe'), t = TABLEAUX[d.k], z = d.zoom, zy = z / t.r;
      function pos(c, part) { return Math.max(0, Math.min(100, (c - part / 2) / (1 - part) * 100)) + '%'; }
      var v = el('div', 'df-detail');
      v.innerHTML = '<span style="background-image:url(\'' + t.f + '\');background-size:' + 100 / z + '% auto;background-position:' + pos(d.x, z) + ' ' + pos(d.y, zy) + '"></span>';
      s.appendChild(v);
      var l = el('div', 'df-vignettes');
      d.choix.forEach(function (k, i) {
        var b = el('button', 'df-vignette df-arrive' + (e.fait && i === d.bonne ? ' bonne' : e.fait && i === e.choisi ? ' touchee' : '') + ((e.retire || []).indexOf(i) >= 0 ? ' parti' : ''));
        b.style.backgroundImage = 'url(\'' + TABLEAUX[k].f + '\')';
        b.setAttribute('aria-label', TABLEAUX[k].titre);
        C.on(b, 'click', function () { if ((e.retire || []).indexOf(i) >= 0) C.signe(b); else choisir(i, b); });
        l.appendChild(b);
      });
      s.appendChild(l); page.appendChild(s);
      page.appendChild(el('p', 'df-raison', e.fait ? '<b>' + t.titre + '</b>, ' + t.peintre : ''));
      aide('Aide-moi', enlever);
    },
    carreaux: function () {
      page.className += ' colonne';
      page.appendChild(question('Lesquels sont pareils ?'));
      var s = el('div', 'df-carreaux n' + d.carreaux.length);
      d.carreaux.forEach(function (c, i) {
        var parti = (e.retire || []).indexOf(i) >= 0, b = el('button', 'df-carreau df-arrive' + (e.ici === i ? ' ici' : '') + (e.fait && d.jumeaux.indexOf(i) >= 0 ? ' bon' : '') + (parti ? ' parti' : ''), D.carreau(c, d.teinte));
        C.on(b, 'click', function () {
          if (e.fait || parti) { C.signe(b); return; }
          if (e.ici === undefined || e.ici === null) { e.ici = i; surPlace(); return; }
          if (e.ici === i) { e.ici = null; surPlace(); return; }
          var a = e.ici; e.ici = null;
          if (d.jumeaux.indexOf(a) >= 0 && d.jumeaux.indexOf(i) >= 0) { finir(true, '.df-carreau.bon'); return; }
          surPlace();
          var l = document.querySelectorAll('.df-carreau'); C.signe(l[a], 'jx-non'); C.signe(l[i], 'jx-non');
        });
        s.appendChild(b);
      });
      page.appendChild(s);
      aide('Aide-moi', function (b) {
        // Trois carreaux seuls s'effacent, tant qu'il en reste assez.
        var l = [], r = e.retire = e.retire || [];
        d.carreaux.forEach(function (c, i) { if (d.jumeaux.indexOf(i) < 0 && r.indexOf(i) < 0) l.push(i); });
        if (l.length < 3) { C.signe(b); return; }
        for (var k = 0; k < Math.min(3, l.length - 1); k++) r.push(l.splice(Math.floor(Math.random() * l.length), 1)[0]);
        if (r.indexOf(e.ici) >= 0) e.ici = null;
        surPlace();
      });
    }
  };

  // ---------- La fin ----------

  var COMPLET = ['Superbe !', 'Formidable !', 'Magnifique !', 'Épatant !'], REUSSI = ['Joli défi !', 'Défi réussi !', 'Belle partie !'];
  function fin() {
    var n = etoiles(), k = Math.floor((finis - 1) / MORCEAUX), m = finis % MORCEAUX || MORCEAUX, t = TABLEAUX[k % TABLEAUX.length], neuf = !!defi.neuf;
    C.titre(defi.date);
    var p = el('div', 'df-jour'), h = '';
    p.appendChild(tableau(k, m, neuf));
    // Refait le 29/12 (Tanguy : « moche », « je comprends rien ») : les étoiles gagnées, ce que le défi a dévoilé, quand
    // le tableau sera entier, et le prochain défi. Une idée par ligne.
    for (var i = 0; i < n; i++) h += etoile(true);
    var reste = MORCEAUX - m;
    var c = el('div', 'df-fin', '<span class="lz-confettis"></span><span class="g">' + (n === PAR_JOUR ? COMPLET[finis % COMPLET.length] : n ? REUSSI[finis % REUSSI.length] : 'Défi terminé !') + '</span>' + (h ? '<span class="e">' + h + '</span>' : '') +
      '<span class="p">' + (!reste ? 'Tableau entier\u00a0!<b>' + t.titre + '</b>' + t.peintre : '<b>Un morceau de plus</b>' + (reste > 1 ? 'Encore ' + reste + ' défis' : 'Encore un défi') + ' pour voir le tableau entier') + '</span>' +
      '<span class="d">' + (defi.jour < X.jour(new Date()) ? 'Un autre défi vous attend' : 'À demain\u00a0!') + '</span>');
    p.appendChild(c);
    C.corps(p);
    var cache = p.querySelector('i.neuf');
    if (cache) {
      if (Anime) Anime.jouer(cache, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 2200, easing: 'ease-in-out' });
      cache.style.opacity = 0;
    }
    if (Anime && neuf) {
      Anime.confettis(c.querySelector('.lz-confettis'), n === PAR_JOUR || !reste ? 30 : 12); // ils tombent et s'en vont
      Anime.arriver(c.querySelectorAll('.lz-etoile'), 110, 300);
    }
    defi.neuf = false;
    C.bas(retour(versJour));
    C.bas(C.bouton('Mes tableaux', 'plein lz-fort', mesTableaux));
  }

  // Les tableaux finis, et celui en cours : trois par page, jamais de défilement au doigt. Un toucher l'ouvre en grand.
  var PAR_PAGE = 3;
  function tableaux() {
    var n = Math.floor(finis / MORCEAUX), reste = finis % MORCEAUX, l = [];
    if (reste || !n) l.push(n);
    for (var i = n - 1; i >= 0; i--) l.push(i);
    if (montre >= 0) {
      var t = TABLEAUX[montre % TABLEAUX.length], q = montre < n ? MORCEAUX : reste, place = Math.max(0, l.indexOf(montre));
      C.titre(q === MORCEAUX ? t.titre : 'À découvrir');
      var g = el('div', 'df-grand'); g.appendChild(tableau(montre, q));
      g.appendChild(el('span', 'df-peintre', q === MORCEAUX ? '<b>' + t.peintre + '</b>' + t.date + '<em>' + t.mot + '</em>' : '<b>' + morceaux(q) + '</b>sur ' + MORCEAUX));
      C.corps(g);
      C.bas(retour(function () { feuille = Math.floor(place / PAR_PAGE); montre = -1; aller('tableaux'); }));
      C.tourner(place, l.length - 1, function (p) { montre = l[p]; aller('tableaux'); });
      return;
    }
    C.titre('Mes tableaux');
    var derniere = Math.ceil(l.length / PAR_PAGE) - 1, s = el('div', 'df-galerie');
    feuille = Math.min(feuille, derniere);
    l.slice(feuille * PAR_PAGE, (feuille + 1) * PAR_PAGE).forEach(function (k) {
      var t = TABLEAUX[k % TABLEAUX.length], fini = k < n;
      var b = el('button', 'df-cadre'); b.appendChild(tableau(k, fini ? MORCEAUX : reste));
      b.appendChild(el('span', 'df-legende', fini ? '<b>' + t.titre + '</b>' + t.peintre : '<b>À découvrir</b>' + morceaux(reste) + ' sur ' + MORCEAUX));
      C.on(b, 'click', function () { montre = k; aller('tableaux'); });
      s.appendChild(b);
    });
    C.corps(s);
    arriver(s, '.df-cadre', 70);
    C.bas(retour(versJour));
    if (derniere) C.enHaut(el('span', 'df-combien', (feuille + 1) + ' sur ' + (derniere + 1)));
    C.tourner(feuille, derniere, function (p) { feuille = p; aller('tableaux'); });
  }
  function morceaux(q) { return q + (q > 1 ? ' morceaux' : ' morceau'); }
  function mesTableaux() { montre = -1; feuille = 0; aller('tableaux'); }

  var ETAPES = { jour: jour, exercice: exercice, fin: fin, niveaux: niveaux, tableaux: tableaux };

  window.PapoteDefi = {
    init: function (cadre) { C = cadre; reprendre(); },
    // Depuis le menu : la page du jour.
    ouvrir: function () { etape = 'jour'; },
    // Un appel ou une photo est passé devant : on revient à l'exercice ouvert.
    enCours: function () { return etape === 'exercice' && !!defi && !defi.fini && !!defi.ex[rang]; },
    dessiner: function () {
      if (!C.surPlace()) dessineA = Date.now();
      if (etape !== 'exercice' && etape !== 'fin' || !defi) duJour();
      if (etape === 'exercice' && !defi.ex[rang] || etape === 'fin' && !defi.fini) etape = 'jour';
      ETAPES[etape]();
      garder();
    },
    // Pour les essais (android/tests/defi.test.js)
    etat: function () { return { etape: etape, rang: rang, finis: finis, niveau: niveau, res: defi && defi.res, jour: defi && defi.jour, ex: defi && defi.ex[rang], exos: defi && defi.exos }; }
  };
})();
