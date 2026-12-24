/*
 * « Loisirs » (24/12, Tanguy) : le menu (Jeux, Météo, Quiz), la météo de la semaine avec le saint du jour, et le quiz.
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

  var C = null; // cadre donné par jeux.js : { el, on, bouton, signe, corps, bas, titre, enHaut, montrer, meteo, autorise }

  // ---------- Dessins ----------

  var ICONES = {
    defi: ['#ffe4e6', '<rect x="3" y="4.6" width="18" height="16.4" rx="3" fill="#fff" stroke="#be123c" stroke-width="1.6"/><path d="M3 9.4V7.6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v1.8z" fill="#be123c"/><path d="M8 2.8v3.4M16 2.8v3.4" stroke="#be123c" stroke-width="1.8" stroke-linecap="round"/><path fill="#fbbf24" stroke="#d97706" stroke-width=".6" d="M12 10.3l1.5 3 3.3.4-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.4z"/>'],
    jeux: ['#e0e7ff', '<rect x="3" y="4" width="11" height="15" rx="2" fill="#fff" stroke="#3730a3" stroke-width="1.4" transform="rotate(-10 8 11)"/><rect x="9" y="5" width="11" height="15" rx="2" fill="#fff" stroke="#3730a3" stroke-width="1.4" transform="rotate(8 14 12)"/><path fill="#e11d48" d="M15 15.6s-3-1.9-3.6-3.6c-.4-1.2.4-2.4 1.6-2.4.9 0 1.5.6 2 1.3.5-.7 1.1-1.3 2-1.3 1.2 0 2 1.2 1.6 2.4-.6 1.7-3.6 3.6-3.6 3.6z" transform="rotate(8 14 12)"/>'],
    meteo: ['#fef3c7', '<circle cx="9" cy="9" r="4" fill="#f59e0b"/><path stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round" d="M9 1.8v1.8M9 14.4v1.8M1.8 9h1.8M3.9 3.9l1.3 1.3M12.8 5.2l1.3-1.3M3.9 14.1l1.3-1.3"/><path fill="#94a3b8" d="M8 21h11a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.5 1A3 3 0 0 0 8 21z"/>'],
    quiz: ['#ede9fe', '<path fill="#7c3aed" d="M12 2.5c5.2 0 9.5 3.6 9.5 8s-4.3 8-9.5 8c-1 0-2-.1-2.9-.4L4 20.5l1.3-4A7.6 7.6 0 0 1 2.5 10.5c0-4.4 4.3-8 9.5-8z"/><path d="M9.6 8.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.7" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="15" r="1.1" fill="#fff"/>']
  };
  var RETOUR = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var COCHE = '<svg class="lz-coche" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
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
    if (C.autorise('meteo')) liste.push(['meteo', 'Météo', 'meteo']);
    if (window.PapoteQuestions) liste.push(['quiz', 'Quiz', 'quiz']);
    var rang = C.el('div', 'lz-menu' + (liste.length > 3 ? ' deux' : ''));
    for (var i = 0; i < liste.length; i++) {
      (function (r) {
        var t = C.el('button', 'jx-tuile lz-tuile');
        t.setAttribute('data-loisir', r[0]);
        var ico = C.el('span', 'lz-ico', '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONES[r[0]][1] + '</svg>');
        ico.style.backgroundColor = ICONES[r[0]][0];
        t.appendChild(ico);
        t.appendChild(C.el('span', 'jx-nom', r[1]));
        C.on(t, 'click', function () { if (r[0] === 'quiz') ouvrirQuiz(); if (r[0] === 'defi') window.PapoteDefi.ouvrir(); C.montrer(r[2]); });
        rang.appendChild(t);
      })(liste[i]);
    }
    C.corps(rang);
    arriver(rang, '.lz-tuile', 90);
    arriver(rang, '.lz-ico svg', 90, 200);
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
      if (air(temps)) jour.appendChild(C.el('span', 'lz-air', air(temps)));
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
    if (!n) semaine.appendChild(C.el('p', 'lz-attente', 'La météo arrive bientôt.'));
    page.appendChild(semaine);
    C.corps(page);
    // Une météo neuve arrivée pendant qu'on regarde ne refait pas l'entrée.
    if (!C.surPlace()) { arriver(page, '.lz-carte', 60); arriver(page, '.lz-ciel svg', 60, 250); }
    bas([retour('Retour', versLoisirs)]);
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
  // Gouttes ou flocons derrière le temps d'aujourd'hui : quelques passages, puis plus rien ne bouge.
  function air(temps) {
    if (temps !== 'pluie' && temps !== 'neige' && temps !== 'orage') return '';
    var h = '';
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
      qs.push({ theme: brutes[i].theme, q: brutes[i].q, choix: choix, bonne: choix.indexOf(brutes[i].bonne) });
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
        var b = C.el('button', 'lz-carte' + (k === suite ? ' lz-suite' : ''));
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
    var autre = (page + 1) % (window.PapoteQuestions.parties / 10);
    bas([
      retour('Retour', function () { aller('niveaux'); }),
      C.bouton('Parties ' + (autre * 10 + 1) + ' à ' + (autre * 10 + 10), 'lz-fort lz-page', function () { page = autre; aller('parties'); })
    ]);
  }

  var GENTILS = ['Exact !', 'Bien vu !', 'Juste !', 'C’est ça !', 'Bravo !'];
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
    // Bonne réponse : le thème laisse la place à un mot gentil.
    page.appendChild(juste ? C.el('span', 'lz-theme lz-juste', GENTILS[(jeu.k + jeu.i) % GENTILS.length]) : C.el('span', 'lz-theme', q.theme));
    page.appendChild(C.el('h2', q.q.length > 46 ? 'long' : '', q.q));
    var rep = C.el('div', 'lz-reponses'), premiere = false;
    for (var c = 0; c < q.choix.length; c++) {
      (function (c) {
        var t = q.choix[c];
        // La taille suit la longueur, et le mot le plus long : un mot ne se coupe pas.
        var mot = t.split(/[\s-]+/).reduce(function (m, x) { return Math.max(m, x.length); }, 0);
        var cls = 'lz-reponse' + (t.length > 17 || mot > 11 ? ' tres-long' : t.length > 10 || mot > 8 ? ' long' : '');
        if (jeu.retire === c) cls += ' retiree';
        else if (!premiere) { premiere = true; cls += ' premiere'; }
        if (fait && c === q.bonne) cls += ' bonne';
        else if (fait && c === jeu.repondu) cls += ' touchee';
        var b = C.el('button', cls, (fait && c === q.bonne ? COCHE : '') + '<span>' + t + '</span>');
        if (jeu.retire === c) b.setAttribute('disabled', '');
        C.on(b, 'click', function () { repondre(c, b); });
        rep.appendChild(b);
      })(c);
    }
    page.appendChild(rep);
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
    Anime.sauter(bonne);
    if (!jeu.etoiles[jeu.i]) return;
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
  function fin() {
    var s = total(jeu), m = metal(s), k = jeu.k;
    C.titre('Quiz');
    var carte = C.el('div', 'lz-carte lz-fin');
    var pluie = C.el('span', 'lz-confettis');
    carte.appendChild(pluie);
    carte.appendChild(C.el('span', 'lz-prix', m ? medaille(m) : etoile(true)));
    carte.appendChild(C.el('span', 'lz-bravo', m ? MOTS[m] : 'Partie terminée'));
    carte.appendChild(C.el('span', 'lz-score', s + '<small> sur ' + jeu.questions.length + '</small>'));
    if (jeu.record) carte.appendChild(C.el('span', 'lz-record', 'Nouveau record !'));
    else if (score(niveau, k) > s) carte.appendChild(C.el('span', 'lz-record', 'Meilleur score : ' + score(niveau, k)));
    C.corps(carte);
    if (Anime) {
      // Une médaille se fête : beaucoup de confettis pour l'or, quelques-uns pour l'argent et le bronze.
      if (m) Anime.confettis(pluie, m === 'or' ? 34 : 14, true);
      Anime.jouer(carte.querySelector('.lz-prix'), [{ transform: 'translateY(-60vmin) rotate(-25deg)' }, { transform: 'none' }], { duration: 900, delay: 150, easing: 'cubic-bezier(.3,1.35,.5,1)', fill: 'backwards' });
      arriver(carte, '.lz-bravo, .lz-score, .lz-record', 220, 700);
    }
    var boutons = [retour('Retour', allerParties), C.bouton('Rejouer', 'lz-rejouer', function () { if (tropTot()) { C.signe(this); return; } commencer(k, true); })];
    if (k + 1 < window.PapoteQuestions.parties) boutons.push(C.bouton('Partie suivante', 'plein lz-fort', function () { if (tropTot()) { C.signe(this); return; } commencer(k + 1); }));
    bas(boutons);
  }

  var ECRANS = { loisirs: menu, meteo: meteo, quiz: quiz };
  if (window.PapoteDefi) ECRANS.defi = window.PapoteDefi.dessiner; // defi.js
  window.PapoteLoisirs = {
    init: function (cadre) { C = cadre; reprendre(); if (window.PapoteDefi) window.PapoteDefi.init(cadre); },
    connait: function (ecran) { return !!ECRANS[ecran]; },
    dessiner: function (ecran) { ECRANS[ecran](); },
    // Une partie de quiz ou un exercice du défi est ouvert : un appel passé, on y revient.
    enCours: function (ecran) { return ecran === 'quiz' ? enCours() : ecran === 'defi' && !!window.PapoteDefi && window.PapoteDefi.enCours(); },
    // Pour les essais (android/tests/loisirs.test.js)
    etatQuiz: function () { return { etape: etape, niveau: niveau, question: jeu ? jeu.i + 1 : 0, etoiles: jeu ? total(jeu) : 0, bonne: jeu ? jeu.questions[jeu.i].bonne : -1 }; }
  };
})();
