/*
 * Animations de « Loisirs » (24/12, Tanguy : « amusant avec des animations »), communes aux jeux et au quiz.
 * Seulement du décor : l'écran est toujours déjà dans son état final, une animation coupée ou absente ne change rien au
 * jeu. Uniquement transform et opacity (la carte graphique s'en charge, rien n'est recalculé), chacune se joue une fois
 * puis s'arrête : jamais de boucle sans fin, l'écran au repos ne consomme rien.
 */
(function () {
  'use strict';

  var DOUX = 'cubic-bezier(.22,.8,.3,1)';
  var REBOND = 'cubic-bezier(.3,1.5,.5,1)';

  function possible() { return !!(document.body && document.body.animate) && !document.hidden; }
  function jouer(e, images, options) {
    if (!e || !possible()) return null;
    try { return e.animate(images, options); } catch (err) { return null; }
  }

  // ---------- Cartes et jetons qui voyagent ----------
  // Avant de redessiner : où est chaque carte ([data-id]). Après : chacune glisse de son ancienne place à la nouvelle.

  function photo(racine) {
    var out = { places: {}, copies: {} }, l = racine.querySelectorAll('[data-id]');
    for (var i = 0; i < l.length; i++) {
      var r = l[i].getBoundingClientRect(), id = l[i].getAttribute('data-id');
      if (r.width) { out.places[id] = r; out.copies[id] = l[i]; }
    }
    return out;
  }

  /*
   * origine(e) : d'où vient une carte qui n'était pas à l'écran (élément, ou null = elle apparaît sans voyage).
   * decalage : temps entre deux cartes qui arrivent (distribution).
   */
  function voyager(racine, avant, origine, decalage, lent) {
    if (!possible()) return;
    var l = racine.querySelectorAll('[data-id]'), plan = [], n = 0, i;
    // Toutes les mesures d'abord, les animations ensuite : une seule mise en page.
    for (i = 0; i < l.length; i++) {
      var e = l[i], de = avant.places[e.getAttribute('data-id')], neuve = !de;
      if (neuve) { var o = origine ? origine(e) : null; de = o && o.getBoundingClientRect(); }
      var r = e.getBoundingClientRect();
      if (!de || !de.width || !r.width) continue;
      var dx = de.left - r.left, dy = de.top - r.top, k = de.height / r.height;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
      plan.push({ e: e, dx: dx, dy: dy, k: k, neuve: neuve, attente: neuve ? (n++) * (decalage || 70) : 0 });
    }
    if (!plan.length) return;
    // Le temps du voyage, la table ne coupe pas ce qui la survole.
    racine.classList.add('an-vol');
    var fin = 0;
    for (i = 0; i < plan.length; i++) {
      var p = plan[i], duree = p.neuve && lent || (p.attente || Math.abs(p.dy) > 40 ? 480 : 300);
      fin = Math.max(fin, p.attente + duree);
      p.e.style.transformOrigin = '0 0';
      jouer(p.e, [
        // Une carte neuve ne se montre qu'à son tour : jamais un paquet déjà retourné sur la pioche.
        { transform: 'translate(' + p.dx + 'px,' + p.dy + 'px) scale(' + p.k + ')', opacity: p.neuve ? 0 : 1 },
        { opacity: 1, offset: 0.12 },
        { transform: 'none', opacity: 1 }
      ], { duration: duree, delay: p.attente, easing: DOUX, fill: 'backwards' });
    }
    clearTimeout(racine.anVol);
    racine.anVol = setTimeout(function () { racine.classList.remove('an-vol'); }, fin + 60);
  }

  // Cartes ramassées (pli gagné) : des copies glissent vers le gagnant puis disparaissent.
  function ramasser(racine, avant, vers) {
    if (!possible() || !vers) return;
    var but = vers.getBoundingClientRect();
    for (var id in avant.copies) {
      if (racine.querySelector('[data-id="' + id + '"]')) continue;
      (function (e, r) {
        var c = e.cloneNode(true);
        c.removeAttribute('data-id');
        c.className += ' an-copie';
        c.style.left = r.left + 'px'; c.style.top = r.top + 'px'; c.style.width = r.width + 'px'; c.style.height = r.height + 'px';
        racine.appendChild(c);
        jouer(c, [
          { transform: 'none', opacity: 1 },
          { transform: 'translate(' + (but.left + but.width / 2 - r.left - r.width / 2) + 'px,' + (but.top + but.height / 2 - r.top - r.height / 2) + 'px) scale(.4)', opacity: 0 }
        ], { duration: 520, easing: 'ease-in', fill: 'forwards' });
        setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 540);
      })(avant.copies[id], avant.places[id]);
    }
  }

  // ---------- Petits gestes ----------

  // Une chose réussit : elle gonfle un instant (peu, si elle est grande : elle ne monte pas sur sa voisine).
  function sauter(e, attente) {
    var k = e && e.offsetWidth > window.innerWidth / 6 ? 1.035 : 1.12;
    jouer(e, [{ transform: 'scale(1)' }, { transform: 'scale(' + k + ')', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 420, delay: attente || 0, easing: 'ease-out' });
  }
  // Plusieurs choses arrivent l'une après l'autre, en montant un peu.
  function arriver(liste, pas, depart) {
    for (var i = 0; i < liste.length; i++) {
      jouer(liste[i], [{ transform: 'translateY(5vmin) scale(.92)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 380, delay: (depart || 0) + i * (pas || 60), easing: REBOND, fill: 'backwards' });
    }
  }
  // Une vague traverse la grille depuis le coin en haut à gauche : chaque case saute à son tour (paires, mots mêlés finis).
  function vague(liste, cols, depart) {
    for (var i = 0; i < liste.length; i++) sauter(liste[i], (depart || 0) + (Math.floor(i / cols) + i % cols) * 45);
  }
  // Une étoile vole d'un endroit à un autre (bonne réponse → rangée d'étoiles).
  function voler(html, de, vers, racine) {
    if (!possible() || !de || !vers) return;
    var a = de.getBoundingClientRect(), b = vers.getBoundingClientRect();
    if (!a.width || !b.width) return;
    var e = document.createElement('span');
    e.className = 'an-copie';
    e.innerHTML = html;
    e.style.left = b.left + 'px'; e.style.top = b.top + 'px'; e.style.width = b.width + 'px'; e.style.height = b.height + 'px';
    racine.appendChild(e);
    var dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
    jouer(e, [
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.5)', opacity: 0 },
      { transform: 'translate(' + dx + 'px,' + (dy * 1.05) + 'px) scale(2.6) rotate(-20deg)', opacity: 1, offset: 0.35 },
      { transform: 'none', opacity: 1 }
    ], { duration: 800, easing: 'ease-in-out', fill: 'both' });
    jouer(vers, [{ opacity: 0 }, { opacity: 0 }], { duration: 780 });
    setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); sauter(vers); }, 800);
  }

  // Une carte prise par l'ordinateur : elle quitte la pile, grossit un instant sous les yeux, puis rejoint son visage.
  function prendre(html, de, vers, racine, duree) {
    if (!possible() || !de || !vers) return;
    var a = de.getBoundingClientRect(), b = vers.getBoundingClientRect(), r = racine.getBoundingClientRect();
    if (!a.width || !b.width) return;
    var e = document.createElement('span');
    e.className = 'an-copie an-prise';
    e.innerHTML = html;
    e.style.left = a.left + 'px'; e.style.top = a.top + 'px';
    racine.appendChild(e);
    var c = e.getBoundingClientRect(), dx = b.left + b.width / 2 - a.left - c.width / 2, dy = b.top + b.height / 2 - a.top - c.height / 2;
    jouer(e, [
      { transform: 'none', opacity: 1 },
      { transform: 'translate(' + (r.width * 0.2) + 'px,0) scale(1.35)', opacity: 1, offset: 0.35 },
      { transform: 'translate(' + (r.width * 0.2) + 'px,0) scale(1.35)', opacity: 1, offset: 0.6 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.3)', opacity: 0.2 }
    ], { duration: duree, easing: 'ease-in-out', fill: 'both' });
    setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); sauter(vers); }, duree);
  }

  // ---------- Fête ----------

  var TEINTES = ['#fbbf24', '#4f46e5', '#db2777', '#15803d', '#3b82f6'];
  // Confettis : ils tombent une fois. poses = ils restent là où ils sont tombés, sur les bords (carte de fin du quiz).
  function confettis(boite, combien, poses) {
    if (!poses && !possible()) return;
    for (var i = 0; i < combien; i++) {
      var x = poses ? (i * 37) % 24 : (i * 61) % 100, y = (i * 53) % 92 + 3, tour = (i * 47) % 180;
      if (poses && i % 2) x = 98 - x;
      var c = document.createElement('i');
      c.className = 'an-confetti';
      c.style.left = x + '%';
      c.style.top = (poses ? y : -6) + '%';
      c.style.backgroundColor = TEINTES[i % 5];
      c.style.transform = 'rotate(' + tour + 'deg)';
      boite.appendChild(c);
      jouer(c, [
        { transform: 'translateY(' + (poses ? -(y + 12) : -5) + 'vmin) rotate(' + (tour - 400) + 'deg)', opacity: 1 },
        { transform: poses ? 'rotate(' + tour + 'deg)' : 'translate(' + ((i * 29) % 16 - 8) + 'vmin,112vmin) rotate(' + (tour + 300) + 'deg)', opacity: 1 }
      ], { duration: 1500 + (i * 71) % 900, delay: (i * 43) % 700, easing: poses ? DOUX : 'linear', fill: poses ? 'backwards' : 'both' });
    }
  }
  // texte vide : les confettis seuls, rien ne cache la photo du puzzle.
  // Partie gagnée : « Gagné ! » et confettis par-dessus le jeu, sans gêner les touchers, puis tout s'en va.
  function feter(racine, texte) {
    if (!possible()) return;
    var vieux = racine.querySelector('.an-fete');
    if (vieux) racine.removeChild(vieux);
    var f = document.createElement('div');
    f.className = 'an-fete';
    f.setAttribute('aria-hidden', 'true');
    var t = document.createElement('span');
    t.className = 'an-bravo';
    t.textContent = texte || 'Gagné !';
    confettis(f, 45, false);
    if (texte !== '') f.appendChild(t);
    racine.appendChild(f);
    jouer(t, [
      { transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.14 }, { transform: 'scale(1)', opacity: 1, offset: 0.2 },
      { transform: 'scale(1)', opacity: 1, offset: 0.88 }, { transform: 'scale(.95)', opacity: 0 }
    ], { duration: 3200, easing: 'ease-out', fill: 'both' });
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 3250);
  }

  window.PapoteAnime = {
    photo: photo, voyager: voyager, ramasser: ramasser, sauter: sauter, vague: vague, arriver: arriver, voler: voler, prendre: prendre,
    confettis: confettis, feter: feter, jouer: jouer, REBOND: REBOND
  };
})();
