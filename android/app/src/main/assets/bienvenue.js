/*
 * Écrans de la tablette avant l'accueil, chez le client. Rien à toucher jusqu'à l'accueil (Tanguy, 09/12) :
 * plus de « Bienvenue / Commencer », plus d'étapes, plus de « Retour ».
 * 1. « Je cherche le réseau… » : le réseau mobile d'abord (toute tablette a une carte SIM). Au bout de 90 s sans
 *    internet, l'écran donne le niveau du réseau mobile et un seul conseil : près d'une fenêtre. Le Wi-Fi n'est
 *    qu'un lien discret pour qui a une box. La tablette cherche sans fin et passe à la suite toute seule.
 * 2. « On prépare votre tablette… » jusqu'à ce que le serveur la relie à sa famille. Rien à scanner, aucun code
 *    à taper : seul Papote relie une tablette (décision de Tanguy du 12/11).
 * 3. « Bonjour Emma » : une fois, quand la tablette entre dans sa famille, 6 s, puis l'accueil.
 * Les étapes viennent d'Android (Sync.java, état « welcome »).
 */
(function () {
  'use strict';

  // « de » ou « d' » devant un prénom ou une ville : « d'Anne », « de Julie » (audit du 26/11, Tanguy 27/11).

  function android() { return window.PapoteAndroid; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  var root = null;
  var current = '';
  var wifiTimer = null;
  var chosen = null;

  function ensureRoot() {
    if (root) return;
    root = el('div', 'welcome');
    root.setAttribute('hidden', '');
    document.body.appendChild(root);
    scrollbar(root, true);
  }

  // Barre de défilement toujours visible (celle d'Android s'efface et passe inaperçue) :
  // un rail et un curseur à droite de la zone qui défile, cachés quand tout tient à l'écran.
  // fixed : zone en plein écran (rail collé au bord de l'écran).
  function scrollbar(area, fixed) {
    var track = el('div', 'scroll-track' + (fixed ? ' fixed' : ''));
    var thumb = el('div', 'scroll-thumb');
    track.appendChild(thumb);
    (fixed ? document.body : area.parentNode).appendChild(track);
    function update() {
      if (!track.parentNode) return;
      var h = area.clientHeight;
      var total = area.scrollHeight;
      var shown = h > 0 && total > h + 2 && !area.hasAttribute('hidden');
      track.style.display = shown ? 'block' : 'none';
      if (!shown) return;
      if (!fixed) {
        track.style.top = area.offsetTop + 'px';
        track.style.height = h + 'px';
      }
      var trackH = fixed ? window.innerHeight : h;
      var thumbH = Math.max(trackH * h / total, 40);
      thumb.style.height = thumbH + 'px';
      thumb.style.top = ((trackH - thumbH) * area.scrollTop / (total - h)) + 'px';
    }
    area.addEventListener('scroll', update, false);
    window.addEventListener('resize', update, false);
    if (window.MutationObserver) {
      new MutationObserver(function () { setTimeout(update, 50); })
        .observe(area, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    setTimeout(update, 300);
    return update;
  }

  // Illustration de l'étape (bienvenue/<nom>.svg), dans le panneau de gauche ; vide = pas de panneau.
  var art = '';

  // Écran d'attente (« Je cherche internet… », « On prépare votre tablette… ») : rien à lire à voix haute,
  // donc pas de haut-parleur (il relisait la phrase de l'écran d'avant). Remis à false par chaque écran.
  var muet = false;

  // Rien de brusque (03/12, balayage fluide.js) : une NOUVELLE étape arrive en fondu ; la même étape redessinée
  // (état qui se rafraîchit) ne clignote pas.
  var dernierEcran = '';
  function screen(title, subtitle) {
    var sansVoix = muet;
    muet = false;
    root.innerHTML = '';
    var card = el('div', 'welcome-card' + (art ? ' with-art' : '') + (title + '|' + subtitle !== dernierEcran ? ' welcome-entre' : ''));
    dernierEcran = title + '|' + subtitle;
    if (art) {
      var panel = el('div', 'welcome-art');
      var img = el('img', '');
      img.src = 'bienvenue/' + art + '.svg';
      img.alt = '';
      panel.appendChild(img);
      card.appendChild(panel);
    }
    var box = el('div', 'welcome-box');
    card.appendChild(box);
    var head = el('div', 'welcome-head');
    var logo = el('img', 'welcome-logo');
    logo.src = 'logo.svg';
    logo.alt = '';
    head.appendChild(logo);
    head.appendChild(el('span', 'welcome-brand', 'Papote'));
    if (!repair && !sansVoix) {
      // Haut-parleur : réécouter la phrase du guide de cet écran.
      var listen = el('button', 'welcome-listen');
      listen.setAttribute('aria-label', 'Réécouter');
      listen.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">' +
        '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>' +
        '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      listen.addEventListener('click', function () {
        if (!lastGuide) return;
        playGuide(lastGuide);
        // L'appui se voit aussi (revue des boutons du 04/12) : le haut-parleur reste éclairé le temps de la phrase.
        listen.className = 'welcome-listen parle';
        setTimeout(function () { listen.className = 'welcome-listen'; }, 2500);
      }, false);
      head.appendChild(listen);
    }
    box.appendChild(head);
    box.appendChild(el('h1', 'welcome-title', title));
    if (subtitle) box.appendChild(el('p', 'welcome-sub', subtitle));
    root.appendChild(card);
    return box;
  }

  // Voix du guide (demande de Tanguy) : une phrase courte à l'arrivée sur chaque écran, une seule
  // fois par écran (pas de répétition quand l'écran se redessine). Uniquement pendant l'installation.
  // Les phrases sont des fichiers MP3 (voix naturelle, outils/voix/generer-voix-guide.py) : pas besoin
  // du moteur de voix d'Android, pas encore prêt au démarrage. Sans fichier, la voix d'Android lit le texte.
  var lastGuide = null;
  var guideAudio = null;
  function playGuide(g) {
    if (guideAudio) guideAudio.pause();
    var audio = new Audio('bienvenue/voix/' + g.id + '.mp3');
    guideAudio = audio;
    // Fichier de voix absent ou illisible : onerror ET le refus de play() arrivent tous les deux ; la voix
    // d'Android ne doit parler qu'une fois (balayage --double / --appui, 13/11 : « wifi-cherche » dit deux fois).
    var dite = false;
    var fallback = function () {
      if (dite || guideAudio !== audio) return;
      dite = true;
      try { (android().speakGuide ? android().speakGuide(g.text) : android().speak(g.text)); } catch (e) {}
    };
    audio.onerror = fallback;
    var p = audio.play();
    if (p && p.catch) p.catch(fallback);
  }
  function sayGuide(id, text) {
    if (repair || (lastGuide && lastGuide.id === id)) return;
    lastGuide = { id: id, text: text };
    playGuide(lastGuide);
  }

  // Un bouton d'installation ne fait qu'une étape : touché deux fois de suite (double clic), la 2e touche est ignorée
  // pendant 1,5 s, pour ne jamais envoyer deux fois le même ordre à Android (vérifié par node galerie.js --double).
  function button(text, cls, onClick) {
    var b = el('button', 'welcome-btn ' + (cls || ''), text);
    var dernier = 0;
    // Une touche double n'agit qu'une fois (1,5 s), sauf les touches du pavé de chiffres : « 75011 »
    // ou « 07160 » tapé d'un trait répète un chiffre, qui était perdu (galerie, 31/10).
    var pave = /(^| )digit( |$)/.test(cls || '');
    b.addEventListener('click', function (e) {
      var t = Date.now();
      if (!pave && t - dernier < 1500) return;
      dernier = t;
      onClick.call(this, e);
    }, false);
    return b;
  }

  // ---------- 1. Le réseau ----------

  function wifiState() {
    try { return JSON.parse(android().wifiStatus()); } catch (e) { return {}; }
  }

  // Démarrage à froid : la carte SIM met souvent 30 s à 2 min à trouver internet. D'abord « Je cherche le
  // réseau… » ; au bout de 90 s, le niveau du réseau mobile et le conseil de la fenêtre (Tanguy, 09/12 : en
  // campagne c'est le cas fréquent, et le client se moque du Wi-Fi). La tablette cherche sans fin, toutes les
  // 3 s : dès qu'internet arrive, par la carte SIM ou par un Wi-Fi connu, elle passe à la suite toute seule.
  var CHERCHE_MS = 90000;
  var chercheDepuis = 0;

  function aInternet(s) { return !!(s.internet && (s.mobile || s.wifi)); }

  // Niveau du réseau mobile dit en un mot (Android : 0 à 4 ; -1 ou absent : inconnu, dit « aucun »).
  function niveauMobile(s) {
    var n = typeof s.signal === 'number' ? s.signal : -1;
    return n >= 3 ? 'bon' : n === 2 ? 'moyen' : n === 1 ? 'faible' : 'aucun';
  }

  // Écran du Wi-Fi ouvert depuis l'accueil (« Pas d'internet » touché) : le seul qui garde des boutons.
  function showWifi() {
    clearInterval(wifiTimer);
    if (!repair) { showSearch(); return; }
    art = 'wifi';
    var st = wifiState();
    var connected = st.wifi && st.internet;
    var box = screen('Connexion à internet', connected ? '' : 'Choisissez le Wi-Fi de votre box.');
    if (connected) {
      box.appendChild(el('p', 'welcome-ok', 'Connectée à « ' + st.wifi + ' »'));
      box.appendChild(button('Continuer', 'primary', finishWifi));
      box.appendChild(button('Choisir un autre réseau', '', openNetworks));
    } else {
      box.appendChild(button('Choisir un réseau', 'primary', openNetworks));
    }
    box.appendChild(button('Fermer', 'no', closeRepair));
  }

  // « Je cherche le réseau… » : rien à toucher. L'écran ne se redessine que si ce qu'il dit change (niveau du
  // réseau, passage des 90 s) ; pendant le choix d'un Wi-Fi ou la saisie du mot de passe, rien ne bouge.
  var searchLogged = false;
  var chercheDit = '';
  function showSearch() {
    art = '';
    clearInterval(wifiTimer);
    if (!chercheDepuis) chercheDepuis = Date.now();
    chercheDit = '';
    dessineRecherche();
    wifiTimer = setInterval(dessineRecherche, 3000);
  }

  function dessineRecherche() {
    if (root && root.querySelector('.welcome-modal')) return; // liste des Wi-Fi ouverte
    var s = wifiState();
    if (aInternet(s)) {
      clearInterval(wifiTimer);
      chercheDit = '';
      finishWifi(); // Android est réveillé et envoie la suite
      if (attenteEnCours) showWaiting(attenteEnCours);
      else {
        // Le temps qu'Android réponde (quelques secondes sur un réseau lent) : déjà l'écran d'attente qui suit,
        // jamais un écran vide.
        muet = true;
        var suite = screen('On prépare votre tablette…', 'La tablette retrouve sa famille. Cela peut prendre quelques minutes.');
        suite.className += ' welcome-prepare';
        suite.appendChild(el('span', 'boot-spin welcome-spin', ''));
      }
      return;
    }
    var long = Date.now() - chercheDepuis >= CHERCHE_MS;
    var niveau = s.sim ? niveauMobile(s) : 'sans carte';
    var cle = (long ? 'long' : 'court') + '|' + niveau;
    if (cle === chercheDit) return;
    chercheDit = cle;
    muet = true;
    if (!s.sim) {
      // Pas de carte SIM (jamais chez un client : chez Papote, avant de la poser) : il ne reste que le Wi-Fi,
      // proposé tout de suite. Un Wi-Fi connu qui répond fait passer à la suite tout seul, comme la carte SIM.
      var sans = screen('Connexion à internet', 'Choisissez le Wi-Fi de votre box.');
      sans.appendChild(button('Choisir un réseau', 'primary', openNetworks));
      return;
    }
    var box = screen(long ? 'Je cherche encore le réseau…' : 'Je cherche le réseau…',
      long ? '' : 'Un instant : la tablette se connecte toute seule.');
    box.className += ' welcome-prepare';
    box.appendChild(el('span', 'boot-spin welcome-spin', ''));
    if (!long) return;
    if (!searchLogged) {
      searchLogged = true;
      // Gardé dans le journal de la tablette : il part vers Papote dès qu'internet revient.
      try { android().logError('Démarrage : pas d’internet après 90 s de recherche (réseau mobile : ' + niveau + ')'); } catch (e) { }
    }
    if (niveau === 'bon') {
      // Le réseau est là mais internet ne passe pas (ligne, forfait) : la fenêtre n'y changera rien.
      box.appendChild(el('p', 'welcome-notice', 'Réseau mobile : bon'));
      box.appendChild(el('p', 'welcome-sub welcome-suite', 'Le réseau est bon mais internet n’arrive pas. Écrivez-nous depuis l’appli Papote, rubrique Aide.'));
    } else {
      box.appendChild(el('p', 'welcome-notice', 'Réseau mobile : ' + niveau));
      box.appendChild(el('p', 'welcome-sub welcome-suite', 'Posez la tablette près d’une fenêtre. Elle continue de chercher toute seule.'));
      box.appendChild(el('p', 'welcome-sub welcome-aide', 'Si rien ne change, écrivez-nous depuis l’appli Papote, rubrique Aide.'));
    }
    var lien = el('button', 'welcome-lien', 'Vous avez une box ? Utiliser le Wi-Fi');
    lien.addEventListener('click', openNetworks, false);
    box.appendChild(lien);
  }

  // Icône wifi comme sur Android : un éventail plein jusqu'à la force du signal (0 à 3), cadenas si protégé.
  var FAN = 'M12 21L23.5 6.5C23.05 6.16 18.57 2.5 12 2.5S.95 6.16.5 6.5L12 21z';
  function wifiIcon(level, secure) {
    var scale = [0.42, 0.6, 0.8, 1][Math.max(0, Math.min(3, level))];
    var svg = '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">' +
      '<path d="' + FAN + '" fill="#e9e1d4"/>' +
      '<path d="' + FAN + '" fill="#4f46e5" transform="translate(12 21) scale(' + scale + ') translate(-12 -21)"/>' +
      (secure ? '<g transform="translate(15.5 14.5)"><rect x="0" y="3" width="8" height="6.5" rx="1.3" fill="#24212f"/>' +
        '<path d="M1.8 3V1.9a2.2 2.2 0 0 1 4.4 0V3" fill="none" stroke="#24212f" stroke-width="1.4"/></g>' : '') +
      '</svg>';
    var span = el('span', 'wifi-icon');
    span.innerHTML = svg;
    return span;
  }

  // Fenêtre « Choisir un réseau » par-dessus l'écran.
  function openNetworks() {
    closeNetworks();
    var veil = el('div', 'welcome-modal');
    veil.addEventListener('click', function (e) { if (e.target === veil) closeNetworks(); }, false);
    var sheet = el('div', 'welcome-sheet');
    sheet.appendChild(el('h2', 'welcome-sheet-title', 'Choisir un réseau'));
    var list = el('div', 'welcome-list');
    sheet.appendChild(list);
    scrollbar(list, false);
    var row = el('div', 'welcome-sheet-actions');
    row.appendChild(button('Actualiser', '', function () { fillNetworks(list); }));
    row.appendChild(button('Fermer', 'no', closeNetworks));
    sheet.appendChild(row);
    veil.appendChild(sheet);
    root.appendChild(veil);
    fillNetworks(list);
  }

  function closeNetworks() {
    var old = root && root.querySelector('.welcome-modal');
    if (old) old.parentNode.removeChild(old);
  }

  function fillNetworks(list) {
    list.innerHTML = '';
    list.appendChild(el('p', 'welcome-sub', 'Recherche des réseaux…'));
    setTimeout(function () {
      var nets = [];
      try { nets = JSON.parse(android().wifiScan()); } catch (e) { nets = []; }
      var current = wifiState().wifi;
      list.innerHTML = '';
      if (!nets.length) {
        list.appendChild(el('p', 'welcome-sub', 'Aucun réseau trouvé. Rapprochez la tablette de la box, puis touchez « Actualiser ».'));
      }
      for (var i = 0; i < nets.length && i < 12; i++) {
        (function (n) {
          var b = button('', 'network', function () { closeNetworks(); askPassword(n); });
          b.appendChild(wifiIcon(n.level, n.secure));
          var text = el('span', 'network-text');
          text.appendChild(el('span', 'network-name', n.ssid));
          if (n.ssid === current) text.appendChild(el('span', 'network-state', 'Connecté'));
          b.appendChild(text);
          list.appendChild(b);
        })(nets[i]);
      }
    }, 2500);
  }

  function askPassword(net) {
    clearInterval(wifiTimer); // mot de passe en cours : la carte SIM ne coupe pas la saisie
    chosen = net;
    if (!net.secure) { connect(''); return; }
    var box = screen('«\u00a0' + net.ssid + '\u00a0»', 'Tapez le mot de passe du Wi-Fi. Il est souvent écrit sous la box.');
    sayGuide('wifi-mdp', 'Tapez le mot de passe du Wi-Fi. Il est souvent écrit sous la box.');
    var input = el('input', 'welcome-input');
    input.type = 'text';
    input.setAttribute('aria-label', 'Mot de passe du Wi-Fi');
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    box.appendChild(input);
    box.appendChild(button('Se connecter', 'primary', function () { connect(input.value); }));
    box.appendChild(button('Choisir un autre réseau', '', function () { showWifi(); openNetworks(); }));
    setTimeout(function () { input.focus(); }, 300);
  }

  function connect(password) {
    var box = screen('Connexion…', 'La tablette se connecte à «\u00a0' + chosen.ssid + '\u00a0».');
    android().wifiConnect(chosen.ssid, password);
    var tries = 0;
    var rate = false;
    clearInterval(wifiTimer);
    wifiTimer = setInterval(function () {
      var st = wifiState();
      tries++;
      if (st.wifi === chosen.ssid && st.internet) {
        clearInterval(wifiTimer);
        // Box lente (plus de 30 s pour donner internet) : la connexion a fini par marcher après le message
        // d'échec ; l'écran le dit au lieu de rester sur « Vérifiez le mot de passe ».
        if (rate) box = screen('Connexion…', 'La tablette se connecte à «\u00a0' + chosen.ssid + '\u00a0».');
        box.appendChild(el('p', 'welcome-ok', 'C\'est bon, la tablette a internet\u00a0!'));
        setTimeout(finishWifi, 1500);
      } else if (tries > 20 && !rate) {
        rate = true;
        box.appendChild(el('p', 'welcome-error', 'La connexion n\'a pas marché.'));
        box.appendChild(el('p', 'welcome-sub welcome-suite', 'Vérifiez le mot de passe.'));
        box.appendChild(button('Réessayer', 'primary', function () { askPassword(chosen); }));
        box.appendChild(button('Choisir un autre réseau', '', function () { showWifi(); openNetworks(); }));
      }
    }, 1500);
  }

  // ---------- Wifi plus tard : bouton « Wifi » de l'accueil quand internet manque ----------

  var repair = false;

  function finishWifi() {
    if (repair) closeRepair();
    else android().wifiDone();
  }

  function closeRepair() {
    repair = false;
    clearInterval(wifiTimer);
    clearInterval(repairWatch);
    if (root) root.setAttribute('hidden', '');
    current = '';
  }

  // Internet revenu tout seul (la box redémarrait plus lentement que la tablette, après une coupure de
  // courant) : l'écran du wifi se referme, Mamie n'a rien à toucher.
  var repairWatch = null;

  function openRepair() {
    // Déjà ouvert (réglage du wifi, ou installation en cours) : on ne touche à rien, la saisie en cours reste.
    if (repair || (root && !root.hasAttribute('hidden') && current)) return;
    ensureRoot();
    repair = true;
    current = 'repair';
    root.removeAttribute('hidden');
    clearInterval(repairWatch);
    repairWatch = setInterval(function () {
      if (repair && wifiState().internet) closeRepair();
    }, 5000);
    // Pas de code : le bouton n'apparaît que lorsqu'internet est déjà coupé, il n'y a rien à casser.
    showWifi();
  }

  // Le détecteur de visage (modèle de 13 Mo) se télécharge dès qu'internet est là, pendant l'attente de la
  // famille : il est prêt à l'étape « Placez la tablette », sans attente.
  function preloadFaceDetector() {
    try {
      if (typeof window.papoteFaceDetector === 'function') window.papoteFaceDetector();
    } catch (e) { }
  }

  // ---------- 3. Attente de la famille ----------
  // La tablette a écrit son code de jumelage sur le serveur (interne, jamais montré) ; le serveur la reconnaît
  // et la relie à sa famille. Rien à scanner ni à taper, et rien de lu à voix haute (décision de Tanguy, 12/11).
  // sansInternet : le code n'a pas pu être écrit (internet pas encore là) ; on le dit sans alarmer, avec le
  // wifi à portée de main.
  // Si personne ne la relie au bout de 2 minutes, l'écran le dit, sans rien demander au proche, et c'est noté
  // dans le journal pour Papote (Tanguy, 12/11).

  var ATTENTE_MS = 2 * 60000;
  var pairSince = 0;
  var pairTimer = null;
  var pairLogged = false;

  var attenteEnCours = null;
  function showWaiting(s) {
    preloadFaceDetector();
    art = '';
    clearTimeout(pairTimer);
    // Pas de code écrit faute d'internet : c'est le même écran que la recherche du réseau (un seul écran « sans
    // réseau » avant l'accueil, Tanguy 09/12). Internet revenu : Android est réveillé et l'attente reprend.
    var horsLigne = !!(s.sansInternet || s.error);
    attenteEnCours = horsLigne ? s : null;
    if (horsLigne && !aInternet(wifiState())) { showSearch(); return; }
    // Internet là mais Android n'a pas encore pu écrire : on surveille, pour revenir à la recherche s'il repart.
    if (horsLigne) {
      clearInterval(wifiTimer);
      wifiTimer = setInterval(function () { if (!aInternet(wifiState())) showWaiting(s); }, 3000);
    }
    muet = true;
    // Code écrit, la famille ne l'a pas encore pris : au bout de 2 min, on le dit (et Papote est prévenu).
    var attendFamille = s.step === 'pair' && !horsLigne;
    if (attendFamille && !pairSince) pairSince = Date.now();
    var longtemps = attendFamille && Date.now() - pairSince >= ATTENTE_MS;
    var box = screen('On prépare votre tablette…', longtemps
      ? 'La tablette retrouve sa famille. Elle n’est pas encore reliée : laissez-la allumée, Papote est prévenu et s’en occupe.'
      : 'La tablette retrouve sa famille. Cela peut prendre quelques minutes.');
    box.className += ' welcome-prepare';
    box.appendChild(el('span', 'boot-spin welcome-spin', ''));
    if (attendFamille) {
      if (!longtemps) {
        var cle = current;
        pairTimer = setTimeout(function () { if (current === cle) showWaiting(s); }, ATTENTE_MS - (Date.now() - pairSince) + 100);
      } else if (!pairLogged) {
        pairLogged = true;
        // Gardé dans le journal de la tablette : il part vers Papote.
        try { android().logError('Installation : tablette pas reliée à une famille après 2 min'); } catch (e) { }
      }
    }
  }

  // ---------- 3. « Bonjour » ----------
  // Une fois, quand la tablette vient d'entrer dans sa famille (Sync : « bonjourADire ») : le prénom en bleu, les
  // visages de la famille, la phrase dite à voix haute. Rien à toucher : 6 s, puis l'accueil (toucher l'écran y
  // va tout de suite). Sans prénom : « Bienvenue sur Papote ». Sans proche : pas de rond vide.
  var BONJOUR_MS = 6000;
  var bonjourTimer = null;
  var COULEURS = ['#4f46e5', '#0e9f8e', '#e0723a', '#c0397b', '#2f7ed8'];

  function showBonjour(info, fin) {
    ensureRoot();
    clearInterval(wifiTimer);
    clearTimeout(pairTimer);
    clearTimeout(bonjourTimer);
    current = 'bonjour';
    dernierEcran = 'bonjour';
    root.removeAttribute('hidden');
    root.innerHTML = '';
    var page = el('div', 'bonjour welcome-entre');
    var marque = el('div', 'bonjour-marque');
    var logo = el('img', 'welcome-logo');
    logo.src = 'logo.svg';
    logo.alt = '';
    marque.appendChild(logo);
    marque.appendChild(el('span', 'welcome-brand', 'Papote'));
    page.appendChild(marque);
    var nom = String(info.nom || '').trim();
    var titre = el('h1', 'bonjour-titre');
    if (nom) {
      titre.appendChild(document.createTextNode('Bonjour '));
      titre.appendChild(el('b', '', nom));
    } else {
      titre.textContent = 'Bienvenue sur Papote';
    }
    page.appendChild(titre);
    page.appendChild(el('p', 'bonjour-sub', 'Votre famille vous souhaite la bienvenue.'));
    var proches = (info.proches || []).filter(function (p) { return p && p.name; });
    if (proches.length) {
      var rang = el('div', 'bonjour-famille');
      for (var i = 0; i < proches.length && i < 5; i++) {
        var rond = el('span', 'bonjour-visage');
        if (proches[i].photo) {
          var img = el('img', '');
          img.src = proches[i].photo;
          img.alt = '';
          rond.appendChild(img);
        } else {
          rond.textContent = proches[i].name.charAt(0).toUpperCase();
          rond.style.background = COULEURS[i % COULEURS.length];
        }
        rang.appendChild(rond);
      }
      page.appendChild(rang);
      var noms = proches.slice(0, 5).map(function (p) { return p.name; });
      var phrase = noms.length === 1 ? noms[0] + ' pense à vous.'
        : proches.length > 5 ? 'Toute la famille est là.'
          : noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1] + ' sont là.';
      page.appendChild(el('p', 'bonjour-noms', phrase));
    }
    root.appendChild(page);
    var fini = false;
    function terminer() {
      if (fini) return;
      fini = true;
      clearTimeout(bonjourTimer);
      if (current === 'bonjour') current = '';
      try { fin(); } catch (e) { }
    }
    // Toucher l'écran : l'accueil tout de suite (pas avant 1 s : un doigt posé à l'arrivée ne l'efface pas).
    setTimeout(function () { page.addEventListener('click', terminer, false); }, 1000);
    bonjourTimer = setTimeout(terminer, BONJOUR_MS);
    var dire = (nom ? 'Bonjour ' + nom + '. ' : 'Bienvenue sur Papote. ') + 'Votre famille vous souhaite la bienvenue.';
    var parler = function () { try { (android().speakGuide ? android().speakGuide(dire) : android().speak(dire)); } catch (e) { } };
    // Voix Google (Tanguy, 11/12 : « c'est une voix robotique ») : le serveur prépare ce même texte (functions/voix.js),
    // la tablette garde le fichier. Fichier absent, d'un autre texte (prénom changé) ou illisible : la voix d'Android.
    var voix = null;
    try { voix = info.voix && info.voixTexte === dire && typeof info.jouer === 'function' ? info.jouer(info.voix) : null; } catch (e) { voix = null; }
    if (!voix) { parler(); return; }
    if (guideAudio) guideAudio.pause();
    guideAudio = voix; // « hide » la fait taire, comme la voix du guide
    var dite = false;
    var secours = function () {
      if (dite || guideAudio !== voix || current !== 'bonjour') return;
      dite = true;
      parler();
    };
    voix.onerror = secours;
    try { var pr = voix.play(); if (pr && pr.catch) pr.catch(secours); } catch (e) { secours(); }
  }

  window.PapoteBienvenue = {
    show: function (s) {
      ensureRoot();
      root.removeAttribute('hidden');
      // L'attente de la famille ne dépend que de « internet ou pas » : un nouveau code (toutes les 15 min)
      // ne redessine pas l'écran.
      // « confirm » (ancien parcours, plus jamais écrit) : le même écran d'attente, plus de « C'est bien vous ? ».
      var attente = s.step === 'pair' || s.step === 'prepare' || s.step === 'confirm';
      var key = attente ? 'attente|' + (s.sansInternet || s.error ? 1 : 0) + '|' + (s.step === 'pair' ? 'pair' : 'prepare') : s.step;
      if (key === current) return; // déjà affiché (et la saisie en cours n'est pas effacée)
      current = key;
      clearInterval(wifiTimer);
      // « start », « name » : anciens écrans (Bienvenue, prénom), plus jamais envoyés : la recherche du réseau.
      if (!attente) attenteEnCours = null;
      if (s.step === 'wifi' || s.step === 'start' || s.step === 'name') showWifi();
      else if (attente) showWaiting(s);
    },
    openWifi: openRepair,
    bonjour: showBonjour,
    hide: function () {
      if (repair) return; // le réglage du wifi en cours reste affiché
      if (guideAudio) guideAudio.pause();
      if (!root) return;
      root.setAttribute('hidden', '');
      current = '';
      clearInterval(wifiTimer);
      clearTimeout(pairTimer);
      clearTimeout(bonjourTimer);
    }
  };
})();
